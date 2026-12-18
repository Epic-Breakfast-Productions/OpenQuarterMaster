import {
  isClosed,
  mappingKey,
  positiveInteger,
  productKey,
  purchaseKey,
  sameOrder,
  targetKey,
  validateDetails,
  type Capture,
  type Line,
  type Purchase,
  type State,
} from './domain';
import { productIdentifiers } from './recognition/details';

/**
 * Merge a complete receipt into local state. This function never contacts OQM. Reading an order's
 * page again updates that order. Otherwise a repeated order number makes a second order, flagged
 * as a duplicate of the first: `typed` receipts always do, being entered by a person.
 */
export function recordReceipt(
  state: State,
  capture: Capture,
  typed = false,
): {
  purchase: Purchase;
  changed: boolean;
} {
  if (capture.kind === 'cart' || !capture.orderId || !capture.products.length) {
    throw new Error(
      'This receipt is missing its order number or its products. Open the order details page on the store, or add the receipt by hand. (Error ORDER-07)',
    );
  }

  const base = purchaseKey(capture);
  const same = Object.values(state.purchases).filter((p) => sameOrder(p.key, base));
  const existing = typed ? undefined : same.find((p) => !p.typed);
  if (existing?.status === 'ignored') return { purchase: existing, changed: false };

  // An order stays in its original database even after connection settings change.
  const target = existing?.target ?? { ...state.settings };
  const newLines: Line[] = capture.products
    .filter(
      (product) =>
        !existing?.lines.some((line) => productKey(line.product) === productKey(product)) &&
        // Seen again without a quantity, it is likely a recommendation, which change every visit.
        (!existing || product.quantity !== null),
    )
    .map((product) => ({
      product,
      mapping: state.mappings[mappingKey(target, product)],
      phase: 'pending',
    }));

  if (existing) {
    if (existing.status === 'done' && !newLines.length) {
      return { purchase: existing, changed: false };
    }

    const newWarnings = capture.warnings.filter((warning) => !existing.warnings.includes(warning));
    if (!newLines.length) {
      return { purchase: existing, changed: false };
    }

    if (existing.status === 'done') {
      newWarnings.push(
        'The store revealed additional products for an imported order. Review the new lines; previously imported lines will not be imported again.',
      );
    }

    // Re-reading the page may add lines, but must not undo the user's edits.
    existing.lines.push(...newLines);
    existing.warnings.push(...newWarnings);
    existing.approved = false;
    existing.status = 'review';
    return { purchase: existing, changed: true };
  }

  if (Object.keys(state.purchases).length >= 1000) {
    throw new Error(
      'Local order history is full (1,000 orders). Export a backup, then clear completed history on the Local data page. (Error FILE-04)',
    );
  }

  // A key is never used twice, even once its order is deleted: the record of stock added uses it.
  let key = base;
  for (let n = 2; state.purchases[key] || state.history?.some((h) => h.orderKey === key); n++)
    key = `${base}#${n}`;
  const other = same.find((p) => p.status !== 'ignored');
  const purchase: Purchase = {
    key,
    orderId: capture.orderId,
    sourceUrl: capture.sourceUrl,
    capturedAt: new Date().toISOString(),
    target,
    lines: newLines,
    warnings: [...capture.warnings],
    approved: false,
    status: 'review',
    attempts: 0,
    ...(typed ? { typed } : {}),
    ...(other
      ? { duplicate: { key: other.key, products: other.lines.map((l) => l.product.title) } }
      : {}),
  };
  state.purchases[key] = purchase;
  return { purchase, changed: true };
}

// Stock added from the sidebar up to a day before an order was read, as on the same shopping
// trip, counts for that order.
const SAME_TRIP_MS = 86_400_000;

/**
 * Marks an open order's lines added when their product's stock was already added from the
 * sidebar, as when a cart's product is added from This item and its order is then read. Each sidebar
 * addition counts for one order only. An order with every line added moves to purchase history.
 * Returns whether anything changed. This function never contacts OQM.
 */
export function markSidebarAdditions(state: State, now = new Date()): boolean {
  let changed = false;
  for (const p of Object.values(state.purchases)) {
    if (isClosed(p) || p.duplicate) continue;
    const since = new Date(Date.parse(p.capturedAt) - SAME_TRIP_MS).toISOString();
    let marked = false;
    for (const line of p.lines) {
      if (line.excluded || line.phase !== 'pending') continue;
      const added = (state.history ?? []).find(
        (h) =>
          !h.orderKey &&
          h.stock === 'added' &&
          h.productKey === productKey(line.product) &&
          h.at >= since &&
          (!p.target.database || h.database === p.target.database),
      );
      if (!added) continue;
      added.orderKey = p.key;
      line.phase = 'done';
      line.itemId = added.itemId;
      marked = true;
    }
    if (marked && p.lines.every((l) => l.excluded || l.phase === 'done')) {
      p.status = 'done';
      p.completedAt = now.toISOString();
    }
    changed ||= marked;
  }
  return changed;
}

/**
 * The fields of an order line that Review shows as sent to OQM and that its pencil buttons edit,
 * by their labels. The OQM item itself is chosen through Edit match.
 */
export const LINE_FIELDS = {
  name: 'OQM item name',
  quantity: 'Quantity',
  price: 'Default price',
  variant: 'Variant',
  codes: 'Codes',
  attributes: 'Attributes',
  keywords: 'Keywords',
  description: 'Description',
} as const;
export type LineField = keyof typeof LINE_FIELDS;

/** A line's field as text to edit: codes and attributes one "Name: value" per line. */
export function lineFieldText(line: Line, field: LineField): string {
  const { product } = line;
  const details = product.details;
  switch (field) {
    case 'quantity':
      return String(product.quantity ?? '');
    case 'price':
      return product.priceText ?? '';
    case 'variant':
      return product.variant ?? '';
    case 'codes':
      return productIdentifiers(product)
        .map((id) => `${id.label || id.type}: ${id.value}`)
        .join('\n');
    case 'attributes':
      return Object.entries(details?.specs ?? {})
        .map(([name, value]) => `${name}: ${value}`)
        .join('\n');
    case 'keywords':
      return (details?.keywords ?? []).join(', ');
    case 'description':
      return details?.description ?? '';
    case 'name':
      return line.mapping?.itemName ?? (line.newName || product.title);
  }
}

/** "Name: value" lines as pairs; a line without a name has an empty one. */
function namedLines(text: string): [string, string][] {
  return text
    .split('\n')
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => {
      const colon = row.indexOf(':');
      return colon > 0 ? [row.slice(0, colon).trim(), row.slice(colon + 1).trim()] : ['', row];
    });
}

/** Changes a line's field from the text edited in Review, within the extension's limits. */
export function setLineField(line: Line, field: LineField, text: string): void {
  const { product } = line;
  line.edited = true;
  if (field === 'name') {
    // A linked line keeps its OQM item's name; changing that is changing the match.
    if (line.mapping) return;
    const name = text.trim();
    if (!name || name.length > 500) throw new Error('Enter an item name (up to 500 characters).');
    line.newName = name;
    return;
  }
  if (field === 'quantity') {
    const quantity = Number(text.trim());
    if (!positiveInteger(quantity))
      throw new Error('Enter a positive whole number for the quantity.');
    product.quantity = quantity;
    return;
  }
  if (field === 'price' || field === 'variant') {
    const value = text.trim().slice(0, field === 'price' ? 80 : 200);
    if (field === 'price') product.priceText = value || undefined;
    else product.variant = value || undefined;
    return;
  }
  const details = product.details ?? {
    identifiers: productIdentifiers(product),
    specs: {},
    keywords: [],
  };
  if (field === 'codes')
    // A code keeps its type (such as UPC-A) when only its name changed; a new one is generic.
    details.identifiers = namedLines(text).map(([label, value]) => ({
      type: details.identifiers.find((id) => id.value === value)?.type ?? 'GENERIC',
      label,
      value,
    }));
  else if (field === 'attributes')
    details.specs = Object.fromEntries(namedLines(text).filter(([name]) => name));
  else if (field === 'keywords')
    details.keywords = text
      .split(/[,\n]/)
      .map((k) => k.trim())
      .filter(Boolean);
  else if (field === 'description') details.description = text.trim();
  else throw new Error("That field can't be changed here.");
  product.details = validateDetails(details);
}

/**
 * Points an order at the settings as they are now: one read before a database or storage block was
 * chosen would otherwise never find them. An order already being added keeps its own database.
 */
export function useCurrentSettings(state: State, p: Purchase): void {
  const { settings } = state;
  if (targetKey(p.target) === targetKey(settings)) {
    // Without a block for purchased stock, the order keeps the one chosen for it in the sidebar.
    if (settings.purchaseBlock) p.target.purchaseBlock = settings.purchaseBlock;
    return;
  }
  if (p.target.purchaseBlock || p.lines.some((l) => l.phase !== 'pending')) return;
  p.target = { ...settings };
  // Items it was linked to are in the other database.
  for (const line of p.lines) {
    line.mapping = state.mappings[mappingKey(settings, line.product)];
    if (line.choice === 'existing') line.choice = undefined;
  }
}
