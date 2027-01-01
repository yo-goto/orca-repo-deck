import { alignUnits, type Unit } from '../core/diff/fold-runs';

import { bandRules } from './band-css';
import { liOf, listUnits, listsIn, sameOwn } from './list-units';
import { bodyRows, hasChange, tooLong } from './unified-merge';

// The change band of Split: an edited table or list has it on the changed rows or items of each drawing, not on the whole block.

export const BAND_CSS = `
.md-doc:not(.stacked) .md-row .md-block.md-banded { border-left-color:transparent; background:none }
${bandRules('.md-doc:not(.stacked) .md-banded', 'data-band')}
`;

type Side = 'del' | 'add';

type Band = {
  readonly el: Element;
  readonly side: Side;
};

type Drawings = {
  readonly before: Element;
  readonly after: Element;
};

const bandsOf = (
  unit: Unit,
  { before, after }: Readonly<Record<'before' | 'after', readonly Element[]>>,
): readonly Band[] => {
  const [b, a] = [
    unit.before === undefined ? undefined : before[unit.before],
    unit.after === undefined ? undefined : after[unit.after],
  ];
  return unit.changed
    ? [...(b ? [{ el: b, side: 'del' as const }] : []), ...(a ? [{ el: a, side: 'add' as const }] : [])]
    : [];
};

const headerBands = ({ before, after }: Drawings): readonly Band[] => {
  // A column that one side alone has changes the header, whatever it does to the rows.
  const changed = (row: Element): boolean => row.querySelector('.md-cell-changed') !== null;
  const rows = (el: Element): readonly Element[] => Array.from(el.querySelectorAll('thead tr')).filter(changed);
  return [
    ...rows(before).map((el) => ({ el, side: 'del' as const })),
    ...rows(after).map((el) => ({ el, side: 'add' as const })),
  ];
};

const tableBands = ({ before, after }: Drawings): readonly Band[] | undefined => {
  const [tb, ta] = [before.querySelector('table'), after.querySelector('table')];
  if (!tb || !ta) return undefined;
  const [rb, ra] = [bodyRows(tb), bodyRows(ta)];
  const units = alignUnits({
    before: { count: rb.length, changed: rb.flatMap((r, i) => (hasChange(r) ? [i] : [])) },
    after: { count: ra.length, changed: ra.flatMap((r, i) => (hasChange(r) ? [i] : [])) },
  });
  return (
    units && [
      ...headerBands({ before: tb, after: ta }),
      ...units.flatMap((unit) => bandsOf(unit, { before: rb, after: ra })),
    ]
  );
};

// A changed item whose own text is the same and whose nested lists pair up shows the change in those lists, not on itself.
const nestedBands = (b: Element, a: Element): readonly Band[] | undefined => {
  if (!sameOwn(b, a)) return undefined;
  const [lb, la] = [listsIn(b), listsIn(a)];
  if (lb.length === 0 || lb.length !== la.length) return undefined;
  const nested = lb.map((list, i) => listBands(list, la[i] ?? list));
  return nested.every((bands) => bands !== undefined) ? nested.flat() : undefined;
};

const listBands = (before: Element, after: Element): readonly Band[] | undefined => {
  const [ib, ia] = [liOf(before), liOf(after)];
  const units = listUnits(ib, ia);
  return units?.flatMap((unit) => {
    const [b, a] = [
      unit.before === undefined ? undefined : ib[unit.before],
      unit.after === undefined ? undefined : ia[unit.after],
    ];
    const inside = unit.changed && b && a ? nestedBands(b, a) : undefined;
    return inside && inside.length > 0 ? inside : bandsOf(unit, { before: ib, after: ia });
  });
};

const bandsOfBlock = ({ kind, before, after }: BandInput): readonly Band[] | undefined => {
  switch (kind) {
    case 'table':
      return tableBands({ before, after });
    case 'bullet_list':
    case 'ordered_list': {
      const [lb, la] = [before.querySelector('ul, ol'), after.querySelector('ul, ol')];
      return lb && la ? listBands(lb, la) : undefined;
    }
    default:
      return undefined;
  }
};

export type BandInput = Drawings & {
  readonly kind: string;
};

/**
 * Puts the change band on the changed rows or items of the two drawings of an edited table or list, and takes it off the block as a whole.
 * Does nothing for another kind of block, one too large to compare, or one without a changed row or item to mark.
 */
export const bandBlock = (input: BandInput): void => {
  const bands = tooLong(input) ? undefined : bandsOfBlock(input);
  if (!bands || bands.length === 0) return;
  for (const { el, side } of bands) el.setAttribute('data-band', side);
  input.before.classList.add('md-banded');
  input.after.classList.add('md-banded');
};
