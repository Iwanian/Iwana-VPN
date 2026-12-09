'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const invoke = (ch, ...a) => ipcRenderer.invoke(ch, ...a);
const on = (ch, cb) => {
  const h = (_e, p) => cb(p);
  ipcRenderer.on(ch, h);
  return () => ipcRenderer.removeListener(ch, h);
};

contextBridge.exposeInMainWorld('iwana', {
  getState: () => invoke('iwana:state'),
  refresh: () => invoke('iwana:refresh'),
  connect: (id) => invoke('iwana:connect', id),
  disconnect: () => invoke('iwana:disconnect'),
  setSettings: (patch) => invoke('iwana:set-settings', patch),
  addClipboard: () => invoke('iwana:add-clip'),
  addSub: (url, name) => invoke('iwana:add-sub', url, name),
  customList: () => invoke('iwana:custom-list'),
  customRemove: (id) => invoke('iwana:custom-remove', id),
  customDetail: (id) => invoke('iwana:custom-detail', id),
  customRemoveLine: (id, i) => invoke('iwana:custom-remove-line', id, i),
  customRename: (id, name) => invoke('iwana:custom-rename', id, name),
  customRefresh: () => invoke('iwana:custom-refresh'),
  feedback: (ok) => invoke('iwana:feedback', ok),
  checkApp: () => invoke('iwana:app-check'),
  downloadApp: () => invoke('iwana:app-download'),
  openRelease: (u) => invoke('iwana:open-release', u),
  updateCores: (w) => invoke('iwana:cores-update', w),
  resetCores: () => invoke('iwana:cores-reset'),
  pickApps: () => invoke('iwana:pick-apps'),
  resources: () => invoke('iwana:resources'),
  openLink: (url) => invoke('iwana:open-link', url),
  openSupport: () => invoke('iwana:open-support'),
  onGate: (cb) => on('iwana:gate', cb),
  onCoreProg: (cb) => on('iwana:coreprog', cb),
  onUsage: (cb) => on('iwana:usage', cb),
  onAccount: (cb) => on('iwana:account', cb),
  onStatus: (cb) => on('iwana:status', cb),
  onServers: (cb) => on('iwana:servers', cb),
});
