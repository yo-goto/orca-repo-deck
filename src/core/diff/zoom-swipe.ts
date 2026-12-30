// The arithmetic of the swipe mode of the enlarged view: where the line is, and how two pictures share one box.

// The side of the line where After shows. The line runs up and down for right and left, across for bottom and top.
export type SwipeDirection = 'right' | 'bottom' | 'left' | 'top';

// The axis the line moves along (the one ARIA calls the orientation of a slider).
export type SwipeAxis = 'horizontal' | 'vertical';

/** The knob, as shares of the box; the line passes through it. */
export type SwipePoint = {
  readonly x: number;
  readonly y: number;
};

const CLOCKWISE: Readonly<Record<SwipeDirection, SwipeDirection>> = {
  right: 'bottom',
  bottom: 'left',
  left: 'top',
  top: 'right',
};

/** Turns the line a quarter clockwise around the knob: After, on the right, goes to the bottom. */
export const turnClockwise = (direction: SwipeDirection): SwipeDirection => CLOCKWISE[direction];

export const axisOf = (direction: SwipeDirection): SwipeAxis =>
  direction === 'right' || direction === 'left' ? 'horizontal' : 'vertical';

export const SWIPE_MIN = 0;
export const SWIPE_MAX = 100;
// The line starts in the middle, where both pictures and the handle are in sight.
export const SWIPE_START = 50;
// The arrow keys move the line by this much; with Shift, by the larger step.
export const SWIPE_STEP = 1;
export const SWIPE_STEP_LARGE = 10;

/** The position of the line as a percentage of the box; a value that is not a number counts as the start. */
export const clampPosition = (value: number): number =>
  Number.isFinite(value) ? Math.min(SWIPE_MAX, Math.max(SWIPE_MIN, value)) : value > 0 ? SWIPE_MAX : SWIPE_MIN;

export type PointerSpan = {
  readonly pointer: number;
  /** Where the box starts on the same axis as the pointer. */
  readonly origin: number;
  readonly length: number;
};

/** Where the pointer is on the box as a share, past 0 and 100 when it is outside; a box with no length gives the start. */
export const shareAt = ({ pointer, origin, length }: PointerSpan): number =>
  length > 0 ? ((pointer - origin) / length) * SWIPE_MAX : SWIPE_MIN;

/** The position of the line under the pointer; a box with no length puts it at the start. */
export const positionAt = (span: PointerSpan): number => clampPosition(shareAt(span));

export const nudge = (position: number, by: number): number => clampPosition(position + by);

/** Where the line is along its axis: the horizontal share of the knob for a line that runs up and down. */
export const lineOf = (direction: SwipeDirection, point: SwipePoint): number =>
  clampPosition(axisOf(direction) === 'horizontal' ? point.x : point.y);

/** True when the line is at the start or the end of its axis: it cannot go further. */
export const lineAtEdge = (direction: SwipeDirection, point: SwipePoint): boolean => {
  const line = lineOf(direction, point);
  return line === SWIPE_MIN || line === SWIPE_MAX;
};

/** The knob moved so that the line is at `line`; the other share is kept. */
export const withLine = (direction: SwipeDirection, point: SwipePoint, line: number): SwipePoint =>
  axisOf(direction) === 'horizontal' ? { ...point, x: clampPosition(line) } : { ...point, y: clampPosition(line) };

const ANGLES: Readonly<Record<SwipeDirection, number>> = { right: 0, bottom: 90, left: 180, top: 270 };

/** The turn, in degrees clockwise, that takes the After side from the right to `direction`. */
export const angleOf = (direction: SwipeDirection): number => ANGLES[direction];

export type PictureSize = {
  readonly width: number;
  readonly height: number;
};

export type SwipeLayout = {
  /** The box both pictures sit in: the larger width and the larger height of the two. */
  readonly box: PictureSize;
  /** The width of each picture as a share of the box, so both are drawn at one scale. */
  readonly shares: {
    readonly before: number;
    readonly after: number;
  };
};

const known = (size: PictureSize): boolean => size.width > 0 && size.height > 0;

/** Both pictures at the scale of the larger one, from the same corner. A picture of unknown size fills the box. */
export const layoutOf = (before: PictureSize, after: PictureSize): SwipeLayout | undefined => {
  const sizes = [before, after].filter(known);
  if (sizes.length === 0) return undefined;
  const box = {
    width: Math.max(...sizes.map((size) => size.width)),
    height: Math.max(...sizes.map((size) => size.height)),
  };
  const share = (size: PictureSize): number => (known(size) ? size.width / box.width : 1);
  return { box, shares: { before: share(before), after: share(after) } };
};

// The space kept around a label: between it and the edge, and between it and the line.
export const TAG_GAP = 6;

export type TagFit = {
  readonly direction: SwipeDirection;
  /** The place of the line along its axis, as for `lineOf`. */
  readonly position: number;
  /** The length of the box along the line's axis (width for a vertical line). */
  readonly length: number;
  /** The length each label takes along the same axis. */
  readonly before: number;
  readonly after: number;
};

/** A label is shown only while the line leaves room for it on its side; with no measure, both are shown. */
export const tagsShown = ({
  direction,
  position,
  length,
  before,
  after,
}: TagFit): { readonly before: boolean; readonly after: boolean } => {
  if (!(length > 0)) return { before: true, after: true };
  const line = (clampPosition(position) / SWIPE_MAX) * length;
  const room = (label: number, past: number): boolean => past >= label + TAG_GAP * 2;
  // After is on the far side of the line for right and bottom, on the near side for left and top.
  return direction === 'right' || direction === 'bottom'
    ? { before: room(before, line), after: room(after, length - line) }
    : { before: room(before, length - line), after: room(after, line) };
};
