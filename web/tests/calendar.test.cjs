const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const C = require('../dist/calendar-core.js');

const context = { window: {} };
for (const file of ['data.js', 'schedule-data.js']) {
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../dist', file), 'utf8'), context);
}
const D = context.window.CampusData;
const S = context.window.CampusSchedule;

test('each subject has a unique, stable palette with WCAG AA readable text', () => {
  const luminance = hex => hex.slice(1).match(/../g).map(v => parseInt(v, 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => {
    const x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  assert.deepEqual(Object.keys(D.subjectColors).sort(), Array.from(D.subjects, s => s.code).sort());
  for (const field of ['accent', 'soft', 'ink']) {
    assert.equal(new Set(Object.values(D.subjectColors).map(c => c[field])).size, D.subjects.length, field + ' must be unique');
  }
  for (const s of D.subjects) {
    const c = D.subjectColors[s.code];
    for (const field of ['accent', 'soft', 'ink']) assert.match(c[field], /^#[0-9A-F]{6}$/);
    assert.ok(contrast(c.ink, c.soft) >= 4.5, s.code + ' text on tinted background');
    assert.ok(contrast(c.ink, '#FFFFFF') >= 4.5, s.code + ' text on white background');
  }
});

test('calendar arithmetic: leap years, month boundaries and daylight saving', () => {
  assert.equal(C.add('2026-10-24', 2), '2026-10-26');
  assert.equal(C.add('2027-03-27', 2), '2027-03-29');
  assert.equal(C.add('2028-02-28', 1), '2028-02-29');
  assert.equal(C.monday('2026-09-13'), '2026-09-07');
  assert.equal(C.shiftMonth('2026-12-31', 1), '2027-01-01');
  assert.throws(() => C.parse('2027-02-29'));
  for (let month = 0; month < 12; month++) {
    const value = C.key(new Date(2026, 8 + month, 1, 12)), days = C.monthDays(value);
    assert.equal(days.length, 42);
    assert.equal(new Set(days).size, 42);
    assert.equal(C.parse(days[0]).getDay(), 1);
    days.slice(1).forEach((day, i) => assert.equal(day, C.add(days[i], 1)));
    const last = new Date(C.parse(value).getFullYear(), C.parse(value).getMonth() + 1, 0).getDate();
    assert.equal(days.filter(day => day.slice(0, 7) === value.slice(0, 7)).length, last);
  }
});

test('overlaps keep every session, reuse lanes and distinguish alternative groups', () => {
  const input = [
    { id: 'a', subject: '01', start: '09:00', end: '11:00' },
    { id: 'b', subject: '02', start: '10:00', end: '12:00' },
    { id: 'c', subject: '01', start: '11:00', end: '12:00' },
    { id: 'd', subject: '03', start: '12:00', end: '13:00' }
  ];
  const actual = C.layout(input);
  assert.equal(actual.length, 4);
  assert.deepEqual(actual.map(e => e.lane), [0, 1, 0, 0]);
  assert.deepEqual(actual.map(e => e.conflict), [true, true, true, false]);
  assert.equal(actual[3].lanes, 1);
  assert.equal(C.layout([{ ...input[0] }, { ...input[0], id: 'e' }])[0].conflict, false);
  assert.equal(input[0].lane, undefined, 'does not mutate source data');
});

test('monthly totals cover the chosen month, not a week or adjacent calendar cells', () => {
  assert.deepEqual(C.range('2026-09-25', 'month'), { start: '2026-09-01', end: '2026-09-30' });
  assert.deepEqual(C.range('2026-09-25', 'week'), { start: '2026-09-21', end: '2026-09-25' });
  assert.deepEqual(C.range('2028-02-20', 'month'), { start: '2028-02-01', end: '2028-02-29' });
  const range = C.range('2026-10-10', 'month');
  assert.ok(S.events.filter(e => e.date >= range.start && e.date <= range.end).length > 0);
});

test('sessions expand into available space without covering overlapping sessions', () => {
  const layout = C.layout([
    { id: 'a', subject: '01', start: '09:00', end: '12:00' },
    { id: 'b', subject: '02', start: '09:00', end: '10:00' },
    { id: 'c', subject: '03', start: '09:00', end: '10:00' },
    { id: 'd', subject: '04', start: '10:00', end: '11:00' }
  ]);
  assert.equal(layout.find(e => e.id === 'd').span, 2);
  const byDate = Object.groupBy(S.events, e => e.date);
  for (const events of Object.values(byDate)) {
    const placed = C.layout(events);
    for (let i = 0; i < placed.length; i++) {
      const a = placed[i];
      assert.ok(a.span >= 1 && a.lane + a.span <= a.lanes);
      for (const b of placed.slice(i + 1)) {
        if (a.startMin < b.endMin && b.startMin < a.endMin) {
          assert.ok(a.lane + a.span <= b.lane || b.lane + b.span <= a.lane, 'Overlapping rendered rectangles: ' + a.id + ' / ' + b.id);
        }
      }
    }
  }
});

test('lab and tutorial collisions of one subject are not confused with alternative groups', () => {
  const collision = C.layout([
    { id: 'pl1', subject: '01', group: 'PL1', start: '09:00', end: '11:00' },
    { id: 'tg1', subject: '01', group: 'TG1', start: '10:00', end: '11:00' }
  ]);
  assert.equal(collision.length, 2);
  assert.ok(collision.every(e => e.conflict));
  const alternatives = C.layout([
    { id: 'ce1', subject: '01', group: 'CE1', start: '09:00', end: '10:00' },
    { id: 'ce2', subject: '01', group: 'CE2', start: '09:00', end: '10:00' }
  ]);
  assert.ok(alternatives.every(e => !e.conflict));
});

test('demo 1st-year curriculum has 9 subjects and 60 ECTS (24 first, 18 second, 18 annual)', () => {
  assert.equal(D.subjects.length, 9);
  assert.equal(D.subjects.reduce((n, s) => n + s.credits, 0), 60);
  assert.ok(D.subjects.every(s => s.year === 1));
  for (const [term, credits] of Object.entries({ first: 24, second: 18, annual: 18 })) {
    assert.equal(D.subjects.filter(s => s.term === term).reduce((n, s) => n + s.credits, 0), credits);
  }
});

test('demo schedule sessions have valid dates, slots, rooms, semesters and no duplicates', () => {
  assert.ok(S.events.length >= 400);
  const ids = new Set(), keys = new Set();
  for (const e of S.events) {
    assert.ok(D.subjects.some(s => s.code === e.subject));
    assert.ok(C.parse(e.date).getDay() >= 1 && C.parse(e.date).getDay() <= 5);
    assert.match(e.start, /^\d{2}:(00|30)$/);
    assert.match(e.end, /^\d{2}:(00|30)$/);
    assert.ok(C.minutes(e.start) < C.minutes(e.end));
    assert.match(e.group, /^(CE|PA|TG|PL)[1-7]$/);
    assert.ok(e.room.length > 0);
    assert.equal(e.semester, e.date < '2027-01-01' ? 1 : 2);
    const key = [e.subject, e.date, e.start, e.end, e.group, e.room].join('|');
    assert.ok(!keys.has(key), key);
    assert.ok(!ids.has(e.id), e.id);
    keys.add(key);
    ids.add(e.id);
  }
});

test('assigned groups cover all 9 demo subjects with zero clashes across the year', () => {
  assert.deepEqual(Object.keys(D.assignedGroups).sort(), Array.from(D.subjects, s => s.code).sort());
  const assignedEvents = S.events.filter(e => {
    const type = (e.group || '').match(/^[A-Za-z]+/)?.[0];
    return D.assignedGroups[e.subject]?.[type] === e.group;
  });
  assert.ok(assignedEvents.length > 0);
  const byDate = Object.groupBy(assignedEvents, e => e.date);
  for (const [dt, dayEvents] of Object.entries(byDate)) {
    const placed = C.layout(dayEvents);
    assert.ok(placed.every(e => !e.conflict), 'Unexpected clash on ' + dt);
  }
});
