// ---------- The first view: the bottom edge of a Dashboard never lands in words ----------
// A Dashboard opens on whatever fits the pane, and panes come in every height. One block of each theme's home (FIRST_VIEW) gives or takes a few
// pixels, so what the edge would have cut in half is either all there or all below it. The same goes for the round TrueVision button and the
// status bar, which float over the page. Measured, not guessed per screen size. Nothing here runs while you scroll.

/** The block that may stretch in each theme: its selector, the properties that share the change, the least they may add up to and the most they may
 *  gain (px; `phone` has its own two, a phone's first view has little to give away, and may share it differently). */
const FIRST_VIEW = {
  liquidMidnight: { at: '.tvj-vh-hero', share: { paddingTop: 0.6, paddingBottom: 0.4 }, least: 44, most: 190, phone: [24, 104, { paddingTop: 0.35, paddingBottom: 0.65 }] },
  liquidMonopo: { at: '.rf-mono-vp', share: { minHeight: 1 }, least: 420, most: 120, phone: [420, 40], whole: '.rf-mono-scrollbadge' },
  liquidApplePro: { at: '.rf-apple-stage', share: { paddingTop: 0.5, paddingBottom: 0.5 }, least: 36, most: 190, phone: [24, 50] },
  liquidCursor: { at: '.rf-cur-hero', share: { paddingTop: 0.4, paddingBottom: 0.6 }, least: 16, most: 150, phone: [10, 60] },
  liquidTrueLab: { at: '.tl-cloud.is-hero', share: { height: 1 }, least: 190, most: 260, phone: [150, 30] },
};
const FIRST_AIR = 14, FIRST_WHOLE = 260, FIRST_PEEK = 140;

/** How many pixels the stretching block has to give so that nothing is cut at `edge` or hidden under a float: the smallest change that works, 0 when
 *  the page is already fine or nothing works. Words are {t, b, l, r, m}, blocks {t, b, m}; m is how much of the change moves them (1 below the
 *  stretching block, 0 above it). A small block shows whole or not at all, a tall one shows at least FIRST_PEEK. If no change keeps the blocks
 *  whole, keeping the words whole is enough, and then keeping them off the edge alone. */
function firstViewShift({ edge, words, blocks, floats = [], min, max }) {
  const cutsWords = (s, over = floats) => words.some((w) => {
    const t = w.t + s * w.m, b = t + w.b - w.t;
    return (t < edge + 2 && b > edge - FIRST_AIR) || over.some((f) => w.l < f.r && w.r > f.l && t < f.b && b > f.t);
  });
  const cutsBlocks = (s) => blocks.some((k) => {
    const t = k.t + s * k.m, tall = k.b - k.t;
    return t < edge - 1 && t + tall > edge && (tall <= FIRST_WHOLE || edge - t < FIRST_PEEK);
  });
  for (const good of [(s) => !cutsWords(s) && !cutsBlocks(s), (s) => !cutsWords(s), (s) => !cutsWords(s, [])]) {
    for (let d = 0; d <= Math.max(-min, max); d++) {
      if (d <= max && good(d)) return d;
      if (d && -d >= min && good(-d)) return -d;
    }
  }
  return 0;
}

/** Fits the home inside `root` to its pane: now, when the pane changes size, and when a block is added or taken away. */
function fitFirstView(root) {
  const pane = root.closest('.tvj-dashboard');
  if (!pane || !window.ResizeObserver) return;
  const doc = root.ownerDocument;
  // where a thing sits on the page, whatever its entrance is doing to it right now
  const topOf = (el) => { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };
  const fit = () => {
    const rule = FIRST_VIEW[doc.body.getAttribute('data-tvj-theme')], el = rule && root.querySelector(rule.at);
    if (!el || !pane.clientHeight || pane.scrollTop > 8) return;
    const dock = doc.body.classList.contains('is-phone') ? doc.querySelector('.tvj-lq-dock.vk-dock') : null, share = (dock && rule.phone[2]) || rule.share;
    const props = Object.keys(share), was = props.map((p) => el.style[p]);
    for (const p of props) el.style.removeProperty(p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`));
    const css = getComputedStyle(el), now = props.map((p) => parseFloat(css[p]) || 0), sum = now.reduce((a, b) => a + b, 0);
    const base = topOf(pane), box = pane.getBoundingClientRect();
    const edge = dock && dock.offsetHeight ? dock.getBoundingClientRect().top - box.top : pane.clientHeight;
    const under = topOf(el) - base + el.offsetHeight, inside = share.paddingTop || 0;
    const place = (e, air = 0) => { const t = topOf(e) - base; return { t: t - air, b: t + e.offsetHeight + air, m: air || t >= under ? 1 : el.contains(e) ? inside : 0 }; };
    const words = [], blocks = [], span = doc.createRange(), [least, most] = dock ? rule.phone : [rule.least, rule.most];
    for (const e of root.querySelectorAll('*')) {
      if (!e.offsetHeight || ![...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
      const w = place(e);
      if (w.t > edge + 400) continue;
      span.selectNodeContents(e); // the letters, not the button around them
      const r = span.getBoundingClientRect(), t = w.t + r.top - e.getBoundingClientRect().top;
      words.push({ t, b: t + r.height, m: w.m, l: r.left - box.left, r: r.right - box.left });
    }
    const home = root.querySelector(':scope > .rf-home, :scope > .tl-home') || root;
    for (const e of home.children) if (e.offsetHeight && getComputedStyle(e).position !== 'absolute') blocks.push(place(e));
    if (rule.whole) for (const e of home.querySelectorAll(rule.whole)) blocks.push(place(e, 18)); // it hangs from the bottom of the stretching block, and turns a little outside its box
    const floats = [...doc.querySelectorAll('.tvj-tv-bubble, .tvj-nav-logo, .status-bar')].filter((e) => e.offsetHeight).map((e) => e.getBoundingClientRect())
      .map((r) => ({ l: r.left - box.left - 4, r: r.right - box.left + 4, t: r.top - box.top - 4, b: r.bottom - box.top + 4 }));
    const s = firstViewShift({ edge, words, blocks, floats, min: Math.min(0, Math.round(least - sum)), max: most });
    props.forEach((p, i) => { const v = s ? `${Math.round((now[i] + s * share[p]) * 100) / 100}px` : ''; if (v || was[i]) el.style.setProperty(p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), v, v ? 'important' : ''); });
  };
  const size = new ResizeObserver(() => { if (root.isConnected) fit(); else size.disconnect(); });
  size.observe(pane);
  if (typeof MutationObserver !== 'undefined') new MutationObserver(fit).observe(root, { childList: true });
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(() => { if (root.isConnected) fit(); });
}
