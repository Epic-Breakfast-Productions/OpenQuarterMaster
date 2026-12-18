import { normalizeGtin, text } from '../adapters/page-utils';
import { siteFor } from '../adapters/stores';
import { validateDetails, type Identifier, type Product, type ProductDetails } from '../domain';

/**
 * Reads what a product's own page says about it: its spec tables ("charts"), its codes, its
 * description, and its brand and category path. Only run on a page about one product.
 */

// Spec rows that stop mattering once the product is bought, or that are shown elsewhere.
const JUNK =
  /\b(?:best\s*sellers?\s*rank|customer\s*reviews?|ratings?|reviews?|date\s*first\s*available|discontinued|questions?|answers?|q\s*&\s*a|returns?|refund|shipping|delivery|ships\s*from|sold\s*by|seller|availability|in\s*stock|price|deals?|coupons?|feedback|helpful|report)\b/i;
// Codes for a batch, a single unit or a part of the product, not the product itself.
const NOT_PRODUCT = /\b(?:lot|batch|serial)\b/i;
// Spec row names that are codes for the product, and the label each is kept under.
const CODE_LABELS: [RegExp, string][] = [
  [/^asin$/i, 'ASIN'],
  [/^(?:item\s*)?model\s*(?:number|no\.?|#)?$/i, 'Model number'],
  [/^(?:manufacturer\s*)?part\s*(?:number|no\.?|#)$|^mpn$/i, 'Part number'],
  [/^internet\s*(?:number|#)$/i, 'Internet number'],
  [/^store\s*sku\s*(?:number|#)?$/i, 'Store SKU'],
  [/^(?:walmart\s*)?item\s*(?:number|no\.?|#)$/i, 'Item number'],
  [/^tcin$/i, 'TCIN'],
  [/^dpci$/i, 'DPCI'],
  [/^sku$/i, 'SKU'],
];
// Spec row names that hold a UPC, EAN, GTIN or ISBN; the value decides which.
const BARCODE_LABEL = /^(?:upc|ean|gtin|isbn)(?:[-\s]?(?:a|e|8|10|12|13|14))?(?:\s*code)?$/i;

/** Text with the direction marks and colons some stores put around labels removed. */
const clean = (value: string) =>
  value
    .replace(/[‎‏‪-‮]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** A barcode as OQM's identifier type for it, or undefined when it is not a valid code. */
export function barcodeIdentifier(raw: string): Identifier | undefined {
  const code = raw.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(code)) {
    const sum = [...code].reduce((t, c, i) => t + (c === 'X' ? 10 : Number(c)) * (10 - i), 0);
    if (sum % 11 === 0) return { type: 'ISBN_10', label: 'ISBN', value: code };
  }
  const gtin = normalizeGtin(code);
  if (!gtin) return undefined;
  // Leading zeros pad a shorter code to 13 or 14 digits: a UPC is often given as 0 + its 12.
  let digits = code;
  while ((digits.length === 14 || digits.length === 13) && digits.startsWith('0'))
    digits = digits.slice(1);
  if (digits.length === 8) return { type: 'EAN_8', label: 'EAN', value: digits };
  if (digits.length === 12) return { type: 'UPC_A', label: 'UPC', value: digits };
  if (digits.length === 13)
    return /^97[89]/.test(digits)
      ? { type: 'ISBN_13', label: 'ISBN', value: digits }
      : { type: 'EAN_13', label: 'EAN', value: digits };
  return { type: 'GTIN_14', label: 'GTIN', value: gtin };
}

/** The identifier a spec row names, if its name is a product code's. */
function rowIdentifier(name: string, value: string): Identifier | undefined {
  if (!value || value.length > 60) return undefined;
  // A code with a bad check digit is still the store's code for it, so it is kept as written.
  if (BARCODE_LABEL.test(name))
    return barcodeIdentifier(value) ?? { type: 'GENERIC', label: name.toUpperCase(), value };
  const label = CODE_LABELS.find(([pattern]) => pattern.test(name))?.[1];
  return label ? { type: 'GENERIC', label, value } : undefined;
}

// Areas that are never about the product's own specs.
const OUTSIDE = 'header, nav, footer, form, [id*="review" i], [class*="review" i]';
/** Name and value pairs from the page's spec tables, definition lists and "Name : value" lists. */
function specRows(doc: Document): [string, string][] {
  const rows: [string, string][] = [];
  const add = (name: string, value: string) => {
    const n = clean(name).replace(/\s*:$/, '');
    const v = clean(value);
    if (n && v && n.length <= 60 && v.length <= 250) rows.push([n, v]);
  };
  for (const row of doc.querySelectorAll('table tr')) {
    if (row.closest(OUTSIDE)) continue;
    const cells = [...row.children].filter((c) => c.tagName === 'TH' || c.tagName === 'TD');
    if (cells.length === 2) add(text(cells[0]), text(cells[1]));
  }
  for (const term of doc.querySelectorAll('dl > dt')) {
    const value = term.nextElementSibling;
    if (!term.closest(OUTSIDE) && value?.tagName === 'DD') add(text(term), text(value));
  }
  // Lists like Amazon's product details: "Item model number : DCD771C2".
  for (const item of doc.querySelectorAll(
    '[id*="detail" i] li, [class*="detail" i] li, [id*="spec" i] li, [class*="spec" i] li',
  )) {
    if (item.closest(`${OUTSIDE}, #feature-bullets`)) continue;
    const match = clean(text(item)).match(/^([^:]{1,60}?)\s*:\s*(.+)$/);
    if (match) add(match[1], match[2]);
  }
  return rows;
}

/** Product objects in the page's JSON-LD structured data. */
function structuredProducts(doc: Document): any[] {
  const found: any[] = [];
  const visit = (data: any) => {
    if (Array.isArray(data)) data.forEach(visit);
    else if (data && typeof data === 'object') {
      found.push(data);
      visit(data['@graph']);
    }
  };
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      visit(JSON.parse(script.textContent ?? ''));
    } catch {
      /* Ignore unrelated or malformed structured data. */
    }
  }
  return found;
}
const isType = (entry: any, type: string) =>
  [entry?.['@type']].flat().some((t) => typeof t === 'string' && t.endsWith(type));

/**
 * The name of one breadcrumb step. A step shortened on screen ("Women's Ready-to-Wear Swea...")
 * often keeps its full name in a title or aria-label; the separators between steps are dropped.
 */
function crumbName(crumb: Element): string {
  const shown = text(crumb).replace(/^[\s/›»>|]+|[\s/›»>|]+$/g, '');
  const shortened = /(?:\.\.\.|…)$/;
  if (!shortened.test(shown)) return shown;
  const link = crumb.matches('a') ? crumb : crumb.querySelector('a');
  const full = [crumb, link]
    .flatMap((e) => [e?.getAttribute('title'), e?.getAttribute('aria-label')])
    .find((n) => n?.trim() && !shortened.test(n));
  return full ?? shown.replace(/\s*(?:\.\.\.|…)$/, '');
}
/**
 * The category path, from structured data or the page's breadcrumb trail: every step the
 * person clicked through, including the last one (often plain text, not a link).
 */
function categories(doc: Document, structured: any[], title: string): string[] {
  const list = structured.find((e) => isType(e, 'BreadcrumbList'));
  let names: string[] = Array.isArray(list?.itemListElement)
    ? list.itemListElement.map((e: any) => e?.name ?? e?.item?.name)
    : [];
  const trail = doc.querySelector(
    '#wayfinding-breadcrumbs_feature_div, nav[aria-label*="breadcrumb" i], [class*="breadcrumb" i]',
  );
  if (!names.length && trail) {
    const steps = trail.querySelectorAll('li');
    names = [...(steps.length ? steps : trail.querySelectorAll('a, [aria-current="page"]'))].map(
      crumbName,
    );
  }
  return [
    ...new Set(
      names
        .filter((n): n is string => typeof n === 'string')
        .map(clean)
        .filter(
          (n) => n && n.length <= 60 && !/^(?:home|back to results|all)$/i.test(n) && n !== title,
        ),
    ),
  ];
}

/** The description: structured data, then the product's bullet points or description block. */
function description(doc: Document, product: any): string | undefined {
  if (typeof product?.description === 'string' && product.description.trim())
    return clean(product.description);
  const bullets = [...doc.querySelectorAll('#feature-bullets li')].map((li) => text(li));
  if (bullets.length) return bullets.filter(Boolean).join('\n');
  const block = doc.querySelector('#productDescription, [itemprop="description"]');
  return block ? text(block) : undefined;
}

/** The brand: structured data, then a Brand spec row, then Amazon's "Visit the … Store" byline. */
function brand(doc: Document, product: any, specs: Record<string, string>): string | undefined {
  const named = typeof product?.brand === 'string' ? product.brand : product?.brand?.name;
  if (typeof named === 'string' && named.trim()) return clean(named);
  const row = Object.entries(specs).find(([name]) =>
    /^(?:brand(?:\s*name)?|manufacturer)$/i.test(name),
  );
  if (row) return row[1];
  const byline = text(doc.querySelector('#bylineInfo'));
  return byline
    .match(/^(?:Visit the (.+) Store|Brand: (.+))$/)
    ?.slice(1)
    .find(Boolean);
}

/**
 * The product's store ID as an OQM identifier: a barcode type when the store's IDs are barcodes
 * or ISBNs (productId.type), so OQM can match it across stores; else a code named by its store.
 */
function storeIdentifier(product: Product): Identifier {
  const site = siteFor(product.source);
  const type = site.productIdType?.identifier;
  return type
    ? { type, label: site.productIdType!.name, value: product.productId }
    : { type: 'GENERIC', label: `${site.name} ${site.productIdLabel}`, value: product.productId };
}

/** Everything the page says about `product`, the one product it is about. */
export function pageDetails(doc: Document, product: Product): ProductDetails {
  const site = siteFor(product.source);
  const structured = structuredProducts(doc);
  const main = structured.find((e) => isType(e, 'Product'));
  // The store's own ID names its page for the product.
  const identifiers: Identifier[] = [storeIdentifier(product)];
  const specs: Record<string, string> = {};
  for (const [name, value] of specRows(doc)) {
    // Batch, lot and serial numbers name one unit, not the product: left out entirely.
    if (NOT_PRODUCT.test(name)) continue;
    const id = rowIdentifier(name, value);
    if (id) identifiers.push(id);
    else if (!JUNK.test(name) && !(name in specs)) specs[name] = value;
  }
  for (const field of ['gtin', 'gtin8', 'gtin12', 'gtin13', 'gtin14', 'isbn']) {
    const id = main?.[field] && barcodeIdentifier(String(main[field]));
    if (id) identifiers.push(id);
  }
  if (typeof main?.mpn === 'string')
    identifiers.push({ type: 'GENERIC', label: 'Part number', value: clean(main.mpn) });
  if (product.gtin) {
    const id = barcodeIdentifier(product.gtin);
    if (id) identifiers.push(id);
  }
  // One code appears once, under its first (most specific) label.
  const seen = new Set<string>();
  const unique = identifiers.filter((id) => {
    const key = id.value.toUpperCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const keywords = [
    brand(doc, main, specs),
    ...categories(doc, structured, product.title),
    site.name,
  ];
  return validateDetails({
    identifiers: unique,
    specs,
    keywords: keywords.filter((k): k is string => !!k),
    description: description(doc, main),
  })!;
}

/**
 * The codes that name a product, used to find it in OQM: the ones in its details (read from its
 * page, then edited by the person), or its store ID and barcode when it has no details.
 */
export function productIdentifiers(product: Product): Identifier[] {
  if (product.details) return product.details.identifiers;
  const ids: Identifier[] = [storeIdentifier(product)];
  const barcode = product.gtin && barcodeIdentifier(product.gtin);
  if (barcode) ids.push(barcode);
  return ids;
}
