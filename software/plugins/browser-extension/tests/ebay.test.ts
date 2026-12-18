// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { storeAdapter } from './store-adapter';
import { DEFAULT_SETTINGS, purchaseKey, validateCapture, type State } from '../src/domain';
import { recordReceipt } from '../src/receipts';
const adapter = storeAdapter('ebay');

describe('eBay catalog browsing', () => {
  it('reads a listing page with its item number and chosen variation', () => {
    document.body.innerHTML =
      '<h1 class="x-item-title__mainTitle"><span class="ux-textspans">Mechanical Pencils 12 Pack</span></h1>' +
      '<select class="x-msku__select-box"><option>- Select -</option><option selected>Blue</option></select>';
    const entries = adapter.browse(
      document,
      new URL('https://www.ebay.com/itm/mechanical-pencils/123456789012?var=55'),
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].product).toMatchObject({
      source: 'ebay',
      marketplace: 'ebay.com',
      productId: '123456789012',
      url: 'https://www.ebay.com/itm/123456789012',
      title: 'Mechanical Pencils 12 Pack',
      variant: 'Blue',
      quantity: null,
    });
  });
  it('reads new s-card search results, strips screen-reader text and bounds the list', () => {
    document.body.innerHTML =
      '<ul class="srp-results">' +
      Array.from(
        { length: 25 },
        (_, i) =>
          `<li class="s-card" data-listingid="${100000000000 + i}"><a href="https://www.ebay.com/itm/${100000000000 + i}"><div class="s-card__title"><span>Pencils ${i}</span><span>Opens in a new window or tab</span></div></a></li>`,
      ).join('') +
      '</ul>';
    const entries = adapter.browse(
      document,
      new URL('https://www.ebay.com/sch/i.html?_nkw=pencils'),
    );
    expect(entries).toHaveLength(20);
    expect(entries[0].product).toMatchObject({ productId: '100000000000', title: 'Pencils 0' });
  });
  it('reads older s-item results and skips the "Shop on eBay" placeholder', () => {
    document.body.innerHTML =
      '<ul><li class="s-item"><a class="s-item__link" href="https://www.ebay.com/itm/123456"><div class="s-item__title">Shop on eBay</div></a></li>' +
      '<li class="s-item"><a class="s-item__link" href="https://www.ebay.com/itm/223456789012?hash=x"><div class="s-item__title"><span>New Listing</span>Desk Stapler</div></a></li></ul>';
    const entries = adapter.browse(
      document,
      new URL('https://www.ebay.com/sch/i.html?_nkw=stapler'),
    );
    expect(entries.map((e) => e.product.productId)).toEqual(['223456789012']);
    expect(entries[0].product.title).toBe('Desk Stapler');
  });
  it('lists cart items for the sidebar', () => {
    document.body.innerHTML = cartPage();
    const entries = adapter.browse(document, new URL('https://cart.ebay.com/'));
    expect(entries.map((e) => e.product.productId)).toEqual(['123456789012', '223456789012']);
  });
  it('ignores lookalike domains', () => {
    document.body.innerHTML = '<h1 class="x-item-title__mainTitle"><span>Pencils</span></h1>';
    expect(
      adapter.browse(document, new URL('https://www.ebay.com.evil.test/itm/123456789012')),
    ).toEqual([]);
  });
});

const success = 'https://order.ebay.com/ord/show?orderId=12-34567-89012';
const line = (id = '123456789012', qty = '2', title = 'USB C Cable 6ft') =>
  `<div class="line"><a href="https://www.ebay.com/itm/${id}"><img src="https://i.ebayimg.com/images/g/abc/s-l140.jpg" alt=""></a><a href="https://www.ebay.com/itm/${id}">${title}</a><span>Quantity: ${qty}</span><span class="item-price">$12.99</span></div>`;
function receipt(lines = line(), extra = '') {
  return `<main><h1>Order details</h1><p>Order number: 12-34567-89012</p>${lines}${extra}</main>`;
}
function cartPage() {
  return `<main><div class="cart-line"><a href="https://www.ebay.com/itm/123456789012">USB C Cable 6ft</a><select name="quantity"><option>1</option><option selected>3</option></select></div><div class="cart-line"><a href="https://www.ebay.com/itm/223456789012">Desk Stapler Heavy</a></div></main>`;
}
function capture(html: string, at = success) {
  document.body.innerHTML = html;
  return adapter.capture(document, new URL(at));
}

describe('eBay receipts', () => {
  it('extracts a completed order, item number, quantity, price and image', () => {
    const c = capture(receipt())!;
    expect(c).toMatchObject({ source: 'ebay', kind: 'order-detail', orderId: '12-34567-89012' });
    expect(c.products).toHaveLength(1);
    expect(c.products[0]).toMatchObject({
      productId: '123456789012',
      title: 'USB C Cable 6ft',
      quantity: 2,
      priceText: '$12.99',
      imageUrl: 'https://i.ebayimg.com/images/g/abc/s-l140.jpg',
    });
    expect(c.warnings).toEqual([]);
  });
  it('keeps each quantity with its own line', () => {
    const c = capture(
      receipt(line('123456789012', '2') + line('223456789012', '5', 'Desk Stapler')),
    )!;
    expect(c.products.map((p) => [p.productId, p.quantity])).toEqual([
      ['123456789012', 2],
      ['223456789012', 5],
    ]);
  });
  it('does not infer a purchase on the checkout page', () =>
    expect(capture(receipt(), 'https://pay.ebay.com/rxo?action=view&sessionid=1')).toBeNull());
  it('does not read thank-you pages', () =>
    expect(capture(receipt(), 'https://pay.ebay.com/rxo?action=success&sessionid=1')).toBeNull());
  it('does not mistake a listing page for an order', () =>
    expect(capture(receipt(), 'https://www.ebay.com/itm/123456789012')).toBeNull());
  it('rejects lookalike domains', () =>
    expect(capture(receipt(), 'https://order.ebay.com.evil.example/ord/show')).toBeNull());
  it('excludes sponsored and recommended items', () => {
    const c = capture(
      receipt(line(), `<section class="sponsored-items">${line('999999999999')}</section>`),
    )!;
    expect(c.products.map((p) => p.productId)).toEqual(['123456789012']);
  });
  it('marks missing quantities for human review instead of assuming one', () => {
    const c = capture(receipt(line().replace('Quantity: 2', '')))!;
    expect(c.products[0].quantity).toBeNull();
    expect(c.warnings.join(' ')).toContain('quantities');
  });
  it('requires review when one checkout produced several seller orders', () => {
    const c = capture(receipt(line(), '<p>Order number: 98-76543-21098</p>'))!;
    expect(c.orderId).toBeUndefined();
    expect(c.warnings.join(' ')).toContain('Multiple');
  });
  it('reads the order number from the order details URL', () => {
    const c = capture(
      `<main>${line()}</main>`,
      'https://order.ebay.com/ord/show?orderId=12-34567-89012&purchaseOrderId=1',
    )!;
    expect(c.kind).toBe('order-detail');
    expect(c.orderId).toBe('12-34567-89012');
  });
  it('labels a cart as a cart, never as a receipt', () => {
    const c = capture(cartPage(), 'https://cart.ebay.com/')!;
    expect(c.kind).toBe('cart');
    expect(c.orderId).toBeUndefined();
    expect(c.products[0].quantity).toBe(3);
  });
});

describe('eBay receipts in the shared pipeline', () => {
  it('validates, keys and records an eBay receipt like any other store', () => {
    const c = validateCapture(capture(receipt(), success + '&private=1')!);
    expect(c.sourceUrl).toBe('https://order.ebay.com/ord/show');
    expect(c.products[0].url).toBe('https://www.ebay.com/itm/123456789012');
    expect(purchaseKey(c)).toBe('ebay:ebay.com:12-34567-89012');
    const state: State = { settings: { ...DEFAULT_SETTINGS }, purchases: {}, mappings: {} };
    const { purchase } = recordReceipt(state, c);
    expect(purchase.key).toBe('ebay:ebay.com:12-34567-89012');
    expect(purchase.status).toBe('review');
  });
  it('rejects an eBay capture that claims to be from Amazon', () => {
    const c = capture(receipt())!;
    expect(() => validateCapture({ ...c, source: 'amazon' })).toThrow();
  });
  it('drops images that are not hosted by eBay', () => {
    const c = capture(receipt().replace('https://i.ebayimg.com', 'https://evil.example'))!;
    expect(validateCapture(c).products[0].imageUrl).toBeUndefined();
  });
});
