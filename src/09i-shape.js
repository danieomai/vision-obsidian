// ---------- Vision's shape: one corner scale per theme, for screens, dialogs, Settings, Wrapped and the shared cards ----------
// applyShape writes the scale on <body> as --tvj-r-* (styles.css, "THE SHAPE SCALE"); the canvas cards read it with shapeNow().
// A corner on a new box takes one of these steps, never a number of its own.

/** sheet: dialogs. card: a box on a page. tile: a box inside a card. field: inputs. btn: buttons. ctl: tabs and pickers in a row.
 *  art: a drawn square's corner as a share of its side. out: a saved card's own corner (px on a 1280-wide card).
 *  pane: the panel a shared card draws its page on (px on a card 900 wide). */
const SHAPES = {
  liquidMidnight: { sheet: 40, card: 28, tile: 20, field: 14, btn: 999, ctl: 999, art: 0.16, out: 44, pane: 32 },
  liquidMonopo: { sheet: 0, card: 0, tile: 0, field: 0, btn: 999, ctl: 999, art: 0, out: 12, pane: 0 },
  liquidApplePro: { sheet: 28, card: 28, tile: 18, field: 12, btn: 999, ctl: 11, art: 0.24, out: 44, pane: 28 },
  liquidCursor: { sheet: 10, card: 8, tile: 6, field: 4, btn: 4, ctl: 4, art: 0.06, out: 16, pane: 16 },
  liquidTrueLab: { sheet: 16, card: 16, tile: 10, field: 10, btn: 10, ctl: 10, art: 0.1, out: 24, pane: 16 },
};

/** The scale in use: the theme's own, or worked out from Appearance's Corner radius when one is chosen. */
function shapeOf(settings) {
  const s = settings || {}, own = SHAPES[s.theme] || SHAPES.liquidMidnight;
  if (!['0', '8', '16', '24', '28'].includes(String(s.radiusCustom))) return { ...own };
  const r = Number(s.radiusCustom);
  if (!r) return { sheet: 0, card: 0, tile: 0, field: 0, btn: 0, ctl: 0, art: 0, out: 0, pane: 0 };
  const btn = r === 8 ? 8 : own.btn === 999 ? 999 : Math.round(r * 0.5);
  return { sheet: r + (r > 8 ? 8 : 4), card: r, tile: Math.round(r * 0.72), field: Math.min(14, Math.round(r * 0.6)), btn, ctl: own.ctl < own.btn ? Math.min(own.ctl, btn) : btn, art: r / 120, out: Math.round(r * 1.6), pane: r };
}

/** The scale the shared cards are drawn with. */
const shapeNow = () => { const p = labPlugin(); return shapeOf(p && p.settings); };

/** Writes the scale on <body>. A theme without a scale keeps its own corners unless Corner radius is set. */
function applyShape(settings, body) {
  const on = !!SHAPES[settings.theme] || ['0', '8', '16', '24', '28'].includes(String(settings.radiusCustom));
  if (!on) { body.removeAttribute('data-tvj-shaped'); return; }
  const shape = shapeOf(settings);
  for (const k of ['sheet', 'card', 'tile', 'field', 'btn', 'ctl']) body.style.setProperty(`--tvj-r-${k}`, `${shape[k]}px`);
  body.setAttribute('data-tvj-shaped', '1');
}
