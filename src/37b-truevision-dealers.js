// ---------- TrueVision's Hedging, Exposure and Levels tabs: the reads of 18h, drawn ----------

const tvChipAt = (b) => (b.time ? { text: `${b.time} New York` } : undefined);
/** A read as the parts of a page: its sentence, what it means (with any extra line) and how well it is tested, all in today's words and numbers. */
const tvReadPage = (r) => ({ says: bt(r.says, r.v), plan: [bt(r.means, r.v), ...r.more.map((x) => bt(x.text, x.v))], proof: tx(r.proof) });
/** One of two readings against the answer's lean: agrees, against, or nothing to compare. */
const tvBesideRow = (label, note, lean, mine) => ({ label: tx(label), note, fits: lean && mine ? lean === mine : null });

/** The other readings beside the hedge table's: Hau's own net gamma, the money, and volatility since the open. */
function tvHedgeBeside(b, br, h) {
  const d = b.opt, rows = [], lean = h.lean;
  if (d.hau && d.hau.net) rows.push(tvBesideRow('Hau', tx(d.hau.net < 0 ? 'Hau net gamma is negative' : 'Hau net gamma is positive'), lean, d.hau.net < 0 ? 'trend' : 'range'));
  const m = tvMoneyRead(d.drift, br.em.etf / b.spot);
  if (m) rows.push(tvBesideRow('Net drift', tx(m.says), lean, m.lean));
  const since = tvSinceOpen(d.vol, d.open);
  if (since) {
    const [mine, note] = tvCheckLean('since', br, b, since);
    rows.push(tvBesideRow('Volatility', note, lean, mine));
  }
  return rows;
}

/** In the last two hours, with a strike expiring today: pin or break, above the hedging card. */
function tvCloseCard(view, root, b, close) {
  const u = tvUnits(b), phone = view.phone();
  const clock = (s) => moneyClock(s);
  tvExplain(view, root, {
    ask: tx('Pin or break into the close?'), chip: tvChipAt(b), cls: 'vk-mn-two', ...tvReadPage(close), facts: tvCloseFacts(close), changes: tvCloseChanges(close),
    draw: close.pts.length > 1 ? (chart) => {
      const from = close.pts[0][0], to = close.pts[close.pts.length - 1][0];
      view.lineChart(chart, [{ name: u.unit, cls: 'is-atm', pts: close.pts }, { name: `${tx('Biggest strike')} ${close.v.k}`, cls: 'is-s2', pts: [[from, close.k], [to, close.k]] }], { h: phone ? 170 : 220, x: clock, y: (v) => tvPx(b.ratio ? Math.round(v) : v) });
    } : null,
  });
}

/** What dealers must trade if price moves, as dot rows. */
function tvHedgeDots(chart, b, c) {
  const d = b.opt, most = Math.max(...d.hedge.map((h) => Math.abs(h.usd))) || 1;
  const key = chart.createDiv({ cls: 'vk-tvb-hkey' });
  key.createSpan({ cls: 'is-down', text: tx('sell') });
  key.createSpan({ cls: 'is-up', text: tx('buy') });
  const box = chart.createDiv({ cls: 'vk-tvb-hedge' });
  for (const h of d.hedge) {
    const row = box.createDiv({ cls: 'vk-tvb-hrow' });
    row.createSpan({ cls: `vk-tvb-hmove ${h.move > 0 ? 'is-up' : h.move < 0 ? 'is-down' : ''}`, text: `${h.move > 0 ? '+' : h.move < 0 ? '−' : ''}${Math.abs(h.move)}%` });
    row.createSpan({ cls: 'vk-tvb-hpx', text: c.price(h.spot) });
    tvGauge(row, h.usd / most, 6, `${h.move}%: ${tx(h.usd > 0 ? 'buy' : 'sell')} ${tvMoney(h.usd)}`);
    row.createSpan({ cls: `vk-tvb-fval ${h.usd > 0 ? 'is-up' : h.usd < 0 ? 'is-down' : ''}`, text: tvMoney(h.usd) });
  }
}

/** The raw tables under the Hedging tab. */
function tvHedgeSheets(nums, b, c) {
  const d = b.opt, f = d.front, mult = TV_MULT[c.fut];
  const tone = (x) => (x > 0 ? 'gain' : x < 0 ? 'lose' : '');
  if (d.hedge.length) {
    const cols = [tx('Move'), `>${c.r ? c.fut : b.ticker}`, tx('Dealers'), `>${tx('Shares')}`, '>$', ...(mult && c.r ? [`>${c.fut} ${tx('contracts')}`] : [])];
    vkTable(nums.createDiv({ cls: 'vk-tvo-scroll' }), cols, d.hedge.map((h) => [
      { text: `${h.move > 0 ? '+' : ''}${h.move}%`, tone: tone(h.move) }, c.price(h.spot), tx(h.usd > 0 ? 'buy' : 'sell'),
      `${h.shares > 0 ? '+' : ''}${(h.shares / 1e6).toFixed(1)}M`, { text: tvMoney(h.usd), tone: tone(h.usd) },
      ...(mult && c.r ? [{ text: Math.round((h.usd * 1e6) / (h.spot * c.r * mult)).toLocaleString('en-US'), tone: tone(h.usd) }] : [])]));
  }
  const sheet = (label, rows) => { vkListHead(nums, tx(label)); vkRows(nums.createDiv({ cls: 'vk-tvo-sheet' }), rows); };
  if (d.charm) sheet('Charm to the close', [[tx('Minutes left'), String(d.charm.minutes ?? '—')], [tx('Hedge from time decay'), tvMoney(d.charm.usd), '', tone(d.charm.usd)]]);
  sheet('Front expiry', [[tx('Expiry'), `${f.expiry}${f.dte !== null ? ` · ${f.dte} DTE` : ''}`], [tx('Magnet'), `${c.price(f.magnet)} · ${tvMoney(f.magnetGex)}`],
    [tx('Max pain'), c.price(f.maxPain)], [tx('Pin score'), String(f.pin ?? '—')], [tx('Net GEX at the pin'), tvMoney(f.pinGex), '', tone(f.pinGex)],
    [tx('Gross GEX'), tvMoney(f.gross).replace('+', '')], [tx('Share of all GEX'), f.share === null ? '—' : `${(f.share * 100).toFixed(1)}%`],
    [tx('ATM IV'), f.iv === null ? '—' : `${f.iv}%`], [tx('Minutes to settle'), String(f.settle ?? '—')]]);
  if (d.hau) sheet('Hau gamma levels', [[tx('Flip'), c.price(d.hau.flip)], [tx('Short gamma'), c.price(d.hau.short)], [tx('Long gamma'), c.price(d.hau.long)],
    [tx('Net'), tvMoney(d.hau.net), '', tone(d.hau.net)], [tx('Standard'), tvMoney(d.hau.std), '', tone(d.hau.std)]]);
  sheet('Open interest', [[tx('Most call OI'), c.price(d.oi.call)], [tx('Most put OI'), c.price(d.oi.put)], [tx('Most OI'), c.price(d.oi.total)]]);
}

function tvHedgingPage(view, root, b, c) {
  const d = b.opt, br = tvBrief(b), close = tvCloseRead(b, br, d.drift && d.drift.price), h = tvHedgeRead(b, br);
  if (close) tvCloseCard(view, root, b, close);
  tvExplain(view, root, {
    ask: tx('Will dealers slow the move or push it?'), chip: tvChipAt(b), cls: close ? 'vk-mn-two' : '',
    ...(h ? { ...tvReadPage(h), facts: tvHedgeFacts(h), changes: tvHedgeChanges(h), beside: tvHedgeBeside(b, br, h) } : { says: tx(HEDGE_MISSING) }),
    draw: d.hedge.length ? (chart) => tvHedgeDots(chart, b, c) : null,
    folds: [{ title: tx('All four forces'), fill: (box) => view.forceGauges(box, d.totals, d.regime.sign === 'negative') }],
    how: HEDGE_HOW.map((line) => tx(line)),
    numbers: (box) => tvHedgeSheets(box, b, c),
  });
}

/** Hau's gamma levels beside the classic ones: each pair, where it sits against price, and whether they agree. */
function tvHauRows(box, b, c) {
  const h = b.opt.hau, d = b.opt;
  const lvl = (n) => { const l = b.levels.find((x) => x.name === n); return l ? l.etf : null; };
  const away = (k) => (k === null || k === undefined ? '' : `${k > b.spot ? '+' : '−'}${c.pts(Math.abs(k - b.spot))}`);
  const pair = (name, hau, classic, label) => {
    const row = box.createDiv({ cls: 'vk-tvb-frow is-pair' });
    const nm = row.createDiv({ cls: 'vk-tvb-fname' });
    vkLabel(nm, tx(name));
    nm.createSpan({ cls: 'vk-tvb-fsub', text: tx(label) });
    row.createSpan({ cls: 'vk-tvb-fval', text: `Hau ${c.price(hau)} ${away(hau)}` });
    row.createSpan({ cls: 'vk-tvb-fval', text: `${tx('Classic')} ${classic === null ? '—' : c.price(classic)} ${away(classic)}` });
  };
  if (h.net !== null && d.totals.gex !== null && d.totals.gex !== undefined) {
    const same = Math.sign(h.net) === Math.sign(d.totals.gex);
    const row = box.createDiv({ cls: 'vk-tvb-frow is-pair' });
    const nm = row.createDiv({ cls: 'vk-tvb-fname' });
    vkLabel(nm, tx('Net gamma'));
    nm.createSpan({ cls: 'vk-tvb-fsub', text: tx(same ? 'Both agree on the sign.' : 'They disagree: trust Hau\'s sign.') });
    row.createSpan({ cls: `vk-tvb-fval ${h.net > 0 ? 'is-up' : 'is-down'}`, text: `Hau ${tvMoney(h.net)}` });
    row.createSpan({ cls: `vk-tvb-fval ${d.totals.gex > 0 ? 'is-up' : 'is-down'}`, text: `${tx('Classic')} ${tvMoney(d.totals.gex)}` });
  }
  if (h.flip) pair('Flip', h.flip, lvl('Zero gamma'), 'Hau flip against zero gamma: one zone, not two lines.');
  if (h.long) pair('Long gamma', h.long, lvl('Call wall'), 'Where dealers damp moves, against the call wall.');
  if (h.short) pair('Short gamma', h.short, lvl('Put wall'), 'Where dealers add to moves, against the put wall.');
}

function tvExposurePage(view, root, b, c) {
  const d = b.opt, br = tvBrief(b), f = tvForceRead(b, br);
  const scopes = [['all', tx('All expiries')], ['0dte', '0DTE']].filter(([k]) => d.exposure[k] && Array.isArray(d.exposure[k].gex));
  if (scopes.length && !scopes.some(([k]) => k === view.expScope)) view.expScope = scopes[0][0];
  const marks = new Map();
  for (const l of b.levels) { const k = Math.round(l.etf * 100) / 100; if (!marks.has(k)) marks.set(k, []); marks.get(k).push(l); }
  let others = null; // the other forces follow the switch above the picture
  const draw = (chart) => {
    const paint = () => {
      chart.empty();
      if (scopes.length > 1) vkTabs(chart, scopes, view.expScope, (k) => { view.expScope = k; paint(); if (others) others(); });
      vkLabel(chart, `${view.expScope === 'all' ? tx('All expiries') : '0DTE'} · GEX ${tx('by strike')} · $M`);
      tvProfile(chart, d.exposure[view.expScope], 'gex', b.spot, c, marks);
      if (f && [f.brake, f.push].some((x) => x && x.source === 'hau')) chart.createDiv({ cls: 'vk-note', text: tx(FORCE_BARS) });
    };
    paint();
  };
  const metrics = () => [['dex', 'DEX'], ['vex', tx('Vanna')], ['cex', tx('Charm')]].filter(([k]) => Array.isArray(d.exposure[view.expScope][k]));
  const folds = [];
  if (scopes.length && metrics().length) folds.push({ title: tx('The other forces'), fill: (box) => {
    others = () => {
      box.empty();
      const list = metrics();
      if (!list.length) return;
      const on = list.some(([k]) => k === view.expMetric) ? view.expMetric : list[0][0];
      vkTabs(box, list, on, (k) => { view.expMetric = k; others(); });
      box.createDiv({ cls: 'vk-note', text: bt(FORCE_OTHER[on], { t: tvHmLess(tvCloseAt(b.date), CLOSE_FROM) }) });
      tvProfile(box, d.exposure[view.expScope], on, b.spot, c, marks);
    };
    others();
  } });
  if (d.hau && b.spot) folds.push({ title: tx('Hau against classic'), fill: (box) => tvHauRows(box, b, c) });
  tvExplain(view, root, {
    ask: tx('Where do dealers slow price, and where do they push it?'), chip: tvChipAt(b),
    ...(f ? { ...tvReadPage(f), facts: tvForceFacts(f), changes: tvForceChanges(f) } : { says: tx(FORCE_MISSING) }),
    draw: scopes.length ? draw : null, folds, how: FORCE_HOW.map((line) => tx(line)),
  });
}

function tvLevelsPage(view, root, b) {
  const br = tvBrief(b), r = tvLevelsRead(b, br);
  tvExplain(view, root, {
    ask: tx('Which prices matter today?'), chip: tvChipAt(b),
    ...(r ? { ...tvReadPage(r), facts: tvLevelsFacts(r), changes: tvLevelsChanges(r) } : { says: tx(LEVELS_MISSING) }),
    draw: r ? (chart) => view.ladder(chart, b, b.levels, (rungs) => tvLevelsCut(rungs, b)) : null,
    folds: [{ title: tx('Every level'), fill: (box) => { view.levelTable(box, b, b.levels); view.planCard(box, b, true); } }],
  });
}
