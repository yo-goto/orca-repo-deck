import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { DiffImages } from '../../src/protocol/protocol';

import { FOLD_CONTEXT, FOLD_STEP, MAX_MERGE_LENGTH, MIN_FOLD_RUN, MIN_FOLD_UNITS } from '../../src/core/diff/fold-runs';
import { MAX_HIGHLIGHT_LENGTH, MAX_HIGHLIGHT_ROWS, MIN_CELL_WORDS_LENGTH } from '../../src/core/diff/words';

import { DIAGRAM_MARKS_CSS } from '../../src/dom/diagram-marks';

const win = new Window();
const g = globalThis as Record<string, unknown>;
for (const k of Object.getOwnPropertyNames(win)) {
  if (k in g) continue;
  try {
    g[k] = (win as unknown as Record<string, unknown>)[k];
  } catch {
    // read-only on globalThis
  }
}
g.window = win;
g.document = win.document;
g.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const { renderWithPierre } = await import('../../src/dom/pierre');
const { RENDERED_CSS } = await import('../../src/dom/rendered-diff');

/** A full-context diff, one entry per line, each starting with ' ', '-' or '+'. */
const diffOf = (lines: readonly string[]): string => ['@@ -1 +1 @@', ...lines].join('\n');

type Shown = {
  readonly file?: string;
  readonly truncated?: boolean;
  readonly view?: 'text' | 'rendered';
  readonly mathHighlight?: boolean;
  readonly diagramHighlight?: boolean;
  readonly foldInBlock?: boolean;
};

const root = document.createElement('div');
document.body.append(root);

const show = (
  lines: readonly string[],
  { file = 'doc.md', truncated = false, view, mathHighlight, diagramHighlight, foldInBlock }: Shown = {},
): void =>
  renderWithPierre(root, {
    title: 'unstaged',
    file,
    diff: diffOf(lines),
    truncated,
    layout: 'split',
    ...(view && { view }),
    ...(mathHighlight !== undefined && { mathHighlight }),
    ...(diagramHighlight !== undefined && { diagramHighlight }),
    ...(foldInBlock !== undefined && { foldInBlock }),
  });

const button = (name: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === name);
const rendered = (lines: readonly string[], options: Shown = {}): void => {
  show(lines, options);
  // The choice stays for the next document of the tab.
  button('Rendered')?.click();
};
const sides = (side: 'before' | 'after') => [...root.querySelectorAll(`.md-block.${side}`)];
const texts = (els: readonly Element[]) => els.map((e) => e.textContent?.trim());

test('rendered diff: offers the toggle for markdown only', () => {
  show([' a', '-b', '+c'], { file: 'a.ts' });
  assert.equal(button('Rendered') === undefined, true);
  show([' a', '-b', '+c']);
  assert.equal(button('Rendered') === undefined, false);
});

test('rendered diff: opens a markdown diff rendered by default', () => {
  show([' a', '-b', '+c']);
  assert.equal(button('Rendered')?.getAttribute('aria-pressed'), 'true');
  assert.equal(root.querySelector('.md-doc') === null, false);
});

test('rendered diff: opens a markdown diff in text when the setting is text', () => {
  show([' a', '-b', '+c'], { view: 'text' });
  assert.equal(button('Text')?.getAttribute('aria-pressed'), 'true');
  assert.equal(root.querySelector('.md-doc') === null, true);
});

test('rendered diff: pairs and marks changed blocks', () => {
  rendered([' # Title', ' ', '-old text', '+new text', ' ', '+- item']);
  const rows = [...root.querySelectorAll('.md-row')].map((r) => [
    r.getAttribute('data-change'),
    r.querySelector('.before')?.textContent?.trim(),
    r.querySelector('.after')?.textContent?.trim(),
  ]);
  assert.deepEqual(rows, [
    ['same', 'Title', 'Title'],
    ['changed', 'old text', 'new text'],
    ['added', '', 'item'],
  ]);
  assert.equal(sides('after')[0]?.querySelector('h1') === null, false);
});

test('rendered diff: folds unchanged blocks and expands them all', () => {
  const same = ['p1', 'p2', 'p3', 'p4'].flatMap((p) => [` ${p}`, ' ']);
  rendered([' # H', ' ', ...same, '-old text', '+new text']);
  assert.deepEqual(texts(sides('after')), ['H', 'p4', 'new text']);
  assert.match(root.textContent ?? '', /3 unchanged blocks/);
  button('Show all')?.click();
  assert.deepEqual(texts(sides('after')), ['H', 'p1', 'p2', 'p3', 'p4', 'new text']);
});

test('rendered diff: shows one side for added and deleted files', () => {
  rendered(['+# New']);
  assert.deepEqual([sides('before').length, sides('after').length], [0, 1]);
  rendered(['-# Gone']);
  assert.deepEqual([sides('before').length, sides('after').length], [1, 0]);
});

test('rendered diff: never inserts raw HTML from the document', () => {
  rendered([
    '+<script>globalThis.pwned = 1</script>',
    '+',
    '+text <img src="x" onerror="alert(1)"> <b>bold</b>',
    '+',
    '+[link](javascript:alert(1)) [site](https://example.com)',
    '+',
    '+```mermaid',
    '+flowchart LR',
    '+  A["<script>x</script>"] --> B',
    '+  click A "https://example.com"',
    '+```',
  ]);
  const doc = root.querySelector('.md-doc');
  assert.equal(doc?.querySelector('script, img, b, a[href], [onerror], foreignObject') === null, true);
  assert.equal(doc?.querySelector('svg') === null, false);
});

test('rendered diff: shows alt text instead of loading images', () => {
  rendered(['+![the chart](https://example.com/c.png)']);
  assert.equal(root.querySelector('img') === null, true);
  assert.deepEqual(texts(sides('after')), ['the chart']);
});

test('rendered diff: falls back to the source when a diagram fails', () => {
  rendered(['+```mermaid', '+flowchart LR', '+  -->', '+```']);
  assert.equal(root.querySelector('svg') === null, true);
  assert.match(sides('after')[0]?.querySelector('pre')?.textContent ?? '', /-->/);
});

test('rendered diff: explains why a truncated diff cannot be rendered', () => {
  show([' a', '-b', '+c'], { truncated: true });
  assert.equal(button('Rendered')?.disabled, true);
  assert.equal(root.querySelector('.md-doc') === null, true);
  assert.match(root.textContent ?? '', /whole file/);
});

test('rendered diff: explains why a diff with only the changed lines cannot be rendered', () => {
  rendered([' a', '-b', '+c']);
  renderWithPierre(root, { title: 'PR #7', file: 'doc.md', diff: diffOf([' a', '-b', '+c']), excerpt: true });
  assert.equal(button('Rendered')?.disabled, true);
  assert.equal(root.querySelector('.md-doc') === null, true);
  assert.match(button('Rendered')?.title ?? '', /whole file/);
});

test('rendered diff: shows frontmatter as code', () => {
  rendered(['+---', '+a: 1', '+---', '+', '+body']);
  assert.match(sides('after')[0]?.querySelector('pre')?.textContent ?? '', /a: 1/);
});

test('rendered diff: draws a diagram nested in a list', () => {
  rendered(['+- item', '+', '+  ```mermaid', '+  flowchart LR', '+    A --> B', '+  ```']);
  assert.equal(root.querySelector('li svg') === null, false);
});

test('rendered diff: draws an HTML table without its scripts or attributes', () => {
  rendered([
    '+<div onclick="alert(1)">',
    '+<table style="color:red" onmouseover="alert(1)">',
    '+  <tr><th colspan="2">head</th></tr>',
    '+  <tr><td><a href="javascript:alert(1)">one</a><br>two<script>bad()</script></td><td><img src="x" alt="logo"></td></tr>',
    '+</table>',
    '+</div>',
  ]);
  const table = root.querySelector('.md-block table');
  assert.equal(table?.querySelector('th')?.getAttribute('colspan'), '2');
  assert.equal(table?.querySelector('br') === null, false);
  assert.equal(root.querySelector('.md-doc :is(script, img, a, [style], [onclick], [onmouseover])') === null, true);
  assert.deepEqual(texts([...(table?.querySelectorAll('td') ?? [])]), ['onetwo', 'logo']);
  assert.doesNotMatch(table?.textContent ?? '', /bad/);
});

test('rendered diff: shows the alt text of an HTML image', () => {
  rendered(['+<img src="https://example.com/a.png" alt="alone">', '+', '+in <img src="b.png" alt="line"> text']);
  assert.equal(root.querySelector('img') === null, true);
  assert.deepEqual(texts(sides('after')), ['alone', 'in line text']);
});

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const OLD = 'data:image/png;base64,iVBORw0KGgoB';

const withImages = (lines: readonly string[], images: DiffImages): void => {
  renderWithPierre(root, { title: 'unstaged', file: 'doc.md', diff: diffOf(lines), layout: 'split', images });
  button('Rendered')?.click();
};
const srcs = (side: 'before' | 'after') => sides(side).map((b) => b.querySelector('img')?.getAttribute('src') ?? '');

test('rendered diff: shows the images of the repository in each version', () => {
  withImages([' ![md](a.png)', ' ', ' <img src="a.png" alt="html" width="40" onerror="alert(1)">', '-x', '+y'], {
    data: { old: OLD, new: PNG },
    before: { 'a.png': 'old' },
    after: { 'a.png': 'new' },
  });
  assert.deepEqual(srcs('before').slice(0, 2), [OLD, OLD]);
  assert.deepEqual(srcs('after').slice(0, 2), [PNG, PNG]);
  const html = sides('after')[1]?.querySelector('img');
  assert.equal(html?.getAttribute('width'), '40');
  assert.equal(html?.hasAttribute('onerror'), false);
});

test('rendered diff: marks a block whose image alone was replaced', () => {
  const same = ['p1', 'p2', 'p3'].flatMap((p) => [` ${p}`, ' ']);
  const lines = [' ![a](a.png)', ' ', ...same, ' ![b](b.png)', ' ', ...same, '-old text', '+new text'];
  withImages(lines, {
    data: { one: OLD, two: PNG },
    before: { 'a.png': 'one', 'b.png': 'one' },
    after: { 'a.png': 'two', 'b.png': 'one' },
  });
  const rows = [...root.querySelectorAll('.md-row')];
  assert.equal(rows[0]?.getAttribute('data-change'), 'changed');
  assert.equal(rows[0]?.querySelector('.after img')?.getAttribute('src'), PNG);
  // The untouched one stays folded.
  assert.equal(root.querySelector('img[alt="b"]') === null, true);
});

test('rendered diff: shows embedded images', () => {
  withImages([' ![[a.png]]', ' ', ' in ![[a.png|alt words]] text', ' ', ' ![[note]] and ![[b.pdf|300]]', '-x', '+y'], {
    data: { old: OLD, new: PNG },
    before: { '![[a.png]]': 'old' },
    after: { '![[a.png]]': 'new' },
  });
  assert.deepEqual(srcs('before').slice(0, 2), [OLD, OLD]);
  assert.deepEqual(srcs('after').slice(0, 2), [PNG, PNG]);
  assert.equal(sides('after')[1]?.querySelector('img')?.getAttribute('alt'), 'alt words');
  assert.equal(texts(sides('after'))[1], 'in  text');
});

test('rendered diff: applies the size of an embedded image', () => {
  withImages([' ![[a.png|300]] ![[a.png|40x20]] ![[a.png|plain]]', '-x', '+y'], {
    data: { new: PNG },
    before: {},
    after: { '![[a.png]]': 'new' },
  });
  const [wide, both, plain] = [...(sides('after')[0]?.querySelectorAll('img') ?? [])];
  assert.deepEqual([wide?.getAttribute('width'), wide?.getAttribute('height')], ['300', null]);
  assert.deepEqual([both?.getAttribute('width'), both?.getAttribute('height')], ['40', '20']);
  assert.deepEqual([plain?.getAttribute('width'), plain?.getAttribute('alt')], [null, 'plain']);
});

test('rendered diff: leaves an embed of a note as text and shows the alt of an unresolved image', () => {
  withImages([' see ![[note#heading|alias]] and ![[gone.png|the chart]] and [[link]]', ' ', '-x', '+y'], {
    data: {},
    before: {},
    after: {},
  });
  assert.equal(root.querySelector('img') === null, true);
  assert.equal(texts(sides('after'))[0], 'see ![[note#heading|alias]] and the chart and link');
});

const EMBED_IMAGES: DiffImages = { data: { new: PNG }, before: {}, after: { '![[a.png]]': 'new' } };

test('rendered diff: draws an embed in a heading, list, quote, table, link and emphasis', () => {
  withImages(
    [
      '+# head ![[a.png]]',
      '+',
      '+- item ![[a.png]]',
      '+',
      '+> quote ![[a.png]]',
      '+',
      '+| t |',
      '+|---|',
      '+| cell ![[a.png]] |',
      '+',
      '+[link ![[a.png]]](#x)',
      '+',
      '+**bold ![[a.png]]**',
    ],
    EMBED_IMAGES,
  );
  const blocks = sides('after');
  assert.equal(blocks.length, 6);
  for (const block of blocks) assert.equal(block.querySelectorAll('img').length, 1, block.textContent ?? '');
});

test('rendered diff: keeps an embed in code as written', () => {
  withImages(
    ['+`![[a.png]]` in a code span', '+', '+```', '+![[a.png]]', '+```', '+', '+    ![[a.png]]'],
    EMBED_IMAGES,
  );
  assert.equal(root.querySelector('img') === null, true);
  assert.equal(sides('after')[0]?.querySelector('code')?.textContent, '![[a.png]]');
});

test('rendered diff: never lets the name or the alt of an embed become markup', () => {
  const name = `a"'&< c.png`;
  withImages([`+&lt;b&gt;bold&lt;/b&gt; ![[${name}]] and ![[${name}|x"'<y &amp; z]]`], {
    data: { new: PNG },
    before: {},
    after: { [`![[${name}]]`]: 'new' },
  });
  const [first, second] = [...(sides('after')[0]?.querySelectorAll('img') ?? [])];
  assert.equal(sides('after')[0]?.querySelectorAll('img').length, 2);
  assert.equal(sides('after')[0]?.textContent?.trim(), '<b>bold</b>  and');
  assert.equal(sides('after')[0]?.querySelector('b') === null, true);
  assert.equal(first?.getAttribute('alt'), name);
  assert.equal(second?.getAttribute('alt'), `x"'<y & z`);
  assert.equal(root.querySelector('[onerror], script') === null, true);
});

test('rendered diff: an embed with a tag in its name is left to the HTML rules', () => {
  withImages(['+![[<img src=x onerror=alert(1)>.png]]'], EMBED_IMAGES);
  assert.equal(root.querySelector('[onerror]') === null, true);
  assert.equal(root.querySelector('img[src="x"]') === null, true);
});

test('rendered diff: marks a block whose embedded image alone was replaced', () => {
  const same = ['p1', 'p2', 'p3'].flatMap((p) => [` ${p}`, ' ']);
  withImages([' ![[a.png]]', ' ', ...same, ' ![[b.png]]', ' ', ...same, '-old text', '+new text'], {
    data: { one: OLD, two: PNG },
    before: { '![[a.png]]': 'one', '![[b.png]]': 'one' },
    after: { '![[a.png]]': 'two', '![[b.png]]': 'one' },
  });
  const rows = [...root.querySelectorAll('.md-row')];
  assert.equal(rows[0]?.getAttribute('data-change'), 'changed');
  assert.equal(rows[0]?.querySelector('.after img')?.getAttribute('src'), PNG);
});

test('rendered diff: never loads a remote image', () => {
  withImages(['+![remote](https://example.com/c.png)', '+', '+<img src="//example.com/d.png" alt="proto">'], {
    data: { x: 'https://example.com/c.png' },
    before: {},
    after: { 'https://example.com/c.png': 'x' },
  });
  assert.equal(root.querySelector('img') === null, true);
  assert.deepEqual(texts(sides('after')), ['remote', 'proto']);
});

const svgUrl = (body: string): string =>
  `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`).toString('base64')}`;

type Pictured = {
  readonly file: string;
  readonly diff: string;
  readonly before?: string | undefined;
  readonly after?: string | undefined;
  readonly truncated?: boolean;
};

const pictured = ({ file, diff, before, after, truncated = false }: Pictured): void => {
  const images: DiffImages = {
    data: { ...(before === undefined ? {} : { a: before }), ...(after === undefined ? {} : { b: after }) },
    before: before === undefined ? {} : { [file]: 'a' },
    after: after === undefined ? {} : { [file]: 'b' },
  };
  renderWithPierre(root, { title: 'unstaged', file, diff, truncated, layout: 'split', images });
};
const pictures = () =>
  [...root.querySelectorAll('.img-side')].map(
    (side) => side.querySelector('img')?.getAttribute('src') ?? side.querySelector('.msg')?.textContent,
  );
const BINARY = 'Binary files a/p.png and b/p.png differ';

test('image diff: shows both versions of an SVG file', () => {
  const [before, after] = [svgUrl('<rect/>'), svgUrl('<circle/>')];
  const svg = { file: 'i.svg', diff: diffOf(['-<svg><rect/></svg>', '+<svg><circle/></svg>']), before, after };
  pictured(svg);
  button('Text')?.click();
  assert.equal(root.querySelector('.img-diff') === null, true);
  button('Rendered')?.click();
  assert.deepEqual(pictures(), [before, after]);
  // A cut text diff does not cut the pictures.
  pictured({ ...svg, truncated: true });
  assert.deepEqual(pictures(), [before, after]);
  assert.equal(button('Rendered')?.disabled, false);
  button('Text')?.click();
  assert.equal(root.querySelector('.img-diff') === null, true);
});

test('image diff: shows both versions of a binary image', () => {
  pictured({ file: 'p.png', diff: BINARY, before: OLD, after: PNG });
  assert.deepEqual(pictures(), [OLD, PNG]);
  assert.equal(button('Text') === undefined, true);
  assert.doesNotMatch(root.textContent ?? '', /Binary file/);
});

test('image diff: says why a side has no picture', () => {
  pictured({ file: 'p.png', diff: BINARY, after: PNG });
  assert.deepEqual(pictures(), ['No image in this version.', PNG]);
  renderWithPierre(root, {
    title: 'unstaged',
    file: 'p.png',
    diff: BINARY,
    images: { data: {}, before: { 'p.png': 'a' }, after: {} },
  });
  assert.deepEqual(pictures(), ['Image not shown: too large or not readable.', 'No image in this version.']);
  pictured({ file: 'p.png', diff: BINARY, before: OLD, after: PNG });
  const failed = document.createEvent('Event');
  failed.initEvent('error');
  root.querySelector('.img-side img')?.dispatchEvent(failed);
  assert.deepEqual(pictures(), ['Image not shown: too large or not readable.', PNG]);
});

test('image diff: never runs or loads anything from an SVG file', () => {
  const hostile = svgUrl('<script>globalThis.ran = true</script><image href="https://example.com/x.png"/>');
  pictured({ file: 'i.svg', diff: BINARY, before: 'https://example.com/i.svg', after: hostile });
  // Only as an image of its own: no element of the SVG is in the page, and no other URL gets through.
  assert.deepEqual(pictures(), ['Image not shown: too large or not readable.', hostile]);
  assert.equal(root.querySelector('.img-diff :is(svg, script, object, iframe, embed)') === null, true);
});

const zoom = () => root.querySelector('dialog.zoom');
const zoomed = () => zoom()?.querySelector('.zoom-media');
const zoomedSrc = () => zoomed()?.querySelector('img')?.getAttribute('src');
const click = (el: Element | null | undefined): void => {
  el?.dispatchEvent(new win.MouseEvent('click', { bubbles: true }) as unknown as Event);
};
const press = (el: Element | null | undefined, key: string): void => {
  el?.dispatchEvent(new win.KeyboardEvent('keydown', { key, bubbles: true }) as unknown as Event);
};
const fence = (body: string) => [' ```mermaid', ' flowchart LR', body, ' ```'];

test('rendered diff: opens a larger view of a clicked diagram', () => {
  rendered([' ```mermaid', ' flowchart LR', '-  A-->Old', '+  A-->New', ' ```']);
  assert.equal(zoom() === null, true);
  click(sides('after')[0]?.querySelector('svg text'));
  assert.equal((zoom() as HTMLDialogElement | null)?.open, true);
  assert.match(zoomed()?.querySelector('svg')?.textContent ?? '', /New/);
  assert.equal(zoomed()?.getAttribute('aria-pressed'), 'false');
  click(zoomed());
  assert.equal(zoomed()?.getAttribute('aria-pressed'), 'true');
  click(zoomed());
  assert.equal(zoomed()?.getAttribute('aria-pressed'), 'false');
});

test('rendered diff: opens a diagram from the keyboard', () => {
  for (const key of ['Enter', ' ']) {
    rendered(fence('+  A-->B'));
    const diagram = sides('after')[0]?.querySelector('svg');
    assert.equal(diagram?.getAttribute('tabindex'), '0');
    assert.equal(diagram?.getAttribute('role'), 'button');
    press(diagram, key);
    assert.equal(zoom() === null, false);
  }
});

test('rendered diff: closes the larger view and keeps the scroll position', () => {
  rendered(fence('+  A-->B'));
  const diagram = sides('after')[0]?.querySelector('svg');
  const closes = [
    () => click(zoom()?.querySelector('.zoom-close')),
    () => press(zoomed(), 'Escape'),
    () => click(zoom()?.querySelector('.zoom-stage')),
    // The margin around the stage.
    () => click(zoom()),
  ];
  for (const close of closes) {
    click(diagram);
    document.documentElement.scrollTop = 120;
    close();
    assert.equal(zoom() === null, true);
    assert.equal(document.documentElement.scrollTop, 120);
    assert.equal(document.activeElement === diagram, true);
  }
});

test('rendered diff: switches the larger view between before and after', () => {
  withImages(['-![one](a.png) ![two](b.png)', '+![one](a.png) ![two](b.png) new'], {
    data: { a: OLD, b: PNG, c: `${PNG}c`, d: `${PNG}d` },
    before: { 'a.png': 'a', 'b.png': 'b' },
    after: { 'a.png': 'c', 'b.png': 'd' },
  });
  click(sides('after')[0]?.querySelectorAll('img')[1]);
  assert.equal(zoomedSrc(), `${PNG}d`);
  press(zoomed(), 'ArrowLeft');
  assert.equal(zoomedSrc(), PNG);
  press(zoomed(), 'ArrowRight');
  assert.equal(zoomedSrc(), `${PNG}d`);
  click(button('Before'));
  assert.equal(zoomedSrc(), PNG);
  assert.equal(button('Before')?.getAttribute('aria-pressed'), 'true');
});

test('rendered diff: offers no switch for a diagram on one side only', () => {
  rendered([' text', ' ', '+```mermaid', '+flowchart LR', '+  A-->B', '+```']);
  click(sides('after')[1]?.querySelector('svg'));
  assert.equal(zoom() === null, false);
  assert.equal(button('Before') === undefined, true);
});

test('rendered diff: offers the swipe mode in the larger view of a diagram with two sides', () => {
  rendered([' ```mermaid', ' flowchart LR', '-  A-->Old', '+  A-->New', ' ```']);
  click(sides('after')[0]?.querySelector('svg text'));
  assert.equal(button('Swipe') === undefined, false);
  button('Swipe')?.click();
  assert.equal(button('Swipe')?.getAttribute('aria-pressed'), 'true');
  const layers = [...(zoom()?.querySelectorAll('.zoom-swipe-layer svg') ?? [])].map((e) => e.textContent);
  assert.equal(layers.length, 2);
  assert.match(layers[0] ?? '', /Old/);
  assert.match(layers[1] ?? '', /New/);
});

test('rendered diff: offers no swipe mode for a diagram on one side only', () => {
  rendered([' text', ' ', '+```mermaid', '+flowchart LR', '+  A-->B', '+```']);
  click(sides('after')[1]?.querySelector('svg'));
  assert.equal(zoom() === null, false);
  assert.equal(button('Swipe') === undefined, true);
});

test('rendered diff: opens a larger view of a clicked image', () => {
  withImages([' ![md](a.png)', '-x', '+y'], {
    data: { new: PNG },
    before: { 'a.png': 'new' },
    after: { 'a.png': 'new' },
  });
  // The paragraph folds nothing, so both sides are drawn.
  click(sides('after')[0]?.querySelector('img'));
  assert.equal(zoomedSrc(), PNG);
});

test('image diff: opens a larger view of a clicked picture', () => {
  pictured({ file: 'p.png', diff: BINARY, before: OLD, after: PNG });
  click(root.querySelector('.img-side.after img'));
  assert.equal(zoomedSrc(), PNG);
  press(zoomed(), 'ArrowLeft');
  assert.equal(zoomedSrc(), OLD);
});

test('image diff: offers the swipe mode in the larger view of an image file with two versions', () => {
  pictured({ file: 'p.png', diff: BINARY, before: OLD, after: PNG });
  click(root.querySelector('.img-side.after img'));
  assert.equal(button('Swipe') === undefined, false);
  button('Swipe')?.click();
  assert.equal(button('Swipe')?.getAttribute('aria-pressed'), 'true');
  const layers = [...(zoom()?.querySelectorAll('.zoom-swipe-layer img') ?? [])].map((e) => e.getAttribute('src'));
  assert.deepEqual(layers, [OLD, PNG]);
});

test('image diff: offers no swipe mode for an image on one side only', () => {
  for (const [before, after] of [
    [undefined, PNG],
    [OLD, undefined],
  ] as const) {
    pictured({ file: 'p.png', diff: BINARY, before, after });
    click(root.querySelector('.img-side img'));
    assert.equal(zoom() === null, false);
    assert.equal(button('Swipe') === undefined, true);
    assert.equal(button('Before') === undefined, true);
    press(zoomed(), 'Escape');
  }
});

const pressed = () => [button('Split'), button('Unified')].map((b) => b?.getAttribute('aria-pressed'));
const stacked = () => root.querySelector('.md-doc, .img-diff')?.classList.contains('stacked');
const switchesLayout = (): void => {
  assert.deepEqual([stacked(), pressed()], [false, ['true', 'false']]);
  button('Unified')?.click();
  assert.deepEqual([stacked(), pressed()], [true, ['false', 'true']]);
  button('Split')?.click();
  assert.deepEqual([stacked(), pressed()], [false, ['true', 'false']]);
};

test('rendered diff: switches between side by side and stacked', () => {
  rendered([' # Title', ' ', '-old text', '+new text']);
  switchesLayout();
});

test('image diff: switches the layout of an SVG file', () => {
  pictured({ file: 'i.svg', diff: diffOf(['-<svg/>', '+<svg />']), before: svgUrl('<rect/>'), after: svgUrl('') });
  button('Rendered')?.click();
  switchesLayout();
});

test('image diff: switches the layout of a binary image', () => {
  pictured({ file: 'p.png', diff: BINARY, before: OLD, after: PNG });
  switchesLayout();
});

test('rendered diff: offers no layout buttons for a one-sided document', () => {
  for (const line of ['+# New', '-# Gone']) {
    rendered([line]);
    assert.deepEqual([button('Split') === undefined, button('Unified') === undefined], [true, true]);
  }
});

test('rendered diff: keeps the opened folds when the layout changes', () => {
  const same = ['p1', 'p2', 'p3', 'p4'].flatMap((p) => [` ${p}`, ' ']);
  rendered([' # H', ' ', ...same, '-old text', '+new text']);
  button('Show all')?.click();
  button('Unified')?.click();
  assert.deepEqual([stacked(), texts(sides('after'))], [true, ['H', 'p1', 'p2', 'p3', 'p4', 'new text']]);
  button('Split')?.click();
});

const mathOf = (side: 'before' | 'after') => sides(side).flatMap((b) => [...b.querySelectorAll('math')]);
const mathSource = (side: 'before' | 'after') => sides(side).flatMap((b) => [...b.querySelectorAll('.md-math-source')]);

test('rendered diff: renders inline and display math', () => {
  rendered(['+Energy $E=mc^2$ here', '+', '+$$', '+\\frac{a}{b}', '+$$', '+', '+$$x^2$$']);
  const [inline, display, oneLine] = mathOf('after');
  assert.deepEqual(
    [
      mathOf('after').length,
      inline?.getAttribute('display'),
      display?.getAttribute('display'),
      oneLine?.getAttribute('display'),
    ],
    [3, null, 'block', 'block'],
  );
  assert.equal(
    texts(sides('after')).some((text) => text?.includes('$')),
    false,
  );
});

test('rendered diff: renders display math in the middle of a paragraph', () => {
  rendered(['+Before $$x^2$$ after']);
  assert.deepEqual(
    [
      mathOf('after').length,
      mathOf('after')[0]?.getAttribute('display'),
      sides('after').length,
      root.querySelectorAll('.md-block.after > p').length,
    ],
    [1, 'block', 1, 1],
  );
  assert.equal(sides('after')[0]?.textContent?.includes('$'), false);
});

test('rendered diff: renders math in a list item and a quote', () => {
  rendered(['+- item $a_1$', '+', '+> quote $b_2$']);
  assert.equal(mathOf('after').length, 2);
});

test('rendered diff: marks changed math blocks', () => {
  rendered(['-$$', '-x^2', '-$$', '+$$', '+x^3', '+$$']);
  const row = root.querySelector('.md-row');
  assert.deepEqual(
    [row?.getAttribute('data-change'), mathOf('before').length, mathOf('after').length],
    ['changed', 1, 1],
  );
  assert.notEqual(mathOf('before')[0]?.textContent, mathOf('after')[0]?.textContent);
});

test('rendered diff: marks a paragraph whose inline math changed', () => {
  rendered([' # H', ' ', '-Energy $E=mc^2$', '+Energy $E=mc^3$']);
  assert.deepEqual(
    [...root.querySelectorAll('.md-row')].map((row) => row.getAttribute('data-change')),
    ['same', 'changed'],
  );
});

test('rendered diff: keeps unchanged math unmarked', () => {
  rendered([' $$', ' x^2', ' $$', ' ', '-old text', '+new text']);
  assert.deepEqual(
    [...root.querySelectorAll('.md-row')].map((row) => row.getAttribute('data-change')),
    ['same', 'changed'],
  );
});

test('rendered diff: does not treat currency dollars as math', () => {
  rendered(['+It costs $5 and then $6 more.', '+', '+Pay \\$a and \\$b.']);
  assert.deepEqual(
    [mathOf('after').length, texts(sides('after'))],
    [0, ['It costs $5 and then $6 more.', 'Pay $a and $b.']],
  );
});

test('rendered diff: leaves a lone dollar and a dollar fence without its closing line as text', () => {
  rendered(['+Only $ one', '+', '+$$', '+never closed']);
  assert.deepEqual(mathOf('after').length, 0);
  assert.equal(texts(sides('after')).join(' ').includes('never closed'), true);
});

test('rendered diff: keeps the math of a fence apart from the code around it', () => {
  rendered(['+```', '+$x$', '+```', '+', '+`$y$`']);
  assert.deepEqual(mathOf('after').length, 0);
});

test('rendered diff: renders text in any language inside math', () => {
  rendered(['+$x = 日本語$ and $\\text{é}$']);
  assert.deepEqual([mathOf('after').length, mathSource('after').length], [2, 0]);
});

test('rendered diff: shows source for invalid math', () => {
  rendered(['+Bad $\\frac{1$ here', '+', '+$$', '+\\frac{1', '+$$']);
  assert.deepEqual(
    [mathOf('after').length, mathSource('after').map((el) => [el.localName, el.textContent])],
    [
      0,
      [
        ['code', '\\frac{1'],
        ['pre', '\\frac{1'],
      ],
    ],
  );
});

test('rendered diff: does not turn math into links, images or scripts', () => {
  rendered(['+$\\href{javascript:alert(1)}{x}$ $\\includegraphics{https://e.test/a.png}$ $\\text{<script>}$']);
  const [block] = sides('after');
  assert.deepEqual(
    ['a, [href]', 'img', 'script', '[onclick], [onerror]'].map((selector) => block?.querySelectorAll(selector).length),
    [0, 0, 0, 0],
  );
});

const anchors = (side: 'before' | 'after') => sides(side).flatMap((b) => [...b.querySelectorAll('a')]);

test('rendered diff: draws links without a target', () => {
  rendered([
    '+[site](https://example.com) [bad](javascript:alert(1)) <https://example.org>',
    '+',
    '+[ref][r] and **[bold](x.md)**',
    '+',
    '+[r]: https://example.net',
  ]);
  const links = anchors('after');
  assert.deepEqual(
    links.map((a) => a.textContent),
    ['site', 'https://example.org', 'ref', 'bold'],
  );
  assert.equal(
    links.some((a) => a.getAttributeNames().some((name) => name !== 'title')),
    false,
  );
  assert.equal(root.querySelector('.md-doc [href], .md-doc [src]') === null, true);
});

test('rendered diff: draws wikilinks as their label', () => {
  rendered([
    '+[[Note]] [[Note|Shown]] [[Note#Head]] [[#Head]] [[Note#Head|Shown2]] [[Note#^abc]]',
    '+',
    '+`[[Code]]` and ![[Embed]]',
    '+',
    ' ```',
    ' [[Fence]]',
    ' ```',
  ]);
  assert.deepEqual(
    anchors('after').map((a) => a.textContent),
    ['Note', 'Shown', 'Note > Head', 'Head', 'Shown2', 'Note'],
  );
  assert.equal(
    anchors('after').some((a) => a.getAttributeNames().some((name) => name !== 'title')),
    false,
  );
  const [, code, fence] = sides('after');
  assert.deepEqual(
    [code?.querySelector('code')?.textContent, code?.textContent?.includes('![[Embed]]'), fence?.textContent?.trim()],
    ['[[Code]]', true, '[[Fence]]'],
  );
});

const boxes = (side: 'before' | 'after') =>
  sides(side).flatMap((b) =>
    [...b.querySelectorAll('input')].map((i) => [
      i.getAttribute('type'),
      i.hasAttribute('checked'),
      i.hasAttribute('disabled'),
    ]),
  );

test('rendered diff: draws task list checkboxes', () => {
  rendered([
    '+- [ ] open',
    '+- [x] done',
    '+- [X] DONE',
    '+1. [x] numbered',
    '+- not [ ] a task',
    '+- [ ]no space',
    '+- [xx] no',
  ]);
  assert.deepEqual(boxes('after'), [
    ['checkbox', false, true],
    ['checkbox', true, true],
    ['checkbox', true, true],
    ['checkbox', true, true],
  ]);
  const text = texts(sides('after')).join(' ');
  assert.equal(text.includes('open') && text.includes('not [ ] a task') && text.includes('[ ]no space'), true);
  assert.equal(text.includes('[x] done') || text.includes('[ ] open'), false);
});

test('rendered diff: marks a block whose checkbox changed', () => {
  rendered([' # T', ' ', ' - a', '-- [ ] b', '+- [x] b', ' ', ' tail']);
  const rows = [...root.querySelectorAll('.md-row')].map((r) => r.getAttribute('data-change'));
  assert.deepEqual(rows, ['same', 'changed', 'same']);
  assert.deepEqual([boxes('before'), boxes('after')], [[['checkbox', false, true]], [['checkbox', true, true]]]);
});

test('rendered diff: still drops anchors and inputs of raw HTML', () => {
  rendered(['+<a href="https://example.com">raw</a> <input type="checkbox" checked>', '+', '+<input type="checkbox">']);
  const doc = root.querySelector('.md-doc');
  assert.equal(doc?.querySelector('a, input') === null, true);
});

const styled = (lines: readonly string[]) => {
  rendered(lines);
  const sheet = document.createElement('style');
  sheet.textContent = RENDERED_CSS;
  root.append(sheet);
  return sheet;
};

test('rendered diff: renders inline code as a code element', () => {
  rendered([' Use `git status` here', '-old text', '+new text']);
  const [code] = sides('after')[0]?.querySelectorAll('code') ?? [];
  assert.deepEqual([code?.textContent, code?.closest('pre') === null], ['git status', true]);
});

test('rendered diff: draws inline code in a monospace font apart from the text', () => {
  const sheet = styled([' Use `git status` here', '-old text', '+new text']);
  const code = sides('after')[0]?.querySelector('code');
  assert.ok(code);
  const style = window.getComputedStyle(code);
  assert.deepEqual([style.fontFamily.includes('monospace'), style.paddingLeft !== ''], [true, true]);
  sheet.remove();
});

test('rendered diff: keeps fenced code out of inline code styling', () => {
  const sheet = styled([' ```', ' let a', ' ```', '-old text', '+new text']);
  const code = sides('after')[0]?.querySelector('pre > code');
  assert.ok(code);
  const style = window.getComputedStyle(code);
  assert.deepEqual([style.paddingLeft, style.borderRadius], ['', '']);
  sheet.remove();
});

// A heading and a changed block around the one under test, so that it stays unfolded and its row is the second.
const markedRows = (target: readonly string[]): (string | null)[] => {
  rendered([' # H', ' ', ...target, ' ', '-old text', '+new text']);
  return [...root.querySelectorAll('.md-row')].map((row) => row.getAttribute('data-change'));
};

test('rendered diff: treats emphasis markers that render the same as unchanged', () => {
  assert.deepEqual(markedRows(['-**a** and *b*', '+__a__ and _b_']), ['same', 'same', 'changed']);
});

test('rendered diff: treats a reflowed paragraph as unchanged', () => {
  assert.deepEqual(markedRows(['-aaa bbb', '-ccc', '+aaa', '+bbb ccc']), ['same', 'same', 'changed']);
});

test('rendered diff: marks a block whose link target alone changed', () => {
  assert.deepEqual(markedRows(['-[site](https://a.example)', '+[site](https://b.example)']), [
    'same',
    'changed',
    'changed',
  ]);
  assert.deepEqual(markedRows(['-[[One|x]]', '+[[Two|x]]']), ['same', 'changed', 'changed']);
});

test('rendered diff: marks a block whose checkbox, math fence or code language changed', () => {
  assert.deepEqual(markedRows(['-- [ ] a', '+- [x] a']), ['same', 'changed', 'changed']);
  assert.deepEqual(markedRows(['-x $a$ y', '+x $$a$$ y']), ['same', 'changed', 'changed']);
  assert.deepEqual(markedRows(['-```js', '-a', '-```', '+```ts', '+a', '+```']), ['same', 'changed', 'changed']);
});

test('rendered diff: shows the target of a changed link', () => {
  rendered([' # H', ' ', '-[site](https://a.example)', '+[site](https://b.example)', ' ', '-old text', '+new text']);
  assert.deepEqual(
    [anchors('before'), anchors('after')].map((links) => links.map((a) => a.getAttribute('title'))),
    [['https://a.example'], ['https://b.example']],
  );
  assert.equal(root.querySelector('.md-doc [href]') === null, true);
});

const marked = (side: 'before' | 'after', selector = '.md-word') =>
  [...sides(side)[0]!.querySelectorAll(selector)].map((m) => m.textContent);

test('rendered diff: highlights the changed words of a paragraph', () => {
  rendered(['-The quick brown fox jumps', '+The quick red fox jumps']);
  assert.deepEqual(marked('before'), ['brown']);
  assert.deepEqual(marked('after'), ['red']);
});

test('rendered diff: highlights changed words in Japanese', () => {
  rendered(['-今日は東京で会議があります', '+今日は大阪で会議があります']);
  assert.deepEqual(marked('before'), ['東京']);
  assert.deepEqual(marked('after'), ['大阪']);
});

test('rendered: a short common word between two changed words is marked with them', () => {
  const [before, after] = ['brown foxes of the forest jump', 'green birds of the meadow sing'];
  rendered([`-Every day ${before} together`, `+Every day ${after} together`]);
  assert.deepEqual([marked('before'), marked('after')], [[before], [after]]);
  tableDiff([`- Every day ${before} together`, '- same'], [`- Every day ${after} together`, '- same']);
  assert.deepEqual([marked('before'), marked('after')], [[before], [after]]);
  tableDiff(oneCell(`Every single day ${before} together`), oneCell(`Every single day ${after} together`));
  assert.deepEqual([marked('before'), marked('after')], [[before], [after]]);
});

test('rendered: joined marks go on through bold text, code and links without moving them', () => {
  const doc = (a: string, b: string, c: string) => `Every day ${a} **of the** ${b} \`and\` [${c}](x.md) together`;
  rendered([`-${doc('brown foxes', 'forest', 'jump')}`, `+${doc('green birds', 'meadow', 'sing')}`]);
  assert.equal(marked('before').join(''), 'brown foxes of the forest and jump');
  assert.equal(marked('after').join(''), 'green birds of the meadow and sing');
  assert.deepEqual(marked('after', 'strong .md-word, code .md-word, a .md-word'), ['of the', 'and', 'sing']);
});

test('rendered diff: highlights the changed cells of a table', () => {
  const table = (cell: string) => [`| a | b |`, `| - | - |`, `| 1 | 2 |`, `| 3 | ${cell} |`];
  rendered([...table('4').map((l) => `-${l}`), ...table('5').map((l) => `+${l}`)]);
  assert.deepEqual(marked('before', '.md-cell-changed'), ['4']);
  assert.deepEqual(marked('after', '.md-cell-changed'), ['5']);
  assert.equal(sides('after')[0]!.querySelectorAll('tr').length, 3);
});

// The render of the worst table, in CPU time relative to a fixed reference run in the same process (measured: 23 idle,
// 27 on a machine twice oversubscribed). Wall time would count the time the process waits for a core.
const RENDER_BUDGET_RATIO = 35;
const cpuMs = (run: () => void): number => {
  const before = process.cpuUsage();
  run();
  const { user, system } = process.cpuUsage(before);
  return (user + system) / 1000;
};
// A table fill of the same kind as the one the word diff does, of a fixed size.
const referenceWork = (): void => {
  const size = 700;
  const width = size + 1;
  const grid = new Int32Array(width * width);
  const left = Array.from({ length: size }, (_, i) => (i * 7919) % 97);
  const right = Array.from({ length: size }, (_, i) => (i * 104729) % 89);
  for (let repeat = 0; repeat < 100; repeat += 1)
    for (let i = size - 1; i >= 0; i -= 1)
      for (let j = size - 1; j >= 0; j -= 1)
        grid[i * width + j] =
          left[i] === right[j]
            ? (grid[(i + 1) * width + j + 1] ?? 0) + 1
            : Math.max(grid[(i + 1) * width + j] ?? 0, grid[i * width + j + 1] ?? 0);
};
const tableDiff = (before: readonly string[], after: readonly string[]): void =>
  rendered([...before.map((l) => `-${l}`), ...after.map((l) => `+${l}`)]);
const oneCell = (cell: string): string[] => ['| a | b |', '| - | - |', `| 1 | ${cell} |`];
// A cell of exactly `length` characters whose last word is `word`.
const padded = (word: string, length: number): string => `${'x'.repeat(length - word.length - 1)} ${word}`;

test('rendered diff: highlights the changed words inside a long table cell', () => {
  tableDiff(
    oneCell('The quick brown fox jumps over the lazy dog'),
    oneCell('The quick red fox jumps over the lazy dog'),
  );
  assert.deepEqual(marked('before'), ['brown']);
  assert.deepEqual(marked('after'), ['red']);
  assert.deepEqual(marked('before', '.md-cell-changed'), ['The quick brown fox jumps over the lazy dog']);
  assert.deepEqual(marked('after', '.md-cell-changed'), ['The quick red fox jumps over the lazy dog']);
});

test('rendered diff: marks a short changed cell as a whole without word marks', () => {
  tableDiff(oneCell('four'), oneCell('five'));
  assert.deepEqual(marked('before', '.md-cell-changed'), ['four']);
  assert.deepEqual([marked('before'), marked('after')], [[], []]);
});

test('rendered diff: marks words in a cell of exactly the minimum length, and not in one char shorter', () => {
  tableDiff(oneCell(padded('old', MIN_CELL_WORDS_LENGTH)), oneCell(padded('new', MIN_CELL_WORDS_LENGTH)));
  assert.deepEqual([marked('before'), marked('after')], [['old'], ['new']]);
  tableDiff(oneCell(padded('old', MIN_CELL_WORDS_LENGTH - 1)), oneCell(padded('new', MIN_CELL_WORDS_LENGTH - 1)));
  assert.deepEqual([marked('before'), marked('after')], [[], []]);
});

test('rendered diff: does not mark words in cells that have no counterpart', () => {
  const long = 'The quick brown fox jumps over the lazy dog';
  tableDiff(['| a |', '| - |', '| same |'], ['| a | b |', '| - | - |', `| same | ${long} |`]);
  assert.deepEqual(marked('after'), []);
  assert.deepEqual(marked('after', '.md-cell-changed'), ['b', long]);
});

test('rendered diff: skips word marks in a table cell over the length limit', () => {
  tableDiff(oneCell(padded('old', MAX_HIGHLIGHT_LENGTH)), oneCell(padded('new', MAX_HIGHLIGHT_LENGTH)));
  assert.deepEqual([marked('before'), marked('after')], [['old'], ['new']]);
  tableDiff(oneCell(padded('old', MAX_HIGHLIGHT_LENGTH + 1)), oneCell(padded('new', MAX_HIGHLIGHT_LENGTH + 1)));
  assert.deepEqual([marked('before'), marked('after')], [[], []]);
  assert.equal(marked('before', '.md-cell-changed').length, 1);
});

test('rendered diff: marks a large table of long cells within the time budget', () => {
  const cell = (seed: string) =>
    Array.from({ length: 700 }, (_, i) => `${seed}${(i * 7919) % 97}`)
      .join(' ')
      .slice(0, MAX_HIGHLIGHT_LENGTH);
  const table = (seed: string) => [
    '| a | b | c |',
    '| - | - | - |',
    ...Array.from({ length: MAX_HIGHLIGHT_ROWS - 1 }, () => `| ${cell(seed)} | ${cell(seed)} | ${cell(seed)} |`),
  ];
  const reference = cpuMs(referenceWork);
  const render = cpuMs(() => tableDiff(table('p'), table('q')));
  assert.equal(marked('after').length > 0, true);
  assert.equal(
    render < RENDER_BUDGET_RATIO * reference,
    true,
    `took ${(render / reference).toFixed(1)}x the reference`,
  );
});

test('rendered diff: skips word highlighting for a very long block', () => {
  const long = 'word '.repeat(500);
  rendered([`-${long}old`, `+${long}new`]);
  assert.deepEqual([marked('before'), marked('after')], [[], []]);
  assert.equal(root.querySelector('.md-row[data-change=changed]') === null, false);
});

test('rendered diff: marks words beside a formula or a diagram but never inside them', () => {
  rendered(['-The value $x+1$ is old', '+The value $x+2$ is new']);
  assert.deepEqual([marked('before'), marked('after')], [['old'], ['new']]);
  assert.equal(root.querySelector('math mark, svg mark') === null, true);
  assert.equal(sides('after')[0]!.querySelector('math') === null, false);
  rendered(['-```mermaid', '-graph TD; A-->B', '-```', '+```mermaid', '+graph TD; A-->C', '+```']);
  assert.equal(root.querySelector('svg mark') === null, true);
  assert.equal(root.querySelector('.md-row[data-change=changed]') === null, false);
});

const LEAF = '.md-leaf-changed';
const leaves = (side: 'before' | 'after') => marked(side, LEAF);

test('rendered diff: highlights the changed leaves of a formula', () => {
  rendered(['-The value $x+1$ is old', '+The value $x+2$ is new'], { mathHighlight: true });
  assert.deepEqual([leaves('before'), leaves('after')], [['1'], ['2']]);
  assert.deepEqual([marked('before'), marked('after')], [['old'], ['new']]);
  assert.equal(root.querySelector('math mark') === null, true);
});

test('rendered diff: highlights a changed leaf inside a nested formula', () => {
  rendered(['-$$\\frac{n(n+1)}{2} + \\sum_{i=1}^{n} i$$', '+$$\\frac{n(n+1)}{3} + \\sum_{i=1}^{n} i$$'], {
    mathHighlight: true,
  });
  assert.deepEqual([leaves('before'), leaves('after')], [['2'], ['3']]);
});

test('rendered diff: does not shift the marks of a formula when a leaf is inserted', () => {
  rendered(['-The sum $a+b+c$ is old', '+The sum $a+x+b+c$ is new'], { mathHighlight: true });
  assert.deepEqual([leaves('before'), leaves('after')], [[], ['+', 'x']]);
});

test('rendered diff: highlights the leaves of a formula when the payload does not say', () => {
  rendered(['-The value $x+1$ is old', '+The value $x+2$ is new']);
  assert.deepEqual([leaves('before'), leaves('after')], [['1'], ['2']]);
});

test('rendered diff: leaves a formula unmarked inside when math highlighting is off', () => {
  rendered(['-The value $x+1$ is old', '+The value $x+2$ is new'], { mathHighlight: false });
  assert.deepEqual([leaves('before'), leaves('after')], [[], []]);
  assert.deepEqual([marked('before'), marked('after')], [['old'], ['new']]);
});

test('rendered diff: skips leaf highlighting for a very long formula', () => {
  const fits = 'x+'.repeat(MAX_HIGHLIGHT_LENGTH / 2 - 10);
  rendered([`-$${fits}1$`, `+$${fits}2$`], { mathHighlight: true });
  assert.deepEqual([leaves('before'), leaves('after')], [['1'], ['2']]);
  const long = 'x+'.repeat(MAX_HIGHLIGHT_LENGTH / 2 + 10);
  rendered([`-$${long}1$`, `+$${long}2$`], { mathHighlight: true });
  assert.deepEqual([leaves('before'), leaves('after')], [[], []]);
  assert.equal(root.querySelector('.md-row[data-change=changed]') === null, false);
});

test('rendered diff: pairs the formulas of a block in order and marks each one', () => {
  rendered(['-Let $a=1$ and $b=2$ hold', '+Let $a=3$ and $b=2$ hold'], { mathHighlight: true });
  assert.deepEqual([leaves('before'), leaves('after')], [['1'], ['3']]);
  rendered(['-Let $a=1$ and $b=2$ hold', '+Let $a=1$ and $b=5$ hold'], { mathHighlight: true });
  assert.deepEqual([leaves('before'), leaves('after')], [['2'], ['5']]);
});

test('rendered diff: highlights the leaves of a formula in a table cell beside the changed cells', () => {
  rendered(
    [
      '-| name | formula |',
      '-| ---- | ------- |',
      '-| first | $x+1$ |',
      '+| name | formula |',
      '+| ---- | ------- |',
      '+| first | $x+2$ |',
    ],
    {
      mathHighlight: true,
    },
  );
  assert.deepEqual([leaves('before'), leaves('after')], [['1'], ['2']]);
  assert.equal(root.querySelector('.md-cell-changed') === null, false);
});

test('rendered diff: highlights a changed text inside a formula', () => {
  rendered(['-The speed $\\text{speed} = d$ is old', '+The speed $\\text{velocity} = d$ is new'], {
    mathHighlight: true,
  });
  assert.deepEqual([leaves('before'), leaves('after')], [['speed'], ['velocity']]);
});

test('rendered diff: marks no leaf of a formula whose structure changed with the same leaves', () => {
  rendered(['-The ratio $\\frac{a}{b}$ is old', '+The ratio $a b$ is new'], { mathHighlight: true });
  assert.deepEqual([leaves('before'), leaves('after')], [[], []]);
  assert.equal(root.querySelector('.md-row[data-change=changed]') === null, false);
});

test('rendered diff: marks no leaf when the two blocks hold different numbers of formulas', () => {
  rendered(['-So $a$ and $b$ differ', '+So $a$ differ'], { mathHighlight: true });
  assert.deepEqual([leaves('before'), leaves('after')], [[], []]);
});

const MARK = { before: '.md-diagram-del', after: '.md-diagram-add' } as const;
const CHANGED = `${MARK.before}, ${MARK.after}`;
const flowchart = (lines: readonly string[]): string[] => ['```mermaid', 'flowchart LR', ...lines, '```'];
const edit = (before: readonly string[], after: readonly string[]): string[] => [
  ...flowchart(before).map((l) => `-${l}`),
  ...flowchart(after).map((l) => `+${l}`),
];
const nodes = (side: 'before' | 'after') => marked(side, `.pele-node${MARK[side]}`);
const edges = (side: 'before' | 'after') =>
  [...sides(side)[0]!.querySelectorAll(`.pele-edge${MARK[side]}`)].map((e) => e.getAttribute('data-id'));
const edgeLabels = (side: 'before' | 'after') => marked(side, `.pele-edge-label${MARK[side]}`);

const partsDrawn = (selector: string): (string | undefined)[] =>
  [...sides('after')[0]!.querySelectorAll(selector)].map((e) => e.getAttribute('data-diagram-part') ?? undefined);

test('rendered diff: every node, edge and edge label of a drawing carries the part it is', () => {
  rendered(edit(['  A -->|yes| B'], ['  A -->|no| B', '  B --> C']), { diagramHighlight: true });
  for (const [selector, part] of [
    ['.pele-node', 'node'],
    ['.pele-edge', 'edge'],
    ['.pele-edge-label', 'edge-label'],
  ] as const) {
    const found = partsDrawn(selector);
    assert.equal(found.length > 0, true);
    assert.deepEqual(new Set(found), new Set([part]));
  }
});

test('rendered diff: the rules of a node, an edge and an edge label select the part, not a class of Pele', () => {
  const rules = DIAGRAM_MARKS_CSS.trim().split('\n');
  for (const part of ['node', 'edge', 'edge-label']) {
    assert.equal(rules.filter((rule) => rule.startsWith(`[data-diagram-part=${part}].md-diagram-`)).length, 2);
  }
  assert.deepEqual(
    rules.filter((rule) => /^\.pele-(node|edge-label)\./.test(rule)),
    [],
  );
});

test('rendered diff: highlights a changed node of a flowchart', () => {
  rendered(edit(['  A[Start] --> B[Check]'], ['  A[Begin] --> B[Check]']), { diagramHighlight: true });
  assert.deepEqual([nodes('before'), nodes('after')], [['Start'], ['Begin']]);
  assert.deepEqual([edges('before'), edges('after')], [[], []]);
});

test('rendered diff: highlights added and removed nodes and edges of a flowchart', () => {
  rendered(edit(['  A --> B', '  B --> C'], ['  A --> B', '  B --> D']), { diagramHighlight: true });
  assert.deepEqual([nodes('before'), nodes('after')], [['C'], ['D']]);
  assert.deepEqual([edges('before'), edges('after')], [['L_B_C_0'], ['L_B_D_0']]);
});

test('rendered diff: highlights a changed edge label of a flowchart', () => {
  rendered(edit(['  A -->|go| B'], ['  A -->|run| B']), { diagramHighlight: true });
  assert.deepEqual([nodes('before'), nodes('after')], [[], []]);
  assert.deepEqual([edges('before'), edges('after')], [['L_A_B_0'], ['L_A_B_0']]);
  assert.deepEqual([edgeLabels('before'), edgeLabels('after')], [['go'], ['run']]);
});

test('rendered diff: draws the label of a changed edge over its line', () => {
  rendered(edit(['  A -->|go| B'], ['  A -->|run| B']), { diagramHighlight: true });
  for (const side of ['before', 'after'] as const) {
    const svg = sides(side)[0]!;
    const line = svg.querySelector(`.pele-edge${MARK[side]}`)!;
    const label = svg.querySelector(`.pele-edge-label${MARK[side]}`)!;
    // Later in the document is painted on top, so the label hides the thick line behind its text.
    assert.equal(Boolean(line.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING), true);
  }
});

const LABEL_COLOURS = [
  'color-mix(in srgb, var(--diff-del) 65%, var(--orca-foreground))',
  'color-mix(in srgb, var(--diff-add) 65%, var(--orca-foreground))',
];
const rulesOf = (selector: string): string[] =>
  DIAGRAM_MARKS_CSS.trim()
    .split('\n')
    .filter((rule) => rule.startsWith(selector));

test('rendered diff: colours the text of the label of a changed edge, not its background', () => {
  const fills = rulesOf('[data-diagram-part=edge-label]').map((rule) => /text\s*{\s*fill:([^}]*?)\s*}/.exec(rule)?.[1]);
  // the text takes the side colour mixed toward the foreground, so that it reads on light and on dark
  assert.deepEqual(fills, LABEL_COLOURS);
  // the box behind a label hides the line under it, and keeps the colour it was drawn with
  assert.deepEqual(
    rulesOf('[data-diagram-part=edge-label]').filter((rule) => rule.includes('rect')),
    [],
  );
});

test('rendered diff: keeps the structure of a flowchart it marked', () => {
  const draw = (highlight: boolean) => {
    rendered(edit(['  A[Start] --> B'], ['  A[Begin] --> B']), { diagramHighlight: highlight });
    return [...sides('after')[0]!.querySelectorAll('svg *')].map((e) => `${e.localName}:${e.textContent}`);
  };
  assert.deepEqual(draw(true), draw(false));
});

test('rendered diff: marks other diagram types as a whole block', () => {
  rendered(
    [
      '-```mermaid',
      '-classDiagram',
      '-Animal <|-- Duck',
      '-```',
      '+```mermaid',
      '+classDiagram',
      '+Animal <|-- Fish',
      '+```',
    ],
    { diagramHighlight: true },
  );
  assert.equal(root.querySelector(CHANGED) === null, true);
  assert.equal(root.querySelector('.md-row[data-change=changed]') === null, false);
});

test('rendered diff: treats a graph diagram as a flowchart', () => {
  rendered(
    edit(['  A --> B'], ['  A --> C']).map((l) => l.replace('flowchart LR', 'graph TD')),
    { diagramHighlight: true },
  );
  assert.deepEqual([nodes('before'), nodes('after')], [['B'], ['C']]);
});

test('rendered diff: marks nothing when the two sides are different types of diagram', () => {
  rendered(
    ['-```mermaid', '-flowchart LR', '-A-->B', '-```', '+```mermaid', '+sequenceDiagram', '+A->>B: hi', '+```'],
    { diagramHighlight: true },
  );
  assert.equal(root.querySelector(CHANGED) === null, true);
});

test('rendered diff: skips highlighting for a very large diagram', () => {
  const chain = (last: string) =>
    Array.from({ length: 120 }, (_, i) => `  N${i} --> ${i === 119 ? last : `N${i + 1}`}`);
  rendered(edit(chain('X'), chain('Y')), { diagramHighlight: true });
  assert.equal(root.querySelector(CHANGED) === null, true);
  assert.equal(root.querySelector('.md-row[data-change=changed]') === null, false);
});

test('rendered diff: leaves a diagram unmarked inside when diagram highlighting is off', () => {
  rendered(edit(['  A[Start] --> B'], ['  A[Begin] --> B']), { diagramHighlight: false });
  assert.equal(root.querySelector(CHANGED) === null, true);
  rendered(edit(['  A[Start] --> B'], ['  A[Begin] --> B']));
  assert.equal(root.querySelector(CHANGED) === null, true);
});

test('rendered diff: marks nothing when the two sides hold different numbers of diagrams', () => {
  const item = (lines: readonly string[]): string[] => flowchart(lines).map((l) => `  ${l}`);
  rendered(
    [
      '-- list',
      '-',
      ...item(['  A[Start] --> B']).map((l) => `-${l}`),
      '-',
      ...item(['  C --> D']).map((l) => `-${l}`),
      '+- list',
      '+',
      ...item(['  A[Begin] --> B']).map((l) => `+${l}`),
    ],
    { diagramHighlight: true },
  );
  assert.equal(root.querySelector('.md-row[data-change=changed]') === null, false);
  assert.equal(root.querySelector(CHANGED) === null, true);
});

const openMarked = (): void => {
  rendered(edit(['  A[Start] --> B'], ['  A[Begin] --> B']), { diagramHighlight: true });
  click(sides('after')[0]?.querySelector('svg text'));
};

test('rendered diff: switches the marks of a diagram off in the larger view', () => {
  openMarked();
  assert.equal(button('Marks')?.getAttribute('aria-pressed'), 'true');
  assert.equal(zoom()?.getAttribute('data-marks') === 'off', false);
  click(button('Marks'));
  assert.equal(zoom()?.getAttribute('data-marks'), 'off');
  assert.equal(button('Marks')?.getAttribute('aria-pressed'), 'false');
  click(button('Before'));
  assert.equal(zoom()?.getAttribute('data-marks'), 'off');
  click(button('Marks'));
  assert.equal(zoom()?.getAttribute('data-marks') === null, true);
  assert.equal(button('Marks')?.getAttribute('aria-pressed'), 'true');
});

test('rendered diff: offers no marks button in the larger view of an image', () => {
  withImages([' ![md](a.png)', '-x', '+y'], {
    data: { new: PNG },
    before: { 'a.png': 'new' },
    after: { 'a.png': 'new' },
  });
  click(sides('after')[0]?.querySelector('img'));
  assert.equal(zoom() === null, false);
  assert.equal(button('Marks') === undefined, true);
});

test('rendered diff: offers no marks button for a diagram without marks', () => {
  rendered(edit(['  A[Start] --> B'], ['  A[Begin] --> B']));
  click(sides('after')[0]?.querySelector('svg text'));
  assert.equal(zoom() === null, false);
  assert.equal(button('Marks') === undefined, true);
});

test('rendered diff: leaves the marks in the block when they are off in the larger view', () => {
  openMarked();
  click(button('Marks'));
  assert.equal(sides('after')[0]?.querySelector(`.pele-node${MARK.after}`) === null, false);
  assert.equal(root.querySelector('[data-marks]') === zoom(), true);
  // The marks of the block stay because every rule of them gives way only inside a view with its marks off.
  const rules = DIAGRAM_MARKS_CSS.trim().split('\n');
  assert.equal(rules.length > 0 && rules.every((rule) => rule.includes(':not([data-marks=off] *)')), true);
});

test('rendered diff: keeps the side of a mark in the larger view of a diagram', () => {
  rendered(edit(['  A[Start] --> B'], ['  A[Begin] --> B']), { diagramHighlight: true });
  click(sides('after')[0]?.querySelector('svg text'));
  const inView = (side: 'before' | 'after') =>
    [...(zoomed()?.querySelectorAll(`.pele-node${MARK[side]}`) ?? [])].map((e) => e.textContent);
  assert.deepEqual([inView('after'), inView('before')], [['Begin'], []]);
  click(button('Before'));
  assert.deepEqual([inView('before'), inView('after')], [['Start'], []]);
});

const sequence = (lines: readonly string[]): string[] => ['```mermaid', 'sequenceDiagram', ...lines, '```'];
const editSequence = (before: readonly string[], after: readonly string[]): string[] => [
  ...sequence(before).map((l) => `-${l}`),
  ...sequence(after).map((l) => `+${l}`),
];
const PARTICIPANTS = ['  participant A', '  participant B'];
const ids = (side: 'before' | 'after', selector: string) =>
  [...sides(side)[0]!.querySelectorAll(`${selector}${MARK[side]}`)].map((e) => e.getAttribute('data-id'));
const messageIds = (side: 'before' | 'after') => ids(side, '.pele-edge');

test('rendered diff: highlights only the changed message of a sequence diagram', () => {
  rendered(
    editSequence(
      [...PARTICIPANTS, '  A->>B: one', '  B->>A: two'],
      [...PARTICIPANTS, '  A->>B: one', '  B->>A: second'],
    ),
    { diagramHighlight: true },
  );
  assert.deepEqual([messageIds('before'), messageIds('after')], [['i1'], ['i1']]);
  assert.deepEqual([ids('before', '.pele-edge-label'), ids('after', '.pele-edge-label')], [['i1'], ['i1']]);
  assert.deepEqual([ids('before', '.pele-node'), ids('after', '.pele-node')], [[], []]);
});

test('rendered diff: does not shift the marks of a sequence diagram when a message is inserted', () => {
  rendered(
    editSequence(
      [...PARTICIPANTS, '  A->>B: one', '  B->>A: two', '  A->>B: three'],
      [...PARTICIPANTS, '  A->>B: one', '  A->>B: new', '  B->>A: two', '  A->>B: three'],
    ),
    { diagramHighlight: true },
  );
  assert.deepEqual([messageIds('before'), messageIds('after')], [[], ['i1']]);
});

test('rendered diff: highlights a changed note of a sequence diagram', () => {
  rendered(
    editSequence(
      [...PARTICIPANTS, '  A->>B: hi', '  Note right of B: index scan'],
      [...PARTICIPANTS, '  A->>B: hi', '  Note right of B: seq scan'],
    ),
    { diagramHighlight: true },
  );
  assert.deepEqual([ids('before', '.pele-note'), ids('after', '.pele-note')], [['i1'], ['i1']]);
  assert.deepEqual([messageIds('before'), messageIds('after')], [[], []]);
});

const frameKinds = (side: 'before' | 'after') => marked(side, `.pele-frame-kind${MARK[side]}`);
const frameLabels = (side: 'before' | 'after') => marked(side, `.pele-frame-label${MARK[side]}`);

test('rendered diff: highlights the header of a block of a sequence diagram whose label changed', () => {
  rendered(
    editSequence(
      [...PARTICIPANTS, '  loop retry', '    A->>B: hi', '  end'],
      [...PARTICIPANTS, '  loop again', '    A->>B: hi', '  end'],
    ),
    { diagramHighlight: true },
  );
  assert.deepEqual([frameKinds('before'), frameKinds('after')], [['loop'], ['loop']]);
  assert.deepEqual([frameLabels('before'), frameLabels('after')], [['[retry]'], ['[again]']]);
  assert.deepEqual([messageIds('before'), messageIds('after')], [[], []]);
});

const NESTED = (alt: string, branch: string): string[] => [
  ...PARTICIPANTS,
  '  loop retry',
  `    alt ${alt}`,
  '      A->>B: x',
  `    else ${branch}`,
  '      B->>A: y',
  '    end',
  '  end',
  '  opt audit',
  '    A->>B: log',
  '  end',
];

test('rendered diff: marks the block whose label changed among nested ones, not the block around it', () => {
  rendered(editSequence(NESTED('hit', 'miss'), NESTED('found', 'miss')), { diagramHighlight: true });
  assert.deepEqual([frameKinds('before'), frameKinds('after')], [['alt'], ['alt']]);
  assert.deepEqual([frameLabels('before'), frameLabels('after')], [['[hit]'], ['[found]']]);
});

test('rendered diff: marks the label of the branch of a block that changed, not the header of the block', () => {
  rendered(editSequence(NESTED('hit', 'miss'), NESTED('hit', 'gone')), { diagramHighlight: true });
  assert.deepEqual([frameLabels('before'), frameLabels('after')], [['[miss]'], ['[gone]']]);
  assert.deepEqual([frameKinds('before'), frameKinds('after')], [[], []]);
});

test('rendered diff: marks the header of a block that was added, and the message in it', () => {
  rendered(editSequence([...PARTICIPANTS, '  A->>B: hi'], [...PARTICIPANTS, '  opt audit', '    A->>B: hi', '  end']), {
    diagramHighlight: true,
  });
  assert.deepEqual([frameKinds('before'), frameKinds('after')], [[], ['opt']]);
  assert.deepEqual([frameLabels('before'), frameLabels('after')], [[], ['[audit]']]);
});

test('rendered diff: marks the header of a par, a critical and a break, and the branch of the first two', () => {
  const blocks = (par: string, and: string, option: string, stop: string): string[] => [
    ...PARTICIPANTS,
    `  par ${par}`,
    '    A->>B: x',
    `  and ${and}`,
    '    B->>A: y',
    '  end',
    '  critical C1',
    '    A->>B: z',
    `  option ${option}`,
    '    B->>A: w',
    '  end',
    `  break ${stop}`,
    '    A->>B: q',
    '  end',
  ];
  rendered(editSequence(blocks('P1', 'P2', 'O1', 'stop'), blocks('Q1', 'P2', 'O2', 'halt')), {
    diagramHighlight: true,
  });
  assert.deepEqual(frameKinds('before'), ['par', 'break']);
  assert.deepEqual(frameLabels('before'), ['[P1]', '[O1]', '[stop]']);
  assert.deepEqual(frameLabels('after'), ['[Q1]', '[O2]', '[halt]']);
});

test('rendered diff: does not count a rect as a block, which has no frame drawn', () => {
  const lines = (label: string): string[] => [
    ...PARTICIPANTS,
    '  rect rgb(0, 0, 255)',
    '    A->>B: in the rect',
    '  end',
    `  loop ${label}`,
    '    A->>B: hi',
    '  end',
  ];
  rendered(editSequence(lines('retry'), lines('again')), { diagramHighlight: true });
  assert.deepEqual([frameKinds('before'), frameLabels('before')], [['loop'], ['[retry]']]);
  assert.deepEqual([frameKinds('after'), frameLabels('after')], [['loop'], ['[again]']]);
});

test('rendered diff: marks the tab of a block that got a label, where the side without a label has none to mark', () => {
  const lines = (header: string): string[] => [...PARTICIPANTS, `  ${header}`, '    A->>B: hi', '  end'];
  rendered(editSequence(lines('loop'), lines('loop retry')), { diagramHighlight: true });
  assert.deepEqual([frameKinds('before'), frameLabels('before')], [['loop'], []]);
  assert.deepEqual([frameKinds('after'), frameLabels('after')], [['loop'], ['[retry]']]);
});

test('rendered diff: does not take the label of a branch for the one of a block that has none', () => {
  const lines = (header: string): string[] => [
    ...PARTICIPANTS,
    `  ${header}`,
    '    A->>B: x',
    '  else miss',
    '    B->>A: y',
    '  end',
  ];
  rendered(editSequence(lines('alt'), lines('alt hit')), { diagramHighlight: true });
  assert.deepEqual([frameKinds('before'), frameLabels('before')], [['alt'], []]);
  assert.deepEqual([frameKinds('after'), frameLabels('after')], [['alt'], ['[hit]']]);
});

test('rendered diff: marks the label a branch got, and leaves the block around it alone', () => {
  const lines = (branch: string): string[] => [
    ...PARTICIPANTS,
    '  alt hit',
    '    A->>B: x',
    `  else${branch}`,
    '    B->>A: y',
    '  end',
  ];
  rendered(editSequence(lines(''), lines(' miss')), { diagramHighlight: true });
  assert.deepEqual([frameKinds('after'), frameLabels('after')], [[], ['[miss]']]);
  assert.deepEqual([frameKinds('before'), frameLabels('before')], [[], []]);
});

test('rendered diff: marks the label of the branch that changed among branches with the same label', () => {
  const lines = (last: string): string[] => [
    ...PARTICIPANTS,
    '  alt hit',
    '    A->>B: x',
    '  else same',
    '    B->>A: y',
    `  else ${last}`,
    '    A->>B: z',
    '  end',
  ];
  rendered(editSequence(lines('same'), lines('other')), { diagramHighlight: true });
  const position = (side: 'before' | 'after') =>
    [...sides(side)[0]!.querySelectorAll('.pele-frame-label')].flatMap((label, i) =>
      label.matches(MARK[side]) ? [`${i}:${label.textContent}`] : [],
    );
  // the labels are drawn the branches first, then the one of the block
  assert.deepEqual([position('before'), position('after')], [['1:[same]'], ['1:[other]']]);
});

test('rendered diff: counts autonumber and an activation in the ids of the messages after them', () => {
  const lines = (second: string): string[] => [
    ...PARTICIPANTS,
    '  autonumber',
    '  A->>+B: one',
    `  B-->>-A: ${second}`,
    '  activate A',
    '  A->>B: three',
    '  deactivate A',
  ];
  rendered(editSequence(lines('two'), lines('second')), { diagramHighlight: true });
  // autonumber is `i0`, `A->>+B` takes `i1` and the activation of B `i2`, so the answer comes after them
  assert.deepEqual([messageIds('before'), messageIds('after')], [['i3'], ['i3']]);
  assert.deepEqual(
    [edgeLabels('before')[0]?.includes('two'), edgeLabels('after')[0]?.includes('second')],
    [true, true],
  );
});

test('rendered diff: marks the message inside a block by its position, counting the frame', () => {
  rendered(
    editSequence(
      [...PARTICIPANTS, '  loop retry', '    A->>B: hi', '  end'],
      [...PARTICIPANTS, '  loop retry', '    A->>B: hello', '  end'],
    ),
    { diagramHighlight: true },
  );
  assert.deepEqual([messageIds('before'), messageIds('after')], [['i1'], ['i1']]);
});

test('rendered diff: marks both drawings and the lifeline of an added participant', () => {
  rendered(editSequence([...PARTICIPANTS, '  A->>B: hi'], [...PARTICIPANTS, '  participant C', '  A->>B: hi']), {
    diagramHighlight: true,
  });
  assert.deepEqual(ids('after', '.pele-node'), ['C', 'C']);
  assert.deepEqual(ids('after', '.pele-lifeline'), ['C']);
  assert.deepEqual([ids('before', '.pele-node'), ids('before', '.pele-lifeline')], [[], []]);
});

test('rendered diff: marks the drawings of a participant that was removed on the before side', () => {
  rendered(editSequence([...PARTICIPANTS, '  participant C', '  A->>B: hi'], [...PARTICIPANTS, '  A->>B: hi']), {
    diagramHighlight: true,
  });
  assert.deepEqual([ids('before', '.pele-node'), ids('before', '.pele-lifeline')], [['C', 'C'], ['C']]);
  assert.deepEqual(ids('after', '.pele-node'), []);
});

test('rendered diff: marks a participant that became an actor', () => {
  rendered(editSequence([...PARTICIPANTS, '  A->>B: hi'], ['  actor A', '  participant B', '  A->>B: hi']), {
    diagramHighlight: true,
  });
  assert.deepEqual(
    [ids('before', '.pele-node'), ids('after', '.pele-node')],
    [
      ['A', 'A'],
      ['A', 'A'],
    ],
  );
});

test('rendered diff: keeps the structure of a sequence diagram it marked', () => {
  const draw = (highlight: boolean) => {
    rendered(
      editSequence(
        [...PARTICIPANTS, '  A->>B: one', '  Note over A: n'],
        ['  actor A', ...PARTICIPANTS.slice(1), '  participant C', '  A->>B: two', '  Note over A: m'],
      ),
      { diagramHighlight: highlight },
    );
    return [...sides('after')[0]!.querySelectorAll('svg *')].map((e) => `${e.localName}:${e.textContent}`);
  };
  assert.deepEqual(draw(true), draw(false));
});

test('rendered diff: colours the body of a marked actor figure, the frame of a marked note and the tab of a marked block', () => {
  for (const [cls, colour] of [
    ['md-diagram-del', '--diff-del'],
    ['md-diagram-add', '--diff-add'],
  ] as const) {
    const rule = (target: string) => rulesOf(`.pele-${target}.${cls}`)[0] ?? '';
    // an actor figure is a circle for the head and a path for the rest: the first child alone leaves the body unmarked
    assert.match(rule('actor'), new RegExp(`path\\s*{[^}]*stroke:var\\(${colour}\\)`));
    assert.match(rule('note'), new RegExp(`rect\\s*{[^}]*stroke:var\\(${colour}\\)`));
    assert.match(rule('lifeline'), new RegExp(`stroke:var\\(${colour}\\)`));
    // the tab of a block is a rect drawn right before the text of its kind
    const tab = DIAGRAM_MARKS_CSS.split('\n').find((r) => r.startsWith(`rect:has(+ .pele-frame-kind.${cls})`)) ?? '';
    assert.match(tab, new RegExp(`stroke:var\\(${colour}\\)`));
  }
});

test('rendered diff: colours the text of the labels of a block and of a message like the label of an edge', () => {
  const fills = (selector: string) => rulesOf(selector).map((rule) => /fill:([^}]*?)\s*}/.exec(rule)?.[1]);
  assert.deepEqual(fills('.pele-frame-label'), LABEL_COLOURS);
});

const er = (lines: readonly string[]): string[] => ['```mermaid', 'erDiagram', ...lines, '```'];
const editEr = (before: readonly string[], after: readonly string[]): string[] => [
  ...er(before).map((l) => `-${l}`),
  ...er(after).map((l) => `+${l}`),
];
const entityIds = (side: 'before' | 'after') => ids(side, '.pele-node.pele-entity');
const relationshipPositions = (side: 'before' | 'after') =>
  ids(side, '.pele-edge').map((id) => /_(\d+)$/.exec(id ?? '')?.[1]);
const rowTexts = (side: 'before' | 'after') => marked(side, `.pele-er-attributes text${MARK[side]}`);
const CUSTOMER = ['  CUSTOMER {', '    string name', '    int id PK', '  }'];

test('rendered diff: highlights the changed attribute rows of an entity of an ER diagram, and not its frame', () => {
  rendered(
    editEr(
      ['  CUSTOMER ||--o{ ORDER : places', ...CUSTOMER.slice(0, 3), '    string phone', '  }'],
      ['  CUSTOMER ||--o{ ORDER : places', '  CUSTOMER {', '    text name', '    int id PK', '    string email', '  }'],
    ),
    { diagramHighlight: true },
  );
  // a row is its type, its name and its keys
  assert.deepEqual(
    [rowTexts('before'), rowTexts('after')],
    [
      ['string', 'name', 'string', 'phone'],
      ['text', 'name', 'string', 'email'],
    ],
  );
  assert.deepEqual([entityIds('before'), entityIds('after')], [[], []]);
  assert.deepEqual([relationshipPositions('before'), relationshipPositions('after')], [[], []]);
});

test('rendered diff: marks the key of an attribute row that gained one', () => {
  rendered(editEr(['  A {', '    int id', '  }'], ['  A {', '    int id PK', '  }']), { diagramHighlight: true });
  assert.deepEqual(
    [rowTexts('before'), rowTexts('after')],
    [
      ['int', 'id'],
      ['int', 'id', 'PK'],
    ],
  );
});

test('rendered diff: highlights an added, removed and renamed entity of an ER diagram', () => {
  rendered(
    editEr(
      [
        '  CUSTOMER ||--o{ ORDER : places',
        '  ORDER ||--|{ LINE-ITEM : contains',
        '  LEGACY {',
        '    string code',
        '  }',
      ],
      ['  CUSTOMER ||--o{ ORDER : places', '  ORDER ||--|{ ITEM : contains', '  PRODUCT {', '    string title', '  }'],
    ),
    { diagramHighlight: true },
  );
  assert.deepEqual(
    [entityIds('before'), entityIds('after')],
    [
      ['LINE-ITEM', 'LEGACY'],
      ['ITEM', 'PRODUCT'],
    ],
  );
  // the attributes of an entity that came or went are not rows of their own
  assert.deepEqual([rowTexts('before'), rowTexts('after')], [[], []]);
  // the relationship of a renamed entity changes its end
  assert.deepEqual([relationshipPositions('before'), relationshipPositions('after')], [['1'], ['1']]);
});

test('rendered diff: highlights an added relationship of an ER diagram, its line and its label', () => {
  rendered(editEr(['  A ||--o{ B : has'], ['  A ||--o{ B : has', '  B ||--|{ C : owns']), { diagramHighlight: true });
  assert.deepEqual([relationshipPositions('before'), relationshipPositions('after')], [[], ['1']]);
  assert.deepEqual(
    [ids('before', '.pele-edge-label'), ids('after', '.pele-edge-label').map((id) => id?.slice(-2))],
    [[], ['_1']],
  );
  assert.deepEqual([entityIds('before'), entityIds('after')], [[], ['C']]);
});

test('rendered diff: highlights a relationship of an ER diagram whose cardinality changed', () => {
  rendered(editEr(['  A ||--o{ B : has', '  B ||--o{ C : owns'], ['  A ||--o{ B : has', '  B ||--|{ C : owns']), {
    diagramHighlight: true,
  });
  assert.deepEqual([relationshipPositions('before'), relationshipPositions('after')], [['1'], ['1']]);
  assert.deepEqual([entityIds('before'), entityIds('after')], [[], []]);
});

test('rendered diff: does not shift the marks of an ER diagram when an entity is inserted', () => {
  rendered(
    editEr(
      ['  A ||--o{ B : has', '  B ||--o{ C : owns'],
      ['  X {', '    int id', '  }', '  A ||--o{ B : has', '  B ||--o{ C : owns'],
    ),
    { diagramHighlight: true },
  );
  assert.deepEqual([relationshipPositions('before'), relationshipPositions('after')], [[], []]);
  assert.deepEqual([entityIds('before'), entityIds('after')], [[], ['X']]);
});

test('rendered diff: marks an unreadable ER diagram as a whole block', () => {
  rendered(editEr(['  A ||--o{ B : has'], ['  A ||--o{ : broken']), { diagramHighlight: true });
  assert.equal(root.querySelector(CHANGED) === null, true);
  assert.equal(root.querySelector('.md-row[data-change=changed]') === null, false);
});

test('rendered diff: keeps the structure of an ER diagram it marked', () => {
  const draw = (highlight: boolean) => {
    rendered(
      editEr(['  A ||--o{ B : has', ...CUSTOMER], ['  A ||--|{ C : has', '  CUSTOMER {', '    text name', '  }']),
      { diagramHighlight: highlight },
    );
    return [...sides('after')[0]!.querySelectorAll('svg *')].map((e) => `${e.localName}:${e.textContent}`);
  };
  assert.deepEqual(draw(true), draw(false));
});

test('rendered diff: colours the text of a marked attribute row and the line of a marked relationship, but not its marks', () => {
  for (const [cls, colour] of [
    ['md-diagram-del', '--diff-del'],
    ['md-diagram-add', '--diff-add'],
  ] as const) {
    const row = rulesOf(`.pele-er-attributes text.${cls}`)[0] ?? '';
    assert.match(row, new RegExp(`fill:color-mix\\(in srgb, var\\(${colour}\\) 65%, var\\(--orca-foreground\\)\\)`));
    // the marks of the cardinality are coloured like the line, but not thickened; the circle of an optional end is one of them
    const marker = rulesOf(`.pele-edge.${cls}`).find((rule) => rule.includes('.pele-marker')) ?? '';
    assert.match(marker, new RegExp(`stroke:var\\(${colour}\\)`));
    assert.match(marker, new RegExp(`stroke-width:inherit`));
  }
});

// Folding inside a long table: the units are the body rows, and both sides fold and open together.
const pad2 = (n: number): string => String(n).padStart(2, '0');
const longTable = (count: number, edits: Readonly<Record<number, string>> = {}): string[] => [
  '| name | value |',
  '| - | - |',
  ...Array.from({ length: count }, (_, i) => `| item-${pad2(i + 1)} | ${edits[i + 1] ?? `v${i + 1}`} |`),
];
const shownRows = (side: 'before' | 'after'): (string | undefined)[] =>
  [...sides(side)[0]!.querySelectorAll('tbody tr:not([hidden]):not(.md-fold-row)')].map((tr) =>
    tr.firstElementChild?.textContent?.trim(),
  );
const foldBars = (side: 'before' | 'after'): Element[] => [...sides(side)[0]!.querySelectorAll('tr.md-fold-row')];
const pressIn = (side: 'before' | 'after', bar: number, action: string): void => {
  const target = foldBars(side)[bar]?.querySelector<HTMLElement>(`[data-action=${action}]`);
  assert.ok(target, `no ${action} button in bar ${bar}`);
  target.click();
};
const names = (from: number, to: number): string[] =>
  Array.from({ length: to - from + 1 }, (_, i) => `item-${pad2(from + i)}`);

test('rendered diff: folds the unchanged rows of a long table around a change', () => {
  tableDiff(longTable(24), longTable(24, { 12: 'changed' }));
  const expected = names(12 - FOLD_CONTEXT, 12 + FOLD_CONTEXT);
  assert.deepEqual(shownRows('before'), expected);
  assert.deepEqual(shownRows('after'), expected);
  assert.equal(foldBars('after').length, 2);
});

test('rendered diff: keeps the header row of a folded table', () => {
  tableDiff(longTable(24), longTable(24, { 12: 'changed' }));
  assert.equal(sides('after')[0]!.querySelector('thead tr')?.hasAttribute('hidden'), false);
});

test('rendered diff: does not fold a table shorter than the minimum', () => {
  tableDiff(longTable(MIN_FOLD_UNITS - 1), longTable(MIN_FOLD_UNITS - 1, { 5: 'changed' }));
  assert.equal(foldBars('after').length, 0);
  assert.equal(shownRows('after').length, MIN_FOLD_UNITS - 1);
});

test('rendered diff: folds a table that has exactly the minimum number of rows', () => {
  tableDiff(longTable(MIN_FOLD_UNITS), longTable(MIN_FOLD_UNITS, { 1: 'changed' }));
  assert.ok(foldBars('after').length > 0);
});

test('rendered diff: opens a folded run by a few rows from the side near the change', () => {
  tableDiff(longTable(40), longTable(40, { 20: 'changed' }));
  pressIn('after', 0, 'up');
  const expected = names(20 - FOLD_CONTEXT - FOLD_STEP, 20 + FOLD_CONTEXT);
  assert.deepEqual(shownRows('after'), expected);
  assert.deepEqual(shownRows('before'), expected);
});

test('rendered diff: opens the rows below a change from the side near the change', () => {
  tableDiff(longTable(40), longTable(40, { 20: 'changed' }));
  pressIn('before', 1, 'down');
  const expected = names(20 - FOLD_CONTEXT, 20 + FOLD_CONTEXT + FOLD_STEP);
  assert.deepEqual(shownRows('after'), expected);
  assert.deepEqual(shownRows('before'), expected);
});

test('rendered diff: opens a whole folded run', () => {
  tableDiff(longTable(40), longTable(40, { 20: 'changed' }));
  pressIn('after', 0, 'all');
  assert.deepEqual(shownRows('after'), names(1, 20 + FOLD_CONTEXT));
  assert.equal(sides('after')[0]!.querySelectorAll('tr.md-fold-row [data-action=all]').length, 1);
});

test('rendered diff: offers only "all" for a run that a step would not leave long enough', () => {
  const count = 12 + FOLD_CONTEXT + (FOLD_STEP + MIN_FOLD_RUN - 1);
  tableDiff(longTable(count), longTable(count, { 12: 'changed' }));
  const tail = foldBars('after')[1]!;
  assert.deepEqual(
    [...tail.querySelectorAll('button')].map((b) => b.getAttribute('data-action')),
    ['all'],
  );
});

test('rendered diff: offers a step in the direction of the change only', () => {
  tableDiff(longTable(40), longTable(40, { 20: 'changed' }));
  const actions = (bar: number) =>
    [...foldBars('after')[bar]!.querySelectorAll('button')].map((b) => b.getAttribute('data-action'));
  assert.deepEqual(actions(0), ['up', 'all']);
  assert.deepEqual(actions(1), ['down', 'all']);
});

test('rendered diff: folds an opened run again', () => {
  tableDiff(longTable(40), longTable(40, { 20: 'changed' }));
  const first = shownRows('after');
  pressIn('after', 0, 'up');
  const again = sides('after')[0]!.querySelector<HTMLElement>('[data-action=again]');
  assert.ok(again);
  again.click();
  assert.deepEqual(shownRows('after'), first);
  assert.deepEqual(shownRows('before'), first);
});

const blockButton = (side: 'before' | 'after', action: string): HTMLElement | null =>
  sides(side)[0]!.querySelector<HTMLElement>(`:scope > .md-fold-tools [data-action=${action}]`);
const blockActions = (side: 'before' | 'after'): (string | null)[] =>
  [...sides(side)[0]!.querySelectorAll(':scope > .md-fold-tools button')].map((b) => b.getAttribute('data-action'));

test('rendered diff: opens and folds a whole block with one button on each side', () => {
  tableDiff(longTable(40), longTable(40, { 20: 'changed' }));
  const first = shownRows('after');
  assert.deepEqual([blockActions('before'), blockActions('after')], [['open-block'], ['open-block']]);
  blockButton('after', 'open-block')!.click();
  assert.equal(shownRows('after').length, 40);
  assert.equal(shownRows('before').length, 40);
  assert.deepEqual([blockActions('before'), blockActions('after')], [['fold-block'], ['fold-block']]);
  blockButton('after', 'fold-block')!.click();
  assert.deepEqual(shownRows('after'), first);
  assert.deepEqual(shownRows('before'), first);
});

test('rendered diff: the block button of the before side works like that of the after side', () => {
  tableDiff(longTable(40), longTable(40, { 20: 'changed' }));
  const first = shownRows('after');
  blockButton('before', 'open-block')!.click();
  assert.equal(shownRows('after').length, 40);
  blockButton('before', 'fold-block')!.click();
  assert.deepEqual(shownRows('after'), first);
});

test('rendered diff: the block button offers to open while any fold remains, and to fold once all are open', () => {
  tableDiff(longTable(40), longTable(40, { 20: 'changed' }));
  pressIn('after', 0, 'all');
  assert.deepEqual(blockActions('after'), ['open-block']);
  pressIn('after', 1, 'all');
  assert.deepEqual([blockActions('before'), blockActions('after')], [['fold-block'], ['fold-block']]);
});

test('rendered diff: the bar of a folded run shows its count, and says it in words for a screen reader', () => {
  tableDiff(longTable(40), longTable(40, { 20: 'changed' }));
  const bar = foldBars('after')[0]!;
  assert.equal(bar.querySelector('.md-fold-count')?.textContent, String(20 - FOLD_CONTEXT - 1));
  assert.match(bar.querySelector('.md-fold-word')?.textContent ?? '', /unchanged/);
  assert.match(bar.querySelector('.md-fold-label')?.getAttribute('aria-label') ?? '', /unchanged/);
});

test('rendered diff: the step buttons carry the step and say it in words', () => {
  tableDiff(longTable(40), longTable(40, { 20: 'changed' }));
  const up = foldBars('after')[0]!.querySelector<HTMLElement>('[data-action=up]')!;
  assert.equal(up.textContent, `↑ ${FOLD_STEP}`);
  assert.match(up.getAttribute('aria-label') ?? '', new RegExp(String(FOLD_STEP)));
});

// The chevron is the icon's last path, `M x y L apex l dx dy`: its apex lies above the start when it points up
const chevronPoints = (button: HTMLElement): 'up' | 'down' => {
  const d = [...button.querySelectorAll('svg path')].at(-1)?.getAttribute('d') ?? '';
  const [startY, apexY] = [...d.matchAll(/-?\d+(?:\.\d+)?/g)]
    .map((m) => Number(m[0]))
    .filter((_, i) => i === 1 || i === 3);
  return apexY! < startY! ? 'up' : 'down';
};

test('rendered diff: the button that folds an opened run back points where the fold line moves', () => {
  tableDiff(longTable(40), longTable(40, { 20: 'changed' }));
  // opened from the lower end: the fold remains above the rows, so folding back moves its line down
  pressIn('after', 0, 'up');
  const downward = sides('after')[0]!.querySelector<HTMLElement>('[data-action=again]')!;
  assert.equal(downward.dataset['toward'], 'down');
  assert.equal(chevronPoints(downward), 'down');
  assert.match(downward.getAttribute('aria-label') ?? '', /down/);
  downward.click();
  // opened from the upper end: the fold remains below the rows, so folding back moves its line up
  pressIn('after', 1, 'down');
  const upward = sides('after')[0]!.querySelector<HTMLElement>('[data-action=again]')!;
  assert.equal(upward.dataset['toward'], 'up');
  assert.equal(chevronPoints(upward), 'up');
  assert.match(upward.getAttribute('aria-label') ?? '', /up/);
});

test('rendered diff: folds nothing, and adds no button, when the setting to fold is off', () => {
  const table = [...longTable(40).map((l) => `-${l}`), ...longTable(40, { 20: 'changed' }).map((l) => `+${l}`)];
  rendered(table, { foldInBlock: false });
  assert.equal(foldBars('after').length, 0);
  assert.equal(shownRows('after').length, 40);
  assert.equal(sides('after')[0]!.querySelectorAll('.md-fold-tools').length, 0);
  const list = [...bulletList(24).map((l) => `-${l}`), ...bulletList(24, { 12: 'item 12 edited' }).map((l) => `+${l}`)];
  rendered(list, { foldInBlock: false });
  assert.equal(itemsShown('after').length, 24);
});

test('rendered diff: folds a table up to the largest size that is compared, header row included, and no larger', () => {
  const bodyRows = MAX_HIGHLIGHT_ROWS - 1;
  tableDiff(longTable(bodyRows), longTable(bodyRows, { 200: 'changed' }));
  assert.ok(foldBars('after').length > 0);
  tableDiff(longTable(bodyRows + 1), longTable(bodyRows + 1, { 200: 'changed' }));
  assert.equal(foldBars('after').length, 0);
  assert.equal(sides('after')[0]!.querySelectorAll('.md-fold-tools').length, 0);
  assert.equal(shownRows('after').length, bodyRows + 1);
});

test('rendered diff: folds the same unchanged rows on both sides when a row was added', () => {
  const before = longTable(30);
  const after = [...longTable(30).slice(0, 2 + 15), '| item-15b | inserted |', ...longTable(30).slice(2 + 15)];
  tableDiff(before, after);
  const [b, a] = [shownRows('before'), shownRows('after')];
  assert.deepEqual(
    a.filter((name) => name !== 'item-15b'),
    b,
  );
  assert.ok(a.includes('item-15b'));
  assert.ok(foldBars('after').length > 0);
  assert.equal(foldBars('before').length, foldBars('after').length);
});

test('rendered diff: does not fold a table whose unchanged rows cannot be paired', () => {
  const widened = longTable(24).map((line, i) =>
    i === 0 ? '| name | value | extra |' : i === 1 ? '| - | - | - |' : `${line} x |`,
  );
  tableDiff(longTable(24), widened);
  assert.equal(foldBars('after').length, 0);
});

test('rendered diff: does not fold a table in which every row changed', () => {
  const edits = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, `new${i}`]));
  tableDiff(longTable(20), longTable(20, edits));
  assert.equal(foldBars('after').length, 0);
});

// Folding inside a long list: the units are the items, and a nested list folds on its own.
type ListSide = 'before' | 'after';
const bulletList = (count: number, edits: Readonly<Record<number, string | null>> = {}): string[] =>
  Array.from(
    { length: count },
    (_, i) => [i + 1, edits[i + 1] === undefined ? `item ${pad2(i + 1)}` : edits[i + 1]] as const,
  )
    .filter(([, text]) => text !== null)
    .map(([, text]) => `- ${text}`);
const listIn = (side: ListSide, nth = 0): Element => sides(side)[0]!.querySelectorAll('ul, ol')[nth]!;
const itemsShown = (side: ListSide, nth = 0): (string | undefined)[] =>
  [...listIn(side, nth).querySelectorAll(':scope > li:not([hidden]):not(.md-fold-row)')].map((li) =>
    li.textContent?.trim(),
  );
const listBars = (side: ListSide, nth = 0): Element[] => [
  ...listIn(side, nth).querySelectorAll(':scope > li.md-fold-row'),
];
const itemNames = (from: number, to: number): string[] =>
  Array.from({ length: to - from + 1 }, (_, i) => `item ${pad2(from + i)}`);

test('rendered diff: folds the unchanged items of a long list around a change', () => {
  tableDiff(bulletList(24), bulletList(24, { 12: 'item 12 edited' }));
  assert.deepEqual(itemsShown('before'), itemNames(10, 14));
  assert.deepEqual(itemsShown('after'), [...itemNames(10, 11), 'item 12 edited', ...itemNames(13, 14)]);
  assert.equal(listBars('after').length, 2);
});

test('rendered diff: does not fold a list shorter than the minimum', () => {
  tableDiff(bulletList(MIN_FOLD_UNITS - 1), bulletList(MIN_FOLD_UNITS - 1, { 5: 'item 5 edited' }));
  assert.equal(listBars('after').length, 0);
});

test('rendered diff: folds the same items on both sides when an item was deleted', () => {
  tableDiff(bulletList(24), bulletList(24, { 12: null }));
  assert.deepEqual(itemsShown('before'), itemNames(10, 14));
  assert.deepEqual(
    itemsShown('after'),
    itemNames(10, 14).filter((name) => name !== 'item 12'),
  );
});

test('rendered diff: opens a few items of a folded list from the side near the change, on both sides', () => {
  tableDiff(bulletList(40), bulletList(40, { 20: 'item 20 edited' }));
  const bar = listBars('after')[0]!;
  bar.querySelector<HTMLElement>('[data-action=up]')!.click();
  assert.deepEqual(itemsShown('before'), itemNames(20 - FOLD_CONTEXT - FOLD_STEP, 20 + FOLD_CONTEXT));
  assert.deepEqual(itemsShown('after'), [
    ...itemNames(20 - FOLD_CONTEXT - FOLD_STEP, 19),
    'item 20 edited',
    ...itemNames(21, 20 + FOLD_CONTEXT),
  ]);
});

test('rendered diff: folds an opened run of list items again', () => {
  tableDiff(bulletList(40), bulletList(40, { 20: 'item 20 edited' }));
  const first = itemsShown('after');
  listBars('after')[0]!.querySelector<HTMLElement>('[data-action=all]')!.click();
  const again = listIn('after').querySelector<HTMLElement>(':scope > li.md-fold-row [data-action=again]');
  assert.ok(again);
  again.click();
  assert.deepEqual(itemsShown('after'), first);
  assert.deepEqual(itemsShown('before').length, first.length);
});

test('rendered diff: keeps the numbers of an ordered list that is folded', () => {
  const numbered = (count: number, edit: number | undefined) =>
    Array.from({ length: count }, (_, i) => `${i + 1}. item ${pad2(i + 1)}${i + 1 === edit ? ' edited' : ''}`);
  tableDiff(numbered(24, undefined), numbered(24, 12));
  const values = [...listIn('after').querySelectorAll(':scope > li:not([hidden]):not(.md-fold-row)')].map((li) =>
    li.getAttribute('value'),
  );
  assert.deepEqual(values, ['10', '11', '12', '13', '14']);
});

const nestedList = (children: number, edit: number | undefined): string[] => [
  '- first',
  '- second',
  ...Array.from({ length: children }, (_, i) => `  - child ${pad2(i + 1)}${i + 1 === edit ? ' edited' : ''}`),
  '- third',
];

test('rendered diff: folds a long nested list around a change inside it', () => {
  tableDiff(nestedList(24, undefined), nestedList(24, 12));
  assert.equal(listBars('after', 0).length, 0);
  const shown = [...listIn('after', 1).querySelectorAll(':scope > li:not([hidden]):not(.md-fold-row)')].map((li) =>
    li.textContent?.trim(),
  );
  assert.deepEqual(shown, ['child 10', 'child 11', 'child 12 edited', 'child 13', 'child 14']);
  assert.equal(listBars('after', 1).length, 2);
});

test('rendered diff: opens only the nested run whose button was pressed', () => {
  tableDiff(nestedList(40, undefined), nestedList(40, 20));
  const before = listBars('after', 1).length;
  listBars('after', 1)[0]!.querySelector<HTMLElement>('[data-action=all]')!.click();
  assert.equal(listBars('after', 1).length, before);
  assert.ok([...listIn('after', 1).querySelectorAll(':scope > li:not([hidden]):not(.md-fold-row)')].length > 5);
});

test('rendered diff: opens and folds the nested runs with the button of the block', () => {
  tableDiff(nestedList(40, undefined), nestedList(40, 20));
  const shown = () => [...listIn('after', 1).querySelectorAll(':scope > li:not([hidden]):not(.md-fold-row)')].length;
  const first = shown();
  blockButton('after', 'open-block')!.click();
  assert.equal(shown(), 40);
  blockButton('after', 'fold-block')!.click();
  assert.equal(shown(), first);
});

test('rendered diff: the block button keeps offering to open while only a nested run is folded', () => {
  const doc = (edit: boolean): string[] => [
    ...bulletList(24).slice(0, 11),
    '- item 12',
    ...Array.from({ length: 30 }, (_, i) => `  - child ${pad2(i + 1)}${edit && i === 14 ? ' edited' : ''}`),
    ...bulletList(24).slice(12),
  ];
  tableDiff(doc(false), doc(true));
  for (const bar of listBars('after', 0)) bar.querySelector<HTMLElement>('[data-action=all]')?.click();
  assert.equal(listBars('after', 0).filter((bar) => bar.querySelector('[data-action=all]') !== null).length, 0);
  assert.ok(listBars('after', 1).some((bar) => bar.querySelector('[data-action=all]') !== null));
  assert.deepEqual(blockActions('after'), ['open-block']);
  blockButton('after', 'open-block')!.click();
  assert.deepEqual(blockActions('after'), ['fold-block']);
});

test('rendered diff: folds a list of exactly the largest size that is compared, and no larger', () => {
  tableDiff(bulletList(MAX_HIGHLIGHT_LENGTH), bulletList(MAX_HIGHLIGHT_LENGTH, { 1000: 'item edited' }));
  assert.ok(listBars('after').length > 0);
  tableDiff(bulletList(MAX_HIGHLIGHT_LENGTH + 1), bulletList(MAX_HIGHLIGHT_LENGTH + 1, { 1000: 'item edited' }));
  assert.equal(listBars('after').length, 0);
  assert.equal(sides('after')[0]!.querySelectorAll('.md-fold-tools').length, 0);
});

test('rendered diff: folds a long list whose changed item gained a nested list that the other side lacks', () => {
  const doc = (nested: boolean): string[] => [
    ...bulletList(24).slice(0, 11),
    '- item 12',
    ...(nested ? Array.from({ length: 30 }, (_, i) => `  - child ${pad2(i + 1)}`) : []),
    ...bulletList(24).slice(12),
  ];
  tableDiff(doc(false), doc(true));
  assert.equal(listBars('after', 0).length, 2);
  assert.equal(listBars('after', 1).length, 0);
  assert.equal(itemsShown('after', 1).length, 30);
});

test('rendered diff: does not fold a nested list shorter than the minimum', () => {
  tableDiff(nestedList(MIN_FOLD_UNITS - 1, undefined), nestedList(MIN_FOLD_UNITS - 1, 3));
  assert.equal(listBars('after', 0).length, 0);
  assert.equal(listBars('after', 1).length, 0);
  assert.equal(itemsShown('after', 1).length, MIN_FOLD_UNITS - 1);
});

test('rendered diff: folds a long list but not the short nested list that holds the change', () => {
  const outer = (edit: boolean) => [
    ...bulletList(24).slice(0, 11),
    '- item 12',
    ...Array.from({ length: MIN_FOLD_UNITS - 1 }, (_, i) => `  - child ${i + 1}${edit && i === 0 ? ' edited' : ''}`),
    ...bulletList(24).slice(12),
  ];
  tableDiff(outer(false), outer(true));
  assert.equal(listBars('after', 0).length, 2);
  assert.equal(listBars('after', 1).length, 0);
  assert.equal(itemsShown('after', 1).length, MIN_FOLD_UNITS - 1);
});

// Unified merges an edited table or list into one block: what is unchanged shows once.
const merged = (): Element | null => root.querySelector('.md-row[data-change=changed] .md-merged');
const mergedRows = (): (string | undefined)[][] =>
  [...(merged()?.querySelectorAll('tbody tr:not([hidden]):not(.md-fold-row)') ?? [])].map((tr) => [
    tr.getAttribute('data-merge') ?? undefined,
    tr.textContent?.replace(/\s+/g, ' ').trim(),
  ]);
const mergedItems = (list: Element | null | undefined): (string | undefined)[][] =>
  [...(list?.querySelectorAll(':scope > li:not([hidden]):not(.md-fold-row)') ?? [])].map((li) => [
    li.getAttribute('data-merge') ?? undefined,
    [...li.childNodes]
      .filter((n) => !(n instanceof Element && /^(ul|ol)$/.test(n.localName)))
      .map((n) => n.textContent)
      .join('')
      .trim(),
  ]);
const unifiedTable = (before: readonly string[], after: readonly string[]): void => {
  tableDiff(before, after);
  button('Unified')?.click();
};
const small = (rows: readonly string[]): string[] => ['| name | value |', '| - | - |', ...rows];

test('rendered unified: merges an edited table into one table with each unchanged row once', () => {
  unifiedTable(small(['| a | 1 |', '| b | 2 |', '| c | 3 |']), small(['| a | 1 |', '| b | 20 |', '| c | 3 |']));
  assert.equal(merged()?.querySelectorAll('table').length, 1);
  assert.deepEqual(
    mergedRows().map(([, text]) => text),
    ['a 1', 'b 2', 'b 20', 'c 3'],
  );
});

test('rendered unified: shows the old row and the new row of a changed row one after the other', () => {
  unifiedTable(small(['| a | 1 |', '| b | 2 |']), small(['| a | 1 |', '| b | 20 |']));
  assert.deepEqual(mergedRows(), [
    ['same', 'a 1'],
    ['del', 'b 2'],
    ['add', 'b 20'],
  ]);
});

test('rendered unified: shows an added row and a removed row once', () => {
  unifiedTable(small(['| a | 1 |', '| b | 2 |']), small(['| a | 1 |', '| b | 2 |', '| c | 3 |']));
  assert.deepEqual(mergedRows(), [
    ['same', 'a 1'],
    ['same', 'b 2'],
    ['add', 'c 3'],
  ]);
  unifiedTable(small(['| a | 1 |', '| b | 2 |', '| c | 3 |']), small(['| a | 1 |', '| c | 3 |']));
  assert.deepEqual(mergedRows(), [
    ['same', 'a 1'],
    ['del', 'b 2'],
    ['same', 'c 3'],
  ]);
});

test('rendered unified: keeps two tables when the header changed', () => {
  unifiedTable(['| name | value |', '| - | - |', '| a | 1 |'], ['| name | amount |', '| - | - |', '| a | 2 |']);
  assert.equal(merged() === null, true);
  assert.equal(sides('before').length + sides('after').length, 2);
});

test('rendered unified: falls back to two tables past the size limit', () => {
  const rows = (edit: string): string[] =>
    small(Array.from({ length: MAX_HIGHLIGHT_ROWS + 1 }, (_, i) => `| r${i} | ${i === 3 ? edit : 'v'} |`));
  unifiedTable(rows('old'), rows('new'));
  assert.equal(merged() === null, true);
});

test('rendered unified: falls back to two tables past the length limit', () => {
  const rows = (edit: string): string[] => small(['| a | 1 |', `| b | ${edit}${'x'.repeat(MAX_MERGE_LENGTH)} |`]);
  unifiedTable(rows('old'), rows('new'));
  assert.equal(merged() === null, true);
  unifiedTable(small(['| a | 1 |', '| b | 2 |']), small(['| a | 1 |', '| b | 20 |']));
  assert.equal(merged() === null, false);
});

test('rendered unified: merges an edited list item by item', () => {
  unifiedTable(['- one', '- two', '- three'], ['- one', '- 2', '- three']);
  assert.deepEqual(mergedItems(merged()?.querySelector('ul')), [
    ['same', 'one'],
    ['del', 'two'],
    ['add', '2'],
    ['same', 'three'],
  ]);
});

test('rendered unified: merges a nested list inside a changed item', () => {
  unifiedTable(
    ['- first', '- second', '  - c1', '  - c2', '- third'],
    ['- first', '- second', '  - c1', '  - c2x', '- third'],
  );
  const top = merged()?.querySelector('ul');
  assert.deepEqual(mergedItems(top), [
    ['same', 'first'],
    ['same', 'second'],
    ['same', 'third'],
  ]);
  assert.deepEqual(mergedItems(top?.querySelector(':scope > li:nth-child(2) > ul')), [
    ['same', 'c1'],
    ['del', 'c2'],
    ['add', 'c2x'],
  ]);
});

test('rendered unified: keeps the numbers of a merged ordered list', () => {
  unifiedTable(['1. a', '2. b', '3. c'], ['1. a', '2. B', '3. c']);
  const values = [...(merged()?.querySelectorAll('ol > li') ?? [])].map((li) => li.getAttribute('value'));
  assert.deepEqual(values, ['1', '2', '2', '3']);
});

test('rendered unified: folds the unchanged rows of a long merged table around a change', () => {
  unifiedTable(longTable(24), longTable(24, { 12: 'changed' }));
  const shown = mergedRows().map(([, text]) => text?.split(' ')[0]);
  assert.deepEqual(shown, [...names(10, 12), ...names(12, 14)]);
  assert.equal(merged()?.querySelectorAll('tr.md-fold-row').length, 2);
});

test('rendered unified: styles the merge only in the stacked layout', () => {
  assert.match(RENDERED_CSS, /\.md-merged \{ display:none \}/);
  assert.match(RENDERED_CSS, /\.md-doc\.stacked \.md-row\.has-merge/);
});

test('rendered unified: gives an old and a new row or item the change band, with its line at the left edge', () => {
  for (const [merge, colour] of [
    ['del', '--diff-del'],
    ['add', '--diff-add'],
  ] as const) {
    assert.match(
      RENDERED_CSS,
      new RegExp(
        `tr\\[data-merge=${merge}\\] > :first-child::before \\{[^}]*box-shadow:inset 3px 0 0 var\\(${colour}\\)`,
      ),
    );
    assert.match(
      RENDERED_CSS,
      new RegExp(`li\\[data-merge=${merge}\\] \\{ box-shadow:inset 3px 0 0 var\\(${colour}\\)`),
    );
  }
});

test('rendered split: still shows the two tables of an edited table', () => {
  tableDiff(small(['| a | 1 |', '| b | 2 |']), small(['| a | 1 |', '| b | 20 |']));
  button('Split')?.click();
  assert.equal(stacked(), false);
  assert.deepEqual(
    [sides('before'), sides('after')].map((s) => s.length),
    [1, 1],
  );
});

test('rendered unified: folds a merged table with several changes', () => {
  unifiedTable(longTable(30), longTable(30, { 3: 'x', 15: 'x', 28: 'x' }));
  const shown = mergedRows().map(([, text]) => text?.split(' ')[0]);
  assert.deepEqual(shown, [
    ...names(1, 3),
    ...names(3, 5),
    ...names(13, 15),
    ...names(15, 17),
    ...names(26, 28),
    ...names(28, 30),
  ]);
  assert.equal(merged()?.querySelectorAll('tr.md-fold-row').length, 2);
});

const mergedBars = (): Element[] => [...(merged()?.querySelectorAll('tr.md-fold-row') ?? [])];
const mergedNames = (): (string | undefined)[] => mergedRows().map(([, text]) => text?.split(' ')[0]);
const pressMerged = (selector: string): void => {
  const target = merged()?.querySelector<HTMLElement>(selector);
  assert.ok(target, `nothing matches ${selector}`);
  target.click();
};

test('rendered unified: keeps two tables when the columns differ', () => {
  unifiedTable(['| a | b |', '| - | - |', '| 1 | 2 |'], ['| a | b | c |', '| - | - | - |', '| 1 | 2 | 3 |']);
  assert.equal(merged() === null, true);
  assert.equal(sides('before').length + sides('after').length, 2);
});

test('rendered unified: shows an item added to a list and an item removed from it once', () => {
  unifiedTable(['- a', '- b'], ['- a', '- b', '- c']);
  assert.deepEqual(mergedItems(merged()?.querySelector('ul')), [
    ['same', 'a'],
    ['same', 'b'],
    ['add', 'c'],
  ]);
  unifiedTable(['- a', '- b', '- c'], ['- a', '- c']);
  assert.deepEqual(mergedItems(merged()?.querySelector('ul')), [
    ['same', 'a'],
    ['del', 'b'],
    ['same', 'c'],
  ]);
});

test('rendered unified: keeps the old and the new item whole when the text of the item itself changed', () => {
  unifiedTable(['- one', '  - x', '- two'], ['- ONE', '  - x', '- two']);
  const top = merged()?.querySelector('ul');
  assert.deepEqual(mergedItems(top), [
    ['del', 'one'],
    ['add', 'ONE'],
    ['same', 'two'],
  ]);
  assert.equal(top?.querySelectorAll(':scope > li[data-merge=del] > ul, :scope > li[data-merge=add] > ul').length, 2);
});

test('rendered unified: numbers a merged ordered list from where it starts', () => {
  unifiedTable(['5. a', '6. b'], ['5. a', '6. B']);
  const values = [...(merged()?.querySelectorAll('ol > li') ?? [])].map((li) => li.getAttribute('value'));
  assert.deepEqual(values, ['5', '6', '6']);
});

test('rendered unified: folds a long nested list around a change inside it', () => {
  unifiedTable(nestedList(24, undefined), nestedList(24, 12));
  const nested = merged()?.querySelector(':scope ul > li:nth-child(2) > ul');
  assert.deepEqual(mergedItems(nested), [
    ['same', 'child 10'],
    ['same', 'child 11'],
    ['del', 'child 12'],
    ['add', 'child 12 edited'],
    ['same', 'child 13'],
    ['same', 'child 14'],
  ]);
  assert.equal(nested?.querySelectorAll(':scope > li.md-fold-row').length, 2);
});

test('rendered unified: opens a folded run of a merged table a few rows at a time', () => {
  unifiedTable(longTable(40), longTable(40, { 20: 'changed' }));
  pressMerged('tr.md-fold-row [data-action=up]');
  assert.deepEqual(mergedNames(), [...names(20 - FOLD_CONTEXT - FOLD_STEP, 20), ...names(20, 20 + FOLD_CONTEXT)]);
});

test('rendered unified: opens and folds a whole merged table with the button of the block', () => {
  unifiedTable(longTable(40), longTable(40, { 20: 'changed' }));
  pressMerged('[data-action=open-block]');
  const folded = (): number => merged()?.querySelectorAll('tr.md-fold-row [data-action=all]').length ?? 0;
  assert.deepEqual(mergedNames(), [...names(1, 20), ...names(20, 40)]);
  assert.equal(folded(), 0);
  pressMerged('[data-action=fold-block]');
  assert.equal(folded(), 2);
  assert.deepEqual(mergedNames(), [...names(18, 20), ...names(20, 22)]);
});

test('rendered unified: keeps a merged table whole, with no fold tools, when the setting to fold is off', () => {
  rendered([...longTable(24).map((l) => `-${l}`), ...longTable(24, { 12: 'changed' }).map((l) => `+${l}`)], {
    foldInBlock: false,
  });
  button('Unified')?.click();
  assert.deepEqual(mergedNames(), [...names(1, 12), ...names(12, 24)]);
  assert.equal(merged()?.querySelector('.md-fold-tools') === null, true);
});

test('rendered unified: keeps the changed words marked in the old and the new row', () => {
  unifiedTable(oneCell(padded('old', MIN_CELL_WORDS_LENGTH)), oneCell(padded('new', MIN_CELL_WORDS_LENGTH)));
  const marks = (merge: string): (string | null)[] =>
    [...(merged()?.querySelectorAll(`tr[data-merge=${merge}] mark.md-word`) ?? [])].map((m) => m.textContent);
  assert.deepEqual([marks('del'), marks('add')], [['old'], ['new']]);
});

test('rendered unified: merges nothing but a table or a list', () => {
  unifiedTable(['old text'], ['new text']);
  assert.equal(merged() === null, true);
  assert.equal(root.querySelector('.has-merge') === null, true);
  unifiedTable(['> - a', '> - b'], ['> - a', '> - B']);
  assert.equal(root.querySelector('.md-row[data-change=changed]') === null, false);
  assert.equal(merged() === null, true);
});

test('rendered unified: keeps the opened folds of a merged table when the layout changes', () => {
  unifiedTable(longTable(40), longTable(40, { 20: 'changed' }));
  pressMerged('tr.md-fold-row [data-action=all]');
  const before = mergedBars().length;
  button('Split')?.click();
  button('Unified')?.click();
  assert.equal(mergedBars().length, before);
});

// Word marks in a list longer than the limit: the items are compared in pairs, not the list as a whole.
const FILLER = 'lorem ipsum dolor sit amet '.repeat(4);
const tinted = (side: 'before' | 'after') => marked(side, '.md-li-changed').map((text) => text?.trim());
const longList = (edits: Readonly<Record<number, string | null>> = {}): string[] =>
  Array.from(
    { length: 24 },
    (_, i) => [i + 1, edits[i + 1] === undefined ? `item ${pad2(i + 1)} ${FILLER}` : edits[i + 1]] as const,
  )
    .filter(([, text]) => text !== null)
    .map(([, text]) => `- ${text}`);

test('rendered: a changed word in a long list is marked in its own item only', () => {
  assert.ok(longList().join('\n').length > MAX_HIGHLIGHT_LENGTH);
  tableDiff(longList(), longList({ 12: `item 12 ${FILLER.replace('dolor', 'color')}` }));
  assert.deepEqual(marked('before'), ['dolor']);
  assert.deepEqual(marked('after'), ['color']);
  assert.equal(
    [...listIn('after').querySelectorAll(':scope > li')].filter((li) => li.querySelector('.md-word')).length,
    1,
  );
});

test('rendered: an item over the limit is marked whole and the others keep their word marks', () => {
  const huge = (word: string) => `huge ${'word '.repeat(MAX_HIGHLIGHT_LENGTH / 5)}${word}`;
  tableDiff(
    longList({ 3: huge('old'), 12: `item 12 ${FILLER}` }),
    longList({ 3: huge('new'), 12: `item 12 ${FILLER.replace('dolor', 'color')}` }),
  );
  assert.deepEqual(marked('before'), ['dolor']);
  assert.deepEqual(marked('after'), ['color']);
  assert.deepEqual(tinted('before'), [`${huge('old')}`]);
  assert.deepEqual(tinted('after'), [`${huge('new')}`]);
});

test('rendered: an added or removed list item is marked whole', () => {
  tableDiff(longList(), [...longList({ 5: null }), '- extra item']);
  assert.deepEqual(marked('before'), [`item 05 ${FILLER}`.trim()]);
  assert.deepEqual(marked('after'), ['extra item']);
});

test('rendered: a word changed in a nested list item is marked', () => {
  const nested = (word: string) => [
    ...longList().slice(0, 11),
    '- parent',
    `  - child ${word} here`,
    ...longList().slice(12),
  ];
  tableDiff(nested('old'), nested('new'));
  assert.deepEqual(marked('before'), ['old']);
  assert.deepEqual(marked('after'), ['new']);
});

const editedItems = (edits: Readonly<Record<number, string>>): string[] => longList(edits);

test('rendered: two changed items far apart are each marked in their own item', () => {
  const edit = (a: string, b: string) => ({ 4: `item 04 ${a} ${FILLER}`, 20: `item 20 ${b} ${FILLER}` });
  tableDiff(editedItems(edit('red', 'north')), editedItems(edit('blue', 'south')));
  assert.deepEqual(marked('before'), ['red', 'north']);
  assert.deepEqual(marked('after'), ['blue', 'south']);
});

test('rendered: an inserted item does not shift the word marks of an edited item after it', () => {
  const before = longList();
  const after = [...before.slice(0, 5), '- inserted item', ...before.slice(5)];
  after[16] = `- item 16 ${FILLER.replace('sit', 'stand')}`;
  tableDiff(before, after);
  assert.deepEqual(marked('before'), ['sit']);
  assert.deepEqual(marked('after'), ['inserted item', 'stand']);
});

test('rendered: a changed word in an ordered list is marked in its own item', () => {
  const numbered = (word: string) =>
    longList({ 7: `item 07 ${word} ${FILLER}` }).map((l, i) => `${i + 1}. ${l.slice(2)}`);
  tableDiff(numbered('red'), numbered('blue'));
  assert.equal(listIn('after').localName, 'ol');
  assert.deepEqual([marked('before'), marked('after')], [['red'], ['blue']]);
});

test('rendered: a changed word in a loose list is marked in its own item', () => {
  const loose = (word: string) => longList({ 7: `item 07 ${word} ${FILLER}` }).flatMap((l) => [l, '']);
  tableDiff(loose('red'), loose('blue'));
  assert.deepEqual([marked('before'), marked('after')], [['red'], ['blue']]);
});

test('rendered: a removed item with inline markup is marked whole across its text pieces', () => {
  const item = '- **bold** and [link](https://a.example) tail';
  tableDiff([...longList().slice(0, 3), item, ...longList().slice(3)], longList());
  assert.equal(marked('before').join(''), 'bold and link tail');
  assert.deepEqual(marked('after'), []);
});

test('rendered: marking a removed item whole leaves out the list nested in it', () => {
  tableDiff([...longList().slice(0, 3), '- parent', '  - child', ...longList().slice(3)], longList());
  // The line breaks of the markup around the nested list sit in their own text nodes.
  assert.deepEqual(
    marked('before').flatMap((m) => (m?.trim() ? [m.trim()] : [])),
    ['parent'],
  );
});

test('rendered: compares only the own words of an item when a nested list is on one side only', () => {
  const rest = longList().slice(1);
  tableDiff(['- parent red', '  - child', ...rest], ['- parent blue', ...rest]);
  assert.deepEqual([marked('before'), marked('after')], [['red', 'child'], ['blue']]);
});

const EDITED = `- item 12 ${FILLER.replace('dolor', 'color')}`;

test('rendered: an item inserted right before an edited one does not take its pair', () => {
  const list = longList();
  tableDiff(list, [...list.slice(0, 11), '- brand new thing', EDITED, ...list.slice(12)]);
  assert.deepEqual([marked('before'), marked('after')], [['dolor'], ['brand new thing', 'color']]);
});

test('rendered: an item removed right before an edited one does not take its pair', () => {
  const list = longList({ 11: 'something else' });
  tableDiff(list, [...list.slice(0, 10), EDITED, ...list.slice(12)]);
  assert.deepEqual([marked('before'), marked('after')], [['something else', 'dolor'], ['color']]);
});

const linkAndBox = (link: string, box: string, word = 'same'): string[] =>
  longList({ 4: `item 04 ${word}`, 15: `see [doc](${link})`, 16: `[${box}] task` });

test('rendered: an item whose link target or checkbox alone changed is marked', () => {
  tableDiff(linkAndBox('a.md', ' '), linkAndBox('b.md', 'x'));
  assert.deepEqual(
    [tinted('before'), tinted('after')],
    [
      ['see doc', 'task'],
      ['see doc', 'task'],
    ],
  );
  assert.deepEqual([marked('before'), marked('after')], [[], []]);
});

test('rendered diff: does not fold an item whose link target or checkbox alone changed', () => {
  tableDiff(linkAndBox('a.md', ' ', 'red'), linkAndBox('b.md', 'x', 'blue'));
  const shown = itemsShown('after').map((text) => text?.trim());
  assert.ok(shown.includes('see doc'));
  assert.ok(shown.includes('task'));
});

test('rendered: a link target changed in an item is marked beside a word changed in its nested list', () => {
  const doc = (link: string, word: string) => [`- see [doc](${link})`, `  - child ${word}`, '- last'];
  tableDiff(doc('a.md', 'red'), doc('b.md', 'blue'));
  assert.equal(tinted('after').length, 1);
  assert.deepEqual([marked('before'), marked('after')], [['red'], ['blue']]);
});

test('rendered: a nested list on one side only is marked', () => {
  const rest = longList().slice(1);
  tableDiff(['- parent', ...rest], ['- parent', '  - child one', '  - child two', ...rest]);
  assert.deepEqual([marked('before'), marked('after')], [[], ['child one', 'child two']]);
  tableDiff(['- parent', '  - child one', ...rest], ['- parent', ...rest]);
  assert.deepEqual([marked('before'), marked('after')], [['child one'], []]);
});

test('rendered: an item written differently, loosened or renumbered is not a change', () => {
  tableDiff(['- **bold** one', '- two', '- red'], ['- __bold__ one', '', '- two', '', '- blue']);
  assert.deepEqual([marked('before'), marked('after')], [['red'], ['blue']]);
  assert.deepEqual([tinted('before'), tinted('after')], [[], []]);
  tableDiff(['1. one', '2. two', '3. red'], ['1. zero', '2. one', '3. two', '4. blue']);
  assert.deepEqual([tinted('before'), tinted('after')], [[], []]);
  tableDiff(['1. one', '1. two'], ['1. one', '2. two']);
  assert.equal(root.querySelectorAll('.md-row[data-change=changed]').length, 0);
});

test('rendered unified: shows an item twice when its link target changed beside its nested list', () => {
  const doc = (link: string, word: string) => [`- see [doc](${link})`, `  - child ${word}`, '- last'];
  tableDiff(doc('a.md', 'red'), doc('b.md', 'blue'));
  const kinds = [...(merged()?.querySelector('ul')?.children ?? [])].map((li) => li.getAttribute('data-merge'));
  assert.deepEqual(kinds, ['del', 'add', 'same']);
});

// The change band of Split: what each side marks with it, by the text of the rows or items, and whether the block as a whole has it.
const banded = (side: 'before' | 'after', root_: Element | undefined = sides(side)[0]): (string | undefined)[] =>
  [...(root_?.querySelectorAll('[data-band]') ?? [])].map((el) =>
    [...el.childNodes]
      .filter((n) => !(n instanceof Element && /^(ul|ol)$/.test(n.localName)))
      .map((n) => n.textContent)
      .join('')
      .replace(/\s+/g, ' ')
      .trim(),
  );
const wholeBand = (side: 'before' | 'after'): boolean => !sides(side)[0]!.classList.contains('md-banded');

test('rendered split: marks only the changed row of an edited table', () => {
  tableDiff(small(['| a | 1 |', '| b | 2 |', '| c | 3 |']), small(['| a | 1 |', '| b | 20 |', '| c | 3 |']));
  assert.deepEqual([banded('before'), banded('after')], [['b 2'], ['b 20']]);
  assert.deepEqual([wholeBand('before'), wholeBand('after')], [false, false]);
});

test('rendered split: marks an added row on the after side and a removed row on the before side only', () => {
  tableDiff(small(['| a | 1 |', '| b | 2 |']), small(['| a | 1 |', '| c | 3 |', '| d | 4 |']));
  assert.deepEqual(banded('before'), ['b 2']);
  assert.deepEqual(banded('after'), ['c 3', 'd 4']);
  assert.deepEqual(
    [...sides('before')[0]!.querySelectorAll('tbody tr')].map((tr) => tr.textContent?.replace(/\s+/g, ' ').trim()),
    ['a 1', 'b 2'],
  );
  tableDiff(small(['| a | 1 |', '| b | 2 |']), small(['| a | 1 |']));
  assert.deepEqual([banded('before'), banded('after')], [['b 2'], []]);
});

test('rendered split: marks the header row of a table whose header changed', () => {
  tableDiff(['| name | value |', '| - | - |', '| a | 1 |'], ['| name | amount |', '| - | - |', '| a | 1 |']);
  assert.deepEqual([banded('before'), banded('after')], [['name value'], ['name amount']]);
});

test('rendered split: marks only the changed items of an edited list', () => {
  tableDiff(['- one', '- two', '- three'], ['- one', '- 2', '- three', '- four']);
  assert.deepEqual([banded('before'), banded('after')], [['two'], ['2', 'four']]);
  assert.deepEqual([wholeBand('before'), wholeBand('after')], [false, false]);
});

test('rendered split: marks a changed item of a nested list', () => {
  tableDiff(
    ['- first', '- second', '  - c1', '  - c2', '- third'],
    ['- first', '- second', '  - c1', '  - c2x', '- third'],
  );
  assert.deepEqual([banded('before'), banded('after')], [['c2'], ['c2x']]);
});

test('rendered split: marks an item whose own text changed as a whole, nested items with it', () => {
  tableDiff(
    ['- first', '- second', '  - c1', '  - c2', '- third'],
    ['- first', '- second renamed', '  - c1', '  - c2x', '- third'],
  );
  assert.deepEqual([banded('before'), banded('after')], [['second'], ['second renamed']]);
  assert.equal(root.querySelector('li li[data-band]') === null, true);
});

test('rendered split: marks a removed item on the before side only', () => {
  tableDiff(['- one', '- two', '- three'], ['- one', '- three']);
  assert.deepEqual([banded('before'), banded('after')], [['two'], []]);
});

test('rendered split: marks only the changed step of an ordered list', () => {
  tableDiff(['1. a', '2. b', '3. c'], ['1. a', '2. bb', '3. c']);
  assert.deepEqual([banded('before'), banded('after')], [['b'], ['bb']]);
});

test('rendered unified: keeps the bands of Split out of the merged drawing', () => {
  unifiedTable(small(['| a | 1 |', '| b | 2 |']), small(['| a | 1 |', '| b | 20 |']));
  assert.equal(merged()?.querySelector('[data-band]') === null, true);
  assert.equal(merged()?.querySelector('[data-merge=del]') === null, false);
});

test('rendered split: still marks a whole changed paragraph', () => {
  rendered(['-old text', '+new text']);
  assert.deepEqual([wholeBand('before'), wholeBand('after')], [true, true]);
  assert.equal(root.querySelector('[data-band]') === null, true);
});

test('rendered split: marks the whole table past the size limit', () => {
  const rows = (edit: string): string[] =>
    small(Array.from({ length: MAX_HIGHLIGHT_ROWS + 1 }, (_, i) => `| r${i} | ${i === 3 ? edit : 'v'} |`));
  tableDiff(rows('old'), rows('new'));
  assert.deepEqual([wholeBand('before'), wholeBand('after')], [true, true]);
  assert.equal(root.querySelector('[data-band]') === null, true);
});

test('rendered split: marks the whole table past the length limit', () => {
  const rows = (edit: string): string[] => small(['| a | 1 |', `| b | ${edit}${'x'.repeat(MAX_MERGE_LENGTH)} |`]);
  tableDiff(rows('old'), rows('new'));
  assert.deepEqual([wholeBand('before'), wholeBand('after')], [true, true]);
});

test('rendered split: leaves the folded and the kept unchanged rows without a band', () => {
  tableDiff(longTable(24), longTable(24, { 12: 'changed' }));
  assert.deepEqual(banded('before'), ['item-12 v12']);
  assert.deepEqual(banded('after'), ['item-12 changed']);
  const kept = [...sides('after')[0]!.querySelectorAll('tbody tr:not([hidden]):not(.md-fold-row)')];
  assert.equal(kept.length > 1, true);
  assert.equal(kept.filter((tr) => !tr.hasAttribute('data-band')).length, kept.length - 1);
});

test('rendered split: lets the band of a row reach the edges of the block like the one of Unified', () => {
  for (const [side, colour] of [
    ['del', '--diff-del'],
    ['add', '--diff-add'],
  ] as const) {
    assert.match(
      RENDERED_CSS,
      new RegExp(
        `\\.md-banded tr\\[data-band=${side}\\] > :first-child::before \\{[^}]*box-shadow:inset 3px 0 0 var\\(${colour}\\)`,
      ),
    );
    assert.match(
      RENDERED_CSS,
      new RegExp(`\\.md-banded li\\[data-band=${side}\\] \\{ box-shadow:inset 3px 0 0 var\\(${colour}\\)`),
    );
  }
  assert.match(RENDERED_CSS, /\.md-doc:not\(\.stacked\) \.md-row \.md-block\.md-banded \{/);
  // A box that reaches past the block makes it scroll sideways.
  assert.equal(/:last-child::after/.test(RENDERED_CSS), false);
  assert.match(
    RENDERED_CSS,
    /\.md-banded tr\[data-band=add\] > :last-child \{ outline:2000px solid var\(--diff-add-bg\) \}/,
  );
});
