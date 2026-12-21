import { vi } from 'vitest';
import { DEFAULT_SETTINGS, type InventoryItem } from '../src/domain';
import { ApiError, type OqmClient } from '../src/oqm/client';

// Each fake gets its own database name, so the extension's short-lived item list never mixes them.
let databases = 0;
let ids = 0;
export const BLOCK = '6aa1b7b7f999a6abc5d1de96';
export const OTHER_BLOCK = '6aa1b7b7f999a6abc5d1de97';

/** An in-memory OQM database with the client calls the extension makes. */
export function fakeOqm(items: InventoryItem[] = []) {
  const stock: { itemId: string; block: string; value: number; kind: 'add' | 'subtract' }[] = [];
  // Stored objects added whole, for Amount List and Unique items.
  const wholes: { itemId: string; block: string; stored: Record<string, unknown> }[] = [];
  const find = (id: string) => {
    const item = items.find((i) => i.id === id);
    if (!item) throw new ApiError('Not found', 404);
    return item;
  };
  const mock = {
    settings: { ...DEFAULT_SETTINGS, database: `test${++databases}`, purchaseBlock: BLOCK },
    allItems: vi.fn(async () => structuredClone(items)),
    getItem: vi.fn(async (id: string) => structuredClone(find(id))),
    search: vi.fn(async (name: string) =>
      structuredClone(items.filter((i) => i.name.toLowerCase().includes(name.toLowerCase()))),
    ),
    createItem: vi.fn(async (body: object) => {
      const item = {
        attributes: {},
        ...structuredClone(body),
        id: String(++ids).padStart(24, 'a'),
      } as InventoryItem;
      items.push(item);
      return structuredClone(item);
    }),
    patchItem: vi.fn(async (id: string, body: object) => {
      Object.assign(find(id), structuredClone(body));
      return structuredClone(find(id));
    }),
    addStock: vi.fn(async (itemId: string, block: string, value: number) => {
      stock.push({ itemId, block, value, kind: 'add' });
    }),
    subtractStock: vi.fn(async (itemId: string, block: string, value: number) => {
      stock.push({ itemId, block, value, kind: 'subtract' });
    }),
    addWhole: vi.fn(async (itemId: string, block: string, stored: Record<string, unknown>) => {
      wholes.push({ itemId, block, stored: { ...stored, id: String(++ids).padStart(24, 'c') } });
    }),
    subtractWhole: vi.fn(async (_itemId: string, storedId: string) => {
      wholes.splice(
        wholes.findIndex((w) => w.stored.id === storedId),
        1,
      );
    }),
    storedOf: vi.fn(async (itemId: string) =>
      structuredClone(wholes.filter((w) => w.itemId === itemId).map((w) => w.stored)),
    ),
    updateStored: vi.fn(async (itemId: string, storedId: string, body: object) => {
      const whole = wholes.find((w) => w.itemId === itemId && w.stored.id === storedId);
      if (!whole) throw new ApiError('Not found', 404);
      Object.assign(whole.stored, structuredClone(body));
    }),
    storedInBlock: vi.fn(async (itemId: string, block: string) =>
      structuredClone(
        wholes.filter((w) => w.itemId === itemId && w.block === block).map((w) => w.stored),
      ),
    ),
  };
  return { mock, api: mock as unknown as OqmClient, items, stock, wholes };
}

/** An OQM item as the server returns it. */
export const oqmItem = (fields: Partial<InventoryItem> = {}): InventoryItem => ({
  id: String(++ids).padStart(24, 'b'),
  name: 'Pencils',
  unit: { string: 'units' },
  attributes: {},
  keywords: [],
  identifiers: [],
  ...fields,
});
