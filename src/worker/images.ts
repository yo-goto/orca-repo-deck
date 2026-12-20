// Reads the images a diff shows, each one in the version the diff shows: the diffed file itself when it
// is an image, else the repository images of a markdown document.
import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { DiffImages } from '../protocol/protocol';

import { diffSides, frontmatterLength, isMarkdownPath } from '../core/diff/blocks';
import { parseUnified } from '../core/diff/diff';
import {
  imagePath,
  imageSources,
  imageType,
  isImageContent,
  MAX_IMAGE_BYTES,
  MAX_IMAGES,
  MAX_IMAGES_BYTES,
} from '../core/diff/images';
import type { FileVersion, FileVersions } from '../core/git/args';
import { isHash } from '../core/git/args';
import type { Hash, RelPath, RepoDir } from '../core/git/types';

import { assertRel } from './args';
import { git, gitBytes } from './git';
import { checkOperation, fsIO } from './operations';
import { assertInside } from './paths';

type Found = {
  readonly id: Hash;
  readonly size: number;
  readonly read: () => Promise<Buffer>;
};

/** A regular file only: a symbolic link is never followed. */
const inWorktree = async (repo: RepoDir, path: RelPath): Promise<Found | undefined> => {
  const stat = await fsIO(() => lstat(join(repo, path)));
  if (!stat.isFile()) return;
  await assertInside(repo, path);
  const id = (await git(repo, ['hash-object', '--no-filters', '--', path])).trim();
  if (!isHash(id)) return;
  return { id, size: stat.size, read: () => fsIO(() => readFile(join(repo, path))) };
};

type ObjectVersion = Extract<FileVersion, { type: 'index' | 'tree' }>;

const inObjects = async (repo: RepoDir, path: RelPath, version: ObjectVersion): Promise<Found | undefined> => {
  const list =
    version.type === 'index'
      ? await git(repo, ['--literal-pathspecs', 'ls-files', '--stage', '-z', '--', path])
      : await git(repo, ['--literal-pathspecs', 'ls-tree', '-z', version.rev, '--', path]);
  // `<mode> <id> <stage>` in the index, `<mode> <type> <id>` in a tree; 100... is a regular file.
  const [entry = ''] = list.split('\0');
  const tab = entry.indexOf('\t');
  const [mode = '', second, third] = entry.slice(0, tab).split(' ');
  const id = version.type === 'index' ? second : third;
  if (entry.slice(tab + 1) !== path || !mode.startsWith('100') || !isHash(id)) return;
  const size = Number(await git(repo, ['cat-file', '-s', id]));
  return { id, size, read: () => gitBytes(repo, ['cat-file', 'blob', id]) };
};

const find = (repo: RepoDir, path: RelPath, version: FileVersion): Promise<Found | undefined> => {
  switch (version.type) {
    case 'worktree':
      return inWorktree(repo, path);
    case 'index':
    case 'tree':
      return inObjects(repo, path, version);
    case 'none':
      return Promise.resolve(undefined);
  }
};

/** Missing or unreadable images keep their alt text; a revoked repository still stops the request. */
const orNothing = async <T>(action: () => Promise<T>): Promise<T | undefined> => {
  try {
    return await action();
  } catch {
    checkOperation();
    return undefined;
  }
};

const sourcesOf = async (text: string): Promise<readonly string[]> => {
  const { MarkdownIt } = await import('../../vendor/markdown.js');
  const lines = text.split('\n');
  const tokens = MarkdownIt({ html: true }).parse(lines.slice(frontmatterLength(lines)).join('\n'), {});
  return [...new Set(imageSources(tokens))];
};

type ShownDiff = {
  readonly file: string;
  /** Of a rename: what relative paths of the old version start from. */
  readonly origFile?: string | undefined;
  readonly diff: string;
  readonly truncated: boolean;
  readonly versions: FileVersions;
  /** How long the `data:` URLs may be together, for an answer with a size limit. */
  readonly maxUrlLength?: number;
};

/** Orca refuses a larger answer to `plugin.request`, and the whole diff would be lost with it. */
const MAX_ANSWER_BYTES = 1 << 20;
/** For the `src` keys, the ids and the rest of the answer. */
const ANSWER_MARGIN = 64 << 10;

export const urlRoomBeside = (diff: string): number => MAX_ANSWER_BYTES - ANSWER_MARGIN - Buffer.byteLength(diff);

const collect = async (repo: RepoDir, request: ShownDiff): Promise<DiffImages> => {
  const { file, origFile, diff, versions, maxUrlLength = Infinity } = request;
  const sides = diffSides(parseUnified(diff).rows);
  const picture = imageType(file) !== undefined;
  /** An image file is its own only image, under its path. */
  const targetsOf = async (name: 'before' | 'after', from: string) => {
    if (picture) return [{ src: file, path: from }];
    return (await sourcesOf(sides[name] ?? '')).flatMap((src) => {
      const path = imagePath(from, src);
      return path === undefined ? [] : [{ src, path }];
    });
  };
  const data = new Map<Hash, string>();
  let total = 0;
  let urlLength = 0;
  const side = async (name: 'before' | 'after'): Promise<Record<string, string>> => {
    const from = name === 'before' && origFile !== undefined && origFile !== '' ? origFile : file;
    const found: (readonly [string, Hash])[] = [];
    const targets = await targetsOf(name, from);
    for (const { src, path } of targets.slice(0, MAX_IMAGES)) {
      await orNothing(async () => {
        const image = await find(repo, assertRel(path), versions[name]);
        const type = imageType(path);
        if (image === undefined || type === undefined) return;
        found.push([src, image.id]);
        if (data.has(image.id) || image.size > MAX_IMAGE_BYTES || total + image.size > MAX_IMAGES_BYTES) return;
        const bytes = await image.read();
        // Far enough to get past the blank lines an SVG may start with.
        if (!isImageContent(type, [...bytes.subarray(0, 1024)])) return;
        const url = `data:${type};base64,${bytes.toString('base64')}`;
        if (urlLength + url.length > maxUrlLength) return;
        total += bytes.length;
        urlLength += url.length;
        data.set(image.id, url);
      });
    }
    // fromEntries defines own keys, also for a src such as `__proto__`.
    return Object.fromEntries(found);
  };
  const before = await side('before');
  const after = await side('after');
  return { data: Object.fromEntries(data), before, after };
};

/** The `images` of a diff payload, or nothing for a diff that has no rendered view or no image. */
export const diffImages = async (repo: RepoDir, diff: ShownDiff): Promise<{ images?: DiffImages }> => {
  // An image is read from the repository, so a cut diff does not matter; a markdown document is read from it.
  const rendered = imageType(diff.file) !== undefined || (isMarkdownPath(diff.file) && !diff.truncated);
  if (!rendered) return {};
  const images = await orNothing(() => collect(repo, diff));
  return images && Object.keys({ ...images.before, ...images.after }).length > 0 ? { images } : {};
};
