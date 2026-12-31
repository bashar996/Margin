const { app, BrowserWindow, Menu, ipcMain, shell, nativeTheme, dialog, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const crypto = require('node:crypto');

const isMac = process.platform === 'darwin';
const DEV_URL = process.argv.includes('--dev') ? 'http://localhost:5183' : null;

// Window colours per theme, matching --paper / --ink2 in the renderer.
const CHROME = {
  Paper: { bg: '#F6F3EC', symbol: '#6E6860', dark: false },
  Night: { bg: '#1D1C1A', symbol: '#A8A195', dark: true },
};

// Development only: keep a test run away from the real data folder and the real keychain.
if (!app.isPackaged && process.env.MARGIN_DATA_DIR) {
  app.setPath('userData', path.resolve(process.env.MARGIN_DATA_DIR));
  app.commandLine.appendSwitch('use-mock-keychain');
}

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

// A copy of the journal beside the data folder ("Margin Copies/<date>"), made before a passphrase change.
// Holds the documents above only: no sync keys and no sign-in.
ipcMain.handle('store:copy', () => {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(dataDir() + ' Copies', stamp);
  fs.mkdirSync(target, { recursive: true, mode: 0o700 });
  let copied = 0;
  for (const d of DOCS) {
    const from = file(d + '.json');
    if (!fs.existsSync(from)) continue;
    const to = path.join(target, d + '.json');
    fs.copyFileSync(from, to);
    if (!fs.readFileSync(from).equals(fs.readFileSync(to))) throw new Error('The copy of ' + d + ' doesn’t match.');
    copied++;
  }
  if (!copied || !fs.existsSync(path.join(target, 'entries.json'))) throw new Error('There was nothing to copy.');
  return target;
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

// ---------- sync: Google sign-in and the encryption key ----------

const b64url = buf => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// Google doesn't allow sign-in inside embedded windows, so this uses the system browser with a
// loopback redirect and PKCE (Google's recommended flow for desktop apps) and returns Google's tokens.
ipcMain.handle('auth:google', async (_e, { clientId, clientSecret }) => {
  const verifier = b64url(crypto.randomBytes(32));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  const state = b64url(crypto.randomBytes(16));
  const server = http.createServer();
  await new Promise((res, rej) => server.listen(0, '127.0.0.1', res).on('error', rej));
  const redirect = `http://127.0.0.1:${server.address().port}`;
  const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  for (const [k, v] of Object.entries({
    client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: 'openid email profile',
    code_challenge: challenge, code_challenge_method: 'S256', state, prompt: 'select_account',
  })) auth.searchParams.set(k, v);

  try {
    const code = await new Promise((res, rej) => {
      const timer = setTimeout(() => rej(new Error('Sign-in timed out.')), 5 * 60 * 1000);
      server.on('request', (req, resp) => {
        const u = new URL(req.url, redirect);
        if (u.pathname !== '/') { resp.writeHead(404).end(); return; }
        const ok = u.searchParams.get('state') === state && u.searchParams.get('code');
        resp.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        resp.end(`<!doctype html><meta charset="utf-8"><title>Margin</title><body style="font:16px -apple-system,system-ui,sans-serif;background:#F6F3EC;color:#2A2724;display:grid;place-items:center;height:90vh"><p>${ok ? 'Signed in. You can close this tab and return to Margin.' : 'Sign-in was cancelled.'}</p>`);
        clearTimeout(timer);
        if (ok) res(u.searchParams.get('code')); else rej(new Error(u.searchParams.get('error') === 'access_denied' ? 'Sign-in was cancelled.' : 'Sign-in failed.'));
      });
      shell.openExternal(auth.toString());
    });
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirect, grant_type: 'authorization_code', code_verifier: verifier }),
    });
    const t = await r.json();
    if (!r.ok || !t.id_token) throw new Error(t.error_description || t.error || 'Google sign-in failed.');
    return { idToken: t.id_token, accessToken: t.access_token };
  } finally {
    server.close();
    const win = BrowserWindow.getAllWindows()[0];
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); app.focus({ steal: true }); }
  }
});

// The derived encryption key, kept per account and encrypted with the OS keychain. While a passphrase
// change waits for the server's answer, the new key is in a second file. The passphrase is never stored.
const keyFile = (uid, kind = '') => file('sync-key-' + uid.replace(/[^A-Za-z0-9_-]/g, '') + kind + '.bin');
function writeSecret(target, text) {
  fs.mkdirSync(dataDir(), { recursive: true });
  const tmp = target + '.tmp', fd = fs.openSync(tmp, 'w', 0o600);
  try { fs.writeFileSync(fd, safeStorage.encryptString(text)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, target);
  if (safeStorage.decryptString(fs.readFileSync(target)) !== text) throw new Error('The key couldn’t be saved.');
}
const readSecret = f => { try { return safeStorage.decryptString(fs.readFileSync(f)); } catch { return null; } };
ipcMain.handle('sync:getKey', (_e, uid) => readSecret(keyFile(uid)));
ipcMain.handle('sync:setKey', (_e, uid, key) => writeSecret(keyFile(uid), key));
ipcMain.handle('sync:clearKey', (_e, uid) => { fs.rmSync(keyFile(uid), { force: true }); });
ipcMain.handle('sync:getPending', (_e, uid) => { try { return JSON.parse(readSecret(keyFile(uid, '-next'))); } catch { return null; } });
ipcMain.handle('sync:setPending', (_e, uid, pending) => writeSecret(keyFile(uid, '-next'), JSON.stringify(pending)));
ipcMain.handle('sync:clearPending', (_e, uid) => { fs.rmSync(keyFile(uid, '-next'), { force: true }); });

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
        // The editor has its own undo history, so these go to the page instead of using the built-in roles.
        { label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: () => send('undo') },
        { label: 'Redo', accelerator: 'Shift+CmdOrCtrl+Z', click: () => send('redo') },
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
