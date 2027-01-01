import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { Branch, GraphCommit, ReadableRepo } from '../../src/protocol/protocol';

import { emptyGraph, type GraphData } from '../../src/core/graph/state';
import { graphFilter, graphTabView, switchTarget, type GraphTabInput } from '../../src/core/panel/graph-tab';
import { LOADING } from '../../src/core/remote';

const repo = (over: Partial<ReadableRepo> = {}): ReadableRepo => ({
  name: 'app',
  path: '/w/app',
  branch: 'main',
  detached: false,
  ahead: 0,
  behind: 0,
  staged: 0,
  unstaged: 0,
  untracked: 0,
  conflicts: 0,
  stash: 0,
  lastCommitSubject: '',
  linkedWorktree: false,
  ...over,
});

const commit = (hash: string, parents: string[] = []): GraphCommit => ({
  hash,
  author: 'a',
  at: 0,
  subject: `s-${hash}`,
  parents,
  refs: [],
});

const branch = (name: string, over: Partial<Branch> = {}): Branch => ({
  name,
  remote: false,
  current: false,
  track: '',
  ...over,
});

const graph = (over: Partial<GraphData> = {}): GraphData => ({
  ...emptyGraph(300, ''),
  loading: false,
  head: 'c2',
  commits: [commit('c2', ['c1']), commit('c1')],
  ...over,
});

const input = (over: Partial<GraphTabInput> = {}): GraphTabInput => ({
  graph: graph(),
  repo: repo(),
  branches: [],
  remotes: false,
  search: { query: '', cursor: 0, filter: false },
  ...over,
});

const ready = (over: Partial<GraphTabInput> = {}) => {
  const view = graphTabView(input(over));
  assert.equal(view.type, 'ready');
  return view.type === 'ready' ? view : assert.fail('not ready');
};

test('before the first load the tab shows the loading state', () => {
  assert.deepEqual(graphTabView(input({ graph: undefined })), { type: 'loading' });
});

test('the branch choices are all, the current branch, then the local branches only', () => {
  const view = ready({
    branches: [branch('main', { current: true }), branch('origin/main', { remote: true }), branch('dev')],
  });
  assert.deepEqual(view.branches, [
    { value: '', selected: true, label: { type: 'all' } },
    { value: 'HEAD', selected: false, label: { type: 'current', branch: { type: 'named', name: 'main' } } },
    { value: 'main', selected: false, label: { type: 'named', name: 'main' } },
    { value: 'dev', selected: false, label: { type: 'named', name: 'dev' } },
  ]);
});

test('the chosen branch is the only one selected', () => {
  const selected = (branchName: string) =>
    ready({ graph: graph({ branch: branchName }), branches: [branch('dev')] })
      .branches.filter((o) => o.selected)
      .map((o) => o.value);
  assert.deepEqual(selected(''), ['']);
  assert.deepEqual(selected('HEAD'), ['HEAD']);
  assert.deepEqual(selected('dev'), ['dev']);
});

test('on a detached HEAD the current-branch choice says so', () => {
  const view = ready({ repo: repo({ detached: true }) });
  assert.deepEqual(view.branches[1]?.label, { type: 'current', branch: { type: 'detached' } });
});

test('changes in the working tree add an uncommitted line first, with the number of files', () => {
  const view = ready({ repo: repo({ staged: 1, unstaged: 2, untracked: 3, conflicts: 1 }) });
  assert.deepEqual(view.lines[0], { type: 'uncommitted', files: 7, gaps: [] });
  assert.equal(view.lines.length, 3);
  assert.equal(view.layout.rows.length, 3);
});

test('no uncommitted line for a clean repo, another branch, or an unknown HEAD', () => {
  const dirty = repo({ unstaged: 1 });
  const lines = (over: Partial<GraphTabInput>) => ready(over).lines.length;
  assert.equal(lines({ repo: repo() }), 2);
  assert.equal(lines({ repo: dirty, graph: graph({ branch: 'dev' }) }), 2);
  assert.equal(lines({ repo: dirty, graph: graph({ head: undefined }) }), 2);
  assert.equal(lines({ repo: dirty, graph: graph({ branch: 'HEAD' }) }), 3);
});

test('the commit that is open is the current line', () => {
  const open = { hash: 'c1', detail: LOADING, fileSel: undefined };
  const view = ready({ graph: graph({ commit: open }) });
  assert.deepEqual(
    view.lines.map((l) => l.type === 'commit' && l.current),
    [false, true],
  );
});

test('loadingMore is set only while a load of more commits is in flight', () => {
  assert.equal(ready({ graph: graph({ loading: true, loadingMore: true }) }).loadingMore, true);
  assert.equal(ready({ graph: graph({ loading: false, loadingMore: true }) }).loadingMore, false);
});

test('an empty notice is no notice, and the rest of the graph state is carried over', () => {
  assert.equal(ready().notice, undefined);
  const view = ready({
    graph: graph({ notice: 'too long', hasMore: true, loading: true, limit: 600, branch: 'dev' }),
    remotes: true,
  });
  assert.equal(view.notice, 'too long');
  assert.equal(view.hasMore, true);
  assert.equal(view.loading, true);
  assert.equal(view.loadingMore, false);
  assert.equal(view.limit, 600);
  assert.equal(view.remotes, true);
  assert.equal(view.scrollKey, 'graph:/w/app:dev');
});

test('graphTabView: a shown branch that is not a local branch is added to the choices and selected', () => {
  const { branches: options } = ready({ graph: graph({ branch: 'refs/remotes/origin/main' }) });
  assert.deepEqual(options.at(-1), {
    value: 'refs/remotes/origin/main',
    selected: true,
    label: { type: 'named', name: 'origin/main' },
  });
});

test('graphFilter: a remote branch is named by its full ref, a local one by its name', () => {
  assert.equal(graphFilter(branch('main')), 'main');
  assert.equal(graphFilter(branch('origin/main', { remote: true })), 'refs/remotes/origin/main');
});

test('switchTarget: a label leads to the branch of its kind, except the current one and tags', () => {
  const branches = [branch('main'), branch('dev', { current: true }), branch('origin/main', { remote: true })];
  assert.equal(switchTarget({ name: 'main', kind: 'head' }, branches), branches[0]);
  assert.equal(switchTarget({ name: 'origin/main', kind: 'remote' }, branches), branches[2]);
  assert.equal(switchTarget({ name: 'dev', kind: 'head', current: true }, branches), undefined);
  assert.equal(switchTarget({ name: 'main', kind: 'tag' }, branches), undefined);
  assert.equal(switchTarget({ name: 'refs/stash', kind: 'head' }, branches), undefined);
});

const founds = (over: Partial<GraphTabInput>) =>
  ready(over).lines.map((l) => (l.type === 'commit' ? l.found : undefined));

const searched = (query: string, cursor = 0): Partial<GraphTabInput> => ({
  graph: graph({
    head: 'c3',
    commits: [commit('c3', ['c2']), commit('c2', ['c1']), commit('c1')],
  }),
  search: { query, cursor, filter: false },
});

test('graph search: without a query no line is marked', () => {
  assert.deepEqual(founds(searched('')), ['none', 'none', 'none']);
  assert.equal(ready(searched('')).search.position, undefined);
});

test('graph search: every line stays, the matches are marked and the current one is the focus', () => {
  assert.deepEqual(founds(searched('c2 s-c', 0)), ['miss', 'focus', 'miss']);
  assert.deepEqual(founds(searched('s-c', 1)), ['hit', 'focus', 'hit']);
  assert.deepEqual(ready(searched('s-c', 1)).search, { matches: 3, position: 1, filter: false });
});

test('graph search: a cursor past the last match stays on the last match', () => {
  assert.deepEqual(founds(searched('s-c', 9)), ['hit', 'hit', 'focus']);
});

test('graph search: a query without a match marks every line as a miss', () => {
  assert.deepEqual(founds(searched('zzz')), ['miss', 'miss', 'miss']);
  assert.deepEqual(ready(searched('zzz')).search, { matches: 0, position: undefined, filter: false });
});

test('graph search: with an uncommitted line, the marks stay on their own commits', () => {
  const view = ready({ ...searched('c2 s-c', 0), repo: repo({ unstaged: 1 }) });
  assert.deepEqual(
    view.lines.map((l) => (l.type === 'commit' ? `${l.commit.hash}:${l.found}` : l.type)),
    ['uncommitted', 'c3:miss', 'c2:focus', 'c1:miss'],
  );
});

test('graph search: a blank query is no search, so no line is dimmed', () => {
  assert.deepEqual(founds(searched('   ')), ['none', 'none', 'none']);
});

const fourCommits = (over: Partial<GraphData> = {}): GraphData =>
  graph({
    head: 'c4',
    commits: [commit('c4', ['c3']), commit('c3', ['c2']), commit('c2', ['c1']), commit('c1')],
    ...over,
  });

const filtered = (query: string, over: Partial<GraphTabInput> = {}): Partial<GraphTabInput> => ({
  graph: fourCommits(),
  search: { query, cursor: 0, filter: true },
  ...over,
});

const hashesOf = (view: ReturnType<typeof ready>): string[] =>
  view.lines.map((l) => (l.type === 'commit' ? l.commit.hash : l.type));

test('graph filter: only the matching commits stay, and the layout has a row for each', () => {
  const view = ready(filtered('c3 s-c'));
  assert.deepEqual(hashesOf(view), ['c3']);
  assert.deepEqual(
    view.layout.rows.map((r) => r.hash),
    ['c3'],
  );
});

test('graph filter: without the filter every commit stays', () => {
  const view = ready({ ...filtered('c3'), search: { query: 'c3', cursor: 0, filter: false } });
  assert.deepEqual(hashesOf(view), ['c4', 'c3', 'c2', 'c1']);
});

test('graph filter: the uncommitted line stays, and the links skip what is dropped', () => {
  const view = ready({ ...filtered('c2'), repo: repo({ unstaged: 1 }) });
  assert.deepEqual(hashesOf(view), ['uncommitted', 'c2']);
  assert.deepEqual(view.layout.rows[0]?.parents, ['c2']);
  assert.deepEqual(view.layout.rows[0]?.gaps, { c2: 2 });
  assert.deepEqual(view.lines[0]?.gaps, [2]);
});

test('graph filter: an open commit that does not match stays dimmed', () => {
  const open = { hash: 'c1', detail: LOADING, fileSel: undefined };
  const view = ready(filtered('c3', { graph: fourCommits({ commit: open }) }));
  assert.deepEqual(hashesOf(view), ['c3', 'c1']);
  assert.deepEqual(
    view.lines.map((l) => (l.type === 'commit' ? l.found : 'none')),
    ['focus', 'miss'],
  );
});

test('graph filter: an empty query turns the filter off', () => {
  const view = ready(filtered('  '));
  assert.deepEqual(hashesOf(view), ['c4', 'c3', 'c2', 'c1']);
  assert.equal(view.search.filter, false);
});

test('graph filter: a query without a match leaves no commit but keeps the filter on', () => {
  const view = ready(filtered('zzz'));
  assert.deepEqual(hashesOf(view), []);
  assert.deepEqual(view.search, { matches: 0, position: undefined, filter: true });
});

test('graph filter: commits loaded later are filtered too', () => {
  const more = fourCommits({ head: 'c5', commits: [commit('c5', ['c4']), ...fourCommits().commits] });
  assert.deepEqual(hashesOf(ready(filtered('s-c5'))), []);
  assert.deepEqual(hashesOf(ready(filtered('s-c5', { graph: more }))), ['c5']);
});

test('graph filter: without the filter the layout key does not depend on the query', () => {
  const key = (query: string) => ready({ ...filtered(query), search: { query, cursor: 0, filter: false } }).layout.key;
  assert.equal(key('c3'), key('c2'));
  assert.equal(key('c3'), key(''));
});

test('graph filter: the layout input carries every row only while the filter is on, to keep the colours', () => {
  assert.deepEqual(
    ready(filtered('c3')).layout.full?.map((r) => r.hash),
    ['c4', 'c3', 'c2', 'c1'],
  );
  assert.equal(ready({ ...filtered('c3'), search: { query: 'c3', cursor: 0, filter: false } }).layout.full, undefined);
});

test('graph filter: the layout key changes with what is shown', () => {
  const a = ready(filtered('c3')).layout.key;
  const b = ready(filtered('c2')).layout.key;
  assert.notEqual(a, b);
  assert.notEqual(a, ready({ ...filtered('c3'), search: { query: 'c3', cursor: 0, filter: false } }).layout.key);
});

test('graph filter: a line carries the count of the commits its links pass over, for its tooltip', () => {
  const open = { hash: 'c1', detail: LOADING, fileSel: undefined };
  const view = ready({
    ...filtered('s-c4', { graph: fourCommits({ commit: open }) }),
    repo: repo({ unstaged: 1 }),
  });
  assert.deepEqual(
    view.lines.map((l) => [l.type === 'commit' ? l.commit.hash : l.type, l.gaps]),
    [
      ['uncommitted', []],
      ['c4', [2]],
      ['c1', []],
    ],
  );
});

test('graph filter: an unfiltered line carries no count', () => {
  const view = ready({ ...filtered('c3'), search: { query: 'c3', cursor: 0, filter: false } });
  assert.deepEqual(
    view.lines.map((l) => l.gaps),
    [[], [], [], []],
  );
});
