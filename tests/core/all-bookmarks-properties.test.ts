import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { bookmarkedRepos, bookmarkViews, REPO_FOLDER_BOOKMARK } from '../../src/core/repo/bookmarks';

const path = fc.constantFrom('/a', '/b', '/c', '/d');
const repos = fc.uniqueArray(path).map((paths) => paths.map((p) => ({ path: p })));
const bookmarks = fc.dictionary(path, fc.subarray(['x', 'y/']));

test('invariant: all-bookmarks-keep-list-order: bookmarkedRepos keeps the order of the list and every repo it should', () => {
  fc.assert(
    fc.property(repos, fc.subarray(['/a', '/b', '/c', '/d']), bookmarks, (list, hidden, all) => {
      const shown = bookmarkedRepos(list, new Set(hidden), all);
      const expected = list.map((r) => r.path).filter((p) => !hidden.includes(p) && Boolean(all[p]?.length));
      assert.deepEqual(
        shown.map((r) => r.path),
        expected,
      );
      assert.ok(shown.every((r) => list.includes(r)));
    }),
  );
});

test('invariant: repo-folder-bookmark-lists-each-file-once: a repo folder bookmark lists every file once, whatever else is saved', () => {
  const file = fc.constantFrom('a', 'b/c', 'b/d', '.e', 'f g/h');
  fc.assert(
    fc.property(fc.uniqueArray(file), fc.subarray(['a', 'b/', 'gone']), (paths, others) => {
      const views = bookmarkViews(
        [...others, REPO_FOLDER_BOOKMARK],
        { files: paths.map((path) => ({ path, statusLetter: undefined })) },
        false,
      );
      assert.deepEqual(
        views.flatMap((v) => v.files.map((f) => f.path)),
        paths,
      );
    }),
  );
});
