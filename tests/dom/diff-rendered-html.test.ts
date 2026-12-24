import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { DiffImages, DiffStyles } from '../../src/protocol/protocol';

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

const root = document.createElement('div');
document.body.append(root);

type Shown = {
  readonly truncated?: boolean;
  readonly images?: DiffImages;
  readonly styles?: DiffStyles;
};

/** A full-context diff, one entry per line, each starting with ' ', '-' or '+'. */
const show = (lines: readonly string[], options: Shown = {}): void => {
  const diff = ['@@ -1 +1 @@', ...lines].join('\n');
  renderWithPierre(root, { title: 'unstaged', file: 'page.html', diff, layout: 'split', ...options });
};

const button = (name: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === name);
const rendered = (lines: readonly string[], options: Shown = {}): void => {
  show(lines, options);
  button('Rendered')?.click();
};

const source = (side: 'before' | 'after'): string =>
  root.querySelector(`.html-side.${side} iframe`)?.getAttribute('srcdoc') ?? '';
const page = (side: 'before' | 'after') => new DOMParser().parseFromString(source(side), 'text/html');
const marked = (side: 'before' | 'after') =>
  [...page(side).querySelectorAll('[data-rd-change]')].map((el) => [
    el.localName,
    el.getAttribute('data-rd-change'),
    el.textContent?.trim(),
  ]);
const messages = () => [...root.querySelectorAll('.msg')].map((m) => m.textContent);

test('rendered html diff: offers the toggle and starts rendered', () => {
  show([' <p>a</p>', '-<p>b</p>', '+<p>c</p>']);
  assert.equal(button('Rendered')?.getAttribute('aria-pressed'), 'true');
  assert.equal(root.querySelectorAll('iframe').length, 2);
  button('Text')?.click();
  assert.equal(root.querySelector('iframe') === null, true);
});

test('rendered html diff: shows both pages with the changed elements marked', () => {
  rendered([
    ' <h1>Title</h1>',
    ' <ul>',
    '-<li>old</li>',
    '+<li>new</li>',
    ' <li>kept</li>',
    '+<li>extra</li>',
    ' </ul>',
    '-<p class="a">text</p>',
    '+<p class="b">text</p>',
    '-<hr>',
  ]);
  assert.deepEqual(marked('before'), [
    ['li', 'changed', 'old'],
    ['p', 'changed', 'text'],
    ['hr', 'removed', ''],
  ]);
  assert.deepEqual(marked('after'), [
    ['li', 'changed', 'new'],
    ['li', 'added', 'extra'],
    ['p', 'changed', 'text'],
  ]);
});

test('rendered html diff: does not mark reindented source', () => {
  rendered(['-<div><p>a b</p></div>', '+<div>', '+  <p>a', '+     b</p>', '+</div>']);
  assert.deepEqual([...marked('before'), ...marked('after')], []);
  assert.deepEqual(messages(), ['No differences in the rendered document.']);
});

test('rendered html diff: frames the pages without any sandbox permission', () => {
  rendered(['-<p>a</p>', '+<p>b</p>']);
  for (const frame of root.querySelectorAll('iframe')) assert.equal(frame.getAttribute('sandbox'), '');
  const policy = page('after').querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content');
  assert.equal(policy, "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:");
});

test('rendered html diff: drops scripts, handlers and every address', () => {
  rendered([
    '+<head><base href="https://x.test/"><meta http-equiv="refresh" content="0;url=https://x.test/">',
    '+<link rel="preload" href="https://x.test/p"></head>',
    '+<body onload="steal()" background="https://x.test/bg">',
    '+<script>steal()</script><iframe src="https://x.test/f"></iframe><object data="https://x.test/o"></object>',
    '+<a href="https://x.test/a" onclick="steal()" ping="https://x.test/ping">link</a>',
    '+<form action="https://x.test/form"><button formaction="https://x.test/b">go</button></form>',
    '+<video poster="https://x.test/v" src="https://x.test/v.mp4"></video>',
    '+<svg><a xlink:href="#top"><use href="https://x.test/s.svg#i"></use></a><use href="#local"></use></svg>',
  ]);
  const after = source('after');
  assert.doesNotMatch(after, /x\.test|steal|<script|<iframe|<object|<base|<link|refresh/);
  assert.equal(page('after').querySelector('a')?.textContent, 'link');
  assert.equal(after.includes('href="#local"'), true);
});

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

test('rendered html diff: shows repository images and never loads others', () => {
  const images = { data: { i: PNG }, before: { 'p.png': 'i' }, after: { 'p.png': 'i' } };
  rendered(['-<p>a</p>', '+<p>b</p>', ' <img src="p.png" alt="local"><img src="https://x.test/r.png">'], { images });
  const [local, remote] = [...page('after').querySelectorAll('img')];
  assert.equal(local?.getAttribute('src'), PNG);
  assert.equal(remote?.getAttribute('src'), null);
  assert.equal(remote?.getAttribute('alt'), 'https://x.test/r.png');
});

test('rendered html diff: marks an image whose file alone was replaced', () => {
  const images = { data: {}, before: { 'p.png': 'i' }, after: { 'p.png': 'j' } };
  rendered(['-<p>a</p>', '+<p>a</p>', ' <img src="p.png" alt="p">'], { images });
  assert.deepEqual(marked('after'), [['img', 'changed', '']]);
});

const sheets = (before: string, after: string): DiffStyles => ({
  data: { b: before, a: after },
  before: { 's.css': 'b' },
  after: { 's.css': 'a' },
});
const LINKED = ['-<p>a</p>', '+<p>a</p>', ' <link rel="stylesheet" href="s.css" media="screen">'];

test('rendered html diff: inlines the stylesheets of each version and says when they differ', () => {
  rendered(LINKED, { styles: sheets('p { margin: 1px }', 'p { margin: 2px }') });
  const style = (side: 'before' | 'after') => page(side).querySelector('style[media="screen"]')?.textContent;
  assert.equal(style('before'), 'p { margin: 1px }');
  assert.equal(style('after'), 'p { margin: 2px }');
  assert.deepEqual(messages(), ['The styles of the page differ.']);
});

test('rendered html diff: keeps a stylesheet inside its element', () => {
  rendered(LINKED, { styles: sheets('', '</style><img src="https://x.test/e.png">') });
  assert.equal(page('after').querySelector('img') === null, true);
});

test('rendered html diff: shows one side, unmarked, for added and deleted files', () => {
  rendered(['+<p>new</p>']);
  assert.deepEqual([root.querySelectorAll('iframe').length, marked('after')], [1, []]);
  assert.equal(button('Split') === undefined, true);
  rendered(['-<p>gone</p>']);
  assert.equal(root.querySelector('.html-side.after') === null, true);
});

test('rendered html diff: switches between side by side and stacked', () => {
  rendered(['-<p>a</p>', '+<p>b</p>']);
  button('Unified')?.click();
  assert.equal(root.querySelector('.html-doc')?.classList.contains('stacked'), true);
  button('Split')?.click();
  assert.equal(root.querySelector('.html-doc')?.classList.contains('stacked'), false);
});

test('rendered html diff: explains why a truncated diff cannot be rendered', () => {
  show(['-<p>a</p>', '+<p>b</p>'], { truncated: true });
  assert.equal(button('Rendered')?.disabled, true);
});
