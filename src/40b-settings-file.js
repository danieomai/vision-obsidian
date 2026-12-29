// ---------- the settings file: read, brought up to date, saved ----------

/** What was read from the file as settings: every missing one at its starting value, the ones this version no longer has put right.
 *  The start and a change from outside both go through here. */
TrueVisionJournalPlugin.prototype.settingsFrom = function settingsFrom(saved) {
  const s = Object.assign(cloneData(DEFAULT_SETTINGS), saved);
  // a first install of Vision is plain black and white: 'auto' would paint the blue and violet washes behind every screen
  if (!saved) s.theme = 'liquidMidnight';
  return this.settleSettings(s);
};
TrueVisionJournalPlugin.prototype.settleSettings = function settleSettings(s) {
  settleSavedThemes(s);
  delete s.homeLayout; // Home layout presets were removed: Home is one screen, an old saved choice is dropped
  repairApexLegacyLock(s); // written with the next save
  return s;
};
const LOOKS = 15; // a minute: one look every four seconds
/** What Vision writes into the settings without anyone asking: the week's calendar, the day's read, what the music player is at, that
 *  something was shown once. A setting the code writes has to be here or in the list of tests/data-safety.cjs ("PR 34, 2"). */
const OWN_NOTES = ['calendarCache', 'tvReads', 'musicLast', 'musicLinks', 'musicSource', 'linkQueue', 'ytQueue', 'sidePanelAdded', 'todayPanelAdded', 'tradeLinksAdded', 'breakerSeen', 'breakerTrip', 'breakerUntil',
  'wrappedSeed', 'wrappedSeen', 'guideShown', 'setupStep', 'setupAt', 'setupDone', 'setupSeen', 'apexLockRepaired', 'aloneId', 'saveTrail', 'oldVersionTold'];

/** When the file was last written, as far as this device knows. Another time than this one: someone else wrote it. */
TrueVisionJournalPlugin.prototype.fileTimeNow = async function fileTimeNow() {
  if (!this.manifest || !this.manifest.dir) return 0;
  try { return (await this.app.vault.adapter.stat(`${this.manifest.dir}/data.json`)).mtime || 0; } catch { return 0; }
};

/** The file, with the time it had before it was read: one written during the reading has another, and is read again. */
TrueVisionJournalPlugin.prototype.readTimed = async function readTimed() {
  const time = await this.fileTimeNow(), got = { ...(await this.readSettingsFile()), time };
  if (!hasSettings(got.saved)) return got;
  const { copyDay, ...saved } = got.saved; // the daily copy, put in the place of the file by hand
  return { ...got, saved, copy: copyDay !== undefined, odd: cleanTrail(saved) };
};

/** Whether the file holds `text`, right after it was saved. Obsidian says nothing when a write fails (a full disk).
 *  'ours' · 'other': someone else wrote it in the same moment · 'not': it was not written, or only a part of it. */
TrueVisionJournalPlugin.prototype.readBack = async function readBack(text) {
  const dir = this.manifest && this.manifest.dir, adapter = this.app.vault && this.app.vault.adapter;
  const time = await this.fileTimeNow(); // before the reading, as in readTimed
  if (!dir || !adapter || !adapter.read) { this.fileTime = time; return 'ours'; }
  let back;
  try { back = await adapter.read(`${dir}/data.json`); } catch { return 'not'; }
  const now = readJson(back);
  if (JSON.stringify(now) === text) { this.fileTime = time; this.ownPart = undefined; this.landedSave(trailOf(now).save); return 'ours'; }
  if (hasSettings(now)) return time === this.fileTime ? 'not' : 'other';
  this.ownPart = back;
  return 'not';
};

/** Reads the file again and takes in what another device wrote. `saving`: a save waits for it and writes right after.
 *  Returns whether the settings may be saved now. */
TrueVisionJournalPlugin.prototype.lookAtFile = async function lookAtFile(saving) {
  if (!this.looking) this.looking = this.readTimed().finally(() => { this.looking = null; });
  const got = await this.looking;
  if (!this.fileTrouble) return true; // settled by another look
  if (got.state === 'waiting') return false;
  const own = got.state === 'broken' && got.text === this.ownPart; // Vision's own save, cut off by a full disk: written over
  if (got.state !== 'ok' && !own) {
    if (this.fileTrouble !== 'late') this.expectFile(); // iCloud's stand-in is gone and the file is not here yet, or it broke or went while Vision is open
    await this.keepOpen();
    if ((this.looks || 0) < LOOKS) return false; // it may still be arriving
  }
  let saved = got.saved, news = null;
  if (got.state === 'ok') {
    this.readWell = JSON.stringify(saved);
    this.fileMissing = this.openedNone = false;
    if (this.startNotice) { this.startNotice.hide(); this.startNotice = null; } // what it says is no longer so
  } else {
    const path = got.state === 'broken' && !own ? await this.setAside(got.text) : '', copy = this.openedNone ? await this.readCopy() : null;
    this.notAside = got.state === 'broken' && !own && !path;
    if (this.notAside) return false;
    if (copy) { saved = copy.settings; news = { why: got.state, day: copy.day, path }; }
    else if (this.openedNone) news = { why: path ? 'empty' : 'none', path };
    else if (path && path !== this.toldPath) { news = { why: 'here', path }; this.toldPath = path; }
    if (this.readWell && !own) await this.copyOpen(); // it was read well before: what is open is not saved over the file by itself, but the next start finds it
  }
  this.fileTrouble = '';
  this.openKept = false;
  this.startSays = false;
  if (this.waitNotice) { this.waitNotice.hide(); this.waitNotice = null; }
  const older = got.state === 'ok' && this.isOlderFile(got, this.settings), old = got.state === 'ok' && this.byOldVersion(saved) && !got.odd;
  if (saved && JSON.stringify(saved) !== this.settingsBase) this.takeOutside(saved); // else it is what was saved here
  const ask = older && await this.noteOlder(saved);
  if (ask) this.tellOlder(); else if (old && !this.bySync) this.tellOldVersion();
  if (got.state === 'ok') this.landedSave(trailOf(saved).save);
  if (!older && this.older && !this.unlikeOpen(this.older.saved)) this.dropOlder(); // put back on another device
  if (news) {
    if (this.openedNone && !saved) this.findJournalFolder();
    this.openedNone = false;
    this.tellFileNews(news);
  }
  this.fileTime = got.time;
  if (this.unsaved && !saving) this.saveData(this.settings);
  return true;
};
/** The file is missing or not whole, and may be on its way from another device: nothing is saved over it for a minute of looking. */
TrueVisionJournalPlugin.prototype.expectFile = function expectFile() {
  this.fileTrouble = 'late';
  this.fileMissing = true; // until one is read or written here
  this.looks = 0;
};
/** The file broke or went. What is open is noted in the browser's storage at once, as Obsidian may be closed before the minute is over; where that
 *  has no room, in the copy. */
TrueVisionJournalPlugin.prototype.keepOpen = async function keepOpen() {
  if (!this.readWell || this.openKept) return;
  this.openKept = true;
  this.markTyped(this.settings);
  if (!this.keepSaved(JSON.stringify(this.settings))) await this.copyOpen();
};
/** What is open goes into the copy. Emptied settings do not take the place of a fuller copy; one account fewer, or a cost more, is no emptying. */
TrueVisionJournalPlugin.prototype.copyOpen = async function copyOpen() {
  const kept = await this.readCopy(), costs = (x) => (x.costs || []).length;
  const bare = kept && !(this.settings.accounts || []).length && costs(this.settings) <= costs(kept.settings);
  if (!(bare && poorerThanCopy(this.settings, kept.settings))) await this.writeCopy(this.settings);
};
/** Obsidian is left or comes back: a file another device wrote without Obsidian saying so is read now, and what was saved here and is not in it
 *  is saved into it, before a phone closes the app. */
TrueVisionJournalPlugin.prototype.noticeQuietFile = async function noticeQuietFile() {
  if (this.fileTime === undefined || this.unloading || !this.settings) return;
  if (this.fileTrouble) await this.lookAtFile().catch(() => {}); // the file waited for may be here now
  else if ((await this.fileTimeNow()) !== this.fileTime) await this.onExternalSettingsChange();
};
/** Someone else wrote the file: nothing is saved over it before it is read. */
TrueVisionJournalPlugin.prototype.fileChanged = function fileChanged() {
  if (this.fileTrouble) return;
  this.looks = 0; // a minute of its own, whatever came before
  if (this.fileMissing) this.expectFile(); else this.fileTrouble = 'unread';
};
/** Whether a person changed a setting since the file was last read or written. What Vision notes down by itself does not count. */
TrueVisionJournalPlugin.prototype.changedHere = function changedHere(from = this.settingsBase) {
  if (!from) return true;
  const was = JSON.parse(from), now = cloneData(this.settings);
  // an empty list or group says nothing: screens make them when they are drawn (the favorites too)
  const full = (x) => {
    if (Array.isArray(x)) return x.every((e) => e && e.id === FAV_ID && !(e.items || []).length) ? undefined : x;
    if (!isPlain(x)) return x === null || x === '' ? undefined : x;
    const kept = Object.entries(x).map(([k, v]) => [k, full(v)]).filter(([, v]) => v !== undefined);
    return kept.length ? Object.fromEntries(kept) : undefined;
  };
  return [...new Set([...Object.keys(was), ...Object.keys(now)])].some((k) => !OWN_NOTES.includes(k) && !sameData(full(was[k]), full(now[k])));
};
/** A save has to wait for the file. What was changed stays open here and is saved after it; said in one notice. */
TrueVisionJournalPlugin.prototype.holdSave = function holdSave() {
  this.unsaved = this.changedHere();
  this.keepWaiting();
  this.lookAgain();
  if (this.notAside) throw new Error('the damaged settings file could not be kept'); // kept and tried again, as on a full disk (writeKept)
  if (this.unsaved && !this.waitNotice && !this.startSays) this.waitNotice = new Notice(tx('Vision is waiting for its settings file. What you change is kept and saved as soon as the file has been read. Please leave Obsidian open.'), 0);
};
/** Looks at the file again every few seconds, until it can be read: fifteen times in the first minute, then twice a minute. One that
 *  was missing at the start is looked for until something is saved here. */
TrueVisionJournalPlugin.prototype.lookAgain = async function lookAgain() {
  if (this.waiting) return;
  this.waiting = true;
  while ((this.fileTrouble || this.fileMissing) && !this.unloading) {
    this.looks = (this.looks || 0) + 1;
    await pause(this.looks <= LOOKS ? 4000 : 30000);
    if (!this.fileTrouble && this.fileMissing && (await this.fileTimeNow()) !== this.fileTime) this.fileChanged();
    if (this.fileTrouble && !this.unloading) await this.lookAtFile().catch(() => {});
  }
  this.waiting = false;
};

/** Another device wrote `saved`: it is taken in, and what was changed here and not saved yet stays. The settings remain the same
 *  object, down to the single account and payout, so an open window never holds (and saves) an older one. */
TrueVisionJournalPlugin.prototype.takeOutside = function takeOutside(saved) {
  let theirs = cloneData(this.settingsFrom(saved));
  const read = JSON.stringify(theirs);
  // saved here without that file, and it does not come from what was saved here (no stamp): compared with what both sides began with
  const alone = !!this.oldBase && theirs.aloneId !== this.settings.aloneId;
  const base = alone ? this.oldBase : this.settingsBase;
  this.markOld(theirs, saved);
  theirs = this.withSavedHere(theirs, saved);
  this.markTyped(this.settings, trailOf(theirs));
  const got = base ? joinSettings(JSON.parse(base), cloneData(this.settings), theirs, savedBy12(saved), { self: this.deviceSign(), oldPaths: this.oldPaths }) : { settings: theirs };
  this.noteMet(got.met);
  if (got.told) this.oldFile = { name: trailOf(theirs).save, text: read };
  this.settingsBase = read;
  this.oldBase = '';
  const queue = JSON.stringify(this.settings.linkQueue);
  putInPlace(this.settings, this.settleSettings(got.settings));
  this.marked = JSON.stringify(this.settings);
  if (JSON.stringify(this.settings.linkQueue) !== queue && !(this.linkEl && !this.linkEl.paused)) this.linkQueue = null; // read again when next asked for
  if (this.noted) this.keepWaiting();
  if (this.changedHere()) this.unsaved = true; // what that file does not have is put into it
  this.keepSaved(this.marked, !this.changedHere()); // the next start begins from what is here now
  this.looks = 0;
  if (this.unloading) return;
  this.tellMet();
  this.applyLanguage();
  this.applyStyle();
  this.refreshViews();
};

/** What was typed since the settings were last read or saved gets its marks. */
TrueVisionJournalPlugin.prototype.markTyped = function markTyped(s, ...others) {
  if (this.marked) markChanged(JSON.parse(this.marked), s, others, this.deviceSign());
  this.marked = JSON.stringify(s);
};
/** Version 1.1.4 writes no marks. A file that says it is one already seen here, and is not as it was, was changed by it: those changes get
 *  their marks now. The last few files are remembered by the name of their save, the last one of 1.1.4 for good. */
TrueVisionJournalPlugin.prototype.markOld = function markOld(theirs, saved, mine = this.settings) {
  const name = trailOf(theirs).save, old = this.oldFile, last = this.lastWrite, text = JSON.stringify(theirs);
  const was = old && old.name === name ? old.text : (this.filesSeen || new Map()).get(name) || (last && last.name === name ? last.text : undefined);
  this.oldPaths = [];
  this.bySync = this.bySyncText === text; // the same one, read once more
  if (was && was !== text && !savedBy12(saved) && (name || !trailOf(mine).save)) {
    const before = JSON.parse(was), marks = trailOf(mine).marks;
    this.oldPaths = markChanged(before, theirs, [], '', (path) => {
      const m = oldMark(name, path, trailOf(theirs).marks, marks), own = Object.keys(marks).reduce((last, p) => (p === path || p.startsWith(`${path}\n`) || path.startsWith(`${p}\n`) ? later(marks[p], last) : last), '');
      return own > m && sameData(entryAt(before, path), entryAt(mine, path)) ? oldMark(own, path) : m; // as it was in the file both know, so what 1.1.4 did to it came after it
    });
    this.bySync = this.oldPaths.every((p) => !(p.split('\n')[0] in before)); // nothing but settings it did not have: Obsidian Sync put them in from the other device's file
    if (this.bySync) this.bySyncText = text;
    this.oldFile = { name, text };
  }
  this.rememberFile(name, text);
};
TrueVisionJournalPlugin.prototype.rememberFile = function rememberFile(name, text) {
  const seen = this.filesSeen || (this.filesSeen = new Map());
  seen.delete(name); seen.set(name, text);
  if (seen.size > 4) seen.delete(seen.keys().next().value);
};
/** The last save of this device, kept in the browser's storage as well (see keepWaiting): while Obsidian is closed another device's file
 *  can take the place of a save that never reached it. `whole`: it is that save's file, with nothing typed since. Returns whether it is kept. */
TrueVisionJournalPlugin.prototype.keepSaved = function keepSaved(text, whole = false) {
  const key = this.waitingKey().replace('waiting', 'saved');
  if (!key) return false;
  const lean = (x) => { const s = JSON.parse(x); for (const k of UNMARKED) if (k !== 'saveTrail') delete s[k]; return s; };
  try { window.localStorage.setItem(key, JSON.stringify({ settings: lean(text), whole, old: this.oldFile && { name: this.oldFile.name, settings: lean(this.oldFile.text) } })); return true; } catch (e) { try { window.localStorage.removeItem(key); } catch (x) { /* no storage */ } } // no room: an older one says less than none
  return false;
};
/** `theirs` with what this device last saved, once: at the start, or when the file comes that was not there at the start. `apart`: `theirs` is no file
 *  that others share (a copy, or nothing), so what is missing in it was not taken out by anyone. */
TrueVisionJournalPlugin.prototype.withSavedHere = function withSavedHere(theirs, saved, apart, time) {
  if (this.savedLaid) return theirs;
  this.savedLaid = true;
  let kept;
  try { const key = this.waitingKey().replace('waiting', 'saved'); kept = key && readJson(window.localStorage.getItem(key)); } catch (e) { return theirs; }
  if (!isPlain(kept) || !hasSettings(kept.settings)) return theirs;
  this.keptLaid = kept.settings;
  if (kept.old && !this.oldFile) this.oldFile = { name: kept.old.name, text: JSON.stringify(kept.old.settings) };
  const name = trailOf(theirs).save;
  if (!apart && kept.whole && name && name === trailOf(kept.settings).save) this.rememberFile(name, JSON.stringify(kept.settings));
  if (!apart) this.markOld(theirs, saved, kept.settings);
  if (!apart && time && !name) this.markByTime(theirs, kept.settings, time);
  const read = JSON.stringify(theirs), got = joinSettings(apart ? {} : kept.settings, kept.settings, theirs, savedBy12(saved), { self: this.deviceSign(), oldPaths: this.oldPaths });
  this.noteMet(got.met);
  if (got.told && !apart) this.oldFile = { name: trailOf(theirs).save, text: read };
  return got.settings;
};

/** The three signs this device puts in its marks: drawn once and kept in the browser's storage, which stays on this device. Without a storage
 *  they are drawn at every start: it is then another device for the marks, and nothing is lost by that. */
TrueVisionJournalPlugin.prototype.deviceSign = function deviceSign() {
  if (this.sign) return this.sign;
  let key = '';
  try { key = this.waitingKey().replace('waiting', 'device'); this.sign = key && window.localStorage.getItem(key); } catch { /* no storage */ }
  this.newHere = !/^[0-9a-z]{3}$/.test(this.sign || ''); // this version never ran on this device before
  if (this.newHere) { this.sign = newSign(); try { if (key) window.localStorage.setItem(key, this.sign); } catch { /* no storage, or no room */ } }
  return this.sign;
};

// ---- a device that still runs an older version ----
/** Whether an older version wrote this file after a file with marks had been here. It carries the marks along without bringing them up to date, or
 *  never had that file. A file without marks before that is only the one from before the update. */
TrueVisionJournalPlugin.prototype.byOldVersion = function byOldVersion(saved) {
  let key = '', seen = this.marksSeen;
  try { key = this.waitingKey().replace('waiting', 'marks'); seen = seen || !!(key && window.localStorage.getItem(key)); } catch { /* no storage */ }
  const marked = hasSettings(saved) && !!trailOf(saved).save;
  this.marksSeen = seen || marked;
  if (marked && !seen) try { if (key) window.localStorage.setItem(key, '1'); } catch { /* no storage, or no room */ }
  return hasSettings(saved) && (marked || seen) && !savedBy12(saved);
};
/** Said once: on this device its storage remembers it, and the next save tells the other ones. */
TrueVisionJournalPlugin.prototype.tellOldVersion = function tellOldVersion() {
  if (this.settings.oldVersionTold || this.unloading) return;
  this.settings.oldVersionTold = true;
  try {
    const key = this.waitingKey().replace('waiting', 'told');
    if (key && window.localStorage.getItem(key)) return;
    if (key) window.localStorage.setItem(key, '1');
  } catch { /* no storage: the settings remember it */ }
  new Notice([tx('Another device seems to be using an older version of Vision.'), tx('When you have a moment, please update Vision on each of your devices.'), tx('Until then, an account, payout or cost you change on one device may be missing on another, or come back after you delete it.'),
    tx('Your trades and notes are safe.'), tx('You will see this message only once.'), tx('Click this message to close it.')].join(' '), 0);
};

// ---- the same payout or cost changed on two devices ----
/** Keeps what joinSettings found (`met`) until it can be said. */
TrueVisionJournalPlugin.prototype.noteMet = function noteMet(met) { if (met && met.length) this.met = [...(this.met || []), ...cloneData(met.map((x) => ({ ...x, kept: x.kept === undefined ? null : x.kept, lost: x.lost === undefined ? null : x.lost })))]; };
/** Says which value stayed and which gave way, with both of them, so nothing typed goes without a word. One notice for all of it. */
TrueVisionJournalPlugin.prototype.tellMet = function tellMet() {
  const met = this.met || [], shown = 5;
  if (!met.length || this.unloading) return;
  this.met = [];
  const names = { amount: 'Amount', received: 'Received', date: 'Date', account: 'Account', firm: 'Firm', note: 'Note', kind: 'Type' };
  const value = (x) => (x === null || x === '' ? tx('empty') : typeof x === 'object' ? Object.entries(x).filter(([k, v]) => names[k] && v !== '' && v !== null).map(([k, v]) => `${tx(names[k])} ${v}`).join(', ') : `“${x}”`);
  const lines = met.slice(0, shown).map(({ path, kept, lost }) => {
    const [list, id, ...field] = path.split('\n'), entry = levelOf(this.settings[list] || []).get(id) || (isPlain(lost) ? lost : {});
    const what = [tx(list === 'costs' ? 'A cost' : 'A payout'), entry.date, entry.account].filter(Boolean).join(' · ');
    if (!field.length) return bt(kept === null ? '{a}: deleted on one device after it was changed on the other. It stays deleted; it held: {b}.' : '{a}: changed on one device after it was deleted on the other. It stays.', { a: what, b: value(lost) });
    return bt('{a}, {b}: {c} was kept, {d} was not.', { a: what, b: tx(names[field[0]] || field[0]), c: value(kept), d: value(lost) });
  });
  new Notice([tx('The same entry was changed on two devices before they had each other’s changes. The later change stays.'), ...lines, met.length > shown ? bt('And {a} more.', { a: met.length - shown }) : '', tx('Click this message to close it.')].filter(Boolean).join('\n'), 0);
};

/** A file that 1.2 never saved says nothing of when. Where a value was changed in it and here (what waits says what it was before), the file's own
 *  time is its mark: the later one counts. */
TrueVisionJournalPlugin.prototype.markByTime = function markByTime(theirs, mine, time) {
  let kept;
  try { kept = readJson(window.localStorage.getItem(this.waitingKey())); } catch { return; }
  if (!isPlain(kept) || !isPlain(kept.was)) return;
  const mark = `${Math.max(1, Math.floor(time)).toString(36).padStart(9, '0')}000`, before = { ...cloneData(mine), ...kept.was }, marks = {};
  for (const p of changedPaths(asLevels(before), asLevels(theirs))) if (entryAt(before, p) !== undefined && entryAt(theirs, p) !== undefined) marks[p] = mark;
  theirs.saveTrail = { save: '', marks: { ...trailOf(theirs).marks, ...marks }, seen: seenOf(theirs) };
};

/** A file or folder was renamed or moved in Obsidian: every setting that holds its path, or a path inside it, follows. */
TrueVisionJournalPlugin.prototype.followRename = function followRename(file, before) {
  const s = this.settings;
  let changed = false;
  const moved = (path) => {
    if (typeof path !== 'string' || (path !== before && !path.startsWith(`${before}/`))) return path;
    changed = true;
    return file.path + path.slice(before.length);
  };
  const root = moved(normalizePath(s.folder || '')); // the journal's folder, also when a folder above it is the one renamed
  if (changed) s.folder = root;
  for (const key of ['certificates', 'sampleFiles']) if (Array.isArray(s[key])) s[key].forEach((path, i) => { s[key][i] = moved(path); });
  const marks = s.lessonStatus || {}; // study marks, by the lesson's path
  for (const path of Object.keys(marks)) { const to = moved(path); if (to !== path) { marks[to] = marks[path]; delete marks[path]; } }
  for (const song of [s.musicLast, this.musicLastDraft]) if (song && song.path) song.path = moved(song.path);
  if (!changed) return;
  this.saveData(s);
  if (root === file.path || root.startsWith(`${file.path}/`)) this.refreshViews();
};
