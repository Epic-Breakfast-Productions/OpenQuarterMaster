// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { storeAdapter } from './store-adapter';
import { purchaseKey, validateCapture } from '../src/domain';
const adapter = storeAdapter('walmart');
const tile = (id: string, title: string) =>
  `<div data-item-id="${id}"><a href="/ip/Hyper-Tough-Drill/${id}"><img src="https://i5.walmartimages.com/p.jpg" alt=""></a><span data-automation-id="product-title">${title}</span></div>`;
describe('Walmart catalog browsing', () => {
  it('reads the item ID and title of a product page', () => {
    document.body.innerHTML = `<div><h1>Hyper Tough 20V Cordless Drill</h1></div>${tile('100000001', 'Recommendation')}`;
    const entries = adapter.browse(
      document,
      new URL('https://www.walmart.com/ip/Hyper-Tough-20V-Cordless-Drill/123456789'),
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].product).toMatchObject({
      source: 'walmart',
      marketplace: 'walmart.com',
      productId: '123456789',
      url: 'https://www.walmart.com/ip/123456789',
      title: 'Hyper Tough 20V Cordless Drill',
      quantity: null,
    });
  });
  it('extracts bounded, unique search results', () => {
    document.body.innerHTML =
      Array.from({ length: 25 }, (_, i) => tile(String(500000000 + i), `Product ${i}`)).join('') +
      tile('500000000', 'Duplicate');
    const url = new URL('https://www.walmart.com/search?q=drill');
    const entries = adapter.browse(document, url);
    expect(entries).toHaveLength(20);
    expect(entries[0].product.title).toBe('Product 0');
    expect(adapter.capture(document, url)).toBeNull();
  });
  it('skips recommendations and lookalike domains', () => {
    document.body.innerHTML = `<div id="recommendations">${tile('123456789', 'Ad')}</div>`;
    expect(adapter.browse(document, new URL('https://www.walmart.com/search?q=drill'))).toEqual([]);
    document.body.innerHTML = '<h1>Drill</h1>';
    expect(
      adapter.browse(document, new URL('https://www.walmart.com.evil.test/ip/Drill/123456789')),
    ).toEqual([]);
  });
});
const row = (id = '123456789', qty = '2') =>
  `<li><a href="/ip/Drill/${id}">Hyper Tough 20V Cordless Drill</a><img src="https://i5.walmartimages.com/p.jpg" alt=""><span>Qty ${qty}</span><span data-automation-id="item-price">$49.00</span></li>`;
function capture(html: string, at: string) {
  document.body.innerHTML = html;
  return adapter.capture(document, new URL(at));
}
describe('Walmart receipts', () => {
  const details = 'https://www.walmart.com/orders/200012345678901';
  it('extracts a completed order and normalizes the dashed order number', () => {
    const c = capture(
      `<main><h1>Order details</h1><p>Order# 2000123-45678901</p><ul>${row()}</ul></main>`,
      details,
    )!;
    expect(c.kind).toBe('order-detail');
    expect(c.orderId).toBe('200012345678901');
    expect(c.products[0]).toMatchObject({
      productId: '123456789',
      quantity: 2,
      priceText: '$49.00',
      imageUrl: 'https://i5.walmartimages.com/p.jpg',
    });
    expect(c.warnings).toEqual([]);
    expect(purchaseKey(validateCapture(c))).toBe('walmart:walmart.com:200012345678901');
  });
  it('reads the order number from an order-details URL', () => {
    const c = capture(
      `<main><ul>${row('123456789', '1')}</ul></main>`,
      'https://www.walmart.com/orders/200012345678901',
    )!;
    expect(c.kind).toBe('order-detail');
    expect(c.orderId).toBe('200012345678901');
  });
  it('does not read thank-you pages', () =>
    expect(
      capture(`<main><ul>${row()}</ul></main>`, 'https://www.walmart.com/thankyou?pcid=1'),
    ).toBeNull());
  // Copies the structure of a real order's page (December 2026).
  it('reads an order details page', () => {
    const c = capture(
      `<main><h2>Order# 2000123-45678901</h2><div data-testid="itemtile-stack">
      <div data-testid="product-image"><a href="/ip/Pen/12345678"><img alt=""></a></div>
      <a href="/ip/Pen/12345678"><div data-testid="productName"><span>Ballpoint Pens</span></div></a>
      <div data-testid="productDescription"><div>Ink Color: Black</div><div>2.8¢/ea</div></div><div>Qty 2</div>
      <div data-testid="line-price"><span>$3.14 </span></div><span data-testid="item-price">$1.57 ea</span>
      </div></main>`,
      'https://www.walmart.com/orders/200012345678901',
    )!;
    expect(c.warnings).toEqual([]);
    expect(c.products).toHaveLength(1);
    expect(c.products[0]).toMatchObject({
      productId: '12345678',
      title: 'Ballpoint Pens',
      quantity: 2,
      variant: 'Ink Color: Black',
    });
    expect(c.products[0].priceText).toMatch(/^\$1\.57/);
  });
  it('captures cart quantities but labels them only as cart', () => {
    const c = capture(
      '<main><div data-testid="cart-item"><a href="/ip/Drill/123456789">Drill</a><input name="quantity" value="3"></div></main>',
      'https://www.walmart.com/cart',
    )!;
    expect(c.kind).toBe('cart');
    expect(c.products[0].quantity).toBe(3);
  });
});
