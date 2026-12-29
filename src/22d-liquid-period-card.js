// ---------- the Share day / week / month P&L card ----------
// One dialog with Daily / Weekly / Monthly tabs and four option tabs: Background, Adjust, Format and Text. The card:
// a small label (DAILY), the date, the result in a glass pill that counts up, Trades, Win rate and Best trade, the
// period's equity line, and the brand at the foot.

const PERIOD_UNITS = [['day', 'Daily', 'Share day'], ['week', 'Weekly', 'Share week'], ['month', 'Monthly', 'Share month']];

/** The first and last day ("YYYY-MM-DD") of the day, week or month around `date`. */
function cardPeriodBounds(date, unit) {
  const [, from, to] = shareRange(date, unit).split(':');
  return [from, to];
}

/** What the card says about `trades` (already narrowed to the period): count, result, win rate, best trade, equity.
 *  When `hideMoney` is true and no trade has a stop (R), total is null and equity is empty so the card shows '—'. */
function periodFacts(trades, hideMoney) {
  const sorted = [...trades].sort(byTime);
  const value = (t) => (hideMoney ? rMultiple(t) : netPnl(t));
  const knownVals = sorted.map(value).filter((v) => v !== null && Number.isFinite(v));
  const total = hideMoney && !knownVals.length ? null : hideMoney ? sum(knownVals) : toCent(sum(knownVals));
  const best = sorted.length ? sorted.reduce((a, t) => (netPnl(t) > netPnl(a) ? t : a), sorted[0]) : null;
  let run = 0;
  const equity = hideMoney && !knownVals.length ? [] : [0, ...sorted.map((t) => { run += value(t) || 0; return hideMoney ? run : (run = toCent(run)); })];
  return { count: sorted.length, total, winRate: computeStats(sorted).winRate, best, bestValue: best ? value(best) : null, equity, useR: hideMoney };
}

class PeriodCardModal extends ThemedModal {
  /** `date`: any day in the period; `unit`: 'day', 'week' or 'month'. */
  constructor(app, plugin, scope, date, unit = 'day') {
    super(app);
    this.plugin = plugin;
    this.accountScope = scope || homeScope(plugin);
    this.date = date || isoDay(new Date());
    this.unit = PERIOD_UNITS.some(([u]) => u === unit) ? unit : 'day';
    // a day is a session, as on the Session panel: one past midnight keeps its date
    if (this.unit === 'day' && plugin && typeof plugin.getTrades === 'function') this.date = sessionCardDate(plugin, this.date);
    this.hideMoney = false;
    this.moving = new MovingCard(plugin);
    this.message = '';
  }

  onOpen() {
    this.modalEl.addClass('tvj-flex-modal', 'tvj-period-modal');
    this.render();
  }

  /** Builds the Vision period controls (optional Daily/Weekly/Monthly switch, account scope, date stepper) and card
   *  into `host`, returning `{ sync, stateOf }` so period/date/account changes update the card in place. */
  mountVisionPeriod(host, opts = {}) {
    const plugin = this.plugin;
    const groups = parseGroups(plugin.settings.groups);
    const items = plugin.getTrades();
    const loc = LANG === 'vi' ? 'vi-VN' : 'en-US';
    const short = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(loc, { month: 'short', day: 'numeric' });
    const stateOf = () => {
      const unit = PERIOD_UNITS.some(([u]) => u === this.unit) ? this.unit : 'day';
      const [, label, heading] = PERIOD_UNITS.find(([u]) => u === unit);
      const [from, to] = cardPeriodBounds(this.date, unit);
      const title = unit === 'day' ? new Date(`${from}T12:00:00`).toLocaleDateString(loc, { weekday: 'short', month: 'short', day: 'numeric' })
        : unit === 'week' ? `${tx('Week')} ${isoWeek(from)} · ${short(from)} - ${short(to)}`
          : new Date(`${from}T12:00:00`).toLocaleDateString(loc, { month: 'long', year: 'numeric' });
      const listed = unit === 'day' ? sessionDayTrades(plugin, from) : items.map((x) => x.trade);
      const trades = filterScope(listed, this.accountScope, groups).filter((t) => isCounted(t) && t.date >= from && t.date <= to);
      return { unit, label, heading, from, to, title, trades };
    };
    const s0 = stateOf();
    const top = host.createDiv({ cls: 'tvj-options tvj-period-top' });
    let unitTabs = null, stepLabel = null;
    const sync = () => {
      const s = stateOf();
      if (opts.headingEl) accentTitle(opts.headingEl, null, s.heading, undefined, 'first');
      if (unitTabs && unitTabs.vkSet) unitTabs.vkSet(s.unit);
      if (stepLabel) { stepLabel.setText(s.title); labKeyed(`period-stepper:${s.unit}`, stepLabel, 'roll'); }
      this.vcPeriodState = { trades: s.trades, info: { label: s.label, title: s.title, from: s.from, unit: s.unit } };
      if (this.vcLive) {
        this.vcLive.draw();
        if (this.vcLive.moving) this.vcLive.replay();
      }
    };
    if (!opts.hideUnitTabs) {
      unitTabs = vkSwitch(top, PERIOD_UNITS.map(([u, label]) => [u, tx(label)]), s0.unit, (u) => {
        if (u !== this.unit) { this.unit = u; sync(); }
      }, { role: 'tablist' });
    }
    plugin.scopeSelect(top, items.map((x) => x.trade), groups, this.accountScope, (v) => { this.accountScope = v; sync(); }, { every: true });
    const step = top.createDiv({ cls: 'tvj-lq-stepper' });
    const move = (icon, label, n) => {
      const b = step.createEl('button', { cls: 'tvj-lq-icon-btn', attr: { 'aria-label': tx(label) } });
      setIcon(b, icon);
      b.addEventListener('click', () => {
        const d = new Date(`${this.date}T12:00:00`);
        if (this.unit === 'month') d.setMonth(d.getMonth() + n); else d.setDate(d.getDate() + n * (this.unit === 'week' ? 7 : 1));
        this.date = isoDay(d);
        sync();
      });
    };
    move('chevron-left', 'Older', -1);
    stepLabel = step.createSpan({ cls: 'tvj-lq-stepper-label', text: s0.title });
    labKeyed(`period-stepper:${s0.unit}`, stepLabel, 'roll');
    move('chevron-right', 'Newer', 1);
    PeriodCardModal.prototype.renderVisionPeriod.call(this, host, s0.trades, { label: s0.label, title: s0.title, from: s0.from, unit: s0.unit });
    return { sync, stateOf };
  }

  render() {
    const { contentEl } = this;
    contentEl.empty();
    if (this.stopPlay) this.stopPlay();
    const { moving } = this;
    moving.stop();
    const [, , heading] = PERIOD_UNITS.find(([u]) => u === this.unit);
    const headingEl = accentTitle(contentEl, 'h2', heading, undefined, 'first');
    this.mountVisionPeriod(contentEl, { headingEl });
  }

  onClose() {
    if (this.stopPlay) this.stopPlay();
    this.moving.stop();
    this.contentEl.empty();
  }
}
