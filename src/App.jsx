import React from 'react';
import {
  KINDS, HORIZONS, PROMPTS, SOUNDS, DAY, THEMES, THEME_CARDS, FONT_OPTIONS, DEFAULT_SETTINGS, TOGGLES, SLASH, GLYPHS, TONES, TEXT_GLYPH,
  seed, extraSeed, seedHist, tagsOf, progOf, wc, dayKey, fmtTime, dateLabel,
} from './content.js';
import { mdToHtml, htmlToMd, styleize, plain, esc } from './markdown.js';
import { store, platform } from './store.js';
import { Ambient } from './sound.js';
import { Sync } from './sync.js';
import * as Icon from './icons.jsx';

const isMac = platform === 'darwin';
const isWeb = platform === 'web';
const MOD = isMac || isWeb ? '⌘' : 'Ctrl+';
const SHIFT_MOD = isMac || isWeb ? '⇧⌘' : 'Ctrl+Shift+';
const ACT_KEYS = ['bold', 'italic', 'strike', 'mark', 'code', 'h1', 'h2', 'quote', 'ul', 'ol', 'task', 'link'];
const BLK_TAGS = ['P', 'DIV', 'LI', 'H1', 'H2', 'H3', 'BLOCKQUOTE'];
const SNAP_EVERY = 3 * 60 * 1000, MAX_SNAPS = 40;

const S = {
  label: { fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink3)' },
  iconBtn: { width: 30, height: 30, display: 'grid', placeItems: 'center', border: 'none', background: 'transparent', borderRadius: 7, cursor: 'pointer', color: 'var(--ink2)' },
  tbBtn: { width: 30, height: 30, display: 'grid', placeItems: 'center', border: 'none', borderRadius: 7, cursor: 'pointer' },
  tbSep: { width: 1, height: 16, margin: '0 4px', background: 'var(--line)' },
  segment: { display: 'flex', gap: 2, padding: 3, borderRadius: 9, background: 'var(--hover)' },
  segOn: { background: 'var(--raised)', color: 'var(--ink)', boxShadow: '0 1px 2px rgba(0,0,0,0.08), 0 0 0 0.5px var(--line)' },
  segOff: { background: 'transparent', color: 'var(--ink2)', boxShadow: 'none' },
  writing: { fontFamily: 'var(--write-font)', fontSize: 19, lineHeight: 1.75 },
  popover: { borderRadius: 12, background: 'var(--raised)', boxShadow: '0 0 0 1px var(--line), 0 16px 40px -12px rgba(20,16,12,0.35)' },
  modal: { borderRadius: 14, background: 'var(--paper)', boxShadow: '0 0 0 1px var(--line), 0 24px 60px -16px rgba(20,16,12,0.4)' },
  scrim: { position: 'absolute', inset: 0, zIndex: 10, display: 'grid', placeItems: 'center', background: 'var(--scrim)' },
  dot: { width: 3, height: 3, borderRadius: '50%', background: 'var(--ink3)' },
  coverBtn: { height: 28, padding: '0 12px', border: 'none', borderRadius: 7, cursor: 'pointer', fontSize: 12.5, background: 'var(--raised)', color: 'var(--ink2)', boxShadow: '0 1px 3px rgba(0,0,0,0.12), 0 0 0 0.5px var(--line)' },
  addBtn: { display: 'flex', alignItems: 'center', gap: 7, height: 28, padding: '0 10px', border: 'none', borderRadius: 7, background: 'transparent', cursor: 'pointer', fontSize: 13, color: 'var(--ink3)' },
};

// Space for the real macOS traffic lights, which sit where the design draws its dots.
const TrafficLightSpace = () => <div style={{ width: 52, height: 12, flexShrink: 0 }} />;
const CloseButton = ({ onClick }) => <button className="h-icon" onClick={onClick} title="Close (Esc)" style={S.iconBtn}><Icon.Close /></button>;
const stop = e => e.stopPropagation();
const pct = p => Math.round(p.done / p.total * 100) + '%';
const kindOf = e => KINDS.find(x => x.id === e.kind) || KINDS[0];
const slug = s => ((s || 'entry').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'entry');

const TOOLBAR = [
  { key: 'h1', title: 'Heading', style: { width: 32, fontSize: 12, fontWeight: 600 }, content: 'H1' },
  { key: 'h2', title: 'Subheading', style: { width: 32, fontSize: 12, fontWeight: 600 }, content: 'H2' },
  'sep',
  { key: 'bold', title: `Bold  ${MOD}B`, style: { fontSize: 15, fontWeight: 700 }, content: 'B' },
  { key: 'italic', title: `Italic  ${MOD}I`, style: { fontFamily: 'var(--f-text)', fontStyle: 'italic', fontSize: 17 }, content: 'I' },
  { key: 'strike', title: `Strikethrough  ${SHIFT_MOD}X`, style: { fontSize: 15, textDecoration: 'line-through' }, content: 'S' },
  { key: 'mark', title: `Highlight  ${SHIFT_MOD}H`, content: <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1, padding: '2px 4px', borderRadius: 3, background: 'var(--sel)' }}>A</span> },
  { key: 'code', title: 'Inline code', content: <Icon.Code /> },
  'sep',
  { key: 'quote', title: 'Quote', style: { fontFamily: 'var(--f-display)', fontSize: 24, lineHeight: 1, paddingTop: 9 }, content: '“' },
  { key: 'ul', title: 'Bulleted list', content: <Icon.Bullets /> },
  { key: 'ol', title: 'Numbered list', content: <Icon.Numbers /> },
  { key: 'task', title: 'Checklist', content: <Icon.Checklist /> },
  'sep',
  { key: 'link', title: `Link  ${MOD}K`, content: <Icon.Link size={15} /> },
];

const SHORTCUTS = [
  ['#', 'Heading'], ['##', 'Subheading'], ['>', 'Quote'], ['-', 'List'], ['1.', 'Numbered list'], ['[]', 'Checklist'],
  ['---', 'Divider, then Enter'], [MOD + 'K', 'Link'], [MOD + 'B', 'Bold'], [MOD + 'I', 'Italic'],
  [SHIFT_MOD + 'H', 'Highlight'], [SHIFT_MOD + 'X', 'Strikethrough'], [MOD + 'P', 'Quick switcher'], ['[[', 'Link an entry'],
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
    entries = [...entries].sort((a, b) => b.created - a.created);
    this.hist = init.history && typeof init.history === 'object' ? init.history : seedHist(entries);
    this.days = new Set(Array.isArray(init.days) ? init.days : []);
    const settings = { ...DEFAULT_SETTINGS, ...(init.settings || {}) };
    this.state = {
      entries, activeId: entries[0].id, filter: 'all', query: '', focus: false, saving: false, settings, settingsOpen: false,
      tb: null, slash: null, picker: null, headHover: false, coverHover: false, tag: null, showArchived: false,
      moreOpen: false, soundOpen: false, sound: 'off', switcherOpen: false, swQuery: '', swI: 0, streakOpen: false,
      historyOpen: false, verSel: 0, hand: null, drop: null, tocActive: 0, tocHover: false,
      sync: { state: 'unavailable' }, pass1: '', pass2: '', passError: null, passBusy: false,
    };
    this.meta.tombstones = this.meta.tombstones || {};
  }

  componentDidMount() {
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch {}
    if (this.seeded) { store.save('entries', this.state.entries); store.save('meta', this.meta); }
    this.applyTheme();
    this.loadEditor();
    this.sync = new Sync({
      bridge: window.margin,
      getLocal: () => ({ entries: this.state.entries, tombstones: this.meta.tombstones }),
      apply: p => this.applyRemote(p),
      onChange: sync => this.setState({ sync }),
    });
    this.offMenu = store.onMenu(cmd => {
      if (cmd === 'new') this.newEntry();
      else if (cmd === 'focus') this.toggleFocus();
      else if (cmd === 'settings') this.setState(s => ({ settingsOpen: !s.settingsOpen }));
      else if (cmd === 'switcher') this.toggleSwitcher();
    });
    this.onKey = e => {
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), st = this.state;
      // In Electron, ⌘N / ⌘. / ⌘, / ⌘P come through the app menu instead.
      if (isWeb && mod && k === 'n') { e.preventDefault(); this.newEntry(); }
      else if (mod && (e.key === '\\' || (isWeb && e.key === '.'))) { e.preventDefault(); this.toggleFocus(); }
      else if (isWeb && mod && e.key === ',') { e.preventDefault(); this.setState(s => ({ settingsOpen: !s.settingsOpen })); }
      else if (isWeb && mod && k === 'p') { e.preventDefault(); this.toggleSwitcher(); }
      else if (e.key !== 'Escape') return;
      else if (st.settingsOpen) this.setState({ settingsOpen: false });
      else if (st.switcherOpen) this.setState({ switcherOpen: false });
      else if (st.historyOpen) this.setState({ historyOpen: false });
      else if (st.streakOpen) this.setState({ streakOpen: false });
      else if (st.moreOpen || st.soundOpen) this.setState({ moreOpen: false, soundOpen: false });
      else if (st.picker) this.setState({ picker: null });
      else if (st.focus && !st.tb && !st.slash) this.setState({ focus: false });
    };
    this.onSelChange = () => {
      if (this.state.slash) {
        const sel = getSelection();
        if (!sel.rangeCount || !sel.isCollapsed || !(this.slashBlk && this.slashBlk.contains(sel.anchorNode))) this.setState({ slash: null });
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
    this.afterUpdate(ps);
    this.applyTheme();
    if (this.loadedId !== this.state.activeId) {
      this.loadEditor();
      if (this.scrollRef.current) this.scrollRef.current.scrollTop = 0;
      if (this.state.tb || this.state.slash || this.state.picker) this.setState({ tb: null, slash: null, picker: null });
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
    el.style.colorScheme = s.theme === 'Night' ? 'dark' : 'light';
  }
  active() { return this.state.entries.find(e => e.id === this.state.activeId); }
  toggleFocus() { this.setState(s => ({ focus: !s.focus })); }
  loadEditor() {
    const ed = this.editorRef.current, a = this.active(); if (!ed) return;
    this.loadedId = this.state.activeId;
    ed.innerHTML = mdToHtml(a ? a.body : '');
    styleize(ed);
  }
  afterEdit() {
    const ed = this.editorRef.current; if (!ed) return;
    styleize(ed);
    this.fixTaskCaret();
    if (this.loadedId !== this.state.activeId) return this.loadEditor();
    const body = htmlToMd(ed), a = this.active();
    if (a && body !== a.body) this.update({ body });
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
    this.setState({ entries, activeId: e.id, query: '', settingsOpen: false, showArchived: false }); this.persist(entries);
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

  async submitPassphrase(isNew) {
    const { pass1, pass2 } = this.state;
    if (isNew && pass1.length < 8) return this.setState({ passError: 'Use at least 8 characters.' });
    if (isNew && pass1 !== pass2) return this.setState({ passError: 'The two passphrases don’t match.' });
    if (!pass1) return;
    this.setState({ passBusy: true, passError: null });
    try {
      await (isNew ? this.sync.createPassphrase(pass1) : this.sync.unlock(pass1));
      this.setState({ pass1: '', pass2: '' });
    } catch (e) {
      this.setState({ passError: e.message || String(e) });
    } finally {
      this.setState({ passBusy: false });
    }
  }

  renderSync() {
    const { sync, pass1, pass2, passError, passBusy } = this.state;
    const sub = { fontSize: 12, lineHeight: 1.5, color: 'var(--ink3)' };
    const btn = { alignSelf: 'flex-start', height: 34, padding: '0 14px', border: 'none', borderRadius: 8, background: 'var(--ink)', color: 'var(--paper)', fontSize: 13, cursor: 'pointer' };
    const link = { border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontSize: 12.5, color: 'var(--ink3)' };
    const input = { width: '100%', height: 36, padding: '0 12px', border: 'none', outline: 'none', borderRadius: 8, background: 'var(--hover)', fontSize: 13.5 };
    const signOut = <button type="button" className="h-ink" onClick={() => this.sync.signOut()} style={link}>Sign out</button>;
    let body;
    switch (sync.state) {
      case 'unavailable':
        body = <div style={sub}>Sync isn’t set up in this copy of Margin yet (see “Sync” in the README).</div>;
        break;
      case 'signedOut':
      case 'signingIn':
        body = <>
          <div style={sub}>Keep your entries in step on your Mac and iPhone. They’re encrypted with a passphrase before they leave this device.</div>
          <button onClick={() => this.sync.signIn()} disabled={sync.state === 'signingIn'} style={btn}>{sync.state === 'signingIn' ? 'Continue in your browser…' : 'Sign in with Google'}</button>
          {sync.error && <div style={{ ...sub, color: 'var(--accent)' }}>{sync.error}</div>}
        </>;
        break;
      case 'needsPassphrase':
      case 'locked': {
        const isNew = sync.state === 'needsPassphrase';
        body = <form onSubmit={e => { e.preventDefault(); this.submitPassphrase(isNew); }} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 13.5, fontWeight: 500 }}>Signed in as {sync.email}</div>
          <div style={sub}>{isNew
            ? 'Choose a sync passphrase. You’ll enter it once on each device. If you forget it, the synced copy can’t be read — your entries on this device stay safe.'
            : 'Enter the sync passphrase you chose on your other device.'}</div>
          <input type="password" value={pass1} autoFocus placeholder="Passphrase" onChange={e => this.setState({ pass1: e.target.value, passError: null })} style={input} />
          {isNew && <input type="password" value={pass2} placeholder="Repeat passphrase" onChange={e => this.setState({ pass2: e.target.value, passError: null })} style={input} />}
          {passError && <div style={{ ...sub, color: 'var(--accent)' }}>{passError}</div>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <button type="submit" disabled={passBusy} style={btn}>{passBusy ? 'One moment…' : isNew ? 'Turn on sync' : 'Unlock'}</button>
            {signOut}
          </div>
        </form>;
        break;
      }
      case 'syncing':
        body = <div style={sub}>Syncing with {sync.email}…</div>;
        break;
      case 'ready':
        body = <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <span style={{ fontSize: 13.5, fontWeight: 500 }}>Syncing as {sync.email}</span>
            <span style={sub}>{sync.error ? sync.error : sync.lastSync ? 'Up to date · ' + new Date(sync.lastSync).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
          </span>
          {signOut}
        </div>;
        break;
      default:
        body = <>
          <div style={{ ...sub, color: 'var(--accent)' }}>{sync.error || 'Sync stopped.'}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <button onClick={() => this.sync.onUser(this.sync.user)} style={btn}>Try again</button>
            {signOut}
          </div>
        </>;
    }
    return <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}><div style={S.label}>Sync</div>{body}</div>;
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
      '.t{font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-size:30pt;line-height:1.1;margin:0 0 20pt}</style></head><body><div class="d">' + date + '</div><h1 class="t">' + t + '</h1>' + tmp.innerHTML + '</body></html>';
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
    const blk = this.anc(BLK_TAGS) || ed;
    const rect = sel.getRangeAt(0).getClientRects()[0] || blk.getBoundingClientRect();
    const c = col.getBoundingClientRect();
    this.slashBlk = blk;
    const x = Math.max(0, Math.min(rect.left - c.left - 6, c.width - 318));
    this.setState({ slash: { x, y: rect.bottom - c.top + 8, q: '', i: 0, mode: mode || 'block' } });
  }
  syncSlash() {
    const ed = this.editorRef.current, sel = getSelection();
    if (!sel.rangeCount) return this.setState({ slash: null });
    const blk = this.anc(BLK_TAGS) || ed;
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
    if (sel.rangeCount && sel.modify) {
      for (let k = 0; k < q.length + trig.length; k++) sel.modify('extend', 'backward', 'character');
      if (sel.toString().startsWith(trig)) document.execCommand('delete'); else sel.collapseToEnd();
    }
    if (s0.mode === 'link') { try { this.insertEntryLink(id, q.trim()); } finally { this.slashOff = false; } return; }
    try {
      const H = ['H1', 'H2', 'H3', 'BLOCKQUOTE'];
      if (id === 'p') { this.leaveList(); if (this.anc(H)) document.execCommand('formatBlock', false, '<p>'); this.afterEdit(); }
      else if (id === 'h1' || id === 'h2' || id === 'h3') { this.leaveList(); this.exec('formatBlock', '<' + id + '>'); }
      else if (id === 'quote') { this.leaveList(); this.exec('formatBlock', '<blockquote>'); }
      else if (id === 'ul' || id === 'ol') this.list(id);
      else if (id === 'task') this.task();
      else if (id === 'hr') this.exec('insertHorizontalRule');
      else if (id === 'date') this.exec('insertText', new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    } finally { this.slashOff = false; }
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
    while (n && n !== ed) { if (n.nodeType === 1 && tags.includes(n.tagName)) return n; n = n.parentNode; }
    return null;
  }
  exec(cmd, val) { document.execCommand(cmd, false, val); this.afterEdit(); }
  leaveList() {
    const li = this.anc(['LI']); if (!li) return;
    if (li.hasAttribute('data-task')) this.untask(li.parentNode);
    document.execCommand(li.parentNode.tagName === 'OL' ? 'insertOrderedList' : 'insertUnorderedList');
  }
  fmtBlock(tag) {
    const cur = this.anc(['H1', 'H2', 'H3', 'BLOCKQUOTE']);
    if (cur && cur.tagName === tag.toUpperCase()) return this.exec('formatBlock', '<p>');
    this.leaveList();
    this.exec('formatBlock', '<' + tag + '>');
  }
  untask(list) {
    for (const li of list.children) { li.removeAttribute('data-task'); li.removeAttribute('data-s'); li.querySelectorAll('[data-check]').forEach(c => c.remove()); }
  }
  list(kind) {
    const li = this.anc(['LI']);
    if (li && li.hasAttribute('data-task') && kind === 'ul') { this.untask(li.parentNode); return this.afterEdit(); }
    if (this.anc(['H1', 'H2', 'H3', 'BLOCKQUOTE'])) document.execCommand('formatBlock', false, '<p>');
    this.exec(kind === 'ul' ? 'insertUnorderedList' : 'insertOrderedList');
  }
  task() {
    const li = this.anc(['LI']);
    if (li && li.hasAttribute('data-task')) { this.untask(li.parentNode); document.execCommand('insertUnorderedList'); return this.afterEdit(); }
    if (this.anc(['H1', 'H2', 'H3', 'BLOCKQUOTE'])) document.execCommand('formatBlock', false, '<p>');
    if (!li || li.parentNode.tagName !== 'UL') document.execCommand('insertUnorderedList');
    const li2 = this.anc(['LI']);
    if (li2) for (const x of li2.parentNode.children) if (x.tagName === 'LI' && !x.hasAttribute('data-task')) { x.setAttribute('data-task', '0'); x.removeAttribute('data-s'); }
    this.afterEdit();
  }
  toggleWrap(tag) {
    const sel = getSelection(); if (!sel.rangeCount) return;
    const r = sel.getRangeAt(0), cur = this.anc([tag.toUpperCase()]), nr = document.createRange();
    if (cur) {
      const first = cur.firstChild, last = cur.lastChild;
      cur.replaceWith(...cur.childNodes);
      if (first) { nr.setStartBefore(first); nr.setEndAfter(last); sel.removeAllRanges(); sel.addRange(nr); }
    } else {
      if (r.collapsed) return;
      const el = document.createElement(tag); el.appendChild(r.extractContents()); r.insertNode(el);
      nr.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(nr);
    }
    this.afterEdit();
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
    if (url) { if (!/^[a-z]+:/i.test(url)) url = 'https://' + url; this.exec('createLink', url); }
    else this.updateToolbar();
  }
  updateToolbar() {
    const ed = this.editorRef.current, col = this.colRef.current, sel = getSelection();
    if (!ed || !col || !sel.rangeCount || sel.isCollapsed || !ed.contains(sel.anchorNode)) { if (this.state.tb) this.setState({ tb: null }); return; }
    const r = sel.getRangeAt(0).getBoundingClientRect(), c = col.getBoundingClientRect();
    const W = 460;
    let x = (r.left + r.right) / 2 - c.left;
    x = Math.max(W / 2 + 8, Math.min(c.width - W / 2 - 8, x));
    const y = r.top - c.top - 48;
    const li = this.anc(['LI']), q = c2 => { try { return document.queryCommandState(c2); } catch { return false; } };
    const act = {
      bold: q('bold'), italic: q('italic'), strike: q('strikeThrough'), mark: !!this.anc(['MARK']), code: !!this.anc(['CODE']),
      h1: !!this.anc(['H1']), h2: !!this.anc(['H2']), quote: !!this.anc(['BLOCKQUOTE']),
      ul: !!li && li.parentNode.tagName === 'UL' && !li.hasAttribute('data-task'), ol: !!li && li.parentNode.tagName === 'OL', task: !!li && li.hasAttribute('data-task'),
      link: !!this.anc(['A']),
    };
    const p = this.state.tb;
    if (p && !p.linking && p.x === x && p.y === y && ACT_KEYS.every(k => p.act && p.act[k] === act[k])) return;
    this.setState({ tb: { x, y, act, linking: false } });
  }
  blockText(blk) {
    const sel = getSelection(), r = sel.getRangeAt(0), pre = document.createRange();
    pre.setStart(blk, 0); pre.setEnd(r.startContainer, r.startOffset);
    return { pre, txt: pre.toString().replace(/ /g, ' ') };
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
  // Lifts a checklist item out of its list into a paragraph, splitting the list if needed.
  liftTask(li, sel) {
    li.removeAttribute('data-task'); li.removeAttribute('data-s'); li.removeAttribute('style');
    li.querySelectorAll('[data-check]').forEach(c => c.remove());
    for (const n of [...li.childNodes]) if (n.nodeType === 3 && /^​*$/.test(n.nodeValue)) n.remove();
    const ul = li.parentNode, p = document.createElement('p');
    while (li.firstChild) p.appendChild(li.firstChild);
    if (!p.textContent.trim() && !p.querySelector('br')) p.appendChild(document.createElement('br'));
    if (li.nextElementSibling) {
      const ul2 = ul.cloneNode(false);
      while (li.nextSibling) ul2.appendChild(li.nextSibling);
      ul.after(ul2);
    }
    ul.after(p); li.remove();
    if (!ul.querySelector('li')) ul.remove();
    const r = document.createRange(); r.setStart(p, 0); r.collapse(true); sel.removeAllRanges(); sel.addRange(r);
    this.afterEdit();
  }
  onEdKey = e => {
    if (this.state.hand && !this.dragging) this.setState({ hand: null });
    if (this.state.slash && this.slashKey(e)) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (mod && k === 'u') { e.preventDefault(); return; }
    if (mod && e.shiftKey && k === 'h') { e.preventDefault(); return this.toggleWrap('mark'); }
    if (mod && e.shiftKey && k === 'x') { e.preventDefault(); return this.exec('strikeThrough'); }
    if (mod && k === 'k') { e.preventDefault(); return this.startLink(); }
    if (mod || e.altKey) return;
    const sel = getSelection(); if (!sel.rangeCount || !sel.isCollapsed) return;
    const ed = this.editorRef.current;
    if (e.key === '/') {
      const blk = this.anc(BLK_TAGS);
      const txt = blk ? this.blockText(blk).txt : '';
      if (txt === '' || /\s$/.test(txt)) this.slashPending = 'block';
    }
    if (e.key === '[') {
      const blk = this.anc(BLK_TAGS) || ed;
      if (this.blockText(blk).txt.endsWith('[')) this.slashPending = 'link';
    }
    if (e.key === ' ' && this.wrapTag(sel)) { e.preventDefault(); return this.afterEdit(); }
    if (e.key === ' ') {
      let blk = this.anc(BLK_TAGS);
      if (!blk) { document.execCommand('formatBlock', false, '<p>'); blk = this.anc(['P']); }
      if (!blk || (blk.tagName !== 'P' && blk.tagName !== 'DIV') || blk.parentNode !== ed) return;
      const { pre, txt } = this.blockText(blk);
      const map = { '#': 'h1', '##': 'h2', '###': 'h3', '>': 'blockquote', '-': 'ul', '*': 'ul', '1.': 'ol', '1)': 'ol', '[]': 'task', '[ ]': 'task' };
      const kind = map[txt]; if (!kind) return;
      e.preventDefault();
      sel.removeAllRanges(); sel.addRange(pre); document.execCommand('delete');
      if (kind === 'ul' || kind === 'ol') return this.exec(kind === 'ul' ? 'insertUnorderedList' : 'insertOrderedList');
      if (kind === 'task') return this.task();
      return this.exec('formatBlock', '<' + kind + '>');
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      const blk = this.anc(['P', 'DIV']);
      if (blk && blk.parentNode === ed && blk.textContent.trim() === '---') {
        e.preventDefault();
        const r = document.createRange(); r.selectNodeContents(blk); sel.removeAllRanges(); sel.addRange(r);
        document.execCommand('delete');
        return this.exec('insertHorizontalRule');
      }
    }
    if (e.key === 'Backspace' || (e.key === 'Enter' && !e.shiftKey)) {
      const li = this.anc(['LI']);
      if (li && li.hasAttribute('data-task')) {
        const atStart = this.blockText(li).txt.replace(/​/g, '') === '';
        const empty = !li.textContent.replace(/​/g, '').trim();
        if ((e.key === 'Backspace' && atStart) || (e.key === 'Enter' && empty)) { e.preventDefault(); return this.liftTask(li, sel); }
      }
    }
    if (e.key === 'Backspace') {
      const blk = this.anc(['H1', 'H2', 'H3', 'BLOCKQUOTE']);
      if (blk && this.blockText(blk).txt === '') { e.preventDefault(); return this.exec('formatBlock', '<p>'); }
    }
  };
  onEdPaste = e => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain'); if (!text) return;
    if (text.includes('\n')) document.execCommand('insertHTML', false, mdToHtml(text));
    else document.execCommand('insertText', false, text);
    this.afterEdit();
  };
  onEdMouseDown = e => {
    const c = e.target.closest && e.target.closest('[data-check]'); if (!c) return;
    e.preventDefault();
    const li = c.parentNode;
    li.setAttribute('data-task', li.getAttribute('data-task') === '1' ? '0' : '1');
    this.afterEdit();
  };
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
      const o = !on || !cur || c === cur ? '' : '0.22';
      if (c.style.opacity !== o) { c.style.transition = 'opacity .35s ease'; c.style.opacity = o; }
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
    node.style.opacity = '0.35';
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
      node.style.opacity = '';
      this.setState({ drop: null, hand: null });
      if (to != null && to !== idx && to !== idx + 1) { ed.insertBefore(node, ed.children[to] || null); this.afterEdit(); }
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
      case 'bold': return this.exec('bold');
      case 'italic': return this.exec('italic');
      case 'strike': return this.exec('strikeThrough');
      case 'mark': return this.toggleWrap('mark');
      case 'code': return this.toggleWrap('code');
      case 'h1': case 'h2': return this.fmtBlock(key);
      case 'quote': return this.fmtBlock('blockquote');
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
            <div style={{ fontFamily: 'var(--f-display)', fontSize: 30, lineHeight: 1, letterSpacing: '-0.01em' }}>Margin</div>
            <div style={{ fontSize: 12, color: 'var(--ink3)' }}>{entries.length + (entries.length === 1 ? ' entry' : ' entries')}</div>
          </div>

          <div style={{ position: 'relative', padding: '0 14px' }}>
            <input value={query} onChange={e => this.setState({ query: e.target.value })} placeholder="Search your thoughts" style={{ width: '100%', height: 34, padding: '0 48px 0 12px', border: 'none', outline: 'none', borderRadius: 8, background: 'var(--hover)', fontSize: 13 }} />
            <button className="h-ink" onClick={() => this.toggleSwitcher()} title="Quick switcher" style={{ position: 'absolute', right: 21, top: 7, height: 20, padding: '0 6px', border: 'none', borderRadius: 5, background: 'var(--paper)', boxShadow: '0 0 0 0.5px var(--line)', fontSize: 11, color: 'var(--ink3)', cursor: 'pointer' }}>{MOD}P</button>
          </div>

          <div style={{ display: 'flex', gap: 14, padding: '16px 22px 10px', fontSize: 12.5 }}>
            {filterDefs.map(f => (
              <button key={f.id} className="h-ink" onClick={() => this.setState({ filter: f.id })} style={{ border: 'none', background: 'transparent', padding: '0 0 4px', cursor: 'pointer', color: filter === f.id ? 'var(--ink)' : 'var(--ink3)', borderBottom: '1px solid ' + (filter === f.id ? 'var(--ink)' : 'transparent'), transition: 'color .2s' }}>{f.label}</button>
            ))}
          </div>

          {allTags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', padding: '0 22px 8px', fontSize: 12 }}>
              {allTags.map(t => (
                <button key={t} className="h-ink" onClick={() => this.setState({ tag: tag === t ? null : t })} style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', color: tag === t ? 'var(--accent)' : 'var(--ink3)', transition: 'color .2s' }}>#{t}</button>
              ))}
            </div>
          )}

          {settings.prompt && (
            <button className="h-card" onClick={() => this.newEntry(prompt, 'reflection')} style={{ margin: '8px 14px 10px', padding: '14px 14px 15px', textAlign: 'left', border: '1px solid var(--line)', borderRadius: 10, background: 'var(--paper)', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 6, transition: 'border-color .2s' }}>
              <span style={S.label}>Today’s prompt</span>
              <span style={{ fontFamily: 'var(--f-text)', fontStyle: 'italic', fontSize: 16, lineHeight: 1.35, color: 'var(--ink)', textWrap: 'pretty' }}>{prompt}</span>
            </button>
          )}

          {otd && (
            <button className="h-card" onClick={() => this.openEntry(otd.e.id)} style={{ margin: '0 14px 10px', padding: '11px 14px 12px', textAlign: 'left', border: '1px dashed var(--line)', borderRadius: 10, background: 'transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 4, transition: 'border-color .2s' }}>
              <span style={S.label}>{otd.label}</span>
              <span style={{ fontFamily: 'var(--f-text)', fontSize: 15, lineHeight: 1.3, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{otd.e.title || 'Untitled'}</span>
            </button>
          )}

          <div style={{ flex: 1, overflowY: 'auto', padding: '6px 8px 16px', display: 'flex', flexDirection: 'column', gap: 2 }}>
            {visible.map(e => {
              const k = kindOf(e);
              const ex = plain(e.body).replace(/\s+/g, ' ').trim();
              const p = e.kind === 'aspiration' ? progOf(e.body) : null;
              return (
                <button key={e.id} className="h-item" onClick={() => this.setState({ activeId: e.id })} style={{ flexShrink: 0, textAlign: 'left', border: 'none', cursor: 'pointer', padding: '12px 14px 13px', borderRadius: 9, background: e.id === active.id ? 'var(--active)' : 'transparent', display: 'flex', flexDirection: 'column', gap: 5, transition: 'background .15s' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 7, width: '100%', fontSize: 11.5, color: 'var(--ink3)' }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: k.color }} />
                    <span>{(e.archived ? 'Archived · ' : '') + (e.kind === 'aspiration' ? k.label + ' · ' + (e.horizon || 'This year') : k.label)}</span>
                    <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>{e.pinned && <Icon.Pin />}{dateLabel(e.created)}</span>
                  </span>
                  <span style={{ fontFamily: 'var(--f-text)', fontSize: 16, fontWeight: 500, lineHeight: 1.3, color: 'var(--ink)' }}>
                    {e.icon && <span style={{ color: 'var(--accent)', marginRight: 7 }}>{e.icon + TEXT_GLYPH}</span>}{e.title || 'Untitled'}
                  </span>
                  <span style={{ fontSize: 12.5, lineHeight: 1.5, color: 'var(--ink2)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{ex ? ex.slice(0, 140) : 'Empty page'}</span>
                  {p && <span style={{ display: 'block', width: '100%', height: 2, marginTop: 4, borderRadius: 1, background: 'var(--line)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: pct(p), background: k.color }} /></span>}
                </button>
              );
            })}
            {visible.length === 0 && (
              <div style={{ padding: '40px 20px', textAlign: 'center', fontFamily: 'var(--f-text)', fontStyle: 'italic', fontSize: 15, color: 'var(--ink3)' }}>Nothing here yet.</div>
            )}
            {(archivedCount > 0 || showArchived) && (
              <button className="h-ink" onClick={() => this.setState({ showArchived: !showArchived })} style={{ flexShrink: 0, margin: '10px 6px 0', padding: 8, border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 12, color: 'var(--ink3)', textAlign: 'left', transition: 'color .2s' }}>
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
            <input ref={this.linkRef} onKeyDown={this.onLinkKey} placeholder="Paste a link and press Enter" style={{ flex: 1, minWidth: 0, height: 30, border: 'none', outline: 'none', background: 'transparent', fontSize: 13, color: 'var(--ink)' }} />
            <span style={{ fontSize: 11.5, color: 'var(--ink3)' }}>Esc</span>
          </div>
        ) : TOOLBAR.map((b, i) => b === 'sep' ? <span key={i} style={S.tbSep} /> : (
          <button
            key={b.key}
            className="h-tb"
            title={b.title}
            onClick={() => this.fmt(b.key)}
            style={{ ...S.tbBtn, ...b.style, background: tb.act && tb.act[b.key] ? 'var(--hover)' : 'transparent', color: tb.act && tb.act[b.key] ? 'var(--accent)' : 'var(--ink2)' }}
          >{b.content}</button>
        ))}
      </div>
    );
  }

  renderSlash() {
    const { slash } = this.state, items = this.menuList(slash);
    if (!items.length) return null;
    return (
      <div ref={this.slashRef} onMouseDown={e => e.preventDefault()} style={{ ...S.popover, position: 'absolute', zIndex: 6, left: slash.x, top: slash.y, width: 310, maxHeight: 340, overflowY: 'auto', padding: 6, boxShadow: S.popover.boxShadow + ', 0 2px 6px rgba(20,16,12,0.08)', fontFamily: 'var(--f-ui)', display: 'flex', flexDirection: 'column', gap: 1 }}>
        <div style={{ ...S.label, padding: '6px 10px' }}>{slash.mode === 'link' ? 'Link to entry' : 'Insert'}</div>
        {items.map((s, i) => (
          <button
            key={s.id}
            data-on={i === slash.i ? '1' : '0'}
            onMouseDown={e => { e.preventDefault(); this.applySlash(s.id); }}
            onMouseEnter={() => { if (this.state.slash && this.state.slash.i !== i) this.setState(st => ({ slash: st.slash && { ...st.slash, i } })); }}
            style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '6px 8px', border: 'none', borderRadius: 8, background: i === slash.i ? 'var(--hover)' : 'transparent', cursor: 'pointer', textAlign: 'left' }}
          >
            <span style={{ width: 34, height: 34, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 7, background: 'var(--paper)', boxShadow: '0 0 0 1px var(--line)', fontFamily: 'var(--f-display)', fontSize: 18, lineHeight: 1, color: 'var(--ink2)' }}>{s.glyph}</span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ fontSize: 13.5, color: 'var(--ink)' }}>{s.label}</span>
              <span style={{ fontSize: 12, color: 'var(--ink3)' }}>{s.desc}</span>
            </span>
            <span style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 11.5, color: 'var(--ink3)' }}>{s.hint}</span>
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
        {onRemove && <button className="h-accent" onClick={onRemove} style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontSize: 12, color: 'var(--ink3)' }}>Remove</button>}
      </div>
    );
    if (picker === 'icon') return (
      <div ref={this.pickerRef} style={{ ...box, left: -8, width: 316, gap: 10 }}>
        {head('Icon', hasIcon && (() => { this.update({ icon: '' }); this.setState({ picker: null }); }))}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0,1fr))', gap: 4 }}>
          {GLYPHS.map(ch => (
            <button key={ch} className="h-bg" onClick={() => { this.update({ icon: ch }); this.setState({ picker: null }); }} style={{ height: 44, border: 'none', borderRadius: 8, background: active.icon === ch ? 'var(--hover)' : 'transparent', cursor: 'pointer', fontFamily: 'var(--f-display)', fontSize: 26, lineHeight: 1, color: 'var(--accent)' }}>{ch + TEXT_GLYPH}</button>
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
        <button className="h-upload" onClick={() => this.fileRef.current && this.fileRef.current.click()} style={{ height: 38, border: '1px dashed var(--ink3)', borderRadius: 8, background: 'transparent', cursor: 'pointer', fontSize: 13, color: 'var(--ink2)' }}>Upload an image</button>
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
          <button data-picker-trigger="" className="h-paper2" onClick={() => openPicker('icon')} title="Change icon" style={{ position: 'relative', zIndex: 2, width: 80, height: 80, margin: hasCover ? '-60px 0 14px -10px' : '0 0 14px -10px', display: 'grid', placeItems: 'center', border: 'none', borderRadius: 16, background: 'var(--paper)', cursor: 'pointer', fontFamily: 'var(--f-display)', fontSize: 50, lineHeight: 1, color: 'var(--accent)', transition: 'background .2s' }}>{active.icon + TEXT_GLYPH}</button>
        )}
        {(!hasIcon || !hasCover) && (
          <div style={{ display: 'flex', gap: 2, height: 28, margin: '0 0 14px -10px', opacity: headHover || picker ? 1 : 0, transition: 'opacity .2s' }}>
            {!hasIcon && <button data-picker-trigger="" className="h-soft" onClick={() => openPicker('icon')} style={S.addBtn}><span style={{ fontFamily: 'var(--f-display)', fontSize: 16, lineHeight: 1 }}>{'✦' + TEXT_GLYPH}</span>Add icon</button>}
            {!hasCover && <button data-picker-trigger="" className="h-soft" onClick={() => openPicker('cover')} style={S.addBtn}><Icon.Image />Add cover</button>}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink3)', marginBottom: 22 }}>
          <span>{new Date(active.created).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          {active.kind === 'aspiration' && <>
            <span style={S.dot} />
            <span style={{ display: 'flex', gap: 12 }}>
              {HORIZONS.map(h => (
                <button key={h} className="h-ink" onClick={() => this.update({ horizon: h })} style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', color: (active.horizon || 'This year') === h ? 'var(--accent)' : 'var(--ink3)', transition: 'color .2s' }}>{h}</button>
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
          style={{ display: 'block', width: '100%', border: 'none', outline: 'none', background: 'transparent', padding: 0, resize: 'none', overflow: 'hidden', fieldSizing: 'content', fontFamily: 'var(--f-display)', fontSize: 50, lineHeight: 1.1, letterSpacing: '-0.015em', color: 'var(--ink)', margin: '0 0 28px', textWrap: 'balance', wordBreak: 'break-word' }}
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
            <button className="h-bg" onClick={m.onClick} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, height: 32, padding: '0 10px', border: 'none', borderRadius: 7, background: 'transparent', cursor: 'pointer', fontSize: 13, color: m.color || 'var(--ink)', textAlign: 'left' }}>
              <span>{m.label}</span>
              <span style={{ fontSize: 11.5, color: 'var(--ink3)' }}>{m.hint || ''}</span>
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
            <button key={id} onClick={() => this.setSound(id)} style={{ height: 28, border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12.5, transition: 'all .2s', ...(sound === id ? S.segOn : S.segOff) }}>{label}</button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: 'var(--ink3)' }}>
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
            {tocHover && <span style={{ flex: 1, minWidth: 0, textAlign: 'left', paddingLeft: (h.level - 1) * 12, fontSize: 12.5, lineHeight: 1.35, color: i === tocActive ? 'var(--ink)' : 'var(--ink2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.text}</span>}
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
            <input ref={this.swRef} value={this.state.swQuery} onChange={e => this.setState({ swQuery: e.target.value, swI: 0 })} onKeyDown={this.onSwKey} placeholder="Jump to an entry…" style={{ flex: 1, minWidth: 0, height: '100%', border: 'none', outline: 'none', background: 'transparent', fontFamily: 'var(--f-text)', fontSize: 19, color: 'var(--ink)' }} />
            <span style={{ fontSize: 11.5, color: 'var(--ink3)' }}>Esc</span>
          </div>
          <div ref={this.swListRef} style={{ position: 'relative', maxHeight: 380, overflowY: 'auto', padding: 6, display: 'flex', flexDirection: 'column', gap: 1 }}>
            {list.map((it, i) => {
              const e = it.e;
              const glyph = it.create != null ? '+' : e.icon ? e.icon + TEXT_GLYPH : '•';
              const glyphColor = it.create != null ? 'var(--ink2)' : e.icon ? 'var(--accent)' : kindOf(e).color;
              return (
                <button key={e ? e.id : 'create'} data-on={i === on ? '1' : '0'} onClick={() => this.swPick(it)} onMouseEnter={() => { if (this.state.swI !== i) this.setState({ swI: i }); }} style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', border: 'none', borderRadius: 9, background: i === on ? 'var(--active)' : 'transparent', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ width: 22, flexShrink: 0, display: 'grid', placeItems: 'center', fontFamily: 'var(--f-display)', fontSize: 18, lineHeight: 1, color: glyphColor }}>{glyph}</span>
                  <span style={{ flex: 1, minWidth: 0, fontFamily: 'var(--f-text)', fontSize: 16, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.create != null ? 'New entry “' + it.create + '”' : e.title || 'Untitled'}</span>
                  <span style={{ flexShrink: 0, fontSize: 12, color: 'var(--ink3)' }}>{it.create != null ? MOD + '↵' : (e.archived ? 'Archived · ' : '') + dateLabel(e.created)}</span>
                </button>
              );
            })}
            {list.length === 0 && <div style={{ padding: 28, textAlign: 'center', fontFamily: 'var(--f-text)', fontStyle: 'italic', fontSize: 15, color: 'var(--ink3)' }}>No entries yet.</div>}
          </div>
          <div style={{ display: 'flex', gap: 18, padding: '10px 18px', borderTop: '1px solid var(--line)', fontSize: 11.5, color: 'var(--ink3)' }}>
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
            <div style={{ fontFamily: 'var(--f-display)', fontSize: 30, lineHeight: 1 }}>Your writing</div>
            <CloseButton onClick={close} />
          </div>
          <div style={{ display: 'flex', gap: 40 }}>
            {stats.map(s => (
              <div key={s.label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontFamily: 'var(--f-display)', fontSize: 36, lineHeight: 1 }}>{s.v}</span>
                <span style={{ fontSize: 12, color: 'var(--ink3)' }}>{s.label}</span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ ...grid, fontSize: 11, color: 'var(--ink3)' }}>
              {sd.months.map((m, i) => <span key={i} style={{ whiteSpace: 'nowrap' }}>{m.label}</span>)}
            </div>
            <div style={{ ...grid, gridTemplateRows: 'repeat(7, auto)', gridAutoFlow: 'column' }}>
              {sd.cells.map((d, i) => <span key={i} title={d.title} style={{ aspectRatio: '1', borderRadius: '50%', background: d.bg, boxShadow: d.ring }} />)}
            </div>
          </div>
          <div style={{ fontFamily: 'var(--f-text)', fontStyle: 'italic', fontSize: 15, color: 'var(--ink2)' }}>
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
            <div style={{ padding: '24px 22px 14px', fontFamily: 'var(--f-display)', fontSize: 26, lineHeight: 1 }}>History</div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 12px', display: 'flex', flexDirection: 'column', gap: 2 }}>
              {versions.map(v => (
                <button key={v.i} className="h-item" onClick={() => this.setState({ verSel: v.i })} style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 3, padding: '10px 14px', border: 'none', borderRadius: 8, background: verSel === v.i ? 'var(--active)' : 'transparent', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ fontSize: 13, color: 'var(--ink)' }}>{v.label}</span>
                  <span style={{ fontSize: 12, color: 'var(--ink3)' }}>{v.sub}</span>
                </button>
              ))}
            </div>
            <div style={{ padding: '12px 22px 18px', fontSize: 11.5, lineHeight: 1.5, color: 'var(--ink3)' }}>A version is kept every few minutes while you write.</div>
          </div>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <div style={{ height: 56, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, padding: '0 14px', borderBottom: '1px solid var(--line)' }}>
              {verSel > 0 && <button onClick={() => this.restoreVersion()} style={{ height: 32, padding: '0 14px', border: 'none', borderRadius: 8, background: 'var(--ink)', color: 'var(--paper)', fontSize: 13, cursor: 'pointer' }}>Restore this version</button>}
              <CloseButton onClick={close} />
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '40px 56px 60px' }}>
              <div style={{ fontFamily: 'var(--f-display)', fontSize: 38, lineHeight: 1.1, letterSpacing: '-0.01em', marginBottom: 24, textWrap: 'balance' }}>{verV.title || 'Untitled'}</div>
              <div ref={this.verRef} style={{ fontFamily: 'var(--write-font)', fontSize: 17, lineHeight: 1.7, color: 'var(--ink)' }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  renderSettings() {
    const { settings } = this.state;
    const close = () => this.setState({ settingsOpen: false });
    return (
      <div onClick={close} style={S.scrim}>
        <div role="dialog" aria-label="Settings" onClick={stop} style={{ ...S.modal, width: 480, maxHeight: 'min(700px, calc(100vh - 40px))', overflowY: 'auto', padding: '28px 30px 30px', display: 'flex', flexDirection: 'column', gap: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontFamily: 'var(--f-display)', fontSize: 30, lineHeight: 1 }}>Settings</div>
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
                        <span style={{ fontFamily: 'var(--f-display)', fontSize: 18, lineHeight: 1, color: c.ink }}>Aa</span>
                        {['92%', '80%', '86%'].map(w => <span key={w} style={{ height: 3, width: w, borderRadius: 2, background: c.soft }} />)}
                      </span>
                    </span>
                    <span style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingLeft: 2 }}>
                      <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink)' }}>{c.label}</span>
                      <span style={{ fontSize: 12, color: 'var(--ink3)' }}>{c.sub}</span>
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
                  <span style={{ fontFamily: f.family, fontSize: 19, lineHeight: 1 }}>Aa</span>
                  <span style={{ fontSize: 12.5 }}>{f.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {TOGGLES.map(t => (
              <button key={t.k} role="switch" aria-checked={!!settings[t.k]} onClick={() => this.setSetting(t.k, !settings[t.k])} style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, textAlign: 'left' }}>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink)' }}>{t.label}</span>
                  <span style={{ fontSize: 12, color: 'var(--ink3)' }}>{t.sub}</span>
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
              <div style={{ fontSize: 12, color: 'var(--ink3)' }}>Type at the start of a line, then space</div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 18, rowGap: 9, fontSize: 12.5 }}>
              {SHORTCUTS.map(([keys, label]) => (
                <span key={keys} style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
                  <code style={{ minWidth: 44, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12, color: 'var(--ink2)' }}>{keys}</code>
                  <span>{label}</span>
                </span>
              ))}
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink3)' }}>Type / to insert any block, or select text for the formatting bar.</div>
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
    for (const l of (active.body || '').split('\n')) { const m = l.match(/^(#{1,3})\s+(.*)/); if (m && plain(m[2]).trim()) toc.push({ level: m[1].length, text: plain(m[2]).trim() }); }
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
                    <button key={k.id} className="h-ink" onClick={() => this.update({ kind: k.id })} style={{ display: 'flex', alignItems: 'center', gap: 7, height: 26, padding: '0 11px', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 12.5, transition: 'all .2s', ...(on ? S.segOn : S.segOff) }}>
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
              {slash && this.renderSlash()}
              {this.renderHeaderBlock(active)}
              <div ref={this.wrapRef} onMouseMove={this.onWrapMove} onMouseLeave={() => { if (!this.dragging && this.state.hand) this.setState({ hand: null }); }} style={{ position: 'relative' }}>
                {hand && (
                  <button className="h-soft" onMouseDown={this.onHandDown} title="Drag to move" style={{ position: 'absolute', zIndex: 3, left: -30, top: hand.y, width: 20, height: 24, display: 'grid', placeItems: 'center', border: 'none', borderRadius: 5, background: 'transparent', cursor: 'grab', color: 'var(--ink3)' }}><Icon.Handle /></button>
                )}
                {drop && <div style={{ position: 'absolute', zIndex: 3, left: 0, right: 0, top: drop.y, height: 2, borderRadius: 1, background: 'var(--accent)', pointerEvents: 'none' }} />}
                <div
                  ref={this.editorRef}
                  contentEditable
                  suppressContentEditableWarning
                  spellCheck
                  onInput={() => this.afterEdit()}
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
                        <span style={{ fontFamily: 'var(--f-text)', fontSize: 16, color: 'var(--ink)' }}>{e.title || 'Untitled'}</span>
                        <span style={{ fontSize: 12, color: 'var(--ink3)' }}>{kindOf(e).label + ' · ' + dateLabel(e.created)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div style={{ height: 40, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 22px', fontSize: 12, color: 'var(--ink3)', opacity: chromeOpacity, transition: 'opacity .3s' }}>
            <div style={{ display: 'flex', gap: 14 }}>
              <span>{words + (words === 1 ? ' word' : ' words')}</span>
              <span>{Math.max(1, Math.round(words / 220)) + ' min read'}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <button data-sound-trigger="" className="h-ink" onClick={() => this.setState({ soundOpen: !soundOpen, moreOpen: false })} title="Ambient sound" style={{ display: 'flex', alignItems: 'center', gap: 6, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontSize: 12, color: sound === 'off' ? 'var(--ink3)' : 'var(--accent)', transition: 'color .2s' }}>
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
