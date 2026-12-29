// ---------- Vision's sample journal: made-up trades to explore with, kept apart and removed with one click ----------
// Sample trades are plain trade notes in <folder>/Trades/Sample, on the account "Sample journal" (a demo account), marked
// `sample: true`. They are made only into a journal with no trades of its own, so they never mix with real ones, and Exit
// trashes exactly the files that were made (settings.sampleFiles) and takes out the accounts, costs and payouts it made
// (settings.sampleMade). An account of the journal is never touched: a sample account of that name gets another one.

const SAMPLE_ACCOUNT = 'Topstep 50K XFA';

const SAMPLE_FIRM = 'Topstep', SAMPLE_CHALLENGE = 'topstep-50k-combine-dll';
const SAMPLE_WINS = [24, 18, 30, 22, 26, 20]; // points won on each day's main trade; every day nets over the $150 a qualifying day needs
const SAMPLE_SETUPS = ['GEX Wall Bounce', 'Gamma Flip', 'GEX Wall Break', 'HVN Reaction'];

/** Made-up NQ trades on the given weekdays (ISO dates, oldest first): one winner a day, a small loser with a mistake on
 *  every other day. The first half of the days is the cycle the sample payout was taken after; the second half has the
 *  winning days that make the next payout ready. The newest day stays unreviewed. */
function sampleTrades(days, o = {}) {
  const account = o.account || SAMPLE_ACCOUNT, cfd = !!o.cfd, key = o.key ? `${o.key}-` : '';
  const out = [];
  days.forEach((date, i) => {
    const last = i >= days.length - 1;
    const long = i % 2 === 0, setup = SAMPLE_SETUPS[i % SAMPLE_SETUPS.length];
    const entry = (cfd ? 2650 : 21000) + i * 12, pts = SAMPLE_WINS[i % SAMPLE_WINS.length] * (cfd ? 0.25 : 1);
    const mk = (k, time, dir, exit, mistakes, kept, broke) => ({
      id: `sample-${key}${date}-${k}`, date, time, symbol: cfd ? 'XAUUSD' : 'NQ', direction: dir, entry, exit, stop: dir === 'long' ? entry - (cfd ? 3 : 10) : entry + (cfd ? 3 : 10), qty: 1, pointValue: cfd ? 100 : 20, fees: 4.2,
      account, setups: [setup], tags: ['sample'], mistakes, rulesKept: last ? [] : kept, rulesBroken: last ? [] : broke, reviewed: !last,
      followedPlan: mistakes.length ? false : true, thesis: 'Made-up trade for the sample journal.', notes: '', review: [],
    });
    out.push(mk(0, '09:40', long ? 'long' : 'short', long ? entry + pts : entry - pts, [], ['Wait for the close', 'Stop set'], []));
    if (i % 2 === 1) out.push(mk(1, '10:30', long ? 'short' : 'long', long ? entry + 6 * (cfd ? 0.25 : 1) : entry - 6 * (cfd ? 0.25 : 1), /* against it: a small loss */ [i % 4 === 1 ? 'Early TP' : 'FOMO'], ['Stop set'], ['Wait for the close']));
  });
  return out;
}

/** The sample's account (a 50K Topstep Express Funded account moved up from a Combine), its Combine cost (no activation fee) and the payout it took:
 *  `days` are the trading days, the payout comes out after the first half. All ids start with "sample-" so Exit finds them. */
function sampleAccountData(days) {
  const found = catalogChallenge(PROP_FIRMS, SAMPLE_CHALLENGE);
  const rules = found ? rulesFromStep(found.firm, found.challenge, found.challenge.steps.findIndex((st) => st.stage !== 'evaluation')) : null;
  const info = { start: 50000, kind: 'funded', sample: true, note: 'Sample: moved up from a Combine', ...(rules ? { rules } : {}) };
  // the Combine it came from: a passed account of its own (closed), moved up to the funded one
  const evalRules = found ? rulesFromStep(found.firm, found.challenge, 0) : null;
  const evals = [{ account: 'Topstep 50K Combine', info: { start: 50000, sample: true, passed: days[0], advancedTo: SAMPLE_ACCOUNT, note: '50K Trading Combine', ...(evalRules ? { rules: evalRules } : {}) } }];
  const costs = [{ id: 'sample-cost-eval', date: days[0], account: SAMPLE_ACCOUNT, firm: SAMPLE_FIRM, kind: 'eval', amount: 85, note: '50K Trading Combine' }];
  const payouts = days.length > 1 ? [{ id: 'sample-payout-1', date: days[Math.floor(days.length / 2) - 1], amount: 1000, received: 900, account: SAMPLE_ACCOUNT, firm: SAMPLE_FIRM, note: 'Sample payout' }] : [];
  // payouts from other firms, CFD and futures: each comes from a funded account of its own, with a few winning days before the payout
  const ago = (n) => isoDay(new Date(Date.now() - n * 86400000));
  const extras = [];
  [[150, 'FTMO', 'FTMO 100K', 100000, 2400, 1920, 'ftmo-100k-2step', true], [120, 'The5ers', 'The5ers 50K', 50000, 1350, 1215, 'the5ers-high-stakes-50000', true],
    [95, 'FundedNext', 'FundedNext 50K', 50000, 1800, 1440, 'fundednext-legacy-50k', true], [70, 'Apex Trader Funding', 'Apex 100K', 100000, 2600, 2340, 'apex-100k-eod', false],
    [48, 'Tradeify', 'Tradeify 50K', 50000, 3100, 2480, 'tradeify-growth-50k', false], [26, 'MyFundedFutures', 'MyFundedFutures 50K', 50000, 1500, 1275, 'mffu-pro-50k', false]]
    .forEach(([n, firm, account, start, amount, received, challengeId, cfd], i) => {
      const date = ago(n), tradeDays = lastWeekdays(date, 4), f = challengeId ? catalogChallenge(PROP_FIRMS, challengeId) : null;
      const steps = f ? f.challenge.steps : [];
      const at = steps.findIndex((st) => st.stage !== 'evaluation');
      const r = f && steps.length ? rulesFromStep(f.firm, f.challenge, at >= 0 ? at : steps.length - 1) : null;
      extras.push({ account, cfd, key: `x${i + 2}`, days: tradeDays, info: { start, kind: 'funded', sample: true, note: 'Sample: funded account', ...(r ? { rules: r } : {}) } });
      const er = f && steps.length ? rulesFromStep(f.firm, f.challenge, 0) : null;
      evals.push({ account: account.replace(/ (\d+K)$/, ' $1 Evaluation'), info: { start, sample: true, passed: lastWeekdays(date, 12)[0], advancedTo: account, note: 'Sample: evaluation', ...(er ? { rules: er } : {}) } });
      payouts.push({ id: `sample-payout-x${i + 2}`, date, amount, received, account, firm, note: 'Sample payout' });
    });
  return { info, costs, payouts, extras, evals };
}

/** True while the sample journal is in place. */
const sampleActive = (settings) => !!(settings && settings.sampleFiles && settings.sampleFiles.length);

/** The names the sample's accounts get: their own, or "FTMO 100K · Sample" where the journal has an account of that name. */
function sampleNames(plugin, wanted) {
  const s = plugin.settings, names = {};
  const taken = new Set([...(s.accounts || []), ...Object.keys(s.accountInfo || {}), ...[...(s.payouts || []), ...(s.costs || [])].map((x) => x.account),
    ...(plugin.getTrades(null, true) || []).map((x) => x.trade && x.trade.account)].filter(Boolean).map((n) => daySlug(n).toLowerCase()));
  for (const name of wanted) {
    let free = name;
    for (let n = 1; taken.has(daySlug(free).toLowerCase()); n++) free = `${name} · Sample${n > 1 ? ` ${n}` : ''}`;
    taken.add(daySlug(free).toLowerCase());
    names[name] = free;
  }
  return names;
}

/** A New York date and time as this computer's own: { date, time }. In Sydney 09:40 there is already the next day here. */
function localFromNy(date, time) {
  const at = new Date(nyMoment(date, time)), two = (n) => String(n).padStart(2, '0');
  return { date: isoDay(at), time: `${two(at.getHours())}:${two(at.getMinutes())}` };
}
/** The New York weekdays the sample trades on, the newest one no later than today here, its last trade (10:30) included. */
function sampleDaysUpTo(today, n) {
  const days = lastWeekdays(today, n + 1);
  return localFromNy(days[n], '10:30').date > today ? days.slice(0, n) : days.slice(1);
}

/** Makes the sample journal. Refuses when the journal has trades of its own, unless `force` is set (the sample's own account keeps it apart). Returns the number of trades made, or -1 when refused. */
async function startSample(plugin, force = false) {
  const s = plugin.settings;
  if (sampleActive(s)) return 0;
  if (!force && plugin.getTrades(null, true).length) { notify('Your journal already has trades. The sample would mix with them, so it was not made.'); return -1; }
  const folder = normalizePath(`${s.folder}/Trades/Sample`);
  await plugin.ensureFolder(folder);
  const made = [];
  const sampleDays = sampleDaysUpTo(isoDay(new Date()), 12);
  const acct = sampleAccountData(sampleDays);
  const accounts = [{ account: SAMPLE_ACCOUNT, info: acct.info }, ...acct.extras, ...acct.evals];
  const names = sampleNames(plugin, [...new Set(accounts.map((x) => x.account))]);
  const allTrades = [...sampleTrades(sampleDays), ...acct.extras.flatMap((x) => sampleTrades(x.days, x))].map((t) => ({ ...t, account: names[t.account] }));
  for (const t0 of allTrades) {
    const t = { ...t0, ...localFromNy(t0.date, t0.time) }; // the sample is made on New York's clock and dates: written on the ones here, like every trade
    const path = normalizePath(`${folder}/${tradeFileName(t)}`);
    if (plugin.app.vault.getAbstractFileByPath(path)) continue;
    const file = await plugin.app.vault.create(path, tradeToMarkdown(t, s.folder));
    await plugin.app.fileManager.processFrontMatter(file, (fm) => { fm.sample = true; });
    made.push(file.path);
  }
  s.sampleFiles = made;
  if (!s.accountInfo) s.accountInfo = {};
  for (const x of accounts) s.accountInfo[names[x.account]] = { ...x.info, ...(x.info.advancedTo ? { advancedTo: names[x.info.advancedTo] } : {}) };
  const kept = {};
  for (const key of ['costs', 'payouts']) {
    const used = new Set((s[key] || []).map((x) => String(x.id)));
    const mine = acct[key].map((x) => { let id = x.id; for (let n = 2; used.has(id); n++) id = `${x.id}-${n}`; return { ...x, id, account: names[x.account] }; });
    if (s[key]) s[key].push(...mine); else s[key] = mine;
    kept[key] = mine.map((x) => x.id);
  }
  s.sampleMade = { accounts: accounts.map((x) => names[x.account]), ...kept };
  await plugin.saveData(s);
  plugin.refreshViews();
  return made.length;
}

/** Removes exactly what the sample made: its notes (to the trash), costs, payouts and accounts. An account that got a trade, cost or
 *  payout of one's own since stays, as an ordinary one. */
async function exitSample(plugin) {
  const s = plugin.settings, files = new Set(s.sampleFiles || []);
  // a sample made before the list was kept: its accounts are marked, its costs and payouts have ids of their own
  const made = s.sampleMade || { accounts: Object.keys(s.accountInfo || {}).filter((k) => s.accountInfo[k] && s.accountInfo[k].sample), costs: null, payouts: null };
  const mine = (key) => (x) => (made[key] ? made[key].includes(x.id) : String(x.id).startsWith('sample-'));
  const used = new Set((plugin.getTrades(null, true) || []).filter((x) => x.file && !files.has(x.file.path)).map((x) => x.trade.account));
  for (const path of files) {
    const f = plugin.app.vault.getAbstractFileByPath(path);
    if (f instanceof TFile) await toTrash(plugin.app, f);
  }
  const folder = plugin.app.vault.getAbstractFileByPath(normalizePath(`${s.folder}/Trades/Sample`));
  if (folder instanceof TFolder && !folder.children.length) await toTrash(plugin.app, folder);
  s.sampleFiles = [];
  for (const key of ['costs', 'payouts']) if (s[key]) { const list = s[key].filter((x) => !mine(key)(x)); s[key].splice(0, s[key].length, ...list); for (const x of list) used.add(x.account); }
  for (const name of made.accounts) {
    const info = (s.accountInfo || {})[name];
    if (info && used.has(name)) delete info.sample; else if (info) delete s.accountInfo[name];
  }
  delete s.sampleMade;
  await plugin.saveData(s);
  plugin.refreshViews();
}
