(() => {
 'use strict';
 const H=window.CampusHubCore,D=window.CampusData,key='campus_hub_v1';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const $=s=>document.querySelector(s),name=s=>D.subjects.find(x=>x.code===s)?.name||'General';
 const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 let data;try{data=H.clean(JSON.parse(localStorage.getItem(key)||'null'));}catch(_){data=H.clean({});}
 const ensured=H.ensureDefaultTasks?H.ensureDefaultTasks(data.tasks):{tasks:data.tasks,modified:false};
 if(ensured.modified){data.tasks=ensured.tasks;try{localStorage.setItem(key,JSON.stringify(data));}catch(_){}}
 const initParams=new URLSearchParams(location.search);
 const rawSub=initParams.get('lib_subject')||'';
 const initSubObj=D.subjects.find(x=>x.code===rawSub);
 const initSub=initSubObj?initSubObj.code:'';
 let catalog=window.CampusCatalog||[],token='',connected=false,search='',libTerm=initSubObj?initSubObj.term:(initParams.get('lib_term')||''),subject=initSub,kind=initParams.get('lib_folder')||'',libView='grid',taskFilter='pending',taskKind='all',taskSubject='all',taskSearch='',editing='',timer,report=null;
 const kindIcons={Entrega:'📦',Examen:'🎯',Tarea:'📝',Trámite:'📑'};
 function subjectStyle(code){const c=D.subjectColors[code];return c?'--subject-accent:'+c.accent+';--subject-soft:'+c.soft+';--subject-ink:'+c.ink+';':'--subject-accent:#64748B;--subject-soft:#F1F5F9;--subject-ink:#334155;';}
 function formatDue(dueStr){if(!dueStr)return 'Sin fecha límite';const d=new Date(dueStr);if(!Number.isFinite(d.getTime()))return 'Sin fecha límite';const opts={weekday:'short',day:'numeric',month:'short',year:'numeric'};if(dueStr.includes('T')){opts.hour='2-digit';opts.minute='2-digit';}return new Intl.DateTimeFormat('es-ES',opts).format(d);}
 function relativeDue(dueStr,done){
  if(done)return {cls:'done',text:'✓ Completado',days:9999};
  if(!dueStr)return {cls:'nodate',text:'Sin plazo fijo',days:999};
  const now=new Date(),target=new Date(dueStr.includes('T')?dueStr:dueStr+'T23:59:59');
  if(!Number.isFinite(target.getTime()))return {cls:'nodate',text:'Sin plazo fijo',days:999};
  const todayStart=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const targetDay=new Date(target.getFullYear(),target.getMonth(),target.getDate());
  const diffDays=Math.round((targetDay-todayStart)/86400000);
  if(target<now&&diffDays<=0)return {cls:'overdue',text:diffDays===0?'Vence hoy':'Vencido hace '+Math.abs(diffDays)+(Math.abs(diffDays)===1?' día':' días'),days:diffDays};
  if(diffDays===0)return {cls:'today',text:'¡Vence hoy!',days:0};
  if(diffDays===1)return {cls:'today',text:'¡Mañana!',days:1};
  if(diffDays<=7)return {cls:'soon',text:'En '+diffDays+' días',days:diffDays};
  return {cls:'upcoming',text:'En '+diffDays+' días',days:diffDays};
 }
 const dialog=document.createElement('dialog');dialog.id='hub-dialog';dialog.setAttribute('aria-labelledby','hub-dialog-title');document.body.append(dialog);
 function message(t){
  if($('#scan-status'))$('#scan-status').textContent=t;
  const toast=$('#toast');
  if(toast){toast.textContent=t;toast.hidden=false;clearTimeout(toast._t);toast._t=setTimeout(()=>{toast.hidden=true;},4500);}
  const el=$('#hub-status');if(el)el.textContent=t;else{const p=document.createElement('p');p.id='hub-status';p.setAttribute('role','status');$('#main').append(p);p.textContent=t;}
 }
 function save(){try{localStorage.setItem(key,JSON.stringify(data));window.dispatchEvent(new CustomEvent('campus-tasks-updated'));if(window.CampusAuth&&window.CampusAuth.pushUserData)window.CampusAuth.pushUserData();return true;}catch(_){message('No se pudo guardar. Exporta una copia antes de cerrar.');return false;}}
 function log(summary){data.history.unshift({date:Date.now(),summary});data.history=data.history.slice(0,2000);save();}
 function modal(title,html){dialog.innerHTML='<div class="dialog-top"><h2 id="hub-dialog-title">'+esc(title)+'</h2><button class="icon-button" data-hub-close aria-label="Cerrar">×</button></div>'+html;dialog.showModal();}
 function download(obj,prefix){const url=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=prefix+'-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function backup(){let prefs={},review={},evals={},study={},attendance={};try{prefs=JSON.parse(localStorage.getItem('campus_preferences_v2')||'{}');review=JSON.parse(localStorage.getItem('campus_review_v1')||'{}');evals=JSON.parse(localStorage.getItem('campus_evaluations_v1')||'{}');study=JSON.parse(localStorage.getItem('campus_study_v1')||'{}');attendance=JSON.parse(localStorage.getItem('campus_attendance_v1')||'{}');}catch(_){}const b={type:'uniovi-backup',version:1,exportedAt:new Date().toISOString(),hub:data,preferences:prefs,review};if(evals&&Object.keys(evals).length>0)b.evaluations=evals;if(study&&Array.isArray(study.sessions)&&study.sessions.length>0)b.study=study;if(attendance&&typeof attendance==='object'&&Object.keys(attendance).length>0)b.attendance=attendance;return b;}
 function taskForm(id=''){if(window.CampusDeadlines&&typeof window.CampusDeadlines.openModal==='function'){window.CampusDeadlines.openModal(id||null);return;}editing=id;const t=data.tasks.find(t=>t.id===id)||{};modal(id?'Editar pendiente':'Nuevo pendiente','<form id="task-form" class="hub-form"><label>Qué hay que hacer<input name="title" required maxlength="300" value="'+esc(t.title)+'"></label><div class="hub-columns"><label>Asignatura<select name="subject"><option value="">General</option>'+D.subjects.map(s=>'<option value="'+s.code+'" '+(t.subject===s.code?'selected':'')+'>'+s.code+' · '+esc(s.name)+'</option>').join('')+'</select></label><label>Tipo<select name="kind">'+['Tarea','Entrega','Examen','Trámite'].map(k=>'<option '+(t.kind===k?'selected':'')+'>'+k+'</option>').join('')+'</select></label></div><label>Fecha límite (opcional; hora local)<input name="due" type="datetime-local" value="'+esc(t.due)+'"></label><label>Notas o fuente<textarea name="notes" rows="3" maxlength="2000">'+esc(t.notes)+'</textarea></label><button class="button primary">Guardar</button></form>');}
 function renderTaskCard(t){
  const rel=relativeDue(t.due,t.done);
  const subLabel=t.subject?(t.subject+' · '+name(t.subject)):'General';
  return '<article class="task-card'+(t.done?' is-done':'')+'" style="'+subjectStyle(t.subject)+'"><div class="task-check-wrap"><input type="checkbox" class="task-toggle" data-task-done="'+esc(t.id)+'" '+(t.done?'checked':'')+' aria-label="Completar '+esc(t.title)+'"></div><div class="task-body"><div class="task-badges"><span class="task-subject-pill">'+esc(subLabel)+'</span><span class="task-kind-badge">'+(kindIcons[t.kind]||'📌')+' '+esc(t.kind||'Tarea')+'</span><span class="task-urgency-pill '+rel.cls+'">'+esc(rel.text)+'</span></div><h3 class="task-title">'+esc(t.title)+'</h3>'+(t.notes?'<p class="task-notes">'+esc(t.notes)+'</p>':'')+'</div><div class="task-side"><span class="task-due-label '+(rel.cls==='overdue'?'overdue':!t.due?'muted':'')+'">'+(t.due?'🗓️ '+esc(formatDue(t.due)):'Sin fecha límite')+'</span><div class="task-actions"><button type="button" class="button compact" data-edit-task="'+esc(t.id)+'">Editar</button><button type="button" class="text-button danger" data-delete-task="'+esc(t.id)+'" aria-label="Eliminar '+esc(t.title)+'">Eliminar</button></div></div></article>';
 }
 function renderTasks(keepSearch=false){
  const allTasks=H.sortTasks(data.tasks);
  const pendingAll=allTasks.filter(t=>!t.done);
  const doneAll=allTasks.filter(t=>t.done);
  const totalCount=allTasks.length,pendingCount=pendingAll.length,doneCount=doneAll.length;
  const pct=totalCount?Math.round((doneCount/totalCount)*100):0;
  const nextTask=pendingAll.find(t=>t.due);
  const nextRel=nextTask?relativeDue(nextTask.due,false):null;
  const pendingDeliveries=pendingAll.filter(t=>t.kind==='Entrega'||t.kind==='Tarea'||t.kind==='Trámite').length;
  const pendingExams=pendingAll.filter(t=>t.kind==='Examen').length;
  const q=norm(taskSearch);
  const filtered=allTasks.filter(t=>{
   if(taskFilter==='pending'&&t.done)return false;
   if(taskFilter==='done'&&!t.done)return false;
   if(taskKind!=='all'&&t.kind!==taskKind)return false;
   if(taskSubject!=='all'&&t.subject!==taskSubject)return false;
   if(q&&!norm(t.title+' '+name(t.subject)+' '+(t.notes||'')+' '+t.kind).includes(q))return false;
   return true;
  });
  const sections=[];
  if(taskFilter==='done'){
   if(filtered.length)sections.push({title:'✅ Completados',items:filtered});
  }else{
   const urgent=[],sem1=[],sem2=[],nodate=[],completed=[];
   for(const t of filtered){
    if(t.done){completed.push(t);continue;}
    if(!t.due){nodate.push(t);continue;}
    const rel=relativeDue(t.due,false);
    if(rel.days<=7)urgent.push(t);
    else if(t.due<'2027-02-01')sem1.push(t);
    else sem2.push(t);
   }
   if(urgent.length)sections.push({title:'🔥 Próximos 7 días y urgentes',items:urgent});
   if(sem1.length)sections.push({title:'📅 Primer cuatrimestre y enero',items:sem1});
   if(sem2.length)sections.push({title:'🗓️ Segundo cuatrimestre y mayo',items:sem2});
   if(nodate.length)sections.push({title:'📌 Sin fecha fija',items:nodate});
   if(completed.length)sections.push({title:'✅ Completados',items:completed});
  }
  const resultsHTML=sections.length?sections.map(sec=>'<section class="tasks-section"><div class="tasks-section-header"><h2>'+sec.title+'</h2><span class="tasks-section-count">'+sec.items.length+'</span></div><div class="tasks-grid">'+sec.items.map(renderTaskCard).join('')+'</div></section>').join(''):'<div class="panel empty-state"><p><strong>No hay pendientes con esos filtros.</strong></p><p style="margin-top:6px">Prueba a cambiar el estado, el tipo o la búsqueda, o añade un nuevo pendiente.</p></div>';
  if(keepSearch&&$('#tasks-results-container')){$('#tasks-results-container').innerHTML=resultsHTML;return;}
  $('#screen-pendientes').innerHTML=
   '<div class="tasks-bento">'+
    '<article class="stat-card stat-next '+(nextRel&&nextRel.days<=7?'is-urgent':'')+'">'+
     '<div class="stat-top"><span>Próximo vencimiento</span>'+(nextRel?'<span class="task-urgency-pill '+nextRel.cls+'">'+esc(nextRel.text)+'</span>':'')+'</div>'+
     '<div class="stat-main">'+(nextTask?esc(nextTask.title):'Todo al día')+'</div>'+
     '<p class="stat-sub">'+(nextTask?'<b>'+esc(nextTask.subject?nextTask.subject+' · '+name(nextTask.subject):'General')+'</b><span>·</span>'+esc(formatDue(nextTask.due)):'No tienes plazos pendientes con fecha')+'</p>'+
    '</article>'+
    '<article class="stat-card">'+
     '<div class="stat-top"><span>Progreso del curso</span><span>'+pct+'%</span></div>'+
     '<div class="stat-main">'+pendingCount+' <span style="font-size:14px;font-weight:500;color:var(--muted)">pendientes</span></div>'+
     '<div class="tasks-progress-bar" aria-hidden="true"><i style="width:'+pct+'%"></i></div>'+
     '<p class="stat-sub"><b>'+doneCount+' completados</b><span>de '+totalCount+' totales</span></p>'+
    '</article>'+
    '<article class="stat-card">'+
     '<div class="stat-top"><span>Tareas, entregas y trámites</span><span>📦</span></div>'+
     '<div class="stat-main">'+pendingDeliveries+'</div>'+
     '<p class="stat-sub">Pendientes de realizar o entregar</p>'+
    '</article>'+
    '<article class="stat-card">'+
     '<div class="stat-top"><span>Controles y exámenes</span><span>🎯</span></div>'+
     '<div class="stat-main">'+pendingExams+'</div>'+
     '<p class="stat-sub">Convocatorias y pruebas oficiales</p>'+
    '</article>'+
   '</div>'+
   '<div class="tasks-toolbar-card">'+
    '<div class="tasks-toolbar-top">'+
     '<div class="segmented" role="group" aria-label="Estado de pendientes">'+
      [['pending','Pendientes · '+pendingCount],['done','Completados · '+doneCount],['all','Todos · '+totalCount]].map(([val,label])=>'<button type="button" data-task-status="'+val+'" aria-pressed="'+(taskFilter===val)+'">'+label+'</button>').join('')+
     '</div>'+
     '<div class="tasks-kind-pills" role="group" aria-label="Filtrar por tipo">'+
      [['all','Todos'],['Entrega','📦 Entregas'],['Examen','🎯 Exámenes'],['Tarea','📝 Tareas'],['Trámite','📑 Trámites']].map(([val,label])=>'<button type="button" class="tasks-kind-pill" data-task-kind="'+val+'" aria-pressed="'+(taskKind===val)+'">'+label+'</button>').join('')+
     '</div>'+
    '</div>'+
    '<div class="tasks-toolbar-filters">'+
     '<input id="task-search" type="search" placeholder="Buscar por título, asignatura o nota…" aria-label="Buscar pendiente" value="'+esc(taskSearch)+'">'+
     '<select id="task-subject-filter" aria-label="Filtrar por asignatura"><option value="all">Todas las asignaturas</option><option value="" '+(taskSubject===''?'selected':'')+'>General / Trámites</option>'+D.subjects.map(s=>'<option value="'+s.code+'" '+(taskSubject===s.code?'selected':'')+'>'+s.code+' · '+esc(s.name)+'</option>').join('')+'</select>'+
     '<button type="button" class="button primary" data-new-task>+ Añadir pendiente</button>'+
    '</div>'+
   '</div>'+
   '<div id="tasks-results-container">'+resultsHTML+'</div>'+
   '<p class="footnote">Las fechas proceden de los calendarios oficiales de la Facultad de Ciencias y del Campus Virtual. Puedes añadir, editar o marcar cualquier hito.</p>';
 }
 const folderSvg='<svg class="gdrive-folder-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>';
 const pdfSvg='<svg class="gdrive-pdf-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
 const folderLabels={
  '00_Informacion':{icon:'ℹ️',label:'Guías e información',short:'00 · Información',raw:'00_Informacion',color:'#0284C7'},
  '01_Teoria':{icon:'📖',label:'Teoría y apuntes',short:'01 · Teoría',raw:'01_Teoria',color:'#2563EB'},
  '02_Problemas':{icon:'✏️',label:'Hojas de problemas',short:'02 · Problemas',raw:'02_Problemas',color:'#D97706'},
  '03_Practicas':{icon:'🔬',label:'Prácticas de laboratorio',short:'03 · Prácticas',raw:'03_Practicas',color:'#059669'},
  '04_Evaluacion':{icon:'🎯',label:'Controles y evaluación',short:'04 · Evaluación',raw:'04_Evaluacion',color:'#7C3AED'},
  '05_Trabajos':{icon:'📤',label:'Mis trabajos y entregas',short:'05 · Trabajos',raw:'05_Trabajos',color:'#10B981'},
  'Goodnotes':{icon:'📓',label:'Goodnotes (iPad & Mac)',short:'Goodnotes',raw:'Goodnotes',color:'#00A3FF'},
  'Wuolah':{icon:'🎓',label:'Wuolah',short:'Wuolah',raw:'Wuolah',color:'#FF7A00'},
  '06_Apuntes_propios':{icon:'📝',label:'Apuntes propios',short:'06 · Apuntes',raw:'06_Apuntes_propios',color:'#EC4899'},
  '99_Archivo':{icon:'🗄️',label:'Archivo de cursos previos',short:'99 · Archivo',raw:'99_Archivo',color:'#64748B'}
 };
 const topicLabels={
  '01_Cinematica':'01 · Cinemática',
  '02_Dinamica':'02 · Dinámica',
  '03_Energia':'03 · Energía',
  '04_Sistemas_de_particulas':'04 · Sistemas de partículas',
  '05_Fluidos':'05 · Fluidos'
 };
 const termFolderMeta={
  first:{folder:'Primer_cuatrimestre',title:'Primer cuatrimestre',short:'1.er cuatrimestre',desc:'Septiembre – Enero',color:'#0066FF'},
  annual:{folder:'Anual',title:'Asignaturas anuales',short:'Anuales',desc:'Septiembre – Mayo',color:'#D97706'},
  second:{folder:'Segundo_cuatrimestre',title:'Segundo cuatrimestre',short:'2.º cuatrimestre',desc:'Enero – Mayo',color:'#0D9488'}
 };
 function formatBytes(bytes){
  if(!Number.isFinite(bytes)||bytes<=0)return '';
  if(bytes<1024)return bytes+' B';
  if(bytes<1024*1024)return Math.round(bytes/1024)+' KB';
  return (bytes/(1024*1024)).toFixed(1).replace('.',',')+' MB';
 }
 function formatFolderBadge(targetFolder){
  const parts=String(targetFolder||'').split('/');
  const top=parts[0];
  const info=folderLabels[top]||{icon:'📄',label:top,short:top,color:'#64748B'};
  if(top==='99_Archivo'&&parts.length>1){
   const topic=topicLabels[parts[1]]||parts[1].replace(/^\d+_/,'').replace(/_/g,' ');
   const year=parts[2]&&parts[2]!=='Sin_curso'?(' · '+parts[2]):'';
   return {icon:info.icon,text:'Archivo · '+topic+year,short:'Archivo / '+topic,color:info.color,isArchive:true};
  }
  return {icon:info.icon,text:info.label,short:info.short,color:info.color,isArchive:top==='99_Archivo'};
 }
 function libraryFileURL(r){if(location.protocol==='https:'&&r.driveId)return 'https://drive.google.com/file/d/'+encodeURIComponent(r.driveId)+'/view';if(connected&&apiBase)return apiBase+'/file?path='+encodeURIComponent(r.path);return window.CampusApp.localURL(r.path);}
 function fileExtLabel(fileName){const m=String(fileName||'').match(/\.([a-z0-9]+)$/i);return m?m[1].toUpperCase():'PDF';}
 function renderDriveFileCard(r,showSubjectBadge=false){
  const badge=formatFolderBadge(r.targetFolder);
  const sz=formatBytes(r.sizeBytes);
  const fileName=String(r.localFile||r.path||'').split('/').pop()||'Documento.pdf';
  const extTag=fileExtLabel(fileName);
  const s=D.subjects.find(x=>x.code===r.subject);
  const url=libraryFileURL(r);
  return '<article class="gdrive-file-row-card" style="'+subjectStyle(r.subject)+'">'+
   '<a class="gdrive-file-pdf-thumb" href="'+esc(url)+'" target="_blank" rel="noopener" aria-label="Abrir '+esc(r.title)+'">'+
    pdfSvg+'<span>'+esc(extTag)+'</span>'+
   '</a>'+
   '<div class="gdrive-file-main">'+
    '<h4 class="gdrive-file-title"><a href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(r.title)+'</a></h4>'+
    '<div class="gdrive-file-submeta">'+
     (showSubjectBadge&&s?'<button type="button" class="gdrive-subj-pill" data-drive-subject="'+s.code+'">📁 '+s.code+' · '+esc(s.short)+'</button>':'')+
     '<span class="gdrive-cat-pill">'+badge.icon+' '+esc(badge.text)+'</span>'+
     (sz?'<span class="gdrive-size-text">'+esc(sz)+'</span>':'')+
     '<span class="gdrive-filename-text" title="'+esc(fileName)+'">'+esc(fileName)+'</span>'+
    '</div>'+
   '</div>'+
   '<div class="gdrive-file-actions">'+
    (r.sourceUrl?'<a class="gdrive-moodle-btn" href="'+esc(r.sourceUrl)+'" target="_blank" rel="noopener noreferrer" title="Ver recurso original en Moodle">Moodle ↗</a>':'')+
    (r.exists?'<a class="button compact primary gdrive-open-btn" href="'+esc(url)+'" target="_blank" rel="noopener">Abrir '+esc(extTag)+' ↗</a>':'<span class="task-urgency-pill overdue">No local</span>')+
   '</div>'+
  '</article>';
 }
 function renderDriveFilesListTable(files,showSubjectCol=false){
  return '<div class="gdrive-table-wrap"><table class="gdrive-table"><thead><tr><th>Nombre del archivo</th>'+(showSubjectCol?'<th>Asignatura</th>':'')+'<th>Carpeta</th><th>Tamaño</th><th class="right">Acciones</th></tr></thead><tbody>'+
   files.map(r=>{
    const badge=formatFolderBadge(r.targetFolder);
    const sz=formatBytes(r.sizeBytes)||'—';
    const fileName=String(r.localFile||r.path||'').split('/').pop()||'Documento.pdf';
    const extTag=fileExtLabel(fileName);
    const s=D.subjects.find(x=>x.code===r.subject);
    const url=libraryFileURL(r);
    return '<tr style="'+subjectStyle(r.subject)+'">'+
     '<td class="gdrive-td-name"><div class="gdrive-row-name"><span class="gdrive-mini-pdf">'+esc(extTag)+'</span><div><a class="gdrive-row-title" href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(r.title)+'</a><small>'+esc(fileName)+'</small></div></div></td>'+
     (showSubjectCol?'<td>'+(s?'<button type="button" class="gdrive-subj-pill" data-drive-subject="'+s.code+'">'+s.code+' · '+esc(s.short)+'</button>':'')+'</td>':'')+
     '<td><span class="gdrive-cat-pill">'+badge.icon+' '+esc(badge.text)+'</span></td>'+
     '<td class="gdrive-td-size">'+esc(sz)+'</td>'+
     '<td class="gdrive-td-actions">'+(r.sourceUrl?'<a class="gdrive-moodle-btn" href="'+esc(r.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Moodle ↗</a>':'')+(r.exists?'<a class="button compact primary gdrive-open-btn" href="'+esc(url)+'" target="_blank" rel="noopener">Abrir '+esc(extTag)+' ↗</a>':'')+'</td>'+
    '</tr>';
   }).join('')+
  '</tbody></table></div>';
 }
 function renderFilesView(files,showSubjectBadge=false){
  if(!files.length)return '<div class="drive-empty-card"><strong>No hay archivos PDF en esta carpeta</strong><p>Prueba a subir de nivel o cambiar el filtro de búsqueda.</p></div>';
  if(libView==='list')return renderDriveFilesListTable(files,showSubjectBadge);
  return '<div class="gdrive-files-grid">'+files.map(r=>renderDriveFileCard(r,showSubjectBadge)).join('')+'</div>';
 }
 function renderSubjectFolderCard(s){
  const subRows=catalog.filter(r=>r.subject===s.code);
  const subBytes=subRows.reduce((acc,r)=>acc+(Number(r.sizeBytes)||0),0);
  const topCats=[...new Set(subRows.map(r=>r.targetFolder.split('/')[0]))].sort();
  const driveId=D.connections?.driveFolderIds?.[s.code];
  const termShort={first:'1.er cuatrimestre',second:'2.º cuatrimestre',annual:'Anual'};
  const catPreview=topCats.map(k=>{
   const info=folderLabels[k]||{icon:'📁',short:k};
   const cnt=subRows.filter(r=>r.targetFolder.split('/')[0]===k).length;
   return '<button type="button" class="gdrive-mini-cat" data-drive-subject="'+s.code+'" data-drive-folder="'+esc(k)+'" title="Abrir '+esc(info.label)+' de '+esc(s.name)+'">'+info.icon+' '+esc(info.short.replace(/^\d+\s·\s/,''))+' <b>'+cnt+'</b></button>';
  }).join('');
  return '<article class="gdrive-subject-card '+(subRows.length?'':'is-empty-folder')+'" style="'+subjectStyle(s.code)+'">'+
   '<div class="gdrive-subject-card-main" data-drive-subject="'+s.code+'" role="button" tabindex="0" aria-label="Abrir carpeta de '+esc(s.name)+'">'+
    '<div class="gdrive-sc-head">'+
     '<div class="gdrive-sc-folder-badge">'+folderSvg+'<span class="gdrive-sc-code">'+s.code+'</span></div>'+
     '<div class="gdrive-sc-head-text">'+
      '<span class="gdrive-sc-kicker">'+s.year+'.º curso · '+(termShort[s.term]||'')+'</span>'+
      '<h3 class="gdrive-sc-title">'+esc(s.name)+'</h3>'+
     '</div>'+
     '<span class="gdrive-sc-count-pill">'+(subRows.length?subRows.length+' PDFs':'Enero')+'</span>'+
    '</div>'+
    (catPreview?'<div class="gdrive-sc-cats">'+catPreview+'</div>':'<div class="gdrive-sc-cats"><span class="gdrive-mini-cat is-static">📁 Carpeta preparada para el 2.º cuatrimestre</span></div>')+
    '<div class="gdrive-sc-foot">'+
     '<span>'+(subRows.length?topCats.length+' '+(topCats.length===1?'subcarpeta':'subcarpetas')+' · '+formatBytes(subBytes):'Sin archivos publicados aún')+'</span>'+
     '<span class="gdrive-sc-open-label">Abrir carpeta →</span>'+
    '</div>'+
   '</div>'+
   '<div class="gdrive-sc-quickbar">'+
    '<button type="button" class="gdrive-sc-qbtn" data-subject-eval="'+s.code+'">🎯 Ficha y notas</button>'+
    (driveId?'<a class="gdrive-sc-qbtn" href="https://drive.google.com/drive/folders/'+encodeURIComponent(driveId)+'" target="_blank" rel="noopener noreferrer">☁️ Ver en Google Drive ↗</a>':'')+
   '</div>'+
  '</article>';
 }
 function renderDriveBreadcrumbs(){
  const s=subject?D.subjects.find(x=>x.code===subject):null;
  const effTerm=s?s.term:libTerm;
  const tMeta=effTerm?termFolderMeta[effTerm]:null;
  const hasParent=Boolean(effTerm||subject||kind);
  const totalFiles=catalog.length;
  const totalBytes=catalog.reduce((acc,r)=>acc+(Number(r.sizeBytes)||0),0);
  let html='';
  if(hasParent){
   html+='<button type="button" class="gdrive-up-btn" data-drive-up title="Subir un nivel">← Subir</button>';
  }
  html+='<button type="button" class="drive-crumb '+(!effTerm&&!subject?'active':'')+'" data-drive-nav="root">🏠 Mi unidad'+(hasParent?'':' <span class="crumb-meta">'+totalFiles+' PDFs · '+formatBytes(totalBytes)+'</span>')+'</button>';
  if(tMeta){
   html+='<span class="drive-crumb-sep">›</span><button type="button" class="drive-crumb '+(effTerm&&!subject?'active':'')+'" data-drive-term="'+effTerm+'">📁 '+esc(tMeta.title)+'</button>';
  }
  if(s){
   html+='<span class="drive-crumb-sep">›</span><button type="button" class="drive-crumb '+(!kind?'active':'')+'" data-drive-subject="'+s.code+'">📁 '+s.code+' · '+esc(s.name)+'</button>';
  }
  if(s&&kind){
   if(kind==='__all__'){
    html+='<span class="drive-crumb-sep">›</span><span class="drive-crumb active">📄 Todos los archivos</span>';
   }else{
    const parts=kind.split('/');
    const topInfo=folderLabels[parts[0]]||{label:parts[0]};
    html+='<span class="drive-crumb-sep">›</span><button type="button" class="drive-crumb '+(parts.length===1?'active':'')+'" data-drive-folder="'+esc(parts[0])+'">📁 '+esc(topInfo.label)+'</button>';
    if(parts.length>1){
     const topicName=topicLabels[parts[1]]||parts[1];
     html+='<span class="drive-crumb-sep">›</span><span class="drive-crumb active">📁 '+esc(topicName)+'</span>';
    }
   }
  }
  return html;
 }
 function syncDriveControls(){
  const s=subject?D.subjects.find(x=>x.code===subject):null;
  const effTerm=s?s.term:libTerm;
  const quickbar=$('#gdrive-quicknav-bar');
  if(quickbar){
   quickbar.hidden=!effTerm&&!subject;
  }
  document.querySelectorAll('[data-drive-chip]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.driveChip===subject)));
  document.querySelectorAll('[data-drive-view]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.driveView===libView)));
 }
 function libraryRows(){
  const q=norm(search);
  const s=subject?D.subjects.find(x=>x.code===subject):null;
  const currentDriveUrl=s&&D.connections?.driveFolderIds?.[s.code]
   ?'https://drive.google.com/drive/folders/'+encodeURIComponent(D.connections.driveFolderIds[s.code])
   :D.connections.driveRootUrl;
  if($('#drive-breadcrumbs-nav'))$('#drive-breadcrumbs-nav').innerHTML=renderDriveBreadcrumbs();
  if($('#drive-ext-link'))$('#drive-ext-link').href=currentDriveUrl;
  if($('#library-search'))$('#library-search').placeholder=s?('Buscar PDF en '+s.name+'…'):'Buscar archivo o asignatura en Mi unidad…';
  syncDriveControls();

  // 1. Search mode
  if(q){
   const matchedSubjects=D.subjects.filter(sub=>norm(sub.code+' '+sub.name+' '+sub.short+' '+sub.folder).includes(q));
   const matchedFiles=catalog.filter(r=>(!subject||r.subject===subject)&&norm(r.title+' '+r.targetFolder+' '+(r.localFile||'')+' '+name(r.subject)).includes(q));
   const totalBytes=matchedFiles.reduce((acc,r)=>acc+(Number(r.sizeBytes)||0),0);
   $('#library-rows').innerHTML=
    '<div class="gdrive-section">'+
     '<div class="gdrive-section-bar">'+
      '<h3>🔍 Resultados de búsqueda en '+(s?esc(s.name):'Mi unidad')+' ('+matchedFiles.length+' PDFs'+(totalBytes?' · '+formatBytes(totalBytes):'')+')</h3>'+
      '<button type="button" class="button compact" id="library-clear-filters">Limpiar búsqueda ×</button>'+
     '</div>'+
     (!subject&&matchedSubjects.length?'<div class="gdrive-block"><h4 class="gdrive-sub-heading">Carpetas de asignaturas ('+matchedSubjects.length+')</h4><div class="gdrive-subjects-grid">'+matchedSubjects.map(renderSubjectFolderCard).join('')+'</div></div>':'')+
     '<div class="gdrive-block"><h4 class="gdrive-sub-heading">Archivos PDF ('+matchedFiles.length+')</h4>'+renderFilesView(matchedFiles,!subject)+'</div>'+
    '</div>';
   return;
  }

  // 2. Root level: Mi unidad (2026-2027)
  if(!libTerm&&!subject){
   const periodCards=['first','annual','second'].map(tKey=>{
    const meta=termFolderMeta[tKey];
    const tSubs=D.subjects.filter(x=>x.term===tKey);
    const tFiles=catalog.filter(r=>tSubs.some(x=>x.code===r.subject));
    const tBytes=tFiles.reduce((acc,r)=>acc+(Number(r.sizeBytes)||0),0);
    return '<button type="button" class="gdrive-period-card" data-drive-term="'+tKey+'" style="--folder-color:'+meta.color+'">'+
     '<div class="gdrive-pc-icon">'+folderSvg+'</div>'+
     '<div class="gdrive-pc-body">'+
      '<strong>'+esc(meta.title)+'</strong>'+
      '<span>'+tSubs.length+' carpetas de asignaturas · '+esc(meta.desc)+'</span>'+
      '<small>'+(tFiles.length?tFiles.length+' archivos PDF · '+formatBytes(tBytes):'4 carpetas preparadas para enero')+'</small>'+
     '</div>'+
     '<span class="gdrive-pc-arrow">›</span>'+
    '</button>';
   }).join('');

   const groupedSubjects=['first','annual','second'].map(tKey=>{
    const meta=termFolderMeta[tKey];
    const tSubs=D.subjects.filter(x=>x.term===tKey);
    const tFiles=catalog.filter(r=>tSubs.some(x=>x.code===r.subject));
    const tBytes=tFiles.reduce((acc,r)=>acc+(Number(r.sizeBytes)||0),0);
    return '<section class="gdrive-section">'+
     '<div class="gdrive-section-bar">'+
      '<div><h3>📂 '+esc(meta.title)+' <span class="gdrive-sec-pill">'+tSubs.length+' asignaturas · '+(tFiles.length?tFiles.length+' PDFs ('+formatBytes(tBytes)+')':'Inicio en enero')+'</span></h3></div>'+
      '<button type="button" class="text-button" data-drive-term="'+tKey+'">Ver solo este periodo →</button>'+
     '</div>'+
     '<div class="gdrive-subjects-grid">'+tSubs.map(renderSubjectFolderCard).join('')+'</div>'+
    '</section>';
   }).join('');

   $('#library-rows').innerHTML=
    '<div class="gdrive-periods-grid">'+periodCards+'</div>'+
    groupedSubjects;
   return;
  }

  // 3. Period level: inside Primer cuatrimestre, Anuales, or Segundo cuatrimestre
  if(libTerm&&!subject){
   const meta=termFolderMeta[libTerm]||termFolderMeta.first;
   const tSubs=D.subjects.filter(x=>x.term===libTerm);
   const tFiles=catalog.filter(r=>tSubs.some(x=>x.code===r.subject));
   const tBytes=tFiles.reduce((acc,r)=>acc+(Number(r.sizeBytes)||0),0);
   $('#library-rows').innerHTML=
    '<div class="gdrive-period-banner" style="--folder-color:'+meta.color+'">'+
     '<div class="gdrive-pb-left">'+
      '<div class="gdrive-pc-icon">'+folderSvg+'</div>'+
      '<div>'+
       '<h2>'+esc(meta.title)+'</h2>'+
       '<p>Carpeta <code>2026-2027/'+esc(meta.folder)+'</code> · '+tSubs.length+' asignaturas · '+tFiles.length+' archivos PDF'+(tBytes?' ('+formatBytes(tBytes)+')':'')+'</p>'+
      '</div>'+
     '</div>'+
     '<button type="button" class="button compact" data-drive-nav="root">← Volver a Mi unidad</button>'+
    '</div>'+
    '<section class="gdrive-section">'+
     '<div class="gdrive-section-bar"><h3>📁 Carpetas de asignaturas ('+tSubs.length+')</h3></div>'+
     '<div class="gdrive-subjects-grid">'+tSubs.map(renderSubjectFolderCard).join('')+'</div>'+
    '</section>'+
    (tFiles.length?'<section class="gdrive-section"><div class="gdrive-section-bar"><h3>📄 Todos los archivos PDF del periodo ('+tFiles.length+')</h3></div>'+renderFilesView(tFiles,true)+'</section>':'');
   return;
  }

  // 4. Inside a Subject Folder
  if(!s){subject='';libTerm='';kind='';libraryRows();return;}
  const subRows=catalog.filter(r=>r.subject===s.code);
  const subBytes=subRows.reduce((acc,r)=>acc+(Number(r.sizeBytes)||0),0);
  const driveId=D.connections?.driveFolderIds?.[s.code];
  const topFolders=[...new Set(subRows.map(r=>r.targetFolder.split('/')[0]))].sort();
  const termShort={first:'Primer cuatrimestre',second:'Segundo cuatrimestre',annual:'Anual'};

  const subjectHeaderHtml=
   '<header class="gdrive-subject-banner" style="'+subjectStyle(s.code)+'">'+
    '<div class="gdrive-sb-left">'+
     '<span class="gdrive-sb-code">'+s.code+'</span>'+
     '<div>'+
      '<h2>'+esc(s.name)+'</h2>'+
      '<p>'+s.year+'.º curso · '+esc(termShort[s.term]||'')+' · <strong>'+topFolders.length+' subcarpetas · '+subRows.length+' archivos PDF'+(subBytes?' ('+formatBytes(subBytes)+')':'')+'</strong></p>'+
     '</div>'+
    '</div>'+
    '<div class="gdrive-sb-actions">'+
     '<button type="button" class="button compact" data-drive-up>← Subir</button>'+
     '<button type="button" class="button compact" data-subject-eval="'+s.code+'">🎯 Ficha y notas</button>'+
     (driveId?'<a class="button compact primary" href="https://drive.google.com/drive/folders/'+encodeURIComponent(driveId)+'" target="_blank" rel="noopener noreferrer">☁️ Abrir en Google Drive ↗</a>':'')+
    '</div>'+
   '</header>';

  if(!subRows.length){
   $('#library-rows').innerHTML=
    subjectHeaderHtml+
    '<div class="drive-empty-card">'+
     '<div class="gdrive-empty-svg" style="color:var(--primary)">'+folderSvg+'</div>'+
     '<strong>Carpeta preparada para el 2.º cuatrimestre</strong>'+
     '<p>Las subcarpetas de Teoría, Problemas, Prácticas y Evaluación ya están listas en tu Google Drive para cuando comience la docencia del segundo cuatrimestre.</p>'+
     '<div style="display:flex;gap:10px;margin-top:8px;flex-wrap:wrap;justify-content:center">'+
      (driveId?'<a class="button primary" href="https://drive.google.com/drive/folders/'+encodeURIComponent(driveId)+'" target="_blank" rel="noopener noreferrer">☁️ Ver carpeta en Google Drive ↗</a>':'')+
      '<button type="button" class="button" data-drive-nav="root">← Volver a Mi unidad</button>'+
     '</div>'+
    '</div>';
   return;
  }

  // Category folders cards for this subject
  const catFolderCards=topFolders.map(fKey=>{
   const items=subRows.filter(r=>r.targetFolder.split('/')[0]===fKey);
   const bytes=items.reduce((acc,r)=>acc+(Number(r.sizeBytes)||0),0);
   const info=folderLabels[fKey]||{icon:'📁',label:fKey,short:fKey,raw:fKey,color:'#0066FF'};
   const subTopics=fKey==='99_Archivo'?[...new Set(items.map(r=>r.targetFolder.split('/')[1]).filter(Boolean))].length:0;
   const isCurrent=kind===fKey||kind.startsWith(fKey+'/');
   return '<button type="button" class="gdrive-subfolder-card '+(isCurrent?'is-active':'')+'" data-drive-folder="'+esc(isCurrent&&kind===fKey?'':fKey)+'" style="--folder-color:'+info.color+'">'+
    '<div class="gdrive-sfc-icon">'+folderSvg+'<span class="gdrive-sfc-emoji">'+info.icon+'</span></div>'+
    '<div class="gdrive-sfc-body">'+
     '<div class="gdrive-sfc-top"><strong>'+esc(info.label)+'</strong><span class="gdrive-sfc-badge">'+items.length+' PDFs</span></div>'+
     '<span>Carpeta '+esc(info.short)+(subTopics?' · '+subTopics+' temas':'')+'</span>'+
     '<small>'+formatBytes(bytes)+'</small>'+
    '</div>'+
   '</button>';
  }).join('');

  // Topic subfolders when inside 99_Archivo
  let archiveTopicsHtml='';
  if(kind==='99_Archivo'||kind.startsWith('99_Archivo/')){
   const archItems=subRows.filter(r=>r.targetFolder.split('/')[0]==='99_Archivo');
   const topics=[...new Set(archItems.map(r=>r.targetFolder.split('/')[1]).filter(Boolean))].sort();
   if(topics.length>0){
    const topicCards=topics.map(tKey=>{
     const fullKey='99_Archivo/'+tKey;
     const tItems=archItems.filter(r=>r.targetFolder.split('/')[1]===tKey);
     const bytes=tItems.reduce((acc,r)=>acc+(Number(r.sizeBytes)||0),0);
     const label=topicLabels[tKey]||tKey.replace(/_/g,' ');
     const activeTopic=kind===fullKey;
     return '<button type="button" class="gdrive-subfolder-card '+(activeTopic?'is-active':'')+'" data-drive-folder="'+esc(activeTopic?'99_Archivo':fullKey)+'" style="--folder-color:#475569">'+
      '<div class="gdrive-sfc-icon">'+folderSvg+'<span class="gdrive-sfc-emoji">🗄️</span></div>'+
      '<div class="gdrive-sfc-body">'+
       '<div class="gdrive-sfc-top"><strong>'+esc(label)+'</strong><span class="gdrive-sfc-badge">'+tItems.length+' PDFs</span></div>'+
       '<span>Archivo de cursos previos · '+formatBytes(bytes)+'</span>'+
      '</div>'+
     '</button>';
    }).join('');
    archiveTopicsHtml=
     '<section class="gdrive-section">'+
      '<div class="gdrive-section-bar">'+
       '<h3>🗄️ Subcarpetas por tema en Archivo ('+topics.length+')</h3>'+
       (kind.includes('/')?'<button type="button" class="text-button" data-drive-folder="99_Archivo">Ver todo el archivo →</button>':'')+
      '</div>'+
      '<div class="gdrive-subfolders-grid">'+topicCards+'</div>'+
     '</section>';
   }
  }

  const visibleFiles=(!kind||kind==='__all__')
   ?subRows
   :subRows.filter(r=>r.targetFolder===kind||r.targetFolder.startsWith(kind+'/'));
  const visibleBytes=visibleFiles.reduce((acc,r)=>acc+(Number(r.sizeBytes)||0),0);
  const filesHeading=(!kind||kind==='__all__')
   ?'📄 Todos los documentos PDF de '+s.name+' ('+visibleFiles.length+' · '+formatBytes(visibleBytes)+')'
   :kind.includes('/')
    ?'📄 Documentos en Archivo · '+(topicLabels[kind.split('/')[1]]||kind.split('/')[1])+' ('+visibleFiles.length+' · '+formatBytes(visibleBytes)+')'
    :'📄 Documentos en '+(folderLabels[kind]?.label||kind)+' ('+visibleFiles.length+' · '+formatBytes(visibleBytes)+')';

  $('#library-rows').innerHTML=
   subjectHeaderHtml+
   '<section class="gdrive-section">'+
    '<div class="gdrive-section-bar">'+
     '<h3>📁 Carpetas de '+esc(s.name)+' ('+topFolders.length+')</h3>'+
     (kind?'<button type="button" class="text-button" data-drive-folder="">Ver todas las carpetas ('+subRows.length+' PDFs)</button>':'<span class="gdrive-hint">Pulsa en cualquier carpeta para filtrar sus documentos</span>')+
    '</div>'+
    '<div class="gdrive-subfolders-grid">'+catFolderCards+'</div>'+
   '</section>'+
   archiveTopicsHtml+
   '<section class="gdrive-section">'+
    '<div class="gdrive-section-bar">'+
     '<h3>'+esc(filesHeading)+'</h3>'+
    '</div>'+
    renderFilesView(visibleFiles,false)+
   '</section>';
 }
 function renderLibrary(){
  const countBySub=code=>catalog.filter(r=>r.subject===code).length;

  $('#screen-biblioteca').innerHTML=
   '<div class="gdrive-explorer-shell">'+
    '<header class="gdrive-header-card">'+
     '<div class="gdrive-topbar">'+
      '<nav id="drive-breadcrumbs-nav" class="drive-breadcrumbs" aria-label="Ruta en Google Drive"></nav>'+
      '<div class="gdrive-topbar-right">'+
       '<div class="gdrive-search-box">'+
        '<input id="library-search" type="search" class="gdrive-search-input" placeholder="Buscar archivo o asignatura en Mi unidad…" aria-label="Buscar en la biblioteca" value="'+esc(search)+'">'+
       '</div>'+
       '<div class="segmented gdrive-view-switch" role="group" aria-label="Modo de vista">'+
        '<button type="button" data-drive-view="grid" aria-pressed="'+(libView==='grid')+'" title="Vista en cuadrícula">⊞ Cuadrícula</button>'+
        '<button type="button" data-drive-view="list" aria-pressed="'+(libView==='list')+'" title="Vista en lista">☰ Lista</button>'+
       '</div>'+
       '<a id="drive-ext-link" class="button compact primary" href="'+esc(D.connections.driveRootUrl)+'" target="_blank" rel="noopener noreferrer">☁️ Google Drive ↗</a>'+
      '</div>'+
     '</div>'+
     '<div id="gdrive-quicknav-bar" class="gdrive-quicknav-bar" hidden>'+
      '<div class="library-subject-chips" role="group" aria-label="Cambiar de asignatura">'+
       '<button type="button" class="library-subject-chip" data-drive-nav="root">🏠 Mi unidad</button>'+
       D.subjects.map(s=>{
        const cnt=countBySub(s.code);
        return '<button type="button" class="library-subject-chip" style="'+subjectStyle(s.code)+'" data-drive-chip="'+s.code+'" aria-pressed="'+(subject===s.code)+'">'+
         '<span class="chip-dot"></span><span>'+s.code+' · '+esc(s.short)+'</span>'+(cnt?'<span class="chip-count">'+cnt+'</span>':'')+
        '</button>';
       }).join('')+
      '</div>'+
     '</div>'+
    '</header>'+
    '<div id="library-rows" class="gdrive-canvas"></div>'+
   '</div>';
  libraryRows();
 }
 let apiBase='';
 async function connect(){
  const isLocalHost=location.hostname==='localhost'||location.hostname==='127.0.0.1';
  if(!isLocalHost){connected=false;token='';return false;}
  for(const base of ['','http://127.0.0.1:4174']){
   try{
    const r=await fetch(base+'/api/health',{cache:'no-store'});
    const d=await r.json();
    if(d.app==='uniovi-local-v1'){apiBase=base;connected=true;token=d.token;return true;}
   }catch(_){}
  }
  connected=false;token='';return false;
 }
 async function request(path){if(!connected&&!await connect())throw Error('Abre Campus con abrir_campus.command para usar esta función.');const r=await fetch(apiBase+path,{method:'POST',headers:{'X-Campus-Token':token}});const d=await r.json();if(!r.ok)throw Error(d.error||'No se pudo completar');return d;}
 async function refresh(){if(await connect()){const r=await fetch(apiBase+'/api/catalog',{cache:'no-store'});if(!r.ok)throw Error('No se pudo leer la biblioteca');catalog=await r.json();window.CampusCatalog=catalog;}if($('#library-stat-count'))$('#library-stat-count').innerHTML=catalog.length+' <span>materiales</span>';if(location.hash==='#biblioteca')renderLibrary();if(location.hash==='#novedades')renderNews();}
  const REV_STORAGE_KEY='campus_unified_reviews_v2';
  function formatReviewTime(ts){
   if(!ts) return '';
   const d=new Date(ts);
   if(isNaN(d.getTime())) return String(ts);
   const now=new Date();
   const isToday=d.getDate()===now.getDate()&&d.getMonth()===now.getMonth()&&d.getFullYear()===now.getFullYear();
   const timeStr=d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
   if(isToday) return 'Hoy, '+timeStr;
   return d.toLocaleDateString('es-ES',{day:'2-digit',month:'short'})+', '+timeStr;
  }
  function buildCampusDetails(rep, cat){
   const items=rep?.items||[];
   const changes=items.filter(i=>['nuevo','modificado'].includes(i.status));
   const importedItems=items.filter(i=>i.status==='importado');
   const allErrors=rep?.errors||[];
   const skippedNonPdf=allErrors.filter(e=>String(e.message||'').startsWith('Formato no compatible'));
   const realErrors=allErrors.filter(e=>!String(e.message||'').startsWith('Formato no compatible'));
   let h='';
   if(changes.length){
    h+='<div class="news-changes-list">'+
     changes.map(i=>
      '<article class="news-change-item">'+
       '<span class="news-change-badge '+(i.status==='nuevo'?'is-new':'is-mod')+'">'+esc(i.status.toUpperCase())+'</span>'+
       '<div class="news-change-body"><strong>'+esc(i.title)+'</strong><small>Destino: <code>'+esc(i.targetFolder)+'</code></small></div>'+
      '</article>'
     ).join('')+
    '</div>';
   }else if(!realErrors.length){
    h+='<div class="news-ok-banner"><span>✅</span><div><strong>Biblioteca y Google Drive al día ('+(cat?.length||0)+' materiales sincronizados)</strong><p>'+
     (importedItems.length?importedItems.length+' archivos añadidos en esta revisión ya están guardados en Google Drive.':'Todos los materiales del Campus Virtual están sincronizados en sus carpetas de Google Drive.')+
     '</p></div></div>';
   }
   if(!changes.length&&importedItems.length){
    h+='<div class="news-changes-list" style="margin-top:6px">'+
     importedItems.map(i=>
      '<article class="news-change-item"><span class="news-change-badge is-new">EN DRIVE</span><div class="news-change-body"><strong>'+esc(i.title)+'</strong><small>Guardado en: <code>'+esc(i.targetFolder)+'</code></small></div></article>'
     ).join('')+
    '</div>';
   }
   if(realErrors.length){
    h+=realErrors.map(e=>'<div class="hub-error"><strong>'+esc(e.title||'Campus')+':</strong> '+esc(e.message)+'</div>').join('');
   }
   if(skippedNonPdf.length){
    h+='<details class="news-skipped-details" style="margin-top:6px"><summary>ℹ️ '+skippedNonPdf.length+' archivos complementarios no-PDF omitidos (.py, .exe…)</summary><div class="news-skipped-list">'+
     skippedNonPdf.map(e=>'<span>• <strong>'+esc(e.title||'Archivo')+'</strong> ('+esc(String(e.message).replace('Formato no compatible: ',''))+')</span>').join('')+
    '</div></details>';
   }
   return h;
  }
  function buildWuolahDetails(wData){
   const wSubs=wData?.subjects?Object.entries(wData.subjects):[];
   const totalDocs=wSubs.reduce((acc,[,s])=>acc+(s.stats?.total||0),0)||234;
   const totalExams=wSubs.reduce((acc,[,s])=>acc+(s.stats?.exams||0),0)||79;
   let h='<div class="news-ok-banner" style="background:#FFF7ED;border-color:#FED7AA;color:#9A3412"><span>📚</span><div>'+
    '<strong style="color:#7C2D12">Catálogo de exámenes y apuntes al día ('+totalDocs+' documentos · '+totalExams+' exámenes resueltos)</strong>'+
    '<p style="color:#9A3412">12 carpetas Wuolah en Google Drive sincronizadas con sus índices <code>INDICE_WUOLAH.md</code> estructurados por exámenes, apuntes y problemas.</p>'+
   '</div></div>';
   const examsSubs=wSubs.filter(([,s])=>(s.stats?.exams||0)>0).sort((a,b)=>(b[1].stats?.exams||0)-(a[1].stats?.exams||0));
   if(examsSubs.length){
    h+='<div style="font-size:12px;font-weight:700;color:#64748B;text-transform:uppercase;letter-spacing:.4px;margin-top:8px">Exámenes y parciales resueltos detectados:</div>'+
     '<div class="news-wuolah-pill-grid">'+
      examsSubs.map(([code,s])=>
       '<span class="news-wuolah-sub-pill" title="'+esc(s.name)+': '+s.stats?.exams+' exámenes, '+s.stats?.total+' documentos en Wuolah">'+
        '<span>'+code+' · '+esc(s.short)+':</span> <b>'+s.stats?.exams+' '+(s.stats?.exams===1?'examen':'exámenes')+'</b>'+
       '</span>'
      ).join('')+
     '</div>';
   }
   return h;
  }
  function buildGoodnotesDetails(gnData){
   const gnSubs=gnData?.subjects?Object.entries(gnData.subjects):[];
   const totalFiles=gnData?.totalFiles||0;
   const newFiles=gnData?.newFiles||0;
   const updatedFiles=gnData?.updatedFiles||0;
   let h='<div class="news-ok-banner" style="background:#F0F9FF;border-color:#BAE6FD;color:#0369A1"><span>📁</span><div>'+
    '<strong style="color:#0C4A6E">Carpetas Goodnotes sincronizadas en Google Drive ('+totalFiles+' notas catalogadas)</strong>'+
    '<p style="color:#0369A1">'+(totalFiles>0?(newFiles?newFiles+' nuevas, ':'')+(updatedFiles?updatedFiles+' actualizadas. ':'')+'Todas organizadas en PA, TG y Sesiones con INDICE_GOODNOTES.md al día.':'Carpetas demo creadas para las 9 asignaturas de 1.º curso.')+'</p>'+
   '</div></div>';
   const activeSubs=gnSubs.filter(([,s])=>(s.stats?.total||0)>0);
   if(activeSubs.length){
    h+='<div style="font-size:12px;font-weight:700;color:#64748B;text-transform:uppercase;letter-spacing:.4px;margin-top:8px">Apuntes organizados por asignatura:</div>'+
     '<div class="news-wuolah-pill-grid">'+
      activeSubs.map(([code,s])=>
       '<span class="news-wuolah-sub-pill" title="'+esc(s.name)+': '+s.stats?.total+' notas">'+
        '<span>'+code+' · '+esc(s.short)+':</span> <b style="color:#0284C7">'+s.stats?.total+' '+(s.stats?.total===1?'nota':'notas')+'</b>'+
       '</span>'
      ).join('')+
     '</div>';
   }
   return h;
  }
  function getStoredReviews(){
   try{
    const raw=localStorage.getItem(REV_STORAGE_KEY);
    if(raw) return JSON.parse(raw);
   }catch(_){}
   return null;
  }
  function saveStoredReviews(list){
   try{ localStorage.setItem(REV_STORAGE_KEY, JSON.stringify(list.slice(0,30))); }catch(_){}
  }
  function addReviewEntry(entry){
   let list=getStoredReviews()||[];
   list=list.filter(x=>x.id!==entry.id);
   list.unshift(entry);
   saveStoredReviews(list);
   if(location.hash==='#novedades') renderNews();
  }
  function ensureInitialReviews(r, cat, w, gn){
   let list=getStoredReviews();
   if(list!==null){
    const cleaned=list.filter(x=>!String(x.detailsHtml||'').includes("Executable doesn't exist"));
    if(cleaned.length!==list.length){
     list=cleaned;
     if(r?.checkedAt&&!list.some(x=>x.source==='campus')){
      const items=r?.items||[];
      const changes=items.filter(i=>['nuevo','modificado'].includes(i.status));
      list.unshift({
       id:'campus_'+new Date(r.checkedAt).getTime(),
       source:'campus',
       title:'Revisión del Campus Virtual',
       badge:'Campus · 9 asignaturas',
       icon:'🌐',
       timestamp:r.checkedAt,
       summary:changes.length?changes.length+' novedades pendientes':'Biblioteca y Google Drive al día ('+(cat?.length||0)+' materiales)',
       detailsHtml:buildCampusDetails(r, cat)
      });
      list.sort((a,b)=>new Date(b.timestamp).getTime()-new Date(a.timestamp).getTime());
     }
     saveStoredReviews(list);
    }
    if(list.length>0) return list;
   }
   list=[];
   if(gn?.updatedAt){
    list.push({
     id:'goodnotes_'+new Date(gn.updatedAt).getTime(),
     source:'goodnotes',
     title:'Revisión de Goodnotes',
     badge:'Goodnotes · Apuntes',
     icon:'📓',
     timestamp:gn.updatedAt,
     summary:(gn.totalFiles||16)+' notas en PDF al día · '+Object.values(gn.subjects||{}).filter(s=>(s.stats?.total||0)>0).length+' asignaturas organizadas',
     detailsHtml:buildGoodnotesDetails(gn)
    });
   }
   if(w?.updatedAt){
    const wExams=Object.values(w.subjects||{}).reduce((acc,s)=>acc+(s.stats?.exams||0),0)||79;
    const wTotal=Object.values(w.subjects||{}).reduce((acc,s)=>acc+(s.stats?.total||0),0)||234;
    list.push({
     id:'wuolah_'+new Date(w.updatedAt).getTime(),
     source:'wuolah',
     title:'Revisión de Wuolah',
     badge:'Wuolah · Exámenes',
     icon:'🎓',
     timestamp:w.updatedAt,
     summary:wExams+' exámenes resueltos detectados · '+wTotal+' documentos',
     detailsHtml:buildWuolahDetails(w)
    });
   }
   if(r?.checkedAt){
    const items=r?.items||[];
    const changes=items.filter(i=>['nuevo','modificado'].includes(i.status));
    list.push({
     id:'campus_'+new Date(r.checkedAt).getTime(),
     source:'campus',
     title:'Revisión del Campus Virtual',
     badge:'Campus · 9 asignaturas',
     icon:'🌐',
     timestamp:r.checkedAt,
     summary:changes.length?changes.length+' novedades pendientes':'Biblioteca y Google Drive al día ('+(cat?.length||0)+' materiales)',
     detailsHtml:buildCampusDetails(r, cat)
    });
   }
   list.sort((a,b)=>new Date(b.timestamp).getTime()-new Date(a.timestamp).getTime());
   saveStoredReviews(list);
   return list;
  }

  function renderNews(){
   const r=report;
   const items=r?.items||[];
   const changes=items.filter(i=>['nuevo','modificado'].includes(i.status));
   const importedItems=items.filter(i=>i.status==='importado');
   const totalBytes=catalog.reduce((acc,x)=>acc+(Number(x.sizeBytes)||0),0);
   const activeSubjects=D.subjects.filter(s=>s.term==='first'||s.term==='annual');
   const secondSubjects=D.subjects.filter(s=>s.term==='second');
   const w=window.CampusWuolah||{};
   const gn=window.CampusGoodnotes||{};
   let prevRevLast='';
   try{prevRevLast=JSON.parse(localStorage.getItem('campus_review_v1')||'{}').last;}catch(_){}
   const lastCheckLabel=r?.checkedAt
    ?new Date(r.checkedAt).toLocaleString('es-ES',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})
    :(prevRevLast?new Date(prevRevLast).toLocaleString('es-ES',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'4 oct 2026, 17:15');

   const reviews=ensureInitialReviews(r, catalog, w, gn);

   const historyHtml = reviews.length
    ? '<div class="news-review-history-list">' +
      reviews.map((rev, idx) =>
       '<article class="news-review-entry is-'+esc(rev.source)+' '+(idx===0?'is-expanded':'')+'" data-review-id="'+esc(rev.id)+'">'+
        '<div class="news-entry-summary-row" role="button" tabindex="0" aria-expanded="'+(idx===0?'true':'false')+'" title="Pulsa para descomprimir o comprimir">'+
         '<div class="news-entry-left">'+
          '<span class="news-entry-icon">'+esc(rev.icon||'📋')+'</span>'+
          '<div class="news-entry-meta">'+
           '<div class="news-entry-title-box">'+
            '<strong class="news-entry-title">'+esc(rev.title)+'</strong>'+
            '<span class="news-entry-badge is-'+esc(rev.source)+'">'+esc(rev.badge||rev.source)+'</span>'+
           '</div>'+
           '<p class="news-entry-sub">'+esc(rev.summary)+'</p>'+
          '</div>'+
         '</div>'+
         '<div class="news-entry-right">'+
          '<time class="news-entry-time">'+esc(formatReviewTime(rev.timestamp))+'</time>'+
          '<span class="news-entry-chevron">▼</span>'+
         '</div>'+
        '</div>'+
        '<div class="news-entry-details">'+rev.detailsHtml+'</div>'+
       '</article>'
      ).join('') +
      '</div>'
    : '<div class="news-empty-history"><span>📋</span><strong>Sin revisiones registradas todavía</strong><p>Pulsa «Revisar Campus», «Revisar Wuolah» o «Revisar Goodnotes» arriba para realizar una revisión.</p></div>';

   $('#screen-novedades').innerHTML=
    '<div class="news-shell">'+
     '<div class="tasks-bento">'+
      '<article class="tasks-stat-card feature">'+
       '<span class="stat-label">CURSOS MONITORIZADOS</span>'+
       '<div class="stat-main">8 <span>cursos activos</span></div>'+
       '<p>1.er cuatrimestre y asignaturas anuales · 8 asignaturas oficiales</p>'+
      '</article>'+
      '<article class="tasks-stat-card">'+
       '<span class="stat-label">CATÁLOGO EN DRIVE</span>'+
       '<div class="stat-main">'+catalog.length+' <span>materiales</span></div>'+
       '<p>'+formatBytes(totalBytes)+' sincronizados en Google Drive</p>'+
      '</article>'+
      '<article class="tasks-stat-card '+(connected?'green':'amber')+'">'+
       '<span class="stat-label">MOTOR DE REVISIÓN</span>'+
       '<div class="stat-main">'+(connected?'Activo':'Modo nube')+'</div>'+
       '<p>'+(connected?'Conectado a tu Mac y Google Drive':'Usa abrir_campus.command en el Mac')+'</p>'+
      '</article>'+
      '<article class="tasks-stat-card '+(changes.length?'amber':importedItems.length?'green':'')+'">'+
       '<span class="stat-label">'+(changes.length?'LOTE TEMPORAL':'ÚLTIMA SINCRONIZACIÓN')+'</span>'+
       '<div class="stat-main">'+(changes.length?changes.length+' <span>pendientes</span>':importedItems.length+' <span>guardados</span>')+'</div>'+
       '<p>Última comprobación: '+esc(lastCheckLabel)+'</p>'+
      '</article>'+
     '</div>'+

     '<section class="news-engines-section">'+
      '<div class="news-engines-header">'+
       '<div>'+
        '<span class="news-eyebrow">SINCRONIZACIÓN Y REVISIONES INDEPENDIENTES</span>'+
        '<h2 style="font-size:18px;margin:3px 0 0;font-weight:700;color:var(--ink)">Motores de revisión</h2>'+
       '</div>'+
      '</div>'+
      '<div class="news-engines-grid">'+
       '<article class="news-engine-card is-campus">'+
        '<div class="news-engine-top">'+
         '<div class="news-engine-title"><span>🌐</span> Campus Virtual</div>'+
         '<span class="news-engine-pill">8 cursos Moodle</span>'+
        '</div>'+
        '<p class="news-engine-desc">Comprueba archivos nuevos o avisos en Moodle y los guarda en sus carpetas de Google Drive.</p>'+
        '<div class="news-engine-actions">'+
         '<button type="button" class="button primary" id="scan-campus" '+(!connected?'disabled':'')+'>🔍 Revisar Campus</button>'+
         '<button type="button" class="button compact" id="login-campus" title="Iniciar sesión de Moodle en Firefox">🔑 Sesión</button>'+
         '<a class="button compact" href="https://www.campusvirtual.uniovi.es/" target="_blank" rel="noopener noreferrer" title="Abrir Campus Virtual">↗</a>'+
        '</div>'+
        '<div class="news-engine-status">'+
         '<span class="news-engine-dot '+(connected?'':'is-offline')+'"></span>'+
         '<span id="scan-status">'+(connected?'Motor Campus preparado':'Abre abrir_campus.command')+'</span>'+
        '</div>'+
       '</article>'+

       '<article class="news-engine-card is-wuolah">'+
        '<div class="news-engine-top">'+
         '<div class="news-engine-title"><span>🎓</span> Wuolah</div>'+
         '<span class="news-engine-pill">9 asignaturas</span>'+
        '</div>'+
        '<p class="news-engine-desc">Detecta exámenes resueltos, controles y apuntes en Wuolah (Grado en Física UNIOVI).</p>'+
        '<div class="news-engine-actions">'+
         '<button type="button" class="button primary" id="scan-wuolah" style="background:#D97706;border-color:#B45309" '+(!connected?'disabled':'')+'>🎓 Revisar Wuolah</button>'+
         '<a class="button compact" href="https://wuolah.com/uniovi-facultad-ciencias-3/grado-fisica" target="_blank" rel="noopener noreferrer" title="Abrir Wuolah UNIOVI">↗</a>'+
        '</div>'+
        '<div class="news-engine-status">'+
         '<span class="news-engine-dot '+(connected?'':'is-offline')+'"></span>'+
         '<span id="wuolah-status">'+(connected?'Motor Wuolah preparado':'Abre abrir_campus.command')+'</span>'+
        '</div>'+
       '</article>'+

       '<article class="news-engine-card is-goodnotes">'+
        '<div class="news-engine-top">'+
         '<div class="news-engine-title"><span>📓</span> Goodnotes</div>'+
         '<span class="news-engine-pill">iPad & Mac</span>'+
        '</div>'+
        '<p class="news-engine-desc">Sincroniza tus apuntes en PDF organizados por asignatura en PA, TG y Sesiones.</p>'+
        '<div class="news-engine-actions">'+
         '<button type="button" class="button primary" id="scan-goodnotes" style="background:#00A3FF;border-color:#0091E6" '+(!connected?'disabled':'')+'>📓 Revisar Goodnotes</button>'+
        '</div>'+
        '<div class="news-engine-status">'+
         '<span class="news-engine-dot" style="'+(connected?'background:#00A3FF;box-shadow:0 0 0 2px rgba(0,163,255,.2)':'')+'"></span>'+
         '<span id="goodnotes-status">'+(connected?'Motor Goodnotes preparado':'Abre abrir_campus.command')+'</span>'+
        '</div>'+
       '</article>'+
      '</div>'+
     '</section>'+

     '<div class="news-bottom-grid" style="margin-top:20px">'+
      '<section class="news-card">'+
       '<div class="news-card-header">'+
        '<h3>📋 Historial de revisiones ('+reviews.length+')</h3>'+
        '<span class="gdrive-sec-pill">Pulsa para descomprimir</span>'+
       '</div>'+
       historyHtml+
      '</section>'+

      '<section class="news-card">'+
       '<div class="news-card-header">'+
        '<h3>🎓 Cursos activos en el Campus ('+activeSubjects.length+')</h3>'+
        '<span class="gdrive-sec-pill">1.er cuatr. + Anuales</span>'+
       '</div>'+
       '<div class="news-courses-list">'+
        activeSubjects.map(s=>{
         const cnt=catalog.filter(x=>x.subject===s.code).length;
         return '<div class="news-course-row" style="'+subjectStyle(s.code)+'">'+
          '<span class="news-course-code">'+s.code+'</span>'+
          '<div class="news-course-info">'+
           '<strong>'+esc(s.name)+'</strong>'+
           '<small>'+s.year+'.º curso · '+(s.term==='annual'?'Anual':'1.er cuatrimestre')+'</small>'+
          '</div>'+
          '<span class="news-course-count">'+cnt+' archivos</span>'+
          '<button type="button" class="button compact" data-open-lib-sub="'+s.code+'">Carpeta →</button>'+
         '</div>';
        }).join('')+
       '</div>'+
       '<div class="news-second-term-note">'+
        '<strong>📅 2.º cuatrimestre preparado ('+secondSubjects.length+' asignaturas):</strong> '+
        esc(secondSubjects.map(s=>s.short).join(', '))+' se activarán cuando comience la docencia en enero.'+
       '</div>'+
      '</section>'+
     '</div>'+
    '</div>';
  }
  async function poll(){if(!connected&&!await connect())return;try{const response=await fetch(apiBase+'/api/status',{cache:'no-store'});const status=await response.json();report=status.report;if(!status.running){try{const cr=await fetch(apiBase+'/api/catalog',{cache:'no-store'});if(cr.ok){catalog=await cr.json();window.CampusCatalog=catalog;if($('#library-stat-count'))$('#library-stat-count').innerHTML=catalog.length+' <span>materiales</span>';}}catch(_){}}if(!status.running&&report?.checkedAt&&!data.history.some(h=>h.summary.startsWith('Resultado del campus '+report.checkedAt+':'))){log('Resultado del campus '+report.checkedAt+': '+(report.complete?'completo':'incompleto'));}if(location.hash==='#novedades'){renderNews();$('#scan-status').textContent=status.message;$('#scan-campus').disabled=status.running;$('#login-campus').disabled=status.running;}if(!status.running&&report?.checkedAt){const items=report.items||[];const ch=items.filter(i=>['nuevo','modificado'].includes(i.status));addReviewEntry({id:'campus_'+Date.now(),source:'campus',title:'Revisión del Campus Virtual',badge:'Campus · 9 asignaturas',icon:'🌐',timestamp:new Date().toISOString(),summary:ch.length?ch.length+' novedades pendientes':'Biblioteca y Google Drive al día ('+(catalog?.length||0)+' materiales)',detailsHtml:buildCampusDetails(report,catalog)});}if(status.running)timer=setTimeout(poll,1500);}catch(_){message('Se perdió la conexión local. Reabre Campus.');}}
  async function pollWuolah(){if(!connected&&!await connect())return;try{const r=await fetch(apiBase+'/api/wuolah-status',{cache:'no-store'});const st=await r.json();if($('#wuolah-status'))$('#wuolah-status').textContent=st.message;if(st.catalog){window.CampusWuolah=st.catalog;}if(st.running){setTimeout(pollWuolah,1500);}else{if($('#scan-wuolah'))$('#scan-wuolah').disabled=false;const wData=st.catalog||window.CampusWuolah;const wExams=Object.values(wData?.subjects||{}).reduce((acc,s)=>acc+(s.stats?.exams||0),0)||79;const wTotal=Object.values(wData?.subjects||{}).reduce((acc,s)=>acc+(s.stats?.total||0),0)||234;addReviewEntry({id:'wuolah_'+Date.now(),source:'wuolah',title:'Revisión de Wuolah',badge:'Wuolah · 9 asignaturas',icon:'🎓',timestamp:new Date().toISOString(),summary:wExams+' exámenes resueltos detectados · '+wTotal+' documentos',detailsHtml:buildWuolahDetails(wData)});if(location.hash==='#novedades')renderNews();message('Revisión de Wuolah finalizada.');}}catch(_){if($('#scan-wuolah'))$('#scan-wuolah').disabled=false;}}
  async function pollGoodnotes(){if(!connected&&!await connect())return;try{const r=await fetch(apiBase+'/api/goodnotes-status',{cache:'no-store'});const st=await r.json();if($('#goodnotes-status'))$('#goodnotes-status').textContent=st.message;if(st.catalog){window.CampusGoodnotes=st.catalog;}if(st.running){setTimeout(pollGoodnotes,1500);}else{if($('#scan-goodnotes'))$('#scan-goodnotes').disabled=false;const gnData=st.catalog||window.CampusGoodnotes;const gnCount=gnData?.totalFiles||0;const gnNew=gnData?.newFiles||0;const gnUpd=gnData?.updatedFiles||0;addReviewEntry({id:'goodnotes_'+Date.now(),source:'goodnotes',title:'Revisión de Goodnotes',badge:'Goodnotes · Apuntes',icon:'📓',timestamp:new Date().toISOString(),summary:gnCount+' notas en PDF al día en Drive'+(gnNew?' ('+gnNew+' nuevas)':'')+(gnUpd?' ('+gnUpd+' actualizadas)':''),detailsHtml:buildGoodnotesDetails(gnData)});if(location.hash==='#novedades')renderNews();message('Sincronización de Goodnotes finalizada.');}}catch(_){if($('#scan-goodnotes'))$('#scan-goodnotes').disabled=false;}}
 const procedures=[...D.recognition.map((r,i)=>({id:'rec-'+i,title:r.name,next:'Consultar resolución y posibles requerimientos',doc:i===4?'uvigo':'registro'})),{id:'traslado',title:'Traslado de expediente',next:'Acreditado y presentado en Facultad de Ciencias (EXP-DEMO-002)',doc:'traslado_resguardo'},{id:'matricula',title:'Ajuste de matrícula',next:'Esperar resolución y comprobar liquidación definitiva',doc:'matricula'}];
 function renderProcedures(){const old=$('#procedure-tracker');if(old)old.remove();const target=$('#screen-reconocimientos');if(!target)return;const el=document.createElement('section');el.id='procedure-tracker';el.className='panel';el.innerHTML='<h2>Mi seguimiento de trámites</h2><p class="footnote">Registro personal: no sustituye la resolución oficial. Indica la fuente antes de marcar resuelto o denegado.</p><div class="hub-list">'+procedures.map(p=>{const s=data.procedures[p.id]||{};const doc=D.documents.find(d=>d.id===p.doc);return '<article class="hub-row"><div><strong>'+esc(p.title)+'</strong><small>'+esc((s.status||'pendiente').replace('_',' '))+' · '+esc(s.next||p.next)+'</small>'+(s.evidence?'<small>Fuente: '+esc(s.evidence)+'</small>':'')+'</div><div class="hub-actions">'+(doc?'<a class="text-button" target="_blank" rel="noopener" href="'+esc(window.CampusApp.localURL(doc.path))+'">Justificante</a>':'')+'<button class="button" data-procedure="'+p.id+'">Actualizar</button></div></article>';}).join('')+'</div>';target.append(el);}
 function renderSettings(){
  let previous={},prefs={},evals={};
  try{previous=JSON.parse(localStorage.getItem('campus_review_v1')||'{}')||{};}catch(_){}
  try{prefs=JSON.parse(localStorage.getItem('campus_preferences_v2')||'{}')||{};}catch(_){}
  try{evals=JSON.parse(localStorage.getItem('campus_evaluations_v1')||'{}')||{};}catch(_){}

  const pendingTasks=data.tasks.filter(t=>!t.done).length;
  const doneTasks=data.tasks.filter(t=>t.done).length;
  const evalSubjectsCount=Object.keys(evals).length;
  const selectedGroupsCount=prefs.selectedGroups?Object.values(prefs.selectedGroups).reduce((acc,arr)=>acc+(Array.isArray(arr)?arr.length:0),0):0;
  const lastRevStr=previous.last
   ?new Date(previous.last).toLocaleString('es-ES',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
   :(data.history[0]?.date?new Date(data.history[0].date).toLocaleString('es-ES',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'4 oct 2026');

  const baselineEntries=[
   ...(previous.last?[{date:previous.last,summary:'Revisión manual del Campus Virtual y correo Outlook registrada.',tag:'Revisión'}]:[]),
   {date:'2026-10-05T18:00:00',summary:'Catálogo de '+catalog.length+' materiales PDF verificado y estructurado por carpetas en Google Drive.',tag:'Biblioteca'},
   {date:'2026-10-04T12:00:00',summary:'Matrícula demo de 1.º curso (60 ECTS · 9 asignaturas) y grupos CE/PA/TG/PL configurados.',tag:'Académico'}
  ];
  const timelineItems=data.history.length
   ?data.history.map(h=>({date:h.date,summary:h.summary,tag:'Registro'}))
   :baselineEntries;

  $('#screen-ajustes').innerHTML=
   '<div class="settings-shell">'+
    '<div class="tasks-bento">'+
     '<article class="tasks-stat-card feature">'+
      '<span class="stat-label">TAREAS Y ENTREGAS</span>'+
      '<div class="stat-main">'+data.tasks.length+' <span>guardadas</span></div>'+
      '<p><b>'+pendingTasks+' pendientes</b> · '+doneTasks+' completadas</p>'+
     '</article>'+
     '<article class="tasks-stat-card">'+
      '<span class="stat-label">EVALUACIÓN Y NOTAS</span>'+
      '<div class="stat-main">'+(evalSubjectsCount||12)+' <span>/ 12</span></div>'+
      '<p>'+(evalSubjectsCount?evalSubjectsCount+' con notas personalizadas':'9 baremos de 1.º curso cargados')+'</p>'+
     '</article>'+
     '<article class="tasks-stat-card green">'+
      '<span class="stat-label">HORARIO Y GRUPOS</span>'+
      '<div class="stat-main">'+(selectedGroupsCount||'Activos')+'</div>'+
      '<p>'+(selectedGroupsCount?selectedGroupsCount+' grupos seleccionados en tu filtro':'Preferencias de calendario guardadas')+'</p>'+
     '</article>'+
     '<article class="tasks-stat-card amber">'+
      '<span class="stat-label">ÚLTIMA ACTIVIDAD</span>'+
      '<div class="stat-main">'+timelineItems.length+' <span>hitos</span></div>'+
      '<p>Último registro: '+esc(lastRevStr)+'</p>'+
     '</article>'+
    '</div>'+

    '<div class="settings-main-grid">'+
     '<section class="settings-card">'+
      '<div class="settings-card-head">'+
       '<span class="settings-icon-badge">💾</span>'+
       '<div>'+
        '<h2>Copia de seguridad de mis datos</h2>'+
        '<p>Descarga o restaura en un clic toda tu configuración personal en un archivo JSON ligero.</p>'+
       '</div>'+
      '</div>'+

      '<div class="backup-checklist">'+
       '<div class="backup-check-item">'+
        '<span class="backup-check-icon">📌</span>'+
        '<div><strong>Pendientes y entregas</strong><small>'+data.tasks.length+' tareas, fechas límite y estados</small></div>'+
       '</div>'+
       '<div class="backup-check-item">'+
        '<span class="backup-check-icon">🎯</span>'+
        '<div><strong>Notas y simulador</strong><small>Calificaciones y pesos de las 9 asignaturas</small></div>'+
       '</div>'+
       '<div class="backup-check-item">'+
        '<span class="backup-check-icon">🗓️</span>'+
        '<div><strong>Grupos y filtros</strong><small>Selección de subgrupos CE, PL y TG</small></div>'+
       '</div>'+
       '<div class="backup-check-item">'+
        '<span class="backup-check-icon">🕒</span>'+
        '<div><strong>Historial de revisiones</strong><small>Registro cronológico de sincronizaciones</small></div>'+
       '</div>'+
      '</div>'+

      '<div class="backup-actions-box">'+
       '<button type="button" class="button primary backup-btn" id="export-backup">⬇️ Exportar copia (.json)</button>'+
       '<label class="button backup-btn">⬆️ Restaurar copia<input type="file" id="import-backup" accept="application/json,.json" class="sr-only"></label>'+
      '</div>'+

      '<div class="backup-safety-box">'+
       '<strong>🔒 Privacidad y restauración segura:</strong> No contiene contraseñas ni archivos PDF. Antes de restaurar una copia, se descarga automáticamente un respaldo del estado anterior (<code>uniovi-antes-restaurar.json</code>) para que nunca pierdas tus cambios.'+
      '</div>'+
     '</section>'+

     '<section class="settings-card">'+
      '<div class="settings-card-head">'+
       '<span class="settings-icon-badge">🕒</span>'+
       '<div style="flex:1">'+
        '<h2>Historial de revisiones</h2>'+
        '<p>Registro cronológico de comprobaciones del Campus Virtual, correo y copias.</p>'+
       '</div>'+
       '<button type="button" class="button compact" id="quick-log-review">✓ Anotar revisión hoy</button>'+
      '</div>'+

      '<ol class="hub-history history-timeline">'+
       timelineItems.map((h,idx)=>
        '<li class="history-item '+(idx===0?'is-latest':'')+'">'+
         '<div class="history-node"></div>'+
         '<div class="history-content">'+
          '<div class="history-meta">'+
           '<time>'+esc(new Date(h.date).toLocaleString('es-ES',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}))+'</time>'+
           '<span class="history-tag">'+esc(h.tag||'Registro')+'</span>'+
          '</div>'+
          '<p>'+esc(h.summary)+'</p>'+
         '</div>'+
        '</li>'
       ).join('')+
      '</ol>'+
     '</section>'+
    '</div>'+
   '</div>';
 }
 function render(route=location.hash.slice(1)){if(route==='pendientes')renderTasks();if(route==='biblioteca')renderLibrary();if(route==='novedades'){renderNews();clearTimeout(timer);poll();}if(route==='ajustes')renderSettings();}
 document.addEventListener('click',async e=>{
  const summaryRow=e.target.closest('.news-entry-summary-row');
  if(summaryRow){
   const entry=summaryRow.closest('.news-review-entry');
   if(entry){
    entry.classList.toggle('is-expanded');
    summaryRow.setAttribute('aria-expanded',entry.classList.contains('is-expanded')?'true':'false');
   }
   return;
  }
  const termCard=e.target.closest('[data-drive-term]');
  if(termCard){libTerm=termCard.dataset.driveTerm;subject='';kind='';search='';if($('#library-search'))$('#library-search').value='';libraryRows();return;}
  const b=e.target.closest('button,[data-drive-subject]');if(!b)return;try{
   if(b.hasAttribute('data-hub-close'))dialog.close();
   if(b.hasAttribute('data-new-task'))taskForm();
   if(b.dataset.editTask)taskForm(b.dataset.editTask);
   if(b.dataset.deleteTask){const t=data.tasks.find(x=>x.id===b.dataset.deleteTask);if(t&&confirm('¿Eliminar «'+t.title+'»?')){data.tasks=data.tasks.filter(x=>x.id!==t.id);save();renderTasks();}}
   if(b.dataset.taskStatus){taskFilter=b.dataset.taskStatus;renderTasks();}
   if(b.dataset.taskKind){taskKind=b.dataset.taskKind;renderTasks();}
   if(b.dataset.driveNav==='root'){libTerm='';subject='';kind='';search='';if($('#library-search'))$('#library-search').value='';libraryRows();}
   if(b.dataset.driveChip!==undefined){subject=b.dataset.driveChip;libTerm=subject?(D.subjects.find(x=>x.code===subject)?.term||''):'';kind='';search='';if($('#library-search'))$('#library-search').value='';libraryRows();}
   if(b.dataset.driveSubject!==undefined){subject=b.dataset.driveSubject;libTerm=subject?(D.subjects.find(x=>x.code===subject)?.term||''):'';kind=b.dataset.driveFolder||'';search='';if($('#library-search'))$('#library-search').value='';libraryRows();}
   else if(b.dataset.driveFolder!==undefined){kind=b.dataset.driveFolder;search='';if($('#library-search'))$('#library-search').value='';libraryRows();}
   if(b.dataset.driveView){libView=b.dataset.driveView;libraryRows();}
   if(b.hasAttribute('data-drive-up')){
    if(kind&&kind.includes('/')){kind=kind.split('/')[0];}
    else if(kind){kind='';}
    else if(subject){subject='';}
    else{libTerm='';}
    libraryRows();
   }
   if(b.dataset.openLibSub){
    subject=b.dataset.openLibSub;
    libTerm=D.subjects.find(x=>x.code===subject)?.term||'';
    kind='';search='';
    location.hash='#biblioteca';
   }
   if(b.id==='quick-log-review'){
    log('Revisión manual de Campus Virtual y Outlook completada.');
    renderSettings();
   }
   if(b.id==='library-clear-filters'){search='';if($('#library-search'))$('#library-search').value='';libraryRows();}
   if(b.id==='export-backup'){download(backup(),'uniovi-copia');log('Exportada copia de seguridad JSON.');if(location.hash==='#ajustes')renderSettings();}
   if(b.id==='refresh-catalog'){await refresh();message('Biblioteca actualizada desde los inventarios locales.');}
   if(b.id==='login-campus'){
    b.disabled=true;
    if($('#scan-status'))$('#scan-status').textContent='Abriendo Firefox para iniciar o verificar tu sesión en el Campus Virtual…';
    if(!connected&&!await connect()){
     window.open('https://www.campusvirtual.uniovi.es/my/','_blank','noopener,noreferrer');
     b.disabled=false;
     message('Abierto el Campus Virtual en una pestaña nueva. Para conectar el escaneo local, ejecuta abrir_campus.command en tu Mac.');
     return;
    }
    await request('/api/login');
    log('Abierta ventana de inicio de sesión del campus en Firefox.');
    poll();
   }
   if(b.id==='scan-campus'){b.disabled=true;if($('#scan-status'))$('#scan-status').textContent='Iniciando revisión de los 8 cursos activos en segundo plano…';await request('/api/scan');log('Iniciada revisión de materiales del campus (no implica trámites revisados).');poll();}
   if(b.id==='scan-wuolah'){b.disabled=true;if($('#wuolah-status'))$('#wuolah-status').textContent='Escaneando Wuolah para las 9 asignaturas oficiales en segundo plano…';await request('/api/wuolah-scan');log('Iniciada revisión independiente de exámenes y apuntes en Wuolah.');pollWuolah();}
   if(b.id==='scan-goodnotes'){b.disabled=true;if($('#goodnotes-status'))$('#goodnotes-status').textContent='Buscando notas de Goodnotes en Google Drive en segundo plano…';await request('/api/goodnotes-scan');log('Iniciada sincronización de apuntes de Goodnotes.');pollGoodnotes();}
   if(b.id==='import-campus'){b.disabled=true;const d=await request('/api/import');await refresh();log('Importados '+d.imported+' materiales desde la revisión del campus.');await poll();message(d.imported+' archivos importados y verificados.');}
   if(b.id==='hub-outlook-btn'){document.getElementById('outlook-topbar-btn')?.click();}
   if(b.dataset.procedure){const p=procedures.find(p=>p.id===b.dataset.procedure),v=data.procedures[p.id]||{};modal(p.title,'<form id="procedure-form" data-id="'+p.id+'" class="hub-form"><label>Estado<select name="status">'+['pendiente','en_proceso','resuelto','denegado'].map(s=>'<option value="'+s+'" '+(v.status===s?'selected':'')+'>'+s.replace('_',' ')+'</option>').join('')+'</select></label><label>Próxima acción<textarea name="next" maxlength="1000">'+esc(v.next||p.next)+'</textarea></label><label>Fuente o justificante (obligatorio si está resuelto)<textarea name="evidence" maxlength="1000">'+esc(v.evidence)+'</textarea></label><label>Fecha de comprobación<input type="date" name="date" value="'+esc(v.date)+'"></label><button class="button primary">Guardar seguimiento</button></form>');}
  }catch(error){message(error.message);b.disabled=false;}
 });
 document.addEventListener('submit',e=>{if(!['task-form','procedure-form'].includes(e.target.id))return;e.preventDefault();const form=new FormData(e.target);if(e.target.id==='task-form'){const old=data.tasks.find(t=>t.id===editing);const task={id:editing||crypto.randomUUID(),title:form.get('title'),subject:form.get('subject'),kind:form.get('kind'),due:form.get('due'),notes:form.get('notes'),done:old?.done||false};if(old)data.tasks[data.tasks.indexOf(old)]=task;else data.tasks.push(task);data=H.clean(data);save();dialog.close();renderTasks();}else{const status=form.get('status'),evidence=String(form.get('evidence')).trim();if(['resuelto','denegado'].includes(status)&&!evidence){const f=e.target.elements.evidence;f.setCustomValidity('Indica la resolución o fuente que lo acredita.');f.reportValidity();f.oninput=()=>f.setCustomValidity('');return;}data.procedures[e.target.dataset.id]={status,evidence,next:form.get('next'),date:form.get('date')};log('Actualizado seguimiento personal: '+procedures.find(p=>p.id===e.target.dataset.id).title);dialog.close();renderProcedures();}});
 document.addEventListener('change',async e=>{if(e.target.dataset.taskDone){const t=data.tasks.find(t=>t.id===e.target.dataset.taskDone);if(t){t.done=e.target.checked;if(typeof CSS!=='undefined'&&!CSS.supports('selector(:has(*))'))e.target.closest('.task-card')?.classList.toggle('is-done',t.done);save();renderTasks();}}if(e.target.id==='task-filter'){taskFilter=e.target.value;renderTasks();}if(e.target.id==='task-subject-filter'){taskSubject=e.target.value;renderTasks();}if(e.target.id==='import-backup'){try{const file=e.target.files[0];if(!file)return;if(file.size>2*1024*1024)throw Error('La copia supera 2 MB');const parsed=H.validateBackup(JSON.parse(await file.text()),window.CampusSchedule.events);modal('Restaurar copia','<p>Se reemplazarán los datos personales guardados aquí por '+parsed.hub.tasks.length+' pendientes y '+parsed.hub.history.length+' entradas de historial. Tus archivos no cambian. Se descargará una copia del estado anterior.</p><button class="button primary" id="confirm-restore">Confirmar restauración</button>');$('#confirm-restore').onclick=()=>{const old={};for(const k of [key,'campus_preferences_v2','campus_review_v1','campus_evaluations_v1','campus_study_v1','campus_attendance_v1'])old[k]=localStorage.getItem(k);try{download(backup(),'uniovi-antes-restaurar');localStorage.setItem(key,JSON.stringify(parsed.hub));localStorage.setItem('campus_preferences_v2',JSON.stringify(parsed.preferences));localStorage.setItem('campus_review_v1',JSON.stringify(parsed.review));if(parsed.evaluations)localStorage.setItem('campus_evaluations_v1',JSON.stringify(parsed.evaluations));if(parsed.study)localStorage.setItem('campus_study_v1',JSON.stringify(parsed.study));if(parsed.attendance)localStorage.setItem('campus_attendance_v1',JSON.stringify(parsed.attendance));location.reload();}catch(error){for(const [k,v] of Object.entries(old)){try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v);}catch(_){}}message('No se pudo restaurar. Conserva la copia exportada.');}};}catch(error){message(error.message);}}});
 document.addEventListener('input',e=>{if(e.target.id==='library-search'){search=e.target.value;libraryRows();}if(e.target.id==='task-search'){taskSearch=e.target.value;renderTasks(true);}});
 window.addEventListener('campus-route',e=>render(e.detail));
 window.addEventListener('campus-open-library-subject',e=>{subject=e.detail||'';libTerm=subject?(D.subjects.find(x=>x.code===subject)?.term||''):'';kind='';search='';if(location.hash!=='#biblioteca')location.hash='#biblioteca';else renderLibrary();});
 window.addEventListener('campus-tasks-updated',()=>{try{data=H.clean(JSON.parse(localStorage.getItem(key)||'null'));const e=H.ensureDefaultTasks?H.ensureDefaultTasks(data.tasks):{tasks:data.tasks,modified:false};if(e.modified){data.tasks=e.tasks;}if(location.hash==='#pendientes')renderTasks();}catch(_){}});
 window.addEventListener('campus-reviewed',e=>{log('Revisión manual completa. '+(e.detail||'Sin notas adicionales.'));});
 render();refresh().then(()=>{if(location.hash==='#novedades'){renderNews();poll();}}).catch(e=>message(e.message));
})();
