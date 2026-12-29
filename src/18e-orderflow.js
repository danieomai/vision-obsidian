// ---------- order flow: TrueVision's Orderflow API (keys that start with tvof_) ----------
// NQ and ES futures from CME: minute bars with delta (contracts bought at the ask less contracts sold at the bid), the
// volume profile, the day's levels and the large orders. This file is the logic, with no drawing and no requests
// (37b-truevision-flow.js draws it, 40-the-plugin.js asks for it).

/** The one address the orderflow key is ever sent to. */
const OF_BASE = 'https://trtrade1.xyz/api/of/v1';
/** Traded contract -> the contract whose flow it follows (a micro follows its big one). */
const OF_ROOTS = { NQ: 'NQ', MNQ: 'NQ', ES: 'ES', MES: 'ES' };

/** The flow symbol for a trade: 'NQ', 'ES', or '' when there is none (another market, a CFD, or no entry time). */
function ofTradeSymbol(t) {
  if (!t || t.market === 'cfd' || !Number.isFinite(tradeMoments(t).inMs)) return '';
  return OF_ROOTS[contractRoot(String(t.symbol || '').toUpperCase())] || '';
}

/** What an answer means, as an error ('' when it is fine). */
function ofError(status, json) {
  if (status === 401) return 'TrueVision did not accept the order flow key.';
  if (status === 429) return 'Too many requests. Try again in a minute.';
  if (status >= 200 && status < 300) return json && json.ok ? '' : 'TrueVision has nothing for this yet.';
  return tvError(status);
}

/** { columns, rows } -> [{ column: value }]. */
const ofRows = (o) => (o && Array.isArray(o.columns) && Array.isArray(o.rows) ? o.rows.map((r) => Object.fromEntries(o.columns.map((c, i) => [c, r[i]]))) : []);

/** The large orders, oldest first, with repeats merged: the feed often sends one order twice a millisecond or two apart (same side, same first
 *  price, almost the same size), which would double every total. The larger of the two is kept. */
function ofBig(rows) {
  const out = [];
  for (const r of rows || []) {
    const last = out[out.length - 1];
    if (last && last.side === r.side && last.first_price === r.first_price && r.t - last.t <= 0.005) { if (r.size > last.size) out[out.length - 1] = r; continue; }
    out.push(r);
  }
  return out;
}

/** Whether a "2026-12-22 10:05" New York time is in the regular session (09:30 to that day's close). */
const ofInRth = (ny) => { const c = String(ny || '').slice(11, 16); return c >= '09:30' && c < tvCloseAt(ny); };
/** How large delta must be, as a share of volume, before a side counts as pushing. Measured on 5,000 minutes each of NQ and ES (8-11 Dec 2026),
 *  15 minutes at a time: the middle value is 1.5% in regular hours and about 3% overnight, and a quarter of windows pass twice that. */
const OF_EVEN = { rth: 0.015, eth: 0.03 };

/** Bars added up: { volume, delta, share, move, side: 'buy' | 'sell' | 'even', strong }; null for none. */
function ofSum(bars) {
  if (!bars || !bars.length) return null;
  const volume = bars.reduce((n, b) => n + b.volume, 0), delta = bars.reduce((n, b) => n + b.delta, 0);
  const share = volume ? delta / volume : 0, cut = OF_EVEN[ofInRth(bars[bars.length - 1].time_ny) ? 'rth' : 'eth'];
  return { volume, delta, share, move: bars[bars.length - 1].close - bars[0].open, side: Math.abs(share) < cut ? 'even' : share > 0 ? 'buy' : 'sell', strong: Math.abs(share) >= cut * 2 };
}

/** The flow around a trade's entry: the 15 minutes before it and the 5 after. The entry's own minute is in neither, since it holds both. `stance` says
 *  whether the side that was pushing was the trade's own. `priceOff` is true when the entry price was not traded in its minute (the note's
 *  time or contract is then probably off). null with fewer than 5 minutes before the entry. */
function ofEntryRead(rows, t) {
  const { inMs } = tradeMoments(t);
  if (!Number.isFinite(inMs)) return null;
  const at = Math.floor(inMs / 60000) * 60;
  const before = rows.filter((b) => b.t >= at - 900 && b.t < at), after = rows.filter((b) => b.t > at && b.t <= at + 300 && b.complete !== false);
  if (before.length < 5) return null;
  const pre = ofSum(before), mine = t.direction === 'short' ? 'sell' : 'buy', bar = rows.find((b) => b.t === at);
  const known = !t.pnlOnly && Number.isFinite(t.entry) && t.entry > 0;
  return { at, pre, post: ofSum(after), minutes: before.length, stance: pre.side === 'even' ? 'even' : pre.side === mine ? 'with' : 'against', priceOff: !!(known && bar && (t.entry > bar.high + 1 || t.entry < bar.low - 1)) };
}
/** The entry read as one line (English; tx() translates it). */
function ofEntryLine(read) {
  if (read.stance === 'even') return 'Buying and selling were even before your entry';
  const who = read.pre.side === 'buy' ? 'Buyers' : 'Sellers';
  return read.stance === 'with' ? `${who} were pushing your way before your entry` : `${who} were pushing against you before your entry`;
}

/** The last 15 finished minutes as one line, and where price sits against the session's VWAP and value area. */
function ofNow(bars, session, last) {
  const sum = ofSum(bars.slice(0, -1).slice(-15)); // the newest minute is still trading
  let line = 'Buying and selling are even';
  if (sum && sum.side !== 'even') {
    const buy = sum.side === 'buy', follows = buy ? sum.move > 0 : sum.move < 0;
    line = follows ? (buy ? 'Buyers are pushing and price is following' : 'Sellers are pushing and price is following') : (buy ? 'Buyers are pushing, but price is not following' : 'Sellers are pushing, but price is not following');
  }
  const s = session || {};
  return { sum, line, value: s.vah && s.val && Number.isFinite(last) ? (last > s.vah ? 'above' : last < s.val ? 'below' : 'inside') : '', vwap: s.vwap && Number.isFinite(last) ? last - s.vwap : null };
}

/** The levels worth watching, high to low: the session's own, yesterday's, the overnight range and the week's POC. Only those within `reach` of price, so
 *  one far level cannot flatten the map. The answer's shape is tvPriceMap's. */
function ofLevels(session, json, last, reach = 0.015) {
  const days = (json && json.days) || [], today = days[days.length - 1] || {}, prev = days[days.length - 2] || {}, weeks = (json && json.weeks) || [], week = weeks[weeks.length - 1] || {};
  const s = session || {}, y = prev.rth || {}, o = today.ovn || {};
  const all = [['VWAP', s.vwap, 'pivot'], ['POC', s.poc, 'pivot'], ['Value high', s.vah], ['Value low', s.val], ['Yesterday high', y.h], ['Yesterday low', y.l], ['Yesterday close', y.c], ['Yesterday POC', y.poc],
    ['Overnight high', o.h], ['Overnight low', o.l], ['Week POC', week.poc]];
  return all.filter(([, px]) => Number.isFinite(px) && last && Math.abs(px - last) / last <= reach)
    .map(([name, px, role]) => ({ names: [name], future: px, etf: null, role: role || 'level', pts: px - last, strength: 1, note: '' })).sort((a, b) => b.future - a.future);
}

/** The profile's row height in ticks for a high-low range: about 30 rows, on a round step (the API allows 40 at most). */
function ofRowTicks(range, tick) {
  const want = range / (tick || 0.25) / 30;
  return [1, 2, 4, 8, 20].find((n) => n >= want) || 40;
}
/** Profile rows [low edge, sold, bought] (high to low, `step` points tall) joined until at most `max` are left: { step, rows }. */
function ofProfileRows(rows, step, max = 36) {
  const full = (rows || []).filter((r) => r[1] + r[2] > 0);
  if (!full.length) return { step, rows: [] };
  const spread = Math.round((full[0][0] - full[full.length - 1][0]) / step) + 1, tall = step * Math.ceil(spread / max), by = new Map();
  for (const [p, sold, bought] of full) {
    const k = Math.floor(p / tall + 1e-9) * tall, have = by.get(k) || [k, 0, 0];
    have[1] += sold; have[2] += bought; by.set(k, have);
  }
  return { step: tall, rows: [...by.values()] };
}
