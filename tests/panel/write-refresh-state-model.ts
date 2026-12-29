import type { CallRecord, Outcome } from '../call-log/call-log';

import { RULES, samePlace } from './write-refresh-model';
import type { Verdict } from './write-refresh-model';

// The write-refresh rule as a state machine over the trace, instead of a scan that looks ahead from each write.
// A write the panel must follow with a read leaves an obligation. A read of the same place settles it.
// A repository is fresh when it has no obligation. One state per repository is not enough: the rules
// read `repo.status` after some writes and `repos.list` after others, so the state keeps one obligation per write.
// It models the same rules as write-refresh-model.ts. Being allowed does not show that the panel is correct.

type Obligation = {
  readonly write: CallRecord;
  readonly at: number;
  readonly read: string;
  // `maybe`: the write has no recorded outcome and the panel reads after some outcomes only
  readonly strength: 'required' | 'maybe';
};

export type State = {
  readonly next: number;
  readonly obligations: readonly Obligation[];
  readonly settled: readonly Verdict[];
};

export const initial: State = { next: 0, obligations: [], settled: [] };

export const isFresh = (state: State): boolean => state.obligations.length === 0;

const OUTCOMES: readonly Outcome[] = ['ok', 'refused', 'threw'];

// undefined: the call is not a write. An empty list: a write the panel does not read after on this outcome.
const obligationsOf = (call: CallRecord, at: number): readonly Obligation[] | undefined => {
  const rule = RULES.find((r) => r.write === call.name);
  if (rule === undefined) return undefined;
  const make = (strength: Obligation['strength']): readonly Obligation[] => [
    { write: call, at, read: rule.read, strength },
  ];
  if (call.outcome === undefined)
    return make(OUTCOMES.every((o) => rule.readsAfter.includes(o)) ? 'required' : 'maybe');
  return rule.readsAfter.includes(call.outcome) ? make('required') : [];
};

const allowed = (write: CallRecord, at: number): Verdict => ({ type: 'allowed', write: write.name, at });

export const step = (state: State, call: CallRecord): State => {
  const at = state.next;
  const answered = state.obligations.filter((o) => o.read === call.name && samePlace(o.write, call));
  const created = obligationsOf(call, at);
  return {
    next: at + 1,
    obligations: [...state.obligations.filter((o) => !answered.includes(o)), ...(created ?? [])],
    settled: [
      ...state.settled,
      ...answered.map((o) => allowed(o.write, o.at)),
      ...(created?.length === 0 ? [allowed(call, at)] : []),
    ],
  };
};

const rejected = (o: Obligation): Verdict => ({
  type: o.strength === 'required' ? 'forbidden' : 'undetermined',
  write: o.write.name,
  at: o.at,
  expected: o.read,
});

// The verdicts of a trace that ends in this state, in the order of the writes
export const finish = (state: State): readonly Verdict[] =>
  [...state.settled, ...state.obligations.map(rejected)].sort((a, b) => a.at - b.at);

export const verdictsOf = (calls: readonly CallRecord[]): readonly Verdict[] => finish(calls.reduce(step, initial));
