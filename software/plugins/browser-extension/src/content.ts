import { adapterFor, useImportedAdapters } from './adapters';
import { purchaseKey, type Capture } from './domain';
import type { PageProduct } from './adapters/site-adapter';
import { pageGtin } from './adapters/page-utils';
import { pageDetails } from './recognition/details';
import { readStoreFiles, storeFor } from './adapters/stores';
import { namesItem, recognizeItem } from './recognition/item-page';
import type { ThemeColors } from './ui/theme-colors';

let last = '';
let timer: ReturnType<typeof setTimeout> | undefined;
let readTimer: ReturnType<typeof setTimeout> | undefined;
// The shortest wait between product reads, so products appear soon after they render.
const READ_GAP_MS = 150;
// How long a page gets to settle: orders before import, and content after an in-page navigation.
const READ_SETTLE_MS = 1400;
let readAddress = location.href;
let readHeading = '';
let readCost = 0;
let holdUntil = 0;
let scanning = false;
let stopped = false;
let catalogFingerprint = '';
const MISSING_ITEM_ID = 'oqm-missing-item';
// Stores render product pages late, so wait this long before saying the item wasn't found.
const MISSING_ITEM_WAIT_MS = 8000;
const MISSING_ITEM_SHOWN_MS = 10000;
// Stays set after the message shows, so each address shows it at most once.
let missingItemTimer: ReturnType<typeof setTimeout> | undefined;
let missingItemUrl = '';

// Firefox theme colors when "Match browser theme" is on; the shadow styles fall back without them.
let theme: ThemeColors | null = null;

/**
 * What this page offers. Item pages and open product overlays are read the same way on every
 * site. Carts are the only pages with several products that are read as items:
 * search results and other lists are not, so the sidebar works on those pages only.
 */
function readPage(url: URL, order: Capture | null): PageProduct[] {
  const item = recognizeItem(document, url);
  if (item) return [item];
  if (order?.kind === 'cart' && namesItem(document, url)) return [];
  // A cart's product links include recommendations ("customers also bought"
  // and the like), so only the products in its own list are kept.
  if (order?.kind === 'cart')
    return (adapterFor(url)?.browse(document, url) ?? []).filter(({ product }) =>
      order.products.some((p) => p.productId === product.productId),
    );
  return [];
}

/** Passes the theme colors into the message's shadow root as inherited CSS variables. */
function paintTheme(host: HTMLElement) {
  for (const [name, value] of [
    ['--oqm-surface', theme?.surface],
    ['--oqm-text', theme?.text],
  ] as const) {
    if (value) host.style.setProperty(name, value);
    else host.style.removeProperty(name);
  }
}

/** Asks the extension for the theme colors, which store pages can't read themselves. */
function refreshTheme() {
  void chrome.runtime
    .sendMessage({ type: 'THEME_COLORS' })
    .then((response) => {
      theme = response?.ok ? response.data : null;
      const notice = document.getElementById(MISSING_ITEM_ID);
      if (notice) paintTheme(notice);
    })
    .catch(() => {});
}

function browse(): PageProduct[] {
  const url = new URL(location.href);
  const adapter = adapterFor(url);
  // On a cart or order page, its reader knows each line's quantity; the sidebar fills it in.
  let order: Capture | null = null;
  try {
    order = adapter?.capture(document, url) ?? null;
  } catch {
    /* A half-rendered cart is read again on the next change. */
  }
  const entries = readPage(url, order);
  if (order?.kind === 'cart')
    for (const { product } of entries)
      product.quantity =
        order.products.find((p) => p.productId === product.productId)?.quantity ?? null;
  // A page's UPC can only be tied to a product when the page is about that one product.
  // A page about one product: its codes, spec tables, description and categories.
  if (entries.length === 1 && !order) {
    entries[0].product.gtin = pageGtin(document);
    entries[0].product.details = pageDetails(document, entries[0].product);
  }
  const fingerprint = JSON.stringify(entries.map((e) => e.product));
  if (fingerprint !== catalogFingerprint) {
    catalogFingerprint = fingerprint;
    void chrome.runtime.sendMessage({ type: 'CATALOG_CHANGED' }).catch(() => {});
  }
  return entries;
}
/** A small message in the corner that takes no focus and hides itself. */
function missingItemNotice() {
  const host = document.createElement('div');
  host.id = MISSING_ITEM_ID;
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  // Bottom left, clear of store pages' own chat and help buttons.
  style.textContent =
    ':host{position:fixed;bottom:24px;left:24px;z-index:2147483647}section{display:flex;align-items:center;gap:8px;max-width:280px;padding:8px 12px;border:1px solid transparent;border-radius:10px;background:var(--oqm-surface,#101115);color:var(--oqm-text,#fefbf8);box-shadow:0 4px 16px #0003;font:13px/1.4 system-ui}button{padding:2px 6px;border:1px solid transparent;border-radius:6px;cursor:pointer;color:inherit;background:none;font:inherit}button:focus-visible{outline:3px solid #b35e28;outline-offset:2px}';
  const section = document.createElement('section');
  section.setAttribute('role', 'status');
  const label = document.createElement('div');
  label.textContent = "OQM couldn't detect the item on this page.";
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Dismiss');
  close.onclick = () => host.remove();
  section.append(label, close);
  shadow.append(style, section);
  paintTheme(host);
  document.documentElement.append(host);
  setTimeout(() => host.remove(), MISSING_ITEM_SHOWN_MS);
}
/** The IDs of the products this product page shows. */
function pageProductIds(): string[] {
  return readPage(new URL(location.href), null).map(({ product }) => product.productId);
}
/** Whether this is a product page the store's reader can't find a product on. */
function itemMissing(): boolean {
  const url = new URL(location.href);
  if (!adapterFor(url)?.isProductPage(url)) return false;
  try {
    return !pageProductIds().length;
  } catch {
    return true;
  }
}
/** Shows the missing-item message once the item has stayed missing for a while. */
function watchForMissingItem() {
  const missing = itemMissing();
  if (!missing || location.href !== missingItemUrl) {
    clearTimeout(missingItemTimer);
    missingItemTimer = undefined;
    document.getElementById(MISSING_ITEM_ID)?.remove();
  }
  missingItemUrl = location.href;
  if (!missing || missingItemTimer) return;
  missingItemTimer = setTimeout(() => {
    if (location.href === missingItemUrl && itemMissing()) missingItemNotice();
  }, MISSING_ITEM_WAIT_MS);
}
/** Reads the page; `manual` is an on-demand SCAN_NOW request. */
async function scan(manual = false): Promise<{ capture: Capture | null; message?: string }> {
  const url = new URL(location.href);
  const adapter = adapterFor(url);
  const capture = adapter?.capture(document, url) ?? null;
  // Carts are read only for the sidebar's Items tab.
  if (!capture || capture.kind === 'cart') return { capture };
  const fingerprint = JSON.stringify(capture);
  if (!manual && fingerprint === last) return { capture };
  last = fingerprint;
  // An order's details go to the purchase inbox as they are read, for review there. Nothing is
  // added to OQM until Add to OQM.
  return { capture, message: await sendCapture(capture) };
}
/** Sends this page's order to the purchase inbox. */
async function sendCapture(capture: Capture): Promise<string> {
  const response = await chrome.runtime
    .sendMessage({ type: 'CAPTURE', capture })
    .catch(() => undefined);
  if (!response?.ok)
    throw new Error(
      response?.error ??
        "The extension didn't save this order. Reload this page and try again. (Error PAGE-05)",
    );
  return response.data?.message ?? 'Order read into the purchase inbox.';
}
const firstHeading = () => document.querySelector('h1')?.textContent ?? '';
/**
 * Reads the products on the page. After an in-page navigation the address changes before the
 * content does, so this waits for the heading to change, or for READ_SETTLE_MS if it never does.
 */
function readProducts() {
  readTimer = undefined;
  if (location.href !== readAddress) {
    readAddress = location.href;
    holdUntil = Date.now() + READ_SETTLE_MS;
  }
  if (Date.now() < holdUntil && firstHeading() === readHeading) {
    readTimer = setTimeout(readProducts, READ_GAP_MS);
    return;
  }
  holdUntil = 0;
  const started = performance.now();
  try {
    browse();
  } catch {
    /* Page navigation or extension reload: the next change reads it again. */
  }
  readHeading = firstHeading();
  readCost = performance.now() - started;
}
function schedule() {
  if (stopped) return;
  // Keeps reads to about a tenth of the page's time, however large the page is.
  readTimer ??= setTimeout(readProducts, Math.max(READ_GAP_MS, readCost * 9));
  // Orders wait for the page to settle, because a half-rendered order must not be imported.
  timer ??= setTimeout(async () => {
    timer = undefined;
    if (scanning) return;
    scanning = true;
    try {
      watchForMissingItem();
      await scan();
    } catch {
      /* Page navigation or extension reload: manual scan remains available. */
    } finally {
      scanning = false;
    }
  }, READ_SETTLE_MS);
}
/** Reads the page again whenever it changes. */
function watch() {
  if (!stopped) observer.observe(document.documentElement, OBSERVE);
}
chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message?.type === 'CATALOG_PRODUCTS') {
    void ready.then(() => {
      const url = new URL(location.href);
      const adapter = adapterFor(url);
      // An order's details bring the sidebar's purchase inbox into view, on that order.
      let orderKind: Capture['kind'] | undefined;
      let orderKey: string | undefined;
      try {
        const order = adapter?.capture(document, url);
        orderKind = order?.kind;
        if (order?.kind === 'order-detail' && order.orderId && order.products.length)
          orderKey = purchaseKey(order);
      } catch {
        /* A half-rendered page is read again on the next change. */
      }
      reply({
        ok: true,
        data: {
          products: browse().map((e) => e.product),
          orderKind,
          orderKey,
          site: storeFor(url)?.id,
          productPage: adapter?.isProductPage(url),
          host: location.hostname,
        },
      });
    });
    return true;
  }
  // A store was taught, imported or removed: read this page with the new list of stores.
  if (message?.type === 'STORE_FILES_CHANGED') {
    void ready.then(loadStoreFiles).then(() => {
      schedule();
      reply({ ok: true });
    });
    return true;
  }
  // The address changed without a page load (see the tabs listener in background.ts).
  if (message?.type === 'RESCAN') {
    schedule();
    return;
  }
  if (message?.type !== 'SCAN_NOW') return;
  scan(true)
    .then(({ capture: c, message }) =>
      reply({ ok: true, data: c ? { kind: c.kind, count: c.products.length, message } : null }),
    )
    .catch((e) => reply({ ok: false, error: String(e.message) }));
  return true;
});
const OBSERVE: MutationObserverInit = {
  childList: true,
  subtree: true,
  characterData: true,
  attributes: true,
  attributeFilter: ['data-quantity', 'value', 'data-asin'],
};
const observer = new MutationObserver(schedule);
/** Learns the stores imported in Settings → Stores and Teach this store. */
async function loadStoreFiles() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'STORE_FILES' });
    if (response?.ok) useImportedAdapters(readStoreFiles(response.data));
  } catch {
    /* Extension reloading: built-in stores still work. */
  }
}
/** Learns the imported stores, then starts reading the page. */
async function start() {
  await loadStoreFiles();
  watch();
  schedule();
}
document.addEventListener('change', schedule);
window.addEventListener('popstate', schedule);
window.addEventListener('pagehide', () => {
  stopped = true;
  observer.disconnect();
  clearTimeout(timer);
  clearTimeout(readTimer);
  timer = undefined;
  readTimer = undefined;
});
window.addEventListener('pageshow', () => {
  if (!stopped) return;
  stopped = false;
  watch();
  schedule();
});
// On websites the sidebar was used on, it opens again when "Open the sidebar on sites you used it
// on" is turned on. Browsers only let an extension open its sidebar after the person interacts
// with the page, so it opens on the first click.
void chrome.runtime
  .sendMessage({ type: 'AUTO_OPEN_SITE' })
  .then((response) => {
    if (!response?.ok || !response.data) return;
    const open = (event: MouseEvent) => {
      if (!event.isTrusted) return;
      document.removeEventListener('click', open, true);
      void chrome.runtime.sendMessage({ type: 'OPEN_CATALOG' }).catch(() => {});
    };
    document.addEventListener('click', open, true);
  })
  .catch(() => {});
// Picks up a theme change when the person comes back to this tab.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshTheme();
});
refreshTheme();
// The sidebar's questions wait for this, so a store taught or imported is never missed.
const ready = start();
