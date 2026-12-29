// ---------- trophy room: what you have won, and the certificates to prove it ----------

const CERT_EXT = /^(png|jpe?g|webp|gif|pdf)$/i;
const CERT_MAX_BYTES = 15 * 1024 * 1024;

/** Accounts: one card per account with its challenge — the steps, and the current step's target, max loss, daily
 *  limit, days, consistency and position size — and its status, with buttons to mark it breached or advance it. */
/** One account at a glance, opened from its card on the Accounts screen: the numbers, its balance over time, the
 *  rules, and for funded accounts the payout rules and a payout request that comes off the account's balance. */
class AccountOverviewModal extends ThemedModal {
  constructor(app, plugin, account) {
    super(app);
    this.plugin = plugin;
    this.account = account;
    this.amount = '';
    this.date = isoDay(new Date());
    this.anyway = false; // record a payout although the rules say not yet
  }
  onOpen() {
    this.modalEl.addClass('tvj-account-modal');
    this.render();
  }
  render() {
    this.keepScroll(() => this.draw());
  }
  draw() {
    const { contentEl } = this;
    contentEl.empty();
    const plugin = this.plugin, settings = plugin.settings, a = this.account;
    const info = (settings.accountInfo || {})[a] || {};
    const all = plugin.getTrades();
    const trades = all.map((x) => x.trade);
    const own = all.filter((x) => accountName(x.trade) === a).sort((x, y) => byTime(x.trade, y.trade));
    const st = accountStatus(a, trades, settings.accountInfo);
    const ch = challengeStatus(a, trades, settings.accountInfo);
    const funded = isFundedAccount(a, settings.accountInfo);
    const state = st.blown ? 'breached' : st.passed ? 'passed' : funded && ch && ch.payout && ch.payout.eligible ? 'payout' : !funded && ch && ch.ready ? 'ready' : 'active';
    const headSide = accountHeader(contentEl, a, ch, state, settings.accountInfo, plugin.canRenameAccount(a) ? () => plugin.askRenameAccount(a, (name) => { this.account = name; this.render(); }) : null);
    if (state === 'breached') contentEl.createEl('p', { cls: 'tvj-neg', text: st.auto && ch && ch.reason ? `Breached on ${st.blownOn} — ${ch.reason}.` : `Marked breached on ${st.blownOn}.` });
    else if (state === 'passed' && st.passedWarning) contentEl.createEl('p', { cls: 'tvj-warn', text: passedBreachWarning(st) });
    ruleNotice(contentEl, plugin, a, trades, () => this.render());
    // the challenge's stages (a passed evaluation and the step it led to): switch between them to see each one's
    // overview — its numbers, rules, payouts and group
    const chain = stageChain(a, settings.accountInfo);
    if (chain.length > 1) {
      const tabs = contentEl.createDiv({ cls: 'tvj-stage-tabs', attr: { role: 'tablist' } });
      for (const stage of chain) {
        const b = tabs.createEl('button', { cls: `tvj-stage-tab${stage === a ? ' is-active' : ''}`, attr: { role: 'tab', 'aria-selected': String(stage === a), title: stage } });
        b.createSpan({ cls: 'tvj-stage-step', text: stageLabel(stage, settings.accountInfo) });
        b.createSpan({ cls: 'tvj-stage-name', text: stage });
        b.addEventListener('click', () => { if (stage !== this.account) { this.account = stage; rerender(this); } });
      }
    }
    // its group: a passed evaluation's next step, or any account, can be moved (to Funded, say)
    const grouped = contentEl.createDiv({ cls: 'tvj-account-group' });
    grouped.createSpan({ cls: 'tvj-muted', text: tx('Group') });
    plugin.groupSelect(grouped, groupOf(settings.groups, a), async (g) => { await plugin.moveAccountToGroup(a, g); this.render(); });

    // the numbers
    const s = computeStats(own.map((x) => x.trade));
    const bal = ch || accountBalance(a, trades, settings.accountInfo, settings.payouts);
    const mine = (settings.payouts || []).filter((x) => x.account === a);
    const tiles = dialogStrip(contentEl);
    const tile = (label, value, cls, sub) => { dialogTile(tiles, label, value, { tone: cls, sub }); };
    if (bal) tile('Balance', money(Math.round(bal.balance)), '', `started at ${money(Math.round(bal.start))}`);
    tile('Net P&L', money(Math.round(s.net)), s.net < 0 ? 'tvj-neg' : 'tvj-pos', `${s.trades} trades · ${s.winRate.toFixed(0)}% win`);
    tile('Payouts', money(Math.round(sum(mine.map(payoutReceived)))), mine.length ? 'tvj-pos' : '', `${mine.length} taken${mine.length ? ` · ${money(Math.round(sum(mine.map((x) => Number(x.amount) || 0))))} off the account` : ''}`);
    if (ch && ch.maxLoss) tile('Room to max loss', money(Math.round(Math.max(0, ch.room))), ch.room < ch.maxLoss * 0.25 ? 'tvj-neg' : '', `line ${money(Math.round(ch.line))}`);
    const costs = (settings.costs || []).filter((x) => x.account === a).sort((p, q) => String(q.date).localeCompare(String(p.date)));
    tile('Spent', cents(sum(costs.map((x) => Number(x.amount) || 0))), '', costs.length ? costs.map((x) => tx(COST_KINDS[x.kind] || COST_KINDS.other)).join(' · ') : 'no costs added');

    if (own.length) this.curve(contentEl, own, ch, mine, bal ? bal.start : 0);

    const grid = contentEl.createDiv({ cls: 'tvj-overview-grid' });
    const rules = grid.createDiv({ cls: 'tvj-card' });
    rules.createDiv({ cls: 'tvj-card-title', text: 'Rules' });
    if (ch) { ruleLines(rules, ch); boughtRow(rules, plugin, a, ch, () => this.render()); disagreeLines(rules, ch.rules); }
    // what the next step asks for, while still in the evaluation
    const nextStep = ch && ch.rules && ch.rules.stage === 'evaluation' ? nextStepOf(ch.rules, plugin.challengeCatalog || PROP_FIRMS) : null;
    if (nextStep) rules.createEl('p', { cls: 'tvj-muted tvj-next-step', text: `${LANG === 'vi' ? 'Khi tới' : 'Once'} ${nextStep.name}: ${rulesSummary(nextStep.rules)}` });
    if (!ch) rules.createEl('p', { cls: 'tvj-muted', text: 'No challenge rules yet.' });
    if (funded && state !== 'passed') this.payoutBox(grid.createDiv({ cls: 'tvj-card' }), a, ch, state);

    // payouts taken and recent trades
    if (mine.length) {
      const box = contentEl.createDiv({ cls: 'tvj-card' });
      box.createDiv({ cls: 'tvj-card-title', text: 'Payout history' });
      for (const x of [...mine].sort((p, q) => String(q.date).localeCompare(String(p.date)))) {
        const row = box.createDiv({ cls: 'tvj-row' });
        row.createSpan({ text: `${x.date} · ${money(Number(x.amount) || 0)} off the account` });
        const right = row.createSpan();
        right.createSpan({ cls: 'tvj-pos', text: `${money(payoutReceived(x))}${Number.isFinite(x.split) ? ` (${Math.round(x.split * 10) / 10}%)` : ''}` });
        right.createEl('button', { text: '×', attr: { 'aria-label': 'Delete this payout' } }).addEventListener('click', async () => {
          settings.payouts = settings.payouts.filter((y) => y.id !== x.id);
          await plugin.saveData(settings);
          plugin.refreshViews();
          this.render();
        });
      }
    }
    // what the account cost: the evaluation, activation fees, resets
    const spent = contentEl.createDiv({ cls: 'tvj-card' });
    const spentHead = spent.createDiv({ cls: 'tvj-card-head' });
    spentHead.createDiv({ cls: 'tvj-card-title', text: 'Costs' });
    const preset = { account: a, kind: costs.length ? 'reset' : funded ? 'activation' : 'eval' };
    spentHead.createEl('button', { text: '+ Cost' }).addEventListener('click', () => new CostModal(this.app, plugin, preset, () => rerender(this)).open());
    if (!costs.length) spent.createEl('p', { cls: 'tvj-muted', text: 'What this account cost you: the evaluation, an activation fee, resets. Costs count in the challenge tracker on the Accounts screen.' });
    for (const x of costs) costRow(spent, x, () => new CostModal(this.app, plugin, x, () => rerender(this)).open());
    const recent = contentEl.createDiv({ cls: 'tvj-card' });
    recent.createDiv({ cls: 'tvj-card-title', text: 'Recent trades' });
    if (!own.length) recent.createEl('p', { cls: 'tvj-muted', text: 'No trades on this account yet.' });
    for (const x of own.slice(-10).reverse()) {
      const t = x.trade;
      const row = recent.createDiv({ cls: 'tvj-row tvj-pick' });
      const left = row.createSpan();
      left.createSpan({ text: `${t.date} ${t.time} · ${t.symbol} ` });
      left.createSpan({ cls: `tvj-side ${t.direction === 'long' ? 'is-long' : 'is-short'}`, text: t.direction });
      row.createSpan({ cls: netPnl(t) < 0 ? 'tvj-neg' : 'tvj-pos', text: money(Math.round(netPnl(t) * 100) / 100) });
      row.addEventListener('click', () => { this.close(); plugin.openInSide(x.file); });
    }
    accountButtons(contentEl.createDiv({ cls: 'tvj-options tvj-account-buttons' }), this.app, plugin, a, ch, state, funded, info, () => this.render(), headSide, headSide);
  }

  /** Balance after every trade and payout, with the max-loss line and the target. */
  curve(root, own, ch, payouts, start) {
    const events = [...own.map((x) => ({ key: `${x.trade.date} ${x.trade.time}`, delta: netPnl(x.trade) })),
      ...payouts.filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x.date))).map((x) => ({ key: `${x.date} 99`, delta: -(Number(x.amount) || 0), payout: true }))]
      .sort((p, q) => p.key.localeCompare(q.key));
    let b = start;
    const points = [{ v: start }, ...events.map((e) => ({ v: (b += e.delta), payout: e.payout }))];
    const lines = [];
    if (ch && ch.maxLoss) lines.push({ v: ch.line, cls: 'tvj-ov-limit' });
    if (ch && ch.target) lines.push({ v: ch.start + ch.target, cls: 'tvj-ov-target' });
    const vals = [...points.map((x) => x.v), ...lines.map((x) => x.v)];
    const min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
    const W = 640, H = 170, pad = 8;
    const x = (i) => pad + (i / (points.length - 1 || 1)) * (W - pad * 2);
    const y = (v) => pad + ((max - v) / span) * (H - pad * 2);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('class', 'tvj-ov-chart');
    const add = (tag, attrs) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v)); svg.appendChild(el); };
    for (const l of lines) add('line', { x1: pad, x2: W - pad, y1: y(l.v), y2: y(l.v), class: l.cls, 'vector-effect': 'non-scaling-stroke' });
    add('polyline', { points: points.map((pt, i) => `${x(i).toFixed(1)},${y(pt.v).toFixed(1)}`).join(' '), class: 'tvj-ov-line', 'vector-effect': 'non-scaling-stroke' });
    points.forEach((pt, i) => { if (pt.payout) add('circle', { cx: x(i), cy: y(pt.v), r: 4, class: 'tvj-ov-payout' }); });
    const box = root.createDiv({ cls: 'tvj-card tvj-ov-card' });
    const head = box.createDiv({ cls: 'tvj-card-head' });
    head.createDiv({ cls: 'tvj-card-title', text: 'Balance' });
    const key = head.createDiv({ cls: 'tvj-ov-key tvj-muted' });
    if (ch && ch.maxLoss) key.createSpan({ cls: 'is-limit', text: 'max loss' });
    if (ch && ch.target) key.createSpan({ cls: 'is-target', text: 'target' });
    if (payouts.length) key.createSpan({ cls: 'is-payout', text: 'payout' });
    box.appendChild(svg);
  }

  /** The payout rules checked one by one, and the request form. */
  payoutBox(box, a, ch, state) {
    box.createDiv({ cls: 'tvj-card-title', text: 'Payout' });
    const pc = ch && ch.payout;
    if (!pc) {
      box.createEl('p', { cls: 'tvj-muted', text: 'This account has no payout rules. Pick its prop firm and step under Rules, or record a payout the firm already paid.' });
      this.anyway = true;
    } else {
      const list = box.createDiv({ cls: 'tvj-checks' });
      for (const c of pc.checks) {
        const row = list.createDiv({ cls: `tvj-check ${c.ok ? 'is-ok' : 'is-no'}` });
        row.createSpan({ cls: 'tvj-check-mark', text: c.ok ? '✓' : '✗' });
        const name = row.createSpan({ text: c.label });
        row.createSpan({ cls: 'tvj-check-value', text: c.value });
        if (c.calc) consistencyCalc({ box: row, name }, c.calc); // the payout's consistency: the same calculator, on this cycle
      }
      const share = payoutShare(pc, 0);
      box.createEl('p', { cls: pc.eligible ? 'tvj-pos' : 'tvj-muted', text: pc.eligible && pc.capUnlisted
        ? (LANG === 'vi' ? `Payout lần ${pc.nth} đã mở: có ${money(pc.max)} để rút (ít nhất ${money(pc.min)}). Quỹ còn giới hạn số tiền của lần này, hãy xem trang của quỹ trước. Bạn nhận ${share}%.`
          : `Payout ${pc.nth} is open: ${money(pc.max)} is there to ask for (at least ${money(pc.min)}). The firm also limits how much this payout can be: check its page first. You keep ${share}%.`)
        : pc.eligible ? `Payout ${pc.nth} is open: up to ${money(pc.max)}${pc.min ? ` (at least ${money(pc.min)})` : ''}. You keep ${pc.split}%.`
        : `Payout ${pc.nth} is not open yet: every line above needs a ✓. You keep ${pc.split}%.` });
      const afterLine = payoutRuleLines(pc.policy).find((l) => /^(?:After a payout|Sau mỗi lần payout)/.test(l));
      if (afterLine) box.createEl('p', { cls: 'tvj-muted', text: afterLine });
    }
    if (state === 'breached') return;
    const open = (pc && pc.eligible) || this.anyway;
    const split = (n) => (pc ? payoutShare(pc, n) : 100);
    if (!this.amount && pc && pc.eligible && !pc.capUnlisted) this.amount = String(pc.max);
    const form = box.createDiv({ cls: 'tvj-payout-form' });
    const amount = form.createEl('input', { cls: 'tvj-payout-amount', attr: { type: 'number', min: '0', step: '0.01', placeholder: 'Amount ($)', value: this.amount, 'aria-label': 'Amount ($)' } });
    const date = form.createEl('input', { cls: 'tvj-date', attr: { type: 'date', value: this.date, 'aria-label': 'Date' } });
    const go = form.createEl('button', { cls: 'mod-cta', text: 'Request payout' });
    const keep = box.createDiv({ cls: 'tvj-muted tvj-payout-keep' });
    const preview = () => {
      const n = Number(amount.value);
      keep.setText(Number.isFinite(n) && n > 0 ? `${money(n)} comes off the account; you receive ${money(Math.round(n * split(n)) / 100)}.` : '');
      go.disabled = !open || !(Number.isFinite(n) && n > 0);
    };
    amount.addEventListener('input', () => { this.amount = amount.value; preview(); });
    date.addEventListener('change', () => { this.date = date.value; });
    preview();
    go.addEventListener('click', async () => {
      const n = Math.round(Number(amount.value) * 100) / 100;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value)) { notify('Pick the date of the payout.'); return; }
      if (pc && pc.eligible && !this.anyway && (n > pc.max + 1e-9 || n < pc.min - 1e-9)) { notify(`The rules allow ${pc.min ? `${money(pc.min)} to ` : 'up to '}${money(pc.max)} now.`); return; }
      const received = await this.plugin.recordPayout(a, n, date.value, split(n));
      notify(`Payout recorded: ${money(n)} off ${a}, ${money(received)} to you.`);
      this.amount = '';
      this.anyway = false;
      this.render();
    });
    if (pc && !pc.eligible && !this.anyway) box.createEl('button', { cls: 'tvj-link', text: 'The firm paid it already? Record it anyway' }).addEventListener('click', () => { this.anyway = true; rerender(this); });
  }
  onClose() {
    this.contentEl.empty();
  }
}

class AccountsView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.tab = 'accounts';
    this.trackerPeriod = 'all';
  }
  getViewType() { return ACCOUNTS_VIEW_TYPE; }
  getDisplayText() { return tx('Accounts'); }
  getIcon() { return 'shield-check'; }
  async onOpen() {
    this.register(keepLocalized(this.contentEl));
    playEnter(this.contentEl);
    this.render();
    this.plugin.watchData(this, () => this.render());
  }
  render() {
    const root = this.contentEl;
    root.empty();
    root.addClass('tvj-dashboard');
    const head = root.createDiv({ cls: 'tvj-head' });
    this.plugin.renderNav(head, ACCOUNTS_VIEW_TYPE);
    root.addClass('tvj-lq-page');
    this.renderLiquid(root);
  }



}

/** One cost as a row: date, type (and account), note; a click opens it for editing. */
function costRow(parent, x, onOpen, withAccount) {
  const row = parent.createDiv({ cls: 'tvj-row tvj-pick tvj-cost-row', attr: { title: tx('Edit this cost') } });
  const left = row.createSpan();
  left.createSpan({ text: [x.date, tx(COST_KINDS[x.kind] || COST_KINDS.other), withAccount ? x.account : '', withAccount && x.firm ? x.firm : ''].filter(Boolean).join(' · ') });
  if (x.note) left.createSpan({ cls: 'tvj-muted tvj-cost-note', text: x.note });
  row.createSpan({ cls: 'tvj-neg', text: cents(-(Number(x.amount) || 0)) });
  row.addEventListener('click', onOpen);
}

/** Funded accounts take payouts and have no next stage to advance to: set as Funded, or on a funded step of a challenge. */
function isFundedAccount(name, accountInfo) {
  const info = (accountInfo && accountInfo[name]) || {};
  return accountKind(name, accountInfo) === 'funded' || !!(info.rules && info.rules.stage && info.rules.stage !== 'evaluation');
}
const ACCOUNT_STATES = { active: 'Active', ready: 'Ready to advance', payout: 'Payout ready', passed: 'Passed', breached: 'Breached' };
/** Name, status, firm and the challenge's steps (used by the account cards and the overview). */
/** The stages of one challenge an account belongs to, first to last: the steps linked by Advance to next stage
 *  (each new step keeps `from`, the passed one `advancedTo`). Just [account] when it was never advanced. */
function stageChain(account, accountInfo = {}) {
  const chain = [account];
  for (let a = account, seen = new Set([account]); accountInfo[a] && accountInfo[a].from && !seen.has(accountInfo[a].from);) { a = accountInfo[a].from; seen.add(a); chain.unshift(a); }
  for (let a = account, seen = new Set(chain); accountInfo[a] && accountInfo[a].advancedTo && !seen.has(accountInfo[a].advancedTo);) { a = accountInfo[a].advancedTo; seen.add(a); chain.push(a); }
  return chain;
}
/** What a stage is called in the switcher: its step's name (Trading Combine, Express Funded…), else eval / funded. */
const stageLabel = (name, accountInfo = {}) => {
  const info = accountInfo[name] || {};
  return (info.rules && info.rules.stepName) || (info.kind === 'funded' ? tx('Funded') : tx('Evaluation'));
};

/** The balance as the card's headline: "$1,511" big with ".22" dimmed, and the net P&L on the right. */
/** An amount in `el` with its cents dimmed ($52,301.50), as the account cards show a balance. */
/*  With a `key`, the number rolls like an odometer from the last amount shown under that key (from zero the first
 *  time), each digit sliding to its new place, then settles back into plain text. */
function withCents(el, amount, key) {
  const full = money(Math.round(amount * 100) / 100);
  const dot = full.lastIndexOf('.');
  const whole = dot < 0 ? full : full.slice(0, dot), cents = dot < 0 ? '.00' : full.slice(dot);
  const plain = () => { el.empty(); el.appendText(whole); el.createSpan({ cls: 'tvj-acct-cents', text: cents }); };
  const before = key ? ROLLED.get(key) : undefined;
  if (key) ROLLED.set(key, whole + cents);
  if (!key || before === whole + cents || motionLevel() === 'still' || typeof requestAnimationFrame !== 'function') { plain(); return el; }
  el.setAttribute('aria-label', whole + cents);
  el.addClass('tvj-rolling');
  const strips = [];
  let host = el;
  rollPlan(before || '', whole + cents).forEach((p, i, plan) => {
    if (i === whole.length) host = el.createSpan({ cls: 'tvj-acct-cents' });
    if (p.to === null) { host.appendText(p.ch); return; }
    const cell = host.createSpan({ cls: 'tvj-roll', attr: { 'aria-hidden': 'true' } });
    cell.createSpan({ cls: 'tvj-roll-sizer', text: p.ch });
    const strip = cell.createSpan({ cls: 'tvj-roll-strip' });
    for (let d = 0; d < 10; d++) strip.createSpan({ text: String(d) });
    strip.style.transform = `translateY(${-p.from * 10}%)`;
    strips.push([strip, p.to, plan.length - 1 - i]);
  });
  // the next frame starts the slide; the far right lands first and each digit to its left a beat later
  window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
    for (const [strip, to, fromRight] of strips) {
      strip.style.transition = `transform ${ROLL_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1) ${Math.min(fromRight, 8) * 35}ms`;
      strip.style.transform = `translateY(${-to * 10}%)`;
    }
  }));
  // hand-off: the glow fades back in (tvj-settling) and the light sweep picks up mid-rest (tvj-rolled), so nothing jumps
  window.setTimeout(() => {
    el.addClass('tvj-settling', 'tvj-rolled'); el.removeClass('tvj-rolling'); el.removeAttribute('aria-label'); plain();
    window.setTimeout(() => el.removeClass('tvj-settling'), 600);
  }, ROLL_MS + 8 * 35 + 120);
  return el;
}
const ROLLED = new Map(); // key → the amount last shown, so the next draw rolls from it
const ROLL_MS = 900;
/** How each character of `next` rolls: a digit starts from the one in the same place counted from the right in
 *  `prev` (or 0) and lands on its own; anything else ($ , . −) just stands. */
function rollPlan(prev, next) {
  const old = [...prev], chars = [...next];
  return chars.map((ch, i) => {
    if (!/[0-9]/.test(ch)) return { ch, from: null, to: null };
    const o = old[old.length - (chars.length - i)];
    return { ch, from: o && /[0-9]/.test(o) ? Number(o) : 0, to: Number(ch) };
  });
}

function accountHeader(el, a, ch, state, accountInfo, onRename, opts = {}) {
  const head = el.createDiv({ cls: 'tvj-card-head' });
  const title = head.createDiv({ cls: 'tvj-account-title' });
  const firmLogo = ch && ch.rules && FIRM_LOGOS[ch.rules.firm];
  if (firmLogo) title.createEl('img', { cls: 'tvj-acct-logo', attr: { src: firmLogo, alt: '' } });
  title.createDiv({ cls: 'tvj-hero-title', text: a });
  if (onRename) {
    const pencil = title.createEl('button', { cls: 'tvj-rename', attr: { 'aria-label': 'Rename this account' } });
    setIcon(pencil, 'pencil');
    pencil.addEventListener('click', (e) => { e.stopPropagation(); onRename(); });
  }
  // the right side: the status, with room before it for a button (the overview puts Mark breached there)
  const side = head.createDiv({ cls: 'tvj-account-head-side' });
  if (opts.group) side.createSpan({ cls: 'tvj-group-chip', text: opts.group });
  side.createSpan({ cls: `tvj-status is-${state} is-${accountKind(a, accountInfo)}`, text: ACCOUNT_STATES[state] }); // the kind colours an active account's dot
  const r = ch ? ch.rules : null;
  el.createDiv({ cls: 'tvj-eyebrow', text: r ? [r.firm, r.challenge || (r.size ? sizeLabel(r.size) : '')].filter(Boolean).join(' · ') : ({ funded: 'Funded', demo: 'Demo' })[accountKind(a, accountInfo)] || 'Eval' });
  if (r && r.steps && r.steps.length) {
    const path = el.createDiv({ cls: 'tvj-steps' });
    r.steps.forEach((s, i) => {
      if (i) path.createSpan({ cls: 'tvj-muted', text: ' → ' });
      path.createSpan({ cls: i === r.step ? 'tvj-step is-current' : i < r.step ? 'tvj-step is-done' : 'tvj-step', text: s });
    });
  } else if (r && r.stepName) el.createDiv({ cls: 'tvj-steps' }).createSpan({ cls: 'tvj-step is-current', text: r.stepName });
  return side;
}
/** A function that adds one rule line (label, value, optional meter) to `el`. */
function ruleLine(el) {
  return (label, value, cls, bar, barCls) => {
    const box = el.createDiv({ cls: 'tvj-rule' });
    const top = box.createDiv({ cls: 'tvj-rule-line' });
    const name = top.createSpan({ cls: 'tvj-muted', text: label });
    top.createSpan({ cls: cls || '', text: value });
    if (bar !== undefined && bar !== null) box.createDiv({ cls: `tvj-meter ${barCls || ''}` }).createDiv({ cls: 'tvj-meter-fill' }).style.width = `${Math.round(clamp01(bar) * 100)}%`;
    return { box, name };
  };
}

/** The consistency calculator: what it takes for the best day to be at most `limit`% of the profit. `best` is the
 *  best day's P&L, `net` the profit so far, `target` the profit target (0 for none). Days after today count the same
 *  way the rule does: a day above the best day becomes the new best day. Returns null without a limit, else
 *  { limit, best, net, target, share, met, needTotal, needMore, nextMax, oneDay, days, cushion, passTotal, passMore,
 *  passCap, passDays } (null where a figure does not apply):
 *  needTotal / needMore — the profit at which the best day is `limit`% of it, and how much more that is;
 *  nextMax — the most one more day can make and leave the rule met (up to the best day, or more while that day stays
 *  `limit`% of the new total); oneDay — one day can meet it (anything from needMore to nextMax); days — else the
 *  fewest days of up to the best day; cushion — while met, the loss that would break it again; passTotal / passMore /
 *  passCap / passDays — the target and the rule together: the total, how much more, the most any day may make, and
 *  the fewest days. */
function consistencyPlan({ best, net, limit, target = 0 }) {
  const L = Number(limit) || 0;
  if (!(L > 0)) return null;
  const B = Math.max(0, Number(best) || 0), N = Number(net) || 0, T = positive(target) || 0;
  const share = N > 0 && B > 0 ? (B / N) * 100 : null;
  const met = share !== null && share <= L + 1e-9;
  const needTotal = B > 0 ? (B * 100) / L : null;
  const needMore = needTotal === null ? null : Math.max(0, needTotal - N);
  const nextMax = L >= 100 ? Infinity : Math.max(B, (L * Math.max(0, N)) / (100 - L));
  const oneDay = !!needMore && needMore <= nextMax + 1e-9;
  const days = needMore && B > 0 ? Math.ceil(needMore / B - 1e-9) : 0;
  const cushion = met ? N - needTotal : null;
  const passTotal = T ? Math.max(T, needTotal || 0) : null;
  const passMore = passTotal === null ? null : Math.max(0, passTotal - N);
  const passCap = passTotal === null ? null : (L * passTotal) / 100;
  const passDays = passMore && passCap ? Math.ceil(passMore / passCap - 1e-9) : 0;
  return { limit: L, best: B, net: N, target: T, share, met, needTotal, needMore, nextMax, oneDay, days, cushion, passTotal, passMore, passCap, passDays };
}

/** The calculator in words, in the current language: [{ text, cls }], the first line its title. What you need is
 *  rounded up to the dollar and what you may make rounded down, so following it never falls a cent short. */
function consistencyAdvice(plan) {
  if (!plan) return [];
  const vi = LANG === 'vi';
  const up = (x) => money(Math.ceil(x - 1e-6)), down = (x) => money(Math.floor(x + 1e-6));
  const say = (en, v) => (vi ? v : en);
  const { limit: L, best: B, net: N, target: T } = plan;
  const out = [{ text: say('Consistency calculator', 'Tính consistency'), cls: 'tvj-hovercard-title' }];
  out.push({ text: say(`Best day ${money(Math.round(B))} · profit ${money(Math.round(N))} · max ${L}%`, `Ngày tốt nhất ${money(Math.round(B))} · lợi nhuận ${money(Math.round(N))} · tối đa ${L}%`), cls: 'tvj-muted' });
  if (!B) {
    out.push({ text: say('No winning day yet.', 'Chưa có ngày lãi.'), cls: '' });
    out.push({ text: T ? say(`On the way to the ${money(T)} target, keep each day at or under ${down(plan.passCap)} (${L}% of it).`, `Trên đường tới mục tiêu ${money(T)}, giữ mỗi ngày không quá ${down(plan.passCap)} (${L}% của nó).`)
      : say(`Keep your best day at or under ${L}% of your total profit.`, `Giữ ngày tốt nhất không quá ${L}% tổng lợi nhuận.`), cls: '' });
    return out;
  }
  if (plan.met) out.push({ text: say(`Met: your best day is ${Math.round(plan.share)}% of your profit.`, `Đạt: ngày tốt nhất là ${Math.round(plan.share)}% lợi nhuận.`), cls: 'tvj-pos' });
  else if (plan.share !== null) out.push({ text: say(`Not met: your best day is ${Math.round(plan.share)}% of your profit.`, `Chưa đạt: ngày tốt nhất là ${Math.round(plan.share)}% lợi nhuận.`), cls: 'tvj-warn' });
  else out.push({ text: say('Not met: your best day is more than all your profit.', 'Chưa đạt: ngày tốt nhất lớn hơn toàn bộ lợi nhuận.'), cls: 'tvj-warn' });
  if (plan.met) {
    if (Number.isFinite(plan.nextMax)) out.push({ text: say(`Your next day can make up to ${down(plan.nextMax)} and it stays met.`, `Ngày tới có thể lãi đến ${down(plan.nextMax)} mà vẫn đạt.`), cls: '' });
    out.push({ text: plan.cushion >= 1 ? say(`A loss of more than ${down(plan.cushion)} would put it over again.`, `Lỗ quá ${down(plan.cushion)} sẽ làm nó vượt lại.`)
      : say('Any loss would put it over again.', 'Lỗ bất kỳ sẽ làm nó vượt lại.'), cls: 'tvj-muted' });
  } else {
    out.push({ text: say(`To meet it: make ${up(plan.needMore)} more (a total of ${up(plan.needTotal)}), with no day over ${down(B)}.`, `Để đạt: cần thêm ${up(plan.needMore)} (tổng ${up(plan.needTotal)}), không ngày nào quá ${down(B)}.`), cls: 'tvj-strong' });
    if (plan.oneDay) out.push({ text: Number.isFinite(plan.nextMax) ? say(`In one day: anything from ${up(plan.needMore)} to ${down(plan.nextMax)}.`, `Trong một ngày: từ ${up(plan.needMore)} đến ${down(plan.nextMax)}.`)
      : say(`In one day: ${up(plan.needMore)} or more.`, `Trong một ngày: từ ${up(plan.needMore)} trở lên.`), cls: '' });
    else out.push({ text: say(`That is at least ${plan.days} more days of up to ${down(B)} each.`, `Tức là ít nhất ${plan.days} ngày nữa, mỗi ngày tối đa ${down(B)}.`), cls: '' });
  }
  if (T && plan.passMore > 0) {
    if (plan.passTotal > (plan.needTotal || 0) + 1e-9) {
      const days = plan.passDays === 1 ? say('one day can do it', 'một ngày là đủ') : say(`at least ${plan.passDays} days`, `ít nhất ${plan.passDays} ngày`);
      out.push({ text: say(`To pass (target ${money(T)}): make ${up(plan.passMore)} more, with no day over ${down(plan.passCap)}; ${days}.`, `Để qua (mục tiêu ${money(T)}): cần thêm ${up(plan.passMore)}, không ngày nào quá ${down(plan.passCap)}; ${days}.`), cls: '' });
    } else if (N < T) out.push({ text: say(`Meeting it also reaches the ${money(T)} target.`, `Khi đạt, bạn cũng chạm mục tiêu ${money(T)}.`), cls: '' });
  }
  out.push({ text: say('Counted by trading day, today included.', 'Tính theo ngày giao dịch, kể cả hôm nay.'), cls: 'tvj-faint' });
  return out;
}

/** A card that floats by `anchor` while the pointer is on it or it has focus (a tap focuses it on a phone), with
 *  `fill(card)` inside. It sits on the page itself, so a card's edge or a dialog never cuts it off, and it goes when
 *  the screen under it is drawn again. */
function hoverCard(anchor, fill) {
  let card = null, timer = 0;
  const hide = () => {
    window.clearInterval(timer);
    if (card) card.remove();
    card = null;
    anchor.removeClass('is-open');
  };
  const show = () => {
    if (card || !anchor.isConnected) return;
    card = document.body.createDiv({ cls: 'tvj-hovercard', attr: { role: 'tooltip' } });
    fill(card);
    const r = anchor.getBoundingClientRect();
    const w = card.offsetWidth, h = card.offsetHeight;
    const top = r.bottom + 6 + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6;
    card.style.left = `${Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8))}px`;
    card.style.top = `${top}px`;
    anchor.addClass('is-open');
    timer = window.setInterval(() => { if (!anchor.isConnected) hide(); }, 400);
  };
  anchor.setAttribute('tabindex', '0');
  anchor.setAttribute('title', ''); // the account card's own tooltip would cover it
  anchor.addEventListener('mouseenter', show);
  anchor.addEventListener('mouseleave', hide);
  anchor.addEventListener('focus', show);
  anchor.addEventListener('blur', hide);
  anchor.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  // a click opens it (on a phone the tap is the hover) and does not open the account behind it
  anchor.addEventListener('click', (e) => { e.stopPropagation(); show(); });
  return { show, hide };
}

/** Puts the consistency calculator on a rule line ({ box, name } from ruleLine): a calculator mark by the name, and
 *  the hover card. */
function consistencyCalc(line, plan) {
  if (!plan || !line) return;
  line.box.addClass('has-calc');
  setIcon(line.name.createSpan({ cls: 'tvj-calc-icon' }), 'calculator');
  hoverCard(line.box, (card) => { for (const l of consistencyAdvice(plan)) card.createDiv({ cls: l.cls || '', text: l.text }); });
}
/** Max loss and daily loss as one meter: the bar is the room left to the max-loss line, and today's share of it (what
 *  the daily limit still lets you lose today) is its brighter end, which lights up when either it or its line is
 *  hovered. When the day allows more than the line does, the whole room is today's. */
function riskMeter(el, ch) {
  const room = Math.max(0, ch.room), day = Math.min(room, Math.max(0, ch.todayRoom));
  const low = room < ch.maxLoss * 0.25;
  const box = el.createDiv({ cls: 'tvj-rule tvj-risk' });
  box.setAttribute('title', `${ruleMeaning('maxLoss', ch)}\n${ruleMeaning('dailyLoss', ch)}`);
  const top = box.createDiv({ cls: 'tvj-rule-line' });
  top.createSpan({ cls: 'tvj-muted', text: `Max loss · ${tx(DRAWDOWN_LABELS[ch.drawdown] || '')}` });
  top.createSpan({ cls: low ? 'tvj-neg' : '', text: `${money(Math.round(room))} left · line ${money(Math.round(ch.line))}` });
  const bar = box.createDiv({ cls: `tvj-meter tvj-risk-bar${low ? ' is-warn' : ''}` });
  // the bar's full length is the max loss, or the room when it is larger (a line locked well below the balance)
  const scale = Math.max(ch.maxLoss, room) || 1;
  const pct = (v) => `${(clamp01(v / scale) * 100).toFixed(2)}%`;
  bar.createDiv({ cls: 'tvj-meter-fill' }).style.width = pct(room);
  const seg = bar.createDiv({ cls: `tvj-risk-day${ch.todayRoom <= 0 ? ' is-out' : ''}` });
  seg.style.left = pct(room - day);
  seg.style.width = pct(day);
  const sub = box.createDiv({ cls: 'tvj-risk-sub' });
  sub.createSpan({ cls: 'tvj-risk-key' });
  sub.createSpan({ text: `Daily loss · ${ch.dailyHard ? tx('fails the account') : tx('ends the day')}` });
  sub.createSpan({ cls: ch.todayRoom <= 0 ? 'tvj-neg' : '', text: `today ${ch.todayPnl >= 0 ? '+' : ''}${money(Math.round(ch.todayPnl))} · ${money(Math.round(Math.max(0, ch.todayRoom)))} left` });
  // hovering the day's part of the bar, or its line, lights the day's part
  for (const t of [seg, sub]) {
    t.addEventListener('mouseenter', () => box.addClass('is-day'));
    t.addEventListener('mouseleave', () => box.removeClass('is-day'));
  }
  return box;
}
/** The account's rule lines: balance, target, max loss, daily loss, days, consistency, size, live review. */
function ruleLines(el, ch, opts = {}) {
  const raw = ruleLine(el);
  // each line explains itself on hover
  const line = (label, value, cls, bar, barCls, meaning) => { const got = raw(label, value, cls, bar, barCls); if (meaning) got.box.setAttribute('title', ruleMeaning(meaning, ch)); return got; };
  if (!opts.noBalance) line('Balance', `${money(Math.round(ch.balance))} (${ch.net >= 0 ? '+' : ''}${money(Math.round(ch.net))})`, ch.net < 0 ? 'tvj-neg' : 'tvj-pos');
  if (ch.target) line('Profit target', `${money(Math.round(Math.max(0, ch.net)))} of ${money(ch.target)}`, ch.targetHit ? 'tvj-pos' : '', ch.progress, ch.targetHit ? 'is-pos' : '', 'target');
  if (ch.maxLoss && ch.dailyLoss) riskMeter(el, ch);
  else {
    if (ch.maxLoss) {
      const room = Math.max(0, ch.room);
      line(`Max loss · ${tx(DRAWDOWN_LABELS[ch.drawdown] || '')}`, `${money(Math.round(room))} left · line ${money(Math.round(ch.line))}`, room < ch.maxLoss * 0.25 ? 'tvj-neg' : '', room / ch.maxLoss, room < ch.maxLoss * 0.25 ? 'is-warn' : '', 'maxLoss');
    }
    if (ch.dailyLoss) line(`Daily loss · ${ch.dailyHard ? tx('fails the account') : tx('ends the day')}`, `today ${ch.todayPnl >= 0 ? '+' : ''}${money(Math.round(ch.todayPnl))} · ${money(Math.round(Math.max(0, ch.todayRoom)))} left`, ch.todayRoom <= 0 ? 'tvj-neg' : '', Math.max(0, ch.todayRoom) / ch.dailyLoss, ch.todayRoom < ch.dailyLoss * 0.25 ? 'is-warn' : '', 'dailyLoss');
  }
  if (ch.minDays) line('Trading days', `${ch.daysTraded} of ${ch.minDays}`, ch.daysOk ? 'tvj-pos' : '', ch.daysTraded / ch.minDays, ch.daysOk ? 'is-pos' : '', 'days');
  if (ch.minProfitableDays) line('Profitable days', `${ch.profitableDays} of ${ch.minProfitableDays.days} (${money(ch.minProfitableDays.minProfit)}+)`, ch.profitableOk ? 'tvj-pos' : '', ch.profitableDays / ch.minProfitableDays.days, ch.profitableOk ? 'is-pos' : '', 'profitable');
  if (ch.consistency) {
    const shown = line('Consistency', ch.consistencyShare === null ? 'no profit yet' : `best day ${Math.round(ch.consistencyShare)}% of profit (max ${ch.consistencyLimit}%)`, ch.consistencyOk ? 'tvj-pos' : 'tvj-warn');
    consistencyCalc(shown, consistencyPlan({ best: ch.bestDay, net: ch.net, limit: ch.consistencyLimit, target: ch.target }));
  }
  if (ch.maxContractsNow) line('Position size', `up to ${ch.maxContractsNow} contract${ch.maxContractsNow === 1 ? '' : 's'}${ch.oversize.length ? ` · ${ch.oversize.length} trade${ch.oversize.length === 1 ? '' : 's'} over the limit` : ''}`, ch.oversize.length ? 'tvj-warn' : '', undefined, undefined, 'size');
  if (ch.microsOnly) {
    const over = ch.oversize.length;
    line('Position size', LANG === 'vi' ? `tối đa ${ch.microsOnly} micro, không dùng mini${over ? ` · ${over} lệnh vượt` : ''}` : `up to ${ch.microsOnly} micros, no minis${over ? ` · ${over} trade${over === 1 ? '' : 's'} over the limit` : ''}`, over ? 'tvj-warn' : '');
  }
  if (ch.dailyProfitCap) line('Profit that counts today', `${money(Math.round(Math.max(0, ch.todayPnl)))} / ${money(ch.dailyProfitCap)}`, ch.todayPnl >= ch.dailyProfitCap * 0.8 ? 'tvj-warn' : '', Math.max(0, ch.todayPnl) / ch.dailyProfitCap, ch.todayPnl >= ch.dailyProfitCap * 0.8 ? 'is-warn' : '');
  if (ch.ends && !ch.breachedOn) line('Evaluation ends', evaluationEndText(ch.ends), ch.ends.on && ch.ends.left <= EVALUATION_WARN ? 'tvj-warn' : '');
  if (ch.reviewDays.length) line('Live review', `${ch.reviewDays.length} day${ch.reviewDays.length === 1 ? '' : 's'} above ${money(ch.rules.reviewDayProfit)}`, 'tvj-warn');
  // going quiet: only once it is close to the firm's limit
  const pr = practicalRules(ch.rules);
  const quiet = ch.breachedOn ? null : quietWarning(pr, ch.lastDay, isoDay(new Date()));
  if (quiet && quiet.period) {
    const week = quiet.period === 'week';
    line('Inactivity', LANG === 'vi' ? `${week ? 'Tuần' : 'Tháng'} này chưa có lệnh · còn ${quiet.left} ngày giao dịch` : `No trade this ${quiet.period} yet · ${quiet.left} trading ${quiet.left === 1 ? 'day' : 'days'} left`, 'tvj-warn', undefined, undefined, week ? 'inactivityWeek' : 'inactivityMonth');
  } else if (quiet) line('Inactivity', LANG === 'vi' ? `${quiet.idle} / ${quiet.days} ngày không có lệnh` : `${quiet.idle} of ${quiet.days} days without a trade`, 'tvj-warn', quiet.idle / quiet.days, 'is-warn', 'inactivity');
}
/** Rules, Advance (evaluations only), Mark breached and their undo buttons. */
function accountButtons(buttons, app, plugin, a, ch, state, funded, info, onDone, breachHost, advanceHost) {
  const settings = plugin.settings;
  // Mark breached / Undo breach: only in the overview's header (`breachHost`); the card leaves them to the overview
  const breachAt = breachHost;
  // on the card, a click opens the overview, and the rules came with + Account; the overview keeps a Rules button
  buttons.createEl('button', { text: ch ? 'Rules' : 'Set rules' }).addEventListener('click', () => new ChallengeRulesModal(app, plugin, a, onDone).open());
  const put = async (patch) => {
    const next = { ...(settings.accountInfo[a] || {}), ...patch };
    for (const k of Object.keys(patch)) if (patch[k] === null) delete next[k];
    settings.accountInfo[a] = next;
    await plugin.saveData(settings);
    plugin.refreshViews();
    onDone();
  };
  if (state === 'passed') buttons.createEl('button', { text: 'Undo pass' }).addEventListener('click', () => put({ passed: null, advancedTo: null }));
  else if (info.blown) {
    if (!breachAt) return;
    const undo = breachAt.createEl('button', { text: 'Undo breach', cls: 'tvj-breach-button' });
    breachHost.prepend(undo);
    undo.addEventListener('click', () => put({ blown: null }));
  }
  else if (state !== 'breached') {
    // a funded account has no next stage to advance to, and neither has a demo account (practice, no challenge)
    // Advance shows once the profit target is met (or every rule is), green, beside the status in the header; an
    // account without a target (no rules from a challenge) keeps it with the other buttons
    const met = !!(ch && ch.target && ch.targetHit) || state === 'ready';
    if (!funded && accountKind(a, plugin.settings.accountInfo) !== 'demo' && (met || !(ch && ch.target))) {
      const host = met && advanceHost ? advanceHost : buttons;
      const advance = host.createEl('button', { text: met && advanceHost ? 'Advance →' : 'Advance to next stage', cls: `tvj-advance${met ? ' is-met' : ''}${host === advanceHost ? ' tvj-breach-button' : ''}`, attr: { title: tx('Advance to next stage') } });
      if (host === advanceHost) advanceHost.prepend(advance);
      advance.addEventListener('click', () => new AdvanceStageModal(app, plugin, a, onDone).open());
    }
    if (!breachAt) return;
    const mark = breachAt.createEl('button', { text: 'Mark breached', cls: 'mod-warning tvj-breach-button' });
    breachHost.prepend(mark);
    mark.addEventListener('click', () => put({ blown: isoDay(new Date()) }));
  }
}

// Where the Music pane can play from. `embed(link)` turns a pasted address into the address of that service's
// own player, or '' when the link is not one of theirs.
