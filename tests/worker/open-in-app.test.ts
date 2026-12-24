import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'vitest';

import { folder, mount, repo, worker } from './worker-harness';

const opened: { app: string; path: string }[] = [];
worker.system.openWith = async (app: string, path: string): Promise<void> => {
  opened.push({ app, path });
};

const APPS = JSON.stringify([
  { name: 'Vault', app: 'Obsidian', when: '.obsidian' },
  { name: 'Zed', app: 'Zed' },
]);

const setup = async (settings: Record<string, string> = { openApps: APPS }) => {
  const ws = repo(join(folder(), 'ws'));
  opened.length = 0;
  return { ws, w: await mount(ws, settings) };
};

test('app.list offers the apps without a marker, and those whose marker exists first', async () => {
  const { ws, w } = await setup();
  assert.deepEqual(await w.request('app.list', { path: ws }), { apps: [{ name: 'Zed' }] });
  mkdirSync(join(ws, '.obsidian'));
  assert.deepEqual(await w.request('app.list', { path: ws }), { apps: [{ name: 'Vault' }, { name: 'Zed' }] });
});

test('app.list falls back to the presets when the setting is empty', async () => {
  const { ws, w } = await setup({});
  assert.deepEqual(await w.request('app.list', { path: ws }), { apps: [{ name: 'VS Code' }] });
});

test('app.open opens the repository with the configured application', async () => {
  const { ws, w } = await setup();
  assert.deepEqual(await w.request('app.open', { path: ws, name: 'Zed' }), { ok: true });
  assert.deepEqual(opened, [{ app: 'Zed', path: ws }]);
});

test('app.open refuses an app that is not configured or not offered for the repository', async () => {
  const { ws, w } = await setup();
  await assert.rejects(w.request('app.open', { path: ws, name: 'Terminal' }));
  await assert.rejects(w.request('app.open', { path: ws, name: 'Vault' }));
  assert.deepEqual(opened, []);
});

test('app.open rejects a path that is not a scanned repository', async () => {
  const { ws, w } = await setup();
  await assert.rejects(w.request('app.open', { path: join(ws, '..'), name: 'Zed' }));
  assert.deepEqual(opened, []);
});

test('app.open reports a failure to start the application', async () => {
  const { ws, w } = await setup();
  worker.system.openWith = async () => {
    throw new Error('Unable to find application named Zed');
  };
  assert.deepEqual(await w.request('app.open', { path: ws, name: 'Zed' }), {
    ok: false,
    error: 'Unable to find application named Zed',
  });
});
