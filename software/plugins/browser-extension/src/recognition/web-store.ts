import type { Store } from '../adapters/site-adapter';

/**
 * Any other website, presented as a Store so inventory links, the inbox and the sidebar treat it
 * like a supported store. Item pages only: orders are not read here yet, but can be added by hand.
 */
const WEB_PREFIX = 'web_';
/** A store known only by its name, typed in Add Receipt by Hand, e.g. named_Corner%20Hardware. */
const NAMED_PREFIX = 'named_';
/** Order numbers from stores whose own format isn't known. */
export const ANY_ORDER_ID = /^[A-Za-z0-9_-]{1,40}$/;
/** Links and receipts should never be read from a local network or a plain address. */
const PRIVATE_HOST = /^(?:localhost|[\d.]+|\[.*\])$|\.(?:local|internal|lan|home|localhost)$/i;
/** Image hosts many shops share. Each shop's own domain is always allowed. */
const SHOP_CDNS =
  /(^|\.)(?:cdn\.shopify\.com|bigcommerce\.com|scene7\.com|cloudinary\.com|imgix\.net)$/;

/** The part of a hostname that says whose it is: shop.example.com is example.com's. */
const owner = (hostname: string) => hostname.split('.').slice(-2).join('.');
/** The ID products from a website are saved under, e.g. web_adafruit_com. */
export const webStoreId = (host: string) => `${WEB_PREFIX}${host.replaceAll('.', '_')}`;
/** Local network names and plain addresses, which are never stores. */
export const isPrivateHost = (hostname: string) =>
  PRIVATE_HOST.test(hostname) || !hostname.includes('.');

export class WebStore implements Store {
  readonly id: string;
  readonly marketplace: string;
  readonly name: string;
  readonly productIdLabel = 'product ID';
  // No dots: IDs become part of OQM attribute names.
  readonly productIdPattern = /^[A-Za-z0-9_-]{1,80}$/;
  readonly orderIdPattern = ANY_ORDER_ID;
  readonly examples = { productId: 'SKU-123', orderId: '1234567' };
  readonly matchPatterns: string[];
  // Only listed stores get image hosts in the manifest; other websites are reached through the
  // optional any-website permission.
  readonly imagePatterns: string[] = [];
  constructor(readonly host: string) {
    this.id = webStoreId(host);
    this.marketplace = host;
    this.name = host;
    this.matchPatterns = [`https://${host}/*`, `https://www.${host}/*`];
  }
  matches(url: URL): boolean {
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      url.hostname.replace(/^www\./, '') === this.host
    );
  }
  /** An ID can't rebuild a link here, so the page's is kept if it stays on this site. */
  productUrl(_id: string, pageUrl?: string): string {
    try {
      const url = new URL(pageUrl ?? '');
      if (this.matches(url)) return url.origin + url.pathname;
    } catch {
      /* No usable link: fall through to the site's home page. */
    }
    return `https://${this.host}/`;
  }
  orderUrl(): string {
    return `https://${this.host}/`;
  }
  isImageHost(hostname: string): boolean {
    return owner(hostname) === owner(this.host) || SHOP_CDNS.test(hostname);
  }
}

/** A store with no known website: its orders have no link, and its products only one typed in. */
export class NamedStore implements Store {
  readonly id: string;
  readonly marketplace: string;
  readonly productIdLabel = 'product ID';
  readonly productIdPattern = /^[A-Za-z0-9_-]{1,80}$/;
  readonly orderIdPattern = ANY_ORDER_ID;
  readonly examples = { productId: 'SKU-123', orderId: '1234567' };
  readonly matchPatterns: string[] = [];
  readonly imagePatterns: string[] = [];
  constructor(readonly name: string) {
    this.id = `${NAMED_PREFIX}${encodeURIComponent(name)}`;
    this.marketplace = name;
  }
  matches(): boolean {
    return false;
  }
  productUrl(_id: string, pageUrl?: string): string {
    try {
      const url = new URL(pageUrl ?? '');
      if (webStoreFor(url)) return url.href;
    } catch {
      /* No usable link. */
    }
    return '';
  }
  orderUrl(): string {
    return '';
  }
  isImageHost(): boolean {
    return false;
  }
}

/** The store for a public HTTPS page, or undefined for anything else. */
export function webStoreFor(url: URL | null): WebStore | undefined {
  if (!url || url.protocol !== 'https:' || url.username || url.password) return undefined;
  if (isPrivateHost(url.hostname)) return undefined;
  return new WebStore(url.hostname.replace(/^www\./, ''));
}

/** The store behind a saved product's `source`, e.g. web_adafruit_com. */
export function webStoreFromSource(source: string): Store | undefined {
  if (source.startsWith(NAMED_PREFIX)) {
    try {
      return new NamedStore(decodeURIComponent(source.slice(NAMED_PREFIX.length)));
    } catch {
      return undefined;
    }
  }
  if (!source.startsWith(WEB_PREFIX)) return undefined;
  return webStoreForHost(source.slice(WEB_PREFIX.length).replaceAll('_', '.'));
}

/** The store behind a saved product's `marketplace`, e.g. adafruit.com. */
export function webStoreForHost(host: string): WebStore | undefined {
  try {
    return webStoreFor(new URL(`https://${host}/`));
  } catch {
    return undefined;
  }
}
