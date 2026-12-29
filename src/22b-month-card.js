// ---------- the month card: a month's calendar, each day's result in R and dollars, for sharing ----------

/** What the month card shows for `trades` in month `ym` ('2026-10'), up to `today` (no-trade days are counted only
 *  for weekdays that have passed). { year, month, days: Map(date -> { pnl, r, count }), totals }. */
function monthCardData(trades, ym, today = isoDay(new Date())) {
  const [year, month] = ym.split('-').map(Number);
  const days = new Map();
  for (const t of trades) {
    if (!String(t.date).startsWith(ym)) continue;
    const d = days.get(t.date) || { pnl: 0, r: 0, count: 0 };
    d.pnl = toCent(d.pnl + netPnl(t));
    // a day's R counts only when every trade in it has a stop: a part of the day in R would contradict its dollars
    const r = rMultiple(t);
    d.r = d.r === null || r === null ? null : d.r + r;
    d.count += 1;
    days.set(t.date, d);
  }
  const list = [...days.values()];
  const daysIn = new Date(year, month, 0).getDate();
  let ntd = 0;
  for (let n = 1; n <= daysIn; n++) {
    const date = `${ym}-${String(n).padStart(2, '0')}`;
    const wd = new Date(year, month - 1, n).getDay();
    if (wd !== 0 && wd !== 6 && date < today && !days.has(date)) ntd++; // today is not over yet
  }
  const ended = (how) => list.filter((d) => vcOutcome(d.pnl) === how).length;
  const rs = list.every((d) => d.r !== null) ? list : []; // the month in R only when every day has it
  return {
    year, month, days,
    totals: {
      trades: sum(list.map((d) => d.count)), pnl: toCent(sum(list.map((d) => d.pnl))), r: rs.length ? sum(rs.map((d) => d.r)) : null,
      green: ended('win'), red: ended('loss'), even: ended('even'),
      ntd, traded: list.length,
    },
  };
}

/** The month card: pick the accounts and the month, what it shows, then copy or save it. */
class MonthCardModal extends ThemedModal {
  constructor(app, plugin, scope) {
    super(app);
    this.plugin = plugin;
    this.accountScope = scope || homeScope(plugin);
    this.month = isoDay(new Date()).slice(0, 7);
    this.moving = new MovingCard(plugin);
  }
  onOpen() { this.render(); }
  render() {
    const { contentEl } = this;
    const plugin = this.plugin, settings = plugin.settings;
    contentEl.empty();
    this.modalEl.addClass('tvj-month-modal');
    this.modalEl.addClass('tvj-flex-modal'); // a two-column share dialog, like the other cards: centred, never the narrow drawer
    accentTitle(contentEl, 'h2', 'Month card', undefined, 'first');
    const groups = parseGroups(settings.groups);
    const all = plugin.getTrades().map((x) => x.trade);
    const bar = contentEl.createDiv({ cls: 'tvj-options tvj-month-bar' });
    let monthLabel = null;
    const fmtMonth = () => {
      const [yy, mm] = this.month.split('-').map(Number);
      return new Date(yy, mm - 1, 1).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'long', year: 'numeric' });
    };
    const syncMonth = () => {
      if (this.vcLive) {
        this.vcMonthTrades = filterScope(all.filter(isCounted), this.accountScope, groups);
        if (monthLabel) monthLabel.setText(fmtMonth());
        this.vcLive.draw();
        return;
      }
      this.redraw(() => this.render());
    };
    plugin.scopeSelect(bar, all, groups, this.accountScope, (v) => { this.accountScope = v; syncMonth(); }, { every: true });
    const nav = bar.createDiv({ cls: 'tvj-month-nav' });
    const step = (n) => { const [y, m] = this.month.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); this.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; syncMonth(); };
    nav.createEl('button', { text: '‹', attr: { 'aria-label': tx('Previous month') } }).addEventListener('click', () => step(-1));
    monthLabel = nav.createSpan({ cls: 'tvj-month-name', text: fmtMonth() });
    nav.createEl('button', { text: '›', attr: { 'aria-label': tx('Next month') } }).addEventListener('click', () => step(1));
    this.renderVisionMonth(contentEl, filterScope(all.filter(isCounted), this.accountScope, groups));
  }
  onClose() {
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    this.contentEl.empty();
  }
}
