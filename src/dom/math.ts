// Math in markdown: `$…$` inside a line and `$$` fences around a block. The rules only mark the source;
// `drawMath` turns each mark into MathML, so the document's HTML never carries what Temml writes.
import type { MarkdownIt } from '../../vendor/markdown.js';
import { temml } from '../../vendor/markdown.js';

type Md = ReturnType<typeof MarkdownIt>;

const DOLLAR = 0x24;
const ESCAPE = 0x5c;
const FENCE = '$$';

type Search = {
  readonly src: string;
  readonly from: number;
  readonly end: number;
  readonly fence: string;
};

/** The `$` or `$$` at or after `from` that is not escaped, as long as it ends before `end`. */
const closing = ({ src, from, end, fence }: Search): number | undefined => {
  const at = src.indexOf(fence, from);
  if (at === -1 || at + fence.length > end) return undefined;
  return src.charCodeAt(at - 1) === ESCAPE ? closing({ src, from: at + 1, end, fence }) : at;
};

// `$…$` takes no space inside the dollars and no digit after the closing one, so "costs $5 and $6" stays
// text. `$$…$$` inside a line is display math.
const inlineMath: Parameters<Md['inline']['ruler']['before']>[2] = (state, silent) => {
  const { src, pos, posMax } = state;
  if (src.charCodeAt(pos) !== DOLLAR) return false;
  const display = src.startsWith(FENCE, pos);
  const fence = display ? FENCE : '$';
  const open = pos + fence.length;
  const close = closing({ src, from: open, end: posMax, fence });
  if (close === undefined || close === open) return false;
  if (!display && (/\s/.test(src.charAt(open)) || /\s/.test(src.charAt(close - 1)) || /\d/.test(src.charAt(close + 1))))
    return false;
  if (!silent) {
    const token = state.push('math_inline', '', 0);
    token.content = src.slice(open, close);
    token.markup = fence;
  }
  state.pos = close + fence.length;
  return true;
};

type BlockRule = Parameters<Md['block']['ruler']['before']>[2];

// markdown-it calls a block rule with four arguments; a rest parameter keeps to the three-parameter limit.
const blockMath: BlockRule = (...[state, startLine, endLine, silent]) => {
  const line = (n: number): string => state.src.slice((state.bMarks[n] ?? 0) + (state.tShift[n] ?? 0), state.eMarks[n]);
  if ((state.sCount[startLine] ?? 0) - state.blkIndent >= 4 || !line(startLine).startsWith('$$')) return false;
  const first = line(startLine).slice(2);
  const sameLine = first.trimEnd().endsWith('$$') && first.trim().length > 2;
  const last = sameLine
    ? startLine
    : Array.from({ length: endLine - startLine - 1 }, (_, i) => startLine + 1 + i).find((n) =>
        line(n).trimEnd().endsWith('$$'),
      );
  if (last === undefined) return false;
  if (silent) return true;
  const body = sameLine
    ? first.trim().slice(0, -2)
    : [
        first,
        ...Array.from({ length: last - startLine - 1 }, (_, i) => line(startLine + 1 + i)),
        line(last).trimEnd().slice(0, -2),
      ].join('\n');
  const token = state.push('math_block', '', 0);
  token.content = body.trim();
  token.map = [startLine, last + 1];
  state.line = last + 1;
  return true;
};

export const useMath = (md: Md): void => {
  md.inline.ruler.before('escape', 'math_inline', inlineMath);
  md.block.ruler.before('fence', 'math_block', blockMath, {
    alt: ['paragraph', 'reference', 'blockquote', 'list'],
  });
  md.renderer.rules['math_inline'] = (tokens, i) =>
    mark({ tag: 'span', display: tokens[i]?.markup === FENCE, source: tokens[i]?.content ?? '' });
  md.renderer.rules['math_block'] = (tokens, i) =>
    mark({ tag: 'div', display: true, source: tokens[i]?.content ?? '' });
};

type Mark = {
  readonly tag: 'span' | 'div';
  readonly display: boolean;
  readonly source: string;
};

const mark = ({ tag, display, source }: Mark): string => {
  const el = document.createElement(tag);
  el.className = 'md-math';
  el.dataset['display'] = display ? 'block' : 'inline';
  el.textContent = source;
  return el.outerHTML;
};

const LOCAL_URL = /url\(\s*(?!['"]?#)/i;

/** Temml's output is trusted no further than the rest: drop whatever could run or load, should it fail to. */
const clean = (root: ParentNode): void => {
  for (const el of root.querySelectorAll('*')) {
    if (/^(script|foreignobject|image|iframe|img|style)$/i.test(el.localName)) el.remove();
    for (const { name, value } of Array.from(el.attributes)) {
      if (name.startsWith('on') || /(^|:)href$/.test(name) || LOCAL_URL.test(value)) el.removeAttribute(name);
    }
  }
};

const math = (source: string, display: boolean): Node => {
  try {
    const template = document.createElement('template');
    template.innerHTML = temml.renderToString(source, {
      displayMode: display,
      throwOnError: true,
      trust: false,
      strict: false,
    });
    clean(template.content);
    return template.content;
  } catch {
    const code = document.createElement(display ? 'pre' : 'code');
    code.className = 'md-math-source';
    code.textContent = source;
    return code;
  }
};

/** Replaces each mark the rules left with the math it stands for. */
export const drawMath = (content: DocumentFragment): void => {
  for (const el of content.querySelectorAll<HTMLElement>('.md-math')) {
    el.replaceWith(math(el.textContent, el.dataset['display'] === 'block'));
  }
};
