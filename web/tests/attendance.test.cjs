const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../dist/calendar-core.js');

test('cleanAttendance drops invalid entries and non-booleans', () => {
  const raw = {
    'pdf-1': true,
    'pdf-2': false,
    'pdf-3': 'yes',
    '': true,
    'pdf-4': null
  };
  const cleaned = C.cleanAttendance(raw);
  assert.equal(cleaned['pdf-1'], true);
  assert.equal(cleaned['pdf-2'], undefined);
  assert.equal(cleaned['pdf-3'], undefined);
  assert.equal(cleaned['pdf-4'], undefined);
});

test('attendanceStats computes percentage and totals correctly', () => {
  const events = [
    { id: 'ev1', subject: '04', date: '2026-11-09' },
    { id: 'ev2', subject: '04', date: '2026-11-09' },
    { id: 'ev3', subject: '12', date: '2026-11-10' },
    { id: 'ev4', subject: '11', date: '2026-11-11' }
  ];
  const map = {
    'ev1': true,
    'ev3': true
  };
  const stats = C.attendanceStats(events, map);
  assert.equal(stats.total, 4);
  assert.equal(stats.attended, 2);
  assert.equal(stats.percentage, 50);
  assert.equal(stats.bySubject['04'].total, 2);
  assert.equal(stats.bySubject['04'].attended, 1);
  assert.equal(stats.bySubject['04'].percentage, 50);
  assert.equal(stats.bySubject['12'].total, 1);
  assert.equal(stats.bySubject['12'].attended, 1);
  assert.equal(stats.bySubject['12'].percentage, 100);
  assert.equal(stats.bySubject['11'].total, 1);
  assert.equal(stats.bySubject['11'].attended, 0);
  assert.equal(stats.bySubject['11'].percentage, 0);
});

test('attendanceStats handles 0 events gracefully', () => {
  const stats = C.attendanceStats([], {});
  assert.equal(stats.total, 0);
  assert.equal(stats.attended, 0);
  assert.equal(stats.percentage, 0);
});

test('attendanceStats handles 100% attendance', () => {
  const events = [
    { id: 'a', subject: '01' },
    { id: 'b', subject: '02' }
  ];
  const map = { a: true, b: true };
  const stats = C.attendanceStats(events, map);
  assert.equal(stats.percentage, 100);
  assert.equal(stats.attended, 2);
  assert.equal(stats.total, 2);
});

test('hub backup validation preserves attendance correctly', () => {
  const HubCore = require('../dist/hub-core.js');
  const backupData = {
    type: 'uniovi-backup',
    version: 1,
    hub: { tasks: [] },
    preferences: {},
    review: {},
    attendance: {
      'pdf-8': true,
      'pdf-12': true
    }
  };
  const validated = HubCore.validateBackup(backupData, []);
  assert.ok(validated.attendance);
  assert.equal(validated.attendance['pdf-8'], true);
  assert.equal(validated.attendance['pdf-12'], true);
});
