/* Offline-first UI. Source documents stay in the user's project. */
(() => {
  'use strict';
  const C=window.CalendarCore, D=window.CampusData, schedule=window.CampusSchedule;
  const $=selector=>document.querySelector(selector);
  const searchKey=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icons={
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18M8 15h2M14 15h2M8 18h2"/>',
    book:'<path d="M12 5v16M12 5C8 2 4 3 2 4v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-2-1-6-2-10 1Z"/>',
    check:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m8 12 3 3 5-6M8 3v2h8V3"/>',
    folder:'<path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/><path d="M3 9h18"/>',
    panel:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18m7-13-4 4 4 4"/>',
    lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
    menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
    left:'<path d="m14 6-6 6 6 6"/>',right:'<path d="m10 6 6 6-6 6"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
    sliders:'<path d="M4 7h5m4 0h7M4 17h9m4 0h3"/><circle cx="11" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
    file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
    arrow:'<path d="M7 17 17 7M7 7h10v10"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>'
  };
  function icon(name){return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(icons[name]||icons.file)+'</svg>';}
  function hydrateIcons(){document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);});}
  const termNames={first:'Primer cuatrimestre',second:'Segundo cuatrimestre',annual:'Anual'};
  const courseById=Object.fromEntries(D.subjects.map(s=>[s.code,s]));
  function subjectStyle(code){const c=D.subjectColors[code]||{accent:'#059669',soft:'#ECFDF5',ink:'#065F46'};return '--subject-accent:'+c.accent+';--subject-soft:'+c.soft+';--subject-ink:'+c.ink+';';}
  function subjectFilesLink(code,cls='text-button'){
    const id=D.connections.driveFolderIds[code];
    if(!id)return '';
    return '<a class="'+cls+'" href="https://drive.google.com/drive/folders/'+encodeURIComponent(id)+'" target="_blank" rel="noopener noreferrer" aria-label="Archivos de '+esc(courseById[code].name)+' en Google Drive">Archivos '+icon('folder')+'</a>';
  }
  const docs=Object.fromEntries(D.documents.map(d=>[d.id,d]));
  const routes={calendario:['Horario de clases','Tu horario semanal, tus grupos y las aulas de cada sesión.'],plazos:['Plazos y exámenes','Calendario exclusivo de entregas de trabajos, hitos y exámenes del curso.'],asignaturas:['Asignaturas y expediente','Progreso del Grado en Física, nota media, asignaturas ya cursadas y materias en curso.'],documentos:['Documentos','Los archivos importantes, siempre a mano.']};
  Object.assign(routes,{pendientes:['Pendientes','Qué hacer y qué vence primero.'],estudio:['Control de estudio','Cronómetro, pomodoro y registro sencillo de tus horas de estudio por asignatura.'],biblioteca:['Biblioteca','Materiales descargados, por asignatura y tema.'],novedades:['Novedades','Revisión del campus bajo tu control.'],ajustes:['Historial y copias','Revisiones y respaldo de tus datos locales.']});
  const events=(schedule.events||[]).map((event,i)=>({...event,id:event.id||'session-'+i})).filter(e=>courseById[e.subject]);
  const eventById=Object.fromEntries(events.map(e=>[e.id,e]));
  const today=C.key(new Date());
  const bounds={start:'2026-09-01',end:'2027-08-31'};
  const initialDate=today<bounds.start?bounds.start:today>bounds.end?bounds.start:today;
  const SCHEDULE_PROFILE='demo-sies-2026';
  function buildDefaultGroups(){
    const out={};
    for(const [s,m] of Object.entries(D.assignedGroups||{}))out[s]={...m};
    return out;
  }
  function buildDefaultConfirmed(){
    const out={};
    for(const [s,m] of Object.entries(D.assignedGroups||{}))for(const [t,g] of Object.entries(m))out[s+':'+t]=g;
    return out;
  }
  function defaultGroup(subject,type){
    return D.assignedGroups?.[subject]?.[type]||(type+'1');
  }
  function getSessionException(event){
    if(!event)return null;
    const list=D.scheduleExceptions||[];
    return list.find(x=>x.date===event.date&&(!x.subject||x.subject===event.subject)&&(!x.eventId||x.eventId===event.id))||null;
  }
  let preferences={};
  try{preferences=JSON.parse(localStorage.getItem('campus_preferences_v2')||'{}')||{};}catch(_){}
  const needsProfileMigration=preferences.scheduleProfile!==SCHEDULE_PROFILE;
  let state={
    route:'calendario',
    view:preferences.view==='month'?'month':'week',
    date:initialDate,
    selected:initialDate,
    term:'all',
    subject:'all',
    groups:needsProfileMigration?buildDefaultGroups():(preferences.groups&&typeof preferences.groups==='object'?preferences.groups:buildDefaultGroups()),
    collapsed:preferences.collapsed===true,
    showAllSubgroups:needsProfileMigration?false:(preferences.showAllSubgroups===true),
    scheduleProfile:SCHEDULE_PROFILE,
    subjectSearch:'',
    subjectTerm:'all',
    subjectYear:'all',
    subjectStatus:'all',
    docSearch:'',
    docCategory:'all'
  };
  state.confirmed=needsProfileMigration?buildDefaultConfirmed():(preferences.confirmed||buildDefaultConfirmed());
  state.onlyConfirmed=needsProfileMigration?false:(preferences.onlyConfirmed===true);
  function persist(){try{localStorage.setItem('campus_preferences_v2',JSON.stringify({view:state.view,groups:state.groups,collapsed:state.collapsed,confirmed:state.confirmed,onlyConfirmed:state.onlyConfirmed,showAllSubgroups:state.showAllSubgroups,scheduleProfile:SCHEDULE_PROFILE}));window.dispatchEvent(new CustomEvent('campus-preferences-updated'));if(window.CampusAuth&&window.CampusAuth.pushUserData)window.CampusAuth.pushUserData();}catch(_){toast('No se han podido guardar los grupos. Exporta una copia antes de cerrar.');}}
  if(needsProfileMigration){try{localStorage.setItem('campus_preferences_v2',JSON.stringify({view:state.view,groups:state.groups,collapsed:state.collapsed,confirmed:state.confirmed,onlyConfirmed:state.onlyConfirmed,showAllSubgroups:state.showAllSubgroups,scheduleProfile:SCHEDULE_PROFILE}));}catch(_){}}
  let attendance={};
  try{attendance=C.cleanAttendance?C.cleanAttendance(JSON.parse(localStorage.getItem('campus_attendance_v1')||'{}')):(JSON.parse(localStorage.getItem('campus_attendance_v1')||'{}')||{});}catch(_){attendance={};}
  function saveAttendance(){try{localStorage.setItem('campus_attendance_v1',JSON.stringify(attendance));window.dispatchEvent(new CustomEvent('campus-attendance-updated'));if(window.CampusAuth&&window.CampusAuth.pushUserData)window.CampusAuth.pushUserData();}catch(_){}}
  function localURL(path){const encoded=path.split('/').map(encodeURIComponent).join('/');if(location.protocol==='http:')return '/file?path='+encodeURIComponent(path);if(location.protocol==='https:')return '/'+encoded;const depth=location.pathname.includes('/Gestion_y_Herramientas/')?'../../../':'../../';return new URL(depth+encoded,location.href).href;}
  function docURL(id,page){return localURL(docs[id].path)+(page?'#page='+page:'');}
  function sourceURL(event){return localURL('Horarios/'+event.sourceFile)+'#page='+event.page;}
  function docLink(id,label,cls=''){return '<a class="'+cls+'" href="'+docURL(id)+'" target="_blank" rel="noopener">'+esc(label||docs[id].title)+'</a>';}
  function format(value,options){return new Intl.DateTimeFormat('es-ES',options).format(C.parse(value));}
  function longDate(value){return format(value,{weekday:'long',day:'numeric',month:'long'});}
  function cap(value){return value.charAt(0).toUpperCase()+value.slice(1);}
  function groupType(event){return (event.group||'').match(/^[A-Za-z]+/)?.[0]||'Grupo';}
  function effectiveGroup(subject,type){
    if(state.showAllSubgroups)return 'all';
    const sel=state.groups[subject]?.[type];
    if(sel)return sel;
    return defaultGroup(subject,type);
  }
  function isDefaultSiesGroups(){
    const def=buildDefaultGroups();
    for(const [s,m] of Object.entries(def)){
      for(const [t,g] of Object.entries(m)){
        if((state.groups[s]?.[t]||g)!==g)return false;
      }
    }
    return true;
  }
  function groupAllowed(event){
    const exc=getSessionException(event);
    if(exc&&exc.includeInSchedule)return true;
    if(exc&&exc.excludeFromSchedule)return false;
    const type=groupType(event),selected=effectiveGroup(event.subject,type);
    if(state.onlyConfirmed){
      const rawSel=state.groups[event.subject]?.[type]||defaultGroup(event.subject,type);
      return Boolean(rawSel&&state.confirmed[event.subject+':'+type]===rawSel&&rawSel===event.group);
    }
    return selected==='all'||selected===event.group;
  }
  function availableSubjects(){return D.subjects.filter(s=>state.term==='all'||s.term===state.term||s.term==='annual');}
  function filteredEvents(){const ids=new Set(availableSubjects().filter(s=>state.subject==='all'||s.code===state.subject).map(s=>s.code));return events.filter(e=>ids.has(e.subject)&&groupAllowed(e));}
  function eventsOn(date){return filteredEvents().filter(e=>e.date===date).sort((a,b)=>a.start.localeCompare(b.start)||a.subject.localeCompare(b.subject)||a.group.localeCompare(b.group));}
  const kindEmoji={Entrega:'📦',Examen:'🎯',Tarea:'📝',Trámite:'📑'};
  function deadlinesOn(date){
    const allowedIds=new Set(availableSubjects().filter(s=>state.subject==='all'||s.code===state.subject).map(s=>s.code));
    const all=getAllHubTasks();
    const deduped=window.CampusDeadlinesCore?.dedupDeadlines?window.CampusDeadlinesCore.dedupDeadlines(all):all;
    return deduped.filter(t=>t.due&&t.due.slice(0,10)===date&&(!t.subject||allowedIds.has(t.subject)));
  }
  function showDeadlineDetail(id){
    if(window.CampusDeadlines&&typeof window.CampusDeadlines.openDetail==='function'){
      window.CampusDeadlines.openDetail(id);
      return;
    }
    const t=getAllHubTasks().find(x=>x.id===id);if(!t)return;
    const s=courseById[t.subject];
    const timePart=t.due&&t.due.includes('T')?t.due.slice(11,16):'Todo el día';
    const datePart=t.due?cap(longDate(t.due.slice(0,10))):'Sin fecha';
    showDialog((kindEmoji[t.kind]||'📌')+' '+t.title,'<span class="badge subject-badge" style="--subject-accent:#0066FF;--subject-soft:#EBF3FF;--subject-ink:#003D99;">'+esc(t.kind)+' · '+esc(s?s.code+' · '+s.name:'General')+'</span><dl class="detail-facts"><div><dt>Fecha</dt><dd>'+esc(datePart)+'</dd></div><div><dt>Hora límite / inicio</dt><dd>'+esc(timePart)+'</dd></div><div><dt>Estado</dt><dd>'+(t.done?'✅ Completado':'⏳ Pendiente')+'</dd></div></dl>'+(t.notes?'<p>'+esc(t.notes)+'</p>':'')+'<div class="dialog-actions"><a class="button primary" href="#plazos" onclick="document.getElementById(\'detail-dialog\')?.close()">Ir a Plazos y exámenes</a></div>');
  }
  function sessionLabel(event){const s=courseById[event.subject];return s.code+' · '+s.name+', '+event.start+'–'+event.end+', '+event.group+(event.room?', aula '+event.room:'');}
  function chosenGroupsCount(){return Object.values(state.groups).reduce((n,types)=>n+Object.values(types).filter(g=>g!=='all').length,0);}
  function subjectSelect(){
    const subjects=availableSubjects();
    if(state.subject!=='all'&&!subjects.some(s=>s.code===state.subject))state.subject='all';
    $('#subject-filter').innerHTML='<option value="all">Todas las asignaturas</option>'+subjects.map(s=>'<option value="'+s.code+'">'+s.code+' · '+esc(s.name)+'</option>').join('');
    $('#subject-filter').value=state.subject;
  }
  function clampDate(value){return value<bounds.start?bounds.start:value>bounds.end?bounds.end:value;}
  function setDate(value){C.parse(value);state.date=clampDate(value);state.selected=state.date;renderCalendar();}
  function setView(value){state.view=value;state.date=clampDate(state.selected);persist();renderCalendar();}
  function setFocusMode(){state.focus=!state.focus;renderCalendar();window.scrollTo({top:0,behavior:'auto'});}
  function periodTitle(){
    if(state.view==='month')return cap(format(state.date,{month:'long',year:'numeric'}));
    const start=C.monday(state.date),end=C.add(start,4);
    return format(start,start.slice(0,7)===end.slice(0,7)?{day:'numeric'}:{day:'numeric',month:'short'})+'–'+format(end,{day:'numeric',month:'long'})+' '+format(end,{year:'numeric'});
  }
  function renderWeek(){
    const start=C.monday(state.date);
    const weekDates=Array.from({length:5},(_,i)=>C.add(start,i));
    const displayed=weekDates.flatMap(eventsOn);
    const min=Math.min(9*60,...displayed.map(e=>C.minutes(e.start)));
    const max=Math.max(20*60,...displayed.map(e=>C.minutes(e.end)));
    const firstHour=Math.floor(min/60),lastHour=Math.ceil(max/60);
    const hourHeight=state.focus?62:88;
    const height=(lastHour-firstHour)*hourHeight;
    let html='<div class="week-grid" style="--grid-height:'+height+'px"><div class="week-heading"></div>';
    html+=weekDates.map(date=>{
      const dl=deadlinesOn(date);
      const allDone=dl.length>0&&dl.every(t=>t.done);
      const hasStrike=(D.scheduleExceptions||[]).some(x=>x.date===date&&x.type==='strike');
      const strikePill=hasStrike?'<span class="day-strike-pill" title="Jornada con clases afectadas por huelga general">Huelga</span>':'';
      const dlChip=dl.length
        ?'<button type="button" '+(dl.length===1?'data-open-deadline="'+esc(dl[0].id)+'"':'data-day="'+date+'"')+' title="'+esc(dl.map(t=>(t.done?'✓ ':'')+(t.due.slice(11,16)?t.due.slice(11,16)+' ':'')+t.title).join(' · '))+'" style="position:absolute;top:5px;right:5px;width:auto;padding:1px 6px;border-radius:999px;border:1px solid '+(allDone?'#16824B':'#0066FF')+';background:'+(allDone?'#E5F5EB':'#EBF3FF')+';color:'+(allDone?'#14633A':'#003D99')+';font-size:10px;font-weight:700;line-height:1.3;cursor:pointer;z-index:2;">'+(allDone?'✓':(kindEmoji[dl[0].kind]||'📌'))+(dl.length>1?' '+dl.length:'')+'</button>'
        :'';
      return '<div class="week-heading '+(date===today?'today ':'')+(date===state.selected?'selected':'')+'">'+strikePill+'<button data-day="'+date+'" aria-label="Ver agenda del '+esc(longDate(date))+'">'+cap(format(date,{weekday:'short'}))+'<br><b>'+format(date,{day:'numeric'})+'</b></button>'+dlChip+'</div>';
    }).join('');
    html+='<div class="time-axis">'+Array.from({length:lastHour-firstHour},(_,i)=>'<span class="time-tick" style="top:'+i*hourHeight+'px">'+String(firstHour+i).padStart(2,'0')+':00</span>').join('')+'</div>';
    weekDates.forEach(date=>{
      const laid=C.layout(eventsOn(date));
      const dl=deadlinesOn(date);
      const matchedIds=new Set();
      html+='<div class="week-day '+(date===today?'today':'')+'" data-date="'+date+'">';
      html+=laid.map(event=>{
        const subject=courseById[event.subject],narrow=event.lanes/event.span>2;
        const exc=getSessionException(event);
        const isStrike=exc&&(exc.type==='strike'||exc.strikethrough);
        const isRescheduledTarget=exc&&exc.type==='rescheduled_target';
        const matchedDl=dl.find(t=>t.subject===event.subject&&t.due&&t.due.slice(11,16)===event.start)||dl.find(t=>t.subject===event.subject&&t.kind==='Examen'&&(!t.due.includes('T')||!laid.some(ev=>ev.start===t.due.slice(11,16))));
        if(matchedDl&&(!matchedDl.due.includes('T')||matchedDl.due.slice(11,16)===event.start))matchedIds.add(matchedDl.id);
        const showMatch=matchedDl&&(!matchedDl.due.includes('T')||matchedDl.due.slice(11,16)===event.start);
        const matchStyle=showMatch?'box-shadow:inset -5px 0 0 '+(matchedDl.done?'#16824B':'#DC2626')+';':'';
        const stStyle=isStrike?'--subject-accent:#94A3B8;--subject-soft:#F1F5F9;--subject-ink:#64748B;':subjectStyle(subject.code);
        const badgeBg=isRescheduledTarget?'background:#16A34A;box-shadow:0 1px 3px rgba(22,163,74,0.35);':(isStrike&&exc.type!=='strike'&&exc.type!=='cancelled'?'background:#D97706;box-shadow:0 1px 3px rgba(217,119,6,0.35);':'');
        const badgeIcon=exc?(exc.type==='strike'?'🚨 ':exc.type==='cancelled'?'❌ ':isRescheduledTarget?'✅ ':'🔄 '):'';
        const strikeBadge=exc&&exc.badge?'<span class="strike-badge" style="'+badgeBg+'" title="'+esc(exc.reason)+'">'+(narrow?exc.badge:badgeIcon+exc.badge)+'</span>':'';
        const strikeTitle=exc?' · '+badgeIcon+exc.title:'';
        return '<button class="session '+subject.term+(event.conflict?' conflict':'')+(narrow?' narrow':'')+(isStrike?' is-strike':'')+'" data-event="'+event.id+'" aria-label="'+esc(sessionLabel(event)+(showMatch?' · ⚠️ '+matchedDl.title:'')+strikeTitle)+'" title="'+esc(sessionLabel(event)+(showMatch?' · ⚠️ '+(matchedDl.done?'✓ ':'')+matchedDl.title:'')+strikeTitle)+'" style="'+stStyle+matchStyle+'top:'+((event.startMin-firstHour*60)/60*hourHeight+2)+'px;height:'+Math.max(20,(event.endMin-event.startMin)/60*hourHeight-4)+'px;left:calc('+event.lane/event.lanes*100+'% + 3px);width:calc('+100*event.span/event.lanes+'% - 6px)">'+strikeBadge+(narrow?'<b class="session-code">'+subject.code+'</b>':'')+'<time>'+event.start+(narrow?'':'–'+event.end)+'</time><span class="session-name">'+subject.code+' · '+esc(subject.short)+'</span><span class="session-group">'+esc(event.group)+(narrow?'':(event.room?' · '+esc(event.room):''))+'</span></button>';
      }).join('');
      const standaloneTimed=dl.filter(t=>!matchedIds.has(t.id)&&t.due&&t.due.includes('T')&&C.minutes(t.due.slice(11,16))>=firstHour*60&&C.minutes(t.due.slice(11,16))<lastHour*60&&!laid.some(ev=>ev.startMin<=C.minutes(t.due.slice(11,16))&&ev.endMin>C.minutes(t.due.slice(11,16))));
      html+=standaloneTimed.map(t=>{
        const stMin=C.minutes(t.due.slice(11,16));
        const endStr=String(Math.min(23,Math.floor((stMin+60)/60))).padStart(2,'0')+':'+String((stMin+60)%60).padStart(2,'0');
        const stStyle=t.subject&&courseById[t.subject]?subjectStyle(t.subject):'--subject-accent:#0066FF;--subject-soft:#EBF3FF;--subject-ink:#003D99;';
        return '<button class="session" data-open-deadline="'+esc(t.id)+'" title="'+esc(t.title+(t.notes?' · '+t.notes:''))+'" style="'+stStyle+'box-shadow:inset 0 0 0 2px '+(t.done?'#16824B':'#DC2626')+';top:'+((stMin-firstHour*60)/60*hourHeight+2)+'px;height:'+(hourHeight-4)+'px;left:3px;width:calc(100% - 6px);z-index:2;"><time>'+t.due.slice(11,16)+'–'+endStr+'</time><span class="session-name">'+(t.done?'✅ ':(kindEmoji[t.kind]||'📌')+' ')+esc(t.title)+'</span><span class="session-group">'+esc(t.subject?(t.subject+' · '+(courseById[t.subject]?.short||'')):t.kind)+'</span></button>';
      }).join('');
      if(!laid.length&&!standaloneTimed.length&&dl.length){
        html+=dl.map((t,idx)=>'<button class="session" data-open-deadline="'+esc(t.id)+'" style="--subject-accent:#0066FF;--subject-soft:#EBF3FF;--subject-ink:#003D99;top:'+(16+idx*64)+'px;height:56px;left:4px;width:calc(100% - 8px);"><time>'+(t.due.slice(11,16)||'Hito')+'</time><span class="session-name">'+(t.done?'✅ ':(kindEmoji[t.kind]||'📌')+' ')+esc(t.title)+'</span><span class="session-group">'+esc(t.subject?(courseById[t.subject]?.short||t.subject):t.kind)+'</span></button>').join('');
      }else if(!laid.length&&!standaloneTimed.length){
        html+='<p class="week-day-empty">—</p>';
      }
      html+='</div>';
    });
    return html+'</div>';
  }
  function renderMonth(){
    const month=state.date.slice(0,7),dates=C.monthDays(state.date);
    let html='<div class="month-grid">'+['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(d=>'<div class="month-heading">'+d+'</div>').join('');
    dates.forEach((date,i)=>{
      const ev=eventsOn(date),dl=deadlinesOn(date),isToday=date===today;
      const cls=[date.slice(0,7)!==month?'outside':'',i%7>=5?'weekend':'',date===state.selected?'selected':'',isToday?'today':''].join(' ');
      html+='<div class="month-cell '+cls+'" data-date="'+date+'"><button class="month-date" data-day="'+date+'" aria-label="Ver agenda del '+esc(longDate(date))+'">'+C.parse(date).getDate()+'</button>';
      html+=dl.slice(0,2).map(t=>'<button class="month-session" style="--subject-accent:'+(t.done?'#16824B':'#0066FF')+';--subject-soft:'+(t.done?'#E5F5EB':'#EBF3FF')+';--subject-ink:'+(t.done?'#14633A':'#003D99')+';font-weight:600;" data-open-deadline="'+esc(t.id)+'" title="'+esc(t.title)+'">'+(t.done?'✅':(kindEmoji[t.kind]||'📌'))+' '+(t.due.slice(11,16)||'')+' <b>'+esc(t.subject||'Hito')+'</b> · '+esc(t.title)+'</button>').join('');
      const slotsLeft=Math.max(1,3-Math.min(2,dl.length));
      html+=ev.slice(0,slotsLeft).map(e=>{
        const exc=getSessionException(e);
        const isStrike=exc&&(exc.type==='strike'||exc.strikethrough);
        const isRescheduledTarget=exc&&exc.type==='rescheduled_target';
        if(isStrike){
          const badgeBg=(exc.type==='strike'||exc.type==='cancelled')?'#DC2626':'#D97706';
          const bIcon=exc.type==='strike'?'🚨 ':exc.type==='cancelled'?'❌ ':'🔄 ';
          return '<button class="month-session is-strike" style="--subject-accent:#94A3B8;--subject-soft:#F1F5F9;--subject-ink:#64748B;" data-event="'+e.id+'" aria-label="'+esc(sessionLabel(e)+' · '+bIcon+exc.title)+'" title="'+esc(sessionLabel(e)+' · '+bIcon+exc.title)+'"><span class="strike-badge" style="background:'+badgeBg+';font-size:8px;padding:0 3px;margin-right:3px;vertical-align:middle;">'+esc(exc.badge||'HUELGA')+'</span>'+e.start+' '+e.subject+' <b>'+esc(e.group)+'</b> · '+esc(courseById[e.subject].short)+'</button>';
        }
        if(isRescheduledTarget){
          return '<button class="month-session" style="'+subjectStyle(e.subject)+'" data-event="'+e.id+'" aria-label="'+esc(sessionLabel(e)+' · ✅ '+exc.title)+'" title="'+esc(sessionLabel(e)+' · ✅ '+exc.title)+'"><span class="strike-badge" style="background:#16A34A;font-size:8px;padding:0 3px;margin-right:3px;vertical-align:middle;">'+esc(exc.shortBadge||e.group||'TG')+'</span>'+e.start+' '+e.subject+' <b>'+esc(e.group)+'</b> · '+esc(courseById[e.subject].short)+'</button>';
        }
        return '<button class="month-session" style="'+subjectStyle(e.subject)+'" data-event="'+e.id+'" aria-label="'+esc(sessionLabel(e))+'" title="'+esc(sessionLabel(e))+'">'+e.start+' '+e.subject+' <b>'+esc(e.group)+'</b> · '+esc(courseById[e.subject].short)+'</button>';
      }).join('');
      const extraCount=Math.max(0,dl.length-2)+Math.max(0,ev.length-slotsLeft);
      if(extraCount>0)html+='<button class="more-sessions" data-day="'+date+'">+'+extraCount+' más</button>';
      if(ev.length||dl.length)html+='<button class="month-day-total" data-day="'+date+'" aria-label="Ver actividad del '+esc(longDate(date))+'">'+(ev.length?ev.length+' ses.':'')+(ev.length&&dl.length?' · ':'')+(dl.length?dl.length+' plaz.':'')+'</button>';
      html+='</div>';
    });
    return html+'</div>';
  }
  function renderAgenda(){
    $('#agenda-title').textContent=cap(format(state.selected,{weekday:'short',day:'numeric',month:'short'}));
    const ev=eventsOn(state.selected),dl=deadlinesOn(state.selected);
    const dlHtml=dl.map(t=>{
      const s=courseById[t.subject];
      const timeStr=t.due&&t.due.includes('T')?t.due.slice(11,16):'Hito';
      return '<button class="agenda-item" style="--subject-accent:'+(t.done?'#16824B':'#0066FF')+';--subject-soft:'+(t.done?'#E5F5EB':'#EBF3FF')+';--subject-ink:'+(t.done?'#14633A':'#003D99')+';" data-open-deadline="'+esc(t.id)+'"><span class="agenda-time">'+esc(timeStr)+'<small>'+esc(t.kind)+'</small></span><span class="agenda-copy"><span class="code-label">'+(t.done?'✅':(kindEmoji[t.kind]||'📌'))+' '+esc(s?s.code+' · '+s.short:'General')+'</span><strong>'+esc(t.title)+'</strong><small>'+esc(t.done?'✅ Completado':'Plazo / examen oficial')+'</small></span></button>';
    }).join('');
    const evHtml=ev.map(e=>{
      const exc=getSessionException(e);
      const isStrike=exc&&(exc.type==='strike'||exc.strikethrough);
      const isRescheduledTarget=exc&&exc.type==='rescheduled_target';
      const matchedDl=dl.find(t=>t.subject===e.subject&&t.due&&t.due.slice(11,16)===e.start);
      const matchBorder=matchedDl?'box-shadow:inset -4px 0 0 '+(matchedDl.done?'#16824B':'#DC2626')+';':'';
      const roomText=e.room?'Aula '+e.room:'Aula en el PDF';
      const baseSubText=matchedDl?(roomText+' · '+(matchedDl.done?'✓ Evaluable completada':'⚠️ Prueba / sesión evaluable')):roomText;
      const subText=isStrike?((exc.type==='strike'?'🚨 ':exc.type==='cancelled'?'❌ ':'🔄 ')+exc.title+' ('+roomText+')'):(isRescheduledTarget?'✅ '+exc.title+' ('+roomText+')':baseSubText);
      const itemStyle=isStrike?'--subject-accent:#94A3B8;--subject-soft:#F1F5F9;--subject-ink:#64748B;':subjectStyle(e.subject);
      const strikeBadge=isStrike?'<span class="strike-badge" style="background:'+((exc.type==='strike'||exc.type==='cancelled')?'#DC2626':'#D97706')+';margin-bottom:4px;display:inline-flex;">'+(exc.type==='strike'?'🚨 HUELGA GENERAL':exc.type==='cancelled'?'❌ '+esc(exc.badge||'CANCELADA'):'🔄 '+esc(exc.badge||'CAMBIO TG'))+'</span> ':(isRescheduledTarget?'<span class="strike-badge" style="background:#16A34A;margin-bottom:4px;display:inline-flex;">✅ '+esc(exc.badge||'TURNO ADAPTADO')+'</span> ':'');
      return '<button class="agenda-item'+(isStrike?' is-strike':'')+'" style="'+itemStyle+matchBorder+'" data-event="'+e.id+'"><span class="agenda-time">'+e.start+'<small>'+e.end+'</small></span><span class="agenda-copy"><span class="code-label">'+strikeBadge+e.subject+' / '+esc(e.group)+'</span><strong>'+esc(courseById[e.subject].short)+'</strong><small style="color:'+(isStrike?'#DC2626;font-weight:600;':(isRescheduledTarget?'#16A34A;font-weight:600;':'inherit'))+';">'+esc(subText)+'</small></span></button>';
    }).join('');
    $('#agenda-body').innerHTML=(dlHtml||evHtml)?(dlHtml+evHtml):'<div class="agenda-empty">'+icon('calendar')+'<b>Sin sesiones ni plazos en este día</b>Revisa los filtros o consulta el horario oficial.</div>';
  }
  function renderCalendar(){
    $('#app').classList.toggle('focus-mode',!!state.focus&&state.route==='calendario');
    $('#focus-calendar').setAttribute('aria-pressed',!!state.focus);
    $('#focus-calendar').setAttribute('aria-label',state.focus?'Salir del modo foco':'Ampliar calendario');
    $('#focus-calendar').title=state.focus?'Salir del modo foco':'Ampliar calendario';
    $('#view-week').setAttribute('aria-pressed',state.view==='week');
    $('#view-month').setAttribute('aria-pressed',state.view==='month');
    $('#period-title').textContent=periodTitle();
    $('#date-picker').value=state.date;
    $('#period-filter').value=state.term;
    subjectSelect();
    const range=C.range(state.date,state.view);
    const visible=filteredEvents().filter(e=>e.date>=range.start&&e.date<=range.end);
    $('#range-label').textContent=state.view==='month'?'En este mes':'En esta semana';
    $('#week-count').textContent=visible.length;
    $('#week-count-detail').textContent=(state.showAllSubgroups?'sesiones con alternativas':'sesiones de clase')+' · '+new Set(visible.map(e=>e.subject)).size+' asignaturas';
    const groups=chosenGroupsCount(),isSies=isDefaultSiesGroups();
    $('#groups-button').innerHTML=icon('sliders')+(state.showAllSubgroups?'Grupos (Todos)':isSies?'Grupos (SIES)':'Grupos ('+groups+')');
    $('#filter-summary').textContent=state.showAllSubgroups?'Todos los subgrupos':isSies?'Horario SIES oficial':'Selección personal';
    const coverage=schedule.coverage||{};
    const coverageText=coverage.status==='complete'?'Horario oficial sincronizado con SIES (785 sesiones).':coverage.message||'Consulta los PDF para completar las sesiones.';
    $('#schedule-notice').innerHTML=icon('info')+'<span>'+esc(coverageText)+' '+(state.onlyConfirmed?'Mostrando solo grupos confirmados por ti.':state.showAllSubgroups?'Mostrando todos los subgrupos alternativos (CE1/CE2, PA, TG, PL).':isSies?'Mostrando tus grupos oficiales asignados en SIES (estudiante@uniovi.es).':'Mostrando tu selección de grupos personalizada.')+'</span><button class="text-button" data-toggle-all-subgroups>'+(state.showAllSubgroups?'Ver mi horario SIES':'Ver todos los subgrupos')+'</button><button class="text-button" data-configure-groups>Elegir grupos</button>';
    $('#schedule-range').textContent=coverage.start&&coverage.end?format(coverage.start,{day:'numeric',month:'short'})+' – '+format(coverage.end,{day:'numeric',month:'short',year:'numeric'}):'PDF oficiales disponibles';
    $('#calendar-content').innerHTML=state.view==='week'?renderWeek():renderMonth();
    const prev=state.view==='week'?C.add(state.date,-7):C.shiftMonth(state.date,-1);
    const next=state.view==='week'?C.add(state.date,7):C.shiftMonth(state.date,1);
    $('#previous').disabled=prev<bounds.start&&state.date<=bounds.start;
    $('#next').disabled=next>bounds.end&&state.date>=bounds.end;
    renderAgenda();
  }
  function showDay(value){state.selected=clampDate(value);state.date=state.selected;renderCalendar();if(state.view==='month')$('#agenda-title').scrollIntoView({behavior:'smooth',block:'nearest'});}
  function availableGroups(subject){
    const types={};
    events.filter(e=>e.subject===subject).forEach(e=>{const type=groupType(e);if(!types[type])types[type]=new Set();types[type].add(e.group);});
    return Object.fromEntries(Object.entries(types).sort(([a],[b])=>['CE','PA','TG','PL'].indexOf(a)-['CE','PA','TG','PL'].indexOf(b)).map(([type,items])=>[type,[...items].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))]));
  }
  function groupForm(subject){
    const groups=availableGroups(subject);
    if(!Object.keys(groups).length)return '<p>No hay grupos transcritos para esta asignatura. Consulta su PDF.</p>';
    return '<div class="groups-grid">'+Object.entries(groups).map(([type,items])=>{
      const eff=effectiveGroup(subject,type),siesGroup=defaultGroup(subject,type),curSel=state.groups[subject]?.[type]||siesGroup;
      return '<div><label>'+esc(type)+'<select data-group-subject="'+subject+'" data-group-type="'+esc(type)+'" aria-label="Grupo '+esc(type)+' de '+esc(courseById[subject].name)+'"><option value="all"'+(eff==='all'?' selected':'')+'>Todos los subgrupos (alternativas)</option>'+items.map(g=>'<option value="'+esc(g)+'"'+(eff===g?' selected':'')+'>'+esc(g)+(g===siesGroup?' (oficial SIES)':'')+'</option>').join('')+'</select></label><label class="group-confirm"><input type="checkbox" data-confirm-subject="'+subject+'" data-confirm-type="'+type+'" '+(state.confirmed[subject+':'+type]&&state.confirmed[subject+':'+type]===curSel?'checked':'')+'>Asignación confirmada por mí</label></div>';
    }).join('')+'</div>';
  }
  function showDialog(title,body){$('#dialog-title').textContent=title;$('#dialog-body').innerHTML=body;if(!$('#detail-dialog').open)$('#detail-dialog').showModal();}
  const activityMeta={
    CE:{icon:'📖',name:'Clase Expositiva',desc:'Teoría en aula general'},
    PA:{icon:'✏️',name:'Prácticas de Aula',desc:'Resolución de problemas y seminarios'},
    TG:{icon:'💬',name:'Tutoría Grupal',desc:'Seguimiento y control en grupo reducido'},
    PL:{icon:'🔬',name:'Prácticas de Laboratorio',desc:'Sesión experimental en laboratorio'}
  };
  function showEvent(id){
    const e=eventById[id];if(!e)return;
    const s=courseById[e.subject];if(!s)return;
    const type=groupType(e);
    const act=activityMeta[type]||{icon:'🎓',name:'Sesión académica',desc:'Horario oficial'};
    const durMin=Math.max(30,C.minutes(e.end)-C.minutes(e.start));
    const durHours=durMin/60;
    const durLabel=(Number.isInteger(durHours)?durHours+' '+(durHours===1?'hora':'horas'):durHours.toFixed(1).replace('.',',')+' horas')+' ('+durMin+' min)';
    const floorHint=e.room?(e.room.startsWith('B')?'Planta baja · Fac. de Ciencias':e.room.startsWith('S')?'Semisótano · Fac. de Ciencias':'Facultad de Ciencias'):'Ver documento oficial de horarios';
    const typeGroups=availableGroups(s.code)[type]||[e.group];
    const effGroup=effectiveGroup(s.code,type);
    const allTasks=getAllHubTasks();
    const dayDeadlines=allTasks.filter(t=>t.subject===s.code&&t.due&&t.due.slice(0,10)===e.date);
    const sessionMatch=dayDeadlines.filter(t=>!t.due.includes('T')||t.due.slice(11,16)===e.start||(C.minutes(t.due.slice(11,16))>=C.minutes(e.start)&&C.minutes(t.due.slice(11,16))<=C.minutes(e.end)));
    const matchedDlList=sessionMatch.length?sessionMatch:dayDeadlines;
    const sessionDlHtml=matchedDlList.length
      ?'<div class="event-notes-box" style="border-right:5px solid '+(matchedDlList.every(t=>t.done)?'#16824B':'#DC2626')+';background:var(--surface-soft);border-radius:10px;padding:12px 14px;margin-top:10px;">'+
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">'+
            '<span class="event-notes-label" style="color:'+(matchedDlList.every(t=>t.done)?'#16824B':'#DC2626')+';font-weight:700;">'+(matchedDlList.every(t=>t.done)?'✓ Hito de esta sesión completado':'⚠️ Entrega / Control en esta sesión ('+e.start+'–'+e.end+')')+'</span>'+
            '<span style="font-size:11px;font-weight:600;color:var(--muted);">'+(matchedDlList.length===1?(matchedDlList[0].done?'Completado':'Pendiente'):matchedDlList.length+' hitos coincidentes')+'</span>'+
          '</div>'+
          matchedDlList.map(t=>
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:8px;padding-top:6px;border-top:1px solid var(--border-soft);flex-wrap:wrap;">'+
              '<div>'+
                '<div style="font-size:14px;font-weight:700;color:var(--ink);">'+(t.done?'✅ ':(kindEmoji[t.kind]||'🎯 ')+' ')+esc(t.title)+'</div>'+
                (t.notes?'<div style="font-size:12px;color:var(--muted);margin-top:2px;">'+esc(t.notes)+'</div>':'')+
              '</div>'+
              '<button type="button" class="button compact primary" data-open-deadline="'+esc(t.id)+'">Ver entrega / control →</button>'+
            '</div>'
          ).join('')+
        '</div>'
      :'';
    const nextDl=allTasks.filter(t=>t.subject===s.code&&!t.done&&(!t.due||t.due.slice(0,10)>=today))[0];
    const groupPillsHtml=typeGroups.length>1
      ?'<div class="event-context-box">'+
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">'+
            '<span class="event-notes-label" style="margin:0;">🎛️ Cambiar turno de '+esc(act.name)+' ('+esc(type)+')</span>'+
            '<span style="font-size:11px;color:var(--muted);">1 grupo activo evita duplicados</span>'+
          '</div>'+
          '<div class="event-group-pills">'+
            typeGroups.map(g=>'<button type="button" class="event-group-pill'+(effGroup===g?' is-active':'')+'" data-quick-group-subject="'+s.code+'" data-quick-group-type="'+esc(type)+'" data-quick-group-val="'+esc(g)+'" data-quick-group-event="'+e.id+'">'+esc(g)+(effGroup===g?' ✓':'')+'</button>').join('')+
          '</div>'+
        '</div>'
      :'';
    const nextDlHtml=nextDl
      ?'<div class="event-notes-box" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">'+
          '<div>'+
            '<span class="event-notes-label">📌 Próximo hito de '+esc(s.short)+'</span>'+
            '<div style="font-size:13.5px;font-weight:700;color:var(--ink);">'+(kindEmoji[nextDl.kind]||'📌')+' '+esc(nextDl.title)+'</div>'+
            '<div style="font-size:12px;color:var(--muted);margin-top:2px;">'+(nextDl.due?esc(cap(longDate(nextDl.due.slice(0,10))))+(nextDl.due.includes('T')?' · '+esc(nextDl.due.slice(11,16)):' · Todo el día'):'Fecha pendiente')+'</div>'+
          '</div>'+
          '<button type="button" class="button compact" data-open-deadline="'+esc(nextDl.id)+'">Ver hito →</button>'+
        '</div>'
      :'';
    const exc=getSessionException(e);
    const strikeAlertHtml=(exc&&exc.type==='strike')
      ?'<div class="strike-notice-box" style="background:#FEF2F2;border:1.5px solid #F87171;border-radius:10px;padding:12px 14px;margin-bottom:14px;color:#991B1B;">'+
          '<div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:14px;">'+
            '<span>🚨</span><span>CLASE SUSPENDIDA POR HUELGA GENERAL</span>'+
          '</div>'+
          '<div style="font-size:12px;margin-top:5px;color:#7F1D1D;line-height:1.4;">'+
            esc(exc.reason||'Esta clase no se impartirá debido a la jornada de huelga general.')+
            ' Se mantiene visible en el horario como referencia de la franja oficial asignada.'+
          '</div>'+
        '</div>'
      :(exc&&exc.type==='cancelled')
      ?'<div class="strike-notice-box" style="background:#FEF2F2;border:1.5px solid #F87171;border-radius:10px;padding:12px 14px;margin-bottom:14px;color:#991B1B;">'+
          '<div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:14px;">'+
            '<span>❌</span><span>CLASE CANCELADA</span>'+
          '</div>'+
          '<div style="font-size:12px;margin-top:5px;color:#7F1D1D;line-height:1.4;">'+
            esc(exc.reason||'Esta clase ha sido cancelada.')+
            ' Se mantiene visible en el horario como referencia de la franja oficial asignada.'+
          '</div>'+
        '</div>'
      :(exc&&exc.type==='rescheduled')
      ?'<div class="strike-notice-box" style="background:#FFFBEB;border:1.5px solid #FBBF24;border-radius:10px;padding:12px 14px;margin-bottom:14px;color:#92400E;">'+
          '<div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:14px;">'+
            '<span>🔄</span><span>'+esc(exc.modalTitle||'TURNO DE TG TRASLADADO AL VIERNES')+'</span>'+
          '</div>'+
          '<div style="font-size:12px;margin-top:5px;color:#78350F;line-height:1.4;">'+
            esc(exc.reason)+
          '</div>'+
        '</div>'
      :(exc&&exc.type==='rescheduled_target')
      ?'<div class="strike-notice-box" style="background:#F0FDF4;border:1.5px solid #4ADE80;border-radius:10px;padding:12px 14px;margin-bottom:14px;color:#166534;">'+
          '<div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:14px;">'+
            '<span>✅</span><span>'+esc(exc.modalTitle||'TURNO DE TG ADAPTADO (VIERNES 13:00 EN B05)')+'</span>'+
          '</div>'+
          '<div style="font-size:12px;margin-top:5px;color:#14532D;line-height:1.4;">'+
            esc(exc.reason)+
          '</div>'+
        '</div>'
      :'';
    const bodyHtml=
      strikeAlertHtml+
      '<div class="event-modal-hero" style="'+subjectStyle(s.code)+'">'+
        '<div class="event-modal-hero-top">'+
          '<span class="badge subject-badge" style="'+subjectStyle(s.code)+'">'+s.code+' · '+esc(s.short)+'</span>'+
          '<span class="event-type-pill" style="background:rgba(255,255,255,0.88);color:var(--subject-ink,#003D99);border-color:rgba(0,0,0,0.08);">'+act.icon+' '+esc(act.name)+' · '+esc(e.group)+'</span>'+
          '<span class="event-urgency-pill is-calm">'+esc(termNames[s.term])+' · '+s.year+'.º · '+s.credits+' ECTS</span>'+
        '</div>'+
        '<h3 class="event-modal-title">'+esc(s.name)+'</h3>'+
        '<p class="event-modal-subtitle">'+
          '<span>🗓️ '+esc(cap(longDate(e.date)))+'</span>'+
          '<span>·</span>'+
          '<span>⏰ '+e.start+' – '+e.end+'</span>'+
          (e.room?'<span>·</span><span>🏫 Aula '+esc(e.room)+'</span>':'')+
        '</p>'+
      '</div>'+
      '<div class="event-bento-grid">'+
        '<div class="event-bento-card">'+
          '<span class="event-bento-label">Fecha de la sesión</span>'+
          '<div class="event-bento-value"><span>🗓️</span><span>'+esc(cap(longDate(e.date)))+'</span></div>'+
          '<span class="event-bento-sub">Semana del '+esc(format(C.monday(e.date),{day:'numeric',month:'short'}))+'</span>'+
        '</div>'+
        '<div class="event-bento-card">'+
          '<span class="event-bento-label">Horario y duración</span>'+
          '<div class="event-bento-value"><span>⏰</span><span>'+e.start+' – '+e.end+'</span></div>'+
          '<span class="event-bento-sub">'+esc(durLabel)+'</span>'+
        '</div>'+
        '<div class="event-bento-card">'+
          '<span class="event-bento-label">Aula asignada</span>'+
          '<div class="event-bento-value"><span>🏫</span><span>'+esc(e.room?'Aula '+e.room:'Consultar PDF')+'</span></div>'+
          '<span class="event-bento-sub">'+esc(floorHint)+'</span>'+
        '</div>'+
        '<div class="event-bento-card">'+
          '<span class="event-bento-label">Subgrupo en horario</span>'+
          '<div class="event-bento-value"><span>👥</span><span>Grupo '+esc(e.group)+'</span></div>'+
          '<span class="event-bento-sub">'+esc(act.desc)+'</span>'+
        '</div>'+
      '</div>'+
      groupPillsHtml+
      (sessionDlHtml||nextDlHtml)+
      '<div class="event-modal-footer">'+
        '<div class="event-modal-footer-left">'+
          '<a class="button compact" href="'+sourceURL(e)+'" target="_blank" rel="noopener">'+icon('file')+'PDF oficial · pág. '+e.page+'</a>'+
          '<button type="button" class="button compact" data-subject-detail="'+s.code+'">🎛️ Configurar grupos</button>'+
        '</div>'+
        '<div class="event-modal-footer-right">'+
          '<button type="button" class="button compact" data-subject-eval="'+s.code+'" data-subject-tab="materials" onclick="document.getElementById(\'detail-dialog\')?.close()">📚 Materiales</button>'+
          '<button type="button" class="button compact primary" data-subject-eval="'+s.code+'" data-subject-tab="eval" onclick="document.getElementById(\'detail-dialog\')?.close()">🎯 Ficha y notas →</button>'+
        '</div>'+
      '</div>';
    showDialog('🗓️ Detalle de la sesión de clase',bodyHtml);
  }
  function getSubjectOverview(code){
    const groupsMap=availableGroups(code);
    const subEvents=events.filter(e=>e.subject===code);
    const selectedGroups=state.groups[code]||{};
    const mainCeGroup=(selectedGroups.CE&&selectedGroups.CE!=='all')?selectedGroups.CE:defaultGroup(code,'CE');
    const ceRooms={};
    subEvents.filter(e=>e.group===mainCeGroup&&e.room).forEach(e=>{ceRooms[e.room]=(ceRooms[e.room]||0)+1;});
    const mainRoom=Object.entries(ceRooms).sort((a,b)=>b[1]-a[1])[0]?.[0]||(courseById[code]?.year===1?'B02':'S02');
    const activeGroupsList=Object.entries(groupsMap).map(([type])=>{
      const eff=effectiveGroup(code,type);
      return eff&&eff!=='all'?eff:defaultGroup(code,type);
    }).filter((v,i,a)=>v&&a.indexOf(v)===i);
    const groupStats=[];
    Object.entries(groupsMap).forEach(([type,items])=>{
      items.forEach(g=>{
        const gEv=subEvents.filter(e=>e.group===g);
        const hours=gEv.reduce((acc,e)=>acc+(C.minutes(e.end)-C.minutes(e.start))/60,0);
        const rooms=[...new Set(gEv.map(e=>e.room).filter(Boolean))];
        const isSelected=effectiveGroup(code,type)===g;
        const curSel=selectedGroups[type]||defaultGroup(code,type);
        const isConfirmed=state.confirmed[code+':'+type]===g&&curSel===g;
        groupStats.push({group:g,type,sessions:gEv.length,hours:Math.round(hours*10)/10,rooms,isSelected,isConfirmed});
      });
    });
    const allowedEv=subEvents.filter(groupAllowed).sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start));
    let upcoming=allowedEv.filter(e=>e.date>=today).slice(0,8);
    if(!upcoming.length)upcoming=allowedEv.slice(0,8);
    const upcomingSessions=upcoming.map(e=>({
      id:e.id,
      date:e.date,
      dateShort:cap(format(e.date,{weekday:'short',day:'numeric',month:'short'})),
      dateLong:cap(longDate(e.date)),
      start:e.start,
      end:e.end,
      group:e.group,
      room:e.room||'Consultar PDF',
      page:e.page,
      sourceUrl:sourceURL(e)
    }));
    return {
      selectedGroups,
      confirmed:state.confirmed,
      availableGroups:groupsMap,
      mainCeGroup,
      mainRoom,
      activeGroupsList:activeGroupsList.length?activeGroupsList:[mainCeGroup],
      groupStats,
      totalSessions:allowedEv.length,
      upcomingSessions
    };
  }
  function showSubject(code){
    const s=courseById[code];if(!s)return;
    if(window.CampusEval&&window.CampusEval.openEvaluation){
      $('#detail-dialog')?.close();
      window.CampusEval.openEvaluation(code,null,'schedule');
      return;
    }
    showDialog(s.code+' · '+s.name,'<p class="badge subject-badge" style="'+subjectStyle(s.code)+'">'+termNames[s.term]+' · '+s.year+'.º curso · '+s.credits+' ECTS</p><h3>Tus grupos</h3><p>Grupos sincronizados con tu horario individualizado oficial SIES (estudiante@uniovi.es).</p>'+groupForm(code)+'<div class="dialog-actions"><button class="button primary" data-subject-eval="'+code+'">'+icon('sliders')+'Evaluación y notas</button><button class="button" data-subject-calendar="'+code+'">Ver en calendario</button>'+docLink('horario'+s.year,'Horario oficial','button')+subjectFilesLink(code,'button')+'</div>');
  }
  function showAllGroups(){
    showDialog('Selecciona tus grupos','<p>Están activos tus grupos oficiales del horario individualizado SIES (<b>estudiante@uniovi.es</b> · 785 sesiones). Puedes cambiar cualquier turno aquí si asistes a otro subgrupo.</p>'+D.subjects.map(s=>'<div class="group-subject" style="'+subjectStyle(s.code)+'"><h3>'+s.code+' · '+esc(s.short)+'</h3>'+groupForm(s.code)+'</div>').join('')+'<div class="dialog-actions group-actions"><button class="button" data-reset-groups>Restablecer a horario SIES</button><button class="button primary" data-close-dialog>Listo</button></div>');
    $('#dialog-body').insertAdjacentHTML('afterbegin','<label class="group-confirm"><input type="checkbox" id="only-confirmed" '+(state.onlyConfirmed?'checked':'')+'> Mostrar únicamente grupos confirmados (oculta los pendientes)</label>');
  }
  function getAllHubTasks(){
    try{
      const H=window.CampusHubCore;
      const raw=JSON.parse(localStorage.getItem('campus_hub_v1')||'null');
      const cleaned=H&&H.clean?H.clean(raw||{}):(raw||{tasks:[]});
      const ensured=H&&H.ensureDefaultTasks?H.ensureDefaultTasks(cleaned.tasks):{tasks:cleaned.tasks||[],modified:false};
      if(ensured.modified){cleaned.tasks=ensured.tasks;try{localStorage.setItem('campus_hub_v1',JSON.stringify(cleaned));}catch(_){}}
      return H&&H.sortTasks?H.sortTasks(ensured.tasks):(ensured.tasks||[]);
    }catch(_){return [];}
  }
  function formatShortDueDate(dueStr){
    if(!dueStr)return '';
    const d=new Date(dueStr);
    if(!Number.isFinite(d.getTime()))return '';
    return new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'short'}).format(d);
  }
  function fmtGrade(num){
    if(typeof num!=='number'||!Number.isFinite(num))return '—';
    return num.toFixed(2).replace('.',',');
  }
  function fmtPct(num){
    if(typeof num!=='number'||!Number.isFinite(num))return '0%';
    return (num%1===0?String(num):num.toFixed(1).replace('.',','))+'%';
  }
  function subjectCard(s){
    const overview=getSubjectOverview(s.code);
    const catCount=(window.CampusCatalog||[]).filter(r=>r.subject===s.code).length;
    const subTasks=getAllHubTasks().filter(t=>t.subject===s.code&&!t.done);
    const nextTask=subTasks.find(t=>t.due)||subTasks[0];
    const evalRes=window.CampusEval?.getSubjectGrade?window.CampusEval.getSubjectGrade(s.code):null;
    const isCompleted=Boolean(evalRes&&evalRes.completed);
    const evalComps=D.evaluations?.[s.code]?.ordinaria?.components||[];
    const examWeight=evalComps.filter(c=>/^exam/.test(c.id)).reduce((a,c)=>a+(c.weight||0),0)||evalComps[0]?.weight||70;
    const contWeight=Math.max(0,100-examWeight);
    const evalPill=evalRes&&evalRes.gradedWeight>0
      ?'<button type="button" class="subject-qpill grade-badge-'+evalRes.color+'" data-subject-eval="'+s.code+'" data-subject-tab="eval">🎯 Nota: '+fmtGrade(evalRes.finalGrade)+' ('+esc(evalRes.label)+')</button>'
      :'<button type="button" class="subject-qpill" data-subject-eval="'+s.code+'" data-subject-tab="eval">🎯 '+examWeight+'% examen · '+contWeight+'% cont.</button>';
    const matPill='<button type="button" class="subject-qpill'+(catCount?' has-files':'')+'" data-subject-eval="'+s.code+'" data-subject-tab="materials">📚 '+(catCount?catCount+' PDFs':'2.º cuat.')+'</button>';
    const taskPill='<button type="button" class="subject-qpill'+(subTasks.length?' has-pending':'')+'" data-subject-eval="'+s.code+'" data-subject-tab="deadlines">⏳ '+(subTasks.length?subTasks.length+' '+(subTasks.length===1?'plazo':'plazos'):'Al día')+'</button>';
    const schedPill='<button type="button" class="subject-qpill" data-subject-eval="'+s.code+'" data-subject-tab="schedule">🗓️ '+esc(overview.activeGroupsList.join(' · '))+'</button>';
    const nextMilestone=isCompleted
      ?'<div class="subject-next-box is-completed-box"><span class="subject-next-tag">Expediente</span><span class="subject-next-title">Asignatura superada · Suma '+s.credits+' ECTS al Grado</span><span class="subject-next-date">'+fmtGrade(evalRes.finalGrade)+' / 10</span></div>'
      :nextTask
      ?'<div class="subject-next-box"><span class="subject-next-tag">Próximo hito</span><span class="subject-next-title">'+esc(nextTask.title)+'</span>'+(nextTask.due?'<span class="subject-next-date">'+esc(formatShortDueDate(nextTask.due))+'</span>':'')+'</div>'
      :'<div class="subject-next-box is-clear"><span class="subject-next-tag">Guía docente</span><span class="subject-next-title">'+evalComps.length+' bloques evaluables configurados</span></div>';
    return '<article class="subject-card'+(isCompleted?' is-completed-card':'')+'" data-subject-eval="'+s.code+'" tabindex="0" role="button" aria-label="Abrir ficha completa de '+esc(s.name)+'" style="'+subjectStyle(s.code)+'">'+
      '<div class="subject-card-top">'+
        '<div class="subject-card-badges">'+
          '<span class="subject-code">'+s.code+'</span>'+
          '<span class="subject-year-pill">'+s.year+'.º curso</span>'+
          (isCompleted
            ?'<span class="subject-completed-pill">✅ Ya cursada</span>'
            :'<span class="subject-room-pill" title="Aula habitual de clase expositiva">🏫 Aula '+esc(overview.mainRoom)+'</span>')+
        '</div>'+
        '<span class="credits-pill">'+s.credits+' ECTS</span>'+
      '</div>'+
      '<h3>'+esc(s.name)+'</h3>'+
      '<p class="subject-meta">'+termNames[s.term]+' · '+(isCompleted?'Superada en expediente ('+fmtGrade(evalRes.finalGrade)+')':overview.totalSessions+' sesiones programadas')+'</p>'+
      '<div class="subject-quick-pills">'+evalPill+matPill+taskPill+schedPill+'</div>'+
      nextMilestone+
      '<div class="subject-card-actions">'+
        '<button type="button" class="button compact primary subject-open-btn" data-subject-eval="'+s.code+'" data-subject-tab="eval">Abrir ficha y notas →</button>'+
        '<div class="subject-card-links">'+
          '<button type="button" class="text-button subject-mark-btn'+(isCompleted?' is-done':'')+'" data-quick-complete-subject="'+s.code+'" title="'+(isCompleted?'Editar nota final o volver a en curso':'Marcar como ya cursada y poner nota final')+'">'+(isCompleted?'✏️ Nota ('+fmtGrade(evalRes.finalGrade)+')':'✓ Ya cursada')+'</button>'+
          '<button type="button" class="text-button" data-subject-calendar="'+s.code+'" title="Ver en el horario de clases">Horario</button>'+
        '</div>'+
      '</div>'+
    '</article>';
  }
  function recognizedSubjectCard(r,idx){
    const code=r.code||('R'+(idx+1));
    const evalRes=window.CampusEval?.getSubjectGrade?window.CampusEval.getSubjectGrade(code):null;
    const score=evalRes&&evalRes.gradedWeight>0?evalRes.finalGrade:(r.defaultGrade||5.0);
    const label=evalRes?.label||window.CampusEvalCore?.academicLabel(score)||'Aprobado';
    const color=evalRes?.color||window.CampusEvalCore?.gradeColor(score)||'green';
    const isCompleted=evalRes?evalRes.completed!==false:true;
    const resUrl=r.docPath?localURL(r.docPath):docURL('resolucion_reconocimiento');
    return '<article class="subject-card is-completed-card is-recognized-card" data-subject-eval="'+esc(code)+'" tabindex="0" role="button" aria-label="Abrir ficha de '+esc(r.name)+'" style="'+subjectStyle(code)+'">'+
      '<div class="subject-card-top">'+
        '<div class="subject-card-badges">'+
          '<span class="subject-code">'+esc(code)+'</span>'+
          '<span class="subject-year-pill">'+(r.year||1)+'.º curso</span>'+
          '<span class="subject-completed-pill">'+(isCompleted?'✅ Ya cursada':'⏳ En curso')+'</span>'+
        '</div>'+
        '<span class="credits-pill">'+r.credits+' ECTS</span>'+
      '</div>'+
      '<h3>'+esc(r.name)+'</h3>'+
      '<p class="subject-meta">'+esc(r.unioviCode||'Grado en Física')+' · '+esc(r.character||'Formación Básica')+' · '+esc(termNames[r.term||'annual'])+'</p>'+
      '<div class="subject-quick-pills">'+
        '<button type="button" class="subject-qpill grade-badge-'+color+'" data-subject-eval="'+esc(code)+'" data-subject-tab="eval">🎯 Nota: '+fmtGrade(score)+' ('+esc(label)+')</button>'+
        '<button type="button" class="subject-qpill has-files" data-quick-grade-subject="'+esc(code)+'" title="Cambiar calificación final de esta asignatura">✏️ Editar nota ('+fmtGrade(score)+')</button>'+
      '</div>'+
      '<div class="subject-next-box is-completed-box">'+
        '<span class="subject-next-tag">Reconocida</span>'+
        '<span class="subject-next-title" title="'+esc(r.from+' · '+r.origin)+'">'+esc(r.from)+' ('+esc(r.origin)+')</span>'+
      '</div>'+
      '<div class="subject-card-actions">'+
        '<button type="button" class="button compact primary subject-open-btn" data-subject-eval="'+esc(code)+'" data-subject-tab="eval">Ver desglose y nota →</button>'+
        '<div class="subject-card-links">'+
          '<a class="text-button" href="'+esc(resUrl)+'" target="_blank" rel="noopener" title="Abrir resolución oficial de reconocimiento de créditos">Resolución PDF ↗</a>'+
        '</div>'+
      '</div>'+
    '</article>';
  }
  function renderSubjects(keepSearch=false){
    const query=searchKey(state.subjectSearch);
    const summary=window.CampusEval?.getAcademicSummary
      ?window.CampusEval.getAcademicSummary()
      :(window.CampusEvalCore?.computeAcademicSummary
        ?window.CampusEvalCore.computeAcademicSummary(D.subjects,D.recognition,{},D.degreeTotalCredits||240)
        :{totalDegreeCredits:240,recognizedCredits:36,passedCurrentCredits:0,passedCredits:36,activeEnrolledCredits:84,remainingCredits:204,degreePercentage:15,projectedCredits:120,projectedPercentage:50,passedSubjectsCount:5,gradedCurrentCount:0,weightedAverage:6.13,simpleAverage:6.33,courseWeightedAverage:null,courseSimpleAverage:null,combinedWeightedAverage:6.13});

    const enrolledWithState=D.subjects.map(s=>{
      const g=window.CampusEval?.getSubjectGrade?window.CampusEval.getSubjectGrade(s.code):null;
      return {subject:s,grade:g,completed:Boolean(g&&g.completed)};
    });
    const recWithState=(D.recognition||[]).map((r,idx)=>{
      const code=r.code||('R'+(idx+1));
      const g=window.CampusEval?.getSubjectGrade?window.CampusEval.getSubjectGrade(code):null;
      return {rec:{...r,code},idx,grade:g,completed:g?g.completed!==false:true};
    });

    const matchStatus=(isCompleted)=>{
      if(state.subjectStatus==='active')return !isCompleted;
      if(state.subjectStatus==='completed')return isCompleted;
      return true;
    };

    const filteredEnrolled=enrolledWithState.filter(({subject:s,completed})=>
      matchStatus(completed)&&
      (state.subjectTerm==='all'||s.term===state.subjectTerm)&&
      (state.subjectYear==='all'||String(s.year)===state.subjectYear)&&
      (!query||searchKey(s.code+' '+s.name+' '+s.short+' '+getSubjectOverview(s.code).mainRoom).includes(query))
    ).map(x=>x.subject);

    const filteredRec=recWithState.filter(({rec:r,completed})=>
      matchStatus(completed)&&
      (state.subjectTerm==='all'||(r.term||'annual')===state.subjectTerm)&&
      (state.subjectYear==='all'||String(r.year||1)===state.subjectYear)&&
      (!query||searchKey(r.code+' '+r.name+' '+(r.short||'')+' '+r.from+' '+r.origin+' '+(r.unioviCode||'')).includes(query))
    );

    const enrolledSectionsHtml=['first','second','annual'].map(term=>{
      const rows=filteredEnrolled.filter(s=>s.term===term);
      return rows.length?'<div class="section-heading"><h2>'+termNames[term]+'</h2><span class="count-pill">'+rows.length+' '+(rows.length===1?'asignatura':'asignaturas')+' · '+rows.reduce((n,s)=>n+s.credits,0)+' ECTS</span></div><div class="subject-grid">'+rows.map(subjectCard).join('')+'</div>':'';
    }).join('');

    const recCreditsSum=filteredRec.reduce((n,x)=>n+(x.rec.credits||6),0);
    const recSectionHtml=filteredRec.length
      ?'<div class="section-heading section-heading-completed"><div><h2>✅ Asignaturas ya cursadas y reconocidas en tu expediente</h2><p class="section-sub-desc">Resolución oficial de la Facultad de Ciencias (29/09/2026 · EXP-DEMO-001). Pulsa en cualquier tarjeta para editar su nota o consultar el desglose de origen.</p></div><span class="count-pill count-pill-completed">'+filteredRec.length+' '+(filteredRec.length===1?'asignatura':'asignaturas')+' · '+recCreditsSum+' ECTS · Media: '+fmtGrade(summary.weightedAverage)+'</span></div><div class="subject-grid">'+filteredRec.map(x=>recognizedSubjectCard(x.rec,x.idx)).join('')+'</div>'
      :'';

    const combinedHtml=(state.subjectStatus==='completed'?(recSectionHtml+enrolledSectionsHtml):(enrolledSectionsHtml+recSectionHtml));
    const resultsHtml=combinedHtml||'<div class="panel empty-state"><p><strong>No hay asignaturas con esos filtros.</strong></p><p style="margin-top:6px">Prueba a seleccionar otro estado (Todas / En curso / Ya cursadas), cuatrimestre, curso o término de búsqueda.</p></div>';

    if(keepSearch&&$('#subject-results')){$('#subject-results').innerHTML=resultsHtml;return;}

    const totalSubjectsCount=D.subjects.length+(D.recognition||[]).length;
    const activeSubjectsCount=enrolledWithState.filter(x=>!x.completed).length+recWithState.filter(x=>!x.completed).length;
    const completedSubjectsCount=summary.passedSubjectsCount;

    const y1PassedCredits=recWithState.filter(x=>x.completed&&(x.rec.year||1)===1).reduce((a,x)=>a+x.rec.credits,0)+enrolledWithState.filter(x=>x.completed&&x.subject.year===1).reduce((a,x)=>a+x.subject.credits,0);
    const y2PassedCredits=recWithState.filter(x=>x.completed&&(x.rec.year||1)===2).reduce((a,x)=>a+x.rec.credits,0)+enrolledWithState.filter(x=>x.completed&&x.subject.year===2).reduce((a,x)=>a+x.subject.credits,0);

    const activeBarWidth=Math.max(0,Math.min(100-summary.degreePercentage,summary.projectedPercentage-summary.degreePercentage));

    $('#screen-asignaturas').innerHTML=
      '<div class="subjects-bento">'+
        '<article class="stat-card stat-feature-sub">'+
          '<div class="stat-top"><span>Progreso del Grado en Física</span><span class="degree-pct-badge">'+fmtPct(summary.degreePercentage)+' superado</span></div>'+
          '<div class="stat-main">'+summary.passedCredits+' <span style="font-size:15px;font-weight:600;color:var(--muted)">/ '+summary.totalDegreeCredits+' ECTS</span></div>'+
          '<div class="degree-progress-track" title="'+summary.passedCredits+' ECTS superados ('+fmtPct(summary.degreePercentage)+') + '+summary.activeEnrolledCredits+' ECTS en curso (proyección: '+summary.projectedCredits+' ECTS · '+fmtPct(summary.projectedPercentage)+')">'+
            '<i class="dp-passed" style="width:'+summary.degreePercentage+'%"></i>'+
            '<i class="dp-enrolled" style="width:'+activeBarWidth+'%"></i>'+
          '</div>'+
          '<p class="stat-sub"><b>'+fmtPct(summary.degreePercentage)+' completado</b><span>·</span><span>Con curso actual: <b>'+summary.projectedCredits+' ECTS ('+fmtPct(summary.projectedPercentage)+')</b></span></p>'+
        '</article>'+
        '<article class="stat-card stat-grade-card">'+
          '<div class="stat-top"><span>Nota media del expediente</span><span>⭐</span></div>'+
          '<div class="stat-main">'+fmtGrade(summary.weightedAverage)+' <span style="font-size:14px;font-weight:500;color:var(--muted)">/ 10 (ponderada)</span></div>'+
          '<p class="stat-sub"><b>Media simple: '+fmtGrade(summary.simpleAverage)+'</b><span>·</span><span>Solo completadas ('+summary.passedSubjectsCount+' asignaturas · '+summary.passedCredits+' ECTS)</span></p>'+
        '</article>'+
        '<article class="stat-card">'+
          '<div class="stat-top"><span>Asignaturas superadas y en curso</span><span>✅</span></div>'+
          '<div class="stat-main">'+completedSubjectsCount+' <span style="font-size:14px;font-weight:500;color:var(--muted)">cursadas · '+activeSubjectsCount+' en curso</span></div>'+
          '<p class="stat-sub"><b>1.º curso: '+y1PassedCredits+'/60 ECTS</b><span>·</span><span>2.º curso: <b>'+y2PassedCredits+'/60 ECTS</b></span></p>'+
        '</article>'+
        '<article class="stat-card">'+
          '<div class="stat-top"><span>Curso 2026–2027 (84 ECTS)</span><span>🎯</span></div>'+
          '<div class="stat-main">'+(summary.courseWeightedAverage!==null?fmtGrade(summary.courseWeightedAverage)+' <span style="font-size:14px;font-weight:500;color:var(--muted)">media completadas</span>':'B02 · S02')+'</div>'+
          '<p class="stat-sub"><b>'+(summary.passedCurrentCredits>0?(summary.passedCurrentCredits+' ECTS completados en 26–27'):'1.º mañana (B02) · 2.º tarde (S02)')+'</b><span>·</span><button type="button" class="text-button" data-configure-groups style="padding:0;min-height:auto;color:var(--primary);font-weight:600">Grupos ↗</button></p>'+
        '</article>'+
      '</div>'+
      '<div class="subjects-toolbar-card">'+
        '<div class="subjects-toolbar-top">'+
          '<div class="segmented" aria-label="Filtrar por estado en expediente">'+
            [['all','Todas · '+totalSubjectsCount],['active','⏳ En curso · '+activeSubjectsCount],['completed','✅ Ya cursadas · '+completedSubjectsCount]].map(([val,label])=>'<button type="button" data-subject-status="'+val+'" aria-pressed="'+(state.subjectStatus===val)+'">'+label+'</button>').join('')+
          '</div>'+
          '<div class="segmented" aria-label="Filtrar por periodo">'+
            [['all','Todos los periodos'],['first','1.er cuat.'],['second','2.º cuat.'],['annual','Anuales']].map(([value,label])=>'<button type="button" data-subject-term="'+value+'" aria-pressed="'+(state.subjectTerm===value)+'">'+label+'</button>').join('')+
          '</div>'+
          '<div class="tasks-kind-pills" role="group" aria-label="Filtrar por curso">'+
            [['all','1.º y 2.º'],['1','1.º curso'],['2','2.º curso']].map(([val,label])=>'<button type="button" class="tasks-kind-pill" data-subject-year="'+val+'" aria-pressed="'+(state.subjectYear===val)+'">'+label+'</button>').join('')+
          '</div>'+
        '</div>'+
        '<div class="subjects-toolbar-search">'+
          '<div class="search-control" style="flex:1;max-width:none"><input id="subject-search" type="search" placeholder="Buscar por asignatura (ej. Cálculo, Química, Mecánica…), código (01–13, R1–R5), universidad (UCLM, UVigo) o aula…" aria-label="Buscar asignatura" value="'+esc(state.subjectSearch)+'"><button class="search-clear icon-button" data-clear-search="subjects" aria-label="Limpiar búsqueda de asignaturas">'+icon('close')+'</button></div>'+
        '</div>'+
      '</div>'+
      '<div id="subject-results">'+resultsHtml+'</div>'+
      '<p class="footnote">Pulsa sobre cualquier asignatura (en curso o ya cursada) para abrir su ficha completa, simular notas o editar la calificación final del expediente.</p>';
  }
  function documentCard(doc){
    const actionLabel=doc.path.endsWith('.xls')?'Abrir XLS ':doc.path.endsWith('.jpg')?'Abrir imagen ':'Abrir PDF ';
    return '<article class="document-card"><span class="doc-icon">'+icon('file')+'</span><span class="doc-category">'+doc.category+'</span><h3>'+esc(doc.title)+'</h3><p>'+esc(doc.detail)+'</p><a href="'+localURL(doc.path)+'" target="_blank" rel="noopener">'+actionLabel+icon('arrow')+'</a></article>';
  }
  function renderDocuments(keepSearch=false){
    const query=searchKey(state.docSearch);
    const categories=['all','Horarios','Exámenes','Matrícula','Reconocimientos','Traslado'];
    const filtered=D.documents.filter(d=>(state.docCategory==='all'||d.category===state.docCategory)&&(!query||searchKey(d.title+' '+d.detail).includes(query)));
    const documentPanel=keepSearch?document.createElement('div'):$('#screen-documentos');
    documentPanel.innerHTML='<div class="content-toolbar"><div class="segmented" aria-label="Filtrar documentos">'+categories.map(c=>'<button data-doc-category="'+c+'" aria-pressed="'+(state.docCategory===c)+'">'+(c==='all'?'Todos':c)+'</button>').join('')+'</div><div class="search-control"><input id="doc-search" type="search" placeholder="Buscar documento…" aria-label="Buscar documento" value="'+esc(state.docSearch)+'"><button class="search-clear icon-button" data-clear-search="documents" aria-label="Limpiar búsqueda de documentos">'+icon('close')+'</button></div></div><div class="document-grid">'+filtered.map(documentCard).join('')+'</div>'+(!filtered.length?'<p class="empty-state">No hay documentos con esa búsqueda.</p>':'')+'<div class="info-banner neutral" style="margin-top:24px">'+icon('folder')+'<p>Los PDF se abren desde su ubicación original. Los borradores y las copias anteriores siguen conservados en <b>Traslado/99_archivo_tecnico</b>.</p></div>';
    if(keepSearch){$('#screen-documentos .document-grid').innerHTML=documentPanel.querySelector('.document-grid').innerHTML;$('#screen-documentos .empty-state')?.remove();const empty=documentPanel.querySelector('.empty-state');if(empty)$('#screen-documentos .document-grid').after(empty);}
  }
  function navigate(route,focus=false){
    if(!routes[route])route='calendario';
    state.route=route;$('#app').classList.toggle('focus-mode',!!state.focus&&route==='calendario');
    document.querySelectorAll('.screen').forEach(el=>{el.hidden=el.id!=='screen-'+route;});
    document.querySelectorAll('[data-route]').forEach(el=>{if(el.dataset.route===route)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
    $('#page-title').textContent=routes[route][0];$('#page-description').textContent=routes[route][1];$('#breadcrumb-current').textContent=routes[route][0];document.title=routes[route][0]+' · Campus Física';
    $('#page-action').innerHTML=icon(route==='plazos'?'clock':route==='estudio'?'clock':'folder')+(route==='plazos'?'Nuevo plazo':route==='estudio'?'Añadir sesión':'Horarios oficiales');
    if(route==='calendario')renderCalendar();if(route==='plazos'&&window.CampusDeadlines)window.CampusDeadlines.render();if(route==='estudio'&&window.CampusStudy)window.CampusStudy.render();if(route==='asignaturas')renderSubjects();if(route==='documentos')renderDocuments();
    window.dispatchEvent(new CustomEvent('campus-route',{detail:route}));
    setMobileMenu(false);if(focus){window.scrollTo({top:0,behavior:'auto'});$('#main').focus({preventScroll:true});}
  }
  function showSubjectCalendar(code){
    const subject=courseById[code];if(!subject)return;
    state.term='all';state.subject=code;
    const dates=events.filter(e=>e.subject===code&&groupAllowed(e)).map(e=>e.date).sort();
    if(dates.length&&!eventsOn(state.date).some(e=>e.subject===code)){state.date=dates.find(d=>d>=state.date)||dates[0];state.selected=state.date;}
    $('#detail-dialog')?.close();
    $('#eval-dialog')?.close();
    if(location.hash!=='#calendario')location.hash='calendario';else navigate('calendario');
  }
  const mobileLayout=window.matchMedia('(max-width:760px)');
  function setMobileMenu(open){
    const wasOpen=$('#app').classList.contains('mobile-open');
    open=open&&mobileLayout.matches;
    $('#app').classList.toggle('mobile-open',open);$('#scrim').hidden=!open;
    $('#mobile-menu').setAttribute('aria-expanded',open);
    $('#sidebar').inert=mobileLayout.matches&&!open;
    $('.main-shell').inert=open;
    document.body.classList.toggle('menu-is-open',open);
    if(open)$('#sidebar a').focus();else if(wasOpen)$('#mobile-menu').focus();
  }
  mobileLayout.addEventListener('change',()=>setMobileMenu(false));
  function setSidebar(){ $('#app').classList.toggle('collapsed',state.collapsed);$('#sidebar-toggle').setAttribute('aria-expanded',!state.collapsed);$('#sidebar-toggle').setAttribute('aria-label',state.collapsed?'Expandir menú':'Contraer menú');}
  let toastTimer;
  function toast(message){$('#toast').textContent=message;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('#toast').hidden=true;},2500);}
  $('#sidebar-toggle').addEventListener('click',()=>{state.collapsed=!state.collapsed;setSidebar();persist();});
  $('#mobile-menu').addEventListener('click',()=>setMobileMenu(!$('#app').classList.contains('mobile-open')));
  $('#scrim').addEventListener('click',()=>setMobileMenu(false));
  document.querySelectorAll('[data-route]').forEach(link=>link.addEventListener('click',()=>{
    if(link.dataset.route===state.route)setMobileMenu(false);
  }));
  $('#close-dialog').addEventListener('click',()=>$('#detail-dialog').close());
  $('#detail-dialog').addEventListener('click',e=>{if(e.target===$('#detail-dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
  $('#page-action').addEventListener('click',()=>{
    if(state.route==='plazos'){window.CampusDeadlines?.openModal();return;}
    if(state.route==='estudio'){document.getElementById('study-toggle-manual-btn')?.click();return;}
    state.docCategory='Horarios';state.docSearch='';if(location.hash==='#documentos')renderDocuments();else location.hash='documentos';
  });
  $('#view-week').addEventListener('click',()=>setView('week'));$('#view-month').addEventListener('click',()=>setView('month'));
  $('#focus-calendar').addEventListener('click',setFocusMode);
  $('#previous').addEventListener('click',()=>setDate(state.view==='week'?C.add(state.date,-7):C.shiftMonth(state.date,-1)));
  $('#next').addEventListener('click',()=>setDate(state.view==='week'?C.add(state.date,7):C.shiftMonth(state.date,1)));
  $('#today').addEventListener('click',()=>{if(today<bounds.start||today>bounds.end)toast('Hoy está fuera del curso 2026–2027.');setDate(clampDate(today));});
  $('#date-picker').addEventListener('change',e=>{if(e.target.value)setDate(e.target.value);});
  $('#period-filter').addEventListener('change',e=>{
    state.term=e.target.value;state.subject='all';
    const month=C.parse(state.date).getMonth();
    if(state.term==='second'&&(state.date<'2027-01-01'||state.date>'2027-06-01')){state.date='2027-01-26';state.selected=state.date;}
    if(state.term==='first'&&(state.date>'2026-12-31'||state.date<bounds.start)){state.date='2026-09-14';state.selected=state.date;}
    renderCalendar();
  });
  $('#subject-filter').addEventListener('change',e=>{state.subject=e.target.value;renderCalendar();});
  $('#clear-filters').addEventListener('click',()=>{state.term='all';state.subject='all';renderCalendar();toast('Filtros restablecidos. Tus grupos se conservan.');});
  $('#groups-button').addEventListener('click',showAllGroups);
  document.addEventListener('click',e=>{
    const target=e.target.closest('button');if(!target)return;
    if(target.dataset.clearSearch==='subjects'){state.subjectSearch='';renderSubjects();$('#subject-search').focus();}
    if(target.dataset.clearSearch==='documents'){state.docSearch='';renderDocuments();$('#doc-search').focus();}
    if(target.hasAttribute('data-toggle-all-subgroups')){state.showAllSubgroups=!state.showAllSubgroups;persist();renderCalendar();toast(state.showAllSubgroups?'Mostrando todos los subgrupos alternativos':'Mostrando tu horario SIES oficial');return;}
    if(target.hasAttribute('data-configure-groups'))showAllGroups();
    if(target.hasAttribute('data-reset-groups'))showDialog('¿Restablecer a tu horario oficial SIES?', '<p>Se restablecerán todos los grupos a los que tienes oficialmente asignados en SIES (<b>estudiante@uniovi.es</b> · 785 sesiones).</p><div class="dialog-actions"><button class="button" data-configure-groups>Cancelar</button><button class="button primary" data-confirm-reset-groups>Restablecer a horario SIES</button></div>');
    if(target.hasAttribute('data-confirm-reset-groups')){state.groups=buildDefaultGroups();state.confirmed=buildDefaultConfirmed();state.onlyConfirmed=false;state.showAllSubgroups=false;persist();renderCalendar();if(state.route==='asignaturas')renderSubjects();showAllGroups();toast('Grupos restablecidos al horario SIES oficial');}
    if(target.hasAttribute('data-close-dialog'))$('#detail-dialog').close();
    if(target.dataset.quickGroupVal){
      const s=target.dataset.quickGroupSubject,t=target.dataset.quickGroupType,g=target.dataset.quickGroupVal,evId=target.dataset.quickGroupEvent;
      if(s&&t&&g){
        if(!state.groups[s])state.groups[s]={};
        state.groups[s][t]=g;
        state.showAllSubgroups=false;
        persist();
        renderCalendar();
        if(state.route==='asignaturas')renderSubjects(true);
        const curEv=eventById[evId];
        const nextEv=curEv&&(events.find(x=>x.subject===s&&x.group===g&&x.date===curEv.date)||events.find(x=>x.subject===s&&x.group===g&&x.date>=curEv.date)||events.find(x=>x.subject===s&&x.group===g));
        showEvent(nextEv?nextEv.id:evId);
        toast('Subgrupo activo cambiado a '+g);
      }
      return;
    }
    if(target.closest('#agenda-add-event-btn')){if(window.CampusDeadlines&&typeof window.CampusDeadlines.openModal==='function')window.CampusDeadlines.openModal(null,state.selected);return;}
    if(target.dataset.event)showEvent(target.dataset.event);
    if(target.dataset.openDeadline)showDeadlineDetail(target.dataset.openDeadline);
    if(target.dataset.day)showDay(target.dataset.day);
    if(target.dataset.subjectDetail)showSubject(target.dataset.subjectDetail);
    if(target.dataset.subjectCalendar)showSubjectCalendar(target.dataset.subjectCalendar);
    if(target.dataset.filterSubjectDeadlines&&window.CampusDeadlines){$('#eval-dialog')?.close();window.CampusDeadlines.filterBySubject(target.dataset.filterSubjectDeadlines);}
    if(target.dataset.subjectStatus){state.subjectStatus=target.dataset.subjectStatus;renderSubjects();}
    if(target.dataset.subjectTerm){state.subjectTerm=target.dataset.subjectTerm;renderSubjects();}
    if(target.dataset.subjectYear){state.subjectYear=target.dataset.subjectYear;renderSubjects();}
    if(target.dataset.quickCompleteSubject&&window.CampusEval?.setSubjectStatusAndGrade){
      const code=target.dataset.quickCompleteSubject;
      const cur=window.CampusEval.getSubjectGrade(code);
      if(cur&&cur.completed){
        const input=prompt('Introduce la nueva nota final (0–10) o escribe "curso" para desmarcarla como ya cursada:',String(cur.finalGrade||5.0));
        if(input===null)return;
        if(input.trim().toLowerCase()==='curso'){
          window.CampusEval.setSubjectStatusAndGrade(code,false,null);
          toast('Asignatura devuelta a estado «En curso»');
        }else{
          const parsed=window.CampusEvalCore.parseGrade(input);
          if(parsed!==null){
            window.CampusEval.setSubjectStatusAndGrade(code,true,parsed);
            toast('Nota actualizada: '+fmtGrade(parsed));
          }
        }
      }else{
        const defVal=cur&&cur.gradedWeight>0?String(cur.finalGrade):'6.5';
        const input=prompt('Marcar asignatura como YA CURSADA / SUPERADA.\nIntroduce tu nota final (0–10):',defVal);
        if(input===null)return;
        const parsed=window.CampusEvalCore.parseGrade(input);
        if(parsed!==null){
          window.CampusEval.setSubjectStatusAndGrade(code,true,parsed);
          toast('Marcada como ya cursada con nota '+fmtGrade(parsed));
        }
      }
      renderSubjects();
      return;
    }
    if(target.dataset.quickGradeSubject&&window.CampusEval?.setSubjectStatusAndGrade){
      const code=target.dataset.quickGradeSubject;
      const cur=window.CampusEval.getSubjectGrade(code);
      const input=prompt('Editar calificación final en expediente (0–10):',String(cur?.finalGrade??5.0));
      if(input===null)return;
      const parsed=window.CampusEvalCore.parseGrade(input);
      if(parsed!==null){
        window.CampusEval.setSubjectStatusAndGrade(code,true,parsed);
        toast('Calificación actualizada a '+fmtGrade(parsed));
        renderSubjects();
      }
      return;
    }
    if(target.dataset.docCategory){state.docCategory=target.dataset.docCategory;renderDocuments();}
  });
  document.addEventListener('change',e=>{
    if(e.target.id==='only-confirmed'){state.onlyConfirmed=e.target.checked;persist();renderCalendar();return;}
    if(e.target.dataset.confirmSubject){const s=e.target.dataset.confirmSubject,t=e.target.dataset.confirmType,g=effectiveGroup(s,t);if(!g||g==='all'){e.target.checked=false;toast('Selecciona primero un grupo concreto');return;}if(!state.groups[s])state.groups[s]={};state.groups[s][t]=g;if(e.target.checked)state.confirmed[s+':'+t]=g;else delete state.confirmed[s+':'+t];persist();renderCalendar();if(state.route==='asignaturas')renderSubjects(true);return;}
    const subject=e.target.dataset.groupSubject,type=e.target.dataset.groupType;if(!subject||!type)return;
    if(!state.groups[subject])state.groups[subject]={};state.groups[subject][type]=e.target.value;delete state.confirmed[subject+':'+type];const box=document.querySelector('[data-confirm-subject="'+subject+'"][data-confirm-type="'+type+'"]');if(box)box.checked=false;persist();renderCalendar();if(state.route==='asignaturas')renderSubjects(true);toast('Selección guardada');
  });
  document.addEventListener('input',e=>{
    if(e.target.id==='subject-search'||e.target.id==='doc-search'){
      const id=e.target.id,value=e.target.value;
      if(id==='subject-search'){state.subjectSearch=value;renderSubjects(true);}else{state.docSearch=value;renderDocuments(true);}
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape')setMobileMenu(false);
    if((e.key==='Enter'||e.key===' ')&&e.target.classList?.contains('subject-card')){
      const code=e.target.dataset.subjectEval;
      if(code&&window.CampusEval){e.preventDefault();window.CampusEval.openEvaluation(code);}
    }
  });
  window.addEventListener('campus-eval-updated',()=>{
    if(state.route==='asignaturas')renderSubjects();
  });
  window.addEventListener('campus-tasks-updated',()=>{
    if(state.route==='calendario')renderCalendar();
    if(state.route==='asignaturas')renderSubjects();
  });
  window.addEventListener('campus-preferences-updated',()=>{
    try{
      const p=JSON.parse(localStorage.getItem('campus_preferences_v2')||'{}')||{};
      if(p.scheduleProfile!==SCHEDULE_PROFILE){
        state.groups=buildDefaultGroups();
        state.confirmed=buildDefaultConfirmed();
        state.onlyConfirmed=false;
        state.showAllSubgroups=false;
        localStorage.setItem('campus_preferences_v2',JSON.stringify({view:state.view,groups:state.groups,collapsed:state.collapsed,confirmed:state.confirmed,onlyConfirmed:state.onlyConfirmed,showAllSubgroups:state.showAllSubgroups,scheduleProfile:SCHEDULE_PROFILE}));
        if(window.CampusAuth&&window.CampusAuth.pushUserData)window.CampusAuth.pushUserData();
      }else{
        state.view=p.view==='month'?'month':'week';
        state.groups=p.groups&&typeof p.groups==='object'&&Object.keys(p.groups).length?p.groups:buildDefaultGroups();
        state.collapsed=p.collapsed===true;
        state.confirmed=p.confirmed&&Object.keys(p.confirmed).length?p.confirmed:buildDefaultConfirmed();
        state.onlyConfirmed=p.onlyConfirmed===true;
        state.showAllSubgroups=p.showAllSubgroups===true;
      }
      if(state.route==='calendario')renderCalendar();
      if(state.route==='asignaturas')renderSubjects();
    }catch(_){}
  });
  window.addEventListener('hashchange',()=>navigate(location.hash.slice(1),true));
  window.CampusApp={localURL,getSubjectOverview,showSubjectCalendar,getAttendance:()=>attendance,saveAttendance};
  hydrateIcons();setSidebar();navigate(location.hash.slice(1));
})();

