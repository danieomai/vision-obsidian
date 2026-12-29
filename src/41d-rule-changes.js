// Numbers of the prop firm list that were put right, one line each. An account that still holds the old number is asked about it
// (src/11b); to tell people about a later correction, put the number right in src/41 and add one line here:
//
//   [plan, 'step rule', old number, new number, date, link],
//
// plan: its id in src/41 · 'step rule': the step's place (0 is the first) and the rule's name, as in src/41 · old number: null when the
// rule was not there · new number: AS_LISTED stands for what the list has now · date: the day the firm's page was read ·
// link: the firm's own page. When the page itself gives a date, one more word says what the date is:
//   'bought'  the rule counts for accounts bought from that day; older ones keep the old rule, so the person is asked when they bought
//   'since'   the firm's rule for everybody since that day
const TPT_SIZES = 'https://takeprofittraderhelp.zendesk.com/hc/en-us/articles/15169066911133-Rule-2-Do-Not-Exceed-Maximum-Position-Size';
const FTMO_DEC = 'https://ftmo.com/en/futures/blog/trading-updates/futures-trading-update-22-dec-2026/';
const APEX_EVAL = 'https://apextraderfunding.com/help-center/evaluation-accounts-ea/legacy-evaluation-rules/';
const APEX_PAYOUT = 'https://apextraderfunding.com/help-center/legacy-payouts/legacy-pa-payout-parameters/';
const STELLAR_DAYS = 'https://help.fundednext.com/en/articles/10701585-how-often-will-i-receive-my-performance-reward';
const SIGNATURE = 'https://help.myfundedfutures.com/en/articles/18543937-signature-plans-a-comprehensive-guide';
const E2T_ACCESS = 'https://www.earn2trade.com/access';
const RULE_CHANGES = [
  // Take Profit Trader 150K, PRO+: 12 contracts; test accounts bought before 23 November 2026 keep 15
  ['tpt-150k', '2 maxContracts', 15, 12, '2026-11-23', TPT_SIZES, 'bought'],
  // FTMO Futures, funded: a best-day rule in place of the qualifying days; evaluations and accounts bought before 22 December 2026 keep the days
  ['ftmo-futures-growth-50k', '1 payout.cycle', { kind: 'qualifying_days', days: 4, minimumDailyProfit: 150 }, { kind: 'none' }, '2026-12-22', FTMO_DEC, 'bought'],
  ['ftmo-futures-growth-50k', '1 payout.maxBestDayPercent', null, 40, '2026-12-22', FTMO_DEC, 'bought'],
  ['ftmo-futures-growth-100k', '1 payout.cycle', { kind: 'qualifying_days', days: 4, minimumDailyProfit: 300 }, { kind: 'none' }, '2026-12-22', FTMO_DEC, 'bought'],
  ['ftmo-futures-growth-100k', '1 payout.cycle', { kind: 'qualifying_days', days: 4, minimumDailyProfit: 250 }, { kind: 'none' }, '2026-12-22', FTMO_DEC, 'bought'], // as 1.1.4 had it
  ['ftmo-futures-growth-100k', '1 payout.maxBestDayPercent', null, 40, '2026-12-22', FTMO_DEC, 'bought'],
  ['ftmo-futures-growth-150k', '1 payout.cycle', { kind: 'qualifying_days', days: 4, minimumDailyProfit: 450 }, { kind: 'none' }, '2026-12-22', FTMO_DEC, 'bought'],
  ['ftmo-futures-growth-150k', '1 payout.cycle', { kind: 'qualifying_days', days: 4, minimumDailyProfit: 300 }, { kind: 'none' }, '2026-12-22', FTMO_DEC, 'bought'], // as 1.1.4 had it
  ['ftmo-futures-growth-150k', '1 payout.maxBestDayPercent', null, 40, '2026-12-22', FTMO_DEC, 'bought'],
  ['ftmo-futures-pro-50k', '1 payout.cycle', { kind: 'qualifying_days', days: 5, minimumDailyProfit: 200 }, { kind: 'none' }, '2026-12-22', FTMO_DEC, 'bought'],
  ['ftmo-futures-pro-50k', '1 payout.maxBestDayPercent', null, 50, '2026-12-22', FTMO_DEC, 'bought'],
  ['ftmo-futures-pro-100k', '1 payout.cycle', { kind: 'qualifying_days', days: 5, minimumDailyProfit: 300 }, { kind: 'none' }, '2026-12-22', FTMO_DEC, 'bought'],
  ['ftmo-futures-pro-100k', '1 payout.maxBestDayPercent', null, 50, '2026-12-22', FTMO_DEC, 'bought'],
  ['ftmo-futures-pro-150k', '1 payout.cycle', { kind: 'qualifying_days', days: 5, minimumDailyProfit: 500 }, { kind: 'none' }, '2026-12-22', FTMO_DEC, 'bought'],
  ['ftmo-futures-pro-150k', '1 payout.maxBestDayPercent', null, 50, '2026-12-22', FTMO_DEC, 'bought'],
  // Apex Legacy evaluation: the max loss line does not stop at the drawdown + $100
  ['apex-legacy-25k', '0 lockAt', 1600, null, '2026-12-26', APEX_EVAL],
  ['apex-legacy-50k', '0 lockAt', 2600, null, '2026-12-26', APEX_EVAL],
  ['apex-legacy-100k', '0 lockAt', 3100, null, '2026-12-26', APEX_EVAL],
  ['apex-legacy-150k', '0 lockAt', 5100, null, '2026-12-26', APEX_EVAL],
  ['apex-legacy-250k', '0 lockAt', 6600, null, '2026-12-26', APEX_EVAL],
  ['apex-legacy-300k', '0 lockAt', 7600, null, '2026-12-26', APEX_EVAL],
  // FundedNext Stellar 2-Step: 21 days before the first payout
  ['fundednext-stellar-2step-6k', '2 payout.cycle.firstDays', null, 21, '2026-12-26', STELLAR_DAYS],
  ['fundednext-stellar-2step-15k', '2 payout.cycle.firstDays', null, 21, '2026-12-26', STELLAR_DAYS],
  ['fundednext-stellar-2step-25k', '2 payout.cycle.firstDays', null, 21, '2026-12-26', STELLAR_DAYS],
  ['fundednext-stellar-2step-50k', '2 payout.cycle.firstDays', null, 21, '2026-12-26', STELLAR_DAYS],
  ['fundednext-stellar-2step-100k', '2 payout.cycle.firstDays', null, 21, '2026-12-26', STELLAR_DAYS],
  ['fundednext-stellar-2step-200k', '2 payout.cycle.firstDays', null, 21, '2026-12-26', STELLAR_DAYS],
  // The5ers Futures: the largest payout rises once more
  ['the5ers-futures-25k', '1 payout.maximumRequest.amounts', [750, 875], [750, 875, 1000], '2026-12-26', 'https://the5ers.com/futures-faqs/how-do-payout-caps-scale-across-withdrawal-cycles/'],
  // FFN Steady evaluation: the line stops at +$100
  ['ffn-steady-50k', '0 lockAt', null, 100, '2026-12-26', 'https://app.fundedfuturesnetwork.com/nexus/rules/article-2-5-steady-account'],
  // rules that were missing from the list
  ['apex-legacy-25k', '1 payout', null, AS_LISTED, '2026-12-26', APEX_PAYOUT],
  ['apex-legacy-50k', '1 payout', null, AS_LISTED, '2026-12-26', APEX_PAYOUT],
  ['apex-legacy-100k', '1 payout', null, AS_LISTED, '2026-12-26', APEX_PAYOUT],
  ['apex-legacy-150k', '1 payout', null, AS_LISTED, '2026-12-26', APEX_PAYOUT],
  ['apex-legacy-250k', '1 payout', null, AS_LISTED, '2026-12-26', APEX_PAYOUT],
  ['apex-legacy-300k', '1 payout', null, AS_LISTED, '2026-12-26', APEX_PAYOUT],
  ['mffu-signature-5k', '0 microsOnly', null, 5, '2026-12-26', SIGNATURE],
  ['mffu-signature-5k', '1 microsOnly', null, 5, '2026-12-26', SIGNATURE],
  ['mffu-signature-10k', '0 microsOnly', null, 10, '2026-12-26', SIGNATURE],
  ['mffu-signature-10k', '1 microsOnly', null, 10, '2026-12-26', SIGNATURE],
  ['mffu-signature-20k', '0 microsOnly', null, 20, '2026-12-26', SIGNATURE],
  ['mffu-signature-20k', '1 microsOnly', null, 20, '2026-12-26', SIGNATURE],
  ['e2t-access-25k', '0 endsAfterDays', null, 60, '2026-12-26', E2T_ACCESS],
  ['e2t-access-50k', '0 endsAfterDays', null, 60, '2026-12-26', E2T_ACCESS],
  ['e2t-access-100k', '0 endsAfterDays', null, 60, '2026-12-26', E2T_ACCESS],
  ['e2t-access-150k', '0 endsAfterDays', null, 60, '2026-12-26', E2T_ACCESS],
];

// Rules on which a firm's own pages disagree. The account and its rules window say so in one line, with both numbers:
//   [plan (or 'start-of-id*'), 'step rule', number on one page, that page, number on another, that page, date both were read]
// A number can also be [English words, Vietnamese words]. Take the line out once the firm's pages agree.
const E2T_WITHDRAW = 'https://help.earn2trade.com/en/articles/5452472-what-is-the-withdrawal-policy', E2T_PATH = 'https://www.earn2trade.com/trader-career-path';
const UNTIL_DEC = ['no limit until 31 Dec 2026', 'không giới hạn đến 31/12/2026'], SIGNATURE_PLAN = 'https://myfundedfutures.com/plans/signature';
const FIVERS_DAY = 'https://the5ers.com/futures-faqs/what-consistency-rule-applies-to-pro-accounts/', FIVERS_TRADE = 'https://the5ers.com/futures-faqs/what-are-the-general-rules-for-the-futures-program/';
const PAGES_DISAGREE = [
  ['lucid-daily-*', '0 consistency', 50, 'https://support.lucidtrading.com/en/articles/15998336-luciddaily-consistency', 40, 'https://support.lucidtrading.com/en/articles/16033858-luciddaily-customization', '2026-12-26'],
  ['lucid-pro-25k-dll-on', '0 dailyLoss', null, 'https://support.lucidtrading.com/en/articles/12890122-lucidpro-daily-loss-limit', 600, 'https://support.lucidtrading.com/en/articles/12890069-lucidpro-funded-account', '2026-12-26'],
  ['lucid-pro-25k-dll-on', '1 dailyLoss', null, 'https://support.lucidtrading.com/en/articles/12890122-lucidpro-daily-loss-limit', 600, 'https://support.lucidtrading.com/en/articles/12890069-lucidpro-funded-account', '2026-12-26'],
  ['mffu-builder-150k', '1 payout.maximumRequest.amount', 4500, 'https://help.myfundedfutures.com/en/articles/17035331-builder-plan-150k-comprehensive-guide', 3500, 'https://myfundedfutures.com/plans/builder', '2026-12-26'],
  ['mffu-signature-5k', '1 dailyProfitCap', 2500, SIGNATURE, UNTIL_DEC, SIGNATURE_PLAN, '2026-12-26'],
  ['mffu-signature-10k', '1 dailyProfitCap', 5000, SIGNATURE, UNTIL_DEC, SIGNATURE_PLAN, '2026-12-26'],
  ['mffu-signature-20k', '1 dailyProfitCap', 10000, SIGNATURE, UNTIL_DEC, SIGNATURE_PLAN, '2026-12-26'],
  ['e2t-tcp-50k', '1 payout.cycle.minimumDailyProfit', 150, E2T_WITHDRAW, 100, E2T_PATH, '2026-12-26'],
  ['e2t-tcp-100k', '1 payout.cycle.minimumDailyProfit', 200, E2T_WITHDRAW, 100, E2T_PATH, '2026-12-26'],
  ['the5ers-futures-25k', '1 payout.maxBestDayPercent', ['40% for one day', '40% cho một ngày'], FIVERS_DAY, ['40% for one trade', '40% cho một lệnh'], FIVERS_TRADE, '2026-12-26'],
  ['fundednext-stellar-2step-*', '2 payout.minimumRequest', 20, 'https://help.fundednext.com/en/articles/12673935', 100, 'https://fundednext.com/blog/what-is-fundednext', '2026-12-26'],
];
