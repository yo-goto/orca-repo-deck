// Runs in anatomy.html: draws each figure's panel in an iframe and numbers its parts where the panel reports them.
import { cropOf, GUTTER, overlaySvg, type Rect } from './anatomy-layout.ts';
import { FIGURES, PANEL_WIDTH, type Figure } from './anatomy-parts.ts';

const WIDTH = PANEL_WIDTH + GUTTER * 2;
const theme = new URLSearchParams(location.search).get('theme') ?? 'dark';

type Mounted = { readonly figure: Figure; readonly canvas: HTMLElement; readonly frame: HTMLIFrameElement };

const mount = (figure: Figure): Mounted | undefined => {
  const canvas = document.querySelector<HTMLElement>(`.canvas[data-figure="${figure.name}"]`);
  if (!canvas) return undefined;
  const frame = document.createElement('iframe');
  frame.src = `panel.html?s=${figure.scenario}&theme=${theme}&anatomy=${figure.name}`;
  frame.style.cssText = `left:${GUTTER}px;top:0;width:${PANEL_WIDTH}px;height:${figure.height}px`;
  canvas.style.cssText = `width:${WIDTH}px;height:${figure.height}px`;
  canvas.append(frame);
  return { figure, canvas, frame };
};

const fail = ({ canvas }: Mounted, message: string): void => {
  const notice = document.createElement('div');
  notice.className = 'failed';
  notice.textContent = message;
  canvas.prepend(notice);
};

const draw = (mounted: Mounted, rects: readonly (Rect | false)[]): boolean => {
  const { figure, canvas, frame } = mounted;
  const missing = figure.parts
    .filter((_, i) => rects[i] === undefined || rects[i] === false)
    .map((p) => `${p.term} (${p.selector})`);
  if (missing.length > 0) {
    fail(mounted, `Not visible: ${missing.join(', ')}`);
    return false;
  }
  const found = rects.filter((r): r is Rect => r !== false);
  const crop = figure.whole ? { top: 0, height: figure.height } : cropOf(found, figure.height);
  const marked = figure.parts.map((part, i) => ({ part, rect: { ...found[i]!, y: found[i]!.y - crop.top } }));
  canvas.style.height = `${crop.height}px`;
  frame.style.top = `${-crop.top}px`;
  canvas.insertAdjacentHTML('beforeend', overlaySvg(marked, crop.height));
  return true;
};

const mounted = FIGURES.map(mount).filter((m): m is Mounted => m !== undefined);
let failures = 0;
let settled = 0;
document.body.dataset.anatomy = 'drawing';

addEventListener('message', (event) => {
  const target = mounted.find((m) => m.frame.contentWindow === event.source);
  if (!target || typeof event.data !== 'string') return;
  if (!draw(target, JSON.parse(event.data))) failures += 1;
  settled += 1;
  if (settled === mounted.length) document.body.dataset.anatomy = failures === 0 ? 'done' : 'failed';
});
