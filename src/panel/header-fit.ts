import { fitActions, type FitButton } from '../core/panel/header-actions';

const GAP = 4;
/** What the toggle keeps at least, before buttons fold: the chevron and the whole of `Repositories`. */
const TITLE_MIN = 104;
const OVERFLOW_WIDTH = 22 + GAP;

export const FOLD_KEYS = ['search', 'skipped', 'hidden', 'view'] as const;
export type FoldKey = (typeof FOLD_KEYS)[number];

// A lower rank folds first: the hidden counter, the skipped counter, the View menu, the search.
const RANK: Readonly<Record<FoldKey, number>> = { hidden: 0, skipped: 1, view: 2, search: 3 };
const NEEDS_ATTENTION: Readonly<Record<FoldKey, boolean>> = {
  search: false,
  skipped: true,
  hidden: false,
  view: false,
};

const foldKeyOf = (el: HTMLElement): FoldKey | undefined => FOLD_KEYS.find((key) => key === el.dataset.fold);

const widthOf = (el: HTMLElement): number => el.offsetWidth + GAP;

type CountText = { readonly node: HTMLElement; readonly full: string; readonly short: string };

const countOf = (head: HTMLElement): CountText | undefined => {
  const node = head.querySelector<HTMLElement>('.pane-toggle .cnt') ?? undefined;
  const short = node?.dataset.short;
  const full = node?.dataset.full;
  return node === undefined || short === undefined || full === undefined ? undefined : { node, full, short };
};

const paddingRight = (head: HTMLElement): number => Number.parseFloat(getComputedStyle(head).paddingRight) || 0;

/** Shows what fits of the header: the count shrinks first, then the buttons fold into the … button, lowest rank first. */
export const fitPaneHead = (head: HTMLElement): void => {
  const more = head.querySelector<HTMLElement>('.overflow-btn');
  const foldable = [...head.querySelectorAll<HTMLElement>('[data-fold]')];
  const count = countOf(head);
  for (const el of foldable) el.hidden = false;
  if (count !== undefined) {
    count.node.textContent = count.full;
    count.node.removeAttribute('title');
  }
  if (more) more.hidden = true;
  // Not laid out, such as inside a closed pane: the observer calls again once it is.
  if (head.clientWidth === 0 || !more) return;

  const fullWidth = count === undefined ? 0 : count.node.offsetWidth;
  const countSavings = (() => {
    if (count === undefined) return 0;
    count.node.textContent = count.short;
    const saved = fullWidth - count.node.offsetWidth;
    count.node.textContent = count.full;
    return Math.max(0, saved);
  })();
  const fixedChildren = [...head.children].filter(
    (el): el is HTMLElement => el instanceof HTMLElement && el !== more && !el.matches('[data-fold], .pane-toggle'),
  );
  const fixed = fixedChildren.reduce((sum, el) => sum + widthOf(el), 0) + TITLE_MIN + fullWidth + GAP;
  const buttons = foldable.flatMap((el): FitButton<FoldKey>[] => {
    const key = foldKeyOf(el);
    return key === undefined ? [] : [{ key, width: widthOf(el), foldRank: RANK[key], attention: NEEDS_ATTENTION[key] }];
  });
  const fit = fitActions({
    available: head.clientWidth - paddingRight(head),
    fixed,
    countSavings,
    overflowWidth: OVERFLOW_WIDTH,
    buttons,
  });
  for (const el of foldable) {
    const key = foldKeyOf(el);
    el.hidden = key !== undefined && fit.folded.includes(key);
  }
  more.hidden = fit.folded.length === 0;
  more.classList.toggle('has-dot', fit.overflowDot);
  if (count !== undefined && fit.countShort) {
    count.node.textContent = count.short;
    count.node.title = count.full;
  }
};

/** The keys of the buttons folded right now, in the order the header shows them. */
export const foldedKeys = (head: Element): FoldKey[] =>
  [...head.querySelectorAll<HTMLElement>('[data-fold][hidden]')].flatMap((el) => {
    const key = foldKeyOf(el);
    return key === undefined ? [] : [key];
  });

const watched = new WeakSet<Element>();
let observer: ResizeObserver | undefined;

/** Fits the header now and whenever its width changes. */
export const watchPaneHead = (head: HTMLElement): void => {
  if (watched.has(head)) return;
  watched.add(head);
  observer ??= new ResizeObserver((entries) => {
    for (const entry of entries) {
      if (entry.target instanceof HTMLElement && entry.target.isConnected) fitPaneHead(entry.target);
      else observer?.unobserve(entry.target);
    }
  });
  observer.observe(head);
};
