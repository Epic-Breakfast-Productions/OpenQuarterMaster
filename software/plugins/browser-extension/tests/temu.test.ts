// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { storeAdapter } from './store-adapter';
import { purchaseKey, validateCapture } from '../src/domain';
const adapter = storeAdapter('temu');
const tile = (id: string, title: string) =>
  `<div class="_2rn4tqXP"><a href="/cordless-drill-g-${id}.html"><img src="https://img.kwcdn.com/p.jpg" alt="${title}"></a></div>`;
describe('Temu catalog browsing', () => {
  it('reads the goods ID and title of a product page', () => {
    document.body.innerHTML = `<div><h1>20V Cordless Drill Set</h1></div>${tile('601099500000001', 'Recommendation')}`;
    const entries = adapter.browse(
      document,
      new URL('https://www.temu.com/cordless-drill-set-g-601099512345678.html'),
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].product).toMatchObject({
      source: 'temu',
      marketplace: 'temu.com',
      productId: '601099512345678',
      url: 'https://www.temu.com/goods.html?goods_id=601099512345678',
      title: '20V Cordless Drill Set',
      quantity: null,
    });
  });
  it('extracts bounded, unique search results from product links', () => {
    document.body.innerHTML =
      Array.from({ length: 25 }, (_, i) => tile(String(601099500000100 + i), `Product ${i}`)).join(
        '',
      ) + tile('601099500000100', 'Duplicate');
    const url = new URL('https://www.temu.com/search_result.html?search_key=drill');
    const entries = adapter.browse(document, url);
    expect(entries).toHaveLength(20);
    expect(entries[0].product.title).toBe('Product 0');
    expect(adapter.capture(document, url)).toBeNull();
  });
  it('ignores lookalike domains', () => {
    document.body.innerHTML = '<h1>Drill</h1>';
    expect(
      adapter.browse(
        document,
        new URL('https://www.temu.com.evil.test/drill-g-601099512345678.html'),
      ),
    ).toEqual([]);
  });
});
const row = (id = '601099512345678', qty = '2') =>
  `<li><a href="/drill-g-${id}.html">20V Cordless Drill Set</a><img src="https://img.kwcdn.com/p.jpg" alt=""><span>Qty: ${qty}</span></li>`;
function capture(html: string, at: string) {
  document.body.innerHTML = html;
  return adapter.capture(document, new URL(at));
}
describe('Temu receipts', () => {
  it('reads an order-details page and its order number', () => {
    const c = capture(
      `<main><p>Order ID: PO-211-01234567890123456</p><ul>${row()}</ul></main>`,
      'https://www.temu.com/bgt_order_detail.html?parent_order_sn=PO-211-01234567890123456',
    )!;
    expect(c.kind).toBe('order-detail');
    expect(c.orderId).toBe('PO-211-01234567890123456');
    expect(c.products[0]).toMatchObject({
      productId: '601099512345678',
      quantity: 2,
      imageUrl: 'https://img.kwcdn.com/p.jpg',
    });
    expect(c.warnings).toEqual([]);
    expect(purchaseKey(validateCapture(c))).toBe('temu:temu.com:PO-211-01234567890123456');
  });
  it('does not read payment confirmation pages', () =>
    expect(
      capture(`<main><ul>${row()}</ul></main>`, 'https://www.temu.com/pay_success.html'),
    ).toBeNull());
  it('captures cart quantities but labels them only as cart', () => {
    const c = capture(
      `<main><ul>${row('601099512345678', '3')}</ul></main>`,
      'https://www.temu.com/shopping_cart.html',
    )!;
    expect(c.kind).toBe('cart');
    expect(c.products[0].quantity).toBe(3);
    expect(c.orderId).toBeUndefined();
  });
  it('reads only the cart, not the suggestions beside it', () => {
    const c = capture(
      `<main class="has-recommendations"><ul>${row('601099512345678', '3')}</ul>` +
        `<section class="Goods-Carousel"><h2>Customers also bought</h2><ul>${row('601099500000001', '1')}</ul></section>` +
        `<div aria-label="You may also like"><ul>${row('601099500000002', '1')}</ul></div>` +
        `<div class="saved-for-later"><ul>${row('601099500000003', '1')}</ul></div></main>`,
      'https://www.temu.com/shopping_cart.html',
    )!;
    expect(c.products.map((p) => p.productId)).toEqual(['601099512345678']);
  });
  it('does not mistake a product page for an order', () =>
    expect(
      capture(`<main>${row()}</main>`, 'https://www.temu.com/drill-g-601099512345678.html'),
    ).toBeNull());
});
