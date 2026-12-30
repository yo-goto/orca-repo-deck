import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'vitest';

import { folder, mount, repo, write } from './worker-harness';

type Tree = { paths: string[]; dirs: string[]; ignored: string[]; total: number };

const ignoredRepo = (): string => {
  const ws = repo(join(folder(), 'ws'));
  write(ws, '.gitignore', 'build/\n*.log\n.env\n');
  mkdirSync(join(ws, 'build/out'), { recursive: true });
  write(ws, 'build/out/a.o', 'x\n');
  write(ws, 'debug.log', 'x\n');
  write(ws, '.env', 'x\n');
  return ws;
};

test('repo.tree: hides ignored files when showIgnored is off', async () => {
  const ws = ignoredRepo();
  const w = await mount(ws);
  const tree = (await w.request('repo.tree', { path: ws, showIgnored: false })) as Tree;
  assert.deepEqual(tree.ignored, []);
  assert.deepEqual(new Set(tree.paths), new Set(['.gitignore', 'a.txt']));
});

test('repo.tree: lists ignored files and folders when showIgnored is on', async () => {
  const ws = ignoredRepo();
  const w = await mount(ws);
  const tree = (await w.request('repo.tree', { path: ws, showIgnored: true })) as Tree;
  assert.deepEqual(tree.ignored.sort(), ['.env', 'build/', 'debug.log']);
  assert.deepEqual(new Set(tree.paths), new Set(['.gitignore', 'a.txt']));
});

test('repo.tree: does not read inside an ignored folder until it is opened', async () => {
  const ws = ignoredRepo();
  const w = await mount(ws);
  const tree = (await w.request('repo.tree', { path: ws, showIgnored: true })) as Tree;
  assert.ok(!tree.ignored.some((p) => p.startsWith('build/') && p !== 'build/'));
});

type Children = { entries: string[]; truncated: boolean };

test('repo.tree: follows the request, not the showIgnored setting', async () => {
  const ws = ignoredRepo();
  const w = await mount(ws, { showIgnored: 'on' });
  const tree = (await w.request('repo.tree', { path: ws, showIgnored: false })) as Tree;
  assert.deepEqual(tree.ignored, []);
});

test('repo.ignoredChildren: lists the direct entries of an ignored folder, folders with a trailing slash', async () => {
  const ws = ignoredRepo();
  write(ws, 'build/top.js', 'x\n');
  const w = await mount(ws);
  const r = (await w.request('repo.ignoredChildren', { path: ws, dir: 'build/' })) as unknown as Children;
  assert.deepEqual(r.entries.sort(), ['build/out/', 'build/top.js']);
  assert.equal(r.truncated, false);
});

test('repo.ignoredChildren: reports truncation past the cap', async () => {
  const ws = ignoredRepo();
  for (let i = 0; i < 5; i += 1) write(ws, `build/f${i}.js`, 'x\n');
  const w = await mount(ws);
  const r = (await w.request('repo.ignoredChildren', { path: ws, dir: 'build/', limit: 3 })) as unknown as Children;
  assert.equal(r.entries.length, 3);
  assert.equal(r.truncated, true);
});

test('repo.ignoredChildren: refuses a folder that is not ignored or leaves the repository', async () => {
  const ws = ignoredRepo();
  mkdirSync(join(ws, 'src'));
  write(ws, 'src/a.ts', 'x\n');
  const w = await mount(ws);
  await assert.rejects(w.request('repo.ignoredChildren', { path: ws, dir: 'src/' }));
  await assert.rejects(w.request('repo.ignoredChildren', { path: ws, dir: '../' }));
});
