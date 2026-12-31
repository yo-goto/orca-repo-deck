// Orca refuses the host calls of a page left over from before a reload, with this message. It carries no other marker.
const GONE = 'panel session is no longer available';

/** Lets the rejection of a left-over page pass, since Orca opens a new page for the panel; any other one is thrown on. */
export const ignoreGone = (error: unknown): void => {
  if (error instanceof Error && error.message === GONE) return;
  throw error;
};
