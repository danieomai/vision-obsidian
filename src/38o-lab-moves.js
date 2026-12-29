// ---------- Vision: the moves "by place" ----------
// A screen change pops up an opaque black panel from the pressed tab, with the screen's name in white, and retracts upward; a tab inside a screen slides its content toward the new tab under a sliding underline; a calendar day and a journal card grow into what they open (View
// Transitions); a period change draws in place. Wraps smoothly (09) once, JournalView.toggleDetail/closeDetail (23d) and
// DayReviewModal.open (22). With full motion only.
const labFits = () => lookOn() && !labStill();

/** Which way a tab's content comes from: toward the new tab's side (-24px for a lower index, 24px for a higher). */
const labSlide = (from, to) => (from < 0 || to < 0 || from === to ? 0 : to < from ? -24 : 24);
/** The underline sits at the new tab; this is its first frame, shaped like the old tab (rects relative to the row). */
const labUnderFrom = (old, now) => `translateX(${(old.left - now.left).toFixed(1)}px) scaleX(${(old.width / Math.max(1, now.width)).toFixed(4)})`;

let labDrilling = false; // a View Transition is growing a dialog out of what was pressed

// ----- By place: a screen change pops up a black panel with the screen's name from the tab that was pressed -----
let labCurtainOn = null;
let labCurtainDone = null; // the running curtain's end
let labCurtainNext = null; // a press during a curtain: the newest screen's draw, which the running curtain draws in place of the older one
const labWait = (ms) => new Promise((done) => window.setTimeout(done, ms));
/** A request with a limit: rejects when `job` has not answered in `ms`, so nothing is left waiting on it for ever. */
const labWithin = (job, ms) => Promise.race([job, labWait(ms).then(() => { throw new Error('timeout'); })]);
/** An animation's end, but never later than its length plus a margin (a hidden window may not draw frames). */
const labEnd = (anim, ms) => Promise.race([anim.finished.catch(() => {}), labWait(ms + 120)]);

/** The curtain's first frame as an inset() inside the pane: the box of the pressed tab (or a point at the pane's top middle). */
function labCurtainFrom(tab, pane) {
  const w = pane.right - pane.left, h = pane.bottom - pane.top;
  const box = tab && tab.right > tab.left && tab.bottom > tab.top ? tab : { left: pane.left + w / 2, right: pane.left + w / 2, top: pane.top, bottom: pane.top };
  const clamp = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
  return `inset(${clamp(box.top - pane.top, h)}px ${clamp(pane.right - box.right, w)}px ${clamp(pane.bottom - box.bottom, h)}px ${clamp(box.left - pane.left, w)}px)`;
}

/** TrueVision keeps its own casing in the pop-up, where every other name is in capitals. */
const labCurtainCase = (name) => (/^[\s()]*true[\s()]*vision$/i.test(name) ? 'trueVISION' : name);
function labCurtainSay(word, name) {
  word.textContent = labCurtainCase(name);
  word.classList.toggle('is-tv', word.textContent === 'trueVISION');
}

/** The name the pop-up shows: the pressed tab's (top bar or phone dock), already in the user's language; '' with no tab. */
const labCurtainName = (tab) => (tab ? (tab.getAttribute('aria-label') || tab.textContent || '') : '').replace(/\s*▾\s*$/, '').trim();

let TVJ_GOING = null; // { name, at }: where a command or a side panel is heading, said before that screen is drawn
/** The screen an open is heading to, in the user's language; '' when the bar has no name for it (the drawn screen is asked then). */
function labCurtainGoing(type, dashTab) {
  const label = type === VIEW_TYPE && (dashTab === 'analytics' || dashTab === 'calendar') ? (dashTab === 'analytics' ? 'Analytics' : 'Calendar')
    : (navScreens().find(([t]) => t === type) || [])[1];
  return label ? tx(label) : '';
}

/** The name of the screen now drawn (its marked tab, else the view's own title), for a change nothing on the bar was
 *  pressed for: a command, a side panel, a shortcut. */
function labCurtainLanded(doc) {
  const leaf = '.mod-root .workspace-leaf.mod-active';
  const name = labCurtainName(doc.querySelector(`${leaf} .tvj-nav-item.is-active`));
  if (name) return name;
  const title = doc.querySelector(`${leaf} .view-header-title`);
  return title ? title.textContent.trim() : '';
}

/** Pop up over the pane (420 ms) with the name, draw the new screen under it, hold the name a moment, then retract upward
 *  (460 ms). Always ends with the curtain removed. */
function labCurtain(update, kind) {
  if (labCurtainOn && labCurtainDone) { labCurtainNext = update; return labCurtainDone; } // the latest press wins; no second transition starts (it would abort the first)
  const done = labCurtainRun(update, kind).then(async (r) => {
    if (labCurtainNext) { const late = labCurtainNext; labCurtainNext = null; r = await labPlaceBase(late, 'still'); } // pressed after the screen was drawn: draw the newest at once
    return r;
  }).finally(() => { if (labCurtainDone === done) labCurtainDone = null; });
  labCurtainDone = done;
  return done;
}
const LAB_THEME_ENTER = {
  liquidApplePro: { frames: [{ opacity: 0, transform: 'scale(0.99) translateY(5px)' }, { opacity: 1, transform: 'none' }], opts: { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' }, tabMs: 240, tabEase: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  liquidCursor: { frames: [{ opacity: 0, transform: 'translateX(8px)' }, { opacity: 1, transform: 'none' }], opts: { duration: 160, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)', fill: 'backwards' }, tabMs: 160, tabEase: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
  liquidMonopo: { frames: [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], opts: { duration: 380, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' }, tabMs: 320, tabEase: 'cubic-bezier(0.16, 1, 0.3, 1)' },
  liquidVisionPriority: { frames: [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], opts: { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' }, tabMs: 240, tabEase: 'cubic-bezier(0.22, 1, 0.36, 1)' },
};
function labThemeScreenEnter(themeId) {
  const cfg = LAB_THEME_ENTER[themeId];
  if (!cfg || labStill()) return;
  const target = document.querySelector('.mod-root .workspace-leaf.mod-active .tvj-dashboard');
  if (target && typeof target.animate === 'function') {
    try { target.animate(cfg.frames, cfg.opts); } catch { /* ignore animation errors */ }
  }
}

/** monopo and Vision Pro Ultra Max: the old page leaves while the new one comes in, with the bar holding still (looks in styles.css, data-vt-move).
 *  A press during the move ends it at once, and a slow screen moves after a quarter of a second and fills in as it comes. */
const LAB_THEME_MOVE = { liquidMonopo: 'monopo', liquidApplePro: 'apple' };
/** The headline each theme brings in after its page: out of a mask, or into focus (uberdesigner's Mask Reveal and Focus Reveal, shortened). */
const LAB_THEME_TITLE = {
  liquidMonopo: { on: '.vb-mp-title, .tvj-lq-pagetitle', opts: { duration: 760, delay: 140, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' },
    frames: [{ transform: 'translateY(105%) rotate(3deg)', clipPath: 'inset(-12% 0 105% 0)', transformOrigin: 'left' }, { transform: 'none', clipPath: 'inset(-12% 0 -25% 0)', transformOrigin: 'left' }] },
  liquidApplePro: { on: '.rf-apple-headline, .vb-ap-prodname, .tvj-lq-pagetitle', opts: { duration: 620, delay: 40, easing: 'cubic-bezier(0.45, 0, 0.55, 1)', fill: 'backwards' },
    frames: [{ opacity: 0.15, filter: 'blur(0.2em)', transform: 'scale(1.04)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }] },
};
function labThemeTitle(theme) {
  const cfg = LAB_THEME_TITLE[theme], page = labPage();
  const title = cfg && page && [...page.querySelectorAll(cfg.on)].find((el) => el.offsetParent);
  if (title && title.animate) title.animate(cfg.frames, cfg.opts);
}
async function labThemeGo(update, theme) {
  if (theme === TL_THEME) return tlGo(update);
  const root = document.documentElement, look = LAB_THEME_MOVE[theme];
  if (!look || labStill() || !document.startViewTransition || root.dataset.tvjMove || root.dataset.vtMove || document.getElementById('tvj-intro')) {
    const now = await labPlaceBase(update, 'still');
    labThemeScreenEnter(theme);
    return now;
  }
  let drawn = Promise.resolve();
  root.style.setProperty('--vt-floor', getComputedStyle(document.body).getPropertyValue('--tvj-bg').trim() || '#000000');
  root.dataset.vtMove = look;
  const move = document.startViewTransition(() => {
    drawn = Promise.resolve().then(() => labPlaceBase(update, 'still'));
    drawn.catch(() => {});
    return Promise.race([drawn.catch(() => {}), labWait(250)]);
  });
  // the browser gives a press during the move to no one: the move ends and the press goes to what is under it
  let missed = null;
  const skip = (e) => { if (e.type === 'pointerdown' && e.target === root) missed = [e.clientX, e.clientY]; move.skipTransition(); };
  document.addEventListener('pointerdown', skip, { capture: true, once: true });
  document.addEventListener('keydown', skip, { capture: true, once: true });
  move.ready.then(() => labThemeTitle(theme), () => {});
  move.finished.catch(() => {}).then(() => {
    document.removeEventListener('pointerdown', skip, true);
    document.removeEventListener('keydown', skip, true);
    delete root.dataset.vtMove;
    const at = missed && document.elementFromPoint(missed[0], missed[1]), hit = at && at.closest('button, a, [role="button"]');
    if (hit) hit.click();
  });
  await move.updateCallbackDone.catch(() => {});
  return drawn;
}

async function labCurtainRun(update, kind) {
  const leaf = document.querySelector('.mod-root .workspace-leaf.mod-active .workspace-leaf-content');
  const rect = leaf && leaf.getBoundingClientRect();
  const activeTheme = document.body && document.body.getAttribute && document.body.getAttribute('data-tvj-theme');
  // The black Accordion curtain belongs to canonical Vision (liquidMidnight); curated themes use their own GPU page-enter transitions.
  if (activeTheme && activeTheme !== 'liquidMidnight' && activeTheme !== 'auto') {
    return labThemeGo(update, activeTheme);
  }
  if (labCurtainOn) return labPlaceBase(update, 'still'); // the previous curtain is still retracting: a cross-fade now would run over it and swallow clicks (a View Transition takes the page's hit-testing)
  if (!rect || rect.width < 40 || rect.height < 40 || !document.body.createDiv) return labPlaceBase(update, kind);
  if (document.getElementById && document.getElementById('tvj-intro')) return labPlaceBase(update, 'still'); // the intro is the only thing on screen: draw under it
  const pane = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }; // the whole window: ribbon, side panels, status bar and dock included
  const tab = typeof TVJ_PRESS !== 'undefined' && TVJ_PRESS && Date.now() - TVJ_PRESS.at < 800 && TVJ_PRESS.el && TVJ_PRESS.el.closest ? TVJ_PRESS.el.closest('.tvj-nav-item') : null;
  const from = labCurtainFrom(tab ? tab.getBoundingClientRect() : null, pane);
  const el = document.body.createDiv({ cls: 'tvj-lab-curtain', attr: { 'aria-hidden': 'true' } });
  el.style.clipPath = from; // fixed at inset 0 (CSS), so the name sits in the middle of the window
  const word = el.createDiv({ cls: 'tvj-lab-curtain-name' });
  labCurtainSay(word, labCurtainName(tab) || (TVJ_GOING && Date.now() - TVJ_GOING.at < 800 ? TVJ_GOING.name : ''));
  let t0 = performance.now();
  labCurtainOn = el;
  // glass is not re-blurred behind the curtain: tiles rising over a live backdrop-filter dropped frames
  if (document.body.classList) document.body.classList.add('tvj-curtain-on');
  let gone = false;
  const remove = () => { if (gone) return; gone = true; el.remove(); if (labCurtainOn === el) { labCurtainOn = null; if (document.body.classList) document.body.classList.remove('tvj-curtain-on'); } };
  const failsafe = window.setTimeout(remove, 1100 + 3000);
  let result, failed = null;
  try {
    word.animate({ opacity: [0, 1], transform: ['translateY(14px) scale(0.96)', 'none'] }, { duration: 340, delay: 60, easing: labEase, fill: 'backwards' });
    await labEnd(el.animate({ clipPath: [from, 'inset(0px)'] }, { duration: 420, easing: labEase, fill: 'forwards' }), 420);
    el.addClass('is-down'); el.style.removeProperty('clip-path');
    const drawn = Promise.resolve().then(() => { const now = labCurtainNext || update; labCurtainNext = null; return labPlaceBase(now, 'still'); });
    drawn.catch(() => {});
    try { result = await Promise.race([drawn, labWait(1500)]); } catch (e) { failed = e; }
    const landed = labCurtainLanded(document); // nothing pressed, or a newer press: the screen says its own name
    if (landed && labCurtainCase(landed) !== word.textContent) { labCurtainSay(word, landed); t0 = performance.now() - 250; }
    const left = 700 - (performance.now() - t0);
    if (left > 0) await labWait(left); // the name stays readable a moment
    // the name stays on the curtain as it retracts, so no frame of the move is a blank panel
    const out = el.animate({ clipPath: ['inset(0px)', 'inset(0px 0px 100% 0px)'] }, { duration: 460, easing: labEase, fill: 'forwards' });
    labEnd(out, 540).then(() => { window.clearTimeout(failsafe); remove(); });
    if (!failed) result = await drawn.catch((e) => { failed = e; });
  } catch (e) { failed = e; window.clearTimeout(failsafe); remove(); }
  if (failed) throw failed;
  return result;
}


// ----- a tab inside a screen: the row holds, the content slides, an underline travels -----
const LAB_TAB_ROWS = `.vk-tabs, .tvj-tabs, ${GLIDE_ROWS}`;
const labTabsOf = (row) => [...row.children].filter((b) => b.matches('button'));
const labRelRect = (el, row) => { const a = el.getBoundingClientRect(), b = row.getBoundingClientRect(); return { left: a.left - b.left, width: a.width }; };

async function labTab(update, kind) {
  const page = labPage();
  const press = typeof TVJ_PRESS !== 'undefined' && TVJ_PRESS && Date.now() - TVJ_PRESS.at < 1500 && TVJ_PRESS.el && TVJ_PRESS.el.closest ? TVJ_PRESS.el.closest(LAB_TAB_ROWS) : null;
  const row = page && (press ? (page.contains(press) ? press : null) : page.querySelector(LAB_TAB_ROWS));
  if (!row) return labPlaceBase(update, kind);
  const at = [...page.querySelectorAll(LAB_TAB_ROWS)].indexOf(row);
  const tabs = labTabsOf(row), from = tabs.findIndex((b) => b.classList.contains('is-active'));
  const old = from >= 0 ? labRelRect(tabs[from], row) : null;
  const out = await labPlaceBase(update, kind);
  const now = labPage(), row1 = now && [...now.querySelectorAll(LAB_TAB_ROWS)][at];
  if (!row1 || row1 === row) return out;
  const tabs1 = labTabsOf(row1), to = tabs1.findIndex((b) => b.classList.contains('is-active'));
  const side = tabs1.length === tabs.length ? labSlide(from, to) : 0;
  if (!side) return out;
  // what sits below the row (at every level up to the page) comes in from the new tab's side
  const themeCfg = LAB_THEME_ENTER[document.body && document.body.getAttribute && document.body.getAttribute('data-tvj-theme')];
  const tabMs = themeCfg ? themeCfg.tabMs : 320;
  const tabEase = themeCfg ? themeCfg.tabEase : labOut;
  for (let el = row1; el && el !== now; el = el.parentElement) {
    for (let s = el.nextElementSibling; s; s = s.nextElementSibling) {
      if (s.animate) s.animate({ opacity: [0, 1], transform: [`translateX(${side}px)`, 'none'] }, { duration: tabMs, easing: tabEase, fill: 'backwards' });
    }
  }
  // the underline starts under the old tab and slides to the new one, then fades
  row1.addClass('tvj-lab-tabrow');
  const here = labRelRect(tabs1[to], row1);
  const line = row1.createSpan({ cls: 'tvj-lab-under', attr: { 'aria-hidden': 'true' } });
  Object.assign(line.style, { left: `${here.left}px`, width: `${here.width}px` });
  line.animate({ transform: [labUnderFrom(old, here), 'none'] }, { duration: themeCfg ? Math.min(300, tabMs + 20) : 300, easing: themeCfg ? tabEase : labEase }).finished
    .then(() => line.animate({ opacity: [1, 0] }, { duration: 300, delay: 200, fill: 'forwards' }).finished)
    .then(() => line.remove(), () => line.remove());
  return out;
}

// ----- a phone: the screens stand side by side, in the order of the tab bar -----
// Phones run on light motion (no window pictures, no curtain), so a change of screen was a hard cut. Here only the page itself moves,
// with opacity and transform: the old one goes, the new one comes in from the side its tab is on.
const LAB_PHONE = { out: 80, in: 280, by: 32 };
let labPhoneMove = 0; // the newest move; an older one lets go
const labPhoneOk = () => lookOn() && onPhone() && motionLevel() === 'light' && MOTION_CHOICE !== 'light';
/** The side the new screen comes from: 1 from the right, -1 from the left, 0 when it is the same tab. A screen with no tab (opened from More) counts as More, the last one. */
function labPhoneSide(from, to, count) {
  const last = Math.max(0, count - 1), a = from < 0 ? last : from, b = to < 0 ? last : to;
  return b === a ? (to < 0 ? 1 : 0) : b > a ? 1 : -1;
}
async function labPhoneGo(update) {
  const mine = ++labPhoneMove;
  const tabs = [...document.querySelectorAll('.tvj-lq-dock .vk-dock-tab')];
  const press = typeof TVJ_PRESS !== 'undefined' && TVJ_PRESS && Date.now() - TVJ_PRESS.at < 800 && TVJ_PRESS.el && TVJ_PRESS.el.closest ? TVJ_PRESS.el.closest('.vk-dock-tab') : null;
  const side = labPhoneSide(tabs.findIndex((b) => b.classList.contains('is-on')), press ? tabs.indexOf(press) : -1, tabs.length);
  if (press && !side) return labPlaceBase(update, 'still'); // the tab you are already on
  const old = labPage();
  let gone = null;
  const free = () => { if (mine === labPhoneMove) document.body.classList.remove('tvj-phone-move'); };
  labWait(700).then(free); // a slow screen shows itself as it fills in
  try {
    if (old && old.animate) { gone = old.animate({ opacity: [1, 0] }, { duration: LAB_PHONE.out, easing: 'ease-out', fill: 'forwards' }); await labEnd(gone, LAB_PHONE.out); }
    document.body.classList.add('tvj-phone-move');
    const result = await labPlaceBase(update, 'still');
    const page = labPage();
    holdStill(page); // its parts are there at once: the slide is the entrance
    if (mine === labPhoneMove && page && page.animate) page.animate({ opacity: [0, 1], transform: [side ? `translateX(${side * LAB_PHONE.by}px)` : 'translateY(8px)', 'none'] }, { duration: LAB_PHONE.in, easing: labOut, fill: 'backwards' });
    return result;
  } finally { if (gone) gone.cancel(); free(); }
}

// ----- the one route: smoothly(update, kind) -----
const labPlaceBase = smoothly;
smoothly = function placed(update, kind = 'page') {
  if (!labFits()) return (kind === 'page' || kind === 'screen') && labPhoneOk() ? labPhoneGo(update) : labPlaceBase(update, kind);
  if (kind === 'tab') return labTab(update, kind);
  if ((kind === 'page' || kind === 'screen') && labPage()) return labCurtain(update, kind);
  return labPlaceBase(update, kind); // 'swap' and 'still' (a period or account change, a filter) draw in place
};

// ----- drill-ins: what was pressed grows into what it opens, and shrinks back -----
/** Runs `change` inside a View Transition where `from` (named for the move) turns into `to()`. The page itself does not
 *  cross-fade (the old picture stays under, the new one fades in over it fast), so glass never doubles its text. */
async function labGrow(from, change, to) {
  const root = document.documentElement;
  from.classList.add('tvj-vt-drill');
  root.setAttribute('data-tvj-lab-drill', '');
  let dest = null;
  try {
    const move = document.startViewTransition(() => {
      from.classList.remove('tvj-vt-drill');
      change();
      dest = to();
      if (dest) dest.classList.add('tvj-vt-drill');
    });
    move.ready.catch(() => {});
    await move.finished;
  } catch { /* the change itself has run; only the move is lost */ }
  from.classList.remove('tvj-vt-drill');
  if (dest) dest.classList.remove('tvj-vt-drill');
  root.removeAttribute('data-tvj-lab-drill');
}

const labDrillOk = () => labFits() && !!document.startViewTransition && !document.documentElement.dataset.tvjMove && !document.documentElement.hasAttribute('data-tvj-lab-drill');
const labInView = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth; };

// a journal card <-> the trade drawer
const labOpenDetail = JournalView.prototype.toggleDetail;
JournalView.prototype.toggleDetail = function (x) {
  const root = this.contentEl;
  const card = labDrillOk() && this.detailPath !== x.file.path && !root.querySelector(':scope > .tvj-lq-drawer-anchor')
    ? root.querySelector(`[data-tvj-path="${CSS.escape(x.file.path)}"]`) : null;
  if (!card || !labInView(card)) return labOpenDetail.call(this, x);
  return labGrow(card, () => {
    labOpenDetail.call(this, x);
    const drawer = root.querySelector(':scope > .tvj-lq-drawer-anchor .tvj-lq-drawer');
    if (drawer) drawer.addClass('is-open', 'is-still'); // open at once: the move is the slide
  }, () => {
    const drawer = root.querySelector(':scope > .tvj-lq-drawer-anchor .tvj-lq-drawer');
    window.setTimeout(() => drawer && drawer.removeClass('is-still'), 700);
    return drawer;
  });
};

const labCloseDetail = JournalView.prototype.closeDetail;
JournalView.prototype.closeDetail = function () {
  const root = this.contentEl, anchor = root.querySelector(':scope > .tvj-lq-drawer-anchor');
  const drawer = anchor && anchor.querySelector('.tvj-lq-drawer');
  const card = this.detailPath && root.querySelector(`[data-tvj-path="${CSS.escape(this.detailPath)}"]`);
  if (!drawer || !card || !labDrillOk() || !labInView(card) || !drawer.hasClass('is-open')) return labCloseDetail.call(this);
  return labGrow(drawer, () => { labCloseDetail.call(this); anchor.remove(); }, () => card);
};

// a calendar day <-> the day review
const LAB_DAY_CELLS = '.tvj-lq-cal-cell:not(.is-blank), .tvj-cal-day.tvj-pick';
const labDayOpen = DayReviewModal.prototype.open;
DayReviewModal.prototype.open = function () {
  const hit = typeof TVJ_PRESS !== 'undefined' && TVJ_PRESS && Date.now() - TVJ_PRESS.at < 1500 && TVJ_PRESS.el && TVJ_PRESS.el.closest ? TVJ_PRESS.el.closest(LAB_DAY_CELLS) : null;
  if (!hit || !hit.isConnected || !labDrillOk()) return labDayOpen.call(this);
  return labGrow(hit, () => {
    labDrilling = true;
    try { labDayOpen.call(this); } finally { labDrilling = false; }
    if (this.modalEl) { this.modalEl.addClass('tvj-no-entrance'); window.setTimeout(() => { if (this.modalEl) this.modalEl.removeClass('tvj-no-entrance'); }, 700); }
  }, () => this.modalEl);
};

// ----- symbols -----
/** A small arrow after an action that leaves Vision (it nudges up and right on hover; CSS). */
function labArrow(button) {
  if (button && button.createSpan) button.createSpan({ cls: 'tvj-lab-arrow', text: '↗', attr: { 'aria-hidden': 'true' } });
  return button;
}
