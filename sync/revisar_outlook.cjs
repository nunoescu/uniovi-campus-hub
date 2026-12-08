/* Read-only Outlook Web inspection using the shared Firefox profile. */
const fs = require('node:fs');
const path = require('node:path');

const statePath = path.join(require('os').homedir(), '.local/share/uniovi_moodle/storage_state.json');
const outPath = path.join(__dirname, 'ultimo_outlook.json');

function atomic(file, data) {
  fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
}

function resolveFirefoxExecutable(firefox) {
  const def = firefox.executablePath();
  if (fs.existsSync(def)) return def;
  const cacheRoot = path.join(require('os').homedir(), 'Library/Caches/ms-playwright');
  if (fs.existsSync(cacheRoot)) {
    const dirs = fs.readdirSync(cacheRoot).filter(d => d.startsWith('firefox-')).sort().reverse();
    for (const d of dirs) {
      const candidate = path.join(cacheRoot, d, 'firefox/Nightly.app/Contents/MacOS/firefox');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

function loadCredentials() {
  if (process.env.UNIOVI_EMAIL && process.env.UNIOVI_PASSWORD) {
    return { user: process.env.UNIOVI_EMAIL, pass: process.env.UNIOVI_PASSWORD };
  }
  if (process.platform === 'darwin') {
    try {
      const { execFileSync } = require('node:child_process');
      const user = process.env.UNIOVI_EMAIL || 'estudiante@uniovi.es';
      const pass = execFileSync('security', ['find-generic-password', '-s', 'uniovi-campus-hub', '-a', user, '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (pass) return { user, pass };
    } catch (_) {}
  }
  const credPath = path.join(require('os').homedir(), '.uniovi_credentials');
  if (fs.existsSync(credPath)) {
    try {
      const c = JSON.parse(fs.readFileSync(credPath, 'utf8'));
      if (c && c.pass) return c;
    } catch (_) {}
  }
  return null;
}

async function ensureSession(page) {
  const creds = loadCredentials();
  if (!creds || !creds.pass) return false;
  if (page.url().includes('login.microsoftonline.com') || page.url().includes('login.microsoft.com')) {
    const tile = page.locator('[role="button"]:has-text("uniovi.es"), #tilesHolder [role="button"]').first();
    await tile.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    if (await tile.count() > 0 && await tile.isVisible().catch(() => false)) {
      await tile.click();
      await page.waitForTimeout(2000);
    }
    const usePass = page.locator(':text("Usar mi contraseña"), :text("Use my password")').first();
    if (await usePass.count() > 0 && await usePass.isVisible().catch(() => false)) {
      await usePass.click();
      await page.waitForTimeout(1500);
    }
    const userField = page.locator('input[type="email"], input[name="loginfmt"]');
    if (await userField.count() > 0 && await userField.isVisible().catch(() => false)) {
      const val = await userField.inputValue();
      if (!val) {
        await userField.fill(creds.user || process.env.UNIOVI_EMAIL || 'estudiante@uniovi.es');
        await page.click('#idSIButton9, input[type="submit"]');
        await page.waitForTimeout(2000);
      }
    }
    const passField = page.locator('input[type="password"], input[name="passwd"]');
    await passField.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    if (await passField.count() > 0 && await passField.isVisible().catch(() => false)) {
      await passField.fill(creds.pass);
      await page.click('#idSIButton9, input[type="submit"]');
      await page.waitForTimeout(2500);
    }
    const kmsiBtn = page.locator('#idSIButton9, input[value="Sí"], input[value="Yes"]');
    if (await kmsiBtn.count() > 0 && await kmsiBtn.isVisible().catch(() => false)) {
      const val = await kmsiBtn.getAttribute('value').catch(() => '');
      if (val === 'Sí' || val === 'Yes') {
        await kmsiBtn.click();
        await page.waitForTimeout(2000);
      }
    }
  }
  return page.url().includes('outlook.');
}

function classifyEmail(item) {
  const full = `${item.sender} ${item.subject} ${item.preview}`;
  const norm = full.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  let subjectCode = '';
  let excludedCourse = false;
  if (/apoyo en quimica|4043/.test(norm)) {
    excludedCourse = true;
  } else if (/\bal\s*-|algebra lineal|gfisic01-1-001/.test(norm)) {
    subjectCode = '01';
  } else if (/fundamentos de electromagnetismo|gfisic01-1-006|martin carbajo/.test(norm)) {
    subjectCode = '02';
  } else if (/fundamentos de mecanica|gfisic01-1-004|maria velez|amador garcia/.test(norm)) {
    subjectCode = '03';
  } else if (/ecuaciones diferenciales aplicadas a la fisica i\b|\bedafi\b|gfisic01-2-004|fernandez garcia,?\s*carlos|carlos fernandez garcia/.test(norm)) {
    subjectCode = '04';
  } else if (/metodos matematicos i\b|gfisic01-2-001/.test(norm)) {
    subjectCode = '05';
  } else if (/relatividad y leyes fisicas|teoria de la relatividad/.test(norm)) {
    subjectCode = '07';
  } else if (/fundamentos de fisica moderna/.test(norm)) {
    subjectCode = '08';
  } else if (/ecuaciones diferenciales aplicadas a la fisica ii\b|\bedafii\b/.test(norm)) {
    subjectCode = '09';
  } else if (/fisica cuantica/.test(norm)) {
    subjectCode = '10';
  } else if (/mecanica y ondas|gfisic01-2-002/.test(norm)) {
    subjectCode = '11';
  } else if (/\belectromagnetismo\b|gfisic01-2-010|sanchez rodriguez,?\s*maria luisa/.test(norm)) {
    subjectCode = '12';
  } else if (/termodinamica|gfisic01-2-006|gfisic01-2-009/.test(norm)) {
    subjectCode = '13';
  }

  let category = 'facultad';
  if (/duo estudiantes|diario de la universidad de oviedo|oficina de comunicacion|welcome to supabase|confirm your email.*supabase|request for access to chatgpt/.test(norm)) {
    category = 'duo';
  } else if (subjectCode || excludedCourse || /uniovi virtual|campus virtual|foros|novedades|tarea|entrega|examen|practica|laboratorio|tutoria grupal|\btg1\b/.test(norm)) {
    category = 'docencia';
  } else if (/secretaria|sede|dehu|notifica@correo\.gob\.es|notificacion electronica|tramitador|reconocimiento de creditos|matricula|carta de pago|traslado|centro de atencion al usuario|\bcau\b/.test(norm)) {
    category = 'secretaria';
  }

  // Clean Moodle course prefix in subject if present
  let cleanSubject = item.subject
    .replace(/^T_S,A_\([^)]+\)\s*/i, '')
    .replace(/\s*\((?:PCEO\s+)?Grado en [^)]+\)\s*:\s*/i, ': ')
    .trim();

  // Clean preview repetition and Outlook safety banners
  let cleanPreview = item.preview
    .replace(/^Non adoitas recibir correos electrónicos de .*?Descubre por que é importante\s*/i, '')
    .replace(/^No sueles recibir correos electrónicos de .*?Descubre por qué es importante\s*/i, '')
    .replace(/^T_S,A_\([^)]+\)\s*»\s*Foros\s*»\s*(?:Novedades|News forum|Avisos)\s*»\s*/i, '')
    .replace(/Non hai conversas seleccionadas$/i, '')
    .trim();

  return {
    ...item,
    subject: cleanSubject || item.subject,
    preview: cleanPreview || item.preview,
    category,
    subjectCode,
    excludedCourse
  };
}

function parseRawItem(raw) {
  const lines = (raw.lines || []).filter(l => !/^[\uE000-\uF8FF]+$/.test(l));
  let idx = 0;
  let initials = '✉️';
  if (lines[0] && lines[0].length <= 3 && /^[A-ZÁÉÍÓÚÑ0-9]{1,3}$/i.test(lines[0])) {
    initials = lines[0].toUpperCase();
    idx = 1;
  }
  const sender = lines[idx] || 'Universidad de Oviedo';
  const subject = lines[idx + 1] || '(Sin asunto)';
  const dateLabel = lines[idx + 2] || '';
  const preview = lines.slice(idx + 3).join(' ').trim();
  const aria = raw.ariaLabel || '';
  const unread = /^(Non lido|No leído|Unread)\b/i.test(aria);
  const hasAttachment = /\b(Ten anexos|Tiene datos adjuntos|Has attachments)\b/i.test(aria) || (raw.lines || []).some(l => /^[\uE000-\uF8FF]+$/.test(l));

  return classifyEmail({
    id: raw.convid,
    initials,
    sender,
    subject,
    dateLabel,
    preview,
    unread,
    hasAttachment
  });
}

function resolveChromiumExecutable(browserType) {
  try {
    const def = browserType.executablePath();
    if (def && fs.existsSync(def)) return undefined;
  } catch (_) {}
  const cacheRoot = path.join(require('os').homedir(), 'Library/Caches/ms-playwright');
  if (fs.existsSync(cacheRoot)) {
    const shellDirs = fs.readdirSync(cacheRoot).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse();
    for (const d of shellDirs) {
      const c1 = path.join(cacheRoot, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell');
      if (fs.existsSync(c1)) return c1;
    }
    const chrDirs = fs.readdirSync(cacheRoot).filter(d => d.startsWith('chromium-')).sort().reverse();
    for (const d of chrDirs) {
      const c1 = path.join(cacheRoot, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
      if (fs.existsSync(c1)) return c1;
    }
  }
  return undefined;
}

async function main() {
  const pw = require(process.argv[2]);
  const browserType = pw.chromium || pw.firefox;
  const profilePath = path.join(require('os').homedir(), '.local/share/uniovi_moodle/browser_profile');
  const execPath = resolveChromiumExecutable(browserType);
  const launchOpts = { headless: true };
  if (execPath) launchOpts.executablePath = execPath;
  const context = await browserType.launchPersistentContext(profilePath, launchOpts);
  if (fs.existsSync(statePath)) {
    try {
      const saved = JSON.parse(fs.readFileSync(statePath, 'utf8'));
      if (saved?.cookies?.length) await context.addCookies(saved.cookies);
    } catch (_) {}
  }

  const collected = new Map();
  try {
    const page = await context.newPage();
    await page.goto('https://outlook.office.com/mail/', { waitUntil: 'domcontentloaded', timeout: 35000 }).catch(() => {});
    if (page.url().includes('login.microsoftonline.com') || page.url().includes('login.microsoft.com')) {
      await ensureSession(page);
    }
    await page.waitForSelector('[data-convid]', { timeout: 20000 });
    await page.waitForTimeout(2000);

    for (let step = 0; step < 6; step++) {
      const batch = await page.locator('[data-convid]').evaluateAll(els => els.map(el => ({
        convid: el.getAttribute('data-convid') || '',
        ariaLabel: el.getAttribute('aria-label') || '',
        lines: el.innerText.split('\n').map(s => s.trim()).filter(Boolean)
      })));
      for (const item of batch) {
        if (item.convid && !collected.has(item.convid)) {
          collected.set(item.convid, parseRawItem(item));
        }
      }
      await page.locator('[data-convid]').last().scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(700);
    }

    try { await context.storageState({ path: statePath }); } catch (_) {}
  } finally {
    await context.close();
  }

  const messages = [...collected.values()];
  const result = {
    checkedAt: new Date().toISOString(),
    account: process.env.UNIOVI_EMAIL || 'estudiante@uniovi.es',
    complete: true,
    totalScanned: messages.length,
    duoExcludedCount: messages.filter(m => m.category === 'duo').length,
    relevantCount: messages.filter(m => m.category !== 'duo').length,
    messages
  };
  atomic(outPath, result);
  console.log(JSON.stringify({ complete: true, total: messages.length, relevant: result.relevantCount }));
}

main().catch(e => {
  const errResult = {
    checkedAt: new Date().toISOString(),
    account: process.env.UNIOVI_EMAIL || 'estudiante@uniovi.es',
    complete: false,
    error: /Singleton|in use|ProcessSingleton|already running/.test(e.message)
      ? 'El perfil de Firefox está ocupado. Espera unos segundos y vuelve a intentarlo.'
      : e.message.split('\n')[0],
    messages: []
  };
  try {
    if (fs.existsSync(outPath)) {
      const prev = JSON.parse(fs.readFileSync(outPath, 'utf8'));
      errResult.messages = prev.messages || [];
    }
  } catch (_) {}
  atomic(outPath, errResult);
  console.log(JSON.stringify({ complete: false, error: errResult.error }));
  process.exitCode = 1;
});
