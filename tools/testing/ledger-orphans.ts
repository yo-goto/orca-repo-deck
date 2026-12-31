import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { allTests, ledgerCoverage, parseLedger } from './ledger-coverage.ts';

const listAll = process.argv.includes('--list');
const root = process.cwd();
const { orphans, unverified } = ledgerCoverage(
  parseLedger(readFileSync(join(root, 'docs/invariants.md'), 'utf8')),
  allTests(join(root, 'tests')),
);

console.log(
  `Ledger coverage: ${orphans.length} tests without an invariant, ${unverified.length} invariants without a test`,
);
for (const row of unverified) console.log(`  unverified: ${row.id} (${row.file})`);
if (listAll) {
  for (const { file, title } of orphans) console.log(`  orphan: ${file}: ${title}`);
} else {
  const perFile = Map.groupBy(orphans, (o) => o.file);
  for (const [file, items] of perFile) console.log(`  orphan: ${file} (${items.length})`);
  console.log('  Pass --list to print every test name. An orphan is a place to look, not a test to delete.');
}
