// Where the numbers and their lines go on a figure. Pure, so that the page and the tests share it.
import { PANEL_WIDTH, type Part } from './anatomy-parts.ts';

export const GUTTER = 64;
const RADIUS = 13;
const STEP = RADIUS * 2 + 4;
const COLOR = '#ff2d95';
// An outline this close around a mark as small as one letter would hide it.
const SMALL = 20;
const PAD = 3;
// What a cut image keeps around its parts, so that the reader still sees where they are.
const CONTEXT = 56;
const MIN_HEIGHT = 200;

export type Rect = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

/** Whether two measurements put every part at the same place (`false` for a part that is not shown). */
export const sameRects = (a: readonly (Rect | false)[], b: readonly (Rect | false)[]): boolean =>
  a.length === b.length &&
  a.every((r, i) => {
    const other = b[i];
    return r === false || other === false || other === undefined
      ? r === other
      : r.x === other.x && r.y === other.y && r.width === other.width && r.height === other.height;
  });

/** Heights for the numbers of one margin, as near to the wanted ones as possible without overlapping. */
export const spread = (wanted: readonly number[], height: number): number[] => {
  const order = wanted.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  const placed: number[] = [];
  let floor = RADIUS;
  for (const [n, { y }] of order.entries()) {
    const ceiling = height - RADIUS - (order.length - 1 - n) * STEP;
    const at = Math.min(Math.max(y, floor), ceiling);
    placed.push(at);
    floor = at + STEP;
  }
  const out: number[] = [];
  for (const [n, { i }] of order.entries()) out[i] = placed[n] ?? 0;
  return out;
};

export const escapeHtml = (s: string): string =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export type Marked = { readonly part: Part; readonly rect: Rect };

const outline = ({ edge }: Part, rect: Rect): Rect => {
  if (edge === 'left') return { x: rect.x - PAD, y: rect.y, width: PAD * 2, height: rect.height };
  if (rect.width >= SMALL) return { x: rect.x + 1, y: rect.y + 1, width: rect.width - 2, height: rect.height - 2 };
  return { x: rect.x - PAD, y: rect.y - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 };
};

export type Crop = { readonly top: number; readonly height: number };

/** The band of the panel an image shows. Its height is even, so that centering it lands on whole pixels. */
export const cropOf = (rects: readonly Rect[], height: number): Crop => {
  const first = Math.min(...rects.map((r) => r.y)) - CONTEXT;
  const last = Math.max(...rects.map((r) => r.y + r.height)) + CONTEXT;
  const size = Math.min(2 * Math.ceil(Math.max(last - first, MIN_HEIGHT) / 2), height);
  const centered = Math.round((first + last - size) / 2);
  return { top: Math.min(Math.max(centered, 0), height - size), height: size };
};

const anchorY = (rect: Rect) => rect.y + Math.min(rect.height / 2, STEP);

export const overlaySvg = (marked: readonly Marked[], height: number): string => {
  const width = PANEL_WIDTH + GUTTER * 2;
  const heights = new Map<number, number>();
  for (const side of ['left', 'right'] as const) {
    const mine = marked.map((m, i) => ({ ...m, i })).filter((m) => m.part.side === side);
    const placed = spread(
      mine.map((m) => anchorY(m.rect)),
      height,
    );
    for (const [n, y] of placed.entries()) heights.set(mine[n]?.i ?? 0, y);
  }
  const shapes = marked.map(({ part, rect }, i) => {
    const left = part.side === 'left';
    const box = outline(part, rect);
    const x = GUTTER + box.x;
    const cx = left ? GUTTER / 2 : width - GUTTER / 2;
    const cy = heights.get(i) ?? 0;
    const endX = left ? x : x + box.width;
    const endY = anchorY(rect);
    const startX = cx + (left ? RADIUS : -RADIUS);
    const elbow = left ? GUTTER - 4 : width - GUTTER + 4;
    const svg = [
      `<g class="part" data-part="${i + 1}" role="button" tabindex="-1" aria-label="${escapeHtml(part.term)}">`,
      `<rect x="${x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="3" fill="none" stroke="${COLOR}" stroke-width="2"/>`,
      `<polyline points="${startX},${cy} ${elbow},${cy} ${endX},${endY}" fill="none" stroke="${COLOR}" stroke-width="1.5"/>`,
      `<circle class="ring" cx="${cx}" cy="${cy}" r="${RADIUS + 4}" fill="none" stroke="${COLOR}" stroke-width="2"/>`,
      `<circle cx="${cx}" cy="${cy}" r="${RADIUS}" fill="${COLOR}"/>`,
      `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial" font-size="14" font-weight="700" fill="#fff">${i + 1}</text>`,
      '</g>',
    ].join('');
    return { svg, area: box.width * box.height };
  });
  // A part inside another is drawn after it, so that the pointer reaches the smaller one.
  const ordered = shapes.toSorted((a, b) => b.area - a.area).map(({ svg }) => svg);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${ordered.join('')}</svg>`;
};
