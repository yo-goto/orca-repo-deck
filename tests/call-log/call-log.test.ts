import assert from 'node:assert/strict';
import { test } from 'vitest';

import { createCallLog } from './call-log';

const ID = { file: 'tests/panel/a.test.ts', test: 'a test' };

test('call log: a test gets its requests in the order sent, repeats included', () => {
  const log = createCallLog();
  log.record('repo.files');
  log.record('file.stage');
  log.record('repo.files');
  assert.deepEqual(log.take(ID), {
    ...ID,
    requests: [{ name: 'repo.files' }, { name: 'file.stage' }, { name: 'repo.files' }],
  });
});

test('call log: calls made before the test starts are dropped', () => {
  const log = createCallLog();
  log.record('repos.list');
  log.discard();
  log.record('file.stage');
  assert.deepEqual(log.take(ID).requests, [{ name: 'file.stage' }]);
});

test('call log: the next test does not see the previous test calls', () => {
  const log = createCallLog();
  log.record('file.stage');
  log.take(ID);
  assert.deepEqual(log.take(ID).requests, []);
});

test('call log: a write keeps whether it succeeded', () => {
  const log = createCallLog();
  log.record('file.stage').returned({ ok: true });
  log.record('repo.commit').returned({ ok: false, error: 'hook failed' });
  log.record('worktree.remove').threw();
  assert.deepEqual(
    log.take(ID).requests.map((r) => r.outcome),
    ['ok', 'refused', 'threw'],
  );
});

test('call log: a response without ok has no outcome, and neither has a request still waiting', () => {
  const log = createCallLog();
  log.record('repo.status').returned({ path: '/r', files: [] });
  log.record('file.stage');
  log.record('repo.switch').returned({ ok: 'yes' });
  assert.deepEqual(
    log.take(ID).requests.map((r) => r.outcome),
    [undefined, undefined, undefined],
  );
});

test('call log: an outcome that arrives after the test was taken does not reach the next test', () => {
  const log = createCallLog();
  const late = log.record('file.stage');
  log.take(ID);
  log.record('file.stage');
  late.returned({ ok: true });
  assert.deepEqual(log.take(ID).requests, [{ name: 'file.stage' }]);
});

test('call log: only the repository path of an input is kept', () => {
  const log = createCallLog();
  log.record('repo.commit', { path: '/r/a', message: 'secret message' });
  log.record('file.create', { path: '/r/b', file: 'notes.txt', kind: 'file' });
  log.record('explorer.show', { repoPath: '/r/c', file: 'x' });
  log.record('shell.openExternal', 'https://example.test/?token=1');
  const text = JSON.stringify(log.take(ID));
  assert.deepEqual(JSON.parse(text).requests, [
    { name: 'repo.commit', path: '/r/a' },
    { name: 'file.create', path: '/r/b' },
    { name: 'explorer.show' },
    { name: 'shell.openExternal' },
  ]);
  assert.equal(text.includes('secret'), false);
  assert.equal(text.includes('notes.txt'), false);
});
