import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { replaceInFolder } from '../../src/core/repo/rescan';

const folders = ['/w/a', '/w/a/b', '/w/ab', '/w/c'] as const;
const path = fc.constantFrom('/w/a', '/w/a/x', '/w/a/b/y', '/w/ab/z', '/w/c/q', '/w/elsewhere/wt');
const entry = fc.record({ path, mark: fc.constantFrom('old', 'new') });
const entries = fc.uniqueArray(entry, { selector: (e) => e.path });
const folder = fc.constantFrom(...folders);
const inside = (p: string, f: string): boolean => p === f || p.startsWith(`${f}/`);

test('invariant: folder-rescan-keeps-the-rest: replaceInFolder: what lies outside the folder and was not found again stays, and every found entry is there once', () => {
  fc.assert(
    fc.property(entries, folder, entries, (list, dir, found) => {
      const after = replaceInFolder(list, dir, found);
      const foundPaths = new Set(found.map((f) => f.path));
      const kept = list.filter((e) => !inside(e.path, dir) && !foundPaths.has(e.path));
      assert.deepEqual(after.slice(0, kept.length), kept);
      assert.deepEqual(after.slice(kept.length), found);
      assert.equal(new Set(after.map((e) => e.path)).size, after.length);
    }),
  );
});

test('invariant: folder-rescan-idempotent: replaceInFolder: putting the same found entries in twice changes nothing more', () => {
  fc.assert(
    fc.property(entries, folder, entries, (list, dir, found) => {
      const once = replaceInFolder(list, dir, found);
      assert.deepEqual(new Set(replaceInFolder(once, dir, found)), new Set(once));
    }),
  );
});
