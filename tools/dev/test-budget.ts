export const METRICS = ['tests', 'durationMs'] as const;
export type Metric = (typeof METRICS)[number];

export type Totals = Readonly<Record<Metric, number>>;

export type Budget = {
  // Allowed growth in percent against the previous run
  readonly thresholds: Totals;
  readonly exceptions: readonly { readonly metric: Metric; readonly reason: string }[];
};

export type BudgetWarning = {
  readonly metric: Metric;
  readonly growthPercent: number;
  readonly thresholdPercent: number;
};

// oxfmt-ignore
export type ParsedBudget =
  | { readonly ok: true; readonly budget: Budget }
  | { readonly ok: false; readonly error: 'invalid-budget' };

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;

const isMetric = (value: unknown): value is Metric => METRICS.some((metric) => metric === value);

const isPercent = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const invalid: ParsedBudget = { ok: false, error: 'invalid-budget' };

export const parseBudget = (value: unknown): ParsedBudget => {
  if (!isRecord(value) || !isRecord(value.thresholds) || !Array.isArray(value.exceptions)) return invalid;
  const { tests, durationMs } = value.thresholds;
  if (!isPercent(tests) || !isPercent(durationMs)) return invalid;
  const exceptions: Budget['exceptions'][number][] = [];
  for (const entry of value.exceptions as readonly unknown[]) {
    if (!isRecord(entry) || !isMetric(entry.metric)) return invalid;
    if (typeof entry.reason !== 'string' || entry.reason.trim() === '') return invalid;
    exceptions.push({ metric: entry.metric, reason: entry.reason });
  }
  return { ok: true, budget: { thresholds: { tests, durationMs }, exceptions } };
};

// Without a comparable previous run, or with an empty one, growth is unknown, so nothing is warned.
export const budgetWarnings = (
  current: Totals,
  previous: Totals | undefined,
  budget: Budget,
): readonly BudgetWarning[] => {
  if (previous === undefined) return [];
  return METRICS.flatMap((metric): readonly BudgetWarning[] => {
    if (budget.exceptions.some((exception) => exception.metric === metric)) return [];
    if (previous[metric] <= 0) return [];
    const growthPercent = Math.round(((current[metric] - previous[metric]) / previous[metric]) * 1000) / 10;
    const thresholdPercent = budget.thresholds[metric];
    return growthPercent > thresholdPercent ? [{ metric, growthPercent, thresholdPercent }] : [];
  });
};
