// ---------- the home page: one P&L hero, three numbers, the curve, the week and a score shape ----------

/** The five spokes of the score shape, each 0–100: how often you win, how much wins outweigh losses, the
 *  average R, how many trading days end green, and how many reviewed trades kept to the plan. */
function homeScore(trades) {
  const s = computeStats(trades);
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
  const days = [...dailyResults(trades).values()];
  const green = days.filter((d) => vcOutcome(d.pnl) === 'win').length;
  const clean = trades.map(tradeCleanScore).filter((n) => n !== null);
  const pf = s.profitFactor === null ? (s.wins ? 3 : 0) : s.profitFactor;
  return [
    ['Win rate', clamp(s.winRate)],
    ['Profit factor', clamp((pf / 3) * 100)],
    ['Avg R', clamp(s.avgR === null ? 0 : (s.avgR / 2) * 100)],
    ['Consistency', clamp(days.length ? (green / days.length) * 100 : 0)],
    ['Discipline', clamp(clean.length ? clean.reduce((a, b) => a + b, 0) / clean.length : 0)],
  ];
}

/** The running total after each trading day, oldest first: [{ day, total }]. */
function cumulativeByDay(trades) {
  let total = 0;
  return [...dailyResults(trades).entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([day, d]) => ({ day, total: (total = toCent(total + d.pnl)) }));
}

/** P&L for each day of the week that holds `today`, Monday first: [{ day, pnl, trades }]. */
function weekPnl(trades, today) {
  const d = new Date(`${today}T12:00:00`);
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const daily = dailyResults(trades);
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    const key = isoDay(day);
    const r = daily.get(key) || { pnl: 0, trades: 0 };
    return { day: key, pnl: r.pnl, trades: r.trades };
  });
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const svgEl = (parent, tag, attrs) => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
  parent.appendChild(el);
  return el;
};

/** Priority's Dashboard: the session itself (phase and countdown, ritual, mistakes, Trade Gate, timeline) and nothing
 *  from past weeks. It keeps time by itself, but never redraws under a hand that is typing in it. */
function prioritySession(view, root) {
  const scope = root.querySelector && root.querySelector('.tvj-lq-home-scope');
  if (scope) scope.remove(); // account and period shape past figures, which are not on this screen
  const box = root.createDiv({ cls: 'tvj-ses tvj-prio-ses' });
  renderSessionTab(view, box, { lean: true });
  if (view.prioTick) window.clearInterval(view.prioTick);
  view.prioTick = window.setInterval(() => {
    if (!box.isConnected) { window.clearInterval(view.prioTick); view.prioTick = 0; return; }
    if (box.contains(box.ownerDocument.activeElement) || box.matches(':hover')) return;
    box.empty();
    renderSessionTab(view, box, { lean: true });
    if (LANG === 'vi') localize(box);
  }, 30000);
  view.registerInterval(view.prioTick);
}

DashboardView.prototype.renderLiquidHome = function (root, allItems, groups) {
  root.addClass('tvj-lq-home');
  root.toggleClass('tvj-lq-hide-pnl', false); // one switch only, on <body>: a class left on the page kept other tabs blurred
  const allTrades = allItems.map((x) => x.trade);
  const picked = new Set(filterScope(filterPeriod(allTrades, this.period), this.accountScope, groups));
  const items = allItems.filter((x) => picked.has(x.trade));
  const trades = items.map((x) => x.trade);
  const today = isoDay(new Date());
  const hidden = !!this.plugin.settings.hideMoney;
  const cash = (n) => money(n); // Hide P&L blurs these (.tvj-lq-money), it does not swap them for dots
  const tone = (n) => (n !== 0 && Math.abs(n) <= MONEY_FX.breakEven ? 'is-even' : n > 0 ? 'is-up' : n < 0 ? 'is-down' : '');

  if (isPriority(this.plugin.settings)) { prioritySession(this, root); return; }
  if (typeof renderReferoHome === 'function' && this.plugin && this.plugin.settings && this.plugin.settings.theme && this.plugin.settings.theme !== 'liquidMidnight') {
    if (renderReferoHome(this.plugin.settings.theme, this, root, allItems, groups)) return;
  }

  // ----- the head: a quiet mono strip (what you are looking at, the scope, the date), one solid button -----
  const button = lqButton;
  const hud = root.createDiv({ cls: 'tvj-vh-hud' });
  const words = hud.createDiv({ cls: 'tvj-lq-pagehead-words' }); // the same heading as every other screen, the date under it
  words.createDiv({ cls: 'tvj-lq-pagetitle', text: tx('Dashboard') });
  words.createSpan({ cls: 'tvj-vh-mono', text: new Date().toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric' }) });
  const scope = hud.createDiv({ cls: 'tvj-lq-home-scope' });
  this.plugin.scopeSelect(scope, allTrades, groups, this.accountScope, (v) => { this.accountScope = v; this.render(); }, { onAdd: (name) => { this.accountScope = `account:${name}`; this.render(); } });
  this.plugin.periodSelect(scope, allTrades, this.period, (v) => { this.period = v; this.render(); });
  button(hud, 'plus', 'New trade', () => new NewTradeModal(this.app, this.plugin).open(), 'mod-cta');

  if (!allItems.length || !trades.length) {
    const empty = root.createDiv({ cls: 'tvj-card tvj-lq-empty' });
    setIcon(empty.createDiv({ cls: 'tvj-lq-empty-icon' }), 'layout-dashboard');
    empty.createDiv({ cls: 'tvj-lq-empty-title', text: tx(allItems.length ? 'No trades in this view' : 'No trades yet') });
    empty.createDiv({ cls: 'tvj-muted', text: tx('Log your first trade, or import them from your platform.') });
    visionEmptyPills(this, empty);
    return;
  }

  const s = computeStats(trades);

  // ----- the headline: the total, huge and thin, paired with a precision monochrome tick ruler (one hairline per trade) -----
  const hero = root.createDiv({ cls: 'tvj-vh-hero' });
  const heroMain = hero.createDiv({ cls: 'tvj-vh-hero-main' });
  heroMain.createDiv({ cls: 'tvj-vh-kicker', text: tx('Total P&L') });
  const totalEl = heroMain.createDiv({ cls: `tvj-vh-total ${tone(s.net)} tvj-lq-money`, text: cash(s.net) });
  lqRollUp(totalEl, s.net, cash);
  // The big number shrinks to fit its column, so a long figure never runs over the tick ruler beside it
  const fitTotal = () => {
    if (!totalEl.isConnected) return;
    totalEl.style.removeProperty('font-size');
    const pad = getComputedStyle(hero), room = Math.min(heroMain.clientWidth, hero.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight) - 4), need = totalEl.scrollWidth;
    if (room > 0 && need > room) totalEl.style.setProperty('font-size', `${(parseFloat(getComputedStyle(totalEl).fontSize) * room / need * 0.98).toFixed(1)}px`, 'important');
  };
  window.requestAnimationFrame(fitTotal); window.setTimeout(fitTotal, 1300);
  if (window.ResizeObserver) { let lastW = 0; const ro = new ResizeObserver(() => { if (heroMain.clientWidth !== lastW) { lastW = heroMain.clientWidth; fitTotal(); } }); ro.observe(heroMain); }
  const chips = heroMain.createDiv({ cls: 'tvj-vh-line' });
  const since = new Date();
  since.setDate(since.getDate() - 6);
  const weekTrades = trades.filter((t) => t.date >= isoDay(since));
  const week = sumPnl(weekTrades);
  const info = this.plugin.settings.accountInfo || {};
  const starts = [...new Set(trades.map((t) => t.account).filter(Boolean))].map((a) => accountBalance(a, allTrades, info, this.plugin.settings.payouts)).filter(Boolean);
  const base = sum(starts.map((b) => b.start));
  // nothing traded in seven days: say so, rather than an arrow up beside 0.0% and 0W / 0L
  if (!weekTrades.length) chips.createSpan({ cls: 'tvj-lq-home-weekline-words', text: tx('No trades in 7 days') });
  else {
    const weekLine = chips.createSpan({ cls: `tvj-lq-home-weekline ${tone(week)}` });
    setIcon(weekLine.createSpan({ cls: 'tvj-lq-home-weekline-arrow' }), week < 0 ? 'arrow-down-right' : 'arrow-up-right');
    weekLine.createSpan({ cls: `tvj-lq-home-weekline-num${base > 0 ? '' : ' tvj-lq-money'}`, text: base > 0 ? `${(week / base * 100).toFixed(1)}%` : `${week > 0 ? '+' : ''}${cash(week)}` });
    weekLine.createSpan({ cls: 'tvj-lq-home-weekline-words', text: ` ${tx('in 7 days')}` });
    const { wins: weekW, losses: weekL } = computeStats(weekTrades);
    chips.createSpan({ cls: 'tvj-lq-home-wl', text: `${weekW}W / ${weekL}L` });
  }
  const streak = rulesStreak(trades, this.plugin.settings.maxTradesPerDay);
  if (streak.cur > 0) chips.createSpan({ cls: 'tvj-lq-home-wl tvj-lq-home-streak', text: `${streak.cur} ${tx(streak.cur === 1 ? 'day with every rule kept' : 'days in a row with every rule kept')}` });
  const plan = chips.createEl('button', { cls: 'tvj-lq-home-plan', text: `${tx('Start pre-market plan')} →` });
  plan.addEventListener('click', () => new DayReviewModal(this.app, this.plugin, today, this.plugin.todayScope(), 'plan').open());
  const dayFile = this.plugin.dayReviewPath ? this.app.vault.getAbstractFileByPath(this.plugin.dayReviewPath(today, this.plugin.todayScope())) : null;
  if (dayFile instanceof TFile) this.app.vault.cachedRead(dayFile).then((content) => {
    const fm = (this.app.metadataCache.getFileCache(dayFile) || {}).frontmatter || {};
    if (dayState({ fm, sections: daySections(content) }).planned) plan.setText(`${tx("Open today's plan")} →`);
  }).catch(() => {});

  // Precision Tick Ruler: one monochrome hairline per trade (most recent 60), hover scrubs trade details, click opens the note
  const ordered = items.slice().sort((a, b) => String(a.trade.date || '').localeCompare(String(b.trade.date || '')) || byTime(a.trade, b.trade));
  const slice = ordered.slice(-60);
  const ruler = hero.createDiv({ cls: 'tvj-vh-ruler' });
  const baseReadout = `${trades.length} ${tx(trades.length === 1 ? 'trade' : 'trades')}`;
  const readout = ruler.createDiv({ cls: 'tvj-vh-ruler-readout', text: baseReadout });
  const bars = ruler.createDiv({ cls: 'tvj-vh-ruler-bars', attr: { role: 'list', 'aria-label': baseReadout } });
  const ticks = rulerTicks(slice.map((x) => ({ pnl: netPnl(x.trade), r: rMultiple(x.trade) })), 30, MONEY_FX.breakEven);
  const fmtDate = (iso) => {
    if (!iso) return '';
    const d = new Date(`${iso}T12:00:00`);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'short', day: 'numeric' });
  };
  slice.forEach((item, i) => {
    const tr = item.trade, p = netPnl(tr), rr = rMultiple(tr);
    const { kind, h } = ticks[i];
    const sym = tr.symbol || '—';
    const detail = () => {
      const dateStr = fmtDate(tr.date);
      if (this.plugin.settings.hideMoney || document.body.classList.contains('tvj-hide-money')) return [dateStr, sym].filter(Boolean).join(' · ');
      const metric = rr !== null && Number.isFinite(rr) ? `${rr > 0 ? '+' : ''}${rr.toFixed(1)}R` : cash(p);
      return [dateStr, sym, metric].filter(Boolean).join(' · ');
    };
    const tick = bars.createEl('button', { cls: `tvj-vh-tick is-${kind}`, attr: { type: 'button', role: 'listitem', 'aria-label': `${fmtDate(tr.date)} ${sym}`.trim(), style: `--th:${h}px` } });
    tick.addEventListener('mouseenter', () => readout.setText(detail()));
    tick.addEventListener('focus', () => readout.setText(detail()));
    if (item.file) tick.addEventListener('click', () => this.app.workspace.getLeaf(false).openFile(item.file));
  });
  bars.addEventListener('mouseleave', () => readout.setText(baseReadout));
  bars.addEventListener('focusout', (e) => { if (!bars.contains(e.relatedTarget)) readout.setText(baseReadout); });
  const rFoot = ruler.createDiv({ cls: 'tvj-vh-ruler-foot' });
  rFoot.createSpan({ text: fmtDate(slice[0] && slice[0].trade.date) });
  rFoot.createSpan({ cls: 'tvj-vh-ruler-count', text: `${trades.length} ${tx('logged')}` });

  // ----- the one flat notice (Atera): the weekly reflection, Friday to Monday -----
  const wd = new Date().getDay();
  if (wd === 5 || wd === 6 || wd === 0 || wd === 1) {
    vkNotice(root, tx('Weekly reflection'), tx('Look back on your week: what worked, what to keep.'), `${tx('Open journal')} →`, () => this.plugin.openView(JOURNAL_VIEW_TYPE));
  }


  // ----- trades still waiting for a review: the same flat notice, counted across every account -----
  const waiting = this.plugin.getTrades(null, true).filter((x) => !x.trade.reviewed).length;
  if (waiting) {
    vkNotice(root, tx('Unreviewed'), `${waiting} ${tx(waiting === 1 ? 'trade is waiting for its review.' : 'trades are waiting for their review.')}`, `${tx('Review them')} →`, () => new PendingTradeSuggest(this.app, this.plugin).open(), { cls: 'is-unreviewed' });
  }

  renderGettingStarted(root, this.plugin, trades.length, () => this.render());

  // ----- three big figures, hairlines between (Vision Kit) -----
  const figs = root.createDiv({ cls: 'vk-strip vk-strip--3' });
  const fig = (i, label, value, unit, cap) => vkStat(figs, tx(label), value, cap, { size: 'xl', unit: unit || '', attr: { style: `--i:${i}` } });
  const winR = avgWinR(trades); // the same figure as the Journal and Analytics
  fig(0, 'Avg win RR', winR !== null ? winR.toFixed(2) : '—', winR !== null ? 'R' : '', s.avgR === null ? tx('Add stops to see R') : `${tx('Avg R')} ${s.avgR.toFixed(2)}`);
  const wrFig = fig(1, 'Win rate', String(Math.round(s.winRate)), '%', `${s.wins} ${tx('won')} · ${s.losses} ${tx('lost')}`);
  vkMeter(wrFig, s.winRate);
  const ratio = s.avgLoss ? s.avgWin / -s.avgLoss : null;
  fig(2, 'Avg win / loss', ratio === null ? '—' : ratio.toFixed(2), ratio === null ? '' : '×', `${cash(s.avgWin)} / ${cash(s.avgLoss)}`);

  // ----- the curve is the one glass object; beside it two hairline lists: the week and the score -----
  const lower = root.createDiv({ cls: 'tvj-vh-lower' });
  const curve = lower.createDiv({ cls: 'tvj-vh-glass tvj-lq-home-curve' });
  vkListHead(curve, tx('Cumulative P&L'));
  const pts = cumulativeByDay(trades);
  const W = 600, H = 220, P = 6;
  const vals = [0, ...pts.map((p) => p.total)];
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const x = (i) => P + (i / Math.max(1, vals.length - 1)) * (W - 2 * P);
  const y = (v) => P + (1 - (v - lo) / span) * (H - 2 * P);
  const line = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const svg = svgEl(curve.createDiv({ cls: 'tvj-lq-home-curve-plot' }), 'svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': tx('Cumulative P&L') });
  svgEl(svg, 'line', { x1: 0, x2: W, y1: y(0), y2: y(0), class: 'tvj-lq-home-zero' });
  svgEl(svg, 'path', { d: line, class: `tvj-lq-home-line ${tone(s.net)}`, pathLength: 1 });
  const ends = curve.createDiv({ cls: 'tvj-vh-ends' });
  ends.createSpan({ text: pts[0].day });
  ends.createSpan({ text: pts[pts.length - 1].day });

  const side = lower.createDiv({ cls: 'tvj-vh-side' });
  const days = weekPnl(trades, today);
  const wsum = toCent(sum(days.map((d) => d.pnl)));
  const kit = (c) => (c === 'is-up' ? 'gain' : c === 'is-down' ? 'lose' : '');
  const wk = side.createDiv({ cls: 'vk-list' });
  vkListHead(wk, tx('This week'), cash(wsum), { money: true, tone: kit(tone(wsum)) });
  const most = Math.max(1, ...days.map((d) => Math.abs(d.pnl)));
  vkBarRows(wk, days.map((d) => ({
    label: new Date(`${d.day}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'short' }),
    value: d.trades ? cash(d.pnl) : '—',
    pct: (Math.abs(d.pnl) / most) * 100,
    tone: kit(tone(d.pnl)),
    money: true,
    today: d.day === today,
    ahead: d.day > today,
  })));
  const spokes = homeScore(trades);
  const overall = Math.round(spokes.reduce((a, [, v]) => a + v, 0) / spokes.length);
  const weakest = spokes.reduce((a, b) => (b[1] < a[1] ? b : a));
  const sc = side.createDiv({ cls: 'vk-list' });
  vkListHead(sc, tx('Score'), String(overall));
  vkBarRows(sc, spokes.map(([label, v]) => ({ label: tx(label), value: String(v), pct: v })));
  sc.createDiv({ cls: 'vk-note', text: `${tx('Weakest')}: ${tx(weakest[0])}` });

  // ----- achievements: payout milestones and the latest certificates (payouts and passed evaluations only) -----
  const cfg = this.plugin.settings;
  const accountNames = this.plugin.allAccounts(allTrades).filter((a) => a !== NO_ACCOUNT);
  const ms = payoutMilestones(cfg.payouts || []);
  const passList = passCertificates(accountNames, cfg.accountInfo || {});
  const certs = [
    ...(cfg.payouts || []).map((p) => ({ cert: p, date: String(p.date || ''), what: 'Payout', sub: [p.firm, p.account].filter(Boolean).join(' · '), value: `+${cash(payoutReceived(p))}`, money: true })),
    ...passList.map((c) => ({ cert: c, date: String(c.date || ''), what: 'Evaluation passed', sub: [c.firm, c.account].filter(Boolean).join(' · '), value: '', money: false })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  const ach = root.createDiv({ cls: 'vk-list vk-ach' });
  vkListHead(ach, tx('Achievements'), '');
  const gotN = PAYOUT_MILESTONES.filter((m) => ms.reached[m]).length;
  const nextGoal = PAYOUT_MILESTONES.find((m) => !ms.reached[m]);
  // the hero: the total paid out, huge and thin, with the count of milestones as a ghost numeral behind it
  const achHero = ach.createDiv({ cls: 'vk-ach-hero' });
  achHero.createSpan({ cls: 'vk-ach-kicker', text: tx('Total paid out') });
  achHero.createDiv({ cls: 'vk-ach-total tvj-lq-money', text: cash(Math.round(ms.total)) });
  const stats = achHero.createDiv({ cls: 'vk-ach-stats' });
  [[String(ms.count), 'Payouts'], [String(passList.length), 'Evaluations passed'], [`${gotN}/${PAYOUT_MILESTONES.length}`, 'Milestones']].forEach(([v, k]) => {
    const st = stats.createDiv({ cls: 'vk-ach-stat' });
    st.createSpan({ cls: 'vk-ach-stat-num', text: v });
    st.createSpan({ cls: 'vk-ach-stat-key', text: tx(k) });
  });
  // a personal card for a big step: what it was, when, how long after the first trade, which firm, and a line to the trader
  const firstDay = allTrades.reduce((a, t) => (t.date && (!a || t.date < a) ? t.date : a), '');
  const dayGap = (d) => (firstDay && d ? Math.round((Date.parse(d) - Date.parse(firstDay)) / 864e5) : -1);
  const byDate = [...(cfg.payouts || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const story = (kicker, label, hit, i, extra = {}) => {
    const n = dayGap(hit.date);
    const lines = [];
    if (n > 0) lines.push(labSay(`${n} days after your first trade`, `${n} ngày sau lần giao dịch đầu tiên`));
    if (extra.line) lines.push(extra.line);
    else if (hit.count) lines.push(labSay(`Payout number ${hit.count}`, `Payout thứ ${hit.count}`));
    const who = (cfg.profileName || '').trim();
    return { kicker, label, date: String(hit.date || ''), lines, payouts: hit.count, name: cfg.profileName, art: ACH_ARTS[i % ACH_ARTS.length], idx: i, style: this.plugin.settings.achStyle || '', note: who ? labSay(`${who}, this one is yours.`, `${who}, đây là của bạn.`) : labSay('This one is yours.', 'Đây là của bạn.') };
  };
  // the card style is chosen in the share dialog, where the card is made; the medals here follow it
  const paintStyles = () => rail.querySelectorAll('li.vk-ach-medal').forEach((li) => li.setAttribute('style', `--i:${li.dataset.i};--p:${li.style.getPropertyValue('--p') || 0};${achStyle(+li.dataset.i)}`));
  const share = (o) => new MilestoneModal(this.app, this.plugin, o, paintStyles).open();
  // only what is reached and the one you are working on: the count above says how many there are
  // the milestone rail: a coloured card for each payout milestone (bright once reached, a filling bar for the next)
  const rail = ach.createEl('ol', { cls: 'vk-ach-rail', attr: { 'aria-label': tx('Payout milestones') } });
  let nextEl = null;
  // an edge fades only while there is more to slide to on that side
  const fadeLeft = (el) => { const f = () => { el.classList.toggle('is-off-left', el.scrollLeft > 4); el.classList.toggle('is-more', el.scrollWidth - el.clientWidth - el.scrollLeft > 4); }; el.addEventListener('scroll', f, { passive: true }); window.requestAnimationFrame(f); };
  fadeLeft(rail);
  const ACH_ARTS = ['days', 'ridges', 'orbs', 'mixtape', 'spiral', 'contour', 'peak', 'calendar', 'ripple', 'days'];
  // every card gets its own colours and its own type, like the Wrapped posters: same person, same colours
  const achStyle = (i) => {
    const [bg, ink, ac] = achPalette(ACH_ARTS[i % ACH_ARTS.length], cfg.profileName, i, this.plugin.settings.achStyle || '');
    return `--bg:${bg};--ink:${ink};--ac:${ac}`;
  };
  // 2026-07-20 -> 20 Jul 2026 (20 thg 7, 2026 in Vietnamese)
  const achDate = (iso) => {
    const d = new Date(`${String(iso || '').slice(0, 10)}T12:00:00`);
    return Number.isNaN(d.getTime()) ? String(iso || '') : d.toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  PAYOUT_MILESTONES.forEach((m, i) => {
    const hit = ms.reached[m];
    const isNext = m === nextGoal;
    if (!hit && !isNext) return;
    const pct = isNext ? Math.max(2, Math.min(99, Math.round((ms.total / m) * 100))) : 0;
    const li = rail.createEl('li', { cls: `vk-ach-medal ${hit ? 'is-got' : 'is-next'}`, attr: { 'data-i': String(i), style: `--i:${i};--p:${pct};${achStyle(i)}` } });
    li.createSpan({ cls: 'vk-ach-medal-sub', text: hit ? achDate(hit.date) : `${labSay('Next', 'Kế tiếp')} · ${pct}%` });
    li.createDiv({ cls: 'vk-ach-coin' }).createSpan({ text: shortMoney(m) });
    if (isNext) li.createDiv({ cls: 'vk-ach-bar' }).createDiv({ cls: 'vk-ach-bar-fill' });
    if (isNext) nextEl = li;
    if (hit) {
      li.setAttribute('role', 'button'); li.tabIndex = 0; li.setAttribute('aria-label', `${tx('Share milestone')}: ${shortMoney(m)}`);
      const open = () => share(story(`${labSay('Payout milestone', 'Mốc payout')} · ${String(i + 1).padStart(2, '0')}`, shortMoney(m), hit, i));
      li.addEventListener('click', open);
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    }
  });
  // the firsts: the first payout and the first passed evaluation are big steps too
  const firstPass = passList.length ? passList[passList.length - 1] : null;
  const firsts = [];
  if (byDate.length) { const p0 = byDate[0]; firsts.push([tx('First payout'), () => ({ ...story(labSay('FIRST PAYOUT', 'PAYOUT ĐẦU TIÊN'), shortMoney(Math.round(payoutReceived(p0))), p0, 1, { line: certPlace(p0, this.plugin.settings).join(' · ') }), payouts: 1 })]); }
  if (firstPass) firsts.push([tx('First evaluation passed'), () => ({ ...story(labSay('FIRST EVALUATION PASSED', 'ĐÁNH GIÁ ĐẦU TIÊN ĐÃ QUA'), labSay('Passed', 'Đã đạt'), firstPass, 4, { line: certPlace(firstPass, this.plugin.settings).join(' · ') }), passed: true })]);
  if (nextEl) window.requestAnimationFrame(() => { rail.scrollLeft = Math.max(0, nextEl.offsetLeft - (rail.clientWidth - nextEl.offsetWidth) / 2); });
  if (!certs.length) ach.createDiv({ cls: 'vk-note', text: tx('Passed evaluations and payouts show up here as certificates.') });
  // the certificates: the real certificate drawn small, in a row you slide through
  if (certs.length) {
    const shelf = ach.createDiv({ cls: 'vk-ach-shelf' });
    const draws = [];
    fadeLeft(shelf);
    certs.forEach((c, i) => {
      const card = shelf.createEl('button', { cls: 'vk-ach-cert', attr: { style: `--i:${i}`, 'aria-label': `${tx('View certificate')}: ${tx(c.what)}` } });
      const cv = card.createEl('canvas', { cls: 'vk-ach-thumb' });
      cv.width = 560;
      cv.height = Math.round((560 * CERT_H) / CERT_W);
      cv.vcDraw = () => drawCertificate(cv, certificateData(c.cert, cfg.profileName, certLook(cfg))); // the certificate dialog draws it again
      draws.push(cv.vcDraw);
      const w = card.createSpan({ cls: 'vk-ach-words' });
      w.createSpan({ cls: 'vk-ach-what', text: tx(c.what) });
      w.createSpan({ cls: 'vk-ach-sub', text: [achDate(c.date), c.sub].filter(Boolean).join(' · ') });
      if (c.value) card.createSpan({ cls: `vk-ach-value${c.money ? ' tvj-lq-money' : ''}`, text: c.value });
      card.addEventListener('click', () => new CertificateModal(this.app, this.plugin, c.cert).open());
    });
    const drawAll = () => draws.forEach((d) => { try { d(); } catch { /* a thumbnail that fails to draw stays blank */ } });
    drawAll();
    // the type may still be loading the first time: draw again once it is in
    certFonts(this.plugin).then(drawAll);
  }
  // one quiet row: your two firsts as cards to share, and the full list
  const links = ach.createDiv({ cls: 'vk-ach-links' });
  firsts.forEach(([label, make]) => vkButton(links, `${label} →`, () => share(make()), { kind: 'quiet' }));
  const allCerts = vkButton(links, `${tx('All certificates')} →`, () => new CertificatesModal(this.app, this.plugin).open(), { kind: 'quiet' });
  allCerts.addClass('vk-ach-all');

  // ----- the bottom edge: tiny pinned links instead of buttons -----
  const foot = root.createDiv({ cls: 'vk-foot' });
  const link = (text, run) => vkButton(foot, text, run, { kind: 'quiet' });
  link(`${tx('Open journal')} →`, () => this.plugin.openView(JOURNAL_VIEW_TYPE));
  link(`${tx('Full analytics')} →`, () => smoothly(() => { this.tab = 'analytics'; this.render(); }, 'tab'));
  link(hidden ? tx('Show P&L') : tx('Hide P&L'), () => this.plugin.toggleHideMoney());
};

/** The big P&L rolls up slowly from zero to the total when the Dashboard opens (and when the total changes). The screen redraws a
 *  few times while it loads: a redraw in the middle of the climb carries on from where it was, and a later one (or a return
 *  visit to Home) leaves the number alone. A redraw from a control on the page (a soft redraw), Still motion or Reduce motion also leave it as it is. */
let LQ_ROLL = { value: null, start: 0 };
const LQ_ROLL_LENGTH = 2600;
let lqRollUp = function lqRollUp(el, value, fmt) {
  const now = performance.now();
  const climbing = LQ_ROLL.value === value && now - LQ_ROLL.start < LQ_ROLL_LENGTH;
  // a total that already climbed (or was set without one) stays still on every later visit and redraw: the climb is for a new value only
  const justDone = LQ_ROLL.value === value;
  const soft = !!(el.closest && el.closest('.tvj-soft'));
  if (!climbing && (justDone || soft)) return;
  if (!Number.isFinite(value) || value === 0 || (typeof motionLevel === 'function' && motionLevel() === 'still')) { LQ_ROLL = { value, start: now }; return; }
  // the climb starts when it can be seen: after Vision's intro has lifted
  if (!climbing) LQ_ROLL = { value, start: Math.max(now, typeof TVJ_INTRO_LIFT === 'number' ? TVJ_INTRO_LIFT : 0) };
  const tick = (t) => {
    if (!el.isConnected) return;
    // a click or a key skipped the intro while the climb was still waiting for it: it starts now
    if (LQ_ROLL.start > t && typeof TVJ_INTRO_LIFT === 'number' && TVJ_INTRO_LIFT < LQ_ROLL.start) LQ_ROLL.start = Math.max(t, TVJ_INTRO_LIFT);
    const p = Math.max(0, Math.min(1, (t - LQ_ROLL.start) / LQ_ROLL_LENGTH)), eased = 1 - Math.pow(1 - p, 3); // a steady climb that settles slowly
    el.setText(fmt(p >= 1 ? value : value * eased));
    if (p < 1) window.requestAnimationFrame(tick);
  };
  tick(now);
};
