import { CURRENT_BRANCH } from '../core/graph/layout';
import { type SearchTab } from '../core/panel/listquery';
import { showsIgnored, type ActionOutcome } from '../core/panel/model';
import { PANE_KEYS } from '../core/panel/panes';
import { loadsFor, type Load } from '../core/panel/selection';
import { bookmarkedRepos, searchedPaths } from '../core/repo/bookmarks';
import { explorerFiles, ignoredFiles, ignoredFolders, isListed } from '../core/repo/explorer';
import { scanReport } from '../core/repo/scan-change';

import { ALL_KEY, folderKey, repoKey, showScanReport, tracked } from './action-progress';
import { coalesce, latest, pool } from './async';
import { paneScroll, saveView, setIgnoredPref, setPref } from './persist';
import { req, invalidateRequests } from './rpc';
import { t, GRAPH_PAGE, S, dispatch, msg, changedFiles } from './state';

export const trustChanged = (paths: readonly string[]): void => {
  invalidateRequests();
  dispatch({ type: 'trustRevoked', paths });
  saveView();
  void refresh();
};

/** Repos read at a time for the Bookmarks pane (two requests each). */
const CONTENTS_PARALLEL = 3;

// ---- actions
const loadContents = async (paths: readonly string[]): Promise<void> => {
  dispatch({ type: 'contentsLoading', paths });
  const loads = paths.map((path) => ({ path, load: S.repoContents[path]?.load ?? 0 }));
  await pool(loads, CONTENTS_PARALLEL, async ({ path, load }) => {
    try {
      const [{ files }, tree] = await Promise.all([
        req('repo.files', { path }),
        req('repo.tree', { path, showIgnored: showsIgnored(S) }),
      ]);
      dispatch({ type: 'contentsLoaded', path, load, value: { files, tree } });
    } catch (e) {
      dispatch({ type: 'contentsFailed', path, load, failure: msg(e), message: t('treeErr', { msg: msg(e) }) });
    }
  });
};

const loadBookmarked = (): Promise<void> =>
  loadContents(bookmarkedRepos(S.repos, S.hidden, S.bookmarks).map((r) => r.path));

/** A repo bookmarked for the first time has not been read for the Bookmarks pane. */
export const readNewlyBookmarked = (path: string): void => {
  if (S.bookmarks[path] && !S.repoContents[path]) void loadContents([path]);
};

/** Runs the content search typed in the Bookmarks pane, in every repo it lists. */
export const searchBookmarksPane = async (): Promise<void> => {
  const before = S.lastId;
  const paths = bookmarkedRepos(S.repos, S.hidden, S.bookmarks).map((r) => r.path);
  dispatch({ type: 'repoGrepStart', paths });
  if (S.lastId === before) return;
  const searches = Object.entries(S.repoGreps).map(([path, g]) => ({ path, ...g }));
  await pool(searches, CONTENTS_PARALLEL, async ({ path, load, query }) => {
    try {
      const paths = searchedPaths(S.bookmarks[path]);
      const value = await req('repo.grep', { path, query, ...(paths ? { paths } : {}) });
      dispatch({ type: 'repoGrepLoaded', path, load, value });
    } catch (e) {
      dispatch({ type: 'repoGrepFailed', path, load, message: t('grepErr', { msg: msg(e) }) });
    }
  });
};

/** Shows the repo of a row of the Bookmarks pane in the Repo pane. */
export const openFromBookmarksPane = (path: string): void => {
  dispatch({ type: 'section', key: PANE_KEYS.repo, closed: false });
  if (S.selected === path) runLoads(path, loadsFor('tab', S.tab, !!S.graph));
  else void select(path);
};

let revocationsAsked = 0;

/** Reads the stored revocation rules; only the last answer counts. */
export const loadRevocations = async (): Promise<void> => {
  const mine = ++revocationsAsked;
  try {
    const outcome = await req('trust.revocations');
    if (mine !== revocationsAsked) return;
    dispatch(
      outcome.ok
        ? { type: 'revocationsLoaded', rules: outcome.rules }
        : { type: 'revocationsFailed', message: outcome.error },
    );
  } catch (e) {
    if (mine === revocationsAsked) dispatch({ type: 'revocationsFailed', message: msg(e) });
  }
};

export const refresh = coalesce(() => refreshOnce());

/** Statuses of the last scan that could not even be asked for. */
let unreadInScan = 0;

export const refreshManually = (): Promise<ActionOutcome> =>
  tracked(ALL_KEY, async () => {
    const before = { repos: S.repos, workspaceId: S.workspaceId };
    await refresh();
    if (S.selected !== undefined && S.tab === 'pr') await loadPr(S.selected);
    if (S.failure !== undefined) return 'failed';
    const report = before.workspaceId === S.workspaceId ? scanReport(before.repos, S.repos, unreadInScan) : undefined;
    if (report === undefined) return 'ok';
    showScanReport(report);
    return report.unreadable > 0 ? 'failed' : 'ok';
  });

/** Whether what is on screen was read before the workspace was left, and is still to be read again. */
let showingCached = false;
/** Counts the switches to a cached workspace: a scan asked before one of them is of the workspace left. */
let switches = 0;
const activeRequest = latest();

const showCached = (workspaceId: string): void => {
  const before = S.workspaceId;
  dispatch({ type: 'switched', workspaceId, left: paneScroll() });
  if (S.workspaceId === before) return;
  switches++;
  showingCached = true;
  saveView();
};

/**
 * Shows a workspace seen before without waiting for the scan, which takes seconds with many repos. Orca leaves the id
 * in the event of a folder workspace; without a remembered one, the worker is asked.
 */
export const showActiveWorkspace = async (hint: string | undefined): Promise<void> => {
  const current = activeRequest();
  if (hint !== undefined && S.workspaces.has(hint)) {
    showCached(hint);
    return;
  }
  let workspaceId: string | undefined;
  try {
    ({ workspaceId } = await req('workspace.active'));
  } catch {
    return; // the scan that follows shows it, and reports what fails
  }
  if (current() && workspaceId !== undefined) showCached(workspaceId);
};

/** Repos read by one request after a scan listed them, and requests at a time: Orca limits a panel's requests. */
const STATUS_BATCH = 8;
const STATUS_PARALLEL = 2;

/** Fills the rows of a scan one by one, then the status bar once; an answer to a scan since replaced is dropped. */
const readStatuses = async (paths: readonly string[]): Promise<void> => {
  unreadInScan = 0;
  if (paths.length === 0) return;
  const asked = switches;
  const batches = Array.from({ length: Math.ceil(paths.length / STATUS_BATCH) }, (_, i) =>
    paths.slice(i * STATUS_BATCH, (i + 1) * STATUS_BATCH),
  );
  await pool(batches, STATUS_PARALLEL, async (batch) => {
    const read = new Set<string>();
    try {
      for (const repo of (await req('repo.statuses', { paths: batch })).statuses) {
        read.add(repo.path);
        dispatch({ type: 'statusRead', repo });
      }
    } catch {
      // the rows below stay as they were
    }
    for (const path of batch) {
      if (read.has(path)) continue;
      unreadInScan++;
      dispatch({ type: 'statusUnread', path });
    }
  });
  if (asked === switches) await req('statusBar.refresh').catch(() => undefined);
};

const refreshOnce = async (): Promise<void> => {
  const asked = switches;
  void loadRevocations();
  try {
    const { pending, ...scan } = await req('repos.list', { defer: true });
    if (asked !== switches && scan.workspaceId !== S.workspaceId) {
      void refresh(); // queued after this round: it reads the workspace now shown
      return;
    }
    const before = { root: S.root, selected: S.selected, workspaceId: S.workspaceId };
    dispatch({ type: 'scanned', scan, pending, left: paneScroll() });
    const switched = S.workspaceId !== before.workspaceId;
    const opening = switched || showingCached || before.root === '';
    showingCached = false;
    // A pane that is new on screen is read as a selection reads it, a shown one as a rescan does.
    if (S.selected !== undefined && opening) openSelected(S.selected);
    else if (S.selected !== undefined) reloadSelected(S.selected);
    if (switched) {
      saveView();
      if (Object.keys(S.repoGreps).length > 0) void searchBookmarksPane();
    }
    // Awaited: a refresh that starts before the reads end would drop their answers every time.
    await Promise.all([readStatuses(pending), loadBookmarked()]);
  } catch (e) {
    dispatch({ type: 'scanFailed', failure: msg(e) });
  }
};

/** A read that failed falls back to scanning everything: it ended well only if that scan did. */
const afterFallback = async (): Promise<ActionOutcome> => {
  await refresh();
  return S.failure === undefined ? 'ok' : 'failed';
};

export const refreshRepo = async (path: string): Promise<ActionOutcome> => {
  if (S.selected === path) reloadSelected(path);
  if (S.bookmarks[path]) void loadContents([path]);
  try {
    dispatch({ type: 'repoRead', repo: await req('repo.status', { path }) });
    return 'ok';
  } catch {
    return afterFallback();
  }
};

/** Reads one folder of the workspace again, to list a worktree made in it without scanning every repo. */
export const refreshFolder = (folder: string): Promise<ActionOutcome> =>
  tracked(folderKey(folder), async () => {
    try {
      const { repos, skipped } = await req('repos.rescan', { folder });
      dispatch({ type: 'folderScanned', folder, repos, skipped });
      return 'ok';
    } catch {
      return afterFallback();
    }
  });

/** Reads the worktrees of one repo again, to list a new one and drop a removed one without scanning every repo. */
const refreshWorktrees = async (path: string): Promise<ActionOutcome> => {
  try {
    dispatch({ type: 'worktreesRead', ...(await req('repo.worktrees', { path })) });
    return 'ok';
  } catch {
    return afterFallback();
  }
};

export const refreshRepoManually = (path: string): Promise<ActionOutcome> =>
  tracked(repoKey(path), async () => {
    const status = await refreshRepo(path);
    const worktrees = await refreshWorktrees(path);
    if (S.selected === path && S.tab === 'pr') await loadPr(path);
    return status === 'ok' && worktrees === 'ok' ? 'ok' : 'failed';
  });

const openSelected = (path: string): void => {
  void loadBranches(path);
  const loads = loadsFor('select', S.tab, false);
  // A graph kept from the workspace is read again even if another tab is shown: opening its tab does not read it.
  runLoads(path, S.graph && !loads.includes('graph') ? [...loads, 'graph'] : loads, S.graph?.limit);
  for (const tab of ['explorer', 'bookmarks'] as const) if (S.grep[tab]) void searchContents(tab);
};

const reloadSelected = (path: string): void => {
  void loadBranches(path);
  runLoads(path, loadsFor('rescan', S.tab, S.graph !== undefined), S.graph?.limit);
};

export const resetRepoPane = (path: string | undefined): void => {
  dispatch({ type: 'select', path });
};

export const runLoads = (path: string, loads: readonly Load[], graphLimit?: number): void => {
  for (const load of loads) {
    if (load === 'files') void loadFiles(path);
    else if (load === 'graph') void loadGraph(path, graphLimit);
    else if (load === 'pr') void loadPr(path);
    else void loadTree(path);
  }
};

const loadFiles = async (path: string): Promise<void> => {
  dispatch({ type: 'filesLoading' });
  const load = S.filesLoad;
  try {
    const value = await req('repo.files', { path });
    dispatch({ type: 'filesLoaded', path, load, value });
  } catch (e) {
    dispatch({ type: 'filesFailed', path, load, failure: msg(e), message: t('filesErr', { msg: msg(e) }) });
  }
};

const loadBranches = async (path: string): Promise<void> => {
  dispatch({ type: 'branchesLoading' });
  const load = S.branchesLoad;
  try {
    const { branches } = await req('repo.branches', { path });
    dispatch({ type: 'branchesLoaded', path, load, branches });
  } catch (e) {
    dispatch({ type: 'branchesFailed', path, load, failure: msg(e), message: t('branchesErr', { msg: msg(e) }) });
  }
};

const loadPr = async (path: string): Promise<void> => {
  if (!S.prEnabled) return;
  dispatch({ type: 'prLoading' });
  const load = S.prLoad;
  try {
    const outcome = await req('repo.pr', { path }, 60_000);
    dispatch({ type: 'prLoaded', path, load, outcome });
  } catch (e) {
    dispatch({ type: 'prFailed', path, load, failure: msg(e), message: t('prErr', { msg: msg(e) }) });
  }
};

const loadTree = async (path: string): Promise<void> => {
  dispatch({ type: 'treeLoading' });
  const load = S.treeLoad;
  try {
    const value = await req('repo.tree', { path, showIgnored: showsIgnored(S) });
    dispatch({ type: 'treeLoaded', path, load, value });
  } catch (e) {
    dispatch({ type: 'treeFailed', path, load, failure: msg(e), message: t('treeErr', { msg: msg(e) }) });
  }
};

/** Shows or hides the ignored entries, and reads again what lists them: Explorer and the Bookmarks pane. */
export const setShowIgnored = (on: boolean): void => {
  setIgnoredPref(on);
  if (S.selected !== undefined) void loadTree(S.selected);
  void loadBookmarked();
};

/** Reads one level of an ignored folder the user opened. */
export const loadIgnoredDir = async (path: string, dir: string): Promise<void> => {
  dispatch({ type: 'ignoredLoading', path, dir });
  try {
    dispatch({ type: 'ignoredLoaded', path, dir, value: await req('repo.ignoredChildren', { path, dir }) });
  } catch (e) {
    dispatch({ type: 'ignoredFailed', path, dir, message: t('treeErr', { msg: msg(e) }) });
  }
};

/** Runs the content search typed in the box of `tab`, in the selected repo (Bookmarks: only under the bookmarks). */
export const searchContents = async (tab: SearchTab): Promise<void> => {
  const path = S.selected;
  const before = S.lastId;
  dispatch({ type: 'grepStart', tab });
  const g = S.grep[tab];
  if (path === undefined || !g || S.lastId === before) return;
  const { load, query } = g;
  const paths = tab === 'bookmarks' ? searchedPaths(S.bookmarks[path]) : undefined;
  try {
    const value = await req('repo.grep', { path, query, ...(paths ? { paths } : {}) });
    dispatch({ type: 'grepLoaded', tab, path, load, value });
  } catch (e) {
    dispatch({ type: 'grepFailed', tab, path, load, message: t('grepErr', { msg: msg(e) }) });
  }
};

export const select = async (path: string): Promise<void> => {
  resetRepoPane(path);
  const branches = loadBranches(path);
  saveView();
  runLoads(path, loadsFor('select', S.tab, false));
  await branches;
};

/** Selects the repo and shows the file, or the folder (ending with `/`), in the Explorer tab. */
export const showInExplorer = async (repoPath: string, path: string): Promise<void> => {
  const changed = S.selected !== repoPath;
  setPref('tab', 'explorer');
  dispatch({ type: 'reveal', repo: repoPath, file: path });
  saveView();
  if (changed) void loadBranches(repoPath);
  await Promise.all([loadFiles(repoPath), loadTree(repoPath)]);
  if (S.selected !== repoPath || S.tree.type !== 'ready') return;
  const { paths, dirs, ignored } = S.tree.value;
  const files = [...explorerFiles(paths, changedFiles()), ...ignoredFiles(ignored)];
  if (!isListed(path, files, [...dirs, ...ignoredFolders(ignored)]))
    dispatch({ type: 'notice', notice: t('revealNoFile', { file: path }) });
};

/** Points out in Explorer the file asked for from a diff tab, if one is waiting. */
export const takeReveal = async (): Promise<void> => {
  let target: { repoPath: string; file: string } | undefined;
  try {
    ({ target } = await req('explorer.take'));
  } catch (e) {
    dispatch({ type: 'notice', notice: msg(e) });
    return;
  }
  if (!target) return;
  const { repoPath, file } = target;
  const listed = (): boolean => S.repos.some((r) => r.path === repoPath);
  if (!listed()) await refresh();
  if (!listed()) {
    dispatch({ type: 'notice', notice: t('revealNoRepo', { path: repoPath }) });
    return;
  }
  await showInExplorer(repoPath, file);
};

/** Loads (or reloads) the graph; `limit` commits from the top. Keeps the selection if the commit is still there. */
export const loadGraph = async (
  path: string,
  limit = GRAPH_PAGE,
  branch = S.graph?.branch ?? CURRENT_BRANCH,
): Promise<void> => {
  dispatch({ type: 'graphLoading', limit, branch });
  const load = S.graph?.load ?? 0;
  try {
    const page = await req('repo.graph', {
      path,
      limit,
      remotes: S.graphRemotes,
      ...(branch ? { branch } : {}),
    });
    if (S.graph?.load !== load) return;
    dispatch({ type: 'graphLoaded', load, page });
  } catch (e) {
    dispatch({ type: 'graphFailed', load, notice: t('graphErr', { msg: msg(e) }) });
  }
};
