// ---------- a plan's rules were put right: the accounts that still hold the old number ----------
//
// An account keeps a copy of its plan's rules, so a number put right in the list does not reach it. RULE_CHANGES (src/41d) has one line
// for each number put right. An account whose own copy still holds the old number is told so on its page, and nothing changes before
// the person presses a button. A number typed by hand is not the old number any more, so that account is never asked.
//
// The answer is kept with the account: accountInfo[name].ruleAnswers = { the line's id: 'new' | 'keep' }, and .bought is the day the
// evaluation was bought, where a rule hangs on it.

const NOT_YET = ['not in your rules', 'chưa có trong luật của bạn'];
/** The rule fields in words: [English, Vietnamese, how its value reads, and what "nothing" means there]. */
const RULE_WORDS = {
  target: ['Profit target', 'Mục tiêu lợi nhuận', 'usd'], targetPct: ['Profit target', 'Mục tiêu lợi nhuận', 'pct'],
  maxLoss: ['Max loss', 'Lỗ tối đa', 'usd'], drawdown: ['How the max loss moves', 'Cách mức lỗ tối đa di chuyển', 'drawdown'],
  lockAt: ['Where the max loss line stops', 'Nơi mức lỗ tối đa ngừng dời', 'above', ['it never stops', 'không bao giờ dừng']],
  dailyLoss: ['Daily loss limit', 'Giới hạn lỗ ngày', 'usd'], dailyHard: ['When the daily limit is hit', 'Khi chạm giới hạn lỗ ngày', 'hard', ['trading stops for the day', 'dừng giao dịch trong ngày']],
  dailyAfter: ['Daily loss limit after a profit', 'Giới hạn lỗ ngày sau khi có lãi', 'rules'], dailyTiers: ['Daily loss limit as profit grows', 'Giới hạn lỗ ngày khi lãi tăng', 'rules'],
  dailyScale: ['Daily loss limit from a higher balance', 'Giới hạn lỗ ngày từ số dư cao hơn', 'rules'], dailyEndsAtLock: ['Daily loss limit once the line stops', 'Giới hạn lỗ ngày khi mức max loss dừng', 'yes', ['it stays', 'vẫn còn'], ['it goes away', 'được bỏ']],
  dailyHardBelowStart: ['Daily limit, when under the starting balance', 'Giới hạn lỗ ngày, khi đang dưới vốn gốc', 'yes', ['trading stops for the day', 'dừng giao dịch trong ngày'], ['the account fails', 'mất tài khoản']],
  minDays: ['Trading days needed', 'Số ngày giao dịch cần có', 'count'], minProfitableDays: ['Profitable days needed', 'Số ngày lãi cần có', 'winning'],
  consistency: ['Best day, share of the profit at most', 'Ngày tốt nhất, tối đa bao nhiêu phần lợi nhuận', 'pct'], consistencyCushion: ['Room on the best-day rule', 'Phần nới của luật ngày tốt nhất', 'pct'],
  maxContracts: ['Contracts at most', 'Số hợp đồng tối đa', 'count'], initialContracts: ['Contracts at the start', 'Số hợp đồng lúc đầu', 'count'], maxContractsCap: ['Contracts at most, however much profit', 'Số hợp đồng tối đa dù lãi bao nhiêu', 'count'],
  profitPerContract: ['Profit for one more contract', 'Mức lãi để thêm một hợp đồng', 'usd'], sizeTiers: ['Contracts as profit grows', 'Số hợp đồng khi lãi tăng', 'rules'], microsPerContract: ['Micros in one contract', 'Số micro tính là một hợp đồng', 'count'],
  microsOnly: ['Micros only, at most', 'Chỉ được dùng micro, tối đa', 'count', NOT_YET],
  dailyProfitCap: ['Profit that counts in one day, at most', 'Lãi được tính trong một ngày, tối đa', 'usd'],
  endsAfterDays: ['Days to pass the evaluation', 'Số ngày để qua bài đánh giá', 'count', NOT_YET],
  reviewDayProfit: ['Profit in a day that starts a review', 'Mức lãi ngày bị quỹ xét duyệt', 'usd'],
  newsRule: ['Trading around big news', 'Giao dịch quanh tin lớn', 'news', NOT_YET], newsMinutes: ['Minutes either side of the news', 'Số phút trước và sau tin', 'count'], inactivityDays: ['Days without a trade before it can be closed', 'Số ngày không có lệnh trước khi có thể bị đóng', 'count'],
  payout: ['Payout rules', 'Luật payout', 'policy', NOT_YET],
  'payout.cycle': ['Waiting before a payout', 'Phải chờ trước khi payout', 'cycle'], 'payout.cycle.kind': ['Waiting before a payout', 'Phải chờ trước khi payout', 'cycleKind'], 'payout.cycle.days': ['Days before a payout', 'Số ngày trước khi payout', 'count'],
  'payout.cycle.firstDays': ['Days before the first payout', 'Số ngày trước lần payout đầu tiên', 'count', ['the same as for the later ones', 'bằng các lần sau']], 'payout.cycle.minimumDailyProfit': ['Profit that makes a winning day', 'Mức lãi để tính là ngày thắng', 'usd'],
  'payout.cycle.winningDays': ['Winning days among them', 'Số ngày thắng trong đó', 'count'], 'payout.cycle.anchor': ['The days count from', 'Số ngày tính từ', 'anchor', ['the last payout', 'lần payout trước']],
  'payout.maxBestDayPercent': ['Best day, share of the profit at most, before a payout', 'Ngày tốt nhất, tối đa bao nhiêu phần lợi nhuận trước khi payout', 'pct'], 'payout.maxBestDayPercentSchedule': ['Best day, share of the profit at most, payout by payout', 'Ngày tốt nhất, tối đa bao nhiêu phần lợi nhuận theo từng lần payout', 'percents'],
  'payout.bestDayPayouts': ['Payouts the best-day rule counts for', 'Số lần payout áp dụng luật ngày tốt nhất', 'count', ['all of them', 'tất cả']],
  'payout.minimumRequest': ['Smallest payout', 'Payout nhỏ nhất', 'usd'], 'payout.maximumRequest': ['Largest payout', 'Payout lớn nhất', 'largest'], 'payout.maximumRequest.kind': ['Largest payout', 'Payout lớn nhất', 'word'],
  'payout.maximumRequest.amount': ['Largest payout', 'Payout lớn nhất', 'usd'], 'payout.maximumRequest.amounts': ['Largest payout, one after the other', 'Payout lớn nhất, lần lượt từng lần', 'usds'],
  'payout.maximumRequest.repeatLast': ['The last amount stays for the later payouts', 'Mức cuối giữ cho các lần payout sau', 'yes', ['yes', 'có'], ['yes', 'có'], ['no', 'không']], 'payout.maximumRequest.thenPercentOfProfit': ['Later payouts, share of the profit at most', 'Các lần payout sau, tối đa bao nhiêu phần lợi nhuận', 'pct'],
  'payout.cappedPayouts': ['Payouts with a largest amount of their own', 'Số lần payout có mức tối đa riêng', 'count'],
  'payout.profitSplit': ['Your share', 'Phần bạn nhận', 'split'], 'payout.profitSplit.kind': ['Your share', 'Phần bạn nhận', 'word'], 'payout.profitSplit.percent': ['Your share', 'Phần bạn nhận', 'pct'], 'payout.profitSplit.schedule': ['Your share, one payout after the other', 'Phần bạn nhận, lần lượt từng lần payout', 'percents'],
  'payout.profitSplit.firstAmount': ['Paid out before the share changes', 'Số tiền đã rút trước khi tỉ lệ đổi', 'usd'], 'payout.profitSplit.thenPercent': ['Your share after that', 'Phần bạn nhận sau đó', 'pct'],
  'payout.availability': ['What you can ask for', 'Phần bạn được rút', 'policyPart'], 'payout.availability.kind': ['What you can ask for', 'Phần bạn được rút', 'word'], 'payout.availability.balanceFloor': ['Balance that has to stay', 'Số dư phải giữ lại', 'usd'], 'payout.availability.laterBalanceFloor': ['Balance that has to stay later on', 'Số dư phải giữ lại về sau', 'usd'], 'payout.availability.requestPercent': ['Share of the profit you can ask for', 'Phần lợi nhuận được rút', 'pct'],
  'payout.minimumBalance': ['Balance needed for a payout', 'Số dư cần có để payout', 'usd'], 'payout.minimumBalancePayouts': ['Payouts that need that balance', 'Số lần payout cần số dư đó', 'count', ['all of them', 'tất cả']],
  'payout.minimumCycleProfit': ['Profit needed since the last payout', 'Mức lãi cần có kể từ lần payout trước', 'usd'], 'payout.minimumCycleProfitSchedule': ['Profit needed since the last payout, one after the other', 'Mức lãi cần có kể từ lần payout trước, lần lượt từng lần', 'amounts'],
  'payout.firstPayoutCycleProfitExempt': ['The first payout needs that profit too', 'Lần payout đầu cũng cần mức lãi đó', 'yes', ['yes', 'có'], ['no', 'không']], 'payout.requirePositiveCycleProfitAfterFirst': ['Later payouts need a new profit', 'Các lần payout sau cần có lãi mới', 'yes', ['no', 'không'], ['yes', 'có']],
  'payout.minimumElapsedHours': ['Hours between two payouts', 'Số giờ giữa hai lần payout', 'count'], 'payout.newProfitPercentOfRequest': ['New profit needed, share of what you ask for', 'Lãi mới cần có so với số tiền muốn rút', 'pct'], 'payout.maximumPayouts': ['Payouts at most', 'Số lần payout tối đa', 'count'],
  'payout.lifetimeQualifyingDaysUnlock': ['After many winning days', 'Sau nhiều ngày thắng', 'policyPart'], 'payout.afterPayout': ['After a payout', 'Sau khi payout', 'policyPart'],
  'payout.source': ['The firm\'s payout page', 'Trang payout của quỹ', 'word'],
};
/** The words of a field; of one deeper down, those of the group it stands in. */
function ruleWords(field) {
  for (let f = field; f; f = f.includes('.') ? f.slice(0, f.lastIndexOf('.')) : '') if (RULE_WORDS[f]) return RULE_WORDS[f];
  return ['A rule', 'Một luật', 'word'];
}
/** One value of a rule in words, in the current language. */
function ruleValueText(field, value) {
  const words = ruleWords(field), kind = RULE_WORDS[field] ? words[2] : 'word', say = (pair) => pair[LANG === 'vi' ? 1 : 0], none = say(words[3] || ['none', 'không có']);
  if (Array.isArray(value) && value.length === 2 && value.every((x) => typeof x === 'string')) return say(value); // words of its own, in both languages
  if (value === null || value === undefined || value === '' || (kind === 'yes' && !value && !words[5])) return none;
  const usd = (n) => moneyUsd(Number(n) || 0), list = (xs, f) => xs.map(f).join(', ');
  const whole = (rules, lines) => lines(rules).join(' ');
  switch (kind) {
    case 'usd': return Number(value) ? usd(value) : none;
    case 'pct': return `${value}%`;
    case 'above': return Number(value) ? say([`${usd(value)} above the start`, `${usd(value)} trên số dư ban đầu`]) : say(['at the starting balance', 'tại số dư ban đầu']);
    case 'yes': return value ? say(words[4] || ['yes', 'có']) : say(words[5]);
    case 'hard': return value ? say(['the account fails', 'tài khoản thua']) : none;
    case 'drawdown': return tx(DRAWDOWN_LABELS[value] || String(value));
    case 'news': return tx(NEWS_RULES[value] || String(value));
    case 'winning': return say([`${value.days} of ${usd(value.minProfit)} or more`, `${value.days} ngày, mỗi ngày từ ${usd(value.minProfit)}`]);
    case 'usds': return list(value, usd);
    case 'percents': return list(Array.isArray(value) ? value : value.percents || [], (n) => `${n}%`);
    case 'amounts': return list(value.amounts || [], usd);
    case 'cycle': return payoutCycleWords(value) || say(['no days to wait', 'không phải chờ ngày']);
    case 'cycleKind': return payoutCycleWords({ kind: value }).replace(/undefined /g, '') || say(['no days to wait', 'không phải chờ ngày']);
    case 'anchor': return say(['the first trade', 'lệnh đầu tiên']);
    case 'split': return value.schedule ? list(value.schedule, (n) => `${n}%`) : payoutShareWords(value);
    case 'largest': return value.kind === 'fixed' || value.kind === 'first_fixed_then_none' ? usd(value.amount) : value.kind === 'schedule' ? list(value.amounts || [], usd) : none;
    case 'policy': return whole(value, payoutRuleLines);
    case 'policyPart': return whole({ [field.slice(7)]: value }, (p) => payoutRuleLines(p).slice(1));
    case 'rules': return whole({ stage: 'evaluation', [field]: value }, extraRuleLines);
    default: return typeof value === 'object' ? JSON.stringify(value) : String(value).replace(/_/g, ' ');
  }
}

/** What stands at a field ("lockAt", "payout.cycle.firstDays") of an account's rules or a step's. */
const ruleAt = (rules, field) => field.split('.').reduce((at, k) => (isPlain(at) ? at[k] : undefined), rules);
/** Whether two values of a rule say the same: nothing, null and an empty field are one, 2600 and "2600" too. */
const sameRule = (a, b) => {
  const empty = (x) => x === undefined || x === null || x === '';
  if (empty(a) || empty(b)) return empty(a) && empty(b);
  return typeof a === 'object' || typeof b === 'object' ? sameValue(a, b) : String(a) === String(b);
};
/** `rules` with another value at `field`. The rules given stay as they are. */
function withRule(rules, field, value) {
  const [k, ...rest] = field.split('.'), out = { ...(isPlain(rules) ? rules : {}) };
  const next = rest.length ? withRule(out[k], rest.join('.'), value) : cloneData(value);
  if (next === undefined || next === null) delete out[k]; else out[k] = next;
  return out;
}

const AS_LISTED = { listed: true }; // in RULE_CHANGES: what the list holds there now (a whole set of payout rules, say)
const listStep = (plan, step) => { const found = catalogChallenge(PROP_FIRMS, plan); return (found && found.challenge.steps[step]) || null; };
let RULE_CHANGES_READ = { size: -1, by: new Map() };
/** The lines of RULE_CHANGES for one plan: { id, ids, plan, step, field, old, now, date, link, how }. Where a number was put right twice, the
 *  first line leads to the newest number; `ids` are all the lines that one answer settles. */
function ruleChangesOf(plan) {
  if (RULE_CHANGES_READ.size !== RULE_CHANGES.length) {
    const by = new Map();
    for (const [p, where, old, now, date, link, how] of RULE_CHANGES) {
      const at = where.indexOf(' '), step = Number(where.slice(0, at)), field = where.slice(at + 1), id = `${p}/${where}/${sumOf(JSON.stringify([old, now]))}`; // not the date or the link: one of those put right later asks nobody again
      const held = now === AS_LISTED ? ruleAt((listStep(p, step) || {}).rules, field) : now;
      if (!by.has(p)) by.set(p, []);
      by.get(p).push({ id, ids: [id], plan: p, step, field, old, now: held, raw: held, date, link, how: how || '' });
    }
    for (const lines of by.values()) lines.forEach((c, i) => {
      for (const later of lines.slice(i + 1)) if (later.step === c.step && later.field === c.field && sameRule(later.old, c.now)) Object.assign(c, { ids: [...c.ids, later.id], now: later.now, date: later.date, link: later.link, how: later.how });
    });
    RULE_CHANGES_READ = { size: RULE_CHANGES.length, by, before: new Map() };
  }
  return RULE_CHANGES_READ.by.get(plan) || [];
}
/** The rules of a step on the list as they were before every line of RULE_CHANGES (or those `only` takes). */
function rulesBefore(rules, plan, step, only = () => true) {
  return ruleChangesOf(plan).filter((c) => c.step === step && only(c)).reduceRight((r, c) => (sameRule(ruleAt(r, c.field), c.raw) ? withRule(r, c.field, c.old) : r), rules);
}
/** The payout rules of an account that has none of its own (set up before accounts had them): the list's, as they were before they were
 *  put right. The new ones come with the person's answer, like for everybody else. */
function listedPayoutBefore(plan, step) {
  ruleChangesOf(plan);
  const key = `${plan}/${step}`, kept = RULE_CHANGES_READ.before, at = listStep(plan, step);
  if (!kept.has(key)) kept.set(key, (at && at.stage !== 'evaluation' && rulesBefore(at.rules, plan, step).payout) || null);
  return kept.get(key);
}
const heldRules = (rules) => (rules.payout || rules.stage === 'evaluation' ? rules : { ...rules, payout: payoutPolicyOf(rules) });
const isDay = (x) => /^20\d{2}-\d{2}-\d{2}$/.test(String(x || ''));

/** What an account can still be asked: the numbers put right whose old value its own rules still hold. Not one it answered before, and
 *  not a rule for later buyers when the account is known to be older. */
function openRuleChanges(info) {
  const r = info && info.rules;
  if (!r || !r.challengeId) return [];
  const lines = ruleChangesOf(r.challengeId);
  if (!lines.length) return [];
  const held = heldRules(r), answers = info.ruleAnswers || {};
  return lines.filter((c) => c.step === (Number(r.step) || 0) && !c.ids.some((id) => answers[id]) && !sameRule(c.old, c.now) && sameRule(ruleAt(held, c.field), c.old)
    && !(c.how === 'bought' && isDay(info.bought) && info.bought < c.date));
}
/** The account's rules with the new numbers in: only those fields change. */
const withNewRules = (rules, changes) => changes.reduce((r, c) => withRule(c.field.startsWith('payout.') && !r.payout ? { ...r, payout: heldRules(r).payout } : r, c.field, c.now), rules);
/** Rules as they are for an account bought on `bought`: a rule that only counts for later buyers is not in it. */
const rulesAsBought = (rules, bought) => (isDay(bought) && rules.challengeId ? rulesBefore(rules, rules.challengeId, Number(rules.step) || 0, (c) => c.how === 'bought' && bought < c.date) : rules);
/** Whether the day it was bought matters for a step: a rule that counts for later buyers only, or an evaluation that ends. */
const boughtMatters = (rules) => !!rules && !!rules.challengeId && (positive(rules.endsAfterDays) > 0 || ruleChangesOf(rules.challengeId).some((c) => c.how === 'bought' && c.step === (Number(rules.step) || 0)));
/** 2026-12-22 as people read it: 22 Dec 2026, or 22/12/2026. */
const ruleDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB', { day: '2-digit', month: LANG === 'vi' ? '2-digit' : 'short', year: 'numeric', timeZone: 'UTC' });

/** One number put right, in words: what it was and is, and since when. */
function ruleChangeText(c) {
  const vi = LANG === 'vi', [en, viName] = ruleWords(c.field), day = ruleDay(c.date);
  return {
    name: vi ? viName : en, was: ruleValueText(c.field, c.old), now: ruleValueText(c.field, c.now),
    when: c.how === 'bought' ? (vi ? `Áp dụng cho tài khoản mua từ ${day}. Tài khoản mua trước đó giữ luật cũ.` : `It counts for accounts bought from ${day}. Accounts bought before that keep the old rule.`)
      : c.how === 'since' ? (vi ? `Quỹ áp dụng từ ${day}.` : `The firm's rule since ${day}.`)
        : (vi ? `Đọc trên trang của quỹ ngày ${day}. Không thấy ngày bắt đầu áp dụng ở đó.` : `Read on the firm's page on ${day}. No start date was found there.`),
  };
}

/** Where a firm's own pages disagree about a rule of this step: one line for each, { text, links }. */
function pagesDisagree(rules) {
  if (!rules || !rules.challengeId) return [];
  const step = Number(rules.step) || 0, vi = LANG === 'vi';
  return PAGES_DISAGREE.filter(([plan, where]) => where.startsWith(`${step} `) && (plan.endsWith('*') ? rules.challengeId.startsWith(plan.slice(0, -1)) : plan === rules.challengeId)).map(([, where, a, linkA, b, linkB, date]) => {
    const field = where.slice(where.indexOf(' ') + 1), name = ruleWords(field)[vi ? 1 : 0], read = (x) => ruleValueText(field, x);
    const used = ruleValueText(field, ruleAt((listStep(rules.challengeId, step) || {}).rules, field)), day = ruleDay(date);
    return { links: [linkA, linkB], text: vi ? `Các trang của quỹ nói khác nhau. ${name}: một trang ghi ${read(a)}, trang khác ghi ${read(b)}. Danh sách của Vision ghi ${used}. Đọc ngày ${day}.`
      : `The firm's own pages disagree. ${name}: ${read(a)} on one page, ${read(b)} on another. Vision's list says ${used}. Read on ${day}.` };
  });
}

/** When an evaluation with a fixed length ends: { days, from, on, left, sure }, or null. The day it was bought counts as day one, so the
 *  date is never too late. Without that day it counts from the first trade, which is the latest it can be (`sure` is false). */
function evaluationEnd(rules, bought, firstTrade, today) {
  const days = rules && rules.stage === 'evaluation' && positive(rules.endsAfterDays);
  if (!days) return null;
  const sure = isDay(bought), from = sure ? bought : firstTrade;
  if (!from) return { days, from: '', on: '', left: null, sure: false };
  const on = addDays(from, days - 1);
  return { days, from, on, left: daysBetween(today, on), sure };
}
const EVALUATION_WARN = 14; // days before the end from which it is a warning
/** The end of the evaluation in a few words. */
function evaluationEndText(e) {
  const vi = LANG === 'vi';
  if (!e.on) return vi ? `sau ${e.days} ngày kể từ ngày mua` : `${e.days} days after you bought it`;
  const day = ruleDay(e.on), late = e.sure ? '' : (vi ? ', muộn nhất' : ' at the latest');
  if (e.left < 0) return vi ? `đã hết hạn ngày ${day}` : `it ended on ${day}`;
  return vi ? `${day}${late} · còn ${e.left} ngày` : `${day}${late} · ${e.left} day${e.left === 1 ? '' : 's'} left`;
}
