// ---------- TrueVision's Order flow tab, explained: who is winning at the level, and who paid up price by price ----------
// Pure reads over the loaded flow, finished minutes only; 37b-truevision-trigger.js draws them. A read is
// { code, says, means, lean, proof, v, more } plus its figures; the Facts and Changes beside it put the numbers in.
// The cut-offs are ours: cautious picks, not measured. Buying and selling in them means contracts that hit the ask and the bid.

const TRIG_HOUR = 60; // minutes read
const TRIG_NOW = 15; // the latest minutes: a level touched in them counts, and their buying and selling is summed
const TRIG_ABSORB_MIN = 5; // minutes at a level before a push that goes nowhere there is read as absorbed
const TRIG_BEFORE = 30; // minutes before the first touch that say which side price came from
const TRIG_EARLY = 30; // fewer finished minutes than this is too early,
const TRIG_FIRST = '10:00'; // and so is the regular session before this
const PRINT_BARS = 3; // finished 5-minute bars read
const PRINT_STACK = 3; // marked rows next to each other that make a zone
const PRINT_RATIO = 3.5; // a cell is marked at this many times the one it met,
const PRINT_SIZE = 10; // with at least this many contracts
const PRINT_ROWS = 34; // past this many rows the table joins them
const PRINT_WIDE = 8; // bars the table shows where there is room

// [says, means, lean]. A key with more words is the same code seen from one side, so no sentence is glued from parts
const TRIG_SAYS = {
  early: ['Too early to read.', 'The first half hour is mostly noise. Watch which level it respects.', null],
  away: ['Price is between levels.', 'Order flow counts most at a level. The next ones are {a} above and {b} below.', null],
  'away above': ['Price is not at a level.', 'Order flow counts most at a level. The next one is {a} above.', null],
  'away below': ['Price is not at a level.', 'Order flow counts most at a level. The next one is {b} below.', null],
  'away none': ['No level is marked near price.', 'Order flow counts most at a level, so there is little to read here.', null],
  failed: ['Price broke {z} and came back.', 'Those who followed the break are now on the wrong side, and may have to get out.', 'range'],
  held: ['{z} gave way, and the retest failed.', 'The break has been tested and has held. Standing against it is the weak side.', 'trend'],
  'broke sell': ['{z} is giving way, with sellers behind it.', 'Going against it now is the weak side. A return to {z} that fails is a stronger sign.', 'trend'],
  'broke buy': ['{z} is giving way, with buyers behind it.', 'Going against it now is the weak side. A return to {z} that fails is a stronger sign.', 'trend'],
  'broke sell quiet': ['Price is through {z}, but nobody is pushing.', 'A break without selling behind it can come back.', 'range'],
  'broke buy quiet': ['Price is through {z}, but nobody is pushing.', 'A break without buying behind it can come back.', 'range'],
  'broke sell against': ['Price is through {z}, but more is being bought than sold.', 'A break without selling behind it can come back.', 'range'],
  'broke buy against': ['Price is through {z}, but more is being sold than bought.', 'A break without buying behind it can come back.', 'range'],
  'took buy': ['Buyers took over at {z}.', 'The other side was absorbed and price has started to move away.', 'range'],
  'took sell': ['Sellers took over at {z}.', 'The other side was absorbed and price has started to move away.', 'range'],
  'arriving sell': ['Sellers are pushing into {z}.', 'The test has only just begun. See whether price stops here before reading more into it.', null],
  'arriving buy': ['Buyers are pushing into {z}.', 'The test has only just begun. See whether price stops here before reading more into it.', null],
  'absorb sell': ['Sellers keep hitting {z} and price is not breaking.', 'Someone is absorbing them. It becomes useful only when price moves away from the level.', 'range'],
  'absorb buy': ['Buyers keep hitting {z} and price is not breaking.', 'Someone is absorbing them. It becomes useful only when price moves away from the level.', 'range'],
  'leaving buy': ['{z} is holding, and buyers are pushing away from it.', 'The level did its job. The move is young, so it still has to reach the next level.', 'range'],
  'leaving sell': ['{z} is holding, and sellers are pushing away from it.', 'The level did its job. The move is young, so it still has to reach the next level.', 'range'],
  'leaving quiet': ['{z} held, and price has moved away from it.', 'The level did its job, but no side is pushing hard now.', 'range'],
  'leaving back': ['{z} held, and price is still away from it.', 'The level did its job, but price is no further from it than 15 minutes ago.', 'range'],
  'leaving sell against': ['{z} held, and price has moved away though sellers are still pushing.', 'Their selling is not moving price. It still has to reach the next level.', 'range'],
  'leaving buy against': ['{z} held, and price has moved away though buyers are still pushing.', 'Their buying is not moving price. It still has to reach the next level.', 'range'],
  even: ['Nobody is winning at {z} yet.', 'Both sides are trading and price is standing still. Wait until price moves for one of them.', null],
  'even moving': ['Nobody is winning at {z} yet.', 'Price has not settled here. Wait until it moves for one side.', null],
};
const TRIG_EASY = 'Dealers push moves today, so a level gives way more easily. Ask for more proof.';
const TRIG_STALL = 'Dealers slow moves today, so wait for a retest to fail first.';
const TRIG_STALL_HELD = 'Dealers slow moves today, so this break can still stall.';
const TRIG_OVER = 'This was the last read of the session.';
const TRIG_PROOF = 'Untested. In a third of the 15-minute windows we measured, buying and price disagreed, so one mark alone is weak.';
const TRIG_FACTS = {
  bought: 'Last {m} minutes: {n} more bought than sold.',
  sold: 'Last {m} minutes: {n} more sold than bought.',
  same: 'Last {m} minutes: as much bought as sold.',
  move: '{u} moved {p} points.',
  still: '{u} ended where it began.',
  touch: '1 touch in the last hour.',
  touches: '{k} touches in the last hour.',
};
const TRIG_CHANGES = {
  early: 'The first half hour is over.',
  gone: { above: '{u} closes five minutes below {lo}: the level has gone.', below: '{u} closes five minutes above {hi}: the level has gone.' },
  paid: { above: '{u} gets above {h}, the high of the last 15 minutes: the defenders are winning.', below: '{u} gets below {h}, the low of the last 15 minutes: the defenders are winning.' },
  inside: '{u} closes back inside {lo} to {hi}: the break has failed.',
  back: { above: '{u} closes back above {z}: the break has failed.', below: '{u} closes back below {z}: the break has failed.' },
  again: { above: '{u} goes below {lo} again and stays there.', below: '{u} goes above {hi} again and stays there.' },
  reach: '{u} reaches {a} or {b}.',
  reachOne: '{u} reaches {a}.',
  forms: 'A level is marked near price.',
};
const TRIG_HOW = [
  'Order flow is read at a level. Between levels it says little.',
  'The side coming into the level is attacking it. The other side is defending.',
  'A push that does not move price is being absorbed. It counts only once price moves away.',
  'A break counts on a five-minute close, and more once a retest fails.',
  'Only finished minutes are read.',
];
const TRIG_MISSING = 'No finished minutes for this session yet.';

/** The finished minutes: while the market trades, the newest one is still moving. */
function tvDone(d) {
  const bars = (d && d.bars) || [];
  return (d && d.status === 'live' ? bars.slice(0, -1) : bars).filter((b) => b.complete !== false);
}
/** When the last finished minute ended, New York, and whether the session it belongs to is over. */
function tvFlowClock(d, done) {
  const last = done[done.length - 1], now = String((d.now && d.now.ny) || d.stamp || '');
  return { asOf: tvHmLess(fpHm(last.time_ny), -1), over: d.status !== 'live' || (d.kind === 'rth' && fpHm(now) >= tvCloseAt(now)) };
}
/** The plan's zones, or without a plan the session's own levels, each as wide as a level is. Low to high. */
function tvTriggerZones(d, plan, tol) {
  if (plan && plan.zones && plan.zones.length) return plan.zones;
  return ofLevels(d.session, d.levels, d.last).map((l) => ({ lo: l.future - tol, hi: l.future + tol, mid: l.future, names: l.names, layers: ['session'] })).reverse();
}
/** Whether dealers push moves ('short') or slow them ('long') in the plan; '' when it does not say or its two readings disagree. */
function tvTriggerDealers(plan) {
  const m = plan && plan.model;
  if (!m || m.split) return '';
  if (m.id) return m.id === '01' ? 'short' : m.id === '03' ? 'long' : '';
  return plan.gexSign === 'negative' ? 'short' : plan.gexSign === 'positive' ? 'long' : '';
}

/** Who is winning at the level. `d` is the loaded flow, `plan` fpPlan's answer or null. null without a finished minute. */
function tvTriggerRead(d, plan) {
  const set = d && FP_SET[d.symbol], done = set ? tvDone(d) : [];
  if (!done.length) return null;
  const tol = set.tol, px = (x) => tvWhole(d.symbol, x), now = done[done.length - 1].close;
  const recent = done.slice(-TRIG_NOW), sum = ofSum(recent), clock = tvFlowClock(d, done);
  const out = { proof: TRIG_PROOF, v: {}, more: [], unit: d.symbol, ...clock, price: now, minutes: recent.length, delta: sum.delta, move: sum.move, touches: 0, zone: null, from: '', above: null, below: null };
  const answer = (code, key, more = []) => {
    const [says, means, lean] = TRIG_SAYS[key];
    return { ...out, code, key, says, means, lean, more: more.filter(Boolean).map((text) => ({ text })) };
  };
  if (done.length < TRIG_EARLY || (d.kind === 'rth' && clock.asOf < TRIG_FIRST)) return answer('early', 'early');

  const zones = tvTriggerZones(d, plan, tol);
  const meets = (b, z) => b.low <= z.hi + tol / 2 && b.high >= z.lo - tol / 2;
  const off = (z) => (now < z.lo ? z.lo - now : now > z.hi ? now - z.hi : 0);
  const z = zones.filter((x) => recent.some((b) => meets(b, x))).sort((a, b) => off(a) - off(b) || b.layers.length - a.layers.length || Math.abs(a.mid - now) - Math.abs(b.mid - now))[0];
  if (!z) {
    const up = zones.filter((x) => x.lo > now).sort((a, b) => a.lo - b.lo)[0], down = zones.filter((x) => x.hi < now).sort((a, b) => b.hi - a.hi)[0];
    out.above = up ? up.lo : null;
    out.below = down ? down.hi : null;
    out.v = { a: up ? px(up.lo) : '', b: down ? px(down.hi) : '' };
    return answer('away', up && down ? 'away' : up ? 'away above' : down ? 'away below' : 'away none');
  }

  const hour = done.slice(-TRIG_HOUR), first = done.length - hour.length + hour.findIndex((b) => meets(b, z));
  const before = done.slice(Math.max(0, first - TRIG_BEFORE), first);
  const fromAbove = before.length ? before.filter((b) => b.close > z.mid).length > before.length / 2 : done[first].open > z.mid;
  const k = fromAbove ? 1 : -1, attack = fromAbove ? 'sell' : 'buy', defend = fromAbove ? 'buy' : 'sell';
  let armed = true, since = 0; // since: the first minute of the latest touch
  hour.forEach((b, i) => {
    if (armed && meets(b, z)) { out.touches++; armed = false; since = i; } else if (b.low > z.hi + tol || b.high < z.lo - tol) armed = true;
  });
  const there = hour.slice(Math.max(since, hour.length - TRIG_NOW)); // the latest minutes, none from before price got there
  const broken = ofBreak(hour, fromAbove ? z.lo : z.hi, !fromAbove, tol);
  const through = fromAbove ? now < z.lo : now > z.hi, away = fromAbove ? now - z.hi : z.lo - now;
  // ofTape's sizes were set on NQ, so only NQ uses it. It drops the newest minute itself, hence the empty one on the end
  const took = d.symbol === 'NQ' && ofTape(done.concat(null), d.big, [{ name: z.names[0], price: z.mid }]).some((r) => r.state === 'accepted' && r.side === (fromAbove ? 'up' : 'down'));

  const lo = px(z.lo), hi = px(z.hi);
  // the high (or low) of the latest minutes, the live one with them, so "gets above it" is not already true
  const latest = d.status === 'live' ? [...recent, ...d.bars.slice(-1)] : recent, reach = fromAbove ? Math.ceil(Math.max(d.last || now, ...latest.map((b) => b.high))) : Math.floor(Math.min(d.last || now, ...latest.map((b) => b.low)));
  out.zone = { lo: z.lo, hi: z.hi, names: z.names, layers: z.layers };
  out.from = fromAbove ? 'above' : 'below';
  out.v = { z: lo === hi ? lo : `${lo}–${hi}`, lo, hi, h: tvPx(reach) };

  const dealers = tvTriggerDealers(plan), easy = dealers === 'short' && TRIG_EASY;
  if (broken === 'failed' && !through) return answer('failed', 'failed');
  if (broken === 'held' && through) return answer('held', 'held', [dealers === 'long' && TRIG_STALL_HELD]);
  if (through) return answer('broke', `broke ${attack}${sum.side === attack ? '' : sum.side === defend ? ' against' : ' quiet'}`, [dealers === 'long' && TRIG_STALL]);
  if (took && away > 0) return answer('took', `took ${defend}`, [easy]);
  if (sum.side === attack && away <= tol) {
    // absorbed needs some time at the level with the push still on: price falling into it is only arriving
    return hour.length - since >= TRIG_ABSORB_MIN && ofSum(there).side === attack ? answer('absorb', `absorb ${attack}`, [easy]) : answer('arriving', `arriving ${attack}`);
  }
  if (sum.side === defend && away > 0 && sum.move * k > 0) return answer('leaving', `leaving ${defend}`, [easy]);
  if (away > tol) return answer('leaving', sum.move * k <= 0 ? 'leaving back' : sum.side === attack ? `leaving ${attack} against` : 'leaving quiet', [easy]);
  return answer('even', Math.abs(sum.move) > tol ? 'even moving' : 'even');
}
function tvTriggerFacts(r) {
  if (!r || r.minutes < 2) return '';
  const moved = Math.round(r.move);
  return [
    bt(TRIG_FACTS[r.delta > 0 ? 'bought' : r.delta < 0 ? 'sold' : 'same'], { m: r.minutes, n: Math.abs(r.delta).toLocaleString('en-US') }),
    bt(TRIG_FACTS[moved ? 'move' : 'still'], { u: r.unit, p: ofSigned(moved) }),
    r.touches ? bt(TRIG_FACTS[r.touches === 1 ? 'touch' : 'touches'], { k: r.touches }) : '',
  ].filter(Boolean).join(' ');
}
function tvTriggerChanges(r) {
  if (!r) return [];
  const v = { u: r.unit, ...r.v };
  if (r.code === 'early') return [tx(TRIG_CHANGES.early)];
  if (r.code === 'away') return [v.a && v.b ? bt(TRIG_CHANGES.reach, v) : v.a || v.b ? bt(TRIG_CHANGES.reachOne, { u: r.unit, a: v.a || v.b }) : tx(TRIG_CHANGES.forms)];
  if (r.code === 'failed') return [bt(TRIG_CHANGES.again[r.from], v)];
  if (r.code === 'broke' || r.code === 'held') return [bt(v.lo === v.hi ? TRIG_CHANGES.back[r.from] : TRIG_CHANGES.inside, v)];
  const gone = bt(TRIG_CHANGES.gone[r.from], v);
  // once price is leaving, the defenders are already being paid
  return r.code === 'arriving' || r.code === 'absorb' || r.code === 'even' ? [gone, bt(TRIG_CHANGES.paid[r.from], v)] : [gone];
}

// ---------- the footprint: who paid up, price by price ----------

/** The footprint's rows as the table shows them: joined when there are too many. `by[i]` is bar i's price -> [sold, bought]. */
function ofPrintGrid(bars, step) {
  const px = new Set();
  let max = 1;
  for (const b of bars) for (const [p, s, a] of b.levels) { px.add(p); max = Math.max(max, Math.abs(a - s)); }
  const join = Math.ceil(px.size / PRINT_ROWS), tall = step * join;
  const by = bars.map((b) => { const m = new Map(); for (const [p, s, a] of b.levels) { const k = Math.floor(p / tall + 1e-9) * tall, h = m.get(k) || [0, 0]; h[0] += s; h[1] += a; m.set(k, h); } return m; });
  const rows = [...new Set(by.flatMap((m) => [...m.keys()]))].sort((a, b) => b - a);
  if (join > 1) max = Math.max(1, ...by.flatMap((m) => [...m.values()].map(([s, a]) => Math.abs(a - s))));
  return { rows, by, tall, max };
}
/** Whether a cell is marked: buyers against the sellers one row under it, sellers against the buyers one row over it. */
function ofImbalance(bar, p, tall) {
  const c = bar.get(p), met = bar.get(p - tall), over = bar.get(p + tall);
  if (!c) return { buy: false, sell: false };
  const [s, a] = c;
  return { buy: !!met && a >= PRINT_SIZE && a >= PRINT_RATIO * Math.max(1, met[0]), sell: !!over && s >= PRINT_SIZE && s >= PRINT_RATIO * Math.max(1, over[1]) };
}

const PRINT_ZONE_MEAN = 'Zones like this can be defended if price comes back. It counts at a level, not in the middle.';
const PRINT_GONE_MEAN = 'That zone has not held, so give it little weight.';
const PRINT_FREE_MEAN = 'They are no longer caught, so this adds little now.';
const PRINT_SAYS = {
  'stack buy': ['Buyers paid up {n} rows in a row, {a} to {b}.', PRINT_ZONE_MEAN, null],
  'stack sell': ['Sellers hit down {n} rows in a row, {a} to {b}.', PRINT_ZONE_MEAN, null],
  'stack buy gone': ['Buyers paid up {n} rows in a row, {a} to {b}, and price is now under them.', PRINT_GONE_MEAN, null],
  'stack sell gone': ['Sellers hit down {n} rows in a row, {a} to {b}, and price is now over them.', PRINT_GONE_MEAN, null],
  'absorb buy': ['Buyers paid up and price still fell.', 'Someone sold into all of it. Those buyers are under water.', 'range'],
  'absorb sell': ['Sellers hit down and price still rose.', 'Someone bought all of it. Those sellers are under water.', 'range'],
  'absorb buy gone': ['Buyers paid up into a falling bar, and price has since got back above them.', PRINT_FREE_MEAN, null],
  'absorb sell gone': ['Sellers hit down into a rising bar, and price has since got back below them.', PRINT_FREE_MEAN, null],
  even: ['Nobody paid up in the last 15 minutes.', 'Both sides took turns, so this adds nothing right now.', null],
  'even marks': ['No side paid up three rows in a row.', 'There were marks here and there, but no zone, so this adds nothing right now.', null],
  'even one': ['No side paid up three rows in a row.', 'One side did more, but in no one place, so this adds nothing right now.', null],
  early: ['Too early to read.', 'This needs three finished 5-minute bars.', null],
};
const PRINT_MIDDLE = 'This is in the middle of today\'s trading, where such marks are close to a coin flip.';
const PRINT_PROOF = 'Untested.';
const PRINT_FACTS = {
  bar: { bought: 'The {h} bar: {n} more bought than sold.', sold: 'The {h} bar: {n} more sold than bought.', same: 'The {h} bar: as much bought as sold.' },
  three: { bought: 'Last three bars: {n} more bought than sold.', sold: 'Last three bars: {n} more sold than bought.', same: 'Last three bars: as much bought as sold.' },
  price: '{u} is at {p}.',
};
const PRINT_CHANGES = {
  'stack buy': '{u} trades back through {a} to {b}.',
  'stack sell': '{u} trades back through {a} to {b}.',
  'stack buy gone': '{u} gets back above {b} and stays there: the zone counts again.',
  'stack sell gone': '{u} gets back below {a} and stays there: the zone counts again.',
  'absorb buy': '{u} gets back above {h}, the top of that bar: the buyers win after all.',
  'absorb sell': '{u} gets back below {l}, the bottom of that bar: the sellers win after all.',
  fresh: 'A new bar shows three marked rows in a row on one side.',
  early: 'Three 5-minute bars have closed.',
};
const PRINT_HOW = [
  'Each cell is contracts sold × bought.',
  'Bold means at least 10 contracts, and at least 3.5 times the orders it met one row away.',
  'The shaded half is the side that did more.',
  'The answer reads the last three finished bars.',
];

/** The longest run of one side's marked rows in a bar: { side, n, lo, hi } (the lowest and highest row), or null under three. */
function tvPrintStack(bar, rows, tall) {
  let best = null;
  for (const side of ['buy', 'sell']) {
    let run = [];
    for (const p of [...rows].reverse()) {
      if (!ofImbalance(bar, p, tall)[side]) continue;
      run = run.length && Math.abs(p - run[run.length - 1] - tall) < 1e-6 ? [...run, p] : [p];
      if (run.length >= PRINT_STACK && (!best || run.length > best.n)) best = { side, n: run.length, lo: run[0], hi: p };
    }
  }
  return best;
}

/** Who paid up in the last three finished 5-minute bars; the newest bar with something wins, and there a push that went nowhere beats a
 *  zone. `n` = how many bars the table shows, which sets how its rows are joined. null without a footprint. */
function tvPrintRead(d, n = PRINT_WIDE) {
  const set = d && FP_SET[d.symbol], foot = (d && d.foot) || {}, all = (foot.bars || []).filter((b) => (b.levels || []).length), done = set ? tvDone(d) : [];
  if (!all.length || !done.length) return null;
  const tick = foot.tick || 0.25, step = (foot.row_ticks || 1) * tick, shown = all.slice(-n), grid = ofPrintGrid(shown, step);
  const px = (x) => tvWhole(d.symbol, x), last = done[done.length - 1], now = last.close, poc = d.session && d.session.poc;
  const bars = shown.map((b, i) => {
    const start = fpNum(b.t) ? b.t : (done.find((m) => m.time_ny === b.time_ny) || {}).t;
    if (!fpNum(start) || start + 300 > last.t + 60 || b.complete === false) return null;
    const mins = done.filter((m) => m.t >= start && m.t < start + 300);
    const ohlc = mins.length ? { open: mins[0].open, close: mins[mins.length - 1].close, high: Math.max(...mins.map((m) => m.high)), low: Math.min(...mins.map((m) => m.low)) } : b;
    let volume = 0, bought = 0, value = 0;
    for (const [p, s, a] of b.levels) { volume += s + a; bought += a - s; value += (p + (step - tick) / 2) * (s + a); }
    const delta = fpNum(b.delta) ? b.delta : bought;
    return { i, ohlc, delta, volume, avg: volume ? value / volume : null, h: fpHm(b.time_ny), cut: OF_EVEN[ofInRth(b.time_ny) ? 'rth' : 'eth'] };
  }).filter(Boolean).slice(-PRINT_BARS);

  const out = { proof: PRINT_PROOF, v: {}, more: [], unit: d.symbol, ...tvFlowClock(d, done), price: now, priceText: px(now), bar: null, delta: bars.reduce((x, b) => x + b.delta, 0), count: bars.length };
  const answer = (code, key, v, at, middle) => {
    const [says, means, lean] = PRINT_SAYS[key];
    return { ...out, code, key, says, means, lean: middle ? null : lean, v: v || {}, bar: at || null, more: middle ? [{ text: PRINT_MIDDLE }] : [] };
  };
  for (const b of [...bars].reverse()) {
    const share = b.volume ? b.delta / b.volume : 0, { open, close, high, low } = b.ohlc;
    const side = close < open && share >= b.cut ? 'buy' : close > open && share <= -b.cut ? 'sell' : '';
    const bar = { h: b.h, delta: b.delta };
    if (side && b.avg !== null) {
      const caught = side === 'buy' ? now < b.avg : now > b.avg;
      return answer(`absorb ${side}`, `absorb ${side}${caught ? '' : ' gone'}`, { h: tvPx(Math.ceil(high)), l: tvPx(Math.floor(low)) }, bar, poc > 0 && Math.abs(b.avg - poc) <= set.tol);
    }
    const s = tvPrintStack(grid.by[b.i], grid.rows, grid.tall);
    if (s) {
      const gone = s.side === 'buy' ? now < s.lo : now >= s.hi + grid.tall;
      return answer(`stack ${s.side}`, `stack ${s.side}${gone ? ' gone' : ''}`, { n: s.n, a: px(s.lo), b: px(s.hi) }, bar, poc > 0 && poc >= s.lo - set.tol && poc <= s.hi + grid.tall + set.tol);
    }
  }
  if (bars.length < PRINT_BARS) return answer('early', 'early');
  const marks = bars.some((b) => grid.rows.some((p) => { const m = ofImbalance(grid.by[b.i], p, grid.tall); return m.buy || m.sell; }));
  const volume = bars.reduce((x, b) => x + b.volume, 0), oneSided = volume && Math.abs(out.delta / volume) >= bars[bars.length - 1].cut;
  return answer('even', marks ? 'even marks' : oneSided ? 'even one' : 'even');
}
function tvPrintFacts(r) {
  if (!r || r.code === 'early') return '';
  const delta = r.bar ? r.bar.delta : r.delta, forms = PRINT_FACTS[r.bar ? 'bar' : 'three'];
  return `${bt(forms[delta > 0 ? 'bought' : delta < 0 ? 'sold' : 'same'], { h: r.bar ? r.bar.h : '', n: Math.abs(delta).toLocaleString('en-US') })} ${bt(PRINT_FACTS.price, { u: r.unit, p: r.priceText })}`;
}
function tvPrintChanges(r) {
  if (!r) return [];
  return [bt(PRINT_CHANGES[r.code === 'early' ? 'early' : PRINT_CHANGES[r.key] ? r.key : 'fresh'], { u: r.unit, ...r.v })];
}
