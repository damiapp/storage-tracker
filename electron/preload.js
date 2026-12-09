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
  siteConfig: () => ipcRenderer.invoke('site:config'),
  siteConnect: (url, key, secret) => ipcRenderer.invoke('site:connect', { url: String(url || ''), key: String(key || ''), secret: String(secret || '') }),
  siteDisconnect: () => ipcRenderer.invoke('site:disconnect'),
  sitePull: () => ipcRenderer.invoke('site:pull'),
  sitePush: (changes) => ipcRenderer.invoke('site:push', changes),
  onSiteProgress: (cb) => ipcRenderer.on('site:progress', (_e, msg) => cb(String(msg))),
  updateState: () => ipcRenderer.sendSync('update:state'),
  onUpdateReady: (cb) => ipcRenderer.on('update:ready', (_e, v) => cb(String(v || ''))),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onSaveError: (cb) => ipcRenderer.on('save-error', (_e, msg) => cb(String(msg))),
});
