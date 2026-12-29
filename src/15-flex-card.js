// ---------- share cards: the size they are drawn at, the files that can stand behind them, and how their numbers count up ----------

const CARD_W = 1200;
const CARD_H = 675;

// video files that can be a card's background (the card then moves, and can be saved as a short video)
const CARD_VIDEO_EXTS = ['mp4', 'webm', 'mov', 'm4v'];
const SEE_THROUGH = 'see-through';
// the backgrounds (see pictureFile) that may be a video as well as a picture
const MOVING_PICTURES = ['wallpaper', 'vision-card'];
/** Width and height of something drawable: a picture, or a video's frame. */
const sizeOf = (p) => ({ w: p.videoWidth || p.width, h: p.videoHeight || p.height });

// A card's numbers count up like a Framer spring counter: a critically damped spring, the hero number
// first and each statistic a beat later. COUNT_LENGTH is when the last one has settled.
const COUNT_STIFFNESS = 7;
const COUNT_STAGGER = 0.12;
const COUNT_LENGTH = 1.9;
/** The five counting numbers' progress (0 → 1) `t` seconds into the count. */
const countProgress = (t) => [0, 1, 2, 3, 4].map((i) => {
  const s = Math.max(0, t - i * COUNT_STAGGER);
  if (s <= 0) return 0;
  const p = 1 - (1 + COUNT_STIFFNESS * s) * Math.exp(-COUNT_STIFFNESS * s);
  return p > 0.9995 ? 1 : p;
});

/** What a YouTube address points at: { video } and / or { list } (a playlist); null when it is neither. */
function youtubeTarget(link) {
  const text = String(link || '');
  const video = (text.match(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/live\/|\/embed\/)([\w-]{11})/) || [])[1] || '';
  const list = (text.match(/[?&]list=([\w-]+)/) || [])[1] || '';
  return video || list ? { video, list } : null;
}
/** The address that plays it inside a frame. `extra`: more player settings, as a query string. */
function youtubeEmbed(target, extra) {
  // www.youtube.com/embed, the address Obsidian's own YouTube embeds use: the player refuses to start
  // ("video unavailable") when it is not told which page embeds it, and Obsidian supplies that for this address
  const base = target.video ? `https://www.youtube.com/embed/${target.video}` : 'https://www.youtube.com/embed/videoseries';
  const query = [target.list ? `list=${target.list}` : '', extra || ''].filter(Boolean).join('&');
  return query ? `${base}?${query}` : base;
}

