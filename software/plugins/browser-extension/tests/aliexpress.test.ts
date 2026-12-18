// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { adapterFor, siteFor } from '../src/adapters';
import { storeAdapter } from './store-adapter';
import { productKey, validateProduct } from '../src/domain';
import { newItemPayload } from '../src/oqm/sync';

const adapter = storeAdapter('aliexpress');
const page = 'https://es.aliexpress.com/item/1005001234567890.html?spm=a2g0o.home';
const browse = (html: string, at = page) => {
  document.head.innerHTML = '';
  document.title = '';
  document.body.innerHTML = html;
  return adapter.browse(document, new URL(at));
};

describe('AliExpress site detection', () => {
  it('routes regional storefronts to the AliExpress adapter and leaves Amazon alone', () => {
    expect(adapterFor(new URL(page))?.id).toBe('aliexpress');
    expect(adapterFor(new URL('https://www.aliexpress.com/item/1.html'))?.id).toBe('aliexpress');
    expect(adapterFor(new URL('https://www.aliexpress.us/item/1.html'))?.id).toBe('aliexpress');
    expect(adapterFor(new URL('https://www.amazon.com/dp/B012345678'))?.id).toBe('amazon');
    expect(adapterFor(new URL('https://example.com/item/1005001234567890.html'))).toBeUndefined();
    expect(adapterFor(new URL('https://aliexpress.com.evil.test/item/1.html'))).toBeUndefined();
    expect(adapterFor(new URL('http://es.aliexpress.com/item/1.html'))).toBeUndefined();
  });
});

describe('AliExpress product browsing', () => {
  it('reads the product ID from the URL and the rendered title', () => {
    const entries = browse(
      '<div class="title"><h1 data-pl="product-title">USB C Cable 2m</h1></div>',
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].product).toEqual({
      source: 'aliexpress',
      marketplace: 'aliexpress.com',
      productId: '1005001234567890',
      url: 'https://www.aliexpress.com/item/1005001234567890.html',
      title: 'USB C Cable 2m',
      quantity: null,
      priceText: undefined,
    });
  });
  it('uses inline runParams data when nothing else names the product', () => {
    const entries = browse(
      '<script>window.runParams = {"data":{"actionModule":{"productId":1005001234567890},"titleModule":{"subject":"Cable \\"Pro\\""}}};</script>',
    );
    expect(entries[0].product.title).toBe('Cable "Pro"');
  });
  it('ignores runParams that describe a different product', () => {
    const entries = browse(
      '<script>window.runParams = {"productId":1005009999999999,"subject":"Old"};</script><h1>Current</h1>',
    );
    expect(entries[0].product.title).toBe('Current');
  });
  it('falls back to meta data and strips the store suffix', () => {
    document.body.innerHTML = '';
    document.head.innerHTML =
      '<meta property="og:url" content="https://www.aliexpress.com/item/1005001234567890.html"><meta property="og:title" content="Pencils 12 pack - AliExpress 13"><meta property="product:price:amount" content="3.50"><meta property="product:price:currency" content="EUR">';
    const [entry] = adapter.browse(document, new URL(page));
    expect(entry.product.title).toBe('Pencils 12 pack');
    expect(entry.product.priceText).toBe('3.50 EUR');
  });
  it('ignores stale meta data from a previously viewed product', () => {
    document.body.innerHTML = '';
    document.head.innerHTML =
      '<meta property="og:url" content="https://www.aliexpress.com/item/1005009999999999.html"><meta property="og:title" content="Old product - AliExpress">';
    document.title = 'AliExpress';
    expect(adapter.browse(document, new URL(page))).toEqual([]);
  });
  it('reports nothing until a title has rendered, and nothing off product pages', () => {
    expect(browse('<div id="root"></div>')).toEqual([]);
    expect(browse('<h1>Deals</h1>', 'https://es.aliexpress.com/')).toEqual([]);
    expect(browse('<h1>Search</h1>', 'https://es.aliexpress.com/w/wholesale-cable.html')).toEqual(
      [],
    );
  });
  it('extracts the product ID from every known product URL shape', () => {
    const cases = [
      'https://www.aliexpress.com/item/1005001234567890.html',
      'https://aliexpress.com/item/1005001234567890.html',
      'https://es.aliexpress.com/item/1005001234567890.html?spm=x&gatewayAdapt=glo2esp',
      'https://www.aliexpress.us/item/1005001234567890.html',
      'https://m.aliexpress.com/item/1005001234567890.html',
      'https://es.aliexpress.com/item/1005001234567890',
      'https://es.aliexpress.com/i/1005001234567890.html',
      'https://es.aliexpress.com/item/cable/1005001234567890.html',
      'https://es.aliexpress.com/store/product/cable/123_1005001234567890.html',
    ];
    for (const at of cases) {
      const [entry] = browse('<h1>Cable</h1>', at);
      // Every storefront stores the same canonical link.
      expect(entry?.product, at).toMatchObject({
        productId: '1005001234567890',
        url: 'https://www.aliexpress.com/item/1005001234567890.html',
      });
    }
  });
  it('falls back to the canonical link when the URL has no product ID', () => {
    const entries = browse(
      '<link rel="canonical" href="https://www.aliexpress.com/item/1005001234567890.html"><h1>Cable</h1>',
      'https://es.aliexpress.com/ssr/300000512/item-detail',
    );
    expect(entries[0].product.productId).toBe('1005001234567890');
  });
  it('uses document.title as the last resort', () => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    document.title = 'Cable USB C - AliExpress 7';
    expect(adapter.browse(document, new URL(page))[0].product.title).toBe('Cable USB C');
  });
  const bundle =
    'https://www.aliexpress.com/ssr/300000512/BundleDeals2?disableNav=YES&pha_manifest=ssr&_immersiveMode=true&productIds=1005010621409085';
  it('lists the bundle product named in productIds, titled from its card', () => {
    const entries = browse(
      '<h1>Bundle deals</h1>' +
        '<div class="card"><a href="//www.aliexpress.com/item/1005010621409085.html"><img alt="Desk lamp"><div class="product-title">LED desk lamp</div><span>US $9.99</span></a></div>' +
        '<div><a href="https://www.aliexpress.com/item/1005000000000001.html?spm=x" title="USB cable">x</a></div>' +
        '<a href="https://www.aliexpress.com/item/1005010621409085.html">duplicate</a>',
      bundle,
    );
    expect(entries.map((e) => [e.product.productId, e.product.title])).toEqual([
      ['1005010621409085', 'LED desk lamp'],
      ['1005000000000001', 'USB cable'],
    ]);
    expect(entries[0].product.url).toBe('https://www.aliexpress.com/item/1005010621409085.html');
  });
  it('keeps the productIds product checkable before its card renders', () => {
    const [entry, ...rest] = browse('<div id="root"></div>', bundle);
    expect(rest).toEqual([]);
    expect(entry.product).toMatchObject({
      productId: '1005010621409085',
      title: 'AliExpress product 1005010621409085',
    });
  });
  it('does not mistake a bundle page for the product in its canonical link', () => {
    const entries = browse(
      '<link rel="canonical" href="https://www.aliexpress.com/item/1005000000000009.html"><h1>Bundle deals</h1>',
      bundle,
    );
    expect(entries.map((e) => e.product.productId)).toEqual(['1005010621409085']);
  });
  it('lists at most 20 products from search-style pages and ignores other sites', () => {
    const links = Array.from(
      { length: 25 },
      (_, i) => `<a href="/item/10050000000000${String(i).padStart(2, '0')}.html">Item ${i}</a>`,
    ).join('');
    expect(browse(links, 'https://es.aliexpress.com/w/wholesale-cable.html')).toHaveLength(20);
    expect(
      browse('<a href="https://evil.test/item/1005000000000001.html">Bad</a>', bundle).map(
        (e) => e.product.productId,
      ),
    ).toEqual(['1005010621409085']);
  });
  it('lists home-page cards, including deal links and image-only cards', () => {
    const entries = browse(
      '<a href="//www.aliexpress.com/ssr/300000512/BundleDeals2?productIds=1005000000000003,1005000000000004"><img src="a.jpg"><span>US $3.99</span><span>-50%</span></a>' +
        '<div class="card"><a href="https://www.aliexpress.com/item/1005000000000002.html?pdp_ext_f=x"><div class="title--x">Phone case</div></a></div>' +
        '<a href="https://www.aliexpress.com/p/calp-plus/index.html">Category</a>',
      'https://www.aliexpress.com/',
    );
    expect(entries.map((e) => [e.product.productId, e.product.title])).toEqual([
      ['1005000000000002', 'Phone case'],
      ['1005000000000003', 'AliExpress product 1005000000000003'],
      ['1005000000000004', 'AliExpress product 1005000000000004'],
    ]);
    expect(entries[0].product.url).toBe('https://www.aliexpress.com/item/1005000000000002.html');
  });
  it('is stable across repeated scans', () => {
    const html = '<h1 data-pl="product-title">Cable</h1>';
    expect(browse(html)).toHaveLength(1);
    expect(adapter.browse(document, new URL(page))[0].product).toEqual(browse(html)[0].product);
  });
  it('never imports purchases', () => {
    browse('<h1 data-pl="product-title">Cable</h1>');
    expect(adapter.capture(document, new URL(page))).toBeNull();
  });
  it('reads cart quantities, skipping the selection checkboxes', () => {
    const cart = 'https://www.aliexpress.com/p/shoppingcart/index.html';
    browse(
      `<div class="line"><input type="checkbox" checked>
         <a href="/item/1005000000000001.html">USB cable</a><input type="text" value="3"></div>
       <div class="line"><input type="checkbox">
         <a href="/item/1005000000000002.html">Charger</a><input type="number" value="1"></div>`,
      cart,
    );
    const capture = adapter.capture(document, new URL(cart));
    expect(capture?.kind).toBe('cart');
    expect(capture?.products.map((p) => [p.productId, p.quantity])).toEqual([
      ['1005000000000001', 3],
      ['1005000000000002', 1],
    ]);
  });
  it('logs nothing to the store tab unless debugging is switched on', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      browse('<h1 data-pl="product-title">Cable</h1>');
      browse('<a href="/item/1005000000000001.html">Cable</a>', 'https://www.aliexpress.com/');
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
  it('stops reading links once 20 named cards are found, but still names listed products', () => {
    const named = Array.from(
      { length: 25 },
      (_, i) => `<a href="/item/10050000000000${String(i).padStart(2, '0')}.html">Item ${i}</a>`,
    ).join('');
    const entries = browse(
      named + '<a href="/item/1005010621409085.html">Listed lamp</a>',
      'https://www.aliexpress.com/ssr/300000512/BundleDeals2?productIds=1005010621409085',
    );
    expect(entries).toHaveLength(20);
    expect(entries[0].product).toMatchObject({
      productId: '1005010621409085',
      title: 'Listed lamp',
    });
  });
});

describe('AliExpress products in the OQM workflow', () => {
  const product = validateProduct({
    source: 'aliexpress',
    marketplace: 'aliexpress.com',
    productId: '1005001234567890',
    url: 'https://evil.test/',
    title: ' Cable ',
    quantity: null,
  });
  it('validates and canonicalizes the product', () => {
    expect(product.url).toBe('https://www.aliexpress.com/item/1005001234567890.html');
    expect(
      validateProduct({
        ...product,
        url: 'https://es.aliexpress.com/item/1005001234567890.html?x=1',
      }).url,
    ).toBe('https://www.aliexpress.com/item/1005001234567890.html');
    expect(product.title).toBe('Cable');
    expect(() => validateProduct({ ...product, productId: 'B012345678' })).toThrow();
    expect(() => validateProduct({ ...product, marketplace: 'amazon.com' })).toThrow();
  });
  it('uses a separate key and label from Amazon ASINs', () => {
    expect(productKey(product)).toBe('aliexpress:aliexpress.com:1005001234567890');
    expect(siteFor(product.source).productIdLabel).toBe('product ID');
    expect(newItemPayload(product, 'Cable')).toMatchObject({
      keywords: ['AliExpress'],
      identifiers: [{ type: 'GENERIC', label: 'AliExpress product ID', value: '1005001234567890' }],
      attributes: {},
      associatedLinks: [{ label: 'AliExpress 1005001234567890', link: product.url }],
    });
  });
});

describe('AliExpress orders', () => {
  it('reads an order details page by its product links', () => {
    document.body.innerHTML =
      '<main><p>Order ID: 8123456789012345</p><div><div><a href="/item/1005001234567890.html"><img alt=""></a></div>' +
      '<div><a href="/item/1005001234567890.html">Ballpoint Pens</a></div><div>Qty: 2</div></div></main>';
    const c = storeAdapter('aliexpress').capture(
      document,
      new URL('https://www.aliexpress.com/p/order/detail.html?orderId=8123456789012345'),
    )!;
    expect(c).toMatchObject({ kind: 'order-detail', orderId: '8123456789012345' });
    expect(c.products).toHaveLength(1);
    expect(c.products[0]).toMatchObject({ productId: '1005001234567890', quantity: 2 });
  });
});
