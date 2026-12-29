// ---------- two devices, one settings file ----------
// The settings file is written whole, and another device writes it too. What was changed here since the file was last read or
// saved (`base` to `mine`) is laid over what the other device wrote (`theirs`), entry by entry: a new account there and a
// payout typed here both stay.

const isPlain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const sameData = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const cloneData = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

/** What tells one entry of a list from the others: its id, link, question or name, else the whole entry. Equal ones are numbered. */
function entryKeys(list) {
  const seen = new Map();
  return list.map((x) => {
    const own = isPlain(x) ? x.id || x.link || x.q || x.name : '';
    const key = own ? `=${own}` : JSON.stringify(x), n = seen.get(key) || 0;
    seen.set(key, n + 1);
    return n ? `${key}#${n}` : key;
  });
}

function mergeLists(base, mine, theirs) {
  const table = (list) => { const keys = entryKeys(list); return { keys, at: new Map(keys.map((k, i) => [k, list[i]])) }; };
  const b = table(base), m = table(mine), t = table(theirs), out = [];
  for (const k of t.keys) {
    const has = m.at.has(k), had = b.at.has(k);
    if (has) out.push([k, mergeData(b.at.get(k), m.at.get(k), t.at.get(k))]);
    else if (!had || !sameData(b.at.get(k), t.at.get(k))) out.push([k, t.at.get(k)]); // new or changed there
  }
  m.keys.forEach((k, i) => {
    if (t.at.has(k) || (b.at.has(k) && sameData(b.at.get(k), m.at.get(k)))) return; // the other device took it out
    const before = i ? out.findIndex(([x]) => x === m.keys[i - 1]) : -1;
    out.splice(before >= 0 ? before + 1 : i ? out.length : (mine.length > 1 ? 0 : out.length), 0, [k, m.at.get(k)]);
  });
  return out.map(([, x]) => x);
}

/** `theirs` with what changed from `base` to `mine` laid over it. Both changed the same value: `mine`, the one typed here. */
function mergeData(base, mine, theirs) {
  if (sameData(mine, base) || sameData(mine, theirs)) return theirs;
  if (sameData(theirs, base)) return mine;
  if (Array.isArray(mine) && Array.isArray(theirs)) return mergeLists(Array.isArray(base) ? base : [], mine, theirs);
  if (!isPlain(mine) || !isPlain(theirs)) return mine;
  const was = isPlain(base) ? base : {}, out = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const inMine = k in mine, inTheirs = k in theirs;
    if (inMine && inTheirs) out[k] = mergeData(was[k], mine[k], theirs[k]);
    else if (!(k in was) || !sameData(was[k], inMine ? mine[k] : theirs[k])) out[k] = inMine ? mine[k] : theirs[k];
  }
  return out;
}

/** The account groups, a text with one "Group: account, account" a line, as { group: [accounts] }, and back. */
const readGroups = (text) => Object.fromEntries(String(text || '').split('\n').filter((l) => l.trim()).map((l) => {
  const i = l.indexOf(':');
  return i < 0 ? [l.trim(), null] : [l.slice(0, i).trim(), l.slice(i + 1).split(',').map((a) => a.trim()).filter(Boolean)];
}));
const writeGroups = (groups) => Object.entries(groups).map(([name, list]) => (list ? `${name}: ${list.join(', ')}` : name)).join('\n');
/** The same for the account groups. */
function mergeGroups(base, mine, theirs) {
  if (sameData(theirs, base) || sameData(mine, theirs)) return mine;
  return writeGroups(mergeData(readGroups(base), readGroups(mine), readGroups(theirs)));
}
function mergeSettings(base, mine, theirs) {
  const out = mergeData(base, mine, theirs);
  if (base && [base, mine, theirs].every((x) => typeof x.groups === 'string') && !sameData(mine.groups, base.groups)) return { ...out, groups: mergeGroups(base.groups, mine.groups, theirs.groups) };
  return out;
}

// ---- when each entry last changed ----
// A file alone does not say why an entry is missing: it was deleted there, or that device never had it. So every save notes, for each
// entry that changed, when (`saveTrail.marks`, by its path in the settings), and a deleted entry keeps its mark. Of two files the later
// mark counts, entry by entry, in whatever order they arrive and however many devices there are. A change without a mark comes from
// version 1.1.4, which carries the marks along and never writes one; what it did is told from the file it began with (`saveTrail.save`)
// and gets a mark right after that save.

const UNMARKED = ['calendarCache', 'tvReads', 'aloneId', 'saveTrail']; // written by Vision itself, and large or about the file
const MARK_DEPTH = 5, MARK_DAYS = 400;
const trailOf = (s) => (isPlain(s) && isPlain(s.saveTrail) && isPlain(s.saveTrail.marks) ? s.saveTrail : { save: '', marks: {} });
const later = (a, b) => ((a || '') > (b || '') ? a : b || '');
/** Which save of each device a file goes back to: { device: save }. It tells a value typed over another one from two typed without knowing of each other. */
const seenOf = (s) => (isPlain(s) && isPlain(s.saveTrail) && isPlain(s.saveTrail.seen) ? s.saveTrail.seen : {});
const SEEN_MAX = 20;
function joinSeen(a, b) {
  const out = { ...a };
  for (const [who, save] of Object.entries(b)) out[who] = later(save, out[who]);
  return Object.fromEntries(Object.entries(out).sort((x, y) => (x[1] < y[1] ? 1 : -1)).slice(0, SEEN_MAX));
}
/** A new mark: the time, always after every mark in `trails` and every save they go back to (a clock can be behind), and the three signs of the device (`sign`). They compare as text. */
function newMark(sign, ...trails) {
  let at = Date.now(), last = '';
  for (const trail of trails) { last = later(trail.save, last); for (const m of [...Object.values(trail.marks), ...Object.values(trail.seen || {})]) last = later(m, last); }
  if (last) at = Math.max(at, parseInt(last.slice(0, 9), 36) + 1);
  return at.toString(36).padStart(9, '0') + sign;
}
const newSign = () => (1 + Math.floor(Math.random() * 46655)).toString(36).padStart(3, '0'); // 000 is version 1.1.4 (oldMark)
const sumOf = (text) => { let h = 5381; for (let i = 0; i < text.length; i++) h = ((h << 5) + h) ^ text.charCodeAt(i); return (h >>> 0).toString(36); };
/** The sum of a file without its marks, whatever the order of its settings (Obsidian Sync puts two files together setting by setting). A file that
 *  does not fit its own sum was written by 1.1.4 (or by hand) on top of that save. */
const fileSum = (s) => sumOf(Object.keys(s).filter((k) => k !== 'saveTrail').sort().map((k) => `${k}:${JSON.stringify(s[k])}`).join('\n'));
const savedBy12 = (s) => trailOf(s).sum === fileSum(s);
/** One level of the settings as a Map: a list by what tells its entries apart (a long text by its hash), a group by its names. */
function levelOf(x) {
  if (!Array.isArray(x)) return new Map(Object.entries(x));
  const short = (k) => (k.length <= 60 ? k : `${k.slice(0, 40)}~${sumOf(k)}`);
  return new Map(entryKeys(x).map((k, i) => [short(k), x[i]]));
}
const ENTRY = /\n=[^\n]*$|^accountInfo\n[^\n]+$/; // the path of a payout, a cost, an account: put in and taken out as one
const sameLevel = (a, b) => (Array.isArray(a) && Array.isArray(b)) || (isPlain(a) && isPlain(b));
const asLevels = (s) => (typeof s.groups === 'string' ? { ...s, groups: readGroups(s.groups) } : s);
/** As sameData, without writing both out (thousands of payouts at every save), and whatever the order of the names. */
function sameValue(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => sameValue(x, b[i]));
  if (!isPlain(a) || !isPlain(b)) return sameData(a, b);
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => k in b && sameValue(a[k], b[k]));
}
const emptyOf = (x) => (Array.isArray(x) ? [] : {});
/** The paths at which `now` is not as `was`. */
function changedPaths(was, now, path = [], out = []) {
  if (sameValue(was, now)) return out;
  if (path.length >= MARK_DEPTH || !sameLevel(was, now)) { out.push(path.join('\n')); return out; }
  const a = levelOf(was), b = levelOf(now);
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    if (!path.length && UNMARKED.includes(k)) continue;
    // a list or group made here for the first time (a screen makes an empty one when it is drawn) is its entries, not the whole of it: one mark on it
    // would count for everything in it, and undo what another device deleted there before
    const x = a.has(k) ? a.get(k) : b.get(k), made = !path.length && (Array.isArray(x) || isPlain(x)) ? emptyOf(x) : undefined;
    if ((a.has(k) && b.has(k)) || made) changedPaths(a.has(k) ? a.get(k) : made, b.has(k) ? b.get(k) : made, [...path, k], out); else out.push([...path, k].join('\n'));
  }
  return out;
}
/** What stands at a path. */
const entryAt = (s, path) => path.split('\n').reduce((at, k) => (isPlain(at) || Array.isArray(at) ? levelOf(at).get(k) : undefined), asLevels(s));
/** The mark of a change that 1.1.4 made at `path`: right after the save it began with, so every device gives it the same one, and after
 *  an earlier change of 1.1.4 at that place. It ends in 000. */
function oldMark(save, path, ...marks) {
  let last = save || '';
  for (const list of marks) for (const [p, m] of Object.entries(list)) if (m > last && m.endsWith('000') && (p === path || p.startsWith(`${path}\n`) || path.startsWith(`${p}\n`))) last = m;
  return `${((last ? parseInt(last.slice(0, 9), 36) : 0) + 1).toString(36).padStart(9, '0')}000`;
}
/** Notes in `s` when everything not as in `was` changed: now, or as `markAt` says. An account put in again under a name that was deleted
 *  gets a second mark (its path and an empty name): what only the deleted one had stays away. */
function markChanged(was, s, others, sign, markAt) {
  const paths = changedPaths(asLevels(was), asLevels(s)), trail = trailOf(s), under = new Set(paths);
  if (!paths.length) return [];
  const now = markAt ? '' : newMark(sign, trail, ...others), marks = { ...trail.marks }, given = paths.map((p) => [p, now || markAt(p)]);
  for (const p of Object.keys(marks)) for (let i = p.indexOf('\n'); i > 0; i = p.indexOf('\n', i + 1)) if (under.has(p.slice(0, i))) { delete marks[p]; break; } // the whole entry is newer than its parts
  for (const [p, m] of given) {
    if (now && trail.marks[p] && ENTRY.test(p) && entryAt(s, p) !== undefined) marks[`${p}\n`] = m;
    marks[p] = m;
  }
  s.saveTrail = { save: trail.save, marks, seen: seenOf(s) };
  return paths;
}
/** Forgets what was deleted more than a year ago. The marks of what is still there stay: a device that slept longer would delete it.
 *  So do those of 1.1.4's first changes, which say no time. */
function dropOldMarks(s) {
  const trail = trailOf(s), old = (Date.now() - MARK_DAYS * 86400000).toString(36).padStart(9, '0');
  for (const [p, m] of Object.entries(trail.marks)) if (m < old && m > '00001' && entryAt(s, p.replace(/\n$/, '')) === undefined) delete trail.marks[p];
}

/** Two settings with marks put together: { settings, told, met }. `base` only counts where the marks say nothing (a change by 1.1.4, or from
 *  before there were marks); `told`: there was such a change, and it has a mark now. `as12`: `theirs` is as 1.2 saved it.
 *  `met`: the payouts and costs that both sides changed without knowing of each other, [{ path, kept, lost }]; "lost" is what was typed on
 *  one side and gives way (undefined: it was deleted there). `self`: the signs of this device. `oldPaths`: what 1.1.4 just changed in
 *  `theirs` (its marks do not say who). */
function joinSettings(base, mine, theirs, as12, { self = '', oldPaths = [] } = {}) {
  const tree = (marks) => {
    const root = { m: '', top: '', kids: new Map() };
    for (const [p, m] of Object.entries(marks)) {
      let at = root;
      for (const k of p.split('\n')) { if (!at.kids.has(k)) at.kids.set(k, { m: '', top: '', kids: new Map() }); at = at.kids.get(k); at.top = later(at.top, m); }
      at.m = later(at.m, m);
    }
    return root;
  };
  const none = { m: '', top: '', kids: new Map() }, fresh = [], whole = [], met = [], seen = [seenOf(mine), seenOf(theirs)], known = { ...seen[0], ...seen[1] };
  // `win` and `lose`, two marks of one place: whether the side that wins (0: mine) had never seen what gives way
  const meet = (path, side, win, lose, kept, lost) => {
    const who = lose.slice(9), at = path.join('\n');
    if (!/^(payouts|costs)$/.test(path[0]) || path.length < 2 || !lose || !win || who === win.slice(9)) return;
    if (who === '000' ? oldPaths.includes(at) : (known[who] || who === self) && (seen[side][who] || '') < lose) met.push({ path: at, kept, lost });
  };
  let news = false; // whether something of `mine` stays that `theirs` does not have
  // the base that makes mergeSettings choose what the marks say: one side as it was, the other changed
  const walk = (b, m, t, mn, tn, mUp, tUp, path) => {
    if (sameValue(m, t)) return t;
    if (path.length >= MARK_DEPTH || !sameLevel(m, t)) {
      const a = later(mUp, mn.top), c = later(tUp, tn.top);
      const stays = a !== c ? a > c : older || wiped114 || !sameData(m, b);
      if (a === c && !older) fresh.push(path.join('\n'));
      if (stays) news = true;
      if (a !== c) meet(path, stays ? 0 : 1, stays ? a : c, stays ? c : a, stays ? m : t, stays ? t : m);
      return stays ? t : m;
    }
    const mk = levelOf(m), tk = levelOf(t), bk = sameLevel(b, m) ? levelOf(b) : new Map(), out = new Map();
    const before = news;
    news = false;
    const again = isPlain(m) ? [mn, tn].map((x) => (x.kids.get('') || none).m) : ['', '']; // put in again under this name
    for (const k of new Set([...tk.keys(), ...mk.keys()])) {
      if (!path.length && UNMARKED.includes(k)) { if (bk.has(k)) out.set(k, bk.get(k)); continue; }
      const a = mn.kids.get(k) || none, c = tn.kids.get(k) || none, at = [...path, k];
      if (mk.has(k) && tk.has(k)) { out.set(k, walk(bk.get(k), mk.get(k), tk.get(k), a, c, later(mUp, a.m), later(tUp, c.m), at)); continue; }
      const here = mk.has(k), x = here ? mk.get(k) : tk.get(k), has = later(here ? mUp : tUp, (here ? a : c).top), own = (here ? c : a).top, entry = again[here ? 1 : 0], gone = entry > has ? entry : own; // a newer payout or account without this field
      let stays = has > gone;
      if (has === gone && older) stays = here;
      else if (has === gone) { stays = (here && noTrail) || !(own || (!(here && as12) && bk.has(k) && sameData(bk.get(k), x))); fresh.push(at.join('\n')); }
      if (has !== gone) meet(at, stays === here ? 0 : 1, stays ? has : gone, stays ? gone : has, stays ? x : undefined, stays ? undefined : x);
      if (stays && own) whole.push([at.join('\n'), has]); // deleted on one side, changed later on the other: it is there again, as it is there
      if (!stays) out.set(k, x);
      if (stays === here) news = true;
    }
    const nothing = !news;
    news = news || before;
    if (nothing) return m; // all as `theirs` has it, the order of a list too: two devices would else hand their orders to each other for ever
    return Array.isArray(m) ? [...out.values()] : Object.fromEntries(out);
  };
  const a = trailOf(mine), c = trailOf(theirs), under = (marks, k) => Object.keys(marks).some((p) => p.startsWith(`${k}\n`));
  for (const [x, y] of [[mine, theirs], [theirs, mine]]) for (const k of Object.keys(x)) if (!(k in y) && (Array.isArray(x[k]) || isPlain(x[k])) && under(a.marks, k) && under(c.marks, k)) y[k] = emptyOf(x[k]); // taken out as a whole on one side, and changed on the other: looked at entry by entry
  const older = as12 && !!c.save && c.save <= trailOf(base).save; // an older save of 1.2, come late: without a mark it says nothing
  const noTrail = !as12 && !c.save && !!trailOf(base).save; // a pre-1.2 file without marks after 1.2 already saved: never silently deletes mine's entries
  const wiped114 = noTrail && !(theirs.accounts || []).length && !(theirs.payouts || []).length && (!!(mine.accounts || []).length || !!(mine.payouts || []).length);
  const was = walk(asLevels(base || {}), asLevels(mine), asLevels(theirs), tree(a.marks), tree(c.marks), '', '', []);
  const settings = mergeSettings(typeof mine.groups === 'string' && isPlain(was.groups) ? { ...was, groups: writeGroups(was.groups) } : was, mine, theirs);
  const marks = { ...a.marks };
  for (const [p, m] of Object.entries(c.marks)) marks[p] = later(m, marks[p]);
  for (const [p, m] of whole) marks[p] = later(m, marks[p]);
  for (const p of fresh) marks[p] = oldMark(later(c.save, later(a.marks[p], c.marks[p])), p, a.marks, c.marks);
  settings.saveTrail = { save: c.save, marks, seen: joinSeen(seen[0], seen[1]) };
  return { settings: cloneData(settings), told: fresh.length > 0, met };
}

/** Puts `next` into `live` without replacing it, nor the objects and list entries inside it that are still there: an open
 *  window that holds the settings, a list or one account goes on holding the real one. Returns what now stands there. */
function putInPlace(live, next) {
  if (live === next) return live;
  if (Array.isArray(live) && Array.isArray(next)) {
    const keys = entryKeys(live), have = new Map(keys.map((k, i) => [k, live[i]]));
    const items = entryKeys(next).map((k, i) => (have.has(k) ? putInPlace(have.get(k), next[i]) : next[i]));
    live.length = 0;
    for (const x of items) live.push(x);
    return live;
  }
  if (!isPlain(live) || !isPlain(next)) return next;
  const entries = Object.keys(next).map((k) => [k, putInPlace(live[k], next[k])]);
  for (const k of Object.keys(live)) delete live[k];
  for (const [k, v] of entries) live[k] = v; // in the order of the file
  return live;
}
