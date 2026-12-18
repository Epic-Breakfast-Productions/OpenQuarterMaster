/** The browser running the extension, so directions can name its own pages. */
export type BrowserName = 'Firefox' | 'Opera' | 'Brave' | 'Edge' | 'Chrome';

type BrowserGlobals = {
  browser?: { runtime?: { getBrowserInfo?: unknown } };
  opr?: unknown;
  navigator?: {
    userAgent?: string;
    brave?: unknown;
    userAgentData?: { brands?: { brand: string }[] };
  };
};

export function browserName(g: BrowserGlobals = globalThis as BrowserGlobals): BrowserName {
  if (g.browser?.runtime?.getBrowserInfo) return 'Firefox';
  const brands = g.navigator?.userAgentData?.brands?.map((b) => b.brand) ?? [];
  const agent = g.navigator?.userAgent ?? '';
  // Brave reports the same user agent as Chrome; it is told apart by navigator.brave.
  if (g.opr || brands.includes('Opera') || / OPR\//.test(agent)) return 'Opera';
  if (g.navigator?.brave || brands.includes('Brave')) return 'Brave';
  if (brands.includes('Microsoft Edge') || / Edg\//.test(agent)) return 'Edge';
  return 'Chrome';
}

/**
 * Brings a browser window forward. A window on another virtual desktop cannot be brought forward
 * from this one, so this reports false for it and the caller opens a new copy here instead.
 */
export async function focusWindow(windowId: number): Promise<boolean> {
  await chrome.windows.update(windowId, { focused: true });
  // The system activates the window a moment after the request.
  await new Promise((resolve) => setTimeout(resolve, 250));
  return (await chrome.windows.get(windowId)).focused;
}

/** The browser's page for turning extensions off and on, e.g. brave://extensions. */
export function extensionsPage(name = browserName()): string {
  if (name === 'Firefox') return 'about:addons';
  return `${name === 'Chrome' ? 'chrome' : name.toLowerCase()}://extensions`;
}
