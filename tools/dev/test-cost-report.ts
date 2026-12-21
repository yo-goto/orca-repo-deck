import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform, arch } from 'node:os';
import { join, relative, resolve } from 'node:path';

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
  readonly files: readonly {
    readonly file: string;
    readonly tests: number;
    readonly durationMs: number;
    readonly deltaMs?: number;
  }[];
};

// A delta is only meaningful against a baseline measured under the same conditions.
export const summarize = (result: VitestResult, conditions: Conditions, baseline?: Report): Report => {
  const comparable = baseline !== undefined && JSON.stringify(baseline.conditions) === JSON.stringify(conditions);
  const files = result.testResults
    .map((file) => {
      const durationMs = file.endTime - file.startTime;
      const entry = { file: file.name, tests: file.assertionResults.length, durationMs };
      const previous = comparable ? baseline.files.find((old) => old.file === file.name) : undefined;
      return previous ? { ...entry, deltaMs: durationMs - previous.durationMs } : entry;
    })
    .sort((a, b) => b.durationMs - a.durationMs);
  return { measuredAt: new Date().toISOString(), conditions, files };
};

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

const main = (args: readonly string[]): void => {
  const [input = '', directory = '', selection = '', coverage = '', timeout = ''] = args;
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
  const report = summarize(readJson<VitestResult>(input), conditions, baseline);
  writeFileSync(target, JSON.stringify(report, undefined, 2));
  const lines = [
    '# Test execution cost',
    '',
    `Measured: ${report.measuredAt}`,
    `Conditions: Node ${process.version}; ${platform()}/${arch()}; ${cpus()[0]?.model ?? 'unknown CPU'}; CPUs ${cpus().length}; tests ${selection || 'all'}; coverage ${coverage}; timeout ${timeout}s`,
    '',
    '| File | Tests | Time (ms) | Delta (ms) |',
    '| --- | ---: | ---: | ---: |',
    ...report.files.map(
      (file) =>
        `| ${relative(process.cwd(), file.file)} | ${file.tests} | ${file.durationMs} | ${file.deltaMs ?? 'unknown'} |`,
    ),
  ];
  writeFileSync(join(directory, 'latest.md'), lines.join('\n') + '\n');
  console.log(`Test cost report: ${join(directory, 'latest.md')}`);
};

if (process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  main(process.argv.slice(2));
}
