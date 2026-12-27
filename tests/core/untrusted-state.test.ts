import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { Revocation } from '../../src/protocol/trust';

import { initialState, update, type Msg, type PanelState } from '../../src/core/panel/model';
import { untrustedShown } from '../../src/core/panel/untrusted';

const RULES: readonly Revocation[] = [
  { scope: 'repo', path: '/w/a' },
  { scope: 'tree', path: '/w/b' },
];
const run = (...msgs: Msg[]): PanelState => msgs.reduce(update, initialState);
const loaded = (rules: readonly Revocation[]): Msg => ({ type: 'revocationsLoaded', rules });

test('untrusted state: nothing is shown before the rules are read', () => {
  assert.equal(untrustedShown(initialState), false);
});

test('untrusted state: the button shows while there is a rule, and not for an empty list', () => {
  assert.equal(untrustedShown(run(loaded(RULES))), true);
  assert.equal(untrustedShown(run(loaded([]))), false);
});

test('untrusted state: the toggle opens and closes the list', () => {
  const open = run(loaded(RULES), { type: 'untrustedToggle' });
  assert.equal(open.untrustedOpen, true);
  assert.equal(update(open, { type: 'untrustedToggle' }).untrustedOpen, false);
});

test('untrusted state: the toggle does nothing while there is nothing to list', () => {
  assert.equal(run({ type: 'untrustedToggle' }).untrustedOpen, false);
  assert.equal(run(loaded([]), { type: 'untrustedToggle' }).untrustedOpen, false);
});

test('untrusted state: the open list closes when the last rule is gone', () => {
  const s = run(loaded(RULES), { type: 'untrustedToggle' }, loaded([]));
  assert.equal(s.untrustedOpen, false);
  assert.equal(untrustedShown(s), false);
});

test('untrusted state: the open list stays open while a rule is left', () => {
  assert.equal(run(loaded(RULES), { type: 'untrustedToggle' }, loaded(RULES.slice(1))).untrustedOpen, true);
});

test('untrusted state: a failed read still shows the button so that the failure can be seen', () => {
  const s = run({ type: 'revocationsFailed', message: 'invalid revoked trust setting' });
  assert.equal(untrustedShown(s), true);
  assert.deepEqual(s.revocations, { type: 'failed', message: 'invalid revoked trust setting' });
});

test('untrusted state: a failed read keeps the rules read before', () => {
  const s = run(loaded(RULES), { type: 'revocationsFailed', message: 'x' });
  assert.deepEqual(s.revocations, { type: 'ready', value: RULES });
});
