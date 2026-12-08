const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createHash}=require('node:crypto');
const {pathToFileURL,fileURLToPath}=require('node:url');
const C=require('../dist/calendar-core.js');
function findRoot(dir){
  let curr = dir;
  while(curr !== path.dirname(curr)){
    if(fs.existsSync(path.join(curr,'2026-2027')) && fs.existsSync(path.join(curr,'Horarios'))) return curr;
    curr = path.dirname(curr);
  }
  return path.resolve(__dirname,'../..');
}
const root=findRoot(__dirname);
const context={window:{}};
for(const file of ['data.js','schedule-data.js'])vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../dist',file),'utf8'),context);
const D=context.window.CampusData,S=context.window.CampusSchedule;

test('Drive links cover every subject without claiming a campus sync',()=>{
  const connection=D.connections;
  assert.deepEqual(Object.keys(connection.driveFolderIds).sort(),Array.from(D.subjects,s=>s.code).sort());
  assert.equal(new Set(Object.values(connection.driveFolderIds)).size,12);
  for(const id of Object.values(connection.driveFolderIds))assert.match(id,/^[A-Za-z0-9_-]+$/);
  assert.equal(new URL(connection.driveRootUrl).hostname,'drive.google.com');
  assert.equal(new URL(connection.campusUrl).hostname,'www.campusvirtual.uniovi.es');
  assert.equal(connection.campusImportedAt,null);
  assert.equal(connection.automaticSync,false);
});

test('each subject has a unique, stable palette with readable text',()=>{
  const luminance=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[0.2126,0.7152,0.0722][i],0);
  const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
  assert.deepEqual(Object.keys(D.subjectColors).sort(),Array.from(D.subjects,s=>s.code).sort());
  for(const field of ['accent','soft','ink'])assert.equal(new Set(Object.values(D.subjectColors).map(c=>c[field])).size,12,field+' must be unique');
  for(const s of D.subjects){
    const c=D.subjectColors[s.code];
    for(const field of ['accent','soft','ink'])assert.match(c[field],/^#[0-9A-F]{6}$/);
    assert.ok(contrast(c.ink,c.soft)>=4.5,s.code+' text on tinted background');
    assert.ok(contrast(c.ink,'#FFFFFF')>=4.5,s.code+' text on white background');
  }
});

test('calendar arithmetic: leap years, month boundaries and daylight saving',()=>{
  assert.equal(C.add('2026-10-24',2),'2026-10-26');
  assert.equal(C.add('2027-03-27',2),'2027-03-29');
  assert.equal(C.add('2028-02-28',1),'2028-02-29');
  assert.equal(C.monday('2026-09-13'),'2026-09-07');
  assert.equal(C.shiftMonth('2026-12-31',1),'2027-01-01');
  assert.throws(()=>C.parse('2027-02-29'));
  for(let month=0;month<12;month++){
    const value=C.key(new Date(2026,8+month,1,12)),days=C.monthDays(value);
    assert.equal(days.length,42);assert.equal(new Set(days).size,42);
    assert.equal(C.parse(days[0]).getDay(),1);
    days.slice(1).forEach((day,i)=>assert.equal(day,C.add(days[i],1)));
    const last=new Date(C.parse(value).getFullYear(),C.parse(value).getMonth()+1,0).getDate();
    assert.equal(days.filter(day=>day.slice(0,7)===value.slice(0,7)).length,last);
  }
});
test('overlaps keep every session, reuse lanes and distinguish alternative groups',()=>{
  const input=[{id:'a',subject:'01',start:'09:00',end:'11:00'},{id:'b',subject:'02',start:'10:00',end:'12:00'},{id:'c',subject:'01',start:'11:00',end:'12:00'},{id:'d',subject:'03',start:'12:00',end:'13:00'}];
  const actual=C.layout(input);
  assert.equal(actual.length,4);assert.deepEqual(actual.map(e=>e.lane),[0,1,0,0]);
  assert.deepEqual(actual.map(e=>e.conflict),[true,true,true,false]);
  assert.equal(actual[3].lanes,1);
  assert.equal(C.layout([{...input[0]},{...input[0],id:'e'}])[0].conflict,false);
  assert.equal(input[0].lane,undefined,'does not mutate source data');
});
test('monthly totals cover the chosen month, not a week or adjacent calendar cells',()=>{
  assert.deepEqual(C.range('2026-09-25','month'),{start:'2026-09-01',end:'2026-09-30'});
  assert.deepEqual(C.range('2026-09-25','week'),{start:'2026-09-21',end:'2026-09-25'});
  assert.deepEqual(C.range('2028-02-20','month'),{start:'2028-02-01',end:'2028-02-29'});
  const range=C.range('2026-09-10','month');
  assert.equal(S.events.filter(e=>e.date>=range.start&&e.date<=range.end).length,194);
});
test('sessions expand into available space without covering overlapping sessions',()=>{
  const layout=C.layout([
    {id:'a',subject:'01',start:'09:00',end:'12:00'},
    {id:'b',subject:'02',start:'09:00',end:'10:00'},
    {id:'c',subject:'03',start:'09:00',end:'10:00'},
    {id:'d',subject:'04',start:'10:00',end:'11:00'}
  ]);
  assert.equal(layout.find(e=>e.id==='d').span,2);
  const byDate=Object.groupBy(S.events,e=>e.date);
  for(const events of Object.values(byDate)){
    const placed=C.layout(events);
    for(let i=0;i<placed.length;i++){
      const a=placed[i];assert.ok(a.span>=1&&a.lane+a.span<=a.lanes);
      for(const b of placed.slice(i+1)){
        if(a.startMin<b.endMin&&b.startMin<a.endMin)assert.ok(a.lane+a.span<=b.lane||b.lane+b.span<=a.lane,'Overlapping rendered rectangles: '+a.id+' / '+b.id);
      }
    }
  }
});
test('lab and tutorial collisions of one subject are not confused with alternative groups',()=>{
  const collision=C.layout([
    {id:'pl1',subject:'01',group:'PL1',start:'09:00',end:'11:00'},
    {id:'tg1',subject:'01',group:'TG1',start:'10:00',end:'11:00'}
  ]);
  assert.equal(collision.length,2);assert.ok(collision.every(e=>e.conflict));
  const alternatives=C.layout([{id:'ce1',subject:'01',group:'CE1',start:'09:00',end:'10:00'},{id:'ce2',subject:'01',group:'CE2',start:'09:00',end:'10:00'}]);
  assert.ok(alternatives.every(e=>!e.conflict));
});
test('12 subjects, 84 planned ECTS, 36 requested ECTS and 30 enrolled ECTS excluded',()=>{
  assert.equal(D.subjects.length,12);assert.equal(D.subjects.reduce((n,s)=>n+s.credits,0),84);
  assert.equal(D.recognition.length,5);assert.equal(D.recognition.reduce((n,s)=>n+s.credits,0),36);
  assert.equal(D.recognition.filter(s=>s.enrolled).reduce((n,s)=>n+s.credits,0),30);
  for(const [term,credits] of Object.entries({first:30,second:24,annual:30}))assert.equal(D.subjects.filter(s=>s.term===term).reduce((n,s)=>n+s.credits,0),credits);
  const codes = ['01','02','03','04','05','07','08','09','10','11','12','13'];
  D.subjects.forEach((s,i)=>assert.equal(s.code,codes[i]));
});
test('1900 dated sessions: valid sources, rooms, time slots, semesters and no duplicates',()=>{
  assert.equal(S.events.length,1900);const ids=new Set(),keys=new Set();
  for(const e of S.events){
    assert.ok(D.subjects.some(s=>s.code===e.subject));
    assert.ok(C.parse(e.date).getDay()>=1&&C.parse(e.date).getDay()<=5);
    assert.match(e.start,/^\d{2}:(00|30)$/);assert.match(e.end,/^\d{2}:(00|30)$/);
    assert.ok(C.minutes(e.start)<C.minutes(e.end));
    assert.match(e.group,/^(CE|PA|TG|PL)[1-7]$/);assert.ok(e.room.length>0);
    assert.match(e.sourceFile,/^Detalle_[12]F\.pdf$/);assert.ok(e.page>=2&&e.page<=18);
    assert.equal(e.semester,e.date<'2027-01-01'?1:2);
    const key=[e.subject,e.date,e.start,e.end,e.group,e.room].join('|');
    assert.ok(!keys.has(key),key);assert.ok(!ids.has(e.id),e.id);keys.add(key);ids.add(e.id);
  }
  assert.ok(!S.events.some(e=>e.subject==='06'));
  assert.ok(S.events.some(e=>e.subject==='01'&&e.date==='2026-09-11'&&e.group==='CE2'));
});
test('every subject/group/semester matches programmed hours printed in PDF pages 1 and 10',()=>{
  // [lecture hours, seminar hours, tutorial groups, tutorial hours, lab groups, lab hours, seminar groups]
  const expected={
    '01/1':[39,13,4,4], '02/1':[39,13,6,4], '03/1':[39,13,6,4],
    '04/1':[39,6,6,4,6,7], '05/1':[39,13,3,4],
    '07/2':[39,13,4,4], '08/2':[39,14,6,4], '09/2':[39,6,6,4,6,7],
    '10/2':[39,13,7,4,0,0,4], '11/1':[39,13,4,4], '11/2':[39,13,4,4],
    '12/1':[39,13,7,4,0,0,4], '12/2':[39,13,7,4,0,0,4],
    '13/1':[18,6,7,2], '13/2':[21,7,7,2]
  };
  for(const [key,[ce,pa,tgCount,tg,plCount=0,pl=0,paCount=2]] of Object.entries(expected)){
    const [subject,semester]=key.split('/'),actual={};
    S.events.filter(e=>e.subject===subject&&e.semester===+semester).forEach(e=>{actual[e.group]=(actual[e.group]||0)+(C.minutes(e.end)-C.minutes(e.start))/60;});
    const want={};
    for(const [type,count,hours] of [['CE',2,ce],['PA',paCount,pa],['TG',tgCount,tg],['PL',plCount,pl]])for(let i=1;i<=count;i++)want[type+i]=hours;
    assert.deepEqual(actual,want,key);
  }
});
test('all document/folder links resolve locally and timetable hashes still match',()=>{
  const index=pathToFileURL(path.resolve(__dirname,'../dist/index.html'));
  const depth=index.pathname.includes('/Gestion_y_Herramientas/')?'../../../':'../../';
  D.documents.forEach(doc=>{
    const href=new URL(depth+doc.path.split('/').map(encodeURIComponent).join('/'),index);
    assert.ok(fs.existsSync(fileURLToPath(href)),doc.title);
  });
  D.subjects.forEach(s=>assert.ok(fs.statSync(path.join(root,'2026-2027',s.folder)).isDirectory(),s.name));
  for(const source of S.coverage.sources)assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,'Horarios',source.file))).digest('hex'),source.sha256,source.file+' changed: recheck schedule');
});
test('official SIES individualized groups (estudiante@uniovi.es) cover all 12 subjects and match 785 sessions',()=>{
  assert.deepEqual(Object.keys(D.assignedGroups).sort(),Array.from(D.subjects,s=>s.code).sort());
  const siesEvents=S.events.filter(e=>{
    const type=(e.group||'').match(/^[A-Za-z]+/)?.[0];
    return D.assignedGroups[e.subject]?.[type]===e.group;
  });
  assert.equal(siesEvents.length,785);
  assert.equal(siesEvents.filter(e=>e.semester===1).length,418);
  assert.equal(siesEvents.filter(e=>e.semester===2).length,367);
});
test('general strike schedule exceptions on 2026-11-11 cover Algebra Lineal, EDAFI, Metodos, Mecanica y Ondas and Electromagnetismo without removing events',()=>{
  assert.ok(Array.isArray(D.scheduleExceptions));
  const nov11Strikes=D.scheduleExceptions.filter(x=>x.date==='2026-11-11'&&x.type==='strike');
  assert.equal(nov11Strikes.length,5);
  const subjects=nov11Strikes.map(x=>x.subject).sort();
  assert.equal(subjects.length, 5);
  assert.equal(subjects[0], '01');
  assert.equal(subjects[1], '04');
  assert.equal(subjects[2], '05');
  assert.equal(subjects[3], '11');
  assert.equal(subjects[4], '12');
  for(const exc of nov11Strikes){
    assert.equal(exc.badge,'HUELGA');
    assert.equal(exc.strikethrough,true);
    assert.ok(exc.reason.length>0);
  }
  // Assert sessions still exist in S.events (not removed)
  const nov11Events=S.events.filter(e=>e.date==='2026-11-11');
  assert.ok(nov11Events.some(e=>e.subject==='01'));
  assert.ok(nov11Events.some(e=>e.subject==='04'));
  assert.ok(nov11Events.some(e=>e.subject==='05'));
  assert.ok(nov11Events.some(e=>e.subject==='11'));
  assert.ok(nov11Events.some(e=>e.subject==='12'));
});
test('TG shift exception for Álgebra Lineal moves Tuesday conflict to Friday TG3',()=>{
  const tg4Exc=D.scheduleExceptions.find(x=>x.id==='al-tg4-traslado-20261117');
  assert.ok(tg4Exc);
  assert.equal(tg4Exc.strikethrough,true);
  assert.equal(tg4Exc.badge,'CAMBIO TG');

  const tg3Exc=D.scheduleExceptions.find(x=>x.id==='al-tg3-asistencia-20261120');
  assert.ok(tg3Exc);
  assert.equal(tg3Exc.includeInSchedule,true);
  assert.equal(tg3Exc.badge,'TURNO ADAPTADO');
});


