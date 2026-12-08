/* Read-only campus inspection; only allowlisted courses and same-origin files. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const origin='https://www.campusvirtual.uniovi.es';
const ids=[2950,744,567,837,3098,867,694,2690];
const base=JSON.parse(fs.readFileSync(path.join(__dirname,'catalogo.json'),'utf8'));
const previous=new Map(base.map(r=>[r.sourceUrl,r]));
const report={checkedAt:new Date().toISOString(),courses:[],items:[],errors:[],excluded:[4043,601,4095,759,524]};
const stage=path.join(__dirname,'lotes');fs.mkdirSync(stage,{recursive:true,mode:0o700});
const limit=50*1024*1024;
function atomic(file,data){fs.writeFileSync(file+'.tmp',JSON.stringify(data,null,2),{mode:0o600});fs.renameSync(file+'.tmp',file);}
function classify(title,section,ext=''){const t=(section+' '+title).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();if(/^clase\b/.test(title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()))return '01_Teoria';if(/examen|control|evaluacion/.test(t))return '04_Evaluacion';if(['.py','.exe','.wxm','.ipynb','.m','.nb','.c','.cpp','.f90'].includes(ext))return /problema|hoja|ejercicio/.test(t)?'02_Problemas':'03_Practicas';return /problema|hoja|ejercicio/.test(t)?'02_Problemas':/practica/.test(t)?'03_Practicas':/presentacion curso|aviso/.test(t)?'00_Informacion':'01_Teoria';}
function loadCredentials(){
 if(process.env.UNIOVI_EMAIL&&process.env.UNIOVI_PASSWORD)return {user:process.env.UNIOVI_EMAIL,pass:process.env.UNIOVI_PASSWORD};
 if(process.platform==='darwin'){
  try{
   const {execFileSync}=require('node:child_process');
   const user=process.env.UNIOVI_EMAIL||'estudiante@uniovi.es';
   const pass=execFileSync('security',['find-generic-password','-s','uniovi-campus-hub','-a',user,'-w'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
   if(pass)return {user,pass};
  }catch(_){}
 }
 const credPath=path.join(require('os').homedir(),'.uniovi_credentials');
 if(fs.existsSync(credPath)){try{const c=JSON.parse(fs.readFileSync(credPath,'utf8'));if(c&&c.pass)return c;}catch(_){}}
 return null;
}
async function ensureSession(page,waitMs=12000){
 const creds=loadCredentials();
 if(!creds||!creds.pass)return false;
 if(page.url().includes('login.microsoftonline.com')||page.url().includes('login.microsoft.com')){
  const tile=page.locator('[role="button"]:has-text("uniovi.es"), #tilesHolder [role="button"]').first();
  await tile.waitFor({state:'visible',timeout:6000}).catch(()=>{});
  if(await tile.count()>0&&await tile.isVisible().catch(()=>false)){
   await tile.click();
   await page.waitForTimeout(2500);
  }
  const usePass=page.locator(':text("Usar mi contraseña"), :text("Use my password")').first();
  await usePass.waitFor({state:'visible',timeout:4000}).catch(()=>{});
  if(await usePass.count()>0&&await usePass.isVisible().catch(()=>false)){
   await usePass.click();
   await page.waitForTimeout(1500);
  }
  const userField=page.locator('input[type="email"], input[name="loginfmt"]');
  if(await userField.count()>0&&await userField.isVisible().catch(()=>false)){
   const val=await userField.inputValue();
   if(!val){
    await userField.fill(creds.user||process.env.UNIOVI_EMAIL||'estudiante@uniovi.es');
    await page.click('#idSIButton9, input[type="submit"]');
    await page.waitForTimeout(2000);
   }
  }
  const passField=page.locator('input[type="password"], input[name="passwd"]');
  await passField.waitFor({state:'visible',timeout:6000}).catch(()=>{});
  if(await passField.count()>0&&await passField.isVisible().catch(()=>false)){
   await passField.fill(creds.pass);
   await page.click('#idSIButton9, input[type="submit"]');
   await page.waitForTimeout(2500);
  }
  const kmsiChk=page.locator('#KmsiCheckboxField, input[name="DontShowAgain"]');
  if(await kmsiChk.count()>0&&await kmsiChk.isVisible().catch(()=>false)){
   await kmsiChk.check().catch(()=>{});
  }
  const kmsiBtn=page.locator('#idSIButton9, input[value="Sí"], input[value="Yes"]');
  if(await kmsiBtn.count()>0&&await kmsiBtn.isVisible().catch(()=>false)){
   const val=await kmsiBtn.getAttribute('value').catch(()=>'');
   if(val==='Sí'||val==='Yes'){
    await kmsiBtn.click();
    await page.waitForTimeout(2000);
   }
  }
  if(waitMs>0)await page.waitForURL(u=>u.origin===origin&&u.pathname.startsWith('/'),{timeout:waitMs}).catch(()=>{});
  return page.url().startsWith(origin);
 }
 return page.url().startsWith(origin);
}
const statePath=path.join(require('os').homedir(),'.local/share/uniovi_moodle/storage_state.json');
function resolveChromiumExecutable(browserType,headless){
 try{
  const def=browserType.executablePath();
  if(def&&fs.existsSync(def))return undefined;
 }catch(_){}
 const cacheRoot=path.join(require('os').homedir(),'Library/Caches/ms-playwright');
 if(fs.existsSync(cacheRoot)){
  if(headless){
   const shellDirs=fs.readdirSync(cacheRoot).filter(d=>d.startsWith('chromium_headless_shell-')).sort().reverse();
   for(const d of shellDirs){
    const c1=path.join(cacheRoot,d,'chrome-headless-shell-mac-arm64/chrome-headless-shell');
    if(fs.existsSync(c1))return c1;
   }
  }
  const chrDirs=fs.readdirSync(cacheRoot).filter(d=>d.startsWith('chromium-')).sort().reverse();
  for(const d of chrDirs){
   const c1=path.join(cacheRoot,d,'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
   if(fs.existsSync(c1))return c1;
   const c2=path.join(cacheRoot,d,'chrome-mac/Chromium.app/Contents/MacOS/Chromium');
   if(fs.existsSync(c2))return c2;
  }
 }
 return undefined;
}
async function main(){
 const pw=require(process.argv[2]);
 const browserType=pw.chromium||pw.firefox;
 const isLogin=process.argv.includes('--login');
 const profilePath=path.join(require('os').homedir(),'.local/share/uniovi_moodle/browser_profile');
 const execPath=resolveChromiumExecutable(browserType,!isLogin);
 const launchOpts={headless:!isLogin,acceptDownloads:true};
 if(execPath)launchOpts.executablePath=execPath;
 const context=await browserType.launchPersistentContext(profilePath,launchOpts);
 if(fs.existsSync(statePath)){
  try{
   const saved=JSON.parse(fs.readFileSync(statePath,'utf8'));
   if(saved?.cookies?.length)await context.addCookies(saved.cookies);
  }catch(_){}
 }
 await context.addInitScript(()=>{
  if(navigator.credentials){
   navigator.credentials.get=()=>Promise.reject(new DOMException('Not allowed','NotAllowedError'));
  }
 });
 try{
 const page=await context.newPage();
  if(isLogin){
   try{require('node:child_process').execSync('osascript -e \'tell application "Google Chrome for Testing" to activate\'',{stdio:'ignore'});}catch(_){}
   await page.goto(origin+'/my/',{waitUntil:'domcontentloaded',timeout:30000}).catch(()=>{});
   if(!page.url().startsWith(origin+'/my')){
    await page.waitForURL(u=>u.hostname.includes('microsoft'),{timeout:6000}).catch(()=>{});
   }
   if(page.url().includes('login.microsoftonline.com')||page.url().includes('login.microsoft.com')){
    await ensureSession(page,0);
   }
   const kmsiInterval=setInterval(async()=>{
    try{
     if(page.url().includes('login.microsoftonline.com')){
      const usePass=page.locator(':text("Usar mi contraseña"), :text("Use my password")').first();
      if(await usePass.count()>0&&await usePass.isVisible().catch(()=>false)){
       await usePass.click().catch(()=>{});
      }
      const kmsiChk=page.locator('#KmsiCheckboxField, input[name="DontShowAgain"]');
      if(await kmsiChk.count()>0&&await kmsiChk.isVisible().catch(()=>false)){
       await kmsiChk.check().catch(()=>{});
      }
      const kmsi=page.locator('#idSIButton9, input[value="Sí"], input[value="Yes"]');
      const mfaText=await page.locator('#idRichContext_DisplaySign, #idDiv_SAOTCAS_Title').count();
      if(mfaText===0&&await kmsi.count()>0&&await kmsi.isVisible().catch(()=>false)){
       const val=await kmsi.getAttribute('value').catch(()=>'');
       if(val==='Sí'||val==='Yes')await kmsi.click().catch(()=>{});
      }
     }
    }catch(_){}
   },1500);
   try{
    await page.waitForURL(u=>u.origin===origin&&!u.pathname.startsWith('/auth/oidc')&&!u.pathname.startsWith('/login'),{timeout:180000});
   }finally{clearInterval(kmsiInterval);}
   await page.waitForLoadState('domcontentloaded').catch(()=>{});
   await page.waitForTimeout(2000);
   try{await context.storageState({path:statePath});}catch(_){}
   console.log('Sesión verificada y guardada.');
   return;
  }else{
   await page.goto(origin+'/my/',{waitUntil:'domcontentloaded',timeout:30000}).catch(()=>{});
   if(page.url().includes('login.microsoftonline.com')||page.url().includes('login.microsoft.com')){
    await ensureSession(page);
   }
  }
 let sessionDead=false;
 for(const id of ids){
  try{
   if(sessionDead)break;
   let navOk=false;
   for(let attempt=0;attempt<2;attempt++){
    try{
     await page.goto(origin+'/course/view.php?id='+id,{waitUntil:'domcontentloaded',timeout:45000});
     if(!page.url().startsWith(origin+'/course/view.php')){
      if(page.url().includes('login.microsoftonline.com')||page.url().includes('login.microsoft.com')){
       const ok=await ensureSession(page,8000);
       if(ok)await page.goto(origin+'/course/view.php?id='+id,{waitUntil:'domcontentloaded',timeout:45000});
       else{sessionDead=true;break;}
      }
     }
     if(page.url().startsWith(origin+'/course/view.php')){navOk=true;break;}
    }catch(e){
     if(attempt===1)throw e;
     await page.waitForTimeout(2000);
    }
   }
   if(!navOk){
    sessionDead=true;
    report.errors.push({title:'Sesión del Campus Virtual',message:'La sesión de Microsoft 365 requiere verificación (2FA). Pulsa «🔑 Sesión» arriba para renovarla y vuelve a pulsar «🔍 Revisar Campus».'});
    break;
   }
   const links=await page.locator('a[href*="/mod/resource/view.php"],a[href*="/mod/folder/view.php"]').evaluateAll(es=>[...new Map(es.map(e=>[e.href,{title:e.innerText.replace(/\s*(Archivo|Carpeta)\s*$/,'').trim(),sourceUrl:e.href,section:e.closest('li.section')?.querySelector('h3')?.innerText||''}])).values()]);
   const files=[];
   if(!links.length)throw Error('No se encontraron materiales: comprueba el acceso al curso.');
   for(const l of links){
    if(!l.sourceUrl.startsWith(origin+'/'))continue;
    if(l.sourceUrl.includes('/mod/folder/')){
     await page.goto(l.sourceUrl,{waitUntil:'domcontentloaded',timeout:45000});
     const children=await page.locator('a[href*="/pluginfile.php/"]').evaluateAll(es=>[...new Map(es.map(e=>[e.href,{title:e.innerText.trim(),sourceUrl:e.href}])).values()]);
     files.push(...children.filter(c=>c.sourceUrl.startsWith(origin+'/')).map(c=>({...c,section:l.title})));
    }else files.push(l);
   }
   report.courses.push({id,count:files.length,title:await page.title()});
   for(const file of files){
    try{
     let response;
     for(let attempt=0;attempt<2;attempt++){
      try{
       response=await context.request.get(file.sourceUrl,{timeout:45000});
       break;
      }catch(e){
       if(attempt===1)throw e;
       await new Promise(r=>setTimeout(r,1000));
      }
     }
     if(response.ok()&&response.url().startsWith(origin+'/mod/resource/')&&(response.headers()['content-type']||'').includes('text/html')){
      const html=await response.text();
      const matches=[...html.matchAll(/(?:href|src|data)=["']([^"']*\/pluginfile\.php\/[^"']+)["']/g)].map(m=>m[1].replace(/&amp;/g,'&'));
      const direct=matches.find(u=>u.startsWith(origin+'/pluginfile.php/'));
      if(!direct)throw Error('El recurso no ofrece un archivo descargable compatible');
      response=await context.request.get(direct,{timeout:45000});
     }
     const url=new URL(response.url());
     if(url.origin!==origin||!url.pathname.includes('/pluginfile.php/')||!response.ok())throw Error('No se recibió un archivo directo autorizado');
     const extension=path.extname(decodeURIComponent(url.pathname)).toLowerCase();
     if(!['.pdf','.pptx','.docx','.xlsx','.py','.exe','.wxm','.ipynb','.txt','.csv','.dat','.zip','.m','.nb','.c','.cpp','.f90','.tex','.html'].includes(extension))throw Error('Formato no compatible: '+extension);
     if(Number(response.headers()['content-length'])>limit)throw Error('Archivo demasiado grande');
     const buffer=await response.body();if(buffer.length>limit||buffer.length===0)throw Error('Archivo vacío o demasiado grande');
     if(extension==='.pdf'&&buffer.subarray(0,5).toString()!=='%PDF-')throw Error('PDF no válido');
     if(extension==='.exe'&&buffer.subarray(0,2).toString()!=='MZ')throw Error('Ejecutable no válido');
     const sha256=crypto.createHash('sha256').update(buffer).digest('hex');
     const old=previous.get(file.sourceUrl);
     const status=!old?'nuevo':old.sha256===sha256?'sin_cambios':'modificado';
     if(status!=='sin_cambios')fs.writeFileSync(path.join(stage,sha256+extension),buffer,{mode:0o600});
     report.items.push({...file,courseId:id,extension,sha256,status,targetFolder:old?.targetFolder||classify(file.title,file.section,extension)});
    }catch(e){report.errors.push({courseId:id,title:file.title,message:e.message});}
    await new Promise(r=>setTimeout(r,150));
   }
   }catch(e){report.errors.push({courseId:id,message:e.message});}
  }
 }finally{try{if(report.courses.length>0)await context.storageState({path:statePath});}catch(_){}await context.close();}
 report.complete=report.errors.length===0&&report.courses.length===ids.length;
 atomic(path.join(__dirname,'ultima_revision.json'),report);
 console.log(JSON.stringify({complete:report.complete,files:report.items.length,errors:report.errors.length}));
}
main().catch(e=>{report.complete=false;report.errors.push({message:/Singleton|in use|ProcessSingleton|already running/.test(e.message)?'El perfil de Firefox del campus está ocupado. Cierra la ventana del campus y vuelve a intentarlo.':e.message.split('\n')[0]});atomic(path.join(__dirname,'ultima_revision.json'),report);console.log(JSON.stringify({complete:false,errors:report.errors.length}));process.exitCode=1;});
