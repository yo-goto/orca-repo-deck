import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { parseLedger } from './ledger-coverage.ts';
import { renderReport } from './report-view.ts';
import type { CostFile, KillMatrixReport } from './set-cover-input.ts';

// Usage: report-view-cli.ts [<out.html>] [--matrix <mutation.json[.gz]>] [--costs <.test-cost/latest.json>] (from the repo root)
// The default output is ignored by git. A source that is not given, or not found, is drawn as missing.
const DEFAULT_OUT = 'tools/testing/out/report-view.html';
const args = process.argv.slice(2);
const out = args[0] === undefined || args[0].startsWith('--') ? DEFAULT_OUT : args[0];
const option = (name: string): string | undefined => args[args.indexOf(name) + 1];
const found = (path: string | undefined): string | undefined =>
  path !== undefined && existsSync(path) ? path : undefined;

const matrixPath = found(args.includes('--matrix') ? option('--matrix') : undefined);
const costsPath = found(
  args.includes('--costs') ? option('--costs') : join(process.cwd(), '.test-cost', 'latest.json'),
);
const ledgerPath = found(join(process.cwd(), 'docs/invariants.md'));

const readMatrix = (path: string): KillMatrixReport => {
  const raw = readFileSync(path);
  return JSON.parse((path.endsWith('.gz') ? gunzipSync(raw) : raw).toString('utf8')) as KillMatrixReport;
};

const html = renderReport({
  report: matrixPath === undefined ? undefined : readMatrix(matrixPath),
  costFiles:
    costsPath === undefined
      ? undefined
      : (JSON.parse(readFileSync(costsPath, 'utf8')) as { files: readonly CostFile[] }).files,
  ledger: ledgerPath === undefined ? undefined : parseLedger(readFileSync(ledgerPath, 'utf8')),
});
mkdirSync(dirname(resolve(out)), { recursive: true });
writeFileSync(out, html);
console.log(`wrote ${out} (${html.length} bytes)`);
