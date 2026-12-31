// The key of a markdown block: what it shows, from its tokens, so that writing it differently (`**a**` or
// `__a__`, a paragraph reflowed) does not change it, while a link's target, a checkbox or an image does.

type KeyToken = {
  readonly type: string;
  readonly tag: string;
  readonly content: string;
  readonly markup: string;
  readonly info: string;
  readonly attrs: readonly (readonly [string, string | number])[] | null;
  readonly children: readonly KeyToken[] | null;
};

// The markup of these only says how the token is written. Any other token keeps it (`$$` and `$`, a checked box).
const WRITING_ONLY = new Set([
  'em_open',
  'em_close',
  'strong_open',
  'strong_close',
  's_open',
  's_close',
  'bullet_list_open',
  'ordered_list_open',
  'list_item_open',
  'heading_open',
  'hr',
  'fence',
  'code_inline',
]);

type Part = string | readonly unknown[];

// A line break inside a paragraph shows as a space, so the text around it joins.
const joined = (parts: readonly Part[]): readonly Part[] =>
  parts.reduce<readonly Part[]>((all, part) => {
    const last = all[all.length - 1];
    return typeof part === 'string' && typeof last === 'string' ? [...all.slice(0, -1), last + part] : [...all, part];
  }, []);

const partOf = (token: KeyToken): Part => {
  if (token.type === 'text') return token.content;
  if (token.type === 'softbreak') return ' ';
  // The `content` of an inline token is its source; what it shows is in its children.
  const content = token.type === 'inline' ? '' : token.content;
  const markup = WRITING_ONLY.has(token.type) ? '' : token.markup;
  // The number written on an ordered item is not the one it shows, which counts from the start of its list.
  const info = token.type === 'list_item_open' ? '' : token.info;
  return [token.type, token.tag, content, markup, info, token.attrs, joined((token.children ?? []).map(partOf))];
};

export const blockKey = (tokens: readonly KeyToken[]): string => JSON.stringify(joined(tokens.map(partOf)));
