import { type MovablePane } from './pane-order';

export const PANE_KEYS = {
  repos: 'pane:repos',
  bookmarks: 'pane:bookmarks',
  repo: 'pane:repo',
  commit: 'pane:commit',
} as const;

export type PaneId = keyof typeof PANE_KEYS;

/** `fit`: as tall as its content, up to `maxShare` of the panes. `fill`: takes its weight of the height left. */
// oxfmt-ignore
export type PaneSize =
  | { readonly type: 'collapsed' }
  | { readonly type: 'fit'; readonly maxShare: number }
  | { readonly type: 'fill'; readonly weight: number };

export type PaneInput = {
  /** Top-to-bottom order of the panes that can be moved. The commit pane always follows the repo pane. */
  readonly order: readonly MovablePane[];
  /** Keys of `PANE_KEYS` for the panes the user collapsed. */
  readonly closed: ReadonlySet<string>;
  readonly hasRepo: boolean;
  readonly hasCommit: boolean;
  /** Largest share of the repositories pane while another pane is open. */
  readonly reposR: number;
  /** Largest share of the bookmarks pane while the repo or commit pane is open. */
  readonly bookmarksR: number;
  /** Share of the repo pane in the height it splits with the commit pane. */
  readonly paneR: number;
};

type FitPane = Exclude<MovablePane, 'repo'>;

export type PaneLayout = {
  readonly repos: PaneSize;
  readonly bookmarks: PaneSize;
  readonly repo: PaneSize | undefined;
  readonly commit: PaneSize | undefined;
  /** The splitter of each pane that only fits its rows, on the side that faces the pane taking the rest. */
  readonly splitters: Readonly<Partial<Record<FitPane, 'above' | 'below'>>>;
  readonly commitSplitter: boolean;
};

const COLLAPSED: PaneSize = { type: 'collapsed' };

const fill = (weight: number): PaneSize => ({ type: 'fill', weight });

export const paneLayout = ({ order, closed, hasRepo, hasCommit, reposR, bookmarksR, paneR }: PaneInput): PaneLayout => {
  const open: Readonly<Record<MovablePane, boolean>> = {
    repos: !closed.has(PANE_KEYS.repos),
    bookmarks: !closed.has(PANE_KEYS.bookmarks),
    repo: hasRepo && !closed.has(PANE_KEYS.repo),
  };
  const commitOpen = hasRepo && hasCommit && !closed.has(PANE_KEYS.commit);
  const both = open.repo && commitOpen;
  // The repo and commit panes take what is left; without them, the last open pane does.
  const taker: MovablePane | undefined = open.repo || commitOpen ? 'repo' : [...order].reverse().find((id) => open[id]);

  const share: Readonly<Record<FitPane, number>> = { repos: reposR, bookmarks: bookmarksR };
  const sizeOf = (id: FitPane): PaneSize => {
    if (!open[id]) return COLLAPSED;
    return taker === id ? fill(1) : { type: 'fit', maxShare: share[id] };
  };
  const splitterOf = (id: FitPane): 'above' | 'below' | undefined => {
    if (!open[id] || taker === undefined || taker === id) return undefined;
    const at = order.indexOf(id);
    const takerAt = order.indexOf(taker);
    const below = at < takerAt;
    const facing = below ? order.slice(at + 1) : order.slice(0, at);
    return facing.some((other) => open[other]) ? (below ? 'below' : 'above') : undefined;
  };
  const splitters = Object.fromEntries(
    (['repos', 'bookmarks'] as const).flatMap((id) => {
      const side = splitterOf(id);
      return side === undefined ? [] : [[id, side]];
    }),
  );

  return {
    repos: sizeOf('repos'),
    bookmarks: sizeOf('bookmarks'),
    repo: hasRepo ? (open.repo ? fill(both ? paneR : 1) : COLLAPSED) : undefined,
    commit: hasRepo && hasCommit ? (commitOpen ? fill(both ? 1 - paneR : 1) : COLLAPSED) : undefined,
    splitters,
    commitSplitter: both,
  };
};
