"""Open or start our server. Never kill an unrelated process."""
import json
import os
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

base=Path(__file__).resolve().parent
local_url='http://127.0.0.1:4174/'
vercel_url=os.environ.get('CAMPUS_WEB_URL', 'https://your-campus-hub.vercel.app/')
def healthy():
    try:
        with urlopen(local_url+'api/health',timeout=1) as r:
            return json.load(r).get('app')=='uniovi-local-v1'
    except Exception:
        return False

if not healthy():
    log=base/'servidor.log'
    with log.open('ab') as out:
        process=subprocess.Popen([sys.executable,str(base/'servidor.py')],stdout=out,stderr=out,start_new_session=True,env=dict(os.environ,UNIOVI_PORT='4174'))
    for _ in range(40):
        if healthy():break
        if process.poll() is not None:break
        time.sleep(.2)
if not healthy():
    print('No se puede abrir Campus: el puerto 4174 está ocupado o el servidor no pudo arrancar. No se ha detenido ningún otro proceso.')
    input('Pulsa Intro para cerrar. ')
subprocess.run(['launchctl', 'setenv', 'MOZ_DISABLE_SAFE_MODE_KEY', '1'], check=False)
subprocess.run(['launchctl', 'setenv', 'MOZ_DISABLE_AUTO_SAFE_MODE', '1'], check=False)
firefox_abierto = subprocess.run(['pgrep', '-x', 'firefox'], capture_output=True).returncode == 0
cmd_open = ['open']
if not firefox_abierto:
    cmd_open += ['--env', 'MOZ_DISABLE_SAFE_MODE_KEY=1', '--env', 'MOZ_DISABLE_AUTO_SAFE_MODE=1']
cmd_open += ['-a', 'Firefox', vercel_url]
try:
    subprocess.run(cmd_open, check=True)
except Exception:
    subprocess.run(['open', vercel_url], check=True)
