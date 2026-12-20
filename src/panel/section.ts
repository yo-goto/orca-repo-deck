import { type Child, h } from './dom';
import { saveView } from './persist';
import { S, dispatchQuietly } from './state';

export type Section = {
  readonly key: string;
  readonly title: Child;
  readonly content: Node | (() => Node);
  readonly openByDefault?: boolean;
  readonly count?: number | undefined;
  /** Tooltip saying what `count` counts. */
  readonly countTitle?: string | undefined;
  readonly extra?: Child[] | undefined;
};

/** Collapsible section; `S.closed` remembers the user's choices from one render to the next. */
export const section = ({
  key,
  title,
  content,
  openByDefault = true,
  count,
  countTitle,
  extra = [],
}: Section): HTMLElement => {
  const toggled = S.closed.has(key);
  const d = h(
    'details',
    { open: openByDefault !== toggled, 'data-fold': key },
    h(
      'summary',
      {},
      h('span', { class: 'stitle' }, title),
      ...extra,
      count !== undefined && h('span', { class: 'cnt', title: countTitle }, String(count)),
    ),
  );
  const fill = (): void => {
    if (d.open && d.childNodes.length === 1) d.append(typeof content === 'function' ? content() : content);
  };
  fill();
  d.addEventListener('toggle', () => {
    fill();
    dispatchQuietly({ type: 'section', key, closed: d.open !== openByDefault });
    saveView();
  });
  return d;
};

export const folderDisclosure = (s: Section): HTMLElement => {
  const d = section(s);
  d.classList.add('dir');
  return d;
};
