// ---------- the joint plan and the footprint, on the Order flow screen ----------
// Draws what 18f-flow-plan.js works out: the kind of day, what the options and the flow each say, the scenarios and the zones.

const FP_LAYERS = { options: 'Options', profile: 'Volume', vwap: 'VWAP', session: 'Session', orders: 'Large orders' };
const FP_MARK = { yes: ['✓', 'Seen'], no: ['✗', 'Not met'], wait: ['·', 'Not yet'] };

/** A zone's levels as text; "VWAP −1σ" never breaks over two lines. */
const fpNames = (z) => z.names.map((n) => tx(n).replace(/ (?=[+−]\d)/, '\u00a0')).join(' · ');

/** One line of evidence: a label, what it says, and a tag. */
function fpRow(parent, label, text, tag, tone = '') {
  const row = parent.createDiv({ cls: 'vk-tvb-ev' });
  vkLabel(row, tx(label));
  row.createDiv({ text });
  if (tag) row.createSpan({ cls: `vk-tvb-tag${tone ? ` is-${tone}` : ''}`, text: tag });
}

/** A scenario as a card: where, what has to be seen, where it is wrong, where it points. `shown` (a Set of ids, phones only) keeps which cards are unfolded. */
function fpScenario(parent, s, shown) {
  const card = parent.createDiv({ cls: `vk-card vk-fp-sc is-${s.state}` }), head = card.createDiv({ cls: 'vk-fp-sc-head' });
  head.createSpan({ cls: `vk-fp-arrow ${s.side === 'up' ? 'is-up' : 'is-down'}`, text: s.side === 'up' ? '↑' : '↓', attr: { 'aria-hidden': 'true' } });
  head.createEl('h3', { text: tx(s.title) });
  const state = s.label || { set: tx('Every check is in'), there: tx('Price is there'), off: tx('Off for now'), wait: bt('{a} points away', { a: Math.abs(Math.round(s.dist)) }) }[s.state];
  card.createDiv({ cls: 'vk-fp-zone', text: fpRange(s.zone) });
  card.createDiv({ cls: 'vk-note', text: fpNames(s.zone) });
  card.createDiv({ cls: 'vk-tvb-tag vk-fp-state', text: `${state} · ${bt('{a} of {b} checks', { a: s.checks.filter((c) => c.state === 'yes').length, b: s.checks.length })}` });
  card.createDiv({ cls: 'vk-fp-when', text: s.when });
  const list = card.createEl('ul', { cls: 'vk-fp-checks' });
  for (const c of s.checks) {
    const li = list.createEl('li', { cls: `is-${c.state}` }), [mark, word] = FP_MARK[c.state];
    li.createSpan({ cls: 'vk-fp-mark', text: mark, attr: { role: 'img', 'aria-label': tx(word) } });
    li.createSpan({ text: tx(c.text) });
  }
  card.createDiv({ cls: 'vk-fp-wrong', text: s.wrong });
  if (s.targets.length) {
    const goal = card.createDiv({ cls: 'vk-fp-targets' });
    vkLabel(goal, tx('Targets'));
    for (const t of s.targets) { const r = goal.createDiv({ cls: 'vk-fp-target' }); r.createSpan({ text: tvPx(t.price) }); r.createSpan({ cls: 'vk-note', text: tx(t.name) }); }
  }
  card.createDiv({ cls: 'vk-note vk-fp-from', text: `${tx(s.source)} · ${tx(s.proof)}` });
  if (!shown) return;
  const fold = () => { const on = shown.has(s.id); card.toggleClass('is-folded', !on); more.setAttribute('aria-expanded', String(on)); more.setText(tx(on ? 'Show less' : 'Show the checks')); };
  const more = card.createEl('button', { cls: 'vk-fp-more', attr: { type: 'button' } });
  more.addEventListener('click', () => { if (!shown.delete(s.id)) shown.add(s.id); fold(); });
  fold();
}

/** The Plan part of the Order flow tab. `book` is the options book of the matching ETF, or null while it is missing. */
function renderFlowPlan(view, box, d, book) {
  const plan = view.plugin.flowPlan(d, book), set = FP_SET[d.symbol];
  if (!plan) { box.createDiv({ cls: 'vk-note', text: tx('TrueVision has nothing for this yet.') }); return; }
  const { model, state: st, tandem } = plan, pts = (n) => ofSigned(Math.round(n));

  // the options book read the same way the Brief reads it, so both pages say the same
  const br = book ? tvBrief(book) : null, since = br ? tvSinceOpen(book.opt.vol, book.opt.open) : null, leaf = br ? tvLeaf(br, since) : null;
  const read = br ? tvReadSnapshot(br, tvConfluence(br, book, since), leaf, book) : null;
  const now = Date.now(), cache = view.plugin.settings.calendarCache;
  const list = tvAnswers({ b: book, br, since, flow: d, plan, events: cache && cache.events, now });
  view.nowKey = tvNowKey(view, book);

  const pause = tvPlanPause(list, br, tvDayOver(book, now));
  const hero = vkCard(box, { cls: 'vk-tvb-hero' });
  hero.createEl('h2', { cls: 'vk-tvb-headline', text: pause || tx(plan.headline) });
  const chips = hero.createDiv({ cls: 'vk-tvb-chips' });
  if (model.id) vkChip(chips, `${tx('Model')} ${model.id}`);
  if (plan.zero) vkChip(chips, bt('Zero gamma {a}', { a: tvPx(plan.zero) }));
  if (plan.range !== null) vkChip(chips, bt('{a}% of a usual day used', { a: Math.round(plan.range * 100) }));
  if (!pause) hero.createDiv({ cls: 'vk-fp-verdict', text: tx(tandem.text) });
  for (const n of plan.notes) hero.createDiv({ cls: 'vk-note', text: tx(n) });
  const missing = br ? tvAnswersMissing({ br, flow: d, list, future: d.symbol })
    : view.ready() && view.plugin.tvOpt() ? tx(view.errors[set.etf] || 'Loading…') : tx('Add your TrueVision Option API key in Settings to bring in zero gamma, the walls and the Hau levels.');
  tvAnswerRows(view, hero, list, missing);

  const more = hero.createEl('details', { cls: 'vk-tvb-numbers' });
  more.createEl('summary', { text: tx('More behind this') });
  const behind = more.createDiv({ cls: 'vk-mn-fold' }), ev = behind.createDiv({ cls: 'vk-tvb-evidence' }), word = { trend: tx('Can run'), range: tx('Rotates'), none: tx('Undecided') };
  const at = ofNow(d.bars, d.session, d.last);
  fpRow(ev, 'Order flow', [tx(at.line), st.value ? tx({ inside: 'inside yesterday\'s value', above: 'above yesterday\'s value', below: 'below yesterday\'s value' }[st.value]) : '', st.z === null ? '' : bt('{a}σ from VWAP', { a: ofSigned(st.z, 1) })].filter(Boolean).join(' · '), word[tandem.flow]);
  const days = st.days, both = st.overlap;
  if (days) fpRow(ev, 'Daily value', [bt('POC day by day: {a}.', { a: days.steps.map((x) => tx({ up: 'higher', down: 'lower', same: 'level' }[x])).join(', ') }), tx({ P: 'Yesterday left a P, value high in its range: expect its edges to hold from above.', b: 'Yesterday left a b, value low in its range: expect its edges to hold from below.', D: 'Yesterday left a D, value in the middle: a balanced day, where breakouts fail more often than they run.' }[days.shape])].join(' '), tx({ up: 'Points up', down: 'Points down' }[days.lean] || 'No lean'));
  if (both) fpRow(ev, 'Overlap', both.lo !== null ? bt('Yesterday and the overnight both accepted {a} – {b}. The outer edges are {c} and {d}.', { a: tvPx(both.lo), b: tvPx(both.hi), c: tvPx(both.low), d: tvPx(both.high) }) : bt('Yesterday\'s value and the overnight\'s share no prices. The outer edges are {a} and {b}.', { a: tvPx(both.low), b: tvPx(both.high) }), tx(both.lo !== null ? 'Shared' : 'Apart'));
  if (st.phase) fpRow(ev, 'NQ and ES', tx({ up: 'Both are up since the open.', down: 'Both are down since the open.', apart: 'They are going different ways: skip direction until they agree.' }[st.phase]), tx(st.phase === 'apart' ? 'Apart' : 'Together'));
  const v = st.vix;
  if (v) fpRow(ev, 'VIX', v.live ? `${v.now.toFixed(2)}${v.d0 === null ? '' : ` · ${bt('{a} since the open', { a: ofSigned(v.d0, 2) })}`}${v.d15 === null ? '' : ` · ${bt('{a} in 15 minutes', { a: ofSigned(v.d15, 2) })}`}` : bt('Last {a}. It is not trading now.', { a: v.now.toFixed(2) }), v.live && v.dir ? tx({ up: 'Rising', down: 'Falling', flat: 'Flat' }[v.dir]) : '');
  fpRow(ev, 'Clock', tx(plan.window.text), tx(plan.window.open ? 'Open' : 'Wait'));

  vkLabel(behind, tx('How the day was sorted'));
  const why = behind.createDiv();
  if (!model.facts.length) why.createDiv({ cls: 'vk-note', text: tx('This needs zero gamma from the options.') });
  const facts = why.createDiv();
  for (const f of model.facts) {
    const r = facts.createDiv({ cls: 'vk-fp-fact' });
    r.createSpan({ cls: `vk-fp-mark is-${f.ok ? 'yes' : 'no'}`, text: f.ok ? '✓' : '✗', attr: { role: 'img', 'aria-label': tx(f.ok ? 'Yes' : 'No') } });
    const t = r.createDiv(); t.createDiv({ text: tx(f.label) }); t.createDiv({ cls: 'vk-note', text: f.text });
  }
  if (model.facts.length) why.createDiv({ cls: 'vk-note', text: tx(model.real ? 'All three make it Model 02. Otherwise zero gamma decides: below it Model 01, above it Model 03.' : 'Until 09:30 the price now stands in for the open. All three make it Model 02; otherwise zero gamma decides.') });
  if (d.symbol === 'ES' && model.facts.length) why.createDiv({ cls: 'vk-note', text: tx('These limits were set on NQ. For ES they are the same share of price.') });

  tvKeepOpen(view, hero, 'plan');

  if (plan.scenarios.length) {
    const grid = box.createDiv({ cls: 'vk-fp-grid' });
    // a phone shows the first scenario and any price is standing in; the rest unfold on a tap and stay so
    const narrow = box.clientWidth > 0 && box.clientWidth < 620;
    if (narrow && !view.flow.shown) view.flow.shown = new Set(plan.scenarios.filter((s, i) => !i || s.state === 'set' || s.state === 'there').map((s) => s.id));
    for (const s of plan.scenarios) fpScenario(grid, s, narrow ? view.flow.shown : null);
  }

  const zones = vkCard(box, { label: tx('Where levels meet') }), rows = zones.createDiv();
  let shown = false;
  const line = () => { if (shown) return; shown = true; const r = rows.createDiv({ cls: 'vk-fp-zrow is-now' }); r.createSpan({ cls: 'vk-fp-zpx', text: tvPx(plan.last) }); r.createSpan({ text: tx('Price now') }); };
  for (const z of fpKeyZones(plan)) {
    if (z.mid < plan.last) line();
    const r = rows.createDiv({ cls: `vk-fp-zrow${z.layers.length > 1 ? ' is-strong' : ''}` });
    r.createSpan({ cls: 'vk-fp-zpx', text: fpRange(z) });
    const mid = r.createDiv();
    mid.createDiv({ text: fpNames(z) });
    mid.createDiv({ cls: 'vk-note', text: z.layers.map((l) => tx(FP_LAYERS[l])).join(' + ') });
    r.createSpan({ cls: 'vk-tvb-tag', text: pts(z.mid - plan.last) });
  }
  line();
  zones.createDiv({ cls: 'vk-note', text: bt('A level is a zone about {a} points wide. Two or more kinds of level in one place count for more. Touching one is still close to a coin flip: wait for what happens there.', { a: set.tol * 2 }) });

  const wrong = tvPlanWrong(plan, br, leaf, read);
  if (wrong.length) {
    const card = vkCard(box, { label: tx('What would prove this wrong') });
    for (const line of wrong) card.createDiv({ cls: 'vk-fp-proof vk-tvb-fig', text: line });
  }

  const foot = box.createDiv({ cls: 'vk-fp-foot' });
  vkButton(foot, tx('Add to today\'s note'), async () => {
    const day = d.stamp.slice(0, 10);
    try { await view.plugin.writeDaySection(day, 'Flow plan', fpMarkdown(plan, list), 'all'); new Notice(bt('Plan saved in the note of {a}.', { a: day })); } catch (e) { new Notice(e.message); }
  }, { kind: 'secondary', icon: 'file-plus' });
  box.createDiv({ cls: 'vk-note', text: tx('Built from The Range lessons, Cabatrades\' field guides, Pavlovic\'s return to value and Cimi\'s 30-minute breakout: a checklist to think with, not an order to trade. It gives no sizes. Only the breakout has shown an edge here, and a small one: profit factor 1.19 on 690 NQ trades from 2022 to 2026, after costs. Cabatrades\' figures are his own and were not checked.') });
  box.createDiv({ cls: 'vk-note vk-tvo-stamp', text: `${d.symbol} · ${d.stamp} New York${plan.options ? ` · ${set.etf} ${tx('options')} ${plan.options}` : ''}` });
}

/** The footprint table: the newest `n` 5-minute bars, contracts sold × bought at each price. A marked cell is one ofImbalance names. */
function renderFootprint(box, d, n) {
  const all = ((d.foot && d.foot.bars) || []).filter((b) => (b.levels || []).length), step = ((d.foot && d.foot.row_ticks) || 1) * ((d.foot && d.foot.tick) || 0.25);
  if (!all.length) { box.createDiv({ cls: 'vk-note', text: tx('TrueVision has nothing for this yet.') }); return; }
  vkLabel(box, tx('Footprint, 5 minutes a bar'));
  const bars = all.slice(-n), { rows, by, tall, max } = ofPrintGrid(bars, step);
  const t = box.createDiv({ cls: 'vk-tvo-scroll' }).createEl('table', { cls: 'vk-fp-table' }), head = t.createEl('thead').createEl('tr');
  head.createEl('th', { text: tx('Price'), attr: { scope: 'col' } });
  for (const b of bars) head.createEl('th', { text: String(b.time_ny).slice(11), attr: { scope: 'col' } });
  const body = t.createEl('tbody');
  for (const p of rows) {
    const tr = body.createEl('tr', { cls: d.last >= p && d.last < p + tall ? 'is-now' : '' });
    tr.createEl('th', { text: tvPx(p), attr: { scope: 'row' } });
    bars.forEach((b, i) => {
      const c = by[i].get(p), td = tr.createEl('td');
      if (!c) return;
      const [s, a] = c, { buy, sell } = ofImbalance(by[i], p, tall);
      td.style.setProperty('--fp', `${Math.round((Math.abs(a - s) / max) * 36)}%`);
      td.addClass(a >= s ? 'is-up' : 'is-down');
      td.createSpan({ cls: sell ? 'is-hot' : '', text: String(s) }); td.createSpan({ cls: 'vk-fp-x', text: '×' }); td.createSpan({ cls: buy ? 'is-hot' : '', text: String(a) });
    });
  }
  const f = t.createEl('tfoot').createEl('tr');
  f.createEl('th', { text: tx('Delta'), attr: { scope: 'row' } });
  for (const b of bars) f.createEl('td', { cls: b.delta >= 0 ? 'is-up' : 'is-down', text: ofSigned(b.delta) });
}
