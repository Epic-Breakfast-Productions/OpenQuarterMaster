// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { storeAdapter } from './store-adapter';
import { purchaseKey, validateCapture } from '../src/domain';
const adapter = storeAdapter('target');
const tile = (id: string, title: string) =>
  `<div data-test="@web/site-top-of-funnel/ProductCardWrapper"><div><a data-test="product-title" href="/p/drill/-/A-${id}">${title}</a></div></div>`;
describe('Target catalog browsing', () => {
  it('reads the TCIN and title of a product page', () => {
    document.body.innerHTML = `<div><h1 data-test="product-title">Craftsman 20V Drill</h1></div>${tile('10000001', 'Recommendation')}`;
    const entries = adapter.browse(
      document,
      new URL('https://www.target.com/p/craftsman-20v-drill/-/A-12345678'),
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].product).toMatchObject({
      source: 'target',
      marketplace: 'target.com',
      productId: '12345678',
      url: 'https://www.target.com/p/-/A-12345678',
      title: 'Craftsman 20V Drill',
      quantity: null,
    });
  });
  it('extracts bounded, unique search results with the button outside the link', () => {
    document.body.innerHTML =
      Array.from({ length: 25 }, (_, i) => tile(String(50000000 + i), `Product ${i}`)).join('') +
      tile('50000000', 'Duplicate');
    const url = new URL('https://www.target.com/s?searchTerm=drill');
    const entries = adapter.browse(document, url);
    expect(entries).toHaveLength(20);
    expect(entries[0].product.title).toBe('Product 0');
    expect(adapter.capture(document, url)).toBeNull();
  });
  it('ignores lookalike domains', () => {
    document.body.innerHTML = '<h1>Drill</h1>';
    expect(
      adapter.browse(document, new URL('https://www.target.com.evil.test/p/drill/-/A-12345678')),
    ).toEqual([]);
  });
});
const row = (id = '12345678', qty = '2') =>
  `<li><a href="/p/drill/-/A-${id}">Craftsman 20V Drill</a><img src="https://target.scene7.com/p.jpg" alt=""><span>Qty: ${qty}</span><span data-test="item-price">$79.00</span></li>`;
function capture(html: string, at: string) {
  document.body.innerHTML = html;
  return adapter.capture(document, new URL(at));
}
describe('Target receipts', () => {
  const details = 'https://www.target.com/orders/912001234567890';
  it('extracts a completed order, TCIN, quantity, price and image', () => {
    const c = capture(
      `<main><h1>Order details</h1><p>Order #912001234567890</p><ul>${row()}</ul></main>`,
      details,
    )!;
    expect(c.kind).toBe('order-detail');
    expect(c.orderId).toBe('912001234567890');
    expect(c.products[0]).toMatchObject({
      productId: '12345678',
      quantity: 2,
      priceText: '$79.00',
      imageUrl: 'https://target.scene7.com/p.jpg',
    });
    expect(c.warnings).toEqual([]);
    expect(purchaseKey(validateCapture(c))).toBe('target:target.com:912001234567890');
  });
  it('never mistakes an unlabeled number for the order number', () => {
    const c = capture(`<main><p>UPC 012345678905</p><ul>${row()}</ul></main>`, details)!;
    expect(c.orderId).toBe('912001234567890');
  });
  it('reads the order number from an order-details URL', () => {
    const c = capture(
      `<main><ul>${row('12345678', '1')}</ul></main>`,
      'https://www.target.com/orders/912001234567890',
    )!;
    expect(c.kind).toBe('order-detail');
    expect(c.orderId).toBe('912001234567890');
  });
  it('does not read thank-you pages', () =>
    expect(
      capture(`<main><ul>${row()}</ul></main>`, 'https://www.target.com/co-thankyou'),
    ).toBeNull());
  it('captures cart quantities but labels them only as cart', () => {
    const c = capture(
      `<main><ul>${row('12345678', '3')}</ul></main>`,
      'https://www.target.com/cart',
    )!;
    expect(c.kind).toBe('cart');
    expect(c.products[0]).toMatchObject({ productId: '12345678', quantity: 3 });
    expect(c.orderId).toBeUndefined();
  });
});
