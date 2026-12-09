'use strict';
const { app, BrowserWindow, ipcMain, nativeTheme, Menu, Tray, nativeImage, safeStorage, shell, net, screen, dialog, clipboard } = require('electron');
const path = require('node:path');
const { Engine } = require('./core/engine');

let win = null;
let engine = null;

// ویندوز: اجرای اجباری با دسترسی ادمین (کاربر لازم نیست «Run as administrator» را بزند)
function isElevated() { try { require('node:child_process').execFileSync('fltmc.exe', [], { stdio: 'ignore', windowsHide: true, timeout: 5000 }); return true; } catch { return false; } }
let relaunching = false;
if (process.platform === 'win32' && app.isPackaged && !process.argv.includes('--elevated') && !isElevated()) {
  try {
    const q = (x) => "'" + String(x).replace(/'/g, "''") + "'";
    require('node:child_process').spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', `Start-Process -FilePath ${q(process.execPath)} -ArgumentList '--elevated' -Verb RunAs`], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    relaunching = true;
  } catch { /* بدون ارتقا ادامه می‌دهیم */ }
}
if (relaunching) app.exit(0);
else if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

function binDir() {
  return app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'bin', process.platform === 'win32' ? 'win' : 'linux');
}

function createWindow() {
  const wa = screen.getPrimaryDisplay().workArea;
  win = new BrowserWindow({
    width: 460,
    height: wa.height,
    x: wa.x + Math.round((wa.width - 460) / 2),
    y: wa.y,
    minWidth: 400,
    minHeight: 640,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: 'Iwana VPN',
    icon: path.join(__dirname, '..', 'assets', process.platform === 'win32' ? 'icon.ico' : 'logo.png'),
    backgroundColor: '#070520',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.webContents.on('context-menu', (e, p) => { if (!p.isEditable) e.preventDefault(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  global.__iwana = { win, engine };
}

let tray = null;
const cname = (cc) => { try { return new Intl.DisplayNames(['fa'], { type: 'region' }).of(cc) || cc; } catch { return cc; } };
function buildTray() {
  if (!tray || !engine) return;
  const st = engine.state, on = st.phase === 'connected', busy = st.phase === 'connecting' || st.phase === 'disconnecting';
  const items = [
    { label: 'Iwana VPN', enabled: false },
    { label: on ? 'وضعیت: متصل' : st.phase === 'connecting' ? 'وضعیت: در حال اتصال…' : 'وضعیت: قطع', enabled: false },
  ];
  if (on && st.region) items.push({ label: 'کشور: ' + cname(st.region), enabled: false });
  if (on && st.ip) items.push({ label: 'IP: ' + st.ip, enabled: false });
  items.push({ type: 'separator' });
  items.push(on || busy ? { label: 'قطع اتصال', click: () => engine.disconnect().catch(() => {}) } : { label: 'اتصال', click: () => engine.connect(engine.settings.group).catch(() => {}) });
  items.push({ label: 'نمایش برنامه', click: () => { if (win) { win.show(); win.focus(); } } });
  items.push({ label: 'خروج', click: () => app.quit() });
  tray.setToolTip('Iwana VPN — ' + (on ? 'متصل' + (st.region ? ' · ' + cname(st.region) : '') : 'قطع'));
  tray.setContextMenu(Menu.buildFromTemplate(items));
}
function createTray() {
  try {
    const img = nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'logo.png')).resize({ width: 16, height: 16 });
    tray = new Tray(img);
    tray.on('click', () => { buildTray(); tray.popUpContextMenu(); });
    tray.on('double-click', () => { if (win) { win.show(); win.focus(); } });
    buildTray();
    engine.on('status', buildTray);
  } catch { tray = null; }
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function registerIpc() {
  const safe = (fn) => async (_e, ...a) => {
    try {
      return { ok: true, data: await fn(...a) };
    } catch (e) {
      return { ok: false, error: e.code || 'internal_error', detail: e.detail };
    }
  };
  ipcMain.handle('iwana:state', safe(() => engine.snapshot()));
  ipcMain.handle('iwana:refresh', safe(() => engine.refreshSub()));
  ipcMain.handle('iwana:connect', safe((id) => engine.connect(typeof id === 'string' ? id.slice(0, 40) : null)));
  ipcMain.handle('iwana:disconnect', safe(() => engine.disconnect()));
  ipcMain.handle(
    'iwana:set-settings',
    safe((patch) => {
      return engine.setSettings(patch && typeof patch === 'object' ? patch : {});
    })
  );
  ipcMain.handle('iwana:open-link', async (_e, url) => {
    if (typeof url === 'string' && engine.account.allowedLinks().has(url) && /^(https|tg):\/\//.test(url)) { await shell.openExternal(url); return { ok: true }; }
    return { ok: false };
  });
  ipcMain.handle('iwana:pick-apps', async () => {
    const lin = process.platform === 'linux';
    // لینوکس: برنامه‌ها فایل اجرایی بدون پسوندند (/usr/bin و ...)؛ ویندوز: فقط exe
    const r = await dialog.showOpenDialog(win, lin
      ? { title: 'انتخاب برنامه', defaultPath: '/usr/bin', properties: ['openFile', 'multiSelections', 'showHiddenFiles'] }
      : { title: 'انتخاب برنامه', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Programs', extensions: ['exe'] }] });
    return { ok: true, data: r.canceled ? [] : r.filePaths.map((p) => path.basename(p)) };
  });
  const safeD = (fn) => async (_e, ...a) => { try { return { ok: true, data: await fn(...a) }; } catch (e) { return { ok: false, error: e.code || 'internal_error', detail: e.detail || (e.code ? undefined : String(e && e.message || e).slice(0, 160)) }; } };
  ipcMain.handle('iwana:add-clip', safeD(async () => engine.addClipboard(String(await clipboard.readText()).slice(0, 500000))));
  ipcMain.handle('iwana:add-sub', safeD((url, name) => engine.addSub(String(url || ''), String(name || ''))));
  ipcMain.handle('iwana:custom-list', safeD(() => engine.custom.list()));
  ipcMain.handle('iwana:custom-remove', safeD((id) => engine.removeCustom(String(id))));
  ipcMain.handle('iwana:cores-update', safeD((w) => engine.updateCores(['xray', 'masterdns', 'singbox', 'stormdns', 'cottendns'].includes(w) ? w : 'all')));
  ipcMain.handle('iwana:app-check', safeD(() => engine.checkAppUpdate()));
  ipcMain.handle('iwana:app-download', safeD(async () => { const r = await engine.downloadAppUpdate(); shell.showItemInFolder(r.path); return { name: path.basename(r.path), verified: r.verified }; }));
  ipcMain.handle('iwana:open-support', async () => { await shell.openExternal('https://iwanian.github.io/support.html'); return { ok: true }; });
  ipcMain.handle('iwana:open-release', async (_e, url) => { if (typeof url === 'string' && /^https:\/\/github\.com\/Iwanian\/Iwana-VPN\//.test(url)) { await shell.openExternal(url); return { ok: true }; } return { ok: false }; });
  ipcMain.handle('iwana:cores-reset', safeD(() => engine.resetCores()));
  ipcMain.handle('iwana:resources', safe(() => engine.account.resources()));
  engine.on('gate', (g) => send('iwana:gate', g));
  engine.on('coreprog', (p) => send('iwana:coreprog', p));
  engine.on('usage', (u) => send('iwana:usage', u));
  engine.on('account', (a) => send('iwana:account', a));
  engine.on('status', (s) => send('iwana:status', s));
  engine.on('servers', (p) => send('iwana:servers', p));
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  const vault =
    safeStorage.isEncryptionAvailable() && process.platform === 'win32'
      ? { encrypt: (s) => safeStorage.encryptString(s), decrypt: (b) => safeStorage.decryptString(b) }
      : null;
  engine = new Engine({ userData: app.getPath('userData'), binDir: binDir(), appVersion: app.getVersion(), vault, fetchImpl: (url, opts) => net.fetch(url, opts), downloadsDir: app.getPath('downloads') });
  await engine.init();
  nativeTheme.themeSource = 'dark';
  registerIpc();
  createWindow();
  createTray();
  // لینوکس: دسترسی مدیر همان ابتدای ورود به برنامه خواسته می‌شود (نه موقع اولین اتصال)
  if (process.platform === 'linux') {
    require('./core/tun').canElevate().then((ok) => ok && require('./core/linuxroot').helper().ensure()).catch(() => {});
  }
  engine.refreshSub(); // در پس‌زمینه؛ نتیجه با رویداد servers می‌آید
});

let quitting = false;
app.on('before-quit', (e) => {
  if (quitting || !engine) return;
  quitting = true;
  e.preventDefault();
  Promise.race([engine.shutdown(), new Promise((r) => setTimeout(r, 5000))]).finally(() => app.exit(0));
});
app.on('window-all-closed', () => app.quit());
