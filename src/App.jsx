import React from 'react';
import {
  KINDS, HORIZONS, PROMPTS, SOUNDS, DAY, THEMES, THEME_CARDS, FONT_OPTIONS, TEXT_SIZES, textScale, DEFAULT_SETTINGS, TOGGLES, SLASH, GLYPHS, TONES, TEXT_GLYPH,
  seed, extraSeed, settleSamples, seedHist, tagsOf, progOf, wc, dayKey, fmtTime, dateLabel,
} from './content.js';

// A font size in px that follows the Text size setting (`--fz`, set in applyTheme).
// Every font size in the app goes through this, so the three presets scale all text and nothing else.
const z = n => 'calc(' + n + 'px * var(--fz, 1))';
import { mdToHtml, htmlToMd, styleize, plain, esc, inl, preText, isList, safeUrl, ED_CSS } from './markdown.js';
import { store, platform } from './store.js';
import { Ambient } from './sound.js';
import { Sync } from './sync.js';
import { MAX_COMMIT } from './syncCore.js';
import * as Icon from './icons.jsx';

const isMac = platform === 'darwin';
const isWeb = platform === 'web';
const MOD = isMac || isWeb ? '⌘' : 'Ctrl+';
const SHIFT_MOD = isMac || isWeb ? '⇧⌘' : 'Ctrl+Shift+';
const ACT_KEYS = ['bold', 'italic', 'underline', 'strike', 'mark', 'code', 'quote', 'ul', 'ol', 'task', 'link'];
// Typed shorthand that turns into typography, and Markdown that formats as its closing mark is typed.
const TYPO = [[/[^\s-]--$/, 2, '\u2014'], [/\S\s--\s$/, 3, '\u2014 '], [/(^|[^.])\.\.\.$/, 3, '\u2026'], [/->$/, 2, '\u2192']];
const IRULES = [
  [/()\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/, 'b'],
  [/(^|[^*])\*([^*\s](?:[^*]*[^*\s])?)\*$/, 'i'],
  [/(^|[^\p{L}\p{N}_])_([^_\s](?:[^_]*[^_\s])?)_$/u, 'i'],
  [/()~~([^~\s](?:[^~]*[^~\s])?)~~$/, 's'],
  [/()==([^=\s](?:[^=]*[^=\s])?)==$/, 'mark'],
  [/()`([^`]+)`$/, 'code'],
  [/()\[([^\]]+)\]\(([^)\s]+)\)$/, 'a'],
];
const BLK_TAGS = ['P', 'DIV', 'LI', 'H1', 'H2', 'H3', 'BLOCKQUOTE'];
const SNAP_EVERY = 3 * 60 * 1000, MAX_SNAPS = 40;

const S = {
  label: { fontSize: z(11), letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink3)' },
  iconBtn: { width: 30, height: 30, display: 'grid', placeItems: 'center', border: 'none', background: 'transparent', borderRadius: 7, cursor: 'pointer', color: 'var(--ink2)' },
  tbBtn: { width: 30, height: 30, display: 'grid', placeItems: 'center', border: 'none', borderRadius: 7, cursor: 'pointer' },
  tbSep: { width: 1, height: 16, margin: '0 4px', background: 'var(--line)' },
  segment: { display: 'flex', gap: 2, padding: 3, borderRadius: 9, background: 'var(--hover)' },
  segOn: { background: 'var(--raised)', color: 'var(--ink)', boxShadow: '0 1px 2px rgba(0,0,0,0.08), 0 0 0 0.5px var(--line)' },
  segOff: { background: 'transparent', color: 'var(--ink2)', boxShadow: 'none' },
  writing: { fontFamily: 'var(--write-font)', fontSize: z(19), lineHeight: 1.75 },
  popover: { borderRadius: 12, background: 'var(--raised)', boxShadow: '0 0 0 1px var(--line), 0 16px 40px -12px rgba(20,16,12,0.35)' },
  modal: { borderRadius: 14, background: 'var(--paper)', boxShadow: '0 0 0 1px var(--line), 0 24px 60px -16px rgba(20,16,12,0.4)' },
  scrim: { position: 'absolute', inset: 0, zIndex: 10, display: 'grid', placeItems: 'center', background: 'var(--scrim)' },
  dot: { width: 3, height: 3, borderRadius: '50%', background: 'var(--ink3)' },
  coverBtn: { height: 28, padding: '0 12px', border: 'none', borderRadius: 7, cursor: 'pointer', fontSize: z(12.5), background: 'var(--raised)', color: 'var(--ink2)', boxShadow: '0 1px 3px rgba(0,0,0,0.12), 0 0 0 0.5px var(--line)' },
  addBtn: { display: 'flex', alignItems: 'center', gap: 7, height: 28, padding: '0 10px', border: 'none', borderRadius: 7, background: 'transparent', cursor: 'pointer', fontSize: z(13), color: 'var(--ink3)' },
};

// Space for the real macOS traffic lights, which sit where the design draws its dots.
const TrafficLightSpace = () => <div style={{ width: 52, height: 12, flexShrink: 0 }} />;
const CloseButton = ({ onClick }) => <button className="h-icon" onClick={onClick} title="Close (Esc)" style={S.iconBtn}><Icon.Close /></button>;
const stop = e => e.stopPropagation();
// One small page per entry, ticked as it gets its new key.
const Tiles = ({ total, done, color }) => (
  <span role="img" aria-label={done + ' of ' + total + ' entries'} style={{ display: 'grid', gridTemplateColumns: 'repeat(16, 19.8px)', gap: 6, maxHeight: 150, overflow: 'hidden', padding: 1, margin: -1 }}>
    {Array.from({ length: Math.min(total, 80) }, (_, i) => {
      const on = i < Math.floor(done * Math.min(total, 80) / total);
      return (
        <span key={i} style={{ width: 19.8, height: 25.2, borderRadius: 3.6, background: on ? color : 'var(--raised)', boxShadow: '0 0 0 1px ' + (on ? color : 'color-mix(in srgb, var(--ink) 22%, transparent)'), display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2.7, color: '#FFFFFF' }}>
          {on ? <Icon.Check size={13} width={3} /> : [10.8, 8.1, 9.9].map(w => <i key={w} style={{ width: w, height: 1.35, borderRadius: 1, background: 'color-mix(in srgb, var(--ink) 24%, transparent)' }} />)}
        </span>
      );
    })}
  </span>
);
const pct = p => Math.round(p.done / p.total * 100) + '%';
const kindOf = e => KINDS.find(x => x.id === e.kind) || KINDS[0];
const slug = s => ((s || 'entry').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'entry');

// `block` items are hidden while the selection is inside a table cell.
const TOOLBAR = [
  { key: 'turn', block: true },
  { sep: true, block: true },
  { key: 'bold', title: `Bold  ${MOD}B`, style: { fontSize: z(15), fontWeight: 700 }, content: 'B' },
  { key: 'italic', title: `Italic  ${MOD}I`, style: { fontFamily: 'var(--f-text)', fontStyle: 'italic', fontSize: z(17) }, content: 'I' },
  { key: 'underline', title: `Underline  ${MOD}U`, style: { fontSize: z(15), textDecoration: 'underline', textUnderlineOffset: 3 }, content: 'U' },
  { key: 'strike', title: `Strikethrough  ${SHIFT_MOD}X`, style: { fontSize: z(15), textDecoration: 'line-through' }, content: 'S' },
  { key: 'mark', title: `Highlight  ${SHIFT_MOD}H`, content: <span style={{ fontSize: z(13), fontWeight: 600, lineHeight: 1, padding: '2px 4px', borderRadius: 3, background: 'var(--sel)' }}>A</span> },
  { key: 'code', title: `Inline code  ${MOD}E`, content: <Icon.Code /> },
  { sep: true, block: true },
  { key: 'quote', block: true, title: 'Quote', style: { fontFamily: 'var(--f-display)', fontSize: z(24), lineHeight: 1, paddingTop: 9 }, content: '“' },
  { key: 'ul', block: true, title: `Bulleted list  ${SHIFT_MOD}8`, content: <Icon.Bullets /> },
  { key: 'ol', block: true, title: `Numbered list  ${SHIFT_MOD}7`, content: <Icon.Numbers /> },
  { key: 'task', block: true, title: `Checklist  ${SHIFT_MOD}9`, content: <Icon.Checklist /> },
  { sep: true },
  { key: 'link', title: `Link  ${MOD}K`, content: <Icon.Link size={15} /> },
];

const SHORTCUTS = [
  ['#', 'Heading'], ['##', 'Subheading'], ['>', 'Quote'], ['-', 'List'], ['1.', 'Numbered list'], ['[]', 'Checklist'],
  ['```', 'Code block'], ['---', 'Divider, then Enter'], ['Tab', 'Nest a list item'], ['⇧Tab', 'Lift it back out'],
  ['**b**', 'Bold as you type'], ['*i*', 'Italic as you type'], [MOD + 'B', 'Bold'], [MOD + 'I', 'Italic'],
  [MOD + 'U', 'Underline'], [MOD + 'E', 'Inline code'], [SHIFT_MOD + 'H', 'Highlight'], [SHIFT_MOD + 'X', 'Strikethrough'],
  [MOD + 'K', 'Link'], ['[[', 'Link an entry'], [MOD + '↵', 'Leave a table or code'], [MOD + 'Z', 'Undo'],
  [MOD + 'P', 'Quick switcher'], ['/', 'Every block type'],
];

// @font-face rules of the bundled fonts, with absolute URLs, for the PDF export page.
function fontFaceCss() {
  const out = [];
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch { continue; }
    for (const r of rules) {
      if (r.constructor.name !== 'CSSFontFaceRule') continue;
      out.push(r.cssText.replace(/url\("?([^")]+)"?\)/g, (_, u) => 'url("' + new URL(u, sheet.href || location.href).href + '")'));
    }
  }
  return out.join('\n');
}

export default class App extends React.Component {
  editorRef = React.createRef();
  titleRef = React.createRef();
  scrollRef = React.createRef();
  colRef = React.createRef();
  linkRef = React.createRef();
  wrapRef = React.createRef();
  moreRef = React.createRef();
  soundRef = React.createRef();
  swRef = React.createRef();
  swListRef = React.createRef();
  verRef = React.createRef();
  slashRef = React.createRef();
  pickerRef = React.createRef();
  fileRef = React.createRef();
  syncRef = React.createRef();
  ambient = new Ambient();

  constructor(props) {
    super(props);
    const init = props.initial;
    let entries = init.entries;
    this.meta = init.meta || {};
    if (!Array.isArray(entries) || !entries.length) { entries = seed(); this.meta.seedV2 = true; this.seeded = true; }
    if (!this.meta.seedV2) {
      entries = [...entries];
      for (const x of extraSeed()) if (!entries.some(e => e.id === x.id)) entries.push(x);
      this.meta.seedV2 = true; this.seeded = true;
    }
    // Samples deleted here stay deleted, and untouched ones never count as newer than anything.
    const gone = this.meta.tombstones || {};
    entries = settleSamples(entries).filter(e => !(e.updated === 0 && gone[e.id] != null));
    if (!entries.length) entries = [{ id: 'e' + Date.now(), kind: 'reflection', horizon: 'This year', created: Date.now(), updated: Date.now(), title: '', body: '' }];
    entries.sort((a, b) => b.created - a.created);
    this.hist = init.history && typeof init.history === 'object' ? init.history : seedHist(entries);
    this.days = new Set(Array.isArray(init.days) ? init.days : []);
    const settings = { ...DEFAULT_SETTINGS, ...(init.settings || {}) };
    this.state = {
      entries, activeId: entries[0].id, filter: 'all', query: '', focus: false, saving: false, settings, settingsOpen: false,
      tb: null, tbl: null, slash: null, picker: null, headHover: false, coverHover: false, tag: null, showArchived: false,
      moreOpen: false, soundOpen: false, sound: 'off', switcherOpen: false, swQuery: '', swI: 0, streakOpen: false,
      historyOpen: false, verSel: 0, hand: null, drop: null, tocActive: 0, tocHover: false,
      sync: { state: 'unavailable' }, pass1: '', pass2: '', passError: null, passBusy: false, passShow: false, passForm: false, signOutAsk: false,
    };
    this.meta.tombstones = this.meta.tombstones || {};
    for (const k of ['onEdKey', 'onEdInput', 'onEdPaste', 'onEdMouseDown']) this[k] = this[k].bind(this);
  }

  componentDidMount() {
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch {}
    if (!document.getElementById('mg-ed-css')) { const st = document.createElement('style'); st.id = 'mg-ed-css'; st.textContent = ED_CSS; document.head.appendChild(st); }
    if (this.seeded) { store.save('entries', this.state.entries); store.save('meta', this.meta); }
    this.applyTheme();
    this.loadEditor();
    this.sync = new Sync({
      bridge: window.margin,
      getLocal: () => ({ entries: this.state.entries, tombstones: this.meta.tombstones }),
      apply: p => this.applyRemote(p),
      onChange: sync => this.setState({ sync }),
      flush: () => this.flushEntries(),
    });
    this.offMenu = store.onMenu(cmd => {
      if (cmd === 'new') this.newEntry();
      else if (cmd === 'focus') this.toggleFocus();
      else if (cmd === 'settings') this.setState(s => ({ settingsOpen: !s.settingsOpen }));
      else if (cmd === 'switcher') this.toggleSwitcher();
      else if (cmd === 'undo' || cmd === 'redo') {
        // The editor keeps its own history; every other field uses the browser's.
        // If the keystroke already reached the editor, the menu must not undo a second time.
        if (Date.now() - (this.undoKeyAt || 0) < 120) return;
        const ed = this.editorRef.current;
        if (ed && ed.contains(document.activeElement)) this.histGo(cmd === 'undo' ? -1 : 1); else document.execCommand(cmd);
      }
    });
    this.onKey = e => {
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), st = this.state;
      // In Electron, ⌘N / ⌘. / ⌘, / ⌘P come through the app menu instead.
      if (isWeb && mod && k === 'n') { e.preventDefault(); this.newEntry(); }
      else if (mod && (e.key === '\\' || (isWeb && e.key === '.'))) { e.preventDefault(); this.toggleFocus(); }
      else if (isWeb && mod && e.key === ',') { e.preventDefault(); this.setState(s => ({ settingsOpen: !s.settingsOpen })); }
      else if (isWeb && mod && k === 'p') { e.preventDefault(); this.toggleSwitcher(); }
      else if (e.key !== 'Escape') return;
      else if (st.signOutAsk) this.setState({ signOutAsk: false });
      else if (st.settingsOpen) this.closeSettings();
      else if (st.switcherOpen) this.setState({ switcherOpen: false });
      else if (st.historyOpen) this.setState({ historyOpen: false });
      else if (st.streakOpen) this.setState({ streakOpen: false });
      else if (st.moreOpen || st.soundOpen) this.setState({ moreOpen: false, soundOpen: false });
      else if (st.picker) this.setState({ picker: null });
      else if (st.focus && !st.tb && !st.slash) this.setState({ focus: false });
    };
    this.onSelChange = () => {
      if (this.state.slash) {
        const sel = getSelection(), turn = this.state.slash.mode === 'turn';
        if (!sel.rangeCount || (turn ? sel.isCollapsed : !sel.isCollapsed) || !(this.slashBlk && this.slashBlk.contains(sel.anchorNode))) this.setState({ slash: null });
      }
      this.applyDim(); this.typewriter();
      if (this.state.tb && this.state.tb.linking) return; this.updateToolbar();
    };
    // Outside clicks close the pickers, entry menu and sound popover, but not their own triggers.
    this.onDocDown = e => {
      const t = e.target;
      for (const [k, ref, trigger] of [['picker', this.pickerRef, '[data-picker-trigger]'], ['moreOpen', this.moreRef, '[data-menu-trigger]'], ['soundOpen', this.soundRef, '[data-sound-trigger]']]) {
        if (!this.state[k]) continue;
        if (ref.current && ref.current.contains(t)) continue;
        if (t.closest && t.closest(trigger)) continue;
        this.setState({ [k]: k === 'picker' ? null : false });
      }
    };
    this.onUnload = () => { if (this.pending) { clearTimeout(this.t); store.saveSync('entries', this.pending); this.pending = null; } };
    document.addEventListener('mousedown', this.onDocDown);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('beforeunload', this.onUnload);
    document.addEventListener('selectionchange', this.onSelChange);
  }
  componentDidUpdate(pp, ps) {
    // Keep the whole Sync section in view as its steps change height.
    const step = s => (s.passForm ? 'form' : '') + (s.sync.change ? s.sync.change.step : '');
    if (step(ps) !== step(this.state) && this.syncRef.current) this.syncRef.current.scrollIntoView({ block: 'nearest' });
    this.afterUpdate(ps);
    this.applyTheme();
    if (this.loadedId !== this.state.activeId) {
      this.loadEditor();
      if (this.scrollRef.current) this.scrollRef.current.scrollTop = 0;
      if (this.state.tb || this.state.tbl || this.state.slash || this.state.picker) this.setState({ tb: null, tbl: null, slash: null, picker: null });
    }
    const sl = this.state.slash;
    if (sl && (!ps.slash || ps.slash.i !== sl.i)) this.keepVisible(this.slashRef.current);
  }
  afterUpdate(ps) {
    this.applyDim();
    if (this.state.switcherOpen && ps.swI !== this.state.swI) this.keepVisible(this.swListRef.current);
    const V = this.verRef.current;
    if (V && this.state.historyOpen) {
      const v = this.versionAt(), k = this.state.activeId + ':' + this.state.verSel + ':' + v.body.length;
      if (this.verKey !== k) { this.verKey = k; V.innerHTML = mdToHtml(v.body); styleize(V); }
    } else this.verKey = null;
  }
  // Scrolls a list so its row marked data-on="1" stays visible.
  keepVisible(list) {
    const a = list && list.querySelector('[data-on="1"]'); if (!a) return;
    if (a.offsetTop < list.scrollTop) list.scrollTop = a.offsetTop - 6;
    else if (a.offsetTop + a.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = a.offsetTop + a.offsetHeight - list.clientHeight + 6;
  }
  componentWillUnmount() {
    this.ambient.stop();
    this.offMenu && this.offMenu();
    document.removeEventListener('mousedown', this.onDocDown);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('beforeunload', this.onUnload);
    document.removeEventListener('selectionchange', this.onSelChange);
    this.onUnload();
  }

  applyTheme() {
    const el = document.documentElement;
    const s = this.state.settings;
    const t = THEMES[s.theme] || THEMES.Paper;
    for (const k in t) el.style.setProperty(k, t[k]);
    el.style.setProperty('--write-font', s.font === 'Sans' ? 'var(--f-ui)' : 'var(--f-text)');
    el.style.setProperty('--fz', String(textScale(s.textSize)));
    el.style.colorScheme = s.theme === 'Night' ? 'dark' : 'light';
  }
  active() { return this.state.entries.find(e => e.id === this.state.activeId); }
  toggleFocus() { this.setState(s => ({ focus: !s.focus })); }
  loadEditor() {
    const ed = this.editorRef.current, a = this.active(); if (!ed) return;
    this.loadedId = this.state.activeId;
    ed.innerHTML = mdToHtml(a ? a.body : '');
    styleize(ed);
    this.curCell = null;
    this.histReset();
  }
  // force: record this change as its own undo step. noHist: don't record it (used while undoing).
  afterEdit(force, noHist) {
    const ed = this.editorRef.current; if (!ed) return;
    styleize(ed);
    this.fixTaskCaret();
    if (this.loadedId !== this.state.activeId) return this.loadEditor();
    const body = htmlToMd(ed), a = this.active();
    if (a && body !== a.body) this.update({ body });
    if (!noHist) this.histPush(force);
    this.updateToolbar();
    if (this.slashOff) return;
    if (this.slashPending) { const m = this.slashPending; this.slashPending = false; this.openSlash(m); }
    else if (this.state.slash) this.syncSlash();
  }
  // Keeps the caret after a checklist item's checkbox, never in front of it.
  fixTaskCaret() {
    const sel = getSelection(); if (!sel.rangeCount || !sel.isCollapsed) return;
    const r = sel.getRangeAt(0); let li = r.startContainer;
    if (li.nodeType === 3) { if (li.nodeValue !== '​' || r.startOffset === 1) return; li = li.parentNode; }
    if (li.nodeType !== 1) return;
    if (li.hasAttribute('data-check')) li = li.parentNode;
    if (li.tagName !== 'LI' || !li.hasAttribute('data-task')) return;
    const c = li.firstChild;
    if (!c || c.nodeType !== 1 || !c.hasAttribute('data-check')) return;
    const nx = c.nextSibling, zw = nx && nx.nodeType === 3 && nx.nodeValue === '​';
    if (r.startContainer === li && r.startOffset > 1) return;
    if (r.startContainer === li && r.startOffset === 1 && !zw) return;
    const nr = document.createRange();
    if (nx && nx.nodeType === 3) nr.setStart(nx, zw ? 1 : 0); else nr.setStartAfter(c);
    nr.collapse(true);
    sel.removeAllRanges(); sel.addRange(nr);
  }
  setSetting(k, v) {
    const settings = { ...this.state.settings, [k]: v };
    this.setState({ settings });
    store.save('settings', settings);
  }
  persist(entries) {
    clearTimeout(this.t);
    this.pending = entries;
    this.setState({ saving: true });
    this.t = setTimeout(async () => {
      this.pending = null;
      try { await store.save('entries', entries); } catch (e) { console.error('Could not save entries', e); }
      if (!this.pending) this.setState({ saving: false });
      if (this.sync) this.sync.pushLocal();
    }, 600);
  }
  /** Writes edits still waiting for the save timer to disk now. */
  async flushEntries() {
    if (!this.pending) return;
    clearTimeout(this.t);
    const entries = this.pending;
    await store.save('entries', entries);
    if (this.pending === entries) { this.pending = null; this.setState({ saving: false }); }
  }
  update(patch) {
    const cur = this.active();
    if (cur && ('body' in patch || 'title' in patch)) { this.snap(cur); this.logDay(); }
    const entries = this.state.entries.map(e => e.id === this.state.activeId ? { ...e, ...patch, updated: Date.now() } : e);
    this.setState({ entries }); this.persist(entries);
  }
  focusEditor(atEnd) {
    const ed = this.editorRef.current; if (!ed) return;
    ed.focus();
    const r = document.createRange(); r.selectNodeContents(ed); r.collapse(!atEnd);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }
  newEntry(title = '', kind) {
    const k = kind || (this.state.filter !== 'all' ? this.state.filter : 'reflection');
    const e = { id: 'e' + Date.now(), kind: k, horizon: 'This year', created: Date.now(), updated: Date.now(), title, body: '' };
    const entries = [e, ...this.state.entries];
    if (this.state.settingsOpen) this.closeSettings();
    this.setState({ entries, activeId: e.id, query: '', showArchived: false }); this.persist(entries);
    setTimeout(() => this.focusEditor(false), 40);
  }
  deleteEntry() {
    const { entries, activeId } = this.state;
    const i = entries.findIndex(e => e.id === activeId);
    const rest = entries.filter(e => e.id !== activeId);
    // Remember the deletion so sync removes it everywhere and it doesn't come back.
    this.meta.tombstones = { ...this.meta.tombstones, [activeId]: Date.now() };
    store.save('meta', this.meta);
    if (!rest.length) { this.setState({ entries: [] }, () => this.newEntry()); return; }
    this.setState({ entries: rest, activeId: rest[Math.min(i, rest.length - 1)].id }); this.persist(rest);
  }

  // ---------- sync ----------

  /** Applies changes from another device. A local version that lost to a newer one is kept in version history. */
  applyRemote(p) {
    const byId = new Map(this.state.entries.map(e => [e.id, e]));
    for (const old of p.overwritten) this.snap(old, true);
    const tombstones = { ...this.meta.tombstones };
    for (const r of p.upserts) {
      const next = { ...r }, cur = byId.get(r.id);
      if (next.coverNotSynced) { delete next.coverNotSynced; if (cur && cur.cover) next.cover = cur.cover; }
      byId.set(r.id, next);
      delete tombstones[r.id];
    }
    for (const d of p.deletes) { byId.delete(d.id); tombstones[d.id] = d.updated; }
    for (const id of p.drops || []) byId.delete(id);
    this.meta.tombstones = tombstones;
    store.save('meta', this.meta);
    const entries = [...byId.values()].sort((a, b) => b.created - a.created);
    if (!entries.length) { this.setState({ entries: [] }, () => this.newEntry()); return; }
    let activeId = this.state.activeId;
    if (!byId.has(activeId)) activeId = entries[0].id;
    if (p.upserts.some(u => u.id === activeId)) this.loadedId = null; // show the new text
    this.setState({ entries, activeId });
    this.persist(entries);
  }

  passProblem(pass1, pass2) {
    return pass1.length < 8 ? 'Use at least 8 characters.' : pass1 !== pass2 ? 'The two passphrases don’t match.' : null;
  }
  async submitPassphrase(isNew) {
    const { pass1, pass2 } = this.state;
    const problem = isNew && this.passProblem(pass1, pass2);
    if (problem) return this.setState({ passError: problem });
    if (!pass1) return;
    this.setState({ passBusy: true, passError: null });
    try {
      await (isNew ? this.sync.createPassphrase(pass1) : this.sync.unlock(pass1));
      this.setState({ pass1: '', pass2: '', passShow: false });
    } catch (e) {
      this.setState({ passError: e.message || String(e) });
    } finally {
      this.setState({ passBusy: false });
    }
  }

  /** Forgets anything typed. The passphrase only ever lives in these fields. */
  clearPassForm() { this.setState({ passForm: false, pass1: '', pass2: '', passError: null, passShow: false }); }
  closeSettings() {
    this.setState({ settingsOpen: false, signOutAsk: false });
    this.clearPassForm();
    if (this.sync) this.sync.dismissChange();
  }
  async changePassphrase() {
    const { pass1, pass2 } = this.state;
    const problem = this.passProblem(pass1, pass2);
    if (problem) return this.setState({ passError: problem });
    this.setState({ passForm: false, passShow: false });
    await this.sync.setPassphrase(pass1);
    // Kept only for Try again after a stop.
    if (this.state.sync.change?.step !== 'failed') this.clearPassForm();
  }
  tryChangeAgain() {
    this.sync.dismissChange();
    if (this.state.pass1) this.changePassphrase(); else this.setState({ passForm: true });
  }

  renderSync() {
    const { sync, pass1, pass2, passError, passBusy, passShow, passForm } = this.state;
    const sub = { fontSize: z(12), lineHeight: 1.45, color: 'var(--ink2)' };
    const title = { fontFamily: 'var(--f-display)', fontSize: z(24), lineHeight: 28 / 24, textWrap: 'balance' };
    const btn = { alignSelf: 'flex-start', flex: 'none', height: 34, padding: '0 14px', border: 'none', borderRadius: 8, background: 'var(--ink)', color: 'var(--paper)', fontSize: z(13), fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 7, whiteSpace: 'nowrap' };
    const quiet = { ...btn, background: 'var(--hover)', color: 'var(--ink)' };
    const link = { flex: 'none', border: 'none', background: 'transparent', padding: '6px 0', cursor: 'pointer', fontSize: z(12.5), color: 'var(--ink2)' };
    const input = { width: '100%', height: 36, padding: '0 40px 0 12px', border: 'none', borderRadius: 8, background: 'var(--hover)', fontSize: z(13.5) };
    const row = { display: 'flex', alignItems: 'center', gap: 16 };
    const problem = text => <div role="alert" style={{ ...sub, color: 'var(--accent)' }}>{text}</div>;
    const signOut = <button type="button" className="h-ink" onClick={() => this.sync.signOut()} style={link}>Sign out</button>;
    const askSignOut = <button type="button" className="h-ink" onClick={() => this.setState({ signOutAsk: true })} style={link}>Sign out</button>;
    const field = (k, label, props) => (
      <span style={{ position: 'relative', display: 'block' }}>
        <input className="mg-pass" type={passShow ? 'text' : 'password'} value={this.state[k]} aria-label={label} placeholder={label} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
          onChange={e => this.setState({ [k]: e.target.value, passError: null })} style={input} {...props} />
        {k === 'pass1' && <button type="button" className="h-ink" aria-label={passShow ? 'Hide passphrase' : 'Show passphrase'} aria-pressed={passShow} onClick={() => this.setState({ passShow: !passShow })}
          style={{ position: 'absolute', right: 2, top: 0, width: 36, height: 36, border: 'none', background: 'transparent', padding: 0, display: 'grid', placeItems: 'center', cursor: 'pointer', color: 'var(--ink2)' }}><Icon.Eye off={passShow} /></button>}
      </span>
    );

    let body;
    const change = sync.change;
    if (change) body = this.renderPassChange(change, { sub, title, btn, link, row });
    else if (passForm && ['ready', 'syncing', 'error'].includes(sync.state)) {
      body = <form onSubmit={e => { e.preventDefault(); this.changePassphrase(); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={title}>Choose a new passphrase</div>
        {field('pass1', 'New passphrase', { autoFocus: true })}
        {field('pass2', 'Repeat it')}
        {passError && problem(passError)}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', borderRadius: 9, background: 'color-mix(in srgb, var(--accent) 11%, transparent)' }}>
          <span style={{ color: 'var(--accent)' }}><Icon.Pencil /></span>
          <span style={{ fontSize: z(13), lineHeight: 1.4, fontWeight: 500 }}>Write it down first. Margin can’t show it later.</span>
        </div>
        <div style={row}>
          <button type="submit" style={btn}>Set passphrase</button>
          <button type="button" className="h-ink" onClick={() => this.clearPassForm()} style={link}>Cancel</button>
        </div>
      </form>;
    } else switch (sync.state) {
      case 'unavailable':
        body = <div style={sub}>Sync isn’t set up in this copy of Margin yet (see “Sync” in the README).</div>;
        break;
      case 'signedOut':
      case 'signingIn':
        body = <>
          <div style={sub}>Keep your entries in step on your Mac and iPhone. They’re encrypted with a passphrase before they leave this device.</div>
          <button onClick={() => this.sync.signIn()} disabled={sync.state === 'signingIn'} style={btn}>{sync.state === 'signingIn' ? 'Continue in your browser…' : 'Sign in with Google'}</button>
          {sync.error && problem(sync.error)}
        </>;
        break;
      case 'needsPassphrase':
      case 'locked': {
        const isNew = sync.state === 'needsPassphrase';
        body = <form onSubmit={e => { e.preventDefault(); this.submitPassphrase(isNew); }} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: z(13.5), fontWeight: 500 }}>Signed in as {sync.email}</div>
          {!isNew && sync.changedElsewhere && <div style={title}>Type your new passphrase</div>}
          <div style={sub}>{isNew
            ? 'Choose a sync passphrase. You’ll enter it once on each device. If you forget it, the synced copy can’t be read — your entries on this device stay safe.'
            : sync.changedElsewhere ? 'It was changed on another device. Your entries stay on this Mac, and sync waits until you type it.'
            : 'Enter the sync passphrase you chose on your other device.'}</div>
          {field('pass1', 'Passphrase', { autoFocus: true })}
          {isNew && field('pass2', 'Repeat passphrase')}
          {passError && problem(passError)}
          <div style={row}>
            <button type="submit" disabled={passBusy} style={btn}>{passBusy ? 'One moment…' : isNew ? 'Turn on sync' : 'Unlock'}</button>
            {signOut}
          </div>
        </form>;
        break;
      }
      case 'syncing':
        body = <div style={sub}>Syncing with {sync.email}…</div>;
        break;
      case 'ready': {
        const n = sync.unreadable;
        const note = sync.error || (n ? (n === 1 ? 'One synced entry' : n + ' synced entries') + ' can’t be read with this passphrase. Nothing was changed.' : null);
        body = <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span style={{ fontSize: z(13.5), fontWeight: 500 }}>Syncing as {sync.email}</span>
              <span style={sub}>{note || (sync.lastSync ? 'Up to date · ' + new Date(sync.lastSync).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '')}</span>
            </span>
            {askSignOut}
          </div>
          <button type="button" onClick={() => this.setState({ passForm: true })} style={quiet}><Icon.Key />Set a new passphrase</button>
        </>;
        break;
      }
      default:
        body = <>
          {problem(sync.error || 'Sync stopped.')}
          <div style={row}>
            <button onClick={() => this.sync.retry()} style={btn}>Try again</button>
            {askSignOut}
          </div>
        </>;
    }
    return <div ref={this.syncRef} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}><div style={{ ...S.label, color: 'var(--ink2)' }}>Sync</div>{body}</div>;
  }

  /** The steps after Set passphrase: locking, done, stopped, or waiting for an answer. */
  renderPassChange(c, { sub, title, btn, link, row }) {
    const n = c.total, all = n == null ? 'Your entries' : n === 1 ? 'Your entry' : 'All ' + n + ' entries';
    const asWere = all + (n === 1 ? ' is as it was.' : ' are as they were.');
    const green = '#4F6B45';
    const head = (bg, icon, h, s) => (
      <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <span style={{ flex: 'none', width: 44, height: 44, borderRadius: 22, background: bg, color: '#FFFFFF', display: 'grid', placeItems: 'center' }}>{icon}</span>
        <span style={{ minWidth: 0 }}><span style={{ ...title, display: 'block' }}>{h}</span><span style={{ ...sub, display: 'block', fontSize: z(12.5) }}>{s}</span></span>
      </div>
    );
    const tiles = (done, color) => n > 0 && <Tiles total={n} done={done} color={color} />;
    switch (c.step) {
      case 'locking':
        return <>
          <div role="status" style={title}>Locking your entries again</div>
          {tiles(c.done, green)}
          <div style={{ ...sub, fontSize: z(12.5) }}>{n == null ? 'Saving a copy on this Mac first' : c.done + ' of ' + n + ' · Nothing is sent until all are ready'}</div>
        </>;
      case 'done':
        return <>
          {head(green, <Icon.Check />, 'New passphrase set', n === 1 ? 'Your entry uses it now' : all + ' use it now')}
          {tiles(n, green)}
          <div style={{ fontSize: z(13), lineHeight: 1.4, fontWeight: 500 }}>Next, sign in on your iPhone and type it there.</div>
          <button type="button" onClick={() => this.sync.dismissChange()} style={btn}>Done</button>
        </>;
      case 'waiting':
        return <>
          {head('var(--accent)', <Icon.Clock />, 'Waiting for an answer', 'Margin checks again when you’re online')}
          {tiles(n, 'var(--accent)')}
          <div style={{ fontSize: z(13), lineHeight: 1.4, fontWeight: 500 }}>Keep your note. Your entries are safe here.</div>
          <button type="button" disabled={c.checking} onClick={() => this.sync.checkAnswer()} style={btn}>{c.checking ? 'Checking…' : 'Check now'}</button>
        </>;
      default: {
        const mb = b => (b / 1048576).toFixed(1);
        const why = {
          offline: 'No connection.',
          copy: 'The copy on this Mac couldn’t be saved.',
          key: 'This Mac couldn’t keep the new key.',
          edited: 'Another device saved something just then.',
          unreadable: (c.count === 1 ? 'One entry' : c.count + ' entries') + ' can’t be read with the key on this Mac.',
          tooBig: 'Together your entries are too big to change at once (' + mb(c.size) + ' MB, the most is ' + mb(MAX_COMMIT) + ').',
        }[c.reason] || 'Something went wrong.';
        return <>
          {head('var(--ink2)', c.reason === 'offline' ? <Icon.NoWifi /> : <Icon.Alert />, 'Nothing changed', why + ' ' + asWere)}
          {tiles(0, green)}
          <div style={row}>
            <button type="button" onClick={() => this.tryChangeAgain()} style={btn}>Try again</button>
            <button type="button" className="h-ink" onClick={() => { this.sync.dismissChange(); this.clearPassForm(); }} style={link}>Not now</button>
          </div>
        </>;
      }
    }
  }

  renderSignOutAsk() {
    const close = () => this.setState({ signOutAsk: false });
    const big = { height: 40, padding: '0 20px', border: 'none', borderRadius: 11, fontSize: z(14), fontWeight: 500, cursor: 'pointer' };
    return (
      <div onClick={e => { stop(e); close(); }} style={{ ...S.scrim, zIndex: 12 }}>
        <div role="alertdialog" aria-modal="true" aria-labelledby="so-title" aria-describedby="so-text" onClick={stop} style={{ width: 380, maxWidth: 'calc(100vw - 40px)', borderRadius: 14, background: 'var(--raised)', boxShadow: '0 0 0 1px var(--line), 0 24px 60px -16px rgba(20,16,12,.5)', padding: 26, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <span style={{ width: 52, height: 52, borderRadius: 26, background: 'var(--accent)', color: '#FFFFFF', display: 'grid', placeItems: 'center' }}><Icon.Key size={27} width={2.2} /></span>
          <div>
            <div id="so-title" style={{ fontFamily: 'var(--f-display)', fontSize: z(28), lineHeight: 32 / 28 }}>Do you know your passphrase?</div>
            <div id="so-text" style={{ marginTop: 8, fontSize: z(14), lineHeight: 1.5, color: 'var(--ink2)' }}>Sync here stops until you type it again. Your entries stay on this Mac.</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button type="button" autoFocus onClick={() => this.setState({ signOutAsk: false, passForm: true })} style={{ ...big, background: 'var(--ink)', color: 'var(--paper)' }}>Set a new one first</button>
            <button type="button" onClick={() => { close(); this.clearPassForm(); this.sync.signOut(); }} style={{ ...big, background: 'var(--hover)', color: 'var(--ink)' }}>I know it, sign out</button>
            <button type="button" className="h-ink" onClick={close} style={{ alignSelf: 'center', border: 'none', background: 'transparent', padding: '6px 0', fontSize: z(13.5), color: 'var(--ink2)', cursor: 'pointer' }}>Cancel</button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- history, streak, on this day ----------

  snap(a, force) {
    if (!a) return;
    const list = this.hist[a.id] || (this.hist[a.id] = []), last = list[list.length - 1], now = Date.now();
    if (!force && last && now - last.t < SNAP_EVERY) return;
    if (last && last.body === a.body && last.title === a.title) return;
    if (!a.body.trim() && !(a.title || '').trim()) return;
    list.push({ t: now, title: a.title, body: a.body });
    if (list.length > MAX_SNAPS) list.shift();
    store.save('history', this.hist);
  }
  logDay() {
    const k = dayKey(Date.now()); if (this.days.has(k)) return;
    this.days.add(k); store.save('days', [...this.days]);
  }
  versionAt() {
    const a = this.active() || { title: '', body: '' }, hl = (this.hist[a.id] || []).slice().reverse();
    return this.state.verSel === 0 ? a : (hl[this.state.verSel - 1] || a);
  }
  restoreVersion() {
    const a = this.active(), v = this.versionAt(); if (!a || v === a) return;
    this.snap(a, true);
    this.loadedId = null;
    this.update({ title: v.title, body: v.body });
    this.setState({ historyOpen: false, verSel: 0 });
  }
  otdPick() {
    const now = new Date(), c = [];
    for (const e of this.state.entries) {
      if (e.archived) continue;
      const d = new Date(e.created);
      if (d.getDate() !== now.getDate()) continue;
      const m = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth();
      if (m >= 1) c.push({ e, m });
    }
    if (!c.length) return null;
    c.sort((a, b) => (a.m % 12 === 0 ? 0 : 1) - (b.m % 12 === 0 ? 0 : 1) || a.m - b.m);
    const { e, m } = c[0];
    return { e, label: m % 12 === 0 ? (m === 12 ? 'A year ago today' : (m / 12) + ' years ago today') : (m === 1 ? 'A month ago today' : m + ' months ago today') };
  }
  streakData() {
    const days = new Set([...this.days, ...this.state.entries.map(e => dayKey(e.created))]);
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const d = new Date(today); if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
    let streak = 0; while (days.has(dayKey(d))) { streak++; d.setDate(d.getDate() - 1); }
    const W = 18, start = new Date(today); start.setDate(start.getDate() - ((today.getDay() + 6) % 7) - (W - 1) * 7);
    const cells = [], months = []; let written = 0, prevM = -1;
    for (let i = 0; i < W * 7; i++) {
      const x = new Date(start); x.setDate(start.getDate() + i);
      if (i % 7 === 0) { months.push({ label: x.getMonth() !== prevM ? x.toLocaleDateString('en-GB', { month: 'short' }) : '' }); prevM = x.getMonth(); }
      const future = x > today, on = !future && days.has(dayKey(x)), isToday = dayKey(x) === dayKey(today);
      if (on) written++;
      cells.push({ title: x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + (on ? ' · wrote' : ''), bg: future ? 'transparent' : on ? 'var(--accent)' : 'var(--active)', ring: isToday ? '0 0 0 1.5px var(--paper), 0 0 0 3px var(--ink3)' : 'none' });
    }
    return { streak, written, cells, months };
  }

  // ---------- export ----------

  exportMd() {
    const a = this.active(); if (!a) return;
    store.exportMarkdown(slug(a.title) + '.md', '# ' + (a.title || 'Untitled') + '\n\n' + a.body + '\n');
  }
  exportPdf() {
    const a = this.active(); if (!a) return;
    const tmp = document.createElement('div'); tmp.innerHTML = mdToHtml(a.body); styleize(tmp);
    const date = new Date(a.created).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const t = esc(a.title || 'Untitled');
    const html = '<!doctype html><html><head><meta charset="utf-8"><title>' + t + '</title><style>' + fontFaceCss() +
      '@page{margin:22mm 20mm}:root{--ink:#2A2724;--ink2:#6E6860;--ink3:#A39C91;--line:rgba(42,39,36,0.14);--hover:rgba(42,39,36,0.06);--accent:#B86A4B;--sel:rgba(196,120,86,0.22);--f-display:"Instrument Serif",Georgia,serif;--f-ui:"Instrument Sans Variable",sans-serif}' +
      'body{margin:0;font-family:"Newsreader Variable",Georgia,serif;font-size:12pt;line-height:1.7;color:#2A2724;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '.d{font-family:"Instrument Sans Variable",sans-serif;font-size:8.5pt;letter-spacing:.08em;text-transform:uppercase;color:#A39C91;margin:0 0 14pt}' +
      '.t{font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-size:30pt;line-height:1.1;margin:0 0 20pt}' + ED_CSS + '</style></head><body><div class="d">' + date + '</div><h1 class="t">' + t + '</h1><div class="mg-ed">' + tmp.innerHTML + '</div></body></html>';
    store.exportPdf(slug(a.title) + '.pdf', html);
  }

  // ---------- sound ----------

  setSound(id) { this.setState({ sound: id }); this.ambient.start(id, this.state.settings.volume ?? 40); }
  setVolume(v) { this.setSetting('volume', v); this.ambient.setVolume(v); }

  // ---------- quick switcher ----------

  swEntries() {
    const raw = this.state.swQuery.trim(), t = raw.toLowerCase();
    const list = this.state.entries.filter(e => !t || (e.title || 'Untitled').toLowerCase().includes(t) || plain(e.body).toLowerCase().includes(t)).slice(0, 30).map(e => ({ e }));
    if (t) list.push({ create: raw });
    return list;
  }
  swPick(it) {
    if (!it) return;
    this.setState({ switcherOpen: false });
    if (it.create != null) return this.newEntry(it.create);
    this.setState({ activeId: it.e.id });
  }
  toggleSwitcher() {
    if (this.state.switcherOpen) return this.setState({ switcherOpen: false });
    this.setState({ switcherOpen: true, swQuery: '', swI: 0, moreOpen: false }, () => setTimeout(() => this.swRef.current && this.swRef.current.focus(), 0));
  }
  onSwKey = e => {
    const list = this.swEntries(), n = list.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!n) return; const d = e.key === 'ArrowDown' ? 1 : -1; this.setState(s => ({ swI: (Math.min(s.swI, n - 1) + d + n) % n })); }
    else if (e.key === 'Enter') { e.preventDefault(); if (e.metaKey || e.ctrlKey) return this.swPick({ create: this.state.swQuery.trim() }); this.swPick(list[Math.min(this.state.swI, n - 1)]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.setState({ switcherOpen: false }); }
  };

  // ---------- slash menu and [[ links ----------

  slashList(q) {
    const t = (q || '').toLowerCase();
    return SLASH.filter(s => !t || s.label.toLowerCase().includes(t) || s.kw.includes(t));
  }
  openSlash(mode) {
    const ed = this.editorRef.current, col = this.colRef.current, sel = getSelection();
    if (!ed || !col || !sel.rangeCount) return;
    const turn = mode === 'turn', blk = turn ? ed : this.slashHost();
    const rect = (turn ? sel.getRangeAt(0).getBoundingClientRect() : sel.getRangeAt(0).getClientRects()[0]) || blk.getBoundingClientRect();
    const c = col.getBoundingClientRect();
    this.slashBlk = blk;
    const x = Math.max(0, Math.min(rect.left - c.left - 6, c.width - 318));
    this.setState({ slash: { x, y: rect.bottom - c.top + 8, q: '', i: 0, mode: mode || 'block' } });
  }
  syncSlash() {
    const ed = this.editorRef.current, sel = getSelection();
    if (!sel.rangeCount || this.state.slash.mode === 'turn') return this.setState({ slash: null });
    const blk = this.slashHost();
    if (blk !== this.slashBlk) return this.setState({ slash: null });
    const trig = this.state.slash.mode === 'link' ? '[[' : '/';
    const txt = this.blockText(blk).txt, i = txt.lastIndexOf(trig);
    if (i < 0) return this.setState({ slash: null });
    const q = txt.slice(i + trig.length);
    if (q.length > 40 || q.includes(']') || !this.menuList({ ...this.state.slash, q }).length) return this.setState({ slash: null });
    if (q !== this.state.slash.q) this.setState(s => ({ slash: s.slash && { ...s.slash, q, i: 0 } }));
  }
  slashKey(e) {
    const items = this.menuList(this.state.slash), n = items.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const d = e.key === 'ArrowDown' ? 1 : -1;
      this.setState(s => ({ slash: s.slash && { ...s.slash, i: (s.slash.i + d + n) % n } }));
      return true;
    }
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); const it = items[this.state.slash.i]; if (it) this.applySlash(it.id); return true; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.setState({ slash: null }); return true; }
    return false;
  }
  menuList(s) {
    if (!s) return [];
    if (s.mode === 'turn') return SLASH.filter(x => x.turn);
    if (s.mode !== 'link') return this.slashList(s.q);
    const t = s.q.trim().toLowerCase();
    const list = this.state.entries.filter(e => e.id !== this.state.activeId && (!t || (e.title || 'Untitled').toLowerCase().includes(t))).slice(0, 7).map(e => (
      { id: e.id, label: e.title || 'Untitled', desc: kindOf(e).label + ' · ' + dateLabel(e.created), glyph: e.icon ? e.icon + TEXT_GLYPH : '◇', hint: '' }
    ));
    if (t && !list.some(x => x.label.toLowerCase() === t)) list.push({ id: 'new', label: 'New entry “' + s.q.trim() + '”', desc: 'Create it and link here', glyph: '+', hint: '' });
    return list;
  }
  insertEntryLink(id, q) {
    let target = this.state.entries.find(e => e.id === id), ne = null;
    if (id === 'new') { const a = this.active(); ne = { id: 'e' + Date.now(), kind: a ? a.kind : 'idea', horizon: 'This year', created: Date.now(), updated: Date.now(), title: q, body: '' }; target = ne; }
    if (!target) return;
    const title = esc((target.title || 'Untitled').replace(/[[\]]/g, ''));
    this.exec('insertHTML', '<a href="#entry:' + target.id + '">' + title + '</a> ');
    if (ne) this.setState(s => ({ entries: [ne, ...s.entries] }), () => this.persist(this.state.entries));
  }
  applySlash(id) {
    const s0 = this.state.slash || { q: '', mode: 'block' }, q = s0.q, trig = s0.mode === 'link' ? '[[' : '/';
    this.slashOff = true; this.setState({ slash: null });
    const ed = this.editorRef.current; ed.focus();
    const sel = getSelection();
    if (s0.mode !== 'turn' && sel.rangeCount && sel.modify) {
      for (let k = 0; k < q.length + trig.length; k++) sel.modify('extend', 'backward', 'character');
      if (sel.toString().startsWith(trig)) this.cmd('delete'); else sel.collapseToEnd();
    }
    if (s0.mode === 'link') { try { this.insertEntryLink(id, q.trim()); } finally { this.slashOff = false; } return; }
    try { this.applyBlock(id); } finally { this.slashOff = false; }
  }

  // ---------- cover image ----------

  onCoverFile = e => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        const W = Math.min(1600, img.width), H = Math.round(img.height * W / img.width);
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        cv.getContext('2d').drawImage(img, 0, 0, W, H);
        let url; try { url = cv.toDataURL('image/jpeg', 0.82); } catch { url = rd.result; }
        this.update({ cover: url }); this.setState({ picker: null });
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(f);
  };

  // ---------- editor ----------

  anc(tags) {
    const ed = this.editorRef.current, sel = getSelection();
    if (!ed || !sel.rangeCount) return null;
    let n = sel.getRangeAt(0).startContainer;
    if (!ed.contains(n)) return null;
    while (n && n !== ed) { if (n.nodeType === 1 && tags.includes(n.tagName)) return n; n = n.parentNode; }
    return null;
  }
  cmd(c, v) { this.busy = (this.busy || 0) + 1; try { return document.execCommand(c, false, v); } catch (e) { return false; } finally { this.busy--; } }
  exec(c, v) { this.cmd(c, v); this.afterEdit(true); }

  // ---- selection + undo history -------------------------------------------------
  selRaw() { const s = getSelection(); if (!s.rangeCount) return null; const r = s.getRangeAt(0); return [r.startContainer, r.startOffset, r.endContainer, r.endOffset]; }
  selSet(sv, fallback, atEnd) {
    const ed = this.editorRef.current, s = getSelection(), len = n => (n.nodeType === 3 ? n.nodeValue.length : n.childNodes.length);
    try {
      if (sv && ed.contains(sv[0]) && ed.contains(sv[2])) {
        const r = document.createRange(); r.setStart(sv[0], Math.min(sv[1], len(sv[0]))); r.setEnd(sv[2], Math.min(sv[3], len(sv[2])));
        s.removeAllRanges(); s.addRange(r); return;
      }
    } catch (e) {}
    if (fallback) this.caretIn(fallback, atEnd);
  }
  caretIn(el, atEnd) {
    if (!el) return;
    const r = document.createRange(), s = getSelection();
    r.selectNodeContents(el);
    if (atEnd) { const l = el.lastChild; if (l && l.nodeName === 'BR') r.setEndBefore(l); r.collapse(false); } else r.collapse(true);
    s.removeAllRanges(); s.addRange(r);
  }
  mkP() { const p = document.createElement('p'); p.appendChild(document.createElement('br')); return p; }
  edHtml() { return this.editorRef.current.innerHTML.replace(/ data-(dim|cur|drag)=""/g, ''); }
  selSave() {
    const ed = this.editorRef.current, sel = getSelection();
    if (!ed || !sel.rangeCount || !ed.contains(sel.anchorNode)) return null;
    const r = sel.getRangeAt(0);
    const pt = (node, off) => {
      const el = node.nodeType === 1 ? node : node.parentNode, pre = document.createRange(), path = [];
      pre.setStart(el, 0); pre.setEnd(node, off);
      for (let n = el; n !== ed; n = n.parentNode) path.unshift([...n.parentNode.children].indexOf(n));
      return { path, o: pre.toString().length };
    };
    return { a: pt(r.startContainer, r.startOffset), b: r.collapsed ? null : pt(r.endContainer, r.endOffset) };
  }
  selLoad(sv) {
    const ed = this.editorRef.current, sel = getSelection(); if (!ed) return;
    const pt = p => {
      let el = ed;
      for (const i of p.path) { if (!el.children[i]) break; el = el.children[i]; }
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n, left = p.o, last = null;
      while ((n = w.nextNode())) { if (left <= n.nodeValue.length) return [n, left]; left -= n.nodeValue.length; last = n; }
      return last ? [last, last.nodeValue.length] : [el, 0];
    };
    ed.focus();
    const r = document.createRange();
    try {
      if (!sv) { r.selectNodeContents(ed); r.collapse(false); }
      else { const a = pt(sv.a); r.setStart(a[0], a[1]); if (sv.b) { const b = pt(sv.b); r.setEnd(b[0], b[1]); } else r.collapse(true); }
      sel.removeAllRanges(); sel.addRange(r);
    } catch (e) {}
  }
  histReset() { this.und = { st: [{ html: this.edHtml(), sel: null }], i: 0, t: 0, co: false }; }
  histPush(force) {
    const h = this.und; if (!h) return;
    const html = this.edHtml(), sel = this.selSave(), top = h.st[h.i], now = Date.now();
    if (top.html === html) { if (sel) top.sel = sel; return; }
    h.st.length = h.i + 1;
    if (!force && h.co && now - h.t < 900) h.st[h.i] = { html, sel };
    else { h.st.push({ html, sel }); if (h.st.length > 200) h.st.shift(); h.i = h.st.length - 1; }
    h.co = !force; h.t = now;
  }
  histGo(d) {
    const h = this.und, ed = this.editorRef.current; if (!h || !ed) return;
    const j = h.i + d; if (j < 0 || j >= h.st.length) return;
    h.i = j; h.co = false; h.t = 0;
    ed.innerHTML = h.st[j].html; this.curCell = null;
    this.selLoad(h.st[j].sel);
    this.afterEdit(false, true);
  }

  // ---- blocks -------------------------------------------------------------------
  selBlocks() {
    const ed = this.editorRef.current, sel = getSelection();
    if (!ed || !sel.rangeCount || !ed.contains(sel.anchorNode)) return [];
    const r = sel.getRangeAt(0);
    const leaf = (n, off, end) => {
      if (n === ed) n = ed.childNodes[end ? Math.max(0, off - 1) : off] || ed.lastChild;
      while (n && n !== ed) { if (n.nodeType === 1 && (n.tagName === 'LI' || n.parentNode === ed)) return n; n = n.parentNode; }
      return null;
    };
    const a = leaf(r.startContainer, r.startOffset), b = r.collapsed ? a : leaf(r.endContainer, r.endOffset, true);
    if (!a) return [];
    if (!b || a === b) return [a];
    const all = [...ed.querySelectorAll(':scope > *, li')].filter(n => !isList(n));
    const i = all.indexOf(a), j = all.indexOf(b);
    if (i < 0 || j < 0) return [a];
    const out = all.slice(Math.min(i, j), Math.max(i, j) + 1);
    if (out.length > 1 && ed.contains(r.endContainer)) {
      const t = document.createRange();
      try { t.setStart(b, 0); t.setEnd(r.endContainer, r.endOffset); if (!t.toString().replace(/​/g, '')) out.pop(); } catch (e) {}
    }
    return out;
  }
  runBlocks(keepPre) {
    let bs = this.selBlocks();
    if (!bs.length) { this.cmd('formatBlock', '<p>'); bs = this.selBlocks(); }
    const cut = bs.findIndex(b => b.tagName === 'TABLE' || b.tagName === 'HR' || (!keepPre && b.tagName === 'PRE'));
    return cut < 0 ? bs : bs.slice(0, cut);
  }
  toTop(b) {
    if (b.tagName !== 'LI') return b;
    if (!b.isConnected) return null;
    while (b.parentNode.parentNode.tagName === 'LI') this.outdentLi(b);
    return this.liftLi(b);
  }
  setBlock(kind, lang, toggle) {
    const spec = { p: ['P'], h1: ['H1'], h2: ['H2'], h3: ['H3'], quote: ['BLOCKQUOTE'], callout: ['BLOCKQUOTE', 'note'], code: ['PRE'] }[kind];
    let bs = this.runBlocks(true); if (!spec || !bs.length) return;
    const sv = this.selRaw();
    const is = b => b.tagName === spec[0] && (spec[0] !== 'BLOCKQUOTE' || b.hasAttribute('data-callout') === !!spec[1]);
    const tg = toggle && bs.every(is) ? ['P'] : spec;
    bs = bs.map(b => this.toTop(b)).filter(b => b && b.isConnected);
    if (!bs.length) return;
    const br = () => document.createElement('br');
    const fill = (el, b) => {
      if (b.tagName === 'PRE') preText(b).split('\n').forEach((ln, i) => { if (i) el.appendChild(br()); if (ln) el.appendChild(document.createTextNode(ln)); });
      else { const l = b.lastChild; if (l && l.nodeName === 'BR') l.remove(); while (b.firstChild) el.appendChild(b.firstChild); }
    };
    const made = [];
    if (tg[0] === 'PRE' || tg[0] === 'BLOCKQUOTE') {
      const el = document.createElement(tg[0]); bs[0].before(el);
      if (tg[0] === 'PRE') { el.textContent = bs.map(preText).join('\n'); el.setAttribute('dir', 'ltr'); if (lang) el.setAttribute('data-lang', lang); }
      else { bs.forEach((b, i) => { if (i) el.appendChild(br()); fill(el, b); }); if (tg[1]) el.setAttribute('data-callout', tg[1]); }
      bs.forEach(b => b.remove()); made.push(el);
    } else for (const b of bs) { const el = document.createElement(tg[0]); fill(el, b); b.replaceWith(el); made.push(el); }
    for (const el of made) if (!el.firstChild) el.appendChild(br());
    this.selSet(sv, made[0], true);
    this.afterEdit(true);
  }
  insertBlock(kind) {
    const ed = this.editorRef.current;
    let blk = this.selBlocks()[0];
    if (!blk) { this.cmd('formatBlock', '<p>'); blk = this.selBlocks()[0]; }
    if (!blk) return;
    let top = blk; while (top.parentNode !== ed) top = top.parentNode;
    let el;
    if (kind === 'hr') el = document.createElement('hr');
    else {
      el = document.createElement('table');
      el.innerHTML = '<tbody>' + [0, 1, 2].map(r => '<tr>' + [0, 1, 2].map(() => (r ? '<td><br></td>' : '<th><br></th>')).join('') + '</tr>').join('') + '</tbody>';
    }
    if (top === blk && top.tagName === 'P' && !top.textContent.replace(/​/g, '').trim()) top.replaceWith(el); else top.after(el);
    let p = el.nextElementSibling; if (!p) { p = this.mkP(); el.after(p); }
    this.caretIn(kind === 'table' ? el.querySelector('th') : p);
    this.afterEdit(true);
  }
  applyBlock(id, lang) {
    if (id === 'ul' || id === 'ol') return this.list(id);
    if (id === 'task') return this.task();
    if (id === 'hr' || id === 'table') return this.insertBlock(id);
    if (id === 'date') return this.exec('insertText', new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    this.setBlock(id, lang);
  }
  exitBlock(el) {
    let p = el.nextElementSibling;
    if (!(p && p.tagName === 'P' && !p.textContent.trim())) { p = this.mkP(); el.after(p); }
    this.caretIn(p); this.afterEdit(true);
  }

  // ---- lists ---------------------------------------------------------------------
  outdentLi(li) {
    const L = li.parentNode, P = L.parentNode; if (!P || P.tagName !== 'LI') return;
    if (li.nextElementSibling) {
      let sub = li.lastElementChild;
      if (!isList(sub)) { sub = document.createElement(L.tagName); li.appendChild(sub); }
      while (li.nextSibling) sub.appendChild(li.nextSibling);
    }
    P.after(li);
    if (!L.firstElementChild) L.remove();
  }
  liftLi(li) {
    const list = li.parentNode, p = document.createElement('p');
    for (const c of [...li.children]) if (c.hasAttribute('data-check')) c.remove();
    while (li.firstChild && !isList(li.firstChild)) p.appendChild(li.firstChild);
    for (const n of [...p.childNodes]) if (n.nodeType === 3 && /^​+$/.test(n.nodeValue)) n.remove();
    if (!p.firstChild) p.appendChild(document.createElement('br'));
    const tail = document.createElement(list.tagName);
    while (li.nextSibling) tail.appendChild(li.nextSibling);
    list.after(p);
    let ref = p;
    for (const sub of [...li.children]) { ref.after(sub); ref = sub; }
    li.remove();
    if (tail.firstElementChild) { if (isList(ref) && ref.tagName === tail.tagName) while (tail.firstChild) ref.appendChild(tail.firstChild); else ref.after(tail); }
    if (!list.firstElementChild) list.remove();
    return p;
  }
  liOwn(li) { let s = ''; for (const n of li.childNodes) { if (isList(n)) break; s += n.textContent; } return s.replace(/​/g, '').trim(); }
  liExit(li) {
    let tgt = li;
    if (li.parentNode.parentNode.tagName === 'LI') this.outdentLi(li); else tgt = this.liftLi(li);
    this.caretIn(tgt);
    this.afterEdit(true);
  }
  indent(d) {
    const ed = this.editorRef.current, lis = this.selBlocks().filter(b => b.tagName === 'LI'); if (!lis.length) return;
    const first = lis[0], sibs = lis.filter(b => b.parentNode === first.parentNode), sv = this.selRaw();
    if (d > 0) {
      const prev = first.previousElementSibling; if (!prev || prev.tagName !== 'LI') return;
      let depth = 0; for (let n = first.parentNode; n && n !== ed; n = n.parentNode) if (isList(n)) depth++;
      if (depth >= 6) return;
      let sub = prev.lastElementChild;
      if (!isList(sub)) { sub = document.createElement(first.parentNode.tagName); prev.appendChild(sub); }
      for (const li of sibs) sub.appendChild(li);
    } else {
      if (first.parentNode.parentNode.tagName !== 'LI') return;
      for (const li of sibs.slice().reverse()) this.outdentLi(li);
    }
    this.selSet(sv, first);
    this.afterEdit(true);
  }
  list(kind, task) {
    const T = kind.toUpperCase(), bs = this.runBlocks(); if (!bs.length) return;
    const sv = this.selRaw(), lis = bs.filter(b => b.tagName === 'LI');
    let fb = null;
    if (lis.length === bs.length) {
      if (lis.every(li => li.parentNode.tagName === T && li.hasAttribute('data-task') === !!task)) {
        for (const li of lis) { const p = this.toTop(li); fb = fb || p; }
      } else {
        for (const L of new Set(lis.map(li => li.parentNode))) if (L.tagName !== T) { const n = document.createElement(kind); while (L.firstChild) n.appendChild(L.firstChild); L.replaceWith(n); }
        for (const li of lis) {
          if (task) { if (!li.hasAttribute('data-task')) li.setAttribute('data-task', '0'); continue; }
          if (!li.hasAttribute('data-task')) continue;
          li.removeAttribute('data-task');
          for (const c of [...li.children]) if (c.hasAttribute('data-check')) c.remove();
          for (const n of [...li.childNodes]) if (n.nodeType === 3 && /^​+$/.test(n.nodeValue)) n.remove();
        }
        fb = lis[0];
      }
    } else {
      const tops = bs.map(b => this.toTop(b)).filter(b => b && b.isConnected);
      if (!tops.length) return;
      let L = document.createElement(kind); tops[0].before(L);
      for (const b of tops) {
        const li = document.createElement('li'); if (task) li.setAttribute('data-task', '0');
        while (b.firstChild) li.appendChild(b.firstChild);
        L.appendChild(li); b.remove(); fb = fb || li;
      }
      const pv = L.previousElementSibling, nx = L.nextElementSibling;
      if (pv && pv.tagName === T) { while (L.firstChild) pv.appendChild(L.firstChild); L.remove(); L = pv; }
      if (nx && nx.tagName === T) { while (nx.firstChild) L.appendChild(nx.firstChild); nx.remove(); }
    }
    this.selSet(sv, fb);
    this.afterEdit(true);
  }
  task() { this.list('ul', true); }

  // ---- tables + code -------------------------------------------------------------
  addRow(table, after) {
    const rows = table.rows, n = rows[0].cells.length, tr = document.createElement('tr');
    for (let i = 0; i < n; i++) { const td = document.createElement('td'); td.appendChild(document.createElement('br')); tr.appendChild(td); }
    rows[after].after(tr);
    return tr;
  }
  cellNav(cell, dir) {
    const table = cell.closest('table'), rows = [...table.rows], tr = cell.parentNode, ri = rows.indexOf(tr), ci = [...tr.cells].indexOf(cell);
    let tgt;
    if (dir === 'down') tgt = ri === rows.length - 1 ? this.addRow(table, ri).cells[ci] : rows[ri + 1].cells[Math.min(ci, rows[ri + 1].cells.length - 1)];
    else {
      const all = rows.flatMap(r => [...r.cells]), i = all.indexOf(cell) + dir;
      if (i < 0) return;
      tgt = all[i] || this.addRow(table, rows.length - 1).cells[0];
    }
    this.caretIn(tgt, true);
    this.afterEdit(true);
  }
  tableOp(op) {
    const cell = this.anc(['TD', 'TH']); if (!cell) return;
    const table = cell.closest('table'), tr = cell.parentNode, rows = [...table.rows], ri = rows.indexOf(tr), ci = [...tr.cells].indexOf(cell);
    let tgt = cell;
    if (op === 'row') tgt = this.addRow(table, ri).cells[ci];
    else if (op === 'col') {
      rows.forEach((r, i) => { const c = document.createElement(i ? 'td' : 'th'); c.appendChild(document.createElement('br')); (r.cells[ci] || r.lastElementChild).after(c); });
      tgt = tr.cells[ci + 1];
    } else if (op === 'delRow' && rows.length > 1) {
      tr.remove();
      if (ri === 0) for (const c of [...table.rows[0].cells]) { const th = document.createElement('th'); while (c.firstChild) th.appendChild(c.firstChild); c.replaceWith(th); }
      tgt = table.rows[Math.min(ri, table.rows.length - 1)].cells[ci];
    } else if (op === 'delCol' && tr.cells.length > 1) {
      rows.forEach(r => { if (r.cells[ci]) r.cells[ci].remove(); });
      tgt = tr.cells[Math.min(ci, tr.cells.length - 1)];
    } else { const p = this.mkP(); table.replaceWith(p); tgt = p; }
    this.caretIn(tgt || table.rows[0].cells[0], true);
    this.afterEdit(true);
  }
  preInsert(str) {
    const sel = getSelection(), pre = this.anc(['PRE']); if (!pre || !sel.rangeCount) return;
    let r = sel.getRangeAt(0);
    if (!pre.textContent.length) { pre.textContent = ''; r = document.createRange(); r.setStart(pre, 0); r.collapse(true); }
    else r.deleteContents();
    const tn = document.createTextNode(str); r.insertNode(tn);
    const tail = document.createRange(); tail.setStartAfter(tn); tail.setEnd(pre, pre.childNodes.length);
    if (str.endsWith('\n') && tail.toString() === '') pre.appendChild(document.createTextNode('\n'));
    const nr = document.createRange(); nr.setStart(tn, str.length); nr.collapse(true);
    sel.removeAllRanges(); sel.addRange(nr);
    this.afterEdit(str.length > 2);
  }
  preKey(e, pre, mod, k) {
    if (mod && e.key === 'Enter') { e.preventDefault(); return this.exitBlock(pre); }
    if (mod && !e.altKey && (k === 'b' || k === 'i' || k === 'u' || k === 'e' || k === 'k' || (e.shiftKey && (k === 'h' || k === 'x')))) { e.preventDefault(); return; }
    if (mod || e.altKey) return;
    if (e.key === 'Enter') { e.preventDefault(); return this.preInsert('\n'); }
    if (e.key === 'Tab') { e.preventDefault(); if (!e.shiftKey) this.preInsert('  '); return; }
    if (e.key === 'Backspace') {
      const sel = getSelection();
      if (sel.isCollapsed && this.blockText(pre).txt === '') { e.preventDefault(); return this.setBlock('p'); }
    }
  }
  quoteEnter(q) {
    const sel = getSelection(), r = sel.getRangeAt(0), a = document.createRange(), b = document.createRange();
    a.setStart(q, 0); a.setEnd(r.startContainer, r.startOffset);
    b.setStart(r.startContainer, r.startOffset); b.setEnd(q, q.childNodes.length);
    const before = inl(a.cloneContents()), after = inl(b.cloneContents());
    if (!after.trim() && (!before.trim() || /\n\s*$/.test(before))) {
      let n;
      while ((n = q.lastChild) && ((n.nodeType === 1 && (n.tagName === 'BR' || ((n.tagName === 'P' || n.tagName === 'DIV') && !n.textContent.trim()))) || (n.nodeType === 3 && !n.nodeValue.replace(/​/g, '').trim()))) n.remove();
      const p = this.mkP();
      if (q.firstChild) q.after(p); else q.replaceWith(p);
      this.caretIn(p);
      return this.afterEdit(true);
    }
    this.cmd('insertLineBreak');
    this.afterEdit(true);
  }

  // ---- inline marks --------------------------------------------------------------
  mark(kind) {
    if (kind === 'italic') { const q = this.anc(['BLOCKQUOTE']); if (q && !q.hasAttribute('data-callout')) return this.toggleWrap('i'); }
    if (kind === 'bold' && this.anc(['H3', 'TH'])) return this.toggleWrap('b');
    this.exec(kind === 'strike' ? 'strikeThrough' : kind);
  }
  toggleWrap(tag) {
    const sel = getSelection(); if (!sel.rangeCount) return;
    const T = tag.toUpperCase(), alt = { I: 'EM', B: 'STRONG' }[T];
    const r = sel.getRangeAt(0), cur = this.anc(alt ? [T, alt] : [T]), nr = document.createRange();
    if (cur) {
      const first = cur.firstChild, last = cur.lastChild;
      cur.replaceWith(...cur.childNodes);
      if (first) { nr.setStartBefore(first); nr.setEndAfter(last); sel.removeAllRanges(); sel.addRange(nr); }
    } else {
      if (r.collapsed) return;
      const blk = n => (n.nodeType === 1 ? n : n.parentNode).closest('p,div,li,h1,h2,h3,blockquote,td,th,pre');
      if (blk(r.startContainer) !== blk(r.endContainer)) return;
      const el = document.createElement(tag); el.appendChild(r.extractContents());
      if (T === 'CODE') el.textContent = el.textContent;
      else el.querySelectorAll(tag + (alt ? ',' + alt.toLowerCase() : '')).forEach(x => x.replaceWith(...x.childNodes));
      r.insertNode(el);
      nr.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(nr);
    }
    this.afterEdit(true);
  }
  startLink() {
    if (this.anc(['A'])) {
      const a = this.anc(['A']), sel = getSelection(), r = document.createRange();
      r.selectNodeContents(a); sel.removeAllRanges(); sel.addRange(r);
      return this.exec('unlink');
    }
    const sel = getSelection(); if (!sel.rangeCount || sel.isCollapsed) return;
    this.savedRange = sel.getRangeAt(0).cloneRange();
    this.setState(s => ({ tb: { ...(s.tb || {}), linking: true } }), () => setTimeout(() => this.linkRef.current && this.linkRef.current.focus(), 0));
  }
  endLink(url) {
    const ed = this.editorRef.current, sel = getSelection();
    ed.focus();
    if (this.savedRange) { sel.removeAllRanges(); sel.addRange(this.savedRange); }
    this.setState(s => ({ tb: s.tb ? { ...s.tb, linking: false } : null }));
    if (url) { if (!/^[a-z]+:/i.test(url)) url = 'https://' + url; this.exec('createLink', safeUrl(url)); }
    else this.updateToolbar();
  }
  inputRules() {
    const sel = getSelection(); if (!sel.rangeCount || !sel.isCollapsed) return false;
    const node = sel.anchorNode, off = sel.anchorOffset;
    if (!node || node.nodeType !== 3 || !node.parentNode || node.parentNode.closest('pre,code,a,[data-tag]')) return false;
    const before = node.nodeValue.slice(0, off), nr = document.createRange();
    let m;
    for (const [re, n, ins] of TYPO) {
      if (!re.test(before)) continue;
      this.histPush(true);
      node.nodeValue = before.slice(0, -n) + ins + node.nodeValue.slice(off);
      nr.setStart(node, off - n + ins.length); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr);
      this.afterEdit(true);
      return true;
    }
    for (const [re, tag] of IRULES) {
      if (!(m = before.match(re))) continue;
      this.histPush(true);
      const r = document.createRange(); r.setStart(node, off - (m[0].length - m[1].length)); r.setEnd(node, off); r.deleteContents();
      const el = document.createElement(tag);
      if (tag === 'a') el.setAttribute('href', safeUrl(/^([a-z]+:|#|\/)/i.test(m[3]) ? m[3] : 'https://' + m[3]));
      el.textContent = m[2]; r.insertNode(el);
      const z = document.createTextNode('​'); el.after(z);
      nr.setStart(z, 1); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr);
      this.afterEdit(true);
      return true;
    }
    return false;
  }
  onEdInput(e) {
    if (this.busy) return;
    const ne = e && e.nativeEvent;
    if (ne && ne.inputType === 'insertText' && !ne.isComposing && this.inputRules()) return;
    this.afterEdit();
  }

  // ---- floating UI ---------------------------------------------------------------
  updateCtx() {
    const col = this.colRef.current, cell = this.anc(['TD', 'TH']);
    if (this.curCell !== cell) {
      if (this.curCell) this.curCell.removeAttribute('data-cur');
      if (cell) cell.setAttribute('data-cur', '');
      this.curCell = cell;
    }
    if (!cell || !col) { if (this.state.tbl) this.setState({ tbl: null }); return; }
    const t = cell.closest('table').getBoundingClientRect(), c = col.getBoundingClientRect();
    const x = Math.round(t.right - c.left), y = Math.round(t.bottom - c.top + 8), p = this.state.tbl;
    if (!p || p.x !== x || p.y !== y) this.setState({ tbl: { x, y } });
  }
  updateToolbar() {
    this.updateCtx();
    const ed = this.editorRef.current, col = this.colRef.current, sel = getSelection();
    if (!ed || !col || !sel.rangeCount || sel.isCollapsed || !ed.contains(sel.anchorNode) || this.anc(['PRE'])) { if (this.state.tb) this.setState({ tb: null }); return; }
    const r = sel.getRangeAt(0).getBoundingClientRect(), c = col.getBoundingClientRect();
    const li = this.anc(['LI']), bq = this.anc(['BLOCKQUOTE']), cell = !!this.anc(['TD', 'TH']), callout = !!bq && bq.hasAttribute('data-callout'), task = !!li && li.hasAttribute('data-task');
    const W = cell ? 262 : 548;
    let x = (r.left + r.right) / 2 - c.left;
    x = Math.max(W / 2 + 8, Math.min(c.width - W / 2 - 8, x));
    const y = r.top - c.top - 48;
    const q = c2 => { try { return document.queryCommandState(c2); } catch (e) { return false; } };
    const act = {
      bold: this.anc(['H3', 'TH']) ? !!this.anc(['B', 'STRONG']) : q('bold'),
      italic: bq && !callout ? !!this.anc(['I', 'EM']) : q('italic'),
      underline: q('underline'), strike: q('strikeThrough'), mark: !!this.anc(['MARK']), code: !!this.anc(['CODE']),
      quote: !!bq && !callout, ul: !!li && li.parentNode.tagName === 'UL' && !task, ol: !!li && li.parentNode.tagName === 'OL', task,
      link: !!this.anc(['A']),
    };
    const blk = li ? (task ? 'Checklist' : li.parentNode.tagName === 'OL' ? 'Numbered list' : 'Bulleted list') : bq ? (callout ? 'Callout' : 'Quote') : this.anc(['H1']) ? 'Heading' : this.anc(['H2']) ? 'Subheading' : this.anc(['H3']) ? 'Label' : 'Text';
    const p = this.state.tb;
    if (p && !p.linking && p.x === x && p.y === y && p.blk === blk && p.cell === cell && ACT_KEYS.every(k => p.act && p.act[k] === act[k])) return;
    this.setState({ tb: { x, y, act, blk, cell, linking: false } });
  }
  blockText(blk) {
    const sel = getSelection(), r = sel.getRangeAt(0), pre = document.createRange();
    pre.setStart(blk, 0); pre.setEnd(r.startContainer, r.startOffset);
    return { pre, txt: pre.toString().replace(/ /g, ' ') };
  }
  slashHost() { return this.anc(BLK_TAGS) || this.anc(['TD', 'TH']) || this.editorRef.current; }

  // ---- keyboard ------------------------------------------------------------------
  onEdKey(e) {
    if (this.state.hand && !this.dragging) this.setState({ hand: null });
    if (e.nativeEvent && e.nativeEvent.isComposing) return;
    if (this.state.slash && this.slashKey(e)) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), ed = this.editorRef.current;
    if (mod && !e.altKey && (k === 'z' || k === 'y')) { e.preventDefault(); this.undoKeyAt = Date.now(); return this.histGo(k === 'y' || e.shiftKey ? 1 : -1); }
    const pre = this.anc(['PRE']), cell = this.anc(['TD', 'TH']);
    if (pre) return this.preKey(e, pre, mod, k);
    if (mod && !e.altKey && !e.shiftKey && (k === 'b' || k === 'i' || k === 'u')) { e.preventDefault(); return this.mark(k === 'b' ? 'bold' : k === 'i' ? 'italic' : 'underline'); }
    if (mod && !e.altKey && !e.shiftKey && k === 'e') { e.preventDefault(); return this.toggleWrap('code'); }
    if (mod && e.shiftKey && k === 'h') { e.preventDefault(); return this.toggleWrap('mark'); }
    if (mod && e.shiftKey && k === 'x') { e.preventDefault(); return this.mark('strike'); }
    if (mod && !e.shiftKey && k === 'k') { e.preventDefault(); return this.startLink(); }
    if (mod && e.altKey && /^Digit[0-3]$/.test(e.code)) { e.preventDefault(); const n = e.code.slice(5); return this.setBlock(n === '0' ? 'p' : 'h' + n); }
    if (mod && e.shiftKey && /^Digit[789]$/.test(e.code)) { e.preventDefault(); const n = e.code.slice(5); return n === '7' ? this.list('ol') : n === '8' ? this.list('ul') : this.task(); }
    if (e.key === 'Tab' && !mod && !e.altKey) {
      if (cell) { e.preventDefault(); return this.cellNav(cell, e.shiftKey ? -1 : 1); }
      if (this.anc(['LI'])) { e.preventDefault(); return this.indent(e.shiftKey ? -1 : 1); }
      return;
    }
    if (mod && e.key === 'Enter' && cell) { e.preventDefault(); return this.exitBlock(cell.closest('table')); }
    if (mod || e.altKey) return;
    if (cell && e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) { this.cmd('insertLineBreak'); return this.afterEdit(true); }
      return this.cellNav(cell, 'down');
    }
    const sel = getSelection(); if (!sel.rangeCount || !sel.isCollapsed) return;
    if (e.key === '/' && !cell) {
      const blk = this.anc(BLK_TAGS);
      const txt = blk ? this.blockText(blk).txt : '';
      if (txt === '' || /\s$/.test(txt)) this.slashPending = 'block';
    }
    if (e.key === '[' && this.blockText(this.slashHost()).txt.endsWith('[')) this.slashPending = 'link';
    if (e.key === ' ' && this.wrapTag(sel)) { e.preventDefault(); return this.afterEdit(true); }
    if (cell) return;
    if (e.key === ' ') {
      let blk = this.anc(['P', 'DIV', 'LI', 'H1', 'H2', 'H3', 'BLOCKQUOTE']);
      if (!blk) { this.cmd('formatBlock', '<p>'); blk = this.anc(['P']); }
      if (!blk || (blk.tagName !== 'P' && blk.tagName !== 'DIV') || blk.parentNode !== ed) return;
      const { pre: head, txt } = this.blockText(blk);
      const map = { '#': 'h1', '##': 'h2', '###': 'h3', '>': 'quote', '-': 'ul', '*': 'ul', '+': 'ul', '1.': 'ol', '1)': 'ol', '[]': 'task', '[ ]': 'task', '```': 'code' };
      const kind = map[txt]; if (!kind) return;
      e.preventDefault();
      sel.removeAllRanges(); sel.addRange(head); this.cmd('delete');
      return this.applyBlock(kind);
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      const blk = this.anc(['P', 'DIV']);
      if (blk && blk.parentNode === ed) {
        const t = blk.textContent.trim(), f = t.match(/^```([\w+#.-]*)$/);
        if (t === '---' || t === '***' || f) {
          e.preventDefault();
          const r = document.createRange(); r.selectNodeContents(blk); sel.removeAllRanges(); sel.addRange(r);
          this.cmd('delete');
          return f ? this.setBlock('code', f[1]) : this.insertBlock('hr');
        }
      }
      const q = this.anc(['BLOCKQUOTE']);
      if (q) { e.preventDefault(); return this.quoteEnter(q); }
      const li = this.anc(['LI']);
      if (li && this.liOwn(li) === '') { e.preventDefault(); return this.liExit(li); }
    }
    if (e.key === 'Backspace') {
      const li = this.anc(['LI']);
      if (li && this.blockText(li).txt.replace(/​/g, '') === '') { e.preventDefault(); return this.liExit(li); }
      const blk = this.anc(['H1', 'H2', 'H3', 'BLOCKQUOTE']);
      if (blk && this.blockText(blk).txt === '') { e.preventDefault(); return this.setBlock('p'); }
    }
  }
  onEdPaste(e) {
    e.preventDefault();
    const cd = e.clipboardData || window.clipboardData, text = cd.getData('text/plain') || '';
    let html = ''; try { html = cd.getData('text/html') || ''; } catch (err) {}
    if (!text && !html) return;
    const sel = getSelection();
    if (this.anc(['PRE'])) return this.preInsert(text.replace(/\r\n?/g, '\n'));
    const one = text.trim();
    if (/^(https?:\/\/|mailto:)\S+$/i.test(one) && sel.rangeCount && !sel.isCollapsed && !this.anc(['A'])) return this.exec('createLink', one);
    if (this.anc(['TD', 'TH'])) return this.exec('insertText', text.replace(/\s*\n\s*/g, ' '));
    let md = '';
    if (html && /<(p|div|h[1-6]|ul|ol|li|table|pre|blockquote|b|strong|i|em|a|u|s|del|code|mark|br|span)\b/i.test(html)) {
      try { md = htmlToMd(new DOMParser().parseFromString(html, 'text/html').body); } catch (err) { md = ''; }
    }
    if (!md.trim()) {
      if (!text.includes('\n')) return this.exec('insertText', text);
      md = text;
    }
    let h = mdToHtml(md);
    const m = h.match(/^<p>([\s\S]*)<\/p>$/);
    if (m && !m[1].includes('<p>')) h = m[1];
    this.exec('insertHTML', h);
  }
  onEdMouseDown(e) {
    const c = e.target.closest && e.target.closest('[data-check]'); if (!c) return;
    e.preventDefault();
    const li = c.parentNode;
    li.setAttribute('data-task', li.getAttribute('data-task') === '1' ? '0' : '1');
    this.afterEdit(true);
  }
  // Wraps a just-typed #tag in a tag span when Space is pressed after it.
  wrapTag(sel) {
    const r = sel.getRangeAt(0), node = r.startContainer;
    if (node.nodeType !== 3 || !node.parentNode || node.parentNode.closest('a,code,[data-tag]')) return false;
    const before = node.nodeValue.slice(0, r.startOffset).replace(/ /g, ' ');
    const m = before.match(/(^|\s)(#[\p{L}\p{N}_-]+)$/u);
    if (!m) return false;
    const tr = document.createRange(); tr.setStart(node, r.startOffset - m[2].length); tr.setEnd(node, r.startOffset);
    const span = document.createElement('span'); span.setAttribute('data-tag', ''); tr.surroundContents(span);
    const sp = document.createTextNode(' '); span.after(sp);
    const nr = document.createRange(); nr.setStart(sp, 1); nr.collapse(true); sel.removeAllRanges(); sel.addRange(nr);
    return true;
  }
  onEdClick = e => {
    const a = e.target.closest && e.target.closest('a'); if (!a) return;
    const h = a.getAttribute('href') || '';
    if (h.startsWith('#entry:')) { e.preventDefault(); this.openEntry(h.slice(7)); }
    else if (e.metaKey || e.ctrlKey) window.open(a.href, '_blank', 'noopener');
  };
  onLinkKey = e => {
    if (e.key === 'Enter') { e.preventDefault(); this.endLink(e.target.value.trim()); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.endLink(''); }
  };
  openEntry(id) { if (this.state.entries.some(x => x.id === id)) this.setState({ activeId: id }); }

  // In focus mode, fades every top-level block except the one holding the caret.
  applyDim() {
    const ed = this.editorRef.current; if (!ed) return;
    const on = this.state.focus && this.state.settings.dim, sel = getSelection();
    let cur = null;
    if (on && sel.rangeCount && ed.contains(sel.anchorNode)) { let n = sel.anchorNode; while (n && n.parentNode !== ed) n = n.parentNode; cur = n; }
    for (const c of ed.children) {
      const d = !!(on && cur && c !== cur);
      if (d !== c.hasAttribute('data-dim')) { if (d) c.setAttribute('data-dim', ''); else c.removeAttribute('data-dim'); }
    }
  }
  // Keeps the caret near 45% of the writing area's height.
  typewriter() {
    if (!this.state.settings.typewriter) return;
    const sc = this.scrollRef.current, ed = this.editorRef.current, sel = getSelection();
    if (!sc || !ed || !sel.rangeCount || !sel.isCollapsed || !ed.contains(sel.anchorNode)) return;
    let rect = sel.getRangeAt(0).getClientRects()[0];
    if (!rect) { const b = this.anc(BLK_TAGS); if (!b) return; rect = b.getBoundingClientRect(); }
    const s = sc.getBoundingClientRect(), d = rect.top - (s.top + s.height * 0.45);
    if (Math.abs(d) > 6) sc.scrollTo({ top: sc.scrollTop + d, behavior: 'smooth' });
  }

  // ---------- block drag handles ----------

  onWrapMove = e => {
    if (this.dragging) return;
    const ed = this.editorRef.current, w = this.wrapRef.current; if (!ed || !w) return;
    const y = e.clientY - w.getBoundingClientRect().top, kids = [...ed.children];
    let idx = -1;
    for (let i = 0; i < kids.length; i++) { const k = kids[i]; if (y >= k.offsetTop - 10 && y < k.offsetTop + k.offsetHeight + 10) { idx = i; break; } }
    if (idx < 0) { if (this.state.hand) this.setState({ hand: null }); return; }
    const k = kids[idx], lh = parseFloat(getComputedStyle(k).lineHeight) || 32;
    const hy = Math.round(k.offsetTop + Math.max(0, (Math.min(lh, k.offsetHeight) - 24) / 2));
    const h = this.state.hand;
    if (!h || h.idx !== idx || h.y !== hy) this.setState({ hand: { idx, y: hy } });
  };
  onHandDown = e => {
    e.preventDefault();
    const h = this.state.hand, ed = this.editorRef.current; if (!h || !ed) return;
    const node = ed.children[h.idx]; if (!node) return;
    this.dragging = { idx: h.idx, to: null };
    node.setAttribute('data-drag', '');
    const move = ev => {
      const w = this.wrapRef.current.getBoundingClientRect(), y = ev.clientY - w.top, kids = [...ed.children];
      let to = kids.length;
      for (let i = 0; i < kids.length; i++) if (y < kids[i].offsetTop + kids[i].offsetHeight / 2) { to = i; break; }
      this.dragging.to = to;
      const prev = kids[to - 1], next = kids[to];
      const dy = !prev ? next.offsetTop - 8 : !next ? prev.offsetTop + prev.offsetHeight + 6 : (prev.offsetTop + prev.offsetHeight + next.offsetTop) / 2 - 1;
      this.setState({ drop: { y: Math.round(dy) } });
    };
    const up = () => {
      window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up);
      const { idx, to } = this.dragging; this.dragging = null;
      node.removeAttribute('data-drag');
      this.setState({ drop: null, hand: null });
      if (to != null && to !== idx && to !== idx + 1) { ed.insertBefore(node, ed.children[to] || null); this.afterEdit(true); }
    };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  };

  // ---------- table of contents ----------

  heads() { const ed = this.editorRef.current; return ed ? [...ed.children].filter(h => /^H[123]$/.test(h.tagName) && h.textContent.trim()) : []; }
  onScroll = () => {
    const sc = this.scrollRef.current; if (!sc) return;
    const top = sc.getBoundingClientRect().top + 140; let a = 0;
    this.heads().forEach((h, i) => { if (h.getBoundingClientRect().top <= top) a = i; });
    if (a !== this.state.tocActive) this.setState({ tocActive: a });
  };
  tocGo(i) {
    const sc = this.scrollRef.current, h = this.heads()[i]; if (!sc || !h) return;
    sc.scrollTo({ top: sc.scrollTop + h.getBoundingClientRect().top - sc.getBoundingClientRect().top - 48, behavior: 'smooth' });
  }

  fmt(key) {
    switch (key) {
      case 'bold': case 'italic': case 'underline': case 'strike': return this.mark(key);
      case 'mark': return this.toggleWrap('mark');
      case 'code': return this.toggleWrap('code');
      case 'turn': return this.state.slash ? this.setState({ slash: null }) : this.openSlash('turn');
      case 'quote': return this.setBlock('quote', null, true);
      case 'ul': case 'ol': return this.list(key);
      case 'task': return this.task();
      case 'link': return this.startLink();
    }
  }

  // ---------- render ----------

  renderSidebar(active, visible) {
    const { entries, filter, query, settings, tag, showArchived } = this.state;
    const prompt = PROMPTS[Math.floor(Date.now() / DAY) % PROMPTS.length];
    const filterDefs = [{ id: 'all', label: 'All' }, ...KINDS.map(k => ({ id: k.id, label: k.plural }))];
    const tc = {}; entries.forEach(e => { if (!e.archived) tagsOf(e.body).forEach(t => { tc[t] = (tc[t] || 0) + 1; }); });
    const allTags = Object.keys(tc).sort((a, b) => tc[b] - tc[a] || a.localeCompare(b)).slice(0, 10);
    const archivedCount = entries.filter(e => e.archived).length;
    const otd = settings.otd && !showArchived ? this.otdPick() : null;
    return (
      <aside style={{ width: this.state.focus ? 0 : 300, flexShrink: 0, overflow: 'hidden', background: 'var(--paper2)', borderRight: '1px solid var(--line)', transition: 'width .45s cubic-bezier(.4,0,.2,1), background .4s ease' }}>
        <div style={{ width: 300, height: '100%', display: 'flex', flexDirection: 'column' }}>
          <div className="drag" style={{ height: 52, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 14px 0 18px' }}>
            {isMac ? <TrafficLightSpace /> : <span />}
            <div style={{ display: 'flex', gap: 2 }}>
              <button className="h-icon" onClick={() => this.setState({ streakOpen: true })} title="Writing calendar" style={S.iconBtn}><Icon.Calendar /></button>
              <button className="h-icon" onClick={() => this.setState({ settingsOpen: true })} title={`Settings (${MOD},)`} style={S.iconBtn}><Icon.Sliders /></button>
              <button className="h-icon" onClick={() => this.newEntry()} title={`New entry (${MOD}N)`} style={S.iconBtn}><Icon.Plus /></button>
            </div>
          </div>

          <div className="drag" style={{ padding: '6px 22px 18px', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <div style={{ fontFamily: 'var(--f-display)', fontSize: z(30), lineHeight: 1, letterSpacing: '-0.01em' }}>Margin</div>
            <div style={{ fontSize: z(12), color: 'var(--ink3)' }}>{entries.length + (entries.length === 1 ? ' entry' : ' entries')}</div>
          </div>

          <div style={{ position: 'relative', padding: '0 14px' }}>
            <input value={query} onChange={e => this.setState({ query: e.target.value })} placeholder="Search your thoughts" style={{ width: '100%', height: 34, padding: '0 48px 0 12px', border: 'none', outline: 'none', borderRadius: 8, background: 'var(--hover)', fontSize: z(13) }} />
            <button className="h-ink" onClick={() => this.toggleSwitcher()} title="Quick switcher" style={{ position: 'absolute', right: 21, top: 7, height: 20, padding: '0 6px', border: 'none', borderRadius: 5, background: 'var(--paper)', boxShadow: '0 0 0 0.5px var(--line)', fontSize: z(11), color: 'var(--ink3)', cursor: 'pointer' }}>{MOD}P</button>
          </div>

          <div style={{ display: 'flex', gap: 14, padding: '16px 22px 10px', fontSize: z(12.5) }}>
            {filterDefs.map(f => (
              <button key={f.id} className="h-ink" onClick={() => this.setState({ filter: f.id })} style={{ border: 'none', background: 'transparent', padding: '0 0 4px', cursor: 'pointer', color: filter === f.id ? 'var(--ink)' : 'var(--ink3)', borderBottom: '1px solid ' + (filter === f.id ? 'var(--ink)' : 'transparent'), transition: 'color .2s' }}>{f.label}</button>
            ))}
          </div>

          {allTags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', padding: '0 22px 8px', fontSize: z(12) }}>
              {allTags.map(t => (
                <button key={t} className="h-ink" onClick={() => this.setState({ tag: tag === t ? null : t })} style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', color: tag === t ? 'var(--accent)' : 'var(--ink3)', transition: 'color .2s' }}>#{t}</button>
              ))}
            </div>
          )}

          {settings.prompt && (
            <button className="h-card" onClick={() => this.newEntry(prompt, 'reflection')} style={{ margin: '8px 14px 10px', padding: '14px 14px 15px', textAlign: 'left', border: '1px solid var(--line)', borderRadius: 10, background: 'var(--paper)', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 6, transition: 'border-color .2s' }}>
              <span style={S.label}>Today’s prompt</span>
              <span style={{ fontFamily: 'var(--f-text)', fontStyle: 'italic', fontSize: z(16), lineHeight: 1.35, color: 'var(--ink)', textWrap: 'pretty' }}>{prompt}</span>
            </button>
          )}

          {otd && (
            <button className="h-card" onClick={() => this.openEntry(otd.e.id)} style={{ margin: '0 14px 10px', padding: '11px 14px 12px', textAlign: 'left', border: '1px dashed var(--line)', borderRadius: 10, background: 'transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 4, transition: 'border-color .2s' }}>
              <span style={S.label}>{otd.label}</span>
              <span style={{ fontFamily: 'var(--f-text)', fontSize: z(15), lineHeight: 1.3, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{otd.e.title || 'Untitled'}</span>
            </button>
          )}

          <div style={{ flex: 1, overflowY: 'auto', padding: '6px 8px 16px', display: 'flex', flexDirection: 'column', gap: 2 }}>
            {visible.map(e => {
              const k = kindOf(e);
              const ex = plain(e.body).replace(/\s+/g, ' ').trim();
              const p = e.kind === 'aspiration' ? progOf(e.body) : null;
              return (
                <button key={e.id} className="h-item" onClick={() => this.setState({ activeId: e.id })} style={{ flexShrink: 0, textAlign: 'left', border: 'none', cursor: 'pointer', padding: '12px 14px 13px', borderRadius: 9, background: e.id === active.id ? 'var(--active)' : 'transparent', display: 'flex', flexDirection: 'column', gap: 5, transition: 'background .15s' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 7, width: '100%', fontSize: z(11.5), color: 'var(--ink3)' }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: k.color }} />
                    <span>{(e.archived ? 'Archived · ' : '') + (e.kind === 'aspiration' ? k.label + ' · ' + (e.horizon || 'This year') : k.label)}</span>
                    <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>{e.pinned && <Icon.Pin />}{dateLabel(e.created)}</span>
                  </span>
                  <span style={{ fontFamily: 'var(--f-text)', fontSize: z(16), fontWeight: 500, lineHeight: 1.3, color: 'var(--ink)' }}>
                    {e.icon && <span style={{ color: 'var(--accent)', marginRight: 7 }}>{e.icon + TEXT_GLYPH}</span>}{e.title || 'Untitled'}
                  </span>
                  <span style={{ fontSize: z(12.5), lineHeight: 1.5, color: 'var(--ink2)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{ex ? ex.slice(0, 140) : 'Empty page'}</span>
                  {p && <span style={{ display: 'block', width: '100%', height: 2, marginTop: 4, borderRadius: 1, background: 'var(--line)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: pct(p), background: k.color }} /></span>}
                </button>
              );
            })}
            {visible.length === 0 && (
              <div style={{ padding: '40px 20px', textAlign: 'center', fontFamily: 'var(--f-text)', fontStyle: 'italic', fontSize: z(15), color: 'var(--ink3)' }}>Nothing here yet.</div>
            )}
            {(archivedCount > 0 || showArchived) && (
              <button className="h-ink" onClick={() => this.setState({ showArchived: !showArchived })} style={{ flexShrink: 0, margin: '10px 6px 0', padding: 8, border: 'none', background: 'transparent', cursor: 'pointer', fontSize: z(12), color: 'var(--ink3)', textAlign: 'left', transition: 'color .2s' }}>
                {showArchived ? '← Back to entries' : 'Archive · ' + archivedCount}
              </button>
            )}
          </div>
        </div>
      </aside>
    );
  }

  renderToolbar() {
    const { tb } = this.state;
    return (
      <div
        onMouseDown={e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); }}
        style={{ position: 'absolute', zIndex: 5, left: tb.x, top: tb.y, transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 1, padding: 4, borderRadius: 10, background: 'var(--raised)', boxShadow: '0 0 0 1px var(--line), 0 12px 30px -10px rgba(20,16,12,0.35), 0 2px 6px rgba(20,16,12,0.08)', fontFamily: 'var(--f-ui)', whiteSpace: 'nowrap' }}
      >
        {tb.linking ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 4px 0 10px', width: 420 }}>
            <span style={{ flexShrink: 0, display: 'flex', color: 'var(--ink3)' }}><Icon.Link size={14} /></span>
            <input ref={this.linkRef} onKeyDown={this.onLinkKey} placeholder="Paste a link and press Enter" style={{ flex: 1, minWidth: 0, height: 30, border: 'none', outline: 'none', background: 'transparent', fontSize: z(13), color: 'var(--ink)' }} />
            <span style={{ fontSize: z(11.5), color: 'var(--ink3)' }}>Esc</span>
          </div>
        ) : TOOLBAR.filter(b => !(tb.cell && b.block)).map((b, i) => b.sep ? <span key={i} style={S.tbSep} /> : b.key === 'turn' ? (
          <button key="turn" className="h-tb" title="Turn into" aria-label={'Turn into. Current block: ' + (tb.blk || 'Text')} onClick={() => this.fmt('turn')} style={{ height: 30, padding: '0 8px 0 10px', display: 'flex', alignItems: 'center', gap: 7, border: 'none', borderRadius: 7, cursor: 'pointer', fontSize: z(13), background: 'transparent', color: 'var(--ink)' }}>
            <span>{tb.blk || 'Text'}</span>
            <svg aria-hidden="true" width="8" height="5" viewBox="0 0 8 5" fill="none" style={{ color: 'var(--ink2)' }}><path d="M1 1l3 3 3-3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        ) : (
          <button
            key={b.key}
            className="h-tb"
            title={b.title}
            aria-label={b.title.split('  ')[0]}
            onClick={() => this.fmt(b.key)}
            style={{ ...S.tbBtn, ...b.style, background: tb.act && tb.act[b.key] ? 'var(--hover)' : 'transparent', color: tb.act && tb.act[b.key] ? 'var(--accent)' : 'var(--ink2)' }}
          >{b.content}</button>
        ))}
      </div>
    );
  }

  // Shown under a table while the caret is inside it.
  renderTableBar() {
    const { tbl } = this.state;
    const b = { height: 26, padding: '0 9px', border: 'none', borderRadius: 6, background: 'transparent', cursor: 'pointer', color: 'var(--ink2)' };
    const sep = k => <span key={k} style={{ width: 1, height: 14, margin: '0 3px', background: 'var(--line)' }} />;
    const btn = (op, label) => <button key={op} className="h-icon" style={b} onClick={() => this.tableOp(op)}>{label}</button>;
    return (
      <div role="toolbar" aria-label="Table" onMouseDown={e => e.preventDefault()} style={{ position: 'absolute', zIndex: 4, left: tbl.x, top: tbl.y, transform: 'translateX(-100%)', display: 'flex', alignItems: 'center', gap: 1, padding: 3, borderRadius: 9, background: 'var(--raised)', boxShadow: '0 0 0 1px var(--line), 0 10px 24px -10px rgba(20,16,12,0.3), 0 2px 6px rgba(20,16,12,0.06)', fontFamily: 'var(--f-ui)', fontSize: z(12.5), whiteSpace: 'nowrap' }}>
        {[btn('row', '+ Row'), btn('col', '+ Column'), sep('s1'), btn('delRow', 'Delete row'), btn('delCol', 'Delete column'), sep('s2'), btn('del', 'Delete table')]}
      </div>
    );
  }

  renderSlash() {
    const { slash } = this.state, items = this.menuList(slash);
    if (!items.length) return null;
    return (
      <div ref={this.slashRef} onMouseDown={e => e.preventDefault()} style={{ ...S.popover, position: 'absolute', zIndex: 6, left: slash.x, top: slash.y, width: 310, maxHeight: 340, overflowY: 'auto', padding: 6, boxShadow: S.popover.boxShadow + ', 0 2px 6px rgba(20,16,12,0.08)', fontFamily: 'var(--f-ui)', display: 'flex', flexDirection: 'column', gap: 1 }}>
        <div style={{ ...S.label, padding: '6px 10px' }}>{slash.mode === 'link' ? 'Link to entry' : slash.mode === 'turn' ? 'Turn into' : 'Insert'}</div>
        {items.map((s, i) => (
          <button
            key={s.id}
            data-on={i === slash.i ? '1' : '0'}
            onMouseDown={e => { e.preventDefault(); this.applySlash(s.id); }}
            onMouseEnter={() => { if (this.state.slash && this.state.slash.i !== i) this.setState(st => ({ slash: st.slash && { ...st.slash, i } })); }}
            style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '6px 8px', border: 'none', borderRadius: 8, background: i === slash.i ? 'var(--hover)' : 'transparent', cursor: 'pointer', textAlign: 'left' }}
          >
            <span style={{ width: 34, height: 34, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 7, background: 'var(--paper)', boxShadow: '0 0 0 1px var(--line)', fontFamily: 'var(--f-display)', fontSize: z(18), lineHeight: 1, color: 'var(--ink2)' }}>{s.glyph}</span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ fontSize: z(13.5), color: 'var(--ink)' }}>{s.label}</span>
              <span style={{ fontSize: z(12), color: 'var(--ink3)' }}>{s.desc}</span>
            </span>
            <span style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: z(11.5), color: 'var(--ink3)' }}>{s.hint}</span>
          </button>
        ))}
      </div>
    );
  }

  renderPicker(active) {
    const { picker } = this.state, hasIcon = !!active.icon, hasCover = !!active.cover;
    const top = picker === 'icon' ? (hasIcon ? (hasCover ? 28 : 88) : 34) : (hasCover ? 0 : hasIcon ? 128 : 34);
    const box = { ...S.popover, position: 'absolute', zIndex: 7, top, padding: 12, display: 'flex', flexDirection: 'column', fontFamily: 'var(--f-ui)' };
    const head = (label, onRemove) => (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px' }}>
        <span style={S.label}>{label}</span>
        {onRemove && <button className="h-accent" onClick={onRemove} style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontSize: z(12), color: 'var(--ink3)' }}>Remove</button>}
      </div>
    );
    if (picker === 'icon') return (
      <div ref={this.pickerRef} style={{ ...box, left: -8, width: 316, gap: 10 }}>
        {head('Icon', hasIcon && (() => { this.update({ icon: '' }); this.setState({ picker: null }); }))}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0,1fr))', gap: 4 }}>
          {GLYPHS.map(ch => (
            <button key={ch} className="h-bg" onClick={() => { this.update({ icon: ch }); this.setState({ picker: null }); }} style={{ height: 44, border: 'none', borderRadius: 8, background: active.icon === ch ? 'var(--hover)' : 'transparent', cursor: 'pointer', fontFamily: 'var(--f-display)', fontSize: z(26), lineHeight: 1, color: 'var(--accent)' }}>{ch + TEXT_GLYPH}</button>
          ))}
        </div>
      </div>
    );
    return (
      <div ref={this.pickerRef} style={{ ...box, left: hasCover ? 'calc(100% - 332px)' : -8, width: 340, gap: 12 }}>
        {head('Cover', hasCover && (() => { this.update({ cover: '' }); this.setState({ picker: null, coverHover: false }); }))}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 8 }}>
          {TONES.map(t => (
            <button key={t.name} onClick={() => this.update({ cover: t.v })} title={t.name} style={{ height: 44, border: 'none', borderRadius: 8, cursor: 'pointer', background: t.v, boxShadow: active.cover === t.v ? '0 0 0 2px var(--raised), 0 0 0 4px var(--accent)' : 'inset 0 0 0 1px rgba(0,0,0,0.06)', transition: 'box-shadow .15s' }} />
          ))}
        </div>
        <button className="h-upload" onClick={() => this.fileRef.current && this.fileRef.current.click()} style={{ height: 38, border: '1px dashed var(--ink3)', borderRadius: 8, background: 'transparent', cursor: 'pointer', fontSize: z(13), color: 'var(--ink2)' }}>Upload an image</button>
        <input ref={this.fileRef} type="file" accept="image/*" onChange={this.onCoverFile} style={{ display: 'none' }} />
      </div>
    );
  }

  renderHeaderBlock(active) {
    const { picker, headHover } = this.state;
    const hasIcon = !!active.icon, hasCover = !!active.cover;
    const prog = active.kind === 'aspiration' ? progOf(active.body) : null;
    const openPicker = p => this.setState(s => ({ picker: s.picker === p ? null : p }));
    return (
      <div onMouseEnter={() => this.setState({ headHover: true })} onMouseLeave={() => this.setState({ headHover: false })} style={{ position: 'relative' }}>
        {hasIcon && (
          <button data-picker-trigger="" className="h-paper2" onClick={() => openPicker('icon')} title="Change icon" style={{ position: 'relative', zIndex: 2, width: 80, height: 80, margin: hasCover ? '-60px 0 14px -10px' : '0 0 14px -10px', display: 'grid', placeItems: 'center', border: 'none', borderRadius: 16, background: 'var(--paper)', cursor: 'pointer', fontFamily: 'var(--f-display)', fontSize: z(50), lineHeight: 1, color: 'var(--accent)', transition: 'background .2s' }}>{active.icon + TEXT_GLYPH}</button>
        )}
        {(!hasIcon || !hasCover) && (
          <div style={{ display: 'flex', gap: 2, height: 28, margin: '0 0 14px -10px', opacity: headHover || picker ? 1 : 0, transition: 'opacity .2s' }}>
            {!hasIcon && <button data-picker-trigger="" className="h-soft" onClick={() => openPicker('icon')} style={S.addBtn}><span style={{ fontFamily: 'var(--f-display)', fontSize: z(16), lineHeight: 1 }}>{'✦' + TEXT_GLYPH}</span>Add icon</button>}
            {!hasCover && <button data-picker-trigger="" className="h-soft" onClick={() => openPicker('cover')} style={S.addBtn}><Icon.Image />Add cover</button>}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: z(12), letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink3)', marginBottom: 22 }}>
          <span>{new Date(active.created).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          {active.kind === 'aspiration' && <>
            <span style={S.dot} />
            <span style={{ display: 'flex', gap: 12 }}>
              {HORIZONS.map(h => (
                <button key={h} className="h-ink" onClick={() => this.update({ horizon: h })} style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontSize: z(12), letterSpacing: '0.08em', textTransform: 'uppercase', color: (active.horizon || 'This year') === h ? 'var(--accent)' : 'var(--ink3)', transition: 'color .2s' }}>{h}</button>
              ))}
            </span>
          </>}
          {prog && <>
            <span style={S.dot} />
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 56, height: 3, borderRadius: 2, background: 'var(--line)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: pct(prog), background: 'var(--accent)', transition: 'width .4s ease' }} /></span>
              <span>{prog.done + ' of ' + prog.total + ' steps'}</span>
            </span>
          </>}
        </div>
        <textarea
          ref={this.titleRef}
          rows={1}
          value={active.title}
          onChange={e => this.update({ title: e.target.value.replace(/\n/g, ' ') })}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); this.focusEditor(false); } }}
          placeholder="Untitled"
          style={{ display: 'block', width: '100%', border: 'none', outline: 'none', background: 'transparent', padding: 0, resize: 'none', overflow: 'hidden', fieldSizing: 'content', fontFamily: 'var(--f-display)', fontSize: z(50), lineHeight: 1.1, letterSpacing: '-0.015em', color: 'var(--ink)', margin: '0 0 28px', textWrap: 'balance', wordBreak: 'break-word' }}
        />
        {picker && this.renderPicker(active)}
      </div>
    );
  }

  renderMoreMenu(active, right) {
    const close = () => this.setState({ moreOpen: false });
    const snaps = (this.hist[active.id] || []).length;
    const items = [
      { label: active.pinned ? 'Unpin' : 'Pin to top', onClick: () => { this.update({ pinned: !active.pinned }); close(); } },
      { label: active.archived ? 'Restore from archive' : 'Archive', onClick: () => { this.update({ archived: !active.archived }); close(); } },
      { label: 'Version history', hint: snaps ? String(snaps) : '', onClick: () => this.setState({ historyOpen: true, verSel: 0, moreOpen: false }) },
      { sep: true, label: 'Export as Markdown', hint: '.md', onClick: () => { close(); this.exportMd(); } },
      { label: 'Export as PDF', hint: '.pdf', onClick: () => { close(); this.exportPdf(); } },
      { sep: true, label: 'Delete entry', color: 'var(--accent)', onClick: () => { close(); this.deleteEntry(); } },
    ];
    return (
      <div ref={this.moreRef} style={{ ...S.popover, borderRadius: 11, position: 'absolute', zIndex: 8, top: 46, right, width: 228, padding: 5, display: 'flex', flexDirection: 'column', gap: 1 }}>
        {items.map(m => (
          <React.Fragment key={m.label}>
            {m.sep && <span style={{ height: 1, margin: '4px 8px', background: 'var(--line)' }} />}
            <button className="h-bg" onClick={m.onClick} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, height: 32, padding: '0 10px', border: 'none', borderRadius: 7, background: 'transparent', cursor: 'pointer', fontSize: z(13), color: m.color || 'var(--ink)', textAlign: 'left' }}>
              <span>{m.label}</span>
              <span style={{ fontSize: z(11.5), color: 'var(--ink3)' }}>{m.hint || ''}</span>
            </button>
          </React.Fragment>
        ))}
      </div>
    );
  }

  renderSoundPopover() {
    const { sound, settings } = this.state;
    return (
      <div ref={this.soundRef} style={{ ...S.popover, position: 'absolute', zIndex: 8, bottom: 44, right: 16, width: 264, padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={S.label}>Ambient sound</div>
        <div style={{ ...S.segment, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))' }}>
          {SOUNDS.map(([id, label]) => (
            <button key={id} onClick={() => this.setSound(id)} style={{ height: 28, border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: z(12.5), transition: 'all .2s', ...(sound === id ? S.segOn : S.segOff) }}>{label}</button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: z(12), color: 'var(--ink3)' }}>
          <span>Volume</span>
          <input type="range" min="0" max="100" value={settings.volume ?? 40} onChange={e => this.setVolume(+e.target.value)} style={{ flex: 1, minWidth: 0, accentColor: 'var(--accent)' }} />
        </div>
      </div>
    );
  }

  renderToc(toc) {
    const { tocHover, tocActive } = this.state;
    return (
      <div onMouseEnter={() => this.setState({ tocHover: true })} onMouseLeave={() => this.setState({ tocHover: false })} style={{ position: 'absolute', zIndex: 4, top: 110, right: 12, width: tocHover ? 230 : 'auto', display: 'flex', flexDirection: 'column', gap: 2, padding: '10px 12px', borderRadius: 11, background: tocHover ? 'var(--raised)' : 'transparent', boxShadow: tocHover ? '0 0 0 1px var(--line), 0 12px 30px -12px rgba(20,16,12,0.3)' : 'none', transition: 'background .2s, box-shadow .2s' }}>
        {toc.map((h, i) => (
          <button key={i} onClick={() => this.tocGo(i)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 12, minHeight: 20, padding: '2px 0', border: 'none', background: 'transparent', cursor: 'pointer' }}>
            {tocHover && <span style={{ flex: 1, minWidth: 0, textAlign: 'left', paddingLeft: (h.level - 1) * 12, fontSize: z(12.5), lineHeight: 1.35, color: i === tocActive ? 'var(--ink)' : 'var(--ink2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.text}</span>}
            <span style={{ flexShrink: 0, height: 2, width: [18, 12, 8][h.level - 1], borderRadius: 1, background: i === tocActive ? 'var(--ink)' : 'var(--ink3)' }} />
          </button>
        ))}
      </div>
    );
  }

  renderSwitcher() {
    const list = this.swEntries(), on = Math.min(this.state.swI, list.length - 1);
    return (
      <div onClick={() => this.setState({ switcherOpen: false })} style={{ ...S.scrim, zIndex: 12, display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: 110 }}>
        <div onClick={stop} style={{ ...S.modal, width: 560, maxWidth: 'calc(100vw - 40px)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, height: 58, padding: '0 18px', borderBottom: '1px solid var(--line)' }}>
            <span style={{ flexShrink: 0, display: 'flex', color: 'var(--ink3)' }}><Icon.Search /></span>
            <input ref={this.swRef} value={this.state.swQuery} onChange={e => this.setState({ swQuery: e.target.value, swI: 0 })} onKeyDown={this.onSwKey} placeholder="Jump to an entry…" style={{ flex: 1, minWidth: 0, height: '100%', border: 'none', outline: 'none', background: 'transparent', fontFamily: 'var(--f-text)', fontSize: z(19), color: 'var(--ink)' }} />
            <span style={{ fontSize: z(11.5), color: 'var(--ink3)' }}>Esc</span>
          </div>
          <div ref={this.swListRef} style={{ position: 'relative', maxHeight: 380, overflowY: 'auto', padding: 6, display: 'flex', flexDirection: 'column', gap: 1 }}>
            {list.map((it, i) => {
              const e = it.e;
              const glyph = it.create != null ? '+' : e.icon ? e.icon + TEXT_GLYPH : '•';
              const glyphColor = it.create != null ? 'var(--ink2)' : e.icon ? 'var(--accent)' : kindOf(e).color;
              return (
                <button key={e ? e.id : 'create'} data-on={i === on ? '1' : '0'} onClick={() => this.swPick(it)} onMouseEnter={() => { if (this.state.swI !== i) this.setState({ swI: i }); }} style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', border: 'none', borderRadius: 9, background: i === on ? 'var(--active)' : 'transparent', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ width: 22, flexShrink: 0, display: 'grid', placeItems: 'center', fontFamily: 'var(--f-display)', fontSize: z(18), lineHeight: 1, color: glyphColor }}>{glyph}</span>
                  <span style={{ flex: 1, minWidth: 0, fontFamily: 'var(--f-text)', fontSize: z(16), color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.create != null ? 'New entry “' + it.create + '”' : e.title || 'Untitled'}</span>
                  <span style={{ flexShrink: 0, fontSize: z(12), color: 'var(--ink3)' }}>{it.create != null ? MOD + '↵' : (e.archived ? 'Archived · ' : '') + dateLabel(e.created)}</span>
                </button>
              );
            })}
            {list.length === 0 && <div style={{ padding: 28, textAlign: 'center', fontFamily: 'var(--f-text)', fontStyle: 'italic', fontSize: z(15), color: 'var(--ink3)' }}>No entries yet.</div>}
          </div>
          <div style={{ display: 'flex', gap: 18, padding: '10px 18px', borderTop: '1px solid var(--line)', fontSize: z(11.5), color: 'var(--ink3)' }}>
            <span>↑↓ move</span><span>↵ open</span><span>{MOD}↵ new entry</span>
          </div>
        </div>
      </div>
    );
  }

  renderStreak() {
    const sd = this.streakData(), { entries } = this.state;
    const close = () => this.setState({ streakOpen: false });
    const totalWords = entries.reduce((n, e) => n + wc(e.body), 0);
    const firstT = entries.length ? Math.min(...entries.map(e => e.created)) : Date.now();
    const stats = [
      { v: String(sd.streak), label: sd.streak === 1 ? 'day in a row' : 'days in a row' },
      { v: String(sd.written), label: 'days written, last 18 weeks' },
      { v: totalWords.toLocaleString('en-GB'), label: 'words in Margin' },
    ];
    const grid = { display: 'grid', gridTemplateColumns: 'repeat(18, minmax(0,1fr))', gap: 5 };
    return (
      <div onClick={close} style={S.scrim}>
        <div onClick={stop} style={{ ...S.modal, width: 540, padding: '28px 30px 30px', display: 'flex', flexDirection: 'column', gap: 26 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontFamily: 'var(--f-display)', fontSize: z(30), lineHeight: 1 }}>Your writing</div>
            <CloseButton onClick={close} />
          </div>
          <div style={{ display: 'flex', gap: 40 }}>
            {stats.map(s => (
              <div key={s.label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontFamily: 'var(--f-display)', fontSize: z(36), lineHeight: 1 }}>{s.v}</span>
                <span style={{ fontSize: z(12), color: 'var(--ink3)' }}>{s.label}</span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ ...grid, fontSize: z(11), color: 'var(--ink3)' }}>
              {sd.months.map((m, i) => <span key={i} style={{ whiteSpace: 'nowrap' }}>{m.label}</span>)}
            </div>
            <div style={{ ...grid, gridTemplateRows: 'repeat(7, auto)', gridAutoFlow: 'column' }}>
              {sd.cells.map((d, i) => <span key={i} title={d.title} style={{ aspectRatio: '1', borderRadius: '50%', background: d.bg, boxShadow: d.ring }} />)}
            </div>
          </div>
          <div style={{ fontFamily: 'var(--f-text)', fontStyle: 'italic', fontSize: z(15), color: 'var(--ink2)' }}>
            {'Writing here since ' + new Date(firstT).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + '.'}
          </div>
        </div>
      </div>
    );
  }

  renderHistory(active, words) {
    const { verSel } = this.state;
    const close = () => this.setState({ historyOpen: false });
    const hl = (this.hist[active.id] || []).slice().reverse();
    const verV = this.versionAt();
    const versions = [{ label: 'Current version', sub: 'Now · ' + words + ' words', i: 0 }, ...hl.map((v, j) => ({ label: fmtTime(v.t), sub: wc(v.body) + ' words', i: j + 1 }))];
    return (
      <div onClick={close} style={S.scrim}>
        <div onClick={stop} style={{ ...S.modal, width: 880, maxWidth: 'calc(100vw - 40px)', height: 620, maxHeight: 'calc(100vh - 40px)', display: 'flex', overflow: 'hidden' }}>
          <div style={{ width: 240, flexShrink: 0, display: 'flex', flexDirection: 'column', background: 'var(--paper2)', borderRight: '1px solid var(--line)' }}>
            <div style={{ padding: '24px 22px 14px', fontFamily: 'var(--f-display)', fontSize: z(26), lineHeight: 1 }}>History</div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 12px', display: 'flex', flexDirection: 'column', gap: 2 }}>
              {versions.map(v => (
                <button key={v.i} className="h-item" onClick={() => this.setState({ verSel: v.i })} style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 3, padding: '10px 14px', border: 'none', borderRadius: 8, background: verSel === v.i ? 'var(--active)' : 'transparent', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ fontSize: z(13), color: 'var(--ink)' }}>{v.label}</span>
                  <span style={{ fontSize: z(12), color: 'var(--ink3)' }}>{v.sub}</span>
                </button>
              ))}
            </div>
            <div style={{ padding: '12px 22px 18px', fontSize: z(11.5), lineHeight: 1.5, color: 'var(--ink3)' }}>A version is kept every few minutes while you write.</div>
          </div>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <div style={{ height: 56, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, padding: '0 14px', borderBottom: '1px solid var(--line)' }}>
              {verSel > 0 && <button onClick={() => this.restoreVersion()} style={{ height: 32, padding: '0 14px', border: 'none', borderRadius: 8, background: 'var(--ink)', color: 'var(--paper)', fontSize: z(13), cursor: 'pointer' }}>Restore this version</button>}
              <CloseButton onClick={close} />
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '40px 56px 60px' }}>
              <div style={{ fontFamily: 'var(--f-display)', fontSize: z(38), lineHeight: 1.1, letterSpacing: '-0.01em', marginBottom: 24, textWrap: 'balance' }}>{verV.title || 'Untitled'}</div>
              <div ref={this.verRef} className="mg-ed" style={{ fontFamily: 'var(--write-font)', fontSize: z(17), lineHeight: 1.7, color: 'var(--ink)' }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  renderSettings() {
    const { settings } = this.state;
    const close = () => this.closeSettings();
    return (
      <div onClick={close} style={S.scrim}>
        {this.state.signOutAsk && this.renderSignOutAsk()}
        <div role="dialog" aria-label="Settings" onClick={stop} style={{ ...S.modal, width: 480, maxHeight: 'min(700px, calc(100vh - 40px))', overflowY: 'auto', padding: '28px 30px 30px', display: 'flex', flexDirection: 'column', gap: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontFamily: 'var(--f-display)', fontSize: z(30), lineHeight: 1 }}>Settings</div>
            <CloseButton onClick={close} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={S.label}>Theme</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {THEME_CARDS.map(c => {
                const on = settings.theme === c.id;
                return (
                  <button key={c.id} onClick={() => this.setSetting('theme', c.id)} style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <span style={{ display: 'flex', width: '100%', height: 104, borderRadius: 10, overflow: 'hidden', background: c.bg, boxShadow: `0 0 0 ${on ? '2px' : '1px'} ${on ? 'var(--accent)' : 'var(--line)'}`, transition: 'box-shadow .2s' }}>
                      <span style={{ width: '34%', background: c.side, padding: '12px 9px', display: 'flex', flexDirection: 'column', gap: 7 }}>
                        {['70%', '90%', '60%'].map(w => <span key={w} style={{ height: 4, width: w, borderRadius: 2, background: c.soft }} />)}
                      </span>
                      <span style={{ flex: 1, padding: '16px 14px', display: 'flex', flexDirection: 'column', gap: 7 }}>
                        <span style={{ fontFamily: 'var(--f-display)', fontSize: z(18), lineHeight: 1, color: c.ink }}>Aa</span>
                        {['92%', '80%', '86%'].map(w => <span key={w} style={{ height: 3, width: w, borderRadius: 2, background: c.soft }} />)}
                      </span>
                    </span>
                    <span style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingLeft: 2 }}>
                      <span style={{ fontSize: z(13.5), fontWeight: 500, color: 'var(--ink)' }}>{c.label}</span>
                      <span style={{ fontSize: z(12), color: 'var(--ink3)' }}>{c.sub}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={S.label}>Writing font</div>
            <div style={{ ...S.segment, display: 'grid', gridTemplateColumns: '1fr 1fr', borderRadius: 10 }}>
              {FONT_OPTIONS.map(f => (
                <button key={f.id} onClick={() => this.setSetting('font', f.id)} style={{ display: 'flex', alignItems: 'center', gap: 10, height: 40, padding: '0 12px', border: 'none', borderRadius: 7, cursor: 'pointer', transition: 'all .2s', ...(settings.font === f.id ? S.segOn : S.segOff) }}>
                  <span style={{ fontFamily: f.family, fontSize: z(19), lineHeight: 1 }}>Aa</span>
                  <span style={{ fontSize: z(12.5) }}>{f.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={S.label}>Text size</div>
            <div role="group" aria-label="Text size" style={{ ...S.segment, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', borderRadius: 10 }}>
              {TEXT_SIZES.map(t => {
                const on = (settings.textSize || 'Default') === t.id;
                return (
                  <button key={t.id} aria-pressed={on} onClick={() => this.setSetting('textSize', t.id)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, height: 40, padding: '0 10px', border: 'none', borderRadius: 7, cursor: 'pointer', transition: 'all .2s', ...(on ? S.segOn : S.segOff) }}>
                    <span aria-hidden="true" style={{ fontFamily: 'var(--f-display)', fontSize: Math.round(18 * t.scale) + 'px', lineHeight: 1 }}>Aa</span>
                    <span style={{ fontSize: z(12.5) }}>{t.id}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {TOGGLES.map(t => (
              <button key={t.k} role="switch" aria-checked={!!settings[t.k]} onClick={() => this.setSetting(t.k, !settings[t.k])} style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, textAlign: 'left' }}>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontSize: z(13.5), fontWeight: 500, color: 'var(--ink)' }}>{t.label}</span>
                  <span style={{ fontSize: z(12), color: 'var(--ink3)' }}>{t.sub}</span>
                </span>
                <span style={{ flexShrink: 0, width: 36, height: 20, borderRadius: 10, padding: 2, background: settings[t.k] ? 'var(--accent)' : 'var(--active)', transition: 'background .2s' }}>
                  <span style={{ display: 'block', width: 16, height: 16, borderRadius: '50%', background: '#FFFFFF', boxShadow: '0 1px 2px rgba(0,0,0,0.2)', transform: settings[t.k] ? 'translateX(16px)' : 'translateX(0)', transition: 'transform .2s' }} />
                </span>
              </button>
            ))}
          </div>

          {this.renderSync()}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 22, borderTop: '1px solid var(--line)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <div style={S.label}>Writing shortcuts</div>
              <div style={{ fontSize: z(12), color: 'var(--ink3)' }}>Type at the start of a line, then space</div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 18, rowGap: 9, fontSize: z(12.5) }}>
              {SHORTCUTS.map(([keys, label]) => (
                <span key={keys} style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
                  <code style={{ minWidth: 44, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: z(12), color: 'var(--ink2)' }}>{keys}</code>
                  <span>{label}</span>
                </span>
              ))}
            </div>
            <div style={{ fontSize: z(12), color: 'var(--ink3)' }}>Select text for the formatting bar. Its first button turns a block into any other type.</div>
          </div>
        </div>
      </div>
    );
  }

  render() {
    const { entries, activeId, filter, query, focus, saving, settings, settingsOpen, tb, slash, coverHover, picker, tag, showArchived, moreOpen, soundOpen, sound, switcherOpen, streakOpen, historyOpen, hand, drop } = this.state;
    const active = entries.find(e => e.id === activeId) || entries[0] || { kind: 'reflection', title: '', body: '', created: Date.now() };
    const q = query.trim().toLowerCase();
    const visible = entries
      .filter(e => showArchived ? e.archived : !e.archived)
      .filter(e => (filter === 'all' || e.kind === filter) && (!tag || tagsOf(e.body).includes(tag)) && (!q || (e.title + ' ' + plain(e.body)).toLowerCase().includes(q)))
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.created - a.created);
    const words = wc(active.body);
    const hasCover = !!active.cover, wide = !!settings.wide;
    const toc = [];
    let fence = false;
    for (const l of (active.body || '').split('\n')) {
      if (/^```/.test(l)) { fence = !fence; continue; }
      if (fence) continue;
      const m = l.match(/^(#{1,3})\s+(.*)/); if (m && plain(m[2]).trim()) toc.push({ level: m[1].length, text: plain(m[2]).trim() });
    }
    const backlinks = entries.filter(e => e.id !== active.id && (e.body || '').includes('(#entry:' + active.id + ')'));
    const chromeOpacity = focus ? 0.35 : 1;
    // On Windows/Linux the native window controls overlay the top-right corner.
    const headerRight = isMac || isWeb ? 16 : 'calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw) + 16px)';
    const menuRight = isMac || isWeb ? 14 : 'calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw) + 14px)';
    const coverBg = !hasCover ? 'transparent' : active.cover.startsWith('data:') ? 'url("' + active.cover + '") center / cover no-repeat' : active.cover;

    return (
      <div style={{ position: 'relative', height: '100%', display: 'flex', overflow: 'hidden', background: 'var(--paper)', fontFamily: 'var(--f-ui)', color: 'var(--ink)', transition: 'background .4s ease' }}>
        {this.renderSidebar(active, visible)}

        <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
          <div className="drag" style={{ height: 52, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px 0 14px', paddingRight: headerRight }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {focus && isMac && <div style={{ paddingLeft: 4, display: 'flex' }}><TrafficLightSpace /></div>}
              <button className="h-icon" onClick={() => this.toggleFocus()} title={`Focus mode (${MOD}.)`} style={S.iconBtn}><Icon.Sidebar /></button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, opacity: chromeOpacity, transition: 'opacity .3s' }}>
              <div style={S.segment}>
                {KINDS.map(k => {
                  const on = active.kind === k.id;
                  return (
                    <button key={k.id} className="h-ink" onClick={() => this.update({ kind: k.id })} style={{ display: 'flex', alignItems: 'center', gap: 7, height: 26, padding: '0 11px', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: z(12.5), transition: 'all .2s', ...(on ? S.segOn : S.segOff) }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: on ? k.color : 'var(--ink3)' }} />
                      <span>{k.label}</span>
                    </button>
                  );
                })}
              </div>
              <button className="h-bg" onClick={() => this.setSetting('wide', !wide)} title={wide ? 'Standard width' : 'Full width'} style={{ ...S.iconBtn, color: wide ? 'var(--accent)' : 'var(--ink2)' }}><Icon.Wide /></button>
              <button data-menu-trigger="" className="h-icon" onClick={() => this.setState({ moreOpen: !moreOpen, soundOpen: false })} title="More" style={S.iconBtn}><Icon.More /></button>
            </div>
          </div>

          {moreOpen && this.renderMoreMenu(active, menuRight)}
          {soundOpen && this.renderSoundPopover()}
          {toc.length >= 2 && this.renderToc(toc)}

          <div ref={this.scrollRef} onScroll={this.onScroll} style={{ flex: 1, overflowY: 'auto' }}>
            {hasCover && (
              <div onMouseEnter={() => this.setState({ coverHover: true })} onMouseLeave={() => this.setState({ coverHover: false })} style={{ position: 'relative', height: 200, background: coverBg }}>
                <div style={{ position: 'absolute', right: 20, bottom: 14, display: 'flex', gap: 6, opacity: coverHover || picker === 'cover' ? 1 : 0, transition: 'opacity .2s' }}>
                  <button data-picker-trigger="" className="h-ink" onClick={() => this.setState(s => ({ picker: s.picker === 'cover' ? null : 'cover' }))} style={S.coverBtn}>Change cover</button>
                  <button className="h-accent" onClick={() => { this.update({ cover: '' }); this.setState({ picker: null, coverHover: false }); }} style={S.coverBtn}>Remove</button>
                </div>
              </div>
            )}
            <div ref={this.colRef} style={{ position: 'relative', maxWidth: wide ? '100%' : 840, margin: '0 auto', padding: (hasCover ? 40 : 72) + 'px ' + (wide ? 96 : 64) + 'px ' + (settings.typewriter ? 360 : 140) + 'px', transition: 'max-width .35s cubic-bezier(.4,0,.2,1), padding .35s cubic-bezier(.4,0,.2,1)' }}>
              {tb && this.renderToolbar()}
              {this.state.tbl && this.renderTableBar()}
              {slash && this.renderSlash()}
              {this.renderHeaderBlock(active)}
              <div ref={this.wrapRef} onMouseMove={this.onWrapMove} onMouseLeave={() => { if (!this.dragging && this.state.hand) this.setState({ hand: null }); }} style={{ position: 'relative' }}>
                {hand && (
                  <button className="h-soft" onMouseDown={this.onHandDown} title="Drag to move" style={{ position: 'absolute', zIndex: 3, left: -30, top: hand.y, width: 20, height: 24, display: 'grid', placeItems: 'center', border: 'none', borderRadius: 5, background: 'transparent', cursor: 'grab', color: 'var(--ink3)' }}><Icon.Handle /></button>
                )}
                {drop && <div style={{ position: 'absolute', zIndex: 3, left: 0, right: 0, top: drop.y, height: 2, borderRadius: 1, background: 'var(--accent)', pointerEvents: 'none' }} />}
                <div
                  ref={this.editorRef}
                  className="mg-ed"
                  role="textbox"
                  aria-multiline="true"
                  aria-label="Entry text"
                  contentEditable
                  suppressContentEditableWarning
                  spellCheck
                  onInput={this.onEdInput}
                  onKeyDown={this.onEdKey}
                  onPaste={this.onEdPaste}
                  onMouseDown={this.onEdMouseDown}
                  onClick={this.onEdClick}
                  style={{ ...S.writing, minHeight: 400, outline: 'none', color: 'var(--ink)', caretColor: 'var(--accent)', textWrap: 'pretty', overflowWrap: 'break-word' }}
                />
                {!active.body.trim() && (
                  <div style={{ ...S.writing, position: 'absolute', top: 0, left: 0, pointerEvents: 'none', color: 'var(--ink3)' }}>Begin anywhere — type / for blocks, [[ to link an entry.</div>
                )}
              </div>
              {backlinks.length > 0 && (
                <div style={{ marginTop: 56, paddingTop: 20, borderTop: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={S.label}>Mentioned in</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginLeft: -10 }}>
                    {backlinks.map(e => (
                      <button key={e.id} className="h-bg" onClick={() => this.openEntry(e.id)} style={{ display: 'flex', alignItems: 'baseline', gap: 12, padding: '8px 10px', border: 'none', borderRadius: 8, background: 'transparent', cursor: 'pointer', textAlign: 'left' }}>
                        <span style={{ fontFamily: 'var(--f-text)', fontSize: z(16), color: 'var(--ink)' }}>{e.title || 'Untitled'}</span>
                        <span style={{ fontSize: z(12), color: 'var(--ink3)' }}>{kindOf(e).label + ' · ' + dateLabel(e.created)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div style={{ height: 40, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 22px', fontSize: z(12), color: 'var(--ink3)', opacity: chromeOpacity, transition: 'opacity .3s' }}>
            <div style={{ display: 'flex', gap: 14 }}>
              <span>{words + (words === 1 ? ' word' : ' words')}</span>
              <span>{Math.max(1, Math.round(words / 220)) + ' min read'}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <button data-sound-trigger="" className="h-ink" onClick={() => this.setState({ soundOpen: !soundOpen, moreOpen: false })} title="Ambient sound" style={{ display: 'flex', alignItems: 'center', gap: 6, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontSize: z(12), color: sound === 'off' ? 'var(--ink3)' : 'var(--accent)', transition: 'color .2s' }}>
                <Icon.Sound />
                <span>{sound === 'off' ? 'Sound' : (SOUNDS.find(s => s[0] === sound) || SOUNDS[0])[1]}</span>
              </button>
              <span>{saving ? 'Saving…' : 'Saved'}</span>
            </div>
          </div>
        </main>

        {switcherOpen && this.renderSwitcher()}
        {streakOpen && this.renderStreak()}
        {historyOpen && this.renderHistory(active, words)}
        {settingsOpen && this.renderSettings()}
      </div>
    );
  }
}
