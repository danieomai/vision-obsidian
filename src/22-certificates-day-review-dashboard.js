// ---------- certificates ----------
// Certificates you were sent (funded accounts, payouts, passed evaluations) live in <journal folder>/Certificates as
// pictures or PDFs. The lobby shows the ones you ticked, in the order you ticked them (settings.certificates holds
// their paths); a PDF shows its first page.
/** A certificate's caption: its file name without the date it was added ("2026-10-16 50K Combine no.1"). */
const certTitle = (file) => String(file.basename || '').replace(/^\d{4}-\d{2}-\d{2} /, '');

/** The window that picks the certificates the lobby shows, and adds new ones. */
class CertificatesModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }
  onOpen() {
    this.modalEl.addClass('tvj-mcerts-modal');
    this.render();
  }
  render() {
    this.keepScroll(() => this.draw());
  }
  draw() {
    const { contentEl } = this, plugin = this.plugin;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Certificates', undefined, 'Certificates');
    const tools = contentEl.createDiv({ cls: 'tvj-options' });
    const input = tools.createEl('input', { attr: { type: 'file', multiple: 'true', accept: 'image/png,image/jpeg,image/webp,application/pdf,.pdf', hidden: 'true' } });
    input.addEventListener('change', async () => {
      if (input.files && input.files.length && await plugin.addCertificates(input.files, true)) this.render();
      input.value = '';
    });
    tools.createEl('button', { text: 'Add certificates', cls: 'mod-cta' }).addEventListener('click', () => input.click());
    const all = plugin.certificateFiles();
    if (!all.length) {
      contentEl.createDiv({ cls: 'tvj-mcerts-none tvj-muted', text: 'No certificates yet. Add the ones your prop firms sent you.' });
    } else {
      const order = plugin.shownCertificates().map((f) => f.path);
      const grid = contentEl.createDiv({ cls: 'tvj-mcerts tvj-mcerts-pick' });
      for (const file of all) {
        const at = order.indexOf(file.path);
        const tile = grid.createDiv({ cls: `tvj-mcert ${at >= 0 ? 'is-on' : ''}`, attr: { role: 'button', tabindex: '0', 'aria-pressed': String(at >= 0), 'aria-label': `${at >= 0 ? 'Hide' : 'Show'} ${certTitle(file)}` } });
        plugin.certificateThumb(tile.createDiv({ cls: 'tvj-mcert-frame' }), file);
        if (at >= 0) tile.createSpan({ cls: 'tvj-mcert-badge', text: String(at + 1) });
        tile.createDiv({ cls: 'tvj-mcert-name', text: certTitle(file) });
        tile.addEventListener('click', async () => { await plugin.setCertificateShown(file.path, at < 0); rerender(this); });
        pressOnKey(tile);
      }
    }
    contentEl.createDiv({ cls: 'tvj-options' }).createEl('button', { text: 'Done' }).addEventListener('click', () => this.close());
  }
  onClose() {
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    this.contentEl.empty();
  }
}

/** A chart from a day review, large. */
class ShotModal extends ThemedModal {
  constructor(app, file, label) {
    super(app);
    this.file = file;
    this.label = label;
  }
  onOpen() {
    this.modalEl.addClass('tvj-shot-modal');
    this.modalEl.addClass('tvj-cert-modal'); // a picture opens at full width, not in the narrow drawer
    accentTitle(this.contentEl, 'h2', this.label);
    this.contentEl.createEl('img', { cls: 'tvj-shot-large', attr: { src: this.app.vault.getResourcePath(this.file), alt: this.label } });
    this.contentEl.createEl('button', { text: 'Open in a tab' }).addEventListener('click', () => { this.close(); this.app.workspace.getLeaf('tab').openFile(this.file); });
  }
  onClose() {
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    this.contentEl.empty();
  }
}

/** A day from the P&L calendar: its numbers and trades, your thesis and notes on each trade, and the day's own review
 *  — all editable here and saved as you type — then Share turns it into the review card. */
class DayReviewModal extends ThemedModal {
  /** `tab`: 'plan' (bias, charts, what you expect) or 'review' (what happened, the trades, the questions). */
  constructor(app, plugin, date, scope, tab) {
    super(app);
    this.plugin = plugin;
    this.date = date;
    this.accountScope = scope || homeScope(plugin);
    this.tab = tab === 'plan' ? 'plan' : 'review';
    this.answers = {};
    this.notes = new Map(); // trade id -> { thesis, notes } being edited
    this.editing = new Set(); // trade ids with their notes open
    this.stood = new Map(); // key -> { text }: what the note held when it was read here (writeKept)
    this.pending = new Map(); // what is waiting to be saved: key -> { timer, fn }
    this.shots = new Map(); // chart slot -> image file
    this.slot = ''; // the chart slot a paste goes to
    this.addingIn = ''; // the row whose "+ Timeframe" tile is being typed into
  }
  async onOpen() {
    this.modalEl.addClass('tvj-day-modal');
    // what could not be written the last time is shown again
    const waiting = [['anticipation', 'Anticipation'], ['happened', 'happened'], ['bias', 'bias'], ['outcome', 'outcome'], ...DAY_QUESTIONS.map((q) => [`day:${q}`, q])]
      .map(([key, field]) => [field, this.plugin.keptText(this.keptKey(key))]).filter(([, text]) => text !== undefined);
    const note = await this.plugin.readDayReview(this.date, this.accountScope);
    for (const [key, field] of [['anticipation', 'Anticipation'], ['happened', 'happened'], ...DAY_QUESTIONS.map((q) => [`day:${q}`, q])]) this.stood.set(key, { text: note[field] || '' });
    this.answers = { ...note, ...Object.fromEntries(waiting) };
    this.shots = this.plugin.dayShots(this.date, this.accountScope);
    this.tvPlan = this.plugin.dayTvPlan(this.date, this.accountScope);
    // ⌘V anywhere in the dialog (outside a text box) puts a picture into the chart slot you clicked last
    this.modalEl.addEventListener('paste', (e) => {
      const t = e.target;
      if (!this.slot || (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT'))) return;
      this.pasteInto(this.slot, e);
    });
    this.render();
  }
  async pasteInto(key, e) {
    try {
      const got = await imageFromPaste(e);
      if (!got) return;
      if (e.preventDefault) e.preventDefault();
      await this.putShot(key, got.data, got.ext);
    } catch (err) {
      notify(`Could not get that picture: ${err.message}`);
    }
  }
  async putShot(key, data, ext) {
    await this.plugin.saveDayShot(this.date, key, data, ext, this.accountScope);
    this.shots = this.plugin.dayShots(this.date, this.accountScope);
    this.render();
  }
  /** A row of chart slots, one per timeframe, then "+ Timeframe" to add one. */
  shotRow(parent, group, tfs) {
    const row = parent.createDiv({ cls: 'tvj-shots' });
    for (const tf of tfs) this.shotSlot(row, shotKey(group, tf), tf);
    this.addSlot(row, group);
  }
  /** The last tile of a row: click it, type a timeframe (W1, H4, 5m, Weekly…) and press Enter. */
  addSlot(row, group) {
    const slot = row.createDiv({ cls: 'tvj-shot tvj-shot-add' });
    slot.createDiv({ cls: 'tvj-shot-label', text: '\u00a0' });
    const frame = slot.createDiv({ cls: 'tvj-shot-frame is-add' });
    if (this.addingIn !== group) {
      frame.createDiv({ cls: 'tvj-shot-plus', text: '+' });
      frame.createDiv({ cls: 'tvj-shot-empty', text: 'Timeframe' });
      frame.addEventListener('click', () => { this.addingIn = group; rerender(this); });
      return;
    }
    const input = frame.createEl('input', { cls: 'tvj-shot-tf-input', attr: { type: 'text', maxlength: '12', placeholder: 'W1, H4, 5m…', 'aria-label': 'New timeframe' } });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); this.addTimeframe(input.value); }
    });
    input.addEventListener('blur', () => { window.setTimeout(() => { if (this.addingIn === group && !input.value.trim()) { this.addingIn = ''; this.render(); } }, 150); });
    window.setTimeout(() => input.focus(), 0);
  }
  async addTimeframe(raw) {
    const label = String(raw || '').trim().slice(0, 12);
    if (!label || !tfSlug(label)) return;
    const settings = this.plugin.settings;
    const mine = Array.isArray(settings.dayTimeframes) ? [...settings.dayTimeframes] : [...DAY_TIMEFRAMES];
    if (mine.some((tf) => tfSlug(tf) === tfSlug(label))) { notify(`${label} is already there.`); return; }
    settings.dayTimeframes = [...mine, label];
    await this.plugin.saveData(settings);
    this.addingIn = '';
    this.render();
  }
  async removeTimeframe(tf) {
    const settings = this.plugin.settings;
    const mine = Array.isArray(settings.dayTimeframes) ? settings.dayTimeframes : DAY_TIMEFRAMES;
    settings.dayTimeframes = mine.filter((x) => tfSlug(x) !== tfSlug(tf));
    await this.plugin.saveData(settings);
    this.render();
  }
  /** One chart slot: paste (⌘V), drop or choose an image; click a chart to see it large. */
  shotSlot(parent, key, label) {
    const file = this.shots.get(key);
    const slot = parent.createDiv({ cls: 'tvj-shot' });
    const head = slot.createDiv({ cls: 'tvj-shot-label' });
    head.createSpan({ text: label });
    // a timeframe can go when this day has no chart in it (a chart keeps its timeframe on screen)
    if (!['bullish', 'bearish', 'actual'].some((g) => this.shots.has(shotKey(g, label)))) {
      head.createEl('button', { cls: 'tvj-tf-remove', text: '×', attr: { 'aria-label': `Remove the ${label} timeframe` } }).addEventListener('click', () => this.removeTimeframe(label));
    }
    const frame = slot.createDiv({ cls: `tvj-shot-frame ${file ? 'has-image' : ''} ${this.slot === key ? 'is-armed' : ''}`, attr: { tabindex: '0', 'aria-label': `${label} chart` } });
    if (file) {
      frame.createEl('img', { attr: { src: this.app.vault.getResourcePath(file), alt: label } });
      frame.createEl('button', { cls: 'tvj-shot-remove', text: '×', attr: { 'aria-label': 'Remove this chart' } }).addEventListener('click', async (e) => {
        e.stopPropagation();
        await this.plugin.removeDayShot(this.date, key, this.accountScope);
        this.shots = this.plugin.dayShots(this.date, this.accountScope);
        this.render();
      });
    } else {
      frame.createDiv({ cls: 'tvj-shot-empty', text: this.app.isMobile ? tx('Add a picture') : Platform.isMacOS ? 'Paste ⌘V or drop' : 'Paste Ctrl+V or drop' });
      frame.createEl('button', { cls: 'tvj-link tvj-shot-pick', text: 'Choose' }).addEventListener('click', (e) => {
        e.stopPropagation();
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.addEventListener('change', async () => { const f = input.files && input.files[0]; if (f) await this.putShot(key, await f.arrayBuffer(), extOfType(f.type) || 'png'); });
        input.click();
      });
    }
    frame.addEventListener('click', () => {
      if (file) { new ShotModal(this.app, file, label).open(); return; }
      this.slot = key;
      frame.focus();
      for (const el of this.contentEl.querySelectorAll('.tvj-shot-frame.is-armed')) el.removeClass('is-armed');
      frame.addClass('is-armed');
    });
    frame.addEventListener('focus', () => { this.slot = key; });
    frame.addEventListener('dragover', (e) => { e.preventDefault(); frame.addClass('is-drop'); });
    frame.addEventListener('dragleave', () => frame.removeClass('is-drop'));
    frame.addEventListener('drop', async (e) => {
      e.preventDefault();
      frame.removeClass('is-drop');
      const f = [...((e.dataTransfer && e.dataTransfer.files) || [])].find((x) => /^image\//.test(x.type));
      if (f) await this.putShot(key, await f.arrayBuffer(), extOfType(f.type) || 'png');
    });
  }
  /** A row of choice buttons; clicking the chosen one again clears it. */
  pills(parent, options, value, onPick) {
    let at = value;
    const tabs = vkTabs(parent, options.map(([key, label]) => [key, tx(label)]), at, (key) => { at = at === key ? '' : key; vkTabsSet(tabs, at); onPick(at); }, { again: true, cls: 'vk-day-pick' });
  }
  /** Before the session: the two scenarios with their charts, then what you anticipate and your bias. */
  renderForecast(root) {
    const plugin = this.plugin;
    // the plan form first, the chart prediction underneath as an optional part
    let host = root;
    this.renderLqPlan(root);
    host = root.createEl('details', { cls: 'tvj-lq-plan-more' });
    host.createEl('summary', { text: tx('Chart prediction, optional') });
    const box = host.createDiv({ cls: 'tvj-card tvj-day-forecast' });
    const head = box.createDiv({ cls: 'tvj-card-head' });
    head.createDiv({ cls: 'tvj-card-title', text: 'Prediction' });
    head.createDiv({ cls: 'tvj-muted', text: 'Before the session' });
    const tfs = dayTimeframes(plugin.settings, this.shots);
    for (const [key, label] of DAY_SCENARIOS) {
      box.createDiv({ cls: `tvj-scn is-${key}`, text: label });
      this.shotRow(box, key, tfs);
    }
    this.renderTrueVision(box);
    const plan = box.createDiv({ cls: 'tvj-day-plan' });
    plan.createDiv({ cls: 'tvj-day-q', text: 'Anticipation' });
    const area = plan.createEl('textarea', { cls: 'tvj-textarea', attr: { rows: '4', placeholder: tx('- SMT high with ES on Daily + 4H\n- want a retrace to EQ after news, or a retest of the CISD before the dump\n→ leaning bearish because…') } });
    area.value = this.answers.Anticipation || '';
    area.addEventListener('input', () => { this.answers.Anticipation = area.value; this.later('anticipation', area.value, (text, meet) => plugin.writeDaySection(this.date, 'Anticipation', text, this.accountScope, meet)); });
    area.addEventListener('blur', () => this.flush());
    plan.createDiv({ cls: 'tvj-day-q', text: 'Bias' });
    this.pills(plan, DAY_BIASES, this.answers.bias, async (v) => { this.answers.bias = v; await this.keepField('bias', v); });
  }
  /** The day's TrueVision plan: its levels on NQ, high to low, and a button that loads (or reloads) it. */
  renderTrueVision(parent) {
    const plugin = this.plugin, tv = this.tvPlan;
    const box = parent.createDiv({ cls: 'tvj-day-plan tvj-tv' });
    const head = box.createDiv({ cls: 'tvj-tv-head' });
    head.createDiv({ cls: 'tvj-day-q', text: 'TrueVision levels' });
    const load = head.createEl('button', { cls: 'tvj-link', text: tv ? 'Reload' : 'Load TrueVision' });
    load.addEventListener('click', async () => {
      load.disabled = true;
      load.setText(tx('Loading…'));
      try {
        this.tvPlan = await plugin.loadTrueVisionPlan(this.date, this.accountScope);
        notify(this.tvPlan.ratio ? 'TrueVision plan loaded.' : `No ${this.tvPlan.future || 'future'} price for that minute: levels on ${this.tvPlan.ticker} only.`);
      } catch (e) {
        notify(e.message);
      }
      this.render();
    });
    if (!tv) {
      box.createDiv({ cls: 'tvj-muted', text: plugin.settings.tvUrl && plugin.settings.tvKey ? 'Loads the trade plan TrueVision sent for this day, with its levels on NQ.' : 'Add the TrueVision server and key in Settings.' });
      return;
    }
    this.tvLevelRows(box, tv, tv.levels);
  }
  /** The plan's levels, one row each: name, price on the future, price on the ETF, and (in the review) the trades
   *  entered at it. */
  tvLevelRows(parent, tv, levels) {
    const list = parent.createDiv({ cls: 'tvj-tv-levels' });
    for (const l of levels) {
      const row = list.createDiv({ cls: `tvj-tv-level is-${l.kind}${l.trades ? ' is-traded' : ''}` });
      row.createSpan({ cls: 'tvj-tv-name', text: l.name });
      row.createSpan({ cls: 'tvj-tv-price', text: l.future != null ? Number(l.future).toFixed(2) : String(l.etf) });
      row.createSpan({ cls: 'tvj-muted', text: l.trades ? tx(l.trades === 1 ? '1 trade' : `${l.trades} trades`) : `${tv.ticker} ${l.etf}` });
    }
  }
  /** In the review: the day's plan levels beside its trades, and how many trades were entered at one. Nothing
   *  when the day has no levels on the future. */
  renderTvReview(root, trades) {
    const tv = this.tvPlan, sum = tvDaySummary(trades, tv);
    if (!sum) return;
    const box = root.createDiv({ cls: 'tvj-card tvj-tv' });
    const head = box.createDiv({ cls: 'tvj-card-head' });
    head.createDiv({ cls: 'tvj-card-title', text: 'TrueVision levels' });
    if (sum.of) head.createSpan({ cls: `tvj-status ${sum.at ? 'is-ready' : ''}`, text: tx(`${sum.at} of ${sum.of} trades at a TrueVision level`) });
    else head.createDiv({ cls: 'tvj-muted', text: tx(`No ${tv.future} trades this day.`) });
    this.tvLevelRows(box, tv, sum.levels);
  }
  /** After the session: what the day did, its charts and what you saw. */
  renderOutcome(root) {
    const plugin = this.plugin;
    const box = root.createDiv({ cls: 'tvj-card tvj-day-outcome' });
    const head = box.createDiv({ cls: 'tvj-card-head' });
    head.createDiv({ cls: 'tvj-card-title', text: 'What actually happened' });
    // the line beside the title says whether the forecast played out; it changes in place when the outcome does
    const verdict = head.createDiv({ cls: 'tvj-day-verdict' });
    const say = () => {
      const b = this.answers.bias, o = this.answers.outcome;
      verdict.empty();
      if (b && b !== 'neutral' && o) verdict.createSpan({ cls: `tvj-status ${b === o ? 'is-ready' : 'is-breached'}`, text: tx(b === o ? 'Forecast played out' : 'Forecast did not play out') });
      else verdict.createDiv({ cls: 'tvj-muted', text: tx('After the session') });
    };
    say();
    this.pills(box, DAY_OUTCOMES, this.answers.outcome, async (v) => { this.answers.outcome = v; say(); await this.keepField('outcome', v); });
    this.shotRow(box, 'actual', dayTimeframes(plugin.settings, this.shots));
    const area = box.createEl('textarea', { cls: 'tvj-textarea', attr: { rows: '3', placeholder: tx('What the market did, and how it compared with the plan.') } });
    area.value = this.answers.happened || '';
    area.addEventListener('input', () => { this.answers.happened = area.value; this.later('happened', area.value, (text, meet) => plugin.writeDayHappened(this.date, text, this.accountScope, meet)); });
    area.addEventListener('blur', () => this.flush());
  }
  /** The name a text of this day is kept under when it cannot be written; a trade's text has its own ("trade:<id>:Notes"). */
  keptKey(key) { return key.startsWith('trade:') ? key : `${this.plugin.dayReviewPath(this.date, this.accountScope)}|${key}`; }
  /** What the note holds under `key` now. */
  async keptNow(key) {
    const [, id, heading] = /^trade:(.*):(.+)$/.exec(key) || [];
    if (!heading) return (await this.plugin.readDayReview(this.date, this.accountScope))[key === 'anticipation' ? 'Anticipation' : key.replace(/^day:/, '')] || '';
    const item = this.plugin.getTrades(null, true).find((x) => x.trade.id === id);
    return item ? daySections(await this.app.vault.read(item.file))[heading] || '' : '';
  }
  /** Where a kept text of this window goes, in plain data (keptWriter). */
  keptHow(key) { const [, id, heading] = /^trade:(.*):(.+)$/.exec(key) || []; return heading ? { kind: 'trade', id, heading } : { kind: 'day', date: this.date, scope: this.accountScope, key }; }
  /** Bias and outcome: one choice in the note's properties. */
  keepField(key, value) { return this.plugin.writeKept(this.keptKey(key), value, (meet) => this.plugin.writeDayField(this.date, key, value, this.accountScope, meet), () => this.keptNow(key), this.keptHow(key)); }
  /** Saves `text` a little after typing stops (or at once with flush). */
  later(key, text, write) {
    const old = this.pending.get(key);
    if (old) window.clearTimeout(old.timer);
    const fn = () => this.plugin.writeKept(this.keptKey(key), text, (meet) => write(text, meet), () => this.keptNow(key), this.keptHow(key), this.stood.get(key));
    const timer = window.setTimeout(() => { this.pending.delete(key); fn(); }, 700);
    this.pending.set(key, { timer, fn });
  }
  async flush() {
    const all = [...this.pending.values()];
    this.pending.clear();
    for (const x of all) { window.clearTimeout(x.timer); await x.fn(); }
  }
  async share() {
    await this.flush();
    new ReviewCardModal(this.app, this.plugin, this.accountScope, { date: this.date, range: 'day' }).open();
  }
  render() {
    this.keepScroll(() => this.draw());
  }
  draw() {
    const { contentEl } = this;
    const plugin = this.plugin;
    contentEl.empty();
    const groups = parseGroups(plugin.settings.groups);
    const items = plugin.getTrades();
    const scoped = new Set(filterScope(items.map((x) => x.trade), this.accountScope, groups));
    const day = items.filter((x) => scoped.has(x.trade) && x.trade.date === this.date).sort((a, b) => byTime(a.trade, b.trade));

    const head = contentEl.createDiv({ cls: 'tvj-day-head' });
    const when = dayAt(this.date).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const monthName = dayAt(this.date).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'long' });
    accentTitle(head, 'h2', when.charAt(0).toUpperCase() + when.slice(1), undefined, monthName);
    head.addClass('vk-modal-head');
    vkButton(head, tx('Share'), () => this.share(), { kind: 'quiet', icon: 'share-2', cls: 'tvj-day-share-vk', aria: tx('Share as a review card') });
    const scopeName = tx(scopeLabel(this.accountScope));
    const own = plugin.dayOwner(this.accountScope);
    const only = own ? ` · ${tx(own.kind === 'group' ? 'Day notes for this group only' : 'Day notes for this account only')}` : '';
    contentEl.createDiv({ cls: 'tvj-muted tvj-day-sub', text: `${scopeName} · ${tx('Week')} ${isoWeek(this.date)}${only}` });
    // that day's news, from the economic calendar kept this week (the lobby's filters)
    const cal = plugin.settings.calendarCache;
    if (cal && Array.isArray(cal.events)) {
      const set = plugin.settings;
      const news = calendarDays(cal.events, { currency: typeof set.calendarCurrency === 'string' ? set.calendarCurrency : 'USD', impacts: Array.isArray(set.calendarImpacts) ? set.calendarImpacts : ['High', 'Medium'], now: new Date(`${this.date}T00:00:00`) })
        .find((d) => d.day === this.date);
      if (news) {
        const row = contentEl.createDiv({ cls: 'tvj-day-news' });
        for (const e of news.events) {
          const d = new Date(e.at);
          const chip = row.createSpan({ cls: 'tvj-day-news-item' });
          chip.createSpan({ cls: `tvj-impact is-${e.impact.toLowerCase()}` });
          chip.createSpan({ text: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${e.country} ${e.title}` });
        }
      }
    }
    // All accounts keeps its own note; the accounts and groups that wrote one for this day are a click away
    const elsewhere = dayOwnerOf(this.accountScope) ? [] : plugin.dayNotesOn(this.date);
    if (elsewhere.length) {
      const row = contentEl.createDiv({ cls: 'tvj-options tvj-day-elsewhere' });
      row.createSpan({ cls: 'tvj-muted', text: tx('Day notes on') });
      for (const o of elsewhere) {
        const openOwner = async () => {
          await this.flush();
          this.close();
          new DayReviewModal(this.app, plugin, this.date, `${o.kind}:${o.name}`, this.tab).open();
        };
        vkPick(row, o.name, openOwner);
      }
    }
    // the plan and the review are two tabs: writing one never touches the other
    const goDayTab = async (key) => { if (this.tab === key) return; await this.flush(); this.tab = key; this.redraw(() => { this.render(); stepIn(this); }); };
    vkTabs(contentEl, [['plan', tx('Plan'), 'sun'], ['review', tx('Review'), 'moon']], this.tab, goDayTab, { cls: 'vk-day-tabs' });
    if (this.tab === 'plan') {
      this.renderForecast(contentEl);
      const actions = contentEl.createDiv({ cls: 'tvj-options tvj-day-actions' });
      actions.createEl('button', { text: 'Review the day', cls: 'mod-cta' }).addEventListener('click', async () => { await this.flush(); await this.savePlanIfChanged(); this.tab = 'review'; this.redraw(() => this.render()); });
      actions.createEl('button', { text: 'Done' }).addEventListener('click', async () => { await this.savePlanIfChanged(); this.close(); });
      return;
    }
    if (day.length) this.renderDayHero(contentEl, day.map((x) => x.trade)); // the result leads the review
    this.renderOutcome(contentEl);

    if (!day.length) contentEl.createEl('p', { cls: 'tvj-muted', text: 'No trades on this day. You can still write how it went.' });
    else {

      const list = contentEl.createDiv({ cls: 'tvj-card tvj-day-trades' });
      list.createDiv({ cls: 'tvj-card-title', text: 'Trades' });
      for (const x of day) this.tradeRow(list, x);
    }
    this.renderTvReview(contentEl, day.map((x) => x.trade));

    const review = contentEl.createDiv({ cls: 'tvj-card tvj-day-review' });
    review.createDiv({ cls: 'tvj-card-title', text: 'Day review' });
    for (const q of DAY_QUESTIONS) {
      vkEmphasise(review.createDiv({ cls: 'tvj-day-q' }), tx(q), q === DAY_QUESTIONS[0] ? ['well', 'tốt'] : q === DAY_QUESTIONS[1] ? ['improve', 'cải thiện'] : []);
      const area = review.createEl('textarea', { cls: 'tvj-textarea tvj-day-a', attr: { rows: '3', placeholder: tx('Write it the way you would say it to yourself.') } });
      area.value = this.answers[q] || '';
      const key = `day:${q}`;
      area.addEventListener('input', () => { this.answers[q] = area.value; this.later(key, area.value, (text, meet) => plugin.writeDayAnswer(this.date, q, text, this.accountScope, meet)); });
      area.addEventListener('blur', () => this.flush());
    }
    const actions = contentEl.createDiv({ cls: 'tvj-options tvj-day-actions' });
    // Share lives once, in the header; the bottom row is just Done
    actions.createEl('button', { text: 'Done', cls: 'mod-cta' }).addEventListener('click', async () => { await this.savePlanIfChanged(); this.close(); });
  }

  /** Vision: the day's result as the cards show it: one thin numeral (R when Hide P&L is on) with its accent word, then glass
   *  tiles for rules kept, mistakes, win rate and trades. Money honours the break-even range and the Money colours. */
  renderDayHero(root, trades) {
    const useR = !!this.plugin.settings.hideMoney;
    const facts = periodFacts(trades, useR);
    const outcome = useR ? (facts.total > 0 ? 'win' : facts.total < 0 ? 'loss' : 'even') : vcOutcome(facts.total);
    const rules = rulesKeptStats(trades);
    const mistakes = trades.reduce((n, t) => n + (t.mistakes || []).length, 0);
    const box = root.createDiv({ cls: `tvj-dayhero is-${outcome}` });
    box.createDiv({ cls: 'tvj-dayhero-label', text: `${tx('Day result')} · ${trades.length} ${tx(trades.length === 1 ? 'trade' : 'trades')}` });
    const line = box.createDiv({ cls: 'tvj-dayhero-line' });
    fitValue(line.createDiv({ cls: 'tvj-dayhero-num', text: useR ? vcSignedR(facts.total) : vcSignedMoney(facts.total) }));
    line.createSpan({ cls: 'tvj-dayhero-word', text: tx(VC_WORD[outcome]) });
    const grid = box.createDiv({ cls: 'tvj-dayhero-facts' });
    for (const [label, value] of [
      ['Rules kept', rules.total ? `${rules.kept} / ${rules.total}` : '—'],
      ['Mistakes', mistakes ? String(mistakes) : tx('None')],
      ['Win rate', `${Math.round(facts.winRate)}%`],
      ['Trades', `${facts.count}`],
    ]) {
      const cell = grid.createDiv({ cls: 'tvj-dayhero-fact' });
      cell.createDiv({ cls: 'tvj-dayhero-fact-label', text: tx(label) });
      cell.createDiv({ cls: 'tvj-dayhero-fact-value', text: value });
    }
  }
  /** One trade of the day: time, symbol, side, size, result, its review, and its thesis and notes to edit. */
  tradeRow(list, x) {
    const t = x.trade, plugin = this.plugin;
    const box = list.createDiv({ cls: 'tvj-day-trade' });
    const row = box.createDiv({ cls: 'tvj-row tvj-pick' });
    const left = row.createSpan({ cls: 'tvj-day-trade-main' });
    left.createSpan({ cls: 'tvj-muted', text: `${t.time} ` });
    left.createSpan({ text: `${t.symbol} ` });
    left.createSpan({ cls: `tvj-side ${t.direction === 'long' ? 'is-long' : 'is-short'}`, text: t.direction });
    left.createSpan({ cls: 'tvj-muted', text: ` ${t.pnlOnly ? '' : sizeText(t)}${(t.entries || []).length > 1 ? ` · ${t.entries.length} entries` : ''}${(t.exits || []).length > 1 ? ` · ${t.exits.length} exits` : ''}` });
    // where it was taken against the day's TrueVision levels (what its note records)
    if (tvOnFuture(t, this.tvPlan)) {
      const mark = tvTradeMark(t, this.tvPlan, LANG);
      left.createSpan({ cls: `tvj-tv-mark ${mark && mark.tvEntry ? 'is-at' : 'tvj-muted'}`, text: ` · ${mark ? [mark.tvEntry, mark.tvExit].filter(Boolean).join(', ') : tx('no TrueVision level near')}` });
    }
    const right = row.createSpan({ cls: 'tvj-day-trade-side' });
    const r = rMultiple(t);
    right.createSpan({ cls: 'tvj-money tvj-day-pnl', text: `${money(Math.round(netPnl(t) * 100) / 100)}${r === null ? '' : ` · ${rLabel(r)}`}` });
    const open = this.editing.has(t.id);
    right.createEl('button', { text: tx('Share'), cls: 'tvj-day-notes-btn' }).addEventListener('click', (e) => {
      e.stopPropagation();
      new TradeCardModal(this.app, plugin, x).open();
    });
    right.createEl('button', { text: open ? 'Hide notes' : 'Notes', cls: 'tvj-day-notes-btn' }).addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.flush();
      if (open) this.editing.delete(t.id);
      else {
        if (!this.notes.has(t.id)) { const kept = (heading, text) => { const typed = plugin.keptText(`trade:${t.id}:${heading}`); return typed === undefined ? text : typed; }, s = noteSections(await this.app.vault.read(x.file)); this.stood.set(`trade:${t.id}:Thesis`, { text: s.thesis }); this.stood.set(`trade:${t.id}:Notes`, { text: s.notes }); this.notes.set(t.id, { thesis: kept('Thesis', s.thesis), notes: kept('Notes', s.notes) }); }
        this.editing.add(t.id);
      }
      this.render();
    });
    if (t.reviewed) right.createSpan({ cls: 'tvj-done', text: '✓', attr: { 'aria-label': 'Reviewed' } });
    else right.createEl('button', { text: 'Review' }).addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.flush();
      const modal = new ReviewModal(this.app, plugin, x);
      const closed = modal.onClose.bind(modal);
      modal.onClose = () => { closed(); window.setTimeout(() => this.render(), 300); }; // the note's cache catches up first
      modal.open();
    });
    row.addEventListener('click', async () => { await this.flush(); this.close(); plugin.openInSide(x.file); });
    if (!open) return;
    const n = this.notes.get(t.id);
    const editor = box.createDiv({ cls: 'tvj-day-editor' });
    for (const [heading, key] of [['Thesis', 'thesis'], ['Notes', 'notes']]) {
      editor.createDiv({ cls: 'tvj-day-q', text: heading });
      const area = editor.createEl('textarea', { cls: 'tvj-textarea', attr: { rows: '2' } });
      area.value = n[key] || '';
      area.addEventListener('input', () => { n[key] = area.value; this.later(`trade:${t.id}:${heading}`, area.value, (text, meet) => plugin.writeTradeSection(x.file, heading, text, meet)); });
      area.addEventListener('blur', () => this.flush());
    }
  }
  onClose() {
    this.flush().then(() => this.plugin.retryKept());
    this.contentEl.empty();
  }
}

class ReviewCardModal extends ThemedModal {
  /** opts: { date, range } to open on one day (from the day review); otherwise it starts on the latest day. */
  constructor(app, plugin, scope, opts = {}) {
    super(app);
    this.plugin = plugin;
    this.accountScope = scope || homeScope(plugin);
    this.range = opts.range || 'day';
    this.date = opts.date || '';
    this.fixedDate = opts.date || '';
    this.notes = new Map();
    this.moving = new MovingCard(plugin);
  }

  onOpen() {
    this.modalEl.addClass('tvj-flex-modal');
    this.modalEl.addClass('tvj-report-modal');
    this.render();
  }

  async render() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Review card', undefined, 'first');
    const groups = parseGroups(this.plugin.settings.groups);
    const items = this.plugin.getTrades();
    const scoped = new Set(filterScope(items.map((x) => x.trade), this.accountScope, groups));
    const mine = items.filter((x) => scoped.has(x.trade));
    const days = [...new Set([...mine.map((x) => x.trade.date), ...(this.fixedDate ? [this.fixedDate] : [])])].sort().reverse();
    if (!days.length) {
      contentEl.createEl('p', { cls: 'tvj-muted', text: 'No trades to review yet.' });
      return;
    }
    if (!days.includes(this.date)) this.date = days[0];

    contentEl.addClass('tvj-lq-report');
    const controls = contentEl.createDiv({ cls: 'tvj-options' });
    // the scope, period switch, and day stepper update the card in place without rebuilding the modal
    let rangeTabs = null, stepLabel = null, prevBtn = null, nextBtn = null;
    const syncReview = async () => {
      const scopedNow = new Set(filterScope(items.map((x) => x.trade), this.accountScope, groups));
      const mineNow = items.filter((x) => scopedNow.has(x.trade));
      const daysNow = [...new Set([...mineNow.map((x) => x.trade.date), ...(this.fixedDate ? [this.fixedDate] : [])])].sort().reverse();
      if (daysNow.length && !daysNow.includes(this.date)) this.date = daysNow[0];
      const idxNow = daysNow.indexOf(this.date);
      if (rangeTabs && rangeTabs.vkSet) rangeTabs.vkSet(this.range);
      if (stepLabel) {
        stepLabel.setText(new Date(`${this.date}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }));
        labKeyed('day-stepper', stepLabel, 'roll');
      }
      if (prevBtn) prevBtn.disabled = !daysNow[idxNow + 1];
      if (nextBtn) nextBtn.disabled = idxNow <= 0;
      const tradesNow = reportTrades(mineNow.map((x) => x.trade), this.date, this.range);
      const day = this.range === 'day' ? await this.plugin.readDayReview(this.date, this.accountScope) : null;
      this.vcReviewTrades = tradesNow;
      this.vcReviewWords = day && day.happened ? String(day.happened).replace(/\s+/g, ' ').trim() : '';
      if (this.vcLive) this.vcLive.draw();
    };
    this.plugin.scopeSelect(controls, items.map((x) => x.trade), groups, this.accountScope, (v) => { this.accountScope = v; syncReview(); }, { every: true });
    rangeTabs = vkTabs(controls, [['day', tx('Day')], ['week', tx('Week')], ['month', tx('Month')]], this.range, (id) => { this.range = id; syncReview(); });
    const idx = days.indexOf(this.date);
    const step = controls.createDiv({ cls: 'tvj-lq-stepper' });
    const nav = (icon, label, dir) => {
      const b = step.createEl('button', { cls: 'tvj-lq-icon-btn', attr: { 'aria-label': tx(label) } });
      setIcon(b, icon);
      b.addEventListener('click', () => {
        const scopedNow = new Set(filterScope(items.map((x) => x.trade), this.accountScope, groups));
        const daysNow = [...new Set([...items.filter((x) => scopedNow.has(x.trade)).map((x) => x.trade.date), ...(this.fixedDate ? [this.fixedDate] : [])])].sort().reverse();
        const to = daysNow[daysNow.indexOf(this.date) + dir];
        if (to) { this.date = to; syncReview(); }
      });
      return b;
    };
    prevBtn = nav('chevron-left', 'Older', 1);
    prevBtn.disabled = !days[idx + 1];
    stepLabel = step.createSpan({ cls: 'tvj-lq-stepper-label', text: new Date(`${this.date}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) });
    labKeyed('day-stepper', stepLabel, 'roll');
    nextBtn = nav('chevron-right', 'Newer', -1);
    nextBtn.disabled = idx <= 0;

    const trades = reportTrades(mine.map((x) => x.trade), this.date, this.range);
    return this.renderVisionReview(contentEl, mine, trades);
  }

  onClose() {
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    this.contentEl.empty();
  }
}

/** How long a trade lasted, in words short enough for a card: 45s, 12m, 1h 05m. */
function shortDuration(seconds) {
  if (!(seconds > 0)) return '—';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
  return `${Math.floor(minutes / 1440)}d ${Math.floor((minutes % 1440) / 60)}h`; // held overnight or longer
}

/** P&L card of one trade: the same card as the flex card, about a single trade. */
/** What a card dialog needs when its background is a video: playing it under the card, its sound, and saving
 *  the moving card as a short video. One per dialog; stop() when the dialog redraws or closes. */
class MovingCard {
  constructor(plugin) {
    this.plugin = plugin;
    this.sound = false;
  }

  /** Plays `video`, calling `draw` for each new frame, and adds the Sound and Save video buttons to `actions`
   *  (or puts Sound into `render.soundEl` when provided so the stage keeps audio toggle out of the footer). */
  start(canvas, video, draw, actions, title, render) {
    this.stop();
    this.video = video;
    this.render = render || null; // { file, overlay(canvas), crop, range, soundEl, saveEl }: ffmpeg/crop/trim support
    video.muted = true; // a video may only start by itself when it is silent
    const clip = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      const r = this.render && this.render.range;
      const start = r && Number.isFinite(r.start) ? Math.max(0, Math.min(dur, r.start)) : 0;
      const end = r && Number.isFinite(r.end) && r.end > start + 0.2 ? Math.min(dur, r.end) : dur;
      return { start, end, len: end > start ? end - start : dur };
    };
    const { start, end } = clip();
    if (start > 0.01) { try { video.currentTime = start; } catch { /* not loaded far enough yet */ } }
    this.onLoop = () => {
      const c = clip();
      if (c.end > 0 && (video.currentTime >= c.end - 0.04 || video.currentTime < c.start - 0.08)) {
        try { video.currentTime = c.start; } catch { /* not loaded far enough yet */ }
      }
    };
    if (end > 0 && (start > 0.01 || (Number.isFinite(video.duration) && end < video.duration - 0.05))) {
      video.addEventListener('timeupdate', this.onLoop);
    }
    this.halt = playWhileSeen(canvas, video, draw);
    const soundHost = (render && render.soundEl) || actions;
    if (soundHost) this.soundButton(soundHost, (on) => { video.muted = !on; }, !!(render && render.soundIconOnly));
    if (render && render.hideSave) return;
    const saveHost = (render && render.saveEl) || actions;
    if (saveHost) {
      const save = saveHost.createEl('button', { text: tx('Save video') });
      save.addEventListener('click', () => this.save(canvas, video, title, save));
    }
  }

  /** A button that turns the background's sound on and off; `apply(on)` does it. */
  soundButton(actions, apply, iconOnly = false) {
    this.sound = false;
    const b = actions.createEl('button', iconOnly
      ? { cls: 'tvj-lq-icon-btn tvj-vc-sound-btn', attr: { 'aria-label': tx('Sound on'), title: tx('Sound on') } }
      : { text: tx('Sound on') });
    if (iconOnly) setIcon(b, 'volume-x');
    b.addEventListener('click', () => {
      this.sound = !this.sound;
      apply(this.sound);
      const label = tx(this.sound ? 'Sound off' : 'Sound on');
      if (iconOnly) {
        b.empty();
        setIcon(b, this.sound ? 'volume-2' : 'volume-x');
        b.setAttribute('aria-label', label);
        b.setAttribute('title', label);
      } else b.setText(label);
    });
    return b;
  }

  stop() {
    if (this.halt) this.halt();
    this.halt = null;
    if (this.video && this.onLoop) this.video.removeEventListener('timeupdate', this.onLoop);
    this.onLoop = null;
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    if (this.video) {
      this.video.pause();
      URL.revokeObjectURL(this.video.src);
    }
    this.video = null;
    this.recorder = null;
    this.sound = false;
  }

  /** Save video. With ffmpeg, on a computer, the card is laid over the video file itself: its full size (4K
   *  stays 4K), its whole length and its own sound, nothing recorded. Otherwise the playing card is recorded. */
  async save(canvas, video, title, button) {
    if (this.recorder || this.rendering) return;
    const label = typeof title === 'function' ? title() : title;
    if (this.render && this.render.file && canRunTools(this.plugin.app)) {
      this.rendering = true;
      button.disabled = true;
      button.setText(`${tx('Rendering…')} 0%`);
      const done = await this.plugin.renderCardVideo(this.render.file, video, this.render.overlay, label, (part) => { if (button.isConnected) button.setText(`${tx('Rendering…')} ${Math.round(part * 100)}%`); }, this.render.counted || false, this.render.size ? this.render.size() : null, this.render.crop || null);
      this.rendering = false;
      if (button.isConnected) { button.disabled = false; button.setText(tx('Save video')); }
      if (done) return;
    }
    this.record(canvas, video, label, button);
  }

  /** Records the playing card from the start of its video (or trimmed range), one loop (at most 15 seconds), into the vault. */
  record(canvas, video, title, button) {
    if (this.recorder) return;
    const label = typeof title === 'function' ? title() : title;
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) { notify('This device cannot record the card as a video.'); return; }
    const dur = Number.isFinite(video.duration) ? video.duration : 6;
    const r = this.render && this.render.range;
    const start = r && Number.isFinite(r.start) ? Math.max(0, Math.min(dur, r.start)) : 0;
    const end = r && Number.isFinite(r.end) && r.end > start + 0.2 ? Math.min(dur, r.end) : dur;
    const clipLen = end > start ? end - start : dur;
    const seconds = Math.min(15, Math.max(2, clipLen));
    const chunks = [];
    // with the sound on, the video's sound goes into the recording too
    let sound = [];
    try {
      if (!video.muted && video.captureStream) sound = video.captureStream().getAudioTracks();
    } catch {
      sound = [];
    }
    const pick = (types) => types.find((t) => MediaRecorder.isTypeSupported(t));
    let type = sound.length ? pick(['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus']) : null;
    if (!type) {
      sound = [];
      type = pick(['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm']);
    }
    if (!type) { notify('This device cannot record the card as a video.'); return; }
    const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...sound]);
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8000000 });
    this.recorder = recorder;
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onstop = async () => {
      window.clearInterval(timer);
      const cancelled = this.recorder !== recorder;
      if (this.recorder === recorder) this.recorder = null;
      if (button.isConnected) { button.disabled = false; button.setText(tx('Save video')); }
      if (cancelled || !chunks.length) return;
      const saved = await this.plugin.saveClip(new Blob(chunks, { type }), label, type.startsWith('video/mp4') ? 'mp4' : 'webm');
      if (saved) notify(`Saved: ${saved}`);
    };
    const started = Date.now();
    button.disabled = true;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil(seconds - (Date.now() - started) / 1000));
      if (button.isConnected) button.setText(`${tx('Recording…')} ${left}s`);
    }, 250);
    video.currentTime = start;
    // the numbers count up again from the start of the recording, as they do when the card opens
    if (this.render && this.render.replay) this.render.replay();
    recorder.start();
    window.setTimeout(() => { if (recorder.state !== 'inactive') recorder.stop(); }, seconds * 1000);
  }
}

/** The period of a picked range around `date` (YYYY-MM-DD): its day, its week (Monday to Sunday) or its month. */
function shareRange(date, unit) {
  if (unit === 'day') return `range:${date}:${date}`;
  const d = new Date(`${date}T12:00:00`);
  const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  if (unit === 'month') return `range:${iso(new Date(d.getFullYear(), d.getMonth(), 1))}:${iso(new Date(d.getFullYear(), d.getMonth() + 1, 0))}`;
  const from = new Date(d);
  from.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const to = new Date(from);
  to.setDate(from.getDate() + 6);
  return `range:${iso(from)}:${iso(to)}`;
}

class TradeCardModal extends ThemedModal {
  constructor(app, plugin, item) {
    super(app);
    this.plugin = plugin;
    this.item = item;
    this.mode = 'money';
    this.cardScope = 'trade';
    const t = item && item.trade;
    this.unit = 'day';
    this.accountScope = t && t.account ? `account:${t.account}` : 'all';
    // its session's date: Daily of a trade taken past midnight is the evening's, as on the Session panel
    this.date = (t && t.date && sessionDating((plugin && plugin.settings) || {}, Date.now(), [t.date])(t).date) || isoDay(new Date());
    this.hideMoney = false;
    this.message = '';
    this.moving = new MovingCard(plugin);
  }

  onOpen() {
    this.modalEl.addClass('tvj-flex-modal');
    this.render();
  }

  render() {
    const { contentEl } = this;
    const t = this.item.trade;
    contentEl.empty();
    this.modalEl.addClass('tvj-trade-share-modal');
    const titleFor = (k) => (k === 'trade' ? 'Share trade' : (PERIOD_UNITS.find(([u]) => u === k) || PERIOD_UNITS[0])[2]);
    const headingEl = accentTitle(contentEl, 'h2', titleFor(this.cardScope), undefined, 'first');
    // Trade, Daily, Weekly, Monthly switch smoothly inside this same modal without closing/reopening
    let stage = null, periodCtl = null, scopeTabs = null;
    const drawStage = () => {
      if (this.stopCount) this.stopCount();
      this.moving.stop();
      this.vcLive = null;
      periodCtl = null;
      stage.empty();
      if (this.cardScope === 'trade') this.renderVisionTrade(stage, t);
      else {
        this.unit = this.cardScope;
        periodCtl = PeriodCardModal.prototype.mountVisionPeriod.call(this, stage, { headingEl, hideUnitTabs: true });
      }
    };
    scopeTabs = vkTabs(contentEl, [['trade', tx('Trade')], ['day', tx('Daily')], ['week', tx('Weekly')], ['month', tx('Monthly')]], this.cardScope, (key) => {
      const wasTrade = this.cardScope === 'trade';
      this.cardScope = key;
      if (scopeTabs && scopeTabs.vkSet) scopeTabs.vkSet(key);
      if (key !== 'trade' && !wasTrade && periodCtl) {
        this.unit = key;
        periodCtl.sync();
        return;
      }
      accentTitle(headingEl, null, titleFor(key), undefined, 'first');
      this.redraw(() => { drawStage(); stepIn(this); });
    }, { cls: 'vk-share-scopes' });
    stage = contentEl.createDiv({ cls: 'tvj-share-stage' });
    drawStage();
  }

  onClose() {
    this.moving.stop();
    this.contentEl.empty();
  }
}

class DashboardView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.accountScope = homeScope(plugin);
    this.period = 'all';
    const pendingTab = plugin.pendingDashboardTab;
    this.tab = pendingTab ? pendingTab.tab : 'overview';
    if (pendingTab && plugin.pendingDashboardTab === pendingTab) plugin.pendingDashboardTab = null;
    this.calMonth = null; // null = the latest month that has trades
    this.simTrades = 250;
    this.simLimit = '2000';
    this.filter = emptyJournalFilter(); // the Journal's filter sheet: every tab but Accounts follows it
    this.showFilters = false;
  }
  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return tx(this.tab === 'analytics' || this.tab === 'simulation' ? 'Analytics' : this.tab === 'calendar' ? 'Calendar' : 'Dashboard'); }
  getIcon() { return 'layout-dashboard'; }

  async onOpen() {
    this.register(keepLocalized(this.contentEl));
    playEnter(this.contentEl);
    this.render();
    this.plugin.watchData(this, () => this.render());
  }

  render() {
    this.drawnTab = this.tab; // openDashboardTab does not draw a tab twice
    const root = this.contentEl;
    root.empty();
    root.addClass('tvj-dashboard');
    const allItems = this.plugin.getTrades();
    const groups = parseGroups(this.plugin.settings.groups);

    // sticky header: where you are, where you can go, and the main actions
    const head = root.createDiv({ cls: 'tvj-head' });
    if (document.body.classList.contains('tvj-lq-frame')) this.plugin.liquidDock(true); // the dock's review count follows the trades
    if (!['analytics', 'calendar', 'simulation'].includes(this.tab)) this.tab = 'overview'; // accounts have their own page, and no other tab has one here
    if (this.leaf && this.leaf.updateHeader) this.leaf.updateHeader(); // the tab title follows Dashboard / Analytics / Calendar
    if (this.titleEl && this.titleEl.setText) this.titleEl.setText(this.getDisplayText()); // the phone's top bar shows the view's own title, which updateHeader leaves alone
    this.plugin.renderNav(head, this.tab === 'analytics' || this.tab === 'simulation' ? 'analytics' : this.tab === 'calendar' ? 'calendar' : VIEW_TYPE);
    // the home: a P&L hero, three numbers, the curve, the week and a score shape
    root.toggleClass('tvj-lq-home', this.tab === 'overview');
    if (this.tab === 'overview') { this.renderLiquidHome(root, allItems, groups); fitFirstView(root); return; }
    root.addClass('tvj-lq-page');
    if (this.tab === 'simulation') { this.renderLiquidSimulation(root, allItems, groups); return; }
    if (this.tab === 'analytics') { this.renderLiquidAnalytics(root, allItems, groups); return; }
    if (this.tab === 'calendar') { this.renderLiquidCalendar(root, allItems, groups); return; }
  }

  async onClose() {
    this.contentEl.empty();
  }
}

/** The journal itself: every trade as a row, newest first. One click on the ribbon opens it as a tab. */
