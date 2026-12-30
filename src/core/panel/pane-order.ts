/** Panes the user can move. The commit pane is not one: it always sits right below the repo pane. */
export const MOVABLE_PANES = ['repos', 'bookmarks', 'repo'] as const;
export type MovablePane = (typeof MOVABLE_PANES)[number];

export const isMovablePane = (id: string): id is MovablePane => MOVABLE_PANES.some((pane) => pane === id);

export const DEFAULT_PANE_ORDER: readonly MovablePane[] = MOVABLE_PANES;

/** Keeps the known ids once each, in saved order, and appends the missing ones. */
export const parsePaneOrder = (raw: unknown): readonly MovablePane[] => {
  const saved = Array.isArray(raw) ? raw : [];
  const known = saved.filter((id): id is MovablePane => MOVABLE_PANES.some((pane) => pane === id));
  return [...new Set([...known, ...MOVABLE_PANES])];
};

export const isDefaultPaneOrder = (order: readonly MovablePane[]): boolean =>
  order.length === DEFAULT_PANE_ORDER.length && order.every((id, i) => id === DEFAULT_PANE_ORDER[i]);

export const movePane = (
  order: readonly MovablePane[],
  pane: MovablePane,
  target: MovablePane,
): readonly MovablePane[] => {
  const from = order.indexOf(pane);
  const to = order.indexOf(target);
  if (from < 0 || to < 0 || from === to) return order;
  const remaining = order.filter((id) => id !== pane);
  return [...remaining.slice(0, to), pane, ...remaining.slice(to)];
};

export const paneDropSide = (
  order: readonly MovablePane[],
  pane: MovablePane,
  target: MovablePane,
): 'before' | 'after' | undefined => {
  const from = order.indexOf(pane);
  const to = order.indexOf(target);
  if (from < 0 || to < 0 || from === to) return undefined;
  return from < to ? 'after' : 'before';
};

export const shiftPane = (
  order: readonly MovablePane[],
  pane: MovablePane,
  direction: 'up' | 'down',
): readonly MovablePane[] => {
  const neighbour = order[order.indexOf(pane) + (direction === 'up' ? -1 : 1)];
  return neighbour === undefined ? order : movePane(order, pane, neighbour);
};
