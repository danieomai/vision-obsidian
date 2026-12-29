// ---------- the answers list and the Brief, drawn from 18l ----------

/** The answers, one row each: the question, what it says now, how it stands to the line. A row opens its own tab. */
function tvAnswerRows(view, parent, list, missing) {
  const box = parent.createDiv({ cls: 'vk-mn-answers' });
  vkLabel(box, tx('The answers'));
  for (const a of list) {
    const row = box.createEl('button', { cls: 'vk-mn-ans', attr: { type: 'button' } });
    row.createSpan({ cls: 'vk-mn-ask', text: a.ask });
    row.createSpan({ cls: 'vk-mn-says', text: a.says });
    row.createSpan({ cls: 'vk-tvb-tag', text: tvAnswerTag(a) });
    row.addEventListener('click', () => view.openAnswer(a.go));
  }
  if (missing) box.createDiv({ cls: 'vk-note', text: missing });
}

/** What the calendar and the clock add to the answers: when this changes, the Brief and the Plan are drawn again. */
function tvNowKey(view, b) {
  const cache = view.plugin.settings.calendarCache, now = Date.now(), r = tvNewsRead(cache && cache.events, now);
  return [r.code, r.code === 'soon' ? r.v.n : '', tvDayOver(b, now)].join(' ');
}

/** The pivot and the targets each side of it, with why each price is there. */
function tvBriefPrices(box, br) {
  box.addClass('vk-tvb-targets'); // one column on a phone
  const prices = box.createDiv({ cls: 'vk-tvb-prices' });
  for (const [label, list] of [['Targets below', br.down], ['Pivot', br.pivot === null ? [] : [br.pivot]], ['Targets above', br.up]]) {
    const cell = prices.createDiv({ cls: 'vk-tvb-price' });
    vkLabel(cell, tx(label));
    if (!list.length) cell.createSpan({ cls: 'vk-note', text: tx('Nothing marked here.') });
    for (const x of list) {
      const item = cell.createDiv({ cls: 'vk-tvb-target' });
      item.createSpan({ cls: 'vk-tvb-pnum', text: tvBriefAt(x, tvPx) });
      if (x.pts) item.createSpan({ cls: 'vk-tvb-tag', text: `${x.pts > 0 ? '+' : '−'}${Math.abs(x.pts)} ${tx('pts')}` });
      item.createSpan({ cls: 'vk-tvb-tname', text: x.name });
      item.createSpan({ cls: 'vk-note', text: x.why });
    }
  }
}

/** The layers of the tree with the checks behind each, and what leans for and against the line. */
function tvBriefChecks(box, b, br, conf, since) {
  const sign = (x) => `${x > 0 ? '+' : ''}${x}`;
  const fall = !since || since.ratio === null ? '' : since.code === 'mech' ? 'a mechanical fall' : since.code === 'bounce' ? 'calm'
    : since.ratio > BELIEF_FEAR ? 'real fear' : since.ratio >= SINCE_MECH ? 'a normal fall' : ''; // R in words, only where it agrees with the code
  const sinceFig = since ? `${tx('Price')} ${sign(since.price)}% · ATM IV ${sign(since.atm)} · ${tx('Put side')} ${sign(since.put)} · ${tx('Call side')} ${sign(since.call)} · ${tx('IV points, expiry')} ${since.expiry}${since.ratio !== null ? ` · R ${since.ratio}${fall ? `: ${tx(fall)}` : ''}` : ''}` : '';
  const lean = conf && conf.stance !== 'none' && conf.checked ? `${conf.agree} / ${conf.checked} ${tx(({ strong: 'Strong lean', moderate: 'Moderate lean', weak: 'Weak lean', split: 'Split', none: 'No data' })[conf.strength])}` : '';
  box.createDiv({ cls: 'vk-note', text: [tx(br.narrative.kind === 'wide' ? 'Wide session' : br.narrative.kind === 'narrow' ? 'Narrow session' : 'Mixed session'), lean].filter(Boolean).join(' · ') });
  const sums = {
    env: br.narrative.why.join(' · ') || tx('Nothing says wide or narrow.'),
    dealers: br.regime.why.join(' · ') || tx('No gamma reading.'),
    price: sinceFig || tx('No opening volatility to compare with.'),
  };
  const layers = box.createDiv({ cls: 'vk-tvb-evidence vk-tvb-layers' });
  for (const l of conf ? conf.layers : []) {
    const fold = layers.createEl('details', { cls: 'vk-tvb-layer' });
    const sum = fold.createEl('summary', { cls: 'vk-tvb-ev' });
    vkLabel(sum, tx(l.label));
    const mid = sum.createDiv();
    mid.createDiv({ text: sums[l.id] });
    if (l.id === 'dealers') mid.createDiv({ cls: 'vk-note', text: tx('This says how far the day moves, not which way.') });
    sum.createSpan({ cls: 'vk-tvb-tag', text: `${l.checked && conf.stance !== 'none' ? bt('{a} of {b} agree', { a: l.agree, b: l.checked }) + ' · ' : ''}${tx(l.tested)}` });
    const body = fold.createDiv({ cls: 'vk-tvb-evidence' });
    for (const c of l.checks) {
      const el = body.createDiv({ cls: 'vk-tvb-ev' });
      vkLabel(el, c.label);
      el.createDiv({ text: c.note });
      el.createSpan({ cls: 'vk-tvb-tag', text: tx(c.vote === 'agree' ? 'Agrees' : c.vote === 'against' ? 'Against' : c.leans ? (c.leans === 'trend' ? 'Chase' : 'Cap') : c.missing ? 'No data' : 'Neutral') });
    }
  }
  if (!conf || conf.stance === 'none') return;
  for (const [title, items] of [['Leans toward the plan', conf.forList], ['Leans against the plan', conf.againstList]]) {
    if (!items.length) continue;
    const el = box.createDiv({ cls: 'vk-tvb-lean' });
    vkLabel(el, tx(title));
    for (const c of items.slice(0, 3)) el.createDiv({ text: `${c.label}: ${c.note}` });
  }
}

/** The Brief: one line over the answers, the plan and what would change it, the price map, the answers, then the rest folded. */
function tvBriefPage(view, root, b) {
  const br = tvBrief(b), d = b.opt, fut = b.future, set = FP_SET[fut];
  if (set && view.plugin.ofReady() && !view.flow.data[fut] && !view.flow.errors[fut]) view.briefFlow(fut); // the flow beside the options, once it is in
  if (!br) { root.createEl('p', { cls: 'tvj-muted', text: tx('TrueVision has nothing for this yet.') }); return; }
  const since = tvSinceOpen(d.vol, d.open), leaf = tvLeaf(br, since), conf = tvConfluence(br, b, since);
  const flow = (set && view.flow.data[fut]) || null, plan = flow ? view.plugin.flowPlan(flow, view.books[b.ticker]) : null;
  const now = Date.now(), cache = view.plugin.settings.calendarCache, over = tvDayOver(b, now);
  const list = tvAnswers({ b, br, since, flow, plan, events: cache && cache.events, now });
  view.nowKey = tvNowKey(view, b);

  const lines = [{ text: tx(leaf.title), cls: 'vk-tvb-leaf-title' }, tx(leaf.why)];
  const late = tvHmLess(tvCloseAt(b.date), 120); // the last two hours, by the day's own close
  if (!over && b.time >= '09:30' && b.time < '10:00') lines.push(tx('Before 10:00 the read is mostly noise. Look again at 10:30.'));
  if (!over && b.time >= late && b.time < tvHmLess(tvCloseAt(b.date), 15)) lines.push(bt('After {a} charm (time decay) starts to move dealer hedging.', { a: late }));

  const folds = [
    { title: tx('Pivot and targets'), open: !view.phone(), fill: (box) => tvBriefPrices(box, br) },
    { title: tx('Every check'), fill: (box) => tvBriefChecks(box, b, br, conf, since) },
    ...(b.first || b.time < '09:35' ? [{ title: tx('First read of the day'), fill: (box) => view.firstReadCard(box, b, br, conf, leaf, d) }] : []),
  ];
  const how = [
    tx('The plan comes from a simple tree over gamma, price and volatility.'),
    tx('Tested means checked on 500 sessions: the gamma readings are, the IV percentile and term are not.'),
    tx('Agrees and Against compare an answer with the line at the top. The line is built on the dealers, so their answers are marked Behind the line and not counted again.'),
    ...(!d.drift && (!d.totals || d.totals.dex === null) ? [tx('Not in the Option API, so not shown: premium flow, net delta. No VIX: volatility is read from the IV term and smile.')] : []),
  ];
  const card = tvExplain(view, root, {
    ask: tx('Brief'), chip: tvChipAt(b), cls: 'vk-mn-two vk-tvb-brief',
    says: tvAnswersLine(list, br, over), facts: over ? br.aim : br.headline,
    plan: lines, proof: tx('Untested: a way to think, not a tested edge.'),
    changes: tvLeafWrong(br, leaf, tvReadSnapshot(br, conf, leaf, b)),
    draw: (chart) => {
      tvPriceMap(chart, br);
      if (br.em && br.em.low != null) chart.createDiv({ cls: 'vk-note', text: tx('Shaded: the expected move (about 1σ).') });
    },
    after: (el) => tvAnswerRows(view, el, list, tvAnswersMissing({ br, flow, list, future: fut, loading: view.flowWait })),
    folds, how,
  });
  tvKeepOpen(view, card, 'brief');
}
