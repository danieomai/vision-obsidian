// ---------- TrueVision's Volatility tab: the reads of 18i, then the surface ----------

/** The near expiry's smile now against 09:35, when both readings carry it; else what each side gained, as dots. */
function tvBeliefPicture(view, chart, b, c, s) {
  const d = b.opt, near = (vol) => ((vol && vol.smile && vol.smile[s.expiry]) || []).filter(([k, v]) => v !== null && Math.abs(k / b.spot - 1) <= 0.06);
  const now = near(d.vol), then = near(d.open);
  if (now.length > 1 && then.length > 1) {
    view.lineChart(chart, [{ name: tx('Now'), cls: 'is-atm', pts: now }, { name: '09:35', cls: 'is-s2', pts: then }],
      { h: view.phone() ? 170 : 220, x: (v) => c.price(v), y: (v) => `${v}%`, vline: b.spot, vlabel: tx('Spot') });
    return;
  }
  const box = chart.createDiv();
  for (const [label, x] of [['Put side', s.put], ['At the money', s.atm], ['Call side', s.call]]) {
    const row = box.createDiv({ cls: 'vk-tvb-frow' });
    vkLabel(row.createDiv({ cls: 'vk-tvb-fname' }), tx(label));
    tvGauge(row, Math.max(-1, Math.min(1, x / 3)), 5, `${tx(label)} ${volSigned(x)}`); // three points fills a side
    row.createSpan({ cls: 'vk-tvb-fval', text: volSigned(x) });
  }
}

/** Implied volatility by expiry: ATM and the two 25-delta sides. */
function tvTermPicture(view, box, d) {
  view.lineChart(box, [
    { name: tx('25Δ put'), cls: 'is-put is-thin', pts: d.term.filter((t) => t.p25 !== null).map((t) => [t.dte, t.p25]) },
    { name: 'ATM', cls: 'is-atm', dots: true, pts: d.term.map((t) => [t.dte, t.iv]) },
    { name: tx('25Δ call'), cls: 'is-call is-thin', pts: d.term.filter((t) => t.c25 !== null).map((t) => [t.dte, t.c25]) },
  ], { x: (v) => `${Math.round(v)}${tx('d')}`, y: (v) => `${v}%` });
}

/** The near expiries' smiles over strikes. */
function tvSmilePicture(view, box, b, c) {
  const d = b.opt, near = (rows) => rows.filter(([k]) => !b.spot || Math.abs(k / b.spot - 1) <= 0.06);
  const ys = d.smile.flatMap((e) => near(e.rows).map((p) => p[1])).sort((a, z) => a - z);
  view.lineChart(box, d.smile.map((e, i) => ({ name: `${e.expiry.slice(5)} · ${e.dte}${tx('d')}`, cls: `is-s${i}`, dots: i === 0, pts: near(e.rows) })),
    { x: (v) => c.price(v), y: (v) => `${v}%`, vline: b.spot, vlabel: tx('Spot'), yMax: ys.length ? Math.ceil(ys[Math.floor(ys.length * 0.9)] * 1.15) : undefined });
  box.createDiv({ cls: 'vk-note', text: tx('A higher left side means traders pay more for downside cover. Far wings above the line are cut so the middle stays readable.') });
}

function tvTermSheet(box, d, c) {
  vkTable(box.createDiv({ cls: 'vk-tvo-scroll' }), [tx('Expiry'), '>DTE', '>ATM', `>${tx('25Δ put')}`, `>${tx('25Δ call')}`, `>${tx('Expected move')}`, `>${tx('Range')}`, '>RR', '>BF'],
    d.term.map((t) => [t.expiry, String(t.dte), `${t.iv}%`, t.p25 === null ? '—' : `${t.p25}%`, t.c25 === null ? '—' : `${t.c25}%`, t.em === null ? '—' : `±${c.pts(t.em)}`,
      t.low === null ? '—' : `${c.price(t.low)} – ${c.price(t.high)}`, t.rr === null ? '—' : String(t.rr), t.bf === null ? '—' : String(t.bf)]));
}

function tvVolPage(view, root, b, c) {
  const d = b.opt, br = tvBrief(b), v = tvVolRead(b, br), belief = tvBeliefRead(b, tvSinceOpen(d.vol, d.open));
  const strip = (d.ivRank && d.ivRank.rank !== null) || d.cm.length > 1;
  tvExplain(view, root, {
    ask: tx('Calm or stressed?'), chip: tvChipAt(b), cls: 'vk-mn-two',
    ...(v ? { ...tvReadPage(v), facts: tvVolFacts(v), changes: tvVolChanges(v) } : { says: tx(VOL_MISSING) }),
    draw: strip ? (chart) => view.volStrip(chart, d) : null,
    folds: d.term.length ? [{ title: tx('Across expiries'), fill: (box) => tvTermPicture(view, box, d) }] : [],
    how: VOL_HOW.map((line) => tx(line)),
    numbers: d.term.length ? (box) => tvTermSheet(box, d, c) : null,
  });
  tvExplain(view, root, {
    ask: tx('Do options believe the move?'), chip: tvChipAt(b), cls: 'vk-mn-two',
    ...tvReadPage(belief), facts: tvBeliefFacts(belief), changes: tvBeliefChanges(belief),
    draw: belief.since && b.spot ? (chart) => tvBeliefPicture(view, chart, b, c, belief.since) : null,
    folds: d.smile.length ? [{ title: tx('The smile'), fill: (box) => tvSmilePicture(view, box, b, c) }] : [],
  });

  const grid = tvSurfaceGrid(d.vol, d.vol && d.vol.spot);
  if (!grid) return;
  let host = root;
  if (view.phone()) { // a tall drawing: one tap down on a phone. It measures itself when the fold opens
    host = root.createEl('details', { cls: 'vk-tvb-numbers' });
    host.createEl('summary', { text: tx('The whole surface') });
  }
  view.surfaceCard(host, b, grid, c);
}
