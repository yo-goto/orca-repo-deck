// The two versions of an image file, side by side or one above the other. A picture is only ever an
// `<img>` with a `data:` URL, where a browser runs no script of an SVG and loads nothing it refers to.
import type { DiffPayload } from '../core/diff/diff';
import { versionImage } from '../core/diff/images';
import { t } from '../core/i18n/i18n';

import { markZoomable, zoomOnActivate } from './zoom';

export const IMAGE_CSS = `
.img-diff { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); gap:12px; padding:8px 12px; align-items:start }
.img-diff.stacked { grid-template-columns:minmax(0, 1fr) }
.img-side { min-width:0; margin:0 }
.img-side figcaption { padding:0 8px; margin-bottom:6px; border-left:3px solid var(--diff-del); background:var(--diff-del-bg) }
.img-side.after figcaption { border-left-color:var(--diff-add); background:var(--diff-add-bg) }
.img-side img { display:block; max-width:100%; max-height:80vh; margin:0 auto; outline:1px solid var(--diff-line);
  background:repeating-conic-gradient(var(--diff-blank-bg) 0 25%, transparent 0 50%) 0 0 / 16px 16px }
.img-side .msg { text-align:center }
`;

const placeholder = (text: string): HTMLElement => {
  const el = document.createElement('div');
  el.className = 'msg';
  el.textContent = text;
  return el;
};

const picture = (p: DiffPayload, side: 'before' | 'after'): HTMLElement => {
  const image = versionImage(p.images, side, p.file);
  if (!image) return placeholder(t('diffImageNone'));
  if (image.url === undefined) return placeholder(t('diffImageNotShown'));
  const img = document.createElement('img');
  img.alt = `${t(side === 'before' ? 'diffImageBefore' : 'diffImageAfter')}: ${p.file}`;
  // An SVG the browser cannot draw (no namespace, broken XML) would leave only a broken icon.
  img.addEventListener('error', () => img.replaceWith(placeholder(t('diffImageNotShown'))));
  img.src = image.url;
  return img;
};

export const imageDiff = (p: DiffPayload, stacked: boolean): HTMLElement => {
  const doc = document.createElement('div');
  doc.className = stacked ? 'img-diff stacked' : 'img-diff';
  for (const side of ['before', 'after'] as const) {
    const figure = document.createElement('figure');
    figure.className = `img-side ${side}`;
    const caption = document.createElement('figcaption');
    caption.textContent = t(side === 'before' ? 'diffImageBefore' : 'diffImageAfter');
    figure.append(caption, picture(p, side));
    markZoomable(figure);
    doc.append(figure);
  }
  zoomOnActivate(doc);
  return doc;
};
