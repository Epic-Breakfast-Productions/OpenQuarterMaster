/**
 * Store files: one .jsonc file describes how to read one store's pages. Built-in stores live in
 * src/stores; people can import more in Settings → Stores. public/store-template.jsonc explains
 * every field, and is the file to read first.
 *
 * A selector is XPath (starts with "/", "./" or "(") or CSS. Lists are tried best first.
 * Patterns are regular expressions written as JSON strings, so \d is written "\\d".
 */
import { ID_TYPES, idType } from './id-types';
import { isXPath } from './select';

export interface StoreFile {
  /** Built-in stores only: the ID saved with products. Imported stores get web_<host>. */
  id?: string;
  /** Built-in stores only: saved with products. Imported stores use their first host. */
  marketplace?: string;
  /** Built-in stores only: the custom reader in ./custom for search, cart and order pages. */
  reader?: string;
  name: string;
  /** Exact hostnames; "*.example.com" also covers example.com and every subdomain. */
  hosts: string[];
  /** Image hosts; each also covers its subdomains. */
  imageHosts?: string[];
  productId: {
    label?: string;
    /** A kind of ID with strict rules, from id-types.ts: "upc", "asin"… Beats guessing a pattern. */
    type?: string;
    pattern?: string;
    example?: string;
    /** Where a URL names the product: patterns on its path (ID in group 1), or query parameters. */
    fromUrl: UrlRule[];
    /**
     * Where the product page shows the ID, best first; read there in preference to the address.
     * The ID is the first word there that fits `pattern`. Needs `pages`; `fromUrl` is then only
     * needed for links (search results and orders), and may be left out.
     */
    onPage?: string[];
    /** With onPage: patterns on the path of product pages' addresses. */
    pages?: string[];
    /** The product's link, with {id} where the ID goes. */
    link?: string;
    /** A form field the store updates when another variation is picked; it beats the URL. */
    selected?: string;
    /** Also look for the ID in the page's canonical and og:url links. */
    inPageLinks?: boolean;
    /** A query parameter that means the page lists products, so its links name no single one. */
    listParam?: string;
  };
  itemPage?: {
    title?: string[];
    price?: string[];
    image?: string[];
    /** Selected options (size, color). Every match is joined. */
    variant?: string[];
    /** A product overlay the store opens on top of other pages. */
    overlay?: string;
    /** Finds the name in the page's script data, as group 1 (a JSON string). */
    titleInScript?: string;
    /** The tab title names the product, so it can stand in while the page renders. */
    titleInDocument?: boolean;
    /** Filler this store adds to names. */
    junk?: string[];
  };
  /** Search results and the cart, where several products show at once. */
  listings?: {
    rows?: string[];
    title?: string[];
    exclude?: string[];
  };
  /** Order details pages, read into the purchase inbox, and the cart. */
  orders?: {
    idPattern: string;
    example: string;
    /** The order's link, with {id} where the order ID goes; or one page for every order. */
    link?: string;
    /** Which addresses are each kind of page. */
    cart?: UrlRule[];
    detail?: UrlRule[];
    /** Where an order details address names the order. */
    idInUrl?: UrlRule[];
    /** A pattern for the order number in the page's text (group 1 if it has one). */
    idInText?: string;
    /** The part of the page that holds the order, and the cart. Defaults to <main>. */
    scope?: string[];
    cartScope?: string[];
    rows?: string[];
    title?: string[];
    price?: string[];
    quantity?: string[];
    image?: string[];
    variant?: string[];
    exclude?: string[];
  };
}
/** A path pattern, or a query parameter (optionally only on paths matching `path`). */
export type UrlRule = string | { param: string; path?: string };

const MAX_FILE_LENGTH = 100_000;

/** JSON that may hold // and /* comments and trailing commas. Errors name the line. */
export function parseJsonc(text: string): unknown {
  // Comments become spaces of the same length, so error positions still point at the file.
  let plain = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      const end = stringEnd(text, i);
      plain += text.slice(i, end);
      i = end - 1;
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') ((plain += ' '), i++);
      plain += text[i] ?? '';
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) throw new Error(`A /* comment is never closed (line ${lineAt(text, i)}).`);
      plain += text.slice(i, end + 2).replace(/[^\n]/g, ' ');
      i = end + 1;
    } else plain += c;
  }
  try {
    return JSON.parse(withoutTrailingCommas(plain));
  } catch (e) {
    const at = String((e as Error).message).match(/position (\d+)/)?.[1];
    const where = at ? ` (line ${lineAt(plain, Number(at))})` : '';
    throw new Error(`This is not valid JSON${where}. Check for a missing comma or quote.`);
  }
}
/** The index just after the string that starts at `start`. */
function stringEnd(text: string, start: number): number {
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '"') return i + 1;
  }
  return text.length;
}
const lineAt = (text: string, index: number) => text.slice(0, index).split('\n').length;
/** Drops commas right before } or ], outside strings. Same length, so positions still match. */
function withoutTrailingCommas(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') {
      const end = stringEnd(text, i);
      out += text.slice(i, end);
      i = end - 1;
    } else if (text[i] === ',' && /^\s*[}\]]/.test(text.slice(i + 1, i + 200))) out += ' ';
    else out += text[i];
  }
  return out;
}

/**
 * Reads and checks a store file. Imported files (builtIn false) may not set the built-in only
 * fields. Every mistake found is a readable message naming the field.
 */
export function parseStoreFile(text: string, builtIn = false): StoreFile {
  if (typeof text !== 'string' || !text.trim()) throw new Error('The store file is empty.');
  if (text.length > MAX_FILE_LENGTH) throw new Error('The store file is too large.');
  const raw = parseJsonc(text);
  const file = record(raw, 'The store file');
  if (!builtIn)
    for (const key of ['id', 'marketplace', 'reader'] as const)
      if (key in file) throw new Error(`"${key}" can only be used by built-in stores. Remove it.`);
  const productId = record(file.productId, 'productId');
  const onPage = selectors(productId.onPage, 'productId.onPage');
  const result: StoreFile = {
    id: optional(file.id, (v) => matching(v, 'id', /^[a-z0-9]+$/)),
    marketplace: optional(file.marketplace, (v) => str(v, 'marketplace')),
    reader: optional(file.reader, (v) => str(v, 'reader')),
    name: str(file.name, 'name'),
    hosts: list(file.hosts, 'hosts', host),
    imageHosts: optional(file.imageHosts, (v) => list(v, 'imageHosts', host)),
    productId: {
      label: optional(productId.label, (v) => str(v, 'productId.label')),
      type: optional(productId.type, (v) => {
        const s = str(v, 'productId.type');
        if (!idType(s))
          throw new Error(
            `productId.type must be one of: ${ID_TYPES.map((t) => `"${t.id}"`).join(', ')}.`,
          );
        return s;
      }),
      pattern: optional(productId.pattern, (v) => pattern(v, 'productId.pattern')),
      example: optional(productId.example, (v) => str(v, 'productId.example')),
      fromUrl:
        onPage && productId.fromUrl === undefined
          ? []
          : list(productId.fromUrl, 'productId.fromUrl', urlRule),
      onPage,
      pages: onPage ? list(productId.pages, 'productId.pages', pattern) : undefined,
      link: optional(productId.link, (v) => link(v, 'productId.link')),
      selected: optional(productId.selected, (v) => selector(v, 'productId.selected')),
      inPageLinks: optional(productId.inPageLinks, (v) => bool(v, 'productId.inPageLinks')),
      listParam: optional(productId.listParam, (v) => str(v, 'productId.listParam')),
    },
  };
  if (file.itemPage !== undefined) {
    const page = record(file.itemPage, 'itemPage');
    result.itemPage = {
      title: selectors(page.title, 'itemPage.title'),
      price: selectors(page.price, 'itemPage.price'),
      image: selectors(page.image, 'itemPage.image'),
      variant: selectors(page.variant, 'itemPage.variant'),
      overlay: optional(page.overlay, (v) => selector(v, 'itemPage.overlay')),
      titleInScript: optional(page.titleInScript, (v) => pattern(v, 'itemPage.titleInScript')),
      titleInDocument: optional(page.titleInDocument, (v) => bool(v, 'itemPage.titleInDocument')),
      junk: optional(page.junk, (v) => list(v, 'itemPage.junk', pattern)),
    };
  }
  if (file.listings !== undefined) {
    const listings = record(file.listings, 'listings');
    result.listings = {
      rows: selectors(listings.rows, 'listings.rows'),
      title: selectors(listings.title, 'listings.title'),
      exclude: selectors(listings.exclude, 'listings.exclude'),
    };
  }
  if (file.orders !== undefined) {
    const orders = record(file.orders, 'orders');
    const rules = (key: string) => optional(orders[key], (v) => list(v, `orders.${key}`, urlRule));
    result.orders = {
      idPattern: pattern(orders.idPattern, 'orders.idPattern'),
      example: str(orders.example, 'orders.example'),
      link: optional(orders.link, (v) => link(v, 'orders.link')),
      cart: rules('cart'),
      detail: rules('detail'),
      idInUrl: rules('idInUrl'),
      idInText: optional(orders.idInText, (v) => pattern(v, 'orders.idInText')),
      scope: selectors(orders.scope, 'orders.scope'),
      cartScope: selectors(orders.cartScope, 'orders.cartScope'),
      rows: selectors(orders.rows, 'orders.rows'),
      title: selectors(orders.title, 'orders.title'),
      price: selectors(orders.price, 'orders.price'),
      quantity: selectors(orders.quantity, 'orders.quantity'),
      image: selectors(orders.image, 'orders.image'),
      variant: selectors(orders.variant, 'orders.variant'),
      exclude: selectors(orders.exclude, 'orders.exclude'),
    };
  }
  return result;
}

// Each check returns the value it checked, or throws a message naming the field.
function record(v: unknown, field: string): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v))
    throw new Error(`${field} must be an object: { ... }.`);
  return v as Record<string, unknown>;
}
const optional = <T>(v: unknown, check: (v: unknown) => T): T | undefined =>
  v === undefined || v === null ? undefined : check(v);
function str(v: unknown, field: string): string {
  if (typeof v !== 'string' || !v.trim() || v.length > 2000)
    throw new Error(`${field} must be some text in quotes.`);
  return v.trim();
}
function bool(v: unknown, field: string): boolean {
  if (typeof v !== 'boolean') throw new Error(`${field} must be true or false.`);
  return v;
}
function matching(v: unknown, field: string, shape: RegExp): string {
  const s = str(v, field);
  if (!shape.test(s)) throw new Error(`${field} has the wrong format.`);
  return s;
}
/** A list; a single value is accepted as a list of one. */
function list<T>(v: unknown, field: string, check: (v: unknown, field: string) => T): T[] {
  const items = Array.isArray(v) ? v : [v];
  if (!items.length || items.length > 50) throw new Error(`${field} needs at least one entry.`);
  return items.map((item, i) => check(item, `${field}[${i}]`));
}
function pattern(v: unknown, field: string): string {
  const s = str(v, field);
  try {
    new RegExp(s);
  } catch {
    throw new Error(`${field} is not a valid pattern: ${s}`);
  }
  return s;
}
function selector(v: unknown, field: string): string {
  const s = str(v, field);
  // Extension pages can check the syntax; the background worker has no document to check with.
  if (typeof document !== 'undefined')
    try {
      if (isXPath(s)) document.evaluate(s, document, null, 7, null);
      else document.createDocumentFragment().querySelector(s);
    } catch {
      throw new Error(`${field} is not a valid XPath or CSS selector: ${s}`);
    }
  return s;
}
const selectors = (v: unknown, field: string) => optional(v, (x) => list(x, field, selector));
function urlRule(v: unknown, field: string): UrlRule {
  if (typeof v === 'string') return pattern(v, field);
  const rule = record(v, field);
  return {
    param: matching(rule.param, `${field}.param`, /^[\w.-]+$/),
    path: optional(rule.path, (p) => pattern(p, `${field}.path`)),
  };
}
function host(v: unknown, field: string): string {
  const h = str(v, field).toLowerCase();
  // At least a name and a top-level domain after any "*.": never "*.com".
  if (!/^(?:\*\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(h))
    throw new Error(`${field} must be a website such as www.example.com.`);
  return h;
}
function link(v: unknown, field: string): string {
  const s = str(v, field);
  if (!s.startsWith('https://')) throw new Error(`${field} must start with https://.`);
  return s;
}
