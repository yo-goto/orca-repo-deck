import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { ReviewThread } from '../../src/protocol/protocol';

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

const { renderDiff } = await import('../../src/dom/diff');
const { renderWithPierre } = await import('../../src/dom/pierre');

const DIFF = [
  'diff --git a/x.ts b/x.ts',
  '--- a/x.ts',
  '+++ b/x.ts',
  '@@ -10,3 +10,3 @@',
  ' ten',
  '-old',
  '+new',
  ' twelve',
].join('\n');

const thread = (id: string, over: Partial<ReviewThread> = {}): ReviewThread => ({
  id,
  path: 'x.ts',
  place: { type: 'lines', side: 'new', line: 11 },
  resolved: false,
  outdated: false,
  comments: [{ author: 'alice', body: `body of ${id}` }],
  omitted: 0,
  ...over,
});

const LEFT = thread('left', { place: { type: 'lines', side: 'old', line: 11 } });
const RIGHT = thread('right');

const mount = (): HTMLElement => {
  const root = document.createElement('div');
  document.body.append(root);
  return root;
};

const settle = () => new Promise((r) => setTimeout(r, 100));
const ids = (el: Element | null | undefined) =>
  [...(el?.querySelectorAll<HTMLElement>('[data-thread]') ?? [])].map((t) => t.dataset['thread']);

test('diff threads: shows each thread under its line on its side', async () => {
  const payload = { title: 't', file: 'x.ts', diff: DIFF, threads: [LEFT, RIGHT] };

  const split = mount();
  renderDiff(split, payload, { mode: 'split' });
  const [row, ...more] = [...split.querySelectorAll('tbody tr.thread')];
  assert.equal(more.length, 1);
  assert.equal(row?.previousElementSibling?.className, 'mod');
  assert.deepEqual(ids(row?.firstElementChild), ['left']);
  assert.deepEqual(ids(more[0]?.lastElementChild), ['right']);

  const unified = mount();
  renderDiff(unified, payload, { mode: 'unified' });
  assert.deepEqual(ids(unified), ['left', 'right']);
  assert.equal(unified.querySelector('tbody tr.thread')?.previousElementSibling?.className, 'add');

  const colored = mount();
  renderWithPierre(colored, { ...payload, layout: 'split' });
  await settle();
  const host = colored.querySelector('diffs-container');
  const slots = [...(host?.children ?? [])].flatMap((el) =>
    ids(el).map((id) => `${id} ${el.getAttribute('slot') ?? ''}`),
  );
  assert.deepEqual([...slots].sort(), ['left annotation-deletions-11', 'right annotation-additions-11']);
});

test('diff threads: lists a thread without a line in the diff at the top', () => {
  const root = mount();
  const away = thread('away', { place: { type: 'lines', side: 'new', line: 99 } });
  renderDiff(root, {
    title: 't',
    file: 'x.ts',
    diff: DIFF,
    threads: [away, thread('file', { place: { type: 'file' } })],
  });
  assert.deepEqual(ids(root.querySelector('.thread-top')), ['away', 'file']);
  assert.equal(root.querySelector('tbody [data-thread]') === null, true);
});

test('diff threads: a thread on an unchanged line of a whole document is not folded away', () => {
  const root = mount();
  const body = Array.from({ length: 30 }, (_, i) => ` line ${i}`).join('\n');
  const diff = `@@ -1,31 +1,31 @@\n${body}\n-old\n+new`;
  renderDiff(root, {
    title: 't',
    file: 'x.md',
    diff,
    threads: [thread('far', { place: { type: 'lines', side: 'new', line: 5 } })],
  });
  assert.deepEqual(ids(root.querySelector('tbody')), ['far']);
});

test('diff threads: a resolved thread opens when pressed', () => {
  const root = mount();
  renderDiff(root, { title: 't', file: 'x.ts', diff: DIFF, threads: [thread('done', { resolved: true })] });
  const box = root.querySelector<HTMLDetailsElement>('[data-thread="done"]');
  assert.equal(box?.open, false);
  assert.ok(box !== null);
  box.querySelector('summary')?.click();
  assert.equal(box.open, true);
});

test('diff threads: opens the thread asked for', async () => {
  const root = mount();
  const threads = [thread('done', { resolved: true })];
  renderWithPierre(root, { title: 't', file: 'x.ts', diff: DIFF, threads, focus: { thread: 'done', at: 1 } });
  await settle();
  assert.equal(root.querySelector<HTMLDetailsElement>('[data-thread="done"]')?.open, true);
});

test('diff threads: a comment body cannot inject markup or load images', () => {
  const root = mount();
  const body =
    '<script>x()</script><img src="https://e.example/a.png" alt="pic"> ![md](https://e.example/b.png) [link](https://e.example) <b onclick="x()">bold</b>';
  renderDiff(root, {
    title: 't',
    file: 'x.ts',
    diff: DIFF,
    threads: [thread('evil', { comments: [{ author: 'a', body }] })],
  });
  const box = root.querySelector('[data-thread="evil"]');
  assert.equal(box?.querySelector('script, img, [onclick], a[href], iframe') === null, true);
  assert.match(box?.textContent ?? '', /pic.*md.*link.*bold/s);
});

test('diff threads: a Mermaid diagram opens and closes its enlarged view', () => {
  const root = mount();
  renderDiff(root, {
    title: 't',
    file: 'x.ts',
    diff: DIFF,
    threads: [thread('diagram', { comments: [{ author: 'a', body: '```mermaid\nflowchart LR\n A-->B\n```' }] })],
  });
  const picture = root.querySelector<SVGElement>('.thread-comment svg');
  assert.ok(picture !== null);
  assert.equal(picture.getAttribute('role'), 'button');
  for (const key of ['click', 'Enter', ' ']) {
    if (key === 'click') picture.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    else picture.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    const dialog = root.querySelector<HTMLDialogElement>('dialog.zoom');
    assert.ok(dialog !== null);
    assert.equal(dialog.open, true);
    assert.ok(dialog.querySelector('.zoom-media svg') !== null);
    assert.equal(dialog.querySelectorAll('.zoom-side').length, 0);
    const media = dialog.querySelector<HTMLButtonElement>('.zoom-media');
    media?.click();
    assert.equal(media?.getAttribute('aria-pressed'), 'true');
    dialog.querySelector<HTMLButtonElement>('.zoom-close')?.click();
    assert.equal(root.querySelector('dialog') === null, true);
  }
});
