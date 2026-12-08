(function(root){
  'use strict';

  function pad2(n){
    return String(n).padStart(2,'0');
  }

  function dateKey(dateInput){
    const d=dateInput instanceof Date?dateInput:new Date(dateInput||Date.now());
    if(isNaN(d.getTime()))return '';
    return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
  }

  function formatDuration(minutes){
    const m=Math.round(Number(minutes)||0);
    if(m<=0)return '0 min';
    if(m<60)return `${m} min`;
    const h=Math.floor(m/60);
    const rem=m%60;
    return rem>0?`${h}h ${rem}m`:`${h}h`;
  }

  function formatTimer(totalSeconds){
    const s=Math.max(0,Math.floor(Number(totalSeconds)||0));
    const mins=Math.floor(s/60);
    const secs=s%60;
    return `${pad2(mins)}:${pad2(secs)}`;
  }

  function parseMinutes(val){
    if(typeof val==='number'&&Number.isFinite(val))return Math.max(1,Math.min(1440,Math.round(val)));
    const s=String(val||'').trim().toLowerCase();
    if(!s)return null;
    // Format "1h 30m" or "1.5h" or "90" or "90m"
    if(/^(\d+)\s*h\s*(\d+)?\s*m?$/i.test(s)){
      const match=s.match(/^(\d+)\s*h\s*(\d+)?\s*m?$/i);
      const hours=parseInt(match[1],10)||0;
      const mins=parseInt(match[2],10)||0;
      return Math.max(1,Math.min(1440,hours*60+mins));
    }
    const decH=parseFloat(s.replace(',','.'));
    if(/h$/.test(s)&&Number.isFinite(decH)){
      return Math.max(1,Math.min(1440,Math.round(decH*60)));
    }
    const pureNum=parseInt(s,10);
    if(Number.isFinite(pureNum)&&pureNum>0){
      return Math.max(1,Math.min(1440,pureNum));
    }
    return null;
  }

  function getMonday(dateInput){
    const d=dateInput instanceof Date?new Date(dateInput.getTime()):new Date(dateInput||Date.now());
    const day=d.getDay();
    const diff=(day===0?-6:1)-day;
    d.setDate(d.getDate()+diff);
    return dateKey(d);
  }

  function cleanStudyData(raw){
    if(!raw||typeof raw!=='object')return {sessions:[]};
    const list=Array.isArray(raw.sessions)?raw.sessions:(Array.isArray(raw)?raw:[]);
    const cleanSessions=[];
    const seenIds=new Set();

    for(const item of list){
      if(!item||typeof item!=='object')continue;
      const minutes=parseInt(item.minutes,10);
      if(!Number.isFinite(minutes)||minutes<=0)continue;
      const date=String(item.date||'').trim();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;
      
      const id=String(item.id||('study-'+Math.random().toString(36).slice(2,10)));
      if(seenIds.has(id))continue;
      seenIds.add(id);

      cleanSessions.push({
        id,
        subject:String(item.subject||'general').trim().slice(0,30),
        minutes:Math.min(1440,minutes),
        date,
        note:String(item.note||'').trim().slice(0,250),
        createdAt:item.createdAt&&!isNaN(new Date(item.createdAt).getTime())?new Date(item.createdAt).toISOString():new Date().toISOString()
      });
    }

    cleanSessions.sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt));
    return {sessions:cleanSessions.slice(0,1000)};
  }

  function calculateStats(sessionsList,nowDate){
    const refDate=nowDate instanceof Date?nowDate:new Date(nowDate||Date.now());
    const todayStr=dateKey(refDate);
    const mondayStr=getMonday(refDate);

    // Calculate end of current week (Sunday)
    const monDate=new Date(mondayStr+'T00:00:00');
    const sunDate=new Date(monDate.getTime()+6*86400000);
    const sundayStr=dateKey(sunDate);

    const list=Array.isArray(sessionsList)?sessionsList:[];

    let todayMinutes=0;
    let weekMinutes=0;
    let totalMinutes=0;
    const bySubject={};
    const uniqueDates=new Set();

    for(const s of list){
      if(!s||!s.date)continue;
      const m=Number(s.minutes)||0;
      totalMinutes+=m;

      if(s.date===todayStr){
        todayMinutes+=m;
      }
      if(s.date>=mondayStr&&s.date<=sundayStr){
        weekMinutes+=m;
      }

      const sub=s.subject||'general';
      bySubject[sub]=(bySubject[sub]||0)+m;
      uniqueDates.add(s.date);
    }

    // Calculate streak (consecutive active days up to today or yesterday)
    let streak=0;
    let checkDate=new Date(todayStr+'T00:00:00');
    // If no study today, check if yesterday was active to keep streak alive
    if(!uniqueDates.has(todayStr)){
      checkDate.setDate(checkDate.getDate()-1);
    }

    while(uniqueDates.has(dateKey(checkDate))){
      streak++;
      checkDate.setDate(checkDate.getDate()-1);
    }

    return {
      todayMinutes,
      weekMinutes,
      totalMinutes,
      streakDays:streak,
      bySubject,
      totalSessions:list.length
    };
  }

  const api={
    dateKey,
    formatDuration,
    formatTimer,
    parseMinutes,
    getMonday,
    cleanStudyData,
    calculateStats
  };

  root.CampusStudyCore=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
