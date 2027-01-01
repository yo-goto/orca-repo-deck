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

/** Where a row stood: its place in the list, and how far the view was scrolled. */
type RowPlace = { readonly index: number; readonly scrollTop: number };

type KeepRow = { readonly from: RowPlace; readonly to: number; readonly rowHeight: number };

/** The scroll top that shows a row, now at place `to` in the list, as far from the top of the view as it stood in `from`. */
export const scrollToKeepRow = ({ from, to, rowHeight }: KeepRow): number =>
  Math.max(0, to * rowHeight - (from.index * rowHeight - from.scrollTop));
