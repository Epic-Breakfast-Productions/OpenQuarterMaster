import { siteProduct } from './adapters/page-utils';
import { storeFromText, stores } from './adapters/stores';
import type { Capture, Line, Purchase } from './domain';

/** Spreadsheet columns: each purchased product line has a row. */
const COLUMNS: { label: string; value: (p: Purchase, l: Line) => unknown }[] = [
  { label: 'Order ID', value: (p) => p.orderId },
  { label: 'Store', value: (_, l) => l.product.marketplace },
  { label: 'Captured At', value: (p) => p.capturedAt },
  { label: 'Order Status', value: (p) => p.status },
  { label: 'Product', value: (_, l) => l.product.title },
  { label: 'Variant', value: (_, l) => l.product.variant },
  { label: 'Product ID', value: (_, l) => l.product.productId },
  { label: 'Quantity', value: (_, l) => l.product.quantity },
  { label: 'Price', value: (_, l) => l.product.priceText },
  { label: 'Delivery', value: (_, l) => l.deliveryStatus },
  { label: 'OQM Item ID', value: (_, l) => l.itemId ?? l.mapping?.itemId },
  { label: 'Skipped', value: (_, l) => (l.excluded ? 'yes' : '') },
  { label: 'Product URL', value: (_, l) => l.product.url },
  { label: 'Order URL', value: (p) => p.sourceUrl },
];

export function escapeCsvValue(value: unknown): string {
  const text = value == null ? '' : String(value);
  // Quote fields containing delimiters, and neutralize leading formula characters for spreadsheets.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** The purchase inbox's orders as CSV. Returns null when there is nothing. */
export function purchasesToCsv(purchases: Purchase[]): string | null {
  const row = (values: unknown[]) => values.map(escapeCsvValue).join(',');
  const rows = purchases.flatMap((p) => p.lines.map((l) => row(COLUMNS.map((c) => c.value(p, l)))));
  if (!rows.length) return null;
  return [COLUMNS.map((c) => escapeCsvValue(c.label)).join(','), ...rows].join('\r\n');
}

/** Splits CSV text into rows of fields, undoing the quoting and formula guard added on export. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\r' || c === '\n') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      rows.push([...row, field]);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  return rows
    .filter((r) => r.some((v) => v.trim()))
    .map((r) => r.map((v) => (/^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v)));
}

/**
 * Reads a file made by Export Purchase Inbox back into receipts, one per order. Rows without an
 * order ID, a store, a product ID or a product name are counted as skipped rather than
 * guessed at.
 */
export function csvToCaptures(text: string): { captures: Capture[]; skipped: number } {
  const [header = [], ...rows] = parseCsv(text);
  const required = ['Order ID', 'Store', 'Product', 'Product ID'];
  const missing = required.filter((label) => !header.includes(label));
  if (missing.length)
    throw new Error(
      `That CSV is missing the column${missing.length === 1 ? '' : 's'} ${missing.join(', ')}. Import Purchase Inbox reads files made by Export Purchase Inbox. (Error FILE-01)`,
    );
  const orders = new Map<string, Capture>();
  let skipped = 0;
  for (const row of rows) {
    const get = (label: string) => (row[header.indexOf(label)] ?? '').trim();
    const site = stores.find((s) => s.marketplace === get('Store')) ?? storeFromText(get('Store'));
    const orderId = get('Order ID');
    const productId = get('Product ID');
    const title = get('Product');
    if (!site || !productId || !title || !orderId) {
      skipped++;
      continue;
    }
    const key = `${site.id}:${orderId}`;
    if (!orders.has(key))
      orders.set(key, {
        source: site.id,
        kind: 'order-detail',
        orderId,
        sourceUrl: site.orderUrl(orderId),
        products: [],
        warnings: ['Imported from a CSV file. Review product identities and quantities.'],
      });
    const quantity = Number(get('Quantity'));
    orders.get(key)!.products.push(
      siteProduct(site, productId, title, {
        url: get('Product URL') || undefined,
        quantity: Number.isInteger(quantity) && quantity > 0 ? quantity : null,
        variant: get('Variant') || undefined,
        priceText: get('Price') || undefined,
      }),
    );
  }
  return { captures: [...orders.values()], skipped };
}

/**
 * Downloads the purchase inbox's orders as a dated CSV file that Import Purchase Inbox reads back.
 * Returns false when there is nothing to export.
 */
export function downloadPurchaseInbox(purchases: Purchase[]): boolean {
  const csv = purchasesToCsv(
    [...purchases].sort((a, b) => b.capturedAt.localeCompare(a.capturedAt)),
  );
  if (!csv) return false;
  // Leading BOM so Excel reads the file as UTF-8.
  const bom = String.fromCharCode(0xfeff);
  const url = URL.createObjectURL(new Blob([bom + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `oqm-purchase-inbox-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
