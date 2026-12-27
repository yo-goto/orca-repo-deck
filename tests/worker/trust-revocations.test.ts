import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mockHost, mountWorker } from 'orca/testing';
import { afterAll, test, vi } from 'vitest';

Object.assign(process.env, {
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@example.invalid',
  GIT_COMMITTER_NAME: 't',
  GIT_COMMITTER_EMAIL: 't@example.invalid',
});
vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
const worker = await import('../../src/worker/main');

const base = realpathSync(mkdtempSync(join(tmpdir(), 'repo-deck-revocations-')));
afterAll(() => rmSync(base, { recursive: true, force: true, maxRetries: 5 }));

const repo = (dir: string): string => {
  mkdirSync(dir, { recursive: true });
  const git = (...args: string[]): void => void execFileSync('git', args, { cwd: dir });
  git('init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'a.txt'), 'a\n');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  return dir;
};

const mount = async (ws: string, settings: Record<string, string> = {}) => {
  const host = mockHost({
    settings: { trustedDirs: base, ...settings },
    results: {
      'workspace.readContext': { workspaceId: 'w1', displayName: 'ws', branch: 'main', terminals: [] },
      'workspace.list': {
        workspaces: [{ id: 'w1', kind: 'folder', name: 'ws', path: ws, branch: 'main', hostId: 'local' }],
        truncated: false,
      },
      'statusBar.update': { ok: true },
    },
  });
  return mountWorker(worker, { host });
};

test('worker: lists every stored revocation rule, including rules whose target the scan does not find', async () => {
  const ws = repo(join(base, 'listed'));
  const rules = [
    { scope: 'repo', path: join(base, 'gone', 'old-experiment') },
    { scope: 'tree', path: join(base, 'gone', 'vendor') },
    { scope: 'repository', path: join(base, 'gone', 'app'), commonDir: join(base, 'gone', 'app', '.git') },
  ];
  const w = await mount(ws, { revokedTrust: JSON.stringify(rules) });
  const listed = await w.request('trust.revocations');
  assert.ok(listed.ok);
  assert.deepEqual(
    listed.rules.map((r) => [r.scope, r.path, 'commonDir' in r ? r.commonDir : undefined]),
    rules.map((r) => [r.scope, r.path, 'commonDir' in r ? r.commonDir : undefined]),
  );
});

test('worker: no stored rule gives an empty list', async () => {
  const w = await mount(repo(join(base, 'none')));
  assert.deepEqual(await w.request('trust.revocations'), { ok: true, rules: [] });
});

test('worker: a revocation and its restoration show in the list', async () => {
  const ws = repo(join(base, 'roundtrip'));
  const w = await mount(ws);
  await w.request('repos.list');
  assert.equal((await w.request('trust.revoke', { path: ws, scope: 'repo' })).ok, true);
  const listed = await w.request('trust.revocations');
  assert.ok(listed.ok);
  assert.deepEqual(
    listed.rules.map((r) => [r.scope, r.path]),
    [['repo', ws]],
  );
  const [rule] = listed.rules;
  assert.ok(rule);
  assert.deepEqual(await w.request('trust.add', { path: ws, restore: rule }), { ok: true });
  assert.deepEqual(await w.request('trust.revocations'), { ok: true, rules: [] });
});

test('worker: an invalid revoked trust setting is reported, not read as no rules', async () => {
  const w = await mount(repo(join(base, 'invalid')), { revokedTrust: '{"not":"a list"}' });
  const outcome = await w.request('trust.revocations');
  assert.equal(outcome.ok, false);
});
