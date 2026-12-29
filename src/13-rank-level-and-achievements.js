// ---------- streaks, series and activity grids (shared helpers) ----------

const clamp01 = (x) => Math.max(0, Math.min(1, x));

// ---- streaks ----

const isWeekday = (d) => d.getDay() >= 1 && d.getDay() <= 5;
const dayAt = (iso) => new Date(`${iso}T12:00:00`);
function stepWeekday(d, dir) {
  const x = new Date(d);
  do x.setDate(x.getDate() + dir); while (!isWeekday(x));
  return x;
}

/** Run of consecutive weekdays in `dates` (a Set of YYYY-MM-DD). Weekends never break a run, and today does not
 *  break it either while it is still empty. Returns the current run and the longest one. */
function dayStreak(dates, today = new Date()) {
  let cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  if (!isWeekday(cursor) || !dates.has(isoDay(cursor))) cursor = stepWeekday(cursor, -1);
  let cur = 0;
  while (dates.has(isoDay(cursor))) {
    cur++;
    cursor = stepWeekday(cursor, -1);
  }
  let best = 0, run = 0, prev = null;
  for (const iso of [...dates].filter((x) => isWeekday(dayAt(x))).sort()) {
    run = prev && isoDay(stepWeekday(dayAt(prev), 1)) === iso ? run + 1 : 1;
    best = Math.max(best, run);
    prev = iso;
  }
  return { cur, best: Math.max(best, cur) };
}

/** Run of consecutive weeks in `weeks` (a Set of Monday dates). The current week only counts once it is in the
 *  set, so an unfinished week does not break the run. */
function weekStreak(weeks, today = new Date()) {
  const cursor = dayAt(mondayOf(isoDay(today)));
  if (!weeks.has(isoDay(cursor))) cursor.setDate(cursor.getDate() - 7);
  let cur = 0;
  while (weeks.has(isoDay(cursor))) {
    cur++;
    cursor.setDate(cursor.getDate() - 7);
  }
  let best = 0, run = 0, prev = null;
  for (const iso of [...weeks].sort()) {
    const expected = prev ? new Date(dayAt(prev).getTime() + 7 * 86400000) : null;
    run = expected && isoDay(expected) === iso ? run + 1 : 1;
    best = Math.max(best, run);
    prev = iso;
  }
  return { cur, best: Math.max(best, cur) };
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** One point per trading day, oldest first: the day's net P&L and the running total. */
function dailySeries(trades) {
  let cum = 0;
  return [...dailyResults(trades)].sort(([a], [b]) => a.localeCompare(b)).map(([date, d]) => ({ date, pnl: d.pnl, cum: (cum = toCent(cum + d.pnl)) }));
}

const DURATION_BUCKETS = [
  ['Under 15 sec', 15], ['15-45 sec', 45], ['45 sec - 1 min', 60], ['1 - 2 min', 120], ['2 - 5 min', 300], ['5 - 10 min', 600],
  ['10 - 30 min', 1800], ['30 min - 1 hour', 3600], ['1 - 2 hours', 7200], ['2 - 4 hours', 14400], ['4 hours and up', Infinity],
];

/** Trades that carry a duration, sorted into time-in-trade buckets: how many, and how often they won. */
function durationBuckets(trades) {
  const rows = DURATION_BUCKETS.map(([label]) => ({ label, count: 0, wins: 0, losses: 0, net: 0 }));
  let timed = 0;
  for (const t of trades) {
    if (!(t.duration > 0)) continue;
    timed++;
    const row = rows[DURATION_BUCKETS.findIndex(([, under]) => t.duration < under)];
    row.count++;
    row.net = toCent(row.net + netPnl(t));
    const outcome = vcOutcome(netPnl(t));
    if (outcome === 'win') row.wins++; else if (outcome === 'loss') row.losses++;
  }
  return { timed, rows: rows.map((r) => ({ ...r, winRate: r.count ? winRateOf(r.wins, r.losses) : null })) };
}

const mondayOf = (date) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoDay(d);
};

/** A year of days laid out like a contribution graph: one column per week (Monday on top), ending with the
 *  current week. A day's level (0-4) is how much was logged on it: trades journaled.
 *  Also returns where each month's label goes, and the run of active weekdays (weekends never break it). */
function activityGrid(trades, today = new Date(), weekCount = 53) {
  const tradesOn = new Map();
  for (const t of trades) tradesOn.set(t.date, (tradesOn.get(t.date) || 0) + 1);
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  const start = dayAt(mondayOf(isoDay(end)));
  start.setDate(start.getDate() - (weekCount - 1) * 7);
  const weeks = [], months = [];
  let activeDays = 0, total = 0, lastMonth = -1;
  for (let w = 0; w < weekCount; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d, 12);
      const date = isoDay(day);
      const tradeCount = tradesOn.get(date) || 0;
      const count = tradeCount;
      const future = day > end;
      if (!future && count) { activeDays++; total += count; }
      days.push({ date, trades: tradeCount, level: future ? 0 : Math.min(4, count), future });
    }
    weeks.push(days);
    const month = dayAt(days[0].date).getMonth();
    if (month !== lastMonth) {
      // a label needs room for three letters: skip one that would sit right against the previous label
      if (!months.length || w - months[months.length - 1].week >= 3) months.push({ week: w, month });
      lastMonth = month;
    }
  }
  const active = new Set([...tradesOn.keys()]);
  return { weeks, months, activeDays, total, streak: dayStreak(active, today) };
}

