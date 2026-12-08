// End-to-end tests for El Camino v10 in headless Chrome, phone-sized, Japan time.
const { chromium } = require('/home/claude/.npm-global/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const DIR = __dirname;
const SHOTS = path.join(DIR, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/app.css"><style>html,body{background:#0f172a;margin:0}</style></head>
<body><div id="root"></div><script src="/app.js"></script></body></html>`;

const INIT = `
  window.__spoken = [];
  try { window.speechSynthesis.speak = (u) => { window.__spoken.push(u.text); }; window.speechSynthesis.cancel = () => {}; } catch (e) {}
  const pre = (s) => (s ? 'S:' : 'P:');
  window.storage = {
    async get(k, s) { const v = localStorage.getItem(pre(s) + k); return v === null ? null : { key: k, value: v, shared: !!s }; },
    async set(k, v, s) { localStorage.setItem(pre(s) + k, v); return { key: k, value: v, shared: !!s }; },
    async delete(k, s) { localStorage.removeItem(pre(s) + k); return { key: k, deleted: true, shared: !!s }; },
    async list(p, s) { return { keys: Object.keys(localStorage).filter((x) => x.startsWith(pre(s) + (p || ''))).map((x) => x.slice(2)), prefix: p, shared: !!s }; },
  };
  if (localStorage.getItem('__tutor') === 'on') window.TUTOR_URL = 'https://tutor.test';
  const mic = localStorage.getItem('__mic') || 'none';
  if (mic === 'none') {
    Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true, writable: true });
    Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true, writable: true });
  } else {
    class FakeSR {
      start() { setTimeout(() => { const tr = window.__nextTranscript || ''; this.onresult && this.onresult({ results: [[{ transcript: tr }]] }); this.onend && this.onend(); }, 60); }
      stop() {}
    }
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  }
`;

// In-page lesson solver: learns answers from the app's own feedback, like a kid would.
const { SOLVER } = require('./shared.js');

let pass = 0, fail = 0;
const results = [];
function check(name, cond, extra) {
  if (cond) { pass++; results.push('PASS ' + name); }
  else { fail++; results.push('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra).slice(0, 300) : '')); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Tokyo', locale: 'en-US' });
  const errors = [];
  await ctx.route('http://camino.test/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/app.js') return route.fulfill({ body: fs.readFileSync(path.join(DIR, 'app.js')), contentType: 'application/javascript' });
    if (u.pathname === '/app.css') return route.fulfill({ body: fs.readFileSync(path.join(DIR, 'app.css')), contentType: 'text/css' });
    return route.fulfill({ body: html, contentType: 'text/html' });
  });
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  // ---- simulated tutor Worker ----
  const tutor = { mode: 'ok', sessions: [], chats: [] };
  const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
  const I = (o) => ({ kind: 'choose', target: '', prompt: '', spanish: '', english: '', answer: '', options: [], hint: '', ...o });
  await ctx.route('https://tutor.test/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const p = new URL(req.url()).pathname;
    const reply = (status, obj) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(obj) });
    if (tutor.mode === 'broken') return reply(502, { error: 'upstream: overloaded' });
    if (p === '/health') return reply(200, { ok: true, model: 'claude-sonnet-5-5', key: true });
    const body = JSON.parse(req.postData() || '{}');
    if (p === '/session') {
      tutor.sessions.push(body);
      const L = body.learner;
      const items = L.level === 'k5' ? [
        I({ kind: 'listen', spanish: 'el robot', answer: '🤖', options: ['🤖', '🦖', '🚗'], target: 'el robot' }),
        I({ kind: 'listen', spanish: 'el dinosaurio verde', answer: '🦖', options: ['🦖', '🐶', '🍎'] }),
        I({ kind: 'say', spanish: '¡Hola, robot!', english: 'Hi, robot!', hint: 'Say it like a robot.' }),
        I({ kind: 'listen', spanish: 'rojo', answer: 'red', options: ['red', 'blue', 'green'] }),
        I({ kind: 'say', spanish: 'Me gusta el dinosaurio.', english: 'I like the dinosaur.' }),
      ] : [
        I({ prompt: 'Which one means "the apple"?', spanish: 'la manzana', answer: 'la manzana', options: ['la manzana', 'el pan', 'la leche'], target: (L.weak_items[0] || {}).item || '' }),
        I({ kind: 'listen', spanish: 'Me gusta bailar ballet.', answer: 'I like to dance ballet.', options: ['I like to dance ballet.', 'I like to watch ballet.', 'I have ballet today.'] }),
        I({ kind: 'fill', prompt: 'Mi hermana ___ en el teatro.', spanish: 'Mi hermana canta en el teatro.', answer: 'canta', options: ['canta', 'cantas', 'canto'] }),
        I({ kind: 'build', spanish: 'El ensayo es mañana', english: 'The rehearsal is tomorrow', options: ['gato', 'azul'] }),
        I({ kind: 'say', spanish: 'Quiero ser la protagonista.', english: 'I want to be the lead.', hint: 'pro-ta-go-NIS-ta' }),
        I({ prompt: 'BROKEN: answer missing', spanish: 'x', answer: 'nope', options: ['a', 'b', 'c'] }),
        I({ prompt: '¿Qué te gusta?', spanish: 'Me gusta la música.', answer: 'Me gusta la música.', options: ['Me gusta la música.', 'Me gustan la música.', 'Yo gusto la música.'] }),
      ];
      return reply(200, { coach_note: `Today, ${L.name}, we practice words you missed, with a little ${L.interests[0] || 'fun'}.`, items, usage: { input_tokens: 1000, output_tokens: 800 } });
    }
    if (p === '/chat') {
      tutor.chats.push(body);
      const kidTurns = body.history.filter((h) => h.who === 'kid').length + (body.said ? 1 : 0);
      const said = (body.said || '').toLowerCase();
      const fb = !body.said ? { status: 'great', corrected_es: '', tip_en: '' }
        : said.includes('gusto') ? { status: 'fix', corrected_es: 'Me gusta el ballet.', tip_en: 'Use "me gusta" for things you like.' }
        : { status: 'great', corrected_es: '', tip_en: '' };
      const done = kidTurns >= 3;
      const lines = ['¡Hola! Soy Sofía. ¿Te gusta el ballet?', '¡Qué bien! ¿Cómo te llamas?', 'Mucho gusto. ¿Cuál es tu música favorita?', '¡Me encanta! Nos vemos en clase. ¡Adiós!'];
      return reply(200, { reply_es: lines[Math.min(kidTurns, 3)], reply_en: 'English for turn ' + kidTurns, feedback: fb, suggestions: body.learner.level === 'k5' ? ['Sí', 'Rojo', '¡Hola!'] : ['Me llamo Madison.', 'Sí, me gusta mucho.', 'Me gusta la música pop.'], new_words: kidTurns === 1 ? [{ es: 'la clase', en: 'the class' }] : [], done });
    }
    return reply(404, { error: 'not-found' });
  });
  const TRIP = require('./hidden.cjs').HIDDEN;
  const tripSeen = [];
  await ctx.addInitScript(INIT);
  await ctx.addInitScript(SOLVER);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const setTime = async (iso) => { await page.clock.setFixedTime(new Date(iso)); };
  const load = async () => { await page.goto('http://camino.test/'); await page.waitForSelector('[data-testid="countdown"]', { timeout: 10000 }); };
  const shot = async (n) => { const txt = await page.evaluate(() => document.body.innerText); const m = txt.match(TRIP); if (m) tripSeen.push(n + ': ' + m[0]); return page.screenshot({ path: path.join(SHOTS, n + '.png') }); };
  const has = async (txt) => (await page.getByText(txt, { exact: false }).count()) > 0;
  const clickBtn = async (txt) => { await page.locator('button', { hasText: txt }).first().click(); };
  const sleep = (ms) => page.waitForTimeout(ms);
  const profile = async (id) => { await page.click(`[data-profile="${id}"]`); await sleep(150); };

  // ---------- 1. fresh install, Papá, Monday 7 Dec 10:00 JST ----------
  await setTime('2026-12-07T10:00:00+09:00');
  await load();
  check('goal counter shows', await has('Meta: 147 días'));
  check('placement CTA shown before first quiz', await page.locator('[data-testid="placement-cta"]').count() === 1);
  const missionQuotes = await page.locator('[data-testid="mission-card"] .font-extrabold', { hasText: '“' }).count();
  check('mission card shows 3 phrases for Papá', missionQuotes === 3, missionQuotes);
  check('family league shows 4 people', await page.locator('[data-testid="league"] .text-lg').count() === 4);
  check('real names on profiles', (await page.locator('[data-profile]').allTextContents()).join('|').includes('Milani') && await has('Madison') && await has('Liam'));
  await shot('01-home-papa-fresh');
  const quotes = async () => (await page.locator('[data-testid="mission-card"] .font-extrabold', { hasText: '“' }).allTextContents()).join('|');
  const papaDec7 = await quotes();

  // ---------- 2. Papá placement: honest beginner, all "No sé" ----------
  await page.click('[data-testid="placement-cta"]');
  check('placement intro explains No sé', await has("Don't guess"));
  await shot('02-placement-intro');
  await clickBtn('Start →');
  let asked = 0, sawListenAudio = false;
  for (let i = 0; i < 40; i++) {
    if (await has('See my plan')) break;
    if (i === 2) await shot('03-placement-listening');
    if (await page.locator('button', { hasText: 'No sé' }).count()) { await clickBtn('No sé'); asked++; }
    else if (await page.locator('button', { hasText: "Couldn't" }).count()) { if (asked === 5) await shot('04-placement-speaking'); await clickBtn("Couldn't"); asked++; }
    await sleep(60);
  }
  sawListenAudio = (await page.evaluate(() => window.__spoken)).includes('buenas noches');
  check('beginner placement stops after 6 warm-up questions', asked === 6, asked);
  check('listening items play audio automatically', sawListenAudio);
  check('beginner result: clean slate, day 1', await has('Clean slate') && await has('Day 1 ·'));
  await shot('05-placement-result-beginner');
  await clickBtn('See my plan');
  check('Papá plan: 5 lessons a week', (await page.locator('[data-testid="perweek"]').textContent()).startsWith('5 lessons a week'));
  check('plan shows 5 trip checkpoints', await page.locator('[data-status]').count() === 5);
  await shot('06-plan-papa');
  await page.click('[data-goal="250"]');
  await sleep(100);
  check('daily goal change sticks', (await page.locator('[data-goal="250"]').getAttribute('class')).includes('border-amber-500'));
  await clickBtn('✕ Close');
  check('CTA gone after placement', await page.locator('[data-testid="placement-cta"]').count() === 0);
  check('placement started the streak', (await page.locator('[data-testid="streak"]').textContent()).includes('🔥 1'));
  check('goal ring shows 50/250', (await page.locator('[data-testid="goal"]').textContent()).includes('50/250'));

  // ---------- 3. Milani placement: knows bands 1-2, not 3 ----------
  await profile('k11');
  await page.click('[data-testid="placement-cta"]');
  await clickBtn('Start →');
  let milAsked = 0;
  for (let i = 0; i < 60; i++) {
    if (await has('See my plan')) break;
    const hdr = await page.locator('.uppercase.tracking-widest.text-slate-400', { hasText: 'question' }).first().textContent().catch(() => '');
    const good = hdr.startsWith('Warm-up') || hdr.startsWith('Level 1') || hdr.startsWith('Level 2');
    if (await page.locator('button[data-correct]').count()) {
      if (good) await page.click('button[data-correct="1"]'); else await clickBtn('No sé');
      milAsked++;
    } else if (await page.locator('button', { hasText: '✅ Clear' }).count()) { await clickBtn(good ? '✅ Clear' : "Couldn't"); milAsked++; }
    if (milAsked === 8) await shot('07-placement-milani-midway');
    await sleep(60);
  }
  check('Milani placed at day 31', await has('Day 31 ·') && await has('tested out of 30 days'));
  check('Milani skill snapshot has 5 skills', await page.locator('[data-skill]').count() === 5);
  await shot('08-placement-result-milani');
  await clickBtn('Back to the path');
  check('next lesson card: Day 31', (await page.locator('[data-testid="continue"]').textContent()).includes('Day 31'));
  await page.locator('[data-testid="continue"]').scrollIntoViewIfNeeded();
  check('Month 2 opens automatically for Day 31', await page.locator('[data-day="31"]').count() === 1 && (await page.locator('[data-day="31"]').getAttribute('class')).includes('bg-amber-400'));
  await page.locator('button', { hasText: 'Month 1 · Fundamentos' }).click();
  check('days 1 and 30 shown as tested out (⏩)', (await page.locator('[data-day="1"]').textContent()) === '⏩' && (await page.locator('[data-day="30"]').textContent()) === '⏩');
  await shot('09-home-milani-placed');

  // ---------- 4. Liam: picture placement, then mission without a mic ----------
  await profile('k5');
  await page.click('[data-testid="placement-cta"]');
  check('Liam intro speaks to the grown-up', await has('Grown-up: sit with Liam'));
  await clickBtn('¡Vamos!');
  let liamAsked = 0;
  for (let i = 0; i < 30; i++) {
    if (await has('See my plan')) break;
    if (liamAsked === 0) { await sleep(100); await shot('10-placement-liam-picture'); }
    if (await page.locator('button[data-correct="1"]').count()) { await page.click('button[data-correct="1"]'); liamAsked++; }
    else if (await page.locator('button', { hasText: '✅ Clear' }).count()) { check('Liam speaking card asks the grown-up', await has('Grown-up: how did he do?')); await clickBtn('✅ Clear'); liamAsked++; }
    await sleep(60);
  }
  check('Liam all correct: 12 questions, day 6', liamAsked === 12 && await has('Day 6 ·'), liamAsked);
  await clickBtn('See my plan');
  check('Liam plan: 2 lessons a week toward 45', (await page.locator('[data-testid="perweek"]').textContent()).startsWith('2 lessons a week') && await has('(his goal)'));
  await clickBtn('✕ Close');
  const liamPhrases = await page.locator('[data-testid="mission-card"] .font-extrabold', { hasText: '“' }).count();
  check('Liam mission has 2 phrases', liamPhrases === 2, liamPhrases);
  await page.click('[data-testid="mission-card"]');
  check('no-mic fallback note shown', await has("Voice check isn't available"));
  await shot('11-mission-liam');
  await clickBtn('¡Lo dijo!'); await sleep(80); await clickBtn('¡Lo dijo!'); await sleep(80);
  check('mission complete screen', await has('¡Misión cumplida!') && await has('You said 2 of 2'));
  await shot('12-mission-done');
  await clickBtn('Collect +30 XP');
  check('mission card marked done', (await page.locator('[data-testid="mission-card"]').textContent()).includes('✓ Done'));
  check('Liam XP today 80 = placement 50 + mission 30', (await page.locator('[data-testid="goal"]').textContent()).includes('80/50'));
  await load();
  check('reload: Liam still active (last profile saved)', (await page.locator('[data-profile="k5"]').getAttribute('class')).includes('border-sky-500'));
  check('reload: mission still done', (await page.locator('[data-testid="mission-card"]').textContent()).includes('✓ Done'));
  check('reload: placement persisted (no CTA)', await page.locator('[data-testid="placement-cta"]').count() === 0);

  // ---------- 5. Madison: mission graded by the (fake) microphone ----------
  await page.evaluate(() => localStorage.setItem('__mic', 'fake'));
  await load();
  await profile('k9');
  await page.click('[data-testid="mission-card"]');
  for (let i = 0; i < 3; i++) {
    const phrase = (await page.locator('p.text-3xl').textContent()).trim();
    if (i === 1) {
      await page.evaluate(() => (window.__nextTranscript = 'hola'));
      await clickBtn('Dilo, te escucho'); await sleep(200);
      check('mic: wrong attempt shows low score and retry', await has('Otra vez · intento 2'));
      await shot('13-mission-mic-retry');
    }
    await page.evaluate((p) => (window.__nextTranscript = p), phrase);
    await clickBtn(i === 1 ? 'Otra vez' : 'Dilo, te escucho'); await sleep(200);
    if (i === 0) { check('mic: perfect attempt scores 100%', await has('100%')); await shot('14-mission-mic-pass'); }
    await clickBtn('Continuar'); await sleep(100);
  }
  check('Madison mission passed by voice', await has('You said 3 of 3'));
  await clickBtn('Collect');
  check('Madison has 40 XP today', (await page.locator('[data-testid="goal"]').textContent()).includes('40/100'));

  // ---------- 6. full lesson, Madison Day 1, solved through the real UI ----------
  await page.evaluate(() => localStorage.setItem('__mic', 'none'));
  await load();
  await profile('k9');
  await page.click('[data-testid="continue"]');
  const startBg = await page.locator('button', { hasText: 'Start the lesson' }).evaluate((b) => getComputedStyle(b).backgroundColor);
  check('green buttons have a real colour (v9 bug fixed)', startBg !== 'rgba(0, 0, 0, 0)' && startBg !== 'transparent', startBg);
  await shot('15-lesson-rule');
  async function solveLesson(tag, shotsAt = []) {
    const kinds = {};
    let steps = 0;
    for (; steps < 600; steps++) {
      const r = await page.evaluate(() => window.__solveStep());
      kinds[r] = (kinds[r] || 0) + 1;
      if (shotsAt.includes(steps)) await shot(`${tag}-step${steps}`);
      if (r === 'ladder-type' && !globalThis.__inputChecked) {
        globalThis.__inputChecked = true;
        const col = await page.evaluate(() => getComputedStyle(document.querySelector('input')).color);
        check('typed text is visible in the ladder box (light text on dark)', !/rgb\(0, 0, 0\)/.test(col), col);
        await shot(`${tag}-ladder-typing`);
      }
      if (r === 'done') break;
      if (r === 'unknown' || r === 'nocard') { await shot(`${tag}-stuck`); break; }
      await sleep(r.startsWith('match') ? 520 : r === 'ladder-check' ? 1000 : r === 'mc-check' || r === 'build-check' || r === 'type-check' ? 120 : 70);
    }
    return { steps, kinds };
  }
  const mad = await solveLesson('16-madison', [6, 40]);
  check('Madison finished Day 1 through the UI', mad.kinds.done === 1, mad);
  await shot('17-lesson-done');
  await clickBtn('Back to the path');
  check('Day 1 marked complete', (await page.locator('[data-day="1"]').textContent()) === '✓');
  check('Day 2 unlocked as next', (await page.locator('[data-testid="continue"]').textContent()).includes('Day 2'));

  // ---------- 7. Papá Days 1-5: learn, build, patterns, gauntlet, checkpoint ----------
  await profile('papa');
  const seen = {};
  for (let d = 1; d <= 5; d++) {
    await page.click('[data-testid="continue"]');
    const res = await solveLesson('18-papa-d' + d, d === 3 ? [10] : []);
    Object.entries(res.kinds).forEach(([k, v]) => (seen[k] = (seen[k] || 0) + v));
    check(`Papá finished Day ${d}`, res.kinds.done === 1, res);
    await clickBtn('Back to the path');
    await sleep(150);
  }
  check('Papá lessons covered typing', (seen['type'] || 0) > 0, seen);
  check('Papá lessons covered typed ladders', (seen['ladder-type'] || 0) > 0, seen);
  check('Papá lessons covered speaking and matching', (seen['speak'] || 0) > 0 && (seen['match-try'] || 0) > 0, seen);
  check('Week 1 complete, Day 6 is next', (await page.locator('[data-testid="continue"]').textContent()).includes('Day 6'));
  check('Papá XP rose past placement', parseInt((await page.locator('[data-testid="goal"]').textContent()).match(/(\d+)\//)[1]) > 300);

  // ---------- 7b. Liam's first real lesson (Day 6), kid mode ----------
  await profile('k5');
  await page.click('[data-testid="continue"]');
  const liamL = await solveLesson('18b-liam', [3]);
  check('Liam finished Day 6 in kid mode', liamL.kinds.done === 1 && !liamL.kinds['type'] && !liamL.kinds['ladder-type'], liamL);
  await clickBtn('Back to the path');

  // ---------- 8. practice uses tested-out and completed days ----------
  await profile('k11');
  await page.locator('button', { hasText: 'Práctica' }).first().click();
  check('Milani practice opens from tested-out days', await page.locator('div.bg-slate-800.rounded-3xl.border-2.border-slate-700.p-6.mb-4').count() === 1);
  await page.locator('button', { hasText: '✕' }).first().click();

  // ---------- 9. streaks across real days ----------
  await profile('papa');
  await setTime('2026-12-08T07:30:00+09:00');
  await load();
  check('next morning 7:30: streak at risk banner', await has('streak ends tonight'));
  check('streak card says Practice today!', (await page.locator('[data-testid="streak"]').textContent()).includes('Practice today!'));
  await shot('19-home-streak-risk');
  const papaDec8 = await quotes();
  async function doMission() { await page.click('[data-testid="mission-card"]'); for (let i = 0; i < 3; i++) { if (await page.locator('button', { hasText: 'I said it ✓' }).count()) { await clickBtn('I said it ✓'); await sleep(60); } } await clickBtn('Collect'); await sleep(150); }
  await doMission();
  check('day 2 streak is 2 (same calendar day at 7:30 counts)', (await page.locator('[data-testid="streak"]').textContent()).includes('🔥 2'));
  check('mission phrases changed from yesterday', papaDec8 !== papaDec7 && papaDec8.length > 0, [papaDec7, papaDec8]);
  await setTime('2026-12-09T21:00:00+09:00');
  await load();
  await doMission();
  check('day 3 milestone celebration pops', await has('¡3 días seguidos!'));
  await shot('20-streak-celebration');
  await clickBtn('¡Vamos!');
  check('celebration dismissed and stays dismissed', !(await has('¡3 días seguidos!')));
  await load();
  check('celebration does not return after reload', !(await has('¡3 días seguidos!')));
  await setTime('2026-12-11T09:00:00+09:00');
  await load();
  check('missed a day without a freeze: streak shows 0', (await page.locator('[data-testid="streak"]').textContent()).includes('🔥 0'));
  await setTime('2026-12-14T09:00:00+09:00');
  await load();
  const league = await page.locator('[data-testid="league"]').textContent();
  check('new week (Monday): league resets to 0 XP', !/[1-9]\d* XP/.test(league), league);

  // ---------- 10. other screens still open cleanly ----------
  await setTime('2026-12-14T10:00:00+09:00');
  await load();
  await clickBtn('Protocolo Familiar'); check('Family Protocol opens', await has('Protocolo Familiar') && await has('Mamá firma')); await clickBtn('✕ Cerrar');
  await clickBtn('Robo-Amigos'); await sleep(200); check('Robo-Amigos opens', await page.locator('button', { hasText: /Salir|Exit|✕/ }).count() > 0); await shot('21-robo'); await page.locator('button', { hasText: /✕|Salir|Exit/ }).first().click();
  await clickBtn('Vuelta al Mundo'); await sleep(200); check('World Tour opens', await has('Pasaporte') || await has('PASAPORTE')); await shot('22-tour'); await page.locator('button', { hasText: /✕|Salir|Exit/ }).first().click();
  await profile('k11'); await page.click('[data-testid="plan-btn"]'); await shot('23-plan-milani'); check('Milani plan shows her focus', await has('Your focus') || await has('Trip checkpoints')); await clickBtn('✕ Close');
  await profile('papa'); await page.click('[data-testid="plan-btn"]'); await clickBtn('Retake the placement test'); check('retake opens placement intro', await has('Find your starting point')); await clickBtn('✕ Close');


  // ---------- 12. AI tutor, not connected yet ----------
  await setTime('2026-12-14T11:00:00+09:00');
  await load();
  await profile('k11');
  check('tutor card says AI not connected', (await page.locator('[data-testid="tutor-card"]').textContent()).includes('AI not connected'));
  check('review button hidden before any AI content', await page.locator('[data-testid="review-btn"]').count() === 0);
  await page.click('[data-testid="tutor-session"]');
  await sleep(300);
  check('not connected: smart review session opens instead', await page.locator('div.bg-slate-800.rounded-3xl.border-2.border-slate-700.p-6.mb-4').count() === 1);
  await page.locator('button', { hasText: '✕' }).first().click();
  await page.click('[data-testid="conversa-btn"]');
  check('not connected: Conversa explains what is needed', await has('Conversa needs the AI tutor'));
  await shot('25-conversa-not-connected');
  await clickBtn('Back');

  // ---------- 13. AI tutor connected: Milani's personal session ----------
  await page.evaluate(() => localStorage.setItem('__tutor', 'on'));
  await load();
  await profile('k11');
  check('tutor card now personal', (await page.locator('[data-testid="tutor-card"]').textContent()).includes('made for Milani'));
  await shot('26-home-tutor-card');
  const xpBefore = parseInt((await page.locator('[data-testid="goal"]').textContent()).match(/(\d+)\//)[1]);
  await page.click('[data-testid="tutor-session"]');
  await page.waitForSelector('[data-testid="coach-note"]', { timeout: 5000 });
  check('coach note from the tutor shows', (await page.locator('[data-testid="coach-note"]').textContent()).includes('Today, Milani'));
  check('AI items are labelled "Made for you"', await has('Made for you'));
  await shot('27-tutor-session-first');
  const sent = tutor.sessions[tutor.sessions.length - 1];
  check('tutor received Milani profile: level, interests, current topic', sent.learner.level === 'k11' && sent.learner.interests.includes('ballet') && sent.learner.current_topic.length > 0 && sent.count === 8, sent.learner);
  check('tutor request has no hidden words', !TRIP.test(JSON.stringify(sent)));
  const ses = await solveLesson('28-tutor', [3]);
  check('Milani finished her AI session through the UI', ses.kinds.done === 1, ses);
  const milLog = await page.evaluate(() => JSON.parse(localStorage.getItem('S:camino3-tutorlog') || '[]').filter((x) => x.who === 'k11' && x.src === 'session'));
  check('bad AI item was filtered out: 6 of 7 reached Milani', milLog.length === 6 && !milLog.some((x) => x.es === 'x'), milLog.map((x) => x.es));
  await clickBtn('Back to the path');
  await sleep(300);
  const xpAfter = parseInt((await page.locator('[data-testid="goal"]').textContent()).match(/(\d+)\//)[1]);
  check('tutor session earns XP', xpAfter > xpBefore, [xpBefore, xpAfter]);
  check('review button shows new AI lines for Mamá', (await page.locator('[data-testid="review-btn"]').textContent()).includes('nuevas'));

  // ---------- 14. Conversa: Madison talks with the tutor ----------
  await page.evaluate(() => localStorage.setItem('__mic', 'fake'));
  await load();
  await profile('k9');
  await page.click('[data-testid="conversa-btn"]');
  check('Madison sees kid scenes (ballet, theater…)', await page.locator('[data-scene="ballet"]').count() === 1 && await page.locator('[data-scene="teatro"]').count() === 1);
  await shot('29-conversa-scenes');
  await page.click('[data-scene="ballet"]');
  await page.waitForSelector('[data-testid="suggestions"]');
  check('tutor opens the scene out loud', (await page.evaluate(() => window.__spoken)).includes('¡Hola! Soy Sofía. ¿Te gusta el ballet?'));
  check('3 suggested replies offered', await page.locator('[data-testid="suggestions"] button').count() === 3);
  await page.evaluate(() => (window.__nextTranscript = 'yo gusto ballet'));
  await page.click('[data-testid="freemic"]');
  await page.waitForSelector('[data-testid="fb"]');
  check('spoken mistake gets a gentle correction', (await page.locator('[data-testid="fb"]').textContent()).includes('Me gusta el ballet.'));
  await shot('30-conversa-correction');
  await page.fill('[data-testid="chat-input"]', 'Me llamo Madison.');
  await page.click('[data-testid="chat-send"]');
  await page.waitForFunction(() => document.querySelectorAll('[data-kid]').length === 2);
  check('typed reply accepted and marked perfect', await has('¡Perfecto!'));
  await page.locator('[data-testid="suggestions"] button').nth(2).click();
  check('tapping a suggestion fills it in to say', (await page.inputValue('[data-testid="chat-input"]')) === 'Me gusta la música pop.');
  await page.click('[data-testid="chat-send"]');
  await page.waitForSelector('text=¡Conversación completa!');
  check('conversation wraps up with a summary', await has('You spoke 3 times') && await has('Say these again later') && await has('la clase'));
  check('history sent to the tutor each turn', tutor.chats[tutor.chats.length - 1].history.length === 5, tutor.chats[tutor.chats.length - 1].history.length);
  await shot('31-conversa-summary');
  await clickBtn('Collect +40 XP');
  await sleep(400);
  check('Conversa earned XP (40)', (await page.locator('[data-testid="goal"]').textContent()).includes('40/'));
  check('correction now waits in Práctica as a weak phrase', (await page.locator('button', { hasText: 'Práctica' }).first().textContent()).includes('·'));

  // ---------- 15. Liam: tap a suggestion, it speaks and sends ----------
  await profile('k5');
  await page.click('[data-testid="conversa-btn"]');
  check('Liam gets his own scenes (robot, zoo, dino)', await page.locator('[data-scene="robo"]').count() === 1 && await page.locator('[data-scene="dino"]').count() === 1);
  await page.click('[data-scene="robo"]');
  await page.waitForSelector('[data-testid="suggestions"]');
  check('Liam has no typing box', await page.locator('[data-testid="chat-input"]').count() === 0);
  await page.locator('[data-testid="suggestions"] button').first().click();
  await page.waitForFunction(() => document.querySelectorAll('[data-kid]').length === 1, null, { timeout: 4000 });
  check('Liam tap: suggestion spoken, then sent as his turn', (await page.evaluate(() => window.__spoken)).includes('Sí'));
  await shot('32-conversa-liam');
  await page.locator('button[aria-label="Close"]').click();
  await page.click('[data-testid="tutor-session"]');
  await page.waitForSelector('[data-testid="coach-note"]');
  const liamSes = tutor.sessions[tutor.sessions.length - 1];
  check('Liam session request asks for 6 items', liamSes.count === 6 && liamSes.learner.level === 'k5');
  const liamDone = await solveLesson('33-liam-tutor', [1]);
  check('Liam finished his AI session; word-option item filtered out', liamDone.kinds.done === 1, liamDone);
  await clickBtn('Back to the path');

  // ---------- 16. Mamá reviews; her fixes reach the next session ----------
  await page.click('[data-testid="review-btn"]');
  check('review screen lists AI lines', await page.locator('[data-review]').count() > 3);
  await shot('34-mama-review');
  await page.locator('[data-testid="ok"]').first().click();
  await sleep(200);
  const fixRow = page.locator('[data-review]').filter({ hasText: 'Quiero ser la protagonista.' }).first();
  await fixRow.locator('[data-testid="fix"]').click();
  await page.fill('[data-testid="fix-input"]', 'Quiero ser la protagonista de la obra.');
  await page.click('[data-testid="fix-save"]');
  await sleep(200);
  await page.click('[data-testid="health-btn"]');
  await page.waitForSelector('[data-testid="health"]');
  check('connection check: Connected · claude-sonnet-5-5', (await page.locator('[data-testid="health"]').textContent()).includes('Connected · claude-sonnet-5-5'));
  await clickBtn('Revisadas');
  check('reviewed tab shows the ✓ and the correction', await has('✓ Bien') && await has('→ Quiero ser la protagonista de la obra.'));
  await shot('35-mama-reviewed');
  await clickBtn('✕ Cerrar');
  await profile('k11');
  await page.click('[data-testid="tutor-session"]');
  await page.waitForSelector('[data-testid="coach-note"]');
  const after = tutor.sessions[tutor.sessions.length - 1].learner;
  check("Mamá's fix is sent to the tutor as a correction", after.mama_corrections.some((c) => c.wrong === 'Quiero ser la protagonista.' && c.right === 'Quiero ser la protagonista de la obra.'), after.mama_corrections);
  check('the wrong line is on the avoid list', after.avoid.includes('Quiero ser la protagonista.'));
  await page.locator('button', { hasText: '✕' }).first().click();

  // ---------- 17. tutor down: kids are never stuck ----------
  tutor.mode = 'broken';
  await page.click('[data-testid="tutor-session"]');
  await page.waitForSelector("text=The tutor couldn't make a session right now.");
  check('tutor down: friendly message', true);
  await shot('36-tutor-down');
  await clickBtn('Practice my weak words');
  await sleep(300);
  check('tutor down: weak-word practice starts instead', await page.locator('div.bg-slate-800.rounded-3xl.border-2.border-slate-700.p-6.mb-4').count() === 1);
  await page.locator('button', { hasText: '✕' }).first().click();
  await page.click('[data-testid="conversa-btn"]');
  await page.click('[data-scene="helado"]');
  await page.waitForSelector('[data-testid="retry"]');
  check('Conversa down: error with Retry', await has("The tutor couldn't answer"));
  tutor.mode = 'ok';
  await page.click('[data-testid="retry"]');
  await page.waitForSelector('[data-testid="suggestions"]');
  check('Retry works once the tutor is back', await page.locator('[data-testid="suggestions"] button').count() === 3);
  await page.locator('button[aria-label="Close"]').click();
  check('no hidden words on any screen visited', tripSeen.length === 0, tripSeen);

  // ---------- 11. no console errors anywhere ----------
  const realErrors = errors.filter((x) => !/Failed to load resource: the server responded with a status of 502/.test(x));
  check('no runtime or console errors (the simulated tutor outage 502s excluded)', realErrors.length === 0, realErrors.slice(0, 5));
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('24-home-final');
  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log(results.join('\n')); console.error('E2E CRASH', e); process.exit(2); });
