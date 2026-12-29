// ---------- TrueVision's Net drift, explained: what the money says now, what it means for the plan, and what would change that ----------
// The tab, the brief's row, the agreement count and the day note all read this one function, so they cannot say different things.
// The slope against price is the reading, not which line is higher. The cut-offs below are ours: picked to be cautious, not from a study.

const MONEY_SPAN = 1800; // seconds compared: the last half hour
const MONEY_FLAT = 0.35; // a half hour that moved less than this share of the day's usual half hour is quiet
const MONEY_PRICE_FLAT = 0.1; // and price is flat under this share of the day's expected move
const MONEY_JITTER = 1.5; // and quiet unless it beats the minute-to-minute jitter by this much
const MONEY_JUMP = 0.6; // one minute carrying more than this share of the half hour is a lone jump

// money then price: [what it says, what it means for the plan, 'trend' when they go together, 'range' when they do not]
const MONEY_SAYS = {
  'down down': ['The fall has money behind it.', 'Money and price point the same way. Going against it now means going against both.', 'trend'],
  'down flat': ['Money is leaving, but price is holding.', 'Someone is absorbing the selling. That makes chasing it lower the weak side; a turn still needs its own trigger at a level.', 'range'],
  'down up': ['Price is rising while money leaves.', 'The rise has no money behind it. Read it as a bounce until the money line stops falling.', 'range'],
  'flat down': ['Price is falling without money behind it.', 'A fall like this can be hedging rather than selling, and can snap back. Wait for a level before following it.', 'range'],
  'flat flat': ['Money and price are both quiet.', 'Nobody is paying up, so there is nothing to follow yet. Wait for price to reach a level.', null],
  'flat up': ['Price is rising without money behind it.', 'Nobody is paying up for the rise, so it has less to hold it at the next level.', 'range'],
  'up down': ['Money turned up before price did.', 'Money can turn first near a low, but it is early. Wait for price to stop falling at a level.', 'range'],
  'up flat': ['Money is coming in, but price has not moved.', 'Someone is selling into the buying. A break while money still rises would be the stronger version.', 'range'],
  'up up': ['The rise has money behind it.', 'Money and price point the same way. Going against it now means going against both.', 'trend'],
};
const MONEY_JUMPED = ['One large jump, not a steady flow.', 'A lone jump is often one large mixed trade. Give it little weight until more follows.', null];
const MONEY_ONLY = { down: 'Money is leaving.', flat: 'Money is quiet.', up: 'Money is coming in.' };

const moneyClock = (s) => new Date(s * 1000).toLocaleTimeString('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit' });

/** The last row at or before a time (the first row when none is). */
function moneyAt(rows, t) {
  let hit = rows[0];
  for (const r of rows) { if (r[0] > t) break; hit = r; }
  return hit;
}

/** Net drift read against price. dr: { call, put, price } as [seconds, value] rows; emPct: the day's expected move as a share of price.
 *  { code, money, price, says, means, lean, clock, net, was, change, points, who, turn, jump, lo, hi, from }, or null without two rows. */
function tvMoneyRead(dr, emPct) {
  if (!dr || !dr.call || !dr.put || dr.call.length < 2 || dr.put.length !== dr.call.length) return null;
  const r1 = (x) => Math.round(x * 10) / 10;
  const net = dr.call.map(([t, v], i) => [t, r1(v - dr.put[i][1])]);
  const end = net[net.length - 1][0], first = net[0][0], from = Math.max(first, end - MONEY_SPAN), now = net[net.length - 1][1];
  const out = { clock: moneyClock(end), from, end, net, now, call: dr.call[dr.call.length - 1][1], put: dr.put[dr.put.length - 1][1] };
  if (out.clock < '10:00' || end - first < MONEY_SPAN) {
    return { ...out, code: 'early', lean: null, says: 'Too early to read.', means: 'The first half hour is mostly noise. Look again after 10:00 New York time.' };
  }
  const was = moneyAt(net, from)[1], change = r1(now - was);
  // the day's usual half hour, so a quiet afternoon after a busy morning reads as quiet
  const halves = [];
  for (let t = end; t - MONEY_SPAN >= first; t -= MONEY_SPAN) halves.push(Math.abs(moneyAt(net, t)[1] - moneyAt(net, t - MONEY_SPAN)[1]));
  // and it has to beat what the minute-to-minute jitter alone would drift in half an hour (a random walk: the usual step times the root of the steps)
  const steps = net.slice(1).map((r, i) => [r[0], Math.abs(r[1] - net[i][1])]).filter((r) => r[0] > from).map((r) => r[1]);
  const jitter = steps.length ? (steps.reduce((s, x) => s + x, 0) / steps.length) * Math.sqrt(steps.length) : 0;
  const quiet = Math.max(1, MONEY_FLAT * (halves.reduce((s, x) => s + x, 0) / halves.length), MONEY_JITTER * jitter);
  const money = Math.abs(change) < quiet ? 'flat' : change > 0 ? 'up' : 'down';
  const dCall = r1(out.call - moneyAt(dr.call, from)[1]), dPut = r1(out.put - moneyAt(dr.put, from)[1]);
  const who = money === 'flat' ? '' : money === 'down' ? (-dCall >= dPut ? 'Mostly calls being sold.' : 'Mostly puts being bought.') : (dCall >= -dPut ? 'Mostly calls being bought.' : 'Mostly puts being sold.');
  // the day's low or high of the line, when it has since turned away from it
  const ends = [['low', net.reduce((a, b) => (b[1] < a[1] ? b : a))], ['high', net.reduce((a, b) => (b[1] > a[1] ? b : a))]]
    .filter(([, p]) => p[0] - first >= MONEY_SPAN && end - p[0] >= 900 && Math.abs(now - p[1]) >= quiet).sort((a, b) => b[1][0] - a[1][0])[0];
  const turn = ends ? { side: ends[0], t: ends[1][0], v: ends[1][1], clock: moneyClock(ends[1][0]) } : null;
  let jump = null;
  if (money !== 'flat') {
    for (let i = 1; i < net.length; i++) {
      const step = r1(net[i][1] - net[i - 1][1]);
      if (net[i][0] > from && net[i][0] - net[i - 1][0] <= 300 && step * change > 0 && Math.abs(step) >= MONEY_JUMP * Math.abs(change) && (!jump || Math.abs(step) > Math.abs(jump.v))) jump = { t: net[i][0], v: step, clock: moneyClock(net[i][0]) };
    }
  }
  const part = net.filter((r) => r[0] >= from).map((r) => r[1]);
  Object.assign(out, { was, change, money, who, turn, jump, moneyLo: Math.min(...part), moneyHi: Math.max(...part) });
  const px = (dr.price || []).filter((p) => p[0] <= end + 60);
  if (px.length < 2 || px[px.length - 1][0] < end - 900) return { ...out, code: `${money} none`, lean: null, noPrice: true, says: MONEY_ONLY[money], means: 'There is no price line to compare it with, and money alone is only half the reading.' };
  const last = px[px.length - 1][1], then = moneyAt(px, from)[1], points = last - then, seen = px.filter((p) => p[0] >= from).map((p) => p[1]);
  const price = Math.abs(points) < MONEY_PRICE_FLAT * (emPct > 0 ? emPct : 0.012) * last ? 'flat' : points > 0 ? 'up' : 'down';
  const code = `${money} ${price}`, [says, means, lean] = jump ? MONEY_JUMPED : MONEY_SAYS[code];
  return { ...out, code, price, points: Math.round(points), says, means, lean, lo: Math.round(Math.min(...seen)), hi: Math.round(Math.max(...seen)) };
}

/** What happened, in figures: "Last 30 minutes: calls less puts −$14M, NQ +22 points. Mostly calls being sold." */
function tvMoneyFacts(m, unit) {
  if (!m || m.code === 'early') return '';
  const a = tvMoney(m.change), n = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toLocaleString('en-US')}`;
  return `${m.noPrice ? bt('Last 30 minutes: calls less puts {a}.', { a }) : bt('Last 30 minutes: calls less puts {a}, {b} {c} points.', { a, b: unit, c: n(m.points) })}${m.jump ? ` ${bt('Most of it came at {a}.', { a: m.jump.clock })}` : m.who ? ` ${tx(m.who)}` : ''}`;
}

/** What would change the read, with today's own numbers: one or two sentences. */
function tvMoneyChanges(m, unit) {
  if (!m || m.code === 'early') return [];
  if (m.jump) return [tx('The line keeps going the same way after the jump: then it counts.')];
  const v = { u: unit, a: tvMoney(m.was), l: (m.lo || 0).toLocaleString('en-US'), h: (m.hi || 0).toLocaleString('en-US'), x: tvMoney(m.moneyLo), y: tvMoney(m.moneyHi) };
  const upTurn = 'Calls less puts climbs back above {a}: the selling has stopped.', downTurn = 'Calls less puts falls back below {a}: the buying has stopped.';
  const list = {
    'down down': [upTurn, '{u} gets back above {h}: price no longer agrees.'],
    'down flat': ['{u} breaks {l} while money still falls: then the fall is backed.', upTurn],
    'down up': ['{u} breaks {l} while money still falls: then the fall is backed.', upTurn],
    'flat down': ['Calls less puts drops below {x}: then the fall is backed.', '{u} gets back above {h}: the fall is over.'],
    'flat flat': ['Calls less puts leaves {x} to {y}, or {u} leaves {l} to {h}.'],
    'flat up': ['Calls less puts climbs above {y}: then the rise is backed.', '{u} falls back below {l}: the rise is over.'],
    'up down': ['{u} breaks {h} while money still rises: then the rise is backed.', downTurn],
    'up flat': ['{u} breaks {h} while money still rises: then the rise is backed.', downTurn],
    'up up': [downTurn, '{u} falls back below {l}: price no longer agrees.'],
    'down none': [upTurn], 'up none': [downTurn], 'flat none': ['Calls less puts leaves {x} to {y}.'],
  }[m.code] || [];
  return list.map((s) => bt(s, v));
}

/** The money beside the other two layers: rows { label, note, fits: true | false | null } and one line for the plan. */
function tvMoneyBeside(m, brief, since) {
  if (!m || !brief || !m.price) return { rows: [], line: '' };
  const kind = brief.regime.kind, backed = m.code === 'down down' || m.code === 'up up', still = m.code === 'flat flat';
  const dealers = kind === 'short' ? 'Dealers are short gamma: moves can run.' : kind === 'long' ? 'Dealers are long gamma: moves tend to slow.' : 'Price is around zero gamma: dealers have no clear side.';
  const rows = [{ label: 'Dealers', note: dealers, fits: kind === 'zero' || still || m.jump ? null : backed === (kind === 'short') }];
  const code = since ? since.code : '';
  const yes = { 'down down': ['selling'], 'up up': ['credible', 'upCall'], 'flat down': ['bounce', 'mech'], 'up down': ['bounce', 'mech'], 'down flat': ['bounce', 'mech', 'drain'], 'flat up': ['upPut'], 'down up': ['upPut'], 'flat flat': ['drain'] }[m.code] || [];
  const no = { 'down down': ['bounce', 'mech'], 'up up': ['upPut'], 'flat down': ['selling'], 'up down': ['selling'], 'down flat': ['selling'], 'flat up': ['credible', 'upCall'], 'down up': ['credible', 'upCall'] }[m.code] || [];
  if (since) rows.push({ label: 'Volatility', note: tvBeliefRead(null, since).says, fits: m.jump ? null : yes.includes(code) ? true : no.includes(code) ? false : null });
  const fits = rows.filter((r) => r.fits === true).length, off = rows.filter((r) => r.fits === false);
  const line = off.length ? (off.length === 2 ? 'Dealers and volatility both disagree with this. That is a reason to wait.' : off[0].label === 'Dealers' ? 'Dealers disagree with this. That is a reason to wait, not to pick a side.' : 'Volatility disagrees with this. That is a reason to wait, not to pick a side.')
    : fits === 2 ? 'Dealers and volatility say the same.' : '';
  return { rows, line };
}
