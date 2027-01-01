// Obsidian image embeds (`![[logo.png|300]]`) in a markdown document, and the file of a version each one names.

import { imagePath, imageType, type MarkdownToken } from './images';

export type Embed = {
  /** The file as written, without the `#heading` or `#^block` part. */
  readonly target: string;
  readonly alt: string;
  readonly width: number | undefined;
  readonly height: number | undefined;
};

const SIZE = /^([1-9]\d{0,4})(?:x([1-9]\d{0,4}))?$/;

/** The inside of `![[…]]`. `undefined` when it does not embed an image: a note or a PDF stays as text. */
export const parseEmbed = (content: string): Embed | undefined => {
  const [head = '', ...options] = content.split('|');
  const target = (head.split('#', 1)[0] ?? '').trim();
  if (target === '' || imageType(target) === undefined) return;
  const size = SIZE.exec(options.at(-1)?.trim() ?? '');
  const words = (size === null ? options : options.slice(0, -1)).map((word) => word.trim());
  return {
    target,
    alt: words.find((word) => word !== '') ?? target,
    width: size?.[1] === undefined ? undefined : Number(size[1]),
    height: size?.[2] === undefined ? undefined : Number(size[2]),
  };
};

const EMBED = /!\[\[([^[\]\n]*)\]\]/g;

// oxfmt-ignore
export type TextPart =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'embed'; readonly embed: Embed };

/** The text of a markdown token cut at its image embeds; the rest of it, `![[note]]` too, stays text. */
export const splitEmbeds = (text: string): readonly TextPart[] => {
  const hits = Array.from(text.matchAll(EMBED)).flatMap((found) => {
    const embed = parseEmbed(found[1] ?? '');
    return embed === undefined ? [] : [{ from: found.index, to: found.index + found[0].length, embed }];
  });
  const parts = hits.flatMap((hit, i): readonly TextPart[] => [
    { type: 'text', text: text.slice(hits[i - 1]?.to ?? 0, hit.from) },
    { type: 'embed', embed: hit.embed },
  ]);
  const all: readonly TextPart[] = [...parts, { type: 'text', text: text.slice(hits.at(-1)?.to ?? 0) }];
  return all.filter((part) => part.type === 'embed' || part.text !== '');
};

/** The `embedSrc` of every image embed in the text of the tokens, in document order. */
export const embedSources = (tokens: readonly MarkdownToken[]): readonly string[] =>
  tokens.flatMap((token): readonly string[] => [
    ...(token.type === 'text'
      ? splitEmbeds(token.content).flatMap((part) => (part.type === 'embed' ? [embedSrc(part.embed.target)] : []))
      : []),
    ...embedSources(token.children ?? []),
  ]);

const OPEN = '![[';
const CLOSE = ']]';

/** What the image lookups are keyed by for an embed; it differs from the `src` of any image of a path. */
export const embedSrc = (target: string): string => `${OPEN}${target}${CLOSE}`;

export const embedTarget = (src: string): string | undefined =>
  src.startsWith(OPEN) && src.endsWith(CLOSE) ? src.slice(OPEN.length, -CLOSE.length) : undefined;

export type EmbedLookup = {
  /** The document that embeds: what is near to it wins. */
  readonly from: string;
  readonly target: string;
  /** Every file of the version. */
  readonly files: readonly string[];
};

const folders = (path: string): readonly string[] => path.split('/').slice(0, -1);

/** The folders to go up from one file's folder and down to the other's. */
const distance = (a: string, b: string): number => {
  const [from, to] = [folders(a), folders(b)];
  const apart = from.findIndex((name, i) => to[i] !== name);
  const shared = apart === -1 ? from.length : apart;
  return from.length + to.length - 2 * shared;
};

const nearest = (from: string, paths: readonly string[]): string | undefined => {
  const ranked = paths.map((path) => ({ path, far: distance(from, path) }));
  const best = Math.min(...ranked.map(({ far }) => far));
  const top = ranked.filter(({ far }) => far === best);
  return top.length === 1 ? top[0]?.path : undefined;
};

// A name may be composed differently in the document and in git: macOS writes accents decomposed.
const composed = (text: string): string => text.normalize('NFC');
const lower = (text: string): string => composed(text).toLowerCase();

/** Obsidian resolves a full path, then the end of one: a bare name is the end of every path it names. */
const candidates = ({ from, target, files }: EmbedLookup, fold: (text: string) => string): readonly string[] => {
  const end = fold(target);
  const same = (path: string | undefined): readonly string[] =>
    path === undefined ? [] : files.filter((file) => fold(file) === fold(path));
  const ends = files.filter((file) => fold(file) === end || fold(file).endsWith(`/${end}`));
  // `imagePath` reads `%20` as a space; a name is not a URL.
  const written = target.replaceAll('%', '%25');
  const named = target.includes('/') ? [same(imagePath(from, `/${written}`)), same(imagePath(from, written))] : [];
  return [...named, ends].find((list) => list.length > 0) ?? [];
};

/** The file a version has for `target`. `undefined` when there is none, or several as near as each other. */
export const resolveEmbed = (lookup: EmbedLookup): string | undefined => {
  const exact = candidates(lookup, composed);
  return nearest(lookup.from, exact.length > 0 ? exact : candidates(lookup, lower));
};
