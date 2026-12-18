import type { Product } from '../domain';
import type { Store } from './site-adapter';

/** Helpers shared by store adapters. */

/** Visible text with whitespace collapsed. */
export function text(el: Element | null): string {
  if (!el) return '';
  const rendered = (el as HTMLElement).innerText;
  if (typeof rendered === 'string') return rendered.replace(/\s+/g, ' ').trim();
  const walker = el.ownerDocument.createTreeWalker(el, 4); // Text nodes, separated at element boundaries.
  const parts: string[] = [];
  let node: Node | null;
  while ((node = walker.nextNode())) parts.push(node.nodeValue ?? '');
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * A price's text, put back together when the store splits it into pieces: "$", "99", ".", "99"
 * become "$99.99", and cents drawn small and raised ($99<sup>99</sup>) get their decimal point.
 * Plain text, or text() of the same element, would read those as "$ 99 . 99" or "$9999".
 */
export function priceText(el: Element | null): string {
  if (!el) return '';
  const walker = el.ownerDocument.createTreeWalker(el, 4);
  let out = '';
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const piece = (node.nodeValue ?? '').replace(/\s+/g, ' ');
    const raised = node.parentElement?.closest('sup');
    // Raised cents after whole dollars, with no point of their own yet.
    if (raised && el.contains(raised) && /^\s*\d{2}\s*$/.test(piece) && /\d\s*$/.test(out))
      out = `${out.trimEnd()}.${piece.trim()}`;
    else out += piece;
  }
  // Pieces kept apart only by markup spacing: "$ 99 . 99".
  return out
    .replace(/([$€£¥])\s+(?=\d)/g, '$1')
    .replace(/(\d)\s*\.\s*(\d)/g, '$1.$2')
    .trim();
}

/** Keeps an image URL only if it is HTTPS on the store's own image host. */
export function safeImage(raw: string | undefined, site: Store): string | undefined {
  try {
    const u = new URL(raw ?? '');
    if (u.protocol === 'https:' && site.isImageHost(u.hostname)) return u.href;
  } catch {
    /* Optional metadata. */
  }
}

/**
 * A UPC, EAN or GTIN in one standard 14-digit form, so the same code matches across stores (UPC
 * 012345678905 and EAN 0012345678905 are one product). Undefined unless the check digit is right.
 */
export function normalizeGtin(raw: unknown): string | undefined {
  const code = typeof raw === 'number' ? String(raw) : raw;
  if (typeof code !== 'string' || !/^(\d{8}|\d{12,14})$/.test(code) || !/[1-9]/.test(code)) return;
  const digits = code.padStart(14, '0');
  const sum = [...digits].reduce((total, d, i) => total + Number(d) * (i % 2 ? 1 : 3), 0);
  return sum % 10 === 0 ? digits : undefined;
}

/** The one code in a list. Several different codes mean the page shows several products. */
function onlyGtin(raw: unknown[]): string | undefined {
  const codes = new Set(raw.map(normalizeGtin).filter(Boolean));
  return codes.size === 1 ? [...codes][0] : undefined;
}

/** Values of gtin, gtin12, gtin13 and similar keys anywhere in structured data. */
function structuredGtins(value: unknown, found: unknown[] = []): unknown[] {
  if (!value || typeof value !== 'object') return found;
  for (const [key, child] of Object.entries(value)) {
    if (/^gtin(8|12|13|14)?$/i.test(key)) found.push(child);
    else structuredGtins(child, found);
  }
  return found;
}

/**
 * The code of the product a page is about: structured data first, then a labeled "UPC: …" in the
 * text. A wrong code is worse than none, so a page with several different codes gives none.
 */
export function pageGtin(doc: Document): string | undefined {
  const structured: unknown[] = [];
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      structuredGtins(JSON.parse(script.textContent ?? ''), structured);
    } catch {
      /* Ignore unrelated or malformed structured data. */
    }
  }
  for (const el of doc.querySelectorAll('[itemprop^="gtin"]'))
    structured.push(el.getAttribute('content') ?? text(el));
  if (structured.some(normalizeGtin)) return onlyGtin(structured);
  const labeled = /\b(?:UPC|EAN|GTIN)(?:-?(?:A|8|12|13|14))?\b\D{0,8}(\d{8,14})\b/gi;
  return onlyGtin([...text(doc.body).matchAll(labeled)].map((match) => match[1]));
}

/** The URL if it is HTTPS on one of the store's hosts with no embedded credentials, else null. */
export function storeUrl(raw: string | URL, hosts: string[] | RegExp): URL | null {
  try {
    const u = typeof raw === 'string' ? new URL(raw) : raw;
    const known = Array.isArray(hosts) ? hosts.includes(u.hostname) : hosts.test(u.hostname);
    return u.protocol === 'https:' && known && !u.username && !u.password ? u : null;
  } catch {
    return null;
  }
}

/** A product with the store's canonical URL; `extra` fills the optional fields. */
export const siteProduct = (
  site: Store,
  productId: string,
  title: string,
  extra: Partial<Product> = {},
): Product => ({
  source: site.id,
  marketplace: site.marketplace,
  productId,
  title: title.slice(0, 500),
  quantity: null,
  ...extra,
  url: site.productUrl(productId, extra.url),
});

/**
 * A line's purchased quantity: the first quantity input or select among `fields`, then a
 * data-quantity attribute, then the text of `labels`, then "Qty: 2" anywhere in the line.
 * Only real form fields are read for a value, so a wrapper matched by a broad selector (for
 * example [data-testid*="quantity"] on a stepper) never hides the input inside it.
 */
/** A product link and the product ID it names. */
export type ProductLink = [id: string, link: Element];
/**
 * An order line found by structure, since stores rename their classes: the largest container
 * around a product link that holds no other product's link, nor the same product's other line
 * (each has its own quantity). `links` is every product link in `scope`.
 */
export function lineFor([id, link]: ProductLink, scope: Element, links: ProductLink[]): Element {
  const quantities = (el: Element) => text(el).match(/(?:Qty|Quantity)\s*:?\s*\d/gi)?.length ?? 0;
  let row = link;
  for (let up = link.parentElement; up && up !== scope; up = up.parentElement) {
    const container = up;
    if (links.some(([other, a]) => other !== id && container.contains(a))) break;
    if (quantities(row) && quantities(container) > quantities(row)) break;
    row = up;
  }
  return row;
}
export function lineQuantity(row: Element, fields: string, labels = ''): number | null {
  const field = [...row.querySelectorAll(fields)].find(
    (el) => el.tagName === 'INPUT' || el.tagName === 'SELECT',
  ) as HTMLInputElement | HTMLSelectElement | undefined;
  const raw =
    field?.value ||
    row.getAttribute('data-quantity') ||
    (labels ? text(row.querySelector(labels)) : '');
  // No leading \b: rendered text can join inline elements, e.g. "12 PackQuantity: 2".
  const parsed =
    raw.match(/^(?:Qty(?:uantity)?\s*:?\s*)?(\d+)$/i) ??
    text(row).match(/(?:Qty|Quantity)\s*:?\s*(\d+)\b/i);
  const n = parsed ? Number(parsed[1]) : NaN;
  return Number.isSafeInteger(n) && n > 0 && n <= 1_000_000 ? n : null;
}
