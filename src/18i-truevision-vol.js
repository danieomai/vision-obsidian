// ---------- TrueVision's Volatility tab, explained: calm or stressed, and whether options believe the move ----------
// One read per question; the tab, the agreement count, the brief and the Net drift tab call it, so they cannot say different things.
// A read is { code, says, means, lean, proof, v, more } plus its figures; the Facts and Changes beside it put today's numbers in.
// The cut-offs are ours: cautious picks, not measured.

const VOL_DEAR = 80; // IV percentile at or over this: options are dear
const VOL_CHEAP = 30; // at or under it: cheap
const VOL_RANK_DEAR = 50; // without a percentile, the rank
const VOL_RANK_CHEAP = 25;
const VOL_SPIKE = 25; // a percentile this far over the rank means one spike stretched the yearly scale
const BELIEF_FROM = '09:40'; // New York: the 09:35 volatility to compare with is in from here
const BELIEF_FEAR = 2.5; // the fall is feared when volatility rose this many times what the drop explains

const VOL_NEAR_MEAN = 'The next days cost more than the coming month. Check the news before trusting a level.';
const VOL_CHEAP_MEAN = 'Expect a narrower day. Far targets are less likely to be reached.';
// the price of options, then how soon the worry is: [says, means, lean]. With one half missing, a lean only where both halves would give it
const VOL_SAYS = {
  'dear now': ['The market is stressed, and it is about right now.', 'Expect a wide day with sharp turns both ways.', 'trend'],
  'dear later': ['Options are dear, but nobody is rushing.', 'Expect a wider day than usual. The worry is spread over the coming weeks.', 'trend'],
  'usual now': ['Something close is being priced in.', VOL_NEAR_MEAN, 'trend'],
  'usual later': ['An ordinary market.', 'Expect a normal day. Volatility gives no reason to widen or narrow the plan.', null],
  'cheap now': ['Calm overall, but not for the next days.', VOL_NEAR_MEAN, null],
  'cheap later': ['The market is calm.', VOL_CHEAP_MEAN, 'range'],
  dear: ['Options are dear.', 'Expect a wider day than usual.', 'trend'],
  usual: ['Options cost about as much as usual.', 'The price of options gives no reason to widen or narrow the plan.', null],
  cheap: ['Options are cheap.', VOL_CHEAP_MEAN, null],
  now: ['The next days cost more than later ones.', VOL_NEAR_MEAN, null],
  later: ['The next days cost no more than later ones.', 'Nothing extra is priced into the next few days.', null],
};
const VOL_CALM_DOUBT = 'Options look calm, but dealers push moves. Treat the calm as unproven.';
const VOL_SPIKE_NOTE = 'One spike stretched the yearly scale, so go by the percentile.';
const VOL_PROOF = 'Part tested: dear options went with wider days. They said nothing about up or down.';
const VOL_FACTS = {
  pct: 'Options cost more than on {p}% of the last {d} days.',
  pctAll: 'Options cost more than on {p}% of past days.',
  rank: 'Options sit {p}% of the way from their cheapest to their dearest in the last {d} days.',
  rankAll: 'Options sit {p}% of the way from their cheapest to their dearest.',
  em: 'Priced in for today: about ±{n} points.',
  emTo: 'Priced in to the {e} expiry: about ±{n} points.',
};
const VOL_CHANGES = {
  now: 'The nearest expiry falls below the 30-day one, {x}% against {y}% now: the rush is easing.',
  later: 'The nearest expiry rises above the 30-day one, {x}% against {y}% now: the worry has moved to today.',
  pct: { dear: 'The percentile drops under {a}.', cheap: 'The percentile climbs over {a}.', usual: 'The percentile reaches {a} or falls to {b}.' },
  rank: { dear: 'The rank drops under {a}.', cheap: 'The rank climbs over {a}.', usual: 'The rank reaches {a} or falls to {b}.' },
};
const VOL_HOW = [
  'The price of options is about how far price may go, never which way.',
  'Go by the percentile before the rank.',
  'When the next days cost more than later ones, the worry is about now.',
  'On a Friday the Monday expiry looks cheap because the weekend counts as days, so read the points.',
];
const VOL_MISSING = 'No volatility figures for this market yet.';

const volHas = (x) => x !== null && x !== undefined && Number.isFinite(x);

/** Calm or stressed: the price of options against its own year, and whether the near expiries cost more than later ones. */
function tvVolRead(b, br) {
  const o = b && b.opt;
  if (!o || !br) return null;
  const r = o.ivRank || {};
  const by = volHas(r.pct) ? 'pct' : volHas(r.rank) ? 'rank' : '';
  const price = !by ? '' : by === 'pct' ? (r.pct >= VOL_DEAR ? 'dear' : r.pct <= VOL_CHEAP ? 'cheap' : 'usual') : r.rank >= VOL_RANK_DEAR ? 'dear' : r.rank <= VOL_RANK_CHEAP ? 'cheap' : 'usual';
  const term = o.shape ? (o.shape === 'inverted' ? 'now' : 'later') : '';
  const code = [price, term].filter(Boolean).join(' ');
  if (!code) return null;
  const [says, means, lean] = VOL_SAYS[code];
  const more = [];
  if (lean === 'range' && br.regime.kind === 'short') more.push({ text: VOL_CALM_DOUBT });
  if (volHas(r.pct) && volHas(r.rank) && r.pct - r.rank > VOL_SPIKE) more.push({ text: VOL_SPIKE_NOTE });
  const sr = tvSurfaceRead(o.term, o.vol && o.vol.spot), month = (o.cm || []).find((p) => p[0] === 30);
  const u = tvUnits(b), move = tvMove(b); // never the brief's stand-in move
  return {
    code, says, means, lean, proof: VOL_PROOF, v: {}, more, by, price, term, pct: volHas(r.pct) ? r.pct : null, rank: volHas(r.rank) ? r.rank : null,
    days: r.days > 1 ? r.days : null, pts: move ? u.pts(move.em) : null, expiry: move ? move.expiry : '', today: !!move && move.today,
    near: sr ? sr.near.iv : null, month: month ? month[1] : sr && sr.month !== sr.near ? sr.month.iv : null,
  };
}
function tvVolFacts(v) {
  if (!v) return '';
  const year = v.by === 'pct' ? bt(VOL_FACTS[v.days ? 'pct' : 'pctAll'], { p: v.pct, d: v.days }) : v.by === 'rank' ? bt(VOL_FACTS[v.days ? 'rank' : 'rankAll'], { p: v.rank, d: v.days }) : '';
  return [year, v.pts ? bt(VOL_FACTS[v.today ? 'em' : 'emTo'], { n: v.pts, e: v.expiry.slice(5) }) : ''].filter(Boolean).join(' ');
}
function tvVolChanges(v) {
  if (!v) return [];
  const out = [];
  if (volHas(v.near) && volHas(v.month)) {
    if (v.term === 'now' && v.near >= v.month) out.push(bt(VOL_CHANGES.now, { x: v.near, y: v.month }));
    if (v.term === 'later' && v.near <= v.month) out.push(bt(VOL_CHANGES.later, { x: v.near, y: v.month }));
  }
  if (v.price) {
    const [dear, cheap] = v.by === 'pct' ? [VOL_DEAR, VOL_CHEAP] : [VOL_RANK_DEAR, VOL_RANK_CHEAP];
    out.push(bt(VOL_CHANGES[v.by][v.price], { a: v.price === 'cheap' ? cheap : dear, b: cheap }));
  }
  return out;
}

const BELIEF_SELL_MEAN = 'People are paying up for protection, so buying the dip early is the weak side.';
// what price and the smile did together since 09:35: [says, means, lean]. A key with a second word is the same code where a side
// disagrees with the middle, so the sentence never contradicts the figures beside it
const BELIEF_SAYS = {
  early: ['Too early to compare.', 'This compares now with 09:35, so it needs some of the session first.', null],
  none: ['No opening volatility to compare with.', 'Without the 09:35 reading there is nothing to set against now.', null],
  selling: ['Options agree with the fall.', BELIEF_SELL_MEAN, 'trend'],
  'selling feared': ['The fall is feared.', BELIEF_SELL_MEAN, 'trend'],
  'selling feared middle': ['The fall is feared.', 'Options got dearer as price fell, so buying the dip early is the weak side.', 'trend'],
  'selling middle': ['Options agree with the fall.', 'Options got dearer as price fell, so buying the dip early is the weak side.', 'trend'],
  mech: ['The fall is not feared.', 'Protection rose only as much as the drop explains. It can snap back, but wait for a level to hold.', 'range'],
  'mech middle': ['The fall is not feared.', 'Volatility rose only as much as the drop explains. It can snap back, but wait for a level to hold.', 'range'],
  bounce: ['Price is down, but protection is no dearer.', 'The fall is not feared, so it can snap back. Wait for a level to hold first.', 'range'],
  'bounce put': ['Price is down, but volatility did not rise with it.', 'The put side got dearer even so. Wait for a level to hold before trusting a snap back.', 'range'],
  credible: ['Options agree with the rise.', 'Protection is being let go, which supports the rise.', 'range'],
  'credible put': ['Options agree with the rise.', 'Volatility is easing, which supports the rise.', 'range'],
  upPut: ['Price is up, but protection got dearer.', 'Someone is insuring against this rise. Give it less trust.', 'trend'],
  upCall: ['The rise is being chased.', 'Calls got dearer with price, so it can stretch and turn sharply.', null],
  upFlat: ['Options have no view on the rise.', 'Volatility barely moved, so look to money and order flow instead.', null],
  'upFlat middle': ['Options have no view on the rise.', 'At the money got dearer but neither side followed, so look to money and order flow instead.', null],
  drain: ['Options are being sold while price stands still.', 'That usually goes with a narrow range.', 'range'],
  flat: ['Nothing has changed since the open.', 'Price and volatility barely moved, so there is no signal yet.', null],
  'flat put': ['Price stands still, but protection got dearer.', 'The market is paying more for cover. There is no signal until price picks a side.', null],
  'flat call': ['Price stands still, but calls got dearer.', 'The market is paying more for upside. There is no signal until price picks a side.', null],
  'flat sides': ['Price stands still, but both sides got dearer.', 'The market is paying more for a move either way. There is no signal until price picks a side.', null],
  'flat cheaper': ['Price stands still, but one side got cheaper.', 'That is no signal until price picks a side.', null],
  'flat vol': ['Price stands still while volatility rises.', 'Options are being bought before price has moved. There is no signal until price picks a side.', null],
};
const BELIEF_PROOF = 'Untested: a rule of thumb.';
const BELIEF_FACTS = 'Since 09:35: price {p}%. Volatility points: at the money {a}, put side {b}, call side {c} ({e} expiry).';
const BELIEF_CHANGES = {
  selling: 'The put side stops rising while price still falls: the fear is easing.',
  sellingMiddle: 'Volatility turns back down while price still falls: the fear is easing.',
  fear: 'Volatility rises more than the drop explains: then options agree with the fall.',
  credible: 'The put side turns up again.',
  credibleUp: 'Volatility turns up again.',
  upPut: 'The put side falls back under {x}%, where it opened.',
  upCall: 'The call side drops while price stands still.',
  quiet: 'Volatility moves half a point either way.',
  sides: 'One side gets half a point dearer than at the open.',
  price: 'Price moves a quarter percent either way: then there is a side to read.',
  drain: 'Volatility turns up.',
};

/** Which sentence a since-the-open code takes, given what each side of the smile did. */
function tvBeliefKey(s) {
  if (s.code === 'selling') return `selling${s.ratio > BELIEF_FEAR ? ' feared' : ''}${s.put <= 0 ? ' middle' : ''}`;
  if (s.code === 'mech') return s.put <= 0 ? 'mech middle' : 'mech';
  if (s.code === 'bounce') return s.put >= SINCE_IV ? 'bounce put' : 'bounce';
  if (s.code === 'credible') return s.put <= -SINCE_IV ? 'credible' : 'credible put'; // "let go" needs a real fall on that side
  if (s.code === 'upFlat') return s.atm >= SINCE_IV ? 'upFlat middle' : 'upFlat';
  if (s.code === 'flat' && s.atm >= SINCE_IV) return 'flat vol';
  if (s.code === 'flat' || s.code === 'drain') {
    const put = s.put >= SINCE_IV, call = s.call >= SINCE_IV;
    if (put || call) return put && call ? 'flat sides' : put ? 'flat put' : 'flat call';
    if (s.code === 'flat' && Math.min(s.put, s.call) <= -SINCE_IV) return 'flat cheaper';
  }
  return s.code;
}

/** Do options believe the move: price against volatility since 09:35 (`since` from tvSinceOpen). Says so when it is too early or
 *  there is no opening reading. */
function tvBeliefRead(b, since) {
  const early = !!(b && b.time && b.time < BELIEF_FROM);
  const code = early ? 'early' : since ? since.code : 'none';
  const key = early || !since ? code : tvBeliefKey(since);
  const [says, means, lean] = BELIEF_SAYS[key];
  return { code, says, means, lean, proof: BELIEF_PROOF, v: {}, more: [], since: early ? null : since || null };
}
const volSigned = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x)}`;
function tvBeliefFacts(r) {
  const s = r && r.since;
  return s ? bt(BELIEF_FACTS, { p: volSigned(s.price), a: volSigned(s.atm), b: volSigned(s.put), c: volSigned(s.call), e: s.expiry.slice(5) }) : '';
}
function tvBeliefChanges(r) {
  const s = r && r.since;
  if (!s) return [];
  const one = (x) => [bt(x[0], x[1] || {})];
  if (s.code === 'selling') return one([s.put > 0 ? BELIEF_CHANGES.selling : BELIEF_CHANGES.sellingMiddle]);
  if (s.code === 'bounce' || s.code === 'mech') return one([BELIEF_CHANGES.fear]);
  if (s.code === 'credible') return one([s.put <= -SINCE_IV ? BELIEF_CHANGES.credible : BELIEF_CHANGES.credibleUp]);
  if (s.code === 'upPut') return one([BELIEF_CHANGES.upPut, { x: s.putOpen }]);
  if (s.code === 'upCall') return one([BELIEF_CHANGES.upCall]);
  if (s.code === 'upFlat') return one([s.atm >= SINCE_IV ? BELIEF_CHANGES.sides : BELIEF_CHANGES.quiet]);
  const key = tvBeliefKey(s);
  return one([key === 'flat' ? BELIEF_CHANGES.quiet : key === 'drain' ? BELIEF_CHANGES.drain : BELIEF_CHANGES.price]);
}
