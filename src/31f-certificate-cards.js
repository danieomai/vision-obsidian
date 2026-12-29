// ---------- certificates and milestones: what each one says, gathered once, and one painter for each theme ----------
// Base Vision, monopo, Ultra Max, Cursor and trueLAB draw them in the design their share cards have (22h, 22i), Night or
// Day. Nothing here says more than the journal
// knows: what was received or passed, by whom, on which account, at which firm, when, and a short number.

/** What a certificate says. With the account off, its name and the number are nowhere in here, and neither is a firm
 *  written as the account (a personal account), which would give the name away. */
function certContent(data) {
  const passed = data.kind === 'pass', open = data.showAccount !== false;
  const account = String(data.account || '').trim(), firm = String(data.firm || '').trim();
  const c = {
    passed,
    title: tx(passed ? 'Evaluation passed' : 'Payout certificate'),
    label: tx(passed ? 'Account size' : 'Received'),
    status: tx(passed ? 'Passed' : 'Paid').toLowerCase(),
    amount: money(Number(data.amount) || 0),
    name: String(data.name || '').trim() || tx('Trader'),
    account: open ? account : '',
    firm: !open && account && firm.toLowerCase().includes(account.toLowerCase()) ? '' : firm,
    date: String(data.date || ''),
    no: open ? String(data.id || '').slice(-8).toUpperCase() : '',
  };
  c.facts = [['account', tx('Account'), c.account], ['firm', txIn('cert', 'Firm'), c.firm], ['date', tx('Date'), c.date], ['no', tx('No.'), c.no]]
    .filter(([, , value]) => value).map(([key, label, value]) => ({ key, label, value }));
  return c;
}

/** Where a payout or pass `p` came from, for a milestone's line and a saved file's name: the firm and the account, or
 *  with the account off only the firm. */
function certPlace(p, settings) {
  const c = certContent({ ...p, showAccount: vcShown(settings).account });
  return [c.firm, c.account].filter(Boolean);
}

/** What a milestone says. `payouts` is how many payouts had been received when it was reached. */
function mileContent(o) {
  const note = String(o.note || ''), name = String(o.name || '').trim();
  return {
    kicker: tlCase(o.kicker || tx('Milestone')), // FIRST PAYOUT is said as a sentence
    label: String(o.label || ''),
    date: String(o.date || ''),
    lines: (o.lines || []).slice(0, 3).map(String),
    name, note,
    named: !!name && note.includes(name), // the line to you already says your name
    status: tx(o.passed ? 'Passed' : 'Paid').toLowerCase(),
    payouts: Number.isInteger(o.payouts) && o.payouts > 0 ? o.payouts : 0,
  };
}

/** The theme's colours on the Night or Day side the window chose. */
const certPalette = (data, theme) => vcPalette(data.skin === 'light' ? 'light' : 'glass', data.settings || {}, { vibe: theme });

/** Night or Day, and whether the account shows, as the certificate's window remembers them. */
const certLook = (settings) => ({ skin: vcLook(settings, 'cert').skin, showAccount: vcShown(settings).account, settings });

/** Where the facts stand across `w`, as rows of { f, x, w }: one row while they fit with `space` between them (three or
 *  more reach both edges, fewer stand in equal columns), else two columns that line up, else the account on a line of
 *  its own over the rest. When something has to go, the number goes first. `need(f)`: how wide a fact's words are. */
function certFactRows(facts, w, need, space) {
  const n = facts.length;
  if (!n) return [];
  const widths = facts.map(need), total = widths.reduce((a, b) => a + b, 0);
  const columns = (list) => list.map((f, i) => ({ f, x: (i * w) / list.length, w: w / list.length - (i < list.length - 1 ? space : 0) }));
  if (n < 3 && widths.every((v) => v <= w / n - space)) return [columns(facts)];
  if (total + space * (n - 1) <= w) {
    const gap = n > 1 ? (w - total) / (n - 1) : 0;
    const xs = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b + gap, 0));
    return [facts.map((f, i) => ({ f, x: xs[i], w: i < n - 1 ? xs[i + 1] - xs[i] - space : w - xs[i] }))];
  }
  if (n === 4) {
    const left = Math.max(widths[0], widths[2]), right = Math.max(widths[1], widths[3]);
    if (left + right + space <= w) {
      const x = Math.max(left + space, Math.min(w / 2, w - right));
      return [[0, 1], [2, 3]].map((pair) => pair.map((i, k) => ({ f: facts[i], x: k ? x : 0, w: k ? w - x : x - space })));
    }
  }
  const rest = facts.slice(1).filter((f) => f.key !== 'no');
  return [[{ f: facts[0], x: 0, w }], columns(rest)].filter((row) => row.length);
}

/** A small label in capitals with a little air between its letters, as base Vision writes them. With no colour it only
 *  measures. */
function certCaps(g, text, x, y, size, colour, { align = 'left', width = 0 } = {}) {
  const t = String(text).toUpperCase();
  let s = Math.max(size, g.vcFloor);
  const set = () => { g.font = `400 ${s}px ${VC_MONO}`; g.letterSpacing = `${(s * 0.1).toFixed(2)}px`; };
  set();
  while (width && s > g.vcFloor && g.measureText(t).width > width) { s -= 1; set(); }
  const said = width ? vcClip(g, t, width) : t, wide = g.measureText(said).width;
  if (colour) {
    g.fillStyle = colour; g.textAlign = align; g.textBaseline = 'alphabetic';
    g.fillText(said, align === 'right' ? x + s * 0.1 : x, y); // the last letter's air hangs past the edge
    g.textAlign = 'left';
  }
  g.letterSpacing = '0px';
  return wide;
}

// ---------- base Vision: flat black or paper, the figure light, the facts in a row ----------

function certVision(g, c, data, W, H) {
  const pal = certPalette(data, 'liquidMidnight'), day = data.skin === 'light';
  const ink = pal.ink, muted = day ? 'rgba(17,18,20,0.66)' : 'rgba(242,242,240,0.62)';
  const p = 100, w = W - p * 2, face = vcSayer(VC_SANS), LABEL = 40, VALUE = 48, ROW = 150;
  g.fillStyle = pal.bg; g.fillRect(0, 0, W, H);
  const markW = drawBrand(g, p, 144, 52, ink, { theme: 'liquidMidnight' });
  certCaps(g, c.title, W - p, 144, LABEL, muted, { align: 'right', width: w - markW - 60 });
  g.fillStyle = pal.line; g.fillRect(p, 200, w, 2);

  const rows = certFactRows(c.facts, w, (f) => Math.max(certCaps(g, f.label, 0, 0, LABEL), face.width(g, f.value, VALUE)), 56);
  const first = H - 148 - Math.max(0, rows.length - 1) * ROW;
  rows.forEach((row, r) => row.forEach(({ f, x, w: room }) => {
    const y = first + r * ROW;
    g.fillStyle = pal.line; g.fillRect(p + x, y - 60, room, 2);
    certCaps(g, f.label, p + x, y, LABEL, muted, { width: room });
    face.say(g, f.value, p + x, y + 62, VALUE, ink, { width: room });
  }));

  const foot = rows.length ? first - 60 : H - p;
  const size = vcFit(g, c.amount, (s) => `200 ${s}px ${VC_SANS}`, 270, w);
  const labelY = Math.round((200 + foot - (190 + size * 0.74)) / 2 + 30);
  certCaps(g, c.label, p, labelY, LABEL, muted);
  const figureY = labelY + 34 + Math.round(size * 0.74);
  face.say(g, c.amount, p - Math.round(size * 0.04), figureY, size, ink, { weight: 200, width: w });
  face.say(g, c.name, p, figureY + 112, 60, ink, { width: w });
}

// ---------- monopo: the flowing light, and every word on one left edge ----------

/** The mark at one side, the date at the other; the title, the figure, what it is and the name on the mark's edge, and
 *  the facts at the foot from the same edge. */
function certMonopo(g, c, data, W, H) {
  const pal = certPalette(data, 'liquidMonopo'), day = data.skin === 'light', skin = day ? 'light' : 'glass';
  const ink = pal.ink, muted = day ? 'rgba(10,10,12,0.74)' : 'rgba(247,247,245,0.82)';
  const m = 100, w = W - m * 2, face = VC_MP, LABEL = 39, VALUE = 48, ROW = 148, head = 172;
  const rows = certFactRows(c.facts.filter((f) => f.key !== 'date'), w, (f) => Math.max(face.width(g, f.label, LABEL), face.width(g, f.value, VALUE)), 60);
  const first = H - 150 - Math.max(0, rows.length - 1) * ROW;
  const foot = rows.length ? first - LABEL : H - m;
  const size = vcFit(g, c.amount, (s) => `300 ${s}px ${VC_MP_FACE}`, 290, w - 8);
  const words = [
    vcMonopoRow(g, c.title, m, 52, ink, 0, w),
    vcMonopoFigure(g, c.amount, m, size, ink, 48, w),
    vcMonopoRow(g, c.label, m, 42, muted, 44, w),
    vcMonopoRow(g, c.name, m, 72, ink, rows.length > 1 ? 56 : 76, w, 300),
  ];
  const calm = vcMonopoCalms(skin, []);
  const top = head + Math.max(0, foot - head - vcMonopoTall(words)) * (rows.length > 1 ? 0.4 : rows.length ? 0.56 : 0.66); // two rows of facts keep their own air
  const set = vcMonopoStack(words, top);
  const rects = [[0, W, 0, head, calm.head], ...set.map(({ row, at, bottom }) => [0, row.right, at, bottom, calm.words])];
  if (rows.length) rects.push([0, W, foot, H, calm.foot]);
  vcMonopoLight(g, W, H, skin, 'even', rects);

  const markW = drawBrand(g, m, 144, 50, ink, { theme: 'liquidMonopo' });
  face.say(g, c.date, W - m, 142, 40, muted, { align: 'right', width: w - markW - 60 });
  for (const { row, at } of set) row.draw(at);
  rows.forEach((row, r) => row.forEach(({ f, x, w: room }) => {
    const y = first + r * ROW;
    face.say(g, f.label, m + x, y, LABEL, muted, { width: room });
    face.say(g, f.value, m + x, y + 62, VALUE, ink, { width: room });
  }));
}

// ---------- Vision Pro Ultra Max: flat separate tiles ----------

/** A tile's corner on a picture `H` high. */
const certTileCorner = (data, H) => (shapeOf({ theme: 'liquidApplePro', radiusCustom: data.settings && data.settings.radiusCustom }).out * H) / 1000;
function certTile(g, x, y, w, h, r, colour) {
  g.fillStyle = colour;
  vcRound(g, x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  g.fill();
}

function certUltra(g, c, data, W, H) {
  const pal = certPalette(data, 'liquidApplePro'), ink = pal.ink, muted = pal.muted, face = vcSayer(pal.face);
  const m = 40, gap = 20, foot = 108, pad = 56, inside = 40, TILE = 188, area = W - m * 2, R = certTileCorner(data, H);
  g.fillStyle = pal.bg; g.fillRect(0, 0, W, H);
  const facts = c.facts.filter((f) => f.key !== 'date');
  const need = (f) => Math.max(face.width(g, f.label, 40, 500), face.width(g, f.value, 50, 600)) + inside * 2;
  let rows = facts.length ? [facts] : [];
  if (facts.reduce((a, f) => a + need(f), 0) + gap * (facts.length - 1) > area) rows = [[facts[0]], facts.slice(1).filter((f) => f.key !== 'no')].filter((row) => row.length);
  const factsH = rows.length ? rows.length * (TILE + gap) : 0;
  const hero = { x: m, y: m, w: area, h: H - m - foot - factsH };
  certTile(g, hero.x, hero.y, hero.w, hero.h, R, pal.pane);
  const left = hero.x + pad, right = hero.x + hero.w - pad, inner = hero.w - pad * 2;
  const top = hero.y + pad + 36, low = hero.y + hero.h - pad;
  const dateW = face.width(g, c.date, 40);
  face.say(g, c.title, left, top, 52, ink, { weight: 600, width: inner - dateW - 40 });
  face.say(g, c.date, right, top, 40, muted, { align: 'right' });
  const labelW = face.say(g, c.label, right, low, 46, muted, { align: 'right', weight: 600, width: inner * 0.4 });
  face.say(g, c.name, left, low, 60, ink, { weight: 600, width: inner - labelW - 48 });
  const from = top + 30, to = low - 72;
  const size = Math.min(vcFit(g, c.amount, (s) => `600 ${s}px ${face.face}`, 280, inner), Math.floor((to - from - 24) / 0.8));
  face.say(g, c.amount, left - Math.round(size * 0.02), Math.round((from + to) / 2 + size * 0.36), size, ink, { weight: 600, width: inner });

  rows.forEach((row, r) => {
    const room = area - gap * (row.length - 1), widths = row.map(need);
    // equal tiles while every one has room for its words; else each takes what it needs and they share what is over
    const even = widths.every((v) => v <= room / row.length), over = (room - widths.reduce((a, b) => a + b, 0)) / row.length;
    let x = m;
    row.forEach((f, i) => {
      const tw = even || row.length === 1 ? room / row.length : widths[i] + over, y = hero.y + hero.h + gap + r * (TILE + gap);
      certTile(g, x, y, tw, TILE, R, pal.pane);
      face.say(g, f.label, x + inside, y + inside + 30, 40, muted, { weight: 500, width: tw - inside * 2 });
      face.say(g, f.value, x + inside, y + TILE - inside, 50, ink, { weight: 600, width: tw - inside * 2 });
      x += tw + gap;
    });
  });
  drawBrand(g, W / 2, H - 40, 40, ink, { theme: 'liquidApplePro', align: 'center' });
}

// ---------- Cursor: one open code file ----------

/** The window of the file: the tab with its name, the mark, and the status bar. Returns the ground the lines stand on
 *  and the colours of the file. */
function certFile(g, data, W, H, nameParts, status) {
  const pal = certPalette(data, 'liquidCursor'), day = data.skin === 'light', ink = pal.ink, pane = pal.pane;
  const bar = 124, foot = 104, edge = 60, tab = 40;
  const look = { pal, ink, muted: mixHex(pane, ink, day ? 0.72 : 0.66), faint: mixHex(pane, ink, day ? 0.66 : 0.58), top: bar, bottom: H - foot, X: 184, right: W - edge };
  const band = (x, y, w, h, colour) => { g.fillStyle = colour; g.fillRect(x, y, w, h); };
  g.fillStyle = pane; g.fillRect(0, 0, W, H);
  const markW = drawBrand(g, 0, 0, 46, ink, { theme: 'liquidCursor', measure: true });
  const name = vcCuFile(g, nameParts, tab, W - markW - edge * 4), tabW = Math.round(vcCuFace(name).width(g, name, tab) + edge * 2);
  band(tabW, 0, W - tabW, bar, pal.bar);
  band(tabW, bar - 2, W - tabW, 2, pal.line);
  band(0, 0, tabW, 6, pal.code);
  vcCuFace(name).say(g, name, edge, bar / 2 + tab * 0.36, tab, ink);
  drawBrand(g, W - edge, bar / 2 + tab * 0.36, 46, ink, { theme: 'liquidCursor', align: 'right' });
  band(0, H - foot, W, foot, pal.bar);
  const said = `${vcCuKey(tx('Status'))}: ${status}`;
  vcCuFace(said).say(g, said, edge, H - foot / 2 + 14, 40, ink, { width: W - edge * 2 });
  return look;
}

/** The numbered lines of the file, set down the middle of its window. A line: { h, base, draw(baseline) }. */
function certLines(g, look, lines) {
  const tall = lines.reduce((a, l) => a + l.h, 0);
  let y = look.top + Math.max(0, (look.bottom - look.top - tall) / 2);
  lines.forEach((line, i) => {
    const at = Math.round(y + line.base);
    VC_CU_MONO.say(g, String(i + 1), look.X - 60, at, g.vcFloor, look.faint, { align: 'right' });
    line.draw(at);
    y += line.h;
  });
}

function certCursor(g, c, data, W, H) {
  const look = certFile(g, data, W, H, [tx('certificate'), c.date], c.status);
  const { ink, muted, X, right } = look, full = right - X, ROW = 46;
  const lines = [];
  const comment = (text) => lines.push({ h: 66, base: 46, draw: (y) => vcCuFace(text).say(g, `// ${text}`, X, y, 42, look.pal.code, { width: full }) });
  const what = `${c.title} · ${c.label}`.toLowerCase();
  if (vcCuFace(what).width(g, `// ${what}`, 42) <= full) comment(what); else { comment(c.title.toLowerCase()); comment(c.label.toLowerCase()); }
  const size = vcFit(g, c.amount, (s) => `600 ${s}px ${VC_CU_FIGURE.face}`, 220, full);
  lines.push({ h: size * 1.16, base: size * 0.9, draw: (y) => VC_CU_FIGURE.say(g, c.amount, X - Math.round(size * 0.035), y, size, ink, { weight: 600, width: full }) });
  const pairs = [[tx('Trader'), c.name], ...c.facts.map((f) => [f.label, f.value])].map(([label, value]) => [vcCuKey(label), String(value)]);
  const labelX = X + 46, valueX = labelX + Math.max(230, ...pairs.map(([k]) => vcCuFace(k).width(g, k, ROW))) + 56;
  const room = look.bottom - look.top - 40 - lines.reduce((a, l) => a + l.h, 0);
  const pitch = Math.max(64, Math.min(90, Math.floor(room / pairs.length)));
  for (const [key, value] of pairs) {
    lines.push({ h: pitch, base: pitch / 2 + ROW * 0.36, draw: (y) => {
      vcCuFace(key).say(g, key, labelX, y, ROW, muted, { width: valueX - labelX - 24 });
      vcCuFace(value).say(g, value, valueX, y, ROW, ink, { weight: 500, width: right - valueX });
    } });
  }
  certLines(g, look, lines);
}

// ---------- trueLAB: a lab plate: the dots, the figure, and the facts on one hairline ----------

function certLab(g, c, data, W, H) {
  const pal = certPalette(data, 'liquidTrueLab'), ink = pal.ink, muted = pal.muted;
  const p = 105, w = W - p * 2, face = VC_LAB, LABEL = 39, VALUE = 48, ROW = 136;
  g.fillStyle = pal.bg; g.fillRect(0, 0, W, H);
  g.letterSpacing = `${(0.5 * W / 1080).toFixed(2)}px`; // a little air for a phone, as trueLAB's share cards have
  const markW = drawBrand(g, p, 146, 52, ink, { theme: 'liquidTrueLab' });
  face.say(g, c.title, W - p, 146, 42, muted, { align: 'right', width: w - markW - 60 });
  const rows = certFactRows(c.facts, w, (f) => Math.max(face.width(g, f.label, LABEL), face.width(g, f.value, VALUE, 500)), 44);
  const first = H - 148 - Math.max(0, rows.length - 1) * ROW;
  const rule = rows.length ? first - 66 : H - 60;
  if (rows.length) { g.fillStyle = pal.line; g.fillRect(p, rule, w, 2); }
  rows.forEach((row, r) => row.forEach(({ f, x, w: room }) => {
    const y = first + r * ROW;
    face.say(g, f.label, p + x, y, LABEL, muted, { width: room });
    face.say(g, f.value, p + x, y + 62, VALUE, ink, { weight: 500, width: room });
  }));
  const nameY = rule - 66;
  const lead = `${c.passed ? tx('Account size, passed by') : tx('Paid to')} `;
  const line = vcFit(g, lead + c.name, (s) => `500 ${s}px ${VC_SANS}`, 52, w); // one sentence, so both halves shrink alike
  const lw = face.say(g, lead, p, nameY, line, muted);
  face.say(g, c.name, p + lw, nameY, line, ink, { weight: 500, width: w - lw });
  const size = vcFit(g, c.amount, (s) => `400 ${s}px ${VC_SANS}`, 260, w);
  const figureY = nameY - 104;
  face.say(g, c.amount, p - Math.round(size * 0.03), figureY, size, ink, { width: w });
  const top = 200, bottom = figureY - size * 0.74 - 40, band = Math.min(290, bottom - top);
  if (band >= 80) tlCardDots(g, 0, top + (bottom - top - band) / 2, W, band, ink);
}

const CERT_PAINTERS = { liquidMidnight: certVision, liquidMonopo: certMonopo, liquidApplePro: certUltra, liquidCursor: certCursor, liquidTrueLab: certLab };

// ---------- milestones: the same four designs on an upright card ----------

/** The theme whose milestone design a card has: the style you chose, or with "Pop" the theme in use. None for base
 *  Vision's posters and the colour styles. */
function mileTheme(o) {
  const id = o.style || activeVibe(o);
  return MILE_PAINTERS[id] ? id : '';
}

/** `text` on at most `most` lines of `width` in `face` at `size`. */
function certFlow(g, face, text, size, width, most, weight = 400) {
  face.width(g, '', size, weight);
  return vcCuFlow(g, text, width, width, most);
}

function mileMonopo(g, c, data, W, H) {
  const pal = certPalette(data, 'liquidMonopo'), day = data.skin === 'light', skin = day ? 'light' : 'glass';
  const ink = pal.ink, muted = day ? 'rgba(10,10,12,0.74)' : 'rgba(247,247,245,0.82)';
  const m = 80, w = W - m * 2, face = VC_MP, head = 156;
  const who = c.name && !c.named ? c.name : '';
  const size = vcFit(g, c.label, (s) => `300 ${s}px ${VC_MP_FACE}`, 370, w - 8);
  // one stack on the left edge, standing on the foot: what it is, the milestone, what led here, the line to you
  const words = [
    vcMonopoRow(g, c.kicker, m, 48, ink, 0, w),
    vcMonopoFigure(g, c.label, m, size, ink, 52, w),
  ];
  const said = c.lines.flatMap((line) => certFlow(g, face, line, 38, w - 40, 2));
  said.forEach((text, i) => words.push(vcMonopoRow(g, text, m, 38, muted, i ? 27 : 76, w)));
  const note = c.note ? certFlow(g, face, c.note, 44, w - 40, 2, 300) : [];
  note.forEach((text, i) => words.push(vcMonopoRow(g, text, m, 44, ink, i ? 26 : 60, w, 300)));
  const foot = who ? H - 130 : H - 82;
  const calm = vcMonopoCalms(skin, []);
  const set = vcMonopoStack(words, foot - vcMonopoTall(words) - (who ? 34 : 0));
  const rects = [[0, W, 0, head, calm.head], ...set.map(({ row, at, bottom }) => [0, row.right, at, bottom, calm.words])];
  if (who) rects.push([0, m + face.width(g, who, 32), H - 100, H, calm.foot]);
  vcMonopoLight(g, W, H, skin, 'even', rects);

  const markW = drawBrand(g, m, 132, 44, ink, { theme: 'liquidMonopo' });
  face.say(g, c.date, W - m, 130, 32, muted, { align: 'right', width: w - markW - 40 });
  for (const { row, at } of set) row.draw(at);
  if (who) face.say(g, who, m, H - 76, 32, muted, { width: w });
}

function mileUltra(g, c, data, W, H) {
  const pal = certPalette(data, 'liquidApplePro'), ink = pal.ink, muted = pal.muted, face = vcSayer(pal.face);
  const m = 40, gap = 20, foot = 108, pad = 52, area = W - m * 2, inner = area - pad * 2, R = certTileCorner(data, H), x = m + pad;
  g.fillStyle = pal.bg; g.fillRect(0, 0, W, H);
  // the two small tiles take what their words ask; the top one has the rest
  const said = c.lines.flatMap((line) => certFlow(g, face, line, 40, inner, 2));
  const note = c.note ? certFlow(g, face, c.note, 46, inner, 2, 600) : [];
  const who = c.name && !c.named ? c.name : '';
  const saidH = said.length ? pad * 2 + 30 + (said.length - 1) * 58 : 0;
  const noteH = note.length || who ? pad * 2 + 34 + (note.length + (who ? 1 : 0) - 1) * 62 : 0;
  const heroH = H - m - foot - (saidH ? saidH + gap : 0) - (noteH ? noteH + gap : 0);
  certTile(g, m, m, area, heroH, R, pal.pane);
  const dateW = face.width(g, c.date, 36);
  const beside = face.width(g, c.kicker, 48, 600) <= inner - dateW - 40;
  face.say(g, c.kicker, x, m + pad + 34, 48, ink, { weight: 600, width: beside ? inner - dateW - 40 : inner });
  if (beside) face.say(g, c.date, m + area - pad, m + pad + 34, 36, muted, { align: 'right' });
  else face.say(g, c.date, x, m + pad + 94, 36, muted);
  const size = vcFit(g, c.label, (s) => `600 ${s}px ${face.face}`, 340, inner);
  face.say(g, c.label, x - Math.round(size * 0.02), Math.round(m + heroH / 2 + size * 0.36 + 30), size, ink, { weight: 600, width: inner });
  let y = m + heroH + gap;
  if (saidH) {
    certTile(g, m, y, area, saidH, R, pal.pane);
    said.forEach((text, i) => face.say(g, text, x, y + pad + 28 + i * 58, 40, ink, { width: inner }));
    y += saidH + gap;
  }
  if (noteH) {
    certTile(g, m, y, area, noteH, R, pal.pane);
    note.forEach((text, i) => face.say(g, text, x, y + pad + 32 + i * 62, 46, ink, { weight: 600, width: inner }));
    if (who) face.say(g, who, x, y + pad + 32 + note.length * 62, 36, muted, { width: inner });
  }
  drawBrand(g, W / 2, H - 40, 36, ink, { theme: 'liquidApplePro', align: 'center' });
}

function mileCursor(g, c, data, W, H) {
  const look = certFile(g, data, W, H, [tx('milestone'), c.date], c.status);
  const { ink, muted, X, right } = look, full = right - X;
  const lines = [], gapLine = () => lines.push({ h: 34, base: 26, draw: () => {} });
  const add = (h, base, draw) => lines.push({ h, base, draw });
  const comment = (text, colour) => certFlow(g, vcCuFace(text), `// ${text}`, 38, full, 3)
    .forEach((part) => add(60, 42, (y) => vcCuFace(text).say(g, part, X, y, 38, colour, { width: full })));
  comment(c.kicker.toLowerCase(), look.pal.code);
  const size = vcFit(g, c.label, (s) => `600 ${s}px ${VC_CU_FIGURE.face}`, 290, full);
  add(size * 1.2, size * 0.94, (y) => VC_CU_FIGURE.say(g, c.label, X - Math.round(size * 0.035), y, size, ink, { weight: 600, width: full }));
  const pairs = [[tx('Date'), c.date], ...(c.name && !c.named ? [[tx('Trader'), c.name]] : [])].filter(([, v]) => v).map(([label, value]) => [vcCuKey(label), value]);
  const valueX = X + Math.max(150, ...pairs.map(([k]) => vcCuFace(k).width(g, k, 40))) + 48;
  for (const [key, value] of pairs) {
    add(66, 46, (y) => {
      vcCuFace(key).say(g, key, X, y, 40, muted, { width: valueX - X - 20 });
      vcCuFace(value).say(g, value, valueX, y, 40, ink, { weight: 500, width: right - valueX });
    });
  }
  if (c.lines.length) gapLine();
  for (const line of c.lines) {
    certFlow(g, vcCuFace(line), line, 38, full, 2).forEach((part) => add(58, 40, (y) => vcCuFace(line).say(g, part, X, y, 38, ink, { width: full })));
  }
  if (c.note) { gapLine(); comment(c.note, look.pal.code); }
  certLines(g, look, lines);
}

/** One dot for each payout, in rows from the left, as large as `w` x `h` lets them be: { rows, cols, pitch }. */
function certDotGrid(n, w, h) {
  let pitch = 96;
  while (pitch > 8 && Math.ceil(n / Math.floor(w / pitch)) * pitch > h) pitch -= 1;
  const cols = Math.floor(w / pitch);
  return { pitch, cols, rows: Math.ceil(n / cols) };
}

function mileLab(g, c, data, W, H) {
  const pal = certPalette(data, 'liquidTrueLab'), ink = pal.ink, muted = pal.muted;
  const p = 84, w = W - p * 2, face = VC_LAB;
  g.fillStyle = pal.bg; g.fillRect(0, 0, W, H);
  g.letterSpacing = '0.5px';
  const markW = drawBrand(g, p, 132, 44, ink, { theme: 'liquidTrueLab' });
  face.say(g, c.date, W - p, 132, 32, muted, { align: 'right', width: w - markW - 40 });

  // from the foot up: your name under a hairline (when the line to you does not carry it), that line, what led here, the
  // milestone and what it is
  let y = H - 90;
  if (c.name && !c.named) {
    face.say(g, c.name, p, H - 72, 34, ink, { width: w });
    g.fillStyle = pal.line; g.fillRect(p, H - 134, w, 2);
    y = H - 180;
  }
  const note = c.note ? certFlow(g, face, c.note, 36, w, 2) : [];
  for (let i = note.length - 1; i >= 0; i--) { face.say(g, note[i], p, y, 36, ink, { width: w }); y -= 52; }
  if (note.length) y -= 34;
  const said = c.lines.flatMap((line) => certFlow(g, face, line, 36, w, 2));
  for (let i = said.length - 1; i >= 0; i--) { face.say(g, said[i], p, y, 36, muted, { width: w }); y -= 52; }
  const size = vcFit(g, c.label, (s) => `400 ${s}px ${VC_SANS}`, 270, w);
  const labelY = y - 36;
  face.say(g, c.label, p - Math.round(size * 0.03), labelY, size, ink, { width: w });
  const kickerY = labelY - Math.round(size * 0.76) - 40;
  face.say(g, c.kicker, p, kickerY, 46, ink, { weight: 500, width: w });

  const top = 200, bottom = kickerY - 90;
  if (c.payouts) {
    // the dots mean something: one for each payout received when this was reached, and the line under them says so
    const { pitch, cols, rows } = certDotGrid(c.payouts, w, Math.min(360, bottom - top - 62));
    const from = Math.round(top + (bottom - top - rows * pitch - 62) / 2);
    vcLabDots(g, Array.from({ length: c.payouts }, (_, i) => [p + ((i % cols) + 0.5) * pitch, from + (Math.floor(i / cols) + 0.5) * pitch]), pitch * 0.36, ink);
    face.say(g, tx('One dot is one payout'), p, from + rows * pitch + 58, 32, muted, { width: w });
    return;
  }
  if (bottom - top > 120) tlCardDots(g, 0, top, W, Math.min(420, bottom - top), ink);
}

const MILE_PAINTERS = { liquidMonopo: mileMonopo, liquidApplePro: mileUltra, liquidCursor: mileCursor, liquidTrueLab: mileLab };
