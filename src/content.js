import { plain } from './markdown.js';

export const KINDS = [
  { id: 'reflection', label: 'Reflection', plural: 'Reflections', color: 'oklch(0.62 0.06 235)' },
  { id: 'idea', label: 'Idea', plural: 'Ideas', color: 'oklch(0.74 0.12 80)' },
  { id: 'aspiration', label: 'Aspiration', plural: 'Aspirations', color: 'oklch(0.62 0.13 38)' },
];
export const HORIZONS = ['This season', 'This year', 'Someday'];
export const PROMPTS = [
  'What would you attempt if you knew it couldn’t fail?',
  'What do you want more of this season?',
  'Which small thing made today feel full?',
  'What are you ready to let go of?',
  'Who do you want to be in five years?',
  'What idea keeps returning to you?',
  'Where did you feel most like yourself this week?',
];
export const SOUNDS = [['off', 'Off'], ['rain', 'Rain'], ['cafe', 'Café'], ['waves', 'Waves']];
export const DAY = 864e5;

export const THEMES = {
  Paper: { '--paper': '#F6F3EC', '--paper2': '#EFEBE3', '--ink': '#2A2724', '--ink2': '#6E6860', '--ink3': '#A39C91', '--line': 'rgba(42,39,36,0.09)', '--hover': 'rgba(42,39,36,0.05)', '--active': 'rgba(42,39,36,0.065)', '--raised': '#FBFAF6', '--accent': '#B86A4B', '--sel': 'rgba(196,120,86,0.22)', '--scrim': 'rgba(42,36,30,0.16)' },
  Night: { '--paper': '#1D1C1A', '--paper2': '#191816', '--ink': '#EAE5DB', '--ink2': '#A8A195', '--ink3': '#716B62', '--line': 'rgba(234,229,219,0.08)', '--hover': 'rgba(234,229,219,0.05)', '--active': 'rgba(234,229,219,0.07)', '--raised': '#2A2826', '--accent': '#D58A6A', '--sel': 'rgba(213,138,106,0.3)', '--scrim': 'rgba(0,0,0,0.45)' },
};

export const THEME_CARDS = [
  { id: 'Paper', label: 'Paper', sub: 'Warm daylight', bg: '#F6F3EC', side: '#EFEBE3', ink: '#2A2724', soft: '#D9D3C8' },
  { id: 'Night', label: 'Night', sub: 'Low light, late hours', bg: '#1D1C1A', side: '#191816', ink: '#EAE5DB', soft: '#3A3733' },
];
export const FONT_OPTIONS = [
  { id: 'Serif', family: 'var(--f-text)', label: 'Newsreader' },
  { id: 'Sans', family: 'var(--f-ui)', label: 'Instrument Sans' },
];
// Text size for the whole app. `scale` multiplies every font size (the `--fz` CSS variable).
export const TEXT_SIZES = [
  { id: 'Small', scale: 0.9 },
  { id: 'Default', scale: 1 },
  { id: 'Large', scale: 1.15 },
];
export const textScale = id => (TEXT_SIZES.find(t => t.id === id) || TEXT_SIZES[1]).scale;
export const DEFAULT_SETTINGS = { theme: 'Paper', font: 'Serif', textSize: 'Default', prompt: true, wide: false, otd: true, typewriter: false, dim: true, volume: 40 };
export const TOGGLES = [
  { k: 'prompt', label: 'Daily prompt', sub: 'A new question each morning, above your entries' },
  { k: 'otd', label: 'On this day', sub: 'Resurface what you wrote a month or a year ago' },
  { k: 'typewriter', label: 'Typewriter scrolling', sub: 'Keep the line you’re writing near the middle' },
  { k: 'dim', label: 'Fade other paragraphs', sub: 'In focus mode, soften all but the current paragraph' },
];

// `turn` items also appear in the toolbar's Turn-into menu.
export const SLASH = [
  { id: 'p', label: 'Text', desc: 'Plain paragraph', glyph: '¶', hint: '', kw: 'text paragraph plain body', turn: 1 },
  { id: 'h1', label: 'Heading', desc: 'Large section title', glyph: 'H1', hint: '#', kw: 'heading title h1 large', turn: 1 },
  { id: 'h2', label: 'Subheading', desc: 'Medium section title', glyph: 'H2', hint: '##', kw: 'subheading heading h2 medium', turn: 1 },
  { id: 'h3', label: 'Label', desc: 'Small caps section label', glyph: 'H3', hint: '###', kw: 'label heading h3 small caps', turn: 1 },
  { id: 'ul', label: 'Bulleted list', desc: 'Tab nests, Shift Tab lifts', glyph: '•', hint: '-', kw: 'bullet list unordered nested', turn: 1 },
  { id: 'ol', label: 'Numbered list', desc: 'A list with order', glyph: '1.', hint: '1.', kw: 'numbered ordered list', turn: 1 },
  { id: 'task', label: 'Checklist', desc: 'Track small steps', glyph: '○', hint: '[]', kw: 'todo task check checklist', turn: 1 },
  { id: 'quote', label: 'Quote', desc: 'Set a line apart', glyph: '“', hint: '>', kw: 'quote blockquote citation', turn: 1 },
  { id: 'callout', label: 'Callout', desc: 'A note to yourself that stands out', glyph: '✦\uFE0E', hint: '', kw: 'callout note aside tip box remember', turn: 1 },
  { id: 'code', label: 'Code block', desc: 'Monospaced, kept exactly as typed', glyph: '{}', hint: '```', kw: 'code block snippet pre monospace', turn: 1 },
  { id: 'table', label: 'Table', desc: 'Rows and columns', glyph: '▦\uFE0E', hint: '', kw: 'table grid rows columns' },
  { id: 'hr', label: 'Divider', desc: 'A quiet break', glyph: '—', hint: '---', kw: 'divider rule line hr separator' },
  { id: 'date', label: 'Today’s date', desc: 'Insert the date', glyph: '◷', hint: '', kw: 'date today time day' },
];
export const GLYPHS = ['✦', '✧', '✶', '❋', '✺', '❦', '☾', '☼', '◐', '◇', '△', '○', '∞', '✎', '⚘', '♡', '☁', '✳'];
export const TONES = [
  { name: 'Sand', v: 'oklch(0.89 0.03 80)' }, { name: 'Ochre', v: 'oklch(0.82 0.09 82)' },
  { name: 'Clay', v: 'oklch(0.78 0.07 45)' }, { name: 'Terracotta', v: 'oklch(0.62 0.11 40)' },
  { name: 'Sage', v: 'oklch(0.8 0.04 145)' }, { name: 'Sea', v: 'oklch(0.74 0.05 230)' },
  { name: 'Dusk', v: 'oklch(0.45 0.04 270)' }, { name: 'Ink', v: 'oklch(0.28 0.01 60)' },
];
// Show symbol glyphs as text, never as colour emoji.
export const TEXT_GLYPH = '︎';

// Every sample has `updated: 0`: sync then never lets one replace or bring back an entry someone edited or deleted.
const sample = e => ({ ...e, updated: 0 });
export function seed() {
  const n = Date.now();
  return [
    { id: 's1', kind: 'aspiration', horizon: 'Someday', created: n - 2 * 36e5, icon: '✦', cover: 'oklch(0.74 0.05 230)', title: 'A small studio by the sea', body: 'One room, north light, a long table. Mornings for **making**, afternoons for walking the shoreline.\n\nNot an escape — a place to do the work I keep postponing.\n\n## First steps\n\n- [x] Open a savings pot for it\n- [ ] Visit the coast in winter, when it’s honest\n- [ ] Sketch the room I want' },
    { id: 's2', kind: 'idea', horizon: 'This year', created: n - 1 * DAY - 5 * 36e5, title: 'A library of borrowed tools', body: 'Every street owns twelve drills and uses each one twice a year. A shared shelf at the corner café — sign out, return, leave a note about what you built. #community' },
    { id: 's3', kind: 'reflection', horizon: 'This year', created: n - 3 * DAY, icon: '❦', title: 'What the long walk taught me', body: 'Four hours with no destination. The first hour I planned; the second I worried; somewhere in the third I *simply looked*.\n\n> I mistake motion for progress.\n\nThe walk was slow, and I came home ==clearer than any productive day this month==. #walking' },
    { id: 's4', kind: 'aspiration', horizon: 'This season', created: n - 6 * DAY, title: 'Run the coastal half', body: 'Twelve weeks. Three runs a week, one of them long and slow. The goal is to finish smiling, not fast.' },
    { id: 's5', kind: 'idea', horizon: 'This year', created: n - 9 * DAY, title: 'Letters to open in ten years', body: 'Write one letter each birthday, seal it, and date it a decade ahead. A conversation with myself across time.' },
    { id: 's6', kind: 'reflection', horizon: 'This year', created: n - 14 * DAY, title: 'On saying no more often', body: 'Every yes I give out of guilt is a no to something I actually care about. Practice: wait a day before agreeing to anything new.' },
    ...extraSeed(),
    ...blockSeed(),
  ].map(sample);
}
// Shown in new libraries only: one entry that uses nested lists, a table, a callout and a code block.
export function blockSeed() {
  return [
    { id: 's9', kind: 'aspiration', horizon: 'This season', created: Date.now() - 20 * 6e4, icon: '☼', title: 'Morning pages, for two weeks', body: "A fortnight of writing before the day starts. Not a streak to protect, just a way to see ***what actually helps***.\n\n> [!note]\n> If a morning felt forced, write that down too. ==The dull entries are data.==\n\n## What I am *testing*\n\n- Write before the phone comes off the charger\n    - Twenty minutes, by hand first\n    - Then type up only what still matters\n- Keep one question on the desk\n    1. What am I avoiding?\n    2. What would make today enough?\n\n## The week so far\n\n| Day | Minutes | How it felt |\n| --- | --- | --- |\n| Monday | 20 | Slow start, **clear** by the end |\n| Tuesday | 12 | Rushed |\n| Wednesday | 25 | *Easy*, for once |\n\n## Next steps\n\n- [x] Clear the desk the night before\n- [ ] Set up the reminder\n    - [x] Draft the wording\n    - [ ] Schedule it for 6:40\n\n```\nremind \"Pages before phone\" --at 06:40 --days weekdays\n```\n\nSee also [What the long walk taught me](#entry:s3). #mornings" },
  ].map(sample);
}
// Added once for existing libraries too, so on-this-day, links and tags have something to show.
export function extraSeed() {
  const now = new Date();
  const yearAgo = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate(), 8, 40).getTime();
  const monthAgo = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate(), 21, 15).getTime();
  return [
    { id: 's7', kind: 'reflection', horizon: 'This year', created: yearAgo, icon: '☾', title: 'The first cold morning', body: 'Radiator ticking, coffee too hot to drink. I wrote down what I want from the year ahead and then, predictably, forgot most of it.\n\nThe one that stays: [A small studio by the sea](#entry:s1). If you are reading this a year on — did you start? #studio' },
    { id: 's8', kind: 'idea', horizon: 'This year', created: monthAgo, title: 'A map of every street I’ve walked', body: 'Colour in each street once I’ve walked it end to end. Slow cartography — the blank patches become invitations. #walking' },
  ].map(sample);
}
/**
 * Samples added by earlier versions have no `updated`, so they counted as changed on the day they were
 * added. The ones still exactly as they came get time 0; a sample someone changed is left as it is.
 */
export function settleSamples(entries) {
  const known = new Map(seed().map(e => [e.id, e]));
  const same = (a, b) => ['kind', 'horizon', 'icon', 'cover', 'title', 'body'].every(k => (a[k] ?? null) === (b[k] ?? null));
  return entries.map(e => {
    const s = known.get(e.id);
    return s && e.updated == null && !e.pinned && !e.archived && same(e, s) ? { ...e, updated: 0 } : e;
  });
}
export function seedHist(entries) {
  const h = {}, s3 = entries.find(e => e.id === 's3');
  if (s3) h.s3 = [
    { t: s3.created + 36e5, title: 'The long walk', body: 'Four hours with no destination. The first hour I planned; the second I worried.' },
    { t: s3.created + 3 * 36e5, title: 'What the long walk taught me', body: 'Four hours with no destination. The first hour I planned; the second I worried; somewhere in the third I *simply looked*.\n\n> I mistake motion for progress.' },
  ];
  return h;
}

export function tagsOf(body) { const s = new Set(); for (const m of (body || '').matchAll(/(^|\s)#([\p{L}\p{N}_-]+)/gu)) s.add(m[2].toLowerCase()); return [...s]; }
export function progOf(body) { const b = body || ''; const done = (b.match(/^\s*[-*]\s+\[[xX]\]/gm) || []).length, open = (b.match(/^\s*[-*]\s+\[ \]/gm) || []).length; return done + open ? { done, total: done + open } : null; }
export function wc(body) { const t = plain(body).trim(); return t ? t.split(/\s+/).length : 0; }
export function dayKey(t) { const d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
export function fmtTime(t) { return dateLabel(t) + ', ' + new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }

export function dateLabel(t) {
  const d = new Date(t), now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (t >= start) return 'Today';
  if (t >= start - DAY) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
