// ---------- Vision Wrapped: the pure parts (which month, its days, the story cards, the seen key, the poster). ----------
const wrSay = (en, vi) => (LANG === 'vi' ? vi : en);
/** The colour fields an on-screen card takes in turn: [background, text, ambient glow, accent]. Every pair reads at 4.5:1 or more. */
const WRAPPED_FIELDS = [
  ['#0b0d12', '#f4f1ea', 'rgba(90,212,154,0.22)', '#5ad49a'],
  ['#f4f1ea', '#0b0d12', 'rgba(29,42,138,0.12)', '#1d2a8a'],
  ['#1d2a8a', '#f4f1ea', 'rgba(130,170,255,0.26)', '#9cc0ff'],
  ['#cfe3d4', '#0b0d12', 'rgba(14,138,82,0.18)', '#0e8a52'],
];
const WRAPPED_NAME = 'Vision Wrapped';
const wrLocale = () => (LANG === 'vi' ? 'vi-VN' : 'en-US');


/** Today's date on the clock the trades' dates use. A trade's date is the wall-clock date as written in its file (or, for a
 *  hand-entered trade, this computer's date); when Import keeps trades in a zone ("Keep the trades in"), their dates are in
 *  that zone. So today is read in that zone when one is set, else on this computer's clock. */
function wrappedToday(zone, now = new Date()) {
  if (!zone) return isoDay(now);
  const ms = now.getTime();
  return new Date(ms + zoneOffsetMinutes(zone, ms) * 60000).toISOString().slice(0, 10);
}

/** The month ('YYYY-MM') before the one `day` is in. */
function wrappedPrevMonth(day) {
  const d = new Date(`${String(day).slice(0, 7)}-01T12:00:00`);
  d.setMonth(d.getMonth() - 1);
  return isoDay(d).slice(0, 7);
}

/** Every month ('YYYY-MM', newest first) that has counted trades, for month-to-month navigation in Wrapped. */
function wrappedMonths(trades) {
  const out = new Set();
  for (const t of trades || []) if (t && t.date && isCounted(t)) out.add(String(t.date).slice(0, 7));
  return [...out].sort().reverse();
}

/** The month Wrapped shows on `day`: the latest finished month with trades; with none, this month so far if it has trades; else ''. */
function wrappedLatestMonth(trades, day) {
  const now = String(day).slice(0, 7), months = wrappedMonths(trades);
  return months.find((m) => m < now) || (months.includes(now) ? now : '');
}

/** "December 2026" (localised); when `day` falls in that month it is still running, so "· so far" follows. */
function wrappedMonthLabel(key, day = '') {
  const name = new Date(`${key}-15T12:00:00`).toLocaleDateString(wrLocale(), { month: 'long', year: 'numeric' });
  return String(day).slice(0, 7) === key ? `${name} · ${wrSay('so far', 'đến nay')}` : name;
}

/** The seen key of a month (the plugin keeps the newest one it has opened in settings.wrappedSeen). */
const wrappedSeenKey = (month) => `vision-wrap-seen-${month}`;

/** The month ('YYYY-MM') a stored seen key names. An old week key ("…-2026-W50", "…-2026-12-07") names no month: '' (unseen). */
function wrappedSeenMonth(stored) {
  const m = /^vision-wrap-seen-(\d{4}-\d{2})$/.exec(String(stored || ''));
  return m ? m[1] : '';
}

/** One scrambled frame of a number: digits settle left to right as t goes 0..1, other characters stay. */
function wrappedFrame(real, t, rand = Math.random) {
  const text = String(real);
  const total = [...text].filter((c) => /\d/.test(c)).length;
  let seen = 0;
  return Array.from(text, (c) => {
    if (!/\d/.test(c)) return c;
    return t >= ++seen / total ? c : String(Math.floor(rand() * 10));
  }).join('');
}

/** The running total after each trade, from 0, as an SVG path (high values up) with its points. */
function wrappedPath(trades, W = 1000, H = 240, P = 14) {
  let sum = 0;
  const pts = [0, ...[...trades].sort(byTime).map((t) => (sum += netPnl(t)))];
  const lo = Math.min(...pts), hi = Math.max(...pts), span = hi - lo || 1;
  const xy = pts.map((v, i) => [P + (i / Math.max(1, pts.length - 1)) * (W - 2 * P), P + (1 - (v - lo) / span) * (H - 2 * P)]);
  return { points: pts, xy, d: xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' '), zero: P + (1 - (0 - lo) / span) * (H - 2 * P) };
}

const wrappedWeekday = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'long' });

/** The counted trades of one month ('YYYY-MM'). */
function wrappedTrades(trades, month) {
  return trades.filter((t) => t && t.date && isCounted(t) && String(t.date).slice(0, 7) === month);
}

/** Each trading day of the month, oldest first: { date, name, net, count, wins, losses, trades }. */
function wrappedDays(monthTrades) {
  const by = new Map();
  for (const t of monthTrades) by.set(t.date, [...(by.get(t.date) || []), t]);
  return [...by.keys()].sort().map((date) => {
    const list = by.get(date);
    const nets = list.map(netPnl);
    return { date, name: wrappedWeekday(date), net: toCent(sum(nets)), count: list.length, wins: nets.filter((n) => vcOutcome(n) === 'win').length, losses: nets.filter((n) => vcOutcome(n) === 'loss').length, trades: list };
  });
}

/** Honest trading persona derived from the month's real stats, discipline rules, and trade rhythm. */
function wrappedArchetype(month, stats, rules, days) {
  const avgPerDay = days.length ? month.length / days.length : month.length;
  const bestNet = month.reduce((m, t) => Math.max(m, netPnl(t)), 0);
  const grossWin = month.filter((t) => vcOutcome(netPnl(t)) === 'win').reduce((s, t) => s + netPnl(t), 0);
  if (avgPerDay <= 2.2 && (stats.winRate >= 60 || (stats.profitFactor && stats.profitFactor >= 2))) {
    return { id: 'sniper', name: wrSay('The Sniper', 'Xạ Thủ'), italic: wrSay('Sniper', 'Xạ Thủ'), line: wrSay(`Few and picked: ${avgPerDay.toFixed(1)} trades a day on average.`, `Ít mà chọn lọc: trung bình ${avgPerDay.toFixed(1)} lệnh mỗi ngày.`) };
  }
  if (rules && rules.pct !== null && rules.pct >= 90) {
    return { id: 'disciplined', name: wrSay('The Disciplined', 'Người Kỷ Luật'), italic: wrSay('Disciplined', 'Kỷ Luật'), line: wrSay(`You kept ${rules.pct}% of your rules this month.`, `Tháng này bạn giữ được ${rules.pct}% quy tắc.`) };
  }
  if (days.length >= 8 && month.length >= 16 && stats.net > 0) {
    return { id: 'builder', name: wrSay('The Builder', 'Người Bền Bỉ'), italic: wrSay('Builder', 'Bền Bỉ'), line: wrSay('Steady daily reps stacked into a winning month.', 'Nhịp giao dịch đều đặn tạo nên tháng có lãi.') };
  }
  if (grossWin > 0 && bestNet / grossWin >= 0.5 && stats.net > 0) {
    return { id: 'closer', name: wrSay('The Closer', 'Người Chốt Hạ'), italic: wrSay('Closer', 'Chốt Hạ'), line: wrSay(`One trade made ${Math.round((bestNet / grossWin) * 100)}% of all you won.`, `Một lệnh mang về ${Math.round((bestNet / grossWin) * 100)}% tổng tiền thắng.`) };
  }
  return { id: 'steady', name: wrSay('The Steady Hand', 'Vững Tay Lái'), italic: wrSay('Steady', 'Vững Vàng'), line: wrSay('No single trade or habit decided this month.', 'Không lệnh hay thói quen nào quyết định cả tháng.') };
}

/** What the archetype rests on, as the figures its picture is drawn from. `average(trades)` writes their average result. */
function wrappedBasis(type, month, days, average) {
  const list = [...month].sort(byTime);
  if (type === 'sniper') return { type, perDay: days.map((d) => [...d.trades].sort(byTime).map(netPnl)) };
  if (type === 'disciplined') return { type, perDay: days.map((d) => rulesKeptStats(d.trades).pct).filter((x) => x !== null) };
  if (type === 'builder') return { type, counts: days.map((d) => d.count) };
  const wins = list.filter((t) => vcOutcome(netPnl(t)) === 'win'), losses = list.filter((t) => vcOutcome(netPnl(t)) === 'loss');
  const sum = (ts) => ts.reduce((a, t) => a + netPnl(t), 0);
  if (type === 'closer') return { type, best: Math.max(0, ...wins.map(netPnl)), gross: sum(wins) };
  const col = (ts, won, label) => ({ won, size: Math.abs(sum(ts) / ts.length), text: average(ts), label });
  return {
    type: 'steady',
    cols: [
      wins.length ? col(wins, true, wrSay('Average win', 'Thắng TB')) : null,
      losses.length ? col(losses, false, wrSay('Average loss', 'Thua TB')) : null,
    ].filter(Boolean),
  };
}

/** The month's big moments for Wrapped: evaluations passed and payouts requested (plain data, so the story stays pure). */
function wrappedAchievements(plugin) {
  const cfg = plugin && plugin.settings ? plugin.settings : {};
  const info = cfg.accountInfo || {};
  return { payouts: Array.isArray(cfg.payouts) ? cfg.payouts : [], passes: passCertificates(Object.keys(info), info) };
}

/** Rich Spotify-Wrapped-style story slides for one month ('YYYY-MM'): Intro, Weekly Rhythm Bars, Signature Setup/Symbol,
 *  Trading Persona, Discipline/Win Rate, and a Shareable Finale Bento Card. `opts.today` marks a month still running. */
function wrappedStory(allTrades, monthKey, cash = money, opts = {}) {
  const month = wrappedTrades(allTrades, monthKey);
  if (!month.length) return { cards: [], count: 0, net: 0, meta: null };
  const days = wrappedDays(month);
  const s = computeStats(month);
  const rules = rulesKeptStats(month, undefined);
  const n = (k) => `${k} ${wrSay(k === 1 ? 'trade' : 'trades', 'lệnh')}`;
  const short = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(wrLocale(), { month: 'short', day: 'numeric' });
  const span = wrappedMonthLabel(monthKey, opts.today);
  const first = new Date(`${monthKey}-01T12:00:00`);
  const tag = first.toLocaleDateString(wrLocale(), { month: 'short' });
  const dim = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const rText = (r) => rLabel(r, 2);
  const rOf = (list) => { const rs = list.map(rMultiple).filter((r) => r !== null && Number.isFinite(r)); return rs.length ? rs.reduce((a, b) => a + b, 0) : null; };
  const sumR = rOf(month);
  const bestDay = days.reduce((a, b) => (b.net > a.net ? b : a));
  const bestTrade = month.reduce((a, b) => (netPnl(b) > netPnl(a) ? b : a), month[0]);

  // Top setup or top symbol (and the ranked lists the Ranking poster prints)
  const setupMap = new Map();
  const symMap = new Map();
  const bump = (map, name, t, net) => {
    const cur = map.get(name) || { name, count: 0, wins: 0, losses: 0, net: 0, list: [] };
    cur.count += 1; cur.net = toCent(cur.net + net); cur.list.push(t);
    const outcome = vcOutcome(net);
    if (outcome === 'win') cur.wins += 1; else if (outcome === 'loss') cur.losses += 1;
    map.set(name, cur);
  };
  for (const t of month) {
    const net = netPnl(t);
    for (const raw of t.setups || []) { const k = String(raw || '').trim(); if (k) bump(setupMap, k, t, net); }
    const sym = String(t.symbol || '').trim().toUpperCase();
    if (sym) bump(symMap, sym, t, net);
  }
  const byUse = (a, b) => b.count - a.count || b.net - a.net;
  const topSetup = [...setupMap.values()].sort(byUse)[0] || null;
  const topSymbol = [...symMap.values()].sort(byUse)[0] || null;
  const val = (net, list) => { const r = opts.useR ? rOf(list) : null; return r !== null ? rText(r) : cash(net); }; // Hide P&L: R, never an amount
  const rankMap = setupMap.size ? setupMap : symMap;
  const rank = {
    label: setupMap.size ? wrSay('Top setups', 'Setup hàng đầu') : wrSay('Top symbols', 'Mã hàng đầu'),
    rows: [...rankMap.values()].sort((a, b) => b.net - a.net).slice(0, 4).map((g) => [g.name, val(g.net, g.list)]),
    dayLabel: wrSay('Best days', 'Ngày tốt nhất'),
    days: [...days].sort((a, b) => b.net - a.net).slice(0, 3).map((d) => [short(d.date), val(d.net, d.trades)]),
  };

  // Mistakes summary
  const misMap = new Map();
  for (const t of month) for (const m of t.mistakes || []) if (String(m).trim()) misMap.set(String(m).trim(), (misMap.get(String(m).trim()) || 0) + 1);
  const topMistake = [...misMap.entries()].sort((a, b) => b[1] - a[1])[0] || null;

  const archetype = wrappedArchetype(month, s, rules, days);
  const pfStr = s.profitFactor !== null && Number.isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : '—';
  const greenDays = days.filter((d) => vcOutcome(d.net) === 'win').length;

  const cards = [];
  // 1. Intro cover
  cards.push({
    kind: 'intro',
    kicker: `${WRAPPED_NAME} · ${tag}`,
    value: span,
    ghost: tag,
    month: monthKey,
    soFar: String(opts.today || '').slice(0, 7) === monthKey,
    cardSub: '', // the facts under the month say the trades and the days
    headline: wrSay('Your month, wrapped', 'Tháng giao dịch của bạn'),
    italic: wrSay('wrapped', 'của bạn'),
    sub: wrSay(`${n(month.length)} across ${days.length} ${days.length === 1 ? 'session day' : 'session days'}.`, `${n(month.length)} trong ${days.length} ngày giao dịch.`),
    bento: [
      [wrSay('Trades', 'Số lệnh'), String(month.length)],
      [wrSay('Winning days', 'Ngày thắng'), `${greenDays}/${days.length}`],
      [wrSay('Win rate', 'Tỷ lệ thắng'), `${Math.round(s.winRate)}%`],
    ],
    trades: month,
  });

  // 2. The nine picture cards (38x): one fact each, drawn from the month's own trades
  const weeks = [];
  for (let from = 1; from <= dim; from += 7) {
    const list = month.filter((t) => Number(String(t.date).slice(8, 10)) >= from && Number(String(t.date).slice(8, 10)) < from + 7);
    if (list.length) weeks.push({ no: weeks.length + 1, trades: list, net: sumPnl(list) });
  }
  cards.push(...wrappedArtCards({ month, days, blocks: weeks, monthName: first.toLocaleDateString(wrLocale(), { month: 'long' }), val, short, hidden: !!opts.useR }));

  // 3. Signature setup or top symbol
  if (topSetup) {
    cards.push({
      kind: 'setup',
      kicker: wrSay('Signature setup', 'Setup chủ lực'),
      value: wrSay(`${Math.round(winRateOf(topSetup.wins, topSetup.losses))}% WR`, `${Math.round(winRateOf(topSetup.wins, topSetup.losses))}% thắng`),
      ghost: `×${topSetup.count}`,
      headline: topSetup.name,
      sub: wrSay(`${n(topSetup.count)} · ${val(topSetup.net, topSetup.list)} net on this setup.`, `${n(topSetup.count)} · ròng ${val(topSetup.net, topSetup.list)} với setup này.`),
      cardSub: '', // said by the facts at the foot
      bento: [
        [wrSay('Taken', 'Số lần'), String(topSetup.count)],
        [wrSay('Won', 'Thắng'), String(topSetup.wins)],
        [wrSay('Net', 'Ròng'), val(topSetup.net, topSetup.list), true],
      ],
      marks: [...topSetup.list].sort(byTime).map(netPnl),
      trades: [],
    });
  } else if (topSymbol) {
    cards.push({
      kind: 'setup',
      kicker: wrSay('Main instrument', 'Mã giao dịch chính'),
      value: `${topSymbol.count}×`,
      ghost: topSymbol.name,
      headline: topSymbol.name,
      sub: wrSay(`${Math.round(winRateOf(topSymbol.wins, topSymbol.losses))}% win rate · ${val(topSymbol.net, topSymbol.list)} net.`, `Tỷ lệ thắng ${Math.round(winRateOf(topSymbol.wins, topSymbol.losses))}% · ròng ${val(topSymbol.net, topSymbol.list)}.`),
      cardSub: '',
      bento: [
        [wrSay('Taken', 'Số lần'), String(topSymbol.count)],
        [wrSay('Won', 'Thắng'), String(topSymbol.wins)],
        [wrSay('Net', 'Ròng'), val(topSymbol.net, topSymbol.list), true],
      ],
      marks: [...topSymbol.list].sort(byTime).map(netPnl),
      trades: [],
    });
  }

  const btNet = val(netPnl(bestTrade), [bestTrade]);

  // 5. Trading Persona (Spotify Wrapped Personality)
  cards.push({
    kind: 'persona',
    kicker: wrSay('Trading archetype', 'Chân dung tháng'),
    value: archetype.name,
    ghost: pfStr !== '—' ? pfStr : `${Math.round(s.winRate)}%`,
    headline: wrSay('Your style this month', 'Phong cách tháng này'), // the archetype is the big word already; not said twice
    italic: archetype.italic,
    sub: archetype.line,
    basis: wrappedBasis(archetype.id, month, days, (list) => {
      const rs = opts.useR ? list.map(rMultiple).filter((r) => r !== null && Number.isFinite(r)) : [];
      return rs.length ? rText(rs.reduce((a, b) => a + b, 0) / rs.length) : cash(sumPnl(list) / list.length);
    }),
    bento: [
      [wrSay('Win rate', 'Tỷ lệ thắng'), `${Math.round(s.winRate)}%`],
      [wrSay('Profit factor', 'Hệ số lợi nhuận'), pfStr],
      [sumR !== null ? wrSay('Net R', 'Tổng R') : wrSay('Best trade', 'Lệnh tốt nhất'), sumR !== null ? rText(sumR) : btNet, sumR === null],
    ],
    trades: [],
  });

  // 6. Discipline / Win rate
  if (rules.pct !== null) {
    cards.push({
      kind: 'rules',
      kicker: wrSay('Discipline', 'Kỷ luật'),
      value: `${rules.pct}%`,
      ghost: `${rules.pct}%`,
      headline: wrSay('Rules kept', 'Giữ quy tắc'),
      sub: topMistake
        ? wrSay(`${rules.kept} of ${rules.total} kept. Most logged mistake: ${topMistake[0]} (×${topMistake[1]}).`, `Giữ ${rules.kept}/${rules.total}. Lỗi ghi nhiều nhất: ${topMistake[0]} (×${topMistake[1]}).`)
        : wrSay(`${rules.kept} of ${rules.total} kept. No mistakes logged.`, `Giữ ${rules.kept}/${rules.total}. Không ghi nhận lỗi nào.`),
      kept: rules.kept,
      total: rules.total,
      trades: [],
    });
  } else {
    cards.push({
      kind: 'rate',
      kicker: wrSay('Execution', 'Thực thi'),
      value: `${Math.round(s.winRate)}%`,
      ghost: `${s.wins}W`,
      headline: wrSay('Win rate', 'Tỷ lệ thắng'),
      sub: wrSay(`${s.wins} won, ${s.losses} lost · Profit factor ${pfStr}.`, `${s.wins} thắng, ${s.losses} thua · Hệ số lợi nhuận ${pfStr}.`),
      marks: month.map(netPnl).sort((a, b) => (vcOutcome(b) === 'win') - (vcOutcome(a) === 'win')), // won first, then the rest
      trades: [],
    });
  }

  // 7a. Big achievements: an evaluation passed or a payout requested this month (only when there is one)
  const ach = opts.achievements || {};
  const inMonth = (x) => String(x.date || '').slice(0, 7) === monthKey;
  const gotPasses = (ach.passes || []).filter(inMonth).sort((a, b) => a.date.localeCompare(b.date));
  const gotPayouts = (ach.payouts || []).filter(inMonth).sort((a, b) => a.date.localeCompare(b.date));
  if (gotPasses.length || gotPayouts.length) {
    const asked = gotPayouts.reduce((t, x) => t + (Number(x.amount) || 0), 0);
    const line = (x, what) => `${short(x.date)} · ${what}${x.firm ? ` · ${x.firm}` : ''}`;
    const lines = [
      ...gotPasses.map((x) => line(x, wrSay('Passed the evaluation', 'Qua đánh giá'))),
      ...gotPayouts.map((x) => line(x, `${wrSay('Payout requested', 'Yêu cầu rút')} ${cash(Number(x.amount) || 0)}`)),
    ];
    const both = gotPasses.length && gotPayouts.length;
    cards.push({
      kind: 'achievement',
      kicker: wrSay('Big moment', 'Cột mốc lớn'),
      value: gotPayouts.length && !opts.useR ? cash(asked) : `${gotPasses.length + gotPayouts.length}×`, // hidden amounts: how many, never a row of dots
      ghost: both ? '★★' : '★',
      headline: both ? wrSay('Passed and paid', 'Qua đánh giá và rút tiền') : gotPayouts.length ? wrSay('Payout requested', 'Đã yêu cầu rút tiền') : wrSay('Evaluation passed', 'Đã qua đánh giá'),
      sub: lines.slice(0, 4).join('  ·  ') + (lines.length > 4 ? `  ·  +${lines.length - 4}` : ''),
      cardSub: '', // each seal says its own date, kind and firm
      moments: [
        ...gotPasses.map((x) => ({ day: x.date, date: short(x.date), what: wrSay('Passed', 'Đã đạt'), line: String(x.firm || '') })),
        ...gotPayouts.map((x) => ({ day: x.date, date: short(x.date), what: wrSay('Payout', 'Rút tiền'), line: [x.firm, opts.useR ? '' : cash(Number(x.amount) || 0)].filter(Boolean).join(' · ') })),
      ].sort((a, b) => String(a.day).localeCompare(String(b.day))),
      trades: [],
    });
  }

  // 7. Shareable Finale Bento Card
  const endVal = opts.useR && sumR !== null ? rText(sumR) : cash(s.net);
  const meta = {
    monthKey,
    label: span,
    tag,
    netText: endVal,
    money: !opts.useR,
    count: month.length,
    daysCount: days.length,
    winRate: `${Math.round(s.winRate)}%`,
    bestDay: val(bestDay.net, bestDay.trades),
    archetype: archetype.name,
    highlight: topSetup ? topSetup.name : (rules.pct !== null ? `${rules.pct}%` : pfStr),
    highlightLabel: topSetup ? wrSay('Top setup', 'Setup chính') : (rules.pct !== null ? wrSay('Rules kept', 'Kỷ luật') : wrSay('Profit factor', 'Hệ số LN')),
    trades: month,
    points: wrappedPath(month).points,
    dim,
    firstDow: (first.getDay() + 6) % 7, // Monday = 0
    dayNets: days.map((d) => ({ d: Number(d.date.slice(8)), net: d.net })),
    rank,
  };
  cards.push({
    kind: 'end',
    kicker: wrSay('That was your month', 'Tổng kết tháng'),
    value: endVal,
    money: true,
    ghost: tag,
    headline: wrSay('Month wrapped', 'Khép lại tháng'),
    sub: wrSay(`${archetype.name} · ${n(month.length)}, ${Math.round(s.winRate)}% win rate.`, `${archetype.name} · ${n(month.length)}, tỉ lệ thắng ${Math.round(s.winRate)}%.`),
    cardSub: archetype.name, // the trades and the win rate are in the facts at the foot
    bento: [
      [wrSay('Trades', 'Số lệnh'), String(month.length)],
      [wrSay('Win rate', 'Tỷ lệ thắng'), `${Math.round(s.winRate)}%`],
      [meta.highlightLabel, meta.highlight],
      [wrSay('Best day', 'Ngày tốt nhất'), val(bestDay.net, bestDay.trades), true],
    ],
    trades: month,
    meta,
  });

  cards.forEach((c, i) => { [c.bg, c.fg, c.glow, c.accent] = WRAPPED_FIELDS[i % WRAPPED_FIELDS.length]; });
  return { cards, count: month.length, net: s.net, meta };
}

/** The poster palettes: [id, label, background, text, accent, glow]. Text on background reads at 4.5:1 or more, accent at 3:1. */
const WRAPPED_POSTER_PALETTES = [
  ['night', 'Night', '#0b0d12', '#f4f1ea', '#5ad49a', 'rgba(90,212,154,0.24)'],
  ['cream', 'Cream', '#f4f1ea', '#0b0d12', '#1d2a8a', 'rgba(29,42,138,0.14)'],
  ['cobalt', 'Cobalt', '#1d2a8a', '#f4f1ea', '#ffd166', 'rgba(130,170,255,0.30)'],
  ['sage', 'Sage', '#cfe3d4', '#0b0d12', '#0e6a40', 'rgba(14,138,82,0.20)'],
  ['ember', 'Ember', '#1a0b08', '#fbeee6', '#ff7a45', 'rgba(255,122,69,0.26)'],
  ['violet', 'Violet', '#1b1030', '#f3ecff', '#c39bff', 'rgba(195,155,255,0.28)'],
  ['ocean', 'Ocean', '#06222b', '#e6f7fa', '#3ed6d0', 'rgba(62,214,208,0.24)'],
  ['rose', 'Rose', '#f6dcdc', '#3a0f1a', '#b01f43', 'rgba(196,38,77,0.18)'],
  ['citron', 'Citron', '#e9f04a', '#101108', '#3b4a00', 'rgba(255,255,255,0.40)'],
];

/** The poster compositions, the type treatments (face, weights, case; only faces the plugin bundles) and the decorations. */
const WRAPPED_VARIANTS = ['numeral', 'calendar', 'curve', 'ranking'];
const WR_INTER = "'TJ Inter', 'TJ Inter Tight', system-ui, sans-serif";
const WRAPPED_TYPES = [
  { id: 'tight', face: () => VC_SANS, head: 800, val: 300, upper: true },
  { id: 'mono', face: () => VC_MONO, head: 600, val: 500, upper: true },
  { id: 'inter', face: () => WR_INTER, head: 900, val: 200, upper: false },
  { id: 'soft', face: () => VC_SANS, head: 500, val: 700, upper: false },
];
/** How Wrapped is lettered in each theme: its face, and the weight of the big line. The colours stay the person's own. */
const WRAPPED_FACES = {
  liquidMidnight: { face: VC_SANS, head: 800 },
  liquidMonopo: { face: "'TJ Onest', 'TJ Inter', sans-serif", head: 500 },
  liquidApplePro: { face: "-apple-system, BlinkMacSystemFont, 'TJ Inter', sans-serif", head: 700 },
  liquidCursor: { face: "'TJ JetBrains Mono', ui-monospace, monospace", head: 600 },
  liquidTrueLab: { face: VC_SANS, head: 400 },
};
const wrappedFace = () => WRAPPED_FACES[brandThemeOf(null)];

const WRAPPED_DECOR = ['rings', 'grain', 'stripes', 'blobs', 'none'];

/** A small stable hash (FNV-1a with a final mix) of a string: the same text always gives the same number. */
function wrappedHash(str) {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16;
  return h >>> 0;
}

/** One person's look for a month: palette, layout, type and decoration, each picked on its own from hash(seed, month, shuffle).
 *  The same seed and month always give the same look; another seed or month usually gives another. `shuffle` is the dialog's offset. */
function wrappedLook(seed, monthKey, shuffle = 0) {
  const base = `${seed || ''}|${monthKey || ''}|${Number(shuffle) || 0}`;
  const pick = (salt, n) => wrappedHash(`${base}|${salt}`) % n;
  return {
    palette: WRAPPED_POSTER_PALETTES[pick('palette', WRAPPED_POSTER_PALETTES.length)][0],
    variant: WRAPPED_VARIANTS[pick('layout', WRAPPED_VARIANTS.length)],
    type: pick('type', WRAPPED_TYPES.length),
    decor: WRAPPED_DECOR[pick('decor', WRAPPED_DECOR.length)],
  };
}

/** The person's seed: a random string made once and kept in the settings (never a name or an email). */
function wrappedSeed(plugin) {
  const st = plugin && plugin.settings;
  if (!st) return '';
  if (!st.wrappedSeed) {
    st.wrappedSeed = Array.from({ length: 12 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('');
    if (plugin.saveData) plugin.saveData(st);
  }
  return st.wrappedSeed;
}

/** Paints a poster's decoration under the text: rings, grain, stripes, soft blobs or nothing. Seeded, so it is the same each time.
 *  Its lines and dots stop short of the words (`c.clear`: the boxes they sit in). */
function wrappedDecor(ctx, kind, W, H, c) {
  const clear = () => {
    for (const [x, y, w, h] of c.clear || []) { ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(x, y, w, h); ctx.clip('evenodd'); }
  };
  let r = c.seed || 1;
  const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
  const wash = (x, y, rad, col) => { const g = ctx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  if (kind === 'rings') {
    wash(W * 0.82, H * 0.18, Math.max(W, H) * 0.6, c.glow);
    ctx.save(); clear();
    ctx.strokeStyle = vcAlpha(c.accent, 0.22); ctx.lineWidth = Math.max(2, W * 0.002);
    for (const k of [0.22, 0.36, 0.52]) { ctx.beginPath(); ctx.arc(W * 0.86, H * 0.18, W * k, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  } else if (kind === 'grain') {
    ctx.save(); clear();
    ctx.fillStyle = vcAlpha(c.fg, 0.1);
    for (let i = 0; i < 900; i++) ctx.fillRect(rnd() * W, rnd() * H, 2.5, 2.5);
    ctx.restore();
  } else if (kind === 'stripes') {
    ctx.save(); clear();
    ctx.strokeStyle = vcAlpha(c.accent, 0.12); ctx.lineWidth = Math.max(2, W * 0.004);
    for (let x = -H; x < W; x += W * 0.07) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + H, 0); ctx.stroke(); }
    ctx.restore();
  } else if (kind === 'blobs') {
    wash(W * (0.15 + rnd() * 0.3), H * 0.15, W * 0.7, c.glow);
    wash(W * (0.6 + rnd() * 0.3), H * 0.85, W * 0.7, c.glow);
  }
}

/** The look the recap's picture takes when none is picked: the person's own. Their story already has a calendar card, so
 *  a seed that would pick the calendar takes one of the other three; the calendar stays there to be chosen. */
function wrappedEndVariant(seed, monthKey, shuffle = 0) {
  const own = wrappedLook(seed, monthKey, shuffle).variant;
  if (own !== 'calendar') return own;
  const rest = WRAPPED_VARIANTS.filter((v) => v !== 'calendar');
  return rest[wrappedHash(`${seed || ''}|${monthKey || ''}|${Number(shuffle) || 0}|end`) % rest.length];
}

/** Renders a card onto `canvas` for any Wrapped slide (`card`) or the recap (`meta`). Each person's card is their own: the
 *  palette, type treatment and decoration come from wrappedLook(o.seed, month, o.shuffle); the dialog can override the
 *  palette (o.palette). Every plain card has its own picture (38y); the recap has one of four (o.variant picks it).
 *  4:5 Poster (1080x1350) and 9:16 Story (1080x1920). Returns { picture, marks }: what was drawn. */
function drawWrappedShareCard(canvas, cardOrMeta, o = {}) {
  if (cardOrMeta && cardOrMeta.kind === 'art') return drawWrappedArt(canvas, cardOrMeta, o.meta || {}, o);
  const isMeta = cardOrMeta && !cardOrMeta.kind && cardOrMeta.netText !== undefined;
  const meta = o.meta || (isMeta ? cardOrMeta : {});
  const card = isMeta ? {
    kind: 'end',
    kicker: wrSay('That was your month', 'Tổng kết tháng'),
    value: cardOrMeta.netText,
    headline: wrSay('Month wrapped', 'Khép lại tháng'),
    sub: `${cardOrMeta.count} ${wrSay(cardOrMeta.count === 1 ? 'trade' : 'trades', 'lệnh')}`,
    bento: [
      [wrSay('Win rate', 'Tỷ lệ thắng'), cardOrMeta.winRate],
      [cardOrMeta.highlightLabel, cardOrMeta.highlight],
      [wrSay('Best day', 'Ngày tốt nhất'), cardOrMeta.bestDay],
      [wrSay('Archetype', 'Phong cách'), cardOrMeta.archetype],
    ],
    trades: cardOrMeta.trades || [],
    points: cardOrMeta.points || [],
  } : cardOrMeta;
  const end = card.kind === 'end';
  const scene = end ? null : WR_SCENES[card.kind];
  const look = wrappedLook(o.seed, meta.monthKey, o.shuffle);
  const variant = !end ? '' : WRAPPED_VARIANTS.includes(o.variant) ? o.variant : wrappedEndVariant(o.seed, meta.monthKey, o.shuffle);
  const ty = WRAPPED_TYPES[look.type];
  const own = brandThemeOf(null) !== 'liquidMidnight';
  const face = own ? wrappedFace().face : ty.face(); // base Vision's type is the person's own; the other themes bring theirs
  const corner = shapeNow().art;
  const cs = (x) => (ty.upper ? String(x).toUpperCase() : String(x));

  const W = o.w || 1080, H = o.h || 1350;
  canvas.width = W; canvas.height = H;
  const real = canvas.getContext('2d');
  const floor = vcFloor(Math.min(W, H));
  real.vcFloor = floor;
  const slide = o.palette === 'slide' && card.bg ? [null, null, card.bg, card.fg, card.accent || card.fg, card.glow || 'rgba(255,255,255,0.12)'] : null;
  const pal = slide || WRAPPED_POSTER_PALETTES.find((x) => x[0] === o.palette) || WRAPPED_POSTER_PALETTES.find((x) => x[0] === look.palette);
  const [, , bg, fg, accent, glow] = pal;
  const softLine = vcAlpha(fg, 0.2);
  const lit = wrLit(bg, accent);
  const mutedFg = wrMuted(fg, lit);
  const accentInk = wrTone(accent, lit, fg); // the accent as small text

  const u = Math.min(W, H) / 100;
  const pad = Math.round(u * 7.8);
  const innerW = W - pad * 2;
  const micro = Math.max(floor, Math.round(u * 2.05));
  const hair = Math.max(1, Math.round(u * 0.15));
  const holder = o.holder ? `@${String(o.holder).replace(/^@/, '')}` : '';

  /** Lays the whole card out on `ctx`; `rects` gathers where the words are. */
  const lay = (ctx, rects) => {
    const kit = wrKit(ctx, { fg, bg, accent, face, head: ty.head, upper: ty.upper, u, floor, rects });
    const note = (w, y, h) => rects.push([w, y, h, micro * 1.5]);
    const label = (text, x, y, size, colour, align = 'left', width = 0) => {
      const wide = vcLabel(ctx, text, x, y, size, colour, align, width);
      note((align === 'right' ? x - wide : x) - u, y - size * 1.05, wide + u * 2);
      return wide;
    };
    const line = (text, x, y, size, weight, colour, family = face) => {
      ctx.font = `${weight} ${size}px ${family}`; ctx.fillStyle = colour; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(text, x, y, innerW);
      rects.push([x - u, y - size * 0.98, Math.min(innerW, ctx.measureText(text).width) + u * 2, size * 1.28]);
    };

    // 2. Top colophon & rule; the month is written here and nowhere else (the opening has it in its picture)
    const topY = pad + micro;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const markW = drawBrand(ctx, pad, topY, Math.round(micro * 1.2), fg);
    note(pad - u, topY - micro * 1.2, markW + u * 2);
    const corner1 = card.kind === 'intro' ? (card.soFar ? wrSay('So far', 'Đến nay') : '') : meta.label || '';
    const rightW = corner1 ? label(corner1, W - pad, topY, micro, mutedFg, 'right', innerW * 0.6) : 0;
    label('Wrapped', pad + markW + micro * 0.7, topY, micro, mutedFg, 'left', Math.max(micro * 6, innerW - markW - rightW - micro * 2.4));
    ctx.fillStyle = softLine;
    ctx.fillRect(pad, topY + u * 2.3, innerW, hair);

    // 3. The holder at the foot, over it the strip of facts
    const footY = H - pad;
    if (holder) label(holder, pad, footY, micro, mutedFg, 'left', innerW);
    let items = Array.isArray(card.bento) ? card.bento.slice(0, 4) : [];
    if (variant === 'ranking') { // the lists name the top setup and the best day already
      const listed = [wrSay('Top setup', 'Setup chính'), wrSay('Best day', 'Ngày tốt nhất')];
      items = items.filter(([name]) => !listed.includes(name));
    }
    const strip = wrStripLayout(ctx, items, face, { x: pad, width: innerW, u, floor });
    const floorY = holder ? footY - micro - u * 2.8 : footY;
    const specY = strip ? floorY - strip.h : floorY;
    if (strip) {
      ctx.fillStyle = softLine;
      ctx.fillRect(pad, specY, innerW, hair);
      wrStripDraw(kit, strip, specY);
    }

    // 4. The stage between the colophons
    const stageTop = topY + u * 6.5;
    const stageBottom = strip ? specY - u * 3.5 : floorY - (holder ? u : 0);
    const valStr = String(card.value || '');
    const headText = cs(card.headline || '');
    const subText = String(card.cardSub !== undefined ? card.cardSub : card.sub || '');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (card.kind !== 'intro') label(card.kicker || '', pad, stageTop + micro, micro, accentInk, 'left', innerW);

    /** The headline at `y` (two lines when it is long), then the sub in up to two. Returns the y just below. */
    const headSub = (y, headMax) => {
      const small = Math.max(floor, Math.round(u * 3.9));
      let hs = vcFit(ctx, headText, (s) => `${ty.head} ${s}px ${face}`, headMax, innerW, small);
      ctx.font = `${ty.head} ${hs}px ${face}`;
      const heads = wrLines(ctx, headText, innerW, 2);
      heads.forEach((ln, i) => line(ln, pad, y + i * hs * 1.16, hs, ty.head, fg));
      let at = y + (heads.length - 1) * hs * 1.16;
      if (subText) {
        const size = Math.max(floor, Math.round(u * 2.9));
        ctx.font = `400 ${size}px ${face}`;
        const lines = wrLines(ctx, subText, innerW, 2);
        lines.forEach((ln, i) => line(ln, pad, at + u * 4.8 + i * size * 1.38, size, 400, mutedFg));
        at += u * 4.8 + (lines.length - 1) * size * 1.38;
      }
      return at + u * 1.2;
    };
    /** The kicker is up; value, headline and sub under it. Returns the y just below. */
    const header = (valMax) => {
      const valSize = vcFit(ctx, valStr, (s) => `${ty.val} ${s}px ${face}`, valMax, innerW);
      const valY = stageTop + micro + u * 3.6 + valSize * 0.92;
      line(valStr, pad, valY, valSize, ty.val, accentInk);
      // Vietnamese hangs marks under the value and stacks them over the headline: the gap grows until they clear
      const headMax = Math.round(u * 5.4);
      ctx.font = `${ty.val} ${valSize}px ${face}`;
      const hangs = ctx.measureText(valStr).actualBoundingBoxDescent || 0;
      ctx.font = `${ty.head} ${headMax}px ${face}`;
      const stands = ctx.measureText(headText).actualBoundingBoxAscent || 0;
      return headSub(valY + Math.max(u * 6.6, hangs + stands + u * 1.2), headMax);
    };

    if (card.kind === 'intro') {
      // the month itself, as large as the stage allows, under one line that says what this is
      const below = headSub(stageTop + u * 4.6, Math.round(u * 5.4));
      return { picture: 'scene:intro', marks: scene(kit, { x: pad, y: below + u * 3, w: innerW, h: stageBottom - below - u * 3 }, { ...card, month: card.month || meta.monthKey }) };
    }
    if (scene) {
      const below = header(Math.round(u * 11));
      const said = wrNote(card);
      const size = floor;
      ctx.font = `400 ${size}px ${face}`;
      const notes = said ? wrLines(ctx, said, innerW, 2) : [];
      const noteTop = stageBottom - (notes.length ? (notes.length - 1) * size * 1.38 + size : 0);
      notes.forEach((ln, i) => line(ln, pad, noteTop + size * 0.86 + i * size * 1.38, size, 400, mutedFg));
      const top = below + u * 3;
      const marks = scene(kit, { x: pad, y: top, w: innerW, h: Math.max(u * 12, (notes.length ? noteTop - u * 3 : stageBottom) - top) }, card);
      return { picture: card.kind === 'persona' ? `scene:persona:${(card.basis || {}).type}` : `scene:${card.kind}`, marks };
    }

    if (variant === 'numeral') {
      // (a) The value, as big as the poster allows, filling the poster's width without leaving it.
      const textTop = stageBottom - u * 14;
      const room = textTop - (stageTop + micro + u * 4) - u * 3;
      ctx.font = `${ty.head} 100px ${face}`;
      const fit = (100 * innerW) / Math.max(1, ctx.measureText(valStr).width);
      const size = Math.max(u * 6, Math.min(H * 0.42, fit, room / 0.74));
      line(valStr, pad, stageTop + micro + u * 4 + room / 2 + size * 0.37, size, ty.head, accentInk);
      headSub(textTop + u * 6, Math.round(u * 5.4));
    } else {
      const below = header(Math.round(u * (variant === 'curve' ? 13 : 9.5)));
      const top = below + u * 3.5;
      if (variant === 'calendar') {
        // (b) The month's days in mono: a won day is solid, a lost day outlined, a quiet day bare.
        const dim = meta.dim || 30, first = meta.firstDow || 0;
        const byDay = new Map((meta.dayNets || []).map((x) => [x.d, x.net]));
        const rows = Math.ceil((first + dim) / 7);
        const cw = innerW / 7, gap = Math.max(4, u * 0.6);
        const headH = micro * 1.6;
        const ch = Math.max(micro * 1.5, Math.min(cw * 0.9, (stageBottom - top - headH) / rows));
        const gTop = stageBottom - rows * ch;
        const onAccent = contrastRatio(accent, bg) >= 4.5 ? bg : contrastInk(accent);
        for (let c = 0; c < 7; c++) {
          const wd = new Date(2024, 0, 1 + c).toLocaleDateString(wrLocale(), { weekday: 'narrow' });
          label(wd, pad + c * cw + gap * 2.4, gTop - micro * 0.7, micro, mutedFg, 'left', cw - gap * 3);
        }
        for (let d = 1; d <= dim; d++) {
          const idx = first + d - 1, x = pad + (idx % 7) * cw + gap / 2, y = gTop + Math.floor(idx / 7) * ch + gap / 2;
          const w = cw - gap, h = ch - gap, net = byDay.get(d);
          ctx.font = `500 ${micro}px ${VC_MONO}`;
          if (net > 0) { ctx.fillStyle = accent; waPill(ctx, x, y, w, h, Math.min(w, h) * corner); ctx.fill(); }
          else if (net < 0) { ctx.strokeStyle = fg; ctx.lineWidth = Math.max(2, u * 0.28); waPill(ctx, x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth, Math.min(w, h) * corner); ctx.stroke(); }
          ctx.fillStyle = net > 0 ? onAccent : net < 0 ? fg : mutedFg;
          ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(String(d), x + gap * 2.2, y + h / 2);
          if (!(net > 0)) rects.push([x + gap, y + h / 2 - micro * 0.7, micro * 1.6, micro * 1.4]);
        }
        ctx.textBaseline = 'alphabetic';
      } else if (variant === 'curve') {
        // (c) The month's running P&L as one thick line, edge to edge.
        const pts = meta.points && meta.points.length > 1 ? meta.points : (card.points && card.points.length > 1 ? card.points : wrappedPath(card.trades || []).points);
        if (pts && pts.length >= 2) {
          const lw = Math.max(8, u * 1.5), y0 = top + lw, y1 = stageBottom - lw;
          let lo = Math.min(0, ...pts), hi = Math.max(0, ...pts);
          if (!(hi > lo)) hi = lo + 1;
          const X = (i) => (i / (pts.length - 1)) * W, Y = (v) => y1 - ((v - lo) / (hi - lo)) * (y1 - y0);
          ctx.fillStyle = softLine;
          ctx.fillRect(0, Math.round(Y(0)), W, hair);
          ctx.strokeStyle = accent; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
          ctx.beginPath();
          pts.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
          ctx.stroke();
          ctx.fillStyle = fg;
          ctx.beginPath(); ctx.arc(X(pts.length - 1) - lw, Y(pts[pts.length - 1]), lw * 1.1, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        // (d) Best setups (or symbols) and best days, set as a typographic list.
        const rk = meta.rank || { rows: [], days: [] };
        const sections = [[rk.label, rk.rows], [rk.dayLabel, rk.days]].filter((s) => s[1] && s[1].length);
        const count = sections.reduce((a, s) => a + s[1].length, 0);
        if (count) {
          const head = micro + u * 3, between = u * 2.4;
          const spare = stageBottom - top - sections.length * head - (sections.length - 1) * between;
          // a short stage lists fewer rows rather than packing them under the text's floor
          const shown = sections.map(([title, rows]) => [title, [...rows]]);
          let total = count;
          while (total > shown.length && spare / total < u * 5.4) { shown.reduce((a, b) => (b[1].length > a[1].length ? b : a))[1].pop(); total -= 1; }
          const rh = Math.min(u * 8.6, spare / total);
          let y = top + Math.max(0, (spare - total * rh) / 2);
          shown.forEach(([title, rows], n) => {
            y += n ? between : 0;
            label(title, pad, y + micro, micro, mutedFg, 'left', innerW);
            y += head;
            rows.forEach(([name, value], k) => {
              const base = y + rh * 0.68;
              ctx.fillStyle = softLine; ctx.fillRect(pad, y - u * 0.4, innerW, hair);
              label(String(k + 1).padStart(2, '0'), pad, base, micro, mutedFg);
              const vSize = vcFit(ctx, String(value), (s) => `${ty.val} ${s}px ${face}`, Math.round(Math.min(u * 4.6, rh * 0.66)), innerW * 0.38);
              ctx.font = `${ty.val} ${vSize}px ${face}`;
              const vW = Math.min(innerW * 0.38, ctx.measureText(String(value)).width);
              ctx.fillStyle = accentInk; ctx.textAlign = 'right';
              ctx.fillText(String(value), W - pad, base, innerW * 0.38);
              rects.push([W - pad - vW - u, base - vSize, vW + u * 2, vSize * 1.3]);
              const room = innerW - u * 8 - vW - u * 3;
              const nSize = vcFit(ctx, cs(name), (s) => `${ty.head} ${s}px ${face}`, Math.round(Math.min(u * 4.8, rh * 0.68)), room);
              ctx.font = `${ty.head} ${nSize}px ${face}`;
              line(vcClip(ctx, cs(name), room), pad + u * 8, base, nSize, ty.head, fg);
              y += rh;
            });
          });
        }
      }
    }
    return { picture: `end:${variant}`, marks: [] };
  };

  // the words' places first, so the decoration's lines and dots can stop short of them
  const rects = [];
  if (['rings', 'grain', 'stripes'].includes(look.decor)) lay(wrDry(canvas, real), rects);
  // 1. The field and its decoration (under everything)
  real.fillStyle = bg;
  real.fillRect(0, 0, W, H);
  wrappedDecor(real, look.decor, W, H, { fg, accent, glow, seed: wrappedHash(`${o.seed}|${meta.monthKey}`), clear: rects });
  if (o.glass) vcGlass(real, W, H, readableOn(bg) !== '#ffffff', false);
  return lay(real, []);
}
