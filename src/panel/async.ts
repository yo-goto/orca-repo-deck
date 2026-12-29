/** A call made while a run is going is done when the run it asked for (the one more, after this) is done. */
export const coalesce = (run: () => Promise<void>): (() => Promise<void>) => {
  let current: Promise<void> | undefined;
  let again = false;
  const loop = async (): Promise<void> => {
    try {
      await run();
      while (again) {
        again = false;
        await run();
      }
    } finally {
      current = undefined;
      again = false;
    }
  };
  return () => {
    if (current !== undefined) {
      again = true;
      return current;
    }
    current = loop();
    return current;
  };
};

export const latest = (): (() => () => boolean) => {
  let last = 0;
  return () => {
    const mine = ++last;
    return () => mine === last;
  };
};

export const pool = async <T>(items: readonly T[], size: number, run: (item: T) => Promise<void>): Promise<void> => {
  const queue = [...items];
  const worker = async (): Promise<void> => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await run(item);
  };
  await Promise.all(Array.from({ length: size }, worker));
};
