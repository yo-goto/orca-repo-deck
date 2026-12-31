import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { showsIgnored } from '../../src/core/panel/model';
import { parsePrefs, parseViewSettings } from '../../src/core/panel/prefs';

test('invariant: ignored-toggle-wins-over-setting: a pressed button decides, the setting only fills in before it', () => {
  fc.assert(
    fc.property(fc.option(fc.boolean(), { nil: undefined }), fc.boolean(), (button, byDefault) => {
      const shown = showsIgnored({ showIgnored: button, ignoredByDefault: byDefault });
      if (button === undefined) assert.equal(shown, byDefault);
      else assert.equal(shown, button);
    }),
  );
});

test('invariant: ignored-toggle-reads-only-its-own-values: anything stored that is not a boolean leaves the button unpressed', () => {
  fc.assert(
    fc.property(fc.anything(), (stored) => {
      const pressed = parsePrefs({ showIgnored: stored }).showIgnored;
      assert.equal(pressed, typeof stored === 'boolean' ? stored : undefined);
    }),
  );
});

test('invariant: ignored-setting-is-on-only-when-on: no other value of the setting lists ignored entries', () => {
  fc.assert(
    fc.property(fc.anything(), (value) => {
      assert.equal(parseViewSettings({ showIgnored: value }).ignoredByDefault, value === 'on');
    }),
  );
});
