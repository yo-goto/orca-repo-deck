import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { renderedKind } from '../../src/core/diff/rendered';

const file = fc.constantFrom('a.png', 'a.SVG', 'a.md', 'a.HTML', 'a.ts', 'png');
const diff = fc.constantFrom('', '@@ -1 +1 @@\n-a\n+b', 'Binary files a/x and b/x differ');
const side = fc.constantFrom<'before' | 'after' | 'none'>('before', 'after', 'none');

test('invariant: rendered-only-without-lines: only a picture without diff lines cannot be switched', () => {
  fc.assert(
    fc.property(file, diff, side, (name, text, has) => {
      const images = {
        data: {},
        before: has === 'before' ? { [name]: 'i' } : {},
        after: has === 'after' ? { [name]: 'i' } : {},
      };
      const picture = has !== 'none' && /\.(png|svg)$/i.test(name);
      const lines = text.startsWith('@@');
      const expected = picture
        ? lines
          ? 'switchable'
          : 'only'
        : lines && ['a.md', 'a.HTML'].includes(name)
          ? 'switchable'
          : 'none';
      assert.equal(renderedKind({ title: '', file: name, diff: text, images }), expected);
    }),
  );
});
