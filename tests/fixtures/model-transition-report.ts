export const OPERATIONS = [
  'scanned',
  'switched',
  'select',
  'filesLoading',
  'filesLoaded:current',
  'filesLoaded:stale',
  'filesFailed:current',
  'filesFailed:stale',
] as const;
const STATES = ['loading', 'ready', 'failed'] as const;

export const transitionReport = (traces: readonly (readonly string[])[]): string => {
  const observed = new Set(traces.flat());
  return [
    '# Panel model transitions',
    '',
    'Seed: 20261221; numRuns: 300; maximum generated steps: 40. Explicit regression examples also execute.',
    'Reproduce: MODEL_TRANSITION_REPORT=/tmp/model-transitions.md nu repo-deck/scripts/check.nu dev --tests tests/core/model-properties.test.ts',
    '',
    'Projection: files loading state only. Other panel state is omitted. Unobserved does not mean unreachable. Generated operations alone are not coverage. Assertions check the reference request model separately; this report is execution evidence, not a correctness proof.',
    '',
    `Defined operations in scope: ${OPERATIONS.join(', ')}`,
    '',
    '| Before | Operation | After | Observation |',
    '|---|---|---|---|',
    ...STATES.flatMap((before) =>
      OPERATIONS.flatMap((op) =>
        STATES.map((after) => {
          const key = `${before} / ${op} / ${after}`;
          return `| ${before} | ${op} | ${after} | ${observed.has(key) ? 'visited' : 'unverified'} |`;
        }),
      ),
    ),
    '',
    '## Observed paths involving workspace switches, failures or responses',
    '',
    ...traces
      .filter((trace) => trace.some((step) => /switched|scanned|filesFailed|filesLoaded/.test(step)))
      .map((trace, index) => `${index + 1}. ${trace.join(' → ')}`),
    '',
  ].join('\n');
};
