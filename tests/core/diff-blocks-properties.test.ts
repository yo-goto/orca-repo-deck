import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { diffSides, foldRows, frontmatterLength, pairBlocks, pairByKey, type Block } from '../../src/core/diff/blocks';
import type { Row } from '../../src/core/diff/diff';

const source = fc.constantFrom('# h', '# i', 'a', 'b', 'c');

// One line per block; an edit script keeps, deletes or inserts lines, as git's full-context diff does.
const scripts = fc.array(fc.record({ mark: fc.constantFrom(' ', '-', '+'), source }), { maxLength: 30 });

type Edit = {
  readonly mark: string;
  readonly source: string;
};

const versions = (script: readonly Edit[]) => {
  const before: Block[] = [];
  const after: Block[] = [];
  const lines: Row[] = [];
  const add = (list: Block[], text: string): number =>
    list.push({ line: list.length + 1, kind: text.startsWith('#') ? 'heading' : 'paragraph', source: text });
  for (const { mark, source: text } of script) {
    const oldNo = mark === '+' ? undefined : add(before, text);
    const newNo = mark === '-' ? undefined : add(after, text);
    const kind = mark === ' ' ? 'ctx' : mark === '-' ? 'del' : 'add';
    lines.push({ kind, oldNo, newNo, oldText: text, newText: text });
  }
  return { before, after, lines };
};

test('invariant: rendered-blocks-complete: every block of both versions appears once and in order', () => {
  fc.assert(
    fc.property(scripts, (script) => {
      const { before, after, lines } = versions(script);
      const rows = pairBlocks({ before, after }, lines);
      assert.deepEqual(
        rows.flatMap((r) => (r.type === 'added' ? [] : [r.before])),
        before,
      );
      assert.deepEqual(
        rows.flatMap((r) => (r.type === 'removed' ? [] : [r.after])),
        after,
      );
      for (const r of rows) {
        if (r.type === 'same') assert.equal(r.before.source, r.after.source);
        if (r.type === 'changed') assert.notEqual(r.before.source, r.after.source);
      }
    }),
  );
});

test('invariant: rendered-folds-keep-changes: folding drops nothing and never hides a change', () => {
  fc.assert(
    fc.property(scripts, (script) => {
      const { before, after, lines } = versions(script);
      const rows = pairBlocks({ before, after }, lines);
      const segments = foldRows(rows);
      assert.deepEqual(
        segments.flatMap((s) => s.rows),
        rows,
      );
      for (const s of segments) if (s.folded) assert.ok(s.rows.every((r) => r.type === 'same'));
    }),
  );
});

test('invariant: rendered-sides-rebuild-versions: each side joins the lines of its version', () => {
  fc.assert(
    fc.property(scripts, (script) => {
      const { before, after, lines } = versions(script);
      const joined = (list: readonly Block[]) => (list.length === 0 ? undefined : list.map((b) => b.source).join('\n'));
      assert.deepEqual(diffSides(lines), { before: joined(before), after: joined(after) });
    }),
  );
});

test('invariant: rendered-frontmatter-is-closed: a length is 0 or ends on the closing fence', () => {
  fc.assert(
    fc.property(fc.array(fc.constantFrom('---', 'a', ''), { maxLength: 8 }), (lines) => {
      const n = frontmatterLength(lines);
      if (n === 0) return;
      assert.equal(lines[0], '---');
      assert.equal(lines[n - 1], '---');
      assert.ok(!lines.slice(1, n - 1).includes('---'));
    }),
  );
});

const keys = fc.constantFrom('x', 'y', 'z');

test('invariant: block-key: blocks pair as unchanged exactly when their keys match', () => {
  fc.assert(
    fc.property(
      fc.array(fc.record({ key: keys, source }), { maxLength: 8 }),
      fc.array(fc.record({ key: keys, source }), { maxLength: 8 }),
      (old, next) => {
        const make = (list: readonly { key: string; source: string }[]): Block[] =>
          list.map((b, i) => ({ line: i + 1, kind: 'paragraph', source: b.source, key: b.key }));
        const rows = pairBlocks({ before: make(old), after: make(next) }, []);
        for (const r of rows) {
          if (r.type === 'same') assert.equal(r.before.key, r.after.key);
          if (r.type === 'changed') assert.notEqual(r.before.key, r.after.key);
        }
      },
    ),
  );
});

test('invariant: pair-by-key-complete: pairing by key keeps every block once and in order, and calls the same only what reads the same', () => {
  const lists = fc.array(fc.record({ source, images: fc.constantFrom(undefined, 'one', 'two') }), { maxLength: 8 });
  const make = (list: readonly { source: string; images: string | undefined }[]): Block[] =>
    list.map(({ source: text, images }, i) => ({
      line: i + 1,
      kind: 'list_item',
      source: text,
      ...(images === undefined ? {} : { images }),
    }));
  fc.assert(
    fc.property(lists, lists, (old, next) => {
      const [before, after] = [make(old), make(next)];
      const rows = pairByKey({ before, after }) ?? [];
      assert.deepEqual(
        rows.flatMap((r) => (r.type === 'added' ? [] : [r.before])),
        before,
      );
      assert.deepEqual(
        rows.flatMap((r) => (r.type === 'removed' ? [] : [r.after])),
        after,
      );
      for (const r of rows)
        if (r.type === 'same' || r.type === 'changed')
          assert.equal(r.before.source === r.after.source && r.before.images === r.after.images, r.type === 'same');
    }),
  );
});
