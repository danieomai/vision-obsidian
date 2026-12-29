// ---------- the today panel: in the right sidebar, today's trades, the account you trade and the next news ----------

const GLANCE_VIEW_TYPE = 'truevision-journal-today';


/** From `now` to `at` as a short countdown in the current language: 'in 42 min', 'in 3 h 5 min', 'now', '4 min ago';
 *  a day or more away, the date. */
function countdown(at, now = Date.now()) {
  const vi = LANG === 'vi';
  const mins = Math.round((at - now) / 60000);
  if (mins === 0) return vi ? 'ngay bây giờ' : 'now';
  if (mins < 0) return vi ? `${-mins} phút trước` : `${-mins} min ago`;
  if (mins < 60) return vi ? `còn ${mins} phút` : `in ${mins} min`;
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h < 24) return vi ? `còn ${h} giờ${m ? ` ${m} phút` : ''}` : `in ${h} h${m ? ` ${m} min` : ''}`;
  return new Date(at).toLocaleDateString(vi ? 'vi-VN' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** A session's trades with the date and clock each was taken on: the same list when none of them was moved. */
const asDated = (trades) => (trades.some((t) => t.dated) ? trades.map((t) => t.dated || t) : trades);

/** An account's rules where a session is shown: the same figures as on the Accounts page. `calendar` is asDated(trades); `day` is the date the
 *  session is kept under, yesterday's once it runs past midnight, and the firm's day is then the one that is running now. */
function sessionChallenge(name, trades, calendar, accountInfo, day, payouts) {
  const now = dateNow();
  return challengeStatus(name, calendar, accountInfo, day === addDays(now, -1) ? now : day, payouts);
}

/** What the today panel shows. `trades` are trade objects; the account is the one of today's latest trade, else the
 *  last one you used. events: the Forex Factory week (readCalendar), or null when it has not been fetched.
 *  { today: { count, max, pnl, left, done, why: '' | 'trades' | 'daily' },
 *    account: { name, blown, ch, balance } | null,
 *    news: { next, high (false: no high-impact one left, next is medium), also: [titles at the same time], inWindow,
 *            minutes, rule, firm } | null } */
function glanceOf({ trades = [], accountInfo = {}, payouts = [], lastAccount = '', maxTrades = 0, events = null, now = new Date(), today = isoDay(now) } = {}) {
  const ms = now.getTime();
  const todays = trades.filter((t) => t.date === today).sort(byTime), calendar = asDated(trades);
  const name = (todays.length && todays[todays.length - 1].account) || lastAccount || '';
  const ch = name ? sessionChallenge(name, trades, calendar, accountInfo, today, payouts) : null;
  const bal = name && !ch ? accountBalance(name, calendar, accountInfo, payouts) : null;
  const st = name ? accountStatus(name, calendar, accountInfo) : null;
  const blown = !!name && (st.blown || (!st.passed && !!(ch && ch.breachedOn)));
  const max = Math.round(Number(maxTrades)) || 0;
  const dailyHit = !!(ch && !blown && ch.dailyLoss && Number.isFinite(ch.todayRoom) && ch.todayRoom <= 0);
  const count = max > 0 ? onceEach(todays).length : todays.length; // against the limit a trade copied to several accounts is one
  const tradesHit = max > 0 && count >= max;
  const today_ = { count, max, pnl: Math.round(sum(todays.map(netPnl)) * 100) / 100,
    left: max > 0 ? Math.max(0, max - count) : null, done: dailyHit || tradesHit, why: dailyHit ? 'daily' : tradesHit ? 'trades' : '' };
  const account = name ? { name, blown, ch, balance: ch ? ch.balance : bal ? bal.balance : null } : null;
  let news = null;
  if (Array.isArray(events)) {
    const pr = ch ? practicalRules(ch.rules) : { newsRule: '', newsMinutes: 0 };
    const span = pr.newsRule && pr.newsRule !== 'allowed' ? (pr.newsMinutes || 5) * 60000 : 0;
    // a release stays on until its window has passed (a minute, without a window)
    // with no high-impact one left this week, the next medium one (firms' news rules are about high impact only)
    const ahead = (impact, keep) => events.filter((e) => e.impact === impact && (e.country === 'USD' || e.country === 'All') && e.at >= ms - keep).sort((a, b) => a.at - b.at);
    const high = ahead('High', Math.max(span, 60000));
    const list = high.length ? high : ahead('Medium', 60000);
    const next = list[0] || null;
    news = { next, high: !!high.length, also: next ? list.filter((e) => e !== next && e.at === next.at).map((e) => e.title) : [],
      inWindow: !!next && !!high.length && span > 0 && Math.abs(next.at - ms) <= span, minutes: span / 60000, rule: pr.newsRule, firm: (ch && ch.rules.firm) || '' };
  }
  return { today: today_, account, news };
}

/** The risk circuit breaker: whether today's trades call for a forced break.
 *  rules: { on, streak (losses in a row, 0 = off), dailyLoss (a positive amount, 0 = off), demo (count demo accounts) }.
 *  A trade copied to several accounts counts once (onceEach), so the loss is one account's. A break-even trade neither
 *  lengthens nor ends the streak.
 *  Returns null, or { why: 'streak' | 'daily', streak, loss, key } — key names this trip, so it shows once. */
function breakerTrip(trades, rules, today, demo = new Set()) {
  if (!rules || !rules.on) return null;
  const todays = onceEach(trades.filter((x) => x.date === today && (rules.demo || !demo.has(accountName(x)))).sort(byTime));
  if (!todays.length) return null;
  let streak = 0;
  for (const t of todays) { const o = vcOutcome(netPnl(t)); if (o === 'loss') streak++; else if (o === 'win') streak = 0; }
  const loss = -Math.round(sum(todays.map(netPnl)) * 100) / 100;
  const max = Math.round(Number(rules.streak)) || 0, limit = Number(rules.dailyLoss) || 0;
  const last = todays[todays.length - 1];
  const why = limit > 0 && loss >= limit ? 'daily' : max > 0 && streak >= max ? 'streak' : '';
  return why ? { why, streak, loss, key: `${today}|${why}|${last.time || ''}|${todays.length}` } : null;
}

/** How close a share of the room left (room ÷ limit) is to the limit: 'safe' (half or more left), 'caution'
 *  (a quarter to half), 'danger' (a tenth to a quarter), 'critical' (under a tenth). */
const dangerLevel = (share) => (share >= 0.5 ? 'safe' : share >= 0.25 ? 'caution' : share >= 0.1 ? 'danger' : 'critical');

/** Every live account with a max loss: how much is left before it, and before today's limit; the account you trade
 *  (`current`) first, then the closest to its limit.
 *  { rows: [{ name, funded, current, balance, line, room, maxLoss, share, level, dailyRoom, dailyLoss, dailyShare, dailyLevel,
 *            dllHit (today's loss reached the daily limit) }],
 *    total (room left, all accounts), atRisk (accounts in danger or critical) }. Breached and passed accounts are left out. */
function drawdownBoard(accounts, trades, accountInfo = {}, payouts = [], today = isoDay(new Date()), current = '') {
  const rows = [], calendar = asDated(trades);
  for (const name of accounts) {
    const st = accountStatus(name, calendar, accountInfo);
    // a demo account is practice money: it has no drawdown to guard, so it stays off the board and its total
    if (st.blown || st.passed || (accountInfo[name] || {}).kind === 'demo') continue;
    const ch = sessionChallenge(name, trades, calendar, accountInfo, today, payouts);
    if (!ch || ch.breachedOn || !ch.maxLoss || !Number.isFinite(ch.room)) continue;
    const share = Math.max(0, ch.room) / ch.maxLoss;
    const daily = ch.dailyLoss && Number.isFinite(ch.todayRoom);
    const dailyShare = daily ? Math.max(0, ch.todayRoom) / ch.dailyLoss : null;
    rows.push({ name, funded: isFundedAccount(name, accountInfo), current: !!current && name === current, balance: ch.balance, line: ch.line, room: ch.room, maxLoss: ch.maxLoss, share, level: dangerLevel(share),
      dailyRoom: daily ? ch.todayRoom : null, dailyLoss: daily ? ch.dailyLoss : null, dailyShare, dailyLevel: daily ? dangerLevel(dailyShare) : null,
      dllHit: !!daily && ch.todayRoom <= 1e-9 });
  }
  rows.sort((a, b) => b.current - a.current || a.share - b.share || a.name.localeCompare(b.name));
  return { rows, total: sum(rows.map((r) => Math.max(0, r.room))), atRisk: rows.filter((r) => r.level === 'danger' || r.level === 'critical').length };
}

class GlanceView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }
  getViewType() { return GLANCE_VIEW_TYPE; }
  getDisplayText() { return tx('Session'); }
  getIcon() { return 'gauge'; }
  async onOpen() {
    this.register(keepLocalized(this.contentEl));
    this.render();
    this.plugin.watchData(this, () => this.render());
    this.registerInterval(window.setInterval(() => this.refreshQuietly(), 30000)); // the countdown, and the new day at midnight
    this.plugin.calendar(); // at most once a day; the panel redraws when it arrives
  }
  /** The timed redraw: the panel is drawn aside and put in only when something on it changed (a countdown's minute,
   *  a new day), so most ticks touch nothing and a card being pointed at or focused is left alone. */
  refreshQuietly() {
    if (this.contentEl.isConnected === false || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return; // nobody is looking: nothing is drawn aside
    // words being typed (the goal, a log note) are never drawn over: the next tick after they are kept catches up
    if (typeof this.contentEl.querySelectorAll === 'function' && [...this.contentEl.querySelectorAll('input, textarea')].some((el) => el === document.activeElement || (el.classList.contains('tvj-ses-note') && el.value))) return;
    const live = this.contentEl, fresh = live.cloneNode(false);
    this.contentEl = fresh;
    try { this.render(); } finally { this.contentEl = live; }
    if (LANG === 'vi') localize(fresh);
    if (typeof fresh.isEqualNode !== 'function' || !fresh.isEqualNode(live)) { const back = sesCaret(live); live.replaceChildren(...fresh.childNodes); back(); }
  }
  render() {
    const root = this.contentEl;
    const back = sesCaret(root);
    root.empty();
    root.addClass('tvj-panel');
    root.addClass('tvj-glance');
    renderSessionTab(this, root.createDiv({ cls: 'tvj-ses' }));
    back();
  }
}
