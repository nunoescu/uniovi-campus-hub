(function(root){
  'use strict';

  function pad(n){
    return String(n).padStart(2,'0');
  }

  function dateKey(d){
    return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  }

  function parseDate(val){
    if(!val)return null;
    const str=String(val).trim();
    if(/^\d{4}-\d{2}-\d{2}$/.test(str)){
      const [y,m,d]=str.split('-').map(Number);
      return new Date(y,m-1,d,23,59,59);
    }
    const d=new Date(str);
    return Number.isFinite(d.getTime())?d:null;
  }

  function monthCalendarDays(year, month){
    const firstDay=new Date(year, month, 1);
    const dayOfWeek=(firstDay.getDay()+6)%7; // 0=Lunes, 6=Domingo
    const daysInMonth=new Date(year, month+1, 0).getDate();
    
    // Total cells: at least 35, or 42 if needed
    const totalDays=dayOfWeek+daysInMonth;
    const totalCells=totalDays>35?42:35;
    
    const cells=[];
    const startDate=new Date(year, month, 1-dayOfWeek);
    
    for(let i=0;i<totalCells;i++){
      const curr=new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate()+i);
      const isCurMonth=curr.getFullYear()===year && curr.getMonth()===month;
      const dow=curr.getDay(); // 0=Sun, 6=Sat
      cells.push({
        date:dateKey(curr),
        dayNumber:curr.getDate(),
        month:curr.getMonth(),
        year:curr.getFullYear(),
        isCurrentMonth:isCurMonth,
        isWeekend:dow===0||dow===6
      });
    }
    return cells;
  }

  function daysRemaining(dueDate, now=new Date()){
    const target=parseDate(dueDate);
    if(!target)return {days:null, text:'Sin fecha', isOverdue:false, isToday:false, isTomorrow:false};
    
    const nowTime=now.getTime();
    const targetTime=target.getTime();
    const diffMs=targetTime-nowTime;
    
    const nowDateStr=dateKey(now);
    const targetDateStr=dateKey(target);
    
    const isToday=nowDateStr===targetDateStr;
    
    // Normalize to calendar day difference (midnight to midnight)
    const nowMid=new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const targetMid=new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
    const diffDays=Math.round((targetMid-nowMid)/(1000*60*60*24));
    
    let text='';
    let isOverdue=false;
    
    if(diffMs < 0 && !isToday){
      isOverdue=true;
      const daysAgo=Math.abs(diffDays);
      text=daysAgo===1?'Vencido ayer':`Vencido hace ${daysAgo} días`;
    }else if(isToday){
      text=diffMs<0?'Vencido hoy':'Vence hoy';
      isOverdue=diffMs<0;
    }else if(diffDays===1){
      text='Vence mañana';
    }else if(diffDays>1){
      text=`Faltan ${diffDays} días`;
    }else{
      text='Vencido';
      isOverdue=true;
    }
    
    return {
      days:diffDays,
      text,
      isOverdue,
      isToday,
      isTomorrow:diffDays===1
    };
  }

  function urgencyClass(dueDate, isDone, now=new Date()){
    if(isDone)return 'done';
    if(!dueDate)return 'nodate';
    const info=daysRemaining(dueDate, now);
    if(info.isOverdue)return 'overdue';
    if(info.isToday)return 'today';
    if(info.days!==null && info.days<=7)return 'week';
    return 'upcoming';
  }

  const obsoleteDeadlineIds=new Set([
    'exam-elec-ord',
    'fe-tg-1','fe-tg-2','fe-tg-3','fe-tg-4',
    'myo-tg-1s','em-tg-1s',
    'em-tg-2s','ffm-tg-2s','qm-tg-2s','trlf-tg-2s','myo-tg-2s','edafii-tg-2s'
  ]);

  function dedupDeadlines(tasks){
    const byId=new Map();
    const bySignature=new Map();
    for(const t of tasks||[]){
      if(!t||!t.title)continue;
      if(t.id && obsoleteDeadlineIds.has(t.id))continue;
      const sig=`${String(t.title).trim().toLowerCase()}|${String(t.due||'').slice(0,16)}|${String(t.subject||'')}`;
      if(t.id && byId.has(t.id)){
        const prev=byId.get(t.id);
        if(t.done && !prev.done)prev.done=true;
        if(t.notes && !prev.notes)prev.notes=t.notes;
        continue;
      }
      if(bySignature.has(sig)){
        const prev=bySignature.get(sig);
        if(t.done && !prev.done)prev.done=true;
        if(t.notes && !prev.notes)prev.notes=t.notes;
        continue;
      }
      const copy={...t};
      if(copy.id)byId.set(copy.id, copy);
      bySignature.set(sig, copy);
    }
    return [...bySignature.values()];
  }

  function groupDeadlinesByDate(tasks){
    const groups={};
    for(const t of dedupDeadlines(tasks)){
      if(!t||!t.due)continue;
      const dKey=String(t.due).slice(0,10);
      if(/^\d{4}-\d{2}-\d{2}$/.test(dKey)){
        if(!groups[dKey])groups[dKey]=[];
        groups[dKey].push(t);
      }
    }
    for(const dKey of Object.keys(groups)){
      groups[dKey].sort((a,b)=>Number(Boolean(a.done))-Number(Boolean(b.done))||String(a.due||'').localeCompare(String(b.due||''))||String(a.title||'').localeCompare(String(b.title||''),'es'));
    }
    return groups;
  }

  function filterDeadlines(tasks, options={}){
    const {subject, kind, status, search}=options;
    const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
    const sTerm=norm(search);
    
    return dedupDeadlines(tasks).filter(t=>{
      if(!t||!t.title)return false;
      if(subject && subject!=='all' && t.subject!==subject)return false;
      if(kind && kind!=='all' && t.kind!==kind)return false;
      if(status==='pending' && t.done)return false;
      if(status==='done' && !t.done)return false;
      if(sTerm){
        const text=norm(t.title+' '+(t.notes||'')+' '+(t.kind||''));
        if(!text.includes(sTerm))return false;
      }
      return true;
    });
  }

  function escapeICS(str){
    return String(str||'')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  function formatICSDate(dateStr){
    const d=parseDate(dateStr);
    if(!d)return null;
    const y=d.getFullYear();
    const m=pad(d.getMonth()+1);
    const day=pad(d.getDate());
    const hh=pad(d.getHours());
    const mm=pad(d.getMinutes());
    const ss=pad(d.getSeconds());
    return `${y}${m}${day}T${hh}${mm}${ss}`;
  }

  function generateICS(tasks, subjects=[], now=new Date()){
    const subMap=Object.fromEntries((subjects||[]).map(s=>[s.code, s.name]));
    const lines=[
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Universidad de Oviedo//Campus Fisica 2026-2027//ES',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:UniOvi · Plazos y Exámenes',
      'X-APPLE-CALENDAR-COLOR:#0066FF',
      'COLOR:#0066FF',
      'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
      'X-PUBLISHED-TTL:PT15M'
    ];
    
    const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
    
    for(const t of dedupDeadlines(tasks)){
      if(!t||!t.due)continue;
      const startObj=parseDate(t.due);
      const dtStart=formatICSDate(t.due);
      if(!dtStart||!startObj)continue;
      const durationMs=(t.kind==='Examen'?120:60)*60*1000;
      const endObj=new Date(startObj.getTime()+durationMs);
      const dtEnd=`${endObj.getFullYear()}${pad(endObj.getMonth()+1)}${pad(endObj.getDate())}T${pad(endObj.getHours())}${pad(endObj.getMinutes())}${pad(endObj.getSeconds())}`;
      
      const subName=subMap[t.subject]||'General';
      const uid=`uniovi-${encodeURIComponent(t.id || crypto.randomUUID())}@campus.uniovi.es`;
      const loc=t.subject?`Facultad de Ciencias · ${t.subject} ${subName}`:'Universidad de Oviedo · Campus Virtual';
      
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${uid}`);
      lines.push(`DTSTAMP:${stamp}`);
      lines.push(`DTSTART:${dtStart}`);
      lines.push(`DTEND:${dtEnd}`);
      lines.push(`SUMMARY:${escapeICS(t.title)}`);
      lines.push(`LOCATION:${escapeICS(loc)}`);
      lines.push('COLOR:#0066FF');
      
      const desc=[];
      if(t.kind)desc.push(`Tipo: ${t.kind}`);
      if(t.subject)desc.push(`Asignatura: ${t.subject} - ${subName}`);
      if(t.notes)desc.push(`Notas: ${t.notes}`);
      if(t.done)desc.push('Estado: COMPLETADO');
      
      lines.push(`DESCRIPTION:${escapeICS(desc.join('\n'))}`);
      lines.push(`CATEGORIES:${escapeICS(t.kind||'Académico')},${escapeICS(subName)}`);
      if(!t.done){
        lines.push('BEGIN:VALARM');
        lines.push('TRIGGER:-P1D');
        lines.push('ACTION:DISPLAY');
        lines.push(`DESCRIPTION:${escapeICS('Mañana: '+t.title)}`);
        lines.push('END:VALARM');
        lines.push('BEGIN:VALARM');
        lines.push('TRIGGER:-PT2H');
        lines.push('ACTION:DISPLAY');
        lines.push(`DESCRIPTION:${escapeICS('En 2 horas: '+t.title)}`);
        lines.push('END:VALARM');
      }
      lines.push('END:VEVENT');
    }
    
    lines.push('END:VCALENDAR');
    // Fold at 75 UTF-8 octets without splitting accented characters.
    const encoder=new TextEncoder();
    return lines.map(line=>{
      let folded='', width=0;
      for(const char of line){
        const size=encoder.encode(char).length;
        if(width+size>75){folded+='\r\n ';width=1;}
        folded+=char;width+=size;
      }
      return folded;
    }).join('\r\n')+'\r\n';
  }

  const api={
    pad,
    dateKey,
    parseDate,
    monthCalendarDays,
    daysRemaining,
    urgencyClass,
    dedupDeadlines,
    groupDeadlinesByDate,
    filterDeadlines,
    generateICS
  };

  root.CampusDeadlinesCore=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
