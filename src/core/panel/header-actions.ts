export type FitButton<K extends string> = {
  readonly key: K;
  readonly width: number;
  /** A lower rank folds into the overflow first. */
  readonly foldRank: number;
  /** A folded item that needs attention puts a dot on the overflow button. */
  readonly attention: boolean;
};

type FitInput<K extends string> = {
  readonly available: number;
  /** Width of what never folds. */
  readonly fixed: number;
  readonly overflowWidth: number;
  /** Only the items that exist, in display order. */
  readonly items: readonly FitButton<K>[];
};

type Fit<K extends string> = {
  readonly visible: readonly K[];
  readonly folded: readonly K[];
  readonly overflowDot: boolean;
};

const widthOf = <K extends string>(items: readonly FitButton<K>[]): number =>
  items.reduce((sum, item) => sum + item.width, 0);

/** Folds buttons into the overflow, lowest rank first, until the rest fits. The overflow button takes room only while something is folded. */
export const fitActions = <K extends string>({ available, fixed, overflowWidth, items }: FitInput<K>): Fit<K> => {
  const foldOrder = [...items].sort((a, b) => a.foldRank - b.foldRank);
  const fits = (foldedCount: number): boolean =>
    fixed + (foldedCount > 0 ? overflowWidth : 0) + widthOf(foldOrder.slice(foldedCount)) <= available;
  const foldedCount = Array.from({ length: items.length + 1 }, (_, n) => n).find(fits) ?? items.length;
  const foldedButtons = foldOrder.slice(0, foldedCount);
  const isFolded = (item: FitButton<K>): boolean => foldedButtons.includes(item);
  return {
    visible: items.filter((item) => !isFolded(item)).map((item) => item.key),
    folded: items.filter(isFolded).map((item) => item.key),
    overflowDot: foldedButtons.some((item) => item.attention),
  };
};
