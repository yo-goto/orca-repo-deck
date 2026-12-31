import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'vitest';

import { folder, git, mount, repo } from './worker-harness';

const copied: string[] = [];
const { worker } = await import('./worker-harness');
worker.system.copy = async (text: string): Promise<void> => {
  copied.push(text);
};

const setup = async () => {
  const ws = repo(join(folder(), 'ws'));
  copied.length = 0;
  return { ws, hash: git(ws, 'rev-parse', 'HEAD'), w: await mount(ws) };
};

test('commit.copyHash copies the full hash', async () => {
  const { ws, hash, w } = await setup();
  assert.deepEqual(await w.request('commit.copyHash', { path: ws, hash, form: 'full' }), { ok: true });
  assert.deepEqual(copied, [hash]);
  assert.equal(hash.length, 40);
});

test('commit.copyHash copies the first 7 characters of the hash', async () => {
  const { ws, hash, w } = await setup();
  assert.deepEqual(await w.request('commit.copyHash', { path: ws, hash, form: 'short' }), { ok: true });
  assert.deepEqual(copied, [hash.slice(0, 7)]);
});

test('commit.copyHash rejects a hash that is not in the repository', async () => {
  const { ws, w } = await setup();
  const missing = 'a'.repeat(40);
  const r = await w.request('commit.copyHash', { path: ws, hash: missing, form: 'full' });
  assert.equal(r.ok, false);
  assert.deepEqual(copied, []);
});

test('commit.copyHash rejects an argument that is not a hash', async () => {
  const { ws, w } = await setup();
  await assert.rejects(w.request('commit.copyHash', { path: ws, hash: '--all', form: 'full' }), /invalid commit hash/);
  assert.deepEqual(copied, []);
});
