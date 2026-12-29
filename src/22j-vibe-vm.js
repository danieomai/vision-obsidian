// ---------- Shared Headless View-Models & Drawing Helpers for the curated themes ----------
// Canonical Vision (liquidMidnight) never enters these paths. Each vibe renderer reads clean view-model
// objects here so ZERO trading/filter/math logic is duplicated across themes.

const VIBE_IDS = ['liquidCursor', 'liquidMonopo', 'liquidApplePro'];

function currentVibeId() {
  if (typeof document !== 'undefined' && document.body && document.body.dataset) {
    const id = document.body.dataset.tvjTheme || '';
    if (VIBE_IDS.includes(id)) return id;
  }
  return '';
}

function vbSay(en, vi) {
  return typeof LANG !== 'undefined' && LANG === 'vi' ? vi : en;
}

function vibeTone(n) {
  return n ? { win: 'is-up', loss: 'is-down', even: 'is-even' }[vcOutcome(n)] : '';
}

/** monopo's line under a figure, "3W / 4L  ·  $239.30 in 7 days": on a narrow phone it breaks only at its dots, never inside a short part. */
const monoRow = (line) => String(line).split('  ·  ').map((part) => (part.length <= 24 ? part.replace(/ /g, '\u00a0') : part)).join('  ·  ');

/** Writes how many characters a big figure has (--len), so its size can be capped to the room it has and never clip or overlap. */
function vibeFitFigure(el) {
  if (el && el.style) el.style.setProperty('--len', String(Math.max(3, String(el.textContent || '').length)));
  return el;
}

function vibeFmtMoney(n) {
  return signedMoney(Number(n) || 0);
}

function vibeFmtR(r) {
  if (r === null || r === undefined || !Number.isFinite(Number(r))) return '—';
  const v = Number(r);
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}R`;
}

function vibeShortDate(iso) {
  if (!iso || typeof iso !== 'string') return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[2]}-${m[3]}`;
}

/** Shared headless Journal View-Model */
function vibeJournalVM(view, everyItem, allItems, groups) {
  const scopeTrades = allItems.map((x) => x.trade);
  const picked = new Set(filterScope(filterPeriod(scopeTrades, view.period), view.accountScope, groups));
  const q = String(view._vibeQuery || '').trim().toLowerCase();
  const statusFilter = view._vibeFilter || 'all'; // 'all' | 'win' | 'loss' | 'reviewed' | 'pending'
  let items = allItems.filter((x) => picked.has(x.trade));
  if (statusFilter === 'win' || statusFilter === 'loss') items = items.filter((x) => vcOutcome(netPnl(x.trade)) === statusFilter);
  else if (statusFilter === 'reviewed') items = items.filter((x) => !!x.trade.reviewed);
  else if (statusFilter === 'pending') items = items.filter((x) => !x.trade.reviewed);
  if (q) {
    items = items.filter((x) => {
      const t = x.trade;
      const hay = [t.symbol, t.account, t.direction, t.date, (t.setups || []).join(' '), (t.mistakes || []).join(' '), (t.tags || []).join(' '), t.session, t.notes].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }
  items.sort((a, b) => String(b.trade.date || '').localeCompare(String(a.trade.date || '')) || byTime(b.trade, a.trade));
  const trades = items.map((x) => x.trade);
  const s = computeStats(trades);
  const winR = avgWinR(trades);
  const waiting = everyItem.filter((x) => !x.trade.reviewed).length;
  const counted = everyItem.filter((x) => isCounted(x.trade)).length;
  const selectedPath = view._vibeSel && items.some((x) => x.file && x.file.path === view._vibeSel)
    ? view._vibeSel
    : (items[0] && items[0].file ? items[0].file.path : null);
  const selected = items.find((x) => x.file && x.file.path === selectedPath) || items[0] || null;
  return {
    items, trades, scopeTrades, s, winR, waiting, counted, selected, selectedPath, q, statusFilter,
    openNew: () => new NewTradeModal(view.app, view.plugin).open(),
    openReviewQueue: () => new PendingTradeSuggest(view.app, view.plugin).open(),
    openTradeDetail: (item, trigger) => {
      if (!item || !item.file) return;
      if (typeof view.toggleDetail === 'function') {
        view.detailTrigger = trigger || null;
        view.toggleDetail(item);
      } else {
        view.plugin.openInSide(item.file);
      }
    },
    openTradeReview: (item) => new ReviewModal(view.app, view.plugin, item).open(),
    openTradeFile: (item) => item && item.file && view.plugin.openInSide(item.file),
    openShareDay: (day) => new PeriodCardModal(view.app, view.plugin, view.accountScope, day || isoDay(new Date()), 'day').open(),
    openShareTrade: (item) => item && new TradeCardModal(view.app, view.plugin, item).open(),
    openDayReview: (day) => new DayReviewModal(view.app, view.plugin, day || isoDay(new Date()), view.accountScope).open(),
    setMode: (mode) => smoothly(() => { view.mode = mode; view.render(); }, 'tab'),
  };
}

/** Shared headless Analytics View-Model */
function vibeAnalyticsVM(view, allItems, groups) {
  const allTrades = allItems.map((x) => x.trade);
  const picked = new Set(filterScope(filterPeriod(allTrades, view.period), view.accountScope, groups));
  const trades = allTrades.filter((t) => picked.has(t));
  const s = computeStats(trades);
  const proc = processStats(trades);
  const pts = cumulativeByDay(trades);
  const winR = avgWinR(trades);
  const ratio = s.avgLoss ? s.avgWin / -s.avgLoss : null;
  const bySetup = new Map();
  const bySession = new Map();
  const bySymbol = new Map();
  const WD_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const byWd = new Map(WD_NAMES.map((w) => [w, { name: w, trades: 0, wins: 0, losses: 0, pnl: 0, rs: [] }]));
  const longStats = { trades: 0, wins: 0, losses: 0, pnl: 0 };
  const shortStats = { trades: 0, wins: 0, losses: 0, pnl: 0 };
  const allRs = [];
  const rBins = [
    { key: 'lt1', label: '<-1R', count: 0, tone: 'is-down' },
    { key: 'n1_0', label: '-1–0R', count: 0, tone: 'is-down' },
    { key: 'p0_1', label: '0–1R', count: 0, tone: 'is-up' },
    { key: 'p1_2', label: '1–2R', count: 0, tone: 'is-up' },
    { key: 'gt2', label: '2R+', count: 0, tone: 'is-up' },
  ];
  let kept = 0, off = 0, keptPnl = 0, offPnl = 0;
  for (const t of trades) {
    const p = netPnl(t);
    const outcome = vcOutcome(p);
    const r = rMultiple(t);
    const hasR = r !== null && Number.isFinite(r);
    if (hasR) {
      allRs.push(r);
      if (r < -1) rBins[0].count++;
      else if (r < 0) rBins[1].count++;
      else if (r < 1) rBins[2].count++;
      else if (r < 2) rBins[3].count++;
      else rBins[4].count++;
    }
    const dir = String(t.direction || 'long').toLowerCase() === 'short' ? shortStats : longStats;
    dir.trades++; if (outcome === 'win') dir.wins++; else if (outcome === 'loss') dir.losses++; dir.pnl = toCent(dir.pnl + p);
    if (t.followedPlan === true) { kept++; keptPnl = toCent(keptPnl + p); }
    else if (t.followedPlan === false) { off++; offPnl = toCent(offPnl + p); }
    const bump = (map, key) => {
      const k = key || 'Other';
      const cur = map.get(k) || { name: k, trades: 0, wins: 0, losses: 0, pnl: 0, rs: [] };
      cur.trades++; if (outcome === 'win') cur.wins++; else if (outcome === 'loss') cur.losses++; cur.pnl = toCent(cur.pnl + p);
      if (hasR) cur.rs.push(r);
      map.set(k, cur);
    };
    const setups = Array.isArray(t.setups) && t.setups.length ? t.setups : [t.setup || 'Untagged'];
    for (const st of setups) bump(bySetup, st);
    bump(bySession, sessionOf(t) || 'Other');
    bump(bySymbol, t.symbol || '—');
    if (t.date) {
      const d = new Date(`${t.date}T12:00:00`).getDay();
      const wn = d >= 1 && d <= 5 ? WD_NAMES[d - 1] : null;
      if (wn) bump(byWd, wn);
    }
  }
  const rank = (map) => [...map.values()].map((r) => ({ ...r, wr: winRateOf(r.wins, r.losses), avgR: r.rs.length ? r.rs.reduce((a, b) => a + b, 0) / r.rs.length : null })).sort((a, b) => b.pnl - a.pnl);
  const weekdays = WD_NAMES.map((w) => {
    const r = byWd.get(w);
    return { ...r, wr: winRateOf(r.wins, r.losses) };
  });
  const finishSide = (st) => ({ ...st, wr: winRateOf(st.wins, st.losses) });
  const planTotal = kept + off;
  // Drawdown curve from pts
  let peak = 0;
  const ddPts = pts.map((pt) => { peak = Math.max(peak, pt.total); return { day: pt.day, total: pt.total - peak }; });
  const days = weekPnl(trades, isoDay(new Date()));
  const month = view.calMonth || isoDay(new Date()).slice(0, 7);
  const setups = rank(bySetup), sessions = rank(bySession), symbols = rank(bySymbol);
  return {
    allTrades, trades, s, proc, pts, ddPts, winR, ratio, days, month,
    setups, sessions, symbols, weekdays, rBins,
    expectancy: trades.length ? s.net / trades.length : 0,
    avgR: allRs.length ? allRs.reduce((a, b) => a + b, 0) / allRs.length : null,
    longStats: finishSide(longStats),
    shortStats: finishSide(shortStats),
    planKept: { kept, off, total: planTotal, pct: planTotal ? Math.round((kept / planTotal) * 100) : null, keptPnl, offPnl },
    topSetup: setups[0] || null,
    topSession: sessions[0] || null,
    topSymbol: symbols[0] || null,
    worstTrade: trades.slice().sort((a, b) => netPnl(a) - netPnl(b))[0] || null,
    bestTrade: trades.slice().sort((a, b) => netPnl(b) - netPnl(a))[0] || null,
  };
}

/** Pure SVG equity curve — supports smooth line, stepped industrial line, and optional area fill + technical grid. */
function vibeSvgCurve(parent, pts, opts = {}) {
  const W = opts.w || 640, H = opts.h || 200, P = opts.pad !== undefined ? opts.pad : 10;
  const vals = pts.length ? [0, ...pts.map((p) => p.total)] : [0, 0];
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const x = (i) => P + (i / Math.max(1, vals.length - 1)) * (W - 2 * P);
  const y = (v) => P + (1 - (v - lo) / span) * (H - 2 * P);
  let d = '';
  if (opts.step) {
    vals.forEach((v, i) => {
      if (i === 0) d += `M${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      else d += ` H${x(i).toFixed(1)} V${y(v).toFixed(1)}`;
    });
  } else {
    d = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  }
  const host = parent.createDiv({ cls: `vb-curve-wrap ${opts.cls || ''}` });
  const svg = svgEl(host, 'svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': opts.label || tx('Cumulative P&L') });
  if (opts.grid) {
    for (let i = 1; i < 4; i++) {
      const gy = (H / 4) * i;
      svgEl(svg, 'line', { x1: 0, x2: W, y1: gy, y2: gy, stroke: opts.gridColor || 'rgba(0,0,0,0.07)', 'stroke-width': 1 });
    }
    for (let i = 1; i < 6; i++) {
      const gx = (W / 6) * i;
      svgEl(svg, 'line', { x1: gx, x2: gx, y1: 0, y2: H, stroke: opts.gridColor || 'rgba(0,0,0,0.05)', 'stroke-width': 1 });
    }
  }
  svgEl(svg, 'line', { x1: 0, x2: W, y1: y(0), y2: y(0), stroke: opts.zeroColor || 'currentColor', 'stroke-opacity': 0.18, 'stroke-dasharray': '3 4', 'stroke-width': 1 });
  if (opts.fill) {
    const areaD = `${d} L${x(vals.length - 1).toFixed(1)},${(H - P).toFixed(1)} L${x(0).toFixed(1)},${(H - P).toFixed(1)} Z`;
    svgEl(svg, 'path', { d: areaD, fill: opts.fill });
  }
  svgEl(svg, 'path', { d, fill: 'none', stroke: opts.stroke || 'currentColor', 'stroke-width': opts.sw || 2, 'stroke-linejoin': opts.step ? 'miter' : 'round', 'stroke-linecap': opts.step ? 'square' : 'round', 'vector-effect': 'non-scaling-stroke' });
  if (opts.dot && vals.length > 1) {
    svgEl(svg, 'circle', { cx: x(vals.length - 1).toFixed(1), cy: y(vals[vals.length - 1]).toFixed(1), r: 4, fill: opts.stroke || 'currentColor' });
  }
  if (opts.ends && pts.length) {
    const ends = parent.createDiv({ cls: 'vb-curve-ends' });
    ends.createSpan({ text: pts[0].day });
    ends.createSpan({ text: pts[pts.length - 1].day });
  }
  return host;
}

/** Shared Scope + Period controls wrapper for bespoke vibe pages */
function vibeMountFilters(parent, view, scopeTrades, groups, onChange) {
  const wrap = parent.createDiv({ cls: 'vb-filters' });
  view.plugin.scopeSelect(wrap, scopeTrades, groups, view.accountScope, (v) => { view.accountScope = v; onChange(); }, { onAdd: (name) => { view.accountScope = `account:${name}`; onChange(); } });
  view.plugin.periodSelect(wrap, scopeTrades, view.period, (v) => { view.period = v; onChange(); });
  return wrap;
}

/** Top-level dispatcher called from JournalView.renderLiquid() */
function renderVibeJournal(view, root, everyItem, allItems, groups, uncounted) {
  const vibe = currentVibeId();
  if (!vibe) return false;
  if (vibe === 'liquidCursor' && typeof renderCursorJournal === 'function') return renderCursorJournal(view, root, everyItem, allItems, groups, uncounted);
  if (vibe === 'liquidApplePro' && typeof renderAppleProJournal === 'function') return renderAppleProJournal(view, root, everyItem, allItems, groups, uncounted);
  if (vibe === 'liquidMonopo' && typeof renderMonopoJournal === 'function') return renderMonopoJournal(view, root, everyItem, allItems, groups, uncounted);
  return false;
}

/** Top-level dispatcher called from DashboardView.renderLiquidAnalytics() */
function renderVibeAnalytics(view, root, allItems, groups) {
  const vibe = currentVibeId();
  if (!vibe) return false;
  if (vibe === 'liquidCursor' && typeof renderCursorAnalytics === 'function') return renderCursorAnalytics(view, root, allItems, groups);
  if (vibe === 'liquidApplePro' && typeof renderAppleProAnalytics === 'function') return renderAppleProAnalytics(view, root, allItems, groups);
  if (vibe === 'liquidMonopo' && typeof renderMonopoAnalytics === 'function') return renderMonopoAnalytics(view, root, allItems, groups);
  return false;
}

/** Shared Accounts view-model across curated themes (exact same math as AccountsView.prototype.renderLiquid). */
function vibeAccountsVM(view) {
  const settings = view.plugin.settings;
  const info = settings.accountInfo || {};
  const trades = view.plugin.getTrades().map((x) => x.trade);
  const accounts = [...new Set([...view.plugin.allAccounts(trades), ...(settings.accounts || [])])].filter((a) => a && a !== NO_ACCOUNT);
  const allRows = accounts.map((a) => {
    const st = accountStatus(a, trades, info);
    const ch = challengeStatus(a, trades, info);
    const funded = isFundedAccount(a, info);
    const state = st.blown ? 'breached' : st.passed ? 'passed' : funded && ch && ch.payout && ch.payout.eligible ? 'payout' : !funded && ch && ch.ready ? 'ready' : 'active';
    const bal = accountFigures(a, trades, info, settings.payouts, ch);
    const ddPct = ch && ch.maxLoss && Number.isFinite(ch.room) ? Math.max(0, Math.min(100, Math.round((ch.room / ch.maxLoss) * 100))) : null;
    const stateLabel = { payout: 'Payout ready', ready: 'Ready to advance', active: 'Active', passed: 'Passed', breached: 'Breached' }[state];
    return { a, st, ch, state, stateLabel, funded, bal, ddPct, group: groupOf(settings.groups, a), hints: ruleHints(info[a], ch, state, st) };
  });
  const open = allRows.filter((r) => r.state !== 'passed' && r.state !== 'breached');
  const paid = (settings.payouts || []).filter((p) => accounts.includes(p.account));
  const paidTotal = paid.reduce((a, p) => a + payoutReceived(p), 0);
  const balance = open.reduce((a, r) => a + (r.bal ? r.bal.balance : 0), 0);
  const net = open.reduce((a, r) => a + (r.bal ? r.bal.net : 0), 0);
  const groupList = parseGroups(settings.groups).filter((g) => g.accounts.some((a) => accounts.includes(a)));
  const closed = allRows.length - open.length;
  const choices = [['', tx('Open')], ...groupList.map((g) => [`group:${g.name}`, g.name]), ...(closed ? [['closed', `${tx('Closed')} · ${closed}`]] : [])];
  if (!choices.some(([k]) => k === (view.lqWhich || ''))) view.lqWhich = '';
  const which = view.lqWhich || '';
  const order = { payout: 0, ready: 0, active: 1, passed: 2, breached: 3 };
  const rows = (which === 'closed' ? allRows.filter((r) => !open.includes(r)) : which ? open.filter((r) => r.group === which.slice(6)) : open)
    .slice()
    .sort((p, q) => order[p.state] - order[q.state] || p.a.localeCompare(q.a));
  return {
    settings, info, trades, accounts, allRows, open, rows, choices, which,
    balance, net, paidTotal, paidCount: paid.length,
    fundedCount: open.filter((r) => r.funded).length,
    payoutReady: allRows.filter((r) => r.state === 'payout').length,
    setWhich: (k) => { view.lqWhich = k; view.render(); },
    onOpenAccount: (name) => new AccountOverviewModal(view.app, view.plugin, name).open(),
    onAddAccount: () => new AddAccountModal(view.app, view.plugin, () => rerender(view)).open(),
    onBalances: () => new BalancesModal(view.app, view.plugin).open(),
    onTracker: () => { view.tab = 'tracker'; view.render(); },
  };
}

/** Top-level dispatcher called from AccountsView.prototype.renderLiquid() */
function renderVibeAccounts(view, root) {
  const vibe = currentVibeId();
  if (!vibe) return false;
  const vm = vibeAccountsVM(view);
  if (!vm.accounts.length) return false;
  if (vibe === 'liquidMonopo' && typeof renderMonopoAccounts === 'function') return renderMonopoAccounts(view, root, vm);
  if (vibe === 'liquidApplePro' && typeof renderAppleProAccounts === 'function') return renderAppleProAccounts(view, root, vm);
  if (vibe === 'liquidCursor' && typeof renderCursorAccounts === 'function') return renderCursorAccounts(view, root, vm);
  return false;
}

/** Safely read a trade's session label without throwing if helper isn't present */
function sessionOf(t) {
  if (!t) return '';
  if (typeof tradeSession === 'function' && t.date && t.time) {
    try { const s = tradeSession(t.date, t.time); if (s) return s; } catch { /* fall through */ }
  }
  return t.session ? String(t.session) : '';
}

/** Read the first few prose lines from a trade item for Novel / Notebook previews */
async function vibeReadNoteExcerpt(app, file, maxLen = 280) {
  try {
    if (!app || !file) return '';
    const txt = await app.vault.cachedRead(file);
    const body = String(txt || '').replace(/^---[\s\S]*?---\s*/, '').replace(/^#+\s*Thesis\s*/im, '').replace(/^#+\s*Notes[\s\S]*$/im, '').replace(/_—_/g, '').trim().replace(/[_—-]+$/g, '').trim();
    return body.replace(/\s+/g, ' ').slice(0, maxLen);
  } catch {
    return '';
  }
}
