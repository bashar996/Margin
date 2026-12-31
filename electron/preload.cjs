const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('margin', {
  platform: process.platform,
  load: () => ipcRenderer.invoke('store:load'),
  save: (name, value) => ipcRenderer.invoke('store:save', name, value),
  // Used on window close so a pending debounced save is never lost.
  saveSync: (name, value) => ipcRenderer.sendSync('store:saveSync', name, value),
  exportMarkdown: (name, text) => ipcRenderer.invoke('export:markdown', name, text),
  exportPdf: (name, html) => ipcRenderer.invoke('export:pdf', name, html),
  googleSignIn: client => ipcRenderer.invoke('auth:google', client),
  getSyncKey: uid => ipcRenderer.invoke('sync:getKey', uid),
  setSyncKey: (uid, key) => ipcRenderer.invoke('sync:setKey', uid, key),
  clearSyncKey: uid => ipcRenderer.invoke('sync:clearKey', uid),
  // The new key while a passphrase change is under way; kept next to the old one until the server shows which won.
  getPendingKey: uid => ipcRenderer.invoke('sync:getPending', uid),
  setPendingKey: (uid, pending) => ipcRenderer.invoke('sync:setPending', uid, pending),
  clearPendingKey: uid => ipcRenderer.invoke('sync:clearPending', uid),
  saveCopy: () => ipcRenderer.invoke('store:copy'),
  onMenu: fn => {
    const handler = (_e, cmd) => fn(cmd);
    ipcRenderer.on('menu', handler);
    return () => ipcRenderer.removeListener('menu', handler);
  },
});
