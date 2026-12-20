import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { isListed } from '../../src/core/repo/explorer';

test('invariant: listed-files-and-their-folders: every file of Explorer is listed, and so is each folder above it', () => {
  fc.assert(
    fc.property(fc.array(fc.constantFrom('a', 'd/a', 'd/e/b', 'f/g')), (paths) => {
      const files = paths.map((path) => ({ path, statusLetter: undefined }));
      for (const path of paths) {
        const folders = path
          .split('/')
          .slice(0, -1)
          .map((_, i, names) => `${names.slice(0, i + 1).join('/')}/`);
        for (const shown of [path, ...folders]) assert.ok(isListed(shown, files, []));
        assert.equal(
          isListed(`${path}/`, files, []),
          paths.some((p) => p.startsWith(`${path}/`)),
        );
      }
    }),
  );
});
