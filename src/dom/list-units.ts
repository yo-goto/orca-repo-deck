import { pairByKey, type Block } from '../core/diff/blocks';
import type { Unit } from '../core/diff/fold-runs';

import { liKeyOf } from './li-key';

// The items of two versions of a list, put side by side: shared by the folds, the word marks and the merged drawing of an edited list.

export const liOf = (list: Element): readonly HTMLLIElement[] =>
  Array.from(list.children).filter((child): child is HTMLLIElement => child instanceof HTMLLIElement);

export const listsIn = (item: Element): readonly Element[] =>
  Array.from(item.children).filter((child) => child.localName === 'ul' || child.localName === 'ol');

const isList = (node: Node): boolean => node instanceof Element && (node.localName === 'ul' || node.localName === 'ol');

// What the item says apart from its nested lists.
const ownText = (item: Element): string =>
  Array.from(item.childNodes)
    .filter((node) => !isList(node))
    .map((node) => node.textContent)
    .join('')
    .trim();

/** Whether two items show the same apart from the lists nested in them. */
export const sameOwn = (before: Element, after: Element): boolean =>
  (liKeyOf(before)?.own ?? ownText(before)) === (liKeyOf(after)?.own ?? ownText(after));

type LiBlock = Block & {
  readonly index: number;
};

// Its own text alone tells how alike two items are, so that a long nested list added to a short item does not part them.
const blockOf = (item: Element, index: number): LiBlock => ({
  index,
  line: index + 1,
  kind: 'list_item',
  source: ownText(item),
  key: liKeyOf(item)?.key ?? item.textContent.trim(),
});

/** The items of the two lists in one list of places; `undefined` when they are too many to compare. */
export const listUnits = (
  before: readonly HTMLLIElement[],
  after: readonly HTMLLIElement[],
): readonly Unit[] | undefined =>
  pairByKey({ before: before.map(blockOf), after: after.map(blockOf) })?.map((row) => ({
    before: row.type === 'added' ? undefined : row.before.index,
    after: row.type === 'removed' ? undefined : row.after.index,
    changed: row.type !== 'same',
  }));
