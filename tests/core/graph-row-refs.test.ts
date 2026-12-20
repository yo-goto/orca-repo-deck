import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { GraphRef } from '../../src/protocol/protocol';

import { rowRefs } from '../../src/core/panel/graph-tab';

const tag: GraphRef = { name: 'v1', kind: 'tag' };
const remote: GraphRef = { name: 'origin/main', kind: 'remote' };
const local: GraphRef = { name: 'main', kind: 'head' };
const other: GraphRef = { name: 'topic', kind: 'head' };
const current: GraphRef = { name: 'work', kind: 'head', current: true };

test('graph row refs: the current branch, then local, remote and tag', () => {
  assert.deepEqual(rowRefs([tag, remote, local, current]), { shown: current, hidden: [local, remote, tag] });
  assert.deepEqual(rowRefs([tag, remote, local]), { shown: local, hidden: [remote, tag] });
  assert.deepEqual(rowRefs([tag, remote]), { shown: remote, hidden: [tag] });
});

test('graph row refs: refs of the same rank keep the order of git', () => {
  assert.deepEqual(rowRefs([other, local]), { shown: other, hidden: [local] });
});

test('graph row refs: a commit without refs has none to show', () => {
  assert.deepEqual(rowRefs([]), { shown: undefined, hidden: [] });
});
