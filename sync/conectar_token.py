"""Import a user-supplied token privately and test only Moodle read APIs."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

import requests

PRIVATE = Path.home() / '.local' / 'share' / 'uniovi_moodle'
SOURCE = Path.home() / 'Downloads' / 'cookies.rtf'
SAVED = PRIVATE / 'token_original.rtf'
CONFIG = PRIVATE / 'config.json'
API = 'https://www.campusvirtual.uniovi.es/webservice/rest/server.php'


def main():
    os.umask(0o077)
    if PRIVATE.is_symlink() or not PRIVATE.is_dir():
        raise ValueError('La carpeta privada no es válida.')
    PRIVATE.chmod(0o700)
    if CONFIG.exists():
        raise ValueError('Ya existe configuración: no se sobrescribe.')
    if SOURCE.exists():
        if SOURCE.is_symlink() or SAVED.exists():
            raise ValueError('Origen o destino ambiguo: no se mueve el archivo.')
        shutil.move(str(SOURCE), str(SAVED))
    if SAVED.is_symlink() or not SAVED.is_file():
        raise ValueError('No se encuentra el documento del token.')
    SAVED.chmod(0o600)
    result = subprocess.run(['/usr/bin/textutil', '-convert', 'txt', '-stdout', str(SAVED)], capture_output=True, check=True)
    content = result.stdout.decode('utf-8')
    candidates = set(re.findall(r'(?<![a-zA-Z0-9])[a-fA-F0-9]{32}(?![a-zA-Z0-9])', content))
    if len(candidates) != 1:
        raise ValueError('El documento no contiene una única clave de 32 caracteres identificable. No se muestra su contenido.')
    token = candidates.pop()
    session = requests.Session()
    session.trust_env = False
    response = session.post(API, data={'wstoken': token, 'wsfunction': 'core_webservice_get_site_info', 'moodlewsrestformat': 'json'}, timeout=30, allow_redirects=False)
    if response.status_code != 200:
        raise ValueError('La consulta API no ha devuelto HTTP 200.')
    info = response.json()
    if not isinstance(info, dict):
        raise ValueError('Respuesta API inesperada.')
    if 'exception' in info or 'errorcode' in info:
        code = str(info.get('errorcode', 'desconocido'))
        safe = code if re.fullmatch(r'[a-zA-Z0-9_]+', code) else 'desconocido'
        detail = str(info.get('message', '')).replace(token, '[oculto]')
        detail = re.sub(r'[a-fA-F0-9]{32}', '[oculto]', detail)[:400]
        raise ValueError('Moodle ha rechazado la consulta de lectura. Código: ' + safe + '. ' + detail)
    if info.get('siteurl', '').rstrip('/') != 'https://www.campusvirtual.uniovi.es' or not isinstance(info.get('userid'), int):
        raise ValueError('No se puede confirmar el sitio o el usuario de la API.')
    config = {'moodle_domain': 'www.campusvirtual.uniovi.es', 'moodle_path': '/', 'token': token,
              'download_course_ids': [567, 3098], 'download_public_course_ids': [],
              'download_path': str(PRIVATE / 'descargas'), 'download_submissions': False,
              'download_forums': False, 'download_linked_files': False, 'download_descriptions': False,
              'download_links_in_descriptions': False, 'download_calendars': False,
              'userid': info['userid'], 'version': info.get('version'), 'sentry_dsn': None}
    (PRIVATE / 'descargas').mkdir(mode=0o700, exist_ok=True)
    with CONFIG.open('x', encoding='utf-8') as out:
        json.dump(config, out, indent=2)
    CONFIG.chmod(0o600)
    print('Conexión de lectura verificada. Token guardado fuera de Drive; configuración limitada a los tres cursos.')
    functions = {f.get('name') for f in info.get('functions', [])}
    print('Consulta de contenidos disponible:', 'core_course_get_contents' in functions)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, subprocess.SubprocessError, requests.RequestException) as error:
        # Never print HTTP bodies, request URLs, document contents or credentials.
        print(str(error) if isinstance(error, ValueError) else 'No se pudo completar la conexión; detalle sensible omitido.', file=sys.stderr)
        sys.exit(2)
