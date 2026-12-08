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
 const defaultTasks=[{"id": "demo-al-t1", "title": "Entrega Tarea 1: Matrices y Sistemas", "subject": "03", "kind": "Entrega", "due": "2026-10-16T23:55", "done": true, "notes": "Entrega individual en PDF en el Campus Virtual (2.5% de la nota final)."}, {"id": "demo-inf-p1", "title": "Práctica 1 (PL2 · Python): Fundamentos y bucles", "subject": "07", "kind": "Entrega", "due": "2026-10-21T23:55", "done": true, "notes": "Notebook .ipynb entregado en Moodle (10% de la nota final)."}, {"id": "demo-fe-c1", "title": "1.er Control de Seminario: Fund. Electromagnetismo", "subject": "04", "kind": "Examen", "due": "2026-11-05T10:00", "done": true, "notes": "Control en aula B02 (PA1 · 10% de la nota final)."}, {"id": "demo-cdi-c1", "title": "Control de problemas 1S: Cálculo Dif. e Integral", "subject": "01", "kind": "Examen", "due": "2026-11-12T09:00", "done": true, "notes": "Prueba de derivación y series en PA1 (10% de la nota final)."}, {"id": "demo-al-mid", "title": "Control Intermedio: Álgebra Lineal", "subject": "03", "kind": "Examen", "due": "2026-11-19T09:00", "done": true, "notes": "Control de Bloques 1 y 2 en PA1 (20% de la nota final)."}, {"id": "demo-fm-tracker", "title": "Entrega Trabajo Grupal Tracker: Fund. Mecánica", "subject": "05", "kind": "Entrega", "due": "2026-11-30T23:55", "done": true, "notes": "Fichero .trz y vídeo explicativo de análisis de trayectorias (15%)."}, {"id": "demo-fe-tg4", "title": "4.ª Tutoría Grupal (TG3): Fund. Electromagnetismo", "subject": "04", "kind": "Examen", "due": "2026-12-10T13:00", "done": false, "notes": "Resolución evaluable de ejercicios de campo magnético en equipo (Aula S02)."}, {"id": "demo-fe-c3", "title": "3.er Control de Seminario: Fund. Electromagnetismo", "subject": "04", "kind": "Examen", "due": "2026-12-16T10:00", "done": false, "notes": "Tercer y último control de seminario en Aula B02 (10% de la nota final)."}, {"id": "demo-inf-p4", "title": "Práctica 4 (PL2 · Python): Simulación física", "subject": "07", "kind": "Entrega", "due": "2026-12-18T23:55", "done": false, "notes": "Entrega final de simulación numérica en Python (10% de la nota)."}, {"id": "demo-exam-fm", "title": "Examen Ordinario: Fundamentos de Mecánica", "subject": "05", "kind": "Examen", "due": "2026-12-21T09:30", "done": false, "notes": "Convocatoria ordinaria 1S (70% de la nota final)."}, {"id": "demo-al-t4", "title": "Entrega Tarea 4: Autovalores y Diagonalización", "subject": "03", "kind": "Entrega", "due": "2026-12-22T23:55", "done": false, "notes": "Última tarea del Campus Virtual (2.5% de la nota final)."}, {"id": "demo-exam-cdi1", "title": "Examen Parcial 1: Cálculo Diferencial e Integral", "subject": "01", "kind": "Examen", "due": "2027-01-14T09:30", "done": false, "notes": "Primer parcial oficial de la asignatura anual (35% de la nota, mín. 3.5)."}, {"id": "demo-exam-inf", "title": "Examen Práctico Ordinario: Informática Aplicada", "subject": "07", "kind": "Examen", "due": "2027-01-15T10:00", "done": false, "notes": "Examen en laboratorio de informática con Python (50%, mín. 4.0)."}, {"id": "demo-exam-fe", "title": "Examen Ordinario: Fund. de Electromagnetismo", "subject": "04", "kind": "Examen", "due": "2027-01-18T09:30", "done": false, "notes": "Convocatoria ordinaria 1S (60% de la nota final)."}, {"id": "demo-exam-al", "title": "Examen Ordinario: Álgebra Lineal", "subject": "03", "kind": "Examen", "due": "2027-01-22T09:30", "done": false, "notes": "Convocatoria ordinaria 1S (70%, nota mínima 4.0)."}, {"id": "demo-exam-trlf", "title": "Examen Ordinario: Relatividad y Leyes Físicas", "subject": "08", "kind": "Examen", "due": "2027-05-14T09:30", "done": false, "notes": "Convocatoria ordinaria 2S (70%, mín. 4.0)."}, {"id": "demo-exam-cdi2", "title": "Examen Parcial 2 / Final: Cálculo Dif. e Integral", "subject": "01", "kind": "Examen", "due": "2027-05-18T09:30", "done": false, "notes": "Segundo parcial / final de la asignatura anual (35%, mín. 3.5)."}, {"id": "demo-exam-fex", "title": "Prueba Práctica Final: Física Experimental I", "subject": "02", "kind": "Examen", "due": "2027-05-20T10:00", "done": false, "notes": "Examen práctico en Laboratorio de Física L01 (30%, mín. 4.0)."}, {"id": "demo-exam-qfis", "title": "Examen Ordinario: Química para Físicos", "subject": "10", "kind": "Examen", "due": "2027-05-24T09:30", "done": false, "notes": "Convocatoria ordinaria 2S (65%, mín. 4.0)."}, {"id": "demo-exam-ffm", "title": "Examen Ordinario: Fundamentos de Física Moderna", "subject": "09", "kind": "Examen", "due": "2027-05-28T09:30", "done": false, "notes": "Convocatoria ordinaria 2S (70%, mín. 4.0)."}];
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

