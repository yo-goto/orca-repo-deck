import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { GraphCommit } from '../../src/protocol/protocol';

import { graphMatches, stepMatch } from '../../src/core/graph/search';

const commit = (hash: string, subject: string): GraphCommit => ({
  hash,
  author: 'someone',
  at: 0,
  subject,
  parents: [],
  refs: [{ kind: 'head', name: 'release' }],
});

const commits = [
  commit('a1b2c3d4e5', 'feat: add commit search'),
  commit('e4f5a6b7c8', 'Fix: handle empty repo'),
  commit('9c8d7e6f50', 'chore: bump version'),
  commit('3f2e1d0abc', 'fix typo in README'),
];

test('graph search: matches the message without regard to case', () => {
  assert.deepEqual(graphMatches(commits, 'FIX'), [1, 3]);
});

test('graph search: matches Japanese messages, and a hash in capitals', () => {
  const all = [commit('abc123', '検索機能を追加する'), commit('def456', 'fix: 別の変更')];
  assert.deepEqual(graphMatches(all, '検索'), [0]);
  assert.deepEqual(graphMatches(all, 'DEF4'), [1]);
});

test('graph search: matches a part of the hash', () => {
  assert.deepEqual(graphMatches(commits, 'c8d7'), [2]);
});

test('graph search: words separated by spaces must all be found', () => {
  assert.deepEqual(graphMatches(commits, 'fix readme'), [3]);
  assert.deepEqual(graphMatches(commits, 'fix bump'), []);
});

test('graph search: a word may be in the hash and another in the message', () => {
  assert.deepEqual(graphMatches(commits, '3f2e typo'), [3]);
});

test('graph search: the author and the ref names are not searched', () => {
  assert.deepEqual(graphMatches(commits, 'someone'), []);
  assert.deepEqual(graphMatches(commits, 'release'), []);
});

test('graph search: an empty or blank query matches nothing', () => {
  assert.deepEqual(graphMatches(commits, ''), []);
  assert.deepEqual(graphMatches(commits, '   '), []);
});

test('graph search: stepping goes to the next match and wraps around', () => {
  assert.equal(stepMatch({ count: 3, current: 0, direction: 'next' }), 1);
  assert.equal(stepMatch({ count: 3, current: 2, direction: 'next' }), 0);
});

test('graph search: stepping back from the first match wraps to the last', () => {
  assert.equal(stepMatch({ count: 3, current: 0, direction: 'previous' }), 2);
  assert.equal(stepMatch({ count: 3, current: 2, direction: 'previous' }), 1);
});

test('graph search: stepping with no match has nowhere to go', () => {
  assert.equal(stepMatch({ count: 0, current: 0, direction: 'next' }), undefined);
});
