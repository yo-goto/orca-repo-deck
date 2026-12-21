import type { DiffSide, ReviewComment, ReviewThread, ThreadPlace } from '../protocol/protocol';

import type { Row } from './diff/diff';
import { allOf, pageNodes } from './pr';
import { err, ok, type Result } from './result';
import { isRecord } from './unknown';

const isLine = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;

const SIDES: Readonly<Record<string, DiffSide>> = { LEFT: 'old', RIGHT: 'new' };

const parseSide = (v: unknown): DiffSide | undefined =>
  typeof v === 'string' && Object.hasOwn(SIDES, v) ? SIDES[v] : undefined;

const parsePlace = (node: Readonly<Record<string, unknown>>): ThreadPlace | undefined => {
  if (node.subjectType === 'FILE') return { type: 'file' };
  const { line, startLine, diffSide, startDiffSide } = node;
  if (line === null) return { type: 'none' };
  const side = parseSide(diffSide);
  if (!isLine(line) || side === undefined) return undefined;
  // A range that starts on the other side has no number to show on this one.
  const ranged = isLine(startLine) && startLine < line && parseSide(startDiffSide) === side;
  return { type: 'lines', side, line, ...(ranged ? { startLine } : {}) };
};

const parseComment = (raw: unknown): ReviewComment | undefined => {
  if (!isRecord(raw) || typeof raw.body !== 'string') return undefined;
  const login = isRecord(raw.author) ? raw.author.login : undefined;
  const time = typeof raw.createdAt === 'string' ? Date.parse(raw.createdAt) : Number.NaN;
  return {
    author: typeof login === 'string' ? login : '',
    body: raw.body,
    ...(Number.isNaN(time) ? {} : { time }),
  };
};

const webUrl = (v: unknown): string | undefined => (typeof v === 'string' && v.startsWith('https://') ? v : undefined);

const parseThread = (raw: unknown): ReviewThread | undefined => {
  if (!isRecord(raw)) return undefined;
  const { id, path, isResolved, isOutdated, comments } = raw;
  if (typeof id !== 'string' || typeof path !== 'string') return undefined;
  if (typeof isResolved !== 'boolean' || typeof isOutdated !== 'boolean') return undefined;
  if (!isRecord(comments) || !Array.isArray(comments.nodes)) return undefined;
  const nodes: readonly unknown[] = comments.nodes;
  const parsed = allOf(nodes.map(parseComment));
  const place = parsePlace(raw);
  if (parsed === undefined || place === undefined) return undefined;
  const total = typeof comments.totalCount === 'number' ? comments.totalCount : parsed.length;
  const first = nodes[0];
  const url = webUrl(isRecord(first) ? first.url : undefined);
  return {
    id,
    path,
    place,
    resolved: isResolved,
    outdated: isOutdated,
    comments: parsed,
    omitted: Math.max(total - parsed.length, 0),
    ...(url === undefined ? {} : { url }),
  };
};

/** Reads `gh api graphql --paginate --slurp` of the review threads of a pull request. */
export const parsePrThreadPages = (text: string): Result<readonly ReviewThread[], 'invalid-threads'> => {
  const nodes = pageNodes(text, 'reviewThreads');
  const threads = nodes === undefined ? undefined : allOf(nodes.map(parseThread));
  return threads === undefined ? err('invalid-threads') : ok(threads);
};

/** The threads shown in the diff of `file`: an outdated one is only in the list of the Pull request tab. */
export const diffThreads = (threads: readonly ReviewThread[], file: string): readonly ReviewThread[] =>
  threads.filter((thread) => thread.path === file && !thread.outdated);

export const unresolvedCount = (threads: readonly ReviewThread[]): number =>
  threads.filter((thread) => !thread.resolved).length;

export type LineThreads = {
  readonly side: DiffSide;
  readonly line: number;
  readonly threads: readonly ReviewThread[];
};

export type PlacedThreads = {
  /** About the whole file, or on a line the diff does not have. */
  readonly top: readonly ReviewThread[];
  readonly lines: readonly LineThreads[];
};

export const lineKey = (side: DiffSide, line: number): string => `${side}:${line}`;

export const placeThreads = (threads: readonly ReviewThread[], rows: readonly Row[]): PlacedThreads => {
  const present = new Set(
    rows.flatMap((r) => [
      ...(r.oldNo === undefined ? [] : [lineKey('old', r.oldNo)]),
      ...(r.newNo === undefined ? [] : [lineKey('new', r.newNo)]),
    ]),
  );
  const keyed = threads.map((thread) => {
    const { place } = thread;
    const key = place.type === 'lines' ? lineKey(place.side, place.line) : undefined;
    return { thread, key: key !== undefined && present.has(key) ? key : undefined };
  });
  const lines = [...new Set(keyed.flatMap(({ key }) => (key === undefined ? [] : [key])))].flatMap((key) => {
    const own = keyed.filter((k) => k.key === key).map((k) => k.thread);
    const place = own[0]?.place;
    return place?.type === 'lines' ? [{ side: place.side, line: place.line, threads: own }] : [];
  });
  return { top: keyed.filter((k) => k.key === undefined).map((k) => k.thread), lines };
};

// The lines of context Pierre keeps around a change of a whole document.
const SHOWN_CONTEXT = 3;

/** Whether a thread sits on an unchanged line far enough from every change to be folded away. */
export const isThreadFolded = (lines: readonly LineThreads[], rows: readonly Row[]): boolean =>
  lines.some(({ side, line }) => {
    const at = rows.findIndex((r) => (side === 'old' ? r.oldNo : r.newNo) === line);
    return !rows.slice(Math.max(at - SHOWN_CONTEXT, 0), at + SHOWN_CONTEXT + 1).some((r) => r.kind !== 'ctx');
  });

const isThread = (v: unknown): v is ReviewThread =>
  isRecord(v) &&
  typeof v.id === 'string' &&
  typeof v.path === 'string' &&
  typeof v.resolved === 'boolean' &&
  typeof v.outdated === 'boolean' &&
  typeof v.omitted === 'number' &&
  (v.url === undefined || webUrl(v.url) !== undefined) &&
  isRecord(v.place) &&
  (v.place.type === 'file' ||
    v.place.type === 'none' ||
    (v.place.type === 'lines' && (v.place.side === 'old' || v.place.side === 'new') && isLine(v.place.line))) &&
  Array.isArray(v.comments) &&
  v.comments.every((c: unknown) => isRecord(c) && typeof c.author === 'string' && typeof c.body === 'string');

/** The threads written in a `.gitdiff` file, which may come from anywhere: unreadable ones are left out. */
export const readThreads = (v: unknown): readonly ReviewThread[] => (Array.isArray(v) ? v.filter(isThread) : []);
