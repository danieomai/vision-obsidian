// ---------- Appearance: the colour sheet (a rich live preview) and the "My themes" builder ----------
//
// The sheet on the left of Appearance draws one theme's colours on a miniature page: frame, page, cards, text levels,
// chips, buttons, a chart, a table. It sets its own --p-* variables from the theme it is given, so it can show a draft
// that is not applied yet. The "My themes" tab builds themes saved in settings.customThemes (see registerCustomThemes).

/** the paints a sheet shows, from a THEMES-style entry; null (Auto) reads what Obsidian and Vision resolve now */
function sheetPaints(t, css) {
  const read = (name, fallback) => ((css && css.getPropertyValue(name)) || '').trim() || fallback;
  const p = t ? { bg: t.bg, page: t.page || t.bg, card: t.card, border: t.border, text: t.text, muted: t.muted, faint: t.faint || mixHex(t.muted, t.bg, 0.3), accent: t.accent }
    : { bg: read('--tvj-bg', '#000000'), page: read('--tvj-bg', '#0a0a0a'), card: read('--tvj-card', '#141414'), border: read('--tvj-border', '#262626'), text: read('--tvj-text', '#f5f5f7'), muted: read('--tvj-muted', '#a3a3a3'), faint: read('--tvj-faint', '#858585'), accent: read('--tvj-accent', '#f5f5f7') };
  for (const k of Object.keys(p)) if (!isHexColour(p[k])) p[k] = '#808080';
  p.onAccent = readableOn(p.accent);
  // money: the theme's own wins and losses when they are set, else the text tones (Vision's money is black and white until a pair is picked)
  const up = read('--tvj-up', ''), down = read('--tvj-down', '');
  p.up = isHexColour(up) ? up : p.text;
  p.down = isHexColour(down) ? down : p.muted;
  return p;
}
/** the inline style that gives a sheet its paints */
const sheetStyle = (p) => `--p-bg:${p.bg};--p-page:${p.page};--p-card:${p.card};--p-border:${p.border};--p-text:${p.text};--p-muted:${p.muted};--p-faint:${p.faint};--p-accent:${p.accent};--p-on-accent:${p.onAccent};--p-up:${p.up};--p-down:${p.down}`;
/** a new id for a custom theme that no other one has */
const newCustomId = (list) => { let id; do id = Math.random().toString(36).slice(2, 8); while ((list || []).some((c) => c.id === id)); return id; };

/** The colour sheet. `data-p` on each part names the paints it uses, so hovering a colour in the builder can outline them. */
LiquidStyleModal.prototype.themeSheet = function themeSheet(parent, t) {
  const p = sheetPaints(t, window.getComputedStyle(document.body));
  const root = parent.createDiv({ cls: 'tvj-ps', attr: { style: sheetStyle(p), 'data-hl': '' } });
  const part = (el, paints) => { el.setAttr('data-p', paints); return el; };
  const nav = part(root.createDiv({ cls: 'tvj-ps-nav' }), 'bg');
  nav.createSpan({ cls: 'tvj-ps-tab is-on', text: tx('Dashboard') });
  brandMark(nav, 'tvj-ps-brand', this.plugin.settings.theme || 'liquidMidnight');
  nav.createSpan({ cls: 'tvj-ps-tab', text: tx('Journal') });
  const page = part(root.createDiv({ cls: 'tvj-ps-page' }), 'page');
  const hero = part(page.createDiv({ cls: 'tvj-ps-card' }), 'card border');
  part(hero.createDiv({ cls: 'tvj-ps-eyebrow', text: tx('Net P&L') }), 'faint');
  const figs = hero.createDiv({ cls: 'tvj-ps-figs' });
  part(figs.createSpan({ cls: 'tvj-ps-figure', text: '+$4,320' }), 'text');
  part(figs.createSpan({ cls: 'tvj-ps-loss', text: '−$1,180' }), 'muted');
  const chips = hero.createDiv({ cls: 'tvj-ps-chips' });
  part(chips.createSpan({ cls: 'tvj-ps-chip is-accent', text: tx('Long') }), 'accent');
  part(chips.createSpan({ cls: 'tvj-ps-chip', text: 'A+' }), 'border text');
  part(chips.createSpan({ cls: 'tvj-ps-chip is-quiet', text: tx('Reviewed') }), 'muted border');
  // a chart: grid in the border colour, the equity line in the accent, bars in the money tones
  const chart = part(page.createDiv({ cls: 'tvj-ps-card tvj-ps-chart' }), 'card border');
  part(chart.createDiv({ cls: 'tvj-ps-eyebrow', text: tx('Equity line') }), 'faint');
  const svg = chart.createSvg('svg', { attr: { viewBox: '0 0 200 56', preserveAspectRatio: 'none', 'aria-hidden': 'true' } });
  for (const y of [14, 28, 42]) svg.createSvg('line', { attr: { x1: 0, x2: 200, y1: y, y2: y, class: 'tvj-ps-grid' } });
  svg.createSvg('polyline', { attr: { points: '0,46 25,40 50,43 75,30 100,33 125,22 150,26 175,12 200,8', class: 'tvj-ps-line' } });
  [[8, 10, 'up'], [38, 6, 'down'], [68, 14, 'up'], [98, 8, 'down'], [128, 12, 'up'], [158, 5, 'up'], [188, 7, 'down']].forEach(([x, h, k]) => svg.createSvg('rect', { attr: { x, y: 56 - h, width: 8, height: h, class: `tvj-ps-bar is-${k}` } }));
  // text levels
  const levels = part(page.createDiv({ cls: 'tvj-ps-card tvj-ps-levels' }), 'card border');
  part(levels.createDiv({ cls: 'tvj-ps-t1', text: tx('Main text') }), 'text');
  part(levels.createDiv({ cls: 'tvj-ps-t2', text: tx('Labels and hints') }), 'muted');
  part(levels.createDiv({ cls: 'tvj-ps-t3', text: tx('Quiet captions') }), 'faint');
  // a table: hairline rows
  const table = part(page.createDiv({ cls: 'tvj-ps-table' }), 'border');
  const head = table.createDiv({ cls: 'tvj-ps-tr is-head' });
  for (const h of ['Symbol', 'Side', 'P&L']) part(head.createSpan({ text: tx(h) }), 'faint');
  for (const [sym, side, pnl, k] of [['MNQ', 'Long', '+$1,171', 'up'], ['ES', 'Short', '−$402', 'down']]) {
    const row = table.createDiv({ cls: 'tvj-ps-tr' });
    part(row.createSpan({ cls: 'tvj-ps-sym', text: sym }), 'text');
    part(row.createSpan({ text: tx(side) }), 'muted');
    part(row.createSpan({ cls: `tvj-ps-pnl is-${k}`, text: pnl }), 'text muted');
  }
  // buttons
  const btns = page.createDiv({ cls: 'tvj-ps-btns' });
  part(btns.createSpan({ cls: 'tvj-ps-btn is-main', text: tx('New trade') }), 'accent');
  part(btns.createSpan({ cls: 'tvj-ps-btn', text: tx('Save') }), 'card border text');
  part(btns.createSpan({ cls: 'tvj-ps-btn is-ghost', text: tx('Cancel') }), 'text border');
  // the paints, named
  const legend = root.createDiv({ cls: 'tvj-ps-legend' });
  for (const [k, label] of [['bg', 'Background'], ['page', 'Page'], ['card', 'Surface'], ['text', 'Text'], ['accent', 'Accent']]) {
    const s = legend.createSpan({ cls: 'tvj-ps-key' });
    s.createSpan({ cls: 'tvj-ps-dot', attr: { style: `background:${p[k]}` } });
    s.createSpan({ text: tx(label) });
  }
  return root;
};

/** the builder's colour rows: key, label, what it paints */
const CUSTOM_ROWS = [['bg', 'Background', 'The frame behind the page.'], ['page', 'Page', 'The page of every screen.'], ['card', 'Surface', 'Cards, glass and panels.'], ['border', 'Lines', 'Borders and dividers.'], ['text', 'Text', 'Main text and figures.'], ['muted', 'Muted text', 'Labels and hints.'], ['accent', 'Accent', 'Buttons, chips and highlights.']];

/** a draft's colours as a theme the sheet can draw */
const draftEntry = (d) => customThemeEntry(cleanCustomTheme(d));

/** the "My themes" tab: your themes in a list, and one editor with a live preview */
LiquidStyleModal.prototype.apBuild = function apBuild(pane, card) {
  const settings = this.plugin.settings;
  const mine = () => settings.customThemes || (settings.customThemes = []);
  const saveAll = async () => { settings.customThemes = registerCustomThemes(settings.customThemes); await this.plugin.saveData(settings); };
  if (!this.draft) {
    const list = card('My themes', 'Build a theme from your own colours, then use it anywhere in Vision.');
    const rows = list.createDiv({ cls: 'tvj-ap-looks' });
    for (const c of mine()) {
      const id = CUSTOM_PREFIX + c.id, row = rows.createDiv({ cls: 'tvj-ap-look' });
      row.createSpan({ cls: 'tvj-ap-look-chip', attr: { style: `background: ${c.bg}; border-color: ${c.accent}` } });
      row.createSpan({ cls: 'tvj-ap-look-name', text: c.name || tx('My theme') });
      row.createEl('button', { cls: 'tvj-ap-pill', text: tx(settings.theme === id ? 'In use' : 'Use') }).addEventListener('click', () => this.pick('theme', id));
      row.createEl('button', { cls: 'tvj-ap-pill', text: tx('Edit') }).addEventListener('click', () => { this.draft = { ...c }; this.keepScroll(() => this.render()); });
      const del = row.createEl('button', { cls: 'tvj-ap-tool', attr: { 'aria-label': tx('Delete'), title: tx('Delete') } });
      setIcon(del, 'trash-2');
      del.addEventListener('click', async () => {
        settings.customThemes = mine().filter((x) => x.id !== c.id);
        const wasUsed = settings.theme === id;
        await saveAll();
        if (wasUsed) await this.pick('theme', 'liquidMidnight');
        else this.keepScroll(() => this.render());
      });
    }
    if (!mine().length) rows.createDiv({ cls: 'tvj-muted', text: tx('You have no themes of your own yet.') });
    list.createEl('button', { cls: 'tvj-ap-pill is-on tvj-ap-newtheme', text: tx('New theme') }).addEventListener('click', () => {
      this.draft = cleanCustomTheme({ id: newCustomId(mine()), name: '', scheme: THEMES[settings.theme] && themeScheme(THEMES[settings.theme]) === 'light' ? 'light' : 'dark' });
      this.draft.isNew = true;
      this.keepScroll(() => this.render());
    });
    return;
  }
  const d = this.draft;
  const ed = card('Build your own theme', 'Change a colour and the preview on the left shows what it paints. Hover a colour to outline its parts.');
  const nameRow = ed.createDiv({ cls: 'tvj-ap-build-name' });
  nameRow.createDiv({ cls: 'tvj-ap-build-label', text: tx('Name') });
  const nameIn = nameRow.createEl('input', { cls: 'tvj-prompt', attr: { type: 'text', placeholder: tx('My theme'), maxlength: '40', 'aria-label': tx('Name') } });
  nameIn.value = d.name || '';
  nameIn.addEventListener('input', () => { d.name = nameIn.value; });
  // start from: a blank dark or light palette, or any theme you can pick
  const startRow = ed.createDiv({ cls: 'tvj-ap-build-name' });
  startRow.createDiv({ cls: 'tvj-ap-build-label', text: tx('Start from') });
  const sel = startRow.createEl('select', { cls: 'dropdown', attr: { 'aria-label': tx('Start from') } });
  sel.createEl('option', { text: tx('Choose…'), value: '' });
  for (const [id, label] of [['dark', tx('Blank dark')], ['light', tx('Blank light')]].concat(VISION_CURATED_THEMES.filter((k) => THEMES[k]).map((k) => [k, tx(THEMES[k].label)]))) sel.createEl('option', { text: label, value: id });
  const note = ed.createDiv({ cls: 'tvj-ap-card-hint tvj-ap-build-warn' });
  const sheetHost = this.contentEl.querySelector('.tvj-ap-previewhost');
  const repaint = () => {
    const p = sheetPaints(draftEntry(d), window.getComputedStyle(document.body));
    const root = sheetHost && sheetHost.querySelector('.tvj-ps');
    if (root) root.setAttribute('style', sheetStyle(p));
    const ratio = contrastRatio(d.text, d.bg);
    note.setText(ratio < 4.5 || contrastRatio(d.text, d.card) < 4.5 ? tx('Text is hard to read on these surfaces: pick a lighter or darker text colour.') : '');
    note.toggleClass('is-bad', !!note.textContent);
  };
  const inputs = {};
  const setScheme = (scheme) => { d.scheme = scheme; };
  vkSwitch(ed, [['dark', tx('Dark')], ['light', tx('Light')]], d.scheme === 'light' ? 'light' : 'dark', (id) => {
    if (id === d.scheme) return;
    // a new scheme brings text that reads on it, when the colours you have no longer do
    setScheme(id);
    if (hexLight(d.text) > hexLight(d.bg) !== (id === 'dark')) { const base = CUSTOM_THEME_START[id]; Object.assign(d, { bg: base.bg, page: base.page, card: base.card, border: base.border, text: base.text, muted: base.muted }); }
    this.keepScroll(() => this.render());
  }, { role: 'tablist', cls: 'tvj-ap-sub-seg' });
  sel.addEventListener('change', () => {
    const v = sel.value;
    if (!v) return;
    const src = v === 'dark' || v === 'light' ? CUSTOM_THEME_START[v] : THEMES[v];
    Object.assign(d, { scheme: v === 'dark' || v === 'light' ? v : themeScheme(src) });
    for (const k of CUSTOM_THEME_PARTS) d[k] = k === 'page' ? src.page || src.bg : src[k];
    this.keepScroll(() => this.render());
  });
  const grid = ed.createDiv({ cls: 'tvj-ap-build-grid' });
  for (const [key, label, hint] of CUSTOM_ROWS) {
    const row = grid.createDiv({ cls: 'tvj-ap-build-row' });
    const input = row.createEl('input', { attr: { type: 'color', value: d[key], 'aria-label': tx(label) } });
    const meta = row.createDiv({ cls: 'tvj-ap-build-meta' });
    meta.createDiv({ cls: 'tvj-ap-build-label', text: tx(label) });
    meta.createDiv({ cls: 'tvj-ap-card-hint', text: tx(hint) });
    const code = row.createSpan({ cls: 'tvj-ap-build-code', text: d[key].toUpperCase() });
    inputs[key] = input;
    input.addEventListener('input', () => { d[key] = input.value; code.setText(input.value.toUpperCase()); repaint(); });
    const light = (on) => { const root = sheetHost && sheetHost.querySelector('.tvj-ps'); if (root) root.setAttribute('data-hl', on ? key : ''); };
    for (const ev of ['mouseenter', 'focusin']) row.addEventListener(ev, () => light(true));
    for (const ev of ['mouseleave', 'focusout']) row.addEventListener(ev, () => light(false));
  }
  repaint();
  const foot = ed.createDiv({ cls: 'tvj-options tvj-ap-build-foot' });
  foot.createEl('button', { text: tx('Cancel') }).addEventListener('click', () => { this.draft = null; this.keepScroll(() => this.render()); });
  foot.createEl('button', { text: tx('Save theme'), cls: 'mod-cta' }).addEventListener('click', async () => {
    const clean = cleanCustomTheme(d);
    if (!clean.name) clean.name = tx('My theme');
    const rest = mine().filter((x) => x.id !== clean.id);
    const at = mine().findIndex((x) => x.id === clean.id);
    rest.splice(at < 0 ? rest.length : at, 0, clean);
    settings.customThemes = rest;
    await saveAll();
    this.draft = null;
    await this.pick('theme', CUSTOM_PREFIX + clean.id); // saving uses it; also re-applies the colours when you edited the one in use
  });
};
