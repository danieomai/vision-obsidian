// ---------- the joint plan: order flow and options read together, the way The Range lessons do ----------
// Pure: no DOM, no network. fpPlan(ctx) -> what kind of day it is (Model 01, 02 or 03), what the options and the flow each
// say, the zones where levels meet, and the scenarios with what has to be seen first, where each is wrong and where it
// points. Options say how far a day can move; order flow and the reaction at a level say which way. The thresholds are the
// lessons' own (NQ); ES uses the same share of its price. It is a checklist, not a tested edge: no sizes, no orders.
// Four rules come from elsewhere and are marked so: the return to value (Pavlovic), large orders that end up trapped
// (Pavlovic, chaser_nq), the daily profiles and the three-step entry at a level (Cabatrades), and the 30-minute breakout
// (Andrea Cimi), the only one a backtest gave a small edge.

/** Per contract: how wide a level is (points), the gap that still counts as small, the profile's row in ticks, a large order. */
const FP_SET = { NQ: { tol: 15, gap: 70, row: 20, big: 30, etf: 'QQQ', mate: 'ES' }, ES: { tol: 4, gap: 19, row: 4, big: 60, etf: 'SPY', mate: 'NQ' } };
const fpHm = (s) => String(s || '').slice(11, 16);
const fpNum = (x) => typeof x === 'number' && Number.isFinite(x);
const fpTick = (x) => Math.round(x * 4) / 4;

/** Which session a snapshot is in: 'rth' only when the regular session belongs to the running trade day. Overnight the feed still sends
 *  yesterday's, and its VWAP and value area say nothing about the price now. */
function ofSessionKind(snap) {
  const r = snap && snap.rth, e = snap && snap.eth;
  if (!r || !(r.bars > 1) || !r.start_ny) return 'eth';
  return !e || !e.start_ny || r.start_ny > e.start_ny ? 'rth' : 'eth';
}
/** The finished regular sessions of the levels answer, oldest first. While the regular session runs, the last day is still moving and is left out. */
function ofDone(levels, kind) {
  const days = (levels && levels.days) || [], now = kind === 'rth' && days.length ? days[days.length - 1].trade_date : '';
  return days.filter((d) => d.rth && d.trade_date !== now);
}
/** The last finished regular session before the one running: { date, o, h, l, c, poc, vah, val } or null. */
function ofPrevDay(levels, kind) {
  const done = ofDone(levels, kind), at = done[done.length - 1];
  return at ? { date: at.trade_date, ...at.rth } : null;
}
/** VWAP and one standard deviation from minute bars, on (high + low + close) / 3; null without volume. */
function ofBands(bars) {
  let v = 0, m = 0, q = 0;
  for (const b of bars || []) { const p = (b.high + b.low + b.close) / 3; v += b.volume; m += p * b.volume; }
  if (!v || bars.length < 5) return null;
  m /= v;
  for (const b of bars) { const p = (b.high + b.low + b.close) / 3; q += b.volume * (p - m) * (p - m); }
  const sd = Math.sqrt(q / v);
  return sd > 0 ? { vwap: m, sd } : null;
}
/** VWAP and its deviation minute by minute, for the chart: [{ t, vwap, sd }] from the tenth minute on, about 200 points at most. */
function ofBandPath(bars, max = 200) {
  let v = 0, m = 0, q = 0;
  const out = [], step = Math.max(1, Math.ceil((bars || []).length / max));
  (bars || []).forEach((b, i) => {
    const p = (b.high + b.low + b.close) / 3;
    v += b.volume; m += p * b.volume; q += p * p * b.volume;
    if (v && i >= 9 && (i % step === 0 || i === bars.length - 1)) out.push({ t: b.t, vwap: m / v, sd: Math.sqrt(Math.max(0, q / v - (m / v) * (m / v))) });
  });
  return out;
}
/** The average true range of the last 14 finished regular sessions, in points; null with fewer than 5. */
function ofAtr(levels, kind, n = 14) {
  const days = ofDone(levels, kind).map((d) => d.rth), tr = [];
  for (let i = 1; i < days.length; i++) tr.push(Math.max(days[i].h - days[i].l, Math.abs(days[i].h - days[i - 1].c), Math.abs(days[i].l - days[i - 1].c)));
  const last = tr.slice(-n);
  return last.length >= 5 ? last.reduce((a, b) => a + b, 0) / last.length : null;
}
/** The value area of [price, volume] rows (any order): 70% of the volume grown out from the POC. */
function ofValue(rows, step) {
  const r = (rows || []).filter((x) => x[1] > 0).sort((a, b) => a[0] - b[0]);
  if (r.length < 3) return null;
  let p = 0; r.forEach((x, i) => { if (x[1] > r[p][1]) p = i; });
  const want = r.reduce((n, x) => n + x[1], 0) * 0.7;
  let lo = p, hi = p, got = r[p][1];
  while (got < want && (lo > 0 || hi < r.length - 1)) {
    const up = hi < r.length - 1 ? r[hi + 1][1] : -1, down = lo > 0 ? r[lo - 1][1] : -1;
    if (up >= down) got += r[++hi][1]; else got += r[--lo][1];
  }
  return { poc: r[p][0] + step / 2, vah: r[hi][0] + step, val: r[lo][0] };
}
/** Footprint bars added up by price: [[price, volume]]. */
function ofFootRows(bars) {
  const by = new Map();
  for (const b of bars || []) for (const [p, sold, bought] of b.levels || []) by.set(p, (by.get(p) || 0) + sold + bought);
  return [...by];
}
/** The POCs of past regular sessions that price has not traded through since: [{ date, price }], newest first. */
function ofNaked(levels, skip) {
  const days = (levels && levels.days) || [], out = [];
  days.forEach((d, i) => {
    if (!d.rth || d.trade_date === skip) return;
    const p = d.rth.poc, later = days.slice(i + 1);
    if (later.length && later.every((x) => !x.eth || p > x.eth.h || p < x.eth.l)) out.unshift({ date: d.trade_date, price: p });
  });
  return out;
}
/** From a finished profile: its largest one-sided price that is not the POC (the delta print), and its ledges, the edges where volume at
 *  least halves (one above the POC, one below). Rows are [low edge, sold, bought], high to low. */
function ofStructure(prof) {
  const rows = (prof && prof.profile) || [], step = ((prof && prof.row_ticks) || 1) * ((prof && prof.tick) || 0.25);
  if (rows.length < 8) return { print: null, top: null, bottom: null };
  const vol = rows.map((r) => r[1] + r[2]), max = Math.max(...vol), avg = (a) => a.reduce((n, x) => n + x, 0) / a.length;
  let print = null, top = null, bottom = null;
  rows.forEach((r, i) => {
    const delta = r[2] - r[1];
    if (Math.abs(r[0] + step / 2 - prof.poc) > step && (!print || Math.abs(delta) > Math.abs(print.delta))) print = { price: r[0] + step / 2, delta };
    if (i < 3 || i > rows.length - 3) return;
    const above = avg(vol.slice(i - 3, i)), below = avg(vol.slice(i, i + 3)), edge = r[0] + step;
    if (edge > prof.poc && below >= max * 0.4 && below / Math.max(1, above) >= 2 && (!top || below / Math.max(1, above) > top.k)) top = { price: edge, k: below / Math.max(1, above) };
    if (edge < prof.poc && above >= max * 0.4 && above / Math.max(1, below) >= 2 && (!bottom || above / Math.max(1, below) > bottom.k)) bottom = { price: edge, k: above / Math.max(1, below) };
  });
  return { print, top, bottom };
}
/** Large orders with what price did five minutes later, in points in the order's own direction (null while that is still open). */
function ofPaid(big, bars) {
  const at = new Map((bars || []).slice(0, -1).map((b) => [b.t, b])); // the newest minute is still trading
  return (big || []).map((r) => { const b = at.get(Math.floor(r.t / 60) * 60 + 300); return { ...r, after: b ? fpTick((b.close - r.avg_price) * (r.side === 'buy' ? 1 : -1)) : null }; });
}
/** A new session high on less buying than the one before it ('high'), or a new low on less selling ('low'); '' for neither. */
function ofDiverge(bars, win = 30) {
  if (!bars || bars.length < win + 15) return '';
  const old = bars.slice(0, -win), now = bars.slice(-win), top = (a) => a.reduce((x, b) => (b.high > x.high ? b : x)), low = (a) => a.reduce((x, b) => (b.low < x.low ? b : x));
  const h0 = top(old), h1 = top(now), l0 = low(old), l1 = low(now);
  const high = h1.high > h0.high && h1.cvd < h0.cvd ? h1.t : 0, dip = l1.low < l0.low && l1.cvd > l0.cvd ? l1.t : 0;
  return high > dip ? 'high' : dip ? 'low' : '';
}
/** Whether price has left an edge, on 5-minute closes: 'no', 'broke' (closed beyond it), 'held' (got further off than a level is wide, came back to it and
 *  stayed out) or 'failed' (closed back). Price has to have closed on the near side first: a session that starts beyond the edge has not broken it. */
function ofBreak(bars, edge, up, tol) {
  const list = bars || [], k = up ? 1 : -1, slot = (b) => Math.floor(b.t / 300);
  let state = 'no', inside = false, out = false, off = false, back = false;
  list.forEach((b, i) => {
    const beyond = (b.close - edge) * k > 0;
    out = out || beyond;
    if (off && state === 'broke' && ((up ? b.low : b.high) - edge) * k <= tol / 2) back = true;
    if (out && ((up ? b.high : b.low) - edge) * k > tol) off = true;
    if (i + 1 < list.length ? slot(list[i + 1]) === slot(b) : Math.floor(b.t / 60) % 5 !== 4) return; // its five minutes are not over
    if (!beyond) { inside = true; out = off = back = false; if (state !== 'no') state = 'failed'; } else if (state === 'no' || state === 'failed') { if (inside) state = 'broke'; } else if (back) state = 'held';
  });
  return state;
}

/** The first 30 minutes as a breakout (Cimi's rule, long only): { hi, lo, entry, target, end } or null before 10:00. `entry` is the first
 *  5-minute close above the range until an hour before the close, `target` one range-low risk above it, `end` 'target' or 'stop' once price got there. */
function ofOpenRange(bars) {
  const half = (bars || []).filter((b) => fpHm(b.time_ny) >= '09:30' && fpHm(b.time_ny) < '10:00'), close = tvCloseAt(half.length ? half[0].time_ny : '');
  const rest = (bars || []).filter((b) => fpHm(b.time_ny) >= '10:00' && fpHm(b.time_ny) < close);
  if (half.length < 25 || !rest.length) return null;
  const out = { hi: Math.max(...half.map((b) => b.high)), lo: Math.min(...half.map((b) => b.low)), entry: null, target: null, end: '' };
  for (const b of rest) {
    if (out.entry === null) { if (fpHm(b.time_ny) < tvHmLess(close, 60) && Math.floor(b.t / 60) % 5 === 4 && b.close > out.hi) { out.entry = b.close; out.target = b.close * 2 - out.lo; } continue; }
    if (b.low <= out.lo) out.end = 'stop'; else if (b.high >= out.target) out.end = 'target'; // a minute that touched both counts as the stop
    if (out.end) break;
  }
  return out;
}
/** The daily profiles side by side: { steps, dir, shape, lean } or null without two days. `steps` are the POC's moves from day to day ('up', 'down', or
 *  'same' within a quarter of the value area), `dir` where they mostly went, `shape` what yesterday left: 'P' (value high in the range), 'b' (low) or 'D'.
 *  `lean` is what they expect of today: a P up, a b down, a D whatever the steps say. */
function ofDays(levels, kind, n = 5) {
  const d = ofDone(levels, kind).slice(-n).map((x) => x.rth).filter((x) => x.vah > x.val && x.h > x.l), y = d[d.length - 1];
  if (d.length < 2) return null;
  const steps = d.slice(1).map((b, i) => { const a = d[i], by = b.poc - a.poc; return Math.abs(by) < Math.max(a.vah - a.val, b.vah - b.val) / 4 ? 'same' : by > 0 ? 'up' : 'down'; });
  const net = steps.reduce((k, x) => k + (x === 'up' ? 1 : x === 'down' ? -1 : 0), 0), dir = net >= 2 ? 'up' : net <= -2 ? 'down' : '';
  const mid = ((y.vah + y.val) / 2 - y.l) / (y.h - y.l), shape = mid >= 0.6 ? 'P' : mid <= 0.4 ? 'b' : 'D';
  return { steps, dir, shape, lean: shape === 'P' ? 'up' : shape === 'b' ? 'down' : dir };
}
/** The prices both yesterday's value and the overnight's accepted, and the edges around both: { lo, hi, low, high }; lo and hi are null when they share none. */
function ofOverlap(prev, ovn) {
  if (!prev || !ovn || !(prev.vah > prev.val) || !(ovn.vah > ovn.val)) return null;
  const lo = Math.max(prev.val, ovn.val), hi = Math.min(prev.vah, ovn.vah), some = hi > lo;
  return { lo: some ? lo : null, hi: some ? hi : null, low: Math.min(prev.val, ovn.val), high: Math.max(prev.vah, ovn.vah) };
}
/** Cabatrades' three steps at a level, on finished minutes: big prints hit into it, price cannot get past it so the dip is only a wick, then the next
 *  minute closes away with the other side's prints in its body. A print is one side's large orders of one second. His figures are for NQ.
 *  `marks`: [{ name, price }], where price may be a list with one per minute (VWAP). Returns the reads still standing, newest first:
 *  [{ side, name, price, effort, state: 'absorbed' | 'accepted' | 'refused', stop, entry }]. One is gone once price trades beyond its wick. */
const FP_TAPE = { print: 40, effort: 150, past: 5, before: 10, win: 30 };
function ofTape(bars, big, marks, set = FP_TAPE) {
  const done = (bars || []).slice(0, -1), sec = new Map(), out = [];
  for (const r of big || []) { const k = `${Math.floor(r.t)}${r.side}`, p = sec.get(k) || { t: Math.floor(r.t), side: r.side, size: 0, sum: 0 }; p.size += r.size; p.sum += r.size * r.avg_price; sec.set(k, p); }
  const prints = [...sec.values()].map((p) => ({ ...p, price: p.sum / p.size }));
  const hit = (b, side, lo, hi) => { // contracts one side did there in that minute; 0 when none of it was a real print
    const at = prints.filter((p) => p.side === side && p.t >= b.t && p.t < b.t + 60 && p.price >= lo && p.price <= hi);
    return at.some((p) => p.size >= set.print) ? at.reduce((n, p) => n + p.size, 0) : 0;
  };
  for (let i = done.length - 1; i >= Math.max(1, done.length - set.win); i--) {
    const b = done[i], next = done[i + 1];
    for (const m of marks) for (const up of [true, false]) {
      const p = Array.isArray(m.price) ? m.price[i] : m.price, k = up ? 1 : -1, tip = up ? b.low : b.high, body = up ? Math.min(b.open, b.close) : Math.max(b.open, b.close), past = (p - tip) * k;
      if (!fpNum(p) || past < 0 || past > set.past || (body - p) * k <= 0 || (done[i - 1].close - p) * k <= 0) continue;
      if (done.slice(i + 1).some((x) => ((up ? x.low : x.high) - tip) * k < 0)) continue;
      const effort = up ? hit(b, 'sell', p - set.past, p + set.before) : hit(b, 'buy', p - set.before, p + set.past);
      if (effort < set.effort) continue;
      const took = next && (next.close - next.open) * k > 0 && (next.close - b.close) * k > 0 && hit(next, up ? 'buy' : 'sell', Math.min(next.open, next.close), Math.max(next.open, next.close)) >= set.print;
      out.push({ side: up ? 'up' : 'down', name: m.name, price: fpTick(p), effort, state: !next ? 'absorbed' : took ? 'accepted' : 'refused', stop: tip, entry: took ? next.close : null });
    }
  }
  return out;
}
/** Where one side's large orders piled up: [{ side, price, size }], the two biggest. A pile is one-sided by two thirds and three large orders deep. */
function ofPiles(big, set) {
  const by = new Map();
  for (const r of big || []) { if (r.size < set.big) continue; const k = Math.floor(r.avg_price / set.tol), p = by.get(k) || { buy: 0, sell: 0, sum: 0 }; p[r.side === 'buy' ? 'buy' : 'sell'] += r.size; p.sum += r.size * r.avg_price; by.set(k, p); }
  return [...by.values()].map((p) => ({ side: p.buy > p.sell ? 'buy' : 'sell', price: p.sum / (p.buy + p.sell), size: p.buy + p.sell, share: Math.max(p.buy, p.sell) / (p.buy + p.sell) }))
    .filter((p) => p.share >= 2 / 3 && p.size >= set.big * 3).sort((a, b) => b.size - a.size).slice(0, 2);
}

// a level's own name in the options answer -> the name the lessons use
const FP_NAMES = { 'Long gamma': 'Hau pin', 'Short gamma': 'Hau accelerator' };
const FP_OPTIONS = ['Zero gamma', 'Call wall', 'Put wall', 'Gamma call', 'Gamma put', 'Magnet', 'Long gamma', 'Short gamma', 'Hau flip'];

/** Every level the plan knows: [{ name, price, layer }]. Layers are the lessons' (a zone counts when at least two meet): options, profile, vwap, session, and orders for piles of large trades. */
function fpLevels(ctx) {
  const { prev, bands, session: s, ib30, levels, structure: st, book, kind } = ctx, out = [];
  const add = (layer, name, price) => { if (fpNum(price) && price > 0) out.push({ layer, name, price }); };
  for (const l of (book && book.levels) || []) if (FP_OPTIONS.includes(l.name) && l.future) add('options', FP_NAMES[l.name] || l.name, l.future);
  if (prev) { add('profile', 'Yesterday value high', prev.vah); add('profile', 'Yesterday value low', prev.val); add('profile', 'Yesterday POC', prev.poc); }
  for (const n of ofNaked(levels, prev && prev.date).slice(0, 6)) add('profile', 'Naked POC', n.price);
  const weeks = (levels && levels.weeks) || [], week = weeks[weeks.length - 2];
  if (week) { add('profile', 'Last week value high', week.vah); add('profile', 'Last week value low', week.val); add('profile', 'Last week POC', week.poc); }
  if (st && st.top) add('profile', 'Ledge', st.top.price);
  if (st && st.bottom) add('profile', 'Ledge', st.bottom.price);
  if (st && st.print) add('profile', 'Delta print', st.print.price);
  if (ib30) { add('profile', 'First 30 min value high', ib30.vah); add('profile', 'First 30 min value low', ib30.val); }
  if (bands) for (const [name, k] of [['VWAP', 0], ['VWAP +1σ', 1], ['VWAP −1σ', -1], ['VWAP +2σ', 2], ['VWAP −2σ', -2]]) if (!k || bands.sd >= ctx.tol) add('vwap', name, bands.vwap + k * bands.sd); // closer together than a zone is wide they are all just VWAP
  if (prev) { add('session', 'Yesterday high', prev.h); add('session', 'Yesterday low', prev.l); add('session', 'Yesterday close', prev.c); }
  const days = (levels && levels.days) || [], o = (days[days.length - 1] || {}).ovn;
  if (o) { add('session', 'Overnight high', o.h); add('session', 'Overnight low', o.l); add('session', 'Overnight value high', o.vah); add('session', 'Overnight value low', o.val); }
  for (const p of ofPiles(ctx.big, ctx.set)) add('orders', p.side === 'buy' ? 'Large buys' : 'Large sells', p.price);
  if (kind === 'rth' && s && fpHm(ctx.now) >= '10:30') { add('session', 'First hour high', s.ib_high); add('session', 'First hour low', s.ib_low); }
  return out;
}
/** Levels joined into zones, low to high: [{ lo, hi, mid, names, layers }]. A zone is never wider than twice `tol`. */
function fpZones(levels, tol) {
  const out = [];
  for (const l of levels.slice().sort((a, b) => a.price - b.price)) {
    const z = out[out.length - 1];
    if (z && l.price - z.hi <= tol && l.price - z.lo <= tol * 2) { z.hi = l.price; if (!z.names.includes(l.name)) z.names.push(l.name); if (!z.layers.includes(l.layer)) z.layers.push(l.layer); } else out.push({ lo: l.price, hi: l.price, names: [l.name], layers: [l.layer] });
  }
  return out.map((z) => ({ ...z, lo: fpTick(z.lo), hi: fpTick(z.hi), mid: fpTick((z.lo + z.hi) / 2) }));
}

/** Which of the lessons' models the day is, with the three facts behind it. `id`: '01' below zero gamma, '02' around it, '03' above it, '' without options. */
function fpModel(ctx) {
  const { prev, atr, set, last, zero, kind, session: s } = ctx;
  const open = kind === 'rth' && s ? s.open : last, real = kind === 'rth', facts = [];
  if (!zero || !prev || !atr) return { id: '', facts, open, real };
  const near = atr * 0.2, dist = Math.abs(open - zero), gap = open - prev.c, inside = open <= prev.vah && open >= prev.val;
  facts.push({ ok: dist <= near, label: 'Open near zero gamma', text: bt('{a} points away; near is {b} or less', { a: Math.round(dist), b: Math.round(near) }) });
  facts.push({ ok: Math.abs(gap) < set.gap, label: 'Small gap', text: bt('{a} points from yesterday\'s close; small is under {b}', { a: ofSigned(Math.round(gap)), b: set.gap }) });
  facts.push({ ok: inside, label: 'Open inside yesterday\'s value', text: `${tvPx(prev.val)} – ${tvPx(prev.vah)}` });
  const balance = facts.every((f) => f.ok), off = Math.abs(last - zero);
  const id = (balance && off <= near) || off <= set.tol ? '02' : last > zero ? '03' : '01';
  const sign = ctx.gexSign, split = (id === '01' && sign === 'positive') || (id === '03' && sign === 'negative');
  return { id, facts, open, real, gap, near, balance, split };
}

/** The clock of a model, New York time: { open, text }. The lessons only watch before 10:00, and Model 01 acts in two short windows. */
function fpWindow(id, hm, kind, close) {
  if (kind !== 'rth') return { open: false, text: 'Before the open: a plan to check at 09:30, not a trigger.' };
  if (hm >= close) return { open: false, text: 'The regular session is over.' };
  const macro = (hm >= '09:50' && hm < '10:10') || (hm >= '10:50' && hm < '11:10');
  if (id === '01') return macro ? { open: true, text: 'Inside a Model 01 window.' } : { open: false, text: 'Model 01 counts a break only from 09:50 to 10:10 and 10:50 to 11:10.' };
  if (id === '02') return (hm >= '09:50' && hm < '10:10') || hm >= '10:30' ? { open: true, text: 'Model 02 is open: the first hour or its 09:50 window is in.' } : { open: false, text: 'Model 02 waits for 09:50 to 10:10, or the end of the first hour at 10:30.' };
  return hm >= '10:00' ? { open: true, text: 'The first 30 minutes are in, so the edges are set.' } : { open: false, text: 'Model 03 waits for 10:00: the first 30 minutes draw its edges.' };
}

/** What the tape and the other markets are doing now. */
function fpState(ctx) {
  const { bars, bands, last, mate, vix, session: s, prev, now, kind, tol } = ctx;
  const done = (bars || []).slice(0, -1), sum = ofSum(done.slice(-15));
  const follows = !!sum && sum.side !== 'even' && (sum.side === 'buy' ? sum.move > 0 : sum.move < 0);
  const z = bands && Number.isFinite(last) ? (last - bands.vwap) / bands.sd : null, hug = bands ? done.slice(-15).filter((b) => Math.abs(b.close - bands.vwap) > 1.5 * bands.sd).length : 0;
  const mo = mate && mate.length ? mate[mate.length - 1].close - mate[0].open : null, own = s ? last - s.open : null;
  // VIX by the minute: where it is against the open, and over the last 15 minutes. A quarter point in 15 minutes is fast.
  const v = (vix || []).filter((p) => fpNum(p.price)), v1 = v[v.length - 1], live = !!v1 && Math.abs(now.ms - v1.ms) < 15 * 60000;
  const v15 = live ? [...v].reverse().find((p) => v1.ms - p.ms >= 14 * 60000) : null, v0 = live && s && s.startMs ? v.find((p) => p.ms >= s.startMs) : null;
  const d15 = v15 ? v1.price - v15.price : null, d0 = v0 ? v1.price - v0.price : null;
  return {
    sum, follows, absorbed: !!sum && sum.side !== 'even' && !follows ? sum.side : '', z, hug, diverge: ofDiverge(done),
    value: prev && Number.isFinite(last) ? (last > prev.vah + tol / 2 ? 'above' : last < prev.val - tol / 2 ? 'below' : 'inside') : '',
    days: ofDays(ctx.levels, kind), overlap: ofOverlap(prev, ctx.ovn),
    phase: mo === null || own === null ? '' : mo < 0 && own < 0 ? 'down' : mo > 0 && own > 0 ? 'up' : 'apart',
    vix: v1 ? { now: v1.price, live, d15, d0, dir: d15 === null ? '' : d15 >= 0.05 ? 'up' : d15 <= -0.05 ? 'down' : 'flat', drop: d15 !== null && d15 <= -0.25 } : null, rth: kind === 'rth',
  };
}

/** Options against flow: each leans 'trend' (the day can run), 'range' (it rotates) or 'none'. */
function fpTandem(ctx, model, st) {
  const opt = model.split || model.id === '02' || !model.id ? 'none' : model.id === '01' ? 'trend' : 'range';
  const votes = [st.value === '' ? 0 : st.value === 'inside' ? -1 : 1, st.z === null ? 0 : Math.abs(st.z) >= 1 ? 1 : -1, !st.sum ? 0 : st.follows && st.sum.side !== 'even' ? 1 : -1];
  const n = votes.reduce((a, b) => a + b, 0), flow = n > 0 ? 'trend' : n < 0 ? 'range' : 'none';
  const text = !model.id ? (flow === 'trend' ? 'Order flow alone: price is moving away from value.' : 'Order flow alone: the flow is rotating.')
    : opt === 'none' ? (flow === 'trend' ? 'The options do not pick a side, and price is moving away from value: let the break prove itself first.' : 'The options do not pick a side, and the flow is rotating.')
    : opt === 'trend' ? (flow === 'trend' ? 'Options and order flow agree: the day can run.' : 'Options leave room for a big move, but the flow is still rotating: wait until price moves for one side.')
      : flow === 'trend' ? 'Dealers lean against moves while price is leaving value: only believe a break whose retest holds.' : 'Options and order flow agree: price is rotating.';
  return { opt, flow, agree: opt !== 'none' && opt === flow, text };
}

/** The scenarios: [{ id, side, title, source, proof, zone, when, checks: [{ text, state }], wrong, targets: [{ price, name }], state, label }].
 *  A check is 'yes', 'no' or 'wait' (nothing to judge yet). `state`: 'set' (price is there and every check is in), 'there', 'wait' or 'off'; `label`
 *  says more than the state does. `proof` is how well the rule is tested. The closest to ready come first. */
function fpScenarios(ctx, model, st, win) {
  const { zones, last, bands, tol, kind, bars, ib30, atr, prev, since, set } = ctx, out = [];
  if (!zones.length || !atr) return out;
  const above = zones.filter((z) => z.lo > last + tol * 0.5), below = zones.filter((z) => z.hi < last - tol * 0.5).reverse();
  const reach = (list) => list.find((z) => z.layers.length >= 2 && Math.abs(z.mid - last) <= atr * 0.5) || list[0] || null;
  const beyond = (z, up, n = 3) => zones.filter((x) => (up ? x.lo > z.hi + tol * 2 : x.hi < z.lo - tol * 2)).sort((a, b) => (up ? a.lo - b.lo : b.hi - a.hi)).slice(0, n).map((x) => ({ price: up ? x.lo : x.hi, name: x.names[0], names: x.names }));
  const at = (z) => !!z && last >= z.lo - tol * 0.5 && last <= z.hi + tol * 0.5;
  const three = (yes, no) => (yes ? 'yes' : no ? 'no' : 'wait'), vix = st.vix && st.vix.live ? st.vix : null;
  const five = kind === 'rth' ? bars : [], fresh = five.slice(-120); // a break older than two hours is not news
  const timing = { text: win.text, state: win.open ? 'yes' : 'wait' };
  const push = (sc) => {
    if (!sc.zone || (!sc.break && !sc.targets.length)) return; // a fade with nowhere to go is no scenario
    const no = sc.checks.some((c) => c.state === 'no'), all = sc.checks.every((c) => c.state === 'yes');
    // points past the break in its own direction, and past the zone it left: under zero, price has come back
    const up = sc.side === 'up', by = (x) => (last - x) * (up ? 1 : -1), past = sc.break === 'broke' || sc.break === 'held' ? by(sc.edge) : null, home = past === null ? 0 : by(up ? sc.zone.hi : sc.zone.lo);
    const near = sc.near ?? (past === null ? !sc.break && at(sc.zone) : Math.abs(past) <= tol * 2 && home >= 0), n = Math.round(Math.abs(past));
    const label = sc.label || (home < 0 ? (sc.id === 'range-break' ? tx('Broke, now back inside the range') : bt(up ? 'Broke, now back under {a}' : 'Broke, now back over {a}', { a: tvPx(sc.edge) }))
      : past < 0 && n ? bt('Broke, now {a} points under the entry', { a: n }) : past !== null && !near ? bt('Broke, now {a} points past it', { a: n }) : '');
    out.push({ proof: 'Not tested', ...sc, label, dist: near ? 0 : Math.round(((sc.edge ?? sc.zone.mid) - last) * 100) / 100, state: sc.off || sc.break === 'failed' ? 'off' : near && all ? 'set' : near && !no ? 'there' : 'wait' });
  };
  // large orders of one side at a zone in the last hour, and price already back on the wrong side of them: they are trapped, and closing them pushes the other way
  const trapped = (z, side) => {
    const now = bars[bars.length - 1].t, hits = (ctx.big || []).filter((r) => r.side === side && r.size >= set.big && r.t >= now - 3600 && r.avg_price >= z.lo - tol && r.avg_price <= z.hi + tol);
    const size = hits.reduce((n, r) => n + r.size, 0), gone = size ? (last - hits.reduce((n, r) => n + r.size * r.avg_price, 0) / size) * (side === 'sell' ? 1 : -1) : 0;
    const by = last > z.hi ? last - z.hi : last < z.lo ? z.lo - last : 0; // from far away it says nothing: they were beaten long ago
    return { text: side === 'buy' ? 'Price is back under the large buys there: they are trapped' : 'Price is back over the large sells there: they are trapped', state: !size || by > tol * 2 ? 'wait' : three(gone >= tol * 0.25, gone <= -tol * 0.5) };
  };
  // the zone a break is about: the one price has just closed through, else the next one ahead
  const breaking = (up, next, fits = (z) => z.layers.some((l) => l !== 'vwap')) => { // a band moves with price: it is no level to break
    const behind = (up ? zones.filter((z) => z.hi < last).reverse() : zones.filter((z) => z.lo > last)).slice(0, 2).find((z) => fits(z) && ['broke', 'held'].includes(ofBreak(fresh, up ? z.hi : z.lo, up, tol)));
    return behind || next.find(fits) || next[0];
  };
  // the levels Cabatrades marks before the open, and what the tape did at them in the last half hour
  const o = ctx.ovn, marks = [['Yesterday value high', prev && prev.vah], ['Yesterday value low', prev && prev.val], ['Overnight value high', o && o.vah], ['Overnight value low', o && o.val], ['Overnight high', o && o.h], ['Overnight low', o && o.l]].filter((m) => fpNum(m[1])).map(([name, price]) => ({ name, price }));
  let vol = 0, sum = 0;
  const vwap = bars.map((b) => { vol += b.volume; sum += b.volume * (b.high + b.low + b.close) / 3; return vol ? sum / vol : null; });
  const tape = kind === 'rth' && ctx.symbol === 'NQ' ? ofTape(bars, ctx.big, [...marks, { name: 'VWAP', price: vwap }]) : [];
  const defended = (z, side) => tape.some((r) => r.state !== 'refused' && r.side === (side === 'sell' ? 'up' : 'down') && r.price >= z.lo - tol * 0.5 && r.price <= z.hi + tol * 0.5);
  const absorbedAt = (z, side) => ({ text: side === 'buy' ? 'Buyers push there and price does not rise' : 'Sellers push there and price does not fall', state: !at(z) ? 'wait' : three(defended(z, side) || st.absorbed === side || st.diverge === (side === 'buy' ? 'high' : 'low'), st.follows && st.sum.side === side) });
  const through = (z, up, title, id, source) => {
    if (!z) return;
    const edge = up ? z.hi : z.lo, b = ofBreak(fresh, edge, up, tol), push15 = st.sum && st.sum.side === (up ? 'buy' : 'sell') && st.follows;
    push({ id, side: up ? 'up' : 'down', title, zone: z, break: b, edge, source,
      when: bt(up ? 'A 5-minute close above {a}, then a retest that does not close back under it.' : 'A 5-minute close below {a}, then a retest that does not close back over it.', { a: tvPx(edge) }),
      checks: [{ text: '5-minute close beyond the zone', state: three(b === 'broke' || b === 'held', b === 'failed') }, { text: 'The retest holds', state: three(b === 'held', b === 'failed') },
        { text: up ? 'Buying carries price up' : 'Selling carries price down', state: b === 'no' ? 'wait' : three(push15, st.absorbed === (up ? 'buy' : 'sell')) }, timing],
      wrong: bt(up ? 'Wrong if a 5-minute bar closes back under {a}: a failed break goes back to the middle.' : 'Wrong if a 5-minute bar closes back over {a}: a failed break goes back to the middle.', { a: tvPx(edge) }), wrongAt: { price: edge, dir: up ? 'below' : 'above' }, targets: beyond(z, up) });
  };

  if (model.id === '01') {
    const on = zones.find(at), sell = on && bands && last > bands.vwap ? on : reach(above); // a zone price has come up to, else the next one above
    const plus = [{ text: 'VIX is up since the open', state: !vix || vix.d0 === null ? 'wait' : three(vix.d0 >= 0.05, vix.d0 <= -0.05) }, { text: 'NQ and ES are both down since the open', state: !st.rth || !st.phase ? 'wait' : three(st.phase === 'down', true) }];
    const smile = { text: 'Volatility confirms: price down, IV up', state: !since ? 'wait' : three(since.code === 'selling', since.code === 'bounce' || since.code === 'mech' || since.code === 'credible') };
    if (sell) push({ id: 'sell', side: 'down', title: 'The pullback fails', zone: sell, source: 'Model 01', off: !!(vix && vix.drop),
      when: bt('Price comes back up to {a} and buyers fail there.', { a: fpRange(sell) }), checks: [...plus, absorbedAt(sell, 'buy'), trapped(sell, 'buy'), smile, timing],
      wrong: bt('Wrong if a 5-minute bar closes above {a}, or VIX spikes and falls fast.', { a: tvPx(sell.hi) }), wrongAt: { price: sell.hi, dir: 'above' }, targets: beyond(sell, false) });
    through(breaking(false, below), false, 'The break lower holds', 'break-down', 'Model 01');
    const hold = reach(below);
    if (hold) push({ id: 'squeeze', side: 'up', title: 'The other way: sellers fail', zone: hold, source: 'Model 01',
      when: bt('Price reaches {a}, selling stops paying and VIX drops back.', { a: fpRange(hold) }),
      checks: [absorbedAt(hold, 'sell'), trapped(hold, 'sell'), { text: 'VIX is falling', state: !vix || !vix.dir ? 'wait' : three(vix.dir === 'down', vix.dir === 'up') }, timing],
      wrong: bt('Wrong if a 5-minute bar closes below {a} while VIX rises.', { a: tvPx(hold.lo) }), wrongAt: { price: hold.lo, dir: 'below' }, targets: beyond(hold, true, 2) });
  } else if (model.id === '02') {
    const calm = { text: 'VIX is flat', state: !vix || !vix.dir ? 'wait' : three(vix.dir === 'flat', vix.dir === 'up') };
    // VWAP has to be further away than a zone is wide, or the fade has no room (just after the open the bands are a few points apart)
    const wide = bands && bands.sd >= tol;
    const quiet = { text: 'Price is not riding the band', state: !bands ? 'wait' : three(st.hug < 10, true) };
    // the lessons mark 2 to 2.5 standard deviations, where a stretch is worth looking at
    const band = (k) => { if (!bands) return null; const a = fpTick(bands.vwap + k * bands.sd), b = fpTick(bands.vwap + k * 1.25 * bands.sd); return { lo: Math.min(a, b), hi: Math.max(a, b), mid: a, names: [k > 0 ? 'VWAP +2σ' : 'VWAP −2σ'], layers: ['vwap'] }; };
    if (wide) for (const [k, id, side, title, who] of [[2, 'fade-top', 'down', 'The upper band holds', 'buy'], [-2, 'fade-low', 'up', 'The lower band holds', 'sell']]) {
      const z = band(k);
      if (z) push({ id, side, title, zone: z, source: 'Model 02', proof: 'Backtest: broke even', off: !!(since && since.code === 'selling' && who === 'sell'),
        when: bt(k > 0 ? 'Price stretches up to {a} and buying stops paying.' : 'Price stretches down to {a} and selling stops paying.', { a: fpRange(z) }), checks: [absorbedAt(z, who), trapped(z, who), calm, quiet, timing],
        wrong: tx('Wrong if price holds beyond the band while cumulative delta keeps making new extremes.'), targets: [{ price: fpTick(bands.vwap), name: 'VWAP', names: ['VWAP'] }, { price: fpTick(bands.vwap - (k / 2) * bands.sd), name: k > 0 ? 'VWAP −1σ' : 'VWAP +1σ', names: [] }] });
    }
    const up = last >= (bands ? bands.vwap : last);
    through(breaking(up, up ? above : below, (z) => z.layers.includes('profile')), up, up ? 'The day breaks out upward' : 'The day breaks out downward', 'break', 'Model 02');
  } else if (model.id === '03') {
    const mids = zones.filter((z) => z.names.some((n) => ['Hau pin', 'VWAP', 'Yesterday POC'].includes(n)));
    const edges = ['Call wall', 'Gamma call', 'Put wall', 'Gamma put', 'Yesterday value high', 'Yesterday value low', 'First 30 min value high', 'First 30 min value low', 'VWAP +2σ', 'VWAP −2σ', 'Overnight high', 'Overnight low', 'Ledge'];
    const calm = { text: 'VIX is not rising', state: !vix || !vix.dir ? 'wait' : three(vix.dir !== 'up', true) };
    const edge = (list, skip) => list.find((x) => x !== skip && x.names.some((n) => edges.includes(n)) && !x.names.includes('Hau accelerator'));
    const ups = zones.filter((z) => z.hi >= last - tol * 0.5), downs = zones.filter((z) => z.lo <= last + tol * 0.5).reverse();
    let top = edge(ups), low = edge(downs);
    // price standing inside an edge finds it from both sides: it is the top above VWAP and the bottom below it, never both
    if (top && top === low) { if (top.mid >= (bands ? bands.vwap : last)) low = edge(downs, top); else top = edge(ups, low); }
    for (const [z, id, side, title, who] of [[top, 'top', 'down', 'The top edge holds', 'buy'], [low, 'low', 'up', 'The bottom edge holds', 'sell']]) {
      if (!z) continue;
      const goal = mids.filter((m) => (side === 'down' ? m.hi < z.lo - tol : m.lo > z.hi + tol)).sort((a, b) => Math.abs(a.mid - z.mid) - Math.abs(b.mid - z.mid)).slice(0, 2).map((m) => ({ price: m.mid, name: m.names.find((n) => ['Hau pin', 'VWAP', 'Yesterday POC'].includes(n)), names: m.names }));
      push({ id, side, title, zone: z, source: 'Model 03', when: bt(who === 'buy' ? 'Buyers fail at {a}, price returns to it, and they fail again.' : 'Sellers fail at {a}, price returns to it, and they fail again.', { a: fpRange(z) }),
        checks: [absorbedAt(z, who), trapped(z, who), calm, timing], wrong: bt(who === 'buy' ? 'Wrong if price closes above {a} and a retest holds there.' : 'Wrong if price closes below {a} and a retest holds there.', { a: tvPx(who === 'buy' ? z.hi : z.lo) }), wrongAt: { price: who === 'buy' ? z.hi : z.lo, dir: who === 'buy' ? 'above' : 'below' }, targets: goal.length ? goal : beyond(z, side === 'up', 1) });
    }
    const acc = zones.find((z) => z.names.includes('Hau accelerator')) || (ib30 ? zones.find((z) => z.names.includes('First 30 min value high')) : null) || (prev && zones.find((z) => z.names.includes('Yesterday value high')));
    if (acc) { const up = acc.mid >= (bands ? bands.vwap : last); through(acc, up, acc.names.includes('Hau accelerator') ? 'Break through the accelerator' : 'Break out of value', 'break', 'Model 03'); }
  }

  // three rules that need no options, all for NQ only: a level that is defended, the return to value, and the 30-minute breakout
  const lean = st.days ? st.days.lean : '', read = tape.find((r) => r.state === 'accepted') || tape.find((r) => r.state === 'absorbed') || null;
  if (ctx.symbol === 'NQ' && marks.length) {
    const near = [...marks, ...(bands ? [{ name: 'VWAP', price: fpTick(bands.vwap) }] : [])].filter((m) => (lean === 'up' ? m.price <= last + tol * 0.5 : lean === 'down' ? m.price >= last - tol * 0.5 : true)).sort((a, b) => Math.abs(a.price - last) - Math.abs(b.price - last))[0];
    const m = read || near, up = read ? read.side === 'up' : lean ? lean === 'up' : !!m && m.price <= last;
    if (m) push({ id: 'defend', side: up ? 'up' : 'down', title: 'A level is defended', zone: { lo: m.price, hi: m.price, mid: m.price, names: [m.name], layers: ['profile'] }, source: 'Cabatrades', proof: 'Author\'s own figures',
      near: read && read.entry !== null ? Math.abs(last - read.entry) <= tol : undefined, label: read && read.entry !== null && Math.abs(last - read.entry) > tol ? bt('Accepted at {a}, now {b} points from there', { a: tvPx(read.entry), b: Math.round(Math.abs(last - read.entry)) }) : '',
      when: bt(up ? 'Price dips to {a}, at least 150 contracts are sold into it in one minute, and it gets no more than 5 points through. Then the next minute closes higher, with large buys in its body.' : 'Price pokes up to {a}, at least 150 contracts are bought into it in one minute, and it gets no more than 5 points through. Then the next minute closes lower, with large sells in its body.', { a: tvPx(m.price) }),
      checks: [{ text: 'The daily profiles point the same way', state: !lean ? 'wait' : three(lean === (up ? 'up' : 'down'), true) }, { text: 'Big prints into it go nowhere: only a wick', state: read ? 'yes' : 'wait' }, { text: 'The next minute closes away from it', state: read && read.state === 'accepted' ? 'yes' : 'wait' }],
      wrong: read ? bt(up ? 'Wrong if price trades under {a}, the low of that wick.' : 'Wrong if price trades over {a}, the high of that wick.', { a: tvPx(read.stop) }) : tx('Wrong if price trades back through the wick that held.'), wrongAt: read ? { price: read.stop, dir: up ? 'below' : 'above' } : undefined, targets: beyond({ lo: m.price, hi: m.price }, up, 2) });
  }
  const hm = fpHm(ctx.now), rth = kind === 'rth';
  const side = prev && (model.open > prev.vah ? 'above' : model.open < prev.val ? 'below' : ''), half = rth ? bars.find((b) => fpHm(b.time_ny) === '09:59') : null;
  const stayed = half && side ? (side === 'above' ? half.close > prev.vah : half.close < prev.val) : null;
  if (ctx.symbol === 'NQ' && side && stayed !== false && !(rth && hm >= '10:01' && !half)) {
    const down = side === 'above', edge = down ? prev.vah : prev.val, late = rth ? bars.filter((b) => fpHm(b.time_ny) >= '09:55') : [], b = ofBreak(late, edge, !down, tol);
    const net = (ctx.big || []).filter((r) => r.t >= bars[bars.length - 1].t - 900).reduce((n, r) => n + (r.side === 'buy' ? r.size : -r.size), 0) * (down ? -1 : 1);
    const paid = (b === 'broke' || b === 'held') && late.some((x) => fpHm(x.time_ny) >= '10:00' && (down ? x.low <= prev.poc : x.high >= prev.poc));
    push({ id: 'return', side: down ? 'down' : 'up', title: 'Back into yesterday\'s value', zone: { lo: edge, hi: edge, mid: edge, names: [down ? 'Yesterday value high' : 'Yesterday value low'], layers: ['profile'] }, break: b, edge, source: 'Pavlovic', off: paid, label: paid ? tx('Already reached its target today') : '',
      when: bt(down ? 'The day opens above value and is still above it at 10:00. Then a 5-minute close back under {a}, and a retest that stays under it.' : 'The day opens below value and is still below it at 10:00. Then a 5-minute close back over {a}, and a retest that stays over it.', { a: tvPx(edge) }),
      checks: [{ text: 'Still outside value at 10:00', state: stayed ? 'yes' : 'wait' }, { text: '5-minute close back inside', state: three(b === 'broke' || b === 'held', b === 'failed') }, { text: 'The retest holds', state: three(b === 'held', b === 'failed') },
        { text: 'Large orders push toward the POC', state: b === 'no' ? 'wait' : three(net >= set.big, net <= -set.big) }],
      wrong: bt(down ? 'Wrong if a 5-minute bar closes back over {a}.' : 'Wrong if a 5-minute bar closes back under {a}.', { a: tvPx(edge) }), wrongAt: { price: edge, dir: down ? 'above' : 'below' }, targets: [{ price: prev.poc, name: 'Yesterday POC', names: [] }, { price: down ? prev.val : prev.vah, name: down ? 'Yesterday value low' : 'Yesterday value high', names: [] }] });
  }
  const orb = ctx.symbol === 'NQ' && rth ? ofOpenRange(bars.slice(0, -1)) : null;
  if (orb && (orb.entry !== null || hm < tvHmLess(tvCloseAt(ctx.now), 60))) {
    const goal = orb.entry !== null ? orb.target : orb.hi * 2 - orb.lo;
    push({ id: 'range-break', side: 'up', title: 'The first 30 minutes break up', zone: { lo: orb.hi, hi: orb.hi, mid: orb.hi, names: ['First 30 min high'], layers: ['session'] }, break: orb.entry === null ? 'no' : 'broke', edge: orb.entry ?? orb.hi, source: 'Andrea Cimi', proof: 'Backtest: small edge',
      off: !!orb.end, label: orb.end === 'target' ? tx('Already reached its target today') : orb.end ? tx('Already failed today') : '',
      when: bt('The first 5-minute close above {a} after 10:00. Tested on upward breaks only, once a day.', { a: tvPx(orb.hi) }), checks: [{ text: '5-minute close beyond the zone', state: orb.entry === null ? 'wait' : 'yes' }],
      wrong: bt('Wrong below {a}, the low of those 30 minutes: {b} points away from the break.', { a: tvPx(orb.lo), b: Math.round((orb.entry ?? orb.hi) - orb.lo) }), wrongAt: { price: orb.lo, dir: 'below' }, targets: [{ price: fpTick(goal), name: 'As far as the risk', names: [] }] });
  }
  const rank = { set: 0, there: 1, wait: 2, off: 3 };
  return out.map((x, i) => ({ x, i })).sort((a, b) => rank[a.x.state] - rank[b.x.state] || a.i - b.i).map((o) => o.x);
}
/** A zone as text: one price, or "27,680 – 27,705". */
const fpRange = (z) => (z.hi - z.lo < 1 ? tvPx(z.mid) : `${tvPx(z.lo)} – ${tvPx(z.hi)}`);

/** The whole plan. ctx: { symbol, last, now: { ny, ms }, kind, session, bars, levels, prev, profile, ib30, mate, vix, book, news }. null without a session. */
function fpPlan(input) {
  const set = FP_SET[input.symbol];
  if (!set || !input.session || !input.bars || !input.bars.length) return null;
  const book = input.book && input.book.ratio ? input.book : null, zl = book && (book.levels || []).find((l) => l.name === 'Zero gamma');
  const ctx = { ...input, set, tol: set.tol, book, zero: (zl && zl.future) || null, gexSign: (book && book.opt && book.opt.regime.sign) || '', atr: ofAtr(input.levels, input.kind), bands: ofBands(input.bars), structure: ofStructure(input.profile), since: book && book.opt ? tvSinceOpen(book.opt.vol, book.opt.open) : null, ovn: (((input.levels && input.levels.days) || []).slice(-1)[0] || {}).ovn || null };
  const model = fpModel(ctx), st = fpState({ ...ctx, now: input.now }), reach = Math.max((ctx.atr || 0) * 1.1, set.tol * 12);
  ctx.now = input.now.ny;
  ctx.zones = fpZones(fpLevels(ctx).filter((l) => Math.abs(l.price - ctx.last) <= reach), set.tol);
  const win = fpWindow(model.id, fpHm(input.now.ny), input.kind, tvCloseAt(input.now.ny)), tandem = fpTandem(ctx, model, st);
  const headline = { '01': 'Below zero gamma: moves can run, and chasing them is the risk', '02': !ctx.bands || ctx.bands.sd < set.tol ? 'Around zero gamma: the bands are still too close to use' : 'Around zero gamma: price can swing from the bands back to VWAP', '03': 'Above zero gamma: price can turn at the edges, back to the middle' }[model.id] || 'Order flow only: the options levels are missing';
  const notes = [];
  const v = st.vix;
  if (model.split) notes.push('Net gamma and zero gamma disagree, so trust the walls less.');
  if (model.id === '02' && !model.balance) notes.push('Price is on zero gamma, but the open was not balanced: the side it leaves decides the day.');
  if (model.id === '01' && v && v.now >= 20 && v.now < 25) notes.push('VIX is between 20 and 25, where the course\'s own bot switches Model 01 off.');
  if (model.real && model.gap !== undefined && ctx.prev && Math.abs(model.gap) / ctx.prev.c >= 0.015) notes.push('The overnight move is over 1.5%: the course drops Model 02 on days like this.');
  const range = ctx.atr && input.kind === 'rth' ? (input.session.high - input.session.low) / ctx.atr : null;
  if (range !== null && range >= 0.9) notes.push('The day has already used its usual range, so far targets are less likely.');
  return { symbol: input.symbol, model, gexSign: ctx.gexSign, state: st, tandem, window: win, zones: ctx.zones, zero: ctx.zero, atr: ctx.atr, bands: ctx.bands, structure: ctx.structure, range, headline, notes, news: input.news || [], scenarios: fpScenarios(ctx, model, st, win), last: input.last, now: input.now.ny, kind: input.kind, options: book ? `${book.date} ${book.time}` : '' };
}

/** The zones worth showing, high to low: the strongest near price, `n` each side, and any price is standing in. */
function fpKeyZones(plan, n = 4) {
  const pick = (list) => list.map((z, i) => ({ z, i })).sort((a, b) => b.z.layers.length - a.z.layers.length || a.i - b.i).slice(0, n).map((x) => x.z);
  const up = plan.zones.filter((z) => z.lo > plan.last), down = plan.zones.filter((z) => z.hi < plan.last).reverse(), on = plan.zones.filter((z) => z.lo <= plan.last && z.hi >= plan.last);
  return [...pick(up), ...on, ...pick(down)].sort((a, b) => b.mid - a.mid);
}

/** The plan as the text of a day note, with the answers (tvAnswers) as bullets. */
function fpMarkdown(plan, answers) {
  if (!plan) return '';
  const names = (z) => z.names.map((n) => tx(n)).join(' · '), out = [`**${plan.symbol} · ${tx(plan.headline)}**`, '', tx(plan.tandem.text), ''];
  if (answers && answers.length) out.push(...tvAnswersMarkdown(answers), '');
  for (const f of plan.model.facts) out.push(`- ${f.ok ? '✓' : '✗'} ${tx(f.label)}: ${f.text}`);
  for (const s of plan.scenarios) out.push('', `**${tx(s.title)}** (${tx(s.source)}, ${tx(s.proof)})`, `- ${s.when}`, ...s.checks.map((c) => `- [ ] ${tx(c.text)}`), `- ${s.wrong}`, ...(s.targets.length ? [`- ${tx('Targets')}: ${s.targets.map((t) => `${tvPx(t.price)} (${tx(t.name)})`).join(', ')}`] : []));
  out.push('', `| ${tx('Zone')} | ${tx('What sits there')} |`, '|--:|---|', ...fpKeyZones(plan).map((z) => `| ${fpRange(z)} | ${names(z)} |`), '', `${plan.now} New York${plan.options ? ` · ${tx('options')} ${plan.options}` : ''}`);
  return out.join('\n');
}
