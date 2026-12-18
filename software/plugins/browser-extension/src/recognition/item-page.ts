import { addToCartButton } from '../adapters/add-to-cart';
import { idCandidates } from '../adapters/id-types';
import { priceText, safeImage, siteProduct, text } from '../adapters/page-utils';
import { selectAll, selectEvery, selectFirst } from '../adapters/select';
import type { PageProduct, Store } from '../adapters/site-adapter';
import { siteFor, stores } from '../adapters/stores';
import type { Product } from '../domain';
import { activeOverlay, OVERLAY_PRICE, OVERLAY_TITLE } from './active-scope';
import { cleanName, cleanText, formatPrice, priceInText } from './clean-name';
import {
  canonicalLink,
  mainProduct,
  meta,
  samePage,
  selectedVariant,
  type ProductData,
} from './page-facts';
import { idFromUrl, SITE_PROFILES, type SiteProfile } from './site-profiles';
import { webStoreFor } from './web-store';

/**
 * Recognizes an item page on any website. Each page goes through the same steps:
 *   1. If a product overlay is open, read only that (readOverlay).
 *   2. Reject error pages (isErrorPage).
 *   3. Decide whether this is an item page (readPage has the rules, strongest evidence first).
 *   4. Fill in each field from the best source that has it, then clean it.
 * A missed product is better than a wrong one, because inventory links are exact.
 */

/** Pages that are never one product, on any site. The optional part is a locale such as /en-us. */
const NOT_ITEM_PATH =
  /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:cart|checkout|search|login|signin|sign-in|account|orders?|wishlist)(?:[/.]|$)/i;
/** A whole title or heading that means the page itself failed. Body text is never checked. */
const ERROR_TITLE =
  /^(?:access (?:to this page has been )?denied|forbidden|(?:\d{3} )?error(?: page)?|(?:page|product|item)?\s*(?:was )?not found|404|(?:page|product|item) (?:is )?(?:not |un|no longer )available|robot or human\??|are you (?:a )?(?:human|robot)\??|verify you are (?:a )?human|just a moment\.*|attention required!?|something went wrong\.?|security check|pardon our interruption\.*|oops\b.*|whoops\b.*|sorry,? we(?:'|’)?re unable\b.*)$/i;
const PRICE_NOW = '[itemprop="price"], [class*="price" i], [id*="price" i]';
const BUTTONS = 'button, input[type="submit"], input[type="button"], [role="button"]';

/** The site profile for a page: its store file's, or a website tune-up from site-profiles.ts. */
export function profileFor(url: URL): SiteProfile | undefined {
  const store = stores.find((s) => s.matches(url));
  if (store?.profile) return store.profile;
  return SITE_PROFILES.find(
    (profile) =>
      profile.host && (url.hostname === profile.host || url.hostname.endsWith(`.${profile.host}`)),
  );
}
function storeOf(profile: SiteProfile | undefined, url: URL): Store | undefined {
  return profile?.store ? siteFor(profile.store) : webStoreFor(url);
}
/** What counts as the store's own name when removing it from a product name. */
function nameCleaner(doc: Document | null, store: Store, profile: SiteProfile | undefined) {
  const owner = store.marketplace.split('.').at(-2) ?? '';
  const storeWords = [store.name, owner];
  const siteName = doc && meta(doc, 'og:site_name');
  if (siteName && siteName.length >= 4) storeWords.push(siteName);
  return (raw: unknown) => cleanName(raw, storeWords, profile?.junk);
}
const headings = (doc: Document) =>
  [...doc.querySelectorAll('h1')].map((h) => cleanText(text(h))).filter(Boolean);

/** The HTTP status of the page load; a later in-page navigation has no status of its own. */
function loadFailed(doc: Document, url: URL): boolean {
  const timing = doc.defaultView?.performance?.getEntriesByType?.('navigation')?.[0] as
    | (PerformanceEntry & { responseStatus?: number })
    | undefined;
  return !!timing && timing.name === url.href && (timing.responseStatus ?? 0) >= 400;
}
/**
 * Whether the page itself is an error, judged only by its title and headings. A real product page
 * that shows an error somewhere, such as one section failing to load, still counts.
 */
function isErrorPage(doc: Document, shown: string[]): boolean {
  const isError = (raw: string) => ERROR_TITLE.test(raw.split(/\s[-|–—]\s|\s:\s/)[0].trim());
  return isError(cleanText(doc.title)) || (!!shown.length && shown.every(isError));
}

/** A checked store ID for this page, or null. */
function validId(store: Store, raw: string | null | undefined): string | null {
  if (!raw) return null;
  const id = cleanText(raw);
  if (store.productIdPattern.test(id)) return id;
  return store.productIdPattern.test(id.toUpperCase()) ? id.toUpperCase() : null;
}
function idInLink(profile: SiteProfile | undefined, raw: string | null | undefined, url: URL) {
  if (!raw) return null;
  try {
    return idFromUrl(profile, new URL(raw, url));
  } catch {
    return null;
  }
}
/** The ID the page's own address names, for pages with a profile. */
function addressedId(doc: Document, url: URL, profile: SiteProfile | undefined): string | null {
  const fromUrl = idFromUrl(profile, url);
  if (fromUrl || !profile?.idInPageLinks) return fromUrl;
  if (profile.listParam && url.searchParams.has(profile.listParam)) return null;
  return idInLink(profile, canonicalLink(doc), url) ?? idInLink(profile, meta(doc, 'og:url'), url);
}
/**
 * The ID the page shows, for stores that say where (productId.onPage): the best word there that
 * is a valid ID (see idCandidates), so "Item # 1234" gives 1234.
 */
function shownId(
  doc: Document,
  url: URL,
  store: Store,
  profile: SiteProfile | undefined,
): string | null {
  if (!profile?.idOnPage || !profile.idPages?.some((p) => p.test(url.pathname))) return null;
  const el = selectFirst(doc, profile.idOnPage);
  return el
    ? (idCandidates(text(el))
        .map((w) => validId(store, w))
        .find(Boolean) ?? null)
    : null;
}
/** A readable ID from a link's path, for sites with no SKU: /products/blue-hat -> products-blue-hat. */
function slugId(raw: string, url: URL): string | null {
  try {
    const slug = new URL(raw, url).pathname
      .replace(/\.[a-z]{2,5}$/i, '')
      .replace(/[^A-Za-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return slug ? slug.slice(-80).replace(/^-+/, '') : null;
  } catch {
    return null;
  }
}
/** Store IDs allow fewer characters than some SKUs use, so others become hyphens. */
const asWebId = (raw: string) => raw.trim().replace(/[^A-Za-z0-9_-]+/g, '-');

/** The first selector, in order, that matches something with a usable value. */
function firstMatch<T>(
  scope: ParentNode,
  selectors: readonly string[] | undefined,
  read: (el: Element) => T | undefined | '',
): { el: Element; value: T } | null {
  for (const selector of selectors ?? []) {
    for (const el of selectAll(scope, selector)) {
      const value = read(el);
      if (value) return { el, value };
    }
  }
  return null;
}
function selectedOptions(
  scope: ParentNode,
  selectors: readonly string[] | undefined,
): string | undefined {
  const picked = selectEvery(scope, selectors)
    .map((el) =>
      cleanText(text(el.tagName === 'SELECT' ? (el as HTMLSelectElement).selectedOptions[0] : el)),
    )
    .filter((option) => option && !/^-?\s*select/i.test(option));
  return picked.join(' · ') || undefined;
}
const imageIn = (el: Element) =>
  el.getAttribute('src') || el.getAttribute('data-old-hires') || el.getAttribute('content') || '';
// textContent, because stores split prices into pieces: "$", "99", ".", "99".
const priceIn = (el: Element) => priceInText(el.getAttribute('content') ?? priceText(el));

/** The name in the page's script data, used only from a script that mentions this product. */
function titleFromScript(doc: Document, id: string, pattern: RegExp | undefined): string {
  if (!pattern) return '';
  for (const script of doc.querySelectorAll('script:not([src])')) {
    const source = script.textContent ?? '';
    if (!source.includes(id)) continue;
    const found = source.match(pattern)?.[1];
    if (!found) continue;
    try {
      return JSON.parse(found);
    } catch {
      /* Malformed data: try the next script. */
    }
  }
  return '';
}
/** After in-page navigation og:title can still describe the last product, so its link must agree. */
function openGraphTitle(doc: Document, url: URL, id: string, profile?: SiteProfile): string {
  const linked = meta(doc, 'og:url');
  const agrees =
    !linked || (profile?.id ? idInLink(profile, linked, url) === id : samePage(linked, url));
  return agrees ? (meta(doc, 'og:title') ?? '') : '';
}
function priceFrom(data: ProductData | null | undefined): string | undefined {
  return data ? formatPrice(data.price, data.currency) : undefined;
}

/** A store page: the rules for recognizing it, strongest evidence first. */
function readPage(
  doc: Document,
  url: URL,
  store: Store,
  profile: SiteProfile | undefined,
): PageProduct | null {
  const shown = headings(doc);
  if (loadFailed(doc, url)) return null;
  const data = mainProduct(doc, url, shown);
  if (!data && isErrorPage(doc, shown)) return null;
  const clean = nameCleaner(doc, store, profile);
  // Where the page shows the ID beats the address, for stores that say where (productId.onPage).
  const addressed =
    shownId(doc, url, store, profile) ?? validId(store, addressedId(doc, url, profile));
  if (profile?.store) {
    // Rule 1: a supported store, whose links say exactly which product a page is for.
    if (!addressed) return null;
    const selected = profile.selectedId
      ? validId(store, (selectFirst(doc, profile.selectedId) as HTMLInputElement | null)?.value)
      : null;
    return build(doc, url, store, profile, selected ?? addressed, data, clean);
  }
  if (NOT_ITEM_PATH.test(url.pathname)) return null;
  const variant = data ? selectedVariant(data, url) : undefined;
  const dataId =
    data && [...(variant?.ids ?? []), ...data.ids].map(asWebId).find((id) => validId(store, id));
  const canonical = canonicalLink(doc);
  const ownId = addressed ?? dataId ?? slugId(canonical ?? url.href, url);
  if (!ownId || !validId(store, ownId)) return null;
  // Rule 2: a tune-up in site-profiles.ts names the ID. Rule 3: the page's product data.
  const known = !!addressed && !!clean(shown[0]);
  // Rule 4: Open Graph says product (not product.group, a category), and a shopper could buy it.
  const ogType = (meta(doc, 'og:type') ?? '').toLowerCase();
  const purchasable = hasPrice(doc) || buyButtons(doc) > 0;
  const metadata =
    (ogType === 'product' || ogType === 'product.item') && !!clean(shown[0]) && purchasable;
  // Rule 5: no markup at all, but one obvious thing to buy.
  const weak = !!clean(shown[0]) && hasPrice(doc) && buyButtons(doc) === 1;
  if (!known && !data && !metadata && !weak) return null;
  return build(doc, url, store, profile, ownId, data, clean, variant);
}
const hasPrice = (doc: Document) =>
  [...doc.querySelectorAll(PRICE_NOW)].some((el) => !!priceInText(el.textContent ?? ''));
const buyButtons = (doc: Document) =>
  [...doc.querySelectorAll(BUTTONS)].filter((button) => addToCartButton(button) === button).length;

/** Fills in each field: a profile's selectors first, then standard data, then meta tags. */
function build(
  doc: Document,
  url: URL,
  store: Store,
  profile: SiteProfile | undefined,
  id: string,
  data: ProductData | null,
  clean: (raw: unknown) => string,
  variant?: ProductData,
): PageProduct | null {
  const named = firstMatch(doc, profile?.title, (el) => clean(text(el)));
  const heading = [...doc.querySelectorAll('h1')].find((h) => clean(text(h)));
  const title =
    named?.value ||
    clean(data?.name) ||
    clean(openGraphTitle(doc, url, id, profile)) ||
    clean(titleFromScript(doc, id, profile?.titleInScript)) ||
    (heading && !profile?.title ? clean(text(heading)) : '') ||
    (profile?.titleInDocument ? clean(doc.title) : '');
  if (!title) return null; // Rendered by script: the next scan tries again.
  const metaPrice = formatPrice(
    meta(doc, 'product:price:amount') ?? meta(doc, 'og:price:amount'),
    meta(doc, 'product:price:currency') ?? meta(doc, 'og:price:currency'),
  );
  const image =
    firstMatch(doc, profile?.image, imageIn)?.value ??
    variant?.image ??
    data?.image ??
    meta(doc, 'og:image');
  const extra: Partial<Product> = {
    variant:
      selectedOptions(doc, profile?.variant) ||
      (variant && variant.name !== data?.name ? cleanText(variant.name) : '') ||
      undefined,
    priceText:
      firstMatch(doc, profile?.price, priceIn)?.value ??
      priceFrom(variant) ??
      priceFrom(data) ??
      metaPrice,
    imageUrl: image ? safeImage(new URL(image, url).href, store) : undefined,
    url: canonicalOrPage(doc, url, store),
  };
  return { product: siteProduct(store, id, title, extra) };
}
function canonicalOrPage(doc: Document, url: URL, store: Store): string {
  const canonical = canonicalLink(doc);
  try {
    if (canonical && store.matches(new URL(canonical, url))) return new URL(canonical, url).href;
  } catch {
    /* A malformed canonical link: use the page's address. */
  }
  return url.href;
}

/** An open overlay: everything comes from inside it, never from the page behind. */
function readOverlay(
  overlay: Element,
  url: URL,
  store: Store,
  profile: SiteProfile | undefined,
): PageProduct | null {
  const clean = nameCleaner(null, store, profile);
  const titles = [...(profile?.title ?? []), OVERLAY_TITLE];
  const titled = firstMatch(overlay, titles, (el) => clean(text(el)));
  if (!titled) return null;
  const links = [...overlay.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')!);
  const own =
    titled.el.closest('a')?.getAttribute('href') ??
    titled.el.querySelector('a')?.getAttribute('href');
  let id: string | null;
  let link: string | undefined;
  if (profile?.id) {
    // Recommendations in the overlay link to other products, so one link must stand out.
    const linked = [...new Set(links.map((href) => validId(store, idInLink(profile, href, url))))];
    const distinct = linked.filter(Boolean);
    id =
      validId(store, idInLink(profile, own, url)) ??
      (distinct.length === 1 ? distinct[0] : null) ??
      validId(store, idFromUrl(profile, url));
  } else {
    const data = firstMatch(
      overlay,
      ['[itemprop="sku"]', '[data-sku]', '[data-product-id]'],
      (el) =>
        el.getAttribute('content') ??
        el.getAttribute('data-sku') ??
        el.getAttribute('data-product-id') ??
        text(el),
    );
    const productLinks = [
      ...new Set(links.filter((href) => /\/(?:products?|p|item|dp)\//i.test(href))),
    ];
    link = own ?? (productLinks.length === 1 ? productLinks[0] : undefined);
    const raw = data ? asWebId(data.value) : link ? slugId(link, url) : null;
    id = validId(store, raw);
  }
  if (!id) return null;
  const image = firstMatch(overlay, [...(profile?.image ?? []), 'img'], imageIn)?.value;
  return {
    product: siteProduct(store, id, titled.value, {
      variant: selectedOptions(overlay, profile?.variant),
      priceText: firstMatch(overlay, [...(profile?.price ?? []), OVERLAY_PRICE], priceIn)?.value,
      imageUrl: image ? safeImage(new URL(image, url).href, store) : undefined,
      url: link ? new URL(link, url).href : url.href,
    }),
  };
}

/** The product this page or its open overlay is about, or null when it is not an item page. */
export function recognizeItem(doc: Document, url: URL): PageProduct | null {
  const profile = profileFor(url);
  const store = storeOf(profile, url);
  if (!store) return null;
  const overlay = activeOverlay(doc, url, profile);
  const item = overlay
    ? readOverlay(overlay, url, store, profile)
    : readPage(doc, url, store, profile);
  debug(store.id, overlay, item);
  return item;
}

/**
 * Opt-in logging for working out why a page reads wrong. Run localStorage.oqmDebug = '1' in the
 * tab's console and reload; each distinct result is then logged once.
 */
let lastLog = '';
function debug(store: string, overlay: Element | null, item: PageProduct | null) {
  try {
    if (globalThis.localStorage?.getItem('oqmDebug') !== '1') return;
  } catch {
    return;
  }
  const summary = JSON.stringify({ store, overlay: !!overlay, product: item?.product ?? null });
  if (summary === lastLog) return;
  lastLog = summary;
  console.log('[OQM] item page:', summary, overlay ?? '');
}

/**
 * Whether this page or an open overlay is about one product, even if it can't be read yet. Those
 * pages wait for the next scan; they never fall back to the search and cart readers behind them.
 */
export function namesItem(doc: Document, url: URL): boolean {
  const profile = profileFor(url);
  return !!activeOverlay(doc, url, profile) || !!addressedId(doc, url, profile);
}
