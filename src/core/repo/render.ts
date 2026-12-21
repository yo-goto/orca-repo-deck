import { isRecord } from '../unknown';

export const isHtml = (path: string): boolean => /\.html?$/i.test(path);

export const opensRendered = (path: string, rendersHtml: boolean): boolean => rendersHtml && isHtml(path);

export type BrowserTab = { readonly pageId: string; readonly url: string };

/** The tabs in the answer of `orca tab list`. Entries without a tab id are leftovers of closed tabs. */
export const openTabs = (answer: unknown): readonly BrowserTab[] => {
  const result = isRecord(answer) ? answer.result : undefined;
  const tabs: readonly unknown[] = isRecord(result) && Array.isArray(result.tabs) ? result.tabs : [];
  return tabs.flatMap((t) =>
    isRecord(t) &&
    typeof t.browserPageId === 'string' &&
    typeof t.unifiedTabId === 'string' &&
    typeof t.url === 'string'
      ? [{ pageId: t.browserPageId, url: t.url }]
      : [],
  );
};
