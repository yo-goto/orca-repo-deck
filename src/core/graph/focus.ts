type Node = { readonly cx: number; readonly cy: number };

/** The visible part of the lanes column, and how far down the graph is scrolled. */
type View = { readonly width: number; readonly height: number; readonly top: number };

/** Where to scroll to show a commit's node: centered across the lanes, and moved down or up only when its row is out of view. */
export const focusScroll = (
  { cx, cy }: Node,
  { width, height, top }: View,
  rowHeight: number,
): { readonly left: number; readonly top: number } => {
  const rowTop = cy - rowHeight / 2;
  const rowBottom = cy + rowHeight / 2;
  return {
    left: Math.max(0, cx - width / 2),
    top: rowTop < top ? rowTop : Math.max(top, rowBottom - height),
  };
};
