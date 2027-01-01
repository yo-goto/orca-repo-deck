import type {
  Branch,
  ChangedFile,
  FileCommit,
  FileEntry,
  ChangeGroup,
  GrepResult,
  PrFile,
  PrOutcome,
  RepoStatus,
  SkippedRepo,
} from '../../protocol/protocol';
import type { Revocation } from '../../protocol/trust';

import { isSearchable } from '../git/grep';
import type { GraphScheme } from '../graph/palette';
import {
  applyGraph,
  beginCommit,
  beginGraphLoad,
  closeCommit,
  emptyGraph,
  endCommit,
  selectCommitFile,
  type CommitDetail,
  type GraphData,
  type GraphPage,
} from '../graph/state';
import { failed, loaded, LOADING, reloading, type Remote } from '../remote';
import { toggleRepoBookmark, type Bookmarks } from '../repo/bookmarks';
import { keepSelected, sameFile, type ChangesLayout } from '../repo/changes';
import { ancestorFolds, setFolds, type Fold } from '../repo/folds';
import { losesSelection } from '../repo/repotree';
import { replaceInFolder } from '../repo/rescan';

import { DEFAULT_SORTS, type QueryTab, type SearchMode, type SearchTab, type Sorts } from './listquery';
import { DEFAULT_PANE_ORDER, type MovablePane } from './pane-order';
import { PANE_KEYS } from './panes';
import type { PathDisplay } from './pathfit';
import { TABS, type ListView, type Tab, type ViewSettings } from './prefs';
import type { RepoSearch } from './repos-pane';
import { afterScan } from './selection';
import { skipKey } from './skipped';
import { untrustedShown } from './untrusted';
import {
  putWorkspace,
  type FileTree,
  type IgnoredChildren,
  type PaneScroll,
  type Scan,
  type WorkspaceSession,
  type Workspaces,
  type WorkspaceState,
} from './workspace-state';

export { type FileTree, type IgnoredChildren, type Scan } from './workspace-state';

export const GRAPH_PAGE = 300;

export type FileSelection = {
  readonly path: string;
  readonly changeGroup: ChangeGroup;
};

export type History = {
  readonly file: string;
  /** Number of the load that fills it; answers to another one are dropped. */
  readonly load: number;
  readonly commits: readonly FileCommit[];
  readonly truncated: boolean;
  readonly sel: string | undefined;
  readonly notice: string;
};

/** A content search run with `query` (Enter in the search box); `load` drops stale answers. */
export type ContentSearch = {
  readonly query: string;
  readonly load: number;
  readonly result: Remote<GrepResult>;
};

/** `session` changes when the graph of a selection starts; `load` with every load, to drop stale answers. */
export type GraphView = GraphData & {
  readonly session: number;
  readonly load: number;
};

export type PanelState = {
  readonly repos: readonly RepoStatus[];
  readonly root: string;
  readonly source: string;
  readonly workspacePath: string;
  readonly workspaceId: string | undefined;
  readonly workspaces: Workspaces;
  readonly blocked: string;
  readonly skipped: readonly SkippedRepo[];
  /** Keys (`skipKey`) of the skipped repos whose notice was dismissed. */
  readonly skipSeen: ReadonlySet<string>;
  /** The dismissed notice was opened again from its counter. */
  readonly skippedOpen: boolean;
  /** The stored revocation rules, which the Untrusted list shows. */
  readonly revocations: Remote<readonly Revocation[]>;
  /** The Untrusted list stands in for the panes. */
  readonly untrustedOpen: boolean;
  readonly tookMs: number;
  readonly failure: string | undefined;
  readonly notice: string;
  /** Repos with a fetch running (spinner on the row). */
  readonly fetching: ReadonlySet<string>;
  /** Repos of the last scan whose status is still being read: their row shows the status of the scan before. */
  readonly reading: ReadonlySet<string>;
  /** Buttons whose action is running (`all`, `repo:<path>`, `folder:<path>`). */
  readonly busy: ReadonlySet<string>;
  /** How an action ended, while its button still shows it. */
  readonly finished: ReadonlyMap<string, ActionOutcome>;
  readonly onlyDirty: boolean;
  /** Not stored: a filter left on by an earlier session would hide repos without a sign. */
  readonly onlyAttention: boolean;
  readonly reposBookmarked: boolean;
  readonly repoBookmarks: ReadonlySet<string>;
  readonly repoSearch: RepoSearch;
  readonly hidden: ReadonlySet<string>;
  readonly showHidden: boolean;
  readonly repoView: ListView;
  readonly tab: Tab;
  readonly tabOrder: readonly Tab[];
  readonly selected: string | undefined;
  readonly files: Remote<{ readonly files: readonly ChangedFile[]; readonly total: number }>;
  readonly selFile: FileSelection | undefined;
  readonly discard: FileSelection | undefined;
  readonly discardDir: string | undefined;
  readonly branches: Remote<readonly Branch[]>;
  readonly pr: Remote<PrOutcome>;
  readonly prLocal: Remote<readonly PrFile[]> | undefined;
  readonly prLocalLoad: number;
  /** Viewed marks sent to GitHub and not answered yet, by `viewedKey`. */
  readonly prViewing: ReadonlyMap<string, boolean>;
  /** Marks GitHub accepted since the latest load of the pull request began: its answer may predate them. */
  readonly prAccepted: ReadonlyMap<string, boolean>;
  readonly target: Branch | undefined;
  readonly switchNotice: { readonly ok: boolean; readonly message: string } | undefined;
  readonly graph: GraphView | undefined;
  readonly graphRemotes: boolean;
  /** Graph shows only the commits that match its query. Never on without a query. */
  readonly graphFilter: boolean;
  /** The button of Explorer; `undefined` until pressed, when `ignoredByDefault` (the setting) decides. */
  readonly showIgnored: boolean | undefined;
  readonly ignoredByDefault: boolean;
  readonly tree: Remote<FileTree>;
  /** The ignored folders opened in Explorer of the selected repo, by path. */
  readonly ignoredDirs: Readonly<Record<string, Remote<IgnoredChildren>>>;
  readonly fileView: ListView;
  readonly bookmarks: Bookmarks;
  readonly bookmarksChanged: boolean;
  readonly changesBookmarked: boolean;
  readonly bookmarksPaneQuery: string;
  readonly bookmarksPaneSearchMode: SearchMode;
  /** The content search of the Bookmarks pane, by repo; empty while there is none. */
  readonly repoGreps: Readonly<Record<string, ContentSearch>>;
  /** What the Bookmarks pane read of each repo, by path. */
  readonly repoContents: Readonly<Record<string, RepoContents>>;
  readonly sort: Sorts;
  readonly query: Readonly<Record<QueryTab, string>>;
  readonly searchMode: Readonly<Record<SearchTab, SearchMode>>;
  readonly grep: Readonly<Record<SearchTab, ContentSearch | undefined>>;
  readonly changesLayout: ChangesLayout;
  readonly clickOpens: boolean;
  readonly rendersHtml: boolean;
  readonly prEnabled: boolean;
  readonly fileIcons: boolean;
  readonly bookmarkPathDisplay: PathDisplay;
  readonly graphScheme: GraphScheme;
  readonly commitMsg: ReadonlyMap<string, string>;
  readonly commitHeight: string;
  readonly committing: boolean;
  readonly undoing: boolean;
  readonly undoAsk: string | undefined;
  readonly hist: History | undefined;
  /** See `PaneInput` in `panes.ts`. */
  readonly reposR: number;
  readonly bookmarksR: number;
  readonly paneR: number;
  readonly paneOrder: readonly MovablePane[];
  readonly graphLanesW: number | undefined;
  readonly restoreScroll: number | undefined;
  readonly restoreReposScroll: number | undefined;
  /** The file of the selected repo pointed out in Explorer; `scroll` until its row has been brought into view. */
  readonly reveal: { readonly file: string; readonly scroll: boolean } | undefined;
  /** `<details>` sections the user toggled away from their default. */
  readonly closed: ReadonlySet<string>;
  /** Numbers of the latest file, tree and branch loads, and the last number handed out. */
  readonly filesLoad: number;
  readonly treeLoad: number;
  readonly branchesLoad: number;
  readonly prLoad: number;
  readonly lastId: number;
};

type Contents = { readonly files: readonly ChangedFile[]; readonly tree: FileTree };

type RepoContents = { readonly load: number; readonly contents: Remote<Contents> };

export const viewedKey = (id: string, file: string): string => `${id}\n${file}`;

type ViewedAnswer = { readonly id: string; readonly file: string; readonly ok: boolean };

const withViewed = (outcome: PrOutcome, marks: ReadonlyMap<string, boolean>): PrOutcome => {
  if (!outcome.ok) return outcome;
  const { pr } = outcome;
  const files = pr.files.map((f): PrFile => {
    const viewed = marks.get(viewedKey(pr.id, f.path));
    return viewed === undefined ? f : { ...f, viewed: viewed ? 'viewed' : 'unviewed' };
  });
  return { ...outcome, pr: { ...pr, files } };
};

const answerViewed = (s: PanelState, { id, file, ok }: ViewedAnswer): PanelState => {
  const key = viewedKey(id, file);
  const viewed = s.prViewing.get(key);
  if (viewed === undefined) return s;
  const next = { ...s, prViewing: new Map([...s.prViewing].filter(([k]) => k !== key)) };
  if (!ok) return next;
  const accepted = { ...next, prAccepted: new Map([...next.prAccepted, [key, viewed]]) };
  if (accepted.pr.type !== 'ready') return accepted;
  return { ...accepted, pr: { ...accepted.pr, value: withViewed(accepted.pr.value, new Map([[key, viewed]])) } };
};

export const initialState: PanelState = {
  repos: [],
  root: '',
  source: '',
  workspacePath: '',
  workspaceId: undefined,
  workspaces: new Map(),
  blocked: '',
  skipped: [],
  skipSeen: new Set(),
  skippedOpen: false,
  revocations: LOADING,
  untrustedOpen: false,
  tookMs: 0,
  failure: undefined,
  notice: '',
  fetching: new Set(),
  reading: new Set(),
  busy: new Set(),
  finished: new Map(),
  onlyDirty: false,
  onlyAttention: false,
  reposBookmarked: false,
  repoBookmarks: new Set(),
  repoSearch: { type: 'closed' },
  hidden: new Set(),
  showHidden: false,
  repoView: 'tree',
  tab: 'changes',
  tabOrder: TABS,
  selected: undefined,
  files: LOADING,
  selFile: undefined,
  discard: undefined,
  discardDir: undefined,
  branches: LOADING,
  pr: LOADING,
  prLocal: undefined,
  prLocalLoad: 0,
  prViewing: new Map(),
  prAccepted: new Map(),
  target: undefined,
  switchNotice: undefined,
  graph: undefined,
  graphRemotes: true,
  graphFilter: false,
  showIgnored: undefined,
  ignoredByDefault: false,
  tree: LOADING,
  ignoredDirs: {},
  fileView: 'tree',
  bookmarks: {},
  bookmarksChanged: false,
  changesBookmarked: false,
  bookmarksPaneQuery: '',
  bookmarksPaneSearchMode: 'path',
  repoGreps: {},
  repoContents: {},
  sort: DEFAULT_SORTS,
  query: { changes: '', explorer: '', bookmarks: '', branches: '', graph: '' },
  searchMode: { explorer: 'path', bookmarks: 'path' },
  grep: { explorer: undefined, bookmarks: undefined },
  changesLayout: 'vscode',
  clickOpens: false,
  rendersHtml: false,
  prEnabled: false,
  fileIcons: false,
  bookmarkPathDisplay: 'start',
  graphScheme: 'default',
  commitMsg: new Map(),
  commitHeight: '',
  committing: false,
  undoing: false,
  undoAsk: undefined,
  hist: undefined,
  reposR: 0.4,
  bookmarksR: 0.3,
  paneR: 0.55,
  paneOrder: DEFAULT_PANE_ORDER,
  graphLanesW: undefined,
  restoreScroll: undefined,
  restoreReposScroll: undefined,
  reveal: undefined,
  closed: new Set(),
  filesLoad: 0,
  treeLoad: 0,
  branchesLoad: 0,
  prLoad: 0,
  lastId: 0,
};

export type Pref =
  | 'onlyDirty'
  | 'reposBookmarked'
  | 'repoView'
  | 'tab'
  | 'tabOrder'
  | 'bookmarksChanged'
  | 'changesBookmarked'
  | 'graphRemotes'
  | 'showIgnored'
  | 'fileView'
  | 'reposR'
  | 'bookmarksR'
  | 'paneR'
  | 'paneOrder'
  | 'graphLanesW'
  | 'sort';

/** Whether Explorer lists the ignored files and folders: the button, else the setting. */
export const showsIgnored = (s: Pick<PanelState, 'showIgnored' | 'ignoredByDefault'>): boolean =>
  s.showIgnored ?? s.ignoredByDefault;

export type Prefs = Partial<Pick<PanelState, Pref>>;

type Startup = Pick<
  PanelState,
  | 'onlyDirty'
  | 'reposBookmarked'
  | 'hidden'
  | 'repoBookmarks'
  | 'skipSeen'
  | 'repoView'
  | 'fileView'
  | 'tab'
  | 'tabOrder'
  | 'graphRemotes'
  | 'showIgnored'
  | 'bookmarks'
  | 'bookmarksChanged'
  | 'changesBookmarked'
  | 'sort'
  | 'reposR'
  | 'bookmarksR'
  | 'paneR'
  | 'paneOrder'
  | 'graphLanesW'
  | 'closed'
  | 'changesLayout'
  | 'clickOpens'
  | 'rendersHtml'
  | 'prEnabled'
  | 'fileIcons'
  | 'bookmarkPathDisplay'
  | 'graphScheme'
  | 'ignoredByDefault'
> &
  Partial<Pick<PanelState, 'workspaces' | 'selected' | 'restoreScroll' | 'restoreReposScroll'>>;

// oxfmt-ignore
export type Msg =
  | { readonly type: 'start'; readonly values: Startup }
  | { readonly type: 'pref'; readonly values: Prefs }
  | { readonly type: 'viewSettings'; readonly values: ViewSettings }
  | { readonly type: 'graphScheme'; readonly scheme: GraphScheme }
  | { readonly type: 'scanned'; readonly scan: Scan; readonly pending?: readonly string[]; readonly left?: PaneScroll }
  | { readonly type: 'switched'; readonly workspaceId: string; readonly left: PaneScroll }
  | { readonly type: 'workspaceSaved'; readonly scroll: PaneScroll }
  | { readonly type: 'reposScrollRestored' }
  | { readonly type: 'trustRevoked'; readonly paths: readonly string[] }
  | { readonly type: 'scanFailed'; readonly failure: string }
  | { readonly type: 'repoRead'; readonly repo: RepoStatus }
  | { readonly type: 'statusRead'; readonly repo: RepoStatus }
  | { readonly type: 'statusUnread'; readonly path: string }
  | { readonly type: 'busyStart'; readonly key: string }
  | { readonly type: 'busyEnd'; readonly key: string; readonly outcome: ActionOutcome }
  | { readonly type: 'finishedExpired'; readonly key: string; readonly outcome: ActionOutcome }
  | ({ readonly type: 'folderScanned' } & FolderScan)
  | ({ readonly type: 'worktreesRead' } & WorktreeRead)
  | { readonly type: 'select'; readonly path: string | undefined }
  | { readonly type: 'reveal'; readonly repo: string; readonly file: string }
  | { readonly type: 'revealScrolled' }
  | { readonly type: 'filesLoading' }
  | { readonly type: 'filesLoaded'; readonly path: string; readonly load: number; readonly value: { readonly files: readonly ChangedFile[]; readonly total: number } }
  | { readonly type: 'filesFailed'; readonly path: string; readonly load: number; readonly failure: string; readonly message: string }
  | { readonly type: 'ignoredLoading'; readonly path: string; readonly dir: string }
  | { readonly type: 'ignoredLoaded'; readonly path: string; readonly dir: string; readonly value: IgnoredChildren }
  | { readonly type: 'ignoredFailed'; readonly path: string; readonly dir: string; readonly message: string }
  | { readonly type: 'treeLoading' }
  | { readonly type: 'treeLoaded'; readonly path: string; readonly load: number; readonly value: FileTree }
  | { readonly type: 'treeFailed'; readonly path: string; readonly load: number; readonly failure: string; readonly message: string }
  | { readonly type: 'prLocalStart' }
  | { readonly type: 'prLocalEnd'; readonly path: string; readonly load: number; readonly value: Remote<readonly PrFile[]> }
  | { readonly type: 'prGithub' }
  | { readonly type: 'prLoading' }
  | { readonly type: 'prViewing'; readonly id: string; readonly file: string; readonly viewed: boolean }
  | { readonly type: 'prViewed'; readonly id: string; readonly file: string; readonly ok: boolean }
  | { readonly type: 'prLoaded'; readonly path: string; readonly load: number; readonly outcome: PrOutcome }
  | { readonly type: 'prFailed'; readonly path: string; readonly load: number; readonly failure: string; readonly message: string }
  | { readonly type: 'branchesLoading' }
  | { readonly type: 'branchesLoaded'; readonly path: string; readonly load: number; readonly branches: readonly Branch[] }
  | { readonly type: 'branchesFailed'; readonly path: string; readonly load: number; readonly failure: string; readonly message: string }
  | { readonly type: 'graphLoading'; readonly limit: number; readonly branch: string }
  | { readonly type: 'graphLoaded'; readonly load: number; readonly page: GraphPage }
  | { readonly type: 'graphFailed'; readonly load: number; readonly notice: string }
  | { readonly type: 'commitOpen'; readonly hash: string }
  | { readonly type: 'commitLoaded'; readonly session: number; readonly hash: string; readonly detail: CommitDetail }
  | { readonly type: 'commitFailed'; readonly session: number; readonly hash: string; readonly error: string }
  | { readonly type: 'commitClose' }
  | { readonly type: 'commitFile'; readonly hash: string; readonly file: FileEntry }
  | { readonly type: 'notice'; readonly notice: string }
  | { readonly type: 'noticeExpired'; readonly notice: string }
  | { readonly type: 'fetchStart'; readonly notice: string }
  | { readonly type: 'fetchRepo'; readonly path: string; readonly running: boolean }
  | { readonly type: 'fetchDone'; readonly notice: string }
  | { readonly type: 'showHidden'; readonly on: boolean }
  | { readonly type: 'onlyAttention'; readonly on: boolean }
  | { readonly type: 'hide'; readonly paths: readonly string[]; readonly hide: boolean }
  | { readonly type: 'repoSearch'; readonly search: RepoSearch }
  | { readonly type: 'skippedOpen' }
  | { readonly type: 'skippedClose' }
  | { readonly type: 'revocationsLoaded'; readonly rules: readonly Revocation[] }
  | { readonly type: 'revocationsFailed'; readonly message: string }
  | { readonly type: 'untrustedToggle' }
  | { readonly type: 'section'; readonly key: string; readonly closed: boolean }
  | { readonly type: 'folds'; readonly folds: readonly Fold[]; readonly open: boolean }
  | { readonly type: 'restoreScroll'; readonly scroll: number | undefined }
  | { readonly type: 'bookmark'; readonly repo: string; readonly path: string }
  | { readonly type: 'repoBookmark'; readonly repo: string }
  | { readonly type: 'historyOpen'; readonly file: string; readonly notice: string }
  | { readonly type: 'historyLoaded'; readonly load: number; readonly commits: readonly FileCommit[]; readonly truncated: boolean; readonly notice: string }
  | { readonly type: 'historyFailed'; readonly load: number; readonly notice: string }
  | { readonly type: 'historyCommit'; readonly hash: string }
  | { readonly type: 'historyClose' }
  | { readonly type: 'selectFile'; readonly file: FileSelection }
  | { readonly type: 'showDiff'; readonly file: FileSelection }
  | { readonly type: 'committing'; readonly on: boolean }
  | { readonly type: 'committed'; readonly repo: string }
  | { readonly type: 'undoAsk'; readonly repo: string }
  | { readonly type: 'undoing'; readonly on: boolean }
  | { readonly type: 'undone'; readonly repo: string; readonly message: string }
  | { readonly type: 'commitMessage'; readonly repo: string; readonly text: string }
  | { readonly type: 'commitHeight'; readonly height: string }
  | { readonly type: 'switchNotice'; readonly notice: { readonly ok: boolean; readonly message: string } | undefined }
  | { readonly type: 'target'; readonly branch: Branch | undefined }
  | { readonly type: 'discardAsk'; readonly file: FileSelection }
  | { readonly type: 'discardAskDir'; readonly key: string; readonly section: string }
  | { readonly type: 'discardClear' }
  | { readonly type: 'query'; readonly tab: QueryTab; readonly text: string }
  | { readonly type: 'graphFilter'; readonly on: boolean }
  | { readonly type: 'showInChanges'; readonly repo: string; readonly path: string }
  | { readonly type: 'bookmarksPaneQuery'; readonly text: string }
  | { readonly type: 'bookmarksPaneSearchMode'; readonly mode: SearchMode }
  | { readonly type: 'repoGrepStart'; readonly paths: readonly string[] }
  | { readonly type: 'repoGrepLoaded'; readonly path: string; readonly load: number; readonly value: GrepResult }
  | { readonly type: 'repoGrepFailed'; readonly path: string; readonly load: number; readonly message: string }
  | { readonly type: 'contentsLoading'; readonly paths: readonly string[] }
  | { readonly type: 'contentsLoaded'; readonly path: string; readonly load: number; readonly value: Contents }
  | { readonly type: 'contentsFailed'; readonly path: string; readonly load: number; readonly failure: string; readonly message: string }
  | { readonly type: 'searchMode'; readonly tab: SearchTab; readonly mode: SearchMode }
  | { readonly type: 'grepStart'; readonly tab: SearchTab }
  | { readonly type: 'grepLoaded'; readonly tab: SearchTab; readonly path: string; readonly load: number; readonly value: GrepResult }
  | { readonly type: 'grepFailed'; readonly tab: SearchTab; readonly path: string; readonly load: number; readonly message: string };

const withItem = (set: ReadonlySet<string>, item: string, on: boolean): ReadonlySet<string> =>
  on ? new Set([...set, item]) : new Set([...set].filter((x) => x !== item));

const isChangesFold = (key: string, repo: string): boolean =>
  key.startsWith('g:') ||
  ['conflict', 'staged', 'unstaged', 'untracked'].some((g) => key.startsWith(`t:${repo}:${g}:`));

/** Detail of a newly selected repo (or none): everything loads again. */
const resetRepoPane = (s: PanelState, path: string | undefined): PanelState => ({
  ...s,
  selected: path,
  files: LOADING,
  selFile: undefined,
  discard: undefined,
  discardDir: undefined,
  undoAsk: undefined,
  branches: LOADING,
  pr: LOADING,
  prLocal: undefined,
  prLocalLoad: 0,
  target: undefined,
  switchNotice: undefined,
  graph: undefined,
  tree: LOADING,
  ignoredDirs: {},
  hist: undefined,
  grep: { explorer: undefined, bookmarks: undefined },
  reveal: undefined,
});

/** Shows Explorer with nothing in the way of the file: its folders open, no filter, the Details pane unfolded. */
const revealFile = (s: PanelState, repo: string, file: string): PanelState => {
  const base = s.selected === repo ? s : resetRepoPane(s, repo);
  const opened = setFolds(base.closed, ancestorFolds(`${repo}:explorer`, file), true);
  return {
    ...base,
    tab: 'explorer',
    showHidden: base.showHidden || base.hidden.has(repo),
    closed: withItem(opened, PANE_KEYS.repo, false),
    query: { ...base.query, explorer: '' },
    searchMode: { ...base.searchMode, explorer: 'path' },
    grep: { ...base.grep, explorer: undefined },
    restoreScroll: undefined,
    reveal: { file, scroll: true },
  };
};

const workspaceState = (s: PanelState, { scroll, reposScroll }: PaneScroll): WorkspaceState => ({
  view: {
    selected: s.selected,
    tab: s.tab,
    // A scroll still waiting for its content is the position, not the one on screen.
    scroll: s.restoreScroll ?? scroll,
    reposScroll: s.restoreReposScroll ?? reposScroll,
    closed: [...s.closed],
  },
  session: {
    query: s.query,
    repoSearch: s.repoSearch,
    searchMode: s.searchMode,
    searched: { explorer: s.grep.explorer?.query, bookmarks: s.grep.bookmarks?.query },
    bookmarksPaneQuery: s.bookmarksPaneQuery,
    bookmarksPaneSearchMode: s.bookmarksPaneSearchMode,
    searchedRepos: Object.fromEntries(Object.entries(s.repoGreps).map(([path, g]) => [path, g.query])),
    selFile: s.selFile,
    graph: s.graph,
    cached: {
      scan: {
        root: s.root,
        source: s.source,
        workspacePath: s.workspacePath,
        workspaceId: s.workspaceId,
        blocked: s.blocked,
        repos: s.repos,
        skipped: s.skipped,
        tookMs: s.tookMs,
      },
      pane: { files: s.files, tree: s.tree, branches: s.branches, pr: s.pr },
    },
  },
});

const EMPTY_SESSION: WorkspaceSession = {
  query: initialState.query,
  repoSearch: initialState.repoSearch,
  searchMode: initialState.searchMode,
  searched: { explorer: undefined, bookmarks: undefined },
  bookmarksPaneQuery: '',
  bookmarksPaneSearchMode: 'path',
  searchedRepos: {},
  selFile: undefined,
  graph: undefined,
};

/** A commit still being read would wait for an answer that is dropped: it is closed. */
const resumedGraph = (g: GraphData | undefined, id: number): GraphView | undefined =>
  g && {
    ...g,
    commit: g.commit?.detail.type === 'ready' ? g.commit : undefined,
    notice: '',
    session: id,
    load: id,
  };

/** Another workspace can list the same repo: the answers to what was asked before the switch must not fill its pane. */
const dropLoads = (s: PanelState, id: number): PanelState => ({
  ...s,
  lastId: id,
  filesLoad: id,
  treeLoad: id,
  branchesLoad: id,
  prLoad: id,
});

/** The searches are restored as waiting: the panel runs them again. */
const resumedSearch = (query: string, load: number): ContentSearch => ({ query, load, result: LOADING });

const restoreWorkspace = (s: PanelState, { view, session = EMPTY_SESSION }: WorkspaceState): PanelState => {
  const id = s.lastId + 1;
  const { selected } = view;
  const gone = selected === undefined || !s.repos.some((r) => r.path === selected);
  const unlisted = gone || (s.hidden.has(selected) && !s.showHidden);
  const search = (query: string | undefined): ContentSearch | undefined =>
    unlisted || query === undefined ? undefined : resumedSearch(query, id);
  return {
    ...dropLoads(resetRepoPane(s, unlisted ? undefined : selected), id),
    tab: view.tab,
    closed: new Set(view.closed),
    restoreScroll: unlisted ? undefined : view.scroll,
    restoreReposScroll: view.reposScroll,
    query: session.query,
    repoSearch: session.repoSearch,
    searchMode: session.searchMode,
    grep: { explorer: search(session.searched.explorer), bookmarks: search(session.searched.bookmarks) },
    bookmarksPaneQuery: session.bookmarksPaneQuery,
    bookmarksPaneSearchMode: session.bookmarksPaneSearchMode,
    repoGreps: Object.fromEntries(
      Object.entries(session.searchedRepos).map(([path, query]) => [path, resumedSearch(query, id)]),
    ),
    selFile: unlisted ? undefined : session.selFile,
    graph: unlisted ? undefined : resumedGraph(session.graph, id),
    ...(unlisted ? {} : session.cached?.pane),
  };
};

/** Brings back a workspace as it was read last, before it is scanned again. */
const switched = (s: PanelState, workspaceId: string, left: PaneScroll): PanelState => {
  const saved = s.workspaces.get(workspaceId);
  const scan = saved?.session?.cached?.scan;
  if (workspaceId === s.workspaceId || !saved || !scan) return s;
  const workspaces =
    s.workspaceId === undefined ? s.workspaces : putWorkspace(s.workspaces, s.workspaceId, workspaceState(s, left));
  return restoreWorkspace(
    { ...s, ...scan, reading: new Set(), workspaceId, workspaces, notice: '', failure: undefined },
    saved,
  );
};

/** A repo whose trust is revoked must not come back from what was read before. */
const forgetRead = (all: Workspaces): Workspaces =>
  new Map(
    [...all].map(([id, { view, session }]) => [
      id,
      { view, ...(session ? { session: { ...session, cached: undefined } } : {}) },
    ]),
  );

/** A workspace seen for the first time starts from what is on screen, with nothing searched. */
const freshWorkspace = (s: PanelState): PanelState => ({
  ...dropLoads(resetRepoPane(s, s.selected), s.lastId + 1),
  query: initialState.query,
  repoSearch: initialState.repoSearch,
  searchMode: initialState.searchMode,
  bookmarksPaneQuery: '',
  bookmarksPaneSearchMode: 'path',
  repoGreps: {},
});

type ScanAnswer = { readonly scan: Scan; readonly pending: readonly string[]; readonly left: PaneScroll };

const scanned = (s: PanelState, { scan, pending, left }: ScanAnswer): PanelState => {
  const next = afterScan(s, scan);
  const read: PanelState = {
    ...s,
    ...scan,
    reading: new Set(pending),
    workspaceId: scan.workspaceId,
    notice: next.notice,
    failure: undefined,
  };
  // The stored selection of a new panel can be a repo hidden since.
  const dropped = next.selectionGone || (s.root === '' && losesSelection(s.selected, s.hidden, s.showHidden));
  const kept = dropped ? { ...resetRepoPane(read, undefined), restoreScroll: undefined } : read;
  if (scan.workspaceId === s.workspaceId) return kept;
  const workspaces =
    s.workspaceId === undefined ? s.workspaces : putWorkspace(s.workspaces, s.workspaceId, workspaceState(s, left));
  const saved = scan.workspaceId === undefined ? undefined : workspaces.get(scan.workspaceId);
  if (saved) return restoreWorkspace({ ...read, workspaces }, saved);
  // The first scan of a panel has nothing of another workspace to drop.
  return { ...(s.workspaceId === undefined ? kept : freshWorkspace(kept)), workspaces };
};

export type ActionOutcome = 'ok' | 'failed';

const withoutKey = (m: ReadonlyMap<string, ActionOutcome>, key: string): ReadonlyMap<string, ActionOutcome> =>
  new Map([...m].filter(([k]) => k !== key));

/** The answer to a repo no longer waited for (another scan came) changes nothing. */
const statusRead = (s: PanelState, repo: RepoStatus): PanelState =>
  s.reading.has(repo.path)
    ? {
        ...s,
        reading: without(s.reading, repo.path),
        repos: s.repos.some((r) => r.path === repo.path)
          ? s.repos.map((r) => (r.path === repo.path ? repo : r))
          : [...s.repos, repo],
      }
    : s;

const without = (set: ReadonlySet<string>, path: string): ReadonlySet<string> =>
  new Set([...set].filter((p) => p !== path));

type FolderScan = {
  readonly folder: string;
  readonly repos: readonly RepoStatus[];
  readonly skipped: readonly SkippedRepo[];
};

/** A rescan of one folder leaves the rest of the list, and what is selected there, as it was. */
const folderScanned = (s: PanelState, { folder, repos, skipped }: FolderScan): PanelState => {
  const next = {
    ...s,
    repos: replaceInFolder(s.repos, folder, repos),
    skipped: replaceInFolder(s.skipped, folder, skipped),
  };
  return afterScan(s, next).selectionGone ? resetRepoPane(next, undefined) : next;
};

type WorktreeRead = {
  readonly added: readonly RepoStatus[];
  readonly removed: readonly string[];
  readonly skipped: readonly SkippedRepo[];
};

/** Worktrees found or gone for one repo change the list by those paths alone; the rest of it stays as it was. */
const worktreesRead = (s: PanelState, { added, removed, skipped }: WorktreeRead): PanelState => {
  const replaced = new Set([...removed, ...added.map((r) => r.path), ...skipped.map((r) => r.path)]);
  const next = {
    ...s,
    repos: [...s.repos.filter((r) => !replaced.has(r.path)), ...added],
    skipped: [...s.skipped.filter((r) => !replaced.has(r.path)), ...skipped],
  };
  return afterScan(s, next).selectionGone ? resetRepoPane(next, undefined) : next;
};

type LoadFailure = { readonly failure: string; readonly message: string };

/** A failed load keeps what was on screen and reports the error at the top; a first load shows the error in place. */
const failedLoad = <T>(
  s: PanelState,
  r: Remote<T>,
  { failure, message }: LoadFailure,
): readonly [string | undefined, Remote<T>] => [r.type === 'ready' ? failure : s.failure, failed(r, message)];

const withGraph = (s: PanelState, change: (g: GraphView) => GraphView): PanelState =>
  s.graph ? { ...s, graph: change(s.graph) } : s;

const withHist = (s: PanelState, load: number, change: (h: History) => History): PanelState =>
  s.hist?.load === load ? { ...s, hist: change(s.hist) } : s;

const withGrep = (s: PanelState, tab: SearchTab, grep: ContentSearch | undefined): PanelState => ({
  ...s,
  grep: { ...s.grep, [tab]: grep },
});

const isSearchTab = (tab: QueryTab): tab is SearchTab => tab === 'explorer' || tab === 'bookmarks';

/** Searches the query in the box, if the tab searches contents: the answers to earlier searches are dropped. */
const grepStart = (s: PanelState, tab: SearchTab): PanelState => {
  const query = s.query[tab].trim();
  if (s.selected === undefined || s.searchMode[tab] !== 'content' || !isSearchable(query)) return s;
  const prev = s.grep[tab];
  const load = s.lastId + 1;
  const result = prev?.query === query ? reloading(prev.result) : LOADING;
  return withGrep({ ...s, lastId: load }, tab, { query, load, result });
};

type GrepAnswer = { readonly tab: SearchTab; readonly path: string; readonly load: number };

/** Applies `change` to the search of `tab` if the answer is for the latest one, in the selected repo. */
const grepAnswer = (
  s: PanelState,
  { tab, path, load }: GrepAnswer,
  change: (g: ContentSearch) => ContentSearch,
): PanelState => {
  const g = s.grep[tab];
  return g && s.selected === path && g.load === load ? withGrep(s, tab, change(g)) : s;
};

const graphLoading = (s: PanelState, limit: number, branch: string): PanelState => {
  const load = s.lastId + 1;
  const session = s.graph ? s.graph.session : load;
  const base: GraphView = s.graph ?? { ...emptyGraph(limit, branch), session, load };
  return { ...s, lastId: load, graph: { ...beginGraphLoad(base, limit, branch), load } };
};

const contentsLoading = (s: PanelState, paths: readonly string[]): PanelState => {
  const entries = paths.map((path, i): readonly [string, RepoContents] => {
    const prev = s.repoContents[path];
    return [path, { load: s.lastId + i + 1, contents: prev ? reloading(prev.contents) : LOADING }];
  });
  return {
    ...s,
    lastId: s.lastId + paths.length,
    repoContents: { ...s.repoContents, ...Object.fromEntries(entries) },
  };
};

const withContents = (s: PanelState, path: string, contents: RepoContents): PanelState => ({
  ...s,
  repoContents: { ...s.repoContents, [path]: contents },
});

/** Searches the query of the Bookmarks pane in each of `paths`, if it searches contents. */
const repoGrepStart = (s: PanelState, paths: readonly string[]): PanelState => {
  const query = s.bookmarksPaneQuery.trim();
  if (s.bookmarksPaneSearchMode !== 'content' || !isSearchable(query)) return s;
  const entries = paths.map((path, i): readonly [string, ContentSearch] => {
    const prev = s.repoGreps[path];
    const result = prev?.query === query ? reloading(prev.result) : LOADING;
    return [path, { query, load: s.lastId + i + 1, result }];
  });
  return { ...s, lastId: s.lastId + paths.length, repoGreps: Object.fromEntries(entries) };
};

type RepoGrepRequest = { readonly path: string; readonly load: number };

/** Applies `change` to the search of a repo if the answer is for the latest one. */
const repoGrepAnswer = (
  s: PanelState,
  { path, load }: RepoGrepRequest,
  change: (g: ContentSearch) => ContentSearch,
): PanelState => {
  const g = s.repoGreps[path];
  return g?.load === load ? { ...s, repoGreps: { ...s.repoGreps, [path]: change(g) } } : s;
};

const reduce = (s: PanelState, msg: Msg): PanelState => {
  switch (msg.type) {
    case 'start':
      return { ...s, ...msg.values };
    case 'pref':
      return { ...s, ...msg.values };
    case 'viewSettings':
      return { ...s, ...msg.values };
    case 'graphScheme':
      return { ...s, graphScheme: msg.scheme };
    case 'scanned':
      return scanned(s, {
        scan: msg.scan,
        pending: msg.pending ?? [],
        left: msg.left ?? { scroll: 0, reposScroll: 0 },
      });
    case 'switched':
      return switched(s, msg.workspaceId, msg.left);
    case 'workspaceSaved':
      return s.workspaceId === undefined
        ? s
        : { ...s, workspaces: putWorkspace(s.workspaces, s.workspaceId, workspaceState(s, msg.scroll)) };
    case 'reposScrollRestored':
      return { ...s, restoreReposScroll: undefined };
    case 'trustRevoked': {
      const repos = s.repos.filter((r) => !msg.paths.includes(r.path));
      const next = {
        ...s,
        repos,
        workspaces: forgetRead(s.workspaces),
        fetching: new Set([...s.fetching].filter((p) => !msg.paths.includes(p))),
        repoContents: Object.fromEntries(Object.entries(s.repoContents).filter(([p]) => !msg.paths.includes(p))),
        repoGreps: Object.fromEntries(Object.entries(s.repoGreps).filter(([p]) => !msg.paths.includes(p))),
      };
      return s.selected !== undefined && msg.paths.includes(s.selected) ? resetRepoPane(next, undefined) : next;
    }
    case 'scanFailed':
      return { ...s, failure: msg.failure };
    case 'repoRead':
      return { ...s, repos: s.repos.map((r) => (r.path === msg.repo.path ? msg.repo : r)) };
    case 'statusRead':
      return statusRead(s, msg.repo);
    case 'busyStart':
      return { ...s, busy: new Set([...s.busy, msg.key]), finished: withoutKey(s.finished, msg.key) };
    case 'busyEnd':
      return {
        ...s,
        busy: new Set([...s.busy].filter((k) => k !== msg.key)),
        finished: new Map([...s.finished, [msg.key, msg.outcome]]),
      };
    case 'finishedExpired':
      return s.finished.get(msg.key) === msg.outcome ? { ...s, finished: withoutKey(s.finished, msg.key) } : s;
    case 'statusUnread':
      return s.reading.has(msg.path) ? { ...s, reading: without(s.reading, msg.path) } : s;
    case 'folderScanned':
      return folderScanned(s, msg);
    case 'worktreesRead':
      return worktreesRead(s, msg);
    case 'select':
      return resetRepoPane(s, msg.path);
    case 'reveal':
      return revealFile(s, msg.repo, msg.file);
    case 'revealScrolled':
      return s.reveal ? { ...s, reveal: { ...s.reveal, scroll: false } } : s;
    case 'filesLoading':
      return { ...s, files: reloading(s.files), filesLoad: s.lastId + 1, lastId: s.lastId + 1 };
    case 'filesLoaded':
      if (s.selected !== msg.path || s.filesLoad !== msg.load) return s;
      return {
        ...s,
        files: loaded(msg.value),
        selFile: keepSelected(s.selFile, msg.value.files),
        discard: keepSelected(s.discard, msg.value.files),
      };
    case 'filesFailed': {
      if (s.selected !== msg.path || s.filesLoad !== msg.load) return s;
      const [failure, files] = failedLoad(s, s.files, msg);
      return { ...s, failure, files };
    }
    case 'treeLoading':
      return { ...s, tree: reloading(s.tree), treeLoad: s.lastId + 1, lastId: s.lastId + 1 };
    case 'treeLoaded':
      return s.selected === msg.path && s.treeLoad === msg.load
        ? { ...s, tree: loaded(msg.value), ignoredDirs: {} }
        : s;
    case 'ignoredLoading':
      return s.selected === msg.path ? { ...s, ignoredDirs: { ...s.ignoredDirs, [msg.dir]: LOADING } } : s;
    case 'ignoredLoaded':
      return s.selected === msg.path ? { ...s, ignoredDirs: { ...s.ignoredDirs, [msg.dir]: loaded(msg.value) } } : s;
    case 'ignoredFailed':
      return s.selected === msg.path
        ? { ...s, ignoredDirs: { ...s.ignoredDirs, [msg.dir]: { type: 'failed', message: msg.message } } }
        : s;
    case 'treeFailed': {
      if (s.selected !== msg.path || s.treeLoad !== msg.load) return s;
      const [failure, tree] = failedLoad(s, s.tree, msg);
      return { ...s, failure, tree };
    }
    case 'prLocalStart':
      return { ...s, prLocal: LOADING, prLocalLoad: s.lastId + 1, lastId: s.lastId + 1 };
    case 'prLocalEnd':
      return s.selected === msg.path && s.prLocal !== undefined && s.prLocalLoad === msg.load
        ? { ...s, prLocal: msg.value }
        : s;
    case 'prGithub':
      return { ...s, prLocal: undefined };
    case 'prViewing':
      return { ...s, prViewing: new Map([...s.prViewing, [viewedKey(msg.id, msg.file), msg.viewed]]) };
    case 'prViewed':
      return answerViewed(s, msg);
    case 'prLoading':
      return {
        ...s,
        prLocal: undefined,
        pr: reloading(s.pr),
        prAccepted: new Map(),
        prLoad: s.lastId + 1,
        lastId: s.lastId + 1,
      };
    case 'prLoaded':
      return s.selected === msg.path && s.prLoad === msg.load
        ? { ...s, pr: loaded(withViewed(msg.outcome, s.prAccepted)) }
        : s;
    case 'prFailed': {
      if (s.selected !== msg.path || s.prLoad !== msg.load) return s;
      const [failure, pr] = failedLoad(s, s.pr, msg);
      return { ...s, failure, pr };
    }
    case 'branchesLoading':
      return { ...s, branches: reloading(s.branches), branchesLoad: s.lastId + 1, lastId: s.lastId + 1 };
    case 'branchesLoaded':
      return s.selected === msg.path && s.branchesLoad === msg.load ? { ...s, branches: loaded(msg.branches) } : s;
    case 'branchesFailed': {
      if (s.selected !== msg.path || s.branchesLoad !== msg.load) return s;
      const [failure, branches] = failedLoad(s, s.branches, msg);
      return { ...s, failure, branches };
    }
    case 'graphLoading':
      return graphLoading(s, msg.limit, msg.branch);
    case 'graphLoaded':
      return s.graph?.load === msg.load ? withGraph(s, (g) => ({ ...applyGraph(g, msg.page), loading: false })) : s;
    case 'graphFailed':
      return s.graph?.load === msg.load ? withGraph(s, (g) => ({ ...g, notice: msg.notice, loading: false })) : s;
    case 'commitOpen':
      return withGraph(s, (g) => beginCommit(g, msg.hash));
    case 'commitLoaded':
      return s.graph?.session === msg.session ? withGraph(s, (g) => endCommit(g, msg.hash, { detail: msg.detail })) : s;
    case 'commitFailed':
      return s.graph?.session === msg.session ? withGraph(s, (g) => endCommit(g, msg.hash, { error: msg.error })) : s;
    case 'commitClose':
      return withGraph(s, closeCommit);
    case 'commitFile':
      return withGraph(s, (g) => selectCommitFile(g, msg.hash, msg.file));
    case 'notice':
      return { ...s, notice: msg.notice };
    case 'noticeExpired':
      return s.notice === msg.notice ? { ...s, notice: '' } : s;
    case 'fetchStart':
      return { ...s, notice: msg.notice, fetching: new Set() };
    case 'fetchRepo':
      return { ...s, fetching: withItem(s.fetching, msg.path, msg.running) };
    case 'fetchDone':
      return { ...s, notice: msg.notice, fetching: new Set() };
    case 'onlyAttention':
      return { ...s, onlyAttention: msg.on };
    case 'showHidden': {
      const next = { ...s, showHidden: msg.on };
      return losesSelection(s.selected, s.hidden, msg.on) ? resetRepoPane(next, undefined) : next;
    }
    case 'hide': {
      const hidden = msg.paths.reduce((set, p) => withItem(set, p, msg.hide), s.hidden);
      const next = { ...s, hidden };
      return losesSelection(s.selected, hidden, s.showHidden) ? resetRepoPane(next, undefined) : next;
    }
    case 'repoSearch':
      return { ...s, repoSearch: msg.search, closed: new Set([...s.closed].filter((key) => !key.startsWith('rs:'))) };
    case 'revocationsLoaded':
      return { ...s, revocations: loaded(msg.rules), untrustedOpen: s.untrustedOpen && msg.rules.length > 0 };
    case 'revocationsFailed':
      return { ...s, revocations: failed(s.revocations, msg.message) };
    case 'untrustedToggle':
      return untrustedShown(s) ? { ...s, untrustedOpen: !s.untrustedOpen } : s;
    case 'skippedOpen':
      return { ...s, skippedOpen: true };
    case 'skippedClose':
      return { ...s, skippedOpen: false, skipSeen: new Set([...s.skipSeen, ...s.skipped.map(skipKey)]) };
    case 'section':
      return { ...s, closed: withItem(s.closed, msg.key, msg.closed) };
    case 'folds':
      return { ...s, closed: setFolds(s.closed, msg.folds, msg.open) };
    case 'restoreScroll':
      return { ...s, restoreScroll: msg.scroll };
    case 'repoBookmark':
      return { ...s, repoBookmarks: withItem(s.repoBookmarks, msg.repo, !s.repoBookmarks.has(msg.repo)) };
    case 'bookmark':
      return { ...s, bookmarks: toggleRepoBookmark(s.bookmarks, msg.repo, msg.path) };
    case 'historyOpen': {
      const load = s.lastId + 1;
      const hist = { file: msg.file, load, commits: [], truncated: false, sel: undefined, notice: msg.notice };
      return { ...s, lastId: load, hist };
    }
    case 'historyLoaded':
      return withHist(s, msg.load, (h) => ({
        ...h,
        commits: msg.commits,
        truncated: msg.truncated,
        notice: msg.notice,
      }));
    case 'historyFailed':
      return withHist(s, msg.load, (h) => ({ ...h, notice: msg.notice }));
    case 'historyCommit':
      return s.hist ? { ...s, hist: { ...s.hist, sel: msg.hash } } : s;
    case 'historyClose':
      return { ...s, hist: undefined };
    case 'selectFile':
      return { ...s, selFile: msg.file };
    case 'showDiff':
      return { ...s, selFile: msg.file, hist: s.hist?.file === msg.file.path ? s.hist : undefined };
    case 'committing':
      return { ...s, committing: msg.on, undoAsk: msg.on ? undefined : s.undoAsk };
    case 'undoing':
      return { ...s, undoing: msg.on, undoAsk: msg.on ? undefined : s.undoAsk };
    case 'undone':
      // A draft the user already typed is kept
      return (s.commitMsg.get(msg.repo) ?? '').trim() !== ''
        ? s
        : { ...s, commitMsg: new Map([...s.commitMsg, [msg.repo, msg.message]]) };
    case 'undoAsk':
      return { ...s, undoAsk: s.undoAsk === msg.repo ? undefined : msg.repo };
    case 'committed':
      return { ...s, commitMsg: new Map([...s.commitMsg].filter(([repo]) => repo !== msg.repo)) };
    case 'commitMessage':
      return { ...s, commitMsg: new Map([...s.commitMsg, [msg.repo, msg.text]]) };
    case 'commitHeight':
      return { ...s, commitHeight: msg.height };
    case 'switchNotice':
      return { ...s, switchNotice: msg.notice };
    case 'target':
      return { ...s, target: msg.branch };
    case 'discardAsk':
      return { ...s, discard: sameFile(s.discard, msg.file) ? undefined : msg.file, discardDir: undefined };
    case 'discardAskDir': {
      const discardDir = s.discardDir === msg.key ? undefined : msg.key;
      return {
        ...s,
        discardDir,
        discard: undefined,
        closed: discardDir !== undefined ? withItem(s.closed, msg.section, false) : s.closed,
      };
    }
    case 'discardClear':
      return { ...s, discard: undefined, discardDir: undefined };
    case 'query': {
      const next = {
        ...s,
        query: { ...s.query, [msg.tab]: msg.text },
        graphFilter: s.graphFilter && !(msg.tab === 'graph' && msg.text.trim() === ''),
      };
      return isSearchTab(msg.tab) && msg.text.trim() === '' ? withGrep(next, msg.tab, undefined) : next;
    }
    case 'graphFilter':
      return { ...s, graphFilter: msg.on && s.query.graph.trim() !== '' };
    case 'showInChanges':
      return {
        ...s,
        query: { ...s.query, changes: msg.path },
        closed: new Set([...s.closed].filter((key) => !isChangesFold(key, msg.repo))),
      };
    case 'bookmarksPaneQuery':
      return { ...s, bookmarksPaneQuery: msg.text, repoGreps: msg.text.trim() === '' ? {} : s.repoGreps };
    case 'bookmarksPaneSearchMode':
      return { ...s, bookmarksPaneSearchMode: msg.mode, repoGreps: {} };
    case 'repoGrepStart':
      return repoGrepStart(s, msg.paths);
    case 'repoGrepLoaded':
      return repoGrepAnswer(s, msg, (g) => ({ ...g, result: loaded(msg.value) }));
    case 'repoGrepFailed':
      return repoGrepAnswer(s, msg, (g) => ({ ...g, result: failed(g.result, msg.message) }));
    case 'contentsLoading':
      return contentsLoading(s, msg.paths);
    case 'contentsLoaded':
      return s.repoContents[msg.path]?.load === msg.load
        ? withContents(s, msg.path, { load: msg.load, contents: loaded(msg.value) })
        : s;
    case 'contentsFailed': {
      const current = s.repoContents[msg.path];
      if (current?.load !== msg.load) return s;
      const [failure, contents] = failedLoad(s, current.contents, msg);
      return withContents({ ...s, failure }, msg.path, { load: msg.load, contents });
    }
    case 'searchMode':
      return withGrep({ ...s, searchMode: { ...s.searchMode, [msg.tab]: msg.mode } }, msg.tab, undefined);
    case 'grepStart':
      return grepStart(s, msg.tab);
    case 'grepLoaded':
      return grepAnswer(s, msg, (g) => ({ ...g, result: loaded(msg.value) }));
    case 'grepFailed':
      return grepAnswer(s, msg, (g) => ({ ...g, result: failed(g.result, msg.message) }));
  }
};

export const changedFiles = (s: PanelState): readonly ChangedFile[] =>
  s.files.type === 'ready' ? s.files.value.files : [];

/** The changes of `repo` behind its rows: the Bookmarks pane lists repos other than the selected one. */
export const repoChanges = (s: PanelState, repo: string): readonly ChangedFile[] => {
  if (s.selected === repo && s.files.type === 'ready') return s.files.value.files;
  const read = s.repoContents[repo]?.contents;
  return read?.type === 'ready' ? read.value.files : [];
};

export const knownBranches = (s: PanelState): readonly Branch[] =>
  s.branches.type === 'ready' ? s.branches.value : [];

export const activeRepos = (s: PanelState): readonly RepoStatus[] => s.repos.filter((r) => !s.hidden.has(r.path));

export const selectedRepo = (s: PanelState): RepoStatus | undefined => s.repos.find((r) => r.path === s.selected);

// The saved tab and the setting arrive separately: a hidden tab is never the shown one, whichever came last.
export const update = (s: PanelState, msg: Msg): PanelState => {
  const next = reduce(s, msg);
  return next.tab === 'pr' && !next.prEnabled ? { ...next, tab: 'changes' } : next;
};
