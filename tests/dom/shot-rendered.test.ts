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
const { SHOT_EDITORS } = await import('../../tools/preview/shot-fixtures');

const root = document.createElement('div');
document.body.append(root);

const shown = SHOT_EDITORS.shotRendered;
renderWithPierre(root, shown.document, {});
[...root.querySelectorAll('button')].find((b) => b.textContent === 'Rendered')?.click();

const side = (name: 'before' | 'after') => [...root.querySelectorAll(`.md-block.${name}`)];

test('shot fixture: the rendered scenario opens in Rendered view', () => {
  assert.equal(shown.view, 'rendered');
  assert.equal(root.querySelector('.md-doc') === null, false);
});

test('shot fixture: the rendered scenario draws a diagram on both sides', () => {
  for (const name of ['before', 'after'] as const)
    assert.equal(
      side(name).some((b) => b.querySelector('svg') !== null),
      true,
      name,
    );
});

test('shot fixture: the rendered scenario draws a display formula that differs in each version', () => {
  const display = (name: 'before' | 'after') =>
    side(name).flatMap((b) => [...b.querySelectorAll('math[display="block"]')]);
  assert.equal(display('before').length, 1);
  assert.equal(display('after').length, 1);
  assert.notEqual(display('before')[0]?.textContent, display('after')[0]?.textContent);
  assert.equal(display('after')[0]?.closest('.md-row')?.getAttribute('data-change'), 'changed');
});

test('shot fixture: the rendered scenario draws an inline formula in the new text', () => {
  assert.equal(
    side('after').some((b) => b.querySelector('p math:not([display="block"])') !== null),
    true,
  );
});

test('shot fixture: the rendered scenario draws a table with a changed row', () => {
  const tables = side('after').filter((b) => b.querySelector('table') !== null);
  assert.equal(tables.length, 1);
  assert.equal(tables[0]?.closest('.md-row')?.getAttribute('data-change'), 'changed');
});

test('shot fixture: the rendered scenario shows a different image in each version', () => {
  const src = (name: 'before' | 'after') =>
    side(name)
      .map((b) => b.querySelector('img')?.getAttribute('src'))
      .find((s) => s !== undefined);
  assert.equal(src('before')?.startsWith('data:image/svg+xml'), true);
  assert.equal(src('after')?.startsWith('data:image/svg+xml'), true);
  assert.notEqual(src('before'), src('after'));
});
