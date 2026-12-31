import { alignUnits, type Unit } from '../core/diff/fold-runs';
import { changedStrings } from '../core/diff/words';

// The items of two versions of a list, put side by side: shared by the folds and the word marks of an edited list.

export const liOf = (list: Element): readonly HTMLLIElement[] =>
  Array.from(list.children).filter((child): child is HTMLLIElement => child instanceof HTMLLIElement);

export const listsIn = (item: Element): readonly Element[] =>
  Array.from(item.children).filter((child) => child.localName === 'ul' || child.localName === 'ol');

const textOf = (item: Element): string => item.textContent.trim();

/** The items of the two lists in one list of places; `undefined` when they cannot be told apart or are too many to compare. */
export const listUnits = (
  before: readonly HTMLLIElement[],
  after: readonly HTMLLIElement[],
): readonly Unit[] | undefined => {
  const marks = changedStrings(before.map(textOf), after.map(textOf));
  return (
    marks &&
    alignUnits({
      before: { count: before.length, changed: marks.before },
      after: { count: after.length, changed: marks.after },
    })
  );
};
