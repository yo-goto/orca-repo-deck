import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform, arch } from 'node:os';
import { join, relative, resolve } from 'node:path';

import { isBusy } from '../testing/machine-load.ts';

import { budgetWarnings, parseBudget, type Totals } from './test-budget.ts';

export type VitestResult = {
  readonly testResults: readonly {
    readonly name: string;
    readonly startTime: number;
    readonly endTime: number;
    readonly assertionResults: readonly unknown[];
  }[];
};

export type Conditions = Readonly<Record<string, string | number | undefined>>;

export type Report = {
  readonly measuredAt: string;
  readonly conditions: Conditions;
  readonly totals: Totals;
  // One-minute load average read before the run, so the run's own load is not in it
  readonly loadBefore?: number;
  // Set only when the previous run was measured under the same conditions
  readonly previousTotals?: Totals;
  readonly files: readonly {
    readonly file: string;
    readonly tests: number;
    readonly durationMs: number;
    readonly deltaMs?: number;
  }[];
};

// A delta is only meaningful against a baseline measured under the same conditions.
export const summarize = (
  result: VitestResult,
  conditions: Conditions,
  baseline?: Report,
  loadBefore?: number,
): Report => {
  const comparable = baseline !== undefined && JSON.stringify(baseline.conditions) === JSON.stringify(conditions);
  const files = result.testResults
    .map((file) => {
      const durationMs = file.endTime - file.startTime;
      const entry = { file: file.name, tests: file.assertionResults.length, durationMs };
      const previous = comparable ? baseline.files.find((old) => old.file === file.name) : undefined;
      return previous ? { ...entry, deltaMs: durationMs - previous.durationMs } : entry;
    })
    .sort((a, b) => b.durationMs - a.durationMs);
  const totals = {
    tests: files.reduce((sum, file) => sum + file.tests, 0),
    durationMs: files.reduce((sum, file) => sum + file.durationMs, 0),
  };
  const previousTotals = comparable ? baseline.totals : undefined;
  return {
    measuredAt: new Date().toISOString(),
    conditions,
    totals,
    ...(loadBefore !== undefined && { loadBefore }),
    ...(previousTotals && { previousTotals }),
    files,
  };
};

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

const BUDGET_PATH = join(import.meta.dirname, 'test-budget.json');

const budgetLines = (report: Report): readonly string[] => {
  const parsed = parseBudget(readJson<unknown>(BUDGET_PATH));
  if (!parsed.ok) return ['Budget: tools/dev/test-budget.json is invalid'];
  const warnings = budgetWarnings(report.totals, report.previousTotals, parsed.budget);
  if (warnings.length === 0) return [];
  return warnings.map(
    (warning) =>
      `Budget warning: ${warning.metric} grew ${warning.growthPercent}% (threshold ${warning.thresholdPercent}%)`,
  );
};

const busyLine = (loadBefore: number | undefined): readonly string[] =>
  loadBefore !== undefined && isBusy(loadBefore, cpus().length)
    ? [
        `Load warning: the machine was busy before the run (load ${loadBefore} on ${cpus().length} CPUs), so the times can be 2 to 6 times too long. Measure again when it is idle.`,
      ]
    : [];

const main = (args: readonly string[]): void => {
  const [input = '', directory = '', selection = '', coverage = '', timeout = '', load = ''] = args;
  const loadBefore = load === '' || Number.isNaN(Number(load)) ? undefined : Number(load);
  const conditions: Conditions = {
    runner: 'vitest',
    node: process.version,
    platform: platform(),
    arch: arch(),
    cpu: cpus()[0]?.model,
    workers: cpus().length,
    selection,
    coverage,
    timeout,
    lockfile: readFileSync('pnpm-lock.yaml', 'utf8'),
    config: readFileSync('vitest.config.mts', 'utf8'),
  };
  mkdirSync(directory, { recursive: true });
  // The report directory ignores itself, so no worktree needs a .gitignore entry for it.
  writeFileSync(join(directory, '.gitignore'), '*\n');
  const target = join(directory, 'latest.json');
  let baseline: Report | undefined;
  try {
    baseline = readJson<Report>(target);
  } catch {
    baseline = undefined;
  }
  const report = summarize(readJson<VitestResult>(input), conditions, baseline, loadBefore);
  writeFileSync(target, JSON.stringify(report, undefined, 2));
  const lines = [
    '# Test execution cost',
    '',
    `Measured: ${report.measuredAt}`,
    `Load before the run: ${loadBefore ?? 'unknown'}`,
    `Conditions: Node ${process.version}; ${platform()}/${arch()}; ${cpus()[0]?.model ?? 'unknown CPU'}; CPUs ${cpus().length}; tests ${selection || 'all'}; coverage ${coverage}; timeout ${timeout}s`,
    '',
    '| File | Tests | Time (ms) | Delta (ms) |',
    '| --- | ---: | ---: | ---: |',
    ...report.files.map(
      (file) =>
        `| ${relative(process.cwd(), file.file)} | ${file.tests} | ${file.durationMs} | ${file.deltaMs ?? 'unknown'} |`,
    ),
  ];
  const budget = [...budgetLines(report), ...busyLine(loadBefore)];
  writeFileSync(
    join(directory, 'latest.md'),
    [...lines, ...(budget.length > 0 ? ['', ...budget] : [])].join('\n') + '\n',
  );
  for (const line of budget) console.log(line);
  console.log(`Test cost report: ${join(directory, 'latest.md')}`);
};

if (process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  main(process.argv.slice(2));
}
