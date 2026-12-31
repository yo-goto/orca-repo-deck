// The worker of the panel, mounted on Orca's mock host, over git repositories made in a temporary folder.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mockHost, mountWorker, type TestWorker } from 'orca/testing';
import { afterAll, vi } from 'vitest';

Object.assign(process.env, {
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@example.invalid',
  GIT_COMMITTER_NAME: 't',
  GIT_COMMITTER_EMAIL: 't@example.invalid',
});
vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
export const worker = await import('../../src/worker/main');

export const base = realpathSync(mkdtempSync(join(tmpdir(), 'repo-deck-worker-')));
afterAll(() => rmSync(base, { recursive: true, force: true, maxRetries: 5 }));

export const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

export const write = (dir: string, file: string, text: string): void => {
  writeFileSync(join(dir, file), text);
};

// Stacks `count` commits that each rewrite `file` with its index, in one git process (a commit per process takes seconds).
export const commitSeries = (dir: string, file: string, count: number): void => {
  const data = (text: string): string => `data ${Buffer.byteLength(text)}\n${text}\n`;
  const tip = git(dir, 'rev-parse', 'HEAD');
  const stream = Array.from(
    { length: count },
    (_, i) =>
      `commit refs/heads/main\ncommitter t <t@example.invalid> ${1_700_000_000 + i} +0000\n${data(`change ${i}`)}` +
      `${i === 0 ? `from ${tip}\n` : ''}M 100644 inline ${file}\n${data(`${i}\n`)}`,
  ).join('');
  execFileSync('git', ['fast-import', '--quiet'], { cwd: dir, input: stream });
  git(dir, 'reset', '-q', '--hard');
};

export const repo = (dir: string): string => {
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  write(dir, 'a.txt', 'a\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'init');
  return dir;
};

let seq = 0;
export const folder = (): string => {
  const dir = join(base, `case-${++seq}`);
  mkdirSync(dir);
  return dir;
};

export const mount = async (
  ws: string,
  settings: Record<string, string> = {},
  results: Record<string, unknown> = {},
): Promise<TestWorker> => {
  const host = mockHost({
    settings: { trustedDirs: base, ...settings },
    results: {
      'workspace.readContext': { workspaceId: 'w1', displayName: 'ws', branch: 'main', terminals: [] },
      'workspace.list': {
        workspaces: [{ id: 'w1', kind: 'folder', name: 'ws', path: ws, branch: 'main', hostId: 'local' }],
        truncated: false,
      },
      'workspace.open': { opened: true },
      'statusBar.update': { ok: true },
      'editor.open': { opened: true },
      'agents.list': {
        agents: [{ terminalId: 't1', title: null, agent: 'claude', state: 'done', stateStartedAt: 0 }],
      },
      'terminal.sendText': { accepted: true },
      ...results,
    },
  });
  const mounted = await mountWorker(worker, { host });
  // The worker scans on activation and reports it to the status bar: a test must not race that scan.
  await vi.waitFor(() => assert.equal(host.callsOf('statusBar.update').length > 0, true), { timeout: 30_000 });
  return mounted;
};
