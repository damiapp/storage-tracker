'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('stasaDesktop', {
  load: () => ipcRenderer.sendSync('store:load'),
  seed: () => ipcRenderer.sendSync('store:seed'),
  save: (text) => ipcRenderer.send('store:save', String(text)),
  info: () => ipcRenderer.sendSync('store:info'),
  openFolder: () => ipcRenderer.invoke('store:open-folder'),
  exportBackup: () => ipcRenderer.invoke('store:export'),
  importBackup: () => ipcRenderer.invoke('store:import'),
  savePdf: (name) => ipcRenderer.invoke('store:pdf', String(name || '')),
  onSaveError: (cb) => ipcRenderer.on('save-error', (_e, msg) => cb(String(msg))),
});
