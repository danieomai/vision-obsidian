// ---------- theme cards: a theme's own design for the Vision cards ----------
// The kit (22h) gathers what a card says; a theme listed here lays that same content out in its own way (the Theme
// finish only). `c` is what vcHeroCard is given (or the quote card's { quote, by }), plus the figures behind the
// drawing in its middle: `line` (a trade's price line), `bars`, `curve`, `calendar`, `about` (profile words) and `file` (the card's name in
// parts).

const VC_THEME_CARDS = { liquidMonopo: vcMonopoCard, liquidApplePro: vcUltraCard, liquidCursor: vcCursorCard, liquidTrueLab: vcLabCard };

/** The one place the kit asks: true when the card's theme has its own design and drew it. */
function vcThemeCard(canvas, o, c) {
  const paint = o.finish !== 'monopo' && o.finish !== 'studio' && VC_THEME_CARDS[activeVibe(o)];
  if (!paint) return false;
  paint(canvas, o, c);
  return true;
}

// ---------- what the painters share ----------

/** Text in one face: `say` sets it at its size, down to the card's floor to fit `width`, then ends it with an
 *  ellipsis, and returns how wide it came out; `width` measures it. */
function vcSayer(face) {
  const say = (ctx, text, x, y, size, colour, { align = 'left', width = 0, weight = 400 } = {}) => {
    const font = (s) => `${weight} ${s}px ${face}`;
    let s = Math.max(Math.round(size), vcFloorOf(ctx));
    let said = String(text);
    if (width) { s = vcFit(ctx, said, font, s, width); said = vcClip(ctx, said, width); }
    ctx.font = font(s);
    ctx.fillStyle = colour;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(said, x, y);
    const w = ctx.measureText(said).width;
    ctx.textAlign = 'left';
    return w;
  };
  const width = (ctx, text, size, weight = 400) => {
    ctx.font = `${weight} ${Math.max(Math.round(size), vcFloorOf(ctx))}px ${face}`;
    return ctx.measureText(String(text)).width;
  };
  return { face, say, width };
}

/** A path through screen points. */
function vcThemePath(ctx, pts, width, colour) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.lineWidth = width;
  ctx.strokeStyle = colour;
  ctx.stroke();
}

/** What a trade's price line passes through: { pts: [{ price, f }], entry, exit } (`f`: how far along, 0 to 1), from
 *  the fetched bars or else from the trade's own entry and exit; { loading } while the bars are on their way; null when
 *  there is nothing to draw. `straight`: made from the entry and exit alone. */
function vcLinePoints(L) {
  const t = L.trade, raw = (L.chart && L.chart.points) || [];
  const view = raw.length >= 2 ? chartWindow(raw, t, L.chart.plan, 'tight') : null;
  if (view && view.points.length >= 2) {
    // a long hold has thousands of bars: a calm line keeps about 150 of them, the entry and exit among them
    const all = view.points, step = Math.max(1, Math.ceil(all.length / 150)), span = all[all.length - 1].ms - all[0].ms;
    const keep = all.map((_, i) => i).filter((i) => i % step === 0 || i === view.entry || i === view.exit || i === all.length - 1);
    const pts = keep.map((i) => ({ price: all[i].price, f: span > 0 ? (all[i].ms - all[0].ms) / span : i / (all.length - 1) }));
    return { pts, entry: keep.indexOf(view.entry), exit: keep.indexOf(view.exit) };
  }
  if (L.loading) return { loading: true };
  const a = Number(t.entry), b = Number(t.exit);
  if (t.pnlOnly || !Number.isFinite(a) || !Number.isFinite(b)) return null;
  return { pts: [{ price: a, f: 0 }, { price: a, f: 0.22 }, { price: b, f: 0.78 }, { price: b, f: 1 }], entry: 1, exit: 2, straight: true };
}

/** The entry and exit dots on a line at screen points `xy`, held apart when they would touch. */
function vcLineDots(xy, entry, exit, r) {
  const both = entry >= 0 && exit > entry;
  const at = both ? vcMarkSpread(xy[entry].x, xy[entry].y, xy[exit].x, xy[exit].y, r)
    : entry >= 0 ? { ex: xy[entry].x, ey: xy[entry].y } : null;
  return { both, dots: !at ? [] : [{ x: at.ex, y: at.ey, filled: false, tag: 'Entry' }, ...(both ? [{ x: at.xx, y: at.xy, filled: true, tag: 'Exit' }] : [])] };
}

/** The words on a line, each where it crosses the least: the stop and target by their lines and, with `tags`, the dots'
 *  names. `knock`: the ground's colour, to part the lines round a word that still has to cross them. */
function vcLineWords(ctx, { box, path, levels, Y, dots, tags, spare = false, r, k, ls, colour, face, knock = '' }) {
  const taken = dots.map((d) => ({ x0: d.x - r, x1: d.x + r, y0: d.y - r, y1: d.y + r }));
  const place = (text, x, y, spots) => {
    const tw = face.width(ctx, text, ls);
    const [lx, ly] = vcClearSpot(box, path, x, y, r, tw, ls, spots(tw), taken);
    taken.push({ x0: lx - ls / 2, x1: lx + tw + ls / 2, y0: ly - ls, y1: ly + 4 });
    return { text, lx, ly, tw };
  };
  const write = ({ text, lx, ly }) => {
    if (knock) { ctx.lineWidth = ls * 0.4; ctx.strokeStyle = knock; ctx.strokeText(text, lx, ly); }
    face.say(ctx, text, lx, ly, ls, colour);
  };
  const left = box.x, right = box.x + box.w;
  for (const l of levels) {
    const y = Y(l.price);
    write(place(l.label, right, y, (tw) => [[right - tw, y - 9 * k], [left, y - 9 * k], [right - tw, y + ls + 3], [left, y + ls + 3], [left + (box.w - tw) / 2, y - 9 * k], [left + (box.w - tw) / 2, y + ls + 3]]));
  }
  if (!tags) return;
  const names = dots.map((d) => {
    const up = d.y - r - 10 * k, down = d.y + r + ls;
    return place(tx(d.tag), d.x, d.y, (tw) => {
      const mid = Math.max(box.x, Math.min(box.x + box.w - tw, d.x - tw / 2));
      const first = d.filled ? [up, down] : [down, up], beside = d.y + ls * 0.36;
      return [...first.map((row) => [mid, row]), [d.x + r + 8, beside], [d.x - r - 8 - tw, beside], ...first.flatMap((row) => [[d.x + r, row], [d.x - r - tw, row]])];
    });
  });
  // the facts already name entry and exit: rather no words here than words on the line
  const onLine = ({ lx, ly, tw }) => path.some((p, i) => i && Array.from({ length: 9 }, (_, n) => n / 8).some((f) => {
    const x = path[i - 1].x + (p.x - path[i - 1].x) * f, y = path[i - 1].y + (p.y - path[i - 1].y) * f;
    return x > lx - 2 && x < lx + tw + 2 && y > ly - ls * 0.8 && y < ly + 2;
  }));
  if (spare && names.some(onLine)) return;
  names.forEach(write);
}

/** A running result from `x` across `w`, in the card's tone, over a faint line at zero. It draws itself on Replay;
 *  `edge` keeps a round end of the stroke from being cut while it does. */
function vcThemeCurve(ctx, x, w, band, C, { tone, zero, k, thick, edge = 0 }) {
  const values = C.values;
  if (!values || values.length < 2) return;
  let lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  if (!(hi > lo)) hi = lo + 1;
  const Y = (v) => band.y + band.h - ((v - lo) / (hi - lo)) * band.h;
  const drawn = easeInOut(Math.max(0, Math.min(1, C.progress / 0.75)));
  ctx.save();
  if (drawn < 1) { ctx.beginPath(); ctx.rect(x - edge, band.y - 20, w * drawn + edge, band.h + 40); ctx.clip(); }
  ctx.lineJoin = 'round';
  ctx.fillStyle = zero;
  ctx.fillRect(x, Math.round(Y(0)), w, k);
  vcThemePath(ctx, values.map((v, i) => ({ x: x + (i / (values.length - 1)) * w, y: Y(v) })), thick, tone);
  ctx.restore();
}

/** The short names of a calendar's days, Monday first. */
const vcWeekNames = () => (LANG === 'vi' ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);

/** One form for every day's figure: the longest that `fits` them all (+$1.2k, then +1.2k), else none. */
function vcDayForm(days, useR, fits) {
  const forms = [(day) => vcDayFigure(day, useR), (day) => vcDayFigure(day, useR).replace(MONEY_FX.symbol, '')];
  return forms.find((f) => [...days.values()].every((day) => fits(f(day))));
}

/** Your line and then your socials, one under another, starting at `x`. Returns where they end. */
function vcThemeAbout(ctx, a, x, y, width, bottom, look, { full = width, most = 2 } = {}) {
  const { k, ink, muted, face } = look;
  const size = Math.max(vcFloorOf(ctx), Math.round(30 * k));
  if (a.tag && y + size <= bottom) { y += size; face.say(ctx, a.tag, x, y, size, muted, { width }); y += size * 0.75; }
  if (a.bio) {
    ctx.font = `400 ${size}px ${face.face}`;
    const room = Math.min(most, Math.floor((bottom - y) / (size * 1.35)));
    for (const line of room > 0 ? (look.wrap || vcWrap)(ctx, a.bio, width, room) : []) {
      y += size * 1.1;
      face.say(ctx, line, x, y, size, ink);
      y += size * 0.25;
    }
    y += size * 0.35;
  }
  const rows = [], space = size * 1.4, between = size * 0.35;
  for (const [label, value] of a.socials.slice(0, 6)) {
    const lw = face.width(ctx, label, size) + between;
    ctx.font = `400 ${size}px ${face.face}`;
    const handle = vcClip(ctx, socialText(value), Math.max(size * 3, full - lw));
    const it = { label, handle, lw, w: lw + face.width(ctx, handle, size) };
    const row = rows[rows.length - 1];
    if (row && row.w + space + it.w <= full) { row.list.push(it); row.w += space + it.w; } else rows.push({ list: [it], w: it.w });
  }
  for (const row of rows.slice(0, 3)) {
    if (y + size * 1.2 > bottom) break;
    y += size * 1.2;
    let at = x;
    for (const it of row.list) {
      face.say(ctx, it.label, at, y, size, muted);
      face.say(ctx, it.handle, at + it.lw, y, size, ink);
      at += it.w + space;
    }
    y += size * 0.25;
  }
  return y;
}

/** Your picture (or initial) in a small round, its left edge at `x`, its middle at `y`. */
function vcThemeAvatar(ctx, avatar, x, y, d, ink, face) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x + d / 2, y, d / 2, 0, Math.PI * 2); ctx.clip();
  if (avatar.img) ctx.drawImage(avatar.img, x, y - d / 2, d, d);
  else {
    ctx.fillStyle = vcAlpha(ink, 0.1); ctx.fillRect(x, y - d / 2, d, d);
    face.say(ctx, String(avatar.initial || '').slice(0, 1).toUpperCase(), x + d / 2, y + d * 0.17, d * 0.5, ink, { align: 'center' });
  }
  ctx.restore();
}

/** A row of facts across `w`, from the left edge. Three or four share the whole width, the last ending on the right; one or
 *  two each stand in a column of their own. When the words are
 *  too wide the space is shared by need, then the figures shrink, then the last fact is left out. `space`: the least air
 *  between two facts; `face` and `weight`: what the words are written in. */
function vcFactRow(ctx, facts, x, w, labelY, valueY, k, ink, muted, { face = VC_MP, weight = 400, space = 26 * k } = {}) {
  let list = facts, size = 42 * k;
  const need = () => list.map(([label, v]) => Math.max(face.width(ctx, tx(label), 29 * k), face.width(ctx, v, size, weight)));
  const over = () => need().reduce((a, b) => a + b, 0) + space * (list.length - 1) > w;
  while (list.length > 1 && over()) { if (size > 32 * k) size -= 2 * k; else list = list.slice(0, -1); }
  if (!list.length) return;
  const widths = need(), col = w / list.length;
  const even = list.length < 3 && widths.every((n) => n <= col - space);
  const gap = (w - widths.reduce((a, b) => a + b, 0)) / Math.max(1, list.length - 1);
  let at = x;
  list.forEach(([label, v], i) => {
    const room = even ? col - space : list.length === 1 ? w : widths[i];
    const px = even || list.length === 1 ? x + col * i : at;
    face.say(ctx, tx(label), px, labelY, 29 * k, muted, { width: room });
    face.say(ctx, v, px, valueY, size, ink, { width: room, weight });
    at += widths[i] + gap;
  });
}

// ---------- monopo: one flowing light over the whole card, the words on one left edge ----------

const VC_MP_FACE = "'TJ Onest', 'TJ Inter', sans-serif";
/** The ground and the three colours of the light's currents: warm for a win, wine for a loss, grey for break-even;
 *  softened on the Day card, where the light is laid on paper instead of added to the dark. */
const VC_MP_LIGHT = {
  glass: {
    ground: [5, 5, 5], add: true,
    win: [[234, 182, 108], [208, 122, 54], [150, 52, 38]],
    loss: [[190, 44, 76], [168, 58, 90], [104, 32, 74]],
    even: [[146, 146, 158], [140, 120, 104], [66, 74, 104]],
  },
  light: {
    ground: [248, 248, 246], add: false,
    win: [[226, 180, 96], [236, 164, 110], [214, 130, 112]],
    loss: [[212, 100, 138], [232, 148, 138], [160, 138, 206]],
    even: [[164, 168, 188], [198, 180, 158], [152, 166, 200]],
  },
};

/** The currents, in shares of the card: [height at the left edge, rise to the right edge (negative: upwards), sway,
 *  waves, phase, half width, strength, which colour, where across it starts to show, where it is full]. */
const VC_MP_CURRENTS = [
  [0.36, -0.34, 0.052, 4.6, 0.5, 0.062, 0.86, 0, 0.0, 0.9],
  [0.43, -0.36, 0.06, 4.1, 0.9, 0.2, 0.36, 1, -0.1, 0.8],
  [0.66, -0.34, 0.052, 4.0, 2.1, 0.098, 0.66, 1, -0.1, 0.85],
  [0.88, -0.46, 0.06, 4.6, 3.4, 0.07, 0.58, 0, 0.1, 1.0],
  [0.84, -0.26, 0.06, 3.2, 5.0, 0.15, 0.82, 2, -0.3, 0.5],
  [1.05, -0.32, 0.07, 3.9, 0.2, 0.1, 0.5, 1, 0.3, 1.0],
];

const vcMpEase = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const vcMpLin = (v) => Math.pow(v / 255, 2.2);
/** A colour's relative luminance, near enough, from a '#rrggbb'. */
const vcMpLum = (hex) => contrastRatio(hex, '#000000') * 0.05 - 0.05;

/** The light at one point of the card (`u` across, `v` down, 0 to 1): the currents, bent together so they flow. */
function vcMonopoAt(u, v, look, mood) {
  const colours = look[mood] || look.even;
  const wu = u + 0.09 * Math.sin(3.1 * v + 0.7) + 0.045 * Math.sin(6.3 * v - 2.2 * u + 2.0);
  const wv = v + 0.052 * Math.sin(3.9 * wu - 0.9) + 0.026 * Math.sin(7.3 * wu + 3.1 * v + 1.1);
  const out = look.ground.slice();
  for (const [y0, rise, sway, waves, phase, half, strength, colour, from, to] of VC_MP_CURRENTS) {
    let d = (wv - (y0 + rise * wu + sway * Math.sin(waves * wu + phase))) / (half * (0.78 + 0.42 * Math.sin(2.7 * wu + phase * 1.7)));
    d /= d < 0 ? 0.7 : 1.5; // a fuller fall than rise, as silk has
    const lit = strength * Math.exp(-d * d) * (0.22 + 0.78 * vcMpEase(from, to, u));
    for (let i = 0; i < 3; i++) {
      out[i] += look.add ? (255 - out[i]) * (colours[colour][i] / 255) * lit : (colours[colour][i] - out[i]) * lit * 0.62;
    }
  }
  return out;
}

/** Keeps the light calm where words stand: `calm` is [left, right, top, bottom, luminance] in card px, and the light
 *  there stays under that luminance at night and over it by day. It eases in from far off and never cuts, so it reads
 *  as the light flowing round the words, not as a shape behind them. Changes `rgb` in place. */
function vcMonopoCalm(rgb, x, y, soft, calm, look) {
  let most = look.add ? 0.46 : 0.42; // where no words are
  const open = most;
  for (const [left, right, top, bottom, lum] of calm) {
    const near = vcMpEase(left - soft, left, x) * (1 - vcMpEase(right, right + soft, x)) * vcMpEase(top - soft, top, y) * (1 - vcMpEase(bottom, bottom + soft, y));
    if (near <= 0) continue;
    const here = open * Math.pow(lum / open, near);
    most = look.add ? Math.min(most, here) : Math.max(most, here);
  }
  const lum = 0.2126 * vcMpLin(rgb[0]) + 0.7152 * vcMpLin(rgb[1]) + 0.0722 * vcMpLin(rgb[2]);
  if (look.add) {
    const knee = most * 0.55;
    if (lum <= knee) return;
    const to = knee + (most - knee) * (1 - Math.exp(-(lum - knee) / (most - knee)));
    const by = Math.pow(to / lum, 1 / 2.2);
    for (let i = 0; i < 3; i++) rgb[i] *= by;
    return;
  }
  const paper = 0.938, deep = paper - lum, room = paper - most, knee = room * 0.55;
  if (deep <= knee) return;
  const to = knee + (room - knee) * (1 - Math.exp(-(deep - knee) / (room - knee)));
  for (let i = 0; i < 3; i++) rgb[i] = look.ground[i] + (rgb[i] - look.ground[i]) * (to / deep);
}

/** Paints the light into a canvas `sw` x `sh` standing for a card `W` x `H`: worked out at every fourth point, joined
 *  smoothly, and dithered so that no band shows. */
function vcMonopoPaint(g, sw, sh, W, H, skin, mood, calm) {
  const img = g.createImageData && g.createImageData(sw, sh);
  if (!img || !img.data) return false;
  const look = VC_MP_LIGHT[skin], qw = Math.ceil(sw / 4) + 1, qh = Math.ceil(sh / 4) + 1, soft = W * 0.2;
  const field = new Float32Array(qw * qh * 3);
  for (let y = 0; y < qh; y++) for (let x = 0; x < qw; x++) {
    const u = x / (qw - 1), v = y / (qh - 1), rgb = vcMonopoAt(u, v, look, mood);
    vcMonopoCalm(rgb, u * W, v * H, soft, calm, look);
    field.set(rgb, (y * qw + x) * 3);
  }
  const data = img.data, order = [0, 2, 3, 1];
  for (let y = 0; y < sh; y++) {
    const fy = (y / Math.max(1, sh - 1)) * (qh - 1), y0 = Math.min(qh - 2, Math.floor(fy)), ty = fy - y0;
    for (let x = 0; x < sw; x++) {
      const fx = (x / Math.max(1, sw - 1)) * (qw - 1), x0 = Math.min(qw - 2, Math.floor(fx)), tx0 = fx - x0;
      const a = (y0 * qw + x0) * 3, b = a + qw * 3, at = (y * sw + x) * 4;
      const dither = ((order[(y % 2) * 2 + (x % 2)] + 0.5) / 4 - 0.5) * 0.75; // enough to hide a band, little enough for a small file
      for (let i = 0; i < 3; i++) {
        const up = field[a + i] + (field[a + 3 + i] - field[a + i]) * tx0, down = field[b + i] + (field[b + 3 + i] - field[b + i]) * tx0;
        data[at + i] = Math.round(up + (down - up) * ty + dither);
      }
      data[at + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return true;
}

/** The light is painted once per look and kept, so a Replay frame only copies it. It is painted at half size and
 *  stretched to the card's own size; a sharper export repeats those pixels, so the PNG stays small. */
const VC_MP_KEPT = new Map();
function vcMonopoLayer(ctx, key, W, H, paint) {
  const doc = typeof document !== 'undefined' && document.createElement ? document : null;
  let sheet = doc ? VC_MP_KEPT.get(key) : null;
  if (doc && !sheet) {
    const half = doc.createElement('canvas'), full = doc.createElement('canvas');
    const h = half && half.getContext && half.getContext('2d'), f = full && full.getContext && full.getContext('2d');
    if (h && f) {
      half.width = Math.ceil(W / 2); half.height = Math.ceil(H / 2);
      paint(h, half);
      full.width = W; full.height = H;
      f.imageSmoothingQuality = 'high';
      f.drawImage(half, 0, 0, half.width * 2, half.height * 2);
      sheet = full;
      VC_MP_KEPT.set(key, sheet);
      if (VC_MP_KEPT.size > 8) VC_MP_KEPT.delete(VC_MP_KEPT.keys().next().value);
    }
  }
  ctx.save();
  if (sheet) {
    ctx.imageSmoothingEnabled = !(ctx.getTransform && ctx.getTransform().a > 1);
    ctx.drawImage(sheet, 0, 0, W, H);
  } else paint(ctx, null);
  ctx.restore();
}

/** The whole card's light, calm where `calm` says words will stand. */
function vcMonopoLight(ctx, W, H, skin, mood, calm) {
  const at = calm.map(([left, right, top, bottom, lum]) => [...[left, right, top, bottom].map(Math.round), Math.round(lum * 1000) / 1000]);
  vcMonopoLayer(ctx, [W, H, skin, mood, JSON.stringify(at)].join(), W, H, (g, half) => {
    if (half && vcMonopoPaint(g, half.width, half.height, W, H, skin, mood, at)) return;
    g.fillStyle = `rgb(${VC_MP_LIGHT[skin].ground})`; g.fillRect(0, 0, W, H); // nowhere to work the light out: the ground alone
  });
}

/** How calm the light has to be under each kind of thing: words (with `tones` among their colours), the head, the
 *  drawing and the facts. */
function vcMonopoCalms(skin, tones) {
  const lums = tones.filter(Boolean).map(vcMpLum);
  if (skin === 'light') return { words: Math.min(0.86, Math.max(0.68, ...lums.map((l) => 4.9 * (l + 0.05) - 0.05))), head: 0.7, draw: 0.66, foot: 0.74 };
  return { words: Math.max(0.012, Math.min(0.062, ...lums.map((l) => (l + 0.05) / 4.9 - 0.05))), head: 0.08, draw: 0.085, foot: 0.05 };
}

const VC_MP = vcSayer(VC_MP_FACE);
const vcMonopoSay = VC_MP.say;
const vcMonopoWidth = VC_MP.width;
/** Parts in different colours on one line from `x`, a middle dot between them; shrunk together to fit `width`. */
function vcMonopoMeta(ctx, parts, x, y, size, dim, width) {
  const gap = '  ·  ';
  let s = Math.max(Math.round(size), vcFloorOf(ctx));
  const all = () => vcMonopoWidth(ctx, parts.map((p) => p[0]).join(gap), s);
  while (s > vcFloorOf(ctx) && all() > width) s -= 1;
  // too long even at the floor: the last part gives way
  while (parts.length > 1 && all() > width) parts = parts.slice(0, -1);
  if (all() > width) { vcMonopoSay(ctx, parts[0][0], x, y, s, parts[0][1], { width }); return; }
  parts.forEach(([text, colour], i) => {
    if (i) x += vcMonopoSay(ctx, gap, x, y, s, dim);
    x += vcMonopoSay(ctx, text, x, y, s, colour);
  });
}

/** `text` on at most `most` lines of `width`, narrowed where it can be so that no word or two are left on a line alone. */
function vcMonopoWrap(ctx, text, width, most) {
  const lines = vcWrap(ctx, text, width, most);
  const alone = (list) => {
    const last = list.length > 1 ? list[list.length - 1].trim() : '';
    return !!last && (!/\s/.test(last) || ctx.measureText(last).width < width * 0.3);
  };
  for (let w = width * 0.96; alone(lines) && w > width * 0.6; w -= width * 0.04) {
    const again = vcWrap(ctx, text, w, most);
    if (again.length !== lines.length || again.join(' ') !== lines.join(' ')) break;
    if (!alone(again)) return again;
  }
  return lines;
}

/** A trade's price line from one edge of the card to the other: thin and pale, the trade itself brighter. SL and TP are
 *  dashed across the card; the dots are named only when the facts below do not name entry and exit. */
function vcMonopoLine(ctx, W, band, L, look) {
  const { k, m, tone, muted, pale, ground, named } = look;
  const data = vcLinePoints(L);
  if (!data) return;
  if (data.loading) { vcMonopoSay(ctx, tx('Loading price line…'), m, band.y + band.h / 2, 29 * k, muted, { width: W - m * 2 }); return; }
  const { pts, entry, exit } = data;
  const r = 11 * k, levels = L.levels || [];
  const { lo, hi } = vcPriceSpan(pts.map((p) => p.price), levels);
  const Y = (v) => band.y + band.h - ((v - lo) / (hi - lo)) * band.h;
  // a dot at the very edge would be cut: the line then runs level to that edge
  const left = entry >= 0 && pts[entry].f * W < r * 3 ? m : 0;
  const right = exit >= 0 && pts[exit].f * W > W - r * 3 ? m : 0;
  const xy = pts.map((p) => ({ x: left + p.f * (W - left - right), y: Y(p.price) }));
  const whole = [...(left ? [{ x: 0, y: xy[0].y }] : []), ...xy, ...(right ? [{ x: W, y: xy[xy.length - 1].y }] : [])];
  const drawn = easeInOut(Math.max(0, Math.min(1, L.progress / 0.75)));
  const mark = vcLineDots(xy, entry, exit, r), both = mark.both, dots = L.marks ? mark.dots : [];
  ctx.save();
  if (drawn < 1) { ctx.beginPath(); ctx.rect(-r, 0, W * drawn + r, band.y + band.h + 200 * k); ctx.clip(); }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (levels.length) {
    ctx.setLineDash([3 * k, 9 * k]);
    for (const l of levels) vcThemePath(ctx, [{ x: 0, y: Y(l.price) }, { x: W, y: Y(l.price) }], 2 * k, pale);
    ctx.setLineDash([]);
  }
  vcThemePath(ctx, whole, 2.5 * k, pale);
  if (both) vcThemePath(ctx, xy.slice(entry, exit + 1), 5 * k, tone);
  for (const d of dots) {
    ctx.beginPath(); ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
    ctx.fillStyle = d.filled ? tone : ground;
    ctx.fill();
    ctx.lineWidth = 4 * k; ctx.strokeStyle = tone; ctx.stroke();
  }
  const ls = Math.max(vcFloorOf(ctx), Math.round(28 * k));
  vcLineWords(ctx, { box: { x: m, y: band.y, w: W - m * 2, h: band.h }, path: whole, levels, Y, dots, tags: !named, r, k, ls, colour: muted, face: VC_MP });
  ctx.restore();
}

/** Bars rising from a line that runs from edge to edge: a win above it, a loss under it. */
function vcMonopoBars(ctx, W, band, B, look) {
  const { k, m, pal, muted, pale } = look;
  const vals = B.values.map((v) => (Number.isFinite(v) ? v : 0));
  if (!vals.length) return;
  // the first bar stands on the words' left edge and the last on the right margin, their names with them
  const n = vals.length, slot = n > 1 ? (W - m * 2) / (n - 0.5) : W - m * 2;
  const bw = Math.max(3, Math.min(9 * k, slot * 0.5));
  const pitch = n > 1 ? (W - m * 2 - bw) / (n - 1) : W - m * 2;
  const at = (i) => m + bw / 2 + pitch * i;
  const size = Math.max(vcFloorOf(ctx), Math.round(28 * k));
  const names = B.labels && B.labels.length === n ? B.labels : null;
  const widest = names ? Math.max(...names.map((l) => vcMonopoWidth(ctx, l, size))) : 0;
  const room = widest * 1.5 + 12 * k; // an end name stands wholly inside its bar's side, so its neighbour needs more
  const every = !widest ? 0 : room <= pitch ? 1 : room <= pitch * 2 ? 2 : 0;
  const up = Math.max(0, ...vals), down = Math.max(0, ...vals.map((v) => -v)), span = up + down || 1;
  // with only losses the line itself would sit at the very top: it keeps a little air above
  const air = up ? 0 : 36 * k;
  const h = band.h - (every ? size * 1.5 : 0) - air;
  const zero = Math.round(band.y + air + h * (up / span || (down ? 0 : 1)));
  const grow = easeInOut(Math.max(0, Math.min(1, B.progress / 0.75)));
  ctx.save();
  ctx.fillStyle = pale;
  ctx.fillRect(0, zero - k, W, 2 * k);
  vals.forEach((v, i) => {
    const tone = pal[VC_TONE[B.useR ? (v > 0 ? 'win' : v < 0 ? 'loss' : 'even') : vcOutcome(v)]];
    const tall = Math.max((Math.abs(v) / span) * h, bw) * grow;
    ctx.fillStyle = tone;
    vcRound(ctx, at(i) - bw / 2, v >= 0 ? zero - tall : zero, bw, tall, Math.min(bw / 2, tall / 2));
    ctx.fill();
    const align = i === 0 ? 'left' : i === n - 1 ? 'right' : 'center';
    const x = align === 'left' ? at(i) - bw / 2 : align === 'right' ? at(i) + bw / 2 : at(i);
    if (every && i % every === 0) vcMonopoSay(ctx, names[i], x, band.y + band.h, size, muted, { align });
  });
  ctx.restore();
}

/** The month with no boxes: the date, and under it the day's figure in its result's tone. Every column starts on its own
 *  left edge, the first on the card's and the last ending at the right margin. */
function vcMonopoCalendar(ctx, box, cal, look) {
  const { k, pal, ink, muted } = look;
  const { data, useR, today } = cal;
  const { cells, cols, rows, days } = vcMonthCells(data);
  const size = Math.max(vcFloorOf(ctx), Math.round(28 * k));
  const head = size * 1.7;
  const rowH = Math.min((box.h - head) / rows, size * 4);
  const names = vcWeekNames();
  const room = box.w / cols - 10 * k;
  const form = vcDayForm(days, useR, (text) => vcMonopoWidth(ctx, text, size) <= room);
  const widest = Math.max(...names.map((t) => vcMonopoWidth(ctx, t, size)), ...[...days.values()].map((day) => (form ? vcMonopoWidth(ctx, form(day), size) : 0)));
  const pitch = (box.w - widest) / Math.max(1, cols - 1);
  for (let c = 0; c < cols; c++) vcMonopoSay(ctx, names[c], box.x + pitch * c, box.y + size, size, muted);
  const stack = rowH >= size * 2.2;
  for (const cell of cells) {
    const x = box.x + pitch * cell.col, y = box.y + head + cell.row * rowH;
    const day = days.get(cell.date);
    if (!day && cell.date >= today) continue; // days still to come are left empty
    const fig = day && form ? form(day) : '';
    if (stack || !fig) vcMonopoSay(ctx, String(cell.n), x, y + size, size, muted);
    const tone = day ? pal[VC_TONE[vcDayOutcome(day, useR)]] : ink;
    if (fig) vcMonopoSay(ctx, fig, x, y + (stack ? size * 2.15 : size), size, look.pictured ? ink : tone); // over your own photo the sign says it, in the plain text colour
    if (!day || fig) continue;
    // no room for figures: a short line says how the day went
    const under = y + size + 8 * k, long = Math.min(room, 44 * k);
    ctx.fillStyle = tone;
    ctx.fillRect(x, Math.min(under, y + rowH - 4 * k), long, 4 * k);
  }
}

/** A line of words as part of a stack: `gap` of air above it, its capitals `size * 0.74` high. */
function vcMonopoRow(ctx, text, x, size, colour, gap, width, weight = 400) {
  const s = Math.max(Math.round(size), vcFloorOf(ctx));
  return { gap, h: s * 0.74, right: x + Math.min(width, vcMonopoWidth(ctx, text, s, weight)), draw: (top) => vcMonopoSay(ctx, text, x, top + s * 0.74, s, colour, { width, weight }) };
}

/** The big figure as part of a stack, set so that its first stroke (not its box) stands on the left edge `x`. `last`: what
 *  it will say once it has counted up, which it is measured by, so nothing shifts while it counts. */
function vcMonopoFigure(ctx, text, x, size, colour, gap, width, last = text) {
  ctx.font = `300 ${Math.max(Math.round(size), vcFloorOf(ctx))}px ${VC_MP_FACE}`;
  const m = ctx.measureText(last), up = m.actualBoundingBoxAscent || size * 0.76, down = m.actualBoundingBoxDescent || 0;
  const at = x + (m.actualBoundingBoxLeft || 0) + size * 0.012;
  return { gap, h: up + down, right: at + Math.min(width, m.width), draw: (top) => vcMonopoSay(ctx, text, at, top + up, size, colour, { weight: 300, width }) };
}

/** Where each row of a stack starts when the stack starts at `top`, and how tall the stack is. */
const vcMonopoTall = (rows) => rows.reduce((a, r) => a + r.gap + r.h, 0);
function vcMonopoStack(rows, top) {
  return rows.map((row) => { const at = top + row.gap; top = at + row.h; return { row, at, bottom: top }; });
}

/** monopo's card, in the three sizes, Night and Day; over your own picture or video the light is left out. Everything
 *  starts on the mark's left edge: the title, the figure, the result, your words and the facts. */
function vcMonopoCard(canvas, o, c) {
  const W = o.w, H = o.h, ctx = canvas.getContext('2d'), pal = c.pal;
  const skin = o.skin === 'light' ? 'light' : 'glass', day = skin === 'light';
  const shape = W / H > 1.4 ? 'wide' : H > W * 1.1 ? 'tall' : 'square';
  const tall = shape === 'tall', wide = shape === 'wide';
  const k = wide ? H / 675 : W / 1080;
  const m = Math.round((wide ? 56 : 72) * k);
  const floor = vcFloor(W);
  const ink = pal.ink;
  const muted = day ? 'rgba(10,10,12,0.74)' : 'rgba(247,247,245,0.82)';
  const pale = day ? 'rgba(10,10,12,0.34)' : 'rgba(247,247,245,0.46)';
  const ground = `rgb(${VC_MP_LIGHT[skin].ground})`;
  const through = o.picture === SEE_THROUGH;
  const pictured = through || !!(o.picture && (o.picture.videoWidth || o.picture.width));
  const quote = c.quote !== undefined;
  const cal = c.calendar || null, about = c.about && (c.about.bio || c.about.tag || c.about.socials.length) ? c.about : null;
  const note = quote ? '' : c.note || '';
  const line = c.line || null, bars = c.bars || null, curve = c.curve || null;
  const drawing = !!(line || bars || curve);
  ctx.save();
  ctx.vcFloor = floor;

  // the facts: up to four, never saying again what the big figure or the line under it already says
  const limit = Math.min(4, c.limit === undefined ? 4 : c.limit);
  const facts = quote ? [] : (c.facts || []).filter(([, v]) => v !== c.wordNote && v !== c.hero).slice(0, limit);
  const has = facts.length > 0;

  // where things stand
  const headY = Math.round((tall ? 110 : wide ? 72 : 100) * k);
  const head = headY + Math.round((wide ? 44 : 22) * k); // the words keep clear of the mark
  const labelY = H - Math.round((tall ? 140 : wide ? 102 : 127) * k), valueY = H - Math.round((tall ? 86 : wide ? 54 : 76) * k);
  const factsTop = labelY - Math.round(32 * k);
  const foot = has ? factsTop : quote ? valueY - Math.round(56 * k) : H - m;
  // on a wide card your profile words and the month's days stand in a column of their own at the right
  const side = wide && !quote && !!(cal || about);
  const sideX = Math.round((cal ? 640 : 672) * k);
  const column = side ? sideX - 40 * k - m : W - m * 2;
  const tone = c.tone || ink;
  const calm = vcMonopoCalms(skin, cal ? [pal.up, pal.down, pal.even] : [c.hero && c.word ? tone : null]);
  const rects = [[0, W, 0, head, calm.head]];
  const marks = []; // what is drawn once the ground is down

  // the words, one under another on the left edge
  let rows = [], aboutBox = null, band = null, calBox = null;
  if (quote) {
    let size = Math.round((tall ? 80 : wide ? 56 : 74) * k), lines;
    const room = H * (wide ? 0.5 : 0.6);
    const fits = () => { ctx.font = `300 ${size}px ${VC_MP_FACE}`; lines = quoteCardLines(ctx, c.quote, column); return lines.length * size * 1.26 <= room; };
    while (!fits() && size > floor) size -= 1;
    ctx.font = `300 ${size}px ${VC_MP_FACE}`;
    lines = vcMonopoWrap(ctx, c.quote, column, Math.max(1, Math.floor(room / (size * 1.26))));
    rows = lines.map((text, i) => vcMonopoRow(ctx, text, m, size, ink, i ? size * 0.52 : 0, column, 300));
    const top = head + Math.max(0, foot - head - vcMonopoTall(rows)) * 0.55;
    for (const { row, at, bottom } of vcMonopoStack(rows, top)) { rects.push([0, row.right, at, bottom, calm.words]); marks.push(() => row.draw(at)); }
    if (c.by) {
      rects.push([0, m + vcMonopoWidth(ctx, c.by, 30 * k), valueY - 30 * k, H, calm.foot]);
      marks.push(() => vcMonopoSay(ctx, c.by, m, valueY, 30 * k, muted, { width: W - m * 2 }));
    }
  } else {
    const gap = (tall ? 40 : wide ? 20 : 32) * k;
    const titleSize = Math.max(floor, Math.round((wide ? 38 : 46) * k));
    const d = c.avatar ? Math.round(54 * k) : 0, apart = d ? d + 18 * k : 0, titleW = column - apart;
    let title = [c.eyebrow, c.titleTag].filter(Boolean).join(' ');
    if (c.titleTag && vcMonopoWidth(ctx, title, floor) > titleW) {
      ctx.font = `400 ${floor}px ${VC_MP_FACE}`;
      title = `${vcClip(ctx, c.eyebrow, titleW - vcMonopoWidth(ctx, ` ${c.titleTag}`, floor) - 4 * k)} ${c.titleTag}`;
    }
    const name = vcMonopoRow(ctx, title, m + apart, titleSize, ink, 0, titleW);
    rows.push(d ? { ...name, draw: (top) => { vcThemeAvatar(ctx, c.avatar, m, top + titleSize * 0.4, d, ink, VC_MP); name.draw(top); } } : name);

    const zMax = (cal ? (tall ? 150 : wide ? 112 : 128) : tall ? 250 : wide ? (drawing ? 114 : 170) : 200) * k;
    const big = c.hero || c.word || '';
    const fit = c.hero ? c.heroFit || c.hero : big;
    const z = vcFit(ctx, fit, (s) => `300 ${s}px ${VC_MP_FACE}`, Math.round(c.hero ? zMax : zMax * 0.66), column - 8 * k);
    const said = c.hero || vcClip(ctx, big, column - 8 * k);
    rows.push(vcMonopoFigure(ctx, said, m, z, ink, gap, column, c.hero ? fit : said));

    const meta = [c.hero ? [c.word, tone] : null, c.wordNote ? [c.wordNote, ink] : null, c.more ? [c.more, ink] : null].filter((p) => p && p[0]);
    if (meta.length) {
      const size = Math.max(floor, Math.round((wide ? 32 : 38) * k));
      const said = meta.map((p) => p[0]).join('  ·  ');
      rows.push({ gap, h: size * 0.74, right: m + Math.min(column, vcMonopoWidth(ctx, said, size)), draw: (top) => vcMonopoMeta(ctx, meta, m, top + size * 0.74, size, muted, column) });
    }

    // your own words about the day
    if (note && !(wide && cal)) {
      const size = Math.max(floor, Math.round(30 * k)), width = wide ? column : Math.min(column, 760 * k); // a wide card keeps them to one line
      ctx.font = `400 ${size}px ${VC_MP_FACE}`;
      vcMonopoWrap(ctx, note, width, 2).forEach((text, i) => rows.push(vcMonopoRow(ctx, text, m, size, muted, i ? size * 0.6 : gap * 0.8, width)));
    }

    // your line, what you wrote and your socials: under the figures, or in the right column of a wide card
    if (about) {
      const x = side ? sideX : m, width = side ? W - m - sideX : Math.min(column, 780 * k);
      const set = (top, room, pen) => vcThemeAbout(ctx, about, x, top, width, top + room, { k, ink, muted, face: pen, wrap: vcMonopoWrap }, { full: side ? width : column, most: side ? 3 : 2 });
      const quiet = { face: VC_MP.face, say: () => 0, width: VC_MP.width };
      const room = Math.max(0, foot - head - 40 * k - (side ? 0 : vcMonopoTall(rows) + gap));
      const h = set(0, room, quiet);
      if (side) aboutBox = { x, h, width, draw: (top) => set(top, room, VC_MP) };
      else rows.push({ gap: gap * 0.6, h, right: x + width, draw: (top) => set(top, room, VC_MP) });
    }

    const tallness = Math.max(vcMonopoTall(rows), aboutBox ? aboutBox.h : 0);
    const free = foot - head - tallness - (bars || (wide && drawing) ? 16 * k : 0); // bar names keep clear of the facts
    let top = head + Math.max(0, free) * (wide ? 0.5 : 0.68); // with nothing to draw, the words stand low and the light has the sky
    if (cal) top = head + (tall ? 66 : wide ? 50 : 40) * k;
    else if (drawing) {
      const most = (tall ? 390 : wide ? 180 : 320) * k, least = (bars ? 120 : 90) * k;
      const h = Math.min(most, free - (tall ? 190 : wide ? 36 : 100) * k);
      top = head + Math.max(0, free) * 0.5;
      if (h >= least || free - 24 * k >= least) {
        const tallBand = Math.max(least, h), rest = free - tallBand;
        top = head + rest * 0.44;
        // a stop or target is named above its line, so the drawing keeps that much clear of the words
        const y = top + tallness + Math.max((line && (line.levels || []).length ? 44 : bars ? 32 : 18) * k, rest * 0.4);
        band = { y, h: Math.min(tallBand, head + tallness + free - y) };
      }
    }
    for (const { row, at, bottom } of vcMonopoStack(rows, top)) { rects.push([0, row.right, at, bottom, calm.words]); marks.push(() => row.draw(at)); }
    if (aboutBox) { rects.push([aboutBox.x, W - m, top, top + aboutBox.h, calm.words]); marks.push(() => aboutBox.draw(top)); }
    if (cal) {
      calBox = wide ? { x: sideX, y: 108 * k, w: W - m - sideX, h: H - 150 * k } : { x: m, y: top + tallness + (tall ? 60 : 36) * k, w: W - m * 2, h: 0 };
      if (!wide) calBox.h = (has ? factsTop - 14 * k : H - 36 * k) - calBox.y;
      rects.push([calBox.x, calBox.x + calBox.w, calBox.y, calBox.y + calBox.h, calm.words]);
    }
    if (band) rects.push([0, W, band.y, band.y + band.h, calm.draw]);
    if (has) rects.push([0, W, factsTop, H, calm.foot]);
  }

  // the ground: your picture, or the light; then the frost, when asked for
  if (pictured) vcFrame(ctx, W, H, pal, skin, { picture: o.picture, dim: o.dim, crop: o.crop, groundOnly: true });
  else vcMonopoLight(ctx, W, H, skin, c.outcome || 'even', rects);
  // the light is already soft: blurring it shows nothing and only swells the file, so just the pane goes over it
  if (o.glass) vcGlass(ctx, W, H, day, through || !pictured);
  ctx.vcFloor = floor;
  const look = { k, m, pal, ink, muted, pale, ground, pictured, tone, face: VC_MP };

  // the head: the mark, and what the card is about
  const markW = drawBrand(ctx, m, headY, Math.round((wide ? 36 : 40) * k), ink, { theme: 'liquidMonopo' });
  const right = [c.right, o.holder].filter(Boolean).join(' · ');
  if (right) vcMonopoSay(ctx, right, W - m, headY - 2 * k, 30 * k, muted, { align: 'right', width: W - m * 2 - markW - 40 * k });
  for (const draw of marks) draw();

  // the facts at the foot, from the same left edge
  if (has) {
    const width = wide && cal ? sideX - 40 * k - m : W - m * 2;
    vcFactRow(ctx, wide && cal ? facts.slice(0, 2) : facts, m, width, labelY, valueY, k, ink, muted);
  }

  if (calBox) vcMonopoCalendar(ctx, calBox, cal, look);
  if (band) {
    if (line) vcMonopoLine(ctx, W, band, line, { ...look, named: facts.some(([label]) => label === 'Entry') && facts.some(([label]) => label === 'Exit') });
    else if (bars) vcMonopoBars(ctx, W, band, bars, look);
    else vcThemeCurve(ctx, 0, W, band, curve, { tone: look.tone, zero: pale, k, thick: 4 * k });
  }
  ctx.restore();
}

// ---------- Vision Pro Ultra Max: flat tiles on black, one thing in each ----------

/** Sizes by shape, in px of a card 1080 wide (the wide one: 675 high). m and gap: round the tiles; foot: the room the
 *  wordmark stands in; pad: inside a tile; hero: the big figure; head: the top tile; facts: the row of small tiles. */
const VC_UM = {
  tall: { m: 40, gap: 20, foot: 110, mark: 34, markAt: 46, pad: 52, title: 48, meta: 31, hero: 176, word: 46, head: 430, label: 31, value: 54, factPad: 36, facts: 270 },
  square: { m: 40, gap: 20, foot: 110, mark: 34, markAt: 46, pad: 44, title: 46, meta: 30, hero: 168, word: 44, head: 380, label: 30, value: 52, factPad: 32, facts: 200 },
  wide: { m: 28, gap: 14, foot: 68, mark: 32, markAt: 22, pad: 32, title: 38, meta: 31, hero: 120, word: 38, head: 0, label: 31, value: 46, factPad: 24, facts: 168 },
};

const vcCap = (s) => (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : '');

/** How opaque a tile has to be over a picture for its faintest words to keep 4.5:1 whatever the picture is: at night
 *  against the brightest the dim lets through, by day against the darkest. Never under 0.74, so the picture shows. */
function vcUmCover(colours, day, dim, frost, pane = day ? 255 : 29) {
  const shade = typeof dim === 'number' && Number.isFinite(dim) ? Math.max(0, Math.min(0.92, dim)) : 0.55;
  let back = day ? 247 * shade : 255 * (1 - shade);
  if (frost) back += (255 - back) * (day ? 0.4 : 0.08);
  const light = colours.map((c) => contrastRatio(c, '#000000') * 0.05 - 0.05);
  const L = Math.max(0, Math.min(1, day ? 4.6 * (Math.max(...light) + 0.05) - 0.05 : (Math.min(...light) + 0.05) / 4.6 - 0.05));
  const need = 255 * (L <= 0.0031308 ? 12.92 * L : 1.055 * L ** (1 / 2.4) - 0.055);
  const a = day ? (need - back) / (pane - back) : (back - need) / (back - pane);
  return Math.max(0.74, Math.min(0.97, a));
}

/** The top tile: what it is and when, the big figure, the result and what goes with it. `natural` is the height it
 *  asks for; `draw` sets it in a box: the name at the top, the result at the foot, the figure midway. */
function vcUmHero(ctx, c, look, holder, s, w) {
  const { ink, muted, face } = look, floor = vcFloorOf(ctx);
  const inner = w - s.pad * 2;
  const meta = Math.max(floor, s.meta), title = Math.max(floor, s.title), wordSize = Math.max(floor, s.word);
  const av = c.avatar ? Math.round(title * 1.75) : 0, avW = av ? av + Math.round(title * 0.4) : 0;
  // the name, with the date (and your name) at its end; what does not fit there goes under
  const tail = c.titleTag ? ` ${c.titleTag}` : '';
  let name = String(c.eyebrow || '');
  const under = c.about && c.about.tag ? [c.about.tag] : [];
  const spare = inner - avW - Math.min(face.width(ctx, name + tail, title, 600), inner * 0.7) - meta;
  let when = [c.right, holder].filter(Boolean).join(' · ');
  if (when && face.width(ctx, when, meta) > spare) {
    if (c.right && holder && face.width(ctx, c.right, meta) <= spare) { when = c.right; under.push(holder); }
    else {
      under.push(...(face.width(ctx, when, meta) <= inner ? [when] : [c.right, holder].filter(Boolean)));
      when = '';
    }
  }
  const nameRoom = inner - avW - (when ? face.width(ctx, when, meta) + meta : 0);
  const titleSize = vcFit(ctx, name + tail, (p) => `600 ${p}px ${face.face}`, title, nameRoom);
  if (face.width(ctx, name + tail, titleSize, 600) > nameRoom) name = vcClip(ctx, name, nameRoom - face.width(ctx, tail, titleSize, 600));
  const headH = av ? Math.max(av, titleSize + under.length * meta * 1.4) : titleSize * 0.8 + under.length * meta * 1.45;

  // with no figure to give (a dash), the word stands large in its place
  const counted = c.hero === '—' ? '' : c.hero;
  const figure = counted || vcCap(c.word);
  const figFont = (p) => `600 ${p}px ${face.face}`;
  const z = figure ? vcFit(ctx, counted ? c.heroFit || counted : figure, figFont, Math.round(counted ? s.hero : s.hero * 0.66), inner) : 0;

  // the foot, line by line: the result word at the left and R (or the trades) at the right, then whatever needs its own
  const word = counted ? vcCap(c.word) : '';
  const end = c.more || c.wordNote || '', also = c.more ? c.wordNote || '' : '';
  const lines = [];
  const wordW = word ? face.width(ctx, word, wordSize, 600) : 0, endW = end ? face.width(ctx, end, wordSize, 600) : 0;
  const alsoW = also ? face.width(ctx, also, meta) : 0, space = wordSize * 0.55;
  const endBeside = !!end && wordW + endW + (word ? space : 0) <= inner;
  const alsoBeside = !!also && !!word && wordW + space + alsoW + (endBeside ? space + endW : 0) <= inner;
  if (word || endBeside) lines.push({ h: wordSize, draw: (x, y) => {
    if (word) face.say(ctx, word, x, y, wordSize, look.tone, { weight: 600, width: inner });
    if (alsoBeside) face.say(ctx, also, x + wordW + space, y, meta, muted);
    if (endBeside) face.say(ctx, end, x + inner, y, wordSize, muted, { align: 'right', weight: 600 });
  } });
  for (const text of [also && !alsoBeside ? vcCap(also) : '', end && !endBeside ? end : ''].filter(Boolean)) {
    lines.push({ h: meta * 1.45, draw: (x, y) => face.say(ctx, text, x, y, meta, muted, { width: inner }) });
  }
  if (c.note) {
    ctx.font = `400 ${meta}px ${face.face}`;
    vcWrap(ctx, c.note, inner, 2).forEach((text, i) => lines.push({ h: meta * (i ? 1.35 : 1.7), draw: (x, y) => face.say(ctx, text, x, y, meta, ink) }));
  }
  const footH = lines.reduce((a, l) => a + l.h, 0);
  const air = Math.round(s.pad * 0.6);
  const natural = Math.ceil(s.pad * 2 + headH + z * 0.92 + footH + air * 2); // the figure's $ and comma stand past its digits

  const draw = (box) => {
    const x = box.x + s.pad, top = box.y + s.pad;
    const nameY = av ? top + (under.length ? titleSize * 0.82 : av / 2 + titleSize * 0.36) : top + titleSize * 0.76;
    if (av) vcThemeAvatar(ctx, c.avatar, x, top + av / 2, av, ink, face);
    face.say(ctx, name + tail, x + avW, nameY, titleSize, ink, { weight: 600 });
    if (when) face.say(ctx, when, x + inner, nameY, meta, muted, { align: 'right' });
    under.forEach((text, i) => face.say(ctx, text, x + avW, nameY + meta * 1.4 * (i + 1), meta, muted, { width: inner - avW }));
    let y = box.y + box.h - s.pad;
    for (let i = lines.length - 1; i >= 0; i--) { lines[i].draw(x, y); y -= lines[i].h; }
    if (!figure) return;
    const from = top + headH, to = box.y + box.h - s.pad - footH;
    const size = Math.min(z, Math.max(floor, Math.floor((to - from - 16) / 0.8)));
    face.say(ctx, figure, x - (counted ? size * 0.02 : 0), (from + to) / 2 + size * 0.36, size, ink, { weight: 600, width: counted ? 0 : inner });
  };
  return { natural, draw };
}

/** The small tiles: the label at the top, its value at the bottom, both from the left; one size for all the values.
 *  `stack`: one under another instead of side by side. */
function vcUmFacts(ctx, facts, area, look, s, stack = false) {
  const { ink, muted, face } = look, n = facts.length;
  if (!n) return;
  const w = stack ? area.w : (area.w - s.gap * (n - 1)) / n;
  const h = stack ? (area.h - s.gap * (n - 1)) / n : area.h;
  const label = Math.max(vcFloorOf(ctx), s.label);
  // a name a few pixels too wide takes a little of the margin before it takes a second line
  ctx.font = `500 ${label}px ${face.face}`;
  const widest = Math.max(...facts.map(([name]) => face.width(ctx, tx(name), label, 500)));
  let pad = Math.min(s.factPad, Math.round(w * 0.11));
  if (widest > w - pad * 2 && widest <= w - s.factPad * 1.2) pad = Math.floor((w - widest) / 2);
  const inner = w - pad * 2;
  const value = Math.min(...facts.map(([, v]) => vcFit(ctx, String(v), (p) => `600 ${p}px ${face.face}`, s.value, inner)));
  facts.forEach(([name, v], i) => {
    const x = area.x + (stack ? 0 : i * (w + s.gap)), y = area.y + (stack ? i * (h + s.gap) : 0);
    look.tile(x, y, w, h);
    ctx.font = `500 ${label}px ${face.face}`;
    const room = Math.max(1, Math.min(2, Math.floor((h - pad * 2 - value) / (label * 1.2))));
    vcWrap(ctx, tx(name), inner, room).forEach((text, j) => face.say(ctx, text, x + pad, y + pad + label * 0.76 + j * label * 1.2, label, muted, { weight: 500 }));
    face.say(ctx, v, x + pad, y + h - pad, value, ink, { weight: 600, width: inner });
  });
}

/** A trade's price line in a box (Ultra Max's tile, Cursor's file): thin and pale, the trade itself in the result's
 *  colour, the entry price as a hair, the stop and target dashed. */
function vcBoxLine(ctx, box, L, data, look) {
  const { k, pal, ink, muted, face, tone } = look;
  const ls = Math.max(vcFloorOf(ctx), Math.round(29 * k));
  if (data.loading) { face.say(ctx, tx('Loading price line…'), box.x + box.w / 2, box.y + box.h / 2 + ls * 0.36, ls, muted, { align: 'center', width: box.w }); return; }
  const { pts, entry, exit } = data;
  const r = 13 * k, levels = L.levels || [];
  const { lo, hi } = vcPriceSpan(pts.map((p) => p.price), levels);
  const Y = (v) => box.y + box.h - ((v - lo) / (hi - lo)) * box.h;
  const xy = pts.map((p) => ({ x: box.x + p.f * box.w, y: Y(p.price) }));
  const drawn = easeInOut(Math.max(0, Math.min(1, L.progress / 0.75)));
  const mark = vcLineDots(xy, entry, exit, r), dots = L.marks ? mark.dots : [];
  ctx.save();
  if (drawn < 1) { ctx.beginPath(); ctx.rect(box.x - r * 2, box.y - ls * 3, r * 2 + (box.w + r * 2) * drawn, box.h + ls * 6); ctx.clip(); }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (levels.length) {
    if (entry >= 0) { ctx.fillStyle = pal.line; ctx.fillRect(box.x, Math.round(xy[entry].y), box.w, Math.max(1, Math.round(k))); }
    ctx.setLineDash([3 * k, 9 * k]);
    for (const l of levels) vcThemePath(ctx, [{ x: box.x, y: Y(l.price) }, { x: box.x + box.w, y: Y(l.price) }], 2 * k, vcAlpha(ink, 0.34));
    ctx.setLineDash([]);
  }
  vcThemePath(ctx, xy, 3 * k, vcAlpha(ink, 0.4));
  if (mark.both) vcThemePath(ctx, xy.slice(entry, exit + 1), 6 * k, tone);
  // the dashed lines count as line too, so a name is not struck through (the gap, not a number, breaks the path)
  const gap = { x: NaN, y: NaN };
  const path = [...xy, ...levels.flatMap((l) => [gap, { x: box.x, y: Y(l.price) }, { x: box.x + box.w, y: Y(l.price) }])];
  vcLineWords(ctx, { box, path, levels, Y, dots, tags: true, spare: look.named, r, k, ls, colour: muted, face, knock: look.solid });
  for (const d of dots) {
    ctx.beginPath(); ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
    ctx.fillStyle = d.filled ? tone : look.solid;
    ctx.fill();
    ctx.lineWidth = 5 * k; ctx.strokeStyle = tone; ctx.stroke();
  }
  ctx.restore();
}

/** The month in a box (Ultra Max's tile, Cursor's file): a small rounded cell for each day, tinted in the day's result
 *  with its amount; a passed day with no trade is a faint cell, a day still to come only its number. `corner`: the cells',
 *  nested in the box's. Returns the baselines its lines stand on: the day names', then each week's first words. */
function vcUmCalendar(ctx, box, cal, look, corner) {
  const { k, pal, ink, muted, face } = look;
  const { data, useR, today } = cal;
  const { cells, cols, rows, days } = vcMonthCells(data);
  const size = Math.max(vcFloorOf(ctx), Math.round(28 * k));
  const seven = cols > 5 || !!look.tight; // a weekend trader's month, or a narrow box: thinner gaps and margins, so the amounts still fit
  const gap = Math.round((seven ? 5 : 8) * k), head = Math.round(size * 1.6);
  const cw = (box.w - gap * (cols - 1)) / cols, ch = (box.h - head - gap * (rows - 1)) / rows;
  const radius = Math.min(corner, Math.min(cw, ch) * 0.3);
  const inset = Math.max((seven ? 4 : 6) * k, Math.min(14 * k, cw * (seven ? 0.04 : 0.08)));
  const names = vcWeekNames();
  for (let c = 0; c < cols; c++) face.say(ctx, names[c], box.x + c * (cw + gap) + inset, box.y + size * 0.85, size, muted, { weight: 500 });
  const form = vcDayForm(days, useR, (text) => face.width(ctx, text, size, 600) <= cw - inset * 2);
  const stack = ch >= size * 2.2;
  for (const cell of cells) {
    const x = box.x + cell.col * (cw + gap), y = box.y + head + cell.row * (ch + gap);
    const day = days.get(cell.date);
    if (day || cell.date < today) {
      ctx.fillStyle = day ? vcAlpha(pal[VC_TONE[vcDayOutcome(day, useR)]], look.day ? 0.17 : 0.24) : vcAlpha(ink, 0.045);
      vcRound(ctx, x, y, cw, ch, radius);
      ctx.fill();
    }
    const fig = day && form ? form(day) : '';
    const middle = y + ch / 2 + size * 0.36;
    if (stack || !fig) face.say(ctx, String(cell.n), x + inset, stack ? y + inset * 0.6 + size * 0.8 : middle, size, day ? vcAlpha(ink, 0.82) : muted);
    if (fig) face.say(ctx, fig, x + inset, stack ? y + ch - inset * 0.8 : middle, size, ink, { weight: 600 });
  }
  const week = (row) => box.y + head + row * (ch + gap) + (stack ? inset * 0.6 + size * 0.8 : ch / 2 + size * 0.36);
  return [box.y + size * 0.85, ...Array.from({ length: rows }, (_, row) => week(row))];
}

/** The quote in one large tile: the words set large, the date over them and their source under them. */
function vcUmQuote(ctx, box, c, holder, look, s) {
  const { k, ink, muted, face } = look, floor = vcFloorOf(ctx);
  look.tile(box.x, box.y, box.w, box.h);
  const meta = Math.max(floor, s.meta), pad = Math.round(s.pad * 1.25), inner = box.w - pad * 2, x = box.x + pad;
  const when = [c.right, holder].filter(Boolean).join(' · ');
  if (when) face.say(ctx, when, x, box.y + pad + meta * 0.76, meta, muted, { width: inner });
  if (c.by) face.say(ctx, c.by, x, box.y + box.h - pad, meta, muted, { width: inner });
  const room = box.h - pad * 2 - meta * 5;
  let size = Math.round((box.w > box.h * 1.4 ? 66 : 88) * k), lines;
  const fits = () => { ctx.font = `600 ${size}px ${face.face}`; lines = quoteCardLines(ctx, c.quote, inner); return lines.length * size * 1.24 <= room; };
  while (!fits() && size > floor) size -= 1;
  ctx.font = `600 ${size}px ${face.face}`;
  lines = vcWrap(ctx, c.quote, inner, Math.max(1, Math.floor(room / (size * 1.24))));
  const top = box.y + box.h / 2 - (lines.length * size * 1.24) / 2 + size * 0.92;
  lines.forEach((text, i) => face.say(ctx, text, x, top + i * size * 1.24, size, ink, { weight: 600 }));
}

/** Vision Pro Ultra Max's card: flat separate tiles, a wide one on top (what, when, the figure, the result), a wide one
 *  with the drawing, a row of small ones, and the wordmark under them all. On the wide card the top tile and the drawing
 *  stand side by side. A part with nothing to say has no tile: the others take its room. Over your own picture, see-through
 *  or frosted, the tiles turn translucent. */
function vcUltraCard(canvas, o, c) {
  const W = o.w, H = o.h, ctx = canvas.getContext('2d'), pal = c.pal, day = o.skin === 'light';
  const shape = W / H > 1.4 ? 'wide' : H > W * 1.1 ? 'tall' : 'square';
  const wide = shape === 'wide', k = wide ? H / 675 : W / 1080, short = Math.min(W, H);
  const s = {};
  for (const [key, v] of Object.entries(VC_UM[shape])) s[key] = Math.round(v * k);
  const through = o.picture === SEE_THROUGH;
  const pictured = through || !!(o.picture && (o.picture.videoWidth || o.picture.width));
  const raised = pictured || !!o.glass;
  let R = (shapeOf({ theme: 'liquidApplePro', radiusCustom: o.settings && o.settings.radiusCustom }).out * short) / 900;
  if (o.glass) { // the tiles stand a gap inside the frosted pane, their corners nested in its corner
    const pane = Math.round(short * 0.035), round = (shapeNow().out * short) / 1050;
    R = Math.min(R, Math.max(round - s.gap, round / 2));
    s.m = pane + s.gap;
    s.foot = pane + Math.round((wide ? 60 : 92) * k);
    s.markAt = pane + Math.round((wide ? 17 : 30) * k);
  }
  const ink = pal.ink;
  const muted = raised ? (day ? '#3a3a3c' : '#d1d1d6') : pal.muted;
  const solid = o.glass && !day ? '#2c2c2e' : pal.pane;
  const fill = pictured ? vcAlpha(pal.pane, vcUmCover([muted, pal.up, pal.down, pal.even], day, o.dim, !!o.glass)) : solid;
  const tile = (x, y, w, h) => {
    ctx.fillStyle = fill;
    vcRound(ctx, x, y, w, h, Math.max(0, Math.min(R, w / 2, h / 2)));
    ctx.fill();
  };

  ctx.save();
  if (pictured) vcFrame(ctx, W, H, pal, o.skin, { picture: o.picture, dim: o.dim, crop: o.crop, groundOnly: true });
  else {
    ctx.fillStyle = o.glass && day ? '#e8e8ed' : pal.bg; // a shade darker under frost, so a white tile still stands out
    ctx.fillRect(0, 0, W, H);
  }
  if (o.glass) vcGlass(ctx, W, H, day, through || !pictured);
  ctx.vcFloor = vcFloor(W);
  const face = vcSayer(pal.face);
  const look = { k, pal: { ...pal, muted }, day, ink, muted, solid, face, tone: c.tone || ink, tile };
  const area = { x: s.m, y: s.m, w: W - s.m * 2, h: H - s.m - s.foot };
  drawBrand(ctx, W / 2, H - s.markAt, s.mark, ink, { theme: 'liquidApplePro', align: 'center' });
  if (c.quote !== undefined) { vcUmQuote(ctx, area, c, o.holder, look, s); ctx.restore(); return; }

  const cal = c.calendar || null;
  const about = c.about && (c.about.bio || c.about.socials.length) ? { ...c.about, tag: '' } : null;
  const points = c.line ? vcLinePoints(c.line) : null;
  let drawing = cal ? 'calendar' : points ? 'line' : c.bars && c.bars.values.length ? 'bars' : c.curve && c.curve.values.length > 1 ? 'curve' : '';
  // three small tiles (the month two), never saying again what the big figure or the result line says
  const facts = (c.facts || []).filter(([, v]) => v !== c.wordNote && v !== c.hero).slice(0, cal ? 2 : 3);
  look.named = ['Entry', 'Exit'].every((name) => facts.some(([label]) => label === name));
  if (cal && shape === 'square') Object.assign(s, { pad: Math.round(36 * k), hero: Math.round(132 * k) }); // its days need the height
  const hero = (w) => vcUmHero(ctx, c, look, o.holder, s, w);
  const top = (box) => { tile(box.x, box.y, box.w, box.h); hero(box.w).draw(box); };

  // your words: the height they ask for in a tile `w` wide, and the tile itself
  const words = (box, y, bottom, pen) => vcThemeAbout(ctx, about, box.x + s.pad, y, box.w - s.pad * 2, bottom, { k, ink, muted, face: pen }, { most: 3 });
  const size = Math.max(ctx.vcFloor, Math.round(30 * k));
  const wordsHeight = (w) => Math.ceil(words({ x: 0, w }, 0, Infinity, { ...face, say: () => 0 })) + Math.round(s.pad * 1.7 - size * 0.35);
  const yours = (box) => {
    tile(box.x, box.y, box.w, box.h);
    const used = words({ x: 0, w: box.w }, 0, box.h - s.pad, { ...face, say: () => 0 });
    words(box, box.y + Math.max(s.pad * 0.7 - size * 0.35, (box.h - used - size * 0.35) / 2), box.y + box.h - s.pad * 0.5, face);
  };

  const picture = (box) => {
    tile(box.x, box.y, box.w, box.h);
    if (drawing === 'calendar') {
      const pad = Math.round((wide ? 20 : 32) * k);
      vcUmCalendar(ctx, { x: box.x + pad, y: box.y + pad, w: box.w - pad * 2, h: box.h - pad * 2 }, cal, look, Math.max(R - pad, R / 2));
      return;
    }
    const px = Math.min(s.pad, Math.round(box.w * 0.08));
    const py = drawing === 'line' ? Math.max(s.pad, Math.round(52 * k)) : Math.min(s.pad, Math.round(box.h * 0.2));
    const inside = { x: box.x + px, y: box.y + py, w: box.w - px * 2, h: box.h - py * 2 };
    if (drawing === 'line') vcBoxLine(ctx, inside, c.line, points, look);
    else if (drawing === 'bars') vcBars(ctx, inside, c.bars.values, look.pal, c.bars.progress, Math.max(ctx.vcFloor, s.label), c.bars.labels, c.bars.useR, face.face);
    else vcThemeCurve(ctx, inside.x, inside.w, inside, c.curve, { tone: look.tone, zero: pal.line, k: Math.max(1, Math.round(k)), thick: 5 * k, edge: 6 * k });
  };

  const g = s.gap;
  let factsH = facts.length ? s.facts : 0;
  if (wide) {
    const rowH = factsH ? factsH + g : 0;
    const leftW = cal ? Math.round((area.w - g) * (vcMonthCells(cal.data).cols > 5 ? 0.33 : 0.41)) : drawing || about ? Math.round((area.w - g) * 0.52) : area.w;
    const right = { x: area.x + leftW + g, y: area.y, w: area.w - leftW - g, h: cal ? area.h : area.h - rowH };
    top({ x: area.x, y: area.y, w: leftW, h: area.h - rowH });
    vcUmFacts(ctx, facts, { x: area.x, y: area.y + area.h - factsH, w: cal ? leftW : area.w, h: factsH }, look, s);
    if (about && drawing) {
      const h = Math.min(wordsHeight(right.w), right.h - g - Math.round(140 * k));
      yours({ ...right, h });
      picture({ ...right, y: right.y + h + g, h: right.h - h - g });
    } else if (about) yours(right);
    else if (drawing) picture(right);
  } else if (cal && shape === 'square') {
    // a square month: the two facts stand beside the figure, so the days get the height
    const sideW = facts.length ? Math.round((area.w - g) * 0.33) : 0;
    const w = area.w - (sideW ? sideW + g : 0);
    const h = Math.max(hero(w).natural, Math.round(310 * k));
    top({ x: area.x, y: area.y, w, h });
    vcUmFacts(ctx, facts, { x: area.x + w + g, y: area.y, w: sideW, h }, look, s, true);
    picture({ x: area.x, y: area.y + h + g, w: area.w, h: area.h - h - g });
  } else {
    const natural = hero(area.w).natural;
    const beside = shape === 'square' && !!about && drawing === 'curve'; // no height for both on a square card
    const aboutH = about && !beside ? wordsHeight(area.w) : 0;
    let head = cal ? natural : Math.max(natural, s.head);
    if (cal && factsH) factsH = Math.round(180 * k);
    const least = Math.round(({ line: 280, bars: 260, curve: 130, calendar: 520 }[drawing] || 0) * k);
    if (beside) head = Math.max(natural, Math.min(head, area.h - factsH - Math.round(300 * k) - g * 2));
    const rest = () => area.h - head - (factsH ? factsH + g : 0) - (aboutH ? aboutH + g : 0) - g;
    if (drawing) {
      if (rest() < least) head = Math.max(natural, head - (least - rest()));
      if (rest() < least && factsH) factsH = Math.max(Math.min(factsH, Math.round(170 * k)), factsH - (least - rest()));
      if (drawing === 'curve' && !beside && rest() < 100 * k) drawing = '';
    }
    if (!drawing) {
      factsH = Math.round(factsH * 1.15);
      const free = area.h - (factsH ? factsH + g : 0); // your words take a third of it, or what they need
      head = aboutH ? Math.max(natural, free - g - Math.max(aboutH, Math.round(free * 0.34))) : free;
    }
    let y = area.y;
    const next = (h) => { const box = { x: area.x, y, w: area.w, h }; y += h + g; return box; };
    top(next(head));
    const left = area.y + area.h - y - (factsH ? factsH + g : 0); // what the middle tiles share
    if (beside) {
      const row = next(left), half = Math.round((row.w - g) * 0.55);
      yours({ ...row, w: half });
      picture({ ...row, x: row.x + half + g, w: row.w - half - g });
    } else {
      if (aboutH) yours(next(drawing ? aboutH : left));
      if (drawing) picture(next(area.y + area.h - y - (factsH ? factsH + g : 0)));
    }
    vcUmFacts(ctx, facts, { x: area.x, y: area.y + area.h - factsH, w: area.w, h: factsH }, look, s);
  }
  ctx.restore();
}

// ---------- Cursor: the card is one open code file ----------

const VC_CU_MONO = vcSayer("'TJ JetBrains Mono', 'TJ Geist Mono', ui-monospace, monospace");
const VC_CU_VIET = vcSayer("'TJ Geist Mono', ui-monospace, monospace"); // JetBrains Mono as bundled has no ă, đ, ơ or ư
const VC_CU_FIGURE = vcSayer("'TJ Onest', 'TJ Inter', system-ui, sans-serif");
/** The mono a word is written in: a Vietnamese card, and a Vietnamese word of your own, in the face that has its letters. */
const vcCuFace = (text) => (LANG === 'vi' || /[ĂăĐđƠơƯư\u1EA0-\u1EF9]/.test(String(text)) ? VC_CU_VIET : VC_CU_MONO);

/** Sizes by shape, in px of a card 1080 wide (the wide one: 675 high). bar, foot: the tab bar and the status bar; code:
 *  where a line starts, its number ending `numGap` before it; indent: a name under the comment; column: the least room
 *  from a name to its value; pitch: from line to line; top, end: the air over the first line and under the last; air:
 *  between the lines and the drawing; line, bars, curve: the least height of each drawing under the lines. */
const VC_CU = {
  tall: { bar: 92, foot: 78, tab: 30, mark: 34, edge: 50, code: 116, numGap: 40, indent: 40, column: 230, num: 29, comment: 33, hero: 172, row: 34, pitch: 64, top: 44, end: 34, air: 56, line: 320, bars: 240, curve: 140 },
  square: { bar: 84, foot: 72, tab: 30, mark: 32, edge: 50, code: 116, numGap: 40, indent: 40, column: 220, num: 29, comment: 32, hero: 154, row: 32, pitch: 56, top: 30, end: 28, air: 44, line: 240, bars: 200, curve: 110 },
  wide: { bar: 70, foot: 60, tab: 31, mark: 33, edge: 38, code: 96, numGap: 30, indent: 32, column: 190, num: 31, comment: 31, hero: 118, row: 31, pitch: 46, top: 20, end: 20, air: 48, line: 0, bars: 0, curve: 0 },
};

/** A card's name as a file's: lower case, accents kept, everything else a hyphen; a long symbol or name gives way first,
 *  so the date stays whole. */
function vcCuFile(ctx, parts, size, width) {
  const slug = (text) => String(text).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}@.]+/gu, '-').replace(/^-+|-+$/g, '');
  const [first = 'vision', ...rest] = (parts || []).filter(Boolean).map(slug).filter(Boolean);
  const tail = `${rest.map((p) => `-${p}`).join('')}.md`, face = vcCuFace(first + tail);
  const head = [...first];
  let name = `${first}${tail}`;
  while (head.length > 3 && face.width(ctx, name, size) > width) { head.pop(); name = `${head.join('')}…${tail}`; }
  face.width(ctx, name, size);
  return vcClip(ctx, name, width);
}

/** `text` in the canvas's font on at most `most` lines, the first `first` wide and the rest `rest` wide; the last ends
 *  with an ellipsis. Lines of one width are evened out, so no word is left over on its own. */
function vcCuFlow(ctx, text, first, rest, most) {
  const flow = (a, b) => {
    const lines = [];
    let line = '';
    for (const word of String(text).trim().split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > (lines.length ? b : a)) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };
  let lines = flow(first, rest);
  if (first === rest && lines.length > 1 && lines.length <= most) {
    for (let w = rest * 0.97; w > rest * 0.5; w *= 0.97) {
      const even = flow(w, w);
      if (even.length !== lines.length) break;
      lines = even;
    }
  }
  if (lines.length > most) lines = [...lines.slice(0, most - 1), lines.slice(most - 1).join(' ')];
  return lines.map((line, i) => vcClip(ctx, line, i ? rest : first));
}

/** A fact's name as a key in a file: lower case, R and P&L as they are written. */
const vcCuKey = (label) => String(label).toLowerCase().replace(/(^|\s)r($|\s)/g, '$1R$2').replace('p&l', 'P&L');

/** Cursor's card: a tab bar with the file's name and the mark, numbered lines (a comment, the figure, then the facts as
 *  `name value` lines, a trade's entry and exit as a removed and an added line), the drawing under them (beside them on
 *  the wide card) and a status bar that says the result. Over your own picture, see-through or frosted, the file is a
 *  translucent window. */
function vcCursorCard(canvas, o, c) {
  const W = o.w, H = o.h, ctx = canvas.getContext('2d'), pal = c.pal, day = o.skin === 'light';
  const shape = W / H > 1.4 ? 'wide' : H > W * 1.1 ? 'tall' : 'square';
  const wide = shape === 'wide', k = wide ? H / 675 : W / 1080, short = Math.min(W, H);
  const s = {};
  for (const [key, v] of Object.entries(VC_CU[shape])) s[key] = Math.round(v * k);
  const through = o.picture === SEE_THROUGH;
  const pictured = through || !!(o.picture && (o.picture.videoWidth || o.picture.width));
  const framed = pictured || !!o.glass; // a window over the picture, standing where the frosted pane stands
  // the window's inset takes room from the wide card, which has none to spare: its margins give it back
  if (framed && wide) for (const [key, v] of [['bar', 64], ['foot', 54], ['edge', 28], ['code', 82], ['indent', 28], ['top', 14], ['end', 14]]) s[key] = Math.round(v * k);
  const m = framed ? Math.round(short * 0.035) : 0;
  const R = !framed ? 0 : o.glass ? (shapeNow().out * short) / 1050
    : (shapeOf({ theme: 'liquidCursor', radiusCustom: o.settings && o.settings.radiusCustom }).out * short) / 900;
  const F = { x: m, y: m, w: W - m * 2, h: H - m * 2 };

  const ink = pal.ink, pane = pal.pane;
  const muted = pictured ? (day ? '#45443d' : '#d0cec6') : mixHex(pane, ink, day ? 0.72 : 0.66);
  const faint = pictured ? muted : mixHex(pane, ink, day ? 0.54 : 0.42); // line numbers: at least 3:1
  const cover = pictured ? vcUmCover([muted, pal.up, pal.down, pal.even, pal.code], day, o.dim, !!o.glass, day ? 247 : 36) : 1;
  const solid = (hex) => (pictured ? vcAlpha(hex, cover) : hex);
  const outcome = c.outcome || 'even', lost = outcome === 'loss';
  const tone = c.tone || ink;

  ctx.save();
  if (pictured) vcFrame(ctx, W, H, pal, o.skin, { picture: o.picture, dim: o.dim, crop: o.crop, groundOnly: true });
  else { ctx.fillStyle = pane; ctx.fillRect(0, 0, W, H); }
  if (o.glass) vcGlass(ctx, W, H, day, through || !pictured);
  ctx.vcFloor = vcFloor(W);
  const floor = ctx.vcFloor;
  if (framed) { vcRound(ctx, F.x, F.y, F.w, F.h, R); ctx.clip(); }

  // the three bands of the window, each painted once, so a picture shows evenly through them
  const trade = c.titleTag !== undefined, profile = !!c.avatar, cal = c.calendar || null;
  const counted = c.hero === '—' ? '' : c.hero, dates = String(c.right || '').split(' · ');
  // what the status bar says: the result at the left; R or the trades and the date at the right. A profile's word is its
  // period, so its bar says how it went and the period stands at the right. With nothing to say there is no bar
  const result = c.quote !== undefined || !counted ? '' : profile ? tx(VC_WORD[outcome]) : c.word;
  const ends = c.quote !== undefined ? [c.right] : profile ? [counted ? String(c.word).toLowerCase() : '']
    : [trade ? c.wordNote : c.more, cal ? dates[dates.length - 1] : c.right];
  const footH = result || ends.some(Boolean) ? s.foot : 0;
  const bodyTop = F.y + s.bar, footTop = F.y + F.h - footH, right = F.x + F.w - s.edge;
  const band = (x, y, w, h, colour) => { ctx.fillStyle = colour; ctx.fillRect(x, y, w, h); };
  const tabSize = Math.max(floor, s.tab), markW = drawBrand(ctx, 0, 0, s.mark, ink, { theme: 'liquidCursor', measure: true });
  const name = vcCuFile(ctx, c.quote !== undefined ? ['note', c.right] : c.file, tabSize, F.w - markW - s.edge * 4);
  const tabW = Math.round(vcCuFace(name).width(ctx, name, tabSize) + s.edge * 2), rule = Math.max(1, Math.round(2 * k));
  if (framed) band(F.x, bodyTop, F.w, footTop - bodyTop, solid(pane));
  band(F.x, F.y, tabW, s.bar, solid(pane));
  band(F.x + tabW, F.y, F.w - tabW, s.bar, solid(pal.bar));
  band(F.x + tabW, bodyTop - rule, F.w - tabW, rule, pal.line);
  band(F.x, F.y, tabW, Math.round(4 * k), pal.code);
  const barY = F.y + s.bar / 2 + tabSize * 0.36;
  vcCuFace(name).say(ctx, name, F.x + s.edge, barY, tabSize, ink);
  drawBrand(ctx, right, barY, s.mark, ink, { theme: 'liquidCursor', align: 'right' });

  if (footH) {
    const size = Math.max(floor, Math.round(31 * k)), y = footTop + footH / 2 + size * 0.36, gap = '   ';
    const lostBar = mixHex(pal.bar, pal.down, day ? 0.14 : 0.22);
    band(F.x, footTop, F.w, footH, solid(lost ? lostBar : pal.bar));
    let used = 0;
    if (result) {
      const text = `${outcome === 'win' ? '✓' : lost ? '×' : '–'} ${String(result).toLowerCase()}`;
      const colour = lost ? readableTone(pal.down, lostBar, ink, 4.6) : outcome === 'win' ? pal.up : pal.even;
      used = vcCuFace(text).say(ctx, text, F.x + s.edge, y, size, colour, { width: F.w / 2 }) + s.edge;
    }
    const space = right - F.x - s.edge - used;
    let kept = ends.filter(Boolean);
    while (kept.length > 1 && vcCuFace(kept.join(gap)).width(ctx, kept.join(gap), size) > space) kept = kept.slice(0, -1);
    const text = kept.join(gap);
    if (text) vcCuFace(text).say(ctx, text, right, y, size, ink, { align: 'right', width: space });
  }

  // ---- the lines of the file ----
  const X = F.x + s.code, numX = X - s.numGap, numSize = Math.max(floor, s.num);
  let count = 0;
  const number = (y) => { count += 1; VC_CU_MONO.say(ctx, String(count), numX, y, numSize, faint, { align: 'right' }); };
  const room = { top: bodyTop + s.top, bottom: footTop - s.end };
  const rowSize = Math.max(floor, s.row), commentSize = Math.max(floor, s.comment);

  if (c.quote !== undefined) {
    // the words as a string over numbered lines, the source a comment under them; the opening mark hangs left of the
    // words, clear of the line numbers
    const by = c.by ? `// ${c.by}` : '', left = X + Math.round(34 * k), inner = right - left - Math.round(30 * k), byH = by ? s.pitch * 1.5 : 0;
    const font = (p) => `600 ${p}px ${VC_CU_FIGURE.face}`, most = room.bottom - room.top - byH;
    let size = Math.round((wide ? 66 : 88) * k), lines;
    const fits = () => { ctx.font = font(size); lines = quoteCardLines(ctx, c.quote, inner); return lines.length * size * 1.36 <= most; };
    while (!fits() && size > floor) size -= 1;
    ctx.font = font(size);
    const step = size * 1.36;
    lines = vcCuFlow(ctx, c.quote, inner, inner, Math.max(1, Math.floor(most / step)));
    const y = (room.top + room.bottom - lines.length * step - byH) / 2;
    lines.forEach((text, i) => {
      const at = Math.round(y + step * i + size * 1.02);
      number(at);
      if (!i) VC_CU_FIGURE.say(ctx, '“', left - Math.round(3 * k), at, size, pal.code, { align: 'right', weight: 600 });
      const w = VC_CU_FIGURE.say(ctx, text, left, at, size, ink, { weight: 600 });
      if (i === lines.length - 1) VC_CU_FIGURE.say(ctx, '”', left + w + Math.round(3 * k), at, size, pal.code, { weight: 600 });
    });
    if (by) {
      const at = Math.round(y + lines.length * step + s.pitch * 1.1);
      number(at);
      vcCuFace(by).say(ctx, by, left, at, commentSize, pal.code, { width: right - left });
    }
    ctx.restore();
    return;
  }

  const points = c.line ? vcLinePoints(c.line) : null;
  let drawing = cal ? 'calendar' : points ? 'line' : c.bars && c.bars.values.length ? 'bars' : c.curve && c.curve.values.length > 1 ? 'curve' : '';
  const beside = wide && !!drawing;
  const split = beside ? F.x + Math.round(F.w * (cal ? (framed ? 0.455 : 0.45) : 0.53)) : right;

  // what each line says
  const figure = counted || c.word || '';
  const about = c.about || null;
  const limit = cal ? 2 : Math.min(wide && profile ? 2 : 5, c.limit === undefined ? 5 : c.limit);
  let facts = (c.facts || []).filter(([, v]) => v !== c.wordNote && v !== c.hero);
  const scope = cal && dates.length > 1 ? dates.slice(0, -1).join(' · ') : '';
  // the first line: what the file is about. A trade's setup joins it while the line holds it, else it stays a fact
  let first = trade ? [c.eyebrow, c.tag].filter(Boolean).join(' · ').toLowerCase() : profile ? String(c.eyebrow) : String(c.eyebrow || '').toLowerCase();
  const holds = (text) => vcCuFace(text).width(ctx, `// ${text}`, commentSize) <= split - X;
  const setup = trade ? facts.find(([key]) => key === 'Setup') : null;
  if (setup && holds(`${first} · ${String(setup[1]).toLowerCase()}`)) {
    first = `${first} · ${String(setup[1]).toLowerCase()}`;
    facts = facts.filter((f) => f !== setup);
  }
  if (scope && holds(`${first} · ${scope}`)) first = `${first} · ${scope}`;
  // a long symbol keeps its whole line and the side goes under it; then, each on its own line: an account that did not
  // fit, your name, and what the figure counts
  const heads = trade && c.tag && !holds(first) ? [String(c.eyebrow || '').toLowerCase(), String(c.tag).toLowerCase()] : [first];
  const comments = [...heads, scope && !first.endsWith(scope) ? scope : '', o.holder, trade ? '' : c.wordNote].filter(Boolean);
  const named = (list) => ['Entry', 'Exit'].every((key) => list.some(([label]) => label === key));

  // the lines, as { h, base, draw(baseline) }, with what is `keep`t of each part
  const build = (keep, grow) => {
    const out = [], pitch = Math.round(s.pitch * grow * keep.tight);
    const add = (h, base, draw) => out.push({ h, base, draw });
    const row = (draw, h = pitch) => add(h, h / 2 + rowSize * 0.36, draw);
    const comment = (text, colour, size) => row((y) => vcCuFace(text).say(ctx, `// ${text}`, X, y, size, colour, { width: split - X }));
    const av = profile ? Math.round(commentSize * 1.9) : 0;
    comments.forEach((text, i) => {
      if (i || !av) { comment(text, pal.code, commentSize); return; }
      row((y) => {
        const gap = Math.round(16 * k);
        const at = X + VC_CU_MONO.say(ctx, '//', X, y, commentSize, pal.code) + gap;
        vcThemeAvatar(ctx, c.avatar, at, y - commentSize * 0.36, av, ink, VC_CU_FIGURE);
        vcCuFace(text).say(ctx, text, at + av + gap, y, commentSize, pal.code, { width: split - at - av - gap });
      }, Math.max(pitch, av + Math.round(14 * k)));
    });
    if (about && about.tag && keep.tag) comment(about.tag, muted, rowSize);
    if (figure) {
      const font = (p) => `600 ${p}px ${VC_CU_FIGURE.face}`, fit = counted ? c.heroFit || counted : figure;
      const max = Math.round(s.hero * (counted ? 1 : 0.62) * Math.min(1.12, grow) * keep.figure);
      const z = vcFit(ctx, fit, font, max, split - X - (beside && cal ? Math.round(16 * k) : 0));
      add(z * 1.2, z * 0.92, (y) => VC_CU_FIGURE.say(ctx, figure, X - (counted ? z * 0.035 : 0), y, z, ink, { weight: 600, width: counted ? 0 : split - X }));
    }
    // names in one column, values in the next
    const shown = facts.slice(0, keep.facts);
    const socials = about ? about.socials.slice(0, keep.socials).map(([label, v]) => [label, socialText(v)]) : [];
    const note = c.note && keep.note ? vcCuKey(tx('Note')) : '';
    const keys = [...shown.map(([label]) => vcCuKey(tx(label))), ...socials.map(([label]) => vcCuKey(label)), ...(note ? [note] : [])];
    const labelX = X + s.indent, gap = Math.round(30 * k);
    const widest = Math.max(0, ...keys.map((key) => vcCuFace(key).width(ctx, key, rowSize)));
    // the values' column moves left, down to one letter from the longest name, before a short value would have to wrap
    const short = Math.max(0, ...shown.map(([, v]) => String(v)).filter((v) => v.length <= 12).map((v) => vcCuFace(v).width(ctx, v, rowSize, 500)));
    const nearest = widest + Math.round(rowSize * 0.6);
    const valueX = labelX + Math.min(Math.max(nearest, Math.min(Math.max(s.column, widest + gap), split - labelX - short)), Math.round((split - labelX) * 0.68));
    // a long value takes a shade less room on its line, or runs on to the next; where the column is narrow it stands
    // under its name instead
    const first = split - valueX, narrow = first < rowSize * 0.6 * 18, hang = labelX + s.indent;
    const pair = (label, value, colour, sign, most) => {
      const face = vcCuFace(value), font = (p) => `500 ${p}px ${face.face}`;
      ctx.font = font(rowSize);
      const whole = ctx.measureText(value).width, small = Math.max(floor, Math.round(rowSize * 0.86));
      const one = whole * (small / rowSize) <= first;
      const size = one ? vcFit(ctx, value, font, rowSize, first) : rowSize;
      ctx.font = font(size);
      const under = !one && narrow && most > 1;
      const parts = one ? [value] : under ? ['', ...vcCuFlow(ctx, value, split - hang, split - hang, most)] : vcCuFlow(ctx, value, first, first, most);
      parts.forEach((text, i) => row((y) => {
        if (sign) {
          const x = X - Math.round(20 * k), end = beside ? split + Math.round(16 * k) : F.x + F.w;
          band(x, y - rowSize * 0.36 - pitch / 2, end - x, pitch, vcAlpha(colour, day ? 0.09 : 0.13));
          VC_CU_MONO.say(ctx, sign, X, y, rowSize, colour, { weight: 500 });
        }
        if (label && !i) vcCuFace(label).say(ctx, label, labelX, y, rowSize, muted, { width: valueX - labelX - gap / 2 });
        const at = under ? hang : valueX;
        if (text) face.say(ctx, text, at, y, size, colour, { width: split - at, weight: 500 });
      }));
    };
    if (note) pair(note, String(c.note), ink, '', keep.note);
    // a trade with both prices: the entry reads as the removed line, the exit as the added one
    const change = named(shown);
    for (const [label, value] of shown) {
      const sign = !change ? '' : label === 'Entry' ? '-' : label === 'Exit' ? '+' : '';
      pair(vcCuKey(tx(label)), String(value), sign === '-' ? pal.down : sign === '+' ? pal.up : ink, sign, keep.wrap);
    }
    if (about && about.bio && keep.bio) {
      ctx.font = `400 ${rowSize}px ${vcCuFace(about.bio).face}`;
      for (const text of vcCuFlow(ctx, about.bio, split - labelX, split - labelX, keep.bio)) row((y) => vcCuFace(text).say(ctx, text, labelX, y, rowSize, ink, { width: split - labelX }));
    }
    for (const [label, value] of socials) pair(vcCuKey(label), value, ink, '', 1);
    return { lines: out, height: out.reduce((a, l) => a + l.h, 0), named: change };
  };

  // the drawing keeps a least height under the lines: lines give way until it has it
  const weeks = cal ? vcMonthCells(cal.data).rows : 0;
  const least = () => (beside || !drawing ? 0 : s.air + (cal ? Math.round(numSize * (1.7 + weeks * 2.45)) : s[drawing]));
  const keep = { facts: limit, wrap: 2, note: 3, bio: 3, socials: 3, tag: true, tight: 1, figure: 1 };
  // given up in this order: a little air and size, the last facts and socials, then the lines of your own words
  const steps = [{ socials: 2 }, { tight: 0.9 }, { facts: 4 }, { socials: 1 }, { bio: 2 }, { figure: 0.86 }, { wrap: 1 }, { tight: 0.84 },
    { facts: 3 }, { note: 2 }, { facts: 2 }, { bio: 1 }, { note: 1 }, { socials: 0 }, { bio: 0 }, { tag: false }, { figure: 0.72 }, { facts: 0 }];
  const most = () => room.bottom - room.top - least();
  let file = build(keep, 1);
  for (const step of steps) {
    if (file.height <= most()) break;
    for (const [key, v] of Object.entries(step)) keep[key] = typeof v === 'boolean' ? v : Math.min(keep[key], v);
    file = build(keep, 1);
  }
  if (drawing === 'curve' && !beside && file.height > most()) drawing = ''; // no room left for the line: the words have the file
  let y = room.top;
  if (!drawing) {
    // nothing to draw: the lines open up and stand in the middle of the file
    const free = room.bottom - room.top;
    file = build(keep, Math.max(1, Math.min(1.22, free / Math.max(1, file.height))));
    y = room.top + Math.max(0, (free - file.height) / 2);
  }
  for (const line of file.lines) {
    const at = Math.round(y + line.base);
    number(at);
    line.draw(at);
    y += line.h;
  }

  const look = { k, pal: { ...pal, muted }, day, ink, muted, solid: pane, face: vcCuFace(''), tone, named: file.named, tight: framed && wide };
  const across = Math.round((cal ? (framed ? 24 : 32) : 48) * k); // on the wide card, from the lines to the drawing
  const area = beside ? { x: split + across, y: bodyTop + s.air, w: right - split - across, h: footTop - bodyTop - s.air * 2 }
    : { x: X, y: y + s.air, w: right - X, h: footTop - y - s.air - s.end };
  if (drawing === 'calendar') {
    // under the lines the weeks are lines of the file too, each with its number
    const top = beside ? bodyTop + s.top : y + Math.round(s.air * 0.6), tall = footTop - s.end - top;
    const h = Math.min(tall, Math.round(numSize * (1.6 + weeks * 4.4)));
    const box = beside ? { x: area.x, y: top + (tall - h) / 2, w: area.w, h } : { x: X, y: top, w: right - X, h };
    const at = vcUmCalendar(ctx, box, cal, look, Math.round(6 * k));
    if (!beside) at.forEach((line) => number(Math.round(line)));
  } else if (drawing === 'line') {
    vcBoxLine(ctx, area, c.line, points, look);
  } else if (drawing === 'bars') {
    const h = Math.min(area.h, Math.round(420 * k));
    vcBars(ctx, { x: area.x, y: area.y + (area.h - h) / 2, w: area.w, h }, c.bars.values, look.pal, c.bars.progress, numSize, c.bars.labels, c.bars.useR, vcCuFace('').face);
  } else if (drawing === 'curve') {
    const h = Math.min(area.h, Math.round(440 * k));
    vcThemeCurve(ctx, area.x, area.w, { y: area.y + (area.h - h) / 2, h }, c.curve, { tone, zero: pal.line, k: Math.max(1, Math.round(k)), thick: 5 * k, edge: 6 * k });
  }

  ctx.restore();
}

// ---------- trueLAB: a lab plate. One face, everything starting on one left edge, and everything drawn is made of dots ----------

const VC_LAB = vcSayer(VC_SANS);
/** How many coin-flip walks stand behind a line: what its one sentence says, and what is simulated. */
const VC_LAB_RUNS = 700;
/** Sizes by shape, in px of a card 1080 wide (the wide one: 675 high). m: the margin; head: the mark's baseline; title,
 *  base (the figure) and line (the result word): baselines; label and value: the facts' baselines, from the foot. */
const VC_LAB_PLATE = {
  tall: { m: 72, head: 116, mark: 46, meta: 31, title: 250, name: 50, hero: 200, base: 446, line: 530, word: 50, more: 36, note: 32, label: 138, value: 86 },
  square: { m: 72, head: 104, mark: 44, meta: 30, title: 204, name: 46, hero: 170, base: 372, line: 448, word: 46, more: 34, note: 31, label: 112, value: 60 },
  wide: { m: 56, head: 76, mark: 40, meta: 31, title: 160, name: 40, hero: 124, base: 284, line: 350, word: 40, more: 32, note: 31, label: 90, value: 44 },
};

/** Dots [x, y] of one size and colour, filled as one path. */
function vcLabDots(ctx, dots, r, colour) {
  if (!dots.length) return;
  ctx.beginPath();
  for (const [x, y] of dots) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
  ctx.fillStyle = colour;
  ctx.fill();
}

/** Places `gap` apart along the path through `pts`, as [x, y]. */
function vcLabAlong(pts, gap) {
  const out = [];
  let next = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (!(len > 0)) continue;
    for (; next <= len; next += gap) out.push([a.x + ((b.x - a.x) * next) / len, a.y + ((b.y - a.y) * next) / len]);
    next -= len;
  }
  return out;
}

/** Whether (x, y) is within `d` of the path through `pts`. */
function vcLabNear(pts, x, y, d) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (x < Math.min(a.x, b.x) - d || x > Math.max(a.x, b.x) + d) continue;
    const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len)) : 0;
    if (Math.hypot(x - a.x - dx * t, y - a.y - dy * t) < d) return true;
  }
  return false;
}

/** `runs` walks of `steps` coin flips each, one step up or down a flip, from nought: the same seed, the same walks. */
function vcLabRuns(seed, steps, runs = VC_LAB_RUNS) {
  const next = tlRandom(seed);
  return Array.from({ length: runs }, () => {
    const run = new Int32Array(steps + 1);
    for (let i = 1; i <= steps; i++) run[i] = run[i - 1] + (next() < 0.5 ? -1 : 1);
    return run;
  });
}

/** A trade's own number, the seed of its coin flips. */
function vcLabSeed(t) {
  let h = 2166136261;
  for (const ch of [t.symbol, t.date, t.time, t.direction, t.entry, t.exit].join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** The typical move of a price line: the middle one of its changes from a point to the next, the flat ones aside. */
function vcLabStep(pts) {
  const moves = pts.slice(1).map((p, i) => Math.abs(p.price - pts[i].price)).filter((v) => v > 1e-9).sort((a, b) => a - b);
  return moves.length ? moves[Math.floor(moves.length / 2)] : 0;
}

/** Where the walks go, as dots on a grid: the more of them pass through a cell, the larger and clearer its dot, so the
 *  cloud is thick at the entry and thins out as the walks spread. `walks` hold a value at each of the places `xs`, `Y`
 *  sets a value on the card, `step` is a flip's height on it (walks stand whole steps apart, so a cell is averaged over
 *  that span, or the cloud would come out striped), and `clear(x, y, r)` keeps a dot off the line and the words. */
function vcLabCloud(walks, xs, Y, area, k, step, clear) {
  const G = 13 * k, rows = Math.floor(area.h / G), out = [], last = xs.length - 1;
  const span = Math.max(1, Math.min(8, Math.round((2 * step) / G)));
  // a cell that a twelfth of the walks pass through is as full as a cell gets
  const full = (walks.length / 12) * (span + 1) ** 2, edge = Math.max(G * 4, area.h * 0.16);
  for (let x = xs[0], j = 0; x <= xs[last] && rows > 0; x += G) {
    while (j < last - 1 && xs[j + 1] < x) j++;
    const f = Math.max(0, Math.min(1, (x - xs[j]) / Math.max(1e-6, xs[j + 1] - xs[j])));
    const here = new Uint16Array(rows), col = new Float32Array(rows);
    for (const w of walks) {
      const row = Math.floor((Y(w[j] + (w[j + 1] - w[j]) * f) - area.y) / G);
      if (row >= 0 && row < rows) here[row]++;
    }
    for (let row = 0; row < rows; row++) {
      for (let d = -span; here[row] && d <= span; d++) if (row + d >= 0 && row + d < rows) col[row + d] += here[row] * (span + 1 - Math.abs(d));
    }
    for (let row = 0; row < rows; row++) {
      const y = area.y + (row + 0.5) * G, much = Math.min(1, col[row] / full) ** 0.8;
      const fade = Math.max(0, Math.min(1, Math.min(y - area.y, area.y + area.h - y) / edge));
      const r = 0.6 * k + 3.6 * k * much, a = (0.06 + 0.28 * much) * fade;
      if (much >= 0.07 && a >= 0.04 && !clear(x, y, r)) out.push([x, y, r, a]);
    }
  }
  return out;
}

/** A cloud is worked out once and kept, so a Replay frame only draws it. */
const VC_LAB_KEPT = new Map();
function vcLabKept(key, make) {
  let dots = VC_LAB_KEPT.get(key);
  if (!dots) {
    dots = make();
    VC_LAB_KEPT.set(key, dots);
    if (VC_LAB_KEPT.size > 8) VC_LAB_KEPT.delete(VC_LAB_KEPT.keys().next().value);
  }
  return dots;
}

/** The first of these sentences that stands on one line, or else the last. */
function vcLabFits(ctx, ways, n, width, size) {
  const said = ways.map((text) => tx(text).replace('{n}', String(n)));
  return said.find((text) => VC_LAB.width(ctx, text, size) <= width) || said[said.length - 1];
}

/** The one line that says what a drawing's dots are, on as many lines as its width needs. */
function vcLabCaption(ctx, text, width, size) {
  if (!text) return [];
  ctx.font = `400 ${size}px ${VC_SANS}`;
  return vcWrap(ctx, text, width, 3);
}

/** How far a dotted drawing has got on Replay, 0 to 1. */
const vcLabDrawn = (progress) => easeInOut(Math.max(0, Math.min(1, progress / 0.75)));

/** A trade: the price as a dotted path, the trade itself in larger dots of the result's colour, an open ring at the entry
 *  and a filled one at the exit; behind it, from the entry on, where coin flips from the same entry would have gone. */
function vcLabTrade(ctx, area, L, data, look) {
  const { k, ink, muted, tone, pictured, named } = look;
  const size = Math.max(ctx.vcFloor, Math.round(29 * k));
  if (data.loading) { VC_LAB.say(ctx, tx('Loading price line…'), area.x, area.y + area.h / 2, size, muted, { width: area.w }); return; }
  const { pts, entry, exit } = data;
  // coin flips need a real line to take a step from; over your own picture they are left out
  const step = !pictured && !data.straight && entry >= 0 ? vcLabStep(pts) : 0, steps = pts.length - 1 - entry;
  const flips = step > 0 && steps >= 3;
  const said = vcLabCaption(ctx, flips ? vcLabFits(ctx, ['Behind it: {n} coin-flip runs from the same entry', '{n} coin-flip runs from the same entry'], VC_LAB_RUNS, area.w, size) : '', area.w, size);
  said.forEach((text, i) => VC_LAB.say(ctx, text, area.x, area.y + area.h - (said.length - 1 - i) * size * 1.3, size, muted));
  const high = area.h - (said.length ? said.length * size * 1.3 + 8 * k : 0);
  const cloud = { x: area.x, y: area.y, w: area.w, h: high };
  const air = Math.max(28 * k, high * 0.08);
  const box = { x: area.x, y: area.y + air, w: area.w, h: high - air * 1.8 };
  const levels = L.levels || [];
  const { lo, hi } = vcPriceSpan(pts.map((p) => p.price), levels);
  const Y = (v) => box.y + box.h - ((v - lo) / (hi - lo)) * box.h;
  const xy = pts.map((p) => ({ x: box.x + p.f * box.w, y: Y(p.price) }));
  const r = 15 * k, mark = vcLineDots(xy, entry, exit, r), dots = L.marks ? mark.dots : [];
  const gap = { x: NaN, y: NaN };
  const path = [...xy, ...levels.flatMap((l) => [gap, { x: box.x, y: Y(l.price) }, { x: box.x + box.w, y: Y(l.price) }])];
  const words = (face) => vcLineWords(ctx, { box, path, levels, Y, dots, tags: true, spare: named, r, k, ls: size, colour: muted, face });
  const drawn = vcLabDrawn(L.progress), front = drawn >= 1 ? Infinity : box.x + box.w * drawn;

  if (flips) {
    // where the words will stand, so that no dot is put under one
    const taken = [];
    words({ width: VC_LAB.width, say: (g, text, x, y, s) => taken.push({ x0: x - 8 * k, x1: x + VC_LAB.width(g, text, s) + 8 * k, y0: y - s, y1: y + s * 0.4 }) });
    const xs = xy.slice(entry).map((p) => p.x), from = xy[entry].y, rise = from - Y(pts[entry].price + step), seed = vcLabSeed(L.trade);
    const key = JSON.stringify([seed, xy.map((p) => [Math.round(p.x), Math.round(p.y)]), entry, rise, cloud, taken, levels.map((l) => Y(l.price)), dots]);
    const all = vcLabKept(key, () => vcLabCloud(vcLabRuns(seed, steps), xs, (v) => from - v * rise, cloud, k, rise, (x, y, d) =>
      taken.some((q) => x + d > q.x0 && x - d < q.x1 && y + d > q.y0 && y - d < q.y1)
      || levels.some((l) => Math.abs(y - Y(l.price)) < d + 9 * k)
      || dots.some((m) => Math.hypot(x - m.x, y - m.y) < d + r + 10 * k)
      || vcLabNear(xy, x, y, d + 14 * k)));
    tlDrawDots(ctx, drawn >= 1 ? all : all.filter((d) => d[0] <= front), ink);
  }

  const shown = (list) => (drawn >= 1 ? list : list.filter(([x]) => x <= front));
  // a ring stands on its own: the line's dots stop short of it
  const off = (list, d) => list.filter(([x, y]) => !dots.some((m) => Math.hypot(x - m.x, y - m.y) < r + d + 3 * k));
  for (const l of levels) vcLabDots(ctx, shown(vcLabAlong([{ x: box.x, y: Y(l.price) }, { x: box.x + box.w, y: Y(l.price) }], 14 * k)), 2.2 * k, muted);
  const whole = mark.both ? [xy.slice(0, entry + 1), xy.slice(exit)] : [xy];
  for (const part of whole) vcLabDots(ctx, shown(off(vcLabAlong(part, 12 * k), 3.2 * k)), 3.2 * k, muted);
  if (mark.both) vcLabDots(ctx, shown(off(vcLabAlong(xy.slice(entry, exit + 1), 14 * k), 6 * k)), 6 * k, tone);
  // on Replay a word comes once the line has passed it, whole: never half a word
  words({ width: VC_LAB.width, say: (g, text, x, ...rest) => { if (x + VC_LAB.width(g, text, size) <= front + r) VC_LAB.say(g, text, x, ...rest); } });
  for (const d of dots) {
    if (d.x > front + r) continue;
    ctx.beginPath(); ctx.arc(d.x, d.y, d.filled ? r + 2 * k : r - k, 0, Math.PI * 2);
    if (d.filled) { ctx.fillStyle = tone; ctx.fill(); } else { ctx.lineWidth = 5 * k; ctx.strokeStyle = tone; ctx.stroke(); }
  }
}

/** A running result as a dotted path in the result's colour over a fine dotted line at nought; with `flips`, behind it,
 *  the same steps with a coin flipped for the sign of each. */
function vcLabCurve(ctx, area, C, look, { flips = false } = {}) {
  const { k, ink, muted, tone, pictured } = look;
  const values = C.values, n = values.length - 1;
  const size = Math.max(ctx.vcFloor, Math.round(29 * k));
  const steps = values.slice(1).map((v, i) => v - values[i]);
  const runs = flips && !pictured && n >= 2 && steps.some((v) => v) ? tlFlips(steps, VC_LAB_RUNS) : null;
  const said = vcLabCaption(ctx, runs ? vcLabFits(ctx, ['Behind it: {n} coin-flip runs, same size wins and losses', '{n} coin-flip runs, your trade sizes'], runs.all.length, area.w, size) : '', area.w, size);
  said.forEach((text, i) => VC_LAB.say(ctx, text, area.x, area.y + area.h - (said.length - 1 - i) * size * 1.3, size, muted));
  const high = area.h - (said.length ? said.length * size * 1.3 + 16 * k : 0);
  let lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  if (runs) { // room for most of where chance went, as the Dashboard's cloud has
    const ends = runs.all.map((w) => values[0] + w[w.length - 1]).sort((a, b) => a - b);
    lo = Math.min(lo, ends[Math.floor(ends.length * 0.05)]); hi = Math.max(hi, ends[Math.floor(ends.length * 0.95)]);
  }
  if (!(hi > lo)) hi = lo + 1;
  const r = 13 * k, box = { x: area.x, y: area.y + r, w: area.w - r, h: high - r * 2 };
  const Y = (v) => box.y + box.h - ((v - lo) / (hi - lo)) * box.h;
  const xy = values.map((v, i) => ({ x: box.x + (i / n) * box.w, y: Y(v) })), end = xy[n];
  const drawn = vcLabDrawn(C.progress), front = drawn >= 1 ? Infinity : box.x + box.w * drawn;
  const shown = (list) => (drawn >= 1 ? list : list.filter(([x]) => x <= front));
  if (runs) {
    const xs = runs.at.map((i) => xy[i].x), cloud = { x: area.x, y: area.y, w: area.w, h: high };
    const key = JSON.stringify([steps, values[0], lo, hi, cloud, k]);
    const sizes = steps.map(Math.abs).filter(Boolean).sort((a, b) => a - b);
    const all = vcLabKept(key, () => vcLabCloud(runs.all, xs, (v) => Y(values[0] + v), cloud, k, Y(0) - Y(sizes[Math.floor(sizes.length / 2)]), (x, y, d) => Math.hypot(x - end.x, y - end.y) < d + r + 10 * k || vcLabNear(xy, x, y, d + 12 * k)));
    tlDrawDots(ctx, drawn >= 1 ? all : all.filter((d) => d[0] <= front), ink);
  }
  vcLabDots(ctx, vcLabAlong([{ x: area.x, y: Y(0) }, { x: area.x + area.w, y: Y(0) }], 12 * k).filter(([x, y]) => !vcLabNear(xy, x, y, 9 * k) && Math.hypot(x - end.x, y - end.y) > r + 4 * k), 1.8 * k, muted);
  vcLabDots(ctx, shown(vcLabAlong(xy, 13 * k).filter(([x, y]) => Math.hypot(x - end.x, y - end.y) > r + 7 * k)), 4.6 * k, tone);
  if (drawn >= 1) vcLabDots(ctx, [[end.x, end.y]], r, tone);
}

/** The value of one dot: the smallest round one (1, 2 or 5 times a power of ten) whose piles `fit`. */
function vcLabUnit(fits) {
  for (let e = -3; e <= 12; e++) for (const n of [1, 2, 5]) { const unit = e < 0 ? n / 10 ** -e : n * 10 ** e; if (fits(unit)) return unit; }
  return 5e12;
}

/** Piles for `values` in a box: how wide each is (`cols` dots, `p` apart), what a dot is worth (`unit`, in the values' own
 *  terms times `rate`) and how many dots each takes. A trade never rounds away to nothing. */
function vcLabPileSizes(values, w, h, k, rate = 1) {
  const n = Math.max(1, values.length), slot = w / n;
  let cols = 1, p = Math.max(3, Math.min(22 * k, slot * 0.7));
  for (let c = 6; c > 1; c--) {
    const fit = Math.min(22 * k, (slot * 0.8) / c);
    if (fit >= 13 * k) { cols = c; p = fit; break; }
  }
  const count = (v, unit) => Math.max(1, Math.round((Math.abs(v) * rate) / unit));
  const rows = (list, unit) => Math.max(0, ...list.map((v) => Math.ceil(count(v, unit) / cols)));
  const ups = values.filter((v) => v >= 0), downs = values.filter((v) => v < 0);
  const unit = vcLabUnit((u) => (rows(ups, u) + rows(downs, u) + 1) * p <= h && rows(values, u) <= 14);
  return { cols, p, unit, counts: values.map((v) => count(v, unit)) };
}

/** A day or a week: each trade (or day) a pile of dots standing on a dotted line, a loss hanging under it, and a line that
 *  says what one dot is worth. */
function vcLabPiles(ctx, area, B, look, hidden) {
  const { k, pal, muted } = look;
  const values = B.values.map((v) => (Number.isFinite(v) ? v : 0));
  const size = Math.max(ctx.vcFloor, Math.round(29 * k)), label = Math.max(ctx.vcFloor, Math.round(30 * k));
  const rate = B.useR ? 1 : MONEY_FX.rate || 1;
  const names = B.labels && B.labels.length === values.length ? B.labels : null;
  const head = size + 30 * k, foot = names ? label + 28 * k : 0;
  const h = area.h - head - foot;
  const { cols, p, unit, counts } = vcLabPileSizes(values, area.w, h, k, rate);
  const n = values.length, pile = cols * p;
  const between = n > 1 ? Math.min(130 * k, (area.w - n * pile) / (n - 1)) : 0;
  const left = (i) => area.x + i * (pile + between);
  const down = Math.max(0, ...counts.map((c, i) => (values[i] < 0 ? Math.ceil(c / cols) : 0)));
  const zero = area.y + area.h - foot - down * p - p * 0.5;
  // a dot's worth, said in the card's own money or in R; with money hidden and figures in money, nothing is said
  if ((B.useR || !hidden) && values.some((v) => v)) {
    const worth = B.useR ? `${Number(unit.toFixed(3))}R` : money(unit / rate);
    VC_LAB.say(ctx, tx('One dot is {v}').replace('{v}', worth), area.x, area.y + size, size, muted, { width: area.w });
  }
  vcLabDots(ctx, vcLabAlong([{ x: area.x, y: zero }, { x: area.x + area.w, y: zero }], 10 * k), 1.6 * k, muted);
  let show = Math.round(vcLabDrawn(B.progress) * counts.reduce((a, c) => a + c, 0));
  const by = { up: [], down: [], even: [] };
  values.forEach((v, i) => {
    const tone = VC_TONE[B.useR ? (v > 0 ? 'win' : v < 0 ? 'loss' : 'even') : vcOutcome(v)];
    for (let d = 0; d < counts[i] && show > 0; d++, show--) {
      const row = Math.floor(d / cols), y = (row + 0.5) * p + p * 0.5;
      by[tone].push([left(i) + ((d % cols) + 0.5) * p, v < 0 ? zero + y : zero - y]);
    }
  });
  for (const [tone, dots] of Object.entries(by)) vcLabDots(ctx, dots, p * 0.38, pal[tone]);
  if (!names) return;
  const widest = Math.max(...names.map((l) => VC_LAB.width(ctx, l, label))) + 10 * k, step = pile + between;
  const every = widest <= step || n === 1 ? 1 : widest <= step * 2 ? 2 : 0;
  if (every) names.forEach((text, i) => { if (i % every === 0) VC_LAB.say(ctx, text, left(i) + pile / 2, area.y + area.h, label, muted, { align: 'center' }); });
}

/** The month: a dot for each traded day, larger for a larger result, with the date beside it and the amount under them.
 *  Where the rows are low (the wide card), the dot stands to the left of both the date and the amount. */
function vcLabCalendar(ctx, box, cal, look) {
  const { k, pal, ink, muted } = look;
  const { data, useR, today } = cal;
  const { cells, cols, rows, days } = vcMonthCells(data);
  const size = Math.max(ctx.vcFloor, Math.round(29 * k));
  const colW = box.w / cols, head = size * 1.9;
  const rowH = Math.min((box.h - head) / rows, size * 4.2);
  const low = rowH < size * 2.8;
  // under the date, an amount stands nearer its own date than the next one
  const R = low ? Math.min(12 * k, rowH / 2 - 8 * k) : Math.max(6 * k, Math.min(17 * k, (rowH - size * 2) / 2));
  const textAt = low ? R * 2 + 7 * k : 0;
  const names = vcWeekNames();
  for (let c = 0; c < cols; c++) VC_LAB.say(ctx, names[c], box.x + colW * c, box.y + size, size, muted);
  const form = vcDayForm(days, useR, (text) => VC_LAB.width(ctx, text, size, 500) <= colW - textAt - 4 * k);
  const value = (day) => Math.abs((useR ? day.r : day.pnl) || 0);
  const most = Math.max(1e-9, ...[...days.values()].map(value));
  for (const cell of cells) {
    const x = box.x + colW * cell.col, y = box.y + head + cell.row * rowH;
    const day = days.get(cell.date);
    const dotY = low ? y + size : y + R;
    if (day) vcLabDots(ctx, [[x + R, dotY]], Math.max(R * 0.3, R * Math.sqrt(value(day) / most)), pal[VC_TONE[vcDayOutcome(day, useR)]]);
    else if (cell.date < today) vcLabDots(ctx, [[x + R, dotY]], 2.5 * k, muted);
    const dateY = low ? y + size * 0.86 : y + R + size * 0.36;
    VC_LAB.say(ctx, String(cell.n), x + (low ? textAt : R * 2 + 10 * k), dateY, size, muted);
    const fig = day && form ? form(day) : '';
    if (fig) VC_LAB.say(ctx, fig, x + textAt, low ? dateY + size : y + R * 2 + size + 5 * k, size, ink, { weight: 500 });
  }
}

/** Over your own picture or a see-through export the words need 4.5:1 whatever is behind them: where the dim you chose
 *  (and the frost) leaves less, a little more of it goes over the whole card. */
function vcLabVeil(ctx, W, H, day, o) {
  const dim = typeof o.dim === 'number' && Number.isFinite(o.dim) ? Math.max(0, Math.min(0.92, o.dim)) : 0.55;
  // the brightest (by day the darkest) grey that can be left under the words, and the one they can stand on
  let back = day ? 247 * dim : 255 * (1 - dim) * 0.92;
  if (o.glass) back += (255 - back) * (day ? 0.4 : 0.08);
  const need = day ? 126 : 107;
  if (day ? back >= need : back <= need) return;
  const a = day ? (need - back) / (255 - back) : 1 - need / back;
  ctx.fillStyle = day ? `rgba(255,255,255,${a.toFixed(3)})` : `rgba(0,0,0,${a.toFixed(3)})`;
  ctx.fillRect(0, 0, W, H);
}

/** trueLAB's card, in the three sizes, Night and Day: the mark, what it is about, the figure and the result, a drawing made
 *  of dots, and up to four facts across the foot. On the wide card the words are on the left and the drawing on the right. */
function vcLabCard(canvas, o, c) {
  const W = o.w, H = o.h, ctx = canvas.getContext('2d'), pal = c.pal, day = o.skin === 'light';
  const shape = W / H > 1.4 ? 'wide' : H > W * 1.1 ? 'tall' : 'square';
  const wide = shape === 'wide', k = wide ? H / 675 : W / 1080;
  const s = {};
  for (const [key, v] of Object.entries(VC_LAB_PLATE[shape])) s[key] = Math.round(v * k);
  const through = o.picture === SEE_THROUGH;
  const pictured = through || !!(o.picture && (o.picture.videoWidth || o.picture.width));
  const ink = pal.ink, muted = pictured ? ink : pal.muted;
  const tone = pictured ? ink : c.tone || ink; // over a picture the word and the sign say how it went

  ctx.save();
  if (pictured) vcFrame(ctx, W, H, pal, o.skin, { picture: o.picture, dim: o.dim, crop: o.crop, groundOnly: true });
  else { ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H); }
  if (o.glass) vcGlass(ctx, W, H, day, through || !pictured);
  if (pictured) vcLabVeil(ctx, W, H, day, o);
  ctx.vcFloor = vcFloor(W);
  ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = `${(0.5 * k).toFixed(2)}px`; // the Tight cut closes up at small sizes; this is a little air for a phone
  const floor = ctx.vcFloor, full = W - s.m * 2;

  // the head: the mark, then the date and your name at the other edge
  const markW = drawBrand(ctx, s.m, s.head, s.mark, ink, { theme: 'liquidTrueLab' });
  const spare = full - markW - 40 * k;
  const about = [c.right, o.holder].filter(Boolean);
  const joined = about.join(' · ');
  (joined && VC_LAB.width(ctx, joined, s.meta) > spare ? about : [joined].filter(Boolean))
    .forEach((text, i) => VC_LAB.say(ctx, text, W - s.m, s.head - 2 * k + i * s.meta * 1.4, s.meta, muted, { align: 'right', width: spare }));

  if (c.quote !== undefined) {
    // the words large, a quiet band of dots under them and their source at the foot
    const byY = H - Math.round((wide ? 52 : 86) * k), band = pictured ? 0 : Math.round((shape === 'tall' ? 300 : wide ? 150 : 220) * k);
    const top = s.head + 60 * k, bottom = byY - 56 * k - band;
    const font = (p) => `400 ${p}px ${VC_SANS}`;
    let size = Math.round((shape === 'tall' ? 92 : wide ? 62 : 80) * k), lines;
    const fits = () => { ctx.font = font(size); lines = quoteCardLines(ctx, c.quote, full); return lines.length * size * 1.24 <= bottom - top; };
    while (!fits() && size > floor) size -= 1;
    ctx.font = font(size);
    lines = vcWrap(ctx, c.quote, full, Math.max(1, Math.floor((bottom - top) / (size * 1.24))));
    const y = top + (bottom - top - lines.length * size * 1.24) / 2 + size * 0.92;
    lines.forEach((text, i) => VC_LAB.say(ctx, text, s.m, y + i * size * 1.24, size, ink));
    if (band) tlCardDots(ctx, 0, byY - 56 * k - band, W, band, ink);
    if (c.by) VC_LAB.say(ctx, c.by, s.m, byY, s.meta, muted, { width: full });
    ctx.restore();
    return;
  }

  // the facts across the foot: up to four, never saying again what the figure or the line under it already says
  const limit = Math.min(4, c.limit === undefined ? 4 : c.limit);
  const facts = (c.facts || []).filter(([, v]) => v !== c.wordNote && v !== c.hero && v !== c.heroFit).slice(0, limit);
  const labelY = H - s.label, valueY = H - s.value;
  const foot = facts.length ? labelY - 30 * k : H - s.m;

  const points = c.line ? vcLinePoints(c.line) : null;
  const drawing = c.calendar ? 'calendar' : points ? 'line' : c.bars && c.bars.values.length ? 'bars' : c.curve && c.curve.values.length > 1 ? 'curve' : '';
  const column = wide && drawing ? Math.round((drawing === 'calendar' ? 372 : 476) * k) : full;
  const side = wide && drawing ? s.m + column + Math.round(56 * k) : s.m;

  // ---- the words, set out first so that they can stand halfway down when there is nothing to draw ----
  const words = [];
  const say = (text, x, y, size, colour, opts) => words.push((dy) => VC_LAB.say(ctx, text, x, y + dy, size, colour, opts));
  const av = c.avatar ? Math.round(s.name * 1.4) : 0, avW = av ? av + Math.round(18 * k) : 0;
  const tail = c.titleTag ? ` ${c.titleTag}` : '';
  let name = String(c.eyebrow || '');
  const nameW = column - avW;
  const nameSize = vcFit(ctx, name + tail, (p) => `500 ${p}px ${VC_SANS}`, s.name, nameW);
  if (VC_LAB.width(ctx, name + tail, nameSize, 500) > nameW) {
    const room = nameW - (tail ? VC_LAB.width(ctx, tail, nameSize, 500) : 0);
    VC_LAB.width(ctx, name, nameSize, 500);
    name = vcClip(ctx, name, room);
  }
  if (av) words.push((dy) => {
    const y = s.title - nameSize * 0.36 + dy;
    // over your own picture the initial stands on the card's ground, not on the photo
    if (pictured && !c.avatar.img) { ctx.beginPath(); ctx.arc(s.m + av / 2, y, av / 2, 0, Math.PI * 2); ctx.fillStyle = pal.bg; ctx.fill(); }
    vcThemeAvatar(ctx, c.avatar, s.m, y, av, ink, VC_LAB);
  });
  say(name + tail, s.m + avW, s.title, nameSize, ink, { weight: 500 });

  const figure = c.hero || c.word || '';
  const z = vcFit(ctx, c.hero ? c.heroFit || c.hero : figure, (p) => `400 ${p}px ${VC_SANS}`, Math.round(s.hero * (c.hero ? 1 : 0.62)), column);
  say(figure, s.m - Math.round(z * 0.03), s.base, z, ink, { width: c.hero ? 0 : column });
  let low = s.base + z * 0.15;
  const meta = [c.hero ? [c.word, tone, s.word, 500] : null, c.wordNote ? [c.wordNote, muted, s.more] : null, c.more ? [c.more, muted, s.more] : null].filter((p) => p && p[0]);
  let x = s.m, y = s.line;
  for (const [text, colour, size, weight = 400] of meta) {
    const w = Math.min(column, VC_LAB.width(ctx, text, size, weight));
    if (x > s.m && x + w > s.m + column) { x = s.m; y += s.more * 1.5; }
    say(text, x, y, size, colour, { weight, width: column });
    x += w + Math.round(30 * k);
    low = y;
  }
  // your own words about the day
  if (c.note) {
    ctx.font = `400 ${s.note}px ${VC_SANS}`;
    vcWrap(ctx, c.note, column, 2).forEach((text, i) => {
      low += s.note * (i ? 1.4 : 1.9);
      say(text, s.m, low, s.note, ink);
    });
  }
  const yours = c.about && (c.about.bio || c.about.tag || c.about.socials.length) ? c.about : null;
  if (yours) {
    const top = low + Math.round(22 * k), bottom = !wide && drawing ? foot - Math.round(230 * k) : foot - Math.round(8 * k);
    const set = (dy, face) => vcThemeAbout(ctx, yours, s.m, top + dy, column, bottom + dy, { k, ink, muted, face }, { most: 2 });
    low = set(0, { face: VC_SANS, width: VC_LAB.width, say: () => 0 });
    words.push((dy) => set(dy, VC_LAB));
  }
  const dy = drawing ? 0 : Math.max(0, (s.head + 40 * k + foot) / 2 - (s.title - s.name * 0.75 + low) / 2);
  words.forEach((draw) => draw(dy));

  if (facts.length) vcFactRow(ctx, facts, s.m, full, labelY, valueY, k, ink, muted, { face: VC_LAB, weight: 500, space: 44 * k });

  if (drawing) {
    const top = wide ? s.head + Math.round((drawing === 'bars' ? 48 : 22) * k) : low + Math.round((drawing === 'calendar' ? 34 : 40) * k);
    const bottom = foot - Math.round((drawing === 'calendar' ? 18 : drawing === 'bars' ? 30 : 42) * k);
    const area = { x: side, y: top, w: W - s.m - side, h: bottom - top };
    const names = facts.map(([label]) => label);
    const look = { k, pal, ink, muted, pictured, tone: c.tone || ink, named: names.includes('Entry') && names.includes('Exit') };
    if (drawing === 'calendar') vcLabCalendar(ctx, area, c.calendar, look);
    else if (area.h > 120 * k) {
      if (drawing === 'line') vcLabTrade(ctx, area, c.line, points, look);
      else if (drawing === 'bars') vcLabPiles(ctx, area, c.bars, look, !!o.hideMoney);
      else vcLabCurve(ctx, area, c.curve, look, { flips: !!c.avatar }); // only your profile sets its line against chance
    }
  }
  ctx.restore();
}
