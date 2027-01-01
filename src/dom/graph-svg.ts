import type { GraphLayout } from '../core/graph/layout';
import { laneColour, type GraphPalette } from '../core/graph/palette';

const SVG_NS = 'http://www.w3.org/2000/svg';

const svgEl = <K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Readonly<Record<string, string>>,
): SVGElementTagNameMap[K] => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

/** Draws the layout into a new <svg>. The fill of the "current" nodes is the page's background. */
export const renderGraphSvg = (layout: GraphLayout, palette: GraphPalette): SVGSVGElement => {
  const svg = svgEl('svg', { width: String(layout.width), height: String(layout.height) });
  for (const p of layout.paths) {
    // Halo in the background color under the line: separates strokes that cross.
    svg.append(svgEl('path', { d: p.d, fill: 'none', stroke: 'var(--orca-background)', 'stroke-width': '4' }));
    svg.append(
      svgEl('path', {
        d: p.d,
        fill: 'none',
        stroke: laneColour(palette, p.colour, p.committed),
        'stroke-width': '2',
        ...(p.committed ? {} : { 'stroke-dasharray': '2px' }),
        ...(p.committed && p.gapped ? { 'stroke-dasharray': '3px 4px' } : {}),
      }),
    );
  }
  for (const n of layout.nodes) {
    const colour = laneColour(palette, n.colour, n.committed);
    // Drawn for every node, shown only on the opened one (`.sel`): a lane-colour ring around a gap in the background colour.
    svg.append(
      svgEl('circle', {
        class: 'ring',
        cx: String(n.cx),
        cy: String(n.cy),
        r: '7.5',
        fill: 'var(--orca-background)',
        stroke: colour,
        'stroke-width': '2',
      }),
    );
    svg.append(
      svgEl('circle', {
        class: 'node',
        cx: String(n.cx),
        cy: String(n.cy),
        r: '4',
        ...(n.current ? { fill: 'var(--orca-background)', stroke: colour, 'stroke-width': '2' } : { fill: colour }),
      }),
    );
  }
  return svg;
};

const SWATCH_SIZE = 8;
const SWATCH_GAP = 2;

/** A row of dots in one <svg>, so that they share a coordinate system and are rasterised the same way. */
export const renderSwatches = (colours: readonly string[]): SVGSVGElement => {
  const step = SWATCH_SIZE + SWATCH_GAP;
  const svg = svgEl('svg', {
    class: 'swatches',
    'aria-hidden': 'true',
    width: String(colours.length * step - SWATCH_GAP),
    height: String(SWATCH_SIZE),
  });
  for (const [i, colour] of colours.entries()) {
    svg.append(
      svgEl('circle', {
        class: 'swatch',
        cx: String(i * step + SWATCH_SIZE / 2),
        cy: String(SWATCH_SIZE / 2),
        r: String(SWATCH_SIZE / 2),
        fill: colour,
      }),
    );
  }
  return svg;
};
