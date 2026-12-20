import assert from 'node:assert/strict';
import { test } from 'vitest';

import { buildTree } from '../../src/core/repo/filetree';
import { folderFolds, otherFolds, setFolds, type Fold } from '../../src/core/repo/folds';

const closedByDefault = (key: string): Fold => ({ key, openByDefault: false });
const openByDefault = (key: string): Fold => ({ key, openByDefault: true });

test('folder folds hold the folder and every folder below it', () => {
  const tree = buildTree([{ path: 'b/c/f' }, { path: 'e/g' }], []);
  assert.deepEqual(
    folderFolds(tree, { scope: 's', openByDefault: false, path: 'a/' }).map((f) => f.key),
    ['t:s:a/', 't:s:a/b/', 't:s:a/b/c/', 't:s:a/e/'],
  );
});

test('the other folds of the siblings leave out every key of the folder itself', () => {
  const own = [closedByDefault('a'), closedByDefault('shared')];
  const siblings = [own, [closedByDefault('b'), closedByDefault('shared')]];
  assert.deepEqual(otherFolds(own, siblings), [closedByDefault('b')]);
});

test('opening and closing folds follows how each one starts', () => {
  const folds = [closedByDefault('a'), openByDefault('b')];
  const closed = new Set(['b', 'kept']);
  assert.deepEqual([...setFolds(closed, folds, true)].sort(), ['a', 'kept']);
  assert.deepEqual([...setFolds(closed, folds, false)].sort(), ['b', 'kept']);
});
