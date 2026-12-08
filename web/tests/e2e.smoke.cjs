/* Real headless browser E2E smoke test using Playwright (Chromium). */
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

    await page.goto(baseUrl + '/', { waitUntil: 'networkidle' });

    // 1. Verify "Modo Demo" badge renders without auth lock screen
    const pillText = await page.locator('#user-pill').textContent();
    assert.ok(pillText && pillText.includes('Modo Demo'), `Expected "Modo Demo" badge, got: ${pillText}`);
    assert.equal(await page.locator('#auth-screen').count(), 0, 'Auth lock screen must not appear in Demo Mode');

    // 2. Verify 1st-year 60 ECTS summary renders
    const bodyText = await page.locator('body').textContent();
    assert.ok(bodyText.includes('60') && bodyText.includes('ECTS'), 'Expected 60 ECTS summary on home screen');

    // 3. Navigate to #asignaturas and #plazos and verify rendering
    await page.goto(baseUrl + '/#asignaturas', { waitUntil: 'networkidle' });
    assert.ok((await page.locator('body').textContent()).includes('Álgebra Lineal'), 'Expected Álgebra Lineal in #asignaturas');

    await page.goto(baseUrl + '/#plazos', { waitUntil: 'networkidle' });
    assert.ok((await page.locator('body').textContent()).includes('Plazos y exámenes'), 'Expected Plazos y exámenes view');

    // 4. Zero uncaught JS runtime errors
    assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join('; ')}`);

    console.log('✔ Playwright E2E smoke test passed (Modo Demo, 60 ECTS, navigation, 0 runtime errors)');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err => {
  console.error('✖ Playwright E2E smoke test failed:', err);
  process.exit(1);
});
