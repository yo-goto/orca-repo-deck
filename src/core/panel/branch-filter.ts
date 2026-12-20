import { matchesQuery } from './listquery';

export const filterBranches = <T extends { readonly name: string }>(
  branches: readonly T[],
  query: string,
): readonly T[] => branches.filter((b) => matchesQuery(b.name, query));
