import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { openTabs } from '../../src/core/repo/render';

const maybe = fc.oneof(fc.string(), fc.anything());
const tab = fc.record({ browserPageId: maybe, unifiedTabId: maybe, url: maybe }, { requiredKeys: [] });

test('invariant: browser-tabs-parse-total: any answer of the CLI reads as a list of tabs that exist', () => {
  fc.assert(
    fc.property(fc.oneof(fc.anything(), fc.record({ result: fc.record({ tabs: fc.array(tab) }) })), (raw) => {
      for (const t of openTabs(raw)) {
        assert.equal(typeof t.pageId, 'string');
        assert.equal(typeof t.url, 'string');
      }
    }),
  );
});
