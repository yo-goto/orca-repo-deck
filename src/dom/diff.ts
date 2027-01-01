import type { ReviewThread } from '../protocol/protocol';

import { diffControls, diffShape, type DiffControls, type DocView } from '../core/diff/controls';
import { openableRepo, parseUnified, type DiffMode, type DiffPayload, type Row } from '../core/diff/diff';
// Side-by-side/unified renderer, shared by the .gitdiff editor and the panel.
import { t } from '../core/i18n/i18n';
import { lineKey, placeThreads } from '../core/pr-threads';
import { isHtml } from '../core/repo/render';

import { COMMENT_DRAFT_CSS } from './comment-draft';
import { IMAGE_CSS, imageDiff } from './image-diff';
import { RENDERED_CSS, renderedDiff } from './rendered-diff';
import { HTML_DIFF_CSS, renderedHtmlDiff } from './rendered-html';
import { THREAD_CSS, threadList } from './threads';
import { ZOOM_CSS } from './zoom';

const FOLD_MIN = 14;
const FOLD_KEEP = 3;

export const DIFF_CSS = `
:root { color-scheme: light dark;
  --diff-add:#3fb950; --diff-del:#f85149;
  --diff-line:rgba(128,128,128,.3); --diff-line-strong:rgba(128,128,128,.4); --diff-pressed:rgba(128,128,128,.25);
  --diff-add-mark:rgba(63,185,80,.45); --diff-del-mark:rgba(248,81,73,.45);
  --diff-add-cell:rgba(63,185,80,.15); --diff-del-cell:rgba(248,81,73,.15);
  --diff-add-bg:rgba(63,185,80,.18); --diff-del-bg:rgba(248,81,73,.18); --diff-blank-bg:rgba(128,128,128,.10); --diff-fold-bg:rgba(128,128,128,.12); --diff-warn-bg:rgba(210,153,34,.2) }
body { margin:0; font:12.5px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
  color:var(--orca-foreground); background:var(--orca-background); }
header.dh { position:sticky; top:0; z-index:1; padding:8px 12px; display:flex; flex-wrap:wrap; gap:4px 12px; align-items:baseline;
  background:var(--orca-background); border-bottom:1px solid var(--diff-line); }
header.dh b { font-weight:600; min-width:0; overflow-wrap:anywhere } header.dh span { opacity:.7 }
.add-n { color:var(--diff-add) } .del-n { color:var(--diff-del) }
header.dh .dr { margin-left:auto; display:flex; flex-wrap:wrap; justify-content:flex-end; gap:4px 8px; align-items:center; white-space:nowrap }
header.dh .dr button.open, header.dh .dr button.explorer, header.dh .dr button.older { display:inline-flex; align-items:center; height:20px; padding:0 5px; border:1px solid var(--diff-line-strong); border-radius:4px; color:inherit; background:none; opacity:.7; cursor:pointer }
header.dh .dr button.open:hover:enabled, header.dh .dr button.explorer:hover:enabled, header.dh .dr button.older:hover:enabled { opacity:1 }
header.dh .dr button.open:disabled, header.dh .dr button.explorer:disabled, header.dh .dr button.older:disabled { opacity:.4; cursor:default }
header.dh .dl { display:flex; border:1px solid var(--diff-line-strong); border-radius:4px; overflow:hidden }
header.dh .dl button { font:inherit; font-size:11px; padding:1px 8px; border:0; color:inherit; background:none; opacity:.7; cursor:pointer }
header.dh .dl button + button { border-left:1px solid var(--diff-line-strong) }
header.dh .dl button:hover { opacity:1 }
header.dh .dl button[aria-pressed=true] { opacity:1; background:var(--diff-pressed) }
table { width:100%; border-collapse:collapse; table-layout:fixed }
td { vertical-align:top; padding:0 6px; white-space:pre-wrap; overflow-wrap:anywhere }
td.n { text-align:right; opacity:.5; user-select:none }
tr.del td.u { background:var(--diff-del-bg) }
tr.add td.u { background:var(--diff-add-bg) }
td.gap { border-left:1px solid var(--diff-line) }
tr.del td.o, tr.mod td.o { background:var(--diff-del-bg) }
tr.add td.nw, tr.mod td.nw { background:var(--diff-add-bg) }
tr.del td.nw, tr.add td.o { background:var(--diff-blank-bg) }
tr.fold td { text-align:center; padding:2px; cursor:pointer; opacity:.7; background:var(--diff-fold-bg) }
tr.fold:hover td { opacity:1 }
.msg { padding:16px; opacity:.7 }
.pick { display:flex; flex-direction:column; align-items:flex-start; gap:4px; padding:0 16px }
.pick button { font:inherit; padding:2px 8px; border:1px solid var(--diff-line-strong); border-radius:4px; color:inherit; background:none; cursor:pointer; text-align:left }
.msg.warn { opacity:1; padding:8px 16px; background:var(--diff-warn-bg) }
header.dh .dl button:disabled { opacity:.4; cursor:default }
${RENDERED_CSS}
${HTML_DIFF_CSS}
${IMAGE_CSS}
${ZOOM_CSS}
${THREAD_CSS}
${COMMENT_DRAFT_CSS}`;

const cell = (cls: string, text: string): HTMLTableCellElement => {
  const td = document.createElement('td');
  td.className = cls;
  td.textContent = text;
  return td;
};

type UnifiedLine = {
  readonly cls: string;
  readonly oldNo: number | undefined;
  readonly newNo: number | undefined;
  readonly sign: string;
  readonly text: string;
};

const unifiedEls = (r: Row): HTMLTableRowElement[] => {
  const mk = ({ cls, oldNo, newNo, sign, text }: UnifiedLine) => {
    const tr = document.createElement('tr');
    tr.className = cls;
    tr.append(
      cell('n', oldNo === undefined ? '' : String(oldNo)),
      cell('n nw gap', newNo === undefined ? '' : String(newNo)),
      cell('t u', sign + text),
    );
    return tr;
  };
  if (r.kind === 'ctx') return [mk({ cls: 'ctx', oldNo: r.oldNo, newNo: r.newNo, sign: ' ', text: r.oldText })];
  const out: HTMLTableRowElement[] = [];
  if (r.kind === 'del' || r.kind === 'mod')
    out.push(mk({ cls: 'del', oldNo: r.oldNo, newNo: undefined, sign: '-', text: r.oldText }));
  if (r.kind === 'add' || r.kind === 'mod')
    out.push(mk({ cls: 'add', oldNo: undefined, newNo: r.newNo, sign: '+', text: r.newText }));
  return out;
};

const rowEl = (r: Row): HTMLTableRowElement => {
  const tr = document.createElement('tr');
  tr.className = r.kind;
  tr.append(
    cell('n o', r.oldNo === undefined ? '' : String(r.oldNo)),
    cell('t o', r.oldText),
    cell('n nw gap', r.newNo === undefined ? '' : String(r.newNo)),
    cell('t nw', r.newText),
  );
  return tr;
};

export const markMode = (root: HTMLElement, mode: DiffMode): void => {
  for (const b of root.querySelectorAll<HTMLButtonElement>('header.dh .modes button'))
    b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
};

export type ViewSwitch = {
  readonly current: DocView;
  readonly onView: (view: DocView) => void;
};

/** The step to the next older commit of the file: the button is enabled when `available` resolves to true. */
export type StepBack = {
  readonly available: Promise<boolean>;
  /** Resolves to the text to show when it could not open ('' when it did). */
  readonly run: () => Promise<string>;
};

export type DiffView = {
  /** The chosen view; without it the diff has no Text / Rendered buttons. */
  readonly view?: ViewSwitch | undefined;
  readonly mode?: DiffMode;
  readonly onMode?: (mode: DiffMode) => void;
  /** Opens the file of the diff; resolves to the text to show when it could not be opened ('' when it was). */
  readonly onOpenFile?: (() => Promise<string>) | undefined;
  /** Of the diff of a commit: opens the diff of the next older commit of the file. */
  readonly onStepBack?: StepBack | undefined;
  /** Shows the file in the panel's Explorer; resolves to the text to show. */
  readonly onShowInExplorer?: (() => Promise<string>) | undefined;
};

/** Line icons on a 24px grid: the header has no room for the labels in a narrow tab. */
const BUTTON_ICONS = {
  open: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7zM14 2v4a2 2 0 0 0 2 2h4',
  older: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l4 2',
  explorer: 'M12 2L2 7l10 5 10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
} as const;

const buttonIcon = (d: string): string =>
  `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

type FileButton = {
  readonly cls: keyof typeof BUTTON_ICONS;
  readonly label: string;
  readonly run: () => Promise<string>;
};

/** A button about the file of the diff, disabled when that file is not there. */
const fileButton = (p: DiffPayload, { cls, label, run }: FileButton, notice: HTMLElement): HTMLButtonElement => {
  const btn = document.createElement('button');
  btn.className = cls;
  btn.innerHTML = buttonIcon(BUTTON_ICONS[cls]);
  btn.setAttribute('aria-label', label);
  const enabled = openableRepo(p) !== undefined;
  btn.disabled = !enabled;
  btn.title = enabled ? label : `${label}: ${t('diffOpenFileGone')}`;
  btn.addEventListener('click', () => {
    notice.textContent = '';
    void run().then((text) => {
      notice.textContent = text;
    });
  });
  return btn;
};

/** Disabled until the worker has found an older commit of the file. */
const stepBackButton = ({ available, run }: StepBack, notice: HTMLElement): HTMLButtonElement => {
  const label = t('diffOlderRevision');
  const btn = document.createElement('button');
  btn.className = 'older';
  btn.innerHTML = buttonIcon(BUTTON_ICONS.older);
  btn.setAttribute('aria-label', label);
  btn.disabled = true;
  btn.title = label;
  void available.then((yes) => {
    btn.disabled = !yes;
    btn.title = yes ? label : `${label}: ${t('diffNoOlderRevision')}`;
  });
  btn.addEventListener('click', () => {
    notice.textContent = '';
    void run().then((text) => {
      notice.textContent = text;
    });
  });
  return btn;
};

const VIEW_LABELS = { text: 'diffViewText', rendered: 'diffViewRendered' } as const satisfies Record<DocView, string>;

type ViewButtons = {
  readonly onView: (view: DocView) => void;
  /** Why Rendered is disabled, where no warning above the lines says it. */
  readonly reason: string | undefined;
};

const viewButtons = (controls: DiffControls, { onView, reason }: ViewButtons): HTMLElement => {
  const current: DocView = controls.body === 'table' ? 'text' : 'rendered';
  const buttons = document.createElement('div');
  buttons.className = 'dl';
  for (const view of ['text', 'rendered'] as const) {
    const btn = document.createElement('button');
    btn.textContent = t(VIEW_LABELS[view]);
    btn.disabled = view === 'rendered' && controls.views === 'rendered-disabled';
    if (btn.disabled && reason !== undefined) btn.title = reason;
    btn.setAttribute('aria-pressed', String(view === current));
    btn.addEventListener('click', () => onView(view));
    buttons.append(btn);
  }
  return buttons;
};

type ModeShape = {
  readonly label: 'diffSplit' | 'diffUnified';
  readonly stacked: boolean;
  /** Of the table of lines: which columns hold line numbers. */
  readonly numbered: readonly boolean[];
  readonly els: (r: Row) => HTMLTableRowElement[];
};

const MODES: Readonly<Record<DiffMode, ModeShape>> = {
  split: { label: 'diffSplit', stacked: false, numbered: [true, false, true, false], els: (r) => [rowEl(r)] },
  unified: { label: 'diffUnified', stacked: true, numbered: [true, true, false], els: unifiedEls },
};

export const isStacked = (mode: DiffMode): boolean => MODES[mode].stacked;

/** The row under `r` that holds its threads, each in the half of its side. */
const threadRows = (r: Row, mode: DiffMode, at: ThreadsAt): HTMLTableRowElement[] =>
  (['old', 'new'] as const).flatMap((side) => {
    const line = side === 'old' ? r.oldNo : r.newNo;
    const threads = line === undefined ? undefined : at.get(lineKey(side, line));
    if (!threads) return [];
    const tr = document.createElement('tr');
    tr.className = 'thread';
    const cellOf = (span: number, ...children: Node[]) => {
      const td = document.createElement('td');
      td.colSpan = span;
      td.append(...children);
      return td;
    };
    const view = threadList(threads);
    if (mode === 'unified') tr.append(cellOf(3, view));
    else tr.append(...(side === 'old' ? [cellOf(2, view), cellOf(2)] : [cellOf(2), cellOf(2, view)]));
    return [tr];
  });

type ThreadsAt = ReadonlyMap<string, readonly ReviewThread[]>;

const lineTable = (rows: readonly Row[], mode: DiffMode, at: ThreadsAt): HTMLTableElement => {
  const { els: lineEls, numbered: columns } = MODES[mode];
  const els = (r: Row) => [...lineEls(r), ...threadRows(r, mode, at)];
  // A line with a thread is never folded away.
  const plain = (r: Row | undefined) => r?.kind === 'ctx' && threadRows(r, mode, at).length === 0;
  const tbody = document.createElement('tbody');
  const table = document.createElement('table');
  const digits = rows.reduce((max, r) => Math.max(max, String(r.oldNo ?? '').length, String(r.newNo ?? '').length), 0);
  const cols = document.createElement('colgroup');
  for (const numbered of columns) {
    const col = document.createElement('col');
    if (numbered) col.style.width = `calc(${digits}ch + 14px)`;
    cols.append(col);
  }
  table.append(cols, tbody);
  let i = 0;
  while (i < rows.length) {
    const first = rows.at(i);
    if (first && !plain(first)) {
      tbody.append(...els(first));
      i++;
      continue;
    }
    let j = i;
    while (plain(rows[j])) j++;
    const run = rows.slice(i, j);
    const atStart = i === 0;
    const atEnd = j === rows.length;
    if (run.length < FOLD_MIN) {
      for (const r of run) tbody.append(...els(r));
    } else {
      const head = atStart ? 0 : FOLD_KEEP;
      const tail = atEnd ? 0 : FOLD_KEEP;
      for (const r of run.slice(0, head)) tbody.append(...els(r));
      const hidden = run.slice(head, run.length - tail);
      const fold = document.createElement('tr');
      fold.className = 'fold';
      const td = cell('', t('diffFold', { n: hidden.length }));
      td.colSpan = columns.length;
      fold.append(td);
      fold.addEventListener('click', () => fold.replaceWith(...hidden.flatMap(els)));
      tbody.append(fold);
      for (const r of run.slice(run.length - tail)) tbody.append(...els(r));
    }
    i = j;
  }
  return table;
};

export const renderDiff = (
  root: HTMLElement,
  p: DiffPayload,
  { mode = 'split', onMode, onOpenFile, onShowInExplorer, onStepBack, view }: DiffView = {},
): DiffControls => {
  root.replaceChildren();
  const { rows, binary, added, deleted } = parseUnified(p.diff);
  const head = document.createElement('header');
  head.className = 'dh';
  const part = (tag: 'b' | 'span', cls: string, text: string): HTMLElement => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    el.textContent = text;
    return el;
  };
  head.append(
    part('b', '', p.file),
    part('span', '', p.title),
    part('span', 'add-n', `+${added}`),
    part('span', 'del-n', `-${deleted}`),
  );
  const actions = document.createElement('div');
  actions.className = 'dr';
  if (onOpenFile || onShowInExplorer || onStepBack) {
    const notice = part('span', 'open-notice', '');
    notice.setAttribute('role', 'status');
    actions.append(notice);
    if (onStepBack) actions.append(stepBackButton(onStepBack, notice));
    if (onOpenFile) actions.append(fileButton(p, { cls: 'open', label: t('diffOpenFile'), run: onOpenFile }, notice));
    if (onShowInExplorer)
      actions.append(fileButton(p, { cls: 'explorer', label: t('diffShowInExplorer'), run: onShowInExplorer }, notice));
  }
  head.append(actions);
  root.append(head);
  const truncated = p.truncated === true;
  const controls = diffControls({ ...diffShape(p), view: view?.current ?? 'text', mode });
  if (truncated) {
    const w = document.createElement('div');
    w.className = 'msg warn';
    w.textContent =
      view && controls.views === 'rendered-disabled'
        ? `${t('diffTruncated')} ${t('diffRenderedTruncated')}`
        : t('diffTruncated');
    root.append(w);
  }
  if (view && controls.views !== 'none') {
    const reason = truncated ? undefined : t('diffRenderedExcerpt');
    actions.append(viewButtons(controls, { onView: view.onView, reason }));
  }
  if (onMode && controls.layout !== 'fixed') {
    const dl = document.createElement('div');
    dl.className = 'dl modes';
    for (const m of ['split', 'unified'] as const) {
      const btn = document.createElement('button');
      btn.dataset.mode = m;
      btn.textContent = t(MODES[m].label);
      btn.addEventListener('click', () => onMode(m));
      dl.append(btn);
    }
    actions.append(dl);
    markMode(root, mode);
  }
  const placed = placeThreads(p.threads ?? [], rows);
  const at: ThreadsAt = new Map(placed.lines.map((l) => [lineKey(l.side, l.line), l.threads]));
  // Threads belong to lines: the rendered views have none.
  if ((controls.body === 'table' || controls.body === 'message') && placed.top.length > 0) {
    const top = threadList(placed.top);
    top.classList.add('thread-top');
    root.append(top);
  }
  const bodyEl = (): HTMLElement => {
    switch (controls.body) {
      case 'message': {
        const m = document.createElement('div');
        m.className = 'msg';
        m.textContent = binary ? t('diffBinary') : t('diffNone');
        return m;
      }
      case 'table':
        return lineTable(rows, mode, at);
      case 'document':
        return isHtml(p.file)
          ? renderedHtmlDiff(rows, p)
          : renderedDiff(rows, p.images, {
              mathHighlight: p.mathHighlight !== false,
              diagramHighlight: p.diagramHighlight === true,
              foldInBlock: p.foldInBlock !== false,
              diffStyle: mode,
            });
      case 'pictures':
        return imageDiff(p, MODES[mode].stacked);
    }
  };
  root.append(bodyEl());
  return controls;
};
