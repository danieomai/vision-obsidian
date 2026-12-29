// ---------- the TrueVision screen ----------
// Pick the market once (NQ, ES, GC), then what to look at: Plan (options and order flow together), Options flow (the QQQ, SPY or GLD
// book), Order flow (the future itself) and News, which is about the whole market.
const TV_MODES = [['plan', 'Plan'], ['options', 'Options flow'], ['flow', 'Order flow'], ['news', 'News']];
const TV_NAMES = { QQQ: 'Nasdaq', SPY: 'S&P 500', GLD: 'Gold' };
/** The day at the top is the market's (New York's), because "today" on these pages means that day; the city is named when the
 *  reader's own date is another one. */
function tvDayLabel(style, now = Date.now()) {
  const say = (o) => new Intl.DateTimeFormat(LANG === 'vi' ? 'vi-VN' : 'en-GB', { weekday: style, day: 'numeric', month: style, ...o }).format(new Date(now));
  const ny = say({ timeZone: 'America/New_York' });
  return ny === say({}) ? ny : `${ny} · New York`;
}
class TrueVisionView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.ticker = 'QQQ'; // the market: its ETF names it here, its future on the screen
    this.mode = this.firstMode();
    this.books = {}; // ticker -> the book last loaded
    this.errors = {}; // ticker -> why it did not load
    this.loading = new Set(); // the tickers whose book is on its way: each loads by itself, so one picked while another loads is not forgotten
    this.section = 'brief'; // Option API books: which part of the book is shown
    this.unit = 'fut'; // 'fut' (NQ/ES/GC) or 'etf' (QQQ/SPY/GLD)
    this.expScope = 'all'; this.expMetric = 'gex';
    this.replay = { date: '', step: 15, data: null, i: 0, days: null, err: '' };
    this.flow = { part: 'flow', data: {}, errors: {}, loading: '' }; // order flow by future, for Plan and Order flow
    this.news = { window: 'day', sector: '', all: false, shown: 25, items: null, at: 0 };
  }
  /** What opens first: the plan when there is order flow to build it from, the options when that is the key at hand, else News, which needs none. */
  firstMode() { return this.plugin.ofReady() ? 'plan' : this.ready() ? 'options' : 'news'; }
  /** The future of the chosen market, and whether TrueVision has its order flow (GC has options only). */
  future() { return (TV_FUTURES[this.ticker] || [''])[0]; }
  hasFlow() { return !!FP_SET[this.future()]; }
  /** On a phone the page has its own head (phoneHead) and its parts are plain words. */
  phone() { return !!document.body.classList && document.body.classList.contains('is-phone'); }
  getViewType() { return TV_VIEW_TYPE; }
  getDisplayText() { return 'TrueVision'; }
  getIcon() { return 'crosshair'; }

  async onOpen() {
    this.register(keepLocalized(this.contentEl));
    playEnter(this.contentEl);
    this.render();
    this.need();
    // order flow keeps itself current while it is on screen and the market trades (once a minute), and headlines every 15 minutes: never under a finger or the wheel
    for (const type of ['scroll', 'pointerdown', 'wheel']) this.registerDomEvent(this.contentEl, type, () => { this.touched = Date.now(); }, { capture: true, passive: true });
    this.registerInterval(window.setInterval(() => this.freshen(), 20000));
  }
  /** Reads what is open again when it has gone stale, is on screen and nobody is touching it. */
  freshen() {
    if (Date.now() - (this.touched || 0) < 5000 || document.hidden || !this.contentEl.isConnected || !this.contentEl.offsetParent) return;
    if (this.mode === 'news') { if (this.news.at && Date.now() - this.news.at > 15 * 60000) this.loadNews(); return; }
    const d = this.flow.data[this.future()], book = this.books[this.ticker];
    // news coming up, or the close passing, changes the line over the answers
    if (this.nowKey && (this.mode === 'plan' || (this.mode === 'options' && this.section === 'brief')) && this.bar && this.bar.isConnected && this.nowKey !== tvNowKey(this, book)) {
      softRender(this, () => this.renderBody());
    }
    if ((this.mode === 'plan' || this.mode === 'flow') && d && d.status === 'live' && Date.now() - d.at >= 60000) this.loadFlow();
  }
  ready() { return !!(this.plugin.settings.tvUrl && this.plugin.settings.tvKey); }
  async load() {
    if (this.mode === 'news') return this.loadNews(true);
    if (this.mode === 'plan' || this.mode === 'flow') return this.loadFlow(true);
    const t = this.ticker;
    if (this.loading.has(t) || !this.ready()) return;
    this.loading.add(t);
    this.paintRefresh(); // only the button says "Loading…": the page is not drawn again for it
    if (!this.books[t] && this.bar && this.bar.isConnected) this.renderBody(); // the first read: say what is on its way instead of an empty page
    try {
      this.books[t] = await this.plugin.loadTvBook(t);
      delete this.errors[t];
    } catch (e) {
      this.errors[t] = e.message;
    }
    this.loading.delete(t);
    this.paintRefresh();
    // the book arrived: only what sits under the tab bar is drawn again, in place (the header and the bar stay, no entrance replays, the scroll holds)
    if (this.contentEl.isConnected && this.mode === 'options' && this.ticker === t && this.bar && this.bar.isConnected) softRender(this, () => this.renderBody());
  }
  /** Whether what the open tab shows is on its way. */
  busy() { return this.mode === 'news' ? this.news.loading : this.mode === 'options' ? this.loading.has(this.ticker) : !!this.flow.loading; }
  /** Loads what the open page needs and does not have yet. */
  need() {
    if (this.mode === 'news') this.loadNews();
    else if (this.mode === 'options') { if (!this.books[this.ticker]) this.load(); }
    else if (this.hasFlow() && !this.flow.data[this.future()]) this.loadFlow();
  }
  /** Opens a page, and a market with it when one is named. */
  go(mode, ticker) {
    this.mode = mode;
    if (ticker) this.ticker = ticker;
    this.stopReplay();
    this.render();
    this.contentEl.scrollTop = 0;
    this.need();
  }
  /** Opens the tab an answer comes from. */
  openAnswer(to) {
    if (to.section) this.section = to.section;
    if (to.part) this.flow.part = to.part;
    this.go(to.mode);
  }
  /** The Refresh button's label and state, set in place. */
  paintRefresh() {
    const b = this.refreshBtn;
    if (!b) return;
    const busy = !!this.busy();
    const text = tx(busy ? 'Loading…' : 'Refresh');
    const label = b.querySelector ? b.querySelector('.vk-btn-label') : null;
    if (label && label.textContent !== text) label.setText(text);
    if (b.getAttribute && b.getAttribute('aria-label') !== text) b.setAttribute('aria-label', text);
    b.disabled = busy;
    if (this.whenEl) this.whenEl.setText(this.whenText());
  }

  /** The small line by the market: when the headlines were read, and on a phone the day and the prices chosen. */
  whenText() {
    const own = this.mode === 'news' ? (this.news.at ? bt('Updated {a}', { a: new Date(this.news.at).toTimeString().slice(0, 5) }) : '') : this.phone() && this.mode === 'options' && this.unit === 'etf' ? bt('Prices in {a}', { a: this.ticker }) : '';
    if (!this.phone()) return own;
    return [tvDayLabel('short'), own].filter(Boolean).join(' · ');
  }
  /** The head on a phone: the market is the title and opens its own menu, Refresh is one icon, the four pages are one switch. Returns the bar. */
  phoneHead(root) {
    const bar = root.createDiv({ cls: 'vk-tv-bar vk-tv-phone' }), top = bar.createDiv({ cls: 'vk-tv-top' });
    const news = this.mode === 'news'; // about the whole market: nothing to pick
    const name = top.createEl(news ? 'div' : 'button', { cls: 'vk-tv-name', attr: news ? {} : { 'aria-haspopup': 'menu', 'aria-label': `${tx('Market')}: ${this.future()}` } });
    name.createSpan({ cls: 'vk-tv-title', text: news ? tx('US market') : this.future() });
    if (!news) { setIcon(name.createSpan({ cls: 'vk-tv-chev' }), 'chevron-down'); name.addEventListener('click', () => this.marketMenu(name)); }
    this.whenEl = name.createSpan({ cls: 'vk-tv-when' });
    this.refreshBtn = vkButton(top, tx('Refresh'), () => this.load(), { kind: 'quiet', icon: 'refresh-cw', iconOnly: true });
    vkTabs(bar, TV_MODES.map(([k, label]) => [k, tx(label)]), this.mode, (k) => this.go(k), { cls: 'vk-tv-modes' });
    return bar;
  }
  /** NQ, ES or GC, and on the options pages whether prices are the future's or the ETF's. */
  marketMenu(at) {
    const menu = new Menu(), b = this.books[this.ticker];
    for (const t of Object.keys(TV_FUTURES)) menu.addItem((it) => it.setTitle(`${TV_FUTURES[t][0]} · ${tx(TV_NAMES[t])}`).setChecked(t === this.ticker).onClick(() => { if (t !== this.ticker) this.go(this.mode, t); }));
    if (this.mode === 'options' && b && b.ratio && b.future) {
      menu.addSeparator();
      for (const [k, a] of [['fut', b.future], ['etf', b.ticker]]) menu.addItem((it) => it.setTitle(bt('Prices in {a}', { a })).setChecked(this.unit === k).onClick(() => { this.unit = k; this.paintRefresh(); softRender(this, () => this.renderBody()); }));
    }
    const r = at.getBoundingClientRect();
    menu.showAtPosition({ x: r.left, y: r.bottom + 4 });
  }

  render() {
    const root = this.contentEl;
    root.empty();
    this.bar = null;
    this.refreshBtn = this.whenEl = null;
    root.addClass('tvj-dashboard');
    this.plugin.renderNav(root.createDiv({ cls: 'tvj-head' }), TV_VIEW_TYPE);
    // its own title in the page, which scrolls away: the one in the sticky bar lay over the levels
    root.addClass('tvj-lq-page');
    root.addClass('tvj-tv-page'); // no heading of its own: the top wordmark reads "true VISION" here (styles.css)
    if (this.phone()) { this.bar = this.phoneHead(root); this.paintRefresh(); this.renderBody(); return; }
    lqPageHead(root, '', tvDayLabel('long'));
    const bar = root.createDiv({ cls: 'vk-tabbar vk-tv-bar' });
    let end = bar;
    vkTabs(bar, TV_MODES.map(([k, label]) => [k, tx(label)]), this.mode, (k) => this.go(k), { cls: 'vk-tv-modes' });
    end = bar.createDiv({ cls: 'vk-tv-end' });
    // News is about the whole market, so there is no market to pick there
    if (this.mode !== 'news') vkTabs(end, Object.keys(TV_FUTURES).map((t) => [t, TV_FUTURES[t][0]]), this.ticker, (t) => this.go(this.mode, t), { cls: 'vk-tv-market' }).setAttribute('aria-label', tx('Market'));
    else this.whenEl = end.createSpan({ cls: 'vk-tv-when' });
    this.bar = bar;
    this.refreshBtn = vkButton(end, tx(this.busy() ? 'Loading…' : 'Refresh'), () => this.load(), { kind: 'secondary', icon: 'refresh-cw' });
    this.paintRefresh();
    this.renderBody();
  }

  /** The options book the plan of a future is read with (QQQ for NQ, SPY for ES), read again after five minutes or when asked. */
  async planBook(symbol, again) {
    const t = FP_SET[symbol].etf, at = this.bookAt = this.bookAt || {};
    if (!this.ready() || !this.plugin.tvOpt() || (this.books[t] && !again && Date.now() - (at[t] || 0) < 300000)) return;
    try { this.books[t] = await this.plugin.loadTvBook(t); at[t] = Date.now(); delete this.errors[t]; } catch (e) { this.errors[t] = e.message; }
  }
  /** The order flow of the chosen future, and its options for the plan. A market picked while another loads is loaded right after. */
  async loadFlow(again = false) {
    const st = this.flow, k = this.future();
    if (st.loading || !this.hasFlow() || !this.plugin.ofReady()) return;
    st.loading = k;
    this.paintRefresh();
    try {
      [st.data[k]] = await Promise.all([this.plugin.loadFlow(k), this.planBook(k, again)]);
      delete st.errors[k];
    } catch (e) {
      st.errors[k] = e.message;
    }
    st.loading = '';
    this.paintRefresh();
    if (!this.contentEl.isConnected || (this.mode !== 'plan' && this.mode !== 'flow')) return;
    if (this.bar && this.bar.isConnected) softRender(this, () => this.renderBody());
    const now = this.future();
    if (now !== k && this.hasFlow() && !st.data[now] && !st.errors[now]) this.loadFlow();
  }

  /** Headlines: the kept ones at once, fetched again when older than 15 minutes (or on Refresh). */
  async loadNews(force) {
    if (this.news.loading) return; // its own flag: a book still loading does not hold the headlines back
    this.news.loading = true;
    this.paintRefresh();
    try {
      const got = await this.plugin.loadNews(!!force);
      Object.assign(this.news, got);
      delete this.errors.news;
    } catch (e) {
      this.errors.news = e.message;
    }
    this.news.loading = false;
    this.paintRefresh();
    if (this.contentEl.isConnected && this.mode === 'news' && this.bar && this.bar.isConnected) softRender(this, () => this.renderBody());
  }

  /** The News screen: what the headlines say happened, day by day for a month; the calendar; the sectors; the headlines. */
  newsBody(root) {
    const st = this.news, box = root.createDiv({ cls: 'vk-news' });
    if (this.errors.news) box.createEl('p', { cls: 'tvj-muted', text: this.errors.news, attr: { role: 'alert' } });
    const alert = tvNewsCard(this, box); // Vision: the calendar's answer comes first
    if (!st.items) { box.createEl('p', { cls: 'tvj-muted', text: tx('Getting the headlines…'), attr: { role: 'status' } }); this.plugin.renderCalendarCard(box, alert); return; }
    const book = newsBook(st.items, st.window), l = book.leans[st.window];
    const redraw = () => softRender(this, () => this.renderBody());
    const word = { long: 'Mostly good for US stocks', short: 'Mostly bad for US stocks', balanced: 'Good and bad in equal measure', none: 'Too few headlines to say' };
    const spans = [['day', '24 hours'], ['week', '7 days'], ['month', '30 days']];

    const read = vkCard(box, { cls: 'vk-tvb-hero vk-news-read' }), top = read.createDiv({ cls: 'vk-news-top' });
    vkLabel(top, tx('What the headlines say'));
    vkTabs(top, spans.map(([k, label]) => [k, tx(label)]), st.window, (k) => { st.window = k; st.shown = 25; redraw(); });
    read.createEl('h2', { cls: 'vk-tvb-headline', text: tx(word[l.side]) });
    read.createDiv({ cls: 'vk-news-sum', text: l.up + l.down ? bt('{a} good, {b} bad. The other {c} report no move.', { a: l.up, b: l.down, c: l.total - l.up - l.down }) : bt('{a} headlines, none of them about a move.', { a: l.total }) });
    this.newsDays(read, book.days, { day: 2, week: 7, month: 30 }[st.window]);
    read.createDiv({ cls: 'vk-note', text: bt('This describes the day, it does not call the next one. Over {a} trading days it matched QQQ\'s move that same day {b}% of the time, and the next day {c}%: a coin flip.', { a: NEWS_CHECK.days, b: NEWS_CHECK.same, c: NEWS_CHECK.next }) });

    this.plugin.renderCalendarCard(box, alert);

    let host = box;
    if (this.phone()) { // nine rows of sectors: one tap down on a phone, and it stays open while they are tapped
      host = box.createEl('details', { cls: 'vk-tvb-numbers', attr: st.sectorsOpen || st.sector ? { open: '' } : {} });
      host.createEl('summary', { text: tx('By sector') });
      host.addEventListener('toggle', () => { st.sectorsOpen = host.open; });
    }
    const sec = vkCard(host, { label: this.phone() ? '' : tx('By sector'), cls: 'vk-news-sectors' }), way = { long: 'Went up', short: 'Went down', balanced: 'Mixed', none: '' };
    for (const s of book.sectors) {
      const row = vkToggle(sec, '', st.sector === s.name, () => { st.sector = st.sector === s.name ? '' : s.name; st.shown = 25; redraw(); }, { cls: `vk-news-sector is-${s.side}` });
      row.createSpan({ cls: 'vk-news-name', text: tx(s.name) });
      this.newsBar(row, s);
      row.createSpan({ cls: 'vk-news-count', text: [tx(way[s.side]), String(s.total)].filter(Boolean).join(' · ') });
    }
    sec.createDiv({ cls: 'vk-note', text: tx('Which way each one went itself. Rates count as up when they ease. Tap one to see its headlines.') });

    const mine = st.sector ? book.list.filter((n) => n.sectors.includes(st.sector)) : book.list;
    const list = st.all ? mine : mine.filter((n) => n.dir || n.impact !== 'Low');
    const feed = vkCard(box, { cls: 'vk-news-feed' }), head = feed.createDiv({ cls: 'vk-news-top' });
    vkLabel(head, st.sector ? `${tx('Headlines')} · ${tx(st.sector)}` : tx('Headlines'));
    vkTabs(head, [['key', `${tx('Market moving')} ${mine.filter((n) => n.dir || n.impact !== 'Low').length}`], ['all', `${tx('All')} ${mine.length}`]], st.all ? 'all' : 'key', (k) => { st.all = k === 'all'; st.shown = 25; redraw(); });
    const now = Date.now(), old = (n) => now - n.at > 7 * 86400000; // Google keeps only the date of anything older
    const ago = (n) => { const m = Math.max(0, Math.round((now - n.at) / 60000)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : old(n) ? new Date(n.at).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'short' }) : `${Math.round(m / 1440)}d`; };
    for (const n of list.slice(0, st.shown)) {
      const row = feed.createDiv({ cls: `vk-news-item is-${n.impact.toLowerCase()}` });
      row.createSpan({ cls: `vk-news-dir is-${n.dir > 0 ? 'up' : n.dir < 0 ? 'down' : 'flat'}`, text: n.dir > 0 ? '▲' : n.dir < 0 ? '▼' : '·', attr: { role: 'img', 'aria-label': tx(n.dir > 0 ? 'Good for stocks' : n.dir < 0 ? 'Bad for stocks' : 'No direction'), title: n.words.map(([w]) => w).join(', ') } });
      const main = row.createDiv({ cls: 'vk-news-main' });
      main.createEl('a', { cls: 'vk-news-title', text: n.title, href: n.link, attr: { target: '_blank', rel: 'noopener' } });
      main.createDiv({ cls: 'vk-news-meta', text: [n.source, ago(n), n.impact === 'High' ? tx('High impact') : '', ...n.sectors.map((x) => tx(x))].filter(Boolean).join(' · ') });
    }
    if (!list.length) feed.createEl('p', { cls: 'tvj-muted', text: tx('No headlines here yet.') });
    if (list.length > st.shown) vkButton(feed, tx('Show more'), () => { st.shown += 25; redraw(); }, { kind: 'secondary' });
    box.createDiv({ cls: 'vk-note vk-news-from', text: tx(`Bloomberg, CNBC, MarketWatch, BBC, the Federal Reserve, Reuters and others through Google News. Fetched ${new Date(st.at).toTimeString().slice(0, 5)}.`) });
  }

  /** A month as a strip: a bar up on a day of good headlines, down on a bad one, the days of the open window at full strength. */
  newsDays(parent, days, open) {
    const strip = parent.createDiv({ cls: 'vk-news-days', attr: { role: 'img', 'aria-label': tx('Each day of the last 30: up when its headlines were good for US stocks, down when they were bad.') } });
    const date = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    days.forEach((d, i) => {
      const cell = strip.createDiv({ cls: `vk-news-day is-${d.side}${i >= days.length - open ? ' is-open' : ''}`, attr: { title: [date(d.day), d.score === null ? tx('Too few headlines to say') : bt('{a} good, {b} bad', { a: d.up, b: d.down }), d.lead].filter(Boolean).join('\n') } });
      const bar = cell.createDiv({ cls: 'vk-news-dbar' });
      bar.style.setProperty('--h', d.score === null ? '0' : String(Math.max(0.06, Math.abs(d.score))));
    });
    const foot = parent.createDiv({ cls: 'vk-news-axis' });
    foot.createSpan({ text: date(days[0].day) }); foot.createSpan({ text: tx('Today') });
  }

  /** A lean as a bar from the middle: left is short, right is long. */
  newsBar(parent, l) {
    const bar = parent.createSpan({ cls: 'vk-news-bar' });
    const fill = bar.createSpan({ cls: 'vk-news-fill' });
    const v = l.score || 0;
    fill.style.transform = `scaleX(${v})`; // from the middle: a short one mirrors to the left
  }

  /** Everything under the tab bar (the book's tiles and level tables), appended after the bar. */
  renderBody() {
    const root = this.contentEl, bar = this.bar;
    if (!bar) return;
    while (bar.nextSibling) root.removeChild(bar.nextSibling);
    if (this.mode === 'news') return this.newsBody(root);
    if (this.mode === 'plan' || this.mode === 'flow') return renderFlow(this, root);
    if (!this.ready()) {
      root.createDiv({ cls: 'tvj-card tvj-empty' }).createEl('p', { cls: 'tvj-muted', text: 'Add the TrueVision server and key in Settings.' });
      return;
    }
    const b = this.books[this.ticker], err = this.errors[this.ticker];
    if (!b) {
      const card = root.createDiv({ cls: 'tvj-card tvj-empty tvj-tv-wait', attr: { role: 'status' } });
      card.createEl('p', { cls: 'tvj-muted', text: err || (this.busy() ? `${tx('Reading the levels for')} ${this.ticker}…` : tx('No levels yet.')) });
      if (!this.busy()) vkButton(card, tx('Try again'), () => this.load(), { icon: 'refresh-cw' });
      return;
    }
    if (err) root.createEl('p', { cls: 'tvj-muted', text: err });
    if (!b) return;
    if (b.opt) return this.renderOpt(root, b);
    const fut = b.future || '';
    const onFut = (x) => (b.ratio && x != null ? futTick(fut, x * b.ratio) : null);

    // the book at a glance: spot, the dealers' net gamma, the expected move and IV
    const tiles = root.createDiv({ cls: 'vk-stats vk-stats--4' });
    const tile = (label, value, sub, cls) => {
      const body = vkCard(tiles, { label: tx(label), cls: 'vk-stat-card' });
      const [v, u] = vkUnitSplit(value);
      vkFigure(body, v, sub || '', { size: 'l', unit: u, numTone: cls === 'tvj-pos' ? 'gain' : cls === 'tvj-neg' ? 'lose' : '' });
    };
    tile('Spot', b.ratio ? onFut(b.spot).toFixed(2) : String(b.spot), b.ratio ? `${b.ticker} ${b.spot}` : '');
    if (b.net != null) tile(b.book === 'ALL' ? 'Net GEX' : 'Net GEX 0DTE', `${b.net >= 0 ? '+' : ''}${b.net}`, b.net >= 0 ? 'dealers long: dampen' : 'dealers short: amplify', b.net >= 0 ? 'tvj-pos' : 'tvj-neg');
    if (b.em) tile('Expected move', `±${b.ratio ? (b.em * b.ratio).toFixed(0) : b.em}`, b.ratio ? `${onFut(b.spot - b.em).toFixed(0)} – ${onFut(b.spot + b.em).toFixed(0)}` : `${(b.spot - b.em).toFixed(2)} – ${(b.spot + b.em).toFixed(2)}`);
    if (b.iv) tile('IV', `${b.iv}%`);

    const stamp = `${b.book} · ${b.date} ${b.time} ET${b.ratio ? '' : ` · ${tx(`No ${fut} price for that minute: levels on ${b.ticker} only.`)}`}`;
    let levels;
    levels = vkCard(root, { label: tx('Levels'), cls: 'vk-levels' });
    levels.createDiv({ cls: 'vk-note', text: stamp });
    this.levelTable(levels, b, b.levels);

    this.planCard(root, b);
  }

  /** The plan TrueVision sent that morning, when it was loaded into the day note. */
  planCard(root, b, flat) {
    const plan = this.plugin.dayTvPlan(b.date, 'all');
    if (plan && plan.ticker === b.ticker) {
      const sent = plan.sent ? `${tx('sent')} ${String(plan.sent).slice(11, 16)} ET` : '';
      let box;
      if (flat) {
        vkListHead(root, tx('Trade plan levels'), sent);
        box = root.createDiv();
      } else {
        box = vkCard(root, { label: tx('Trade plan levels'), chip: sent ? { text: sent } : undefined, cls: 'vk-levels' });
      }
      this.levelTable(box, { ...plan, spot: b.spot }, plan.levels);
    }
  }

  // ---------- Option API books (keys that start with tvopt_): the brief first, then the whole book one part at a time ----------

  /** The section tabs, then the part of the book chosen: Brief, Levels, Exposure, Dealer hedging, Volatility, Replay. */
  renderOpt(root, b) {
    const phone = this.phone();
    const parts = [['brief', tx('Brief')], ['levels', tx('Levels')], ['exposure', tx('Exposure')], ['hedging', tx('Hedging')], ['volatility', tx('Volatility')], ...(b.opt && b.opt.drift ? [['money', tx('Net drift')]] : []), ['replay', tx('Replay')]];
    if (!parts.some(([k]) => k === this.section)) this.section = 'brief';
    const bar = root.createDiv({ cls: 'vk-tvo-parts' });
    const row = vkTabs(bar, parts, this.section, (k) => { this.section = k; this.stopReplay(); softRender(this, () => this.renderBody()); }, { cls: 'vk-tvo-tabs' });
    { // one line that scrolls when the words are long: the lit one in view, a fade while more follow
      const on = row.vkTabs.get(this.section), more = () => { row.toggleClass('is-more', row.scrollLeft + row.clientWidth < row.scrollWidth - 4); row.toggleClass('is-off-left', row.scrollLeft > 4); };
      if (on && on.offsetLeft + on.offsetWidth > row.clientWidth - 40) row.scrollLeft = on.offsetLeft - row.clientWidth / 2;
      row.addEventListener('scroll', more, { passive: true });
      more();
    }
    if (!phone && b.ratio && b.future) { // on a phone it is in the market's menu
      const unit = bar.createDiv({ cls: 'vk-tvo-unit' });
      vkLabel(unit, tx('Prices in'));
      vkTabs(unit, [['fut', b.future], ['etf', b.ticker]], this.unit, (k) => { this.unit = k; softRender(this, () => this.renderBody()); });
    }
    const etf = this.unit === 'etf' || !b.ratio;
    const r = etf ? null : b.ratio, fut = b.future || '';
    const vb = etf ? tvBookIn(b, b.ticker) : b;
    const ctx = {
      r, fut, onF: (x) => (r && x !== null && x !== undefined ? futTick(fut, x * r) : x),
      price: (x) => (x === null || x === undefined ? '—' : r ? futTick(fut, x * r).toFixed(2) : String(x)),
      pts: (x) => (x === null || x === undefined ? '—' : r ? (x * r).toFixed(0) : String(Math.round(x * 100) / 100)),
    };
    const stamp = `${vb.ticker} · ${vb.date} ${vb.time} ET${r ? ` · ${fut} = ${vb.ticker} × ${r}` : b.ratio ? ` · ${vb.ticker}` : ` · ${tx(`No ${fut} price for that minute: levels on ${vb.ticker} only.`)}`}`;
    const body = root.createDiv({ cls: `vk-tvo vk-tvo--${this.section}` });
    ({ brief: () => tvBriefPage(this, body, vb), levels: () => tvLevelsPage(this, body, vb), exposure: () => tvExposurePage(this, body, vb, ctx),
      hedging: () => tvHedgingPage(this, body, vb, ctx), volatility: () => tvVolPage(this, body, vb, ctx), money: () => renderMoney(this, body, vb), replay: () => this.optReplay(body, vb) })[this.section]();
    if (this.section !== 'replay') body.createDiv({ cls: 'vk-note vk-tvo-stamp', text: stamp });
  }

  /** A closed "Numbers" disclosure holding a part's raw tables; returns the box to fill. */
  numbers(parent) {
    const det = parent.createEl('details', { cls: 'vk-tvb-numbers' });
    det.createEl('summary', { text: tx('Numbers') });
    return det.createDiv({ cls: 'vk-tvo-sheet' });
  }

  /** Dealer-force rows: a label, a diverging dot gauge and the figure, for GEX, DEX, Vanna and Charm (totals in $M). */
  forceGauges(parent, t, neg) {
    const box = parent.createDiv({ cls: 'vk-tvb-force' });
    for (const [label, sub, v] of [['Net GEX', neg ? 'dealers short: amplify' : 'dealers long: dampen', t.gex], ['DEX', 'dealer inventory, not a signal', t.dex], ['Vanna', 'matters only while IV is moving', t.vex], ['Charm', 'builds toward the close', t.cex]]) {
      const row = box.createDiv({ cls: 'vk-tvb-frow' });
      const name = row.createDiv({ cls: 'vk-tvb-fname' });
      vkLabel(name, tx(label));
      name.createSpan({ cls: 'vk-tvb-fsub', text: tx(sub) });
      tvGauge(row, tvGaugeFrac(v), 5, `${tx(label)} ${tvMoney(v)}`);
      row.createSpan({ cls: `vk-tvb-fval ${v > 0 ? 'is-up' : v < 0 ? 'is-down' : ''}`, text: tvMoney(v) });
    }
  }

  /** Loads a future's flow for the options brief and draws the brief again in place, if it is still the one on screen. */
  async briefFlow(symbol) {
    if (this.flowWait) return;
    this.flowWait = true;
    try { this.flow.data[symbol] = await this.plugin.loadFlow(symbol); } catch (e) { this.flow.errors[symbol] = e.message; }
    this.flowWait = false;
    const b = this.books[this.ticker];
    if (b && this.mode === 'options' && this.section === 'brief' && this.contentEl.isConnected && this.bar && this.bar.isConnected) softRender(this, () => this.renderBody());
  }

  /** The first read of the day, kept as it was said, against price since: still open, invalidated, or how far to its targets. */
  firstReadCard(card, b, br, conf, leaf, d) {
    const first = b.first;
    if (!first) { card.createDiv({ cls: 'vk-note', text: tx('The first read of the day is kept at 09:35.') }); return; }
    const hm = (s) => new Date(s * 1000).toLocaleTimeString('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit' });
    const out = tvReadOutcome(first, d.drift && d.drift.price);
    const sum = card.createDiv({ cls: 'vk-tvb-ev vk-tvb-first' });
    vkLabel(sum, tx('First read'));
    sum.createDiv({ text: `${first.time} · ${tx(first.title)}` });
    const tones = { hit: 'gain', held: 'gain', working: 'gain', reached: 'gain', partial: 'lose', invalidated: 'lose' };
    const names = { open: 'Open', working: 'Working', hit: 'Targets reached', held: 'Held', reached: 'First target reached', partial: 'Reached, then failed', invalidated: 'Invalidated', missed: 'Missed', none: 'No direction called', nodata: 'No price line to check' };
    sum.createSpan({ cls: `vk-tvb-tag ${tones[out.status] === 'lose' ? 'is-down' : tones[out.status] === 'gain' ? 'is-up' : ''}`, text: tx(names[out.status]) });
    card.createDiv({ cls: 'vk-note', text: bt('Said at {a}: {b} Confluence then: {c} of {d}.', { a: first.time, b: first.headline, c: first.score.agree, d: first.score.checked }) });
    const lines = card.createDiv({ cls: 'vk-tvb-lean' });
    const px = (x) => tvPx(x);
    if (first.invalid) lines.createDiv({ text: `${tx(first.wrong)} ${bt(first.invalid.dir === 'above' ? 'Line: above {a}.' : 'Line: below {a}.', { a: px(first.invalid.price) })}` });
    if (out.invalidAt) lines.createDiv({ text: bt('Invalidated at {a}, price {b}. The read no longer stands.', { a: hm(out.invalidAt), b: px(out.invalidPx) }) });
    for (const f of out.facts) {
      if (f.target !== undefined) lines.createDiv({ text: f.at ? bt('Target {a}: reached at {b}.', { a: px(f.target), b: hm(f.at) }) : bt('Target {a}: {b}% of the way.', { a: px(f.target), b: Math.round(f.progress * 100) }) });
      else if (f.adverse !== undefined) lines.createDiv({ text: bt('Worst move against it: {a} points.', { a: f.adverse }) });
      else if (f.range !== undefined) lines.createDiv({ text: bt('Furthest from the first read: {a} of about {b} points expected.', { a: f.range, b: first.emPts }) });
    }
    if (out.now !== undefined) lines.createDiv({ text: bt('Price now {a}, {b} points from the first read.', { a: px(out.now), b: `${out.move > 0 ? '+' : ''}${out.move}` }) });
    if (out.status === 'working' || out.status === 'hit' || out.status === 'held') {
      const still = conf ? conf.checks.filter((c) => first.votes[c.id] === 'agree' && c.vote === 'agree').map((c) => c.label) : [];
      if (still.length) lines.createDiv({ text: bt('Still holding it up: {a}.', { a: still.join(', ') }) });
    }
    const ch = tvReadChanges(first, br, conf, leaf, b);
    if (ch && ch.same) lines.createDiv({ text: tx('Nothing has changed since the first read.') });
    else if (ch) {
      if (ch.leafChanged) lines.createDiv({ text: bt('The call changed: {a} is now {b}.', { a: tx(first.title), b: tx(leaf.title) }) });
      if (ch.pivotMoved) lines.createDiv({ text: bt('The pivot moved from {a} to {b}.', { a: px(first.pivot), b: px(ch.pivot) }) });
      for (const w of ch.walls || []) lines.createDiv({ text: bt('{a}: {b} to {c}.', { a: tx(w.name), b: px(w.from), c: px(w.to) }) });
      for (const f of ch.flips.slice(0, 4)) lines.createDiv({ text: bt('{a}: {b} to {c}. {d}', { a: f.label, b: tx(f.from === 'agree' ? 'agreed' : f.from === 'against' ? 'was against' : 'had no say'), c: tx(f.to === 'agree' ? 'agrees' : f.to === 'against' ? 'against' : 'no say'), d: f.note }) });
    }
    if (out.closed && first.final !== out.status) this.plugin.closeTvRead(first, out.status);
    const past = Object.values(this.plugin.settings.tvReads || {}).filter((r) => r.ticker === first.ticker && r.final && r.date !== first.date && r.unit !== r.ticker); // a read kept in ETF prices was never checked
    if (past.length) {
      const n = (f) => past.filter((r) => f.includes(r.final)).length;
      card.createDiv({ cls: 'vk-note', text: bt('Earlier days kept: {a} of {b} reached a target or held, {c} were invalidated.', { a: n(['hit', 'held', 'reached', 'partial']), b: past.length, c: n(['invalidated']) }) });
    }
    card.createDiv({ cls: 'vk-note', text: tx('Kept as it was said at the first load after 09:35. It is checked against the future\'s price, so it needs the drift price line.') });
  }

  /** The smiles of every expiry as one surface: strike across, expiry going back, IV up. Drag to turn it. */
  surfaceCard(root, b, grid, c) {
    const card = vkCard(root, { label: tx('Volatility surface'), cls: 'vk-tvo-chart vk-tvb-surf' });
    const split = card.createDiv({ cls: 'vk-tvb-surfsplit' });
    const canvas = split.createDiv().createEl('canvas', { attr: { role: 'img', tabindex: '0', 'aria-label': tx('Volatility surface') } });
    this.surfaceRead(split, b, c);
    const all = grid.rows.flatMap((r) => r.iv).filter((v) => v !== null).sort((a, z) => a - z);
    // the same day's far wings run many times higher than the rest: heights stop at the 97th percentile
    const lo = all[0], hi = all[Math.floor((all.length - 1) * 0.97)] || lo + 1;
    const nk = grid.strikes.length, ne = grid.rows.length;
    let turn = this.surfTurn === undefined ? -0.6 : this.surfTurn, from = null;
    const draw = () => {
      const W = canvas.clientWidth, H = canvas.clientHeight, dpr = window.devicePixelRatio || 1;
      if (!W || !H) return;
      canvas.width = W * dpr; canvas.height = H * dpr;
      const g = canvas.getContext('2d');
      g.scale(dpr, dpr);
      const ink = getComputedStyle(canvas).color, cos = Math.cos(turn), sin = Math.sin(turn), size = Math.min(W / 2.9, H / 1.7);
      // x: strike, z: expiry (nearest in front), y: IV, each about -1..1; turned about the upright axis, seen from above
      const at = (x, z, y) => {
        const u = x * cos - z * sin, v = x * sin + z * cos;
        return { x: W / 2 + u * size, y: H * 0.56 + v * size * 0.42 - y * size * 0.95, depth: v };
      };
      const pt = (i, j) => (grid.rows[j].iv[i] === null ? null
        : at((i / (nk - 1)) * 2 - 1, 1 - (j / (ne - 1)) * 2, (Math.min(grid.rows[j].iv[i], hi) - lo) / (hi - lo || 1) - 0.35));
      const quads = [];
      for (let j = 0; j + 1 < ne; j++) for (let i = 0; i + 1 < nk; i++) {
        const q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)];
        if (q.every(Boolean)) quads.push({ q, depth: q.reduce((s, p) => s + p.depth, 0), h: (Math.min(grid.rows[j].iv[i], hi) - lo) / (hi - lo || 1) });
      }
      const back = card.closest('.vk-card') || card, bg = getComputedStyle(back).getPropertyValue('--tvj-bg').trim() || '#000';
      for (const { q, h } of quads.sort((m, n) => m.depth - n.depth)) {
        g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath();
        g.globalAlpha = 1; g.fillStyle = bg; g.fill();
        g.globalAlpha = 0.06 + 0.5 * h; g.fillStyle = ink; g.fill();
        g.globalAlpha = 0.35; g.strokeStyle = ink; g.lineWidth = 0.6; g.stroke();
      }
      g.globalAlpha = 0.75; g.fillStyle = ink; g.font = '11px "Geist Mono", monospace'; g.textAlign = 'center';
      const label = (text, x, z) => { const p = at(x, z, -0.55); g.fillText(text, Math.max(28, Math.min(W - 28, p.x)), Math.max(12, Math.min(H - 4, p.y))); };
      label(c.price(grid.strikes[0]), -1, 1.15); label(c.price(grid.strikes[nk - 1]), 1, 1.15);
      label(`${grid.rows[0].dte}${tx('d')}`, 1.18, 1); label(`${grid.rows[ne - 1].dte}${tx('d')}`, 1.18, -1);
    };
    const set = (v) => { turn = Math.max(-1.4, Math.min(1.4, v)); this.surfTurn = turn; draw(); };
    canvas.addEventListener('pointerdown', (e) => { from = { x: e.clientX, turn }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (from) set(from.turn + (e.clientX - from.x) / 180); });
    canvas.addEventListener('pointerup', () => { from = null; });
    canvas.addEventListener('pointercancel', () => { from = null; });
    canvas.addEventListener('keydown', (e) => { const step = { ArrowLeft: -0.15, ArrowRight: 0.15 }[e.key]; if (step) { e.preventDefault(); set(turn + step); } });
    new ResizeObserver(draw).observe(canvas);
    card.createDiv({ cls: 'vk-note', text: bt('Strike across, days to expiry going back, IV upward ({a}% to {b}%; higher wings are cut). Drag to turn.', { a: Math.round(lo), b: Math.round(hi) }) });
  }

  /** Beside the surface: what it is pricing, in three sentences, then the move and range by expiry. */
  surfaceRead(parent, b, c) {
    const d = b.opt, r = tvSurfaceRead(d.term, d.vol && d.vol.spot);
    if (!r) return;
    const side = parent.createDiv({ cls: 'vk-tvb-surfread' });
    const part = (label, text) => { const el = side.createDiv(); vkLabel(el, tx(label)); el.createDiv({ text }); };
    part('Priced a day, next expiry', r.day.pts === null ? bt('About ±{p}% in a day.', { p: r.day.pct }) : bt('About ±{n} points ({p}%) a day, from the {e} expiry.', { n: c.pts(r.day.pts), p: r.day.pct, e: r.near.expiry.slice(5) }));
    if (r.shape) part('Across expiries', bt({
      front: 'The near expiry is {g} points above the month: movement is priced now. Expect wider swings.',
      back: 'The near expiry is {g} points under the month: calm is priced for now, more later.',
      flat: 'Near and month are level: nothing special is priced into the next expiry.',
    }[r.shape], { g: Math.abs(r.gap) }));
    if (r.lean) part('Skew, next expiry', bt({
      puts: 'Puts are {s} points over calls: heavy demand for downside cover. A fall would likely be fast.',
      calls: 'Calls are about as dear as puts ({s}): upside is being chased. Do not count on a slow grind.',
      normal: 'Puts are {s} points over calls: the usual lean, no side is in a hurry.',
    }[r.lean], { s: r.skew }));
    const list = side.createDiv({ cls: 'vk-tvb-surfexp' });
    vkLabel(list, tx('By expiry'));
    for (const e of r.expiries) {
      const row = list.createDiv();
      row.createSpan({ text: `${e.expiry.slice(5)} · ${e.dte}${tx('d')}` });
      row.createSpan({ text: e.em === null ? `${e.iv}%` : `±${c.pts(e.em)}` });
      row.createSpan({ cls: 'vk-note', text: e.low === null || e.high === null ? '' : `${c.price(e.low)} – ${c.price(e.high)}` });
    }
    side.createDiv({ cls: 'vk-note', text: tx('What options are pricing, not a forecast of direction.') });
  }

  /** IV rank on a track (with the percentile as a tick), the skew, and constant-maturity IV as five dots. */
  volStrip(parent, d) {
    const r = d.ivRank;
    if (r && r.rank !== null) {
      const row = parent.createDiv({ cls: 'vk-tvb-vrow' });
      const name = row.createDiv({ cls: 'vk-tvb-fname' });
      vkLabel(name, tx('IV rank'));
      name.createSpan({ cls: 'vk-tvb-fsub', text: [r.pct !== null && `${tx('percentile')} ${r.pct}`, r.iv30 !== null && `IV30 ${r.iv30}%`].filter(Boolean).join(' · ') });
      tvTrack(row, r.rank, r.pct, `${tx('IV rank')} ${r.rank}${r.pct !== null ? `, ${tx('percentile')} ${r.pct}` : ''}`);
      row.createSpan({ cls: 'vk-tvb-fval', text: `${tx('rank')} ${r.rank}` });
    }
    if (d.skew30 !== null && d.skew30 !== undefined) vkChip(parent.createDiv({ cls: 'vk-tvb-chips' }), `${tx('30-day')} 25Δ skew ${d.skew30}`);
    if (d.cm.length > 1) this.cmChart(parent, d.cm);
  }

  /** Constant-maturity IV: one dot per horizon (7d, 14d, …), joined by a line, the figure above and the horizon below. */
  cmChart(parent, cm) {
    const ivs = cm.map((p) => p[1]), lo = Math.min(...ivs), hi = Math.max(...ivs);
    tvChart(parent, 92, `IV: ${cm.map(([days, iv]) => `${days}${tx('d')} ${iv}%`).join(', ')}`, (svg, W) => {
      const X = (i) => 28 + (i / (cm.length - 1)) * (W - 56), Y = (v) => 34 + (1 - (v - lo) / (hi - lo || 1)) * 22;
      svgEl(svg, 'path', { d: cm.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(''), class: 'vk-tvb-cmline' });
      cm.forEach(([days, iv], i) => {
        svgEl(svg, 'circle', { cx: X(i), cy: Y(iv), r: 4, class: 'vk-tvb-cmdot' });
        tvText(svg, X(i), Y(iv) - 11, `${iv}%`, 'vk-tvb-cmval', 'middle');
        tvText(svg, X(i), 84, `${days}${tx('d')}`, 'vk-tvb-axis', 'middle');
      });
    }, 'vk-tvb-cm');
  }

  /** The strike profile and, under it, one line that reads it. */
  exposureChart(parent, exp, metric, spot, c, marks) {
    if (!tvProfile(parent, exp, metric, spot, c, marks)) return;
    const line = tvProfileReading(exp, metric, spot, c);
    if (line) parent.createDiv({ cls: 'vk-note', text: line });
    if (metric === 'gex' && spot) {
      // where the gamma sits: the side with more positive gamma holds price; a lot of negative gamma on one side is where moves speed up
      const { rows } = tvExposureRows(exp, 'gex', spot, 1);
      const sum = (f) => rows.filter(f).reduce((a, r) => a + (r.net || 0), 0);
      const up = sum((r) => r.k > spot), dn = sum((r) => r.k < spot);
      parent.createDiv({ cls: 'vk-note', text: bt('Gamma above price {a}, below {b}: {c}', { a: tvMoney(up), b: tvMoney(dn), c: tx(up > 0 && dn > 0 ? 'both sides hold price' : up > 0 ? 'the upside holds price, the downside does not' : dn > 0 ? 'the downside holds price, the upside does not' : 'neither side holds price: moves can run') }) });
    }
  }

  /** A line chart in SVG, drawn at the box's real width: series [{ name, cls, dots, pts: [[x, y]] }], fmt { x, y } for the axis labels,
   *  an optional vertical line at fmt.vline and a shaded stretch fmt.band [x0, x1]; fmt.h sets the height, fmt.bare leaves the x labels to the chart below.
   *  A series with `dots` gets a dot per point. A legend names the series. */
  lineChart(parent, series, fmt) {
    const all = series.flatMap((s) => s.pts);
    if (all.length < 2) return;
    const L = 44, R = 12, T = 10, B = fmt.bare ? 8 : 26, H = fmt.h || 220;
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    const [x0, x1] = fmt.domain || [Math.min(...xs), Math.max(...xs)], yPad = (Math.max(...ys) - Math.min(...ys)) * 0.08 || 1;
    const y0 = Math.min(...ys) - yPad, y1 = fmt.yMax !== undefined ? fmt.yMax : Math.max(...ys) + yPad; // yMax cuts far wings that would squash the rest
    tvChart(parent, H, series.map((s) => s.name).join(', '), (svg, W) => {
      const X = (v) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R), Y = (v) => T + (1 - (Math.min(v, y1) - y0) / (y1 - y0 || 1)) * (H - T - B);
      if (fmt.band) svgEl(svg, 'rect', { x: X(fmt.band[0]), y: T, width: Math.max(1, X(fmt.band[1]) - X(fmt.band[0])), height: H - T - B, class: 'vk-tvb-band' });
      for (let i = 0; i <= 3; i++) {
        const v = y0 + ((y1 - y0) * i) / 3, y = Y(v);
        svgEl(svg, 'line', { x1: L, x2: W - R, y1: y, y2: y, class: 'vk-tvo-grid' });
        svgEl(svg, 'text', { x: L - 6, y: y + 3.5, class: 'vk-tvo-axis', 'text-anchor': 'end' }).textContent = fmt.y(Math.round(v * 10) / 10);
      }
      const ticks = W < 440 ? 2 : 4;
      for (let i = 0; i <= ticks && !fmt.bare; i++) {
        const v = x0 + ((x1 - x0) * i) / ticks;
        svgEl(svg, 'text', { x: X(v), y: H - 8, class: 'vk-tvo-axis', 'text-anchor': i === 0 ? 'start' : i === ticks ? 'end' : 'middle' }).textContent = fmt.x(Math.round(v * 100) / 100);
      }
      if (fmt.vline && fmt.vline >= x0 && fmt.vline <= x1) {
        svgEl(svg, 'line', { x1: X(fmt.vline), x2: X(fmt.vline), y1: T, y2: H - B, class: 'vk-tvo-vline' });
        svgEl(svg, 'text', { x: X(fmt.vline) + (X(fmt.vline) > W - 110 ? -4 : 4), y: T + 10, class: 'vk-tvo-axis vk-tvo-vlabel', 'text-anchor': X(fmt.vline) > W - 110 ? 'end' : 'start' }).textContent = fmt.vlabel || '';
      }
      for (const s of series) {
        if (s.pts.length < 2) continue;
        const pts = [...s.pts].sort((a, b) => a[0] - b[0]);
        svgEl(svg, 'path', { d: pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(''), class: `vk-tvo-path ${s.cls}` });
        if (s.dots) for (const p of pts) svgEl(svg, 'circle', { cx: X(p[0]), cy: Y(p[1]), r: 3.5, class: `vk-tvo-pt ${s.cls}` });
      }
    }, 'vk-tvo-line');
    const legend = parent.createDiv({ cls: 'vk-tvo-line vk-tvo-legend' });
    for (const s of series) if (s.name) legend.createSpan({ cls: s.cls, text: s.name });
  }

  /** A past session, frame by frame: pick a day and a step, then slide (or play) through it. */
  optReplay(root, b) {
    const rp = this.replay;
    if (rp.ticker !== b.ticker) Object.assign(rp, { ticker: b.ticker, date: '', data: null, i: 0, days: null, err: '' });
    const bar = root.createDiv({ cls: 'vk-tvo-controls' });
    if (!rp.days) {
      bar.createSpan({ cls: 'tvj-muted', text: tx('Loading…') });
      this.plugin.loadTvHistory(b.ticker).then((days) => { rp.days = days; }, (e) => { rp.days = []; rp.err = e.message; })
        .then(() => { if (this.section === 'replay' && this.contentEl.isConnected) softRender(this, () => this.renderBody()); });
      return;
    }
    if (!rp.days.length) { root.createEl('p', { cls: 'tvj-muted', text: rp.err || tx('TrueVision has nothing for this yet.') }); return; }
    if (!rp.date) rp.date = rp.days[0].date;
    const pick = bar.createEl('select', { cls: 'dropdown vk-tvo-day', attr: { 'aria-label': tx('Day') } });
    for (const d of rp.days) { const o = pick.createEl('option', { text: `${d.date} · ${d.first}–${d.last}`, value: d.date }); if (d.date === rp.date) o.selected = true; }
    pick.value = rp.date;
    pick.addEventListener('change', () => { rp.date = pick.value; });
    vkTabs(bar, [[5, `5 ${tx('min')}`], [15, `15 ${tx('min')}`], [30, `30 ${tx('min')}`]], rp.step, (k) => { rp.step = k; vkTabsSet(steps, k); });
    const steps = bar.lastChild;
    const go = vkButton(bar, tx(rp.loading ? 'Loading…' : 'Load day'), async () => {
      this.stopReplay();
      rp.loading = true; go.disabled = true;
      try { rp.data = await this.plugin.loadTvReplay(b.ticker, rp.date, rp.step); rp.i = 0; rp.err = ''; } catch (e) { rp.data = null; rp.err = e.message; }
      rp.loading = false;
      if (this.section === 'replay' && this.contentEl.isConnected) softRender(this, () => this.renderBody());
    }, { kind: 'secondary', icon: 'history' });
    go.disabled = !!rp.loading;
    if (rp.err) root.createEl('p', { cls: 'tvj-muted', text: rp.err });
    const data = rp.data;
    if (!data || data.ticker !== b.ticker) return;
    const play = root.createDiv({ cls: 'vk-tvo-player' });
    const btn = vkButton(play, tx('Play'), () => (this.replayTimer ? this.stopReplay() : this.playReplay()), { kind: 'secondary', icon: 'play', iconOnly: true });
    const slider = play.createEl('input', { cls: 'vk-tvo-slider', attr: { type: 'range', min: '0', max: String(data.frames.length - 1), step: '1', 'aria-label': tx('Minute') } });
    slider.value = String(rp.i);
    const when = play.createSpan({ cls: 'vk-tvo-when' });
    const frame = root.createDiv({ cls: 'vk-tvo-frame' });
    this.replayUi = { btn, slider, when, frame, data };
    slider.addEventListener('input', () => { rp.i = +slider.value; this.paintFrame(); });
    this.paintFrame();
  }
  /** Draws the replay's current frame in place: the minute, the totals, the walls and the chart. */
  paintFrame() {
    const ui = this.replayUi, rp = this.replay;
    if (!ui || !ui.frame.isConnected) return;
    const data = ui.data, f = tvReplayFrame(data, rp.i);
    if (!f) return;
    const r = this.unit === 'etf' ? null : data.ratio, fut = data.future;
    const c = { r, fut, price: (x) => (x === null || x === undefined ? '—' : r ? futTick(fut, x * r).toFixed(2) : String(x)) };
    ui.slider.value = String(rp.i);
    ui.when.setText(`${data.date} ${f.minute} ET · ${tx('Spot')} ${c.price(f.spot)}`);
    const box = ui.frame;
    // keep the frame's height while it is rebuilt: an emptied frame shortens the page and the scroll jumps to the top
    box.style.minHeight = `${box.offsetHeight}px`;
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => { box.style.removeProperty('min-height'); }));
    box.empty();
    this.replayTimeline(box, data, ui);
    const card = vkCard(box, { label: `${tx('Dealer force')} · 0DTE`, cls: 'vk-tvb-forcecard' });
    this.forceGauges(card, f.totals, f.totals.gex < 0);
    const chips = box.createDiv({ cls: 'vk-tvb-chips' });
    for (const [label, k] of [['Call wall', f.callWall], ['Put wall', f.putWall], ['Biggest gamma', f.node]]) if (k !== null && k !== undefined) vkChip(chips, `${tx(label)} ${c.price(k)}`);
    const metric = ['gex', 'dex', 'vex', 'cex'].includes(this.expMetric) ? this.expMetric : 'gex';
    const bar = box.createDiv({ cls: 'vk-tvo-controls' });
    vkTabs(bar, [['gex', 'GEX'], ['dex', 'DEX'], ['vex', tx('Vanna')], ['cex', tx('Charm')]], metric, (k) => { this.expMetric = k; this.paintFrame(); });
    const chart = vkCard(box, { label: `0DTE · ${tx('by strike')} · $M`, cls: 'vk-tvo-chart' });
    this.exposureChart(chart, f.exposure, metric, f.spot, c, null);
  }
  /** The day on one strip: the spot as a line, net 0DTE gamma per minute as dots (up colour positive, down colour negative, bigger when larger),
   *  and the playhead at the minute shown. Tap it to jump there. */
  replayTimeline(parent, data, ui) {
    if (!ui.series) ui.series = data.frames.map((_, i) => tvReplayFrame(data, i)).filter(Boolean);
    const S = ui.series, n = S.length, rp = this.replay;
    if (n < 2) return;
    const spots = S.map((f) => f.spot), lo = Math.min(...spots), hi = Math.max(...spots), big = Math.max(...S.map((f) => Math.abs(f.totals.gex))) || 1;
    const card = vkCard(parent, { label: tx('Day'), cls: 'vk-tvb-timecard' });
    const wrap = tvChart(card, 104, `${tx('Spot')} ${spots[0]} → ${spots[n - 1]}`, (svg, W) => {
      const X = (i) => 12 + (i / (n - 1)) * (W - 24), Y = (v) => 10 + (1 - (v - lo) / (hi - lo || 1)) * 44;
      svgEl(svg, 'path', { d: S.map((f, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(f.spot).toFixed(1)}`).join(''), class: 'vk-tvb-cmline' });
      S.forEach((f, i) => {
        const g = f.totals.gex;
        const dot = svgEl(svg, 'circle', { cx: X(i), cy: 76, r: 2 + 4 * (Math.abs(g) / big), class: `vk-tvb-tdot ${g > 0 ? 'is-up' : g < 0 ? 'is-down' : ''}` });
        svgEl(dot, 'title').textContent = `${f.minute} · ${tx('Spot')} ${f.spot} · ${tx('Net GEX 0DTE')} ${tvMoney(g)}`;
      });
      svgEl(svg, 'line', { x1: X(rp.i), x2: X(rp.i), y1: 4, y2: 90, class: 'vk-tvb-head' });
      tvText(svg, 12, 100, S[0].minute, 'vk-tvb-axis');
      tvText(svg, W - 12, 100, S[n - 1].minute, 'vk-tvb-axis', 'end');
    }, 'vk-tvb-time');
    wrap.addEventListener('click', (e) => {
      const r = wrap.getBoundingClientRect();
      rp.i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - 12) / ((r.width - 24) || 1)) * (n - 1))));
      this.paintFrame();
    });
  }
  playReplay() {
    const ui = this.replayUi;
    if (!ui) return;
    if (this.replay.i >= ui.data.frames.length - 1) this.replay.i = 0;
    setIcon(ui.btn.querySelector('.vk-btn-icon') || ui.btn, 'pause');
    ui.btn.setAttribute('aria-label', tx('Pause'));
    this.replayTimer = window.setInterval(() => {
      if (!ui.frame.isConnected || this.replay.i >= ui.data.frames.length - 1) return this.stopReplay();
      this.replay.i += 1;
      this.paintFrame();
    }, 700);
  }
  stopReplay() {
    if (this.replayTimer) window.clearInterval(this.replayTimer);
    this.replayTimer = null;
    const ui = this.replayUi;
    if (ui && ui.btn) { setIcon(ui.btn.querySelector('.vk-btn-icon') || ui.btn, 'play'); ui.btn.setAttribute('aria-label', tx('Play')); }
  }
  async onClose() { this.stopReplay(); }

  /** Level | future | ETF | vs spot | strength, high to low, coloured by kind. */
  levelTable(parent, b, levels) {
    return this.ladder(parent, b, levels);
  }

  /** Vision: the levels as a ladder, high to low, one rung per price, with the spot line between above and below. */
  ladder(parent, b, levels, cut) {
    const all = tvLadder(levels, b), rungs = cut ? cut(all) : all, at = tvLadderSpotIndex(rungs), onFuture = !!b.ratio;
    const signed = (n, d) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(d)}`;
    const shown = (r) => (onFuture && r.future !== null ? r.future.toFixed(2) : String(r.etf));
    const spotPrice = b.spot ? (onFuture ? futTick(b.future, b.spot * b.ratio).toFixed(2) : String(b.spot)) : '';
    if (b.spot && !cut) { // cut for a picture, the answer above already names the next ones
      // where price sits: the next level each way, with spot between them
      const near = parent.createDiv({ cls: 'vk-tv-near' });
      const cell = (label, r, cls) => {
        const el = near.createDiv({ cls: `vk-tv-cell ${cls}` });
        vkLabel(el, tx(label));
        el.createDiv({ cls: 'vk-tv-cellpx', text: r ? shown(r) : '—' });
        if (r) el.createDiv({ cls: 'vk-note', text: `${r.names.map((n) => n.name).join(' · ')} · ${signed(r.pts, onFuture ? 0 : 2)}` });
      };
      cell('Next below', rungs.find((r) => r.nearest === 'down'), 'is-below');
      const mid = near.createDiv({ cls: 'vk-tv-cell is-spot' });
      vkLabel(mid, tx('Spot'));
      mid.createDiv({ cls: 'vk-tv-cellpx', text: spotPrice });
      if (b.em) {
        const at1 = (x) => (onFuture ? futTick(b.future, x * b.ratio).toFixed(2) : String(Math.round(x * 100) / 100));
        mid.createDiv({ cls: 'vk-note', text: `${tx('Expected move')} ${at1(b.spot - b.em)} – ${at1(b.spot + b.em)}` });
      }
      cell('Next above', rungs.find((r) => r.nearest === 'up'), 'is-above');
    }
    const side = (n) => { const r = rungs.find((x) => x.names.some((y) => y.name === n)); return r ? r.side : ''; };
    if (!cut && side('Hau flip') && side('Zero gamma') && side('Hau flip') !== side('Zero gamma') && side('Hau flip') !== 'at' && side('Zero gamma') !== 'at') parent.createDiv({ cls: 'vk-note vk-tv-split', text: tx('Hau flip and zero gamma sit on opposite sides of price: the dealer line is a zone here, not one price.') });
    const box = parent.createDiv({ cls: 'vk-tv-ladder' });
    const spotLine = () => {
      if (!b.spot) return;
      const line = box.createDiv({ cls: 'vk-tv-spot' });
      line.createSpan({ cls: 'vk-tv-spot-label', text: tx('Spot') });
      line.createSpan({ cls: 'vk-tv-spot-price', text: spotPrice });
    };
    const said = new Set(); // a sentence already on a rung above is not said twice
    rungs.forEach((r, i) => {
      if (i === at) spotLine();
      // out of today's reach: kept, but quiet and without its note
      const far = !!(b.spot && b.em) && !r.inEm && !r.nearest && Math.abs(r.etf - b.spot) > 2 * b.em;
      const row = box.createDiv({ cls: `vk-tv-rung is-${r.kind}${r.nearest ? ' is-near' : ''}${r.inEm ? ' is-em' : ''}${far ? ' is-far' : ''}${r.layers > 1 ? ' is-stack' : ''}${r.weak ? ' is-weak' : ''}` });
      row.createSpan({ cls: 'vk-tv-dot', attr: { role: 'img', 'aria-label': `${tx('Strength')}: ${r.strength}`, style: `--s:${Math.min(4, r.strength)}` } });
      const price = row.createDiv({ cls: 'vk-tv-price' });
      price.createSpan({ cls: 'vk-tv-big', text: onFuture && r.future !== null ? r.future.toFixed(2) : String(r.etf) });
      if (onFuture) price.createSpan({ cls: 'vk-tv-etf', text: `${b.ticker} ${r.etf}` });
      const names = row.createDiv({ cls: 'vk-tv-names' });
      for (const n of r.names) names.createSpan({ cls: `vk-tv-chip is-${n.kind}`, text: n.name });
      if (r.layers > 1) names.createSpan({ cls: 'vk-tv-chip is-stack', text: bt('{a} layers agree', { a: r.layers }) });
      const note = far ? '' : tvRungNote(r.names);
      if (note && !said.has(note)) names.createDiv({ cls: 'vk-note vk-tv-why', text: tx(note) });
      said.add(note);
      const dist = row.createDiv({ cls: `vk-tv-dist is-${r.side}` });
      if (r.pts !== null) {
        dist.createSpan({ cls: 'vk-tv-pts', text: signed(r.pts, onFuture ? 0 : 2) });
        dist.createSpan({ cls: 'vk-tv-pct', text: `${signed(r.pct, 2)}%` });
      }
    });
    if (at === rungs.length) spotLine();
    // a cut for a picture leaves rungs out: each one is still named
    const cutOff = all.filter((r) => !rungs.includes(r)).map((r) => (onFuture && r.future !== null ? r.future.toFixed(2) : String(r.etf)));
    if (cutOff.length) parent.createDiv({ cls: 'vk-note', text: bt('Not drawn here: {a}. All are under Every level.', { a: cutOff.join(', ') }) });
    if (b.em && b.spot) parent.createDiv({ cls: 'vk-tv-key', text: `${tx('Bright edge: inside the expected move')} ±${onFuture ? (b.em * b.ratio).toFixed(0) : b.em} · ${tx('A level is a place to watch, not a hard stop.')}` });
  }
}
