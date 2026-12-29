// The enlarged view of a picture of the rendered diff (a diagram or an image), over the whole tab.
import { t } from '../core/i18n/i18n';

import { SWIPE_CSS, createSwipe } from './zoom-swipe';

export const ZOOM_CSS = `
.zoomable { cursor:zoom-in }
.zoomable:focus-visible { outline:2px solid var(--orca-foreground); outline-offset:2px }
:root:has(.zoom[open]) { overflow:hidden; scrollbar-gutter:stable }
.zoom { box-sizing:border-box; width:100%; height:100%; max-width:none; max-height:none; margin:0; padding:0; border:0;
  color:var(--orca-foreground); background:var(--orca-background) }
.zoom[open] { display:flex; flex-direction:column }
.zoom-bar { display:flex; gap:8px; justify-content:flex-end; padding:8px 12px; border-bottom:1px solid var(--diff-line) }
.zoom-bar button { font:inherit; font-size:11px; padding:1px 8px; color:inherit; background:none; cursor:pointer;
  border:1px solid var(--diff-line-strong); border-radius:4px }
.zoom-bar button[aria-pressed=true] { background:var(--diff-pressed) }
.zoom-sides { display:flex; gap:4px; margin-right:auto }
.zoom-sides .zoom-marks { margin-left:8px }
.zoom-stage { flex:1; min-height:0; display:flex; overflow:auto; overscroll-behavior:contain; container-type:size; margin:12px }
.zoom-media { --ratio:1.5; --natural:0px; --fit:min(100cqw, 100cqh * var(--ratio));
  flex:none; width:var(--fit); margin:auto; padding:0; border:0; color:inherit; background:none; cursor:zoom-in }
.zoom-media[aria-pressed=true] { width:max(var(--natural), 2 * var(--fit)); cursor:zoom-out }
.zoom-media > * { display:block; width:100% !important; max-width:none !important; height:auto !important }
.zoom-media > img { background:repeating-conic-gradient(var(--diff-blank-bg) 0 25%, transparent 0 50%) 0 0 / 16px 16px }
${SWIPE_CSS}`;

const PICTURES = 'svg, img';
const MARKED = '.md-diagram-del, .md-diagram-add';
const SIDES = ['before', 'after'] as const;
type Side = (typeof SIDES)[number];
type Mode = Side | 'swipe';
const LABELS = { before: 'diffImageBefore', after: 'diffImageAfter', swipe: 'zoomSwipe' } as const;

/** Makes the diagrams and images inside `el` open the enlarged view, by pointer and by keyboard. */
export const markZoomable = (el: Element): void => {
  for (const picture of el.querySelectorAll(PICTURES)) {
    if (picture.parentElement?.closest('svg')) continue;
    const alt = picture.getAttribute('alt') ?? '';
    picture.classList.add('zoomable');
    picture.setAttribute('tabindex', '0');
    picture.setAttribute('role', 'button');
    picture.setAttribute('aria-label', alt ? `${t('zoomOpen')}: ${alt}` : t('zoomOpen'));
  }
};

type Size = {
  readonly width: number;
  readonly height: number;
};

const naturalSize = (picture: Element): Size => {
  if (picture instanceof HTMLImageElement) return { width: picture.naturalWidth, height: picture.naturalHeight };
  const [, , width = 0, height = 0] = (picture.getAttribute('viewBox') ?? '').split(/\s+/).map(Number);
  return { width, height };
};

/** A copy of the picture without what made it a control; its size comes from the view. */
const copyOf = (picture: Element): Element => {
  const copy = document.importNode(picture, true);
  for (const name of ['tabindex', 'role', 'aria-label', 'width', 'height']) copy.removeAttribute(name);
  copy.classList.remove('zoomable');
  return copy;
};

/** The pictures at the same place of both versions: the n-th of one side goes with the n-th of the other. */
type Pair = Readonly<Record<Side, Element | undefined>>;

const pairOf = (picture: Element): Pair => {
  if (picture.closest('.thread-comment')) return { before: undefined, after: picture };
  const row = picture.closest('.md-row, .img-diff');
  const on = (side: Side): readonly Element[] =>
    Array.from(row?.querySelector(`:scope > .${side}`)?.querySelectorAll('.zoomable') ?? []);
  const at = Math.max(...SIDES.map((side) => on(side).indexOf(picture)));
  return { before: on('before')[at], after: on('after')[at] };
};

const button = (cls: string, text: string): HTMLButtonElement => {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = cls;
  el.textContent = text;
  return el;
};

const open = (host: HTMLElement, picture: HTMLElement | SVGElement): void => {
  const pair = pairOf(picture);
  const dialog = document.createElement('dialog');
  dialog.className = 'zoom';
  dialog.setAttribute('aria-label', t('zoomView'));
  const stage = document.createElement('div');
  stage.className = 'zoom-stage';
  const media = button('zoom-media', '');
  media.setAttribute('aria-pressed', 'false');
  media.setAttribute('aria-label', t('zoomToggle'));
  const swipe = createSwipe();
  const toggleZoom = (): void => {
    const on = media.getAttribute('aria-pressed') !== 'true';
    for (const el of [media, swipe.element]) el.setAttribute('aria-pressed', String(on));
    swipe.refresh();
  };
  media.addEventListener('click', toggleZoom);
  swipe.element.addEventListener('click', toggleZoom);
  stage.append(media, swipe.element);

  const switches = document.createElement('div');
  switches.className = 'zoom-sides';
  const modes: readonly Mode[] = pair.before && pair.after ? [...SIDES, 'swipe'] : [];
  const tabs = modes.map((mode) => {
    const tab = button('zoom-side', t(LABELS[mode]));
    tab.addEventListener('click', () => show(mode));
    return [mode, tab] as const;
  });
  switches.append(...tabs.map(([, tab]) => tab));
  const marked = [pair.before, pair.after].some((shown) => shown?.querySelector(MARKED) instanceof Element);
  if (marked) {
    const marks = button('zoom-marks', t('zoomMarks'));
    marks.setAttribute('aria-pressed', 'true');
    marks.addEventListener('click', () => {
      const on = marks.getAttribute('aria-pressed') !== 'true';
      marks.setAttribute('aria-pressed', String(on));
      if (on) dialog.removeAttribute('data-marks');
      else dialog.setAttribute('data-marks', 'off');
    });
    switches.append(marks);
  }

  const show = (mode: Mode): void => {
    const { scrollLeft, scrollTop } = stage;
    if (mode === 'swipe') {
      if (!pair.before || !pair.after) return;
      swipe.draw({
        before: { copy: copyOf(pair.before), size: naturalSize(pair.before) },
        after: { copy: copyOf(pair.after), size: naturalSize(pair.after) },
      });
    } else {
      const shown = pair[mode];
      if (!shown) return;
      const { width, height } = naturalSize(shown);
      media.removeAttribute('style');
      if (width > 0 && height > 0) {
        media.style.setProperty('--ratio', String(width / height));
        media.style.setProperty('--natural', `${width}px`);
      }
      media.replaceChildren(copyOf(shown));
    }
    media.hidden = mode === 'swipe';
    swipe.element.hidden = mode !== 'swipe';
    swipe.refresh();
    Object.assign(stage, { scrollLeft, scrollTop });
    for (const [other, tab] of tabs) tab.setAttribute('aria-pressed', String(other === mode));
  };

  const dismiss = (): void => {
    dialog.close();
    dialog.remove();
    picture.focus({ preventScroll: true });
  };
  const close = button('zoom-close', t('zoomClose'));
  close.addEventListener('click', dismiss);
  // A click beside the picture: on the stage around it, or on the margin around the stage.
  // The click that ends a drag of the line is not a click on the picture or beside it.
  dialog.addEventListener(
    'click',
    (e) => {
      if (swipe.justDragged()) e.stopPropagation();
    },
    true,
  );
  dialog.addEventListener('click', (e) => {
    if (e.target === stage || e.target === dialog) dismiss();
  });
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    dismiss();
  });
  dialog.addEventListener('keydown', (e) => {
    const side = e.key === 'ArrowLeft' ? 'before' : e.key === 'ArrowRight' ? 'after' : undefined;
    if (e.key === 'Escape') dismiss();
    else if (!side || !pair.before || !pair.after) return;
    // The arrows alone switch the side, so scrolling sideways takes Shift.
    else if (e.shiftKey) stage.scrollLeft += side === 'before' ? -80 : 80;
    else show(side);
    e.preventDefault();
  });

  const bar = document.createElement('div');
  bar.className = 'zoom-bar';
  bar.append(switches, close);
  dialog.append(bar, stage);
  host.append(dialog);
  show(picture.closest('.before') ? 'before' : 'after');
  dialog.showModal();
  media.focus({ preventScroll: true });
};

/** Opens the enlarged view for the pictures of `host` that `markZoomable` marked, also the ones added later. */
export const zoomOnActivate = (host: HTMLElement): void => {
  const activate = (e: Event): void => {
    const picture = e.target instanceof Element ? e.target.closest<HTMLElement>('.zoomable') : undefined;
    if (!picture) return;
    e.preventDefault();
    open(host, picture);
  };
  host.addEventListener('click', activate);
  host.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') activate(e);
  });
};
