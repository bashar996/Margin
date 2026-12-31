// Markdown <-> live-formatted contenteditable HTML.
// Entries are stored as plain Markdown; the editor shows them formatted.
// Supported: headings, quotes, callouts (> [!note]), nested lists and checklists, fenced code, GFM tables,
// dividers, and inline bold, italic, underline, strikethrough, highlight, code, links and #tags in any nesting.

const SERIF = 'var(--f-display)', SANS = 'var(--f-ui)';
// Every look inside the editor comes from this stylesheet, scoped to .mg-ed. It is also used by the version preview and the PDF export.
export const ED_CSS = [
  '.mg-ed{--mono:ui-monospace,"SF Mono",Menlo,monospace}',
  '.mg-ed>*{transition:opacity .35s ease}',
  '.mg-ed>[data-dim]{opacity:.22}',
  '.mg-ed>[data-drag]{opacity:.35}',
  '.mg-ed p,.mg-ed div{margin:0 0 1.05em}',
  '.mg-ed li p,.mg-ed li div,.mg-ed blockquote p,.mg-ed blockquote div,.mg-ed td p,.mg-ed td div,.mg-ed th p,.mg-ed th div{margin:0}',
  '.mg-ed h1{font-family:' + SERIF + ';font-weight:400;font-size:calc(36px * var(--fz, 1));line-height:1.15;letter-spacing:-0.01em;margin:1.1em 0 .45em}',
  '.mg-ed h2{font-family:' + SERIF + ';font-weight:400;font-size:calc(28px * var(--fz, 1));line-height:1.2;margin:1.1em 0 .4em}',
  '.mg-ed h3{font-family:' + SANS + ';font-weight:600;font-size:calc(13px * var(--fz, 1));letter-spacing:.08em;text-transform:uppercase;color:var(--ink2);margin:1.6em 0 .5em}',
  '.mg-ed>:first-child{margin-top:0}',
  '.mg-ed b,.mg-ed strong{font-weight:600}',
  '.mg-ed h1 b,.mg-ed h1 strong,.mg-ed h2 b,.mg-ed h2 strong{font-weight:700}',
  '.mg-ed h3 b,.mg-ed h3 strong,.mg-ed th b,.mg-ed th strong{font-weight:700;color:var(--ink)}',
  '.mg-ed i,.mg-ed em{font-style:italic}',
  '.mg-ed u{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:3px}',
  '.mg-ed s,.mg-ed strike,.mg-ed del{color:var(--ink3)}',
  '.mg-ed mark{background:var(--sel);color:inherit;padding:0 .15em;border-radius:3px}',
  '.mg-ed code{font-family:var(--mono);font-size:.84em;font-style:normal;background:var(--hover);padding:.12em .38em;border-radius:4px}',
  '.mg-ed a{color:var(--accent);text-underline-offset:3px}',
  '.mg-ed a[href^="#entry:"]{color:inherit;text-decoration:none;border-bottom:1.5px solid var(--accent);padding-bottom:1px;cursor:pointer}',
  '.mg-ed [data-tag]{color:var(--accent);background:var(--hover);padding:.06em .38em;border-radius:5px;font-size:.9em}',
  '.mg-ed hr{border:none;height:1px;background:var(--line);margin:2em 30%}',
  '.mg-ed blockquote{margin:1.3em 0;padding:0;padding-inline-start:1.4em;font-style:italic;font-size:1.12em;color:var(--ink2)}',
  '.mg-ed blockquote i,.mg-ed blockquote em{font-style:normal;color:var(--ink)}',
  '.mg-ed blockquote[data-callout]{position:relative;font-style:normal;font-size:1em;color:var(--ink);background:var(--hover);border-radius:10px;padding:.8em 1.1em;padding-inline-start:2.7em}',
  '.mg-ed blockquote[data-callout] i,.mg-ed blockquote[data-callout] em{font-style:italic;color:inherit}',
  '.mg-ed blockquote[data-callout]::before{content:"\u2726\uFE0E";position:absolute;inset-inline-start:1em;top:.8em;font-family:' + SERIF + ';color:var(--accent)}',
  '.mg-ed ul,.mg-ed ol{margin:0 0 1.05em;padding:0;padding-inline-start:1.3em}',
  '.mg-ed li{margin:0 0 .35em}',
  '.mg-ed li>ul,.mg-ed li>ol{margin:.35em 0 0}',
  '.mg-ed ul{list-style:disc}.mg-ed ul ul{list-style:circle}.mg-ed ul ul ul{list-style:square}',
  '.mg-ed ol{list-style:decimal}.mg-ed ol ol{list-style:lower-alpha}.mg-ed ol ol ol{list-style:lower-roman}',
  '.mg-ed li::marker{color:var(--ink3)}',
  '.mg-ed li[data-task]{list-style:none;margin-inline-start:-1.3em;padding-inline-start:1.55em;position:relative}',
  '.mg-ed [data-check]{display:inline-block;vertical-align:-0.08em;margin:0;margin-inline:-1.55em .83em;width:.72em;height:.72em;border-radius:50%;box-sizing:border-box;border:1.5px solid var(--ink3);cursor:pointer;user-select:none;transition:background .15s,border-color .15s}',
  '.mg-ed li[data-task="1"]{color:var(--ink3);text-decoration:line-through;text-decoration-color:var(--ink3)}',
  '.mg-ed li[data-task="1"]>[data-check]{border-color:var(--accent);background:var(--accent)}',
  '.mg-ed li[data-task="1"]>ul,.mg-ed li[data-task="1"]>ol{display:inline-block;width:100%;vertical-align:top;color:var(--ink);text-decoration:none}',
  '.mg-ed pre{position:relative;margin:1.2em 0;padding:1em 1.15em;border-radius:10px;background:var(--hover);font-family:var(--mono);font-size:calc(14px * var(--fz, 1));line-height:1.6;color:var(--ink);white-space:pre-wrap;overflow-wrap:anywhere;tab-size:2;text-align:left}',
  '.mg-ed pre[data-lang]::after{content:attr(data-lang);position:absolute;top:.6em;right:.9em;font-family:' + SANS + ';font-size:calc(10.5px * var(--fz, 1));letter-spacing:.08em;text-transform:uppercase;color:var(--ink2);pointer-events:none}',
  '.mg-ed table{width:100%;table-layout:fixed;border-collapse:collapse;margin:1.3em 0;font-size:.89em;line-height:1.5}',
  '.mg-ed th,.mg-ed td{padding:.55em .7em;text-align:start;vertical-align:top;border-bottom:1px solid var(--line);overflow-wrap:anywhere}',
  '.mg-ed th{font-family:' + SANS + ';font-weight:600;font-size:calc(12px * var(--fz, 1));letter-spacing:.08em;text-transform:uppercase;color:var(--ink2);border-bottom:1px solid var(--ink3)}',
  '.mg-ed [data-cur]{background:var(--hover);box-shadow:inset 0 0 0 1px var(--line)}',
].join('\n');
const BLOCK = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'BLOCKQUOTE', 'UL', 'OL', 'HR', 'LI', 'PRE', 'TABLE']);
const BLOCKISH = 'p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,blockquote,pre,table,hr';

export const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escA = esc;
export const safeUrl = u => /^\s*(javascript|data|vbscript):/i.test(u) ? '#' : u;
export const isList = n => !!n && n.nodeType === 1 && (n.tagName === 'UL' || n.tagName === 'OL');
const isW = ch => !!ch && /[\p{L}\p{N}]/u.test(ch);
const DL = [
  { o: '**', c: '**', t: 'b' }, { o: '~~', c: '~~', t: 's' }, { o: '==', c: '==', t: 'mark' },
  { o: '<u>', c: '</u>', t: 'u' }, { o: '*', c: '*', t: 'i' }, { o: '_', c: '_', t: 'i', w: 1 },
];
// Inline markdown -> HTML. Marks nest in any order: delimiters are matched, not regex-replaced.
export function inlineHtml(s) {
  s = s || '';
  const memo = new Map();
  const run = (k, ch) => { let n = 0; while (s[k + n] === ch) n++; return n; };
  const canOpen = (k, d, end) => s.startsWith(d.o, k) && k + d.o.length < end && !/\s/.test(s[k + d.o.length]) && !(d.w && isW(s[k - 1]));
  const close = (d, from, end) => {
    const key = d.o + from + ':' + end;
    if (memo.has(key)) return memo.get(key);
    let r = -1;
    for (let k = from; k < end;) {
      const c = s[k];
      if (c === '\\') { k += 2; continue; }
      if (c === '`') { const j = s.indexOf('`', k + 1); if (j > k && j < end) { k = j + 1; continue; } }
      if (k > from && k + d.c.length <= end && s.startsWith(d.c, k) && !/\s/.test(s[k - 1]) && !(d.w && isW(s[k + 1])) && !(d.c === '*' && run(k, '*') === 2)) { r = k; break; }
      const n = open(k, end);
      if (n) { k = n.j + n.d.c.length; continue; }
      k += '*~=_'.includes(c) ? Math.max(1, run(k, c)) : 1;
    }
    memo.set(key, r);
    return r;
  };
  const open = (k, end) => {
    for (const d of DL) if (canOpen(k, d, end)) { const j = close(d, k + d.o.length, end); if (j > 0) return { d, j }; }
    return null;
  };
  const parse = (a, b) => {
    let out = '', txt = '';
    const fl = () => { if (txt) { out += esc(txt); txt = ''; } };
    for (let k = a; k < b;) {
      const c = s[k];
      if (c === '\\' && k + 1 < b && /[\\`*_~=\[\]<|#]/.test(s[k + 1])) { txt += s[k + 1]; k += 2; continue; }
      if (c === '\n') { fl(); out += '<br>'; k++; continue; }
      if (c === '`') { const j = s.indexOf('`', k + 1); if (j > k + 1 && j < b) { fl(); out += '<code>' + esc(s.slice(k + 1, j)) + '</code>'; k = j + 1; continue; } }
      if (c === '<') { const m = /^<br\s*\/?>/i.exec(s.slice(k, Math.min(b, k + 7))); if (m) { fl(); out += '<br>'; k += m[0].length; continue; } }
      if (c === '[') {
        const m = /^\[((?:\\.|[^\]\\\n])+)\]\(([^)\s]+)\)/.exec(s.slice(k, b));
        if (m) { fl(); out += '<a href="' + escA(safeUrl(m[2])) + '">' + parse(k + 1, k + 1 + m[1].length) + '</a>'; k += m[0].length; continue; }
      }
      if (c === '#' && (k === 0 || /\s/.test(s[k - 1]))) {
        const m = /^#[\p{L}\p{N}_-]+/u.exec(s.slice(k, b));
        if (m) { fl(); out += '<span data-tag="">' + esc(m[0]) + '</span>'; k += m[0].length; continue; }
      }
      const n = open(k, b);
      if (n) { fl(); out += '<' + n.d.t + '>' + parse(k + n.d.o.length, n.j) + '</' + n.d.t + '>'; k = n.j + n.d.c.length; continue; }
      txt += c; k++;
    }
    fl();
    return out;
  };
  return parse(0, s.length);
}
function listLine(l, inList) {
  const m = l.match(/^(\s*)([-*+]|\d+[.)])(?:\s+(.*))?$/);
  if (!m || (m[3] == null && !inList)) return null;
  const ol = /\d/.test(m[2]);
  let text = m[3] || '', task = null;
  if (!ol) { const t = text.match(/^\[( |x|X)\](?:\s+(.*))?$/); if (t) { task = t[1] === ' ' ? '0' : '1'; text = t[2] || ''; } }
  return { indent: m[1].replace(/\t/g, '    ').length, tag: ol ? 'ol' : 'ul', task, text };
}
function listHtml(items) {
  let i = 0;
  const build = () => {
    const tag = items[i].tag, ind = items[i].indent;
    let h = '<' + tag + '>';
    while (i < items.length && items[i].indent >= ind) {
      if (items[i].tag !== tag && items[i].indent === ind) break;
      const it = items[i++];
      let body = (it.task != null ? '<span data-check="" contenteditable="false"></span>' : '') + inlineHtml(it.text);
      while (i < items.length && items[i].indent > ind) body += build();
      h += '<li' + (it.task != null ? ' data-task="' + it.task + '"' : '') + '>' + body + '</li>';
    }
    return h + '</' + tag + '>';
  };
  let out = '';
  while (i < items.length) out += build();
  return out;
}
function rowCells(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const out = []; let cur = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') { cur += '|'; i++; }
    else if (s[i] === '|') { out.push(cur.trim()); cur = ''; }
    else cur += s[i];
  }
  out.push(cur.trim());
  return out;
}
const TBL_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
export function mdToHtml(src) {
  const L = (src || '').replace(/\r\n?/g, '\n').split('\n'), out = [];
  let para = [], items = [], quote = null, gap = false;
  const flushP = () => { if (para.length) { out.push('<p>' + inlineHtml(para.join('\n')) + '</p>'); para = []; } };
  const flushL = () => { if (items.length) { out.push(listHtml(items)); items = []; } };
  const flushQ = () => {
    if (!quote) return;
    let kind = null; const c = quote[0].match(/^\[!([\w-]+)\]\s*(.*)$/);
    if (c) { kind = c[1].toLowerCase(); quote[0] = c[2]; if (!quote[0]) quote.shift(); }
    out.push('<blockquote' + (kind ? ' data-callout="' + kind + '"' : '') + '>' + (inlineHtml(quote.join('\n')) || '<br>') + '</blockquote>');
    quote = null;
  };
  const flush = () => { flushP(); flushL(); flushQ(); };
  for (let i = 0; i < L.length; i++) {
    const l = L[i].replace(/\s+$/, ''); let m;
    if (!l.trim()) { flushP(); flushQ(); gap = true; continue; }
    const hr = /^\s*(-{3,}|\*{3,}|_{3,})$/.test(l), li = hr ? null : listLine(l, items.length > 0 || /^\s+([-*+]|\d+[.)])(\s|$)/.test(L[i + 1] || ''));
    if (gap && items.length) {
      const top = items.reduce((a, b) => (b.indent <= a.indent ? b : a));
      if (!li || (li.indent <= top.indent && li.tag !== top.tag)) flushL();
    }
    gap = false;
    if ((m = l.match(/^```\s*([\w+#.-]*)\s*$/))) {
      flush();
      const body = []; i++;
      while (i < L.length && !/^```\s*$/.test(L[i])) body.push(L[i++]);
      const t = body.join('\n');
      out.push('<pre dir="ltr"' + (m[1] ? ' data-lang="' + m[1] + '"' : '') + '>' + (t ? (t[0] === '\n' ? '\n' : '') + esc(t) : '<br>') + '</pre>');
      continue;
    }
    if ((m = l.match(/^(#{1,6})\s+(.*)/))) { flush(); const n = Math.min(3, m[1].length); out.push('<h' + n + '>' + inlineHtml(m[2]) + '</h' + n + '>'); continue; }
    if (hr) { flush(); out.push('<hr>'); continue; }
    if (/^\s*\|/.test(l) && i + 1 < L.length && L[i + 1].includes('-') && TBL_RULE.test(L[i + 1])) {
      flush();
      const rows = [rowCells(l)]; i += 2;
      while (i < L.length && /^\s*\|/.test(L[i])) rows.push(rowCells(L[i++]));
      i--;
      const n = rows[0].length;
      out.push('<table><tbody>' + rows.map((r, ri) => '<tr>' + Array.from({ length: n }, (_, ci) => { const tg = ri ? 'td' : 'th'; return '<' + tg + '>' + (inlineHtml(r[ci] || '') || '<br>') + '</' + tg + '>'; }).join('') + '</tr>').join('') + '</tbody></table>');
      continue;
    }
    if ((m = l.match(/^>\s?(.*)/))) { flushP(); flushL(); (quote || (quote = [])).push(m[1]); continue; }
    if (li) { flushP(); flushQ(); items.push(li); continue; }
    flushL(); flushQ(); para.push(l.trim());
  }
  flush();
  return out.join('') || '<p><br></p>';
}
function mdEsc(s) {
  return s.replace(/\\/g, '\\\\').replace(/([*`])/g, '\\$1')
    .replace(/_/g, (m, i) => (isW(s[i - 1]) && isW(s[i + 1]) ? '_' : '\\_'))
    .replace(/~~/g, '\\~~').replace(/==/g, '\\==')
    .replace(/\[(?=[^\]\n]*\]\()/g, '\\[')
    .replace(/<(?=\/?u>|br\s*\/?>)/gi, '\\<');
}
const MARK = { B: '**', STRONG: '**', I: '*', EM: '*', S: '~~', STRIKE: '~~', DEL: '~~', MARK: '==', U: '<u>', INS: '<u>' };
const SKIP = new Set(['STYLE', 'SCRIPT', 'META', 'LINK', 'TITLE', 'HEAD', 'IMG', 'SVG', 'BUTTON', 'INPUT', 'TEXTAREA', 'SELECT', 'IFRAME', 'VIDEO', 'AUDIO', 'NOSCRIPT', 'TEMPLATE']);
export function inl(node, noLists) {
  let s = '';
  const wrap = (x, o) => { if (!x.trim()) return x; const c = o === '<u>' ? '</u>' : o; return x.match(/^\s*/)[0] + o + x.trim() + c + x.match(/\s*$/)[0]; };
  for (const n of node.childNodes) {
    if (n.nodeType === 3) { s += mdEsc(n.nodeValue.replace(/\u00a0/g, ' ').replace(/\u200b/g, '')); continue; }
    if (n.nodeType !== 1 || n.hasAttribute('data-check')) continue;
    const t = n.tagName.toUpperCase();
    if (SKIP.has(t) || (noLists && (t === 'UL' || t === 'OL'))) continue;
    if (t === 'BR') { s += '\n'; continue; }
    if (t === 'P' || t === 'DIV' || t === 'LI' || t === 'TR' || /^H[1-6]$/.test(t)) { s += (s && !s.endsWith('\n') ? '\n' : '') + inl(n, noLists); continue; }
    if (t === 'CODE') { const c = n.textContent.replace(/\u200b/g, '').replace(/`/g, "'"); s += c.trim() ? '`' + c + '`' : c; continue; }
    let x = inl(n, noLists);
    const st = n.getAttribute('style') || '';
    let M = MARK[t] || null;
    if (M === '**' && /font-weight:\s*(normal|[1-4]00)/.test(st)) M = null;
    if (M) x = wrap(x, M);
    if (t === 'SPAN' && st) {
      if (/font-weight:\s*(bold|[6-9]00)/.test(st)) x = wrap(x, '**');
      if (/font-style:\s*italic/.test(st)) x = wrap(x, '*');
      if (/text-decoration[^;]*line-through/.test(st)) x = wrap(x, '~~');
      if (/text-decoration[^;]*underline/.test(st)) x = wrap(x, '<u>');
    }
    if (t === 'A') { const h = (n.getAttribute('href') || '').trim().replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29'); s += x.trim() && h ? '[' + x.replace(/\n/g, ' ') + '](' + h + ')' : x; continue; }
    s += x;
  }
  return s;
}
export function preText(n) {
  let s = '';
  (function walk(x) {
    for (const c of x.childNodes) {
      if (c.nodeType === 3) s += c.nodeValue;
      else if (c.nodeType === 1) {
        if (c.tagName === 'BR') { s += '\n'; continue; }
        const blk = c.tagName === 'DIV' || c.tagName === 'P';
        if (blk && s && !s.endsWith('\n')) s += '\n';
        walk(c);
        if (blk && !s.endsWith('\n')) s += '\n';
      }
    }
  })(n);
  return s.replace(/\u200b/g, '').replace(/\u00a0/g, ' ').replace(/\n$/, '');
}
function listMd(list, depth, out) {
  let i = 1; const pad = '    '.repeat(depth);
  for (const li of list.children) {
    if (isList(li)) { listMd(li, depth + 1, out); continue; }
    if (li.tagName !== 'LI') continue;
    const v = inl(li, true).replace(/\n/g, ' ').trim(), task = li.hasAttribute('data-task'), subs = [...li.children].filter(isList);
    if (!v && !subs.length) continue;
    out.push(pad + (task ? '- [' + (li.getAttribute('data-task') === '1' ? 'x' : ' ') + ']' : list.tagName === 'OL' ? (i++) + '.' : '-') + (v ? ' ' + v : ''));
    for (const s of subs) listMd(s, depth + 1, out);
  }
  return out;
}
function tableMd(t) {
  const rows = [...t.querySelectorAll('tr')].map(tr => [...tr.children].filter(c => c.tagName === 'TD' || c.tagName === 'TH').map(c => inl(c).trim().replace(/\n+/g, '<br>').replace(/\|/g, '\\|')));
  if (!rows.length || !rows[0].length) return '';
  const n = Math.max(...rows.map(r => r.length)), line = r => '| ' + Array.from({ length: n }, (_, i) => r[i] || '').join(' | ') + ' |';
  return [line(rows[0]), '| ' + Array(n).fill('---').join(' | ') + ' |', ...rows.slice(1).map(line)].join('\n');
}
export function htmlToMd(root) {
  const out = []; let run = null;
  const flush = () => { if (run) { const t = inl(run).replace(/\n+$/, ''); if (t.trim()) out.push(t.trim()); run = null; } };
  for (const n of [...root.childNodes]) {
    const t = n.nodeType === 1 ? n.tagName.toUpperCase() : '';
    if (t && SKIP.has(t)) continue;
    const known = t && (BLOCK.has(t) || /^H[4-6]$/.test(t));
    if (!known && t && n.querySelector(BLOCKISH)) { flush(); const v = htmlToMd(n); if (v) out.push(v); continue; }
    if (!known) { if (!run) run = document.createElement('div'); run.appendChild(n.cloneNode(true)); continue; }
    flush();
    if (/^H[1-6]$/.test(t)) { const v = inl(n).replace(/\n/g, ' ').trim(); if (v) out.push('#'.repeat(Math.min(3, +t[1])) + ' ' + v); }
    else if (t === 'BLOCKQUOTE') {
      const c = n.getAttribute('data-callout'), v = inl(n).split('\n').map(l => l.trim()).filter(Boolean);
      if (v.length) out.push((c != null ? ['[!' + (c || 'note') + ']'] : []).concat(v).map(l => '> ' + l).join('\n'));
    }
    else if (t === 'UL' || t === 'OL') { const ls = listMd(n, 0, []); if (ls.length) out.push(ls.join('\n')); }
    else if (t === 'PRE') { const v = preText(n); if (v.trim()) out.push('```' + (n.getAttribute('data-lang') || '') + '\n' + v + '\n```'); }
    else if (t === 'TABLE') { const v = tableMd(n); if (v) out.push(v); }
    else if (t === 'HR') out.push('---');
    else if (n.querySelector(BLOCKISH)) { const v = htmlToMd(n); if (v) out.push(v); }
    else { const v = inl(n).replace(/\n+$/, ''); if (v.trim()) out.push(v); }
  }
  flush();
  return out.join('\n\n');
}
function fixLi(li) {
  if (li.hasAttribute('data-task')) {
    let c = li.firstChild;
    if (!(c && c.nodeType === 1 && c.hasAttribute('data-check'))) {
      for (const x of [...li.children]) if (x.hasAttribute('data-check')) x.remove();
      li.setAttribute('data-task', '0');
      c = document.createElement('span'); c.setAttribute('data-check', ''); c.setAttribute('contenteditable', 'false');
      li.insertBefore(c, li.firstChild);
    }
    let own = '';
    for (let n = c.nextSibling; n && !isList(n); n = n.nextSibling) own += n.textContent;
    const nx = c.nextSibling;
    if (!own.replace(/\u200b/g, '').length && !(nx && nx.nodeType === 3 && nx.nodeValue === '\u200b')) li.insertBefore(document.createTextNode('\u200b'), nx);
    const second = c.nextSibling.nextSibling;
    if (!second || isList(second)) li.insertBefore(document.createElement('br'), second || null);
  } else {
    const f = li.firstChild;
    if (!f || isList(f)) li.insertBefore(document.createElement('br'), f);
  }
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

// Normalises the editor DOM after every change. Looks come from ED_CSS, so this only repairs structure.
export function styleize(root) {
  flatten(root);
  root.querySelectorAll('*').forEach(el => {
    if (!root.contains(el)) return;
    const t = el.tagName;
    if (t === 'FONT') { el.replaceWith(...el.childNodes); return; }
    if (el.hasAttribute('style')) el.removeAttribute('style');
    if (el.hasAttribute('data-s')) el.removeAttribute('data-s');
    if (t === 'SPAN') {
      if (el.hasAttribute('data-check')) { const li = el.parentNode; if (!li || li.tagName !== 'LI' || !li.hasAttribute('data-task') || li.firstChild !== el) el.remove(); }
      else if (el.hasAttribute('data-tag') && !/^#[\p{L}\p{N}_-]+$/u.test(el.textContent)) el.removeAttribute('data-tag');
      return;
    }
    if (t === 'LI') fixLi(el);
  });
  for (const c of root.children) if (!c.hasAttribute('dir')) c.setAttribute('dir', c.tagName === 'PRE' ? 'ltr' : 'auto');
  const last = root.lastElementChild;
  if (last && (last.tagName === 'PRE' || last.tagName === 'TABLE' || last.tagName === 'HR' || last.hasAttribute('data-callout'))) {
    const p = document.createElement('p'); p.setAttribute('dir', 'auto'); p.appendChild(document.createElement('br')); root.appendChild(p);
  }
}
// Markdown stripped to readable text, for excerpts, search and word counts.
export function plain(s) {
  return (s || '')
    .replace(/\\([\\`*_~=\[\]<|#])/g, (m, c) => String.fromCharCode(0xE000 + c.charCodeAt(0)))
    .replace(/^```.*$/gm, '')
    .replace(/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, '')
    .replace(/^\s*\|(.*)\|\s*$/gm, (m, r) => r.replace(/\s*\|\s*/g, '  '))
    .replace(/^>\s?\[![\w-]+\]\s*/gm, '')
    .replace(/^#{1,6}\s+|^>\s?|^\s*[-*+]\s+(\[[ xX]\]\s+)?|^\s*\d+[.)]\s+/gm, '')
    .replace(/^(-{3,}|\*{3,})$/gm, '')
    .replace(/<\/?u>/gi, '').replace(/<br\s*\/?>/gi, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|==|~~|`/g, '')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1$2')
    .replace(/[\uE000-\uE0FF]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xE000));
}
