import type { Branch, GraphCommit, GraphRef, ReadableRepo } from '../../protocol/protocol';

import { REMOTE_REFS } from '../git/parse';
import { filterRows } from '../graph/filter';
import { CURRENT_BRANCH, graphRows, UNCOMMITTED } from '../graph/layout';
import { graphMatches } from '../graph/search';
import type { GraphData } from '../graph/state';
import { dirtyCount } from '../repo/summary';

export type GraphTabInput = {
  /** `undefined` until the first load starts. */
  readonly graph: GraphData | undefined;
  readonly repo: ReadableRepo;
  readonly branches: readonly Branch[];
  readonly remotes: boolean;
  readonly search: GraphSearchInput;
};

export type GraphSearchInput = {
  readonly query: string;
  /** Which of the matches is the current one; one past the last match is kept at the last. */
  readonly cursor: number;
  /** Show only the matching commits. It takes a query to work: without one every commit is shown. */
  readonly filter: boolean;
};

// oxfmt-ignore
export type BranchOption = {
  /** The value the load request takes: empty for all branches. */
  readonly value: string;
  readonly selected: boolean;
  readonly label:
    | { readonly type: 'all' }
    | { readonly type: 'current'; readonly branch: { readonly type: 'detached' } | { readonly type: 'named'; readonly name: string } }
    | { readonly type: 'named'; readonly name: string };
};

// oxfmt-ignore
export type GraphLine =
  | { readonly type: 'uncommitted'; readonly files: number; readonly gaps: readonly number[] }
  | { readonly type: 'commit'; readonly commit: GraphCommit; readonly current: boolean; readonly found: Found; readonly gaps: readonly number[] };

/** `none` while nothing is searched; otherwise whether the commit matches, and whether it is the one the search stands on. */
export type Found = 'none' | 'miss' | 'hit' | 'focus';

export type GraphSearchView = {
  readonly matches: number;
  /** The place of the current match among the matches: `undefined` when there is none. */
  readonly position: number | undefined;
  /** Whether only the matching commits are shown. */
  readonly filter: boolean;
};

type LayoutInput = Pick<ReturnType<typeof graphRows>, 'rows' | 'key'> & {
  readonly head: string | undefined;
  /** Every row, while the filter leaves some out: the colours of the commits that stay are those they have among all. */
  readonly full: ReturnType<typeof graphRows>['rows'] | undefined;
};

// oxfmt-ignore
export type GraphTabView =
  | { readonly type: 'loading' }
  | {
      readonly type: 'ready';
      readonly branches: readonly BranchOption[];
      readonly remotes: boolean;
      readonly loading: boolean;
      /** Loading more commits (the Load more button), as against a refresh. */
      readonly loadingMore: boolean;
      readonly notice: string | undefined;
      /** One row for each of `lines`, in the same order. */
      readonly layout: LayoutInput;
      readonly lines: readonly GraphLine[];
      /** How many commits are loaded: the lines without the uncommitted one. */
      readonly commits: number;
      readonly search: GraphSearchView;
      readonly scrollKey: string;
      readonly hasMore: boolean;
      /** What the next load starts from: the request for one more page adds `GRAPH_PAGE` to it. */
      readonly limit: number;
    };

type BranchName = { readonly name: string; readonly remote: boolean };

/** What the graph load takes to show one branch. A local branch may have the name of a remote one, so a remote one goes by its full ref. */
export const graphFilter = ({ name, remote }: BranchName): string => (remote ? `${REMOTE_REFS}${name}` : name);

/** The branch a ref label offers to switch to: none for a tag and for the checked out branch. */
export const switchTarget = (ref: GraphRef, branches: readonly Branch[]): Branch | undefined =>
  ref.kind === 'tag'
    ? undefined
    : branches.find((b) => b.name === ref.name && b.remote === (ref.kind === 'remote') && !b.current);

const refRank = (ref: GraphRef): number => {
  if (ref.current === true) return 0;
  return { head: 1, remote: 2, tag: 3 }[ref.kind];
};

export type RowRefs = { readonly shown: GraphRef | undefined; readonly hidden: readonly GraphRef[] };

/** A graph row has room for one ref label: the one to show, and the rest for the menu. */
export const rowRefs = (refs: readonly GraphRef[]): RowRefs => {
  const [shown, ...hidden] = [...refs].sort((a, b) => refRank(a) - refRank(b));
  return { shown, hidden };
};

const listedOptions = (graph: GraphData, repo: ReadableRepo, branches: readonly Branch[]): readonly BranchOption[] => [
  { value: '', selected: !graph.branch, label: { type: 'all' } },
  {
    value: CURRENT_BRANCH,
    selected: graph.branch === CURRENT_BRANCH,
    label: { type: 'current', branch: repo.detached ? { type: 'detached' } : { type: 'named', name: repo.branch } },
  },
  ...branches
    .filter((b) => !b.remote)
    .map((b): BranchOption => ({
      value: b.name,
      selected: graph.branch === b.name,
      label: { type: 'named', name: b.name },
    })),
];

// A remote branch is picked outside the selector: it is added so that the selector names what is shown.
const branchOptions = (graph: GraphData, repo: ReadableRepo, branches: readonly Branch[]): readonly BranchOption[] => {
  const options = listedOptions(graph, repo, branches);
  if (options.some((o) => o.selected)) return options;
  const name = graph.branch.startsWith(REMOTE_REFS) ? graph.branch.slice(REMOTE_REFS.length) : graph.branch;
  return [...options, { value: graph.branch, selected: true, label: { type: 'named', name } }];
};

export const graphTabView = ({ graph, repo, branches, remotes, search }: GraphTabInput): GraphTabView => {
  if (graph === undefined) return { type: 'loading' };
  const files = dirtyCount(repo);
  const matches = graphMatches(graph.commits, search.query);
  const position = matches.length === 0 ? undefined : Math.min(Math.max(search.cursor, 0), matches.length - 1);
  const found = (i: number): Found => {
    if (search.query.trim() === '') return 'none';
    if (!matches.includes(i)) return 'miss';
    return position !== undefined && matches[position] === i ? 'focus' : 'hit';
  };
  const all = graphRows(graph.commits, graph.head, { branch: graph.branch, dirty: files > 0 });
  const filter = search.filter && search.query.trim() !== '';
  // The open commit stays so that the detail does not lose its line.
  const matched = new Set(matches);
  const kept = new Set([
    UNCOMMITTED,
    ...graph.commits.filter((_, i) => matched.has(i)).map((c) => c.hash),
    ...(graph.commit === undefined ? [] : [graph.commit.hash]),
  ]);
  const rows = filter ? filterRows(all.rows, kept) : all.rows;
  const key = filter ? `${all.key}|filter:${rows.map((r) => r.hash).join(',')}` : all.key;
  const shown = (hash: string): boolean => !filter || kept.has(hash);
  const rowOf = new Map(rows.map((r) => [r.hash, r]));
  const gapsOf = (hash: string): readonly number[] => {
    const r = rowOf.get(hash);
    return r === undefined ? [] : r.parents.flatMap((p) => r.gaps?.[p] ?? []);
  };
  return {
    type: 'ready',
    branches: branchOptions(graph, repo, branches),
    remotes,
    loading: graph.loading,
    loadingMore: graph.loading && graph.loadingMore,
    notice: graph.notice === '' ? undefined : graph.notice,
    layout: { rows, key, head: graph.head, full: filter ? all.rows : undefined },
    lines: [
      ...(all.uncommitted ? [{ type: 'uncommitted', files, gaps: gapsOf(UNCOMMITTED) } as const] : []),
      ...graph.commits.flatMap((commit, i): readonly GraphLine[] =>
        shown(commit.hash)
          ? [
              {
                type: 'commit',
                commit,
                current: graph.commit?.hash === commit.hash,
                found: found(i),
                gaps: gapsOf(commit.hash),
              },
            ]
          : [],
      ),
    ],
    commits: graph.commits.length,
    search: { matches: matches.length, position, filter },
    scrollKey: `graph:${repo.path}:${graph.branch}`,
    hasMore: graph.hasMore,
    limit: graph.limit,
  };
};
