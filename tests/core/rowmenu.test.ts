import assert from 'node:assert/strict';
import { test } from 'vitest';

import { menuBlocks } from '../../src/core/panel/rowmenu';

test('menu blocks follow open, git, other, create, destroy', () => {
  const offered = [
    'delete',
    'new-file',
    'bookmark',
    'send-to-agent',
    'show-in-changes',
    'show-in-details',
    'unstage',
    'stage',
    'reveal',
    'native-diff',
    'diff',
    'new-folder',
  ] as const;
  assert.deepEqual(menuBlocks(offered), [
    ['diff', 'native-diff', 'reveal'],
    ['stage', 'unstage', 'show-in-changes', 'show-in-details'],
    ['send-to-agent', 'bookmark'],
    ['new-file', 'new-folder'],
    ['delete'],
  ]);
});

test('menu blocks leave out what is not offered and empty blocks', () => {
  assert.deepEqual(menuBlocks(['discard', 'history', 'open-file']), [['open-file', 'history'], ['discard']]);
  assert.deepEqual(menuBlocks([]), []);
});

test('the fold items form their own block, before the create items', () => {
  const offered = ['new-file', 'collapse-siblings', 'collapse-all', 'expand-all', 'bookmark'] as const;
  assert.deepEqual(menuBlocks(offered), [
    ['bookmark'],
    ['expand-all', 'collapse-all', 'collapse-siblings'],
    ['new-file'],
  ]);
});

test('menu blocks put the previous revision after the diffs and before the file history', () => {
  assert.deepEqual(
    menuBlocks(['reveal-in-finder', 'reveal', 'history', 'previous', 'native-diff', 'diff', 'open-other', 'open-file']),
    [['open-file', 'open-other', 'diff', 'native-diff', 'previous', 'history', 'reveal', 'reveal-in-finder']],
  );
});

test('menu blocks put the copy items in their own block after the reveal items', () => {
  assert.deepEqual(
    menuBlocks(['bookmark', 'copy-workspace-path', 'copy-relative-path', 'copy-path', 'reveal-in-finder', 'open-file']),
    [['open-file', 'reveal-in-finder'], ['copy-path', 'copy-relative-path', 'copy-workspace-path'], ['bookmark']],
  );
});
