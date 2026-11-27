// Persistence and export. In Electron the main process writes JSON files to the user
// data folder and shows save dialogs; in a plain browser (`npm run web`) we fall back
// to localStorage, file downloads and the print dialog.

const bridge = window.margin;
const DOCS = ['entries', 'settings', 'history', 'days', 'meta'];
const key = name => 'margin.' + name + '.v1';
const local = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const setLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export const platform = bridge ? bridge.platform : 'web';

function download(name, blob) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function printInFrame(html) {
  const f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(f);
  const d = f.contentDocument; d.open(); d.write(html); d.close();
  const go = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch {} setTimeout(() => f.remove(), 2000); };
  setTimeout(() => { try { f.contentDocument.fonts.ready.then(go); } catch { go(); } }, 400);
}

export const store = {
  load: () => bridge ? bridge.load() : Promise.resolve(Object.fromEntries(DOCS.map(d => [d, local(key(d))]))),
  save: (name, value) => bridge ? bridge.save(name, value) : setLocal(key(name), value),
  saveSync: (name, value) => bridge ? bridge.saveSync(name, value) : setLocal(key(name), value),
  exportMarkdown: (name, text) => bridge ? bridge.exportMarkdown(name, text) : download(name, new Blob([text], { type: 'text/markdown' })),
  exportPdf: (name, html) => bridge ? bridge.exportPdf(name, html) : printInFrame(html),
  onMenu: fn => bridge ? bridge.onMenu(fn) : () => {},
};
