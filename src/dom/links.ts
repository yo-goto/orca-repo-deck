// Obsidian wikilinks and task list boxes in markdown. Both are only drawn: a link has no target and a box
// cannot be changed, as the diff is read-only and nothing in the document may move the editor's frame.
import type { MarkdownIt } from '../../vendor/markdown.js';

type Md = ReturnType<typeof MarkdownIt>;

const BANG = 0x21;
const OPEN_BRACKET = 0x5b;
const WIKILINK_END = ']]';

/** What a wikilink shows: its alias, else the note, with the heading after it. */
const wikilinkLabel = (content: string): string => {
  const bar = content.indexOf('|');
  const alias = bar === -1 ? '' : content.slice(bar + 1).trim();
  if (alias !== '') return alias;
  const [target = '', heading = ''] = (bar === -1 ? content : content.slice(0, bar)).split('#', 2).map((s) => s.trim());
  if (heading === '' || heading.startsWith('^')) return target;
  return target === '' ? heading : `${target} > ${heading}`;
};

// An embed `![[…]]` is not a link: it stays text.
const wikilink: Parameters<Md['inline']['ruler']['before']>[2] = (state, silent) => {
  const { src, pos, posMax } = state;
  if (!src.startsWith('[[', pos) || src.charCodeAt(pos - 1) === BANG) return false;
  const close = src.indexOf(WIKILINK_END, pos + 2);
  if (close === -1 || close + WIKILINK_END.length > posMax) return false;
  const content = src.slice(pos + 2, close);
  if (content.trim() === '' || content.includes('\n') || content.charCodeAt(0) === OPEN_BRACKET) return false;
  const label = wikilinkLabel(content);
  if (label === '') return false;
  if (!silent) {
    state.push('link_open', 'a', 1).attrs = [['wikilink', content.trim()]];
    state.push('text', '', 0).content = label;
    state.push('link_close', 'a', -1);
  }
  state.pos = close + WIKILINK_END.length;
  return true;
};

const CHECKED = 'checked';
const TASK = /^\[([ xX])\][ \t]+/;

// The box replaces the `[ ]` that starts the first text of a list item.
const taskList: Parameters<Md['core']['ruler']['after']>[2] = (state) => {
  for (const [i, token] of state.tokens.entries()) {
    const text = token.children?.[0];
    if (token.type !== 'inline' || text?.type !== 'text') continue;
    if (state.tokens[i - 1]?.type !== 'paragraph_open' || state.tokens[i - 2]?.type !== 'list_item_open') continue;
    const mark = TASK.exec(text.content);
    if (mark === null) continue;
    const box = new state.Token('task_checkbox', 'input', 0);
    box.markup = mark[1] === ' ' ? '' : CHECKED;
    text.content = text.content.slice(mark[0].length);
    token.children?.unshift(box);
  }
  return true;
};

export const useLinks = (md: Md): void => {
  md.inline.ruler.before('link', 'wikilink', wikilink);
  md.core.ruler.after('text_join', 'task_list', taskList);
  md.renderer.rules['task_checkbox'] = (tokens, i) =>
    `<input type="checkbox" disabled${tokens[i]?.markup === CHECKED ? ' checked' : ''}> `;
};
