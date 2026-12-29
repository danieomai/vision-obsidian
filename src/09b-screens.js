// ---------- the screens: the frame they stand in, the hidden bars, and the top bar's names and icons ----------

/** The three-column frame (both sidebars and the middle as rounded glass panes over one colour wash) is on while the
 *  main area shows a journal screen; a note in the middle leaves Obsidian as it is */
const liquidFrameOn = (viewType) => typeof viewType === 'string' && viewType.startsWith('truevision-journal-') && viewType !== 'truevision-journal-sidebar' && viewType !== 'truevision-journal-today';
/** Edge reveal: whether the hidden chrome on one side is out. It comes out when the pointer rests (EDGE_DWELL ms) in
 *  that side's `zone` (the faint strip outside the page's outline), so passing by does not open it, and stays while the pointer is within it (`size` px from that edge); `d` is the pointer's distance from the edge. */
const edgeShown = (shown, d, size, zone) => (shown ? d <= size + 12 : d <= zone);
const EDGE_DWELL = 280;
const EDGE_MIN_WIDTH = 720;
/** Obsidian's Settings, open in this window. Nothing of Vision's may hide a bar or lie over it. */
const settingsOpen = () => typeof document !== 'undefined' && !!(document.querySelector && document.querySelector('.modal.mod-settings'));
/** Edge reveal takes Obsidian's bars away only round one Vision screen that has a wide enough window to itself: never
 *  on a note or another tab, in a split, in a small window or under Settings. */
function edgeFits(app) {
  if (!document.body.classList.contains('tvj-lq-frame') || settingsOpen()) return false;
  if (typeof window !== 'undefined' && window.innerWidth && window.innerWidth < EDGE_MIN_WIDTH) return false;
  const ws = app.workspace, panes = new Set();
  if (ws.iterateRootLeaves) ws.iterateRootLeaves((leaf) => { if (!leaf.getRoot || leaf.getRoot() === ws.rootSplit) panes.add(leaf.parent || leaf); });
  return panes.size <= 1;
}
/** the screens in the top bar (Analytics is the dashboard's numbers on their own) */
const navScreens = () => [[VIEW_TYPE, 'Dashboard'], [JOURNAL_VIEW_TYPE, 'Journal'], ['analytics', 'Analytics'], [ACCOUNTS_VIEW_TYPE, 'Accounts'], [LOGIC_VIEW_TYPE, 'Strategy'], [LESSONS_VIEW_TYPE, 'Study'], [TV_VIEW_TYPE, 'TrueVision']];
/** Vision's own top bar also has Calendar, a tab of the dashboard, after Analytics. The other themes keep the plain set. */
const visionScreens = (settings) => (['liquidMidnight', TL_THEME, 'auto', '', undefined].includes(settings && settings.theme)
  ? navScreens().flatMap((e) => (e[0] === 'analytics' ? [e, ['calendar', 'Calendar']] : [e])) : navScreens());
/** Vision Priority is laid out for live trading: review-only screens leave the top bar (they stay a command away)
 *  so the bar holds four symmetrical tabs (2 left, 2 right), and the Dashboard becomes the Split Trading Desk. */
const isPriority = (settings) => !!settings && settings.theme === 'liquidVisionPriority';
const PRIORITY_HIDDEN = ['Analytics', 'Study', 'TrueVision', 'Music'];
const priorityScreens = (screens, current) => screens
  .filter(([type, label]) => type === current || !PRIORITY_HIDDEN.includes(label))
  .map(([type, label]) => [type, type === VIEW_TYPE ? 'Session' : label]);
/** The top bar: the icon before each screen's name (Lucide names) */
const NAV_ICONS = { Dashboard: 'layout-grid', Session: 'activity', Journal: 'book-open', Analytics: 'bar-chart-3', Calendar: 'calendar-days', Accounts: 'wallet', Strategy: 'target', Study: 'landmark', TrueVision: 'scan-eye', Music: 'music' };
