// ---------- day reviews ----------
// A day's own review lives in <journal folder>/Days/<date>.md: the three questions of a daily review, one ## section
// each. It is written from the P&L calendar (DayReviewModal) and printed on the review card.
const DAY_QUESTIONS = ['What did I do well today?', 'What could I improve on?', 'What will I focus on for the next session?'];

/** What somebody typed, as it stands in a note: a line beginning "## " gets a backslash in front, or it would be read as the next
 *  heading. `typedText` takes it off again. */
const noteText = (text) => String(text === null || text === undefined ? '' : text).replace(/^([ \t]*)(\\*## )/gm, '$1\\$2');
const typedText = (text) => String(text || '').replace(/^([ \t]*)\\(\\*## )/gm, '$1$2');

/** A note without its properties, line by line. A note written on Windows ends its lines with \r\n: read as any other. */
const FRONT = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
const bodyLines = (content) => String(content || '').replace(FRONT, '').split(/\r?\n/);
/** `change` works on a note with plain line ends; the note keeps the ones it had. */
const keepLineEnds = (content, change) => { const text = String(content); return /\r\n/.test(text) ? change(text.replace(/\r\n/g, '\n')).replace(/\r?\n/g, '\r\n') : change(text); };

/** Note content with the body of `## heading` replaced by `text` ("_—_" when empty); the section is added when missing. */
function withSection(note, heading, text) { return keepLineEnds(note, (content) => sectionInto(content, heading, text)); }
function sectionInto(content, heading, text) {
  const body = noteText(text).trim() || '_—_';
  const lines = String(content).split('\n');
  const start = lines.findIndex((l) => l.trim() === `## ${heading}`);
  if (start < 0) return `${String(content).replace(/\s+$/, '')}\n\n## ${heading}\n${body}\n`;
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  if (end < 0) end = lines.length;
  const rest = lines.slice(end);
  return [...lines.slice(0, start + 1), body, '', ...rest].join('\n').replace(/\n+$/, '\n');
}
/** A day note -> { heading: text } for each ## section. */
function daySections(content) {
  const out = {};
  let current = null, buf = [];
  const flush = () => { if (current !== null) out[current] = typedText(buf.join('\n').trim().replace(/^_—_$/, '')); };
  for (const line of bodyLines(content)) {
    const h = line.match(/^## (.+)$/);
    if (h) { flush(); current = h[1].trim(); buf = []; } else if (current !== null) buf.push(line);
  }
  flush();
  return out;
}
// The forecast of a day: two scenarios with a chart per timeframe, what you anticipate (and your bias), then what
// actually happened with its own charts. Charts are images in <journal folder>/Days/<date>/ named after their slot
// ("bullish-daily", "bearish-h4", "actual-m15"); the note shows them as a table under each heading.
const DAY_TIMEFRAMES = ['Daily', 'H4', 'H1', 'M15']; // the starting set; settings.dayTimeframes holds your own list
const DAY_SCENARIOS = [['bullish', 'Bullish'], ['bearish', 'Bearish']];
const DAY_BIASES = [['bullish', 'Bullish'], ['bearish', 'Bearish'], ['neutral', 'Neutral']];
const DAY_OUTCOMES = [['bullish', 'Bullish day'], ['bearish', 'Bearish day'], ['range', 'Range day']];
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif'];
const tfSlug = (tf) => String(tf).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const shotKey = (group, tf) => `${group}-${tfSlug(tf)}`;
/** Your timeframes (settings.dayTimeframes, or the starting set), plus any that this day already has a chart for, so
 *  removing a timeframe never hides a chart. */
function dayTimeframes(settings, shots) {
  const out = [...(Array.isArray(settings && settings.dayTimeframes) ? settings.dayTimeframes : DAY_TIMEFRAMES)];
  const seen = new Set(out.map(tfSlug));
  for (const key of shots ? shots.keys() : []) {
    const slug = key.slice(key.indexOf('-') + 1);
    if (slug && !seen.has(slug)) { seen.add(slug); out.push(slug.length <= 3 ? slug.toUpperCase() : slug.charAt(0).toUpperCase() + slug.slice(1)); }
  }
  return out;
}
/** One row of chart embeds under the timeframes, or '' when the group has no charts. */
function shotTable(shots, group, tfs = DAY_TIMEFRAMES) {
  const cells = tfs.map((tf) => { const f = shots.get(shotKey(group, tf)); return f ? `![[${f.path}]]` : ' '; });
  if (!cells.length || cells.every((x) => x === ' ')) return '';
  return [`| ${tfs.join(' | ')} |`, `| ${tfs.map(() => '---').join(' | ')} |`, `| ${cells.join(' | ')} |`].join('\n');
}
const predictionBody = (shots, tfs) => DAY_SCENARIOS.map(([key, label]) => `### ${label}\n${shotTable(shots, key, tfs) || '_—_'}`).join('\n\n');
/** Prediction with its chart tables made anew; everything a person wrote there stays, under its own heading. */
function predictionInto(old, shots, tfs) {
  const parts = [{ head: '', lines: [] }];
  for (const line of String(old || '').split('\n')) { if (/^### /.test(line)) parts.push({ head: line.trim(), lines: [] }); else parts[parts.length - 1].lines.push(line); }
  const words = (lines) => withoutCharts(lines).filter((l) => l.trim() !== '_—_').join('\n').trim();
  const out = [], done = new Set();
  for (const part of parts) {
    const of = DAY_SCENARIOS.find(([key, label]) => part.head === `### ${label}` && !done.has(key));
    if (!of) { const text = [part.head, part.head ? part.lines.join('\n').replace(/\s+$/, '') : words(part.lines)].filter(Boolean).join('\n'); if (text) out.push(text); continue; }
    done.add(of[0]);
    const rest = words(part.lines), table = shotTable(shots, of[0], tfs);
    out.push(`${part.head}\n${[table, rest].filter(Boolean).join('\n\n') || '_—_'}`);
  }
  for (const [key, label] of DAY_SCENARIOS) if (!done.has(key)) out.push(`### ${label}\n${shotTable(shots, key, tfs) || '_—_'}`);
  return out.join('\n\n');
}
/** The tables in `lines`: [{ from, to, own }]. `own`: one that shotTable made, a single row of this day's charts. */
function tablesIn(lines) {
  const row = (l) => /^\s*\|/.test(l), out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!row(lines[i])) continue;
    const from = i;
    while (i + 1 < lines.length && row(lines[i + 1])) i++;
    if (!/^\s*\|(\s*:?-+:?\s*\|)+\s*$/.test(lines[from + 1] || '') || i < from + 1) continue; // lines that begin with "|", but no table
    const own = i === from + 2 && /!\[/.test(lines[i]) && /^\s*\|(\s*(!\[\[[^\]]*\b(bullish|bearish|actual)-[^\]]*\]\]|!\[[^\]]*\]\([^)]*\b(bullish|bearish|actual)-[^)]*\))?\s*\|)+\s*$/.test(lines[i]);
    out.push({ from, to: i, own });
  }
  return out;
}
const withoutCharts = (lines) => { const own = tablesIn(lines).filter((t) => t.own); return lines.filter((l, i) => !own.some((t) => i >= t.from && i <= t.to)); };
/** What was typed under "What actually happened", as it stands in the note: a line beginning "|" gets a backslash, so it is no table by
 *  accident. A table a person made stays a table. */
function happenedNote(text) {
  const lines = String(text || '').trim().split('\n'), theirs = tablesIn(lines).filter((t) => !t.own);
  return lines.map((l, i) => (theirs.some((t) => i >= t.from && i <= t.to) ? l : l.replace(/^(\s*)(\\*\|)/, '$1\\$2'))).join('\n');
}
const happenedBody = (shots, text, tfs) => [shotTable(shots, 'actual', tfs), happenedNote(text)].filter(Boolean).join('\n\n');
/** The written part of "What actually happened", without its chart table (a typed line beginning "|" has a backslash in front in the note). */
const happenedText = (body) => withoutCharts(String(body || '').split('\n')).join('\n').trim().replace(/^_—_$/, '').replace(/^(\s*)\\(\\*\|)/gm, '$1$2');
const dayNoteMarkdown = (date, answers = {}, owner = null) => `---\ntype: tv-day\ndate: ${date}\n${owner ? `${owner.kind}: ${JSON.stringify(owner.name)}\n` : ''}---\n\n## Prediction\n${predictionBody(new Map())}\n\n## Anticipation\n_—_\n\n## What actually happened\n_—_\n\n${DAY_QUESTIONS.map((q) => `## ${q}\n${noteText(answers[q]).trim() || '_—_'}`).join('\n\n')}\n`;
// Day notes are kept per account unless settings.dayNotesShared is on: an account's notes (and charts) live in
// Days/Accounts/<account>/, a group's in Days/Groups/<group>/, and All accounts keeps the ones directly in Days/.
/** Whose day notes a view keeps: null for All accounts, else { kind: 'account' | 'group', name }. */
function dayOwnerOf(scope) {
  const s = String(scope || 'all');
  if (s.startsWith('account:')) return { kind: 'account', name: s.slice(8) };
  if (s.startsWith('group:')) return { kind: 'group', name: s.slice(6) };
  return null;
}
/** A folder name for an account or group that links and file systems accept (no # ^ [ ] | / \ : * ? " < >). */
const daySlug = (name) => String(name || '').replace(/[\\/:*?"<>|#^[\]]/g, '-').replace(/\s+/g, ' ').trim().replace(/^\.+/, '') || 'Account';
/** The folder of a view's day notes, inside the journal folder. */
const dayNotesDir = (owner) => (owner ? `Days/${owner.kind === 'group' ? 'Groups' : 'Accounts'}/${daySlug(owner.name)}` : 'Days');
const extOfType = (type) => ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' })[String(type || '').split(';')[0].trim().toLowerCase()] || '';
/** A TradingView snapshot link -> its picture; a link straight to an image stays as it is; anything else -> ''. */
function imageUrlOf(text) {
  const tv = String(text || '').match(/tradingview\.com\/x\/([A-Za-z0-9]+)/);
  if (tv) return `https://s3.tradingview.com/snapshots/${tv[1][0].toLowerCase()}/${tv[1]}.png`;
  return /^https?:\/\/\S+\.(png|jpe?g|webp|gif)(\?\S*)?$/i.test(String(text || '').trim()) ? String(text).trim() : '';
}
/** The picture in a paste: an image on the clipboard, or a TradingView snapshot / image link, fetched. */
async function imageFromPaste(e) {
  const clip = e.clipboardData;
  const item = [...((clip && clip.items) || [])].find((i) => i.kind === 'file' && /^image\//.test(i.type));
  if (item) { const f = item.getAsFile(); return { data: await f.arrayBuffer(), ext: extOfType(f.type) || 'png' }; }
  const url = imageUrlOf(clip ? clip.getData('text/plain') : '');
  if (!url) return null;
  const res = await requestUrl({ url });
  return { data: res.arrayBuffer, ext: extOfType(res.headers && (res.headers['content-type'] || res.headers['Content-Type'])) || ((url.match(/\.(png|jpe?g|webp|gif)(\?|$)/i) || [])[1] || 'png').replace('jpeg', 'jpg') };
}

/** Adds a "## Chart" section embedding the drawing, once. */
function withChartSection(content, path) {
  const embed = `![[${path}]]`;
  return content.includes(embed) ? content : `${content.replace(/\s+$/, '')}\n\n## Chart\n${embed}\n`;
}

