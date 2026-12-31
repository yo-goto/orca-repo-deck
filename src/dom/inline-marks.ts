import { changedCells, changedStrings, changedWords, editedCells, type Range } from '../core/diff/words';

import { liOf, listsIn, listUnits } from './list-units';

// Marks inside the two drawings of a block that was edited: the changed words, or the changed cells of a table.

export const INLINE_MARKS_CSS = `
.md-word { color:inherit; background:var(--diff-del-mark); border-radius:2px }
.md-block.after .md-word { background:var(--diff-add-mark) }
.md-cell-changed { background:var(--diff-del-cell) }
.md-block.after .md-cell-changed { background:var(--diff-add-cell) }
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

const markWords = (before: Element, after: Element, skip?: (el: Element) => boolean): void => {
  const nodes = [textNodes(before, skip), textNodes(after, skip)];
  const [b, a] = nodes.map((list) => list.map((n) => n.data).join(SEPARATOR));
  const marks = changedWords(b ?? '', a ?? '');
  if (!marks) return;
  wrapRanges(nodes[0] ?? [], marks.before);
  wrapRanges(nodes[1] ?? [], marks.after);
};

// An item with no counterpart is marked from its first word to its last.
const markWhole = (item: Element): void => {
  const nodes = textNodes(item, isList);
  const length = nodes.reduce((sum, n) => sum + n.data.length + SEPARATOR.length, 0) - SEPARATOR.length;
  if (length > 0) wrapRanges(nodes, [[0, length]]);
};

// A list is compared item by item, so that the limit on the length applies to an item and not to the whole list.
const markList = (before: Element, after: Element): void => {
  const [ib, ia] = [liOf(before), liOf(after)];
  const units = listUnits(ib, ia);
  if (!units) return markWords(before, after);
  for (const unit of units) {
    const [b, a] = [
      unit.before === undefined ? undefined : ib[unit.before],
      unit.after === undefined ? undefined : ia[unit.after],
    ];
    if (!unit.changed) continue;
    if (b && a) {
      markWords(b, a, isList);
      const [lb, la] = [listsIn(b), listsIn(a)];
      if (lb.length === la.length) for (const [i, list] of lb.entries()) markList(list, la[i] ?? list);
    } else if (b) markWhole(b);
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
