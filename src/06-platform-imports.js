// ---------- platform imports ----------
//
// One engine reads exports from many platforms: CSV (comma, semicolon or tab), HTML statements and Excel .xlsx.
// Every file becomes rows of cells; a platform profile then says which columns mean what. Exports come in two shapes:
// one row per finished trade (mapped straight onto trades) or one row per fill / filled order, paired first in,
// first out per account and symbol: a trade opens when the position leaves flat and closes when it is flat again, so
// adds and partial exits stay inside one trade, and a reversal closes one trade and opens the next.
// Columns are matched by name ignoring case, spaces and underscores; an alias ending in * matches the start of a name
// ("openingtime*" matches "Opening Time (UTC+0)"). The header does not have to be the first row.

const normHeader = (h) => String(h).trim().toLowerCase().replace(/[\s_]/g, '');
/** "$1,234.50", "$(480.00)", "-1 234.50", "0,5", "0.10 Lots", "0.010 BTC" -> number; NaN when there is none, or when the text is
 *  not one number ("21O50.25"). `mark` settles "21.050" and "21,050", which can be read two ways: ',' or '.' is the decimal mark of
 *  the file (see decimalMark), true a file separated by semicolons, where it is the comma. */
const cleanNumber = (v, mark = false) => {
  const s = String(v === undefined || v === null ? '' : v).trim().replace(/−/g, '-').replace(/^\((.*)\)$/, '-$1').replace(/\$\(([^)]*)\)/, '-$1')
    .replace(/^([+-]?)\s*(?:[A-Z]{1,2}(?=\$)|[A-Z]{3}(?=\s+[\d.-]|\s*[$€£¥₫]))/, '$1').replace(/[$€£¥₫đ]\s*/g, '').replace(/^([+-])\s+/, '$1').replace(/(\d)[\s'’](?=\d{3}(?!\d))/g, '$1');
  const m = s.match(/^([+-]?)([\d.,]*\d[.,]?)(e[+-]?\d+)?(.*)$/i);
  if (!m || /^(\S.*\d|\s+[\d.,-]+(?![a-z\d]))/i.test(m[4])) return NaN;
  const seps = m[2].replace(/\d/g, ''), last = seps.slice(-1), groups = m[2].split(/[.,]/);
  let point = ''; // the decimal mark of this number
  if (/^(,+\.|\.+,)$/.test(seps)) point = last;
  else if (seps.length === 1) point = !twoWays(m[2]) ? last : mark === true || mark === ',' ? (last === ',' ? ',' : '') : last === '.' ? '.' : '';
  else if (!/^(,*|\.*)$/.test(seps)) return NaN;
  const whole = point ? groups.slice(0, -1) : groups;
  if (whole.length > 1 && (!/^\d{1,3}$/.test(whole[0]) || whole.slice(1, -1).some((g) => !/^\d{2,3}$/.test(g)) || !/^\d{3}$/.test(whole[whole.length - 1]))) return NaN;
  return Number(`${m[1]}${whole.join('') || '0'}.${point ? groups[groups.length - 1] || '0' : '0'}${m[3] || ''}`);
};
/** "21.050" or "21,050": one mark with three digits behind it, a thousand or a fraction. */
const twoWays = (s) => /^[1-9]\d{0,2}[.,]\d{3}$/.test(s);
/** The decimal mark these cells use, going by the ones that can only be read one way: ',' or '.', '' when none tells. */
function decimalMark(cells) {
  let comma = 0, dot = 0;
  for (const cell of cells) {
    const n = (String(cell === undefined || cell === null ? '' : cell).match(/\d[\d.,]*/) || [''])[0], seps = n.replace(/\d/g, '');
    if (!seps || (seps.length === 1 && twoWays(n))) continue;
    const mark = /^(,{2,}|\.{2,})$/.test(seps) ? (seps[0] === ',' ? '.' : ',') : seps.slice(-1);
    if (mark === ',') comma++; else dot++;
  }
  return comma > dot ? ',' : dot > comma ? '.' : '';
}
/** A number typed into a form, read strictly: "29,815.50", "$1,119", "-120.5", "0,5" (a comma for the decimals) -> the
 *  number; empty, letters or anything else -> NaN, so the form can say which field is wrong. */
function formNumber(v) {
  const s = String(v === undefined || v === null ? '' : v).trim().replace(/−/g, '-').replace(/[$\s]/g, '');
  if (!s) return NaN;
  if (/^[+-]?0,\d+$/.test(s)) return Number(s.replace(',', '.')); // 0,125 lot
  if (/^[+-]?(\d{1,3}(,\d{3})+|\d+)(\.\d*)?$/.test(s) || /^[+-]?\.\d+$/.test(s)) return Number(s.replace(/,/g, ''));
  if (/^[+-]?\d+,\d+$/.test(s)) return Number(s.replace(',', '.'));          // 0,5 lot, 12,5
  if (/^[+-]?[\d,]*\d(\.\d*)?$/.test(s)) return Number(s.replace(/,/g, '')); // commas in odd places: 29,8155.5
  return NaN;
}
/** A price or amount with thousands commas, as it is being typed: "29815.5" -> "29,815.5", "-1119" -> "-1,119".
 *  Only digits, one dot and a leading minus are kept. A comma typed as the decimal mark becomes that dot: the one just
 *  typed at the end ("21,000,"), or after a lone zero ("0,125"). */
function withThousands(raw) {
  const s = String(raw === undefined || raw === null ? '' : raw).replace(/−/g, '-')
    .replace(/^([^.]*\d),$/, '$1.').replace(/^(-?0),(?=\d+$)/, '$1.').replace(/[^\d.-]/g, '');
  const neg = s.startsWith('-') ? '-' : '';
  const body = s.replace(/-/g, '');
  const dot = body.indexOf('.');
  const whole = (dot < 0 ? body : body.slice(0, dot)).replace(/^0+(?=\d)/, '');
  const decimals = dot < 0 ? '' : `.${body.slice(dot + 1).replace(/\./g, '')}`;
  return neg + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + decimals;
}
/** A figure whose last comma the person typed themselves, so it may be their decimal mark: "25000,5" -> "25,000.5",
 *  "120,50" stays. Three digits after it make it a thousands comma, as formNumber reads it. */
function withTypedComma(raw) {
  const s = raw.replace(/−/g, '-').replace(/[^\d,-]/g, '');
  const cut = s.lastIndexOf(',');
  const head = withThousands(s.slice(0, cut).replace(/,/g, '')), tail = s.slice(cut + 1).replace(/-/g, '');
  if (tail.length === 3 && !/^-?0$/.test(head)) return withThousands(s);
  return `${head}${head.includes(',') ? '.' : ','}${tail}`;
}
/** Re-formats a price field with thousands commas while typing, keeping the cursor after the same digit.
 *  `event` is the input event: it tells a typed or pasted comma from the ones added here. */
function formatAmountInput(input, event) {
  const before = input.value;
  const caret = typeof input.selectionStart === 'number' ? input.selectionStart : before.length;
  const how = (event && event.inputType) || '';
  const comma = /^insert/.test(how) && String(event.data || '').includes(',');
  if (/^insert(FromPaste|FromDrop)/.test(how)) input.tvjComma = true;
  // a second comma typed by hand is grouping, so the first one was too
  else if (comma) input.tvjComma = !input.tvjComma;
  if (!before.includes(',') || before.includes('.')) input.tvjComma = false;
  // the commas left after a grouping comma or a deletion are thousands commas, never a decimal mark
  const grouping = (comma && !input.tvjComma) || /^delete/.test(how);
  const after = input.tvjComma ? withTypedComma(before) : withThousands(grouping ? before.replace(/,/g, '') : before);
  if (after === before) return;
  // the decimal mark is one character before and after, whether it stays a comma or becomes a dot
  const counted = (text) => {
    const mark = !text.includes('.') && (input.tvjComma || (after.includes('.') && !grouping)) ? text.lastIndexOf(',') : -1;
    return [...text].map((c, i) => i === mark || /[\d.-]/.test(c));
  };
  const keep = counted(before).slice(0, caret).filter(Boolean).length;
  const kept = counted(after);
  input.value = after;
  let pos = 0;
  for (let seen = 0; pos < after.length && seen < keep; pos++) if (kept[pos]) seen++;
  if (typeof input.setSelectionRange === 'function') input.setSelectionRange(pos, pos);
}
// Exchanges whose TradingView symbols are futures; anything else (BINANCE:, FX:, NASDAQ: …) is traded in units.
const FUTURES_EXCHANGES = /^(CME|CME_MINI|CBOT|CBOT_MINI|COMEX|COMEX_MINI|NYMEX|NYMEX_MINI|ICEUS|ICEEUR|EUREX|CFE|SGX|OSE)$/;
const CURRENCIES = /^(USD|EUR|GBP|JPY|AUD|NZD|CAD|CHF|SGD|HKD|CNH|SEK|NOK|MXN|ZAR|TRY)$/;
/** A symbol traded in units (crypto, forex, stocks), where a point value of 1 is right and no warning is needed. */
function isUnitSymbol(name) {
  const raw = String(name || '').trim().toUpperCase();
  const exchange = raw.match(/^([A-Z0-9_]+):/);
  if (exchange) return !FUTURES_EXCHANGES.test(exchange[1]);
  const s = raw.replace(/^\//, '').split(/[\s@]+/)[0].replace(/\.P$/, '').replace(/[-_/]/g, '');
  if (/\d!?$/.test(s)) return false; // a dated or continuous futures contract (NQZ6, NQ1!)
  if (/(USDT|USDC|BUSD|FDUSD|PERP)$/.test(s) || /^[A-Z0-9]{2,10}USD$/.test(s) && !CURRENCIES.test(s.slice(0, 3))) return true; // crypto
  return s.length === 6 && CURRENCIES.test(s.slice(0, 3)) && CURRENCIES.test(s.slice(3)); // forex pair
}
/** "CME_MINI:NQ1!", "NQ 12-26", "NQ Dec26", "NQZ5@CME", "NQZ26_FUT_CME", "NQZ6", "NQ1", "/MNQZ26", "CON.F.US.ENQ.Z26" -> product root ("NQ"). */
function symbolRoot(name) {
  let s = String(name || '').trim().toUpperCase().replace(/^\//, '');
  s = s.replace(/^[A-Z0-9_]+:/, '').split(/[\s@]+/)[0].split('_')[0]; // NQZ26_FUT_CME (Sierra Chart)
  if (/\d+!$/.test(s)) return s.replace(/\d+!$/, ''); // TradingView continuous contract: NQ1!, NQ2!
  if (CSV_POINT_VALUES[s]) return s;
  const continuous = s.replace(/1$/, '');
  if (s !== continuous && CSV_POINT_VALUES[continuous]) return continuous;
  return contractRoot(s);
}
/** The word a file uses for the side -> 1 (buy) or -1 (sell), 0 when it says neither. Tone marks are dropped first, so "Bán"
 *  and "Ban" are one word; a single letter only counts on its own. "Long > Short" (Hyperliquid) sells through flat. */
const sideOf = (v) => {
  const s = String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').trim().toLowerCase();
  const flip = s.match(/^(long|short)\s*(?:-?>|→)\s*(long|short)/);
  if (flip) return flip[2] === 'long' ? 1 : -1;
  if (/^((open|mo) (long|mua)|(close|dong) (short|ban)|buy|bot|bought|long|cover|(mua|b|bc)(?![a-z]))/.test(s)) return 1;
  if (/^((open|mo) (short|ban)|(close|dong) (long|mua)|sell|sld|sold|short|(ban|s|ss)(?![a-z]))/.test(s)) return -1;
  return 0;
};

// ---- reading files into rows ----

/** Bytes of a text export -> text. MetaTrader saves its HTML reports in UTF-16; everything else is read as UTF-8. */
function decodeExport(buffer) {
  const b = new Uint8Array(buffer);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
  if (b.length > 8 && b[1] === 0 && b[3] === 0 && b[5] === 0) return new TextDecoder('utf-16le').decode(b); // UTF-16 without a mark
  return new TextDecoder('utf-8').decode(b);
}
const decodeEntities = (s) => s.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&apos;/gi, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
/** Every <tr> of an HTML page -> its cell texts. A cell spanning n columns adds n−1 empty cells after it; cells marked
 *  class="hidden" (MetaTrader's spacers) are left out so the data lines up with the header. */
function htmlTableRows(html) {
  const rows = [], all = [...String(html).matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  const end = all.length ? all[all.length - 1].index + all[all.length - 1][0].length : 0, tail = String(html).slice(end), open = tail.match(/<tr\b(?:[^>]*>)?([\s\S]*)$/i);
  // the page ends inside a row, or before its table does: it was cut off
  const rest = open || (all.length && !/<\/table/i.test(tail) ? ['', ''] : null);
  if (rest) { rest[1] += '</td>'; all.push(rest); }
  all.forEach((tr, i) => {
    const row = [];
    for (const td of tr[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)) {
      if (/class\s*=\s*["']?hidden/i.test(td[1])) continue;
      row.push(decodeEntities(td[2].replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim());
      const span = Number((td[1].match(/colspan\s*=\s*["']?(\d+)/i) || [])[1] || 1);
      for (let k = 1; k < span; k++) row.push('');
    }
    if (row.length || tr === rest) rows.push(Object.assign(row, { line: i + 1, cut: tr === rest }));
  });
  return rows;
}
/** Whether the text ends inside a line that says something: no line break behind it, and more than empty cells in it. */
const openLine = (text) => /[^\r\n\t ,;|]/.test(String(text).slice(Math.max(text.lastIndexOf('\n'), text.lastIndexOf('\r')) + 1));
/** Delimited text -> rows (RFC-4180 quoting), with the separator guessed from the first lines: comma, semicolon or tab. */
function parseDelimited(text) {
  const src = String(text).replace(/^\uFEFF/, '');
  const sample = src.split(/\r?\n/).filter((l) => l.trim()).slice(0, 5).join('\n').replace(/"[^"]*"/g, '');
  const counts = { ',': (sample.match(/,/g) || []).length, ';': (sample.match(/;/g) || []).length, '\t': (sample.match(/\t/g) || []).length };
  const sep = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || ',';
  const rows = Object.assign([], { decimalComma: sep === ';', strict: true });
  let row = [], cell = '', line = 1, from = 1;
  const count = (s, what) => s.split(what).length - 1, wide = count(src.slice(0, (src.search(/[\r\n]/) + 1 || src.length + 1) - 1), sep);
  /** The fewest separators a usual line of this file has: a program may leave out the empty last cells. */
  let fewest;
  const least = () => {
    if (fewest === undefined) {
      const plain = src.split(/[\r\n]+/).slice(1).filter((l) => l.trim() && !l.includes('"')), seen = new Map();
      for (const l of plain) { const n = count(l, sep); seen.set(n, (seen.get(n) || 0) + 1); }
      fewest = Math.min(wide, ...[...seen].filter(([n, k]) => n > 0 && k > 1 && k * 10 > plain.length).map(([n]) => n));
    }
    return fewest;
  };
  /** Text over several lines with the separators of whole lines in it: two loose quote marks in one column, not a note. */
  const whole = (s) => { const parts = s.split(/\r\n|\r|\n/), lines = parts.length - 1 - parts.slice(1, -1).filter((l) => !l.trim()).length; return lines > 0 && wide > 0 && count(s, sep) <= lines * wide && count(s, sep) >= lines * least(); };
  /** Where the quoted text that starts at `i` ends; -1 for a quote that is never closed, or not closed at the end of a cell: it is an ordinary character. */
  const closing = (i) => {
    for (let q = src.indexOf('"', i + 1); q >= 0; q = src.indexOf('"', q + 1)) {
      if (src[q + 1] === '"') { q++; continue; }
      const next = src.slice(q + 1, q + 9).trimStart()[0];
      return next === undefined || next === sep || /[\r\n]/.test(src.slice(q + 1, q + 9).match(/^[ ]*(.|[\r\n])?/)[0]) || src[q + 1] === sep ? (whole(src.slice(i + 1, q)) ? -1 : q) : -1;
    }
    return -1;
  };
  const endRow = () => { row.push(cell); cell = ''; if (row.some((c) => c.trim() !== '')) rows.push(Object.assign(row, { line: from, to: line - 1 })); row = []; from = line; };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i], end = ch === '"' && cell.trim() === '' ? closing(i) : -1;
    if (end > 0) { cell = src.slice(i + 1, end).replace(/""/g, '"'); line += (cell.match(/\n|\r(?!\n)/g) || []).length; i = end; }
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && src[i + 1] === '\n') i++; line++; endRow(); }
    else cell += ch;
  }
  endRow();
  if (openLine(src) && rows.length) rows.openEnd = rows[rows.length - 1].line; // no line break behind the last line
  return rows;
}
/** Excel .xlsx -> [{ name, rows }] in workbook order. Dates stay as Excel day numbers; normTime turns them into times. */
async function xlsxSheets(buffer) {
  const files = await unzipFiles(buffer);
  // MetaTrader 5 writes the parts of its Open XML report in UTF-16; Excel and the rest use UTF-8
  // some writers (ATAS) prefix every tag: <x:row>, <x:c>, <x:v>. The prefixes are dropped before reading
  const text = (name) => { const f = files.find((x) => x.name === name); return f ? decodeExport(f.data).replace(/<(\/?)[A-Za-z_][\w.-]*:/g, '<$1') : ''; };
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)]
    .map((m) => decodeEntities([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
  const sheets = files.map((f) => f.name).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
  const colIndex = (ref) => [...ref.replace(/\d+/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  const sheetRows = (xml) => {
  const rows = [];
  for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = (c[1].match(/r="([A-Z]+)\d+"/) || [])[1];
      const type = (c[1].match(/t="(\w+)"/) || [])[1];
      const body = c[2] || '';
      const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let value = '';
      if (type === 's') value = shared[Number(v)] || '';
      else if (type === 'inlineStr') value = decodeEntities([...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''));
      else if (v !== undefined) value = decodeEntities(v);
      const at = ref ? colIndex(ref) : row.length;
      while (row.length < at) row.push('');
      row[at] = value;
    }
    if (row.some((x) => String(x).trim() !== '')) rows.push(Object.assign(row, { line: Number((r[0].match(/^<row\b[^>]*?\br="(\d+)"/) || [])[1]) || rows.length + 1 }));
  }
  return Object.assign(rows, { from1904 });
  };
  const from1904 = /<workbookPr\b[^>]*\bdate1904="(1|true)"/.test(text('xl/workbook.xml')); // day numbers count from 1904
  const targets = new Map([...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map((m) => [
    (m[0].match(/\bId="([^"]*)"/) || [])[1], `xl/${String((m[0].match(/\bTarget="([^"]*)"/) || [])[1] || '').replace(/^\/?(xl\/)?/, '')}`]));
  const named = [...text('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)]
    .map((m) => ({ name: decodeEntities((m[0].match(/\bname="([^"]*)"/) || [])[1] || ''), file: targets.get((m[0].match(/\br:id="([^"]*)"/) || [])[1]) }))
    .filter((x) => sheets.includes(x.file));
  return (named.length ? named : sheets.map((file) => ({ name: '', file }))).map((x) => ({ name: x.name, rows: sheetRows(text(x.file)) }));
}
// the line under the header of a table written without the outer bars: --- | --- | ---
const BARE_TABLE = /^\s*:?-+:?\s*(\|\s*:?-+:?\s*)+$/m;
/** A Markdown table (Notion, Obsidian, GitHub) -> rows; the |---| line under the header is left out. */
function markdownTableRows(text) {
  const rows = Object.assign([], { strict: true }), bare = BARE_TABLE.test(text);
  let last = -1; // the line of the last row: without outer bars, a line right under it with no bar at all is a row cut short
  String(text).split(/\r?\n/).forEach((raw, i) => {
    const line = bare && !raw.trim().startsWith('|') ? raw : raw.trim();
    if (!line.startsWith('|') && !(bare && line.trim() && (/[^\\]\|/.test(line) || last === i - 1))) return;
    last = i;
    const cells = (line.startsWith('|') ? line.replace(/^\|/, '').replace(/\|$/, '') : line).replace(/\\\|/g, '\u0000').split('|').map((c) => c.split('\u0000').join('|').trim()); // "\|" is a pipe inside a cell (no look-behind: older iPhones cannot read one)
    if (cells.every((c) => /^:?-+:?$/.test(c))) return;
    rows.push(Object.assign(cells, { line: i + 1 }));
  });
  if (openLine(text) && rows.length) rows.openEnd = rows[rows.length - 1].line;
  return rows;
}
/** Pasted text -> rows: a Markdown table, an HTML table, or delimited lines (Google Sheets and Excel copy as tabs). */
function pastedRows(text) {
  const t = String(text || ''), lines = t.split(/\r?\n/).filter((l) => l.trim()); // not trimmed: the first and last cells may be empty
  if (!lines.length) return [];
  if (/<table[\s>]/i.test(t)) return htmlTableRows(t);
  if (BARE_TABLE.test(t) || lines.filter((l) => l.trim().startsWith('|')).length >= Math.ceil(lines.length / 2)) return markdownTableRows(t);
  return parseDelimited(t);
}
/** A chosen file -> { rows, text }. */
async function readExport(name, buffer) {
  const b = new Uint8Array(buffer);
  if (/\.xlsx$/i.test(name) || (b[0] === 0x50 && b[1] === 0x4b)) {
    const sheets = await xlsxSheets(buffer);
    return { rows: sheets.length ? sheets[0].rows : [], text: '', sheets };
  }
  const text = decodeExport(buffer);
  if (/\.md$/i.test(name)) return { rows: markdownTableRows(text), text };
  return { rows: /<table[\s>]/i.test(text) ? htmlTableRows(text) : parseDelimited(text), text };
}

// ---- times ----

const pad2 = (n) => String(n).padStart(2, '0');
const wallClock = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
/** Any time a platform writes -> "YYYY-MM-DD HH:MM:SS" or the M/D/YYYY form that parseStamp reads, as written in the file. */
function plainTime(value, dayFirst, old = false) { // old: as 1.1.4 did
  let s = String(value === undefined || value === null ? '' : value).trim();
  s = s.replace(/^(\d{4})(\d{2})(\d{2})[;,\sT-]*(\d{2}):?(\d{2}):?(\d{2})?$/, (_, y, mo, d, h, mi, se) => `${y}-${mo}-${d} ${h}:${mi}:${se || '00'}`); // 20261006;093048 (IBKR Flex)
  if (!old) s = plainNoon(s).replace(/^(\d{1,2})-(\d{1,2})-(\d{4})/, '$1/$2/$3'); // 26-12-2026
  s = s.replace(/^(\d{4})[./](\d{1,2})[./](\d{1,2})/, (_, y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`); // 2026.10.06 (MetaTrader)
  if (dayFirst) s = s.replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/, (_, d, m, y) => `${y}-${pad2(m)}-${pad2(d)}`); // 06/10/2026 = 6 October
  s = s.replace(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/, (_, d, m, y) => `${y}-${pad2(m)}-${pad2(d)}`); // 06.10.2026 (day first)
  return s.replace(/^(\d{4}-\d{2}-\d{2}),?\s*-?\s*(?=\d)/, '$1 ').replace(/^(\d{1,2}\/\d{1,2}\/\d{4}),?\s*-?\s*(?=\d)/, '$1 ');
}
/** The exact moment (UTC ms) of a time whose zone the file gives: epoch seconds or milliseconds, a trailing Z or offset, or
 *  utcOffset from a header such as "Time (UTC+0)". NaN for any other time. */
function utcMoment(value, utcOffset = null, dayFirst = false, old = false) {
  const raw = String(value === undefined || value === null ? '' : value).trim();
  if (/^\d{12,13}$/.test(raw)) return Number(raw);
  if (/^\d{10}$/.test(raw)) return Number(raw) * 1000;
  if (isExcelDay(raw)) return NaN;
  const s = plainTime(raw, dayFirst, old);
  const zoned = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)(?:\.\d+)?\s*(Z|UTC|GMT|[+-]\d{2}(?::?\d{2})?)$/i);
  if (zoned) return Date.parse(`${zoned[1]}T${zoned[2].length === 5 ? `${zoned[2]}:00` : zoned[2]}${/^[a-z]/i.test(zoned[3]) ? 'Z' : zoned[3].replace(/^([+-]\d{2}):?(\d{2})?$/, (_, h, m) => `${h}:${m || '00'}`)}`);
  return utcOffset !== null ? stampMs(old ? wordless(s) : s) - utcOffset * 3600000 : NaN;
}
/** The offset a time writes behind itself ("10:00:00 -06:00", "10:00Z"), as "-06:00"; '' when it writes none. */
function writtenOffset(value) {
  const m = /\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(?:[ap]\.?m\.?)?\s*(Z|UTC|GMT|([+-])(\d{2}):?(\d{2})?)\s*$/i.exec(String(value || ''));
  return !m ? '' : m[2] ? `${m[2]}${m[3]}:${m[4] || '00'}` : '+00:00';
}
const isExcelDay = (s) => /^\d{5}(\.\d+)?$/.test(s) && Number(s) > 20000 && Number(s) < 80000;
const utcText = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
/** A time from the file as a wall clock. One whose zone is known (see utcMoment) is moved to `zone`, or to this
 *  computer's clock when none is chosen; the others are kept as written. Excel day numbers are read too. */
function normTime(value, utcOffset = null, dayFirst = false, zone = '', old = false) {
  const s = String(value === undefined || value === null ? '' : value).trim();
  if (!s) return '';
  const at = utcMoment(s, utcOffset, dayFirst, old);
  if (Number.isFinite(at)) return zone ? utcText(at + zoneOffsetMinutes(zone, at) * 60000) : wallClock(new Date(at));
  if (isExcelDay(s)) return utcText(Math.round((Number(s) - 25569) * 86400000)); // no time zone
  return plainTime(s, dayFirst, old).replace('T', ' ').replace(/(\d{2}:\d{2}(:\d{2})?)\.\d+$/, '$1');
}

// ---- columns ----

/** Finds the header row (the first row with every `signature` column, searched in the first 80 rows) and returns a
 *  reader for the columns named in `aliases` ({ field: [names] }), or null. */
function columnsOf(rows, aliases, signature = []) {
  const matches = (h, name) => { const n = normHeader(name); return n.endsWith('*') ? h.startsWith(n.slice(0, -1)) : h === n; };
  const look = rows.slice(0, 80);
  const at = look.findIndex((r) => { const hs = r.map(normHeader); return signature.every((s) => hs.some((h) => matches(h, s))); });
  if (at < 0) return null;
  const hs = rows[at].map(normHeader);
  const idx = {}, all = {}, offset = {};
  for (const [field, names] of Object.entries(aliases)) {
    all[field] = hs.map((h, i) => (names.some((n) => matches(h, n)) ? i : -1)).filter((i) => i >= 0);
    idx[field] = names.map((n) => hs.findIndex((h) => matches(h, n))).find((i) => i >= 0) ?? -1;
    const utc = idx[field] >= 0 ? hs[idx[field]].match(/(?:utc|gmt)([+-]\d+(?:\.\d+)?)?(?::(\d{2}))?/) : null;
    offset[field] = utc ? Number(utc[1] || 0) + (Number(utc[2] || 0) / 60) * (/^-/.test(utc[1] || '') ? -1 : 1) : null;
  }
  const same = hs.join('|'), body = rows.slice(at + 1).filter((r) => r.map(normHeader).join('|') !== same); // two exports pasted together: the second heading is no line
  // a column's own decimal mark, else the file's (see decimalMark)
  const cellsOf = (i) => body.filter((r) => !shape(r)).map((r) => r[i]), figures = NUMBER_FIELDS.flatMap((f) => all[f] || []), marks = new Map();
  let file;
  const markOf = (i) => {
    if (!marks.has(i)) { if (file === undefined) file = decimalMark(figures.flatMap(cellsOf)); marks.set(i, decimalMark(cellsOf(i)) || file || !!rows.decimalComma); }
    return marks.get(i);
  };
  /** "43.612" in a file in which every figure is like that: [the cell, how it is read, how it could be], null when a figure tells which mark it is. */
  const either = () => {
    if (rows.from1904 !== undefined) return null; // the cells of a workbook are numbers already
    const i = figures.find((x) => !decimalMark(cellsOf(x)) && !file && cellsOf(x).some((v) => /\d[.,]\d/.test(v || '') && twoWays(String(v).replace(/[^\d.,]/g, ''))));
    if (i === undefined) return null;
    markOf(i);
    const v = file ? undefined : cellsOf(i).find((x) => twoWays(String(x || '').replace(/[^\d.,]/g, '')));
    return v === undefined ? null : [String(v).trim(), ...[markOf(i), markOf(i) === ',' || markOf(i) === true ? '.' : ','].map((m) => cleanNumber(v, m)).filter((x, k, xs) => !k || x !== xs[0]).map(figureText)];
  };
  const number = (v, f) => cleanNumber(v, idx[f] >= 0 ? markOf(idx[f]) : !!rows.decimalComma);
  // how many cells a line has: as many as the heading, or as nearly all lines have (some programs leave out the empty last ones, or add one)
  const counts = new Map();
  for (const r of body) counts.set(r.length, (counts.get(r.length) || 0) + 1);
  const [usual, often] = [...counts].sort((a, b) => b[1] - a[1] || Math.abs(a[0] - hs.length) - Math.abs(b[0] - hs.length))[0] || [hs.length, 0], full = often > 1 && !counts.has(hs.length) ? usual : hs.length;
  const furthest = (fields) => Math.max(...fields.flatMap((f) => all[f] || []), 0), lastUsed = furthest(Object.keys(all));
  const lastNeeded = furthest(Object.keys(all).filter((f) => !/^(id|account|stop|status|effect)$/.test(f))); // a line may leave these out at its end
  /** Where lines differ in length, one with "21,050.25" written without quotes can be as long as the heading: "21" and "050.25", which only together
   *  are a figure like the others of that column. */
  const loose = new Map(), middle = new Map(), midOf = (i, name) => {
    const mark = (x) => decimalMark(body.map((r) => r[x])), key = `${i}|${name}`;
    if (!loose.has(i)) loose.set(i, mark(i) || figures.map(mark).find(Boolean) || !!rows.decimalComma); // of all the lines, for the good ones are not known yet
    const sizes = (rs) => rs.map((r) => Math.abs(cleanNumber(r[i], loose.get(i)))).filter(Number.isFinite).sort((a, b) => a - b);
    // of the same contract where the file has others of it
    if (!middle.has(key)) { const own = sizes(body.filter((r) => r.length <= usual && r[idx.symbol] === name)), v = own.length ? own : sizes(body); middle.set(key, v[Math.floor(v.length / 2)] || 0); }
    return middle.get(key);
  };
  /** The most digits a figure of a column has behind its mark, for one contract. */
  const parted = new Map(), broken = (i, name) => {
    const key = `${i}|${name}`;
    if (!parted.has(key)) parted.set(key, body.reduce((most, r) => (r.length <= usual && r[idx.symbol] === name ? Math.max(most, (String(r[i] || '').match(/\d[.,](\d+)\s*$/) || ['', ''])[1].length) : most), 0));
    return parted.get(key);
  };
  const clock = (v) => /\d[-/.]\d{1,2}[-/.]\d|\d:\d\d/.test(String(v || '')), timed = new Map();
  const isTimed = (i) => { if (!timed.has(i)) { const some = body.slice(0, 200); timed.set(i, some.filter((r) => clock(r[i])).length * 2 > some.length); } return timed.get(i); };
  /** The time stands one cell further than in the other lines. */
  const moved = (r) => r.some((v, i) => i > 0 && !clock(r[i - 1]) && clock(v) && isTimed(i - 1) && !isTimed(i));
  const shortest = Math.min(...counts.keys()), known = new Map(), others = (r) => { const name = r[idx.symbol]; if (!known.has(name)) known.set(name, body.filter((x) => x[idx.symbol] === name).length); return known.get(name) > 1; };
  const costs = ['entry', 'exit', 'price'].flatMap((f) => all[f] || []), plain = (v) => /^\s*-?\d[\d.,]*\s*$/.test(v || '');
  /** A bare number in a column of words, where no other line has one. */
  const bare = new Map(), stray = (r) => r.some((v, i) => {
    if (!plain(v) || i >= hs.length || figures.includes(i)) return false;
    if (!bare.has(i)) bare.set(i, body.filter((x) => plain(x[i])).length);
    return bare.get(i) * 2 < body.length || bare.get(i) === 1;
  });
  const split = (r) => r.length > (others(r) ? shortest : usual) && (moved(r) || figures.some((i) => {
    const whole = String(r[i] || '').trim(), rest = String(r[i + 1] || '').trim(), name = r[idx.symbol], cost = costs.includes(i);
    if (!/^-?\d+$/.test(whole) || !/^\d+([.,]\d+)?$/.test(rest)) return false;
    const off = (v, at) => Math.abs(Math.log(Math.abs(Number(String(v).replace(',', '.'))) / midOf(at, name)));
    const thousand = /^-?[1-9]\d{0,2}$/.test(whole) && /^\d{3}([.,]|$)/.test(rest), wrong = off(whole, i) > 0.7, next = costs.includes(i + 1) ? off(rest, i + 1) : 0, after = next > 0.7 || (next > 0.3 && rest.length <= broken(i, name));
    // "31,195" for 31.195 and "21,050.25": together a price of this contract, while apart one of them is no price of it, or the last figure stands among the words
    if (cost && ((/^\d+$/.test(rest) && broken(i, name) && off(`${whole}.${rest}`, i) < 0.1) || (thousand && off(`${whole}${rest}`, i) < 0.7))) return wrong || after || stray(r);
    // the same in a size, or in the fees and the profit
    return thousand && (i === idx.qty ? wrong && after && off(`${whole}${rest}`, i) < 0.7 : !cost && stray(r));
  }));
  /** Why a line cannot be trusted as a whole: 'cut' (the file ends in it) or 'cells' (too many or too few, so they may stand in the wrong columns), '' when it can. */
  const shape = (r) => (r.cut ? 'cut' : !rows.strict ? '' : r.length > Math.max(full, often > 1 && often > 3 * (counts.get(hs.length) || 0) ? usual : 0) || r.slice(hs.length).some((v) => String(v).trim() !== '') || split(r) ? 'cells' : r.length >= full ? '' : r === rows[rows.length - 1] && rows.openEnd && lastUsed >= r.length - (r.length < usual ? 1 : 0) ? 'cut' : lastNeeded >= r.length ? 'cells' : '');
  return { at, either, header: rows[at], semicolons: !!rows.decimalComma, body, from1904: !!rows.from1904, get: (r, f) => (idx[f] >= 0 ? r[idx[f]] : undefined), has: (f) => idx[f] >= 0, title: (f) => hs[idx[f]] || '',
    all: (r, f) => (all[f] || []).map((i) => r[i]), figures: (r, f) => (all[f] || []).map((i) => cleanNumber(r[i], markOf(i))), titles: (f) => (all[f] || []).map((i) => hs[i]),
    utc: (f, old) => (old && offset[f] !== null ? Math.trunc(offset[f]) : offset[f]), number, // old: UTC+5:30 was read as five hours
    num: (r, f) => number(idx[f] >= 0 ? r[idx[f]] : undefined, f), shape };
}
const NUMBER_FIELDS = ['entry', 'exit', 'price', 'qty', 'stop', 'pnl', 'fees', 'buy', 'sell'];
/** Text with digits in it that is no number. */
const garbled = (v, n) => !Number.isFinite(n) && /\d/.test(String(v === undefined || v === null ? '' : v));
/** A time that is written but on no calendar or clock ("31/02/2026 10:00"). A day without a time is not one. */
const noTime = (cell, read) => /\d.*\d:\s?\d/.test(String(cell || '')) && !readStamp(read);
/** The lines of an own sheet that stand in it a second time, number and all, when no two other lines share a number. */
function repeatedLines(c) {
  const seen = new Set(), ids = new Map(), twice = new Set();
  if (!c.has('id') || c.title('id') === 'position') return twice;
  for (const r of c.body) {
    const id = String(c.get(r, 'id') || '').trim(), line = r.join('\u0001');
    if (!/\d/.test(id)) continue;
    if (seen.has(line)) { twice.add(r); continue; }
    seen.add(line);
    ids.set(id, (ids.get(id) || 0) + 1);
  }
  return [...ids.values()].every((n) => n === 1) ? twice : new Set();
}
const timeCell = (c, r, field, dateField, old = false) => {
  const cell = c.get(r, field), raw = !old && c.from1904 && isExcelDay(String(cell).trim()) ? String(Number(cell) + 1462) : cell;
  const date = dateField && c.has(dateField) && !/\d{4}|\d\/\d/.test(String(raw || '').slice(0, 10)) ? `${c.get(r, dateField)} ` : '';
  return `${date}${raw || ''}`.trim();
};
/** Whether 3/12/2026 in these columns means 3 December. A first number above 12 in any row proves it and a second one above
 *  12 disproves it. A format known to write the day first does so otherwise; for the rest nothing in the file can tell,
 *  and `how.dayFirst` (the answer given in the dialog) or `how.habit(format)` decides. Returns { dayFirst, slashes, ask }:
 *  ask is the first dates of the file, as written, when both readings are possible and differ. */
function dayOrder(c, fields, format, how = {}) {
  const isDay = (d, m, y) => m <= 12 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate(); // 31/02/2026 proves nothing
  const dates = c.body.flatMap((r) => fields.map((f) => String(c.get(r, f) || '').match(/^\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})/))).filter((m) => m && (isDay(m[1], m[2], m[3]) || isDay(m[2], m[1], m[3])));
  if (dates.some((m) => m[1] > 12)) return { dayFirst: true, slashes: true, ask: null };
  if (dates.some((m) => m[2] > 12) || format.dayFirst || !dates.some((m) => +m[1] !== +m[2])) return { dayFirst: !!format.dayFirst && !dates.some((m) => m[2] > 12), slashes: !!dates.length, ask: null };
  const dayFirst = typeof how.dayFirst === 'boolean' ? how.dayFirst : !!(how.habit && how.habit(format));
  return { dayFirst, slashes: true, ask: [...new Set(dates.map((m) => m[0].trim()))].slice(0, 2) };
}
/** A date from the file ("01/12/2026") for a person, read day first or month first: "1 Dec 2026". */
const readDate = (text, dayFirst) => {
  const [a, b, y] = text.split(/[/-]/).map(Number), [d, m] = dayFirst ? [a, b] : [b, a];
  return LANG === 'vi' ? `${d} tháng ${m}, ${y}` : `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
};
/** Whether this computer writes the day before the month. */
const computerDayFirst = () => { const order = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date()).map((x) => x.type); return order.indexOf('day') < order.indexOf('month') && order.indexOf('year') > 0; };
/** The sign a cost has in each fee column of a fills file: 1, -1, or 0 when nothing tells (then every fee is a cost). A maker
 *  rebate has the other sign. feePaid: the platform writes what you paid as a positive number. */
function feeSigns(c, format) {
  const rows = c.body.filter((r) => !c.shape(r)).map((r) => c.figures(r, 'fees')), titles = c.titles('fees');
  if (format.signedCosts) return titles.map(() => -1); // what you paid is written below zero, what you got above
  const signs = titles.map((_, i) => {
    const fees = rows.map((x) => x[i]).filter((v) => Number.isFinite(v) && v), up = fees.filter((v) => v > 0).length, down = fees.length - up;
    if (format.feePaid && (up || format.feePaid === 'always')) return 1;
    const most = Math.sign(up - down);
    return most === Math.sign(sum(fees)) ? most : 0;
  });
  // swap is paid or received: where costs are written with a minus, a swap above zero is money you got
  return signs.map((s, i) => (/^swap/.test(titles[i]) && (signs.some((x, k) => x < 0 && !/^swap/.test(titles[k])) || rows.some((x) => x[i] < 0)) ? -1 : s));
}
/** What a line cost: its fee columns, each with its own sign. */
const paidBy = (c, r, signs) => sum(c.figures(r, 'fees').map((v, i) => (!Number.isFinite(v) ? 0 : signs[i] ? v * signs[i] : Math.abs(v))));
const badFee = (c, r) => { const read = c.figures(r, 'fees'); return c.all(r, 'fees').some((v, i) => garbled(v, read[i])); };

// ---- turning rows into trades ----

/** Point value and market for a symbol: units (crypto, stocks, forex) are 1; CFD lots use the CFD table or the
 *  broker's own P&L; futures use the contract list. `derived` is profit ÷ (price move × size) when the file has it. */
const futuresValue = (root) => CSV_POINT_VALUES[root] || INSTRUMENTS.futures[root] || null;
function pointValueFor(raw, root, market, derived) {
  if (market === 'units' || (market !== 'cfd' && isUnitSymbol(raw))) return { pointValue: 1, market: 'futures', known: true };
  if (market === 'cfd') {
    const known = instrumentValue('cfd', raw);
    if (known && (!Number.isFinite(derived) || Math.abs(derived - known) / known < 0.002)) return { pointValue: known, market: 'cfd', known: true };
    return Number.isFinite(derived) && derived > 0 ? { pointValue: Number(derived.toPrecision(6)), market: 'cfd', known: true } : { pointValue: known || 1, market: 'cfd', known: !!known };
  }
  if (futuresValue(root)) return { pointValue: futuresValue(root), market: 'futures', known: true };
  if (Number.isFinite(derived) && derived > 0) return { pointValue: Number(derived.toPrecision(6)), market: 'futures', known: true };
  return { pointValue: 1, market: 'futures', known: false };
}
// crumbs of binary fractions go, everything a platform writes stays: 0.00012345 BTC of fees adds up over a year
const exactly = (v) => Number((v || 0).toFixed(8));
function importedTrade(f) {
  return {
    id: `csv-${f.id}`, date: f.stamp.date, time: f.stamp.time, symbol: f.symbol, direction: f.direction, entry: f.entry, exit: f.exit,
    stop: Number.isFinite(f.stop) && f.stop > 0 ? f.stop : null, qty: f.qty, pointValue: f.pointValue,
    fees: exactly(f.fees), account: f.account || '', setups: [], tags: [], mistakes: [], thesis: '', notes: '',
    reviewed: false, review: [], duration: f.held > 0 ? f.held : null, market: f.market || 'futures',
    pnlOverride: Number.isFinite(f.pnlOverride) ? exactly(f.pnlOverride) : null,
  };
}

/** For each contract and account of a file of fills: its fills in time order and the position it was in before the first one, as the
 *  size that leaves it flat most often (0 when nothing says it was in one). */
function openingPositions(fills) {
  const groups = new Map();
  fills.forEach((f, i) => { const k = `${f.contract}|${f.own || f.account}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
  return [...groups.values()].map((idx) => {
    idx.sort((a, b) => (fills[a].ms - fills[b].ms) || ((fills[a].seq ?? a) - (fills[b].seq ?? b)));
    let run = 0, start = 0;
    const flatAt = new Map([[0, 1]]);
    for (const i of idx) { run += fills[i].side * fills[i].qty; const p = Number((-run).toFixed(8)) || 0; flatAt.set(p, (flatAt.get(p) || 0) + 1); }
    for (const [p, n] of flatAt) if (n > (flatAt.get(start) || 0)) start = p;
    return { idx, start };
  });
}
/** The contracts whose first fill in the file looks like the end of a trade opened before it. */
const startsInside = (fills) => openingPositions(fills).filter(({ idx, start }) => start && Math.sign(start) !== fills[idx[0]].side).map(({ idx }) => fills[idx[0]].contract);
/** Takes out the first fills of a contract when they end a trade that is in the journal whole: the note of a trade made of fills has
 *  the moment of its first fill in its id. Returns how many. */
function dropKnownStart(fills, prefix, have) {
  const spans = have.map((t) => ({ t, m: String(t.id).replace(/~.*$/, '').match(/-(\d{12,14})$/) })).filter((x) => x.m && x.t.duration && String(x.t.id).startsWith(prefix))
    .map(({ t, m }) => ({ from: Number(m[1]), to: Number(m[1]) + t.duration * 1000, side: t.direction === 'short' ? -1 : 1, key: `${t.account || ''}|${t.symbol}` }));
  if (!spans.length) return 0;
  const drop = new Set(), starts = new Set(fills.map((f) => `${f.account || ''}|${f.symbol}|${f.side}|${f.ms}`)); // a trade whose first fill is in the file is read from it whole
  for (const { idx } of openingPositions(fills)) {
    const first = fills[idx[0]], key = `${first.account || ''}|${first.symbol}`;
    const was = `${first.idAccount ?? first.account ?? ''}|${first.symbol}`; // a note made before the file's account column was read has no account
    const span = spans.find((x) => (x.key === key || x.key === was) && !starts.has(`${key}|${x.side}|${x.from}`) && x.from < first.ms && first.ms <= x.to + 1000 && idx.some((i) => Math.abs(fills[i].ms - x.to) <= 1000 && fills[i].side === -x.side));
    if (!span) continue;
    // the fill in that last second that brings the position to nothing. The next trade can open in the same second: of two that could
    // be it, the one after which the rest of the file comes back to nothing most often
    let run = 0, best = null;
    const sums = idx.map((i) => (run += fills[i].side * fills[i].qty));
    idx.forEach((i, k) => {
      if (Math.abs(fills[i].ms - span.to) > 1000 || fills[i].side !== -span.side || sums[k] * span.side >= 0) return;
      const flats = sums.slice(k + 1).filter((v) => Math.abs(v - sums[k]) < 1e-9).length;
      if (!best || flats >= best.flats) best = { k, flats };
    });
    if (best) for (const i of idx.slice(0, best.k + 1)) drop.add(i);
  }
  for (const i of [...drop].sort((a, b) => b - a)) fills.splice(i, 1);
  return drop.size;
}
/** A file that starts inside a trade holds the fills that close a position opened before it. For each contract and
 *  account, the position held at the start is the one that leaves you flat most often (traders end most trades
 *  flat); the fills that close it are taken out of `fills` (a reversing fill keeps its other part). Returns how
 *  many fills were taken out. */
function dropUnseenOpening(fills) {
  const drop = new Set();
  for (const group of openingPositions(fills)) {
    const { idx } = group;
    let { start } = group;
    for (const i of idx) {
      if (!start) break;
      const f = fills[i];
      if (Math.sign(f.side) === Math.sign(start)) break; // the next fill adds to it: the file's own trades begin
      const take = Math.min(f.qty, Math.abs(start));
      start -= Math.sign(start) * take;
      if (take >= f.qty) drop.add(i);
      else f.qty -= take;
    }
  }
  for (const i of [...drop].sort((a, b) => b - a)) fills.splice(i, 1);
  return drop.size;
}

// ---- which of two fills in one second came first ----
const pairedAs = (f) => `${f.own || f.account || ''}|${f.contract}`; // the file's own account: two accounts read into one are still two positions
/** How often a list's time goes back and on, from each line to the next. */
const timeSteps = (list) => list.reduce((n, f, i) => (i && f.ms < list[i - 1].ms ? [n[0] + 1, n[1]] : i && f.ms > list[i - 1].ms ? [n[0], n[1] + 1] : n), [0, 0]);
/** Puts the fills of one second in order (`seq`, lower came first), from what the file itself holds: the way its lines run in
 *  time (a contract's own lines, else the other contracts', else the file's); where that says nothing, a column that says which
 *  fill opens and which closes, else the fill numbers. Returns the runs of one second whose order none of these settles. */
function orderFills(fills) {
  const groups = new Map();
  fills.forEach((f, i) => { const k = pairedAs(f); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(Object.assign(f, { seq: i, line: i })); });
  const own = new Map([...groups].map(([k, list]) => [k, timeSteps(list)])), whole = timeSteps(fills);
  const pooled = [...own.values()].reduce((a, n) => [a[0] + n[0], a[1] + n[1]], [0, 0]);
  const byTime = [...groups.values()].map((list) => [...list].sort((a, b) => a.ms - b.ms));
  // the fill numbers are trusted by themselves when they rise with the clock wherever the clock tells two fills apart
  const numbered = (f) => /^\d+$/.test(String(f.id || '').trim()), pairs = byTime.flatMap((list) => list.slice(1).map((b, i) => [list[i], b])).filter(([a, b]) => b.ms > a.ms && numbered(a) && numbered(b));
  const trusted = pairs.length > 0 && pairs.every(([a, b]) => Number(b.id) > Number(a.id));
  const unsettled = [];
  for (const [key, list] of groups) {
    const say = [own.get(key), pooled, whole].find((n) => n[0] || n[1]) || [0, 0], settled = !say[0] !== !say[1];
    const newest = settled ? say[0] > 0 : whole[0] > whole[1];
    for (const f of list) f.seq = newest ? -f.seq : f.seq;
    const sorted = [...list].sort((a, b) => a.ms - b.ms || a.seq - b.seq);
    let pos = 0;
    for (let i = 0, j = 0; i < sorted.length; i = j) {
      while (j < sorted.length && sorted[j].ms === sorted[i].ms) j++;
      let run = sorted.slice(i, j);
      if (!settled && run.some((f) => f.side !== run[0].side)) {
        // adds to the position held, then what closes it, then what opens the other way; from nothing, what opens comes first
        const held = Math.abs(pos) < 1e-9 ? 0 : Math.sign(pos), when = (f) => (f.mark < 0 ? 1 : !held || f.side === held ? 0 : 2);
        const marked = run.every((f) => f.mark) && new Set(run.map((f) => f.mark)).size > 1 && (held || new Set(run.filter((f) => f.mark > 0).map((f) => f.side)).size === 1);
        const byNumber = !marked && run.every(numbered), seqs = run.map((f) => f.seq);
        if (marked) run = [...run].sort((a, b) => when(a) - when(b));
        else if (byNumber) run = [...run].sort((a, b) => Number(a.id) - Number(b.id));
        run.forEach((f, k) => { f.seq = seqs[k]; });
        if (!marked && !(byNumber && trusted)) unsettled.push(run);
      }
      pos += run.reduce((n, f) => n + f.side * f.qty, 0);
    }
  }
  return unsettled;
}
/** The trades and open positions whose direction, size or prices would be others with the fills of one second the other way round. */
function orderDoubts(paired, unsettled, pair) {
  if (!unsettled.length) return [];
  const flipped = new Map();
  for (const run of unsettled) run.forEach((f, i) => flipped.set(f.n, run[run.length - 1 - i].seq));
  const other = pair(flipped);
  const list = (r) => [...r.trades.map((t) => ({ key: [t.symbol, t.direction, t.qty, t.entry, t.exit, t._span[0]].join('|'), symbol: t.symbol, direction: t.direction, at: `${t.date} ${t.time}` })),
    ...r.held.map((h) => ({ key: ['open', h.symbol, h.direction, h.qty, h.price].join('|'), symbol: h.symbol, direction: h.direction, at: `${h.stamp.date} ${h.stamp.time}` }))];
  const a = list(paired), b = list(other), only = (x, y) => { const rest = y.map((t) => t.key); return x.filter((t) => { const i = rest.indexOf(t.key); if (i >= 0) rest.splice(i, 1); return i < 0; }); };
  const mine = only(a, b);
  return mine.length ? mine : only(b, a);
}

/** Fills -> finished trades, first in first out for each account and contract (December and March are two positions). newest: the file has its last fill on top, so of two in one second the lower line came first. fill: { ms, stamp, symbol, contract, raw, side (+1 / -1), qty, price, fee, account, id }. */
function tradesFromFills(fills, prefix, market, newest = false, bare = false) { // bare: without `_later`, for a second pairing that is only compared
  const groups = new Map();
  fills.forEach((f, seq) => {
    const key = pairedAs(f);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ ...f, seq: f.seq ?? (newest ? -seq : seq) });
  });
  const trades = [], held = []; // held: the positions still open after the last fill
  for (const list of groups.values()) {
    list.sort((a, b) => a.ms - b.ms || a.seq - b.seq);
    // sums of long fractions leave crumbs behind (10000000.1 + 20000000.2 is not 30000000.3): less than this is nothing
    const crumb = list.reduce((most, f) => Math.max(most, f.qty * 1e-12), 1e-9);
    let pos = 0, cur = null;
    for (const f of list) {
      let qty = f.qty;
      const feePer = f.qty ? (f.fee || 0) / f.qty : 0;
      while (qty > crumb) {
        if (Math.abs(pos) < crumb) { pos = 0; cur = { side: f.side, first: f, last: f, entries: [], exits: [], fees: 0, of: new Set() }; }
        cur.of.add(f.n);
        if (pos === 0 || Math.sign(pos) === f.side) {
          cur.entries.push([f.price, qty]); cur.fees += feePer * qty; pos += f.side * qty; qty = 0;
        } else {
          const take = Math.min(qty, Math.abs(pos));
          cur.exits.push([f.price, take]); cur.fees += feePer * take; cur.last = f; pos += f.side * take; qty -= take;
          if (Math.abs(pos) < crumb) {
            const q = sum(cur.entries.map(([, n]) => n));
            const pv = f.pointValue ? { pointValue: f.pointValue, market: 'futures' } : pointValueFor(cur.first.raw, cur.first.symbol, market, NaN);
            const idFrom = (x) => `${prefix}-${x.idAccount ?? x.account ?? ''}-${x.symbol}-${x.id || ''}-${x.ms}`;
            trades.push(Object.assign(importedTrade({
              id: idFrom(cur.first),
              stamp: cur.first.stamp, symbol: cur.first.symbol, direction: cur.side > 0 ? 'long' : 'short',
              entry: sum(cur.entries.map(([p, n]) => p * n)) / q, exit: sum(cur.exits.map(([p, n]) => p * n)) / q, qty: Math.round(q * 1e8) / 1e8,
              fees: cur.fees, held: (cur.last.ms - cur.first.ms) / 1000, account: cur.first.account, ...pv,
            }), { _own: cur.first.own || '', _accountless: [`csv-${prefix}-`, `-${cur.first.symbol}-${cur.first.id || ''}-${cur.first.ms}`], _span: [cur.first.ms, cur.last.ms], _utc: Number.isFinite(cur.first.utc), _read: `${cur.first.stamp.date} ${cur.first.stamp.time}`, _fills: [...cur.of], _later: bare ? [] : list.filter((x) => x !== cur.first && cur.of.has(x.n)).map((x) => `csv-${idFrom(x)}`) }));
            pos = 0; cur = null;
          }
        }
      }
    }
    if (cur) held.push({ account: cur.first.account, symbol: cur.first.symbol, direction: cur.side > 0 ? 'long' : 'short', qty: Number(Math.abs(pos).toFixed(8)), stamp: cur.first.stamp,
      price: Number((sum(cur.entries.map(([p, n]) => p * n)) / sum(cur.entries.map(([, n]) => n))).toPrecision(12)) });
  }
  return { trades, open: held.length, held };
}

// Aliases shared by the generic readers (and used as fallbacks by the platform profiles).
const TRADE_ALIASES = {
  id: ['id', 'tradeid', 'trade #', 'ticket', 'positionid', 'position', 'trade number'],
  symbol: ['symbol', 'contractname', 'contract', 'instrument', 'ticker', 'market', 'pair', 'item', 'coin', 'contracts', 'underlyingasset'],
  direction: ['direction', 'side', 'type', 'position', 'marketpos.', 'tradetype', 'openingdirection', 'long/short', 'buy/sell'],
  inAt: ['enteredat', 'entrytime*', 'entrydate*', 'entrydatetime', 'opentime*', 'opendate*', 'openingtime*', 'datestart', 'startdate*', 'entered', 'opened*', 'date'],
  outAt: ['exitedat', 'exittime*', 'exitdate*', 'exitdatetime', 'closetime*', 'closedate*', 'closingtime*', 'dateend', 'enddate*', 'exited', 'closed*'],
  entry: ['entryprice', 'avgentry*', 'openprice', 'openingprice', 'avgentryprice', 'entry'],
  exit: ['exitprice', 'avgexit*', 'closeprice', 'closingprice', 'avgexitprice', 'avgcloseprice', 'exit'],
  qty: ['size', 'qty', 'quantity', 'contracts', 'volume', 'lots', 'lot size', 'tradequantity', 'closingquantity*', 'openvolume', 'amount'],
  stop: ['stoploss', 's/l', 'sl', 'initialsl', 'stop'],
  status: ['status'],
  account: ['account', 'accountname', 'accountid', 'acct'],
  fees: ['fees', 'fee', 'commission*', 'commissions', 'comm', 'swap'],
  pnl: ['pnl', 'p&l', 'p/l', 'profit', 'netp&l', 'realizedp&l', 'realizedpnl', 'rpnl', 'closedp&l', 'profit/loss*', 'net*', 'grosspnl'],
};
/** Account columns of files of fills that were not read before. Ids are still made without their names, so that a trade keeps one
 *  id whether the export holds one account or several. */
const FILL_ACCOUNT_LATER = ['accountname', 'tradeaccount'];
const FILL_ALIASES = {
  id: ['executionid', 'execid', 'fillid', 'tradeid', 'id', 'orderid', 'order #', 'ordernumber', 'order'],
  symbol: ['symbol', 'contract', 'instrument', 'ticker', 'coin', 'contracts', 'market', 'pair', 'underlyingasset'],
  side: ['side', 'b/s', 'buy/sell', 'buysell', 'action', 'direction', 'dir', 'type'],
  qty: ['filledqty', 'qtyfilled', 'fillqty', 'fillquantity', 'filled', 'qty', 'quantity', 'size', 'sz', 'volume', 'contracts'],
  price: ['fillprice', 'avgfillprice', 'filledprice', 'avgfill', 'avgprice', 'executionprice', 'tradeprice', 't.price', 'px', 'price'],
  time: ['filltime*', 'executiontime*', 'exectime', 'datetime', 'date/time', 'transactiontime*', 'tradetime*', 'time*', 'timestamp', 'date'],
  date: ['date', 't/d', 'tradedate'],
  fees: ['fee', 'fees', 'tradingfee', 'commission*', 'comm', 'comm/fee', 'ibcommission', 'sec', 'taf', 'nscc', 'nasdaq', 'ecnremove', 'ecnadd'],
  account: ['account', 'accountid', 'acct', ...FILL_ACCOUNT_LATER],
  status: ['status', 'state'],
  effect: ['e/x', 'openclose', 'open/close', 'opencloseindicator'],
};

// ---- how 1.1.4 read a file ----
//
// Notes from Vision 1.1.4 and older carry ids made from what that version read. Where a row is read differently now, its
// old reading is worked out too (`was` on a row, `_was` on a trade), so the notes are still found.

const oldNumber = (v) => {
  let s = String(v === undefined || v === null ? '' : v).trim().replace(/−/g, '-').replace(/^\((.*)\)$/, '-$1').replace(/\$\(([^)]*)\)/, '-$1');
  if (/^-?[\d\s.]*\d,\d{1,8}$/.test(s.replace(/[$€£\s]/g, '')) && !/^-?\d{1,3}(,\d{3})+$/.test(s.replace(/[$€£\s]/g, ''))) s = s.replace(/\./g, '').replace(',', '.');
  const m = s.replace(/[$€£,\s]/g, '').match(/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i);
  return m ? Number(m[0]) : NaN;
};
const oldSide = (v) => {
  const s = String(v || '').trim().toLowerCase();
  if (/^(open long|close short|buy|bot|bought|long|b\b|bc\b|cover)/.test(s)) return 1;
  return /^(open short|close long|sell|sld|sold|short|s\b|ss\b)/.test(s) ? -1 : 0;
};
/** A year-first time without its AM or PM, any time without SA, CH or a. m., and '' for a year-first one with a one-digit hour: 1.1.4 read none of them. */
const oldClock = (v, s = v.replace(/(\d\s*)(?:SA|CH|sáng|chiều|tối|[ap]\.\s?m\.)(?![a-z])/i, '$1').trim()) => (/^\d{4}-\d{2}-\d{2}[T\s]\d:/.test(s) ? '' : /^\d{4}-/.test(s) ? s.replace(/\s*[AP]M$/i, '') : s);
const oldRoot = (name) => { const raw = String(name || '').trim().toUpperCase(), parts = raw.split(/[.\s]/).filter(Boolean); return raw.includes('.') && !raw.includes(':') && parts.length >= 2 ? parts[parts.length - 2].replace(/[FGHJKMNQUVXZ]\d{1,2}$/, '') : ''; }; // BRK.B was BRK
const oldTime = (cell, utcOffset, dayFirst) => {
  const ms = utcOffset === null || Number.isFinite(utcMoment(cell)) ? NaN : stampMs(oldClock(plainTime(cell, dayFirst, true))) - utcOffset * 3600000;
  return Number.isFinite(ms) ? wallClock(new Date(ms)) : normTime(cell, null, dayFirst, '', true);
};
/** The old readings of a file with these columns: 1.1.4's own, and the one with the day and the month the other way
 *  round, which it used for an earlier file whose dates proved nothing. */
const oldReadings = (c, fields, format, order) => [...[false, true].filter((turned) => !turned || order.slashes)
  .map((turned) => ({ old: true, number: oldNumber, side: oldSide, dayFirst: dayOrder(c, fields, format).dayFirst !== turned })),
// and the one of the version after it, which knew the time zones, AM and PM, but not SA and CH, nor a point for thousands
{ old: true, last: true, number: (v) => lastNumber(v, c.semicolons), side: sideOf, dayFirst: order.dayFirst }];
const lastNumber = (v, semicolons) => {
  const s = String(v === undefined || v === null ? '' : v).trim().replace(/−/g, '-'), bare = s.replace(/^\((.*)\)$/, '-$1').replace(/\$\(([^)]*)\)/, '-$1').replace(/[$€£\s]/g, '');
  const decimal = semicolons ? /^[+-]?[\d.]*,\d+(?![\d,.])/.test(bare) : /^[+-]?0,\d+(?![\d,.])/.test(bare);
  return decimal ? oldNumber(bare.replace(/\./g, '').replace(',', '.')) : semicolons ? oldNumber(bare.replace(/,/g, '')) : oldNumber(v);
};
/** The clock of an old reading: without the letters that version did not know. */
const wordless = (s) => oldClock(s.replace(/^(\d{4})-/, '$1/')).replace(/^(\d{4})\//, '$1-');

/** One row per finished trade -> trade fields. opts: { aliases, signature, market, pnl: 'net' | 'check', keepClock, closingSide };
 *  how: { dayFirst, habit, zone } (see dayOrder and normTime) */
function readTradeRows(rows, opts, how = {}) {
  const c = columnsOf(rows, { ...TRADE_ALIASES, ...(opts.aliases || {}) }, opts.signature || []);
  if (!c || !['symbol', 'entry', 'exit', 'qty'].every((f) => c.has(f)) || !(c.has('inAt') || c.has('outAt'))) return null;
  const order = dayOrder(c, ['inAt', 'outAt'], opts, how);
  // the size has a sign when the file has sizes below zero, or calls it the open volume (ATAS): above zero is a long
  const signed = c.title('qty') === 'openvolume' || c.body.some((r) => c.num(r, 'qty') < 0 && !c.shape(r)), signs = feeSigns(c, opts);
  const read = (r, q) => {
    // ATAS CSV: one cell holds side and size together, "Short 1"
    const both = String(c.get(r, 'qty') || '').match(/^\s*(long|short|buy|sell)\s+([\d.,]+)\s*$/i);
    const num = (f) => q.number(c.get(r, f), f);
    let qty = q.number(both ? both[2] : c.get(r, 'qty'), 'qty');
    const entry = num('entry'), exit = num('exit'), pnl = num('pnl');
    let side = q.side(c.get(r, 'direction') || (both ? both[1] : ''));
    if (opts.closingSide) side = -side; // the file names the closing order (Bybit: "Sell" closes a long)
    if (!side && Number.isFinite(qty) && qty < 0) side = -1;
    if (!side && !q.old && signed && qty > 0) side = 1;
    if (!side && Number.isFinite(qty) && qty > 0 && c.has('direction') && /^-|short/i.test(String(c.get(r, 'qty')))) side = -1;
    if (!side && Number.isFinite(pnl) && pnl !== 0 && exit !== entry) side = Math.sign((exit - entry) * pnl);
    qty = Math.abs(qty);
    // keepClock keeps the file's own clock, but a day-first date is still turned around (14/12/2026 is 14 December)
    const kept = (v) => (q.dayFirst ? String(v).replace(/^\s*(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s*/, (_, d, m, y) => `${y}-${pad2(m)}-${pad2(d)} `).trim() : String(v));
    const time = (f) => {
      if (opts.keepClock) return { at: kept(c.get(r, f) || ''), utc: NaN };
      const cell = timeCell(c, r, f, undefined, q.old);
      return q.last ? { at: normTime(cell, c.utc(f, q.old), q.dayFirst, how.zone, true), utc: utcMoment(cell, c.utc(f, q.old), q.dayFirst, true) } : q.old ? { at: oldTime(cell, c.utc(f, q.old), q.dayFirst), utc: NaN }
        : { at: normTime(cell, c.utc(f, q.old), q.dayFirst, how.zone), utc: utcMoment(cell, c.utc(f, q.old), q.dayFirst) };
    };
    const out = time('outAt'), into = c.has('inAt') && (!opts.keepClock || c.get(r, 'inAt')) ? time('inAt') : out;
    // "Position: Long" is a side, not a number the platform gave the trade
    const id = c.get(r, 'id'), wrong = c.shape(r) || (noTime(c.get(r, 'outAt'), out.at) && 'date') || (badFee(c, r) && 'fees') || (garbled(c.get(r, 'pnl'), pnl) && 'pnl');
    return { id: q.old || /\d/.test(String(id || '')) ? id : '', last: q.last, ...(q.old && !q.last ? {} : { wrong, row: r, account: String(c.get(r, 'account') || '').trim() }), inAt: into.at, outAt: out.at, inUtc: into.utc, outUtc: out.utc, symbol: c.get(r, 'symbol'), side, entry, exit, qty, stop: num('stop'),
      fees: q.old ? 0 : paidBy(c, r, signs), pnl };
  };
  const now = { number: c.number, side: sideOf, dayFirst: order.dayFirst }, before = oldReadings(c, ['inAt', 'outAt'], opts, order);
  const state = (r) => (c.has('status') ? String(c.get(r, 'status') || '') : ''), twice = opts.own ? repeatedLines(c) : new Set();
  const list = c.body.filter((r) => !/open|pending|active|cancel/i.test(state(r))).map((r) => ({ ...read(r, now), again: twice.has(r), was: before.map((q) => read(r, q)) }));
  return Object.assign(list, { order, either: c.either(), header: c.header, left: c.body.filter((r) => /cancel/i.test(state(r))).length, open: c.body.filter((r) => /open|pending|active/i.test(state(r))).length,
    net: /^net/.test(c.title('pnl')) });
}
/** One row per fill -> fills. opts: { aliases, signature, filter(row, columns) }; how as in readTradeRows */
function readFillRows(rows, opts, how = {}) {
  const c = columnsOf(rows, { ...FILL_ALIASES, ...(opts.aliases || {}) }, opts.signature || []);
  if (!c || !['symbol', 'qty', 'price', 'time'].every((f) => c.has(f))) return null;
  const order = dayOrder(c, ['time', 'date'], opts, how);
  const read = (r, q) => {
    const rawQty = q.number(c.get(r, 'qty'), 'qty'), cell = timeCell(c, r, 'time', 'date', q.old);
    let side = opts.side ? opts.side(r, c) : q.side(c.get(r, 'side'));
    if (!side && Number.isFinite(rawQty) && rawQty !== 0) side = Math.sign(rawQty); // signed quantity (Interactive Brokers)
    // whether this fill opens or closes, where the file says ("Exit", "Close Long"): 1, -1 or 0
    const effect = `${c.get(r, 'effect') || ''} ${c.get(r, 'side') || ''}`, mark = /\b(open|entry)/i.test(effect) ? 1 : /\b(clos|exit)/i.test(effect) ? -1 : 0;
    return { mark, last: q.last, time: q.last ? normTime(cell, c.utc('time', q.old), q.dayFirst, how.zone, true) : q.old ? oldTime(cell, c.utc('time', q.old), q.dayFirst) : normTime(cell, c.utc('time', q.old), q.dayFirst, how.zone),
      utc: q.old && !q.last ? NaN : utcMoment(cell, c.utc('time', q.old), q.dayFirst, q.old), side, qty: Math.abs(rawQty), price: q.number(c.get(r, 'price'), 'price') };
  };
  const now = { number: c.number, side: sideOf, dayFirst: order.dayFirst }, before = oldReadings(c, ['time', 'date'], opts, order), signs = feeSigns(c, opts);
  const state = (r) => String(c.get(r, 'status') || 'filled');
  // an order cancelled after a part of it was filled is a fill of that part; the size has to be the filled size to say so
  const done = (r) => (opts.filter ? opts.filter(r, c) : !c.has('status') || /fill|complete|executed|done/i.test(state(r)) || (/fill/.test(c.title('qty')) && Math.abs(c.num(r, 'qty')) > 0));
  const before114 = (r) => (opts.filter ? opts.filter(r, c) : !c.has('status') || /fill|complete|executed|done/i.test(state(r)));
  const skip = opts.skip ? opts.skip(c) : () => false; // lines that say again what other lines say
  const list = c.body.filter((r) => done(r) || c.shape(r)).map((r) => ({
    id: c.get(r, 'id'), symbol: c.get(r, 'symbol'), account: String(c.get(r, 'account') || '').trim(), ...read(r, now), fee: paidBy(c, r, signs), row: r, wrong: c.shape(r) || (badFee(c, r) && 'fees') || '',
    skip: !c.shape(r) && skip(r), option: !!(opts.isOption && opts.isOption(r, c)), pointValue: opts.pointValueOf ? opts.pointValueOf(r, c) : null, was: before114(r) ? before.map((q) => read(r, q)) : [] }));
  return Object.assign(list, { order, either: c.either(), header: c.header, left: c.body.length - list.length, laterAccount: FILL_ACCOUNT_LATER.includes(c.title('account')) });
}

/** MetaTrader report (5: Positions table; 4: Closed Transactions) -> trade fields, or null. */
function metaTraderRows(rows) {
  const h = (r) => r.map(normHeader);
  let hi = rows.findIndex((r) => { const x = h(r); return x.includes('position') && x.includes('symbol') && x.includes('volume') && x.filter((y) => y === 'time').length >= 2; });
  let v4 = false, sl = -1;
  if (hi < 0) { hi = rows.findIndex((r) => { const x = h(r); return x.includes('ticket') && x.includes('item') && x.includes('size') && x.includes('closetime'); }); v4 = hi >= 0; }
  // A terminal in another language (Vietnamese, Russian …) translates every heading except "S / L" and "T / P". The
  // Positions table keeps the same 13 columns in every language, so it is read by position around "S / L":
  // Time, Position, Symbol, Type, Volume, Price, S / L, T / P, Time, Price, Commission, Swap, Profit.
  if (hi < 0) {
    hi = rows.findIndex((r) => { const x = h(r); return x.indexOf('s/l') >= 6 && x.indexOf('t/p') === x.indexOf('s/l') + 1; });
    if (hi >= 0) sl = h(rows[hi]).indexOf('s/l');
  }
  if (hi < 0) return null;
  const x = h(rows[hi]);
  const at = (name, nth = 0) => x.reduce((acc, y, i) => (y === name ? [...acc, i] : acc), [])[nth];
  const col = sl >= 0
    ? { inAt: sl - 6, id: sl - 5, symbol: sl - 4, type: sl - 3, qty: sl - 2, entry: sl - 1, sl, outAt: sl + 2, exit: sl + 3, commission: sl + 4, swap: sl + 5, profit: sl + 6 }
    : v4
    ? { inAt: at('opentime'), id: at('ticket'), symbol: at('item'), type: at('type'), qty: at('size'), entry: at('price'), sl: at('s/l'), outAt: at('closetime'), exit: at('price', 1), commission: at('commission'), taxes: at('taxes'), swap: at('swap'), profit: at('profit') }
    : { inAt: at('time'), id: at('position'), symbol: at('symbol'), type: at('type'), qty: at('volume'), entry: at('price'), sl: at('s/l'), outAt: at('time', 1), exit: at('price', 1), commission: at('commission'), swap: at('swap'), profit: at('profit') };
  const accountRow = rows.slice(0, hi).find((r) => /^account:?/i.test(String(r[0] || '').trim()));
  // the login, also in a translated report: "26760193 (USD, Server, demo, Hedge)"
  const loginRow = rows.slice(0, hi).map((r) => r.join(' ')).find((t) => /\b\d{4,}\s*\([A-Z]{3},/.test(t));
  const accountNo = accountRow ? (accountRow.join(' ').match(/\d{4,}/) || [])[0] : loginRow ? loginRow.match(/\b(\d{4,})\s*\([A-Z]{3},/)[1] : undefined;
  const out = Object.assign([], { open: 0 });
  // the part of the report with the trades ends at the next heading, or at a line with a title or a total
  const body = rows.slice(hi + 1), stop = body.findIndex((r, i) => (h(r).filter((y) => /^(ticket|order|deal|symbol|item|s\/l|t\/p|time|opentime|price|type)$/.test(y)).length > 3)
    || (/^(open trades|working orders|orders|deals|summary)\b/i.test(r.map((y) => String(y).trim()).filter(Boolean)[0] || '')) || (i > 0 && !r.cut && r.filter((y) => String(y).trim() !== '').length <= 2 && /[a-zÀ-ỹа-я]/i.test(r.join(''))));
  for (const r of stop < 0 ? body : body.slice(0, stop)) {
    const type = String(r[col.type] || '').trim().toLowerCase(), some = r.filter((y) => String(y).trim() !== '').length;
    // money in and out, and orders that never became a trade
    if (/^(balance|credit|bonus|correction|charge|commission|dividend|interest|((buy|sell) (stop|limit)( limit)?))/.test(type) || /cancelled|deleted/i.test(r.join(' ')) || (!type && some <= 5 && !r.cut)) continue;
    const num = (i) => (i === undefined ? 0 : cleanNumber(r[i]) || 0), costs = [col.commission, col.swap, col.taxes].filter((i) => i !== undefined);
    const wrong = r.cut ? 'cut' : noTime(r[col.outAt], normTime(r[col.outAt])) ? 'date' : costs.some((i) => garbled(r[i], cleanNumber(r[i]))) ? 'fees' : garbled(r[col.profit], cleanNumber(r[col.profit])) ? 'pnl' : '';
    if (/^(buy|sell)$/.test(type) && !wrong && String(r[col.outAt] || '').trim() === '' && Number.isFinite(cleanNumber(r[col.entry]))) { out.open++; continue; } // not closed yet
    out.push({ id: `mt-${r[col.id]}`, inAt: normTime(r[col.inAt]), outAt: normTime(r[col.outAt]), symbol: String(r[col.symbol] || '').trim().toUpperCase(),
      side: type === 'buy' ? 1 : type === 'sell' ? -1 : 0, wrong, row: r, qty: cleanNumber(r[col.qty]), entry: cleanNumber(r[col.entry]), exit: cleanNumber(r[col.exit]), stop: cleanNumber(r[col.sl]),
      fees: -(num(col.commission) + num(col.swap) + num(col.taxes)) || 0, pnl: cleanNumber(r[col.profit]),
      pnlNet: num(col.profit) + num(col.commission) + num(col.swap) + num(col.taxes), account: accountNo ? `MT ${accountNo}` : '' });
  }
  return out;
}
/** Interactive Brokers activity statement: its "Trades" section, flattened to a normal header + rows. */
function ibkrStatementRows(rows) {
  const head = rows.find((r) => String(r[0]).trim() === 'Trades' && String(r[1]).trim() === 'Header');
  if (!head) return null;
  const data = rows.filter((r) => String(r[0]).trim() === 'Trades' && String(r[1]).trim() === 'Data' && /^(order|trade)$/i.test(String(r[2]).trim()));
  return Object.assign([head.slice(2), ...data.map((r) => Object.assign(r.slice(2), { line: r.line, cut: r === rows[rows.length - 1] && r.length < head.length }))], { decimalComma: rows.decimalComma, strict: rows.strict });
}
/** A statement has a line for each order and one for each of its executions; a Flex file can hold up to four levels of detail. Each
 *  level tells all of it, so one is read: the executions, unless the orders add up to more. */
function ibkrLevels(c) {
  const level = (r) => String(c.get(r, 'level') || '').trim().toUpperCase(), size = new Map();
  for (const r of c.body) size.set(level(r), (size.get(level(r)) || 0) + Math.abs(c.num(r, 'qty') || 0));
  const [fine, most] = [['EXECUTION', 'TRADE'].find((k) => size.has(k)), size.has('ORDER') ? 'ORDER' : ''];
  const use = fine && most ? (size.get(most) > size.get(fine) * (1 + 1e-9) ? most : fine) : fine || most;
  return use ? (r) => level(r) !== use : () => false;
}

/** The platforms the importer knows, in the order auto-detect tries them. shape: 'trades' | 'fills' | 'metatrader'. dayFirst:
 *  it writes the day before the month; monthFirst: it writes US dates on any computer, the first answer when the dialog has to ask. */
const PLATFORM_FORMATS = [
  { id: 'topstepx', label: 'TopstepX', shape: 'trades', help: 'TopstepX: pick the account, open the Trades tab, click Export, choose the dates and download the CSV.',
    once: true, signature: ['contractname', 'enteredat', 'exitedat'], monthFirst: true, keepClock: true, pnl: 'check', aliases: { direction: ['type'], fees: ['fees', 'commissions'], pnl: ['pnl'] } },
  { id: 'tradovate-performance', group: 'tradovate', label: 'Tradovate — Performance', shape: 'tradovate', help: 'Tradovate: Account → Reports → Performance, then download the CSV.',
    once: true, signature: ['buyfillid', 'sellfillid', 'boughttimestamp', 'soldtimestamp'], monthFirst: true },
  { id: 'tradovate-orders', group: 'tradovate', label: 'Tradovate — Orders', shape: 'fills', help: 'Tradovate: Orders module, filter to Filled, then download the CSV.',
    once: true, signature: ['b/s', 'avgfillprice', 'filledqty'], monthFirst: true, aliases: { symbol: ['contract'], qty: ['filledqty'], price: ['avgfillprice', 'avgprice'], time: ['filltime', 'timestamp'] } },
  { id: 'ctrader', signedCosts: true, label: 'cTrader', shape: 'trades', market: 'cfd', pnl: 'net', dayFirst: true, help: 'cTrader: History tab, right-click → Export (CSV or HTML).',
    once: true, signature: ['openingdirection', 'closingprice'], aliases: { direction: ['openingdirection'], pnl: ['net*'], fees: ['commission*', 'swap*'], qty: ['closingquantity*', 'quantity*', 'volume*'] } },
  { id: 'metatrader', once: true, label: 'MetaTrader 4 / 5 Statement', shape: 'metatrader', market: 'cfd',
    help: 'MetaTrader 5: Toolbox → History, right-click → Report → Open XML (saves an Excel .xlsx file) or HTML (an .html file); either file works. MetaTrader 4: Account History, right-click → Save as Detailed Report.' },
  { id: 'deepcharts', label: 'DeepCharts', shape: 'generic', help: 'DeepCharts: export your trade or fill history as CSV, then choose the file.' },
  { id: 'ibkr', label: 'Interactive Brokers', shape: 'ibkr', help: 'Interactive Brokers: Reports → Statements → Activity (CSV), or a Flex Query with the Trades section as CSV.' },
  { id: 'fxreplay', label: 'FX Replay', shape: 'trades', market: 'units', pnl: 'net', help: 'FX Replay: open your session → Analytics, export the trades as CSV, then choose the file.',
    signature: ['datestart', 'dateend', 'pair', 'rpnl'],
    aliases: { symbol: ['pair'], direction: ['side'], inAt: ['datestart'], outAt: ['dateend'], entry: ['entryprice'], exit: ['avgcloseprice'], qty: ['amountclosed', 'amount'],
      stop: ['initialsl'], pnl: ['rpnl'], fees: [] } },
  { id: 'atas', label: 'ATAS — Journal trades', shape: 'trades', sheet: 'journal', dayFirst: true, help: 'ATAS: Journal → export trades to Excel, then choose the .xlsx or CSV file.',
    signature: ['opentime', 'openprice', 'closetime', 'closeprice'], aliases: { qty: ['openvolume', 'volume', 'quantity'] } },
  // "Export Statistics" (Executions tab, gear icon): one row per execution, Account | Instrument | Time | Exchange ID | Direction | Price | Volume | Route | Commission
  { id: 'atasfills', alsoFor: 'atas', label: 'ATAS — Executions', shape: 'fills', sheet: 'executions', dayFirst: true, help: 'ATAS: Statistics → Executions tab → gear icon → Export Statistics (an .xlsx file).',
    signature: ['instrument', 'direction', 'price', 'volume'], aliases: { symbol: ['instrument'], side: ['direction'], qty: ['volume'], id: ['exchangeid'], time: ['time*'] } },
  { id: 'hyperliquid', label: 'Hyperliquid', shape: 'fills', market: 'units', feePaid: 'always', help: 'Hyperliquid: Portfolio → Trade History → Export as CSV.',
    signature: ['coin', 'dir', 'px', 'sz'], aliases: { side: ['dir', 'side'], price: ['px'], qty: ['sz'], time: ['time'] } },
  { id: 'motivewave', label: 'MotiveWave', shape: 'generic', help: 'MotiveWave: Account → Trades (or Fills) panel, right-click → Export to CSV.' },
  { id: 'breakout', label: 'Breakout Terminal', shape: 'generic', market: 'units', help: 'Breakout Terminal: export your trade or order history as CSV, then choose the file.' },
  { id: 'rithmic', label: 'Rithmic', shape: 'fills', help: 'R | Trader Pro: Orders window → Completed / Order History, then Export (CSV).',
    once: true, signature: ['buy/sell', 'avgfillprice', 'qtyfilled'], aliases: { qty: ['qtyfilled', 'filledqty'], time: ['updatetime*', 'filltime*', 'createtime*', 'time*'] } },
  // Paper Trading's Trade history: every trade's entry and exit, paired by trade number, so nothing is guessed — the
  // Order History export holds only the latest 100 orders, and a file that starts inside a trade pairs the rest wrong
  { id: 'tradingview-paper-trades', group: 'tradingview-paper', label: 'TradingView Paper Trading — Trade history', shape: 'tvtrades', help: 'TradingView: Trading Panel → Paper Trading → Download data → Trade history (best: whole trades, not only the latest 100 orders).',
    signature: ['tradenumber', 'dateandtime', 'netpnlusd'] },
  { id: 'tradingview-paper', group: 'tradingview-paper', label: 'TradingView Paper Trading — Order History', shape: 'fills', limit: 100, help: 'TradingView: Trading Panel → Paper Trading → Download data → Order history (only the latest 100 orders: Trade history is better).',
    once: true, signature: ['fillprice', 'placingtime', 'side', 'status'], aliases: { price: ['fillprice', 'avgfillprice'], time: ['closingtime', 'filltime', 'placingtime'], fees: ['commission'] } },
  { id: 'blofin', label: 'Blofin', shape: 'fills', market: 'units', help: 'Blofin: Orders → Order History (or Trade History) → Export.',
    signature: ['underlyingasset', 'avgfill*'], aliases: { price: ['avgfill*', 'avgfillprice'], qty: ['filled', 'filledqty', 'qty'], time: ['ordertime*', 'time*'] } },
  { id: 'bybit-closed', group: 'bybit', label: 'Bybit — Closed P&L', shape: 'trades', market: 'units', pnl: 'net', closingSide: true, help: 'Bybit: Orders → Derivatives → Closed P&L → Export.',
    signature: ['closingdirection', 'closedp&l'], aliases: { direction: ['closingdirection'], qty: ['qty', 'closedqty', 'quantity'], inAt: ['tradetime*', 'time*'], outAt: ['tradetime*', 'time*'], pnl: ['closedp&l'] } },
  { id: 'bybit-trades', group: 'bybit', label: 'Bybit — Trade History', shape: 'fills', market: 'units', feePaid: true, help: 'Bybit: Orders → Derivatives → Trade History → Export.',
    signature: ['filledprice', 'filledqty', 'direction'], aliases: { price: ['filledprice'], qty: ['filledqty'], side: ['direction', 'side'], time: ['transactiontime*', 'tradetime*', 'time*'] } },
  { id: 'sierrachart-trades', group: 'sierrachart', label: 'SierraChart — Trades List', shape: 'trades', help: 'Sierra Chart: Trade → Trade Activity Log → Trades tab, then File → Export (tab-separated).',
    signature: ['tradetype', 'entrydatetime', 'exitdatetime'], aliases: { id: [], direction: ['tradetype'], qty: ['tradequantity', 'quantity'] } },
  { id: 'sierrachart-fills', group: 'sierrachart', label: 'SierraChart — Trade Activity (fills)', shape: 'fills', help: 'Sierra Chart: Trade → Trade Activity Log → Fills, then File → Export (tab-separated).',
    signature: ['activitytype', 'fillprice'], filter: (r, c) => !c.has('activitytype') || /fill/i.test(String(c.get(r, 'activitytype'))),
    aliases: { side: ['buysell', 'side'], qty: ['fillquantity', 'quantity'], price: ['fillprice'], time: ['datetime', 'time*'], activitytype: ['activitytype'] } },
  { id: 'tradezero', label: 'TradeZero', shape: 'fills', market: 'units', help: 'TradeZero: Account → Trades (or Reports → Trade Detail) → Export CSV.',
    signature: ['t/d', 'exectime', 'side'], aliases: { time: ['exectime'], date: ['t/d'] } },
  { id: 'tradingtechnologies', label: 'Trading Technologies', shape: 'fills', help: 'TT: Fills widget, right-click → Export to CSV.',
    signature: ['b/s', 'fillqty', 'contract'], aliases: { qty: ['fillqty', 'qty'], time: ['time*', 'filltime*'] } },
  { id: 'ninjatrader-trades', group: 'ninjatrader', label: 'NinjaTrader — Trades', shape: 'trades', pnl: 'check', help: 'NinjaTrader: Trade Performance → Trades tab, right-click → Export, save as CSV.',
    signature: ['marketpos.', 'entrytime', 'exittime', 'entryprice', 'exitprice'], aliases: { id: [], direction: ['marketpos.'], fees: ['commission', 'clearingfee', 'exchangefee', 'ipfee', 'nfafee'], pnl: ['profit'] } },
  { id: 'ninjatrader-executions', group: 'ninjatrader', label: 'NinjaTrader — Executions', shape: 'fills', help: 'NinjaTrader: Control Center → Executions tab, right-click → Export, save as CSV.',
    once: true, signature: ['instrument', 'action', 'e/x', 'position'], aliases: { side: ['action'], qty: ['quantity'], price: ['price'], time: ['time'] } },
  { id: 'other', label: 'Own spreadsheet / other file', shape: 'generic',
    help: 'Any CSV, Excel or HTML table with one row per trade (symbol, side, entry and exit price, size, entry time) or one row per fill (time, symbol, buy/sell, quantity, price).' },
];

// Platforms that offer two kinds of export (one row per trade, or one row per order / fill) are one choice in the
// picker; the importer works out which file it was given.
const PLATFORM_GROUPS = {
  tradovate: { label: 'Tradovate', help: 'Tradovate: Account → Reports → Performance and download the CSV, or the Orders module filtered to Filled. Either file works.' },
  bybit: { label: 'Bybit', help: 'Bybit: Orders → Derivatives → Closed P&L (or Trade History) → Export. Either file works.' },
  sierrachart: { label: 'SierraChart', help: 'Sierra Chart: Trade → Trade Activity Log → Trades tab (or Fills), then File → Export. Either file works.' },
  'tradingview-paper': { label: 'TradingView Paper Trading', help: 'TradingView: Trading Panel → Paper Trading → Download data → Trade history (whole trades). Order history also works, but holds only the latest 100 orders.' },
  ninjatrader: { label: 'NinjaTrader', help: 'NinjaTrader: Trade Performance → Trades tab, or Control Center → Executions tab; right-click → Export, save as CSV. Either file works.' },
};
/** One entry per platform for the picker, in PLATFORM_FORMATS order. */
function platformChoices() {
  const seen = new Set(), out = [];
  for (const f of PLATFORM_FORMATS) {
    const id = f.group || f.id;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(f.group ? { id, ...PLATFORM_GROUPS[f.group] } : { id, label: f.label, help: f.help });
  }
  return out;
}

/** Rows of an export -> trades. choice: a platform from platformChoices(), a PLATFORM_FORMATS id, or 'auto'. Returns { trades, missingColumns, invalidRows,
 *  unknownSymbols, pnlMismatches, totalRows, open, format }. */
/** Rows of an export -> trades. Trades that close at the same second are combined into one trade with pyramid
 *  entries unless opts.pyramids is false; result.pyramids = { groups, legs }. opts.zone = { from, to } moves the times;
 *  opts.dayFirst and opts.habit settle dates that can be read both ways (see dayOrder; result.order says which was used). */
function importPlatform(rows, account, choice = 'auto', opts = {}) {
  const how = { dayFirst: opts.dayFirst, habit: opts.habit, zone: opts.zone ? opts.zone.to : '', have: opts.have || [] };
  const result = opts.sheets && opts.sheets.length > 1 ? readSheets(opts.sheets, account, choice, how) : readPlatform(rows, account, choice, how);
  // times whose zone the file names are in the chosen zone already (see normTime); the others are moved here
  if (opts.zone) result.trades = result.trades.map((t) => (t._utc ? t : shiftTradeZone(t, opts.zone.from, opts.zone.to)));
  // the clock the times now stand on, when it was chosen or the file says it: each note has it (`clock`), for the firm's day
  const own = Intl.DateTimeFormat().resolvedOptions().timeZone, moved = !!opts.zone && opts.zone.from !== opts.zone.to;
  for (const t of result.trades) {
    if (!moved && t._offset) { // the row's own offset, unless this computer's zone gives the same moment
      const [h, m] = t.time.split(':');
      if (zoneMoment(t._offset, t.date, h, m) !== zoneMoment('local', t.date, h, m)) t.clockZone = t._offset;
      continue;
    }
    const zone = opts.zone ? opts.zone.to : t._utc ? '' : opts.fileZone;
    if (zone) t.clockZone = zone === 'local' ? own : zone; // also this computer's own: it can be read on another one, or after another choice
  }
  const none = { groups: 0, legs: 0 };
  const combine = (list) => {
    const a = opts.pyramids !== false && list.length ? combinePyramids(list, true) : { ...none, trades: list };
    // rows that share one entry and close in steps (scaling out) become one trade with partial exits
    const b = opts.partials !== false && list.length ? combinePartialExits(a.trades, true) : { ...none, trades: a.trades };
    return { trades: b.trades, pyramids: { groups: a.groups, legs: a.legs }, partials: { groups: b.groups, legs: b.legs } };
  };
  return { ...result, ...combine(result.trades), combine };
}

/** A workbook with several sheets: the sheet the chosen format names comes first (ATAS: Journal before Executions), then the others in order. */
function readSheets(sheets, account, choice, how) {
  const hints = PLATFORM_FORMATS.filter((f) => f.sheet && (choice === 'auto' || f.id === choice || f.alsoFor === choice)).map((f) => f.sheet);
  const rank = (s) => { const i = hints.indexOf(String(s.name).trim().toLowerCase()); return i < 0 ? hints.length : i; };
  let fallback = null;
  const heading = (r) => r.map(normHeader).join('|');
  for (const s of [...sheets].sort((a, b) => rank(a) - rank(b))) {
    const result = readPlatform(s.rows, account, choice, how);
    if (foundIn(result)) {
      // a sheet for each month: the others with the same heading are read with it, and the rest are named
      const more = [], unread = [], own = !result.format || !result.format.sheet;
      for (const x of own && result.header ? sheets : []) {
        if (x === s || x.rows.length < 2) continue;
        const at = x.rows.slice(0, 80).findIndex((r) => heading(r) === heading(result.header));
        if (at < 0) unread.push(x.name); else more.push(...x.rows.slice(at + 1).map((r) => Object.assign(r, { sheet: x.name })));
      }
      const all = more.length ? readPlatform(Object.assign([...s.rows, ...more], { from1904: s.rows.from1904 }), account, choice, how) : result;
      return { ...all, unreadSheets: unread };
    }
    fallback = fallback || result;
  }
  return fallback;
}

/** Whether a reading of a file found anything of it: trades, or lines it knows and does not import. */
const foundIn = (r) => r.trades.length + r.invalidRows + r.open + (r.knownFills || 0) + (r.repeated || 0) + (r.left || 0) > 0;
function readPlatform(rows, account, choice = 'auto', how = {}) {
  const empty = () => ({ trades: [], missingColumns: [], invalidRows: 0, badLines: [], repeated: 0, unknownSymbols: [], pnlMismatches: 0, totalRows: Math.max(0, rows.length - 1), open: 0 });
  const warn = (result, symbol, known) => { if (!known && !result.unknownSymbols.includes(symbol)) result.unknownSymbols.push(symbol); };

  /** Whether this line was there before: this platform never gives two trades or fills one number. */
  const saidBefore = (once) => { const seen = new Set(); return (id, ...figures) => { const k = [id, ...figures].join('|'); return !!once && /\d/.test(String(id || '')) && (seen.has(k) || !seen.add(k)); }; };
  /** A line that is no trade: counted, and kept with its number and the reason so the dialog can name it. */
  const refuse = (result, t, why) => { result.invalidRows++; const r = t.row || []; result.badLines.push({ line: r.line || 0, to: r.to > r.line ? r.to : 0, sheet: r.sheet || '', why, text: r.map((x) => String(x).trim()).join(' · ') }); };
  const symbolOf = (raw, market) => (market === 'cfd' || market === 'units' || isUnitSymbol(raw) ? raw.toUpperCase().replace(/^[A-Z0-9_]+:/, '') : symbolRoot(raw));
  const fromTrades = (format, list, opts = {}) => {
    const result = { ...empty(), format };
    const numbered = []; // ids given so far, by reading: how the file reads now, then its old readings
    const market = opts.market;
    /** A row as a trade, or null when it is not one. `reading` 0 is how the file reads now, the others are t.was. */
    const build = (t, reading) => {
      const clock = t.last ? wordless : reading ? oldClock : (x) => x, inMs = stampMs(clock(t.inAt || '')), outMs = stampMs(clock(t.outAt || ''));
      const stamp = parseStamp(clock(t.inAt || t.outAt || '')), raw = String(t.symbol || '').trim(), symbol = (reading && !market && !isUnitSymbol(raw) && oldRoot(raw)) || symbolOf(raw, market);
      if (!stamp || !symbol || !t.side || ![t.entry, t.exit, t.qty].every(Number.isFinite) || !t.qty) return null;
      const move = (t.exit - t.entry) * t.side * t.qty;
      const gross = Number.isFinite(t.pnl) ? (opts.pnl === 'net' ? t.pnl + t.fees : t.pnl) : NaN;
      const pv = pointValueFor(raw, symbol, market, move && Number.isFinite(gross) && !futuresValue(symbol) ? gross / move : NaN);
      const net = Number.isFinite(t.pnlNet) ? t.pnlNet : opts.pnl === 'net' && Number.isFinite(t.pnl) ? t.pnl : NaN;
      const exact = Number.isFinite(t.inUtc), inAt = exact ? utcText(t.inUtc) : t.inAt; // an id never depends on this computer's zone
      const trade = importedTrade({ ...t, id: t.id ? `${format.id}-${t.id}` : `${format.id}-${account || t.account || ''}-${inAt}-${symbol}-${t.side}-${t.entry}-${t.exit}-${t.qty}`,
        stamp, symbol, direction: t.side > 0 ? 'long' : 'short', account: account || t.account, held: (exact && Number.isFinite(t.outUtc) ? t.outUtc - t.inUtc : outMs - inMs) / 1000,
        pnlOverride: pv.market === 'cfd' || (!futuresValue(symbol) && Number.isFinite(net)) ? (Number.isFinite(net) ? net : NaN) : NaN, ...pv });
      trade._loose = t.id ? (format.once ? 'once' : 'file') : ''; // a number from the file, not made from the trade itself: another file can use it for another trade, unless the platform gives each once
      trade._own = t.account || '';
      if (!t.id && format.id !== 'topstepx') trade._accountless = [`csv-${format.id}-`, `-${inAt}-${symbol}-${t.side}-${t.entry}-${t.exit}-${t.qty}`];
      if (format.id === 'topstepx') trade.id = `csv-${t.id || `${stamp.date}-${stamp.time}-${symbol}-${trade.direction}-${t.entry}-${t.exit}-${t.qty}`}`;
      // identical rows (equal fills in the same minute) are separate trades: number the repeats so none is dropped as a duplicate
      trade._base = trade.id;
      const seen = numbered[reading] || (numbered[reading] = new Map()), nth = (seen.get(trade.id) || 0) + 1;
      seen.set(trade.id, nth);
      if (nth > 1) trade.id = `${trade.id}-${nth}`;
      // exact entry and exit moments, so adds that close together can be combined (see combinePyramids)
      trade._inMs = inMs;
      trade._outMs = outMs;
      trade._utc = exact;
      if (!/\d:\d\d:\d\d/.test(String(clock(t.inAt || t.outAt || '')))) trade._minute = true; // the file gives this time to the minute only
      if (exact && Number.isFinite(t.outUtc)) trade._real = [t.inUtc, t.outUtc];
      trade._read = `${stamp.date} ${stamp.time}`;
      // a file whose own clock is kept: where a row writes its offset, that is the clock its date and time are on
      if (format.keepClock) trade._offset = writtenOffset(t.inAt || t.outAt);
      if (Number.isFinite(inMs)) trade.clock = `${stamp.time}:${pad2(new Date(inMs).getUTCSeconds())}`;
      return Object.assign(trade, { _known: pv.known });
    };
    const before = saidBefore(format.once);
    for (const t of list) {
      const why = t.wrong || whyNot(t);
      if (why) { refuse(result, t, why); continue; }
      if (t.again || before(t.id, t.symbol, t.side, t.qty, t.entry, t.exit, t.inAt, t.outAt)) { result.repeated++; continue; }
      const trade = build(t, 0), was = (t.was || []).map((w, i) => build(w, i + 1)).filter(Boolean);
      warn(result, trade.symbol, trade._known);
      trade._was = was.filter((w) => !sameReading(w, trade));
      if (!Number.isFinite(trade.pnlOverride) && Number.isFinite(t.pnl) && opts.pnl !== 'net' && Math.abs(grossPnl(trade) - t.pnl) > 0.011 && Math.abs(computedPnl(trade) - t.pnl) > 0.011) result.pnlMismatches++;
      result.trades.push(trade);
    }
    return { ...result, order: list.order, either: list.either, header: list.header, open: list.open || 0, left: list.left || 0 };
  };
  const whyNot = (t) => (!parseStamp(t.inAt || t.outAt || '') ? 'date' : !String(t.symbol || '').trim() ? 'symbol' : ![t.entry, t.exit].every(Number.isFinite) ? 'price' : !Number.isFinite(t.qty) || !t.qty ? 'size' : !t.side ? 'side' : '');
  const sameReading = (a, b) => a.id === b.id && a.qty === b.qty && a.entry === b.entry && a.exit === b.exit && a.direction === b.direction;
  const fromFills = (format, list, opts = {}) => {
    const result = { ...empty(), format };
    const fills = [], before = saidBefore(opts.once);
    // an account column read only now: with one account in it the fills pair as before, with more each account is paired by itself
    const one = list.laterAccount && new Set(list.filter((f) => !f.skip).map((f) => f.account).filter(Boolean)).size < 2;
    list.forEach((f, n) => {
      if (f.skip) return;
      const stamp = parseStamp(f.time || ''), raw = String(f.symbol || '').trim(), contract = raw.toUpperCase().replace(/\s+/g, ' ');
      const symbol = f.option ? contract : symbolOf(raw, opts.market);
      const why = f.wrong || (!stamp ? 'date' : !symbol ? 'symbol' : !Number.isFinite(f.price) ? 'price' : !Number.isFinite(f.qty) || !f.qty ? 'size' : !f.side ? 'side' : '');
      if (why) { refuse(result, f, why); return; }
      if (before(f.id, f.symbol, f.side, f.qty, f.price, f.time, f.account)) { result.repeated++; return; }
      warn(result, symbol, f.pointValue || pointValueFor(raw, symbol, opts.market, NaN).known);
      fills.push({ ...f, n, raw, stamp, symbol, contract, ms: Number.isFinite(f.utc) ? f.utc : stampMs(f.time), own: one ? '' : f.account || '', account: account || f.account || '', idAccount: account || (list.laterAccount ? '' : f.account) || '' });
    });
    const [down, up] = timeSteps(fills), unsettled = orderFills(fills);
    // the fills at the start that end a trade the journal has already: left out, so the rest pairs as it did
    const known = dropKnownStart(fills, `csv-${format.id}`, how.have);
    // only an export cut off at the platform's limit can start inside a trade: leave out the fills that close it
    const atLimit = opts.limit && Math.max(0, rows.length - 1) >= opts.limit - 1;
    const inside = atLimit ? [] : startsInside(fills), skipped = atLimit ? dropUnseenOpening(fills) : 0;
    const paired = tradesFromFills(fills, format.id, opts.market);
    const unsure = orderDoubts(paired, unsettled, (flipped) => tradesFromFills(fills.map((f) => ({ ...f, seq: flipped.get(f.n) ?? f.seq })), format.id, opts.market, false, true));
    // the trades 1.1.4 made of the same fills, on each trade that shares a fill with them
    const old = new Map();
    const readings = Math.max(0, ...list.slice(0, 50).map((f) => f.was.length));
    for (let k = 0; k < readings; k++) {
      const were = list.map((f, n) => ({ ...f, ...f.was[k], n, late: !f.was[k] })).filter((f) => !f.late).map((f) => ({ ...f, was: null, clock: f.last ? wordless(f.time) : oldClock(f.time) })).map((f) => ({ ...f, stamp: parseStamp(f.clock), ms: Number.isFinite(f.utc) ? f.utc : stampMs(f.clock), raw: String(f.symbol || '').trim(), symbol: (!opts.market && !isUnitSymbol(f.symbol) && oldRoot(f.symbol)) || symbolOf(String(f.symbol || '').trim(), opts.market), account: account || (opts.noOldAccount || list.laterAccount ? '' : f.account) || '' }))
        .filter((f) => f.stamp && f.symbol && f.side && Number.isFinite(f.qty) && f.qty && Number.isFinite(f.price)).map((f) => ({ ...f, contract: f.last ? f.raw.toUpperCase().replace(/\s+/g, ' ') : f.symbol })); // 1.1.4 paired by the root
      if (opts.limit) dropUnseenOpening(were);
      for (const w of tradesFromFills(were, format.id, opts.market).trades) for (const n of w._fills) old.set(n, [...(old.get(n) || []), w]);
    }
    // and the ones made until now, when fills of one second were read in the lines' order: a journal that holds them gets no second copy
    // The same for a file whose account column was not read.
    if (fills.some((f) => f.seq !== (down > up ? -f.line : f.line)) || (list.laterAccount && !one)) {
      const unread = list.laterAccount ? { own: '', account: account || '', idAccount: account || '' } : {};
      for (const w of tradesFromFills(fills.map(({ seq, ...f }) => ({ ...f, ...unread })), format.id, opts.market, down > up, true).trades) for (const n of w._fills) old.set(n, [...(old.get(n) || []), w]);
    }
    for (const t of paired.trades) t._was = [...new Set(t._fills.flatMap((n) => old.get(n) || []))].filter((w) => !sameReading(w, t));
    return { ...result, unsure, trades: paired.trades, open: paired.open, held: paired.held, skippedFills: skipped, order: list.order, either: list.either, header: list.header, left: list.left || 0, knownFills: known, startsInside: inside, fills: true, ...(atLimit ? { atLimit: opts.limit } : {}) };
  };

  const tryFormat = (format) => {
    if (format.shape === 'metatrader') { const list = metaTraderRows(rows); return list && fromTrades(format, list, { market: 'cfd' }); }
    if (format.shape === 'tradovate') {
      const c = columnsOf(rows, { symbol: ['symbol'], qty: ['qty'], buy: ['buyprice'], sell: ['sellprice'], pnl: ['pnl'], bought: ['boughttimestamp'], sold: ['soldtimestamp'], buyId: ['buyfillid'], sellId: ['sellfillid'] }, format.signature);
      if (!c) return null;
      const order = dayOrder(c, ['bought', 'sold'], format, how), time = (r, f) => normTime(c.get(r, f), null, order.dayFirst, how.zone);
      return fromTrades(format, Object.assign(c.body.map((r) => {
        // both in one second: the fill with the lower number came first
        const a = stampMs(time(r, 'bought')), b = stampMs(time(r, 'sold')), long = a === b && Number(c.get(r, 'buyId')) && Number(c.get(r, 'sellId')) ? Number(c.get(r, 'buyId')) < Number(c.get(r, 'sellId')) : a <= b;
        return { id: `${c.get(r, 'buyId')}-${c.get(r, 'sellId')}`, inAt: time(r, long ? 'bought' : 'sold'), outAt: time(r, long ? 'sold' : 'bought'), row: r, wrong: c.shape(r) || (['bought', 'sold'].some((f) => !readStamp(time(r, f))) && 'date') || (garbled(c.get(r, 'pnl'), c.num(r, 'pnl')) && 'pnl'),
          inUtc: utcMoment(c.get(r, long ? 'bought' : 'sold')), outUtc: utcMoment(c.get(r, long ? 'sold' : 'bought')),
          symbol: c.get(r, 'symbol'), side: long ? 1 : -1, entry: c.num(r, long ? 'buy' : 'sell'), exit: c.num(r, long ? 'sell' : 'buy'),
          qty: c.num(r, 'qty'), fees: 0, pnl: c.num(r, 'pnl') };
      }), { order, header: c.header }), { pnl: 'check' });
    }
    if (format.shape === 'ibkr') {
      const table = ibkrStatementRows(rows) || rows, own = columnsOf(table, { id: ['tradeid', 'execid', 'executionid'], account: ['account', 'accountid', 'acct'] }, ['symbol', 'quantity']),
        isOption = (r, c) => /\boptions?\b|\bopt\b|\bfs?fop\b/i.test(String(c.get(r, 'assetclass') || ''));
      const list = readFillRows(table, { signature: ['symbol', 'quantity'],
        aliases: { time: ['date/time', 'datetime', 'tradedate'], price: ['t.price', 'tradeprice', 'price'], qty: ['quantity'], fees: ['comm/fee', 'ibcommission', 'commission'], account: ['clientaccountid', 'account', 'accountid', 'acct', ...FILL_ACCOUNT_LATER], level: ['levelofdetail', 'datadiscriminator'],
          multiplier: ['multiplier'], assetclass: ['assetcategory', 'assetclass'], side: ['buy/sell'] },
        isOption, skip: ibkrLevels,
        pointValueOf: (r, c) => {
          const m = c.has('multiplier') ? c.num(r, 'multiplier') : NaN;
          if (Number.isFinite(m) && m > 0) return m;
          // an option on a stock or an index is 100 units; one on a future is worth what the future is
          if (isOption(r, c)) return /futures?\b|\bfs?fop\b/i.test(String(c.get(r, 'assetclass'))) ? futuresValue(symbolRoot(c.get(r, 'symbol'))) : 100;
          return /stk|stock|cash|forex|crypto|fund|etf|bond/i.test(String(c.get(r, 'assetclass') || '')) && !/futures?\b/i.test(String(c.get(r, 'assetclass') || '')) ? 1 : null;
        } }, how);
      return list && list.length ? fromFills(format, list, { noOldAccount: !own.has('account'), once: own.has('id') }) : null;
    }
    if (format.shape === 'tvtrades') {
      const c = columnsOf(rows, { symbol: ['symbol'], number: ['tradenumber'], type: ['type'], time: ['dateandtime'], price: ['price'], qty: ['size(qty)', 'size'], pnl: ['netpnlusd'], fees: ['commissionusd'] }, format.signature);
      if (!c) return null;
      const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
      // "Oct 7, 2026 at 09:57" or "Nov 2, 2026, 14:23" -> "2026-10-07 09:57", seconds kept when there are any;
      // '' for "Open —" (a trade not closed yet)
      const when = (s) => {
        const m = String(s || '').match(/([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4}),?(?: at)? (\d{1,2}):(\d{2})(:\d{2})?/);
        return m && MONTHS[m[1].toLowerCase()] ? `${m[3]}-${String(MONTHS[m[1].toLowerCase()]).padStart(2, '0')}-${m[2].padStart(2, '0')} ${m[4].padStart(2, '0')}:${m[5]}${m[6] || ''}` : '';
      };
      const byTrade = new Map(), current = new Map(), seen = new Set(), list = [];
      let open = 0, repeated = 0;
      for (const r of c.body) {
        const line = r.join('\u0001'), type = String(c.get(r, 'type') || '').toLowerCase(), kind = type.startsWith('entry') ? 'entry' : type.startsWith('exit') ? 'exit' : '';
        const key = `${c.get(r, 'symbol')}|${c.get(r, 'number')}`, wrong = c.shape(r) || (!kind && 'side') || (!when(c.get(r, 'time')) && !/open/i.test(String(c.get(r, 'time') || '')) && 'date') || (!/open/i.test(String(c.get(r, 'time') || '')) && !readStamp(when(c.get(r, 'time'))) && 'date');
        const open_ = /open/i.test(String(c.get(r, 'time') || '')), figure = open_ ? '' : !Number.isFinite(c.num(r, 'price')) ? 'price' : !(Math.abs(c.num(r, 'qty')) > 0) ? 'size' : '';
        if (wrong || figure) { list.push({ row: r, wrong: wrong || figure }); continue; }
        if (seen.has(line)) { repeated++; continue; }
        seen.add(line);
        // the numbers start again with a new paper account: a second entry of the same number is another trade
        if (!current.has(key) || current.get(key)[kind]) { const pair = {}; byTrade.set(`${key}|${byTrade.size}`, pair); current.set(key, pair); }
        current.get(key)[kind] = r;
      }
      for (const { entry, exit } of byTrade.values()) {
        const some = entry || exit, part = (r, f) => c.num(r, f), id = `${c.get(some, 'symbol')}-${c.get(some, 'number')}`;
        if (exit && !when(c.get(exit, 'time'))) { open++; continue; }
        if (!entry || !exit) { list.push({ row: some, wrong: 'pair' }); continue; } // its other line is missing, or could not be read
        list.push({ id, row: exit, wrong: (garbled(c.get(exit, 'fees'), part(exit, 'fees')) && 'fees') || (garbled(c.get(exit, 'pnl'), part(exit, 'pnl')) && 'pnl'), inAt: when(c.get(entry, 'time')), outAt: when(c.get(exit, 'time')), symbol: c.get(entry, 'symbol'),
          side: /short/i.test(c.get(entry, 'type')) ? -1 : 1, entry: part(entry, 'price'), exit: part(exit, 'price'),
          qty: part(entry, 'qty'), fees: Math.abs(part(exit, 'fees') || 0), pnl: part(exit, 'pnl') });
      }
      Object.assign(list, { header: c.header });
      const result = fromTrades(format, list, { pnl: 'net' });
      return { ...result, open: result.open + open, repeated: result.repeated + repeated };
    }
    if (format.shape === 'trades') { const list = readTradeRows(rows, format, how); return list && fromTrades(format, list, format); }
    if (format.shape === 'fills') {
      const list = readFillRows(rows, format, how);
      return list && fromFills(format, list, format);
    }
    // generic: one row per trade if the columns are there, otherwise one row per fill
    const trades = readTradeRows(rows, { market: format.market, id: format.id, own: true }, how);
    if (trades) return fromTrades(format, trades, { market: format.market, ...(trades.net ? { pnl: 'net' } : {}) });
    const fills = readFillRows(rows, { market: format.market, id: format.id }, how);
    return fills && fromFills(format, fills, { market: format.market });
  };

  if (choice !== 'auto') {
    const variants = PLATFORM_FORMATS.filter((f) => f.id === choice || f.group === choice || f.alsoFor === choice) // ATAS: the executions layout is its own choice, and still read when the journal choice is picked for its file;
    let fallback = null;
    for (const format of variants) {
      const result = tryFormat(format);
      if (result && foundIn(result)) return result;
      fallback = fallback || result;
    }
    return fallback || { ...empty(), format: variants[0] || null, missingColumns: ['the columns this platform exports'] };
  }
  for (const format of PLATFORM_FORMATS) {
    if (format.shape === 'generic') continue;
    const sig = format.signature;
    if (sig && !columnsOf(rows, {}, sig)) continue; // quick check before reading
    if (format.shape === 'ibkr' && !ibkrStatementRows(rows) && !columnsOf(rows, {}, ['tradeprice', 'ibcommission'])) continue;
    const result = tryFormat(format);
    if (result && foundIn(result)) return result;
  }
  const other = tryFormat(PLATFORM_FORMATS.find((f) => f.id === 'other'));
  return other && foundIn(other) ? other : { ...empty(), format: null, missingColumns: ['a recognised layout'] };
}


// ---- what the journal has already ----
//
// An import never adds a trade twice, and never takes a new trade for an old one. The id finds the notes a trade can be,
// the size and prices settle it: a number such as "Trade 1" starts again with every sheet and paper account, a clock
// moves with the zone chosen, and rows combined into one trade share one note.

const nearly = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(Math.abs(a), Math.abs(b), 1e-9);
/** A price from the file and one in a note: averages in older notes have six decimals, which is coarse at 0.0182. */
const samePrice = (a, b) => nearly(a, b) || (Math.abs(a - b) <= 5.1e-7 && Math.min(Math.abs(a), Math.abs(b)) > 0.001);
const sameDeal = (a, b) => nearly(a.qty, b.qty) && samePrice(a.entry, b.entry) && samePrice(a.exit, b.exit);
/** 02/02/2026 is one day whichever number is the month: a file that settles the order writes it 2026-02-02 in the id, another does not. */
const oneDay = (id) => String(id).replace(/(^|[^\d])(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/, (all, before, a, b, y) => (+a === +b ? `${before}${y}-${pad2(+a)}-${pad2(+b)}` : all));
/** The ids under which a trade can be in the journal: its own, without the suffix that kept it apart ("~20261214-0930"), without
 *  the number of a repeated row ("-2"), and a fill's without its time, which older versions took from the computer's clock. */
const idKeys = (id) => {
  const bare = oneDay(id).replace(/~.*$/, '');
  return new Set([String(id), oneDay(id), bare, bare.replace(/-\d{1,4}$/, ''), withoutMoment(bare)]);
};
const withoutMoment = (id) => id.replace(/([^-])-\d{12,14}$/, '$1'); // a fill with no id of its own keeps its time
const clockMinutes = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
const inMoment = (t) => (Number.isFinite(t._inMs) ? t._inMs : noteStartMs(t));
const outMoment = (t) => (Number.isFinite(t._outMs) ? t._outMs : noteStartMs(t) + (t.duration || 0) * 1000);
const FORMAT_IDS = PLATFORM_FORMATS.map((f) => f.id).sort((a, b) => b.length - a.length);
/** Which export format made an imported trade's id, or '' for a manual note. */
const idFormat = (id) => {
  const s = String(id || '');
  if (!s.startsWith('csv-')) return '';
  const body = s.slice(4);
  return FORMAT_IDS.find((f) => body.startsWith(`${f}-`)) || 'topstepx';
};

/** Sorts the trades of a file by what the journal (items { file, trade, ids: the ids of the rows in the note }) has:
 *  { trade, state, note, misread } with state 'new', 'have', 'grown' (the note holds the part of it that was closed at the
 *  last import) or 'differs' (the same trade with another size or exit than the note). A trade of several rows of which
 *  only some are in the journal is taken apart: `combine` makes trades of the rest. overlaps: the journal has some of its
 *  fills in a trade paired another way, so it is not new. misread: an older version read this
 *  trade differently and its note still says so. other: the very same trade is in the journal under another account, in a
 *  file whose own numbers cannot say whether it was copied there or moved; with `copies` it is added to this one too. */
function matchImport(trades, items, combine = (list) => ({ trades: list }), copies = false) {
  const notes = items.map(({ file, trade, ids }) => {
    const legs = [['exit', trade.exits], ['entry', trade.entries]].flatMap(([kind, list]) => {
      const texts = (list || []).flatMap((x) => String(x).split(',')); // a list typed on one line reads too
      return texts.length > 1 ? texts.map(parseEntryLeg).filter(Boolean).map((l) => ({ ...l, kind, by: null })) : [];
    });
    return { file, trade, legs, ids: ids || [], used: new Set(), by: null, moved: 0 };
  });
  const byId = new Map(), byLeg = new Map(), byAccountFmt = new Map(), byDeal = new Map();
  const add = (map, key, note) => { if (!map.has(key)) map.set(key, new Set()); map.get(key).add(note); };
  const legKey = (t, qty, price) => `${t.account || ''}|${t.symbol}|${t.direction}|${Number(qty.toFixed(8))}@${Number(price.toPrecision(7))}`;
  const dealKey = (t) => `${t.account || ''}|${t.symbol}|${t.direction}|${Number(t.qty.toFixed(8))}`;
  for (const n of notes) {
    for (const id of [n.trade.id, ...n.ids]) {
      for (const key of idKeys(id)) add(byId, key, n);
      const fmt = idFormat(id);
      if (fmt) add(byAccountFmt, `${n.trade.account || ''}|csv-${fmt}-`, n);
    }
    for (const l of n.legs) add(byLeg, legKey(n.trade, l.qty, l.price), n);
    add(byDeal, dealKey(n.trade), n);
  }
  /** A number that only counts inside its file ("Trade 1") in a note of another account: another trade. */
  const elsewhere = (t, n) => t._loose === 'file' && !!t.account && !!n.trade.account && t.account !== n.trade.account;
  /** Whether an id in the journal is `t`'s id from before its account was renamed. */
  const matchesTail = (id, pre, tail, fills) => {
    const bare = oneDay(id).replace(/~.*$/, ''), noN = bare.replace(/-\d{1,4}$/, ''), want = oneDay(tail);
    return bare.startsWith(pre) && (bare.endsWith(want) || noN.endsWith(want) || (fills && withoutMoment(bare).endsWith(withoutMoment(want))));
  };
  const renamedRelatives = (t) => {
    if (!t._accountless) return [];
    const [pre, tail] = t._accountless, pool = byAccountFmt.get(`${t.account || ''}|${pre}`);
    return pool ? [...pool].filter((n) => [n.trade.id, ...n.ids].some((id) => matchesTail(id, pre, tail, t._fills))) : [];
  };
  const relatives = (t) => new Set([
    ...[t.id, t._base, t._fills && withoutMoment(t.id)].filter(Boolean).flatMap((k) => [k, oneDay(k)]).flatMap((k) => [...(byId.get(k) || [])]),
    ...renamedRelatives(t),
  ]);
  /** A note that is this very trade, not taken by another trade of the file yet. */
  const whole = (t, own) => {
    for (const n of relatives(t)) if (!n.by && !elsewhere(t, n) && !n.legs.some((l) => l.by) && (!own || n.trade.id === t.id) && sameDeal(t, n.trade)) return n;
    return null;
  };
  /** A combined note in which this trade is one of the parts: at the same minute, or with idOnly by its id, whatever the clock says. */
  const leg = (t, by, idOnly = false) => {
    const linked = relatives(t);
    for (const n of new Set([...linked, ...(byLeg.get(legKey(t, t.qty, t.exit)) || []), ...(byLeg.get(legKey(t, t.qty, t.entry)) || [])])) {
      if (n.by || elsewhere(t, n) || (idOnly && !linked.has(n))) continue;
      const sameStart = Math.abs(noteStartMs(t) + n.moved - noteStartMs(n.trade)) <= 60000;
      const l = n.legs.find((x) => {
        if (x.by || !nearly(x.qty, t.qty) || !samePrice(x.price, x.kind === 'exit' ? t.exit : t.entry)) return false;
        if (idOnly) return true;
        const at = new Date((x.kind === 'exit' ? outMoment(t) : inMoment(t)) + n.moved), apart = Math.abs(clockMinutes(x.time) - (at.getUTCHours() * 60 + at.getUTCMinutes()));
        if (Math.min(apart, 1440 - apart) > 1) return false;
        return x.kind === 'exit' ? sameStart && samePrice(n.trade.entry, t.entry) : Math.abs(inMoment(t) + n.moved - noteStartMs(n.trade)) < 86400000;
      });
      if (l) {
        l.by = by;
        // the row that gave the note its id shows how far the note's clock stands from the file's: its other rows are that far off too
        const away = noteStartMs(n.trade) - noteStartMs(t);
        if (idOnly && linked.has(n) && away % 900000 === 0 && Math.abs(away) <= 14 * 3600000) n.moved = away;
        return n;
      }
      // a row combined twice over (adds, then partial exits) is in the note's ids, but its own size is in no line of it
      const near = n.trade.symbol === t.symbol && n.trade.direction === t.direction && samePrice(n.trade.entry, t.entry) && Math.abs(noteStartMs(n.trade) - noteStartMs(t)) < 86400000;
      if (idOnly && near && n.ids.includes(t.id) && !n.used.has(t.id)) { n.used.add(t.id); return n; }
    }
    return null;
  };
  const unlike = (w, t) => !sameDeal(w, t) || w.direction !== t.direction || w.symbol !== t.symbol || (!t._utc && w._read !== t._read) || (!w.account && !!t.account);

  const jobs = trades.map((trade) => ({ trade, parts: partsOf(trade), found: new Map(), misread: false }));
  const left = () => jobs.flatMap((job) => job.parts.filter((p) => !job.found.has(p)).map((p) => ({ job, p })));
  const all = (job, n) => { for (const p of job.parts) job.found.set(p, n); };
  // the surest matches first, each over the whole file, so no trade takes the note of another
  for (const own of [true, false]) {
    for (const job of jobs) if (!job.found.size) { const n = whole(job.trade, own); if (n) { n.by = job; all(job, n); } }
    for (const { job, p } of left()) { const n = whole(p, own); if (n) { n.by = job; job.found.set(p, n); } }
  }
  for (const idOnly of [false, true, false]) {
    for (const job of jobs) if (job.parts.length > 1 && !job.found.size) { const n = leg(job.trade, job, idOnly); if (n) all(job, n); }
    for (const { job, p } of left()) { const n = leg(p, job, idOnly); if (n) job.found.set(p, n); }
  }
  // notes that hold what an older version made of the same rows or fills
  const claimed = new Set(notes.filter((n) => n.by));
  for (const again of [false, true]) for (const { job, p } of left()) for (const w of p._was || []) {
    if (again && p._fills) continue;
    const same = [...(byId.get(w.id) || [])].find((x) => x.trade.id === w.id && !claimed.has(x) && !elsewhere(p, x) && (p._fills || !x.by) && sameDeal(w, x.trade));
    const n = same || (p._fills ? null : leg(w, job) || leg(w, job, true));
    if (!n) continue;
    if (same) n.by = n.by || job; // the other lines of a combined note are still free
    job.found.set(p, n);
    if (unlike(w, p)) job.misread = true;
    break;
  }
  for (const job of jobs) for (const [p, n] of job.found) {
    const like = (w) => unlike(w, p) && w.direction === n.trade.direction && `${n.trade.date} ${n.trade.time}` === w._read && (nearly(w.qty, n.trade.qty) || n.legs.length);
    if (n.trade.direction !== p.direction || (!p._utc && `${n.trade.date} ${n.trade.time}` !== p._read && (p._was || []).some(like))) job.misread = true;
  }

  // a note that starts with a fill from the middle of this trade: the journal or this file began inside a position
  const starts = new Set(trades.map((t) => t.id));
  for (const { job, p } of left()) {
    const n = (p._later || []).filter((id) => !starts.has(id)).flatMap((id) => [...(byId.get(id) || [])]).find((x) => !x.by);
    if (n) { job.found.set(p, n); job.overlaps = true; }
  }

  // two different exports of the same trades in the same account (e.g. Tradovate Performance + Orders, NinjaTrader Trades + Executions)
  const sameExport = (t) => {
    const tFmt = idFormat(t.id), pool = byDeal.get(dealKey(t));
    if (!tFmt || !pool) return null;
    const a = noteStartMs(t), durA = t.duration || 0;
    for (const n of pool) {
      if (n.by || n.legs.some((l) => l.by) || n.trade.pnlOnly || !sameDeal(t, n.trade)) continue;
      const nFmt = idFormat(n.trade.id);
      if (!nFmt || (tFmt === nFmt && (tFmt !== 'other' || !!t._fills === /-\d{12,14}$/.test(n.trade.id)))) continue;
      const b = noteStartMs(n.trade), durB = n.trade.duration || 0;
      const sameWhen = durA > 0 && durB > 0
        ? Math.abs(a - b) <= 60000 && Math.abs(durA - durB) <= 65
        : Math.abs(a - b) <= 60000 || (durA > 0 && Math.abs(outMoment(t) - b) <= 60000) || (durB > 0 && Math.abs(a - outMoment(n.trade)) <= 60000);
      if (sameWhen) return n;
    }
    return null;
  };
  for (const job of jobs) if (!job.found.size) { const n = sameExport(job.trade); if (n) { n.by = job; all(job, n); } }
  for (const { job, p } of left()) { const n = sameExport(p); if (n) { n.by = job; job.found.set(p, n); } }

  const taken = new Set(notes.map((n) => n.trade.id));
  const fresh = (trade) => {
    let id = trade.id;
    if (taken.has(id)) id = `${id}~${trade.date.replace(/-/g, '')}-${trade.time.replace(':', '')}`;
    for (let k = 2, base = id; taken.has(id); k++) id = `${base}-${k}`;
    taken.add(id);
    return { trade: id === trade.id ? trade : { ...trade, id }, state: 'new', note: null, misread: false };
  };
  /** The same position opened at the same moment; the clock may stand in another zone. */
  const sameOpening = (t, n) => {
    if (n.by || elsewhere(t, n) || n.trade.pnlOnly || n.trade.symbol !== t.symbol || n.trade.direction !== t.direction) return false;
    const apart = Math.abs(noteStartMs(t) - noteStartMs(n.trade)) / 60000;
    return samePrice(t.entry, n.trade.entry) && apart <= 14 * 60 && apart % 15 === 0;
  };
  const figures = (t, n) => [Math.abs(noteStartMs(t) - noteStartMs(n)) <= 60000, t.symbol === n.symbol, t.direction === n.direction, samePrice(t.entry, n.entry), samePrice(t.exit, n.exit), nearly(t.qty, n.qty)];
  /** The note with a trade's number is that trade with one of its figures changed by hand: the rest still agrees. Side and size are
   *  nearly always the same, so a number that starts again with every sheet needs all the others: time, symbol and prices. */
  const changedByHand = (t, n) => {
    const day = Math.abs(noteStartMs(t) - noteStartMs(n)) <= 14 * 3600000, [, symbol, side, entry, exit, size] = figures(t, n);
    if (t._loose === 'once') return day || (symbol && [entry, exit, size, side].filter(Boolean).length > 2);
    return figures(t, n).filter((x) => !x).length < 2;
  };
  return jobs.flatMap((job) => {
    const { trade, parts, found, misread, overlaps } = job;
    const row = (state, n) => [{ trade, state, note: n || null, misread, overlaps }];
    const holders = [...new Set(found.values())];
    if (found.size === parts.length) return row('have', holders[0]);
    if (found.size) {
      const n = holders[0], size = sum([...found.keys()].map((p) => p.qty));
      if (holders.length === 1 && !misread && nearly(n.trade.qty, size) && jobs.every((j) => j === job || ![...j.found.values()].includes(n))) return row('grown', n);
      return [...[...found].map(([p, x]) => ({ trade: p, state: 'have', note: x, misread })), ...combine(parts.filter((p) => !found.has(p))).trades.map(fresh)];
    }
    const kin = [...relatives(trade)], n = kin.find((x) => sameOpening(trade, x));
    if (n) {
      n.by = job;
      if (trade.qty < n.trade.qty && !nearly(trade.qty, n.trade.qty)) return row('have', n);
      return row(!nearly(trade.qty, n.trade.qty) && (trade.duration || 0) > (n.trade.duration || 0) ? 'grown' : 'differs', n);
    }
    // an id made from the trade itself: the note is this trade, changed by hand
    const edited = kin.find((x) => (x.trade.id === trade.id || (trade._accountless && matchesTail(x.trade.id, trade._accountless[0], trade._accountless[1], trade._fills))) && !x.by && !elsewhere(trade, x) && (!trade._loose || changedByHand(trade, x.trade)));
    if (edited) return row('have', edited);
    const twin = copies ? null : kin.find((x) => elsewhere(trade, x) && figures(trade, x.trade).every(Boolean));
    if (twin) return [{ trade, state: 'have', note: twin, misread: false, other: true }];
    return [fresh(trade)];
  });
}

/** The trade of a note with what a later export says about it: its size, exit, exit time, fees and result, and its partial
 *  exits (or adds). Everything else, the stop and the point value too, stays the note's. */
const grownTrade = (n, t) => ({ ...n, qty: t.qty, exit: t.exit, exits: t.exits || [], duration: t.duration, fees: t.fees || n.fees, pnlOverride: t.pnlOverride,
  ...((t.entries || []).length > 1 ? { entry: t.entry, entries: t.entries } : {}) });
/** Note text with some of its properties written again: edits are [key, text of the value, the key a new line goes behind].
 *  Every other byte stays as it is. */
function withProperties(content, edits) {
  const lines = String(content).split('\n'), eol = /\r$/.test(lines[0]) ? '\r' : '';
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
  if (lines[0].trim() !== '---' || end < 0) return content;
  const props = lines.slice(1, end);
  for (const [key, value, behind] of edits) {
    const at = props.findIndex((l) => l.startsWith(`${key}:`)), text = `${key}: ${value}${eol}`;
    if (at < 0) { const i = props.findIndex((l) => l.startsWith(`${behind}:`)); props.splice(i < 0 ? props.length : i + 1, 0, text); continue; }
    let next = at + 1;
    while (next < props.length && /^(\s+\S|- )/.test(props[next])) next++; // a list written one item to a line
    props.splice(at, next - at, text);
  }
  return [lines[0], ...props, ...lines.slice(end)].join('\n');
}
/** A trade note brought up to date (see grownTrade); `ids` are the rows it is made of now. */
function withGrowth(content, before, after, ids = []) {
  const figure = (v) => (Number.isFinite(v) ? String(v) : ''), r = rMultiple(after), lasts = after.duration > 0 ? Math.round(after.duration) : NaN;
  const edits = ['entry', 'exit', 'qty', 'fees', 'pnlOverride'].filter((k) => figure(before[k]) !== figure(after[k])).map((k) => [k, figure(after[k])]);
  if (figure(before.duration) !== figure(lasts)) edits.push(['duration', figure(lasts), 'fees']);
  for (const [k, behind] of [['exits', 'exit'], ['entries', 'qty']]) if ((after[k] || []).length > 1 && yamlList(after[k]) !== yamlList(before[k] || [])) edits.push([k, yamlList(after[k]), behind]);
  edits.push(['pnl', String(Number(netPnl(after).toFixed(2))), 'pnlOverride'], ['r', r === null ? '' : String(Number(r.toFixed(2))), 'pnl']);
  return withProperties(content, ids.length > 1 ? [...edits, ['importIds', yamlList(ids), 'id']] : edits);
}
/** The rows of the file a trade was made of, by id: kept in a combined trade's note (importIds), so none of them comes in again. */
const rowIds = (t) => [...new Set(partsOf(t).map((p) => p.id))];
const importIdsOf = (fm) => (fm && fm.importIds ? [].concat(fm.importIds).map(String) : []);

/** The account an import lands on when nothing is chosen: the one you last used, else the first account that is still alive (not blown, not
 *  passed), else the first of the list. `known` is the sorted account names; returns '' for none. */
function importDefaultAccount(known, lastAccount, trades, info) {
  const alive = (a) => { const st = accountStatus(a, trades, info); return !st.blown && !st.passed; };
  if (lastAccount && known.includes(lastAccount) && alive(lastAccount)) return lastAccount;
  return known.find(alive) || known[0] || '';
}
