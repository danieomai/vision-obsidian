// ---------- the daily journal: plan, trade, review, one day at a time ----------
//
// The Journal's Daily page: today as plan → trade → review, the days before it, and on the side the streak, the
// month, this week and the last lesson you wrote. Everything comes from what the journal already keeps: a day's
// note (its bias, anticipation and prediction charts are the plan; its three questions and outcome are the review)
// and the trades of that day.

/** The New York session at `now`: { state: 'before' | 'open' | 'after' | 'holiday' | 'weekend', minutes } where minutes
 *  is the time to the open (before) or to the close (open). 9:30 New York time to the day's own close (tvCloseAt),
 *  Monday to Friday. `events` are the kept calendar's: a US holiday among them, on a day that is not a known early
 *  one, is 'holiday'. */
function nySession(now = new Date(), events = []) {
  const { day, time, dow } = tvNyClock(now.getTime());
  if (dow === 0 || dow === 6) return { state: 'weekend', minutes: 0 };
  const mins = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
  const at = mins(time), open = mins('09:30'), closes = tvCloseAt(day), close = mins(closes);
  if (closes === '16:00' && (events || []).some((e) => tvUsHoliday(e) && tvNyClock(e.at).day === day)) return { state: 'holiday', minutes: 0 };
  if (at < open) return { state: 'before', minutes: open - at };
  if (at < close) return { state: 'open', minutes: close - at };
  return { state: 'after', minutes: 0 };
}
/** "New York opens in 3h 30m", "New York is open · closes in 2h 5m", "New York has closed", "Weekend". */
function nySessionText(s) {
  const span = (m) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
  if (s.state === 'holiday') return LANG === 'vi' ? 'Mỹ nghỉ lễ: New York có thể nghỉ hoặc đóng sớm' : 'US holiday: New York may be closed or close early';
  if (LANG === 'vi') return s.state === 'before' ? `New York mở cửa sau ${span(s.minutes)}` : s.state === 'open' ? `New York đang mở · đóng sau ${span(s.minutes)}` : s.state === 'after' ? 'New York đã đóng cửa' : 'Cuối tuần';
  return s.state === 'before' ? `New York opens in ${span(s.minutes)}` : s.state === 'open' ? `New York is open · closes in ${span(s.minutes)}` : s.state === 'after' ? 'New York has closed' : 'Weekend';
}

/** How long until something, for the calendar's next event: "in 45m", "in 1h 05m", "in 2d 3h". */
function untilText(ms) {
  const m = Math.max(0, Math.ceil(ms / 60000));
  const span = m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
  return LANG === 'vi' ? `sau ${span}` : `in ${span}`;
}

/** What a day holds: { planned, traded, reviewed, bias, plan, lesson, outcome, pnl, count }. `note` is the day
 *  note's { fm, sections } (or null), `trades` the trades of that day. Planned: a bias, an anticipation or a
 *  prediction chart; reviewed: an answer to any of the three questions, or the day's outcome. */
function dayState(note, trades = []) {
  const fm = (note && note.fm) || {}, sec = (note && note.sections) || {};
  const text = (s) => String(s || '').replace(/^_—_$/, '').trim();
  const charts = /!\[\[|!\[[^\]]*\]\(/.test(String(sec.Prediction || ''));
  const plan = text(sec.Anticipation);
  const answers = DAY_QUESTIONS.map((q) => text(sec[q]));
  const pnl = sumPnl(trades);
  return {
    planned: !!(fm.bias || plan || charts || fm.planRule || fm.planLevels || fm.planHead || (Array.isArray(fm.planAssets) && fm.planAssets.length) || (Array.isArray(fm.planFeelings) && fm.planFeelings.length)), traded: trades.length > 0, reviewed: !!(fm.outcome || answers.some(Boolean)),
    bias: fm.bias || '', plan, lesson: answers[2] || answers[1] || '', outcome: fm.outcome || '', pnl, count: trades.length,
  };
}

/** The weekdays before and including `today`, newest last: `n` ISO dates. */
function lastWeekdays(today, n) {
  const out = [];
  const d = new Date(`${today}T12:00:00`);
  while (out.length < n) {
    if (d.getDay() !== 0 && d.getDay() !== 6) out.unshift(isoDay(d));
    d.setDate(d.getDate() - 1);
  }
  return out;
}
/** Weekdays journaled in a row (planned or reviewed), counting back from today, or from the last weekday while
 *  today has nothing yet. `done` is a Set of ISO dates. */
function journalStreak(done, today) {
  const days = lastWeekdays(today, 400).reverse();
  let i = done.has(days[0]) ? 0 : 1, n = 0;
  while (i < days.length && done.has(days[i])) { n++; i++; }
  return n;
}
/** Monday to Friday of the week holding `today`, as ISO dates. */
function weekDays(today) {
  const d = new Date(`${today}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 5 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return isoDay(x); });
}
