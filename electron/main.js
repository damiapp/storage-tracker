'use strict';
/*
 * Stasa Magacin – Windows program.
 *
 * Podaci: %APPDATA%\Stasa Magacin\magacin.json
 * Rezervne kopije: %APPDATA%\Stasa Magacin\rezervne-kopije\ (jedna dnevno, čuva se poslednjih 30)
 *
 * Upis je "atomski" (prvo u privremeni fajl, pa zamena), tako da nestanak struje
 * usred čuvanja ne može da ostavi polovičan fajl. Ako je glavni fajl ipak oštećen,
 * program sam učitava najnoviju ispravnu rezervnu kopiju.
 */
const { app, BrowserWindow, ipcMain, shell, dialog, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const site = require('./site');
const update = require('./update');

const KEEP_BACKUPS = 30;
const SAVE_DELAY_MS = 300;

app.setAppUserModelId('rs.stasa.magacin');

if (!app.requestSingleInstanceLock()) {
  // Već je otvoren: ne dozvoljavamo dva prozora koja pišu u isti fajl.
  app.quit();
}

let win = null;
let dataDir, dataFile, backupDir, settingsFile;
let pending = null;       // poslednje stanje koje još nije upisano
let saveTimer = null;
let lastBackupDay = null;
let recoveredFrom = null; // ime rezervne kopije ako je glavni fajl bio oštećen

function initPaths() {
  dataDir = app.getPath('userData');
  dataFile = path.join(dataDir, 'magacin.json');
  backupDir = path.join(dataDir, 'rezervne-kopije');
  settingsFile = path.join(dataDir, 'prozor.json');
  fs.mkdirSync(backupDir, { recursive: true });
}

function today() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function isValidState(text) {
  try {
    const s = JSON.parse(text);
    return !!(s && (s.v >= 2 && s.v <= 5) && Array.isArray(s.products) && Array.isArray(s.cats) && Array.isArray(s.history));
  } catch (e) {
    return false;
  }
}

function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeSync(fd, text);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
}

function listBackups() {
  try {
    return fs.readdirSync(backupDir)
      .filter((f) => /^magacin-\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .sort(); // datum u imenu => abecedno = hronološki
  } catch (e) {
    return [];
  }
}

/* Jednom dnevno, pre prvog upisa tog dana, kopira trenutni fajl u rezervne kopije. */
function dailyBackup() {
  const day = today();
  if (lastBackupDay === day) return;
  try {
    const target = path.join(backupDir, 'magacin-' + day + '.json');
    if (!fs.existsSync(target) && fs.existsSync(dataFile)) {
      const text = fs.readFileSync(dataFile, 'utf8');
      if (isValidState(text)) writeAtomic(target, text);
    }
    const all = listBackups();
    all.slice(0, Math.max(0, all.length - KEEP_BACKUPS)).forEach((f) => {
      try { fs.unlinkSync(path.join(backupDir, f)); } catch (e) { /* nije bitno */ }
    });
    lastBackupDay = day;
  } catch (e) {
    console.error('Rezervna kopija nije napravljena:', e);
  }
}

function readState() {
  try {
    const text = fs.readFileSync(dataFile, 'utf8');
    if (isValidState(text)) return text;
  } catch (e) {
    if (e.code === 'ENOENT') return null; // prvo pokretanje
  }
  // Glavni fajl postoji ali je oštećen: sačuvaj ga sa strane (da se nikad ne pregazi),
  // pa probaj rezervne kopije od najnovije.
  try { fs.copyFileSync(dataFile, dataFile + '.ostecen-' + Date.now()); } catch (e) { /* nema šta da se sačuva */ }
  const all = listBackups().reverse();
  for (const f of all) {
    try {
      const text = fs.readFileSync(path.join(backupDir, f), 'utf8');
      if (isValidState(text)) {
        recoveredFrom = f;
        return text;
      }
    } catch (e) { /* probaj sledeću */ }
  }
  return null;
}

function flush() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (pending === null) return true;
  const text = pending;
  try {
    dailyBackup();
    writeAtomic(dataFile, text);
    if (pending === text) pending = null;
    return true;
  } catch (e) {
    console.error('Čuvanje nije uspelo:', e);
    if (win && !win.isDestroyed()) win.webContents.send('save-error', String(e.message || e));
    return false;
  }
}

/* ---------- prozor ---------- */
function readWindowSettings() {
  try { return JSON.parse(fs.readFileSync(settingsFile, 'utf8')); } catch (e) { return {}; }
}
function saveWindowSettings() {
  if (!win || win.isDestroyed()) return;
  try {
    const s = { maximized: win.isMaximized(), bounds: win.isMaximized() ? (readWindowSettings().bounds || null) : win.getBounds() };
    fs.writeFileSync(settingsFile, JSON.stringify(s));
  } catch (e) { /* nije bitno */ }
}

function createWindow() {
  const ws = readWindowSettings();
  const b = ws.bounds || {};
  win = new BrowserWindow({
    width: b.width || 1180,
    height: b.height || 860,
    x: b.x, y: b.y,
    minWidth: 420,
    minHeight: 500,
    show: false,
    title: 'Stasa Magacin',
    backgroundColor: '#f6f4f5',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  if (ws.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());

  // Program ne otvara spoljne stranice u sebi.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // Dozvoljeno je samo ponovno učitavanje sopstvenog ekrana (npr. posle odjave), ništa spolja.
  const appUrl = require('url').pathToFileURL(path.join(__dirname, '..', 'app', 'index.html')).href;
  win.webContents.on('will-navigate', (e, url) => { if (url.split('#')[0] !== appUrl) e.preventDefault(); });

  win.on('close', () => { saveWindowSettings(); flush(); });
  win.on('closed', () => { win = null; });

  win.loadFile(path.join(__dirname, '..', 'app', 'index.html'));
}

/* ---------- veza sa stranicom ---------- */
ipcMain.on('store:load', (e) => {
  e.returnValue = { data: readState(), recoveredFrom };
});
ipcMain.on('store:seed', (e) => {
  try {
    e.returnValue = fs.readFileSync(path.join(__dirname, '..', 'app', 'products.json'), 'utf8');
  } catch (err) {
    e.returnValue = null;
  }
});
ipcMain.on('store:save', (_e, text) => {
  if (typeof text !== 'string' || !isValidState(text)) return;
  pending = text;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, SAVE_DELAY_MS);
});
ipcMain.on('store:info', (e) => {
  e.returnValue = { dataFile, backupDir, backups: listBackups().length, keep: KEEP_BACKUPS };
});
ipcMain.handle('store:open-folder', () => shell.openPath(dataDir));

ipcMain.handle('store:export', async () => {
  flush();
  const r = await dialog.showSaveDialog(win, {
    title: 'Sačuvaj rezervnu kopiju',
    defaultPath: path.join(app.getPath('documents'), 'Stasa magacin ' + today() + '.json'),
    filters: [{ name: 'Rezervna kopija magacina', extensions: ['json'] }],
  });
  if (r.canceled || !r.filePath) return { ok: false, canceled: true };
  try {
    fs.copyFileSync(dataFile, r.filePath);
    return { ok: true, file: r.filePath };
  } catch (e) {
    return { ok: false, error: String(e.message || e) };
  }
});

ipcMain.handle('store:pdf', async (_e, name) => {
  const base = String(name || 'Zalihe').replace(/[\\/:*?"<>|]/g, '-');
  const r = await dialog.showSaveDialog(win, {
    title: 'Sačuvaj PDF',
    defaultPath: path.join(app.getPath('documents'), base + '.pdf'),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (r.canceled || !r.filePath) return { ok: false, canceled: true };
  try {
    const pdf = await win.webContents.printToPDF({ pageSize: 'A4', landscape: true, printBackground: false,
      margins: { marginType: 'custom', top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 } });
    fs.writeFileSync(r.filePath, pdf);
    return { ok: true, file: r.filePath };
  } catch (e) {
    return { ok: false, error: String(e.message || e) };
  }
});

ipcMain.handle('store:import', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Izaberi rezervnu kopiju',
    defaultPath: backupDir,
    properties: ['openFile'],
    filters: [{ name: 'Rezervna kopija magacina', extensions: ['json'] }],
  });
  if (r.canceled || !r.filePaths.length) return { ok: false, canceled: true };
  try {
    const text = fs.readFileSync(r.filePaths[0], 'utf8');
    if (!isValidState(text)) return { ok: false, error: 'Ovo nije rezervna kopija magacina.' };
    return { ok: true, data: text, name: path.basename(r.filePaths[0]) };
  } catch (e) {
    return { ok: false, error: String(e.message || e) };
  }
});

/* ---------- pokretanje ---------- */
app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  initPaths();
  site.register(dataDir);
  dailyBackup();
  createWindow();
  update.register(() => win, () => { saveWindowSettings(); flush(); });
});

app.on('before-quit', flush);
app.on('window-all-closed', () => { flush(); app.quit(); });
