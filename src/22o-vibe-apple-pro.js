// ---------- VIBE 5: APPLE PRO — Authentic Apple Storefront (media_1797729624405_6177ab1f.md) ----------
// Obsidian #000000 stage, Graphite #0e0e0e 20px local product bar, Carbon #1d1d1f 28px comparison panel,
// #000000 28px feature metric tiles, Pale #ffffff comparison card (#0066cc links), #0071e3 purchase pills,
// #6e6e73 outlined pills, Copper #b64400 text-only "NEW" markers. Zero serif, zero drop shadows.

function renderAppleProJournal(view, root, everyItem, allItems, groups) {
  const vm = vibeJournalVM(view, everyItem, allItems, groups);
  const store = root.createDiv({ cls: 'vb-ap-store' });

  // 1. Contained local Product Section Navigation (#0e0e0e, 20px radius, 1px #282828 keyline)
  const navBar = store.createDiv({ cls: 'vb-ap-snav' });
  const navL = navBar.createDiv({ cls: 'vb-ap-snav-l' });
  navL.createSpan({ cls: 'vb-ap-snav-name', text: tx('Journal') });
  const links = navL.createDiv({ cls: 'vb-ap-snav-links' });
  for (const [k, lbl] of [['trades', tx('Trades')], ['daily', tx('Daily')], ['weekly', tx('Weekly')]]) {
    const a = links.createEl('button', { cls: `vb-ap-snav-link${k === 'trades' ? ' is-on' : ''}`, text: lbl });
    a.addEventListener('click', () => { if (k !== 'trades') vm.setMode(k); });
  }
  const navR = navBar.createDiv({ cls: 'vb-ap-snav-r' });
  const pillNew = navR.createEl('button', { cls: 'vb-ap-buy', text: `+ ${tx('New trade')}` });
  pillNew.addEventListener('click', vm.openNew);

  // 2. Obsidian #000000 Hero Product Stage (displays the currently selected execution)
  const stage = store.createDiv({ cls: 'vb-ap-stage' });
  const renderStage = (item) => {
    stage.empty();
    if (!item) {
      stage.createDiv({ cls: 'vb-ap-empty', text: tx('No trades match these filters.') });
      return;
    }
    const idx = vm.items.indexOf(item);
    const t = item.trade, p = netPnl(t), rr = rMultiple(t);
    if (!t.reviewed) stage.createDiv({ cls: 'vb-ap-newmark', text: vbSay('New', 'Mới') });
    stage.createDiv({ cls: 'vb-ap-prodname', text: `${String(t.symbol || '—').toUpperCase()} ${String(t.direction || 'long').charAt(0).toUpperCase() + String(t.direction || 'long').slice(1).toLowerCase()}` });
    vibeFitFigure(stage.createDiv({ cls: `vb-ap-display tvj-lq-money ${vibeTone(p)}`, text: vibeFmtMoney(p) }));
    const specLine = [t.date || '—', t.account || '', sessionOf(t) || ''].filter(Boolean).join('  ·  ');
    stage.createDiv({ cls: 'vb-ap-stagesub', text: specLine });

    // Compact purchase cluster: dark pricing capsule + Apple Blue pill + outlined pill
    const cluster = stage.createDiv({ cls: 'vb-ap-cluster' });
    const capTxt = (t.entry !== undefined && t.entry !== null && t.exit !== undefined && t.exit !== null)
      ? `${t.entry} → ${t.exit}${rr !== null && Number.isFinite(rr) ? `  ·  ${vibeFmtR(rr)}` : ''}`
      : (rr !== null && Number.isFinite(rr) ? vibeFmtR(rr) : String(t.account || 'Execution'));
    cluster.createSpan({ cls: 'vb-ap-capsule', text: capTxt });
    cluster.createEl('button', { cls: 'vb-ap-buy', text: t.reviewed ? vbSay('Edit review', 'Sửa review') : tx('Review') }).addEventListener('click', () => vm.openTradeReview(item));
    cluster.createEl('button', { cls: 'vb-ap-outline', text: tx('Share trade') }).addEventListener('click', () => vm.openShareTrade(item));
    cluster.createEl('button', { cls: 'vb-ap-outline', text: tx('Share day') }).addEventListener('click', () => vm.openShareDay(t.date));
    cluster.createEl('button', { cls: 'vb-ap-link', text: `${vbSay('Open note', 'Mở ghi chú')} ›` }).addEventListener('click', () => vm.openTradeFile(item));

    // Clean Prev/Next stepper tucked quietly below
    if (vm.items.length > 1) {
      const step = stage.createDiv({ cls: 'vb-ap-step' });
      const prev = step.createEl('button', { cls: 'vb-ap-stepbtn', text: `‹ ${vbSay('Prev', 'Trước')}` });
      prev.disabled = idx <= 0;
      prev.addEventListener('click', () => {
        const target = vm.items[idx - 1];
        if (target && target.file) { view._vibeSel = target.file.path; syncTiles(); renderStage(target); }
      });
      step.createSpan({ cls: 'vb-ap-stepidx', text: `${idx + 1} / ${vm.items.length}` });
      const next = step.createEl('button', { cls: 'vb-ap-stepbtn', text: `${vbSay('Next', 'Sau')} ›` });
      next.disabled = idx >= vm.items.length - 1;
      next.addEventListener('click', () => {
        const target = vm.items[idx + 1];
        if (target && target.file) { view._vibeSel = target.file.path; syncTiles(); renderStage(target); }
      });
    }
  };

  // 3. Carbon #1d1d1f Comparison Panel (28px radius) with grid of Obsidian #000000 28px Feature Tiles
  const panel = store.createDiv({ cls: 'vb-ap-panel' });
  const pHead = panel.createDiv({ cls: 'vb-ap-panel-head' });
  const pTitle = pHead.createDiv();
  pTitle.createDiv({ cls: 'vb-ap-panel-h', text: vbSay('Which execution stands out?', 'Lệnh nào nổi bật nhất?') });
  pTitle.createDiv({ cls: 'vb-ap-panel-sub', text: `${vm.items.length} ${tx('trades')}  ·  ${Math.round(vm.s.winRate)}% ${tx('Win rate')}` });
  const pCtrl = pHead.createDiv({ cls: 'vb-ap-filters' });
  for (const [k, lbl] of [['all', vbSay('All', 'Tất cả')], ['win', vbSay('Wins', 'Thắng')], ['loss', vbSay('Losses', 'Thua')], ['pending', vbSay('Pending', 'Chờ')]]) {
    const b = pCtrl.createEl('button', { cls: `vb-ap-fchip${vm.statusFilter === k ? ' is-on' : ''}`, text: lbl });
    b.addEventListener('click', () => { view._vibeFilter = k; view.render(); });
  }
  const search = pCtrl.createEl('input', { cls: 'vb-ap-input', attr: { type: 'search', placeholder: vbSay('Search symbol, setup…', 'Tìm mã, setup…'), value: vm.q } });
  let tmr = 0;
  search.addEventListener('input', () => {
    window.clearTimeout(tmr);
    tmr = window.setTimeout(() => { view._vibeQuery = search.value; view.render(); }, 180);
  });

  const tileGrid = panel.createDiv({ cls: 'vb-ap-tilegrid' });
  const syncTiles = () => {
    tileGrid.querySelectorAll('.vb-ap-tile').forEach((el) => el.classList.toggle('is-sel', el.dataset.path === view._vibeSel));
  };
  vm.items.slice(0, 24).forEach((item) => {
    const t = item.trade, p = netPnl(t), rr = rMultiple(t);
    const isSel = vm.selected && item.file && vm.selected.file && item.file.path === vm.selected.file.path;
    const tile = tileGrid.createEl('button', { cls: `vb-ap-tile${isSel ? ' is-sel' : ''}`, attr: { type: 'button', 'data-path': item.file ? item.file.path : '' } });
    const top = tile.createDiv({ cls: 'vb-ap-tile-top' });
    top.createSpan({ cls: 'vb-ap-tile-sym', text: String(t.symbol || '—').toUpperCase() });
    if (!t.reviewed) top.createSpan({ cls: 'vb-ap-newmark is-sm', text: vbSay('New', 'Mới') });
    else top.createSpan({ cls: 'vb-ap-tile-date', text: vibeShortDate(t.date) });
    vibeFitFigure(tile.createDiv({ cls: `vb-ap-tile-stat tvj-lq-money ${vibeTone(p)}`, text: vibeFmtMoney(p) }));
    const sub = [String(t.direction || 'long').toUpperCase(), rr !== null && Number.isFinite(rr) ? vibeFmtR(rr) : '', Array.isArray(t.setups) && t.setups[0] ? t.setups[0] : ''].filter(Boolean).join(' · ');
    tile.createDiv({ cls: 'vb-ap-tile-sub', text: sub });
    tile.addEventListener('click', () => {
      if (item.file) view._vibeSel = item.file.path;
      syncTiles();
      renderStage(item);
      stage.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  });

  // 4. White #ffffff Pale Comparison Card (signature Apple storefront contrast reset!)
  const white = store.createDiv({ cls: 'vb-ap-white' });
  const wHead = white.createDiv({ cls: 'vb-ap-white-head' });
  wHead.createDiv({ cls: 'vb-ap-white-h', text: vbSay('At a glance.', 'Tổng quan nhanh.') });
  wHead.createEl('button', { cls: 'vb-ap-cobalt', text: `${tx('Open Analytics')} ›` }).addEventListener('click', () => view.plugin.openDashboardTab('analytics'));
  const wGrid = white.createDiv({ cls: 'vb-ap-white-grid' });
  for (const [k, v, sub] of [
    [tx('Total P&L'), vibeFmtMoney(vm.s.net), `${vm.trades.length} ${tx('trades')}`],
    [tx('Win rate'), `${Math.round(vm.s.winRate)}%`, `${vm.s.wins}W / ${vm.s.losses}L`],
    [tx('Avg win RR'), vm.winR !== null ? `${vm.winR.toFixed(2)}R` : '—', vbSay('Average winner', 'Trung bình thắng')],
    [vbSay('Pending review', 'Chờ review'), String(vm.waiting), vm.waiting ? vbSay('Needs attention', 'Cần xem lại') : vbSay('All cleared', 'Đã xong hết')],
  ]) {
    const cell = wGrid.createDiv({ cls: 'vb-ap-wcell' });
    cell.createDiv({ cls: 'vb-ap-wk', text: k });
    cell.createDiv({ cls: 'vb-ap-wv tvj-lq-money', text: v });
    cell.createDiv({ cls: 'vb-ap-ws', text: sub });
  }

  renderStage(vm.selected);
  return true;
}

function renderAppleProAnalytics(view, root, allItems, groups) {
  const vm = vibeAnalyticsVM(view, allItems, groups);
  const store = root.createDiv({ cls: 'vb-ap-store' });

  // 1. Local Product Section Navigation
  const navBar = store.createDiv({ cls: 'vb-ap-snav' });
  const navL = navBar.createDiv({ cls: 'vb-ap-snav-l' });
  navL.createSpan({ cls: 'vb-ap-snav-name', text: tx('Analytics') });
  const navR = navBar.createDiv({ cls: 'vb-ap-snav-r' });
  vibeMountFilters(navR, view, vm.allTrades, groups, () => view.render());
  navR.createEl('button', { cls: 'vb-ap-buy', text: `${tx('Simulation')} ›` }).addEventListener('click', () => { view.tab = 'simulation'; view.render(); });

  // 2. Obsidian #000000 Hero Stage
  const stage = store.createDiv({ cls: 'vb-ap-stage' });
  stage.createDiv({ cls: 'vb-ap-prodname', text: tx('Cumulative P&L') });
  vibeFitFigure(stage.createDiv({ cls: `vb-ap-display tvj-lq-money ${vibeTone(vm.s.net)}`, text: vibeFmtMoney(vm.s.net) }));
  const cluster = stage.createDiv({ cls: 'vb-ap-cluster' });
  cluster.createSpan({ cls: 'vb-ap-capsule', text: `${vm.trades.length} ${tx('trades')}  ·  ${Math.round(vm.s.winRate)}% ${tx('Win rate')}  ·  PF ${vm.s.profitFactor !== null ? vm.s.profitFactor.toFixed(2) : '—'}` });

  // 3. Highlights Media Frame (28px, toggle between Equity & Drawdown via #333336 playback capsule)
  const frame = store.createDiv({ cls: 'vb-ap-media' });
  const chartMode = view._apChart || 'equity';
  const fTop = frame.createDiv({ cls: 'vb-ap-media-top' });
  fTop.createSpan({ cls: 'vb-ap-media-title', text: chartMode === 'dd' ? tx('Max drawdown') : tx('Cumulative P&L') });
  const cap = fTop.createDiv({ cls: 'vb-ap-segcap' });
  for (const [k, lbl] of [['equity', vbSay('Equity', 'Lợi nhuận')], ['dd', vbSay('Drawdown', 'Sụt giảm')]]) {
    const b = cap.createEl('button', { cls: `vb-ap-segbtn${chartMode === k ? ' is-on' : ''}`, text: lbl });
    b.addEventListener('click', () => { view._apChart = k; view.render(); });
  }
  const stroke = chartMode === 'dd' ? 'var(--tvj-down, #ff6961)' : 'var(--tvj-accent, #2997ff)';
  const fillCol = chartMode === 'dd' ? 'color-mix(in srgb, var(--tvj-down, #ff6961) 14%, transparent)' : 'color-mix(in srgb, var(--tvj-accent, #2997ff) 14%, transparent)';
  vibeSvgCurve(frame, chartMode === 'dd' ? vm.ddPts : vm.pts, { h: 260, stroke, sw: 2.8, fill: fillCol, zeroColor: 'var(--ap-zero, rgba(255,255,255,0.16))', dot: true, ends: true });

  // 4. Carbon #1d1d1f Comparison Panel holding 6 Obsidian #000000 28px Feature Metric Tiles
  const panel = store.createDiv({ cls: 'vb-ap-panel' });
  panel.createDiv({ cls: 'vb-ap-panel-h', text: vbSay('Performance specs.', 'Chỉ số hiệu suất.') });
  const mGrid = panel.createDiv({ cls: 'vb-ap-tilegrid is-3' });
  for (const [k, v, sub, tone] of [
    [tx('Win rate'), `${Math.round(vm.s.winRate)}%`, `${vm.s.wins}W / ${vm.s.losses}L`, ''],
    [tx('Profit factor'), vm.s.profitFactor !== null ? vm.s.profitFactor.toFixed(2) : '—', vbSay('Gross win / loss', 'Tổng lời / lỗ'), ''],
    [tx('Avg win RR'), vm.winR !== null ? `${vm.winR.toFixed(2)}R` : '—', vm.ratio ? `${vm.ratio.toFixed(2)}× payoff` : '—', ''],
    [tx('Max drawdown'), vm.s.maxDrawdown ? moneyWhole(-vm.s.maxDrawdown) : '—', vbSay('Peak to trough', 'Đỉnh xuống đáy'), 'is-down'],
    [tx('Best trade'), vm.bestTrade ? vibeFmtMoney(netPnl(vm.bestTrade)) : '—', vm.bestTrade ? `${vm.bestTrade.symbol} · ${vibeShortDate(vm.bestTrade.date)}` : '—', 'is-up'],
    [tx('Worst trade'), vm.worstTrade ? vibeFmtMoney(netPnl(vm.worstTrade)) : '—', vm.worstTrade ? `${vm.worstTrade.symbol} · ${vibeShortDate(vm.worstTrade.date)}` : '—', 'is-down'],
  ]) {
    const t = mGrid.createDiv({ cls: 'vb-ap-tile is-static' });
    t.createDiv({ cls: 'vb-ap-tile-k', text: k });
    vibeFitFigure(t.createDiv({ cls: `vb-ap-tile-stat tvj-lq-money ${tone}`, text: v }));
    t.createDiv({ cls: 'vb-ap-tile-sub', text: sub });
  }

  // 4b. Direction Split, R-Distribution & Plan Discipline (Phase 2 rich telemetry)
  const insights = store.createDiv({ cls: 'vb-ap-panel vb-an-rich' });
  insights.createDiv({ cls: 'vb-ap-panel-h', text: vbSay('Edge & discipline.', 'Lợi thế & kỷ luật.') });
  const twoCol = insights.createDiv({ cls: 'vb-ap-rich-grid' });
  // Long vs Short squircle deck
  const sideCard = twoCol.createDiv({ cls: 'vb-ap-tile is-static vb-ap-sidecard' });
  sideCard.createDiv({ cls: 'vb-ap-tile-k', text: vbSay('Long vs Short', 'Long vs Short') });
  for (const [lbl, st] of [['Long', vm.longStats], ['Short', vm.shortStats]]) {
    const r = sideCard.createDiv({ cls: 'vb-ap-siderow' });
    r.createSpan({ cls: 'vb-ap-sidelbl', text: `${lbl} · ${st.trades}` });
    r.createSpan({ cls: 'vb-ap-sidemeta', text: `${Math.round(st.wr)}% WR` });
    r.createSpan({ cls: `vb-ap-sidepnl tvj-lq-money ${vibeTone(st.pnl)}`, text: vibeFmtMoney(st.pnl) });
    const bar = sideCard.createDiv({ cls: 'vb-ap-meter' });
    bar.createDiv({ cls: `vb-ap-meter-fill ${vibeTone(st.pnl)}`, attr: { style: `width:${Math.round(st.wr)}%` } });
  }
  // R-Multiple Distribution histogram
  const rCard = twoCol.createDiv({ cls: 'vb-ap-tile is-static vb-ap-rcard' });
  rCard.createDiv({ cls: 'vb-ap-tile-k', text: vbSay('R-multiple distribution', 'Phân bổ R') });
  const maxBin = Math.max(1, ...vm.rBins.map((b) => b.count));
  const hist = rCard.createDiv({ cls: 'vb-ap-hist' });
  for (const b of vm.rBins) {
    const col = hist.createDiv({ cls: 'vb-ap-hcol' });
    const track = col.createDiv({ cls: 'vb-ap-htrack' });
    track.createDiv({ cls: `vb-ap-hfill ${b.tone}`, attr: { style: `height:${b.count ? Math.max(10, Math.round((b.count / maxBin) * 100)) : 2}%` } });
    col.createSpan({ cls: 'vb-ap-hcnt', text: String(b.count) });
    col.createSpan({ cls: 'vb-ap-hlbl', text: b.label });
  }
  // Weekday cadence & Plan kept strip
  const metaRow = insights.createDiv({ cls: 'vb-ap-metarow' });
  const wdBox = metaRow.createDiv({ cls: 'vb-ap-tile is-static' });
  wdBox.createDiv({ cls: 'vb-ap-tile-k', text: vbSay('Weekday cadence', 'Hiệu suất theo thứ') });
  const wdGrid = wdBox.createDiv({ cls: 'vb-ap-wdgrid' });
  for (const d of vm.weekdays) {
    const cell = wdGrid.createDiv({ cls: `vb-ap-wdcell ${d.trades ? vibeTone(d.pnl) : ''}` });
    cell.createSpan({ cls: 'vb-ap-wdday', text: d.name });
    cell.createSpan({ cls: 'vb-ap-wdval tvj-lq-money', text: d.trades ? vibeFmtMoney(d.pnl) : '—' });
    cell.createSpan({ cls: 'vb-ap-wdsub', text: d.trades ? `${d.trades}t · ${Math.round(d.wr)}%` : '0t' });
  }
  const discBox = metaRow.createDiv({ cls: 'vb-ap-tile is-static' });
  discBox.createDiv({ cls: 'vb-ap-tile-k', text: vbSay('Plan discipline', 'Kỷ luật kế hoạch') });
  vibeFitFigure(discBox.createDiv({ cls: `vb-ap-tile-stat ${vm.planKept.pct !== null && vm.planKept.pct >= 70 ? 'is-up' : ''}`, text: vm.planKept.pct !== null ? `${vm.planKept.pct}%` : '—' }));
  discBox.createDiv({ cls: 'vb-ap-tile-sub', text: vm.planKept.total ? `${vbSay('Kept', 'Đúng')}: ${vibeFmtMoney(vm.planKept.keptPnl)} · ${vbSay('Off', 'Sai')}: ${vibeFmtMoney(vm.planKept.offPnl)}` : vbSay('No plan tags yet', 'Chưa gắn thẻ kế hoạch') });

  // 5. White #ffffff Pale Comparison Card for setups
  const white = store.createDiv({ cls: 'vb-ap-white' });
  const wHead = white.createDiv({ cls: 'vb-ap-white-head' });
  wHead.createDiv({ cls: 'vb-ap-white-h', text: vbSay('Compare setups.', 'So sánh setup.') });
  wHead.createEl('button', { cls: 'vb-ap-cobalt', text: `${tx('Journal')} ›` }).addEventListener('click', () => view.plugin.openView(JOURNAL_VIEW_TYPE));
  const list = white.createDiv({ cls: 'vb-ap-wlist' });
  for (const r of vm.setups.slice(0, 6)) {
    const row = list.createDiv({ cls: 'vb-ap-wrow' });
    row.createSpan({ cls: 'vb-ap-wname', text: r.name });
    row.createSpan({ cls: 'vb-ap-wmeta', text: `${Math.round(r.wr)}%  ·  ${r.trades} ${tx('trades')}` });
    row.createSpan({ cls: `vb-ap-wpnl tvj-lq-money ${vibeTone(r.pnl)}`, text: vibeFmtMoney(r.pnl) });
  }

  // 6. Carbon Calendar Module
  const cal = store.createDiv({ cls: 'vb-ap-panel' });
  const ch = cal.createDiv({ cls: 'vb-ap-panel-head' });
  ch.createDiv({ cls: 'vb-ap-panel-h', text: `${tx('Calendar')} · ${vm.month}` });
  const cn = ch.createDiv({ cls: 'vb-ap-cluster' });
  cn.createEl('button', { cls: 'vb-ap-outline', text: '‹' }).addEventListener('click', () => { view.calMonth = shiftMonth(vm.month, -1); view.render(); });
  cn.createEl('button', { cls: 'vb-ap-outline', text: '›' }).addEventListener('click', () => { view.calMonth = shiftMonth(vm.month, 1); view.render(); });
  lqCalGrid(view, cal, vm.month, vm.trades, (n) => vibeFmtMoney(n), '$');
  return true;
}

function renderAppleProAccounts(view, root, vm) {
  const store = root.createDiv({ cls: 'vb-ap-store vb-ap-acc' });
  const navBar = store.createDiv({ cls: 'vb-ap-snav' });
  const navL = navBar.createDiv({ cls: 'vb-ap-snav-l' });
  navL.createSpan({ cls: 'vb-ap-snav-name', text: tx('Accounts') });
  const navR = navBar.createDiv({ cls: 'vb-ap-snav-r' });
  navR.createEl('button', { cls: 'vb-ap-outline', text: tx('Balances and status') }).addEventListener('click', vm.onBalances);
  navR.createEl('button', { cls: 'vb-ap-outline', text: `${tx('Challenge tracker')} ›` }).addEventListener('click', vm.onTracker);
  navR.createEl('button', { cls: 'vb-ap-buy', text: `+ ${tx('Account')}` }).addEventListener('click', vm.onAddAccount);

  const stage = store.createDiv({ cls: 'vb-ap-stage' });
  stage.createDiv({ cls: 'vb-ap-prodname', text: tx('Open balance') });
  vibeFitFigure(stage.createDiv({ cls: 'vb-ap-display tvj-lq-money', text: money(Math.round(vm.balance)) }));
  const cl = stage.createDiv({ cls: 'vb-ap-cluster' });
  cl.createSpan({ cls: 'vb-ap-capsule', text: `${vm.open.length} ${vbSay('open', 'đang mở')}  ·  ${vibeFmtMoney(vm.net)} ${tx('P&L')}  ·  ${money(Math.round(vm.paidTotal))} ${tx('paid out')}` });

  const seg = store.createDiv({ cls: 'vb-ap-segcap vb-ap-accseg' });
  for (const [k, label] of vm.choices) {
    const b = seg.createEl('button', { cls: `vb-ap-segbtn${vm.which === k ? ' is-on' : ''}`, text: label });
    b.addEventListener('click', () => vm.setWhich(k));
  }

  const panel = store.createDiv({ cls: 'vb-ap-panel' });
  const grid = panel.createDiv({ cls: 'vb-ap-tilegrid is-3' });
  for (const r of vm.rows) {
    const card = grid.createEl('button', { cls: `vb-ap-tile vb-ap-acccard is-${r.state}`, attr: { type: 'button' } });
    card.createDiv({ cls: 'vb-ap-tile-k', text: `${r.funded ? tx('Funded') : r.ch ? tx('Challenge') : tx('Account')} · ${tx(r.stateLabel)}` });
    card.createDiv({ cls: 'vb-ap-accname', text: r.a });
    vibeFitFigure(card.createDiv({ cls: 'vb-ap-tile-stat tvj-lq-money', text: r.bal ? money(Math.round(r.bal.balance)) : '—' }));
    card.createDiv({ cls: `vb-ap-tile-sub ${vibeTone(r.bal ? r.bal.net : 0)}`, text: r.bal ? `${vibeFmtMoney(r.bal.net)} ${tx('P&L')}` : '—' });
    if (r.ddPct !== null) {
      const m = card.createDiv({ cls: 'vb-acc-meter' });
      m.createDiv({ cls: `vb-acc-meter-fill${r.ddPct < 30 ? ' is-low' : ''}`, attr: { style: `width:${r.ddPct}%` } });
      card.createDiv({ cls: 'vb-ap-tile-sub', text: `${tx('Drawdown room')}: ${money(Math.round(r.ch.room))}` });
    }
    for (const hint of r.hints) card.createDiv({ cls: 'vb-ap-tile-sub', text: hint });
    card.addEventListener('click', () => vm.onOpenAccount(r.a));
  }
  if (!vm.rows.length) grid.createDiv({ cls: 'vb-ap-tile-sub', text: tx('No accounts here') });
  return true;
}
