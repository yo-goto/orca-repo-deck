import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { test } from 'vitest';

const win = new Window();
const g = globalThis as Record<string, unknown>;
g.window = win;
g.document = win.document;

const { iconBtn } = await import('../../src/panel/dom');

const base = { icon: 'chevronDown', title: 'Load 300 more commits', onclick: () => undefined } as const;

test('icon button: a label is shown after the icon and the name stays the title', () => {
  const b = iconBtn({ ...base, label: 'Load more' });
  assert.equal(b.textContent, 'Load more');
  assert.equal(b.getAttribute('aria-label'), 'Load 300 more commits');
  assert.equal(b.classList.contains('ico-labelled'), true);
  assert.equal(iconBtn(base).classList.contains('ico-labelled'), false);
  assert.equal(iconBtn(base).textContent, '');
});

test('icon button: while busy it turns the busy icon, and the label stays', () => {
  const busy = iconBtn({ ...base, busyIcon: 'refresh', label: 'Load more', progress: 'busy' });
  assert.equal(busy.textContent, 'Load more');
  assert.equal(busy.getAttribute('aria-busy'), 'true');
  const turning = String(busy.querySelector('.ico-turn')?.innerHTML);
  const own = String(iconBtn({ ...base, progress: 'busy' }).querySelector('.ico-turn')?.innerHTML);
  const refresh = String(iconBtn({ ...base, icon: 'refresh' }).querySelector('svg')?.outerHTML);
  assert.equal(turning, refresh);
  assert.notEqual(turning, own);
});
