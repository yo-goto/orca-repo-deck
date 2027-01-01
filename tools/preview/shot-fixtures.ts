import type { ChangedFile, GraphCommit, RepoStatus } from '../../src/protocol/protocol';

// The scenarios of the store screenshots (tools/brand/shots.ts). Everything in them is made up.
import type { DocView } from '../../src/core/diff/controls';
import type { DiffPayload } from '../../src/core/diff/diff';

import { ROOT, base, commit, repo, selected, type Scenario } from './fixtures';

const REPOS: RepoStatus[] = [
  repo('api', {
    branch: 'feat/rate-limit',
    upstream: 'origin/feat/rate-limit',
    ahead: 2,
    staged: 2,
    unstaged: 2,
    untracked: 1,
    lastCommitSubject: 'feat: limit requests per client',
  }),
  repo('web', { upstream: 'origin/main', behind: 3, lastCommitSubject: 'fix: keep the menu open on reload' }),
  repo('mobile', { branch: 'release/2.4', upstream: 'origin/release/2.4', unstaged: 1 }),
  repo('infra', { upstream: 'origin/main', ahead: 1, lastCommitSubject: 'chore: raise the pool size' }),
  repo('docs', { upstream: 'origin/main', lastCommitSubject: 'docs: describe the session lifetime' }),
];

const FILES: Record<string, ChangedFile[]> = {
  api: [
    { path: 'src/limit/bucket.ts', statusLetter: 'A', changeGroup: 'staged' },
    { path: 'src/limit/middleware.ts', statusLetter: 'M', changeGroup: 'staged' },
    { path: 'src/routes/login.ts', statusLetter: 'M', changeGroup: 'unstaged' },
    { path: 'src/server.ts', statusLetter: 'M', changeGroup: 'unstaged' },
    { path: 'docs/limits.md', statusLetter: '?', changeGroup: 'untracked' },
  ],
  mobile: [{ path: 'src/screens/Settings.tsx', statusLetter: 'M', changeGroup: 'unstaged' }],
};

const TREE = [
  'docs/limits.md',
  'src/limit/bucket.ts',
  'src/limit/middleware.ts',
  'src/routes/login.ts',
  'src/routes/logout.ts',
  'src/index.ts',
  'src/server.ts',
  'package.json',
  'README.md',
  'tsconfig.json',
];

const GRAPH: GraphCommit[] = [
  commit('c9e41ab', ['8b2f0cd'], 2, 'feat: limit requests per client', [
    { name: 'feat/rate-limit', kind: 'head', current: true },
  ]),
  commit('8b2f0cd', ['51ad7e9'], 6, 'test: cover the refill window'),
  commit('a07c3f2', ['3de9b14', '77f1c08'], 20, "Merge branch 'fix/login-redirect'", [
    { name: 'main', kind: 'head' },
    { name: 'origin/main', kind: 'remote' },
  ]),
  commit('3de9b14', ['51ad7e9'], 26, 'docs: describe the session lifetime'),
  commit('51ad7e9', ['1c4a6b3'], 30, 'feat: add the token bucket', [
    { name: 'origin/feat/rate-limit', kind: 'remote' },
  ]),
  commit('77f1c08', ['1c4a6b3'], 40, 'fix: keep the redirect after login'),
  commit('1c4a6b3', ['e52d9a7'], 60, 'refactor: split the auth module', [{ name: 'v1.2.0', kind: 'tag' }]),
  commit('e52d9a7', ['04bb8c1'], 90, 'chore: update dependencies'),
  commit('04bb8c1', [], 120, 'feat: initial commit'),
];

const handlers: Scenario['handlers'] = {
  ...base(REPOS),
  'repo.files': ({ path }) => {
    const files = FILES[path.slice(ROOT.length + 1)] ?? [];
    return { files, total: files.length };
  },
  'repo.tree': () => ({ paths: TREE, dirs: [], ignored: [], total: TREE.length }),
  'repo.graph': () => ({ commits: GRAPH, head: 'c9e41ab', hasMore: false }),
  'commit.detail': () => ({
    body: '',
    files: [
      { path: 'src/limit/bucket.ts', statusLetter: 'A' },
      { path: 'src/limit/middleware.ts', statusLetter: 'M' },
      { path: 'src/server.ts', statusLetter: 'M' },
    ],
  }),
};

const BOOKMARKS = {
  [`${ROOT}/api`]: ['src/limit/', 'src/server.ts', 'README.md'],
  [`${ROOT}/web`]: ['package.json', 'src/app/routes.tsx'],
  [`${ROOT}/mobile`]: ['src/screens/Settings.tsx'],
  [`${ROOT}/infra`]: ['terraform/main.tf'],
  [`${ROOT}/docs`]: ['guides/', 'README.md'],
};

// The files of each repo, so that every bookmark exists and the folders have something in them.
const BOOKMARKED_TREES: Record<string, string[]> = {
  api: TREE,
  web: ['package.json', 'src/app/routes.tsx'],
  mobile: ['src/screens/Settings.tsx'],
  infra: ['terraform/main.tf'],
  docs: ['README.md', 'guides/setup.md', 'guides/deploy.md'],
};

export const SHOT_SCENARIOS = {
  shotChanges: {
    title: 'Store screenshot: repos and changes',
    storage: selected('api', 'changes'),
    settings: { fileIcons: 'material' },
    handlers,
  },
  shotExplorer: {
    title: 'Store screenshot: explorer',
    storage: selected('api', 'explorer', { bookmarks: { [`${ROOT}/api`]: ['src/server.ts'] } }),
    settings: { fileIcons: 'material' },
    handlers,
    // Open src, then its two folders.
    click: [
      '.list > details.dir:nth-of-type(2) > summary',
      'details.dir[open] details.dir:not([open]) > summary',
      'details.dir[open] details.dir:not([open]) > summary',
    ],
  },
  shotBookmarks: {
    title: 'Store screenshot: bookmarks of all repos',
    storage: selected('api', 'changes', { bookmarks: BOOKMARKS }),
    settings: { fileIcons: 'material' },
    handlers: {
      ...handlers,
      'repo.tree': ({ path }) => {
        const paths = BOOKMARKED_TREES[path.slice(ROOT.length + 1)] ?? [];
        return { paths, dirs: [], ignored: [], total: paths.length };
      },
    },
  },
  shotGraph: {
    title: 'Store screenshot: commit graph',
    storage: selected('api', 'graph', {
      view: { selected: `${ROOT}/api`, scroll: 0, closed: ['pane:repos'] },
    }),
    settings: { fileIcons: 'material' },
    handlers,
    click: '.grow:not(.unc)',
  },
} satisfies Record<string, Scenario>;

export const SHOT_DIFF = {
  title: 'api · src/limit/middleware.ts',
  file: 'src/limit/middleware.ts',
  diff: [
    'diff --git a/src/limit/middleware.ts b/src/limit/middleware.ts',
    '--- a/src/limit/middleware.ts',
    '+++ b/src/limit/middleware.ts',
    '@@ -1,14 +1,19 @@',
    " import type { Handler } from '../server';",
    "+import { take } from './bucket';",
    ' ',
    '-const LIMIT = 100;',
    '+const LIMIT = 60;',
    '+const WINDOW_MS = 60_000;',
    ' ',
    ' export const limit = (next: Handler): Handler => {',
    '   return async (request) => {',
    '-    const count = await hits(request.ip);',
    '-    if (count > LIMIT) {',
    "-      return new Response('Too many requests', { status: 429 });",
    '+    const bucket = take(request.ip, { limit: LIMIT, windowMs: WINDOW_MS });',
    '+    if (!bucket.ok) {',
    "+      return new Response('Too many requests', {",
    '+        status: 429,',
    "+        headers: { 'retry-after': String(bucket.retryAfter) },",
    '+      });',
    '     }',
    '     return next(request);',
    '   };',
    ' };',
    '',
  ].join('\n'),
};

type Edit = readonly [kind: ' ' | '-' | '+', text: string];

// A full-context diff of one file, from its lines with the mark of each: kept, removed or added.
const unified = (file: string, edits: readonly Edit[]): string => {
  const count = (marks: readonly string[]) => edits.filter(([kind]) => marks.includes(kind)).length;
  return [
    `diff --git a/${file} b/${file}`,
    `--- a/${file}`,
    `+++ b/${file}`,
    `@@ -1,${count([' ', '-'])} +1,${count([' ', '+'])} @@`,
    ...edits.map(([kind, text]) => kind + text),
    '',
  ].join('\n');
};

// A small chart of one limit: a bar as long as the limit, under its label.
const limitChart = (limit: number, color: string): string =>
  `data:image/svg+xml;base64,${btoa(
    `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="72" viewBox="0 0 360 72" font-family="sans-serif">` +
      `<rect width="360" height="72" rx="10" fill="#161b22"/>` +
      `<text x="16" y="28" font-size="15" fill="#c9d1d9">Limit: ${limit} requests per minute</text>` +
      `<rect x="16" y="40" width="${limit * 3}" height="16" rx="8" fill="${color}"/>` +
      `</svg>`,
  )}`;

const LIMITS_IMAGE = 'limits.svg';

export const SHOT_RENDERED: DiffPayload = {
  title: 'api · docs/limits.md',
  file: 'docs/limits.md',
  diff: unified('docs/limits.md', [
    [' ', '# Rate limits'],
    [' ', ''],
    ['-', 'Each client may send 100 requests per minute. Past that, the server answers 429.'],
    ['+', 'Each client has a token bucket that refills at $r$ tokens per second.'],
    [' ', ''],
    ['-', '$$'],
    ['-', 'r = \\frac{100}{60} \\approx 1.67'],
    ['-', '$$'],
    ['+', '$$'],
    ['+', 'r = \\frac{60}{60} = 1'],
    ['+', '$$'],
    [' ', ''],
    [' ', '| Route | Limit | Window |'],
    [' ', '| --- | --- | --- |'],
    [' ', '| `/login` | 10 | 1 min |'],
    ['-', '| `/api/*` | 100 | 1 min |'],
    ['+', '| `/api/*` | 60 | 1 min |'],
    ['+', '| `/export` | 5 | 1 hour |'],
    [' ', ''],
    [' ', '```mermaid'],
    [' ', 'flowchart LR'],
    ['-', '  Request --> Count{Under limit?}'],
    ['-', '  Count -- yes --> Handler'],
    ['-', '  Count -- no --> Reject[429]'],
    ['+', '  Request --> Bucket{Token left?}'],
    ['+', '  Bucket -- yes --> Handler'],
    ['+', '  Bucket -- no --> Wait[Set retry-after]'],
    ['+', '  Wait --> Reject[429]'],
    [' ', '```'],
    [' ', ''],
    [' ', `![Requests per minute](${LIMITS_IMAGE})`],
  ]),
  images: {
    data: { old: limitChart(100, '#f85149'), new: limitChart(60, '#3fb950') },
    before: { [LIMITS_IMAGE]: 'old' },
    after: { [LIMITS_IMAGE]: 'new' },
  },
};

// An edited code block among unchanged text: shown by Pierre as one diff.
export const SHOT_RENDERED_FENCE: DiffPayload = {
  title: 'api · docs/client.md',
  file: 'docs/client.md',
  diff: unified('docs/client.md', [
    [' ', '# Client'],
    [' ', ''],
    ['-', 'Create the client and send a request.'],
    ['+', 'Create the client with a retry limit and send a request.'],
    [' ', ''],
    [' ', '```ts'],
    [' ', "import { Client } from './client';"],
    [' ', ''],
    ['-', "const client = new Client({ url: 'https://api.example.com' });"],
    ['+', "const client = new Client({ url: 'https://api.example.com', retries: 3 });"],
    [' ', 'const res = await client.get("/limits");'],
    [' ', 'console.log(res.status);'],
    [' ', 'console.log(res.headers);'],
    [' ', 'console.log(await res.json());'],
    [' ', '```'],
    [' ', ''],
    [' ', 'Pass `retries: 0` to turn retrying off.'],
  ]),
};

type ShotEditor = {
  readonly document: DiffPayload;
  /** What the editor shows first; Rendered is chosen by pressing its button. */
  readonly view: DocView;
};

// The diff of a pull request: its lines can be selected for a comment, and one already has a thread.
const PR_REVIEW_DIFF: DiffPayload = {
  ...SHOT_DIFF,
  title: 'PR #42',
  reviewable: true,
  threads: [
    {
      id: 'PRRT_shot',
      path: SHOT_DIFF.file,
      place: { type: 'lines', side: 'new', line: 4 },
      resolved: false,
      outdated: false,
      comments: [{ author: 'alice', body: 'Is 60 enough for the mobile clients?' }],
      omitted: 0,
    },
  ],
};

// The documents the editor page opens, by scenario (tools/preview/fake-document.ts).
export const SHOT_EDITORS = {
  shotDiff: { document: SHOT_DIFF, view: 'text' },
  prReview: { document: PR_REVIEW_DIFF, view: 'text' },
  shotRendered: { document: SHOT_RENDERED, view: 'rendered' },
  shotRenderedFence: { document: SHOT_RENDERED_FENCE, view: 'rendered' },
} satisfies Record<string, ShotEditor>;
