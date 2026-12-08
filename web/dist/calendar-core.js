/* Date-only arithmetic: deliberately independent of UTC and daylight saving time. */
(function (root) {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  function parse(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Fecha no válida');
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(y, m - 1, d, 12);
    if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) throw new Error('Fecha no válida');
    return date;
  }
  function key(date) { return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`; }
  function add(value, days) { const date = parse(value); date.setDate(date.getDate() + days); return key(date); }
  function monday(value) { const day = parse(value).getDay(); return add(value, -(day + 6) % 7); }
  function monthDays(value) {
    const date = parse(value);
    const start = monday(key(new Date(date.getFullYear(), date.getMonth(), 1, 12)));
    return Array.from({length:42}, (_, i) => add(start, i));
  }
  function shiftMonth(value, amount) { const date = parse(value); return key(new Date(date.getFullYear(), date.getMonth()+amount, 1, 12)); }
  function minutes(time) { const [h,m] = time.split(':').map(Number); return h*60 + m; }
  function overlaps(a,b) { return a.startMin < b.endMin && b.startMin < a.endMin; }
  function sameAttendance(a,b) {
    if(a.subject!==b.subject)return true;
    if(!a.group||!b.group)return false;
    const type=e=>e.group.match(/^[A-Za-z]+/)?.[0];
    return type(a)!==type(b)||a.group===b.group;
  }
  function range(value,view) {
    const start=view==='month'?value.slice(0,7)+'-01':monday(value);
    return {start,end:view==='month'?add(shiftMonth(start,1),-1):add(start,4)};
  }
  // Interval partitioning: reuse lanes as soon as they are free, including touching edges.
  function layout(events) {
    const sorted = events.map(e=>({...e,startMin:minutes(e.start),endMin:minutes(e.end)}))
      .sort((a,b)=>a.startMin-b.startMin || b.endMin-a.endMin || a.id.localeCompare(b.id));
    let cluster=[], maxEnd=-1;
    const place = () => {
      const ends=[];
      cluster.forEach(e=>{let lane=ends.findIndex(end=>end<=e.startMin);if(lane<0)lane=ends.length;ends[lane]=e.endMin;e.lane=lane;});
      cluster.forEach(e=>{
        e.lanes=ends.length;e.span=1;
        for(let lane=e.lane+1;lane<ends.length;lane++){
          if(cluster.some(other=>other.lane===lane&&overlaps(e,other)))break;
          e.span++;
        }
        e.conflict=cluster.some(other=>other!==e&&sameAttendance(e,other)&&overlaps(e,other));
      });
    };
    sorted.forEach(e=>{if(cluster.length && e.startMin>=maxEnd){place();cluster=[];maxEnd=-1;}cluster.push(e);maxEnd=Math.max(maxEnd,e.endMin);});
    if(cluster.length)place();
    return sorted;
  }
  function cleanAttendance(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof k === 'string' && k.length <= 100 && v === true) {
        out[k] = true;
      }
    }
    return out;
  }
  function attendanceStats(events, attendanceMap) {
    const list = Array.isArray(events) ? events : [];
    const map = (attendanceMap && typeof attendanceMap === 'object') ? attendanceMap : {};
    const total = list.length;
    let attended = 0;
    const bySubject = {};
    for (const ev of list) {
      if (!ev) continue;
      const sub = ev.subject || 'general';
      if (!bySubject[sub]) bySubject[sub] = { total: 0, attended: 0, percentage: 0 };
      bySubject[sub].total++;
      if (map[ev.id] === true) {
        attended++;
        bySubject[sub].attended++;
      }
    }
    for (const sub of Object.keys(bySubject)) {
      const s = bySubject[sub];
      s.percentage = s.total > 0 ? Math.round((s.attended / s.total) * 100) : 0;
    }
    return {
      total,
      attended,
      percentage: total > 0 ? Math.round((attended / total) * 100) : 0,
      bySubject
    };
  }
  const api={parse,key,add,monday,monthDays,shiftMonth,minutes,range,layout,cleanAttendance,attendanceStats};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.CalendarCore=api;
})(typeof window!=='undefined'?window:this);
