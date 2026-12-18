/** Turns the raw text stores put in titles and prices into something fit to save. */

const ENTITIES: Record<string, string> = {
  amp: '&',
  apos: "'",
  copy: '©',
  deg: '°',
  gt: '>',
  hellip: '…',
  ldquo: '“',
  lsquo: '‘',
  lt: '<',
  mdash: '—',
  nbsp: ' ',
  ndash: '–',
  quot: '"',
  rdquo: '”',
  reg: '®',
  rsquo: '’',
  times: '×',
  trade: '™',
};
/** Zero-width, soft-hyphen, bidi and control characters. Temu pads its pages with these. */
const HIDDEN = /[\p{Cc}\p{Cf}]/gu;

/** Badge text stores mix into titles. Add a store's own under `junk` in its site profile. */
const BADGES = [
  /^(?:sponsored|new listing)\b[:\s-]*/i,
  /\s*opens in a new (?:window|tab)(?: or tab)?\.?$/i,
];
/** Separators a store's name can follow, as in "Drill - Walmart.com" or "Drill: Adafruit". */
const SEPARATOR = /\s[-|–—•·]\s|:\s|\.\s/g;
const LONGEST_STORE_SUFFIX = 40;

const squash = (raw: string) => raw.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function decodeEntities(raw: string): string {
  return raw.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, dec, hex, name) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? whole;
    const code = dec ? Number(dec) : parseInt(hex, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

/** Readable text: entities decoded, hidden characters gone, whitespace collapsed. */
export function cleanText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return decodeEntities(raw)
    .replace(/[\t\n\r]/g, ' ')
    .replace(HIDDEN, '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Whether this text is just the store's name, optionally followed by a number. */
function isStoreName(segment: string, storeWords: string[]): boolean {
  const squashed = squash(segment).replace(/\d+$/, '');
  return storeWords.some((word) => squashed === word || squashed === `${word}com`);
}

/** Removes a store name at either end: "Amazon.com: Drill" or "Drill - AliExpress 1420". */
function withoutStoreName(name: string, storeWords: string[]): string {
  const separators = [...name.matchAll(SEPARATOR)];
  const last = separators.at(-1);
  if (last) {
    const suffix = name.slice(last.index + last[0].length);
    const named = storeWords.some((word) => squash(suffix).includes(word));
    if (named && suffix.length <= LONGEST_STORE_SUFFIX) return name.slice(0, last.index).trim();
  }
  const first = separators[0];
  if (first && isStoreName(name.slice(0, first.index), storeWords))
    return name.slice(first.index + first[0].length).trim();
  return name;
}

/**
 * A product name without store names or badges, or '' when nothing usable is left (just the
 * store's name, a price or digits), so the caller can try its next source.
 */
export function cleanName(raw: unknown, storeWords: string[], junk: RegExp[] = []): string {
  const words = storeWords.map(squash).filter((word) => word.length >= 3);
  let name = cleanText(raw);
  for (const pattern of [...BADGES, ...junk]) name = name.replace(pattern, '').trim();
  name = withoutStoreName(name, words);
  if (!/\p{L}{2,}/u.test(name) || isStoreName(name, words)) return '';
  return name.slice(0, 500);
}

/** A shorter name to suggest for a new OQM item, cut between words. The person can edit it. */
export function suggestedItemName(title: string, longest = 100): string {
  if (title.length <= longest) return title;
  const cut = title.slice(0, longest + 1);
  const end = cut.lastIndexOf(' ');
  return (end > 0 ? cut.slice(0, end) : cut.slice(0, longest)).replace(/[\s,;:|/&-]+$/, '');
}

/**
 * The number in "1,250", "4,321.98", "4.321,98" or "12,50". When both marks appear, the last one
 * is the decimal point. A single kind of mark separates thousands if it appears more than once or
 * is followed by exactly three digits; otherwise it is the decimal point.
 */
export function parseAmount(raw: unknown): number {
  if (typeof raw === 'number') return raw;
  const text = String(raw ?? '').replace(/[\s'’]/g, '');
  if (!/^\d[\d.,]*$/.test(text)) return NaN;
  const last = Math.max(text.lastIndexOf('.'), text.lastIndexOf(','));
  if (last < 0) return Number(text);
  const mark = text[last];
  const onlyKind = !text.includes(mark === '.' ? ',' : '.');
  const grouping = onlyKind && (text.indexOf(mark) !== last || text.length - last === 4);
  if (grouping) return Number(text.replace(/[.,]/g, ''));
  return Number(`${text.slice(0, last).replace(/[.,]/g, '')}.${text.slice(last + 1)}`);
}

/** Currencies usually written "1.234,56". Their prices keep that style instead of being "corrected". */
const DECIMAL_COMMA = new Set([
  'EUR',
  'BRL',
  'ARS',
  'CLP',
  'COP',
  'IDR',
  'TRY',
  'DKK',
  'NOK',
  'SEK',
  'PLN',
  'CZK',
  'HUF',
  'RON',
  'RUB',
  'UAH',
  'VND',
]);

/**
 * "1,250" or "4,321.98", with cents only when there are any. Currencies written with a decimal
 * comma come out as "1.250" or "4.321,98" instead.
 */
function amountText(value: number, currency?: string): string {
  const cents = Number.isInteger(Math.round(value * 100) / 100) ? 0 : 2;
  const text = new Intl.NumberFormat('en-US', {
    ...(currency && { style: 'currency', currency }),
    minimumFractionDigits: cents,
    maximumFractionDigits: 2,
  }).format(value);
  if (!currency || !DECIMAL_COMMA.has(currency)) return text;
  return text.replace(/[.,]/g, (mark) => (mark === '.' ? ',' : '.'));
}

/** "$17.50" from an amount and currency code; undefined when the amount is not a real price. */
export function formatPrice(amount: unknown, currency?: unknown): string | undefined {
  const value = parseAmount(amount);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  const code = cleanText(currency).toUpperCase();
  try {
    if (code) return amountText(value, code);
  } catch {
    /* Not a currency code: show the plain amount. */
  }
  return amountText(value);
}

/**
 * The first price in displayed text, such as "$7.28" from "$7.28 New shoppers save $54.17".
 * Dollar, pound and yen prices are written "4,321.98" whichever marks the page used. Euro prices
 * are left as the page wrote them, since "4.321,98" is usual there.
 */
export function priceInText(raw: string): string | undefined {
  const found = cleanText(raw).match(/([$€£¥]|US \$)\s?(\d(?:[\d,.]*\d)?)/);
  if (!found) return undefined;
  if (found[1] === '€') return found[0];
  const value = parseAmount(found[2]);
  return Number.isFinite(value) ? found[1] + amountText(value) : undefined;
}
