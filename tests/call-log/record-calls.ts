import { appendFileSync } from 'node:fs';
import { relative } from 'node:path';
import { afterEach, beforeEach } from 'vitest';

import { callLog } from './call-log';

// Set PROTOCOL_CALLS_OUT to a file to record, per test, the requests the panel and the editor sent
// (read by tools/testing/protocol-coverage.mjs). Importing this module registers the hooks.
const callsOut = process.env.PROTOCOL_CALLS_OUT;
if (callsOut !== undefined && callsOut !== '') {
  beforeEach(() => callLog.discard());
  afterEach(({ task }) => {
    const entry = callLog.take({ file: relative(process.cwd(), task.file.filepath), test: task.name });
    if (entry.requests.length > 0) appendFileSync(callsOut, `${JSON.stringify(entry)}\n`);
  });
}

// Runs one request of a fake `orca.plugin.request` and records it with how it ended.
export const recorded = async <T>(name: string, input: unknown, respond: () => Promise<T> | T): Promise<T> => {
  const handle = callLog.record(name, input);
  try {
    const response = await respond();
    handle.returned(response);
    return response;
  } catch (error) {
    handle.threw();
    throw error;
  }
};
