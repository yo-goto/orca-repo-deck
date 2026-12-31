import type { MountedPanel } from './panel-harness';

const viewButton = (scope: ParentNode): Element | null => scope.querySelector('button[aria-label="View"]');
const items = (panel: MountedPanel): Element[] => [
  ...panel.document.querySelectorAll('.menu-item[role="menuitemcheckbox"]'),
];
const itemNamed = (panel: MountedPanel, label: string): Element | undefined =>
  items(panel).find((el) => el.textContent?.includes(label) === true);
const closeMenu = (panel: MountedPanel): void => {
  panel.document.dispatchEvent(new panel.document.defaultView!.KeyboardEvent('keydown', { key: 'Escape' }));
};

/** Switches `label` in the View menu of the list toolbar inside `scope`. */
export const switchView = async (panel: MountedPanel, scope: ParentNode, label: string): Promise<void> => {
  await panel.click(viewButton(scope));
  await panel.click(itemNamed(panel, label) ?? null);
};

/** Whether `label` is checked in the View menu of the list toolbar inside `scope`. */
export const viewChecked = async (panel: MountedPanel, scope: ParentNode, label: string): Promise<boolean> => {
  await panel.click(viewButton(scope));
  const checked = itemNamed(panel, label)?.getAttribute('aria-checked') === 'true';
  closeMenu(panel);
  return checked;
};

/** Brings `label` in the View menu to `on`, switching it only when it is not already. */
export const setView = async (panel: MountedPanel, scope: ParentNode, label: string, on: boolean): Promise<void> => {
  if ((await viewChecked(panel, scope, label)) !== on) await switchView(panel, scope, label);
};

/** Draws the files of the Details as a tree (`on`) or as a flat list. */
export const setTree = (panel: MountedPanel, on: boolean, scope = '.pane-repo'): Promise<void> =>
  setView(panel, panel.document.querySelector(scope)!, 'Tree by folder', on);
