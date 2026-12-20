// The images of a markdown document that the rendered diff can show: files of the repository only.

import type { DiffImages, DiffStyles } from '../../protocol/protocol';

import { isRecord } from '../unknown';

export const MAX_IMAGE_BYTES = 1 << 20;
/** Of the distinct images of one diff, both versions together. */
export const MAX_IMAGES_BYTES = 4 << 20;
/** Per version: each one costs the worker a few git runs. */
export const MAX_IMAGES = 50;

const TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
} as const;

export type ImageType = (typeof TYPES)[keyof typeof TYPES];

const isExtension = (v: string): v is keyof typeof TYPES => Object.hasOwn(TYPES, v);

export const imageType = (path: string): ImageType | undefined => {
  const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  return path.includes('.') && isExtension(extension) ? TYPES[extension] : undefined;
};

const decoded = (text: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/**
 * The repository path of the image `src` points to from the document `file`; `/` starts at the repository
 * root. `undefined` for a URL, a path leaving the repository or going into `.git`.
 */
const linkedPath = (file: string, src: string): string | undefined => {
  if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(src)) return;
  const target = decoded(src.replace(/[?#].*$/s, ''));
  if (target.includes('\\') || target.includes('\0')) return;
  const from = target.startsWith('/') ? [] : file.split('/').slice(0, -1);
  const parts = [...from, ...target.split('/')].reduce<readonly string[] | undefined>((done, part) => {
    if (done === undefined || part === '' || part === '.') return done;
    if (part === '..') return done.length === 0 ? undefined : done.slice(0, -1);
    return part.toLowerCase() === '.git' ? undefined : [...done, part];
  }, []);
  return parts?.join('/');
};

export const imagePath = (file: string, src: string): string | undefined => {
  const path = linkedPath(file, src);
  return path !== undefined && imageType(path) !== undefined ? path : undefined;
};

export const stylesheetPath = (file: string, href: string): string | undefined => {
  const path = linkedPath(file, href);
  return path !== undefined && /\.css$/i.test(path) ? path : undefined;
};

/** Per stylesheet of an HTML file, and of all of one diff. */
export const MAX_STYLE_BYTES = 256 << 10;
export const MAX_STYLES_BYTES = 1 << 20;
export const MAX_STYLES = 20;

const startsWith = (bytes: readonly number[], text: string, at = 0): boolean =>
  Array.from(text).every((c, i) => bytes[at + i] === c.charCodeAt(0));

/** Whether the first bytes are what the file name says: a Git LFS pointer, for one, is not. */
export const isImageContent = (type: ImageType, bytes: readonly number[]): boolean => {
  switch (type) {
    case 'image/png':
      return startsWith(bytes, '\x89PNG');
    case 'image/jpeg':
      return startsWith(bytes, '\xff\xd8\xff');
    case 'image/gif':
      return startsWith(bytes, 'GIF8');
    case 'image/webp':
      return startsWith(bytes, 'RIFF') && startsWith(bytes, 'WEBP', 8);
    case 'image/svg+xml': {
      const bom = startsWith(bytes, '\xef\xbb\xbf') ? 3 : 0;
      const at = bytes.findIndex((b, i) => i >= bom && ![9, 10, 13, 32].includes(b));
      return bytes[at] === 60;
    }
  }
};

/** The parts of a markdown-it token that say which images a document shows. */
export type MarkdownToken = {
  readonly type: string;
  readonly content: string;
  readonly children: readonly MarkdownToken[] | null;
  readonly attrGet: (name: string) => string | number | null;
};

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };

const unescaped = (text: string): string =>
  text.replace(/&(amp|lt|gt|quot|#39);/g, (all, name: string) => ENTITIES[name] ?? all);

const IMG_TAG = /<img\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
const SRC = /(?:^|\s)src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i;

export const htmlSources = (html: string): readonly string[] =>
  Array.from(html.matchAll(IMG_TAG)).flatMap((tag) => {
    const src = SRC.exec(tag[1] ?? '');
    const value = src?.[1] ?? src?.[2] ?? src?.[3];
    return value === undefined ? [] : [unescaped(value)];
  });

const LINK_TAG = /<link\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
const ATTRIBUTES = {
  href: /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i,
  rel: /(?:^|\s)rel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i,
} as const;

const attribute = (tag: string, name: keyof typeof ATTRIBUTES): string | undefined => {
  const found = ATTRIBUTES[name].exec(tag);
  return found?.[1] ?? found?.[2] ?? found?.[3];
};

/** The `href` of every `<link rel="stylesheet">`, in document order. */
export const stylesheetSources = (html: string): readonly string[] =>
  Array.from(html.matchAll(LINK_TAG)).flatMap((tag) => {
    const attributes = tag[1] ?? '';
    const rel = attribute(attributes, 'rel')?.toLowerCase().split(/\s+/) ?? [];
    const href = attribute(attributes, 'href');
    return rel.includes('stylesheet') && href !== undefined ? [unescaped(href)] : [];
  });

/** The `src` of every image, markdown or HTML, in document order. */
export const imageSources = (tokens: readonly MarkdownToken[]): readonly string[] =>
  tokens.flatMap((token): readonly string[] => {
    if (token.type === 'image') return [String(token.attrGet('src') ?? '')];
    if (token.type === 'html_inline' || token.type === 'html_block') return htmlSources(token.content);
    return imageSources(token.children ?? []);
  });

export type VersionImage = {
  /** The git object id of the content: two versions of an image differ when their ids do. */
  readonly id: string;
  /** `data:` URL; `undefined` when the image is too large to show. */
  readonly url: string | undefined;
};

const own = (record: unknown, key: string): string | undefined => {
  if (!isRecord(record) || !Object.hasOwn(record, key)) return;
  const value = record[key];
  return typeof value === 'string' ? value : undefined;
};

const DATA_URL = /^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=]*$/;

/** The text of the stylesheet a version links as `href`, from a payload as untrusted as for `versionImage`. */
export const versionStyle = (
  styles: DiffStyles | undefined,
  side: 'before' | 'after',
  href: string,
): string | undefined => {
  if (!isRecord(styles)) return;
  const id = own(styles[side], href);
  return id === undefined ? undefined : own(styles.data, id);
};

/** Reads a payload that may come from a file of the repository: only `data:` images get through. */
export const versionImage = (
  images: DiffImages | undefined,
  side: 'before' | 'after',
  src: string,
): VersionImage | undefined => {
  if (!isRecord(images)) return;
  const id = own(images[side], src);
  if (id === undefined) return;
  const url = own(images.data, id);
  return { id, url: url !== undefined && DATA_URL.test(url) ? url : undefined };
};
