// Desktop shell for 就差一刀！: loads the same static game that lives in ../dist.
const { app, BrowserWindow, Menu, shell, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

// Keep saves stable no matter where the portable exe is started from.
app.setName('LastCut');

// Display preferences (full screen or windowed, and the windowed size) live next to the saves.
const settingsFile = () => path.join(app.getPath('userData'), 'display.json');
function readSettings() {
  try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch { return {}; }
}
function writeSettings(patch) {
  const next = { ...readSettings(), ...patch };
  try { fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(next)); } catch {}
}

function createWindow() {
  const saved = readSettings();
  const size = saved.size && saved.size.width >= 900 && saved.size.height >= 620 ? saved.size : { width: 1380, height: 860 };
  const win = new BrowserWindow({
    width: size.width,
    height: size.height,
    minWidth: 900,
    minHeight: 620,
    fullscreen: !!saved.fullscreen,
    title: '就差一刀！ · 砍价生活模拟器',
    backgroundColor: '#20261f',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => win.show());

  // isFullScreen() can lag behind these events on Windows, so trust the event itself.
  let full = !!saved.fullscreen;
  const report = on => { full = on; writeSettings({ fullscreen: on }); win.webContents.send('display:changed', on); };
  win.on('enter-full-screen', () => report(true));
  win.on('leave-full-screen', () => report(false));
  // Remember the windowed size only after the player finishes resizing a normal window.
  win.on('resized', () => {
    if (full || win.isFullScreen() || win.isMaximized()) return;
    const [width, height] = win.getSize();
    writeSettings({ size: { width, height } });
  });
  win.isGameFullScreen = () => full;

  // F11 toggles full screen; F12 opens developer tools for troubleshooting.
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isGameFullScreen()); event.preventDefault(); }
    if (input.key === 'F12') { win.webContents.toggleDevTools(); event.preventDefault(); }
  });
  // The game never needs to open other pages; send any link to the system browser.
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) { event.preventDefault(); shell.openExternal(url); }
  });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
}

ipcMain.on('display:get', event => {
  const win = BrowserWindow.fromWebContents(event.sender);
  event.returnValue = !!win && win.isGameFullScreen();
});
ipcMain.on('display:set', (event, on) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) win.setFullScreen(!!on);
});
ipcMain.on('app:quit', () => app.quit());

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
