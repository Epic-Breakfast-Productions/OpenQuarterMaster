import { describe, expect, it } from 'vitest';
import {
  orderAdditionId,
  // type InventoryItem, TODO: (After nonstorage update) uncomment with the received tests below.
  type Line,
  type Purchase,
  type State,
} from '../src/domain';
import { ApiError } from '../src/oqm/client';
import { STOCK_UNCERTAIN } from '../src/oqm/history';
import {
  // checkReceived, TODO: (After nonstorage update) uncomment with the received tests below.
  newItemPayload,
  removeOrderStock,
  removeOtherOrderStock,
  resolveStock,
  setDeliveryStatus,
  stockOfOrder,
  syncLine,
  untagLine,
  updateAddedItem,
} from '../src/oqm/sync';
import { setLineField } from '../src/receipts';
import { BLOCK, fakeOqm, oqmItem } from './fake-oqm';

function setup(items = fakeOqm().items) {
  const oqm = fakeOqm(items);
  const purchase: Purchase = {
    key: 'amazon:amazon.com:123-1234567-1234567',
    orderId: '123-1234567-1234567',
    sourceUrl: 'https://www.amazon.com/gp/buy/thankyou/',
    capturedAt: '2026-09-14T00:00:00Z',
    target: oqm.mock.settings,
    lines: [
      {
        product: {
          source: 'amazon',
          marketplace: 'amazon.com',
          productId: 'B012345678',
          title: 'Battery 12 pack',
          quantity: 2,
          url: 'https://www.amazon.com/dp/B012345678',
        },
        phase: 'pending',
        choice: 'new',
      },
    ],
    warnings: [],
    approved: true,
    status: 'queued',
    attempts: 0,
  };
  const s: State = {
    settings: oqm.mock.settings,
    mappings: {},
    purchases: { [purchase.key]: purchase },
  };
  const line: Line = purchase.lines[0];
  const sync = () => syncLine(oqm.api, s, purchase, line, async () => {});
  return { ...oqm, purchase, s, line, sync };
}

describe('importing an order line', () => {
  it('creates the item and adds exactly the purchased quantity, recorded in history', async () => {
    const t = setup();
    await t.sync();
    expect(t.items).toHaveLength(1);
    // A new item from an order keeps each order's stock as its own amount, tagged with the order.
    expect(t.items[0].storageType).toBe('AMOUNT_LIST');
    expect(t.wholes).toEqual([
      {
        itemId: t.items[0].id,
        block: BLOCK,
        stored: expect.objectContaining({
          amount: expect.objectContaining({ value: 2 }),
          attributes: expect.objectContaining({ Order: t.purchase.orderId }),
        }),
      },
    ]);
    expect(t.s.history).toEqual([
      expect.objectContaining({
        id: orderAdditionId(t.purchase, t.line.product),
        quantity: 2,
        stock: 'added',
        orderKey: t.purchase.key,
      }),
    ]);
    expect(t.line.phase).toBe('done');
  });
  it('merges stock into an item sharing the product code instead of creating one', async () => {
    const existing = oqmItem({
      identifiers: [{ type: 'GENERIC', label: 'ASIN', value: 'B012345678' }],
    });
    const t = setup([existing]);
    await t.sync();
    expect(t.items).toHaveLength(1);
    expect(t.stock).toEqual([{ itemId: existing.id, block: BLOCK, value: 2, kind: 'add' }]);
  });
  it('does not add stock again when the same order runs again', async () => {
    const t = setup();
    await t.sync();
    t.line.phase = 'pending';
    await t.sync();
    expect(t.wholes).toHaveLength(1);
  });
  it('will not import an unapproved order, a missing quantity, or with no storage block', async () => {
    const t = setup();
    t.purchase.approved = false;
    await expect(t.sync()).rejects.toThrow('needs review');
    t.purchase.approved = true;
    t.line.product.quantity = null;
    await expect(t.sync()).rejects.toThrow('needs review');
    t.line.product.quantity = 2;
    t.purchase.target = { ...t.purchase.target, purchaseBlock: '' };
    await expect(t.sync()).rejects.toThrow('storage block');
    expect(t.items).toHaveLength(0);
  });
  it('stops after a lost stock response, and never repeats it by itself', async () => {
    const t = setup();
    t.mock.addWhole.mockRejectedValueOnce(new ApiError('Timed out', 0, true));
    await expect(t.sync()).rejects.toThrow(STOCK_UNCERTAIN);
    expect(t.line.stockUncertain).toBe(true);
    await expect(t.sync()).rejects.toThrow(STOCK_UNCERTAIN);
    expect(t.mock.addWhole).toHaveBeenCalledTimes(1);
  });
  it('adds it once more when a person says the stock did not arrive', async () => {
    const t = setup();
    t.mock.addWhole.mockRejectedValueOnce(new ApiError('Timed out', 0, true));
    await expect(t.sync()).rejects.toThrow(STOCK_UNCERTAIN);
    resolveStock(t.s, t.purchase, t.line, false);
    await t.sync();
    expect(t.wholes).toHaveLength(1);
    expect(t.s.history?.[0].stock).toBe('added');
  });
  it('finishes without another write when a person says the stock arrived', async () => {
    const t = setup();
    t.mock.addWhole.mockRejectedValueOnce(new ApiError('Timed out', 0, true));
    await expect(t.sync()).rejects.toThrow(STOCK_UNCERTAIN);
    resolveStock(t.s, t.purchase, t.line, true);
    await t.sync();
    expect(t.mock.addWhole).toHaveBeenCalledTimes(1);
  });
  it('can retry at once after OQM definitely refused the stock', async () => {
    const t = setup();
    t.mock.addWhole.mockRejectedValueOnce(new ApiError('Bad request', 400));
    await expect(t.sync()).rejects.toThrow('Bad request');
    expect(t.s.history).toEqual([]);
    await t.sync();
    expect(t.wholes).toHaveLength(1);
  });
});

describe('delivery status', () => {
  it('takes the stock out once when cancelled, and puts it back when restored', async () => {
    // An existing Bulk item: its order stock is one amount in the block.
    const t = setup([
      oqmItem({ identifiers: [{ type: 'GENERIC', label: 'ASIN', value: 'B012345678' }] }),
    ]);
    await t.sync();
    const set = (status: 'cancelled' | 'received') =>
      setDeliveryStatus(t.api, t.s, t.purchase, t.line, status, async () => {});
    await set('cancelled');
    await set('cancelled');
    expect(t.stock.map((x) => x.kind)).toEqual(['add', 'subtract']);
    await set('received');
    await set('received');
    expect(t.stock.map((x) => x.kind)).toEqual(['add', 'subtract', 'add']);
  });
});

describe('managing an order already in OQM', () => {
  it('Remove from OQM takes back the stock still in the block, once', async () => {
    const t = setup([
      oqmItem({ identifiers: [{ type: 'GENERIC', label: 'ASIN', value: 'B012345678' }] }),
    ]);
    await t.sync();
    await removeOrderStock(t.api, t.s, t.purchase, async () => {});
    await removeOrderStock(t.api, t.s, t.purchase, async () => {});
    expect(t.stock.map((x) => x.kind)).toEqual(['add', 'subtract']);
    expect(t.line.deliveryStatus).toBe('cancelled');
  });

  it('taking an item out of the order removes only its Order tag', async () => {
    const t = setup();
    await t.sync();
    expect(t.wholes[0].stored.attributes).toHaveProperty('Order');
    await untagLine(t.api, t.purchase, t.line);
    expect(t.wholes).toHaveLength(1);
    expect(t.wholes[0].stored.attributes).not.toHaveProperty('Order');
    expect(t.wholes[0].stored.attributes).toHaveProperty('Link');
  });

  it('writes edited fields to the OQM item, keeping what it has from elsewhere', async () => {
    const existing = oqmItem({
      identifiers: [{ type: 'GENERIC', label: 'ASIN', value: 'B012345678' }],
      keywords: ['Office'],
      attributes: { Shelf: 'Top' },
    });
    const t = setup([existing]);
    await t.sync();
    const edited = structuredClone(t.line);
    setLineField(edited, 'keywords', 'Batteries');
    setLineField(edited, 'attributes', 'Size: AA');
    await updateAddedItem(t.api, t.line, edited);
    expect(t.items[0].keywords).toEqual(['Office', 'Batteries']);
    expect(t.items[0].attributes).toEqual({ Shelf: 'Top', Size: 'AA' });
    expect(t.items[0].identifiers?.map((id) => id.value)).toContain('B012345678');
  });

  it("swaps only the order's own description text, keeping the rest", async () => {
    const existing = oqmItem({
      identifiers: [{ type: 'GENERIC', label: 'ASIN', value: 'B012345678' }],
      description: 'Kept in the blue bin.',
    });
    const t = setup([existing]);
    t.line.product.details = {
      identifiers: [{ type: 'GENERIC', label: 'ASIN', value: 'B012345678' }],
      specs: {},
      keywords: [],
      description: 'AA cells.',
    };
    await t.sync();
    const purchases = t.items[0].description!.slice(t.items[0].description!.indexOf('Purchases:'));
    // Text the item had already isn't the order's, so the order's edit is added after it.
    const edited = structuredClone(t.line);
    setLineField(edited, 'description', 'Alkaline AA cells.');
    await updateAddedItem(t.api, t.line, edited);
    expect(t.items[0].description).toBe(
      `Kept in the blue bin.\n\nAlkaline AA cells.\n\n${purchases}`,
    );
    // Edited again, only the order's own text changes.
    const again = structuredClone(edited);
    setLineField(again, 'description', 'Rechargeable AA cells.');
    await updateAddedItem(t.api, edited, again);
    expect(t.items[0].description).toBe(
      `Kept in the blue bin.\n\nRechargeable AA cells.\n\n${purchases}`,
    );
  });
});

// TODO: (After nonstorage update) Uncomment with checkReceived in sync.ts, when the non-storage options are added to core OQM.
// describe('incoming and received orders', () => {
//   it('counts an order received once its tagged stock leaves the block', async () => {
//     const t = setup();
//     await t.sync();
//     t.purchase.status = 'done';
//     expect(await checkReceived(t.api, t.s)).toBe(false);
//     expect(t.line.deliveryStatus).toBeUndefined();
//     // Moved to another block in OQM.
//     t.wholes.splice(0);
//     expect(await checkReceived(t.api, t.s)).toBe(true);
//     expect(t.line.deliveryStatus).toBe('received');
//   });
//
//   it('counts a Bulk item received once the block holds less than was ordered', async () => {
//     const existing = oqmItem({
//       identifiers: [{ type: 'GENERIC', label: 'ASIN', value: 'B012345678' }],
//     });
//     const t = setup([existing]);
//     await t.sync();
//     t.purchase.status = 'done';
//     const inBlock = (value: number) =>
//       (existing.stats = {
//         total: { value, unit: { string: 'units' } },
//         storageBlockStats: { [BLOCK]: { total: { value, unit: { string: 'units' } } } },
//       } as InventoryItem['stats']);
//     inBlock(2);
//     expect(await checkReceived(t.api, t.s)).toBe(false);
//     inBlock(1);
//     expect(await checkReceived(t.api, t.s)).toBe(true);
//     expect(t.line.deliveryStatus).toBe('received');
//   });
// });

describe('new item payload', () => {
  it('has the fields OQM needs, and no extension markers', () => {
    const t = setup();
    const payload = newItemPayload(t.line.product, 'Battery');
    expect(payload).toMatchObject({
      name: 'Battery',
      unit: { string: 'units' },
      storageType: 'AMOUNT_LIST',
      identifiers: [{ type: 'GENERIC', label: 'Amazon ASIN', value: 'B012345678' }],
      keywords: ['Amazon'],
      associatedLinks: [{ link: 'https://www.amazon.com/dp/B012345678' }],
    });
    expect(JSON.stringify(payload)).not.toMatch(/oqm-?cart|incoming/i);
  });
});

describe('an order number already in OQM', () => {
  const again = async () => {
    const t = setup();
    await t.sync();
    // The same order in another browser: it has no record of adding it.
    const copy = structuredClone(t.purchase);
    copy.orderId = copy.orderId.replace(/-/g, '');
    copy.approved = false;
    copy.lines = [{ product: copy.lines[0].product, phase: 'pending' }];
    return { ...t, copy, other: { ...t.s, history: [] } as State };
  };
  it('is found on its stock, with or without its dashes, and nothing is changed', async () => {
    const t = await again();
    const found = await stockOfOrder(t.api, t.copy);
    expect(found.map((f) => f.title)).toEqual(['Battery 12 pack']);
    expect(t.copy.lines[0].excluded).toBeUndefined();
    expect(t.wholes).toHaveLength(1);
  });
  it('is not confused with another order of the same product', async () => {
    const t = await again();
    t.copy.orderId = '999-9999999-9999999';
    expect(await stockOfOrder(t.api, t.copy)).toEqual([]);
    // Review shows the OQM item the stock will go to.
    expect(t.copy.lines[0].mapping?.itemId).toBe(t.items[0].id);
  });
  it('deletes only that order’s stock, once the person chooses to, and never the item', async () => {
    const t = await again();
    const next = structuredClone(t.copy);
    Object.assign(next, {
      key: t.copy.key.replace('123-', '999-'),
      orderId: '999-1',
      approved: true,
    });
    await syncLine(t.api, t.other, next, next.lines[0], async () => {});
    expect(t.wholes).toHaveLength(2);
    await removeOtherOrderStock(t.api, t.other, t.copy, async () => {});
    expect(t.wholes.map((w) => w.stored.attributes)).toEqual([
      expect.objectContaining({ Order: '999-1' }),
    ]);
    expect(t.items).toHaveLength(1);
    expect(t.mock.subtractStock).not.toHaveBeenCalled();
  });
});

it('notes each order in its item’s description, and keeps the notes when that is edited', async () => {
  const t = setup();
  await t.sync();
  const description = () => t.items[0].description ?? '';
  expect(description()).toContain('Purchases:\n• ');
  expect(description()).toContain(`in order ${t.purchase.orderId}`);
  const edited = structuredClone(t.line);
  edited.product.details = {
    identifiers: [],
    specs: {},
    keywords: [],
    description: 'Long-lasting batteries.',
  };
  await updateAddedItem(t.api, t.line, edited);
  expect(description()).toMatch(/^Long-lasting batteries\.\n\nPurchases:\n• /);
  expect(description()).toContain(`in order ${t.purchase.orderId}`);
});
