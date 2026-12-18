import type { IdRule, SiteProfile } from '../recognition/site-profiles';
import { ANY_ORDER_ID, webStoreForHost, webStoreId } from '../recognition/web-store';
import { idType, type IdType } from './id-types';
import type { Store } from './site-adapter';
import type { StoreFile, UrlRule } from './store-file';

/** IDs become part of OQM attribute names, so imported stores' IDs never hold other characters. */
const SAFE_ID = '[A-Za-z0-9_-]{1,80}';
/** The pattern's whole text must match, even if the file left out ^ and $. */
const whole = (pattern: string) => new RegExp(`^(?:${pattern})$`);
export const compileRule = (rule: UrlRule): IdRule =>
  typeof rule === 'string'
    ? new RegExp(rule, 'i')
    : { param: rule.param, path: rule.path ? new RegExp(rule.path, 'i') : undefined };

/**
 * A store described by a store file (see store-file.ts): its IDs, links and hosts. The page
 * readers are in file-adapter.ts, so the background worker and extension pages leave them out.
 *
 * Built-in files name their own `id`. Imported stores are web_<host>, the same ID the extension
 * gives any other website, so products saved from them stay valid if the file is removed.
 */
export class FileStore implements Store {
  readonly id: string;
  readonly marketplace: string;
  readonly name: string;
  readonly productIdLabel: string;
  readonly productIdPattern: { test(id: string): boolean };
  readonly productIdType?: IdType;
  readonly orderIdPattern: RegExp;
  readonly examples: { productId: string; orderId: string };
  readonly matchPatterns: string[];
  readonly imagePatterns: string[];
  /** How the item-page reader reads this store (src/recognition/item-page.ts). */
  readonly profile: SiteProfile;
  readonly builtIn: boolean;
  /** The first host, without "*." or "www.": where links go when nothing better is known. */
  private readonly home: string;
  constructor(readonly file: StoreFile) {
    this.builtIn = !!file.id;
    this.home = file.hosts[0].replace(/^\*\./, '').replace(/^www\./, '');
    this.id = file.id ?? webStoreId(this.home);
    this.marketplace = file.marketplace ?? this.home;
    this.name = file.name;
    this.productIdType = idType(file.productId.type);
    this.productIdLabel = file.productId.label ?? this.productIdType?.name ?? 'product ID';
    const own = file.productId.pattern ?? SAFE_ID;
    const shape = this.builtIn ? whole(own) : new RegExp(`^(?=(?:${own})$)${SAFE_ID}$`);
    const type = this.productIdType;
    this.productIdPattern = { test: (id) => shape.test(id) && (!type || type.test(id)) };
    // Without an orders section, orders are only added by hand.
    this.orderIdPattern = file.orders ? whole(file.orders.idPattern) : ANY_ORDER_ID;
    this.examples = {
      productId: file.productId.example ?? 'SKU-123',
      orderId: file.orders?.example ?? '',
    };
    // Chrome's https://*.example.com/* also covers example.com itself.
    this.matchPatterns = [...new Set(file.hosts.map((h) => `https://${h}/*`))];
    this.imagePatterns = (file.imageHosts ?? []).map(
      (h) => `https://*.${h.replace(/^\*\./, '')}/*`,
    );
    const page = file.itemPage ?? {};
    this.profile = {
      store: this.id,
      id: file.productId.fromUrl.map(compileRule),
      idOnPage: file.productId.onPage,
      idPages: file.productId.pages?.map((p) => new RegExp(p)),
      selectedId: file.productId.selected,
      idInPageLinks: file.productId.inPageLinks,
      listParam: file.productId.listParam,
      title: page.title,
      price: page.price,
      image: page.image,
      variant: page.variant,
      overlay: page.overlay,
      titleInScript: page.titleInScript ? new RegExp(page.titleInScript) : undefined,
      titleInDocument: page.titleInDocument,
      junk: page.junk?.map((j) => new RegExp(j, 'i')),
    };
  }
  matches(url: URL): boolean {
    return (
      url.protocol === 'https:' && !url.username && !url.password && this.ownsHost(url.hostname)
    );
  }
  private ownsHost(hostname: string): boolean {
    return this.file.hosts.some((h) =>
      h.startsWith('*.')
        ? hostname === h.slice(2) || hostname.endsWith(h.slice(1))
        : hostname === h,
    );
  }
  /**
   * The link rebuilt from the ID. Without a link pattern (some imported stores), the page's own
   * link is kept, but only on this store's site and without its query.
   */
  productUrl(productId: string, pageUrl?: string): string {
    const link = this.file.productId.link;
    if (link) return link.replaceAll('{id}', encodeURIComponent(productId));
    try {
      const url = new URL(pageUrl ?? '');
      if (this.matches(url)) return url.origin + url.pathname;
    } catch {
      /* No usable link: fall through to the home page. */
    }
    return `https://${this.home}/`;
  }
  orderUrl(orderId: string): string {
    const link = this.file.orders?.link;
    return link ? link.replaceAll('{id}', encodeURIComponent(orderId)) : `https://${this.home}/`;
  }
  /** Product images are kept only from the store's image hosts (and, imported, its own site). */
  isImageHost(hostname: string): boolean {
    const listed = (this.file.imageHosts ?? []).some((h) => {
      const domain = h.replace(/^\*\./, '');
      return hostname === domain || hostname.endsWith(`.${domain}`);
    });
    return listed || (!this.builtIn && !!webStoreForHost(this.home)?.isImageHost(hostname));
  }
}
