// The TrueVision brief: the Option API book read the way "The Range" lessons read it. Pure: no DOM, no network.
// tvBrief(book) -> what kind of day the book describes, the key levels, the pivot and the targets each side of it.
// tvSinceOpen(now, open) -> the lessons' price-against-smile table; tvLeaf(brief, since) -> the lessons' decision tree.
// It reads dealer positioning and volatility only. It cannot see order flow, and the tree is a thinking frame the
// lessons have not tested, so the screen must say so and never give entries, stops or sizes.

/** A sentence with its numbers: the template (English, with {a} {b}...) goes through tx(), then the numbers go in. */
const bt = (text, vars = {}) => Object.entries(vars).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), tx(text)).replace(/(^|[^\d.,])1 points\b/g, (m, a) => `${a}1 point`);

// the name of a level -> what it is for a trader, and how much it counts before distance and size are weighed in
const TV_BRIEF_ROLES = {
  'Zero gamma': ['pivot', 6], 'Short gamma': ['accelerator', 4.5], 'Long gamma': ['pin', 4], 'Put wall': ['wall', 3.5], 'Call wall': ['wall', 3.5],
  'Magnet': ['magnet', 3], 'Hau flip': ['pivot', 3], 'Gamma call': ['wall', 2.5], 'Gamma put': ['wall', 2.5], 'Flip': ['pivot', 2],
};
const TV_ROLE_NOTES = {
  pivot: 'The regime line: above it dealers cap moves, below it they chase.', accelerator: 'Moves through it speed up (Hau).',
  pin: 'Hau pin: price tends to settle at the most long-gamma strike.', wall: 'A reaction level, not a hard stop.',
  magnet: 'Price may drift here; it is not a pull.', node: 'A heavy GEX strike: next magnet if the nearer wall breaks.',
  edge: 'The edge of the expected move (about 1σ).',
};

/** The levels a trader should look at: { rows, more }. rows, high to low: [{ name, names, role, etf, future, span, pts, pct, strength, note }],
 *  at most 6, at least 3 when the book has them; `span` is [lowest, highest] shown price of a row that stands for levels at several
 *  prices, else null. more: what is within reach and got no row, [{ names, price }] high to low.
 *  `px` puts an ETF price on the future; `em` is the expected move in ETF dollars. */
function tvBriefLevels(book, o, px, em) {
  const spot = book.spot, top = o.nodes[0], edges = [];
  const t0 = o.term[0];
  const lo = t0 && t0.low !== null ? t0.low : spot - em, hi = t0 && t0.high !== null ? t0.high : spot + em;
  edges.push({ name: 'Edge', etf: lo, role: 'edge', base: 3, strength: 0 }, { name: 'Edge', etf: hi, role: 'edge', base: 3, strength: 0 });
  const cand = [...(book.levels || []).filter((l) => TV_BRIEF_ROLES[l.name] && l.etf > 0).map((l) => ({ name: l.name, etf: l.etf, role: TV_BRIEF_ROLES[l.name][0], base: TV_BRIEF_ROLES[l.name][1], strength: l.strength || 0 })), ...edges];
  if (top && top.k > 0) cand.push({ name: 'Magnet', etf: top.k, role: 'magnet', base: 3, strength: 5 });
  for (let i = 1; i < Math.min(5, o.nodes.length); i++) if (o.nodes[i].k > 0) cand.push({ name: 'GEX node', etf: o.nodes[i].k, role: 'node', base: 2.5, strength: Math.max(1, 5 - i) });
  const score = (c) => c.base + c.strength * 0.5 - Math.abs(c.etf - spot) / em;
  const near = cand.filter((c) => Math.abs(c.etf - spot) <= (c.name === 'Zero gamma' ? 5 : 3) * em).sort((a, b) => score(b) - score(a));
  // neighbours share a row: it keeps the price of the first and says the range of them all (the edge of the move is no level of its own).
  // Zero gamma is a line that gets crossed: it shares only with what is right at it, at its own price
  const picked = [], left = [], gap = Math.max(1, spot * 0.002), apart = (p, c) => (c.name === 'Zero gamma' || p.names.includes('Zero gamma') ? spot * LEVEL_TOL : gap);
  for (const c of near.length >= 3 ? near : cand.sort((a, b) => score(b) - score(a))) {
    const same = picked.find((p) => Math.abs(p.etf - c.etf) <= apart(p, c));
    if (same) {
      if (!same.names.includes(c.name)) same.names.push(c.name);
      same.strength = Math.max(same.strength, c.strength);
      if (c.role !== 'edge') { if (!same.at.length) { same.etf = c.etf; same.role = c.role; } same.at.push(c.etf); }
      if (c.name === 'Zero gamma') same.etf = c.etf;
      continue;
    }
    if (picked.length < 6) picked.push({ ...c, names: [c.name], at: c.role === 'edge' ? [] : [c.etf] });
    else if (c.role !== 'edge') left.push(c);
  }
  const more = [];
  for (const c of left.sort((a, b) => b.etf - a.etf)) {
    const price = px(c.etf), last = more[more.length - 1];
    if (!last || last.price !== price) more.push({ names: [c.name], price });
    else if (!last.names.includes(c.name)) last.names.push(c.name);
  }
  const rows = picked.sort((a, b) => b.etf - a.etf).map((p) => {
    const names = p.names.filter((n) => n !== 'Edge'), name = names[0] || 'Edge';
    const role = p.names.includes('Zero gamma') ? 'pivot' : p.role;
    const f = px(p.etf), shown = p.at.map(px).sort((a, b) => a - b), span = shown.length && shown[0] !== shown[shown.length - 1] ? [shown[0], shown[shown.length - 1]] : null;
    return { name, names: names.length ? names : ['Edge'], role, etf: Math.round(p.etf * 100) / 100, future: book.ratio ? f : null, span, pts: Math.round((f - px(spot)) * 100) / 100,
      pct: Math.round(((p.etf - spot) / spot) * 10000) / 100, strength: p.strength, note: TV_ROLE_NOTES[role] };
  });
  return { rows, more };
}

/** A price as the brief writes it. */
const tvBriefNum = (x) => (x === null || x === undefined ? '—' : x.toLocaleString('en-US', { maximumFractionDigits: 2 }));
/** The price of a key level, a pivot or a target; the range, when it stands for levels at several prices. */
const tvBriefAt = (l, num = tvBriefNum, dash = ' – ') => (l.span ? `${num(l.span[0])}${dash}${num(l.span[1])}` : num(l.price ?? l.future ?? l.etf));
/** What is within reach and got no row in the table, in one sentence; '' when every level has one. */
const tvBriefMore = (brief) => ((brief.more || []).length ? bt('Also close, without a row of their own: {a}.', { a: brief.more.map((m) => `${tvBriefNum(m.price)} ${tvBriefName(m)}`).join('; ') }) : '');

/** The brief for a TrueVision book ({ spot, ratio, future, levels, em, opt }); null without the Option API book or a spot. */
function tvBrief(book) {
  const o = book && book.opt;
  if (!o || !(book.spot > 0)) return null;
  const spot = book.spot, ratio = book.ratio || null, fut = book.future || '';
  const em = book.em > 0 ? book.em : (o.term[0] && o.term[0].em > 0 ? o.term[0].em : spot * 0.015);
  const px = (x) => (ratio ? futTick(fut, x * ratio) : Math.round(x * 100) / 100);
  const fmt = tvBriefNum;
  const { rows: levels, more } = tvBriefLevels(book, o, px, em);
  const unit = ratio ? fut : (book.ticker || '');
  const at = (l) => (ratio ? l.future : l.etf);
  const zero = levels.find((l) => l.names.includes('Zero gamma'));
  const edgeLo = px(o.term[0] && o.term[0].low !== null ? o.term[0].low : spot - em), edgeHi = px(o.term[0] && o.term[0].high !== null ? o.term[0].high : spot + em);
  const emPts = Math.round(px(spot + em) - px(spot));

  // 1. Regime: net GEX and where spot stands against zero gamma. They have to agree, or the session is undecided.
  const sign = o.regime.sign, vs = o.regime.vsZero;
  const nearZero = zero && Math.abs(spot - zero.etf) / spot < 0.0015;
  let kind;
  if (vs === 'at' || nearZero || !sign) kind = 'zero';
  else if (sign === 'negative' && vs !== 'above') kind = 'short';
  else if (sign === 'positive' && vs !== 'below') kind = 'long';
  else kind = 'zero';
  const why = [];
  if (sign) why.push(bt('Net GEX {a}', { a: tvMoney(o.totals.gex) }));
  if (vs) why.push(tx(`spot ${vs} zero gamma`));
  if (o.hau && o.hau.flip > 0 && kind !== 'zero') {
    const hauSays = spot > o.hau.flip ? 'long' : 'short';
    if (hauSays === kind) why.push(bt('Hau flip {a} agrees', { a: fmt(o.hau.flip) }));
    else why.push(bt('Hau flip {a} disagrees: trust the classic walls less', { a: fmt(o.hau.flip) }));
  }

  // 2. Narrative: wide or narrow, from IV rank, IV percentile and the term. IV gives range, not direction.
  let wide = 0, narrow = 0;
  const nw = [], r = o.ivRank;
  if (r && r.pct !== null) { if (r.pct >= 80) { wide++; nw.push(bt('IV percentile {a}: high', { a: r.pct })); } else if (r.pct <= 30) { narrow++; nw.push(bt('IV percentile {a}: low', { a: r.pct })); } }
  if (r && r.rank !== null) { if (r.rank >= 50) { wide++; nw.push(bt('IV rank {a} is already high', { a: r.rank })); } else if (r.rank <= 25) { narrow++; nw.push(bt('IV rank {a}: low', { a: r.rank })); } }
  if (o.shape === 'inverted') { wide++; nw.push(tx('Term inverted: the market pays up for now')); } else if (o.shape === 'normal' || o.shape === 'contango') { narrow++; nw.push(tx('Term normal: calm and mean-reverting')); }
  if (kind === 'short') { wide++; nw.push(tx('Short gamma widens the range (about 1.6x in the data)')); } else if (kind === 'long') { narrow++; nw.push(tx('Long gamma caps the range')); }
  const opex = o.front && o.front.dte === 0 && o.front.share >= 0.5 ? { dte: 0, share: Math.round(o.front.share * 100), pin: o.front.pin } : null;
  if (opex) { wide++; nw.push(bt('OPEX: {a}% of gamma expires today, so breaks can run past the move', { a: opex.share })); }
  const calm = !!r && (r.pct !== null || r.rank !== null) && Math.max(r.pct ?? 0, r.rank ?? 0) < LEAF_DEAR;
  const nkind = wide - narrow >= 2 ? 'wide' : narrow - wide >= 2 ? 'narrow' : 'mixed';

  // 3. Pivot and targets. The pivot is zero gamma when the day can reach it, else the level nearest price;
  // the targets are the next three key levels on each side.
  const real = levels.filter((l) => l.names[0] !== 'Edge');
  const pv = (zero && Math.abs(zero.etf - spot) <= em ? zero : (real.length ? real : levels).slice().sort((a, b) => Math.abs(a.etf - spot) - Math.abs(b.etf - spot))[0]) || null;
  // every price says why: what sits there, and what that kind of level does
  const pin = (l) => ({ price: at(l), span: l.span, name: tvBriefName(l), why: tx(l.note), pts: Math.round(l.pts) });
  const pivot = pv ? pin(pv) : null;
  if (pivot && pv !== zero) pivot.why += ` ${tx(zero ? 'Zero gamma is out of reach today, so the nearest key level is the pivot.' : 'It is the key level nearest price.')}`;
  const up = levels.filter((l) => l !== pv && l.etf > spot).reverse().slice(0, 3).map(pin);
  const down = levels.filter((l) => l !== pv && l.etf < spot).slice(0, 3).map(pin);

  // 4. The headline: the pivot, the first target past it each way (a level between price and the pivot is not "above it"), the size of the day.
  const beyond = (list, side) => { const ref = pv ? (side > 0 ? Math.max(spot, pv.etf) : Math.min(spot, pv.etf)) : spot; return list.filter((l) => l !== pv && (l.etf - ref) * side > 0).sort((a, b) => (a.etf - b.etf) * side).slice(0, 1).map(pin)[0]; };
  const over = beyond(levels, 1), under = beyond(levels, -1);
  const aim = [pv && bt('Pivot {a}.', { a: tvBriefAt(pivot) }), over && bt('Above it, target {a}.', { a: tvBriefAt(over) }),
    under && bt('Below it, target {a}.', { a: tvBriefAt(under) })].filter(Boolean).join(' ');
  const move = tvMove(book); // without one, `em` is a stand-in for drawing and nothing is said
  const headline = [aim, move && (move.today ? bt('Expect about ±{a} points.', { a: emPts }) : bt(VOL_FACTS.emTo, { n: emPts, e: move.expiry.slice(5) }))].filter(Boolean).join(' '); // `aim` leaves out what is still to come

  return {
    unit, spot: ratio ? px(spot) : spot, emPts, em: { etf: em, low: edgeLo, high: edgeHi }, opex,
    narrative: { kind: nkind, why: nw }, calm, regime: { kind, why, sign: sign || '' }, keyLevels: levels, more, pivot, up, down, aim, headline,
  };
}

/** The name of a key level on screen: its names in words ("Put wall · Magnet"); a level that is only the edge of the expected move says so. */
const tvBriefName = (l) => l.names.map((n) => tx(n === 'Edge' ? 'Expected move edge' : n)).join(' · ');

/** The brief as the top of the day note: the headline, the kind of day, the answers, the pivot, the targets and the key levels. */
function tvBriefMarkdown(brief, answers) {
  if (!brief) return '';
  const u = brief.unit;
  const out = [`**${brief.headline}**`, '',
    `- **${tx(brief.regime.kind === 'short' ? 'Short gamma' : brief.regime.kind === 'long' ? 'Long gamma' : 'Zero gamma')}** · ${tx(brief.narrative.kind === 'wide' ? 'Wide session' : brief.narrative.kind === 'narrow' ? 'Narrow session' : 'Mixed session')}`,
    ...tvAnswersMarkdown(answers)];
  for (const [label, list] of [['Pivot', brief.pivot ? [brief.pivot] : []], ['Targets above', brief.up], ['Targets below', brief.down]]) {
    if (list.length) out.push('', `**${tx(label)}**`, ...list.map((x) => `- ${tvBriefAt(x)}: ${x.name}. ${x.why}`));
  }
  if (brief.keyLevels.length) {
    out.push('', `| ${tx('Level')} | ${u} | ${tx('Role')} |`, '|---|--:|---|');
    for (const l of brief.keyLevels) out.push(`| ${tvBriefName(l)} | ${tvBriefAt(l)} | ${tx(l.role)} |`);
    if (tvBriefMore(brief)) out.push('', tvBriefMore(brief));
  }
  return out.join('\n');
}

// what price and the smile did together since the open (the sentences are tvBeliefRead's, in 18i)
const SINCE_PRICE = 0.25; // a price move under this, in %, is standing still
const SINCE_IV = 0.5; // IV points that count as dearer or cheaper
const SINCE_MECH = 1.5; // volatility that rose under this many times what the drop explains rose only because price fell

/** Now against the open for one expiry (the nearest after today's that both have): price in %, IV in points, and a code.
 *  R is the ATM change over what sliding along the opening smile would have given. */
function tvSinceOpen(now, open) {
  if (!now || !open || !(now.spot > 0) || !(open.spot > 0)) return null;
  const usable = (e) => e.dte >= 1 && e.atm !== null && e.call !== null && e.put !== null;
  const e1 = now.expiries.find((e) => usable(e) && open.expiries.some((o) => o.expiry === e.expiry && usable(o)));
  if (!e1) return null;
  const e0 = open.expiries.find((o) => o.expiry === e1.expiry);
  const r1 = (x) => Math.round(x * 10) / 10;
  const price = Math.round((now.spot / open.spot - 1) * 10000) / 100;
  const atm = r1(e1.atm - e0.atm), put = r1(e1.put - e0.put), call = r1(e1.call - e0.call);
  const dir = price >= SINCE_PRICE ? 'up' : price <= -SINCE_PRICE ? 'down' : 'flat';
  let ratio = null;
  const smile = (open.smile || {})[e1.expiry];
  if (smile && dir === 'down' && price <= -0.7) {
    const at = (k) => { const i = smile.findIndex((p) => p[0] >= k); if (i <= 0) return null; const [a, va] = smile[i - 1], [z, vz] = smile[i]; return va + (vz - va) * ((k - a) / (z - a || 1)); };
    const x = at(now.spot), y = at(open.spot);
    if (x !== null && y !== null && Math.abs(x - y) >= 0.1) ratio = r1((e1.atm - e0.atm) / (x - y));
  }
  // a ratio under zero means the smile alone would have lowered volatility, so a rise there is not mechanical
  const code = dir === 'up' ? (put >= SINCE_IV ? 'upPut' : call >= SINCE_IV ? 'upCall' : atm <= -SINCE_IV ? 'credible' : 'upFlat')
    : dir === 'down' ? (atm < SINCE_IV ? 'bounce' : ratio !== null && ratio > 0 && ratio < SINCE_MECH ? 'mech' : 'selling') : atm <= -SINCE_IV ? 'drain' : 'flat';
  return { expiry: e1.expiry, price, atm, put, call, putNow: e1.put, putOpen: e0.put, code, ratio, from: open.spot, to: now.spot, at: open.ts };
}

// the six ends of the decision tree: what kind of trade the day suits, and what says it is wrong. None of them says to buy or sell
const LEAF_DEAR = 70; // IV rank or percentile from here on: options are not calm
const TV_LEAVES = {
  fade: ['The edges tend to hold', 'Calm, long gamma: moves toward the walls tend to turn back.', 'Wrong if price breaks zero gamma.'],
  calm: ['Stand aside: false calm', 'IV looks calm but dealers are short gamma.', 'Changes once price is back above zero gamma.'],
  sell: ['Falls can run', 'Short gamma with volatility rising: the trend can run.', 'Wrong if IV peaks and price stops making lows.'],
  bounce: ['A bounce needs a level that holds', 'Short gamma, but the fall is not feared.', 'Wrong if that level is lost.'],
  wait: ['Wait', 'Gamma, price and volatility do not agree.', 'Changes when they line up.'],
  dips: ['Pullbacks can hold', 'Price retook zero gamma and volatility is easing.', 'Wrong if price falls back under zero gamma while IV rises.'],
};

// the same ends, saying only what the figures carry
const TV_LEAF_WHY = {
  fade: 'Long gamma: moves toward the walls tend to turn back.',
  retook: 'Price retook zero gamma since the open.',
  easing: 'Price is up and volatility is easing.',
  up: 'Price is up since the open.',
};
function tvLeafWhy(id, brief, since, zero) {
  if (id === 'fade' && !brief.calm) return TV_LEAF_WHY.fade;
  if (id !== 'dips') return TV_LEAVES[id][1];
  const crossed = !!zero && since.from < zero.etf && since.to > zero.etf, easing = since.atm <= -SINCE_IV;
  return crossed && easing ? TV_LEAVES.dips[1] : TV_LEAF_WHY[crossed ? 'retook' : easing ? 'easing' : 'up'];
}

/** Where the book sits on the tree: { id, title, why, wrong }. A missing reading is said, never counted as disagreement. */
function tvLeaf(brief, since) {
  if (!brief) return null;
  const code = since ? since.code : '', regime = brief.regime.kind;
  const zero = brief.keyLevels.find((l) => l.names.includes('Zero gamma'));
  let id = 'wait';
  if (regime === 'long') {
    if (since && (since.code === 'credible' || since.code === 'upCall') && (!zero || since.to > zero.etf)) id = 'dips';
    else if (code !== 'selling') id = 'fade';
  } else if (regime === 'short') {
    if (code === 'selling') id = 'sell';
    else if (code === 'bounce' || code === 'mech') id = 'bounce';
    else if (brief.narrative.kind === 'narrow') id = 'calm';
  }
  const [title, , wrong] = TV_LEAVES[id], why = tvLeafWhy(id, brief, since, zero);
  if (!brief.regime.sign) return { id, title, why: 'No gamma reading.', wrong: '' };
  if (id === 'wait' && regime === 'short' && !since) return { id, title, why: 'Price and volatility since the open cannot be compared yet.', wrong };
  return { id, title, why, wrong };
}
