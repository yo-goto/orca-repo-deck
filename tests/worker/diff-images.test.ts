// The images the worker embeds in a markdown diff, over real git repositories.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'vitest';

import type { DiffImages } from '../../src/protocol/protocol';

import { folder, git, mount, repo } from './worker-harness';

/** Bytes that pass for a PNG; `tag` tells the versions apart. */
const png = (tag: string, size = 0): Buffer =>
  Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.from(tag), Buffer.alloc(size)]);
const url = (bytes: Buffer): string => `data:image/png;base64,${bytes.toString('base64')}`;

const put = (dir: string, file: string, content: Buffer | string): void => {
  mkdirSync(join(dir, file, '..'), { recursive: true });
  writeFileSync(join(dir, file), content);
};
const commit = (dir: string): void => {
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'c');
};

const setup = async () => {
  const root = folder();
  const ws = repo(join(root, 'ws'));
  return { root, ws, w: await mount(ws) };
};

/** What each `src` of a version shows: the `data:` URL, or `undefined` when not embedded. */
const shown = (images: DiffImages | undefined, side: 'before' | 'after') =>
  Object.fromEntries(Object.entries(images?.[side] ?? {}).map(([src, id]) => [src, images?.data[id]]));

type Worker = Awaited<ReturnType<typeof setup>>['w'];
const diffOf = (w: Worker, ws: string, changeGroup: 'staged' | 'unstaged' | 'untracked', file = 'docs/a.md') =>
  w.request('file.diff', { path: ws, file, changeGroup });

test('diff images: reads each version from where the diff takes it', async () => {
  const { ws, w } = await setup();
  put(ws, 'docs/a.md', '![p](img/p.png)\n<img src="/root.png">\n');
  put(ws, 'docs/img/p.png', png('head'));
  put(ws, 'root.png', png('root'));
  commit(ws);
  put(ws, 'docs/a.md', '![p](img/p.png)\n<img src="/root.png">\nstaged\n');
  put(ws, 'docs/img/p.png', png('index'));
  git(ws, 'add', '-A');
  put(ws, 'docs/a.md', '![p](img/p.png)\n<img src="/root.png">\nstaged\nworktree\n');
  put(ws, 'docs/img/p.png', png('worktree'));

  const staged = (await diffOf(w, ws, 'staged')).images;
  assert.deepEqual(shown(staged, 'before'), { 'img/p.png': url(png('head')), '/root.png': url(png('root')) });
  assert.deepEqual(shown(staged, 'after'), { 'img/p.png': url(png('index')), '/root.png': url(png('root')) });
  const unstaged = (await diffOf(w, ws, 'unstaged')).images;
  assert.deepEqual(shown(unstaged, 'before')['img/p.png'], url(png('index')));
  assert.deepEqual(shown(unstaged, 'after')['img/p.png'], url(png('worktree')));

  put(ws, 'docs/new file.md', '![p](<img/p.png>) ![j](%E5%9B%B3.png)\n');
  put(ws, 'docs/図.png', png('ja'));
  const untracked = (await diffOf(w, ws, 'untracked', 'docs/new file.md')).images;
  assert.deepEqual(shown(untracked, 'before'), {});
  assert.deepEqual(shown(untracked, 'after'), {
    'img/p.png': url(png('worktree')),
    '%E5%9B%B3.png': url(png('ja')),
  });
});

test('diff images: a commit diff shows the parent and the commit, renamed documents included', async () => {
  const { ws, w } = await setup();
  put(ws, 'old/a.md', '# title\n\nbody\n\n![p](p.png)\n');
  put(ws, 'old/p.png', png('parent'));
  commit(ws);
  mkdirSync(join(ws, 'new'));
  git(ws, 'mv', 'old/a.md', 'new/a.md');
  git(ws, 'mv', 'old/p.png', 'new/p.png');
  put(ws, 'new/a.md', '# title\n\nbody\n\n![p](p.png)\nmore\n');
  put(ws, 'new/p.png', png('commit'));
  commit(ws);
  // The working tree has moved on: a commit diff must not read it.
  put(ws, 'new/p.png', png('later'));

  const hash = git(ws, 'rev-parse', 'HEAD');
  const input = { path: ws, file: 'new/a.md', changeGroup: 'staged', hash, origFile: 'old/a.md' } as const;
  await w.request('file.diff.open', input);
  const payload = JSON.parse(readFileSync(join(ws, '.repo-deck', 'a.md.gitdiff'), 'utf8')) as { images: DiffImages };
  assert.deepEqual(shown(payload.images, 'before'), { 'p.png': url(png('parent')) });
  assert.deepEqual(shown(payload.images, 'after'), { 'p.png': url(png('commit')) });
});

test('diff images: resolves an embed by name from the files of each version', async () => {
  const { ws, w } = await setup();
  put(ws, 'docs/a.md', '![[logo.png]]\n![[assets/chart.png|300]]\n![[Photo.PNG]]\n![[note]]\n![[gone.png]]\n');
  put(ws, 'old/logo.png', png('old'));
  put(ws, 'assets/chart.png', png('chart'));
  put(ws, 'pics/photo.png', png('photo'));
  put(ws, 'note.md', 'a note');
  commit(ws);
  // The logo moved: each version finds it where that version has it.
  put(ws, 'docs/a.md', `${readFileSync(join(ws, 'docs/a.md'), 'utf8')}more\n`);
  rmSync(join(ws, 'old'), { recursive: true });
  put(ws, 'new/logo.png', png('new'));

  const { images } = await diffOf(w, ws, 'unstaged');
  const chart = url(png('chart'));
  const photo = url(png('photo'));
  assert.deepEqual(shown(images, 'before'), {
    '![[logo.png]]': url(png('old')),
    '![[assets/chart.png]]': chart,
    '![[Photo.PNG]]': photo,
  });
  assert.deepEqual(shown(images, 'after'), {
    '![[logo.png]]': url(png('new')),
    '![[assets/chart.png]]': chart,
    '![[Photo.PNG]]': photo,
  });
});

test('diff images: resolves an embed in a commit diff and in the index', async () => {
  const { ws, w } = await setup();
  put(ws, 'docs/a.md', '![[p.png]]\n');
  put(ws, 'one/p.png', png('parent'));
  commit(ws);
  git(ws, 'mv', 'one/p.png', 'docs/p.png');
  put(ws, 'docs/p.png', png('commit'));
  put(ws, 'docs/a.md', '![[p.png]]\nmore\n');
  commit(ws);
  const hash = git(ws, 'rev-parse', 'HEAD');
  await w.request('file.diff.open', { path: ws, file: 'docs/a.md', changeGroup: 'staged', hash });
  const payload = JSON.parse(readFileSync(join(ws, '.repo-deck', 'a.md.gitdiff'), 'utf8')) as { images: DiffImages };
  assert.deepEqual(shown(payload.images, 'before'), { '![[p.png]]': url(png('parent')) });
  assert.deepEqual(shown(payload.images, 'after'), { '![[p.png]]': url(png('commit')) });

  // Staged: the index is where the after version looks, not the working tree.
  put(ws, 'docs/a.md', '![[p.png]]\nmore\nstaged\n');
  put(ws, 'docs/p.png', png('index'));
  git(ws, 'add', '-A');
  rmSync(join(ws, 'docs/p.png'));
  const staged = (await diffOf(w, ws, 'staged')).images;
  assert.deepEqual(shown(staged, 'after'), { '![[p.png]]': url(png('index')) });
});

test('diff images: picks the nearest of several files of one name and none when tied', async () => {
  const { ws, w } = await setup();
  put(ws, 'docs/a.md', '![[near.png]]\n![[tie.png]]\n![[path/deep.png]]\n');
  put(ws, 'docs/near.png', png('near'));
  put(ws, 'z/near.png', png('far'));
  put(ws, 'x/tie.png', png('x'));
  put(ws, 'y/tie.png', png('y'));
  put(ws, 'one/path/deep.png', png('one'));
  put(ws, 'docs/path/deep.png', png('docs'));

  const { images } = await diffOf(w, ws, 'untracked');
  assert.deepEqual(shown(images, 'after'), {
    '![[near.png]]': url(png('near')),
    '![[path/deep.png]]': url(png('docs')),
  });
});

test('diff images: finds an embedded file whose name has Japanese or spaces, composed either way', async () => {
  const { ws, w } = await setup();
  const logo = '画像/ロゴ 1.png';
  const photo = 'my pics/写真 2.png'.normalize('NFD');
  put(
    ws,
    'docs/メモ.md',
    `![[ロゴ 1.png]]\n![[${logo.normalize('NFD')}]]\n![[写真 2.png|説明 文]]\n![[my pics/写真 2.png]]\n`,
  );
  put(ws, logo, png('logo'));
  put(ws, photo, png('photo'));
  commit(ws);
  put(ws, 'docs/メモ.md', `${readFileSync(join(ws, 'docs/メモ.md'), 'utf8')}more\n`);

  const { images } = await diffOf(w, ws, 'unstaged', 'docs/メモ.md');
  const [logoUrl, photoUrl] = [url(png('logo')), url(png('photo'))];
  const expected = {
    '![[ロゴ 1.png]]': logoUrl,
    [`![[${logo.normalize('NFD')}]]`]: logoUrl,
    '![[写真 2.png]]': photoUrl,
    '![[my pics/写真 2.png]]': photoUrl,
  };
  assert.deepEqual(shown(images, 'after'), expected);
  assert.deepEqual(shown(images, 'before'), expected);
});

test('diff images: a committed symbolic link does not hide the file of the same name further away', async () => {
  const { ws, w } = await setup();
  put(ws, 'docs/a.md', '![[logo.png]]\n');
  put(ws, 'far/logo.png', png('far'));
  symlinkSync('../far/logo.png', join(ws, 'docs/logo.png'));
  commit(ws);
  const far = { '![[logo.png]]': url(png('far')) };

  // Staged: the tree of HEAD and the index. Unstaged: the index and the working tree.
  put(ws, 'docs/a.md', '![[logo.png]]\nmore\n');
  git(ws, 'add', '-A');
  const staged = (await diffOf(w, ws, 'staged')).images;
  assert.deepEqual([shown(staged, 'before'), shown(staged, 'after')], [far, far]);
  put(ws, 'docs/a.md', '![[logo.png]]\nmore\nmore\n');
  const unstaged = (await diffOf(w, ws, 'unstaged')).images;
  assert.deepEqual([shown(unstaged, 'before'), shown(unstaged, 'after')], [far, far]);
});

test('diff images: names no ignored file, symbolic link or file outside the repository in an embed', async () => {
  const { root, ws, w } = await setup();
  put(root, 'secret.png', png('secret'));
  put(ws, '.gitignore', 'ignored/\n');
  put(ws, 'ignored/i.png', png('ignored'));
  put(ws, 'real.png', png('real'));
  symlinkSync(join(root, 'secret.png'), join(ws, 'link.png'));
  put(ws, 'a.md', '![[i.png]] ![[link.png]] ![[../secret.png]] ![[.git/x.png]] ![[real.png]]\n');

  const { images } = await diffOf(w, ws, 'untracked', 'a.md');
  assert.deepEqual(shown(images, 'after'), { '![[real.png]]': url(png('real')) });
});

test('diff images: never reads outside the repository or through a symbolic link', async () => {
  const { root, ws, w } = await setup();
  put(root, 'secret.png', png('secret'));
  put(root, 'out/secret.png', png('secret'));
  put(ws, 'real.png', png('real'));
  symlinkSync(join(root, 'secret.png'), join(ws, 'link.png'));
  symlinkSync('real.png', join(ws, 'inner.png'));
  symlinkSync(join(root, 'out'), join(ws, 'dir'));
  const sources = ['../secret.png', 'link.png', 'inner.png', 'dir/secret.png', join(root, 'secret.png'), '.git/x.png'];
  put(ws, 'a.md', sources.map((s) => `![x](${s})\n`).join('') + '![r](real.png)\n');

  const images = (await diffOf(w, ws, 'untracked', 'a.md')).images;
  assert.deepEqual(shown(images, 'after'), { 'real.png': url(png('real')) });
  assert.deepEqual(Object.values(images?.data ?? {}), [url(png('real'))]);

  // A committed link is a blob holding its target: not an image either.
  commit(ws);
  put(ws, 'a.md', '![l](link.png)\n![r](real.png)\n');
  const after = (await diffOf(w, ws, 'unstaged', 'a.md')).images;
  assert.deepEqual(Object.keys(after?.before ?? {}), ['real.png']);
});

test('diff images: keeps the id but not the data of an image over the size limits', async () => {
  const { ws, w } = await setup();
  const mb = 1 << 20;
  put(ws, 'big.png', png('big', mb));
  // Five images just under 1 MB: the fifth goes over the 4 MB of one diff.
  const names = ['a', 'b', 'c', 'd', 'e'];
  for (const n of names) put(ws, `${n}.png`, png(n, mb - 100));
  put(ws, 'a.md', ['big', ...names].map((n) => `![${n}](${n}.png)\n`).join(''));
  put(ws, 'broken.md', '![t](text.png) ![m](missing.png)\n');
  put(ws, 'text.png', 'version https://git-lfs.github.com/spec/v1\n');

  // The limits of the Git Diff tab, which reads a file; `file.diff` has the tighter one of its answer.
  await w.request('file.diff.open', { path: ws, file: 'a.md', changeGroup: 'untracked' });
  const { images } = JSON.parse(readFileSync(join(ws, '.repo-deck', 'a.md.gitdiff'), 'utf8')) as { images: DiffImages };
  const embedded = Object.entries(shown(images, 'after')).map(([src, data]) => [src, data !== undefined]);
  assert.deepEqual(embedded, [
    ['big.png', false],
    ['a.png', true],
    ['b.png', true],
    ['c.png', true],
    ['d.png', true],
    ['e.png', false],
  ]);
  const broken = (await diffOf(w, ws, 'untracked', 'broken.md')).images;
  assert.deepEqual(shown(broken, 'after'), { 'text.png': undefined });
});

test('diff images: an HTML diff gets the stylesheets and images of each version', async () => {
  const { root, ws, w } = await setup();
  const html = (text: string) =>
    `<link rel="stylesheet" href="css/s.css"><link href="../out.css" rel=stylesheet><link rel="stylesheet" href="link.css">\n` +
    `<link rel="stylesheet" href="https://x.test/r.css"><link rel="icon" href="css/s.css?icon"><img src="p.png">\n${text}\n`;
  put(root, 'out.css', 'secret {}');
  symlinkSync(join(root, 'out.css'), join(ws, 'link.css'));
  put(ws, 'a.html', html('<p>a</p>'));
  put(ws, 'css/s.css', 'p { margin: 1px }');
  put(ws, 'p.png', png('head'));
  commit(ws);
  put(ws, 'a.html', html('<p>b</p>'));
  put(ws, 'css/s.css', 'p { margin: 2px }');

  const answer = await diffOf(w, ws, 'unstaged', 'a.html');
  const sheets = (side: 'before' | 'after') => shown(answer.styles, side);
  assert.deepEqual(sheets('before'), { 'css/s.css': 'p { margin: 1px }' });
  assert.deepEqual(sheets('after'), { 'css/s.css': 'p { margin: 2px }' });
  assert.equal(Object.values(answer.styles?.data ?? {}).includes('secret {}'), false);
  assert.deepEqual(shown(answer.images, 'after'), { 'p.png': url(png('head')) });
});

test('diff images: leaves out a stylesheet over the size limit and keeps file.diff within its answer', async () => {
  const { ws, w } = await setup();
  const names = ['big', 'a', 'b', 'c', 'd', 'e', 'f'];
  put(ws, 'a.html', names.map((n) => `<link rel="stylesheet" href="${n}.css">\n`).join(''));
  put(ws, 'big.css', 'x'.repeat((256 << 10) + 1));
  for (const n of names.slice(1)) put(ws, `${n}.css`, n.repeat(200 << 10));

  const answer = await diffOf(w, ws, 'untracked', 'a.html');
  const linked = Object.keys(answer.styles?.after ?? {});
  assert.equal(linked.includes('big.css'), false);
  assert.equal(linked.includes('a.css'), true);
  assert.equal(linked.length < 6, true);
  assert.equal(Buffer.byteLength(JSON.stringify(answer)) < 1 << 20, true);
});

test('diff images: nothing for a diff without a rendered view', async () => {
  const { ws, w } = await setup();
  put(ws, 'p.png', png('p'));
  put(ws, 'a.txt', '![p](p.png)\n');
  assert.equal((await diffOf(w, ws, 'unstaged', 'a.txt')).images, undefined);
});

test('diff images: a pull request diff reads from the merge base and the head', async () => {
  const { ws } = await setup();
  put(ws, 'a.md', '![p](p.png)\n');
  put(ws, 'p.png', png('merge-base'));
  commit(ws);
  git(ws, 'switch', '-q', '-c', 'feat');
  put(ws, 'a.md', '![p](p.png)\nfrom the pull request\n');
  put(ws, 'p.png', png('head'));
  commit(ws);
  const head = git(ws, 'rev-parse', 'HEAD');
  git(ws, 'switch', '-q', 'main');
  put(ws, 'p.png', png('base moved on'));
  commit(ws);
  const base = git(ws, 'rev-parse', 'HEAD');

  const w = await mount(ws, { pullRequests: 'on' });
  await w.request('pr.diff.open', { path: ws, number: 7, base, head, file: 'a.md' });
  const payload = JSON.parse(readFileSync(join(ws, '.repo-deck', 'a.md.gitdiff'), 'utf8')) as { images: DiffImages };
  assert.deepEqual(shown(payload.images, 'before'), { 'p.png': url(png('merge-base')) });
  assert.deepEqual(shown(payload.images, 'after'), { 'p.png': url(png('head')) });
});

test('diff images: the answer of file.diff stays within the 1 MiB Orca accepts', async () => {
  const { ws, w } = await setup();
  const size = 500 * 1024;
  put(ws, 'small.png', png('small'));
  for (const n of ['a', 'b']) put(ws, `${n}.png`, png(n, size));
  put(ws, 'a.md', '![a](a.png)\n![b](b.png)\n![s](small.png)\n');
  // Multibyte text takes its share of the answer too.
  put(ws, 'ja.md', `![a](a.png)\n${'あ'.repeat(150_000)}\n`);

  const answer = await diffOf(w, ws, 'untracked', 'a.md');
  assert.ok(Buffer.byteLength(JSON.stringify(answer)) < 1 << 20);
  const embedded = Object.entries(shown(answer.images, 'after')).map(([src, data]) => [src, data !== undefined]);
  assert.deepEqual(embedded, [
    ['a.png', true],
    ['b.png', false],
    ['small.png', true],
  ]);
  const japanese = await diffOf(w, ws, 'untracked', 'ja.md');
  assert.ok(Buffer.byteLength(JSON.stringify(japanese)) < 1 << 20);
});

test('diff images: an image file shows its own two versions', async () => {
  const { ws, w } = await setup();
  put(ws, 'img/p.png', png('head\0'));
  put(ws, 'i.svg', '<svg>old</svg>\n');
  commit(ws);
  put(ws, 'img/p.png', png('worktree\0'));
  put(ws, 'i.svg', '<svg>new</svg>\n');
  put(ws, 'added.png', png('added\0'));

  const binary = await diffOf(w, ws, 'unstaged', 'img/p.png');
  assert.match(binary.diff, /^Binary files /m);
  assert.deepEqual(shown(binary.images, 'before'), { 'img/p.png': url(png('head\0')) });
  assert.deepEqual(shown(binary.images, 'after'), { 'img/p.png': url(png('worktree\0')) });
  const svg = (await diffOf(w, ws, 'unstaged', 'i.svg')).images;
  const svgUrl = (text: string) => `data:image/svg+xml;base64,${Buffer.from(text).toString('base64')}`;
  assert.deepEqual(shown(svg, 'before'), { 'i.svg': svgUrl('<svg>old</svg>\n') });
  assert.deepEqual(shown(svg, 'after'), { 'i.svg': svgUrl('<svg>new</svg>\n') });
  const added = (await diffOf(w, ws, 'untracked', 'added.png')).images;
  assert.deepEqual(shown(added, 'before'), {});
  assert.deepEqual(shown(added, 'after'), { 'added.png': url(png('added\0')) });

  rmSync(join(ws, 'img/p.png'));
  const removed = (await diffOf(w, ws, 'unstaged', 'img/p.png')).images;
  assert.deepEqual(shown(removed, 'before'), { 'img/p.png': url(png('head\0')) });
  assert.deepEqual(shown(removed, 'after'), {});
});

test('diff images: a renamed image in a commit diff is read under its old path before', async () => {
  const { ws, w } = await setup();
  const body = 'x\0'.repeat(200);
  put(ws, 'old.png', png(body));
  commit(ws);
  git(ws, 'mv', 'old.png', 'new.png');
  commit(ws);

  const hash = git(ws, 'rev-parse', 'HEAD');
  const input = { path: ws, file: 'new.png', changeGroup: 'staged', hash, origFile: 'old.png' } as const;
  await w.request('file.diff.open', input);
  const payload = JSON.parse(readFileSync(join(ws, '.repo-deck', 'new.png.gitdiff'), 'utf8')) as { images: DiffImages };
  assert.deepEqual(shown(payload.images, 'before'), { 'new.png': url(png(body)) });
  assert.deepEqual(shown(payload.images, 'after'), { 'new.png': url(png(body)) });
});
