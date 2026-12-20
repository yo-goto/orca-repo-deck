import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..');
const SCRIPT = join(ROOT, 'tools/testing/test-guarantees.mjs');
const FILE = 'core/sample-properties.test.ts';
const TITLES = {
  alpha: 'invariant: alpha: keeps a | b <safe> & [label]',
  beta: 'invariant: beta: refuses invalid input',
  gamma: 'invariant: gamma: preserves the ordering',
  delta: 'invariant: delta: retains every entry',
};
const LEDGER = [
  '# Invariants ledger',
  '| Invariant | Test file (under `tests/`) |',
  '|---|---|',
  ...Object.keys(TITLES).map((id) => `| ${id} | ${FILE} |`),
].join('\n');
const SOURCE = [
  'throw new Error("the report must not execute test code");',
  ...Object.values(TITLES).map((title) => `test(${JSON.stringify(title)}, () => {});`),
].join('\n');

const withProject = (body: (root: string) => void) => {
  const dir = mkdtempSync(join(tmpdir(), 'guarantees report-'));
  try {
    mkdirSync(join(dir, 'docs'));
    mkdirSync(join(dir, 'tests/core'), { recursive: true });
    writeFileSync(join(dir, 'docs/invariants.md'), LEDGER);
    writeFileSync(join(dir, 'tests', FILE), SOURCE);
    body(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const runReport = (root: string, input: unknown) => {
  const dir = mkdtempSync(join(tmpdir(), 'guarantees-output-'));
  try {
    const result = join(dir, 'results with spaces.json');
    const output = join(dir, 'report.md');
    writeFileSync(result, JSON.stringify(input));
    const run = spawnSync(process.execPath, [SCRIPT, result, output], {
      cwd: root,
      encoding: 'utf8',
      timeout: 10_000,
    });
    return {
      status: run.status,
      stderr: run.stderr,
      markdown: run.status === 0 ? readFileSync(output, 'utf8') : '',
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const resultFile = (root: string, assertionResults: readonly unknown[]) => ({
  name: join(root, 'tests', FILE),
  assertionResults,
});

test('guarantees: lists every invariant with its description and source', () => {
  withProject((root) => {
    const report = runReport(root, { success: true, startTime: 0, testResults: [] });
    assert.equal(report.status, 0, report.stderr);
    assert.match(report.markdown, /Passed: 0; Failed: 0; Skipped: 0; Unexecuted: 4/);
    assert.match(report.markdown, /Run started: 1970-01-01T00:00:00.000Z/);
    assert.match(report.markdown, /\| alpha \| keeps a &#124; b &lt;safe&gt; &amp; &#91;label&#93; \|/);
    assert.match(report.markdown, /sample-properties\.test\.ts#L2/);
    assert.match(report.markdown, /guarantees%20report-/);
    assert.match(report.markdown, /results%20with%20spaces\.json/);
    assert.equal(report.markdown.split('\n').filter((line) => line.startsWith('| ')).length, 5);
  });
});

test('guarantees: missing and failed executions are not verified', () => {
  withProject((root) => {
    const report = runReport(root, {
      success: false,
      testResults: [
        resultFile(root, [
          { title: TITLES.alpha, fullName: `suite ${TITLES.alpha}`, status: 'passed' },
          { title: TITLES.beta, fullName: TITLES.beta, status: 'failed' },
          { title: TITLES.gamma, fullName: TITLES.gamma, status: 'pending' },
          { title: 'invariant: delta: previous description', status: 'passed' },
        ]),
        { name: join(root, 'other', FILE), assertionResults: [{ title: TITLES.delta, status: 'passed' }] },
      ],
    });
    assert.equal(report.status, 0, report.stderr);
    assert.match(report.markdown, /Run: failed/);
    assert.match(report.markdown, /Passed: 1; Failed: 1; Skipped: 1; Unexecuted: 1/);
    assert.match(report.markdown, /\| beta \| refuses invalid input \| .* \| failed \|/);
    assert.match(report.markdown, /\| delta \| retains every entry \| .* \| unexecuted \|/);
  });
});

test('guarantees: rejects inconsistent or ambiguous invariant references', () => {
  for (const [ledger, source] of [
    [LEDGER + `\n| missing | ${FILE} |`, SOURCE],
    [LEDGER + `\n| alpha | ${FILE} |`, SOURCE],
    [LEDGER.replace(`| delta | ${FILE} |`, ''), SOURCE],
    [LEDGER.replace(`| delta | ${FILE} |`, '| broken row'), SOURCE],
    ['# Empty ledger', SOURCE],
    [LEDGER, SOURCE + `\ntest(${JSON.stringify(TITLES.alpha)}, () => {});`],
    [LEDGER, SOURCE + '\ntest(dynamicTitle, () => {});'],
  ]) {
    assert.ok(ledger !== undefined && source !== undefined);
    withProject((root) => {
      writeFileSync(join(root, 'docs/invariants.md'), ledger);
      writeFileSync(join(root, 'tests', FILE), source);
      const report = runReport(root, { success: true, testResults: [] });
      assert.notEqual(report.status, 0);
      assert.match(report.stderr, /Invalid invariant ledger|Unsupported property test|Duplicate invariant/);
    });
  }
});

test('guarantees: rejects invalid and duplicate execution results', () => {
  withProject((root) => {
    const passed = { title: TITLES.alpha, status: 'passed' };
    for (const input of [
      null,
      {},
      { success: true, testResults: [{}] },
      { success: true, testResults: [resultFile(root, [null])] },
      { success: true, testResults: [resultFile(root, [{ title: TITLES.alpha, status: 'unknown' }])] },
      { success: true, testResults: [resultFile(root, [passed, passed])] },
      { success: true, testResults: [resultFile(root, [passed]), resultFile(root, [passed])] },
    ]) {
      const report = runReport(root, input);
      assert.notEqual(report.status, 0);
      assert.match(report.stderr, /Invalid Vitest JSON|Duplicate result|Unsupported status/);
    }
  });
});

test('guarantees: reads the real Vitest JSON reporter', () => {
  const dir = mkdtempSync(join(tmpdir(), 'guarantees-vitest-'));
  try {
    const output = join(dir, 'vitest.json');
    const run = spawnSync(
      join(ROOT, 'node_modules/.bin/vitest'),
      ['run', 'tests/core/summary-properties.test.ts', '--reporter=json', `--outputFile=${output}`],
      { cwd: ROOT, encoding: 'utf8', timeout: 30_000 },
    );
    assert.equal(run.status, 0, run.stderr);
    const results: unknown = JSON.parse(readFileSync(output, 'utf8'));
    const report = runReport(ROOT, results);
    assert.equal(report.status, 0, report.stderr);
    const ids = [...readFileSync(join(ROOT, 'docs/invariants.md'), 'utf8').matchAll(/^\| ([a-z0-9-]+) \|/gm)];
    assert.equal(report.markdown.split('\n').filter((line) => line.startsWith('| ')).length, ids.length + 1);
    for (const [, id] of ids) assert.ok(report.markdown.includes(`| ${id} |`));
    assert.match(report.markdown, /Passed: 4; Failed: 0; Skipped: 0;/);
    assert.match(report.markdown, /\| summary-empty-is-zero \| summarize: no repos count as zero \| .* \| passed \|/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
