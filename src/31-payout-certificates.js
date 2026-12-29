// ---------- payout certificates: one picture per payout or passed evaluation ----------

const CERT_W = 1500;
const CERT_H = 1075;

/** Every evaluation you passed, newest first, as certificates: { kind: 'pass', id, date, account, amount (the
 *  account's size), firm, pill, heading }. An account counts once it is marked passed (Advance does it). */
function passCertificates(accounts, accountInfo = {}) {
  const out = [];
  for (const name of accounts) {
    const info = accountInfo[name] || {};
    if (typeof info.passed !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(info.passed)) continue;
    const rules = info.rules || {};
    const size = Number(rules.size) > 0 ? Number(rules.size) : Number(info.start) > 0 ? Number(info.start) : 0;
    const firm = String(rules.firm || '').trim();
    out.push({ kind: 'pass', id: `P${info.passed.replace(/-/g, '')}${name.length}${Math.round(size)}`, date: info.passed, account: name, amount: size, firm,
      pill: [firm, size ? `${shortMoney(size)} EVALUATION` : 'EVALUATION'].filter(Boolean).join(' · ').toUpperCase(), heading: 'Evaluation passed certificate' });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.account.localeCompare(b.account));
}

/** Draws a certificate on `canvas` in Vision's one design (data: { kind, name, account, firm, amount, date, id }). */
function drawCertificate(canvas, data) {
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.setTransform(canvas.width / CERT_W, 0, 0, canvas.height / CERT_H, 0, 0);
  drawVisionCertificate(ctx, data, CERT_W, CERT_H);
  ctx.restore();
}

// Milestones of the total payout: a certificate opens for each once the payouts received add up to it.
const PAYOUT_MILESTONES = [1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];
const shortMoney = (n) => (n >= 1000000 ? `$${n / 1000000}M` : n >= 1000 ? `$${n / 1000}K` : `$${n}`);
/** The payouts received, added up in date order: { total, count, last, reached: { <milestone>: { date, total, count } } }. */
function payoutMilestones(payouts) {
  const list = [...(payouts || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  let total = 0, count = 0;
  const reached = {};
  for (const p of list) {
    total += payoutReceived(p);
    count++;
    for (const m of PAYOUT_MILESTONES) if (!reached[m] && total >= m) reached[m] = { date: p.date, total, count };
  }
  return { total, count, last: list.length ? list[list.length - 1].date : '', reached };
}

/** What `drawCertificate` needs for one payout or passed evaluation `p` (the Dashboard thumbnails and the dialog share
 *  it). `look` is certLook(settings): Night or Day, and whether the account shows. */
function certificateData(p, profileName, look = {}) {
  const amount = p.kind === 'pass' ? Number(p.amount) || 0 : payoutReceived(p);
  return { kind: p.kind || 'payout', firm: p.firm || '', name: profileName || 'Trader', account: p.account, amount, date: p.date, id: p.id, titleSub: p.titleSub, pill: p.pill, ...look };
}

/** A certificate's or a milestone's window, laid out as the share windows are (22h): the picture, then its choices and
 *  the two actions. On a phone the picture stays on top and the actions at the foot. */
function certWindow(contentEl, label) {
  const shell = contentEl.createDiv({ cls: 'tvj-vc-shell' });
  const stage = shell.createDiv({ cls: 'tvj-vc-stage' });
  const frame = stage.createDiv({ cls: 'tvj-vc-preview' });
  const canvas = frame.createEl('canvas', { cls: 'tvj-vc-canvas', attr: { role: 'img', 'aria-label': label } });
  const side = shell.createDiv({ cls: 'tvj-vc-side' });
  const controls = side.createDiv({ cls: 'tvj-vc-controls' });
  const actions = side.createDiv({ cls: 'tvj-options tvj-vc-actions' });
  return { canvas, controls, actions };
}

class CertificateModal extends ThemedModal {
  constructor(app, plugin, payout) {
    super(app);
    this.plugin = plugin;
    this.payout = payout;
    this.pass = payout.kind === 'pass';
  }
  onOpen() {
    this.modalEl.addClass('tvj-flex-modal', 'tvj-cert-modal', 'tvj-vc-modal', 'tvj-cert-wide');
    this.render();
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    const p = this.payout;
    accentTitle(contentEl, 'h2', p.heading || 'Payout certificate', undefined, 'first');
    const amount = this.pass ? Number(p.amount) || 0 : payoutReceived(p);
    contentEl.createEl('p', { cls: 'tvj-muted', text: `${money(amount)} · ${p.account}${p.firm ? ` · ${p.firm}` : ''} · ${p.date}` });
    const { canvas, controls, actions } = certWindow(contentEl, tx(p.heading || 'Payout certificate'));
    canvas.width = CERT_W;
    canvas.height = CERT_H;
    const settings = this.plugin.settings;
    const certData = () => certificateData(p, settings.profileName, certLook(settings));
    const draw = () => drawCertificate(canvas, certData());
    // copies and saves: drawn again at twice its size (the certificate scales itself to the canvas it is given)
    const sharp = () => {
      const sheet = document.createElement('canvas');
      sheet.width = CERT_W * SHARP_SCALE;
      sheet.height = CERT_H * SHARP_SCALE;
      drawCertificate(sheet, certData());
      return sheet;
    };
    // a tap on Card or Account draws the picture again in place
    this.vcLive = { apply: () => { this.changed = true; draw(); return true; } };
    vcCardRow(this, controls, 'cert');
    vcToggles(this, controls, 'Show', [['account', 'Account']]);
    draw();
    certFonts(this.plugin).then(draw);
    vkButton(actions, tx('Copy image'), () => copyCanvas(sharp(), 'Certificate copied to the clipboard.'), { kind: 'primary', cls: 'mod-cta' });
    vkButton(actions, tx('Save to certificates'), async () => { const file = await this.plugin.saveCertificate(sharp(), p); if (file) notify(`Saved: ${file.path}`); }, { kind: 'secondary' });
  }
  onClose() {
    this.contentEl.empty();
    // the Dashboard's small certificates follow the new choice, drawn again where they are: a redrawn page would send
    // its rows back to their start
    const doc = this.modalEl.ownerDocument;
    if (this.changed && doc) for (const thumb of doc.querySelectorAll('canvas.vk-ach-thumb')) if (thumb.vcDraw) thumb.vcDraw();
  }
}

/** The faces certificates and milestones are written in, awaited so none is drawn in a fallback. */
async function certFonts(plugin) {
  await vcFonts(plugin);
  try {
    await Promise.all(["200 100px 'TJ Inter'", "600 40px 'TJ Inter Tight'", "400 40px 'TJ Onest'", "600 40px 'TJ JetBrains Mono'", "400 20px 'TJ Geist Mono'"].map((face) => document.fonts.load(face)));
  } catch { /* fallbacks are drawn */ }
}

/** A payout milestone as a poster: this person's own colours, the amount big, the date it was reached. */
// Card styles: the pop colours of the Wrapped posters ('' = Pop), the colour scheme of one of Vision's themes, or a palette of their own.
// Cards alternate between the theme's card colour and its accent, so each style still pops.
const ACH_COLOURS = {
  lagoon: { label: 'Lagoon', bg: '#02090c', card: '#0b232a', text: '#e6f4f6', accent: '#3fc7e0' },
  dusk: { label: 'Dusk', bg: '#1b1730', card: '#2e2850', text: '#f3f0ff', accent: '#e0b0f5' },
  signal: { label: 'Signal', bg: '#090303', card: '#1d0b0a', text: '#fbf3f1', accent: '#ff5d4d' },
  sand: { label: 'Sand', bg: '#14100b', card: '#28201a', text: '#f6ecda', accent: '#f2ab35' },
  sky: { label: 'Sky', bg: '#c4def4', card: '#f4f9fe', text: '#0c2036', accent: '#1760b0' },
};
const ACH_STYLES = ['', 'liquidMonopo', 'liquidApplePro', 'liquidCursor', 'liquidTrueLab', 'liquidVisionPriority', ...Object.keys(ACH_COLOURS)];
const achStyleName = (key) => (key ? ({ liquidVisionPriority: 'Priority' }[key] || (ACH_COLOURS[key] || THEMES[key] || {}).label || key) : 'Pop');
/** A saved card style that is still in the list: a removed theme's colours by their own name now, else the theme that took its place. */
function achStyleOf(saved) {
  const id = String(saved || ''), own = id.replace(/^liquid/, '').toLowerCase();
  if (ACH_STYLES.includes(id)) return id;
  if (ACH_COLOURS[own]) return own;
  const to = themeIdOrFallback(id);
  return ACH_STYLES.includes(to) ? to : '';
}
function achLum(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return 0;
  const c = [0, 2, 4].map((k) => { const v = parseInt(m[1].slice(k, k + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function achPalette(art, name, idx, styleKey) {
  const t = styleKey ? ACH_COLOURS[styleKey] || THEMES[styleKey] : null;
  if (!t) return wrappedArtPalette(art || 'days', name || '', '', 0);
  if (idx % 2 === 0) return [t.card, t.text, t.accent];
  const contrast = (x) => (Math.max(achLum(x), achLum(t.accent)) + 0.05) / (Math.min(achLum(x), achLum(t.accent)) + 0.05);
  return [t.accent, contrast(t.bg) >= contrast(t.text) ? t.bg : t.text, t.card];
}

/** Sets the big label's font, smaller when it would run off the card: "$12.45K" is wider than the poster at its usual size. */
function mileFit(ctx, font, px, text, wide) {
  ctx.font = font(px);
  const w = ctx.measureText(text).width;
  if (w > wide) ctx.font = font(Math.floor((px * wide) / w));
}

function drawMilestoneCard(canvas, o) {
  const W = 1080, H = 1350, ctx = canvas.getContext('2d');
  canvas.width = W; canvas.height = H;
  const theme = mileTheme(o);
  if (theme) {
    ctx.save();
    ctx.vcFloor = vcFloor(W);
    MILE_PAINTERS[theme](ctx, mileContent(o), o, W, H);
    ctx.restore();
    return;
  }
  const lines = o.lines || [];
  // Canonical Vision milestone card — untouched
  const [bg, ink, ac] = achPalette(o.art, o.name, o.idx || 0, o.style);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * 0.75, H * 0.2, 0, W * 0.75, H * 0.2, W * 0.9);
  g.addColorStop(0, ac); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.45; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  ctx.fillStyle = ink; ctx.textBaseline = 'alphabetic';
  ctx.font = "400 30px 'TJ Geist Mono', monospace"; ctx.fillText(`${o.kicker}`, 80, 130);
  mileFit(ctx, (px) => `700 ${Math.round(px)}px 'TJ Inter Tight', 'TJ Inter', sans-serif`, o.label.length > 4 ? 250 : 330, o.label, W - 150); ctx.fillText(o.label, 70, 700);
  ctx.font = "500 46px 'TJ Inter', sans-serif"; ctx.fillText(o.date, 80, 790);
  // long lines take a second one rather than run off the card
  const wide = W - 160, flow = (font, text) => { ctx.font = font; return vcCuFlow(ctx, text, wide, wide, 2); };
  ctx.globalAlpha = 0.8;
  const small = "400 38px 'TJ Inter', sans-serif";
  lines.flatMap((l) => flow(small, l)).forEach((l, i) => ctx.fillText(l, 80, 880 + i * 56));
  ctx.globalAlpha = 1;
  const note = o.note ? flow("400 44px 'TJ Inter', sans-serif", o.note) : [];
  note.forEach((l, i) => ctx.fillText(l, 80, H - 190 - (note.length - 1 - i) * 54));
  const markW = drawBrand(ctx, 0, 0, 34, ink, { theme: brandThemeOf(o), measure: true });
  ctx.font = "400 30px 'TJ Geist Mono', monospace";
  ctx.fillText(vcClip(ctx, (o.name || '').toUpperCase(), wide - markW - 40), 80, H - 100);
  drawBrand(ctx, W - 80, H - 100, 34, ink, { theme: brandThemeOf(o), align: 'right' });
}

class MilestoneModal extends ThemedModal {
  /** `onStyle` runs after another card style is chosen, so the page behind can follow. */
  constructor(app, plugin, o, onStyle) { super(app); this.plugin = plugin; this.o = o; this.onStyle = onStyle; }
  onOpen() {
    this.modalEl.addClass('tvj-flex-modal', 'tvj-cert-modal', 'tvj-vc-modal');
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', tx('Share milestone'), undefined, 'first');
    const { canvas, controls, actions } = certWindow(contentEl, tx('Share milestone'));
    const settings = this.plugin.settings;
    // Night or Day belongs to the four themes' designs: the posters have their own colours
    const card = controls.createDiv();
    const draw = () => {
      card.toggleClass('tvj-off', !mileTheme(this.o));
      drawMilestoneCard(canvas, { ...this.o, settings, skin: vcLook(settings, 'mile').skin });
    };
    this.vcLive = { apply: () => { draw(); return true; } };
    vcCardRow(this, card, 'mile');
    const pick = controls.createEl('label', { cls: 'tvj-chart-row tvj-vc-row vk-ach-pick' });
    pick.createSpan({ cls: 'tvj-tf-label', text: tx('Card style') });
    const style = pick.createEl('select', { cls: 'dropdown', attr: { 'aria-label': tx('Card style') } });
    for (const key of ACH_STYLES) style.createEl('option', { text: tx(!key && mileTheme({}) ? 'This theme' : achStyleName(key)), value: key });
    style.value = this.o.style || '';
    style.addEventListener('change', async () => {
      this.o.style = this.plugin.settings.achStyle = style.value;
      draw();
      if (this.onStyle) this.onStyle();
      await this.plugin.saveData(this.plugin.settings);
    });
    draw();
    certFonts(this.plugin).then(draw);
    vkButton(actions, tx('Copy image'), () => copyCanvas(canvas, 'Milestone card copied to the clipboard.'), { kind: 'primary', cls: 'mod-cta' });
    vkButton(actions, tx('Save image'), async () => {
      const folder = normalizePath(`${this.plugin.settings.folder}/Certificates`);
      await this.plugin.ensureFolder(folder);
      let path = normalizePath(`${folder}/Milestone ${this.o.label}.png`);
      for (let k = 2; this.app.vault.getAbstractFileByPath(path); k++) path = normalizePath(`${folder}/Milestone ${this.o.label} ${k}.png`);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const file = await this.app.vault.createBinary(path, await blob.arrayBuffer());
      notify(`Saved: ${file.path}`);
    }, { kind: 'secondary' });
  }
  onClose() { this.contentEl.empty(); }
}
