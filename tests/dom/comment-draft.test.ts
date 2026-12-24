import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { test } from 'vitest';

const win = new Window();
const g = globalThis as Record<string, unknown>;
g.window = win;
g.document = win.document;

const { commentDraft } = await import('../../src/dom/comment-draft');
const { commentTarget } = await import('../../src/core/pr-comment-target');

const label = (view: HTMLElement) => view.querySelector('.comment-draft-label')?.textContent;

test('comment draft: the label names the lines and the side they are on', () => {
  const draft = commentDraft();
  draft.move(commentTarget({ start: 12, end: 12, side: 'additions' }));
  assert.equal(label(draft.view), 'Comment on line 12, after the change');
  draft.move(commentTarget({ start: 14, end: 11, side: 'deletions' }));
  assert.equal(label(draft.view), 'Comment on lines 11–14, before the change');
});

test('comment draft: what was typed stays in the same box when it moves to other lines', () => {
  const draft = commentDraft();
  const box = draft.view;
  draft.move(commentTarget({ start: 3, end: 3, side: 'additions' }));
  const input = box.querySelector('textarea');
  assert.ok(input);
  input.value = 'needs a null check';
  draft.move(commentTarget({ start: 9, end: 10, side: 'additions' }));
  assert.equal(draft.view === box, true);
  assert.equal(box.querySelector('textarea')?.value, 'needs a null check');
});

test('comment draft: a box with text is kept when the selection is cleared and an empty one is not', () => {
  const draft = commentDraft();
  const at = commentTarget({ start: 3, end: 3, side: 'additions' });
  draft.move(at);
  assert.equal(draft.move(undefined), undefined);
  draft.move(at);
  const input = draft.view.querySelector('textarea');
  assert.ok(input);
  input.value = 'x';
  assert.deepEqual(draft.move(undefined), at);
});
