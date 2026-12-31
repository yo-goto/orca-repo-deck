// The texts of the verification report. `{0}`, `{1}` are filled in by the renderer.
// The Japanese texts are in report-view-ja.ts, which must have every key.
export const MESSAGES = {
  language: 'English',
  themeLabel: 'Switch between the light and dark colors',
  title: 'Verification report',
  navSummary: 'Summary',
  navMatrix: 'Specification × means',
  navHeatmap: 'Redundancy',
  summaryTitle: 'Summary',
  statTests: 'Tests (evidence of detection)',
  statIncomplete: 'Incomplete tests (left out)',
  statTiers: 'Protected / kept / candidate',
  statUncovered: 'Mutants no test detects',
  statGaps: 'Invariants without evidence',
  scatterTake: '{0} of {1} tests have no unique kills.',
  matrixTake:
    '{0} of {1} invariants have no evidence: {2} have no test in the kill matrix and {3} have no observed kills.',
  heatmapTake: '{0} pairs of test files have a similarity of {1} or more.',
  scatterLook: 'Slowest test files that have tests with no unique kills (up to {0})',
  fileTimeNote:
    'The time of the whole file, as measured. The cost of one test in the figure is this time divided by the number of tests.',
  matrixLook: 'Invariants without evidence',
  heatmapLook: 'Most alike pairs of test files (up to {0})',
  startingPoint: 'A place to start looking, not evidence that a test can go.',
  howToRead: 'How to read this figure',
  viewGaps: 'Gaps only ({0})',
  viewAll: 'Every invariant ({0})',
  noRows: 'None.',
  layersLabel: 'Layers (files drawn):',
  colFile: 'File',
  colMs: 'Time (ms)',
  colTests: 'Tests',
  colNoUnique: 'No unique kills',
  colInvariant: 'Invariant',
  colState: 'State',
  colFileA: 'File A',
  colFileB: 'File B',
  colSimilarity: 'Similarity',
  stateNoTest: 'the test is not in the kill matrix',
  stateNoKills: 'no observed kills',
  intro:
    'Figures drawn from the kill matrix, the cost report and the invariant ledger. Read the numbers as a place to start looking, not as grounds for deletion.',
  missing: 'Missing:',
  sourceMatrix: 'Kill matrix: commit {0}, file dated {1}',
  sourceMatrixMissing: 'Kill matrix: not found',
  sourceCosts: 'Cost report: measured {0}, load {1} on {2} CPUs',
  sourceCostsMissing: 'Cost report: not found',
  busyWarning:
    'The machine was busy when the costs were measured, so the times can be 2 to 6 times too long. Measure again when it is idle.',
  killMatrixMissing: 'The kill matrix could not be read, so this figure cannot be drawn (this does not mean zero).',
  scatterTitle: 'Cost × unique kills',
  scatterNote:
    'Horizontal: an estimate, the time of the file divided equally among its tests. Vertical: the number of mutants only that test kills (both axes use a square-root scale). The bottom right (high cost, no unique kills) is a place to start looking, not evidence that a test can go.',
  scatterLabel: 'Scatter plot of cost and unique kills',
  noCost: 'no cost',
  costsMissing:
    'There is no cost report, so tests cannot be placed on the horizontal axis (they are drawn in the "no cost" column on the left).',
  tiersNote:
    'Classifying the colors (protected / kept / candidate) needs the ledger and the cost of every test. Something is missing, so they are shown as unknown.',
  incompleteSummary: '{0} incomplete tests (left out as evidence of detection)',
  matrixTitle: 'Specification (ledger invariant) × means of verification (test layer)',
  matrixNote:
    "A cell shows, among the mutants killed by the invariant's test, the share (color strength) and count that tests of that layer also kill. Its own layer is always 100%. The stronger the color of another layer is, the more it verifies the same thing by another means. Red stripes: the invariant's test is not in the kill matrix. Gray: the test is there but no mutant killed by it was observed.",
  matrixLabel: 'Matrix of specifications and means of verification',
  ledgerMissing: 'There is no invariant ledger (docs/invariants.md).',
  testNotInMatrix: '{0}: the test is not in the kill matrix',
  noKillsObserved: '{0}: no mutant killed by this test was observed',
  heatmapTitle: 'Redundancy (test file × test file)',
  heatmapNote:
    'The stronger the color of a cell, the more alike the sets of mutants the two files kill (Jaccard index; blank below {0}). Killing the same mutants does not mean verifying the same thing: the files may check different specifications, layers or regressions. This is a place to start looking, not evidence for deletion. Hover a cell for the file names.',
  heatmapLabel: 'Heatmap of redundancy between test files',
  emptySummary: '{0} files with no observed kills (similarity cannot be computed, so they are not drawn)',
} as const;

export type MessageKey = keyof typeof MESSAGES;
