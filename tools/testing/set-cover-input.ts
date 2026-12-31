import { idOf, type Row } from './ledger-coverage.ts';
import type { CoverInput } from './set-cover.ts';

export type KillMatrixReport = {
  readonly files: Readonly<
    Record<
      string,
      {
        readonly mutants: readonly {
          readonly id: string;
          readonly status: string;
          readonly killedBy: readonly string[];
        }[];
      }
    >
  >;
  readonly killMatrix: {
    readonly observations: readonly { readonly test: string; readonly incomplete: number }[];
  };
};

export type CostFile = { readonly file: string; readonly tests: number; readonly durationMs: number };

export type CoverInputSource = {
  readonly report: KillMatrixReport;
  readonly costFiles: readonly CostFile[];
  readonly ledger: readonly Row[];
};

// Mutants that no test could have killed are left out; the rest are targets.
export const EXECUTED = ['Killed', 'Survived', 'NoCoverage', 'Timeout'];

export const fileOf = (testId: string): string => testId.split('#')[0] ?? '';
const titleOf = (testId: string): string => testId.slice(testId.indexOf('#') + 1);

// The cost report only has file times, so a test costs its file's time divided by the number of tests in the file.
export const costFileResolver =
  (costFiles: readonly CostFile[]): ((test: string) => CostFile | undefined) =>
  (test) =>
    costFiles.find((c) => c.file.endsWith(`/${fileOf(test)}`));

export const costResolver = (costFiles: readonly CostFile[]): ((test: string) => number | undefined) => {
  const costFileOf = costFileResolver(costFiles);
  return (test) => {
    const costFile = costFileOf(test);
    return costFile === undefined ? undefined : costFile.durationMs / Math.max(costFile.tests, 1);
  };
};

// Only a Killed mutant has killers, and an incomplete test is not counted as one. Everything else is a target nobody covers.
export const coverInput = ({ report, costFiles, ledger }: CoverInputSource): { readonly input: CoverInput } => {
  const incomplete = new Set(report.killMatrix.observations.filter((o) => o.incomplete > 0).map((o) => o.test));
  const targets = new Map<string, readonly string[]>(
    Object.entries(report.files).flatMap(([file, { mutants }]) =>
      mutants
        .filter((m) => EXECUTED.includes(m.status))
        .map((m): [string, readonly string[]] => [
          `${file}#${m.id}`,
          m.status === 'Killed' ? m.killedBy.filter((test) => !incomplete.has(test)) : [],
        ]),
    ),
  );

  const costOf = costResolver(costFiles);

  const observed = report.killMatrix.observations.map((o) => o.test);
  const protectedTests = new Set(
    observed.filter((test) =>
      ledger.some((row) => `tests/${row.file}` === fileOf(test) && row.id === idOf(titleOf(test))),
    ),
  );
  const needed = new Set([...[...targets.values()].flat(), ...protectedTests]);
  const costs = new Map(
    [...needed].flatMap((test) => {
      const cost = costOf(test);
      return cost === undefined ? [] : [[test, cost] as const];
    }),
  );
  return { input: { targets, costs, protectedTests } };
};
