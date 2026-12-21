import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeEach, test, vi } from 'vitest';

import type * as Binary from '../../src/worker/binary';

import { base, folder, mount, repo, write } from './worker-harness';

const missing = vi.hoisted(() => ({ orca: false }));
vi.mock('../../src/worker/binary', async (original) => {
  const real = await original<typeof Binary>();
  return {
    findBinary: (name: string, dirs: readonly string[]) =>
      missing.orca ? Promise.resolve(undefined) : real.findBinary(name, dirs),
  };
});

// A stand-in for the orca CLI: records its arguments, answers from a file, fails the subcommands listed there.
const log = join(base, 'orca.log');
const state = join(base, 'orca.json');
writeFileSync(
  join(base, 'orca'),
  `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + '\\n');
const { tabs, fail } = JSON.parse(fs.readFileSync(${JSON.stringify(state)}, 'utf8'));
if (fail.includes(args[1] ?? args[0])) process.exit(1);
console.log(JSON.stringify({ ok: true, result: args[1] === 'list' ? { tabs } : {} }));
`,
);
chmodSync(join(base, 'orca'), 0o755);
process.env.PATH = `${base}${delimiter}${process.env.PATH ?? ''}`;

const answer = (tabs: unknown[], fail: string[] = []) => writeFileSync(state, JSON.stringify({ tabs, fail }));
const calls = (): string[][] =>
  existsSync(log)
    ? readFileSync(log, 'utf8')
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l) as string[])
    : [];

beforeEach(() => {
  missing.orca = false;
  rmSync(log, { force: true });
  answer([]);
});

const setup = async () => {
  const root = folder();
  const ws = repo(join(root, 'ws'));
  write(ws, 'a b.html', '<p>a</p>\n');
  write(root, 'secret.html', 's\n');
  return { root, ws, w: await mount(ws), url: pathToFileURL(join(ws, 'a b.html')).href };
};

const where = ['--worktree', 'id:w1', '--json'];
const create = (url: string) => ['tab', 'create', '--url', url, '--focus', ...where];
const shown = (url: string) => ({ browserPageId: 'p1', unifiedTabId: 'u1', url });

test('file.render: opens a browser tab of the workspace on the file', async () => {
  const { ws, w, url } = await setup();
  assert.deepEqual(await w.request('file.render', { repoPath: ws, file: 'a b.html' }), { opened: true });
  assert.deepEqual(calls(), [['tab', 'list', ...where], create(url)]);
});

test('file.render: switches to the tab already showing the file', async () => {
  const { ws, w, url } = await setup();
  answer([shown(url)]);
  assert.deepEqual(await w.request('file.render', { repoPath: ws, file: 'a b.html' }), { opened: true });
  assert.deepEqual(calls(), [
    ['tab', 'list', ...where],
    ['tab', 'switch', '--page', 'p1', '--focus', ...where],
    ['goto', '--page', 'p1', '--url', url, ...where],
  ]);
});

test('file.render: opens a new tab when the listed one cannot be reused', async () => {
  const { ws, w, url } = await setup();
  answer([shown(url)], ['switch']);
  assert.deepEqual(await w.request('file.render', { repoPath: ws, file: 'a b.html' }), { opened: true });
  assert.deepEqual(calls().at(-1), create(url));
});

test('file.render: refuses paths outside a trusted repository', async () => {
  const { root, ws, w } = await setup();
  symlinkSync(join(root, 'secret.html'), join(ws, 'out.html'));
  for (const file of ['../secret.html', join(root, 'secret.html'), 'out.html'])
    await assert.rejects(w.request('file.render', { repoPath: ws, file }));
  await assert.rejects(w.request('file.render', { repoPath: root, file: 'secret.html' }));
  await assert.rejects(w.request('file.render', { repoPath: ws, file: 'a.txt' }));
  assert.deepEqual(calls(), []);
});

test('file.render: reports a missing orca CLI', async () => {
  const { ws, w } = await setup();
  missing.orca = true;
  assert.deepEqual(await w.request('file.render', { repoPath: ws, file: 'a b.html' }), {
    opened: false,
    reason: 'no-orca-cli',
  });
});

test('file.render: reports a tab that could not be opened', async () => {
  const { ws, w } = await setup();
  answer([], ['create']);
  assert.deepEqual(await w.request('file.render', { repoPath: ws, file: 'a b.html' }), {
    opened: false,
    reason: 'render-failed',
  });
});
