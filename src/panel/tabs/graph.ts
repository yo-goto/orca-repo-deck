import { type GraphCommit, type ReadableRepo } from '../../protocol/protocol';

import { focusScroll, scrollToKeepRow } from '../../core/graph/focus';
import { colourLike, layoutGraph, type GraphLayout } from '../../core/graph/layout';
import { stepMatch } from '../../core/graph/search';
import {
  graphTabView,
  rowRefs,
  switchTarget,
  type BranchOption,
  type Found,
  type GraphLine as GraphTabLine,
  type GraphTabView,
} from '../../core/panel/graph-tab';
import { PANE_KEYS } from '../../core/panel/panes';
import { lanesColumn } from '../../core/panel/place';

import { renderGraphSvg } from '../../dom/graph-svg';

import { copyHash } from '../actions';
import { type Child, h, btn, muted, checkbox } from '../dom';
import { fmtDate } from '../format';
import { graphSearchBox } from '../list-tools';
import { loadGraph } from '../loaders';
import { openPopup } from '../menu';
import { setPref } from '../persist';
import { closing, menuButton } from '../row-menu';
import { req } from '../rpc';
import { columnSplitter } from '../splitter';
import { t, GRAPH_PAGE, S, dispatch, knownBranches, msg, renderNow } from '../state';
import { switchPrompt } from '../switch';

import { refLabel } from './commit-detail';

const GRAPH_ROW = 24;

type ReadyView = Extract<GraphTabView, { readonly type: 'ready' }>;

type LineOptions = {
  readonly cls: string;
  readonly hash: string | undefined;
  readonly onclick: () => void;
  readonly onmenu: ((e: MouseEvent) => void) | undefined;
  readonly title: string;
};

/** SVG already built for the layout: reused until the layout changes. */
let drawn: { readonly key: string; readonly layout: GraphLayout; readonly svg: SVGSVGElement } | undefined;

/** The match the search stands on. It starts again from the first match when the text changes. */
let searchCursor = { query: '', index: 0 };

const cursorFor = (query: string): number => (searchCursor.query === query ? searchCursor.index : 0);

const stepSearch = (v: ReadyView, back: boolean): void => {
  const index = stepMatch({
    count: v.search.matches,
    current: v.search.position ?? 0,
    direction: back ? 'previous' : 'next',
  });
  if (index === undefined) return;
  searchCursor = { query: S.query.graph, index };
  renderNow();
  document.querySelector<HTMLElement>('.glane.gfocus')?.scrollIntoView({ block: 'nearest' });
};

type OpenRowPlace = { readonly hash: string; readonly index: number; readonly scrollTop: number };

/** Where the opened commit stands in the drawn graph, to bring it back there once the rows around it change. */
const openRowPlace = (): OpenRowPlace | undefined => {
  const scroller = document.querySelector<HTMLElement>('.gscroll');
  const lanes = [...document.querySelectorAll<HTMLElement>('.glane')];
  const index = lanes.findIndex((el) => el.classList.contains('cur'));
  const hash = lanes[index]?.dataset.hash;
  if (scroller === null || hash === undefined) return undefined;
  return { hash, index, scrollTop: scroller.scrollTop };
};

/** Scrolls the redrawn graph so that the commit stands as far from the top of the view as it did at `place`. */
const keepOpenRow = (place: OpenRowPlace): void => {
  const scroller = document.querySelector<HTMLElement>('.gscroll');
  const to = [...document.querySelectorAll<HTMLElement>('.glane')].findIndex((el) => el.dataset.hash === place.hash);
  if (scroller === null || to < 0) return;
  scroller.scrollTop = scrollToKeepRow({ from: place, to, rowHeight: GRAPH_ROW });
};

const countLabel = (v: ReadyView): string => {
  if (S.query.graph.trim() === '') return '';
  return v.search.position === undefined
    ? t('graphNoMatch')
    : t('graphMatchCount', { pos: v.search.position + 1, n: v.search.matches });
};

const selectCommit = async (repoPath: string, c: GraphCommit): Promise<void> => {
  const session = S.graph?.session;
  if (session === undefined) return;
  dispatch({ type: 'commitOpen', hash: c.hash });
  dispatch({ type: 'section', key: PANE_KEYS.commit, closed: false });
  // The commit pane takes height from the graph: draw it first, then scroll the commit into what is left.
  renderNow();
  focusCommit(c.hash);
  try {
    const detail = await req('commit.detail', { path: repoPath, hash: c.hash });
    dispatch({ type: 'commitLoaded', session, hash: c.hash, detail });
  } catch (e) {
    dispatch({ type: 'commitFailed', session, hash: c.hash, error: t('commitErr', { msg: msg(e) }) });
  }
};

const focusCommit = (hash: string): void => {
  const scroller = document.querySelector<HTMLElement>('.gscroll');
  const lanes = document.querySelector<HTMLElement>('.glanes');
  const row = [...document.querySelectorAll<HTMLElement>('.glane')].findIndex((el) => el.dataset.hash === hash);
  const node = drawn?.layout.nodes[row];
  if (scroller === null || lanes === null || node === undefined) return;
  const view = { width: lanes.clientWidth, height: scroller.clientHeight, top: scroller.scrollTop };
  const to = focusScroll(node, view, GRAPH_ROW);
  lanes.scrollLeft = to.left;
  // Without a layout there is no height to fit the row into.
  if (view.height > 0) scroller.scrollTop = to.top;
};

const branchOptionLabel = (label: BranchOption['label']): string => {
  if (label.type === 'all') return t('allBranches');
  if (label.type === 'named') return label.name;
  return t('currentBranch', { name: label.branch.type === 'detached' ? t('detached') : label.branch.name });
};

const toolbar = (repo: ReadableRepo, v: ReadyView): HTMLElement =>
  h(
    'div',
    { class: 'hstack gtools' },
    graphSearchBox({
      count: countLabel(v),
      found: v.search.matches > 0,
      filter: v.search.filter,
      onFilter: () => {
        // Back to every commit, the opened one stays where it is in the view; otherwise the current match is brought in.
        const place = v.search.filter ? openRowPlace() : undefined;
        dispatch({ type: 'graphFilter', on: !v.search.filter });
        renderNow();
        if (place) keepOpenRow(place);
        else document.querySelector<HTMLElement>('.glane.gfocus')?.scrollIntoView({ block: 'nearest' });
      },
      onChange: () => {
        // Emptying the box ends the filter: the opened commit stays where it is in the view.
        const place = v.search.filter && !S.graphFilter ? openRowPlace() : undefined;
        searchCursor = { query: S.query.graph, index: 0 };
        renderNow();
        if (place) keepOpenRow(place);
        else document.querySelector<HTMLElement>('.glane.gfocus')?.scrollIntoView({ block: 'nearest' });
      },
      onStep: (back) => {
        stepSearch(v, back);
      },
    }),
    h(
      'span',
      { class: 'select' },
      h(
        'select',
        {
          class: 'btn',
          title: t('tipBranchSel'),
          onchange: (e: Event) => {
            if (e.target instanceof HTMLSelectElement) void loadGraph(repo.path, v.limit, e.target.value);
          },
        },
        ...v.branches.map((b) => h('option', { value: b.value, selected: b.selected }, branchOptionLabel(b.label))),
      ),
    ),
    v.loading && h('span', { class: 'muted' }, t('loading')),
    checkbox(t('remotesLabel'), v.remotes, (on) => {
      setPref('graphRemotes', on);
      void loadGraph(repo.path, v.limit);
    }),
  );

const graphRef = (hash: string, ref: GraphCommit['refs'][number]): HTMLElement => {
  const target = switchTarget(ref, knownBranches());
  if (target === undefined) return refLabel(ref);
  const title = t('tipSwitchBranch', { name: ref.name });
  return h(
    'button',
    {
      class: `ref ${ref.kind} ref-switch`,
      title,
      'aria-label': title,
      'data-key': `ref:${hash}:${ref.kind}:${ref.name}`,
      onclick: (e: Event) => {
        e.stopPropagation();
        dispatch({ type: 'target', branch: target });
      },
    },
    ref.name,
  );
};

const openMoreRefs = (anchor: HTMLElement, refs: readonly GraphCommit['refs'][number][]): void => {
  const { close } = openPopup(
    { anchor },
    t('moreRefs'),
    refs.map((ref) => {
      const target = switchTarget(ref, knownBranches());
      if (target === undefined) return h('div', { class: 'menu-ref' }, refLabel(ref));
      return h(
        'button',
        {
          class: 'menu-item',
          role: 'menuitem',
          title: t('tipSwitchBranch', { name: ref.name }),
          onclick: () => {
            close();
            dispatch({ type: 'target', branch: target });
          },
        },
        refLabel(ref),
        h('span', { class: 'desc' }, 'Switch'),
      );
    }),
  );
};

const openCommitMenu = (e: MouseEvent, repo: ReadableRepo, c: GraphCommit): void => {
  e.preventDefault();
  const back = e.currentTarget instanceof HTMLElement ? e.currentTarget : undefined;
  const popup = openPopup({ x: e.clientX, y: e.clientY, back }, c.hash.slice(0, 7), [
    h('div', { class: 'menu-head mono' }, c.hash.slice(0, 7)),
    menuButton(
      closing({ label: t('menuCopyHash') }, () => void copyHash(repo, c.hash, 'full')),
      () => popup,
    ),
    menuButton(
      closing({ label: t('menuCopyShortHash') }, () => void copyHash(repo, c.hash, 'short')),
      () => popup,
    ),
  ]);
};

const graphRefs = (c: GraphCommit): Child[] => {
  const { shown, hidden } = rowRefs(c.refs);
  if (shown === undefined) return [];
  const names = hidden.map((ref) => ref.name).join(', ');
  return [
    graphRef(c.hash, shown),
    hidden.length > 0 &&
      h(
        'button',
        {
          class: 'ref ref-switch ref-more',
          title: names,
          'aria-label': `${t('moreRefs')}: ${names}`,
          'aria-haspopup': 'menu',
          'data-key': `refs:${c.hash}`,
          onclick: (e: Event) => {
            e.stopPropagation();
            if (e.currentTarget instanceof HTMLElement) openMoreRefs(e.currentTarget, hidden);
          },
        },
        `+${hidden.length}`,
      ),
  ];
};

/** One line of the graph as its two halves, one in each column. */
type LinePair = { readonly lane: HTMLElement; readonly text: HTMLElement };

/** The tooltip of a line, with how many commits its links pass over when they pass over some. */
const withGaps = (title: string, gaps: readonly number[]): string =>
  gaps.length === 0 ? title : `${title}\n${t('graphGapsBelow', { n: gaps.join(', ') })}`;

const graphLine = (line: GraphTabLine, repo: ReadableRepo): LinePair => {
  if (line.type === 'uncommitted')
    return linePair(
      [h('span', { class: 'gsub' }, t('uncommitted')), h('span', { class: 'gmeta' }, t('nFiles', { n: line.files }))],
      {
        cls: 'unc',
        hash: undefined,
        onmenu: undefined,
        onclick: () => {
          setPref('tab', 'changes');
        },
        title: withGaps(t('tipOpenChanges'), line.gaps),
      },
    );
  const c = line.commit;
  return linePair(
    [
      h('span', { class: 'ghash mono' }, c.hash.slice(0, 7)),
      ...graphRefs(c),
      h('span', { class: 'gsub' }, c.subject),
      h('span', { class: 'gmeta' }, c.author),
      h('span', { class: 'gmeta' }, fmtDate(c.at)),
    ],
    {
      cls: `${line.current ? 'cur' : ''} ${foundClass(line.found)}`.trim(),
      hash: c.hash,
      onmenu: (e) => {
        openCommitMenu(e, repo, c);
      },
      onclick: () => void selectCommit(repo.path, c),
      title: withGaps(`${c.hash.slice(0, 7)} · ${c.author} · ${fmtDate(c.at)}`, line.gaps),
    },
  );
};

const foundClass = (found: Found): string => ({ none: '', miss: 'gmiss', hit: 'ghit', focus: 'ghit gfocus' })[found];

/** One band across both columns for each line the search marks, so a marked line reads as one rectangle. */
const stripes = (lines: readonly GraphTabLine[]): HTMLElement[] =>
  lines.flatMap((line, i) => {
    if (line.type !== 'commit' || (line.found !== 'hit' && line.found !== 'focus')) return [];
    const cls = line.found === 'focus' ? 'ghit gfocus' : 'ghit';
    return [h('div', { class: `gstripe ${cls}`, style: `top:${i * GRAPH_ROW}px;height:${GRAPH_ROW}px` })];
  });

const linePair = (children: Child[], { cls, hash, onclick, onmenu, title }: LineOptions): LinePair => {
  const style = `height:${GRAPH_ROW}px`;
  const text = h('div', { class: 'grow ' + cls, style, title, onclick }, ...children);
  // The lanes half is for the pointer only: the keyboard reaches the row through its text half.
  const lane = h('div', {
    class: 'glane ' + cls,
    style,
    title,
    'aria-hidden': 'true',
    ...(hash !== undefined && { 'data-hash': hash }),
  });
  lane.addEventListener('click', onclick);
  if (onmenu !== undefined) for (const el of [lane, text]) el.addEventListener('contextmenu', onmenu);
  const hover = (on: boolean): void => {
    for (const el of [lane, text]) el.classList.toggle('hover', on);
  };
  for (const el of [lane, text]) {
    el.addEventListener('mouseenter', () => hover(true));
    el.addEventListener('mouseleave', () => hover(false));
  }
  return { lane, text };
};

export const viewGraph = (repo: ReadableRepo): HTMLElement => {
  const v = graphTabView({
    graph: S.graph,
    repo,
    branches: knownBranches(),
    remotes: S.graphRemotes,
    search: { query: S.query.graph, cursor: cursorFor(S.query.graph), filter: S.graphFilter },
  });
  const root = h('div', { class: 'stack gfill' });
  if (v.type === 'loading') {
    root.append(muted(t('loading')));
    return root;
  }
  root.append(toolbar(repo, v), ...switchPrompt(repo));
  if (v.notice !== undefined) root.append(h('div', { class: 'notice warn' }, v.notice));

  if (drawn?.key !== v.layout.key) {
    const { rows, full, head } = v.layout;
    const layout = layoutGraph(full === undefined ? rows : colourLike(rows, full, head), head);
    drawn = { key: v.layout.key, layout, svg: renderGraphSvg(layout) };
  }
  const { layout, svg } = drawn;
  const lines = v.lines.map((line) => graphLine(line, repo));
  // The svg is reused between draws, and its nodes are in the order of the lines.
  const rings = [...svg.querySelectorAll('circle.ring')];
  for (const [i, node] of [...svg.querySelectorAll('circle.node')].entries()) {
    const line = v.lines[i];
    const selected = line?.type === 'commit' && line.current;
    node.classList.toggle('sel', selected);
    rings[i]?.classList.toggle('sel', selected);
  }
  const more =
    v.hasMore &&
    h(
      'div',
      { class: 'gmore' },
      btn({ label: t('loadMore', { n: GRAPH_PAGE }), onclick: () => void loadGraph(repo.path, v.limit + GRAPH_PAGE) }),
    );
  const column = lanesColumn(layout.width, S.graphLanesW);
  const lanes = h(
    'div',
    {
      class: 'glanes',
      style: `width:${column.width}px`,
      'data-scroll': `${v.scrollKey}:lanes`,
    },
    h(
      'div',
      { class: 'gtrack', style: `width:${layout.width}px` },
      h('div', { class: 'gsvg', style: `height:${layout.height}px` }, svg),
      ...lines.map((l) => l.lane),
    ),
  );
  const texts = h(
    'div',
    { class: 'gsubjects', 'data-scroll': `${v.scrollKey}:subjects` },
    h('div', { class: 'gtrack' }, ...lines.map((l) => l.text)),
  );
  root.append(
    h(
      'div',
      { class: 'gscroll', 'data-scroll': v.scrollKey },
      h(
        'div',
        { class: 'ginner' },
        ...stripes(v.lines),
        lanes,
        column.resizable ? columnSplitter(lanes, layout.width) : h('div', { class: 'gline' }),
        texts,
      ),
      more,
    ),
  );
  return root;
};
