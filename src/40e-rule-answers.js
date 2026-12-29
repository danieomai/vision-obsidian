// ---------- the answer to "the rules of this plan were put right" ----------

/** Gives every path in `paths` the same new mark, also where the value stays as it was: an answer counts as one, so of two answers given on
 *  two devices the later one is there whole. */
function stampPaths(s, paths, sign) {
  const trail = trailOf(s), marks = { ...trail.marks }, now = newMark(sign, trail);
  for (const p of paths) {
    for (const k of Object.keys(marks)) if (k.startsWith(`${p}\n`)) delete marks[k];
    marks[p] = now;
  }
  s.saveTrail = { ...trail, marks };
}

/** Keeps the person's answer for an account: `use` puts the new numbers in, else its rules stay. `bought`: the day it was bought, when it
 *  was asked for; `since`: the first sign of the account in the journal. Only the numbers named in the notice change, and only when their old value is still there now: the settings may have
 *  come from another device since the page was drawn. False when there was nothing left to answer.
 *
 *  Two devices: the answer and the numbers it is about get one mark. Both answered, and differently: the later answer counts, with its
 *  numbers, and neither device asks again. */
TrueVisionJournalPlugin.prototype.answerRules = async function answerRules(account, use, bought = '', since = '') {
  const s = this.settings, info = (s.accountInfo || {})[account], open = openRuleChanges(info);
  if (!open.length) return false;
  const day = isDay(bought) ? bought : '', by = day || info.bought || since;
  const taken = use ? open.filter((c) => !(c.how === 'bought' && isDay(by) && by < c.date)) : [];
  this.markTyped(s);
  const next = { ...info, ruleAnswers: { ...(info.ruleAnswers || {}) } };
  for (const c of open) for (const id of c.ids) next.ruleAnswers[id] = taken.includes(c) ? 'new' : 'keep';
  if (day) next.bought = day;
  if (taken.length) next.rules = withNewRules(info.rules, taken);
  s.accountInfo[account] = next;
  const at = (...parts) => ['accountInfo', account, ...parts].slice(0, MARK_DEPTH).join('\n');
  const paths = open.flatMap((c) => [...c.ids.map((id) => at('ruleAnswers', id)), at('rules', ...(info.rules.payout ? c.field.split('.') : c.field.split('.').slice(0, 1)))]);
  stampPaths(s, [...new Set([...paths, ...(day ? [at('bought')] : [])])], this.deviceSign());
  this.marked = JSON.stringify(s);
  await this.saveData(s);
  this.refreshViews();
  return true;
};
