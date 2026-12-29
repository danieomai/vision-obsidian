// ---------- how every explained TrueVision tab is laid out: one answer, what it means for the plan, what would change it, one picture ----------

/** Draws `page` into `root` and returns the card. Every string arrives ready to show:
 *  { ask, chip, says, facts, plan: [], proof, changes: [], draw(chartEl) | null, after(card) | null, folds: [{ title, open, fill(box) }],
 *    beside: [{ label, note, fits }], how: [], numbers(box) | null, cls }. A plan line may be { text, cls }. Folds are closed on
 *  arrival unless one says `open`. */
function tvExplain(view, root, page) {
  const card = vkCard(root, { label: page.ask, chip: page.chip, cls: `vk-tvb-hero vk-mn${page.cls ? ` ${page.cls}` : ''}` });
  card.createEl('h2', { cls: 'vk-tvb-headline', text: page.says });
  if (page.facts) card.createDiv({ cls: 'vk-mn-facts vk-tvb-fig', text: page.facts });

  // the words first, the picture under them (beside them where there is room)
  const plan = page.plan || [], changes = page.changes || [], split = card.createDiv({ cls: 'vk-mn-split' });
  if (plan.length || page.proof || changes.length) {
    const pair = split.createDiv({ cls: 'vk-mn-pair' });
    if (plan.length || page.proof) {
      const cell = pair.createDiv({ cls: 'vk-mn-cell' });
      vkLabel(cell, tx('For the plan'));
      for (const line of plan) cell.createDiv(typeof line === 'string' ? { text: line } : line);
      if (page.proof) cell.createDiv({ cls: 'vk-note', text: page.proof });
    }
    if (changes.length) {
      const cell = pair.createDiv({ cls: 'vk-mn-cell' });
      vkLabel(cell, tx('This changes if'));
      for (const line of changes) cell.createDiv({ cls: 'vk-tvb-fig', text: line });
    }
  }
  if (page.draw) page.draw(split.createDiv({ cls: 'vk-mn-chart' }));
  if (page.after) page.after(card);

  const fold = (title, open) => { const det = card.createEl('details', { cls: 'vk-tvb-numbers', attr: open ? { open: '' } : {} }); det.createEl('summary', { text: title }); return det.createDiv({ cls: 'vk-mn-fold' }); };
  if (page.beside && page.beside.length) {
    const box = fold(tx('Against the other answers'));
    for (const x of page.beside) {
      const row = box.createDiv({ cls: 'vk-tvb-ev' });
      vkLabel(row, x.label);
      row.createDiv({ text: x.note });
      row.createSpan({ cls: 'vk-tvb-tag', text: tx(x.fits === null ? 'Neutral' : x.fits ? 'Agrees' : 'Against') });
    }
  }
  for (const f of page.folds || []) f.fill(fold(f.title, f.open));
  if (page.how && page.how.length) {
    const list = fold(tx('How to read this')).createEl('ul');
    for (const line of page.how) list.createEl('li', { text: line });
  }
  if (page.numbers) page.numbers(view.numbers(card));
  return card;
}
