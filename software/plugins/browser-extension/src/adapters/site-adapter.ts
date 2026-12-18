import type { Capture, Product } from '../domain';
import type { SiteProfile } from '../recognition/site-profiles';
import type { IdType } from './id-types';
export interface PageProduct {
  product: Product;
}
/**
 * One store's metadata: IDs, URLs and hosts. The background worker, the extension pages and
 * validation need only this, so they never bundle the page readers.
 */
export interface Store {
  /** Stored in Product.source and in OQM attributes. Never change it after release. */
  readonly id: string;
  /** Stored in Product.marketplace. Never change it after release. */
  readonly marketplace: string;
  /** Shown to people, e.g. "Amazon". */
  readonly name: string;
  /** What the store calls its product ID, e.g. "ASIN". */
  readonly productIdLabel: string;
  /**
   * Which IDs are accepted from pages and the manual receipt form: an anchored pattern, plus the
   * ID type's rules (check digits and all) when the store has one.
   */
  readonly productIdPattern: { test(id: string): boolean };
  /** The store's kind of ID, when its file names one (id-types.ts). */
  readonly productIdType?: IdType;
  readonly orderIdPattern: RegExp;
  /** Valid sample IDs, used as form hints and by the contract tests. */
  readonly examples: { productId: string; orderId: string };
  /** Chrome match patterns where the content script runs, e.g. "https://www.amazon.com/*". */
  readonly matchPatterns: string[];
  /** True only for this store's real HTTPS pages (never lookalike domains). */
  matches(url: URL): boolean;
  /**
   * Canonical links rebuilt from IDs; page-supplied links are never stored. Only sites whose IDs
   * can't rebuild a link (WebStore) look at `pageUrl`, and they keep it only on their own host.
   */
  productUrl(productId: string, pageUrl?: string): string;
  orderUrl(orderId: string): string;
  /** Match patterns for the store's image hosts, so product images can be saved to OQM. */
  readonly imagePatterns: string[];
  /** Product images are kept only from the store's own image hosts. */
  isImageHost(hostname: string): boolean;
  /** How the item-page reader reads this store; stores made from a store file have one. */
  readonly profile?: SiteProfile;
}
/**
 * One store integration: its Store metadata plus the page readers used by the content script.
 * Retailers produce data only. Authentication, matching and persistence live elsewhere.
 *
 * Item pages don't come through here: src/recognition/item-page.ts reads them on every site.
 * Adapters supply search and cart listings, and receipts.
 *
 * Every store is a store file (src/stores/*.jsonc, explained in public/store-template.jsonc)
 * read by FileStore (metadata) and FileAdapter (pages). To add a built-in store, add its file and
 * list it in ./built-in.ts. People can also import files, or make one by clicking through a store
 * with Teach this store in the sidebar.
 */
export interface SiteAdapter extends Store {
  /** The products this page lists, or the one it is about. */
  browse(document: Document, url: URL): PageProduct[];
  /** True when this URL is one product's page, so browse() should find that product. */
  isProductPage(url: URL): boolean;
  capture(document: Document, url: URL): Capture | null;
}
