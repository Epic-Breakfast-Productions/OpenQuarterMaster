import type { Capture, Product } from '../../domain';
import type { CustomReader, FileAdapter } from '../file-adapter';
import { lineFor, lineQuantity, safeImage, siteProduct, text } from '../page-utils';
import type { PageProduct } from '../site-adapter';

/**
 * eBay's search, cart and order pages (src/stores/ebay.jsonc has the rest). Cart and order lines
 * are found by their structure, and a page can hold several sellers' orders.
 */

// eBay order numbers look like 12-34567-89012.
const ORDER_ID = /(?<![\d-])\d{2}-\d{5}-\d{5}(?![\d-])/g;
// Listing links look like /itm/123456789012 or /itm/some-title/123456789012.
const ITEM_PATH = /^\/itm\/(?:[^/]+\/)?(\d{9,15})(?:\/|$)/;
// Sponsored, recommended and "similar items" modules are not part of an order.
const NOT_ORDERED =
  '[id*="recommend"], [class*="recommend"], [id*="sponsored"], [class*="sponsored"], [class*="carousel"], [class*="merch"], [data-testid*="recommend"]';
const ITEM_LINK = 'a[href*="/itm/"]';
/** eBay titles can carry screen-reader or badge text that is not part of the product name. */
function cleanTitle(raw: string): string {
  return raw
    .replace(/^New Listing\s*/i, '')
    .replace(/\s*Opens in a new window or tab\.?$/i, '')
    .trim()
    .slice(0, 500);
}
const quantity = (row: Element) =>
  lineQuantity(
    row,
    'select[name*="quantity" i], input[name*="quantity" i], select[aria-label*="quantity" i], input[aria-label*="quantity" i]',
  );
type ItemLink = [id: string, link: HTMLAnchorElement];
/** Every listing link inside `scope`, paired with its eBay item number. */
function itemLinks(store: FileAdapter, scope: Element, base: URL): ItemLink[] {
  return [...scope.querySelectorAll<HTMLAnchorElement>(ITEM_LINK)]
    .filter((a) => !a.closest(NOT_ORDERED))
    .map((a) => [store.idIn(a.getAttribute('href'), base) ?? '', a] as const)
    .filter((pair): pair is ItemLink => !!pair[0]);
}

export const ebayReader: CustomReader = {
  browse(store: FileAdapter, doc: Document, url: URL): PageProduct[] {
    const listing = url.pathname.match(ITEM_PATH)?.[1];
    const title = doc.querySelector('h1.x-item-title__mainTitle, [data-testid="x-item-title"] h1');
    if (listing && title) {
      if (!cleanTitle(text(title))) return [];
      // Multi-variation listings share one item number; keep the chosen options for the human.
      const variant = [...doc.querySelectorAll<HTMLSelectElement>('select.x-msku__select-box')]
        .map((s) => text(s.selectedOptions[0] ?? null))
        .filter((v) => v && !/^-?\s*select/i.test(v))
        .join(' · ');
      return [
        {
          product: siteProduct(store, listing, cleanTitle(text(title)), {
            variant: variant || undefined,
          }),
        },
      ];
    }
    const entries: PageProduct[] = [];
    const seen = new Set<string>();
    if (url.hostname === 'cart.ebay.com') {
      for (const [id, link] of itemLinks(store, doc.body, url)) {
        const name = cleanTitle(text(link));
        if (!store.productIdPattern.test(id) || seen.has(id) || name.length <= 5) continue;
        seen.add(id);
        entries.push({ product: siteProduct(store, id, name) });
        if (entries.length === 20) break;
      }
      return entries;
    }
    // New search layout uses li.s-card[data-listingid]; older pages use li.s-item.
    for (const card of doc.querySelectorAll('li.s-card, li.s-item, li[data-listingid]')) {
      const link = card.querySelector(ITEM_LINK);
      const id =
        card.getAttribute('data-listingid') ?? (link && store.idIn(link.getAttribute('href'), url));
      const heading = card.querySelector('.s-card__title, .s-item__title, [role="heading"]');
      const name = cleanTitle(text(heading));
      // The first s-item is often a hidden "Shop on eBay" placeholder.
      if (
        !id ||
        !store.productIdPattern.test(id) ||
        seen.has(id) ||
        !name ||
        /^Shop on eBay$/i.test(name)
      )
        continue;
      seen.add(id);
      entries.push({ product: siteProduct(store, id, name) });
      // Bound both DOM work and the number of remote lookups when the panel opens.
      if (entries.length === 20) break;
    }
    return entries;
  },
  capture(store: FileAdapter, doc: Document, url: URL): Capture | null {
    const isCart = url.hostname === 'cart.ebay.com';
    const isDetail =
      (url.hostname === 'order.ebay.com' && /^\/ord\/show/i.test(url.pathname)) ||
      /\/vod\/FetchOrderDetails/i.test(url.pathname);
    if (!isCart && !isDetail) return null;
    // No page-world JavaScript or request interception. Only rendered order/cart content.
    const scope = doc.querySelector('main, #mainContent, [role="main"]') ?? doc.body;
    const scopeText = text(scope);
    const ids = [
      ...new Set([
        ...(scopeText.match(ORDER_ID) ?? []),
        ...((url.searchParams.get('orderId') ?? '').match(ORDER_ID) ?? []),
      ]),
    ];
    const warnings: string[] = [];
    if (!isCart && scope === doc.body)
      warnings.push(
        'No isolated order container was found. Verify that all extracted lines belong to this purchase.',
      );
    if (!isCart && ids.length !== 1)
      warnings.push(
        ids.length > 1
          ? 'Multiple order numbers found (eBay splits orders by seller). Review and import each order separately.'
          : 'Order number is missing. Enter it from the eBay order details page.',
      );
    const products: Product[] = [];
    const rows = new Map<string, Element>();
    const scopeLinks = itemLinks(store, scope, url);
    for (const [id, link] of scopeLinks) {
      if (!store.productIdPattern.test(id)) continue;
      const row = lineFor([id, link], scope, scopeLinks);
      const previous = rows.get(id);
      if (previous && !previous.contains(row) && !row.contains(previous)) {
        warnings.push(`Repeated rows for item ${id}; verify its total quantity.`);
        continue;
      }
      if (previous) continue;
      rows.set(id, row);
      const links = scopeLinks.filter(([, a]) => row.contains(a)).map(([, a]) => a);
      const image = row.querySelector<HTMLImageElement>('img');
      const title = cleanTitle(
        links.map((a) => text(a)).find((t) => t.length > 5) || image?.alt || '',
      );
      if (!title) continue;
      products.push(
        siteProduct(store, id, title, {
          quantity: quantity(row),
          priceText:
            text(row.querySelector('[class*="price" i], [data-test-id*="price" i]')).slice(0, 80) ||
            undefined,
          imageUrl: safeImage(image?.getAttribute('src') ?? undefined, store),
        }),
      );
    }
    if (products.some((p) => p.quantity === null))
      warnings.push('Some quantities were not explicit on the page. Please confirm them.');
    if (!products.length && !isCart)
      warnings.push('No products could be read. Add the order with Add Receipt by Hand.');
    return {
      source: store.id,
      kind: isCart ? 'cart' : 'order-detail',
      orderId: ids.length === 1 ? ids[0] : undefined,
      sourceUrl: url.href,
      products,
      warnings: [...new Set(warnings)],
    };
  },
};
