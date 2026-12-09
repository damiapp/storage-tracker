'use strict';
/* Automatsko ažuriranje: pri pokretanju (i na svakih 4 sata) program pita GitHub Releases
   (damiapp/storage-tracker) da li postoji novija verzija. Ako postoji, preuzme je u pozadini
   i javi ekranu; instalira se kad korisnik klikne „Restartuj“ ili sledeći put kad zatvori program.
   Radi samo u instaliranom programu (Windows instalacija, Linux AppImage), ne u razvoju. */
const { app, ipcMain } = require('electron');

function register(getWin, beforeInstall) {
  let ready = null;
  const send = (ch, v) => { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send(ch, v); };
  ipcMain.on('update:state', (e) => { e.returnValue = ready; });
  ipcMain.handle('update:install', () => {
    if (!ready) return false;
    beforeInstall();
    setImmediate(() => require('electron-updater').autoUpdater.quitAndInstall(true, true));
    return true;
  });

  if (!app.isPackaged) return;
  if (process.platform === 'linux' && !process.env.APPIMAGE) return;

  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = null;
  autoUpdater.on('update-downloaded', (info) => { ready = String(info.version || ''); send('update:ready', ready); });
  autoUpdater.on('error', () => { /* bez interneta ili GitHub nedostupan: pokušaće ponovo kasnije */ });
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  setTimeout(check, 5000);
  setInterval(check, 4 * 60 * 60 * 1000);
}

module.exports = { register };
