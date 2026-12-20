import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { MATRIX_CASES } from '../../tests/fixtures/diff-controls.ts';

const [input, output] = process.argv.slice(2);
if (input === undefined || output === undefined || process.argv.length !== 4) {
  throw new Error('Usage: node tools/testing/diff-matrix.mjs <vitest-results.json> <matrix.md>');
}
if (resolve(input) === resolve(output)) throw new Error('Input and output must be different files');

const run = JSON.parse(readFileSync(input, 'utf8'));
if (run === null || typeof run !== 'object' || typeof run.success !== 'boolean' || !Array.isArray(run.testResults)) {
  throw new Error('Invalid Vitest JSON: expected success and testResults');
}

const names = new Set(MATRIX_CASES.map((c) => c.name));
const results = new Map();
const statuses = new Map([
  ['passed', 'passed'],
  ['failed', 'failed'],
  ['pending', 'skipped'],
  ['skipped', 'skipped'],
  ['todo', 'skipped'],
]);
for (const file of run.testResults) {
  if (
    file === null ||
    typeof file !== 'object' ||
    typeof file.name !== 'string' ||
    !Array.isArray(file.assertionResults)
  ) {
    throw new Error('Invalid Vitest JSON: expected a file name and assertionResults');
  }
  if (!/(?:^|\/)tests\/core\/diff-controls\.test\.ts$/.test(file.name.replaceAll('\\', '/'))) continue;
  for (const assertion of file.assertionResults) {
    if (assertion === null || typeof assertion !== 'object' || typeof assertion.fullName !== 'string') {
      throw new Error('Invalid Vitest JSON: expected an assertion fullName');
    }
    if (!names.has(assertion.fullName)) continue;
    const status = statuses.get(assertion.status);
    if (status === undefined) throw new Error(`Unsupported status: ${assertion.status}`);
    if (results.has(assertion.fullName)) throw new Error(`Duplicate result: ${assertion.fullName}`);
    results.set(assertion.fullName, status);
  }
}

const rows = MATRIX_CASES.map(({ name, state, expected }) => ({
  state,
  expected,
  status: expected === undefined ? 'undefined' : (results.get(name) ?? 'unexecuted'),
}));
const count = (status) => rows.filter((row) => row.status === status).length;
const markdown = [
  '# Diff behavior matrix',
  '',
  `Run: ${run.success ? 'passed' : 'failed'} (overall Vitest result).`,
  '',
  `Passed: ${count('passed')}; Failed: ${count('failed')}; Skipped: ${count('skipped')}; Unexecuted: ${count('unexecuted')}; Undefined: ${count('undefined')}.`,
  '',
  'Source: tests/core/diff-controls.test.ts. Expectations: tests/fixtures/diff-controls.ts.',
  '',
  'Results describe the supplied run; regenerate from the same checkout after changes. Missing results are not passes. This covers the pure controls decision, not DOM wiring or visual appearance.',
  '',
  'Views: open = Text / Rendered; rendered-disabled = Rendered disabled; none = no view choice. Effective layout: fixed = no Split / Unified choice.',
  '',
  '| File kind | Sides | View | Completeness | Layout | Expected body | Expected views | Effective layout | Result |',
  '|---|---|---|---|---|---|---|---|---|',
  ...rows.map(
    ({ state, expected, status }) =>
      `| ${[
        state.file,
        state.sides,
        state.view,
        state.incomplete ? 'cut' : 'whole',
        state.mode,
        expected?.body ?? '—',
        expected?.views ?? '—',
        expected?.layout ?? '—',
        status,
      ].join(' | ')} |`,
  ),
  '',
].join('\n');
writeFileSync(output, markdown);
