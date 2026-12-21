import { siteFor } from '../adapters/stores';
import {
  isObjectId,
  isReceived,
  orderAdditionId,
  parseUrl,
  plainCode,
  positiveQuantity,
  productKey,
  sameOrder,
  STORAGE_TYPES,
  // targetKey, TODO: (After nonstorage update) uncomment with checkReceived below.
  validateDetails,
  type StorageType,
  type Identifier,
  type InventoryItem,
  type Line,
  type Purchase,
  type Product,
  type State,
} from '../domain';
import { productIdentifiers } from '../recognition/details';
import { findByIdentifiers, forgetListed, mappingFor } from './catalog';
import { addOnce, removeOnce, resolveUncertain, StockUncertainError } from './history';
import { attachProductImage } from './images';
import {
  oqmPrices,
  ORDER_ATTRIBUTE,
  orderNote,
  ownDescription,
  withOwnDescription,
} from './purchase';
import { ApiError, OqmClient } from './client';

/** The item's links, plus this product's page if it is not already linked. */
function withProductLink(item: Pick<InventoryItem, 'associatedLinks'>, product: Product) {
  const links = [...(item.associatedLinks ?? [])];
  // A product from a store known only by its name may have no page.
  if (product.url && !links.some((l) => l.link === product.url))
    links.push({
      label: `${siteFor(product.source).name} ${product.productId}`,
      link: product.url,
    });
  return links;
}
/**
 * Orders are added to the storage block for purchased stock, chosen in Connection settings, or else
 * to the block chosen for the order in the sidebar.
 * TODO: (After nonstorage update) OQM plans options for stock that isn't in storage (such as items on order). When OQM adds
 * them, rework the extension to use those for orders instead of this block and the Order tag.
 */
export const NO_PURCHASE_BLOCK =
  'No storage block is chosen for this order. Choose one above Add to OQM, or choose a default storage block in settings. (Error STOCK-02)';
/** The store's price as an OQM default price. */
const defaultPrices = (product: Product) =>
  oqmPrices(product.priceText, siteFor(product.source).name);

/** The OQM fields chosen in the sidebar's Add a new catalog item form. */
export interface ItemFields {
  storageType: StorageType;
  unit?: string;
  description?: string;
  categories?: string[];
  keywords?: string[];
  attributes?: Record<string, string>;
  links?: string[];
  expiryWarningDays?: number;
  lowStockThreshold?: number;
  defaultPrice?: string;
  defaultLabelFormat?: string;
  /** The identifiers as the form left them: found on the page, edited or added by hand. */
  identifiers?: Identifier[];
}
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const texts = (v: unknown) =>
  Array.isArray(v) ? [...new Set(v.map((x) => text(x, 200)).filter(Boolean))].slice(0, 100) : [];
/** Checks the form's fields and turns them into OQM's item fields. */
export function itemFieldsPayload(fields: ItemFields) {
  const storageType = fields?.storageType;
  if (!(storageType in STORAGE_TYPES)) throw new Error('Choose a storage type.');
  // Unique items are counted one by one, so they have no unit of their own.
  const unit = storageType.startsWith('UNIQUE') ? 'units' : text(fields.unit, 50) || 'units';
  const attributes: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields.attributes ?? {}).slice(0, 100))
    if (text(key, 200) && text(value, 1000)) attributes[text(key, 200)] = text(value, 1000);
  const links = texts(fields.links).filter((link) => parseUrl(link)?.protocol.startsWith('http'));
  const days = Number(fields.expiryWarningDays);
  const low = fields.lowStockThreshold;
  return {
    storageType,
    unit: { string: unit },
    description: text(fields.description, 10_000),
    categories: texts(fields.categories).filter(isObjectId),
    keywords: texts(fields.keywords),
    attributes,
    associatedLinks: links.map((link) => ({ label: parseUrl(link)!.hostname, link })),
    ...(Number.isInteger(days) && days > 0 ? { expiryWarningThreshold: `P${days}D` } : {}),
    ...(typeof low === 'number' &&
    Number.isFinite(low) &&
    low >= 0 &&
    !storageType.startsWith('UNIQUE')
      ? { lowStockThreshold: { value: low, unit: { string: unit }, scale: 'ABSOLUTE' } }
      : {}),
    defaultPrices: oqmPrices(text(fields.defaultPrice, 50), 'Default'),
    ...(text(fields.defaultLabelFormat, 500)
      ? { defaultLabelFormat: text(fields.defaultLabelFormat, 500) }
      : {}),
  };
}
/** The product's data as OQM item fields: specs as attributes, the variant among them. */
function itemData(product: Product) {
  const d = product.details;
  const attributes: Record<string, string> = { ...d?.specs };
  if (product.variant && !Object.values(attributes).includes(product.variant))
    attributes.Variant = product.variant;
  return {
    identifiers: productIdentifiers(product).map(({ type, label, value }) => ({
      type,
      label,
      value,
    })),
    attributes,
    keywords: d?.keywords.length ? d.keywords : [siteFor(product.source).name],
    description: d?.description ?? '',
  };
}
/**
 * A new OQM item for a store product. Catalog creation alone never adds stock. With `fields`
 * (chosen in the sidebar), those are used, and this purchase's price and page are left out:
 * they go with the stock instead.
 */
export function newItemPayload(product: Product, name: string, fields?: ItemFields) {
  if (fields)
    return {
      name: name.trim(),
      identifiers: fields.identifiers
        ? (validateDetails({ identifiers: fields.identifiers })?.identifiers ?? [])
        : itemData(product).identifiers,
      idGenerators: [],
      storageBlocks: [],
      imageIds: [],
      attachedFiles: [],
      ...itemFieldsPayload(fields),
    };
  // An order's item keeps each order's stock as its own amount, tagged with its order number.
  return {
    name: name.trim(),
    ...itemData(product),
    storageType: 'AMOUNT_LIST',
    unit: { string: 'units' },
    idGenerators: [],
    defaultPrices: defaultPrices(product),
    categories: [],
    storageBlocks: [],
    imageIds: [],
    attachedFiles: [],
    associatedLinks: withProductLink({}, product),
  };
}
const sameCode = (a: Identifier, b: Identifier) => plainCode(a.value) === plainCode(b.value);
/**
 * Merges a store product into the OQM item that shares one of its codes: adds the codes, keywords
 * and specs the item lacks, its page link, and its description and price if it has none. What the
 * item already has is never changed.
 */
export async function mergeProduct(api: OqmClient, item: InventoryItem, product: Product) {
  const data = itemData(product);
  const have = (item.identifiers ?? []).map(({ type, label, value }) => ({ type, label, value }));
  const identifiers = [
    ...have,
    ...data.identifiers.filter((id) => !have.some((h) => sameCode(h, id))),
  ];
  const keywords = [...new Set([...(item.keywords ?? []), ...data.keywords])];
  const attributes = { ...data.attributes, ...item.attributes };
  const associatedLinks = withProductLink(item, product);
  const changes: Record<string, unknown> = {};
  if (identifiers.length !== have.length) changes.identifiers = identifiers;
  if (keywords.length !== (item.keywords ?? []).length) changes.keywords = keywords;
  if (Object.keys(attributes).length !== Object.keys(item.attributes ?? {}).length)
    changes.attributes = attributes;
  if (associatedLinks.length !== (item.associatedLinks ?? []).length)
    changes.associatedLinks = associatedLinks;
  if (!ownDescription(item.description) && data.description)
    changes.description = withOwnDescription(item.description, data.description);
  if (!item.defaultPrices?.length && defaultPrices(product).length)
    changes.defaultPrices = defaultPrices(product);
  if (!Object.keys(changes).length) return;
  await api.patchItem(item.id, changes);
  forgetListed(api);
}

/**
 * The stock OQM already has tagged with an order's number, for the order's products, as when the
 * order was added from another browser. Also links lines to their OQM items, to show in review.
 * Writes nothing to OQM.
 */
export async function stockOfOrder(api: OqmClient, p: Purchase) {
  const found: { itemId: string; storedId: string; title: string }[] = [];
  for (const line of p.lines) {
    const linked = line.itemId ?? line.mapping?.itemId;
    const items = linked
      ? [await api.getItem(linked)]
      : await findByIdentifiers(api, productIdentifiers(line.product));
    if (items.length === 1 && !line.choice && line.phase === 'pending')
      line.mapping ??= mappingFor(items[0], line.product);
    for (const item of items)
      for (const { id, attributes } of await api.storedOf(item.id))
        if (id && plainCode(attributes?.[ORDER_ATTRIBUTE] ?? '') === plainCode(p.orderId))
          if (!found.some((f) => f.storedId === id))
            found.push({ itemId: item.id, storedId: id, title: line.product.title });
  }
  return found;
}

/** This browser's record of stock added for other orders with `p`'s number. */
export const recordedStock = (s: State, p: Purchase) =>
  (s.history ?? []).filter(
    (h) =>
      h.orderKey && h.orderKey !== p.key && sameOrder(h.orderKey, p.key) && h.stock === 'added',
  );

/**
 * Takes the stock of another order with `p`'s number back out of OQM. Only for when the person
 * chose to delete that order. The OQM items stay.
 */
export async function removeOtherOrderStock(
  api: OqmClient,
  s: State,
  p: Purchase,
  persist: () => Promise<void>,
): Promise<void> {
  for (const { itemId, storedId } of await stockOfOrder(api, p)) {
    // Recorded first: if the answer is lost, the entry's tag still shows whether it is there.
    for (const h of recordedStock(s, p)) if (h.itemId === itemId) h.stock = 'removed';
    await persist();
    await api.subtractWhole(itemId, storedId);
  }
  // Bulk stock has no tag, so only this browser's own record knows its amount.
  for (const h of recordedStock(s, p)) await removeOnce(api, s, h.id, persist);
}

/**
 * Imports one order line: finds the OQM item sharing the product's codes (merging the product's
 * data into it) or creates one, then adds the purchased quantity to the block for purchased stock
 * exactly once, tracked in the extension's history. `persist` saves `s` before each write.
 */
export async function syncLine(
  api: OqmClient,
  s: State,
  purchase: Purchase,
  line: Line,
  persist: () => Promise<void>,
): Promise<void> {
  if (line.excluded || line.phase === 'done') return;
  if (!purchase.approved || !positiveQuantity(line.product.quantity))
    throw new Error(
      'This order needs review: check its quantities and approve it first. (Error ORDER-05)',
    );
  if (!isObjectId(purchase.target.purchaseBlock)) throw new Error(NO_PURCHASE_BLOCK);
  const linked = line.itemId ?? line.mapping?.itemId;
  let item: InventoryItem | undefined;
  if (linked) item = await api.getItem(linked);
  else {
    const matches = await findByIdentifiers(api, productIdentifiers(line.product));
    if (matches.length > 1)
      throw new Error(
        "This product's codes match several OQM items, so the extension can't tell which one is meant. Choose the correct item in Review. (Error MATCH-01)",
      );
    item = matches[0];
  }
  if (item) await mergeProduct(api, item, line.product);
  else {
    if (line.choice !== 'new')
      throw new Error(
        `${line.product.title} isn't in OQM yet. Choose an existing OQM item for it, or create a new one. (Error ORDER-04)`,
      );
    // A creation whose response is lost is found by its codes next time, not made again.
    line.phase = 'creating';
    await persist();
    try {
      item = await api.createItem(newItemPayload(line.product, line.newName || line.product.title));
    } catch (e) {
      if (e instanceof ApiError && !e.uncertain) {
        line.phase = 'pending';
        await persist();
      }
      throw e;
    } finally {
      // Even a failed creation may have reached OQM; list the items again to find out.
      forgetListed(api);
    }
    // The image is extra: a failure here never blocks recording the purchase.
    await attachProductImage(api, item, line.product).catch(() => false);
  }
  line.itemId = item.id;
  line.mapping = mappingFor(item, line.product);
  line.phase = 'writing';
  await persist();
  try {
    await addOnce(
      api,
      s,
      {
        id: orderAdditionId(purchase, line.product),
        productKey: productKey(line.product),
        title: line.product.title,
        itemId: item.id,
        database: purchase.target.database,
        block: purchase.target.purchaseBlock,
        quantity: line.product.quantity,
        orderKey: purchase.key,
        purchase: orderNote(purchase.orderId, line.product),
      },
      persist,
    );
  } catch (e) {
    if (e instanceof StockUncertainError) line.stockUncertain = true;
    throw e;
  }
  line.phase = 'done';
  line.error = undefined;
  await persist();
}

/** Records a person's answer about an order line's stock change whose outcome was unknown. */
export function resolveStock(s: State, p: Purchase, line: Line, happened: boolean): void {
  resolveUncertain(s, orderAdditionId(p, line.product), happened);
  line.stockUncertain = false;
  line.error = undefined;
}

/**
 * A cancelled order line takes its stock back out of OQM; marking it incoming or received again
 * puts it back. Each change happens once, tracked in the extension's history.
 */
export async function setDeliveryStatus(
  api: OqmClient,
  s: State,
  p: Purchase,
  line: Line,
  status: NonNullable<Line['deliveryStatus']>,
  persist: () => Promise<void>,
): Promise<void> {
  if (!line.itemId || line.phase !== 'done')
    throw new Error(
      'Import this line first: delivery status only changes stock already in OQM. (Error ORDER-06)',
    );
  const id = orderAdditionId(p, line.product);
  try {
    if (status === 'cancelled') await removeOnce(api, s, id, persist);
    else {
      const entry = s.history?.find((h) => h.id === id);
      if (entry) await addOnce(api, s, entry, persist);
    }
  } catch (e) {
    if (e instanceof StockUncertainError) line.stockUncertain = true;
    throw e;
  }
}

/**
 * Remove from OQM: takes every line's stock still in the block for purchased stock back out of
 * OQM, as if each line were cancelled. Stock already received (moved on in OQM) stays.
 */
export async function removeOrderStock(
  api: OqmClient,
  s: State,
  p: Purchase,
  persist: () => Promise<void>,
): Promise<void> {
  for (const line of p.lines) {
    if (line.phase !== 'done' || isReceived(line)) continue;
    try {
      await setDeliveryStatus(api, s, p, line, 'cancelled', persist);
      line.deliveryStatus = 'cancelled';
      line.error = undefined;
    } catch (e) {
      line.error = e instanceof Error ? e.message : String(e);
      throw e;
    }
  }
}

/**
 * Manage order's Take out of this order, for a line already in OQM: its stored stock keeps
 * everything but its Order tag. Bulk stock has no tag of its own (its purchase note stays).
 */
export async function untagLine(api: OqmClient, p: Purchase, line: Line): Promise<void> {
  if (line.phase !== 'done' || !line.itemId) return;
  const item = await api.getItem(line.itemId);
  if ((item.storageType ?? 'BULK') === 'BULK') return;
  for (const stored of await api.storedOf(item.id)) {
    if (!stored.id || stored.attributes?.[ORDER_ATTRIBUTE] !== p.orderId) continue;
    const { [ORDER_ATTRIBUTE]: _order, ...attributes } = stored.attributes;
    await api.updateStored(item.id, stored.id, { attributes });
  }
}

/** `before` without the entries matching one in `old`, then with those in `now` it lacks. */
function swap<T>(before: T[], old: T[], now: T[], same: (a: T, b: T) => boolean): T[] {
  const kept = before.filter((x) => !old.some((o) => same(o, x)));
  return [...kept, ...now.filter((n) => !kept.some((k) => same(k, n)))];
}
/**
 * An item's own description with the line's `old` text swapped for `now`. Text the item has from
 * elsewhere stays: if `old` isn't in it, `now` is added after it.
 */
function swapText(own: string, old: string, now: string): string {
  if (old && own.includes(old)) return own.replace(old, now).trim();
  return [own, now.trim()].filter(Boolean).join('\n\n');
}
/**
 * Manage order's edits to a line already in OQM: each changed field is written to its OQM item.
 * Codes, attributes, keywords and description text the item has from elsewhere are kept; only the
 * line's own ones are swapped for the edited ones.
 */
export async function updateAddedItem(api: OqmClient, line: Line, edited: Line): Promise<void> {
  const item = await api.getItem(line.itemId!);
  const old = itemData(line.product);
  const now = itemData(edited.product);
  const differs = (field: keyof typeof old) =>
    JSON.stringify(old[field]) !== JSON.stringify(now[field]);
  const changes: Record<string, unknown> = {};
  if (differs('identifiers'))
    changes.identifiers = swap(
      (item.identifiers ?? []).map(({ type, label, value }) => ({ type, label, value })),
      old.identifiers,
      now.identifiers,
      sameCode,
    );
  if (differs('attributes')) {
    const attributes = { ...item.attributes };
    for (const name of Object.keys(old.attributes)) delete attributes[name];
    changes.attributes = { ...attributes, ...now.attributes };
  }
  if (differs('keywords'))
    changes.keywords = swap(item.keywords ?? [], old.keywords, now.keywords, (a, b) => a === b);
  if (differs('description'))
    changes.description = withOwnDescription(
      item.description,
      swapText(ownDescription(item.description), old.description, now.description),
    );
  if (line.product.priceText !== edited.product.priceText)
    changes.defaultPrices = defaultPrices(edited.product);
  if (!Object.keys(changes).length) return;
  await api.patchItem(item.id, changes);
  forgetListed(api);
}

// TODO: (After nonstorage update) Uncomment when the non-storage options are added to core OQM (and its call in
// background.ts's CHECK_ORDERS and its tests in sync.test.ts).
//
// Reads OQM's block for purchased stock and marks the lines whose stock has left it as received:
// moved to another storage block or taken out of OQM. Amount List and Unique stock carries its
// order number, so each order's is found exactly. A Bulk item keeps one amount in the block, so
// its oldest orders are counted received first, once that amount drops below what was ordered.
// Returns whether any line changed.
//
// export async function checkReceived(api: OqmClient, s: State): Promise<boolean> {
//   const incoming = Object.values(s.purchases)
//     .filter(
//       (p) =>
//         p.status === 'done' &&
//         isObjectId(p.target.purchaseBlock) &&
//         targetKey(p.target) === targetKey(api.settings),
//     )
//     .flatMap((p) =>
//       p.lines
//         .filter((l) => l.phase === 'done' && l.itemId && !isReceived(l))
//         .map((line) => ({ p, line })),
//     )
//     .sort((a, b) => a.p.capturedAt.localeCompare(b.p.capturedAt));
//   let changed = false;
//   // One look at OQM per item and block, however many orders it is in.
//   const byItem = new Map<string, typeof incoming>();
//   for (const entry of incoming) {
//     const key = `${entry.line.itemId}|${entry.p.target.purchaseBlock}`;
//     byItem.set(key, [...(byItem.get(key) ?? []), entry]);
//   }
//   for (const [key, entries] of byItem) {
//     const [itemId, block] = key.split('|');
//     const item = await api.getItem(itemId);
//     if ((item.storageType ?? 'BULK') === 'BULK') {
//       let left = item.stats?.storageBlockStats?.[block]?.total?.value ?? 0;
//       // The newest orders are the ones still waiting; the oldest arrived first.
//       for (const { line } of [...entries].reverse()) {
//         const quantity = line.product.quantity ?? 0;
//         if (left >= quantity) left -= quantity;
//         else {
//           line.deliveryStatus = 'received';
//           changed = true;
//         }
//       }
//       continue;
//     }
//     const orders = new Set(
//       (await api.storedInBlock(itemId, block)).map(
//         (stored) => stored.attributes?.[ORDER_ATTRIBUTE],
//       ),
//     );
//     for (const { p, line } of entries)
//       if (!orders.has(p.orderId)) {
//         line.deliveryStatus = 'received';
//         changed = true;
//       }
//   }
//   return changed;
// }
