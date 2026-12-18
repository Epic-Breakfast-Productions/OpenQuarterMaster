import type { Capture } from '../../domain';
import type { CustomReader, FileAdapter } from '../file-adapter';
import { lineQuantity, siteProduct, storeUrl } from '../page-utils';
import type { PageProduct } from '../site-adapter';

/**
 * AliExpress's search, deal and cart pages (src/stores/aliexpress.jsonc has the rest). Product
 * cards have generated class names, so they are found from their links.
 */

/** Regional storefronts (es., fr., de., m. …) all serve the same /item/<id>.html catalog. */
const HOST = /(^|\.)aliexpress\.(com|us)$/;
const aliexpressUrl = (raw: string | URL) => storeUrl(raw, HOST);
const ID = /^\d{6,20}$/;

/**
 * Product URLs seen across storefronts:
 *   /item/1005001234567890.html          (www, es., fr., aliexpress.us …)
 *   /item/1005001234567890               (no extension, trailing slash)
 *   /i/1005001234567890.html             (mobile / short links)
 *   /item/some-slug/1005001234567890.html
 *   /store/product/some-name/123_1005001234567890.html   (legacy)
 */
const ITEM_PATHS = [
  /\/(?:item|i)\/(?:[^/]+\/)?(\d{6,20})(?:\.html?)?\/?$/i,
  /\/store\/product\/[^/]*\/\d+_(\d{6,20})\.html?$/i,
];
/** Only links that can name a product (ITEM_PATHS or ID query parameters) are parsed. */
const PRODUCT_LINKS = [
  'a[href*="item/" i]',
  'a[href*="/i/" i]',
  'a[href*="/store/product/" i]',
  'a[href*="productid" i]',
  'a[href*="itemid" i]',
].join(', ');

function clean(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
}
/** Store suffixes such as "- AliExpress 13" or "| AliExpress" are not part of the product name. */
function stripStore(title: string): string {
  return clean(title.replace(/\s*[-|–—]\s*AliExpress(?:\.\w+)?(?:\s+\d+)?\s*$/i, ''));
}
/** An AliExpress link resolved against the page, or null for other sites and bad URLs. */
function storeLink(raw: unknown, base: URL): URL | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    return aliexpressUrl(new URL(raw, base));
  } catch {
    return null;
  }
}
function idFromUrl(u: URL): string | null {
  for (const pattern of ITEM_PATHS) {
    const id = u.pathname.match(pattern)?.[1];
    if (id) return id;
  }
  const param = u.searchParams.get('productId') ?? u.searchParams.get('itemId');
  return param && ID.test(param) ? param : null;
}
function idFromLink(raw: unknown, base: URL): string | null {
  const u = storeLink(raw, base);
  return u && idFromUrl(u);
}
const meta = (doc: Document, property: string) =>
  doc
    .querySelector(`meta[property="${property}"], meta[name="${property}"]`)
    ?.getAttribute('content');

/** IDs named by list-style URLs such as /ssr/…/BundleDeals2?productIds=1005…,1005… */
function listedIds(url: URL): string[] {
  return (url.searchParams.get('productIds') ?? '').split(/[,\s]+/).filter((id) => ID.test(id));
}
/** A product card's own name, never its price text. */
function cardTitle(link: HTMLAnchorElement): string {
  const titled = link.querySelector('[class*="title" i], h1, h2, h3');
  const text = clean(link.textContent);
  return (
    [
      link.getAttribute('title'),
      titled?.textContent,
      link.querySelector('img[alt]')?.getAttribute('alt'),
      text.length <= 200 ? text : '',
    ]
      .map(clean)
      // Home-page cards are often just an image and "US $3.99 -50%": that is not a name.
      .find((t) => /\p{L}{3,}/u.test(t)) ?? ''
  );
}
/** Product IDs a link points to: /item/<id>.html, or deal links such as ?productIds=<id>,<id>. */
function linkIds(raw: string | null, base: URL): string[] {
  const u = storeLink(raw, base);
  if (!u) return [];
  const id = idFromUrl(u);
  return id ? [id] : listedIds(u);
}
const MAX_PRODUCTS = 20;
// Cart lines also hold selection checkboxes, so only text and number fields are quantities.
const QUANTITY_FIELD = 'input[type="text"], input[type="number"], input:not([type])';
/** The quantity in the closest cart line around a product card that has a quantity field. */
function cartQuantity(card: Element): number | null {
  for (
    let row: Element | null = card;
    row && row !== row.ownerDocument.body;
    row = row.parentElement
  )
    if (row.querySelector(QUANTITY_FIELD)) return lineQuantity(row, QUANTITY_FIELD);
  return null;
}
function jsonLdTitle(doc: Document, id: string, base: URL): string {
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent ?? '');
      const entries = Array.isArray(data) ? data : (data?.['@graph'] ?? [data]);
      for (const entry of entries) {
        if (entry?.['@type'] !== 'Product' || !clean(entry.name)) continue;
        const linked = idFromLink(entry.url, base) ?? entry.sku ?? entry.productID;
        if (!linked || String(linked) === id) return clean(entry.name);
      }
    } catch {
      /* Ignore unrelated or malformed structured data. */
    }
  }
  return '';
}
/**
 * Content scripts cannot read window.runParams, but some layouts inline it as script text.
 * The subject is used only when the same block names this page's product ID.
 */
function runParamsTitle(doc: Document, id: string): string {
  for (const script of doc.querySelectorAll('script:not([src])')) {
    const source = script.textContent ?? '';
    if (!source.includes(id)) continue;
    const subject = source.match(/"subject"\s*:\s*("(?:[^"\\]|\\.)*")/)?.[1];
    if (!subject) continue;
    try {
      return clean(JSON.parse(subject));
    } catch {
      /* Malformed inline data: fall through to other sources. */
    }
  }
  return '';
}

/**
 * Opt-in debug logging for the AliExpress parser. Run localStorage.oqmDebug = '1' in an
 * AliExpress tab's console and reload; each distinct outcome is then logged once, not per mutation.
 */
let debugEnabled: boolean | undefined;
let lastLog = '';
let lastUrl = '';
function debugging(): boolean {
  if (debugEnabled === undefined) {
    try {
      debugEnabled = globalThis.localStorage?.getItem('oqmDebug') === '1';
    } catch {
      debugEnabled = false;
    }
  }
  return debugEnabled;
}
function debug(key: string, ...args: unknown[]) {
  if (!debugging() || key === lastLog) return;
  lastLog = key;
  console.log(...args);
}

export const aliexpressReader: CustomReader = {
  browse(store: FileAdapter, doc: Document, url: URL): PageProduct[] {
    if (debugging() && url.href !== lastUrl) {
      lastUrl = url.href;
      console.log('[OQM] AliExpress detected:', url.href);
    }
    // A product page names one product in its URL. Otherwise use page metadata, unless the URL
    // explicitly lists products (bundle deals), in which case it is browsed like a results page.
    const listed = listedIds(url);
    const id =
      idFromUrl(url) ??
      (listed.length
        ? null
        : (idFromLink(doc.querySelector('link[rel="canonical"]')?.getAttribute('href'), url) ??
          idFromLink(meta(doc, 'og:url'), url)));
    if (!id) return browseList(store, doc, url, listed);
    const heading = doc.querySelector('h1[data-pl="product-title"]') ?? doc.querySelector('h1');
    // After in-page navigation, og:title can still describe the previous product.
    const ogId = idFromLink(meta(doc, 'og:url'), url);
    const title =
      clean(heading?.textContent) ||
      (!ogId || ogId === id ? stripStore(meta(doc, 'og:title') ?? '') : '') ||
      jsonLdTitle(doc, id, url) ||
      runParamsTitle(doc, id) ||
      stripStore(doc.title);
    // AliExpress renders client-side; until a title exists, report nothing and let the
    // content script's MutationObserver rescan.
    if (!title || /^aliexpress(?:\.\w+)?$/i.test(title)) {
      debug(`no-title ${id}`, '[OQM] AliExpress product ID found, title not rendered yet:', id);
      return [];
    }
    const price = meta(doc, 'product:price:amount') ?? meta(doc, 'og:price:amount');
    const currency = meta(doc, 'product:price:currency') ?? meta(doc, 'og:price:currency');
    const product = siteProduct(store, id, title, {
      priceText: price ? clean(`${price} ${currency ?? ''}`).slice(0, 80) : undefined,
    });
    debug(`product ${JSON.stringify(product)}`, '[OQM] AliExpress product:', product);
    return [{ product }];
  },
  /**
   * Reads the cart only, for its quantities and the purchase inbox. Receipts are not read
   * yet; they can be added in the purchase inbox. The cart's markup is not verified on live
   * pages, so each line's quantity comes from the nearest quantity field around its link.
   */
  capture(store: FileAdapter, doc: Document, url: URL): Capture | null {
    if (!/\/shoppingcart\//i.test(url.pathname)) return null;
    const products = browseList(store, doc, url, []).map(({ card, product }) => ({
      ...product,
      quantity: card ? cartQuantity(card) : null,
    }));
    return { source: store.id, kind: 'cart', sourceUrl: url.href, products, warnings: [] };
  },
};

/** A listed product, and its card on the page when it has one. */
type CardProduct = PageProduct & { card?: Element };
/** Bundle deals, search, store and home pages: every distinct product card, like Amazon search. */
function browseList(store: FileAdapter, doc: Document, url: URL, listed: string[]): CardProduct[] {
  const cards = new Map<string, { title: string; card: Element }>();
  // Home and infinite-scroll pages hold thousands of links. Stop once enough named cards are
  // found to fill the list, including every URL-listed product's name.
  const unnamedListed = new Set(listed);
  let named = 0;
  for (const link of doc.querySelectorAll<HTMLAnchorElement>(PRODUCT_LINKS)) {
    for (const id of linkIds(link.getAttribute('href'), url)) {
      if (cards.get(id)?.title) continue;
      const title = cardTitle(link);
      cards.set(id, { title, card: link.parentElement ?? link });
      if (title) {
        named++;
        unnamedListed.delete(id);
      }
    }
    if (named >= MAX_PRODUCTS && !unnamedListed.size) break;
  }
  // URL-listed products first, then named cards, then image-only cards.
  const ids = [
    ...new Set([
      ...listed,
      ...[...cards].filter(([, c]) => c.title).map(([id]) => id),
      ...cards.keys(),
    ]),
  ];
  const entries: CardProduct[] = [];
  for (const id of ids) {
    const found = cards.get(id);
    // The link guarantees the ID; when its card has no readable name, a placeholder keeps
    // it checkable in OQM (the name can be edited before an item is created).
    const title = found?.title || `AliExpress product ${id}`;
    entries.push({ card: found?.card, product: siteProduct(store, id, title) });
    // Bound both DOM work and the number of remote lookups when the panel opens.
    if (entries.length === MAX_PRODUCTS) break;
  }
  if (entries.length)
    debug(
      `list ${JSON.stringify(entries.map((e) => [e.product.productId, e.product.title]))}`,
      `[OQM] AliExpress products on this page (${entries.length}):`,
      entries.map((e) => e.product),
    );
  else debug(`no-id ${url.href}`, '[OQM] AliExpress detected, no product ID found:', url.href);
  return entries;
}
