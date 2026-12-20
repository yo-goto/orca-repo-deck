import type { DocView } from '../core/diff/controls';
import { hasNoSkippedLines, parseUnified, resolveMode, type DiffMode, type DiffPayload } from '../core/diff/diff';

import { FileDiff, canUseWASM, parsePatchFiles } from '../../vendor/pierre-diffs.js';

import { isStacked, markMode, renderDiff, type DiffView } from './diff';

let drawn: FileDiff | undefined;
let observer: ResizeObserver | undefined;
let chosen: DiffMode | undefined;
// Kept like the chosen mode: it stays for the next document of the tab.
let chosenView: DocView = 'text';

const isDark = (): boolean => {
  const rgb = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g);
  if (!rgb) return matchMedia('(prefers-color-scheme: dark)').matches;
  const [r = 0, g = 0, b = 0] = rgb.map(Number);
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
};

/** Stops the drawn diff from redrawing into its root, before something else is shown there. */
export const disposeDiff = (): void => {
  drawn?.cleanUp();
  drawn = undefined;
  observer?.disconnect();
};

type Source = Parameters<FileDiff['render']>[0];
type Sources = {
  readonly plain: Source;
  readonly colored: Source;
};

/** What Pierre draws, first as plain text and then highlighted. `undefined` leaves the table. */
const sources = (p: DiffPayload): Sources | undefined => {
  const { rows } = parseUnified(p.diff);
  if (hasNoSkippedLines(rows)) {
    const contents = (side: 'old' | 'new') =>
      rows
        .filter((r) => r[`${side}No`] !== undefined)
        .map((r) => r[`${side}Text`] + '\n')
        .join('');
    const oldFile = { name: p.file, contents: contents('old') };
    const newFile = { name: p.file, contents: contents('new') };
    return {
      plain: { oldFile: { ...oldFile, lang: 'text' }, newFile: { ...newFile, lang: 'text' } },
      colored: { oldFile, newFile },
    };
  }
  // A cut patch ends inside a hunk; the table still shows all of it.
  if (p.truncated === true) return;
  // Joined texts would be numbered from 1: only the patch says where each hunk is.
  const patch = parsePatchFiles(p.diff)[0]?.files[0];
  if (patch === undefined) return;
  const fileDiff = { ...patch, name: p.file };
  return { plain: { fileDiff: { ...fileDiff, lang: 'text' } }, colored: { fileDiff } };
};

type FileActions = Pick<DiffView, 'onOpenFile' | 'onShowInExplorer'>;

export const renderWithPierre = (root: HTMLElement, p: DiffPayload, actions: FileActions = {}): void => {
  disposeDiff();
  const pick = (): DiffMode => chosen ?? resolveMode(p.layout ?? 'split', root.clientWidth, p.splitMinWidth);
  let mode = pick();
  const onView = (next: DocView): void => {
    chosenView = next;
    renderWithPierre(root, p, actions);
  };
  const view = { current: chosenView, onView };
  const draw = (next: DiffMode) => renderDiff(root, p, { mode: next, onMode: choose, ...actions, view });
  let apply: (next: DiffMode) => void = draw;
  const update = (): void => {
    const next = pick();
    if (next === mode) return;
    mode = next;
    apply(next);
  };
  const choose = (next: DiffMode): void => {
    chosen = next;
    update();
  };
  observer = new ResizeObserver(update);
  observer.observe(root);
  const controls = draw(mode);
  if (controls.views !== 'none' && controls.body !== 'table') {
    // Only the layout follows the width, so that the opened folds stay open.
    apply = (next) => {
      markMode(root, next);
      root.querySelector('.md-doc, .img-diff, .html-doc')?.classList.toggle('stacked', isStacked(next));
    };
    apply(mode);
    return;
  }
  if (!canUseWASM()) return;
  const table = root.querySelector('table');
  if (controls.body !== 'table' || !table) return;
  const source = sources(p);
  if (!source) return;
  table.remove();
  const host = document.createElement('div');
  root.append(host);
  let colored = false;
  const options = {
    theme: { dark: 'github-dark-default', light: 'github-light-default' },
    themeType: isDark() ? 'dark' : 'light',
    diffStyle: mode,
    preferredHighlighter: 'highlights',
    overflow: 'wrap',
    lineDiffType: 'word-alt',
    disableFileHeader: true,
    onPostRender: () => {
      if (colored) return;
      colored = true;
      requestAnimationFrame(() =>
        setTimeout(() => {
          if (drawn === instance) instance.render(source.colored);
        }),
      );
    },
  } as const;
  const instance: FileDiff = new FileDiff(options);
  drawn = instance;
  apply = (next) => {
    markMode(root, next);
    instance.setOptions({ ...options, diffStyle: next });
    instance.rerender();
  };
  instance.render({ ...source.plain, containerWrapper: host });
};
