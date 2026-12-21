import type { Capture, Product } from '../domain';
import { idFromUrl } from '../recognition/site-profiles';
import { compileRule, FileStore } from './file-store';
import { lineFor, lineQuantity, priceText, safeImage, siteProduct, text } from './page-utils';
import { selectEvery, selectFirst } from './select';
import type { PageProduct, SiteAdapter } from './site-adapter';
import type { StoreFile, UrlRule } from './store-file';

/**
 * Reads a store's search results, cart and orders from its store file. Every store uses this
 * unless its file names a custom reader (./custom), for layouts a file can't describe.
 */
export interface CustomReader {
  browse(store: FileAdapter, doc: Document, url: URL): PageProduct[];
  capture(store: FileAdapter, doc: Document, url: URL): Capture | null;
}

/**
 * Recommendations, ads and saved-for-later lists are never what the person is buying: "customers
 * also bought", "similar items" and the like, usually in carousels next to the cart.
 */
const EXCLUDED = [
  '[id*="recommend"]',
  '[class*="recommend"]',
  '[data-testid*="recommend"]',
  '[data-test*="recommend"]',
  '[data-selector*="recommend"]',
  '[id*="sponsored"]',
  '[class*="sponsored"]',
  '[class*="carousel" i]',
  '[class*="similar" i]',
  '[class*="related" i]',
  '[class*="upsell" i]',
  '[class*="cross-sell" i]',
  '[class*="crosssell" i]',
  '[class*="saved-for-later" i]',
  '[class*="save-for-later" i]',
  '[class*="saveforlater" i]',
  '[id*="saved-for-later" i]',
  '[id*="save-for-later" i]',
  '[aria-label*="recommend" i]',
  '[aria-label*="also bought" i]',
  '[aria-label*="also viewed" i]',
  '[aria-label*="you may also" i]',
].join(', ');
const PRICE = '[itemprop="price"], [data-testid*="price"], [class*="price" i]';
const QUANTITY_FIELDS =
  'input[name="quantity"], select[name="quantity"], input[aria-label*="quantity" i]';
const QUANTITY_LABELS = '[data-testid*="quantity"]';
/** Search pages can show hundreds; this bounds DOM work and the lookups when the panel opens. */
const MAX_LISTED = 20;

/** Whether a page address matches a rule: a path pattern, or a query parameter it has. */
function onPage(rule: UrlRule, url: URL): boolean {
  if (typeof rule === 'string') return new RegExp(rule, 'i').test(url.pathname);
  return (
    (!rule.path || new RegExp(rule.path, 'i').test(url.pathname)) &&
    url.searchParams.has(rule.param)
  );
}
const imageIn = (el: Element | null) =>
  el?.getAttribute('src') ||
  el?.getAttribute('data-src') ||
  el?.getAttribute('content') ||
  undefined;

export class FileAdapter extends FileStore implements SiteAdapter {
  constructor(
    file: StoreFile,
    private readonly custom?: CustomReader,
  ) {
    super(file);
  }
  /** The checked product ID a link names on this store, or null. */
  idIn(href: string | null | undefined, base: URL): string | null {
    if (!href) return null;
    try {
      const url = new URL(href, base);
      const id = this.matches(url) ? idFromUrl(this.profile, url) : null;
      return id && this.productIdPattern.test(id) ? id : null;
    } catch {
      return null;
    }
  }
  /** A product's address: one that names a product, or a product page's (productId.pages). */
  isProductPage(url: URL): boolean {
    return (
      !!this.idIn(url.href, url) ||
      (this.matches(url) && !!this.profile.idPages?.some((p) => p.test(url.pathname)))
    );
  }
  /** Every link inside `scope` (or `scope` itself) that names one of this store's products. */
  private productLinks(scope: Element, base: URL): [id: string, link: Element][] {
    const links = scope.matches('a[href]') ? [scope] : [...scope.querySelectorAll('a[href]')];
    return links
      .map((a) => [this.idIn(a.getAttribute('href'), base), a] as const)
      .filter((pair): pair is [string, Element] => !!pair[0]);
  }
  /** Tells whether an element is inside a recommendation, an ad, or anything else excluded. */
  private excluder(doc: Document, extra: readonly string[] | undefined) {
    // A page wrapper whose class happens to match (such as "has-recommendations") holds the cart
    // itself, so only elements inside the page's main content count.
    const main = doc.querySelector('main') ?? doc.body;
    const excluded = selectEvery(doc, [EXCLUDED, ...(extra ?? [])]).filter(
      (x) => !x.contains(main),
    );
    return (el: Element) => excluded.some((x) => x.contains(el));
  }

  browse(doc: Document, url: URL): PageProduct[] {
    if (!this.matches(url)) return [];
    if (this.custom) return this.custom.browse(this, doc, url);
    // Item pages are read by src/recognition/item-page.ts; this simple reading is a fallback.
    const pageId = this.idIn(url.href, url);
    if (pageId) {
      const title = selectFirst(doc, [...(this.profile.title ?? []), 'h1']);
      if (!title || !text(title)) return [];
      return [{ product: siteProduct(this, pageId, text(title)) }];
    }
    const listings = this.file.listings ?? {};
    const excluded = this.excluder(doc, listings.exclude);
    // Without rows, each product link is its own entry.
    const rows = listings.rows
      ? selectEvery(doc, listings.rows)
      : this.productLinks(doc.body, url).map(([, link]) => link);
    const entries: PageProduct[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      if (excluded(row)) continue;
      const [id, link] = this.productLinks(row, url)[0] ?? [];
      if (!id || seen.has(id)) continue;
      const heading = selectFirst(row, listings.title) ?? link;
      const name =
        text(heading) ||
        heading.getAttribute('aria-label') ||
        row.querySelector('img')?.getAttribute('alt') ||
        '';
      if (!name.trim()) continue;
      seen.add(id);
      entries.push({ product: siteProduct(this, id, name) });
      if (entries.length === MAX_LISTED) break;
    }
    return entries;
  }

  capture(doc: Document, url: URL): Capture | null {
    if (!this.matches(url)) return null;
    const orders = this.file.orders;
    // A store with its own reader can still leave its order details pages to the rules below.
    const own = this.custom?.capture(this, doc, url) ?? null;
    if (own || !orders || (this.custom && !orders.detail)) return own;
    const at = (rules: UrlRule[] | undefined) => (rules ?? []).some((rule) => onPage(rule, url));
    const isCart = at(orders.cart);
    if (!isCart && !at(orders.detail)) return null;
    // No page-world JavaScript or request interception. Only rendered order/cart content.
    const scope =
      selectFirst(doc, isCart ? orders.cartScope : orders.scope) ??
      doc.querySelector('main') ??
      doc.body;
    const scopeText = text(scope);
    const ids = this.orderIds(scopeText, url);
    const warnings: string[] = [];
    if (!isCart && scope === doc.body)
      warnings.push(
        'No isolated order container was found. Verify that all extracted lines belong to this purchase.',
      );
    if (!isCart && ids.length !== 1)
      warnings.push(
        ids.length > 1
          ? 'Multiple order IDs found. Review and import each order separately.'
          : 'Order ID is missing. Enter it from the order.',
      );
    const excluded = this.excluder(doc, orders.exclude);
    let rows = selectEvery(scope, orders.rows);
    if (!rows.length) {
      const links = this.productLinks(scope, url).filter(([, a]) => !excluded(a));
      rows = [...new Set(links.map((link) => lineFor(link, scope, links)))];
    }
    const products: Product[] = [];
    for (const row of rows) {
      if (excluded(row)) continue;
      const links = this.productLinks(row, url);
      const [id, link] = links.find(([, a]) => text(a).length > 5) ?? links[0] ?? [];
      if (!id) continue;
      const image = selectFirst(row, orders.image) ?? row.querySelector('img');
      const title =
        text(selectFirst(row, orders.title)) || text(link) || image?.getAttribute('alt') || '';
      if (!title.trim()) continue;
      if (products.some((p) => p.productId === id)) {
        warnings.push(`Repeated rows for ${id}; verify its total quantity.`);
        continue;
      }
      products.push(
        siteProduct(this, id, title, {
          quantity: this.quantity(row),
          priceText: priceText(selectFirst(row, orders.price ?? PRICE)) || undefined,
          variant: text(selectFirst(row, orders.variant)) || undefined,
          imageUrl: safeImage(imageIn(image), this),
        }),
      );
    }
    if (products.some((p) => p.quantity === null))
      warnings.push('Some quantities were not explicit on the page. Please confirm them.');
    if (!products.length && !isCart)
      warnings.push('No products could be read. Add the order with Add Receipt by Hand.');
    return {
      source: this.id,
      kind: isCart ? 'cart' : 'order-detail',
      orderId: ids.length === 1 ? ids[0] : undefined,
      sourceUrl: url.href,
      products,
      warnings: [...new Set(warnings)],
    };
  }
  /** Order numbers in the page's text and address, kept only if they fit the order ID pattern. */
  private orderIds(scopeText: string, url: URL): string[] {
    const orders = this.file.orders!;
    const found: string[] = [];
    if (orders.idInText)
      for (const m of scopeText.matchAll(new RegExp(orders.idInText, 'gi')))
        found.push(m[1] ?? m[0]);
    const fromUrl = idFromUrl({ id: (orders.idInUrl ?? []).map(compileRule) }, url);
    if (fromUrl) found.push(fromUrl);
    // Some stores show 2000123-45678901 but store 200012345678901.
    const valid = found
      .map((raw) => raw.trim())
      .map((raw) => (this.orderIdPattern.test(raw) ? raw : raw.replace(/[\s-]/g, '')))
      .filter((id) => this.orderIdPattern.test(id));
    return [...new Set(valid)];
  }
  /** The line's quantity: the file's quantity selector first, then the usual fields and labels. */
  private quantity(row: Element): number | null {
    const el = selectFirst(row, this.file.orders?.quantity);
    if (el) {
      const raw =
        el.tagName === 'INPUT' || el.tagName === 'SELECT'
          ? (el as HTMLInputElement).value
          : text(el);
      const n = Number(raw.match(/\d+/)?.[0]);
      if (Number.isSafeInteger(n) && n > 0 && n <= 1_000_000) return n;
    }
    return lineQuantity(row, QUANTITY_FIELDS, QUANTITY_LABELS);
  }
}
