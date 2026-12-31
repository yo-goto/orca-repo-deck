import { MAX_MERGE_LENGTH, alignUnits, type Unit } from '../core/diff/fold-runs';
import { changedStrings } from '../core/diff/words';

import { liOf, listsIn, textOf } from './fold-list';
import { addFoldTools, foldUnits, type Bar, type Folder } from './fold-units';

// The Unified layout of an edited table or list: one drawing in which what is unchanged shows once and
// a changed row or item shows as the old one and the new one in turn. The two drawings stay for Split.

export const MERGED_CSS = `
.md-merged { display:none }
.md-doc.stacked .md-row.has-merge .md-block:not(.md-merged) { display:none }
.md-doc.stacked .md-row.has-merge .md-merged { display:block }
.md-merged [data-merge=del] { background:var(--diff-del-bg) }
.md-merged [data-merge=add] { background:var(--diff-add-bg) }
.md-merged td { position:relative }
.md-merged tr[data-merge] > :first-child::before, .md-merged tr[data-merge] > :last-child::after { content:''; position:absolute; top:-1px; bottom:-1px }
.md-merged tr[data-merge] > :first-child::before { right:100%; width:9px }
.md-merged tr[data-merge] > :last-child::after { left:100%; width:2000px }
.md-merged tr[data-merge=del] > :first-child::before { background:var(--diff-del-bg); box-shadow:inset 3px 0 0 var(--diff-del) }
.md-merged tr[data-merge=add] > :first-child::before { background:var(--diff-add-bg); box-shadow:inset 3px 0 0 var(--diff-add) }
.md-merged tr[data-merge=del] > :last-child::after { background:var(--diff-del-bg) }
.md-merged tr[data-merge=add] > :last-child::after { background:var(--diff-add-bg) }
.md-merged li { --md-indent:40px }
.md-merged li li { --md-indent:80px }
.md-merged li li li { --md-indent:120px }
.md-merged li li li li { --md-indent:160px }
.md-merged li[data-merge=del], .md-merged li[data-merge=add] { margin-left:calc(-1 * var(--md-indent) - 8px); padding-left:calc(var(--md-indent) + 8px) }
.md-merged li[data-merge=del] { box-shadow:inset 3px 0 0 var(--diff-del) }
.md-merged li[data-merge=add] { box-shadow:inset 3px 0 0 var(--diff-add) }
.md-merged [data-merge=add] .md-word { background:var(--diff-add-mark) }
.md-merged [data-merge=add] .md-cell-changed { background:var(--diff-add-cell) }
.md-merged [data-merge=add] .md-leaf-changed { background:var(--diff-add-mark); box-shadow:0 0 0 .2em var(--diff-add-mark) }
`;

type MergeKind = 'same' | 'del' | 'add';

type Merged = {
  readonly el: Element;
  readonly folders: readonly Folder[];
  /** Whether anything in it differs between the versions. */
  readonly changed: boolean;
};

/** What a unit shows in the merged drawing, in order: the unit itself, or the old one and the new one of a changed unit. */
type Place = {
  readonly els: readonly HTMLElement[];
  /** The folds of the lists nested in it. */
  readonly nested: readonly Folder[];
};

const copy = (el: Element, merge: MergeKind): HTMLElement | undefined => {
  const clone = el.cloneNode(true);
  if (!(clone instanceof HTMLElement)) return undefined;
  clone.setAttribute('data-merge', merge);
  return clone;
};

type Source = {
  readonly el: Element;
  readonly merge: MergeKind;
  readonly index: number | undefined;
};

// A changed unit shows the old and the new; an unchanged one, the same on both sides, once.
const sourcesOf = (
  unit: Unit,
  { before, after }: Readonly<Record<'before' | 'after', readonly Element[]>>,
): readonly Source[] => {
  const b = unit.before === undefined ? undefined : before[unit.before];
  const a = unit.after === undefined ? undefined : after[unit.after];
  if (!unit.changed) {
    const el = a ?? b;
    return el ? [{ el, merge: 'same', index: unit.after }] : [];
  }
  return [
    ...(b ? [{ el: b, merge: 'del' as const, index: unit.before }] : []),
    ...(a ? [{ el: a, merge: 'add' as const, index: unit.after }] : []),
  ];
};

// The merged places are the places of the after side, to the folds; the before side has none.
const fold = (units: readonly Unit[], places: readonly Place[], makeBar: () => Bar): Folder | undefined =>
  foldUnits({
    units: units.map((unit, i) => ({ before: undefined, after: i, changed: unit.changed })),
    sides: {
      before: { items: [], makeBar },
      after: { items: places.flatMap((place) => place.els.at(-1) ?? []), makeBar },
    },
  });

type Pair = {
  readonly before: Element;
  readonly after: Element;
  readonly fold: boolean;
};

const bodyRows = (el: Element): readonly HTMLTableRowElement[] =>
  Array.from(el.querySelectorAll('tr')).filter((row) => row.closest('thead') === null);

const hasChange = (row: Element): boolean => row.querySelector('.md-cell-changed') !== null;

const columnsOf = (table: Element): number | undefined => table.querySelector('tr')?.children.length;

const mergeTable = ({ before, after, fold: folding }: Pair): Merged | undefined => {
  const [tb, ta] = [before.querySelector('table'), after.querySelector('table')];
  if (!tb || !ta || columnsOf(tb) !== columnsOf(ta)) return undefined;
  // The header shows once, so a header that changed has no place in the merge.
  if (tb.querySelector('thead .md-cell-changed') || ta.querySelector('thead .md-cell-changed')) return undefined;
  const [rb, ra] = [bodyRows(tb), bodyRows(ta)];
  const units = alignUnits({
    before: { count: rb.length, changed: rb.flatMap((r, i) => (hasChange(r) ? [i] : [])) },
    after: { count: ra.length, changed: ra.flatMap((r, i) => (hasChange(r) ? [i] : [])) },
  });
  // The rows are copied once, below; the rest of the table (header, column groups) is copied as it is.
  const table = ta.cloneNode(false);
  const tbody = document.createElement('tbody');
  if (!units || !units.some((unit) => unit.changed) || !(table instanceof Element)) return undefined;
  table.append(
    ...Array.from(ta.children).map((child) => (child.localName === 'tbody' ? tbody : child.cloneNode(true))),
  );
  if (!table.contains(tbody)) return undefined;
  const places = units.map((unit): Place => ({
    els: sourcesOf(unit, { before: rb, after: ra }).flatMap(({ el, merge }) => copy(el, merge) ?? []),
    nested: [],
  }));
  if (places.some((place) => place.els.length === 0)) return undefined;
  tbody.replaceChildren(...places.flatMap((place) => place.els));
  const columns = columnsOf(table) ?? 1;
  const folder = folding
    ? fold(units, places, () => {
        const bar = document.createElement('tr');
        const host = bar.insertCell();
        host.colSpan = columns;
        return { bar, host };
      })
    : undefined;
  return { el: table, folders: folder ? [folder] : [], changed: true };
};

const isList = (node: Node): node is Element =>
  node instanceof Element && (node.localName === 'ul' || node.localName === 'ol');

// What the item says apart from its nested lists.
const ownText = (item: Element): string =>
  Array.from(item.childNodes)
    .filter((node) => !isList(node))
    .map((node) => node.textContent)
    .join('')
    .trim();

type NestedMerge = {
  readonly li: HTMLElement;
  readonly folders: readonly Folder[];
};

// A changed item whose own text did not change and whose nested lists can be merged shows once, with those lists merged.
const mergedUnit = (b: Element, a: Element, folding: boolean): NestedMerge | undefined => {
  if (ownText(b) !== ownText(a)) return undefined;
  const [lb, la] = [listsIn(b), listsIn(a)];
  if (lb.length === 0 || lb.length !== la.length) return undefined;
  const nested = lb.map((list, i) => mergeLists({ before: list, after: la[i] ?? list, fold: folding }));
  const merged = nested.flatMap((n) => n ?? []);
  const shell = a.cloneNode(false);
  if (merged.length !== nested.length || !(shell instanceof HTMLElement)) return undefined;
  shell.setAttribute('data-merge', 'same');
  shell.append(
    ...Array.from(a.childNodes).map((node) => {
      const at = la.findIndex((list) => list === node);
      return (at < 0 ? undefined : merged[at]?.el) ?? node.cloneNode(true);
    }),
  );
  return { li: shell, folders: merged.flatMap((n) => n.folders) };
};

const mergeLists = ({ before, after, fold: folding }: Pair): Merged | undefined => {
  const [ib, ia] = [liOf(before), liOf(after)];
  const marks = changedStrings(ib.map(textOf), ia.map(textOf));
  const units = marks
    ? alignUnits({
        before: { count: ib.length, changed: marks.before },
        after: { count: ia.length, changed: marks.after },
      })
    : undefined;
  const shell = after.cloneNode(false);
  if (!units || !(shell instanceof Element)) return undefined;
  const start = after instanceof HTMLOListElement ? after.start : undefined;
  const numbered = (li: HTMLElement, index: number | undefined): HTMLElement => {
    if (start !== undefined && index !== undefined) li.setAttribute('value', String(start + index));
    return li;
  };
  const places = units.map((unit): Place => {
    const [b, a] = [
      unit.before === undefined ? undefined : ib[unit.before],
      unit.after === undefined ? undefined : ia[unit.after],
    ];
    const own = unit.changed && b && a ? mergedUnit(b, a, folding) : undefined;
    if (own) return { els: [numbered(own.li, unit.after)], nested: own.folders };
    return {
      els: sourcesOf(unit, { before: ib, after: ia }).flatMap(({ el, merge, index }) => {
        const li = copy(el, merge);
        return li ? [numbered(li, index)] : [];
      }),
      nested: [],
    };
  });
  if (places.some((place) => place.els.length === 0)) return undefined;
  shell.append(...places.flatMap((place) => place.els));
  const folder = folding
    ? fold(units, places, () => {
        const bar = document.createElement('li');
        return { bar, host: bar };
      })
    : undefined;
  const nested = places.flatMap((place) => place.nested);
  const changed = units.some((unit) => unit.changed);
  return { el: shell, folders: [...(folder ? [folder] : []), ...nested], changed };
};

const mergeList = (pair: Pair): Merged | undefined => {
  const [lb, la] = [pair.before.querySelector('ul, ol'), pair.after.querySelector('ul, ol')];
  const merged = lb && la ? mergeLists({ ...pair, before: lb, after: la }) : undefined;
  return merged?.changed === true ? merged : undefined;
};

export type MergeInput = Pair & {
  readonly kind: string;
};

const tooLong = ({ before, after }: Pair): boolean =>
  before.textContent.length > MAX_MERGE_LENGTH || after.textContent.length > MAX_MERGE_LENGTH;

const mergedOf = ({ kind, ...pair }: MergeInput): Merged | undefined => {
  if (tooLong(pair)) return undefined;
  switch (kind) {
    case 'table':
      return mergeTable(pair);
    case 'bullet_list':
    case 'ordered_list':
      return mergeList(pair);
    default:
      return undefined;
  }
};

/**
 * The Unified drawing of an edited table or list, whose two sides are already marked; `undefined` for another kind of block,
 * or when the two sides cannot be put on one list of places. Call it before the folds of the sides change them.
 */
export const mergeBlock = (input: MergeInput): HTMLElement | undefined => {
  const merged = mergedOf(input);
  if (!merged) return undefined;
  const cell = document.createElement('div');
  cell.className = 'md-block md-merged';
  cell.append(merged.el);
  addFoldTools([cell], merged.folders);
  return cell;
};
