// ---------- TrueVision's News screen, explained: is there news that could upset the levels ----------
// Read from the economic calendar only, never from headlines. Days and clocks are New York's, the market's own.
// The cut-offs are ours: cautious picks, not measured. There is no lean on this read: news says when to be careful, not which way.

const NEWS_SOON = 30; // minutes before a release
const NEWS_FRESH = 30; // and after it

// [says, means]
const NEWS_READS = {
  none: ['The calendar has not loaded.', 'Check a calendar yourself before trusting a level.'],
  closed: ['US markets are closed today.', 'The levels are the last session\'s. Read them again when it opens.'],
  holiday: ['{t} today: US markets may be closed or close early.', 'Fewer people trade, so levels and flow count for less.'],
  soon: ['{t} at {h} New York time, in {n} minutes.', 'Levels drawn before it may not hold. The first reaction can reverse, so let it settle.'],
  'soon one': ['{t} at {h} New York time, in 1 minute.', 'Levels drawn before it may not hold. The first reaction can reverse, so let it settle.'],
  ahead: ['{t} at {h} New York time.', 'Levels drawn before it may not hold. Read the plan again after it.'],
  fresh: ['{t} came out at {h} New York time.', 'Let the first half hour settle, then use levels read after it.'],
  past: ['Today\'s big news is out.', 'Use levels read after {h} New York time.'],
  quiet: ['No big US news today.', 'Nothing on the calendar should upset the levels. A headline still can.'],
};
const NEWS_EARLY = 'US markets close early today, at 13:00 New York time.';
const NEWS_PROOF = 'Untested here. It only tells you when to be careful.';
const NEWS_NEXT = 'Next: {t}, {d} {h} New York time.';
const NEWS_HEADLINE_CHANGE = 'A headline moves price through a level at once: read the plan again.';

/** A moment on New York's calendar: { day: 'YYYY-MM-DD', time: 'HH:MM', dow: 0 Sunday, week: the Sunday it belongs to }. */
function tvNyClock(ms) {
  const part = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  const noon = Date.UTC(+part.year, +part.month - 1, +part.day, 12), dow = new Date(noon).getUTCDay();
  return { day: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}:${part.minute}`, dow, week: noon - dow * 86400000 };
}

const tvUsHoliday = (e) => !!e && e.country === 'USD' && e.impact === 'Holiday' && Number.isFinite(e.at);
/** The one thing on today's calendar to know about. `events` are the kept calendar's ({ title, country, at, impact, forecast, previous }). */
function tvNewsRead(events, nowMs) {
  const now = tvNyClock(nowMs);
  const list = (events || []).filter((e) => e && Number.isFinite(e.at)).map((e) => ({ ...e, ny: tvNyClock(e.at) })).sort((a, b) => a.at - b.at);
  const loaded = list.some((e) => e.ny.week === now.week); // a calendar from another week says nothing about today
  const us = loaded ? list.filter((e) => e.country === 'USD' || e.country === 'All') : [];
  const today = us.filter((e) => e.ny.day === now.day), big = today.filter((e) => e.impact === 'High');
  const holiday = today.find(tvUsHoliday);
  const next = big.find((e) => e.at > nowMs), last = [...big].reverse().find((e) => e.at <= nowMs);
  const mins = (ms) => Math.ceil(ms / 60000);
  let code, shown = null;
  if (now.dow === 0 || now.dow === 6) code = 'closed';
  else if (!loaded) code = 'none';
  else if (holiday) [code, shown] = ['holiday', holiday];
  else if (next && next.at - nowMs <= NEWS_SOON * 60000) [code, shown] = ['soon', next];
  else if (last && nowMs - last.at <= NEWS_FRESH * 60000) [code, shown] = ['fresh', last];
  else if (next) [code, shown] = ['ahead', next];
  else if (last) [code, shown] = ['past', last];
  else code = 'quiet';
  const together = !shown ? [] : code === 'holiday' ? [shown] : big.filter((e) => e.at === shown.at);
  const v = shown ? { t: together.slice(0, 2).map((e) => e.title).join(' + '), h: shown.ny.time, n: mins(shown.at - nowMs) } : {};
  const [says, means] = NEWS_READS[code === 'soon' && v.n === 1 ? 'soon one' : code];
  const after = us.find((e) => e.impact === 'High' && e.at > Math.max(nowMs, shown ? shown.at : 0));
  return {
    code, says, means, lean: null, proof: NEWS_PROOF, v,
    more: code !== 'closed' && tvCloseAt(now.day) === '13:00' ? [{ text: NEWS_EARLY }] : [],
    after: after ? { t: after.title, today: after.ny.day === now.day, at: after.at, h: after.ny.time } : null,
    rows: today.filter((e) => e.impact === 'High' || e.impact === 'Medium').map((e) => ({ time: e.ny.time, title: e.title, impact: e.impact, forecast: e.forecast, previous: e.previous, past: e.at <= nowMs })),
  };
}
function tvNewsFacts(r) {
  const a = r && r.after;
  if (!a) return '';
  const day = a.today ? tx('today') : new Intl.DateTimeFormat(LANG === 'vi' ? 'vi-VN' : 'en-US', { timeZone: 'America/New_York', weekday: 'long' }).format(new Date(a.at));
  return bt(NEWS_NEXT, { t: a.t, d: day, h: a.h });
}
function tvNewsChanges(r) {
  return r && (r.code === 'quiet' || r.code === 'past' || r.code === 'ahead') ? [tx(NEWS_HEADLINE_CHANGE)] : [];
}
