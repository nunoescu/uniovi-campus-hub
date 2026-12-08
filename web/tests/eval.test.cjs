const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../dist/eval-core.js');

test('round2 handles floating point precision correctly', () => {
  assert.equal(E.round2(3.14159), 3.14);
  assert.equal(E.round2(5.005), 5.01);
  assert.equal(E.round2(0), 0);
  assert.equal(E.round2('not a number'), 0);
});

test('parseGrade clamps and parses numbers and comma decimals', () => {
  assert.equal(E.parseGrade(''), null);
  assert.equal(E.parseGrade(null), null);
  assert.equal(E.parseGrade(undefined), null);
  assert.equal(E.parseGrade('abc'), null);
  assert.equal(E.parseGrade('7,5'), 7.5);
  assert.equal(E.parseGrade('8.25'), 8.25);
  assert.equal(E.parseGrade('12'), 10);
  assert.equal(E.parseGrade('-2'), 0);
});

test('academicLabel returns correct Spanish grade classification', () => {
  assert.equal(E.academicLabel(null), 'Sin calificar');
  assert.equal(E.academicLabel(4.99), 'Suspenso');
  assert.equal(E.academicLabel(5.0), 'Aprobado');
  assert.equal(E.academicLabel(6.9), 'Aprobado');
  assert.equal(E.academicLabel(7.0), 'Notable');
  assert.equal(E.academicLabel(8.8), 'Notable');
  assert.equal(E.academicLabel(9.0), 'Sobresaliente');
  assert.equal(E.academicLabel(10.0), 'Matrícula de Honor');
});

test('calculateGrade calculates weighted score and tracks completion', () => {
  const components = [
    { id: 'exam', name: 'Examen final', weight: 70, score: 8.0, minScore: 4.0 },
    { id: 'mid', name: 'Control intermedio', weight: 20, score: 7.0 },
    { id: 'tasks', name: 'Tareas', weight: 10, score: 9.0 }
  ];
  const res = E.calculateGrade(components);
  assert.equal(res.totalWeight, 100);
  assert.equal(res.gradedWeight, 100);
  // 8.0 * 0.70 + 7.0 * 0.20 + 9.0 * 0.10 = 5.6 + 1.4 + 0.9 = 7.9
  assert.equal(res.currentWeightedScore, 7.9);
  assert.equal(res.finalGrade, 7.9);
  assert.equal(res.isComplete, true);
  assert.equal(res.passed, true);
  assert.equal(res.failedMinRequirement, false);
  assert.equal(res.label, 'Notable');
  assert.equal(res.color, 'blue');
});

test('calculateGrade detects failed minimum score even if average >= 5.0', () => {
  const components = [
    { id: 'exam', name: 'Examen final', weight: 70, score: 3.5, minScore: 4.0 },
    { id: 'tasks', name: 'Tareas continuas', weight: 30, score: 10.0 }
  ];
  // Weighted: 3.5 * 0.7 + 10 * 0.3 = 2.45 + 3.0 = 5.45 >= 5.0, but exam < 4.0
  const res = E.calculateGrade(components);
  assert.equal(res.finalGrade, 5.45);
  assert.equal(res.failedMinRequirement, true);
  assert.equal(res.passed, false);
  assert.match(res.minRequirementNotice, /mínima de 4/);
});

test('requiredGrade computes exact grade needed in exam to pass or get notable', () => {
  const components = [
    { id: 'exam', name: 'Examen final', weight: 70, score: null },
    { id: 'tasks', name: 'Evaluación continua', weight: 30, score: 8.0 }
  ];
  // Continuous earned: 8.0 * 0.3 = 2.4 points.
  // To reach 5.0: needed from exam = 5.0 - 2.4 = 2.6 points.
  // Exam score required = 2.6 / 0.7 = 3.714... => 3.71
  assert.equal(E.requiredGrade(5.0, components, 'exam'), 3.71);
  // To reach 7.0: needed = 7.0 - 2.4 = 4.6 points => 4.6 / 0.7 = 6.57
  assert.equal(E.requiredGrade(7.0, components, 'exam'), 6.57);
  // If continuous is already 10 (3.0 pts) and target is 2.0:
  assert.equal(E.requiredGrade(2.0, components, 'exam'), 0);
  // If unreachable (e.g. target 10.0 but exam weight is 70 and continuous is 0):
  assert.equal(E.requiredGrade(10.0, [{ id: 'exam', weight: 70, score: null }, { id: 't', weight: 30, score: 0 }], 'exam'), null);
});

test('cleanEvaluations sanitizes input and drops rogue data', () => {
  const dirty = {
    '01': {
      mode: 'ordinaria',
      components: [
        { id: 'exam', name: 'Final', weight: 70, score: '8.5' },
        { id: 'bad', name: 'Hack', weight: 'invalid', score: 'bad' }
      ],
      updatedAt: 123456789,
      secret: 'should not be kept'
    },
    'invalid_subject': { mode: 'ordinaria' }
  };
  const cleaned = E.cleanEvaluations(dirty);
  assert.deepEqual(Object.keys(cleaned), ['01']);
  assert.equal(cleaned['01'].components.length, 2);
  assert.equal(cleaned['01'].components[0].score, 8.5);
  assert.equal(cleaned['01'].components[1].weight, 0);
  assert.equal(cleaned['01'].components[1].score, null);
  assert.equal(cleaned['01'].secret, undefined);
});


const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const H = require('../dist/hub-core.js');

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../dist/data.js'), 'utf8'), ctx);
const D = ctx.window.CampusData;

test('every enrolled subject has an official evaluation scheme with 100% weight sum', () => {
  assert.ok(D.evaluations, 'D.evaluations exists');
  for (const s of D.subjects) {
    const ev = D.evaluations[s.code];
    assert.ok(ev, 'Evaluation scheme exists for subject ' + s.code);
    assert.ok(ev.ordinaria, 'Ordinaria scheme exists for ' + s.code);
    assert.ok(Array.isArray(ev.ordinaria.components), 'Components is array for ' + s.code);
    assert.ok(ev.ordinaria.components.length >= 2, 'At least 2 components for ' + s.code);
    const sum = ev.ordinaria.components.reduce((acc, c) => acc + c.weight, 0);
    assert.equal(sum, 100, 'Sum of weights in ordinaria is 100% for ' + s.code);
  }
});

test('hub backup validation preserves evaluations correctly', () => {
  const backupData = {
    type: 'uniovi-backup',
    version: 1,
    hub: { tasks: [] },
    preferences: {},
    review: {},
    evaluations: {
      '01': {
        mode: 'ordinaria',
        components: [
          { id: 'exam', name: 'Examen', weight: 70, score: 7.5 }
        ],
        updatedAt: 123456
      }
    }
  };
  const validated = H.validateBackup(backupData, []);
  assert.ok(validated.evaluations, 'Evaluations preserved in validated backup');
  assert.equal(validated.evaluations['01'].components[0].score, 7.5);
});

test('computeAcademicSummary computes official recognized subjects and dynamic progress accurately', () => {
  const baseSummary = E.computeAcademicSummary(D.subjects, D.recognition, {}, D.degreeTotalCredits);
  assert.equal(baseSummary.totalDegreeCredits, 240);
  assert.equal(baseSummary.recognizedCredits, 36);
  assert.equal(baseSummary.passedCurrentCredits, 0);
  assert.equal(baseSummary.passedCredits, 36);
  assert.equal(baseSummary.activeEnrolledCredits, 84);
  assert.equal(baseSummary.degreePercentage, 15);
  assert.equal(baseSummary.projectedCredits, 120);
  assert.equal(baseSummary.projectedPercentage, 50);
  assert.equal(baseSummary.passedSubjectsCount, 5);
  assert.equal(baseSummary.weightedAverage, 6.13);
  assert.equal(baseSummary.simpleAverage, 6.33);

  // In-progress subject with partial/simulated grades MUST NOT affect averages until completed: true
  const evalsInProgress = E.cleanEvaluations({
    '01': {
      completed: false,
      components: [
        { id: 'exam', name: 'Examen final', weight: 70, score: 10 },
        { id: 'tasks', name: 'Tareas', weight: 30, score: 10 }
      ]
    }
  });
  const inProgressSummary = E.computeAcademicSummary(D.subjects, D.recognition, evalsInProgress, D.degreeTotalCredits);
  assert.equal(inProgressSummary.passedCredits, 36);
  assert.equal(inProgressSummary.weightedAverage, 6.13);
  assert.equal(inProgressSummary.simpleAverage, 6.33);
  assert.equal(inProgressSummary.courseWeightedAverage, null);
  assert.equal(inProgressSummary.combinedWeightedAverage, 6.13);

  // Now simulate passing subject '01' (Álgebra Lineal, 6 ECTS) with a 9.0 override
  const evalsWithPassed = E.cleanEvaluations({
    '01': { completed: true, finalGradeOverride: 9.0, components: [] },
    'R1': { completed: true, finalGradeOverride: 5.15, components: [] }
  });
  assert.equal(evalsWithPassed['01'].completed, true);
  assert.equal(evalsWithPassed['01'].finalGradeOverride, 9.0);
  assert.equal(evalsWithPassed['R1'].finalGradeOverride, 5.15);

  const updatedSummary = E.computeAcademicSummary(D.subjects, D.recognition, evalsWithPassed, D.degreeTotalCredits);
  assert.equal(updatedSummary.passedCurrentCredits, 6);
  assert.equal(updatedSummary.passedCredits, 42);
  assert.equal(updatedSummary.activeEnrolledCredits, 78);
  assert.equal(updatedSummary.degreePercentage, 17.5);
  assert.equal(updatedSummary.passedSubjectsCount, 6);
  // Weighted average: (220.8 + 6 * 9.0) / 42 = 274.8 / 42 = 6.5428... => 6.54
  assert.equal(updatedSummary.weightedAverage, 6.54);
  assert.equal(updatedSummary.courseWeightedAverage, 9.0);
});


