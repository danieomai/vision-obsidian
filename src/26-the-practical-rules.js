// ---------- the practical rules: news around releases and going quiet, by firm and stage ----------

/** What a firm's own help pages say, for its evaluation and its funded stage: newsRule 'allowed' | 'restricted' (no
 *  new positions in the window) | 'deducted' (profit in the window is taken off) | 'no' (not allowed at all),
 *  newsMinutes either side of a high-impact release, inactivityDays without a trade before an account can be closed,
 *  or inactivityPeriod 'week' (a trade in every Monday-to-Friday week) | 'month' (in every calendar month).
 *  plans: rules of the plans whose id starts with `id`; steps: rules of the steps with that name.
 *  Only what was checked is here; an account's own rules (Rules) win over it. Pages and quotes: docs/firm-sources. */
const FIRM_PRACTICAL = {
  Topstep: { checked: '2026-10-20', source: 'help.topstep.com',
    evaluation: { newsRule: 'restricted', newsMinutes: 5 },
    funded: { newsRule: 'restricted', newsMinutes: 5, inactivityDays: 30 } },
  // read 2026-12-26 on two pages of each firm; a rule that differs by plan is on the plan's own steps instead
  // (MyFundedFutures Pro funded: no news; Earn2Trade Access, FundedNext Futures Direct: a week without a trade)
  MyFundedFutures: { checked: '2026-12-28', source: 'help.myfundedfutures.com', // 7 days: accounts bought one-time from 25 Aug 2026
    evaluation: { newsRule: 'allowed', inactivityDays: 7 },
    funded: { inactivityDays: 7 },
    // Pro's funded rule is on its own steps in the list
    plans: [{ id: 'mffu-rapid-', funded: { newsRule: 'no', newsMinutes: 2 } }, { id: 'mffu-builder-', funded: { newsRule: 'allowed' } },
      { id: 'mffu-signature-', funded: { newsRule: 'allowed' } }] },
  Tradeify: { checked: '2026-12-28', source: 'intercom.help/tradeify',
    evaluation: { newsRule: 'allowed', inactivityDays: 7, inactivityPeriod: 'week' },
    funded: { newsRule: 'allowed', inactivityDays: 7, inactivityPeriod: 'week' } },
  TradeDay: { checked: '2026-12-28', source: 'tradeday.com, tradeday.freshdesk.com',
    evaluation: { newsRule: 'no', newsMinutes: 2, inactivityDays: 30 },
    funded: { newsRule: 'no', newsMinutes: 2, inactivityDays: 30 } },
  'Take Profit Trader': { checked: '2026-12-28', source: 'takeprofittraderhelp.zendesk.com',
    funded: { newsRule: 'no', newsMinutes: 1, inactivityPeriod: 'month' } },
  'Lucid Trading': { checked: '2026-12-28', source: 'support.lucidtrading.com',
    evaluation: { inactivityDays: 30 },
    funded: { inactivityDays: 30 },
    plans: [{ id: 'lucid-daily-', funded: { newsRule: 'no', newsMinutes: 1 } }, ...['lucid-pro-', 'lucid-flex-', 'lucid-direct-']
      .map((id) => ({ id, evaluation: { newsRule: 'allowed' }, funded: { newsRule: 'allowed' } }))] },
  Earn2Trade: { checked: '2026-12-26', source: 'help.earn2trade.com, earn2trade.com',
    evaluation: { newsRule: 'allowed' },
    funded: { newsRule: 'allowed' } },
  Bulenox: { checked: '2026-12-28', source: 'bulenox.com',
    evaluation: { newsRule: 'allowed' },
    funded: { newsRule: 'allowed' },
    steps: { Master: { inactivityDays: 7 } } }, // the rule is stated for the Master Account only
};
/** The idle day from which the card warns: five days before the firm's limit, fewer when the limit is short, so a
 *  7-day rule does not warn after every weekend (7 → day 5, 30 → day 25). */
const inactivityWarnFrom = (days) => days - Math.min(5, Math.max(1, Math.floor(days / 3)));
/** Monday to Friday from `from` to `to`, both counted. */
function weekdaysIn(from, to) {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (new Date(`${d}T00:00:00Z`).getUTCDay() % 6) n++;
  return n;
}
/** Whether an account is close to being closed for not trading, on the date `today`: null, or for a rule of days
 *  { idle, days }, and for a rule of one trade a week or a month { period, left: weekdays left to make it }. A short
 *  rule (10 days or less) warns when two trading days or fewer are left, so a weekend alone never warns. */
function quietWarning(pr, lastTrade, today) {
  if (!lastTrade) return null;
  const period = pr.inactivityPeriod;
  if (period) {
    const at = new Date(`${today}T00:00:00Z`);
    const first = period === 'week' ? addDays(today, -((at.getUTCDay() + 6) % 7)) : `${today.slice(0, 7)}-01`;
    if (lastTrade >= first) return null; // this week's or month's trade is made
    const last = period === 'week' ? addDays(first, 4) : new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    const left = weekdaysIn(today, last);
    return left <= (period === 'week' ? 2 : 5) ? { period, left } : null;
  }
  const days = pr.inactivityDays, idle = daysBetween(lastTrade, today);
  if (!days) return null;
  return (days <= 10 ? weekdaysIn(today, addDays(lastTrade, days)) <= 2 : idle >= inactivityWarnFrom(days)) ? { idle, days } : null;
}
const NEWS_RULES = { allowed: 'Allowed', restricted: 'No new trades around high-impact news', deducted: 'Profit around high-impact news is taken off', no: 'Not allowed around high-impact news' };

/** An account's practical rules: its own, else its firm's for that stage, plan and step.
 *  { newsRule, newsMinutes, inactivityDays } and inactivityPeriod where the rule is one trade a week or month. */
function practicalRules(rules) {
  const r = rules || {};
  const firm = FIRM_PRACTICAL[r.firm] || {};
  const stage = r.stage && r.stage !== 'evaluation' ? 'funded' : 'evaluation';
  const plan = (firm.plans || []).find((x) => String(r.challengeId || '').startsWith(x.id));
  const base = { ...firm[stage], ...(plan && plan[stage]), ...(firm.steps && firm.steps[r.stepName]) };
  const period = Number(r.inactivityDays) ? '' : base.inactivityPeriod; // days typed on the account win
  const pick = (k) => (r[k] !== undefined && r[k] !== null && r[k] !== '' ? r[k] : base[k]);
  return { newsRule: pick('newsRule') || '', newsMinutes: Number(pick('newsMinutes')) || 0, inactivityDays: Number(pick('inactivityDays')) || 0, ...(period ? { inactivityPeriod: period } : {}) };
}

/** A step's rules in one line: target, max loss and how it moves, daily loss, consistency, and for a funded step
 *  the days per payout and the split. */
function rulesSummary(r) {
  if (!r) return '';
  const pay = r.payout || {}, cycle = pay.cycle || {};
  const days = Number(cycle.days) || 0;
  const lock = r.drawdown && r.drawdown !== 'static' && r.lockAt !== null && r.lockAt !== undefined && r.lockAt !== '' ? ` (${tx('stops at')} +${money(Number(r.lockAt) || 0)})` : '';
  return [r.target ? `${money(r.target)} ${tx('target')}` : '',
    r.maxLoss ? `${money(r.maxLoss)} ${tx('max loss')} · ${tx(DRAWDOWN_LABELS[r.drawdown] || '')}${lock}` : '',
    r.dailyLoss ? `${money(r.dailyLoss)} ${tx('daily loss')}` : tx('no daily loss limit'),
    r.consistency ? `${tx('consistency')} ${r.consistency}%` : '',
    days ? (LANG === 'vi' ? `${days} ngày ${/winning|qualifying/.test(cycle.kind || '') ? 'thắng' : 'giao dịch'} mỗi payout` : `${days} ${/winning|qualifying/.test(cycle.kind || '') ? 'winning' : 'trading'} days per payout`) : '',
    pay.profitSplit && pay.profitSplit.percent ? `${tx('split')} ${pay.profitSplit.percent}%` : ''].filter(Boolean).join(' · ');
}

/** The step after an account's current one in its challenge ({ name, stage, rules }), or null at the last step or
 *  without a challenge from the list. */
function nextStepOf(rules, catalog = PROP_FIRMS) {
  if (!rules || !rules.challengeId) return null;
  const found = catalogChallenge(catalog, rules.challengeId);
  const next = found && found.challenge.steps[(Number(rules.step) || 0) + 1];
  return next ? { name: next.name, stage: next.stage, rules: next.rules } : null;
}

/** One plain sentence for what a rule line means (shown on hover). */
function ruleMeaning(key, ch) {
  const r = (ch && ch.rules) || {};
  const vi = LANG === 'vi';
  const lock = r.lockAt !== null && r.lockAt !== undefined && r.lockAt !== '' ? (vi ? ` Nó ngừng dời khi tới số dư ban đầu + ${money(Number(r.lockAt) || 0)}.` : ` It stops moving once it reaches the starting balance + ${money(Number(r.lockAt) || 0)}.`) : '';
  const t = {
    target: vi ? 'Qua bước này khi số dư đóng cửa cao hơn số dư ban đầu chừng này, cùng các luật khác.' : 'You pass when the balance closes this far above the start, with the other rules met.',
    maxLoss: r.drawdown === 'eod' ? (vi ? 'Mức sàn đi theo số dư cuối ngày cao nhất; đỉnh trong ngày không làm nó dời.' : 'The floor follows your highest end-of-day balance; highs during the day don\'t move it.') + lock
      : r.drawdown === 'intraday' ? (vi ? 'Mức sàn đi theo số dư cao nhất của các lệnh đã đóng, kể cả trong ngày.' : 'The floor follows your highest balance on closed trades, during the day too.') + lock
        : (vi ? 'Mức sàn cố định: tài khoản thua khi số dư chạm nó.' : 'A fixed floor: the account fails if the balance reaches it.'),
    dailyLoss: r.dailyHardBelowStart ? (vi ? 'Lỗ chừng này trong một ngày thì dừng tới phiên sau; nếu lúc đó số dư dưới vốn gốc thì tài khoản thua.' : 'Lose this much in one day and trading stops until the next session; if the balance is then under the start, the account fails.')
      : r.dailyHard ? (vi ? 'Lỗ chừng này trong một ngày là tài khoản thua.' : 'Lose this much in one day and the account fails.') : (vi ? 'Lỗ chừng này trong một ngày thì dừng tới phiên sau; tài khoản vẫn còn.' : 'Lose this much in one day and trading stops until the next session; the account stays alive.'),
    days: vi ? 'Số ngày có ít nhất một lệnh cần có trước khi qua bước.' : 'Days with at least one trade you need before you can pass.',
    profitable: vi ? 'Số ngày đóng cửa lãi tối thiểu chừng này cần có.' : 'Days that closed at least this much in profit that you need.',
    size: vi ? 'Số hợp đồng tối đa cùng lúc (micro tính bằng một phần mười).' : 'The most contracts at once (a micro counts as a tenth).',
    inactivity: vi ? 'Quỹ có thể đóng tài khoản sau chừng này ngày không có lệnh.' : 'The firm can close the account after this many days without a trade.',
    inactivityWeek: vi ? 'Quỹ yêu cầu mỗi tuần (thứ Hai đến thứ Sáu) có ít nhất một lệnh.' : 'The firm asks for at least one trade in every Monday-to-Friday week.',
    inactivityMonth: vi ? 'Quỹ yêu cầu mỗi tháng dương lịch có ít nhất một ngày giao dịch.' : 'The firm asks for at least one trading day in every calendar month.',
  };
  return t[key] || '';
}

/** What a trade just logged on `trade.account` brings close, in the current language: ch is the account's
 *  challengeStatus with the trade in. Today's limits only for a trade of the firm's day that is running. [] when nothing is close. */
function tradeWarnings(ch, trade, today = dateNow(), events = []) {
  if (!ch || ch.breachedOn) return []; // a breach has its own notice
  const vi = LANG === 'vi', out = [];
  // a high-impact release close to the trade, where the firm restricts trading around the news
  const pr = practicalRules(ch.rules);
  if (pr.newsRule && pr.newsRule !== 'allowed' && Array.isArray(events) && trade.time) {
    const at = new Date(`${trade.date}T${trade.time}:00`).getTime(), span = (pr.newsMinutes || 5) * 60000;
    const near = events.filter((e) => e.impact === 'High' && (e.country === 'USD' || e.country === 'All') && Math.abs(e.at - at) <= span);
    for (const e of near) {
      const d = new Date(e.at), mins = Math.round(Math.abs(e.at - at) / 60000), when = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const rel = vi ? (mins === 0 ? 'đúng lúc' : `${mins} phút ${e.at > at ? 'sau' : 'trước'}`) : (mins === 0 ? 'right at' : `${mins} min ${e.at > at ? 'after' : 'before'}`);
      out.push(vi ? `${e.title} lúc ${when}, ${rel} lệnh này: ${ch.rules.firm || 'quỹ'} ${tx(NEWS_RULES[pr.newsRule]).toLowerCase()} (±${pr.newsMinutes || 5} phút).` : `${e.title} at ${when}, ${rel} this trade: ${ch.rules.firm || 'the firm'} says ${tx(NEWS_RULES[pr.newsRule]).toLowerCase()} (±${pr.newsMinutes || 5} min).`);
    }
  }
  if ((ch.today ? firmDay(trade, cfdRules(ch.rules)) === ch.today : trade.date === today) && ch.dailyLoss && Number.isFinite(ch.todayRoom)) {
    if (ch.todayRoom <= 0) out.push(vi ? 'Hôm nay đã chạm giới hạn lỗ ngày: dừng giao dịch hôm nay.' : 'Today is at the daily loss limit: stop for the day.');
    else if (ch.todayRoom < ch.dailyLoss * 0.3) out.push(vi ? `Chỉ còn ${money(Math.round(ch.todayRoom))} hôm nay trước giới hạn lỗ ngày.` : `Only ${money(Math.round(ch.todayRoom))} left today before the daily loss limit.`);
  }
  if (ch.maxLoss && Number.isFinite(ch.room) && ch.room > 0 && ch.room < ch.maxLoss * 0.25) out.push(vi ? `Còn ${money(Math.round(ch.room))} trước mức lỗ tối đa.` : `${money(Math.round(ch.room))} left before the max loss.`);
  const over = (ch.oversize || []).find((o) => o.date === trade.date && o.time === trade.time && o.symbol === trade.symbol);
  if (over && over.micros) out.push(over.allowed ? (vi ? `Lệnh này vượt giới hạn khối lượng: tài khoản này được tối đa ${over.micros} micro.` : `This trade was over the size limit: this account may hold ${over.micros} micros at most.`)
    : (vi ? `Lệnh này là hợp đồng lớn: tài khoản này chỉ được dùng micro, tối đa ${over.micros}.` : `This trade was a full-size contract: this account is micros only, ${over.micros} at most.`));
  else if (over) out.push(vi ? `Lệnh này vượt giới hạn khối lượng (tối đa ${over.allowed}).` : `This trade was over the size limit (${over.allowed} allowed).`);
  const today0 = ch.today ? firmDay(trade, cfdRules(ch.rules)) === ch.today : trade.date === today;
  if (ch.dailyProfitCap && today0 && ch.todayPnl >= ch.dailyProfitCap * 0.8) {
    out.push(ch.todayPnl > ch.dailyProfitCap ? (vi ? `Lãi hôm nay đã vượt mức ${money(ch.dailyProfitCap)} được tính trong một ngày.` : `Today's profit is above the ${money(ch.dailyProfitCap)} that counts in one day.`)
      : (vi ? `Còn ${money(Math.round(ch.dailyProfitCap - ch.todayPnl))} nữa là tới mức lãi tối đa được tính hôm nay.` : `${money(Math.round(ch.dailyProfitCap - ch.todayPnl))} left before today's profit stops counting.`));
  }
  if (ch.ends && ch.ends.on && ch.ends.left <= 7 && !ch.ready && trade.date === today) out.push(vi ? `Bài đánh giá hết hạn: ${evaluationEndText(ch.ends)}.` : `The evaluation ends: ${evaluationEndText(ch.ends)}.`);
  if (ch.consistency && !ch.consistencyOk && ch.consistencyShare !== null && (ch.targetHit || (ch.progress || 0) >= 0.8)) {
    out.push(vi ? `Ngày tốt nhất là ${Math.round(ch.consistencyShare)}% lợi nhuận (tối đa ${ch.consistencyLimit}%): chia phần còn lại ra nhiều ngày.` : `Your best day is ${Math.round(ch.consistencyShare)}% of the profit (max ${ch.consistencyLimit}%): spread the rest over more days.`);
  }
  return out;
}

