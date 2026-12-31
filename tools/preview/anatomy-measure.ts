// Runs inside the previewed panel: presses what the figure asks for, then reports where its parts are.
import { sameRects, type Rect } from './anatomy-layout';
import { FIGURES, type Figure } from './anatomy-parts';

const SETTLE_MS = 1500;
const STEP_MS = 300;
const POLL_MS = 100;
// The parts must stay put for this many polls in a row before they are reported.
const STABLE_POLLS = 3;
const GIVE_UP_MS = 6000;

const visibleRect = (selector: string): Rect | false => {
  const el = document.querySelector(selector);
  if (!el) return false;
  const { x, y, width, height } = el.getBoundingClientRect();
  const hit = document.elementFromPoint(x + width / 2, y + Math.min(height / 2, 10));
  const shown = width > 0 && height > 0 && x >= 0 && y >= 0 && y < innerHeight && hit !== null;
  return shown && (el.contains(hit) || hit.contains(el)) ? { x, y, width, height } : false;
};

const measureAll = ({ parts }: Figure): (Rect | false)[] => parts.map((p) => visibleRect(p.selector));

// The panel loads its data after it is drawn, so a fixed wait can report parts on their way to another place.
const reportWhenSettled = (figure: Figure): void => {
  const started = Date.now();
  let last: (Rect | false)[] | undefined;
  let steady = 0;
  const poll = (): void => {
    const now = measureAll(figure);
    steady = last !== undefined && sameRects(last, now) ? steady + 1 : 0;
    last = now;
    if (steady >= STABLE_POLLS || Date.now() - started > GIVE_UP_MS) parent.postMessage(JSON.stringify(now), '*');
    else setTimeout(poll, POLL_MS);
  };
  poll();
};

export const measure = (name: string): void => {
  const figure = FIGURES.find((f) => f.name === name);
  if (!figure) return;
  const steps = figure.click ?? [];
  const press = (i: number): void => {
    const selector = steps[i];
    if (selector === undefined) {
      setTimeout(() => reportWhenSettled(figure), STEP_MS);
      return;
    }
    document.querySelector<HTMLElement>(selector)?.click();
    setTimeout(() => press(i + 1), STEP_MS);
  };
  setTimeout(() => press(0), SETTLE_MS);
};
