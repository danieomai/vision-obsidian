// ---------- style: themes, win/loss colours, accent ----------
//
// 'auto' everywhere means "follow the Obsidian theme". Anything else is written onto <body> as --tvj-* values
// (see styles.css); nothing outside this plugin's screens and dialogs reads those variables.

const THEMES = {
  // Vision themes: canonical Vision + 3 curated theme worlds (plus legacy themes kept for saved configs)
  liquidMidnight: { scheme: 'dark', edition: 'telemetry', label: 'Vision', about: 'The original Vision. Pure black, quiet high contrast.', bg: '#000000', page: '#0a0a0a', card: '#141414', border: '#262626', text: '#f5f5f7', muted: '#a3a3a3', faint: '#858585', accent: '#f5f5f7' },
  liquidApplePro: { scheme: 'dark', edition: 'atelier', flat: true, face: 'applepro', label: 'Vision Pro Ultra Max', about: 'Large rounded cards on black or light grey, with blue buttons.', bg: '#000000', page: '#0e0e0e', card: '#1d1d1f', border: 'rgba(255,255,255,0.12)', text: '#f5f5f7', muted: '#a1a1a6', faint: '#8e8e93', accent: '#2997ff', up: '#a7aaff', down: '#f0813a' },
  liquidMonopo: { scheme: 'dark', edition: 'editorial', flat: true, face: 'monopo', label: 'monopo', about: 'Quiet and spacious, with one still glass ball on the Dashboard.', bg: '#010101', page: '#050505', card: '#0b0b0c', border: 'rgba(255,255,255,0.14)', text: '#f7f7f5', muted: '#a6a6ab', faint: '#86868c', accent: '#d4a55d', up: '#efd9a0', down: '#d9799a' },
  liquidCursor: { scheme: 'light', edition: 'editorial', flat: true, face: 'cursor', label: 'Cursor', about: 'Like a notebook: warm tones, thin lines, coloured tags, orange links.', bg: '#f7f7f4', page: '#f7f7f4', card: '#f2f1ed', border: 'rgba(38,37,30,0.14)', text: '#26251e', muted: '#5e5d58', faint: '#696863', accent: '#c23d00', up: '#11458c', down: '#a02c48' },
  liquidTrueLab: { scheme: 'dark', edition: 'editorial', flat: true, face: 'truelab', label: 'trueLAB', about: 'Your curve drawn through a thousand coin-flip runs. Black, white, one typeface, dots.', bg: '#0d0d0d', page: '#0d0d0d', card: '#161616', border: 'rgba(241,242,243,0.12)', text: '#f1f2f3', muted: '#a3a6ab', faint: '#8b8e94', accent: '#f1f2f3', up: '#a3c0f5', down: '#dd8a55' },
  liquidVisionPriority: { scheme: 'dark', edition: 'atelier', face: 'priority', paint: 'priority', label: 'Vision Priority', about: 'Black card, champagne gold.', bg: '#080706', page: '#0f0d0a', card: '#18140e', border: '#42351d', text: '#f5eddc', muted: '#c8b896', faint: '#a39372', accent: '#dcb86e' },
};
/** Themes that are gone: [the theme a saved choice becomes, the light or dark it always showed ('' = it followed the Color mode), the ids]. */
const REMOVED_THEMES = new Map([
  ['liquidVisionPriority', 'dark', 'gold amber liquidSand liquidEspresso liquidTangerine'],
  ['liquidMidnight', 'dark', 'dark midnight terminal mono liquidZagato liquidAgera liquidLagoon liquidSignal liquidDusk liquidAcid liquidTerminal liquidCobalt'],
  ['liquidCursor', 'light', 'ivory liquidEditorial liquidHermes liquidPlatinum liquidVisionDay liquidLight'],
  ['liquidApplePro', 'light', 'light lavender breeze rose liquidOcean liquidTiffany liquidSilver liquidSky liquidSlate liquidZagatoLight liquidBubblegum'],
  ['liquidApplePro', '', 'liquidHyer liquidSlush liquidMidnightPro'],
  ['liquidTrueLab', '', 'liquidTeenage'],
  ['liquidMidnight', '', 'liquidOrigin liquidOnyx liquidVisionNight'],
].flatMap(([to, scheme, ids]) => ids.split(' ').map((id) => [id, { to, scheme }])));
/** The Monkeytype palettes ('mt:<name>') that were light; every other one was dark. */
const REMOVED_LIGHT_MT = '9009 beach blueberry_light breeze cafe camping cheesecake desert_oasis dino dmg dollar dualshot evil_eye fleuriste froyo fruit_chew fundamentals godspeed gruvbox_light hanok iceberg_light iv_clover lavender lil_dragon lilac_mist macroblank magic_girl milkshake mizu modern_dolch_light modern_ink mr_sleeves ms_cupcakes nord_light olive paper pastel peaches rainbow_trail repose_light retro rose_pine_dawn serika sewing_tin_light shoko slambook snes soaring_skies solarized_light tangerine taro terrazzo tiramisu vesper_light witch_girl'.split(' ');
/** Where a removed theme's saved id goes, as { to, scheme }; null for any other id. */
function removedTheme(id) {
  const name = String(id || '');
  if (name.startsWith('mt:')) return REMOVED_LIGHT_MT.includes(name.slice(3)) ? { to: 'liquidApplePro', scheme: 'light' } : { to: 'liquidMidnight', scheme: 'dark' };
  return REMOVED_THEMES.get(name) || null;
}
/** A saved theme id that means something: a removed theme's goes where the table says, any other unknown one (a deleted custom theme) to Vision. */
function themeIdOrFallback(id) {
  if (!id || id === 'auto' || Object.keys(THEMES).includes(id)) return id;
  return (removedTheme(id) || { to: 'liquidMidnight' }).to;
}
/** Moves a saved choice of a removed theme (the settings, or a saved look's values) to the theme that took its place. One that was
 *  always light or always dark stays so, unless the person set the Color mode themselves. */
function settleTheme(values) {
  const gone = removedTheme(values.theme);
  if (gone && gone.scheme && colorModeOf(values.colorMode) === 'auto') values.colorMode = gone.scheme;
  if (values.theme) values.theme = themeIdOrFallback(values.theme);
  if (values.pair === 'theme') values.pair = 'auto'; // "From theme" was the Monkeytype palettes' own pair
  return values;
}
/** Every place the settings keep a theme's name, brought up to date: the person's own themes first (they join THEMES), the theme in use,
 *  the saved looks and the milestone cards' style. */
function settleSavedThemes(settings) {
  settings.customThemes = registerCustomThemes(settings.customThemes);
  settleTheme(settings);
  for (const look of Array.isArray(settings.savedLooks) ? settings.savedLooks : []) if (look && look.values) settleTheme(look.values);
  settings.achStyle = achStyleOf(settings.achStyle);
}
/** Custom themes people build in Appearance (settings.customThemes): each is { id, name, scheme, bg, page, card, border, text, muted, accent }.
 *  They live in THEMES as 'custom-<id>', so every place that reads a theme by id finds them. */
const CUSTOM_PREFIX = 'custom-';
const isHexColour = (v) => /^#[0-9a-f]{6}$/i.test(String(v || ''));
const CUSTOM_THEME_PARTS = ['bg', 'page', 'card', 'border', 'text', 'muted', 'accent'];
const CUSTOM_THEME_START = { dark: { bg: '#000000', page: '#0a0a0a', card: '#141414', border: '#262626', text: '#f5f5f7', muted: '#a3a3a3', accent: '#f5f5f7' }, light: { bg: '#e9e9ec', page: '#f4f4f6', card: '#ffffff', border: '#d6d6db', text: '#111113', muted: '#55555c', accent: '#2f5bd8' } };
/** a clean custom theme record: unknown or broken colours take the starting palette's, the scheme is dark or light */
function cleanCustomTheme(c) {
  const scheme = c && c.scheme === 'light' ? 'light' : 'dark';
  const base = CUSTOM_THEME_START[scheme];
  const out = { id: String((c && c.id) || '').replace(/[^a-z0-9]/gi, '').slice(0, 24), name: String((c && c.name) || '').trim().slice(0, 40), scheme };
  for (const k of CUSTOM_THEME_PARTS) out[k] = isHexColour(c && c[k]) ? String(c[k]).toLowerCase() : base[k];
  return out;
}
/** the THEMES entry for a custom theme (faint text is worked out from muted text and the background) */
const customThemeEntry = (c) => ({ scheme: c.scheme, edition: 'atelier', flat: true, custom: true, label: c.name || 'My theme', about: 'Your own colours.', bg: c.bg, page: c.page, card: c.card, border: c.border, text: c.text, muted: c.muted, faint: mixHex(c.muted, c.bg, 0.3), accent: c.accent });
/** puts the saved custom themes into THEMES (and takes out ones that were deleted); returns the cleaned list */
function registerCustomThemes(list) {
  for (const k of Object.keys(THEMES)) if (k.startsWith(CUSTOM_PREFIX)) delete THEMES[k];
  const seen = new Set(), out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const c = cleanCustomTheme(raw);
    if (!c.id || seen.has(c.id)) continue;
    seen.add(c.id);
    THEMES[CUSTOM_PREFIX + c.id] = customThemeEntry(c);
    out.push(c);
  }
  return out;
}
const hexLight = (h) => (0.2126 * parseInt(h.slice(1, 3), 16) + 0.7152 * parseInt(h.slice(3, 5), 16) + 0.0722 * parseInt(h.slice(5, 7), 16)) / 255;
/** WCAG contrast ratio of two #rrggbb colours (1 = none, 21 = black on white). */
function contrastRatio(a, b) {
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
/** `color`, moved toward `toward` in small steps until it reads on `bg` at `ratio` (unchanged when it already does).
 *  When even `toward` is too close to the background, it goes on toward black or white, whichever stands out more. */
function readableTone(color, bg, toward, ratio) {
  let out = color;
  for (let t = 0.1; t <= 1.001 && contrastRatio(out, bg) < ratio; t += 0.1) out = mixHex(color, toward, t);
  const pole = contrastRatio('#000000', bg) > contrastRatio('#ffffff', bg) ? '#000000' : '#ffffff';
  const from = out;
  for (let t = 0.1; t <= 1.001 && contrastRatio(out, bg) < ratio; t += 0.1) out = mixHex(from, pole, t);
  return out;
}
/** Opposite-polarity palettes for the curated Vision themes, so each adapts cleanly to Light and Dark mode. */
const THEME_MODES = {
  liquidMidnight: { light: { scheme: 'light', bg: '#ffffff', page: '#f6f6f7', card: '#f0f0f2', border: '#dcdcde', text: '#0a0a0c', muted: '#52525b', faint: '#5e5e67', accent: '#0a0a0c' } },
  liquidApplePro: { light: { scheme: 'light', bg: '#f5f5f7', page: '#fbfbfd', card: '#ffffff', border: 'rgba(29,29,31,0.12)', text: '#1d1d1f', muted: '#515154', faint: '#636368', accent: '#0066cc', up: '#4936b6', down: '#b03602' } },
  liquidMonopo: { light: { scheme: 'light', bg: '#f8f8f6', page: '#fcfcfb', card: '#ffffff', border: 'rgba(10,10,12,0.14)', text: '#0a0a0c', muted: '#56565c', faint: '#6b6b73', accent: '#1b1b1f', up: '#584600', down: '#9d3a67' } },
  liquidCursor: { dark: { scheme: 'dark', bg: '#14120b', page: '#19160e', card: '#211d13', border: 'rgba(237,236,236,0.12)', text: '#edecec', muted: '#b0ada2', faint: '#969388', accent: '#ff7a45', up: '#8bb9fd', down: '#ed7c94' } },
  liquidTrueLab: { light: { scheme: 'light', bg: '#fcfcfc', page: '#fcfcfc', card: '#f6f7f8', border: 'rgba(13,13,13,0.1)', text: '#0d0d0d', muted: '#5c6066', faint: '#6a6e74', accent: '#0d0d0d', up: '#2d416d', down: '#982b08' } },
};
/** Normalized color mode setting: 'auto' (follow Obsidian), 'light', or 'dark'. */
const colorModeOf = (v) => (v === 'light' || v === 'dark' ? v : 'auto');
/** Obsidian's active light/dark scheme from <body>, or null outside a browser DOM. */
function obsidianScheme() {
  const list = typeof document !== 'undefined' && document.body && document.body.classList;
  if (!list || typeof list.contains !== 'function') return null;
  if (list.contains('theme-light')) return 'light';
  if (list.contains('theme-dark')) return 'dark';
  return null;
}
/** Target scheme for a theme under `mode` ('auto' | 'light' | 'dark'). Falls back to the theme's own scheme when no DOM exists. */
function resolveColorScheme(mode, theme, obsScheme = obsidianScheme()) {
  const m = colorModeOf(mode);
  if (m === 'light' || m === 'dark') return m;
  if (obsScheme === 'light' || obsScheme === 'dark') return obsScheme;
  return theme ? themeScheme(theme) : null;
}
/** Returns `theme` adapted to the active color mode when a counterpart palette exists in THEME_MODES. */
function effectiveTheme(idOrTheme, mode = 'auto', obsScheme = obsidianScheme()) {
  const isId = typeof idOrTheme === 'string';
  const id = isId ? idOrTheme : '';
  const base = isId ? themeOf(id) : idOrTheme;
  if (!base) return null;
  const want = resolveColorScheme(mode, base, obsScheme);
  const alt = id && THEME_MODES[id] && want && THEME_MODES[id][want];
  return alt ? { ...base, ...alt } : base;
}
/** The theme a settings.theme id stands for, or null for "auto". */
const themeOf = (id) => THEMES[id] || null;
/** 'dark' (light text on dark surfaces) or 'light' (dark text on light ones): a theme owns its scheme, whatever
 *  Obsidian's own light or dark mode is. null for "auto", which follows Obsidian. */
const themeScheme = (theme) => (theme ? theme.scheme || (hexLight(theme.text) > hexLight(theme.bg) ? 'dark' : 'light') : null);
// win / loss colour pairs
const PAIRS = {
  green: { label: 'Green / Red', up: '#22c55e', down: '#ef4444' },
  cyan: { label: 'Cyan / Red', up: '#22d3ee', down: '#ef4444' },
  teal: { label: 'Teal / Rose', up: '#14b8a6', down: '#f43f5e' },
  indigo: { label: 'Indigo / Amber', up: '#818cf8', down: '#fbbf24' },
  mint: { label: 'Mint / Pink', up: '#34d399', down: '#fb7185' },
  lavender: { label: 'Lavender / Orange', up: '#a78bfa', down: '#fb923c' },
  sky: { label: 'Sky / Magenta', up: '#38bdf8', down: '#e879f9' },
  lime: { label: 'Lime / Rose', up: '#a3e635', down: '#f43f5e' },
  mono: { label: 'White / Grey', up: '#e5e5e5', down: '#737373' },
};
/** The music keys' glyphs, each a list of [path, drawn as a line?] on a 24-unit square. */
const MUSIC_GLYPHS = {
  previous: [['M11.5 6v12L3 12zM21 6v12l-8.5-6z']],
  next: [['M12.5 6v12L21 12zM3 6v12l8.5-6z']],
  play: [['M7 4.5v15L19.5 12z']],
  pause: [['M6.5 5h4v14h-4zM13.5 5h4v14h-4z']],
  quiet: [['M7 9.5v5h3.5l4.5 4v-13l-4.5 4z']],
  loud: [['M3 9.5v5h3.5l4.5 4v-13l-4.5 4z'], ['M14.5 9a4.2 4.2 0 0 1 0 6', true], ['M17 6.5a8 8 0 0 1 0 11', true]],
};
/** How much of the theme's own colour is laid over the background picture, in percent. */
/** The bundled backgrounds that ship (each also as -grey). Photos from Unsplash. scripts/build.sh (WALL_SHIP) leaves every
 *  other picture in plugin/art/wall out of Vision's build; to bring one back, add it here and to WALL_SHIP. Kept in the repo,
 *  not shipped: porsche, knight (personal pictures, not for publishing). */
const WALL_PRESETS = [
  { key: 'ridge', name: 'Ridge', tone: 'dark' },
  { key: 'umbra', name: 'Umbra', tone: 'dark' },
  { key: 'ebony', name: 'Ebony', tone: 'dark' },
  { key: 'mound', name: 'Mound', tone: 'dark' },
  { key: 'slope', name: 'Slope', tone: 'dark' },
  { key: 'summit', name: 'Summit', tone: 'light' },
  { key: 'bleach', name: 'Bleach', tone: 'light' },
  { key: 'pine', name: 'Pine', tone: 'light' },
  { key: 'chalk', name: 'Chalk', tone: 'light' },
  { key: 'veil', name: 'Veil', tone: 'light' },
];
/** The background a saved choice stands for: '' (none, or your own picture) stays '', one that no longer ships falls back to Ridge. */
function wallPresetKey(key) { return !key ? '' : WALL_PRESETS.some((w) => w.key === key) ? key : 'ridge'; }
/** The backgrounds are their own download (an Obsidian store install carries no pictures): this folder at the top of the vault,
 *  unzipped from the page below. A copy inside the plugin (art/wall, a build installed from source) comes first. */
const WALL_FOLDER = 'Vision Backgrounds';
const WALL_DOWNLOAD_URL = 'https://github.com/danieomai/vision-obsidian/releases/tag/backgrounds';
const WALLPAPER_DIMS = [[0, 'Original'], [30, 'Bright'], [55, 'Balanced'], [75, 'Dim'], [88, 'Faint']];
/** How strongly the theme's colour washes over the background, in %: 0 is the picture as it is. */
const wallDim = (settings) => (settings.wallpaperDim == null ? 55 : settings.wallpaperDim);
const STYLE_VARS = ['bg', 'card', 'border', 'text', 'muted', 'faint', 'accent', 'on-accent', 'up', 'down', 'even', 'flip-up', 'flip-down', 'flip-even', 'warn', 'blue'];

/** Black or white, whichever reads better on `hex`. */
function readableOn(hex) {
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#0b0b0c' : '#ffffff';
}

/** Black or white, whichever reads better on `hex` (readableOn keeps white on mid blues, as Apple's own buttons do; tiny text needs the better one). */
function contrastInk(hex) {
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#0b0b0c' : '#ffffff';
}

/** How much the journal moves: 'full'; 'light', fewer and cheaper effects (Settings → Motion, or by itself on a phone
 *  or tablet, for its battery, and on a computer with 4 cores or fewer, or 4 GB of memory or less); or 'still' when
 *  the user or system asks for reduced motion. The plugin keeps its body classes in step (see applyStyle). */
let MOTION_CHOICE = 'auto';
const onPhone = () => { const list = typeof document !== 'undefined' && document.body && document.body.classList; return !!(list && typeof list.contains === 'function' && list.contains('is-mobile')); };
const slowComputer = () => onPhone() || (typeof navigator !== 'undefined' && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4));
/** True while the plugin is on: its mark is on <body>. A dialog left open when the plugin is turned off outlives it,
 *  without its styles, so what moves or asks from inside one looks here first. */
const lookOn = () => typeof document !== 'undefined' && !!document.body && !!document.body.getAttribute && document.body.getAttribute('data-tvj-look') === 'liquid';
function motionLevel() {
  if (MOTION_CHOICE === 'reduced') return 'still';
  if (MOTION_CHOICE === 'full' || MOTION_CHOICE === 'light') return MOTION_CHOICE;
  if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'still';
  return slowComputer() ? 'light' : 'full';
}

/** Plays the screen's entrance once (cards rise in, bars grow); later re-renders stay still. Inside a cross-fade
 *  (see smoothly) the cards stay put: the fade is already the motion, and two at once would feel heavy. */
function playEnter(el) {
  if (motionLevel() !== 'full') return; // light: a screen is simply there
  // the pieces carry their own entrances (CSS, on creation): a wrapper class that is taken away later would
  // restart them, so this only makes sure the screen is not held still
  el.classList.remove('tvj-soft');
}

/** Segmented controls beyond the screen switcher and tabs: their chosen option glides too (see markGlides). */
const GLIDE_ROWS = '.tvj-seg, .tvj-pills, .tvj-stage-tabs, .tvj-plan-tabs, .tvj-import-switch';
const GLIDE_ON = ':scope > :is(.is-active, .is-on, [aria-pressed="true"]):not(.tvj-glide)';
/** Gives every segmented control in `doc` a pill under its chosen option, wearing that option's own fill, and names
 *  the pill and the labels after the control's labels, so a change glides the pill within the same control (and
 *  never across to a different one) while the labels stay on top. */
function markGlides(doc) {
  const seen = {};
  for (const row of doc.querySelectorAll(GLIDE_ROWS)) {
    const on = row.querySelector(GLIDE_ON);
    if (!on) continue;
    const labels = [...row.children].filter((c) => !c.classList.contains('tvj-glide'));
    let h = 5381;
    for (const ch of labels.map((c) => c.textContent).join('|')) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
    seen[h] = (seen[h] || 0) + 1;
    const key = `tvj-g${h.toString(36)}${seen[h] > 1 ? `-${seen[h]}` : ''}`;
    let pill = row.querySelector(':scope > .tvj-glide');
    if (!pill) {
      const look = getComputedStyle(on);
      pill = doc.createElement('span');
      pill.className = 'tvj-glide tvj-glide-auto';
      pill.setAttribute('aria-hidden', 'true');
      pill.style.background = look.backgroundColor;
      pill.style.borderRadius = look.borderRadius;
      pill.style.boxShadow = look.boxShadow;
      row.prepend(pill);
      row.classList.add('tvj-glides');
    }
    pill.style.viewTransitionName = key;
    labels.forEach((c, i) => { c.style.viewTransitionName = `${key}-${i}`; c.classList.add('tvj-vt-label'); });
  }
}

/** What was pressed last, and when (the plugin keeps it, see onload): a tab change knows which tab row it came from. */
let TVJ_PRESS = null;
let tvjMoveId = 0;
/** Runs `update` (it redraws a screen) as one soft change instead of a blink: the old screen fades away, the new one
 *  floats up a few pixels, the header holds still and the chosen tab's pill glides to its new place. `kind`: 'tab'
 *  keeps a screen's own tabs still, 'swap' is a plain cross-fade for small changes (a month in a calendar),
 *  'dialog' eases a dialog to its new size as the change dissolves in, 'dialog-view' moves a dialog to another
 *  step (the old fades away, the new floats up), 'theme' cross-fades the whole window to a new look. Without the browser's view transitions, or when
 *  the system asks for less motion, it simply runs `update`. */
/** #rrggbb part way (amount 0-1) towards another #rrggbb */
const mixHex = (hex, other, amount) => {
  const a = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
  const b = [1, 3, 5].map((k) => parseInt(other.slice(k, k + 2), 16));
  return `#${a.map((v, k) => Math.round(v + (b[k] - v) * amount).toString(16).padStart(2, '0')).join('')}`;
};

/** The colour of the wash that dims the wallpaper behind a screen (the same mix the screen's own background uses), as a resolved colour. */
function wallpaperVeil(doc) {
  const probe = doc.createElement('div');
  // tvj-dashboard: so the theme's variables resolve as they do on a screen
  probe.className = `tvj-dashboard tvj-probe tvj-probe-veil${doc.body.classList.contains('tvj-metal') && doc.body.classList.contains('tvj-wallvideo') ? ' is-soft' : ''}`;
  doc.body.appendChild(probe);
  const color = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return color && color !== 'rgba(0, 0, 0, 0)' ? color : '';
}

/** Redraws a screen for an in-page control (a month arrow, a unit, a switch) without the entrance animation and
 *  without losing the scroll place: nothing flies in again, only what changed is different. */
function softRender(view, render = () => view.render()) {
  const root = view.contentEl;
  if (!root) return render();
  const top = root.scrollTop, left = root.scrollLeft;
  holdStill(root);
  render();
  window.requestAnimationFrame(() => { if (!root.isConnected) return; root.classList.add('tvj-scroll-now'); root.scrollTop = top; root.scrollLeft = left; root.classList.remove('tvj-scroll-now'); });
}

/** Marks a screen so its next redraw shows no entrance (.tvj-soft stops every animation inside it). */
function holdStill(root) {
  if (!root || !root.classList) return;
  root.classList.add('tvj-soft');
  root.classList.remove('tvj-enter', 'tvj-enter-soft');
}

/** Vision: the move is a flat picture of the page, and a picture has no frosted glass (the blur needs the
 *  wallpaper behind it). So when the live page takes over, each glass surface eases its blur in from clear
 *  instead of snapping to full blur. */
let GLASS_SELECTOR = null;
/** The selectors of every style rule that sets a backdrop-filter, read once: glassIn then looks only at those, not at every element
 *  of a page (the Journal has thousands, and asking each for its computed style cost 150 ms). */
function glassSelector(doc) {
  if (GLASS_SELECTOR !== null) return GLASS_SELECTOR;
  const picked = [];
  const visit = (rules) => {
    for (const r of rules || []) {
      if (r.cssRules && !r.selectorText) { visit(r.cssRules); continue; }
      const st = r.style;
      if (!r.selectorText || !st || !(st.getPropertyValue('backdrop-filter') || st.getPropertyValue('-webkit-backdrop-filter'))) continue;
      for (const part of r.selectorText.split(/,(?![^(]*\))/)) {
        const sel = part.trim();
        if (!sel || sel.includes('::') || /:(hover|focus|active)/.test(sel)) continue;
        try { doc.querySelector(sel); picked.push(sel); } catch { /* not a selector this engine takes */ }
      }
    }
  };
  for (const sheet of doc.styleSheets) { try { visit(sheet.cssRules); } catch { /* a sheet from another origin */ } }
  GLASS_SELECTOR = picked.join(',');
  return GLASS_SELECTOR;
}

function glassIn(root) {
  if (!root || !root.querySelectorAll || typeof window === 'undefined') return;
  const sel = glassSelector(root.ownerDocument || document);
  const els = [root, ...(sel ? root.querySelectorAll(sel) : [])];
  for (const el of els) {
    if (!el.animate) continue;
    const cs = getComputedStyle(el);
    const bf = cs.backdropFilter || cs.webkitBackdropFilter;
    if (!bf || bf === 'none') continue;
    el.animate([{ backdropFilter: 'blur(0px)', webkitBackdropFilter: 'blur(0px)' }, { backdropFilter: bf, webkitBackdropFilter: bf }], { duration: 650, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' });
  }
}

let smoothly = function smoothly(update, kind = 'page') {
  // a change of screen is a blur cross-fade under a top bar that holds still
  if (kind === 'page') kind = 'screen';
  // a real change of screen plays its entrance again (a small swap in place stays still)
  // a dialog's own change leaves the page behind it alone (replaying the page's entrance there made it fade and redraw)
  if (kind !== 'swap' && kind !== 'still' && !kind.startsWith('dialog') && typeof document !== 'undefined' && document.querySelectorAll) for (const el of document.querySelectorAll('.tvj-soft')) el.classList.remove('tvj-soft');
  const doc = typeof document !== 'undefined' ? document : null;
  // light motion skips the move too: it takes a picture of the whole window and cross-fades it
  // 'still' draws at once: for changes that also move the window's own panels, where a picture cross-fade would show two pages
  // a swap (cards/rows, a filter) draws at once too: the screens are see-through glass over the wallpaper, so a picture
  // cross-fade shows the old and new one over each other (doubled text) however it is tuned
  // a dialog changes in place too: the cross-fade takes a picture of the dialog without its shadow, so the shadow
  // blinked off and back on at every press
  if (!doc || !doc.startViewTransition || kind === 'still' || (kind === 'swap' || kind === 'tab' || kind.startsWith('dialog')) || motionLevel() !== 'full') return Promise.resolve(update());
  const mine = ++tvjMoveId;
  // what moves stands on its own colour (the screen's, or the dialog's), so the cross-fade never shows a wash
  const inDialog = kind.startsWith('dialog');
  const dialogs = inDialog ? doc.querySelectorAll('.modal.tvj-modal') : [];
  const page = inDialog ? dialogs[dialogs.length - 1] : doc.querySelector('.workspace-leaf.mod-active .view-content.tvj-dashboard');
  // a screen's own tabs: what sits above the tab row, and the row itself, is the same before and after, so it holds
  // still and only what is below the row moves. Each part above gets a name of its own for the move (old and new
  // are paired by their place on the page).
  let above = -1;
  if (kind === 'tab' && page) {
    const pressed = TVJ_PRESS && Date.now() - TVJ_PRESS.at < 1500 && TVJ_PRESS.el && TVJ_PRESS.el.closest ? TVJ_PRESS.el.closest(`.tvj-tabs, ${GLIDE_ROWS}`) : null;
    const row = pressed && page.contains(pressed) ? pressed : page.querySelector(':scope > .tvj-tabs');
    for (let el = row; el && el.parentElement; el = el.parentElement) if (el.parentElement === page) { above = [...page.children].indexOf(el); break; }
  }
  const holdAbove = () => {
    const kept = above < 0 ? [] : [...page.children].slice(0, above + 1).filter((el) => !el.classList.contains('tvj-head'));
    kept.forEach((el, i) => { el.style.viewTransitionName = `tvj-keep-${i}`; el.classList.add('tvj-vt-keep'); });
    return kept;
  };
  const held = holdAbove();
  let floor = page ? getComputedStyle(page).backgroundColor : '';
  // with a wallpaper the screen's own colour is the dimming veil (a gradient, which reads as transparent here): the move's floor is
  // that same veil (only for moves that fade; page and tab moves land at once, and a veil under the screen's own would dim it twice until the move ends), so the wallpaper is dimmed from the first frame instead of showing bright while the new screen fades in
  if (kind !== 'page' && kind !== 'screen' && kind !== 'tab' && (!floor || floor === 'rgba(0, 0, 0, 0)') && doc.body && doc.body.classList.contains('tvj-wallpaper')) floor = wallpaperVeil(doc);
  doc.documentElement.style.setProperty('--tvj-move-floor', floor && floor !== 'rgba(0, 0, 0, 0)' ? floor : 'transparent');
  doc.documentElement.dataset.tvjMove = kind;
  markGlides(doc);
  // a click always answers at once: the move waits a quarter of a second at most for the new screen; a heavy
  // screen that takes longer moves anyway and fills in the rest as it comes, instead of freezing the old one
  // (the redraw starts inside the callback, after the browser has taken its picture of the old screen)
  let drawn = Promise.resolve();
  const move = doc.startViewTransition(async () => {
    drawn = Promise.resolve().then(update);
    drawn.catch((e) => console.error('Vision:', e));
    await Promise.race([drawn, new Promise((done) => window.setTimeout(done, 250))]);
    // the cross-fade is the only motion: the new screen's own entrance on top of it made the two fight
    if (kind === 'screen') holdStill(doc.querySelector('.workspace-leaf.mod-active .view-content.tvj-dashboard'));
    held.push(...holdAbove());
    markGlides(doc);
  });
  move.ready.catch(() => {});
  move.finished.catch(() => {}).then(() => {
    for (const el of held) { el.style.removeProperty('view-transition-name'); el.classList.remove('tvj-vt-keep'); }
    if (mine !== tvjMoveId) return;
    delete doc.documentElement.dataset.tvjMove;
    glassIn(inDialog ? [...doc.querySelectorAll('.modal.tvj-modal')].pop() : doc.querySelector('.workspace-leaf.mod-active .view-content.tvj-dashboard'));
  });
  return move.updateCallbackDone.then(() => drawn).catch(() => {});
};

/** Redraws a screen or a dialog after something you did, in one soft move: a dialog eases to its new size, a
 *  screen dissolves to its new state (`kind` as in smoothly). Every click that redraws goes through here, so every
 *  tab behaves the same. */
function rerender(owner, kind = 'swap') {
  if (typeof ThemedModal !== 'undefined' && owner instanceof ThemedModal && owner.redraw) return owner.redraw(() => owner.render());
  const root = owner && owner.contentEl;
  const top = root ? root.scrollTop : 0;
  const left = root ? root.scrollLeft : 0;
  return smoothly(() => {
    owner.render();
    if (root) window.requestAnimationFrame(() => { if (root.isConnected) { root.scrollTop = top; root.scrollLeft = left; } });
  }, kind);
}

/** Gives a chosen tab its pill: a layer of its own beside the buttons, pinned under the chosen one (CSS anchor
 *  positioning), so a screen change can glide it to the next tab while the labels stay on top. */
function withPill(btn, on) {
  const row = on && (btn.parentElement || btn.parent);
  if (row) row.createSpan({ cls: 'tvj-glide', attr: { 'aria-hidden': 'true' } });
  return btn;
}

/** The screen a press on the bar counts from: the one a press asked for a moment ago while its draw is still waiting (a curtain
 *  draws only the newest), else the one drawn. Without it a press on the screen you left a moment ago was dropped as "already there". */
const NAV_ASK_MS = 3000;
function navScreenNow(nav, now = Date.now()) {
  return nav.tvjAsked && now - (nav.tvjAskedAt || 0) < NAV_ASK_MS ? nav.tvjAsked : nav.tvjCurrent;
}

/** Vision: the kept top bar moves into a screen's new header, with the tab you are on marked. */
function moveBar(parent, kept, screens, current) {
  const { nav } = kept;
  nav.tvjCurrent = current;
  nav.tvjAsked = null; // the screen is drawn: what it shows is the truth again
  const buttons = [...nav.querySelectorAll('.tvj-nav-item[data-key]')];
  screens.forEach(([type], i) => {
    const on = type === current;
    buttons[i].classList.toggle('is-active', on);
  });
  // the pill behind the chosen tab goes with it
  const pill = nav.querySelector('.tvj-glide');
  const here = buttons.find((b) => b.classList.contains('is-active'));
  if (pill && here) nav.insertBefore(pill, here);
  else if (pill) pill.remove();
  else if (here) nav.insertBefore(createSpan({ cls: 'tvj-glide', attr: { 'aria-hidden': 'true' } }), here);
  for (const el of kept.nodes) parent.appendChild(el);
}

/** A narrow bar scrolls sideways: bring the tab you are on into view (only the bar moves, not the page). */
function centreTab(nav) {
  window.requestAnimationFrame(() => {
    const on = nav.querySelector('.tvj-nav-item.is-active');
    if (!on || nav.scrollWidth <= nav.clientWidth) return;
    const a = on.getBoundingClientRect(), b = nav.getBoundingClientRect();
    nav.scrollLeft += (a.left + a.width / 2) - (b.left + b.width / 2);
  });
}

/** Does this theme have win and loss colours of its own (trueLAB, monopo, Vision Pro Ultra Max, Cursor)? */
const hasMoneyPair = (settings, theme = settings.theme) => !!(themeOf(theme) || {}).up;

/** Win, loss and break-even, from the one place every screen and card can ask. Last one wins: the theme's own pair (break-even
 *  is its muted text), then a chosen pair, then your own colours. The theme and mode are the settings' own
 *  unless given. Null where a theme has no pair and nothing is chosen (styles.css decides). */
function moneyColours(settings, { theme, mode } = {}) {
  const id = theme || settings.theme;
  const t = effectiveTheme(id, mode || settings.colorMode);
  const out = { up: null, down: null, even: null };
  if (hasMoneyPair(settings, id)) Object.assign(out, { up: t.up, down: t.down, even: t.muted });
  const pair = PAIRS[settings.pair] || null; // money is black and white until you pick a pair
  if (pair) Object.assign(out, { up: pair.up, down: pair.down });
  for (const [key, own] of [['up', settings.winColour], ['down', settings.lossColour], ['even', settings.evenColour]]) if (isHexColour(own)) out[key] = own;
  return out;
}

/** Settings -> the --tvj-* values to set (keys without the prefix). Empty object = everything follows Obsidian. */
function styleValues(settings) {
  const out = {};
  const theme = effectiveTheme(settings.theme, settings.colorMode);
  if (theme) Object.assign(out, { bg: theme.bg, card: theme.card, border: theme.border, text: theme.text, muted: theme.muted, faint: theme.faint, accent: theme.accent, warn: '#f5a524', blue: '#4d9dff' });
  // a solid background colour of your own replaces the theme's frame colour (and any picture); only while the theme's text still reads on it
  if (theme && /^#[0-9a-f]{6}$/i.test(settings.solidBackground || '') && contrastRatio(theme.text, settings.solidBackground) >= 4.5) out.bg = settings.solidBackground;
  if (/^#[0-9a-f]{6}$/i.test(settings.accent || '')) out.accent = settings.accent;
  if (settings.accent === 'photo' && typeof PHOTO_ACCENT === 'string' && PHOTO_ACCENT) out.accent = PHOTO_ACCENT;
  if (typeof apTextColour === 'function' && apTextColour(settings)) out.text = apTextColour(settings);
  if (out.accent) out['on-accent'] = readableOn(out.accent);
  const money = moneyColours(settings);
  for (const key of ['up', 'down', 'even']) if (money[key]) out[key] = money[key];
  // a tile drawn in the opposite mode (Ultra Max's "Compare setups") takes the other mode's pair; written on <body> so a light / dark flip reaches it
  if (hasMoneyPair(settings)) {
    const other = moneyColours(settings, { mode: themeScheme(theme) === 'light' ? 'dark' : 'light' });
    for (const key of ['up', 'down', 'even']) out[`flip-${key}`] = other[key];
  }
  return out;
}

// ---------- the on-screen keyboard (phones and tablets) ----------
//
// When a field takes focus the keyboard covers the lower part of the screen. The journal measures how much of it is
// covered (--tvj-kb, from the visual viewport, or Obsidian's own --keyboard-height when it sets one), gives every
// screen and dialog that much room at the bottom, keeps a dialog's Save row above the keyboard, and scrolls the
// field you are typing in to the middle of what is still visible.

/** How many pixels the keyboard covers, from the visible part of the page against the whole of it. */
function keyboardCover(win, viewport, obsidianHeight) {
  const fromViewport = viewport ? win.innerHeight - viewport.height - viewport.offsetTop : 0;
  return Math.max(0, Math.round(Math.max(fromViewport, Number.parseFloat(obsidianHeight) || 0)));
}

/** Is `el` a field that brings up the keyboard? */
const typesIn = (el) => !!el && (el.tagName === 'TEXTAREA' || el.isContentEditable
  || (el.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|file|color)$/.test(el.type)));

/** The field after `el` in `modal`, for the keyboard's return key: a field you type in, or a dropdown. A dropdown
 *  dressed as a pill (see dressSelect) is hidden, so its pill is the one reached. */
function fieldAfter(modal, el) {
  const fields = [...modal.querySelectorAll('input, textarea, select')]
    .filter((f) => !f.disabled && f.offsetParent !== null && (typesIn(f) || f.tagName === 'SELECT'))
    .map((f) => (f.tagName === 'SELECT' && f.classList.contains('tvj-select-hidden') && f.nextElementSibling && f.nextElementSibling.classList.contains('tvj-select-pill') ? f.nextElementSibling : f));
  return fields[fields.indexOf(el) + 1] || null;
}

/** Watches the keyboard for the plugin's screens and dialogs; only on a phone or tablet. */
function watchKeyboard(plugin) {
  const doc = document, body = doc.body;
  if (!body.classList.contains('is-mobile')) return;
  const viewport = window.visualViewport;
  const reveal = () => {
    const el = doc.activeElement;
    if (!typesIn(el) || !el.closest('.tvj-modal, .tvj-dashboard')) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  let last = 0;
  const measure = () => {
    const kb = keyboardCover(window, viewport, getComputedStyle(body).getPropertyValue('--keyboard-height'));
    if (kb === last) return;
    last = kb;
    body.style.setProperty('--tvj-kb', `${kb}px`);
    body.style.setProperty('--tvj-visible', `${viewport ? Math.round(viewport.height) : window.innerHeight}px`);
    body.classList.toggle('tvj-kb-open', kb > 80);
    if (kb > 80) window.setTimeout(reveal, 60);
  };
  if (viewport) {
    plugin.registerDomEvent(viewport, 'resize', measure);
    plugin.registerDomEvent(viewport, 'scroll', measure);
  }
  plugin.registerDomEvent(window, 'resize', measure);
  // the keyboard takes a moment to come up: look again once it has
  plugin.registerDomEvent(doc, 'focusin', (e) => { if (typesIn(e.target)) { window.setTimeout(measure, 120); window.setTimeout(() => { measure(); reveal(); }, 380); } });
  plugin.registerDomEvent(doc, 'focusout', () => window.setTimeout(measure, 120));
  // in a dialog, the keyboard's return key goes to the next field ("next"), and on the last one it saves ("done")
  plugin.registerDomEvent(doc, 'keydown', (e) => {
    const el = e.target;
    if (e.key !== 'Enter' || e.defaultPrevented || e.shiftKey || e.isComposing || !el || el.tagName !== 'INPUT' || !typesIn(el)) return;
    const modal = el.closest('.modal.tvj-modal');
    if (!modal || el.closest('.tvj-tf-chips')) return;
    const next = fieldAfter(modal, el);
    if (next) { e.preventDefault(); next.focus(); return; }
    const save = modal.querySelector('.tvj-modal-foot button.mod-cta');
    if (save) { e.preventDefault(); el.blur(); save.click(); }
  });
  plugin.registerDomEvent(doc, 'focusin', (e) => {
    const el = e.target;
    if (el && el.tagName === 'INPUT' && typesIn(el) && el.closest('.modal.tvj-modal') && !el.getAttribute('enterkeyhint')) el.setAttribute('enterkeyhint', 'next');
  });
  measure();
}

// ---------- sheets instead of dropdowns ----------
//
// Every dropdown in the journal's screens, dialogs and settings becomes a pill that opens a sheet: a small window
// of choices under the pill on a computer, a panel rising from the bottom on a narrow screen. The real <select>
// stays in the page, hidden, so everything that reads or sets it works as before. Short choices (hours, minutes)
// open as a grid of keys.

const SHEET_SCOPE = '.tvj-dashboard, .tvj-modal, .tvj-settings';

/** Opens a sheet under `anchor` (or from the bottom on a narrow screen). `fill(sheet, close)` adds its rows, which
 *  are buttons with the class tvj-sheet-item (the chosen one also is-on). Arrow keys move, Escape closes. */
let openSheet = function openSheet(anchor, fill, opts = {}) {
  const doc = anchor.ownerDocument, win = doc.defaultView;
  doc.querySelectorAll('.tvj-scope-layer').forEach((l) => l.remove());
  const layer = doc.body.createDiv({ cls: 'tvj-scope-layer' });
  const narrow = doc.body.classList.contains('is-mobile') || win.innerWidth < 620;
  if (narrow) layer.addClass('is-sheet');
  const sheet = layer.createDiv({ cls: `tvj-scope-sheet${opts.cls ? ` ${opts.cls}` : ''}`, attr: { role: 'listbox' } });
  if (narrow) sheet.createDiv({ cls: 'tvj-scope-grip' });
  if (opts.title) sheet.createDiv({ cls: 'tvj-scope-title', text: opts.title });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    layer.addClass('is-leaving');
    win.removeEventListener('keydown', keys, true);
    win.removeEventListener('resize', onResize);
    doc.removeEventListener('scroll', onScroll, true);
    win.setTimeout(() => layer.remove(), 160);
    if (anchor.isConnected) anchor.focus({ preventScroll: true });
  };
  const onResize = () => close();
  const onScroll = (e) => { if (e.target && sheet.contains && sheet.contains(e.target)) return; close(); };
  const keys = (e) => {
    const items = [...sheet.querySelectorAll('.tvj-sheet-item:not(:disabled):not(.is-filtered-out)')];
    const at = items.indexOf(doc.activeElement);
    const grid = sheet.classList.contains('is-grid') ? Math.max(1, Math.round(sheet.querySelector('.tvj-sheet-keys')?.clientWidth / (items[0]?.offsetWidth + 6)) || 6) : 1;
    const move = { ArrowDown: grid, ArrowUp: -grid, ArrowRight: grid > 1 ? 1 : 0, ArrowLeft: grid > 1 ? -1 : 0 }[e.key];
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (move && items.length) { e.preventDefault(); e.stopPropagation(); items[Math.min(items.length - 1, Math.max(0, (at < 0 ? 0 : at + move)))].focus(); }
    else if (e.key === 'Tab') { e.preventDefault(); close(); }
  };
  fill(sheet, close);
  // a long list gets a search field: type to narrow, Enter picks the first match, the arrows walk into the list
  const all = [...(sheet.querySelectorAll ? sheet.querySelectorAll('.tvj-sheet-item') : [])];
  if (all.length > 8 && !(opts.cls || '').includes('is-grid') && sheet.insertBefore) {
    const search = sheet.createEl('input', { cls: 'tvj-sheet-search', attr: { type: 'search', placeholder: tx('Search'), 'aria-label': tx('Search') } });
    sheet.insertBefore(search, all[0].parentElement === sheet ? all[0] : all[0].parentElement);
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      for (const item of all) item.toggleClass('is-filtered-out', !!q && !item.textContent.toLowerCase().includes(q));
    });
    search.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const first = all.find((i) => !i.classList.contains('is-filtered-out'));
      if (first) first.click();
    });
  }
  if (!narrow) {
    const r = anchor.getBoundingClientRect();
    const w = Math.min(win.innerWidth - 16, Math.max(opts.width || 240, r.width));
    sheet.style.width = `${w}px`;
    sheet.style.left = `${Math.max(8, Math.min(r.left, win.innerWidth - w - 8))}px`;
    const below = win.innerHeight - r.bottom - 16, above = r.top - 16;
    if (below >= 220 || below >= above) { sheet.style.top = `${r.bottom + 6}px`; sheet.style.maxHeight = `${Math.max(160, below)}px`; }
    else { sheet.style.bottom = `${win.innerHeight - r.top + 6}px`; sheet.style.maxHeight = `${above}px`; sheet.addClass('is-above'); }
  }
  win.addEventListener('keydown', keys, true);
  win.addEventListener('resize', onResize);
  doc.addEventListener('scroll', onScroll, true);
  layer.addEventListener('pointerdown', (e) => { if (e.target === layer) { e.preventDefault(); close(); } });
  win.requestAnimationFrame(() => {
    const on = sheet.querySelector('.tvj-sheet-item.is-on') || sheet.querySelector('.tvj-sheet-item');
    if (on) { on.focus({ preventScroll: true }); on.scrollIntoView({ block: 'nearest' }); } // only when it is out of sight: no jump as the sheet opens
  });
  return close;
};

/** A choice's mark in a long list: an icon for the special choices (detect, new, from the file), a logo when the
 *  journal has one (prop firms), else the name's initials on a tint of its own. */
function choiceMark(row, value, text) {
  const icon = { auto: 'sparkles', other: 'table', '': 'circle-dashed', __new: 'plus', __file: 'file-text' }[value];
  const mark = row.createSpan({ cls: `tvj-sheet-mark${icon ? ' is-icon' : ''}` });
  if (icon) { setIcon(mark, icon); return mark; }
  const logo = (typeof PLATFORM_LOGOS !== 'undefined' && PLATFORM_LOGOS[value]) || (typeof FIRM_LOGOS !== 'undefined' && FIRM_LOGOS[text]);
  if (logo) { mark.addClass('has-logo'); mark.createEl('img', { attr: { src: logo, alt: '' } }); return mark; }
  const words = String(text).replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  mark.setText((words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase());
  let hue = 0;
  for (const ch of String(text)) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  mark.style.setProperty('--tvj-mark-hue', String(hue));
  return mark;
}

/** Plays a card's video background while the card can be seen, drawing the card again for each new frame of the
 *  video (requestVideoFrameCallback, else a look each animation frame). Out of sight (another tab, scrolled away) the
 *  video pauses and nothing is drawn; once the card is gone it stops for good. Returns stop(). */
function playWhileSeen(canvas, video, draw) {
  let seen = true, wait = 0, last = -1, done = false;
  const byFrame = typeof video.requestVideoFrameCallback === 'function';
  const cancel = () => {
    if (!wait) return;
    if (byFrame) video.cancelVideoFrameCallback(wait); else window.cancelAnimationFrame(wait);
    wait = 0;
  };
  const step = () => {
    wait = 0;
    if (done) return;
    if (!canvas.isConnected) { stop(); return; }
    if (!seen) return;
    if (video.currentTime !== last) { last = video.currentTime; draw(); }
    wait = byFrame ? video.requestVideoFrameCallback(step) : window.requestAnimationFrame(step);
  };
  const watch = typeof IntersectionObserver === 'function' ? new IntersectionObserver((entries) => {
    const now = entries[entries.length - 1].isIntersecting;
    if (!now && !canvas.isConnected) { stop(); return; }
    if (now === seen || done) return;
    seen = now;
    if (seen) { video.play().catch(() => {}); if (!wait) step(); } else { video.pause(); cancel(); }
  }) : null;
  const stop = () => { done = true; cancel(); if (watch) watch.disconnect(); video.pause(); };
  if (watch) watch.observe(canvas);
  video.play().catch(() => {});
  step();
  return stop;
}

/** Plays the CSS animation that `cls` gives `el` again from the start, without making the page lay itself out
 *  (taking the class off and reading offsetWidth did, each time). */
function replayAnimation(el, cls) {
  if (!el.classList.contains(cls)) { el.classList.add(cls); return; }
  for (const a of typeof el.getAnimations === 'function' ? el.getAnimations() : []) { a.cancel(); a.play(); }
}

/** A big number's length in characters, for the CSS that shrinks a long one to fit its tile (see .tvj-tile-value):
 *  set as it is drawn, so fitting it never measures the page. */
function fitValue(el) {
  const text = el.textContent;
  el.style.setProperty('--tvj-len', String((LANG === 'vi' ? viText(text) : text).length)); // as it will read once translated
  return el;
}

const DRESSED = new WeakSet(); // the dropdowns that already have their pill

/** Turns one <select> into a pill with a sheet. The select stays, hidden, and still fires its change event. */
function dressSelect(select) {
  // (Obsidian keeps a hidden copy of each dropdown, is-measuring, to size it: that one is left alone)
  if (DRESSED.has(select) || select.dataset.tvjDressed || select.multiple || select.size > 1 || select.classList.contains('tvj-native')
    || select.classList.contains('is-measuring') || select.getAttribute('aria-hidden') === 'true') return;
  if (select.nextElementSibling && select.nextElementSibling.classList.contains('tvj-select-pill')) { DRESSED.add(select); return; }
  DRESSED.add(select);
  select.dataset.tvjDressed = '1';
  select.classList.add('tvj-select-hidden');
  select.tabIndex = -1;
  const pill = select.ownerDocument.createElement('button');
  pill.className = `tvj-select-pill${select.classList.contains('tvj-clock') ? ' is-clock' : ''}`;
  pill.type = 'button';
  select.after(pill);
  const sync = () => {
    const o = select.selectedOptions[0];
    const before = pill.querySelector('.tvj-select-text') ? pill.querySelector('.tvj-select-text').textContent : null;
    pill.empty();
    const shown = pill.createSpan({ cls: 'tvj-select-text', text: o ? o.text : '—' });
    pill.createSpan({ cls: 'tvj-select-caret', text: '▾' });
    if (typeof labPillText === 'function') labPillText(shown, before, shown.textContent, select.classList.contains('tvj-clock'));
    pill.disabled = select.disabled;
    const label = select.getAttribute('aria-label') || select.closest('.setting-item')?.querySelector('.setting-item-name')?.textContent || '';
    pill.setAttribute('aria-label', label ? `${label}: ${o ? o.text : ''}` : (o ? o.text : ''));
  };
  // a value set by code (select.value = …) shows on the pill too
  const proto = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(select, 'value', { configurable: true, get() { return proto.get.call(this); }, set(v) { proto.set.call(this, v); sync(); } });
  select.addEventListener('change', sync);
  sync();
  pill.addEventListener('click', () => {
    sync();
    const options = [...select.options];
    const grid = options.length > 7 && options.every((o) => o.text.trim().length <= 4);
    // a long list of names (platforms, accounts): two columns of compact rows, each with a mark
    const tiles = !grid && options.length > 10;
    const title = select.getAttribute('aria-label') || select.closest('.setting-item')?.querySelector('.setting-item-name')?.textContent || '';
    openSheet(pill, (sheet, close) => {
      if (grid) sheet.addClass('is-grid');
      const box = grid ? sheet.createDiv({ cls: 'tvj-sheet-keys' }) : tiles ? sheet.createDiv({ cls: 'tvj-sheet-tiles' }) : sheet;
      let group = null;
      for (const o of options) {
        if (!grid && o.parentElement && o.parentElement.tagName === 'OPTGROUP' && o.parentElement !== group) {
          group = o.parentElement;
          box.createDiv({ cls: 'tvj-scope-head', text: group.label });
        }
        const on = o.value === select.value;
        const row = box.createEl('button', { cls: `tvj-sheet-item tvj-sheet-choice${on ? ' is-on' : ''}`, attr: { role: 'option', 'aria-selected': String(on), type: 'button' } });
        if (tiles) choiceMark(row, o.value, o.text);
        row.createSpan({ cls: 'tvj-sheet-text', text: o.text });
        if (!grid) row.createSpan({ cls: 'tvj-sheet-check', text: on ? '✓' : '' });
        row.disabled = o.disabled;
        row.addEventListener('click', () => {
          close();
          if (o.value === select.value) return;
          select.value = o.value;
          select.dispatchEvent(new Event('input', { bubbles: true }));
          select.dispatchEvent(new Event('change', { bubbles: true }));
        });
      }
    }, { title: title.trim(), width: grid ? 300 : tiles ? 480 : 260, cls: grid ? 'is-grid' : tiles ? 'is-tiles' : '' });
  });
}

/** Dresses every dropdown in the journal as it appears, in screens, dialogs and the settings. */
function watchSelects(plugin) {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined' || !document.body) return;
  const dress = (root) => {
    const list = root.tagName === 'SELECT' ? [root] : root.querySelectorAll ? root.querySelectorAll('select:not([data-tvj-dressed])') : [];
    for (const s of list) if (!s.dataset.tvjDressed && s.closest(SHEET_SCOPE)) dressSelect(s);
  };
  // dressed in the observer's own turn, before the screen is painted, so a bare dropdown never shows for a frame. A
  // redraw adds thousands of nodes one by one: past a few, one look over the page costs less than one per node.
  const observer = new MutationObserver((records) => {
    const added = [];
    for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1 && added.push(n) > 24) { dress(document.body); return; }
    for (const n of added) if (n.isConnected) dress(n);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  plugin.register(() => observer.disconnect());
  dress(document.body);
}
