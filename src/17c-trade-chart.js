// ---------- the chart card: a trade on the price it was taken in ----------
//
// A third layout for a single trade's card (Card | Chart): the instrument's price around the trade, from
// Yahoo Finance's public chart data, with the entry and the exit marked on the line, the result, and the trade's own
// figures. Drawn in the card design that is picked (the rank designs included). The price is read only when the
// Chart tab is opened, and kept for as long as Obsidian runs.

const YAHOO_CHART = 'https://query1.finance.yahoo.com/v8/finance/chart/';
// futures roots Yahoo carries as a continuous front-month contract (NQ=F, MNQ=F, …)
const YAHOO_FUTURES = ['NQ', 'MNQ', 'ES', 'MES', 'YM', 'MYM', 'RTY', 'M2K', 'GC', 'MGC', 'SI', 'SIL', 'HG', 'PL', 'PA', 'CL', 'MCL', 'QM', 'NG', 'RB', 'HO',
  'ZB', 'ZN', 'ZF', 'ZT', 'UB', 'ZC', 'ZS', 'ZW', 'ZL', 'ZM', 'HE', 'LE', 'GF', '6E', '6B', '6J', '6A', '6C', '6S', '6N', '6M', 'BTC', 'MBT', 'ETH', 'MET'];
// CFDs and spot names, priced on Yahoo by the future (or index) that follows them
const YAHOO_SAME_AS = {
  NAS100: 'NQ=F', US100: 'NQ=F', USTEC: 'NQ=F', NDX: 'NQ=F', NQ100: 'NQ=F', SP500: 'ES=F', US500: 'ES=F', SPX500: 'ES=F', SPX: 'ES=F',
  US30: 'YM=F', DJ30: 'YM=F', WS30: 'YM=F', US2000: 'RTY=F', RUSSELL: 'RTY=F', GER40: '^GDAXI', DE40: '^GDAXI', GER30: '^GDAXI', UK100: '^FTSE',
  JP225: '^N225', JPN225: '^N225', XAUUSD: 'GC=F', GOLD: 'GC=F', XAGUSD: 'SI=F', SILVER: 'SI=F', USOIL: 'CL=F', WTI: 'CL=F', UKOIL: 'BZ=F', BRENT: 'BZ=F',
};
const YAHOO_CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'NZD', 'CAD', 'CHF', 'SEK', 'NOK', 'MXN', 'ZAR', 'SGD', 'HKD', 'TRY', 'PLN'];

/** The symbol Yahoo Finance knows a traded instrument by: a future's continuous contract (MNQZ5 → MNQ=F), a CFD by
 *  the future it follows (NAS100 → NQ=F), a currency pair (EURUSD → EURUSD=X), a coin (BTCUSDT → BTC-USD), or a stock
 *  as it is. '' when there is nothing to look up. */
function yahooSymbol(symbol) {
  const raw = String(symbol || '').trim().toUpperCase();
  if (!raw) return '';
  const clean = raw.replace(/^\//, '').replace(/[.\s_-].*$/, '').replace(/[^A-Z0-9^]/g, '');
  if (YAHOO_SAME_AS[clean]) return YAHOO_SAME_AS[clean];
  const root = contractRoot(raw);
  if (YAHOO_FUTURES.includes(root)) return `${root}=F`;
  const coin = clean.match(/^(BTC|ETH|SOL|XRP|DOGE|ADA|BNB|LTC|AVAX|LINK|DOT)(USDT|USDC|USD)?$/);
  if (coin) return `${coin[1]}-USD`;
  if (/^[A-Z]{6}$/.test(clean) && YAHOO_CURRENCIES.includes(clean.slice(0, 3)) && YAHOO_CURRENCIES.includes(clean.slice(3))) return `${clean}=X`;
  return clean;
}

/** When the trade happened, on this computer's clock (as its note is written): { inMs, outMs } in real time; outMs is
 *  null when the trade has no exit time or length. */
function tradeMoments(t) {
  const time = /^\d{1,2}:\d{2}(:\d{2})?$/.test(String(t.time || '')) ? String(t.time).padStart(t.time.length === 4 ? 5 : t.time.length, '0') : '';
  const inMs = time ? new Date(`${t.date}T${time.length === 5 ? `${time}:00` : time}`).getTime() : NaN;
  if (!Number.isFinite(inMs)) return { inMs: NaN, outMs: null };
  const held = Number.isFinite(t._outMs) && Number.isFinite(t._inMs) ? t._outMs - t._inMs : t.duration > 0 ? t.duration * 1000 : 0;
  return { inMs, outMs: held > 0 ? inMs + held : null };
}

/** What to ask Yahoo for: the window around the trade and the bar size. Yahoo keeps one-minute bars for about a
 *  month, five-minute bars for two, hourly bars for two years and daily bars beyond, so an older trade is drawn
 *  coarser (and with a wider window, so its line still has a shape). null for a trade without a time. */
/** The bar sizes the chart card offers (Yahoo's own intervals) and how long each one is kept there. */
const CHART_TIMEFRAMES = { '1m': [60000, 28], '2m': [120000, 58], '5m': [300000, 58], '15m': [900000, 58], '60m': [3600000, 720] };
/** Second bars, from Databento (CME's own prices, with your key: Settings → Databento API key). */
const CHART_SECONDS = { '1s': 1000, '5s': 5000, '15s': 15000 };
/** `tf` (a key of CHART_TIMEFRAMES) asks for that bar size: about 40 bars before the entry and 15 after the exit,
 *  so a short trade on a fine timeframe fills the card. A timeframe Yahoo no longer keeps for a trade that old
 *  falls back to the coarsest it still has. 'auto' (or none) picks by the trade's age and length, as before. */
function chartPlan(t, now = Date.now(), tf = 'auto') {
  const { inMs, outMs } = tradeMoments(t);
  if (!Number.isFinite(inMs)) return null;
  const end = outMs || inMs;
  const age = now - inMs, DAY = 86400000;
  const held = end - inMs;
  // the window for a bar size: some bars of context, and never less than half the trade's own length around it
  const around = (bar, before, after) => ({ from: inMs - Math.max(before * bar, held * 0.5), to: Math.min(end + Math.max(after * bar, held * 0.25), now) });
  if (CHART_SECONDS[tf]) return { inMs, outMs, interval: tf, source: 'databento', fixed: true, ...around(CHART_SECONDS[tf], 40, 15) };
  if (tf === 'focus') {
    // Focus: only the minutes of the trade and a bar or two either side, so a short trade fills the card
    const key = age < 28 * DAY ? '1m' : age < 58 * DAY ? '5m' : '60m';
    const bar = CHART_TIMEFRAMES[key][0];
    return { inMs, outMs, interval: key, fixed: true, from: inMs - Math.max(2 * bar, held * 0.25), to: Math.min(end + Math.max(2 * bar, held * 0.25), now) };
  }
  if (CHART_TIMEFRAMES[tf]) {
    let key = tf;
    const order = Object.keys(CHART_TIMEFRAMES);
    while (age > CHART_TIMEFRAMES[key][1] * DAY && order.indexOf(key) < order.length - 1) key = order[order.indexOf(key) + 1];
    if (age <= CHART_TIMEFRAMES[key][1] * DAY) {
      const bar = CHART_TIMEFRAMES[key][0];
      return { inMs, outMs, interval: key, from: inMs - 40 * bar, to: Math.min(end + 15 * bar, now), fixed: true };
    }
  }
  let interval, pad;
  if (age < 28 * DAY && held < 2 * DAY) { interval = held > 6 * 3600000 ? '5m' : '1m'; pad = Math.max(held * 1.2, 25 * 60000); }
  else if (age < 58 * DAY && held < 10 * DAY) { interval = held > DAY ? '15m' : '5m'; pad = Math.max(held * 1.2, 3 * 3600000); }
  else if (age < 720 * DAY) { interval = '60m'; pad = Math.max(held * 1.2, 2 * DAY); }
  else { interval = '1d'; pad = Math.max(held * 1.2, 45 * DAY); }
  return { inMs, outMs, interval, from: inMs - pad, to: Math.min(end + pad, now) };
}

/** Yahoo's chart answer as points [{ ms, price }] (closes, gaps left out), oldest first. */
function parseYahooChart(json) {
  const r = json && json.chart && Array.isArray(json.chart.result) ? json.chart.result[0] : null;
  if (!r || !Array.isArray(r.timestamp)) return [];
  const close = (((r.indicators || {}).quote || [])[0] || {}).close || [];
  const out = [];
  r.timestamp.forEach((s, i) => { if (Number.isFinite(close[i])) out.push({ ms: s * 1000, price: close[i] }); });
  return out;
}

/** Yahoo's chart answer with bar low/high preserved so entry/exit prices can be matched against real session candles. */
function parseYahooRange(json) {
  const r = json && json.chart && Array.isArray(json.chart.result) ? json.chart.result[0] : null;
  if (!r || !Array.isArray(r.timestamp)) return [];
  const q = ((r.indicators || {}).quote || [])[0] || {};
  const close = q.close || [], low = q.low || [], high = q.high || [];
  const out = [];
  r.timestamp.forEach((s, i) => {
    const c = close[i];
    if (!Number.isFinite(c)) return;
    const lo = Number.isFinite(low[i]) ? Math.min(c, low[i]) : c;
    const hi = Number.isFinite(high[i]) ? Math.max(c, high[i]) : c;
    out.push({ ms: s * 1000, price: c, low: lo, high: hi });
  });
  return out;
}

/** How well `pts` matches trade `t`'s entry/exit at `plan.inMs`..`plan.outMs` (0 = entry/exit inside candle range). */
function yahooBarMatchScore(pts, t, plan) {
  if (!pts.length || !plan || t.pnlOnly || !Number.isFinite(Number(t.entry))) return Infinity;
  const barMs = plan.interval === '1m' ? 60000 : plan.interval === '2m' ? 120000 : plan.interval === '5m' ? 300000 : plan.interval === '15m' ? 900000 : plan.interval === '60m' ? 3600000 : 86400000;
  const nearestIdx = (ms) => {
    let best = 0;
    for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i].ms - ms) < Math.abs(pts[best].ms - ms)) best = i;
    return best;
  };
  const i0 = nearestIdx(plan.inMs);
  if (Math.abs(pts[i0].ms - plan.inMs) > Math.max(barMs * 2, 1800000)) return Infinity;
  const entry = Number(t.entry), b0 = pts[i0];
  const errIn = (b0.low - 1e-6 <= entry && entry <= b0.high + 1e-6) ? 0 : Math.min(Math.abs(entry - b0.low), Math.abs(entry - b0.high));
  let errOut = 0;
  if (plan.outMs && Number.isFinite(Number(t.exit))) {
    const i1 = nearestIdx(plan.outMs);
    if (Math.abs(pts[i1].ms - plan.outMs) > Math.max(barMs * 2, 1800000)) return Infinity;
    const exit = Number(t.exit), b1 = pts[i1];
    errOut = (b1.low - 1e-6 <= exit && exit <= b1.high + 1e-6) ? 0 : Math.min(Math.abs(exit - b1.low), Math.abs(exit - b1.high));
  }
  return errIn + errOut;
}

/** Interprets `date` + `time` as wall-clock time inside an IANA time zone and returns an epoch timestamp. */
function wallTimeInZoneMs(date, time, zone) {
  const m = String(date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const tm = String(time || '').match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m || !tm) return NaN;
  const approx = Date.UTC(+m[1], +m[2] - 1, +m[3], +tm[1], +tm[2], +(tm[3] || 0));
  if (typeof zoneOffsetMinutes !== 'function') return approx;
  const off1 = zoneOffsetMinutes(zone, approx);
  const utc = approx - off1 * 60000;
  const off2 = zoneOffsetMinutes(zone, utc);
  return approx - off2 * 60000;
}

const YAHOO_CACHE = new Map();
/** The price points around trade `t`: { symbol, points, plan }, or { symbol, points: [] } when Yahoo has none (or
 *  cannot be reached). Asked once per trade while Obsidian runs. */
/** The continuous front contract Databento knows a future by (NQ → NQ.c.0; a CFD by the future it follows), or ''. */
function databentoSymbol(symbol) {
  const y = yahooSymbol(symbol);
  return /=F$/.test(y) ? `${y.slice(0, -2)}.c.0` : '';
}

/** Databento's one-second bars (NDJSON, prices and times written out) as points [{ ms, price }], gathered into bars
 *  of `bar` ms (the last price in each). */
function parseDatabento(text, bar = 1000) {
  const out = new Map();
  for (const line of String(text || '').split('\n')) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      // times written out ("…T14:49:01.000000000Z") or in nanoseconds; prices written out or in units of 1e-9
      const ts = String((r.hd || r).ts_event || '');
      const ms = /^\d+$/.test(ts) ? Number(ts.slice(0, -6)) : Date.parse(ts.replace(/\.(\d{3})\d*Z$/, '.$1Z'));
      const raw = String(r.close);
      const price = /^-?\d+$/.test(raw) && Math.abs(Number(raw)) > 1e9 ? Number(raw) / 1e9 : Number(raw);
      if (Number.isFinite(ms) && Number.isFinite(price)) out.set(Math.floor(ms / bar) * bar, price);
    } catch { /* not a record */ }
  }
  return [...out].sort((a, b) => a[0] - b[0]).map(([ms, price]) => ({ ms, price }));
}

const DATABENTO_CACHE = new Map();
/** Second bars around trade `t` from Databento, with the key from Settings. { symbol, points, plan, error? }. */
function databentoChart(t, plan, key) {
  const symbol = databentoSymbol(t.symbol);
  if (!symbol) return Promise.resolve({ symbol, points: [], plan, error: tx('Second charts are for futures (and CFDs that follow one).') });
  if (!key) return Promise.resolve({ symbol, points: [], plan, error: tx('Add your Databento API key in Settings to see second charts.') });
  // as Databento's own clients ask: a POST of form fields, the key as the user name of basic auth
  const url = 'https://hist.databento.com/v0/timeseries.get_range';
  const body = new URLSearchParams({ dataset: 'GLBX.MDP3', schema: 'ohlcv-1s', stype_in: 'continuous', symbols: symbol, start: new Date(plan.from).toISOString(), end: new Date(plan.to).toISOString(), encoding: 'json', compression: 'none', pretty_px: 'true', pretty_ts: 'true' }).toString();
  const cacheKey = `${url}?${body}`;
  if (!DATABENTO_CACHE.has(cacheKey)) {
    const headers = { Authorization: `Basic ${btoa(`${key}:`)}`, 'Content-Type': 'application/x-www-form-urlencoded' };
    const ask = requestUrl({ url, method: 'POST', headers, body, throw: false }).then((res) => ({ ok: res.status === 200, status: res.status, text: res.text }));
    DATABENTO_CACHE.set(cacheKey, ask.catch(() => ({ ok: false, status: 0, text: '' })).then((res) => {
      if (!res.ok) DATABENTO_CACHE.delete(cacheKey); // tried again next time
      return res;
    }));
  }
  return DATABENTO_CACHE.get(cacheKey).then((res) => {
    if (!res.ok) {
      const why = res.status === 401 ? tx('Databento did not accept the API key.') : res.status === 0 ? tx('Databento could not be reached.') : tx('Databento has no second bars for this time yet.');
      return { symbol, points: [], plan, error: why };
    }
    return { symbol, points: parseDatabento(res.text, CHART_SECONDS[plan.interval] || 1000), plan };
  });
}

function tradeChart(t, tf = 'auto', key = '') {
  const plan = chartPlan(t, Date.now(), tf);
  if (plan && plan.source === 'databento') return databentoChart(t, plan, key);
  const symbol = yahooSymbol(t.symbol);
  if (!symbol || !plan) return Promise.resolve({ symbol, points: [], plan });
  const cacheKey = tf === 'auto' && t && t.date && t.time ? `auto:${symbol}:${t.date}:${t.time}:${t.duration || 0}:${t.entry ?? ''}:${t.exit ?? ''}` : '';
  const fetchYahoo = (p) => {
    const url = `${YAHOO_CHART}${encodeURIComponent(symbol)}?period1=${Math.floor(p.from / 1000)}&period2=${Math.ceil(p.to / 1000)}&interval=${p.interval}&includePrePost=true`;
    if (!YAHOO_CACHE.has(url)) {
      // query1 first, then query2 (Yahoo sometimes rate-limits or answers one host with a non-JSON page); a failure is logged, not swallowed
      const once = (u) => requestUrl({ url: u, headers: { 'User-Agent': 'Mozilla/5.0' }, throw: false }).then((res) => {
        let json = null;
        try { json = res.json; } catch { /* not JSON */ }
        if (res.status !== 200 || !json) throw new Error(`Yahoo ${res.status}`);
        return json;
      });
      const ask = once(url).catch((e) => {
        console.warn('Vision: price line', symbol, e && e.message);
        return once(url.replace('//query1.', '//query2.'));
      }).catch((e) => { console.warn('Vision: price line', symbol, e && e.message); throw e; });
      YAHOO_CACHE.set(url, ask.then((json) => {
        const pts = parseYahooRange(json);
        if (pts.length < 2) YAHOO_CACHE.delete(url);
        return pts;
      }).catch(() => {
        YAHOO_CACHE.delete(url); // a failed ask is tried again next time
        return [];
      }));
    }
    return YAHOO_CACHE.get(url);
  };
  const strip = (pts) => pts.map(({ ms, price }) => ({ ms, price }));
  const run = async () => {
    const basePts = await fetchYahoo(plan);
    const hasPrice = !t.pnlOnly && Number.isFinite(Number(t.entry));
    const tightTol = hasPrice ? Math.max(15, Math.abs(Number(t.entry)) * 0.0018) : Infinity;
    const baseScore = basePts.length >= 2 ? yahooBarMatchScore(basePts, t, plan) : Infinity;
    if (basePts.length >= 2 && (tf !== 'auto' || !hasPrice || baseScore <= tightTol)) {
      return { symbol, points: strip(basePts), plan };
    }
    if (tf !== 'auto') return { symbol, points: strip(basePts), plan };
    const now = Date.now(), DAY = 86400000, age = now - plan.inMs;
    const held = Math.max(0, (plan.outMs || plan.inMs) - plan.inMs);
    let best = basePts.length >= 2 ? { points: basePts, plan, score: baseScore } : null;
    const evalCandidate = async (candPlan) => {
      const pts = await fetchYahoo(candPlan);
      if (pts.length < 2) return;
      const sc = yahooBarMatchScore(pts, t, candPlan);
      if (!best || sc < best.score) best = { points: pts, plan: candPlan, score: sc };
    };
    // 1. Coarser Yahoo intervals at the same timestamp when 1m wasn't available
    if (basePts.length < 2) {
      for (const [iv, pad, maxAge] of [['5m', 3 * 3600000, 58 * DAY], ['60m', 2 * DAY, 720 * DAY]]) {
        if (iv === plan.interval || age > maxAge) continue;
        await evalCandidate({ inMs: plan.inMs, outMs: plan.outMs, interval: iv, from: plan.inMs - pad, to: Math.min((plan.outMs || plan.inMs) + pad, now) });
        if (best && best.score <= tightTol) return { symbol, points: strip(best.points), plan: best.plan };
      }
    }
    // 2. If logged in New York / UTC time or under an adjacent session calendar day (e.g. Saturday ICT vs Friday US),
    //    match the instrument's real candle bars at the exact entry & exit price
    if (hasPrice && t.date && t.time) {
      const seenMs = new Set([plan.inMs]);
      const addDay = (iso, d) => {
        const dt = new Date(`${iso}T12:00:00Z`);
        dt.setUTCDate(dt.getUTCDate() + d);
        return dt.toISOString().slice(0, 10);
      };
      const shifts = [
        ['America/New_York', 0],
        ['UTC', 0],
        ['local', -1],
        ['America/New_York', -1],
        ['local', 1],
      ];
      for (const [zone, dayDelta] of shifts) {
        const candDate = dayDelta ? addDay(t.date, dayDelta) : t.date;
        const candIn = zone === 'local'
          ? tradeMoments({ date: candDate, time: t.time, duration: t.duration }).inMs
          : wallTimeInZoneMs(candDate, t.time, zone);
        if (!Number.isFinite(candIn) || candIn > now || seenMs.has(candIn)) continue;
        seenMs.add(candIn);
        const candOut = plan.outMs ? candIn + held : null;
        const candPlan = chartPlan({ date: candDate, time: t.time, duration: t.duration, _inMs: candIn, _outMs: candOut }, now, 'auto');
        if (!candPlan) continue;
        const padBefore = plan.inMs - plan.from, padAfter = plan.to - (plan.outMs || plan.inMs);
        const shiftedPlan = { ...candPlan, inMs: candIn, outMs: candOut, from: candIn - Math.max(padBefore, 25 * 60000), to: Math.min((candOut || candIn) + Math.max(padAfter, 25 * 60000), now) };
        await evalCandidate(shiftedPlan);
        if (best && best.score <= tightTol) break;
      }
    }
    const maxAccept = Math.max(30, Math.abs(Number(t.entry)) * 0.003);
    if (best && (best.score <= maxAccept || basePts.length < 2 && Number.isFinite(best.score))) {
      return { symbol, points: strip(best.points), plan: best.plan };
    }
    return { symbol, points: strip(basePts), plan };
  };
  if (cacheKey) {
    if (!YAHOO_CACHE.has(cacheKey)) {
      const p = run().then((res) => { if (!res.points || res.points.length < 2) YAHOO_CACHE.delete(cacheKey); return res; }).catch(() => { YAHOO_CACHE.delete(cacheKey); return { symbol, points: [], plan }; });
      YAHOO_CACHE.set(cacheKey, p);
    }
    return YAHOO_CACHE.get(cacheKey);
  }
  return run();
}

/** Where the entry and the exit sit on the line: the point nearest each moment. Without an exit time, the exit is
 *  the first point after the entry where the price reaches the exit price (moved by the line's own offset from the
 *  trade's prices, as a CFD's price differs a little from its future's). { entry: index, exit: index | -1 }. */
function chartMarks(points, t, plan) {
  if (!points.length || !plan) return { entry: -1, exit: -1 };
  const nearest = (ms) => {
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].ms - ms) < Math.abs(points[best].ms - ms)) best = i;
    return best;
  };
  const entry = nearest(plan.inMs);
  let exit = plan.outMs ? nearest(plan.outMs) : -1;
  if (exit < 0 && Number.isFinite(t.entry) && Number.isFinite(t.exit)) {
    const target = t.exit + (points[entry].price - t.entry);
    for (let i = entry + 1; i < points.length; i++) {
      if ((points[i - 1].price - target) * (points[i].price - target) <= 0) { exit = i; break; }
    }
  }
  return { entry, exit };
}

/** The stretch of the line the card shows, on a scale that stays put however long the day goes on: from a little
 *  before the entry to a little after the exit ('tight', the default) or the wider window the price was asked for
 *  ('wide'). The line is moved to pass through the trade's own entry price (a CFD's future sits a little off it),
 *  and the exact entry and exit, at their own times and prices, are points on it. Returns { points, from, to,
 *  entry, exit } with entry / exit as indexes into points (-1 when not known). */
function chartWindow(points, t, plan, zoom = 'tight') {
  if (!points.length || !plan) return { points, from: 0, to: 0, entry: -1, exit: -1 };
  const end = plan.outMs || plan.inMs, held = Math.max(0, end - plan.inMs), MIN = 60000;
  const asked = { from: Number.isFinite(plan.from) ? plan.from : points[0].ms, to: Number.isFinite(plan.to) ? plan.to : points[points.length - 1].ms };
  if (plan.fixed) zoom = 'wide'; // a chosen timeframe: its own window, sized in bars
  let bar = MIN;
  if (points.length >= 2) {
    const diffs = [];
    for (let i = 1; i < Math.min(points.length, 24); i++) if (points[i].ms > points[i - 1].ms) diffs.push(points[i].ms - points[i - 1].ms);
    if (diffs.length) { diffs.sort((a, b) => a - b); bar = Math.max(MIN, diffs[Math.floor(diffs.length / 2)]); }
  }
  let from = zoom === 'wide' ? asked.from : Math.max(asked.from, plan.inMs - Math.max(held * 0.6, 8 * MIN, 16 * bar));
  let to = zoom === 'wide' ? asked.to : Math.min(end + Math.max(held * 0.35, 4 * MIN, 8 * bar), asked.to);
  let seen = points.filter((p) => p.ms >= from && p.ms <= to);
  if (seen.length < 2) { seen = points.slice(); from = seen[0].ms; to = seen[seen.length - 1].ms; }
  const marks = chartMarks(seen, t, plan);
  const usable = !t.pnlOnly && Number.isFinite(t.entry) && marks.entry >= 0;
  const shift = usable ? t.entry - seen[marks.entry].price : 0;
  const out = seen.map((p) => ({ ms: p.ms, price: p.price + shift }));
  if (!usable) return { points: out, from: out[0].ms, to: out[out.length - 1].ms, ...marks };
  // the exact moments and prices, put on the line (replacing the bar they fall in, without overwriting another mark)
  const place = (ms, price, lockIdx = -1) => {
    let i = out.findIndex((p) => p.ms >= ms);
    if (i < 0) i = out.length;
    if (i !== lockIdx && out[i] && Math.abs(out[i].ms - ms) < MIN / 2) out[i] = { ms, price };
    else {
      const at = lockIdx >= 0 && i <= lockIdx ? lockIdx + 1 : i;
      out.splice(at, 0, { ms: lockIdx >= 0 && out[lockIdx] && ms <= out[lockIdx].ms ? out[lockIdx].ms + 1 : ms, price });
    }
    return out.findIndex((p, idx) => idx !== lockIdx && p.price === price && (lockIdx >= 0 ? idx > lockIdx : p.ms === ms));
  };
  const exitMs = plan.outMs || (marks.exit >= 0 ? seen[marks.exit].ms : null);
  const entry = place(plan.inMs, t.entry);
  const exit = exitMs && Number.isFinite(t.exit) ? place(exitMs, t.exit, entry) : -1;
  return { points: out, from: Math.min(from, out[0].ms), to: Math.max(to, out[out.length - 1].ms), entry, exit };
}

// The card in motion (Export GIF and Export video): the line draws itself from left to right, each mark appears as
// the line reaches it, and the result counts up; then it holds. CHART_DRAW seconds in all.
const CHART_DRAW = 2.6;
/** How far the chart card's motion is (0 → 1) `seconds` into it. */
const chartProgress = (seconds) => Math.max(0, Math.min(1, seconds / CHART_DRAW));
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const easeOut = (x) => 1 - (1 - x) ** 3;

