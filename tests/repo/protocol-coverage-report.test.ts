import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..');
const SCRIPT = join(ROOT, 'tools/testing/protocol-coverage.mjs');

const REQUESTS = `
declare module 'orca' {
  interface PluginPanelEvents { 'not.a.request': Record<string, never> }
  interface PluginRequests {
    'file.stage': {
      input: { path: string };
      output: { ok: boolean };
    };
    'file.discard': { output: { ok: boolean } };
    'repo.files': { output: { total: number } };
    'repo.status': { output: { dirty: boolean } };
  }
}
`;

type Project = {
  readonly workerTests?: Readonly<Record<string, string>>;
  readonly calls?: readonly object[];
};

const report = ({ workerTests = {}, calls = [] }: Project) => {
  const dir = mkdtempSync(join(tmpdir(), 'protocol coverage-'));
  try {
    mkdirSync(join(dir, 'src/protocol'), { recursive: true });
    mkdirSync(join(dir, 'tests/worker'), { recursive: true });
    writeFileSync(join(dir, 'src/protocol/requests.ts'), REQUESTS);
    for (const [name, source] of Object.entries(workerTests)) writeFileSync(join(dir, 'tests/worker', name), source);
    const input = join(dir, 'calls.jsonl');
    const output = join(dir, 'report.md');
    writeFileSync(input, calls.map((entry) => `${JSON.stringify(entry)}\n`).join(''));
    const run = spawnSync(process.execPath, [SCRIPT, input, output], { cwd: dir, encoding: 'utf8', timeout: 10_000 });
    return { status: run.status, stderr: run.stderr, markdown: run.status === 0 ? readFileSync(output, 'utf8') : '' };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const row = (markdown: string, name: string) =>
  markdown
    .split('\n')
    .find((line) => line.startsWith(`| \`${name}\` |`))
    ?.split('|')
    .map((cell) => cell.trim());

test('protocol coverage: every request in PluginRequests has a row', () => {
  const { status, markdown } = report({});
  assert.equal(status, 0);
  for (const name of ['file.stage', 'file.discard', 'repo.files', 'repo.status']) {
    assert.notEqual(row(markdown, name), undefined, name);
  }
  assert.equal(row(markdown, 'not.a.request'), undefined);
  assert.match(markdown, /Requests in `PluginRequests`: 4\./);
});

test('protocol coverage: observed requests come from recorded calls only', () => {
  const { markdown } = report({
    calls: [
      {
        file: 'tests/panel/a.test.ts',
        test: 'stages',
        requests: [{ name: 'file.stage' }, { name: 'shell.openExternal' }],
      },
      { file: 'tests/panel/b.test.ts', test: 'stages again', requests: [{ name: 'file.stage' }] },
    ],
    workerTests: { 'x.test.ts': "test('t', () => { request('file.discard'); });" },
  });
  const stage = row(markdown, 'file.stage');
  assert.equal(stage?.[2], 'observed');
  assert.equal(stage?.[3], '2 tests in 2 files: tests/panel/a.test.ts, tests/panel/b.test.ts');
  assert.notEqual(row(markdown, 'file.discard')?.[2], 'observed');
  assert.equal(row(markdown, 'shell.openExternal'), undefined);
});

test('protocol coverage: many observing files are cut to the first three and a count', () => {
  const calls = ['a', 'b', 'c', 'd', 'e'].flatMap((letter) => [
    { file: `tests/panel/${letter}.test.ts`, test: 'one', requests: [{ name: 'repo.files' }] },
    { file: `tests/panel/${letter}.test.ts`, test: 'two', requests: [{ name: 'repo.files' }] },
  ]);
  const cell = row(report({ calls }).markdown, 'repo.files')?.[3];
  assert.equal(
    cell,
    '10 tests in 5 files: tests/panel/a.test.ts, tests/panel/b.test.ts, tests/panel/c.test.ts, +2 more',
  );
});

test('protocol coverage: a request only named in a worker test is referenced, not observed', () => {
  const { markdown } = report({
    workerTests: { 'x.test.ts': "test('t', () => { request('file.discard'); });" },
  });
  const discard = row(markdown, 'file.discard');
  assert.equal(discard?.[2], 'referenced');
  assert.equal(discard?.[3], '');
  assert.equal(discard?.[4], '');
  assert.equal(discard?.[5], 'worker/x.test.ts');
});

test('protocol coverage: a request with no test is unverified', () => {
  const { markdown } = report({
    calls: [{ file: 'tests/panel/a.test.ts', test: 'stages', requests: [{ name: 'file.stage' }] }],
    workerTests: { 'x.test.ts': "test('t', () => { request('file.discard'); });" },
  });
  assert.equal(row(markdown, 'repo.files')?.[2], 'unverified');
  assert.equal(row(markdown, 'repo.status')?.[2], 'unverified');
  assert.match(markdown, /Observed: 1\. Referenced only: 1\. Unverified: 2\./);
});

test('protocol coverage: removing the recorded call turns the row back to unverified', () => {
  const calls = [{ file: 'tests/panel/a.test.ts', test: 'stages', requests: [{ name: 'repo.files' }] }];
  assert.equal(row(report({ calls }).markdown, 'repo.files')?.[2], 'observed');
  assert.equal(row(report({}).markdown, 'repo.files')?.[2], 'unverified');
});

test('protocol coverage: a request sent twice by one test counts that test once', () => {
  const calls = [
    {
      file: 'tests/panel/a.test.ts',
      test: 'twice',
      requests: [{ name: 'repo.files' }, { name: 'file.stage' }, { name: 'repo.files' }],
    },
  ];
  assert.equal(row(report({ calls }).markdown, 'repo.files')?.[3], '1 test in 1 file: tests/panel/a.test.ts');
});

test('protocol coverage: a request only an editor test sent is observed and listed under the editor tests', () => {
  const calls = [
    { file: 'tests/editor/e.test.ts', test: 'shows', requests: [{ name: 'file.stage' }] },
    { file: 'tests/panel/a.test.ts', test: 'stages', requests: [{ name: 'repo.files' }] },
  ];
  const { markdown } = report({ calls });
  const stage = row(markdown, 'file.stage');
  assert.equal(stage?.[2], 'observed');
  assert.equal(stage?.[3], '');
  assert.equal(stage?.[4], '1 test in 1 file: tests/editor/e.test.ts');
  const files = row(markdown, 'repo.files');
  assert.equal(files?.[3], '1 test in 1 file: tests/panel/a.test.ts');
  assert.equal(files?.[4], '');
  assert.match(markdown, /Observed: 2\./);
});

test('protocol coverage: a malformed call record is rejected', () => {
  const { status, stderr } = report({ calls: [{ file: 'a.test.ts' }] });
  assert.notEqual(status, 0);
  assert.match(stderr, /Invalid call record at line 1/);
});

test('protocol coverage: the old record of request names is rejected', () => {
  const { status, stderr } = report({ calls: [{ file: 'a.test.ts', test: 't', requests: ['file.stage'] }] });
  assert.notEqual(status, 0);
  assert.match(stderr, /Invalid call record at line 1/);
});
