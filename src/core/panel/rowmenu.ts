// The order of the context menu of a file or folder: open, git, other, fold, create, then what destroys.
const ROW_MENU = [
  ['open-file', 'open-other', 'diff', 'native-diff', 'previous', 'history', 'reveal', 'reveal-in-finder'],
  ['copy-path', 'copy-relative-path', 'copy-workspace-path'],
  ['stage', 'unstage', 'show-in-changes', 'show-in-details'],
  ['send-to-agent', 'bookmark'],
  ['expand-all', 'collapse-all', 'collapse-siblings'],
  ['new-file', 'new-folder'],
  ['delete', 'discard'],
] as const;

export type RowAction = (typeof ROW_MENU)[number][number];

export const ROW_ACTIONS: readonly RowAction[] = ROW_MENU.flat();

type MenuBlocks = ReadonlyArray<ReadonlyArray<RowAction>>;

/** The offered actions in menu order, one list per block; blocks with nothing offered are left out. */
export const menuBlocks = (offered: readonly RowAction[]): MenuBlocks =>
  ROW_MENU.map((block) => block.filter((action: RowAction) => offered.includes(action))).filter(
    (block) => block.length > 0,
  );
