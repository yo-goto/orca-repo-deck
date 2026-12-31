import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { parseLedger } from './ledger-coverage.ts';
import { coverInput, type CostFile, type KillMatrixReport } from './set-cover-input.ts';
import { setCover } from './set-cover.ts';

// Usage: set-cover-candidates.ts <mutation.json[.gz]> [--costs <.test-cost/latest.json>] [--list]
const args = process.argv.slice(2);
const [reportPath = ''] = args;
const costsAt = args.indexOf('--costs');
const costsPath = costsAt >= 0 ? (args[costsAt + 1] ?? '') : join(process.cwd(), '.test-cost', 'latest.json');

const readReport = (path: string): KillMatrixReport => {
  const raw = readFileSync(path);
  return JSON.parse((path.endsWith('.gz') ? gunzipSync(raw) : raw).toString('utf8')) as KillMatrixReport;
};

const { input } = coverInput({
  report: readReport(reportPath),
  costFiles: (JSON.parse(readFileSync(costsPath, 'utf8')) as { files: readonly CostFile[] }).files,
  ledger: parseLedger(readFileSync(join(process.cwd(), 'docs/invariants.md'), 'utf8')),
});

const result = setCover(input);
if (!result.ok) {
  console.log(`Missing cost for ${result.error.tests.length} tests (no entry in ${costsPath}):`);
  for (const test of result.error.tests.slice(0, 20)) console.log(`  ${test}`);
  process.exit(1);
}

const total = (tests: readonly string[]) => tests.reduce((sum, test) => sum + (input.costs.get(test) ?? 0), 0);
const considered = result.kept.length + result.candidates.length;
console.log(`Targets: ${input.targets.size} (uncovered: ${result.uncovered.length}, not counted as covered)`);
console.log(`Tests that kill something or are protected: ${considered}`);
console.log(
  `Kept: ${result.kept.length} (${result.protectedKept.length} protected), cost ${Math.round(result.keptCost)} ms`,
);
console.log(
  `Candidates for review: ${result.candidates.length}, cost ${Math.round(total(result.candidates))} ms. ` +
    'A candidate is a place to look, not a test to delete.',
);
const perFile = Map.groupBy(result.candidates, (test) => test.split('#')[0] ?? '');
if (args.includes('--list')) {
  for (const test of result.candidates) console.log(`  candidate: ${test}`);
} else {
  for (const [file, tests] of perFile) console.log(`  candidate: ${file} (${tests.length})`);
  console.log('  Pass --list to print every test name.');
}
