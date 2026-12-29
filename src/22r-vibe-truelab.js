// ---------- trueLAB: black, white and coin flips. One material, the dot, and one rule: noise first, then the answer ----------
// Everything trueLAB draws is here: the cloud of coin flips behind the curve, the piles of dots that
// stand in for bars, the static on an empty page, the sheet of dots between two screens and the dots that settle into the name.
// Its looks are one block at the end of styles.css ("TRUELAB"). Nothing here moves under reduced motion.

const TL_THEME = 'liquidTrueLab';
const TL_RUNS = 1000;
const TL_ENOUGH = 30; // under this many trades nobody can tell a result from luck
const tlOn = () => typeof document !== 'undefined' && !!document.body && !!document.body.dataset && document.body.dataset.tvjTheme === TL_THEME;
const tlStill = () => motionLevel() === 'still';
const tlClamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const tlSoft = (k) => k * k * (3 - 2 * k);
/** The same number every time for the same whole number: where a dot of the static stands. */
const tlChance = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
/** A row of random numbers that is the same on every run, so the same trades always give the same answer. */
const tlRandom = (a) => () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };

/** Runs `step(now)` on each frame drawn until it says false: the one loop everything here moves on. */
const tlLoop = (step) => { const f = (now) => { if (step(now) !== false) window.requestAnimationFrame(f); }; window.requestAnimationFrame(f); };

const TL_FLIPS = new Map();
/** Your results, one step a trade, and a thousand runs that keep the size of every trade and flip a coin for its sign. No run has an edge.
 *  `real` is your running total (n + 1 values). `all` holds each run's total at the places in `at` (at most `marks` of them, so ten thousand
 *  trades stay light). `beat` is the share of runs that ended at least as well as you did. */
function tlFlips(steps, runs = TL_RUNS, marks = 260) {
  const n = steps.length;
  let h = 2166136261;
  for (const v of steps) { h ^= Math.round(v * 100); h = Math.imul(h, 16777619); }
  const key = `${n}|${h >>> 0}|${runs}|${marks}`, kept = TL_FLIPS.get(key);
  if (kept) return kept;
  const real = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) real[i + 1] = real[i] + steps[i];
  const m = Math.min(n, marks), at = Array.from({ length: m + 1 }, (_, i) => (m ? Math.round((i / m) * n) : 0));
  const next = tlRandom(7), end = real[n], all = [];
  let beaten = 0;
  for (let r = 0; r < runs; r++) {
    const run = new Float32Array(m + 1);
    let total = 0, k = 1;
    for (let i = 0; i < n; i++) { total += next() < 0.5 ? steps[i] : -steps[i]; if (i + 1 === at[k]) run[k++] = total; }
    if (total >= end - 1e-9) beaten++;
    all.push(run);
  }
  const out = { real, all, at, beat: beaten / runs };
  if (TL_FLIPS.size > 5) TL_FLIPS.delete(TL_FLIPS.keys().next().value);
  TL_FLIPS.set(key, out);
  return out;
}
/** The band of coin flips across a shared card: chance spreading out from the left, always the same dots. */
function tlCardDots(ctx, x, y, w, h, ink) {
  const G = w / 84, C = Math.ceil(w / G), R = Math.floor(h / G), dots = [];
  for (let i = 0; i < C; i++) {
    const wide = 0.05 + 0.3 * Math.sqrt((i + 0.5) / C);
    for (let j = 0; j < R; j++) {
      const d = ((j + 0.5) / R - 0.5) / wide, k = Math.exp(-d * d * 1.1) * (0.72 + 0.28 * tlChance(i * 131 + j * 7919));
      if (k > 0.05) dots.push([x + (i + 0.5) * G, y + (j + 0.5) * G, 0.6 + G * 0.34 * k, 0.1 + 0.36 * k]);
    }
  }
  ctx.save(); tlDrawDots(ctx, dots, ink); ctx.restore();
}
/** "PAYOUT MILESTONE" as this theme says it: "Payout milestone". */
const tlCase = (s) => { const t = String(s || ''); return t && t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t; };
/** What the cloud says about a result, as a headline and as a line. Too few trades always say so first. */
function tlVerdict(n, beat) {
  const times = Math.round(beat * 100);
  if (n < TL_ENOUGH) return { key: 'few', head: vbSay('Too early to tell', 'Còn quá sớm để nói'), line: vbSay('Too few trades to rule luck out', 'Còn quá ít lệnh để loại trừ may rủi') };
  const line = times < 1 ? vbSay('Coin flips almost never did this well', 'Tung đồng xu gần như không bao giờ được vậy') : vbSay(`Coin flips did as well ${times} times in 100`, `Tung đồng xu cũng đạt được vậy ${times} trong 100 lần chạy`);
  if (beat <= 0.05) return { key: 'edge', head: vbSay('Better than a coin flip', 'Tốt hơn tung đồng xu'), line };
  if (beat >= 0.95) return { key: 'worse', head: vbSay('Worse than a coin flip', 'Kém hơn tung đồng xu'), line };
  return { key: 'luck', head: vbSay('Could still be luck', 'Vẫn có thể là may rủi'), line };
}

/** A canvas sized to its box in real pixels, drawn in CSS pixels. */
function tlPen(canvas, w, h) {
  const d = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
  const g = canvas.getContext('2d');
  g.setTransform(d, 0, 0, d, 0, 0);
  return g;
}
const tlDot = (g, x, y, r) => { if (r < 1.1) g.rect(x - r, y - r, r * 2, r * 2); else { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } };
const tlInk = (el) => { const s = getComputedStyle(el); return { ink: s.getPropertyValue('--tvj-text').trim() || '#f1f2f3', bg: s.getPropertyValue('--tvj-bg').trim() || '#0d0d0d' }; };
const TL_WIDE = 0.86; // the line ends here; the cloud fades out over the rest

/** The dots of the cloud: how many runs pass through each cell, its column's busiest cell the brightest. Four strengths, so they are drawn in four strokes. */
function tlCloudDots(flips, w, h, Y, n) {
  const G = w < 600 ? 7 : 9, C = Math.ceil(w / G), R = Math.ceil(h / G), m = flips.at.length - 1, out = [];
  for (let x = 0; x < C; x++) {
    const px = (x + 0.5) * G, p = Math.min(n, (px / (w * TL_WIDE)) * n);
    let i = Math.min(m - 1, Math.floor((p / n) * m));
    while (i > 0 && flips.at[i] > p) i--;
    while (i < m - 1 && flips.at[i + 1] < p) i++;
    const q = tlClamp((p - flips.at[i]) / Math.max(1, flips.at[i + 1] - flips.at[i])), col = new Uint16Array(R);
    let most = 1;
    for (const run of flips.all) { const y = Math.floor(Y(run[i] + (run[i + 1] - run[i]) * q) / G); if (y >= 0 && y < R) most = Math.max(most, ++col[y]); }
    const fade = tlClamp(1 - Math.max(0, px - w * TL_WIDE) / (w * (1 - TL_WIDE)));
    for (let y = 0; y < R; y++) { if (!col[y]) continue; const k = Math.sqrt(col[y] / most); out.push([px, (y + 0.5) * G, 0.6 + G * 0.36 * k, (0.1 + 0.34 * k) * fade]); }
  }
  return out;
}
const tlDrawDots = (g, dots, ink, size) => {
  g.fillStyle = ink;
  for (let step = 1; step <= 9; step++) {
    g.beginPath();
    let any = false;
    for (const [x, y, r, a] of dots) { if (Math.ceil(a / 0.05) !== step) continue; const s = size ? size(x) : 1; if (s > 0) { tlDot(g, x, y, r * s); any = true; } }
    if (any) { g.globalAlpha = step * 0.05; g.fill(); }
  }
  g.globalAlpha = 1;
};

/** Your curve drawn through the coin flips: a line, its end, and a tag that follows the pointer from trade to trade.
 *  `trades` in any order; `o.seen` is where the screen keeps what it already showed (the cloud grows once, not on every redraw). */
function tlCloud(parent, trades, o = {}) {
  const list = trades.slice().sort(byTime), steps = list.map(netPnl), n = steps.length;
  const box = parent.createDiv({ cls: `tl-cloud${o.cls ? ` ${o.cls}` : ''}` });
  const flips = tlFlips(steps), { real } = flips, say = tlVerdict(n, flips.beat);
  const canvas = box.createEl('canvas', { attr: { role: 'img', 'aria-label': `${tx('Cumulative P&L')}. ${say.line}.` } });
  const tag = box.createDiv({ cls: 'tl-tag tvj-tag-early' });
  const value = tag.createEl('b', { cls: 'tvj-lq-money' }), note = tag.createSpan();
  const ends = flips.all.map((r) => r[r.length - 1]).sort((a, b) => a - b);
  const top = Math.max(...real, ends[Math.floor(ends.length * 0.985)] || 0), low = Math.min(...real, ends[Math.floor(ends.length * 0.015)] || 0);
  const seen = o.seen || {}, key = `${n}|${real[n]}`;
  let at = n, grown = tlStill() || seen.tlCloud === key ? 1 : 0, dots = null, still = null, size = '', w = 0, h = 0;
  seen.tlCloud = key;
  const X = (i) => (i / Math.max(1, n)) * w * TL_WIDE, Y = (v) => 16 + (1 - (v - low) / (top - low || 1)) * (h - 32);
  const draw = () => {
    w = box.clientWidth; h = box.clientHeight;
    if (!w || !h) return;
    const { ink, bg } = tlInk(box), now = `${w},${h},${ink}`;
    if (size !== now) {
      size = now;
      dots = tlCloudDots(flips, w, h, Y, n);
      tlPen(canvas, w, h);
      still = document.createElement('canvas');
      tlDrawDots(tlPen(still, w, h), dots, ink);
    }
    const g = canvas.getContext('2d'), edge = grown * w * 1.05;
    g.clearRect(0, 0, w, h);
    if (grown >= 1) g.drawImage(still, 0, 0, w, h);
    else tlDrawDots(g, dots, ink, (x) => { const p = tlClamp((edge - x) / (w * 0.22)); return p * (2 - p); });
    const last = Math.min(at, Math.floor(n * Math.min(1, edge / (w * TL_WIDE))));
    const line = (colour, width) => { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); for (let i = 0; i <= last; i++) g.lineTo(X(i), Y(real[i])); g.stroke(); };
    g.lineJoin = g.lineCap = 'round';
    line(bg, 9); line(ink, w < 600 ? 2.5 : 3);
    const x = X(last), y = Y(real[last]);
    for (const [colour, r] of [[bg, 11], [ink, 6]]) { g.fillStyle = colour; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    value.setText(money(Math.round(real[last] * 100) / 100));
    note.setText(at < n ? vbSay(`after ${last} ${last === 1 ? 'trade' : 'trades'} · ${vibeShortDate(last ? list[last - 1].date : list[0].date)}`, `sau ${last} lệnh · ${vibeShortDate(last ? list[last - 1].date : list[0].date)}`) : say.line);
    tag.toggleClass('tvj-tag-early', grown < 1); tag.toggleClass('tvj-tag-there', grown >= 1);
    // the tag stands clear of the line: above the highest point under it, else below the lowest
    const tw = tag.offsetWidth, th = tag.offsetHeight, left = tlClamp(x - tw / 2, 12, Math.max(12, w - tw - 12));
    let hi = y, lo = y;
    for (let i = 0; i <= last; i++) { const px = X(i); if (px < left - 8 || px > left + tw + 8) continue; hi = Math.min(hi, Y(real[i])); lo = Math.max(lo, Y(real[i])); }
    tag.style.transform = `translate(${left.toFixed(1)}px, ${(hi - th - 18 >= 0 ? hi - th - 18 : Math.min(h - th - 4, lo + 18)).toFixed(1)}px)`;
  };
  if (window.ResizeObserver) new ResizeObserver(() => draw()).observe(box);
  let from = 0;
  tlLoop((now) => {
    if (grown >= 1) { draw(); return false; }
    if (!box.isConnected && from) return false;
    const lift = typeof TVJ_INTRO_LIFT === 'number' ? TVJ_INTRO_LIFT : 0;
    if (now < lift) return true; // the intro is still over it
    if (!from) from = now;
    const p = Math.min(1, (now - from) / 1400);
    grown = p >= 1 ? 1 : 1 - (1 - p) ** 3;
    draw();
    return p < 1;
  });
  const point = (e) => { if (grown < 1) return; const r = canvas.getBoundingClientRect(); at = Math.round(tlClamp(((e.clientX - r.left) / (r.width * TL_WIDE)) * n, 1, n)); draw(); };
  canvas.addEventListener('pointermove', point);
  canvas.addEventListener('pointerdown', point);
  for (const off of ['pointerleave', 'pointercancel']) canvas.addEventListener(off, () => { at = n; draw(); });
  return { box, say, beat: flips.beat, n };
}
/** One quiet line saying what the line and the dots are. */
function tlLegend(parent, n) {
  const row = parent.createDiv({ cls: 'tl-key' });
  const mine = row.createSpan(); mine.createEl('i', { cls: 'is-line' }); mine.createSpan({ text: vbSay(`Your ${n} ${n === 1 ? 'trade' : 'trades'}`, `${n} lệnh của bạn`) });
  const flips = row.createSpan(); flips.createEl('i', { cls: 'is-dots' }); flips.createSpan({ text: vbSay('1,000 coin-flip runs, same size wins and losses', '1,000 lần chạy tung đồng xu, giữ cỡ từng lệnh') });
  return row;
}

/** Static: coin flips and no line through them, because nothing has been measured yet. Drawn about 14 times a second while it is on screen. */
function tlNoise(parent, cls = '') {
  const box = parent.createDiv({ cls: `tl-noise${cls ? ` ${cls}` : ''}`, attr: { 'aria-hidden': 'true' } }), canvas = box.createEl('canvas');
  let g = null, seen = true, last = 0, w = 0, h = 0;
  const frame = (now) => {
    if (box.clientWidth !== w || box.clientHeight !== h || !g) { w = box.clientWidth; h = box.clientHeight; if (!w || !h) return; g = tlPen(canvas, w, h); }
    const G = w < 600 ? 7 : 10, C = Math.ceil(w / G), R = Math.ceil(h / G), s = now / 1000;
    g.clearRect(0, 0, w, h);
    g.fillStyle = tlInk(box).ink;
    for (const [lo, hi, a] of [[0, 0.5, 0.2], [0.5, 1.01, 0.4]]) {
      g.beginPath();
      for (let x = 0; x < C; x++) {
        const wide = 0.07 + 0.36 * Math.sqrt((x + 0.5) / C); // it opens to the right, as chance does
        for (let y = 0; y < R; y++) {
          const d = ((y + 0.5) / R - 0.5) / wide, k = Math.exp(-d * d * 2.2) * (0.5 + 0.5 * Math.sin(s * (0.7 + tlChance(x * 53 + y) * 1.5) + tlChance(x + y * 409) * 6.3));
          if (tlChance(x * 131 + y * 7919) < 0.42 || k < 0.06 || k < lo || k >= hi) continue;
          tlDot(g, (x + 0.5) * G, (y + 0.5) * G, 0.5 + G * 0.33 * k);
        }
      }
      g.globalAlpha = a; g.fill();
    }
    g.globalAlpha = 1;
  };
  if (window.ResizeObserver) new ResizeObserver(() => frame(last)).observe(box);
  if (window.IntersectionObserver) new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(box);
  const still = tlStill();
  let first = true;
  tlLoop((now) => {
    if (!first && !box.isConnected) return false;
    if (first || (seen && !document.hidden && now - last > 70)) { first = false; last = now; frame(now); }
    return !still;
  });
  return box;
}
/** An empty screen's box in this theme: the static over its words. Other themes keep their icon. */
function tlEmpty(el) {
  if (!tlOn() || !el || !el.prepend || el.querySelector(':scope > .tl-noise')) return;
  el.addClass('tl-empty');
  el.prepend(tlNoise(el));
}

/** A pile of dots, `per` to a row, one dot for each of n (the short row on top). Cells are --tl-c wide (styles.css). */
function tlPile(parent, n, per, cls = '', aria = '') {
  const pile = parent.createDiv({ cls: `tl-pile ${cls}`, attr: aria ? { role: 'img', 'aria-label': aria } : { 'aria-hidden': 'true' } });
  const rows = Math.floor(n / per), rest = n % per;
  if (rest) pile.createSpan({ attr: { style: `--w:${rest};--h:1` } });
  if (rows) pile.createSpan({ attr: { style: `--w:${per};--h:${rows}` } });
  return pile;
}
/** The words of a headline, each rising out of its own mask (once: a redraw brings them in still). */
function tlHeadline(parent, text, moves) {
  const h = parent.createDiv({ cls: `tl-h1${moves ? ' is-in' : ''}`, attr: { role: 'heading', 'aria-level': '1' } });
  if (typeof TVJ_INTRO_LIFT === 'number' && moves) h.style.setProperty('--tl-wait', `${Math.max(0, Math.round(TVJ_INTRO_LIFT - performance.now()))}ms`);
  text.split(' ').forEach((word, i) => { if (i) h.appendText(' '); h.createSpan({ cls: 'tl-mask' }).createSpan({ cls: 'tl-word', text: word, attr: { style: `--i:${i}` } }); });
  return h;
}
const tlButton = (parent, label, run, main) => { const b = parent.createEl('button', { cls: `tl-btn${main ? ' is-main' : ''}`, text: label, attr: { type: 'button' } }); b.addEventListener('click', run); return b; };
const tlLink = (parent, label, run) => { const b = parent.createEl('button', { cls: 'tl-link', text: label, attr: { type: 'button' } }); b.addEventListener('click', run); return b; };
const tlPart = (parent, title, cls = '') => { const s = parent.createDiv({ cls: `tl-part ${cls}` }); if (title) s.createDiv({ cls: 'tl-h2', text: title, attr: { role: 'heading', 'aria-level': '2' } }); return s; };

/** The home page: your curve through the coin flips, what that says in one line, the money, four checks, the week and the last trades. */
function renderTrueLabHome(view, root, allItems, groups) {
  const { plugin, app } = view, allTrades = allItems.map((x) => x.trade);
  const picked = new Set(filterScope(filterPeriod(allTrades, view.period), view.accountScope, groups));
  const items = allItems.filter((x) => picked.has(x.trade)), trades = items.map((x) => x.trade), n = trades.length, today = isoDay(new Date());
  const shell = root.createDiv({ cls: `tl-home${n ? '' : ' is-blank'}` });
  const openNew = () => new NewTradeModal(app, plugin).open();
  const filters = (parent) => {
    const bar = parent.createDiv({ cls: 'tl-filters' });
    plugin.scopeSelect(bar, allTrades, groups, view.accountScope, (v) => { view.accountScope = v; softRender(view); }, { onAdd: (name) => { view.accountScope = `account:${name}`; softRender(view); } });
    plugin.periodSelect(bar, allTrades, view.period, (v) => { view.period = v; softRender(view); });
  };
  const moves = !tlStill() && view.tlSaid !== `${n}`;
  view.tlSaid = `${n}`;

  if (!n) { // nothing to measure: static, what is missing, and the one thing to press
    tlNoise(shell, 'is-hero');
    if (allItems.length) filters(shell.createDiv({ cls: 'tl-under' }));
    tlHeadline(shell, allItems.length ? tx('No trades in this view') : vbSay('Nothing to measure yet', 'Chưa có gì để đo'), moves);
    const first = shell.createDiv({ cls: 'tl-answer' });
    first.createDiv({ cls: 'tl-say' }).createDiv({ cls: 'tl-lede', text: tx('Log your first trade, or import them from your platform.') });
    const act = first.createDiv({ cls: 'tl-acts' });
    tlButton(act, tx('New trade'), openNew, true);
    tlButton(act, tx('Import trades'), () => new ImportCsvModal(app, plugin).open());
    return true;
  }

  const s = computeStats(trades), cash = (v) => money(Math.round(v * 100) / 100), winR = avgWinR(trades);
  const from = new Date(); from.setDate(from.getDate() - 6);
  const week = trades.filter((t) => t.date >= isoDay(from)), weekSum = sumPnl(week);
  const rules = typeof rulesKeptStats === 'function' ? rulesKeptStats(trades) : null, kept = rules && rules.total ? Math.round((rules.kept / rules.total) * 100) : null;
  const waiting = plugin.getTrades(null, true).filter((x) => !x.trade.reviewed).length;

  const { say, beat } = tlCloud(shell, trades, { seen: view, cls: 'is-hero' });
  const under = shell.createDiv({ cls: 'tl-under' });
  tlLegend(under, n);
  filters(under);
  tlHeadline(shell, say.head, moves);
  const answer = shell.createDiv({ cls: 'tl-answer' }), words = answer.createDiv({ cls: 'tl-say' });
  words.createDiv({ cls: 'tl-lede', text: `${say.line}. ${vbSay('It describes what happened, not what comes next.', 'Đây là chuyện đã qua, không phải dự báo.')}` });
  const sum1 = words.createDiv({ cls: 'tl-sum' });
  vibeFitFigure(sum1.createSpan({ cls: `tl-total tvj-lq-money ${vibeTone(s.net)}`, text: cash(s.net) }));
  const small = sum1.createSpan({ cls: 'tl-total-note' });
  small.createSpan({ text: vbSay('in all', 'tổng cộng') });
  if (week.length) { small.appendText(', '); small.createSpan({ cls: `tvj-lq-money ${vibeTone(weekSum)}`, text: `${weekSum > 0 ? '+' : ''}${cash(weekSum)}` }); small.appendText(` ${tx('in 7 days')}`); }
  const acts = answer.createDiv({ cls: 'tl-acts' });
  tlButton(acts, tx('New trade'), openNew, true);
  tlButton(acts, tx('Start pre-market plan'), () => new DayReviewModal(app, plugin, today, plugin.todayScope(), 'plan').open());

  // four checks: filled is yes, an outline is not sure yet, red is no
  const checks = shell.createDiv({ cls: 'tl-checks' });
  const check = (state, ask, reply, run) => {
    const b = checks.createEl('button', { cls: `tl-check is-${state}`, attr: { type: 'button' } });
    setIcon(b.createSpan({ cls: 'tl-lamp', attr: { 'aria-hidden': 'true' } }), state === 'yes' ? 'check' : state === 'no' ? 'x' : 'minus');
    const t = b.createSpan({ cls: 'tl-check-words' });
    t.createSpan({ cls: 'tl-check-ask', text: ask });
    t.createSpan({ cls: 'tl-check-say', text: reply });
    b.addEventListener('click', run);
  };
  const few = n < TL_ENOUGH, times = Math.round(beat * 100);
  check(few ? 'maybe' : 'yes', vbSay('Enough trades?', 'Đủ lệnh chưa?'), few ? vbSay(`${n} so far, ${TL_ENOUGH} is the least`, `${n} lệnh, cần ít nhất ${TL_ENOUGH}`) : `${n} ${tx('trades')}`, () => plugin.openView(JOURNAL_VIEW_TYPE));
  check(few ? 'maybe' : beat <= 0.05 ? 'yes' : beat >= 0.95 ? 'no' : 'maybe', vbSay('Better than luck?', 'Hơn may rủi?'), few ? vbSay('Can’t tell yet', 'Chưa thể biết') : vbSay(`Chance does this ${times < 1 ? 'under 1' : times} in 100`, `May rủi được vậy ${times < 1 ? 'dưới 1' : times}/100 lần`), () => plugin.openDashboardTab('analytics'));
  check(kept === null ? 'maybe' : kept >= 80 ? 'yes' : kept >= 50 ? 'maybe' : 'no', vbSay('Rules kept?', 'Giữ đúng quy tắc?'), kept === null ? vbSay('No rules marked yet', 'Chưa đánh dấu quy tắc') : vbSay(`${kept}% of them`, `${kept}% quy tắc`), () => plugin.openView(LOGIC_VIEW_TYPE));
  check(waiting ? 'maybe' : 'yes', vbSay('All reviewed?', 'Đã xem lại hết?'), waiting ? vbSay(`${waiting} waiting`, `Còn ${waiting} lệnh`) : vbSay('Nothing waiting', 'Không còn lệnh nào'), () => (waiting ? new PendingTradeSuggest(app, plugin).open() : plugin.openView(JOURNAL_VIEW_TYPE)));

  const two = shell.createDiv({ cls: 'tl-two' });
  const wk = tlPart(two, tx('This week')), days = weekPnl(trades, today), most = Math.max(1, ...days.map((d) => Math.abs(d.pnl)));
  tlColumns(wk, days.map((d) => ({ name: new Date(`${d.day}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'short' }), pnl: d.pnl, n: d.trades, on: d.day === today })), most);
  const last = tlPart(two, tx('Recent trades'));
  const rows = last.createDiv({ cls: 'tl-rows' });
  for (const item of items.slice().sort((a, b) => byTime(b.trade, a.trade)).slice(0, 6)) {
    const t = item.trade, p = netPnl(t), rr = rMultiple(t);
    const row = rows.createEl('button', { cls: 'tl-row', attr: { type: 'button' } });
    row.createSpan({ cls: 'tl-row-date', text: vibeShortDate(t.date) });
    const what = row.createSpan({ cls: 'tl-row-what' });
    what.createEl('b', { text: t.symbol || '—' });
    what.appendText(` ${tx(String(t.direction || '').toLowerCase() === 'short' ? 'Short' : 'Long')}`);
    row.createSpan({ cls: 'tl-row-r', text: rr === null || !Number.isFinite(rr) ? '' : `${rr > 0 ? '+' : rr < 0 ? '−' : ''}${Math.abs(rr).toFixed(1)}R` });
    row.createSpan({ cls: `tl-row-pnl tvj-lq-money ${vibeTone(p)}`, text: cash(p) });
    if (item.file) row.addEventListener('click', () => plugin.openInSide(item.file));
  }
  tlLink(last, vbSay('All trades', 'Tất cả lệnh'), () => plugin.openView(JOURNAL_VIEW_TYPE));

  const facts = shell.createDiv({ cls: 'tl-facts' });
  const pf = s.profitFactor === null ? (s.wins ? '∞' : '—') : s.profitFactor.toFixed(2);
  for (const [k, v, sub, cls] of [
    [tx('Win rate'), `${Math.round(s.winRate)}%`, vbSay(`${s.wins} won, ${s.losses} lost`, `${s.wins} thắng, ${s.losses} thua`)],
    [tx('Avg win RR'), winR === null ? '—' : `${winR.toFixed(2)}R`, vbSay('what a win brings', 'mỗi lệnh thắng')],
    [tx('Profit factor'), pf, vbSay(`won for each ${MONEY_FX.symbol}1 lost`, `lãi trên mỗi ${MONEY_FX.symbol}1 lỗ`)],
    [tx('Max drawdown'), s.maxDrawdown ? cash(-s.maxDrawdown) : '—', vbSay('from the highest point', 'tính từ đỉnh'), 'tvj-lq-money'],
  ]) {
    const f = facts.createDiv({ cls: 'tl-fact' });
    f.createSpan({ cls: 'tl-fact-k', text: k });
    vibeFitFigure(f.createSpan({ cls: `tl-fact-v ${cls || ''}`, text: v }));
    f.createSpan({ cls: 'tl-fact-s', text: sub });
  }
  return true;
}
/** Money by day as piles of dots around a middle line: up is won, down is lost, and the tallest pile is the biggest day. */
function tlColumns(parent, cols, most) {
  const TALL = 8, PER = 4, grid = parent.createDiv({ cls: 'tl-cols', attr: { style: `--n:${cols.length}` } });
  const some = (up) => cols.some((c) => (up ? c.pnl > 0 : c.pnl < 0));
  for (const c of cols) {
    const col = grid.createDiv({ cls: `tl-col${c.on ? ' is-now' : ''}` });
    const dots = c.n && c.pnl ? Math.max(PER, Math.round((Math.abs(c.pnl) / most) * TALL) * PER) : 0;
    if (some(true)) { const up = col.createDiv({ cls: 'tl-col-up' }); if (c.pnl > 0) tlPile(up, dots, PER, 'is-up'); }
    col.createDiv({ cls: 'tl-col-name', text: c.name });
    if (some(false)) { const down = col.createDiv({ cls: 'tl-col-down' }); if (c.pnl < 0) tlPile(down, dots, PER, 'is-down'); }
    col.createDiv({ cls: `tl-col-pnl tvj-lq-money ${c.n ? vibeTone(c.pnl) : ''}`, text: c.n ? tlShort(c.pnl) : '—' });
  }
  return grid;
}
const tlShort = (v) => moneyShort(v, { from: 10000, fine: Infinity });

// ---------- how it moves ----------
/** One dot travels to the word you chose, on any row of tabs and on the bar. The dot is each word's own ::before; the new one starts where the old one was. */
function tlWatch(plugin, nav) {
  for (const word of nav.querySelectorAll('.tvj-nav-label')) word.dataset.t = word.textContent; // room for the bold word, so nothing beside it moves
  if (plugin.tlWatching || !plugin.registerDomEvent) return;
  plugin.tlWatching = true;
  const HERE = '.vk-tab.is-active, .tvj-nav-item.is-active:not(.tvj-nav-logo)';
  plugin.registerDomEvent(document, 'click', (e) => {
    if (!tlOn() || tlStill()) return;
    const hit = e.target && e.target.closest && e.target.closest('.vk-tab, .tvj-nav-item'), row = hit && hit.parentElement, old = row && row.querySelector(HERE);
    if (!old || old === hit) return;
    const a = old.getBoundingClientRect(), name = hit.textContent, kind = hit.classList.contains('vk-tab') ? '.vk-tab' : '.tvj-nav-item';
    let tries = 0;
    const land = () => {
      const now = [...document.querySelectorAll(`${kind}.is-active`)].find((el) => el.textContent === name && el.offsetParent);
      if (!now) return tries++ < 40;
      const b = now.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) > 1400 || Math.abs(dy) > 12) return false;
      try { now.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: `translate(${dx / 2}px, ${dy / 2}px) scaleX(${1 + Math.min(4, Math.abs(dx) / 45)})`, offset: 0.35 }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(0.19, 1, 0.22, 1)', pseudoElement: '::before' }); } catch { /* an older Chromium: the dot is simply there */ }
      return false;
    };
    tlLoop(land);
  }, true);
}

/** A sheet of dots over a box: they grow until they meet (open false), or shrink away (open true). `far(x, y)` 0..1 says which go first. */
function tlSheet(canvas, w, h, colour) {
  const g = tlPen(canvas, w, h), G = Math.round(tlClamp(w / 46, 18, 34)), C = Math.ceil(w / G), R = Math.ceil(h / G), full = G * 0.74;
  g.fillStyle = colour;
  return (k, far, open) => {
    g.clearRect(0, 0, w, h);
    if (open ? k <= 0 : k >= 1) { g.fillRect(0, 0, w, h); return; }
    g.beginPath();
    for (let x = 0; x < C; x++) for (let y = 0; y < R; y++) {
      const p = tlSoft(tlClamp((k * 1.6 - far((x + 0.5) / C, (y + 0.5) / R)) / 0.6)), r = full * (open ? 1 - p : p);
      if (r > 0.3) tlDot(g, (x + 0.5) * G, (y + 0.5) * G, r);
    }
    g.fill();
  };
}
const tlRun = (ms, draw, over) => new Promise((done) => {
  const t0 = performance.now();
  let ended = false;
  const end = () => { if (ended) return; ended = true; draw(1); done(); };
  tlLoop((now) => { if (ended) return false; const k = (now - t0) / ms; if (k >= 1 || (over && over())) { end(); return false; } draw(Math.max(0, k)); return true; });
  window.setTimeout(end, ms + 120); // a hidden window draws no frames: the sheet still goes
});
let tlGoing = false;
/** Between two screens: the dots close over the page from where you pressed, the new screen is drawn under them, and they open again. A press ends it at once. */
async function tlGo(update) {
  const page = labPage(), rect = page && page.getBoundingClientRect();
  if (tlStill() || tlGoing || document.hidden || !rect || rect.width < 60 || document.getElementById('tvj-intro')) return labPlaceBase(update, 'still');
  tlGoing = true;
  const head = page.querySelector(':scope > .tvj-head'), bar = head && !document.body.classList.contains('is-phone') ? Math.max(0, head.getBoundingClientRect().bottom - rect.top) : 0;
  const w = rect.width, h = rect.height - bar, sheet = document.body.createEl('canvas', { cls: 'tl-sheet', attr: { 'aria-hidden': 'true' } });
  Object.assign(sheet.style, { left: `${rect.left}px`, top: `${rect.top + bar}px`, width: `${w}px`, height: `${h}px` });
  const press = typeof TVJ_PRESS !== 'undefined' && TVJ_PRESS && Date.now() - TVJ_PRESS.at < 800 && TVJ_PRESS.el && TVJ_PRESS.el.getBoundingClientRect ? TVJ_PRESS.el.getBoundingClientRect() : null;
  const px = press ? tlClamp((press.left + press.width / 2 - rect.left) / w) : 0.5, py = press ? tlClamp((press.top - rect.top - bar) / h) : 0;
  const reach = Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => Math.hypot((a - px) * w, (b - py) * h))), far = (x, y) => Math.hypot((x - px) * w, (y - py) * h) / reach;
  let skip = false;
  const hurry = () => { skip = true; };
  document.addEventListener('pointerdown', hurry, true);
  document.addEventListener('keydown', hurry, true);
  try {
    const paint = tlSheet(sheet, w, h, getComputedStyle(document.body).getPropertyValue('--tvj-bg').trim() || '#0d0d0d');
    await tlRun(230, (k) => paint(k, far, false), () => skip);
    const drawn = await labPlaceBase(update, 'still');
    await tlRun(40, () => {}); // a frame or two, so the new screen is painted under the sheet before it opens
    await tlRun(360, (k) => paint(k, far, true), () => skip);
    return drawn;
  } finally {
    sheet.remove();
    document.removeEventListener('pointerdown', hurry, true);
    document.removeEventListener('keydown', hurry, true);
    tlGoing = false;
  }
}

/** Where the name stands, as dots: how much of each cell its letters cover (0..1). */
function tlMarkGrid(w, h, G) {
  const C = Math.ceil(w / G), R = Math.ceil(h / G), c = document.createElement('canvas');
  c.width = C * 4; c.height = R * 4;
  const g = c.getContext('2d', { willReadFrequently: true });
  let px = 40;
  px *= (c.width * 0.84) / Math.max(1, drawBrand(g, 0, 0, px, '#fff', { theme: TL_THEME, measure: true }));
  drawBrand(g, c.width / 2, c.height / 2 + px * 0.4, px, '#fff', { theme: TL_THEME, align: 'center' });
  const a = g.getImageData(0, 0, c.width, c.height).data, out = new Float32Array(C * R);
  for (let x = 0; x < C; x++) for (let y = 0; y < R; y++) { let on = 0; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) on += a[((y * 4 + j) * c.width + x * 4 + i) * 4 + 3]; out[x * R + y] = on / 4080; }
  return { C, R, out };
}
/** The opening: a thousand coin flips, left to right, settle into the name; then the dots open onto the page. */
function tlIntro(root, plan, ctx, pal) {
  plan.lift = Math.round(plan.lift * 0.86); plan.exit = 560;
  const w = window.innerWidth || 390, h = window.innerHeight || 844, G = tlClamp(w / 150, 4, 9), bg = pal.bg || '#0d0d0d', ink = pal.text || '#f1f2f3';
  const canvas = introEl('canvas', 'tl-intro'), foot = introEl('div', 'tl-intro-foot');
  const left = introEl('span', '', String(ctx.dateText || '').toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase())), count = introEl('span', '', '0');
  foot.append(left, count); root.append(canvas, foot);
  const g = tlPen(canvas, w, h), t0 = performance.now();
  let mark = null, out = false;
  const fonts = document.fonts, ready = () => !fonts || !fonts.check || (fonts.check("400 40px 'TJ Inter Tight'") && fonts.check("700 40px 'TJ Inter Tight'"));
  const cells = (k, tick, gone) => {
    const { C, R, out: cover } = mark, sweep = tlClamp((k - 0.2) / 0.74) * 1.3;
    for (const lit of [0, 1]) {
      g.beginPath();
      for (let y = 0; y < R; y++) {
        const dy = (y + 0.5) / R - 0.5, band = Math.exp(-((dy / 0.17) ** 2));
        for (let x = 0; x < C; x++) {
          const at = (x + 0.5) / C, set = tlSoft(tlClamp((sweep - at) / 0.22)), on = cover[x * R + y];
          const flip = band > 0.04 && at < sweep + 0.35 && tlChance(x * 131 + y * 7919 + Math.floor(tick + tlChance(x * 31 + y) * 3) * 104729) > 0.5 ? band * tlClamp((sweep + 0.35 - at) / 0.3) : 0;
          const v = (on > 0.12 ? Math.sqrt(on) * set : 0) + flip * (1 - set) * 0.72, bright = on > 0.12 && set > 0.5 ? 1 : 0;
          if (v < 0.05 || bright !== lit) continue;
          tlDot(g, (x + 0.5) * G, (y + 0.5) * G, G * 0.5 * v * (gone ? gone(at) : 1));
        }
      }
      g.globalAlpha = lit ? 1 : 0.42; g.fill();
    }
    g.globalAlpha = 1;
  };
  const frame = (now) => {
    if (out || !root.isConnected) return false;
    if (!mark && (ready() || now - t0 > 500)) mark = tlMarkGrid(w, h, G);
    const k = tlClamp((now - t0) / (plan.lift * 0.88));
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = ink;
    if (mark) cells(k, (now - t0) / 120);
    count.textContent = vbSay(`${Math.round(k * TL_RUNS).toLocaleString('en-US')} of 1,000 coin-flip runs`, `${Math.round(k * TL_RUNS).toLocaleString('en-US')} / 1,000 lần chạy tung đồng xu`);
    return true;
  };
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  tlLoop(frame);
  return {
    exit(ms) {
      out = true;
      root.classList.add('tvj-intro-bare');
      if (!mark) mark = tlMarkGrid(w, h, G);
      introAnim(foot, [{ opacity: 1 }, { opacity: 0 }], { duration: ms * 0.4, easing: 'ease-out' });
      const paint = tlSheet(canvas, w, h, bg), far = (x, y) => x * 0.8 + (1 - y) * 0.2;
      tlRun(ms, (k) => { paint(k, far, true); if (k < 1) { g.fillStyle = ink; cells(1, 0, (at) => 1 - tlSoft(tlClamp((k * 1.7 - at) / 0.4))); g.fillStyle = bg; } });
    },
  };
}
