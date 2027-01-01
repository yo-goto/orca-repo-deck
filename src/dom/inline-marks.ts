import {
  changedCells,
  changedStrings,
  changedWords,
  editedCells,
  unpairedColumns,
  unpairedRows,
  type Range,
} from '../core/diff/words';

import { liOf, listsIn, listUnits, sameOwn } from './list-units';

// Marks inside the two drawings of a block that was edited: the changed words, or the changed cells of a table.

export const INLINE_MARKS_CSS = `
.md-word { color:inherit; background:var(--diff-del-mark); border-radius:2px }
.md-block.after .md-word { background:var(--diff-add-mark) }
.md-cell-changed { background:var(--diff-del-cell) }
.md-block.after .md-cell-changed { background:var(--diff-add-cell) }
.md-li-changed { background:var(--diff-del-cell) }
.md-block.after .md-li-changed { background:var(--diff-add-cell) }
.md-leaf-changed { background:var(--diff-del-mark); border-radius:.2em; box-shadow:0 0 0 .2em var(--diff-del-mark) }
.md-block.after .md-leaf-changed { background:var(--diff-add-mark); box-shadow:0 0 0 .2em var(--diff-add-mark) }
`;

// Text inside a diagram or a formula is not marked: a mark cannot sit in an SVG or in MathML.
const textNodes = (node: Node, skip: (el: Element) => boolean = () => false): readonly Text[] => {
  if (node instanceof Text) return [node];
  if (node instanceof Element && (node.localName === 'svg' || node.localName === 'math' || skip(node))) return [];
  return Array.from(node.childNodes).flatMap((child) => textNodes(child, skip));
};

const isList = (el: Element): boolean => el.localName === 'ul' || el.localName === 'ol';

// The text nodes are told apart by a line break, so that the last word of one item does not join the first of the next.
const SEPARATOR = '\n';

const wrapRanges = (nodes: readonly Text[], ranges: readonly Range[]): void => {
  nodes.reduce((offset, node) => {
    const end = offset + node.data.length;
    const inside = ranges
      .filter(([from, to]) => from < end && to > offset)
      .map(([from, to]): Range => [Math.max(from, offset) - offset, Math.min(to, end) - offset]);
    if (inside.length > 0) {
      const parts = inside.flatMap(([from, to], i) => {
        const mark = document.createElement('mark');
        mark.className = 'md-word';
        mark.textContent = node.data.slice(from, to);
        const gap = node.data.slice(inside[i - 1]?.[1] ?? 0, from);
        return [document.createTextNode(gap), mark];
      });
      const last = inside[inside.length - 1];
      node.replaceWith(...parts, document.createTextNode(node.data.slice(last?.[1] ?? 0)));
    }
    return end + SEPARATOR.length;
  }, 0);
};

// Whether a word was marked on either side.
const markWords = (before: Element, after: Element, skip?: (el: Element) => boolean): boolean => {
  const nodes = [textNodes(before, skip), textNodes(after, skip)];
  const [b, a] = nodes.map((list) => list.map((n) => n.data).join(SEPARATOR));
  const marks = changedWords(b ?? '', a ?? '');
  if (!marks) return false;
  wrapRanges(nodes[0] ?? [], marks.before);
  wrapRanges(nodes[1] ?? [], marks.after);
  return marks.before.length + marks.after.length > 0;
};

// A lighter mark, for an item that changed in a way no word shows.
const tint = (item: Element): void => item.classList.add('md-li-changed');

// The line breaks between the elements of an item are its markup, not its text.
const isMarkupBreak = (node: Text): boolean => node.data.includes('\n') && node.data.trim() === '';

// An item with no counterpart is marked from its first word to its last.
const markWhole = (item: Element): void => {
  const nodes = textNodes(item, isList).filter((node) => !isMarkupBreak(node));
  if (nodes.every((node) => node.data.trim() === '')) return tint(item);
  for (const node of nodes) wrapRanges([node], [[0, node.data.length]]);
};

const markPair = (before: Element, after: Element): void => {
  if (!sameOwn(before, after) && !markWords(before, after, isList)) for (const item of [before, after]) tint(item);
  const [lb, la] = [listsIn(before), listsIn(after)];
  for (const [i, list] of lb.entries()) {
    const other = la[i];
    if (other) markList(list, other);
    else for (const item of liOf(list)) markWhole(item);
  }
  for (const list of la.slice(lb.length)) for (const item of liOf(list)) markWhole(item);
};

// A list is compared item by item, so that the limit on the length applies to an item and not to the whole list.
const markList = (before: Element, after: Element): void => {
  const [ib, ia] = [liOf(before), liOf(after)];
  for (const unit of listUnits(ib, ia) ?? []) {
    if (!unit.changed) continue;
    const [b, a] = [
      unit.before === undefined ? undefined : ib[unit.before],
      unit.after === undefined ? undefined : ia[unit.after],
    ];
    if (b && a) markPair(b, a);
    else if (b) markWhole(b);
    else if (a) markWhole(a);
  }
};

const rowsOf = (el: Element): readonly Element[] => Array.from(el.querySelectorAll('tr'));

const gridOf = (rows: readonly Element[]): readonly (readonly string[])[] =>
  rows.map((row) => Array.from(row.children).map((cell) => cell.textContent.trim()));

const markCells = (before: Element, after: Element): void => {
  const [rb, ra] = [rowsOf(before), rowsOf(after)];
  const grids = [gridOf(rb), gridOf(ra)] as const;
  const marks = changedCells(grids[0], grids[1]);
  if (!marks) return;
  for (const [rows, cells] of [
    [rb, marks.before],
    [ra, marks.after],
  ] as const)
    for (const { row, col } of cells) rows[row]?.children[col]?.classList.add('md-cell-changed');
  // A column that one side alone has changes a cell of every row, and is no change of the rows themselves;
  // a row that one side alone has, a cell of every column.
  const [cols, lines] = [unpairedColumns(grids[0], grids[1]), unpairedRows(grids[0], grids[1])];
  for (const [rows, sideCols, sideRows] of [
    [rb, cols.before, lines.before],
    [ra, cols.after, lines.after],
  ] as const) {
    for (const row of rows) for (const col of sideCols) row.children[col]?.classList.add('md-cell-column');
    for (const row of sideRows) for (const cell of rows[row]?.children ?? []) cell.classList.add('md-cell-row');
  }
  for (const { before: b, after: a } of editedCells(grids[0], grids[1])) {
    const [cb, ca] = [rb[b.row]?.children[b.col], ra[a.row]?.children[a.col]];
    if (cb && ca) markWords(cb, ca);
  }
};

/** Marks what differs between the drawings of a block and its edited version, in the drawings themselves. */
export const markChanges = (kind: string, before: Element, after: Element): void => {
  const [lb, la] = [before.querySelector('ul, ol'), after.querySelector('ul, ol')];
  if (kind === 'table') markCells(before, after);
  else if ((kind === 'bullet_list' || kind === 'ordered_list') && lb && la) markList(lb, la);
  else markWords(before, after);
};

const leavesOf = (formula: Element): readonly Element[] => Array.from(formula.querySelectorAll('mi, mn, mo, mtext'));

const formulasOf = (el: Element): readonly Element[] => Array.from(el.querySelectorAll('math'));

/**
 * Marks the changed leaves (letters, numbers, operators) of the formulas of an edited block, in the drawings themselves.
 * The formulas stand for one another in order, and only when both sides have as many.
 */
export const markMath = (before: Element, after: Element): void => {
  const [fb, fa] = [formulasOf(before), formulasOf(after)];
  if (fb.length !== fa.length) return;
  for (const [i, formula] of fb.entries()) {
    const other = fa[i];
    if (!other) continue;
    const [lb, la] = [leavesOf(formula), leavesOf(other)];
    const marks = changedStrings(
      lb.map((leaf) => leaf.textContent),
      la.map((leaf) => leaf.textContent),
    );
    if (!marks) continue;
    for (const n of marks.before) lb[n]?.classList.add('md-leaf-changed');
    for (const n of marks.after) la[n]?.classList.add('md-leaf-changed');
  }
};
