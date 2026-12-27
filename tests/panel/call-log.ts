// How a request ended: `refused` is a response with `ok: false`, `threw` is a request that rejected.
export type Outcome = 'ok' | 'refused' | 'threw';

// What is kept of a request: its name, the repository `path` of the input (nothing else of the input,
// which may hold messages or file contents) and how it ended. A read has no outcome: its response has no `ok`.
export type CallRecord = {
  readonly name: string;
  readonly path?: string;
  readonly outcome?: Outcome;
};

export type CallEntry = {
  readonly file: string;
  readonly test: string;
  readonly requests: readonly CallRecord[];
};

export type TestId = {
  readonly file: string;
  readonly test: string;
};

export type CallHandle = {
  readonly returned: (response: unknown) => void;
  readonly threw: () => void;
};

export type CallLog = {
  readonly record: (name: string, input?: unknown) => CallHandle;
  readonly discard: () => void;
  readonly take: (id: TestId) => CallEntry;
};

type Pending = { name: string; path: string | undefined; outcome: Outcome | undefined };

const pathOf = (input: unknown): string | undefined => {
  if (typeof input !== 'object' || input === null || !('path' in input)) return undefined;
  return typeof input.path === 'string' ? input.path : undefined;
};

const outcomeOf = (response: unknown): Outcome | undefined => {
  if (typeof response !== 'object' || response === null || !('ok' in response)) return undefined;
  if (typeof response.ok !== 'boolean') return undefined;
  return response.ok ? 'ok' : 'refused';
};

const freeze = ({ name, path, outcome }: Pending): CallRecord => ({
  name,
  ...(path === undefined ? {} : { path }),
  ...(outcome === undefined ? {} : { outcome }),
});

// Collects the requests the panel sent while one test ran.
export const createCallLog = (): CallLog => {
  let pending: Pending[] = [];
  return {
    record: (name: string, input?: unknown): CallHandle => {
      const call: Pending = { name, path: pathOf(input), outcome: undefined };
      pending.push(call);
      return {
        returned: (response) => {
          call.outcome = outcomeOf(response);
        },
        threw: () => {
          call.outcome = 'threw';
        },
      };
    },
    // Calls made before a test starts (mounting the panel) belong to no test.
    discard: (): void => {
      pending = [];
    },
    take: ({ file, test }: TestId): CallEntry => {
      const requests = pending.map(freeze);
      pending = [];
      return { file, test, requests };
    },
  };
};

export const callLog = createCallLog();
