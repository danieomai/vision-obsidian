// ---------- side panel ----------
// A panel in Obsidian's left sidebar, beside the file explorer: every screen, review and tool of the journal in one
// list, with a search over trades and day notes on top. The screen open in the main area is highlighted.

/** Whether every word of `query` appears in `text`, ignoring case and Vietnamese accents. */
function matchesQuery(text, query) {
  const fold = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  const words = fold(query).split(/\s+/).filter(Boolean);
  const hay = fold(text);
  return words.length > 0 && words.every((w) => hay.includes(w));
}
/** The written part of a note for searching: no properties, headings, question labels or empty markers. */
const searchableBody = (content) => bodyLines(content)
  .filter((l) => !/^\s*#/.test(l) && !/^\s*\|/.test(l)).join('\n').replace(/\*\*[^*]+\*\*/g, ' ').replace(/_—_/g, ' ');

/** The marker before every row, one kind per theme: numbers (Vision, monopo: a screen's number, a short dash for a row
 *  that is not a screen), dots (trueLAB), icons (Ultra Max, Cursor and the other themes). */
const panelMarkerKind = (theme) => (['liquidMidnight', 'liquidMonopo', 'auto', '', undefined].includes(theme) ? 'num' : theme === TL_THEME ? 'dot' : 'icon');

class SidebarView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.query = '';
    this.results = null; // { trades, days } while searching
    this.searchRun = 0;
  }
  getViewType() { return SIDEBAR_VIEW_TYPE; }
  getDisplayText() { return tx('Vision'); }
  getIcon() { return 'zap'; }
  async onOpen() {
    this.register(keepLocalized(this.contentEl));
    this.render();
    this.plugin.watchData(this, () => this.render());
    // Vision: the panel is the navigation, so the screen open in the main area follows as the tabs change
    const mark = () => this.markScreen();
    this.registerEvent(this.app.workspace.on('active-leaf-change', mark));
    this.registerEvent(this.app.workspace.on('layout-change', mark));
  }
  /** Marks the screen open in the main area in the Screens list (Vision), without redrawing the panel. */
  markScreen() {
    if (!this.body || !this.body.isConnected) return;
    const now = this.plugin.currentScreen();
    for (const el of this.body.querySelectorAll('.tvj-panel-screen')) {
      const on = el.getAttribute('data-screen') === now;
      el.toggleClass('is-active', on);
      if (on) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
    }
  }
  /** Builds the panel once; later calls redraw the list (or the search results) and keep the search box as it is. */
  render() {
    if (!this.body || !this.body.isConnected) { this.build(); return; }
    this.labelSearch();
    if (this.query.trim()) this.runSearch();
    else this.drawBody();
  }
  build() {
    const root = this.contentEl;
    root.empty();
    root.addClass('tvj-panel');
    const brand = root.createDiv({ cls: 'tvj-panel-brand' });
    setIcon(brand.createSpan({ cls: 'tvj-panel-mark' }), ICON_STAR_ID);
    // the glass monogram (the CSS shows it in place of the star)
    if (typeof document.createElementNS === 'function') brand.createSpan({ cls: 'tvj-panel-lqlogo' }).appendChild(liquidLogo(26));
    brandMark(brand, 'tvj-panel-wm'); // the name in the accent, as the screens' titles
    const search = root.createDiv({ cls: 'tvj-panel-search' });
    setIcon(search.createSpan({ cls: 'tvj-panel-search-icon' }), 'search');
    const input = this.searchInput = search.createEl('input', { attr: { type: 'search', spellcheck: 'false' } });
    this.labelSearch();
    input.value = this.query;
    input.addEventListener('input', () => { this.query = input.value; this.searchLater(); });
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.query) return;
      e.preventDefault();
      input.value = this.query = '';
      this.searchLater();
    });
    this.body = root.createDiv({ cls: 'tvj-panel-body' });
    this.drawBody();
  }
  /** The search box outlives a redraw, so its words are said again each time. */
  labelSearch() {
    this.searchInput.setAttribute('placeholder', tx('Search trades & day notes…'));
    this.searchInput.setAttribute('aria-label', tx('Search trades and day notes'));
  }
  searchLater() {
    window.clearTimeout(this.searchTimer);
    if (!this.query.trim()) { this.searchRun++; this.results = null; this.drawBody(); return; }
    this.searchTimer = window.setTimeout(() => this.runSearch(), 200);
  }
  async runSearch() {
    const run = ++this.searchRun;
    const found = await this.plugin.searchJournal(this.query);
    if (run !== this.searchRun) return; // a newer search has started
    this.results = found;
    this.drawBody();
  }
  /** One row of any list; Enter or Space runs it like a click. */
  row(list, run, cls = '') {
    const el = list.createDiv({ cls: `tvj-panel-item${cls ? ` ${cls}` : ''}`, attr: { role: 'button', tabindex: '0' } });
    el.addEventListener('click', run);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); run(); } });
    return el;
  }
  /** The one marker of a row. The themes each have their own kind. */
  marker(el, icon, index) {
    let kind = panelMarkerKind(this.plugin.settings.theme);
    if (kind === 'num') kind = index ? 'index' : 'dash';
    const mk = el.createSpan({ cls: `tvj-panel-mk tvj-panel-${kind}`, attr: { 'aria-hidden': 'true' } });
    if (kind === 'icon') setIcon(mk, icon);
    else if (kind === 'index') mk.setText(index);
  }
  /** A row with its marker and label. */
  item(list, icon, label, run, opts = {}) {
    const el = this.row(list, run);
    this.marker(el, icon, opts.index);
    el.createSpan({ cls: 'tvj-panel-label', text: label });
    return el;
  }
  section(parent, title, count) {
    const head = parent.createDiv({ cls: 'tvj-panel-section' });
    head.createSpan({ text: title });
    if (count !== undefined) head.createSpan({ cls: 'tvj-panel-count', text: String(count) });
    return parent.createDiv({ cls: 'tvj-panel-list' });
  }
  /** Vision's two actions under the search: log a trade, and the trades still waiting for a review. */
  drawActions(body, pending) {
    const app = this.app, plugin = this.plugin;
    const row = body.createDiv({ cls: 'tvj-panel-actions' });
    row.createEl('button', { cls: 'tvj-panel-act is-main', text: 'New trade', attr: { type: 'button' } })
      .addEventListener('click', () => new NewTradeModal(app, plugin).open());
    // with none waiting it says so, and still opens the review queue
    const review = row.createEl('button', { cls: `tvj-panel-act tvj-panel-review${pending ? '' : ' is-done'}`, attr: { type: 'button' } });
    review.createSpan({ text: pending ? 'Review' : 'All reviewed' });
    if (pending) review.createSpan({ cls: 'tvj-panel-act-count', text: String(pending) });
    review.addEventListener('click', () => new PendingTradeSuggest(app, plugin).open());
  }
  drawBody() {
    const body = this.body, plugin = this.plugin, app = this.app;
    body.empty();
    if (this.results) { this.drawResults(body); return; }
    // the two daily actions are on top, so the lists leave them out
    const pending = plugin.getTrades(null, true).filter((x) => !x.trade.reviewed).length;
    this.drawActions(body, pending);
    this.drawScreens(body);
    const reviews = this.section(body, 'Reviews');
    this.item(reviews, 'notebook-pen', "Today's day review", () => new DayReviewModal(app, plugin, isoDay(new Date()), plugin.todayScope()).open());
    // one card for the week and the month: it opens on the week, and its Period menu switches
    this.item(reviews, 'calendar-range', 'Review card', () => new ReviewCardModal(app, plugin, null, { range: 'week' }).open());
    this.item(reviews, 'image', 'Month card', () => new MonthCardModal(app, plugin).open());
    const tools = this.section(body, 'Tools');
    this.item(tools, 'download', 'Import trades', () => new ImportCsvModal(app, plugin).open());
    this.item(tools, 'merge', 'Combine trades', () => new PyramidModal(app, plugin).open());
    this.item(tools, 'settings', 'Settings', () => plugin.openSettings());
  }
  /** Vision's navigation: every screen in order; the open one is marked. */
  drawScreens(body) {
    const list = this.section(body, 'Screens');
    const now = this.plugin.currentScreen();
    let n = 0;
    for (const [type, label] of navScreens().flatMap((e) => (e[0] === 'analytics' ? [e, ['calendar', 'Calendar']] : [e]))) { // Calendar sits after Analytics
      n += 1;
      const el = this.item(list, NAV_ICONS[label] || 'circle', tx(label), () => this.plugin.openScreen(type), { index: String(n).padStart(2, '0') });
      el.addClass('tvj-panel-screen');
      el.setAttribute('data-screen', type);
      if (type === now) { el.addClass('is-active'); el.setAttribute('aria-current', 'page'); }
    }
  }
  /** A search result: the same row as the lists, with two lines. */
  hit(list, icon, run) {
    const el = this.row(list, run, 'tvj-panel-hit');
    this.marker(el, icon);
    return el.createDiv({ cls: 'tvj-panel-hit-body' });
  }
  drawResults(body) {
    const { trades, days } = this.results;
    if (!trades.length && !days.length) { body.createDiv({ cls: 'tvj-panel-empty', text: 'No trade or day note matches. Try a symbol, a setup or a word from your notes.' }); return; }
    if (trades.length) {
      const list = this.section(body, 'Trades', trades.length);
      for (const x of trades) {
        const t = x.trade, net = netPnl(t);
        const el = this.hit(list, t.direction === 'short' ? 'arrow-down-right' : 'arrow-up-right', () => this.plugin.openInSide(x.file));
        const top = el.createDiv({ cls: 'tvj-panel-hit-main' });
        top.createSpan({ text: `${t.symbol} ${tx(t.direction === 'short' ? 'Short' : 'Long')}` });
        top.createSpan({ cls: net < 0 ? 'tvj-neg' : 'tvj-pos', text: money(Math.round(net * 100) / 100) });
        el.createDiv({ cls: 'tvj-panel-hit-sub', text: [`${t.date} ${t.time}`, t.account].filter(Boolean).join(' · ') });
      }
    }
    if (days.length) {
      const list = this.section(body, 'Day notes', days.length);
      for (const d of days) {
        const el = this.hit(list, 'notebook-pen', () => new DayReviewModal(this.app, this.plugin, d.date, d.scope).open());
        el.createDiv({ cls: 'tvj-panel-hit-main', text: d.date });
        el.createDiv({ cls: 'tvj-panel-hit-sub', text: d.owner || tx('All accounts') });
      }
    }
  }
}
