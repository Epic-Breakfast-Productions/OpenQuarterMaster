// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { storeAdapter } from './store-adapter';
import { purchaseKey, validateCapture, validateProduct } from '../src/domain';
const adapter = storeAdapter('homedepot');
const pod = (id: string, title: string) =>
  `<div data-testid="product-pod"><a href="/p/Some-Brand-${id}/${id}"><span data-testid="product-header">${title}</span></a></div>`;
describe('Home Depot catalog browsing', () => {
  it('reads the Internet # and title of a product page', () => {
    document.body.innerHTML = `<div><h1>DEWALT 20V Drill</h1></div>${pod('100000001', 'Recommendation')}`;
    const entries = adapter.browse(
      document,
      new URL('https://www.homedepot.com/p/DEWALT-20V-Drill/204279858'),
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].product).toMatchObject({
      source: 'homedepot',
      marketplace: 'homedepot.com',
      productId: '204279858',
      url: 'https://www.homedepot.com/p/204279858',
      title: 'DEWALT 20V Drill',
      quantity: null,
    });
  });
  it('extracts bounded, unique search results', () => {
    document.body.innerHTML =
      '<a href="/p/Unrelated/100000000">Unrelated link</a>' +
      Array.from({ length: 25 }, (_, i) => pod(String(200000000 + i), `Product ${i}`)).join('') +
      pod('200000000', 'Duplicate');
    const url = new URL('https://www.homedepot.com/s/drill');
    const entries = adapter.browse(document, url);
    expect(entries).toHaveLength(20);
    expect(entries[0].product.title).toBe('Product 0');
    expect(adapter.capture(document, url)).toBeNull();
  });
  it('skips sponsored results and links to other sites', () => {
    document.body.innerHTML =
      `<div class="sponsored-products">${pod('204279858', 'Ad')}</div>` +
      '<div data-testid="product-pod"><a href="https://www.homedepot.com.evil.test/p/X/204279858">Fake</a></div>';
    expect(adapter.browse(document, new URL('https://www.homedepot.com/s/drill'))).toEqual([]);
  });
  it('ignores lookalike domains', () => {
    document.body.innerHTML = '<h1>Drill</h1>';
    expect(
      adapter.browse(document, new URL('https://www.homedepot.com.evil.test/p/Drill/204279858')),
    ).toEqual([]);
  });
});
const url = 'https://www.homedepot.com/order/view/details';
const row = (id = '204279858', qty = '2', title = 'DEWALT 20V Drill') =>
  `<div data-testid="order-item"><a href="/p/DEWALT/${id}">${title}</a><img src="https://images.thdstatic.com/p.jpg" alt=""><span data-testid="item-quantity">Qty: ${qty}</span><span data-testid="price">$99.00</span></div>`;
function capture(html: string, at = url) {
  document.body.innerHTML = html;
  return adapter.capture(document, new URL(at));
}
function receipt(rows = row(), extra = '') {
  return `<main data-testid="order-details"><h1>Order details</h1><p>Order # W123456789</p>${rows}${extra}</main>`;
}
describe('Home Depot receipts', () => {
  it('extracts a completed order, Internet #, quantity, price and image', () => {
    const c = capture(receipt())!;
    expect(c.kind).toBe('order-detail');
    expect(c.orderId).toBe('W123456789');
    expect(c.products[0]).toMatchObject({
      productId: '204279858',
      title: 'DEWALT 20V Drill',
      quantity: 2,
      priceText: '$99.00',
      imageUrl: 'https://images.thdstatic.com/p.jpg',
    });
    expect(c.warnings).toEqual([]);
  });
  it('produces a capture the background accepts', () => {
    const c = validateCapture(capture(receipt(), url + '?session=private')!);
    expect(c.sourceUrl).toBe(url);
    expect(purchaseKey(c)).toBe('homedepot:homedepot.com:W123456789');
  });
  it('does not read thank-you pages', () =>
    expect(capture(receipt(), 'https://www.homedepot.com/mycheckout/thankyou')).toBeNull());
  it('does not mistake a product page for an order', () =>
    expect(capture(receipt(), 'https://www.homedepot.com/p/DEWALT/204279858')).toBeNull());
  it('captures cart quantities but labels them only as cart', () => {
    const c = capture(
      '<div data-testid="cart-items"><div data-testid="cart-item"><a href="/p/Drill/204279858">Drill</a><input name="quantity" value="3"></div></div>',
      'https://www.homedepot.com/mycart/home',
    )!;
    expect(c.kind).toBe('cart');
    expect(c.products[0].quantity).toBe(3);
    expect(c.orderId).toBeUndefined();
  });
  it('marks missing quantities for review', () => {
    const c = capture(receipt(row('204279858', '')))!;
    expect(c.products[0].quantity).toBeNull();
    expect(c.warnings.join(' ')).toContain('quantities');
  });
  it('excludes recommended rows and warns about duplicates', () => {
    const c = capture(
      receipt(row() + row(), `<div id="recommendations">${row('100000001')}</div>`),
    )!;
    expect(c.products).toHaveLength(1);
    expect(c.warnings.join(' ')).toContain('Repeated');
  });
  it('requires review for multiple order IDs', () => {
    const c = capture(receipt(row(), '<p>W987654321</p>'))!;
    expect(c.orderId).toBeUndefined();
    expect(c.warnings.join(' ')).toContain('Multiple');
  });
  it('falls back to product links in list items', () => {
    const c = capture(
      '<main data-testid="order-details"><ul><li><a href="/p/Drill/204279858">DEWALT 20V Drill</a> Qty 1</li></ul></main>',
      'https://www.homedepot.com/order/view/summary?orderId=W123456789',
    )!;
    expect(c.kind).toBe('order-detail');
    expect(c.orderId).toBe('W123456789');
    expect(c.products[0]).toMatchObject({ productId: '204279858', quantity: 1 });
  });
  it('rejects a product ID in another store format', () => {
    const product = {
      source: 'homedepot',
      marketplace: 'homedepot.com',
      productId: 'B012345678',
      url: '',
      title: 'Drill',
      quantity: 1,
    };
    expect(() => validateProduct(product)).toThrow();
    expect(validateProduct({ ...product, productId: '204279858' }).url).toBe(
      'https://www.homedepot.com/p/204279858',
    );
  });
});
describe('Home Depot quantities and order history', () => {
  it('reads the input inside a quantity stepper, not the wrapper', () => {
    const c = capture(
      '<div data-testid="cart-items"><div data-testid="cart-item"><a href="/p/Drill/204279858">Drill</a><div data-testid="item-quantity"><input aria-label="Quantity" value="5"></div></div></div>',
      'https://www.homedepot.com/mycart/home',
    )!;
    expect(c.products[0].quantity).toBe(5);
  });
  it('does not treat the order history list as one order', () => {
    const history = receipt(row() + row('100000001'), '<p>W987654321</p>');
    for (const at of [
      'https://www.homedepot.com/order/view/summary',
      'https://www.homedepot.com/myaccount/orders',
    ])
      expect(capture(history, at)).toBeNull();
  });
});
