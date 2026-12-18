/**
 * What the item-page reader knows about particular sites. Stores get theirs from their store
 * file (src/stores, or one imported in Settings → Stores; see FileStore.profile). The list below
 * holds tune-ups (`host`) for websites that are not stores. Any other website is still read from
 * its standard product data, so most sites need no entry. Test pages live in tests/item-pages.
 *
 * Selectors are XPath or CSS (see ../adapters/select.ts).
 */
export interface SiteProfile {
  store?: string;
  host?: string;
  /** Where a page's URL names the product: a pattern on its path, or a query parameter. */
  id?: IdRule[];
  /** Where the page shows the ID; it beats the address. */
  idOnPage?: string[];
  /** With idOnPage: which addresses are product pages. */
  idPages?: RegExp[];
  /** A field the store updates when another variation is picked; it beats the URL. */
  selectedId?: string;
  /** Also look for the ID in the page's canonical and og:url links. */
  idInPageLinks?: boolean;
  /** A query parameter that means the page lists products, so its links name no single one. */
  listParam?: string;
  /** Selectors, best first. Later steps fall back to the page's standard product data. */
  title?: string[];
  price?: string[];
  image?: string[];
  /** Selected options (size, color). Several matches are joined. */
  variant?: string[];
  /** A store's own product overlay, for pages where it opens on top of something else. */
  overlay?: string;
  /** Finds the product's name in the page's script data, as group 1 (a JSON string). */
  titleInScript?: RegExp;
  /** The tab title names the product here, so it can stand in while the page renders. */
  titleInDocument?: boolean;
  /** Filler this site adds to names, on top of the common badges in clean-name.ts. */
  junk?: RegExp[];
}
export type IdRule = RegExp | { param: string; path?: RegExp };

/** Tune-ups for websites that are not stores. Stores keep theirs in their store file. */
export const SITE_PROFILES: SiteProfile[] = [
  { host: 'uline.com', id: [/\/Product\/Detail\/([^/]+)/i], title: ['h1'] },
];

/** The ID a URL names under this profile's rules, unchecked, or null. */
export function idFromUrl(profile: SiteProfile | undefined, url: URL): string | null {
  for (const rule of profile?.id ?? []) {
    if (rule instanceof RegExp) {
      const id = url.pathname.match(rule)?.[1];
      if (id) return id;
    } else if (!rule.path || rule.path.test(url.pathname)) {
      const id = url.searchParams.get(rule.param);
      if (id) return id;
    }
  }
  return null;
}
