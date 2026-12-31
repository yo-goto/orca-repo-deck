import type { GraphCommit } from '../../protocol/protocol';

import { matchesQuery } from '../panel/listquery';

/** Indexes of the commits whose hash and message together hold every word of the query. */
export const graphMatches = (commits: readonly GraphCommit[], query: string): readonly number[] => {
  if (query.trim() === '') return [];
  return commits.flatMap((c, i) => (matchesQuery(`${c.hash} ${c.subject}`, query) ? [i] : []));
};

export type Step = {
  readonly count: number;
  readonly current: number;
  readonly direction: 'next' | 'previous';
};

/** The position of the match to go to, wrapping around: `undefined` when there is no match. */
export const stepMatch = ({ count, current, direction }: Step): number | undefined => {
  if (count === 0) return undefined;
  return (current + (direction === 'next' ? 1 : count - 1)) % count;
};
