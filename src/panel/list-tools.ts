import { type Key } from '../core/i18n/i18n';
import { SORT_KEYS, type ListTab, type QueryTab, type SearchTab, type SortKey } from '../core/panel/listquery';

import { type Child, h, iconBtn, muted, svgIcon } from './dom';
import { searchContents } from './loaders';
import { openPopup } from './menu';
import { setPref } from './persist';
import { t, S, dispatch, dispatchQuietly, renderNow } from './state';

const LABEL: Record<SortKey, Key> = { path: 'sortPath', name: 'sortName', ext: 'sortExt', status: 'sortStatus' };

export type SearchTools = {
  readonly id: string;
  readonly query: string;
  /** `composing` while a Japanese conversion is open: redrawing then would end it. */
  readonly onQuery: (text: string, composing: boolean) => void;
  readonly sort: SortKey;
  readonly onSort: (key: SortKey) => void;
  /** For a list whose box can also search the contents of the files. */
  readonly contents?: { readonly on: boolean; readonly toggle: () => void; readonly search: () => void };
};

const sortSelect = (current: SortKey, onSort: SearchTools['onSort']): HTMLElement => {
  const select: HTMLSelectElement = h(
    'select',
    {
      class: 'btn',
      title: t('sortBy'),
      'aria-label': t('sortBy'),
      onchange: () => {
        const key = SORT_KEYS.find((k) => k === select.value);
        if (key) onSort(key);
      },
    },
    ...SORT_KEYS.map((k) => h('option', { value: k, selected: current === k }, t(LABEL[k]))),
  );
  const icon = svgIcon('sort', 'sort-icon');
  icon.setAttribute('aria-hidden', 'true');
  return h('span', { class: 'select sort-control' }, select, icon);
};

const contentsToggle = (id: string, contents: NonNullable<SearchTools['contents']>): HTMLElement =>
  iconBtn({
    icon: 'fileText',
    title: t('tipContentSearch'),
    active: contents.on,
    onclick: () => {
      contents.toggle();
      document.getElementById(id)?.focus();
    },
  });

export type ViewSwitch = {
  readonly label: string;
  readonly checked: boolean;
  /** Whether it differs from what a panel that was never touched shows: the button then carries a dot. */
  readonly changed: boolean;
  readonly toggle: () => void;
};

export const menuItem = (sw: ViewSwitch, close: () => void): HTMLElement =>
  h(
    'button',
    {
      class: 'menu-item',
      role: 'menuitemcheckbox',
      'aria-checked': String(sw.checked),
      onclick: () => {
        close();
        sw.toggle();
      },
    },
    h('span', { class: 'menu-check' }, sw.checked ? '✓' : ''),
    h('span', { class: 'menu-label' }, sw.label),
  );

/**
 * The View menu of a list: the switches that narrow or widen what it shows, checked while on. `actions` follow
 * after a separator: things to do that still show their state (a bookmark), never marked as a changed view.
 */
export const viewMenu = (switches: readonly ViewSwitch[], actions: readonly ViewSwitch[] = []): HTMLElement => {
  const button = iconBtn({
    icon: 'view',
    title: t('tipView'),
    onclick: () => {
      const popup = openPopup({ anchor: button }, t('tipView'), [
        ...switches.map((sw) => menuItem(sw, () => popup.close())),
        ...(switches.length > 0 && actions.length > 0 ? [h('div', { class: 'menu-sep', role: 'separator' })] : []),
        ...actions.map((sw) => menuItem(sw, () => popup.close())),
      ]);
    },
  });
  button.setAttribute('aria-haspopup', 'menu');
  if ([...switches, ...actions].some((s) => s.changed)) button.classList.add('has-dot');
  return button;
};

export type SearchBox = {
  readonly id: string;
  readonly query: string;
  readonly label: string;
  readonly onQuery: SearchTools['onQuery'];
  /** `back` for Shift+Enter. */
  readonly onEnter?: ((back: boolean) => void) | undefined;
  /** Cmd+Enter (Ctrl+Enter), outside a Japanese conversion. */
  readonly onCommandEnter?: (() => void) | undefined;
  /** Escape on an empty box. */
  readonly onDismiss?: (() => void) | undefined;
  /** Buttons for what changes the search itself, inside the box at its end. */
  readonly modifiers?: readonly Child[] | undefined;
};

export const searchBox = ({
  id,
  query,
  label,
  onQuery,
  onEnter,
  onCommandEnter,
  onDismiss,
  modifiers = [],
}: SearchBox): HTMLElement => {
  const input = (e: Event): void => {
    if (e.target instanceof HTMLInputElement) onQuery(e.target.value, 'isComposing' in e && e.isComposing === true);
  };
  const field = h('input', {
    id,
    'data-key': id,
    class: 'search',
    type: 'search',
    value: query,
    placeholder: label,
    'aria-label': label,
    oninput: input,
    oncompositionend: input,
    onkeydown: (e: KeyboardEvent) => {
      // Enter and Escape also end a Japanese conversion: only those outside one act on the box.
      if (e.key === 'Enter' && !e.isComposing && (e.metaKey || e.ctrlKey) && onCommandEnter) {
        e.preventDefault();
        onCommandEnter();
        return;
      }
      if (e.key === 'Enter' && !e.isComposing && onEnter) {
        e.preventDefault();
        onEnter(e.shiftKey);
        return;
      }
      if (e.key !== 'Escape') return;
      if (query) {
        e.stopPropagation();
        onQuery('', false);
      } else if (onDismiss && !e.isComposing) {
        e.stopPropagation();
        onDismiss();
      }
    },
  });
  return h('div', { class: 'search-box' }, field, ...modifiers);
};

export const searchTools = (tools: SearchTools, ...extra: Child[]): HTMLElement => {
  const { id, query, onQuery, sort, onSort, contents } = tools;
  return h(
    'div',
    { class: 'hstack list-tools' },
    searchBox({
      id,
      query,
      label: contents?.on === true ? t('searchContents') : t('searchFiles'),
      onQuery,
      onEnter: contents?.on === true ? contents.search : undefined,
      modifiers: contents ? [contentsToggle(id, contents)] : [],
    }),
    sortSelect(sort, onSort),
    ...extra,
  );
};

/**
 * Redraws for new results, and shows them from the first one: with the search box stuck to the top, the
 * kept scroll position would leave the start of the new list above the pane.
 */
const redrawFromListStart = (id: string): void => {
  renderNow();
  const tools = document.getElementById(id)?.closest<HTMLElement>('.list-tools');
  const body = tools?.closest('.pane-body');
  if (!tools || !body) return;
  // While stuck the box reports the top of the pane: unstuck for a moment, it tells where it belongs.
  tools.style.position = 'static';
  const above = body.getBoundingClientRect().top - tools.getBoundingClientRect().top;
  tools.style.position = '';
  if (above > 0) body.scrollTop -= above;
};

const isSearchTab = (tab: QueryTab): tab is SearchTab => tab === 'explorer' || tab === 'bookmarks';

const tabContents = (tab: SearchTab): NonNullable<SearchTools['contents']> => {
  const on = S.searchMode[tab] === 'content';
  return {
    on,
    toggle: () => dispatch({ type: 'searchMode', tab, mode: on ? 'path' : 'content' }),
    search: () => {
      void searchContents(tab);
      redrawFromListStart(`q-${tab}`);
    },
  };
};

/** Applies the typed text to the list of `tab`; `then` runs once a Japanese conversion is over. */
const typeQuery = (tab: QueryTab, then: () => void): SearchTools['onQuery'] => {
  return (text, composing) => {
    const change = { type: 'query', tab, text } as const;
    if (composing) {
      dispatchQuietly(change);
      return;
    }
    dispatch(change);
    then();
  };
};

export const branchFilterBox = (): HTMLElement =>
  h(
    'div',
    { class: 'hstack list-tools' },
    searchBox({
      id: 'q-branches',
      query: S.query.branches,
      label: t('filterBranches'),
      onQuery: typeQuery('branches', () => redrawFromListStart('q-branches')),
    }),
  );

export type GraphSearchBox = {
  readonly count: string;
  /** Whether there is a match to go to. */
  readonly found: boolean;
  /** Whether only the matching commits are shown. */
  readonly filter: boolean;
  readonly onFilter: () => void;
  readonly onChange: () => void;
  readonly onStep: (back: boolean) => void;
  /** Escape on an empty box. */
  readonly onDismiss: () => void;
};

const filterButton = (on: boolean, onclick: () => void): HTMLElement => {
  const button = iconBtn({ icon: 'filter', title: t('tipGraphFilter'), onclick, active: on });
  button.classList.add('gfilter');
  if (S.query.graph.trim() === '') button.setAttribute('disabled', '');
  return button;
};

export const graphSearchBox = ({
  count,
  found,
  filter,
  onFilter,
  onChange,
  onStep,
  onDismiss,
}: GraphSearchBox): HTMLElement => {
  const step = (back: boolean): HTMLElement => {
    const button = iconBtn({
      icon: back ? 'chevronUp' : 'chevronDown',
      title: t(back ? 'tipPreviousMatch' : 'tipNextMatch'),
      onclick: () => {
        onStep(back);
      },
    });
    button.classList.add('gstep');
    if (!found) button.setAttribute('disabled', '');
    return button;
  };
  return searchBox({
    id: 'q-graph',
    query: S.query.graph,
    label: t('searchGraph'),
    onQuery: typeQuery('graph', onChange),
    onEnter: onStep,
    onCommandEnter: onFilter,
    onDismiss,
    modifiers: [
      ...(count === '' ? [] : [h('span', { class: 'muted gcount' }, count)]),
      filterButton(filter, onFilter),
      step(true),
      step(false),
    ],
  });
};

export const listTools = (tab: ListTab, ...extra: Child[]): HTMLElement =>
  searchTools(
    {
      id: `q-${tab}`,
      query: S.query[tab],
      onQuery: typeQuery(tab, () => {
        // In content mode typing does not change the list: Enter does.
        if (!isSearchTab(tab) || S.searchMode[tab] !== 'content') redrawFromListStart(`q-${tab}`);
      }),
      sort: S.sort[tab],
      onSort: (key) => {
        setPref('sort', { ...S.sort, [tab]: key });
      },
      ...(isSearchTab(tab) ? { contents: tabContents(tab) } : {}),
    },
    ...extra,
  );

export const noMatch = (tab: ListTab): HTMLElement => muted(t('noMatch', { q: S.query[tab].trim() }));

export const searchScope = (tab: QueryTab, scope: string): string => {
  const filtered =
    isSearchTab(tab) && S.searchMode[tab] === 'content' ? S.grep[tab] !== undefined : S.query[tab].trim() !== '';
  return filtered ? `${scope}?` : scope;
};
