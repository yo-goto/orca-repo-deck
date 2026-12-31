import type { DocView } from '../core/diff/controls';
import { hasNoSkippedLines, parseUnified, resolveMode, type DiffMode, type DiffPayload } from '../core/diff/diff';
import { t } from '../core/i18n/i18n';
import { commentTarget, sameTarget, type CommentTarget, type SelectedLines } from '../core/pr-comment-target';
import { isThreadFolded, lineKey, placeThreads } from '../core/pr-threads';

import { FileDiff, canUseWASM, parsePatchFiles } from '../../vendor/pierre-diffs.js';

import { commentDraft } from './comment-draft';
import { isStacked, markMode, renderDiff, type DiffView } from './diff';
import { threadList } from './threads';

let drawn: FileDiff<string> | undefined;
let observer: ResizeObserver | undefined;
let pendingUpdate: number | undefined;
let chosen: DiffMode | undefined;
// Kept like the chosen mode: it stays for the next document of the tab.
let chosenView: DocView | undefined;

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
  if (pendingUpdate !== undefined) cancelAnimationFrame(pendingUpdate);
  pendingUpdate = undefined;
};

type Source = Parameters<FileDiff<string>['render']>[0];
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

/** Shows the thread asked for: opens it if it is resolved and scrolls to it. */
const focusThread = (root: HTMLElement, p: DiffPayload): void => {
  const id = p.focus?.thread;
  const found = [...root.querySelectorAll<HTMLElement>('[data-thread]')].find((el) => el.dataset['thread'] === id);
  if (found instanceof HTMLDetailsElement) found.open = true;
  found?.scrollIntoView({ block: 'center' });
};

type Annotated = { readonly metadata: string };

const DRAFT = 'draft';

/** Says why a table, which cannot select lines, lets the reader comment on none. */
const noticeNoComment = (root: HTMLElement, p: DiffPayload): void => {
  if (p.reviewable !== true) return;
  const notice = document.createElement('div');
  notice.className = 'msg';
  notice.textContent = t('commentUnavailable');
  root.querySelector('header.dh')?.after(notice);
};

type FileActions = Pick<DiffView, 'onOpenFile' | 'onShowInExplorer' | 'onStepBack'>;

export const renderWithPierre = (root: HTMLElement, p: DiffPayload, actions: FileActions = {}): void => {
  disposeDiff();
  const pick = (): DiffMode => chosen ?? resolveMode(p.layout ?? 'split', root.clientWidth, p.splitMinWidth);
  let mode = pick();
  const onView = (next: DocView): void => {
    chosenView = next;
    renderWithPierre(root, p, actions);
  };
  const view = { current: chosenView ?? p.view ?? 'rendered', onView };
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
  // Drawing inside the callback changes the height of root, and the browser reports undelivered notifications as an error.
  observer = new ResizeObserver(() => {
    if (pendingUpdate !== undefined) cancelAnimationFrame(pendingUpdate);
    pendingUpdate = requestAnimationFrame(() => {
      pendingUpdate = undefined;
      update();
    });
  });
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
  // Without Pierre the table stays, so it is scrolled to now; with Pierre, after its last drawing.
  focusThread(root, p);
  const table = root.querySelector('table');
  if (controls.body !== 'table' || !table) return;
  const source = canUseWASM() ? sources(p) : undefined;
  if (!source) return noticeNoComment(root, p);
  table.remove();
  const { rows } = parseUnified(p.diff);
  const placed = placeThreads(p.threads ?? [], rows);
  const lineAnnotations = placed.lines.map((l) => ({
    side: l.side === 'old' ? ('deletions' as const) : ('additions' as const),
    lineNumber: l.line,
    metadata: lineKey(l.side, l.line),
  }));
  // The same element on every drawing, so that an opened thread stays open.
  const views = new Map(placed.lines.map((l) => [lineKey(l.side, l.line), threadList(l.threads)]));
  const draft = commentDraft();
  const annotations = (at: CommentTarget | undefined) =>
    at === undefined
      ? lineAnnotations
      : [
          ...lineAnnotations,
          {
            side: at.side === 'old' ? ('deletions' as const) : ('additions' as const),
            lineNumber: at.line,
            metadata: DRAFT,
          },
        ];
  let shown: CommentTarget | undefined;
  const select = (range: SelectedLines | null): void => {
    const next = draft.move(range === null ? undefined : commentTarget(range));
    if (sameTarget(next, shown)) return;
    shown = next;
    instance.setLineAnnotations(annotations(shown));
    instance.rerender();
  };
  const review =
    p.reviewable === true
      ? { enableLineSelection: true, enableGutterUtility: true, onLineSelected: select, onGutterUtilityClick: select }
      : {};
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
    renderAnnotation: ({ metadata }: Annotated) => (metadata === DRAFT ? draft.view : views.get(metadata)),
    ...review,
    expandUnchanged: isThreadFolded(placed.lines, rows),
    onPostRender: () => {
      if (colored) return;
      colored = true;
      requestAnimationFrame(() =>
        setTimeout(() => {
          if (drawn !== instance) return;
          instance.render({ ...source.colored, lineAnnotations: annotations(shown) });
          focusThread(root, p);
        }),
      );
    },
  } as const;
  const instance: FileDiff<string> = new FileDiff<string>(options);
  drawn = instance;
  apply = (next) => {
    markMode(root, next);
    instance.setOptions({ ...options, diffStyle: next });
    instance.rerender();
  };
  instance.render({ ...source.plain, lineAnnotations, containerWrapper: host });
};
