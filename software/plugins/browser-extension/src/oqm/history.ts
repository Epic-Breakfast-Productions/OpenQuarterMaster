import type { HistoryEntry, InventoryItem, State } from '../domain';
import { ApiError, type OqmClient } from './client';
import { notePurchase, storedFor } from './purchase';

/**
 * The extension's own record of each stock addition it made (see HistoryEntry). OQM's transaction
 * endpoint cannot recognize a repeated request, so an addition is saved as 'adding' BEFORE the
 * write. One found in that state, or a write with an unknown outcome, stops until a person says
 * whether it happened (resolveUncertain).
 */
export const STOCK_UNCERTAIN =
  'A stock change may or may not have reached OQM: the connection dropped before OQM answered. Check the stored amount in OQM, then answer below; nothing is written again until you do. (Error UNSURE-01)';
export class StockUncertainError extends Error {
  constructor() {
    super(STOCK_UNCERTAIN);
  }
}
export type Addition = Omit<HistoryEntry, 'at' | 'stock'>;

/** OQM stores an item only in the storage blocks listed on the item, so list the block first. */
async function listStorageBlock(
  api: OqmClient,
  item: Pick<InventoryItem, 'id' | 'storageBlocks'>,
  blockId: string,
): Promise<void> {
  const blocks = item.storageBlocks ?? [];
  if (!blocks.some((b) => b.storageBlock === blockId))
    await api.patchItem(item.id, { storageBlocks: [...blocks, { storageBlock: blockId }] });
}

/** Writes one stock change for `entry`, recording it as `during` first and `after` once done. */
async function change(
  api: OqmClient,
  entry: HistoryEntry,
  during: 'adding' | 'removing',
  after: 'added' | 'removed',
  before: HistoryEntry['stock'] | undefined,
  persist: () => Promise<void>,
  forget: () => void,
) {
  const item = await api.getItem(entry.itemId);
  if (during === 'adding' && item.storageType === 'UNIQUE_SINGLE') {
    if (entry.quantity > 1 || (item.stats?.total?.value ?? 0) > 0) {
      forget();
      throw new Error(
        `${item.name} is a Unique - Single item, so OQM can hold only one of it${item.stats?.total?.value ? ', and it already has one' : ''}. (Error STOCK-04)`,
      );
    }
  }
  if (during === 'adding') await listStorageBlock(api, item, entry.block);
  entry.stock = during;
  await persist();
  try {
    if (during === 'adding') await addByStorageType(api, item, entry);
    else await api.subtractStock(item.id, entry.block, entry.quantity, item.unit.string);
  } catch (e) {
    if (e instanceof ApiError && !e.uncertain) {
      // OQM definitely refused it, so nothing changed and it is safe to try again later.
      if (before) entry.stock = before;
      else forget();
      await persist();
      throw e;
    }
    throw new StockUncertainError();
  }
  entry.stock = after;
  await persist();
  // The stock is in; a purchase note that can't be saved never undoes it.
  const noted = entry.purchase?.order || (item.storageType ?? 'BULK') === 'BULK';
  if (during === 'adding' && noted)
    await notePurchase(api, item, entry.purchase, entry.quantity).catch(() => {});
}
/**
 * Adds an entry's stock the way its item's storage type needs: Bulk adds to the block's one
 * amount, Amount List adds a new amount, and Unique items add one stored item per unit. Amount
 * List and Unique stock carry the purchase's details; Bulk keeps them in the description.
 */
async function addByStorageType(api: OqmClient, item: InventoryItem, entry: HistoryEntry) {
  const type = item.storageType ?? 'BULK';
  if (type === 'BULK') return api.addStock(item.id, entry.block, entry.quantity, item.unit.string);
  if (type === 'AMOUNT_LIST')
    return api.addWhole(item.id, entry.block, storedFor(item, entry.quantity, entry.purchase));
  for (let i = 0; i < entry.quantity; i++) {
    try {
      await api.addWhole(item.id, entry.block, storedFor(item, 1, entry.purchase));
    } catch (e) {
      // Some were added already, so trying the whole entry again would add those twice.
      if (i > 0) throw new StockUncertainError();
      throw e;
    }
  }
}

/** Adds an addition's stock to OQM exactly once. Adding it again after it was removed is allowed. */
export async function addOnce(
  api: OqmClient,
  s: State,
  addition: Addition,
  persist: () => Promise<void>,
): Promise<void> {
  if (!addition.quantity) return;
  const history = (s.history ??= []);
  const found = history.find((h) => h.id === addition.id);
  if (found?.stock === 'added') return;
  if (found && found.stock !== 'removed') throw new StockUncertainError();
  const entry: HistoryEntry = found ?? { ...addition, at: '', stock: 'adding' };
  Object.assign(entry, addition, { at: new Date().toISOString() });
  if (!found) history.push(entry);
  await change(api, entry, 'adding', 'added', found?.stock, persist, () =>
    history.splice(history.indexOf(entry), 1),
  );
}

/** Takes an addition's stock back out of OQM exactly once, for a cancelled order. */
export async function removeOnce(
  api: OqmClient,
  s: State,
  id: string,
  persist: () => Promise<void>,
): Promise<void> {
  const found = s.history?.find((h) => h.id === id);
  if (!found || found.stock === 'removed') return;
  if (found.stock !== 'added') throw new StockUncertainError();
  await change(api, found, 'removing', 'removed', 'added', persist, () => {});
}

/** Records a person's answer about a stock change whose outcome was unknown. */
export function resolveUncertain(s: State, id: string, happened: boolean) {
  const history = s.history ?? [];
  const found = history.find((h) => h.id === id);
  if (found?.stock === 'adding') {
    if (happened) found.stock = 'added';
    else history.splice(history.indexOf(found), 1);
  } else if (found?.stock === 'removing') found.stock = happened ? 'removed' : 'added';
}
