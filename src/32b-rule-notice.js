// ---------- the quiet notice on an account whose plan had a number put right (src/11b, src/41d) ----------

/** Whether an account's page shows the notice: not for one that is over (passed, or marked breached by hand). */
const ruleNoticeOf = (info) => (info && !info.passed && !info.blown ? openRuleChanges(info) : []);

/** The first sign of an account in the journal: its evaluation's cost or its first trade, on it or on the stage before it. It was bought
 *  by that day. A later day than the firm's says nothing: a cost can be written down long after. { date, trade } or null. */
function knownSince(account, accountInfo, costs, trades) {
  const chain = stageChain(account, accountInfo || {});
  const all = [...(costs || []).filter((x) => chain.includes(x.account) && x.kind === 'eval' && isDay(x.date)).map((x) => ({ date: x.date, trade: false })),
    ...(trades || []).filter((t) => chain.includes(accountName(t)) && isDay(t.date)).map((t) => ({ date: t.date, trade: true }))];
  return all.reduce((first, x) => (!first || x.date < first.date ? x : first), null);
}

/** A link to a firm's page, opened in the browser. */
const firmLink = (parent, text, href) => parent.createEl('a', { text, attr: { href, target: '_blank', rel: 'noopener' } });

/** "Evaluation bought on" and its date field. */
function boughtInput(parent, value, why = '') {
  const row = parent.createEl('label', { cls: 'tvj-rule-news-bought', attr: { title: why } });
  row.createSpan({ text: tx('Evaluation bought on') });
  return row.createEl('input', { cls: 'tvj-date', attr: { type: 'date', value, 'aria-label': tx('Evaluation bought on') } });
}

/** The notice: each number put right (what it was, what it is, since when, the firm's page), the day it was bought where the rule hangs on
 *  it, and the two answers. Nothing changes before one is pressed. */
function ruleNotice(parent, plugin, account, trades, onDone) {
  const s = plugin.settings, info = (s.accountInfo || {})[account], open = ruleNoticeOf(info);
  if (!open.length) return null;
  const vi = LANG === 'vi', byDay = open.filter((c) => c.how === 'bought'), box = parent.createDiv({ cls: 'tvj-card tvj-rule-news' });
  box.createDiv({ cls: 'tvj-card-title', text: tx('The rules of this plan were corrected') });
  box.createEl('p', { cls: 'tvj-muted', text: tx(open.every((c) => c.old === null && ruleWords(c.field)[3] === NOT_YET) ? 'This account does not have this rule yet. Nothing changes until you choose.' : 'This account still has the old numbers. Nothing changes until you choose.') });
  for (const c of open) {
    const say = ruleChangeText(c), row = box.createDiv({ cls: 'tvj-rule-news-item' });
    row.createDiv({ cls: 'tvj-strong', text: say.name });
    row.createDiv({ text: `${vi ? 'Cũ' : 'Old'}: ${say.was}` });
    row.createDiv({ text: `${vi ? 'Mới' : 'New'}: ${say.now}` });
    const when = row.createDiv({ cls: 'tvj-muted', text: `${say.when} ` });
    firmLink(when, tx("Open the firm's page"), c.link);
  }
  // a rule for later buyers: the day it was bought decides, and only the person knows it
  const since = byDay.length ? knownSince(account, s.accountInfo, s.costs, trades) : null;
  let bought = isDay(info.bought) ? info.bought : '';
  const input = byDay.length ? boughtInput(box, bought) : null;
  const note = byDay.length ? box.createEl('p', { cls: 'tvj-rule-news-day' }) : null;
  const effect = box.createEl('p', { cls: 'tvj-muted' });
  const keys = box.createDiv({ cls: 'tvj-options' });
  const use = keys.createEl('button', { cls: 'mod-cta', text: tx('Use the new rules') }), keep = keys.createEl('button', { text: tx('Keep mine') });
  const draw = () => {
    const by = bought || (since ? since.date : ''), older = byDay.filter((c) => by && by < c.date), taken = open.filter((c) => !older.includes(c));
    use.disabled = !taken.length;
    if (note) {
      const day = ruleDay(byDay[0].date);
      note.setText(older.length ? (bought ? (vi ? `Mua trước ${day}: tài khoản này giữ luật cũ. Hãy bấm "Giữ luật của tôi".` : `Bought before ${day}: this account keeps the old rules. Press "Keep mine".`)
        : (vi ? `Nhật ký có ${since.trade ? 'lệnh' : 'chi phí'} của tài khoản này từ ${ruleDay(since.date)}, nên nó được mua trước ${day} và giữ luật cũ. Nếu không đúng, hãy điền ngày mua.` : `Your journal has a ${since.trade ? 'trade' : 'cost'} on this account from ${ruleDay(since.date)}, so it was bought before ${day} and keeps the old rules. If that is wrong, fill in the day you bought it.`))
        : bought ? (byDay.some((c) => c.date === bought) ? (vi ? 'Đó là ngày quỹ đổi luật. Hãy xem trên trang tài khoản của quỹ bạn đang có luật nào.' : "That is the day the firm changed it. Check on the firm's dashboard which rules your account has.") : '') : (vi ? 'Không điền ngày cũng được: bạn tự chọn.' : 'You can leave the date empty and choose yourself.'));
    }
    // what the account would be with them: a line that moves can turn a running account into a breached one, and back
    const now = challengeStatus(account, trades, s.accountInfo), then = taken.length ? challengeStatus(account, trades, { ...s.accountInfo, [account]: { ...info, rules: withNewRules(info.rules, taken) } }) : now;
    effect.setText(now && then && !!now.breachedOn !== !!then.breachedOn ? (then.breachedOn ? (vi ? `Với luật mới, tài khoản này được tính là đã thua ngày ${ruleDay(then.breachedOn)}.` : `With the new rules this account counts as breached on ${ruleDay(then.breachedOn)}.`)
      : (vi ? 'Với luật mới, tài khoản này không còn bị tính là đã thua.' : 'With the new rules this account no longer counts as breached.')) : tx('Only these numbers change. Your other rules stay as they are.'));
  };
  if (input) input.addEventListener('change', () => { bought = isDay(input.value) ? input.value : ''; draw(); });
  draw();
  const answer = async (yes) => {
    use.disabled = keep.disabled = true;
    const done = await plugin.answerRules(account, yes, bought, since ? since.date : '');
    if (done) notify(yes ? 'The new rules are in.' : 'Your rules stay as they are.');
    onDone();
  };
  use.addEventListener('click', () => answer(true));
  keep.addEventListener('click', () => answer(false));
  return box;
}

/** One calm line for each rule on which the firm's own pages disagree, with both pages. */
function disagreeLines(parent, rules) {
  for (const x of pagesDisagree(rules)) {
    const line = parent.createEl('p', { cls: 'tvj-muted tvj-challenge-notes', text: `${x.text} ` });
    x.links.forEach((href, i) => { if (i) line.createSpan({ text: ' · ' }); firmLink(line, `${tx('Page')} ${i + 1}`, href); });
  }
}

/** Why the day an account was bought is asked for. */
function boughtWhy(rules) {
  const vi = LANG === 'vi', c = ruleChangesOf(rules.challengeId).find((x) => x.how === 'bought' && x.step === (Number(rules.step) || 0));
  if (c) return vi ? `Không bắt buộc. Tài khoản mua trước ${ruleDay(c.date)} giữ luật cũ.` : `Optional. Accounts bought before ${ruleDay(c.date)} keep the older rules.`;
  return vi ? `Không bắt buộc. Bài đánh giá hết hạn sau ${rules.endsAfterDays} ngày kể từ ngày này.` : `Optional. The evaluation ends ${rules.endsAfterDays} days after this day.`;
}
/** The "Bought on" field of a form. */
const boughtField = (setting, rules, value, onChange) => setting.setName(tx('Evaluation bought on')).setDesc(boughtWhy(rules)).addText((c) => { c.inputEl.type = 'date'; c.setValue(value || '').onChange(onChange); });
/** On the account's page: the day it was bought, while the end of the evaluation is only known roughly. */
function boughtRow(parent, plugin, account, ch, onDone) {
  if (!ch || !ch.ends || ch.ends.sure || ch.breachedOn) return;
  const input = boughtInput(parent, '', boughtWhy(ch.rules));
  input.addEventListener('change', async () => {
    if (!isDay(input.value)) return;
    const infos = plugin.settings.accountInfo;
    infos[account] = { ...infos[account], bought: input.value };
    await plugin.saveData(plugin.settings);
    plugin.refreshViews();
    onDone();
  });
}

/** What an account's card says in a line: its rules were corrected, or its evaluation ends soon. */
function ruleHints(info, ch, state, st) {
  if (state === 'passed') return st && st.passedWarning ? [passedBreachWarning(st)] : [];
  const out = ruleNoticeOf(info).length ? [tx('The rules of this plan were corrected. Open the account to choose.')] : [], e = ch && ch.ends;
  if (e && e.on && state !== 'breached' && e.left <= EVALUATION_WARN) out.push(`${tx('Evaluation ends')}: ${evaluationEndText(e)}`);
  return out;
}
