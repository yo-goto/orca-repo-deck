// Reads the images a diff shows, each one in the version the diff shows: the diffed file itself when it
// is an image, else the repository images of a markdown or HTML document, and the stylesheets of the latter.
import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { DiffImages, DiffStyles } from '../protocol/protocol';

import { diffSides, frontmatterLength, isMarkdownPath } from '../core/diff/blocks';
import { parseUnified } from '../core/diff/diff';
import { embedSources, embedTarget, resolveEmbed } from '../core/diff/embeds';
import {
  imagePath,
  imageSources,
  imageType,
  isImageContent,
  MAX_IMAGE_BYTES,
  MAX_IMAGES,
  MAX_IMAGES_BYTES,
  MAX_STYLE_BYTES,
  MAX_STYLES,
  MAX_STYLES_BYTES,
  htmlSources,
  stylesheetPath,
  stylesheetSources,
} from '../core/diff/images';
import type { FileVersion, FileVersions } from '../core/git/args';
import { isHash } from '../core/git/args';
import type { Hash, RelPath, RepoDir } from '../core/git/types';
import { isHtml } from '../core/repo/render';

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

type Listing = Promise<readonly string[]>;

const NUL = '\0';
const MAX_LISTING_BYTES = 64 << 20;

/** Every path of a listing with `<mode> … \t<path>` entries that is a regular file. */
const regularFiles = (out: string): readonly string[] =>
  out.split(NUL).flatMap((entry) => {
    const tab = entry.indexOf('\t');
    return tab !== -1 && entry.startsWith('100') ? [entry.slice(tab + 1)] : [];
  });

/**
 * The images of a version that an embed by name can mean. In the working tree the regular files git tracks,
 * minus the ones deleted there, and the ones it neither tracks nor ignores.
 */
const listImages = async (repo: RepoDir, version: FileVersion): Listing => {
  const big = { maxBuffer: MAX_LISTING_BYTES };
  const paths = await (async (): Listing => {
    switch (version.type) {
      case 'worktree': {
        const tracked = regularFiles(await git(repo, ['ls-files', '--stage', '-z'], big));
        const untracked = (await git(repo, ['ls-files', '-z', '--others', '--exclude-standard'], big)).split(NUL);
        const deleted = new Set((await git(repo, ['ls-files', '-z', '--deleted'], big)).split(NUL));
        return [...tracked.filter((path) => !deleted.has(path)), ...untracked];
      }
      case 'index':
        return regularFiles(await git(repo, ['ls-files', '--stage', '-z'], big));
      case 'tree':
        return regularFiles(await git(repo, ['ls-tree', '-r', '-z', version.rev], big));
      case 'none':
        return [];
    }
  })();
  return [...new Set(paths.filter((path) => imageType(path) !== undefined))];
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

const sourcesOf = async (file: string, text: string): Promise<readonly string[]> => {
  if (isHtml(file)) return [...new Set(htmlSources(text))];
  const { MarkdownIt } = await import('../../vendor/markdown.js');
  const lines = text.split('\n');
  const tokens = MarkdownIt({ html: true }).parse(lines.slice(frontmatterLength(lines)).join('\n'), {});
  return [...new Set([...imageSources(tokens), ...embedSources(tokens)])];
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

/** Where the relative paths of a version start from. */
const documentOf = ({ file, origFile }: ShownDiff, name: 'before' | 'after'): string =>
  name === 'before' && origFile !== undefined && origFile !== '' ? origFile : file;

/** `length`: of the texts as they travel in the answer. */
const collectStyles = async (
  repo: RepoDir,
  request: ShownDiff,
): Promise<{ readonly styles: DiffStyles; readonly length: number }> => {
  const { diff, versions, maxUrlLength = Infinity } = request;
  const sides = diffSides(parseUnified(diff).rows);
  const data = new Map<Hash, string>();
  let total = 0;
  let length = 0;
  const side = async (name: 'before' | 'after'): Promise<Record<string, string>> => {
    const found: (readonly [string, Hash])[] = [];
    for (const href of [...new Set(stylesheetSources(sides[name] ?? ''))].slice(0, MAX_STYLES)) {
      const path = stylesheetPath(documentOf(request, name), href);
      if (path === undefined) continue;
      await orNothing(async () => {
        const sheet = await find(repo, assertRel(path), versions[name]);
        if (sheet === undefined) return;
        if (!data.has(sheet.id)) {
          if (sheet.size > MAX_STYLE_BYTES || total + sheet.size > MAX_STYLES_BYTES) return;
          const text = (await sheet.read()).toString('utf8');
          const cost = Buffer.byteLength(JSON.stringify(text));
          if (length + cost > maxUrlLength) return;
          total += sheet.size;
          length += cost;
          data.set(sheet.id, text);
        }
        found.push([href, sheet.id]);
      });
    }
    return Object.fromEntries(found);
  };
  const before = await side('before');
  const after = await side('after');
  return { styles: { data: Object.fromEntries(data), before, after }, length };
};

const collect = async (repo: RepoDir, request: ShownDiff): Promise<DiffImages> => {
  const { file, diff, versions, maxUrlLength = Infinity } = request;
  const sides = diffSides(parseUnified(diff).rows);
  const picture = imageType(file) !== undefined;
  /** An image file is its own only image, under its path. */
  const targetsOf = async (name: 'before' | 'after', from: string) => {
    if (picture) return [{ src: file, path: from }];
    const sources = await sourcesOf(file, sides[name] ?? '');
    // Only a document with an embed needs the listing of its version.
    const files = sources.some((src) => embedTarget(src) !== undefined)
      ? await orNothing(() => listImages(repo, versions[name]))
      : undefined;
    return sources.flatMap((src) => {
      const target = embedTarget(src);
      const path = target === undefined ? imagePath(from, src) : resolveEmbed({ from, target, files: files ?? [] });
      return path === undefined ? [] : [{ src, path }];
    });
  };
  const data = new Map<Hash, string>();
  let total = 0;
  let urlLength = 0;
  const side = async (name: 'before' | 'after'): Promise<Record<string, string>> => {
    const from = documentOf(request, name);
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

type DiffAssets = {
  readonly images?: DiffImages;
  readonly styles?: DiffStyles;
};

const isEmpty = ({ before, after }: DiffImages): boolean => Object.keys({ ...before, ...after }).length === 0;

/** The `images` and `styles` of a diff payload; nothing for a diff without a rendered view, or without any. */
export const diffAssets = async (repo: RepoDir, diff: ShownDiff): Promise<DiffAssets> => {
  const { file, truncated, maxUrlLength = Infinity } = diff;
  const html = isHtml(file);
  // An image is read from the repository, so a cut diff does not matter; a document is read from it.
  if (imageType(file) === undefined && (truncated || !(isMarkdownPath(file) || html))) return {};
  // Stylesheets come first: without them the whole page looks different.
  const sheets = html ? await orNothing(() => collectStyles(repo, diff)) : undefined;
  const images = await orNothing(() => collect(repo, { ...diff, maxUrlLength: maxUrlLength - (sheets?.length ?? 0) }));
  return {
    ...(images && !isEmpty(images) ? { images } : {}),
    ...(sheets && !isEmpty(sheets.styles) ? { styles: sheets.styles } : {}),
  };
};
