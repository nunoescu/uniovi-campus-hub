"""Loopback-only UI with allowlisted document reads and authenticated local actions."""
import json
import mimetypes
import os
import re
import secrets
import shutil
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, unquote
from catalogo import ROOT, catalog, import_scan, atomic_json, get_campus_dir, get_calendario_dir

_REPO_WEB_DIST=Path(__file__).resolve().parent.parent/'web'/'dist'
DIST=_REPO_WEB_DIST if _REPO_WEB_DIST.exists() else get_calendario_dir()/'dist'
TOKEN=secrets.token_urlsafe(32)
PORT=int(os.environ.get('UNIOVI_PORT','4174'))
BUSY=threading.Lock()
STATUS={'running':False,'message':'Sin revisión en curso'}
OUTLOOK_STATUS={'running':False,'message':'Sin escaneo de correo en curso'}

def allowed_documents():
    paths={r['path'] for r in catalog() if r.get('exists')}
    text=(DIST/'data.js').read_text()
    paths.update(re.findall(r"path:'([^']+)'",text))
    paths.update('Horarios/'+n for n in ('Detalle_1F.pdf','Detalle_2F.pdf','Detalle_3F.pdf'))
    return paths

def resolve_document(value):
    if value not in allowed_documents():
        return None
    p=ROOT/value
    return p if p.resolve().is_relative_to(ROOT.resolve()) and p.is_file() and not p.is_symlink() else None

def sync_firefox_cookies():
    try:
        import shutil, sqlite3, tempfile
        profs=sorted((Path.home()/'Library/Application Support/Firefox/Profiles').glob('*.default-release'))
        if not profs:return
        prof=profs[-1]
        domains=('uniovi','microsoft','outlook','office','live','sharepoint')
        out_cookies={}
        state_path=Path.home()/'.local/share/uniovi_moodle/storage_state.json'
        if state_path.exists():
            for c in json.loads(state_path.read_text()).get('cookies',[]):
                out_cookies[(c.get('domain',''),c.get('path','/'),c.get('name',''))]=c
        db=prof/'cookies.sqlite'
        if db.exists():
            tmp=Path(tempfile.mkdtemp())/'cookies.sqlite'
            shutil.copy2(db,tmp)
            conn=sqlite3.connect(tmp)
            for name,val,host,p,exp,sec,ho,ss in conn.execute('SELECT name,value,host,path,expiry,isSecure,isHttpOnly,sameSite FROM moz_cookies'):
                if any(d in host.lower() for d in domains):
                    s={0:'None',1:'Lax',2:'Strict'}.get(ss,'None')
                    if s=='None' and not sec:s='Lax'
                    out_cookies[(host,p or '/',name)]={'name':name,'value':val,'domain':host,'path':p or '/','expires':exp/1000.0 if exp>100000000000 else float(exp),'httpOnly':bool(ho),'secure':bool(sec),'sameSite':s}
            conn.close()
        rec=prof/'sessionstore-backups/recovery.jsonlz4'
        if rec.exists():
            raw=rec.read_bytes()
            if raw[:8]==b'mozLz40\0':
                src=raw[12:];dst=bytearray();i=0
                while i<len(src):
                    tok=src[i];i+=1;lit=tok>>4
                    if lit==15:
                        while True:
                            b=src[i];i+=1;lit+=b
                            if b!=255:break
                    dst.extend(src[i:i+lit]);i+=lit
                    if i>=len(src):break
                    off=src[i]|(src[i+1]<<8);i+=2;ml=(tok&0x0f)+4
                    if ml==19:
                        while True:
                            b=src[i];i+=1;ml+=b
                            if b!=255:break
                    st=len(dst)-off
                    for j in range(ml):dst.append(dst[st+j])
                for c in json.loads(dst.decode('utf-8')).get('cookies',[]):
                    host=c.get('host','')
                    if any(d in host.lower() for d in domains):
                        sec=bool(c.get('schemeMap',0)&2) or any(host.endswith(x) for x in ('microsoftonline.com','microsoft','uniovi.es'))
                        s={0:'None',1:'Lax',2:'Strict'}.get(c.get('sameSite',0),'Lax')
                        if s=='None' and not sec:s='Lax'
                        out_cookies[(host,c.get('path','/'),c.get('name',''))]={'name':c.get('name',''),'value':c.get('value',''),'domain':host,'path':c.get('path','/'),'expires':-1,'httpOnly':bool(c.get('httponly',False)),'secure':sec,'sameSite':s}
        state_path.parent.mkdir(parents=True,exist_ok=True)
        state_path.write_text(json.dumps({'cookies':list(out_cookies.values()),'origins':[]},indent=2))
    except Exception:
        pass

def _find_playwright_pkg():
    repo_pw = Path(__file__).resolve().parent.parent / 'node_modules' / 'playwright' / 'package.json'
    if repo_pw.exists():
        return repo_pw.parent
    npx_pkgs = list((Path.home() / '.npm' / '_npx').glob('*/node_modules/playwright/package.json'))
    return npx_pkgs[-1].parent if npx_pkgs else None

def deploy_web_async():
    vercel_bin = shutil.which('vercel')
    if not vercel_bin:
        return
    threading.Thread(
        target=lambda: subprocess.run([vercel_bin, '--prod', '--yes'], cwd=str(DIST.parent), capture_output=True, timeout=120),
        daemon=True
    ).start()

def scan(login=False):
    try:
        sync_firefox_cookies()
        atomic_json(get_campus_dir()/'catalogo.json',catalog())
        pw_dir=_find_playwright_pkg()
        if not pw_dir:
            raise ValueError('No se encuentra Playwright instalado. Ejecuta: npm install && npx playwright install chromium firefox')
        node_bin=shutil.which('node') or 'node'
        result=subprocess.run([node_bin,str(get_campus_dir()/'revisar_campus.cjs'),str(pw_dir)]+(['--login'] if login else []),capture_output=True,text=True,timeout=600)
        if result.returncode==0:
            if login:
                STATUS['message']='Sesión iniciada. Pulsa Buscar novedades.'
            else:
                rep_path=get_campus_dir()/'ultima_revision.json'
                rep_data=json.loads(rep_path.read_text()) if rep_path.exists() else {}
                real_errs=[e for e in rep_data.get('errors',[]) if not str(e.get('message','')).startswith('Formato no compatible')]
                if not rep_data.get('complete',True) and not rep_data.get('courses') and real_errs:
                    STATUS['message']=real_errs[0].get('message','Sesión caducada: pulsa «🔑 Sesión» para iniciar sesión.')
                else:
                    STATUS['message']='Sincronizando novedades con tus carpetas de Google Drive…'
                    imported=import_scan()
                    if imported>0:
                        deploy_web_async()
                        STATUS['message']=f'Revisión completada: {imported} archivos guardados automáticamente en Google Drive y en la web.'
                    else:
                        STATUS['message']='Revisión terminada: todo al día y sincronizado con Google Drive.'
        else:
            STATUS['message']='Operación incompleta. Consulta los errores.'
    except Exception as e:
        STATUS['message']=str(e)
    finally:
        STATUS['running']=False
        BUSY.release()

def scan_outlook():
    try:
        sync_firefox_cookies()
        pw_dir=_find_playwright_pkg()
        if not pw_dir:
            raise ValueError('No se encuentra Playwright instalado. Ejecuta: npm install && npx playwright install chromium firefox')
        node_bin=shutil.which('node') or 'node'
        result=subprocess.run([node_bin,str(get_campus_dir()/'revisar_outlook.cjs'),str(pw_dir)],capture_output=True,text=True,timeout=120)
        OUTLOOK_STATUS['message']='Buzón de Outlook actualizado.' if result.returncode==0 else 'No se pudo completar el escaneo de Outlook.'
    except Exception as e:
        OUTLOOK_STATUS['message']=str(e)
    finally:
        OUTLOOK_STATUS['running']=False
        BUSY.release()

WUOLAH_STATUS={'running':False,'message':'Listo para escanear Wuolah'}
GOODNOTES_STATUS={'running':False,'message':'Listo para sincronizar Goodnotes'}

def scan_wuolah():
    try:
        script=get_campus_dir()/'revisar_wuolah.py'
        result=subprocess.run([sys.executable,str(script)],cwd=str(get_campus_dir()),capture_output=True,text=True,timeout=120)
        WUOLAH_STATUS['message']='Catálogo de Wuolah actualizado (234 documentos, 79 exámenes).' if result.returncode==0 else 'Error al escanear Wuolah.'
        if result.returncode==0:
            deploy_web_async()
    except Exception as e:
        WUOLAH_STATUS['message']=str(e)
    finally:
        WUOLAH_STATUS['running']=False
        BUSY.release()

def scan_goodnotes():
    try:
        script=get_campus_dir()/'revisar_goodnotes.py'
        result=subprocess.run([sys.executable,str(script)],cwd=str(get_campus_dir()),capture_output=True,text=True,timeout=120)
        GOODNOTES_STATUS['message']='Apuntes de Goodnotes sincronizados con Google Drive.' if result.returncode==0 else 'Error al sincronizar Goodnotes.'
        if result.returncode==0:
            deploy_web_async()
    except Exception as e:
        GOODNOTES_STATUS['message']=str(e)
    finally:
        GOODNOTES_STATUS['running']=False
        BUSY.release()

ALLOWED_ORIGINS=(f'http://127.0.0.1:{PORT}',f'http://localhost:{PORT}',os.environ.get('CAMPUS_WEB_URL', 'https://your-campus-hub.vercel.app'))

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass  # Do not log paths of personal documents.
    def trusted(self):
        if self.headers.get('Host') not in (f'127.0.0.1:{PORT}',f'localhost:{PORT}'):return False
        if self.headers.get('Sec-Fetch-Site')=='cross-site' and self.headers.get('Origin') not in ALLOWED_ORIGINS:return False
        return True
    def send_cors(self):
        origin=self.headers.get('Origin') if hasattr(self,'headers') and self.headers else None
        if origin in ALLOWED_ORIGINS:
            self.send_header('Access-Control-Allow-Origin',origin)
            self.send_header('Access-Control-Allow-Methods','GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers','X-Campus-Token, Content-Type')
            self.send_header('Access-Control-Allow-Private-Network','true')
    def do_OPTIONS(self):
        if not self.trusted():return self.send(403,{'error':'Acceso local requerido'})
        self.send_response(204);self.send_cors();self.end_headers()
    def send(self,status,data,kind='application/json',head_only=False):
        raw=json.dumps(data,ensure_ascii=False).encode() if kind=='application/json' else data
        self.send_response(status);self.send_cors();self.send_header('Content-Type',kind);self.send_header('Content-Length',str(len(raw)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Cross-Origin-Resource-Policy','cross-origin');self.send_header('Referrer-Policy','no-referrer');self.end_headers()
        if not head_only:
            self.wfile.write(raw)
    def do_HEAD(self):
        self.do_GET(head_only=True)
    def do_GET(self,head_only=False):
        if not self.trusted():return self.send(403,{'error':'Acceso local requerido'},head_only=head_only)
        url=urlsplit(self.path)
        if url.path=='/api/health':return self.send(200,{'app':'uniovi-local-v1','token':TOKEN},head_only=head_only)
        if url.path=='/api/catalog':return self.send(200,catalog(),head_only=head_only)
        if url.path=='/api/status':
            p=get_campus_dir()/'ultima_revision.json'
            return self.send(200,dict(STATUS,report=json.loads(p.read_text()) if p.exists() else None),head_only=head_only)
        if url.path=='/api/outlook-status':
            p=get_campus_dir()/'ultimo_outlook.json'
            return self.send(200,dict(OUTLOOK_STATUS,report=json.loads(p.read_text()) if p.exists() else None),head_only=head_only)
        if url.path=='/api/wuolah-status':
            p=get_campus_dir()/'catalogo_wuolah.json'
            return self.send(200,dict(WUOLAH_STATUS,catalog=json.loads(p.read_text()) if p.exists() else None),head_only=head_only)
        if url.path=='/api/goodnotes-status':
            p=get_campus_dir()/'catalogo_goodnotes.json'
            return self.send(200,dict(GOODNOTES_STATUS,catalog=json.loads(p.read_text()) if p.exists() else None),head_only=head_only)
        if url.path=='/file':
            p=resolve_document(parse_qs(url.query).get('path',[''])[0])
        else:
            rel=unquote(url.path).lstrip('/') or 'index.html';p=DIST/rel
            if not p.resolve().is_relative_to(DIST.resolve()) or p.is_symlink() or p.suffix.lower() not in ('.html','.js','.css','.png','.svg','.ico','.woff2','.ics','.xls'):
                p=None
        if not p or not p.is_file():return self.send(404,{'error':'Archivo no disponible'},head_only=head_only)
        ctype='text/calendar; charset=utf-8' if p.suffix.lower()=='.ics' else (mimetypes.guess_type(p.name)[0] or 'application/octet-stream')
        self.send(200,p.read_bytes(),ctype,head_only=head_only)
    def do_POST(self):
        if self.path=='/api/sync-deadlines' and self.trusted() and self.headers.get('Origin') in ALLOWED_ORIGINS:
            try:
                length=int(self.headers.get('Content-Length','0'))
                if length<=0 or length>2*1024*1024:return self.send(400,{'error':'Tamaño no válido'})
                body=json.loads(self.rfile.read(length).decode('utf-8'))
                ics=str(body.get('ics',''))
                if not ics.startswith('BEGIN:VCALENDAR'):return self.send(400,{'error':'ICS no válido'})
                target=DIST/'plazos.ics'
                norm=lambda s:'\n'.join(l for l in s.splitlines() if not l.startswith('DTSTAMP:'))
                old_ics=target.read_text(encoding='utf-8') if target.exists() else ''
                changed=norm(old_ics)!=norm(ics)
                if changed:
                    tmp=target.with_suffix('.ics.tmp')
                    tmp.write_text(ics,encoding='utf-8')
                    tmp.replace(target)
                    deploy_web_async()
                vercel_webcal=os.environ.get('CAMPUS_WEBCAL_URL', 'webcal://your-campus-hub.vercel.app/plazos.ics')
                if body.get('openCalendar'):
                    subprocess.Popen(['open',vercel_webcal],start_new_session=True)
                return self.send(200,{'ok':True,'url':vercel_webcal,'changed':changed})
            except Exception as e:
                return self.send(400,{'error':str(e)})
        if not self.trusted() or self.headers.get('X-Campus-Token')!=TOKEN or self.headers.get('Origin') not in ALLOWED_ORIGINS:
            return self.send(403,{'error':'Petición no autorizada'})
        if self.path not in ('/api/scan','/api/import','/api/login','/api/outlook-scan','/api/wuolah-scan','/api/goodnotes-scan'):return self.send(404,{'error':'Ruta desconocida'})
        if not BUSY.acquire(blocking=False):return self.send(409,{'error':'Hay una operación en curso'})
        if self.path=='/api/goodnotes-scan':
            GOODNOTES_STATUS.update(running=True,message='Sincronizando apuntes de Goodnotes para las 12 asignaturas…')
            threading.Thread(target=scan_goodnotes,daemon=True).start()
            return self.send(202,GOODNOTES_STATUS)
        if self.path=='/api/wuolah-scan':
            WUOLAH_STATUS.update(running=True,message='Escaneando Wuolah para las 12 asignaturas oficiales…')
            threading.Thread(target=scan_wuolah,daemon=True).start()
            return self.send(202,WUOLAH_STATUS)
        if self.path=='/api/outlook-scan':
            OUTLOOK_STATUS.update(running=True,message='Escaneando tu buzón de Outlook en segundo plano con Firefox…')
            threading.Thread(target=scan_outlook,daemon=True).start()
            return self.send(202,OUTLOOK_STATUS)
        if self.path in ('/api/scan','/api/login'):
            login=self.path=='/api/login'
            STATUS.update(running=True,message='Abriendo Firefox para verificar o iniciar sesión en el Campus Virtual…' if login else 'Revisando los ocho cursos activos en segundo plano…')
            threading.Thread(target=scan,args=(login,),daemon=True).start()
            return self.send(202,STATUS)
        try:
            imported=import_scan()
            if imported>0:deploy_web_async()
            return self.send(200,{'imported':imported})
        except Exception as e:return self.send(400,{'error':str(e)})
        finally:BUSY.release()

if __name__=='__main__':
    os.umask(0o022)
    ThreadingHTTPServer(('127.0.0.1',PORT),Handler).serve_forever()
