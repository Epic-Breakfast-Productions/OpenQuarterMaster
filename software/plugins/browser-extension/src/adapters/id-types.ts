import type { Identifier, IdentifierType } from '../domain';
import { normalizeGtin } from './page-utils';

/**
 * Kinds of product ID with strict rules, so a store file can say "this store's IDs are UPCs" or
 * "ASINs" instead of guessing a pattern from examples. Barcodes and ISBNs mean the same thing on
 * every site and carry a check digit; the store kinds belong to one well-known store each.
 * A store file names one with productId.type (see store-file.ts).
 */
export interface IdType {
  /** What store files call it. */
  id: string;
  /** Its name, also the store's default label for its IDs. */
  name: string;
  /** Whether an ID is this kind: shape, and check digit where there is one. */
  test: (id: string) => boolean;
  /** OQM's identifier type, for barcodes and ISBNs. */
  identifier?: IdentifierType;
  /** For a store's own kind: its hosts. Teach this store offers it only there. */
  hosts?: string[];
}

const gtinOf = (digits: number) => (id: string) =>
  new RegExp(`^\\d{${digits}}$`).test(id) && !!normalizeGtin(id);
/** ISBN-10: nine digits and a check digit (X for 10), weighted 10 down to 1, summing to 0 mod 11. */
function isbn10(id: string): boolean {
  if (!/^\d{9}[\dX]$/.test(id)) return false;
  const sum = [...id].reduce((t, c, i) => t + (c === 'X' ? 10 : Number(c)) * (10 - i), 0);
  return sum % 11 === 0;
}

export const ID_TYPES: IdType[] = [
  // Barcodes and book numbers: the same on every site.
  { id: 'upc', name: 'UPC', identifier: 'UPC_A', test: gtinOf(12) },
  {
    id: 'ean13',
    name: 'EAN',
    identifier: 'EAN_13',
    test: (id) => gtinOf(13)(id) && !/^97[89]/.test(id),
  },
  { id: 'ean8', name: 'EAN-8', identifier: 'EAN_8', test: gtinOf(8) },
  { id: 'gtin14', name: 'GTIN', identifier: 'GTIN_14', test: gtinOf(14) },
  {
    id: 'isbn13',
    name: 'ISBN',
    identifier: 'ISBN_13',
    test: (id) => gtinOf(13)(id) && /^97[89]/.test(id),
  },
  { id: 'isbn10', name: 'ISBN-10', identifier: 'ISBN_10', test: isbn10 },
  // Well-known stores' own IDs.
  {
    id: 'asin',
    name: 'ASIN',
    hosts: ['amazon.com'],
    // B0 and eight letters or digits; books use their ISBN-10.
    test: (id) => /^B0[A-Z0-9]{8}$/.test(id) || isbn10(id),
  },
  {
    id: 'homedepot',
    name: 'Internet #',
    hosts: ['homedepot.com'],
    test: (id) => /^\d{9}$/.test(id),
  },
  { id: 'bestbuy', name: 'SKU', hosts: ['bestbuy.com'], test: (id) => /^\d{7}$/.test(id) },
  {
    id: 'newegg',
    name: 'item #',
    hosts: ['newegg.com'],
    // Newegg's own items (N82E + 11 digits), and marketplace sellers' (9SI…).
    test: (id) => /^N82E\d{11}$/.test(id) || /^9SI[A-Z0-9]{10,13}$/.test(id),
  },
];

/** A UPC-E is a UPC with its zeros squeezed out, so its check digit is the full UPC's. */
function upcE(code: string): boolean {
  const [, system, body, last, check] = code.match(/^([01])(\d{5})(\d)(\d)$/) ?? [];
  if (!system) return false;
  const n = Number(last);
  const full =
    n <= 2
      ? `${body.slice(0, 2)}${last}0000${body.slice(2)}`
      : n <= 4
        ? `${body.slice(0, n)}00000${body.slice(n)}`
        : `${body}0000${last}`;
  return !!normalizeGtin(system + full + check);
}
/** Barcodes and book numbers as OQM has them: their names, an example, and their own rules. */
const BARCODES: Partial<Record<IdentifierType, { name: string; example: string }>> = {
  UPC_A: { name: 'UPC-A', example: '012345678905' },
  UPC_E: { name: 'UPC-E', example: '01234565' },
  EAN_8: { name: 'EAN-8', example: '96385074' },
  EAN_13: { name: 'EAN-13', example: '4006381333931' },
  GTIN_14: { name: 'GTIN-14', example: '10012345678902' },
  ISBN_10: { name: 'ISBN-10', example: '0306406152' },
  ISBN_13: { name: 'ISBN-13', example: '9780306406157' },
};
/** A typed code as it is saved: a barcode or ISBN without the dashes and spaces it is printed with. */
export const typedCode = (type: IdentifierType, value: string) =>
  type in BARCODES ? value.replace(/[\s-]/g, '').toUpperCase() : value.trim();
/** What is wrong with a typed code for its type, or '' when it is right. */
export function codeProblem({ type, value }: Pick<Identifier, 'type' | 'value'>): string {
  const barcode = BARCODES[type];
  if (!barcode) return '';
  const code = typedCode(type, value);
  // An EAN-13 that starts with 978 or 979 is an ISBN too, and is right as either.
  const right =
    type === 'UPC_E'
      ? upcE(code)
      : type === 'EAN_13'
        ? gtinOf(13)(code)
        : ID_TYPES.find((t) => t.identifier === type)!.test(code);
  return right
    ? ''
    : `This isn't a valid ${barcode.name}. Check each digit, for example ${barcode.example}.`;
}

export const idType = (id: string | undefined) => ID_TYPES.find((t) => t.id === id);

/** Whether `host` is one of the type's stores (or any site, for barcodes and ISBNs). */
const typeFitsHost = (type: IdType, host: string) =>
  !type.hosts || type.hosts.some((h) => host === h || host.endsWith(`.${h}`));

/** The kinds that every example fits, on this host: barcodes first, then the store's own. */
export function matchingIdTypes(examples: string[], host: string): IdType[] {
  return ID_TYPES.filter(
    (type) => typeFitsHost(type, host) && examples.every((id) => type.test(id)),
  );
}

/**
 * The words in some text that could be a product ID, best first: ones with a digit before ones
 * without, then longest first. A barcode written in groups ("0 12345 67890 5") also counts,
 * with its spaces and dashes taken out.
 */
export function idCandidates(text: string): string[] {
  const words = text.match(/[A-Za-z0-9][A-Za-z0-9_-]*/g) ?? [];
  const grouped = (text.match(/\d[\d -]{6,}\d/g) ?? [])
    .map((run) => run.replace(/[ -]/g, ''))
    .filter((run) => /^\d{8,14}$/.test(run));
  const score = (w: string) => (/\d/.test(w) ? 1000 : 0) + w.length;
  return [...new Set([...grouped, ...words])].sort((a, b) => score(b) - score(a));
}
