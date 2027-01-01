import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { test } from 'vitest';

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

const { disposeDiff, renderWithPierre } = await import('../../src/dom/pierre');
const { renderDiff } = await import('../../src/dom/diff');

const root = document.createElement('div');
document.body.append(root);

const settle = () => new Promise((r) => setTimeout(r, 150));
const show = async (lines: readonly string[]): Promise<void> => {
  renderWithPierre(root, {
    title: 'unstaged',
    file: 'doc.md',
    diff: ['@@ -1 +1 @@', ...lines].join('\n'),
    layout: 'split',
    view: 'rendered',
  });
  await settle();
};
const hosts = () => [...root.querySelectorAll('.md-row diffs-container')];
const shadowText = (): string => hosts()[0]?.shadowRoot?.textContent ?? '';
const pierreMode = () => {
  const type = hosts()[0]?.shadowRoot?.querySelector('pre')?.dataset.diffType;
  return type === 'single' ? 'unified' : type;
};

const EDITED = [' # Doc', ' ', ' ```ts', '-const a = 1;', '+const a = 2;', ' const b = 3;', ' ```'];

test('rendered code diff: an edited code block is one Pierre diff in place of its two sides', async () => {
  await show(EDITED);
  const row = root.querySelector('.md-row.has-fence-diff');
  assert.ok(row);
  assert.equal(hosts().length, 1);
  assert.equal(row.querySelector('.md-block') === null, true);
  assert.equal(shadowText().includes('const a = 2;'), true);
  assert.equal(shadowText().includes('const a = 1;'), true);
});

test('rendered code diff: a code block whose language changed is one Pierre diff, each side in its own language', async () => {
  await show([' # Doc', ' ', '-```python', '-def f(): pass', '-```', '+```ts', '+function f() {}', '+```']);
  assert.equal(hosts().length, 1);
  assert.equal(root.querySelectorAll('.md-block pre').length, 0);
  assert.equal(shadowText().includes('def f(): pass'), true);
  assert.equal(shadowText().includes('function f() {}'), true);
  const sideColored = (type: string): boolean =>
    (hosts()[0]?.shadowRoot?.querySelectorAll(`[data-line-type="${type}"] span[style]`).length ?? 0) > 0;
  assert.equal(sideColored('change-deletion'), true);
  assert.equal(sideColored('change-addition'), true);
});

test('rendered code diff: an added code block is a Pierre diff of all added lines', async () => {
  await show([' # Doc', ' ', '+```ts', '+const a = 1;', '+```']);
  assert.equal(hosts().length, 1);
  assert.equal(shadowText().includes('const a = 1;'), true);
  assert.equal(root.querySelectorAll('.md-block pre').length, 0);
  const types = [...(hosts()[0]?.shadowRoot?.querySelectorAll('[data-line-type]') ?? [])].map((el) =>
    el.getAttribute('data-line-type'),
  );
  assert.deepEqual([...new Set(types)], ['change-addition']);
});

test('rendered code diff: a removed code block is a Pierre diff of all removed lines', async () => {
  await show([' # Doc', ' ', '-```ts', '-const a = 1;', '-```']);
  assert.equal(hosts().length, 1);
  assert.equal(shadowText().includes('const a = 1;'), true);
  const types = [...(hosts()[0]?.shadowRoot?.querySelectorAll('[data-line-type]') ?? [])].map((el) =>
    el.getAttribute('data-line-type'),
  );
  assert.deepEqual([...new Set(types)], ['change-deletion']);
});

test('rendered code diff: an unchanged code block stays a plain block', async () => {
  await show([' ```ts', ' const a = 1;', ' ```', ' ', '-old', '+new']);
  assert.equal(hosts().length, 0);
  assert.equal(root.querySelectorAll('.md-block pre').length > 0, true);
});

// A fence names its language (python, rust, c++), not a file extension: the highlighting must follow the name.
test.each(['python', 'rust', 'typescript', 'c++', 'ts', 'py'])(
  'rendered code diff: a %s fence is highlighted with more than one colour',
  async (lang) => {
    await show([' # Doc', ' ', '+```' + lang, '+const a = 1; // c', '+fn main() { return 1; }', '+```']);
    const styles = new Set(
      [...(hosts()[0]?.shadowRoot?.querySelectorAll('[data-line-type="change-addition"] span[style]') ?? [])].map(
        (el) => el.getAttribute('style'),
      ),
    );
    assert.equal(styles.size > 1, true);
  },
);

const colours = (type: string): number =>
  new Set(
    [...(hosts()[0]?.shadowRoot?.querySelectorAll(`[data-line-type="${type}"] span[style]`) ?? [])].map((el) =>
      el.getAttribute('style'),
    ),
  ).size;

test('rendered code diff: a removed fence is highlighted in its own language', async () => {
  await show([' # Doc', ' ', '-```python', '-def f(x):', '-    return x  # c', '-```']);
  assert.equal(colours('change-deletion') > 1, true);
});

test('rendered code diff: an added fence is drawn in the half of the new version, a removed one in the half of the old', async () => {
  await show([
    ' # Doc',
    ' ',
    '+```ts',
    '+const a = 1;',
    '+```',
    ' ',
    ' # Middle',
    ' ',
    '-```ts',
    '-const b = 2;',
    '-```',
  ]);
  const rows = [...root.querySelectorAll('.md-row')].filter((r) => r.querySelector('diffs-container'));
  const halves = rows.map((r) => [...r.children].map((c) => c.querySelector('diffs-container') !== null));
  assert.deepEqual(halves, [
    [false, true],
    [true, false],
  ]);
  assert.equal(
    rows.every((r) => !r.classList.contains('has-fence-diff')),
    true,
  );
});

test('rendered code diff: a fence of an unknown language is drawn without colours', async () => {
  await show([' # Doc', ' ', '+```zzz', '+const a = 1; // c', '+```']);
  assert.equal(hosts().length, 1);
  assert.equal(shadowText().includes('const a = 1;'), true);
  const styles = new Set(
    [...(hosts()[0]?.shadowRoot?.querySelectorAll('[data-line-type="change-addition"] span[style]') ?? [])].map((el) =>
      el.getAttribute('style'),
    ),
  );
  assert.equal(styles.size <= 1, true);
});

test('rendered code diff: a mermaid fence is still drawn as a diagram', async () => {
  await show([' ```mermaid', ' graph TD', '-A-->B', '+A-->C', ' ```']);
  assert.equal(hosts().length, 0);
  assert.equal(root.querySelectorAll('.md-block svg').length > 0, true);
});

test('rendered code diff: a fence language that is not a plain word is drawn as text', async () => {
  await show([' ```a"><img src=x onerror=1>', '-one', '+two', ' ```']);
  assert.equal(hosts().length, 1);
  assert.equal(shadowText().includes('two'), true);
  assert.equal(root.querySelector('img') === null, true);
});

test('rendered code diff: switching the layout redraws the same element in the other style', async () => {
  await show(EDITED);
  const before = hosts()[0];
  assert.equal(pierreMode(), 'split');
  root.querySelector<HTMLButtonElement>('.dl button[data-mode=unified]')?.click();
  await settle();
  assert.equal(hosts()[0] === before, true);
  assert.equal(pierreMode(), 'unified');
});

test('rendered code diff: the diff is drawn in the style of the mode it opens in', async () => {
  renderWithPierre(root, {
    title: 'unstaged',
    file: 'doc.md',
    diff: ['@@ -1 +1 @@', ...EDITED].join('\n'),
    layout: 'unified',
    view: 'rendered',
  });
  await settle();
  assert.equal(pierreMode(), 'unified');
});

const drawnLines = (host: Element | undefined): number => host?.shadowRoot?.querySelectorAll('[data-line]').length ?? 0;
const modeButton = (mode: string) => root.querySelector<HTMLButtonElement>(`.dl button[data-mode=${mode}]`);

test('rendered code diff: the fence is plain text at first and gets its colours after', async () => {
  renderWithPierre(root, {
    title: 'unstaged',
    file: 'doc.md',
    diff: ['@@ -1 +1 @@', ' # Doc', ' ', '+```ts', '+const a = 1; // c', '+```'].join('\n'),
    layout: 'split',
    view: 'rendered',
  });
  assert.equal(colours('change-addition') <= 1, true);
  assert.equal(shadowText().includes('const a = 1;'), true);
  await settle();
  assert.equal(colours('change-addition') > 1, true);
});

test('rendered code diff: disposing the diff empties its fences', async () => {
  await show(EDITED);
  const host = hosts()[0];
  disposeDiff();
  await settle();
  assert.equal(drawnLines(host), 0);
});

test('rendered code diff: a fence drawn before the diff is disposed is not redrawn by a later layout change', async () => {
  await show(EDITED);
  const host = hosts()[0];
  const button = modeButton('unified');
  disposeDiff();
  button?.click();
  await settle();
  assert.equal(drawnLines(host), 0);
});

test('rendered code diff: the colours of a fence are not drawn when the diff is disposed before they come', async () => {
  renderWithPierre(root, {
    title: 'unstaged',
    file: 'doc.md',
    diff: ['@@ -1 +1 @@', ...EDITED].join('\n'),
    layout: 'split',
    view: 'rendered',
  });
  const host = hosts()[0];
  disposeDiff();
  await settle();
  assert.equal(drawnLines(host), 0);
});

test('rendered code diff: an added fence stays a single column when the layout changes', async () => {
  await show([' # Doc', ' ', '+```ts', '+const a = 1;', '+```']);
  assert.equal(pierreMode(), 'unified');
  modeButton('unified')?.click();
  await settle();
  modeButton('split')?.click();
  await settle();
  assert.equal(pierreMode(), 'unified');
});

test('rendered code diff: the first drawing takes the style the diff opens in', async () => {
  const root2 = document.createElement('div');
  document.body.append(root2);
  renderDiff(
    root2,
    { title: 't', file: 'doc.md', diff: ['@@ -1 +1 @@', ...EDITED].join('\n') },
    { mode: 'unified', view: { current: 'rendered', onView: () => {} } },
  );
  await settle();
  const type = root2.querySelector('diffs-container')?.shadowRoot?.querySelector('pre')?.dataset.diffType;
  assert.equal(type, 'single');
});

test('rendered code diff: a file added as a whole draws its fence alone in its row', async () => {
  await show(['+```ts', '+const a = 1;', '+```']);
  const row = [...root.querySelectorAll('.md-row')].find((r) => r.querySelector('diffs-container'));
  assert.equal(row?.children.length, 1);
});

test.each(['TS', 'Python', 'RUST'])(
  'rendered code diff: a %s fence is highlighted whatever the case of its name',
  async (lang) => {
    await show([' # Doc', ' ', '+```' + lang, '+const a = 1; // c', '+fn main() { return 1; }', '+```']);
    assert.equal(colours('change-addition') > 1, true);
  },
);

test('rendered code diff: an edited indented code block is one Pierre diff', async () => {
  await show([' # Doc', ' ', '-    const a = 1;', '+    const a = 2;']);
  assert.equal(hosts().length, 1);
  assert.equal(shadowText().includes('const a = 2;'), true);
});

test('rendered code diff: a fence inside a list stays a plain block', async () => {
  await show([
    ' # Doc',
    ' ',
    '-- a',
    '-  ```ts',
    '-  const a = 1;',
    '-  ```',
    '+- a',
    '+  ```ts',
    '+  const a = 2;',
    '+  ```',
  ]);
  assert.equal(hosts().length, 0);
  assert.equal(root.querySelectorAll('.md-block.after pre').length > 0, true);
});

test.each(['constructor', 'prototype', '__proto__', 'tostring'])(
  'rendered code diff: a fence named %s is drawn without failing',
  async (lang) => {
    await show([' # Doc', ' ', '+```' + lang, '+const a = 1;', '+```']);
    assert.equal(hosts().length, 1);
    assert.equal(shadowText().includes('const a = 1;'), true);
  },
);
