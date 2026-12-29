// The TrueVision read, kept over the day. Pure: no DOM, no network.
// tvConfluence(brief, book, since) -> the checks behind the brief, each voting for or against its story, and a score.
// tvReadSnapshot(...) -> the first read of the day, small enough to keep. tvReadOutcome(read, path) -> how it fared.
// tvReadChanges(first, now) -> what moved since. None of this is a tested edge: it counts how many signals line up.

// the layers of the lessons' tree the checks belong to: [id, label, how well tested]
const TV_LAYERS = [['env', 'Environment', 'Part tested'], ['dealers', 'Dealers', 'Tested'], ['price', 'Price and money', 'Untested']];
const TV_LAYER_OF = { ivpct: 'env', ivrank: 'env', term: 'env', since: 'price', drift: 'price' }; // every other check is about the dealers

// each check: [id, label, weight]; the check says `leans` 'trend' (dealers chase, the range widens) or 'range' (dealers cap moves) or null
const TV_CHECKS = [
  ['gex', 'Net gamma', 3], ['zero', 'Price against zero gamma', 3], ['hau', 'Hau flip', 2], ['hauNet', 'Hau net gamma', 2], ['pin', 'Hau pin', 1], ['accel', 'Hau accelerator', 1], ['hedge', 'Dealer hedging', 2], ['since', 'Price against the smile since the open', 2],
  ['drift', 'Net drift against price', 1], ['ivpct', 'IV percentile', 1], ['ivrank', 'IV rank', 1], ['term', 'IV term', 1],
];

// the notes that mean the book has no reading at all (a check with a reading that leans neither way is neutral, not missing)
const TV_MISSING = ['No gamma reading.', 'No Hau levels', 'No Hau net gamma', 'No hedging table', 'No opening volatility to compare with.', 'Too early to compare.', 'No drift price line', 'No IV history', 'No term shape'];

/** The stance of a brief: 'trend' (short gamma), 'range' (long gamma) or 'none' (undecided). */
const tvStance = (brief) => (brief && brief.regime.kind === 'short' ? 'trend' : brief && brief.regime.kind === 'long' ? 'range' : 'none');

/** One check's lean from the book: 'trend', 'range' or null (nothing to say), with a short reason. */
function tvCheckLean(id, brief, book, since) {
  const o = book.opt || {}, spot = book.spot;
  const reg = o.regime || {};
  if (id === 'gex') return reg.sign === 'negative' ? ['trend', tx('Net gamma is negative')] : reg.sign === 'positive' ? ['range', tx('Net gamma is positive')] : [null, tx('No gamma reading.')];
  if (id === 'zero') {
    if (reg.vsZero === 'below') return ['trend', tx('Price is below zero gamma')];
    if (reg.vsZero === 'above') return ['range', tx('Price is above zero gamma')];
    return [null, reg.vsZero === 'at' ? tx('Price is on zero gamma') : tx('No gamma reading.')];
  }
  if (id === 'hau') return o.hau && o.hau.flip > 0 && spot > 0 ? (spot > o.hau.flip ? ['range', tx('Price is above the Hau flip')] : ['trend', tx('Price is below the Hau flip')]) : [null, tx('No Hau levels')];
  if (id === 'hauNet') {
    // Hau's own net gamma, read against the classic one: they usually agree, and when they do not the classic walls count for less
    if (!o.hau || !o.hau.net) return [null, tx('No Hau net gamma')];
    const hauKind = o.hau.net < 0 ? 'trend' : 'range';
    const classic = reg.sign === 'negative' ? 'trend' : reg.sign === 'positive' ? 'range' : null;
    return [hauKind, classic && classic !== hauKind ? tx('Hau net gamma disagrees with the classic one') : hauKind === 'trend' ? tx('Hau net gamma is negative') : tx('Hau net gamma is positive')];
  }
  if (id === 'pin' || id === 'accel') {
    // the strike Hau calls the pin (most long gamma) holds price in; the accelerator (most short gamma) speeds moves through it
    const k = o.hau && (id === 'pin' ? o.hau.long : o.hau.short), em = brief.em.etf;
    if (!(k > 0) || !(spot > 0)) return [null, tx('No Hau levels')];
    if (Math.abs(spot - k) > 0.5 * em) return [null, id === 'pin' ? tx('Price is away from the Hau pin') : tx('Price is away from the Hau accelerator')];
    return id === 'pin' ? ['range', tx('Price is near the Hau pin')] : ['trend', tx('Price is near the Hau accelerator')];
  }
  if (id === 'hedge') {
    const h = tvHedgeRead(book, brief); // the same read as the Hedging tab
    return h ? [h.lean, tx(h.says)] : [null, tx('No hedging table')];
  }
  if (id === 'since') {
    const r = tvBeliefRead(book, since); // the same read as the Volatility tab, too early and no opening reading included
    return [r.lean, tx(r.says)];
  }
  if (id === 'drift') {
    // the same reading as the Net drift tab: the last half hour's money against price, not the height of the lines
    const m = tvMoneyRead(o.drift, brief.em && spot > 0 ? brief.em.etf / spot : 0);
    if (!m || m.noPrice) return [null, tx('No drift price line')];
    return [m.lean, tx(m.says)];
  }
  const r = o.ivRank;
  if (id === 'ivpct') return r && r.pct !== null ? (r.pct >= 80 ? ['trend', tx('IV percentile is high')] : r.pct <= 30 ? ['range', tx('IV percentile is low')] : [null, tx('IV percentile is in the middle')]) : [null, tx('No IV history')];
  if (id === 'ivrank') return r && r.rank !== null ? (r.rank >= 50 ? ['trend', tx('IV rank is high')] : r.rank <= 25 ? ['range', tx('IV rank is low')] : [null, tx('IV rank is in the middle')]) : [null, tx('No IV history')];
  if (id === 'term') return o.shape === 'inverted' ? ['trend', tx('Term inverted: the market pays up for now')] : o.shape === 'normal' || o.shape === 'contango' ? ['range', tx('Term normal: calm and mean-reverting')] : [null, tx('No term shape')];
  return [null, ''];
}

/** The confluence of a brief: { stance, checks: [{ id, label, weight, leans, vote, note }], agree, against, none, checked, total, trend, range, lean, strength,
 *  forList, againstList }. vote is 'agree' / 'against' with the stance of the brief, or 'none' when the check has nothing to say or the stance is undecided. */
function tvConfluence(brief, book, since) {
  if (!brief || !book || !book.opt) return null;
  const stance = tvStance(brief);
  const checks = TV_CHECKS.map(([id, label, weight]) => {
    const layer = TV_LAYER_OF[id] || 'dealers';
    const [leans, note] = tvCheckLean(id, brief, book, since);
    return { id, layer, label: tx(label), weight, leans, missing: !leans && TV_MISSING.some((m) => tx(m) === note), vote: !leans || stance === 'none' ? 'none' : leans === stance ? 'agree' : 'against', note };
  });
  const count = (f) => checks.filter(f).length;
  const agree = count((c) => c.vote === 'agree'), against = count((c) => c.vote === 'against');
  const trend = count((c) => c.leans === 'trend'), range = count((c) => c.leans === 'range');
  const checked = stance === 'none' ? trend + range : agree + against;
  const share = stance === 'none' || !checked ? 0 : agree / checked;
  const strength = stance === 'none' ? 'split' : !checked ? 'none' : share >= 0.75 ? 'strong' : share >= 0.55 ? 'moderate' : 'weak';
  const byWeight = (a, b) => b.weight - a.weight;
  const layers = TV_LAYERS.map(([id, label, tested]) => {
    const own = checks.filter((c) => c.layer === id), a = own.filter((c) => c.vote === 'agree').length, x = own.filter((c) => c.vote === 'against').length;
    return { id, label, tested, checks: own, agree: a, against: x, checked: stance === 'none' ? own.filter((c) => c.leans).length : a + x };
  });
  return { stance, checks, layers, agree, against, none: checks.length - checked, checked, total: checks.length, trend, range, share, strength,
    forList: checks.filter((c) => c.vote === 'agree').sort(byWeight), againstList: checks.filter((c) => c.vote === 'against').sort(byWeight) };
}

// what each leaf of the lessons' tree expects of price: a side, and where it is wrong. Leaves that expect no direction have none.
const TV_LEAF_SIDE = { fade: 'range', calm: 'none', sell: 'down', bounce: 'up', wait: 'none', dips: 'up' };

/** Key dealer walls from a book in the brief's price unit, for tracking intraday wall rolls. */
function tvBookWalls(book) {
  const lv = (book && book.levels) || [], pick = (n) => { const l = lv.find((x) => x.name === n); return l ? (book.ratio ? l.future : l.etf) : null; };
  return { cw: pick('Call wall'), gpw: pick('Gamma put'), pw: pick('Put wall'), mag: pick('Magnet') };
}

/** The first read of the day, small enough to keep: what was said, where, and what would prove it wrong. */
function tvReadSnapshot(brief, conf, leaf, book) {
  if (!brief || !conf || !leaf) return null;
  const side = TV_LEAF_SIDE[leaf.id] || 'none';
  const zero = brief.keyLevels.find((l) => l.names.includes('Zero gamma'));
  const at = (l) => (book.ratio ? l.future : l.etf);
  let invalid = null; // the line that, once crossed, ends the read
  if (leaf.id === 'sell') invalid = { price: zero ? at(zero) : brief.pivot && brief.pivot.price, dir: 'above' };
  else if (leaf.id === 'fade' || leaf.id === 'dips') invalid = { price: zero ? at(zero) : brief.pivot && brief.pivot.price, dir: 'below' };
  else if (leaf.id === 'bounce') invalid = { price: brief.down[0] ? brief.down[0].price : brief.pivot && brief.pivot.price, dir: 'below' };
  if (invalid && !(invalid.price > 0)) invalid = null;
  // a range read has no targets, but breaking the upside wall/edge invalidates the range
  const cap = side === 'range' ? (brief.up[0] ? brief.up[0].price : brief.em && brief.em.high) || null : null;
  const targets = side === 'up' ? brief.up.map((t) => t.price) : side === 'down' ? brief.down.map((t) => t.price) : [];
  return {
    date: book.date, ticker: book.ticker, time: book.time, unit: brief.unit, spot: brief.spot, emPts: brief.emPts,
    ts: book.date && book.time ? Math.round(nyMoment(book.date, book.time) / 1000) : 0,
    stance: conf.stance, side, leaf: leaf.id, title: leaf.title, why: leaf.why, wrong: leaf.wrong, headline: brief.headline,
    pivot: brief.pivot ? brief.pivot.price : null, targets, invalid, cap,
    walls: tvBookWalls(book), netGex: book && book.opt && book.opt.totals ? book.opt.totals.gex : null,
    score: { agree: conf.agree, against: conf.against, checked: conf.checked, total: conf.total, strength: conf.strength },
    votes: Object.fromEntries(conf.checks.map((c) => [c.id, c.vote])),
  };
}

/** How a kept read fared on the price path after it: [[epoch seconds, price]] (the future's minutes).
 *  { status, reached, targets, best, adverse, invalidAt, closed, facts }. Status: open, working, hit, held (a range read still inside its line),
 *  reached (the day ended with some targets reached and the line never crossed), partial (a target reached, then the line lost), invalidated, missed
 *  (the day ended with nothing), none (no direction was called), nodata (a read kept in ETF prices has none: the path is the future's). */
function tvReadOutcome(read, path) {
  if (!read) return null;
  if (read.unit && read.unit === read.ticker) path = [];
  const after = (path || []).filter((p) => Array.isArray(p) && p[0] >= read.ts - 120 && Number.isFinite(p[1]));
  const close = read.date ? nyMoment(read.date, tvCloseAt(read.date)) / 1000 : 0;
  const last = after[after.length - 1];
  const closed = !!(last && close && last[0] >= close - 120);
  const sign = read.side === 'down' ? -1 : 1;
  // the price line runs a few minutes behind the book: with points but none after the read yet, the read is simply open
  if (!after.length) return { status: read.side === 'none' ? 'none' : (path || []).length ? 'open' : 'nodata', reached: [], targets: read.targets, best: 0, adverse: 0, invalidAt: null, closed, facts: [] };
  let best = 0, adverse = 0, invalidAt = null, invalidPx = null;
  const reached = [];
  for (const [ts, px] of after) {
    const move = (px - read.spot) * (read.side === 'none' || read.side === 'range' ? 1 : sign);
    if (read.side === 'up' || read.side === 'down') { best = Math.max(best, move); adverse = Math.min(adverse, move); }
    else { best = Math.max(best, Math.abs(px - read.spot)); }
    if (!invalidAt && read.invalid && (read.invalid.dir === 'above' ? px > read.invalid.price : px < read.invalid.price)) { invalidAt = ts; invalidPx = px; }
    if (!invalidAt && read.side === 'range' && read.cap > 0 && px > read.cap) { invalidAt = ts; invalidPx = px; }
    read.targets.forEach((t, i) => { if (!reached[i] && (read.side === 'up' ? px >= t : px <= t) && !invalidAt) reached[i] = ts; });
  }
  const hits = reached.filter(Boolean).length;
  let status;
  if (read.side === 'none') status = 'none';
  else if (invalidAt) status = hits ? 'partial' : 'invalidated';
  else if (read.side === 'range') status = closed ? 'held' : 'open';
  else if (hits === read.targets.length && hits) status = 'hit';
  else if (hits) status = closed ? 'reached' : 'working';
  else status = closed ? 'missed' : 'open';
  const rd = (x) => Math.round(x * 100) / 100;
  const facts = [];
  if (read.side === 'up' || read.side === 'down') {
    read.targets.forEach((t, i) => {
      const span = Math.abs(t - read.spot) || 1;
      facts.push({ target: t, at: reached[i] || null, progress: reached[i] ? 1 : Math.max(0, Math.min(0.99, best / span)) });
    });
    if (adverse < 0) facts.push({ adverse: rd(-adverse) });
  }
  if (read.side === 'range') facts.push({ range: rd(best) });
  const move = last[1] - read.spot;
  return { status, reached, targets: read.targets, best: rd(best), adverse: rd(adverse), invalidAt, invalidPx, closed, facts, now: last[1], move: rd(move) };
}

/** What moved since the first read: { flips, pivotMoved, pivot, leafChanged, walls, same } from the kept votes and the book now. Prices are compared in the
 *  unit the read was kept in, whatever unit is on screen; a book that cannot be put in it has no prices to compare. */
function tvReadChanges(first, brief, conf, leaf, book) {
  if (!first || !brief || !conf) return null;
  const own = book ? tvBookIn(book, first.unit) : null, then = own && own !== book ? tvBrief(own) : own || brief.unit === first.unit ? brief : null;
  const flips = conf.checks.filter((c) => first.votes && first.votes[c.id] && first.votes[c.id] !== c.vote).map((c) => ({ id: c.id, label: c.label, from: first.votes[c.id], to: c.vote, note: c.note }));
  const pivotMoved = first.pivot !== null && then && then.pivot && Math.abs(then.pivot.price - first.pivot) > Math.max(then.emPts * 0.1, 0.01);
  const nowWalls = first.walls && own ? tvBookWalls(own) : null, strike = own && own.ratio ? own.ratio : 1; // the ratio drifts through the day: only another strike is a move
  const walls = nowWalls ? [['cw', 'Call wall'], ['gpw', 'Gamma put'], ['pw', 'Put wall'], ['mag', 'Magnet']]
    .filter(([k]) => first.walls[k] > 0 && nowWalls[k] > 0 && Math.abs(nowWalls[k] - first.walls[k]) >= strike / 2)
    .map(([k, name]) => ({ name, from: first.walls[k], to: nowWalls[k] })) : [];
  return { flips, pivotMoved: !!pivotMoved, pivot: pivotMoved ? then.pivot.price : null, leafChanged: !!leaf && leaf.id !== first.leaf, walls, same: !flips.length && !pivotMoved && !walls.length && !(leaf && leaf.id !== first.leaf) };
}
