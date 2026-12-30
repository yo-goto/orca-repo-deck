import { type Pref, type Prefs } from '../core/panel/model';
import { type MovablePane } from '../core/panel/pane-order';
import { type PaneId } from '../core/panel/panes';
import { type Tab } from '../core/panel/prefs';
import { storedWorkspaces, type PaneScroll } from '../core/panel/workspace-state';

import { h } from './dom';
import { S, dispatch, dispatchQuietly } from './state';

export const app = h('div', { id: 'app' });

/** The scroll container of a pane: `repos`, `repo` or `commit`. */
export const paneBody = (id: PaneId): HTMLElement | undefined =>
  app.querySelector<HTMLElement>(`.pane-${id} > .pane-body`) ?? undefined;

export const paneScroll = (): PaneScroll => ({
  scroll: paneBody('repo')?.scrollTop ?? 0,
  reposScroll: paneBody('repos')?.scrollTop ?? 0,
});

/** Saves the selected repo, scrolls and closed sections: Orca can drop a hidden panel at any time. */
let saveTimer: number | undefined;

export const saveView = (): void => {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    const scroll = paneScroll();
    void orca.storage.set('view', {
      ...(S.selected === undefined ? {} : { selected: S.selected }),
      ...scroll,
      closed: [...S.closed],
    });
    if (S.workspaceId === undefined) return;
    dispatchQuietly({ type: 'workspaceSaved', scroll });
    void orca.storage.set(
      'workspaces',
      storedWorkspaces(S.workspaces).map((w) => ({ ...w, closed: [...w.closed] })),
    );
  }, 250);
};

export const setPref = <K extends Exclude<Pref, 'tabOrder' | 'paneOrder' | 'graphLanesW' | 'showIgnored'>>(
  key: K,
  value: (typeof S)[K],
): void => {
  const values: Prefs = { [key]: value };
  dispatch({ type: 'pref', values });
  void orca.storage.set(key, value);
  if (key === 'tab') saveView();
};

/** The button of Explorer: once pressed, it decides over the setting. */
export const setIgnoredPref = (on: boolean): void => {
  dispatch({ type: 'pref', values: { showIgnored: on } });
  void orca.storage.set('showIgnored', on);
};

/** Saves a share of the splitter without redrawing, which would replace the bar being held or focused. */
export const setPaneShare = (key: 'reposR' | 'bookmarksR' | 'paneR', value: number): void => {
  dispatchQuietly({ type: 'pref', values: { [key]: value } });
  void orca.storage.set(key, value);
};

/** Like a share of a pane splitter: no redraw, which would replace the splitter being held or focused. */
export const setLanesWidth = (width: number): void => {
  dispatchQuietly({ type: 'pref', values: { graphLanesW: width } });
  void orca.storage.set('graphLanesW', width);
};

export const setPaneOrder = (order: readonly MovablePane[]): void => {
  dispatch({ type: 'pref', values: { paneOrder: order } });
  void orca.storage.set('paneOrder', [...order]);
};

export const setTabOrder = (order: readonly Tab[]): void => {
  dispatch({ type: 'pref', values: { tabOrder: order } });
  void orca.storage.set('tabOrder', [...order]);
};
