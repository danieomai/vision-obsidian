// ---------- market news: public RSS headlines by sector and impact, and what they say happened to US stocks ----------
// A headline is read as "what moved, and which way" (stocks fall, oil jumps, the Fed raises rates), never by gloomy or cheerful words on their own.
// Measured on 62 trading days (24 Sep to 21 Dec 2026, Reuters and Bloomberg, against QQQ): see NEWS_CHECK. It says what kind of day it was, not what comes next.

const NEWS_FEEDS = [
  ['Bloomberg', 'https://feeds.bloomberg.com/markets/news.rss'],
  ['CNBC', 'https://www.cnbc.com/id/100003114/device/rss/rss.html'],
  ['MarketWatch', 'https://feeds.content.dowjones.io/public/rss/mw_topstories'],
  ['BBC', 'https://feeds.bbci.co.uk/news/business/rss.xml'],
  ['Federal Reserve', 'https://www.federalreserve.gov/feeds/press_all.xml'],
  ['Reuters', 'https://news.google.com/rss/search?q=site:reuters.com+markets+when:7d&hl=en-US&gl=US&ceid=US:en'],
  ['', 'https://news.google.com/rss/search?q=stock+market+when:7d&hl=en-US&gl=US&ceid=US:en'],
];
const NEWS_DAYS = 31; // headlines older than this are dropped
const NEWS_MOST = 1500;
const NEWS_CHECK = { days: 62, same: 85, next: 53 }; // how often the read matched the day it describes, and the session after (percent)

/** The weeks behind the last one that hold too few headlines -> the searches that fill them (Google answers by date, 100 at a time). */
function newsBackfill(items, now = Date.now()) {
  const day = (n) => new Date(now - n * 86400000).toISOString().slice(0, 10), out = [];
  for (const [from, to] of [[14, 7], [21, 14], [30, 21]]) {
    if ((items || []).filter((n) => now - n.at > to * 86400000 && now - n.at <= from * 86400000).length >= 40) continue;
    for (const site of ['reuters.com', 'bloomberg.com']) out.push(['', `https://news.google.com/rss/search?q=${encodeURIComponent(`site:${site} (stocks OR "Wall Street") after:${day(from)} before:${day(to)}`)}&hl=en-US&gl=US&ceid=US:en`]);
  }
  return out;
}

const NEWS_SECTORS = [
  ['Rates & Fed', /\b(fed|federal reserve|fomc|powell|warsh|interest rates?|rate (cut|hike|decision|hold)s?|inflation|cpi|ppi|pce|treasur(y|ies)|yields?|bonds?|central bank|payrolls?|jobs report|unemployment|jobless|gdp)\b/i],
  ['Tech & AI', /\b(tech|technology|ai|artificial intelligence|chips?|chipmakers?|semiconductors?|nvidia|apple|microsoft|alphabet|google|amazon|meta|tesla|broadcom|amd|intel|micron|tsmc|openai|anthropic|software|nasdaq)\b/i],
  ['Energy', /\b(oil|crude|brent|opec\+?|natural gas|lng|energy|exxon|chevron|refiner(y|ies))\b/i],
  ['Financials', /\b(banks?|banking|jpmorgan|goldman|morgan stanley|citigroup|insurers?|private credit|lenders?|brokerages?)\b/i],
  ['Health care', /\b(drugs?|drugmakers?|pharma|pharmaceuticals?|health ?care|fda|biotech|pfizer|lilly|vaccines?)\b/i],
  ['Consumer', /\b(retail(ers?)?|consumers?|walmart|costco|restaurants?|automakers?|housing|home ?builders?|mortgages?)\b/i],
  ['Industrials & Defense', /\b(tariffs?|trade (war|deal)|manufactur\w+|factory|factories|boeing|defen[cs]e|military|war|airlines?|shipping|steel)\b/i],
  ['Metals & Crypto', /\b(gold|silver|copper|bitcoin|crypto\w*|ether|stablecoins?)\b/i],
  // "energy markets" and the like are not the stock market; no look-behind for it (older iPhones cannot read one)
  ['Broad market', { test: (s) => /\b(stocks?|stock market|wall st(reet)?|s&p( 500)?|dow|nasdaq|russell|equit(y|ies)|investors?|markets|(stock|index) futures)\b/i.test(String(s).replace(/\b(energy|housing|labou?r|agricultural|prediction) markets\b/gi, ' ')) }],
];

// Advice, listicles and scare pieces are not market news
const NEWS_NOISE = /\b(jim cramer|motley fool|horoscope|history says|christmas gifts?|think twice|if you|millionaire|(my|our) (friend|husband|wife|mother|father|mom|dad|parents|son|daughter|sister|brother|neighbou?r|boss|savings|401\(?k|bank account|retirement|life savings)|should (i|you|we)|here['’]s (what|why|how|where)|(what|how) (you|investors) (need|should)|stocks? to (buy|sell|own|avoid|watch)|to buy (now|right now|before|and hold)|\d+ (\w+ ){0,3}stocks? (to|that|for|i)|best stocks|time in \d+ years|flashing (a )?(warning|signal)|etf is up|(where is|will) the (u\.?s\.? )?stock market)\b|^(my|i|we|i['’](m|ve)) /i;
const NEWS_NOISE_FROM = /motley fool|24\/7 wall st|investorplace|insider monkey|moneywise|gobankingrates|zacks|simply wall|nerdwallet/i;
/** Whether a headline is advice or filler. */
const newsNoise = (title, source) => NEWS_NOISE.test(title) || NEWS_NOISE_FROM.test(source || '');

// What a headline can say moved: [sector, whose words, its own sign, its sign for US stocks]. The first that fits decides.
const NW_UP = "(?:rall(?:y|ies|ied|ying)|surg(?:e|es|ed|ing)|jump(?:s|ed|ing)?|soar(?:s|ed|ing)?|gain(?:s|ed|ing)?|ris(?:e|es|ing)|rose|climb(?:s|ed|ing)?|rebound(?:s|ed|ing)?|advanc(?:e|es|ed)|recover(?:s|ed)?|bounc(?:e|es|ed)|higher|up|boom(?:s|ing)?|record highs?|all-time highs?|accelerat(?:e|es|ed|ing)|heat(?:s|ed) up|extends? (?:gains|rally|win\\w*))";
const NW_DOWN = "(?:falls?|fell|falling|drop(?:s|ped|ping)?|slid(?:e|es|ing)?|slip(?:s|ped)?|sinks?|sank|sinking|tumbl(?:e|es|ed|ing)|slump(?:s|ed|ing)?|plung(?:e|es|ed|ing)|plummet(?:s|ed)?|stumbl(?:e|es|ed)|lower|down|retreat(?:s|ed)?|declin(?:e|es|ed)|dips?|dipped|sag(?:s|ged)?|weaken(?:s|ed)?|falter(?:s|ed)?|crash(?:es|ed)?|sell(?:s)?[ -]?off|rout|losses|cool(?:s|ed|ing)?|eas(?:e|es|ed|ing)|slow(?:s|ed|ing)?)";
const NW_GAP = "(?:[\\s,]+(?!(?:as|after|on|amid|while|despite|but|with|before|following|from|to|for|of|in|by|that|than|over|says?|sees?|why|how|not|won['’]t|no|may|might|could|would|should|will|if|when|until)\\b)[\\w&+.%$'’-]+){0,4}?[\\s,]+";
const NW_THINGS = [
  ['Broad market', "(?:(?:u\\.?s\\.? |global |world )?stocks?(?: markets?| (?:index )?futures)?|shares|equit(?:y|ies)|wall st(?:reet)?|s&p(?: 500)?|nasdaq(?: 100)?|dow(?: jones)?(?: futures)?|russell(?: 2000)?|markets)", 1, 1],
  ['Tech & AI', "(?:(?:tech|ai|chip|chipmaker|semiconductor|software|megacap|big tech)(?: stocks?| shares| names| trade)?|nvidia|apple|microsoft|alphabet|amazon|meta|tesla|broadcom|amd|intel|micron)", 1, 1],
  ['Energy', "(?:oil|crude|brent|wti)(?: prices?| futures)?", 1, -1],
  ['Rates & Fed', "(?:(?:treasury |bond |u\\.?s\\.? |\\d+-year )*yields?|(?:u\\.?s\\.? |core )*(?:inflation|cpi|pce|ppi)|(?:consumer|producer) prices)", -1, -1],
  ['Metals & Crypto', "(?:gold|silver|copper|bitcoin|crypto(?:currencies)?|ether)(?: prices?)?", 1, 0],
  ['Financials', "(?:banks?|bank (?:stocks?|shares)|financials|insurers?)", 1, 0],
  ['Consumer', "(?:consumer (?:confidence|sentiment|spending)|retail sales|retailers?)", 1, 1],
  ['Health care', "(?:drugmakers?|health ?care(?: stocks?)?|pharma|biotechs?)", 1, 0],
  ['Industrials & Defense', "(?:airlines?|defen[cs]e (?:stocks?|shares)|industrials|manufacturing)", 1, 0],
].map(([sector, thing, own, us]) => [sector, new RegExp(`\\b${thing}${NW_GAP}(?:(${NW_UP})|(${NW_DOWN}))\\b`, 'i'), new RegExp(`\\b(?:${thing}[ -](?:market |price )?(?:(rally|rebound|recovery)|(rout|sell-?off|slump|slide|crash|plunge)))\\b`, 'i'), own, us]);
// Things that happen rather than move: [sector, words, its sign for US stocks (0 = only said elsewhere)]
const NW_EVENTS = [
  ['Rates & Fed', /\b((fewer|no|delays?|rules? out|less likely|doubts?( over| on)?) (\w+ )?(interest )?rate cuts?|rate cut (hopes|bets) (fade|fall|shrink)|(raises?|raised|hikes?|hiked|to hike|to raise|higher) (interest |us |key )*rates?|(more|flags|another) (\w+ )?hikes?|rate hikes? (likely|loom\w*|ahead|bets (rise|jump|build|grow)))\b/i, -1],
  ['Rates & Fed', /\b((cuts?|cutting|lowers?|lowered) (interest |us |key )*rates?|(cools?|curbs?|dial back|trims?|pares?|eases?) (\w+ ){0,2}(rate[ -]|fed[ -])?hike bets|rate cut (hopes|bets) (rise|grow|build|jump)|pauses? (rate )?hikes?|holds? rates? steady)\b/i, 1],
  ['Tech & AI', /\b(chips?|ai|semiconductors?|nvidia)\b.{0,30}\b(curbs?|restrictions?|crackdown|export (controls?|ban)|ban)\b|\b(curbs?|restrictions?|crackdown|export (controls?|ban)|ban)\b.{0,20}\b(chips?|ai|nvidia)\b|\bdowngrades? (nvidia|apple|microsoft|alphabet|amazon|meta|tesla|broadcom)\b/i, -1],
  ['Tech & AI', /\bupgrades? (nvidia|apple|microsoft|alphabet|amazon|meta|tesla|broadcom)\b/i, 1],
  ['Industrials & Defense', /\b(pauses?|cuts?|lifts?|eases?|exempts?|delays?|drops?|suspends?|rolls? back|scraps?) (\w+ ){0,3}tariffs?|\b(tariffs?|trade) (truce|relief|pause|deal (reached|signed|agreed))|agree\w* (to |on )?(a )?trade deal\b/i, 1],
  ['Industrials & Defense', /\b(new|imposes?|raises?|hikes?|sweeping|threatens?|more|higher) (\w+ ){0,3}tariffs?\b(?!-)|\btrade war\b/i, -1],
  ['Industrials & Defense', /\b(cease-?fire|truce|peace deal) (\w+ ){0,2}(agreed|reached|holds|signed|deal|begins)|\b(agree\w*|reach\w*|sign\w*) (\w+ ){0,3}(cease-?fire|truce|peace deal)\b/i, 1],
  ['Energy', /\b(push|pushes|pushed|send|sends|sent|drive|drives|drove|lift|lifts|lifted) (up )?(oil|crude)\b(?! (lower|down))|\b(tanker|oil|refinery|pipeline|middle east|iran)\b.{0,16}\b(attacks?|strikes?)\b.{0,24}\b(oil|crude)\b/i, -1],
];
const NW_LOST = /\b(wip(e|es|ed|ing) (out|\$?[\d.]+)|eras(e|es|ed|ing)|giv(e|es|ing) up|gave up|par(e|es|ed))\b.{0,24}\b(gains?|rally|value|trillion|billion)\b/i;
const NW_SAVED = /\b(eras(e|es|ed|ing)|par(e|es|ed|ing)|recoups?|recovers?) (\w+ ){0,2}(loss(es)?|declines?|drop)\b/i;
const NW_ELSEWHERE = /\b(europe(an)?|stoxx|ftse|london|uk|u\.k\.|britain|british|german(y)?|dax|cac|france|french|ital(y|ian)|spanish|spain|swiss|nordics?|asian?|japan(ese)?|nikkei|topix|china|chinese|hong kong|hang seng|csi|india(n)?|nifty|sensex|(south )?korean?|kospi|australian?|asx|canad(a|ian)|tsx|brazil\w*|mexic\w+|argentin\w+|latin|gulf|uae|saudi|indonesia\w*|emerging|em|africa\w*|turk\w+|philippine\w*|thai\w*|vietnam\w*|singapore|israeli?|ecb|boe|boj|bank of (england|japan)|rupee|yen|sterling)\b/i;
const NW_AT_HOME = /\b(u\.?s\.?|wall st(reet)?|s&p|nasdaq|dow|global|world)\b/i;
const NW_UNSURE = /\b(whether|reservations?|no (immediate )?plans?|rejects?|opposes?|denies|unlikely|should|off the table|critici[sz]\w+|countermeasures?)\b/i; // said, not done
const NW_FADES = /^\W+(\w+\W+)?(could|may|might|would|will|won|hopes?|fades?|stalls?|ends?|fizzles?|loses)\b/i;
const NW_STOPS = /\b(derail\w*|caps?|ends?|ended|halts?|halted|snaps?|snapped|stalls?|kills?|threatens?|dents?|curbs?) (\S+ ){0,3}$/i; // "fears derail the rally" is the opposite of a rally
const NW_GUESS = /\?|^(why|how|what|where|when|will|should|could|can|is|are|does|do)\b/i; // a question or an explainer reports nothing
const NEWS_HIGH = /\b(fed|federal reserve|fomc|powell|warsh|rate (cut|hike|decision|hold)s?|cpi|pce|payrolls?|jobs report|gdp|tariffs?(?!-)|government shutdown|opec\+?|export (curbs?|controls?|ban)|chip (curbs?|bill|restrictions?|export \w+)|(us|u\.s\.|key|core|december|consumer) inflation|inflation (data|report|gauge|reading))\b/i;
const NEWS_MEDIUM = /\b(earnings|results|guidance|forecast|outlook|inflation|yields?|oil|war|iran|recession|consumer (confidence|sentiment|spending)|retail sales|nvidia|apple|microsoft|alphabet|amazon|meta|tesla|broadcom|jpmorgan|merger|acquisition|ipo|layoffs?|downgrade[sd]?|upgrade[sd]?)\b/i;
const NEWS_WEIGHT = { High: 3, Medium: 2, Low: 1 };
const NEWS_WINDOWS = [['day', 1], ['week', 7], ['month', 30]];
const NEWS_LEAN_AT = 0.15; // closer to even than this is balanced
const NEWS_LEAN_NEEDS = 5; // and fewer headlines with a direction than this say nothing

function newsText(s) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e) => {
      if (e[0] !== '#') return named[e.toLowerCase()] ?? all;
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

/** An RSS feed's items -> [{ title, link, at (ms), source }]. `source` '' takes the one the feed names per item. */
function readNewsFeed(xml, source) {
  const out = [];
  for (const [, body] of String(xml || '').matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)) {
    const tag = (name) => { const m = body.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? newsText(m[1]) : ''; };
    const from = tag('source'), link = tag('link'), at = Date.parse(tag('pubDate'));
    let title = tag('title');
    if (from && title.endsWith(` - ${from}`)) title = title.slice(0, -from.length - 3); // Google News repeats the source
    if (title && Number.isFinite(at) && /^https?:\/\//i.test(link)) out.push({ title, link, at, source: source || from || 'News' });
  }
  return out;
}

/** What one headline says: { sectors, impact, dir (-1, 0, 1: against, nothing, for US stocks), moves { sector: -1 | 1 }, words [[text, sign]] }.
 *  The stock indexes speak first; without them, what drives them does. */
function newsScore(title) {
  const text = String(title || ''), away = NW_ELSEWHERE.test(text), moves = {}, found = [];
  // elsewhere counts only when it names what moved: "Nvidia slides after China's ban" is still about home
  const abroad = (m) => { const upTo = text.slice(0, m.index + m[0].length), next = text.slice(m.index + m[0].length); return (NW_ELSEWHERE.test(upTo) || NW_ELSEWHERE.test((/^\s+(in|across) (\S+ ?){1,2}/i.exec(next) || [''])[0])) && !NW_AT_HOME.test(upTo); };
  if (!NW_GUESS.test(text)) {
    for (const [sector, moved, named, own, us] of NW_THINGS) {
      const m = [moved.exec(text), named.exec(text)].filter(Boolean).sort((x, y) => x.index - y.index)[0];
      if (!m || NW_FADES.test(text.slice(m.index + m[0].length))) continue;
      const said = m[0].toLowerCase(), up = (m[1] ? 1 : -1) * (NW_STOPS.test(text.slice(0, m.index)) ? -1 : 1);
      moves[sector] = up * own;
      if (us) found.push({ at: m.index, rank: sector === 'Broad market' ? 0 : sector === 'Tech & AI' ? 1 : 2, sign: up * us, said, home: us !== 1 || !abroad(m) });
    }
    if (NW_LOST.test(text) && (moves['Broad market'] || moves['Tech & AI'] || /\b(stocks?|nasdaq|s&p|dow|shares|tech)\b/i.test(text))) { const m = NW_LOST.exec(text); found.push({ at: m.index, rank: -1, sign: -1, said: m[0].toLowerCase(), home: !away }); }
    else if (NW_SAVED.test(text) && !away) { const m = NW_SAVED.exec(text); found.push({ at: m.index, rank: -1, sign: 1, said: m[0].toLowerCase(), home: true }); }
    for (const [sector, re, us] of NW_UNSURE.test(text) ? [] : NW_EVENTS) {
      const m = re.exec(text);
      if (!m) continue;
      if (moves[sector] === undefined) moves[sector] = sector === 'Energy' ? -us : us;
      found.push({ at: m.index, rank: 2, sign: us, said: m[0].toLowerCase(), home: sector !== 'Rates & Fed' || !abroad(m) });
    }
  }
  const heard = found.filter((f) => f.home).sort((x, y) => x.rank - y.rank || x.at - y.at);
  // an index move is the news itself; drivers are added up
  const used = heard.length && heard[0].rank < 2 ? [heard[0]] : heard.filter((f, i) => heard.findIndex((g) => g.said === f.said) === i);
  const dir = Math.sign(used.reduce((n, f) => n + f.sign, 0));
  const sectors = NEWS_SECTORS.filter(([, re]) => re.test(text)).map(([name]) => name).filter((name) => !(away && name === 'Broad market' && !used.length));
  if (away && !used.length) sectors.push('Outside the US');
  const plain = NW_GUESS.test(text), high = !plain && NEWS_HIGH.test(text) && !(away && !used.length);
  return { sectors, impact: high || (used.length && used[0].rank < 1) ? 'High' : !plain && NEWS_MEDIUM.test(text) ? 'Medium' : 'Low', dir, moves, words: used.map((f) => [f.said, f.sign]) };
}

/** Kept and fresh headlines together: newest first, one per title, market ones only, none older than NEWS_DAYS. */
function mergeNews(kept, fresh, now = Date.now()) {
  const seen = new Set(), out = [];
  for (const n of [...(fresh || []), ...(kept || [])].sort((a, b) => b.at - a.at)) {
    const key = n.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (seen.has(key) || now - n.at > NEWS_DAYS * 86400000 || n.at - now > 86400000 || newsNoise(n.title, n.source) || !newsScore(n.title).sectors.length) continue;
    seen.add(key);
    out.push(n);
  }
  return out.slice(0, NEWS_MOST);
}

/** The lean of a set of scored headlines: heavier ones count more. score is -1 (all down) to 1 (all up), or null. */
function newsLean(scored) {
  let up = 0, down = 0, sum = 0, of = 0;
  for (const n of scored) {
    if (!n.dir) continue;
    if (n.dir > 0) up++; else down++;
    sum += n.dir * NEWS_WEIGHT[n.impact]; of += NEWS_WEIGHT[n.impact];
  }
  if (up + down < NEWS_LEAN_NEEDS) return { score: null, side: 'none', up, down, total: scored.length };
  const score = Math.round((sum / of) * 100) / 100;
  return { score, side: score > NEWS_LEAN_AT ? 'long' : score < -NEWS_LEAN_AT ? 'short' : 'balanced', up, down, total: scored.length };
}

const newsDay = (at) => new Date(at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
/** Everything the News screen shows: each window's read, a read for every New York day of the month, and for the chosen window the
 *  sectors (which way each one itself went) and the headlines. */
function newsBook(items, window = 'day', now = Date.now()) {
  const scored = (items || []).map((n) => ({ ...n, ...newsScore(n.title) }));
  const within = (days) => scored.filter((n) => now - n.at <= days * 86400000);
  const leans = Object.fromEntries(NEWS_WINDOWS.map(([key, days]) => [key, newsLean(within(days))]));
  const by = new Map();
  for (const n of within(30)) { const k = newsDay(n.at); if (!by.has(k)) by.set(k, []); by.get(k).push(n); }
  const days = Array.from({ length: 30 }, (_, i) => newsDay(now - (29 - i) * 86400000)).map((day) => {
    const of = by.get(day) || [], lean = newsLean(of);
    const lead = lean.score === null ? null : of.filter((n) => n.dir === Math.sign(lean.score)).sort((a, b) => NEWS_WEIGHT[b.impact] - NEWS_WEIGHT[a.impact] || b.at - a.at)[0];
    return { day, ...lean, lead: lead ? lead.title : '' };
  });
  const list = within((NEWS_WINDOWS.find(([k]) => k === window) || NEWS_WINDOWS[0])[1]);
  const sectors = [...NEWS_SECTORS.map(([name]) => name), 'Outside the US'].map((name) => {
    const of = list.filter((n) => n.sectors.includes(name));
    return { name, ...newsLean(of.map((n) => ({ ...n, dir: n.moves[name] || 0 }))) };
  }).filter((s) => s.total).sort((a, b) => b.total - a.total);
  return { leans, days, sectors, list };
}
