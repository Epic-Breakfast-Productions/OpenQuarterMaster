import { describe, expect, it } from 'vitest';
import { csvToCaptures, escapeCsvValue, parseCsv, purchasesToCsv } from '../src/csv';
import { DEFAULT_SETTINGS, type Purchase } from '../src/domain';

function purchase(overrides: Partial<Purchase> = {}): Purchase {
  return {
    key: 'amazon:111-2222222-3333333',
    orderId: '111-2222222-3333333',
    sourceUrl: 'https://www.amazon.com/gp/your-account/order-details?orderID=111-2222222-3333333',
    capturedAt: '2026-10-07T12:00:00.000Z',
    target: DEFAULT_SETTINGS,
    lines: [
      {
        product: {
          source: 'amazon',
          marketplace: 'amazon.com',
          productId: 'B012345678',
          url: 'https://www.amazon.com/dp/B012345678',
          title: 'USB cable, 6 ft "braided"',
          quantity: 2,
          priceText: '$9.99',
        },
        mapping: {
          productKey: 'k',
          itemId: 'item-1',
          itemName: 'USB cable',
        },
        phase: 'done',
        deliveryStatus: 'incoming',
      },
    ],
    warnings: [],
    approved: true,
    status: 'done',
    attempts: 1,
    ...overrides,
  };
}

describe('purchasesToCsv', () => {
  it('returns null when there is nothing to export', () => {
    expect(purchasesToCsv([])).toBeNull();
    expect(purchasesToCsv([purchase({ lines: [] })])).toBeNull();
  });

  it('writes a header and one row per product line', () => {
    const csv = purchasesToCsv([purchase()])!;
    const [header, row, ...rest] = csv.split('\r\n');
    expect(rest).toEqual([]);
    expect(header).toMatch(/^Order ID,Store,Captured At,Order Status,Product,/);
    expect(row).toContain('111-2222222-3333333,amazon.com,2026-10-07T12:00:00.000Z,done');
    expect(row).toContain('"USB cable, 6 ft ""braided"""');
    expect(row).toContain(',2,$9.99,incoming,item-1,,');
  });
});

describe('csvToCaptures', () => {
  it('reads an exported CSV back into one receipt per order', () => {
    const { captures, skipped } = csvToCaptures('﻿' + purchasesToCsv([purchase()])!);
    expect(skipped).toBe(0);
    expect(captures).toHaveLength(1);
    expect(captures[0]).toMatchObject({ source: 'amazon', orderId: '111-2222222-3333333' });
    expect(captures[0].products[0]).toMatchObject({
      productId: 'B012345678',
      title: 'USB cable, 6 ft "braided"',
      quantity: 2,
      priceText: '$9.99',
    });
  });

  it('skips rows it cannot read and rejects files without the needed columns', () => {
    const csv = 'Order ID,Store,Product,Product ID\r\n1,,Thing,X1\r\n';
    expect(csvToCaptures(csv)).toEqual({ captures: [], skipped: 1 });
    expect(() => csvToCaptures('Name,Price\r\nThing,1')).toThrow(
      /missing the columns Order ID, Store, Product, Product ID.*FILE-01/,
    );
  });
});

describe('parseCsv', () => {
  it('undoes the formula guard added on export', () => {
    expect(parseCsv(`a,"'=HYPERLINK(""x"")"`)).toEqual([['a', '=HYPERLINK("x")']]);
  });
});

describe('escapeCsvValue', () => {
  it('leaves plain values alone and blanks missing ones', () => {
    expect(escapeCsvValue('plain')).toBe('plain');
    expect(escapeCsvValue(3)).toBe('3');
    expect(escapeCsvValue(undefined)).toBe('');
  });

  it('neutralizes spreadsheet formulas', () => {
    expect(escapeCsvValue('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
  });
});
