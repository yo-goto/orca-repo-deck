import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'vitest';

const SCRIPT = join(import.meta.dirname, '..', '..', 'tools/testing/trace-check.mjs');

const report = (lines: readonly string[]) => {
  const dir = mkdtempSync(join(tmpdir(), 'trace check-'));
  try {
    const input = join(dir, 'calls.jsonl');
    const output = join(dir, 'report.md');
    writeFileSync(input, lines.map((line) => `${line}\n`).join(''));
    const run = spawnSync(process.execPath, [SCRIPT, input, output], { encoding: 'utf8', timeout: 10_000 });
    const markdown = existsSync(output) ? readFileSync(output, 'utf8') : '';
    return { status: run.status, stdout: run.stdout, stderr: run.stderr, markdown };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

type Request = { readonly name: string; readonly path?: string; readonly outcome?: 'ok' | 'refused' | 'threw' };

const record = (test: string, requests: readonly (string | Request)[]) =>
  JSON.stringify({
    file: 'tests/panel/a.test.ts',
    test,
    requests: requests.map((r) => (typeof r === 'string' ? { name: r } : r)),
  });

test('trace check: the summary counts allowed, forbidden and undetermined writes', () => {
  const { markdown } = report([
    record('stages', ['file.stage', 'repo.status']),
    record('forgets to read', ['repo.commit']),
    record('unanswered switch', ['repo.switch']),
  ]);
  assert.match(markdown, /Traces: 3\. Writes checked: 3\. Allowed: 1\. Forbidden: 1\. Undetermined: 1\./);
});

test('trace check: a forbidden write is listed with its test and trace', () => {
  const { markdown } = report([record('forgets to read', ['repo.files', 'repo.commit'])]);
  assert.match(
    markdown,
    /\| forbidden \| `repo\.commit` \| `repo\.status` \| tests\/panel\/a\.test\.ts › forgets to read \| repo\.files → repo\.commit \|/,
  );
});

test('trace check: a forbidden write fails the run but still writes the report', () => {
  const { status, stdout, markdown } = report([record('forgets to read', ['repo.commit'])]);
  assert.equal(status, 1);
  assert.match(stdout, /Forbidden: 1\./);
  assert.match(markdown, /\| forbidden \| `repo\.commit`/);
});

test('trace check: undetermined writes alone do not fail the run', () => {
  const { status, stdout } = report([record('unanswered switch', ['repo.switch'])]);
  assert.equal(status, 0);
  assert.match(stdout, /Undetermined: 1\./);
});

test('trace check: traces without writes produce no problem rows', () => {
  const { markdown } = report([record('reads only', ['repos.list', 'repo.files'])]);
  assert.match(markdown, /Writes checked: 0\./);
  assert.match(markdown, /No forbidden or undetermined writes\./);
});

test('trace check: a malformed call record is rejected', () => {
  const { status, stderr } = report(['{"file":"a.test.ts"}']);
  assert.notEqual(status, 0);
  assert.match(stderr, /Invalid call record at line 1/);
});

test('trace check: the outcome and the repository decide the verdict', () => {
  const { markdown } = report([
    record('refused switch', [{ name: 'repo.switch', path: '/r/a', outcome: 'refused' }]),
    record('switch without a list', [{ name: 'repo.switch', path: '/r/a', outcome: 'ok' }]),
    record('stage then another repo', [
      { name: 'file.stage', path: '/r/a', outcome: 'ok' },
      { name: 'repo.status', path: '/r/b' },
    ]),
  ]);
  assert.match(markdown, /Writes checked: 3\. Allowed: 1\. Forbidden: 2\. Undetermined: 0\./);
  assert.match(markdown, /switch without a list \| repo\.switch\(\/r\/a\) \|/);
  assert.match(markdown, /file\.stage\(\/r\/a\) → repo\.status\(\/r\/b\)/);
});

test('trace check: the old record of request names is rejected', () => {
  const { status, stderr } = report([JSON.stringify({ file: 'a.test.ts', test: 't', requests: ['file.stage'] })]);
  assert.notEqual(status, 0);
  assert.match(stderr, /Invalid call record at line 1/);
});
