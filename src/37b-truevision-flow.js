// ---------- the Order flow screen and a trade's Flow tab ----------
// Draws what 18e-orderflow.js works out. Loads when opened, on Refresh, and once a minute while the tab is on screen.

const ofSigned = (n, d = 0) => (Number.isFinite(n) ? `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: d })}` : '—');
const ofTone = (n) => (n > 0 ? 'gain' : n < 0 ? 'lose' : '');
const ofClock = (s) => new Date(s * 1000).toLocaleTimeString('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit' });
/** "+320 on 8,100 contracts (3.9%), price +12.5" */
const ofSumText = (s) => bt('Delta {a} on {b} contracts ({c}%), price {d}', { a: ofSigned(s.delta), b: s.volume.toLocaleString('en-US'), c: (Math.abs(s.share) * 100).toFixed(1), d: ofSigned(s.move, 2) });

/** Price above, each minute's delta below on the same minutes. `marks` = [{ t, label }] are upright lines. */
function ofFlowChart(parent, bars, marks = []) {
  if (bars.length < 2) return null;
  const H = 240, L = 52, R = 10, T = 18, PB = 146, DT = 162, DB = 216;
  const hi = Math.max(...bars.map((b) => b.high)), lo = Math.min(...bars.map((b) => b.low)), dm = Math.max(1, ...bars.map((b) => Math.abs(b.delta)));
  const t0 = bars[0].t, t1 = bars[bars.length - 1].t + 60, sum = ofSum(bars);
  return tvChart(parent, H, `${tx('Price and delta by minute')}. ${ofSumText(sum)}`, (svg, W) => {
    const X = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R), Y = (p) => T + ((hi - p) / (hi - lo || 1)) * (PB - T), mid = (DT + DB) / 2;
    for (const p of [hi, (hi + lo) / 2, lo]) { svgEl(svg, 'line', { x1: L, x2: W - R, y1: Y(p), y2: Y(p), class: 'vk-tvo-grid' }); tvText(svg, L - 6, Y(p) + 4, Math.round(p).toLocaleString('en-US'), 'vk-tvo-axis', 'end'); }
    svgEl(svg, 'line', { x1: L, x2: W - R, y1: mid, y2: mid, class: 'vk-tvb-rail' });
    tvText(svg, L - 6, mid + 4, tx('Delta'), 'vk-tvo-axis', 'end');
    const bw = Math.max(1, ((W - L - R) / ((t1 - t0) / 60)) * 0.7);
    for (const b of bars) {
      const h = Math.max(0.5, (Math.abs(b.delta) / dm) * ((DB - DT) / 2));
      const r = svgEl(svg, 'rect', { x: X(b.t + 30) - bw / 2, y: b.delta >= 0 ? mid - h : mid, width: bw, height: h, class: `vk-tvb-bar ${b.delta >= 0 ? 'is-up' : 'is-down'}` });
      svgEl(r, 'title').textContent = `${ofClock(b.t)} · ${tx('Delta')} ${ofSigned(b.delta)} · ${b.close}`;
    }
    svgEl(svg, 'path', { d: bars.map((b, i) => `${i ? 'L' : 'M'}${X(b.t + 30).toFixed(1)},${Y(b.close).toFixed(1)}`).join(''), class: 'vk-tvo-path vk-of-price' });
    for (const m of marks) {
      if (m.t < t0 || m.t > t1) continue;
      const right = X(m.t) > W - 90;
      svgEl(svg, 'line', { x1: X(m.t), x2: X(m.t), y1: T - 6, y2: DB, class: 'vk-of-mark' });
      tvText(svg, X(m.t) + (right ? -5 : 5), m.low ? PB - 4 : T - 6, m.label, 'vk-of-marktext', right ? 'end' : 'start');
    }
    const n = W < 440 ? 2 : 4;
    for (let i = 0; i <= n; i++) { const t = t0 + ((t1 - t0) * i) / n; tvText(svg, X(t), H - 6, ofClock(t), 'vk-tvo-axis', i === 0 ? 'start' : i === n ? 'end' : 'middle'); }
  }, 'vk-tvo-line');
}

/** Contracts by price: sold on the left part of a bar, bought on the right, the value area at full strength. */
function ofProfileChart(parent, prof, last) {
  const { step, rows } = ofProfileRows(prof.profile, (prof.row_ticks || 1) * (prof.tick || 0.25));
  if (rows.length < 2) { parent.createDiv({ cls: 'vk-note', text: tx('TrueVision has nothing for this yet.') }); return null; }
  const RH = 12, T = 6, H = rows.length * RH + T * 2, max = Math.max(...rows.map((r) => r[1] + r[2]));
  const inRow = (r, p) => p >= r[0] && p < r[0] + step;
  const key = parent.createDiv({ cls: 'vk-tvb-key' });
  key.createSpan({ cls: 'is-down', text: tx('sold at the bid') }); key.createSpan({ cls: 'is-up', text: tx('bought at the ask') });
  return tvChart(parent, H, `${tx('Volume by price')}: POC ${tvPx(prof.poc)}, ${tx('Value high')} ${tvPx(prof.vah)}, ${tx('Value low')} ${tvPx(prof.val)}`, (svg, W) => {
    const L = 62, full = W - L - 104;
    rows.forEach((r, i) => {
      const y = T + i * RH, w = ((r[1] + r[2]) / max) * full, sw = w * (r[1] / (r[1] + r[2])), quiet = r[0] + step <= prof.val || r[0] > prof.vah;
      const g = svgEl(svg, 'g', { class: `vk-of-row${quiet ? ' is-quiet' : ''}` });
      svgEl(g, 'title').textContent = `${tvPx(r[0])} · ${r[1].toLocaleString('en-US')} ${tx('sold at the bid')} · ${r[2].toLocaleString('en-US')} ${tx('bought at the ask')}`;
      svgEl(g, 'rect', { x: L, y: y + 1, width: sw, height: RH - 2, class: 'vk-tvb-bar is-down' });
      svgEl(g, 'rect', { x: L + sw, y: y + 1, width: w - sw, height: RH - 2, class: 'vk-tvb-bar is-up' });
      if (i % 3 === 0) tvText(svg, L - 8, y + RH - 2, tvPx(r[0]), 'vk-tvo-axis', 'end');
      const tags = [inRow(r, last) ? tx('Now') : '', inRow(r, prof.poc) ? 'POC' : '', inRow(r, prof.vah) ? tx('Value high') : '', inRow(r, prof.val) ? tx('Value low') : ''].filter(Boolean);
      if (tags.length) tvText(svg, L + w + 8, y + RH - 2, tags.join(' · '), 'vk-of-marktext');
    });
  }, 'vk-of-profile');
}

/** The large orders as a table, newest first. */
function ofBigTable(parent, rows, n = 12) {
  const table = parent.createEl('table', { cls: 'vk-of-big' });
  const head = table.createEl('thead').createEl('tr');
  for (const h of ['Time', 'Side', 'Size', 'Average price', '5 min later']) head.createEl('th', { text: tx(h), attr: { scope: 'col' } });
  const body = table.createEl('tbody');
  for (const r of rows.slice(-n).reverse()) {
    const tr = body.createEl('tr');
    tr.createEl('td', { text: String(r.time_ny).slice(11) });
    tr.createEl('td', { cls: r.side === 'buy' ? 'is-up' : 'is-down', text: tx(r.side === 'buy' ? 'Buy' : 'Sell') });
    tr.createEl('td', { text: r.size.toLocaleString('en-US') });
    tr.createEl('td', { text: tvPx(r.avg_price) });
    tr.createEl('td', { cls: r.after > 0 ? 'is-up' : r.after < 0 ? 'is-down' : '', text: r.after === null || r.after === undefined ? '—' : ofSigned(r.after, 2) });
  }
}

/** How often each side's large orders were paid: "Buyers 7 of 12, sellers 3 of 10 went their way five minutes later". */
function ofPaidText(rows) {
  const n = (side) => { const own = rows.filter((r) => r.side === side && r.after !== null && r.after !== undefined); return [own.filter((r) => r.after > 0).length, own.length]; };
  const [a, b] = n('buy'), [c, d] = n('sell');
  return b + d ? bt('Five minutes later price had gone the order\'s way for {a} of {b} buys and {c} of {d} sells this session.', { a, b, c, d }) : '';
}

/** Plan and Order flow on the TrueVision screen. `view.flow` = { part, data: { NQ, ES }, errors, loading }; the market is the screen's own. */
function renderFlow(view, root) {
  const st = view.flow, symbol = view.future(), plan = view.mode === 'plan', box = root.createDiv({ cls: 'vk-tvo vk-of' });
  const empty = (text, label, go) => {
    const card = vkCard(box, { label: tx(plan ? 'Plan' : 'Order flow'), cls: 'vk-tv-none' });
    card.createDiv({ cls: 'vk-note', text });
    vkButton(card.createDiv({ cls: 'vk-fp-foot' }), label, go, { kind: 'primary' });
  };
  if (!view.plugin.ofReady()) return empty(tx('Add your order flow key (tvof_…) in Settings to see NQ and ES order flow here and on your trades.'), tx('Open settings'), () => { const s = view.app.setting; s.open(); s.openTabById(view.plugin.manifest.id); });
  if (!view.hasFlow()) return empty(bt('TrueVision has order flow for NQ and ES. For {a} it has the options.', { a: symbol }), bt('Open {a} options', { a: symbol }), () => view.go('options'));
  const d = st.data[symbol], err = st.errors[symbol];
  if (!plan) {
    const bar = box.createDiv({ cls: 'vk-tvo-parts' });
    vkTabs(bar, [['flow', tx('The session')], ['print', tx('Footprint')]], st.part, (k) => { st.part = k; softRender(view, () => view.renderBody()); }, { cls: 'vk-tvo-tabs' });
  }
  if (err) {
    box.createDiv({ cls: 'vk-note', text: err, attr: { role: 'alert' } });
    // loadFlow marks itself as on its way before the page is drawn again, so the draw does not ask a second time
    if (!st.loading) vkButton(box.createDiv({ cls: 'vk-fp-foot' }), tx('Try again'), () => { delete st.errors[symbol]; view.loadFlow(true); softRender(view, () => view.renderBody()); }, { icon: 'refresh-cw' });
  }
  if (!d) {
    if (err) return;
    box.createDiv({ cls: 'vk-note', text: tx('Loading…'), attr: { role: 'status' } });
    if (!st.loading) view.loadFlow(); // drawn with nothing on its way (a key just added in Settings): ask now
    return;
  }
  if (plan) return renderFlowPlan(view, box, d, view.books[view.ticker]);
  if (st.part === 'print') tvPrintPage(view, box, d); else tvTriggerPage(view, box, d, view.plugin.flowPlan(d, view.books[view.ticker]));
  box.createDiv({ cls: 'vk-note vk-tvo-stamp', text: `${symbol} · ${d.stamp} New York` });
}

/** A trade's Flow tab: `load()` answers { bars, big } and runs when the tab is opened. */
function renderTradeFlow(body, t, load) {
  const box = body.createDiv({ cls: 'vk-of-trade' });
  const wait = box.createDiv({ cls: 'tvj-lq-to-note', text: tx('Loading…'), attr: { role: 'status' } });
  return load().then((d) => {
    if (!box.isConnected) return;
    box.empty();
    const read = ofEntryRead(d.bars, t);
    if (!read) { box.createDiv({ cls: 'tvj-lq-to-note', text: tx('No order flow is kept for this time.') }); return; }
    box.createEl('h3', { cls: 'vk-of-line', text: tx(ofEntryLine(read)) });
    const { outMs } = tradeMoments(t), marks = [{ t: read.at, label: tx('Entry') }];
    if (outMs) marks.push({ t: Math.floor(outMs / 1000), label: tx('Exit'), low: true });
    ofFlowChart(box, d.bars, marks);
    const rows = box.createDiv({ cls: 'tvj-lq-to-rows' });
    const row = (label, value, tone = '') => { const x = rows.createDiv({ cls: 'tvj-lq-to-row' }); x.createSpan({ cls: 'tvj-lq-to-row-label', text: label }); x.createSpan({ cls: `tvj-lq-to-row-value ${tone}`.trim(), text: value }); };
    row(bt('{a} min before', { a: read.minutes }), ofSumText(read.pre));
    if (read.post) row(tx('5 min after'), ofSumText(read.post));
    const net = d.big.reduce((n, b) => n + (b.side === 'buy' ? b.size : -b.size), 0);
    if (d.big.length) row(tx('Large orders within 5 min'), bt('{a} orders, net {b}', { a: d.big.length, b: ofSigned(net) }));
    if (read.priceOff) box.createDiv({ cls: 'tvj-lq-to-note', text: tx('Your entry price was not traded in that minute, so the time or contract in this note may be off.') });
    box.createDiv({ cls: 'tvj-lq-to-note', text: tx('Times are New York. This describes the flow; it does not grade the trade.') });
  }).catch((e) => { if (wait.isConnected) { wait.setText(e.message); wait.setAttribute('role', 'alert'); } });
}
