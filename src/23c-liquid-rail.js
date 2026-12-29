// ---------------------------------------------------------------------------
// The day rail, beside the Journal: today's date, the plan, a checklist you
// tick before trading, the session's P&L and rules kept, and the latest trades. Each section folds away.
// ---------------------------------------------------------------------------

const RAIL_CHECKLIST = ['Have you checked the higher timeframe?', 'Is this setup in your plan?', 'Stop and size set before entry?', 'Calm, not chasing the last trade?'];

/** The checklist items (yours, else the starter list) and which are ticked today. */
function railChecklist(settings, today) {
  const items = Array.isArray(settings.railChecklist) && settings.railChecklist.length ? settings.railChecklist : RAIL_CHECKLIST.map((x) => tx(x));
  const done = settings.railChecked && settings.railChecked.date === today ? settings.railChecked.done || [] : [];
  return { items, done: new Set(done.filter((i) => i < items.length)) };
}

/** Vision's pre-session ritual has its own list: is the trader and the day ready, not "is this setup good" (that is
 *  the per-trade list above, asked by the Trade Gate). */
const SESSION_CHECKLIST = ['Slept, eaten, clear head?', 'News and economic calendar checked?', 'Key levels marked from the higher timeframe?', 'Loss limit and max trades set for today?'];

/** The pre-session items (yours, else the starter list) and which are ticked today. */
function sessionChecklist(settings, today) {
  const items = Array.isArray(settings.sessionChecklist) && settings.sessionChecklist.length ? settings.sessionChecklist : SESSION_CHECKLIST.map((x) => tx(x));
  const done = settings.sessionChecked && settings.sessionChecked.date === today ? settings.sessionChecked.done || [] : [];
  return { items, done: new Set(done.filter((i) => i < items.length)) };
}

/** Edits a checklist, one item a line: the per-trade list (default) or, with kind 'session', the pre-session one. */
class ChecklistModal extends ThemedModal {
  constructor(app, plugin, onDone, kind = 'trade') {
    super(app);
    this.plugin = plugin;
    this.onDone = onDone;
    this.kind = kind;
  }
  onOpen() {
    const { contentEl } = this;
    const s = this.plugin.settings;
    const ses = this.kind === 'session';
    accentTitle(contentEl, 'h2', ses ? 'Session checklist' : 'Checklist', undefined, ses ? 'Session checklist' : 'Checklist');
    contentEl.createEl('p', { cls: 'tvj-muted', text: tx(ses ? 'One question a line. You tick them each day before the session starts.' : 'One question a line. You tick them each day before trading.') });
    const area = contentEl.createEl('textarea', { cls: 'tvj-rail-edit' });
    area.rows = 7;
    area.value = (ses ? sessionChecklist(s, '') : railChecklist(s, '')).items.join('\n');
    const bar = contentEl.createDiv({ cls: 'tvj-options' });
    bar.createEl('button', { text: tx('Reset') }).addEventListener('click', () => { area.value = (ses ? SESSION_CHECKLIST : RAIL_CHECKLIST).map((x) => tx(x)).join('\n'); });
    bar.createEl('button', { cls: 'mod-cta', text: tx('Save') }).addEventListener('click', async () => {
      const list = area.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12);
      if (ses) { s.sessionChecklist = list; s.sessionChecked = null; } else { s.railChecklist = list; s.railChecked = null; }
      await this.plugin.saveData(s);
      this.close();
      if (this.onDone) this.onDone();
    });
    window.setTimeout(() => area.focus(), 30);
  }
  onClose() { this.contentEl.empty(); }
}

