export type CoverInput = {
  // Each target with the tests that kill it. A target with no tests cannot be covered.
  readonly targets: ReadonlyMap<string, readonly string[]>;
  readonly costs: ReadonlyMap<string, number>;
  readonly protectedTests: ReadonlySet<string>;
};

export type CoverError = { readonly type: 'missing-cost'; readonly tests: readonly string[] };

export type Cover = {
  // Protected tests plus the tests the greedy pass chose
  readonly kept: readonly string[];
  readonly protectedKept: readonly string[];
  // Tests that are not needed to kill the coverable targets. A place to review, not a list to delete.
  readonly candidates: readonly string[];
  readonly keptCost: number;
  readonly uncovered: readonly string[];
};

// oxfmt-ignore
export type CoverResult =
  | ({ readonly ok: true } & Cover)
  | { readonly ok: false; readonly error: CoverError };

// Greedy: take the test with the most newly killed targets per unit of cost. Ties go to the cheaper test, then the name.
export const setCover = ({ targets, costs, protectedTests }: CoverInput): CoverResult => {
  const used = [...targets.values()].flat();
  const missing = [...new Set([...used, ...protectedTests])].filter((test) => !costs.has(test)).sort();
  if (missing.length > 0) return { ok: false, error: { type: 'missing-cost', tests: missing } };

  const uncovered = [...targets].filter(([, killers]) => killers.length === 0).map(([target]) => target);
  const protectedKept = [...protectedTests].sort();
  const kept = new Set(protectedKept);
  const killedBy = new Map<string, Set<string>>();
  for (const [target, killers] of targets) {
    for (const test of killers) killedBy.set(test, (killedBy.get(test) ?? new Set()).add(target));
  }
  const left = new Set(
    [...targets]
      .filter(([, killers]) => killers.length > 0 && !killers.some((test) => kept.has(test)))
      .map(([target]) => target),
  );

  const notKept = (): readonly string[] => [...costs.keys()].filter((test) => !kept.has(test)).sort();
  while (left.size > 0) {
    const best = notKept()
      .map((test) => ({
        test,
        newly: [...(killedBy.get(test) ?? [])].filter((target) => left.has(target)).length,
        cost: costs.get(test) ?? Infinity,
      }))
      .filter((entry) => entry.newly > 0)
      .sort((a, b) => b.newly * a.cost - a.newly * b.cost || a.cost - b.cost || a.test.localeCompare(b.test))[0];
    if (best === undefined) break;
    kept.add(best.test);
    for (const target of killedBy.get(best.test) ?? []) left.delete(target);
  }

  return {
    ok: true,
    kept: [...kept].sort(),
    protectedKept,
    candidates: notKept(),
    keptCost: [...kept].reduce((sum, test) => sum + (costs.get(test) ?? 0), 0),
    uncovered,
  };
};

export type SubstitutesInput = {
  readonly targets: CoverInput['targets'];
  readonly kept: readonly string[];
  readonly candidate: string;
  readonly limit: number;
};

export type Substitutes = {
  readonly kills: number;
  readonly substitutes: readonly { readonly test: string; readonly shared: number }[];
};

// The kept tests that kill the most of the targets the candidate kills. They are what makes the candidate replaceable.
export const substitutesFor = ({ targets, kept, candidate, limit }: SubstitutesInput): Substitutes => {
  const killed = [...targets.values()].filter((killers) => killers.includes(candidate));
  const substitutes = kept
    .map((test) => ({ test, shared: killed.filter((killers) => killers.includes(test)).length }))
    .filter((entry) => entry.shared > 0)
    .sort((a, b) => b.shared - a.shared || a.test.localeCompare(b.test))
    .slice(0, limit);
  return { kills: killed.length, substitutes };
};

export type Tier = 'strong' | 'check' | 'reference';

export type TierInput = {
  readonly targets: CoverInput['targets'];
  readonly kept: readonly string[];
  readonly candidate: string;
};

// A candidate with fewer targets than this is as likely unmeasured as redundant.
const MIN_KILLS = 3;

// The layer is the first directory under tests/ in `tests/<layer>/<file>#<name>`.
const layerOf = (test: string): string => test.split('/')[1] ?? '';

// strong: one kept test of the same layer kills everything the candidate kills, and there is enough to compare.
// check: one kept test kills it all, but the evidence is thin or crosses a layer. reference: only several kept tests together do.
export const tierFor = ({ targets, kept, candidate }: TierInput): Tier => {
  const { kills, substitutes } = substitutesFor({ targets, kept, candidate, limit: Infinity });
  const whole = substitutes.filter((s) => s.shared === kills);
  if (whole.length === 0) return 'reference';
  const sameLayer = whole.some((s) => layerOf(s.test) === layerOf(candidate));
  return sameLayer && kills >= MIN_KILLS ? 'strong' : 'check';
};
