const { app, BrowserWindow, Menu, ipcMain, shell, nativeTheme, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const isMac = process.platform === 'darwin';
const DEV_URL = process.argv.includes('--dev') ? 'http://localhost:5183' : null;

// Window colours per theme, matching --paper / --ink2 in the renderer.
const CHROME = {
  Paper: { bg: '#F6F3EC', symbol: '#6E6860', dark: false },
  Night: { bg: '#1D1C1A', symbol: '#A8A195', dark: true },
};

// ---------- storage: one JSON file per document in the user data folder ----------

const dataDir = () => app.getPath('userData');
const file = name => path.join(dataDir(), name);

function readJson(name) {
  try { return JSON.parse(fs.readFileSync(file(name), 'utf8')); } catch { return null; }
}
function writeJson(name, value) {
  fs.mkdirSync(dataDir(), { recursive: true });
  const target = file(name), tmp = target + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, target);
}

// entries, settings, version history, days written, and one-off flags (e.g. which sample entries were added).
const DOCS = ['entries', 'settings', 'history', 'days', 'meta'];
const checkDoc = name => { if (!DOCS.includes(name)) throw new Error('Unknown document: ' + name); };

ipcMain.handle('store:load', () => Object.fromEntries(DOCS.map(d => [d, readJson(d + '.json')])));
ipcMain.handle('store:save', (e, name, value) => {
  checkDoc(name);
  writeJson(name + '.json', value);
  if (name === 'settings') applyChrome(BrowserWindow.fromWebContents(e.sender), value.theme);
});
ipcMain.on('store:saveSync', (e, name, value) => {
  try { checkDoc(name); writeJson(name + '.json', value); } catch {}
  e.returnValue = true;
});

// ---------- export ----------

async function askSavePath(sender, name, filters) {
  const win = BrowserWindow.fromWebContents(sender);
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), name), filters });
  return r.canceled ? null : r.filePath;
}

ipcMain.handle('export:markdown', async (e, name, text) => {
  const target = await askSavePath(e.sender, name, [{ name: 'Markdown', extensions: ['md'] }]);
  if (target) fs.writeFileSync(target, text);
  return !!target;
});

// Renders a standalone HTML page in a hidden window and saves it as a real PDF.
ipcMain.handle('export:pdf', async (e, name, html) => {
  const tmp = path.join(app.getPath('temp'), 'margin-export-' + Date.now() + '.html');
  fs.writeFileSync(tmp, html);
  const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } });
  try {
    await pw.loadFile(tmp);
    await pw.webContents.executeJavaScript('document.fonts.ready.then(() => true)');
    const pdf = await pw.webContents.printToPDF({ pageSize: 'A4', preferCSSPageSize: true, printBackground: true });
    const target = await askSavePath(e.sender, name, [{ name: 'PDF', extensions: ['pdf'] }]);
    if (target) fs.writeFileSync(target, pdf);
    return !!target;
  } finally {
    pw.destroy();
    fs.rmSync(tmp, { force: true });
  }
});

// ---------- window ----------

function applyChrome(win, theme) {
  const c = CHROME[theme] || CHROME.Paper;
  nativeTheme.themeSource = c.dark ? 'dark' : 'light';
  if (!win || win.isDestroyed()) return;
  win.setBackgroundColor(c.bg);
  if (!isMac && win.setTitleBarOverlay) {
    try { win.setTitleBarOverlay({ color: c.bg, symbolColor: c.symbol, height: 52 }); } catch {}
  }
}

function createWindow() {
  const theme = (readJson('settings.json') || {}).theme;
  const c = CHROME[theme] || CHROME.Paper;
  nativeTheme.themeSource = c.dark ? 'dark' : 'light';

  const win = new BrowserWindow({
    width: 1240,
    height: 780,
    minWidth: 820,
    minHeight: 540,
    title: 'Margin',
    show: false,
    backgroundColor: c.bg,
    titleBarStyle: 'hidden',
    ...(isMac
      ? { trafficLightPosition: { x: 18, y: 20 } }
      : { titleBarOverlay: { color: c.bg, symbolColor: c.symbol, height: 52 } }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  win.once('ready-to-show', () => win.show());

  // Links (⌘-click in the editor) open in the default browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) {
      e.preventDefault();
      if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
    }
  });

  if (DEV_URL) win.loadURL(DEV_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  return win;
}

// ---------- menu ----------

function send(cmd) {
  const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  if (win) win.webContents.send('menu', cmd);
}

function buildMenu() {
  const template = [
    ...(isMac ? [{
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { label: 'Settings…', accelerator: 'Cmd+,', click: () => send('settings') },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Entry', accelerator: 'CmdOrCtrl+N', click: () => send('new') },
        { label: 'Quick Switcher…', accelerator: 'CmdOrCtrl+P', click: () => send('switcher') },
        ...(isMac ? [] : [{ label: 'Settings…', accelerator: 'Ctrl+,', click: () => send('settings') }]),
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' }, { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'pasteAndMatchStyle' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { label: 'Focus Mode', accelerator: 'CmdOrCtrl+.', click: () => send('focus') },
        { type: 'separator' },
        { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }]),
      ],
    },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  buildMenu();
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});

app.on('window-all-closed', () => { if (!isMac) app.quit(); });
