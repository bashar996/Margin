const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('margin', {
  platform: process.platform,
  load: () => ipcRenderer.invoke('store:load'),
  save: (name, value) => ipcRenderer.invoke('store:save', name, value),
  // Used on window close so a pending debounced save is never lost.
  saveSync: (name, value) => ipcRenderer.sendSync('store:saveSync', name, value),
  exportMarkdown: (name, text) => ipcRenderer.invoke('export:markdown', name, text),
  exportPdf: (name, html) => ipcRenderer.invoke('export:pdf', name, html),
  onMenu: fn => {
    const handler = (_e, cmd) => fn(cmd);
    ipcRenderer.on('menu', handler);
    return () => ipcRenderer.removeListener('menu', handler);
  },
});
