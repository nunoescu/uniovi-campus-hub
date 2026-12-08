(function(root){
 'use strict';
 const text=(v,n=300)=>typeof v==='string'?v.slice(0,n):'';
 const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2})?$/.test(v)&&Number.isFinite(new Date(v).getTime());
 const obsoleteTaskIds=new Set(['exam-elec-ord','fe-tg-1','fe-tg-2','fe-tg-3','fe-tg-4','myo-tg-1s','em-tg-1s','em-tg-2s','ffm-tg-2s','qm-tg-2s','trlf-tg-2s','myo-tg-2s','edafii-tg-2s']);
 function dedupTaskList(items){
  const seenIds=new Set(),seenSig=new Set(),out=[];
  for(const t of items){
   if(!t||obsoleteTaskIds.has(t.id)||t.subject==='06')continue;
   const sig=(String(t.title||'').trim().toLowerCase())+'|'+(String(t.due||'').slice(0,10))+'|'+(t.subject||'');
   if((t.id&&seenIds.has(t.id))||seenSig.has(sig))continue;
   if(t.id)seenIds.add(t.id);
   seenSig.add(sig);
   out.push(t);
  }
  return out;
 }
 function clean(data){
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Datos inválidos');
  const tasks=Array.isArray(data.tasks)?data.tasks:[];
  const history=Array.isArray(data.history)?data.history:[];
  if(tasks.length>2000||history.length>2000)throw Error('La copia es demasiado grande');
  const procedures={};for(const [key,v] of Object.entries(data.procedures||{})){if(!/^(rec-[0-4]|traslado|matricula)$/.test(key)||!v||typeof v!=='object')continue;procedures[key]={status:['pendiente','en_proceso','resuelto','denegado'].includes(v.status)?v.status:'pendiente',next:text(v.next,1000),evidence:text(v.evidence,1000),date:text(v.date,10)};}
  const mapped=tasks.filter(t=>t&&typeof t==='object'&&text(t.title).trim()&&!obsoleteTaskIds.has(t.id)&&t.subject!=='06').map((t,i)=>({id:text(t.id,80)||'import-'+i,title:text(t.title).trim(),subject:/^\d{2}$/.test(t.subject)&&t.subject!=='06'?t.subject:'',kind:['Tarea','Entrega','Examen','Trámite'].includes(t.kind)?t.kind:'Tarea',due:validDate(t.due)?t.due:'',done:t.done===true,notes:text(t.notes,2000)}));
  return {tasks:dedupTaskList(mapped),history:history.filter(h=>h&&Number.isFinite(h.date)&&h.date>0).map(h=>({date:h.date,summary:text(h.summary,2000)})),procedures};
 }
 function preferences(p,schedule){
  if(!p||typeof p!=='object')p={};const groups={},confirmed={};
  for(const e of schedule){const type=(e.group||'').match(/^[A-Za-z]+/)?.[0];if(!type)continue;const chosen=p.groups?.[e.subject]?.[type];if(chosen===e.group){(groups[e.subject]||={})[type]=chosen;if(p.confirmed?.[e.subject+':'+type]===chosen)confirmed[e.subject+':'+type]=chosen;}}
  return {groups,confirmed,view:p.view==='month'?'month':'week',collapsed:p.collapsed===true,onlyConfirmed:p.onlyConfirmed===true};
 }
 function cleanEvaluations(raw){
  if(root.CampusEvalCore&&root.CampusEvalCore.cleanEvaluations)return root.CampusEvalCore.cleanEvaluations(raw);
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
  const out={};for(const [k,v] of Object.entries(raw)){if(!/^(\d{2}|R[1-9])$/.test(k)||k==='06'||!v||typeof v!=='object')continue;const comps=Array.isArray(v.components)?v.components.map(c=>({id:text(c.id,40),name:text(c.name,100),weight:Number(c.weight)||0,score:typeof c.score==='number'?c.score:null,minScore:typeof c.minScore==='number'?c.minScore:undefined})):[];const entry={mode:v.mode==='extra'?'extra':'ordinaria',components:comps,updatedAt:Number.isFinite(v.updatedAt)?v.updatedAt:Date.now()};if(typeof v.completed==='boolean')entry.completed=v.completed;if(typeof v.finalGradeOverride==='number'&&Number.isFinite(v.finalGradeOverride))entry.finalGradeOverride=v.finalGradeOverride;out[k]=entry;}return out;
 }
 function validateBackup(b,schedule){if(!b||b.type!=='uniovi-backup'||b.version!==1)throw Error('No es una copia compatible de UniOvi');const hub=clean(b.hub);const prefs=preferences(b.preferences,schedule);const last=b.review?.last;const evals=cleanEvaluations(b.evaluations);const out={hub,preferences:prefs,review:{last:Number.isFinite(last)&&last>0&&last<=Date.now()?last:null}};if(Object.keys(evals).length>0)out.evaluations=evals;if(b.study&&Array.isArray(b.study.sessions))out.study={sessions:b.study.sessions};if(b.attendance&&typeof b.attendance==='object'&&!Array.isArray(b.attendance))out.attendance=b.attendance;return out;}
 function sortTasks(tasks){return [...tasks].sort((a,b)=>Number(a.done)-Number(b.done)||(a.due||'9999').localeCompare(b.due||'9999')||a.title.localeCompare(b.title));}
 const defaultTasks=[
  {id:'demo-al-tarea-1',title:'Entrega Tarea 1: Sistemas de Ecuaciones Lineales',subject:'01',kind:'Entrega',due:'2026-10-16T23:55',notes:'Entrega individual en PDF a través del Campus Virtual (ejemplo demo).',done:true},
  {id:'demo-fe-control-1',title:'1.er Control de Seminario: Fundamentos de Electromagnetismo',subject:'02',kind:'Examen',due:'2026-11-05T11:00',notes:'Prueba de evaluación continua en clase de seminario (10%).',done:false},
  {id:'demo-fm-tracker',title:'Entrega Trabajo de Laboratorio (Tracker): Fund. Mecánica',subject:'03',kind:'Entrega',due:'2026-11-30T23:55',notes:'Entrega de análisis de trayectorias en grupo (15%).',done:false},
  {id:'demo-em-tg',title:'Sesión de Tutoría Grupal: Electromagnetismo',subject:'12',kind:'Examen',due:'2026-12-10T18:00',notes:'Resolución evaluable de problemas en equipo.',done:false},
  {id:'demo-exam-fm',title:'Examen Ordinario: Fundamentos de Mecánica',subject:'03',kind:'Examen',due:'2026-12-21T09:30',notes:'Convocatoria ordinaria 1S (ejemplo demo).',done:false},
  {id:'demo-exam-em',title:'Examen Parcial 1: Electromagnetismo',subject:'12',kind:'Examen',due:'2027-01-11T16:00',notes:'Primer parcial de la asignatura anual (ejemplo demo).',done:false}
 ];
 const defById=Object.fromEntries(defaultTasks.map(d=>[d.id,d]));
 const siesSyncIds=new Set(['edafi-trabajo-tg','termo-foro-pa','em-tg1-s1','fe-tg6-s1','termo-tg1','fm-entrega-cinematica','al-tarea-1','em-tg-p1','fe-tg6-s2','mmi-ctrl1','myo-ctrl1','fm-entrega-dinamica','fe-control-1','em-tg1-s3','edafi-recepcion-tg','algebra-control','fe-tg6-s3','al-tg3-s3','al-tarea-2','edafi-exposicion-tg','termo-tg2','fm-entrega-energia','fe-control-2','tracker-entrega','em-tg1-s4','fe-tg6-s4','mmi-ctrl2','al-tarea-3','fm-entrega-sistemas','edafi-entrega-pl','inicio-clases-2s','em-tg1-s5','termo-tg3','em-tg1-s6','em-tg1-s7','termo-tg4','em-tg1-s8','edafii-pl-2s']);
 function ensureDefaultTasks(tasks){
  const raw=Array.isArray(tasks)?tasks:[];
  let list=dedupTaskList(raw.map(t=>t?Object.assign({},t):null)).filter(t=>t&&t.id!=='edafi-exp-tg'&&t.id!=='termo-exp-pa1');
  let modified=list.length!==raw.length;
  for(const t of list){
   if(t.id==='exam-qm-ord'&&t.due==='2027-05-13T09:30'){t.due='2027-05-21T09:30';t.notes='Convocatoria ordinaria 2S oficial (Facultad de Ciencias, QF 2.º curso). Examen final escrito 70%.';modified=true;}
   if(siesSyncIds.has(t.id)&&defById[t.id]){
    const d=defById[t.id];
    if(t.title!==d.title||t.due!==d.due||t.notes!==d.notes){t.title=d.title;t.due=d.due;t.notes=d.notes;modified=true;}
    if((t.id==='termo-foro-pa'||t.id==='al-tarea-1'||t.id==='edafi-trabajo-tg'||t.id==='termo-tg1'||t.id==='em-tg1-s1'||t.id==='fe-tg6-s1'||t.id==='em-tg-p1'||t.id==='fe-tg6-s2'||t.id==='fe-control-1')&&!t.done){t.done=true;modified=true;}
   }
  }
  const map=new Set(list.filter(t=>t&&t.id).map(t=>t.id));
  for(const def of defaultTasks){
   if(!map.has(def.id)){
    list.push(Object.assign({},def));
    map.add(def.id);
    modified=true;
   }
  }
  return {tasks:list,modified};
 }
 const api={clean,preferences,validateBackup,sortTasks,cleanEvaluations,defaultTasks,ensureDefaultTasks};root.CampusHubCore=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);

