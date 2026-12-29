// ---------- Scroll-Stopping Exportable Cards + Monopo Flow (NO Orb) & Studio Print Finishes ----------
// Implements the verified monopo.vn diagonal iridescent ribbon recipe (35°–45° light-on-#010101 void,
// amber #D4A55D + olive-emerald #5E7A63 + oxblood #5C2820 + slate #262A28, 3–5% film grain, zero orb,
// binary 0px/9999px geometry) plus bespoke 6-theme Single Trade Share Cards across every export dialog.

let _vcGrainTile = null;
function vcGrainTile() {
  if (_vcGrainTile) return _vcGrainTile;
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = 220; c.height = 220;
  const g = c.getContext('2d');
  const img = g.createImageData(220, 220);
  const d = img.data;
  let seed = 13379;
  for (let i = 0; i < d.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = (seed >>> 24) & 255;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  _vcGrainTile = c;
  return c;
}

function vcHexRgb(hex, fallback) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  const h = m ? m[1] : fallback;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Verified monopo.vn flowing iridescent ribbon backdrop (NO orb!) + fine 35mm film grain. */
function drawMonopoFlowBg(ctx, W, H, opts = {}) {
  const s = opts.settings || {};
  const isWin = opts.isWin !== false;
  const hexOk = (v) => /^#[0-9a-f]{6}$/i.test(String(v || ''));
  ctx.fillStyle = '#010101';
  ctx.fillRect(0, 0, W, H);

  // Diagonal 35°–45° wide feathered silk ribbons (keep 50%+ deep #010101 void for crisp legibility)
  const amber = vcHexRgb(hexOk(s.accent) && opts.useAccent ? s.accent : '#d4a55d', 'd4a55d');
  const emerald = vcHexRgb(hexOk(s.winColour) ? s.winColour : '#7ca686', '7ca686');
  const oxblood = vcHexRgb(hexOk(s.lossColour) ? s.lossColour : '#8c3329', '8c3329');
  const slate = [40, 46, 44];

  const blob = (cx, cy, rx, ry, rotDeg, rgb, alpha) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotDeg * Math.PI) / 180);
    ctx.scale(1, ry / rx);
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`);
    gr.addColorStop(0.45, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${(alpha * 0.42).toFixed(3)})`);
    gr.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Sweep from top-right to bottom-left like molten light drifting behind monochrome editorial type
  if (isWin) {
    blob(W * 0.78, H * 0.24, W * 0.72, H * 0.34, -34, emerald, 0.42);
    blob(W * 0.56, H * 0.44, W * 0.62, H * 0.26, -38, amber, 0.36);
    blob(W * 0.26, H * 0.76, W * 0.58, H * 0.32, -32, oxblood, 0.28);
    blob(W * 0.42, H * 0.60, W * 0.48, H * 0.22, -40, slate, 0.35);
  } else {
    blob(W * 0.74, H * 0.28, W * 0.70, H * 0.34, -36, oxblood, 0.46);
    blob(W * 0.50, H * 0.50, W * 0.56, H * 0.24, -32, amber, 0.24);
    blob(W * 0.22, H * 0.74, W * 0.54, H * 0.30, -40, slate, 0.44);
  }

  // Deepen bottom edge so metadata hairlines always read effortlessly
  const fade = ctx.createLinearGradient(0, H * 0.64, 0, H);
  fade.addColorStop(0, 'rgba(1,1,1,0)');
  fade.addColorStop(1, 'rgba(1,1,1,0.68)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, H * 0.64, W, H * 0.36);

  // Subtle 35mm monochromatic film grain (kills 8-bit PNG banding)
  const tile = vcGrainTile();
  if (tile) {
    ctx.save();
    ctx.globalAlpha = 0.045;
    try { ctx.globalCompositeOperation = 'overlay'; } catch { /* keep source-over */ }
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) { ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }

  // Strict 0px editorial hairline frame
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = Math.max(1, Math.round(W / 720));
  const inset = Math.round(W * 0.036);
  ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
}

/** High-craft matte cotton gallery poster finish (`Studio Print`). */
function drawStudioPrintBg(ctx, W, H) {
  ctx.fillStyle = '#f6f5f0';
  ctx.fillRect(0, 0, W, H);
  const wash = ctx.createLinearGradient(0, 0, W, H);
  wash.addColorStop(0, 'rgba(255,255,255,0.55)');
  wash.addColorStop(1, 'rgba(218,214,205,0.28)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, W, H);
  const tile = vcGrainTile();
  if (tile) {
    ctx.save();
    ctx.globalAlpha = 0.03;
    try { ctx.globalCompositeOperation = 'multiply'; } catch { /* fallback */ }
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) { ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }
  const inset = Math.round(W * 0.036);
  ctx.strokeStyle = 'rgba(24,24,26,0.18)';
  ctx.lineWidth = Math.max(1, Math.round(W / 720));
  ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
}

/** The inks of the two studio finishes, in the shape the kit's drawings take. */
function editorialPalette(finish) {
  return finish === 'monopo'
    ? { bg: '#0a0a0a', ink: '#f7f7f5', muted: 'rgba(247,247,245,0.62)', line: 'rgba(255,255,255,0.22)', up: '#a0e0ab', down: '#ff8469', even: '#c8c8c4', tile: false }
    : { bg: '#f3f2ed', ink: '#18181a', muted: 'rgba(24,24,26,0.58)', line: 'rgba(24,24,26,0.18)', up: '#18181a', down: '#a52d25', even: '#77777a', tile: false };
}

/** Unified editorial card drawer for `Monopo Flow` (dark iridescent ribbon) & `Studio Print` (matte paper). No text
 *  goes under the card's floor (vcFloor): what no longer fits wraps, moves or is left out. */
function drawEditorialCard(canvas, payload, o) {
  const W = o.w || canvas.width || 1080;
  const H = o.h || canvas.height || 1080;
  // never resize the canvas: that wipes the scale of a 3x export or a GIF frame, and every caller has sized it
  const ctx = canvas.getContext('2d');
  const isMono = o.finish === 'monopo';
  const u = Math.min(W, H) / 100;
  const pad = Math.round(u * 8.2);
  const inset = Math.round(W * 0.036); // the hairline frame both grounds draw
  const floor = vcFloor(W);
  ctx.vcFloor = floor;
  const at = (s) => Math.max(floor, Math.round(s));
  const wide = W / H > 1.4;
  const _cf = { sans: "'TJ Inter Tight', 'TJ Inter', system-ui, sans-serif", mono: "'TJ Geist Mono', ui-monospace, monospace" };
  const sans = (w, s) => `${w} ${Math.round(s)}px ${_cf.sans}`;
  const mono = (w, s) => `${w} ${Math.round(s)}px ${_cf.mono}`;
  const fit = (txt, maxW, fn, startS, minS = floor) => {
    let s = Math.max(startS, minS); ctx.font = fn(s);
    while (s > minS && ctx.measureText(String(txt)).width > maxW) { s = Math.max(minS, s - 3); ctx.font = fn(s); }
    return s;
  };
  const ink = isMono ? '#f7f7f5' : '#18181a';
  const muted = isMono ? 'rgba(247,247,245,0.62)' : 'rgba(24,24,26,0.58)';
  const rule = isMono ? 'rgba(255,255,255,0.22)' : 'rgba(24,24,26,0.18)';
  const isWin = payload.isWin !== false;

  ctx.save();
  if (isMono) drawMonopoFlowBg(ctx, W, H, { isWin, settings: o.settings });
  else drawStudioPrintBg(ctx, W, H);

  // Top wide-tracked kicker (left) + date (right) — exact monopo.vn 0.24em uppercase feel
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const kSize = at(u * 1.9), head = pad + kSize * 1.1;
  const markW = drawBrand(ctx, pad, head, Math.round(kSize * 1.25), ink, { theme: brandThemeOf(o) });
  ctx.font = mono(500, kSize);
  ctx.fillStyle = muted;
  const name = String(payload.kicker || '').replace(/^VISION\s*·?\s*/, '').toUpperCase();
  const date = String(payload.right || '').toUpperCase();
  const dateW = date ? ctx.measureText(date).width : 0;
  const kx = pad + markW + kSize * 0.9;
  // spaced out while it fits beside the date, then closed up; when neither does, the date goes down a line
  const room = W - pad - kx - (date ? dateW + kSize : 0);
  let kicker = name ? [`·   ${name.split('').join(' ')}`, `·  ${name}`].find((t) => ctx.measureText(t).width <= room) : '';
  const dateLow = !!name && !!date && !kicker;
  if (name && !kicker) kicker = vcClip(ctx, `·  ${name}`, W - pad - kx - (dateLow || !date ? 0 : dateW + kSize));
  if (kicker) ctx.fillText(kicker, kx, head);
  if (date && !dateLow) {
    ctx.textAlign = 'right';
    ctx.fillText(vcClip(ctx, date, W - pad - kx), W - pad, head);
    ctx.textAlign = 'left';
  }

  // Signature pill badge (monopo.vn 90deg #a0e0ab -> #ffac2e -> #a52d25 gradient on dark, clean ink on print)
  const bh = Math.round(Math.max(u * 4.6, floor * 1.7)), by = Math.max(pad + u * 5.2, head + floor * 0.7);
  if (dateLow) {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(vcClip(ctx, date, (W - pad * 2) * 0.55), W - pad, by + bh / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
  if (payload.badge) {
    const around = Math.max(u * 4.4, floor * 1.6);
    ctx.font = mono(600, at(u * 1.8));
    const bTxt = vcClip(ctx, String(payload.badge).toUpperCase(), (W - pad * 2) * (dateLow ? 0.45 : 1) - around);
    const bw = ctx.measureText(bTxt).width + around;
    const bx = pad;
    if (isMono) {
      const pg = ctx.createLinearGradient(bx, by, bx + bw, by);
      pg.addColorStop(0, '#a0e0ab');
      pg.addColorStop(0.5, '#ffac2e');
      pg.addColorStop(1, '#a52d25');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 999); ctx.fill();
      ctx.fillStyle = '#010101';
    } else {
      ctx.fillStyle = '#18181a';
      ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 999); ctx.fill();
      ctx.fillStyle = '#f6f5f0';
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bTxt, bx + bw / 2, by + bh / 2 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  // Hero figure or quote statement
  const hero = String(payload.hero || '');
  const sub = String(payload.sub || '');
  const footY = H - pad;
  const midTop = Math.max(pad + u * 15.5, by + bh + u * 2);
  // on a wide card a drawing (price line, bars, calendar) takes the right half; the words and facts keep the left
  const side = wide && !payload.isQuote && !!payload.middle;
  const full = W - pad * 2, lw = side ? full * 0.42 : full;
  const labelSize = at(u * 1.6), valueSize = Math.max(Math.round(u * 3.4), Math.round(floor * 1.15));
  let facts = (payload.facts || []).slice(0, side ? 2 : 3).map(([k, v]) => [String(tx(k)).toUpperCase(), String(v)]);
  // under a drawing's column the two facts stand one above the other when half a column is too narrow for them
  const stacked = side && facts.some(([k, v]) => { ctx.font = mono(400, labelSize); const a = ctx.measureText(k).width; ctx.font = sans(400, valueSize); return Math.max(a, ctx.measureText(v).width) > lw / 2 - floor * 0.6; });
  const across = stacked ? 1 : Math.max(1, facts.length), rows = facts.length ? Math.ceil(facts.length / across) : 0;
  const rowH = floor * 1.5 + valueSize * 1.25;
  const showFoot = !wide || !!o.holder; // a short card gives the footer's line to what is above it
  const bare = footY - (showFoot ? floor * 1.6 : floor * 0.2); // where the rule stands with no facts under a drawing
  let fTop = !facts.length && payload.middle ? bare : Math.min(footY - u * 16, footY - Math.max(1, rows) * rowH - (showFoot ? floor * 1.6 : floor * 0.2));

  if (payload.isQuote) {
    const room = footY - midTop - floor * 4;
    let size = at(u * 5.4);
    // a wide card is short: a quote of one or two lines is set larger there, as long as it fits
    if (wide) for (const k of [8.4, 7]) { ctx.font = sans(300, at(u * k)); if (vcWrap(ctx, hero, W - pad * 2.6, 9).length <= Math.min(3, room / (at(u * k) * 1.26))) { size = at(u * k); break; } }
    ctx.font = sans(300, size);
    ctx.fillStyle = ink;
    // the opening mark hangs left of the words, so every line's first letter starts on one edge
    const open = hero.startsWith('“') ? '“' : '';
    const mw = open ? ctx.measureText(open).width : 0;
    const x = open ? Math.max(pad, Math.ceil(inset + mw + u * 2.4)) : pad;
    const maxW = W - x - pad;
    const lh = Math.round(Math.max(u * 6.8, size * 1.26));
    const fits = Math.max(1, Math.min(7, Math.floor(room / lh)));
    const lines = vcWrap(ctx, hero.slice(open.length), maxW, fits);
    if (open && lines.length && !lines[lines.length - 1].endsWith('”')) { // cut short: the quote is still closed
      const chars = [...lines[lines.length - 1].replace(/…$/, '')];
      while (chars.length > 1 && ctx.measureText(`${chars.join('').trimEnd()}…”`).width > maxW) chars.pop();
      lines[lines.length - 1] = `${chars.join('').trimEnd()}…”`;
    }
    const startY = Math.max(midTop + size, H * 0.46 - (lines.length * lh) / 2 + lh * 0.7);
    if (open) ctx.fillText(open, x - mw, startY);
    lines.forEach((ln, i) => ctx.fillText(ln, x, startY + i * lh));
    if (sub) {
      const by2 = at(u * 2.1);
      ctx.font = mono(400, by2);
      ctx.fillStyle = muted;
      ctx.fillText(vcClip(ctx, sub, maxW), x, startY + lines.length * lh + Math.max(u * 3, by2));
    }
  } else {
    const hs = fit(String(payload.heroFit || hero), lw, (s) => sans(300, s), Math.round(u * 17), Math.max(floor, Math.round(u * 6.5)));
    const heroY = midTop + hs * 0.9;
    const subSize = at(u * 2.8);
    ctx.font = sans(400, subSize);
    const subLines = sub ? vcWrap(ctx, sub, lw, side ? 3 : 2) : [];
    const subY = heroY + Math.max(u * 5.2, subSize * 1.5);
    const low = subLines.length ? subY + (subLines.length - 1) * subSize * 1.35 : heroY;
    const cTop = low + (subLines.length ? u * (payload.middle ? 3 : 4.8) : u * 6), gapBot = u * (wide || payload.middle ? 3 : 5.5);
    // a drawing keeps its room: the facts give way to it
    if (!side && payload.middle && fTop - gapBot - cTop < u * 22 && facts.length) { facts = []; fTop = bare; }
    const cBot = fTop - gapBot;
    const eq = payload.middle ? [] : payload.equity || [];
    const below = !side && !!payload.middle && cBot - cTop > u * 14;
    const curve = eq.length >= 2 && cBot - cTop > u * 10;
    // with nothing under them, the words stand halfway down to the facts
    const dy = below || curve ? 0 : Math.max(0, (fTop - low - u * 4) / 2);
    ctx.font = sans(300, hs);
    ctx.fillStyle = ink;
    ctx.fillText(hero, pad - u * 0.5, heroY + dy);
    ctx.font = sans(400, subSize);
    ctx.fillStyle = muted;
    subLines.forEach((ln, i) => ctx.fillText(ln, pad, subY + dy + i * subSize * 1.35));
    // `middle(ctx, box, { u, micro, pal, tone })`: the same drawing the theme's own card uses (price line, calendar),
    // in this finish's inks; without one, a plain equity curve with an end dot
    const pal = editorialPalette(o.finish);
    const k = { u, micro: floor, pal, tone: pal[isWin ? 'up' : 'down'] };
    if (side) payload.middle(ctx, { x: pad + full * 0.47, y: midTop, w: full * 0.53, h: footY - midTop }, k);
    else if (below) payload.middle(ctx, { x: pad, y: cTop, w: full, h: cBot - cTop }, k);
    if (curve) {
      const lo = Math.min(...eq), hi = Math.max(...eq), span = hi - lo || 1;
      const X = (i) => pad + (i / (eq.length - 1)) * (W - pad * 2);
      const Y = (v) => cBot - ((v - lo) / span) * (cBot - cTop);
      // Replay: the curve draws itself, the dot at its tip
      const drawn = easeInOut(Math.max(0, Math.min(1, (o.progress === undefined ? 1 : o.progress) / 0.75)));
      ctx.save();
      ctx.save();
      if (drawn < 1) { ctx.beginPath(); ctx.rect(pad - u, cTop - u, u * 2 + (W - pad * 2) * drawn, cBot - cTop + u * 2); ctx.clip(); }
      ctx.beginPath();
      eq.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
      ctx.strokeStyle = isMono ? (isWin ? '#a0e0ab' : '#ff8469') : '#18181a';
      ctx.lineWidth = Math.max(2, u * 0.45);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
      const at2 = drawn * (eq.length - 1), i0 = Math.floor(at2), i1 = Math.min(eq.length - 1, i0 + 1);
      const lx = X(at2), ly = Y(eq[i0] + (eq[i1] - eq[i0]) * (at2 - i0));
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(4, u * 0.9), 0, Math.PI * 2);
      ctx.fillStyle = isMono ? (isWin ? '#a0e0ab' : '#ff8469') : '#18181a';
      ctx.fill();
      ctx.restore();
    }
  }

  // Hairline facts footer
  ctx.fillStyle = rule;
  ctx.fillRect(pad, fTop, lw, 1.2);
  const colW = lw / across;
  facts.forEach(([k, v], i) => {
    const cx = pad + (i % across) * colW, top = fTop + Math.floor(i / across) * rowH, ly = top + floor * 1.45;
    ctx.font = mono(400, labelSize);
    ctx.fillStyle = muted;
    ctx.fillText(vcClip(ctx, k, colW - floor * 0.5), cx, ly);
    const vs = fit(v, colW - floor * 0.5, (s) => sans(400, s), valueSize);
    ctx.font = sans(400, vs);
    ctx.fillStyle = ink;
    ctx.fillText(vcClip(ctx, v, colW - floor * 0.5), cx, ly + valueSize * 1.25);
  });

  // Whisper-quiet footer attribution watermark (makes viewers ask "what journal is that?")
  if (showFoot) {
    ctx.font = mono(500, at(u * 1.55));
    ctx.fillStyle = muted;
    ctx.textAlign = 'left';
    const holder = o.holder ? vcClip(ctx, String(o.holder), lw * 0.55) : '';
    const spare = lw - (holder ? ctx.measureText(holder).width + floor : 0);
    const journal = tx('Trade journal').toUpperCase(); // the mark itself is at the top
    const spaced = journal.split('').join(' ');
    ctx.fillText(vcClip(ctx, ctx.measureText(spaced).width <= spare ? spaced : journal, spare), pad, footY);
    if (holder) {
      ctx.textAlign = 'right';
      ctx.fillText(holder, pad + lw, footY);
    }
  }
  ctx.textAlign = 'left';
  ctx.restore();
  return true;
}
