import { describe, expect, it } from 'vitest';
import { siteProduct } from '../src/adapters/page-utils';
import { siteFor, storeFromText, stores, typedId } from '../src/adapters/stores';
import {
  DEFAULT_SETTINGS,
  duplicates,
  validateCapture,
  type Capture,
  type State,
} from '../src/domain';
import { recordReceipt } from '../src/receipts';

describe('a store typed by hand', () => {
  it('is a listed store by its name, website or a link to it', () => {
    for (const typed of ['amazon', 'Amazon', 'amazon.com', 'https://www.amazon.com/dp/B012345678'])
      expect(storeFromText(typed)?.id, typed).toBe('amazon');
  });
  it('is any other store by its website', () => {
    for (const typed of ['adafruit.com', 'http://adafruit.com', 'https://www.adafruit.com/a?b=1'])
      expect(storeFromText(typed)?.id, typed).toBe('web_adafruit_com');
  });
  it('is otherwise known by its name, and can be read back from a saved order', () => {
    const store = storeFromText("  Joe's   Hardware: Main St ")!;
    expect(store.name).toBe("Joe's Hardware: Main St");
    expect(store.id).not.toContain(':');
    expect(siteFor(store.id).name).toBe(store.name);
  });
  it('is never blank or a local address', () => {
    for (const typed of ['', '  ', 'https://10.1.6.27/', 'https://nas.local/'])
      expect(storeFromText(typed), typed).toBeUndefined();
  });
});

describe('a typed ID', () => {
  const store = (id: string) => stores.find((s) => s.id === id)!;
  const order = (id: string, typed: string) =>
    typedId(typed, store(id).orderIdPattern, store(id).examples.orderId);
  it('may have dashes, spaces, # or lower case that the store leaves out', () => {
    expect(order('walmart', '2000123-45678901')).toBe('200012345678901');
    expect(order('homedepot', '#w123456789')).toBe('W123456789');
    expect(typedId('2042-79858', store('homedepot').productIdPattern)).toBe('204279858');
  });
  it('gets the dashes the store uses when they were left out', () => {
    expect(order('amazon', '12345678901234567')).toBe('123-4567890-1234567');
    expect(order('ebay', '123456789012')).toBe('12-34567-89012');
  });
  it('stays as typed when the store has no such ID', () => {
    expect(order('amazon', 'nope')).toBe('nope');
  });
});

it('treats an order number with and without dashes as the same order', () => {
  const site = storeFromText('Corner Hardware')!;
  const receipt = (orderId: string): Capture =>
    validateCapture({
      source: site.id,
      kind: 'order-detail',
      orderId,
      sourceUrl: '',
      products: [siteProduct(site, 'WS-8', 'Wood screws', { quantity: 1 })],
      warnings: [],
    });
  const state = { settings: DEFAULT_SETTINGS, mappings: {}, purchases: {} } as State;
  expect(recordReceipt(state, receipt('A-100')).changed).toBe(true);
  // Read again from its page, it is the same order.
  expect(recordReceipt(state, receipt('a100')).changed).toBe(false);
  expect(Object.keys(state.purchases)).toHaveLength(1);
  // Typed in again by a person, it is a second order, flagged for them to look at.
  const { purchase } = recordReceipt(state, receipt('a100'), true);
  expect(purchase.duplicate?.products).toEqual(['Wood screws']);
  expect(duplicates(state.purchases)).toEqual([purchase]);
  expect(Object.keys(state.purchases)).toHaveLength(2);
});
