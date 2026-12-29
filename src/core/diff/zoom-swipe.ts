// The arithmetic of the swipe mode of the enlarged view: where the line is, and how two pictures share one box.

export type SwipeOrientation = 'horizontal' | 'vertical';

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

/** The position of the line under the pointer; a box with no length puts it at the start. */
export const positionAt = ({ pointer, origin, length }: PointerSpan): number =>
  length > 0 ? clampPosition(((pointer - origin) / length) * SWIPE_MAX) : SWIPE_MIN;

export const nudge = (position: number, by: number): number => clampPosition(position + by);

/** The clip of the upper (After) layer: what is past the line stays. */
export const clipOf = (orientation: SwipeOrientation, position: number): string => {
  const at = clampPosition(position);
  return orientation === 'horizontal' ? `inset(0 0 0 ${at}%)` : `inset(${at}% 0 0 0)`;
};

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
  readonly position: number;
  /** The length of the box along the line's axis (width for a vertical line). */
  readonly length: number;
  /** The length each label takes along the same axis. */
  readonly before: number;
  readonly after: number;
};

/** A label is shown only while the line leaves room for it on its side; with no measure, both are shown. */
export const tagsShown = ({
  position,
  length,
  before,
  after,
}: TagFit): { readonly before: boolean; readonly after: boolean } => {
  if (!(length > 0)) return { before: true, after: true };
  const line = (clampPosition(position) / SWIPE_MAX) * length;
  return {
    before: line >= before + TAG_GAP * 2,
    after: length - line >= after + TAG_GAP * 2,
  };
};
