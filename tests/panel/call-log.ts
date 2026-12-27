export type CallEntry = {
  readonly file: string;
  readonly test: string;
  readonly requests: readonly string[];
};

export type TestId = {
  readonly file: string;
  readonly test: string;
};

export type CallLog = {
  readonly record: (names: readonly string[]) => void;
  readonly discard: () => void;
  readonly take: (id: TestId) => CallEntry;
};

// Collects the request names the panel sent while one test ran.
export const createCallLog = (): CallLog => {
  let pending: string[] = [];
  return {
    record: (names: readonly string[]): void => {
      pending.push(...names);
    },
    // Calls made before a test starts (mounting the panel) belong to no test.
    discard: (): void => {
      pending = [];
    },
    take: ({ file, test }: TestId): CallEntry => {
      const requests = [...new Set(pending)].sort((a, b) => a.localeCompare(b));
      pending = [];
      return { file, test, requests };
    },
  };
};

export const callLog = createCallLog();
