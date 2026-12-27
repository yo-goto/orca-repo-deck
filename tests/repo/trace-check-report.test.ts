import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
    return { status: run.status, stderr: run.stderr, markdown: run.status === 0 ? readFileSync(output, 'utf8') : '' };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const record = (test: string, requests: readonly string[]) =>
  JSON.stringify({ file: 'tests/panel/a.test.ts', test, requests });

test('trace check: the summary counts allowed, forbidden and undetermined writes', () => {
  const { status, markdown } = report([
    record('stages', ['file.stage', 'repo.status']),
    record('forgets to read', ['repo.commit']),
    record('refused switch', ['repo.switch']),
  ]);
  assert.equal(status, 0);
  assert.match(markdown, /Traces: 3\. Writes checked: 3\. Allowed: 1\. Forbidden: 1\. Undetermined: 1\./);
});

test('trace check: a forbidden write is listed with its test and trace', () => {
  const { markdown } = report([record('forgets to read', ['repo.files', 'repo.commit'])]);
  assert.match(
    markdown,
    /\| forbidden \| `repo\.commit` \| `repo\.status` \| tests\/panel\/a\.test\.ts › forgets to read \| repo\.files → repo\.commit \|/,
  );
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
