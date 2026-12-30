import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  columnStep,
  dragColumn,
  dragPane,
  lanesColumn,
  menuPosition,
  pointMenuPosition,
  stepPane,
  themeOf,
  themeOfClasses,
  tipPosition,
} from '../../src/core/panel/place';

const view = { width: 300, height: 400 };
const size = { width: 120, height: 60 };
const topLeft = { left: 0, right: 20, top: 10, bottom: 25 };
const bottomRight = { left: 250, right: 280, top: 380, bottom: 395 };

test('stepPane: arrows move the split within its limits, other keys do nothing', () => {
  assert.equal(stepPane(0.5, 'ArrowDown'), 0.55);
  assert.equal(stepPane(0.1, 'ArrowUp'), 0.1);
  assert.equal(stepPane(0.9, 'ArrowDown'), 0.9);
  assert.equal(stepPane(0.5, 'Enter'), undefined);
});

test('stepPane: a pane below its splitter grows when the splitter moves up', () => {
  assert.equal(stepPane(0.5, 'ArrowUp', 'above'), 0.55);
  assert.equal(stepPane(0.5, 'ArrowDown', 'above'), 0.45);
  assert.equal(stepPane(0.5, 'ArrowDown', 'below'), 0.55);
});

test('dragPane: keeps both panes at least the minimum height', () => {
  assert.equal(dragPane({ start: 200, moved: 100, total: 400, minPx: 80 }), 0.75);
  assert.equal(dragPane({ start: 200, moved: -500, total: 400, minPx: 80 }), 0.2);
  assert.equal(dragPane({ start: 200, moved: 500, total: 400, minPx: 80 }), 0.8);
  assert.equal(dragPane({ start: 80, moved: 0, total: 160, minPx: 80 }), undefined);
});

test('menuPosition: below the anchor, or above it when there is no room, inside the view', () => {
  assert.deepEqual(menuPosition(topLeft, size, view), { left: 4, top: 27 });
  assert.deepEqual(menuPosition(bottomRight, size, view), { left: 160, top: 318 });
});

test('pointMenuPosition: right of and below the pointer, flipped where there is no room, inside the view', () => {
  assert.deepEqual(pointMenuPosition({ x: 10, y: 20 }, size, view), { left: 10, top: 20 });
  assert.deepEqual(pointMenuPosition({ x: 250, y: 380 }, size, view), { left: 130, top: 320 });
  assert.deepEqual(pointMenuPosition({ x: 100, y: 30 }, { width: 400, height: 500 }, view), { left: 4, top: 4 });
});

test('tipPosition: below the anchor, or above it when there is no room, inside the view', () => {
  assert.deepEqual(tipPosition(topLeft, size, view), { left: 4, top: 31 });
  assert.deepEqual(tipPosition(bottomRight, size, view), { left: 176, top: 314 });
});

test('themeOf: judged from the background luminance', () => {
  assert.equal(themeOf('rgb(10, 10, 10)'), 'dark');
  assert.equal(themeOf('rgba(250 250 250 / 1)'), 'light');
  assert.equal(themeOf('transparent'), undefined);
});

test('themeOfClasses: reads the class Orca puts on the root, among any other classes', () => {
  fc.assert(
    fc.property(
      fc.array(fc.string().filter((c) => c !== 'dark' && c !== 'light')),
      fc.constantFrom('dark', 'light'),
      fc.nat(),
      (others, theme, at) => {
        assert.equal(themeOfClasses(others), undefined);
        const i = at % (others.length + 1);
        assert.equal(themeOfClasses([...others.slice(0, i), theme, ...others.slice(i)]), theme);
      },
    ),
  );
});

test('columnStep: the left and right arrows move the splitter, other keys do nothing', () => {
  assert.equal(columnStep('ArrowLeft'), -16);
  assert.equal(columnStep('ArrowRight'), 16);
  assert.equal(columnStep('ArrowUp'), undefined);
});

test('dragColumn: the subjects keep their room and the lanes their minimum', () => {
  const drag = (moved: number, graph = 1000) => dragColumn({ start: 120, moved, total: 360, graph });
  assert.equal(drag(30), 150);
  assert.equal(drag(-500), 32);
  assert.equal(drag(500), 280);
  assert.equal(dragColumn({ start: 32, moved: 0, total: 112, graph: 1000 }), undefined);
});

test('dragColumn: the lanes column is not widened past the graph', () => {
  assert.equal(dragColumn({ start: 120, moved: 500, total: 360, graph: 200 }), 200);
});

test('lanesColumn: a graph up to 120px takes its own width and cannot be resized', () => {
  assert.deepEqual(lanesColumn(56, undefined), { width: 56, resizable: false });
  assert.deepEqual(lanesColumn(120, 40), { width: 120, resizable: false });
});

test('lanesColumn: a wider graph can be resized, from 120px or the saved width', () => {
  assert.deepEqual(lanesColumn(216, undefined), { width: 120, resizable: true });
  assert.deepEqual(lanesColumn(216, 40), { width: 40, resizable: true });
  assert.deepEqual(lanesColumn(216, 300), { width: 216, resizable: true });
});
