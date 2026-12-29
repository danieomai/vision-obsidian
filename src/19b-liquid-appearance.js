
/** the settings a saved look keeps, and what undo and redo step through */
const LOOK_KEYS = ['theme', 'colorMode', 'pair', 'accent', 'accent2', 'typeStyle', 'shapeStyle', 'liquidMetal', 'metalFinish', 'metalTint', 'metalMotion', 'metalSpeed', 'metalDim', 'wallpaperDim', 'wallpaperFit', 'wallpaperPreset', 'wallpaperGrey', 'solidBackground', 'accentFinish', 'winColour', 'lossColour', 'evenColour', 'pnlTint', 'currency', 'textTone', 'textCustom', 'bgCustom', 'cardCustom', 'mutedCustom', 'lineTone', 'lineCustom', 'radiusCustom', 'borderCustom', 'densityCustom', 'uiScale', 'motionStyle', 'glassStyle', 'chipColors', 'chipsOn', 'breakEven', 'matchColours', 'buttonStyle', 'cursorStyle'];
/** a look's values, copied out of the settings */
const lookValues = (settings) => {
  const out = {};
  for (const key of LOOK_KEYS) if (settings[key] !== undefined) out[key] = settings[key];
  return out;
};
/** The default set-up: pure monochrome dark canvas, Inter / Inter Tight / Geist Mono, consistent glass blur. */
const VISION_LOOK = {
  theme: 'liquidMidnight', pair: 'auto', accent: 'auto', accentFinish: 'metallic', textTone: 'theme', lineTone: 'theme',
  typeStyle: 'system', shapeStyle: 'soft', liquidMetal: false, wallpaperPreset: 'ridge', solidBackground: '', wallpaperGrey: false,
  wallpaperDim: 55, wallpaperFit: 'fill', glassStyle: 'glass', buttonStyle: 'glass', cursorStyle: 'system', chipColors: null, winColour: '', lossColour: '', evenColour: '',
};
/** The set-up Vision comes with besides the default: Priority (locked-in live trading focus). */
const VISION_PAIR = [
  ['Vision Priority', { ...VISION_LOOK, theme: 'liquidVisionPriority', typeStyle: 'system', wallpaperPreset: '' }],
];
/** Curated themes shown in Vision's Style dialog. */
const VISION_CURATED_THEMES = ['liquidMidnight', 'liquidApplePro', 'liquidMonopo', 'liquidCursor', 'liquidTrueLab'];
const TYPE_NAMES = { system: 'Inter', mono: 'Mono' }; // three faces only: Inter (body), Inter Tight (display), Geist Mono
/** A saved lettering choice, as Vision draws it: the dropped choices ('geist', 'rounded', 'editorial') and anything unknown read as Inter. */
const typeStyleOf = (v) => (v === 'mono' ? 'mono' : 'system');
/** Appearance's tabs: the parts of Style each one holds, and what Reset to default puts back */
const APPEARANCE_TABS = [
  ['themes', 'swatch-book', 'Themes', { theme: 'auto', colorMode: 'auto' }],
  ['colours', 'palette', 'Colours', { accent: 'auto', accent2: '', accentFinish: 'metallic', textTone: 'theme', textCustom: '', bgCustom: '', cardCustom: '', mutedCustom: '', lineTone: 'theme', lineCustom: '', typeStyle: 'system', uiScale: '100' }],
  ['money', 'circle-dollar-sign', 'Money', { pair: 'auto', winColour: '', lossColour: '', evenColour: '', pnlTint: false, matchColours: false, breakEven: 0, currency: 'USD' }],
  ['build', 'pencil-ruler', 'My themes', { theme: 'liquidMidnight' }],
  ['custom', 'image', 'Custom', { liquidMetal: false, wallpaperDim: 55, wallpaperFit: 'fill', glassStyle: 'glass', radiusCustom: 'theme', borderCustom: 'theme', densityCustom: 'theme', motionStyle: 'theme', buttonStyle: 'glass' }],
];

/** Appearance: a two-pane sheet with a live preview on the left, and on the right the look's font and
 *  palette, undo / redo, Save this look, and the choices in tabs of glass cards. */
class LiquidStyleModal extends StyleModal {
  constructor(app, plugin) {
    super(app, plugin);
    this.tab = 'themes';
    this.undoStack = [];
    this.redoStack = [];
  }
  onOpen() {
    this.modalEl.addClass('tvj-ap');
    // Auto-detect active page so the secondary preview mirrors the screen the user opened Appearance from
    if (!this.previewPage) {
      const activeKey = typeof document !== 'undefined' ? (document.querySelector('.tvj-nav-item.is-active')?.dataset?.key || '') : '';
      this.previewPage = activeKey === '03' ? 'analytics' : 'journal';
    }
    this.render();
  }
  remember() {
    this.undoStack.push(lookValues(this.plugin.settings));
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.redoStack = [];
  }
  /** puts a whole look back at once (undo, redo, a saved look, Reset to default) */
  async setLook(values, keep) {
    const settings = this.plugin.settings;
    if (keep !== false) this.remember();
    Object.assign(settings, values);
    const face = values && values.theme && THEMES[values.theme] && THEMES[values.theme].face;
    if (face && this.plugin.loadFaceFonts) await this.plugin.loadFaceFonts(face);
    await this.plugin.saveData(settings);
    await this.plugin.applyWallpaper();
    smoothly(() => {
      this.plugin.applyStyle();
      this.plugin.refreshViews();
      this.keepScroll(() => this.render());
    }, 'theme');
  }
  async step(from, to) {
    if (!from.length) return;
    to.push(lookValues(this.plugin.settings));
    await this.setLook(from.pop(), false);
  }
  /** Preview helper: resolves current theme entry + every live user override so the mini preview reflects changes instantaneously. */
  previewTokens() {
    const s = this.plugin.settings;
    const t = this.draft && this.tab === 'build' ? draftEntry(this.draft) : effectiveTheme(s.theme, s.colorMode);
    const isH = (v) => /^#[0-9a-f]{6}$/i.test(String(v || ''));
    const bg = isH(s.bgCustom) ? s.bgCustom : (t ? t.bg : '#101012');
    const card = isH(s.cardCustom) ? s.cardCustom : (t ? (t.card || t.page || bg) : '#18181b');
    const text = isH(s.textCustom) && (s.textTone === 'custom' || !AP_DARK_THEMES.includes(s.theme, s.colorMode)) ? s.textCustom : (t ? t.text : '#f5f5f7');
    const muted = isH(s.mutedCustom) ? s.mutedCustom : (t ? (t.muted || '#86868b') : '#86868b');
    const accent = isH(s.accent) ? s.accent : (t ? t.accent : '#2997ff');
    const accent2 = isH(s.accent2) ? s.accent2 : accent;
    const money = t && t.up ? moneyColours(s) : null; // a theme's own pair, or the pair or colour chosen over it
    const up = isH(s.winColour) ? s.winColour : (money && money.up ? money.up : '#22c55e');
    const down = isH(s.lossColour) ? s.lossColour : (money && money.down ? money.down : '#ef4444');
    const radMap = { '0': '0px', '8': '8px', '16': '16px', '24': '24px', '28': '28px' };
    const radius = radMap[s.radiusCustom] || (s.theme === 'liquidApplePro' ? '18px' : '12px');
    const bw = s.borderCustom === 'none' ? '0px' : (['1', '1.5', '2'].includes(s.borderCustom) ? `${s.borderCustom}px` : '1px');
    const border = isH(s.lineCustom) && s.lineTone === 'custom' ? s.lineCustom : (t && t.border ? t.border : 'rgba(128,128,128,0.22)');
    return { t, bg, card, text, muted, accent, accent2, up, down, radius, bw, border, tint: !!s.pnlTint };
  }
  /** Live miniature of the selected page (`dashboard`, `journal`, `analytics`, `share`). */
  renderPagePreview(host, pageOverride) {
    host.empty();
    const page = pageOverride || this.previewPage || 'dashboard';
    const tk = this.previewTokens();
    const styleStr = `--pv-bg:${tk.bg};--pv-card:${tk.card};--pv-text:${tk.text};--pv-muted:${tk.muted};--pv-accent:${tk.accent};--pv-on-accent:${contrastInk(tk.accent)};--pv-accent2:${tk.accent2};--pv-up:${tk.up};--pv-down:${tk.down};--pv-rad:${tk.radius};--pv-bw:${tk.bw};--pv-border:${tk.border};`;
    const box = host.createDiv({ cls: `tvj-ap-pvbox is-${page}${tk.tint ? ' is-tinted' : ''}`, attr: { style: styleStr, 'data-theme-id': this.plugin.settings.theme || 'auto' } });

    if (page === 'share') {
      const fin = (this.plugin.settings.visionCard || {}).finish || 'native';
      const finBar = box.createDiv({ cls: 'tvj-ap-pvseg is-fin' });
      for (const [id, lbl] of [['native', vbSay('Theme', 'Gốc')], ['monopo', 'monopo'], ['studio', vbSay('Print', 'In')]]) {
        const fb = finBar.createEl('button', { cls: `tvj-ap-pvseg-btn${fin === id ? ' is-on' : ''}`, text: lbl });
        fb.addEventListener('click', () => {
          this.plugin.settings.visionCard = { ...(this.plugin.settings.visionCard || {}), finish: id };
          this.plugin.saveData(this.plugin.settings);
          this.keepScroll(() => this.render());
        });
      }
      const c = box.createEl('canvas', { cls: 'tvj-ap-pvcanvas', attr: { width: 540, height: 540 } });
      const sample = {
        label: 'DAY', title: '2026-12-19', count: 5, winRate: 80, total: 1482.5,
        best: { symbol: 'MNQ' }, bestValue: 645.8,
        equity: [0, 210, 145, 590, 836.7, 1482.5], rules: 100, useR: false, message: 'Clean session execution.',
      };
      if (typeof drawVisionPeriodCard === 'function') {
        try {
          drawVisionPeriodCard(c, sample, {
            w: 540, h: 540, skin: 'auto', card: 'full', finish: fin, settings: this.plugin.settings,
          });
        } catch { /* fallback quietly if canvas blocked */ }
      }
      return;
    }

    // Mini chrome bar
    const bar = box.createDiv({ cls: 'tvj-ap-pvbar' });
    brandMark(bar, 'tvj-ap-pvbrand', this.plugin.settings.theme || 'liquidMidnight');
    const tabs = bar.createDiv({ cls: 'tvj-ap-pvtabs' });
    for (const [id, lbl] of [['dashboard', 'Dash'], ['journal', 'Log'], ['analytics', 'Stats']]) {
      tabs.createSpan({ cls: `tvj-ap-pvtab${id === page ? ' is-on' : ''}`, text: lbl });
    }

    if (page === 'dashboard') {
      const hero = box.createDiv({ cls: 'tvj-ap-pvcard is-hero' });
      hero.createDiv({ cls: 'tvj-ap-pvk', text: tx('Total P&L') });
      hero.createDiv({ cls: 'tvj-ap-pvfig is-up', text: '+$21,860.14' });
      const pills = hero.createDiv({ cls: 'tvj-ap-pvpills' });
      pills.createSpan({ cls: 'tvj-ap-pvpill is-accent', text: `+ ${tx('New trade')}` });
      pills.createSpan({ cls: 'tvj-ap-pvpill', text: vbSay('57% WR', '57% Thắng') });
      const grid = box.createDiv({ cls: 'tvj-ap-pvgrid' });
      for (const [k, v, cls] of [[tx('Avg RR'), '1.99R', ''], [tx('PF'), '1.91', ''], [tx('Max DD'), '−$3,246', 'is-down']]) {
        const mc = grid.createDiv({ cls: 'tvj-ap-pvcard' });
        mc.createDiv({ cls: 'tvj-ap-pvk', text: k });
        mc.createDiv({ cls: `tvj-ap-pvmv ${cls}`, text: v });
      }
    } else if (page === 'journal') {
      const rows = [
        ['MNQ', 'Long', '+$645.80', 'is-up'],
        ['XAUUSD', 'Short', '−$247.50', 'is-down'],
        ['EURUSD', 'Long', '+$328.00', 'is-up'],
        ['ES', 'Short', '+$515.80', 'is-up'],
      ];
      for (const [sym, dir, pnl, cls] of rows) {
        const r = box.createDiv({ cls: `tvj-ap-pvrow ${cls}` });
        const rl = r.createDiv({ cls: 'tvj-ap-pvrow-l' });
        rl.createSpan({ cls: 'tvj-ap-pvsym', text: sym });
        rl.createSpan({ cls: 'tvj-ap-pvdir', text: dir });
        r.createSpan({ cls: `tvj-ap-pvpnl ${cls}`, text: pnl });
      }
    } else {
      const ch = box.createDiv({ cls: 'tvj-ap-pvcard' });
      ch.createDiv({ cls: 'tvj-ap-pvk', text: tx('Cumulative P&L') });
      const svg = ch.createSvg('svg', { attr: { viewBox: '0 0 220 74', class: 'tvj-ap-pvsvg' } });
      svg.createSvg('path', { attr: { d: 'M0 64 L32 54 L58 60 L92 38 L124 44 L158 22 L190 26 L220 8', fill: 'none', stroke: tk.accent, 'stroke-width': '2.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } });
      const pair = box.createDiv({ cls: 'tvj-ap-pvgrid is-2' });
      for (const [k, v, cls] of [['Win', '+$9,534', 'is-up'], ['Loss', '−$721', 'is-down']]) {
        const mc = pair.createDiv({ cls: `tvj-ap-pvcard ${cls}` });
        mc.createDiv({ cls: 'tvj-ap-pvk', text: k });
        mc.createDiv({ cls: `tvj-ap-pvmv ${cls}`, text: v });
      }
    }
  }
  /** A live miniature of the current Vision journal: unboxed nav around VISION, thin hero figure, and a quiet hairline trade row. */
  miniDashboard(parent) {
    const host = parent.createDiv({ cls: 'tvj-ap-previewhost' });
    this.renderPagePreview(host);
    return host;
  }
  /** A live miniature of the Session & Trade Gate panel. */
  miniSession(parent) {
    const win = parent.createDiv({ cls: 'tvj-ap-mini tvj-ap-mini-ses' });
    const top = win.createDiv({ cls: 'tvj-ap-mini-row' });
    top.createSpan({ cls: 'tvj-ap-mini-eyebrow', text: tx('Live') });
    top.createSpan({ cls: 'tvj-ap-mini-meta', text: `NY ${'09:30–12:00'}` });
    const gate = win.createDiv({ cls: 'tvj-ap-mini-gate' });
    gate.createDiv({ cls: 'tvj-ap-mini-eyebrow', text: tx('Trade Gate') });
    gate.createDiv({ cls: 'tvj-ap-mini-q', text: tx('Is this one of your named setups?') });
    const btns = gate.createDiv({ cls: 'tvj-ap-mini-acts' });
    btns.createSpan({ cls: 'tvj-ap-mini-btn', text: tx('Yes') });
    btns.createSpan({ cls: 'tvj-ap-mini-btn is-quiet', text: tx('No') });
    return win;
  }
  render() {
    const { contentEl } = this;
    const settings = this.plugin.settings;
    contentEl.empty();
    contentEl.addClass('tvj-ap-sheet');
    const left = contentEl.createDiv({ cls: 'tvj-ap-left' });
    left.createDiv({ cls: 'tvj-ap-eyebrow', text: this.draft && this.tab === 'build' ? tx('Your theme, live') : vbSay('Live preview', 'Xem trước trực tiếp') });
    const stack = left.createDiv({ cls: 'tvj-ap-pvstack' });
    // Slot 1: Dashboard pinned so hero P&L, buttons & stat tiles are always visible
    const dashSlot = stack.createDiv({ cls: 'tvj-ap-pvslot' });
    dashSlot.createDiv({ cls: 'tvj-ap-pvslot-label', text: tx('Dashboard') });
    this.renderPagePreview(dashSlot.createDiv({ cls: 'tvj-ap-previewhost' }), 'dashboard');
    // Slot 2: Switchable secondary tab (Log / Stats / Share / Sheet)
    const secPage = ['journal', 'analytics', 'share', 'sheet'].includes(this.previewPage) ? this.previewPage : 'journal';
    const secSlot = stack.createDiv({ cls: 'tvj-ap-pvslot' });
    const pvSeg = secSlot.createDiv({ cls: 'tvj-ap-pvseg' });
    for (const [id, lbl] of [['journal', vbSay('Log', 'Nhật')], ['analytics', vbSay('Stats', 'Số')], ['share', vbSay('Share', 'Thẻ')], ['sheet', vbSay('Sheet', 'Màu')]]) {
      const b = pvSeg.createEl('button', { cls: `tvj-ap-pvseg-btn${secPage === id ? ' is-on' : ''}`, text: lbl });
      b.addEventListener('click', () => { this.previewPage = id; this.keepScroll(() => this.render()); });
    }
    if (secPage === 'sheet') {
      this.themeSheet(secSlot.createDiv({ cls: 'tvj-ap-previewhost' }), this.draft && this.tab === 'build' ? draftEntry(this.draft) : effectiveTheme(settings.theme, settings.colorMode));
    } else {
      this.renderPagePreview(secSlot.createDiv({ cls: 'tvj-ap-previewhost' }), secPage);
    }
    const tk = this.previewTokens();
    const swRow = left.createDiv({ cls: 'tvj-ap-pvsw' });
    for (const [lbl, col] of [['BG', tk.bg], ['Card', tk.card], ['Accent', tk.accent], ['Win', tk.up], ['Loss', tk.down]]) {
      const s = swRow.createDiv({ cls: 'tvj-ap-pvsw-it', attr: { title: `${lbl} ${col}` } });
      s.createSpan({ cls: 'tvj-ap-pvsw-dot', attr: { style: `background:${col}` } });
      s.createSpan({ cls: 'tvj-ap-pvsw-lbl', text: lbl });
    }

    const right = contentEl.createDiv({ cls: 'tvj-ap-right' });
    const head = right.createDiv({ cls: 'tvj-ap-head' });
    const type = typeStyleOf(settings.typeStyle);
    const font = head.createDiv({ cls: 'tvj-ap-font' });
    font.createDiv({ cls: 'tvj-ap-aa', text: 'Aa' });
    font.createDiv({ cls: 'tvj-ap-font-name', text: tx(TYPE_NAMES[type] || 'System') });
    // the look's palette as a fan of cards, each with its colour's code
    const FAN_FALLBACK = { '--tvj-bg': '--background-primary', '--tvj-text': '--text-normal', '--tvj-accent': '--interactive-accent' };
    const fan = head.createDiv({ cls: 'tvj-ap-fan' });
    const css = window.getComputedStyle(document.body);
    for (const [name, v] of [['Background', '--tvj-bg'], ['Text', '--tvj-text'], ['Accent', '--tvj-accent'], ['Win', '--tvj-up'], ['Loss', '--tvj-down']]) {
      const value = (css.getPropertyValue(v) || css.getPropertyValue(FAN_FALLBACK[v] || v) || '').trim();
      // the theme's own colours (not Obsidian's); the code is in the tooltip, not printed in 7px on a card half covered by the next
      fan.createDiv({ cls: 'tvj-ap-fan-card', attr: { title: value ? `${tx(name)} ${value.toUpperCase()}` : tx(name), 'aria-label': tx(name), style: `--chip: var(${v}, var(${FAN_FALLBACK[v] || v}))` } });
    }
    const tabNow = APPEARANCE_TABS.find(([id]) => id === this.tab) || APPEARANCE_TABS[0];
    const theme = themeOf(settings.theme);
    const titles = head.createDiv({ cls: 'tvj-ap-titles' });
    titles.createDiv({ cls: 'tvj-ap-title', text: tx(tabNow[2]) });
    titles.createDiv({ cls: 'tvj-ap-sub', text: [theme ? theme.label : tx('Auto'), tx(TYPE_NAMES[type] || 'System'), tx(settings.shapeStyle === 'compact' ? 'Compact' : settings.shapeStyle === 'pill' ? 'Pill' : 'Soft')].join(' · ') });
    const tools = head.createDiv({ cls: 'tvj-ap-tools' });
    const tool = (icon, label, run, off) => {
      const b = tools.createEl('button', { cls: 'tvj-ap-tool', attr: { 'aria-label': tx(label), title: tx(label) } });
      setIcon(b, icon);
      if (off) b.disabled = true;
      b.addEventListener('click', run);
      return b;
    };
    tool('undo-2', 'Undo', () => this.step(this.undoStack, this.redoStack), !this.undoStack.length);
    tool('redo-2', 'Redo', () => this.step(this.redoStack, this.undoStack), !this.redoStack.length);
    const save = tools.createEl('button', { cls: 'tvj-ap-save', text: tx('Save this look') });
    save.addEventListener('click', () => {
      new TextPromptModal(this.app, tx('Name this look'), '', async (name) => {
        name = String(name || '').trim();
        if (!name) return;
        settings.savedLooks = (settings.savedLooks || []).filter((x) => x.name !== name).concat([{ name, values: lookValues(settings) }]);
        await this.plugin.saveData(settings);
        this.tab = 'themes';
        this.keepScroll(() => this.render());
      }).open();
    });

    const tabs = right.createDiv({ cls: 'tvj-ap-tabs' });
    for (const [id, icon, label] of APPEARANCE_TABS) {
      const b = tabs.createEl('button', { cls: `tvj-ap-tabbtn${id === tabNow[0] ? ' is-on' : ''}` });
      setIcon(b.createSpan({ cls: 'tvj-ap-tabicon' }), icon);
      b.createSpan({ text: tx(label) });
      b.addEventListener('click', () => { this.tab = id; if (id !== 'build') this.draft = null; this.render(); });
    }
    const pane = right.createDiv({ cls: 'tvj-ap-pane' });
    const card = (title, hint) => {
      const c = pane.createDiv({ cls: 'tvj-ap-card' });
      if (title) c.createDiv({ cls: 'tvj-ap-card-title', text: tx(title) });
      if (hint) c.createDiv({ cls: 'tvj-ap-card-hint', text: tx(hint) });
      return c;
    };

    if (tabNow[0] === 'themes') {
      // Adaptive light / dark mode: follow Obsidian automatically, or force Light or Dark
      const curMode = colorModeOf(settings.colorMode);
      const obsNow = obsidianScheme();
      const modeHint = curMode === 'auto'
        ? `${tx('Following Obsidian')}${obsNow ? ` · ${tx(obsNow === 'light' ? 'Light' : 'Dark')}` : ''}`
        : curMode === 'light' ? tx('Always light') : tx('Always dark');
      const modeCard = card('Color mode', modeHint);
      vkSwitch(modeCard, [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(([id, label]) => [id, tx(label)]), curMode, (id) => this.set({ colorMode: id }), { role: 'tablist', cls: 'tvj-ap-sub-seg' });
      // the two set-ups Vision comes with, in one click
      const vision = card('Vision', 'The default Vision look, plus Priority for locked-in live trading.');
      const visionRow = vision.createDiv({ cls: 'tvj-ap-looks tvj-ap-looks-3' });
      for (const [name, look] of [['Vision', VISION_LOOK], ...VISION_PAIR]) {
        const row = visionRow.createDiv({ cls: 'tvj-ap-look' }), t = effectiveTheme(look.theme, curMode);
        row.createSpan({ cls: 'tvj-ap-look-chip', attr: { style: `background: ${t.bg}; border-color: ${t.accent}` } });
        const meta = row.createDiv({ cls: 'tvj-ap-look-meta' });
        meta.createSpan({ cls: 'tvj-ap-look-name', text: name });
        if (name === 'Vision Priority') meta.createDiv({ cls: 'tvj-ap-look-note', text: tx('Focused trading mode: Session bar and Trade Gate only.') });
        const inUse = settings.theme === look.theme && (look.wallpaperPreset === '' ? !settings.wallpaperPreset : true);
        row.createEl('button', { cls: 'tvj-ap-pill', text: tx(inUse ? 'In use' : 'Use') }).addEventListener('click', () => this.setLook({ ...look }));
      }
      const tiles = card('Theme', 'The colours of every page and frame.').createDiv({ cls: 'tvj-ap-themes' });
      const tile = (id, label, t) => {
        const b = tiles.createEl('button', { cls: `tvj-ap-theme${settings.theme === id ? ' is-on' : ''}` });
        const mock = b.createDiv({ cls: 'tvj-ap-theme-mock' });
        if (t) mock.setAttr('style', `--m-bg: ${t.bg}; --m-card: ${t.page || t.card}; --m-text: ${t.text}; --m-accent: ${t.accent}; --m-on-accent: ${readableOn(t.accent)}; --m-border: ${t.border}`);
        else mock.addClass('is-auto');
        const page = mock.createDiv({ cls: 'tvj-ap-theme-page', attr: t && t.edition ? { 'data-edition': t.edition, 'data-theme-id': id, 'data-scheme': t.scheme } : { 'data-theme-id': id } });
        page.createSpan({ cls: 'tvj-ap-theme-aa', text: 'Aa', attr: t && t.face ? { 'data-face': t.face } : {} });
        page.createSpan({ cls: 'tvj-ap-theme-btn', text: tx('New trade') });
        if (settings.theme === id) setIcon(mock.createSpan({ cls: 'tvj-ap-check' }), 'check');
        const nameRow = b.createDiv({ cls: 'tvj-ap-theme-name', text: tx(label) });
        if (t && t.edition && EDITION_LABELS[t.edition]) nameRow.createSpan({ cls: 'tvj-ap-theme-edition', text: tx(EDITION_LABELS[t.edition]) });
        if (t && t.about) b.createDiv({ cls: 'tvj-ap-theme-about', text: tx(t.about) });
        b.addEventListener('click', () => edThemeSwitchLoader(id, b, async () => {
          const face = THEMES[id] && THEMES[id].face;
          if (face && this.plugin.loadFaceFonts) await this.plugin.loadFaceFonts(face);
          await edThemeFlood(b, () => this.pick('theme', id));
        }));
      };
      tile('auto', 'Auto (Obsidian)');
      for (const id of VISION_CURATED_THEMES) if (THEMES[id]) tile(id, THEMES[id].label, effectiveTheme(id, curMode));
      const yours = card('Your looks', 'Save the look you have now, and come back to it in one click.');
      const list = yours.createDiv({ cls: 'tvj-ap-looks' });
      for (const look of settings.savedLooks || []) {
        const row = list.createDiv({ cls: 'tvj-ap-look' });
        const t = themeOf(look.values.theme);
        row.createSpan({ cls: 'tvj-ap-look-chip', attr: { style: `background: ${t ? t.bg : 'var(--background-primary)'}; border-color: ${t ? t.accent : 'var(--interactive-accent)'}` } });
        row.createSpan({ cls: 'tvj-ap-look-name', text: look.name });
        row.createEl('button', { cls: 'tvj-ap-pill', text: tx('Use') }).addEventListener('click', () => this.setLook(look.values));
        const del = row.createEl('button', { cls: 'tvj-ap-tool', attr: { 'aria-label': tx('Remove') } });
        setIcon(del, 'trash-2');
        del.addEventListener('click', async () => {
          settings.savedLooks = (settings.savedLooks || []).filter((x) => x !== look);
          await this.plugin.saveData(settings);
          this.keepScroll(() => this.render());
        });
      }
      if (!(settings.savedLooks || []).length) list.createDiv({ cls: 'tvj-muted', text: tx('No saved looks yet. Save this look keeps the one you have now.') });
    } else if (tabNow[0] === 'build') {
      this.apBuild(pane, card);
    } else if (tabNow[0] === 'colours') {
      // Accent | Surfaces | Text | Font
      const cNow = ['accent', 'surfaces', 'text', 'font'].includes(this.csub) ? this.csub : 'accent';
      vkSwitch(pane, [['accent', 'Accent'], ['surfaces', 'Surfaces'], ['text', 'Text'], ['font', 'Font']].map(([id, label]) => [id, tx(label)]), cNow, (id) => { this.csub = id; this.keepScroll(() => this.render()); }, { role: 'tablist', cls: 'tvj-ap-sub-seg' });
      if (cNow === 'accent') this.apAccent(card());
      else if (cNow === 'surfaces') this.apSurfaces(card());
      else if (cNow === 'text') this.apText(card());
      else {
        // the fonts, each shown as it draws a figure
        const fonts = card('Font', 'How words and figures are lettered.').createDiv({ cls: 'tvj-ap-fonts' });
        for (const [value, label] of Object.entries(TYPE_NAMES)) {
          const b = fonts.createEl('button', { cls: `tvj-ap-fontbtn is-${value}${type === value ? ' is-on' : ''}` });
          b.createDiv({ cls: 'tvj-ap-fontbtn-aa', text: 'Aa' });
          b.createDiv({ cls: 'tvj-ap-fontbtn-fig tvj-up', text: '+$4,320' });
          b.createDiv({ cls: 'tvj-ap-fontbtn-name', text: tx(label) });
          b.addEventListener('click', () => this.pick('typeStyle', value));
        }
        this.apScale(card());
        this.buildStyle(card(), 'language');
      }
    } else if (tabNow[0] === 'money') {
      // Currency | Colours | Limits: one short card group at a time, like Custom
      const mNow = ['currency', 'colours', 'limits'].includes(this.msub) ? this.msub : 'currency';
      vkSwitch(pane, [['currency', 'Currency'], ['colours', 'Colours'], ['limits', 'Limits']].map(([id, label]) => [id, tx(label)]), mNow, (id) => { this.msub = id; this.keepScroll(() => this.render()); }, { role: 'tablist', cls: 'tvj-ap-sub-seg' });
      if (mNow === 'currency') this.apCurrency(card('', ''));
      else if (mNow === 'colours') {
        // Full customizable P&L colours + curated pairs + card tint toggle
        this.apMoneyColours(card('Money colours', ''));
        this.apPnlPresets(card());
        this.apBreakEven(card());
      } else {
        this.apGuardrails(card());
        const hide = card('Hide P&L', 'Blurs every amount of money, on every page, until you show it again.');
        hide.createEl('button', { cls: `tvj-ap-pill${settings.hideMoney ? ' is-on' : ''}`, text: tx(settings.hideMoney ? 'Show P&L' : 'Hide P&L') }).addEventListener('click', async () => {
          await this.plugin.toggleHideMoney();
          this.keepScroll(() => this.render());
        });
      }
    } else {
      // Background | Glass (+ Layout & Feel inside Glass)
      const subNow = ['colour', 'picture', 'shader', 'glass'].includes(this.sub) ? this.sub : 'colour';
      vkSwitch(pane, [['colour', 'Colour'], ['picture', 'Picture'], ['shader', 'Shader'], ['glass', 'Glass']].map(([id, label]) => [id, tx(label)]), subNow, (id) => { this.sub = id; this.keepScroll(() => this.render()); }, { role: 'tablist', cls: 'tvj-ap-sub-seg' });
      if (subNow === 'glass') { this.apGlass(card()); this.apLayout(card()); }
      else this.buildStyle(card(), `wp-${subNow}`);
    }

    const foot = pane.createDiv({ cls: 'tvj-ap-foot' });
    foot.createSpan({ text: `${theme ? theme.label : tx('Auto')} ${tx('theme')}` });
    foot.createEl('button', { cls: 'tvj-ap-reset', text: tx('Reset to default') }).addEventListener('click', () => this.setLook(tabNow[3]));
  }
}

/** The More sheet on a narrow window: the screens and actions that don't fit the bottom bar, one row each */
class LiquidMoreModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }
  onOpen() {
    this.modalEl.addClass('tvj-lq-more');
    const { contentEl } = this;
    contentEl.createDiv({ cls: 'tvj-lq-more-title', text: tx('More') });
    const list = contentEl.createDiv({ cls: 'tvj-lq-more-list' });
    const plugin = this.plugin;
    const pending = plugin.getTrades(null, true).filter((x) => !x.trade.reviewed).length;
    const row = (icon, label, hint, run) => {
      const b = list.createEl('button', { cls: 'tvj-lq-more-row' });
      setIcon(b.createSpan({ cls: 'tvj-lq-more-icon' }), icon);
      b.createSpan({ cls: 'tvj-lq-more-name', text: tx(label) });
      b.createSpan({ cls: 'tvj-lq-more-hint', text: hint });
      setIcon(b.createSpan({ cls: 'tvj-lq-more-chev' }), 'chevron-right');
      b.addEventListener('click', () => { this.close(); run(); });
    };
    row('clipboard-check', 'Review', pending ? `${pending} ${tx('to review')}` : tx('All reviewed'), () => new PendingTradeSuggest(this.app, plugin).open());
    row('calendar-days', 'Day review', tx('Today'), () => new DayReviewModal(this.app, plugin, isoDay(new Date()), plugin.todayScope()).open());
    const wrToday = typeof wrappedToday === 'function' ? wrappedToday(plugin.settings.importZoneTo) : '';
    const wrappedMon = typeof wrappedLatestMonth === 'function' ? wrappedLatestMonth(plugin.getTrades().map((x) => x.trade), wrToday) : '';
    row('sparkles', 'Vision Wrapped', wrappedMon ? wrappedMonthLabel(wrappedMon, wrToday) : '', () => { if (typeof openVisionWrapped === 'function') openVisionWrapped(plugin); });
    row('activity', 'TrueVision', vbSay('Options, flow', 'Quyền chọn, flow'), () => plugin.openView(TV_VIEW_TYPE));
    row('wallet', 'Accounts', '', () => plugin.openView(ACCOUNTS_VIEW_TYPE));
    row('shield-alert', 'Risk circuit breaker', tx(plugin.settings.breaker && plugin.settings.breaker.on ? 'On' : 'Off'), () => new BreakerSettingsModal(this.app, plugin).open());
    row('git-fork', 'Strategy', '', () => plugin.openView(LOGIC_VIEW_TYPE));
    row('book-open', 'Study', '', () => plugin.openView(LESSONS_VIEW_TYPE));
    row('download', 'Import', '', () => new ImportCsvModal(this.app, plugin).open());
    row('music', 'Music', plugin.nowPlaying ? plugin.nowPlaying.title || '' : '', () => plugin.openView(MUSIC_VIEW_TYPE));
    row('palette', 'Appearance', '', () => plugin.openStyle());
    row('settings', 'Settings', '', () => plugin.openSettings());
    // the phone toolbar is hidden on Vision's screens: this is the way back to your notes
    if (this.app.isMobile) row('file-text', 'Open a note', '', () => this.app.commands.executeCommandById('switcher:open'));
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** The risk circuit breaker's settings: losses in a row, a daily loss limit,
 *  and whether demo accounts count. Saved as settings.breaker. */
class BreakerSettingsModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }
  rules() {
    const s = this.plugin.settings;
    s.breaker = { on: false, streak: 0, dailyLoss: 0, demo: false, ...(s.breaker || {}) };
    return s.breaker;
  }
  async save() {
    await this.plugin.saveData(this.plugin.settings);
  }
  onOpen() {
    this.modalEl.addClass('tvj-breaker-set');
    this.render();
  }
  render() {
    const { contentEl } = this;
    const r = this.rules();
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Risk circuit breaker', undefined, 'Risk circuit breaker');
    contentEl.createEl('p', { cls: 'tvj-muted', text: tx('A forced break after too many losses in a row or too much lost today.') });
    new Setting(contentEl).setName(tx('Turn on the circuit breaker')).setDesc(tx('A 5-minute break screen opens when a limit is hit.'))
      .addToggle((t) => t.setValue(!!r.on).onChange(async (v) => { r.on = v; await this.save(); }));
    new Setting(contentEl).setName(tx('Also in demo accounts')).setDesc(tx('Off: practise and backtest in demo with no limits. Live accounts keep them all.'))
      .addToggle((t) => t.setValue(!!r.demo).onChange(async (v) => { r.demo = v; await this.save(); }));
    contentEl.createEl('p', { cls: 'tvj-muted tvj-breaker-note', text: tx('A trade copied to several accounts counts once, and the daily loss is one account’s.') });
    contentEl.createDiv({ cls: 'tvj-style-label', text: tx('Losses in a row') });
    const chips = contentEl.createDiv({ cls: 'tvj-breaker-chips' });
    for (let n = 0; n <= 8; n++) {
      const b = chips.createEl('button', { cls: 'tvj-breaker-chip', text: n ? String(n) : tx('Off') });
      b.toggleClass('is-on', (Math.round(Number(r.streak)) || 0) === n);
      b.addEventListener('click', async () => { r.streak = n; await this.save(); this.keepScroll(() => this.render()); });
    }
    contentEl.createDiv({ cls: 'tvj-style-label', text: tx('Daily loss limit') });
    new Setting(contentEl).setName(tx('Loss today, in $')).setDesc(tx('Empty: only losses in a row count.'))
      .addText((c) => {
        c.inputEl.inputMode = 'decimal';
        c.setPlaceholder('500').setValue(r.dailyLoss ? String(r.dailyLoss) : '').onChange(async (v) => {
          const n = Math.abs(Number(String(v).replace(/[$,\s-]/g, '')));
          r.dailyLoss = Number.isFinite(n) ? n : 0;
          await this.save();
        });
      });
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** The break screen: covers the window with a 5-minute countdown that cannot be closed before it ends.
 *  The end time is saved, so restarting Obsidian does not cut the break short. */
class BreakerModal extends ThemedModal {
  constructor(app, plugin, trip) {
    super(app);
    this.plugin = plugin;
    this.trip = trip;
    this.done = false;
  }
  close() {
    if (this.done) super.close();
  }
  onOpen() {
    this.modalEl.addClass('tvj-breaker');
    this.containerEl.addClass('tvj-breaker-wrap');
    const { contentEl } = this;
    const t = this.trip;
    const until = Number(this.plugin.settings.breakerUntil) || Date.now() + 5 * 60000;
    setIcon(contentEl.createDiv({ cls: 'tvj-breaker-icon' }), 'octagon-pause');
    contentEl.createDiv({ cls: 'tvj-breaker-title', text: tx('Take a break') });
    contentEl.createDiv({ cls: 'tvj-breaker-why', text: t.why === 'daily'
      ? `${tx('Today’s loss reached your limit')}: ${money(-t.loss)}`
      : `${t.streak} ${tx(t.streak === 1 ? 'loss in a row' : 'losses in a row')}` });
    const clock = contentEl.createDiv({ cls: 'tvj-breaker-clock' });
    contentEl.createDiv({ cls: 'tvj-breaker-tip', text: tx('Step away from the screen. Breathe, drink some water, and read your rules before the next trade.') });
    const btn = contentEl.createEl('button', { cls: 'tvj-breaker-ok', text: tx('I’m ready') });
    btn.disabled = true;
    btn.addEventListener('click', () => { if (this.done) this.close(); });
    const tick = () => {
      const left = Math.max(0, until - Date.now());
      const sec = Math.ceil(left / 1000);
      clock.setText(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
      if (!left) { this.done = true; btn.disabled = false; window.clearInterval(this.timer); }
    };
    tick();
    this.timer = window.setInterval(tick, 250);
  }
  async onClose() {
    window.clearInterval(this.timer);
    this.contentEl.empty();
    this.plugin.settings.breakerUntil = 0;
    await this.plugin.saveData(this.plugin.settings);
  }
}
