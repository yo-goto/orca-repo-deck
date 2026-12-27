import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

const workflow = readFileSync(new URL('../../.github/workflows/release.yml', import.meta.url), 'utf8');

const TRIGGER_AND_PERMISSIONS = `on:
  push:
    tags:
      - 'v[0-9]*.[0-9]*.[0-9]*'
permissions:
  contents: write
`;

// The tag push is the user's approval to publish, so no other event may start a release.
// No action runs in the job, so a compromised third-party action cannot use the write permission.
test('release workflow: runs on version tags only with contents write and no third-party actions', () => {
  assert.ok(
    workflow.includes(TRIGGER_AND_PERMISSIONS),
    'the trigger and permissions are exactly the version tag push and contents write',
  );
  assert.equal(
    workflow.split('\n').some((line) => /^\s*(-\s+)?uses:/.test(line)),
    false,
    'no uses:',
  );
});
