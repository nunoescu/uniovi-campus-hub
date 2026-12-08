const test = require('node:test');
const assert = require('node:assert/strict');
const Study = require('../dist/study-core.js');

test('formatDuration formats minutes cleanly', () => {
  assert.equal(Study.formatDuration(0), '0 min');
  assert.equal(Study.formatDuration(25), '25 min');
  assert.equal(Study.formatDuration(60), '1h');
  assert.equal(Study.formatDuration(90), '1h 30m');
  assert.equal(Study.formatDuration(125), '2h 5m');
});

test('formatTimer formats seconds to mm:ss', () => {
  assert.equal(Study.formatTimer(0), '00:00');
  assert.equal(Study.formatTimer(5), '00:05');
  assert.equal(Study.formatTimer(65), '01:05');
  assert.equal(Study.formatTimer(1500), '25:00');
  assert.equal(Study.formatTimer(3000), '50:00');
});

test('parseMinutes parses human inputs', () => {
  assert.equal(Study.parseMinutes(45), 45);
  assert.equal(Study.parseMinutes('25'), 25);
  assert.equal(Study.parseMinutes('1h'), 60);
  assert.equal(Study.parseMinutes('1h 30m'), 90);
  assert.equal(Study.parseMinutes('2h'), 120);
  assert.equal(Study.parseMinutes('1.5h'), 90);
  assert.equal(Study.parseMinutes('invalid'), null);
});

test('cleanStudyData drops invalid sessions and sorts descending', () => {
  const raw = {
    sessions: [
      { id: '1', date: '2026-11-08', minutes: 50, subject: '04' },
      null,
      { id: '2', date: 'not-a-date', minutes: 30 },
      { id: '3', date: '2026-11-09', minutes: 25, subject: '12', note: 'Problemas de Gauss' },
      { id: '1', date: '2026-11-08', minutes: 50 }, // duplicate id
      { id: '4', date: '2026-11-07', minutes: -10 } // negative minutes
    ]
  };
  const cleaned = Study.cleanStudyData(raw);
  assert.equal(cleaned.sessions.length, 2);
  assert.equal(cleaned.sessions[0].id, '3'); // latest date first
  assert.equal(cleaned.sessions[1].id, '1');
});

test('calculateStats aggregates today, week, bySubject and calculates streak correctly', () => {
  const sessions = [
    { id: 's1', date: '2026-11-09', minutes: 50, subject: '04' }, // Today (Monday)
    { id: 's2', date: '2026-11-09', minutes: 25, subject: '12' }, // Today
    { id: 's3', date: '2026-11-08', minutes: 60, subject: '12' }, // Yesterday (Sunday)
    { id: 's4', date: '2026-11-07', minutes: 40, subject: '05' }, // 2 days ago (Saturday)
    { id: 's5', date: '2026-11-05', minutes: 90, subject: '03' }  // Thursday (streak broken on Friday 06)
  ];
  const stats = Study.calculateStats(sessions, '2026-11-09');
  assert.equal(stats.todayMinutes, 75);
  // Nov 9 is Monday, so current week is only Nov 9
  assert.equal(stats.weekMinutes, 75);
  assert.equal(stats.totalMinutes, 265);
  assert.equal(stats.bySubject['04'], 50);
  assert.equal(stats.bySubject['12'], 85);
  assert.equal(stats.bySubject['05'], 40);
  // Consecutive days: Nov 9, Nov 8, Nov 7 -> 3 days streak!
  assert.equal(stats.streakDays, 3);
});

test('hub backup validation preserves study sessions correctly', () => {
  const HubCore = require('../dist/hub-core.js');
  const backupData = {
    type: 'uniovi-backup',
    version: 1,
    hub: { tasks: [] },
    preferences: {},
    review: {},
    study: {
      sessions: [
        { id: 'st1', date: '2026-11-09', minutes: 25, subject: '04' }
      ]
    }
  };
  const validated = HubCore.validateBackup(backupData, []);
  assert.ok(validated.study);
  assert.equal(validated.study.sessions.length, 1);
  assert.equal(validated.study.sessions[0].id, 'st1');
});

