// ---------- GIF export: a full-quality animated GIF encoder ----------
// GIF allows 256 colours per frame, so quality comes from how those colours are chosen and spent: every frame
// gets its own palette (median cut over a full histogram, splitting the box with the most colour error), the
// pixels are pattern (ordered, Bayer) dithered against it, and pixels that did not change since the previous frame —
// or are within a few shades of what is already on screen — are left transparent: the static text of a card never
// shimmers and costs almost nothing, and the faint flicker of a video's still parts is not stored again each frame. Written out here because a plugin ships as one file with no library to fetch.

/** Growable byte buffer the GIF stream is written into. */
class GifSink {
  constructor(size = 1 << 16) { this.buf = new Uint8Array(size); this.len = 0; }
  ensure(n) {
    if (this.len + n <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.len + n) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
  }
  byte(v) { this.ensure(1); this.buf[this.len++] = v; }
  word(v) { this.ensure(2); this.buf[this.len++] = v & 255; this.buf[this.len++] = (v >> 8) & 255; }
  bytes(a) { this.ensure(a.length); this.buf.set(a, this.len); this.len += a.length; }
  text(s) { for (let i = 0; i < s.length; i++) this.byte(s.charCodeAt(i)); }
  take() { const out = this.buf.slice(0, this.len); this.len = 0; return out; }
}

/** Up to `maxColors` palette colours for the pixels of `data` (RGBA) where `mask` is set: a 5-bit histogram,
 *  then median cut that always splits the box holding the most squared colour error, on its widest axis. */
function gifPalette(data, mask, maxColors) {
  const count = new Uint32Array(32768), sr = new Float64Array(32768), sg = new Float64Array(32768), sb = new Float64Array(32768);
  for (let p = 0, n = mask.length; p < n; p++) {
    if (!mask[p]) continue;
    const i = p * 4, r = data[i], g = data[i + 1], b = data[i + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    count[key]++; sr[key] += r; sg[key] += g; sb[key] += b;
  }
  const keys = [];
  for (let k = 0; k < 32768; k++) if (count[k]) keys.push(k);
  if (!keys.length) return [[0, 0, 0]];
  const n = keys.length, N = new Float64Array(n), C = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  keys.forEach((k, i) => { N[i] = count[k]; C[0][i] = sr[k] / count[k]; C[1][i] = sg[k] / count[k]; C[2][i] = sb[k] / count[k]; });
  const order = new Int32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  const boxOf = (s, e) => {
    let w = 0; const m = [0, 0, 0], v = [0, 0, 0];
    for (let j = s; j < e; j++) { const i = order[j]; w += N[i]; for (let a = 0; a < 3; a++) m[a] += N[i] * C[a][i]; }
    for (let a = 0; a < 3; a++) m[a] /= w;
    for (let j = s; j < e; j++) { const i = order[j]; for (let a = 0; a < 3; a++) { const d = C[a][i] - m[a]; v[a] += N[i] * d * d; } }
    return { s, e, w, m, v, err: v[0] + v[1] + v[2] };
  };
  const boxes = [boxOf(0, n)];
  while (boxes.length < maxColors) {
    let at = -1;
    for (let i = 0; i < boxes.length; i++) if (boxes[i].e - boxes[i].s > 1 && boxes[i].err > 0 && (at < 0 || boxes[i].err > boxes[at].err)) at = i;
    if (at < 0) break;
    const box = boxes[at];
    const axis = box.v[0] >= box.v[1] && box.v[0] >= box.v[2] ? 0 : box.v[1] >= box.v[2] ? 1 : 2;
    const c = C[axis];
    order.subarray(box.s, box.e).sort((x, y) => c[x] - c[y]);
    let cut = box.s + 1;
    for (let j = box.s, acc = 0; j < box.e - 1; j++) { acc += N[order[j]]; if (acc >= box.w / 2) { cut = j + 1; break; } cut = j + 1; }
    boxes.splice(at, 1, boxOf(box.s, cut), boxOf(cut, box.e));
  }
  return boxes.map((b) => [Math.round(b.m[0]), Math.round(b.m[1]), Math.round(b.m[2])]);
}

/** GIF's variable-width LZW (GIF89a appendix F) of a frame's palette indices, written as data sub-blocks. */
function gifLzw(indices, minCodeSize, sink) {
  const clearCode = 1 << minCodeSize, eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1, nextCode = eoiCode + 1;
  const dict = new Map();
  const block = new Uint8Array(255);
  let blockLen = 0, acc = 0, bits = 0;
  const put = (b) => { block[blockLen++] = b; if (blockLen === 255) { sink.byte(255); sink.bytes(block); blockLen = 0; } };
  const emit = (code) => { acc |= code << bits; bits += codeSize; while (bits >= 8) { put(acc & 255); acc >>>= 8; bits -= 8; } };
  sink.byte(minCodeSize);
  emit(clearCode);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const hit = dict.get(prefix * 256 + k);
    if (hit !== undefined) { prefix = hit; continue; }
    emit(prefix);
    if (nextCode < 4096) {
      // widen only once the code about to be claimed no longer fits, checked before claiming it: a decoder's
      // dictionary trails this one by an entry, and this is the moment it widens too (as giflib does)
      if (nextCode > (1 << codeSize) - 1 && codeSize < 12) codeSize++;
      dict.set(prefix * 256 + k, nextCode++);
    } else {
      emit(clearCode);
      dict.clear();
      nextCode = eoiCode + 1;
      codeSize = minCodeSize + 1;
    }
    prefix = k;
  }
  emit(prefix);
  emit(eoiCode);
  if (bits > 0) put(acc & 255);
  if (blockLen) { sink.byte(blockLen); sink.bytes(block.subarray(0, blockLen)); }
  sink.byte(0);
}

/** Animated GIF writer: addFrame(rgba, delayCs) per frame, then finish() for the file's bytes as chunks. */
class GifEncoder {
  constructor(width, height) {
    this.w = width; this.h = height; this.prev = null; this.chunks = []; this.sink = new GifSink();
    const s = this.sink;
    s.text('GIF89a'); s.word(width); s.word(height);
    s.byte(0x70); s.byte(0); s.byte(0); // no global table: every frame carries its own palette
    s.byte(0x21); s.byte(0xFF); s.byte(11); s.text('NETSCAPE2.0'); s.byte(3); s.byte(1); s.word(0); s.byte(0); // loop forever
  }

  addFrame(data, delayCs) {
    const { w: W, h: H, prev, shown } = this;
    const T = GIF_SAME_WITHIN;
    // which pixels changed since the last frame, and the rectangle around them: a pixel counts as unchanged when
    // its source is the same as last frame, or it is within T shades (each channel) of what is on screen now
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    const changed = new Uint8Array(W * H);
    for (let y = 0, p = 0; y < H; y++) {
      for (let x = 0; x < W; x++, p++) {
        const i = p * 4, j = p * 3;
        if (prev && prev[i] === data[i] && prev[i + 1] === data[i + 1] && prev[i + 2] === data[i + 2]) continue;
        if (shown && Math.abs(shown[j] - data[i]) <= T && Math.abs(shown[j + 1] - data[i + 1]) <= T && Math.abs(shown[j + 2] - data[i + 2]) <= T) continue;
        changed[p] = 1;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = 0; y1 = 0; } // nothing moved: one transparent pixel keeps the timing
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const rgba = new Uint8ClampedArray(w * h * 4), mask = new Uint8Array(w * h);
    let transparent = false;
    for (let y = 0; y < h; y++) {
      const p = (y0 + y) * W + x0;
      rgba.set(data.subarray(p * 4, (p + w) * 4), y * w * 4);
      mask.set(changed.subarray(p, p + w), y * w);
    }
    for (let q = 0; q < mask.length; q++) if (!mask[q]) { transparent = true; break; }
    const palette = gifPalette(rgba, mask, transparent ? 255 : 256);
    const used = palette.length + (transparent ? 1 : 0);
    const bits = Math.max(2, Math.ceil(Math.log2(used)));
    const tIndex = palette.length;
    const indices = gifDither(rgba, mask, w, h, palette, tIndex, x0, y0);

    const s = this.sink;
    s.byte(0x21); s.byte(0xF9); s.byte(4); s.byte((1 << 2) | (transparent ? 1 : 0)); s.word(delayCs); s.byte(transparent ? tIndex : 0); s.byte(0);
    s.byte(0x2C); s.word(x0); s.word(y0); s.word(w); s.word(h); s.byte(0x80 | (bits - 1));
    for (let i = 0; i < 1 << bits; i++) { const c = palette[i] || [0, 0, 0]; s.byte(c[0]); s.byte(c[1]); s.byte(c[2]); }
    gifLzw(indices, bits, s);
    this.chunks.push(s.take());
    this.prev = data;
    // what is on screen now: the colours just written, over what was there
    if (!this.shown) this.shown = new Uint8ClampedArray(W * H * 3);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const q = y * w + x;
        if (!mask[q]) continue;
        const c = palette[indices[q]], j = ((y0 + y) * W + x0 + x) * 3;
        this.shown[j] = c[0]; this.shown[j + 1] = c[1]; this.shown[j + 2] = c[2];
      }
    }
  }

  /** Bytes written so far. */
  get size() { return this.chunks.reduce((n, c) => n + c.length, 0); }

  finish() {
    this.sink.byte(0x3B);
    this.chunks.push(this.sink.take());
    return this.chunks;
  }
}

// Pattern dithering: an 8 × 8 Bayer threshold added to each pixel before it takes its nearest colour, a light
// touch of −2 … +1 per channel (as ffmpeg's bayer_scale=4). Unlike error diffusion it does not scatter noise
// through the picture, so a moving background compresses to about 40% less, and it looks the same.
const GIF_PATTERN = (() => {
  const t = new Int8Array(64);
  for (let p = 0; p < 64; p++) {
    const q = p ^ (p >> 3);
    const v = ((p & 4) >> 2) | ((q & 4) >> 1) | ((p & 2) << 1) | ((q & 2) << 2) | ((p & 1) << 4) | ((q & 1) << 5);
    t[p] = (v >> 4) - 2;
  }
  return t;
})();

/** Palette indices for the masked pixels of a frame (a `w` × `h` box at `x0`, `y0` of the whole picture), pattern
 *  dithered; unmasked pixels get `tIndex` (transparent). The pattern is laid on the whole picture, not the box, so
 *  it stays put from frame to frame and a still part never shimmers. */
function gifDither(rgba, mask, w, h, palette, tIndex, x0 = 0, y0 = 0) {
  const out = new Uint8Array(w * h);
  const cache = new Int16Array(1 << 18).fill(-1);
  const nearest = (r, g, b) => {
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    let best = cache[key];
    if (best >= 0) return best;
    let bestD = Infinity;
    for (let i = 0; i < palette.length; i++) {
      const c = palette[i], dr = c[0] - r, dg = c[1] - g, db = c[2] - b;
      const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
      if (d < bestD) { bestD = d; best = i; }
    }
    cache[key] = best;
    return best;
  };
  for (let y = 0; y < h; y++) {
    const row = ((y + y0) & 7) << 3;
    for (let x = 0; x < w; x++) {
      const q = y * w + x;
      if (!mask[q]) { out[q] = tIndex; continue; }
      const i = q * 4, d = GIF_PATTERN[row | ((x + x0) & 7)];
      const r = Math.min(255, Math.max(0, rgba[i] + d));
      const g = Math.min(255, Math.max(0, rgba[i + 1] + d));
      const b = Math.min(255, Math.max(0, rgba[i + 2] + d));
      out[q] = nearest(r, g, b);
    }
  }
  return out;
}

// Export GIF: clipSeconds() long (Settings → GIF length, 8 s unless changed) at 50 frames a second (a GIF counts time in hundredths of a second, and players slow
// anything faster than two hundredths down to ten, so 50 is the fastest that plays true), as large as it can be
// while the file stays about 10 MB (small enough to post, Discord's free upload limit). Measured on a video
// background: the frame rate hardly changes the size (50 → 20 fps saves a fifth), the picture size does, a little
// slower than its pixel count (about height^1.8). So the frame rate stays at 50 and the height is chosen per card.
const GIF_SECONDS = 8, GIF_FPS = 50;
const CLIP_LENGTHS = [3, 5, 8, 10, 15];
// a video is not held to a GIF's 10 MB, so it can run longer
const VIDEO_LENGTHS = [3, 5, 8, 10, 15, 20, 30];
/** How long an exported card GIF (`kind` 'gif') or video ('video') runs, in seconds: Settings → GIF length and
 *  Video length. A video without its own length takes the one set when the two were a single setting. */
const clipSeconds = (settings, kind = 'gif') => {
  const s = settings || {};
  if (kind === 'video') for (const v of [s.videoSeconds, s.clipSeconds]) if (VIDEO_LENGTHS.includes(Number(v))) return Number(v);
  return CLIP_LENGTHS.includes(Number(s.clipSeconds)) ? Number(s.clipSeconds) : GIF_SECONDS;
};
const GIF_TARGET = 10 * 1024 * 1024;
const GIF_HEIGHTS = [1080, 900, 720, 630, 540, 486, 432, 360];
const GIF_SAME_WITHIN = 8; // shades (of 255) a pixel may drift and still count as unchanged

/** The largest GIF size (16:9) whose estimated file stays within GIF_TARGET, from `bytes540`: the whole clip's
 *  estimated size at 960 × 540. A still card estimates small and stays at 1080p. */
function gifSizeFor(bytes540, aspect = 16 / 9) {
  const h = GIF_HEIGHTS.find((x) => bytes540 * (x / 540) ** 1.8 <= GIF_TARGET) || GIF_HEIGHTS[GIF_HEIGHTS.length - 1];
  return { w: Math.round((h * aspect) / 2) * 2, h };
}

/** The whole clip's estimated size from a trial: `first`, the first frame (drawn whole), and `changes`, what the
 *  frames after one another cost in short bursts spread over the clip — their average for every frame to come. */
function gifEstimate(first, changes, total) {
  return first + (changes.length ? changes.reduce((a, b) => a + b, 0) / changes.length : first) * (total - 1);
}

/** Where the trial's bursts start (frame numbers): five, spread over a clip of `total` frames. */
const gifBursts = (total) => [0, 1, 2, 3, 4].map((k) => Math.round((k * (total - 5)) / 4));

/** Moves a video to `t` seconds (looping past its end) and waits until that frame can be drawn. */
function seekVideo(video, t) {
  return new Promise((resolve) => {
    const length = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const target = length ? t % length : t;
    if (Math.abs(video.currentTime - target) < 0.0005 && video.readyState >= 2) { resolve(); return; }
    let timer = 0;
    const done = () => { video.removeEventListener('seeked', done); window.clearTimeout(timer); resolve(); };
    timer = window.setTimeout(done, 2000); // a video that never says it got there does not stop the export
    video.addEventListener('seeked', done);
    video.currentTime = target;
  });
}

/** A GIF drawn frame by frame rather than recorded: `source.render(sheet, t)` draws the card as it is `t` seconds
 *  into the clip onto `sheet`, a canvas scaled so the card's own 1200 × 675 drawing fills it (text stays sharp at
 *  any size). A trial of the first half second picks the size (see gifSizeFor), then every frame lands exactly
 *  1/50 s after the last, one held at a time; `source.begin()` / `source.end()` (optional) pause and resume a
 *  playing background around it. */
async function renderCardGif(source, onProgress, seconds = GIF_SECONDS) {
  const total = Math.round(seconds * GIF_FPS);
  const aspect = (source.w || CARD_W) / (source.h || CARD_H); // a card of another size (the chart card's) keeps its shape
  // draws `count` frames from frame `from` at w × h into a new encoder; returns it and each frame's size in bytes
  const encode = async (w, h, count, report, from = 0) => {
    const sheet = document.createElement('canvas');
    sheet.width = w;
    sheet.height = h;
    const ctx = sheet.getContext('2d', { willReadFrequently: true });
    const gif = new GifEncoder(w, h);
    const sizes = [];
    for (let i = 0; i < count; i++) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.setTransform(w / (source.w || CARD_W), 0, 0, h / (source.h || CARD_H), 0, 0);
      await source.render(sheet, (from + i) / GIF_FPS);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const before = gif.size;
      gif.addFrame(ctx.getImageData(0, 0, w, h).data, Math.round(100 / GIF_FPS));
      sizes.push(gif.size - before);
      if (report) report(i + 1, count);
      await new Promise((r) => window.setTimeout(r, 0)); // the app stays responsive between frames
    }
    return { gif, sizes };
  };
  if (source.begin) source.begin();
  try {
    // a trial at 960 × 540 — five bursts of five frames spread over the clip — says how busy the card is, and
    // so how large the GIF can be
    let first = 0;
    const changes = [];
    for (const start of gifBursts(total)) {
      const { sizes } = await encode(Math.round((540 * aspect) / 2) * 2, 540, 5, null, start);
      if (!first) first = sizes[0];
      changes.push(...sizes.slice(1));
    }
    const size = gifSizeFor(gifEstimate(first, changes, total), aspect);
    let { gif } = await encode(size.w, size.h, total, onProgress);
    // the trial guessed low (a background that drifts slowly all over, which short bursts hardly see): once more,
    // smaller, sized from what this one really came to
    if (gif.size > GIF_TARGET * 1.15) {
      const again = gifSizeFor(gif.size * (540 / size.h) ** 1.8, aspect);
      if (again.h < size.h) ({ gif } = await encode(again.w, again.h, total, onProgress));
    }
    return new Blob(gif.finish(), { type: 'image/gif' });
  } finally {
    if (source.end) source.end();
  }
}

/** A card that draws a video file's frames itself: the canvas is the picture. (It already has Save video.)
 *  `paint(sheet, t)` (optional) draws the card over the video's current frame, `t` seconds into a GIF: with it the
 *  GIF is drawn frame by frame, the video moved to each moment in turn and played on afterwards. */
function videoSource(canvas, video, paint, range) {
  const dur = Number.isFinite(video.duration) ? video.duration : 0;
  const start = range && Number.isFinite(range.start) ? Math.max(0, Math.min(dur, range.start)) : 0;
  const end = range && Number.isFinite(range.end) && range.end > start + 0.2 ? Math.min(dur, range.end) : dur;
  const len = end > start ? end - start : dur;
  const source = { canvas, frame: async () => canvas, length: () => len };
  if (paint) {
    let playing = false;
    source.begin = () => { playing = !video.paused; video.pause(); };
    source.render = async (sheet, t) => { await seekVideo(video, start + t); paint(sheet, t); };
    source.end = () => { if (playing && canvas.isConnected) video.play().catch(() => {}); };
  }
  return source;
}

/** "Export video" under a card whose numbers count up but whose background stands still: clipSeconds() of the
 *  canvas, recorded from the start of the count. */
function addCountVideoButton(plugin, actions, title, canvas, ctl) {
  const button = actions.createEl('button', { text: 'Export video' });
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    if (ctl) ctl.replay();
    const notice = new Notice(tx('Recording the video…'), 0);
    try {
      // the card on screen already hides its amounts when Hide P&L is on: the video is that card, as it plays
      const { blob, ext } = await recordCanvasVideo(canvas, clipSeconds(plugin.settings, 'video'));
      const name = typeof title === 'function' ? title() : title;
      const saved = await plugin.saveClip(blob, name, ext);
      if (saved) notify(`Saved: ${saved}`);
    } catch (error) {
      console.error('TrueVision Journal: card export failed', error);
      notify('This device cannot record a video of the card.');
    } finally {
      notice.hide();
      if (button.isConnected) button.disabled = false;
    }
  });
}

/** Tilts a card in 3D after the mouse: it leans towards the pointer, a light glare follows it and the shadow
 *  falls the other way; it settles back flat when the mouse leaves. A finger scrolls the page instead, so touch
 *  leaves the card flat, and so does "reduce motion". */
function addCardTilt(card, max = 10) {
  if (motionLevel() !== 'full') return;
  card.addClass('tvj-tilt');
  card.createDiv({ cls: 'tvj-tilt-glare' });
  let frame = 0, at = null;
  const apply = () => {
    frame = 0;
    if (!at) return;
    const rx = (0.5 - at.y) * max * 2, ry = (at.x - 0.5) * max * 2;
    card.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg) scale(1.02)`;
    card.style.boxShadow = `${-ry * 1.4}px ${rx * 1.4 + 24}px 48px -14px rgba(0,0,0,.65)`;
    card.style.setProperty('--tvj-gx', `${at.x * 100}%`);
    card.style.setProperty('--tvj-gy', `${at.y * 100}%`);
  };
  let r = null; // the card's place, measured once as the pointer comes in (not on every move)
  card.addEventListener('pointerenter', () => { r = card.getBoundingClientRect(); });
  card.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!r) r = card.getBoundingClientRect();
    at = { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
    card.addClass('is-leaning'); card.removeClass('is-settling');
    if (!frame) frame = window.requestAnimationFrame(apply);
  });
  card.addEventListener('pointerleave', () => {
    at = null;
    r = null;
    card.addClass('is-settling'); card.removeClass('is-leaning');
    card.style.removeProperty('transform');
    card.style.removeProperty('box-shadow');
  });
}

/** Whether an address is TikTok's (a video page, or one of its short share links). */
function isTikTok(link) {
  return /^https?:\/\/([a-z0-9-]+\.)?tiktok\.com\//i.test(String(link || '').trim());
}
/** A TikTok link without what the Share button adds: { id, address } with the video's own plain address, or null
 *  when the link does not name a video (a short share link has to be opened to learn that). */
function tiktokAddress(link) {
  const m = String(link || '').trim().match(/tiktok\.com\/(@[\w.-]*)\/(video|photo)\/(\d+)/i) || null;
  if (m) return { id: m[3], address: `https://www.tiktok.com/${m[1]}/${m[2]}/${m[3]}` };
  const old = String(link || '').match(/tiktok\.com\/v\/(\d+)/i) || String(link || '').match(/tiktok\.com\/(?:embed|player)\/(?:v\d\/)?(\d+)/i);
  return old ? { id: old[1], address: `https://www.tiktok.com/@/video/${old[1]}` } : null;
}
/** Whether a link is one of Instagram's share links (instagram.com/share/reel/…): it only leads to the post, and
 *  yt-dlp cannot read it, so it is followed to the post's own address first (see followInstagramShare). */
function isInstagramShare(link) {
  return /^https?:\/\/(www\.)?instagram\.com\/share\//i.test(String(link || '').trim());
}
/** The Instagram post an address or a page names, as its plain address ('https://www.instagram.com/reel/<id>/');
 *  '' when it names none. A login page's ?next=/reel/<id>/ counts, and /reels/ is read as /reel/. */
function instagramPost(text) {
  let s = String(text || '');
  try { s = decodeURIComponent(s); } catch { /* kept as it is */ }
  const m = s.replace(/\\\//g, '/').match(/instagram\.com\/(?:[\w.]+\/)?(reels?|p|tv)\/([\w-]{5,})/i) || s.match(/^\/(reels?|p|tv)\/([\w-]{5,})/i);
  return m ? `https://www.instagram.com/${m[1].toLowerCase() === 'reels' ? 'reel' : m[1].toLowerCase()}/${m[2]}/` : '';
}


// Review questions: each answer can lead to a different next question.
const LOSS_REVIEW = [
  { id: 'plan', question: 'Was this trade in your pre-session plan?', options: [{ label: 'Yes', next: 'level' }, { label: 'No', next: 'why-unplanned' }] },
  { id: 'why-unplanned', question: 'What pulled you into an unplanned trade?', options: [{ label: 'FOMO', next: 'next' }, { label: 'Revenge / making it back', next: 'next' }, { label: 'Boredom', next: 'next' }, { label: 'Misread the level', next: 'next' }] },
  { id: 'level', question: 'Was it at a mapped level (GEX wall, HVN, LVN, ledge)?', options: [{ label: 'Yes', next: 'flow' }, { label: 'No, mid-range', next: 'why-early' }] },
  { id: 'flow', question: 'Did the order flow confirm it (big trades, absorption, delta)?', options: [{ label: 'Yes', next: 'options' }, { label: 'No, I entered before it showed', next: 'why-early' }, { label: 'It showed against me', next: 'next' }] },
  { id: 'options', question: 'Was options flow (GEX / DEX) on your side?', options: [{ label: 'Yes', next: 'stop' }, { label: 'No, I ignored it', next: 'next' }, { label: 'Mixed', next: 'stop' }] },
  { id: 'why-early', question: 'Why did you enter early?', options: [{ label: 'Fear of missing it', next: 'next' }, { label: 'Overconfidence', next: 'next' }, { label: 'Signal is not clearly defined', next: 'next' }] },
  { id: 'stop', question: 'Did you keep the stop where you planned it?', options: [{ label: 'Yes — a loss by the rules', next: 'next' }, { label: 'No, I moved it', next: 'next' }] },
  { id: 'next', question: 'What will you do differently next time?' },
];
const WIN_REVIEW = [
  { id: 'plan', question: 'Was this trade in your pre-session plan?', options: [{ label: 'Yes', next: 'flow' }, { label: 'No — a lucky win', next: 'lucky' }] },
  { id: 'lucky', question: 'Repeated 10 times, would this trade make money?', options: [{ label: 'Yes', next: 'repeat' }, { label: 'No', next: 'repeat' }, { label: 'Not sure', next: 'repeat' }] },
  { id: 'flow', question: 'What confirmed it?', options: [{ label: 'Big trades / absorption at the level', next: 'exit' }, { label: 'Options flow (GEX / DEX)', next: 'exit' }, { label: 'Volume profile (HVN / LVN / ledge)', next: 'exit' }, { label: 'Nothing, I guessed', next: 'lucky' }] },
  { id: 'exit', question: 'How did you exit?', options: [{ label: 'At the next level', next: 'repeat' }, { label: 'Early, out of fear', next: 'repeat' }, { label: 'Held beyond the plan', next: 'repeat' }] },
  { id: 'repeat', question: 'What about this trade is worth repeating?' },
];
const stepsFor = (pnl) => (pnl >= 0 ? WIN_REVIEW : LOSS_REVIEW);

/** Replaces (or appends) the "## Review" section of a note body. */
function withReviewSection(note, answers) { return keepLineEnds(note, (content) => reviewInto(content, answers)); }
function reviewInto(content, answers) {
  const section = ['## Review', ...answers.map((a) => noteText(`- **${a.question}** ${a.answer}`))].join('\n');
  const stripped = content.replace(/\n## Review\n[\s\S]*?(?=\n## |$)/, '').replace(/\s+$/, '');
  return `${stripped}\n\n${section}\n`;
}

