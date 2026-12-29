// ---------- Vision's wordmark: one trademark per theme, used wherever the name appears ----------
// Drawn on a canvas with drawBrand (every shared card, certificate and Wrapped page); on screen with brandMark (`.tvj-wm`, looks in styles.css,
// "THE WORDMARK"). The top bar writes the same marks. Never write VISION as plain text on a screen or a card: use one of these two.

/** Each mark's parts, left to right. t: text, w: weight, f: face, k: size against the plain mark, ls: letter spacing (em), a: opacity, gap: space before it (em). */
const BRAND_LOOKS = {
  liquidMidnight: [{ t: 'VISION', w: 800, f: "'TJ Inter Tight', 'TJ Inter', sans-serif", k: 1, ls: -0.045 }],
  liquidMonopo: [
    { t: 'vision', w: 700, f: "'TJ Onest', 'TJ Inter', sans-serif", k: 1.3, ls: -0.03 },
    { t: 'journal', w: 300, f: "'TJ Onest', 'TJ Inter', sans-serif", k: 0.96, ls: -0.01, a: 0.78, gap: 0.3 },
  ],
  liquidApplePro: [
    { ring: true, k: 1 },
    { t: 'VISION', w: 600, f: "-apple-system, BlinkMacSystemFont, 'TJ Inter', sans-serif", k: 1, ls: -0.02, gap: 0.5 },
  ],
  liquidCursor: [
    { prompt: true, k: 0.62, ember: true },
    { t: 'VISION', w: 600, f: "'TJ JetBrains Mono', ui-monospace, monospace", k: 0.96, ls: 0.06, gap: 0.36 },
    { t: '_', w: 700, f: "'TJ JetBrains Mono', ui-monospace, monospace", k: 0.96, ls: 0, ember: true, gap: 0.3 },
  ],
  liquidTrueLab: [
    { t: 'true', w: 400, f: "'TJ Inter Tight', 'TJ Inter', sans-serif", k: 1.12, ls: -0.045 },
    { t: 'VISION', w: 700, f: "'TJ Inter Tight', 'TJ Inter', sans-serif", k: 1.12, ls: -0.045 },
  ],
};
/** The theme whose mark a card wears: the design it is drawn in, else the theme in use. */
function brandThemeOf(o) {
  const id = o && o.finish === 'monopo' ? 'liquidMonopo' : activeVibe(o);
  return BRAND_LOOKS[id] ? id : 'liquidMidnight';
}
/** Cursor's ember, in the strength that reads beside this ink. */
function brandEmber(ink) {
  const t = String(ink || '').trim(), hex = /^#([0-9a-f]{6})/i.exec(t), rgb = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(t);
  const n = hex ? parseInt(hex[1], 16) : 0xffffff, [r, g, b] = rgb ? rgb.slice(1, 4).map(Number) : [n >> 16, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 || /^#fff$/i.test(t) ? '#ff7a45' : '#c23d00';
}
/** Draws the mark with its baseline at y. x is its left edge, middle or right edge, by `align`. `px` is the size of the plain VISION; the other marks
 *  are balanced to it. Leaves the canvas as it found it and returns the mark's width; `measure` draws nothing. */
function drawBrand(ctx, x, y, px, ink, { theme = '', align = 'left', measure = false } = {}) {
  const parts = BRAND_LOOKS[theme] || BRAND_LOOKS[brandThemeOf(null)];
  const was = { font: ctx.font, fill: ctx.fillStyle, stroke: ctx.strokeStyle, line: ctx.lineWidth, align: ctx.textAlign, base: ctx.textBaseline, ls: ctx.letterSpacing, a: ctx.globalAlpha };
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const face = (p) => { ctx.font = `${p.w} ${Math.round(px * p.k)}px ${p.f}`; ctx.letterSpacing = `${(px * p.k * p.ls).toFixed(2)}px`; };
  const widths = parts.map((p) => { if (!p.t) return px * p.k; face(p); return ctx.measureText(p.t).width; });
  const width = parts.reduce((sum, p, i) => sum + widths[i] + (p.gap || 0) * px, 0);
  if (!measure) {
    const alphaNow = was.a === undefined ? 1 : was.a;
    let at = align === 'right' ? x - width : align === 'center' ? x - width / 2 : x;
    parts.forEach((p, i) => {
      at += (p.gap || 0) * px;
      ctx.globalAlpha = alphaNow * (p.a || 1);
      ctx.fillStyle = p.ember ? brandEmber(ink) : ink;
      if (p.ring) {
        const r = px * p.k * 0.5, cy = y - px * 0.36;
        ctx.strokeStyle = ink; ctx.lineWidth = r * 0.26;
        ctx.beginPath(); ctx.arc(at + r, cy, r * 0.87, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(at + r, cy, r * 0.36, 0, Math.PI * 2); ctx.fill();
      } else if (p.prompt) {
        const h = px * p.k, cy = y - px * 0.35;
        ctx.beginPath(); ctx.moveTo(at, cy - h / 2); ctx.lineTo(at + h * 0.86, cy); ctx.lineTo(at, cy + h / 2); ctx.closePath(); ctx.fill();
      } else { face(p); ctx.fillText(p.t, at, y); }
      at += widths[i];
    });
  }
  Object.assign(ctx, { font: was.font, fillStyle: was.fill, textAlign: was.align, letterSpacing: was.ls === undefined ? '0px' : was.ls });
  if (was.base !== undefined) ctx.textBaseline = was.base;
  if (was.stroke !== undefined) ctx.strokeStyle = was.stroke;
  if (was.line !== undefined) ctx.lineWidth = was.line;
  ctx.globalAlpha = was.a === undefined ? 1 : was.a;
  return width;
}
/** The mark as an element. It follows the theme in use; `theme` pins it to one (the theme previews and the intro). */
function brandMark(parent, cls = '', theme = '') {
  const attr = { role: 'img', 'aria-label': 'Vision' };
  if (theme) attr['data-wm'] = theme;
  const mark = parent.createSpan({ cls: `tvj-wm${cls ? ` ${cls}` : ''}`, attr });
  mark.createSpan({ cls: 'tvj-wm-name', text: 'VISION' });
  return mark;
}
