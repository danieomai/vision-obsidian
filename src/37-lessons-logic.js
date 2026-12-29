// ---------- lessons: study notes drawn in Excalidraw ----------
//
// <folder>/Lessons holds them as ordinary folders and notes, so they stay usable without the plugin:
//   a folder in it            = a subject (the big heading)
//   a folder inside a subject = a chapter (the small heading)
//   a note anywhere in there  = a lesson, drawn in Excalidraw
// Each lesson carries a study mark: to learn, learning or learned.

const LESSON_MARKS = [
  { key: '', label: 'To learn', glyph: '' },
  { key: 'learning', label: 'Learning', glyph: '◐' },
  { key: 'learned', label: 'Learned', glyph: '✓' },
];

class LessonsView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.filter = 'all';
  }
  getViewType() { return LESSONS_VIEW_TYPE; }
  getDisplayText() { return tx('Study'); }
  getIcon() { return 'graduation-cap'; }

  async onOpen() {
    this.register(keepLocalized(this.contentEl));
    playEnter(this.contentEl);
    this.render();
    let timer = null;
    const refresh = (file) => {
      if (file && file.path && !file.path.startsWith(this.root())) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => softRender(this), 250); // in place: the scroll holds and the entrance does not play again
    };
    for (const event of ['create', 'delete', 'rename']) this.registerEvent(this.app.vault.on(event, refresh));
  }

  root() {
    return normalizePath(`${this.plugin.settings.folder}/Lessons`);
  }

  /** Every note in a folder and below it, by name. */
  notesIn(folder, deep) {
    const out = [];
    for (const child of folder.children) {
      if (child instanceof TFile && (child.extension === 'md' || child.extension === 'excalidraw')) out.push(child);
      else if (deep && child instanceof TFolder) out.push(...this.notesIn(child, true));
    }
    return out.sort((a, b) => a.basename.localeCompare(b.basename, undefined, { numeric: true }));
  }

  /** The Lessons folder as { loose, subjects: [{ folder, lessons, chapters: [{ folder, lessons }] }] }. */
  scan() {
    const root = this.app.vault.getAbstractFileByPath(this.root());
    if (!(root instanceof TFolder)) return { loose: [], subjects: [] };
    const folders = (parent) => parent.children.filter((x) => x instanceof TFolder).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    return {
      loose: this.notesIn(root, false),
      subjects: folders(root).map((folder) => ({ folder, lessons: this.notesIn(folder, false), chapters: folders(folder).map((chapter) => ({ folder: chapter, lessons: this.notesIn(chapter, true) })) })),
    };
  }

  markOf(file) {
    const key = (this.plugin.settings.lessonStatus || {})[file.path] || '';
    return LESSON_MARKS.find((m) => m.key === key) || LESSON_MARKS[0];
  }

  async setMark(file, key) {
    const marks = { ...(this.plugin.settings.lessonStatus || {}) };
    if (key) marks[file.path] = key; else delete marks[file.path];
    this.plugin.settings.lessonStatus = marks;
    await this.plugin.saveData(this.plugin.settings);
  }

  /** A lesson's name without the ".excalidraw" Excalidraw adds to its notes. */
  nameOf(file) {
    return file.basename.replace(/\.excalidraw$/i, '');
  }

  async addFolder(parent, title) {
    new TextPromptModal(this.app, title, '', async (name) => {
      const path = normalizePath(`${parent}/${safeName(name)}`);
      if (this.app.vault.getAbstractFileByPath(path)) { notify('There is already one with that name.'); return; }
      await this.plugin.ensureFolder(path);
      this.render();
    }).open();
  }

  async startStudy(kind) {
    this.plugin.settings.studyStartedAt = Date.now();
    await this.plugin.saveData(this.plugin.settings);
    rerender(this, kind);
  }

  /** Ends the session: its minutes go to the days it ran on (a session under a minute counts as nothing). */
  async stopStudy(kind) {
    const settings = this.plugin.settings;
    const now = Date.now();
    const byDay = studyMinutesByDay(Number(settings.studyStartedAt) || now, now);
    delete settings.studyStartedAt;
    const minutes = sum(Object.values(byDay));
    if (minutes > 0) {
      const log = { ...(settings.studyLog || {}) };
      for (const [day, n] of Object.entries(byDay)) log[day] = (Number(log[day]) || 0) + n;
      settings.studyLog = log;
      notify(`${tx('Studied')} ${minutes} ${LANG === 'vi' ? 'phút' : 'min'}`);
    }
    await this.plugin.saveData(settings);
    rerender(this, kind);
  }

  /** A lesson from a YouTube video: a note named after the video, the video embedded at the top and room for notes,
   *  marked as in progress and opened beside you, with the study timer started. */
  async addVideoLesson(link) {
    const target = youtubeTarget(link);
    if (!target || !target.video) { notify('That is not a YouTube video link.'); return; }
    const watch = `https://www.youtube.com/watch?v=${target.video}`;
    let title = target.video;
    try {
      const res = await requestUrl({ url: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watch)}` });
      if (res && res.json && res.json.title) title = String(res.json.title);
    } catch { /* offline: the video's id names the lesson */ }
    const folder = this.root();
    await this.plugin.ensureFolder(folder);
    let path = normalizePath(`${folder}/${safeName(title).slice(0, 90)}.md`);
    for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${folder}/${safeName(title).slice(0, 86)} ${n}.md`);
    const file = await this.app.vault.create(path, `---\nsource: ${watch}\n---\n\n![](${watch})\n\n## Notes\n\n`);
    await this.setMark(file, 'learning');
    if (!this.plugin.settings.studyStartedAt) this.plugin.settings.studyStartedAt = Date.now();
    await this.plugin.saveData(this.plugin.settings);
    rerender(this);
    await this.plugin.openInSide(file);
  }

  addLesson(folder) {
    const ea = window.ExcalidrawAutomate;
    if (!ea) { notify('The Excalidraw plugin is needed for lessons — install and enable it first.'); return; }
    new TextPromptModal(this.app, 'Name of the lesson', '', async (name) => {
      await this.plugin.ensureFolder(folder);
      ea.reset();
      const path = await ea.create({ filename: safeName(name), foldername: folder, silent: true });
      const file = path && this.app.vault.getAbstractFileByPath(path);
      this.render();
      if (file instanceof TFile) await this.plugin.openInSide(file);
    }).open();
  }

  rename(item, title) {
    const lesson = item instanceof TFile;
    new TextPromptModal(this.app, title, lesson ? this.nameOf(item) : item.name, async (name) => {
      const tail = lesson ? item.name.slice(this.nameOf(item).length) : ''; // ".excalidraw.md" stays as it is
      const path = normalizePath(`${item.parent.path}/${safeName(name)}${tail}`);
      if (path === item.path) return;
      if (this.app.vault.getAbstractFileByPath(path)) { notify('There is already one with that name.'); return; }
      await this.app.fileManager.renameFile(item, path);
    }).open();
  }

  async remove(item, question) {
    if (!(await labAsk(question, { yes: labSay('Delete', 'Xoá') }))) return;
    await toTrash(this.app, item); // to the computer's bin, where it can be taken back
  }

  render() {
    const root = this.contentEl;
    const scrolled = root.scrollTop;
    root.empty();
    root.addClass('tvj-dashboard');
    const head = root.createDiv({ cls: 'tvj-head' });
    this.plugin.renderNav(head, LESSONS_VIEW_TYPE);
    // courses down the left, the day's line, the week, your level and your notes
    root.addClass('tvj-lq-room');
    this.renderRoom(root);
    root.scrollTop = scrolled;
  }
}

class TextPromptModal extends ThemedModal {
  constructor(app, title, initial, onSubmit) {
    super(app);
    this.title = title;
    this.value = initial || '';
    this.onSubmit = onSubmit;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', this.title, undefined, 'last');
    const input = contentEl.createEl('input', { type: 'text', cls: 'tvj-prompt', value: this.value });
    const submit = () => {
      const v = input.value.trim();
      if (!v) return;
      this.close();
      this.onSubmit(v);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    const foot = contentEl.createDiv({ cls: 'tvj-options' });
    foot.createEl('button', { text: tx('Cancel') }).addEventListener('click', () => this.close());
    foot.createEl('button', { text: tx('Save'), cls: 'mod-cta' }).addEventListener('click', submit);
    window.setTimeout(() => { input.focus(); input.select(); }, 0);
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** A sketch board for decision logic: a nested bullet list in a note, drawn as a left-to-right tree. */
class LogicView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.current = plugin.pendingLogic || null; // file path, or 'builtin:loss' / 'builtin:win' / 'builtin:rank'
  }
  getViewType() { return LOGIC_VIEW_TYPE; }
  getDisplayText() { return tx('Strategy'); }
  getIcon() { return 'git-fork'; }

  async onOpen() {
    this.register(keepLocalized(this.contentEl));
    playEnter(this.contentEl);
    await this.render();
  }

  logicFiles() {
    const folder = `${normalizePath(`${this.plugin.settings.folder}/Logic`)}/`;
    return this.app.vault.getMarkdownFiles().filter((f) => f.path.startsWith(folder)).sort((a, b) => a.basename.localeCompare(b.basename));
  }

  async render() {
    const root = this.contentEl;
    root.empty();
    root.addClass('tvj-dashboard');
    const files = this.logicFiles();
    if (!this.current) this.current = files.length ? files[0].path : 'builtin:loss';
    const file = files.find((f) => f.path === this.current);
    if (!file && !this.current.startsWith('builtin:')) this.current = files.length ? files[0].path : 'builtin:loss';

    const head = root.createDiv({ cls: 'tvj-head' });
    this.plugin.renderNav(head, LOGIC_VIEW_TYPE);
    root.addClass('tvj-lq-page');
    await this.renderLiquid(root, files, files.find((f) => f.path === this.current));
  }

  async onClose() {
    this.contentEl.empty();
  }
}

/** Only http(s) links are handed to yt-dlp. */
function isVideoUrl(text) {
  try { return /^https?:$/.test(new URL(text).protocol); } catch { return false; }
}

/** The yt-dlp arguments for one video saved into `dir` (as `name`, a yt-dlp file name pattern); the last line it
 *  prints is the saved file's path. The sharpest picture there is wins (4K where the video has it); at the same
 *  size H.264 with AAC, which every player reads. File names are kept ASCII (--restrict-filenames) so that the
 *  printed path reads correctly whatever the Windows codepage. */
function ytArgs(url, dir, format, name) {
  return ['-P', dir, '-o', name || '%(title).60s-%(id)s.%(ext)s', '-f', format, '-S', 'res,vcodec:h264,acodec:aac', '--merge-output-format', 'mp4',
    '--restrict-filenames', '--no-playlist', '--print', 'after_move:filepath', '--', url]; // "--": a link can never be read as an option
}

/** What to say when a background link is neither YouTube's nor TikTok's: nothing more on a computer, where the
 *  download was tried and said why it failed (Instagram and the other sites go through yt-dlp); elsewhere, that
 *  only those two work there. */
function notOnYouTube(app, link) {
  if (canRunTools(app) && isVideoUrl(String(link || '').trim())) return;
  notify(isVideoUrl(String(link || '').trim()) ? 'Only YouTube and TikTok links work here: videos from other sites (Instagram…) need yt-dlp, on a computer.' : 'That is not a YouTube video link.');
}

/** Whether command-line tools (yt-dlp, ffmpeg) can be run here: Obsidian on a computer, not on a phone. */
function canRunTools(app) {
  return Platform.isDesktopApp === true && typeof app.vault.adapter.getFullPath === 'function';
}

/** A PATH for running tools on a Mac or Linux: the given one, then where Homebrew and pip put programs. */
function toolPath(path, home) {
  return [path, '/opt/homebrew/bin', '/usr/local/bin', home && `${home}/.local/bin`].filter(Boolean).join(':');
}

/** The same for Windows: where winget, Scoop and the README's no-winget install put the tools, so they are found
 *  without editing PATH or restarting Windows (`env` holds LOCALAPPDATA and USERPROFILE). */
function windowsToolPath(path, env) {
  const local = env.LOCALAPPDATA, user = env.USERPROFILE;
  return [path, local && `${local}\\yt-dlp`, local && `${local}\\Microsoft\\WinGet\\Links`, user && `${user}\\scoop\\shims`].filter(Boolean).join(';');
}

/** Resolves a bare CLI binary name (`yt-dlp`, `ffmpeg`) against standard desktop install folders cleanly. */
function resolveToolBinary(binary) {
  const b = String(binary || '').trim();
  if (!b || /[\\/]/.test(b) || !Platform.isDesktopApp || Platform.isWin) return b;
  try {
    const fs = desktopFs();
    for (const dir of ['/opt/homebrew/bin', '/usr/local/bin']) {
      const candidate = `${dir}/${b}`;
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch { /* fall back to bare name on PATH */ }
  return b;
}

/** Runs a command-line tool; resolves to { ok, out, err, missing } (`missing`: there is no such program).
 *  `told(text)` gets what it writes about its progress as it goes. */
function runTool(binary, args, told) {
  return new Promise((resolve) => {
    const proc = desktopSpawn(resolveToolBinary(binary), args);
    if (!proc) { resolve({ ok: false, missing: true, out: '', err: '' }); return; } // a phone: there are no such programs
    let out = '', err = '';
    proc.stdout.on('data', (d) => { out += d; });
    proc.stderr.on('data', (d) => { err = (err + d).slice(-4000); if (told) told(String(d)); });
    proc.on('error', (e) => resolve({ ok: false, missing: e.code === 'ENOENT', out, err: e.message }));
    proc.on('close', (code) => resolve({ ok: code === 0, out, err }));
  });
}

/** The size a card is rendered at over a video of sw x sh: the card's shape cut from the video's middle, as sharp
 *  as the video itself (4K stays 4K) and never smaller than 1920 x 1080. Even numbers, as video encoders ask. */
function renderSize(sw, sh, cw = CARD_W, ch = CARD_H) {
  const wide = sw * ch >= sh * cw;
  const even = (v) => Math.round(v / 2) * 2;
  // the video's own size, but the card's short side at least 1080
  const h = Math.max(ch > cw ? 1080 * ch / cw : 1080, wide ? sh : sw * ch / cw);
  return [even(h * cw / ch), even(h)];
}

/** Whether what ffmpeg says about a file (`ffmpeg -i file`) names an H.265 picture. */
function isH265(report) {
  return /Video: (hevc|h265)/i.test(String(report));
}

/** The ffmpeg arguments that write `source` again as H.264 with AAC sound, at the same size. */
function h264Args(source, out) {
  return ['-y', '-i', source, '-c:v', 'libx264', '-crf', '21', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out];
}

/** The ffmpeg arguments that lay the see-through card picture `sheet` (w x h) over the video file `source` and
 *  write `out`: the whole video with its own sound, nothing recorded from the screen. With `rate`, `sheet` is a
 *  numbered run of pictures (the numbers counting up) played at that many a second; the last one stays on.
 *  Optional `opts`: `{ crop: { sx, sy, cw, ch }, start, duration }` for frame cropping and time trimming. */
function ffmpegArgs(source, sheet, out, w, h, rate, opts = {}) {
  const c = opts && opts.crop;
  const trimIn = opts && Number.isFinite(opts.start) && opts.start > 0.01 ? ['-ss', Number(opts.start).toFixed(3)] : [];
  const trimOut = opts && Number.isFinite(opts.duration) && opts.duration > 0 ? ['-t', Number(opts.duration).toFixed(3)] : [];
  const baseFilter = c && c.cw > 0 && c.ch > 0
    ? `[0:v]crop=${c.cw}:${c.ch}:${c.sx}:${c.sy},scale=${w}:${h}:flags=lanczos[v]`
    : `[0:v]scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}[v]`;
  return ['-y', ...trimIn, '-i', source, ...(rate ? ['-framerate', String(rate)] : []), '-i', sheet,
    '-filter_complex', `${baseFilter};[v][1:v]overlay=format=auto[o]`,
    '-map', '[o]', '-map', '0:a?', ...trimOut, '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', out];
}

class VideoModal extends ThemedModal {
  constructor(app, plugin, initial) {
    super(app);
    this.plugin = plugin;
    this.initial = initial;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Download video (TikTok / YouTube)', undefined, 'video');
    let url = this.initial;
    const go = () => { this.close(); this.plugin.downloadVideo(url.trim()); };
    new Setting(contentEl).setName(tx('Link')).addText((c) => {
      c.setValue(url).onChange((v) => { url = v; });
      c.inputEl.addClass('tvj-input-wide');
      c.inputEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    });
    new Setting(contentEl).addButton((b) => b.setButtonText(tx('Download')).setCta().onClick(go));
  }
  onClose() {
    this.contentEl.empty();
  }
}

