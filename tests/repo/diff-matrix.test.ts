import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'vitest';

import { MATRIX_CASES } from '../fixtures/diff-controls';

const ROOT = join(import.meta.dirname, '..', '..');
const SCRIPT = join(ROOT, 'tools/testing/diff-matrix.mjs');

const runReport = (input: unknown, script = SCRIPT) => {
  const dir = mkdtempSync(join(tmpdir(), 'diff-matrix-'));
  try {
    const result = join(dir, 'result.json');
    const output = join(dir, 'matrix.md');
    writeFileSync(result, JSON.stringify(input));
    const run = spawnSync(process.execPath, [script, result, output], { encoding: 'utf8', timeout: 10_000 });
    return {
      status: run.status,
      stderr: run.stderr,
      markdown: run.status === 0 ? readFileSync(output, 'utf8') : '',
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const resultFile = (assertionResults: readonly unknown[]) => ({
  name: join(ROOT, 'tests/core/diff-controls.test.ts'),
  assertionResults,
});

test('matrix: reports passed, failed, skipped, unexecuted and undefined cases', () => {
  const [passed, failed, skipped] = MATRIX_CASES;
  assert.ok(passed && failed && skipped);
  const input = {
    success: false,
    testResults: [
      resultFile([
        { fullName: passed.name, status: 'passed' },
        { fullName: failed.name, status: 'failed' },
        { fullName: skipped.name, status: 'pending' },
      ]),
    ],
  };
  const report = runReport(input);
  assert.equal(report.status, 0, report.stderr);
  assert.match(report.markdown, /Passed: 1; Failed: 1; Skipped: 1; Unexecuted: 77; Undefined: 0/);
  assert.match(report.markdown, /Run: failed/);
  assert.match(report.markdown, /\| text \| both \| text \| whole \| split \| table \| none \| split \| passed \|/);
  assert.equal(report.markdown.split('\n').filter((line) => line.startsWith('| ')).length, 81);

  const empty = runReport({ success: true, testResults: [] });
  assert.equal(empty.status, 0, empty.stderr);
  assert.match(empty.markdown, /Unexecuted: 80/);

  // A missing expectation must remain visible even though no matching test can run.
  const dir = mkdtempSync(join(tmpdir(), 'diff-matrix-undefined-'));
  try {
    mkdirSync(join(dir, 'tools/testing'), { recursive: true });
    mkdirSync(join(dir, 'tests/fixtures'), { recursive: true });
    const fixture = readFileSync(join(ROOT, 'tests/fixtures/diff-controls.ts'), 'utf8');
    const missing = fixture.replace(/^\s*\['text',\s*'both',\s*'text',\s*'whole',.*\n/m, '\n');
    assert.notEqual(missing, fixture);
    writeFileSync(join(dir, 'tests/fixtures/diff-controls.ts'), missing);
    const script = join(dir, 'tools/testing/diff-matrix.mjs');
    writeFileSync(script, readFileSync(SCRIPT));
    const undefinedReport = runReport({ success: true, testResults: [] }, script);
    assert.equal(undefinedReport.status, 0, undefinedReport.stderr);
    assert.match(undefinedReport.markdown, /Unexecuted: 78; Undefined: 2/);
    assert.match(undefinedReport.markdown, /\| text \| both \| text \| whole \| split \| — \| — \| — \| undefined \|/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('matrix: rejects malformed and duplicate results', () => {
  const first = MATRIX_CASES[0];
  assert.ok(first);
  const passed = { fullName: first.name, status: 'passed' };
  for (const input of [
    {},
    { success: true, testResults: [{}] },
    { success: true, testResults: [resultFile([{ fullName: first.name, status: 'unknown' }])] },
    { success: true, testResults: [resultFile([passed, passed])] },
    { success: true, testResults: [resultFile([passed]), resultFile([passed])] },
  ]) {
    const report = runReport(input);
    assert.notEqual(report.status, 0);
    assert.match(report.stderr, /Invalid Vitest JSON|Duplicate result|Unsupported status/);
  }
});

test('matrix: ignores results from other files and older expectations', () => {
  const first = MATRIX_CASES[0];
  assert.ok(first);
  const report = runReport({
    success: true,
    testResults: [
      { name: '/other.test.ts', assertionResults: [{ fullName: first.name, status: 'passed' }] },
      resultFile([{ fullName: first.name.replace(/ => .*/, ' => previous expectation'), status: 'passed' }]),
    ],
  });
  assert.equal(report.status, 0, report.stderr);
  assert.match(report.markdown, /Passed: 0; Failed: 0; Skipped: 0; Unexecuted: 80/);
});

test('matrix: renders all 80 cases from the real Vitest JSON reporter', () => {
  const dir = mkdtempSync(join(tmpdir(), 'diff-matrix-vitest-'));
  try {
    const output = join(dir, 'vitest.json');
    const run = spawnSync(
      join(ROOT, 'node_modules/.bin/vitest'),
      ['run', 'tests/core/diff-controls.test.ts', '--reporter=json', `--outputFile=${output}`],
      { cwd: ROOT, encoding: 'utf8', timeout: 30_000 },
    );
    assert.equal(run.status, 0, run.stderr);
    const results: unknown = JSON.parse(readFileSync(output, 'utf8'));
    const report = runReport(results);
    assert.equal(report.status, 0, report.stderr);
    assert.match(report.markdown, /Passed: 80; Failed: 0; Skipped: 0; Unexecuted: 0; Undefined: 0/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
