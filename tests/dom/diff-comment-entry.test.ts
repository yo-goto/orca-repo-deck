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

const mount = (): HTMLElement => {
  const root = document.createElement('div');
  document.body.append(root);
  return root;
};

const settle = (ms = 100) => new Promise((r) => setTimeout(r, ms));
const NOTE = 'Lines cannot be selected for a comment in this view of the diff.';

test('diff selection: a table without the colored diff offers no comment entry and gives the reason', async () => {
  const root = mount();
  renderWithPierre(root, { title: 'PR #1', file: 'x.ts', diff: DIFF, reviewable: true, truncated: true });
  await settle();
  assert.equal(root.querySelector('diffs-container') === null, true);
  assert.equal(root.querySelector('table') !== null, true);
  assert.deepEqual(
    [...root.querySelectorAll('.msg')].map((el) => el.textContent).filter((text) => text === NOTE),
    [NOTE],
  );
});

test('diff selection: a diff without a pull request offers no comment entry and says nothing about it', async () => {
  const root = mount();
  renderWithPierre(root, { title: 'main', file: 'x.ts', diff: DIFF, truncated: true });
  await settle();
  assert.equal(root.textContent?.includes(NOTE), false);
});

test('diff selection: the colored diff of a pull request has selectable line numbers and the others do not', async () => {
  // Drawing the next diff cleans up the one before, so each is read as soon as it is drawn.
  const selectable = async (reviewable: boolean): Promise<boolean | undefined> => {
    const root = mount();
    renderWithPierre(root, { title: 't', file: 'x.ts', diff: DIFF, ...(reviewable ? { reviewable } : {}) });
    await settle(300);
    return root
      .querySelector('diffs-container')
      ?.shadowRoot?.querySelector('pre')
      ?.hasAttribute('data-interactive-line-numbers');
  };
  assert.equal(await selectable(true), true);
  assert.equal(await selectable(false), false);
});
