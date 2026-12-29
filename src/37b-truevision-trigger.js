// ---------- TrueVision's Order flow tab: the session and the footprint, the reads of 18k drawn ----------

/** When the read was made, or that its session is over. */
const tvFlowChip = (r) => (r ? { text: r.over ? bt('Session over · {a}', { a: r.asOf }) : `${r.asOf} New York` } : undefined);
/** The read's sentence and lines; once the session is over the first line says so. */
function tvFlowPage(r) {
  const page = tvReadPage(r);
  if (r.over) page.plan = [tx(TRIG_OVER), ...page.plan];
  return page;
}

/** A fold the reader opened, or closed, stays so when a refresh draws the page again. */
function tvKeepOpen(view, card, part) {
  const open = view.flow.open || (view.flow.open = new Set());
  for (const det of card.querySelectorAll('details')) {
    const key = `${part} ${det.querySelector('summary').textContent}`;
    if (open.has(key)) det.open = true;
    else if (open.has(`shut ${key}`)) det.open = false;
    det.addEventListener('toggle', () => { open.delete(det.open ? `shut ${key}` : key); open.add(det.open ? key : `shut ${key}`); });
  }
}

/** Price over the last two hours with the level as two flat lines; under it buying less selling, the minutes read shaded. */
function tvTriggerPicture(view, chart, d, r) {
  const bars = tvDone(d).slice(-120), phone = view.phone(), from = bars[0].t, to = bars[bars.length - 1].t;
  const domain = [from, to], band = [Math.max(from, to - (r.minutes - 1) * 60), to], whole = (v) => Math.round(v).toLocaleString('en-US');
  const flat = (name, y) => ({ name, cls: 'is-s2', pts: [[from, y], [to, y]] });
  const lines = [{ name: d.symbol, cls: 'is-atm', pts: bars.map((b) => [b.t, b.close]) }];
  if (r.zone) lines.push(flat(bt('Level {a}', { a: r.v.z }), r.zone.lo), ...(r.zone.hi !== r.zone.lo ? [flat('', r.zone.hi)] : []));
  else lines.push(...[[r.above, r.v.a], [r.below, r.v.b]].filter(([y]) => y !== null).map(([y, name]) => flat(bt('Level {a}', { a: name }), y)));
  view.lineChart(chart, lines, { domain, band, h: phone ? 170 : 220, bare: true, x: ofClock, y: whole });
  let sum = 0;
  view.lineChart(chart, [{ name: tx('Bought less sold'), cls: 'is-s1', pts: bars.map((b) => [b.t, (sum += b.delta)]) }], { domain, band, h: phone ? 110 : 130, x: ofClock, y: whole });
  chart.createDiv({ cls: 'vk-note', text: bt('Shaded: the last {a} minutes.', { a: r.minutes }) });
}

/** Everything the session shows beside the answer: how much traded, where price sits, four figures and the whole day. The answer above
 *  is the one read of who is winning, so no second sentence about it here. */
function tvSessionSoFar(view, box, d) {
  const { session: s, last } = d, now = ofNow(d.bars, s, last), bands = ofBands(d.bars), sum = ofSum(tvDone(d).slice(-TRIG_NOW));
  if (sum && sum.volume) box.createDiv({ cls: 'vk-note', text: bt('Contracts in the last 15 minutes: {a}. Net one way: {b}%.', { a: sum.volume.toLocaleString('en-US'), b: (Math.abs(sum.share) * 100).toFixed(1) }) });
  if (now.value) box.createDiv({ cls: 'vk-note', text: tx(now.value === 'inside' ? 'Price is inside the value area.' : now.value === 'above' ? 'Price is above the value area.' : 'Price is below the value area.') });

  const stats = box.createDiv({ cls: 'vk-stats vk-stats--4' });
  const stat = (label, value, sub, tone) => vkStat(stats, tx(label), value, sub, { size: 'l', numTone: tone, unit: '' });
  stat('Last price', tvPx(last), d.status === 'live' ? tx('Live') : tx('Market closed'));
  stat('Session delta', ofSigned(s.delta), bt('{a} contracts', { a: tvPx(s.volume) }), ofTone(s.delta));
  stat('From VWAP', now.vwap === null ? '—' : ofSigned(now.vwap, 2), s.vwap ? `VWAP ${tvPx(s.vwap)}${bands ? ` · ${ofSigned((last - bands.vwap) / bands.sd, 1)}σ` : ''}` : '');
  // the whole book when it came, else the ten prices each side the snapshot carries; the largest order waiting on each side
  const book = d.depth && (d.depth.bids || []).length ? d.depth : { ...d.book }, bid = book.bid_size || 0, ask = book.ask_size || 0, most = (a) => (a || []).reduce((x, r) => (!x || r[1] > x[1] ? r : x), null);
  const mb = most(book.bids), ma = most(book.asks);
  stat('Resting orders', bid + ask ? `${Math.round((bid / (bid + ask)) * 100)}%` : '—', bid + ask && mb && ma ? bt('are bids. Largest: {a} at {b}, {c} at {d}', { a: mb[1], b: tvPx(mb[0]), c: ma[1], d: tvPx(ma[0]) }) : tx('No order book right now'));

  vkLabel(box, tx(d.kind === 'rth' ? 'Regular session' : 'Full session'));
  const chart = box.createDiv({ cls: 'vk-tvo-chart' });
  const at = (b) => b.t, start = d.bars.length ? d.bars[0].cvd - d.bars[0].delta : 0;
  const domain = d.bars.length ? [at(d.bars[0]), at(d.bars[d.bars.length - 1])] : null;
  const lines = [{ name: d.symbol, cls: 'is-atm', pts: d.bars.map((b) => [at(b), b.close]) }], path = ofBandPath(d.bars);
  if (path.length > 2) lines.push({ name: 'VWAP', cls: 'is-s1', pts: path.map((p) => [p.t, p.vwap]) }, { name: '±2σ', cls: 'is-band', pts: path.map((p) => [p.t, p.vwap + 2 * p.sd]) }, { name: '', cls: 'is-band', pts: path.map((p) => [p.t, p.vwap - 2 * p.sd]) });
  view.lineChart(chart, lines, { domain, x: ofClock, y: (v) => Math.round(v).toLocaleString('en-US') });
  view.lineChart(chart, [{ name: tx('Cumulative delta'), cls: 'is-s1', pts: d.bars.map((b) => [at(b), b.cvd - start]) }], { domain, x: ofClock, y: (v) => Math.round(v).toLocaleString('en-US') });
  box.createDiv({ cls: 'vk-note', text: tx('Delta is contracts bought at the ask less contracts sold at the bid.') });
}

/** The session's levels as a map, beside the volume by price. */
function tvVolumeLevels(box, d) {
  const pair = box.createDiv({ cls: 'vk-of-pair' }), side = (label) => { const el = pair.createDiv(); vkLabel(el, tx(label)); return el; };
  const levels = ofLevels(d.session, d.levels, d.last);
  if (levels.length) tvPriceMap(side('Levels'), { keyLevels: levels, spot: d.last, em: null });
  ofProfileChart(side('Volume by price'), d.profile, d.last);
}

function tvLargeOrders(box, d) {
  if (d.big.length) ofBigTable(box, d.big); else box.createDiv({ cls: 'vk-note', text: tx('No large orders yet.') });
  const paid = ofPaidText(d.big);
  if (paid) box.createDiv({ cls: 'vk-note', text: paid });
  if (d.big.length) box.createDiv({ cls: 'vk-note', text: tx('20 contracts or more. Orders the feed sent twice are counted once. A positive figure means price went the order\'s way.') });
}

/** The session: who is winning at the level. */
function tvTriggerPage(view, root, d, plan) {
  const r = tvTriggerRead(d, plan);
  const card = tvExplain(view, root, {
    ask: tx('Who is winning at the level?'), chip: tvFlowChip(r), cls: 'vk-mn-two',
    ...(r ? { ...tvFlowPage(r), facts: tvTriggerFacts(r), changes: tvTriggerChanges(r) } : { says: tx(TRIG_MISSING) }),
    draw: r && tvDone(d).length > 1 ? (chart) => tvTriggerPicture(view, chart, d, r) : null,
    folds: [
      { title: tx('The session so far'), fill: (box) => tvSessionSoFar(view, box, d) },
      { title: tx('Levels and volume by price'), fill: (box) => tvVolumeLevels(box, d) },
      { title: tx('Large orders'), fill: (box) => tvLargeOrders(box, d) },
    ],
    how: TRIG_HOW.map((line) => tx(line)),
  });
  tvKeepOpen(view, card, 'flow');
}

/** The footprint: who paid up, price by price. A phone shows four bars, and the answer reads the same rows as the table. */
function tvPrintPage(view, root, d) {
  const n = root.clientWidth && root.clientWidth < 660 ? 4 : PRINT_WIDE, r = tvPrintRead(d, n);
  const card = tvExplain(view, root, {
    ask: tx('Who paid up, price by price?'), chip: tvFlowChip(r), cls: 'vk-mn-two vk-mn-wide vk-fp-print',
    ...(r ? { ...tvFlowPage(r), facts: tvPrintFacts(r), changes: tvPrintChanges(r) } : { says: tx('TrueVision has nothing for this yet.') }),
    draw: r ? (chart) => renderFootprint(chart, d, n) : null,
    how: r ? PRINT_HOW.map((line) => tx(line)) : [],
  });
  tvKeepOpen(view, card, 'print');
}
