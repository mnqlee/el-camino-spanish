// Tests the exact files that go to GitHub Pages, against a simulated Firebase.
// Two separate browser contexts = two separate phones in the house.
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const { SOLVER } = require('./shared.js');
const REPO = path.join(__dirname, '..', 'repo');
const SITE = 'https://mnqlee.github.io/el-camino-spanish/';
const FB = 'https://camino-test-default-rtdb.firebaseio.com';
const SHOTS = path.join(__dirname, 'shots-repo');
fs.mkdirSync(SHOTS, { recursive: true });

let pass = 0, fail = 0; const out = [];
const check = (n, c, x) => { if (c) { pass++; out.push('PASS ' + n); } else { fail++; out.push('FAIL ' + n + (x !== undefined ? ' :: ' + JSON.stringify(x).slice(0, 300) : '')); } };

// ---- in-memory Firebase Realtime Database (REST subset the app uses) ----
const db = {};
let firebaseUp = true;
const writes = [];
function fbHandler(route) {
  if (!firebaseUp) return route.abort('internetdisconnected');
  const req = route.request();
  const u = new URL(req.url());
  const m = u.pathname.match(/^\/camino(?:\/([^/]+))?\.json$/);
  if (!m) return route.fulfill({ status: 404, body: 'null' });
  const key = m[1];
  if (!key) { // shallow list
    const obj = {}; Object.keys(db).forEach((k) => (obj[k] = true));
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Object.keys(obj).length ? obj : null) });
  }
  if (req.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(key in db ? db[key] : null) });
  if (req.method() === 'PUT') { db[key] = JSON.parse(req.postData()); writes.push(key); return route.fulfill({ status: 200, contentType: 'application/json', body: req.postData() }); }
  if (req.method() === 'DELETE') { delete db[key]; return route.fulfill({ status: 200, body: 'null' }); }
  return route.fulfill({ status: 405, body: 'null' });
}

// ---- simulated tutor Worker ----
const tutorSessions = [];
const T = (o) => ({ kind: 'choose', target: '', prompt: '', spanish: '', english: '', answer: '', options: [], hint: '', ...o });
function tutorHandler(route) {
  const req = route.request();
  const CORS = { 'Access-Control-Allow-Origin': 'https://mnqlee.github.io', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  const p = new URL(req.url()).pathname;
  const reply = (obj) => route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(obj) });
  if (p === '/health') return reply({ ok: true, model: 'claude-sonnet-5-5', key: true });
  const body = JSON.parse(req.postData() || '{}');
  tutorSessions.push(body);
  return reply({ coach_note: 'Practice time, ' + body.learner.name + '.', items: [
    T({ prompt: 'Which one means "the bread"?', spanish: 'el pan', answer: 'el pan', options: ['el pan', 'la sopa', 'el agua'] }),
    T({ kind: 'say', spanish: 'Me encanta el teatro.', english: 'I love the theater.' }),
    T({ kind: 'listen', spanish: 'Bailo todos los días.', answer: 'I dance every day.', options: ['I dance every day.', 'I sing every day.', 'I read every day.'] }),
    T({ kind: 'build', spanish: 'Mi vestido es rosa', english: 'My dress is pink', options: ['perro'] }),
  ] });
}

async function phone(browser, name, { configured = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Tokyo' });
  const errors = [];
  await ctx.route(SITE + '**', (route) => {
    const u = new URL(route.request().url());
    let rel = u.pathname.replace('/el-camino-spanish/', '') || 'index.html';
    if (rel === 'firebase-config.js' && configured) return route.fulfill({ contentType: 'application/javascript', body: `window.FIREBASE_CONFIG = { databaseURL: "${FB}" };\nwindow.TUTOR_URL = "https://elcamino-tutor.test.workers.dev";` });
    const f = path.join(REPO, rel);
    if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'not found' });
    const type = rel.endsWith('.js') ? 'application/javascript' : rel.endsWith('.css') ? 'text/css' : 'text/html';
    return route.fulfill({ contentType: type, body: fs.readFileSync(f) });
  });
  await ctx.route(FB + '/**', fbHandler);
  await ctx.route('https://elcamino-tutor.test.workers.dev/**', tutorHandler);
  await ctx.addInitScript(() => {
    window.__spoken = [];
    try { window.speechSynthesis.speak = (u) => window.__spoken.push(u.text); window.speechSynthesis.cancel = () => {}; } catch (e) {}
    Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true, writable: true });
    Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true, writable: true });
  });
  await ctx.addInitScript(SOLVER);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.clock.setFixedTime(new Date('2026-12-07T18:00:00+09:00'));
  const api = {
    page, ctx, errors, name,
    load: async () => { await page.goto(SITE); await page.waitForSelector('[data-testid="countdown"]', { timeout: 15000 }); await page.waitForTimeout(300); },
    has: async (t) => (await page.getByText(t, { exact: false }).count()) > 0,
    click: async (t) => page.locator('button', { hasText: t }).first().click(),
    profile: async (id) => { await page.click(`[data-profile="${id}"]`); await page.waitForTimeout(200); },
    shot: (n) => page.screenshot({ path: path.join(SHOTS, `${name}-${n}.png`) }),
    mission: async () => {
      await page.click('[data-testid="mission-card"]');
      for (let i = 0; i < 3; i++) { const b = page.locator('button', { hasText: /I said it ✓|¡Lo dijo! ✓/ }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(80); } }
      await page.locator('button', { hasText: 'Collect' }).click();
      await page.waitForTimeout(400);
    },
    status: async () => (await page.locator('[role="status"]').count()) ? await page.locator('[role="status"]').textContent() : '',
  };
  return api;
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const t0 = Date.now();

  // ---------- Phone A: Milani's phone ----------
  const A = await phone(browser, 'A');
  await A.load();
  check('A: deployed page loads from GitHub-style path', await A.has('El Camino'));
  check('A: no "device only" notice when Firebase is set', (await A.status()) === '');
  await A.profile('k11');
  await A.mission();
  check('A: Milani mission done on her phone', (await A.page.locator('[data-testid="mission-card"]').textContent()).includes('✓ Done'));
  check('Firebase received Milani progress', !!db['camino3-k11'] && typeof db['camino3-k11'].v === 'string' && db['camino3-k11'].t > 0, Object.keys(db));
  check('Firebase never received the device-only last profile', !('camino3-lastprofile' in db), Object.keys(db));
  await A.shot('01-milani-done');

  // ---------- Phone B: the family tablet ----------
  const B = await phone(browser, 'B');
  await B.load();
  check('B: opens on Papá (its own last profile), not Milani', (await B.page.locator('[data-profile="papa"]').getAttribute('class')).includes('border-sky-500'));
  const leagueB = await B.page.locator('[data-testid="league"]').textContent();
  check('B: family league already shows Milani XP from phone A', /Milani.*?40 XP/.test(leagueB), leagueB);
  await B.profile('k11');
  check('B: Milani mission shows done on the tablet too', (await B.page.locator('[data-testid="mission-card"]').textContent()).includes('✓ Done'));
  await B.shot('01-tablet-sees-milani');

  // ---------- full lesson on the production (minified) bundle ----------
  await B.profile('k9');
  await B.page.click('[data-testid="continue"]');
  let kinds = {};
  for (let s = 0; s < 600; s++) {
    const r = await B.page.evaluate(() => window.__solveStep());
    kinds[r] = (kinds[r] || 0) + 1;
    if (r === 'done' || r === 'unknown' || r === 'nocard') break;
    await B.page.waitForTimeout(r.startsWith('match') ? 520 : r === 'ladder-check' ? 1000 : r.endsWith('check') ? 120 : 70);
  }
  check('B: Madison completes Day 1 on the production bundle', kinds.done === 1, kinds);
  await B.click('Back to the path');
  await B.page.waitForTimeout(400);
  check('Firebase has Madison Day 1 complete', JSON.parse(db['camino3-k9'].v).completed.includes(1));

  // ---------- B goes offline (tablet loses Wi-Fi) ----------
  firebaseUp = false;
  await B.load();
  check('B offline: app still opens from the device cache', await B.has('El Camino'));
  check('B offline: shows the offline notice', (await B.status()).startsWith('Offline'), await B.status());
  await B.profile('k9');
  check('B offline: Madison Day 1 still shows complete', (await B.page.locator('[data-day="1"]').textContent()) === '✓');
  await B.profile('k5');
  await B.mission();
  check('B offline: Liam can still do his mission', (await B.page.locator('[data-testid="mission-card"]').textContent()).includes('✓ Done'));
  check('Firebase did not get Liam yet (offline)', !('camino3-k5' in db));
  await B.shot('02-offline');

  // ---------- back online: newer device copy wins and syncs ----------
  firebaseUp = true;
  await B.load();
  await B.page.waitForTimeout(500);
  check('B online again: notice clears', (await B.status()) === '', await B.status());
  check('Firebase now has Liam offline progress', !!db['camino3-k5'] && JSON.parse(db['camino3-k5'].v).missions['2026-12-07'] === true);
  await A.load();
  check('A: reopens on Milani (each device remembers its own person)', (await A.page.locator('[data-profile="k11"]').getAttribute('class')).includes('border-sky-500'));
  await A.profile('k5');
  check('A: sees Liam progress made offline on the tablet', (await A.page.locator('[data-testid="mission-card"]').textContent()).includes('✓ Done'));

  // ---------- a brand-new phone with Firebase NOT configured yet ----------
  const C = await phone(browser, 'C', { configured: false });
  await C.load();
  check('C unconfigured: shows "device only" notice', (await C.status()).includes('Saving on this device only'), await C.status());
  await C.mission();
  await C.load();
  check('C unconfigured: progress survives reload on that device', (await C.page.locator('[data-testid="mission-card"]').textContent()).includes('✓ Done'));
  await C.shot('03-unconfigured');

  // ---------- AI tutor on the production bundle, shared review across devices ----------
  await A.load();
  await A.profile('k11');
  check('A: tutor card connected on the deployed build', (await A.page.locator('[data-testid="tutor-card"]').textContent()).includes('made for Milani'));
  await A.page.click('[data-testid="tutor-session"]');
  await A.page.waitForSelector('[data-testid="coach-note"]');
  let tk = {};
  for (let s2 = 0; s2 < 300; s2++) {
    const r = await A.page.evaluate(() => window.__solveStep());
    tk[r] = (tk[r] || 0) + 1;
    if (r === 'done' || r === 'unknown' || r === 'nocard') break;
    await A.page.waitForTimeout(r.startsWith('match') ? 520 : r === 'ladder-check' ? 1000 : r.endsWith('check') ? 120 : 70);
  }
  check('A: Milani finishes an AI session on the production bundle', tk.done === 1, tk);
  await A.click('Back to the path');
  await A.page.waitForTimeout(500);
  check('Firebase holds the shared review log', !!db['camino3-tutorlog'] && JSON.parse(db['camino3-tutorlog'].v).length === 4);
  await B.load();
  check("B (Mamá's tablet): review button shows 4 new lines", (await B.page.locator('[data-testid="review-btn"]').textContent()).includes('4 nuevas'));
  await B.page.click('[data-testid="review-btn"]');
  const row = B.page.locator('[data-review]').filter({ hasText: 'Mi vestido es rosa' }).first();
  await row.locator('[data-testid="fix"]').click();
  await B.page.fill('[data-testid="fix-input"]', 'Mi vestido es de color rosa.');
  await B.page.click('[data-testid="fix-save"]');
  await B.page.waitForTimeout(400);
  await B.shot('04-mama-fix');
  await A.load();
  await A.profile('k11');
  await A.page.click('[data-testid="tutor-session"]');
  await A.page.waitForSelector('[data-testid="coach-note"]');
  const last = tutorSessions[tutorSessions.length - 1].learner;
  check("Mamá's fix on her tablet reaches the tutor from Milani's phone", last.mama_corrections.some((c) => c.right === 'Mi vestido es de color rosa.'), last.mama_corrections);

  // ---------- performance and errors ----------
  const tl = Date.now(); await A.load(); const perf = Date.now() - tl - 300;
  check('app ready to tap in under 1.5s (excluding network)', perf < 1500, perf);
  const strip = (arr) => arr.filter((e) => !/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::ERR/.test(e));
  check('no app errors on phone A', strip(A.errors).length === 0, A.errors);
  check('no app errors on tablet B (network errors while offline are expected)', strip(B.errors).length === 0, B.errors);
  check('no app errors on phone C', strip(C.errors).length === 0, C.errors);

  await browser.close();
  console.log(out.join('\n'));
  console.log(`\n${pass} passed, ${fail} failed  (${Math.round((Date.now() - t0) / 1000)}s)`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log(out.join('\n')); console.error('CRASH', e); process.exit(2); });
