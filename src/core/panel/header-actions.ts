export type FitButton<K extends string> = {
  readonly key: K;
  readonly width: number;
  /** A lower rank folds into the overflow first. */
  readonly foldRank: number;
  /** A folded button that needs attention puts a dot on the overflow button. */
  readonly attention: boolean;
};

type FitInput<K extends string> = {
  readonly available: number;
  /** Width of what never folds, with the count in its full form. */
  readonly fixed: number;
  /** Width the short form of the count gives back; `0` when it has none. */
  readonly countSavings: number;
  readonly overflowWidth: number;
  /** Only the buttons that exist, in display order. */
  readonly buttons: readonly FitButton<K>[];
};

type Fit<K extends string> = {
  readonly visible: readonly K[];
  readonly folded: readonly K[];
  readonly countShort: boolean;
  readonly overflowDot: boolean;
};

type Step = { readonly countShort: boolean; readonly foldedCount: number };

const widthOf = <K extends string>(buttons: readonly FitButton<K>[]): number =>
  buttons.reduce((sum, button) => sum + button.width, 0);

/**
 * Makes the header fit: the count takes its short form first, then buttons fold into the overflow, lowest rank first, until the rest fits.
 * The overflow button takes room only while something is folded.
 */
export const fitActions = <K extends string>({
  available,
  fixed,
  countSavings,
  overflowWidth,
  buttons,
}: FitInput<K>): Fit<K> => {
  const foldOrder = [...buttons].sort((a, b) => a.foldRank - b.foldRank);
  const widthAt = ({ countShort, foldedCount }: Step): number =>
    fixed -
    (countShort ? countSavings : 0) +
    (foldedCount > 0 ? overflowWidth : 0) +
    widthOf(foldOrder.slice(foldedCount));
  const shrinks = countSavings > 0;
  const steps: readonly Step[] = [
    { countShort: false, foldedCount: 0 },
    { countShort: shrinks, foldedCount: 0 },
    ...Array.from({ length: buttons.length }, (_, n) => ({ countShort: shrinks, foldedCount: n + 1 })),
  ];
  const last: Step = { countShort: shrinks, foldedCount: buttons.length };
  const chosen = steps.find((step) => widthAt(step) <= available) ?? last;
  const foldedButtons = foldOrder.slice(0, chosen.foldedCount);
  const isFolded = (button: FitButton<K>): boolean => foldedButtons.includes(button);
  return {
    visible: buttons.filter((button) => !isFolded(button)).map((button) => button.key),
    folded: buttons.filter(isFolded).map((button) => button.key),
    countShort: chosen.countShort,
    overflowDot: foldedButtons.some((button) => button.attention),
  };
};
