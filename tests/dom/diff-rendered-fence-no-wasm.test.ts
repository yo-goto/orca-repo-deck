import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { test, vi } from 'vitest';

vi.mock('../../vendor/pierre-diffs.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  canUseWASM: () => false,
}));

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

test('rendered code diff: without WebAssembly an edited code block stays two plain blocks', () => {
  const root = document.createElement('div');
  document.body.append(root);
  renderWithPierre(root, {
    title: 'unstaged',
    file: 'doc.md',
    diff: ['@@ -1 +1 @@', ' ```ts', '-const a = 1;', '+const a = 2;', ' ```'].join('\n'),
    layout: 'split',
    view: 'rendered',
  });
  assert.equal(root.querySelector('.has-fence-diff') === null, true);
  assert.equal(root.querySelectorAll('.md-block.before pre').length, 1);
  assert.equal(root.querySelectorAll('.md-block.after pre').length, 1);
});

test.each([
  ['added', ['+```ts', '+const a = 1;', '+```']],
  ['removed', ['-```ts', '-const a = 1;', '-```']],
])('rendered code diff: without WebAssembly a %s code block stays a plain block', (_, lines) => {
  const root = document.createElement('div');
  document.body.append(root);
  renderWithPierre(root, {
    title: 'unstaged',
    file: 'doc.md',
    diff: ['@@ -1 +1 @@', ' # Doc', ' ', ...lines].join('\n'),
    layout: 'split',
    view: 'rendered',
  });
  assert.equal(root.querySelector('diffs-container') === null, true);
  assert.equal(root.querySelectorAll('.md-block pre').length, 1);
});
