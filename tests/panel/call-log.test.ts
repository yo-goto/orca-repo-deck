import assert from 'node:assert/strict';
import { test } from 'vitest';

import { createCallLog } from './call-log';

const ID = { file: 'tests/panel/a.test.ts', test: 'a test' };

test('call log: a test gets its requests in the order sent, repeats included', () => {
  const log = createCallLog();
  log.record(['repo.files', 'file.stage']);
  log.record(['repo.files']);
  assert.deepEqual(log.take(ID), { ...ID, requests: ['repo.files', 'file.stage', 'repo.files'] });
});

test('call log: calls made before the test starts are dropped', () => {
  const log = createCallLog();
  log.record(['repos.list']);
  log.discard();
  log.record(['file.stage']);
  assert.deepEqual(log.take(ID).requests, ['file.stage']);
});

test('call log: the next test does not see the previous test calls', () => {
  const log = createCallLog();
  log.record(['file.stage']);
  log.take(ID);
  assert.deepEqual(log.take(ID).requests, []);
});
