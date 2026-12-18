import {
  isObjectId,
  mappingKey,
  plainCode,
  productKey,
  targetKey,
  type Identifier,
  type InventoryItem,
  type Mapping,
  type Product,
  type Settings,
  type State,
  type OqmQuantity,
  type StorageBlock,
} from '../domain';
import { productIdentifiers } from '../recognition/details';
import { OqmClient } from './client';
import { mergeProduct, newItemPayload, type ItemFields } from './sync';

export interface CatalogMatch {
  item: InventoryItem;
  // The database the item is in.
  database: string;
}
export interface ItemLocation {
  id: string;
  path: string;
  location?: string;
  quantity?: OqmQuantity;
  warning?: string;
}

// Each database's items, briefly kept so a page of products or a batch send lists them once.
const listed = new Map<string, { at: number; items: Promise<InventoryItem[]> }>();
const LISTED_FOR_MS = 30_000;
/** Forgets the listed items of `api`'s database, after an item there was created or changed. */
export const forgetListed = (api: OqmClient) => listed.delete(targetKey(api.settings));
const sameCode = (a: string, b: string) => plainCode(a) === plainCode(b);
/**
 * The OQM items sharing at least one code with `ids`: the same product, as far as OQM knows.
 * Lists the database's items; see OqmClient.allItems for the TODO about searching instead.
 */
export async function findByIdentifiers(
  api: OqmClient,
  ids: Identifier[],
): Promise<InventoryItem[]> {
  if (!ids.length) return [];
  const key = targetKey(api.settings);
  let cached = listed.get(key);
  if (!cached || Date.now() - cached.at > LISTED_FOR_MS) {
    cached = { at: Date.now(), items: api.allItems() };
    listed.set(key, cached);
    cached.items.catch(() => listed.delete(key));
  }
  return (await cached.items).filter((item) =>
    (item.identifiers ?? []).some((have) => ids.some((id) => sameCode(have.value, id.value))),
  );
}
/** The OQM items with one of the product's codes. */
export async function lookupProduct(api: OqmClient, product: Product): Promise<CatalogMatch[]> {
  return (await findByIdentifiers(api, productIdentifiers(product))).map((item) => ({
    item,
    database: api.settings.database,
  }));
}
/**
 * Looks for the product in each database in turn, the default one first, and returns the
 * matches of the first database that has any. A database that can't be read is skipped, unless
 * none of them could be read.
 */
export async function lookupEverywhere(
  apis: OqmClient[],
  product: Product,
): Promise<CatalogMatch[]> {
  let failure: unknown;
  let read = 0;
  for (const api of apis) {
    try {
      const found = await lookupProduct(api, product);
      read++;
      if (found.length) return found;
    } catch (error) {
      failure ??= error;
    }
  }
  if (!read && failure) throw failure;
  return [];
}
export const mappingFor = (item: InventoryItem, product: Product): Mapping => ({
  productKey: productKey(product),
  itemId: item.id,
  itemName: item.name,
});

/** What Search OQM looks in: item names, or IDs. */
export type SearchBy = 'name' | 'id';
/**
 * Search OQM's results in one database. By name, they are OQM's own name search, as OQM's search
 * page shows them. By ID, they are the item with that OQM item ID, and any item with that code
 * among its identifiers (UPC, ASIN, model number…).
 */
export async function searchItems(
  api: OqmClient,
  query: string,
  by: SearchBy,
): Promise<InventoryItem[]> {
  if (by === 'name') return api.search(query);
  const byId = isObjectId(query) ? await api.getItem(query).catch(() => undefined) : undefined;
  const byCode = await findByIdentifiers(api, [{ type: 'GENERIC', label: '', value: query }]);
  return [...(byId ? [byId] : []), ...byCode.filter((item) => item.id !== byId?.id)];
}

/** Resolve human-readable storage paths, with bounded requests and cycle protection. */
export async function itemLocations(
  api: OqmClient,
  item: InventoryItem,
): Promise<{ locations: ItemLocation[]; truncated: boolean }> {
  const stats = item.stats?.storageBlockStats ?? {};
  const ids = [
    ...new Set([...Object.keys(stats), ...(item.storageBlocks ?? []).map((b) => b.storageBlock)]),
  ];
  const cache = new Map<string, StorageBlock>();
  const locations: ItemLocation[] = [];
  let requests = 0;
  let unavailable = false;
  const deadline = Date.now() + 8_000;
  for (const id of ids.slice(0, 20)) {
    const entry: ItemLocation = { id, path: id, quantity: stats[id]?.total };
    const labels: string[] = [];
    const seen = new Set<string>();
    let current: string | undefined = id;
    try {
      while (current && seen.size < 8) {
        if (seen.has(current)) throw new Error('Circular storage hierarchy in OQM.');
        seen.add(current);
        let block = cache.get(current);
        if (!block) {
          if (unavailable || requests >= 20 || Date.now() > deadline)
            throw new Error('Storage lookup limit reached.');
          requests++;
          try {
            block = await api.getStorageBlock(current);
          } catch (error) {
            // One inaccessible endpoint must not cause 20 repeated timeouts.
            unavailable = true;
            throw error;
          }
        }
        cache.set(current, block);
        labels.unshift(block.labelText || block.label || current);
        if (current === id) entry.location = block.location;
        current = block.parent || undefined;
      }
      if (current) entry.warning = 'Only the nearest eight levels are shown.';
    } catch {
      entry.warning = 'Storage path could not be fully loaded. Check it in OQM.';
    }
    entry.path = labels.length ? labels.join(' / ') : id;
    locations.push(entry);
  }
  return { locations, truncated: ids.length > 20 };
}

/** How many to add and where to store them; zero adds no stock. */
export interface StockChoice {
  quantity: number;
  blockId: string;
}
/** Checks a stock choice: a whole number, and a storage block when there is something to add. */
export function checkStock(stock: StockChoice): void {
  if (!Number.isInteger(stock?.quantity) || stock.quantity < 0 || stock.quantity > 1_000_000)
    throw new Error('Enter a whole number to add (0 for none).');
  if (stock.quantity && !/^[a-f\d]{24}$/i.test(stock.blockId))
    throw new Error(
      'Choose a storage block for the new stock, or set the quantity to 0. (Error STOCK-01)',
    );
}

export type CatalogChoice =
  | { kind: 'new'; name: string; fields?: ItemFields }
  | { kind: 'existing'; itemId: string };

/**
 * Saves a store product to OQM. An item sharing one of its codes is the same product, and the
 * product's data is merged into it. Otherwise a new item is made, or (for 'existing') the chosen
 * item gets the product's codes. A creation whose response was lost is found by its codes the
 * next time, so it is never repeated. `settings` names the database written to.
 */
export async function saveCatalogProduct(
  api: OqmClient,
  state: State,
  product: Product,
  choice: CatalogChoice,
  persist: () => Promise<void>,
  settings: Settings = state.settings,
): Promise<InventoryItem> {
  if (
    choice.kind === 'new' &&
    (typeof choice.name !== 'string' || !choice.name.trim() || choice.name.length > 500)
  )
    throw new Error('Enter an item name (up to 500 characters).');
  const matches = await findByIdentifiers(api, productIdentifiers(product));
  if (matches.length > 1)
    throw new Error(
      `Several OQM items share this product's codes (${matches.map((m) => m.name).join(', ')}), so the extension can't tell which one is meant. Merge them in OQM first. (Error MATCH-01)`,
    );
  let item = matches[0];
  if (choice.kind === 'existing') {
    if (item && item.id !== choice.itemId)
      throw new Error(
        `This product's codes already belong to ${item.name} in OQM, so it can't be linked to a different item. No changes were made. (Error MATCH-02)`,
      );
    item ??= await api.getItem(choice.itemId);
  }
  if (item) await mergeProduct(api, item, product);
  else if (choice.kind === 'new') {
    try {
      item = await api.createItem(newItemPayload(product, choice.name, choice.fields));
    } finally {
      // Even a failed creation may have reached OQM; list the items again to find out.
      forgetListed(api);
    }
  }
  const saved = await api.getItem(item!.id);
  state.mappings[mappingKey(settings, product)] = mappingFor(saved, product);
  await persist();
  return saved;
}
