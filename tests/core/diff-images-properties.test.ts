import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { imagePath } from '../../src/core/diff/images';

const piece = fc.constantFrom(
  'a',
  'b',
  '..',
  '.',
  '',
  '/',
  '%2e',
  '%2f',
  '.git',
  'x.png',
  ':',
  'http:',
  '\\',
  '?',
  '#',
);
const src = fc.oneof(
  fc.array(piece, { maxLength: 8 }).map((p) => p.join('/')),
  fc.array(piece, { maxLength: 8 }).map((p) => p.join('')),
  fc.string(),
);

test('invariant: diff-images-stay-inside: a resolved image path never leaves the repository', () => {
  fc.assert(
    fc.property(fc.constantFrom('a.md', 'docs/a.md', 'd/e/f/a.md'), src, (file, s) => {
      const path = imagePath(file, s);
      if (path === undefined) return;
      const parts = path.split('/');
      assert.equal(
        parts.some((p) => p === '' || p === '.' || p === '..' || p.toLowerCase() === '.git'),
        false,
      );
      assert.match(path, /\.(png|jpe?g|gif|webp|svg)$/i);
    }),
  );
});
