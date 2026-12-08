const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../dist/deadlines-core.js');

test('ICS preserves UTC timestamp, Unicode notes and safe event identifiers', () => {
  const notes='Información académica '.repeat(20);
  const ics=D.generateICS([{id:'personal\r\nEND:VEVENT',title:'Revisión',due:'2026-10-06T12:00',notes,done:true}],[],new Date('2026-09-21T10:20:30Z'));
  assert.ok(ics.includes('DTSTAMP:20260921T102030Z'));
  assert.ok(!ics.includes('STATUS:COMPLETED'));
  assert.equal(ics.split('\r\n').filter(line=>line==='END:VEVENT').length,1);
  for(const line of ics.split('\r\n'))assert.ok(Buffer.byteLength(line,'utf8')<=75);
  assert.ok(ics.replace(/\r\n /g,'').includes(notes));
});

test('opening deadlines preserves personal tasks mentioning excluded exams or subjects', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const source = fs.readFileSync(require.resolve('../dist/deadlines.js'), 'utf8');
  const loader = source.slice(source.indexOf('  function getHubData()'), source.indexOf('  function saveHubData('));
  const tasks = [
    {id:'personal-ext',title:'Consultar convocatoria extraordinaria',notes:''},
    {id:'personal-recognition',title:'Consultar reconocimiento',notes:'Física computacional'},
    {id:'custom',title:'Repasar cálculo diferencial',notes:''}
  ];
  const context = {
    H: {clean: value => value}, key: 'test',
    localStorage: {getItem: () => JSON.stringify({tasks})},
    officialDefaults: [], saveHubData: () => {throw Error('Reading must not rewrite personal tasks');}
  };
  const result = vm.runInNewContext(loader + '\ngetHubData()', context);
  assert.deepEqual(JSON.parse(JSON.stringify(result.tasks)), tasks);
});

test('monthCalendarDays returns complete 7-column grid starting on Monday', () => {
  const days = D.monthCalendarDays(2026, 9); // October 2026 (0-indexed: 9 = October)
  assert.equal(days.length % 7, 0);
  assert.ok(days.length === 35 || days.length === 42);
  
  // 1 Oct 2026 is a Thursday (index 3 if Monday is 0)
  const oct1 = days.find(d => d.date === '2026-10-01');
  assert.ok(oct1);
  assert.equal(oct1.isCurrentMonth, true);
  assert.equal(oct1.dayNumber, 1);
  
  // Leading days from Sept
  const leading = days.filter(d => d.date.startsWith('2026-09-'));
  assert.equal(leading.length, 3); // Mon 28, Tue 29, Wed 30 Sept
  assert.equal(leading[0].date, '2026-09-28');
  assert.equal(leading[0].isCurrentMonth, false);
});

test('daysRemaining and urgencyClass classify overdue, today and upcoming', () => {
  const now = new Date('2026-10-06T10:00:00');
  
  // Overdue
  const past = '2026-10-05T20:00';
  assert.equal(D.urgencyClass(past, false, now), 'overdue');
  assert.match(D.daysRemaining(past, now).text, /vencid/i);
  
  // Today
  const today = '2026-10-06T23:55';
  assert.equal(D.urgencyClass(today, false, now), 'today');
  assert.match(D.daysRemaining(today, now).text, /hoy/i);
  
  // This week / upcoming
  const in3Days = '2026-10-09T12:00';
  assert.equal(D.urgencyClass(in3Days, false, now), 'week');
  assert.match(D.daysRemaining(in3Days, now).text, /3 días/);
  
  // Done overrides overdue
  assert.equal(D.urgencyClass(past, true, now), 'done');
});

test('groupDeadlinesByDate groups tasks accurately', () => {
  const tasks = [
    { id: '1', title: 'Task A', due: '2026-10-06T23:59', kind: 'Entrega' },
    { id: '2', title: 'Task B', due: '2026-10-06', kind: 'Trámite' },
    { id: '3', title: 'Task C', due: '2026-11-30T23:55', kind: 'Entrega' },
    { id: '4', title: 'Task D', due: '', kind: 'Tarea' }
  ];
  const grouped = D.groupDeadlinesByDate(tasks);
  assert.equal(Object.keys(grouped).length, 2);
  assert.equal(grouped['2026-10-06'].length, 2);
  assert.equal(grouped['2026-11-30'].length, 1);
});

test('filterDeadlines respects subject, kind, status and text search', () => {
  const tasks = [
    { id: '1', title: 'Trabajo Tracker', subject: '03', kind: 'Entrega', done: false, due: '2026-11-30T23:55' },
    { id: '2', title: 'Examen Parcial Álgebra', subject: '01', kind: 'Examen', done: false, due: '2026-11-06T12:00' },
    { id: '3', title: 'Trámite Traslado', subject: '', kind: 'Trámite', done: true, due: '2026-09-14' }
  ];
  
  // Filter by subject
  assert.equal(D.filterDeadlines(tasks, { subject: '03' }).length, 1);
  
  // Filter by kind
  assert.equal(D.filterDeadlines(tasks, { kind: 'Examen' }).length, 1);
  assert.equal(D.filterDeadlines(tasks, { kind: 'Entrega' }).length, 1);
  
  // Filter by status
  assert.equal(D.filterDeadlines(tasks, { status: 'pending' }).length, 2);
  assert.equal(D.filterDeadlines(tasks, { status: 'done' }).length, 1);
  
  // Search
  assert.equal(D.filterDeadlines(tasks, { search: 'tracker' }).length, 1);
});

test('generateICS creates valid RFC 5545 calendar', () => {
  const tasks = [
    {
      id: 'tracker-1',
      title: 'Entrega final Tracker',
      due: '2026-11-30T23:55',
      kind: 'Entrega',
      subject: '03',
      notes: 'Subir vídeo a OneDrive y archivo trz.'
    }
  ];
  const subjects = [{ code: '03', name: 'Fundamentos de Mecánica' }];
  const ics = D.generateICS(tasks, subjects);
  
  assert.ok(ics.startsWith('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('VERSION:2.0'));
  assert.ok(ics.includes('SUMMARY:Entrega final Tracker'));
  assert.ok(ics.includes('DTSTART:20261130T235500'));
  assert.ok(ics.includes('CATEGORIES:Entrega,Fundamentos de Mecánica'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n') || ics.endsWith('END:VCALENDAR'));
});
