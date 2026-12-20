// The two versions of an HTML file as pages, side by side or one above the other, with the elements that
// differ outlined. The page is untrusted: it is drawn in a frame without any sandbox permission (no
// script, no navigation by itself), under a policy that loads nothing but what is written into it.
import type { DiffImages, DiffStyles } from '../protocol/protocol';

import { diffSides } from '../core/diff/blocks';
import type { Row } from '../core/diff/diff';
import { htmlChanges, type Change, type HtmlNode } from '../core/diff/html';
import { versionImage, versionStyle } from '../core/diff/images';
import { t } from '../core/i18n/i18n';

export const HTML_DIFF_CSS = `
.html-row { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); gap:8px; padding:8px 12px }
.html-doc.one-side .html-row, .html-doc.stacked .html-row { grid-template-columns:minmax(0, 1fr) }
.html-side iframe { display:block; box-sizing:border-box; width:100%; height:calc(100vh - 80px); min-height:240px;
  border:1px solid var(--diff-line-strong); background:white; color-scheme:light }
.html-doc.stacked:not(.one-side) .html-side iframe { height:calc(50vh - 48px) }
`;

const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";

const MARK_CSS = `:root { --rd-del:#f85149; --rd-add:#3fb950 }
[data-rd-change] { outline:2px solid var(--rd-color) !important; outline-offset:1px }`;

// Links lose their target, so they are given their usual look back; the page's own rules win over this.
const LINK_CSS = ':where(a[data-rd-link]) { color:LinkText; text-decoration:underline }';

/** Left out of the comparison: they draw nothing by themselves. Styles are compared apart. */
const UNSEEN = new Set(['script', 'style', 'link', 'meta', 'template', 'noscript']);
const REMOVED = 'script, noscript, template, iframe, frame, frameset, object, embed, applet, meta, base, link, source';
const URL_ATTRIBUTES = new Set(['action', 'formaction', 'ping', 'srcset', 'background', 'poster', 'autofocus']);

type Version = {
  readonly side: 'before' | 'after';
  readonly images: DiffImages | undefined;
  readonly styles: DiffStyles | undefined;
};

type Parsed = {
  readonly doc: Document;
  readonly tree: HtmlNode;
  readonly elements: ReadonlyMap<HtmlNode, Element>;
  /** The CSS of the page: what differs when only the look does. */
  readonly css: string;
};

/** Puts the linked stylesheets of the repository where their links are. */
const inlineStyles = (doc: Document, { side, styles }: Version): void => {
  for (const link of doc.querySelectorAll('link[rel~="stylesheet" i]:not([rel~="alternate" i])')) {
    const text = versionStyle(styles, side, link.getAttribute('href') ?? '');
    if (text === undefined) continue;
    const style = doc.createElement('style');
    const media = link.getAttribute('media') ?? undefined;
    if (media !== undefined) style.setAttribute('media', media);
    // A stylesheet must not end its own element when the page is written out.
    style.textContent = text.replace(/<\/(?=style)/gi, '<\\/');
    link.replaceWith(style);
  }
};

const parse = (text: string, version: Version): Parsed => {
  // A parsed document is inert: nothing in it loads or runs.
  const doc = new DOMParser().parseFromString(text, 'text/html');
  inlineStyles(doc, version);
  const elements = new Map<HtmlNode, Element>();
  const node = (el: Element, pre: boolean): HtmlNode => {
    const keep = pre || el.localName === 'pre' || el.localName === 'textarea';
    const attributes = Array.from(el.attributes, (a) => [a.name, a.value] as const).sort(([a], [b]) =>
      a.localeCompare(b),
    );
    const src = el.localName === 'img' ? (el.getAttribute('src') ?? '') : undefined;
    const image = src === undefined ? '' : (versionImage(version.images, version.side, src)?.id ?? '');
    const children = Array.from(el.childNodes).flatMap((child): readonly HtmlNode[] => {
      if (child instanceof Element) return UNSEEN.has(child.localName) ? [] : [node(child, keep)];
      if (child.nodeType !== Node.TEXT_NODE) return [];
      const raw = child.textContent ?? '';
      // Reindenting the source does not change the page.
      const own = keep ? raw : raw.replace(/\s+/g, ' ').trim();
      return own === '' ? [] : [{ tag: '#text', own, children: [] }];
    });
    const made = { tag: el.localName, own: JSON.stringify([attributes, image]), children };
    elements.set(made, el);
    return made;
  };
  const css = Array.from(doc.querySelectorAll('style'), (s) => `${s.getAttribute('media') ?? ''}{${s.textContent}}`);
  return { doc, tree: node(doc.body, false), elements, css: css.join('\n') };
};

/** Drops what could run, load or lead elsewhere; images become the data the worker read. */
const disarm = (doc: Document, { side, images }: Version): void => {
  for (const el of doc.querySelectorAll(REMOVED)) el.remove();
  for (const el of doc.querySelectorAll('*')) {
    const src = el.getAttribute('src') ?? undefined;
    const link = el.localName === 'a' || el.localName === 'area';
    for (const { name, value } of Array.from(el.attributes)) {
      const target = /(^|:)href$/.test(name);
      // Inside an SVG, `#id` refers to a part of the page itself.
      const leads = target && (link || !value.startsWith('#'));
      if (name.startsWith('on') || name === 'src' || URL_ATTRIBUTES.has(name) || leads) el.removeAttribute(name);
      if (leads && link) el.setAttribute('data-rd-link', '');
    }
    if (el.localName !== 'img' || src === undefined) continue;
    const url = /^data:image\//i.test(src) ? src : versionImage(images, side, src)?.url;
    if (url !== undefined) el.setAttribute('src', url);
    else if ((el.getAttribute('alt') ?? '') === '') el.setAttribute('alt', src);
  }
};

const styleEl = (doc: Document, css: string): HTMLStyleElement => {
  const style = doc.createElement('style');
  style.textContent = css;
  return style;
};

type Marked = {
  readonly version: Version;
  readonly marks: ReadonlyMap<HtmlNode, Change>;
};

const page = ({ doc, elements }: Parsed, { version, marks }: Marked): string => {
  for (const [node, change] of marks) elements.get(node)?.setAttribute('data-rd-change', change);
  disarm(doc, version);
  const policy = doc.createElement('meta');
  policy.setAttribute('http-equiv', 'Content-Security-Policy');
  policy.setAttribute('content', POLICY);
  doc.head.prepend(policy, styleEl(doc, LINK_CSS));
  const color = version.side === 'before' ? 'var(--rd-del)' : 'var(--rd-add)';
  doc.head.append(styleEl(doc, `${MARK_CSS}\n:root { --rd-color:${color} }`));
  // Without its doctype a page is laid out in quirks mode, as in a browser.
  return `${doc.doctype ? '<!doctype html>' : ''}${doc.documentElement.outerHTML}`;
};

const cell = (side: 'before' | 'after', html: string): HTMLDivElement => {
  const el = document.createElement('div');
  el.className = `html-side ${side}`;
  const frame = document.createElement('iframe');
  // Set before the content: every restriction of the sandbox applies.
  frame.setAttribute('sandbox', '');
  frame.setAttribute('title', t(side === 'before' ? 'diffImageBefore' : 'diffImageAfter'));
  frame.setAttribute('srcdoc', html);
  el.append(frame);
  return el;
};

const message = (text: string): HTMLDivElement => {
  const el = document.createElement('div');
  el.className = 'msg';
  el.textContent = text;
  return el;
};

type Assets = {
  readonly images?: DiffImages;
  readonly styles?: DiffStyles;
};

export const renderedHtmlDiff = (lines: readonly Row[], { images, styles }: Assets): HTMLElement => {
  const text = diffSides(lines);
  const versions = { before: { side: 'before', images, styles }, after: { side: 'after', images, styles } } as const;
  const before = parse(text.before ?? '', versions.before);
  const after = parse(text.after ?? '', versions.after);
  const both = text.before !== undefined && text.after !== undefined;
  // A page on one side only is new as a whole: outlining everything in it would say nothing.
  const changes = both ? htmlChanges(before.tree, after.tree) : { before: new Map(), after: new Map() };
  const restyled = both && before.css !== after.css;
  const doc = document.createElement('div');
  doc.className = both ? 'html-doc' : 'html-doc one-side';
  if (restyled) doc.append(message(t('diffStylesChanged')));
  else if (both && changes.before.size + changes.after.size === 0) doc.append(message(t('diffRenderedSame')));
  const row = document.createElement('div');
  row.className = 'html-row';
  if (text.before !== undefined)
    row.append(cell('before', page(before, { version: versions.before, marks: changes.before })));
  if (text.after !== undefined)
    row.append(cell('after', page(after, { version: versions.after, marks: changes.after })));
  doc.append(row);
  return doc;
};
