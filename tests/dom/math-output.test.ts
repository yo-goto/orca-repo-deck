import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { test, vi } from 'vitest';

// The engine is replaced by one that writes hostile output: what is left of it is `drawMath`'s doing.
vi.mock('../../vendor/markdown.js', () => ({
  temml: {
    renderToString: () =>
      [
        '<math onclick="x()"><mi href="javascript:x()">a</mi>',
        '<script>x()</script><img src="https://e.test/a.png" onerror="x()"><style>@import "https://e.test/a.css"</style>',
        '<mrow style="background:url(https://e.test/a.png)" data-keep="1"><mo>+</mo></mrow></math>',
      ].join(''),
  },
}));

const win = new Window();
const g = globalThis as Record<string, unknown>;
g.document = win.document;

const { drawMath } = await import('../../src/dom/math');

test('math: drops whatever the engine writes that could run or load', () => {
  const content = document.createElement('template');
  content.innerHTML = '<span class="md-math" data-display="inline">x</span>';
  drawMath(content.content);
  const math = content.content.querySelector('math');
  assert.deepEqual(
    [
      ['script', 'img', 'style'].map((tag) => content.content.querySelectorAll(tag).length),
      [math?.hasAttribute('onclick'), math?.querySelector('mi')?.hasAttribute('href')],
      content.content.querySelector('mrow')?.hasAttribute('style'),
      content.content.querySelector('mrow')?.getAttribute('data-keep'),
    ],
    [[0, 0, 0], [false, false], false, '1'],
  );
});
