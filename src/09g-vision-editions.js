// ---------- Vision Editions: layout, dialog, and lightweight motion personalities per theme ----------
const EDITION_IDS = ['telemetry', 'editorial', 'atelier'];
const EDITION_LABELS = { telemetry: 'Telemetry', editorial: 'Editorial', atelier: 'Atelier' };
const editionOf = (themeId) => {
  const t = typeof THEMES !== 'undefined' && THEMES[themeId];
  return t && EDITION_IDS.includes(t.edition) ? t.edition : (t ? 'telemetry' : 'atelier');
};
const activeEdition = () => {
  if (typeof document === 'undefined' || !document.body || !document.body.getAttribute) return 'telemetry';
  const e = document.body.getAttribute('data-tvj-edition');
  return EDITION_IDS.includes(e) ? e : 'telemetry';
};
const edReducedMotion = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Single-line rolling value swap (adapted from warp-cards: old rises & fades, new rises from below). */
function edRollNumber(el, nextText, prevOverride) {
  if (!el) return;
  const text = String(nextText ?? '');
  const prev = prevOverride !== undefined && prevOverride !== null ? String(prevOverride) : el.getAttribute('data-ed-val');
  if (el.getAttribute('data-ed-val') === text && prevOverride === undefined) return;
  el.setAttribute('data-ed-val', text);
  if (prev === null || prev === '' || prev === text || edReducedMotion() || typeof el.createSpan !== 'function') {
    el.setText ? el.setText(text) : (el.textContent = text);
    return;
  }
  el.classList.add('tvj-ed-roll');
  el.empty ? el.empty() : (el.textContent = '');
  const oldSpan = el.createSpan({ cls: 'tvj-ed-roll-old', text: prev, attr: { 'aria-hidden': 'true' } });
  el.createSpan({ cls: 'tvj-ed-roll-new', text });
  window.setTimeout(() => { if (oldSpan && oldSpan.remove) oldSpan.remove(); }, 460);
}

/**
 * Radial theme-switch flood transition (adapted from uberdesigner's pull-cord).
 * Expands the new theme in a crisp circle from the clicked swatch when ViewTransitions are available.
 */
function edThemeFlood(originEl, updateFn) {
  if (typeof document === 'undefined' || !document.startViewTransition || edReducedMotion() || !originEl || !originEl.getBoundingClientRect) {
    return updateFn();
  }
  const rect = originEl.getBoundingClientRect();
  const x = Math.round(rect.left + rect.width / 2);
  const y = Math.round(rect.top + rect.height / 2);
  const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const h = typeof window !== 'undefined' ? window.innerHeight : 800;
  const r = Math.ceil(Math.hypot(Math.max(x, w - x), Math.max(y, h - y)));
  const root = document.documentElement;
  root.style.setProperty('--ed-flood-x', `${x}px`);
  root.style.setProperty('--ed-flood-y', `${y}px`);
  root.style.setProperty('--ed-flood-r', `${r}px`);
  root.setAttribute('data-ed-flood', '1');
  let move;
  try {
    move = document.startViewTransition(() => updateFn());
  } catch {
    root.removeAttribute('data-ed-flood');
    return updateFn();
  }
  if (move && move.ready && move.ready.catch) move.ready.catch(() => {});
  const clear = () => {
    root.removeAttribute('data-ed-flood');
    root.style.removeProperty('--ed-flood-x');
    root.style.removeProperty('--ed-flood-y');
    root.style.removeProperty('--ed-flood-r');
  };
  if (move && move.finished && move.finished.then) move.finished.then(clear, clear);
  else clear();
  return move;
}

/**
 * Parallax lifecycle hooks (kept as zero-cost cleanup hooks so Obsidian stays locked at 120fps while trading:
 * writing CSS vars to document.body.style on pointermove/scroll forced full-document style recalculations).
 */
function _edResetParallaxVars() {
  if (typeof document === 'undefined' || !document.body) return;
  const st = document.body.style;
  for (const k of ['--ed-px', '--ed-py', '--ed-scroll', '--ed-hx', '--ed-hy']) {
    if (st.getPropertyValue && st.getPropertyValue(k)) st.removeProperty(k);
  }
}
function edAttachParallax() { _edResetParallaxVars(); }
function edDetachParallax() { _edResetParallaxVars(); }

/**
 * Theme-matched uberdesigner loading screen shown while lazy-loading a theme's typeface & repainting.
 * GPU-only variants inspired by uberdesigner templates:
 * - alpha (alpha-project): italic wordmark + frosted progress track
 * - portale (portale): editorial dual-curtain shutter reveal
 * - beam (beamfall): hairline telemetry scan bar
 */
function edLoaderVariant(themeId) {
  if (themeId === 'liquidApplePro') return 'alpha';
  if (themeId === 'liquidCursor') return 'beam';
  if (themeId === 'liquidMonopo') return 'portale';
  return 'portale';
}
async function edThemeSwitchLoader(themeId, originEl, runSwitch) {
  if (typeof document === 'undefined' || !document.body || edReducedMotion()) {
    await runSwitch();
    return;
  }
  const t = typeof effectiveTheme === 'function' ? effectiveTheme(themeId, document.body.getAttribute('data-tvj-scheme') || 'auto') : (typeof THEMES !== 'undefined' ? THEMES[themeId] : null);
  const variant = edLoaderVariant(themeId);
  const old = document.querySelector('.tvj-ed-loader');
  if (old) old.remove();
  const overlay = document.createElement('div');
  overlay.className = `tvj-ed-loader is-${variant}`;
  overlay.setAttribute('aria-hidden', 'true');
  const bg = (t && t.bg) || '#000000';
  const fg = (t && t.text) || '#ffffff';
  const acc = (t && t.accent) || fg;
  overlay.style.setProperty('--ld-bg', bg);
  overlay.style.setProperty('--ld-fg', fg);
  overlay.style.setProperty('--ld-acc', acc);
  const label = (t && t.label) || 'Vision';
  const stage = document.createElement('div');
  stage.className = 'tvj-ed-loader-stage';
  if (variant === 'beam') {
    const scan = document.createElement('div');
    scan.className = 'tvj-ed-loader-beam';
    stage.appendChild(scan);
  }
  const title = document.createElement('div');
  title.className = 'tvj-ed-loader-title';
  title.textContent = label;
  stage.appendChild(title);
  if (variant === 'alpha' || variant === 'portale') {
    const bar = document.createElement('div');
    bar.className = 'tvj-ed-loader-track';
    const fill = document.createElement('div');
    fill.className = 'tvj-ed-loader-fill';
    bar.appendChild(fill);
    stage.appendChild(bar);
  }
  overlay.appendChild(stage);
  document.body.appendChild(overlay);
  const t0 = Date.now();
  // Let the loader paint for one frame before decoding fonts & rebuilding views
  await new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r)));
  try {
    await runSwitch();
  } finally {
    const elapsed = Date.now() - t0;
    const wait = Math.max(0, 260 - elapsed);
    window.setTimeout(() => {
      overlay.classList.add('is-leaving');
      window.setTimeout(() => { if (overlay.parentNode) overlay.remove(); }, 280);
    }, wait);
  }
}

/** Smooth cover slide/dip on Music track change (adapted from paper-widgets). */
function edCoverSwap(img, nextSrc) {
  if (!img || !nextSrc || img.getAttribute('src') === nextSrc) return;
  if (edReducedMotion()) { img.setAttribute('src', nextSrc); return; }
  img.classList.remove('is-ed-cover-in');
  img.classList.add('is-ed-cover-out');
  window.setTimeout(() => {
    img.setAttribute('src', nextSrc);
    img.classList.remove('is-ed-cover-out');
    void img.offsetWidth;
    img.classList.add('is-ed-cover-in');
  }, 140);
}

/**
 * Lightweight SVG session gauge tailored to each Edition (adapted from paper-widgets & umbra):
 * - telemetry: 60-tick radar ring
 * - editorial: thin single-hairline folio arc with quarter registration ticks
 * - atelier: sleek horizontal segmented bar (keeps default .tvj-ses-fill)
 */
function edSessionGauge(host, progress, edition) {
  if (!host || typeof document === 'undefined' || !document.createElementNS) return;
  const p = Math.max(0, Math.min(1, Number(progress) || 0));
  const ed = EDITION_IDS.includes(edition) ? edition : activeEdition();
  host.setAttribute('data-ed-gauge', ed);
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs = {}) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
  };
  if (ed === 'atelier') return; // keeps the sleek precision glass fill bar
  const old = host.querySelector(':scope > svg.tvj-ed-gauge');
  if (old) old.remove();

  if (ed === 'telemetry') {
    const svg = make('svg', { viewBox: '0 0 88 88', class: 'tvj-ed-gauge is-telemetry', 'aria-hidden': 'true' });
    const litCount = Math.round(p * 60);
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
      const major = i % 5 === 0;
      const r1 = major ? 31 : 34;
      const r2 = 40;
      svg.appendChild(make('line', {
        x1: (44 + Math.cos(a) * r1).toFixed(2),
        y1: (44 + Math.sin(a) * r1).toFixed(2),
        x2: (44 + Math.cos(a) * r2).toFixed(2),
        y2: (44 + Math.sin(a) * r2).toFixed(2),
        class: `tvj-ed-tick${i < litCount ? ' is-lit' : ''}${major ? ' is-major' : ''}`,
      }));
    }
    host.appendChild(svg);
    return;
  }

  if (ed === 'editorial') {
    // no viewBox: the rail is drawn in percentages, so it spans the block from edge to edge at any panel width
    const svg = make('svg', { class: 'tvj-ed-gauge is-editorial', 'aria-hidden': 'true' });
    const at = (q) => `${(q * 100).toFixed(2)}%`;
    svg.appendChild(make('line', { x1: '0%', y1: 13, x2: '100%', y2: 13, class: 'tvj-ed-rail' }));
    svg.appendChild(make('line', { x1: '0%', y1: 13, x2: at(p), y2: 13, class: 'tvj-ed-prog' }));
    for (const q of [0, 0.25, 0.5, 0.75, 1]) {
      svg.appendChild(make('line', { x1: at(q), y1: q === 0 || q === 1 ? 6 : 9, x2: at(q), y2: q === 0 || q === 1 ? 20 : 17, class: 'tvj-ed-mark' }));
    }
    svg.appendChild(make('circle', { cx: at(p), cy: 13, r: 3, class: 'tvj-ed-dot' }));
    host.appendChild(svg);
  }
}
