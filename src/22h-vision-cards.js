// ---------- Vision cards: one drawing kit for every card Vision shares ----------
// Sizes, the two skins (Glass and Light report), the header and footer, text that shrinks to fit, and the fonts
// awaited before drawing. A card draws only its own middle. Cards keep their own scheme: they never read Obsidian's
// light or dark mode.

const VC_SIZES = { tall: [1080, 1350, '4:5'], square: [1080, 1080, 'Square'], wide: [1200, 675, '16:9'] };
const VC_SKINS = {
  glass: { name: 'Night', bg: '#000000', ink: '#f2f2f0', muted: 'rgba(242,242,240,0.56)', line: 'rgba(255,255,255,0.12)', tile: 'rgba(255,255,255,0.05)', up: '#5ad49a', down: '#ff6b6b', even: '#a7a7ad' },
  light: { name: 'Day', bg: '#f7f6f2', ink: '#111214', muted: 'rgba(17,18,20,0.58)', line: 'rgba(17,18,20,0.13)', tile: null, up: '#0e8a52', down: '#c62f28', even: '#6b6b70' },
};
const VC_SANS = "'TJ Inter Tight', 'TJ Inter', system-ui, sans-serif";
const VC_MONO = "'TJ Geist Mono', 'Geist Mono', ui-monospace, monospace";
const VC_ACCENT = VC_SANS; // the accent word is Inter Tight too (three faces only)

/** What another theme gives a card: its face and its two grounds. Each of these themes draws its own share cards (22i);
 *  `plain` (trueLAB) also writes the other designs' labels as sentences. Base Vision has none: the plain layout is its own. */
const VC_DRESS = {
  liquidMonopo: { face: "'TJ Onest', 'TJ Inter', sans-serif",
    glass: { bg: '#010101', ink: '#f7f7f5', muted: 'rgba(247,247,245,0.62)', line: 'rgba(255,255,255,0.2)' }, light: { bg: '#f8f8f6', ink: '#0a0a0c', muted: 'rgba(10,10,12,0.6)', line: 'rgba(10,10,12,0.14)' } },
  liquidApplePro: { face: "-apple-system, BlinkMacSystemFont, 'TJ Inter Tight', system-ui, sans-serif",
    glass: { bg: '#000000', pane: '#1d1d1f', ink: '#f5f5f7', muted: '#98989d', line: '#333336' }, light: { bg: '#f5f5f7', pane: '#ffffff', ink: '#1d1d1f', muted: '#515154', line: 'rgba(29,29,31,0.12)' } },
  liquidCursor: { face: "'TJ Onest', 'TJ Inter', system-ui, sans-serif",
    glass: { bg: '#141412', pane: '#181815', bar: '#24241f', ink: '#f2f0e8', muted: 'rgba(242,240,232,0.62)', line: 'rgba(235,233,225,0.14)', code: '#ff7a45' }, light: { bg: '#ebeae5', pane: '#f7f7f4', bar: '#eeede9', ink: '#26251e', muted: 'rgba(38,37,30,0.62)', line: 'rgba(38,37,30,0.14)', code: '#c23d00' } },
  liquidTrueLab: { face: VC_SANS, plain: true,
    glass: { bg: '#0d0d0d', ink: '#f1f2f3', muted: '#a3a6ab', line: 'rgba(241,242,243,0.16)' }, light: { bg: '#fcfcfc', ink: '#0d0d0d', muted: '#5c6066', line: 'rgba(13,13,13,0.14)' } },
};

/** A card's settings, with defaults (Settings: visionCard). Size and Name are shared by every card; each card keeps
 *  its own skin (the trade card's is `skin`, the others' `skin_<card>`), and `third` is that card's older design. */
function vcLook(settings, card = 'trade', third = 'chart') {
  const s = (settings && settings.visionCard) || {};
  const raw = card === 'trade' ? s.skin : s[`skin_${card}`];
  const skins = ['glass', 'light', third].filter(Boolean);
  return { skin: skins.includes(raw) ? raw : 'glass', size: VC_SIZES[s.size] ? s.size : 'tall', chart: s.chart !== false, name: !!s.name };
}
/** What a card shows (Settings: visionCard.show): the price line's entry and exit dots, its stop and target lines, and
 *  which facts sit under the result. Everything is on until you turn it off. */
const VC_SHOW = { date: true, time: true, usd: true, marks: true, sl: true, tp: true, prices: true, size: true, r: true, held: true, setup: true, rules: true, account: true }; // account: the certificate's
function vcShown(settings) {
  const s = (settings && settings.visionCard && settings.visionCard.show) || {};
  const out = {};
  for (const k of Object.keys(VC_SHOW)) out[k] = typeof s[k] === 'boolean' ? s[k] : VC_SHOW[k];
  return out;
}
/** The finish, and whether money is left off, for the dialog and the quick copy alike: with "$" off, a trade that has
 *  an R shows that instead. */
function vcCardChoices(settings, t) {
  const finish = (settings.visionCard || {}).finish;
  return { finish: finish === 'monopo' || finish === 'studio' ? finish : 'native', hideMoney: !!settings.hideMoney || (!!t && !vcShown(settings).usd && rMultiple(t) !== null) };
}
/** The stop and target lines a trade card can draw: [{ price, label }], only the ones that are on and known. */
function vcLevels(t, show) {
  const out = [];
  if (show.sl && Number.isFinite(t.stop) && t.stop !== null) out.push({ price: Number(t.stop), label: `SL ${tickPrice(t.stop, t)}` });
  if (show.tp && Number.isFinite(t.target) && t.target !== null) out.push({ price: Number(t.target), label: `TP ${tickPrice(t.target, t)}` });
  return out;
}
/** The price span a trade card's line is fitted to: the prices themselves and any level drawn, with a thin margin, so
 *  the move fills its band instead of floating in the middle of it. */
function vcPriceSpan(prices, levels) {
  let lo = Math.min(...prices), hi = Math.max(...prices);
  for (const l of levels || []) { lo = Math.min(lo, l.price); hi = Math.max(hi, l.price); }
  const pad = (hi - lo || Math.abs(hi) * 0.001 || 1) * 0.07;
  return { lo: lo - pad, hi: hi + pad };
}
/** The size of a tag on a chart (ENTRY, SL …): a step under the labels, never under the card's floor. */
const vcTagSize = (micro, floor = 0) => Math.max(floor || 9, Math.round(micro * 0.85));
/** The room an entry or exit dot and its ENTRY / EXIT tag take, so a level label can keep clear of them. */
function vcMarkRoom(x, y, dot, micro, floor = 0) {
  const ls = vcTagSize(micro, floor);
  return { x0: x - Math.max(dot * 1.4, ls * 2.4), x1: x + Math.max(dot * 1.4, ls * 2.4), y0: y - dot - ls - 8, y1: y + dot + ls + 8 };
}
/** Entry and exit dot centres, pushed apart along x (about their midpoint) when they would touch: a quick scalp or a
 *  scratch keeps two readable dots instead of one smudge. */
function vcMarkSpread(ex, ey, xx, xy, dot) {
  const need = dot * 2.6, dx = xx - ex, dy = xy - ey;
  if (Math.hypot(dx, dy) >= need) return { ex, ey, xx, xy };
  const half = Math.sqrt(Math.max(0, need * need - dy * dy)) / 2, mid = (ex + xx) / 2;
  return { ex: mid - half, ey, xx: mid + half, xy };
}
/** Dashed level lines (SL, TP) across a box, each labelled at an end on a side where it meets no dot (`avoid`: rooms from
 *  vcMarkRoom) and no other label: the higher level reads above its line, the lower one below. */
function vcLevelLines(ctx, box, levels, Y, pal, micro, avoid = [], path = []) {
  if (!levels || !levels.length) return;
  ctx.save();
  ctx.setLineDash([Math.max(3, box.h / 90), Math.max(6, box.h / 45)]);
  ctx.lineWidth = Math.max(1, box.h / 400);
  ctx.strokeStyle = pal.muted;
  const ls = vcTagSize(micro, vcFloorOf(ctx));
  ctx.font = `500 ${ls}px ${vcPlain() ? VC_SANS : VC_MONO}`;
  const hits = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  // `path`: the price line's screen points; a label never sits where the line runs through it
  const crossed = (r) => path.some((p, i) => {
    const q = path[i + 1];
    if (!q) return p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 - 3 && p.y <= r.y1 + 3;
    for (let k = 0; k <= 8; k++) { const x = p.x + (q.x - p.x) * k / 8, y = p.y + (q.y - p.y) * k / 8; if (x >= r.x0 && x <= r.x1 && y >= r.y0 - 3 && y <= r.y1 + 3) return true; }
    return false;
  });
  const placed = [];
  const top = Math.max(...levels.map((l) => l.price));
  for (const l of levels) {
    const y = Math.round(Y(l.price)) + 0.5;
    ctx.beginPath(); ctx.moveTo(box.x, y); ctx.lineTo(box.x + box.w, y); ctx.stroke();
    const w = ctx.measureText(l.label.toUpperCase()).width + ls * 0.14 * l.label.length;
    const prefer = levels.length > 1 && l.price !== top ? ['below', 'above'] : ['above', 'below'];
    let pick = null, clear = false;
    for (const side of prefer) for (const at of ['right', 'left']) {
      if (clear) break;
      const by = side === 'above' ? y - 6 : y + ls + 4;
      const r = { x0: at === 'right' ? box.x + box.w - w : box.x, x1: at === 'right' ? box.x + box.w : box.x + w, y0: by - ls, y1: by, side, at, by };
      if (!pick) pick = r;
      if (!avoid.some((a) => hits(r, a)) && !placed.some((a) => hits(r, a)) && !crossed(r)) { pick = r; clear = true; }
    }
    placed.push(pick);
    vcLabel(ctx, l.label, pick.at === 'right' ? box.x + box.w : box.x, pick.by, ls, pal.muted, pick.at === 'right' ? 'right' : 'left');
  }
  ctx.restore();
  return placed; // where the labels went, for the dots' tags to keep clear of
}

function vcDim(settings) {
  const d = settings && settings.visionCard && settings.visionCard.dim;
  return typeof d === 'number' && Number.isFinite(d) ? Math.max(0, Math.min(0.9, d)) : 0.55;
}
function vcCrop(settings) {
  const c = settings && settings.visionCard && settings.visionCard.crop;
  if (!c || typeof c !== 'object') return { zoom: 1, x: 0.5, y: 0.5, start: 0, end: null };
  const zoom = Number.isFinite(Number(c.zoom)) ? Math.max(1, Math.min(3, Number(c.zoom))) : 1;
  const x = Number.isFinite(Number(c.x)) ? Math.max(0, Math.min(1, Number(c.x))) : 0.5;
  const y = Number.isFinite(Number(c.y)) ? Math.max(0, Math.min(1, Number(c.y))) : 0.5;
  const start = Number.isFinite(Number(c.start)) && Number(c.start) > 0 ? Number(c.start) : 0;
  const end = Number.isFinite(Number(c.end)) && Number(c.end) > start + 0.2 ? Number(c.end) : null;
  return { zoom, x, y, start, end };
}

/** Source rectangle { sx, sy, cw, ch, zoom, fx, fy } when covering W x H from sw x sh with optional zoom/pan crop. */
function vcVideoCropRect(sw, sh, W, H, crop) {
  if (!(sw > 0 && sh > 0 && W > 0 && H > 0)) return { sx: 0, sy: 0, cw: Math.max(1, sw || 1), ch: Math.max(1, sh || 1), zoom: 1, fx: 0.5, fy: 0.5 };
  const zoom = crop && Number.isFinite(Number(crop.zoom)) ? Math.max(1, Math.min(3, Number(crop.zoom))) : 1;
  const fx = crop && Number.isFinite(Number(crop.x)) ? Math.max(0, Math.min(1, Number(crop.x))) : 0.5;
  const fy = crop && Number.isFinite(Number(crop.y)) ? Math.max(0, Math.min(1, Number(crop.y))) : 0.5;
  const baseScale = Math.max(W / sw, H / sh);
  const cw = Math.min(sw, W / (baseScale * zoom));
  const ch = Math.min(sh, H / (baseScale * zoom));
  const sx = Math.max(0, Math.min(sw - cw, (sw - cw) * fx));
  const sy = Math.max(0, Math.min(sh - ch, (sh - ch) * fy));
  return { sx, sy, cw, ch, zoom, fx, fy };
}

/** Trimmed playback window { start, end, length } for a video of `duration` seconds. */
function vcVideoClipRange(duration, crop) {
  const dur = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const rawStart = crop && Number.isFinite(Number(crop.start)) ? Math.max(0, Number(crop.start)) : 0;
  const start = dur > 0 ? Math.min(Math.max(0, dur - 0.5), rawStart) : rawStart;
  const rawEnd = crop && Number.isFinite(Number(crop.end)) ? Number(crop.end) : null;
  const end = dur > 0 ? (rawEnd && rawEnd > start + 0.4 ? Math.min(dur, rawEnd) : dur) : (rawEnd || 0);
  return { start, end, length: Math.max(0, end - start) };
}

/** The skin's colours, with the win, loss and break-even colours from Style → Money when set. */
function vcPalette(skin, settings, o) {
  const theme = o ? brandThemeOf(o) : 'liquidMidnight', dress = VC_DRESS[theme] || null;
  const base = { ...(VC_SKINS[skin] || VC_SKINS.glass), ...(dress ? { ...dress[skin === 'light' ? 'light' : 'glass'], dress, face: dress.face } : {}) };
  if (o && (dress || (settings && settings.radiusCustom && settings.radiusCustom !== 'theme'))) base.corner = shapeOf({ theme, radiusCustom: settings && settings.radiusCustom }).art;
  // win, loss and break-even as the rest of Vision shows them, on the card's own Night or Day side; base Vision has no pair and keeps the card's
  const money = moneyColours(settings || {}, { theme, mode: skin === 'light' ? 'light' : 'dark' });
  return { ...base, up: money.up || base.up, down: money.down || base.down, even: money.even || base.even };
}

/** Waits for Vision's fonts, so no card is drawn in a fallback face. */
async function vcFonts(plugin) {
  try { if (plugin && plugin.loadFonts) await plugin.loadFonts(); } catch { /* fallbacks are drawn */ }
  try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch { /* same */ }
}

/** The one floor for small text on a share card: 10.4 px when a card W wide is seen 402 px wide, as on a phone (28 px
 *  at 1080, 31 px on the 16:9 card). A card marks its canvas with it (ctx.vcFloor), so whatever shrinks to fit stops
 *  there; what draws with no card round it (Wrapped's labels) keeps its own sizes. */
const vcFloor = (W) => Math.round((W * 10.4) / 402);
const vcFloorOf = (ctx) => (Number.isFinite(ctx.vcFloor) ? ctx.vcFloor : 0);

/** The largest size (≤ max) at which `text` fits `width`, never under the card's floor. */
function vcFit(ctx, text, font, max, width, min = vcFloorOf(ctx) || 8) {
  const top = Math.max(max, vcFloorOf(ctx));
  let size = top;
  ctx.font = font(size);
  const w = ctx.measureText(text).width;
  if (w > width) size = Math.max(min, Math.floor(top * (width / w)));
  ctx.font = font(size);
  while (size > min && ctx.measureText(text).width > width) { size -= 1; ctx.font = font(size); }
  return size;
}

/** `text` in the current font, ended with an ellipsis when it is wider than `width`. */
function vcClip(ctx, text, width) {
  const t = String(text);
  if (ctx.measureText(t).width <= width) return t;
  const chars = [...t];
  while (chars.length > 1 && ctx.measureText(`${chars.join('').trimEnd()}…`).width > width) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** `text` in the current font on at most `max` lines of `width`, the last one ended with an ellipsis. */
function vcWrap(ctx, text, width, max = Infinity) {
  const lines = quoteCardLines(ctx, text, width);
  if (lines.length > max) lines.splice(max - 1, lines.length, lines.slice(max - 1).join(' '));
  return lines.map((l) => vcClip(ctx, l, width));
}

/** Text spaced out (micro-labels), drawn from x to the right or, with align 'right', ending at x. */
function vcTracked(ctx, text, x, y, track, align = 'left') {
  const chars = [...String(text)];
  const total = chars.reduce((w, c) => w + ctx.measureText(c).width, 0) + track * Math.max(0, chars.length - 1);
  let cx = align === 'right' ? x - total : x;
  ctx.textAlign = 'left';
  for (const c of chars) { ctx.fillText(c, cx, y); cx += ctx.measureText(c).width + track; }
  return total;
}

/** The theme's own monospaced face, for the micro-labels. */
/** trueLAB's cards speak in sentences: one face, no capitals, no spread letters. */
const vcPlain = () => !!(VC_DRESS[brandThemeOf(null)] || {}).plain;
const vcSaid = (text) => (vcPlain() ? String(text) : String(text).toUpperCase());
const vcTrack = () => (vcPlain() ? 0 : 0.14);
const vcMono = () => (vcPlain() ? VC_SANS : VC_DRESS[brandThemeOf(null)] ? "'TJ JetBrains Mono', 'TJ Geist Mono', ui-monospace, monospace" : VC_MONO);
/** How wide vcLabel draws `text`. */
function vcLabelWidth(ctx, text, size) { ctx.font = `500 ${size}px ${vcMono()}`; const t = vcSaid(text); return ctx.measureText(t).width + size * vcTrack() * t.length; }
/** The least space between a label's letters when room is short (em). */
const VC_TIGHT = 0;
/** Whether vcLabel can say all of `text` in `width` at `size`, closing its letters up if it has to. */
function vcLabelFits(ctx, text, size, width) {
  ctx.font = `500 ${size}px ${vcMono()}`;
  const t = vcSaid(text);
  return ctx.measureText(t).width + size * Math.min(vcTrack(), VC_TIGHT) * Math.max(0, t.length - 1) <= width;
}
/** A label on at most `max` lines of `width` (each line is then drawn by vcLabel, which ends a long one). */
function vcLabelLines(ctx, text, size, width, max = 2) {
  const lines = [];
  let line = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && !vcLabelFits(ctx, next, size, width)) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length > max) lines.splice(max - 1, lines.length, lines.slice(max - 1).join(' '));
  return lines;
}

/** A micro-label (Geist Mono, upper case, tracked) that fits `width` when given: on a card it never goes under the
 *  floor, it closes its letters up and then ends with an ellipsis; with no floor it shrinks. */
function vcLabel(ctx, text, x, y, size, colour, align = 'left', width = 0) {
  const floor = vcFloorOf(ctx);
  let t = vcSaid(text), track = vcTrack();
  let s = Math.max(size, floor);
  const mono = vcMono();
  ctx.font = `500 ${s}px ${mono}`;
  const span = () => ctx.measureText(t).width + s * track * Math.max(0, t.length - 1);
  while (width && s > (floor || 9) && span() > width) { s -= 1; ctx.font = `500 ${s}px ${mono}`; }
  if (floor && width && span() > width) {
    track = Math.min(track, Math.max(Math.min(track, VC_TIGHT), (width - ctx.measureText(t).width) / (s * Math.max(1, t.length - 1))));
    const chars = [...t];
    while (chars.length > 1 && span() > width) { chars.pop(); t = `${chars.join('').trimEnd()}…`; }
  }
  ctx.fillStyle = colour;
  ctx.textBaseline = 'alphabetic';
  return vcTracked(ctx, t, x, y, s * track, align);
}

function vcRound(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

/** The frame every Vision card shares: a flat skin, Inter Tight wordmark, date and one top divider.
 *  Returns the box the card's middle goes in: { x, y, w, h, u } (u: one unit, 1% of the card's short-side measure). */
/** A still picture scaled and cropped to the card once, then reused: a replay redraws the card every frame, and scaling
 *  a 12-megapixel photo each time dropped frames. Null for a video (its frames change) or with no document to cache in. */
const VC_PICTURE_CACHE = new WeakMap();
function vcPictureAt(picture, r, W, H) {
  if (typeof document === 'undefined' || (typeof HTMLVideoElement !== 'undefined' && picture instanceof HTMLVideoElement)) return null;
  const key = [r.sx, r.sy, r.cw, r.ch, W, H].join(',');
  const hit = VC_PICTURE_CACHE.get(picture);
  if (hit && hit.key === key) return hit.canvas;
  const c = document.createElement('canvas');
  const cx = c && c.getContext && c.getContext('2d');
  if (!cx) return null;
  c.width = W; c.height = H;
  cx.drawImage(picture, r.sx, r.sy, r.cw, r.ch, 0, 0, W, H);
  VC_PICTURE_CACHE.set(picture, { key, canvas: c });
  return c;
}
/** The Glass blur option of a share card: a frosted pane over whatever is painted so far, blurred under it. `through`
 *  (a moving background painted by the video itself) leaves only the tint. */
function vcGlass(ctx, W, H, light, through) {
  const short = Math.min(W, H);
  const m = Math.round(short * 0.035), round = (shapeNow().out * short) / 1050;
  const pane = () => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(m, m, W - m * 2, H - m * 2, round); else ctx.rect(m, m, W - m * 2, H - m * 2); };
  ctx.save();
  pane();
  ctx.clip();
  const from = ctx.canvas;
  if (!through && from) {
    if (typeof ctx.filter === 'string') {
      ctx.filter = `blur(${Math.round(short * 0.03 * (from.width / W))}px)`;
      ctx.drawImage(from, 0, 0, from.width, from.height, 0, 0, W, H);
      ctx.filter = 'none';
    } else if (typeof document !== 'undefined') { // no canvas filters (iPhone): shrink and stretch back
      const small = document.createElement('canvas');
      small.width = Math.max(1, Math.round(W / 28));
      small.height = Math.max(1, Math.round(H / 28));
      small.getContext('2d').drawImage(from, 0, 0, small.width, small.height);
      ctx.drawImage(small, 0, 0, W, H);
    }
  }
  ctx.fillStyle = light ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  ctx.save();
  pane();
  ctx.lineWidth = Math.max(1, short * 0.0015);
  ctx.strokeStyle = light ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.18)';
  ctx.stroke();
  ctx.restore();
}

function vcFrame(ctx, W, H, pal, skin, opts = {}) {
  const { right, picture, dim, crop } = opts;
  const u = Math.min(W, H * 1.25) / 100; // 16:9 cards keep readable type instead of shrinking to their height
  const pad = Math.round(Math.min(W, H) * 0.075);
  ctx.save();
  const through = picture === SEE_THROUGH;
  const hasPic = !through && picture && (picture.videoWidth || picture.width);
  if (through) {
    ctx.clearRect(0, 0, W, H);
  } else if (hasPic) {
    const sw = picture.videoWidth || picture.width, sh = picture.videoHeight || picture.height;
    const r = vcVideoCropRect(sw, sh, W, H, crop);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);
    const still = vcPictureAt(picture, r, W, H);
    if (still) ctx.drawImage(still, 0, 0, W, H);
    else ctx.drawImage(picture, r.sx, r.sy, r.cw, r.ch, 0, 0, W, H);
  } else {
    ctx.fillStyle = skin === 'glass' ? '#000000' : pal.bg;
    ctx.fillRect(0, 0, W, H);
  }
  if (through || hasPic) {
    const shade = typeof dim === 'number' && Number.isFinite(dim) ? Math.max(0, Math.min(0.92, dim)) : 0.55;
    if (skin === 'light') {
      ctx.fillStyle = `rgba(247,246,242,${shade})`;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = `rgba(0,0,0,${shade})`;
      ctx.fillRect(0, 0, W, H);
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, 'rgba(0,0,0,0.32)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.08)');
      grad.addColorStop(1, 'rgba(0,0,0,0.48)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }
  }
  if (opts.groundOnly) { ctx.restore(); return null; } // a theme card draws the rest itself (22i)
  if (opts.glass) vcGlass(ctx, W, H, skin === 'light', through);
  const floor = vcFloor(W);
  ctx.vcFloor = floor;
  const micro = Math.max(floor, Math.round(u * 2.2));
  const headY = pad + micro;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const markW = drawBrand(ctx, pad, headY, Math.round(micro * 1.2), pal.ink);
  if (right) vcLabel(ctx, right, W - pad, headY, micro, pal.muted, 'right', W - pad * 2 - markW - micro * 2);
  ctx.fillStyle = pal.line;
  ctx.fillRect(pad, headY + micro * 1.1, W - pad * 2, 1);
  ctx.restore();
  const top = headY + micro * 1.1 + u * (W / H > 1.4 ? 3 : 5); // a short card gives the room to what is under the line
  return { x: pad, y: top, w: W - pad * 2, h: H - pad - top, u, micro };
}

function vcAlpha(hex, a) {
  const n = parseInt(String(hex).slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** The first of `spots` ([x, baseline]) where a label `tw` wide and `ls` tall sits inside the box with the line
 *  (`path`, points) outside it; when none is free, the one the line crosses least. */
function vcClearSpot(box, path, x, y, dot, tw, ls, spots, taken = []) {
  let best = spots[0], least = Infinity;
  for (const [lx, ly] of spots) {
    if (lx < box.x - 1 || lx + tw > box.x + box.w + 1 || ly - ls < box.y - ls * 1.6 || ly > box.y + box.h + ls * 1.6) continue;
    const l = lx - 3, r = lx + tw + 3, t = ly - ls - 1, b = ly + 4;
    // another label or dot (`taken`) there is worse than any stretch of line
    let hits = taken.some((a) => l < a.x1 && r > a.x0 && t < a.y1 && b > a.y0) ? 1e6 : 0;
    for (let i = 1; i < path.length; i++) {
      const p = path[i - 1], q = path[i];
      if (Math.max(p.x, q.x) < l || Math.min(p.x, q.x) > r) continue;
      const n = Math.max(2, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 3));
      for (let k = 0; k <= n; k++) { const px = p.x + (q.x - p.x) * k / n, py = p.y + (q.y - p.y) * k / n; if (px > l && px < r && py > t && py < b) hits++; }
    }
    if (hits < least) { least = hits; best = [lx, ly]; }
    if (!hits) break;
  }
  return best;
}

/** Draws a dot and its quiet ENTRY / EXIT micro-label clamped inside `box`, clear of the rects in `taken`. */
function vcMarkDot(ctx, box, x, y, dot, pal, tone, filled, tag, below, micro, path = null, taken = []) {
  ctx.beginPath();
  ctx.arc(x, y, dot, 0, Math.PI * 2);
  ctx.fillStyle = filled ? tone : pal.bg;
  ctx.fill();
  ctx.lineWidth = Math.max(2, box.h / 70);
  ctx.strokeStyle = tone;
  ctx.stroke();
  if (!tag) return;
  const ls = vcTagSize(micro, vcFloorOf(ctx));
  ctx.font = `500 ${ls}px ${vcPlain() ? VC_SANS : VC_MONO}`;
  const plain = vcPlain(), up = plain ? tlCase(tag) : tag.toUpperCase();
  const track = plain ? 0 : ls * 0.12;
  const tw = [...up].reduce((w, c) => w + ctx.measureText(c).width, 0) + track * Math.max(0, up.length - 1);
  let lx = Math.max(box.x, Math.min(box.x + box.w - tw, x - tw / 2));
  let ly = below
    ? (y + dot + ls + 4 <= box.y + box.h ? y + dot + ls + 4 : Math.max(box.y + ls, y - dot - 6))
    : (y - dot - 6 >= box.y + ls ? y - dot - 6 : Math.min(box.y + box.h, y + dot + ls + 4));
  // the line may run through that spot: take the first side of the dot it leaves clear
  if ((path && path.length > 1) || taken.length) {
    const spot = vcClearSpot(box, path || [], x, y, dot, tw, ls, [[lx, ly], ...[[-tw / 2, below ? -dot - 6 : dot + ls + 4], [dot + 8, ls * 0.36], [-dot - 8 - tw, ls * 0.36], [dot + 5, -dot - 3], [-dot - 5 - tw, -dot - 3], [dot + 5, dot + ls], [-dot - 5 - tw, dot + ls], [-tw / 2, -dot - ls - 8], [-tw / 2, dot + ls * 2 + 8]].map(([dx, dy]) => [x + dx, y + dy])], taken);
    lx = spot[0]; ly = spot[1];
  }
  taken.push({ x0: lx, x1: lx + tw, y0: ly - ls, y1: ly + 4 });
  ctx.fillStyle = filled ? tone : pal.muted;
  ctx.textBaseline = 'alphabetic';
  vcTracked(ctx, up, lx, ly, track, 'left');
}

/** A price line in a box: the trade's stretch in the result's colour, dots and labels at the entry and exit. */
function vcPriceLine(ctx, box, chart, t, pal, tone, progress = 1, micro = 11, opts = {}) {
  const raw = (chart && chart.points) || [];
  if (raw.length < 2) return false;
  // the stretch around the trade, passing through the trade's own entry and exit
  const view = chartWindow(raw, t, chart.plan, 'tight');
  const pts = view.points, marks = view;
  if (pts.length < 2) return false;
  const drawn = easeInOut(Math.max(0, Math.min(1, progress / 0.75)));
  const levels = opts.levels || [];
  const { lo, hi } = vcPriceSpan(pts.map((p) => p.price), levels);
  const marksOn = opts.marks !== false;
  const first = pts[0].ms, span = pts[pts.length - 1].ms - first;
  const X = (i) => box.x + (span > 0 ? (pts[i].ms - first) / span : i / (pts.length - 1)) * box.w;
  const Y = (v) => box.y + box.h - ((v - lo) / (hi - lo)) * box.h;
  const dot = Math.max(4, box.h / 26);
  ctx.save();
  if (drawn < 1) { ctx.beginPath(); ctx.rect(box.x - dot * 2, box.y - dot * 2 - micro, dot * 4 + box.w * drawn, box.h + dot * 4 + micro * 2); ctx.clip(); }
  // where the entry and exit dots go: on the line, but held apart when a quick trade would put one on top of the other
  const both = marks.entry >= 0 && marks.exit > marks.entry;
  const at = both ? vcMarkSpread(X(marks.entry), Y(pts[marks.entry].price), X(marks.exit), Y(pts[marks.exit].price), dot) : null;
  const room = [], spot = (x, y) => ({ x0: x - dot, x1: x + dot, y0: y - dot, y1: y + dot }), taken = [];
  if (marksOn && marks.entry >= 0) {
    const ex = at ? at.ex : X(marks.entry), ey = at ? at.ey : Y(pts[marks.entry].price);
    room.push(vcMarkRoom(ex, ey, dot, micro, vcFloorOf(ctx))); taken.push(spot(ex, ey));
    if (at) { room.push(vcMarkRoom(at.xx, at.xy, dot, micro, vcFloorOf(ctx))); taken.push(spot(at.xx, at.xy)); }
  }
  // the entry price as a quiet hairline, so SL, entry and TP read as three levels
  if (marks.entry >= 0 && levels.length) { ctx.fillStyle = pal.line; ctx.fillRect(box.x, Math.round(Y(pts[marks.entry].price)), box.w, 1); }
  taken.push(...(vcLevelLines(ctx, box, levels, Y, pal, micro, room, pts.map((p, i) => ({ x: X(i), y: Y(p.price) }))) || []));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, box.h / 90);
  ctx.strokeStyle = vcAlpha(pal.ink.startsWith('#') ? pal.ink : '#888888', 0.42);
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(X(i), Y(p.price)) : ctx.moveTo(X(i), Y(p.price))));
  ctx.stroke();
  if (marks.entry >= 0 && marks.exit > marks.entry) {
    ctx.strokeStyle = tone;
    ctx.lineWidth *= 1.6;
    ctx.beginPath();
    for (let i = marks.entry; i <= marks.exit; i++) (i === marks.entry ? ctx.moveTo(X(i), Y(pts[i].price)) : ctx.lineTo(X(i), Y(pts[i].price)));
    ctx.stroke();
    const goUp = pts[marks.exit].price >= pts[marks.entry].price;
    // the line as drawn, and the other dot, so neither label lands on them
    const path = pts.map((p, i) => ({ x: X(i), y: Y(p.price) }));
    if (!marksOn) { ctx.restore(); return true; }
    if (X(marks.entry) <= box.x + box.w * drawn + 0.5) vcMarkDot(ctx, box, at.ex, at.ey, dot, pal, tone, false, tx('Entry'), goUp, micro, path, taken);
    if (X(marks.exit) <= box.x + box.w * drawn + 0.5) vcMarkDot(ctx, box, at.xx, at.xy, dot, pal, tone, true, tx('Exit'), !goUp, micro, path, taken);
  } else if (marksOn && marks.entry >= 0 && X(marks.entry) <= box.x + box.w * drawn + 0.5) {
    vcMarkDot(ctx, box, X(marks.entry), Y(pts[marks.entry].price), dot, pal, tone, false, tx('Entry'), true, micro, pts.map((p, i) => ({ x: X(i), y: Y(p.price) })), taken);
  }
  ctx.restore();
  return true;
}

/** Direct Entry → Exit price vector when market bars are unavailable (older trades, weekends, or offline). */
function vcDirectPriceLine(ctx, box, t, pal, tone, progress = 1, micro = 11, opts = {}) {
  const entry = Number(t.entry), exit = Number(t.exit);
  if (t.pnlOnly || !Number.isFinite(entry) || !Number.isFinite(exit)) return false;
  const drawn = easeInOut(Math.max(0, Math.min(1, progress / 0.75)));
  const levels = opts.levels || [];
  const { lo, hi } = vcPriceSpan([entry, exit], levels);
  const Y = (v) => box.y + box.h - ((v - lo) / (hi - lo)) * box.h;
  const x0 = box.x + box.w * 0.14, x1 = box.x + box.w * 0.86;
  const y0 = Y(entry), y1 = Y(exit);
  const dot = Math.max(4, box.h / 26);
  ctx.save();
  const floor = vcFloorOf(ctx);
  const taken = vcLevelLines(ctx, box, levels, Y, pal, micro, opts.marks === false ? [] : [vcMarkRoom(x0, y0, dot, micro, floor), vcMarkRoom(x1, y1, dot, micro, floor)]) || [];
  ctx.fillStyle = pal.line;
  ctx.fillRect(box.x, Math.round(y0), box.w, 1);
  const curX = x0 + (x1 - x0) * drawn, curY = y0 + (y1 - y0) * drawn;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2.2, box.h / 56);
  ctx.strokeStyle = tone;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(curX, curY);
  ctx.stroke();
  const goUp = exit >= entry;
  if (opts.marks === false) { ctx.restore(); return true; }
  vcMarkDot(ctx, box, x0, y0, dot, pal, tone, false, tx('Entry'), goUp, micro, null, taken);
  if (drawn >= 0.99) vcMarkDot(ctx, box, x1, y1, dot, pal, tone, true, tx('Exit'), !goUp, micro, null, taken);
  ctx.restore();
  return true;
}

/** The facts under a trade's result, in order; empty ones are left out. Money is never among them with Hide P&L. */
function vcTradeFacts(t, show = VC_SHOW) {
  const out = [];
  const r = rMultiple(t);
  if (show.prices && !t.pnlOnly && Number.isFinite(Number(t.entry))) out.push(['Entry', tickPrice(t.entry, t)]);
  if (show.prices && !t.pnlOnly && Number.isFinite(Number(t.exit))) out.push(['Exit', tickPrice(t.exit, t)]);
  if (show.size && !t.pnlOnly && t.qty) out.push(['Size', LANG === 'vi' ? sizeText(t).replace(/ lots$/, ' lot') : sizeText(t)]);
  if (show.r && r !== null) out.push(['R', rLabel(r)]);
  if (show.held && t.duration > 0) out.push(['Held', shortDuration(t.duration)]);
  if (show.setup && (t.setups || []).length) out.push(['Setup', t.setups[0]]);
  const rules = tradeRules(t);
  if (show.rules && rules.total) out.push(['Rules kept', `${rules.kept} / ${rules.total}`]);
  return out;
}

const VC_TONE = { win: 'up', loss: 'down', even: 'even' };
const VC_WORD = { win: 'win', loss: 'loss', even: 'break-even' };
const vcSignedR = (r) => (r === null || !Number.isFinite(r) ? '' : rLabel(r));
const vcSignedMoney = signedMoney;

/** How tall a facts grid of `n` figures is. */
function vcGridHeight(n, cellH, gap, cols = 2) {
  const rows = Math.ceil(n / cols);
  return rows ? rows * cellH + (rows - 1) * gap : 0;
}

/** The gap between a facts grid's two columns: wider where only the labels' own width keeps them apart. */
/** A facts grid: two columns of hairline rows (one, `cols`, when a name is too long for half), in every skin (trade
 *  cards carry no boxes). `tight`: the short rows under the result on a wide card. */
function vcFactsGrid(ctx, grid, facts, pal, u, micro, cellH, gap, { cols = 2, tight = false } = {}) {
  const between = Math.max(gap, micro * 0.8);
  const colW = cols === 1 ? grid.w : (grid.w - between) / 2;
  const at = (i, last) => ({ x: grid.x + (i % cols) * (colW + between), y: grid.y + Math.floor(i / cols) * (cellH + gap), w: cols === 2 && i === last && i % 2 === 0 ? grid.w : colW }); // a last fact on its own takes the whole row
  // a value: at its size, down to the floor, then ended with an ellipsis
  const value = (text, weight, face, max, width) => {
    const size = vcFit(ctx, String(text), (s) => `${weight} ${s}px ${face}`, max, width);
    return { size, text: vcClip(ctx, String(text), width) };
  };
  facts.forEach(([label, v], i) => {
    const { x, y, w } = at(i, facts.length - 1);
    ctx.fillStyle = pal.line;
    ctx.fillRect(x, y, w, 1);
    const ly = y + micro * (tight ? 1.35 : 1.9);
    vcLabel(ctx, tx(label), x, ly, micro, pal.muted, 'left', w);
    const fit = value(v, 400, VC_SANS, Math.round(u * 4.2), w);
    ctx.fillStyle = pal.ink;
    ctx.textAlign = 'left';
    ctx.fillText(fit.text, x, tight ? ly + fit.size * 1.2 : y + cellH - u * 1.6 - fit.size * 0.05);
  });
}

/** An equity line in a box: the running result in the tone, a soft fill toward zero and a hairline at zero. */
function vcSpark(ctx, box, values, pal, tone, progress = 1) {
  if (!values || values.length < 2) return false;
  let lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  if (!(hi > lo)) hi = lo + 1;
  const X = (i) => box.x + (i / (values.length - 1)) * box.w;
  const Y = (v) => box.y + box.h - ((v - lo) / (hi - lo)) * box.h;
  const drawn = easeInOut(Math.max(0, Math.min(1, progress / 0.75)));
  const dotR = Math.max(4, box.h / 30);
  const y0 = Y(0);
  ctx.save();
  if (drawn < 1) { ctx.beginPath(); ctx.rect(box.x - dotR * 2, box.y - dotR * 2, dotR * 4 + box.w * drawn, box.h + dotR * 4); ctx.clip(); }
  ctx.fillStyle = pal.line;
  ctx.fillRect(box.x, Math.round(y0), box.w, 1);
  const peakA = pal.tile ? 0.22 : 0.12;
  const g = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
  if (hi > 0 && lo < 0) {
    const z = Math.max(0.01, Math.min(0.99, (y0 - box.y) / (box.h || 1)));
    g.addColorStop(0, vcAlpha(tone, peakA));
    g.addColorStop(z, vcAlpha(tone, 0.02));
    g.addColorStop(1, vcAlpha(tone, peakA));
  } else if (lo < 0) {
    g.addColorStop(0, vcAlpha(tone, 0));
    g.addColorStop(1, vcAlpha(tone, peakA));
  } else {
    g.addColorStop(0, vcAlpha(tone, peakA));
    g.addColorStop(1, vcAlpha(tone, 0));
  }
  ctx.beginPath();
  values.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
  ctx.lineTo(X(values.length - 1), y0);
  ctx.lineTo(X(0), y0);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2, box.h / 70);
  ctx.strokeStyle = tone;
  ctx.beginPath();
  values.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
  ctx.stroke();
  ctx.restore();
  // live tip dot while drawing, settled end dot once complete
  const last = values.length - 1;
  const f = drawn * last;
  const i0 = Math.min(last, Math.floor(f)), i1 = Math.min(last, i0 + 1), frac = f - i0;
  const tipX = drawn >= 1 ? X(last) : X(i0) + (X(i1) - X(i0)) * frac;
  const tipY = drawn >= 1 ? Y(values[last]) : Y(values[i0] + (values[i1] - values[i0]) * frac);
  ctx.save();
  ctx.beginPath();
  ctx.arc(tipX, tipY, dotR, 0, Math.PI * 2);
  ctx.fillStyle = tone;
  ctx.fill();
  ctx.restore();
  return true;
}

/** Bars around a zero line, one per value (a day: one per trade; a week: one per day). A win stands above the line,
 *  a loss hangs below it, each as tall as its size against the largest, so a big win and a small loss look different.
 *  The zero line sits where the largest win and loss put it. `labels` (short, optional) go under the bars. */
function vcBars(ctx, box, values, pal, progress = 1, micro = 11, labels = null, useR = false, face = '') {
  const vals = (values || []).map((v) => (Number.isFinite(v) ? v : 0));
  if (!vals.length) return false;
  const up = Math.max(0, ...vals), down = Math.max(0, ...vals.map((v) => -v));
  // every bar's label when they fit side by side, every second one when they are dense, none when they still collide
  const room = box.w / vals.length;
  // `face`: a theme card's own face for the labels, as written; else the kit's spaced micro-labels
  const across = (l) => { if (!face) return vcLabelWidth(ctx, l, micro); ctx.font = `500 ${micro}px ${face}`; return ctx.measureText(l).width; };
  const widest = labels && labels.length === vals.length ? Math.max(...labels.map(across)) + micro * 0.4 : 0;
  const every = !widest ? 0 : widest <= room ? 1 : widest <= room * 2 ? 2 : 0;
  const labelH = every ? micro * 2 : 0;
  const area = { x: box.x, y: box.y, w: box.w, h: box.h - labelH };
  const span = up + down || 1;
  const zero = area.y + area.h * (up / span || (down ? 0 : 1));
  const grow = easeInOut(Math.max(0, Math.min(1, progress / 0.75)));
  const slot = area.w / vals.length;
  const bw = Math.max(2, Math.min(slot * 0.56, face ? Math.max(area.h * 0.12, micro) : area.h * 0.12)); // a theme card's pills stay round in a short tile
  ctx.save();
  ctx.fillStyle = pal.line;
  ctx.fillRect(area.x, Math.round(zero), area.w, 1);
  vals.forEach((v, i) => {
    const h = (Math.abs(v) / span) * area.h * grow;
    const x = area.x + slot * i + (slot - bw) / 2;
    // R is not dollars: the break-even range (Style > Money) only applies to money
    const tone = pal[VC_TONE[useR ? (v > 0 ? 'win' : v < 0 ? 'loss' : 'even') : vcOutcome(v)]];
    if (h >= 1) {
      vcRound(ctx, x, v >= 0 ? zero - h : zero + 1, bw, h, Math.min(bw / 2, h / 2, 999));
      ctx.fillStyle = tone;
      ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(x + bw / 2, zero, Math.max(2, bw / 4), 0, Math.PI * 2); ctx.fillStyle = tone; ctx.fill();
    }
    if (!every || i % every || !labels[i]) return;
    const foot = box.y + box.h - micro * 0.2;
    if (!face) { vcLabel(ctx, labels[i], x + bw / 2 + vcLabelHalf(ctx, labels[i], micro), foot, micro, pal.muted, 'right'); return; }
    ctx.font = `500 ${micro}px ${face}`;
    ctx.fillStyle = pal.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(labels[i], x + bw / 2, foot);
    ctx.textAlign = 'left';
  });
  ctx.restore();
  return true;
}
/** Half a micro-label's width, to centre it under a bar. */
function vcLabelHalf(ctx, text, size) {
  const t = vcSaid(text);
  ctx.font = `500 ${size}px ${vcMono()}`;
  return (ctx.measureText(t).width + size * vcTrack() * Math.max(0, t.length - 1)) / 2;
}

/** What a period card draws in its middle: a day has one bar per trade in the order taken (an equity line over one
 *  day says little), a week one bar per trading day, and a month its equity line. `null` when there is nothing. */
function vcPeriodChart(trades, unit, useR) {
  const sorted = [...(trades || [])].sort(byTime);
  const value = (t) => { const v = useR ? rMultiple(t) : netPnl(t); return Number.isFinite(v) ? v : 0; };
  if (!sorted.length) return null;
  if (unit === 'day') return { kind: 'bars', values: sorted.map(value), labels: sorted.length <= 12 ? sorted.map((_, i) => String(i + 1)) : null };
  if (unit === 'week') {
    const byDay = new Map();
    for (const t of sorted) byDay.set(t.date, (byDay.get(t.date) || 0) + value(t));
    const days = [...byDay.keys()].sort();
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return { kind: 'bars', values: days.map((d) => byDay.get(d)), labels: days.map((d) => tx(names[new Date(`${d}T12:00:00`).getDay()])) };
  }
  if (sorted.length < 2) return null;
  let run = 0;
  return { kind: 'line', values: [0, ...sorted.map((t) => (run += value(t)))] };
}

/** The layout Vision's cards share: an eyebrow (a big word and a micro tag), the hero figure, the accent word with a
 *  note beside it, an optional line of text, something in the middle (a price line, an equity line, a calendar), then
 *  the facts grid. Wide cards put the facts on the right. What does not fit beside goes under; what does not fit at
 *  all is left out (facts) or ended with an ellipsis; a card with nothing in its middle sets the words halfway down.
 *  `c`: { pal, tone, right, eyebrow, tag, hero, word, wordNote, note, facts, limit, share, middle(ctx, box), middleMax }. */
function vcHeroCard(canvas, o, c) {
  if (vcThemeCard(canvas, o, c)) return;
  const W = o.w, H = o.h;
  const ctx = canvas.getContext('2d');
  const pal = c.pal;
  const box = vcFrame(ctx, W, H, pal, o.skin, { right: c.right, holder: o.holder, tone: c.tone, picture: o.picture, dim: o.dim, crop: o.crop, glass: o.glass, theme: brandThemeOf(o) });
  const face = pal.face || VC_SANS;
  const { u, micro } = box;
  const wide = W / H > 1.4;
  // `sideMiddle`: on a wide card the middle takes the right column and the facts sit under the hero
  const side = wide && c.sideMiddle;
  const share = c.share || (side ? 0.44 : 0.5); // of a wide card, the right column
  const left = wide ? { x: box.x, y: box.y, w: box.w * (1 - share - (side ? 0.06 : 0.05)), h: box.h } : box;
  const right = wide ? { x: box.x + box.w * (1 - share), y: box.y, w: box.w * share, h: box.h } : null;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const words = []; // the top block: drawn once its height is known, `dy` further down when it has the room to itself
  const say = (text, x, y, font, colour) => words.push((dy) => { ctx.font = font; ctx.fillStyle = colour; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(text, x, y + dy); });
  const label = (text, x, y, width) => words.push((dy) => vcLabel(ctx, text, x, y + dy, micro, pal.muted, 'left', width));
  // the eyebrow
  let y = left.y + micro;
  const eyebrow = String(c.eyebrow || '');
  // `avatar`: { img, initial } — a round picture before the eyebrow (the profile card)
  const av = c.avatar ? Math.round(u * (wide ? 8 : 7.4)) : 0;
  const avW = av ? av + micro * 1.1 : 0;
  const ebFont = (s) => `500 ${s}px ${face}`;
  const ebMax = Math.round(u * (wide ? 5.4 : 4.6));
  let ebSize = vcFit(ctx, eyebrow, ebFont, ebMax, left.w * (c.tag ? 0.7 : 1) - avW);
  let ebText = vcClip(ctx, eyebrow, left.w * (c.tag ? 0.7 : 1) - avW), ebW = ctx.measureText(ebText).width;
  const beside = !!c.tag && vcLabelFits(ctx, c.tag, micro, left.w - avW - ebW - micro * 1.2);
  if (c.tag && !beside) { // the tag goes under, so the name has the line to itself
    ebSize = vcFit(ctx, eyebrow, ebFont, ebMax, left.w - avW);
    ebText = vcClip(ctx, eyebrow, left.w - avW); ebW = ctx.measureText(ebText).width;
  }
  const ex = left.x + avW;
  if (av) {
    y += Math.max(0, av / 2 - micro); // the picture's top sits on the frame line's gap
    const cx = left.x + av / 2, at = y;
    words.push((dy) => {
      const cy = at + dy;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, av / 2, 0, Math.PI * 2);
      ctx.clip();
      if (c.avatar.img) ctx.drawImage(c.avatar.img, cx - av / 2, cy - av / 2, av, av);
      else {
        ctx.fillStyle = vcAlpha(pal.ink, 0.12);
        ctx.fillRect(cx - av / 2, cy - av / 2, av, av);
        ctx.fillStyle = pal.ink;
        ctx.font = `500 ${Math.max(micro, Math.round(av * 0.44))}px ${face}`;
        ctx.textAlign = 'center';
        ctx.fillText(String(c.avatar.initial || '').slice(0, 1).toUpperCase(), cx, cy + av * 0.16);
        ctx.textAlign = 'left';
      }
      ctx.restore();
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, av / 2, 0, Math.PI * 2);
      ctx.stroke();
    });
  }
  const ebY = y + ebSize * 0.35;
  say(ebText, ex, ebY, ebFont(ebSize), pal.ink);
  if (beside) label(c.tag, ex + ebW + micro * 1.2, ebY, left.w);
  y += Math.max(ebSize * 0.35, av / 2);
  let low = Math.max(ebY, y); // where the last thing drawn ends
  if (c.tag && !beside) {
    for (const line of vcLabelLines(ctx, c.tag, micro, left.w, wide ? 1 : 2)) {
      y += micro * 1.5;
      label(line, left.x, y, left.w);
      low = y;
    }
  }
  y += u * (wide ? 2.5 : 3);
  // the hero figure (never clipped: it shrinks to the column)
  if (c.hero) {
    const heroFont = (s) => `200 ${s}px ${face}`;
    const size = vcFit(ctx, c.heroFit || c.hero, heroFont, Math.round(u * (c.heroMax || (wide ? 15 : 19))), left.w);
    const x = left.x - size * 0.03;
    y += size * 0.8;
    say(c.hero, x, y, heroFont(size), pal.ink);
    low = y + size * 0.15;
    y += Math.max(u * 1.5, size * 0.15); // clear of the figure's comma
  }
  // the accent word in the tone, with its note
  const accSize = c.hero ? Math.round(u * (wide ? 6 : 6.4)) : Math.round(u * 16);
  const accFont = (s) => `700 ${s}px ${pal.face || VC_ACCENT}`;
  y += accSize * 0.85;
  const accFit = vcFit(ctx, c.word || '', accFont, accSize, left.w);
  const word = vcClip(ctx, c.word || '', left.w), wordW = ctx.measureText(word).width;
  const noteBeside = !!c.wordNote && vcLabelFits(ctx, c.wordNote, micro, left.w - wordW - micro * 1.4);
  say(word, left.x, y, accFont(accFit), c.tone);
  if (noteBeside) label(c.wordNote, left.x + wordW + micro * 1.4, y, left.w - wordW - micro * 1.4);
  low = y + accFit * 0.22;
  y += accFit * 0.35;
  if (c.wordNote && !noteBeside) {
    for (const line of vcLabelLines(ctx, c.wordNote, micro, left.w, 2)) {
      y += micro * 1.4;
      label(line, left.x, y, left.w);
      low = y;
    }
  }
  y += u * (wide ? 2.5 : 4);
  // a line of your own words: one line while it can stay readable, then wrapped
  if (c.note) {
    const noteFont = (s) => `400 ${s}px ${face}`;
    const ns = vcFit(ctx, c.note, noteFont, Math.round(u * 3.4), left.w);
    const lines = vcWrap(ctx, c.note, left.w, wide || W === H ? 2 : 3);
    y += ns * 0.4;
    lines.forEach((line, i) => {
      if (i) y += ns * 1.3;
      say(line, left.x, y, noteFont(ns), pal.muted);
    });
    low = y + ns * 0.25;
    y += u * 3.5;
  }
  // the facts, then the middle in what is left
  const limit = c.limit ?? (wide ? 6 : W === H ? 4 : 6);
  const all = c.facts || [];
  // when not every fact fits, the one the accent word's note already says (R) is the first to go
  const lean = c.wordNote ? all.filter(([, v]) => v !== c.wordNote) : all;
  const gap = u * (side ? 1.2 : 1.6);
  const colW = ((side ? left.w : wide ? right.w : box.w) - Math.max(gap, micro * 0.8)) / 2;
  // a name too long for half the grid: under the hero of a wide card the facts then stand one to a row
  const long = ([k]) => !vcLabelFits(ctx, tx(k), micro, colW);
  const cols = side && all.slice(0, limit).some(long) ? 1 : 2;
  // elsewhere that fact takes a whole row of its own (the last, alone) or gives its place to the next one: never cut
  const take = (n) => {
    const pool = n < all.length ? lean : all, first = pool.slice(0, n);
    if (cols === 1 || !first.some(long)) return first;
    const short = pool.filter((f) => !long(f)).slice(0, n), one = first.find(long);
    if (short.length % 2 === 0 && short.length < n) return [...short, one];
    return short.length === n && n % 2 ? [...short.slice(0, n - 1), one] : short;
  };
  let shown = take(Math.min(limit, all.length));
  const valueSize = Math.max(Math.round(u * 4.2), Math.round(micro * 1.15));
  // under the hero of a wide card the rows are short
  const cellH = side ? Math.round(micro * 1.7 + valueSize * 1.2)
    : Math.max(u * (wide ? 9.6 : 10.5) * (pal.tile ? 1.22 : 1.12), micro * 2.1 + valueSize * 1.2 + u * 1.6);
  const fewer = () => { const n = shown.length; shown = take(cols === 1 ? n - 1 : n - (n % 2 || 2)); };
  const place = () => {
    const gridH = vcGridHeight(shown.length, cellH, gap, cols);
    const grid = side ? { x: left.x, y: box.y + box.h - gridH, w: left.w }
      : wide ? { x: right.x, y: right.y + (right.h - gridH) / 2, w: right.w } : { x: box.x, y: box.y + box.h - gridH, w: box.w };
    return { grid, space: ((wide && !side) || !shown.length ? box.y + box.h : grid.y - u * 4) - y }; // no facts: the middle has the foot too
  };
  let { grid, space } = place();
  // `middleMin` (in u): the middle keeps at least this much height, a row of facts giving way for it
  if (c.middle && !wide && c.middleMin) while (space < u * c.middleMin && shown.length > 2) { fewer(); ({ grid, space } = place()); }
  // facts give way, a row at a time, rather than run into the words above them
  if (side || !wide) while (shown.length && grid.y < low + u) { fewer(); ({ grid, space } = place()); }
  if (c.middle && !side && !wide && space <= u * 10) while (shown.length && space <= u * 10) { fewer(); ({ grid, space } = place()); }
  const drawMiddle = !!c.middle && (side || space > u * 10);
  // with nothing in the middle, the words stand halfway between the top and what is under them
  const foot = shown.length && (side || !wide) ? grid.y : box.y + box.h;
  const dy = drawMiddle ? 0 : Math.max(0, (foot - low - micro * 0.6) / 2);
  words.forEach((draw) => draw(dy));
  ctx.textAlign = 'left';
  if (drawMiddle) c.middle(ctx, side ? right : { x: left.x, y: y + u, w: left.w, h: Math.min(space - u * 2, c.middleMax || u * 30) }, { u, micro });
  vcFactsGrid(ctx, grid, shown, pal, u, micro, cellH, gap, { cols, tight: side });
}

/** A figure on its way up: whole while the final one is whole, so it never grows wider than where it lands. */
const vcCount = (v, f) => (f >= 1 ? v : Math.abs(v - Math.round(v)) < 0.005 ? Math.round(v * f) : Math.round(v * f * 100) / 100);

/** The trade P&L card. `o`: { w, h, skin, settings, hideMoney, chart (price data or null), showChart, holder }. */
function drawVisionTradeCard(canvas, t, o) {
  const pnl = netPnl(t);
  const rVal = rMultiple(t);
  const r = vcSignedR(rVal);
  // the count-up, in every finish; the type is fitted on the final figure (heroFit)
  const progress = o.progress === undefined ? 1 : o.progress;
  const counted = easeOut(progress);
  const heroFit = o.hideMoney ? r : vcSignedMoney(pnl);
  const hero = progress >= 1 ? heroFit : o.hideMoney ? (r ? vcSignedR(rVal * counted) : r) : vcSignedMoney(vcCount(pnl, counted));
  if ((o.finish === 'monopo' || o.finish === 'studio') && typeof drawEditorialCard === 'function') {
    const sub = [String(t.symbol || '').toUpperCase(), String(t.direction || '').toUpperCase(), Array.isArray(t.setups) && t.setups[0] ? t.setups[0] : ''].filter(Boolean).join('  ·  ');
    const out = vcOutcome(pnl), show = vcShown(o.settings);
    drawEditorialCard(canvas, {
      kicker: `VISION · ${tx('Trade')}`,
      right: [show.date && t.date, show.time && t.time].filter(Boolean).join(' · '),
      badge: [t.direction && tx(String(t.direction).toUpperCase() === 'SHORT' ? 'Short' : 'Long'), tx(VC_WORD[out])].filter(Boolean).join(' · '),
      hero: hero || '—', heroFit: heroFit || '—', sub, isWin: out !== 'loss',
      // the same choices as the theme's card: prices, size, R and hold as ticked, the line with its entry and exit
      facts: vcTradeFacts(t, show),
      middle: !o.showChart || t.pnlOnly ? null : (ctx, b, k) => {
        const line = { levels: vcLevels(t, show), marks: show.marks }, tone = k.pal[VC_TONE[out]];
        if (o.chart && o.chart.points && o.chart.points.length >= 2 && vcPriceLine(ctx, b, o.chart, t, k.pal, tone, progress, k.micro, line)) return;
        vcDirectPriceLine(ctx, b, t, k.pal, tone, progress, k.micro, line);
      },
    }, o);
    return;
  }
  const pal = vcPalette(o.skin, o.settings, o);
  const outcome = vcOutcome(pnl);
  const tone = pal[VC_TONE[outcome]];
  const side = String(t.direction || '').toUpperCase();
  const show = vcShown(o.settings);
  const line = { levels: vcLevels(t, show), marks: show.marks };
  const tag = side ? tx(side === 'SHORT' ? 'Short' : 'Long') : '';
  vcHeroCard(canvas, o, {
    pal, tone, outcome,
    right: [show.date && t.date, show.time && t.time].filter(Boolean).join(' · '),
    eyebrow: t.symbol,
    file: [t.symbol, show.date && t.date],
    tag, titleTag: tag,
    line: !o.showChart || t.pnlOnly ? null : { trade: t, chart: o.chart, loading: o.loading, progress, ...line },
    hero, heroFit,
    word: tx(VC_WORD[outcome]),
    wordNote: o.hideMoney || !show.r ? '' : r,
    facts: vcTradeFacts(t, show).filter(([k]) => !(k === 'R' && o.hideMoney && hero)),
    sideMiddle: !!o.showChart && !t.pnlOnly, // chart first: on a wide card the line takes the right column, the facts sit under the result
    middleMin: 24, middleMax: o.h * 0.5, // the price line gets a tall band, so a trade reads as a move and not a flat stroke
    middle: !o.showChart || t.pnlOnly ? null : (ctx, b, k) => {
      const m = (k && k.micro) || 11;
      // the fetched line when it draws, the trade's own entry and exit otherwise (a share card never goes without its line)
      if (o.chart && o.chart.points && o.chart.points.length >= 2 && vcPriceLine(ctx, b, o.chart, t, pal, tone, progress, m, line)) return true;
      if (o.loading) { vcLabel(ctx, tx('Loading price line…'), b.x, b.y + b.h / 2, m, pal.muted, 'left', b.w); return true; }
      return vcDirectPriceLine(ctx, b, t, pal, tone, progress, m, line);
    },
  });
}

/** What the Share day / week / month card says, rules kept first: periodFacts plus rules, worst trade and winning days. */
function vcPeriodFacts(d, useR) {
  const fmt = (v) => (useR ? vcSignedR(v) : vcSignedMoney(v));
  const out = [];
  if (!d.count) return out;
  if (d.rules && d.rules.total) out.push(['Rules kept', `${d.rules.kept} / ${d.rules.total}`]);
  out.push(['Win rate', `${Math.round(d.winRate)}%`]);
  if (d.bestValue !== null && Number.isFinite(d.bestValue)) out.push(['Best trade', fmt(d.bestValue)]);
  if (d.count > 1 && d.worstValue !== null && Number.isFinite(d.worstValue)) out.push(['Worst trade', fmt(d.worstValue)]);
  if (d.days > 1) out.push(['Winning days', `${d.greenDays} / ${d.days}`]);
  return out;
}

/** Worst trade and winning days for the period card (periodFacts has the rest). */
function vcPeriodExtra(trades, useR) {
  const value = (t) => (useR ? rMultiple(t) : netPnl(t));
  const worst = trades.length ? trades.reduce((a, t) => (netPnl(t) < netPnl(a) ? t : a), trades[0]) : null;
  const byDay = new Map();
  for (const t of trades) byDay.set(t.date, toCent((byDay.get(t.date) || 0) + netPnl(t)));
  return { worstValue: worst ? value(worst) : null, days: byDay.size, greenDays: [...byDay.values()].filter((v) => vcOutcome(v) === 'win').length };
}

/** The Share day / week / month card. `d`: periodFacts + { label, title, rules, message }; `o` as for the trade card. */
function drawVisionPeriodCard(canvas, d, o) {
  if ((o.finish === 'monopo' || o.finish === 'studio') && typeof drawEditorialCard === 'function') {
    const useR = !!d.useR;
    const fmt = (v) => (v === null || !Number.isFinite(v) ? '—' : useR ? vcSignedR(v) : vcSignedMoney(v));
    const progress = o.progress === undefined ? 1 : o.progress, prog = easeOut(progress);
    const heroFit = d.count ? fmt(d.total) : fmt(0);
    const hero = progress >= 1 || !d.count || !Number.isFinite(d.total) ? heroFit : useR ? vcSignedR(d.total * prog) : vcSignedMoney(vcCount(d.total, prog));
    drawEditorialCard(canvas, {
      kicker: `VISION · ${tx(d.label || 'Day')}`,
      right: d.title || '',
      badge: !d.count ? tx('No trades') : d.total === null ? tx('No R yet') : `${tx(d.label || 'Day')} · ${tx(d.total > 0 ? 'win' : d.total < 0 ? 'loss' : 'break-even')}`,
      hero, heroFit,
      sub: d.message || `${d.count} ${tx(d.count === 1 ? 'trade' : 'trades')}`,
      isWin: d.count > 0 && d.total > 0,
      equity: d.equity || [],
      middle: d.total !== null && d.chart && d.chart.kind === 'bars' ? (ctx, b, k) => vcBars(ctx, b, d.chart.values, k.pal, progress, k.micro, d.chart.labels, useR) : null,
      facts: vcPeriodFacts(d, useR),
    }, o);
    return;
  }
  const pal = vcPalette(o.skin, o.settings, o);
  const useR = !!d.useR;
  const known = d.total !== null && Number.isFinite(d.total);
  const outcome = !d.count || !known ? 'even' : useR ? (d.total > 0 ? 'win' : d.total < 0 ? 'loss' : 'even') : vcOutcome(d.total);
  const tone = pal[VC_TONE[outcome]];
  const prog = easeOut(o.progress === undefined ? 1 : o.progress);
  const tag = d.count ? `${d.count} ${tx(d.count === 1 ? 'trade' : 'trades')}` : '';
  const moved = o.progress === undefined ? 1 : o.progress;
  const bars = known && d.chart && d.chart.kind === 'bars' ? d.chart : null;
  const run = d.chart ? d.chart.values : d.equity;
  vcHeroCard(canvas, o, {
    pal, tone, outcome,
    right: vcShown(o.settings).date ? d.title : '',
    eyebrow: tx(d.label),
    file: [String((vcShown(o.settings).date && d.title) || tx(d.label)).split(' · ')[0]],
    tag, more: tag,
    bars: bars ? { values: bars.values, labels: bars.labels, useR, progress: moved } : null,
    curve: known && !bars && run && run.length >= 2 ? { values: run, progress: moved } : null,
    hero: !d.count ? '' : !known ? '—' : (useR ? vcSignedR(d.total * prog) : vcSignedMoney(vcCount(d.total, prog))),
    heroFit: d.count ? (!known ? '—' : useR ? vcSignedR(d.total) : vcSignedMoney(d.total)) : '',
    // no stop on any of these trades: there is no R to call a win, a loss or break-even
    word: !d.count ? tx('No trades') : known ? tx(VC_WORD[outcome]) : tx('No R yet'),
    wordNote: d.count && !known ? tx('add a stop to your trades') : '',
    note: d.message || '',
    facts: vcPeriodFacts(d, useR),
    middleMin: d.chart && known ? 22 : 0, middleMax: o.h * 0.42,
    middle: !known ? null : d.chart && d.chart.kind === 'bars' ? (ctx, b, k) => vcBars(ctx, b, d.chart.values, pal, o.progress === undefined ? 1 : o.progress, (k && k.micro) || 11, d.chart.labels, useR)
      : (d.chart ? d.chart.values : d.equity) && (d.chart ? d.chart.values : d.equity).length >= 2 ? (ctx, b) => vcSpark(ctx, b, d.chart ? d.chart.values : d.equity, pal, tone, o.progress === undefined ? 1 : o.progress) : null,
  });
}

/** Wrap a quote at word boundaries for the share card; ctx.measureText uses the selected Vision face. */
function quoteCardLines(ctx, text, width) {
  const lines = [];
  let line = '';
  for (const word of String(text || '').trim().split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** The quote card's minimal frame: one Inter Tight wordmark at the top, a date, and no repeat brand at the foot. */
function vcQuoteFrame(ctx, W, H, pal, skin, date, opts = {}) {
  return vcFrame(ctx, W, H, pal, skin, { right: date, ...opts });
}

/** The daily line as a Vision share image: the quote is the only headline, with its source and the shared card frame. */
function drawVisionQuoteCard(canvas, data, o) {
  if ((o.finish === 'monopo' || o.finish === 'studio') && typeof drawEditorialCard === 'function') {
    drawEditorialCard(canvas, { kicker: `VISION · ${tx('Note')}`, right: data.date || '', badge: tx('Reflection'), hero: `“${data.line || ''}”`, sub: data.by || '', isQuote: true, isWin: true, facts: [] }, o);
    return;
  }
  const W = o.w, H = o.h, ctx = canvas.getContext('2d');
  const pal = vcPalette(o.skin, o.settings, o);
  if (vcThemeCard(canvas, o, { pal, right: data.date, quote: data.line || '', by: data.by || '' })) return;
  const box = vcQuoteFrame(ctx, W, H, pal, o.skin, data.date, { picture: o.picture, dim: o.dim, crop: o.crop, glass: o.glass, theme: brandThemeOf(o) });
  const face = pal.face || VC_SANS;
  const maxWidth = box.w * 0.88;
  let size = Math.max(box.micro, Math.round(Math.min(box.w * 0.06, box.h * 0.12)));
  const min = Math.max(box.micro, Math.round(size * 0.58));
  let lines;
  do {
    ctx.font = `500 ${size}px ${face}`;
    lines = quoteCardLines(ctx, data.line, maxWidth);
    if (lines.length * size * 1.28 <= box.h * 0.72 || size <= min) break;
    size -= 1;
  } while (size > min);
  ctx.font = `500 ${size}px ${face}`;
  lines = vcWrap(ctx, data.line, maxWidth, Math.max(1, Math.floor((box.h * 0.72) / (size * 1.28))));
  ctx.fillStyle = pal.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lineH = size * 1.28;
  const totalH = lines.length * lineH;
  const firstY = box.y + box.h * 0.47 - totalH / 2 + lineH / 2;
  lines.forEach((line, i) => ctx.fillText(line, W / 2, firstY + i * lineH, maxWidth));
  vcLabel(ctx, data.by, box.x, box.y + box.h - box.u * 4.5, box.micro, pal.muted, 'left', box.w * 0.88);
  ctx.restore();
}

class QuoteCardModal extends ThemedModal {
  constructor(app, plugin, line, by, date) {
    super(app);
    this.plugin = plugin;
    this.data = { line, by, date };
  }
  onOpen() {
    this.modalEl.addClass('tvj-flex-modal', 'tvj-vc-quote-modal');
    accentTitle(this.contentEl, 'h2', "Share today's quote");
    vcDialog(this, this.contentEl, {
      card: 'period', label: "Today's quote", noName: true,
      draw: (canvas, o) => drawVisionQuoteCard(canvas, this.data, o),
      saveName: () => `${this.data.date} quote card`,
    });
  }
  onClose() {
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    this.contentEl.empty();
  }
}

/** The Card row: Night, Day and, on the cards with a line to draw, Replay (`third`: [saved key, name]). */
function vcCardRow(modal, parent, card, third) {
  const look = vcLook(modal.plugin.settings, card, third && third[0]);
  vcSeg(parent, 'Card', [['glass', 'Night'], ['light', 'Day'], ...(third ? [third] : [])], look.skin, (v) => vcKeep(modal, { [card === 'trade' ? 'skin' : `skin_${card}`]: v }));
}

/** Keeps a card setting. While a card dialog is open (modal.vcLive) it changes in place: the canvas is redrawn at its new
 *  size or skin and nothing else is rebuilt. Only a switch to or from the card's older design draws the dialog again. */
async function vcKeep(modal, patch) {
  const settings = modal.plugin.settings;
  settings.visionCard = { ...(settings.visionCard || {}), ...patch };
  const saved = modal.plugin.saveData(settings);
  if (modal.vcLive && modal.vcLive.apply(patch)) return saved;
  await saved;
  rerender(modal);
}

/** A labelled row of on/off chips, each saved under visionCard.show (several can be on at once). `items`: [[key, label]];
 *  the row is left out when no item is given (a trade with no stop and no target has no Stop or Target chip). */
function vcToggles(modal, parent, label, items) {
  if (!items.length) return null;
  const row = parent.createDiv({ cls: 'tvj-chart-row tvj-vc-row' });
  row.createDiv({ cls: 'tvj-tf-label', text: tx(label) });
  const box = row.createDiv({ cls: 'vk-tabs vk-vc-seg', attr: { role: 'group', 'aria-label': tx(label) } });
  for (const [key, text] of items) {
    const b = box.createEl('button', { cls: 'vk-tab', attr: { type: 'button' } });
    b.createSpan({ cls: 'vk-tab-text', text: tx(text) });
    const paint = () => { const on = vcShown(modal.plugin.settings)[key]; b.toggleClass('is-active', on); b.setAttribute('aria-pressed', String(on)); };
    paint();
    b.addEventListener('click', () => {
      const show = { ...vcShown(modal.plugin.settings) };
      show[key] = !show[key];
      vcKeep(modal, { show });
      paint();
    });
  }
  return row;
}

/** The Glass blur switch of a share dialog, one setting for every card. */
function vcGlassRow(parent, settings, pick) {
  vcSeg(parent, 'Glass blur', [['off', 'Off'], ['on', 'Blur']], (settings.visionCard || {}).glass ? 'on' : 'off', (v) => pick(v === 'on'));
}

/** A labelled segment row of choices. */
function vcSeg(parent, label, options, now, pick) {
  const row = parent.createDiv({ cls: 'tvj-chart-row tvj-vc-row' });
  row.createDiv({ cls: 'tvj-tf-label', text: tx(label) });
  let cur = now;
  // kit tabs. pick(value) runs once per change
  const sw = vkSwitch(row, options.map(([value, text]) => [value, tx(text)]), cur, (value) => {
    if (cur === value) return;
    cur = value;
    sw.vkSet(value);
    pick(value);
  }, { aria: tx(label), cls: 'vk-vc-seg' });
}

/** Interactive crop & trim modal for the card background video (or image): drag preview to pan, zoom slider, and
 *  start/end trim sliders with live looping playback. Saves to `settings.visionCard.crop` via `onApply(crop)`. */
class VideoCropModal extends ThemedModal {
  constructor(app, plugin, picture, size, initial, onApply) {
    super(app);
    this.plugin = plugin;
    this.picture = picture;
    this.size = size || [1080, 1350];
    this.crop = { ...vcCrop({ visionCard: { crop: initial } }) };
    this.onApply = onApply;
    this.raf = 0;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass('tvj-vc-crop-modal');
    const pic = this.picture;
    const isVid = typeof HTMLVideoElement !== 'undefined' && pic instanceof HTMLVideoElement;
    accentTitle(contentEl, 'h2', tx(isVid ? 'Crop video' : 'Crop background'), undefined, 'first');
    const dur = isVid && Number.isFinite(pic.duration) && pic.duration > 0 ? pic.duration : 0;
    if (dur > 0 && (this.crop.end === null || this.crop.end > dur)) this.crop.end = dur;

    const [W, H] = this.size;
    const scaleDown = Math.min(440 / W, 420 / H, 1);
    const pw = Math.max(160, Math.round(W * scaleDown)), ph = Math.max(120, Math.round(H * scaleDown));
    const stage = contentEl.createDiv({ cls: 'tvj-vc-crop-stage' });
    const canvas = stage.createEl('canvas', { cls: 'tvj-vc-crop-canvas' });
    canvas.width = pw;
    canvas.height = ph;
    stage.createDiv({ cls: 'tvj-muted tvj-vc-crop-hint', text: tx('Drag preview to reframe') });

    const fmtSec = (s) => {
      const n = Math.max(0, Number(s) || 0);
      const m = Math.floor(n / 60), sec = (n % 60).toFixed(1).padStart(4, '0');
      return `${m}:${sec}`;
    };
    const paint = () => {
      if (!canvas.isConnected) return;
      const ctx = canvas.getContext('2d');
      const sw = pic.videoWidth || pic.width || 1, sh = pic.videoHeight || pic.height || 1;
      const r = vcVideoCropRect(sw, sh, pw, ph, this.crop);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, pw, ph);
      ctx.drawImage(pic, r.sx, r.sy, r.cw, r.ch, 0, 0, pw, ph);
      // subtle rule-of-thirds & framing hairline guides
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      for (const k of [1 / 3, 2 / 3]) {
        ctx.beginPath(); ctx.moveTo(Math.round(pw * k) + 0.5, 0); ctx.lineTo(Math.round(pw * k) + 0.5, ph); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, Math.round(ph * k) + 0.5); ctx.lineTo(pw, Math.round(ph * k) + 0.5); ctx.stroke();
      }
      ctx.restore();
    };

    // drag to pan x/y within cropped headroom
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY, fx: this.crop.x, fy: this.crop.y };
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const sw = pic.videoWidth || pic.width || 1, sh = pic.videoHeight || pic.height || 1;
      const r = vcVideoCropRect(sw, sh, pw, ph, this.crop);
      const spanX = Math.max(1, sw - r.cw), spanY = Math.max(1, sh - r.ch);
      const dx = (drag.x - e.clientX) / pw, dy = (drag.y - e.clientY) / ph;
      this.crop.x = spanX > 1 ? Math.max(0, Math.min(1, drag.fx + dx * (sw / spanX))) : 0.5;
      this.crop.y = spanY > 1 ? Math.max(0, Math.min(1, drag.fy + dy * (sh / spanY))) : 0.5;
      paint();
    });
    const endDrag = () => { drag = null; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    const ctl = contentEl.createDiv({ cls: 'tvj-vc-crop-controls' });
    const addSlider = (label, min, max, step, val, fmt, onInput) => {
      const row = ctl.createDiv({ cls: 'tvj-chart-row tvj-vc-row' });
      row.createDiv({ cls: 'tvj-tf-label', text: tx(label) });
      const box = row.createDiv({ cls: 'tvj-vc-dim-ctl' });
      const inp = box.createEl('input', { type: 'range', attr: { min: String(min), max: String(max), step: String(step), 'aria-label': tx(label) } });
      inp.value = String(val);
      const read = box.createSpan({ cls: 'tvj-muted tvj-period-read', text: fmt(val) });
      inp.addEventListener('input', () => {
        const next = Number(inp.value);
        read.setText(fmt(next));
        onInput(next, inp, read);
      });
      return { inp, read };
    };
    const zoomRow = addSlider('Zoom', 1, 3, 0.05, this.crop.zoom, (v) => `${v.toFixed(2)}×`, (v) => { this.crop.zoom = v; paint(); });

    let startCtl = null, endCtl = null;
    if (isVid && dur > 0.5) {
      const rng = vcVideoClipRange(dur, this.crop);
      this.crop.start = rng.start;
      this.crop.end = rng.end;
      startCtl = addSlider('Start', 0, Math.max(0, dur - 0.5), 0.1, this.crop.start, fmtSec, (v) => {
        this.crop.start = Math.min(v, (this.crop.end || dur) - 0.4);
        startCtl.inp.value = String(this.crop.start);
        startCtl.read.setText(fmtSec(this.crop.start));
        try { pic.currentTime = this.crop.start; } catch { /* not loaded far enough yet */ }
        paint();
      });
      endCtl = addSlider('End', 0.4, dur, 0.1, this.crop.end, fmtSec, (v) => {
        this.crop.end = Math.max(v, this.crop.start + 0.4);
        endCtl.inp.value = String(this.crop.end);
        endCtl.read.setText(fmtSec(this.crop.end));
        try { pic.currentTime = Math.max(this.crop.start, this.crop.end - 0.2); } catch { /* not loaded far enough yet */ }
        paint();
      });
    }

    if (isVid) {
      const tick = () => {
        this.raf = 0;
        if (!canvas.isConnected) return;
        const rng = vcVideoClipRange(dur, this.crop);
        if (dur > 0 && (pic.currentTime >= rng.end - 0.04 || pic.currentTime < rng.start - 0.08)) {
          try { pic.currentTime = rng.start; } catch { /* not loaded far enough yet */ }
        }
        paint();
        this.raf = window.requestAnimationFrame(tick);
      };
      pic.play().catch(() => {});
      tick();
    } else {
      paint();
    }

    const actions = contentEl.createDiv({ cls: 'tvj-options tvj-vc-actions' });
    actions.createEl('button', { text: tx('Reset') }).addEventListener('click', () => {
      this.crop = { zoom: 1, x: 0.5, y: 0.5, start: 0, end: dur || null };
      zoomRow.inp.value = '1'; zoomRow.read.setText('1.00×');
      if (startCtl && endCtl) {
        startCtl.inp.value = '0'; startCtl.read.setText(fmtSec(0));
        endCtl.inp.value = String(dur); endCtl.read.setText(fmtSec(dur));
        try { pic.currentTime = 0; } catch { /* not loaded far enough yet */ }
      }
      paint();
    });
    actions.createEl('button', { text: tx('Done'), cls: 'mod-cta' }).addEventListener('click', () => {
      const out = { zoom: this.crop.zoom, x: this.crop.x, y: this.crop.y, start: this.crop.start, end: dur > 0 && this.crop.end >= dur - 0.05 ? null : this.crop.end };
      const isDefault = out.zoom <= 1.01 && Math.abs(out.x - 0.5) < 0.01 && Math.abs(out.y - 0.5) < 0.01 && out.start < 0.05 && out.end === null;
      this.close();
      this.onApply(isDefault ? null : out);
    });
  }
  onClose() {
    if (this.raf) window.cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.contentEl.empty();
  }
}

/** The dialog every Vision card shares: 2-column studio split on desktop (sticky live preview + stage tools on left,
 *  hairline controls + 3-button action bar + overflow More menu on right). */
function vcDialog(modal, contentEl, spec) {
  const plugin = modal.plugin;
  const settings = plugin.settings;
  if (modal.modalEl && modal.modalEl.addClass) modal.modalEl.addClass('tvj-vc-modal');
  let look = vcLook(settings, spec.card, spec.third && spec.third[0]);
  modal.vcLive = null;
  if (modal.stopCount) modal.stopCount();
  if (modal.moving) modal.moving.stop();
  else if (typeof MovingCard === 'function' && plugin) modal.moving = new MovingCard(plugin);
  const moving = !!spec.third && look.skin === spec.third[0];
  let [w, h] = VC_SIZES[look.size];
  let bgPicture = null;
  let dim = vcDim(settings);
  let crop = vcCrop(settings);
  const hasBg = !!(plugin && typeof plugin.pictureFile === 'function' && plugin.pictureFile('vision-card'));

  const shell = contentEl.createDiv({ cls: 'tvj-vc-shell' });
  const stage = shell.createDiv({ cls: 'tvj-vc-stage' });
  const frame = stage.createDiv({ cls: `tvj-vc-preview is-${look.size}` });
  const canvas = frame.createEl('canvas', { cls: 'tvj-vc-canvas', attr: { role: 'img', 'aria-label': spec.label } });
  canvas.width = w;
  canvas.height = h;
  const stageTools = stage.createDiv({ cls: 'tvj-vc-stage-tools' });
  const side = shell.createDiv({ cls: 'tvj-vc-side' });

  let wallPic = null; // with glass on and no card picture, the app's own wallpaper is what gets blurred
  const glassOn = () => !!(settings.visionCard || {}).glass;
  const finishNow = () => vcCardChoices(settings).finish;
  const opts = () => ({ ...look, ...(moving ? { skin: 'glass' } : {}), finish: finishNow(), w, h, settings, picture: bgPicture || (glassOn() ? wallPic : null), dim, crop, glass: glassOn() });
  const motion = { start: -Infinity, raf: 0 };
  const seconds = () => (performance.now() - motion.start) / 1000;
  const draw = () => { if (canvas.isConnected || !contentEl.isConnected) spec.draw(canvas, moving ? { ...opts(), progress: chartProgress(seconds()) } : opts()); };
  const tick = () => {
    motion.raf = 0;
    if (!canvas.isConnected) return;
    draw();
    if (seconds() < CHART_DRAW) motion.raf = window.requestAnimationFrame(tick);
  };
  modal.stopCount = () => { window.cancelAnimationFrame(motion.raf); motion.raf = 0; };
  const ctl = {
    replay() { motion.start = performance.now(); draw(); if (!motion.raf) motion.raf = window.requestAnimationFrame(tick); },
    finish() { modal.stopCount(); motion.start = -Infinity; draw(); },
  };
  // by itself the motion plays unless animations are off; the Replay button always plays it
  const autoplay = () => { if (moving && settings.cardAnimate !== false && motionLevel() !== 'still') ctl.replay(); };
  // a tap on Card, Size, Name or a card's own row changes the card in place; the dialog is not drawn again
  modal.vcLive = {
    draw,
    moving,
    replay: autoplay,
    apply: () => {
      const next = vcLook(settings, spec.card, spec.third && spec.third[0]);
      if (spec.third && (next.skin === spec.third[0]) !== (look.skin === spec.third[0])) return false;
      look = next;
      [w, h] = VC_SIZES[look.size];
      frame.className = `tvj-vc-preview is-${look.size}`;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      draw();
      return true;
    },
  };
  vcFonts(plugin).then(draw);
  draw();

  const controls = side.createDiv({ cls: 'tvj-vc-controls' });
  vcCardRow(modal, controls, spec.card, spec.third);
  vcSeg(controls, vbSay('Finish', 'Phong cách'), [['native', vbSay('Theme', 'Giao diện')], ['monopo', 'monopo Flow'], ['studio', 'Studio Print']], finishNow(), (v) => vcKeep(modal, { finish: v }));
  vcSeg(controls, 'Size', Object.entries(VC_SIZES).map(([k, [, , name]]) => [k, name]), look.size, (v) => vcKeep(modal, { size: v }));
  vcGlassRow(controls, settings, (on) => vcKeep(modal, { glass: on }));
  if (!hasBg && plugin && plugin.wallpaperUrl && !plugin.wallVideoUrl && typeof Image === 'function') {
    const img = new Image();
    img.onload = () => { wallPic = img; if (canvas.isConnected && glassOn()) draw(); };
    img.src = plugin.wallpaperUrl;
  }
  if (spec.rows) spec.rows(controls, look);

  let cropBtn = null, cropBadge = null, syncExtra = () => {};
  const cropSummary = () => {
    const c = vcCrop(settings);
    const parts = [];
    if (c.zoom > 1.02) parts.push(`${c.zoom.toFixed(1)}×`);
    const dur = typeof HTMLVideoElement !== 'undefined' && bgPicture instanceof HTMLVideoElement && Number.isFinite(bgPicture.duration) ? bgPicture.duration : 0;
    const rng = vcVideoClipRange(dur, c);
    if (dur > 0 && (rng.start > 0.05 || (c.end !== null && c.end < dur - 0.05))) parts.push(`${rng.start.toFixed(1)}–${rng.end.toFixed(1)}s`);
    return parts.join(' · ');
  };
  const openCrop = () => {
    if (!bgPicture) return;
    new VideoCropModal(plugin.app, plugin, bgPicture, [w, h], (settings.visionCard || {}).crop, async (next) => {
      settings.visionCard = { ...(settings.visionCard || {}), crop: next };
      crop = vcCrop(settings);
      await plugin.saveData(settings);
      if (cropBadge) cropBadge.setText(cropSummary());
      draw();
      syncExtra();
    }).open();
  };

  if (plugin && plugin.source === 'own' && typeof plugin.pictureButtons === 'function') {
    const bgRow = controls.createDiv({ cls: 'tvj-chart-row tvj-vc-row' });
    bgRow.createDiv({ cls: 'tvj-tf-label', text: tx('Background') });
    const bgBtns = bgRow.createDiv({ cls: 'tvj-options tvj-vc-bg-actions' });
    plugin.pictureButtons(bgBtns, 'vision-card', () => {
      if (modal.moving) modal.moving.stop();
      rerender(modal);
    }, {
      compact: true,
      extra: (parent, has) => {
        if (!has) return;
        cropBtn = parent.createEl('button', { text: tx('Crop') });
        cropBtn.disabled = !bgPicture;
        cropBtn.addEventListener('click', openCrop);
      },
    });
    if (hasBg) {
      const dimRow = controls.createDiv({ cls: 'tvj-chart-row tvj-vc-row tvj-vc-dim' });
      const dimLabel = dimRow.createDiv({ cls: 'tvj-tf-label', text: tx('Dim') });
      cropBadge = dimLabel.createSpan({ cls: 'tvj-muted tvj-vc-crop-badge', text: cropSummary() });
      const dimCtl = dimRow.createDiv({ cls: 'tvj-vc-dim-ctl' });
      const range = dimCtl.createEl('input', { type: 'range', attr: { min: '0', max: '90', step: '5', 'aria-label': tx('Dim') } });
      range.value = String(Math.round(dim * 100));
      const read = dimCtl.createSpan({ cls: 'tvj-muted tvj-period-read', text: `${Math.round(dim * 100)}%` });
      let saveTimer = 0;
      range.addEventListener('input', () => {
        dim = Number(range.value) / 100;
        read.setText(`${Math.round(dim * 100)}%`);
        draw();
        window.clearTimeout(saveTimer);
        saveTimer = window.setTimeout(() => {
          settings.visionCard = { ...(settings.visionCard || {}), dim };
          plugin.saveData(settings);
        }, 250);
      });
      range.addEventListener('change', () => {
        window.clearTimeout(saveTimer);
        settings.visionCard = { ...(settings.visionCard || {}), dim };
        plugin.saveData(settings);
      });
    }
  }
  if (settings.hideMoney) controls.createDiv({ cls: 'tvj-muted tvj-vc-note', text: tx('Hide P&L is on: the card shows R, not money.') });
  if (spec.extra) spec.extra(controls, draw);

  const actions = side.createDiv({ cls: 'tvj-options tvj-vc-actions' });
  const sharp = async () => { await vcFonts(plugin); return sharpCard((sheet) => spec.draw(sheet, opts()), w, h); };
  actions.createEl('button', { text: tx('Copy image'), cls: 'mod-cta' }).addEventListener('click', async () => copyCanvas(await sharp(), tx('Card copied to the clipboard.')));
  actions.createEl('button', { text: tx('Save to vault') }).addEventListener('click', async () => {
    const file = await plugin.saveFlexCard(await pngOf(await sharp()), spec.saveName(look));
    if (file) notify(`${tx('Saved')}: ${file.path}`);
  });
  const baseCount = actions.children.length;
  const title = () => spec.saveName(look);

  syncExtra = () => {
    if (modal.moving) modal.moving.stop();
    stageTools.empty();
    while (actions.children.length > baseCount) {
      const last = actions.children[actions.children.length - 1];
      if (last && last.remove) last.remove(); else break;
    }
    const isVid = typeof HTMLVideoElement !== 'undefined' && bgPicture instanceof HTMLVideoElement;
    if (moving) {
      const rep = stageTools.createEl('button', { cls: 'tvj-vc-stage-pill', text: `↻ ${tx('Replay')}`, attr: { type: 'button' } });
      rep.addEventListener('click', () => ctl.replay());
    }
    const addMoreMenu = (gifSrc) => {
      const more = actions.createEl('button', { cls: 'tvj-lq-icon-btn tvj-vc-more-btn', attr: { 'aria-label': tx('More export options'), title: tx('More export options') } });
      setIcon(more, 'more-horizontal');
      more.addEventListener('click', (e) => {
        const menu = new Menu();
        menu.addItem((item) => item.setTitle(tx('Export GIF')).setIcon('film').onClick(async () => {
          const notice = new Notice(tx('Encoding the GIF…'), 0);
          try {
            const blob = await renderCardGif(gifSrc, (d, tot) => notice.setMessage(`${tx('Encoding the GIF…')} ${d}/${tot}`), clipSeconds(plugin.settings));
            const saved = blob ? await plugin.saveClip(blob, title(), 'gif') : null;
            if (saved) notify(`Saved: ${saved}`);
          } catch { notify('Could not make a GIF of this card.'); } finally { notice.hide(); }
        }));
        if (spec.actions) {
          const tmp = createDiv();
          spec.actions(tmp, { sharp, look });
          for (const b of [...tmp.querySelectorAll('button')]) {
            menu.addItem((item) => item.setTitle(b.textContent || tx('Copy summary')).setIcon('copy').onClick(() => b.click()));
          }
        }
        menu.addSeparator();
        menu.addItem((item) => item.setTitle(`${tx('GIFs and videos are saved in:')} ${plugin.gifFolder()}`).setDisabled(true));
        menu.addItem((item) => item.setTitle(tx('Open that folder')).setIcon('folder-open').onClick(() => plugin.openGifFolder()));
        menu.addItem((item) => item.setTitle(tx('Choose another folder…')).setIcon('folder-plus').onClick(() => plugin.chooseGifFolder()));
        menu.showAtMouseEvent(e);
      });
    };
    if (isVid && modal.moving) {
      bgPicture.loop = true;
      const dur = Number.isFinite(bgPicture.duration) ? bgPicture.duration : 0;
      const rng = vcVideoClipRange(dur, crop);
      modal.moving.start(canvas, bgPicture, draw, actions, title, {
        file: plugin.pictureFile('vision-card'),
        overlay: (sheet, _counts, sec) => spec.draw(sheet, {
          ...opts(),
          picture: SEE_THROUGH,
          ...(moving && sec !== null && sec !== undefined ? { progress: chartProgress(sec) } : {}),
        }),
        counted: moving ? CHART_DRAW : false,
        size: () => [w, h],
        crop,
        range: rng,
        soundEl: stageTools,
        soundIconOnly: true,
        replay: moving ? () => ctl.replay() : null,
      });
      const clip = videoSource(canvas, bgPicture, (sheet, sec) => spec.draw(sheet, {
        ...opts(),
        picture: bgPicture,
        ...(moving ? { progress: chartProgress(sec) } : {}),
      }), rng);
      Object.defineProperties(clip, { w: { get: () => w }, h: { get: () => h } });
      addMoreMenu(clip);
    } else if (moving) {
      addCountVideoButton(plugin, actions, title, canvas, ctl);
      addMoreMenu({ canvas, get w() { return w; }, get h() { return h; }, render: (sheet, sec) => spec.draw(sheet, { ...opts(), progress: chartProgress(sec) }) });
    } else if (spec.actions) {
      spec.actions(actions, { sharp, look });
    }
  };
  syncExtra();
  // a card still fetching its line waits for it (spec.waiting) and plays once, instead of playing a stand-in and restarting
  if (moving && !(spec.waiting && spec.waiting())) autoplay();
  if (hasBg && typeof plugin.loadPicture === 'function') {
    plugin.loadPicture('vision-card').then((pic) => {
      if (!pic || !canvas.isConnected) return;
      bgPicture = pic;
      if (cropBtn) cropBtn.disabled = false;
      if (cropBadge) cropBadge.setText(cropSummary());
      draw();
      if (typeof HTMLVideoElement !== 'undefined' && pic instanceof HTMLVideoElement) syncExtra();
    }).catch(() => {});
  }
  if (modal.modalEl && !modal.vcCopyBound) {
    modal.vcCopyBound = true;
    modal.modalEl.addEventListener('keydown', async (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'c') return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
      const sel = typeof window !== 'undefined' && window.getSelection ? String(window.getSelection()) : '';
      if (sel) return;
      e.preventDefault();
      copyCanvas(await sharp(), tx('Card copied to the clipboard.'));
    });
  }
  return { draw, replay: autoplay, moving, get look() { return look; } };
}

/** Formats one or more trades as a short text summary for sharing in chat or notes (respects Hide P&L). */
function tradeShareText(trades, hideMoney = false) {
  const list = Array.isArray(trades) ? trades.filter(Boolean) : trades ? [trades] : [];
  if (!list.length) return '';
  const lineOf = (t) => {
    const net = netPnl(t);
    const r = rMultiple(t);
    const side = tx(t.direction === 'short' ? 'Short' : 'Long');
    const head = `${t.symbol || '—'} ${side}`;
    const cash = hideMoney ? '' : vcSignedMoney(net);
    const rStr = r === null ? '' : rLabel(r);
    const result = cash && rStr ? `${cash} (${rStr})` : (cash || rStr);
    const when = [t.date, t.time].filter(Boolean).join(' ');
    const setups = (t.setups || []).join(', ');
    return { head, result, when, setups, t };
  };
  if (list.length === 1) {
    const { head, result, when, setups, t } = lineOf(list[0]);
    const top = [head, result, when].filter(Boolean).join(' · ');
    const details = [
      !t.pnlOnly && Number.isFinite(Number(t.entry)) && Number.isFinite(Number(t.exit)) ? `${tickPrice(t.entry, t)} → ${tickPrice(t.exit, t)}` : '',
      !t.pnlOnly && t.qty ? sizeText(t) : '',
      t.duration > 0 ? `${tx('Held')} ${shortDuration(t.duration)}` : '',
      setups,
    ].filter(Boolean).join(' · ');
    return [top, details].filter(Boolean).join('\n');
  }
  const st = computeStats(list);
  const rs = list.map(rMultiple).filter((v) => v !== null);
  const sumR = rs.length ? rs.reduce((a, b) => a + b, 0) : null;
  const totalStr = !hideMoney ? vcSignedMoney(Math.round(st.net * 100) / 100) : (sumR !== null ? `${sumR > 0 ? '+' : ''}${sumR.toFixed(2)}R` : '');
  const head = [`${list.length} ${tx('trades')}`, totalStr, `${Math.round(st.winRate)}% ${tx('WR')} (${st.wins}W / ${st.losses}L)`].filter(Boolean).join(' · ');
  const rows = list.map((t) => {
    const f = lineOf(t);
    return `- ${[f.when, f.head, f.result, f.setups].filter(Boolean).join(' · ')}`;
  });
  return [head, ...rows].join('\n');
}

/** Copies a crisp text summary of one or more trades to the clipboard. */
async function copyTradeSummary(plugin, trades) {
  const text = tradeShareText(trades, !!(plugin && plugin.settings && plugin.settings.hideMoney));
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    notify(tx('Summary copied to the clipboard.'));
  } catch {
    notify(tx('Could not copy summary.'));
  }
}

/** Renders the Vision trade card in the current look and copies it straight to the clipboard without opening a dialog. */
async function copyVisionTradeCard(plugin, item) {
  const t = item && item.trade ? item.trade : item;
  if (!t) return;
  const settings = (plugin && plugin.settings) || {};
  const look = vcLook(settings, 'trade', 'chart');
  const [w, h] = VC_SIZES[look.size];
  const showChart = look.chart || look.skin === 'chart';
  const skin = look.skin === 'chart' ? 'glass' : look.skin;
  const buildPng = async () => {
    await vcFonts(plugin);
    let chart = null;
    if (showChart && !t.pnlOnly) {
      try {
        chart = await Promise.race([
          tradeChart(t, 'auto', settings.databentoKey || ''),
          new Promise((resolve) => window.setTimeout(() => resolve(null), 3500)),
        ]);
      } catch { chart = null; }
    }
    const sheet = await sharpCard((c) => drawVisionTradeCard(c, t, { ...look, skin, ...vcCardChoices(settings, t), w, h, settings, showChart, chart }), w, h);
    return new Promise((resolve, reject) => sheet.toBlob((b) => (b ? resolve(b) : reject(new Error('the card could not be turned into a picture'))), 'image/png'));
  };
  try {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') throw new Error('this browser cannot copy pictures');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': buildPng() })]);
    notify(tx('Card copied to the clipboard.'));
  } catch (error) {
    console.error('TrueVision Journal: copying the card failed', error);
    notify(tx('Could not copy the image — use "Save to vault" instead.'));
  }
}

/** Fuzzy trade picker to jump straight into sharing any trade card. */
class TradeShareSuggest extends FuzzySuggestModal {
  constructor(app, plugin, opts = {}) {
    super(app);
    this.plugin = plugin;
    this.preferredPath = opts.preferredPath || '';
    this.setPlaceholder(tx('Search symbol, date, account, setup…'));
    if (this.modalEl && this.modalEl.addClass) this.modalEl.addClass('tvj-palette', 'tvj-trade-share-suggest');
  }
  onOpen() {
    if (super.onOpen) super.onOpen();
    if (typeof vkModalSkin === 'function') vkModalSkin(this);
  }
  getItems() {
    const items = this.plugin.getTrades(null, true).slice().sort((a, b) => byTime(b.trade, a.trade));
    if (this.preferredPath) {
      const idx = items.findIndex((x) => x.file && x.file.path === this.preferredPath);
      if (idx > 0) { const [hit] = items.splice(idx, 1); items.unshift(hit); }
    }
    return items;
  }
  getItemText(x) {
    const t = x.trade;
    return [t.symbol, t.direction, t.date, t.time, t.account, ...(t.setups || []), t.playbook].filter(Boolean).join(' ');
  }
  renderSuggestion(m, el) {
    const t = m.item.trade;
    const row = el.createDiv({ cls: 'tvj-trade-pick-row' });
    const left = row.createSpan({ cls: 'tvj-trade-pick-left' });
    left.createSpan({ cls: 'tvj-trade-pick-sym', text: `${t.symbol || '—'} ${tx(t.direction === 'short' ? 'Short' : 'Long')}` });
    left.createSpan({ cls: 'tvj-muted', text: [t.date, t.time, t.account].filter(Boolean).join(' · ') });
    const hidden = !!(this.plugin.settings && this.plugin.settings.hideMoney);
    const r = rMultiple(t);
    const metric = hidden ? (r === null ? '' : rLabel(r)) : vcSignedMoney(netPnl(t));
    if (metric) row.createSpan({ cls: 'tvj-trade-pick-right tvj-muted', text: metric });
  }
  onChooseItem(x) {
    new TradeCardModal(this.app, this.plugin, x).open();
  }
}

/** Opens the Share trade card for the active trade note, or a picker when none is active. */
function shareTradeNow(plugin) {
  const file = plugin.app.workspace.getActiveFile();
  const cache = file && plugin.app.metadataCache.getFileCache(file);
  const trade = file && tradeFromFrontmatter(cache && cache.frontmatter);
  if (trade) new TradeCardModal(plugin.app, plugin, { file, trade }).open();
  else new TradeShareSuggest(plugin.app, plugin).open();
}

/** Vision's trade P&L card in the trade dialog: Night, Day, or Replay with the price line drawing itself. */
TradeCardModal.prototype.renderVisionTrade = function renderVisionTrade(contentEl, t) {
  const settings = this.plugin.settings;
  const state = { chart: null, loading: false };
  let ui = null;
  // the price data is fetched once, the first time the line is shown
  const loadChart = () => {
    if (state.chart || state.loading || t.pnlOnly) return;
    state.loading = true;
    tradeChart(t, 'auto', settings.databentoKey || '').then((chart) => {
      state.loading = false;
      state.chart = chart;
      if (this.vcLive) { this.vcLive.draw(); if (ui && ui.moving) ui.replay(); }
    }).catch(() => { state.loading = false; if (this.vcLive) { this.vcLive.draw(); if (ui && ui.moving) ui.replay(); } });
  };
  this.moving.stop();
  // the line is asked for before the first draw, so Replay never starts on the stand-in and jumps when the data lands
  const first = vcLook(settings, 'trade', 'chart');
  if (first.chart || first.skin === 'chart') loadChart();
  ui = vcDialog(this, contentEl, {
    waiting: () => state.loading,
    card: 'trade',
    third: ['chart', 'Replay'],
    label: `${t.symbol} ${tx(t.direction === 'short' ? 'Short' : 'Long')} ${tx('card')}`,
    draw: (canvas, o) => drawVisionTradeCard(canvas, t, { ...o, hideMoney: vcCardChoices(settings, t).hideMoney, showChart: o.chart || vcLook(settings, 'trade').skin === 'chart', chart: state.chart, loading: state.loading }),
    // Replay always has the line: it is what moves
    rows: (controls, look) => {
      if (look.skin !== 'chart') vcSeg(controls, 'Price line', [[true, 'Show'], [false, 'Hide']], look.chart, (v) => { vcKeep(this, { chart: v }); if (v) loadChart(); });
      // what the line and the card show; a chip only for what this trade has
      if (!t.pnlOnly) vcToggles(this, controls, 'Line', [['marks', 'Entry · exit'], ...(Number.isFinite(t.stop) && t.stop !== null ? [['sl', 'Stop loss']] : []), ...(Number.isFinite(t.target) && t.target !== null ? [['tp', 'Target']] : [])]);
      const hasR = rMultiple(t) !== null;
      vcToggles(this, controls, 'Show', [['date', 'Date'], ...(t.time ? [['time', 'Time']] : []), ...(hasR && !settings.hideMoney ? [['usd', '$']] : []), ...(hasR ? [['r', 'R']] : []), ...(!t.pnlOnly && t.qty ? [['size', 'Size']] : []), ...(t.duration > 0 ? [['held', 'Hold']] : [])]);
    },
    actions: (actions) => { actions.createEl('button', { text: tx('Copy summary') }).addEventListener('click', () => copyTradeSummary(this.plugin, [t])); },
    saveName: (look) => `${t.date} ${t.symbol} ${t.direction} ${look.skin === 'light' ? 'report' : 'card'}`,
  });
  if (ui.look.chart || ui.moving) loadChart();
};

/** Vision's Share day / week / month card, under the dialog's Daily / Weekly / Monthly, account and period row.
 *  Replay draws the equity line and counts the result up. Reads `this.vcPeriodState` dynamically so period/date/account switches happen in place. */
PeriodCardModal.prototype.renderVisionPeriod = function renderVisionPeriod(contentEl, trades, info) {
  const settings = this.plugin.settings;
  this.vcPeriodState = { trades, info };
  const cur = () => this.vcPeriodState || { trades, info };
  const build = () => {
    const c = cur();
    const useR = !!settings.hideMoney || this.hideMoney;
    return { ...periodFacts(c.trades, useR), ...vcPeriodExtra(c.trades, useR), chart: c.info.unit ? vcPeriodChart(c.trades, c.info.unit, useR) : null, rules: rulesKeptStats(c.trades), label: c.info.label, title: c.info.title, message: this.message };
  };
  let d = build();
  vcDialog(this, contentEl, {
    card: 'period',
    third: ['studio', 'Replay'],
    label: `${tx(info.label)} ${info.title} ${tx('card')}`,
    draw: (canvas, o) => { d = { ...build(), message: this.message }; drawVisionPeriodCard(canvas, d, o); },
    rows: (controls) => {
      if (!settings.hideMoney) vcSeg(controls, 'Unit', [[false, '$'], [true, 'R']], this.hideMoney, (v) => { this.hideMoney = v; this.vcLive.draw(); });
      vcToggles(this, controls, 'Show', [['date', 'Date']]);
    },
    extra: (controls, draw) => {
      const input = controls.createEl('input', { type: 'text', cls: 'tvj-period-message tvj-vc-message', attr: { placeholder: tx('Say something about it'), 'aria-label': tx('Your message'), maxlength: '80' } });
      input.value = this.message;
      input.addEventListener('input', () => { this.message = input.value; draw(); });
    },
    saveName: (look) => { const i = cur().info; return `${i.from}${i.unit === 'day' ? '' : ` ${i.unit}`} P&L ${look.skin === 'light' ? 'report' : 'card'}`; },
  });
};

/** A day's figure for the month calendar. One rule for every cell: R to one place through rLabel (true minus, so a day under
 *  0.05R reads "0.0R", never "-0.0R"), money in whole dollars with "k" from 1,000 (1.2k, 12.4k); '' when unknown. */
function vcDayFigure(day, useR) {
  if (useR) return day.r === null || !Number.isFinite(day.r) ? '' : rLabel(day.r, 1);
  const v = Math.round(day.pnl);
  const shown = Math.abs(v) * (MONEY_FX.rate || 1);
  const body = shown >= 1000 ? `${MONEY_FX.symbol}${(shown / 1000).toFixed(1).replace(/\.0$/, '')}k` : money(Math.abs(v));
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${body}`;
}

/** A day's outcome on the month card: by the sign of its R in R (when the day has one), else by its money and the break-even range. */
function vcDayOutcome(day, useR) {
  if (useR && day.r !== null) return day.r > 0 ? 'win' : day.r < 0 ? 'loss' : 'even';
  return vcOutcome(day.pnl);
}

/** The month card's facts: rules first, then days, then the best and worst day. */
function vcMonthFacts(data, rules, useR) {
  const t = data.totals;
  if (!t.trades) return [];
  const list = [...data.days.values()];
  const vals = list.map((d) => (useR ? d.r : d.pnl)).filter((v) => v !== null && Number.isFinite(v));
  const fmt = (v) => (useR ? vcSignedR(v) : vcSignedMoney(v));
  const out = [];
  if (rules && rules.total) out.push(['Rules kept', `${rules.kept} / ${rules.total}`]);
  out.push(['Winning days', `${list.filter((d) => vcDayOutcome(d, useR) === 'win').length} / ${t.traded}`]);
  if (vals.length) out.push(['Best day', fmt(Math.max(...vals))]);
  if (vals.length > 1) out.push(['Worst day', fmt(Math.min(...vals))]);
  if (t.ntd) out.push(['No-trade days', String(t.ntd)]);
  return out;
}

/** The month's days as they sit on a calendar: { cells: [{ n, col, row, date }], cols, rows, days }. */
function vcMonthCells(data) {
  const { year, month, days } = data;
  const ym = `${year}-${String(month).padStart(2, '0')}`;
  const daysIn = new Date(year, month, 0).getDate();
  const weekend = [...days.keys()].some((k) => { const wd = new Date(`${k}T12:00:00`).getDay(); return wd === 0 || wd === 6; });
  const cols = weekend ? 7 : 5;
  const colOf = (wd) => (wd + 6) % 7; // Monday first
  const cells = [];
  let row = 0, lastCol = -1;
  for (let n = 1; n <= daysIn; n++) {
    const col = colOf(new Date(year, month - 1, n).getDay());
    if (col < lastCol) row++;
    lastCol = col;
    if (col >= cols) continue;
    cells.push({ n, col, row, date: `${ym}-${String(n).padStart(2, '0')}` });
  }
  // a month that starts on a weekend has no first week on a weekday calendar
  const first = cells.length ? cells[0].row : 0;
  for (const cell of cells) cell.row -= first;
  const rows = row - first + 1;
  return { cells, cols, rows, days };
}

/** The month as a calendar: Monday to Friday (Saturday and Sunday too when one was traded), each traded day tinted
 *  in its outcome with its figure, passed weekdays without a trade outlined, days still to come faint. */
function vcCalendar(ctx, box, data, pal, useR, u, micro, today) {
  const { cells, cols, rows, days } = vcMonthCells(data);
  const gap = u * 0.9;
  const headH = micro * (vcFloorOf(ctx) ? 1.6 : 2.1);
  const cellW = (box.w - gap * (cols - 1)) / cols;
  const cellH = Math.min((box.h - headH - gap * (rows - 1)) / rows, cellW * 0.8);
  if (cellH < micro * 1.2) return;
  const names = LANG === 'vi' ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  for (let c = 0; c < cols; c++) vcLabel(ctx, names[c], box.x + c * (cellW + gap), box.y + micro, micro, pal.muted, 'left', cellW);
  const radius = pal.corner !== undefined ? Math.min(cellW, cellH) * pal.corner : pal.tile ? u * 1.4 : u * 0.5;
  const face = pal.face || VC_SANS;
  const inset = Math.min(u * 1.3, cellW * 0.07);
  // tall cells stack the day number over its figure; short ones hold one line, where a traded day's figure has it
  const stack = cellH >= micro * 2.05, roomy = cellH >= micro * 2.7;
  // one form and one size for every figure, so the calendar reads as a grid: the longest form that fits every day
  // at no less than the floor (+$1.2k, then +1.2k), else the tints alone
  const room = cellW - inset * 2;
  const forms = [(day) => vcDayFigure(day, useR), (day) => vcDayFigure(day, useR).replace(MONEY_FX.symbol, '')];
  ctx.font = `400 ${micro}px ${face}`;
  const form = forms.find((f) => [...days.values()].every((day) => ctx.measureText(f(day)).width <= room));
  const max = Math.max(micro, Math.round(Math.min(u * 3.4, cellH * (stack ? 0.36 : 0.6))));
  const figSize = form ? Math.min(max, ...[...days.values()].map((day) => vcFit(ctx, form(day), (s) => `400 ${s}px ${face}`, max, room, micro))) : 0;
  for (const cell of cells) {
    const x = box.x + cell.col * (cellW + gap);
    const y = box.y + headH + cell.row * (cellH + gap);
    const day = days.get(cell.date);
    const future = cell.date >= today && !day;
    vcRound(ctx, x, y, cellW, cellH, radius);
    if (day) {
      const tone = pal[VC_TONE[vcDayOutcome(day, useR)]];
      ctx.fillStyle = vcAlpha(tone, pal.tile ? 0.2 : 0.13);
      ctx.fill();
    } else if (!future) {
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    const fig = day && form ? form(day) : '';
    if (stack || !fig) {
      ctx.save();
      ctx.globalAlpha = future ? 0.35 : 1;
      vcLabel(ctx, String(cell.n), x + inset, !stack ? y + cellH / 2 + micro * 0.36 : y + (roomy ? inset + micro * 0.75 : micro * 0.95), micro, pal.muted, 'left', cellW - inset * 2);
      ctx.restore();
    }
    if (fig) {
      ctx.font = `400 ${figSize}px ${face}`;
      ctx.fillStyle = pal.ink;
      ctx.textAlign = stack ? 'left' : 'center';
      ctx.fillText(fig, stack ? x + inset : x + cellW / 2, stack ? y + cellH - (roomy ? inset : cellH * 0.07) : y + cellH / 2 + figSize * 0.36);
      ctx.textAlign = 'left';
    }
  }
}

/** Vision's month card: the month's total, its calendar, and the facts. `d`: monthCardData + { rules, name, scope,
 *  useR, today }. */
function drawVisionMonthCard(canvas, d, o) {
  if ((o.finish === 'monopo' || o.finish === 'studio') && typeof drawEditorialCard === 'function') {
    const useR = !!d.useR, t = d.totals, total = useR ? t.r : t.pnl;
    const known = total !== null && Number.isFinite(total);
    const out = !t.trades || !known ? 'even' : useR ? (total > 0 ? 'win' : total < 0 ? 'loss' : 'even') : vcOutcome(total);
    drawEditorialCard(canvas, {
      kicker: `VISION · ${String(d.name || '').toUpperCase()}`,
      right: [d.scope, String(d.year || '')].filter(Boolean).join(' · '),
      badge: !t.trades ? tx('No trades') : !known ? tx('No R yet') : tx(out === 'win' ? 'Green month' : out === 'loss' ? 'Red month' : 'Flat month'),
      hero: t.trades && known ? (useR ? vcSignedR(total) : vcSignedMoney(total)) : '—',
      sub: `${t.trades} ${tx(t.trades === 1 ? 'trade' : 'trades')}`,
      isWin: out !== 'loss',
      facts: o.w === o.h ? [] : vcMonthFacts(d, d.rules, useR), // as the theme's card: a square one keeps the room for the days
      middle: (ctx, b, k) => vcCalendar(ctx, b, d, k.pal, useR, k.u, k.micro, d.today || isoDay(new Date())),
    }, o);
    return;
  }
  const pal = vcPalette(o.skin, o.settings, o);
  const useR = !!d.useR;
  const t = d.totals;
  const total = useR ? t.r : t.pnl;
  const known = total !== null && Number.isFinite(total);
  const outcome = !t.trades || !known ? 'even' : useR ? (total > 0 ? 'win' : total < 0 ? 'loss' : 'even') : vcOutcome(total);
  const wide = o.w / o.h > 1.4;
  const tag = t.trades ? `${t.trades} ${tx(t.trades === 1 ? 'trade' : 'trades')}` : '';
  vcHeroCard(canvas, o, {
    pal, tone: pal[VC_TONE[outcome]], outcome,
    right: [d.scope, String(d.year)].filter(Boolean).join(' · '),
    eyebrow: d.name,
    file: [d.name, d.year],
    tag, more: tag,
    calendar: { data: d, useR, today: d.today || isoDay(new Date()) },
    hero: t.trades ? (known ? (useR ? vcSignedR(total) : vcSignedMoney(total)) : '—') : '',
    word: !t.trades ? tx('No trades') : known ? tx(VC_WORD[outcome]) : tx('No R yet'),
    wordNote: t.trades && !known ? tx('add a stop to your trades') : '',
    facts: vcMonthFacts(d, d.rules, useR),
    limit: !wide && o.h / o.w < 1.1 ? 0 : 2, // the calendar already shows the best and worst day; a square card keeps the room for it
    sideMiddle: true,
    share: 0.58, // a wide card gives the calendar more than half, so every day's figure fits
    heroMax: o.h === o.w ? 15 : 0, // and a square one gives its days the height
    middleMax: o.h,
    middle: (ctx, box, k) => vcCalendar(ctx, box, d, pal, useR, k.u, k.micro, d.today || isoDay(new Date())),
  });
}

/** Vision's month card in the month dialog, under the account and month row. "Original" is the older calendar card. */
MonthCardModal.prototype.renderVisionMonth = function renderVisionMonth(contentEl, trades) {
  const settings = this.plugin.settings;
  this.vcMonthTrades = trades;
  const build = () => {
    const useR = !!settings.hideMoney || !!this.useR;
    const [yy, mm] = this.month.split('-').map(Number);
    const name = new Date(yy, mm - 1, 1).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'long' });
    return { ...monthCardData(this.vcMonthTrades, this.month), rules: rulesKeptStats(this.vcMonthTrades), name: name.charAt(0).toUpperCase() + name.slice(1), scope: this.accountScope === 'all' ? '' : scopeLabel(this.accountScope), useR };
  };
  let d = build();
  vcDialog(this, contentEl, {
    card: 'month',
    label: `${d.name} ${this.month.slice(0, 4)} ${tx('Month card')}`,
    draw: (canvas, o) => { d = build(); drawVisionMonthCard(canvas, d, o); },
    rows: (controls) => { if (!settings.hideMoney) vcSeg(controls, 'Unit', [[false, '$'], [true, 'R']], !!this.useR, (v) => { this.useR = v; if (this.vcLive) this.vcLive.draw(); }); },
    saveName: (look) => `${this.month} month ${look.skin === 'light' ? 'report' : 'card'}`,
  });
};

/** What the profile card says, rules kept first; the rest follow the profile's Show choices (`on`). Money facts are
 *  left out when the card shows R. `x`: { rules, paid, funded }. */
function vcProfileFacts(st, x, on, useR) {
  const out = [];
  if (x.rules && x.rules.total) out.push(['Rules kept', `${x.rules.kept} / ${x.rules.total}`]);
  if (on.winRate && st.trades) out.push(['Win rate', `${Math.round(st.winRate)}%`]);
  if (on.profitFactor && st.profitFactor !== null && Number.isFinite(st.profitFactor)) out.push(['Profit factor', st.profitFactor.toFixed(2)]);
  if (on.trades) out.push(['Trades', Number(st.trades).toLocaleString('en-US')]);
  if (on.avgR && st.avgR !== null) out.push(['Avg R', vcSignedR(st.avgR)]);
  if (!useR && on.drawdown && st.maxDrawdown > 0) out.push(['Max drawdown', money(st.maxDrawdown)]);
  if (!useR && on.payouts && x.paid > 0) out.push(['Payouts', money(x.paid)]);
  if (on.funded && x.funded) out.push(['Funded accounts', String(x.funded)]);
  return out;
}

/** The profile card's middle: your line (up to three lines) and your socials as micro label + handle. */
function vcProfileAbout(ctx, box, d, pal, u, micro) {
  let y = box.y;
  const bottom = box.y + box.h, face = pal.face || VC_SANS;
  ctx.textAlign = 'left';
  if (d.bio) {
    const sizeB = Math.max(micro, Math.round(u * 3.1));
    const lh = sizeB * 1.3;
    ctx.font = `400 ${sizeB}px ${face}`;
    const room = Math.max(0, Math.min(3, Math.floor((bottom - y - (d.socials.length ? micro * 2.6 : 0)) / lh)));
    const lines = room ? vcWrap(ctx, d.bio, box.w, room) : [];
    ctx.fillStyle = pal.muted;
    lines.forEach((text, i) => ctx.fillText(text, box.x, y + sizeB + i * lh));
    y += lines.length * lh + micro * 1.1;
  }
  // socials: one row, wrapping while there is room; a long handle ends with an ellipsis
  const size = Math.round(micro * 1.15);
  const items = d.socials.slice(0, 6).map(([label, value]) => {
    const lw = vcLabelWidth(ctx, label, micro) + micro * 0.9;
    ctx.font = `400 ${size}px ${face}`;
    const handle = vcClip(ctx, socialText(value), Math.max(micro * 3, box.w - lw));
    return { label, handle, lw, w: lw + ctx.measureText(handle).width };
  });
  const space = micro * 1.8, rows = [];
  for (const it of items) {
    const row = rows[rows.length - 1];
    if (row && row.w + space + it.w <= box.w) { row.list.push(it); row.w += space + it.w; } else rows.push({ list: [it], w: it.w });
  }
  y += size;
  for (const [i, row] of rows.entries()) {
    if (i) y += size * 1.7;
    if (y > bottom) break;
    let x = box.x;
    for (const it of row.list) {
      vcLabel(ctx, it.label, x, y, micro, pal.muted, 'left', box.w);
      ctx.font = `400 ${size}px ${face}`;
      ctx.fillStyle = pal.ink;
      ctx.fillText(it.handle, x + it.lw, y);
      x += it.w + space;
    }
  }
  return y; // where the words end
}

/** Vision's profile card: your picture and @name, the period's P&L big (R when money is hidden), your line and
 *  socials, then your numbers. `d`: { name, tag, avatar, period, st, totalR, rules, paid, funded, on, bio, socials, useR }. */
function drawVisionProfileCard(canvas, d, o) {
  if ((o.finish === 'monopo' || o.finish === 'studio') && typeof drawEditorialCard === 'function') {
    const useR = !!d.useR, st = d.st, total = useR ? d.totalR : st.net;
    drawEditorialCard(canvas, {
      kicker: `VISION · ${tx('Profile')}`,
      right: tx(PERIODS[d.period] || 'All time'),
      badge: `@${d.name || tx('Trader')}`,
      hero: st.trades ? (useR ? vcSignedR(total) : vcSignedMoney(total)) : '—',
      sub: d.bio || d.tag || '',
      isWin: (total || 0) >= 0,
      equity: d.equity || [],
      facts: [['Trades', Number(st.trades || 0).toLocaleString('en-US')], ['Win rate', st.trades ? `${Math.round(st.winRate)}%` : '—'], ['PF', st.profitFactor !== null && Number.isFinite(st.profitFactor) ? st.profitFactor.toFixed(2) : '—']],
    }, o);
    return;
  }
  const pal = vcPalette(o.skin, o.settings, o);
  const useR = !!d.useR;
  const st = d.st;
  const total = useR ? d.totalR : st.net;
  const known = total !== null && Number.isFinite(total);
  const outcome = !st.trades || !known ? 'even' : useR ? (total > 0 ? 'win' : total < 0 ? 'loss' : 'even') : vcOutcome(total);
  const wide = o.w / o.h > 1.4;
  const line = d.on.pnl && known && d.equity && d.equity.length > 2 ? d.equity : null;
  vcHeroCard(canvas, { ...o, holder: '' }, {
    pal, tone: pal[VC_TONE[outcome]], outcome,
    about: { tag: d.tag, bio: d.bio, socials: d.socials },
    curve: line ? { values: line, progress: 1 } : null,
    right: '',
    avatar: { img: d.avatar, initial: d.name },
    eyebrow: `@${d.name}`,
    file: [`@${d.name}`],
    tag: wide ? '' : d.tag, // beside the name there is no room on a wide card: the line goes under the result
    hero: d.on.pnl && st.trades && known ? (useR ? vcSignedR(total) : vcSignedMoney(total)) : '',
    word: tx(PERIODS[d.period] || 'All time'),
    facts: vcProfileFacts(st, d, d.on, useR),
    // your line and socials need room: fewer facts when there is something to say
    limit: d.bio || d.socials.length ? (wide ? 6 : o.h > o.w ? 4 : 2) : undefined,
    middleMin: line && !d.bio && !d.socials.length ? 16 : 0, // with nothing written, a row of numbers gives way for the line
    middleMax: o.h * 0.5,
    middle: d.bio || d.socials.length || line ? (ctx, box, k) => {
      const about = wide && !d.bio && d.tag ? { ...d, bio: d.tag } : d;
      const end = about.bio || about.socials.length ? vcProfileAbout(ctx, box, about, pal, k.u, k.micro) + k.u * 4 : box.y;
      // your equity line for the period fills what your words leave
      const room = box.y + box.h - end;
      if (line && room > k.u * 7) vcSpark(ctx, { x: box.x, y: end, w: box.w, h: room }, line, pal, pal[VC_TONE[outcome]]);
    } : null,
  });
}

/** Vision's profile card in the Share profile dialog, under the period row. Updates in place when periods switch. */
ShareStatsModal.prototype.renderVisionProfile = function renderVisionProfile(contentEl, d) {
  const get = () => this.vcProfileState || d;
  const ui = vcDialog(this, contentEl, {
    card: 'profile',
    label: `@${d.name} ${tx('card')}`,
    draw: (canvas, o) => drawVisionProfileCard(canvas, get(), o),
    noName: true, // the name is the card's eyebrow
    saveName: (look) => `Profile ${look.skin === 'light' ? 'report' : 'card'}`,
  });
  if (ui) this.plugin.avatarImage().then((img) => { d.avatar = img || null; if (this.vcProfileState) this.vcProfileState.avatar = img || null; ui.draw(); }).catch(() => {});
};

// ---------- the review card on the kit ----------

/** The review card's facts, rules first, mistakes second, money last. `d`: { trades, count, total, winRate, rules, mistakes: [name, n] | null,
 *  mistakeCount, money (show money), useR }. */
function vcReviewFacts(d) {
  const out = [];
  const ruled = !!(d.rules && d.rules.total);
  if (ruled) out.push(['Rules kept', `${d.rules.kept} / ${d.rules.total}`]);
  out.push(['Mistakes', d.mistakeCount ? `${d.mistakes[0]} ×${d.mistakes[1]}${d.mistakeCount > d.mistakes[1] ? ` +${d.mistakeCount - d.mistakes[1]}` : ''}` : tx('None')]);
  if (ruled) out.push(['Win rate', d.count ? `${Math.round(d.winRate)}%` : '—']);
  if (d.showMoney) out.push([d.useR ? 'Net R' : 'Net P&L', d.useR ? (vcSignedR(d.total) || '—') : vcSignedMoney(d.total)]);
  return out;
}

/** The review card: the hero is rules kept ("5 / 6" with one accent word), then the day's own words, an equity line,
 *  and the facts. `d`: periodFacts + vcReviewFacts' fields + { title, label, words }. */
function drawVisionReviewCard(canvas, d, o) {
  if ((o.finish === 'monopo' || o.finish === 'studio') && typeof drawEditorialCard === 'function') {
    const r = d.rules || { kept: 0, total: 0, pct: null };
    drawEditorialCard(canvas, {
      kicker: `VISION · ${tx(d.label || 'Review')}`,
      right: d.title || '',
      badge: tx(r.total && r.pct >= 100 ? 'Clean review' : 'Review'),
      hero: r.total ? `${r.kept} / ${r.total}` : (d.count ? `${Math.round(d.winRate)}%` : '—'),
      sub: d.words || tx(r.total ? 'Rules kept' : 'Win rate'),
      isWin: r.total ? r.pct >= 50 : (d.total || 0) >= 0,
      equity: d.equity || [],
      facts: [['Trades', String(d.count || 0)], ['Win rate', d.count ? `${Math.round(d.winRate)}%` : '—'], ['Net', d.useR ? (vcSignedR(d.total) || '—') : vcSignedMoney(d.total || 0)]],
    }, o);
    return;
  }
  const pal = vcPalette(o.skin, o.settings, o);
  const r = d.rules || { kept: 0, total: 0, pct: null };
  // no rule was ticked on these trades: the hero falls back to the win rate, so the card still says something
  const outcome = !r.total ? (d.useR ? (d.total > 0 ? 'win' : d.total < 0 ? 'loss' : 'even') : vcOutcome(d.total)) : r.pct >= 100 ? 'win' : r.pct < 50 ? 'loss' : 'even';
  const tone = pal[VC_TONE[outcome]];
  const word = !r.total ? tx(VC_WORD[outcome]) : r.pct >= 100 ? tx('clean') : r.pct < 50 ? tx('broken') : tx('mixed');
  const tag = d.count ? `${d.count} ${tx(d.count === 1 ? 'trade' : 'trades')}` : '';
  vcHeroCard(canvas, o, {
    pal, tone, outcome,
    right: d.title,
    eyebrow: tx(d.label),
    file: [tx(d.label), String(d.title || '').split(' · ').pop()],
    tag, more: tag,
    curve: d.equity && d.equity.length >= 2 ? { values: d.equity, progress: 1 } : null,
    hero: r.total ? `${r.kept} / ${r.total}` : (d.count ? `${Math.round(d.winRate)}%` : ''),
    word: d.count ? word : tx('No trades'),
    wordNote: d.count ? tx(r.total ? 'rules kept' : 'win rate') : '',
    note: d.words || '',
    facts: d.count ? vcReviewFacts(d) : [],
    middleMax: o.h * 0.42,
    middle: d.equity && d.equity.length >= 2 ? (ctx, b) => vcSpark(ctx, b, d.equity, pal, tone) : null,
  });
}

/** The Review card dialog's Vision body: Night or Day. */
ReviewCardModal.prototype.renderVisionReview = async function renderVisionReview(contentEl, mine, trades) {
  const settings = this.plugin.settings;
  const vc = settings.visionCard || {};
  const day = this.range === 'day' ? await this.plugin.readDayReview(this.date, this.accountScope) : null;
  const happened0 = day && day.happened ? String(day.happened).replace(/\s+/g, ' ').trim() : '';
  const label = { day: 'Day review', week: 'Week review', month: 'Month review' }[this.range] || 'Day review';
  const title = this.range === 'month' ? this.date.slice(0, 7) : this.range === 'week' ? `${tx('Week')} ${isoWeek(this.date)} · ${mondayOf(this.date)}` : this.date;
  const data = () => {
    const cur = this.vcReviewTrades || trades;
    const stats = rulesKeptStats(cur);
    const mistakes = new Map();
    let mistakeCount = 0;
    for (const t of cur) for (const m of t.mistakes || []) { mistakes.set(m, (mistakes.get(m) || 0) + 1); mistakeCount++; }
    const top = [...mistakes.entries()].sort((a, b) => b[1] - a[1])[0] || null;
    const words = this.vcReviewWords !== undefined ? this.vcReviewWords : happened0;
    const lbl = { day: 'Day review', week: 'Week review', month: 'Month review' }[this.range] || 'Day review';
    const ttl = this.range === 'month' ? this.date.slice(0, 7) : this.range === 'week' ? `${tx('Week')} ${isoWeek(this.date)} · ${mondayOf(this.date)}` : this.date;
    const show = (settings.visionCard || {}).rvMoney !== false;
    const useR = !!settings.hideMoney || !show;
    const pf = periodFacts(cur, useR);
    return { ...pf, rules: stats, mistakes: top, mistakeCount, showMoney: true, useR, label: lbl, title: ttl,
      words: words.length > 90 ? `${words.slice(0, 87)}…` : words, equity: (settings.visionCard || {}).rvEquity === false ? null : pf.equity };
  };
  this.vcReviewTrades = trades;
  this.vcReviewWords = happened0;
  vcDialog(this, contentEl, {
    card: 'review',
    label: `${tx(label)} ${title}`,
    draw: (canvas, o) => drawVisionReviewCard(canvas, data(), o),
    rows: (controls) => {
      if (!settings.hideMoney) vcSeg(controls, 'Money', [[true, 'Show'], [false, 'Hide']], (vc.rvMoney !== false), (v) => vcKeep(this, { rvMoney: v }));
      vcSeg(controls, 'Equity line', [[true, 'Show'], [false, 'Hide']], (vc.rvEquity !== false), (v) => vcKeep(this, { rvEquity: v }));
    },
    saveName: (look) => `Review ${this.date}${this.range === 'day' ? '' : ` ${this.range}`}${look.skin === 'light' ? ' report' : ''}`,
  });
};
