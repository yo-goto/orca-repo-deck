import type { MarkdownIt } from '../../vendor/markdown.js';

import { blockKey } from './block-key';

// What each drawn list item shows, from its tokens like the key of a block. The text of the drawing would not do:
// it lacks the target of a link and the state of a checkbox.

export type LiKey = {
  readonly key: string;
  /** The key of the item without the lists nested in it. */
  readonly own: string;
};

type LiToken = Parameters<typeof blockKey>[0][number] &
  Pick<ReturnType<ReturnType<typeof MarkdownIt>['parse']>[number], 'level'>;

const LIST = /^(bullet|ordered)_list_(open|close)$/;

/** The keys of the items in `tokens`, nested ones too, in the order they are drawn. `imagesOf` names the images some tokens show. */
export const liKeys = <T extends LiToken>(
  tokens: readonly T[],
  imagesOf: (tokens: readonly T[]) => string,
): readonly LiKey[] => {
  const keyOf = (part: readonly T[]): string => JSON.stringify([blockKey(part), imagesOf(part)]);
  return tokens.flatMap((open, start) => {
    if (open.type !== 'list_item_open') return [];
    const length = tokens.slice(start).findIndex((t) => t.type === 'list_item_close' && t.level === open.level);
    const inside = tokens.slice(start + 1, start + length);
    const bounds = inside.flatMap((t, i) => (t.level === open.level + 1 && LIST.test(t.type) ? [i] : []));
    const nested = (i: number): boolean =>
      bounds.some((from, n) => n % 2 === 0 && i >= from && i <= (bounds[n + 1] ?? i));
    return [{ key: keyOf(inside), own: keyOf(inside.filter((_, i) => !nested(i))) }];
  });
};

const drawn = new WeakMap<Element, LiKey>();

/** Ties the keys to the items of a drawing, so that marks and folds added to it later do not change them. */
export const keepLiKeys = (drawing: DocumentFragment, keys: readonly LiKey[]): void => {
  for (const [i, item] of Array.from(drawing.querySelectorAll('li')).entries()) {
    const key = keys[i];
    if (key) drawn.set(item, key);
  }
};

export const liKeyOf = (item: Element): LiKey | undefined => drawn.get(item);
