import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'vitest';

import { folder, git, mount, repo, worker } from './worker-harness';

const copied: string[] = [];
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

test('commit.copyHash copies the full hash of an abbreviated one', async () => {
  const { ws, hash, w } = await setup();
  assert.deepEqual(await w.request('commit.copyHash', { path: ws, hash: hash.slice(0, 12), form: 'full' }), {
    ok: true,
  });
  assert.deepEqual(copied, [hash]);
});

test('commit.copyHash rejects the hash of an object that is not a commit', async () => {
  const { ws, w } = await setup();
  const blob = git(ws, 'rev-parse', 'HEAD:a.txt');
  const r = await w.request('commit.copyHash', { path: ws, hash: blob, form: 'full' });
  assert.equal(r.ok, false);
  assert.deepEqual(copied, []);
});

test('commit.copyHash reports a failed write', async () => {
  const { ws, hash, w } = await setup();
  const write = worker.system.copy;
  worker.system.copy = async () => {
    throw new Error('no clipboard');
  };
  try {
    assert.deepEqual(await w.request('commit.copyHash', { path: ws, hash, form: 'full' }), {
      ok: false,
      error: 'no clipboard',
    });
  } finally {
    worker.system.copy = write;
  }
});
