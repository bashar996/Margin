// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import { mdToHtml, htmlToMd, styleize } from '../src/markdown.js';
import { seed } from '../src/content.js';

// Drives the editor's own methods against a real DOM, without mounting the whole app.
let C, ed;
const fails = [];
const eq = (name, got, want) => { if (got !== want) fails.push(name + ': got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want)); };
const load = md => { ed.innerHTML = mdToHtml(md); styleize(ed); C.loadedId = C.state.activeId; C.histReset(); };
const md = () => htmlToMd(ed);
const caret = (node, off, node2, off2) => { const r = document.createRange(); r.setStart(node, off); if (node2) r.setEnd(node2, off2); else r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
const txt = s => { const tw = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let n; while ((n = tw.nextNode())) if (n.nodeValue.includes(s)) return n; throw new Error('no text ' + s); };
const key = (k, o = {}) => { let pd = false; C.onEdKey({ key: k, code: o.code || '', metaKey: !!o.meta, ctrlKey: false, altKey: !!o.alt, shiftKey: !!o.shift, preventDefault() { pd = true; }, stopPropagation() {}, nativeEvent: {} }); return pd; };

beforeAll(async () => {
  Range.prototype.getBoundingClientRect = () => ({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 });
  Range.prototype.getClientRects = () => [];
  const { default: App } = await import('../src/App.jsx');
  C = new App({ initial: { entries: seed(), meta: { seedV2: true }, history: {}, days: [], settings: {} } });
  C.setState = function (p, cb) { const v = typeof p === 'function' ? p(this.state) : p; this.state = { ...this.state, ...v }; if (cb) cb(); };
  C.persist = () => {};
  document.body.innerHTML = '<div id="col"><div id="ed" contenteditable="true"></div></div>';
  ed = document.getElementById('ed'); ed.focus = () => {};
  C.editorRef.current = ed; C.colRef.current = document.getElementById('col');
});

const section = (name, fn) => it(name, () => { fails.length = 0; fn(); expect(fails).toEqual([]); });

describe('editor operations', () => {
  section('nesting with Tab and Shift+Tab, and undo', () => {
    load('- a\n- b\n- c');
    caret(txt('b'), 1); key('Tab');
    eq('indent', md(), '- a\n    - b\n- c');
    caret(txt('c'), 0); key('Tab');
    eq('indent2', md(), '- a\n    - b\n    - c');
    caret(txt('c'), 0); key('Tab');
    eq('indent3', md(), '- a\n    - b\n        - c');
    caret(txt('b'), 0); key('Tab', { shift: true });
    eq('outdent keeps child', md(), '- a\n- b\n    - c');
    C.histGo(-1); eq('undo', md(), '- a\n    - b\n        - c');
    C.histGo(1); eq('redo', md(), '- a\n- b\n    - c');
  });
  section('nesting several items at once', () => {
    load('- a\n- b\n- c\n- d');
    caret(txt('b'), 0, txt('c'), 1); key('Tab');
    eq('multi indent', md(), '- a\n    - b\n    - c\n- d');
    caret(txt('b'), 0, txt('c'), 1); key('Tab', { shift: true });
    eq('multi outdent', md(), '- a\n- b\n- c\n- d');
  });
  section('nested checklists and Backspace', () => {
    load('- [ ] one\n- [x] two');
    caret(txt('two'), 0); key('Tab');
    eq('task nest', md(), '- [ ] one\n    - [x] two');
    caret(txt('two'), 0); key('Backspace');
    eq('task bksp outdent', md(), '- [ ] one\n- [x] two');
    caret(txt('two'), 0); key('Backspace');
    eq('task bksp lift', md(), '- [ ] one\n\ntwo');
  });
  section('list buttons across several paragraphs', () => {
    load('one\n\ntwo\n\nthree');
    caret(txt('one'), 0, txt('three'), 2); C.list('ol');
    eq('to ol', md(), '1. one\n2. two\n3. three');
    caret(txt('two'), 1); C.task();
    eq('one task', md(), '- one\n- [ ] two\n- three');
    caret(txt('one'), 0, txt('three'), 2); C.list('ul');
    eq('to ul', md(), '- one\n- two\n- three');
    caret(txt('one'), 0, txt('three'), 2); C.list('ul');
    eq('toggle off', md(), 'one\n\ntwo\n\nthree');
  });
  section('turning blocks into other types', () => {
    load('one *it*\n\ntwo');
    caret(txt('one'), 1); C.setBlock('h1');
    eq('h1 keeps marks', md(), '# one *it*\n\ntwo');
    caret(txt('one'), 0, txt('two'), 2); C.setBlock('callout');
    eq('callout merge', md(), '> [!note]\n> one *it*\n> two');
    caret(txt('one'), 1); C.setBlock('quote');
    eq('quote', md(), '> one *it*\n> two');
    caret(txt('one'), 1); C.setBlock('quote', null, true);
    eq('quote toggle', md(), 'one *it*\ntwo');
    caret(txt('one'), 1); C.setBlock('code');
    eq('code', md(), '```\none it\ntwo\n```');
    key('Enter'); eq('code enter', md(), '```\none it\ntwo\n\n```');
    load('- a\n    - b\n    - c\n- d');
    caret(txt('b'), 0); C.setBlock('h2');
    eq('nested li -> h2', md(), '- a\n\n## b\n\n- c\n- d');
  });
  section('tables', () => {
    load('x');
    caret(txt('x'), 1); C.insertBlock('table');
    eq('table insert', md(), 'x\n\n|  |  |  |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |');
    load('| A | B |\n| --- | --- |\n| 1 | 2 |');
    caret(txt('2'), 1); key('Tab');
    eq('tab adds row', md(), '| A | B |\n| --- | --- |\n| 1 | 2 |\n|  |  |');
    caret(txt('A'), 1); C.tableOp('col');
    eq('add col', md(), '| A |  | B |\n| --- | --- | --- |\n| 1 |  | 2 |\n|  |  |  |');
    caret(txt('A'), 1); C.tableOp('delRow');
    eq('del header', md(), '| 1 |  | 2 |\n| --- | --- | --- |\n|  |  |  |');
    caret(txt('1'), 1); C.tableOp('delCol');
    eq('del col', md(), '|  | 2 |\n| --- | --- |\n|  |  |');
    caret(txt('2'), 1); key('Enter'); key('Enter');
    eq('enter adds row', md(), '|  | 2 |\n| --- | --- |\n|  |  |\n|  |  |');
    caret(txt('2'), 1); C.tableOp('del'); eq('del table', md(), '');
  });
  section('type to format', () => {
    load('x'); ed.innerHTML = '<p>hello **bold**</p>'; C.histReset();
    caret(txt('hello'), 14); C.onEdInput({ nativeEvent: { inputType: 'insertText' } });
    eq('rule bold', ed.firstChild.innerHTML.replace(/​/g, ''), 'hello <b>bold</b>');
    C.histGo(-1); eq('rule undo', ed.firstChild.textContent, 'hello **bold**');
    ed.innerHTML = '<p>wait--</p>'; caret(ed.firstChild.firstChild, 6); C.onEdInput({ nativeEvent: { inputType: 'insertText' } });
    eq('dash', ed.firstChild.textContent, 'wait—');
    ed.innerHTML = '<p>**bold*</p>'; caret(ed.firstChild.firstChild, 7); C.onEdInput({ nativeEvent: { inputType: 'insertText' } });
    eq('no early italic', ed.firstChild.innerHTML, '**bold*');
  });
  section('leaving a quote with Enter', () => {
    load('> line');
    caret(txt('line'), 4);
    ed.firstChild.appendChild(document.createElement('br')); ed.firstChild.appendChild(document.createElement('br'));
    caret(ed.firstChild, 2); key('Enter');
    eq('quote exit', ed.innerHTML.replace(/ dir="auto"/g, ''), '<blockquote>line</blockquote><p><br></p>');
  });
  section('italic inside a quote', () => {
    load('> a quote here');
    const t = txt('a quote here'); caret(t, 2, t, 7); C.mark('italic');
    eq('italic in quote', md(), '> a *quote* here');
  });
  section('Enter on an empty nested item', () => {
    load('- a\n    - b');
    const li = ed.querySelector('li li'); li.textContent = ''; li.appendChild(document.createElement('br')); caret(li, 0); key('Enter');
    eq('empty nested enter', ed.querySelectorAll('ul').length, 1);
  });
  section('paste keeps structure', () => {
    load('x');
    caret(txt('x'), 1);
    let pasted = null; C.cmd = (c, v) => { pasted = [c, v]; };
    C.onEdPaste({ preventDefault() {}, clipboardData: { getData: t2 => (t2 === 'text/html' ? '<h2>T</h2><ul><li>a<ul><li><b>b</b></li></ul></li></ul>' : 'T\na\nb') } });
    eq('paste', pasted[1], '<h2>T</h2><ul><li>a<ul><li><b>b</b></li></ul></li></ul>');
  });
});

describe('text size', () => {
  it('sets the scale every font size follows', () => {
    const app = C;
    app.state.settings = { ...app.state.settings, textSize: 'Large' };
    app.applyTheme();
    expect(document.documentElement.style.getPropertyValue('--fz')).toBe('1.15');
    app.state.settings = { ...app.state.settings, textSize: 'Small' };
    app.applyTheme();
    expect(document.documentElement.style.getPropertyValue('--fz')).toBe('0.9');
    app.state.settings = { ...app.state.settings, textSize: undefined };
    app.applyTheme();
    expect(document.documentElement.style.getPropertyValue('--fz')).toBe('1');
  });
});
