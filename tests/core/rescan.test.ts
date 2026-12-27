import assert from 'node:assert/strict';
import { test } from 'vitest';

import { replaceInFolder } from '../../src/core/repo/rescan';

type Item = { readonly path: string; readonly mark: string };
const item = (path: string, mark = 'old'): Item => ({ path, mark });
const paths = (list: readonly Item[]): string[] => list.map((i) => i.path).sort();

test('replaceInFolder: entries outside the folder are kept untouched, the ones inside are replaced', () => {
  const before = [item('/w/a/x'), item('/w/a/y'), item('/w/b/z')];
  const after = replaceInFolder(before, '/w/a', [item('/w/a/x', 'new'), item('/w/a/n', 'new')]);
  assert.deepEqual(paths(after), ['/w/a/n', '/w/a/x', '/w/b/z']);
  assert.deepEqual(
    after.find((i) => i.path === '/w/b/z'),
    item('/w/b/z'),
  );
  assert.equal(after.find((i) => i.path === '/w/a/x')?.mark, 'new');
});

test('replaceInFolder: a repo that vanished from the folder is dropped', () => {
  assert.deepEqual(paths(replaceInFolder([item('/w/a/x'), item('/w/a/y')], '/w/a', [item('/w/a/x')])), ['/w/a/x']);
});

test('replaceInFolder: a folder whose name only starts like another one does not take its entries', () => {
  assert.deepEqual(paths(replaceInFolder([item('/w/ab/x'), item('/w/a/x')], '/w/a', [])), ['/w/ab/x']);
});

test('replaceInFolder: a repo that is the folder itself counts as inside', () => {
  assert.deepEqual(paths(replaceInFolder([item('/w/a')], '/w/a', [])), []);
});

test('replaceInFolder: a found entry outside the folder replaces the one of the same path instead of doubling it', () => {
  const after = replaceInFolder([item('/w/a/x'), item('/w/elsewhere/wt')], '/w/a', [
    item('/w/a/x', 'new'),
    item('/w/elsewhere/wt', 'new'),
  ]);
  assert.deepEqual(paths(after), ['/w/a/x', '/w/elsewhere/wt']);
  assert.ok(after.every((i) => i.mark === 'new'));
});

test('replaceInFolder: an empty found list and an empty folder leave nothing of the folder and keep the rest', () => {
  assert.deepEqual(replaceInFolder([], '/w/a', []), []);
  assert.deepEqual(replaceInFolder([item('/w/b')], '/w/a', []), [item('/w/b')]);
});
