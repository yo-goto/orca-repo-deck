import assert from 'node:assert/strict';
import { mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, test } from 'vitest';

import { folder, mount, repo, worker, write } from './worker-harness';

const copyOnTheSystem = worker.system.copy;
const platform = process.platform;
afterEach(() => Object.defineProperty(process, 'platform', { value: platform }));

const copied: string[] = [];
worker.system.copy = async (text: string): Promise<void> => {
  copied.push(text);
};

const setup = async () => {
  const root = folder();
  const ws = repo(join(root, 'ws'));
  mkdirSync(join(ws, 'docs'));
  write(ws, 'docs/n.md', 'n\n');
  write(root, 'secret.txt', 's\n');
  copied.length = 0;
  return { root, ws, w: await mount(ws) };
};

test('file.copyPath copies the absolute path and the path from the repository root', async () => {
  const { ws, w } = await setup();
  for (const [file, form] of [
    ['docs/n.md', 'absolute'],
    ['docs/n.md', 'relative'],
    ['docs', 'absolute'],
    ['docs', 'relative'],
    ['', 'absolute'],
    ['', 'relative'],
  ] as const)
    assert.deepEqual(await w.request('file.copyPath', { path: ws, file, form }), { ok: true });
  assert.deepEqual(copied, [join(ws, 'docs/n.md'), 'docs/n.md', join(ws, 'docs'), 'docs', ws, '.']);
});

test('file.copyPath copies the path from the workspace, which holds the repository', async () => {
  const { root, ws, w } = await setup();
  for (const file of ['docs/n.md', 'docs', ''])
    assert.deepEqual(await w.request('file.copyPath', { path: ws, file, form: 'workspace', workspacePath: root }), {
      ok: true,
    });
  assert.deepEqual(copied, ['ws/docs/n.md', 'ws/docs', 'ws']);
});

test('file.copyPath reports a repository outside the workspace without copying', async () => {
  const { ws, w } = await setup();
  const r = await w.request('file.copyPath', {
    path: ws,
    file: 'docs',
    form: 'workspace',
    workspacePath: '/elsewhere',
  });
  assert.equal(r.ok, false);
  assert.deepEqual(copied, []);
});

test('file.copyPath rejects a path outside the repository', async () => {
  const { root, ws, w } = await setup();
  symlinkSync(root, join(ws, 'out'));
  for (const file of ['../secret.txt', join(root, 'secret.txt')])
    for (const form of ['absolute', 'relative'] as const)
      await assert.rejects(w.request('file.copyPath', { path: ws, file, form }));
  await assert.rejects(w.request('file.copyPath', { path: root, file: 'secret.txt', form: 'absolute' }));
  assert.deepEqual(copied, []);
});

test('file.copyPath reports a failure of the clipboard', async () => {
  const { ws, w } = await setup();
  worker.system.copy = async () => {
    throw new Error('boom');
  };
  assert.deepEqual(await w.request('file.copyPath', { path: ws, file: 'a.txt', form: 'absolute' }), {
    ok: false,
    error: 'boom',
  });
});

test('the system copy refuses to run outside macOS', async () => {
  Object.defineProperty(process, 'platform', { value: 'linux' });
  await assert.rejects(copyOnTheSystem('/a/b'), { message: 'Copying a path is only available on macOS' });
});
