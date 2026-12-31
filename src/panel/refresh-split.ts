import { ALL_KEY, progressOf } from './action-progress';
import { type ActionProgress, h, iconBtn } from './dom';
import { fetchAll } from './fetch-all';
import { refreshManually } from './loaders';
import { openPopup } from './menu';
import { S, activeRepos, rootName, t } from './state';

type MenuItem = {
  readonly label: string;
  readonly title: string;
  readonly run: () => void;
};

const menuItem = ({ label, title, run }: MenuItem, close: () => void): HTMLElement =>
  h(
    'button',
    {
      class: 'menu-item',
      role: 'menuitem',
      title,
      onclick: () => {
        close();
        run();
      },
    },
    h('span', { class: 'menu-label' }, label),
  );

const openRefreshMenu = (anchor: HTMLElement): void => {
  const n = activeRepos().length;
  const { close } = openPopup({ anchor }, t('tipRefreshMenu'), [
    menuItem({ label: t('menuRefreshAll', { n }), title: t('tipRefresh'), run: () => void refreshManually() }, () =>
      close(),
    ),
    menuItem(
      { label: t('menuFetchAll', { n }), title: t('tipFetch', { root: rootName(), n }), run: () => void fetchAll() },
      () => close(),
    ),
  ]);
};

/** A running fetch shows on the refresh button too, since its menu has closed by then. */
const progress = (): ActionProgress => (S.fetching.size > 0 ? 'busy' : progressOf(ALL_KEY));

/** The refresh button runs a refresh; the arrow beside it opens the menu with refresh and fetch. */
export const refreshSplit = (): HTMLElement[] => {
  const arrow = iconBtn({ icon: 'chevronDown', title: t('tipRefreshMenu'), onclick: () => openRefreshMenu(arrow) });
  arrow.classList.add('split-arrow');
  arrow.setAttribute('aria-haspopup', 'menu');
  return [
    iconBtn({ icon: 'refresh', title: t('tipRefresh'), onclick: () => void refreshManually(), progress: progress() }),
    arrow,
  ];
};
