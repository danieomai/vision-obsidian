// ---------- TrueVision's dealer tabs, explained: hedging, the close, the pushed and slowed strikes, the levels ----------
// One read per question; the tab, the agreement count and later the brief all call it, so they cannot say different things.
// A read is { code, says, means, lean, proof, v, more } plus its figures; the Facts and Changes beside it put today's numbers in.
// The cut-offs are ours: cautious picks, not measured.

const HEDGE_FLAT = 0.1; // a side under this share of the bigger one barely moves dealers
const HEDGE_LEAN = 1.5; // one side is heavier when it is this many times the other
const CLOSE_FROM = 120; // minutes before the close: the card appears
const CLOSE_LATE = 15; // minutes before it: too late to read
const CLOSE_PICTURE = 240; // and its picture starts this long before
const CLOSE_NEAR = 0.002; // at the strike: within this share of price
const CLOSE_LEFT = 3600; // seconds looked back for a crossing
const CLOSE_STALE = 900; // a price line this far behind the book says nothing about now
const FORCE_EM = 1.5; // strikes worth naming: within this many expected moves,
const FORCE_MIN = 0.01; // or this share of price when the move is smaller
const FORCE_CLEAR = 2; // a classic strike stands out at this many times the median
const FORCE_SMALL = 0.25; // the other force is small when no strike of its own is a quarter of the book's biggest
const LEVEL_FAR = 1.5; // no level this side within this many expected moves
const LEVEL_TOL = 0.0005; // at a level, as a share of price, where the future has no width of its own
const ZERO_NEAR = 0.0015; // around zero gamma, as in the brief

const HEDGE_SIDES_MEAN = {
  fall: 'A fall has more help than a rise. That is about how far each can go, not which one comes.',
  rise: 'A rise has more help than a fall. That is about how far each can go, not which one comes.',
};
// what a fall meets, then a rise: [says, means, lean]
const HEDGE_SAYS = {
  'push push': ['Dealers push the move, both ways.', 'Moves can run further than usual, so standing in front of one early is the weak side.', 'trend'],
  'slow slow': ['Dealers slow the move, both ways.', 'Moves tend to fade, so a break needs more proof than usual.', 'range'],
  'push slow': ['Dealers push a fall and slow a rise.', HEDGE_SIDES_MEAN.fall, null],
  'slow push': ['Dealers slow a fall and push a rise.', HEDGE_SIDES_MEAN.rise, null],
  'push flat': ['Dealers push a fall. A rise barely moves them.', HEDGE_SIDES_MEAN.fall, null],
  'flat push': ['Dealers push a rise. A fall barely moves them.', HEDGE_SIDES_MEAN.rise, null],
  'slow flat': ['Dealers slow a fall. A rise barely moves them.', 'A fall meets buying from dealers. A rise is on its own.', null],
  'flat slow': ['Dealers slow a rise. A fall barely moves them.', 'A rise meets selling from dealers. A fall is on its own.', null],
};
const HEDGE_HEAVY = {
  'push fall': 'The fall would be pushed harder than the rise.', 'push rise': 'The rise would be pushed harder than the fall.',
  'slow fall': 'The fall would be slowed harder than the rise.', 'slow rise': 'The rise would be slowed harder than the fall.',
};
const HEDGE_SPLIT = 'Net gamma says the opposite of this table. Until they agree, trust neither.';
const HEDGE_PROOF = 'Tested on 500 sessions: with dealers pushing, days ran about 1.6 times as far. Up or down was a coin flip.';
const HEDGE_FACTS = {
  'down sell': ['{u} down {a}%: they sell about {b}.', '{u} down {a}%: they sell about {b}, or {n} contracts.'],
  'down buy': ['{u} down {a}%: they buy about {b}.', '{u} down {a}%: they buy about {b}, or {n} contracts.'],
  'up sell': ['Up {a}%: they sell about {b}.', 'Up {a}%: they sell about {b}, or {n} contracts.'],
  'up buy': ['Up {a}%: they buy about {b}.', 'Up {a}%: they buy about {b}, or {n} contracts.'],
  'down none': ['{u} down {a}%: they barely trade.'],
  'up none': ['Up {a}%: they barely trade.'],
};
const HEDGE_CHANGES = {
  short: '{u} gets back above {z} and stays there: dealers lean toward slowing moves.',
  long: '{u} drops below {z} and stays there: dealers lean toward pushing moves.',
  zero: '{u} moves clearly away from {z}: then one side is in charge.',
  none: 'The sign flips at the next refresh: then this no longer holds.',
  split: 'Net gamma and this table point the same way again.',
  vex: 'Volatility drops fast: dealers buy back hedges, which can lift price.',
};
const HEDGE_HOW = [
  'Each row is what dealers must trade to stay even if price goes there.',
  'Dealers trading the same way as price push the move. Trading the other way slows it.',
  'Compare the two sides: the bigger one has the stronger effect.',
  'The size says how far, never which way.',
  'It changes through the day as options trade.',
];
const HEDGE_MISSING = 'No hedging table for this market yet.';

const CLOSE_PROOF = 'Part tested: research found the last half hour tends to carry on when dealers push moves. The pin itself is not tested.';
const CLOSE_SAYS = {
  'near long': ['The conditions favour a pin near {k}.', 'Moves away from it tend to be pulled back until the last half hour.', 'range'],
  'near short': ['Price is at the day\'s biggest strike, but dealers push moves.', 'Do not lean on a pin here. Whichever way it leaves, the move gets help.', 'trend'],
  'near zero': ['Price is at the day\'s biggest strike and dealers have no clear side.', 'It can hold or go. Wait until it leaves.', null],
  'left short': ['Price has left {k}, and dealers push the move along.', 'The move can have another leg. Being late in the day does not bring it back by itself.', 'trend'],
  'left long': ['Price has left {k}, but dealers slow moves.', 'A drift back is possible, a fast run is less likely.', 'range'],
  'left zero': ['Price has left {k}.', 'Dealers have no clear side, so do not count on it coming back.', null],
  'away long': ['No pin yet, and dealers slow moves.', 'Expect a slow end unless price reaches {k}.', 'range'],
  'away short': ['No pin today.', 'Dealers push moves and no big strike is close enough to hold price.', 'trend'],
  'away zero': ['No pin today.', 'Dealers have no clear side into the close.', null],
  late: ['Too late to read.', 'In the last minutes the time decay figure jumps about and is not real buying or selling.', null],
};
const CLOSE_FACTS = {
  strike: 'Biggest strike expiring today: {k}, {n} points away.',
  buy: 'Time decay alone has dealers buying about {a} by {t}.',
  sell: 'Time decay alone has dealers selling about {a} by {t}.',
};
const CLOSE_CHANGES = {
  near: '{u} gets more than {n} points from {k} and stays there.',
  away: '{u} comes back to {k} and stops there: a pin is on again.',
};

const FORCE_PROOF = 'Tested on 500 sessions: price reacts at big strikes, but about one session in three closed past them.';
const FORCE_SAYS = {
  both: ['Price is slowed near {a} and pushed near {b}.', 'Near {a} moves tend to stall. If {b} gives way the move can speed up, so do not lean on it.', null],
  brake: ['Price is slowed near {a}.', 'Moves tend to stall there. Nothing nearby would speed one up.', 'range'],
  'brake only': ['Price is slowed near {a}.', 'Moves tend to stall there.', 'range'],
  push: ['Price is pushed along near {b}.', 'A move through it can speed up, and nothing nearby would slow it.', 'trend'],
  'push only': ['Price is pushed along near {b}.', 'A move through it can speed up.', 'trend'],
  none: ['No strike nearby stands out.', 'Dealers are spread thin here, so these strikes say little today.', null],
};
const FORCE_SPLIT = 'The two ways of counting disagree on the sign. Trust Hau\'s, and trust the walls less.';
const FORCE_FACTS = {
  'above below': '{a} is {n} points above price, {b} is {m} points below.',
  'below above': '{a} is {n} points below price, {b} is {m} points above.',
  'above above': '{a} is {n} points above price, {b} is {m} points above.',
  'below below': '{a} is {n} points below price, {b} is {m} points below.',
  above: '{a} is {n} points above price.',
  below: '{a} is {n} points below price.',
  at: '{a} is right at price.',
  hau: 'Hau count: from who bought and who sold.',
  classic: 'Classic count: from open contracts.',
  'hau classic': '{a} comes from the Hau count (who bought and who sold), {b} from the classic one (open contracts).',
  'classic hau': '{a} comes from the classic count (open contracts), {b} from the Hau one (who bought and who sold).',
};
const FORCE_CHANGES = {
  push: '{u} goes through {b} and holds beyond it: the push is on.',
  brake: '{u} settles beyond {a}: the brake has failed.',
};
const FORCE_HOW = [
  'Each bar is the dealers\' gamma at one strike, with calls and puts apart when the data has them.',
  'Where the two add up positive dealers tend to slow price, where negative they tend to push it.',
  'Hau counts it another way. When the two disagree on the sign, trust Hau\'s and trust the walls less.',
  'A strike is a place to watch, not a wall. Price can go straight through it.',
];
const FORCE_OTHER = {
  dex: 'What dealers already hold. Watch it change, do not trade its sign.',
  vex: 'Matters while volatility moves: falling volatility has dealers buying.',
  cex: 'Matters after {t}, and not in the last minutes.',
};
const FORCE_BARS = 'The bars are the classic count. The answer above uses Hau\'s strikes.';
const FORCE_MISSING = 'No strike exposure or Hau levels for this market yet.';

const LEVELS_WEAK_MEAN = 'Only open interest or max pain is in the way, so there is less to lean on.';
const LEVELS_SAYS = {
  at: ['Price is at {a}.', 'This is where a reaction counts. Watch what price does here; touching it is not a signal.', null],
  between: ['Price is between {b} and {a}.', 'There is little to act on until it reaches one of them.', null],
  above: ['No level above until {a}.', 'Nothing marked is in the way, so there is less to lean on.', null],
  'above all': ['Price is above every level.', 'Nothing marked is in the way, so there is less to lean on.', null],
  below: ['No level below until {b}.', 'Nothing marked is in the way, so there is less to lean on.', null],
  'below all': ['Price is below every level.', 'Nothing marked is in the way, so there is less to lean on.', null],
  'above weak': ['No gamma level above until {a}.', LEVELS_WEAK_MEAN, null],
  'above all weak': ['Price is above every gamma level.', LEVELS_WEAK_MEAN, null],
  'below weak': ['No gamma level below until {b}.', LEVELS_WEAK_MEAN, null],
  'below all weak': ['Price is below every gamma level.', LEVELS_WEAK_MEAN, null],
};
const LEVELS_STACK = '{a} counts for more: two kinds of level meet there.';
const LEVELS_FACTS = {
  at: '{a}: {names}, where price is now.',
  above: '{a}: {names}, {n} points above.',
  below: '{a}: {names}, {n} points below.',
};
const LEVELS_CHANGES = {
  through: '{u} goes through {a} and the next two 5-minute closes stay beyond it: then {a} has given way.',
  redrawn: 'The levels are redrawn as options trade, so read them again after a big move.',
};
const LEVELS_MISSING = 'No levels for this market yet.';

/** A price inside a sentence: a level is a zone, so whole points on the index futures, one decimal elsewhere. */
const tvWhole = (fut, x) => tvPx(FP_SET[fut] ? Math.round(x) : Math.round(x * 10) / 10);
/** How a book's prices are shown: on the future when it has a ratio, else on the ETF. `tol` is how close counts as at a level, in ETF
 *  dollars; a book switched to ETF prices keeps its future's width (`baseRatio`), so the switch never changes a read. */
function tvUnits(b) {
  const r = b.ratio || null, base = b.baseRatio || r, set = FP_SET[b.future];
  const price = (etf) => (r ? futTick(b.future, etf * r) : Math.round(etf * 100) / 100);
  const pts = (d) => (r ? Math.round(d) : Math.round(d * 100) / 100);
  return {
    unit: r ? b.future : b.ticker,
    price,
    say: (etf) => (r ? tvWhole(b.future, etf * r) : tvPx(price(etf))), // in a sentence
    pts: (d) => pts(d * (r || 1)),
    // measured between the prices shown, so a distance agrees with the ladder
    gap: (etfA, etfB) => pts(Math.abs(price(etfA) - price(etfB))),
    tol: set && base ? set.tol / base : b.spot * LEVEL_TOL,
  };
}
const tvSize = (usd) => tvMoney(usd).replace(/^[+−]/, '');
/** The dealers' flip line: zero gamma, else the Hau flip, else none. */
const tvZeroLine = (b) => ['Zero gamma', 'Hau flip'].map((n) => (b.levels || []).find((l) => l.name === n && l.etf > 0)).find(Boolean) || null;

/** Do dealers slow the move or push it: the hedge table's rows nearest 1% each way. */
function tvHedgeRead(b, br) {
  const o = b && b.opt;
  if (!o || !br) return null;
  const near = (sign) => (o.hedge || []).filter((r) => r.move * sign > 0).sort((x, y) => Math.abs(Math.abs(x.move) - 1) - Math.abs(Math.abs(y.move) - 1))[0];
  const dn = near(-1), up = near(1);
  if (!dn || !up || dn.usd === null || up.usd === null) return null;
  const big = Math.max(Math.abs(dn.usd), Math.abs(up.usd)), small = Math.min(Math.abs(dn.usd), Math.abs(up.usd));
  if (!big) return null;
  // the same way as price pushes it
  const side = (usd, sameWay) => (Math.abs(usd) < HEDGE_FLAT * big ? 'flat' : sameWay ? 'push' : 'slow');
  const fall = side(dn.usd, dn.usd < 0), rise = side(up.usd, up.usd > 0), code = `${fall} ${rise}`, kind = br.regime.kind;
  let [says, means, lean] = HEDGE_SAYS[code];
  const heavy = fall === rise && big >= HEDGE_LEAN * small ? (Math.abs(dn.usd) > Math.abs(up.usd) ? 'fall' : 'rise') : '';
  const split = (kind === 'long' && code === 'push push') || (kind === 'short' && code === 'slow slow');
  if (split) lean = null;
  const more = [heavy && { text: HEDGE_HEAVY[`${fall} ${heavy}`] }, split && { text: HEDGE_SPLIT }].filter(Boolean);

  const u = tvUnits(b), mult = TV_MULT[b.future];
  const contracts = (r) => (b.ratio && mult && r.spot > 0 ? Math.round(Math.abs((r.usd * 1e6) / (r.spot * b.ratio * mult))) : 0); // shown to two figures: it is an estimate
  // a line on the wrong side of price for its sentence is no use: fall back to the sign itself
  const zl = tvZeroLine(b), z = zl && zl.etf, spot = b.spot;
  const fits = z && (kind === 'short' ? spot < z : kind === 'long' ? spot > z : Math.abs(spot - z) / spot < ZERO_NEAR || (o.regime || {}).vsZero === 'at');
  const t = o.totals || {};
  return {
    code, says, means, lean, proof: HEDGE_PROOF, v: {}, more, heavy, split,
    unit: u.unit, dn: { ...dn, n: contracts(dn) }, up: { ...up, n: contracts(up) },
    flip: split ? 'split' : fits ? kind : 'none', z: fits ? u.say(z) : '',
    vex: Number.isFinite(t.vex) && Number.isFinite(t.gex) && t.vex > 0 && t.vex >= Math.abs(t.gex), // a negative one works the other way round
  };
}

function tvHedgeFacts(h) {
  if (!h) return '';
  const say = (dir, r) => {
    const forms = HEDGE_FACTS[`${dir} ${r.usd > 0 ? 'buy' : r.usd < 0 ? 'sell' : 'none'}`];
    return bt(forms[r.n > 1 && forms[1] ? 1 : 0], { u: h.unit, a: Math.abs(r.move), b: tvSize(r.usd), n: Number(r.n.toPrecision(2)).toLocaleString('en-US') });
  };
  return `${say('down', h.dn)} ${say('up', h.up)}`;
}
function tvHedgeChanges(h) {
  if (!h) return [];
  const v = { u: h.unit, z: h.z };
  return [bt(HEDGE_CHANGES[h.flip], v), ...(h.vex ? [bt(HEDGE_CHANGES.vex, v)] : [])];
}

/** Pin or break into the close. `path` = the drift's price rows [epoch seconds, price on the future]; null before the
 *  last two hours (14:00, or 11:00 on an early-close day)
 *  or without a strike expiring today. */
function tvCloseRead(b, br, path) {
  const o = b && b.opt, f = o && o.front, time = String((b && b.time) || '');
  const close = tvCloseAt(b && b.date);
  if (!br || !f || !(b.spot > 0) || time < tvHmLess(close, CLOSE_FROM) || f.dte !== 0 || !(f.magnet > 0)) return null;
  const k = f.magnet, u = tvUnits(b), ratio = b.baseRatio || b.ratio || null;
  const now = b.date ? nyMoment(b.date, time) / 1000 : null;
  let rows = ratio ? (path || []).filter((p) => now === null || p[0] <= now + 60) : [];
  if (rows.length && now !== null && rows[rows.length - 1][0] < now - CLOSE_STALE) rows = [];
  const near = Math.abs(b.spot - k) / b.spot <= CLOSE_NEAR + 1e-12, side = Math.sign(b.spot - k);
  const end = rows.length ? rows[rows.length - 1][0] : 0;
  const left = !near && rows.some((p) => p[0] >= end - CLOSE_LEFT && Math.sign(p[1] - k * ratio) === -side);
  const code = time >= tvHmLess(close, CLOSE_LATE) ? 'late' : `${near ? 'near' : left ? 'left' : 'away'} ${br.regime.kind}`;
  const [says, means, lean] = CLOSE_SAYS[code];
  const since = b.date ? nyMoment(b.date, tvHmLess(close, CLOSE_PICTURE)) / 1000 : 0;
  return {
    code, says, means, lean, proof: CLOSE_PROOF, v: { k: u.say(k) }, more: [], unit: u.unit, k: u.price(k), close,
    away: u.gap(b.spot, k), width: u.pts(b.spot * CLOSE_NEAR), charm: o.charm ? o.charm.usd : null,
    pts: rows.filter((p) => p[0] >= since).map((p) => [p[0], b.ratio ? p[1] : Math.round((p[1] / ratio) * 100) / 100]),
  };
}
function tvCloseFacts(c) {
  if (!c) return '';
  const strike = bt(CLOSE_FACTS.strike, { k: c.v.k, n: c.away });
  return c.code === 'late' || !c.charm ? strike : `${strike} ${bt(c.charm > 0 ? CLOSE_FACTS.buy : CLOSE_FACTS.sell, { a: tvSize(c.charm), t: c.close })}`;
}
function tvCloseChanges(c) {
  if (!c || c.code === 'late') return [];
  return [bt(c.code.startsWith('near') ? CLOSE_CHANGES.near : CLOSE_CHANGES.away, { u: c.unit, k: c.v.k, n: c.width })];
}

/** Where dealers slow price and where they push it, within reach of the day: Hau's strikes first, else a classic strike that stands out. */
function tvForceRead(b, br) {
  const o = b && b.opt;
  if (!o || !br || !(b.spot > 0)) return null;
  const spot = b.spot, reach = Math.max(FORCE_EM * br.em.etf, FORCE_MIN * spot);
  const inReach = (k) => k > 0 && Math.abs(k - spot) <= reach + 1e-9;
  const all = o.exposure || {}, exp = [all.all, all['0dte']].find((e) => e && Array.isArray(e.gex));
  const book = exp ? tvExposureRows(exp, 'gex', spot, Infinity).rows.filter((r) => r.net) : [], rows = book.filter((r) => inReach(r.k));
  const top = (list) => list.reduce((m, r) => Math.max(m, Math.abs(r.net)), 0);
  const sizes = rows.map((r) => Math.abs(r.net)).sort((x, y) => x - y), mid = sizes.length >> 1;
  const median = sizes.length % 2 ? sizes[mid] : (sizes[mid - 1] + sizes[mid]) / 2;
  const classic = (sign) => {
    const best = rows.filter((r) => r.net * sign > 0).sort((x, y) => Math.abs(y.net) - Math.abs(x.net))[0];
    return best && Math.abs(best.net) >= FORCE_CLEAR * median ? { etf: best.k, source: 'classic' } : null;
  };
  const hau = (k) => (inReach(k) ? { etf: k, source: 'hau' } : null);
  let brake = hau(o.hau && o.hau.long) || classic(1), push = hau(o.hau && o.hau.short) || classic(-1);
  // one strike named for both: the classic net there decides, and without one neither is named
  if (brake && push && Math.abs(brake.etf - push.etf) < 1e-9) {
    const at = rows.find((r) => Math.abs(r.k - brake.etf) < 1e-9);
    brake = at && at.net > 0 ? brake : null;
    push = at && at.net < 0 ? push : null;
  }
  if (!rows.length && !brake && !push) return null;
  const u = tvUnits(b);
  const put = (x) => x && { ...x, price: u.say(x.etf), pts: u.gap(x.etf, spot), side: x.etf > spot ? 'above' : 'below' };
  brake = put(brake);
  push = put(push);
  const code = brake && push ? 'both' : brake ? 'brake' : push ? 'push' : 'none';
  // "nothing nearby" of the other force: only when its strikes in reach are there to see, and small
  const small = (sign) => rows.length > 0 && top(rows.filter((r) => r.net * sign > 0)) < FORCE_SMALL * top(book);
  const [says, means, lean] = FORCE_SAYS[(code === 'brake' && !small(-1)) || (code === 'push' && !small(1)) ? `${code} only` : code];
  const net = o.hau && o.hau.net, gex = o.totals && o.totals.gex;
  const split = !!(net && gex) && Math.sign(net) !== Math.sign(gex);
  return { code, says, means, lean, proof: FORCE_PROOF, v: { a: brake ? brake.price : '', b: push ? push.price : '' }, more: split ? [{ text: FORCE_SPLIT }] : [], unit: u.unit, brake, push, split };
}
function tvForceFacts(f) {
  if (!f || f.code === 'none') return '';
  const { brake, push } = f, one = (x) => bt(FORCE_FACTS[x.pts ? x.side : 'at'], { a: x.price, n: x.pts });
  const where = brake && push && brake.pts && push.pts
    ? bt(FORCE_FACTS[`${brake.side} ${push.side}`], { a: f.v.a, n: brake.pts, b: f.v.b, m: push.pts })
    : [brake, push].filter(Boolean).map(one).join(' ');
  const sources = [...new Set([brake, push].filter(Boolean).map((x) => x.source))];
  const from = sources.length === 1 ? tx(FORCE_FACTS[sources[0]]) : bt(FORCE_FACTS[`${brake.source} ${push.source}`], f.v);
  return `${where} ${from}`;
}
function tvForceChanges(f) {
  if (!f) return [];
  const v = { u: f.unit, a: f.v.a, b: f.v.b };
  return [f.push && bt(FORCE_CHANGES.push, v), f.brake && bt(FORCE_CHANGES.brake, v)].filter(Boolean);
}

/** Which prices matter: the level price is at, else the next one each way. Open interest alone is not a level. */
function tvLevelsRead(b, br) {
  if (!b || !br || !(b.spot > 0)) return null;
  const u = tvUnits(b), spot = b.spot, ladder = tvLadder(b.levels, b), rungs = ladder.filter((r) => !r.weak);
  if (!rungs.length) return null;
  const gap = (r) => Math.abs(r.etf - spot), closest = (list) => [...list].sort((x, y) => gap(x) - gap(y))[0] || null;
  const inTol = (r) => gap(r) <= u.tol + 1e-9;
  const at = closest(rungs.filter(inTol)), up = closest(rungs.filter((r) => !inTol(r) && r.etf > spot)), down = closest(rungs.filter((r) => !inTol(r) && r.etf < spot));
  const far = (r) => gap(r) > LEVEL_FAR * br.em.etf;
  const code = at ? 'at' : !up || (down && far(up) && !far(down)) ? 'above' : !down || (far(down) && !far(up)) ? 'below' : 'between';
  const key = (code === 'above' && !up) || (code === 'below' && !down) ? `${code} all` : code;
  const weak = ladder.some((r) => r.weak && (code === 'above' ? r.etf > spot && !(up && r.etf > up.etf) : code === 'below' && r.etf < spot && !(down && r.etf < down.etf)));
  const [says, means, lean] = LEVELS_SAYS[weak ? `${key} weak` : key];
  const rung = (r) => r && { etf: r.etf, price: u.say(r.etf), names: r.names.map((n) => n.name), pts: u.gap(r.etf, spot), layers: r.layers };
  const out = { at: rung(at), up: rung(up), down: rung(down) };
  const v = { a: out.at ? out.at.price : out.up ? out.up.price : '', b: out.down ? out.down.price : '' };
  const more = [out.at, out.up, out.down].filter((r) => r && r.layers > 1).map((r) => ({ text: LEVELS_STACK, v: { a: r.price } }));
  return { code, says, means, lean, proof: FORCE_PROOF, v, more, unit: u.unit, ...out, nearest: rung(closest([at, up, down].filter(Boolean))) };
}
function tvLevelsFacts(l) {
  if (!l) return '';
  const say = (side, r) => r && bt(LEVELS_FACTS[side], { a: r.price, names: r.names.map((n) => tx(n)).join(' · '), n: r.pts });
  return [say('at', l.at), say('above', l.up), say('below', l.down)].filter(Boolean).join(' ');
}
function tvLevelsChanges(l) {
  if (!l) return [];
  return [bt(LEVELS_CHANGES.through, { u: l.unit, a: l.nearest.price }), tx(LEVELS_CHANGES.redrawn)];
}
/** The ladder cut for the picture: three levels each side, plus the flip line and any stacked level inside the expected move. */
function tvLevelsCut(rungs, b) {
  const live = rungs.filter((r) => !r.weak), zl = tvZeroLine(b);
  const keep = new Set([
    ...live.filter((r) => r.etf > b.spot).slice(-3),
    ...live.filter((r) => r.etf <= b.spot).slice(0, 3),
    ...live.filter((r) => (r.layers > 1 && r.inEm) || (zl && Math.abs(r.etf - zl.etf) < 1e-9)),
  ]);
  return rungs.filter((r) => keep.has(r));
}
