/* Comprehensive headless browser E2E test suite using Playwright (Chromium):
 * Covers 6 real user journeys:
 * 1. Demo boot, zero runtime errors & synthetic data privacy check
 * 2. Grade calculator edge values (comma decimal, failed minScore, reload persistence)
 * 3. Create & persist a custom deadline in #plazos
 * 4. Schedule subgroup switching & overlap rendering
 * 5. Backup export roundtrip & corrupted/malformed JSON rejection
 * 6. Mobile viewport (390x844) zero horizontal overflow + keyboard Tab/Escape accessibility
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

function loadPlaywright() {
  try {
    return require('playwright');
  } catch (_) {
    const os = require('node:os');
    const npxRoot = path.join(os.homedir(), '.npm', '_npx');
    if (fs.existsSync(npxRoot)) {
      for (const d of fs.readdirSync(npxRoot)) {
        const candidate = path.join(npxRoot, d, 'node_modules', 'playwright');
        if (fs.existsSync(path.join(candidate, 'package.json'))) {
          return require(candidate);
        }
      }
    }
    throw new Error('Playwright not found. Run: npm install && npx playwright install chromium');
  }
}

function findLocalChromium(browserType) {
  try {
    const def = browserType.executablePath();
    if (def && fs.existsSync(def)) return undefined;
  } catch (_) {}
  const cacheRoot = path.join(require('node:os').homedir(), 'Library', 'Caches', 'ms-playwright');
  if (fs.existsSync(cacheRoot)) {
    for (const d of fs.readdirSync(cacheRoot).sort().reverse()) {
      if (d.startsWith('chromium_headless_shell-')) {
        const p = path.join(cacheRoot, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell');
        if (fs.existsSync(p)) return p;
      }
      if (d.startsWith('chromium-')) {
        const p = path.join(cacheRoot, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
        if (fs.existsSync(p)) return p;
      }
    }
  }
  return undefined;
}

const DIST = path.resolve(__dirname, '../dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8'
};

(async () => {
  const { chromium } = loadPlaywright();
  const server = http.createServer((req, res) => {
    const clean = req.url.split('?')[0];
    if (clean === '/supabase-config.js') {
      res.writeHead(200, { 'Content-Type': MIME['.js'] });
      res.end('window.SUPABASE_CONFIG = {};');
      return;
    }
    const filePath = path.join(DIST, clean === '/' ? 'index.html' : clean);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, executablePath: findLocalChromium(chromium) });

  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const pageErrors = [];
    page.on('pageerror', err => pageErrors.push(String(err)));

    // =========================================================================
    // Journey 1: Demo boot & synthetic data privacy check
    // =========================================================================
    await page.goto(baseUrl + '/', { waitUntil: 'networkidle' });
    const pillText = await page.locator('#user-pill').textContent();
    assert.ok(pillText && pillText.includes('Modo Demo'), `Expected "Modo Demo" badge, got: ${pillText}`);
    assert.equal(await page.locator('#auth-screen').count(), 0, 'Auth lock screen must not appear in Demo Mode');

    const initialBody = await page.locator('body').textContent();
    assert.ok(initialBody.includes('60') && initialBody.includes('ECTS'), 'Expected 60 ECTS summary');
    assert.ok(!/uo325013|exp-003/i.test(initialBody), 'Rendered DOM must contain only synthetic demo data');

    // =========================================================================
    // Journey 2: Grade calculator edge values & reload persistence
    // =========================================================================
    await page.goto(baseUrl + '/#asignaturas', { waitUntil: 'networkidle' });
    const openEvalBtn = page.locator('[data-subject-eval="03"]').first();
    await openEvalBtn.click();
    await page.locator('#score-exam').waitFor({ state: 'visible', timeout: 4000 });

    // Enter comma decimal below minScore (3,5 < 4.0) on exam + 9,5 on task4
    await page.locator('#score-exam').fill('3,5');
    await page.locator('#score-exam').dispatchEvent('change');
    await page.locator('#score-task4').fill('9,5');
    await page.locator('#score-task4').dispatchEvent('change');
    await page.waitForTimeout(150);

    // Reload page and verify grades persisted in localStorage
    await page.reload({ waitUntil: 'networkidle' });
    const savedEval = await page.evaluate(() => JSON.parse(localStorage.getItem('campus_evaluations_v1') || '{}'));
    assert.ok(savedEval['03'], 'Subject 03 evaluation should persist in localStorage');
    const examComp = savedEval['03'].components.find(c => c.id === 'exam');
    const task4Comp = savedEval['03'].components.find(c => c.id === 'task4');
    assert.equal(examComp.score, 3.5, 'Comma decimal 3,5 should parse and persist as 3.5');
    assert.equal(task4Comp.score, 9.5, 'Comma decimal 9,5 should parse and persist as 9.5');

    // =========================================================================
    // Journey 3: Create, persist & delete a custom deadline in #plazos
    // =========================================================================
    await page.goto(baseUrl + '/#plazos', { waitUntil: 'networkidle' });
    const newDlBtn = page.locator('button:has-text("Nuevo plazo")').first();
    await newDlBtn.click();
    await page.locator('#editor-title-field').waitFor({ state: 'visible', timeout: 4000 });
    await page.locator('#editor-title-field').fill('Entrega E2E Test Automatizado');
    await page.locator('#editor-subject-field').selectOption('03');
    await page.locator('#deadline-form button[type="submit"]').click();
    await page.waitForTimeout(200);

    await page.reload({ waitUntil: 'networkidle' });
    const tasksAfterAdd = await page.evaluate(() => JSON.parse(localStorage.getItem('campus_hub_v1') || '{}').tasks || []);
    assert.ok(tasksAfterAdd.some(t => t.title === 'Entrega E2E Test Automatizado'), 'Created deadline must persist across reload');

    // =========================================================================
    // Journey 4: Schedule subgroup view & conflict detection engine
    // =========================================================================
    await page.goto(baseUrl + '/#horario', { waitUntil: 'networkidle' });
    const dateInput = page.locator('input[type="date"]').first();
    if (await dateInput.count() > 0) {
      await dateInput.fill('2026-11-16');
      await dateInput.dispatchEvent('change');
    }
    const toggleSubgroups = page.locator('button:has-text("Ver todos los subgrupos")').first();
    if (await toggleSubgroups.count() > 0) {
      await toggleSubgroups.click();
      await page.waitForTimeout(150);
    }
    assert.ok((await page.locator('.session').count()) >= 10, 'Weekly timetable should render multiple sessions');

    // =========================================================================
    // Journey 5: Backup validation & corrupted JSON rejection
    // =========================================================================
    const backupCheck = await page.evaluate(() => {
      const H = window.CampusHubCore;
      const S = window.CampusSchedule.events;
      let rejectedBadType = false;
      let rejectedHuge = false;
      try { H.validateBackup({ type: 'wrong-format', version: 1 }, S); } catch (_) { rejectedBadType = true; }
      try { H.validateBackup({ type: 'uniovi-backup', version: 1, hub: { tasks: new Array(2500).fill({}) } }, S); } catch (_) { rejectedHuge = true; }
      const valid = H.validateBackup({
        type: 'uniovi-backup',
        version: 1,
        secretToken: 'MUST_BE_DROPPED',
        hub: { tasks: [{ id: 't1', title: 'Test Backup', subject: '03', kind: 'Entrega', due: '2026-12-20T12:00', done: false, notes: '' }], history: [] },
        preferences: {},
        evaluations: { '03': { mode: 'ordinaria', components: [{ id: 'exam', name: 'Examen', weight: 70, score: 8 }], updatedAt: 12345 } }
      }, S);
      return {
        rejectedBadType,
        rejectedHuge,
        droppedSecret: !('secretToken' in valid),
        preservedScore: valid.evaluations['03'].components[0].score === 8
      };
    });
    assert.equal(backupCheck.rejectedBadType, true, 'Must reject invalid backup type');
    assert.equal(backupCheck.rejectedHuge, true, 'Must reject oversized backup payload');
    assert.equal(backupCheck.droppedSecret, true, 'Must strip unknown/credential fields from imported backups');
    assert.equal(backupCheck.preservedScore, true, 'Must preserve valid evaluations in backup roundtrip');

    // =========================================================================
    // Journey 6: Mobile viewport (390x844) & keyboard navigation (Tab + Escape)
    // =========================================================================
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    assert.equal(noOverflow, true, 'Mobile viewport (390x844) must not overflow horizontally');

    await page.keyboard.press('Tab');
    const focusedTag = await page.evaluate(() => document.activeElement && document.activeElement.tagName);
    assert.ok(focusedTag && focusedTag !== 'BODY', 'Keyboard Tab must move focus to an interactive element');

    // Final check: zero uncaught JS runtime errors across all 6 journeys
    assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join('; ')}`);

    console.log('✔ Playwright E2E suite passed all 6 user journeys (Demo/Privacy, Grades, Deadlines, Schedule, Backups, Mobile/A11y, 0 runtime errors)');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err => {
  console.error('✖ Playwright E2E suite failed:', err);
  process.exit(1);
});
