// ---------- TrueVision's answers: every question's read in one list, and the one line over them ----------
// The Brief, the Plan and the day note all call tvAnswers, so they cannot say different things from the tabs. No verdict
// is worked out again here: each answer is its tab's read, and the line only counts them against the stance of the day.

const ANSWER_ASKS = {
  news: 'Is there news that could upset the levels?',
  vol: 'Calm or stressed?',
  dealers: 'Will dealers slow the move or push it?',
  belief: 'Do options believe the move?',
  money: 'Is money behind the move?',
  trigger: 'Who is winning at the level?',
  close: 'Pin or break into the close?',
};
const ANSWER_GO = {
  news: { mode: 'news' },
  vol: { mode: 'options', section: 'volatility' },
  dealers: { mode: 'options', section: 'hedging' },
  belief: { mode: 'options', section: 'volatility' },
  money: { mode: 'options', section: 'money' },
  trigger: { mode: 'flow', part: 'flow' },
  close: { mode: 'options', section: 'hedging' },
};
const ANSWER_PROOF = { news: 'Untested', vol: 'Part tested', dealers: 'Tested', belief: 'Untested', money: 'Part tested', trigger: 'Untested', close: 'Part tested' };
// the stance is itself read from the dealers' gamma, so these two would be that one thing counted twice
const ANSWER_OWN = ['dealers', 'close'];

const ANSWER_LINES = {
  options: 'Without the options there is no call on the day.',
  gamma: 'The options give no gamma reading, so there is no call on the day.',
  none: 'Dealers have no clear side, so the day is undecided.',
  'trend agree': 'The day can run, and the other answers agree.',
  'range agree': 'The day is more likely to rotate, and the other answers agree.',
  'trend one': 'The day can run, and one other answer agrees.',
  'range one': 'The day is more likely to rotate, and one other answer agrees.',
  'trend but': 'The day can run, but one answer disagrees: {ask}',
  'range but': 'The day is more likely to rotate, but one answer disagrees: {ask}',
  split: 'The answers do not agree. That is a reason to wait.',
  'trend alone': 'The day can run. The other answers have no view yet.',
  'range alone': 'The day is more likely to rotate. The other answers have no view yet.',
  soon: 'Big news in {n} minutes. Wait for it.',
  'soon one': 'Big news in 1 minute. Wait for it.',
  'past trend': 'Session over. The last read: a day that can run.',
  'past range': 'Session over. The last read: a day more likely to rotate.',
  'past none': 'Session over. Dealers had no clear side at the last read.',
  'past gamma': 'Session over. The last read had no gamma reading.',
};
const ANSWER_MISSING = {
  both: 'Neither the options nor the order flow is loaded.',
  options: 'The options are not loaded.',
  flow: 'Order flow is not loaded, so nothing here says who is winning at the level.',
  loading: 'Order flow is on its way.',
  minutes: 'No finished minutes of order flow yet.',
  gold: 'TrueVision has no order flow for gold.',
};

/** Whether the session a book was read in is over: a weekend, an earlier day, or past that day's own close. */
function tvDayOver(b, now) {
  const ny = tvNyClock(now);
  if (ny.dow === 0 || ny.dow === 6) return true;
  if (!b || !b.date) return false;
  return b.date < ny.day || (b.date === ny.day && (ny.time >= tvCloseAt(ny.day) || String(b.time || '') >= tvCloseAt(b.date)));
}

/** Every question with a read, in the order to ask them: [{ id, ask, code, says, facts, lean, fits, own, proof, go, v }].
 *  `fits` is the lean against the stance of the brief, null when either has no side. `own` marks an answer the stance is built on.
 *  `events` null leaves the news out (a day that is not today); undefined or empty says the calendar has not loaded. */
function tvAnswers({ b = null, br = null, since = null, flow = null, plan = null, events, now }) {
  const stance = tvStance(br), out = [], book = b && br;
  const add = (id, r, facts, extra = []) => {
    if (!r) return;
    const says = [bt(r.says, r.v), ...extra.filter(Boolean).map((x) => tx(x))].join(' ');
    out.push({ id, ask: tx(ANSWER_ASKS[id]), code: r.code, says, facts, lean: r.lean || null, fits: r.lean && stance !== 'none' ? r.lean === stance : null,
      own: ANSWER_OWN.includes(id), proof: ANSWER_PROOF[id], go: ANSWER_GO[id], v: r.v || {} });
  };
  if (events !== null) { const n = tvNewsRead(events, now); add('news', n, tvNewsFacts(n), n.more.map((x) => x.text)); }
  if (book) {
    const vol = tvVolRead(b, br);
    add('vol', vol, tvVolFacts(vol));
    const hedge = tvHedgeRead(b, br);
    add('dealers', hedge, tvHedgeFacts(hedge), [hedge && hedge.split ? HEDGE_SPLIT : '']); // the sentence alone would read as trusted
    const belief = tvBeliefRead(b, since);
    add('belief', belief, tvBeliefFacts(belief));
    const money = tvMoneyRead(b.opt && b.opt.drift, b.spot > 0 ? br.em.etf / b.spot : 0);
    add('money', money, money ? tvMoneyFacts(money, br.unit) : '');
  }
  if (flow) {
    const t = tvTriggerRead(flow, plan);
    add('trigger', t, tvTriggerFacts(t), [t && t.over && !tvDayOver(b, now) ? TRIG_OVER : '']);
  }
  if (book) {
    const close = tvCloseRead(b, br, b.opt && b.opt.drift && b.opt.drift.price);
    add('close', close, tvCloseFacts(close));
  }
  return out;
}

/** The one line over the answers. News about to come out beats everything; after the session it speaks of the last read. */
function tvAnswersLine(list, br, over) {
  const say = (key, vars) => bt(ANSWER_LINES[key], vars);
  const news = list.find((a) => a.id === 'news');
  if (news && news.code === 'soon') return say(news.v.n === 1 ? 'soon one' : 'soon', news.v);
  if (!br) return say('options');
  const stance = tvStance(br), blank = stance === 'none' && br.regime.sign === '';
  if (over) return say(blank ? 'past gamma' : `past ${stance}`);
  if (stance === 'none') return say(blank ? 'gamma' : 'none');
  const others = list.filter((a) => !a.own && a.fits !== null);
  const no = others.filter((a) => !a.fits), yes = others.length - no.length;
  if (no.length > 1) return say('split');
  if (no.length) return say(`${stance} but`, { ask: no[0].ask });
  return say(`${stance} ${yes > 1 ? 'agree' : yes ? 'one' : 'alone'}`);
}

/** What the Plan says in place of its own headline when that would read as live: big news is minutes away, or the session is over. */
function tvPlanPause(list, br, over) {
  const soon = list.some((a) => a.id === 'news' && a.code === 'soon');
  return soon || (over && br) ? tvAnswersLine(list, br, over) : '';
}

/** One short line for what the answers are missing, or ''. `loading` = the order flow is on its way. */
function tvAnswersMissing({ br, flow, list, future, loading }) {
  const has = !!FP_SET[future], trigger = list.some((a) => a.id === 'trigger');
  if (!br && has && !flow) return tx(ANSWER_MISSING.both);
  if (!br) return tx(ANSWER_MISSING.options);
  if (!has) return tx(ANSWER_MISSING.gold);
  if (trigger) return '';
  const why = flow ? 'minutes' : loading ? 'loading' : 'flow';
  return tx(ANSWER_MISSING[why]);
}

/** The tag beside an answer: how it stands to the line, and how well it is tested. */
const tvAnswerTag = (a) => `${tx(a.fits === null ? 'Neutral' : a.own ? 'Behind the line' : a.fits ? 'Agrees' : 'Against')} · ${tx(a.proof)}`;

/** The answers as a day note keeps them, one bullet each; one that only says it cannot read yet is left out. */
const tvAnswersMarkdown = (list) => (list || []).filter((a) => !['none', 'early', 'late'].includes(a.code)).map((a) => `- ${a.ask.replace(/\?$/, '')}: ${a.says}`);

/** What would make the plan's leaf wrong, with its price: only what has not already happened. [] when nothing is left to say. */
function tvLeafWrong(br, leaf, read) {
  if (!br || !leaf || !leaf.wrong) return [];
  const zero = br.keyLevels.find((l) => l.names.includes('Zero gamma')), z = zero ? (zero.future ?? zero.etf) : null;
  // these sentences name zero gamma: once price is on the far side of it they have already happened
  if ((leaf.id === 'fade' || leaf.id === 'dips') && z !== null && !(br.spot > z)) return [];
  if (leaf.id === 'calm' && z !== null && !(br.spot < z)) return [];
  const line = read && read.invalid, open = line && (line.dir === 'above' ? br.spot < line.price : br.spot > line.price);
  const named = leaf.id !== 'fade' && leaf.id !== 'dips' ? true : z !== null && line && line.price === z;
  return [tx(leaf.wrong), ...(open && named ? [bt(line.dir === 'above' ? 'Line: above {a}.' : 'Line: below {a}.', { a: tvWhole(br.unit, line.price) })] : [])];
}

/** The Plan's "what would prove this wrong": zero gamma, the first scenario still open to it, and the leaf, none of them twice. */
function tvPlanWrong(plan, br, leaf, read) {
  const out = [];
  if (!plan) return out;
  // dealers stop slowing (or pushing) moves there only if net gamma says they do it now
  const sign = (br && br.regime.sign) || plan.gexSign || '', z = sign === (plan.last > plan.zero ? 'positive' : 'negative') ? plan.zero : null;
  if (z) out.push(bt(plan.last > z ? '{u} drops below zero gamma, {z}: dealers stop slowing moves.' : '{u} gets back above zero gamma, {z}: dealers stop pushing moves.', { u: plan.symbol, z: tvWhole(plan.symbol, z) }));
  const done = (w) => !!w && (w.dir === 'above' ? plan.last > w.price : plan.last < w.price);
  const sc = (plan.scenarios || []).find((s) => s.state !== 'off' && !done(s.wrongAt));
  if (sc) out.push(`${tx(sc.title)}. ${sc.wrong}`);
  const zeroLeaf = leaf && (leaf.id === 'fade' || leaf.id === 'calm'); // their sentence is the zero gamma line again
  const wrong = leaf && leaf.id !== 'wait' && !(z && zeroLeaf) ? tvLeafWrong(br, leaf, read) : [];
  // the zero gamma line already gives that price: the leaf's own condition is enough
  if (wrong.length) out.push(`${tx(leaf.title)}. ${(z && leaf.id === 'dips' ? wrong.slice(0, 1) : wrong).join(' ')}`);
  return out;
}
