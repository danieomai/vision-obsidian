// ---------- what was typed and could not be written ----------
// A full disk or a locked file makes a write fail. What was entered is then kept here, said in one notice, and tried again: at the
// next change, when a window closes, and three times a minute. A window opened on the same day or trade shows it again.
// The note may be edited elsewhere in the meantime. What stood in it when the write failed is remembered, and a text that is another one
// by then stays: both are in the note afterwards.

/** One text laid over another edit of the same one: `seen` is what both began with, `typed` was written here, `now` stands in the note. */
function joinTexts(seen, typed, now) {
  const [s, t, n] = [seen, typed, now].map((x) => String(x || '').trim());
  if (!n || n === s || n === t) return typed;
  if (t === s || !t) return now;
  const lines = (x) => `\n${x}\n`, at = s ? lines(n).indexOf(lines(s)) : -1;
  if (at >= 0) return `${n.slice(0, at)}${t}${n.slice(at + s.length)}`; // only added to there
  return lines(n).includes(lines(t)) ? now : lines(t).includes(lines(n)) ? typed : `${n}\n\n${t}`;
}
/** The same for a logic tree, branch by branch. */
function joinTrees(seen, typed, now) {
  const named = (nodes) => nodes.map((n) => ({ name: n.text, children: named(n.children) })), back = (nodes) => nodes.map((n) => ({ text: n.name, children: back(n.children) }));
  const [s, t, n] = [seen, typed, now].map((x) => named(parseOutline(x || '')));
  return sameData(n, s) || sameData(n, t) ? typed : outlineToMarkdown(back(mergeLists(s, t, n)));
}
/** Handed to every write of writeKept: puts what was typed together with what stands in the note now. `seen` is what stood in it when the window
 *  was opened, or when a write failed; undefined where neither is known, and what was typed is written as it is. */
class Meeting {
  constructor(seen) { this.seen = seen; this.both = false; this.open = false; this.unused = []; }
  text(now, typed, join = joinTexts) {
    if (this.seen === undefined) return typed;
    const out = join(this.seen, typed, now);
    if (out !== typed) this.both = this.open = true; // a window that is still open holds only what was typed
    return out;
  }
  /** One choice out of several: the newer one, in the note, stays. */
  pick(now, picked, seen = this.seen) {
    if (this.seen === undefined || sameData(now, seen) || sameData(now, picked)) return picked;
    if (!sameData(picked, seen) && picked) this.unused.push(String(picked));
    return now;
  }
  list(now, mine, seen) {
    if (this.seen === undefined) return mine;
    const out = mergeData(seen, mine, now);
    if (!sameData(out, mine)) this.both = true;
    return out;
  }
  line(now, typed, seen) { // one line, in a property
    if (this.seen === undefined || !now || sameData(now, seen) || sameData(now, typed)) return typed;
    this.both = true;
    return !typed || sameData(typed, seen) ? now : `${now} / ${typed}`;
  }
}

/** Calls `write` with a Meeting. `read` gives what the note holds, in the form of `what`. `stood`: { text }, what the window
 *  that asks found in the note, so an edit that came in while it was open is not written over; it follows what is written. `how` says in plain data where it goes (keptWriter), so a
 *  text that waits outlives a closing of Obsidian. `key` says what it is ("<day note>|bias"), `what` is the text to show again. The writes of one key go one after the
 *  other; a newer one takes the place of one that failed. Never throws: returns whether it is written. */
TrueVisionJournalPlugin.prototype.writeKept = async function writeKept(key, what, write, read, how, stood) {
  const kept = this.kept || (this.kept = new Map()), before = kept.get(key), mine = { what, write, read, how, stood, failed: false };
  kept.set(key, mine);
  mine.job = Promise.resolve(before && before.job).then(() => { if (before && !before.done) mine.seen = before.seen; return this.tryKept(key, mine); });
  const done = await mine.job;
  if (done) this.retryKept(key);
  return done;
};
TrueVisionJournalPlugin.prototype.tryKept = async function tryKept(key, mine) {
  const kept = this.kept, newest = () => kept.get(key) === mine, open = this.stillOpen || (this.stillOpen = new Map());
  const had = open.has(key) ? open.get(key) : mine.stood && mine.stood.text;
  const meet = new Meeting(mine.seen !== undefined ? mine.seen : had);
  try { await mine.write(meet); mine.done = true; if (mine.stood) mine.stood.text = mine.what; } catch (e) {
    mine.away = e === NOT_HERE;
    if (!mine.away) console.error('Vision: not written', e);
    if (mine.seen === undefined && mine.read) { try { mine.seen = had !== undefined ? had : await mine.read(); } catch { mine.seen = null; } } // null: not known, so nothing in the note is taken for old
    if (newest()) { mine.failed = true; if (!mine.away) this.tellKept(); this.noteTyped(key, mine); this.keepTrying(); }
    return false;
  }
  if (newest()) { kept.delete(key); this.dropTyped(key); }
  if ((meet.both && !open.has(key)) || meet.unused.length) this.tellMeeting(key, meet, mine.seen !== undefined);
  if (meet.open) open.set(key, mine.what); else open.delete(key);
  if (this.keptNotice && ![...kept.values()].some((x) => x.failed && !x.away)) {
    this.keptNotice.hide();
    this.keptNotice = null;
    if (!(this.unsaved && this.fileTrouble)) notify(tx('Everything is saved now.')); // settings that wait for their file have a notice of their own
  }
  if (mine.restored && ![...kept.values()].some((x) => x.restored && !x.away)) notify(tx('What you typed before Obsidian was closed is in your notes now.'));
  return true;
};
/** Tries everything that failed once more (not `except`, which was just written). */
TrueVisionJournalPlugin.prototype.retryKept = async function retryKept(except) {
  for (const [key, x] of [...(this.kept || [])]) {
    if (key === except || !x.failed || x.trying || this.kept.get(key) !== x) continue;
    x.trying = true;
    x.job = this.tryKept(key, x);
    await x.job;
    x.trying = false;
  }
};
TrueVisionJournalPlugin.prototype.keepTrying = async function keepTrying() {
  if (this.tryingKept) return;
  this.tryingKept = true;
  while (this.kept.size && !this.unloading) { await pause(20000); await this.retryKept(); }
  this.tryingKept = false;
};
/** The note was edited elsewhere while a text for it was kept: says what is in it now. Stays until it is clicked. */
TrueVisionJournalPlugin.prototype.tellMeeting = function tellMeeting(key, meet, failed = true) {
  const trade = /^trade:(.*):/.exec(key), item = trade && this.getTrades(null, true).find((x) => x.trade.id === trade[1]);
  const name = item && item.file ? item.file.basename : (/([^/]+)\.md/.exec(key) || [])[1] || '';
  new Notice([bt(failed ? 'The note {a} was changed elsewhere while Vision could not save.' : 'The note {a} was changed elsewhere while it was open here.', { a: name }), meet.both ? tx('Both versions are in it now.') : '',
    meet.unused.length ? bt('The newer choice in the note stays, so this one was not used: {a}.', { a: meet.unused.map((x) => tx(x[0].toUpperCase() + x.slice(1))).join(', ') }) : '', tx('Click this message to close it.')].filter(Boolean).join(' '), 0);
};
/** Saves a logic tree; the branches somebody else added while it could not be saved stay. */
TrueVisionJournalPlugin.prototype.saveTree = function saveTree(file, text, stood) {
  const how = { kind: 'tree', path: file.path }, { write, read } = this.keptWriter(how);
  return this.writeKept(`tree:${file.path}`, text, (meet) => { how.path = file.path; return write(text, meet); }, read, how, stood); // it may be renamed while it waits
};

// ---- the same, over a closing of Obsidian ----
// What could not be written is noted in the browser's storage too, which stays on this device, and is written at the next start, through the
// same Meeting: an edit somebody else made in the meantime stays.

const NOT_HERE = new Error('the note is not on this device yet'), TYPED_DAYS = 30;
/** How a kept text is written and read, from plain data: { kind: 'day', date, scope, key } · { kind: 'trade', id, heading } · { kind: 'review', id, tags } · { kind: 'tree', path }. */
TrueVisionJournalPlugin.prototype.keptWriter = function keptWriter(how) {
  const { vault } = this.app, { date, scope, key } = how;
  if (how.kind === 'day') {
    const field = { anticipation: 'Anticipation', log: 'Session log' }[key] || String(key).replace(/^day:/, '');
    return {
      write: (what, meet) => (key === 'plan' ? writeDayPlan(this, date, scope, what, meet) : key === 'happened' ? this.writeDayHappened(date, what, scope, meet) : key === 'bias' || key === 'outcome' ? this.writeDayField(date, key, what, scope, meet)
        : key.startsWith('day:') ? this.writeDayAnswer(date, field, what, scope, meet) : this.writeDaySection(date, field, what, scope, meet)),
      read: async () => (key === 'plan' ? dayPlanFields(this, date, scope) : (await this.readDayReview(date, scope))[field] || ''),
    };
  }
  if (how.kind === 'tree') return {
    write: async (text, meet) => {
      const file = vault.getAbstractFileByPath(how.path);
      if (file) { await vault.process(file, (now) => outlineInto(now, meet.text(now, text, joinTrees))); return; }
      // deleted elsewhere (issue 35): made again with what was typed here, as a day note is, and said
      const dir = how.path.slice(0, Math.max(0, how.path.lastIndexOf('/')));
      if (dir) await this.ensureFolder(dir);
      await vault.create(how.path, outlineInto(meet.seen || '', text));
      new Notice(`${bt('The logic tree {a} was deleted elsewhere while Vision could not save. It was made again with what you typed.', { a: how.path.split('/').pop().replace(/\.md$/, '') })} ${tx('Click this message to close it.')}`, 0);
    },
    read: () => vault.read(vault.getAbstractFileByPath(how.path)),
  };
  const file = () => { const item = this.getTrades(null, true).find((x) => x.trade.id === how.id); if (!item || !item.file) throw NOT_HERE; return item.file; }; // a trade: its note may have another name by now
  const heading = how.kind === 'review' ? 'Review' : how.heading;
  return { write: async (what, meet) => (how.kind === 'review' ? this.writeReview(file(), what, how.tags, meet) : this.writeTradeSection(file(), heading, what, meet)), read: async () => daySections(await vault.read(file()))[heading] || '' };
};
TrueVisionJournalPlugin.prototype.typedKey = function typedKey() { return this.waitingKey().replace('waiting', 'typed'); };
TrueVisionJournalPlugin.prototype.typedNotes = function typedNotes() { try { const x = readJson(window.localStorage.getItem(this.typedKey())); return isPlain(x) ? x : {}; } catch { return {}; } };
TrueVisionJournalPlugin.prototype.keepTyped = function keepTyped(all) {
  try { if (!this.typedKey()) return; if (Object.keys(all).length) window.localStorage.setItem(this.typedKey(), JSON.stringify(all)); else window.localStorage.removeItem(this.typedKey()); } catch { /* no storage, or no room: it is kept as long as Obsidian is open */ }
};
/** Notes a text that could not be written, with what stood in the note then, and whether there was a note at all. */
TrueVisionJournalPlugin.prototype.noteTyped = function noteTyped(key, mine) {
  if (!mine.how) return;
  if (!mine.at) mine.at = Date.now();
  if (mine.had === undefined) mine.had = mine.how.kind !== 'day' || !!this.app.vault.getAbstractFileByPath(this.dayReviewPath(mine.how.date, mine.how.scope));
  const all = this.typedNotes(), next = { at: mine.at, how: mine.how, what: mine.what, seen: mine.seen === undefined ? null : mine.seen, had: mine.had };
  (this.typedHere || (this.typedHere = new Set())).add(key);
  if (!sameData(all[key], next)) this.keepTyped({ ...all, [key]: next });
};
TrueVisionJournalPlugin.prototype.dropTyped = function dropTyped(key) {
  if (!this.typedHere || !this.typedHere.delete(key)) return;
  const { [key]: gone, ...rest } = this.typedNotes();
  if (gone) this.keepTyped(rest);
};
/** At the start: what still waited when Obsidian was closed is kept again, shown in its window, and written. Not before the settings are here
 *  (they say which folder), and a note that was there is given a minute to arrive from another device before it is made again. */
TrueVisionJournalPlugin.prototype.takeTyped = async function takeTyped() {
  const kept = this.kept || (this.kept = new Map());
  let some = false;
  for (const [key, x] of Object.entries(this.typedNotes())) {
    if (kept.has(key) || !isPlain(x) || !isPlain(x.how)) continue;
    const { write, read } = this.keptWriter(x.how);
    const mine = { ...x, read, failed: true, restored: true, looks: 0 };
    mine.write = async (meet) => {
      const path = x.how.kind === 'tree' ? x.how.path : x.how.kind === 'day' ? this.dayReviewPath(x.how.date, x.how.scope) : '';
      if (this.fileTrouble || (path && x.had && !this.app.vault.getAbstractFileByPath(path) && mine.looks++ < 3)) throw NOT_HERE;
      try { await write(x.what, meet); } catch (e) {
        if (e !== NOT_HERE || Date.now() - x.at < TYPED_DAYS * 86400000) throw e;
        const text = typeof x.what === 'string' ? x.what : (Array.isArray(x.what) ? x.what : []).map((a) => a.answer).join('\n');
        new Notice(`${bt('The trade you typed this for is not in the journal any more: {a}', { a: text })} ${tx('Click this message to close it.')}`, 0); // said once, with the text, and not tried again
        mine.restored = false;
      }
    };
    (this.typedHere || (this.typedHere = new Set())).add(key);
    kept.set(key, mine);
    some = true;
  }
  if (!some) return;
  await this.retryKept();
  if (kept.size) this.keepTrying();
};
/** The text kept under `key`, or undefined. The window that asks reads the note as well, so it holds all that is in it. */
TrueVisionJournalPlugin.prototype.keptText = function keptText(key) { if (this.stillOpen) this.stillOpen.delete(key); const x = this.kept && this.kept.get(key); return x ? x.what : undefined; };
/** One notice for all of it; closed by a click, it does not come back until everything has been saved in between. */
TrueVisionJournalPlugin.prototype.tellKept = function tellKept() {
  if (!this.keptNotice) this.keptNotice = new Notice(tx('Vision could not save what you just entered. The disk may be full. It is kept for now and Vision keeps trying, so please leave Obsidian open.'), 0);
};
