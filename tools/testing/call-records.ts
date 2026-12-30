import { readFileSync } from 'node:fs';

import type { CallEntry, CallRecord, Outcome } from '../../tests/call-log/call-log.ts';

import { isRecord } from './record.ts';

const isOutcome = (value: unknown): value is Outcome => value === 'ok' || value === 'refused' || value === 'threw';

const toRequest = (value: unknown): CallRecord | undefined => {
  if (!isRecord(value) || typeof value.name !== 'string') return undefined;
  const { name, path, outcome } = value;
  return { name, ...(typeof path === 'string' ? { path } : {}), ...(isOutcome(outcome) ? { outcome } : {}) };
};

// Reads the JSON Lines file that tests/call-log/record-calls.ts writes.
export const readCallEntries = (input: string): readonly CallEntry[] =>
  readFileSync(input, 'utf8')
    .split('\n')
    .flatMap((line, index): readonly CallEntry[] => {
      if (line.trim() === '') return [];
      const entry: unknown = JSON.parse(line);
      if (
        !isRecord(entry) ||
        typeof entry.file !== 'string' ||
        typeof entry.test !== 'string' ||
        !Array.isArray(entry.requests)
      ) {
        throw new Error(`Invalid call record at line ${index + 1}`);
      }
      const requests = entry.requests.map(toRequest);
      const valid = requests.filter((request) => request !== undefined);
      if (valid.length !== requests.length) {
        throw new Error(`Invalid call record at line ${index + 1}: requests must be {name, path?, outcome?} objects`);
      }
      return [{ file: entry.file, test: entry.test, requests: valid }];
    });
