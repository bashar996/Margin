// Markdown <-> live-formatted contenteditable HTML.
// Entries are stored as plain Markdown; the editor shows them formatted.

const SERIF = 'var(--f-display)', SANS = 'var(--f-ui)';
const TASK = 'list-style:none;margin:0 0 .35em -1.3em;padding-left:1.55em;position:relative';
const CHECK = 'display:inline-block;vertical-align:-0.08em;margin:0 .83em 0 -1.55em;width:.72em;height:.72em;border-radius:50%;box-sizing:border-box;border:1.5px solid var(--ink3);cursor:pointer;user-select:none;transition:background .15s,border-color .15s';
const ST = {
  P: 'margin:0 0 1.05em', DIV: 'margin:0 0 1.05em', PIN: 'margin:0',
  H1: 'font-family:' + SERIF + ';font-weight:400;font-size:36px;line-height:1.15;letter-spacing:-0.01em;margin:1.1em 0 .45em',
  H2: 'font-family:' + SERIF + ';font-weight:400;font-size:28px;line-height:1.2;margin:1.1em 0 .4em',
  H3: 'font-family:' + SANS + ';font-weight:600;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink2);margin:1.6em 0 .5em',
  BLOCKQUOTE: 'margin:1.3em 0;padding-left:1.4em;font-style:italic;font-size:1.12em;color:var(--ink2)',
  UL: 'margin:0 0 1.05em;padding-left:1.3em', OL: 'margin:0 0 1.05em;padding-left:1.3em',
  LI: 'margin:0 0 .35em',
  TASK, TASKDONE: TASK + ';color:var(--ink3);text-decoration:line-through;text-decoration-color:var(--ink3)',
  CHECK, CHECKDONE: CHECK + ';border-color:var(--accent);background:var(--accent)',
  B: 'font-weight:600', STRONG: 'font-weight:600',
  MARK: 'background:var(--sel);color:inherit;padding:0 .15em;border-radius:3px',
  CODE: 'font-family:ui-monospace,Menlo,monospace;font-size:.84em;background:var(--hover);padding:.12em .38em;border-radius:4px',
  A: 'color:var(--accent);text-underline-offset:3px',
  ELINK: 'color:inherit;text-decoration:none;border-bottom:1.5px solid var(--accent);padding-bottom:1px;cursor:pointer',
  TAG: 'color:var(--accent);background:var(--hover);padding:.06em .38em;border-radius:5px;font-size:.9em',
  HR: 'border:none;height:1px;background:var(--line);margin:2em 30%',
  S: 'color:var(--ink3)', STRIKE: 'color:var(--ink3)', DEL: 'color:var(--ink3)',
};
const BLOCK = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'BLOCKQUOTE', 'UL', 'OL', 'HR', 'LI']);

export const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function inlineHtml(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    .replace(/==([^=]+)==/g, '<mark>$1</mark>')
    .replace(/\[([^\]]+)\]\(((?:https?:|mailto:|#entry:)[^)\s]+)\)/gi, '<a href="$2">$1</a>')
    .replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, '$1<span data-tag="">#$2</span>');
}

export function mdToHtml(src) {
  const out = []; let para = [], list = null, quote = [];
  const flushP = () => { if (para.length) { out.push('<p>' + para.map(inlineHtml).join('<br>') + '</p>'); para = []; } };
  const flushL = () => { if (list) { out.push('<' + list.tag + '>' + list.items.join('') + '</' + list.tag + '>'); list = null; } };
  const flushQ = () => { if (quote.length) { out.push('<blockquote>' + quote.map(inlineHtml).join('<br>') + '</blockquote>'); quote = []; } };
  const flush = () => { flushP(); flushL(); flushQ(); };
  const into = (tag, li) => { flushP(); flushQ(); if (!list || list.tag !== tag) { flushL(); list = { tag, items: [] }; } list.items.push(li); };
  for (const raw of (src || '').split('\n')) {
    const l = raw.replace(/\s+$/, ''); let m;
    if (!l.trim()) { flush(); continue; }
    if ((m = l.match(/^(#{1,3})\s+(.*)/))) { flush(); out.push('<h' + m[1].length + '>' + inlineHtml(m[2]) + '</h' + m[1].length + '>'); continue; }
    if (/^(-{3,}|\*{3,})$/.test(l.trim())) { flush(); out.push('<hr>'); continue; }
    if ((m = l.match(/^>\s?(.*)/))) { flushP(); flushL(); quote.push(m[1]); continue; }
    if ((m = l.match(/^\s*[-*]\s+\[( |x|X)\]\s+(.*)/))) { into('ul', '<li data-task="' + (m[1] === ' ' ? '0' : '1') + '"><span data-check="" contenteditable="false"></span>' + inlineHtml(m[2]) + '</li>'); continue; }
    if ((m = l.match(/^\s*[-*]\s+(.*)/))) { into('ul', '<li>' + inlineHtml(m[1]) + '</li>'); continue; }
    if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { into('ol', '<li>' + inlineHtml(m[1]) + '</li>'); continue; }
    flushL(); flushQ(); para.push(l);
  }
  flush();
  return out.join('') || '<p><br></p>';
}

function inl(node) {
  let s = '';
  for (const n of node.childNodes) {
    if (n.nodeType === 3) { s += n.nodeValue.replace(/ /g, ' ').replace(/​/g, ''); continue; }
    if (n.nodeType !== 1 || n.hasAttribute('data-check')) continue;
    const t = n.tagName;
    if (t === 'BR') { s += '\n'; continue; }
    if (t === 'P' || t === 'DIV') { s += (s && !s.endsWith('\n') ? '\n' : '') + inl(n); continue; }
    const x = inl(n);
    const M = (t === 'B' || t === 'STRONG') ? '**' : (t === 'I' || t === 'EM') ? '*' : (t === 'S' || t === 'STRIKE' || t === 'DEL') ? '~~' : t === 'MARK' ? '==' : t === 'CODE' ? '`' : null;
    if (M) { if (!x.trim()) { s += x; continue; } s += x.match(/^\s*/)[0] + M + x.trim() + M + x.match(/\s*$/)[0]; continue; }
    if (t === 'A') { s += '[' + x + '](' + (n.getAttribute('href') || '') + ')'; continue; }
    s += x;
  }
  return s;
}

export function htmlToMd(root) {
  const out = []; let run = null;
  const flush = () => { if (run) { const t = inl(run).replace(/\n+$/, ''); if (t.trim()) out.push(t); run = null; } };
  for (const n of [...root.childNodes]) {
    if (!(n.nodeType === 1 && BLOCK.has(n.tagName))) { if (!run) run = document.createElement('div'); run.appendChild(n.cloneNode(true)); continue; }
    flush();
    const t = n.tagName, one = () => inl(n).replace(/\n/g, ' ').trim();
    if (t === 'H1' || t === 'H2' || t === 'H3') { const v = one(); if (v) out.push('#'.repeat(+t[1]) + ' ' + v); }
    else if (t === 'BLOCKQUOTE') { const v = inl(n).split('\n').map(l => l.trim()).filter(Boolean); if (v.length) out.push(v.map(l => '> ' + l).join('\n')); }
    else if (t === 'UL' || t === 'OL') {
      let i = 1; const ls = [];
      for (const li of n.children) {
        if (li.tagName !== 'LI') continue;
        const v = inl(li).replace(/\n/g, ' ').trim(), task = li.hasAttribute('data-task');
        if (!v) continue;
        ls.push(task ? '- [' + (li.getAttribute('data-task') === '1' ? 'x' : ' ') + '] ' + v : t === 'OL' ? (i++) + '. ' + v : '- ' + v);
      }
      if (ls.length) out.push(ls.join('\n'));
    }
    else if (t === 'HR') out.push('---');
    else if ([...n.children].some(c => BLOCK.has(c.tagName))) { const v = htmlToMd(n); if (v) out.push(v); }
    else { const v = inl(n).replace(/\n+$/, ''); if (v.trim()) out.push(v); }
  }
  flush();
  return out.join('\n\n');
}

function setS(el, key, first) {
  const k = key + (first ? ':f' : '');
  if (el.getAttribute('data-s') !== k) { el.style.cssText = ST[key] + (first ? ';margin-top:0' : ''); el.setAttribute('data-s', k); }
}

// Unwraps top-level paragraphs that execCommand left holding block elements (e.g. <p><ul>…</ul></p>),
// so every block sits directly in the editor. The selection is restored afterwards.
function flatten(root) {
  const nested = () => [...root.children].find(el => (el.tagName === 'P' || el.tagName === 'DIV') && [...el.children].some(c => BLOCK.has(c.tagName)));
  let el = nested(); if (!el) return;
  const sel = getSelection(), r = sel.rangeCount ? sel.getRangeAt(0) : null;
  const saved = r && root.contains(r.startContainer) ? [r.startContainer, r.startOffset, r.endContainer, r.endOffset] : null;
  for (; el; el = nested()) {
    const parts = []; let run = null;
    for (const n of [...el.childNodes]) {
      if (n.nodeType === 1 && BLOCK.has(n.tagName)) { run = null; parts.push(n); continue; }
      if (!run) { if (n.nodeType === 3 && !n.nodeValue.trim()) continue; run = document.createElement('p'); parts.push(run); }
      run.appendChild(n);
    }
    el.replaceWith(...parts);
  }
  if (saved && saved[0].isConnected && saved[2].isConnected) { try { sel.setBaseAndExtent(...saved); } catch {} }
}

// Normalises whatever execCommand produced and applies the page's typographic styles.
export function styleize(root) {
  flatten(root);
  const first = root.firstElementChild;
  root.querySelectorAll('*').forEach(el => {
    const t = el.tagName;
    if (t === 'SPAN') {
      if (el.hasAttribute('data-check')) {
        const li = el.parentNode;
        if (!li || li.tagName !== 'LI' || !li.hasAttribute('data-task') || li.firstChild !== el) { el.remove(); return; }
        setS(el, li.getAttribute('data-task') === '1' ? 'CHECKDONE' : 'CHECK');
      } else if (el.hasAttribute('data-tag')) {
        if (/^#[\p{L}\p{N}_-]+$/u.test(el.textContent)) setS(el, 'TAG');
        else { el.removeAttribute('data-tag'); el.removeAttribute('data-s'); el.removeAttribute('style'); }
      } else if (el.getAttribute('style')) el.removeAttribute('style');
      return;
    }
    if (t === 'FONT') { el.replaceWith(...el.childNodes); return; }
    if (t === 'LI' && el.hasAttribute('data-task')) {
      const fc = el.firstChild;
      if (!(fc && fc.nodeType === 1 && fc.hasAttribute('data-check'))) {
        el.querySelectorAll('[data-check]').forEach(c => c.remove());
        el.setAttribute('data-task', '0');
        const c = document.createElement('span'); c.setAttribute('data-check', ''); c.setAttribute('contenteditable', 'false');
        el.insertBefore(c, el.firstChild); setS(c, 'CHECK');
      }
      // Empty items get a zero-width space so the caret has font metrics next to the checkbox.
      const nx = el.firstChild.nextSibling;
      if (!el.textContent.replace(/​/g, '').length && !(nx && nx.nodeType === 3 && nx.nodeValue === '​')) el.insertBefore(document.createTextNode('​'), nx);
      if (!el.firstChild.nextSibling.nextSibling) el.appendChild(document.createElement('br'));
      setS(el, el.getAttribute('data-task') === '1' ? 'TASKDONE' : 'TASK');
      return;
    }
    let key = ST[t] ? t : null;
    if (t === 'A' && (el.getAttribute('href') || '').startsWith('#entry:')) key = 'ELINK';
    if ((t === 'P' || t === 'DIV') && el.parentNode !== root) key = 'PIN';
    if (key) setS(el, key, el === first);
    else if (el.getAttribute('style')) el.removeAttribute('style');
  });
}

// Markdown stripped to readable text, for excerpts, search and word counts.
export function plain(s) {
  return (s || '')
    .replace(/^#{1,3}\s+|^>\s?|^\s*[-*]\s+(\[[ xX]\]\s+)?|^\s*\d+[.)]\s+/gm, '')
    .replace(/^(-{3,}|\*{3,})$/gm, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|==|~~|`/g, '')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1$2');
}
