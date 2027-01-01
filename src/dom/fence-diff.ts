import type { DiffMode } from '../core/diff/diff';

import { FileDiff, canUseWASM, getFiletypeFromFileName } from '../../vendor/pierre-diffs.js';

import { isDark } from './is-dark';

// An edited code block of the rendered view, drawn by Pierre as one diff: Pierre keeps what it draws in a shadow root,
// out of reach of the clones and marks the rendered view makes, so the block takes the place of both of its sides.

export type FenceText = {
  /** The first word of the fence's info string, lowercase; empty for an indented block. */
  readonly lang: string;
  readonly text: string;
};

/** A fence of the old version, of the new one, or both; one side missing means the block was removed or added. */
export type FenceEdit = {
  readonly before: FenceText | undefined;
  readonly after: FenceText | undefined;
};

/** How a fence's diff takes its layout: an edited fence follows the diff's mode; an added or removed one is a single column. */
// oxfmt-ignore
export type FenceLayout =
  | { readonly type: 'follows'; readonly style: DiffMode }
  | { readonly type: 'single' };

const drawn = new Map<FileDiff<string>, FenceLayout>();

/** Stops every drawn code diff from redrawing, before something else is shown in its place. */
export const disposeFenceDiffs = (): void => {
  for (const instance of drawn.keys()) instance.cleanUp();
  drawn.clear();
};

/** Shows the drawn code diffs in the layout of the diff. */
export const setFenceDiffStyle = (style: DiffMode): void => {
  for (const [instance, layout] of drawn) {
    if (layout.type === 'single') continue;
    instance.setOptions({ ...instance.options, diffStyle: style });
    instance.rerender();
  }
};

/** Whether Pierre draws fences: it needs WebAssembly. A change of language is drawn too: each side is highlighted in its own. */
export const drawsFenceDiff = (): boolean => canUseWASM();

const PLAIN_WORD = /^[a-z0-9+#-]{1,20}$/;

// The fence's language is the document's, so only a plain word is passed on. A fence names a language (python, c++) or
// an extension (py, ts): the extension table resolves the second kind, and Pierre takes the first as it is (an unknown
// one is drawn without colours).
const languageOf = (lang: string): string => {
  if (!PLAIN_WORD.test(lang)) return 'text';
  const ofExtension = getFiletypeFromFileName(`code.${lang}`);
  return ofExtension === 'text' ? lang : ofExtension;
};

/** The element that shows the change; `drawsFenceDiff` must hold. */
export const fenceDiff = (change: FenceEdit, layout: FenceLayout): HTMLElement => {
  const host = document.createElement('div');
  host.className = 'md-fence-diff';
  // Pierre takes the language of the whole diff from the new file, so an empty side has the language of the other.
  const present = change.after ?? change.before;
  const oldFile = {
    name: 'code',
    lang: languageOf((change.before ?? present)?.lang ?? ''),
    contents: change.before?.text ?? '',
  };
  const newFile = {
    name: 'code',
    lang: languageOf((change.after ?? present)?.lang ?? ''),
    contents: change.after?.text ?? '',
  };
  let colored = false;
  const instance: FileDiff<string> = new FileDiff<string>({
    theme: { dark: 'github-dark-default', light: 'github-light-default' },
    themeType: isDark() ? 'dark' : 'light',
    diffStyle: layout.type === 'follows' ? layout.style : 'unified',
    preferredHighlighter: 'highlights',
    overflow: 'wrap',
    lineDiffType: 'word-alt',
    disableFileHeader: true,
    onPostRender: () => {
      if (colored) return;
      colored = true;
      // As the text view: the plain text is shown first, the highlighting follows.
      requestAnimationFrame(() =>
        setTimeout(() => {
          if (drawn.has(instance)) instance.render({ oldFile, newFile });
        }),
      );
    },
  });
  drawn.set(instance, layout);
  instance.render({
    oldFile: { ...oldFile, lang: 'text' },
    newFile: { ...newFile, lang: 'text' },
    containerWrapper: host,
  });
  return host;
};
