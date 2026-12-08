const RealDate = Date;
let NOW = new RealDate(2026, 11, 7, 10, 0, 0);
global.Date = class extends RealDate {
  constructor(...a) { if (a.length === 0) super(NOW.getTime()); else super(...a); }
  static now() { return NOW.getTime(); }
};
const at = (y, m, d, h = 10, mi = 0) => { NOW = new RealDate(y, m - 1, d, h, mi, 0); };
const L = require('./logic.cjs');
const HIDDEN = require('./hidden.cjs').HIDDEN;
let pass = 0, fail = 0;
const t = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL:', name, extra !== undefined ? JSON.stringify(extra) : ''); } };

// ---------- A. local dates ----------
at(2026, 12, 8, 8, 30); const early = L.todayStr();
at(2026, 12, 8, 10, 0); const late = L.todayStr();
t('8:30 and 10:00 same local day (old UTC bug)', early === late && early === '2026-12-08', [early, late]);
at(2026, 12, 8, 23, 59); t('23:59 still same day', L.todayStr() === '2026-12-08');
at(2026, 12, 9, 0, 1); t('00:01 is next day', L.todayStr() === '2026-12-09');
t('daysBetween across month', L.daysBetween('2026-12-31', '2027-01-02') === 2);
t('mondayOf local', (at(2026, 12, 13), L.mondayOf(new Date())) === '2026-12-07', L.mondayOf(new Date()));

// ---------- B. streaks ----------
const base = { completed: [], xp: 0, streak: 0, lastDate: null };
at(2026, 12, 7); let p = L.applyActivity(base, 30);
t('first activity streak 1', p.streak === 1 && p.lastDate === '2026-12-07' && p.xpLog['2026-12-07'] === 30, p);
p = L.applyActivity(p, 20);
t('same day no double count', p.streak === 1 && p.xp === 50 && p.xpLog['2026-12-07'] === 50);
t('live status done', L.liveStreak(p).status === 'done');
at(2026, 12, 8); t('next morning at risk', L.liveStreak(p).status === 'risk' && L.liveStreak(p).streak === 1);
p = L.applyActivity(p, 10); t('day 2 streak 2', p.streak === 2);
at(2026, 12, 9); p = L.applyActivity(p, 10); t('day 3 milestone celebrate', p.streak === 3 && p.celebrate && p.celebrate.milestone, p.celebrate);
at(2026, 12, 11); t('missed a day, no freeze: lost', L.liveStreak(p).status === 'lost' && L.liveStreak(p).streak === 0);
p = L.applyActivity(p, 10); t('reset to 1 after a gap', p.streak === 1);
// build to 7
for (let d = 12; d <= 17; d++) { at(2026, 12, d); p = L.applyActivity(p, 10); }
t('streak 7 earns freeze', p.streak === 7 && p.freezes === 1 && p.celebrate.freezeEarned && p.celebrate.milestone, p);
at(2026, 12, 19); t('one missed day with freeze: frozen', L.liveStreak(p).status === 'frozen' && L.liveStreak(p).streak === 7);
p = L.applyActivity(p, 10); t('freeze consumed, streak continues', p.streak === 8 && p.freezes === 0 && p.celebrate.freezeUsed === 1, p);
// cap freezes at 2
let q = { ...base };
for (let i = 0; i < 28; i++) { const d = new RealDate(2027, 0, 1 + i); at(d.getFullYear(), d.getMonth() + 1, d.getDate()); q = L.applyActivity(q, 5); }
t('28 days: freezes capped at 2', q.streak === 28 && q.freezes === 2 && q.bestStreak === 28, { s: q.streak, f: q.freezes });
at(2027, 1, 31); t('2 missed days covered by 2 freezes', L.liveStreak(q).status === 'frozen');
q = L.applyActivity(q, 5); t('two freezes used', q.streak === 29 && q.freezes === 0, { s: q.streak, f: q.freezes });
at(2027, 2, 2); t('1 missed day, no freezes left: lost', L.liveStreak(q).status === 'lost');
q = L.applyActivity(q, 5); t('gap with no freezes resets', q.streak === 1);
// xpLog pruning
let r = { ...base }; for (let i = 0; i < 90; i++) { const d = new RealDate(2027, 0, 1 + i); at(d.getFullYear(), d.getMonth() + 1, d.getDate()); r = L.applyActivity(r, 1); }
t('xpLog pruned to 70 days', Object.keys(r.xpLog).length === 70 && r.xp === 90);
// weekXP
at(2026, 12, 6); let w = L.applyActivity(base, 40); // Sunday
at(2026, 12, 7); w = L.applyActivity(w, 25);     // Monday
t('weekXP counts from Monday', L.weekXP(w) === 25, L.weekXP(w));

// ---------- C. placement ----------
const papa = L.PROFILES.find((x) => x.id === 'papa');
const liam = L.PROFILES.find((x) => x.id === 'k5');
function simulate(profile, answerFn) {
  const bank = profile.level === 'k5' ? L.PLACEMENT_K5 : L.PLACEMENT_STD;
  let group = -1, all = [], steps = 0;
  while (steps++ < 20) {
    const items = group === -1 ? bank.base : bank.bands[group];
    const ga = items.map((it) => ({ id: it.id, skill: it.skill, score: answerFn(it, group) }));
    all = all.concat(ga);
    const s = L.placementStep(profile.level, group, ga, items);
    if (s.next === 'done') return { res: L.placementResult(profile, all, s.passed), asked: all.length };
    group = s.band;
  }
  throw new Error('loop');
}
let s1 = simulate(papa, () => 1);
t('all correct: passes all 6 bands, start day 76', s1.res.passed === 6 && s1.res.startDay === 76, s1.res);
let s2 = simulate(papa, () => 0);
t('all No sé: day 1 after warm-up only (6 questions)', s2.res.startDay === 1 && s2.asked === 6, s2);
let s3 = simulate(papa, (it, g) => (g <= 0 ? 1 : 0));
t('passes band 1 only: start day 16', s3.res.passed === 1 && s3.res.startDay === 16, s3.res);
let s4 = simulate(papa, (it, g) => (it.type === 'speak' ? 0 : g <= 2 ? 1 : 0));
t('speaking never gates placement', s4.res.passed === 3 && s4.res.startDay === 46, s4.res);
// 75% rule on a 4-graded band: 3 right passes, 2 right fails
const b1 = L.PLACEMENT_STD.bands[1];
t('3 of 4 passes', L.placementStep('adult', 1, b1.map((it, i) => ({ score: i < 3 ? 1 : 0 })), b1).next === 'band');
t('2 of 4 fails', L.placementStep('adult', 1, b1.map((it, i) => ({ score: i < 2 ? 1 : 0 })), b1).next === 'done');
let k1 = simulate(liam, () => 1);
t('Liam all correct: day 6', k1.res.startDay === 6 && k1.res.passed === 1, k1.res);
let k2 = simulate(liam, (it) => (['k1', 'k2', 'k3'].includes(it.id) ? 1 : 0));
t('Liam 3 of 5: stays at day 1, 7 questions', k2.res.startDay === 1 && k2.asked === 7, k2);
const sk = L.readSkills(s2.res);
t('fresh start detected', sk.freshStart === true && sk.focus.length === 2);
const sk3 = L.readSkills(simulate(papa, (it) => (it.skill === 'listening' ? 1 : 0)).res);
t('listening shows as strength, not focus', sk3.strengths.some((x) => x.key === 'listening') && !sk3.focus.some((x) => x.key === 'listening'), sk3);
t('k5 result has no grammar/reading skills', !k1.res.skills.grammar && !k1.res.skills.reading);

// ---------- D. plan ----------
at(2026, 12, 7);
const plan = L.computePlan(papa, { completed: [], skipped: [] });
t('beginner plan: 5 lessons/week to May 3', plan.perWeek === 5 && plan.remaining === 90 && plan.daysLeft === 147, plan);
const lp = L.computePlan(liam, { completed: [], skipped: [] });
t('Liam plan targets 45 lessons, 3/week', lp.target === 45 && lp.perWeek === 3, lp);
const placed = L.computePlan(papa, { completed: [], skipped: Array.from({ length: 30 }, (_, i) => i + 1) });
t('tested-out days count toward plan', placed.done === 30 && placed.remaining === 60 && placed.checkpoints.filter((c) => c.status === 'done').length === 2, placed.checkpoints);
at(2027, 1, 20);
t('missed checkpoint flagged behind', L.computePlan(papa, { completed: [1, 2], skipped: [] }).checkpoints[0].status === 'behind');
t('nextDayFor skips tested-out days', L.nextDayFor({ completed: [31], skipped: Array.from({ length: 30 }, (_, i) => i + 1) }) === 32);

// ---------- E. mission ----------
at(2026, 12, 7);
const mil = L.PROFILES.find((x) => x.id === 'k11'), mad = L.PROFILES.find((x) => x.id === 'k9');
const mL = L.missionPhrases(liam, 'Liam', {}, '2026-12-07');
t('Liam gets 2 tier-0 phrases', mL.length === 2 && mL.every((m) => L.MISSION_BANK.find((b) => b.es === m.key).t === 0), mL);
let seenTiers = new Set();
for (let d = 1; d <= 60; d++) { const ds = `2027-01-${String(((d - 1) % 28) + 1).padStart(2, '0')}`; L.missionPhrases(mad, 'Madison', {}, ds).forEach((m) => seenTiers.add(L.MISSION_BANK.find((b) => b.es === m.key).t)); }
t('Madison never gets tier 2', !seenTiers.has(2) && seenTiers.has(1), [...seenTiers]);
let allMil = new Set(); for (let d = 1; d <= 28; d++) L.missionPhrases(mil, 'Milani', {}, `2027-02-${String(d).padStart(2, '0')}`).forEach((m) => allMil.add(m.es));
t('girls get feminine "perdida" never "perdido"', ![...allMil].includes('Estoy perdido.'));
let allPapa = new Set(); for (let d = 1; d <= 28; d++) L.missionPhrases(papa, 'Papá', {}, `2027-02-${String(d).padStart(2, '0')}`).forEach((m) => allPapa.add(m.key));
t('Papá never gets the age phrase', !allPapa.has('Tengo {age} años.'));
t('deterministic per day', JSON.stringify(L.missionPhrases(mil, 'Milani', {}, '2026-12-07')) === JSON.stringify(L.missionPhrases(mil, 'Milani', {}, '2026-12-07')));
const liamCounts = {}; L.MISSION_BANK.filter((b) => b.t === 0).forEach((b) => (liamCounts[b.es] = 5)); liamCounts['Gracias.'] = 0;
t('least-practiced phrase comes first', L.missionPhrases(liam, 'Liam', { mphr: liamCounts }, '2026-12-07')[0].key === 'Gracias.');
const nameCounts = {}; L.MISSION_BANK.filter((b) => b.t === 0).forEach((b) => (nameCounts[b.es] = 1)); nameCounts['Me llamo {name}.'] = 0;
const named = L.missionPhrases(mil, 'Milani', { mphr: nameCounts }, '2027-03-01').map((m) => m.es);
t('name personalization', named.includes('Me llamo Milani.') && !named.some((x) => x.includes('{')), named);
// slot rules
const beginnerMil = L.missionPhrases(mil, 'Milani', {}, '2026-12-07').map((m) => L.MISSION_BANK.find((b) => b.es === m.key).t);
t('beginner Milani: no tier-2 stretch before 10 lessons', JSON.stringify(beginnerMil) === '[0,1,1]', beginnerMil);
const tenDone = { completed: Array.from({ length: 10 }, (_, i) => i + 1) };
const laterMil = L.missionPhrases(mil, 'Milani', tenDone, '2026-12-07').map((m) => L.MISSION_BANK.find((b) => b.es === m.key).t);
t('after 10 lessons Milani gets easy/survival/stretch', JSON.stringify(laterMil) === '[0,1,2]', laterMil);
const mastered0 = {}; L.MISSION_BANK.filter((b) => b.t === 0).forEach((b) => (mastered0[b.es] = 3));
const upMad = L.missionPhrases(mad, 'Madison', { mphr: mastered0 }, '2026-12-07').map((m) => L.MISSION_BANK.find((b) => b.es === m.key).t);
t('Madison masters tier 0: easy slots move up to tier 1', upMad.every((x) => x === 1), upMad);
const liamDone = L.missionPhrases(liam, 'Liam', { mphr: mastered0 }, '2026-12-07');
t('Liam with tier 0 mastered still gets 2 tier-0 phrases (his ceiling)', liamDone.length === 2);
const uniq = L.missionPhrases(papa, 'Papá', { completed: Array.from({ length: 20 }, (_, i) => i + 1) }, '2026-12-07');
t('no duplicate phrases in a mission', new Set(uniq.map((m) => m.key)).size === uniq.length);
const kidAges = []; for (let d = 1; d <= 28; d++) L.missionPhrases(liam, 'Liam', {}, `2027-03-${String(d).padStart(2, '0')}`).forEach((m) => kidAges.push(m.es));
t('Liam age phrase uses "seis"', kidAges.includes('Tengo seis años.'), kidAges);

// ---------- F. every lesson for every person ----------
let built = 0, bad = [];
for (const prof of L.PROFILES) for (let d = 1; d <= L.TOTAL_DAYS; d++) {
  try {
    const day = L.buildDay(d, prof);
    if (!day.exercises.length) bad.push([prof.id, d, 'empty']);
    day.exercises.forEach((e, i) => {
      if (!e.t) bad.push([prof.id, d, i, 'no type']);
      if (prof.level === 'k5' && (e.t === 'type' || e.t === 'fill')) bad.push([prof.id, d, i, 'typing for Liam']);
      if ((e.t === 'mc' || e.t === 'listen') && (!e.opts || e.a < 0 || e.a >= e.opts.length)) bad.push([prof.id, d, i, 'bad mc answer index', e.q]);
      if (JSON.stringify(e).includes('undefined')) bad.push([prof.id, d, i, 'undefined text']);
    });
    built++;
  } catch (err) { bad.push([prof.id, d, 'THROW', err.message]); }
}
t('all 360 lessons build cleanly', built === 360 && bad.length === 0, bad.slice(0, 8));
const sr = L.srsUpdate({}, { k: 'Agua, por favor.', en: 'Water, please.', kind: 'phrase' }, false);
t('mission phrase enters review as due today', L.srsDue(sr).length === 1);
const rng = (() => { let s = 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
t('review card builds for mission phrase', !!L.srsExercise(rng, Object.values(sr)[0], 'k9'));


// ---------- G. AI tutor: learner profile and validation of AI output ----------
at(2026, 12, 7);
const milP = L.PROFILES.find((x) => x.id === 'k11');
const srsBig = {};
for (let i = 0; i < 200; i++) srsBig['w' + i] = { k: 'palabra ' + i, en: 'word ' + i, kind: 'word', strength: i % 6, misses: i % 4, due: '2026-12-07' };
srsBig['la manzana'] = { k: 'la manzana', en: 'the apple', kind: 'word', strength: 0, misses: 9, due: '2026-12-07' };
const bigLog = Array.from({ length: 200 }, (_, i) => ({ id: 'x' + i, who: 'k11', es: 'Frase ' + i, en: '', src: 'session', status: i % 3 === 0 ? 'fix' : i % 3 === 1 ? 'ok' : null, fix: i % 3 === 0 ? 'Frase corregida ' + i : '' }));
const lp1 = L.buildLearnerProfile(milP, 'Milani', { completed: Array.from({ length: 12 }, (_, i) => i + 1), skipped: [] }, null, srsBig, bigLog);
t('learner profile: weakest, most-missed item first', lp1.weak_items[0].item === 'la manzana' && lp1.weak_items.length === 12, lp1.weak_items.slice(0, 2));
t('learner profile: interests carried (ballet, theater)', lp1.interests.includes('ballet') && lp1.interests.includes('theater and musicals'));
t('learner profile: Mamá corrections and avoid list flow in', lp1.mama_corrections.length === 10 && lp1.mama_corrections[0].right.startsWith('Frase corregida') && lp1.avoid.length === 20);
t('learner profile: current topic and known words', lp1.current_topic === L.TOPICS[2].title && lp1.known_words.length > 10, lp1.current_topic);
t('learner profile stays far under the Worker 24 KB limit even when full', JSON.stringify({ learner: lp1, count: 8 }).length < 12000, JSON.stringify(lp1).length);
t('learner profile has no hidden words', !HIDDEN.test(JSON.stringify(lp1)));

const R = () => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const I = (o) => ({ kind: 'choose', target: '', prompt: '', spanish: '', english: '', answer: '', options: [], hint: '', ...o });
let ex = L.tutorItemToExercise(I({ prompt: 'Which one is "the apple"?', spanish: 'la manzana', answer: 'la manzana', options: ['el pan', 'la manzana', 'la leche'], target: 'la manzana' }), 'k11', R());
t('choose -> multiple choice with the right answer index', ex && ex.t === 'mc' && ex.opts[ex.a] === 'la manzana' && ex.sr.k === 'la manzana' && ex.ai);
t('choose rejected when the answer is not among options', L.tutorItemToExercise(I({ prompt: 'q', spanish: 'x', answer: 'zzz', options: ['a', 'b', 'c'] }), 'k11', R()) === null);
t('choose rejected for Liam (cannot read)', L.tutorItemToExercise(I({ prompt: 'q', spanish: 'rojo', answer: '🔴', options: ['🔴', '🔵', '🟢'] }), 'k5', R()) === null);
ex = L.tutorItemToExercise(I({ kind: 'listen', spanish: 'el perro', answer: '🐶', options: ['🐶', '🐱', '🦖'] }), 'k5', R());
t('Liam listen with emoji options accepted', ex && ex.t === 'listen' && ex.opts[ex.a] === '🐶' && ex.q.startsWith('Escucha'));
t('Liam listen with word options rejected', L.tutorItemToExercise(I({ kind: 'listen', spanish: 'el perro', answer: 'dog', options: ['dog', 'cat', 'bird'] }), 'k5', R()) === null);
t('listen longer than 10 words rejected', L.tutorItemToExercise(I({ kind: 'listen', spanish: 'uno dos tres cuatro cinco seis siete ocho nueve diez once', answer: 'a', options: ['a', 'b'] }), 'k9', R()) === null);
ex = L.tutorItemToExercise(I({ kind: 'fill', prompt: 'Me gusta ___ ballet.', spanish: 'Me gusta el ballet.', answer: 'el', options: ['el', 'la', 'los'] }), 'k9', R());
t('fill accepted when prompt + answer = sentence', ex && ex.t === 'fill' && ex.a[0] === 'el' && ex.alt.length === 2);
t('fill rejected when prompt does not match the sentence', L.tutorItemToExercise(I({ kind: 'fill', prompt: 'Me encanta ___ ballet.', spanish: 'Me gusta el ballet.', answer: 'el' }), 'k9', R()) === null);
t('fill rejected without a blank', L.tutorItemToExercise(I({ kind: 'fill', prompt: 'Me gusta el ballet.', spanish: 'Me gusta el ballet.', answer: 'el' }), 'k9', R()) === null);
ex = L.tutorItemToExercise(I({ kind: 'build', spanish: '¿Te gusta bailar ballet?', english: 'Do you like to dance ballet?', options: ['pan', 'ballet', 'leche'] }), 'k9', R());
t('build: tiles = sentence words + 1 distractor for age 10 (no duplicate of a real word)', ex && ex.answer.join(' ') === 'Te gusta bailar ballet' && ex.tiles.length === 5 && !ex.tiles.filter((x) => x === 'ballet')[1], ex && ex.tiles);
t('say over 5 words rejected for Liam', L.tutorItemToExercise(I({ kind: 'say', spanish: 'Me gusta mucho jugar con mis robots', english: 'x' }), 'k5', R()) === null);
t('say accepted for Liam', L.tutorItemToExercise(I({ kind: 'say', spanish: '¡Hola, robot!', english: 'Hi, robot!' }), 'k5', R()).t === 'speak');
t('translate not allowed at age 10', L.tutorItemToExercise(I({ kind: 'translate', spanish: 'Bailo ballet.', english: 'I dance ballet.' }), 'k9', R()) === null);
ex = L.tutorItemToExercise(I({ kind: 'translate', spanish: 'Yo trabajo mucho.', english: 'I work a lot.' }), 'adult', R());
t('translate for Papá accepts with or without the pronoun', ex && ex.t === 'type' && ex.a.includes('Yo trabajo mucho.') && ex.a.some((a) => /^trabajo mucho/i.test(a)), ex && ex.a);
t('garbage items rejected', [null, 5, 'x', {}, { kind: 'choose' }, I({ kind: 'dance', spanish: 'x' })].every((g) => L.tutorItemToExercise(g, 'adult', R()) === null));
const mixed = L.tutorItemsToExercises([I({ kind: 'say', spanish: 'Hola' }), I({ kind: 'say', spanish: 'hola' }), I({ kind: 'say', spanish: 'Adiós' }), { bad: 1 }], 'k9', 3);
t('session: duplicates and bad items removed', mixed.length === 2, mixed.map((m) => m.es));
const types = new Set(['mc', 'listen', 'fill', 'type', 'build', 'speak']);
t('every tutor exercise maps to a lesson screen the app already has', mixed.every((m) => types.has(m.t)));
const local0 = L.localTutorSession(L.PROFILES[0], { completed: [], skipped: [] }, {});
t('offline fallback session works for a brand-new learner', local0.length >= 3, local0.length);
const local1 = L.localTutorSession(milP, { completed: [1, 2, 3], skipped: [] }, { a: { k: 'la manzana', en: 'the apple', kind: 'word', strength: 0, misses: 2, due: '2026-12-01' } });
t('offline fallback leads with weak words', local1.length >= 3 && JSON.stringify(local1[0]).includes('manzana'), local1[0]);
t('conversation scenes: 3 for Liam, 5 for the girls, 5 for Papá', L.scenesFor('k5').length === 3 && L.scenesFor('k9').length === 5 && L.scenesFor('adult').length === 5);
t('scenes and World Tour have no hidden words', !HIDDEN.test(JSON.stringify([L.CONVERSA_SCENES, L.CITIES])) && L.CITIES.length === 8);
t('tutor reports not connected when no URL', L.tutorReady() === false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
