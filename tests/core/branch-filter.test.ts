import assert from 'node:assert/strict';
import { test } from 'vitest';

import { filterBranches } from '../../src/core/panel/branch-filter';
import { initialState, update } from '../../src/core/panel/model';

const BRANCHES = ['main', 'feat/Auth-refresh', 'fix/login', 'origin/feat/auth-refresh'].map((name) => ({ name }));
const names = (query: string): string[] => filterBranches(BRANCHES, query).map((b) => b.name);

test('an empty or blank filter keeps every branch', () => {
  assert.deepEqual(filterBranches(BRANCHES, ''), BRANCHES);
  assert.deepEqual(filterBranches(BRANCHES, '  '), BRANCHES);
});

test('the branch filter matches a part of the name, ignoring case', () => {
  assert.deepEqual(names('AUTH'), ['feat/Auth-refresh', 'origin/feat/auth-refresh']);
});

test('a slash in the branch filter is matched as a character', () => {
  assert.deepEqual(names('t/a'), ['feat/Auth-refresh', 'origin/feat/auth-refresh']);
  assert.deepEqual(names('x/l'), ['fix/login']);
});

test('every word of the branch filter must be in the name', () => {
  assert.deepEqual(names('origin auth'), ['origin/feat/auth-refresh']);
});

test('a new panel starts with every search box empty', () => {
  assert.deepEqual(initialState.query, { changes: '', explorer: '', bookmarks: '', branches: '', graph: '' });
});

test('emptying the branch filter leaves the content searches alone', () => {
  const next = update(initialState, { type: 'query', tab: 'branches', text: '' });
  assert.deepEqual(next.grep, initialState.grep);
});
