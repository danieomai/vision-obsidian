// ---------- your profile as a share card ----------
// Your picture, @name and your line on a glass card over a dark liquid background, with a "Journal with me on Vision" pill.
// Copy it or save it to the vault. Opens from the Profile dialog and from the command "Share profile card".

/** a social handle as it is shown: "@name" for a username, or the address without its https:// */
function socialText(v) {
  const t = String(v || '').trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  return /[./]/.test(t) ? t : `@${t.replace(/^@/, '')}`;
}

class ShareStatsModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  async onOpen() {
    this.modalEl.addClass('tvj-profile-card-modal', 'tvj-flex-modal');
    this.moving = new MovingCard(this.plugin);
    this.render();
  }

  render() {
    const { contentEl } = this;
    contentEl.empty();
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    const plugin = this.plugin, s = plugin.settings;
    accentTitle(contentEl, 'h2', 'Share profile', undefined, 'first');
    const name = String(s.profileName || 'Trader').trim() || 'Trader';
    const css = window.getComputedStyle(document.body);
    const everyTrade = plugin.getTrades().map((x) => x.trade).filter(isCounted);
    this.period = this.period || 'all';
    const on = { ...PROFILE_SHOW_DEFAULTS, ...(s.profileShow || {}) };
    const funded = Object.entries(s.accountInfo || {}).filter(([, v]) => v && v.kind === 'funded' && !v.blown).length;
    const baseData = {
      name, tag: String(s.profileTag || '').trim(), cta: tx('Vision'), avatar: null,
      font: css.getPropertyValue('--tvj-font') || 'system-ui, sans-serif',
      up: (css.getPropertyValue('--tvj-up') || '#3ddc84').trim() || '#3ddc84', down: (css.getPropertyValue('--tvj-down') || '#f0616d').trim() || '#f0616d',
      bio: String(s.profileBio || '').trim(),
      socials: PROFILE_SOCIALS.filter(([key]) => String((s.profileSocials || {})[key] || '').trim()).map(([key, label]) => [label, s.profileSocials[key]]),
    };
    const buildProfile = () => {
      const period = this.period;
      const now = new Date(), bounds = period === 'all' ? null : periodBounds(this.period, everyTrade, now);
      const trades = filterPeriod(everyTrade, period, now);
      const st = computeStats(trades);
      const paid = sum((s.payouts || []).filter((x) => !bounds || (String(x.date || '') >= bounds.from && String(x.date || '') <= bounds.to)).map(payoutReceived));
      const rs = trades.map(rMultiple).filter((r) => r !== null && Number.isFinite(r));
      return { ...baseData, period, trades, bounds, st, paid, funded, on, totalR: rs.length ? sum(rs) : null, rules: rulesKeptStats(trades), useR: !!s.hideMoney, equity: periodFacts(trades, !!s.hideMoney).equity };
    };
    const data = buildProfile();
    let periodTabs = null;
    periodTabs = vkSwitch(contentEl, ['all', 'week', 'lastWeek', 'month', 'lastMonth', 'year'].map((key) => [key, tx(PERIODS[key])]), this.period, (key) => {
      if (key === this.period) return;
      this.period = key;
      if (this.vcLive) {
        this.vcProfileState = buildProfile();
        if (periodTabs && periodTabs.vkSet) periodTabs.vkSet(key);
        this.vcLive.draw();
        return;
      }
      rerender(this);
    }, { role: 'tablist', cls: 'vk-profile-periods' });
    this.vcProfileState = data;
    this.renderVisionProfile(contentEl, data);
  }

  onClose() {
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    this.contentEl.empty();
  }
}
