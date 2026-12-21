import assert from 'node:assert/strict';
import { test } from 'vitest';

import { diffControls, diffShape } from '../../src/core/diff/controls';

import { EXPECTED, FILES, keys, MATRIX_CASES, SIDES, VIEWS } from '../fixtures/diff-controls';

test('diff controls: every combination of kind, view and layout', () => {
  const every = keys(FILES).flatMap((file) =>
    keys(SIDES).flatMap((sides) =>
      keys(VIEWS).flatMap((view) => ['whole', 'cut'].map((cut) => [file, sides, view, cut].join(' '))),
    ),
  );
  assert.deepEqual(EXPECTED.map((row) => row.slice(0, 4).join(' ')).sort(), every.sort());
});

for (const { name, state, expected } of MATRIX_CASES)
  test(name, () => {
    assert.ok(expected, 'the specification must define this combination');
    assert.deepEqual(diffControls(state), expected);
  });

const LINES = '@@ -1 +1 @@\n-a\n+b';
const BINARY = 'Binary files a/p.png and b/p.png differ';

test('diff controls: reads the kind and the sides from the payload', () => {
  const shape = (file: string, diff: string, pictured = false) =>
    diffShape({
      title: '',
      file,
      diff,
      ...(pictured ? { images: { data: {}, before: {}, after: { [file]: 'i' } } } : {}),
    });
  assert.deepEqual(shape('a.ts', LINES), { file: 'text', sides: 'both', incomplete: false });
  assert.deepEqual(shape('a.md', LINES), { file: 'document', sides: 'both', incomplete: false });
  assert.deepEqual(shape('a.html', LINES), { file: 'document', sides: 'both', incomplete: false });
  assert.deepEqual(shape('a.md', '@@ -0,0 +1 @@\n+b'), { file: 'document', sides: 'one', incomplete: false });
  assert.deepEqual(shape('a.md', '@@ -1 +0,0 @@\n-a'), { file: 'document', sides: 'one', incomplete: false });
  assert.deepEqual(shape('i.svg', LINES, true), { file: 'picture-with-lines', sides: 'both', incomplete: false });
  assert.deepEqual(shape('p.png', BINARY, true), { file: 'picture-only', sides: 'one', incomplete: false });
  assert.deepEqual(shape('p.png', BINARY), { file: 'no-lines', sides: 'one', incomplete: false });
  assert.deepEqual(shape('a.md', ''), { file: 'no-lines', sides: 'one', incomplete: false });
  for (const cut of [{ truncated: true }, { excerpt: true }])
    assert.equal(diffShape({ title: '', file: 'a.md', diff: LINES, ...cut }).incomplete, true);
});
