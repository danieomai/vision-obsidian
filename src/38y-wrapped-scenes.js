// ---------- Vision Wrapped: the plain cards' own pictures (opening, signature setup, archetype, discipline or win rate, big moment). ----------
// One picture a card, made from the month's own trades, in the person's colours and face. The same function draws the
// share card and the card on screen. The recap keeps its four looks (38v).

/** The ground where a card's glow is strongest, for the colours of small text to be chosen against. */
const wrLit = (bg, accent) => mixHex(bg, accent, 0.1);

/** `colour`, moved toward the card's text until small text in it reads on `bg`. */
const wrTone = (colour, bg, fg, ratio = 5) => (contrastRatio(colour, bg) >= ratio ? colour : readableTone(colour, bg, fg, ratio));

/** The quiet text colour: the text mixed into the ground, as far as it still reads. */
function wrMuted(fg, bg, ratio = 5.5) {
  for (let t = 0.34; t > 0; t -= 0.04) { const c = mixHex(fg, bg, t); if (contrastRatio(c, bg) >= ratio) return c; }
  return fg;
}

/** `text` in the current font on at most `max` lines of `width`: two lines are split as evenly as the words allow, so no
 *  line is left holding one word. */
function wrLines(ctx, text, width, max = 2) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const all = words.join(' ');
  if (!all) return [];
  if (ctx.measureText(all).width <= width) return [all];
  if (max === 2) {
    let best = null, least = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
      const wa = ctx.measureText(a).width, wb = ctx.measureText(b).width;
      if (wa > width || wb > width) continue;
      // a break after a full stop or a comma reads better than an even one inside a phrase
      const cost = Math.max(wa, wb) + (i === 1 || i === words.length - 1 ? width : 0) - (/[.:,·]$/.test(words[i - 1]) ? width * 0.3 : 0);
      if (cost < least) { least = cost; best = [a, b]; }
    }
    if (best) return best;
  }
  return vcWrap(ctx, all, width, max);
}

/** A stand-in for `ctx` that measures and draws nothing: the card is laid out on it first, to learn where the words go. */
function wrDry(canvas, ctx) {
  const state = { font: '', vcFloor: ctx.vcFloor };
  const off = () => {};
  return new Proxy(state, {
    get: (t, k) => (k in t ? t[k] : k === 'canvas' ? canvas : k === 'measureText' ? (s) => { ctx.font = t.font; return ctx.measureText(s); } : off),
    set: (t, k, v) => { t[k] = v; return true; },
  });
}

/** What one picture is drawn with: the colours, the face, the unit and the writer for its few words. */
function wrKit(ctx, o) {
  const { fg, bg, accent, face, head, upper, u, floor } = o;
  const shape = shapeNow().art;
  const k = {
    ctx, fg, bg, accent, face, head, upper, u, floor,
    accentInk: wrTone(accent, wrLit(bg, accent), fg), muted: wrMuted(fg, wrLit(bg, accent)),
    corner: shape, round: Math.min(0.5, shape * 4), rects: o.rects || [],
    /** One line of text, never under the floor and never wider than `width`; its place is noted so no line runs through it. */
    say(text, x, y, { size = floor, weight = 500, colour = fg, align = 'left', width = 0, font = face } = {}) {
      let t = String(text);
      const s = vcFit(ctx, t, (n) => `${weight} ${n}px ${font}`, Math.max(size, floor), width || 1e9, floor);
      ctx.font = `${weight} ${s}px ${font}`;
      if (width) t = vcClip(ctx, t, width);
      ctx.fillStyle = colour; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
      ctx.fillText(t, x, y);
      const w = ctx.measureText(t).width;
      k.rects.push([x - (align === 'center' ? w / 2 : align === 'right' ? w : 0) - u, y - s * 1.05, w + u * 2, s * 1.4]);
      return w;
    },
  };
  return k;
}

/** One mark: a square (or bar) that is solid when it counts for you and outlined when it does not. */
function wrMark(k, x, y, w, h, filled, fill, line) {
  const { ctx } = k;
  const r = Math.min(Math.min(w, h) * k.corner, k.u * 1.6);
  if (filled) { ctx.fillStyle = fill; waPill(ctx, x, y, w, h, r); ctx.fill(); return; }
  const lw = Math.max(1, Math.min(k.u * 0.45, Math.min(w, h) * 0.2));
  ctx.strokeStyle = line; ctx.lineWidth = lw;
  waPill(ctx, x + lw / 2, y + lw / 2, w - lw, h - lw, r); ctx.stroke();
}

/** A field of equal squares, `yes` of them solid and first: countable, in rows of tens when there is room. */
function wrField(k, box, total, yes) {
  const marks = [];
  if (!(total > 0)) return marks;
  let cols = 1, cell = 0, score = 0;
  const tens = (c) => (c >= 20 ? Math.floor((c - 1) / 10) : 0); // a wider gap after each ten, only where it makes two full tens
  const fit = (c) => Math.min(box.w / (c + tens(c) * 0.4), box.h / Math.ceil(total / c));
  // the biggest squares, leaning to rows of ten or five (quicker to count) and to a last row that is not a stump
  for (let c = 1; c <= Math.min(total, 250); c++) {
    const full = (total % c || c) / c;
    const s = fit(c) * (0.7 + 0.3 * full) * (c % 10 === 0 ? 1.14 : c % 5 === 0 ? 1.07 : 1);
    if (s > score) { score = s; cols = c; cell = fit(c); }
  }
  cell = Math.min(cell, k.u * 11);
  const rows = Math.ceil(total / cols), side = cell * 0.76, extra = cell * 0.4;
  const x0 = box.x, y0 = box.y + (box.h - (rows * cell - (cell - side))) / 2;
  for (let i = 0; i < total; i++) {
    const c = i % cols, x = x0 + c * cell + (cols >= 20 ? Math.floor(c / 10) * extra : 0), y = y0 + Math.floor(i / cols) * cell;
    wrMark(k, x, y, side, side, i < yes, k.accent, k.fg);
    marks.push({ x, y, w: side, h: side, filled: i < yes });
  }
  return marks;
}

/** Every trade of the setup as one bar, in order: won to the right and solid, lost to the left and outlined, sized by result. */
function wrSetupBars(k, box, values) {
  const n = values.length, marks = [];
  if (!n) return marks;
  const { ctx, u } = k;
  const panels = n <= 24 ? 1 : Math.min(4, Math.ceil(n / 30));
  const per = Math.ceil(n / panels), gap = u * 5;
  const pw = (box.w - gap * (panels - 1)) / panels;
  const up = Math.max(0, ...values), down = Math.max(0, ...values.map((v) => -v));
  const share = !down ? 0 : !up ? 1 : Math.max(0.15, Math.min(0.85, down / (up + down)));
  const rowH = Math.min(box.h / per, u * (n <= 4 ? 16 : 9)), thick = rowH * (rowH > u * 2 ? 0.66 : 0.74);
  const scale = Math.min(up ? (pw * (1 - share)) / up : Infinity, down ? (pw * share) / down : Infinity);
  const y0 = box.y + (box.h - rowH * per) / 2;
  for (let p = 0; p < panels; p++) {
    const axis = box.x + p * (pw + gap) + pw * share;
    const rows = Math.min(per, n - p * per);
    if (rows <= 0) continue;
    for (let i = 0; i < rows; i++) {
      const v = values[p * per + i], y = y0 + i * rowH + (rowH - thick) / 2;
      const len = v ? Math.max(u * 1.4, Math.abs(v) * (Number.isFinite(scale) ? scale : 0)) : u * 0.8;
      const x = v > 0 ? axis : v < 0 ? axis - len : axis - len / 2;
      wrMark(k, x, y, len, thick, v > 0, k.accent, v ? k.fg : k.muted);
      marks.push({ x, y, w: len, h: thick, filled: v > 0 });
    }
    ctx.fillStyle = vcAlpha(k.fg, 0.45);
    ctx.fillRect(Math.round(axis - u * 0.1), y0 - u, Math.max(1, u * 0.2), rows * rowH + u * 2);
  }
  return marks;
}

/** The Sniper: a column for each day, a square for each trade in it, so the few a day can be seen. */
function wrDayStacks(k, box, perDay) {
  const marks = [];
  if (!perDay.length) return marks;
  const n = perDay.length, most = Math.max(1, ...perDay.map((d) => d.length));
  const colW = Math.min(box.w / n, k.u * 22), cell = Math.min(colW, box.h / most, k.u * 18);
  const side = cell * 0.76;
  const x0 = box.x, base = box.y + (box.h + most * cell) / 2 - (cell - side) / 2;
  perDay.forEach((day, i) => day.forEach((v, j) => {
    const x = x0 + i * colW + (colW - side) / 2, y = base - side - j * cell;
    wrMark(k, x, y, side, side, v > 0, k.accent, k.fg);
    marks.push({ x, y, w: side, h: side, filled: v > 0 });
  }));
  return marks;
}

/** The Disciplined: the share of rules kept on each day, against the 90% the name asks for. */
function wrDayRules(k, box, perDay) {
  const { ctx, u, floor } = k, marks = [];
  if (!perDay.length) return marks;
  const gutter = floor * 3.2, w = box.w - gutter;
  const colW = Math.min(w / perDay.length, u * 14), bw = colW * 0.7;
  const x0 = box.x + (w - colW * perDay.length) / 2, base = box.y + box.h, tall = box.h - floor;
  perDay.forEach((pct, i) => {
    const h = Math.max(u * 0.8, (tall * pct) / 100), x = x0 + i * colW + (colW - bw) / 2;
    wrMark(k, x, base - h, bw, h, pct >= 90, k.accent, k.fg);
    marks.push({ x, y: base - h, w: bw, h, filled: pct >= 90 });
  });
  const y = base - tall * 0.9;
  ctx.strokeStyle = k.fg; ctx.lineWidth = Math.max(1, u * 0.25);
  ctx.setLineDash([u * 1.2, u]);
  ctx.beginPath(); ctx.moveTo(box.x, y); ctx.lineTo(box.x + w + u, y); ctx.stroke();
  ctx.setLineDash([]);
  k.say('90%', box.x + box.w, y + floor * 0.36, { align: 'right', colour: k.fg, weight: 600, width: gutter - u });
  return marks;
}

/** The Builder: the month's trades piling up day by day; each column is what was there, plus that day's own on top. */
function wrSteps(k, box, counts) {
  const { ctx } = k, marks = [];
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return marks;
  const colW = Math.min(box.w / counts.length, k.u * 16), bw = colW * 0.74;
  const x0 = box.x + (box.w - colW * counts.length) / 2, base = box.y + box.h;
  let sum = 0;
  counts.forEach((n, i) => {
    const before = sum;
    sum += n;
    const x = x0 + i * colW + (colW - bw) / 2, h = (box.h * sum) / total, own = (box.h * n) / total;
    ctx.fillStyle = vcAlpha(k.accent, 0.34);
    if (before) ctx.fillRect(x, base - h + own, bw, h - own);
    ctx.fillStyle = k.accent; ctx.fillRect(x, base - h, bw, Math.max(1, own - (before ? k.u * 0.4 : 0)));
    marks.push({ x, y: base - h, w: bw, h, filled: true });
  });
  return marks;
}

/** The Closer: everything won as one bar, the best trade's part solid. */
function wrBestShare(k, box, best, gross) {
  const { ctx, u, floor } = k;
  const share = gross > 0 ? Math.min(1, best / gross) : 0;
  const h = Math.min(box.h * 0.42, u * 26), y = box.y + (box.h - h - floor * 4.4) / 2;
  const gap = share < 1 ? u * 0.8 : 0, a = Math.max(u * 2, (box.w - gap) * share);
  const marks = [{ x: box.x, y, w: a, h, filled: true }];
  if (share < 1) marks.push({ x: box.x + a + gap, y, w: box.w - a - gap, h, filled: false });
  for (const m of marks) wrMark(k, m.x, m.y, m.w, m.h, m.filled, k.accent, k.fg);
  const pct = Math.round(share * 100);
  const big = Math.round(u * 6.4), at = y + h + u * 2.5 + big * 0.8;
  const col = (box.w - u * 4) / 2;
  k.say(`${pct}%`, box.x, at, { size: big, weight: k.head, colour: k.accentInk, width: col });
  k.say(wrSay('Best trade', 'Lệnh tốt nhất'), box.x, at + floor * 1.6, { colour: k.muted, width: col });
  if (share < 1) {
    k.say(`${100 - pct}%`, box.x + box.w, at, { size: big, weight: k.head, align: 'right', width: col });
    k.say(wrSay('All other wins', 'Các lệnh thắng khác'), box.x + box.w, at + floor * 1.6, { colour: k.muted, align: 'right', width: col });
  }
  ctx.textAlign = 'left';
  return marks;
}

/** The Steady Hand: the average winning trade beside the average losing one, to one scale. */
function wrAverages(k, box, cols) {
  const { u, floor } = k, marks = [];
  if (!cols.length) return marks;
  const most = Math.max(1e-9, ...cols.map((c) => c.size));
  const slot = box.w / cols.length, bw = Math.min(slot * 0.66, u * 30);
  const words = floor * 4.6, tall = box.h - words, base = box.y + tall;
  cols.forEach((c, i) => {
    const h = Math.max(u * 1.2, (tall * c.size) / most), x = box.x + i * slot + (slot - bw) / 2;
    wrMark(k, x, base - h, bw, h, c.won, k.accent, k.fg);
    marks.push({ x, y: base - h, w: bw, h, filled: c.won });
    k.say(c.text, x + bw / 2, base + floor * 2, { size: Math.round(u * 4.4), weight: 600, align: 'center', width: slot - u * 2 });
    k.say(c.label, x + bw / 2, base + floor * 3.7, { colour: k.muted, align: 'center', width: slot - u * 2 });
  });
  return marks;
}

/** A round seal with a scalloped edge for each evaluation passed or payout asked for, four at most. */
function wrSeals(k, box, moments) {
  const { ctx, u, floor } = k, marks = [];
  if (!moments.length) return marks;
  const shown = moments.slice(0, moments.length > 4 ? 3 : 4);
  const n = shown.length + (moments.length > shown.length ? 1 : 0);
  const cols = n === 1 ? 1 : box.h > box.w * 1.15 && n === 2 ? 1 : 2, rows = Math.ceil(n / cols);
  const cw = box.w / cols, ch = box.h / rows, words = floor * 3.4;
  const R = Math.max(floor * 2, Math.min(cw * 0.42, (ch - words - u * 2) / 2));
  const seal = (cx, cy) => {
    ctx.strokeStyle = k.accent; ctx.lineWidth = Math.max(1.5, R * 0.03);
    ctx.beginPath();
    for (let i = 0; i <= 240; i++) {
      const a = (i / 240) * Math.PI * 2, r = R * (0.955 + 0.045 * Math.abs(Math.sin(a * 16)));
      if (i) ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); else ctx.moveTo(cx + r, cy);
    }
    ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.82, 0, Math.PI * 2); ctx.stroke();
  };
  for (let i = 0; i < n; i++) {
    const inRow = i >= (rows - 1) * cols ? n - (rows - 1) * cols : cols;
    const cx = box.x + (box.w - inRow * cw) / 2 + (i % cols) * cw + cw / 2;
    const top = box.y + Math.floor(i / cols) * ch + (ch - (R * 2 + u * 2 + words)) / 2, cy = top + R;
    seal(cx, cy);
    marks.push({ x: cx - R, y: cy - R, w: R * 2, h: R * 2, filled: false });
    const m = shown[i];
    if (!m) { k.say(`+${moments.length - shown.length}`, cx, cy + floor * 0.6, { size: Math.round(R * 0.5), weight: k.head, align: 'center', width: R * 1.4 }); continue; }
    const s = Math.round(Math.max(floor, R * 0.34));
    k.say(m.date, cx, cy + s * 0.35, { size: s, weight: k.head, colour: k.accentInk, align: 'center', width: R * 1.4 });
    k.say(m.what, cx, top + R * 2 + u * 2 + floor, { weight: 700, align: 'center', width: cw - u * 2 });
    if (m.line) k.say(m.line, cx, top + R * 2 + u * 2 + floor * 2.5, { colour: k.muted, align: 'center', width: cw - u * 2 });
  }
  return marks;
}

/** The opening: the month itself as large as the stage allows. */
function wrMonthType(k, box, monthKey) {
  const { ctx, u } = k;
  const date = new Date(`${monthKey || '2026-01'}-15T12:00:00`);
  const cs = (x) => (k.upper ? String(x).toUpperCase() : String(x));
  const year = String(date.getFullYear());
  const lines = LANG === 'vi' ? [cs('Tháng'), String(date.getMonth() + 1), year] : [cs(date.toLocaleDateString('en-US', { month: 'short' })), year];
  const probe = lines.map((t) => {
    ctx.font = `${k.head} 100px ${k.face}`;
    const m = ctx.measureText(t);
    const up = m.actualBoundingBoxAscent || 74, down = m.actualBoundingBoxDescent || 0;
    const size = Math.min((box.w / Math.max(1, m.width)) * 100, (box.h / Math.max(1, up + down)) * 62);
    return { t, size, up: (up * size) / 100, down: (down * size) / 100 };
  });
  const gap = u * 4.2;
  const total = probe.reduce((a, l) => a + l.up + l.down, 0) + gap * (probe.length - 1);
  const by = Math.min(1, box.h / Math.max(1, total));
  let y = box.y + (box.h - total * by) / 2;
  return probe.map((l, i) => {
    const size = l.size * by;
    y += l.up * by;
    ctx.font = `${k.head} ${size}px ${k.face}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = i === probe.length - 1 ? k.accentInk : k.fg;
    ctx.fillText(l.t, box.x, y);
    k.rects.push([box.x - u, y - l.up * by - u, ctx.measureText(l.t).width + u * 2, (l.up + l.down) * by + u * 2]);
    const mark = { x: box.x, y: y - l.up * by, w: box.w, h: l.up * by, filled: true };
    y += (l.down + gap) * by;
    return mark;
  });
}

/** Which plain cards have their own picture: kind -> draw(kit, box, card) returning the marks it drew. */
const WR_SCENES = {
  intro: (k, box, card) => wrMonthType(k, box, card.month),
  setup: (k, box, card) => wrSetupBars(k, box, card.marks || []),
  persona: (k, box, card) => {
    const b = card.basis || {};
    if (b.type === 'sniper') return wrDayStacks(k, box, b.perDay || []);
    if (b.type === 'disciplined') return wrDayRules(k, box, b.perDay || []);
    if (b.type === 'builder') return wrSteps(k, box, b.counts || []);
    if (b.type === 'closer') return wrBestShare(k, box, b.best, b.gross);
    return wrAverages(k, box, b.cols || []);
  },
  rules: (k, box, card) => wrField(k, box, card.total || 0, card.kept || 0),
  rate: (k, box, card) => wrField(k, box, (card.marks || []).length, (card.marks || []).filter((v) => vcOutcome(v) === 'win').length),
  achievement: (k, box, card) => wrSeals(k, box, card.moments || []),
};

/** The line that says what a mark of the picture is. */
function wrNote(card) {
  if (card.kind === 'setup') return wrSay('One bar is one trade, in order. Solid won, outlined lost.', 'Mỗi thanh là một lệnh, theo thứ tự. Đặc là thắng, rỗng là thua.');
  if (card.kind === 'rules') return wrSay('One square is one rule on one trade. Filled: kept.', 'Mỗi ô là một quy tắc của một lệnh. Ô đặc: giữ được.');
  if (card.kind === 'rate') return wrSay('One square is one trade. Filled: won.', 'Mỗi ô là một lệnh. Ô đặc: thắng.');
  if (card.kind !== 'persona') return '';
  const type = card.basis && card.basis.type;
  if (type === 'sniper') return wrSay('A column is a day, a square is a trade. Filled: won.', 'Mỗi cột là một ngày, mỗi ô là một lệnh. Ô đặc: thắng.');
  if (type === 'disciplined') return wrSay('Rules kept each day. The dashed line is 90%.', 'Quy tắc giữ được mỗi ngày. Đường đứt là mốc 90%.');
  if (type === 'builder') return wrSay('Trades stacked up, one day at a time.', 'Số lệnh cộng dồn, từng ngày một.');
  if (type === 'closer') return wrSay('Your best trade within everything you won.', 'Lệnh tốt nhất trong toàn bộ tiền thắng.');
  return wrSay('Your average winning and losing trade.', 'Lệnh thắng và lệnh thua trung bình của bạn.');
}

/** The strip of facts at a card's foot: one size for all the labels and one for all the values, spaced evenly in one row,
 *  or in two rows of two when they do not fit at the smallest size. */
function wrStripLayout(ctx, items, face, { x, width, u, floor }) {
  if (!items.length) return null;
  const top = Math.max(floor, Math.round(u * 4.1)), gap = u * 4.4, track = floor * 0.03;
  const say = (s) => vcSaid(s);
  const mono = vcMono();
  const labelW = (t) => { ctx.font = `500 ${floor}px ${mono}`; return ctx.measureText(say(t)).width + track * say(t).length; };
  const valueW = (t, s) => { ctx.font = `600 ${s}px ${face}`; return ctx.measureText(String(t)).width; };
  const widths = (s) => items.map(([l, v]) => Math.max(labelW(l), valueW(v, s)));
  const need = (s) => widths(s).reduce((a, b) => a + b, 0) + gap * (items.length - 1);
  let size = top;
  while (size > floor && need(size) > width) size -= 1;
  let rows;
  if (need(size) <= width) {
    const w = widths(size), free = width - w.reduce((a, b) => a + b, 0);
    let at = x;
    const space = items.length > 1 ? free / (items.length - 1) : 0;
    rows = [items.map(([label, value], i) => { const cell = { label, value: String(value), x: at, w: w[i] }; at += w[i] + space; return cell; })];
  } else {
    const col = (width - gap) / 2;
    size = top;
    while (size > floor && items.some(([, v]) => valueW(v, size) > col)) size -= 1;
    rows = [];
    for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2).map(([label, value], j) => ({ label, value: String(value), x: x + j * (col + gap), w: col })));
  }
  const rowH = floor + u * 1.6 + size;
  return { rows, size, label: floor, track, rowH, gapY: u * 2.6, h: u * 3 + rows.length * rowH + (rows.length - 1) * u * 2.6 };
}

/** Draws the strip with its top at `y`. */
function wrStripDraw(k, strip, y) {
  const { ctx, u } = k;
  strip.rows.forEach((row, r) => {
    const top = y + u * 3 + r * (strip.rowH + strip.gapY);
    for (const cell of row) {
      const mono = vcMono();
      let label = vcSaid(cell.label);
      ctx.font = `500 ${strip.label}px ${mono}`;
      ctx.fillStyle = k.muted; ctx.textBaseline = 'alphabetic';
      const chars = [...label];
      const span = () => ctx.measureText(label).width + strip.track * label.length;
      while (chars.length > 1 && span() > cell.w + 1) { chars.pop(); label = `${chars.join('').trimEnd()}…`; }
      const lw = vcTracked(ctx, label, cell.x, top + strip.label * 0.85, strip.track);
      k.rects.push([cell.x - u, top - u, lw + u * 2, strip.label * 1.3 + u]);
      ctx.font = `600 ${strip.size}px ${k.face}`;
      const value = vcClip(ctx, cell.value, cell.w + 1);
      ctx.fillStyle = k.fg; ctx.textAlign = 'left';
      const base = top + strip.label + u * 1.6 + strip.size * 0.8;
      ctx.fillText(value, cell.x, base);
      k.rects.push([cell.x - u, base - strip.size, ctx.measureText(value).width + u * 2, strip.size * 1.35]);
    }
  });
}
