import { addFoldTools, foldUnits, type Folder, type SideView } from './fold-units';
import { liOf, listsIn, listUnits } from './list-units';

// Folds the unchanged items of a long list of an edited block, on both sides together; a nested list folds on its own.

// An item that is hidden does not count in the numbering, so an ordered list says its numbers.
const numbered = (list: Element, items: readonly HTMLLIElement[]): void => {
  if (!(list instanceof HTMLOListElement)) return;
  for (const [i, item] of items.entries()) item.setAttribute('value', String(list.start + i));
};

const viewOf = (items: readonly HTMLLIElement[]): SideView => ({
  items: items.map((item) => [item]),
  makeBar: () => {
    const bar = document.createElement('li');
    return { elements: [bar], host: bar };
  },
});

const foldersOf = (before: Element, after: Element): readonly Folder[] => {
  const [ib, ia] = [liOf(before), liOf(after)];
  const units = listUnits(ib, ia);
  if (!units) return [];
  numbered(before, ib);
  numbered(after, ia);
  const own = foldUnits({ units, sides: { before: viewOf(ib), after: viewOf(ia) } });
  // The items that stand for one another and differ may differ inside a nested list.
  const nested = units.flatMap((unit) => {
    const [b, a] = [
      unit.before === undefined ? undefined : ib[unit.before],
      unit.after === undefined ? undefined : ia[unit.after],
    ];
    if (!unit.changed || !b || !a) return [];
    const [lb, la] = [listsIn(b), listsIn(a)];
    return lb.length === la.length ? lb.flatMap((list, i) => foldersOf(list, la[i] ?? list)) : [];
  });
  return [...(own ? [own] : []), ...nested];
};

/**
 * Folds the unchanged items of the lists of an edited block, keeping the items around the changes.
 * Does nothing for a list that is short or has nothing to fold.
 */
export const foldList = (before: Element, after: Element): void => {
  const [lb, la] = [before.querySelector('ul, ol'), after.querySelector('ul, ol')];
  if (lb && la) addFoldTools([before, after], foldersOf(lb, la));
};
