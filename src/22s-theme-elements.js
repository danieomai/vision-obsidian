// ---------------------------------------------------------------------------
// Elements that belong to one theme only, each measured on the site the theme comes from:
//   Vision Pro Ultra Max (apple.com)  a menu that unfolds under the bar, and a Highlights gallery that plays itself
//   Cursor (cursor.com)               compact dropdowns, a task window that works through your trades, file tabs
//   monopo (monopo.vn)                a dot that trails the pointer and opens over things you can press
// Base Vision has none of these.
// ---------------------------------------------------------------------------

const NAV_MENU_SCREENS = ['Dashboard', 'Journal', 'Analytics'];
const NAV_MENU_THEMES = { liquidApplePro: 'apple', liquidCursor: 'cursor' };

function themeStill() {
  return !!((typeof edReducedMotion === 'function' && edReducedMotion())
    || (typeof document !== 'undefined' && document.body && document.body.classList && document.body.classList.contains('tvj-motion-still')));
}

/** What each screen's menu holds: places first, then things to do. Every line is a real shortcut. */
function navMenuItems(plugin, screen) {
  const app = plugin.app;
  const once = (key, make) => () => plugin.openOnce(key, make);
  const today = isoDay(new Date());
  if (screen === 'Dashboard') {
    return [
      [tx('Overview'), () => plugin.openDashboardTab('overview')],
      [tx('Calendar'), () => plugin.openDashboardTab('calendar')],
      [tx('Session'), () => plugin.openTodayPanel()],
      [tx('Start pre-market plan'), once('plan', () => new DayReviewModal(app, plugin, today, plugin.todayScope(), 'plan')), true],
      [tx('New trade'), once('new-trade', () => new NewTradeModal(app, plugin)), true],
    ];
  }
  if (screen === 'Journal') {
    const waiting = plugin.getTrades(null, true).filter((x) => !x.trade.reviewed).length;
    return [
      [labSay('All trades', 'Tất cả lệnh'), () => plugin.openView(JOURNAL_VIEW_TYPE)],
      [tx('New trade'), once('new-trade', () => new NewTradeModal(app, plugin))],
      ...(waiting ? [[`${tx('Review them')} (${waiting})`, once('review-trade', () => new PendingTradeSuggest(app, plugin)), true]] : []),
      [tx('Import trades'), once('import', () => new ImportCsvModal(app, plugin)), true],
    ];
  }
  if (screen === 'Analytics') {
    return [
      [labSay('All numbers', 'Mọi con số'), () => plugin.openDashboardTab('analytics')],
      [tx('Calendar'), () => plugin.openDashboardTab('calendar')],
      [tx('Month card'), once('month-card', () => new MonthCardModal(app, plugin)), true],
      [labSay('Share trade', 'Chia sẻ lệnh'), () => shareTradeNow(plugin), true],
    ];
  }
  return [];
}

/** Hover menus on the bar. The bar outlives screens and theme changes, so the theme is read when the pointer arrives. */
function attachNavMenus(plugin, nav) {
  if (!nav || !nav.addEventListener || !nav.ownerDocument || !nav.querySelectorAll) return;
  let panel = null, curtain = null, openFor = null, timer = 0, chosen = 0;
  const doc = () => nav.ownerDocument;
  const kind = () => (doc().body && !doc().body.classList.contains('is-phone') ? NAV_MENU_THEMES[doc().body.getAttribute('data-tvj-theme')] : null);
  const wait = (fn, ms) => { window.clearTimeout(timer); timer = window.setTimeout(fn, ms); };
  const onKey = (e) => {
    if (!panel) return;
    if (e.key === 'Escape') { const from = openFor; e.preventDefault(); e.stopPropagation(); close(); if (from) from.focus(); return; }
    const rows = [...panel.querySelectorAll('button')], at = rows.indexOf(doc().activeElement);
    if (at < 0 || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    rows[(at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length].focus();
  };
  const onAway = (e) => { if (panel && !panel.contains(e.target) && !nav.contains(e.target)) close(); };
  const onScroll = (e) => { if (panel && !panel.contains(e.target)) close(); };
  function close() {
    window.clearTimeout(timer);
    if (openFor) { openFor.classList.remove('is-menu'); openFor.setAttribute('aria-expanded', 'false'); }
    openFor = null;
    if (!panel) return;
    const gone = [panel, curtain].filter(Boolean);
    panel = curtain = null;
    const d = doc();
    d.removeEventListener('keydown', onKey, true);
    d.removeEventListener('pointerdown', onAway, true);
    d.removeEventListener('scroll', onScroll, true);
    for (const el of gone) { el.classList.remove('is-open'); el.classList.add('is-closing'); }
    window.setTimeout(() => gone.forEach((el) => el.remove()), themeStill() ? 0 : 260);
  }
  function open(button, focus) {
    const look = kind(), items = look && nav.isConnected ? navMenuItems(plugin, button.tvjScreen) : [];
    if (!items.length) { close(); return; }
    if (openFor === button && panel) { if (focus) panel.querySelector('button').focus(); return; }
    const d = doc(), fresh = !panel;
    if (openFor) { openFor.classList.remove('is-menu'); openFor.setAttribute('aria-expanded', 'false'); }
    openFor = button;
    button.classList.add('is-menu');
    button.setAttribute('aria-expanded', 'true');
    const head = (nav.closest('.tvj-head') || nav).getBoundingClientRect();
    const pane = (nav.closest('.view-content') || nav).getBoundingClientRect();
    if (fresh) {
      if (look === 'apple') {
        curtain = d.body.createDiv({ cls: 'vt-curtain', attr: { 'aria-hidden': 'true' } });
        Object.assign(curtain.style, { left: `${pane.left}px`, top: `${head.bottom}px`, width: `${pane.width}px`, height: `${Math.max(0, pane.bottom - head.bottom)}px` });
      }
      panel = d.body.createDiv({ cls: `vt-menu is-${look}` });
      panel.addEventListener('pointerenter', () => window.clearTimeout(timer));
      panel.addEventListener('pointerleave', () => wait(close, 160));
      d.addEventListener('keydown', onKey, true);
      d.addEventListener('pointerdown', onAway, true);
      d.addEventListener('scroll', onScroll, true);
    }
    panel.empty();
    const inner = panel.createDiv({ cls: 'vt-menu-in' });
    const groups = look === 'apple' ? [[labSay('Explore', 'Khám phá'), items.filter((x) => !x[2])], [labSay('Quick actions', 'Làm nhanh'), items.filter((x) => x[2])]] : [[null, items]];
    let n = 0;
    for (const [title, rows] of groups) {
      if (!rows.length) continue;
      const col = inner.createDiv({ cls: 'vt-menu-col' });
      if (title) col.createDiv({ cls: 'vt-menu-k', text: title });
      for (const [label, run] of rows) {
        const row = col.createEl('button', { cls: 'vt-menu-row', text: label, attr: { type: 'button', style: `--i:${n}` } });
        n += 1;
        row.addEventListener('click', () => { close(); run(); });
      }
    }
    if (look === 'apple') Object.assign(panel.style, { left: `${head.left}px`, top: `${head.bottom}px`, width: `${head.width}px` });
    else {
      const b = button.getBoundingClientRect();
      const left = Math.max(pane.left + 8, Math.min(b.left - 6, pane.right - panel.offsetWidth - 8));
      Object.assign(panel.style, { left: `${left}px`, top: `${Math.max(b.bottom, head.bottom - 6)}px` });
    }
    if (look === 'apple') panel.style.height = `${inner.offsetHeight}px`;
    if (fresh) { void panel.offsetHeight; panel.classList.add('is-open'); if (curtain) curtain.classList.add('is-open'); }
    if (focus) panel.querySelector('button').focus();
  }
  for (const button of nav.querySelectorAll('.tvj-nav-item[data-key]')) {
    if (!NAV_MENU_SCREENS.includes(button.tvjScreen)) { button.addEventListener('pointerenter', () => { if (panel) wait(close, 40); }); continue; }
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch' || !kind() || Date.now() - chosen < 900) return; // the bar moves into the new screen under a still pointer: that is not pointing at it again
      wait(() => open(button), panel ? 40 : kind() === 'apple' ? 130 : 60); // passing over the bar opens nothing
    });
    button.addEventListener('pointerleave', () => { if (kind() || panel) wait(close, 160); });
    button.addEventListener('click', () => { chosen = Date.now(); close(); });
    button.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && kind()) { e.preventDefault(); open(button, true); } });
  }
}

/** apple.com "Get the highlights": one card at a time, a pill that fills while it plays, and a pause button.
 *  The filling pill is the clock itself: when its animation ends, the next card comes. slides: [{ k, line, v, bars: [[label, share, value]] }] */
function appleHighlights(parent, view, slides) {
  const box = parent.createDiv({ cls: 'vt-hl' });
  box.createDiv({ cls: 'vt-hl-title', text: tx('Highlights') });
  const track = box.createDiv({ cls: 'vt-hl-track', attr: { tabindex: '0', role: 'group', 'aria-label': tx('Highlights') } });
  const cards = slides.map((sl) => {
    const card = track.createDiv({ cls: 'vt-hl-card' });
    const words = card.createDiv({ cls: 'vt-hl-words' });
    const p = words.createDiv({ cls: 'vt-hl-line' });
    p.createSpan({ cls: 'vt-hl-k', text: `${sl.k}. ` });
    p.createSpan({ cls: 'tvj-lq-money', text: sl.line });
    words.createDiv({ cls: 'vt-hl-v tvj-lq-money', text: sl.v });
    const bars = card.createDiv({ cls: 'vt-hl-bars' });
    for (const [label, share, value] of sl.bars) {
      const row = bars.createDiv({ cls: 'vt-hl-bar' });
      row.createSpan({ text: label });
      row.createSpan({ cls: 'tvj-lq-money', text: value });
      row.createDiv({ cls: 'vt-hl-rail' }).createDiv({ cls: 'vt-hl-fill', attr: { style: `--w:${Math.max(0.02, Math.min(1, share || 0)).toFixed(3)}` } });
    }
    return card;
  });
  const bar = box.createDiv({ cls: 'vt-hl-ctl' });
  const dots = bar.createDiv({ cls: 'vt-hl-dots' });
  const dotEls = slides.map((sl, i) => {
    const b = dots.createEl('button', { cls: 'vt-hl-dot', attr: { type: 'button', 'aria-label': sl.k } });
    const fill = b.createSpan({ cls: 'vt-hl-pip' }).createSpan({ cls: 'vt-hl-prog' });
    fill.addEventListener('animationend', () => { if (i === at) go((i + 1) % slides.length); });
    b.addEventListener('click', () => go(i));
    return b;
  });
  const play = bar.createEl('button', { cls: 'vt-hl-play', attr: { type: 'button' } });
  let at = -1, playing = !themeStill() && !view._hlPaused, moving = 0;
  const first = Math.min(slides.length - 1, view._hlAt || 0); // a redraw keeps the card you were on
  const setPlay = (on) => {
    playing = on;
    box.classList.toggle('is-playing', on);
    play.empty();
    setIcon(play, on ? 'pause' : 'play');
    play.setAttribute('aria-label', tx(on ? 'Pause' : 'Play'));
  };
  const mark = (i) => {
    if (i === at) return;
    at = i; view._hlAt = i;
    cards.forEach((c, k) => c.classList.toggle('is-on', k === i));
    dotEls.forEach((d, k) => { d.classList.toggle('is-on', k === i); d.setAttribute('aria-current', String(k === i)); });
  };
  const go = (i) => {
    moving = Date.now() + 900; // the glide passes other cards on its way: they are not chosen
    mark(i);
    track.scrollTo({ left: cards[i].offsetLeft - cards[0].offsetLeft, behavior: themeStill() ? 'auto' : 'smooth' });
  };
  play.addEventListener('click', () => { setPlay(!playing); view._hlPaused = !playing; });
  track.addEventListener('scroll', () => {
    if (Date.now() < moving) return;
    const x = track.scrollLeft + cards[0].offsetLeft;
    mark(cards.reduce((best, c, i) => (Math.abs(c.offsetLeft - x) < Math.abs(cards[best].offsetLeft - x) ? i : best), 0));
  }, { passive: true });
  track.addEventListener('pointerdown', () => { moving = 0; if (playing) { setPlay(false); view._hlPaused = true; } }); // a hand on the gallery stops it, as on the site
  track.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (step) { e.preventDefault(); go(Math.max(0, Math.min(slides.length - 1, at + step))); }
  });
  if (typeof IntersectionObserver !== 'undefined') {
    let placed = false;
    const io = new IntersectionObserver((seen) => { if (!box.isConnected) { io.disconnect(); return; } if (first && !placed) { moving = Date.now() + 300; track.scrollLeft = cards[first].offsetLeft - cards[0].offsetLeft; } placed = true; box.classList.toggle('is-seen', !!seen[seen.length - 1].isIntersecting); }, { threshold: 0.4 });
    io.observe(box);
  } else box.classList.add('is-seen');
  setPlay(playing);
  mark(first);
  return box;
}

/** cursor.com's desktop window: tasks at the left, the one that is running writes its lines at the right, then the next one starts.
 *  tasks: [{ name, steps: [[verb, detail]], result, tone, link, run }] */
function cursorTasks(parent, view, tasks) {
  const box = parent.createDiv({ cls: 'vt-task' });
  const bar = box.createDiv({ cls: 'vt-task-bar' });
  const dots = bar.createDiv({ cls: 'rf-cur-dots', attr: { 'aria-hidden': 'true' } });
  dots.createSpan(); dots.createSpan(); dots.createSpan();
  brandMark(bar);
  const body = box.createDiv({ cls: 'vt-task-body' });
  const list = body.createDiv({ cls: 'vt-task-list' });
  const logs = body.createDiv({ cls: 'vt-task-logs' });
  const still = themeStill();
  const done = view._cursorDone || (view._cursorDone = new Set()); // a redraw does not run finished tasks again
  let at = Math.min(tasks.length - 1, Math.max(0, view._cursorTask || 0)), step = 0, hold = false, rest = 0;
  const rows = tasks.map((t, i) => {
    const b = list.createEl('button', { cls: 'vt-task-row', attr: { type: 'button' } });
    b.createSpan({ cls: 'vt-task-dot', attr: { 'aria-hidden': 'true' } });
    const w = b.createSpan({ cls: 'vt-task-words' });
    w.createSpan({ cls: 'vt-task-name', text: t.name });
    w.createSpan({ cls: 'vt-task-sub tvj-lq-money' });
    b.addEventListener('click', () => { rest = 0; pick(i, true); });
    return b;
  });
  // every log is laid out from the start in the same cell, so the window never changes height while it writes
  const panes = tasks.map((t) => {
    const p = logs.createDiv({ cls: 'vt-task-log' });
    const ask = p.createDiv({ cls: 'vt-task-ask', attr: { 'aria-label': t.name } });
    [...t.name].forEach((c, k) => ask.createSpan({ cls: 'vt-task-char', text: c, attr: { 'aria-hidden': 'true', style: `--c:${k}` } }));
    ask.createSpan({ cls: 'vt-task-caret', attr: { 'aria-hidden': 'true' } });
    for (const [verb, detail] of t.steps) {
      const l = p.createDiv({ cls: 'vt-task-line' });
      l.createSpan({ text: `${verb} ` });
      l.createSpan({ cls: 'vt-task-detail tvj-lq-money', text: detail });
    }
    p.createDiv({ cls: `vt-task-line vt-task-out tvj-lq-money ${t.tone || ''}`, text: t.result, attr: t.tip || {} });
    const link = p.createEl('button', { cls: 'vt-task-line vt-task-link', text: `${t.link} →`, attr: { type: 'button' } });
    link.addEventListener('click', t.run);
    return p;
  });
  const lines = (i) => [...panes[i].querySelectorAll('.vt-task-line')];
  const paint = () => {
    rows.forEach((r, i) => {
      const ready = done.has(tasks[i].name), on = i === at;
      r.classList.toggle('is-on', on);
      r.classList.toggle('is-done', ready);
      r.classList.toggle('is-busy', on && !ready);
      r.setAttribute('aria-pressed', String(on));
      r.querySelector('.vt-task-sub').textContent = ready ? tasks[i].short : on ? labSay('Working', 'Đang chạy') : labSay('Queued', 'Đang chờ');
    });
    panes.forEach((p, i) => { p.classList.toggle('is-on', i === at); p.toggleAttribute('inert', i !== at); });
    lines(at).forEach((l, k) => l.classList.toggle('is-in', k < step));
  };
  function pick(i) {
    at = i; view._cursorTask = i;
    const all = lines(i).length;
    const ready = still || done.has(tasks[i].name);
    if (ready) done.add(tasks[i].name);
    step = ready ? all : -1; // the task is typed first, then the lines come
    panes.forEach((el, k) => el.classList.toggle('is-typing', k === i && !ready));
    paint();
  }
  if (still) tasks.forEach((t) => done.add(t.name));
  pick(at);
  box.addEventListener('pointerenter', () => { hold = true; });
  box.addEventListener('pointerleave', () => { hold = false; });
  box.addEventListener('focusin', () => { hold = true; });
  box.addEventListener('focusout', () => { hold = false; });
  if (still) return box;
  const timer = window.setInterval(() => {
    if (!box.isConnected) { window.clearInterval(timer); return; }
    if (document.hidden || !box.offsetParent) return;
    if (step < lines(at).length) {
      step += 1;
      if (step === lines(at).length) { done.add(tasks[at].name); panes[at].classList.remove('is-typing'); rest = 0; }
      paint();
    } else if (!hold && ++rest >= 9) { rest = 0; pick((at + 1) % tasks.length); } // reads for about five seconds, waits while you are on it
  }, 560);
  if (view && typeof view.register === 'function') view.register(() => window.clearInterval(timer));
  return box;
}

/** The four jobs in the task window, from the trades on screen. */
function cursorTaskList({ trades, week, weekW, weekL, waiting, s, ddSummary, ddTip = {}, cash, open }) {
  const count = (n) => `${n} ${tx(n === 1 ? 'trade' : 'trades')}`;
  const rules = rulesKeptStats(trades);
  const sums = new Map();
  for (const t of trades) for (const name of (t.setups && t.setups.length ? t.setups : [])) { const g = sums.get(name) || { n: 0, sum: 0 }; g.n += 1; g.sum += netPnl(t); sums.set(name, g); }
  const best = [...sums].sort((a, b) => b[1].sum - a[1].sum)[0];
  const read = labSay('Read', 'Đọc'), compared = labSay('Compared', 'So sánh'), checked = labSay('Checked', 'Kiểm tra'), found = labSay('Found', 'Thấy');
  const tone = (n) => (n > 0 ? 'is-up' : n < 0 ? 'is-down' : '');
  const out = [];
  if (best) {
    out.push({
      name: labSay('Find my best setup', 'Tìm setup tốt nhất'), short: best[0],
      steps: [[read, count(trades.length)], [compared, `${sums.size} setup${LANG === 'vi' || sums.size === 1 ? '' : 's'}`], [found, `${best[0]}, ${count(best[1].n)}`]],
      result: cash(best[1].sum), tone: tone(best[1].sum), link: tx('Open Analytics'), run: open.analytics,
    });
  }
  if (rules.total) {
    out.push({
      name: labSay('Check my rules', 'Kiểm tra kỷ luật'), short: `${rules.pct}%`,
      steps: [[read, count(trades.length)], [checked, `${rules.total} ${labSay('rules', 'quy tắc')}`], [found, `${rules.total - rules.kept} ${labSay('broken', 'lần phá')}`]],
      result: `${tx('Rules kept')} ${rules.pct}%`, link: tx('Open Analytics'), run: open.analytics,
    });
  }
  out.push({
    name: labSay('Sum up the last 7 days', 'Tổng kết 7 ngày qua'), short: cash(week),
    steps: [[read, count(weekW + weekL)], [found, `${weekW} ${tx('won')}, ${weekL} ${tx('lost')}`], [checked, `${waiting} ${tx('to review').toLowerCase()}`]],
    result: cash(week), tone: tone(week), link: waiting ? tx('Review them') : tx('Open journal'), run: waiting ? open.review : open.journal,
  });
  out.push({
    name: labSay('Measure my drawdown', 'Đo mức sụt giảm'), short: s.maxDrawdown ? cash(-s.maxDrawdown) : '—',
    steps: [[read, count(trades.length)], [found, `${tx('Max drawdown')} ${s.maxDrawdown ? cash(-s.maxDrawdown) : '—'}`], [checked, labSay('account limits', 'giới hạn tài khoản')]],
    result: ddSummary, tip: ddTip, link: tx('Accounts'), run: open.accounts,
  });
  return out;
}

/** monopo: a small dot trails the pointer and opens into a ring over anything you can press. The real pointer stays.
 *  One dot per window while a Vision screen shows in monopo, started with the screens' own bar. It hangs on <body> in window pixels,
 *  so no page rule or scroll moves it off the pointer's tip. */
const MONO_DOTS = new Map(); // a window's document → its dot's off()
function monopoPointer(area) {
  const doc = area && area.ownerDocument;
  if (!doc || !doc.body || !doc.body.getAttribute || doc.body.getAttribute('data-tvj-theme') !== 'liquidMonopo' || MONO_DOTS.has(doc)) return; // a page drawn again: the same dot goes on
  if (themeStill() || doc.body.classList.contains('is-mobile') || !window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const dot = doc.body.createDiv({ cls: 'vt-dot', attr: { 'aria-hidden': 'true' } });
  let x = 0, y = 0, tx0 = 0, ty0 = 0, raf = 0, on = false;
  const next = () => { raf = window.requestAnimationFrame(tick); };
  const tick = () => {
    raf = 0;
    x += (tx0 - x) * 0.18; y += (ty0 - y) * 0.18;
    const there = Math.abs(tx0 - x) + Math.abs(ty0 - y) <= 0.3; // stops once it has caught up, exactly on the tip
    if (there) { x = tx0; y = ty0; }
    dot.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    if (!there) next();
  };
  const hide = () => { on = false; dot.classList.remove('is-on'); };
  const move = (e) => {
    if (e.pointerType === 'touch') return;
    if (doc.body.getAttribute('data-tvj-theme') !== 'liquidMonopo') { off(); return; }
    if (![...doc.querySelectorAll('.tvj-dashboard')].some((page) => page.offsetParent)) { hide(); return; } // a note is in front
    tx0 = e.clientX; ty0 = e.clientY;
    if (!on) { on = true; x = tx0; y = ty0; dot.classList.add('is-on'); }
    dot.classList.toggle('is-over', !!(e.target && e.target.closest && e.target.closest('button, a, [role="button"], select, .clickable-icon, .workspace-tab-header')));
    if (!raf) next();
  };
  const off = () => { doc.removeEventListener('pointermove', move); doc.documentElement.removeEventListener('pointerleave', hide); if (raf) window.cancelAnimationFrame(raf); dot.remove(); MONO_DOTS.delete(doc); };
  doc.addEventListener('pointermove', move, { passive: true });
  doc.documentElement.addEventListener('pointerleave', hide); // out of the window
  MONO_DOTS.set(doc, off);
}
