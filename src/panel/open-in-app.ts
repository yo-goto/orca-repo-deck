import type { RepoStatus } from '../protocol/protocol';

import { h } from './dom';
import type { Popup } from './menu';
import { call } from './rpc';
import { dispatch, t } from './state';

// Above this, the apps move behind one item so that the menu stays short.
const MAX_INLINE = 4;

const openWith = async (repo: RepoStatus, name: string): Promise<void> => {
  const label = t('openInApp', { name });
  const r = await call('app.open', { path: repo.path, name }, { label });
  if (r && !r.ok) dispatch({ type: 'notice', notice: `${label}: ${r.error}` });
};

/** Adds the apps offered for the repository at the top of its Repository actions menu. */
export const addOpenInApps = async (repo: RepoStatus, popup: Popup): Promise<void> => {
  const r = await call('app.list', { path: repo.path }, { label: t('repoActions') });
  if (!r || r.apps.length === 0 || !popup.menu.isConnected) return;
  const item = (label: string, onclick: () => void): HTMLElement =>
    h('button', { class: 'menu-item', role: 'menuitem', onclick }, label);
  const choose = (name: string): void => {
    popup.close();
    void openWith(repo, name);
  };
  const appButtons = r.apps.map(({ name }) => item(t('openInApp', { name }), () => choose(name)));
  const items =
    appButtons.length <= MAX_INLINE
      ? appButtons
      : [
          item(t('openInMore'), () => {
            popup.menu.replaceChildren(...r.apps.map(({ name }) => item(name, () => choose(name))));
            popup.reposition();
            popup.menu.querySelector('button')?.focus();
          }),
        ];
  popup.menu.prepend(...items);
  popup.reposition();
};
