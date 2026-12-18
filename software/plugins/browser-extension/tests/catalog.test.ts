import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  mappingKey,
  type InventoryItem,
  type Product,
  type State,
} from '../src/domain';
import type { OqmClient } from '../src/oqm/client';
import { itemLocations, lookupProduct, saveCatalogProduct, searchItems } from '../src/oqm/catalog';
import { newItemPayload } from '../src/oqm/sync';
import { fakeOqm, oqmItem } from './fake-oqm';

const product: Product = {
  source: 'amazon',
  marketplace: 'amazon.com',
  productId: 'B012345678',
  title: 'Pencils, 12 pack',
  url: 'https://www.amazon.com/dp/B012345678',
  quantity: null,
  priceText: '$4.99',
  details: {
    identifiers: [
      { type: 'GENERIC', label: 'Amazon ASIN', value: 'B012345678' },
      { type: 'UPC_A', label: 'UPC', value: '012345678905' },
    ],
    specs: { Color: 'Yellow', Material: 'Wood' },
    keywords: ['Ticonderoga', 'Office Products', 'Amazon'],
    description: 'Pre-sharpened pencils.',
  },
};
const id = '111111111111111111111111';
const state = (): State => ({ settings: { ...DEFAULT_SETTINGS }, mappings: {}, purchases: {} });
function fixture() {
  const getStorageBlock = vi.fn(async (key: string) => ({
    id: key,
    label: key === id ? 'Drawer' : 'Lab',
    location: 'North wall',
    parent: key === id ? '222222222222222222222222' : undefined,
  }));
  return { mock: { getStorageBlock }, api: { getStorageBlock } as unknown as OqmClient };
}

describe('saving products to OQM', () => {
  it('creates an item with clean data in its own sections, and no stock', async () => {
    const { api, items, stock } = fakeOqm();
    const s = state();
    await saveCatalogProduct(api, s, product, { kind: 'new', name: 'Pencils' }, async () => {});
    expect(items[0]).toMatchObject({
      name: 'Pencils',
      description: 'Pre-sharpened pencils.',
      identifiers: product.details!.identifiers,
      attributes: { Color: 'Yellow', Material: 'Wood' },
      keywords: ['Ticonderoga', 'Office Products', 'Amazon'],
      defaultPrices: [{ label: 'Amazon', flatPrice: { amount: 4.99, currency: 'USD' } }],
    });
    // Nothing the extension uses for itself is stored in OQM.
    expect(JSON.stringify(items[0])).not.toMatch(/oqm-?cart/i);
    expect(stock).toEqual([]);
    expect(s.mappings[mappingKey(s.settings, product)]).toMatchObject({ itemId: items[0].id });
  });
  it('merges into an item sharing any code, filling only what it lacks', async () => {
    const existing = oqmItem({
      name: 'Yellow pencils',
      description: 'Our pencils.',
      identifiers: [{ type: 'UPC_A', label: 'UPC', value: '012345678905' }],
      attributes: { Color: 'Gold' },
      keywords: ['Pencils'],
    });
    const { api, items } = fakeOqm([existing]);
    expect(await lookupProduct(api, product)).toHaveLength(1);
    await saveCatalogProduct(
      api,
      state(),
      product,
      { kind: 'new', name: 'Pencils' },
      async () => {},
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      name: 'Yellow pencils',
      description: 'Our pencils.',
      identifiers: [
        { type: 'UPC_A', label: 'UPC', value: '012345678905' },
        { type: 'GENERIC', label: 'Amazon ASIN', value: 'B012345678' },
      ],
      attributes: { Color: 'Gold', Material: 'Wood' },
      keywords: ['Pencils', 'Ticonderoga', 'Office Products', 'Amazon'],
    });
  });
  it('makes a new item when no code matches, even if the name does', async () => {
    const { api, items } = fakeOqm([oqmItem({ name: 'Pencils, 12 pack' })]);
    await saveCatalogProduct(
      api,
      state(),
      product,
      { kind: 'new', name: 'Pencils' },
      async () => {},
    );
    expect(items).toHaveLength(2);
  });
  it('finds an item whose creation response was lost, instead of creating it again', async () => {
    const { api, items, mock } = fakeOqm();
    mock.createItem.mockImplementationOnce(async (body: object) => {
      items.push({ ...(body as any), id });
      throw new Error('Network lost');
    });
    const s = state();
    const save = () =>
      saveCatalogProduct(api, s, product, { kind: 'new', name: 'Pencils' }, async () => {});
    await expect(save()).rejects.toThrow('Network lost');
    await save();
    expect(items).toHaveLength(1);
    expect(mock.createItem).toHaveBeenCalledTimes(1);
  });
  it('links a chosen item by giving it the codes, and refuses an item with other codes', async () => {
    const chosen = oqmItem();
    const { api, items } = fakeOqm([chosen]);
    await saveCatalogProduct(
      api,
      state(),
      product,
      { kind: 'existing', itemId: chosen.id },
      async () => {},
    );
    expect(items[0].identifiers).toHaveLength(2);
    const other = oqmItem();
    items.push(other);
    await expect(
      saveCatalogProduct(
        api,
        state(),
        product,
        { kind: 'existing', itemId: other.id },
        async () => {},
      ),
    ).rejects.toThrow(/already belong to/);
  });
  it('stops when several items share the codes', async () => {
    const shared = {
      identifiers: [{ type: 'UPC_A' as const, label: 'UPC', value: '012345678905' }],
    };
    const { api } = fakeOqm([oqmItem(shared), oqmItem(shared)]);
    await expect(
      saveCatalogProduct(api, state(), product, { kind: 'new', name: 'Pencils' }, async () => {}),
    ).rejects.toThrow(/Several OQM items/);
  });
});

describe('storage locations', () => {
  it('resolves parent storage labels and preserves actual zero quantities', async () => {
    const f = fixture();
    const item: InventoryItem = {
      ...newItemPayload(product, product.title),
      id,
      stats: { storageBlockStats: { [id]: { total: { value: 0, unit: { string: 'units' } } } } },
    };
    const result = await itemLocations(f.api, item);
    expect(result.locations[0]).toMatchObject({
      path: 'Lab / Drawer',
      quantity: { value: 0 },
      location: 'North wall',
    });
    expect(result.truncated).toBe(false);
  });
  it('retains block IDs and unknown quantities when locations cannot be read', async () => {
    const f = fixture();
    f.mock.getStorageBlock.mockRejectedValue(new Error('Forbidden'));
    const item = {
      ...newItemPayload(product, product.title),
      id,
      storageBlocks: [{ storageBlock: id }],
    };
    const result = await itemLocations(f.api, item);
    expect(result.locations[0]).toMatchObject({ path: id, warning: expect.any(String) });
    expect(result.locations[0].quantity).toBeUndefined();
  });
  it('stops location requests after the first inaccessible endpoint', async () => {
    const f = fixture();
    f.mock.getStorageBlock.mockRejectedValue(new Error('Offline'));
    const item = {
      ...newItemPayload(product, product.title),
      id,
      storageBlocks: [{ storageBlock: id }, { storageBlock: '222222222222222222222222' }],
    };
    const result = await itemLocations(f.api, item);
    expect(result.locations).toHaveLength(2);
    expect(f.mock.getStorageBlock).toHaveBeenCalledTimes(1);
  });
});

describe('Search OQM', () => {
  const pens = oqmItem({ name: 'Blue Pen Set' });
  const coded = oqmItem({
    name: 'Pencils',
    identifiers: [{ type: 'UPC_A', label: 'UPC', value: '012345678905' }],
  });
  it('by name, shows what OQM’s own name search finds', async () => {
    const f = fakeOqm([pens, coded]);
    f.mock.search.mockResolvedValue([pens]);
    expect(await searchItems(f.api, 'pen', 'name')).toEqual([pens]);
    expect(f.mock.search).toHaveBeenCalledWith('pen');
  });
  it('by ID, finds an item by its OQM ID or by one of its codes', async () => {
    const f = fakeOqm([pens, coded]);
    expect((await searchItems(f.api, pens.id, 'id')).map((i) => i.id)).toEqual([pens.id]);
    expect((await searchItems(f.api, '012345678905', 'id')).map((i) => i.id)).toEqual([coded.id]);
    expect(await searchItems(f.api, 'nothing', 'id')).toEqual([]);
  });
});
