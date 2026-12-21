import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, fillsFromPage, type Product, type State } from '../src/domain';
import { lookupEverywhere, saveCatalogProduct } from '../src/oqm/catalog';
import { addOnce } from '../src/oqm/history';
import { checkPurchaseNote, notePurchase, ownDescription, purchaseLine } from '../src/oqm/purchase';
import { itemFieldsPayload } from '../src/oqm/sync';
import { BLOCK, fakeOqm, oqmItem } from './fake-oqm';

const product: Product = {
  source: 'amazon',
  marketplace: 'amazon.com',
  productId: 'B012345678',
  title: 'Pencils, 12 pack',
  url: 'https://www.amazon.com/dp/B012345678',
  quantity: null,
  priceText: '$4.99',
  details: {
    identifiers: [{ type: 'UPC_A', label: 'UPC', value: '012345678905' }],
    specs: {},
    keywords: [],
    description: '',
  },
};
const state = (): State => ({ settings: { ...DEFAULT_SETTINGS }, mappings: {}, purchases: {} });
const note = { priceText: '$4.99', store: 'Amazon', link: 'https://www.amazon.com/dp/B012345678' };
const addition = (itemId: string, quantity: number) => ({
  id: crypto.randomUUID(),
  productKey: 'amazon:amazon.com:B012345678',
  title: 'Pencils',
  itemId,
  database: 'test',
  block: BLOCK,
  quantity,
  purchase: note,
});

describe('new items with the sidebar fields', () => {
  it('uses the chosen fields and leaves out this purchase', async () => {
    const { api, items } = fakeOqm();
    await saveCatalogProduct(
      api,
      state(),
      product,
      {
        kind: 'new',
        name: 'Pencils',
        fields: {
          storageType: 'AMOUNT_LIST',
          unit: 'boxes',
          keywords: ['Office'],
          attributes: { Color: 'Yellow' },
          expiryWarningDays: 3,
          lowStockThreshold: 2,
        },
      },
      async () => {},
    );
    expect(items[0]).toMatchObject({
      storageType: 'AMOUNT_LIST',
      unit: { string: 'boxes' },
      identifiers: [{ value: '012345678905' }],
      keywords: ['Office'],
      attributes: { Color: 'Yellow' },
      expiryWarningThreshold: 'P3D',
      lowStockThreshold: { value: 2, unit: { string: 'boxes' } },
      associatedLinks: [],
      defaultPrices: [],
    });
  });
  it('gives unique items no unit or low stock amount', () => {
    expect(
      itemFieldsPayload({ storageType: 'UNIQUE_MULTI', unit: 'boxes', lowStockThreshold: 1 }),
    ).toMatchObject({ unit: { string: 'units' } });
    expect(itemFieldsPayload({ storageType: 'UNIQUE_MULTI' })).not.toHaveProperty(
      'lowStockThreshold',
    );
  });
  it('refuses an unknown storage type', () => {
    expect(() => itemFieldsPayload({ storageType: 'OTHER' as never })).toThrow(/storage type/);
  });
});

describe('adding stock by storage type', () => {
  it('adds to a Bulk amount and keeps the purchase in the description', async () => {
    const item = oqmItem({ storageType: 'BULK', description: 'Yellow.' });
    const { api, items, stock } = fakeOqm([item]);
    await addOnce(api, state(), addition(item.id, 8), async () => {});
    expect(stock).toEqual([{ itemId: item.id, block: BLOCK, value: 8, kind: 'add' }]);
    expect(items[0].description).toMatch(/^Yellow\.\n\nPurchases:\n• .+ — 8 units at \$4\.99/);
  });
  it('adds an Amount List amount carrying the purchase', async () => {
    const item = oqmItem({ storageType: 'AMOUNT_LIST' });
    const { api, wholes, stock } = fakeOqm([item]);
    await addOnce(api, state(), addition(item.id, 3), async () => {});
    expect(stock).toEqual([]);
    expect(wholes).toHaveLength(1);
    expect(wholes[0].stored).toMatchObject({
      type: 'AMOUNT',
      amount: { value: 3 },
      keywords: ['Amazon'],
      attributes: { Link: note.link },
      prices: [{ flatPrice: { amount: 4.99, currency: 'USD' } }],
    });
  });
  it('adds one stored item per unit for Unique - Multi', async () => {
    const item = oqmItem({ storageType: 'UNIQUE_MULTI' });
    const { api, wholes } = fakeOqm([item]);
    await addOnce(api, state(), addition(item.id, 2), async () => {});
    expect(wholes.map((w) => w.stored.type)).toEqual(['UNIQUE', 'UNIQUE']);
  });
  it('allows only one stored item for Unique - Single', async () => {
    const item = oqmItem({ storageType: 'UNIQUE_SINGLE' });
    const { api, wholes } = fakeOqm([item]);
    const s = state();
    await expect(addOnce(api, s, addition(item.id, 2), async () => {})).rejects.toThrow(/only one/);
    expect(s.history).toEqual([]);
    expect(wholes).toEqual([]);
  });
});

describe('purchase notes', () => {
  it('keeps only the details given', () => {
    expect(checkPurchaseNote({ priceText: ' ', store: 'Amazon', link: 'javascript:x' })).toEqual({
      priceText: undefined,
      store: 'Amazon',
      link: undefined,
    });
    expect(checkPurchaseNote({})).toBeUndefined();
  });
  it('keeps the whole description, even text written after the item was read', async () => {
    const item = oqmItem({ storageType: 'BULK', description: 'Old.' });
    const { api, items } = fakeOqm([item]);
    // Written in OQM, or by the extension filling in an empty description, since `item` was read.
    items[0].description = 'Yellow.\nPurchases: ask Sam first.';
    await notePurchase(api, item, note, 8);
    expect(items[0].description).toMatch(
      /^Yellow\.\nPurchases: ask Sam first\.\n\nPurchases:\n• .+ — 8 units/,
    );
    await notePurchase(api, item, note, 2);
    expect(items[0].description).toMatch(
      /^Yellow\.\nPurchases: ask Sam first\.\n\nPurchases:\n• .+ — 8 units.*\n• .+ — 2 units/,
    );
    // The person's own text is told apart from the purchase lines.
    expect(ownDescription(items[0].description)).toBe('Yellow.\nPurchases: ask Sam first.');
  });
  it('writes one line per purchase', () => {
    const at = new Date(2022, 9, 9, 8, 21);
    expect(purchaseLine(note, 8, 'units', at)).toBe(
      `• Oct 9, 2022, 8:21 AM — 8 units at $4.99 from Amazon (${note.link})`,
    );
  });
});

describe('looking in every database', () => {
  it('returns the first database with a match, default first', async () => {
    const first = fakeOqm();
    const second = fakeOqm([
      oqmItem({ identifiers: [{ type: 'UPC_A', label: 'UPC', value: '012345678905' }] }),
    ]);
    const found = await lookupEverywhere([first.api, second.api], product);
    expect(found).toHaveLength(1);
    expect(found[0].database).toBe(second.mock.settings.database);
  });
});

describe('new item settings', () => {
  it('fills in everything but the default price, until the switch is turned off', () => {
    expect(fillsFromPage({}, 'name')).toBe(true);
    expect(fillsFromPage({}, 'defaultPrice')).toBe(false);
    // The switch keeps each field's own choice while it is off.
    const s = { fillNewItems: false, newItemDefaults: { defaultPrice: true } };
    expect(fillsFromPage(s, 'defaultPrice')).toBe(false);
    expect(fillsFromPage({ ...s, fillNewItems: true }, 'defaultPrice')).toBe(true);
  });
  it('notes the name bought only when it differs from the item', () => {
    const at = new Date(2022, 9, 9, 8, 21);
    const named = { ...note, name: 'Pencils, 12 pack' };
    expect(purchaseLine(named, 8, 'units', at, 'Pencils')).toContain(
      '8 units of “Pencils, 12 pack”',
    );
    expect(purchaseLine(named, 8, 'units', at, 'Pencils, 12 pack')).not.toContain('of “');
  });
});
