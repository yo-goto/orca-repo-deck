import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, test } from 'vitest';

import { diffSides } from '../../src/core/diff/blocks';
import { parseUnified } from '../../src/core/diff/diff';

const mount = (ws: string, settings: Record<string, string> = {}) =>
  mountUnset(ws, { pullRequests: 'on', ...settings });
import { folder, mount as mountUnset, repo, git, write } from './worker-harness';

const PATH = process.env.PATH;
afterEach(() => {
  process.env.PATH = PATH;
});

const PR = {
  id: 'PR_7',
  number: 7,
  title: 'T',
  state: 'OPEN',
  isDraft: true,
  url: 'https://github.com/o/r/pull/7',
  baseRefName: 'main',
  headRefName: 'feat',
  baseRefOid: 'b'.repeat(40),
  headRefOid: 'a'.repeat(40),
  commits: [],
  changedFiles: 1,
  statusCheckRollup: [],
  body: 'Why',
};

/** Commits that no test repo has, so the diff comes from `gh`. */
const ABSENT = { base: 'b'.repeat(40), head: 'a'.repeat(40) };

type FakeGh = { readonly marker: string };

const page = (...paths: readonly string[]) => ({
  data: {
    repository: {
      pullRequest: {
        files: {
          nodes: paths.map((path) => ({
            path,
            changeType: path === 'b.txt' ? 'ADDED' : 'MODIFIED',
            additions: 1,
            deletions: 0,
            viewerViewedState: 'UNVIEWED',
          })),
        },
      },
    },
  },
});

/** A `gh` first in PATH that records its working folder and arguments, then answers like the real one. */
const fakeGh = (answer: { readonly stdout?: string; readonly stderr?: string; readonly code: number }): FakeGh => {
  const dir = folder();
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  const marker = join(dir, 'called');
  const script = [
    '#!/bin/sh',
    `echo "$PWD $*" >> '${marker}'`,
    // The file list is a second call, `gh api`.
    `if [ "$1" = api ] && [ "$5" = --paginate ]; then printf '%s' '${JSON.stringify([page('a.txt')])}'; exit 0; fi`,
    `printf '%s' '${answer.stdout ?? ''}'`,
    `printf '%s' '${answer.stderr ?? ''}' >&2`,
    `exit ${answer.code}`,
  ].join('\n');
  writeFileSync(join(bin, 'gh'), script);
  chmodSync(join(bin, 'gh'), 0o755);
  process.env.PATH = `${bin}:${PATH ?? ''}`;
  return { marker };
};

test('repo.pr: reads the pull request of the branch with gh in the repo folder', async () => {
  const gh = fakeGh({ stdout: JSON.stringify(PR), code: 0 });
  const dir = repo(join(folder(), 'r'));
  const w = await mount(dir);
  const outcome = await w.request('repo.pr', { path: dir });
  assert.ok(outcome.ok && outcome.pr.number === 7 && outcome.pr.isDraft && outcome.pr.state === 'open');
  const [cwd, ...args] = readFileSync(gh.marker, 'utf8').trim().split(' ');
  assert.equal(cwd, dir);
  assert.deepEqual(args.slice(0, 3), ['pr', 'view', '--json']);
});

test('repo.pr: reports a branch without a pull request', async () => {
  fakeGh({ stderr: 'no pull requests found for branch "main"', code: 1 });
  const dir = repo(join(folder(), 'r'));
  const w = await mount(dir);
  const outcome = await w.request('repo.pr', { path: dir });
  assert.ok(!outcome.ok && outcome.reason === 'no-pull-request');
});

test('repo.pr: does not run gh in an untrusted repo', async () => {
  const gh = fakeGh({ stdout: JSON.stringify(PR), code: 0 });
  const dir = repo(join(folder(), 'r'));
  const w = await mount(dir, { trustedDirs: '', autoTrustWorkspace: 'off' });
  await assert.rejects(w.request('repo.pr', { path: dir }), /./);
  assert.equal(existsSync(gh.marker), false);
});

test('repo.pr: never starts gh unless pull requests are turned on', async () => {
  const gh = fakeGh({ stdout: JSON.stringify(PR), code: 0 });
  const dir = repo(join(folder(), 'r'));
  const w = await mountUnset(dir);
  const outcome = await w.request('repo.pr', { path: dir });
  assert.ok(!outcome.ok && outcome.reason === 'disabled');
  await assert.rejects(w.request('pr.file.viewed', viewedInput(dir, true)));
  await assert.rejects(w.request('pr.description.open', { path: dir, number: 7 }));
  assert.equal(existsSync(gh.marker), false);
});

test('repo.pr: disabled PR support never starts gh', async () => {
  const gh = fakeGh({ stdout: JSON.stringify(PR), code: 0 });
  const dir = repo(join(folder(), 'r'));
  const w = await mount(dir, { pullRequests: 'off' });
  const outcome = await w.request('repo.pr', { path: dir });
  assert.ok(!outcome.ok && outcome.reason === 'disabled');
  assert.equal(existsSync(gh.marker), false);
});

test('repo.pr: counts local commits absent from the PR head without fetching', async () => {
  const dir = repo(join(folder(), 'r'));
  const headRefOid = git(dir, 'rev-parse', 'HEAD');
  fakeGh({ stdout: JSON.stringify({ ...PR, headRefOid }), code: 0 });
  write(dir, 'a.txt', 'changed');
  git(dir, 'commit', '-am', 'local');
  const w = await mount(dir);
  const outcome = await w.request('repo.pr', { path: dir });
  assert.ok(outcome.ok && outcome.unpushed === 1);
});

test('pr.diff.open: asks gh when the commits of the pull request are not in the repo', async () => {
  const diff = 'diff --git a/a.txt b/a.txt\n--- a/a.txt\n+++ b/a.txt\n@@ -1 +1 @@\n-old\n+remote\n';
  const gh = fakeGh({ stdout: diff, code: 0 });
  const dir = repo(join(folder(), 'r'));
  const w = await mount(dir);
  assert.deepEqual(await w.request('pr.diff.open', { path: dir, number: 7, ...ABSENT, file: 'a.txt' }), {
    opened: true,
  });
  const args = readFileSync(gh.marker, 'utf8');
  assert.ok(args.includes('pr diff 7 --color never'));
  const payload = JSON.parse(readFileSync(join(dir, '.repo-deck', 'a.txt.gitdiff'), 'utf8'));
  assert.equal(payload.diff, diff);
  assert.equal(payload.title, 'PR #7');
});

/** A base branch that moved on after the pull request branched off, and a head that is behind the checkout. */
const branchedRepo = () => {
  const dir = repo(join(folder(), 'r'));
  const lines = Array.from({ length: 20 }, (_, i) => `line ${i}`);
  write(dir, 'old name.txt', lines.join('\n'));
  git(dir, 'add', '-A');
  git(dir, 'commit', '-m', 'start');
  git(dir, 'switch', '-c', 'feat');
  git(dir, 'mv', 'old name.txt', 'new name.txt');
  write(dir, 'new name.txt', lines.map((l, i) => (i === 10 ? 'from the pull request' : l)).join('\n'));
  git(dir, 'commit', '-am', 'head');
  const head = git(dir, 'rev-parse', 'HEAD');
  git(dir, 'switch', 'main');
  write(dir, 'base-only.txt', 'base');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-m', 'base moved on');
  const base = git(dir, 'rev-parse', 'HEAD');
  git(dir, 'switch', 'feat');
  write(dir, 'new name.txt', lines.map((l, i) => (i === 10 ? 'not pushed' : l)).join('\n'));
  git(dir, 'commit', '-am', 'unpushed');
  write(dir, 'new name.txt', 'uncommitted');
  return { dir, base, head };
};

const payloadOf = (dir: string, name: string) =>
  JSON.parse(readFileSync(join(dir, '.repo-deck', `${name}.gitdiff`), 'utf8'));

test('pr.diff.open: reads the diff from the local commits of the pull request without gh', async () => {
  const gh = fakeGh({ stdout: '', code: 0 });
  const { dir, base, head } = branchedRepo();
  // The user's settings must not change what is shown.
  git(dir, 'config', 'diff.noprefix', 'true');
  git(dir, 'config', 'diff.renames', 'false');
  git(dir, 'config', 'diff.context', '0');
  const w = await mount(dir);
  const outcome = await w.request('pr.diff.open', { path: dir, number: 7, base, head, file: 'new name.txt' });
  assert.deepEqual(outcome, { opened: true });
  const { diff, title } = payloadOf(dir, 'new name.txt');
  assert.equal(title, 'PR #7');
  assert.match(diff, /rename from old name\.txt\nrename to new name\.txt\n/);
  assert.match(diff, /^--- a\/old name\.txt/m);
  assert.match(diff, /^ line 7\n line 8\n line 9\n-line 10\n\+from the pull request\n line 11/m);
  assert.doesNotMatch(diff, /not pushed|uncommitted|base-only/);
  assert.equal(existsSync(gh.marker), false);
});

test('pr.diff.open: asks gh when the local commits do not change the file', async () => {
  const diff =
    'diff --git a/base-only.txt b/base-only.txt\n--- a/base-only.txt\n+++ b/base-only.txt\n@@ -1 +1 @@\n-a\n+b\n';
  fakeGh({ stdout: diff, code: 0 });
  const { dir, base, head } = branchedRepo();
  const w = await mount(dir);
  await w.request('pr.diff.open', { path: dir, number: 7, base, head, file: 'base-only.txt' });
  assert.equal(payloadOf(dir, 'base-only.txt').diff, diff);
});

/** A head that changes two places of a markdown file, far from each other. */
const documentRepo = (filler = 'text') => {
  const dir = repo(join(folder(), 'r'));
  const before = Array.from({ length: 40 }, (_, i) => `${filler} ${i}\n`);
  write(dir, 'doc.md', before.join(''));
  git(dir, 'add', '-A');
  git(dir, 'commit', '-m', 'start');
  const base = git(dir, 'rev-parse', 'HEAD');
  const after = before.map((line, i) => (i === 2 || i === 35 ? `changed ${i}\n` : line));
  write(dir, 'doc.md', after.join(''));
  git(dir, 'commit', '-am', 'head');
  return { dir, base, head: git(dir, 'rev-parse', 'HEAD'), before: before.join(''), after: after.join('') };
};

const openDocument = async (dir: string, range: { readonly base: string; readonly head: string }) => {
  const w = await mount(dir);
  await w.request('pr.diff.open', { path: dir, number: 7, ...range, file: 'doc.md' });
  return payloadOf(dir, 'doc.md');
};

test('pr.diff.open: a markdown file can be rendered whole', async () => {
  fakeGh({ stdout: '', code: 0 });
  const { dir, base, head, before, after } = documentRepo();
  const payload = await openDocument(dir, { base, head });
  const sides = diffSides(parseUnified(payload.diff).rows);
  assert.equal(`${sides.before}\n`, before);
  assert.equal(`${sides.after}\n`, after);
  assert.equal(payload.excerpt, undefined);
});

test('pr.diff.open: a markdown file too large to diff whole keeps every change and says it is an excerpt', async () => {
  fakeGh({ stdout: '', code: 0 });
  const { dir, base, head } = documentRepo('x'.repeat(20_000));
  const payload = await openDocument(dir, { base, head });
  assert.equal(payload.truncated, false);
  assert.equal(payload.excerpt, true);
  assert.match(payload.diff, /^\+changed 2$/m);
  assert.match(payload.diff, /^\+changed 35$/m);
});

test('pr.diff.open: says that the diff of a markdown file from gh is an excerpt', async () => {
  const diff = 'diff --git a/doc.md b/doc.md\n--- a/doc.md\n+++ b/doc.md\n@@ -9 +9 @@\n-old\n+new\n';
  fakeGh({ stdout: diff, code: 0 });
  const dir = repo(join(folder(), 'r'));
  const payload = await openDocument(dir, ABSENT);
  assert.equal(payload.excerpt, true);
});

test('pr.diff.open: an added markdown file from gh is whole', async () => {
  const diff = 'diff --git a/doc.md b/doc.md\nnew file mode 100644\n--- /dev/null\n+++ b/doc.md\n@@ -0,0 +1 @@\n+new\n';
  fakeGh({ stdout: diff, code: 0 });
  const dir = repo(join(folder(), 'r'));
  const payload = await openDocument(dir, ABSENT);
  assert.equal(payload.excerpt, undefined);
});

test('pr.diff.open: an HTML file is diffed whole, and from gh it is an excerpt', async () => {
  const diff = 'diff --git a/a.html b/a.html\n--- a/a.html\n+++ b/a.html\n@@ -9 +9 @@\n-old\n+new\n';
  fakeGh({ stdout: diff, code: 0 });
  const dir = repo(join(folder(), 'r'));
  const lines = Array.from({ length: 40 }, (_, i) => `<p>${i}</p>\n`);
  write(dir, 'a.html', lines.join(''));
  git(dir, 'add', '-A');
  git(dir, 'commit', '-m', 'start');
  const base = git(dir, 'rev-parse', 'HEAD');
  write(dir, 'a.html', ['<p>changed</p>\n', ...lines.slice(1)].join(''));
  git(dir, 'commit', '-am', 'head');
  const w = await mount(dir);
  const open = async (range: { readonly base: string; readonly head: string }) => {
    await w.request('pr.diff.open', { path: dir, number: 7, ...range, file: 'a.html' });
    return payloadOf(dir, 'a.html');
  };

  const whole = await open({ base, head: git(dir, 'rev-parse', 'HEAD') });
  assert.equal(diffSides(parseUnified(whole.diff).rows).after?.split('\n').length, 40);
  assert.equal(whole.excerpt, undefined);
  assert.equal((await open(ABSENT)).excerpt, true);
});

test('pr.diff.open: rejects untrusted repos, unsafe paths, invalid numbers and disabled support before gh', async () => {
  const gh = fakeGh({ stdout: '', code: 0 });
  const dir = repo(join(folder(), 'r'));
  const trusted = await mount(dir);
  const input = { path: dir, number: 7, ...ABSENT, file: 'a.txt' };
  for (const over of [
    { number: -1 },
    { number: 1.5 },
    { file: '../escape' },
    { base: '--output=x' },
    { head: 'HEAD' },
  ]) {
    await assert.rejects(trusted.request('pr.diff.open', { ...input, ...over }));
  }
  const disabled = await mount(dir, { pullRequests: 'off' });
  await assert.rejects(disabled.request('pr.diff.open', input));
  const untrusted = await mount(dir, { trustedDirs: '', autoTrustWorkspace: 'off' });
  await assert.rejects(untrusted.request('pr.diff.open', input));
  assert.equal(existsSync(gh.marker), false);
});

test('repo.pr: reads every page of the files with their viewed state from GraphQL', async () => {
  const dir = repo(join(folder(), 'r'));
  const gh = fakeGh({ stdout: JSON.stringify(PR), code: 0 });
  const binary = join(process.env.PATH!.split(':')[0]!, 'gh');
  const initial = JSON.stringify({ ...PR, changedFiles: 2 });
  const files = JSON.stringify([page('a.txt'), page('b.txt')]);
  writeFileSync(
    binary,
    `#!/bin/sh\necho "$*" >> '${gh.marker}'\ncase "$1" in\npr) printf '%s' '${initial}';;\napi) printf '%s' '${files}';;\nesac\n`,
  );
  const w = await mount(dir);
  const result = await w.request('repo.pr', { path: dir });
  assert.ok(result.ok);
  assert.deepEqual(
    result.pr.files.map((f) => `${f.statusLetter} ${f.path} ${f.viewed}`),
    ['M a.txt unviewed', 'A b.txt unviewed'],
  );
  const calls = readFileSync(gh.marker, 'utf8');
  assert.match(calls, /api graphql --hostname github.com --paginate --slurp/);
  assert.match(calls, /viewerViewedState[\s\S]*-f owner=o -f repo=r -F number=7/);
});

const viewedInput = (path: string, viewed: boolean) => ({ path, url: PR.url, id: PR.id, file: '@a.txt', viewed });

test('repo.pr: marks a file as viewed on GitHub', async () => {
  const dir = repo(join(folder(), 'r'));
  const w = await mount(dir);
  for (const [viewed, mutation] of [
    [true, /\{markFileAsViewed\(/],
    [false, /\{unmarkFileAsViewed\(/],
  ] as const) {
    const gh = fakeGh({ stdout: '', code: 0 });
    assert.deepEqual(await w.request('pr.file.viewed', viewedInput(dir, viewed)), { ok: true });
    const call = readFileSync(gh.marker, 'utf8');
    assert.match(call, mutation);
    assert.match(call, /api graphql --hostname github.com -f query=/);
    // `-f`, so that gh does not read a file named by the path.
    assert.match(call, /-f id=PR_7 -f file=@a.txt/);
  }
});

test('repo.pr: reports why GitHub refused a viewed mark', async () => {
  const dir = repo(join(folder(), 'r'));
  fakeGh({ stderr: 'Resource not accessible', code: 1 });
  const w = await mount(dir);
  assert.deepEqual(await w.request('pr.file.viewed', viewedInput(dir, true)), {
    ok: false,
    error: 'Resource not accessible',
  });
});

test('repo.pr: never writes to GitHub from an untrusted or disabled repo', async () => {
  const gh = fakeGh({ stdout: '', code: 0 });
  const dir = repo(join(folder(), 'r'));
  const trusted = await mount(dir);
  for (const over of [{ id: '@secret' }, { file: '../escape' }, { url: 'file:///etc/passwd' }]) {
    await assert.rejects(trusted.request('pr.file.viewed', { ...viewedInput(dir, true), ...over }));
  }
  const disabled = await mount(dir, { pullRequests: 'off' });
  await assert.rejects(disabled.request('pr.file.viewed', viewedInput(dir, true)));
  const untrusted = await mount(dir, { trustedDirs: '', autoTrustWorkspace: 'off' });
  await assert.rejects(untrusted.request('pr.file.viewed', viewedInput(dir, true)));
  assert.equal(existsSync(gh.marker), false);
});

test('pr.description.open: writes the description as Markdown and opens it in the editor', async () => {
  const gh = fakeGh({ stdout: JSON.stringify({ title: 'T', body: '## Summary\r\n\r\nWhy' }), code: 0 });
  const dir = repo(join(folder(), 'r'));
  const w = await mount(dir);
  assert.deepEqual(await w.request('pr.description.open', { path: dir, number: 7 }), { opened: true });
  assert.ok(readFileSync(gh.marker, 'utf8').includes('pr view 7 --json title,body'));
  assert.equal(readFileSync(join(dir, '.repo-deck', 'pr-7.md'), 'utf8'), '# T (#7)\n\n## Summary\n\nWhy\n');
  assert.equal(git(dir, 'status', '--porcelain'), '');
});

test('pr.description.open: never runs gh for untrusted repos, invalid numbers or disabled support', async () => {
  const gh = fakeGh({ stdout: '', code: 0 });
  const dir = repo(join(folder(), 'r'));
  const trusted = await mount(dir);
  await assert.rejects(trusted.request('pr.description.open', { path: dir, number: -1 }));
  const disabled = await mount(dir, { pullRequests: 'off' });
  await assert.rejects(disabled.request('pr.description.open', { path: dir, number: 7 }));
  const untrusted = await mount(dir, { trustedDirs: '', autoTrustWorkspace: 'off' });
  await assert.rejects(untrusted.request('pr.description.open', { path: dir, number: 7 }));
  assert.equal(existsSync(gh.marker), false);
});

/** Puts a file in the preview folder, last modified `minutesAgo`. */
const oldPreview = (dir: string, name: string, minutesAgo: number) => {
  const folderPath = join(dir, '.repo-deck');
  mkdirSync(folderPath, { recursive: true });
  writeFileSync(join(folderPath, name), 'old');
  const at = new Date(Date.now() - minutesAgo * 60_000);
  utimesSync(join(folderPath, name), at, at);
};

const openDescription = async (dir: string) => {
  fakeGh({ stdout: JSON.stringify({ title: 'T', body: 'Why' }), code: 0 });
  const w = await mount(dir);
  assert.deepEqual(await w.request('pr.description.open', { path: dir, number: 7 }), { opened: true });
};

test('pr.description.open: prunes old description previews together with diff previews', async () => {
  const dir = repo(join(folder(), 'r'));
  const names = ['pr-1.md', 'a.gitdiff', 'pr-2.md', 'b.gitdiff', 'pr-3.md', 'c.gitdiff'];
  for (const [i, name] of names.entries()) oldPreview(dir, name, 60 - i);
  await openDescription(dir);
  assert.deepEqual(readdirSync(join(dir, '.repo-deck')).sort(), [
    'b.gitdiff',
    'c.gitdiff',
    'pr-2.md',
    'pr-3.md',
    'pr-7.md',
  ]);
});

test('preview pruning keeps markdown files it did not write', async () => {
  const dir = repo(join(folder(), 'r'));
  const foreign = ['notes.md', 'pr-.md', 'pr-7a.md', 'my-pr-1.md', 'pr-1.md.bak'];
  for (const name of foreign) oldPreview(dir, name, 120);
  for (let i = 0; i < 6; i++) oldPreview(dir, `${i}.gitdiff`, 60 - i);
  await openDescription(dir);
  const left = readdirSync(join(dir, '.repo-deck'));
  for (const name of foreign) assert.ok(left.includes(name), name);
  assert.equal(left.includes('0.gitdiff'), false);
});

const threadNode = (path: string, line: number) => ({
  id: `PRRT_${path.length}_${line}`,
  path,
  line,
  startLine: null,
  diffSide: 'RIGHT',
  startDiffSide: null,
  subjectType: 'LINE',
  isResolved: false,
  isOutdated: false,
  comments: { totalCount: 1, nodes: [{ author: { login: 'alice' }, body: 'Why?', createdAt: null, url: null }] },
});

const threadPage = (...nodes: readonly unknown[]) => ({
  data: { repository: { pullRequest: { reviewThreads: { nodes } } } },
});

/** A `gh` that answers the pull request, its one file and its review threads; `threads` is the shell of that answer. */
const ghWithThreads = (threads: string): FakeGh => {
  const gh = fakeGh({ code: 0 });
  writeFileSync(
    join(process.env.PATH!.split(':')[0]!, 'gh'),
    [
      '#!/bin/sh',
      `echo "$*" >> '${gh.marker}'`,
      'case "$*" in',
      `*reviewThreads*) ${threads};;`,
      `api*) printf '%s' '${JSON.stringify([page('a.txt')])}';;`,
      `"pr diff"*) printf 'diff --git a/a.txt b/a.txt\\n--- a/a.txt\\n+++ b/a.txt\\n@@ -1 +1 @@\\n-old\\n+new\\n';;`,
      `*) printf '%s' '${JSON.stringify(PR)}';;`,
      'esac',
    ].join('\n'),
  );
  return gh;
};

const answerThreads = (...pages: readonly unknown[]): string => `printf '%s' '${JSON.stringify(pages)}'`;

test('repo.pr: reads every page of review threads', async () => {
  const gh = ghWithThreads(answerThreads(threadPage(threadNode('a.txt', 1)), threadPage(threadNode('b.txt', 2))));
  const dir = repo(join(folder(), 'r'));
  const w = await mount(dir);
  const outcome = await w.request('repo.pr', { path: dir });
  assert.ok(outcome.ok && outcome.threads.ok);
  assert.deepEqual(
    outcome.threads.threads.map((thread) => thread.path),
    ['a.txt', 'b.txt'],
  );
  assert.match(readFileSync(gh.marker, 'utf8'), /--paginate --slurp -f query=[^)]*\$endCursor: ?String/);
});

test('repo.pr: keeps the pull request when the review threads cannot be read', async () => {
  ghWithThreads("echo 'rate limited' >&2; exit 1");
  const dir = repo(join(folder(), 'r'));
  const w = await mount(dir);
  const outcome = await w.request('repo.pr', { path: dir });
  assert.ok(outcome.ok && outcome.pr.number === 7);
  assert.deepEqual(outcome.threads, { ok: false, error: 'rate limited' });
});

test('pr.diff.open: puts the threads of the file in the diff without calling gh', async () => {
  const gh = ghWithThreads(answerThreads(threadPage(threadNode('a.txt', 1), threadNode('other.txt', 1))));
  const dir = repo(join(folder(), 'r'));
  const w = await mount(dir);
  await w.request('repo.pr', { path: dir });
  writeFileSync(gh.marker, '');
  await w.request('pr.diff.open', { path: dir, number: 7, ...ABSENT, file: 'a.txt', thread: 'PRRT_5_1' });
  const payload = payloadOf(dir, 'a.txt');
  assert.deepEqual(
    payload.threads.map((thread: { path: string }) => thread.path),
    ['a.txt'],
  );
  assert.equal(payload.focus.thread, 'PRRT_5_1');
  // Only the diff itself is asked for: the commits are not in this repo.
  assert.doesNotMatch(readFileSync(gh.marker, 'utf8'), /graphql/);
});

test('pr.diff.open: marks the diff of the pull request as one to comment on, with or without threads', async () => {
  const diff = 'diff --git a/a.txt b/a.txt\n--- a/a.txt\n+++ b/a.txt\n@@ -1 +1 @@\n-old\n+remote\n';
  fakeGh({ stdout: diff, code: 0 });
  const dir = repo(join(folder(), 'r'));
  const w = await mount(dir);
  await w.request('pr.diff.open', { path: dir, number: 7, ...ABSENT, file: 'a.txt' });
  const payload = payloadOf(dir, 'a.txt');
  assert.equal(payload.threads, undefined);
  assert.equal(payload.reviewable, true);
});

test('pr.local.diff.open: does not mark the diff as one to comment on, since GitHub has not seen it', async () => {
  fakeGh({ stdout: '', code: 0 });
  const { dir, base } = branchedRepo();
  const w = await mount(dir);
  await w.request('pr.local.diff.open', { path: dir, base, number: 7, file: 'new name.txt' });
  assert.equal(payloadOf(dir, 'new name.txt').reviewable, undefined);
});

test('pr.local.files: includes commits, index, working tree and untracked files without ignored files or base-only changes', async () => {
  const { dir, base } = branchedRepo();
  write(dir, 'committed.txt', 'unpushed\n');
  git(dir, 'add', 'committed.txt');
  git(dir, 'commit', '-m', 'local commit');
  write(dir, 'staged.txt', 'staged\n');
  write(dir, '.gitignore', 'ignored.txt\n');
  git(dir, 'add', 'staged.txt', '.gitignore');
  write(dir, 'staged.txt', 'staged\nunstaged\n');
  write(dir, 'untracked.txt', 'new\n');
  write(dir, 'ignored.txt', 'secret\n');
  const index = git(dir, 'ls-files', '--stage');
  const w = await mount(dir);
  const { files } = await w.request('pr.local.files', { path: dir, base });
  assert.equal(
    files.some((f) => f.path === 'base-only.txt' || f.path === 'ignored.txt'),
    false,
  );
  assert.deepEqual(
    files.find((f) => f.path === 'staged.txt'),
    { path: 'staged.txt', statusLetter: 'A', additions: 2, deletions: 0, viewed: 'unviewed' },
  );
  assert.equal(files.find((f) => f.path === 'untracked.txt')?.additions, 1);
  assert.equal(files.find((f) => f.path === 'committed.txt')?.additions, 1);
  await w.request('pr.local.diff.open', { path: dir, base, number: 7, file: 'untracked.txt' });
  assert.match(payloadOf(dir, 'untracked.txt').diff, /\+new/);
  await w.request('pr.local.diff.open', { path: dir, base, number: 7, file: 'new name.txt' });
  assert.match(payloadOf(dir, 'new name.txt').diff, /\+uncommitted/);
  assert.equal(payloadOf(dir, 'new name.txt').threads, undefined);
  assert.equal(git(dir, 'ls-files', '--stage'), index);
});

test('pr.local.files: excludes merged base changes and reports renames and deletions', async () => {
  const dir = repo(join(folder(), 'r'));
  write(dir, 'old.txt', 'keep\n');
  write(dir, 'delete.txt', 'remove\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-m', 'base');
  git(dir, 'switch', '-c', 'feature');
  git(dir, 'switch', 'main');
  write(dir, 'base-only.txt', 'base\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-m', 'base advances');
  const base = git(dir, 'rev-parse', 'HEAD');
  git(dir, 'switch', 'feature');
  git(dir, 'merge', 'main');
  git(dir, 'mv', 'old.txt', 'renamed.txt');
  git(dir, 'rm', 'delete.txt');
  const w = await mount(dir);
  const { files } = await w.request('pr.local.files', { path: dir, base });
  assert.deepEqual(
    files.map((f) => [f.path, f.statusLetter, f.additions, f.deletions]),
    [
      ['delete.txt', 'D', 0, 1],
      ['renamed.txt', 'R', 0, 0],
    ],
  );
  await w.request('pr.local.diff.open', { path: dir, base, number: 7, file: 'renamed.txt' });
  assert.match(payloadOf(dir, 'renamed.txt').diff, /rename from old.txt/);
  await assert.rejects(w.request('pr.local.files', { path: dir, base: ABSENT.base }));
});
