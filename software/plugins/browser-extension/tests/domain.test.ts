import { describe, it, expect } from 'vitest';
import { siteFor } from '../src/adapters';
import { safeImage } from '../src/adapters/page-utils';
import {
  DEFAULT_SETTINGS,
  duplicateGroup,
  mappingKey,
  normalizeOrigin,
  orderAdditionId,
  validateCapture,
  validateSettings,
  type Purchase,
  type Product,
} from '../src/domain';
const product: Product = {
  source: 'amazon',
  marketplace: 'amazon.com',
  productId: 'B012345678',
  title: 'Cable',
  url: 'https://www.amazon.com/dp/B012345678',
  quantity: 2,
};
describe('domain boundaries', () => {
  it('limits server input to an origin', () => {
    expect(normalizeOrigin('https://10.1.6.27/')).toBe('https://10.1.6.27');
    expect(() => normalizeOrigin('https://u:p@example.com')).toThrow();
    expect(() => normalizeOrigin('https://example.com/path')).toThrow();
    expect(() => normalizeOrigin('http://example.com')).toThrow();
    expect(normalizeOrigin('http://localhost:8080')).toBe('http://localhost:8080');
  });
  it('rejects unsafe config path segments', () =>
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, database: '../default' })).toThrow());
  it('scopes product mappings to the server and database', () =>
    expect(mappingKey(DEFAULT_SETTINGS, product)).not.toBe(
      mappingKey({ ...DEFAULT_SETTINGS, database: 'other' }, product),
    ));
  it('only retains Amazon image URLs', () => {
    const amazon = siteFor('amazon');
    expect(safeImage('https://m.media-amazon.com/images/abc.jpg', amazon)).toBeTruthy();
    expect(safeImage('https://evil.example/image', amazon)).toBeUndefined();
  });
  it('sanitizes external product links and invalid quantity', () => {
    const c = validateCapture({
      source: 'amazon',
      kind: 'order-detail',
      orderId: '123-1234567-1234567',
      sourceUrl: 'https://www.amazon.com/gp/buy/thankyou/',
      products: [{ ...product, url: 'https://evil.example', quantity: -2 }],
      warnings: [],
    });
    expect(c.products[0].url).toBe(product.url);
    expect(c.products[0].quantity).toBeNull();
  });
  it('rejects unbounded payloads and duplicate ASINs', () => {
    const c = {
      source: 'amazon',
      kind: 'order-detail' as const,
      sourceUrl: 'https://www.amazon.com/gp/buy/thankyou/',
      products: [product, product],
      warnings: [],
    };
    expect(() => validateCapture(c)).toThrow();
  });
  it('names each order line addition by its order and product', () => {
    const p = { key: 'amazon:amazon.com:123-1234567-1234567' } as Purchase;
    expect(orderAdditionId(p, product)).toBe(orderAdditionId(p, product));
    expect(orderAdditionId(p, product)).not.toBe(orderAdditionId({ key: 'different' }, product));
  });
});

it('groups every copy of a repeated order number, oldest first', () => {
  const copy = (key: string, at: string, duplicate?: Purchase['duplicate']) =>
    ({ key, capturedAt: at, status: 'review', lines: [], duplicate }) as unknown as Purchase;
  const base = 'amazon:amazon.com:123-1234567-1234567';
  const first = copy(base, '2026-12-01T00:00:00Z');
  const second = copy(`${base}#2`, '2026-12-02T00:00:00Z', { key: base, products: [] });
  const third = copy(`${base}#3`, '2026-12-03T00:00:00Z', { key: base, products: [] });
  const other = copy('amazon:amazon.com:999-1234567-1234567', '2026-12-01T00:00:00Z');
  const purchases = Object.fromEntries([third, other, first, second].map((p) => [p.key, p]));
  const group = duplicateGroup(purchases, third);
  expect(group.orders).toEqual([first, second, third]);
  expect(group.flagged).toEqual([second, third]);
  expect(group.inOqm).toBeUndefined();
  // A copy found only on OQM stock is named by a flagged order with no key.
  second.duplicate = { products: ['Cable'] };
  expect(duplicateGroup(purchases, first).inOqm).toBe(second);
});
