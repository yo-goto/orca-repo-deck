// The review threads of a pull request, under the lines of the diff. The comments are untrusted: they are
// drawn like the markdown of a rendered diff, with no images loaded and no links to follow.
import type { ReviewComment, ReviewThread } from '../protocol/protocol';

import { t } from '../core/i18n/i18n';

import { markdownBlocks } from './markdown';
import { markZoomable, zoomOnActivate, ZOOM_CSS } from './zoom';

export const THREAD_CSS = `${ZOOM_CSS}

.thread-list { contain:inline-size;
  --pele-bg:var(--orca-background); --pele-fg:var(--orca-foreground); --pele-line:var(--orca-foreground);
  --pele-muted:color-mix(in srgb, var(--orca-foreground) 65%, var(--orca-background));
  --pele-surface:color-mix(in srgb, var(--orca-foreground) 8%, var(--orca-background));
  --pele-surface-alt:color-mix(in srgb, var(--orca-foreground) 14%, var(--orca-background));
  --pele-border:color-mix(in srgb, var(--orca-foreground) 40%, var(--orca-background)) }
.thread-view { margin:4px 6px; border:1px solid var(--diff-line-strong); border-radius:6px; white-space:normal;
  font:12.5px/1.5 system-ui, sans-serif; text-align:left; background:var(--orca-background); color:var(--orca-foreground) }
.thread-view > summary { padding:4px 10px; cursor:pointer; opacity:.7; overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
.thread-label { padding:4px 10px; opacity:.6 }
.thread-comment { padding:6px 10px; overflow-x:auto; overflow-wrap:anywhere }
.thread-comment table { width:auto; table-layout:auto; border-collapse:collapse; margin:4px 0 }
.thread-comment th, .thread-comment td { border:1px solid var(--diff-line-strong); padding:2px 8px; white-space:normal }
.thread-comment svg { display:block }
.thread-comment + .thread-comment { border-top:1px solid var(--diff-line) }
.thread-who { opacity:.6; font-size:11.5px }
.thread-comment p, .thread-comment pre, .thread-comment ul, .thread-comment ol, .thread-comment blockquote { margin:4px 0 }
.thread-comment pre { white-space:pre-wrap; padding:6px 8px; border-radius:4px; background:var(--diff-fold-bg) }
.thread-comment .md-alt { opacity:.7; font-style:italic }
.thread-top { padding:4px 12px }
`;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
};

const authorName = (comment: ReviewComment | undefined): string => {
  const name = comment?.author ?? '';
  return name === '' ? t('threadUnknownAuthor') : name;
};

const commentView = (comment: ReviewComment): HTMLElement => {
  const { body, time } = comment;
  const box = el('div', 'thread-comment');
  const who = [authorName(comment), time === undefined ? '' : new Date(time).toLocaleDateString()];
  box.append(
    el('div', 'thread-who', who.filter((part) => part !== '').join(' · ')),
    ...markdownBlocks(body, () => undefined).map((block) => block.draw()),
  );
  return box;
};

const threadView = ({ id, place, resolved, comments, omitted }: ReviewThread): HTMLElement => {
  const box = el(resolved ? 'details' : 'div', 'thread-view');
  box.dataset['thread'] = id;
  const first = comments[0];
  if (resolved) {
    const head = first?.body.split('\n')[0] ?? '';
    box.append(el('summary', '', `${t('threadResolved')}: ${head} (${authorName(first)})`));
  }
  if (place.type === 'file') box.append(el('div', 'thread-label', t('threadFile')));
  if (place.type === 'lines' && place.startLine !== undefined)
    box.append(el('div', 'thread-label', t('threadLines', { from: place.startLine, to: place.line })));
  box.append(...comments.map(commentView));
  if (omitted > 0) box.append(el('div', 'thread-label', t('threadOmitted', { n: omitted })));
  return box;
};

export const threadList = (threads: readonly ReviewThread[]): HTMLElement => {
  const list = el('div', 'thread-list');
  list.append(...threads.map(threadView));
  markZoomable(list);
  zoomOnActivate(list);
  return list;
};
