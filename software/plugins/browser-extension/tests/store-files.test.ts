// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { adapterFor, useImportedAdapters } from '../src/adapters';
import { selectAll } from '../src/adapters/select';
import { checkImport, siteFor, storeFor, stores } from '../src/adapters/stores';
import { parseJsonc, parseStoreFile, type StoreFile } from '../src/adapters/store-file';
import { validateCapture, validateProduct } from '../src/domain';
import { recognizeItem } from '../src/recognition/item-page';

const TEMPLATE = readFileSync('public/store-template.jsonc', 'utf8');
/** A small imported store, as Teach this store would write it. */
const shop = (extra: Partial<StoreFile> = {}): StoreFile =>
  parseStoreFile(
    JSON.stringify({
      name: 'Tool Shop',
      hosts: ['www.toolshop.example', 'toolshop.example'],
      productId: {
        pattern: '\\d{5}',
        example: '12345',
        fromUrl: ['^/item/(\\d{5})$'],
        link: 'https://www.toolshop.example/item/{id}',
      },
      itemPage: { title: ["//h1[@class='name']"], price: ["//*[@data-role='price']"] },
      listings: { rows: ["//div[@data-role='card']"], title: ['.//h3'] },
      orders: {
        idPattern: 'T\\d{6}',
        example: 'T123456',
        detail: ['^/orders/T\\d{6}$'],
        idInText: 'Order\\s*#\\s*(T\\d{6})',
        rows: ["//li[@class='line']"],
        quantity: [".//span[@class='qty']"],
      },
      ...extra,
    }),
  );

describe('JSONC', () => {
  it('allows comments and trailing commas, but not inside strings', () => {
    const text = `// note
    { "a": "http://x/*y*/", /* note */ "b": ["[,]", 2,], }`;
    expect(parseJsonc(text)).toEqual({ a: 'http://x/*y*/', b: ['[,]', 2] });
  });
  it('names the line of a mistake', () => {
    expect(() => parseJsonc('{\n  "a": 1\n  "b": 2\n}')).toThrow(/line 3/);
  });
});

describe('store files', () => {
  it('explain mistakes by field', () => {
    expect(() => parseStoreFile('{"name": "X", "hosts": ["x.example"]}')).toThrow(/productId/);
    expect(() =>
      parseStoreFile(
        '{"name": "X", "hosts": ["*.com"], "productId": {"fromUrl": ["/p/(\\\\d+)"]}}',
      ),
    ).toThrow(/hosts\[0\]/);
    expect(() =>
      parseStoreFile('{"name": "X", "hosts": ["x.example"], "productId": {"fromUrl": ["(("]}}'),
    ).toThrow(/productId.fromUrl\[0\] is not a valid pattern/);
    expect(() => shop({ itemPage: { title: ['//h1['] } })).toThrow(/itemPage.title\[0\]/);
  });
  it('keep built-in only fields out of imported files', () => {
    expect(() => parseStoreFile(TEMPLATE.replace('{', '{ "id": "amazon",'))).toThrow(/built-in/);
  });
  it('the template is a working example', () => {
    const store = checkImport(parseStoreFile(TEMPLATE));
    expect(store.id).toBe('web_example_com');
    expect(store.productUrl('AB-12345')).toBe('https://www.example.com/products/AB-12345');
  });
});

describe('selectors', () => {
  it('accept XPath or CSS, and XPath inside an element stays inside it', () => {
    document.body.innerHTML =
      '<div id="a"><h3>One</h3></div><div id="b"><h3>Two</h3></div><p data-x="1">P</p>';
    const b = document.getElementById('b')!;
    expect(selectAll(document, '//h3').length).toBe(2);
    expect(selectAll(b, '//h3').map((h) => h.textContent)).toEqual(['Two']);
    expect(selectAll(b, './/h3').map((h) => h.textContent)).toEqual(['Two']);
    expect(selectAll(document, '[data-x="1"]')[0].textContent).toBe('P');
    expect(selectAll(document, '//p[')).toEqual([]);
  });
});

describe('imported stores', () => {
  afterEach(() => useImportedAdapters([]));
  it('are saved as the website, so their products stay valid without the file', () => {
    useImportedAdapters([shop()]);
    const store = siteFor('web_toolshop_example');
    expect(store.name).toBe('Tool Shop');
    expect(storeFor(new URL('https://toolshop.example/item/12345'))).toBe(store);
    const product = {
      source: store.id,
      marketplace: 'toolshop.example',
      productId: '12345',
      url: 'https://evil.example/',
      title: 'Drill',
      quantity: 1,
    };
    expect(validateProduct(product).url).toBe('https://www.toolshop.example/item/12345');
    useImportedAdapters([]);
    expect(validateProduct(product).url).toBe('https://toolshop.example/');
  });
  it('never allow IDs that are unsafe in OQM, whatever their pattern says', () => {
    const store = checkImport(shop({ productId: { fromUrl: ['/p/(.+)'], pattern: '.+' } }));
    expect(store.productIdPattern.test('a.b')).toBe(false);
    expect(store.productIdPattern.test('ab-1')).toBe(true);
  });
  it('cannot take over a built-in store, a local address or link elsewhere', () => {
    expect(() => checkImport(shop({ hosts: ['www.amazon.com'] }))).toThrow(/Amazon/);
    expect(() => checkImport(shop({ hosts: ['*.aliexpress.com'] }))).toThrow(/AliExpress/);
    expect(() => checkImport(shop({ hosts: ['nas.local'] }))).toThrow(/local/);
    expect(() =>
      checkImport(
        shop({ productId: { fromUrl: ['/p/(\\d+)'], link: 'https://evil.example/{id}' } }),
      ),
    ).toThrow(/productId.link/);
  });
  it('read the ID from the page when the address does not hold it', () => {
    useImportedAdapters([
      shop({
        productId: {
          pattern: '\\d{5}',
          example: '12345',
          onPage: ["//p[@id='item-number']"],
          pages: ['^/tool/[^/]+/?$'],
        } as StoreFile['productId'],
        listings: undefined,
        orders: undefined,
      }),
    ]);
    document.body.innerHTML =
      '<main><h1 class="name">Cordless Drill</h1><p id="item-number">Item # 12345</p></main>';
    const product = new URL('https://www.toolshop.example/tool/cordless-drill');
    expect(recognizeItem(document, product)?.product).toMatchObject({
      productId: '12345',
      title: 'Cordless Drill',
    });
    // Not a product page's address: nothing is read, even with the ID showing.
    expect(recognizeItem(document, new URL('https://www.toolshop.example/about/us'))).toBeNull();
  });
  it('read the ID from the page even when the address holds a number too', () => {
    useImportedAdapters([
      shop({
        productId: {
          pattern: '\\d{5}',
          example: '12345',
          fromUrl: ['^/item/(\\d{5})$'],
          onPage: ["//p[@id='item-number']"],
          pages: ['^/item/[^/]+/?$'],
        } as StoreFile['productId'],
      }),
    ]);
    document.body.innerHTML =
      '<main><h1 class="name">Cordless Drill</h1><p id="item-number">Item # 67890</p></main>';
    const item = recognizeItem(document, new URL('https://www.toolshop.example/item/12345'));
    expect(item?.product.productId).toBe('67890');
  });
  it('need product page addresses for an ID read from the page', () => {
    expect(() => shop({ productId: { onPage: ['#sku'] } as StoreFile['productId'] })).toThrow(
      /productId.pages/,
    );
  });
  it('read item pages, listings and receipts with XPath', () => {
    useImportedAdapters([shop()]);
    const adapter = adapterFor(new URL('https://www.toolshop.example/'))!;
    expect(stores.at(-1)?.id).toBe('web_toolshop_example');

    document.title = 'Shop';
    document.body.innerHTML =
      '<main><h1 class="name">Cordless Drill</h1><span data-role="price">$99.00</span></main>';
    const item = recognizeItem(document, new URL('https://www.toolshop.example/item/12345'));
    expect(item?.product).toMatchObject({ productId: '12345', title: 'Cordless Drill' });
    expect(item?.product.priceText).toContain('99');

    const card = (id: string, name: string) =>
      `<div data-role="card"><a href="/item/${id}"><img alt=""></a><h3>${name}</h3></div>`;
    document.body.innerHTML = card('11111', 'Saw') + card('22222', 'Hammer');
    const listed = adapter.browse(document, new URL('https://www.toolshop.example/search?q=x'));
    expect(listed.map((e) => [e.product.productId, e.product.title])).toEqual([
      ['11111', 'Saw'],
      ['22222', 'Hammer'],
    ]);

    document.body.innerHTML =
      '<main><h1>Order details</h1><p>Order # T123456</p><ul>' +
      '<li class="line"><a href="/item/11111">Saw blade 10in</a><span class="qty">3</span></li>' +
      '</ul></main>';
    const capture = adapter.capture(
      document,
      new URL('https://www.toolshop.example/orders/T123456'),
    )!;
    expect(capture).toMatchObject({ kind: 'order-detail', orderId: 'T123456', warnings: [] });
    expect(capture.products[0]).toMatchObject({ productId: '11111', quantity: 3 });
    expect(validateCapture(capture).orderId).toBe('T123456');
  });
});
