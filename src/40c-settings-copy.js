// ---------- a settings file that cannot be read, or is not here yet ----------
// Accounts, payouts and costs live only in data.json. A broken one is kept beside it (data-unreadable-….json), and Vision opens
// data-backup.json: the last file it read well, copied at most once a day. Another device's newer file may still be on its way then, so
// the copy is not saved for a minute, and after that only once a person changes a setting.

const COPY_FILE = 'data-backup.json', COPY_DAYS = 7;
const hasSettings = (x) => isPlain(x) && Object.keys(x).length > 0;
const readJson = (text) => { try { return JSON.parse(text); } catch { return undefined; } };
/** Whether `now` looks like a journal that was emptied, next to the copy. */
function poorerThanCopy(now, copy) {
  const accounts = (s) => new Set([...(Array.isArray(s.accounts) ? s.accounts : []), ...Object.keys(s.accountInfo || {})]).size;
  const payouts = (s) => (Array.isArray(s.payouts) ? s.payouts.length : 0);
  return !payouts(now) && (accounts(now) < accounts(copy) || payouts(copy) > 0);
}

/** Reads the file: { state: 'ok', saved } · 'first': there is none · 'broken', with its `text` · 'waiting': it is in iCloud and not on this
 *  device yet, or cannot be opened now (`why`). A broken file is read three times: it can be in the middle of being written. */
TrueVisionJournalPlugin.prototype.readSettingsFile = async function readSettingsFile() {
  let saved;
  try { saved = await this.loadData(); } catch { saved = undefined; }
  if (hasSettings(saved)) return { state: 'ok', saved };
  const dir = this.manifest && this.manifest.dir, adapter = this.app.vault && this.app.vault.adapter;
  if (!dir || !adapter || !adapter.exists) return saved ? { state: 'ok', saved } : { state: 'first', saved: null };
  for (let i = 0; ; i++) {
    if (!(await adapter.exists(`${dir}/data.json`))) return (await adapter.exists(`${dir}/.data.json.icloud`)) ? { state: 'waiting', why: 'icloud' } : { state: 'first', gone: true };
    let text;
    try { text = await adapter.read(`${dir}/data.json`); } catch { return { state: 'waiting', why: 'locked' }; }
    const read = readJson(text);
    if (hasSettings(read)) return { state: 'ok', saved: read };
    if (isPlain(read) && !this.settings && !(await this.readCopy()) && !this.ownNote('saved') && !this.ownNote('hadFile')) return { state: 'first', gone: true }; // {}: a start without choices
    if (i >= 2) return { state: 'broken', text };
    await pause(300);
  }
};

/** The copy: { settings, day }, or null. */
TrueVisionJournalPlugin.prototype.readCopy = async function readCopy() {
  try {
    const { copyDay, ...settings } = JSON.parse(await this.app.vault.adapter.read(`${this.manifest.dir}/${COPY_FILE}`));
    return hasSettings(settings) ? { settings, day: copyDay || '' } : null;
  } catch { return null; }
};
/** Copies the settings as this start read them: at most once a day, only when they changed, and not over a fuller copy of the last week. */
TrueVisionJournalPlugin.prototype.keepCopy = async function keepCopy() {
  const now = this.readWell && JSON.parse(this.readWell), today = isoDay(new Date());
  if (!now || !this.manifest || !this.manifest.dir) return;
  const copy = await this.readCopy();
  if (copy) {
    if (copy.day === today || sameData(copy.settings, now)) return;
    const age = (Date.parse(today) - Date.parse(copy.day)) / 86400000;
    if (age <= COPY_DAYS && poorerThanCopy(now, copy.settings)) return;
  }
  await this.writeCopy(now);
};
TrueVisionJournalPlugin.prototype.writeCopy = async function writeCopy(settings) {
  try { await this.app.vault.adapter.write(`${this.manifest.dir}/${COPY_FILE}`, JSON.stringify({ ...settings, copyDay: isoDay(new Date()) }, null, 2)); } catch { /* tried again at the next start */ }
};

/** Keeps a broken file (or an older one, `kind`) under a name of its own; returns its path, or '' when it could not be kept. */
TrueVisionJournalPlugin.prototype.setAside = async function setAside(text, kind = 'unreadable') {
  const dir = this.manifest.dir, adapter = this.app.vault.adapter;
  try {
    const kept = ((await adapter.list(dir)).files || []).filter((p) => p.split('/').pop().startsWith(`data-${kind}-`) && p.endsWith('.json'));
    for (const p of kept) if ((await adapter.read(p)) === text) return p; // the same one, kept before
    const at = new Date(), two = (n) => String(n).padStart(2, '0');
    const name = `${dir}/data-${kind}-${isoDay(at)}-${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}`;
    let path = `${name}.json`;
    for (let n = 2; await adapter.exists(path); n++) path = `${name}-${n}.json`;
    await adapter.write(path, text);
    return (await adapter.read(path)) === text ? path : '';
  } catch { return ''; }
};

/** The settings at the start; returns what they were read from (null on a first install, and while the file is not here). */
TrueVisionJournalPlugin.prototype.loadSettings = async function loadSettings() {
  const got = await this.readTimed();
  let saved = got.saved || null, news = null;
  this.settingsRead = got.state; // 'ok', 'first', 'waiting', or 'copy' and 'empty' after a broken file
  if (got.state === 'ok') this.readWell = JSON.stringify(saved);
  else if (got.state === 'waiting') { this.fileTrouble = 'waiting'; this.openedNone = true; news = { why: got.why }; }
  else {
    const path = got.state === 'broken' ? await this.setAside(got.text) : '', copy = await this.readCopy();
    // the file may still be on its way from another device: what is opened instead is not saved over it at once
    if (copy || got.state === 'broken') this.expectFile();
    else this.maybeFirst = !!got.gone;
    this.toldPath = path;
    if (copy) { saved = copy.settings; this.settingsRead = 'copy'; news = { why: got.state, day: copy.day, path }; }
    else if (got.state === 'broken') { this.settingsRead = 'empty'; news = { why: 'empty', path }; }
  }
  this.settings = this.settingsFrom(saved);
  this.settingsBase = JSON.stringify(this.settings);
  this.savedLaid = false;
  this.deviceSign();
  if (got.state === 'ok') {
    this.ownNote('hadFile', '1');
    const mine = (readJson(this.ownNote('saved') || '') || {}).settings, older = this.isOlderFile(got, isPlain(mine) ? mine : {});
    const old = this.byOldVersion(saved) && !got.odd; // asked first: the settings hold the same lists as `saved`
    const was = older ? cloneData(saved) : null;
    this.laySavedHere(saved, false, got.time);
    this.landedSave(trailOf(saved).save);
    const ask = older && await this.noteOlder(was);
    this.rememberFile(trailOf(saved).save, this.settingsBase);
    this.oldSeen = old && !ask && !this.newHere && !this.bySync; // on a device that was just updated it may be its own last file
  } else if (saved) this.laySavedHere(saved); // the copy is of this morning or older
  else if (this.laySavedHere() && got.state === 'waiting') this.openedNone = false;
  else if (this.keptLaid && got.state === 'broken') { this.settingsRead = 'copy'; news = { why: 'kept', path: this.toldPath }; }
  this.marked = JSON.stringify(this.settings);
  this.fileTime = got.time;
  this.takeWaiting(got.state === 'ok' ? got.time : 0);
  this.startNews = news;
  return saved;
};
/** What this device last saved, from the browser's storage, is laid over the settings that were just opened. Returns whether there was any. */
TrueVisionJournalPlugin.prototype.laySavedHere = function laySavedHere(saved = {}, apart = true, time = 0) {
  this.keptLaid = null;
  putInPlace(this.settings, this.settleSettings(cloneData(this.withSavedHere(cloneData(this.settings), saved, apart, time))));
  this.unsaved = this.changedHere();
  return !!this.keptLaid;
};
/** No settings file and no copy: a first install, which saves what a person sets at once, unless the vault has notes of a journal already. Known once Obsidian has
 *  listed the vault; asked once, as the first trade of a new journal says nothing. Returns whether it is known. */
TrueVisionJournalPlugin.prototype.settleFirst = function settleFirst() {
  if (!this.maybeFirst) return true;
  if (this.app.workspace.layoutReady === false) return false;
  this.maybeFirst = false;
  const ours = (file) => { const cache = this.app.metadataCache && this.app.metadataCache.getFileCache ? this.app.metadataCache.getFileCache(file) : null; return cache ? /^tv-/.test((cache.frontmatter || {}).type) : /(^|\/)Trades\//.test(file.path); }; // not read by Obsidian yet: by its folder
  const root = normalizePath(this.settings.folder || '');
  const outside = (file) => ours(file) && (!root || (file.path !== root && !file.path.startsWith(`${root}/`)));
  const kept = !!this.keptLaid, had = kept || !!this.ownNote('hadFile'); // this device has saved or read a real settings file before: no first install, whatever is in the vault
  const files = this.app.vault.getMarkdownFiles();
  // nothing of a journal: a first install, or a second device before anything has arrived. Vision makes no settings file by itself then
  // the guide was left on this device before (takeWaiting): nothing is missing only when no journal notes lie outside the default folder
  if (!had && ((this.settings.guideShown && !files.some(outside)) || !files.some(ours))) { this.fileMissing = true; return true; }
  this.settingsRead = kept ? 'copy' : 'empty';
  this.startNews = { why: kept ? 'kept' : 'none' };
  this.expectFile();
  return true;
};
/** Once the screens are up: says what went wrong with the file, looks for one that is on its way, and copies a good one. */
TrueVisionJournalPlugin.prototype.afterStart = function afterStart() {
  this.settleFirst();
  if (this.settingsRead === 'empty') this.findJournalFolder();
  if (this.startNews) this.tellFileNews(this.startNews);
  if (this.oldSeen) this.tellOldVersion();
  this.askOlderAgain();
  this.tellMet();
  if (this.fileTrouble || this.fileMissing) this.lookAgain();
  if (this.toldEarly) this.onExternalSettingsChange();
  if (this.unsaved && !this.fileTrouble) this.saveData(this.settings); // entered before the vault was listed, or before Obsidian was closed
  if (this.readWell) pause(6000).then(() => this.keepCopy());
  this.takeTyped(); // text for a note that waited when Obsidian was closed
};
/** With the settings gone, the journal folder is read off the trade notes: the one most of them are in. */
TrueVisionJournalPlugin.prototype.findJournalFolder = function findJournalFolder() {
  const count = new Map();
  for (const { file } of this.getTrades(null, true)) { const m = /^(.+)\/Trades\//.exec((file && file.path) || ''); if (m) count.set(m[1], (count.get(m[1]) || 0) + 1); }
  const best = [...count].sort((a, b) => b[1] - a[1])[0];
  if (!best || count.has(this.settings.folder)) return;
  this.settings.folder = best[0];
  this.settingsBase = JSON.stringify(this.settings);
  this.refreshViews();
};

/** One notice that stays until it is clicked. */
TrueVisionJournalPlugin.prototype.tellFileNews = function tellFileNews({ why, day, path }) {
  const date = day ? new Date(`${day}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const words = why === 'icloud' ? [tx('Vision’s settings are still in iCloud and not on this device yet.'), tx('Vision saves no settings until they arrive.'), tx('Your trades and notes are safe.')]
    : why === 'locked' ? [tx('Vision cannot open its settings file right now.'), tx('Vision saves no settings until it can.'), tx('Your trades and notes are safe.')]
      : [tx('Your trades and notes are safe.'),
        why === 'empty' ? tx('Vision could not read its settings file and has no copy of it yet, so accounts, payouts and costs start empty.')
          : why === 'none' ? tx('Vision cannot find its settings file and has no copy of it yet, so accounts, payouts and costs start empty.')
          : why === 'here' ? tx('Another device or program left a settings file that cannot be read. Vision goes on with the settings that are open here.')
            : why === 'kept' ? tx('Vision could not read its settings file, so it opened what this device saved last.')
            : why === 'first' ? bt('Vision’s settings file is gone, so Vision opened its copy from {a}.', { a: date })
              : bt('Vision could not read its settings file, so it opened its copy from {a}.', { a: date }),
        day ? tx('Accounts, payouts and costs you entered after that day may be missing.') : '',
        path ? bt('The damaged file was not deleted, it is here: {a}', { a: path }) : '',
        this.fileTrouble === 'late' ? tx('The settings file may still be on its way from another device. Vision looks for it for a minute and saves no settings until then. What you change is kept, so please leave Obsidian open.') : '',
        tx('Click this message to close it.')];
  const notice = new Notice(words.filter(Boolean).join(' '), 0);
  if (this.fileTrouble === 'waiting') this.waitNotice = notice;
  else if (why !== 'here') { this.startNotice = notice; this.startSays = this.fileTrouble === 'late'; }
};

// ---------- changes that wait, over a closing of Obsidian ----------
// A phone closes apps often. What was changed and could not be saved yet is noted in the browser's storage: it stays on this device
// (a file beside data.json would travel to the others and be put in there again) and is written at once.

TrueVisionJournalPlugin.prototype.waitingKey = function waitingKey() {
  const { appId, vault } = this.app, id = appId || (vault && vault.getName && vault.getName());
  return id ? `vision-waiting-${id}` : ''; // all vaults share one storage
};
/** Notes every setting that is not as it was last read or saved: { at, was, now }. Not the marks (saveTrail): laid over other settings without the
 *  entries they speak of, they would say those were deleted; what waits gets its marks when it is saved. Without room for it the change is only kept open. */
TrueVisionJournalPlugin.prototype.keepWaiting = function keepWaiting(at = Date.now()) {
  const key = this.waitingKey();
  if (!key || !this.settingsBase) return;
  const base = JSON.parse(this.settingsBase), was = {}, now = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(this.settings)])) if (k !== 'calendarCache' && k !== 'saveTrail' && !sameData(base[k], this.settings[k])) { was[k] = base[k]; now[k] = this.settings[k]; }
  try {
    const old = readJson(window.localStorage.getItem(key)) || {}, text = JSON.stringify({ was, now });
    if (text === '{"was":{},"now":{}}') window.localStorage.removeItem(key);
    else if (JSON.stringify({ was: old.was, now: old.now }) !== text) window.localStorage.setItem(key, JSON.stringify({ at, was, now }));
    this.noted = true;
  } catch { /* no storage, or no room */ }
};
TrueVisionJournalPlugin.prototype.dropWaiting = function dropWaiting() { try { if (this.waitingKey()) window.localStorage.removeItem(this.waitingKey()); } catch { /* no storage */ } };
/** At the start: what waited is laid over the settings just read. The same value changed in the file since (`time`) stays as it is there. */
TrueVisionJournalPlugin.prototype.takeWaiting = function takeWaiting(time) {
  let kept;
  try { kept = this.waitingKey() && readJson(window.localStorage.getItem(this.waitingKey())); } catch { return; }
  if (!kept) return;
  if (!isPlain(kept.was) || !isPlain(kept.now)) { this.dropWaiting(); return; }
  // what a person changed came with the last save (laySavedHere), and with its marks. Here it would count as typed again now, over what was deleted
  // or changed since: only what Vision notes by itself is taken from here then
  if (this.keptLaid) for (const x of [kept.was, kept.now]) for (const k of Object.keys(x)) if (!OWN_NOTES.includes(k)) delete x[k];
  const theirs = cloneData(this.settings), side = (x) => { const out = cloneData(theirs); for (const k of new Set([...Object.keys(kept.was), ...Object.keys(kept.now)])) { if (k in x) out[k] = x[k]; else delete out[k]; } return out; };
  const was = side(kept.was), mine = side(kept.now);
  putInPlace(this.settings, this.settleSettings(cloneData(time > kept.at ? mergeSettings(was, theirs, mine) : mergeSettings(was, mine, theirs))));
  this.unsaved = this.changedHere();
  this.keepWaiting(kept.at); // only what is not in the file yet
};
