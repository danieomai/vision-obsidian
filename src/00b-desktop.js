// ---------- Desktop only: the one place Vision reaches Node and Electron ----------
// Vision runs on phones too, so nothing else in src/ calls require(): each function here first asks Obsidian whether this
// is its desktop app, and gives null (or '') on a phone or tablet, where none of these exist. Nothing is loaded when the
// plugin starts, only when one of the desktop extras is used:
//   desktopFs, desktopTmp  the temporary files yt-dlp and ffmpeg write and read, and the export folder outside the vault
//   desktopSpawn           yt-dlp and ffmpeg, both installed by the user (a program and its arguments, never a shell)
//   desktopHttps           where an Instagram share link leads (Obsidian's requestUrl does not tell)
//   desktopElectron        the folder picker, showing a file in Finder, a picture of a card over a playing video, macOS's window
//                          buttons, and the browser name the YouTube pane gives

/** Node's file system, or null on a phone or tablet. */
const desktopFs = () => (Platform.isDesktopApp ? window.require('fs') : null);
/** The computer's folder for temporary files; '' on a phone or tablet. */
const desktopTmp = () => (Platform.isDesktopApp ? window.require('os').tmpdir() : '');
/** Node's https, or null on a phone or tablet. */
const desktopHttps = () => (Platform.isDesktopApp ? window.require('https') : null);
/** Starts a program with its arguments (no shell); null on a phone or tablet. */
const desktopSpawn = (program, args) => (Platform.isDesktopApp ? window.require('child_process').spawn(program, args, { windowsHide: true }) : null);
/** Electron, or null on a phone or tablet. */
const desktopElectron = () => (Platform.isDesktopApp ? window.require('electron') : null);
/** How this window names itself to websites, as plain Chrome (without Obsidian's and Electron's own names); '' where it cannot be read. */
function desktopBrowserName() {
  const electron = desktopElectron(), page = electron && electron.remote && electron.remote.getCurrentWebContents();
  return page ? page.getUserAgent().replace(/\s?(obsidian|Electron)\/[\d.]+/gi, '') : '';
}

/** A folder and the names under it as one path on this computer, with the computer's own separator (what Node's path.join does). */
function desktopPath(...parts) {
  const sep = Platform.isWin ? '\\' : '/';
  const path = parts.filter(Boolean).join(sep);
  return Platform.isWin ? path.replace(/\//g, sep).replace(/(.)\\+/g, '$1\\') : path.replace(/\/+/g, sep);
}
/** The file's own name at the end of a path on this computer (what Node's path.basename does). */
function desktopName(path) {
  return String(path || '').replace(Platform.isWin ? /[\\/]+$/ : /\/+$/, '').split(Platform.isWin ? /[\\/]/ : '/').pop();
}
