import { siteFor } from '../adapters/stores';
import type { InventoryItem, Product, PurchaseNote } from '../domain';
import type { OqmClient } from './client';

/** The stored stock's attribute holding its order number. */
export const ORDER_ATTRIBUTE = 'Order';
const CURRENCIES: Record<string, string> = { $: 'USD', '£': 'GBP', '€': 'EUR', '¥': 'JPY' };
/** A price as OQM prices, when it is a plain amount in a known currency, such as "$4.99". */
export function oqmPrices(priceText: string | undefined, label: string) {
  const match = priceText?.match(/([$£€¥])\s*([\d,]+(?:\.\d+)?)/);
  if (!match) return [];
  const amount = Number(match[2].replace(/,/g, ''));
  if (!Number.isFinite(amount)) return [];
  return [
    {
      label,
      asOfDate: new Date().toISOString(),
      // OQM's API docs call this "number", but OQM only reads "amount", as its own website sends.
      flatPrice: { amount, currency: CURRENCIES[match[1]] },
    },
  ];
}

/**
 * A price typed by a person as oqmPrices reads it, such as "$1234.50" for "1,234.5", or undefined
 * when it isn't one. With no currency sign it is in dollars.
 */
export function typedPrice(typed: string): string | undefined {
  const match = typed
    .trim()
    .match(
      /^([$£€¥]?)\s*(\d{1,7}|\d{1,3}(?:,\d{3}){1,2})?(\.\d{1,2})?\s*([$£€¥]?)(?:\s*\/?\s*(?:ea|each))?$/i,
    );
  if (!match) return undefined;
  const [, before, whole = '', cents = '', after] = match;
  if ((!whole && !cents) || (before && after)) return undefined;
  return `${before || after || '$'}${Number(whole.replace(/,/g, '') + cents).toFixed(2)}`;
}

/** Checks a purchase's details from the sidebar; empty ones are left out. */
export function checkPurchaseNote(note: unknown): PurchaseNote | undefined {
  const { name, priceText, store, link } = (note ?? {}) as Record<string, unknown>;
  const text = (v: unknown, max: number) =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;
  const checked: PurchaseNote = {
    name: text(name, 500),
    priceText: text(priceText, 50),
    store: text(store, 100),
    link: text(link, 2000)?.match(/^https?:\/\//) ? text(link, 2000) : undefined,
  };
  return Object.values(checked).some(Boolean) ? checked : undefined;
}

/** The purchase's name, when it differs from the item's own. */
const boughtAs = (note: PurchaseNote | undefined, item: Pick<InventoryItem, 'name'>) =>
  note?.name && note.name !== item.name ? note.name : undefined;
/**
 * One new stored object for an Amount List or Unique item, holding the purchase's price, its
 * store as a keyword, and its page and name (when different from the item's) as attributes.
 */
export function storedFor(item: InventoryItem, quantity: number, note?: PurchaseNote) {
  const unique = item.storageType?.startsWith('UNIQUE');
  const name = boughtAs(note, item);
  return {
    type: unique ? 'UNIQUE' : 'AMOUNT',
    ...(unique ? {} : { amount: { value: quantity, unit: item.unit, scale: 'ABSOLUTE' } }),
    prices: oqmPrices(note?.priceText, note?.store || 'Purchase'),
    keywords: note?.store ? [note.store] : [],
    attributes: {
      ...(name ? { 'Bought as': name } : {}),
      ...(note?.link ? { Link: note.link } : {}),
      // The extension finds an order's stock in the purchased-stock block by this tag.
      ...(note?.order ? { [ORDER_ATTRIBUTE]: note.order } : {}),
    },
  };
}

/** An order line's purchase details, kept with its stock and in its item's description. */
export const orderNote = (orderId: string, product: Product): PurchaseNote => ({
  priceText: product.priceText,
  store: siteFor(product.source).name,
  link: product.url,
  order: orderId,
});

const HEADING = 'Purchases:';
// The heading on a line of its own, so "Purchases:" inside a person's own text isn't taken for it.
const HEADING_LINE = /(?:^|\n)Purchases:(?=\n|$)/;
/** A description's own text, and its "Purchases:" lines if it has any. */
function splitDescription(description = ''): [string, string] {
  const at = description.search(HEADING_LINE);
  return at < 0
    ? [description.trim(), '']
    : [description.slice(0, at).trim(), description.slice(at).trim()];
}
export const ownDescription = (description?: string) => splitDescription(description)[0];
/** `description` with its own text replaced by `text`, keeping its "Purchases:" lines. */
export const withOwnDescription = (description: string | undefined, text: string) =>
  [text.trim(), splitDescription(description)[1]].filter(Boolean).join('\n\n');
/** One purchase as a line of the item's description, such as "Oct 9, 2022, 8:21 AM — 8 units…". */
export function purchaseLine(
  note: PurchaseNote,
  quantity: number,
  unit: string,
  at = new Date(),
  itemName = '',
) {
  const when = at.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
  const name = boughtAs(note, { name: itemName });
  const parts = [
    quantity ? `${quantity} ${unit}` : 'none added',
    name && `of “${name}”`,
    note.priceText && `at ${note.priceText}`,
    note.store && `from ${note.store}`,
    note.order && `in order ${note.order}`,
  ].filter(Boolean);
  return `• ${when} — ${parts.join(' ')}${note.link ? ` (${note.link})` : ''}`;
}
/**
 * Adds a purchase to the item's description, under "Purchases:". Used for every order, and where
 * OQM's stock has no place for it: Bulk items keep one stored amount per block, and nothing is
 * stored for 0 added. The line is added to the description as OQM has it now, read again first, so
 * nothing already in it is lost, even text written since `item` was read.
 */
export async function notePurchase(
  api: OqmClient,
  item: InventoryItem,
  note: PurchaseNote | undefined,
  quantity: number,
) {
  if (!note) return;
  const description = ((await api.getItem(item.id)).description ?? '').trimEnd();
  const line = purchaseLine(note, quantity, item.unit?.string ?? 'units', new Date(), item.name);
  await api.patchItem(item.id, {
    description: HEADING_LINE.test(description)
      ? `${description}\n${line}`
      : `${description}${description ? '\n\n' : ''}${HEADING}\n${line}`,
  });
}
