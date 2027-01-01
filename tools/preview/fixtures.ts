import type { PluginRequests as Requests } from 'orca';

import type {
  Branch,
  ChangedFile,
  GraphCommit,
  ReadableRepo,
  RepoStatus,
  ReviewThread,
  SkippedRepo,
} from '../../src/protocol/protocol';
type Input<K extends keyof Requests> = Requests[K] extends { input: infer I } ? I : void;
type Output<K extends keyof Requests> = Requests[K] extends { output: infer O } ? O : never;
export type Handlers = { [K in keyof Requests]?: (input: Input<K>) => Output<K> };
type AsyncHandlers = { [K in keyof Requests]?: (input: Input<K>) => Output<K> | Promise<Output<K>> };

export type Scenario = {
  title: string;
  storage: Record<string, unknown>;
  settings: Record<string, unknown>;
  handlers: AsyncHandlers;
  click?: string | readonly string[];
  dragPreview?: string;
  dropTarget?: string;
  /** Typed into the search box after `click`, then Enter. */
  search?: string;
  /** Presses the graph filter button after `search`. */
  filter?: boolean;
  /** A container to scroll to its end after the panel has drawn. */
  scrollEnd?: string;
};

export const ROOT = '/Users/dev/work';
const NOW = Date.UTC(2026, 11, 10, 9, 0);
const HOUR = 3_600_000;

export const repo = (name: string, over: Partial<ReadableRepo> = {}): ReadableRepo => ({
  name,
  path: `${ROOT}/${name}`,
  branch: 'main',
  detached: false,
  ahead: 0,
  behind: 0,
  staged: 0,
  unstaged: 0,
  untracked: 0,
  conflicts: 0,
  stash: 0,
  lastCommitAt: NOW - 5 * HOUR,
  lastCommitSubject: 'chore: update dependencies',
  linkedWorktree: false,
  ...over,
});

const REPOS: RepoStatus[] = [
  repo('api', {
    branch: 'feat/auth-refresh',
    upstream: 'origin/feat/auth-refresh',
    ahead: 2,
    staged: 2,
    unstaged: 3,
    untracked: 1,
    stash: 1,
    lastCommitSubject: 'feat: refresh tokens before they expire',
  }),
  repo('web', {
    upstream: 'origin/main',
    behind: 4,
    lastCommitAt: NOW - 30 * HOUR,
    lastCommitSubject: 'fix: keep the sidebar open on reload',
  }),
  repo('docs', { upstream: 'origin/main', lastCommitAt: NOW - 400 * HOUR }),
  repo('infra', {
    branch: 'release/2026-12',
    upstream: 'origin/release/2026-12',
    conflicts: 2,
    unstaged: 1,
    lastCommitSubject: 'Merge branch main into release/2026-12',
  }),
  repo('packages/ui', {
    branch: 'a1b2c3d',
    detached: true,
    lastCommitSubject: 'refactor: split the button styles',
  }),
  repo('packages/cli', { ahead: 0, lastCommitSubject: 'feat: add the init command' }),
  { name: 'legacy', path: `${ROOT}/legacy`, error: 'fatal: bad object HEAD' },
];

const SKIPPED: SkippedRepo[] = [
  { name: 'vendor-sdk', path: '/Users/dev/vendor-sdk', reason: 'outside-trusted', detail: '' },
  { name: 'tools', path: `${ROOT}/tools`, reason: 'risky-config', detail: 'core.fsmonitor' },
];

const FILES: ChangedFile[] = [
  { path: 'src/auth/refresh.ts', statusLetter: 'M', changeGroup: 'staged' },
  { path: 'src/auth/token.test.ts', statusLetter: 'A', changeGroup: 'staged' },
  { path: 'src/auth/session.ts', statusLetter: 'M', changeGroup: 'unstaged' },
  { path: 'src/routes/login.ts', statusLetter: 'M', changeGroup: 'unstaged' },
  { path: 'src/legacy/cookie.ts', statusLetter: 'D', changeGroup: 'unstaged' },
  { path: 'docs/auth.md', statusLetter: '?', changeGroup: 'untracked' },
];

const CONFLICT_FILES: ChangedFile[] = [
  { path: 'terraform/main.tf', statusLetter: 'U', changeGroup: 'conflict' },
  { path: 'terraform/variables.tf', statusLetter: 'U', changeGroup: 'conflict' },
  { path: 'README.md', statusLetter: 'M', changeGroup: 'unstaged' },
];

const TREE = [
  'package.json',
  'README.md',
  'tsconfig.json',
  'docs/auth.md',
  'src/index.ts',
  'src/auth/refresh.ts',
  'src/auth/session.ts',
  'src/auth/token.test.ts',
  'src/routes/login.ts',
  'src/routes/logout.ts',
  'src/legacy/cookie.ts',
];

const hit = (line: number, text: string) => ({ line, text, cutStart: false, cutEnd: false });

// The answer to any content search: the fake data does not depend on the query.
const GREP = {
  files: [
    { path: 'README.md', hits: [hit(3, 'Sign in with a token: see docs/auth.md')] },
    {
      path: 'src/auth/refresh.ts',
      hits: [hit(4, 'export const refreshToken = async (token: Token) => {'), hit(12, 'return renew(token);')],
    },
    { path: 'src/routes/login.ts', hits: [hit(8, 'const token = await signIn(req.body);')] },
  ],
  truncated: false,
};

const BRANCHES: Branch[] = [
  {
    name: 'feat/auth-refresh',
    remote: false,
    current: true,
    upstream: 'origin/feat/auth-refresh',
    track: '[ahead 2]',
    at: NOW - 5 * HOUR,
  },
  { name: 'main', remote: false, current: false, upstream: 'origin/main', track: '[behind 3]', at: NOW - 50 * HOUR },
  { name: 'fix/login-redirect', remote: false, current: false, track: '', at: NOW - 200 * HOUR },
  {
    name: 'origin/feat/auth-refresh',
    remote: true,
    current: false,
    track: '',
    at: NOW - 30 * HOUR,
  },
  { name: 'origin/main', remote: true, current: false, track: '', at: NOW - 20 * HOUR },
];

export const commit = (
  hash: string,
  parents: string[],
  hoursAgo: number,
  subject: string,
  refs: GraphCommit['refs'] = [],
): GraphCommit => ({ hash, parents, refs, author: 'Dev', at: NOW - hoursAgo * HOUR, subject });

export const GRAPH: GraphCommit[] = [
  commit('c9', ['c8'], 5, 'feat: refresh tokens before they expire', [
    { name: 'feat/auth-refresh', kind: 'head', current: true },
  ]),
  commit('c8', ['c5'], 8, 'test: cover the expiry window'),
  commit('c7', ['c6', 'c4'], 20, "Merge branch 'fix/login-redirect'", [
    { name: 'origin/main', kind: 'remote' },
    { name: 'main', kind: 'head' },
  ]),
  commit('c6', ['c3'], 26, 'docs: describe the session lifetime'),
  commit('c5', ['c3'], 30, 'feat: add the token store', [{ name: 'origin/feat/auth-refresh', kind: 'remote' }]),
  commit('c4', ['c3'], 40, 'fix: keep the redirect after login', [{ name: 'fix/login-redirect', kind: 'head' }]),
  commit('c3', ['c2'], 60, 'refactor: split the auth module', [{ name: 'v1.2.0', kind: 'tag' }]),
  commit('c2', ['c1'], 90, 'chore: update dependencies'),
  commit('c1', [], 120, 'feat: initial commit'),
];

const LONG_REF_GRAPH: GraphCommit[] = GRAPH.map((c) =>
  c.hash === 'c9'
    ? {
        ...c,
        subject: 'feat: refresh tokens before they expire, and retry once when the server rejects them',
        refs: [
          { name: 'feature/JIRA-1234-refresh-tokens-before-they-expire', kind: 'head', current: true },
          { name: 'origin/feature/JIRA-1234-refresh-tokens-before-they-expire', kind: 'remote' },
          { name: 'origin/main', kind: 'remote' },
          { name: 'v2.0.0-rc.1', kind: 'tag' },
        ],
      }
    : c,
);

export const base = (repos: RepoStatus[], over: Partial<Output<'repos.list'>> = {}): Handlers => ({
  'repos.list': () => ({
    root: ROOT,
    source: 'workspace:work',
    workspacePath: ROOT,
    blocked: '',
    repos,
    skipped: [],
    pending: [],
    tookMs: 42,
    ...over,
  }),
  'repo.status': ({ path }) => {
    const found = repos.find((r) => r.path === path);
    if (!found) throw new Error(`preview: no repo ${path}`);
    return found;
  },
  'repo.worktrees': () => ({ added: [], removed: [], skipped: [] }),
  'repo.files': ({ path }) => {
    const files = path.endsWith('/api') ? FILES : path.endsWith('/infra') ? CONFLICT_FILES : [];
    return { files, total: files.length };
  },
  'explorer.take': () => ({}),
  'trust.revocations': () => ({ ok: true, rules: [] }),
  'repo.tree': () => ({ paths: TREE, dirs: ['assets/', 'src/legacy/old/'], ignored: [], total: TREE.length }),
  'repo.grep': () => GREP,
  'repo.branches': () => ({ branches: BRANCHES }),
  'repo.graph': () => ({ commits: GRAPH, head: 'c9', hasMore: false }),
  'commit.detail': () => ({ body: '', files: [{ path: 'src/auth/refresh.ts', statusLetter: 'M' }] }),
  'file.log': () => ({ commits: [], truncated: false }),
  'agents.targets': () => ({ agents: [], chats: 0 }),
});

// One tip per topic branch, listed before any of their parents: each takes a lane of its own.
export const WIDE_GRAPH: GraphCommit[] = [
  ...Array.from({ length: 12 }, (_, i) =>
    commit(`w${i}`, [`p${i}`], i + 1, `feat: topic ${i + 1} of a change with a long subject to scroll to`, [
      { name: `topic/${i + 1}`, kind: 'head' },
    ]),
  ),
  ...Array.from({ length: 12 }, (_, i) => commit(`p${i}`, ['base'], i + 20, `test: cover topic ${i + 1}`)),
  commit('base', [], 100, 'chore: the common base'),
];

const pending = (): Promise<never> => new Promise(() => {});

export const selected = (name: string, tab: string, over: Record<string, unknown> = {}): Record<string, unknown> => ({
  tab,
  view: { selected: `${ROOT}/${name}`, scroll: 0, closed: [] },
  ...over,
});

const many: RepoStatus[] = Array.from({ length: 24 }, (_, i) =>
  repo(`${['apps', 'services', 'libs'][i % 3]}/project-${String(i + 1).padStart(2, '0')}`, {
    unstaged: i % 4 === 0 ? i + 1 : 0,
    behind: i % 5 === 0 ? 2 : 0,
    ahead: i % 7 === 0 ? 1 : 0,
  }),
);

const headerCrowded: RepoStatus[] = Array.from({ length: 300 }, (_, i) =>
  i < 100
    ? { name: `unreadable-${i}`, path: `${ROOT}/unreadable-${i}`, error: 'fatal: bad object HEAD' }
    : repo(`repo-${i}`, { conflicts: i < 200 ? 3 : 0 }),
);

const DEEP_DIRS = [
  'packages/web-dashboard/src/features/billing/components/invoice-table/',
  'packages/admin-console/src/features/billing/components/invoice-table/',
  'services/payment-gateway/src/main/java/com/example/payment/adapter/persistence/',
  '.claude/skills/release-automation-workflow-for-marketplace-publishing/',
  'docs/issues/explorer/',
];
const DEEP_FILE = 'android/app/src/androidTest/java/com/example/myapplication/ui/settings/SettingsTest.kt';
const DEEP_GONE = 'services/payment-gateway/src/main/resources/db/migration/removed.sql';
const DEEP_PATHS = [...DEEP_DIRS.map((dir) => `${dir}index.ts`), DEEP_FILE];

/** Folders, a file and a missing path too long for the sidebar, two of them alike but for one folder. */
const bookmarkPaths = (bookmarkPathDisplay: string): Scenario => ({
  title: `Long bookmark paths (${bookmarkPathDisplay})`,
  storage: selected('api', 'bookmarks', { bookmarks: { [`${ROOT}/api`]: [...DEEP_DIRS, DEEP_FILE, DEEP_GONE] } }),
  settings: { bookmarkPathDisplay },
  handlers: {
    ...base(REPOS),
    'repo.tree': () => ({ paths: DEEP_PATHS, dirs: [], ignored: [], total: DEEP_PATHS.length }),
  },
});

const BOOKMARKED_CHANGES = { [`${ROOT}/api`]: ['src/auth/session.ts', 'src/routes/'] };

const THREAD = { resolved: false, outdated: false, omitted: 0 };
const REVIEW_THREADS: readonly ReviewThread[] = [
  {
    ...THREAD,
    id: 'PRRT_1',
    path: 'src/auth/refresh.ts',
    place: { type: 'lines', side: 'new', line: 42 },
    url: 'https://github.com/acme/api/pull/42#discussion_r1',
    comments: [
      { author: 'alice', body: 'What happens when the token is null?', time: Date.parse('2026-12-15T08:00:00Z') },
    ],
  },
  {
    ...THREAD,
    id: 'PRRT_2',
    path: 'src/auth/clock.ts',
    place: { type: 'lines', side: 'new', line: 8 },
    resolved: true,
    comments: [{ author: 'carol', body: 'Rename this to now().' }],
  },
  {
    ...THREAD,
    id: 'PRRT_3',
    path: 'tests/auth/refresh.test.ts',
    place: { type: 'none' },
    outdated: true,
    comments: [{ author: 'bob', body: 'The type here could be narrower.' }],
  },
];

const PULL_REQUEST = {
  ok: true,
  unpushed: 2,
  threads: { ok: true, threads: REVIEW_THREADS },
  pr: {
    id: 'PR_preview',
    number: 42,
    title: 'Refresh the session token before it expires',
    state: 'open',
    isDraft: false,
    url: 'https://github.com/acme/api/pull/42',
    baseRefName: 'main',
    headRefName: 'feat/token-refresh',
    baseRefOid: 'c'.repeat(40),
    headRefOid: 'a'.repeat(40),
    totalFiles: 3,
    files: [
      { path: 'src/auth/clock.ts', statusLetter: 'A', additions: 18, deletions: 0, viewed: 'viewed' },
      { path: 'src/auth/refresh.ts', statusLetter: 'M', additions: 41, deletions: 9, viewed: 'changed' },
      { path: 'tests/auth/refresh.test.ts', statusLetter: 'M', additions: 25, deletions: 3, viewed: 'unviewed' },
    ],
    commits: [
      {
        oid: '1a2b3c4'.padEnd(40, '0'),
        headline: 'feat(auth): refresh the token before it expires',
        author: 'mika',
        time: Date.parse('2026-12-14T09:20:00Z'),
      },
      {
        oid: '5d6e7f8'.padEnd(40, '0'),
        headline: 'test(auth): cover the retry after a 401',
        author: 'mika',
        time: Date.parse('2026-12-15T02:05:00Z'),
      },
    ],
    body: '## Summary\n\nRefresh the token 60 seconds before it expires, so that long sessions no longer fail.\n\n- add a clock that tests can move\n- retry once after a 401',
    checks: [
      { name: 'typecheck', state: 'passing', url: 'https://github.com/acme/api/actions/runs/1', seconds: 41 },
      { name: 'lint', state: 'passing', url: 'https://github.com/acme/api/actions/runs/2', seconds: 31 },
      { name: 'test', state: 'passing', url: 'https://github.com/acme/api/actions/runs/3', seconds: 130 },
    ],
  },
} as const;

export const SCENARIOS = {
  headerCrowded: {
    title: 'Header with a three-digit attention count',
    storage: {},
    settings: {},
    handlers: base(headerCrowded),
  },
  headerClean: {
    title: 'Header with no repo that needs attention',
    storage: {},
    settings: {},
    handlers: base([repo('docs')]),
  },
  headerSetting: {
    title: 'Header while the rootDir setting is listed, not a workspace',
    storage: {},
    settings: {},
    handlers: base(REPOS, { source: 'setting' }),
  },
  headerAmbiguous: {
    title: 'Header while several workspaces share the name and branch',
    storage: {},
    settings: {},
    handlers: base(REPOS, { source: 'ambiguous' }),
  },
  headerAttentionOn: {
    title: 'Repositories narrowed to the repos that need attention',
    storage: {},
    settings: {},
    handlers: base(REPOS),
    click: '.pane-repos .attn-btn',
  },
  headerAllIndicators: {
    title: 'Header and Repositories header with attention, skipped and hidden repos',
    storage: { hidden: [`${ROOT}/docs`, `${ROOT}/web`] },
    settings: {},
    handlers: base(REPOS, { skipped: SKIPPED }),
    click: '.notice.warn button[aria-label="Dismiss"]',
  },
  changes: {
    title: 'Changes of a dirty repo',
    storage: selected('api', 'changes'),
    settings: {},
    handlers: base(REPOS, { skipped: SKIPPED }),
  },
  skippedDismissed: {
    title: 'Skipped repos, notice dismissed',
    storage: selected('api', 'changes'),
    settings: {},
    handlers: base(REPOS, { skipped: SKIPPED }),
    click: '.notice.warn button[aria-label="Dismiss"]',
  },
  nestedRepos: {
    title: 'Repos inside other repos',
    storage: selected('api', 'changes', {
      view: { selected: `${ROOT}/api`, scroll: 0, closed: ['pane:repo'] },
    }),
    settings: {},
    handlers: base([
      ...REPOS,
      repo('api/lib', { unstaged: 1 }),
      repo('api/lib/core'),
      repo('api/.worktrees/topic', { branch: 'topic', linkedWorktree: true }),
      repo('api/plugins/auth'),
    ]),
  },
  conflict: {
    title: 'Repo with conflicts, flat lists',
    storage: selected('infra', 'changes', { repoView: 'flat', fileView: 'flat' }),
    settings: { changesLayout: 'split' },
    handlers: base(REPOS),
  },
  graph: {
    title: 'Commit graph',
    storage: selected('api', 'graph'),
    settings: {},
    handlers: base(REPOS),
  },
  'graph-scheme-menu': {
    title: 'Graph colours menu, open',
    storage: selected('api', 'graph'),
    settings: { graphScheme: 'muted' },
    click: '.gtab .scheme-btn',
    handlers: base(REPOS),
  },
  'graph-colour-blind': {
    title: 'Commit graph in the colour-blind safe scheme',
    storage: selected('api', 'graph'),
    settings: { graphScheme: 'colour-blind' },
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: WIDE_GRAPH, head: 'w0', hasMore: false }) },
  },
  'graph-muted': {
    title: 'Commit graph in the muted scheme',
    storage: selected('api', 'graph'),
    settings: { graphScheme: 'muted' },
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: WIDE_GRAPH, head: 'w0', hasMore: false }) },
  },
  'graph-vivid': {
    title: 'Commit graph in the Vivid scheme',
    storage: selected('api', 'graph'),
    settings: { graphScheme: 'vivid' },
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: WIDE_GRAPH, head: 'w0', hasMore: false }) },
  },
  'graph-catppuccin': {
    title: 'Commit graph in the Catppuccin scheme',
    storage: selected('api', 'graph'),
    settings: { graphScheme: 'catppuccin' },
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: WIDE_GRAPH, head: 'w0', hasMore: false }) },
  },
  'graph-gruvbox': {
    title: 'Commit graph in the Gruvbox scheme',
    storage: selected('api', 'graph'),
    settings: { graphScheme: 'gruvbox' },
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: WIDE_GRAPH, head: 'w0', hasMore: false }) },
  },
  'graph-tableau': {
    title: 'Commit graph in the Tableau 10 scheme',
    storage: selected('api', 'graph'),
    settings: { graphScheme: 'tableau' },
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: WIDE_GRAPH, head: 'w0', hasMore: false }) },
  },
  'graph-carto-safe': {
    title: 'Commit graph in the CARTO Safe scheme',
    storage: selected('api', 'graph'),
    settings: { graphScheme: 'carto-safe' },
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: WIDE_GRAPH, head: 'w0', hasMore: false }) },
  },
  'graph-search': {
    title: 'Commit graph with a search',
    storage: selected('api', 'graph'),
    settings: {},
    click: '.gtools button[aria-label="Find a commit"]',
    handlers: base(REPOS),
    search: 'fix',
  },
  'graph-search-filter': {
    title: 'Commit graph filtered to the commits a search finds',
    storage: selected('api', 'graph'),
    settings: {},
    click: '.gtools button[aria-label="Find a commit"]',
    handlers: base(REPOS),
    search: 'feat',
    filter: true,
  },
  'graph-search-wide': {
    title: 'Commit graph with a search that matches rows far down',
    storage: selected('api', 'graph'),
    settings: {},
    click: '.gtools button[aria-label="Find a commit"]',
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: WIDE_GRAPH, head: 'w0', hasMore: false }) },
    search: 'topic 1',
  },
  'graph-wide': {
    title: 'Commit graph with more lanes than the column shows',
    storage: selected('api', 'graph'),
    settings: {},
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: WIDE_GRAPH, head: 'w0', hasMore: false }) },
  },
  'graph-wide-focus': {
    title: 'Commit graph scrolled to the node of the opened commit',
    storage: selected('api', 'graph'),
    settings: {},
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: WIDE_GRAPH, head: 'w0', hasMore: false }) },
    // The first row is the uncommitted changes: this is the tip in the last lane.
    click: '.grow:nth-child(13)',
  },
  'graph-tab-end': {
    title: 'Graph scrolled to the end, with more to load',
    storage: selected('api', 'graph'),
    settings: {},
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: WIDE_GRAPH, head: 'w0', hasMore: true }) },
    scrollEnd: '.gscroll',
  },
  'graph-tab-end-all': {
    title: 'Graph scrolled to the end, all loaded',
    storage: selected('api', 'graph'),
    settings: {},
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: WIDE_GRAPH, head: 'w0', hasMore: false }) },
    scrollEnd: '.gscroll',
  },
  'graph-more-loading': {
    title: 'Commit graph while the next page loads',
    storage: selected('api', 'graph'),
    settings: {},
    handlers: {
      ...base(REPOS),
      // The first load answers; the one for more history never does.
      'repo.graph': (input) =>
        (input as { limit: number }).limit > 300
          ? new Promise(() => undefined)
          : { commits: GRAPH, head: 'c9', hasMore: true },
    },
    click: '.gload',
  },
  'graph-more': {
    title: 'Commit graph with more history to load',
    storage: selected('api', 'graph'),
    settings: {},
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: GRAPH, head: 'c9', hasMore: true }) },
  },
  'graph-long-refs': {
    title: 'Commit graph with long and several refs',
    storage: selected('api', 'graph'),
    settings: {},
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: LONG_REF_GRAPH, head: 'c9', hasMore: false }) },
  },
  'graph-more-refs': {
    title: 'Commit graph with the menu of the other refs open',
    storage: selected('api', 'graph'),
    settings: {},
    handlers: { ...base(REPOS), 'repo.graph': () => ({ commits: LONG_REF_GRAPH, head: 'c9', hasMore: false }) },
    click: '.ref-more',
  },
  'graph-switch': {
    title: 'Commit graph asking before switching to a branch',
    storage: selected('api', 'graph'),
    settings: {},
    handlers: base(REPOS),
    click: 'button.ref-switch',
  },
  branches: {
    title: 'Branches',
    storage: selected('api', 'branches'),
    settings: {},
    handlers: base(REPOS),
  },
  'changes-bookmarked': {
    title: 'Changes with bookmarks',
    storage: selected('api', 'changes', { bookmarks: BOOKMARKED_CHANGES }),
    settings: {},
    handlers: base(REPOS),
  },
  'changes-bookmark-filter': {
    title: 'Changes filtered by bookmarks, hiding staged files',
    storage: selected('api', 'changes', { bookmarks: BOOKMARKED_CHANGES, changesBookmarked: true }),
    settings: {},
    handlers: base(REPOS),
  },
  'deep-tree': {
    title: 'Changes many folders down',
    storage: selected('api', 'changes'),
    settings: {},
    handlers: {
      ...base(REPOS),
      'repo.files': () => ({ files: [{ path: DEEP_FILE, statusLetter: 'M', changeGroup: 'unstaged' }], total: 1 }),
    },
  },
  pr: {
    title: 'Pull request',
    storage: selected('api', 'pr'),
    settings: { pullRequests: 'on' },
    handlers: { ...base(REPOS), 'repo.pr': () => PULL_REQUEST },
  },
  prLocal: {
    title: 'Local PR diff including uncommitted changes',
    storage: selected('api', 'pr'),
    settings: { pullRequests: 'on' },
    handlers: {
      ...base(REPOS),
      'repo.pr': () => PULL_REQUEST,
      'pr.local.files': () => ({
        files: [{ path: 'src/local.ts', statusLetter: 'A', additions: 8, deletions: 0, viewed: 'unviewed' }],
      }),
    },
    click: '[aria-label="Files"] button:last-child',
  },
  prFailing: {
    title: 'Pull request with failing checks and an open description',
    storage: selected('api', 'pr'),
    settings: { pullRequests: 'on' },
    handlers: {
      ...base(REPOS),
      'repo.pr': () => ({
        ...PULL_REQUEST,
        pr: {
          ...PULL_REQUEST.pr,
          checks: [
            { name: 'test', state: 'failing', url: 'https://github.com/acme/api/actions/runs/3', seconds: 130 },
            { name: 'build', state: 'pending' },
            { name: 'lint', state: 'passing', seconds: 31 },
          ],
        },
      }),
    },
    click: '.pr-description > summary',
  },
  prCommits: {
    title: 'Pull request with the commits open',
    storage: selected('api', 'pr'),
    settings: { pullRequests: 'on' },
    handlers: { ...base(REPOS), 'repo.pr': () => PULL_REQUEST },
    click: '.pr-commits > summary',
  },
  prDisabled: {
    title: 'PR support not turned on',
    storage: selected('api', 'pr'),
    settings: {},
    handlers: base(REPOS),
  },
  prNone: {
    title: 'No pull request for the branch',
    storage: selected('api', 'pr'),
    settings: { pullRequests: 'on' },
    handlers: { ...base(REPOS), 'repo.pr': () => ({ ok: false, reason: 'no-pull-request', error: '' }) },
  },
  explorer: {
    title: 'Explorer with file icons',
    storage: selected('api', 'explorer', { bookmarks: { [`${ROOT}/api`]: ['src/auth/refresh.ts'] } }),
    settings: { fileIcons: 'material' },
    handlers: base(REPOS),
  },
  explorerIgnored: {
    title: 'Explorer with ignored files and folders (Show ignored files on)',
    storage: selected('api', 'explorer'),
    settings: { showIgnored: 'on' },
    handlers: {
      ...base(REPOS),
      'repo.tree': ({ showIgnored }) => ({
        paths: TREE,
        dirs: [],
        ignored: showIgnored ? ['.env', 'dist/', 'node_modules/', 'debug.log'] : [],
        total: TREE.length,
      }),
      'repo.ignoredChildren': ({ dir }) => ({
        entries: [`${dir}.bin/`, `${dir}index.js`, `${dir}index.js.map`],
        truncated: false,
      }),
    },
  },
  'tab-drop-before': {
    title: 'Tab drop marker before a target',
    storage: selected('api', 'bookmarks'),
    settings: {},
    handlers: base(REPOS),
    dragPreview: '.tab[data-tab="graph"]',
    dropTarget: '.tab[data-tab="bookmarks"]',
  },
  'tab-drop-after': {
    title: 'Tab drop marker after a target',
    storage: selected('api', 'bookmarks'),
    settings: {},
    handlers: base(REPOS),
    dragPreview: '.tab[data-tab="explorer"]',
    dropTarget: '.tab[data-tab="branches"]',
  },
  'tab-drag-preview': {
    title: 'Compact tab drag preview',
    storage: selected('api', 'bookmarks'),
    settings: {},
    handlers: base(REPOS),
    dragPreview: '.tab[data-tab="bookmarks"]',
  },
  'tab-order': {
    title: 'Custom tab order',
    storage: selected('api', 'bookmarks', {
      tabOrder: ['graph', 'explorer', 'branches', 'bookmarks', 'changes'],
      bookmarks: { [`${ROOT}/api`]: ['README.md'] },
    }),
    settings: {},
    handlers: base(REPOS),
  },
  bookmarks: {
    title: 'Bookmarks',
    storage: selected('api', 'bookmarks', {
      bookmarks: { [`${ROOT}/api`]: ['src/auth/', 'README.md', 'src/gone.ts'] },
    }),
    settings: {},
    handlers: base(REPOS),
  },
  'bookmark-paths': bookmarkPaths('start'),
  'bookmark-paths-middle': bookmarkPaths('middle'),
  'bookmark-paths-initials': bookmarkPaths('initials'),
  'bookmarks-pane': {
    title: 'Bookmarks pane',
    storage: selected('api', 'changes', {
      bookmarks: {
        [`${ROOT}/api`]: ['src/auth/', 'README.md'],
        [`${ROOT}/web`]: ['package.json'],
        [`${ROOT}/docs`]: ['docs/'],
        [`${ROOT}/infra`]: ['README.md', 'src/gone.ts'],
      },
    }),
    settings: {},
    handlers: base(REPOS),
  },
  'pane-order': {
    title: 'Panes in a saved order: Bookmarks, Details, Repositories',
    storage: selected('api', 'changes', {
      paneOrder: ['bookmarks', 'repo', 'repos'],
      bookmarks: { [`${ROOT}/api`]: ['README.md'] },
    }),
    settings: {},
    handlers: base(REPOS),
  },
  'pane-order-no-repo': {
    title: 'Saved pane order with no repository selected',
    storage: { paneOrder: ['repo', 'bookmarks', 'repos'], bookmarks: { [`${ROOT}/api`]: ['README.md'] } },
    settings: {},
    handlers: base(REPOS),
  },
  'repo-bookmarks': {
    title: 'The repo folder bookmarked',
    storage: selected('api', 'bookmarks', { bookmarks: { [`${ROOT}/api`]: ['/'] } }),
    settings: {},
    handlers: base(REPOS),
  },
  'repo-folder-bookmark-button': {
    title: 'Explorer with the repo folder bookmarked',
    storage: selected('api', 'explorer', { bookmarks: { [`${ROOT}/api`]: ['/'] } }),
    settings: {},
    handlers: base(REPOS),
  },
  'repos-bookmarked': {
    title: 'Repositories narrowed to the bookmarked repos',
    storage: selected('api', 'changes', {
      reposBookmarked: true,
      repoBookmarks: [`${ROOT}/api`, `${ROOT}/packages/ui`],
    }),
    settings: {},
    handlers: base(REPOS),
  },
  'repos-bookmarked-none': {
    title: 'Repositories with no bookmarked repo to show',
    storage: selected('api', 'changes', { reposBookmarked: true }),
    settings: {},
    handlers: base(REPOS),
  },
  'content-search-bookmarks-pane': {
    title: 'Bookmarks pane searching the contents',
    storage: selected('api', 'changes', {
      bookmarks: {
        [`${ROOT}/api`]: ['src/auth/', 'README.md'],
        [`${ROOT}/web`]: ['package.json'],
        [`${ROOT}/docs`]: ['docs/'],
        [`${ROOT}/infra`]: ['README.md', 'src/gone.ts'],
      },
    }),
    settings: {},
    handlers: base(REPOS),
    click: 'button[aria-label="Search the contents of the files"]',
    search: 'token',
  },
  'repos-search': {
    title: 'Repo search',
    storage: {},
    settings: {},
    handlers: base(REPOS),
    click: 'button[aria-label="Search repos"]',
    search: 'feat',
  },
  'sort-explorer': {
    title: 'Explorer sorted by status',
    storage: selected('api', 'explorer', { sort: { explorer: 'status' } }),
    settings: {},
    handlers: base(REPOS),
  },
  'sort-bookmarks': {
    title: 'Bookmarks sorted by status',
    storage: selected('api', 'bookmarks', {
      sort: { bookmarks: 'status' },
      bookmarks: { [`${ROOT}/api`]: ['src/auth/', 'README.md', 'src/gone.ts'] },
    }),
    settings: {},
    handlers: base(REPOS),
  },
  'sort-changes': {
    title: 'Changes sorted by status',
    storage: selected('api', 'changes', { sort: { changes: 'status' } }),
    settings: {},
    handlers: base(REPOS),
  },
  'content-search': {
    title: 'Explorer searching the contents of the files',
    storage: selected('api', 'explorer'),
    settings: {},
    handlers: base(REPOS),
    click: 'button[aria-label="Search the contents of the files"]',
    search: 'token',
  },
  'content-search-bookmarks': {
    title: 'Bookmarks searching the contents of the files',
    storage: selected('api', 'bookmarks', {
      bookmarks: { [`${ROOT}/api`]: ['src/auth/', 'README.md', 'src/gone.ts'] },
    }),
    settings: {},
    handlers: base(REPOS),
    click: 'button[aria-label="Search the contents of the files"]',
    search: 'token',
  },
  loading: {
    title: 'Explorer still loading',
    storage: selected('api', 'explorer'),
    settings: {},
    handlers: { ...base(REPOS), 'repo.files': pending, 'repo.tree': pending },
  },
  failed: {
    title: 'Explorer that failed to load',
    storage: selected('api', 'explorer'),
    settings: {},
    handlers: {
      ...base(REPOS),
      'repo.tree': () => {
        throw new Error('git ls-files exited with 128');
      },
    },
  },
  changesFailed: {
    title: 'Changes that failed to load',
    storage: selected('api', 'changes'),
    settings: {},
    handlers: {
      ...base(REPOS),
      'repo.files': () => {
        throw new Error('git status exited with 128');
      },
    },
  },
  branchesFailed: {
    title: 'Branches that failed to load',
    storage: selected('api', 'branches'),
    settings: {},
    handlers: {
      ...base(REPOS),
      'repo.branches': () => {
        throw new Error('git branch exited with 128');
      },
    },
  },
  commitLoading: {
    title: 'Commit detail still loading',
    storage: selected('api', 'graph'),
    settings: {},
    handlers: { ...base(REPOS), 'commit.detail': pending },
    click: '.grow:not(.unc)',
  },
  commitFailed: {
    title: 'Commit detail that failed to load',
    storage: selected('api', 'graph'),
    settings: {},
    handlers: {
      ...base(REPOS),
      'commit.detail': () => {
        throw new Error('unknown revision c9');
      },
    },
    click: '.grow:not(.unc)',
  },
  undoCommitConfirm: {
    title: 'Changes asking before undoing the last commit',
    storage: selected('api', 'changes'),
    settings: {},
    handlers: base(REPOS),
    click: '.commit-actions .btn:not(.primary)',
  },
  discardConfirm: {
    title: 'Changes asking before deleting an untracked file',
    storage: selected('api', 'changes'),
    settings: {},
    handlers: base(REPOS),
    click: 'button[aria-label="Discard changes"]',
  },
  discardFolderConfirm: {
    title: 'Changes asking before discarding a folder',
    storage: selected('api', 'changes'),
    settings: {},
    handlers: base(REPOS),
    click: 'button[aria-label="Discard folder changes"]',
  },
  discardAllConfirm: {
    title: 'Changes asking before discarding everything',
    storage: selected('api', 'changes'),
    settings: {},
    handlers: base(REPOS),
    click: 'button[aria-label="Discard all changes"]',
  },
  clean: {
    title: 'Changes of a clean repo',
    storage: selected('web', 'changes'),
    settings: {},
    handlers: base(REPOS),
  },
  many: {
    title: 'Many repos, none selected',
    storage: {},
    settings: {},
    handlers: base(many),
  },
  manyCommit: {
    title: 'Many repos, a commit selected',
    storage: selected('apps/project-01', 'graph'),
    settings: {},
    handlers: base(many),
    click: '.grow:not(.unc)',
  },
  reposCollapsed: {
    title: 'Repositories pane collapsed',
    storage: selected('api', 'changes', {
      view: { selected: `${ROOT}/api`, scroll: 0, closed: ['pane:repos'] },
    }),
    settings: {},
    handlers: base(REPOS),
  },
  untrust: {
    title: 'Repository trust revocation confirmation',
    storage: selected('api', 'changes'),
    settings: {},
    handlers: base(REPOS),
    click: ['.trust-menu-btn', '.menu-item.danger'],
  },
  trustRevoked: {
    title: 'Explicitly revoked trust can be restored',
    storage: {},
    settings: {},
    handlers: base([], {
      skipped: [
        {
          name: 'api',
          path: ROOT + '/api',
          reason: 'trust-revoked',
          detail: ROOT + '/api',
          revocation: { scope: 'tree', path: ROOT + '/api' },
        },
      ],
    }),
  },
  untrustedList: {
    title: 'The Untrusted list shows each revocation rule and its restore button',
    storage: selected('api', 'changes'),
    settings: {},
    handlers: {
      ...base(REPOS),
      'trust.revocations': () => ({
        ok: true,
        rules: [
          { scope: 'repo', path: ROOT + '/old-experiment' },
          { scope: 'tree', path: ROOT + '/vendor' },
          {
            scope: 'repository',
            path: ROOT + '/sample-app',
            commonDir: ROOT + '/sample-app/.git',
            worktrees: [ROOT + '/sample-app', ROOT + '/sample-app-feat-x', '/tmp/sample-app-hotfix'],
          },
        ],
      }),
    },
    click: ['button[aria-label^="Untrusted"]', '.untrusted-row:last-child summary'],
  },
  untrustedListFailed: {
    title: 'The Untrusted list says why the revocation rules cannot be read',
    storage: selected('api', 'changes'),
    settings: {},
    handlers: {
      ...base(REPOS),
      'trust.revocations': () => ({ ok: false, error: 'invalid revoked trust setting' }),
    },
    click: ['button[aria-label^="Untrusted"]'],
  },
  blocked: {
    title: 'No trusted folders',
    storage: {},
    settings: {},
    handlers: base([], { blocked: 'no-trusted-dirs' }),
  },
} satisfies Record<string, Scenario>;
