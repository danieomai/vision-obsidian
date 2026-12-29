// ---------- Monopo (monopo.vn): Chill Ambient Editorial Journal & Analytics ----------

function renderMonopoJournal(view, root, everyItem, allItems, groups) {
  const vm = vibeJournalVM(view, everyItem, allItems, groups);
  const wrap = root.createDiv({ cls: 'vb-mp-page' });
  const bgHost = wrap.createDiv({ cls: 'rf-mono-backdrop', attr: { 'aria-hidden': 'true' } });
  bgHost.createDiv({ cls: 'rf-mono-fallback' });
  if (typeof monopoAttachShader === 'function') monopoAttachShader(bgHost);

  const head = wrap.createDiv({ cls: 'vb-mp-head' });
  const hl = head.createDiv({ cls: 'vb-mp-hl' });
  hl.createDiv({ cls: 'vb-mp-k', text: vbSay('EDITORIAL ARCHIVE', 'NHẬT KÝ LỆNH') });
  hl.createDiv({ cls: 'vb-mp-title', text: tx('Journal') });
  const hr = head.createDiv({ cls: 'vb-mp-hr' });
  vibeMountFilters(hr, view, vm.scopeTrades, groups, () => view.render());
  hr.createEl('button', { cls: 'vb-mp-pill', text: tx('Share day') }).addEventListener('click', () => vm.openShareDay(vm.items[0] && vm.items[0].trade && vm.items[0].trade.date));
  hr.createEl('button', { cls: 'vb-mp-pill', text: tx('Share trade') }).addEventListener('click', () => { if (vm.items[0]) vm.openShareTrade(vm.items[0]); });
  hr.createEl('button', { cls: 'vb-mp-pill is-solid', text: `+ ${tx('New trade')}` }).addEventListener('click', () => new NewTradeModal(view.app, view.plugin, () => view.render()).open());

  const strip = wrap.createDiv({ cls: 'vb-mp-strip' });
  for (const [k, v] of [
    [tx('Trades'), String(vm.items.length)],
    [tx('Total P&L'), vibeFmtMoney(vm.s.net)],
    [tx('Win rate'), vm.items.length ? `${Math.round(vm.s.winRate)}%` : '—'],
    [tx('Unreviewed'), String(vm.items.filter((x) => !x.trade.reviewed).length)],
  ]) {
    const c = strip.createDiv({ cls: 'vb-mp-scell' });
    c.createDiv({ cls: 'vb-mp-k', text: k.toUpperCase() });
    vibeFitFigure(c.createDiv({ cls: 'vb-mp-sv tvj-lq-money', text: v }));
  }

  const list = wrap.createDiv({ cls: 'vb-mp-list' });
  for (const item of vm.items.slice(0, 80)) {
    const tr = item.trade, p = netPnl(tr), rr = rMultiple(tr);
    const row = list.createEl('button', { cls: 'vb-mp-row', attr: { type: 'button' } });
    row.createSpan({ cls: 'vb-mp-date', text: tr.date || '—' });
    row.createSpan({ cls: 'vb-mp-sym', text: `${tr.symbol || '—'} · ${String(tr.direction || 'long').toUpperCase()}` });
    row.createSpan({ cls: 'vb-mp-setup', text: (Array.isArray(tr.setups) && tr.setups[0]) || tr.setup || '—' });
    row.createSpan({ cls: 'vb-mp-r', text: rr !== null && Number.isFinite(rr) ? `${rr > 0 ? '+' : ''}${rr.toFixed(2)}R` : '—' });
    row.createSpan({ cls: `vb-mp-pnl tvj-lq-money ${vibeTone(p)}`, text: vibeFmtMoney(p) });
    row.addEventListener('click', () => vm.openTradeDetail(item, row));
  }
  if (!vm.items.length) list.createDiv({ cls: 'vb-mp-empty', text: tx('No trades in this view') });
  return true;
}

function renderMonopoAnalytics(view, root, allItems, groups) {
  const vm = vibeAnalyticsVM(view, allItems, groups);
  const wrap = root.createDiv({ cls: 'vb-mp-page' });
  const bgHost = wrap.createDiv({ cls: 'rf-mono-backdrop', attr: { 'aria-hidden': 'true' } });
  bgHost.createDiv({ cls: 'rf-mono-fallback' });
  if (typeof monopoAttachShader === 'function') monopoAttachShader(bgHost);

  const hero = wrap.createDiv({ cls: 'vb-mp-an-hero' });
  const head = hero.createDiv({ cls: 'vb-mp-head' });
  const hl = head.createDiv({ cls: 'vb-mp-hl' });
  hl.createDiv({ cls: 'vb-mp-k', text: `${vbSay('QUIET TELEMETRY', 'PHÂN TÍCH TĨNH')}  ·  ${vm.trades.length} ${tx('trades').toUpperCase()}` });
  vibeFitFigure(hl.createDiv({ cls: `vb-mp-hero-num tvj-lq-money ${vibeTone(vm.s.net)}`, text: vibeFmtMoney(vm.s.net) }));
  const lead = hl.createDiv({ cls: 'vb-mp-lead' });
  lead.createSpan({ text: `${vbSay('Expectancy', 'Kỳ vọng')} ${vibeFmtMoney(vm.expectancy)} ${vbSay('per trade', 'mỗi lệnh')}` });
  if (vm.topSetup) lead.createSpan({ cls: 'rf-mono-serif', text: `  ·  ${vm.topSetup.name}` });
  const hr = head.createDiv({ cls: 'vb-mp-hr' });
  vibeMountFilters(hr, view, vm.allTrades, groups, () => view.render());
  hr.createEl('button', { cls: 'vb-mp-pill', text: `${tx('Simulation')} →` }).addEventListener('click', () => { view.tab = 'simulation'; view.render(); });

  const strip = wrap.createDiv({ cls: 'vb-mp-strip' });
  for (const [k, v, sub] of [
    [tx('Win rate'), `${Math.round(vm.s.winRate)}%`, `${vm.s.wins}W · ${vm.s.losses}L`],
    [tx('Profit factor'), vm.s.profitFactor !== null ? vm.s.profitFactor.toFixed(2) : '—', vm.ratio ? `${vm.ratio.toFixed(2)}×` : '—'],
    [tx('Avg win RR'), vm.winR !== null ? `${vm.winR.toFixed(2)}R` : '—', vm.avgR !== null ? `${vbSay('avg', 'tb')} ${vm.avgR.toFixed(2)}R` : '—'],
    [tx('Max drawdown'), vm.s.maxDrawdown ? moneyWhole(-vm.s.maxDrawdown) : '—', vm.planKept.pct !== null ? `${vm.planKept.pct}% ${vbSay('plan', 'kế hoạch')}` : '—'],
  ]) {
    const c = strip.createDiv({ cls: 'vb-mp-scell' });
    c.createDiv({ cls: 'vb-mp-k', text: k.toUpperCase() });
    vibeFitFigure(c.createDiv({ cls: 'vb-mp-sv tvj-lq-money', text: v }));
    c.createDiv({ cls: 'vb-mp-ss', text: sub });
  }

  const curves = wrap.createDiv({ cls: 'vb-mp-pair' });
  const c1 = curves.createDiv({ cls: 'vb-mp-panel' });
  c1.createDiv({ cls: 'vb-mp-k', text: tx('Cumulative P&L').toUpperCase() });
  vibeSvgCurve(c1, vm.pts, { h: 220, stroke: 'var(--tvj-text)', sw: 1.8, fill: 'color-mix(in srgb, var(--tvj-accent, #a0e0ab) 12%, transparent)', dot: true, ends: true });
  const c2 = curves.createDiv({ cls: 'vb-mp-panel' });
  c2.createDiv({ cls: 'vb-mp-k', text: tx('Max drawdown').toUpperCase() });
  vibeSvgCurve(c2, vm.ddPts, { h: 220, stroke: 'var(--tvj-down, #ff7a6b)', sw: 1.6, fill: 'color-mix(in srgb, var(--tvj-down, #ff7a6b) 10%, transparent)', ends: true });

  const rich = wrap.createDiv({ cls: 'vb-mp-pair' });
  const dirBox = rich.createDiv({ cls: 'vb-mp-panel' });
  dirBox.createDiv({ cls: 'vb-mp-k', text: vbSay('DIRECTION & DISCIPLINE', 'HƯỚNG LỆNH & KỶ LUẬT') });
  for (const [lbl, st] of [['Long', vm.longStats], ['Short', vm.shortStats]]) {
    const r = dirBox.createDiv({ cls: 'vb-mp-lrow' });
    r.createSpan({ text: `${lbl} · ${st.trades}` });
    r.createSpan({ cls: 'vb-mp-ss', text: `${Math.round(st.wr)}% WR` });
    r.createSpan({ cls: `tvj-lq-money ${vibeTone(st.pnl)}`, text: vibeFmtMoney(st.pnl) });
  }
  const disc = dirBox.createDiv({ cls: 'vb-mp-lrow is-last' });
  disc.createSpan({ text: vbSay('Plan kept', 'Đúng kế hoạch') });
  disc.createSpan({ cls: 'vb-mp-ss', text: vm.planKept.pct !== null ? `${vm.planKept.pct}%` : '—' });
  disc.createSpan({ cls: 'tvj-lq-money', text: vm.planKept.total ? vibeFmtMoney(vm.planKept.keptPnl) : '—' });

  const rBox = rich.createDiv({ cls: 'vb-mp-panel' });
  rBox.createDiv({ cls: 'vb-mp-k', text: vbSay('R-DISTRIBUTION', 'PHÂN BỔ R') });
  const maxBin = Math.max(1, ...vm.rBins.map((b) => b.count));
  const hist = rBox.createDiv({ cls: 'vb-mp-hist' });
  for (const b of vm.rBins) {
    const col = hist.createDiv({ cls: 'vb-mp-hcol' });
    const trk = col.createDiv({ cls: 'vb-mp-htrack' });
    trk.createDiv({ cls: `vb-mp-hfill ${b.tone}`, attr: { style: `height:${b.count ? Math.max(8, Math.round((b.count / maxBin) * 100)) : 2}%` } });
    col.createSpan({ cls: 'vb-mp-ss', text: `${b.label} · ${b.count}` });
  }

  const wdPanel = wrap.createDiv({ cls: 'vb-mp-panel' });
  wdPanel.createDiv({ cls: 'vb-mp-k', text: vbSay('WEEKDAY CADENCE', 'THEO THỨ') });
  const wdRow = wdPanel.createDiv({ cls: 'vb-mp-wdrow' });
  for (const d of vm.weekdays) {
    const c = wdRow.createDiv({ cls: 'vb-mp-wdcell' });
    c.createSpan({ cls: 'vb-mp-k', text: d.name.toUpperCase() });
    c.createSpan({ cls: `vb-mp-sv tvj-lq-money ${d.trades ? vibeTone(d.pnl) : ''}`, text: d.trades ? vibeFmtMoney(d.pnl) : '—' });
    c.createSpan({ cls: 'vb-mp-ss', text: `${d.trades}t · ${Math.round(d.wr)}%` });
  }

  const cal = wrap.createDiv({ cls: 'vb-mp-panel' });
  const ch = cal.createDiv({ cls: 'vb-mp-head' });
  ch.createSpan({ cls: 'vb-mp-k', text: `${tx('Calendar').toUpperCase()}  ·  ${vm.month}` });
  const cn = ch.createDiv({ cls: 'vb-mp-hr' });
  cn.createEl('button', { cls: 'vb-mp-pill', text: '←' }).addEventListener('click', () => { view.calMonth = shiftMonth(vm.month, -1); view.render(); });
  cn.createEl('button', { cls: 'vb-mp-pill', text: '→' }).addEventListener('click', () => { view.calMonth = shiftMonth(vm.month, 1); view.render(); });
  lqCalGrid(view, cal, vm.month, vm.trades, (n) => vibeFmtMoney(n), '$');
  return true;
}

function renderMonopoAccounts(view, root, vm) {
  const wrap = root.createDiv({ cls: 'vb-mp-page vb-mp-acc' });
  const bgHost = wrap.createDiv({ cls: 'rf-mono-backdrop', attr: { 'aria-hidden': 'true' } });
  bgHost.createDiv({ cls: 'rf-mono-fallback' });
  if (typeof monopoAttachShader === 'function') monopoAttachShader(bgHost);

  const head = wrap.createDiv({ cls: 'vb-mp-head' });
  const hl = head.createDiv({ cls: 'vb-mp-hl' });
  hl.createDiv({ cls: 'vb-mp-k', text: `${vbSay('ACCOUNTS LEDGER', 'SỔ TÀI KHOẢN')}  ·  ${vm.open.length} ${vbSay('open', 'đang mở')}` });
  vibeFitFigure(hl.createDiv({ cls: 'vb-mp-hero-num tvj-lq-money', text: money(Math.round(vm.balance)) }));
  const sub = hl.createDiv({ cls: 'vb-mp-lead' });
  sub.createSpan({ text: `${vibeFmtMoney(vm.net)} ${tx('P&L')}  ·  ` });
  sub.createSpan({ cls: 'rf-mono-serif', text: `${vm.fundedCount} ${tx('Funded').toLowerCase()}` });
  if (vm.paidTotal > 0) sub.createSpan({ text: `  ·  ${money(Math.round(vm.paidTotal))} ${tx('paid out')}` });

  const hr = head.createDiv({ cls: 'vb-mp-hr' });
  hr.createEl('button', { cls: 'vb-mp-pill is-solid', text: `+ ${tx('Account')}` }).addEventListener('click', vm.onAddAccount);
  hr.createEl('button', { cls: 'vb-mp-pill', text: tx('Balances and status') }).addEventListener('click', vm.onBalances);
  hr.createEl('button', { cls: 'vb-mp-pill', text: `${tx('Challenge tracker')} →` }).addEventListener('click', vm.onTracker);

  const filters = wrap.createDiv({ cls: 'vb-mp-acc-filters' });
  for (const [k, label] of vm.choices) {
    const b = filters.createEl('button', { cls: `vb-mp-pill${vm.which === k ? ' is-solid' : ''}`, text: label });
    b.addEventListener('click', () => vm.setWhich(k));
  }

  const list = wrap.createDiv({ cls: 'rf-mono-index vb-mp-acc-list' });
  vm.rows.forEach((r, i) => {
    const row = list.createEl('button', { cls: `rf-mono-idx-row vb-mp-acc-row is-${r.state}`, attr: { type: 'button' } });
    row.createSpan({ cls: 'rf-mono-idx-no', text: String(i + 1).padStart(2, '0') });
    row.createSpan({ cls: 'rf-mono-idx-sym', text: r.a });
    row.createSpan({ cls: 'rf-mono-idx-setup', text: `${r.funded ? tx('Funded') : r.ch ? tx('Challenge') : tx('Account')} · ${tx(r.stateLabel)}` });
    row.createSpan({ cls: 'rf-mono-idx-date', text: r.ch && Number.isFinite(r.ch.room) ? `${tx('DD')} ${money(Math.round(r.ch.room))}` : '—' });
    row.createSpan({ cls: 'rf-mono-idx-r', text: r.bal ? money(Math.round(r.bal.balance)) : '—' });
    row.createSpan({ cls: `rf-mono-idx-pnl tvj-lq-money ${vibeTone(r.bal ? r.bal.net : 0)}`, text: r.bal ? vibeFmtMoney(r.bal.net) : '—' });
    row.addEventListener('click', () => vm.onOpenAccount(r.a));
    for (const hint of r.hints) list.createDiv({ cls: 'vb-mp-empty tvj-rule-hint', text: `${r.a}: ${hint}` });
  });
  if (!vm.rows.length) list.createDiv({ cls: 'vb-mp-empty', text: tx('No accounts here') });
  return true;
}
