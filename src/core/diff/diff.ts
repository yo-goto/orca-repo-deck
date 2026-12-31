// Unified-diff parser, shared by the .gitdiff editor and the panel.
/** The commit a diff shows: the full hash and, after a rename, the name the file had before it. */
export type PayloadRevision = {
  readonly hash: string;
  readonly origFile?: string;
};

export type DiffPayload = {
  readonly title: string;
  readonly file: string;
  readonly diff: string;
  /** Absolute path of the repository: where `file` can be opened from. Absent in files written by older versions. */
  readonly repoPath?: string;
  /** Of a commit's diff: the commit, to step back to the older ones of the file. */
  readonly revision?: PayloadRevision;
  /** The file is missing from the working tree (checked by the worker, e.g. for a commit diff). */
  readonly missing?: boolean;
  /** The worker cut the diff at the limit (400 KB): the user must be told. */
  readonly truncated?: boolean;
  /** The diff has only the lines around the changes, so the documents cannot be built from it. */
  readonly excerpt?: boolean;
  /** Of a markdown or HTML file, for the rendered diff. */
  readonly images?: DiffImages;
  /** Of a pull request: the review threads of the file. Read with `readThreads`. */
  readonly threads?: readonly ReviewThread[];
  /** The diff is the one GitHub has of a pull request: lines of it can be commented on. */
  readonly reviewable?: boolean;
  /** The thread to scroll to; `at` tells one request from the next. */
  readonly focus?: ThreadFocus;
  /** Of an HTML file, for the rendered diff. */
  readonly styles?: DiffStyles;
  readonly layout?: DiffLayout;
  /** The view a document opens in, until the user picks one. */
  readonly view?: DocView;
  readonly splitMinWidth?: number;
  /** Experimental, on unless `false`: mark the changed leaves inside the formulas of a rendered diff. */
  readonly mathHighlight?: boolean;
  /** Experimental, off unless `true`: mark the changed nodes and edges inside the diagrams of a rendered diff. */
  readonly diagramHighlight?: boolean;
  /** Experimental, on unless `false`: fold the unchanged rows and items inside a long table or list of a rendered diff. */
  readonly foldInBlock?: boolean;
};

const isRevision = (v: unknown): v is PayloadRevision =>
  isRecord(v) && typeof v.hash === 'string' && (v.origFile === undefined || typeof v.origFile === 'string');

const isPayload = (v: unknown): v is DiffPayload =>
  isRecord(v) &&
  typeof v.title === 'string' &&
  typeof v.file === 'string' &&
  typeof v.diff === 'string' &&
  (v.repoPath === undefined || typeof v.repoPath === 'string') &&
  (v.revision === undefined || isRevision(v.revision)) &&
  (v.missing === undefined || typeof v.missing === 'boolean');

export const parsePayload = (text: string): DiffPayload | undefined => {
  try {
    const value: unknown = JSON.parse(text);
    return isPayload(value) ? value : undefined;
  } catch {
    return undefined;
  }
};
import type { DiffImages, DiffStyles, ReviewThread } from '../../protocol/protocol';

import { isRecord } from '../unknown';

export type ThreadFocus = {
  readonly thread: string;
  readonly at: number;
};

export type DiffMode = 'split' | 'unified';
export type DiffLayout = 'auto' | DiffMode;
export type DocView = 'text' | 'rendered';

export const SPLIT_MIN_WIDTH = 800;

export const parseLayout = (v: unknown): DiffLayout => (v === 'split' || v === 'unified' ? v : 'auto');

export const parseDocView = (v: unknown): DocView => (v === 'text' ? 'text' : 'rendered');

export const parseMathHighlight = (v: unknown): boolean => v !== 'off';

export const parseDiagramHighlight = (v: unknown): boolean => v !== 'off';

export const parseFoldInBlock = (v: unknown): boolean => v !== 'off';

export const parseSplitMinWidth = (v: unknown): number => {
  const n = v === null || v === undefined || v === '' ? NaN : Number(v);
  return Number.isInteger(n) ? Math.min(Math.max(n, 200), 4000) : SPLIT_MIN_WIDTH;
};

export const resolveMode = (layout: DiffLayout, width: number, splitMinWidth = SPLIT_MIN_WIDTH): DiffMode =>
  layout === 'auto' ? (width >= splitMinWidth ? 'split' : 'unified') : layout;

type Kind = 'ctx' | 'del' | 'add' | 'mod';
export type Row = {
  readonly kind: Kind;
  readonly oldNo: number | undefined;
  readonly oldText: string;
  readonly newNo: number | undefined;
  readonly newText: string;
};

export type ParsedDiff = {
  readonly rows: readonly Row[];
  readonly binary: boolean;
  readonly added: number;
  readonly deleted: number;
};

type Line = {
  readonly mark: string;
  readonly text: string;
};

type Block = {
  readonly ctx: string | undefined;
  readonly dels: readonly string[];
  readonly adds: readonly string[];
};

const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/** Context lines one by one; the `-` and `+` lines between two context lines as one block. */
const blocks = (lines: readonly Line[]): readonly Block[] => {
  const isCtx = (i: number): boolean => lines[i]?.mark === ' ';
  const starts = lines.flatMap((_, i) => (isCtx(i) || i === 0 || isCtx(i - 1) ? [i] : []));
  return starts.map((start, j) => {
    const run = lines.slice(start, starts[j + 1] ?? lines.length);
    const [first] = run;
    return first?.mark === ' '
      ? { ctx: first.text, dels: [], adds: [] }
      : {
          ctx: undefined,
          dels: run.filter((l) => l.mark === '-').map((l) => l.text),
          adds: run.filter((l) => l.mark === '+').map((l) => l.text),
        };
  });
};

const blockRows = (b: Block, oldNo: number, newNo: number): readonly Row[] => {
  if (b.ctx !== undefined) return [{ kind: 'ctx', oldNo, oldText: b.ctx, newNo, newText: b.ctx }];
  return Array.from({ length: Math.max(b.dels.length, b.adds.length) }, (_, i) => {
    const d = i < b.dels.length;
    const a = i < b.adds.length;
    return {
      kind: d && a ? 'mod' : d ? 'del' : 'add',
      oldNo: d ? oldNo + i : undefined,
      oldText: b.dels[i] ?? '',
      newNo: a ? newNo + i : undefined,
      newText: b.adds[i] ?? '',
    };
  });
};

const hunkRows = (oldStart: number, newStart: number, body: readonly string[]): readonly Row[] => {
  const list = blocks(
    body.flatMap((line) => {
      const mark = line.charAt(0);
      return mark === '-' || mark === '+' || mark === ' ' ? [{ mark, text: line.slice(1) }] : [];
    }),
  );
  const consumed = (b: Block): readonly [number, number] =>
    b.ctx === undefined ? [b.dels.length, b.adds.length] : [1, 1];
  const starts = list.reduce<readonly (readonly [number, number])[]>(
    (acc, b) => {
      const [o, n] = acc.at(-1) ?? [oldStart, newStart];
      const [dOld, dNew] = consumed(b);
      return [...acc, [o + dOld, n + dNew]];
    },
    [[oldStart, newStart]],
  );
  return list.flatMap((b, i) => {
    const [o, n] = starts[i] ?? [oldStart, newStart];
    return blockRows(b, o, n);
  });
};

export const parseUnified = (diff: string): ParsedDiff => {
  if (/^Binary files .* differ$/m.test(diff) || /^GIT binary patch/m.test(diff))
    return { rows: [], binary: true, added: 0, deleted: 0 };
  const lines = diff.split('\n');
  const heads = lines.flatMap((line, i) => {
    const h = HUNK.exec(line);
    return h ? [{ i, oldStart: Number(h[1]), newStart: Number(h[2]) }] : [];
  });
  const rows = heads.flatMap((h, j) =>
    hunkRows(h.oldStart, h.newStart, lines.slice(h.i + 1, heads[j + 1]?.i ?? lines.length)),
  );
  return {
    rows,
    binary: false,
    added: rows.filter((r) => r.kind === 'add' || r.kind === 'mod').length,
    deleted: rows.filter((r) => r.kind === 'del' || r.kind === 'mod').length,
  };
};

const countsFromOne = (numbers: readonly (number | undefined)[]): boolean =>
  numbers.filter((n) => n !== undefined).every((n, i) => n === i + 1);

/** No line is left out before or between the rows, so joining a side's texts keeps its line numbers. */
export const hasNoSkippedLines = (rows: readonly Row[]): boolean =>
  countsFromOne(rows.map((r) => r.oldNo)) && countsFromOne(rows.map((r) => r.newNo));

/** The diff deletes the file: git says so, or the new side has no line. */
export const isDeletedDiff = (diff: string): boolean => {
  if (/^deleted file mode/m.test(diff)) return true;
  const { rows, binary } = parseUnified(diff);
  return !binary && rows.length > 0 && rows.every((r) => r.newNo === undefined);
};

/** An added or deleted file: any diff of it has every line. */
export const isOneSidedDiff = (diff: string): boolean => /^(new|deleted) file mode /m.test(diff);

/** The repository to open from, only when the file of the diff is still there to open. */
export const openableRepo = (p: DiffPayload): string | undefined =>
  p.repoPath !== undefined && p.repoPath !== '' && p.missing !== true && !isDeletedDiff(p.diff)
    ? p.repoPath
    : undefined;
