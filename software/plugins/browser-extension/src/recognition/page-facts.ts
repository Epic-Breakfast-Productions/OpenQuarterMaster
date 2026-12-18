import { text } from '../adapters/page-utils';
import { cleanText } from './clean-name';

/** Reads the standard product data pages publish: JSON-LD, microdata and meta tags. */

export interface ProductData {
  name: string;
  /** Possible product IDs, most trustworthy first. */
  ids: string[];
  url?: string;
  price?: unknown;
  currency?: unknown;
  image?: string;
  variants: ProductData[];
}

const PRODUCT_TYPE = /^(?:https?:\/\/schema\.org\/)?(?:Product|ProductGroup|IndividualProduct)$/;
const ID_FIELDS = [
  'sku',
  'productID',
  'productGroupID',
  'mpn',
  'gtin',
  'gtin13',
  'gtin12',
  'gtin14',
  'gtin8',
];

export const meta = (doc: Document, name: string) =>
  doc.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content') ??
  undefined;

/** Only standalone objects count: a product named in a list or a review is not the page's. */
function* jsonLdEntries(data: any): Generator<any> {
  if (Array.isArray(data)) for (const entry of data) yield* jsonLdEntries(entry);
  else if (data && typeof data === 'object') {
    yield data;
    yield* jsonLdEntries(data['@graph']);
    yield* jsonLdEntries(data.mainEntity);
  }
}
const firstOf = (value: any) => (Array.isArray(value) ? value[0] : value);
const imageUrl = (value: any): string | undefined => {
  const image = firstOf(value);
  return typeof image === 'string' ? image : image?.url;
};
function fromJsonLd(entry: any): ProductData {
  const offer = firstOf(entry.offers);
  const variants: any[] = Array.isArray(entry.hasVariant) ? entry.hasVariant : [];
  const priced = offer ? null : firstOf(variants)?.offers && firstOf(firstOf(variants).offers);
  const source = offer ?? priced;
  return {
    name: cleanText(entry.name),
    ids: ID_FIELDS.map((field) => entry[field])
      .filter((id) => typeof id === 'string' || typeof id === 'number')
      .map(String),
    url: typeof entry.url === 'string' ? entry.url : entry['@id'],
    price: source?.price ?? source?.lowPrice ?? source?.priceSpecification?.price,
    currency: source?.priceCurrency ?? source?.priceSpecification?.priceCurrency,
    image: imageUrl(entry.image),
    variants: variants.map((variant) => ({
      ...fromJsonLd(variant),
      url: variant.url ?? firstOf(variant.offers)?.url,
    })),
  };
}
function fromMicrodata(scope: Element): ProductData {
  const prop = (name: string) => scope.querySelector(`[itemprop="${name}"]`);
  const value = (name: string) => {
    const el = prop(name);
    return el?.getAttribute('content') ?? (el ? text(el) : undefined);
  };
  return {
    name: cleanText(value('name')),
    ids: ID_FIELDS.map(value).filter((id): id is string => !!id),
    url: prop('url')?.getAttribute('href') ?? prop('url')?.getAttribute('content') ?? undefined,
    price: value('price'),
    currency: value('priceCurrency'),
    image:
      prop('image')?.getAttribute('src') ?? prop('image')?.getAttribute('content') ?? undefined,
    variants: [],
  };
}

// Pages rescan often and their data rarely changes, so the last parse is reused.
let parsedText = '';
let parsedProducts: ProductData[] = [];

/** Every product the page describes in JSON-LD or microdata. */
function structuredProducts(doc: Document): ProductData[] {
  const scripts = [...doc.querySelectorAll('script[type="application/ld+json"]')];
  const source = scripts.map((script) => script.textContent).join('\n');
  if (source !== parsedText || !source) {
    parsedText = source;
    parsedProducts = [];
    for (const script of scripts) {
      try {
        for (const entry of jsonLdEntries(JSON.parse(script.textContent ?? ''))) {
          const types = [entry['@type']].flat();
          if (types.some((type) => PRODUCT_TYPE.test(type))) parsedProducts.push(fromJsonLd(entry));
        }
      } catch {
        /* Unrelated or malformed data. */
      }
    }
  }
  const microdata = [...doc.querySelectorAll('[itemscope][itemtype*="schema.org/Product"]')];
  return [...parsedProducts, ...microdata.map(fromMicrodata)].filter((product) => product.name);
}

const words = (raw: string) => new Set(raw.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? []);

/** Whether two names plausibly mean the same product, whatever a store adds around them. */
function sameName(a: string, b: string): boolean {
  const [one, two] = [words(a), words(b)];
  const smaller = Math.min(one.size, two.size);
  if (!smaller) return false;
  const shared = [...one].filter((word) => two.has(word)).length;
  return shared / smaller >= 0.6;
}
export function samePage(raw: string | undefined, url: URL): boolean {
  if (!raw) return false;
  try {
    const path = (u: URL) => u.pathname.replace(/\/+$/, '');
    return path(new URL(raw, url)) === path(url);
  } catch {
    return false;
  }
}
export const canonicalLink = (doc: Document) =>
  doc.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? undefined;

/**
 * The one product this page is about. Finding product data is not enough: results pages and
 * "related items" carry it too, and data can outlive in-page navigation. So a product counts only
 * if its link is this page or its name matches a heading, and it must be clear which one.
 */
export function mainProduct(doc: Document, url: URL, headings: string[]): ProductData | null {
  const canonical = canonicalLink(doc);
  const matches = structuredProducts(doc).filter(
    (product) =>
      samePage(product.url, url) ||
      (!!canonical && samePage(product.url, new URL(canonical, url))) ||
      headings.some((heading) => sameName(product.name, heading)),
  );
  if (!matches.length) return null;
  return matches.every((product) => sameName(product.name, matches[0].name)) ? matches[0] : null;
}

/**
 * The variant this URL picks: by a parameter as with Shopify's ?variant=123, or by its own path.
 * When several fit (every size of one color, say), none is claimed: the product's own ID is safer.
 */
export function selectedVariant(product: ProductData, url: URL): ProductData | undefined {
  const search = (variant: ProductData) => {
    try {
      return new URL(variant.url ?? '', url).searchParams;
    } catch {
      return new URLSearchParams();
    }
  };
  const byParameter = product.variants.filter((variant) =>
    [...search(variant)].some(([key, value]) => url.searchParams.get(key) === value),
  );
  const byPath = product.variants.filter(
    (variant) => !search(variant).size && samePage(variant.url, url),
  );
  const matches = byParameter.length ? byParameter : byPath;
  return matches.length === 1 ? matches[0] : undefined;
}
