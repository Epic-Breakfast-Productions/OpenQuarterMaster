import { priceText, text } from '../adapters/page-utils';
import { selectAll } from '../adapters/select';
import { priceInText } from '../recognition/clean-name';

/**
 * Turns elements someone clicked into selectors and patterns for a store file (Teach this store).
 * Selectors are XPath built from the element's stable names (id, data-testid, itemprop …), never
 * from positions such as div[3], so they keep working when the store's page changes a little.
 * Each is checked on the page it came from, and later on a second page.
 */

/** What a picked field holds: text, a price, a number (order number, quantity) or a picture. */
export type Kind = 'text' | 'price' | 'number' | 'image';

/** Part of a line of text. Browsers always say; an unknown display (in tests) counts as inline. */
const isInline = (el: Element) =>
  /^(?:inline|$)/.test(el.ownerDocument.defaultView?.getComputedStyle(el).display ?? '');
/** How many currency signs a price box shows: two means a sale price beside the old one. */
const prices = (el: Element) => (priceText(el).match(/[$€£¥]/g) ?? []).length;

/**
 * What a click on `el` really means. Stores split one value into pieces ("$" "99" "." "99", or a
 * brand and name in separate spans), and a click lands on just one, so the pick grows to the
 * smallest box holding the whole value:
 * - a price: the largest short box around it that still shows exactly one price;
 * - text: the line or heading the clicked piece is part of;
 * - a number: the form field inside, for quantities shown as a box or a list;
 * - a picture: the image inside.
 * Wider and Narrower in the sidebar fix the rare case this gets wrong.
 */
export function snap(el: Element, kind: Kind = 'text'): Element {
  if (kind === 'image') return el.matches('img') ? el : (el.querySelector('img') ?? el);
  if (kind === 'number')
    return el.matches('input, select') ? el : (el.querySelector('input, select') ?? el);
  const body = el.ownerDocument.body;
  if (kind === 'price') {
    let best = el;
    for (let up = el.parentElement, depth = 0; up && up !== body && depth < 6; depth++) {
      const shown = priceText(up);
      // Stop before words ("Price:", "Free shipping") or a second price (a sale's old price).
      if (shown.length > 40 || prices(up) > 1 || /[a-z]{4,}/i.test(shown)) break;
      if (priceInText(shown)) best = up;
      up = up.parentElement;
    }
    return best;
  }
  // Text: a piece inside a line (a span in a heading) means the whole line.
  if (!isInline(el)) return el;
  let block: Element | null = el.parentElement;
  while (block && block !== body && isInline(block)) block = block.parentElement;
  return block && block !== body && text(block).length <= 300 ? block : el;
}

/**
 * The order number in a picked piece of text, and the words just before it. Stores often show
 * the label ("Order #") in a box of its own, so the label may come from the text `around` it.
 */
export function orderNumberIn(text: string, around = ''): { number: string; label: string } | null {
  const numbers = (text.match(/[A-Za-z0-9][A-Za-z0-9-]*\d[A-Za-z0-9-]*/g) ?? []).filter(
    (n) => n.replace(/\D/g, '').length >= 4,
  );
  const number = numbers.sort((a, b) => b.length - a.length)[0];
  if (!number) return null;
  const labelled = text.indexOf(number) > 0 || !around.includes(number) ? text : around;
  // Only the last few words: "Order #", not the heading above it as well.
  const label = labelled
    .slice(0, labelled.indexOf(number))
    .trim()
    .split(/\s+/)
    .slice(-3)
    .join(' ')
    .replace(/^.*[.!?]\s*/, '')
    .replace(/^[^A-Za-z]+/, '');
  return { number, label };
}

/** Attributes stores use to name things, best first. */
const NAMING_ATTRIBUTES = [
  'id',
  'data-testid',
  'data-test',
  'data-test-id',
  'data-automation-id',
  'data-selector',
  'data-qa',
  'data-hook',
  'data-pl',
  'data-component-type',
  'itemprop',
  'name',
  'aria-label',
];
/** How many selectors to keep per element; later ones are fallbacks. */
const KEEP = 6;
/** How far up to look for a named container, when the element itself has no name. */
const ANCESTORS = 4;

/**
 * Whether a name looks written by a person rather than generated: generated names (css-1q2w3e,
 * sc-bdVaJa, :r5:, product_8812734) change every time the store updates its site.
 */
export function looksStable(value: string): boolean {
  return (
    value.length > 0 &&
    value.length <= 60 &&
    // Numbers: product_8812734, r-1x2y3.
    !/\d{3,}/.test(value) &&
    // React and similar: :r5:, {…}.
    !/[:{}()]/.test(value) &&
    // CSS-in-JS prefixes: css-1q2w3e, sc-bdVaJa.
    !/^(?:css|sc|jsx|emotion|styled)-/i.test(value) &&
    // Hashes: a8f3kq, or one stuck on the end: title__x7f2a, price_3kd8s.
    !/^(?=[a-z]*\d)[a-z0-9]{5,}$/i.test(value) &&
    !/[-_](?=[a-z]*\d)[a-z0-9]{4,}$/i.test(value)
  );
}
/** A string as an XPath literal. */
function literal(value: string): string {
  if (!value.includes("'")) return `'${value}'`;
  if (!value.includes('"')) return `"${value}"`;
  return `concat('${value.split("'").join(`', "'", '`)}')`;
}
const tagOf = (el: Element) => el.tagName.toLowerCase().replace(/[^a-z0-9-]/g, '') || '*';

/** The stable names on an element, as XPath conditions, best first. */
function conditions(el: Element): string[] {
  const found: string[] = [];
  for (const name of NAMING_ATTRIBUTES) {
    const value = el.getAttribute(name);
    if (value && looksStable(value)) found.push(`@${name}=${literal(value)}`);
  }
  for (const token of (el.getAttribute('class') ?? '').split(/\s+/))
    if (token.length >= 3 && looksStable(token))
      found.push(`contains(concat(' ',normalize-space(@class),' '),${literal(` ${token} `)})`);
  return found;
}

/**
 * Selectors that find `el` (as the first match) inside `scope`, best first. Inside a row (scope
 * is an element) they start with ".//". Empty when nothing stable names it.
 */
export function xpathsFor(el: Element, scope: ParentNode = el.ownerDocument): string[] {
  const start = scope === el.ownerDocument ? '//' : './/';
  const tag = tagOf(el);
  const own = conditions(el);
  const candidates: string[] = own.map((c) => `${start}${tag}[${c}]`);
  // A named container around it, such as //div[@id='price-box']//span.
  let up = el.parentElement;
  for (let depth = 0; up && depth < ANCESTORS && up !== scope; depth++, up = up.parentElement) {
    for (const c of conditions(up).slice(0, 2)) {
      candidates.push(`${start}${tagOf(up)}[${c}]//${tag}`);
      if (own[0]) candidates.push(`${start}${tagOf(up)}[${c}]//${tag}[${own[0]}]`);
    }
  }
  // The label just before it, such as <span>Price:</span><span>$99</span>. Stores reword
  // labels far less often than they rename boxes.
  const label = el.previousElementSibling;
  const words = label ? text(label) : '';
  if (label && /^[^\d]{2,30}$/.test(words) && /[a-z]/i.test(words))
    candidates.push(
      `${start}${tagOf(label)}[normalize-space()=${literal(words)}]/following-sibling::${tag}[1]`,
    );
  // Headings and the like are often the only one of their kind; a bare tag is kept only then,
  // since "the first span" finds something else as soon as the page changes.
  const bare = `${start}${tag}`;
  if (selectAll(scope, bare).length === 1) candidates.push(bare);
  const finds = (xpath: string) => selectAll(scope, xpath)[0] === el;
  let kept = [...new Set(candidates)].filter(finds);
  // Last resort, when nothing names it: its place inside the nearest named box.
  if (!kept.length) kept = positional(el, scope, start).filter(finds);
  // Fewer matches first: a selector that finds only this element is least likely to drift.
  const count = (xpath: string) => selectAll(scope, xpath).length;
  return kept
    .map((xpath, i) => ({ xpath, i, n: count(xpath) }))
    .sort((a, b) => Number(a.n > 1) - Number(b.n > 1) || a.i - b.i)
    .slice(0, KEEP)
    .map(({ xpath }) => xpath);
}

/** "The 2nd span inside the box named buy-box": for elements with no name of their own. */
function positional(el: Element, scope: ParentNode, start: string): string[] {
  const tag = tagOf(el);
  let up = el.parentElement;
  for (let depth = 0; up && depth < ANCESTORS && up !== scope; depth++, up = up.parentElement) {
    const named = conditions(up)[0];
    if (!named) continue;
    const box = `${start}${tagOf(up)}[${named}]`;
    const index = selectAll(scope, `${box}//${tag}`).indexOf(el) + 1;
    if (index) return [`(${box}//${tag})[${index}]`];
  }
  return [];
}

/**
 * What to keep after the second page: selectors that also worked there, in the first page's
 * order. When the person picked again on the second page and nothing worked on both, the best of
 * each page is kept, so either layout is read.
 */
export function agreed(first: string[], second: string[] | null, worked: string[]): string[] {
  if (second) {
    const both = first.filter((xpath) => second.includes(xpath));
    return both.length ? both.slice(0, 3) : [first[0], second[0]].filter(Boolean);
  }
  return first.filter((xpath) => worked.includes(xpath)).slice(0, 3);
}

/**
 * One product's box on a results page, from two products someone clicked: the two boxes are
 * the children of the smallest element holding both. Returns selectors that find both boxes,
 * best first, or none when the two clicks were in the same box.
 */
export function rowXPaths(a: Element, b: Element): { rows: string[]; rowA: Element | null } {
  const ancestorsOfB = new Set<Element>();
  for (let up: Element | null = b; up; up = up.parentElement) ancestorsOfB.add(up);
  let rowA: Element = a;
  let common = a.parentElement;
  while (common && !ancestorsOfB.has(common)) {
    rowA = common;
    common = common.parentElement;
  }
  if (!common || rowA === a || ancestorsOfB.has(rowA)) return { rows: [], rowA: null };
  let rowB: Element = b;
  while (rowB.parentElement !== common) rowB = rowB.parentElement!;
  const doc = a.ownerDocument;
  const tag = tagOf(rowA) === tagOf(rowB) ? tagOf(rowA) : '*';
  const shared = conditions(rowA).filter((c) => conditions(rowB).includes(c));
  const candidates = [
    ...shared.map((c) => `//${tag}[${c}]`),
    ...conditions(common)
      .slice(0, 2)
      .map((c) => `//${tagOf(common!)}[${c}]/${tag}`),
  ];
  const rows = candidates.filter((xpath) => {
    const found = selectAll(doc, xpath);
    return found.includes(rowA) && found.includes(rowB) && found.length <= 200;
  });
  return { rows: rows.slice(0, 3), rowA };
}

/**
 * One line of an order, with selectors for it: the smallest box around the clicked element that
 * holds the line's product link and has a usable name. Boxes holding another product's link
 * are other lines too, so the search stops there. `isProductLink` says which links name a product.
 */
export function lineAround(
  el: Element,
  isProductLink: (a: Element) => boolean,
): { line: Element; xpaths: string[] } | null {
  for (let up: Element | null = el; up && up !== el.ownerDocument.body; up = up.parentElement) {
    const links = [...up.querySelectorAll('a[href]'), ...(up.matches('a[href]') ? [up] : [])]
      .filter(isProductLink)
      .map((a) => a.getAttribute('href'));
    if (new Set(links).size > 1) break;
    const xpaths = links.length ? boxXPaths(up) : [];
    if (xpaths.length) return { line: up, xpaths };
  }
  return null;
}
/** Selectors for a box such as an order line, found by its own names. */
function boxXPaths(box: Element): string[] {
  const tag = tagOf(box);
  return conditions(box)
    .map((c) => `//${tag}[${c}]`)
    .filter((xpath) => selectAll(box.ownerDocument, xpath).includes(box))
    .slice(0, 3);
}

/** Escapes text for use inside a regular expression. */
export const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Product IDs are at least this many characters, so short numbers (a quantity) aren't IDs. */
export const MIN_ID_LENGTH = 4;
/**
 * A pattern for IDs like these examples: digits stay digits, and the length may be anywhere from
 * half the shortest to double the longest, as two examples say little about a store's range.
 * IDs are never shorter than MIN_ID_LENGTH. IDs saved for imported stores may only hold
 * letters, digits, - and _.
 */
export function idPattern(examples: string[]): string {
  const lengths = examples.map((id) => id.length);
  const min = Math.max(MIN_ID_LENGTH, Math.floor(Math.min(...lengths) / 2));
  const max = Math.max(min, Math.min(80, Math.max(...lengths) * 2));
  const range = `{${min},${max}}`;
  if (examples.every((id) => /^\d+$/.test(id))) return `\\d${range}`;
  if (examples.every((id) => /^[A-Z0-9]+$/.test(id))) return `[A-Z0-9]${range}`;
  return `[A-Za-z0-9_-]${range}`;
}
/** Order numbers keep their shape: 123-1234567-1234567 stays three groups of digits. */
export function orderPattern(example: string): string {
  return (example.match(/\d+|[A-Za-z]+|./g) ?? [])
    .map((run) =>
      /^\d/.test(run)
        ? `\\d{${Math.max(1, run.length - 1)},${run.length + 1}}`
        : /^[A-Za-z]/.test(run)
          ? `[A-Za-z]{${run.length}}`
          : escapeRegex(run),
    )
    .join('');
}

const commonStart = (a: string, b: string) => {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(0, i);
};
const commonEnd = (a: string, b: string) =>
  [...commonStart([...a].reverse().join(''), [...b].reverse().join(''))].reverse().join('');

/** The part of a path segment before and after the ID, as a pattern that fits both pages. */
function around(one: string, two: string, end: boolean): string {
  if (one === two) return escapeRegex(one);
  if (end) {
    const shared = commonStart(one, two);
    return `${escapeRegex(shared)}[^/]*`;
  }
  const shared = commonEnd(one, two);
  return `[^/]*${escapeRegex(shared)}`;
}
/** Path segments that stay the same are kept; ones that change become "anything". */
function segments(one: string[], two: string[]): string {
  if (one.length !== two.length) {
    const shared: string[] = [];
    while (
      shared.length < Math.min(one.length, two.length) &&
      one[shared.length] === two[shared.length]
    )
      shared.push(escapeRegex(one[shared.length]));
    return [...shared.map((s) => `${s}/`), '(?:[^/]+/)*'].join('');
  }
  return one.map((s, i) => (s === two[i] ? `${escapeRegex(s)}/` : '[^/]+/')).join('');
}

/**
 * A productId.pages pattern from two product pages' addresses, for stores whose addresses don't
 * hold the ID: path segments that stay the same are kept, ones that change become "anything".
 */
export function pagePattern(one: URL, two: URL): string {
  const [a, b] = [one, two].map((url) => url.pathname.split('/').filter(Boolean));
  if (a.length === b.length)
    return `^/${a.map((s, i) => (s === b[i] ? escapeRegex(s) : '[^/]+')).join('/')}/?$`;
  const shared: string[] = [];
  while (shared.length < Math.min(a.length, b.length) && a[shared.length] === b[shared.length])
    shared.push(escapeRegex(a[shared.length]));
  return `^${shared.map((s) => `/${s}`).join('')}(?:/[^/]+)+/?$`;
}

/** Where an ID sits in an address: in a path segment, at a character range, or a parameter. */
export type IdSpot = { segment: number; start: number; end: number } | { param: string };

/**
 * A fromUrl rule (see store-file.ts) that finds the ID on both pages, from where it sits on
 * each. Both pages must have it in the same kind of place.
 */
export function urlRule(
  first: { url: URL; spot: IdSpot },
  second: { url: URL; spot: IdSpot },
): string | { param: string } {
  if ('param' in first.spot) return { param: first.spot.param };
  if ('param' in second.spot) throw new Error('The ID is in a different place on the two pages.');
  const ids = [first, second].map(({ url, spot }) => {
    const parts = url.pathname.split('/').slice(1);
    const s = spot as { segment: number; start: number; end: number };
    const segment = parts[s.segment];
    return {
      before: parts.slice(0, s.segment),
      after: parts.slice(s.segment + 1),
      head: segment.slice(0, s.start),
      id: segment.slice(s.start, s.end),
      tail: segment.slice(s.end),
    };
  });
  const [a, b] = ids;
  const after =
    a.after.length === b.after.length && a.after.length
      ? `/${a.after.map((s, i) => (s === b.after[i] ? escapeRegex(s) : '[^/]+')).join('/')}`
      : a.after.length || b.after.length
        ? '(?:/[^/]+)*'
        : '';
  return (
    `^/${segments(a.before, b.before)}` +
    `${around(a.head, b.head, false)}(${idPattern([a.id, b.id])})${around(a.tail, b.tail, true)}` +
    `${after}/?$`
  );
}
