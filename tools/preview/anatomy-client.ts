// Runs in anatomy.html: draws each figure's panel in an iframe and numbers its parts where the panel reports them.
import { cropOf, GUTTER, overlaySvg, type Rect } from './anatomy-layout.ts';
import { FIGURES, PANEL_WIDTH, type Figure } from './anatomy-parts.ts';
import { press, type Target } from './anatomy-select.ts';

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

const rowsOf = (canvas: HTMLElement): HTMLElement[] => [
  ...(canvas.closest('section')?.querySelectorAll<HTMLElement>('tr[data-part]') ?? []),
];

const fail = ({ canvas }: Mounted, message: string): void => {
  const notice = document.createElement('div');
  notice.className = 'failed';
  notice.textContent = message;
  canvas.prepend(notice);
  for (const row of rowsOf(canvas)) row.setAttribute('aria-disabled', 'true');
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
  // The figures are measured once, so a panel that still moves would leave its numbers behind.
  frame.inert = true;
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

let selected: Target | undefined;

const targetOf = (part: HTMLElement): Target | undefined => {
  const figure = part.closest('section')?.querySelector<HTMLElement>('.canvas')?.dataset.figure;
  return figure === undefined ? undefined : { figure, part: Number(part.dataset.part) };
};

const show = (): void => {
  for (const { figure, canvas } of mounted) {
    const mine = selected?.figure === figure.name;
    canvas.classList.toggle('dim', mine);
    for (const shape of canvas.querySelectorAll<SVGElement>('.part'))
      shape.classList.toggle('on', mine && Number(shape.dataset.part) === selected?.part);
    for (const row of rowsOf(canvas)) {
      const on = mine && Number(row.dataset.part) === selected?.part;
      row.classList.toggle('on', on);
      row.setAttribute('aria-pressed', String(on));
    }
  }
};

// Brings the other side of the pair into view: the row for a pressed shape, the shape for a pressed row.
const reveal = (from: Element): void => {
  if (!selected) return;
  const pressedShape = from.closest('svg') !== null;
  const canvas = mounted.find((m) => m.figure.name === selected?.figure)?.canvas;
  const selector = pressedShape ? 'tr[data-part]' : '.part';
  const other = [...(canvas?.closest('section')?.querySelectorAll<HTMLElement>(selector) ?? [])].find(
    (e) => Number(e.dataset.part) === selected?.part,
  );
  other?.scrollIntoView({ block: 'nearest' });
};

const choose = (part: HTMLElement): void => {
  if (part.getAttribute('aria-disabled') === 'true') return;
  selected = press(selected, targetOf(part));
  show();
  reveal(part);
};

const clear = (): void => {
  selected = press(selected, undefined);
  show();
};

document.addEventListener('click', (event) => {
  const element = event.target instanceof Element ? event.target : undefined;
  const part = element?.closest<HTMLElement>('[data-part]');
  if (part) choose(part);
  // Only the margin around the figures and tables clears. A press inside one, off a part, does nothing.
  else if (!element?.closest('.canvas, table')) clear();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') clear();
  const element = event.target instanceof Element ? event.target : undefined;
  const row = element?.closest<HTMLElement>('tr[data-part]') ?? undefined;
  if (row && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    choose(row);
  }
});
