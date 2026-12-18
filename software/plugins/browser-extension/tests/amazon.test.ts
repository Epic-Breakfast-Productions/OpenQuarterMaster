// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { storeAdapter } from './store-adapter';
import { validateCapture } from '../src/domain';
const adapter = storeAdapter('amazon');
describe('Amazon catalog browsing', () => {
  it('uses the selected variant ASIN rather than a stale product URL', () => {
    document.body.innerHTML =
      '<h1><span id="productTitle">Pencils</span></h1><input id="ASIN" value="B099999999"><div data-asin="B088888888"><h2>Recommendation</h2></div>';
    const entries = adapter.browse(document, new URL('https://www.amazon.com/dp/B012345678'));
    expect(entries).toHaveLength(1);
    expect(entries[0].product).toMatchObject({
      productId: 'B099999999',
      title: 'Pencils',
      quantity: null,
    });
  });
  it('extracts bounded, unique search cards without scraping arbitrary links', () => {
    document.body.innerHTML =
      '<a href="/dp/B099999999">Unrelated recommendation</a>' +
      Array.from(
        { length: 25 },
        (_, i) =>
          `<div data-component-type="s-search-result" data-asin="B${String(i).padStart(9, '0')}"><h2>Product ${i}</h2></div>`,
      ).join('');
    expect(adapter.browse(document, new URL('https://www.amazon.com/s?k=pencils'))).toHaveLength(
      20,
    );
    expect(adapter.capture(document, new URL('https://www.amazon.com/s?k=pencils'))).toBeNull();
  });
  it('ignores invalid ASINs and saved-for-later carts', () => {
    document.body.innerHTML =
      '<div id="sc-active-cart"><div class="sc-list-item" data-asin="invalid"><span class="sc-product-title">Bad</span></div><div class="sc-list-item" data-asin="B012345678" data-itemtype="saved"><span class="sc-product-title">Saved</span></div></div>';
    expect(adapter.browse(document, new URL('https://www.amazon.com/gp/cart/view.html'))).toEqual(
      [],
    );
  });
  it('ignores lookalike domains', () => {
    document.body.innerHTML = '<span id="productTitle">Pencils</span>';
    expect(
      adapter.browse(document, new URL('https://www.amazon.com.evil.test/dp/B012345678')),
    ).toEqual([]);
  });
});
const url = 'https://www.amazon.com/gp/your-account/order-details';
const row = (asin = 'B012345678', qty = '2', title = 'USB C Cable') =>
  `<div data-testid="order-item"><a href="/dp/${asin}">${title}</a><span data-testid="item-quantity">Qty: ${qty}</span><span data-testid="item-price">$12.99</span></div>`;
function capture(html: string, at = url) {
  document.body.innerHTML = html;
  return adapter.capture(document, new URL(at));
}
function receipt(rows = row(), extra = '') {
  return `<main id="orderDetails"><h1>Order Details</h1><p>Order # 123-1234567-1234567</p>${rows}${extra}</main>`;
}
describe('Amazon receipts', () => {
  it('extracts a completed order, ASIN, explicit quantity and price', () => {
    const c = capture(receipt())!;
    expect(c.kind).toBe('order-detail');
    expect(c.orderId).toBe('123-1234567-1234567');
    expect(c.products[0]).toMatchObject({
      title: 'USB C Cable',
      quantity: 2,
      productId: 'B012345678',
      priceText: '$12.99',
    });
    expect(c.warnings).toEqual([]);
  });
  it('does not infer a purchase on the checkout form', () =>
    expect(
      capture(receipt(), 'https://www.amazon.com/gp/buy/spc/handlers/display.html'),
    ).toBeNull());
  it('does not read thank-you pages', () =>
    expect(
      capture(receipt(), 'https://www.amazon.com/gp/buy/thankyou/handlers/display.html'),
    ).toBeNull());
  it('finds each product by its links when Amazon renames its rows', () => {
    const line = (asin: string, title: string, qty: number) =>
      `<div><div><a href="/dp/${asin}"><img alt=""></a></div><div><a href="/dp/${asin}">${title}</a></div><div>Qty ${qty}</div></div>`;
    const c = capture(
      receipt(line('B012345678', 'USB C Cable', 2) + line('B087654321', 'Desk Lamp', 1)),
    )!;
    expect(c.products.map((p) => [p.title, p.quantity])).toEqual([
      ['USB C Cable', 2],
      ['Desk Lamp', 1],
    ]);
  });
  it('does not mistake a product page for an order', () =>
    expect(capture(receipt(), 'https://www.amazon.com/dp/B012345678')).toBeNull());
  it('rejects lookalike domains', () =>
    expect(
      capture(receipt(), 'https://www.amazon.com.evil.example/gp/your-account/order-details'),
    ).toBeNull());
  it('captures cart quantities but labels them only as cart', () => {
    const c = capture(
      '<div id="sc-active-cart"><div class="sc-list-item" data-asin="B012345678"><span class="sc-product-title">Cable</span><select name="quantity"><option selected>3</option></select></div></div>',
      'https://www.amazon.com/gp/cart/view.html',
    )!;
    expect(c.kind).toBe('cart');
    expect(c.products[0].quantity).toBe(3);
    expect(c.orderId).toBeUndefined();
  });
  it('marks missing quantities for human review instead of assuming one', () => {
    const c = capture(receipt(row('B012345678', '')))!;
    expect(c.products[0].quantity).toBeNull();
    expect(c.warnings.join(' ')).toContain('quantities');
  });
  it('excludes recommended product rows', () => {
    const c = capture(receipt(row(), `<div id="recommendations">${row('B099999999')}</div>`))!;
    expect(c.products).toHaveLength(1);
  });
  it('handles duplicate responsive rows conservatively', () => {
    const c = capture(receipt(row() + row()))!;
    expect(c.products).toHaveLength(1);
    expect(c.warnings.join(' ')).toContain('Repeated');
  });
  it('requires review for multiple order IDs', () => {
    const c = capture(receipt(row(), '<p>111-1111111-1111111</p>'))!;
    expect(c.orderId).toBeUndefined();
    expect(c.warnings.join(' ')).toContain('Multiple');
  });
  it('extracts an order ID from order details URL', () => {
    const c = capture(
      `<main id="orderDetails">${row()}</main>`,
      'https://www.amazon.com/gp/your-account/order-details?orderID=123-1234567-1234567',
    )!;
    expect(c.kind).toBe('order-detail');
    expect(c.orderId).toBe('123-1234567-1234567');
  });
  it('retains product variants', () => {
    const html = row().replace(
      '</div>',
      '<span data-testid="item-variant">Color: Blue</span></div>',
    );
    expect(capture(receipt(html))!.products[0].variant).toBe('Color: Blue');
  });
  it('strips source URL query data before persistence', () => {
    const c = capture(receipt(), url + '?sessionId=private')!;
    expect(validateCapture(c).sourceUrl).toBe(url);
  });
  it('does not capture saved-for-later rows', () => {
    const c = capture(
      '<div id="sc-active-cart"><div class="sc-list-item" data-asin="B012345678" data-itemtype="saved"><span class="sc-product-title">Cable</span></div></div>',
      'https://www.amazon.com/gp/cart/view.html',
    )!;
    expect(c.products).toEqual([]);
  });
});
