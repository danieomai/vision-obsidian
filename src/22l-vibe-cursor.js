// ---------- VIBE 2: CURSOR — Warm Research Notebook (IDE Split-Pane Markdown Edition) ----------
// Matches approved R&D mockup: warm parchment (#f7f7f4), bone panels (#f2f1ed), alpha borders,
// ember accent (#c23d00), syntax-tinted semantic tags, macOS chrome dots on window frames.

function vibeMacChrome(parent, filename, rightFn) {
  const bar = parent.createDiv({ cls: 'vb-cur-chrome' });
  const dots = bar.createDiv({ cls: 'vb-cur-dots' });
  dots.createSpan({ cls: 'vb-cur-dot is-r' });
  dots.createSpan({ cls: 'vb-cur-dot is-y' });
  dots.createSpan({ cls: 'vb-cur-dot is-g' });
  bar.createSpan({ cls: 'vb-cur-fname', text: filename });
  const right = bar.createDiv({ cls: 'vb-cur-chrome-r' });
  if (rightFn) rightFn(right);
  return bar;
}

function renderCursorJournal(view, root, everyItem, allItems, groups) {
  const vm = vibeJournalVM(view, everyItem, allItems, groups);
  const win = root.createDiv({ cls: 'vb-cur-win' });
  vibeMacChrome(win, 'journal-notebook.md', (r) => {
    for (const [k, lbl] of [['trades', tx('Trades')], ['daily', tx('Daily')], ['weekly', tx('Weekly')]]) {
      const b = r.createEl('button', { cls: `vb-cur-tab${view.mode === k ? ' is-on' : ''}`, text: lbl });
      b.addEventListener('click', () => vm.setMode(k));
    }
    const add = r.createEl('button', { cls: 'vb-cur-btn is-solid', text: `+ ${tx('New trade')}` });
    add.addEventListener('click', vm.openNew);
  });

  // Clean inline filter bar
  const topBar = win.createDiv({ cls: 'vb-cur-bar' });
  vibeMountFilters(topBar, view, vm.scopeTrades, groups, () => view.render());
  const chips = topBar.createDiv({ cls: 'vb-cur-chips' });
  for (const [k, lbl] of [['all', vbSay('all', 'tất cả')], ['win', vbSay('wins', 'thắng')], ['loss', vbSay('losses', 'thua')], ['pending', vbSay('pending', 'chờ duyệt')]]) {
    const c = chips.createEl('button', { cls: `vb-cur-chip${vm.statusFilter === k ? ' is-on' : ''}`, text: lbl });
    c.addEventListener('click', () => { view._vibeFilter = k; view.render(); });
  }

  if (!vm.items.length) {
    win.createDiv({ cls: 'vb-cur-empty', text: `// ${tx('No trades match these filters.')}` });
    return true;
  }

  const body = win.createDiv({ cls: 'vb-cur-split' });
  const sidebar = body.createDiv({ cls: 'vb-cur-side' });
  const srch = sidebar.createEl('input', { cls: 'vb-cur-search', attr: { type: 'search', placeholder: vbSay('Search journal...', 'Tìm ghi chú...'), value: vm.q } });
  srch.addEventListener('input', () => { view._vibeQuery = srch.value; window.clearTimeout(view._curSrchT); view._curSrchT = window.setTimeout(() => view.render(), 160); });
  const list = sidebar.createDiv({ cls: 'vb-cur-list' });
  const reader = body.createDiv({ cls: 'vb-cur-reader' });

  const renderReader = (item) => {
    reader.empty();
    if (!item) return;
    const t = item.trade, p = netPnl(t), rr = rMultiple(t);
    const dir = String(t.direction || 'long');
    const sym = String(t.symbol || '—').toUpperCase();
    const head = reader.createDiv({ cls: 'vb-cur-doc-head' });
    head.createEl('div', { cls: 'vb-cur-comment', text: `// ${t.date || '—'} · ${t.account || vbSay('unassigned', 'chưa gán')}` });
    head.createEl('h2', { cls: 'vb-cur-h1', text: `# ${sym} ${dir.charAt(0).toUpperCase() + dir.slice(1)} (${vibeShortDate(t.date)})` });
    const meta = head.createDiv({ cls: 'vb-cur-meta' });
    meta.createSpan({ cls: `vb-cur-pnl tvj-lq-money ${vibeTone(p)}`, text: vibeFmtMoney(p) });
    if (rr !== null && Number.isFinite(rr)) meta.createSpan({ cls: 'vb-cur-meta-sep', text: `· ${vibeFmtR(rr)}` });
    if (t.time) meta.createSpan({ cls: 'vb-cur-meta-sep', text: `· ${t.time}` });

    // Syntax-tinted semantic tag chips
    const tags = head.createDiv({ cls: 'vb-cur-tags' });
    const ses = sessionOf(t);
    if (ses) tags.createSpan({ cls: 'vb-cur-tag is-green', text: `#${ses.toLowerCase().replace(/\s+/g, '-')}` });
    const setups = Array.isArray(t.setups) ? t.setups : (t.setup ? [t.setup] : []);
    for (const st of setups) tags.createSpan({ cls: 'vb-cur-tag is-amber', text: `#${String(st).toLowerCase().replace(/\s+/g, '-')}` });
    const mistakes = Array.isArray(t.mistakes) ? t.mistakes : [];
    for (const m of mistakes) tags.createSpan({ cls: 'vb-cur-tag is-ember', text: `#${String(m).toLowerCase().replace(/\s+/g, '-')}` });
    if (t.reviewed) tags.createSpan({ cls: 'vb-cur-tag is-green', text: '#reviewed' });
    else tags.createSpan({ cls: 'vb-cur-tag is-ember', text: '#needs-review' });

    // Markdown excerpt pulled live from the trade note
    const sec = reader.createDiv({ cls: 'vb-cur-sec' });
    sec.createDiv({ cls: 'vb-cur-h2', text: `## ${vbSay('Setup & Execution', 'Setup & Khớp lệnh')}` });
    const prose = sec.createDiv({ cls: 'vb-cur-prose', text: vbSay('Loading note...', 'Đang tải ghi chú...') });
    vibeReadNoteExcerpt(view.app, item.file, 320).then((txt) => {
      if (prose.isConnected) prose.textContent = txt || vbSay('No written thesis yet. Click Review to add your reasoning.', 'Chưa có nhận định. Bấm Review để thêm ghi chú.');
    });

    // Clean monospace execution diff card
    const code = reader.createDiv({ cls: 'vb-cur-code' });
    const lines = [
      ['entry', t.entry !== undefined && t.entry !== null ? String(t.entry) : '—'],
      ['exit ', t.exit !== undefined && t.exit !== null ? String(t.exit) : '—'],
      ['stop ', t.stop !== undefined && t.stop !== null ? String(t.stop) : '—'],
      ['qty  ', t.qty !== undefined && t.qty !== null ? String(t.qty) : '—'],
      ['fees ', t.fees ? moneyCents(Number(t.fees)) : '—'],
    ];
    for (const [k, v] of lines) {
      const ln = code.createDiv({ cls: 'vb-cur-codeln' });
      ln.createSpan({ cls: 'vb-cur-ck', text: `${k}:` });
      ln.createSpan({ cls: 'vb-cur-cv', text: v });
    }

    const acts = reader.createDiv({ cls: 'vb-cur-acts' });
    const bRev = acts.createEl('button', { cls: 'vb-cur-btn is-solid', text: t.reviewed ? vbSay('Edit review', 'Sửa review') : tx('Review') });
    bRev.addEventListener('click', () => vm.openTradeReview(item));
    const bOpen = acts.createEl('button', { cls: 'vb-cur-btn', text: vbSay('Open file', 'Mở tệp') });
    bOpen.addEventListener('click', () => vm.openTradeFile(item));
    const bShareTr = acts.createEl('button', { cls: 'vb-cur-btn', text: tx('Share trade') });
    bShareTr.addEventListener('click', () => vm.openShareTrade(item));
    const bShare = acts.createEl('button', { cls: 'vb-cur-btn', text: tx('Share day') });
    bShare.addEventListener('click', () => vm.openShareDay(t.date));
  };

  vm.items.slice(0, 70).forEach((item) => {
    const t = item.trade, p = netPnl(t);
    const isSel = vm.selected && item.file && vm.selected.file && item.file.path === vm.selected.file.path;
    const row = list.createEl('button', { cls: `vb-cur-file${isSel ? ' is-sel' : ''}`, attr: { type: 'button' } });
    const left = row.createSpan({ cls: 'vb-cur-file-l' });
    left.createSpan({ cls: 'vb-cur-file-d', text: vibeShortDate(t.date) });
    left.createSpan({ cls: 'vb-cur-file-s', text: String(t.symbol || '—').toUpperCase() });
    row.createSpan({ cls: `vb-cur-file-p tvj-lq-money ${vibeTone(p)}`, text: vibeFmtMoney(p) });
    row.addEventListener('click', () => {
      if (item.file) view._vibeSel = item.file.path;
      list.querySelectorAll('.is-sel').forEach((el) => el.classList.remove('is-sel'));
      row.classList.add('is-sel');
      renderReader(item);
    });
  });

  renderReader(vm.selected);
  return true;
}

function renderCursorAnalytics(view, root, allItems, groups) {
  const vm = vibeAnalyticsVM(view, allItems, groups);
  const win = root.createDiv({ cls: 'vb-cur-win' });
  vibeMacChrome(win, 'analytics.md', (r) => {
    const sim = r.createEl('button', { cls: 'vb-cur-btn', text: `${tx('Simulation')} →` });
    sim.addEventListener('click', () => { view.tab = 'simulation'; view.render(); });
  });

  const topBar = win.createDiv({ cls: 'vb-cur-bar' });
  vibeMountFilters(topBar, view, vm.allTrades, groups, () => view.render());
  topBar.createSpan({ cls: 'vb-cur-comment', text: `// ${vm.trades.length} ${tx('trades')}` });

  // Clean inline KPI bar (inside bone card, warm spacing)
  const kpi = win.createDiv({ cls: 'vb-cur-kpi' });
  for (const [k, v] of [
    [tx('Total P&L'), vibeFmtMoney(vm.s.net)],
    [tx('Win rate'), `${Math.round(vm.s.winRate)}%`],
    [tx('Profit factor'), vm.s.profitFactor !== null ? vm.s.profitFactor.toFixed(2) : '—'],
    [tx('Max drawdown'), vm.s.maxDrawdown ? moneyWhole(-vm.s.maxDrawdown) : '—'],
  ]) {
    const c = kpi.createDiv({ cls: 'vb-cur-kcell' });
    c.createDiv({ cls: 'vb-cur-ck', text: k.toUpperCase() });
    vibeFitFigure(c.createDiv({ cls: 'vb-cur-kv tvj-lq-money', text: v }));
  }

  // Editorial Instrument Serif thesis summary
  const summaryLine = win.createDiv({ cls: 'vb-cur-editorial-lead' });
  summaryLine.createSpan({ text: `${vbSay('Expectancy', 'Kỳ vọng')} ${vibeFmtMoney(vm.expectancy)} ${vbSay('per trade across', 'mỗi lệnh qua')} ${vm.trades.length} ${tx('trades')}` });
  if (vm.topSetup) summaryLine.createSpan({ cls: 'vb-cur-ed-accent', text: ` — ${vbSay('led by', 'dẫn đầu bởi')} ${vm.topSetup.name}.` });

  // Notebook Cell [1]: Equity Curve
  const cells = win.createDiv({ cls: 'vb-cur-cells' });
  const c1 = cells.createDiv({ cls: 'vb-cur-cell' });
  c1.createDiv({ cls: 'vb-cur-comment', text: `[1] // ${tx('Cumulative P&L')}` });
  vibeSvgCurve(c1, vm.pts, { h: 230, stroke: 'var(--cur-accent, #c23d00)', sw: 2.4, fill: 'color-mix(in srgb, var(--cur-accent, #c23d00) 11%, transparent)', dot: true, ends: true, grid: true, gridColor: 'var(--cur-line-soft, rgba(38,37,30,0.06))' });

  // Notebook Cell [2]: Drawdown + Setups side by side
  const pair = cells.createDiv({ cls: 'vb-cur-cell-pair' });
  const c2 = pair.createDiv({ cls: 'vb-cur-cell' });
  c2.createDiv({ cls: 'vb-cur-comment', text: `[2] // ${tx('Max drawdown')}` });
  vibeSvgCurve(c2, vm.ddPts, { h: 170, stroke: 'var(--cur-muted, #5e5d58)', sw: 2, fill: 'color-mix(in srgb, var(--cur-muted, #5e5d58) 14%, transparent)', ends: true });

  const c3 = pair.createDiv({ cls: 'vb-cur-cell' });
  const topSetup = vm.setups[0];
  c3.createDiv({ cls: 'vb-cur-comment', text: `[3] // ${vbSay('Top setups', 'Setup nổi bật')}${topSetup ? ` — ${topSetup.name}` : ''}` });
  const sl = c3.createDiv({ cls: 'vb-cur-setup-list' });
  for (const r of vm.setups.slice(0, 5)) {
    const row = sl.createDiv({ cls: 'vb-cur-setup-row' });
    row.createSpan({ cls: 'vb-cur-tag is-amber', text: `#${String(r.name).toLowerCase().replace(/\s+/g, '-')}` });
    row.createSpan({ cls: 'vb-cur-meta-sep', text: `${r.trades} · ${Math.round(r.wr)}%` });
    row.createSpan({ cls: `vb-cur-file-p tvj-lq-money ${vibeTone(r.pnl)}`, text: vibeFmtMoney(r.pnl) });
  }

  // Notebook Cell [4]: Direction Split, R-Distribution & Discipline
  const extraPair = cells.createDiv({ cls: 'vb-cur-cell-pair' });
  const cDir = extraPair.createDiv({ cls: 'vb-cur-cell' });
  cDir.createDiv({ cls: 'vb-cur-comment', text: `[4] // ${vbSay('direction & R-bins', 'hướng lệnh & phân bổ R')}` });
  for (const [lbl, st] of [['long', vm.longStats], ['short', vm.shortStats]]) {
    const row = cDir.createDiv({ cls: 'vb-cur-setup-row' });
    row.createSpan({ cls: `vb-cur-tag ${lbl === 'long' ? 'is-mint' : 'is-amber'}`, text: lbl });
    row.createSpan({ cls: 'vb-cur-meta-sep', text: `${st.trades} · ${Math.round(st.wr)}%` });
    row.createSpan({ cls: `vb-cur-file-p tvj-lq-money ${vibeTone(st.pnl)}`, text: vibeFmtMoney(st.pnl) });
  }
  const maxBin = Math.max(1, ...vm.rBins.map((b) => b.count));
  const rWrap = cDir.createDiv({ cls: 'vb-cur-rbars' });
  for (const b of vm.rBins) {
    const col = rWrap.createDiv({ cls: 'vb-cur-rcol' });
    const bar = col.createDiv({ cls: 'vb-cur-rtrack' });
    bar.createDiv({ cls: `vb-cur-rfill ${b.tone}`, attr: { style: `height:${b.count ? Math.max(10, Math.round((b.count / maxBin) * 100)) : 2}%` } });
    col.createSpan({ cls: 'vb-cur-rlbl', text: `${b.label} (${b.count})` });
  }

  const cWd = extraPair.createDiv({ cls: 'vb-cur-cell' });
  cWd.createDiv({ cls: 'vb-cur-comment', text: `[5] // ${vbSay('rules & weekday edge', 'kỷ luật & theo thứ')}` });
  const planLine = cWd.createDiv({ cls: 'vb-cur-planline' });
  planLine.createSpan({ cls: 'vb-cur-tag is-mint', text: vm.planKept.pct !== null ? `${vbSay('plan', 'kế hoạch')}:${vm.planKept.pct}%` : `${vbSay('plan', 'kế hoạch')}:—` });
  planLine.createSpan({ cls: 'vb-cur-meta-sep', text: vm.planKept.total ? `${vbSay('Kept', 'Đúng')} ${vibeFmtMoney(vm.planKept.keptPnl)} · ${vbSay('Off', 'Sai')} ${vibeFmtMoney(vm.planKept.offPnl)}` : vbSay('No plan tags', 'Chưa gắn thẻ') });
  const wdList = cWd.createDiv({ cls: 'vb-cur-wdlist' });
  for (const d of vm.weekdays) {
    const row = wdList.createDiv({ cls: 'vb-cur-wdcell' });
    row.createSpan({ cls: 'vb-cur-wdday', text: d.name });
    row.createSpan({ cls: `vb-cur-wdpnl tvj-lq-money ${d.trades ? vibeTone(d.pnl) : ''}`, text: d.trades ? vibeFmtMoney(d.pnl) : '—' });
  }

  // Notebook Cell [6]: Calendar
  const c4 = cells.createDiv({ cls: 'vb-cur-cell' });
  const ch = c4.createDiv({ cls: 'vb-cur-cal-h' });
  ch.createDiv({ cls: 'vb-cur-comment', text: `[4] // ${tx('Calendar')} (${vm.month})` });
  const cn = ch.createDiv({ cls: 'vb-cur-chips' });
  cn.createEl('button', { cls: 'vb-cur-btn', text: '←' }).addEventListener('click', () => { view.calMonth = shiftMonth(vm.month, -1); view.render(); });
  cn.createEl('button', { cls: 'vb-cur-btn', text: '→' }).addEventListener('click', () => { view.calMonth = shiftMonth(vm.month, 1); view.render(); });
  lqCalGrid(view, c4, vm.month, vm.trades, (n) => vibeFmtMoney(n), '$');
  return true;
}

function renderCursorAccounts(view, root, vm) {
  const win = root.createDiv({ cls: 'vb-cur-win vb-cur-acc' });
  vibeMacChrome(win, 'accounts.md', (r) => {
    r.createEl('button', { cls: 'vb-cur-btn', text: tx('Balances and status') }).addEventListener('click', vm.onBalances);
    r.createEl('button', { cls: 'vb-cur-btn', text: `${tx('Challenge tracker')} →` }).addEventListener('click', vm.onTracker);
    r.createEl('button', { cls: 'vb-cur-btn is-primary', text: `+ ${tx('Account')}` }).addEventListener('click', vm.onAddAccount);
  });

  const kpi = win.createDiv({ cls: 'vb-cur-kpi' });
  for (const [k, v] of [
    [tx('Open balance'), money(Math.round(vm.balance))],
    [tx('P&L'), vibeFmtMoney(vm.net)],
    [tx('Funded'), String(vm.fundedCount)],
    [vbSay('Paid out', 'Đã rút'), money(Math.round(vm.paidTotal))],
  ]) {
    const c = kpi.createDiv({ cls: 'vb-cur-kcell' });
    c.createDiv({ cls: 'vb-cur-ck', text: k.toUpperCase() });
    vibeFitFigure(c.createDiv({ cls: 'vb-cur-kv tvj-lq-money', text: v }));
  }

  const bar = win.createDiv({ cls: 'vb-cur-bar' });
  for (const [k, label] of vm.choices) {
    const b = bar.createEl('button', { cls: `vb-cur-btn${vm.which === k ? ' is-primary' : ''}`, text: label });
    b.addEventListener('click', () => vm.setWhich(k));
  }

  const list = win.createDiv({ cls: 'vb-cur-acclist' });
  for (const r of vm.rows) {
    const row = list.createEl('button', { cls: `vb-cur-accrow is-${r.state}`, attr: { type: 'button' } });
    row.createSpan({ cls: 'vb-cur-accname', text: r.a });
    row.createSpan({ cls: `vb-cur-tag ${r.state === 'breached' ? 'is-amber' : r.state === 'active' ? '' : 'is-mint'}`, text: String(r.stateLabel).toUpperCase() });
    row.createSpan({ cls: 'vb-cur-meta-sep', text: r.ch && Number.isFinite(r.ch.room) ? `${tx('DD')} ${money(Math.round(r.ch.room))}` : '—' });
    row.createSpan({ cls: 'vb-cur-meta-sep tvj-lq-money', text: r.bal ? money(Math.round(r.bal.balance)) : '—' });
    row.createSpan({ cls: `vb-cur-file-p tvj-lq-money ${vibeTone(r.bal ? r.bal.net : 0)}`, text: r.bal ? vibeFmtMoney(r.bal.net) : '—' });
    row.addEventListener('click', () => vm.onOpenAccount(r.a));
    for (const hint of r.hints) list.createDiv({ cls: 'vb-cur-comment', text: `// ${r.a}: ${hint}` });
  }
  if (!vm.rows.length) list.createDiv({ cls: 'vb-cur-comment', text: `// ${tx('No accounts here')}` });
  return true;
}
