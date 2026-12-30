import assert from 'node:assert/strict';
import { test } from 'vitest';

import { filterBookmarked } from '../../src/core/panel/listquery';
import {
  bookmarkedChangeCount,
  bookmarkedRepos,
  bookmarkViews,
  searchedPaths,
  parseBookmarks,
  toggleBookmark,
  toggleRepoBookmark,
} from '../../src/core/repo/bookmarks';
import { ignoredFiles } from '../../src/core/repo/explorer';
import type { ExplorerFile } from '../../src/core/repo/explorer';

const file = (path: string, statusLetter?: string): ExplorerFile => ({ path, statusLetter });

test('toggleBookmark: adds a missing path and keeps the list sorted', () => {
  assert.deepEqual(toggleBookmark(['src/', 'docs/b.md'], 'docs/'), ['docs/', 'docs/b.md', 'src/']);
});

test('toggleBookmark: removes a bookmarked path', () => {
  assert.deepEqual(toggleBookmark(['docs/', 'a.md'], 'docs/'), ['a.md']);
});

test('parseBookmarks: keeps string lists per repo and drops anything else', () => {
  assert.deepEqual(parseBookmarks({ '/r': ['a.md', 3, 'docs/'], '/s': 'x', '/t': [] }), { '/r': ['a.md', 'docs/'] });
  assert.deepEqual(parseBookmarks(null), {});
  assert.deepEqual(parseBookmarks(['a']), {});
});

test('bookmarkViews: a folder bookmark lists its files and takes their strongest statusLetter', () => {
  const files = [file('docs/a.md'), file('docs/x/b.md', 'M'), file('docs/x/c.md', '?'), file('docsy.md', 'A')];
  assert.deepEqual(bookmarkViews(['docs/'], { files }, false), [
    { path: 'docs/', dir: true, missing: false, statusLetter: '?', files: files.slice(0, 3) },
  ]);
});

test('bookmarkViews: a file bookmark shows that file with its statusLetter', () => {
  assert.deepEqual(bookmarkViews(['a.md'], { files: [file('a.md', 'M'), file('b.md')] }, false), [
    { path: 'a.md', dir: false, missing: false, statusLetter: 'M', files: [file('a.md', 'M')] },
  ]);
});

test('bookmarkViews: a bookmark whose path is gone is marked missing', () => {
  assert.deepEqual(bookmarkViews(['gone/', 'gone.md'], { files: [file('a.md')] }, false), [
    { path: 'gone/', dir: true, missing: true, statusLetter: undefined, files: [] },
    { path: 'gone.md', dir: false, missing: true, statusLetter: undefined, files: [] },
  ]);
});

test('bookmarkViews: only changed keeps changed files, clean folders stay with no files, clean files go', () => {
  const files = [file('docs/a.md'), file('docs/b.md', 'M'), file('src/c.ts'), file('d.md')];
  assert.deepEqual(bookmarkViews(['d.md', 'docs/', 'src/'], { files }, true), [
    { path: 'docs/', dir: true, missing: false, statusLetter: 'M', files: [file('docs/b.md', 'M')] },
    { path: 'src/', dir: true, missing: false, statusLetter: undefined, files: [] },
  ]);
});

test('bookmarkViews: only changed still shows a missing bookmark so it can be removed', () => {
  assert.deepEqual(bookmarkViews(['gone.md'], { files: [] }, true), [
    { path: 'gone.md', dir: false, missing: true, statusLetter: undefined, files: [] },
  ]);
});

test('toggleRepoBookmark: changes only that repository and drops it with its last bookmark', () => {
  const all = { '/r': ['a.md'], '/s': ['b.md'] };
  assert.deepEqual(toggleRepoBookmark(all, '/r', 'docs/'), { '/r': ['a.md', 'docs/'], '/s': ['b.md'] });
  assert.deepEqual(toggleRepoBookmark(all, '/r', 'a.md'), { '/s': ['b.md'] });
  assert.deepEqual(toggleRepoBookmark({}, '/r', 'a.md'), { '/r': ['a.md'] });
  assert.deepEqual(all, { '/r': ['a.md'], '/s': ['b.md'] });
});

test('bookmarkViews: a bookmarked empty folder is not missing', () => {
  assert.deepEqual(bookmarkViews(['empty/', 'gone/'], { files: [file('a.md')], dirs: ['empty/', 'gone2/'] }, false), [
    { path: 'empty/', dir: true, missing: false, statusLetter: undefined, files: [] },
    { path: 'gone/', dir: true, missing: true, statusLetter: undefined, files: [] },
  ]);
});

test('bookmarkedRepos: the repos with a bookmark that are not hidden, in the order of the list', () => {
  const repos = [{ path: '/c' }, { path: '/a' }, { path: '/b' }, { path: '/d' }];
  const all = { '/a': ['x'], '/b': ['x'], '/c': ['x'], '/d': [], '/gone': ['x'] };
  assert.deepEqual(bookmarkedRepos(repos, new Set(['/b']), all), [{ path: '/c' }, { path: '/a' }]);
});

test('a repo folder bookmark covers every change', () => {
  const changes = [{ path: 'README.md' }, { path: 'src/a.ts' }, { path: '.env.example' }];
  assert.deepEqual(filterBookmarked(changes, ['/']), changes);
});

test('a repo folder bookmark lists every file once, in place of the other bookmarks', () => {
  const files = [
    { path: 'README.md', statusLetter: undefined },
    { path: 'src/a.ts', statusLetter: 'M' },
  ];
  const paths = (onlyChanged: boolean) =>
    bookmarkViews(['/', 'README.md', 'src/'], { files }, onlyChanged).map((v) => [v.path, v.files.map((f) => f.path)]);
  assert.deepEqual(paths(false), [['/', ['README.md', 'src/a.ts']]]);
  assert.deepEqual(paths(true), [['/', ['src/a.ts']]]);
  assert.deepEqual(bookmarkViews(['/'], { files: [{ path: 'README.md', statusLetter: undefined }] }, true), []);
  assert.equal(bookmarkViews(['/'], { files: [] }, false)[0]?.missing, false);
});

test('a content search under a repo folder bookmark is not limited to paths', () => {
  assert.equal(searchedPaths(['/', 'src/']), undefined);
  assert.deepEqual(searchedPaths(['src/']), ['src/']);
});

test('bookmarkViews: a folder holding only empty folders is not missing', () => {
  assert.equal(bookmarkViews(['src/'], { files: [], dirs: ['src/old/'] }, false)[0]?.missing, false);
});

test('the changed count of bookmarks takes a file once, and only what they cover', () => {
  const changes = [{ path: 'docs/a.md' }, { path: 'docs/a.md' }, { path: 'README.md' }, { path: 'src/x.ts' }];
  assert.equal(bookmarkedChangeCount(['docs/', 'README.md'], changes), 2);
});

test('bookmarkViews: a bookmarked ignored file is found while listed, and the bookmark stays when it is not', () => {
  const list = ['.env'];
  const [on] = bookmarkViews(list, { files: ignoredFiles(['.env']) }, false);
  assert.equal(on?.missing, false);
  assert.deepEqual(on?.files, [{ path: '.env', statusLetter: undefined, ignored: true }]);
  const [off] = bookmarkViews(list, { files: [] }, false);
  assert.equal(off?.missing, true);
  assert.deepEqual(list, ['.env']);
});
