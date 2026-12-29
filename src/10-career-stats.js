// ---------- career stats: balance, payouts and the profile stat sheet ----------

/** Balance = starting balance + net P&L of the account's trades - payouts taken out. Null when no start is set. */
/** An account's trades, oldest first. A screen asks for the same account's trades many times in one draw (every card,
 *  picker row and badge), so the trades are sorted into accounts once per list of trades and kept with that list.
 *  The list returned is shared: read it, never change it. */
const ACCOUNT_TRADES = new WeakMap();
function accountTrades(trades, name) {
  let index = ACCOUNT_TRADES.get(trades);
  if (!index || index.size !== trades.length) {
    const by = new Map();
    for (const t of trades) { const k = accountName(t), list = by.get(k); if (list) list.push(t); else by.set(k, [t]); }
    for (const list of by.values()) list.sort(byTime);
    index = { size: trades.length, by };
    ACCOUNT_TRADES.set(trades, index);
  }
  return index.by.get(name) || [];
}

function accountBalance(name, trades, accountInfo, payouts) {
  const start = accountInfo && accountInfo[name] ? Number(accountInfo[name].start) : NaN;
  if (!Number.isFinite(start)) return null;
  const net = sumPnl(accountTrades(trades, name));
  const paid = sum((payouts || []).filter((p) => p.account === name).map((p) => p.amount));
  return { start, net, paid, balance: toCent(start + net - paid) };
}
/** The balance and the P&L an Accounts screen shows. With challenge rules (ch) the balance follows the firm's payout rules; the P&L
 *  is always what the trades earned, so a payout does not lower it. Null without a starting balance. */
function accountFigures(name, trades, accountInfo, payouts, ch) {
  return ch ? { balance: ch.balance, net: sumPnl(accountTrades(trades, name)) } : accountBalance(name, trades, accountInfo, payouts);
}

/** The numbers on the lobby's stat sheet, for the accounts in scope. `trades` are already filtered to the scope. */
/** 'funded' or 'eval' (an evaluation / combine). Set per account; until then a name containing "fund" counts as funded. */
function accountKind(name, accountInfo) {
  const kind = accountInfo && accountInfo[name] && accountInfo[name].kind;
  return kind === 'funded' || kind === 'eval' || kind === 'demo' ? kind : /fund/i.test(name) ? 'funded' : 'eval';
}

/** Is the account still alive? An account is blown when you marked it so (accountInfo[name].blown = the date), or
 *  when it has a max loss set and its trades, in order, took it that far below the starting balance at any point.
 *  `room` is what is left before the max loss (null when no max loss is set). The max loss is measured from the
 *  starting balance; it does not trail the way some prop firms' drawdown does. */
function accountStatus(name, trades, accountInfo) {
  const info = (accountInfo && accountInfo[name]) || {};
  const maxLoss = Number(info.maxLoss);
  const hasLimit = Number.isFinite(maxLoss) && maxLoss > 0;
  let net = 0, breachedOn = '';
  for (const t of accountTrades(trades, name)) {
    net = toCent(net + netPnl(t));
    if (hasLimit && !breachedOn && net <= -maxLoss) breachedOn = t.date;
  }
  // an account with challenge rules is also breached by them (trailing max loss, a daily limit that fails it)
  const challenge = info.rules ? challengeStatus(name, trades, accountInfo) : null;
  if (challenge && challenge.breachedOn && (!breachedOn || challenge.breachedOn < breachedOn)) breachedOn = challenge.breachedOn;
  const manual = typeof info.blown === 'string' && info.blown ? info.blown : '';
  const passed = typeof info.passed === 'string' && info.passed ? info.passed : '';
  // if an account was marked passed, an automatic recalculation never turns it into breached: passed wins with a warning
  const passedBreach = !manual && !!passed && !!breachedOn;
  const passedWarningReason = passedBreach ? ((challenge && challenge.breachedOn === breachedOn && challenge.reason) || 'hit the max loss') : '';
  return {
    blown: !!(manual || (!passed && breachedOn)),
    blownOn: manual || (!passed ? breachedOn : ''),
    auto: !manual && !passed && !!breachedOn,
    maxLoss: challenge && challenge.maxLoss ? challenge.maxLoss : hasLimit ? maxLoss : null,
    room: challenge && challenge.maxLoss ? Math.max(0, challenge.room) : hasLimit ? Math.max(0, maxLoss + net) : null,
    passed,
    passedWarning: passedBreach ? breachedOn : '',
    passedWarningReason,
  };
}

/** Warning shown when an account marked passed would count as breached under current rules or trades. */
function passedBreachWarning(st) {
  if (!st || !st.passedWarning) return '';
  return `${tx('Kept as passed — current rules would count this account as breached on')} ${st.passedWarning} (${tx(st.passedWarningReason || 'hit the max loss')}).`;
}

