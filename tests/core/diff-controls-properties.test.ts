import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { diffControls, diffShape } from '../../src/core/diff/controls';

const line = fc.constantFrom(' a', '-b', '+c');
const diff = fc.oneof(
  fc.array(line).map((lines) => ['@@ -1 +1 @@', ...lines].join('\n')),
  fc.constant('Binary files a/x and b/x differ'),
);
const payload = fc.record({
  title: fc.constant(''),
  file: fc.constantFrom('a.png', 'a.svg', 'a.md', 'a.ts'),
  diff,
  images: fc.constantFrom(
    { data: {}, before: {}, after: {} },
    { data: {}, before: {}, after: { 'a.png': 'i', 'a.svg': 'i' } },
  ),
});
const choice = fc.record({
  view: fc.constantFrom('text' as const, 'rendered' as const),
  incomplete: fc.boolean(),
});

test('invariant: diff-layout-choice-keeps-controls: Split or Unified changes only the arrangement', () => {
  fc.assert(
    fc.property(payload, choice, (p, chosen) => {
      const state = { ...diffShape(p), ...chosen };
      const split = diffControls({ ...state, mode: 'split' });
      const unified = diffControls({ ...state, mode: 'unified' });
      assert.deepEqual([unified.body, unified.views], [split.body, split.views]);
      assert.equal(unified.layout === 'fixed', split.layout === 'fixed');
      // Lines can always be arranged either way.
      if (split.body === 'table') assert.deepEqual([split.layout, unified.layout], ['split', 'unified']);
    }),
  );
});

test('invariant: diff-cut-document-not-rendered: a cut diff or an excerpt is never rendered as a document', () => {
  fc.assert(
    fc.property(payload, fc.constantFrom('split' as const, 'unified' as const), (p, mode) => {
      const { body } = diffControls({ ...diffShape(p), view: 'rendered', mode, incomplete: true });
      assert.notEqual(body, 'document');
    }),
  );
});
