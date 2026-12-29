// ---------- which theme a card is drawn in, and which painter (31f) draws a certificate ----------

function activeVibe(data) {
  if (data && data.vibe) return data.vibe;
  if (typeof document !== 'undefined' && document.body && document.body.dataset) return document.body.dataset.tvjTheme || 'liquidMidnight';
  return 'liquidMidnight';
}

/** Draws the certificate on a context already scaled to W × H. data: { kind, name, account, firm, amount, date, id,
 *  skin ('light' for Day), showAccount (false leaves out the account's name and the number) }. */
function drawVisionCertificate(g, data, W, H) {
  g.save();
  g.clearRect(0, 0, W, H);
  g.vcFloor = vcFloor(W);
  (CERT_PAINTERS[activeVibe(data)] || CERT_PAINTERS.liquidMidnight)(g, certContent(data), data, W, H);
  g.restore();
}
