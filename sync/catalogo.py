"""Local catalog and reversible organization. No credentials or remote requests."""
import hashlib
import json
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path
from importar_lotes import atomic_json, valid_document, ALLOWED as ALLOWED_EXTS

def find_root():
    for p in [Path(__file__).resolve()] + list(Path(__file__).resolve().parents):
        if (p / '2026-2027').is_dir() and (p / 'Horarios').is_dir():
            return p
    return Path(__file__).resolve().parents[1]

ROOT = find_root()
ALLOWED = {2950: '01', 744: '02', 567: '03', 837: '04', 3098: '05', 867: '11', 694: '12', 2690: '13'}

def get_campus_dir():
    if (ROOT / 'Gestion_y_Herramientas/sincronizacion_campus').is_dir():
        return ROOT / 'Gestion_y_Herramientas/sincronizacion_campus'
    if (ROOT / 'sincronizacion_campus').is_dir():
        return ROOT / 'sincronizacion_campus'
    return Path(__file__).resolve().parent

def get_calendario_dir():
    if (ROOT / 'Gestion_y_Herramientas/calendario_2026_2027').is_dir():
        return ROOT / 'Gestion_y_Herramientas/calendario_2026_2027'
    if (ROOT / 'calendario_2026_2027').is_dir():
        return ROOT / 'calendario_2026_2027'
    return Path(__file__).resolve().parent.parent / 'calendario_2026_2027'

def manifests():
    for p in sorted((ROOT / '2026-2027').glob('*/*/00_Informacion/inventario_campus.json')):
        d = json.loads(p.read_text())
        if d.get('courseId') in ALLOWED:
            yield p, d

try:
    import ctypes
    _libc = ctypes.CDLL('/usr/lib/libSystem.B.dylib')
    _libc.getxattr.argtypes = [ctypes.c_char_p, ctypes.c_char_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_uint32, ctypes.c_int]
    _libc.getxattr.restype = ctypes.c_ssize_t
except Exception:
    _libc = None

SUBJECT_DRIVE_FOLDERS = {
    '01': '1eVEciVSaZPh_n1mKXsubtzdlIdoVyvgG',
    '02': '1N0RALzG_B11shLAjTOaXC3wguzzwDHa1',
    '03': '1L4vXyH4LXLznZ3Apr2qPEXwGhIyX_BUF',
    '04': '1HtFLGX79oaf-nnKzVWn969rcHilrtSVV',
    '05': '1LU_EC7g5piWEQ54EHV404w6XaG2_9Los',
    '07': '1T67JGrFLUWp1mXltYK36gR6W70d3juQY',
    '08': '1fvGViEI8zbUvRfNrfQ2mHSj2-0QgJpHV',
    '09': '1PLPuWeUprvs506lQd_EkkhBZcl1dDRM1',
    '10': '1Uk47-ZpvC5Kma9te5qXcawTpaDkHA9Dw',
    '11': '12rWaNzgiOdTbiB0-zGnRxFsn0rBDtYeb',
    '12': '1KiRGGccyX85rUEXO7H8SJJDT4x2YK67x',
    '13': '1r38Sq7ZKR6q7WPMs45TT-eod5mWMHj1j',
}

def get_drive_id(f):
    if not _libc or not f:
        return None
    try:
        buf = ctypes.create_string_buffer(256)
        n = _libc.getxattr(str(f).encode('utf-8'), b'com.google.drivefs.item-id#S', buf, 256, 0, 0)
        return buf.raw[:n].decode('utf-8', 'ignore').strip() if n > 0 else None
    except Exception:
        return None

def get_drive_token():
    try:
        import subprocess
        r = subprocess.run(['security', 'find-generic-password', '-s', 'Google DriveFS', '-w'],
                           capture_output=True, text=True, timeout=15)
        if r.returncode != 0 or not r.stdout.strip():
            return None
        raw = bytes.fromhex(r.stdout.strip())
        i = 0
        while i < len(raw):
            tag = raw[i]; i += 1
            field = tag >> 3; wire = tag & 7
            if wire == 0:
                while i < len(raw) and (raw[i] & 0x80):
                    i += 1
                i += 1
            elif wire == 2:
                ln = 0; shift = 0
                while i < len(raw):
                    b = raw[i]; i += 1
                    ln |= (b & 0x7f) << shift
                    if not (b & 0x80):
                        break
                    shift += 7
                val = raw[i:i+ln]; i += ln
                if field == 5:
                    tok = val.decode('ascii', 'ignore').strip()
                    if tok.startswith('ya29.'):
                        return tok
            else:
                break
    except Exception:
        return None
    return None

def _drive_request(url, token, method='GET', body=None, content_type='application/json'):
    import urllib.request
    headers = {'Authorization': 'Bearer ' + token}
    if body is not None:
        headers['Content-Type'] = content_type
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=120) as resp:
        return json.loads(resp.read().decode('utf-8'))

def _drive_multipart_upload(token, name, parent_id, content, mime_type, existing_id=None):
    boundary = '===uniovi_drive_sync_' + hashlib.sha256((name + str(len(content))).encode()).hexdigest()[:16] + '==='
    meta = {'name': name}
    if not existing_id:
        meta['parents'] = [parent_id]
    meta_bytes = json.dumps(meta, ensure_ascii=False).encode('utf-8')
    body = (
        f'--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'.encode('utf-8') +
        meta_bytes +
        f'\r\n--{boundary}\r\nContent-Type: {mime_type}\r\n\r\n'.encode('utf-8') +
        content +
        f'\r\n--{boundary}--\r\n'.encode('utf-8')
    )
    if existing_id:
        url = f'https://www.googleapis.com/upload/drive/v3/files/{existing_id}?uploadType=multipart&fields=id,name,size,sha256Checksum'
        return _drive_request(url, token, method='PATCH', body=body, content_type=f'multipart/related; boundary={boundary}')
    url = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,sha256Checksum'
    return _drive_request(url, token, method='POST', body=body, content_type=f'multipart/related; boundary={boundary}')

def sync_drive_catalog():
    if ROOT.resolve() != find_root().resolve():
        return 0
    token = None
    folder_cache = {}
    files_cache = {}
    synced = 0
    import mimetypes, urllib.parse

    def ensure_subfolder(parent_id, parts):
        curr = parent_id
        for part in parts:
            if not part or part == '.':
                continue
            key = (curr, part)
            if key not in folder_cache:
                q = f"'{curr}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
                url = 'https://www.googleapis.com/drive/v3/files?q=' + urllib.parse.quote(q) + '&pageSize=200&fields=files(id,name)'
                for sf in _drive_request(url, token).get('files', []):
                    folder_cache[(curr, sf['name'])] = sf['id']
                if key not in folder_cache:
                    created = _drive_request(
                        'https://www.googleapis.com/drive/v3/files?fields=id,name',
                        token,
                        method='POST',
                        body=json.dumps({'name': part, 'mimeType': 'application/vnd.google-apps.folder', 'parents': [curr]}).encode('utf-8')
                    )
                    folder_cache[key] = created['id']
            curr = folder_cache[key]
        return curr

    def list_folder_files(folder_id):
        if folder_id not in files_cache:
            q = f"'{folder_id}' in parents and mimeType != 'application/vnd.google-apps.folder' and trashed = false"
            url = 'https://www.googleapis.com/drive/v3/files?q=' + urllib.parse.quote(q) + '&pageSize=1000&fields=files(id,name,size,sha256Checksum)'
            files_cache[folder_id] = {f['name']: f for f in _drive_request(url, token).get('files', [])}
        return files_cache[folder_id]

    for p, d in manifests():
        dirty = False
        subj_folder_id = SUBJECT_DRIVE_FOLDERS.get(d.get('subject'))
        for r in d['resources']:
            f = p.parent.parent / r['localFile'] if r.get('localFile') else None
            safe = f and f.resolve().is_relative_to(p.parent.parent.resolve()) and not f.is_symlink()
            if not safe or not f.is_file():
                continue
            xattr_id = get_drive_id(f)
            if xattr_id:
                if r.get('driveId') != xattr_id:
                    r['driveId'] = xattr_id
                    dirty = True
                continue
            sha = r.get('sha256') or hashlib.sha256(f.read_bytes()).hexdigest()
            if r.get('driveId') and r.get('driveUploadedSha256') == sha:
                continue
            if not subj_folder_id:
                continue
            if token is None:
                token = get_drive_token() or ''
            if not token:
                continue
            try:
                rel_parts = Path(r['localFile']).parent.parts
                target_folder_id = ensure_subfolder(subj_folder_id, rel_parts)
                existing_map = list_folder_files(target_folder_id)
                existing = existing_map.get(f.name)
                if existing and (existing.get('sha256Checksum') == sha or int(existing.get('size', -1)) == f.stat().st_size):
                    r['driveId'] = existing['id']
                    r['driveUploadedSha256'] = sha
                    dirty = True
                else:
                    mime = mimetypes.guess_type(f.name)[0] or 'application/octet-stream'
                    uploaded = _drive_multipart_upload(
                        token, f.name, target_folder_id, f.read_bytes(), mime,
                        existing_id=existing['id'] if existing else None
                    )
                    existing_map[f.name] = uploaded
                    r['driveId'] = uploaded['id']
                    r['driveUploadedSha256'] = sha
                    dirty = True
                    synced += 1
            except Exception:
                continue
        if dirty:
            atomic_json(p, d)
    return synced

def catalog():
    result = []
    for p, d in manifests():
        for r in d['resources']:
            f = p.parent.parent / r['localFile'] if r.get('localFile') else None
            safe = f and f.resolve().is_relative_to(p.parent.parent.resolve()) and not f.is_symlink()
            exists = bool(safe and f.is_file())
            entry = dict(r, subject=d['subject'], courseId=d['courseId'],
                         path=str(f.relative_to(ROOT)) if safe else None,
                         exists=exists)
            drive_id = (get_drive_id(f) if exists else None) or r.get('driveId')
            if drive_id:
                entry['driveId'] = drive_id
            result.append(entry)
    return result

def publish_catalog():
    sync_drive_catalog()
    rows = catalog()
    atomic_json(get_campus_dir() / 'catalogo.json', rows)
    target = get_calendario_dir() / 'dist/catalog-data.js'
    js_text = 'window.CampusCatalog = ' + json.dumps(rows, ensure_ascii=False) + ';\n'
    if target.exists() and not target.is_symlink():
        target.write_text(js_text, encoding='utf-8')
    else:
        temp = target.with_suffix('.tmp')
        temp.write_text(js_text, encoding='utf-8')
        temp.replace(target)
    from urllib.parse import quote
    for manifest, data in manifests():
        lines = ['# Inventario local · ' + manifest.parent.parent.name, '',
                 'Generado desde el inventario JSON. La existencia local no acredita una revisión reciente del campus.', '',
                 '| Material | Archivo local | Estado |', '| --- | --- | --- |']
        for row in data['resources']:
            title = row['title'].replace('|', '\\|')
            local = row.get('localFile')
            link = '[' + local.replace('|', '\\|') + '](' + quote('../'+local) + ')' if local else 'Sin archivo'
            lines.append('| ' + title + ' | ' + link + ' | ' + row['status'] + ' |')
        manifest.with_suffix('.md').write_text('\n'.join(lines)+'\n', encoding='utf-8')

def reorganize_mechanics():
    for p, d in manifests():
        if d['courseId'] != 567:
            continue
        moves = []
        for r in d['resources']:
            if r['targetFolder'] != '99_Archivo' or not r.get('localFile'):
                continue
            title = r['title']
            topic = ('01_Cinematica' if title.lower().startswith('cinem') else
                     '02_Dinamica' if title.lower().startswith('din') else
                     '03_Energia' if title.lower().startswith('energ') else
                     '04_Sistemas_de_particulas' if title.lower().startswith('sistem') else '05_Fluidos')
            year = re.search(r'(20\d{2}|\d{2})[- _](20\d{2}|\d{2})$', title)
            # Preserve the source typo 25-56 rather than inventing a corrected year.
            period = year.group().replace(' ', '-').replace('_', '-') if year else 'Sin_curso'
            folder = Path('99_Archivo') / topic / period
            source = p.parent.parent / r['localFile']
            target = p.parent.parent / folder / source.name
            if not source.is_file() or source.is_symlink():
                raise ValueError('Origen no válido: ' + str(source))
            if target.exists() and target.read_bytes() != source.read_bytes():
                raise ValueError('Destino diferente: ' + str(target))
            moves.append((r, source, target, folder))
        if not moves:
            return 0
        backup = p.with_name('inventario_antes_organizacion.json')
        if not backup.exists():
            shutil.copy2(p, backup)
        for r, source, target, folder in moves:
            target.parent.mkdir(parents=True, exist_ok=True)
            if not target.exists():
                shutil.copy2(source, target)
            if hashlib.sha256(source.read_bytes()).digest() != hashlib.sha256(target.read_bytes()).digest():
                raise ValueError('La copia no coincide')
            r['targetFolder'] = str(folder)
            r['localFile'] = str(target.relative_to(p.parent.parent))
        atomic_json(p, d)
        for r, source, target, folder in moves:
            source.unlink()
        return len(moves)

def import_scan():
    campus_dir = get_campus_dir()
    report_path = campus_dir / 'ultima_revision.json'
    report = json.loads(report_path.read_text())
    index = {d['courseId']: (p, d) for p, d in manifests()}
    count = 0
    for item in report['items']:
        if item.get('status') not in ('nuevo', 'modificado') or item.get('courseId') not in ALLOWED:
            continue
        sha = item.get('sha256', '')
        ext = item.get('extension', '')
        if not re.fullmatch('[0-9a-f]{64}', sha) or ext not in ALLOWED_EXTS:
            raise ValueError('Formato de descarga inválido')
        stage = campus_dir / 'lotes' / (sha + ext)
        if stage.is_symlink():
            raise ValueError('Descarga no segura')
        content = stage.read_bytes()
        if hashlib.sha256(content).hexdigest() != sha or not valid_document('file'+ext, content):
            raise ValueError('Descarga no verificada')
        p, data = index[item['courseId']]
        row = next((r for r in data['resources'] if r['sourceUrl'] == item['sourceUrl']), None)
        if row is None:
            folder = item.get('targetFolder')
            if folder not in ('00_Informacion', '01_Teoria', '02_Problemas', '03_Practicas', '04_Evaluacion', '99_Archivo'):
                folder = '00_Informacion'
            row = dict(title=item['title'], sourceUrl=item['sourceUrl'], targetFolder=folder)
            data['resources'].append(row)
        title = item['title']
        if title.lower().endswith(ext):
            title = title[:-len(ext)]
        name = re.sub(r'[/\\:*?"<>|\x00-\x1f]', '_', title)[:150] + ext
        target = p.parent.parent / row['targetFolder'] / name
        if not target.resolve().is_relative_to(p.parent.parent.resolve()) or target.is_symlink():
            raise ValueError('Destino no seguro')
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() != sha:
            target = target.with_name(target.stem + '__' + sha[:12] + ext)
        if target.is_symlink():
            raise ValueError('Destino no seguro')
        if not target.exists():
            with target.open('xb') as f:
                f.write(content)
            try:
                target.chmod(0o644)
            except OSError:
                pass
        if hashlib.sha256(target.read_bytes()).hexdigest() != sha:
            raise ValueError('Copia no verificada')
        old = row.get('localFile')
        relative = str(target.relative_to(p.parent.parent))
        if old and old != relative:
            row.setdefault('previousLocalFiles', []).append(old)
        row.update(localFile=relative, sha256=sha, sizeBytes=len(content), status='descargado_verificado')
        item['status'] = 'importado'
        count += 1
    for p, data in index.values():
        data['downloadedCount'] = sum(r.get('status') == 'descargado_verificado' for r in data['resources'])
        atomic_json(p, data)
    report['importedAt'] = datetime.now(timezone.utc).isoformat()
    atomic_json(report_path, report)
    publish_catalog()
    return count

if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--organizar-mecanica', action='store_true')
    args = parser.parse_args()
    if args.organizar_mecanica:
        print('Archivos reorganizados:', reorganize_mechanics())
    publish_catalog()
