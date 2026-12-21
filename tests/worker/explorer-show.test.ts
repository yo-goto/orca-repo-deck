import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'vitest';

import { folder, mount, repo } from './worker-harness';

test('explorer.show keeps the file until a panel takes it, once', async () => {
  const ws = repo(join(folder(), 'ws'));
  const w = await mount(ws);
  assert.deepEqual(await w.request('explorer.take'), {});
  await w.request('explorer.show', { repoPath: ws, file: 'a.txt' });
  assert.deepEqual(await w.request('explorer.take'), { target: { repoPath: ws, file: 'a.txt' } });
  assert.deepEqual(await w.request('explorer.take'), {});
});

test('explorer.show rejects a path outside the repository', async () => {
  const root = folder();
  const ws = repo(join(root, 'ws'));
  const w = await mount(ws);
  await assert.rejects(w.request('explorer.show', { repoPath: ws, file: '../a.txt' }));
  await assert.rejects(w.request('explorer.show', { repoPath: root, file: 'a.txt' }));
  assert.deepEqual(await w.request('explorer.take'), {});
});
