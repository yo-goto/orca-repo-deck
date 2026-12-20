import { tipPosition } from '../core/panel/place';

// Own tooltip: the native `title` does not appear in Orca's panel. Delegates on any [title].
export const tip = document.createElement('div');
tip.className = 'tip';

let tipTimer: number | undefined;

export const hideTip = (): void => {
  clearTimeout(tipTimer);
  tip.style.display = 'none';
};
document.addEventListener('mouseover', (e) => {
  const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[title],[data-tip]') : undefined;
  hideTip();
  if (!el) return;
  const text = el.getAttribute('title');
  if (text !== null && text !== '') {
    el.dataset.tip = text;
    el.removeAttribute('title');
  } // avoids the double native tooltip
  if (el.dataset.tip === undefined || el.dataset.tip === '') return;
  tipTimer = window.setTimeout(() => {
    tip.textContent = el.dataset.tip ?? '';
    tip.style.display = 'block';
    const r = el.getBoundingClientRect();
    const size = { width: tip.offsetWidth, height: tip.offsetHeight };
    const at = tipPosition(r, size, { width: window.innerWidth, height: window.innerHeight });
    tip.style.left = `${at.left}px`;
    tip.style.top = `${at.top}px`;
  }, 350);
});
document.addEventListener('mouseout', hideTip);
document.addEventListener('pointerdown', hideTip);

/** For the frames that do not have the panel's style. */
export const TIP_CSS = `
.tip { display:none; position:fixed; z-index:1000; max-width:260px; padding:4px 8px; border:1px solid var(--diff-line-strong); border-radius:4px; font-size:11px; line-height:1.35; color:var(--orca-foreground); background:var(--orca-background); pointer-events:none }`;
