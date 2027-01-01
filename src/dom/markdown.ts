import { frontmatterLength, type Block } from '../core/diff/blocks';
import { embedSources, embedSrc, splitEmbeds, type Embed } from '../core/diff/embeds';
import { imageSources, type VersionImage } from '../core/diff/images';
import { t } from '../core/i18n/i18n';

// The blocks of a markdown document and the DOM of each one. The document is untrusted: of its HTML only
// tables and images are shown, nothing is loaded from it and nothing in it can be clicked. An image is
// drawn only from the data the worker read from the repository; any other one is its alt text.
import { MarkdownIt } from '../../vendor/markdown.js';

import { blockKey } from './block-key';
import { peleEngine } from './diagram-engine-pele';
import { DIAGRAM_SOURCE } from './diagram-marks';
import type { FenceText } from './fence-diff';
import { liKeys, keepLiKeys } from './li-key';
import { useLinks } from './links';
import { drawMath, useMath } from './math';

export type MarkdownBlock = Block & {
  readonly draw: () => Node;
  /** Set for a code block that is shown as code; a mermaid fence is a diagram. */
  readonly fence?: FenceText;
};

type FenceToken = {
  readonly type: string;
  readonly info: string;
  readonly content: string;
};

const fenceOf = (token: FenceToken): FenceText | undefined => {
  if (token.type !== 'code_block' && token.type !== 'fence') return undefined;
  const lang = (token.info.trim().split(/\s+/)[0] ?? '').toLowerCase();
  return lang === 'mermaid' ? undefined : { lang, text: token.content };
};

const md = MarkdownIt({ html: true });
useMath(md);
useLinks(md);
const { rules } = md.renderer;

const escaped = md.utils.escapeHtml;
// Of the document's HTML only tables and images are shown: rebuilt from these tags, never passed through.
const TABLE_TAGS = new Set(['table', 'caption', 'colgroup', 'col', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'br']);
const TABLE_ATTRIBUTES = ['colspan', 'rowspan', 'span'];
const DROPPED_WHOLE = new Set([
  'script',
  'style',
  'template',
  'iframe',
  'object',
  'svg',
  'math',
  'noscript',
  'textarea',
]);

/** How the document's version of the repository shows an image `src`. */
export type ImageLookup = (src: string) => VersionImage | undefined;

type ImageText = { readonly src: string; readonly alt: string };

/** An image as its alt text, keeping what `drawImages` needs to put the picture there. */
const imageText = ({ src, alt }: ImageText): HTMLSpanElement => {
  const span = document.createElement('span');
  span.className = 'md-alt';
  span.dataset['src'] = src;
  span.textContent = alt;
  return span;
};

const SIZES = ['width', 'height'] as const;

const htmlImage = (node: Element): HTMLSpanElement => {
  const src = node.getAttribute('src') ?? '';
  const span = imageText({ src, alt: node.getAttribute('alt') ?? src });
  for (const name of SIZES) {
    const value = node.getAttribute(name) ?? '';
    if (/^\d+%?$/.test(value)) span.dataset[name] = value;
  }
  return span;
};

const drawImages = (content: DocumentFragment, image: ImageLookup): void => {
  for (const span of content.querySelectorAll<HTMLElement>('.md-alt[data-src]')) {
    const url = image(span.dataset['src'] ?? '')?.url;
    if (url === undefined) continue;
    const img = document.createElement('img');
    img.setAttribute('src', url);
    img.setAttribute('alt', span.textContent);
    for (const name of SIZES) {
      const value = span.dataset[name];
      if (value !== undefined) img.setAttribute(name, value);
    }
    span.replaceWith(img);
  }
};

const rebuilt = (node: Node): readonly Node[] => {
  if (node.nodeType === Node.TEXT_NODE) return [document.createTextNode(node.textContent ?? '')];
  if (!(node instanceof Element) || DROPPED_WHOLE.has(node.localName)) return [];
  if (node.localName === 'img') return [htmlImage(node)];
  const children = Array.from(node.childNodes).flatMap(rebuilt);
  if (!TABLE_TAGS.has(node.localName)) return children;
  const el = document.createElement(node.localName);
  for (const name of TABLE_ATTRIBUTES) {
    const value = node.getAttribute(name) ?? undefined;
    if (value !== undefined) el.setAttribute(name, value);
  }
  el.append(...children);
  return [el];
};

/** The tables and images of a piece of HTML, with the text around them. */
const shownHtml = (source: string): HTMLDivElement => {
  // A template is inert: nothing in it loads or runs while it is read.
  const template = document.createElement('template');
  template.innerHTML = source;
  const box = document.createElement('div');
  box.append(...Array.from(template.content.childNodes).flatMap(rebuilt));
  return box;
};

rules['html_block'] = (tokens, i) => {
  const box = shownHtml(tokens[i]?.content ?? '');
  return box.querySelector('table, .md-alt')
    ? box.outerHTML
    : `<p class="md-omitted">${escaped(t('diffHtmlOmitted'))}</p>`;
};
rules['html_inline'] = (tokens, i) => shownHtml(tokens[i]?.content ?? '').querySelector('.md-alt')?.outerHTML ?? '';
const embedText = ({ target, alt, width, height }: Embed): HTMLSpanElement => {
  const span = imageText({ src: embedSrc(target), alt });
  if (width !== undefined) span.dataset['width'] = String(width);
  if (height !== undefined) span.dataset['height'] = String(height);
  return span;
};
// Nothing but the text of a markdown token tells an embed from a note's: the worker reads the same text.
rules['text'] = (tokens, i) =>
  splitEmbeds(tokens[i]?.content ?? '')
    .map((part) => (part.type === 'text' ? escaped(part.text) : embedText(part.embed).outerHTML))
    .join('');
rules['image'] = (tokens, i) => {
  const src = String(tokens[i]?.attrGet('src') ?? '');
  return imageText({ src, alt: md.renderer.renderInlineAsText(tokens[i]?.children ?? [], md.options, {}) }).outerHTML;
};
// A link without an href, which would navigate the editor's frame away; its target is only shown as a tooltip.
rules['link_open'] = (tokens, i) => {
  const token = tokens[i];
  const target = token?.attrGet('href') ?? token?.attrGet('wikilink');
  return target === null || target === undefined ? '<a>' : `<a title="${escaped(String(target))}">`;
};

const code = (source: string): HTMLPreElement => {
  const pre = document.createElement('pre');
  pre.textContent = source;
  return pre;
};

const LOCAL_URL = /url\(\s*(?!['"]?#)/i;

/** Pele escapes the diagram's text; this drops whatever could still run or load, should it fail to. */
const clean = (svg: string): DocumentFragment => {
  const template = document.createElement('template');
  template.innerHTML = svg;
  for (const el of template.content.querySelectorAll('*')) {
    if (/^(script|foreignobject|image|iframe)$/i.test(el.localName)) el.remove();
    for (const { name, value } of Array.from(el.attributes)) {
      const loads = /(^|:)href$/.test(name) ? !value.startsWith('#') : LOCAL_URL.test(value);
      if (name.startsWith('on') || loads) el.removeAttribute(name);
    }
  }
  return template.content;
};

// The markers of a diagram are referred to by id, so no two diagrams of the page may share a prefix.
let diagrams = 0;

const diagram = (source: string): Node => {
  try {
    const idPrefix = `md-diagram-${++diagrams}`;
    const drawn = clean(peleEngine.render(source, { idPrefix }).svg);
    const svg = drawn.querySelector('svg');
    if (svg !== null) peleEngine.annotate(svg);
    svg?.setAttribute(DIAGRAM_SOURCE, source);
    return drawn;
  } catch {
    return code(source);
  }
};

const fenceField = (token: FenceToken): { readonly fence?: FenceText } => {
  const fence = fenceOf(token);
  return fence ? { fence } : {};
};

/** The rendered markdown, its mermaid fences drawn (also the ones nested in a list or a quote). */
const html = (markup: string, image: ImageLookup): DocumentFragment => {
  const template = document.createElement('template');
  template.innerHTML = markup;
  drawImages(template.content, image);
  drawMath(template.content);
  for (const fence of template.content.querySelectorAll('pre > code.language-mermaid'))
    fence.parentElement?.replaceWith(diagram(fence.textContent));
  return template.content;
};

export const markdownBlocks = (text: string, image: ImageLookup): readonly MarkdownBlock[] => {
  const lines = text.split('\n');
  const skip = frontmatterLength(lines);
  const env = {};
  const tokens = md.parse(lines.slice(skip).join('\n'), env);
  const starts = tokens.flatMap((token, i) => (token.level === 0 && token.nesting !== -1 ? [i] : []));
  const blocks = starts.flatMap((start, j): readonly MarkdownBlock[] => {
    const own = tokens.slice(start, starts[j + 1]);
    const [first] = own;
    if (!first?.map) return [];
    const [from, to] = first.map;
    const source = lines
      .slice(skip + from, skip + to)
      .join('\n')
      .trimEnd();
    const imagesOf = (part: Readonly<typeof own>): string =>
      [...imageSources(part), ...embedSources(part)].map((src) => image(src)?.id ?? '').join(' ');
    const draw = () => {
      const drawing = html(md.renderer.render(own, md.options, env), image);
      keepLiKeys(drawing, liKeys(own, imagesOf));
      return drawing;
    };
    return [
      {
        line: skip + from + 1,
        kind: first.type.replace(/_open$/, ''),
        source,
        key: blockKey(own),
        images: imagesOf(own),
        draw,
        ...fenceField(first),
      },
    ];
  });
  if (skip === 0) return blocks;
  const source = lines.slice(0, skip).join('\n');
  return [{ line: 1, kind: 'frontmatter', source, draw: () => code(source) }, ...blocks];
};
