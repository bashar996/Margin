// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { inlineHtml, mdToHtml, htmlToMd, styleize, plain } from '../src/markdown.js';
import { blockSeed, seed } from '../src/content.js';

// Loads Markdown into the editor's HTML and reads it back, twice.
function roundTrip(md, expected = md) {
  const d = document.createElement('div'); d.innerHTML = mdToHtml(md); styleize(d);
  const back = htmlToMd(d);
  expect(back).toBe(expected);
  const d2 = document.createElement('div'); d2.innerHTML = mdToHtml(back); styleize(d2);
  expect(htmlToMd(d2)).toBe(back);
  return d;
}

describe('inline marks', () => {
  const cases = [
    ['b', '**a**', '<b>a</b>'],
    ['i', '*a*', '<i>a</i>'],
    ['bi', '***x***', '<b><i>x</i></b>'],
    ['b>i partial', '**bold *both* bold**', '<b>bold <i>both</i> bold</b>'],
    ['i>b partial', '*a **b** c*', '<i>a <b>b</b> c</i>'],
    ['b ends i', '**bo*ld***', '<b>bo<i>ld</i></b>'],
    ['i ends b', '*it**al***', '<i>it<b>al</b></i>'],
    ['i starts b', '***a**b*', '<i><b>a</b>b</i>'],
    ['b starts i', '***b* c**', '<b><i>b</i> c</b>'],
    ['adjacent', '**a***b*', '<b>a</b><i>b</i>'],
    ['adjacent2', '*a***b**', '<i>a</i><b>b</b>'],
    ['math', '5 * 3 * 2', '5 * 3 * 2'],
    ['all', '==**~~<u>*x*</u>~~**==', '<mark><b><s><u><i>x</i></u></s></b></mark>'],
    ['code', 'a `x*y*` b', 'a <code>x*y*</code> b'],
    ['esc', '\\*not\\*', '*not*'],
    ['link', '[**a** b](#entry:s1)', '<a href="#entry:s1"><b>a</b> b</a>'],
    ['js', '[a](javascript:alert(1))', '<a href="#">a</a>)'],
    ['tag', 'walk #walking now', 'walk <span data-tag="">#walking</span> now'],
    ['snake', 'snake_case_name and _it_', 'snake_case_name and <i>it</i>'],
    ['unclosed', '**a', '**a'],
  ];
  for (const [name, src, html] of cases) it(name, () => expect(inlineHtml(src)).toBe(html));
});

describe('markdown round trips', () => {
  const cases = [
    ['para', 'One **two *three* two** one\n\nNext ==hi== ~~no~~ <u>u</u> `c`'],
    ['heading marks', '# A *big* **deal**\n\n## Sub ==x==\n\n### Lab *el*'],
    ['quote', '> I *mistake* motion\n> for progress.'],
    ['callout', '> [!note]\n> Dull entries **are** data.'],
    ['nested', '- a\n    - b\n        1. c\n        2. d\n    - e\n- f'],
    ['tasks', '- [x] one\n- [ ] two\n    - [x] sub\n    - [ ] sub2\n- [ ] three'],
    ['mixed sib', '- a\n\n1. b'],
    ['code', 'x\n\n```js\nconst a = 1 < 2;\n\n  **not bold**\n```\n\ny'],
    ['table', '| Day | Min |\n| --- | --- |\n| Mon | **20** |\n| Tue \\| x |  |'],
    ['hr', 'a\n\n---\n\nb'],
    ['loose', '1. a\n\n2. b\n\n3. c', '1. a\n2. b\n3. c'],
    ['old seed', 'One room. Mornings for **making**.\n\n## First steps\n\n- [x] Open a pot\n- [ ] Visit\n- [ ] Sketch'],
    ['literal', 'a \\* b \\_c\\_ \\`d\\` 2\\*3\\*4'],
    ['entry link', 'The one: [A small studio](#entry:s1). #studio'],
    ['empty parent', '-\n    - child', '-\n    - child'],
  ];
  for (const [name, src, expected] of cases) it(name, () => { roundTrip(src, expected); });
  it('the sample entry with every block', () => { roundTrip(blockSeed()[0].body); });
  it('every seeded entry written before the rebuild still loads unchanged', () => { for (const e of seed()) roundTrip(e.body); });
});

describe('paste and plain text', () => {
  it('keeps structure from Google Docs HTML without bolding everything', () => {
    const g = new DOMParser().parseFromString('<meta charset="utf-8"><b style="font-weight:normal" id="docs-internal-guid-1"><h2><span style="font-weight:400">Title</span></h2><p><span style="font-weight:700">Bold</span><span> and </span><span style="font-style:italic">it</span></p><ul><li><p><span>one</span></p><ul><li><p>two</p></li></ul></li></ul><table><tr><td><p>a</p></td><td><p>b</p></td></tr><tr><td>1</td><td>2</td></tr></table></b>', 'text/html');
    expect(htmlToMd(g.body)).toBe(['## Title', '', '**Bold** and *it*', '', '- one', '    - two', '', '| a | b |', '| --- | --- |', '| 1 | 2 |'].join('\n'));
  });
  it('strips the new syntax for excerpts and word counts', () => {
    const p = plain(blockSeed()[0].body);
    expect(p).not.toMatch(/```|\[!note\]|\| --- \||\*\*|==/);
    expect(p).toContain('The dull entries are data.');
  });
});
