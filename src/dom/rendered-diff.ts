import type { DiffImages } from '../protocol/protocol';

// The two versions of a markdown file rendered block by block, side by side or one above the other.
import { diffSides, foldRows, pairBlocks, type BlockRow } from '../core/diff/blocks';
import type { DiffMode, Row } from '../core/diff/diff';
import { versionImage } from '../core/diff/images';
import { t } from '../core/i18n/i18n';

import { DIAGRAM_MARKS_CSS, markDiagrams } from './diagram-marks';
import { drawsFenceDiff, fenceDiff, type FenceEdit } from './fence-diff';
import { foldList } from './fold-list';
import { foldTable } from './fold-table';
import { FOLD_CSS } from './fold-units';
import { INLINE_MARKS_CSS, markChanges, markMath } from './inline-marks';
import { markdownBlocks, type MarkdownBlock } from './markdown';
import { BAND_CSS, bandBlock } from './split-band';
import { MERGED_CSS, mergeBlock } from './unified-merge';
import { markZoomable, zoomOnActivate } from './zoom';

export const RENDERED_CSS = `
.md-doc { font:13px/1.6 system-ui, sans-serif; padding:8px 12px;
  --pele-bg:var(--orca-background); --pele-fg:var(--orca-foreground); --pele-line:var(--orca-foreground);
  --pele-muted:color-mix(in srgb, var(--orca-foreground) 65%, var(--orca-background));
  --pele-surface:color-mix(in srgb, var(--orca-foreground) 8%, var(--orca-background));
  --pele-surface-alt:color-mix(in srgb, var(--orca-foreground) 14%, var(--orca-background));
  --pele-border:color-mix(in srgb, var(--orca-foreground) 40%, var(--orca-background)); }
.md-row { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); gap:0 12px }
.md-doc.one-side .md-row, .md-doc.stacked .md-row { grid-template-columns:minmax(0, 1fr) }
.md-doc.stacked .md-row[data-change=same] .before, .md-doc.stacked .md-block:empty { display:none }
.md-block { min-width:0; overflow-x:auto; overflow-wrap:anywhere; padding:0 8px; border-left:3px solid transparent }
.md-row:not([data-change=same]) .before:not(:empty) { border-left-color:var(--diff-del); background:var(--diff-del-bg) }
.md-row:not([data-change=same]) .after:not(:empty) { border-left-color:var(--diff-add); background:var(--diff-add-bg) }
.md-row.has-fence-diff { grid-template-columns:minmax(0, 1fr) }
.md-fence-diff { min-width:0; margin:6px 0 }
.md-block > * { margin:6px 0 }
.md-block pre { font:12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; white-space:pre-wrap; padding:6px 8px; background:var(--diff-fold-bg) }
.md-block :not(pre) > code { font:0.92em ui-monospace, SFMono-Regular, Menlo, monospace; padding:1px 5px; border:1px solid color-mix(in srgb, var(--orca-foreground) 45%, var(--orca-background)); border-radius:4px; background:color-mix(in srgb, var(--orca-foreground) 16%, var(--orca-background)) }
.md-block table { width:auto; table-layout:auto; border-collapse:collapse }
.md-block th, .md-block td { border:1px solid var(--diff-line-strong); padding:2px 8px; white-space:normal }
.md-block blockquote { margin-left:0; padding-left:10px; border-left:2px solid var(--diff-line-strong) }
.md-block svg { display:block }
.md-block img { max-width:100%; height:auto; vertical-align:middle }
.md-block a { color:var(--orca-primary, LinkText); text-decoration:underline }
.md-block input[type=checkbox] { margin:0 4px 0 0; vertical-align:middle }
.md-alt, .md-omitted { opacity:.7; font-style:italic }
.md-fold, .md-all { font:inherit; font-size:11px; color:inherit; cursor:pointer; border:0; opacity:.7; background:var(--diff-fold-bg) }
.md-fold { display:block; width:100%; margin:4px 0; padding:2px }
.md-all { padding:1px 8px; border-radius:4px; margin-bottom:6px }
.md-fold:hover, .md-all:hover { opacity:1 }
${FOLD_CSS}
${MERGED_CSS}
${BAND_CSS}
${INLINE_MARKS_CSS}
${DIAGRAM_MARKS_CSS}`;

const cell = (side: 'before' | 'after', block: MarkdownBlock | undefined): HTMLDivElement => {
  const el = document.createElement('div');
  el.className = `md-block ${side}`;
  if (block) el.append(block.draw());
  markZoomable(el);
  return el;
};

type Versions = {
  readonly before: boolean;
  readonly after: boolean;
};

/** Marks that are experimental, and so are asked for. */
export type RenderedOptions = {
  readonly mathHighlight?: boolean;
  readonly diagramHighlight?: boolean;
  readonly foldInBlock?: boolean;
  /** The layout an edited code block is drawn in; it follows the diff's mode afterwards. */
  readonly diffStyle?: DiffMode;
};

/** The fences of a changed, added or removed block, when each side that has the block has a fence. */
const fenceEdit = (row: BlockRow<MarkdownBlock>): FenceEdit | undefined => {
  switch (row.type) {
    case 'same':
      return undefined;
    case 'changed':
      return row.before.fence && row.after.fence ? { before: row.before.fence, after: row.after.fence } : undefined;
    case 'removed':
      return row.before.fence ? { before: row.before.fence, after: undefined } : undefined;
    case 'added':
      return row.after.fence ? { before: undefined, after: row.after.fence } : undefined;
  }
};

const rowEl = (row: BlockRow<MarkdownBlock>, has: Versions, options: RenderedOptions): HTMLDivElement => {
  const el = document.createElement('div');
  el.className = 'md-row';
  el.dataset['change'] = row.type;
  const change = fenceEdit(row);
  if (change && drawsFenceDiff()) {
    if (row.type === 'changed') {
      el.classList.add('has-fence-diff');
      el.append(fenceDiff(change, { type: 'follows', style: options.diffStyle ?? 'split' }));
      return el;
    }
    // A block on one side only is drawn in that side's half, as its plain block is.
    const drawing = fenceDiff(change, { type: 'single' });
    if (row.type === 'added') {
      if (has.before) el.append(cell('before', undefined));
      el.append(drawing);
    } else {
      el.append(drawing);
      if (has.after) el.append(cell('after', undefined));
    }
    return el;
  }
  if (has.before) el.append(cell('before', row.type === 'added' ? undefined : row.before));
  if (has.after) el.append(cell('after', row.type === 'removed' ? undefined : row.after));
  const [before, after] = Array.from(el.children);
  if (row.type === 'changed' && before && after) {
    markChanges(row.after.kind, before, after);
    if (options.mathHighlight === true) markMath(before, after);
    if (options.diagramHighlight === true) markDiagrams(before, after);
    // Before the folds change the two drawings: the merged one is made from them as they are marked.
    const mergedCell = mergeBlock({ kind: row.after.kind, before, after, fold: options.foldInBlock === true });
    if (mergedCell) {
      el.classList.add('has-merge');
      el.append(mergedCell);
    }
    bandBlock({ kind: row.after.kind, before, after });
    if (options.foldInBlock === true) {
      if (row.after.kind === 'table') foldTable(before, after);
      if (row.after.kind === 'bullet_list' || row.after.kind === 'ordered_list') foldList(before, after);
    }
  }
  return el;
};

const button = (cls: string, text: string): HTMLButtonElement => {
  const el = document.createElement('button');
  el.className = cls;
  el.textContent = text;
  return el;
};

export const renderedDiff = (
  lines: readonly Row[],
  images?: DiffImages,
  options: RenderedOptions = {},
): HTMLElement => {
  const sides = diffSides(lines);
  const has = { before: sides.before !== undefined, after: sides.after !== undefined };
  const rows = pairBlocks(
    {
      before: markdownBlocks(sides.before ?? '', (src) => versionImage(images, 'before', src)),
      after: markdownBlocks(sides.after ?? '', (src) => versionImage(images, 'after', src)),
    },
    lines,
  );
  const doc = document.createElement('div');
  doc.className = has.before && has.after ? 'md-doc' : 'md-doc one-side';
  if (rows.every((r) => r.type === 'same')) {
    const same = document.createElement('div');
    same.className = 'msg';
    same.textContent = t('diffRenderedSame');
    doc.append(same);
  }
  // A file on one side only is shown whole: every block of it is a change.
  const segments = foldRows(rows);
  const opened = segments.flatMap((segment) => {
    const els = (): HTMLDivElement[] => segment.rows.map((row) => rowEl(row, has, options));
    if (!segment.folded) {
      doc.append(...els());
      return [];
    }
    const fold = button('md-fold', t('diffFoldBlocks', { n: segment.rows.length }));
    const open = (): void => fold.replaceWith(...els());
    fold.addEventListener('click', open);
    doc.append(fold);
    return [{ fold, open }];
  });
  if (opened.length > 0) {
    const all = button('md-all', t('diffShowAll'));
    all.addEventListener('click', () => {
      for (const { fold, open } of opened) if (fold.isConnected) open();
      all.remove();
    });
    doc.prepend(all);
  }
  zoomOnActivate(doc);
  return doc;
};
