// ---------- TrueVision's Net drift tab: one answer, one picture, what it means for the plan, and what would change it (read in 18g) ----------

function renderMoney(view, root, b) {
  const d = b.opt, br = tvBrief(b), unit = b.future || TV_FUTURES[b.ticker]?.[0] || b.ticker, since = tvSinceOpen(d.vol, d.open);
  const m = tvMoneyRead(d.drift, br ? br.em.etf / b.spot : 0);
  if (!m) { root.createEl('p', { cls: 'tvj-muted', text: tx('TrueVision has nothing for this yet.') }); return; }
  // the picture: price above, the two lines of money below, on the same hours, with the half hour the sentence is about shaded
  const draw = (chart) => {
    const domain = [m.net[0][0], m.end], band = m.code === 'early' ? undefined : [m.from, m.end], phone = view.phone();
    const mark = m.turn ? { vline: m.turn.t, vlabel: bt(m.turn.side === 'low' ? 'Low {a}' : 'High {a}', { a: m.turn.clock }) } : {};
    if (d.drift.price && d.drift.price.length > 1) view.lineChart(chart, [{ name: unit, cls: 'is-atm', pts: d.drift.price.filter((p) => p[0] >= domain[0] && p[0] <= domain[1]) }], { domain, band, h: phone ? 110 : 150, bare: true, x: moneyClock, y: (v) => Math.round(v).toLocaleString('en-US') });
    view.lineChart(chart, [{ name: tx('Net call premium'), cls: 'is-call', pts: d.drift.call }, { name: tx('Net put premium'), cls: 'is-put', pts: d.drift.put }], { domain, band, h: phone ? 160 : 190, x: moneyClock, y: (v) => tvMoney(v).replace('+', ''), ...mark });
    if (band) chart.createDiv({ cls: 'vk-note', text: m.turn ? bt(m.turn.side === 'low' ? 'Shaded: the last 30 minutes. Calls less puts was lowest at {a}, {b}.' : 'Shaded: the last 30 minutes. Calls less puts was highest at {a}, {b}.', { a: m.turn.clock, b: tvMoney(m.turn.v) }) : tx('Shaded: the last 30 minutes.') });
  };
  const numbers = (box) => {
    const sheet = box.createEl('table', { cls: 'vk-table' }), tr = sheet.createEl('thead').createEl('tr'), rows = sheet.createEl('tbody');
    for (const h of ['New York', 'Calls', 'Puts', 'Calls less puts', unit]) tr.createEl('th', { text: tx(h) });
    const px = d.drift.price || [];
    for (let t = m.end; t >= m.net[0][0]; t -= MONEY_SPAN) {
      const row = rows.createEl('tr');
      for (const v of [moneyClock(t), tvMoney(moneyAt(d.drift.call, t)[1]), tvMoney(moneyAt(d.drift.put, t)[1]), tvMoney(moneyAt(m.net, t)[1]), px.length ? Math.round(moneyAt(px, t)[1]).toLocaleString('en-US') : '—']) row.createEl('td', { text: v });
    }
  };
  const beside = tvMoneyBeside(m, br, since);
  tvExplain(view, root, {
    ask: tx('Is money behind the move?'), chip: { text: `${m.clock} New York` }, says: tx(m.says), facts: tvMoneyFacts(m, unit),
    plan: [m.means, beside.line].filter(Boolean).map((line) => tx(line)),
    proof: m.code !== 'early' ? tx('Part tested: over whole days money and price went together; half hours were not tested.') : '',
    changes: tvMoneyChanges(m, unit), draw,
    beside: beside.rows.map((x) => ({ label: tx(x.label), note: tx(x.note), fits: x.fits })),
    how: MONEY_HOW.map((line) => tx(line)), numbers,
  });
}

const MONEY_HOW = [
  'Each line adds up, minute by minute, what hurried buyers paid less what hurried sellers took. Rising: that side is being bought. Falling: it is being sold.',
  'Read the slope and where it turns, not which line is higher.',
  'Then look at price. Same way: the move has money behind it. Different ways: that gap is the useful part.',
  'Skip the first half hour, and give a lone jump little weight.',
  'It cannot tell a new position from one being closed. It describes today: in the lessons\' check of 500 sessions it said nothing about the next day.',
];
