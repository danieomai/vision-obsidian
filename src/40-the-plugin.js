// Built into dist/vision/main.js by scripts/build.sh so Community Plugin installs work without fonts/ or art/ folders.
const BUNDLED_FONTS_B64 = {};
const BUNDLED_ART_DATA = null;
function decodeB64Bytes(b64) {
  if (!b64) return null;
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}
/** Takes a note, picture or folder away as the person chose in Obsidian (Files and links: Deleted files); before 1.6.6, to the computer's bin. */
const toTrash = (app, file) => (app.fileManager && app.fileManager.trashFile ? app.fileManager.trashFile(file) : app.vault.trash(file, true));
const pause = (ms) => new Promise((r) => window.setTimeout(r, ms));

class TrueVisionJournalPlugin extends ObsidianPlugin {
  async onload() {
    // start-up timing, for the diagnostics note: marks along the way, and every long task (50ms+) of the first seconds
    try {
      performance.mark('vision:onload');
      this.startupTasks = [];
      const po = new PerformanceObserver((l) => this.startupTasks.push(...l.getEntries().map((e) => [Math.round(e.startTime), Math.round(e.duration)])));
      po.observe({ type: 'longtask', buffered: true });
      window.setTimeout(() => po.disconnect(), 12000);
    } catch { /* no performance timeline */ }
    const saved = await this.loadSettings();
    this.loadMusicLast(); // the last song waits, paused, where the now-playing shows
    { const paintDock = () => this.paintDockMusic(); this.nowListeners = this.nowListeners || new Set(); this.nowListeners.add(paintDock); this.register(() => this.nowListeners.delete(paintDock)); }
    // the plugin's mark on <body> goes on first of all: a screen drawn while the rest of start-up is still awaited (fonts,
    // the firm list) is then already Vision's, not a half-styled list
    if (document.body.setAttribute) document.body.setAttribute('data-tvj-look', 'liquid');
    // Apply motion choice before the intro runs (Windows reduced-motion / full-motion override).
    MOTION_CHOICE = ['full', 'light', 'reduced'].includes(this.settings.motion) ? this.settings.motion : 'auto';
    bodyClass('tvj-motion-full', MOTION_CHOICE === 'full');
    // the type is in before the first screen or the start-up film draws: no system-font flash or reflow when it arrives.
    // The faces load side by side; the film starts as soon as they are ready.
    const fonts = this.loadFonts();
    await fonts;
    if (!this.fileTrouble) playVisionIntro(this); // the start-up film, before any screen draws
    // the first paint of a cold start is already the framed Vision one: the saved layout says which tab was in front, so the frame
    // class goes on before any screen draws (the old last-time flag is only a fallback)
    try {
      const w = JSON.parse(await this.app.vault.adapter.read(`${this.app.vault.configDir}/workspace.json`));
      const find = (node) => (!node || typeof node !== 'object' ? null : node.id === w.active && node.state ? node.state.type : (Array.isArray(node.children) ? node.children.map(find).find(Boolean) : null) || null);
      const type = find(w.main);
      if (liquidFrameOn(type)) document.body.classList.add('tvj-lq-frame');
    } catch { /* no saved layout */ }
    await this.loadChallengeCatalog();
    this.source = 'own'; // 'own' or the folder of an imported package being reviewed
    this.applyLanguage();
    // the trade cache first: applyStyle can draw the dock, which counts trades (a plugin reload over a Vision screen threw here)
    this.dataCache = new Map();
    this.journalPaths = new Set();
    this.applyStyle();
    const motionPreference = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionPreference) {
      const syncMotionPreference = () => this.applyStyle();
      if (motionPreference.addEventListener) {
        motionPreference.addEventListener('change', syncMotionPreference);
        this.register(() => motionPreference.removeEventListener('change', syncMotionPreference));
      } else if (motionPreference.addListener) {
        motionPreference.addListener(syncMotionPreference);
        this.register(() => motionPreference.removeListener(syncMotionPreference));
      }
    }
    this.whenStyled();
    this._lastObsScheme = obsidianScheme();
    this.registerEvent(this.app.workspace.on('css-change', () => {
      const nextScheme = obsidianScheme();
      if (nextScheme !== this._lastObsScheme) {
        this._lastObsScheme = nextScheme;
        this.applyStyle();
      }
    }));
    // Settings opens in its own window: carry the true look into it the moment it opens
    this.registerEvent(this.app.workspace.on('window-open', () => this.mirrorToPopouts()));
    const settings = this.app.setting;
    if (settings && typeof settings.open === 'function') {
      const open = settings.open;
      settings.open = (...args) => { const out = open.apply(settings, args); this.mirrorToPopouts(); window.setTimeout(() => this.mirrorToPopouts(), 150); return out; };
      this.register(() => { settings.open = open; });
    }
    watchKeyboard(this); // phones: keep what you type in, and Save, above the keyboard
    watchSelects(this); // every dropdown becomes a pill that opens a sheet
    payoutsSource = () => this.settings.payouts || [];
    importZonesSource = () => this.settings;
    demoAccountsNow = () => demoAccountsOf(this.settings.accountInfo);
    breachedAccountsNow = () => this.breachedAccounts();
    // a bundled background is read straight from the plugin's folder, so it can show at once, before the vault is listed;
    // and the three-column frame is put back the way it was last time, so the first paint is already the finished one
    if (wallPresetKey(this.settings.wallpaperPreset)) this.applyWallpaper();
    try { if (window.localStorage.getItem('tvj-lq-frame') === '1') document.body.classList.add('tvj-lq-frame'); } catch { /* no storage */ }
    this.app.workspace.onLayoutReady(() => this.applyWallpaper()); // the vault's files are listed by then
    watchPopouts(this); // a page in its own window wears the same theme and fonts as the main one
    // a background video follows the screens: opened, closed, moved or brought to the front (a moment later, once a
    // new screen has drawn itself)
    // (the liquid metal background follows them the same way)
    // (a switch of page fires several of these events at once: one pass, 60 ms after the last)
    const syncVideos = () => { if (this.wallVideoUrl || metalOn(this.settings)) calmLater('videos', 60, () => { this.syncWallVideos(); syncMetal(this); }); };
    this.registerEvent(this.app.workspace.on('layout-change', syncVideos));
    this.registerEvent(this.app.workspace.on('active-leaf-change', syncVideos));
    this.registerDomEvent(document, 'visibilitychange', syncVideos);
    this.registerDomEvent(document, 'visibilitychange', () => this.noticeQuietFile()); // a settings file that came without a word is read when Obsidian is left or comes back
    // how far a screen has scrolled, 0 at the top to 1 after 48px: a fade under the header can follow it,
    // so it phases in and out with the page. It is set on the header, the one place that reads it, and only when it
    // changes: set on the screen it restyled the whole screen at every step of a scroll (felt most on a phone).
    // what was pressed last: a tab change holds still what sits above the row that was pressed (see smoothly)
    this.registerDomEvent(document, 'pointerdown', (evt) => { TVJ_PRESS = { el: evt.target, at: Date.now() }; }, { capture: true, passive: true });
    // hover tooltips only on icons: set before Obsidian's own (bubbling) tooltip listener reads it
    this.registerDomEvent(document, 'mouseover', (evt) => iconTipsOnly(evt.target), { capture: true, passive: true });
    this.registerDomEvent(document, 'scroll', (evt) => {
      const el = evt.target;
      if (!el || !el.classList || !el.classList.contains('tvj-dashboard')) return;
      const o = Math.min(1, Math.max(0, el.scrollTop / 48)).toFixed(2);
      const head = el.firstElementChild && el.firstElementChild.classList.contains('tvj-head') ? el.firstElementChild : null;
      if (head && head.dataset.edgeO !== o) { head.dataset.edgeO = o; head.style.setProperty('--tvj-edge-o', o); }
      el.classList.toggle('is-scrolled', el.scrollTop > 4);
    }, { capture: true, passive: true });
    // Reading every note's properties is the costly part of a screen, so inside Obsidian the lists of trades and
    // gym sessions are kept until a note changes. (A site that hosts the journal has a small vault of its own.)
    this.inObsidian = !!(this.manifest && this.manifest.dir);
    if (this.inObsidian) {
      // only a change to the journal's own notes empties it: any other note being edited (or Obsidian's start-up indexing)
      // used to throw the lists away and make the next screen read every trade again
      const stale = () => this.dataCache.clear();
      this.registerEvent(this.app.metadataCache.on('changed', (file, _data, cache) => { if (this.concerns(file, cache)) stale(); }));
      // (a file made, removed or renamed outside the journal's folder leaves the lists alone: Obsidian makes one 'create' per note while it
      // starts, and each of them emptied the lists the first screen had just read)
      for (const name of ['create', 'delete', 'rename']) this.registerEvent(this.app.vault.on(name, (file, before) => { if (this.concerns(file) || (typeof before === 'string' && this.concerns({ path: before }))) stale(); }));
      // the risk circuit breaker looks again once new trades have been read
      let breakerWait = 0;
      this.registerEvent(this.app.metadataCache.on('resolved', () => {
        window.clearTimeout(breakerWait);
        breakerWait = window.setTimeout(() => this.checkBreaker(), 1500);
      }));
      this.app.workspace.onLayoutReady(() => window.setTimeout(() => this.checkBreaker(), 2000));
      // the card pictures are not needed to start Obsidian: read them once the workspace is up
      this.app.workspace.onLayoutReady(() => window.setTimeout(() => this.loadBundledArt().catch(() => {}), 500));
    }
    // command names say "Open <Screen>", with the screen names from the top bar
    const devOnly = (run) => (checking) => { if (!this.settings.developerTools) return false; if (!checking) run(); return true; }; // developer tools stay out of the palette unless Settings turns them on
    this.addCommand({ id: 'mesh-drift', name: labSay('Mesh drift background (test)', 'Nền Mesh drift (thử)'), checkCallback: devOnly(() => this.toggleMeshDrift('mesh')) });
    this.addCommand({ id: 'shader-colours', name: labSay('Shader colours (test)', 'Màu nền shader (thử)'), checkCallback: devOnly(() => new ShaderColoursModal(this.app, this).open()) });
    this.addCommand({ id: 'fluted-glass', name: labSay('Fluted Glass background (test)', 'Nền Fluted Glass (thử)'), checkCallback: devOnly(() => this.toggleMeshDrift('fluted')) });
    this.app.workspace.onLayoutReady(() => { if (this.settings.meshDrift) this.setMeshDrift(this.settings.meshDrift === true ? 'mesh' : this.settings.meshDrift); });
    this.addCommand({ id: 'style', name: tx('Style'), callback: () => this.openStyle() });
    this.addCommand({ id: 'toggle-color-mode', name: tx('Toggle light / dark mode'), callback: () => this.toggleColorMode() });
    this.addCommand({ id: 'color-mode-auto', name: tx('Follow Obsidian light / dark mode'), callback: () => this.setColorMode('auto') });
    this.addCommand({ id: 'replay-intro', name: labSay('Replay intro', 'Phát lại phần mở đầu'), callback: () => playVisionIntro(this, { replay: true }) });
    this.addCommand({ id: 'intro-style', name: labSay('Intro style', 'Kiểu mở đầu'), callback: () => new IntroStyleModal(this.app, this).open() });
    this.addCommand({ id: 'share-profile', name: tx('Share profile'), callback: () => new ShareStatsModal(this.app, this).open() });
    this.addCommand({ id: 'screen-diagnostics-later', name: tx('Write screen diagnostics in 8 seconds'), checkCallback: devOnly(() => { notify(tx('Open the screen you want checked now. The note is written in 8 seconds.')); window.setTimeout(() => writeScreenDiagnostics(this), 8000); }) });
    this.addCommand({ id: 'screen-diagnostics', name: tx('Write screen diagnostics'), checkCallback: devOnly(() => writeScreenDiagnostics(this)) });
    this.addCommand({ id: 'risk-circuit-breaker', name: tx('Risk circuit breaker'), callback: () => new BreakerSettingsModal(this.app, this).open() });
    // on a computer: Obsidian's own phone emulation, to see the journal as it looks on a phone (run it again to go back)
    this.addCommand({ id: 'phone-preview', name: tx('Preview phone layout'), checkCallback: (checking) => {
      if (!this.settings.developerTools || typeof this.app.emulateMobile !== 'function') return false;
      if (!checking) this.app.emulateMobile(!this.app.isMobile);
      return true;
    } });
    if (typeof visionShell === 'function') visionShell(this); // 38h: the Vision motion layer
    this.registerView(VIEW_TYPE, (leaf) => new DashboardView(leaf, this));
    this.registerView(JOURNAL_VIEW_TYPE, (leaf) => new JournalView(leaf, this));
    // Screens Vision no longer has (gym, lobby, trophies, Nhẫn, Mở hòm): close a tab an old layout saved
    this.app.workspace.onLayoutReady(() => [GYM_VIEW_TYPE, LOBBY_VIEW_TYPE, TROPHY_VIEW_TYPE, NHAN_VIEW_TYPE, HOM_VIEW_TYPE].forEach((type) => this.app.workspace.detachLeavesOfType(type)));
    this.registerView(LESSONS_VIEW_TYPE, (leaf) => new LessonsView(leaf, this));
    this.addCommand({ id: 'open-lessons', name: tx('Open Study'), callback: () => this.openView(LESSONS_VIEW_TYPE) });
    this.registerEvent(this.app.vault.on('rename', (file, before) => this.followRename(file, before)));
    this.registerView(ACCOUNTS_VIEW_TYPE, (leaf) => new AccountsView(leaf, this));
    this.registerView(MUSIC_VIEW_TYPE, (leaf) => new MusicView(leaf, this));
    this.registerView(TV_VIEW_TYPE, (leaf) => new TrueVisionView(leaf, this));
    this.addCommand({ id: 'open-truevision', name: tx('Open TrueVision'), callback: () => this.openView(TV_VIEW_TYPE) });
    this.addCommand({ id: 'open-music', name: tx('Open Music'), callback: () => this.openView(MUSIC_VIEW_TYPE) });
    this.addCommand({ id: 'music-toggle', name: tx('Play or pause the music'), callback: () => this.toggleMusic() });
    this.addCommand({ id: 'music-next', name: tx('Next song'), callback: () => this.stepMusic(1) });
    this.addCommand({ id: 'music-previous', name: tx('Previous song'), callback: () => this.stepMusic(-1) });
    this.addCommand({ id: 'open-accounts', name: tx('Open Accounts'), callback: () => this.openView(ACCOUNTS_VIEW_TYPE) });
    this.registerView(LOGIC_VIEW_TYPE, (leaf) => new LogicView(leaf, this));
    this.addCommand({ id: 'share', name: tx('Share for review'), callback: () => new PackageModal(this.app, this).open() });
    this.addCommand({ id: 'import-true-journal', name: tx('Import from True Journal'), callback: () => new ImportTrueJournalModal(this.app, this).open() });
    this.addCommand({ id: 'import-csv', name: tx('Import trades'), callback: () => this.openOnce('import', () => new ImportCsvModal(this.app, this)) }); // id kept for hotkeys
    this.addCommand({ id: 'combine-pyramids', name: tx('Combine trades'), callback: () => new PyramidModal(this.app, this).open() });
    this.addCommand({ id: 'open-logic', name: tx('Open Strategy'), callback: () => this.openView(LOGIC_VIEW_TYPE) });
    // Quick access, one click each, to the two places used all day: the dashboard and the journal (trade list).
    // Review and flex card live inside them. The ribbon gets two icons; the status bar gets the same two with text.
    addIcon(ICON_ID, ICON_SVG);
    addIcon(ICON_STAR_ID, ICON_STAR_SVG);
    const openJournal = () => this.openView(JOURNAL_VIEW_TYPE);
    this.ribbonMark = this.addRibbonIcon(ICON_ID, tx('Vision: Dashboard'), () => this.openDashboard());
    this.ribbons = [[this.ribbonMark, 'Vision: Dashboard'], [this.addRibbonIcon('notebook-pen', tx('Vision: Journal'), openJournal), 'Vision: Journal']];
    this.addCommand({ id: 'open-journal', name: tx('Open Journal'), callback: openJournal });
    this.addCommand({
      id: 'open-chart',
      name: tx('Draw chart for this trade'),
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const cache = file && this.app.metadataCache.getFileCache(file);
        if (!file || !tradeFromFrontmatter(cache && cache.frontmatter)) return false;
        if (!checking) this.openChart(file);
        return true;
      },
    });
    const quick = (icon, label, title, run) => {
      const el = this.addStatusBarItem();
      el.addClass('mod-clickable', 'tvj-quick');
      el.setAttribute('aria-label', title);
      setIcon(el.createSpan({ cls: 'tvj-quick-icon' }), icon);
      el.createSpan({ text: label });
      el.addEventListener('click', run);
    };
    quick(ICON_ID, tx('Dashboard'), tx('Vision: Dashboard'), () => this.openDashboard());
    this.addCommand({ id: 'month-card', name: tx('Month card'), callback: () => new MonthCardModal(this.app, this).open() });
    this.addCommand({ id: 'share-trade', name: tx('Share trade'), callback: () => shareTradeNow(this) });
    this.addCommand({ id: 'hide-money', name: tx('Hide or show P&L'), callback: () => this.toggleHideMoney() });
    this.addCommand({ id: 'profile', name: tx('Profile'), callback: () => new ProfileModal(this.app, this).open() });
    this.addCommand({ id: 'flex-card', name: tx('Share day'), callback: () => (new PeriodCardModal(this.app, this, this.todayScope(), sessionNow(this).day, 'day')).open() });
    this.addCommand({ id: 'open-analytics', name: tx('Open Analytics'), callback: () => this.openDashboardTab('analytics') });
    this.addCommand({ id: 'open-calendar', name: tx('Open Calendar'), callback: () => this.openDashboardTab('calendar') });
    this.addCommand({ id: 'open-dashboard', name: tx('Open Dashboard'), callback: () => this.openDashboard() });
    this.addCommand({ id: 'vision-palette', name: tx('Jump or do'), callback: () => new VisionPalette(this.app, this).open() });
    this.addCommand({ id: 'new-trade', name: tx('New trade'), callback: () => this.openOnce('new-trade', () => new NewTradeModal(this.app, this)) });
    this.addCommand({ id: 'review-trade', name: tx('Review a trade'), callback: () => this.openOnce('review-trade', () => new PendingTradeSuggest(this.app, this)) });
    this.addCommand({
      id: 'download-video',
      name: tx('Download video'),
      callback: async () => {
        const clip = (await navigator.clipboard.readText().catch(() => '')).trim();
        new VideoModal(this.app, this, isVideoUrl(clip) ? clip : '').open();
      },
    });
    this.registerView(SIDEBAR_VIEW_TYPE, (leaf) => new SidebarView(leaf, this));
    this.addCommand({ id: 'open-side-panel', name: tx('Open Vision'), callback: () => this.openSidebar() });
    this.ribbons.push([this.addRibbonIcon('panel-left', tx('Vision'), () => this.openSidebar()), 'Vision']);
    // the first time, the panel is put in the left sidebar; after that it stays wherever you move or close it
    this.app.workspace.onLayoutReady(() => { if (!this.settings.sidePanelAdded) this.openSidebar(); });
    // the trade overview: a small card at the top of every open trade note, in place of its list of properties
    const decorate = (file) => this.decorateTradeNotes(file);
    this.registerEvent(this.app.workspace.on('file-open', () => decorate()));
    this.registerEvent(this.app.workspace.on('layout-change', () => decorate()));
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => decorate()));
    // the three-column glass frame follows what the main area shows
    this.registerEvent(this.app.workspace.on('layout-change', () => this.frameLiquid()));
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.frameLiquid()));
    // Vision's Home draws the Getting Started list from settings: coming back to it after a change elsewhere (Settings, setup) redraws it once
    this.registerEvent(this.app.workspace.on('active-leaf-change', (leaf) => {
      const view = leaf && leaf.view;
      if (!(view instanceof DashboardView) || !view.render) return;
      const sig = startItems(this.settings, this.getTrades().length).map((i) => (i.done ? 1 : 0)).join('');
      if (this.startSig !== undefined && this.startSig !== sig) softRender(view); // in place: Home is not replayed from its entrance
    }));
    this.register(() => { document.body.classList.remove('tvj-lq-frame'); this.liquidDock(false); this.syncEdge(false); this.syncIslandWordmark(false); this.syncPhoneBars(false); MONO_DOTS.forEach((off) => off()); });
    this.addCommand({ id: 'edge-hide', name: tx('Hide or show Obsidian\'s bars'), callback: () => this.toggleEdgeHide() });
    if (typeof document !== 'undefined' && this.registerDomEvent) {
      this.registerDomEvent(document, 'mousemove', (e) => this.edgePointer(e.clientX, e.clientY, e.buttons > 0));
      // the window's drag areas and traffic lights report the pointer as gone: up there, what is out stays out
      this.registerDomEvent(document, 'mouseleave', (e) => { if (!(e.clientY < 80 && /\btvj-edge-(top|left|right)\b/.test(document.body.className))) this.edgePointer(window.innerWidth / 2, window.innerHeight, false); });
    }
    this.registerEvent(this.app.workspace.on('resize', () => this.syncEdge(true))); // a window made small gets its bars back
    this.watchSettings();
    this.app.workspace.onLayoutReady(() => { try { performance.mark('vision:layout-ready'); window.requestAnimationFrame(() => window.requestAnimationFrame(() => performance.mark('vision:first-frame'))); } catch { /* no marks */ } this.frameLiquid(); });
    this.registerEvent(this.app.metadataCache.on('changed', (file) => decorate(file)));
    this.app.workspace.onLayoutReady(() => decorate());
    this.register(() => this.decorateTradeNotes(null, true));
    // the today panel: the same, in the right sidebar
    this.registerView(GLANCE_VIEW_TYPE, (leaf) => new GlanceView(leaf, this));
    this.addCommand({ id: 'open-today-panel', name: tx('Open Session'), callback: () => this.openTodayPanel() });
    this.app.workspace.onLayoutReady(() => { if (!this.settings.todayPanelAdded) this.openTodayPanel(); });
    // Vision on a phone: the side panels are drawers, and Obsidian builds a deferred leaf only once it is fully shown,
    // so a half-open swipe showed an empty drawer. Build both panels up front.
    this.app.workspace.onLayoutReady(() => window.setTimeout(() => {
      if (!this.app.isMobile) return;
      for (const type of [SIDEBAR_VIEW_TYPE, GLANCE_VIEW_TYPE]) for (const leaf of this.app.workspace.getLeavesOfType(type)) { try { leaf.loadIfDeferred?.(); } catch { /* older Obsidian */ } }
    }, 600));
    // trade notes from before the links (an update from an older version): linked to their day and account, once
    // (not after a settings file that was broken or not here yet: the journal folder in it is not known then)
    this.app.workspace.onLayoutReady(() => window.setTimeout(() => { if (['ok', 'first'].includes(this.settingsRead)) this.linkOldTrades().catch(() => {}); }, 4000));
    this.app.workspace.onLayoutReady(() => this.afterStart());
    // a first install (no settings saved yet, no trades in the vault): the welcome guide, once
    if (!saved && this.settingsRead === 'first') this.app.workspace.onLayoutReady(() => window.setTimeout(() => {
      this.welcome();
    }, 1200));
    this.addCommand({ id: 'vision-setup', name: tx('Set up Vision'), callback: () => new VisionSetup(this).open() });
    // this week's economic calendar, once a day (see calendar())
    this.app.workspace.onLayoutReady(() => window.setTimeout(() => { if (!this.settings.lobbyCalendarHidden) this.calendar(); }, 2000));
    this.addSettingTab(new JournalSettingTab(this.app, this));
  }

  /** Shows the side panel: puts it in the left sidebar when it is not open anywhere. */
  async openSidebar() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(SIDEBAR_VIEW_TYPE)[0];
    if (!leaf) {
      leaf = workspace.getLeftLeaf(false);
      if (!leaf) return;
      await leaf.setViewState({ type: SIDEBAR_VIEW_TYPE, active: true });
    }
    if (!this.settings.sidePanelAdded) {
      this.settings.sidePanelAdded = true;
      await this.saveData(this.settings);
    }
    workspace.revealLeaf(leaf);
  }
  /** Puts the trade overview (see renderLiquidTradeOverview) at the top of every open note that is a trade, under its
   *  title, and hides that note's properties (Show properties brings them back). `changed`: only redraw the notes
   *  of that file. `off`: take every overview away (Settings, or the plugin unloading). */
  decorateTradeNotes(changed, off) {
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const view = leaf.view, file = view && view.file;
      if (!view || !view.containerEl) continue;
      if (changed && file !== changed) continue;
      const cache = file ? this.app.metadataCache.getFileCache(file) : null;
      const trade = !off && this.settings.tradeOverview !== false ? tradeFromFrontmatter(cache && cache.frontmatter) : null;
      const shown = view.containerEl.hasClass('tvj-show-props');
      const spots = [...view.containerEl.querySelectorAll('.inline-title')];
      // the card is drawn again only when what it shows changed: this runs on every layout and tab event, and rebuilding an unchanged card each time made it blink
      const sig = trade ? JSON.stringify([trade, shown, spots.length, LANG]) : '';
      const have = view.containerEl.querySelectorAll('.tvj-trade-overview').length;
      if (trade && have && have === Math.max(1, spots.length) && view.containerEl.tvjOverviewSig === sig) continue;
      view.containerEl.tvjOverviewSig = sig;
      for (const old of view.containerEl.querySelectorAll('.tvj-trade-overview')) old.remove();
      view.containerEl.toggleClass('tvj-trade-note', !!trade);
      if (!trade) { view.containerEl.removeClass('tvj-show-props'); continue; }
      const item = { file, trade };
      // under the note's title in both reading and editing view; above the note when the title is hidden
      for (const spot of spots.length ? spots : [view.contentEl.firstElementChild]) {
        if (!spot) continue;
        const card = createDiv();
        renderLiquidTradeOverview(card, trade, {
          edit: () => new NewTradeModal(this.app, this, item).open(),
          share: () => new TradeCardModal(this.app, this, item).open(),
          day: () => new DayReviewModal(this.app, this, trade.date, trade.account ? `account:${trade.account}` : this.todayScope()).open(),
          review: () => new ReviewModal(this.app, this, item).open(),
          removeTag: file instanceof TFile ? (field, value) => this.removeTradeTag(file, field, value) : null,
          togglePlan: file instanceof TFile ? (next) => this.toggleTradePlan(file, next) : null,
          properties: () => { view.containerEl.toggleClass('tvj-show-props', !view.containerEl.hasClass('tvj-show-props')); this.decorateTradeNotes(file); },
          propertiesShown: shown,
          flow: this.tradeFlow(trade),
          settings: this.settings,
        });
        if (spots.length) spot.after(card); else view.contentEl.prepend(card);
      }
    }
  }
  /** Removes a single tag value from a trade note's frontmatter and refreshes every open view + overview card. */
  async removeTradeTag(file, field, value) {
    if (!(file instanceof TFile)) return;
    const low = String(value || '').toLowerCase();
    await this.app.fileManager.processFrontMatter(file, (fm) => {
      if (field === 'playbook' || field === 'exitReason' || field === 'postLoss') {
        delete fm[field];
        return;
      }
      const cur = field === 'setups' ? setupsOf(fm) : (Array.isArray(fm[field]) ? fm[field].map(String) : fm[field] ? [String(fm[field])] : []);
      const next = cur.filter((x) => String(x).toLowerCase() !== low);
      if (next.length) fm[field] = next; else delete fm[field];
      if (field === 'setups') delete fm.setup;
    });
    this.dataCache.clear();
    this.refreshViews();
    this.decorateTradeNotes(file);
  }
  /** Updates followedPlan on a trade note's frontmatter (true, false, or null to clear). */
  async toggleTradePlan(file, next) {
    if (!(file instanceof TFile)) return;
    await this.app.fileManager.processFrontMatter(file, (fm) => {
      if (next === null) delete fm.followedPlan; else fm.followedPlan = next;
    });
    this.dataCache.clear();
    this.refreshViews();
    this.decorateTradeNotes(file);
  }

  /** Shows the today panel: puts it in the right sidebar when it is not open anywhere. */
  async openTodayPanel() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(GLANCE_VIEW_TYPE)[0];
    if (!leaf) {
      leaf = workspace.getRightLeaf(false);
      if (!leaf) return;
      await leaf.setViewState({ type: GLANCE_VIEW_TYPE, active: true });
    }
    if (!this.settings.todayPanelAdded) {
      this.settings.todayPanelAdded = true;
      await this.saveData(this.settings);
    }
    workspace.revealLeaf(leaf);
  }
  /** Opens the break screen when today's trades trip the risk circuit breaker (once per trip), or when a break
   *  was still running when Obsidian closed. */
  async checkBreaker() {
    const s = this.settings;
    if (this.breakerOpen) return;
    const show = (trip) => {
      this.breakerOpen = true;
      const m = new BreakerModal(this.app, this, trip);
      const done = m.onClose.bind(m);
      m.onClose = async () => { await done(); this.breakerOpen = false; };
      m.open();
    };
    if (Number(s.breakerUntil) > Date.now() && s.breakerTrip) return show(s.breakerTrip);
    if (!s.breaker || !s.breaker.on) return;
    // Vision's loss breaker follows the session, so it does not start again at this computer's midnight
    const { day, trades } = sessionNow(this);
    const trip = breakerTrip(trades, s.breaker, day, demoAccountsOf(s.accountInfo));
    if (!trip || trip.key === s.breakerSeen) return;
    s.breakerSeen = trip.key;
    s.breakerTrip = trip;
    s.breakerUntil = Date.now() + 5 * 60000;
    await this.saveData(s);
    show(trip);
  }
  /** Opens the plugin's settings. */
  openSettings() {
    const setting = this.app.setting;
    if (!setting) return;
    setting.open();
    setting.openTabById(this.manifest.id);
  }
  /** The view a "today" shortcut opens: the account of today's latest trade, else the last account you used,
   *  else All accounts. */
  todayScope() {
    // Vision takes the account from the session that is on, so its plan, log and review stay in one note past midnight
    const ses = sessionNow(this), today = ses ? ses.day : isoDay(new Date());
    const mine = (ses ? ses.trades : this.getTrades().map((x) => x.trade)).filter((t) => t.date === today && t.account).sort(byTime);
    if (mine.length) return `account:${mine[mine.length - 1].account}`;
    return this.settings.lastAccount ? `account:${this.settings.lastAccount}` : homeScope(this);
  }
  /** Trades (newest first) and day notes that match a search: { trades: [{ file, trade }], days: [{ file, date,
   *  scope, owner }] }. A trade matches on its symbol, side, date, account, setups, mistakes, tags and what is
   *  written in its note; a day note on its date, whose it is and what is written in it. */
  async searchJournal(query, limit = 50) {
    const out = { trades: [], days: [] };
    if (!String(query || '').trim()) return out;
    for (const x of this.getTrades(null, true).sort((a, b) => byTime(b.trade, a.trade))) {
      if (out.trades.length >= limit) break;
      const t = x.trade;
      const fields = [t.symbol, t.direction, t.date, t.time, t.account, ...(t.setups || []), ...(t.mistakes || []), ...(t.tags || [])].join(' ');
      if (matchesQuery(fields, query) || (x.file instanceof TFile && matchesQuery(`${fields}\n${searchableBody(await this.app.vault.cachedRead(x.file))}`, query))) out.trades.push(x);
    }
    const shared = !!this.settings.dayNotesShared;
    const walk = async (folder) => {
      for (const f of folder.children) {
        if (f instanceof TFolder) { if (!shared) await walk(f); continue; } // per-account notes only show when notes are not shared
        if (!(f instanceof TFile) || f.extension !== 'md' || !/^\d{4}-\d{2}-\d{2}$/.test(f.basename)) continue;
        const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
        const kind = fm.account ? 'account' : fm.group ? 'group' : '';
        const owner = kind ? String(fm[kind]) : '';
        if (!matchesQuery(`${f.basename} ${owner} ${fm.bias || ''} ${fm.outcome || ''}\n${searchableBody(await this.app.vault.cachedRead(f))}`, query)) continue;
        out.days.push({ file: f, date: f.basename, owner, scope: kind ? `${kind}:${owner}` : 'all' });
      }
    };
    const days = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.folder}/Days`));
    if (days instanceof TFolder) await walk(days);
    out.days.sort((a, b) => b.date.localeCompare(a.date) || a.owner.localeCompare(b.owner));
    out.days = out.days.slice(0, limit);
    return out;
  }

  /** Downloads the video behind a link into the folder `dir` with yt-dlp: { file } with where it is, or
   *  { error, missing } (`missing`: yt-dlp is not installed). */
  async fetchVideo(url, dir, name) {
    const s = this.settings;
    const ffBin = resolveToolBinary(s.ffmpeg);
    const got = await runTool(s.ytdlp, [...(ffBin && ffBin !== DEFAULT_SETTINGS.ffmpeg ? ['--ffmpeg-location', ffBin] : []), ...ytArgs(url, dir, s.videoFormat, name)]);
    if (got.ok && got.out.trim()) return { file: got.out.trim().split('\n').pop().trim() };
    return { missing: !!got.missing, error: got.missing ? tx('yt-dlp not found: set its path in the plugin settings') : (got.err.trim().split('\n').pop() || '?') };
  }

  /** The post an Instagram share link leads to ('https://www.instagram.com/reel/<id>/'), from where it redirects
   *  or, when it does not, from the page's own address in it (og:url, canonical); '' when it cannot be learned.
   *  Desktop only: the redirects are read with Node, which (unlike a web request) shows where they go. */
  async followInstagramShare(link) {
    const https = desktopHttps();
    if (!https) return '';
    const get = (url) => new Promise((resolve) => {
      const req = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15', Accept: 'text/html' }, timeout: 15000 }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (d) => { if (body.length < 500000) body += d; });
        res.on('end', () => resolve({ location: res.headers.location || '', body }));
      });
      req.on('timeout', () => req.destroy(new Error('timed out')));
      req.on('error', () => resolve(null));
    });
    let url = String(link).trim();
    for (let hop = 0; hop < 5; hop++) {
      const res = await get(url);
      if (!res) return '';
      if (res.location) {
        const next = new URL(res.location, url).href;
        const post = instagramPost(new URL(next).pathname === '/accounts/login/' ? new URL(next).searchParams.get('next') : next);
        if (post) return post;
        url = next;
        continue;
      }
      const named = (res.body.match(/property="og:url" content="([^"]+)"/) || [])[1] || (res.body.match(/rel="canonical" href="([^"]+)"/) || [])[1];
      return instagramPost(named);
    }
    return '';
  }

  /** Saves the video behind a link into <folder>/Videos with yt-dlp, and embeds it in the note being edited. */
  async downloadVideo(url) {
    if (!isVideoUrl(url)) { new Notice(tx('Not a valid http(s) link')); return; }
    if (!canRunTools(this.app)) { new Notice(tx('Downloading videos works on desktop only')); return; }
    const folder = normalizePath(`${this.settings.folder}/Videos`);
    await this.ensureFolder(folder);
    const editor = this.app.workspace.activeEditor && this.app.workspace.activeEditor.editor;
    const busy = new Notice(tx('Downloading video…'), 0);
    const got = await this.fetchVideo(url, this.app.vault.adapter.getFullPath(folder));
    busy.hide();
    if (!got.file) { new Notice(`${tx('Download failed')}: ${got.error}`, 10000); return; }
    const name = desktopName(got.file);
    if (editor) editor.replaceSelection(`![[${name}]]\n`);
    new Notice(`${tx('Saved')} ${folder}/${name}`);
  }

  /** Downloads the video behind a YouTube or TikTok link and hands it to `take` (which stores it), so the card
   *  plays it with its sound and Save video renders it at its full size. What `take` answers; null
   *  when the video could not be downloaded (no yt-dlp, a private video…) and the link has to play in a frame. */
  async cardVideoFromLink(link, take) {
    const fs = desktopFs();
    if (!fs) return null;
    const dir = fs.mkdtempSync(desktopPath(desktopTmp(), 'tvj-'));
    const busy = new Notice(tx('Downloading video…'), 0);
    try {
      if (isInstagramShare(link)) link = (await this.followInstagramShare(link)) || link;
      const got = await this.fetchVideo(link, dir, 'card.%(ext)s');
      if (!got.file) {
        // Instagram gives some posts only to someone logged in (a private account, an age limit)
        const login = /instagram/i.test(link) && /log(ged)?[ -]?in|cookies|not granting access|empty media/i.test(got.error) ? ` ${tx('(Instagram only shows this post to someone logged in: it may be private.)')}` : '';
        if (!got.missing) new Notice(`${tx('Download failed')}: ${got.error}${login}`, 12000);
        else if (!isTikTok(link) && !youtubeTarget(link)) notify('yt-dlp not found: set its path in the plugin settings'); // only yt-dlp reads other sites
        return null;
      }
      const file = await this.playableVideo(got.file);
      const read = async () => { const b = fs.readFileSync(file); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
      const picked = { name: desktopName(file), size: fs.statSync(file).size, arrayBuffer: read };
      return await take(picked);
    } catch (e) {
      console.error('TrueVision Journal: could not use the video behind a link', e);
      new Notice(`${tx('Download failed')}: ${e.message}`, 10000);
      return null;
    } finally {
      busy.hide();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  /** A downloaded video as one Obsidian can show. TikTok serves its sharpest picture as H.265, which Obsidian
   *  plays as sound with no picture: ffmpeg turns that into H.264 at the same size. Resolves to the file to use
   *  (the one given when nothing had to be done, or ffmpeg is missing). */
  async playableVideo(file) {
    const seen = await runTool(this.settings.ffmpeg, ['-hide_banner', '-i', file]);
    if (!isH265(seen.err)) return file;
    const out = file.replace(/\.[^.\\/]+$/, '-h264.mp4');
    return (await runTool(this.settings.ffmpeg, h264Args(file, out))).ok ? out : file;
  }

  /** Save video without recording: ffmpeg lays the card (drawn see-through by `overlay(canvas)`) over the video
   *  file itself and writes an MP4 where clips go, at the video's own size (see renderSize), whole, with its
   *  sound. `progress(0..1)` is told how far it is. Resolves to whether the video was written.
   *  `counted`: the card's numbers count up over the video's first seconds — `overlay(canvas, progress)` is then
   *  drawn once per frame of the count (see countProgress), and the last picture stays on to the end. */
  async renderCardVideo(file, video, overlay, title, progress, counted, size, crop) {
    const fs = desktopFs();
    if (!fs) return false;
    // `size`: the card's own [width, height] when it is not the flex card's (the chart card's tall sizes)
    const [cw, ch] = size || [CARD_W, CARD_H];
    const [w, h] = renderSize(video.videoWidth, video.videoHeight, cw, ch);
    const sheet = document.createElement('canvas');
    sheet.width = w;
    sheet.height = h;
    sheet.getContext('2d').scale(w / cw, h / ch);
    const RATE = 30;
    // `counted`: the card moves for COUNT_LENGTH seconds (true), or for that many seconds (a number: the chart card)
    const length = typeof counted === 'number' ? counted : COUNT_LENGTH;
    const frames = counted ? Math.ceil(length * RATE) + 1 : 1;
    const base = desktopPath(desktopTmp(), `tvj-card-${Date.now()}`);
    const pngs = [];
    try {
      for (let i = 0; i < frames; i++) {
        const moving = counted && i < frames - 1;
        overlay(sheet, moving ? countProgress(i / RATE) : null, moving ? i / RATE : null);
        const blob = await new Promise((resolve) => sheet.toBlob(resolve, 'image/png'));
        const png = counted ? `${base}-${String(i).padStart(3, '0')}.png` : `${base}.png`;
        fs.writeFileSync(png, new Uint8Array(await blob.arrayBuffer()));
        pngs.push(png);
      }
      const folder = await this.madeGifFolder();
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const out = desktopPath(folder, `${stamp} ${safeName(title)}.mp4`);
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      const range = crop && typeof vcVideoClipRange === 'function' ? vcVideoClipRange(dur, crop) : { start: 0, end: dur, length: dur };
      const rect = crop && typeof vcVideoCropRect === 'function' ? vcVideoCropRect(video.videoWidth, video.videoHeight, w, h, crop) : null;
      const even = (v) => Math.max(2, Math.floor(v / 2) * 2);
      const ffCrop = rect ? { sx: Math.max(0, Math.round(rect.sx)), sy: Math.max(0, Math.round(rect.sy)), cw: even(rect.cw), ch: even(rect.ch) } : null;
      const trimmed = dur > 0 && (range.start > 0.01 || range.end < dur - 0.05);
      const clipLen = range.length > 0 ? range.length : dur;
      const sheetArg = counted ? `${base}-%03d.png` : pngs[0];
      const ffOpts = { ...(ffCrop ? { crop: ffCrop } : {}), ...(trimmed ? { start: range.start, duration: clipLen } : {}) };
      const got = await runTool(this.settings.ffmpeg, ffmpegArgs(this.app.vault.adapter.getFullPath(file.path), sheetArg, out, w, h, counted ? RATE : 0, ffOpts), (text) => {
        const m = text.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
        if (m && clipLen > 0) progress(Math.min(1, (m[1] * 3600 + m[2] * 60 + Number(m[3])) / clipLen));
      });
      if (!got.ok) {
        new Notice(got.missing ? tx('ffmpeg not found: the card is recorded instead') : `${tx('The video could not be rendered')}: ${got.err.trim().split('\n').pop()}`, 10000);
        return false;
      }
      this.lastGif = out;
      notify(`Saved: ${out}`);
      return true;
    } catch {
      return false;
    } finally {
      for (const png of pngs) fs.rm(png, { force: true }, () => {});
    }
  }

  /** 'auto' follows the language Obsidian itself is set to. */
  applyLanguage() {
    const choice = this.settings.language;
    const obsidian = (window.localStorage.getItem('language') || (window.moment && window.moment.locale()) || 'en').toLowerCase();
    LANG = choice === 'vi' || (choice !== 'en' && obsidian.startsWith('vi')) ? 'vi' : 'en';
    this.relabelCommands();
  }
  /** The command palette names follow the language when it changes (they were fixed at start-up): the English name of each command is kept
   *  the first time (a Vietnamese start-up name is turned back through the dictionary), then every name is re-said in the language in use. */
  relabelCommands() {
    for (const [el, en] of this.ribbons || []) if (el && el.setAttr) { el.setAttr('aria-label', tx(en)); el.setAttr('title', tx(en)); }
    const commands = this.app && this.app.commands && this.app.commands.commands;
    if (!commands || !this.manifest) return;
    const prefix = `${this.manifest.name}: `;
    this.commandEnglish = this.commandEnglish || {};
    for (const c of Object.values(commands)) {
      if (!c.id || !c.id.startsWith(`${this.manifest.id}:`)) continue;
      const bare = String(c.name).startsWith(prefix) ? String(c.name).slice(prefix.length) : String(c.name);
      if (!this.commandEnglish[c.id]) this.commandEnglish[c.id] = englishOf(bare);
      c.name = prefix + tx(this.commandEnglish[c.id]);
    }
  }

  /** Writes the chosen theme / colours onto <body>; with everything on "auto" it removes them all. */
  /** The dock: a glass bar floating at the bottom of the window while a journal screen fills the middle, with
   *  the everyday actions (a new trade, the trades to review, today's day review, import, Style, Settings) */
  /** centres the dock over the main area (not the window), so open sidebars don't push it off the middle */
  placeDock() {
    const dock = this.lqDock;
    const root = this.app.workspace.rootSplit && this.app.workspace.rootSplit.containerEl;
    if (!dock || !root || !root.getBoundingClientRect) return;
    const r = root.getBoundingClientRect();
    if (r.width) dock.style.setProperty('--tvj-dock-x', `${Math.round(r.left + r.width / 2)}px`);
    // the side capsule keeps to the right edge of the journal's own page, which leaves room for it: beside an open note it would cover the
    // note's numbers, and it never goes over the right sidebar. With no journal page in sight it keeps to the main area
    const win = dock.ownerDocument && dock.ownerDocument.defaultView;
    const pages = root.querySelectorAll ? [...root.querySelectorAll('.view-content.tvj-dashboard')].filter((e) => e.offsetWidth && e.offsetHeight) : [];
    const page = pages.find((e) => e.closest('.workspace-leaf.mod-active')) || pages[0];
    const at = page ? page.getBoundingClientRect() : r;
    if (r.width && win) {
      dock.style.setProperty('--tvj-dock-r', `${Math.max(0, Math.round(win.innerWidth - at.right)) + 14}px`);
      if (at.height < r.height * 0.8) dock.style.setProperty('--tvj-dock-y', `${Math.round(at.top + at.height / 2)}px`);
      else dock.style.removeProperty('--tvj-dock-y');
    }
  }
  liquidDock(on) {
    visionHud(this, on); // the mood canvas and the time-of-day skin follow the dock
    if (!on || !document.body.createDiv) {
      if (this.lqDock) this.lqDock.remove(); this.lqDock = null;
      if (this.tvBubble) this.tvBubble.remove(); this.tvBubble = null;
      return;
    }
    if (!this.lqDock || !this.lqDock.isConnected) { this.lqDock = document.body.createDiv({ cls: 'tvj-lq-dock vk-dock' }); this.lqDockSig = null; } // the shell keeps its place rules (.tvj-lq-dock); what is inside is the kit's
    if (document.body.createEl && (!this.tvBubble || !this.tvBubble.isConnected)) {
      const b = document.body.createEl('button', { cls: 'tvj-tv-bubble', attr: { type: 'button', 'aria-label': tx('TrueVision'), title: tx('TrueVision') } });
      b.appendChild(liquidLogo(24));
      b.addEventListener('click', () => this.openView(TV_VIEW_TYPE));
      this.tvBubble = b;
    }
    const dock = this.lqDock;
    const pending = this.getTrades(null, true).filter((x) => !x.trade.reviewed).length;
    const leaf = this.app.workspace.getMostRecentLeaf ? this.app.workspace.getMostRecentLeaf() : null;
    const here = leaf && leaf.view && leaf.view.getViewType ? leaf.view.getViewType() : '';
    const dashTab = here === VIEW_TYPE && leaf.view.tab;
    // the dock is drawn again only when what it shows changed (the review count, the screen in front, the theme, the language): the layout
    // and active-tab events fire on every switch of page, and an unchanged dock rebuilt each time was a flicker of its own
    const prio = isPriority(this.settings);
    const sig = `${pending}|${LANG}|${prio ? 'prio' : ''}|${this.nowPlaying ? 1 : 0}`; // (whether it plays is painted in place, never part of this)
    // which tab is lit is not part of it: a change of screen only moves the light, nothing is drawn again
    const at = dockTabAt(prio, here, dashTab);
    document.body.classList.toggle('tvj-on-tv', here === TV_VIEW_TYPE); // on a phone the TrueVision button steps aside on its own screen
    this.placeDock();
    if (this.lqDockSig === sig) { dockPillLight(dock, at); return; }
    this.lqDockSig = sig;
    dock.empty();
    if (!this.lqDockWatch) {
      this.lqDockWatch = true;
      const place = () => this.placeDock();
      this.registerEvent(this.app.workspace.on('layout-change', place));
      this.registerEvent(this.app.workspace.on('resize', place));
      // and every frame while a side panel slides open or shut, so the rail travels with the page
      const area = this.app.workspace.rootSplit && this.app.workspace.rootSplit.containerEl;
      if (area && typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(place);
        ro.observe(area);
        this.register(() => ro.disconnect());
      }
    }
    const item = (icon, label, run, badge) => vkDockItem(dock, icon, tx(label), run, badge);
    item('plus', 'New trade', () => new NewTradeModal(this.app, this).open());
    item('clipboard-check', 'Review', () => new PendingTradeSuggest(this.app, this).open(), pending);
    item('calendar-days', 'Day review', () => new DayReviewModal(this.app, this, isoDay(new Date()), this.todayScope()).open());
    item('calendar', 'Calendar', () => this.openDashboardTab('calendar'));
    vkDockSep(dock);
    item('download', 'Import', () => new ImportCsvModal(this.app, this).open());
    item('palette', 'Style', () => this.openStyle());
    const music = item('music', 'Music', () => this.openView(MUSIC_VIEW_TYPE));
    music.addClass('vk-dock-music');
    if (this.nowPlaying) {
      // a small play / pause beside Music while a song is loaded; paintDockMusic changes its icon in place
      const toggle = dock.createEl('button', { cls: 'vk-dock-item vk-dock-music-toggle' });
      toggle.addEventListener('click', () => this.toggleMusic());
    }
    item('settings', 'Settings', () => this.openSettings());
    // lab: the rail shows each name itself, so Obsidian's tooltip (drawn for aria-label) is not wanted; the name stays readable as text
    if (dock.querySelectorAll) for (const b of dock.querySelectorAll('.vk-dock-item')) b.removeAttribute('aria-label');
    this.paintDockMusic(true);
    // a narrow window: a bottom tab bar instead (the screens, then More), with New trade as a round button above it
    // the phone's pill: the tabs share one capsule, the screen you are on is lit with its name, New trade stands beside it
    const pill = dock.createDiv({ cls: 'vk-dock-pill' });
    const tabs = [];
    const tab = (icon, label, run, badge) => {
      const i = tabs.length;
      // the screen starts to open first (its move reads which tab was lit), then the light goes to the pressed tab at once; More only opens a list
      const b = vkDockTab(pill, icon, tx(label), () => { run(); if (label !== 'More') dockPillLight(dock, i, true); }, at === i, badge);
      // "Bảng điều khiển" is too wide for a phone tab; the tab keeps the full name as its label
      if (LANG === 'vi' && label === 'Dashboard') b.querySelector('.vk-dock-label')?.setText('Tổng quan');
      tabs.push(b);
      return b;
    };
    if (prio) {
      tab('activity', 'Session', () => this.openDashboardTab('overview'));
      tab('notebook-pen', 'Journal', () => this.openView(JOURNAL_VIEW_TYPE));
      tab('wallet', 'Accounts', () => this.openView(ACCOUNTS_VIEW_TYPE));
      tab('compass', 'Strategy', () => this.openView(LOGIC_VIEW_TYPE));
    } else {
      tab('layout-dashboard', 'Dashboard', () => this.openDashboardTab('overview'));
      tab('notebook-pen', 'Journal', () => this.openView(JOURNAL_VIEW_TYPE));
      tab('chart-column', 'Analytics', () => this.openDashboardTab('analytics'));
      tab('calendar', 'Calendar', () => this.openDashboardTab('calendar'));
    }
    tab('ellipsis', 'More', () => new LiquidMoreModal(this.app, this).open(), pending);
    vkDockFab(dock, 'plus', tx('New trade'), () => new NewTradeModal(this.app, this).open());
  }

  /** The rail's Music button and its play / pause follow the music without drawing the rail again: only the icon, the
   *  name and the lit state change. (A song appearing or going is a different rail: the signature sees it.) */
  paintDockMusic(force) {
    const dock = this.lqDock;
    if (!dock || !dock.isConnected || !dock.querySelector) return;
    const toggle = dock.querySelector('.vk-dock-music-toggle');
    if (!!toggle !== !!this.nowPlaying) { if (!force) this.liquidDock(true); return; }
    const playing = !!(this.nowPlaying && this.nowPlaying.playing);
    const music = dock.querySelector('.vk-dock-music');
    if (music) music.classList.toggle('is-playing', playing);
    if (toggle && toggle.dataset.playing !== String(playing)) {
      toggle.dataset.playing = String(playing);
      toggle.empty();
      setIcon(toggle.createSpan({ cls: 'vk-dock-icon' }), playing ? 'pause' : 'play');
      toggle.setAttribute('aria-label', tx(playing ? 'Pause the music' : 'Play the music'));
    }
  }

  /** Style: opens the Appearance sheet */
  openStyle() {
    this.openOnce('style', () => new LiquidStyleModal(this.app, this));
  }
  /** Opens a dialog unless the one from the same command is still open (running a command twice no longer stacks a second copy). */
  openOnce(key, make) {
    this.onceModals = this.onceModals || {};
    const open = this.onceModals[key];
    if (open && open.containerEl && open.containerEl.isConnected) {
      // already open in this window: bring it back. Open in another window (a page dragged out on its own): close it
      // there and open it here, where the command was run, or the command would seem to do nothing
      const here = typeof activeDocument !== 'undefined' ? activeDocument : document;
      if (open.containerEl.ownerDocument === here) return open;
      try { open.close(); } catch { /* that window is going away */ }
    }
    const modal = make();
    this.onceModals[key] = modal;
    modal.open();
    return modal;
  }

  /** The screen open in the main area, as the key navScreens uses ('analytics' for the dashboard's numbers tab), or ''. */
  currentScreen() {
    const ws = this.app.workspace;
    const leaf = ws.getMostRecentLeaf ? ws.getMostRecentLeaf(ws.rootSplit) : null;
    const view = leaf && leaf.view;
    const type = view && view.getViewType ? view.getViewType() : '';
    return type === VIEW_TYPE && (view.tab === 'analytics' || view.tab === 'calendar') ? view.tab : type;
  }
  /** Opens a screen from navScreens (Analytics is the dashboard on its numbers tab, Dashboard its overview). */
  openScreen(type) {
    if (type === 'analytics' || type === 'calendar') return this.openDashboardTab(type);
    if (type === VIEW_TYPE) return this.openDashboardTab('overview');
    return this.openView(type);
  }
  /** Vision's top bar always keeps its screen tabs: the left panel is an extra (search, reviews, tools), never the only way to move around.
   *  The class that once hid the tabs while the panel showed is cleared here, whatever an older run left on <body>. */
  syncSideNav() {
    bodyClass('tvj-lq-sidenav', false);
  }

  /** The three-column frame on <body> (see liquidFrameOn and styles.css), from the main area's newest tab */
  frameLiquid(settled) {
    const ws = this.app.workspace;
    if (!ws.layoutReady) return; // during start-up the frame stays as it was put (from the saved layout): switching it off and on again is the flash
    const leaf = ws.getMostRecentLeaf ? ws.getMostRecentLeaf(ws.rootSplit) : null;
    // the saved state names the screen even while Obsidian has not drawn it yet (a leaf's view can still be a placeholder)
    const type = leaf ? ((leaf.getViewState && leaf.getViewState().type) || (leaf.view && leaf.view.getViewType ? leaf.view.getViewType() : '')) : '';
    const on = liquidFrameOn(type);
    // opening a screen in a new tab passes through a blank tab for a moment: the frame (and the dock and strip with it) holds
    // while the frame is up, instead of dropping and coming back a frame later. A blank tab that stays is let go of after a beat.
    if (!settled && !on && type === 'empty' && document.body.classList.contains && document.body.classList.contains('tvj-lq-frame')) {
      calmLater('frame', 220, () => this.frameLiquid(true));
      return;
    }
    window.clearTimeout(CALM_TIMERS.get('frame'));
    bodyClass('tvj-lq-frame', on);
    if (this.frameSaved !== on) {
      this.frameSaved = on;
      try { window.localStorage.setItem('tvj-lq-frame', on ? '1' : '0'); } catch { /* no storage */ }
    }
    this.liquidDock(on);
    this.syncSideNav();
    this.syncEdge(true);
    this.syncIslandWordmark(on);
    this.syncPhoneBars(on);
  }

  /** Phones, Obsidian 1.16 and later: its bottom bar can be drawn by the system, over the page, where no style reaches it. While Vision's
   *  own bar is up, the bar's button group is told to stay hidden, whatever Obsidian asks for in between (it shows it again after each
   *  keyboard); with a side panel open or off Vision's screens Obsidian's last wish counts again. The clock and battery follow the page's
   *  light or dark, which can differ from the phone's. Every step is skipped where this Obsidian has no such part. */
  syncPhoneBars(on) {
    const app = this.app, body = typeof document !== 'undefined' ? document.body : null;
    if (!body || !body.classList || !(app && app.isMobile)) return;
    const group = app.mobileNavbar && app.mobileNavbar.buttons, area = app.workspace && app.workspace.containerEl;
    const held = this.nativeBar;
    if (held && (!on || held.group !== group)) {
      if (held.watch) held.watch.disconnect();
      delete held.group.setHidden; // Obsidian's own again
      held.group.setHidden(held.asked);
      this.nativeBar = null;
    }
    if (on && !this.nativeBar && group && typeof group.setHidden === 'function') {
      const own = group.setHidden, bar = { group, asked: !!group.hidden, watch: null, apply: null };
      const drawer = () => !!area && /-sidedock-open/.test(area.className || '');
      bar.apply = () => own.call(group, bar.asked || !drawer());
      group.setHidden = (h) => { bar.asked = !!h; return bar.apply(); };
      if (area && typeof MutationObserver !== 'undefined') { bar.watch = new MutationObserver(bar.apply); bar.watch.observe(area, { attributes: true, attributeFilter: ['class'] }); }
      this.nativeBar = bar;
    }
    if (this.nativeBar) this.nativeBar.apply();
    const status = typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.StatusBar;
    if (!status || typeof status.setStyle !== 'function' || (!on && !this.statusHeld)) return;
    this.statusHeld = !!on;
    const scheme = (on && body.getAttribute('data-tvj-scheme')) || obsidianScheme();
    // a beat later: when the phone itself switches, Obsidian sets the clock's colour right after telling the plugins
    Promise.resolve().then(() => status.setStyle({ style: scheme === 'light' ? 'LIGHT' : 'DARK' })).catch(() => { /* this phone keeps its own */ });
  }

  /** iPhone Dynamic Island Easter egg: conceals the bold VISION wordmark directly behind the hardware pill so it reveals cleanly on iOS screenshots. */
  syncIslandWordmark(on) {
    if (typeof document === 'undefined' || !document.body) return;
    const existing = document.getElementById('tvj-island-wordmark');
    const mobile = !!(this.app && this.app.isMobile) || document.body.classList.contains('is-mobile');
    if (!on || !mobile) { if (existing) existing.remove(); return; }
    let el = existing;
    if (!el) {
      el = document.body.createDiv({ cls: 'tvj-island-wordmark', attr: { id: 'tvj-island-wordmark', 'aria-hidden': 'true' } });
      brandMark(el);
    }
    // CSS custom properties keep literal "env(...)" strings; a real layout property (paddingTop) resolves safe-area-inset-top in px
    let safeTop = 0;
    try {
      const probe = document.createElement('div');
      probe.className = 'tvj-probe tvj-probe-notch'; // styles.css: padding-top is env(safe-area-inset-top)
      document.body.appendChild(probe);
      safeTop = parseFloat(window.getComputedStyle(probe).paddingTop) || 0;
      probe.remove();
    } catch { safeTop = 0; }
    el.classList.toggle('is-island', safeTop >= 48);
  }

  /** Full screen like Helium (desktop): round a Vision screen (edgeFits), Obsidian's ribbon, side panels and top bars
   *  wait off screen and slide in from their edge. On Windows the top bar stays: the window's own buttons are in it. Closed panels are opened so there is something to slide in, and put
   *  back on the way out. */
  syncEdge(wanted) {
    if (typeof document === 'undefined' || !document.body.classList.toggle) return;
    const on = !!wanted && this.settings.edgeHide === true && !this.app.isMobile && edgeFits(this.app);
    document.body.classList.toggle('tvj-edge', on);
    const ws = this.app.workspace;
    if (on && !this.edgeOpened) {
      this.edgeOpened = [ws.leftSplit, ws.rightSplit].filter((s) => s && s.collapsed && s.expand);
      this.edgeOpened.forEach((s) => s.expand());
    } else if (!on && this.edgeOpened) {
      this.edgeOpened.forEach((s) => s.collapse());
      this.edgeOpened = null;
    }
    if (!on) this.clearEdges();
    this.syncWindowButtons();
  }

  /** Nothing of the edge reveal stays behind: no edge that is out, no width noted on <body>, no edge still waiting to come out. */
  clearEdges() {
    if (this.edgeWaits) { for (const t of Object.values(this.edgeWaits)) window.clearTimeout(t); this.edgeWaits = {}; }
    for (const side of ['left', 'right', 'top']) {
      document.body.classList.remove(`tvj-edge-${side}`);
      if (document.body.style && document.body.style.removeProperty) document.body.style.removeProperty(`--tvj-edge-${side}-w`);
    }
  }

  /** Settings opening or closing: the bars come back under it, and the welcome guide waits until it is closed. */
  watchSettings() {
    if (typeof MutationObserver !== 'function' || !document.body || !document.body.nodeType) return;
    let was = settingsOpen();
    const watch = new MutationObserver(() => {
      const open = settingsOpen();
      if (open === was) return;
      was = open;
      if (open && introStop) introStop(); // the start-up film never stays over Settings
      this.syncEdge(true);
      if (!open && this.welcomeWaits) { this.welcomeWaits = false; this.welcome(); }
    });
    watch.observe(document.body, { childList: true });
    this.register(() => watch.disconnect());
  }

  /** The first-run guide covers the whole window, so not while Settings is open (where the plugin was just switched on). */
  welcome() {
    if (this.unloading || this.settingsRead !== 'first' || this.settings.guideShown || this.getTrades(null, true).length) return;
    if (settingsOpen()) this.welcomeWaits = true;
    else new VisionSetup(this).open();
  }

  /** The Mac's close, minimise and zoom buttons go away with the top bar and come back with it. */
  syncWindowButtons() {
    if ((this.app && this.app.isMobile) || (typeof document !== 'undefined' && document.body && document.body.classList.contains('is-mobile'))) return;
    const show = !document.body.classList.contains('tvj-edge') || document.body.classList.contains('tvj-edge-top');
    if (this.buttonsShown === show) return;
    this.buttonsShown = show;
    try {
      const electron = desktopElectron();
      const win = electron && electron.remote && electron.remote.getCurrentWindow ? electron.remote.getCurrentWindow() : null;
      if (!win || !win.setWindowButtonVisibility) return;
      win.setWindowButtonVisibility(show);
      // shown again, macOS puts them back a few pixels off Obsidian's spot until it is set once more
      const at = show && win.getWindowButtonPosition && win.getWindowButtonPosition();
      if (at) win.setWindowButtonPosition(at);
    } catch { /* not a Mac desktop */ }
  }

  /** The pointer at (x, y) decides which edges are out. A menu or a drag in progress holds what is already out. */
  edgePointer(x, y, held) {
    const body = document.body;
    const waits = this.edgeWaits || (this.edgeWaits = {});
    const drop = (side) => { window.clearTimeout(waits[side]); delete waits[side]; };
    if (!body.classList.contains('tvj-edge') || held || document.querySelector('.menu')) { Object.keys(waits).forEach(drop); return; }
    const width = (s) => { const el = document.querySelector(s); return el ? el.offsetWidth : 0; };
    const strip = document.querySelector('.mod-root .workspace-tab-header-container'); // the top bar: it stays out while the pointer is on it
    const title = document.querySelector('.mod-root .workspace-leaf.mod-active .view-header'); // a note's title row comes down with it
    [['left', x, width('.side-dock-ribbon') + width('.mod-left-split'), 10], ['right', window.innerWidth - x, width('.mod-right-split'), 10], ['top', y, (strip ? strip.offsetHeight : 40) + (title ? title.offsetHeight : 0), 18]] // zones: out to the page's outline
      .forEach(([side, d, size, zone]) => {
        if (side === 'top' && body.classList.contains('mod-windows')) return; // the top bar never left
        const cls = `tvj-edge-${side}`, was = body.classList.contains(cls);
        if (!edgeShown(was, d, size, zone)) { drop(side); body.classList.remove(cls); }
        else if (!was && !waits[side]) waits[side] = window.setTimeout(() => { delete waits[side]; if (!body.classList.contains('tvj-edge')) return; if (side !== 'top') body.style.setProperty(`--tvj-edge-${side}-w`, `${size}px`); body.classList.add(cls); this.syncWindowButtons(); }, EDGE_DWELL); // (its width: the tab strip makes room for it)
      });
    this.syncWindowButtons();
  }

  async toggleEdgeHide() {
    this.settings.edgeHide = this.settings.edgeHide !== true;
    await this.saveData(this.settings);
    this.syncEdge(true);
  }

  /** At launch Obsidian can draw the restored screens before it has loaded styles.css (half-styled: no glass,
   *  clipped radar labels). Until the sheet's marker (--tvj-sheet on body) shows, the screens are hidden; then they are
   *  redrawn, measured with the real styles. */
  whenStyled() {
    if (typeof getComputedStyle !== 'function' || !document.head) return;
    const ready = () => getComputedStyle(document.body).getPropertyValue('--tvj-sheet').trim() === '1';
    if (ready()) return;
    // the side panels and the rest of the window are held too: drawn before the sheet they showed as an old,
    // unstyled list (system font, bare buttons) with Obsidian's ribbon, tabs and splits out, for a moment at launch or update
    const edges = !this.app.isMobile ? ', .workspace, .status-bar' : ''; // the whole window waits (the start-up film covers it)
    const shown = this.holdUnseen(`.tvj-dashboard, .tvj-panel${edges} { visibility: hidden !important; }`);
    this.register(shown);
    const started = Date.now();
    // a screen only needs a redraw when it was drawn before the sheet was there. Obsidian adds the sheet before it restores the
    // screens, so usually none was: watching what is drawn while the sheet is missing skips the redraw (a second, visible load
    // of the same screen, every entrance played twice) in that usual case.
    let drawnEarly = false;
    const watch = typeof MutationObserver === 'function' ? new MutationObserver((records) => {
      if (drawnEarly || ready()) return;
      drawnEarly = records.some((r) => r.target && r.target.closest && r.target.closest('.tvj-dashboard'));
    }) : null;
    if (watch) watch.observe(document.body, { childList: true, subtree: true });
    else drawnEarly = true;
    const check = () => {
      if (!ready() && Date.now() - started < 5000) { window.requestAnimationFrame(check); return; }
      if (watch) watch.disconnect();
      shown();
      this.applyStyle();
      if (drawnEarly) this.app.workspace.onLayoutReady(() => this.refreshViews());
    };
    window.requestAnimationFrame(check);
  }

  /** Puts one rule on the page until the function it returns is called. This rule cannot be in styles.css: it is what hides the
   *  screens while styles.css is not there yet. An iPhone older than iOS 16.4 has no such sheets: there the workspace itself waits. */
  holdUnseen(rule) {
    if (typeof CSSStyleSheet === 'function' && Array.isArray(document.adoptedStyleSheets) && CSSStyleSheet.prototype.replaceSync) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(rule);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      return () => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet); };
    }
    const page = this.app.workspace.containerEl;
    if (page) page.toggleVisibility(false);
    return () => { if (page) page.toggleVisibility(true); };
  }

  async setColorMode(mode) {
    const next = colorModeOf(mode);
    this.settings.colorMode = next;
    await this.saveData(this.settings);
    smoothly(() => {
      this.applyStyle();
      this.refreshViews();
    }, 'theme');
    const msg = next === 'auto' ? tx('Color mode: Auto (Obsidian)') : next === 'light' ? tx('Switched to light mode') : tx('Switched to dark mode');
    new Notice(msg, 2200);
  }

  toggleColorMode() {
    const cur = resolveColorScheme(this.settings.colorMode, themeOf(this.settings.theme));
    return this.setColorMode(cur === 'dark' ? 'light' : 'dark');
  }

  applyStyle() {
    const values = styleValues(this.settings);
    for (const key of STYLE_VARS) {
      bodyVar(`--tvj-${key}`, values[key]);
    }
    // the theme owns its scheme (see styles.css, "the theme owns its scheme"): its light or dark text and surfaces
    // reach Vision's screens, panels, dock and dialogs whatever Obsidian's own mode is
    const activeTheme = effectiveTheme(this.settings.theme, this.settings.colorMode);
    const ownScheme = activeTheme ? themeScheme(activeTheme) : (colorModeOf(this.settings.colorMode) === 'auto' ? null : colorModeOf(this.settings.colorMode));
    bodyAttr('data-tvj-scheme', ownScheme || null);
    // Vision (liquidMidnight) & flat Refero replicas keep their exact prompt canvas without the ambient colour washes.
    const monochromeCanvas = this.settings.theme === 'liquidMidnight' || !!(THEMES[this.settings.theme] || {}).flat;
    for (const key of ['--lq-wash-a', '--lq-wash-b', '--lq-wash-c']) bodyVar(key, monochromeCanvas ? 'transparent' : null);
    // light cards (Obsidian's light theme, or a custom theme whose cards are light): the gain and lose accents go deeper to stay readable
    const cardColor = values.card || '';
    bodyClass('tvj-lq-lightcards', /^#[0-9a-f]{6}$/i.test(cardColor) ? hexLight(cardColor) > 0.55 : !!(document.body.classList.contains && document.body.classList.contains('theme-light')));
    // Settings → Style: the typeface and the corners, as attributes on <body> (see styles.css)
    bodyAttr('data-tvj-type', typeStyleOf(this.settings.typeStyle)); // the dropped faces fall back to Inter
    const activeFace = (THEMES[this.settings.theme] || {}).face || null;
    bodyAttr('data-tvj-face', activeFace); // a theme's own lettering (lazy-loaded on demand)
    if (activeFace && typeof this.loadFaceFonts === 'function') this.loadFaceFonts(activeFace);
    const activeEd = editionOf(this.settings.theme);
    bodyAttr('data-tvj-edition', activeEd); // edition personality: layout, buttons, dialogs, motion
    bodyAttr('data-tvj-theme', this.settings.theme || 'liquidMidnight'); // per-theme bespoke architecture
    if (activeEd) edAttachParallax(); else edDetachParallax();
    bodyAttr('data-tvj-flat', (THEMES[this.settings.theme] || {}).flat ? '1' : null);
    bodyAttr('data-tvj-pair', hasMoneyPair(this.settings) ? '1' : null); // a theme with its own win and loss colours
    bodyAttr('data-tvj-signature', this.settings.theme === 'liquidVisionPriority' ? 'priority' : ''); // the one theme that gilds its keys
    bodyAttr('data-tvj-shape', ['soft', 'compact', 'pill'].includes(this.settings.shapeStyle) ? this.settings.shapeStyle : 'soft');
    bodyAttr('data-tvj-look', 'liquid'); // the plugin's mark: every rule of styles.css hangs from it
    if (this.app && this.app.workspace) this.frameLiquid();
    // Settings → Style's extras (glass, chips, colours, cursor, currency) write many values to <body>: they run when a setting changed, not on every pass
    const extrasKey = JSON.stringify(this.settings);
    if (!extrasKey || this.extrasKey !== extrasKey) { this.extrasKey = extrasKey; applyAppearanceExtras(this.settings, this); }
    bodyClass('tvj-custom', !!themeOf(this.settings.theme));
    // Settings → Motion: light motion drops the costliest effects (see motionLevel)
    MOTION_CHOICE = ['full', 'light', 'reduced'].includes(this.settings.motion) ? this.settings.motion : 'auto';
    bodyClass('tvj-motion-full', MOTION_CHOICE === 'full');
    bodyClass('tvj-light', motionLevel() === 'light');
    bodyClass('tvj-motion-still', motionLevel() === 'still');
    if (typeof Event !== 'undefined') document.dispatchEvent(new Event('tvj-motion-change'));
    // Hide P&L: every amount of money on the journal's screens is blurred (the eye key in the tab bar)
    bodyClass('tvj-hide-money', !!this.settings.hideMoney);
    this.watchMoney(!!this.settings.hideMoney);
    if (metalOn(this.settings) && this.metalCanvases) syncMetal(this); // an Accent-tinted metal follows a new accent
    if (this.wallpaperReady) syncWallTone(this); // a new theme or text tone changes what the picture needs
    if (typeof visionMark === 'function') visionMark(); // 38h: the theme's marks on <body>
    if (this.lqDock && this.lqDock.isConnected) this.liquidDock(true);
    if (typeof this.mirrorToPopouts === 'function') this.mirrorToPopouts();
  }

  /** Settings and other pop-out windows have their own <body>: give it the main window's true look (theme, scheme, colours),
   *  so a light theme under Obsidian's dark mode (or the reverse) does not leave its text on the wrong ground. */
  mirrorToPopouts() {
    const main = document.body;
    const docs = new Set();
    try { const st = this.app.setting; const d = (st && st.win && st.win.document) || (st && st.modalEl && st.modalEl.ownerDocument); if (d) docs.add(d); } catch { /* no settings window */ }
    this.app.workspace.iterateAllLeaves && this.app.workspace.iterateAllLeaves((leaf) => { const d = leaf.view && leaf.view.containerEl && leaf.view.containerEl.ownerDocument; if (d) docs.add(d); });
    for (const d of docs) {
      if (!d || d === document || !d.body) continue;
      const b = d.body;
      for (const c of [...b.classList]) if (/^tvj-/.test(c) && !(main.classList.contains(c) && mirrorsToWindow(c))) b.classList.remove(c);
      for (const c of main.classList) if (mirrorsToWindow(c) && !b.classList.contains(c)) b.classList.add(c);
      for (const a of [...b.attributes]) if (/^data-tvj-/.test(a.name) && !main.hasAttribute(a.name)) b.removeAttribute(a.name);
      for (const a of main.attributes) if (/^data-tvj-/.test(a.name) && b.getAttribute(a.name) !== a.value) b.setAttribute(a.name, a.value);
      for (let i = 0; i < main.style.length; i++) { const k = main.style[i]; if (k.startsWith('--') && mirrorsToWindow(k)) b.style.setProperty(k, main.style.getPropertyValue(k)); }
    }
  }

  /** Puts the uploaded background picture (Style panel) behind every screen of the plugin, or takes it away. */
  async applyWallpaper() {
    // Liquid metal takes the picture's place while it is on, under the same wash and frosted cards (see syncMetal)
    this.wallpaperReady = true;
    const run = this.wallpaperRun = (this.wallpaperRun || 0) + 1; // an older pass still reading a picture must not land after a newer one
    const solid = /^#[0-9a-f]{6}$/i.test(this.settings.solidBackground || ''); // a solid colour takes the picture's place
    const metal = !solid && metalOn(this.settings);
    // one of the bundled Vision originals, in colour or greyscale, wins over your own picture while it is picked
    const themed = THEMES[this.settings.theme] || {};
    const preset = metal || solid || themed.flat ? '' : wallPresetKey(this.settings.wallpaperPreset);
    const picked = metal || solid || themed.flat || preset ? null : this.pictureFile('wallpaper');
    const file = picked;
    const video = !!file && CARD_VIDEO_EXTS.includes(file.extension);
    let url = '', fileKeyNow = ''; // written only by the pass that lands, so a stale one cannot pair a key with another picture
    if (preset) url = await this.wallPresetUrl(preset, !!this.settings.wallpaperGrey, false);
    else if (file) {
      // the same file, unchanged: its picture is not read and wrapped again (every pass of this used to make a new address, which
      // restarted the picture, the video and the tone sampling)
      const fileKey = file.stat ? `${file.path}|${file.stat.mtime}|${file.stat.size}` : '';
      if (fileKey && this.wallFileKey === fileKey && this.wallpaperUrl) { url = this.wallpaperUrl; fileKeyNow = fileKey; }
      else {
        try {
          const type = video ? (file.extension === 'webm' ? 'video/webm' : 'video/mp4') : `image/${file.extension === 'jpg' ? 'jpeg' : file.extension}`;
          url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type }));
          fileKeyNow = fileKey;
        } catch { url = ''; }
      }
    }
    if (run !== this.wallpaperRun) { if (url && url !== this.wallpaperUrl && !Object.values(this.wallPresetUrls || {}).includes(url)) URL.revokeObjectURL(url); return; }
    this.wallFileKey = fileKeyNow;
    const old = this.wallpaperUrl;
    this.wallpaperUrl = url;
    this.wallVideoUrl = url && video ? url : '';
    bodyVar('--tvj-wallpaper', url && !video ? `url("${url}")` : null);
    const dim = metal ? this.settings.metalDim || 55 : wallDim(this.settings);
    bodyVar('--tvj-wallpaper-dim', url || metal ? `${dim}%` : null);
    bodyClass('tvj-wallraw', !!url && dim === 0); // Original: nothing at all is laid over the picture
    bodyClass('tvj-wallpaper', !!url || metal);
    bodyClass('tvj-wallvideo', !!this.wallVideoUrl || metal);
    bodyClass('tvj-wallfit', !!url && this.settings.wallpaperFit === 'fit');
    bodyClass('tvj-metal', metal);
    this.syncWallVideos();
    syncMetal(this);
    syncWallTone(this);
    syncPhotoAccent(this);
    if (old && old !== url && !Object.values(this.wallPresetUrls || {}).includes(old)) URL.revokeObjectURL(old); // after the videos moved to the new one
  }

  /** Where the backgrounds are: inside the plugin when they came with it, else the folder downloaded into the vault. */
  async wallDir() {
    const own = `${this.manifest.dir}/art/wall`, adapter = this.app.vault.adapter;
    return !adapter.exists || await adapter.exists(`${own}/ridge.jpg`) ? own : WALL_FOLDER;
  }

  /** A background (see wallDir) as a picture URL, read once and kept; thumb = the small preview. */
  async wallPresetUrl(key, grey, thumb) {
    this.wallPresetUrls = this.wallPresetUrls || {};
    const name = `${key}${grey ? '-grey' : ''}`;
    // the small preview (art/wall/thumb) is cached apart from the full picture; both live in wallPresetUrls, which the
    // revoke guard in applyWallpaper checks
    const slot = thumb ? `thumb:${name}` : name;
    if (this.wallPresetUrls[slot]) return this.wallPresetUrls[slot];
    const dir = await this.wallDir();
    if (thumb) {
      try {
        const data = await this.app.vault.adapter.readBinary(`${dir}/thumb/${name}.jpg`);
        return (this.wallPresetUrls[slot] = URL.createObjectURL(new Blob([data], { type: 'image/jpeg' })));
      } catch { /* no thumbnail: the full picture stands in */ }
    }
    try {
      const path = `${dir}/${name}.jpg`;
      // on a phone the app's own file address is the sure way (a picture read into memory can come back empty there)
      if (this.app.isMobile && this.app.vault.adapter.getResourcePath && !thumb) return !this.app.vault.adapter.exists || await this.app.vault.adapter.exists(path) ? (this.wallPresetUrls[slot] = this.app.vault.adapter.getResourcePath(path)) : '';
      const data = await this.app.vault.adapter.readBinary(path);
      return (this.wallPresetUrls[slot] = URL.createObjectURL(new Blob([data], { type: 'image/jpeg' })));
    } catch { return ''; }
  }

  /** With a video as the background, every open screen of the plugin plays it behind its page, under the same wash
   *  as a picture. Only the screens you can see play (a tab in the background pauses), and with Reduce motion on, or
   *  while Obsidian is hidden, it holds still. */
  syncWallVideos() {
    const url = this.wallVideoUrl || '';
    const still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const away = document.visibilityState === 'hidden';
    this.app.workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view, host = view && view.containerEl;
      if (!host || !host.querySelector) return;
      let video = host.querySelector(':scope > video.tvj-wallvideo');
      const ours = !!(view.contentEl && view.contentEl.classList.contains('tvj-dashboard'));
      if (!url || !ours) {
        if (video) { video.pause(); video.removeAttribute('src'); video.load(); video.remove(); }
        return;
      }
      if (!video) {
        video = document.createElement('video');
        video.className = 'tvj-wallvideo';
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.setAttribute('aria-hidden', 'true');
        host.prepend(video);
      }
      if (video.dataset.src !== url) { video.src = url; video.dataset.src = url; }
      const shown = host.offsetParent !== null; // a tab in the background is display: none
      // light motion (a phone, a slower computer) shows the video's still frame
      if (shown && !still && !away && motionLevel() === 'full') { const playing = video.play(); if (playing && playing.catch) playing.catch(() => {}); } else video.pause();
    });
  }

  /** Obsidian calls this when data.json was changed from outside: another device saved it, and iCloud or Sync brought it here. */
  async onExternalSettingsChange() {
    if (!this.settings) { this.toldEarly = true; return; } // still reading it for the first time: afterStart looks again
    this.fileChanged(); // nothing is saved over the file before it is read
    if (!(await this.lookAtFile())) this.lookAgain();
  }

  /** Saves the settings, one save after the other; one that fails is kept and tried again (writeKept). A file someone else wrote since is read first, and what it says is kept. */
  saveData(data) {
    // what a person changed is noted before anything is waited for: a phone can close the app while the file is still being read or written
    // (also when that takes back what a save that failed had: then it is as the file again, and not as this device's storage)
    if (this.marked && data === this.settings && (this.changedHere() || this.changedHere(this.marked))) { this.markTyped(data); this.keepSaved(JSON.stringify(data)); }
    this.savingNow = this.writeKept('settings', null, () => this.writeSettings(data));
    return this.savingNow;
  }
  async writeSettings(data, again = 0) {
    if (this.fileTime !== undefined && (await this.fileTimeNow()) !== this.fileTime) this.fileChanged(); // also one that was not there before, and one that is gone
    if (!this.settleFirst()) { this.unsaved = true; this.keepWaiting(); return; } // afterStart saves it
    if (this.fileTrouble) {
      if (!(await this.lookAtFile(true))) { this.holdSave(); return; }
      if ((await this.fileTimeNow()) !== this.fileTime) { this.fileChanged(); if (again < 3) return this.writeSettings(data, again + 1); this.holdSave(); return; } // written once more while it was read (issue 35)
    }
    if (this.fileMissing && !this.changedHere()) { this.keepWaiting(); return; } // only an older copy, which could take the place of a newer file on its way
    if (this.fileMissing && !this.oldBase) data.aloneId = `${Date.now()}-${Math.random()}`; // a stamp: a file that comes later and has it grew from this one (takeOutside)
    this.markTyped(data); // when each entry last changed: how another device's file is told from this one (joinSettings)
    const save = newMark(this.deviceSign(), trailOf(data));
    data.saveTrail = { ...trailOf(data), save, seen: joinSeen(seenOf(data), { [this.deviceSign()]: save }) };
    dropOldMarks(data);
    data.saveTrail.sum = fileSum(data);
    const text = JSON.stringify(data);
    this.unsaved = true;
    this.lastWrite = { name: save, text }; // another device's file can meet it before it is read back
    this.keepSaved(text, true); // before the file: Obsidian can be closed in the middle of the writing, and the file is then the old one or half of this one
    let error = null;
    try { await super.saveData(JSON.parse(text)); } catch (e) { error = e; }
    const got = await this.readBack(text);
    if (got === 'other' && again < 3) { this.fileChanged(); return this.writeSettings(data, again + 1); }
    if (got !== 'ours') this.keepWaiting();
    if (got !== 'ours') throw error || new Error('the settings file does not hold what was saved');
    if (this.fileMissing && !this.oldBase) this.oldBase = this.settingsBase; // saved without the newer file: when that comes, it is compared with what both sides began with
    this.unsaved = this.fileMissing = false;
    if (!this.marksSeen) this.byOldVersion(data); // from here on a file without marks is of an older version
    this.rememberFile(save, text); // not data.saveTrail.save: another device's file can have come in during the writing
    this.settingsBase = this.readWell = text; // a good file: if it breaks or goes now, what is open goes into the copy
    this.dropWaiting();
  }

  setMeshDrift(on) {
    if (this.mesh) { this.mesh.stop(); this.mesh = null; }
    document.body.classList.toggle('vk-mesh-on', !!on);
    if (on) { this.mesh = meshDriftStart(document.body, on, (this.settings.meshColours || {})[on]); if (!this.mesh) document.body.classList.remove('vk-mesh-on'); }
    return !!this.mesh;
  }
  async toggleMeshDrift(kind) {
    const same = this.mesh && this.mesh.kind === kind; // the same command again turns it off; the other one swaps
    this.setMeshDrift(same ? false : kind);
    this.settings.meshDrift = this.mesh ? kind : '';
    await this.saveData(this.settings);
  }

  onunload() {
    this.unloading = true;
    for (const face of this.fontFaces || []) document.fonts.delete(face);
    if (this.fontFaces) this.fontFaces.clear();
    if (this.edgeWaits) { for (const t of Object.values(this.edgeWaits)) window.clearTimeout(t); this.edgeWaits = {}; }
    if (this.fadeTimer) { window.clearInterval(this.fadeTimer); this.fadeTimer = null; }
    if (this.calendarTick) { window.clearInterval(this.calendarTick); this.calendarTick = null; }
    this.retryKept();
    this.flushMusicLast();
    this.setMeshDrift(false);
    if (this.idle) return;
    for (const key of STYLE_VARS) document.body.style.removeProperty(`--tvj-${key}`);
    for (const key of ['wallpaper', 'wallpaper-dim']) document.body.style.removeProperty(`--tvj-${key}`);
    this.wallVideoUrl = '';
    const halftone = document.getElementById && document.getElementById('tvj-halftone-defs');
    if (halftone) halftone.remove();
    this.syncWallVideos(); // takes the background videos out
    syncMetal(this, true); // and the liquid metal
    if (this.wallpaperUrl) URL.revokeObjectURL(this.wallpaperUrl);
    for (const u of Object.values(this.wallPresetUrls || {})) URL.revokeObjectURL(u);
    document.body.classList.remove('tvj-custom', 'tvj-wallpaper', 'tvj-wallvideo', 'tvj-wallfit', 'tvj-metal');
    delete document.body.dataset.tvjWallInk;
    stopBeat(); // the music glow
    edDetachParallax();
    sweepBody(document.body); // turned off, the journal leaves nothing of its own on Obsidian's window
  }

  openDashboard() {
    return this.openDashboardTab('overview');
  }

  /** Opens the Journal's trade list showing the trades a chart row stands for: the same accounts and period as
   *  the screen it came from, and `filter` (Journal filter fields) on a clean filter, with the filters open. */
  async showInJournal(scope, period, filter) {
    await this.openView(JOURNAL_VIEW_TYPE);
    const leaf = this.app.workspace.getLeavesOfType(JOURNAL_VIEW_TYPE)[0];
    const view = leaf && leaf.view;
    if (!view || !view.render) return;
    Object.assign(view, { accountScope: scope || 'all', period: period || 'all', mode: 'trades', kind: '', showFilters: true, filter: { ...emptyJournalFilter(), ...filter } });
    smoothly(() => view.render(), 'swap');
  }

  /** Opens the dashboard on one of its tabs (Analytics is its own tab there) */
  async openDashboardTab(tab) {
    const open = () => { const l = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0]; return l && l.view && l.view.render ? l.view : null; };
    const before = open();
    const changed = !before || before.tab !== tab;
    if (before) before.tab = tab; // chosen first, so bringing the view forward draws the right tab once
    const asked = this.dashAsked = (this.dashAsked || 0) + 1; // the newest call wins: an older one still opening must not draw its tab over it
    if (!before) this.pendingDashboardTab = { tab, request: asked };
    await this.openView(VIEW_TYPE);
    if (asked !== this.dashAsked) return;
    const view = open();
    if (view && (changed || view.tab !== tab)) { view.tab = tab; if (view.drawnTab !== tab) smoothly(() => view.render()); }
  }

  /** Opens the view over the current tab, or jumps to it when it is already open. A pinned tab and the side pane
   *  trade notes open in are never replaced: a new tab is used then. */
  async openView(type, select) {
    this.openingViews = this.openingViews || new Map();
    if (type === LOGIC_VIEW_TYPE) this.pendingLogic = select;
    const pending = this.openingViews.get(type);
    if (pending) return pending;
    const opening = this.openViewNow(type, select);
    this.openingViews.set(type, opening);
    try { return await opening; }
    finally { if (this.openingViews.get(type) === opening) this.openingViews.delete(type); }
  }

  async openViewNow(type, select) {
    const { workspace } = this.app;
    this.pendingLogic = type === LOGIC_VIEW_TYPE ? select : undefined; // which tree the Logic screen should show
    const aside = (l) => !!(l.getRoot && (l.getRoot() === workspace.leftSplit || l.getRoot() === workspace.rightSplit));
    const all = workspace.getLeavesOfType(type);
    for (const l of all) if (aside(l) && l.detach) l.detach();
    const existing = all.filter((l) => !aside(l));
    const dashTab = type === VIEW_TYPE ? (this.pendingDashboardTab && this.pendingDashboardTab.tab) || (existing[0] && existing[0].view && existing[0].view.tab) : null;
    TVJ_GOING = { name: labCurtainGoing(type, dashTab), at: Date.now() };
    if (existing.length) {
      await smoothly(async () => {
        if (select && existing[0].view && existing[0].view.render) {
          existing[0].view.current = select;
          existing[0].view.render();
        }
        // a dashboard tab chosen by openDashboardTab is drawn in this same move (a second one after it ran over the curtain's retreat)
        const v = existing[0].view;
        if (type === VIEW_TYPE && v && v.render && v.drawnTab !== v.tab) v.render();
        await workspace.revealLeaf(existing[0]);
        workspace.setActiveLeaf(existing[0], { focus: true });
      });
      return;
    }
    // getLeaf(false) only reuses a tab showing a note, so the tab you are on is taken directly: the last one used in
    // the main area (not a sidebar), unless it is pinned
    const here = workspace.getMostRecentLeaf ? workspace.getMostRecentLeaf(workspace.rootSplit) : null;
    const usable = here && here !== this.sideLeaf && !(here.getViewState && here.getViewState().pinned);
    // a screen opened in the same tab is no change of tab to Obsidian: the side panel is told itself
    if (usable) { await smoothly(async () => { await here.setViewState({ type, active: true }); if (metalOn(this.settings)) syncMetal(this); }); return; }
    // a new tab: Obsidian swaps the whole tab's element (the old page out, a blank one in, then the screen), which is the
    // drop of the wallpaper and frame for a frame. The same soft move as the other two routes holds the old picture until the
    // new screen has drawn.
    await smoothly(async () => {
      const leaf = workspace.getLeaf('tab');
      await leaf.setViewState({ type, active: true });
      workspace.revealLeaf(leaf);
    });
  }

  /** Accounts added by hand plus every account that appears on a trade. */
  allAccounts(trades) {
    return [...new Set([...(this.settings.accounts || []), ...trades.map(accountName)])].sort((a, b) => a.localeCompare(b));
  }

  /** Synced lyrics for what is playing, from LRCLIB (lrclib.net, an open lyrics library: no account, nothing kept
   *  in the vault). Resolves to [{ t, text }] or null when the song has none there. Asked once per song. */
lyricsFor(now) {
    if (!now || !now.title) return Promise.resolve(null);
    const queries = songQueries(now.title, now.by);
    if (!queries.length) return Promise.resolve(null);
    const key = `${now.title}|${now.by || ''}`.toLowerCase();
    this.lyricCache = this.lyricCache || new Map();
    if (this.lyricCache.has(key)) return this.lyricCache.get(key);
    const ask = async (params) => {
      if (typeof requestUrl !== 'function') return [];
      const url = `https://lrclib.net/api/search?${new URLSearchParams(params).toString()}`;
      const res = await requestUrl({ url, headers: { 'User-Agent': 'Vision-Obsidian (https://lrclib.net)' }, throw: false });
      const rows = res.status === 200 ? res.json : [];
      return Array.isArray(rows) ? rows : [];
    };
    let plainRow = null; // a song with words but no timings is kept as a second choice
    const best = (rows, length) => {
      if (!plainRow) plainRow = rows.find((r) => r && r.plainLyrics && !r.instrumental) || null;
      const synced = rows.filter((r) => r && r.syncedLyrics && !r.instrumental);
      // the closest in length; a video with an intro or an outro is longer than the song, so none is ruled out
      synced.sort((a, b) => (length ? Math.abs((a.duration || 0) - length) - Math.abs((b.duration || 0) - length) : 0));
      return synced[0] || null;
    };
    const found = (async () => {
      const kept = await keptLyrics(key);
      if (kept) return kept;
      const length = Number(now.duration) || 0;
      for (const q of queries) {
        try {
          let pick = q.artist ? best(await ask({ track_name: q.track, artist_name: q.artist }), length) : null;
          if (!pick) pick = best(await ask({ q: `${q.track} ${q.artist}`.trim() }), length);
          const lines = pick ? parseLrc(pick.syncedLyrics) : [];
          if (lines.length) { keepLyrics(key, lines); return lines; }
        } catch {
          // try the next reading
        }
      }
      const plain = plainRow ? plainLyricLines(plainRow.plainLyrics) : [];
      return plain.length ? plain : null;
    })();
    this.lyricCache.set(key, found);
    return found;
  }

  /** The playing position now, in seconds: the last one reported, carried on by the clock while playing. */
  playingTime() {
    const now = this.nowPlaying;
    if (!now) return 0;
    const moved = now.playing && this.nowStamp ? (Date.now() - this.nowStamp) / 1000 : 0;
    return (Number(now.time) || 0) + moved;
  }

  /** A lyrics box in `parent`: the line being sung, the next one under it, following the music. `view` owns it. */
  mountLyrics(parent, view) {
    const box = parent.createDiv({ cls: 'tvj-lyrics is-empty' });
    const current = box.createDiv({ cls: 'tvj-lyrics-now' });
    const next = box.createDiv({ cls: 'tvj-lyrics-next' });
    let lines = null, songKey = '', shown = -2;
    const load = () => {
      const now = this.nowPlaying;
      const key = now ? `${now.title}|${now.by}` : '';
      if (key === songKey) return;
      songKey = key;
      lines = null;
      shown = -2;
      box.addClass('is-empty');
      box.removeClass('has-lines');
      current.setText('');
      next.setText('');
      if (!now) return;
      this.lyricsFor(now).then((got) => {
        if (songKey !== key) return;
        lines = lyricsArePlain(got) ? null : got; // this small box shows timed lines only
        box.addClass('has-lines');
        tick();
      });
    };
    const tick = () => {
      if (!box.isConnected) return;
      if (!lines) { box.addClass('is-empty'); return; }
      const at = lyricIndex(lines, this.playingTime() - this.lyricOffset(songKey));
      if (at === shown) return;
      shown = at;
      box.removeClass('is-empty');
      const line = (i) => (i >= 0 && i < lines.length ? lines[i].text || '♪' : '');
      current.setText(at < 0 ? '♪' : line(at));
      next.setText(line(at + 1));
      replayAnimation(current, 'is-in'); // the fade again, for the new line
    };
    this.nowListeners = this.nowListeners || new Set();
    const listener = () => { if (!box.isConnected) { this.nowListeners.delete(listener); return; } load(); tick(); };
    this.nowListeners.add(listener);
    view.register(() => this.nowListeners.delete(listener));
    // five looks a second, each of which writes only when the line changed; the timer ends with the box it serves
    const lyricTimer = window.setInterval(() => { if (!box.isConnected) { window.clearInterval(lyricTimer); return; } tick(); }, 200);
    view.registerInterval(lyricTimer);
    load();
    return box;
  }

  /** A song's own lyrics offset, in seconds (lyrics show that much later, a video's intro; or earlier). `songKey` is "title|by". */
  lyricOffset(songKey) {
    const all = this.settings.lyricOffsets && typeof this.settings.lyricOffsets === 'object' ? this.settings.lyricOffsets : {};
    return Number(all[String(songKey).toLowerCase()]) || 0;
  }
  async setLyricOffset(songKey, value) {
    const all = { ...(this.settings.lyricOffsets && typeof this.settings.lyricOffsets === 'object' ? this.settings.lyricOffsets : {}) };
    const v = Math.round(value * 10) / 10, k = String(songKey).toLowerCase();
    if (v) all[k] = v; else delete all[k];
    const keys = Object.keys(all);
    for (const old of keys.slice(0, Math.max(0, keys.length - 300))) delete all[old]; // keep the newest 300 songs
    this.settings.lyricOffsets = all;
    await this.saveData(this.settings);
    for (const l of this.nowListeners || []) l();
  }

  /** The Music screen's big lyrics in `parent`: every line of the song in a column, the one being sung bright and the rest
   *  dimmed and blurred, kept about a third from the top as the song goes; a line seeks the song when pressed. Plain
   *  lyrics (no timings) show as quiet text. `onState(state)` hears 'idle' (nothing playing), 'loading', 'synced',
   *  'plain' or 'none'. Returns { box, state(), nudge(seconds), reset(), songKey() }. */
  mountMusicLyrics(parent, view, onState) {
    const box = parent.createDiv({ cls: 'vm-lyr', attr: { role: 'region', 'aria-label': tx('Lyrics') } });
    const note = box.createDiv({ cls: 'vm-lyr-note' });
    const inner = box.createDiv({ cls: 'vm-lyr-in' });
    let lines = null, songKey = '', shown = -2, state = 'idle', els = [], holdUntil = 0;
    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const enterState = (s) => {
      const said = s === 'loading' ? tx('Looking for lyrics…') : s === 'none' ? tx('No lyrics for this song') : '';
      note.setText(said);
      if (s === state) return;
      state = s;
      box.setAttribute('data-state', s);
      if (onState) onState(s);
    };
    const seek = (line) => {
      const n = this.nowPlaying, c = this.musicControls || {};
      if (c.seek && n && n.duration > 0) c.seek(Math.max(0, Math.min(1, (line.t + this.lyricOffset(songKey)) / n.duration)));
    };
    const build = () => {
      inner.empty();
      const timed = !lyricsArePlain(lines);
      box.toggleClass('is-plain', !timed);
      els = lines.map((l) => {
        const el = inner.createEl(timed ? 'button' : 'div', { cls: 'vm-ll', text: l.text || '♪' });
        if (timed) el.addEventListener('click', () => seek(l));
        return el;
      });
    };
    let lastFollow = 0, snapTimer = 0;
    // where the box must scroll so the current line sits 35% from its top (the first line, or none yet, rests at the top)
    const aim = (at) => { const el = els[Math.max(0, at)]; return !el || at < 0 ? 0 : Math.max(0, el.offsetTop - box.clientHeight * 0.35); };
    // no fade on the jump: a line that is placed (on open, after a resize, a mode switch) must look as it will rest
    const snap = () => {
      box.addClass('is-snap');
      window.clearTimeout(snapTimer);
      snapTimer = window.setTimeout(() => box.removeClass('is-snap'), 140);
    };
    const follow = (at, instant) => {
      if (Date.now() < holdUntil && !instant) return; // the reader scrolled by hand: leave it a moment
      if (!els[Math.max(0, at)] || !box.clientHeight) return; // hidden for now: the resize watch places it when it shows
      lastFollow = Date.now();
      box.scrollTo({ top: aim(at), behavior: calm || instant ? 'auto' : 'smooth' });
    };
    const paint = () => {
      const at = lyricIndex(lines, this.playingTime() - this.lyricOffset(songKey));
      if (at === shown) return;
      const first = shown === -2;
      shown = at;
      if (first) snap();
      els.forEach((el, i) => { el.setAttribute('data-look', lyricLook(i, at)); });
      follow(at, first);
    };
    // a smooth scroll that never finished (a hidden window, a layout change, a seek mid-way) is put right: the line rests at 35%
    const settle = () => {
      if (shown < -1 || !box.clientHeight || Date.now() < holdUntil || Date.now() - lastFollow < 900) return;
      const to = aim(shown);
      if (Math.abs(box.scrollTop - to) > 4) { snap(); box.scrollTo({ top: to, behavior: 'auto' }); }
    };
    if (typeof ResizeObserver !== 'undefined') {
      const watch = new ResizeObserver(() => { if (shown >= -1 && box.clientHeight) { snap(); follow(shown, true); } });
      watch.observe(box);
      view.register(() => watch.disconnect());
    }
    const tick = () => { if (box.isConnected && state === 'synced') { paint(); settle(); } };
    const load = () => {
      const now = this.nowPlaying;
      const key = now ? `${now.title}|${now.by}` : '';
      if (key === songKey) return;
      songKey = key;
      lines = null; els = []; shown = -2; holdUntil = 0;
      inner.empty();
      box.scrollTo({ top: 0, behavior: 'auto' });
      if (!now) { enterState('idle'); return; }
      enterState('loading');
      this.lyricsFor(now).then((got) => {
        if (songKey !== key) return;
        if (!got || !got.length) { enterState('none'); return; }
        lines = got;
        build();
        enterState(lyricsArePlain(got) ? 'plain' : 'synced');
        tick();
      });
    };
    const hold = () => { holdUntil = Date.now() + 4000; };
    box.addEventListener('wheel', hold, { passive: true });
    box.addEventListener('touchmove', hold, { passive: true });
    this.nowListeners = this.nowListeners || new Set();
    const listener = () => { if (!box.isConnected) { this.nowListeners.delete(listener); return; } load(); tick(); };
    this.nowListeners.add(listener);
    view.register(() => this.nowListeners.delete(listener));
    const timer = window.setInterval(() => { if (!box.isConnected) { window.clearInterval(timer); return; } tick(); }, 200);
    view.registerInterval(timer);
    load();
    const move = (to) => { if (!songKey || state !== 'synced') return; shown = -2; holdUntil = 0; this.setLyricOffset(songKey, to); };
    return { box, state: () => state, songKey: () => songKey, nudge: (d) => move(this.lyricOffset(songKey) + d), reset: () => move(0) };
  }

  // ---- the link player: the sound of any link (YouTube, SoundCloud and most music and video sites), read with
  // yt-dlp and played by the plugin itself: no web page, so no ads and no sign-in. It belongs to the plugin, so it
  // goes on whatever screen is drawn. ----

  /** Whether the link player can run here: a computer with yt-dlp (Settings → yt-dlp path). */
  linkReady() {
    return canRunTools(this.app) && this.settings.linkPlayer !== false;
  }
  linkState() {
    if (!this.linkQueue) {
      const kept = this.settings.linkQueue;
      this.linkQueue = kept && Array.isArray(kept.items) ? { items: kept.items.filter((x) => x && x.link), index: Number(kept.index) || 0 } : { items: [], index: 0 };
    }
    return this.linkQueue;
  }
  saveLinkQueue() {
    const q = this.linkState();
    this.settings.linkQueue = { items: q.items.slice(0, 500).map((x) => ({ link: x.link, title: x.title || '', by: x.by || '', cover: x.cover || '', duration: x.duration || 0, ...(x.collection ? { collection: true } : {}) })), index: q.index };
    window.clearTimeout(this.linkSaveTimer);
    this.linkSaveTimer = window.setTimeout(() => this.saveData(this.settings), 800);
  }
  refreshLinkViews() {
    for (const leaf of this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)) if (leaf.view && leaf.view.paintLink) leaf.view.paintLink();
  }
  /** The plugin's own audio element for links (made once). */
  linkAudio() {
    if (!this.linkEl) {
      const a = new Audio();
      a.preload = 'auto';
      watchBeat(a); // the player glows follow it
      const v = Number(this.settings.musicVolume);
      a.volume = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
      a.addEventListener('ended', () => {
        const repeat = this.settings.linkRepeat;
        if (repeat === 'one') { a.currentTime = 0; a.play().catch(() => {}); return; }
        const q = this.linkState();
        if (q.index + 1 >= q.items.length && repeat === 'all' && q.items.length) { this.linkPlayAt(0); return; }
        this.linkStep(1, true);
      });
      a.addEventListener('error', () => {
        if (!a.getAttribute('src')) return;
        const q = this.linkState();
        const item = q.items[q.index];
        if (item) this.streamCache && this.streamCache.delete(item.link); // a stream link that ran out: asked again next time
        notify('That song could not be played. Going on to the next one.');
        this.linkStep(1, true);
      });
      let last = -1;
      a.addEventListener('timeupdate', () => { const s = Math.floor(a.currentTime || 0); if (s !== last) { last = s; this.linkReport(); } });
      for (const event of ['play', 'pause', 'playing', 'loadedmetadata']) a.addEventListener(event, () => { this.linkReport(); this.refreshLinkViews(); });
      a.addEventListener('play', () => this.claimMusic('link'));
      // a song picked up again (Resume, or handed over from a page that closed) goes on from its second
      a.addEventListener('loadedmetadata', () => {
        const t = this.linkSeekOnce;
        this.linkSeekOnce = 0;
        if (t > 0 && Number.isFinite(a.duration) && t < a.duration - 2) a.currentTime = t;
      });
      this.register(() => { this.flushMusicLast(); a.pause(); a.removeAttribute('src'); });
      this.linkEl = a;
    }
    return this.linkEl;
  }
  /** Tells the lobby's music card, the lyrics and the keys what the link player is playing. */
  linkReport() {
    const q = this.linkState();
    const item = q.items[q.index];
    const a = this.linkEl;
    if (!item || !a || !a.getAttribute('src')) return;
    if (a.paused && this.otherPlays('link')) return; // another source took over: this one stays out of the now-playing
    this.linkMediaSession(item);
    // a stream from another site cannot be listened to: the glow follows the song's beat map instead
    beatTrack(item.link, () => (a.paused ? null : a.currentTime), () => this.songBytes(item.link));
    this.setNowPlaying({ source: 'link', title: item.title || item.link, by: item.by || '', cover: item.cover || '', link: item.link, playing: !a.paused,
      time: Math.floor(a.currentTime || 0), duration: Number.isFinite(a.duration) ? Math.floor(a.duration) : Math.floor(item.duration || 0) }, {
      toggle: () => this.linkToggle(),
      previous: () => { if (a.currentTime > 4) a.currentTime = 0; else this.linkStep(-1); },
      next: () => this.linkStep(1),
      seek: (share) => { if (Number.isFinite(a.duration)) a.currentTime = share * a.duration; },
      volume: (share) => this.setMusicVolume(share),
    });
  }
  /** The songs behind a link: one song, or every song of a playlist, set, album or profile (listed, not played). */
  async streamInfo(link) {
    const got = await runTool(this.settings.ytdlp, ['-J', '--flat-playlist', '--no-warnings', '--', link]); // "--": a link can never be read as an option
    if (!got.ok) { if (got.missing) notify('yt-dlp not found: set its path in the plugin settings'); return { title: '', items: [] }; }
    let j;
    try { j = JSON.parse(got.out); } catch { return { title: '', items: [] }; }
    const entries = j._type === 'playlist' ? (j.entries || []) : [j];
    const youtube = /youtube/i.test(String(j.extractor || j.extractor_key || ''));
    const items = entries.filter(Boolean).map((e) => {
      const url = e.webpage_url || (/^https?:/.test(String(e.url || '')) ? e.url : youtube && e.id ? `https://www.youtube.com/watch?v=${e.id}` : e.url);
      const thumbs = Array.isArray(e.thumbnails) ? e.thumbnails : [];
      return { link: url, title: e.title || '', by: e.uploader || e.channel || j.uploader || j.channel || '', cover: (thumbs.length ? thumbs[thumbs.length - 1].url : e.thumbnail) || '', duration: e.duration || 0 };
    }).filter((x) => x.link);
    return { title: j.title || '', items };
  }
  /** The folder songs are kept in once fetched, with an index from link to file, so a song heard before starts at
   *  once (no yt-dlp call) and plays without a connection. Kept to the newest 600 MB. */
  audioCache() {
    const fs = desktopFs();
    if (!fs) throw new Error('songs are only kept on a computer'); // each caller goes on without a kept song
    const dir = desktopPath(desktopTmp(), 'tvj-music');
    fs.mkdirSync(dir, { recursive: true });
    const indexFile = desktopPath(dir, 'index.json');
    if (!this.audioIndex) { try { this.audioIndex = JSON.parse(fs.readFileSync(indexFile, 'utf8')); } catch { this.audioIndex = {}; } }
    const save = () => { try { fs.writeFileSync(indexFile, JSON.stringify(this.audioIndex)); } catch { /* the cache only speeds things up */ } };
    const trim = () => {
      const all = fs.readdirSync(dir).filter((f) => f !== 'index.json' && f !== 'lyrics.json' && !f.endsWith('.part'))
        .map((f) => { const st = fs.statSync(desktopPath(dir, f)); return { f, t: st.mtimeMs, size: st.size }; }).sort((a, b) => b.t - a.t);
      let bytes = 0;
      for (const x of all) { bytes += x.size; if (bytes > 600 * 1024 * 1024) fs.rmSync(desktopPath(dir, x.f), { force: true }); }
      for (const [link, f] of Object.entries(this.audioIndex)) if (!fs.existsSync(desktopPath(dir, f))) delete this.audioIndex[link];
      save();
    };
    return { fs, dir, save, trim };
  }
  /** A kept song as something the player can play (or null when it is not kept). */
  cachedAudio(link) {
    try {
      const c = this.audioCache();
      const f = this.audioIndex[link];
      if (!f || !c.fs.existsSync(desktopPath(c.dir, f))) return null;
      const now = new Date();
      c.fs.utimesSync(desktopPath(c.dir, f), now, now); // most recently used: kept longest
      const ext = f.split('.').pop().toLowerCase();
      const type = ext === 'mp3' ? 'audio/mpeg' : ext === 'opus' || ext === 'webm' ? 'audio/webm' : ext === 'ogg' ? 'audio/ogg' : 'audio/mp4';
      return URL.createObjectURL(new Blob([c.fs.readFileSync(desktopPath(c.dir, f))], { type }));
    } catch {
      return null;
    }
  }
  /** Fetches a song's sound into the cache (in the background, or before playing a stream the player cannot read). */
  keepAudio(link, id) {
    this.keeping = this.keeping || new Map();
    if (this.keeping.has(link)) return this.keeping.get(link);
    const s = this.settings;
    const pre = s.ffmpeg !== DEFAULT_SETTINGS.ffmpeg ? ['--ffmpeg-location', s.ffmpeg] : [];
    const job = (async () => {
      const c = this.audioCache();
      const name = String(id || Date.now()).replace(/[^\w-]/g, '').slice(0, 80);
      const dl = await runTool(s.ytdlp, [...pre, '-f', 'bestaudio[ext=m4a]/bestaudio/best', '-N', '16', '--no-playlist', '--no-warnings', '--no-part', '-o', desktopPath(c.dir, `${name}.%(ext)s`), '--print', 'after_move:filepath', '--', link]);
      if (!dl.ok || !dl.out.trim()) return false;
      this.audioIndex[link] = desktopName(dl.out.trim().split('\n').pop().trim());
      c.trim();
      return true;
    })().catch(() => false).finally(() => this.keeping.delete(link));
    this.keeping.set(link, job);
    return job;
  }
  /** A song's sound for its beat map: the kept copy, fetched into the cache first when it is not kept yet (the
   *  YouTube and SoundCloud players and a first stream are heard but cannot be listened to). Null without yt-dlp,
   *  or on a phone. */
  async songBytes(link) {
    try {
      const c = this.audioCache();
      if (!this.audioIndex[link] && !await this.keepAudio(link)) return null;
      const buf = c.fs.readFileSync(desktopPath(c.dir, this.audioIndex[link]));
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    } catch {
      return null;
    }
  }
  /** A playable source for one song: a kept copy first; else the stream itself when the player can read it
   *  (YouTube, then kept in the background for next time); else the sound fetched into the cache (SoundCloud). */
  streamSource(item) {
    const kept = this.cachedAudio(item.link);
    if (kept) return Promise.resolve({ title: '', by: '', cover: '', duration: 0, src: kept, local: true });
    this.streamCache = this.streamCache || new Map();
    const known = this.streamCache.get(item.link);
    if (known && Date.now() - known.at < 2 * 3600 * 1000) return known.promise;
    const s = this.settings;
    const promise = (async () => {
      const got = await runTool(s.ytdlp, ['-f', 'bestaudio[protocol^=http][ext=m4a]/bestaudio[protocol^=http]/bestaudio/best', '-j', '--no-playlist', '--no-warnings', '--', item.link]);
      if (!got.ok) { if (got.missing) notify('yt-dlp not found: set its path in the plugin settings'); return null; }
      const j = JSON.parse(got.out.trim().split('\n').pop());
      const meta = { title: j.title || '', by: j.uploader || j.channel || j.artist || '', cover: j.thumbnail || '', duration: j.duration || 0, id: `${String(j.extractor_key || 'x').replace(/\W/g, '')}-${j.id || ''}` };
      if (/^https?$/.test(String(j.protocol || ''))) return { ...meta, src: j.url };
      if (!await this.keepAudio(item.link, meta.id)) return null;
      const src = this.cachedAudio(item.link);
      return src ? { ...meta, src, local: true } : null;
    })().catch(() => null);
    this.streamCache.set(item.link, { at: Date.now(), promise });
    promise.then((r) => { if (!r || r.local) this.streamCache.delete(item.link); });
    return promise;
  }
  /** Fades the link player's volume to `to` over `ms`; resolves when done. */
  linkFade(to, ms = 250) {
    const a = this.linkEl;
    if (!a) return Promise.resolve();
    window.clearInterval(this.fadeTimer);
    const from = a.volume, steps = Math.max(1, Math.round(ms / 25));
    let n = 0;
    this.fading = true;
    return new Promise((done) => {
      this.fadeTimer = window.setInterval(() => {
        n++;
        a.volume = Math.max(0, Math.min(1, from + ((to - from) * n) / steps));
        if (n >= steps) { window.clearInterval(this.fadeTimer); this.fading = false; done(); }
      }, 25);
    });
  }
  linkVolume() {
    const v = Number(this.settings.musicVolume);
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
  }
  linkToggle() {
    const a = this.linkEl;
    if (!a) return;
    if (a.paused) { this.claimMusic('link'); a.volume = 0; a.play().catch(() => {}); this.linkFade(this.linkVolume()); }
    else this.linkFade(0, 200).then(() => a.pause());
  }
  /** The system's media controls (keyboard media keys, the Windows / macOS now-playing panel) drive the link player. */
  linkMediaSession(item) {
    const ms = navigator.mediaSession;
    if (!ms || typeof MediaMetadata === 'undefined' || !item) return;
    if (this.mediaFor !== item.link) {
      this.mediaFor = item.link;
      try { ms.metadata = new MediaMetadata({ title: item.title || '', artist: item.by || '', artwork: item.cover ? [{ src: item.cover, sizes: '512x512' }] : [] }); } catch { /* no media panel here */ }
    }
    if (!this.mediaHandlers) {
      this.mediaHandlers = true;
      const set = (action, run) => { try { ms.setActionHandler(action, run); } catch { /* not offered here */ } };
      set('play', () => this.linkToggle());
      set('pause', () => this.linkToggle());
      set('nexttrack', () => this.linkStep(1));
      set('previoustrack', () => this.linkStep(-1));
      set('seekto', (d) => { if (this.linkEl && Number.isFinite(d.seekTime)) this.linkEl.currentTime = d.seekTime; });
    }
  }

  /** Stops every other sound but `kind` ('link', 'pane', 'soundcloud' or 'youtube'): one thing plays at a time. */
  claimMusic(kind) {
    if (kind !== 'link' && this.linkEl && !this.linkEl.paused) this.linkEl.pause();
    if (kind !== 'pane' && this.paneEl && !this.paneEl.paused) this.paneEl.pause();
    if (kind !== 'soundcloud' && this.scWidget && this.nowPlaying && this.nowPlaying.source === 'soundcloud' && this.nowPlaying.playing) this.scWidget.pause();
    if (kind !== 'youtube') for (const leaf of this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)) if (leaf.view && leaf.view.ytControl) leaf.view.ytControl.pause();
    if (kind !== 'youtube' && this.chrome && this.chrome.running) this.chrome.evaluate("(() => { const v = document.querySelector('video'); if (v) v.pause(); })()");
  }
  /** Stops every other player (the link player is about to start). */
  stopOtherPlayers() { this.claimMusic('link'); }
  /** Whether a source other than `kind` is playing right now (so a paused one must not take the now-playing slot). */
  otherPlays(kind) {
    const n = this.nowPlaying;
    return !!(n && n.playing && n.source && n.source !== kind);
  }

  // ---- the radio's and your files' audio belongs to the plugin, so it goes on when the Music screen is left or closed ----
  musicFolder() { return normalizePath(`${this.settings.folder}/Music`); }
  /** Your music files, in name order. */
  musicFiles() {
    const prefix = `${this.musicFolder()}/`;
    return this.app.vault.getFiles().filter((f) => f.path.startsWith(prefix) && MUSIC_EXTS.includes(f.extension.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }
  paneAudio() {
    if (!this.paneEl) {
      const a = new Audio();
      a.preload = 'auto';
      watchBeat(a);
      a.volume = this.linkVolume();
      a.addEventListener('play', () => this.claimMusic('pane'));
      a.addEventListener('ended', () => { const p = this.panePlaying; if (p && p.kind === 'file') this.musicPlayFile(p.index + 1); });
      a.addEventListener('error', () => { const p = this.panePlaying; if (p && p.kind === 'radio' && a.getAttribute('src')) notify('That station could not be played. Try another one.'); });
      let lastSecond = -1;
      a.addEventListener('timeupdate', () => { const s = Math.floor(a.currentTime || 0); if (s !== lastSecond) { lastSecond = s; this.paneReport(); } });
      for (const event of ['play', 'playing', 'pause', 'loadstart', 'loadedmetadata', 'error']) a.addEventListener(event, () => this.paneReport());
      this.register(() => { this.flushMusicLast(); a.pause(); a.removeAttribute('src'); if (this.paneUrl) URL.revokeObjectURL(this.paneUrl); this.paneUrl = ''; });
      this.paneEl = a;
    }
    return this.paneEl;
  }
  paneReport() {
    const p = this.panePlaying, a = this.paneEl;
    if (!p || !a || !a.getAttribute('src')) return;
    if (a.paused && this.otherPlays(p.kind === 'file' ? 'files' : 'radio')) return;
    const file = p.kind === 'file';
    this.setNowPlaying({ source: file ? 'files' : 'radio', live: !file, title: p.label, by: tx(file ? 'My music' : 'Radio'), cover: '', playing: !a.paused && !a.error, time: Math.floor(a.currentTime || 0), duration: file && Number.isFinite(a.duration) ? Math.floor(a.duration) : 0 }, {
      toggle: () => { if (a.paused) a.play().catch(() => {}); else a.pause(); },
      volume: (share) => this.setMusicVolume(share),
      previous: () => this.paneStep(-1),
      next: () => this.paneStep(1),
      ...(file ? { seek: (share) => { if (Number.isFinite(a.duration)) a.currentTime = share * a.duration; } } : {}),
    });
  }
  /** The file or station before / after the one playing. */
  paneStep(dir) {
    const p = this.panePlaying;
    if (!p) return;
    if (p.kind === 'file') { this.musicPlayFile(p.index + dir); return; }
    const list = this.radioList || [];
    const i = list.findIndex((x) => x.id === p.id);
    if (i >= 0 && list.length > 1) this.musicPlayStation(list[(i + dir + list.length) % list.length]);
  }
  refreshMusicViews() {
    for (const leaf of this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)) if (leaf.view && leaf.view.markPlaying) leaf.view.markPlaying();
  }
  /** Plays the file at `index` of your music (the next one follows by itself), from `at` seconds. */
  async musicPlayFile(index, at = 0) {
    const list = this.musicFiles();
    if (!list.length) return;
    const i = ((index % list.length) + list.length) % list.length;
    const file = list[i];
    const turn = (this.paneTurn = (this.paneTurn || 0) + 1);
    const ext = file.extension.toLowerCase();
    const type = ext === 'mp3' ? 'audio/mpeg' : ext === 'm4a' || ext === 'aac' ? 'audio/mp4' : ext === 'oga' || ext === 'opus' ? 'audio/ogg' : `audio/${ext}`;
    const url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type }));
    if (turn !== this.paneTurn || this.unloading) { URL.revokeObjectURL(url); return; }
    const a = this.paneAudio();
    this.claimMusic('pane');
    const old = this.paneUrl;
    this.paneUrl = url;
    this.panePlaying = { kind: 'file', label: file.basename, index: i, id: file.path };
    a.volume = this.linkVolume();
    a.src = url;
    if (old) URL.revokeObjectURL(old);
    if (at > 0) a.addEventListener('loadedmetadata', () => { if (Number.isFinite(a.duration) && at < a.duration - 2) a.currentTime = at; }, { once: true });
    a.play().catch(() => {});
    this.refreshMusicViews();
  }
  /** Plays a radio station; `list` is the stations it was picked from (Previous and Next go through them). */
  musicPlayStation(station, list) {
    const a = this.paneAudio();
    if (list) this.radioList = list;
    this.claimMusic('pane');
    this.paneTurn = (this.paneTurn || 0) + 1;
    const old = this.paneUrl;
    this.paneUrl = '';
    this.panePlaying = { kind: 'radio', label: station.name, id: station.id, station: { id: station.id, name: station.name, url: station.url, country: station.country || '', bitrate: station.bitrate || 0 } };
    a.volume = this.linkVolume();
    a.src = station.url;
    if (old) URL.revokeObjectURL(old);
    a.play().catch(() => {});
    this.refreshMusicViews();
  }

  // ---- loudness: one setting for every source ----
  /** Sets the loudness (0-1) of whatever plays and of what plays next; every slider and the lobby card come here. */
  setMusicVolume(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    const v = Math.max(0, Math.min(1, n));
    this.settings.musicVolume = v;
    if (this.linkEl && !this.fading) this.linkEl.volume = v;
    if (this.paneEl) this.paneEl.volume = v;
    if (this.scWidget) this.scWidget.setVolume(Math.round(v * 100));
    for (const leaf of this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)) if (leaf.view && leaf.view.ytControl) leaf.view.ytControl.volume(v);
    for (const listener of this.volumeListeners || []) listener(v);
    window.clearTimeout(this.volumeSaveTimer);
    this.volumeSaveTimer = window.setTimeout(() => this.saveData(this.settings), 600);
  }
  /** Calls `listener(volume)` when the loudness is set from elsewhere; `view` owns it. */
  watchMusicVolume(view, listener) {
    this.volumeListeners = this.volumeListeners || new Set();
    this.volumeListeners.add(listener);
    view.register(() => this.volumeListeners.delete(listener));
  }

  // ---- what played last: kept, so Play continues there (nothing starts by itself) ----
  noteMusicLast(now) {
    if (!now || !now.source || now.ad || now.resumable) return;
    const entry = { source: now.source, index: 0, time: Math.floor(now.time || 0), title: now.title || '', by: now.by || '', cover: now.cover || '' };
    if (now.source === 'files' && this.panePlaying) { entry.path = this.panePlaying.id; entry.index = this.panePlaying.index; }
    else if (now.source === 'radio' && this.panePlaying && this.panePlaying.station) entry.station = this.panePlaying.station;
    else if (now.link) { entry.link = now.link; if (now.source === 'link') entry.index = this.linkState().index; }
    if (!entry.path && !entry.station && !entry.link) return;
    this.musicLastDraft = entry;
    const was = this.musicWasPlaying;
    this.musicWasPlaying = !!now.playing;
    if (!now.playing) { if (was) this.flushMusicLast(); return; }
    if (!this.musicLastTimer) this.musicLastTimer = window.setTimeout(() => this.flushMusicLast(), 5000);
  }
  flushMusicLast() {
    window.clearTimeout(this.musicLastTimer);
    this.musicLastTimer = 0;
    if (!this.musicLastDraft) return;
    this.settings.musicLast = this.musicLastDraft;
    this.musicLastDraft = null;
    this.saveData(this.settings);
  }
  /** Shows the last song, paused, where the now-playing is shown (Play continues at its time). Returns whether there was one. */
  loadMusicLast() {
    const last = this.settings.musicLast;
    if (!last || typeof last !== 'object' || !last.source || !(last.link || last.path || last.station)) return false;
    this.nowPlaying = { source: last.source, resumable: true, title: last.title || '', by: last.by || '', cover: last.cover || '', link: last.link || '', playing: false, time: Number(last.time) || 0, duration: 0 };
    this.musicControls = { toggle: () => this.resumeMusic() };
    for (const listener of this.nowListeners || []) listener();
    return true;
  }
  /** Plays the last song again, from where it stopped. */
  async resumeMusic() {
    const last = this.settings.musicLast;
    if (!last) return false;
    const at = Number(last.time) > 2 ? Number(last.time) : 0;
    if (last.path) {
      const i = this.musicFiles().findIndex((f) => f.path === last.path);
      if (i < 0) { notify('That song is no longer in your music.'); return false; }
      this.musicPlayFile(i, at);
      return true;
    }
    if (last.station) { this.musicPlayStation(last.station); return true; }
    if (!last.link) return false;
    if (this.linkReady()) {
      const q = this.linkState();
      let i = q.items.findIndex((x) => x.link === last.link);
      if (i < 0) {
        i = q.items.length ? q.index + 1 : 0;
        q.items.splice(i, 0, { link: last.link, title: last.title || '', by: last.by || '', cover: last.cover || '' });
      }
      this.linkSeekOnce = at;
      this.linkPlayAt(i);
      return true;
    }
    const source = musicSourceOf(last.link);
    if (!source) return false;
    this.settings.musicSource = source.key;
    await this.openView(MUSIC_VIEW_TYPE);
    const leaf = this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)[0];
    if (leaf && leaf.view && leaf.view.openLink) { leaf.view.autoplayOnce = true; await leaf.view.openLink(source, last.link); }
    return true;
  }
  /** Play or pause what is loaded; with nothing loaded, the last song again. */
  toggleMusic() {
    const c = this.musicControls;
    if (this.nowPlaying && c && c.toggle) { c.toggle(); return; }
    this.resumeMusic().then((ok) => { if (!ok) notify('Nothing to play yet: open Music and pick something.'); });
  }
  /** The song after (1) or before (-1) the one playing. */
  stepMusic(dir) {
    const c = this.musicControls;
    const run = c && (dir > 0 ? c.next : c.previous);
    if (run) run(); else notify('Nothing to skip: start a song first.');
  }
  /** The Music screen is closing: a YouTube or SoundCloud page would go silent with it, so the song goes on in the
   *  link player (same second) when it can; else it stops, and shows as the last song, paused. */
  handOffMusic() {
    this.flushMusicLast();
    const now = this.nowPlaying;
    if (this.unloading || !now || (now.source !== 'youtube' && now.source !== 'soundcloud')) return;
    if (now.playing && now.link && this.linkReady()) {
      const q = this.linkState();
      const at = q.items.length ? q.index + 1 : 0;
      q.items.splice(at, 0, { link: now.link, title: now.title || '', by: now.by || '', cover: now.cover || '', duration: now.duration || 0 });
      this.linkSeekOnce = Math.floor(now.time || 0);
      this.linkPlayAt(at);
      return;
    }
    if (!this.loadMusicLast()) this.setNowPlaying(null);
  }

  /** Plays the song at `index` of the link queue; a playlist link there is first opened into its songs. */
  async linkPlayAt(index) {
    const q = this.linkState();
    if (index < 0 || index >= q.items.length) return;
    const turn = (this.linkTurn = (this.linkTurn || 0) + 1);
    q.index = index;
    let item = q.items[index];
    if (isCollectionLink(item.link)) {
      const busy = new Notice(tx('Opening the playlist…'), 0);
      const info = await this.streamInfo(item.link);
      busy.hide();
      if (turn !== this.linkTurn) return;
      if (!info.items.length) { notify('That playlist could not be opened.'); q.items.splice(index, 1); this.saveLinkQueue(); this.refreshLinkViews(); if (index < q.items.length) this.linkPlayAt(index); return; }
      q.items.splice(index, 1, ...info.items);
      item = q.items[index];
    }
    this.linkLoading = true;
    this.saveLinkQueue();
    this.refreshLinkViews();
    const got = await this.streamSource(item);
    if (turn !== this.linkTurn) return;
    this.linkLoading = false;
    if (!got) {
      notify(`${tx('Could not play')}: ${item.title || item.link}`);
      this.refreshLinkViews();
      if (index + 1 < q.items.length) this.linkPlayAt(index + 1);
      return;
    }
    item.title = item.title || got.title;
    item.by = item.by || got.by;
    item.cover = item.cover || got.cover;
    item.duration = got.duration || item.duration;
    this.claimMusic('link');
    const a = this.linkAudio();
    if (!a.paused && a.getAttribute('src')) await this.linkFade(0, 180);
    if (turn !== this.linkTurn) return;
    a.volume = 0;
    a.src = got.src;
    a.play().catch(() => {});
    this.linkFade(this.linkVolume(), 400);
    if (!got.local && got.id) window.setTimeout(() => this.keepAudio(item.link, got.id), 2000);
    this.saveLinkQueue();
    this.refreshLinkViews();
    // the next song is made ready in the background, so it starts without a wait
    const following = q.items[index + 1];
    if (following && !isCollectionLink(following.link)) window.setTimeout(() => this.streamSource(following), 4000);
  }
  linkStep(step, auto) {
    const q = this.linkState();
    const index = q.index + step;
    if (index < 0) return;
    if (index >= q.items.length) { if (auto) this.refreshLinkViews(); return; }
    this.linkPlayAt(index);
  }
  /** A pasted link: played now (it replaces the queue), or added to the end of it. */
  linkOpen(link, mode) {
    // a YouTube song link keeps only the song: its list, index, radio and start-time parts are dropped
    if (/youtube\.com\/watch/i.test(link) && /[?&]v=/.test(link)) {
      try { const u = new URL(link); link = `https://www.youtube.com/watch?v=${u.searchParams.get('v')}`; } catch { /* kept as pasted */ }
    }
    const q = this.linkState();
    const item = { link, title: '', by: '', cover: '', ...(isCollectionLink(link) ? { collection: true } : {}) };
    if (mode === 'queue') {
      q.items.push(item);
      this.saveLinkQueue();
      this.refreshLinkViews();
      if (!this.linkEl || !this.linkEl.getAttribute('src')) this.linkPlayAt(q.items.length - 1);
      return;
    }
    q.items = [item];
    q.index = 0;
    this.linkPlayAt(0);
  }
  /** A whole list (a playlist of yours) into the link queue, playing from `index`. */
  linkPlayList(items, index) {
    const q = this.linkState();
    q.items = items.map((x) => ({ ...x }));
    q.index = index;
    this.linkPlayAt(index);
  }

  /** Your playlists, Favorites first (it is always there): [{ id, name, items: [{ link, title, by, cover }] }]. */
  playlists() {
    const lists = Array.isArray(this.settings.playlists) ? this.settings.playlists.filter((p) => p && p.id && Array.isArray(p.items)) : [];
    if (!lists.some((p) => p.id === FAV_ID)) lists.unshift({ id: FAV_ID, name: 'Favorites', items: [] });
    this.settings.playlists = lists;
    return lists;
  }
  async savePlaylists() {
    await this.saveData(this.settings);
    for (const listener of this.nowListeners || []) listener(); // the heart buttons follow
    for (const m of this.playlistModals || []) m.render();
    for (const leaf of this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)) if (leaf.view && leaf.view.refreshPlaylists) leaf.view.refreshPlaylists();
  }
  async createPlaylist(name) {
    const clean = String(name || '').trim().slice(0, 60);
    if (!clean) return null;
    const list = { id: `pl${Date.now().toString(36)}`, name: clean, items: [] };
    this.settings.playlists = [...this.playlists(), list];
    await this.savePlaylists();
    return list;
  }
  /** Title, artist and cover for a YouTube or SoundCloud link, from each site's public "oEmbed" address. */
  async linkInfo(link) {
    const source = musicSourceOf(link);
    const info = { link, title: '', by: '', cover: '' };
    if (!source) return info;
    const target = source.key === 'youtube' ? youtubeTarget(link) : null;
    if (target && target.video) info.cover = `https://i.ytimg.com/vi/${target.video}/hqdefault.jpg`;
    const url = source.key === 'youtube'
      ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link)}`
      : `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(link)}`;
    try {
      const res = await requestUrl({ url, throw: false });
      const data = res.status === 200 ? res.json : null;
      if (data) {
        info.title = String(data.title || '').slice(0, 160);
        info.by = String(data.author_name || '').slice(0, 80);
        if (!info.cover && data.thumbnail_url) info.cover = String(data.thumbnail_url);
        // SoundCloud names a track "Title by Artist": the artist is kept apart
        if (info.by && info.title.endsWith(` by ${info.by}`)) info.title = info.title.slice(0, -(` by ${info.by}`).length);
      }
    } catch {
      // the link is kept with its address as its name
    }
    if (!info.title) info.title = String(link).replace(/^https?:\/\/(www\.|m\.)?/, '').slice(0, 80);
    if (isCollectionLink(link)) info.collection = true;
    return info;
  }
  async addToPlaylist(id, item) {
    const list = this.playlists().find((p) => p.id === id);
    if (!list || !item || !item.link) return false;
    if (list.items.some((x) => x.link === item.link)) { notify('Already in this playlist.'); return false; }
    list.items.push({ link: item.link, title: item.title || '', by: item.by || '', cover: item.cover || '', ...(item.collection ? { collection: true } : {}) });
    await this.savePlaylists();
    return true;
  }
  async addLinkToPlaylist(id, link) {
    const clean = String(link || '').trim();
    if (!musicSourceOf(clean)) { notify('Paste a YouTube or SoundCloud link.'); return false; }
    return this.addToPlaylist(id, await this.linkInfo(clean));
  }
  /** What is playing now, as a playlist item (null for the radio and your files: they have no link). */
  nowItem() {
    const now = this.nowPlaying;
    return now && now.link ? { link: now.link, title: now.title || '', by: now.by || '', cover: now.cover || '' } : null;
  }
  isFavorite(link) {
    return !!link && this.playlists().find((p) => p.id === FAV_ID).items.some((x) => x.link === link);
  }
  async toggleFavorite() {
    const item = this.nowItem();
    if (!item) { notify('Play a song from YouTube or SoundCloud to keep it.'); return; }
    const fav = this.playlists().find((p) => p.id === FAV_ID);
    if (fav.items.some((x) => x.link === item.link)) fav.items = fav.items.filter((x) => x.link !== item.link);
    else fav.items.push(item);
    await this.savePlaylists();
  }
  /** Plays a playlist item in the Music pane; `run` ({ id, index }) lets the playlist go on to the next item. */
  async playMusicItem(item, run) {
    if (this.linkReady() && item && musicSourceOf(item.link)) {
      // ad-free: with yt-dlp every YouTube and SoundCloud song plays in the link player, not in the service's own page
      const list = run && this.playlists().find((p) => p.id === run.id);
      this.playlistRun = null;
      await this.openView(MUSIC_VIEW_TYPE);
      if (list && list.items.length) {
        this.settings.musicSource = 'link';
        this.linkPlayList(list.items, run.index);
        for (const m of this.playlistModals || []) m.render();
      } else this.linkOpen(item.link, 'play');
      return;
    }
    const source = musicSourceOf(item && item.link);
    if (!source) { notify('That link is not from YouTube or SoundCloud.'); return; }
    this.playlistRun = run || null;
    this.playlistRunAt = Date.now();
    for (const m of this.playlistModals || []) m.render();
    // leaving YouTube for SoundCloud: the browser that plays YouTube in the background is paused first
    if (source.key !== 'youtube' && this.chrome && this.chrome.running) this.chrome.evaluate("(() => { const v = document.querySelector('video'); if (v) v.pause(); })()");
    this.settings.musicSource = source.key;
    await this.openView(MUSIC_VIEW_TYPE);
    const leaf = this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)[0];
    const view = leaf && leaf.view;
    if (!view || !view.openLink) return;
    view.autoplayOnce = true;
    await view.openLink(source, item.link);
  }
  /** The playlist being played moves on by `step`. A whole collection (a playlist link) is left only when `force`
   *  is set: inside it, its own player goes on. Returns whether it moved. */
  advancePlaylist(step = 1, force = false) {
    const run = this.playlistRun;
    if (!run) return false;
    const list = this.playlists().find((p) => p.id === run.id);
    const here = list && list.items[run.index];
    if (!list || (!force && here && isCollectionLink(here.link))) return false;
    const index = run.index + step;
    if (index < 0 || index >= list.items.length) { if (step > 0) this.playlistRun = null; return false; }
    this.playMusicItem(list.items[index], { id: run.id, index });
    return true;
  }
  /** The "add to a playlist" choices for `item`, as menu items: one per playlist, then your playlists and a new one. */
  playlistMenuItems(menu, item) {
    for (const p of this.playlists().filter((x) => x.id !== FAV_ID)) {
      menu.addItem((m) => m.setTitle(`${tx('Add to')} ${p.name}`).setIcon('list-music').onClick(() => this.addToPlaylist(p.id, item)));
    }
    menu.addItem((m) => m.setTitle(tx('Open your playlists')).setIcon('list-music').onClick(() => new PlaylistsModal(this.app, this).open()));
    menu.addItem((m) => m.setTitle(tx('New playlist…')).setIcon('plus').onClick(() => {
      new TextPromptModal(this.app, 'Playlist name', '', async (name) => { const p = await this.createPlaylist(name); if (p) this.addToPlaylist(p.id, item); }).open();
    }));
  }
  /** A heart (keep the song in Favorites) and, unless `withPlus` is false, a "+" (add it to one of your playlists) in `parent`. */
  mountSaveButtons(parent, view, cls = 'tvj-music-key', withPlus = true) {
    const heart = parent.createEl('button', { cls: `${cls} tvj-music-heart`, attr: { 'aria-label': 'Keep in Favorites' } });
    setIcon(heart, 'heart');
    heart.addEventListener('click', (e) => { e.stopPropagation(); this.toggleFavorite(); });
    if (withPlus) {
      const plus = parent.createEl('button', { cls: `${cls} tvj-music-plus`, attr: { 'aria-label': 'Add to a playlist' } });
      setIcon(plus, 'list-plus');
      plus.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this.nowItem();
        if (!item) { new PlaylistsModal(this.app, this).open(); return; }
        const menu = new Menu();
        this.playlistMenuItems(menu, item);
        menu.showAtMouseEvent(e);
      });
    }
    const paint = () => {
      if (!heart.isConnected) return;
      const item = this.nowItem();
      const on = !!item && this.isFavorite(item.link);
      heart.classList.toggle('is-on', on);
      heart.setAttribute('aria-label', tx(on ? 'Remove from Favorites' : 'Keep in Favorites'));
      heart.disabled = !item;
      };
    this.nowListeners = this.nowListeners || new Set();
    const listener = () => { if (!heart.isConnected) { this.nowListeners.delete(listener); return; } paint(); }; // a screen drawn again leaves nothing behind
    this.nowListeners.add(listener);
    view.register(() => this.nowListeners.delete(listener));
    paint();
  }

  /** What the Music pane is playing, for other screens to show (the lobby's music card):
   *  { title, by, cover, playing, time, duration } or null. `controls`: { toggle, previous, next, seek(share) },
   *  any of which may be missing (a radio station has no "next"). */
  setNowPlaying(now, controls) {
    const before = JSON.stringify(this.nowPlaying || null);
    this.nowPlaying = now;
    if (now && (!before || before === 'null' || JSON.parse(before).time !== now.time)) this.nowStamp = Date.now();
    this.musicControls = controls || {};
    if (now) this.noteMusicLast(now);
    if (JSON.stringify(now || null) === before) return;
    for (const listener of this.nowListeners || []) listener();
  }

  /** The lobby's music card: a record that turns while music plays (the song's cover is its label), and beside
   *  it the title, a time line and Previous / Play / Next for what the Music pane is playing. With nothing
   *  playing, the record opens the Music pane. `view` owns it. */
  certificateFolder() {
    return normalizePath(`${this.settings.folder}/Certificates`);
  }
  /** Every certificate (pictures and PDFs in <journal folder>/Certificates), newest first. */
  certificateFiles() {
    const prefix = `${this.certificateFolder()}/`;
    return this.app.vault.getFiles().filter((f) => f.path.startsWith(prefix) && CERT_EXT.test(f.extension)).sort((a, b) => b.name.localeCompare(a.name));
  }
  /** The certificates the lobby shows, in their order (files that were deleted drop out). */
  shownCertificates() {
    return (Array.isArray(this.settings.certificates) ? this.settings.certificates : [])
      .map((path) => this.app.vault.getAbstractFileByPath(path)).filter((f) => f instanceof TFile);
  }
  async setCertificateShown(path, on) {
    const list = (Array.isArray(this.settings.certificates) ? this.settings.certificates : []).filter((p) => p !== path);
    this.settings.certificates = on ? [...list, path] : list;
    await this.saveData(this.settings);
    this.refreshViews();
  }
  /** Copies picked pictures or PDFs into the Certificates folder as "<date> <title>.<ext>" (the file name is the
   *  title); `show` also puts them in the lobby. Returns how many were added. */
  async addCertificates(fileList, show) {
    const folder = this.certificateFolder();
    await this.ensureFolder(folder);
    const added = [];
    for (const picked of Array.from(fileList || [])) {
      const ext = (picked.name.split('.').pop() || '').toLowerCase();
      if (!CERT_EXT.test(ext)) { notify(`Not a picture or PDF: ${picked.name}`); continue; }
      if (picked.size > CERT_MAX_BYTES) { notify(`Too large (over 15 MB): ${picked.name}`); continue; }
      const title = safeName(picked.name.replace(/\.[^.]+$/, '')) || 'Certificate';
      let path = normalizePath(`${folder}/${isoDay(new Date())} ${title}.${ext}`);
      for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${folder}/${isoDay(new Date())} ${title} ${n}.${ext}`);
      await this.app.vault.createBinary(path, await picked.arrayBuffer());
      added.push(path);
    }
    if (!added.length) return 0;
    if (show) {
      this.settings.certificates = [...(Array.isArray(this.settings.certificates) ? this.settings.certificates : []), ...added];
      await this.saveData(this.settings);
    }
    notify(added.length === 1 ? 'Certificate added.' : `${added.length} certificates added.`);
    this.refreshViews();
    return added.length;
  }
  /** Puts a certificate's picture into `frame`: the file itself, or a PDF's first page (drawn once, then kept). */
  certificateThumb(frame, file) {
    if (file.extension.toLowerCase() !== 'pdf') {
      frame.createEl('img', { attr: { src: this.app.vault.getResourcePath(file), alt: certTitle(file), loading: 'lazy' } });
      return;
    }
    const img = frame.createEl('img', { attr: { alt: certTitle(file) } });
    this.pdfThumbs = this.pdfThumbs || new Map();
    const key = `${file.path}|${file.stat ? file.stat.mtime : ''}`;
    const show = (url) => { if (url) img.setAttribute('src', url); else { img.remove(); setIcon(frame.createSpan({ cls: 'tvj-mcert-pdf' }), 'file-text'); } };
    if (this.pdfThumbs.has(key)) { this.pdfThumbs.get(key).then(show); return; }
    const made = (async () => {
      try {
        if (typeof loadPdfJs !== 'function') return '';
        const pdfjs = await loadPdfJs();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(await this.app.vault.readBinary(file)) }).promise;
        const page = await doc.getPage(1);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 900 / Math.max(base.width, base.height) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        doc.destroy();
        return canvas.toDataURL('image/jpeg', 0.88);
      } catch {
        return '';
      }
    })();
    this.pdfThumbs.set(key, made);
    made.then(show);
  }
  /** The lobby's certificates: the ones you picked, under the flex and gym cards, and Choose… to pick them. */
  renderCertificates(parent) {
    const shown = this.shownCertificates();
    const box = parent.createDiv({ cls: 'tvj-member-certs' });
    const head = box.createDiv({ cls: 'tvj-mcerts-head' });
    head.createDiv({ cls: 'tvj-card-title', text: 'Certificates' });
    const choose = () => new CertificatesModal(this.app, this).open();
    if (!shown.length) {
      const empty = box.createEl('button', { cls: 'tvj-mcerts-empty' });
      setIcon(empty.createSpan({ cls: 'tvj-mcerts-empty-icon' }), 'award');
      empty.createDiv({ cls: 'tvj-mcerts-empty-title', text: 'Show your certificates' });
      empty.createDiv({ cls: 'tvj-muted', text: 'Funded accounts, payouts, passed evaluations: pick the ones to show here.' });
      empty.addEventListener('click', choose);
      return;
    }
    head.createEl('button', { cls: 'tvj-link', text: 'Choose…' }).addEventListener('click', choose);
    const grid = box.createDiv({ cls: 'tvj-mcerts' });
    for (const file of shown) {
      const tile = grid.createDiv({ cls: 'tvj-mcert', attr: { role: 'button', tabindex: '0', 'aria-label': `Open ${certTitle(file)}` } });
      this.certificateThumb(tile.createDiv({ cls: 'tvj-mcert-frame' }), file);
      tile.createDiv({ cls: 'tvj-mcert-name', text: certTitle(file) });
      tile.addEventListener('click', () => {
        if (file.extension.toLowerCase() === 'pdf') this.app.workspace.getLeaf('tab').openFile(file);
        else new ShotModal(this.app, file, certTitle(file)).open();
      });
      pressOnKey(tile);
    }
  }

  /** Forex Factory's calendar for this week ({ fetchedOn, fetchedAt, events }), kept in the settings so it shows
   *  offline too. It is fetched again at most once a day: the first time True Journal opens on a new day (and only
   *  then — the feed asks not to be fetched often). Resolves to what is kept when the fetch fails. */
  async calendar() {
    const kept = this.settings.calendarCache && Array.isArray(this.settings.calendarCache.events) ? this.settings.calendarCache : null;
    const today = isoDay(new Date());
    if (kept && kept.fetchedOn === today) return kept;
    if (!this.calendarJob) {
      this.calendarJob = (async () => {
        try {
          const res = await labWithin(requestUrl({ url: FF_CALENDAR_URL, throw: false }), 15000);
          const rows = res && res.status === 200 ? res.json : null;
          if (!Array.isArray(rows)) return kept;
          const next = { fetchedOn: today, fetchedAt: Date.now(), events: readCalendar(rows) };
          this.settings.calendarCache = next;
          await this.saveData(this.settings);
          this.refreshViews();
          return next;
        } catch {
          return kept; // offline: the week kept from before, tried again next time
        } finally {
          this.calendarJob = null;
        }
      })();
    }
    return this.calendarJob;
  }

  /** Market headlines { items, at }: the public feeds in NEWS_FEEDS, kept for a month in news.json beside the plugin
   *  (so the week and month have something to count), and fetched again only after 15 minutes unless asked. */
  async loadNews(force) {
    const adapter = this.app.vault.adapter, path = `${this.manifest.dir}/news.json`;
    if (!this.newsKept) {
      let kept = null;
      try { kept = JSON.parse(await adapter.read(path)); } catch { /* first time */ }
      this.newsKept = kept && Array.isArray(kept.items) ? kept : { items: [], at: 0 };
    }
    if (!force && Date.now() - this.newsKept.at < 15 * 60000) return this.newsKept;
    // the weeks before the last one are asked for once a day, and only while they are thin
    const today = isoDay(new Date()), back = this.newsKept.filled === today ? [] : newsBackfill(this.newsKept.items);
    const got = await Promise.all([...NEWS_FEEDS, ...back].map(async ([source, url]) => {
      try {
        const res = await labWithin(requestUrl({ url, headers: { 'User-Agent': 'Mozilla/5.0' }, throw: false }), 15000);
        return res && res.status === 200 ? readNewsFeed(res.text, source) : [];
      } catch {
        return [];
      }
    }));
    const fresh = got.flat();
    if (!fresh.length) {
      if (this.newsKept.items.length) return this.newsKept;
      throw new Error(tx('Could not reach the news feeds.'));
    }
    this.newsKept = { items: mergeNews(this.newsKept.items, fresh), at: Date.now(), filled: today };
    try { await adapter.write(path, JSON.stringify(this.newsKept)); } catch { /* shown anyway */ }
    return this.newsKept;
  }

  /** The lobby's calendar card: the week's events from today on, by day, in this computer's time, with the impact
   *  and currency to show (kept in the settings). Today's past events are dimmed. `clockChip` names the clock in the head, where
   *  another one is on the same screen; `onTick` runs with the countdown's own timer. */
  renderCalendarCard(parent, { clockChip, onTick } = {}) {
    const s = this.settings, vi = LANG === 'vi';
    const box = parent.createDiv({ cls: 'tvj-card tvj-calendar' });
    const head = box.createDiv({ cls: 'tvj-card-head' });
    head.createDiv({ cls: 'tvj-card-title', text: 'Economic calendar' });
    if (clockChip) head.createSpan({ cls: 'vk-chip', text: tx('Your computer\'s time') });
    const tools = head.createDiv({ cls: 'tvj-options tvj-calendar-tools' });
    const impacts = Array.isArray(s.calendarImpacts) ? s.calendarImpacts : ['High', 'Medium'];
    const currency = typeof s.calendarCurrency === 'string' ? s.calendarCurrency : 'USD';
    const save = async () => { await this.saveData(s); this.refreshViews(); };
    for (const level of ['High', 'Medium', 'Low']) {
      const on = impacts.includes(level);
      vkToggle(tools, level, on, null, { tone: level === 'High' ? 'bad' : '', cls: `vk-impact is-${level.toLowerCase()}` })
        .addEventListener('click', () => { s.calendarImpacts = on ? impacts.filter((x) => x !== level) : [...impacts, level]; save(); });
    }
    const pick = tools.createEl('select', { cls: 'dropdown', attr: { 'aria-label': 'Currency' } });
    for (const [value, text] of [['', 'All'], ...FF_CURRENCIES.map((x) => [x, x])]) pick.createEl('option', { value, text });
    pick.value = currency;
    pick.addEventListener('change', () => { s.calendarCurrency = pick.value; save(); });
    const body = box.createDiv({ cls: 'tvj-calendar-body' });
    const draw = (cal) => {
      body.empty();
      if (!cal) { body.createEl('p', { cls: 'tvj-muted', text: 'Getting this week\'s calendar from Forex Factory…' }); return; }
      const now = new Date();
      const days = calendarDays(cal.events, { currency, impacts, now });
      if (!days.length) body.createEl('p', { cls: 'tvj-muted', text: impacts.length ? 'Nothing left this week for these filters.' : 'Pick an impact to show.' });
      const today = isoDay(now), tomorrow = isoDay(new Date(now.getTime() + 86400000));
      const clock = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
      // the next event: a "Now" line just above it and a countdown on it, kept current while the lobby is open
      const nextAt = Math.min(...days.flatMap((x) => x.events.map((e) => e.at)).filter((at) => at >= now.getTime()));
      let countdown = null;
      for (const { day, events } of days) {
        const d = new Date(`${day}T12:00:00`);
        const label = day === today ? tx('Today') : day === tomorrow ? tx('Tomorrow')
          : d.toLocaleDateString(vi ? 'vi-VN' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short' });
        body.createDiv({ cls: 'tvj-calendar-day', text: label });
        for (const e of events) {
          const isNext = e.at === nextAt;
          if (isNext && !countdown) body.createDiv({ cls: 'tvj-calendar-now', text: `${tx('Now')} · ${clock(now.getTime())}` });
          const row = body.createDiv({ cls: `tvj-calendar-row${e.at < now.getTime() ? ' is-past' : ''}${isNext ? ' is-next' : ''}` });
          row.createSpan({ cls: 'tvj-calendar-time', text: clock(e.at) });
          row.createSpan({ cls: `tvj-impact is-${e.impact.toLowerCase()}`, attr: { 'aria-label': tx(`${e.impact} impact`), title: tx(`${e.impact} impact`) } });
          row.createSpan({ cls: 'tvj-calendar-ccy', text: e.country });
          row.createSpan({ cls: 'tvj-calendar-title', text: e.title });
          const figures = [e.forecast && `${vi ? 'Dự báo' : 'F'} ${e.forecast}`, e.previous && `${vi ? 'Trước' : 'P'} ${e.previous}`].filter(Boolean).join(' · ');
          if (figures) row.createSpan({ cls: 'tvj-muted tvj-calendar-figures', text: figures, attr: { title: vi ? 'Dự báo · kỳ trước' : 'Forecast · previous' } });
          if (isNext && !countdown) countdown = row.createSpan({ cls: 'tvj-calendar-countdown', text: untilText(e.at - now.getTime()) });
        }
      }
      if (this.calendarTick) window.clearInterval(this.calendarTick);
      if (countdown || onTick) { // a read above may count minutes even when the filters leave no countdown here
        this.calendarTick = window.setInterval(() => {
          if (!(countdown || box).isConnected) { window.clearInterval(this.calendarTick); return; }
          if (onTick) onTick();
          if (!countdown) return;
          const left = nextAt - Date.now();
          if (left <= 0) { window.clearInterval(this.calendarTick); draw(cal); return; } // it has happened: the next one takes over
          countdown.setText(untilText(left));
        }, 30000);
      }
      const when = new Date(cal.fetchedAt);
      box.createDiv({ cls: 'tvj-muted tvj-calendar-note', text: vi ? `Từ Forex Factory · cập nhật ${when.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric' })} · giờ trên máy này`
        : `From Forex Factory · updated ${when.toLocaleString('en-US', { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })} · times on this computer's clock` });
    };
    const kept = s.calendarCache && Array.isArray(s.calendarCache.events) ? s.calendarCache : null;
    draw(kept);
    if (!kept || kept.fetchedOn !== isoDay(new Date())) this.calendar().then((cal) => { if (box.isConnected && cal && cal !== kept) draw(cal); });
  }

  renderMusicCard(parent, view) {
    const card = parent.createDiv({ cls: 'tvj-card tvj-music-card' });
    const hide = card.createEl('button', { cls: 'tvj-music-hide', attr: { 'aria-label': 'Hide the music card' } });
    setIcon(hide, 'x');
    hide.addEventListener('click', async (e) => {
      e.stopPropagation();
      this.settings.lobbyMusicHidden = true;
      await this.saveData(this.settings);
      notify('Music card hidden. Settings → "Music card in the lobby" brings it back.');
      this.refreshViews();
    });
    const disc = card.createEl('button', { cls: 'tvj-disc', attr: { 'aria-label': 'Play or pause the music' } });
    const plate = disc.createSpan({ cls: 'tvj-disc-plate' });
    const art = plate.createEl('img', { cls: 'tvj-disc-art', attr: { alt: '' } });
    plate.createSpan({ cls: 'tvj-disc-hole' });
    const side = card.createDiv({ cls: 'tvj-music-card-side' });
    const label = side.createDiv({ cls: 'tvj-eyebrow', text: 'Music' });
    const title = side.createDiv({ cls: 'tvj-disc-title' });
    const by = side.createDiv({ cls: 'tvj-muted' });
    const line = side.createDiv({ cls: 'tvj-player-line', attr: { role: 'slider', 'aria-label': 'Position in the song', tabindex: '0' } });
    const fill = line.createDiv({ cls: 'tvj-player-fill' });
    const times = side.createDiv({ cls: 'tvj-player-times' });
    const at = times.createSpan({ text: '0:00' });
    const total = times.createSpan({ text: '0:00' });
    this.mountLyrics(side, view);
    // the keys are bare glyphs, as on a music player: no boxes around them
    const glyph = (el, name) => {
      el.empty();
      const svg = el.createSvg('svg', { attr: { viewBox: '0 0 24 24', 'aria-hidden': 'true' } });
      for (const [d, line] of MUSIC_GLYPHS[name]) svg.createSvg('path', { attr: line ? { d, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round' } : { d, fill: 'currentColor' } });
      el.dataset.glyph = name;
    };
    const keys = side.createDiv({ cls: 'tvj-music-card-keys' });
    const previous = keys.createEl('button', { cls: 'tvj-music-key', attr: { 'aria-label': 'Previous' } });
    const toggle = keys.createEl('button', { cls: 'tvj-music-key is-main', attr: { 'aria-label': 'Play or pause the music' } });
    const next = keys.createEl('button', { cls: 'tvj-music-key', attr: { 'aria-label': 'Next' } });
    glyph(previous, 'previous');
    glyph(toggle, 'play');
    glyph(next, 'next');
    this.mountSaveButtons(keys, view);
    // loudness: a quiet speaker, a line to drag, a loud speaker
    const loud = side.createDiv({ cls: 'tvj-music-volume' });
    glyph(loud.createSpan({ cls: 'tvj-music-volume-icon' }), 'quiet');
    const volumeLine = loud.createDiv({ cls: 'tvj-player-line', attr: { role: 'slider', 'aria-label': txIn('music', 'Volume'), tabindex: '0', 'aria-valuemin': '0', 'aria-valuemax': '100' } });
    const volumeFill = volumeLine.createDiv({ cls: 'tvj-player-fill' });
    glyph(loud.createSpan({ cls: 'tvj-music-volume-icon' }), 'loud');
    const volumeNow = () => { const v = Number(this.settings.musicVolume); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; };
    const showVolume = (share) => { fillTo(volumeFill, share); volumeLine.setAttribute('aria-valuenow', String(Math.round(share * 100))); };
    const setVolume = (share) => this.setMusicVolume(share); // one place sets it for every source, and saves it
    this.watchMusicVolume(view, showVolume); // a slider elsewhere moves this one too
    showVolume(volumeNow());
    let volumeHeld = false;
    const volumeAt = (e) => { const box = volumeLine.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)); };
    volumeLine.addEventListener('pointerdown', (e) => {
      volumeHeld = true;
      volumeLine.addClass('is-held');
      try { volumeLine.setPointerCapture(e.pointerId); } catch { /* the drag still works while over the line */ }
      setVolume(volumeAt(e), false);
      e.preventDefault();
    });
    volumeLine.addEventListener('pointermove', (e) => { if (volumeHeld) setVolume(volumeAt(e), false); });
    for (const event of ['pointerup', 'pointercancel']) volumeLine.addEventListener(event, () => { if (!volumeHeld) return; volumeHeld = false; volumeLine.removeClass('is-held'); this.saveData(this.settings); });
    volumeLine.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      setVolume(Math.max(0, Math.min(1, volumeNow() + (e.key === 'ArrowRight' ? 0.05 : -0.05))), true);
      e.preventDefault();
    });
    const clock = (seconds) => { const t = Math.max(0, Math.floor(seconds || 0)); const h = Math.floor(t / 3600); const m = Math.floor((t % 3600) / 60); return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(t % 60).padStart(2, '0')}`; };
    let held = false, settleUntil = 0;
    const paint = () => {
      if (!card.isConnected) return;
      const now = this.nowPlaying;
      const controls = this.musicControls || {};
      disc.classList.toggle('is-playing', !!(now && now.playing));
      disc.classList.toggle('is-empty', !now);
      if (now && now.cover) { if (art.getAttribute('src') !== now.cover) art.setAttribute('src', now.cover); } else art.removeAttribute('src');
      label.setText(tx(now ? (now.playing ? 'Now playing' : 'Paused') : 'Music'));
      const name = now ? now.title : tx('Nothing is playing');
      if (title.textContent !== name) title.setText(name);
      const who = now ? now.by || '' : tx('Open Music to pick a song');
      if (by.textContent !== who) by.setText(who);
      const known = !!(now && now.duration > 0 && Number.isFinite(now.duration));
      // while the line is being dragged (and for a moment after, until the player has jumped) the hand leads
      if (!held && Date.now() > settleUntil) {
        fillTo(fill, known ? now.time / now.duration : 0);
        at.setText(clock(now ? now.time : 0));
      }
      total.setText(known ? clock(now.duration) : '–:––');
      const want = now && now.playing ? 'pause' : 'play';
      if (toggle.dataset.glyph !== want) glyph(toggle, want);
      if (!volumeHeld) showVolume(volumeNow());
      previous.disabled = !controls.previous;
      next.disabled = !controls.next;
      toggle.disabled = false;
    };
    const play = () => {
      const controls = this.musicControls || {};
      if (this.nowPlaying && controls.toggle) controls.toggle();
      else this.openView(MUSIC_VIEW_TYPE);
    };
    disc.addEventListener('click', play);
    toggle.addEventListener('click', play);
    previous.addEventListener('click', () => { const c = this.musicControls || {}; if (c.previous) c.previous(); });
    next.addEventListener('click', () => { const c = this.musicControls || {}; if (c.next) c.next(); });
    // The time line: press anywhere or drag along it; the song jumps when the pointer is let go.
    const canSeek = () => { const c = this.musicControls || {}; const now = this.nowPlaying; return !!(c.seek && now && now.duration > 0 && Number.isFinite(now.duration)); };
    const shareAt = (e) => { const box = line.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)); };
    const show = (share) => { fillTo(fill, share); at.setText(clock(share * this.nowPlaying.duration)); };
    const jump = (share) => { settleUntil = Date.now() + 1500; show(share); this.musicControls.seek(share); };
    line.addEventListener('pointerdown', (e) => {
      if (!canSeek()) return;
      held = true;
      line.addClass('is-held');
      try { line.setPointerCapture(e.pointerId); } catch { /* the drag still works while over the line */ }
      show(shareAt(e));
      e.preventDefault();
    });
    line.addEventListener('pointermove', (e) => { if (held && canSeek()) show(shareAt(e)); });
    const release = (e, cancelled) => {
      if (!held) return;
      held = false;
      line.removeClass('is-held');
      if (!cancelled && canSeek()) jump(shareAt(e));
      else paint();
    };
    line.addEventListener('pointerup', (e) => release(e, false));
    line.addEventListener('pointercancel', (e) => release(e, true));
    line.addEventListener('keydown', (e) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || !canSeek()) return;
      const now = this.nowPlaying;
      jump(Math.max(0, Math.min(1, (now.time + (e.key === 'ArrowRight' ? 5 : -5)) / now.duration)));
      e.preventDefault();
    });
    this.nowListeners = this.nowListeners || new Set();
    this.nowListeners.add(paint);
    view.register(() => this.nowListeners.delete(paint));
    paint();
    return card;
  }

  /** Re-draws a screen when journal data changed: a trade, a gym session, or a file in the journal folder.
   *  Edits to the other notes of the vault are ignored, so writing elsewhere does not redraw the journal. */
  watchData(view, render) {
    let timer = null;
    view.register(() => { if (timer !== null) window.clearTimeout(timer); });
    const refresh = (file, _data, cache) => {
      if (!this.concerns(file, cache) && !(typeof _data === 'string' && this.concerns({ path: _data }))) return; // (a rename: the old path counts too)
      window.clearTimeout(timer);
      // a data change redraws in place: nothing flies in again, the scroll place stays
      timer = window.setTimeout(() => { timer = null; if (view.containerEl && view.containerEl.isConnected) softRender(view, render); }, 300);
    };
    view.registerEvent(this.app.metadataCache.on('changed', refresh));
    view.registerEvent(this.app.vault.on('delete', refresh));
    view.registerEvent(this.app.vault.on('rename', refresh));
  }

  /** Whether a changed file is part of the journal. */
  concerns(file, cache) {
    if (!file || !file.path) return true; // the host did not say which file changed
    if (file.path.startsWith(`${this.settings.folder}/`) || this.journalPaths.has(file.path)) return true;
    if (this.source !== 'own' && file.path.startsWith(`${this.source}/`)) return true;
    const fm = cache && cache.frontmatter;
    return !!(fm && tradeFromFrontmatter(fm));
  }

  /** Load one font file on demand (cached per family+file+style so each face decodes at most once). */
  async _loadOneFont(family, file, opts) {
    const key = `${family}|${file}|${(opts && opts.weight) || ''}|${(opts && opts.style) || ''}`;
    const cache = this._loadedFontKeys || (this._loadedFontKeys = new Map());
    if (cache.has(key)) return cache.get(key);
    const dir = this.manifest && this.manifest.dir;
    const adapter = this.app && this.app.vault && this.app.vault.adapter;
    const job = (async () => {
      try {
        let bytes = null;
        if (dir && adapter && adapter.readBinary && await adapter.exists(`${dir}/fonts/${file}`)) bytes = await adapter.readBinary(`${dir}/fonts/${file}`);
        else if (BUNDLED_FONTS_B64[file]) bytes = decodeB64Bytes(BUNDLED_FONTS_B64[file]);
        if (!bytes) return;
        const face = new FontFace(family, bytes, opts);
        const loaded = await face.load();
        if (this.unloading) return;
        document.fonts.add(loaded);
        (this.fontFaces || (this.fontFaces = new Set())).add(loaded);
      } catch { /* the next font in the family's list is used */ }
    })();
    cache.set(key, job);
    return job;
  }

  /** Lazy-load only the font(s) required by a specific theme's `face` id (never preload unused theme fonts). */
  async loadFaceFonts(faceId) {
    if (!faceId) return;
    const MAP = {
      cormorant: [['TJ Cormorant', 'CormorantGaramond-Variable.woff2', '300 700', 'normal']],
      applepro: [['TJ JetBrains Mono', 'JetBrainsMono-Variable.woff2', '300 700', 'normal']],
      cursor: [['TJ Instrument Serif', 'InstrumentSerif-Regular.woff2', '400', 'normal'], ['TJ Instrument Serif', 'InstrumentSerif-Italic.woff2', '400', 'italic'], ['TJ Onest', 'Onest-Variable.woff2', '100 900', 'normal'], ['TJ JetBrains Mono', 'JetBrainsMono-Variable.woff2', '300 700', 'normal']],
      monopo: [['TJ Onest', 'Onest-Variable.woff2', '100 900', 'normal'], ['TJ Instrument Serif', 'InstrumentSerif-Italic.woff2', '400', 'italic'], ['TJ JetBrains Mono', 'JetBrainsMono-Variable.woff2', '300 700', 'normal']],
    };
    const specs = MAP[faceId];
    if (!specs) return;
    await Promise.all(specs.map(([family, file, weight, style]) => this._loadOneFont(family, file, { weight, style })));
  }

  /** The plugin's three core typefaces (Inter, Inter Tight, Geist Mono) + the active theme's face only.
   *  All other theme typefaces stay unloaded until the user switches to that theme. */
  async loadFonts() {
    if (this.fontsDone) return this.fontsDone;
    this.fontsDone = (async () => {
      const all = [
        ['TJ Inter', 'InterVariable.woff'],
        ['TJ Inter Tight', 'InterTight.woff2'],
        ['TJ Geist Mono', 'GeistMono-Variable.woff2'],
      ].map(([family, file]) => this._loadOneFont(family, file, { weight: '100 900', style: 'normal' }));
      const activeFace = this.settings && THEMES[this.settings.theme] && THEMES[this.settings.theme].face;
      if (activeFace) all.push(this.loadFaceFonts(activeFace));
      await Promise.all(all);
    })();
    return this.fontsDone;
  }

  async loadBundledArt() {
    const dir = this.manifest && this.manifest.dir;
    const adapter = this.app.vault.adapter;
    let spec = null;
    if (dir && adapter && adapter.read) {
      try { spec = JSON.parse(await adapter.read(`${dir}/art/art.json`)); } catch { spec = null; }
    }
    const embedded = BUNDLED_ART_DATA;
    const activeSpec = spec || (embedded && embedded.spec);
    if (!activeSpec) return;
    const imageFromBytes = (bytes, type) => {
      if (!bytes) return Promise.resolve(null);
      const url = URL.createObjectURL(new Blob([bytes], { type }));
      return new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = url;
      });
    };
    const load = async (path, type, b64) => {
      if (dir && adapter && adapter.readBinary && path) {
        try { return await imageFromBytes(await adapter.readBinary(path), type); } catch { /* fall through to embedded */ }
      }
      return b64 ? imageFromBytes(decodeB64Bytes(b64), type) : null;
    };
    const firms = {};
    const platforms = {};
    const jobs = [
      // each firm's logo, by its name on the list (two names can share one picture)
      ...Object.entries(activeSpec.firms || {}).map(async ([name, key]) => {
        const image = await load(dir ? `${dir}/art/firm/${key}.png` : '', 'image/png', embedded && embedded.firms && embedded.firms[key]);
        if (image) firms[name] = filledLogo(image);
      }),
      // each import platform's mark, by its choice id
      ...Object.entries(activeSpec.platforms || {}).map(async ([id, key]) => {
        const image = await load(dir ? `${dir}/art/platform/${key}.png` : '', 'image/png', embedded && embedded.platforms && embedded.platforms[key]);
        if (image) platforms[id] = filledLogo(image);
      }),
    ];
    await Promise.all(jobs);
    FIRM_LOGOS = firms;
    PLATFORM_LOGOS = platforms;
  }

  /** Your profile picture: <journal folder>/Profile/avatar.<png|jpg|webp|gif>, if there is one. */
  avatarFile() {
    for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'gif']) {
      const file = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.folder}/Profile/avatar.${ext}`));
      if (file instanceof TFile) return file;
    }
    return null;
  }

  /** A background picture you uploaded for one kind of card: <journal folder>/Profile/<name>.<png|jpg|webp>.
   *  `name` is 'vision-card' (behind the share cards) or 'wallpaper' (behind the screens). */
  pictureFile(name) {
    for (const ext of ['png', 'jpg', 'jpeg', 'webp', ...(MOVING_PICTURES.includes(name) ? CARD_VIDEO_EXTS : [])]) {
      const file = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.folder}/Profile/${name}.${ext}`));
      if (file instanceof TFile) return file;
    }
    return null;
  }

  /** A video file from the vault as a <video> stopped on its first frame (silent, looping); null if unreadable. */
  async loadVideo(file) {
    try {
      const url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type: file.extension === 'webm' ? 'video/webm' : 'video/mp4' }));
      return await new Promise((resolve) => {
        const video = document.createElement('video');
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.onloadeddata = () => resolve(video);
        video.onerror = () => resolve(null);
        video.src = url;
      });
    } catch {
      return null;
    }
  }

  /** That picture, loaded and ready to draw; null when there is none or it cannot be read. A video (profile and
   *  gym cards) comes back as a <video> on its first frame. */
  async loadPicture(name) {
    const file = this.pictureFile(name);
    if (!file) return null;
    if (CARD_VIDEO_EXTS.includes(file.extension)) return this.loadVideo(file);
    try {
      const type = `image/${file.extension === 'jpg' ? 'jpeg' : file.extension}`;
      const url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type }));
      return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      });
    } catch {
      return null;
    }
  }

  /** Replaces that picture with a picked image file (pass null to remove it). Returns whether it was done. */
  async savePicture(name, picked) {
    // a new background replaces a YouTube one and clears any prior crop (setPictureFromYouTube names it again afterwards)
    let dirty = false;
    if (this.settings.pictureYouTube && this.settings.pictureYouTube[name]) {
      this.settings.pictureYouTube = { ...this.settings.pictureYouTube, [name]: '' };
      dirty = true;
    }
    if (name === 'vision-card' && this.settings.visionCard && this.settings.visionCard.crop) {
      this.settings.visionCard = { ...this.settings.visionCard, crop: null };
      dirty = true;
    }
    if (dirty) await this.saveData(this.settings);
    const clear = async () => { for (let old = this.pictureFile(name); old; old = this.pictureFile(name)) await toTrash(this.app, old); };
    if (picked) {
      const ext = (picked.name.split('.').pop() || '').toLowerCase();
      const video = MOVING_PICTURES.includes(name) && CARD_VIDEO_EXTS.includes(ext);
      if (!video && !/^(png|jpe?g|webp)$/.test(ext)) { notify(MOVING_PICTURES.includes(name) ? 'Pick a PNG, JPG or WebP picture, or an MP4, WebM or MOV video.' : 'Pick a PNG, JPG or WebP picture.'); return false; }
      if (!video && picked.size > 8 * 1024 * 1024) { notify('That picture is over 8 MB — pick a smaller one.'); return false; }
      if (video && picked.size > 80 * 1024 * 1024) { notify('That video is over 80 MB — pick a shorter one.'); return false; }
      const data = await picked.arrayBuffer();
      await clear();
      const folder = normalizePath(`${this.settings.folder}/Profile`);
      await this.ensureFolder(folder);
      await this.app.vault.createBinary(normalizePath(`${folder}/${name}.${ext}`), data);
    } else {
      await clear();
    }
    return true;
  }

  /** Upload / change / remove buttons for one of those pictures, added to `parent`. `after` runs once it changed. */
  pictureButtons(parent, name, after, opts = {}) {
    const has = !!this.pictureFile(name);
    const accept = `image/png,image/jpeg,image/webp${MOVING_PICTURES.includes(name) ? ',video/mp4,video/webm,video/quicktime,.mov,.m4v' : ''}`;
    const input = parent.createEl('input', { attr: { type: 'file', accept, hidden: 'true' } });
    input.addEventListener('change', async () => {
      if (input.files && input.files[0] && await this.savePicture(name, input.files[0])) after(true);
    });
    const compact = !!opts.compact;
    parent.createEl('button', { text: tx(has ? (compact ? 'Change' : 'Change background') : (compact ? 'Upload' : 'Upload background')) }).addEventListener('click', () => input.click());
    parent.createEl('button', { text: tx(compact ? 'Video link' : 'Use a video link') }).addEventListener('click', () => {
      new TextPromptModal(this.app, 'Paste a video link (YouTube, TikTok, Instagram…)', '', async (link) => { if (await this.setPictureFromYouTube(name, link)) after(true); }).open();
    });
    if (opts.extra) opts.extra(parent, has);
    if (has) {
      const rm = parent.createEl('button', compact ? { cls: 'tvj-lq-icon-btn tvj-vc-rm-btn', attr: { 'aria-label': tx('Remove background'), title: tx('Remove background') } } : { text: tx('Remove background') });
      if (compact) setIcon(rm, 'trash-2');
      rm.addEventListener('click', async () => { await this.savePicture(name, null); after(false); });
    }
    return has;
  }



  /** A YouTube video's cover picture as bytes (the largest there is), or null when it cannot be had. */
  async youtubeCover(id) {
    for (const size of ['maxresdefault', 'hqdefault']) {
      const url = `https://i.ytimg.com/vi/${id}/${size}.jpg`;
      try {
        const response = await requestUrl({ url, throw: false });
        const data = response.status === 200 ? response.arrayBuffer : null;
        if (data && data.byteLength > 2000) return data;
      } catch {
        // try the next size
      }
    }
    return null;
  }

  /** Which video a TikTok link is and its cover picture, as { id, cover }; null (with a notice) when it cannot be had. */
  async tiktokVideo(link) {
    const get = async (url, kind) => {
      try {
        const response = await requestUrl({ url, throw: false });
        if (response.status !== 200) return null;
        return kind === 'binary' ? response.arrayBuffer : kind === 'text' ? response.text : response.json;
      } catch {
        return null; // not reachable, or not the kind of answer asked for
      }
    };
    // A shared link carries more than the video: tokens saying who shared it, or only a short code. The video's
    // own plain address is worked out first, and that is what TikTok is asked about.
    let found = tiktokAddress(link);
    if (!found) {
      // a short share link (vt. / vm. / tiktok.com/t/): the page it leads to names the video
      const page = await get(String(link).trim(), 'text');
      found = page ? tiktokAddress((String(page).match(/https?:\\?\/\\?\/www\.tiktok\.com\\?\/@[\w.-]*\\?\/(?:video|photo)\\?\/\d+/) || [''])[0].replace(/\\/g, '')) : null;
    }
    let info = null;
    for (const address of [found && found.address, String(link).trim()]) {
      if (!address || info) continue;
      info = await get(`https://www.tiktok.com/oembed?url=${encodeURIComponent(address)}`);
      if (info && !info.embed_product_id && !info.thumbnail_url) info = null;
    }
    const id = (found && found.id) || (info && (String(info.embed_product_id || '').match(/^\d+$/) || String(info.html || '').match(/data-video-id="(\d+)"/) || []).pop());
    if (!id) { notify('That TikTok video could not be read. Check that the link opens a public video.'); return null; }
    let data = info && info.thumbnail_url ? await get(info.thumbnail_url, 'binary') : null;
    if (!data || data.byteLength < 2000) {
      // the video is known but its cover is not to be had: a plain dark picture stands in, and the video still plays
      data = await new Promise((resolve) => {
        const blank = document.createElement('canvas');
        blank.width = 1280;
        blank.height = 720;
        const ctx = blank.getContext('2d');
        ctx.fillStyle = '#0b0b0c';
        ctx.fillRect(0, 0, 1280, 720);
        blank.toBlob((blob) => (blob ? blob.arrayBuffer().then(resolve) : resolve(null)), 'image/jpeg', 0.9);
      });
      if (!data) { notify('The cover of that video could not be downloaded.'); return null; }
      notify('The cover of that video could not be downloaded: the video plays, and stills use a plain background.');
    }
    return { id, cover: data };
  }

  /** The same for one of the other backgrounds (see pictureFile), e.g. 'vision-card'. */
  async setPictureFromYouTube(name, link) {
    // on a computer with yt-dlp the video itself is downloaded and becomes the card's video file (see cardVideoFromLink)
    if (MOVING_PICTURES.includes(name) && canRunTools(this.app) && isVideoUrl(String(link || '').trim())) {
      const taken = await this.cardVideoFromLink(String(link).trim(), (picked) => this.savePicture(name, picked));
      if (taken !== null) return taken;
    }
    if (isTikTok(link)) {
      // kept in the same place as a YouTube video, marked 'tiktok:'
      const found = await this.tiktokVideo(link);
      if (!found) return false;
      if (!await this.savePicture(name, { name: 'cover.jpg', size: found.cover.byteLength, arrayBuffer: async () => found.cover })) return false;
      this.settings.pictureYouTube = { ...(this.settings.pictureYouTube || {}), [name]: `tiktok:${found.id}` };
      await this.saveData(this.settings);
      return true;
    }
    const id = (youtubeTarget(link) || {}).video;
    if (!id) { notOnYouTube(this.app, link); return false; }
    const data = await this.youtubeCover(id);
    if (!data) { notify('The cover of that video could not be downloaded.'); return false; }
    if (!await this.savePicture(name, { name: 'cover.jpg', size: data.byteLength, arrayBuffer: async () => data })) return false;
    this.settings.pictureYouTube = { ...(this.settings.pictureYouTube || {}), [name]: id };
    await this.saveData(this.settings);
    return true;
  }

  /** Draws a year grid (see activityGrid) into a card: month labels, weekday labels, one square per day, a legend.
   *  `describe(day)` words what was logged on a day for its tooltip ('' = nothing). */
  renderHeat(card, grid, describe) {
    const scroll = card.createDiv({ cls: 'tvj-heat-scroll' });
    const heat = scroll.createDiv({ cls: 'tvj-heat' });
    heat.style.setProperty('--tvj-heat-weeks', String(grid.weeks.length));
    const monthRow = heat.createDiv({ cls: 'tvj-heat-months' });
    for (const m of grid.months) {
      const label = monthRow.createSpan({ text: LANG === 'vi' ? `Th${m.month + 1}` : MONTHS_SHORT[m.month] });
      // the name has the next weeks' room (months are four or more weeks apart), never past the grid's last week
      label.style.gridColumn = `${m.week + 1} / span ${Math.max(1, Math.min(3, grid.weeks.length - m.week))}`;
    }
    const dayCol = heat.createDiv({ cls: 'tvj-heat-days' });
    for (const [i, name] of ['Mon', '', 'Wed', '', 'Fri', '', ''].entries()) dayCol.createSpan({ text: name }).style.gridRowStart = String(i + 1);
    const cells = heat.createDiv({ cls: 'tvj-heat-cells' });
    for (const week of grid.weeks) {
      for (const day of week) {
        const cell = cells.createDiv({ cls: `tvj-heat-cell${day.future ? ' is-future' : ` is-l${day.level}`}` });
        if (day.future) continue;
        // tooltips are attributes, which the page translator does not touch: they are worded in the chosen language
        const tip = `${day.date}: ${describe(day) || (LANG === 'vi' ? 'chưa ghi gì' : 'nothing logged')}`;
        cell.setAttribute('title', tip);
        cell.setAttribute('aria-label', tip);
      }
    }
    const legend = card.createDiv({ cls: 'tvj-heat-legend' });
    legend.createSpan({ cls: 'tvj-muted', text: 'Less' });
    for (let l = 0; l <= 4; l++) legend.createDiv({ cls: `tvj-heat-cell is-l${l}` });
    legend.createSpan({ cls: 'tvj-muted', text: txIn('activity', 'More') });
    // the newest weeks are on the right: start there when the pane is too narrow to show the whole year
    window.requestAnimationFrame(() => { scroll.scrollLeft = scroll.scrollWidth; });
  }

  /** Your profile picture, loaded and ready to draw on a card; null when there is none. */
  async avatarImage() {
    const file = this.avatarFile();
    if (!file) return null;
    try {
      const type = `image/${file.extension === 'jpg' ? 'jpeg' : file.extension}`;
      const url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type }));
      return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      });
    } catch {
      return null;
    }
  }

  /** Replaces the profile picture with a picked image file (pass null to remove it). */
  async setAvatar(picked) {
    if (picked) {
      const ext = (picked.name.split('.').pop() || '').toLowerCase();
      if (!/^(png|jpe?g|webp|gif)$/.test(ext)) { notify('Pick a PNG, JPG, WebP or GIF picture.'); return; }
      if (picked.size > 5 * 1024 * 1024) { notify('That picture is over 5 MB — pick a smaller one.'); return; }
      const data = await picked.arrayBuffer();
      for (let old = this.avatarFile(); old; old = this.avatarFile()) await toTrash(this.app, old);
      const folder = normalizePath(`${this.settings.folder}/Profile`);
      await this.ensureFolder(folder);
      await this.app.vault.createBinary(normalizePath(`${folder}/avatar.${ext}`), data);
    } else {
      for (let old = this.avatarFile(); old; old = this.avatarFile()) await toTrash(this.app, old);
    }
    this.refreshViews();
  }

  /** Removes an account everywhere it is kept. Its trades are either sent to the trash or left as trades without
   *  an account (so the account does not come back from them). */
  async deleteAccount(name, withTrades) {
    const items = this.getTrades().filter((x) => accountName(x.trade) === name);
    for (const item of items) {
      if (withTrades) await toTrash(this.app, item.file);
      else await this.app.fileManager.processFrontMatter(item.file, (fm) => { fm.account = ''; delete fm.accountNote; });
    }
    const s = this.settings;
    s.accounts = (s.accounts || []).filter((a) => a !== name);
    delete s.accountInfo[name];
    s.payouts = (s.payouts || []).filter((p) => p.account !== name);
    s.groups = parseGroups(s.groups).map((g) => ({ name: g.name, accounts: g.accounts.filter((a) => a !== name) }))
      .filter((g) => g.accounts.length).map((g) => `${g.name}: ${g.accounts.join(', ')}`).join('\n');
    if (s.lastAccount === name) s.lastAccount = '';
    await this.saveData(s);
    notify(withTrades && items.length ? `Account deleted with ${items.length} trades: ${name}` : `Account deleted: ${name}`);
    this.refreshViews();
  }

  async addAccount(name, group) {
    const accounts = this.settings.accounts || [];
    const known = accounts.includes(name);
    const groups = group ? withAccountInGroup(this.settings.groups, group, name) : this.settings.groups;
    if (known && groups === this.settings.groups) return; // nothing changed: the data watch redraws what the new trade changes
    if (!known) this.settings.accounts = [...accounts, name];
    this.settings.groups = groups;
    await this.saveData(this.settings);
    this.refreshViews();
  }

  /** Puts an account in `group` ('' for none), out of the group it was in. */
  async moveAccountToGroup(name, group) {
    this.settings.groups = withAccountMoved(this.settings.groups, name, String(group || '').trim());
    await this.saveData(this.settings);
    this.refreshViews();
  }

  /** A dropdown of the account groups — No group, each group, `extra` (a group that does not exist yet, offered
   *  as "<name> (new)") and New group… (asks for a name) — set to `value`; `onChange(group)` gets the choice. */
  groupSelect(parent, value, onChange, extra = '') {
    const names = parseGroups(this.settings.groups).map((g) => g.name);
    const select = parent.createEl('select', { cls: 'dropdown' });
    select.createEl('option', { text: tx('No group'), value: '' });
    for (const n of names) select.createEl('option', { text: n, value: n });
    if (extra && !names.includes(extra)) select.createEl('option', { text: `${extra} (${tx('new')})`, value: extra });
    if (value && !names.includes(value) && value !== extra) select.createEl('option', { text: value, value });
    select.createEl('option', { text: tx('New group…'), value: '__new' });
    select.value = value || '';
    select.addEventListener('change', () => {
      if (select.value !== '__new') { onChange(select.value); return; }
      select.value = value || '';
      new TextPromptModal(this.app, 'Name of the new group', '', (name) => {
        const n = String(name || '').trim();
        if (!n || /[,:\n]/.test(n)) { notify('Type a group name without commas or colons.'); return; }
        onChange(n);
      }).open();
    });
    return select;
  }

  /** Renames an account everywhere it is used: the account of each of its trade notes, the account list, its rules
   *  and status, the steps linked to it, groups, payouts, costs and the last account used. Returns whether it was renamed. */
  async renameAccount(from, to) {
    to = String(to || '').trim();
    if (!to || to === from || this.source !== 'own') return false;
    const s = this.settings;
    const trades = this.getTrades();
    if (to === NO_ACCOUNT || (s.accounts || []).includes(to) || s.accountInfo[to] || trades.some((x) => x.trade.account === to)) {
      notify('An account with that name already exists.');
      return false;
    }
    const files = trades.filter((x) => x.trade.account === from && x.file instanceof TFile).map((x) => x.file);
    for (const file of files) await this.app.fileManager.processFrontMatter(file, (fm) => { fm.account = to; this.setTradeLinks(fm, { date: fm.date, account: to }); });
    await this.renameAccountNote(from, to);
    s.accounts = (s.accounts || []).map((a) => (a === from ? to : a));
    if (s.accountInfo[from]) {
      s.accountInfo[to] = s.accountInfo[from];
      delete s.accountInfo[from];
    }
    for (const info of Object.values(s.accountInfo)) {
      if (info.from === from) info.from = to; // the step before it in a challenge
      if (info.advancedTo === from) info.advancedTo = to;
    }
    s.groups = renameInGroups(s.groups, from, to);
    for (const payout of s.payouts || []) if (payout.account === from) payout.account = to;
    for (const cost of s.costs || []) if (cost.account === from) cost.account = to;
    await this.moveDayNotes(from, to);
    if (s.lastAccount === from) s.lastAccount = to;
    await this.saveData(s);
    // every open screen showing the old name follows it (else it would show no trades under "All accounts")
    for (const type of [VIEW_TYPE, JOURNAL_VIEW_TYPE, LOBBY_VIEW_TYPE, LOGIC_VIEW_TYPE, ACCOUNTS_VIEW_TYPE, LESSONS_VIEW_TYPE, SIDEBAR_VIEW_TYPE, GLANCE_VIEW_TYPE, TV_VIEW_TYPE]) {
      for (const leaf of this.app.workspace.getLeavesOfType(type)) if (leaf.view && leaf.view.accountScope === `account:${from}`) leaf.view.accountScope = `account:${to}`;
    }
    this.refreshViews();
    notify(`Renamed ${from} to ${to} (${files.length} trades).`);
    return true;
  }

  /** Moves the account's own note along with a rename. */
  async renameAccountNote(from, to) {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.folder}/Accounts/${daySlug(from)}.md`));
    if (!(file instanceof TFile)) return;
    const target = normalizePath(`${this.settings.folder}/Accounts/${daySlug(to)}.md`);
    if (!this.app.vault.getAbstractFileByPath(target)) await this.app.fileManager.renameFile(file, target);
    const moved = this.app.vault.getAbstractFileByPath(target);
    if (moved instanceof TFile) await this.app.fileManager.processFrontMatter(moved, (fm) => { fm.account = to; });
  }

  /** Whether `name` is one of your own accounts that can be renamed. */
  canRenameAccount(name) {
    return !!name && name !== NO_ACCOUNT && this.source === 'own';
  }

  /** Asks for a new name for the account, renames it, then calls `onRenamed` with the new name. */
  askRenameAccount(name, onRenamed) {
    new TextPromptModal(this.app, 'Rename account', name, async (next) => {
      if (await this.renameAccount(name, next)) onRenamed(next.trim());
    }).open();
  }

  /** "Rename" beside the account picker while one of your own accounts is shown. */
  renameAccountButton(parent, scope, onRenamed) {
    const name = String(scope || '').startsWith('account:') ? scope.slice('account:'.length) : '';
    if (!this.canRenameAccount(name)) return;
    parent.createEl('button', { text: 'Rename', attr: { 'aria-label': 'Rename this account' } }).addEventListener('click', () => this.askRenameAccount(name, onRenamed));
  }

  /** While Hide P&L is on, every piece of text on the journal's screens and dialogs that shows an amount of money
   *  ($, €, £) is marked to be blurred, also what is drawn later (a redraw, a new dialog). */
  watchMoney(on) {
    if (!on) {
      if (this.moneyWatch) { this.moneyWatch.disconnect(); this.moneyWatch = null; }
      return;
    }
    if (this.moneyWatch) return;
    const AMOUNT = /[$€£]\s?\d|\d\s?[$€£]/;
    const SCOPE = '.workspace-leaf-content[data-type^="truevision-journal"], .tvj-modal, .tvj-scope-sheet';
    const mark = (root) => {
      // amounts no class names are found by their text and tagged, so the blur covers them too; the text itself is left alone
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (el && AMOUNT.test(n.nodeValue) && el.closest(SCOPE)) {
          el.classList.add('tvj-money');
        }
      }
    };
    let queued = new Set(), frame = 0;
    const flush = () => { frame = 0; for (const root of queued) if (root.isConnected) mark(root); queued = new Set(); };
    this.moneyWatch = new MutationObserver((changes) => {
      for (const c of changes) queued.add(c.target.nodeType === 3 ? c.target.parentElement : c.target);
      if (!frame) frame = window.requestAnimationFrame(flush);
    });
    this.moneyWatch.observe(document.body, { childList: true, subtree: true, characterData: true });
    this.register(() => this.moneyWatch && this.moneyWatch.disconnect());
    mark(document.body);
  }

  /** Hide P&L on or off: the blur is a class on <body>, so every screen follows at once; the tab bars' eyes too. */
  async toggleHideMoney() {
    this.settings.hideMoney = !this.settings.hideMoney;
    this.applyStyle();
    document.querySelectorAll('.tvj-flex-artwork').forEach((canvas) => {
      canvas.style.removeProperty('filter');
      if (typeof canvas.__tvjRedraw === 'function') canvas.__tvjRedraw();
    });
    for (const eye of document.querySelectorAll('.tvj-nav-eye')) {
      eye.toggleClass('is-on', this.settings.hideMoney);
      setIcon(eye, this.settings.hideMoney ? 'eye-off' : 'eye');
      const label = tx(this.settings.hideMoney ? 'Show P&L' : 'Hide P&L');
      eye.setAttribute('aria-label', label);
      eye.setAttribute('title', label);
      eye.setAttribute('aria-pressed', String(this.settings.hideMoney));
    }
    await this.saveData(this.settings);
    // Canvas previews are bitmaps and do not repaint when a CSS effect is removed. Re-render plugin views so
    // Show P&L restores static previews too (even when their number animation is switched off).
    this.refreshViews();
  }

  liquidHead(parent, nav) {
    const mark = createSpan({ cls: 'tvj-liquid-brand', attr: { 'aria-label': 'Vision' } });
    const word = mark.createSpan({ cls: 'tvj-liquid-mark' });
    word.createSpan({ cls: 'tvj-liquid-mark-accent', text: 'VISION' });
    if (isPriority(this.settings)) mark.createSpan({ cls: 'tvj-prio-badge', text: 'PRIORITY' });
    const tabs = [...nav.querySelectorAll(':scope > .tvj-nav-item[data-key]')].filter((t) => !t.classList.contains('tvj-nav-logo'));
    const leftN = Math.ceil(tabs.length / 2);
    const rightN = tabs.length - leftN;
    nav.setAttribute('data-left-n', String(leftN));
    nav.setAttribute('data-right-n', String(rightN));
    nav.insertBefore(mark, tabs[Math.ceil(tabs.length / 2)] || null); // in the middle of the line
    const oldTitle = parent.querySelector(':scope > .tvj-liquid-title');
    if (oldTitle) oldTitle.remove();
  }

  /** Vision Priority: persistent single-line session & Trade Gate strip on every non-Session screen. */
  renderPriorityStrip(parent, current) {
    if (!parent || !parent.parentElement || typeof parent.insertAdjacentElement !== 'function') return;
    const prev = parent.nextElementSibling;
    if (prev && prev.classList && prev.classList.contains('tvj-prio-strip')) prev.remove();
    if (!isPriority(this.settings) || current === VIEW_TYPE) return;
    if (typeof sessionNow !== 'function' || typeof glanceOf !== 'function') return;
    const s = this.settings, { day, win, trades } = sessionNow(this);
    const g = glanceOf({ trades, accountInfo: s.accountInfo, payouts: s.payouts, lastAccount: s.lastAccount, maxTrades: s.maxTradesPerDay, today: day });
    const t = g.today;
    const strip = createDiv({ cls: `tvj-prio-strip is-${win.phase}` });
    const left = strip.createDiv({ cls: 'tvj-prio-strip-meta' });
    const phaseWrap = left.createSpan({ cls: 'tvj-prio-strip-phase' });
    phaseWrap.createSpan({ cls: 'tvj-prio-dot', attr: { 'aria-hidden': 'true' } });
    phaseWrap.createSpan({ cls: 'tvj-prio-mono', text: tx(win.phase === 'prepare' ? 'Prepare' : win.phase === 'live' ? 'Live' : 'Ended') });
    if (win.next) phaseWrap.createSpan({ cls: 'tvj-prio-strip-val', text: countdown(win.next) });
    left.createSpan({ cls: 'tvj-prio-sep', attr: { 'aria-hidden': 'true' } });
    const tradeTxt = t.max ? `${t.count} ${tx('of')} ${t.max}` : `${t.count}`;
    const tradeSpan = left.createSpan({ cls: 'tvj-prio-strip-item' });
    tradeSpan.createSpan({ cls: 'tvj-prio-mono', text: tx('Trades') });
    tradeSpan.createSpan({ cls: 'tvj-prio-strip-val', text: tradeTxt });
    const ch = g.account && g.account.ch;
    if (ch && ch.dailyLoss && Number.isFinite(ch.todayRoom)) {
      left.createSpan({ cls: 'tvj-prio-sep', attr: { 'aria-hidden': 'true' } });
      const roomSpan = left.createSpan({ cls: 'tvj-prio-strip-item' });
      roomSpan.createSpan({ cls: 'tvj-prio-mono', text: tx('Daily room') });
      roomSpan.createSpan({ cls: 'tvj-prio-strip-val tvj-lq-money', text: money(Math.max(0, Math.round(ch.todayRoom))) });
    } else if (t.count > 0) {
      left.createSpan({ cls: 'tvj-prio-sep', attr: { 'aria-hidden': 'true' } });
      const pnlSpan = left.createSpan({ cls: 'tvj-prio-strip-item' });
      pnlSpan.createSpan({ cls: 'tvj-prio-mono', text: tx('Today') });
      pnlSpan.createSpan({ cls: 'tvj-prio-strip-val tvj-lq-money', text: money(Math.round(t.pnl)) });
    }
    if (g.account && g.account.name) {
      left.createSpan({ cls: 'tvj-prio-sep is-opt', attr: { 'aria-hidden': 'true' } });
      left.createSpan({ cls: 'tvj-prio-strip-acc', text: g.account.name });
    }
    const acts = strip.createDiv({ cls: 'tvj-prio-strip-actions' });
    if (!(s.tradeGate && s.tradeGate.enabled === false)) {
      acts.createEl('button', { cls: 'tvj-prio-strip-gate', text: tx('Trade Gate'), attr: { type: 'button' } }).addEventListener('click', async () => {
        await this.openDashboardTab('overview');
        const dv = (this.app.workspace.getLeavesOfType(VIEW_TYPE)[0] || {}).view;
        if (dv) { dv.prioPanel = 'gate'; dv.gateOpen = true; dv.render(); }
      });
    }
    acts.createEl('button', { cls: 'tvj-prio-strip-add mod-cta', text: `+ ${tx('Trade')}`, attr: { type: 'button' } }).addEventListener('click', () => new NewTradeModal(this.app, this).open());
    parent.insertAdjacentElement('afterend', strip);
  }

  renderNav(parent, current) {
    // a screen drawn in another window takes the theme with it, there and then
    const doc = parent.ownerDocument;
    if (doc && typeof document !== 'undefined' && doc !== document && doc.body) { mirrorBodyTo(doc.body); mirrorFontsTo(doc); }
    const screens = isPriority(this.settings) ? priorityScreens(navScreens(), current) : visionScreens(this.settings);
    if (current === 'calendar' && !screens.some(([type]) => type === 'calendar')) current = VIEW_TYPE; // no Calendar in this bar: Dashboard is marked
    const packages = this.reviewPackages();
    // each pane keeps one bar (logo, screens, profile); a screen change moves it into the new header and marks the new tab.
    // It is built again only when something it shows has changed.
    const leaf = parent.closest ? parent.closest('.workspace-leaf') : null;
    const avatar = leaf && this.source === 'own' ? this.avatarFile() : null;
    const shows = leaf && !packages.length && this.source === 'own' ? JSON.stringify([screens.map(([type, label]) => [type, tx(label)]), isPriority(this.settings), !!this.settings.hideMoney, this.settings.profileName, avatar && this.app.vault.getResourcePath(avatar)]) : '';
    if (leaf && !this.keptBars) this.keptBars = new WeakMap();
    const kept = shows && this.keptBars.get(leaf);
    if (kept && kept.shows === shows) {
      moveBar(parent, kept, screens, current);
      this.renderPriorityStrip(parent, current);
      centreTab(kept.nav);
      return;
    }
    const nav = parent.createDiv({ cls: 'tvj-nav' });
    monopoPointer(nav);
    nav.tvjCurrent = current;
    const ask = (id) => { nav.tvjAsked = id; nav.tvjAskedAt = Date.now(); };
    let key = 0;
    for (const [type, label] of screens) {
      const here = type === current;
      key += 1;
      const navButton = nav.createEl('button', { cls: `tvj-nav-item ${here ? 'is-active' : ''}`, attr: { 'data-key': String(key).padStart(2, '0') } });
      navButton.tvjScreen = label;
      // an icon before each name; a narrow bar keeps the icons alone, the name in the tooltip
      if (NAV_ICONS[label]) {
        setIcon(navButton.createSpan({ cls: 'tvj-nav-icon' }), NAV_ICONS[label]);
        navButton.createSpan({ cls: 'tvj-nav-label', text: tx(label) });
        navButton.setAttribute('aria-label', tx(label));
        // on the desktop TrueVision is Vision's logo in the bottom left corner, not one more word
        if (label === 'TrueVision') { navButton.classList.add('tvj-nav-logo'); navButton.appendChild(liquidLogo(28)); }
      } else navButton.setText(label);
      withPill(navButton, here).addEventListener('click', (evt) => {
        const current = navScreenNow(nav); // the bar outlives the screen that built it; a press whose screen is not drawn yet counts as current
        // Calendar and Analytics are tabs of the dashboard: a press on one opens that tab, a press on Dashboard goes back to the overview
        if (type === 'calendar') { if (type !== current) { ask(type); this.openDashboardTab('calendar'); } return; }
        const dv = type === VIEW_TYPE && current === VIEW_TYPE ? (this.app.workspace.getLeavesOfType(VIEW_TYPE)[0] || {}).view : null;
        if (dv && dv.tab && dv.tab !== 'overview') { ask(VIEW_TYPE); this.openDashboardTab('overview'); return; }
        // Analytics is the dashboard on its numbers tab, and Dashboard takes it back to the overview
        if (type === 'analytics' || (type === VIEW_TYPE && ['analytics', 'calendar'].includes(current))) { if (type !== current) { ask(type); this.openDashboardTab(type === 'analytics' ? 'analytics' : 'overview'); } return; }
        if (type !== current) { ask(type); if (type === VIEW_TYPE) this.openDashboardTab('overview'); else this.openView(type); } // Dashboard always means its overview (a Calendar asked for a moment ago may not be drawn yet)
      });
    }
    // the profile (picture and name) opens from a round avatar at the far right of the bar, the logo at the far left
    if (this.source === 'own') {
      const me = parent.createDiv({ cls: 'tvj-liquid-profile' });
      brandMark(me, 'tvj-ph-mark'); // seen on a phone's Dashboard only (styles.css): its top bar has no room for the mark
      const name = String(this.settings.profileName || '').trim();
      if (name && name !== 'Trader') me.createSpan({ cls: 'tvj-liquid-profile-name', text: name });
      liquidAvatarButton(this, me);
    }
    if (packages.length || this.source !== 'own') {
      const source = parent.createEl('select', { cls: 'dropdown tvj-source', attr: { 'aria-label': 'Whose journal you are looking at' } });
      source.createEl('option', { text: 'My journal', value: 'own' });
      for (const pkg of packages) source.createEl('option', { text: `Reviewing · ${pkg.name}`, value: pkg.path });
      source.value = this.source;
      source.addEventListener('change', () => this.setSource(source.value));
    }
    // the big wordmark and the screen names, nothing else. Style, Hide P&L, Music and Profile are commands.
    this.liquidHead(parent, nav);
    attachNavMenus(this, nav);
    tlWatch(this, nav);
    if (typeof labChip === 'function') labChip(parent, this); // the session chip (38q), at once on a bar built again
    if (shows) this.keptBars.set(leaf, { shows, nav, nodes: [...parent.children].filter((el) => el.matches('.tvj-nav, .tvj-liquid-profile, .tvj-liquid-brand')) });
    this.renderPriorityStrip(parent, current);
    centreTab(nav);
  }

  /** Your own review questions for a trade with this P&L (Logic/Losing trade review.md or Winning trade review.md),
   *  or null to use the built-in ones. */
  async ownReviewSteps(pnl) {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.folder}/Logic/${pnl >= 0 ? OWN_REVIEW_TREES.win : OWN_REVIEW_TREES.loss}.md`));
    if (!(file instanceof TFile)) return null;
    try { return stepsFromTree(parseOutline(await this.app.vault.cachedRead(file))); } catch { return null; }
  }

  async createLogicNote(name) {
    const folder = normalizePath(`${this.settings.folder}/Logic`);
    await this.ensureFolder(folder);
    const path = normalizePath(`${folder}/${safeName(name)}.md`);
    if (this.app.vault.getAbstractFileByPath(path)) {
      notify('A tree with this name already exists.');
      return null;
    }
    return this.app.vault.create(path, LOGIC_TEMPLATE);
  }

  startSample(force) { return startSample(this, force); }

  refreshViews() {
    if (typeof refreshVisionHud === 'function') refreshVisionHud(this);
    for (const type of [VIEW_TYPE, JOURNAL_VIEW_TYPE, LOBBY_VIEW_TYPE, LOGIC_VIEW_TYPE, ACCOUNTS_VIEW_TYPE, LESSONS_VIEW_TYPE, SIDEBAR_VIEW_TYPE, GLANCE_VIEW_TYPE, TV_VIEW_TYPE]) {
      for (const leaf of this.app.workspace.getLeavesOfType(type)) {
        const view = leaf.view;
        if (view && view.render) softRender(view); // a settings change redraws in place, without the entrance
      }
    }
  }

  /** The accounts that are breached (by their rules or marked so), worked out once per list of trades and accountInfo. */
  breachedAccounts() {
    const items = this.getTrades(null, true), info = this.settings.accountInfo || {};
    const key = JSON.stringify(info);
    if (this.breachedKept && this.breachedKept.items.length === items.length && this.breachedKept.first === items[0] && this.breachedKept.key === key && this.inObsidian) return this.breachedKept.set;
    const all = items.map((x) => x.trade).filter(isCounted), set = new Set();
    for (const a of this.allAccounts(all)) if (a !== NO_ACCOUNT && accountStatus(a, all, info).blown) set.add(a);
    this.breachedKept = { items, first: items[0], key, set };
    return set;
  }

  /** Whether `name` is left out of the account pickers: a breached account while Settings → Hide breached accounts in
   *  pickers is on, a passed evaluation while Hide passed evaluations in pickers is on (both are, by default). The
   *  one already chosen (`keep`) always stays. Its trades still count everywhere. */
  hiddenInPickers(name, trades, keep) {
    const s = this.settings;
    if ((s.hideBreached === false && s.hidePassed === false) || !name || name === NO_ACCOUNT || name === keep) return false;
    const st = accountStatus(name, trades, s.accountInfo);
    return (st.blown && s.hideBreached !== false) || (!st.blown && !!st.passed && s.hidePassed !== false);
  }

  /** The picker's Hide breached pill, kept: every open screen on All accounts follows it, and new ones start there.
   *  Gives the scope the screen with `scope` chosen should show now. */
  async setHideBreachedScope(hide, scope, trades) {
    this.settings.scopeHideBreached = hide;
    const from = hide ? 'all' : 'active', to = homeScope(this);
    const workspace = this.app && this.app.workspace;
    if (workspace && workspace.iterateAllLeaves) workspace.iterateAllLeaves((leaf) => { if (leaf.view && leaf.view.accountScope === from) leaf.view.accountScope = to; });
    await this.saveData(this.settings);
    const gone = hide && scope.startsWith('account:') && accountStatus(scope.slice(8), trades.filter(isCounted), this.settings.accountInfo).blown;
    return scope === from || gone ? to : scope;
  }

  /** The choices of the account picker: all accounts, then each group, then each account (breached and passed ones
   *  hidden, see hiddenInPickers). Each: { value, text, name, kind ('all' | 'group' | 'account'), state, sub, net, line }
   *  where `line` is the running P&L by day (for the little chart) and `net` its last value. */
  scopeOptions(trades, groups, value, every = false) {
    const info = this.settings.accountInfo;
    const counted = trades.filter(isCounted);
    // each choice's P&L and line are worked out when first read: only the sheet shows them, and only once opened
    const result = (option, scope) => {
      let got = null;
      const read = () => {
        if (!got) { const days = dailySeries(filterScope(counted, scope, groups)); got = { net: days.length ? days[days.length - 1].cum : 0, line: days.slice(-40).map((d) => d.cum) }; }
        return got;
      };
      return Object.defineProperties(option, { net: { get: () => read().net, enumerable: true }, line: { get: () => read().line, enumerable: true } });
    };
    // All accounts, or Active accounts (the breached ones left out) when the sheet's Hide breached pill is on
    const total = this.allAccounts(trades).filter((a) => a !== NO_ACCOUNT).length;
    const demo = demoAccountsNow();
    const hide = !!this.settings.scopeHideBreached || value === 'active';
    const out = [hide
      ? result({ value: 'active', text: 'Active accounts', name: 'Active accounts', kind: 'all', state: 'all', sub: `${this.allAccounts(trades).filter((a) => a !== NO_ACCOUNT && !demo.has(a) && !accountStatus(a, trades, info).blown).length} of ${total} accounts` }, 'active')
      : result({ value: 'all', text: 'All accounts (total)', name: 'All accounts', kind: 'all', state: 'all', sub: `${total} accounts` }, 'all')];
    for (const g of groups) out.push(result({ value: `group:${g.name}`, text: `Group · ${g.name}`, name: g.name, kind: 'group', state: 'group', sub: `${(g.accounts || []).length} in the group` }, `group:${g.name}`));
    const keep = String(value).startsWith('account:') ? value.slice(8) : '';
    for (const a of this.allAccounts(trades)) {
      if (!every && this.hiddenInPickers(a, trades, keep)) continue;
      const st = a === NO_ACCOUNT ? {} : accountStatus(a, trades, info);
      // with the sheet's Hide breached pill on, the breached accounts leave the list too, not only the total
      if (hide && st.blown && a !== keep) continue;
      const state = st.blown ? 'blown' : st.passed ? 'passed' : a === NO_ACCOUNT ? 'none' : accountKind(a, info) === 'funded' ? 'funded' : 'eval';
      const sub = { blown: 'Breached', passed: 'Passed', none: 'Trades without an account', funded: 'Funded', eval: 'Evaluation' }[state];
      out.push(result({ value: `account:${a}`, text: st.blown ? `${a} · blown` : a, name: a, kind: 'account', state, sub }, `account:${a}`));
    }
    return out;
  }

  /** The account picker: a pill with the chosen scope and its P&L that opens a sheet of cards (status dot, P&L, a
   *  little equity line). It floats under the pill; on a narrow screen it rises from the bottom. Arrow keys, Enter and
   *  Escape work in it. */
  scopeSelect(parent, trades, groups, value, onChange, opts = {}) {
    // opts.every: the card pickers list breached and passed accounts too, as a card of a finished account is wanted
    const optionsFor = (v) => this.scopeOptions(trades, groups, v, !!opts.every);
    let chosen = value;
    // with onAdd, the pill and a round + key are one control, and the sheet ends with "Add account"
    const add = opts.onAdd ? () => new AddAccountModal(this.app, this, (name) => opts.onAdd(name)).open() : null;
    if (add) parent = parent.createDiv({ cls: 'tvj-scope-group' });
    const pill = parent.createEl('button', { cls: 'tvj-scope-pill', attr: { 'aria-haspopup': 'listbox' } });
    // the card dialogs keep this pill while only the card under it changes, so it names each new choice itself
    const paint = () => {
      const options = optionsFor(chosen);
      const current = options.find((o) => o.value === chosen) || options[0];
      chosen = current.value;
      pill.empty();
      pill.setAttribute('aria-label', `${tx('Accounts')}: ${tx(current.name)}`);
      pill.createSpan({ cls: `tvj-scope-dot is-${current.state}` });
      accentTitle(pill, 'span', current.name, current.kind === 'all' ? 'tvj-scope-name is-label' : 'tvj-scope-name', 'none'); // plain (One-Accent Rule)
      // the pill only names the choice: the P&L is on the page under it (and in the sheet, for each choice)
      pill.createSpan({ cls: 'tvj-scope-caret', text: '▾' });
    };
    paint();
    const pick = (v) => { chosen = v; paint(); onChange(v); };
    const hideBreached = async (hide) => {
      const next = await this.setHideBreachedScope(hide, chosen, trades);
      if (next !== chosen) pick(next); else paint();
      return chosen;
    };
    pill.addEventListener('click', () => this.openScopeSheet(pill, optionsFor(chosen), chosen, pick, add, optionsFor, hideBreached));
    if (add) {
      const plus = parent.createEl('button', { cls: 'tvj-scope-add', attr: { 'aria-label': tx('Add account') } });
      setIcon(plus, 'plus');
      plus.addEventListener('click', add);
    }
    return pill;
  }

  /** `reoptions(value)` gives the choices again for another value: Hide breached redraws the sheet in place, open. */
  openScopeSheet(pill, options, chosen, onChange, add, reoptions, hideBreached) {
    openSheet(pill, (sheet, close) => {
      let rows = [];
      // a quiet pill beside the title: All accounts without the breached ones
      const title = sheet.querySelector && sheet.querySelector('.tvj-scope-title');
      const only = title ? title.createEl('button', { cls: 'tvj-scope-only', text: tx('Hide breached') }) : null;
      const draw = () => {
        for (const el of rows) el.remove();
        rows = [];
        const hiding = !!this.settings.scopeHideBreached;
        if (only) { only.toggleClass('is-on', hiding); only.setAttribute('aria-pressed', String(hiding)); }
        const at = (sheet.children || []).length;
        drawRows();
        rows = [...(sheet.children || [])].slice(at);
      };
      if (only) only.addEventListener('click', async (e) => {
        e.stopPropagation();
        chosen = await hideBreached(!this.settings.scopeHideBreached);
        if (reoptions) options = reoptions(chosen);
        draw();
      });
      const drawRows = () => {
        let lastKind = '';
        for (const o of options) {
          if (o.kind !== lastKind && o.kind !== 'all') sheet.createDiv({ cls: 'tvj-scope-head', text: tx(o.kind === 'group' ? 'Groups' : 'Accounts') });
          lastKind = o.kind;
          const on = o.value === chosen;
          const row = sheet.createEl('button', { cls: `tvj-sheet-item tvj-scope-row is-kind-${o.kind} is-state-${o.state}${on ? ' is-on' : ''}`, attr: { role: 'option', 'aria-selected': String(on) } });
          row.createSpan({ cls: `tvj-scope-dot is-${o.state}` });
          const words = row.createSpan({ cls: 'tvj-scope-words' });
          accentTitle(words, 'span', o.name, o.kind === 'all' ? 'tvj-scope-name is-label' : 'tvj-scope-name', 'none');
          words.createSpan({ cls: 'tvj-scope-sub', text: tx(o.sub) });
          withCents(row.createSpan({ cls: `tvj-scope-net ${o.net < 0 ? 'tvj-neg' : 'tvj-pos'}` }), o.net);
          const spark = row.createSpan({ cls: `tvj-scope-spark ${o.net < 0 ? 'tvj-neg' : 'tvj-pos'}` });
          if (o.line.length > 1) {
            const lo = Math.min(0, ...o.line), hi = Math.max(0, ...o.line), span = hi - lo || 1;
            const pts = o.line.map((v, i) => `${((i / (o.line.length - 1)) * 56).toFixed(1)},${(17 - ((v - lo) / span) * 15).toFixed(1)}`).join(' ');
            const sparkSvg = svgEl(spark, 'svg', { viewBox: '0 0 56 18', 'aria-hidden': 'true' });
            svgEl(sparkSvg, 'polyline', { points: pts, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
          }
          row.addEventListener('click', () => { close(); if (o.value !== chosen) onChange(o.value); });
        }
        if (add) {
          const row = sheet.createEl('button', { cls: 'tvj-sheet-item tvj-scope-row tvj-scope-new' });
          setIcon(row.createSpan({ cls: 'tvj-scope-new-icon' }), 'plus');
          const words = row.createSpan({ cls: 'tvj-scope-words' });
          words.createSpan({ cls: 'tvj-scope-name is-label', text: tx('Add account') });
          words.createSpan({ cls: 'tvj-scope-sub', text: tx('A prop firm plan, or your own') });
          row.addEventListener('click', () => { close(); add(); });
        }
      };
      draw();
    }, { title: tx('Show'), width: 420, cls: 'vk-accounts' });
  }

  /** Dropdown of periods; "Custom dates…" adds a from and a to day. A typed date is applied when you leave the field
   *  or press Enter (or a moment after picking it), so the screen does not redraw under you while typing. */
  periodSelect(parent, trades, value, onChange) {
    const wrap = parent.createDiv({ cls: 'tvj-range' });
    const select = wrap.createEl('select', { cls: 'dropdown' });
    for (const [id, label] of Object.entries(PERIODS)) select.createEl('option', { text: tx(label), value: id });
    const picked = parseRange(value);
    select.value = picked ? 'range' : value;
    if (select.value !== (picked ? 'range' : value)) select.value = 'all';
    select.addEventListener('change', () => {
      if (select.value !== 'range') { onChange(select.value); return; }
      // start from the days of the period that was showing
      const b = periodBounds(value, trades) || { from: isoDay(new Date()), to: isoDay(new Date()) };
      onChange(`range:${b.from}:${b.to}`);
    });
    if (!picked) return select;
    let done = false, timer = 0;
    const field = (day, label) => wrap.createEl('input', { cls: 'tvj-date', attr: { type: 'date', value: day, 'aria-label': label } });
    const from = field(picked.from, 'From');
    wrap.createSpan({ cls: 'tvj-muted', text: '→' });
    const to = field(picked.to, 'To');
    const valid = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1900';
    const apply = () => {
      window.clearTimeout(timer);
      if (done || !valid(from.value) || !valid(to.value)) return;
      const next = `range:${from.value}:${to.value}`;
      if (next === value) return;
      done = true;
      onChange(next);
    };
    for (const input of [from, to]) {
      input.addEventListener('change', () => { window.clearTimeout(timer); timer = window.setTimeout(apply, 700); });
      input.addEventListener('blur', apply);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
    }
    return select;
  }

  /** The challenge list built into the plugin (PROP_FIRMS). */
  async loadChallengeCatalog() {
    this.challengeCatalog = PROP_FIRMS;
    return this.challengeCatalog;
  }

  async ensureFolder(folder) {
    const parts = normalizePath(folder).split('/');
    for (let i = 1; i <= parts.length; i++) {
      const p = parts.slice(0, i).join('/');
      if (this.app.vault.getAbstractFileByPath(p)) continue;
      try { await this.app.vault.createFolder(p); }
      catch (e) { if (!(await this.app.vault.adapter?.exists(p))) throw e; } // on disk already, only not in Obsidian's own list yet
    }
  }

  /** Opens a note or drawing in the plugin's side pane: one pane that is reused, so clicking through trades does
   *  not pile up tabs and never replaces the Dashboard or Journal screen. */
  async openInSide(file) {
    const { workspace } = this.app;
    let alive = false;
    if (this.sideLeaf) workspace.iterateAllLeaves((leaf) => { if (leaf === this.sideLeaf) alive = true; });
    if (!alive) this.sideLeaf = workspace.getLeaf('split');
    await this.sideLeaf.openFile(file);
    workspace.revealLeaf(this.sideLeaf);
  }

  /** Closes every pane that belongs to this plugin (notes and other tabs are left alone). */
  closePanes() {
    for (const type of [VIEW_TYPE, JOURNAL_VIEW_TYPE, LOBBY_VIEW_TYPE, GYM_VIEW_TYPE, LOGIC_VIEW_TYPE, ACCOUNTS_VIEW_TYPE, LESSONS_VIEW_TYPE, NHAN_VIEW_TYPE, HOM_VIEW_TYPE, TV_VIEW_TYPE]) this.app.workspace.detachLeavesOfType(type);
  }

  /** Lays the given panes out left to right. 'note' is the side pane: it becomes the place trade notes and chart
   *  drawings open in, and starts on the most recent trade so it is not an empty tab.
   *  The new layout is built first, starting from a pane the plugin already has (or a new tab); the plugin's
   *  leftover panes are closed only after everything opened, so a failure can never leave you with nothing. */
  async applyLayout(panes) {
    const { workspace } = this.app;
    const mine = [VIEW_TYPE, JOURNAL_VIEW_TYPE, LOBBY_VIEW_TYPE, GYM_VIEW_TYPE, LOGIC_VIEW_TYPE, ACCOUNTS_VIEW_TYPE, LESSONS_VIEW_TYPE, YOUTUBE_VIEW_TYPE, MUSIC_VIEW_TYPE, TV_VIEW_TYPE];
    const existing = mine.flatMap((type) => workspace.getLeavesOfType(type));
    const recent = workspace.getMostRecentLeaf ? workspace.getMostRecentLeaf() : null;
    const keep = [];
    try {
      let previous = null;
      for (const pane of panes) {
        const leaf = previous
          ? workspace.createLeafBySplit(previous, 'vertical')
          : (existing.includes(recent) ? recent : existing[0]) || workspace.getLeaf('tab');
        keep.push(leaf);
        if (pane === 'note') {
          this.sideLeaf = leaf;
          const latest = this.getTrades().sort((a, b) => byTime(b.trade, a.trade))[0];
          if (latest) await leaf.openFile(latest.file);
        } else await leaf.setViewState({ type: pane, active: !previous });
        previous = leaf;
      }
      for (const leaf of existing) if (!keep.includes(leaf)) leaf.detach();
      workspace.revealLeaf(keep[0]);
    } catch (error) {
      console.error('TrueVision Journal: could not arrange the panes', error);
      notify('Could not arrange the panes. Nothing was closed.');
      if (!mine.some((type) => workspace.getLeavesOfType(type).length)) await this.openView(panes[0] === 'note' ? VIEW_TYPE : panes[0]);
    }
  }

  /** Path of the Excalidraw drawing linked to a trade note (frontmatter `chart`), if the file still exists. */
  chartPath(tradeFile) {
    const cache = this.app.metadataCache.getFileCache(tradeFile);
    const path = cache && cache.frontmatter && typeof cache.frontmatter.chart === 'string' ? cache.frontmatter.chart : '';
    return path && this.app.vault.getAbstractFileByPath(path) instanceof TFile ? path : '';
  }

  /** Opens the trade's Excalidraw drawing beside the note, creating and embedding it on first use.
   *  Needs the Excalidraw community plugin; inside the drawing you can paste screenshots and draw freely. */
  async openChart(tradeFile) {
    const existing = this.chartPath(tradeFile);
    if (existing) {
      await this.openInSide(this.app.vault.getAbstractFileByPath(existing));
      return;
    }
    const ea = window.ExcalidrawAutomate;
    if (!ea) {
      notify('The Excalidraw plugin is needed for chart drawings — install and enable it first.');
      return;
    }
    const folder = normalizePath(`${this.settings.folder}/Charts`);
    await this.ensureFolder(folder);
    ea.reset();
    const path = await ea.create({ filename: `${tradeFile.basename} chart`, foldername: folder, silent: true });
    if (!path) return;
    await this.app.fileManager.processFrontMatter(tradeFile, (fm) => { fm.chart = path; });
    await this.app.vault.process(tradeFile, (content) => withChartSection(content, path));
    const drawing = this.app.vault.getAbstractFileByPath(path);
    if (drawing instanceof TFile) await this.openInSide(drawing);
  }

  /** The folder GIFs of the card are saved in, as a path on this computer: the one picked with "Location", or the
   *  vault's Flex folder. */
  gifFolder() {
    if (this.settings.gifFolder) return this.settings.gifFolder;
    const inVault = normalizePath(`${this.settings.folder}/Flex`);
    const adapter = this.app.vault.adapter;
    return adapter && typeof adapter.getFullPath === 'function' ? adapter.getFullPath(inVault) : inVault;
  }

  /** The same folder, made first when it is not there yet: the vault's through Obsidian, one outside the vault with Node. */
  async madeGifFolder() {
    const folder = this.gifFolder();
    if (this.settings.gifFolder) desktopFs().mkdirSync(folder, { recursive: true });
    else await this.ensureFolder(normalizePath(`${this.settings.folder}/Flex`));
    return folder;
  }

  /** Saves a GIF there and returns where it is; null when it could not be written. The last one is remembered,
   *  so "Open that folder" can point at it. */
  async saveClip(blob, title, ext) {
    if (!blob) return null;
    try {
      if (this.settings.gifFolder) {
        const fs = desktopFs();
        const folder = await this.madeGifFolder();
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
        const full = desktopPath(folder, `${stamp} ${safeName(title)}.${ext}`);
        fs.writeFileSync(full, new Uint8Array(await blob.arrayBuffer()));
        this.lastGif = full;
        return full;
      }
      const file = await this.saveFlexCard(blob, title, ext);
      if (!file) return null;
      const adapter = this.app.vault.adapter;
      this.lastGif = adapter && typeof adapter.getFullPath === 'function' ? adapter.getFullPath(file.path) : '';
      return file.path;
    } catch {
      notify('The file could not be saved in that folder. Pick another one with Location.');
      return null;
    }
  }

  /** Shows the GIF folder in the computer's file manager, on the newest GIF when there is one. */
  async openGifFolder() {
    try {
      const electron = desktopElectron();
      const shell = electron.shell || (electron.remote && electron.remote.shell);
      const fs = desktopFs();
      if (this.lastGif && fs.existsSync(this.lastGif)) { shell.showItemInFolder(this.lastGif); return; }
      await shell.openPath(await this.madeGifFolder());
    } catch {
      notify('The folder could not be opened on this device.');
    }
  }

  /** Lets you pick, in the computer's own folder dialog, where GIFs are saved from now on. */
  async chooseGifFolder() {
    try {
      const remote = desktopElectron().remote;
      const picked = await remote.dialog.showOpenDialog({ title: tx('Where to save GIFs'), defaultPath: this.gifFolder(), properties: ['openDirectory', 'createDirectory'] });
      if (picked.canceled || !picked.filePaths || !picked.filePaths[0]) return;
      this.settings.gifFolder = picked.filePaths[0];
      this.lastGif = '';
      await this.saveData(this.settings);
      notify(`${tx('GIFs and videos are saved in:')} ${this.settings.gifFolder}`);
    } catch {
      notify('A folder cannot be picked on this device.');
    }
  }

  async saveFlexCard(blob, title, ext = 'png') {
    if (!blob) return null;
    const folder = normalizePath(`${this.settings.folder}/Flex`);
    await this.ensureFolder(folder);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const path = normalizePath(`${folder}/${stamp} ${safeName(title)}.${ext}`);
    return this.app.vault.createBinary(path, await blob.arrayBuffer());
  }

  // ---- whose journal: your own, or a package imported for review ----

  reviewsFolder() {
    return normalizePath(`${this.settings.folder}/Reviews`);
  }

  /** Imported packages: one folder each under <journal folder>/Reviews. */
  reviewPackages() {
    const base = `${this.reviewsFolder()}/`;
    const names = new Set();
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (file.path.startsWith(base)) names.add(file.path.slice(base.length).split('/')[0]);
    }
    return [...names].sort().map((name) => ({ name, path: `${base}${name}` }));
  }

  setSource(path) {
    this.source = path || 'own';
    this.refreshViews();
  }

  /** A note's properties as Obsidian has them, or as the note itself has them while Obsidian has not read it yet (see readUnseenNotes). */
  propertiesOf(file) {
    const cache = this.app.metadataCache.getFileCache(file);
    return cache ? cache.frontmatter : (this.readAhead || new Map()).get(file.path);
  }
  /** Reads the trade notes that Obsidian has not got to yet: those of an import a moment ago, or every one when the app has just
   *  started. An import that did not see them would add their trades a second time. */
  async readUnseenNotes() {
    const reviews = `${this.reviewsFolder()}/`, { parseYaml } = require('obsidian'), found = new Map();
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (file.path.startsWith(reviews) || this.app.metadataCache.getFileCache(file)) continue;
      const front = (String(await this.app.vault.read(file)).match(/^\ufeff?---\r?\n([\s\S]*?)\r?\n---/) || [])[1] || '';
      if (/^type:\s*["']?tv-trade/m.test(front)) try { found.set(file.path, parseYaml(front)); } catch { found.set(file.path, { type: 'tv-trade', id: ((front.match(/^id:\s*["']?(.*?)["']?\s*$/m) || [])[1]) || '' }); }
    }
    this.readAhead = found;
    this.dataCache.delete('trades:own');
  }
  /** Trade notes that hold no readable trade: a price, size or date in them is missing or no number. { file, id, ids } */
  unreadableNotes() {
    const reviews = `${this.reviewsFolder()}/`;
    return this.app.vault.getMarkdownFiles().filter((f) => !f.path.startsWith(reviews)).map((file) => ({ file, fm: this.propertiesOf(file) }))
      .filter(({ fm }) => fm && fm.type === 'tv-trade' && !tradeFromFrontmatter(fm)).map(({ file, fm }) => ({ file, id: String(fm.id || ''), ids: importIdsOf(fm) }));
  }

  /** Trades of the journal being looked at. Your own journal is every trade note outside Reviews; a package is
   *  the notes inside its folder. Pass 'own' to get your own journal whatever is being looked at. */
  /** The journal's trades. Missed and backtested trades are left out unless `withUncounted` is set: only the
   *  places that list or review single trades ask for them, so no total ever includes them. */
  getTrades(source, withUncounted) {
    const which = source || this.source || 'own';
    const pick = (xs) => (withUncounted ? xs.slice() : xs.filter((x) => isCounted(x.trade)));
    const kept = this.inObsidian && this.dataCache.get(`trades:${which}`);
    if (kept) return pick(kept);
    const reviews = `${this.reviewsFolder()}/`;
    const out = [];
    for (const file of this.app.vault.getMarkdownFiles()) {
      const inReviews = file.path.startsWith(reviews);
      if (which === 'own' ? inReviews : !file.path.startsWith(`${which}/`)) continue;
      const trade = tradeFromFrontmatter(this.propertiesOf(file));
      if (trade) {
        out.push({ file, trade });
        this.journalPaths.add(file.path);
      }
    }
    this.dataCache.set(`trades:${which}`, out);
    return pick(out);
  }

  /** What a package of these trades would contain: the notes, their drawings, and the images both embed.
   *  Returns the entries to write plus counts and total size. */
  async collectPackage(items, withMedia) {
    const { vault, metadataCache } = this.app;
    const entries = [];
    const seen = new Set();
    const links = []; // the links to pictures, as they read inside the package
    let charts = 0, images = 0, bytes = 0;
    const taken = new Set(), renamed = new Map(); // two notes or pictures can have one name in two folders: in the package the second gets a number
    const add = (file, name, kind) => {
      if (seen.has(file.path)) return;
      seen.add(file.path);
      const free = freeName(name, taken);
      if (free !== name) renamed.set(file.path, free.split('/').pop());
      entries.push({ file, name: free, kind });
      bytes += file.stat ? file.stat.size : 0;
      if (kind === 'chart') charts++;
      if (kind === 'image') images++;
    };
    const addImages = async (owner) => {
      for (const target of linkTargets(await vault.cachedRead(owner))) {
        const linked = metadataCache.getFirstLinkpathDest(target, owner.path);
        if (!(linked instanceof TFile) || linked.extension === 'md') continue;
        add(linked, `Attachments/${linked.name}`, 'image');
        // a note finds its picture inside the package, by its path there; a drawing by its name
        const name = renamed.get(linked.path) || linked.name;
        links.push({ owner: owner.path, target, name: owner.extension === 'md' && !/\.excalidraw\.md$/.test(owner.name) ? `${PKG_MARK}/Attachments/${name}` : name });
      }
    };
    for (const { file } of items) {
      add(file, `Trades/${file.name}`, 'trade');
      if (!withMedia) continue;
      await addImages(file);
      const chartPath = this.chartPath(file);
      const chart = chartPath && vault.getAbstractFileByPath(chartPath);
      if (chart instanceof TFile) {
        add(chart, `Charts/${chart.name}`, 'chart');
        await addImages(chart);
      }
    }
    return { entries, items, charts, images, bytes, withMedia, links };
  }

  /** Writes the package to <journal folder>/Exports/<name>.zip. Chart links in the notes are rewritten to point
   *  inside the package, so they still work wherever it is imported. */
  async exportPackage(pack, name, range) {
    const { vault } = this.app;
    const enc = new TextEncoder();
    const files = [];
    for (const entry of pack.entries) {
      const moved = (pack.links || []).filter((l) => l.owner === entry.file.path && l.target !== l.name);
      const relink = (s) => s.replace(/\[\[([^\]|#]+)/g, (whole, target) => { const l = moved.find((x) => x.target === target.trim()); return l ? `[[${l.name}` : whole; });
      if (entry.kind !== 'trade' && moved.length) { files.push({ name: entry.name, data: enc.encode(relink(await vault.read(entry.file))) }); continue; }
      if (entry.kind !== 'trade') {
        files.push({ name: entry.name, data: new Uint8Array(await vault.readBinary(entry.file)) });
        continue;
      }
      let text = relink(await vault.read(entry.file));
      const chartPath = this.chartPath(entry.file);
      if (chartPath) text = pack.withMedia ? text.split(chartPath).join(`${PKG_MARK}/Charts/${chartPath.split('/').pop()}`) : text.replace(/\n## Chart\n[^\n]*\n?/, '\n').replace(/^chart:.*\n/m, '');
      files.push({ name: entry.name, data: enc.encode(text) });
    }
    const manifest = { format: 'truevision-journal-package', version: 1, name, range, exported: new Date().toISOString(), trades: pack.items.length, charts: pack.charts, images: pack.images };
    files.unshift({ name: 'manifest.json', data: enc.encode(JSON.stringify(manifest, null, 2)) });
    const folder = normalizePath(`${this.settings.folder}/Exports`);
    await this.ensureFolder(folder);
    let path = normalizePath(`${folder}/${safeName(name)}.zip`);
    for (let n = 2; vault.getAbstractFileByPath(path); n++) path = normalizePath(`${folder}/${safeName(name)} ${n}.zip`);
    return vault.createBinary(path, zipFiles(files).buffer);
  }

  /** Unpacks a package into <journal folder>/Reviews/<name>/ and returns that folder. */
  async importPackage(incoming) {
    const { vault } = this.app;
    const base = this.reviewsFolder();
    let folder = normalizePath(`${base}/${safeName(incoming.manifest.name || 'Package')}`);
    for (let n = 2; vault.getAbstractFileByPath(folder); n++) folder = normalizePath(`${base}/${safeName(incoming.manifest.name || 'Package')} ${n}`);
    const dec = new TextDecoder(), taken = new Set();
    for (const f of incoming.files) {
      const inner = f.name.slice(incoming.root.length);
      if (!/^(Trades|Charts|Attachments)\/[^/]+$/.test(inner)) continue; // only the three known folders, no nesting
      const path = normalizePath(`${folder}/${freeName(inner, taken)}`);
      await this.ensureFolder(path.split('/').slice(0, -1).join('/'));
      if (inner.startsWith('Trades/')) await vault.create(path, dec.decode(f.data).split(PKG_MARK).join(folder));
      else if (inner.endsWith('.md')) await vault.create(path, dec.decode(f.data));
      else await vault.createBinary(path, f.data.buffer.slice(f.data.byteOffset, f.data.byteOffset + f.data.byteLength));
    }
    return folder;
  }

  async deletePackage(path) {
    const folder = this.app.vault.getAbstractFileByPath(path);
    if (folder) await toTrash(this.app, folder);
    if (this.source === path) this.source = 'own';
    this.refreshViews();
  }

  /** Creates the note for a trade. `quiet` is for imports: a name clash gets a numbered name instead of a notice. */
  async createTradeNote(trade, quiet) {
    const folder = normalizePath(`${this.settings.folder}/Trades`);
    await this.ensureFolder(folder);
    let path = normalizePath(`${folder}/${tradeFileName(trade)}`);
    if (this.app.vault.getAbstractFileByPath(path)) {
      if (!quiet) {
        notify('A trade note with this date, time, symbol and direction already exists.');
        return null;
      }
      for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${folder}/${tradeFileName(trade).replace(/\.md$/, ` ${n}.md`)}`);
    }
    await this.ensureTradeHubs(trade);
    const file = await this.app.vault.create(path, tradeToMarkdown(trade, this.settings.folder));
    if (this.tradeTvPlan(trade)) await this.app.fileManager.processFrontMatter(file, (fm) => this.setTvMark(fm, trade));
    return file;
  }

  /** The notes a trade links to: its day note (from the template) and its account's note. */
  async ensureTradeHubs(trade) {
    if (trade.date) await this.ensureDayNote(trade.date, null);
    if (!trade.account) return;
    const folder = normalizePath(`${this.settings.folder}/Accounts`);
    const path = normalizePath(`${folder}/${daySlug(trade.account)}.md`);
    if (this.app.vault.getAbstractFileByPath(path)) return;
    await this.ensureFolder(folder);
    await this.app.vault.create(path, `---\ntype: tv-account\naccount: ${yamlString(trade.account)}\n---\n`);
  }

  /** Once per vault: every trade note made before trades linked to their day and account gets those links (and the
   *  day and account notes they point at), so Obsidian's graph groups old trades as it does new ones. Runs in the
   *  background a few at a time; says how many when done. */
  async linkOldTrades() {
    if (this.settings.tradeLinksAdded || this.linkingOld) return;
    this.linkingOld = true;
    try {
      // the trades are read from the metadata cache, which has every file a few seconds after the layout is ready
      const want = (x) => {
        const fm = (this.app.metadataCache.getFileCache(x.file) || {}).frontmatter || {};
        const links = tradeLinks(x.trade, this.settings.folder);
        return fm.dayNote !== links.dayNote || (x.trade.account ? fm.accountNote !== links.accountNote : 'accountNote' in fm);
      };
      const todo = this.getTrades().filter((x) => x.file && x.trade.date && want(x));
      const hubs = new Set();
      let n = 0;
      for (const x of todo) {
        const key = `${x.trade.date}|${x.trade.account || ''}`;
        if (!hubs.has(key)) { hubs.add(key); await this.ensureTradeHubs(x.trade); }
        await this.app.fileManager.processFrontMatter(x.file, (fm) => this.setTradeLinks(fm, x.trade));
        if (++n % 20 === 0) await pause(30); // a breath for the screen
      }
      this.settings.tradeLinksAdded = true;
      await this.saveData(this.settings);
      if (n) new Notice(LANG === 'vi' ? `Đã nối ${n} lệnh với ngày và tài khoản của chúng.` : `Linked ${n} trades to their days and accounts.`);
    } finally {
      this.linkingOld = false;
    }
  }

  /** Points a trade note's links at its day and account again (after its date or account changed). */
  setTradeLinks(fm, trade) {
    Object.assign(fm, tradeLinks(trade, this.settings.folder));
    if (!trade.account) delete fm.accountNote;
  }

  /** Rewrites the numbers of an existing trade note; thesis, notes, review and chart stay untouched. */
  async updateTradeNote(file, trade) {
    const r = rMultiple(trade);
    await this.app.fileManager.processFrontMatter(file, (fm) => {
      Object.assign(fm, {
        date: trade.date, time: trade.time, symbol: trade.symbol, direction: trade.direction, entry: trade.entry, exit: trade.exit,
        stop: trade.stop, qty: trade.qty, pointValue: trade.pointValue, fees: trade.fees, pnl: Number(netPnl(trade).toFixed(2)),
        duration: trade.duration ? Math.round(trade.duration) : null,
        market: trade.market === 'cfd' ? 'cfd' : 'futures', pnlOverride: Number.isFinite(trade.pnlOverride) ? trade.pnlOverride : null,
        r: r === null ? null : Number(r.toFixed(2)), account: trade.account, setups: trade.setups, tags: trade.tags, mistakes: trade.mistakes,
      });
      if (trade.pnlOnly) fm.pnlOnly = true; else delete fm.pnlOnly;
      if (TRADE_KINDS[trade.kind]) fm.kind = trade.kind; else delete fm.kind;
      // the review from the form: kept only when given
      if (TRADE_GRADES.includes(trade.grade)) fm.grade = trade.grade; else delete fm.grade;
      if (trade.followedPlan === true || trade.followedPlan === false) fm.followedPlan = trade.followedPlan; else delete fm.followedPlan;
      if (trade.feelings && trade.feelings.length) fm.feelings = trade.feelings; else delete fm.feelings;
      if (trade.playbook) fm.playbook = trade.playbook; else delete fm.playbook;
      for (const key of ['targets', 'confluences', 'confirmations', 'bonus']) { if (trade[key] && trade[key].length) fm[key] = trade[key]; else delete fm[key]; }
      if (TRADE_POST_LOSS[trade.postLoss]) fm.postLoss = trade.postLoss; else delete fm.postLoss;
      for (const key of ['target', 'moveBe', 'mae', 'mfe']) { if (Number.isFinite(trade[key])) fm[key] = trade[key]; else delete fm[key]; }
      if (trade.exitReason) fm.exitReason = trade.exitReason; else delete fm.exitReason;
      // partial exits: written when the trade says (a trade from the form always does), kept as they are otherwise
      if (Array.isArray(trade.exits)) { if (trade.exits.length > 1) fm.exits = trade.exits; else delete fm.exits; }
      // pyramid entries and the setup's rules: the form has no field for them, so it leaves them as they are
      if (Array.isArray(trade.entries)) { if (trade.entries.length > 1) fm.entries = trade.entries; else delete fm.entries; }
      for (const key of ['rulesKept', 'rulesBroken']) if (Array.isArray(trade[key])) { if (trade[key].length) fm[key] = trade[key]; else delete fm[key]; }
      delete fm.setup;
      this.setTradeLinks(fm, trade);
      this.setTvMark(fm, trade);
    });
    await this.ensureTradeHubs(trade);
    const target = normalizePath(`${file.parent ? file.parent.path : `${this.settings.folder}/Trades`}/${tradeFileName(trade)}`);
    if (target !== file.path && !this.app.vault.getAbstractFileByPath(target)) await this.app.fileManager.renameFile(file, target);
  }

  /** Whose day notes a view uses: null (the notes All accounts keeps, and every view when day notes are shared),
   *  else the account or group. */
  dayOwner(scope) {
    return this.settings.dayNotesShared ? null : dayOwnerOf(scope);
  }
  dayBase(scope) {
    return normalizePath(`${this.settings.folder}/${dayNotesDir(this.dayOwner(scope))}`);
  }
  dayReviewPath(date, scope) {
    return normalizePath(`${this.dayBase(scope)}/${date}.md`);
  }
  /** The day's review: { section: text } plus bias, outcome and happened (the written part of What actually happened). */
  async readDayReview(date, scope) {
    const file = this.app.vault.getAbstractFileByPath(this.dayReviewPath(date, scope));
    if (!(file instanceof TFile)) return {};
    const content = await this.app.vault.read(file);
    const out = daySections(content);
    const fm = (content.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---/) || [])[1] || '';
    const field = (k) => ((fm.match(new RegExp(`^${k}:\\s*"?([\\w-]+)"?\\s*$`, 'm')) || [])[1]) || '';
    out.bias = field('bias');
    out.outcome = field('outcome');
    out.happened = happenedText(out['What actually happened']);
    return out;
  }
  dayFolder(date, scope) {
    return normalizePath(`${this.dayBase(scope)}/${date}`);
  }
  /** The day's charts: slot ("bullish-daily", "actual-m15") -> image file. */
  dayShots(date, scope) {
    const folder = this.app.vault.getAbstractFileByPath(this.dayFolder(date, scope));
    const out = new Map();
    if (folder instanceof TFolder) for (const f of folder.children) if (f instanceof TFile && IMAGE_EXTS.includes(String(f.extension).toLowerCase())) out.set(f.basename, f);
    return out;
  }
  /** The day note, created from the template when the day has none yet. */
  async ensureDayNote(date, scope) {
    const path = this.dayReviewPath(date, scope);
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) return file;
    await this.ensureFolder(this.dayBase(scope));
    return this.app.vault.create(path, dayNoteMarkdown(date, {}, this.dayOwner(scope)));
  }
  /** Puts a chart into a slot (replacing the one there) and updates the note's chart tables. */
  async saveDayShot(date, key, data, ext, scope) {
    const old = this.dayShots(date, scope).get(key);
    if (old && old.extension === ext) await this.app.vault.modifyBinary(old, data);
    else {
      if (old) await toTrash(this.app, old);
      await this.ensureFolder(this.dayFolder(date, scope));
      await this.app.vault.createBinary(normalizePath(`${this.dayFolder(date, scope)}/${key}.${ext}`), data);
    }
    await this.writeDayCharts(date, scope);
  }
  async removeDayShot(date, key, scope) {
    const file = this.dayShots(date, scope).get(key);
    if (file) await toTrash(this.app, file);
    await this.writeDayCharts(date, scope);
  }
  /** Rewrites the chart tables of the day note from the pictures in its folder. */
  async writeDayCharts(date, scope) {
    const file = await this.ensureDayNote(date, scope);
    const shots = this.dayShots(date, scope);
    await this.app.vault.process(file, (content) => {
      const now = daySections(content), happened = happenedText(now['What actually happened']);
      const tfs = dayTimeframes(this.settings, shots);
      return withSection(withSection(content, 'Prediction', predictionInto(now.Prediction, shots, tfs)), 'What actually happened', happenedBody(shots, happened, tfs));
    });
  }
  // `meet` (see writeKept): what to do when the note was edited elsewhere while the text could not be written
  async writeDaySection(date, heading, text, scope, meet = new Meeting()) {
    const file = await this.ensureDayNote(date, scope);
    await this.app.vault.process(file, (content) => withSection(content, heading, meet.text(daySections(content)[heading], text)));
  }
  async writeDayHappened(date, text, scope, meet = new Meeting()) {
    const file = await this.ensureDayNote(date, scope);
    const shots = this.dayShots(date, scope);
    await this.app.vault.process(file, (content) => withSection(content, 'What actually happened', happenedBody(shots, meet.text(happenedText(daySections(content)['What actually happened']), text), dayTimeframes(this.settings, shots))));
  }
  /** bias / outcome in the day note's properties ('' removes it). */
  async writeDayField(date, key, value, scope, meet = new Meeting()) {
    const file = await this.ensureDayNote(date, scope);
    await this.app.fileManager.processFrontMatter(file, (fm) => { const v = meet.pick(fm[key] || '', value); if (v) fm[key] = v; else delete fm[key]; });
  }
  /** A TrueVision answer for `path` ("plan?ticker=QQQ"), through Obsidian's request (the server is plain http, which
   *  the window's own fetch may refuse). Throws a readable error when the server or key is missing, the server cannot
   *  be reached, or it says no (err.status then holds its status). */
  /** Whether the key is for TrueVision's Option API (tvopt_…) rather than its older feed. */
  tvOpt() { return /^tvopt_/i.test(String(this.settings.tvKey || '').trim()); }
  async tvGet(path) {
    let base = String(this.settings.tvUrl || '').trim().replace(/\/+$/, '');
    const key = String(this.settings.tvKey || '').trim();
    if (!base || !key) throw new Error(tx('Add the TrueVision server and key in Settings.'));
    // an Option API key is served under /api/opt/v1 of the website's address, whatever path the setting has
    if (this.tvOpt() && !/\/api\/opt\//.test(base)) base = `${base.replace(/^(https?:\/\/[^/]+).*$/i, '$1')}/api/opt/v1`;
    let res;
    try {
      // a server that never answers must not leave the page on "Loading…"
      res = await labWithin(requestUrl({ url: `${base}/${path}`, headers: { 'X-API-Key': key }, throw: false }), 15000);
    } catch {
      throw new Error(tx('TrueVision could not be reached.'));
    }
    const bad = tvError(res.status, res.headers && (res.headers['content-type'] || res.headers['Content-Type']));
    if (bad) throw Object.assign(new Error(tx(bad)), { status: res.status });
    return res;
  }
  /** Whether an order flow key is set. */
  ofReady() { return !!String(this.settings.ofKey || '').trim(); }
  /** An Orderflow API answer for `path` ("snapshot?symbol=NQ"). Throws a readable error. */
  async ofGet(path) {
    if (!this.ofReady()) throw new Error(tx('Add your order flow key in Settings.'));
    let res, json = null;
    try {
      // a request that never answers would leave the tab on "Loading…" and stop its live refresh
      res = await labWithin(requestUrl({ url: `${OF_BASE}/${path}`, headers: { 'X-API-Key': String(this.settings.ofKey).trim() }, throw: false }), 15000);
    } catch {
      throw new Error(tx('TrueVision could not be reached.'));
    }
    try { json = res.json; } catch { json = null; } // an error page is not JSON
    const bad = ofError(res.status, json);
    if (bad) throw Object.assign(new Error(tx(bad)), { status: res.status });
    return json;
  }
  /** Everything the Order flow tab shows for NQ or ES: the regular session while it is the running one, the whole session otherwise. What does not
   *  change in a day (yesterday's profile, the 9:30-10:00 profile, the 16:15 close) is asked for once. */
  async loadFlow(symbol) {
    const q = `symbol=${encodeURIComponent(symbol)}`, set = FP_SET[symbol], soft = (p) => this.ofGet(p).catch(() => null);
    const [snap, levels, big, book] = await Promise.all([this.ofGet(`snapshot?${q}`), soft(`levels?${q}`), soft(`big?${q}&limit=400`), soft(`book?${q}&depth=150`)]);
    const kind = ofSessionKind(snap), session = snap[kind];
    if (!session || !session.start_ny) throw new Error(tx('TrueVision has nothing for this yet.'));
    const at = (ny) => { const [d, t] = String(ny).split(' '); return nyMoment(d, t) / 1000; };
    const from = at(session.start_ny), to = at(session.end_ny), prev = ofPrevDay(levels, kind), stamp = String((snap.meta || {}).now_ny || '');
    const kept = this.ofDays = this.ofDays || {}, once = async (key, path) => { if (!kept[key]) { const got = await soft(path); if (got) kept[key] = got; return got; } return kept[key]; };
    const row = ofRowTicks(session.high - session.low, snap.tick), half = kind === 'rth' && stamp.slice(0, 16) >= `${session.start_ny.slice(0, 10)} 10:01`;
    const [bars, mate, profile, before, first, foot, vix] = await Promise.all([
      this.ofGet(`bars?${q}&from=${from}&to=${to}&limit=1500`), soft(`bars?symbol=${set.mate}&from=${from}&to=${to}&limit=1500`),
      this.ofGet(`profile?${q}&session=${kind}&row=${row}`).catch(() => ({})), prev ? once(`${symbol} ${prev.date} profile`, `profile?${q}&date=${prev.date}&session=rth&row=${set.row}`) : null,
      half ? once(`${symbol} ${session.start_ny} first`, `footprint?${q}&from=${from}&to=${from + 1740}&tf=5&row=${symbol === 'NQ' ? 4 : 1}`) : null,
      soft(`footprint?${q}&tf=5&row=${set.row}&limit=8`), this.loadVix(from)]);
    const step = (symbol === 'NQ' ? 4 : 1) * (snap.tick || 0.25), rows = ofRows(bars);
    return { symbol, kind, session: { ...session, startMs: from * 1000 }, last: snap.last, status: snap.status, book: snap.book_top10 || {}, depth: book, now: { ny: stamp, ms: at(stamp.slice(0, 16)) * 1000 }, stamp: stamp.slice(0, 16), at: Date.now(), bars: rows, profile, levels,
      prev, before, ib30: first ? ofValue(ofFootRows(first.bars), step) : null, foot, mate: ofRows(mate), vix, big: ofPaid(ofBig(ofRows(big)), rows) };
  }
  /** VIX by the minute since `from` (Yahoo): [{ ms, price }], [] when it will not come. */
  async loadVix(from) {
    try {
      const url = `${YAHOO_CHART}${encodeURIComponent('^VIX')}?period1=${Math.floor(from) - 1800}&period2=${Math.floor(Date.now() / 1000) + 60}&interval=1m&includePrePost=true`;
      const res = await labWithin(requestUrl({ url, headers: { 'User-Agent': 'Mozilla/5.0' }, throw: false }), 8000);
      return res.status === 200 ? parseYahooChart(res.json) : [];
    } catch { return []; }
  }
  /** Today's high-impact US news from the calendar already kept: [{ time, title }] in New York time. */
  flowNews(day) {
    const cal = this.settings.calendarCache, ny = (at, o) => new Date(at).toLocaleString('en-CA', { timeZone: 'America/New_York', hourCycle: 'h23', ...o });
    return ((cal && cal.events) || []).filter((e) => e.impact === 'High' && (e.country === 'USD' || e.country === 'All') && ny(e.at, { year: 'numeric', month: '2-digit', day: '2-digit' }).slice(0, 10) === day)
      .map((e) => ({ time: ny(e.at, { hour: '2-digit', minute: '2-digit' }), title: String(e.title || '') }));
  }
  /** The joint plan for loaded flow and an options book (null for none). */
  flowPlan(d, book) { return d ? fpPlan({ ...d, profile: d.before, book, news: this.flowNews(d.stamp.slice(0, 10)) }) : null; }
  /** The flow around a trade: minute bars from an hour before its entry to half an hour after, and the large orders within 5 minutes. Past
   *  windows never change, so they are kept until Obsidian closes. */
  async loadTradeFlow(t) {
    const symbol = ofTradeSymbol(t), at = Math.floor(tradeMoments(t).inMs / 60000) * 60, key = `${symbol} ${at}`;
    this.ofTrades = this.ofTrades || new Map();
    if (this.ofTrades.has(key)) return this.ofTrades.get(key);
    const [bars, big] = await Promise.all([this.ofGet(`bars?symbol=${symbol}&from=${at - 3600}&to=${at + 1800}`), this.ofGet(`big?symbol=${symbol}&from=${at - 300}&to=${at + 300}`).catch(() => null)]);
    const got = { bars: ofRows(bars), big: ofBig(ofRows(big)) };
    if (got.bars.length && Date.now() / 1000 > at + 1920) {
      if (this.ofTrades.size >= 60) this.ofTrades.delete(this.ofTrades.keys().next().value);
      this.ofTrades.set(key, got);
    }
    return got;
  }
  /** What a trade's page needs to offer its Flow tab, or null (no key, or a market the feed does not cover). */
  tradeFlow(t) { return this.ofReady() && ofTradeSymbol(t) ? () => this.loadTradeFlow(t) : null; }
  /** The TrueVision plan a day note keeps (its `truevision` property), or null. */
  dayTvPlan(date, scope) {
    const file = this.app.vault.getAbstractFileByPath(this.dayReviewPath(date, scope));
    const fm = file instanceof TFile ? ((this.app.metadataCache.getFileCache(file) || {}).frontmatter || {}) : {};
    return fm.truevision && Array.isArray(fm.truevision.levels) ? fm.truevision : null;
  }
  /** The future's price over the ETF's at the minute of a plan's or book's spot (Yahoo's 1-minute close), or null:
   *  the levels then stay on the ETF. */
  async tvRatio(parsed) {
    const yahoo = (TV_FUTURES[parsed.ticker] || [])[1];
    if (!yahoo || !parsed.spot || !parsed.time) return null;
    const at = nyMoment(parsed.date, parsed.time);
    try {
      const url = `${YAHOO_CHART}${encodeURIComponent(yahoo)}?period1=${Math.floor(at / 1000) - 900}&period2=${Math.floor(at / 1000) + 600}&interval=1m&includePrePost=true`;
      const res = await labWithin(requestUrl({ url, headers: { 'User-Agent': 'Mozilla/5.0' }, throw: false }), 8000);
      const price = res.status === 200 ? priceAt(parseYahooChart(res.json), at) : null;
      return price ? price / parsed.spot : null;
    } catch {
      return null;
    }
  }
  /** TrueVision's live book for a ticker: every level it has now, on the future too. Returns
   *  { ...tvPlanData (ticker, future, spot, ratio, levels with strength), book, date, time, net, em, iv }. */
  async loadTvBook(ticker) {
    const opt = this.tvOpt(), q = `ticker=${encodeURIComponent(ticker)}`;
    // with an Option API key: the whole snapshot, and the ATAS answer beside it (its exposure over all expiries and the Hau levels; left out when it will not come)
    const [res, atas] = await Promise.all([this.tvGet(`${opt ? 'snapshot' : 'tv'}?${q}`), opt ? this.tvGet(`atas?${q}`).then((r) => r.json).catch(() => null) : null]);
    const json = res.json || {};
    const parsed = opt ? tvOptLevels(json) : tvBookLine(json.qo1);
    if (!parsed) throw new Error(tx('TrueVision has nothing for this yet.'));
    const deep = opt ? tvOptDeep(json, atas) : null;
    if (deep) parsed.levels = [...parsed.levels, ...deep.extra].sort((a, b) => b.k - a.k);
    const ratio = (await this.tvRatio(parsed)) || (atas && atas.fut && atas.fut.ratio > 0 ? atas.fut.ratio : null);
    const data = tvPlanData({ sent_at: opt ? parsed.sent : json.generated_at }, parsed, ratio);
    if (deep) deep.open = await this.loadTvOpen(ticker, parsed.date, parsed.time);
    if (deep && deep.drift) deep.drift.price = await this.tvDriftPrice(ticker, deep.drift.call, data.ratio);
    const book = { ...data, book: parsed.book, date: parsed.date, time: parsed.time, net: parsed.net, em: parsed.em, iv: parsed.iv, opt: deep };
    if (deep) book.first = await this.keepTvRead(book);
    return book;
  }
  /** The day's first read of a ticker, kept in the plugin's own settings: the first book at or after 09:35 New York time is saved as it was
   *  said, and once the session is over its outcome is kept too. Returns the kept read ({ ...snapshot, final }) or null. Never touches notes. */
  async keepTvRead(book) {
    try {
      if (!book.date || !book.time || book.time < '09:35' || book.time >= tvCloseAt(book.date)) return (this.settings.tvReads || {})[`${book.ticker} ${book.date}`] || null;
      const key = `${book.ticker} ${book.date}`, kept = this.settings.tvReads || {};
      let read = kept[key];
      if (!read) {
        const brief = tvBrief(book), since = tvSinceOpen(book.opt.vol, book.opt.open), leaf = tvLeaf(brief, since);
        read = tvReadSnapshot(brief, tvConfluence(brief, book, since), leaf, book);
        if (!read) return null;
        const keys = Object.keys(kept).sort();
        for (const old of keys.slice(0, Math.max(0, keys.length - 39))) delete kept[old]; // 40 days at most
        kept[key] = read;
        this.settings.tvReads = kept;
        await this.saveData(this.settings);
      }
      return read;
    } catch {
      return null;
    }
  }
  /** Writes how a kept read ended (its status once the session is over) so the days before it can be counted. */
  async closeTvRead(read, status) {
    const kept = this.settings.tvReads || {}, key = `${read.ticker} ${read.date}`;
    if (!kept[key] || kept[key].final === status) return;
    kept[key].final = status;
    this.settings.tvReads = kept;
    await this.saveData(this.settings);
  }
  /** The future's 1-minute closes over the drift rows' hours (Yahoo), for the line above them; [] when it will not come. */
  async tvDriftPrice(ticker, rows, ratio) {
    const yahoo = (TV_FUTURES[ticker] || [])[1];
    if (!yahoo || !ratio) return [];
    try {
      const url = `${YAHOO_CHART}${encodeURIComponent(yahoo)}?period1=${rows[0][0]}&period2=${rows[rows.length - 1][0] + 60}&interval=1m&includePrePost=true`;
      const res = await labWithin(requestUrl({ url, headers: { 'User-Agent': 'Mozilla/5.0' }, throw: false }), 8000);
      return res.status === 200 ? parseYahooChart(res.json).map((x) => [x.ms / 1000, x.price]) : [];
    } catch {
      return [];
    }
  }
  /** The volatility five minutes into the session, the baseline for "since the open"; kept for the day once it is in. */
  async loadTvOpen(ticker, date, time) {
    if (!date || String(time || '') < '09:40') return null;
    const key = `${ticker} ${date}`;
    this.tvOpen = this.tvOpen || {};
    if (!this.tvOpen[key]) {
      const point = await this.tvGet(`snapshot?ticker=${encodeURIComponent(ticker)}&date=${date}&minute=09:35`).then((r) => tvVolPoint(r.json)).catch(() => null);
      if (point) this.tvOpen[key] = point;
    }
    return this.tvOpen[key] || null;
  }
  /** The days the Option API keeps for a ticker: [{ date, minutes, first, last }], newest first. */
  async loadTvHistory(ticker) {
    const json = (await this.tvGet(`history?ticker=${encodeURIComponent(ticker)}`)).json || {};
    return (Array.isArray(json.days) ? json.days : []).filter((d) => d && d.gex && /^\d{4}-\d{2}-\d{2}$/.test(d.date)).reverse();
  }
  /** A past session from the Option API, one frame every `step` minutes, with the future's ratio at its first minute. */
  async loadTvReplay(ticker, date, step) {
    const json = (await this.tvGet(`replay?ticker=${encodeURIComponent(ticker)}&date=${date}&step=${step}`)).json || {};
    if (!Array.isArray(json.frames) || !json.frames.length) throw new Error(tx('TrueVision has nothing for this yet.'));
    const first = json.frames[0];
    const ratio = await this.tvRatio({ ticker, date, time: String(first.minute || '09:30'), spot: first.spot });
    return { ...json, ticker, date, ratio, future: (TV_FUTURES[ticker] || [''])[0] };
  }
  /** The TrueVision plan of a trade's day: from its account's day note, else a group's it is in, else All accounts'. */
  tradeTvPlan(trade) {
    if (!trade || !trade.date) return null;
    const account = accountName(trade);
    const scopes = [`account:${account}`, ...parseGroups(this.settings.groups).filter((g) => g.accounts.includes(account)).map((g) => `group:${g.name}`), 'all'];
    for (const scope of scopes) { const plan = this.dayTvPlan(trade.date, scope); if (plan) return plan; }
    return null;
  }
  /** Writes in a trade note's properties the plan level its entry and exit were taken at (tvEntry, tvExit, tvLevel,
   *  tvKind, tvPoints), and clears them when none is near. `plan`: the day's, when just loaded (else looked up). */
  setTvMark(fm, trade, plan) {
    const mark = tvTradeMark(trade, plan || this.tradeTvPlan(trade), LANG) || {};
    for (const key of TV_TRADE_FIELDS) { if (key in mark) fm[key] = mark[key]; else delete fm[key]; }
  }
  /** Loads TrueVision's QQQ plan into the day note: its levels on NQ (by NQ's price at the minute of the plan's spot)
   *  in the `truevision` property, and a "## TrueVision" section with the table, the pictures and the text. Only the
   *  plan written for `date` is taken. Returns what the note keeps. */
  async loadTrueVisionPlan(date, scope) {
    if (this.tvOpt()) return this.loadTrueVisionLevels(date, scope);
    const [planRes, frozen] = await Promise.all([this.tvGet('plan?ticker=QQQ'), this.tvGet('tv?ticker=QQQ&book=plan').then((r) => r.json).catch(() => null)]);
    const plan = planRes.json || {};
    const parsed = tvPlanLine(plan.plan_line);
    if (!parsed) throw new Error(tx('TrueVision has no plan yet.'));
    if (parsed.date !== date) throw new Error(tx(`TrueVision's latest plan is for ${parsed.date}.`));
    // the frozen plan book, when the plan line itself carries no levels
    if (!parsed.levels.length && frozen) parsed.levels = (tvPlanLine(frozen.qo1) || { levels: [] }).levels;
    const ratio = await this.tvRatio(parsed);
    // the plan's pictures, in the day's folder under TrueVision/ (apart from the chart slots)
    const folder = normalizePath(`${this.dayFolder(date, scope)}/TrueVision`), images = [];
    for (const id of Array.isArray(plan.images) ? plan.images : []) {
      try {
        const r = await this.tvGet(`plan/img/${encodeURIComponent(id)}?ticker=${encodeURIComponent(parsed.ticker)}`);
        const ext = extOfType(r.headers && (r.headers['content-type'] || r.headers['Content-Type'])) || 'png';
        const path = normalizePath(`${folder}/plan-${String(id).replace(/[^\w-]/g, '')}.${ext}`);
        await this.ensureFolder(folder);
        const old = this.app.vault.getAbstractFileByPath(path);
        if (old instanceof TFile) await this.app.vault.modifyBinary(old, r.arrayBuffer); else await this.app.vault.createBinary(path, r.arrayBuffer);
        images.push(path);
      } catch { /* a picture that will not come is left out */ }
    }
    return this.saveTrueVisionDay(date, scope, plan, tvPlanData(plan, parsed, ratio), images);
  }
  /** With an Option API key there is no written plan: the day note gets the day's option levels instead (the live ones
   *  for today, which before the open are the last session's close; 09:30 ET for a past day). */
  async loadTrueVisionLevels(date, scope) {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    const past = date === today ? '' : `&date=${date}`;
    const [res, now] = await Promise.all([this.tvGet(`snapshot?ticker=QQQ${past}${past ? '&minute=09:30' : ''}`), this.tvGet('atas?ticker=QQQ').then((r) => r.json).catch(() => null)]);
    const atas = tvAtasOn(now, past ? date : ''); // it always answers for now, whatever date it is asked for
    const json = res.json || {};
    const parsed = tvOptLevels(json);
    if (!parsed) throw new Error(tx('TrueVision has nothing for this yet.'));
    const deep = tvOptDeep(json, atas);
    if (deep.drift && parsed.date && parsed.time) deep.drift = tvDriftTo(deep.drift, nyMoment(parsed.date, parsed.time) / 1000); // the drift is the whole day's, the levels are 09:30's
    parsed.levels = [...parsed.levels, ...deep.extra].sort((a, b) => b.k - a.k);
    const plan = { sent_at: parsed.sent, mode_name: 'Option levels' };
    const ratio = (await this.tvRatio(parsed)) || (atas && atas.fut && atas.fut.ratio > 0 ? atas.fut.ratio : null);
    const data = tvPlanData(plan, parsed, ratio);
    // the calendar is about today, so a past day's note leaves the news out
    plan.extra = tvOptNoteMarkdown(deep, { ...data, em: parsed.em, date: parsed.date, time: parsed.time }, past ? null : (this.settings.calendarCache || {}).events);
    return this.saveTrueVisionDay(date, scope, plan, data, []);
  }
  /** Writes a loaded plan into the day note (property and section) and marks the day's trades with their levels. */
  async saveTrueVisionDay(date, scope, plan, data, images) {
    const file = await this.ensureDayNote(date, scope);
    await this.app.fileManager.processFrontMatter(file, (fm) => { fm.truevision = data; });
    await this.app.vault.process(file, (content) => {
      // a new section goes before Anticipation, with the rest of the plan
      const placed = content.includes('\n## TrueVision\n') || !content.includes('\n## Anticipation\n') ? content : content.replace('\n## Anticipation\n', '\n## TrueVision\n_—_\n\n## Anticipation\n');
      return withSection(placed, 'TrueVision', tvPlanMarkdown(plan, data, images, LANG));
    });
    // the day's trades in this view get the level they were taken at (the cache may not have the new property yet)
    const day = this.getTrades('own', true).filter((x) => x.file && x.trade.date === date);
    const inView = new Set(filterScope(day.map((x) => x.trade), this.settings.dayNotesShared ? 'all' : scope || 'all', parseGroups(this.settings.groups)));
    for (const x of day) if (inView.has(x.trade)) await this.app.fileManager.processFrontMatter(x.file, (fm) => this.setTvMark(fm, x.trade, data));
    return data;
  }
  /** Saves one answer of a day's review; the day note is created the first time something is written. */
  async writeDayAnswer(date, question, text, scope, meet = new Meeting()) {
    const path = this.dayReviewPath(date, scope);
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) {
      await this.app.vault.process(file, (content) => withSection(content, question, meet.text(daySections(content)[question], text)));
      return;
    }
    if (!String(text || '').trim()) return;
    await this.ensureFolder(this.dayBase(scope));
    await this.app.vault.create(path, withSection(dayNoteMarkdown(date, {}, this.dayOwner(scope)), question, text));
  }
  /** The dates with a day note in this view. When notes are kept per account, All accounts also marks the days
   *  written on an account or a group, so no note goes missing from the overview. */
  dayReviewDates(scope) {
    const out = new Set(this.dayNoteDates(this.dayBase(scope)));
    if (!this.settings.dayNotesShared && !dayOwnerOf(scope)) for (const o of this.dayNoteOwners()) for (const d of this.dayNoteDates(o.path)) out.add(d);
    return out;
  }
  dayNoteDates(path) {
    const folder = this.app.vault.getAbstractFileByPath(normalizePath(path));
    return folder instanceof TFolder ? folder.children.filter((f) => f instanceof TFile && /^\d{4}-\d{2}-\d{2}$/.test(f.basename)).map((f) => f.basename) : [];
  }
  /** The accounts and groups with day notes of their own: [{ kind, name, path }]. */
  dayNoteOwners() {
    const s = this.settings;
    const accounts = [...new Set([...(s.accounts || []), ...Object.keys(s.accountInfo || {}), ...this.getTrades().map((x) => x.trade.account).filter(Boolean)])];
    const groups = parseGroups(s.groups).map((g) => g.name);
    const out = [];
    for (const [kind, sub, names] of [['account', 'Accounts', accounts], ['group', 'Groups', groups]]) {
      const folder = this.app.vault.getAbstractFileByPath(normalizePath(`${s.folder}/Days/${sub}`));
      if (!(folder instanceof TFolder)) continue;
      for (const f of folder.children) if (f instanceof TFolder) out.push({ kind, name: names.find((n) => daySlug(n) === f.name) || f.name, path: f.path });
    }
    return out;
  }
  /** The accounts and groups that have their own note on `date` (offered in the All accounts view). */
  dayNotesOn(date) {
    if (this.settings.dayNotesShared) return [];
    return this.dayNoteOwners().filter((o) => this.app.vault.getAbstractFileByPath(normalizePath(`${o.path}/${date}.md`)) instanceof TFile);
  }
  /** Takes an account's own day notes (and their charts) along when the account is renamed. */
  async moveDayNotes(from, to) {
    const root = `${this.settings.folder}/Days/Accounts`;
    const oldPath = normalizePath(`${root}/${daySlug(from)}`), newPath = normalizePath(`${root}/${daySlug(to)}`);
    const folder = this.app.vault.getAbstractFileByPath(oldPath);
    if (!(folder instanceof TFolder)) return;
    if (oldPath !== newPath) {
      if (this.app.vault.getAbstractFileByPath(newPath)) { notify(`The day notes of ${from} stay in ${oldPath}: ${newPath} already exists.`); return; }
      await this.app.fileManager.renameFile(folder, newPath);
    }
    const moved = this.app.vault.getAbstractFileByPath(newPath);
    if (!(moved instanceof TFolder)) return;
    for (const f of moved.children) {
      if (!(f instanceof TFile) || f.extension !== 'md') continue;
      // the chart tables point into the folder: follow it when Obsidian did not update the links itself
      if (oldPath !== newPath) await this.app.vault.process(f, (content) => content.split(`${oldPath}/`).join(`${newPath}/`));
      await this.app.fileManager.processFrontMatter(f, (fm) => { fm.account = to; });
    }
  }
  /** Rewrites a trade note's ## Thesis or ## Notes section. */
  async writeTradeSection(file, heading, text, meet = new Meeting()) {
    await this.app.vault.process(file, (content) => withSection(content, heading, meet.text(daySections(content)[heading], text)));
  }

  /** A payout certificate as a picture in <journal folder>/Certificates, where the trophy room hangs it. */
  async saveCertificate(canvas, payout) {
    const folder = normalizePath(`${this.settings.folder}/Certificates`);
    await this.ensureFolder(folder);
    // with the account off its name stays out of the file's name too
    const pass = payout.kind === 'pass', place = vcShown(this.settings).account ? payout.account : certPlace(payout, this.settings)[0];
    const title = safeName([pass ? 'Passed' : 'Payout', place, Math.round(pass ? Number(payout.amount) || 0 : payoutReceived(payout))].filter((x) => x || x === 0).join(' '));
    let path = normalizePath(`${folder}/${payout.date} ${title}.png`);
    for (let k = 2; this.app.vault.getAbstractFileByPath(path); k++) path = normalizePath(`${folder}/${payout.date} ${title} ${k}.png`);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const file = await this.app.vault.createBinary(path, await blob.arrayBuffer());
    this.refreshViews();
    return file;
  }

  /** Records a payout taken from an account: the amount comes off the account's balance, and what you receive
   *  (after the firm's split) counts in your payouts on the dashboard and in the lobby. Returns what you receive. */
  async recordPayout(account, amount, date, split = 100) {
    const received = Math.round(amount * split) / 100;
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const payout = { id, date, account, amount, received, split };
    this.settings.payouts = [...(this.settings.payouts || []), payout];
    await this.saveData(this.settings);
    this.refreshViews();
    new CertificateModal(this.app, this, payout).open();
    return received;
  }

  /** Adds a challenge cost ({ date, account, firm, kind, amount, note }), or replaces the one with the same id.
   *  Costs count in the challenge tracker only; they never change an account's balance. Returns the saved cost. */
  async saveCost(cost) {
    const list = this.settings.costs || [];
    const next = { ...cost, id: cost.id || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` };
    this.settings.costs = list.some((c) => c.id === next.id) ? list.map((c) => (c.id === next.id ? next : c)) : [...list, next];
    await this.saveData(this.settings);
    this.refreshViews();
    return next;
  }

  async deleteCost(id) {
    this.settings.costs = (this.settings.costs || []).filter((c) => c.id !== id);
    await this.saveData(this.settings);
    this.refreshViews();
  }

  /** Writes a group (items { file, trade }) into its first note and sends the other notes to the bin; their thesis and
   *  notes are added to the first note's Notes. kind 'pyramid' (adds closed together, oldest entry first) or
   *  'partial' (one entry closed in parts, first exit first). */
  async combineTradeNotes(items, kind = 'pyramid') {
    const partial = kind === 'partial';
    const [keep, ...rest] = [...items].sort((a, b) => (partial ? byExitMoment(a.trade, b.trade) : byEntryTime(a.trade, b.trade)));
    const merged = (partial ? mergePartialExits : mergePyramid)([keep, ...rest].map((x) => x.trade));
    const extra = [];
    for (const x of rest) {
      const s = noteSections(await this.app.vault.read(x.file));
      const text = [s.thesis, s.notes].filter(Boolean).join('\n\n');
      if (text) extra.push(partial ? `From the part closed at ${x.trade.exit}:\n${text}` : `From the add at ${x.trade.time}:\n${text}`);
    }
    await this.updateTradeNote(keep.file, merged);
    await this.app.fileManager.processFrontMatter(keep.file, (fm) => {
      if (partial) fm.exits = merged.exits; else fm.entries = merged.entries;
      // the numbers of all the rows in it, so none of them is imported again
      fm.importIds = [...new Set([keep, ...rest].flatMap((x) => [x.trade.id, ...importIdsOf(this.propertiesOf(x.file))]).filter(Boolean))];
      const drawn = rest.find((x) => x.trade.chart);
      if (!fm.chart && drawn) fm.chart = drawn.trade.chart;
    });
    if (extra.length) await this.app.vault.process(keep.file, (content) => withNotesAdded(content, extra.join('\n\n')));
    for (const x of rest) await toTrash(this.app, x.file);
  }

  /** The answers of a review, with its rules and tags: `tags` is { rules: { kept, broken } or null, tagged: { setups, mistakes } or null, was }. */
  async writeReview(file, answers, { rules, tagged, was }, meet) {
    await this.saveReview(file, answers, meet);
    if (!(file instanceof TFile) || !(rules || tagged)) return;
    const listed = (x) => [].concat(x || []).map(String);
    await this.app.fileManager.processFrontMatter(file, (fm) => {
      if (rules) {
        const no = meet.list(listed(fm.rulesBroken), rules.broken, was.broken), yes = meet.list(listed(fm.rulesKept), rules.kept, was.kept).filter((r) => !no.includes(r));
        if (yes.length) fm.rulesKept = yes; else delete fm.rulesKept;
        if (no.length) fm.rulesBroken = no; else delete fm.rulesBroken;
      }
      if (tagged) { fm.setups = meet.list(setupsOf(fm), tagged.setups, was.setups); delete fm.setup; fm.mistakes = meet.list(listed(fm.mistakes), tagged.mistakes, was.mistakes); }
    });
  }
  async saveReview(file, answers, meet = new Meeting()) {
    if (!(file instanceof TFile)) return;
    const typed = answers.map((a) => `- **${a.question}** ${a.answer}`).join('\n');
    await this.app.vault.process(file, (content) => { const text = meet.text(daySections(content).Review, typed); return text === typed ? withReviewSection(content, answers) : withSection(content, 'Review', text); });
    await this.app.fileManager.processFrontMatter(file, (fm) => { fm.reviewed = true; });
  }
}

