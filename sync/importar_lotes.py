#!/usr/bin/env python3
"""Import known course documents. Preview by default; never delete ZIP batches."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import tempfile
import unicodedata
import zipfile

def find_root():
    for p in [Path(__file__).resolve()] + list(Path(__file__).resolve().parents):
        if (p / '2026-2027').is_dir() and (p / 'Horarios').is_dir():
            return p
    return Path(__file__).resolve().parents[1]

ROOT = find_root()
LIMIT = 50 * 1024 * 1024
ALLOWED = {'.pdf', '.pptx', '.docx', '.xlsx', '.py', '.exe', '.wxm', '.ipynb', '.txt', '.csv', '.dat', '.m', '.nb', '.c', '.cpp', '.f90', '.tex', '.html'}
ALIASES = {'mmid1': ('05', '425734'),
           'introsemicydiodos': ('06', '426224'),
           'mecanicatema12015': ('03', '38960')}
# Only filenames observed directly in the campus are enabled automatically.


def normal(value):
    path = Path(value)
    value = path.stem if path.suffix.lower() in ALLOWED else path.name
    value = re.sub(r'\s*\(\d+\)$', '', value)
    return re.sub('[^a-z0-9]', '', unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode().lower())


def digest(data):
    return hashlib.sha256(data).hexdigest()


def atomic_json(path, data):
    path = Path(path)
    text = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
    if path.exists() and not path.is_symlink():
        path.write_text(text, encoding='utf-8')
        try:
            os.chmod(path, 0o644)
        except OSError:
            pass
        return
    fd, tmp = tempfile.mkstemp(prefix='.inventario-', dir=path.parent)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as out:
            out.write(text)
        os.chmod(tmp, 0o644)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def records(root):
    result = []
    for manifest in sorted((root / '2026-2027').glob('*/*/00_Informacion/inventario_campus.json')):
        if manifest.is_symlink() or not manifest.resolve().is_relative_to(root.resolve()):
            raise ValueError('Inventario fuera del proyecto')
        data = json.loads(manifest.read_text())
        if str(data.get('courseId')) == '4043':
            continue  # Apoyo en Química: excluido expresamente por el usuario.
        base = manifest.parent.parent
        for item in data['resources']:
            result.append((base, manifest, data, item))
    return result


def identify(name, rows):
    key = normal(name)
    matches = [r for r in rows if normal(r[3]['title']) == key or
               (r[3].get('localFile') and normal(r[3]['localFile']) == key)]
    if key in ALIASES:
        subject, resource = ALIASES[key]
        matches += [r for r in rows if r[2]['subject'] == subject and
                    r[3]['sourceUrl'].endswith('id=' + resource)]
    unique = {r[3]['sourceUrl']: r for r in matches}
    return next(iter(unique.values())) if len(unique) == 1 else None


def valid_document(name, content):
    ext = Path(name).suffix.lower()
    if ext == '.pdf':
        return content.startswith(b'%PDF-')
    if ext == '.exe':
        return content.startswith(b'MZ')
    if ext in ('.pptx', '.docx', '.xlsx'):
        import io
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as archive:
                prefix = {'.pptx': 'ppt/', '.docx': 'word/', '.xlsx': 'xl/'}[ext]
                return '[Content_Types].xml' in archive.namelist() and any(n.startswith(prefix) for n in archive.namelist())
        except (zipfile.BadZipFile, KeyError):
            return False
    if ext == '.zip':
        import io
        return zipfile.is_zipfile(io.BytesIO(content))
    if ext == '.html':
        return len(content) > 0
    if ext in ALLOWED:
        head = content[:256].lstrip().lower()
        return len(content) > 0 and not head.startswith((b'<!doctype html', b'<html'))
    return False


def process(name, content, rows, apply=False, source=None):
    row = identify(name, rows)
    if row is None:
        return 'SIN IDENTIFICAR: ' + name
    if not valid_document(name, content):
        return 'FORMATO NO VÁLIDO: ' + name
    base, manifest, data, item = row
    folder = base / item['targetFolder']
    if not folder.is_dir() or not folder.resolve().is_relative_to(base.resolve()) or folder.is_symlink():
        raise ValueError('Destino no seguro')
    target = folder / Path(name).name
    sha = digest(content)
    # Reconcile already-downloaded resources by content before choosing a new name.
    previous = base / item['localFile'] if item.get('localFile') else None
    if previous is not None and previous.resolve().is_relative_to(base.resolve()) and previous.is_file() and not previous.is_symlink():
        if digest(previous.read_bytes()) == sha:
            return 'YA EXISTE (origen conservado): ' + name
    if target.exists() or target.is_symlink():
        if target.is_symlink() or not target.is_file():
            raise ValueError('Destino ocupado o enlace simbólico')
        if digest(target.read_bytes()) != sha:
            target = target.with_name(target.stem + '__' + sha[:12] + target.suffix)
    if not apply:
        return 'PREVISTO: ' + name + ' → ' + str(target.relative_to(base.parent.parent))
    if not target.exists():
        with target.open('xb') as out:
            out.write(content)
    if target.is_symlink() or digest(target.read_bytes()) != sha:
        raise ValueError('No se ha verificado la copia; origen conservado')
    old = item.get('localFile')
    if old and old != str(target.relative_to(base)):
        versions = item.setdefault('previousLocalFiles', [])
        if old not in versions:
            versions.append(old)
    item.update(status='descargado_verificado', localFile=str(target.relative_to(base)), sha256=sha, sizeBytes=len(content))
    data['downloadedCount'] = sum(r['status'] == 'descargado_verificado' for r in data['resources'])
    atomic_json(manifest, data)
    if source is not None and source.resolve() != target.resolve() and not source.is_symlink() and digest(source.read_bytes()) == sha:
        source.unlink()  # Move semantics: only remove this exact, verified source.
    return 'IMPORTADO: ' + str(target.relative_to(base.parent.parent))


def run(root, inputs, apply=False):
    rows = records(root)
    results = []
    for source in inputs:
        if source.is_symlink() or not source.is_file():
            continue
        suffix = source.suffix.lower()
        if suffix in ALLOWED:
            if source.stat().st_size > LIMIT:
                results.append('DEMASIADO GRANDE: ' + source.name)
            else:
                results.append(process(source.name, source.read_bytes(), rows, apply, source))
        elif suffix == '.zip':
            # ZIPs are always retained; no extraction of paths or executable files.
            try:
                with zipfile.ZipFile(source) as archive:
                    members = archive.infolist()
                    if len(members) > 1000 or sum(m.file_size for m in members) > 500 * 1024 * 1024:
                        raise ValueError('Lote demasiado grande')
                    for member in members:
                        p = PurePosixPath(member.filename)
                        mode = member.external_attr >> 16
                        if p.is_absolute() or '..' in p.parts or '\\' in member.filename or stat.S_ISLNK(mode):
                            raise ValueError('ZIP con rutas no seguras')
                        if member.file_size > LIMIT or member.flag_bits & 1:
                            raise ValueError('ZIP cifrado o archivo demasiado grande')
                    for member in members:
                        name = PurePosixPath(member.filename).name
                        if not member.is_dir() and Path(name).suffix.lower() in ALLOWED:
                            results.append(process(name, archive.read(member), rows, apply))
            except (ValueError, zipfile.BadZipFile, RuntimeError) as error:
                results.append('ZIP NO COMPLETADO: ' + source.name + ' (' + str(error) + ')')
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('files', nargs='*', type=Path)
    parser.add_argument('--apply', action='store_true', help='Importar y mover originales verificados; conservar ZIP y duplicados')
    args = parser.parse_args()
    os.umask(0o077)
    inputs = args.files or sorted(Path.home() / 'Downloads'.iterdir())
    for line in run(ROOT, inputs, args.apply):
        print(line)
    if not args.apply:
        print('Vista previa: no se ha movido ningún archivo. Usa --apply para importar.')


if __name__ == '__main__':
    main()
