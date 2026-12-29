// ---------- review card: a day, week or month as one picture, built from the sections you tick ----------

/** ISO week number of a YYYY-MM-DD date. */
function isoWeek(date) {
  const d = dayAt(date);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const first = new Date(d.getFullYear(), 0, 4, 12);
  return 1 + Math.round(((d - first) / 86400000 - 3 + ((first.getDay() + 6) % 7)) / 7);
}

/** The trades a review card covers: the day itself, or the week / month the day is in. Oldest first. */
function reportTrades(trades, date, range) {
  const inRange = range === 'month' ? (t) => t.date.slice(0, 7) === date.slice(0, 7)
    : range === 'week' ? (t) => mondayOf(t.date) === mondayOf(date)
      : (t) => t.date === date;
  return trades.filter(inRange).sort(byTime);
}

/** "## Thesis / ## Notes / ## Review" of a trade note -> { thesis, notes, answers: [{ question, answer }] }. */
function noteSections(content) {
  const out = { thesis: '', notes: '', answers: [] };
  let current = '';
  const text = { Thesis: [], Notes: [] };
  for (const line of bodyLines(content)) {
    const heading = line.match(/^## (.+)$/);
    if (heading) { current = heading[1].trim(); continue; }
    if (current === 'Review') {
      const qa = line.match(/^- \*\*(.+?)\*\*\s*(.*)$/);
      if (qa) out.answers.push({ question: qa[1], answer: qa[2] });
    } else if (text[current]) text[current].push(line);
  }
  const clean = (lines) => typedText(lines.join('\n').trim().replace(/^_—_$/, ''));
  out.thesis = clean(text.Thesis);
  out.notes = clean(text.Notes);
  return out;
}

/** The "New trade" button; its form also has Import trades, so a platform's export can be brought in from anywhere. */
function newTradeButton(parent, app, plugin) {
  const button = parent.createEl('button', { text: 'New trade', cls: 'mod-cta' });
  button.addEventListener('click', () => new NewTradeModal(app, plugin).open());
  return button;
}

