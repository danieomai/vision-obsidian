// ---------- an older settings file in the place of the newer one ----------
// Someone puts back a copy of data.json, or an old file comes late from another device: the two look the same. So the newer settings stay
// open and are saved, the older file is kept beside them (data-older-….json), and the person is asked which one it should be. Asked again
// at every start until there is an answer.

const MARK = /^[0-9a-z]{9}/; // its time can be read
/** The marks of a file in a form this version does not know (a later version's, or a hand's) must not stop a save: only what can be read of
 *  them stays. Returns whether there was such a form. */
function cleanTrail(saved) {
  if (!isPlain(saved) || saved.saveTrail === undefined) return false;
  const t = isPlain(saved.saveTrail) ? saved.saveTrail : {}, good = (x) => isPlain(x) && Object.values(x).every((m) => typeof m === 'string' && MARK.test(m));
  if (isPlain(saved.saveTrail) && (t.save === '' || (typeof t.save === 'string' && MARK.test(t.save))) && good(t.marks) && (t.seen === undefined || good(t.seen))) return false;
  const read = (x) => Object.fromEntries(Object.entries(isPlain(x) ? x : {}).filter(([, m]) => typeof m === 'string' && MARK.test(m)));
  saved.saveTrail = { save: typeof t.save === 'string' && MARK.test(t.save) ? t.save : '', marks: read(t.marks), seen: read(t.seen) };
  return true;
}

/** What this device keeps about itself in the browser's storage, by name. */
TrueVisionJournalPlugin.prototype.ownNote = function ownNote(name, value) {
  try {
    const key = this.waitingKey().replace('waiting', name); if (!key) return null;
    if (value === undefined) return window.localStorage.getItem(key);
    if (value === null) window.localStorage.removeItem(key); else window.localStorage.setItem(key, value);
  } catch { /* no storage, or no room */ }
  return null;
};
/** The newest save this device has seen in the file itself. One that never got there (a full disk, a phone that closed the app) is not in it. */
TrueVisionJournalPlugin.prototype.landedSave = function landedSave(name) {
  const known = later(this.landed, this.ownNote('landed') || '');
  this.landed = later(known, name);
  if (name && this.landed !== known) this.ownNote('landed', this.landed);
  return this.landed;
};
/** Whether the file is one that was here before and that a newer one had taken the place of: a save `mine` goes back to, the daily copy under
 *  the name of the settings file, or a file from before there were marks. */
TrueVisionJournalPlugin.prototype.isOlderFile = function isOlderFile({ saved, copy, odd }, mine) {
  const landed = this.landedSave(), { save } = trailOf(saved);
  if (!landed || odd || !hasSettings(saved)) return false;
  if (copy || !isPlain(saved.saveTrail)) return true;
  const own = trailOf(mine).save, who = save.slice(9), known = later(seenOf(mine)[who], own.slice(9) === who ? own : '');
  return !!save && savedBy12(saved) && save < landed && save <= known;
};
/** Keeps an older file for the question, unless what is open says the same. Returns whether there is something to ask. */
TrueVisionJournalPlugin.prototype.noteOlder = async function noteOlder(saved) {
  if (!this.unlikeOpen(saved)) { this.dropOlder(); return false; }
  const { save } = trailOf(saved), path = this.manifest && this.manifest.dir ? await this.setAside(JSON.stringify(saved, null, 2), 'older') : '';
  this.older = { saved: cloneData(saved), path, day: save ? isoDay(new Date(parseInt(save.slice(0, 9), 36))) : '' };
  if (path) this.ownNote('older', JSON.stringify({ path, day: this.older.day }));
  return true;
};
/** Whether a person would see another journal with that file than with what is open. */
TrueVisionJournalPlugin.prototype.unlikeOpen = function unlikeOpen(saved) { return this.changedHere(JSON.stringify(this.settingsFrom(cloneData(saved)))); };
TrueVisionJournalPlugin.prototype.dropOlder = function dropOlder() {
  this.older = null;
  this.ownNote('older', null);
  if (this.olderNotice) { this.olderNotice.hide(); this.olderNotice = null; }
};
/** At the start: the question that had no answer yet. */
TrueVisionJournalPlugin.prototype.askOlderAgain = async function askOlderAgain() {
  const kept = this.older ? null : readJson(this.ownNote('older') || '');
  if (isPlain(kept) && kept.path) {
    let saved; try { saved = readJson(await this.app.vault.adapter.read(kept.path)); } catch { /* deleted since */ }
    if (hasSettings(saved) && this.unlikeOpen(saved)) this.older = { saved, path: kept.path, day: kept.day || '' }; else this.dropOlder();
  }
  this.tellOlder();
};
TrueVisionJournalPlugin.prototype.tellOlder = function tellOlder() {
  const o = this.older;
  if (!o || this.unloading) return;
  if (this.olderNotice) this.olderNotice.hide();
  const day = o.day ? new Date(`${o.day}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const notice = this.olderNotice = new Notice([day ? bt('Vision found an older settings file, saved on {a}, in the place of the newer one.', { a: day }) : tx('Vision found an older settings file in the place of the newer one.'),
    tx('The newer settings are still open. If you put a backup back, choose the older file: accounts, payouts, costs and settings are then as they were in it.'), tx('If you did not, keep what is open.'),
    o.path ? bt('The older file is kept here: {a}', { a: o.path }) : '', tx('Your trades and notes are safe.')].filter(Boolean).join(' '), 0);
  const el = notice.messageEl || notice.noticeEl;
  if (!el || !el.createDiv) return;
  const keys = el.createDiv({ cls: 'tvj-notice-keys' });
  for (const [label, use] of [['Use the older file', true], ['Keep what is open', false]]) keys.createEl('button', { cls: use ? '' : 'mod-cta', text: tx(label) }).addEventListener('click', (e) => { e.stopPropagation(); this.answerOlder(use); });
};
/** The answer. With `use` everything is as in the older file, as a change made now: every other device follows. What was open is kept beside it
 *  (data-replaced-….json). Returns whether it was done. */
TrueVisionJournalPlugin.prototype.answerOlder = async function answerOlder(use) {
  const o = this.older;
  if (!o) return false;
  if (!use) { this.dropOlder(); return true; }
  const before = cloneData(this.settings);
  if (!(await this.setAside(JSON.stringify(before, null, 2), 'replaced'))) { new Notice(tx('What is open could not be kept in a file, so nothing was changed. Is the disk full?'), 0); return false; }
  this.markTyped(this.settings);
  const next = this.settingsFrom(cloneData(o.saved)), trail = trailOf(this.settings);
  for (const k of [...OWN_NOTES, ...UNMARKED]) if (k in before) next[k] = before[k]; else delete next[k];
  next.saveTrail = { save: trail.save, marks: { ...trail.marks }, seen: seenOf(this.settings) };
  markChanged(cloneData(this.settings), next, [trailOf(o.saved)], this.deviceSign());
  putInPlace(this.settings, next);
  this.marked = JSON.stringify(this.settings);
  this.dropOlder();
  this.unsaved = true;
  this.keepSaved(this.marked);
  await this.saveData(this.settings);
  this.applyLanguage();
  this.applyStyle();
  this.refreshViews();
  return true;
};
