import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

// happy-dom lays nothing out: the header is `width` wide, and each box has the width this file gives it.
let width = 400;
const observed = new Set<Element>();
let observerCallback: (entries: { target: Element }[]) => void = () => {};

class FakeResizeObserver {
  constructor(callback: (entries: { target: Element }[]) => void) {
    observerCallback = callback;
  }
  observe(target: Element): void {
    observed.add(target);
    // a browser reports the size of an element once it starts observing it
    queueMicrotask(() => observerCallback([{ target }]));
  }
  unobserve(target: Element): void {
    observed.delete(target);
  }
}

const resize = (to: number): void => {
  width = to;
  observerCallback([...observed].filter((el) => el.isConnected).map((target) => ({ target })));
};

const boxWidth = (el: Element): number => {
  if (el.hasAttribute('hidden')) return 0;
  if (el.classList.contains('cnt')) return (el.textContent?.length ?? 0) * 6;
  if (el.classList.contains('pane-grip')) return 14;
  if (el.classList.contains('count-btn')) return 36;
  if (el.classList.contains('btn')) return 22;
  return 0;
};

let panel: MountedPanel;
beforeAll(async () => {
  (globalThis as Record<string, unknown>).ResizeObserver = FakeResizeObserver;
  let proto = Object.getPrototypeOf(new Window().document.createElement('div')) as object;
  while (!Object.getOwnPropertyDescriptor(proto, 'clientWidth')) proto = Object.getPrototypeOf(proto) as object;
  Object.defineProperty(proto, 'clientWidth', { configurable: true, get: () => width });
  Object.defineProperty(proto, 'offsetWidth', {
    configurable: true,
    get(this: Element) {
      return boxWidth(this);
    },
  });
  panel = await mountPanel(Window, 'headerAllIndicators');
});
afterAll(() => panel.close());

const head = (): Element => panel.document.querySelector('.pane-repos .pane-head')!;
const overflow = (): Element | null => head().querySelector('button[aria-label="More actions"]');
const shown = (label: string): boolean => {
  const button = head().querySelector(`button[aria-label^="${label}"]`);
  return button !== null && !button.hasAttribute('hidden');
};
const menuLabels = (): string[] =>
  [...panel.document.querySelectorAll('.menu [role^="menuitem"]')].map((el) => el.textContent ?? '');
const FOLD_ORDER = ['hidden', 'skipped', 'view', 'search'] as const;
const buttonFor = { hidden: '2 hidden', skipped: '2 skipped', view: 'View', search: 'Search repos' } as const;
const foldedNow = (): string[] => FOLD_ORDER.filter((key) => !shown(buttonFor[key]));

test('header: nothing folds, and there is no … button, while the header is wide enough', () => {
  resize(600);
  assert.deepEqual(foldedNow(), []);
  assert.ok(overflow() === null || overflow()!.hasAttribute('hidden'));
});

test('header: buttons fold into the … button as the header narrows, the hidden counter first and the search last', () => {
  const seen: string[][] = [];
  for (let w = 600; w >= 120; w -= 5) {
    resize(w);
    seen.push(foldedNow());
  }
  const sizes = seen.map((folded) => folded.length);
  assert.deepEqual(
    sizes,
    [...sizes].sort((a, b) => a - b),
    'a narrower header never shows more',
  );
  for (const folded of seen) assert.deepEqual(folded, FOLD_ORDER.slice(0, folded.length));
  assert.ok(sizes.includes(1) && sizes.includes(4), 'the sweep reaches the first fold and the last');
  assert.ok(overflow() !== null && !overflow()!.hasAttribute('hidden'));
});

test('header: the buttons of the refresh menu and the attention button never fold', () => {
  resize(120);
  assert.ok(shown('Refresh all repos'));
  assert.ok(shown('Refresh and fetch menu'));
  assert.ok(head().querySelector('.attn-btn:not([hidden])'));
});

test('header: the … menu reaches every folded action', async () => {
  resize(120);
  await panel.click(overflow());
  const labels = menuLabels();
  assert.ok(labels.some((l) => l.includes('Search repos')));
  assert.ok(labels.some((l) => l.includes('2 skipped')));
  assert.ok(labels.some((l) => l.includes('2 hidden')));
  assert.ok(labels.some((l) => l.includes('Only with changes')));
  assert.ok(labels.some((l) => l.includes('Only bookmarked')));
  assert.ok(labels.some((l) => l.includes('Tree by folder')));
});

test('header: choosing an action in the … menu does what its button does', async () => {
  resize(120);
  await panel.click(overflow());
  await panel.click(
    [...panel.document.querySelectorAll('.menu [role^="menuitem"]')].find((el) =>
      el.textContent?.includes('Search repos'),
    ) ?? null,
  );
  assert.ok(panel.document.querySelector('.pane-repos .pane-lead input'));
  await panel.click(overflow());
  const item = () =>
    [...panel.document.querySelectorAll('.menu [role="menuitemcheckbox"]')].find((el) =>
      el.textContent?.includes('Only with changes'),
    );
  assert.equal(item()?.getAttribute('aria-checked'), 'false');
  await panel.click(item() ?? null);
  assert.equal(panel.storage.get('onlyDirty'), true);
  await panel.click(overflow());
  assert.equal(item()?.getAttribute('aria-checked'), 'true');
  await panel.click(item() ?? null);
});

test('header: the … button has a dot only while the skipped counter is folded', () => {
  const seen = new Set<string>();
  for (let w = 600; w >= 120; w -= 5) {
    resize(w);
    if (overflow() === null || overflow()!.hasAttribute('hidden')) continue;
    const dot = overflow()!.classList.contains('has-dot');
    assert.equal(dot, foldedNow().includes('skipped'), `at ${w}px`);
    seen.add(dot ? 'dot' : 'no dot');
  }
  assert.deepEqual([...seen].sort(), ['dot', 'no dot'], 'the sweep shows the … button both with a dot and without');
});

test('header: widening the header brings the folded buttons back, and the … button goes', () => {
  resize(120);
  assert.equal(foldedNow().length, 4);
  resize(600);
  assert.deepEqual(foldedNow(), []);
  assert.ok(overflow() === null || overflow()!.hasAttribute('hidden'));
});

test('header: the count takes its short form before any button folds, and the tooltip keeps the whole', async () => {
  resize(600);
  await panel.click(head().querySelector('.attn-btn'));
  const count = () => head().querySelector('.pane-toggle .cnt')!;
  assert.match(count().textContent ?? '', /^\d+ \/ \d+$/);
  const whole = count().textContent;
  let seen: { w: number; text: string | null; folded: number } | undefined;
  for (let w = 600; w >= 120 && seen === undefined; w -= 1) {
    resize(w);
    if (!/ \/ /.test(count().textContent ?? '')) seen = { w, text: count().textContent, folded: foldedNow().length };
  }
  assert.ok(seen !== undefined);
  assert.match(seen.text ?? '', /^\d+$/);
  assert.equal(seen.folded, 0, 'no button had folded when the count shrank');
  assert.equal(count().getAttribute('title'), whole);
  resize(600);
  assert.equal(count().textContent, whole);
  await panel.click(head().querySelector('.attn-btn'));
});

test('header: every action in the … menu starts with the same check column, so the labels line up', async () => {
  resize(120);
  await panel.click(overflow());
  const items = [...panel.document.querySelectorAll('.menu .menu-item')];
  assert.ok(items.length >= 5);
  for (const el of items)
    assert.ok(el.firstElementChild?.classList.contains('menu-check') === true, el.textContent ?? '');
});

const menuItemNamed = (text: string): Element | null =>
  [...panel.document.querySelectorAll('.menu [role^="menuitem"]')].find((el) => el.textContent?.includes(text)) ?? null;

test('header: the skipped action of the … menu shows and dismisses the skipped notice, as its counter does', async () => {
  resize(120);
  const notice = () => panel.document.querySelector('.header .notice.warn');
  const before = notice() !== null;
  await panel.click(overflow());
  await panel.click(menuItemNamed('2 skipped'));
  assert.equal(notice() !== null, !before);
  resize(120);
  await panel.click(overflow());
  await panel.click(menuItemNamed('2 skipped'));
  assert.equal(notice() !== null, before);
});

test('header: the hidden action of the … menu shows the hidden repos and is checked while they show', async () => {
  resize(120);
  const hiddenRows = () => panel.document.querySelectorAll('.pane-repos .row.repo.hidden').length;
  assert.equal(hiddenRows(), 0);
  await panel.click(overflow());
  assert.equal(menuItemNamed('2 hidden')?.getAttribute('aria-checked'), 'false');
  await panel.click(menuItemNamed('2 hidden'));
  assert.ok(hiddenRows() > 0);
  resize(120);
  await panel.click(overflow());
  assert.equal(menuItemNamed('2 hidden')?.getAttribute('aria-checked'), 'true');
  await panel.click(menuItemNamed('2 hidden'));
  assert.equal(hiddenRows(), 0);
});
