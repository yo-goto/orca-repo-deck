import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { parseLedger } from './ledger-coverage.ts';
import { coverInput, type CostFile, type KillMatrixReport } from './set-cover-input.ts';
import { setCover, substitutesFor, tierFor, type Tier } from './set-cover.ts';

// Usage: set-cover-candidates.ts <mutation.json[.gz]> [--costs <.test-cost/latest.json>] [--list] [--all] [--file <tests/...test.ts>]
const args = process.argv.slice(2);
const [reportPath = ''] = args;
const costsAt = args.indexOf('--costs');
const costsPath = costsAt >= 0 ? (args[costsAt + 1] ?? '') : join(process.cwd(), '.test-cost', 'latest.json');

const fileAt = args.indexOf('--file');
const onlyFile = fileAt >= 0 ? args[fileAt + 1] : undefined;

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
const tiers = new Map<string, Tier>(
  result.candidates.map((test) => [test, tierFor({ targets: input.targets, kept: result.kept, candidate: test })]),
);
const countOf = (tier: Tier) => [...tiers.values()].filter((t) => t === tier).length;
console.log(
  `  strong: ${countOf('strong')} (one kept test of the same layer kills all of it), ` +
    `check: ${countOf('check')} (thin evidence or another layer), reference: ${countOf('reference')} (only several kept tests together)`,
);

const shown = result.candidates.filter(
  (test) =>
    (args.includes('--all') || tiers.get(test) !== 'reference') &&
    (onlyFile === undefined || test.startsWith(`${onlyFile}#`)),
);
const nameOf = (test: string): string => test.slice(test.indexOf('#') + 1);
if (args.includes('--list') || onlyFile !== undefined) {
  for (const test of shown) {
    const { kills, substitutes } = substitutesFor({
      targets: input.targets,
      kept: result.kept,
      candidate: test,
      limit: 3,
    });
    console.log(`  [${tiers.get(test)}] ${test} (kills ${kills})`);
    for (const s of substitutes) console.log(`    shares ${s.shared}: ${s.test}`);
    if (substitutes.length === 0) console.log(`    no kept test shares its targets: ${nameOf(test)}`);
  }
} else {
  for (const [file, tests] of Map.groupBy(shown, (test) => test.split('#')[0] ?? '')) {
    console.log(`  ${file} (${tests.length})`);
  }
  console.log('  Pass --list or --file <test file> to see what kills the same targets, --all to include reference.');
}
