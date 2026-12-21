// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { storeAdapter } from './store-adapter';
import { purchaseKey, validateCapture } from '../src/domain';
const adapter = storeAdapter('lowes');
// Shape of a lowes.com search-result tile (September 2026), trimmed to the parts the reader uses.
const tile = (id: string, title: string, brand = 'Kobalt') =>
  `<div data-selector="prd-image-holder"><a href="/pd/${brand}-Drill/${id}"><img src="https://mobileimages.lowes.com/p.jpg" alt=""></a></div>` +
  `<div data-selector="prd-description-zone"><div data-selector="prd-description-holder"><div><a href="/pd/${brand}-Drill/${id}"><article data-selector="splp-prd-ttl"><div><h3 data-selector="splp-prd-brd-nm">${brand}</h3><h4>${title}</h4></div></article></a></div></div></div>`;
describe("Lowe's catalog browsing", () => {
  it('reads the product ID and title of a product page', () => {
    document.body.innerHTML = `<div><h1>Kobalt 24-volt Cordless Drill</h1></div>${tile('100000001', 'Recommendation')}`;
    const entries = adapter.browse(
      document,
      new URL('https://www.lowes.com/pd/Kobalt-24-volt-Cordless-Drill/5013207487'),
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].product).toMatchObject({
      source: 'lowes',
      marketplace: 'lowes.com',
      productId: '5013207487',
      url: 'https://www.lowes.com/pd/item/5013207487',
      title: 'Kobalt 24-volt Cordless Drill',
      quantity: null,
    });
  });
  it('extracts bounded, unique search results with brand and name', () => {
    document.body.innerHTML =
      '<a href="/pd/Unrelated/100000000">Unrelated link</a>' +
      Array.from({ length: 25 }, (_, i) => tile(String(5000000000 + i), `Product ${i}`)).join('') +
      tile('5000000000', 'Duplicate');
    const url = new URL('https://www.lowes.com/search?searchTerm=drill');
    const entries = adapter.browse(document, url);
    expect(entries).toHaveLength(20);
    expect(entries[0].product.title).toBe('Kobalt Product 0');
    expect(adapter.capture(document, url)).toBeNull();
  });
  it('skips recommendations and links to other sites', () => {
    document.body.innerHTML =
      `<div id="recommendations">${tile('5013207487', 'Ad')}</div>` +
      '<div data-selector="prd-description-zone"><a href="https://www.lowes.com.evil.test/pd/X/5013207487">Fake</a></div>';
    expect(
      adapter.browse(document, new URL('https://www.lowes.com/search?searchTerm=drill')),
    ).toEqual([]);
  });
  it('ignores lookalike domains', () => {
    document.body.innerHTML = '<h1>Drill</h1>';
    expect(
      adapter.browse(document, new URL('https://www.lowes.com.evil.test/pd/Drill/5013207487')),
    ).toEqual([]);
  });
});
const url = 'https://www.lowes.com/mylowes/orders/details';
const row = (id = '5013207487', qty = '2', title = 'Kobalt 24-volt Cordless Drill') =>
  `<li><a href="/pd/Kobalt-Drill/${id}">${title}</a><img src="https://mobileimages.lowes.com/p.jpg" alt=""><span>Qty: ${qty}</span><span data-selector="item-price">$99.00</span></li>`;
function capture(html: string, at = url) {
  document.body.innerHTML = html;
  return adapter.capture(document, new URL(at));
}
function receipt(rows = row(), extra = '') {
  return `<main><h1>Order details</h1><p>Order #: 200123456</p><ul>${rows}</ul>${extra}</main>`;
}
describe("Lowe's receipts", () => {
  it('extracts a completed order, product ID, quantity, price and image', () => {
    const c = capture(receipt())!;
    expect(c.kind).toBe('order-detail');
    expect(c.orderId).toBe('200123456');
    expect(c.products[0]).toMatchObject({
      productId: '5013207487',
      title: 'Kobalt 24-volt Cordless Drill',
      quantity: 2,
      priceText: '$99.00',
      imageUrl: 'https://mobileimages.lowes.com/p.jpg',
    });
    expect(c.warnings).toEqual([]);
  });
  it('produces a capture the background accepts', () => {
    const c = validateCapture(capture(receipt(), url + '?session=private')!);
    expect(c.sourceUrl).toBe(url);
    expect(purchaseKey(c)).toBe('lowes:lowes.com:200123456');
  });
  it('never mistakes an unlabeled product ID for the order number', () => {
    const c = capture(`<main><h1>Order details</h1><ul>${row()}</ul></main>`)!;
    expect(c.orderId).toBeUndefined();
    expect(c.warnings.join(' ')).toContain('Order ID is missing');
  });
  it('does not read confirmation pages', () =>
    expect(capture(receipt(), 'https://www.lowes.com/checkout/confirmation')).toBeNull());
  it('does not mistake a product page for an order', () =>
    expect(capture(receipt(), 'https://www.lowes.com/pd/Kobalt-Drill/5013207487')).toBeNull());
  it('captures cart quantities but labels them only as cart', () => {
    const c = capture(
      '<main><div data-testid="cart-item"><a href="/pd/Drill/5013207487">Drill</a><input name="quantity" value="3"></div></main>',
      'https://www.lowes.com/cart',
    )!;
    expect(c.kind).toBe('cart');
    expect(c.products[0].quantity).toBe(3);
    expect(c.orderId).toBeUndefined();
  });
  it('marks missing quantities for review', () => {
    const c = capture(receipt(row('5013207487', '')))!;
    expect(c.products[0].quantity).toBeNull();
    expect(c.warnings.join(' ')).toContain('quantities');
  });
  it('excludes recommended rows and warns about duplicates', () => {
    const c = capture(
      receipt(row() + row(), `<div id="recommendations"><ul>${row('5000000001')}</ul></div>`),
    )!;
    expect(c.products).toHaveLength(1);
    expect(c.warnings.join(' ')).toContain('Repeated');
  });
  it('requires review for multiple order IDs', () => {
    const c = capture(receipt(row(), '<p>Order Number 200987654</p>'))!;
    expect(c.orderId).toBeUndefined();
    expect(c.warnings.join(' ')).toContain('Multiple');
  });
  it('reads the order number from an order-details URL', () => {
    const c = capture(
      '<main><ul><li><a href="/pd/Drill/5013207487">Kobalt 24-volt Cordless Drill</a> Qty 1</li></ul></main>',
      'https://www.lowes.com/mylowes/orders/details?orderNumber=200123456',
    )!;
    expect(c.kind).toBe('order-detail');
    expect(c.orderId).toBe('200123456');
    expect(c.products[0]).toMatchObject({ productId: '5013207487', quantity: 1 });
  });
});
describe("Lowe's quantities and order history", () => {
  it('reads the input inside a quantity stepper, not the wrapper', () => {
    const c = capture(
      '<main><div data-testid="cart-item"><a href="/pd/Drill/5013207487">Drill</a><div data-testid="quantity-stepper"><button>-</button><input name="quantity" value="3"><button>+</button></div></div></main>',
      'https://www.lowes.com/cart',
    )!;
    expect(c.products[0].quantity).toBe(3);
  });
  it('reads a quantity label on a list item instead of failing the capture', () => {
    const c = capture(
      receipt(
        '<li><a href="/pd/Kobalt-Drill/5013207487">Kobalt 24-volt Cordless Drill</a><ul><li data-testid="item-quantity">Qty 4</li></ul></li>',
      ),
    )!;
    expect(c.products[0].quantity).toBe(4);
  });
  it('does not treat the order history list as one order', () => {
    const history = receipt(row() + row('5000000001'), '<p>Order Number 200987654</p>');
    expect(capture(history, 'https://www.lowes.com/mylowes/orders')).toBeNull();
    expect(capture(history, 'https://www.lowes.com/orders/')).toBeNull();
  });
});
