// Shared in-page lesson solver for the browser tests.
module.exports.SOLVER = `
window.__solveStep = () => {
  const L = window.__learn || (window.__learn = { ans: {}, pairs: {}, tried: {} });
  const all = [...document.querySelectorAll('button')];
  const btn = (t) => all.find((b) => b.textContent.trim().startsWith(t) && !b.disabled);
  const setVal = (input, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, v); input.dispatchEvent(new Event('input', { bubbles: true })); };
  if (btn('Back to the path')) return 'done';
  const start = btn('Start the lesson') || btn('¡Vamos!');
  if (start) { start.click(); return 'start'; }
  const fb = [...document.querySelectorAll('div')].find((d) => d.className.includes('rounded-3xl p-5 border-2') && /¡Correcto!|Not quite/.test(d.textContent));
  if (fb) {
    const sp = fb.querySelector('p span.font-extrabold');
    if (sp && window.__lastKey) L.ans[window.__lastKey] = sp.textContent.trim();
    [...fb.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Continue').click();
    return /¡Correcto!/.test(fb.textContent) ? 'right' : 'wrong';
  }
  const card = [...document.querySelectorAll('div')].find((d) => d.className.includes('bg-slate-800 rounded-3xl border-2 border-slate-700 p-6 mb-4'));
  if (!card) return 'nocard';
  const t = card.textContent;
  if (btn('Got it')) { btn('Got it').click(); return 'card'; }
  if (t.includes('💬 Dialogue')) { const b = btn('Finish dialogue') || btn('Next line'); b.click(); return 'dialogue'; }
  if (t.includes('🎙 Speaking')) { const b = btn('Show me the Spanish') || btn('Nailed it'); b.click(); return 'speak'; }
  if (t.includes('🪜 Sentence ladder')) {
    const input = card.querySelector('input');
    if (!input) { const b = btn('I said it') || btn('Nailed it'); if (b) { b.click(); return 'ladder-say'; } return 'wait'; }
    const wrongBox = [...card.querySelectorAll('div')].find((d) => d.className.includes('bg-rose-900/40'));
    const key = 'LAD:' + [...card.querySelectorAll('p')].find((p) => p.textContent.startsWith('Say / write')).textContent;
    if (wrongBox) { L.ans[key] = wrongBox.querySelector('p').textContent.replace('Answer:', '').replace('🔊', '').trim(); [...wrongBox.querySelectorAll('button')].find((b) => b.textContent.includes('Continue')).click(); return 'ladder-learn'; }
    if (input.disabled) return 'wait';
    if (!input.value) { setVal(input, L.ans[key] || 'xx'); window.__lastKey = key; return 'ladder-type'; }
    const c = btn('Check'); if (c) { c.click(); return 'ladder-check'; }
    return 'wait';
  }
  if (t.includes('🧩 Build the sentence')) {
    const key = 'BLD:' + card.querySelector('p').textContent;
    window.__lastKey = key;
    const zone = card.querySelector('div.min-h-\\\\[3\\\\.5rem\\\\]');
    const chosen = [...zone.querySelectorAll('button')].map((b) => b.textContent);
    const avail = [...card.querySelectorAll('div.flex.flex-wrap.gap-2.mb-6 button')];
    const target = L.ans[key] ? L.ans[key].replace(/[¿?¡!.,]/g, '').split(' ') : null;
    if (target && chosen.length < target.length) { const next = avail.find((b) => b.textContent === target[chosen.length]); if (next) { next.click(); return 'build-tile'; } }
    if (!target && chosen.length === 0 && avail[0]) { avail[0].click(); return 'build-guess'; }
    const c = btn('Check'); if (c) { c.click(); return 'build-check'; }
    return 'wait';
  }
  if (t.includes('Match the pairs')) {
    const cols = card.querySelectorAll('div.grid.grid-cols-2 > div');
    const left = [...cols[0].querySelectorAll('button')], right = [...cols[1].querySelectorAll('button')];
    if (window.__pend) { const p = window.__pend; const lb = left.find((b) => b.textContent === p.l); if (lb && lb.disabled) L.pairs[p.l] = p.r; else { (L.tried[p.l] = L.tried[p.l] || []).push(p.r); } window.__pend = null; return 'match-eval'; }
    const lb = left.find((b) => !b.disabled); if (!lb) return 'wait';
    const l = lb.textContent;
    let r = L.pairs[l] ? right.find((b) => !b.disabled && b.textContent === L.pairs[l]) : null;
    if (!r) r = right.find((b) => !b.disabled && !(L.tried[l] || []).includes(b.textContent));
    if (!r) { L.tried[l] = []; return 'wait'; }
    lb.click(); setTimeout(() => r.click(), 30); window.__pend = { l, r: r.textContent }; return 'match-try';
  }
  const input = card.querySelector('input');
  if (input) {
    const key = 'TYP:' + card.querySelectorAll('p')[1].textContent;
    if (input.disabled) return 'wait';
    if (!input.value) { setVal(input, L.ans[key] || 'xx'); window.__lastKey = key; return 'type'; }
    const c = btn('Check'); if (c) { c.click(); return 'type-check'; }
    return 'wait';
  }
  const opts = [...card.querySelectorAll('div.grid.gap-3 > button')];
  if (opts.length) {
    const q = card.querySelector('p.font-bold') ? card.querySelector('p.font-bold').textContent : '';
    const key = 'MC:' + q + '|' + opts.map((o) => o.textContent).sort().join('/');
    window.__lastKey = key;
    const picked = opts.find((o) => o.className.includes('border-sky-500'));
    if (!picked) { const want = L.ans[key] ? opts.find((o) => o.textContent === L.ans[key]) : null; (want || opts[0]).click(); return 'mc-pick'; }
    const c = btn('Check'); if (c) { c.click(); return 'mc-check'; }
  }
  return 'unknown';
};
`;
