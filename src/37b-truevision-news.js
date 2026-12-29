// ---------- TrueVision's News screen: the calendar read of 18j, above the headlines ----------

/** Today's releases, New York time, the ones already out dimmed. */
function tvNewsRows(box, rows) {
  for (const e of rows) {
    const row = box.createDiv({ cls: `vk-tvb-ev${e.past ? ' is-past' : ''}` });
    vkLabel(row, e.time);
    const mid = row.createDiv();
    mid.createDiv({ text: e.title });
    const figures = [e.forecast && bt('Forecast {a}', { a: e.forecast }), e.previous && bt('Previous {a}', { a: e.previous })].filter(Boolean).join(' · ');
    if (figures) mid.createDiv({ cls: 'vk-note', text: figures });
    row.createSpan({ cls: 'vk-tvb-tag', text: tx(e.impact === 'High' ? 'High impact' : 'Medium impact') });
  }
}

/** Draws the read into `root` and returns what the calendar card under it needs: its clock named, and a tick that keeps the minutes true. */
function tvNewsCard(view, root) {
  const holder = root.createDiv({ cls: 'vk-news-alert' });
  let shown = '';
  const paint = () => {
    const cache = view.plugin.settings.calendarCache, r = tvNewsRead(cache && cache.events, Date.now());
    const now = JSON.stringify([r.code, r.v, r.after, r.more]);
    if (now === shown) return;
    if (shown) holdStill(view.contentEl); // a new minute, not a new screen
    shown = now;
    holder.empty();
    tvExplain(view, holder, {
      ask: tx('Is there news that could upset the levels?'), chip: { text: tx('New York time') }, cls: 'vk-mn-two',
      ...tvReadPage(r), facts: tvNewsFacts(r), changes: tvNewsChanges(r),
      draw: r.rows.length ? (chart) => tvNewsRows(chart, r.rows) : null,
    });
  };
  paint();
  return { clockChip: true, onTick: paint };
}
