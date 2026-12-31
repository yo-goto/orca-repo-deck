import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { parseLedger } from './ledger-coverage.ts';
import { renderReport } from './report-view.ts';
import type { SourceInfo } from './report-view.ts';
import type { CostFile, KillMatrixReport } from './set-cover-input.ts';

// Usage: report-view-cli.ts [<out.html>] [--matrix <mutation.json[.gz]>] [--costs <.test-cost/latest.json>] (from the repo root)
// The default output is ignored by git. A source that is not given, or not found, is drawn as missing.
const DEFAULT_OUT = 'out/report/report-view.html';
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

type CostsFile = {
  readonly measuredAt: string;
  readonly loadBefore?: number;
  readonly conditions: { readonly workers?: number };
  readonly files: readonly CostFile[];
};
const costs = costsPath === undefined ? undefined : (JSON.parse(readFileSync(costsPath, 'utf8')) as CostsFile);

// The kill matrix has no commit of its own. The run that made it may have left `commit.txt` beside it or one folder up.
const matrixCommit = (path: string): string | undefined => {
  const note = [join(dirname(path), 'commit.txt'), join(dirname(path), '..', 'commit.txt')].find((p) => existsSync(p));
  return note === undefined ? undefined : readFileSync(note, 'utf8').trim().slice(0, 7);
};

const sources: SourceInfo = {
  matrix:
    matrixPath === undefined
      ? undefined
      : { commit: matrixCommit(matrixPath), modifiedAt: statSync(matrixPath).mtime.toISOString() },
  costs:
    costs === undefined
      ? undefined
      : { measuredAt: costs.measuredAt, loadBefore: costs.loadBefore, cpus: costs.conditions.workers },
};

const html = renderReport({
  report: matrixPath === undefined ? undefined : readMatrix(matrixPath),
  costFiles: costs?.files,
  sources,
  ledger: ledgerPath === undefined ? undefined : parseLedger(readFileSync(ledgerPath, 'utf8')),
});
mkdirSync(dirname(resolve(out)), { recursive: true });
writeFileSync(out, html);
console.log(`wrote ${out} (${html.length} bytes)`);
