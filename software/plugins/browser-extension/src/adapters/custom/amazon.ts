import type { Capture, Product } from '../../domain';
import type { CustomReader, FileAdapter } from '../file-adapter';
import {
  lineFor,
  lineQuantity,
  type ProductLink,
  safeImage,
  siteProduct,
  text,
} from '../page-utils';
import type { PageProduct } from '../site-adapter';

/**
 * Amazon's search, cart and order pages (src/stores/amazon.jsonc has the rest). Amazon puts the
 * ASIN on each row as data-asin, which a store file can't describe.
 */

const ORDER_ID = /(?<!\d)\d{3}-\d{7}-\d{7}(?!\d)/g;
const PROMO = '[id*="recommend"], [class*="recommend"], .a-carousel, [id*="sponsored"], #rhf';
const isAsin = (v: unknown): v is string => typeof v === 'string' && /^[A-Z0-9]{10}$/.test(v);
function asinFromLink(store: FileAdapter, link: string): string | null {
  try {
    const u = new URL(link);
    if (!store.matches(u)) return null;
    return (
      u.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i)?.[1].toUpperCase() ?? null
    );
  } catch {
    return null;
  }
}
const quantity = (row: Element) =>
  lineQuantity(
    row,
    'select[name="quantity"], input[name="quantity"], [data-a-selector="quantity"] input',
    '[data-testid="item-quantity"], .item-view-qty, .a-dropdown-prompt',
  );

export const amazonReader: CustomReader = {
  browse(store: FileAdapter, doc: Document, url: URL): PageProduct[] {
    const title = doc.querySelector('#productTitle');
    const urlAsin = asinFromLink(store, url.href);
    if (title && urlAsin) {
      // Amazon updates this input when a variation changes; the URL can lag behind.
      const asin =
        doc.querySelector<HTMLInputElement>('#ASIN, input[name="ASIN"]')?.value || urlAsin;
      const name = text(title);
      if (!isAsin(asin) || !name) return [];
      return [
        {
          product: siteProduct(store, asin, name, {
            variant:
              text(
                doc.querySelector(
                  '#variation_size_name .selection, #variation_color_name .selection',
                ),
              ) || undefined,
          }),
        },
      ];
    }
    const entries: PageProduct[] = [];
    const seen = new Set<string>();
    for (const row of doc.querySelectorAll(
      '[data-component-type="s-search-result"][data-asin], #sc-active-cart .sc-list-item[data-asin]',
    )) {
      const asin = row.getAttribute('data-asin') ?? '';
      if (
        !isAsin(asin) ||
        seen.has(asin) ||
        row.getAttribute('data-removed') === 'true' ||
        row.getAttribute('data-itemtype') === 'saved'
      )
        continue;
      const heading = row.querySelector('h2, .sc-product-title');
      const name = text(heading);
      if (!name) continue;
      seen.add(asin);
      entries.push({ product: siteProduct(store, asin, name) });
      // Bound both DOM work and the number of remote lookups when the panel opens.
      if (entries.length === 20) break;
    }
    return entries;
  },
  capture(store: FileAdapter, doc: Document, url: URL): Capture | null {
    const isCart = /^\/(?:gp\/)?cart(?:\/|$)/.test(url.pathname);
    const isDetail = /\/(?:gp\/your-account\/order-details|your-orders\/order-details)/i.test(
      url.pathname,
    );
    if (!isCart && !isDetail) return null;
    // No page-world JavaScript or request interception. Only rendered order/cart content.
    const scope =
      doc.querySelector(
        isCart
          ? '#sc-active-cart'
          : '#orderDetails, #order-details, #order-details-content, #yourOrders',
      ) ??
      doc.querySelector('main') ??
      doc.body;
    const scopeText = text(scope);
    const ids = [
      ...new Set([
        ...(scopeText.match(ORDER_ID) ?? []),
        ...((url.searchParams.get('orderID') ?? url.searchParams.get('orderId') ?? '').match(
          ORDER_ID,
        ) ?? []),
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
          ? 'Multiple order IDs found. Review and import each order separately.'
          : 'Order ID is missing. Enter it from the order.',
      );
    let rows: Element[];
    if (isCart)
      rows = [...scope.querySelectorAll('.sc-list-item[data-asin]')].filter(
        (r) =>
          r.getAttribute('data-removed') !== 'true' && r.getAttribute('data-itemtype') !== 'saved',
      );
    else {
      rows = [
        ...scope.querySelectorAll(
          '[data-testid="order-item"], .yohtmlc-item, .order-item, .shipment-item, .item-box',
        ),
      ];
      if (!rows.length) {
        const links = [
          ...scope.querySelectorAll<HTMLAnchorElement>('a[href*="/dp/"], a[href*="/gp/product/"]'),
        ]
          .filter((a) => !a.closest(PROMO))
          .map((a) => [asinFromLink(store, new URL(a.getAttribute('href')!, url).href), a] as const)
          .filter((pair): pair is [string, HTMLAnchorElement] => !!pair[0]) as ProductLink[];
        rows = [...new Set(links.map((link) => lineFor(link, scope, links)))];
      }
    }
    const products: Product[] = [];
    for (const row of rows) {
      if (row.closest(PROMO)) continue;
      const links = [
        ...row.querySelectorAll<HTMLAnchorElement>('a[href*="/dp/"], a[href*="/gp/product/"]'),
      ];
      const link = links.find((a) => text(a).length > 5) ?? links[0];
      const asin =
        row.getAttribute('data-asin')?.toUpperCase() ||
        (link && asinFromLink(store, new URL(link.getAttribute('href')!, url).href));
      if (!isAsin(asin)) continue;
      const image = row.querySelector<HTMLImageElement>('img');
      const title =
        text(
          row.querySelector(
            '.sc-product-title, [data-testid="product-title"], .yohtmlc-product-title',
          ),
        ) ||
        text(link ?? null) ||
        image?.alt ||
        '';
      if (!title.trim()) continue;
      const product = siteProduct(store, asin, title, {
        quantity: quantity(row),
        priceText:
          text(
            row.querySelector(
              '.sc-product-price, .a-price, [data-testid="item-price"], .item-view-price',
            ),
          ) || undefined,
        variant:
          text(
            row.querySelector(
              '.sc-product-variation, [data-testid="item-variant"], .item-view-variation',
            ),
          ) || undefined,
        imageUrl: safeImage(image?.getAttribute('src') ?? undefined, store),
      });
      if (products.some((p) => p.productId === asin)) {
        warnings.push(`Repeated rows for ${asin}; verify its total quantity.`);
        continue;
      }
      products.push(product);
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
