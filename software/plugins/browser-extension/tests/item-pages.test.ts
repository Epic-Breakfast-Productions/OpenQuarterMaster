// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Product } from '../src/domain';
import { namesItem, recognizeItem } from '../src/recognition/item-page';

/** Reads a page as the content script would, and returns the product it found. */
function read(html: string, href: string): Product | null {
  document.documentElement.innerHTML = html;
  return recognizeItem(document, new URL(href))?.product ?? null;
}
const page = (name: string) => readFileSync(`tests/item-pages/${name}.html`, 'utf8');

/**
 * Real pages, shrunk with scripts/trim-fixture.mjs. To cover a site: save its page, trim it, and
 * add a row here. `expected` lists the fields that matter; null means no product.
 */
const PAGES: { name: string; url: string; expected: Partial<Product> | null }[] = [
  {
    name: 'amazon',
    url: 'https://www.amazon.com/DEWALT-Performance-Batteries-Contractor-DCD771C2/dp/B00ET5VMTU/ref=sr_1_1',
    expected: {
      source: 'amazon',
      productId: 'B00ET5VMTU',
      title: 'DEWALT 20V Max XR Drill Driver, Battery and Charger (DCD771C2)',
      // Not the struck-through $119.00 list price nearby.
      priceText: '$99.99',
      url: 'https://www.amazon.com/dp/B00ET5VMTU',
    },
  },
  {
    name: 'aliexpress',
    url: 'https://www.aliexpress.us/item/3256812556797575.html',
    expected: {
      source: 'aliexpress',
      productId: '3256812556797575',
      // The page says "2026 New Lithium…", and its first h1 is just "Aliexpress".
      title:
        'Lithium Battery-Powered Screwdriver, Electric Screwdriver, Electric Hand Drill, Electric Impact Drill, Combo Set, Home DIY Kit',
      priceText: '$7.28',
      url: 'https://www.aliexpress.com/item/3256812556797575.html',
    },
  },
  {
    name: 'walmart',
    url: 'https://www.walmart.com/ip/Acer-Chromebook-315-15-6-inch-Laptop-Intel-Processor-N4500-4GB-RAM-64GB-eMMC-Moonstone-Purple/5113175776',
    expected: { source: 'walmart', productId: '5113175776', priceText: '$239.54' },
  },
  {
    name: 'adafruit',
    url: 'https://www.adafruit.com/product/50',
    expected: {
      source: 'web_adafruit_com',
      marketplace: 'adafruit.com',
      productId: '50',
      title: 'Adafruit METRO 328 Fully Assembled - Arduino IDE compatible',
      priceText: '$17.50',
    },
  },
  {
    name: 'sparkfun',
    url: 'https://www.sparkfun.com/sparkfun-redboard-qwiic.html',
    expected: { productId: 'DEV-15123', title: 'SparkFun RedBoard Qwiic', priceText: '$21.95' },
  },
  {
    name: 'allbirds',
    url: 'https://www.allbirds.com/products/mens-tree-runners',
    expected: { productId: 'MENS_TREE_RUNNERS', title: "Men's Tree Runner", priceText: '$100' },
  },
  {
    name: 'kylie',
    url: 'https://kyliecosmetics.com/products/matte-lip-kit',
    expected: { productId: 'matte-lip-kit', title: 'Matte Lip Kit' },
  },
  {
    // Every size of the color in the URL shares its path, so no one size is claimed.
    name: 'nike',
    url: 'https://www.nike.com/t/air-force-1-07-mens-shoes-DZejrQoC/CW2288-111',
    expected: {
      productId: 'DZejrQoC',
      title: "Nike Air Force 1 '07 Men's Shoes",
      variant: undefined,
    },
  },
  {
    name: 'ifixit',
    url: 'https://www.ifixit.com/products/pro-tech-toolkit',
    expected: { productId: '145307', priceText: '$79.95' },
  },
  {
    name: 'pimoroni',
    url: 'https://shop.pimoroni.com/en-us/products/raspberry-pi-5',
    expected: { source: 'web_shop_pimoroni_com', productId: 'SC2162', title: 'Raspberry Pi 5' },
  },
  {
    name: 'digikey',
    url: 'https://www.digikey.com/en/products/detail/stmicroelectronics/STM32F103C8T6/1646338',
    expected: { productId: '497-6063-ND', title: 'STM32F103C8T6' },
  },
  {
    name: 'harborfreight',
    url: 'https://www.harborfreight.com/universal-hydraulic-brake-flaring-tool-kit-58737.html',
    expected: { productId: '58737', title: 'Universal Hydraulic Brake Flaring Tool Kit' },
  },
  {
    name: 'officedepot',
    url: 'https://www.officedepot.com/a/products/196517/Boise-X-9-Multi-Use-Printer/',
    expected: { productId: '196517', priceText: '$48.99' },
  },
  {
    name: 'barnes',
    url: 'https://www.barnesandnoble.com/w/markets-of-new-england-christine-chitnis/1100005892',
    expected: { productId: '1100005892', title: 'Markets of New England' },
  },
  {
    // This product has a part number but no SKU.
    name: 'bigcommerce',
    url: 'https://cornerstone-light-demo.mybigcommerce.com/all/smith-journal-13/',
    expected: { productId: '1212156', title: 'Smith Journal 13' },
  },
  {
    // No product data; a profile says where the ID is.
    name: 'uline',
    url: 'https://www.uline.com/Product/Detail/S-4122/Corrugated-Boxes-200-Test/',
    expected: { productId: 'S-4122', title: '12 x 12 x 6" Corrugated Boxes' },
  },
  { name: 'target-404', url: 'https://www.target.com/p/-/A-54191097', expected: null },
  { name: 'lowes-denied', url: 'https://www.lowes.com/pd/Kobalt-Drill/5013207487', expected: null },
  // Has product data, but it is a results page.
  { name: 'zappos-search', url: 'https://www.zappos.com/search?term=boots', expected: null },
  {
    name: 'ikea-category',
    url: 'https://www.ikea.com/us/en/cat/billy-bookcases-58288/',
    expected: null,
  },
  {
    name: 'aliexpress-search',
    url: 'https://www.aliexpress.com/w/wholesale-cordless-drill.html',
    expected: null,
  },
];

describe.each(PAGES)('$name', ({ name, url, expected }) => {
  it(expected ? 'reads the product' : 'is not an item page', () => {
    const product = read(page(name), url);
    if (expected) expect(product).toMatchObject(expected);
    else expect(product).toBeNull();
  });
});

describe('item pages of the supported stores', () => {
  it('prefers the ASIN field over the URL, which lags behind a variation change', () => {
    const product = read(
      '<h1 id="title"><span id="productTitle">Pencils</span></h1><input id="ASIN" value="B000000002"><div id="variation_color_name"><span class="selection">Red</span></div>',
      'https://www.amazon.com/dp/B000000001',
    );
    expect(product).toMatchObject({ productId: 'B000000002', variant: 'Red' });
  });
  it('takes the title element, not the first h1', () => {
    const product = read(
      '<h1>Product summary presents key product information</h1><h1 id="title"><span id="productTitle">Pencils</span></h1>',
      'https://www.amazon.com/gp/product/B000000001',
    );
    expect(product?.title).toBe('Pencils');
  });
  it('reads eBay listings without badge text, with selected options as the variant', () => {
    const product = read(
      '<h1 class="x-item-title__mainTitle">New Listing Drill Opens in a new window or tab</h1><select class="x-msku__select-box"><option>- Select -</option></select><select class="x-msku__select-box"><option selected>Red</option></select>',
      'https://www.ebay.com/itm/Drill/123456789012',
    );
    expect(product).toMatchObject({ productId: '123456789012', title: 'Drill', variant: 'Red' });
  });
  it.each([
    ['homedepot', 'https://www.homedepot.com/p/DEWALT-Drill/204279858', '204279858'],
    ['lowes', 'https://www.lowes.com/pd/Kobalt-Drill/5013207487', '5013207487'],
    ['target', 'https://www.target.com/p/cordless-drill/-/A-12345678', '12345678'],
    ['walmart', 'https://www.walmart.com/ip/Drill/123456789', '123456789'],
    ['temu', 'https://www.temu.com/cordless-drill-g-601099512345678.html', '601099512345678'],
    ['temu', 'https://www.temu.com/goods.html?goods_id=601099512345678', '601099512345678'],
    [
      'aliexpress',
      'https://es.aliexpress.com/item/some-slug/1005001234567890.html',
      '1005001234567890',
    ],
    [
      'aliexpress',
      'https://www.aliexpress.com/store/product/x/123_1005001234567890.html',
      '1005001234567890',
    ],
  ])('%s: %s', (source, url, productId) => {
    expect(read('<h1>Cordless Drill</h1>', url)).toMatchObject({ source, productId });
  });
  it('removes the zero-width characters Temu pads its text with', () => {
    const hidden = String.fromCodePoint(0x200b);
    const product = read(
      `<h1>${hidden}Cordless${hidden} Drill${hidden.repeat(5)}</h1>`,
      'https://www.temu.com/drill-g-601099512345678.html',
    );
    expect(product?.title).toBe('Cordless Drill');
  });
  it('keeps AliExpress waiting until a title has rendered', () => {
    const url = 'https://www.aliexpress.com/item/1005001234567890.html';
    document.documentElement.innerHTML =
      '<head><title>AliExpress</title></head><h1>Aliexpress</h1>';
    expect(recognizeItem(document, new URL(url))).toBeNull();
    expect(namesItem(document, new URL(url))).toBe(true);
  });
  it('ignores an og:title left over from the previous product', () => {
    const product = read(
      '<head><meta property="og:url" content="https://www.aliexpress.com/item/1005000000000001.html"><meta property="og:title" content="Old product"><title>New product - AliExpress 7</title></head>',
      'https://www.aliexpress.com/item/1005000000000002.html',
    );
    expect(product?.title).toBe('New product');
  });
  it('finds AliExpress IDs in page links, except on pages listing several products', () => {
    const links =
      '<head><link rel="canonical" href="https://www.aliexpress.com/item/1005000000000001.html"></head><h1>Lamp</h1>';
    expect(read(links, 'https://www.aliexpress.com/x/view.html')?.productId).toBe(
      '1005000000000001',
    );
    expect(
      read(links, 'https://www.aliexpress.com/ssr/1/BundleDeals2?productIds=1005000000000002'),
    ).toBeNull();
  });
  it('reads a name from AliExpress script data only when the script names this product', () => {
    const script = (id: string) =>
      `<script>window.runParams={"productId":"${id}","subject":"Script lamp"}</script>`;
    const url = 'https://www.aliexpress.com/item/1005000000000001.html';
    expect(read(`${script('1005000000000001')}`, url)?.title).toBe('Script lamp');
    expect(read(`${script('1005000000000009')}`, url)).toBeNull();
  });
  it('keeps images only from the store’s own hosts', () => {
    const html = (host: string) =>
      `<h1 id="title"><span id="productTitle">Pencils</span></h1><img id="landingImage" src="https://${host}/a.jpg">`;
    const url = 'https://www.amazon.com/dp/B000000001';
    expect(read(html('m.media-amazon.com'), url)?.imageUrl).toContain('media-amazon');
    expect(read(html('evil.example'), url)?.imageUrl).toBeUndefined();
  });
  it('rejects lookalike hosts', () => {
    expect(read('<h1>Drill</h1>', 'http://www.walmart.com/ip/Drill/123456789')).toBeNull();
    const evil = read('<h1>Drill</h1>', 'https://www.walmart.com.evil.test/ip/Drill/123456789');
    expect(evil?.source ?? '').not.toBe('walmart');
  });
});

describe('error pages', () => {
  const product = 'https://www.lowes.com/pd/Kobalt-Drill/5013207487';
  it.each(['Access Denied', 'Error Page | eBay', 'Robot or human?', 'Page Not Found - Lowe’s'])(
    'rejects the page title "%s"',
    (title) => {
      expect(
        read(`<head><title>${title}</title></head><h1>Cordless Drill</h1>`, product),
      ).toBeNull();
    },
  );
  it('counts a real product page that shows an error message', () => {
    const html =
      '<head><title>Cordless Drill - Lowe’s</title></head><h1>Cordless Drill</h1><p>Something went wrong loading reviews.</p><p>Item not available for delivery.</p><h1>Something went wrong</h1>';
    expect(read(html, product)?.title).toBe('Cordless Drill');
  });
  it('counts a product actually named like an error', () => {
    const data = { '@type': 'Product', name: 'Not Found', sku: 'BOOK-1' };
    const html = `<script type="application/ld+json">${JSON.stringify(data)}</script><h1>Not Found</h1>`;
    expect(read(html, 'https://books.example/w/not-found')?.title).toBe('Not Found');
  });
  it('rejects a failed page load, whatever the page says', () => {
    document.documentElement.innerHTML = '<h1>Cordless Drill</h1>';
    const performance = window.performance as unknown as { getEntriesByType: unknown };
    const original = performance.getEntriesByType;
    performance.getEntriesByType = () => [{ name: product, responseStatus: 404 }];
    expect(recognizeItem(document, new URL(product))).toBeNull();
    performance.getEntriesByType = () => [{ name: 'https://other.example/', responseStatus: 404 }];
    expect(recognizeItem(document, new URL(product))).not.toBeNull();
    performance.getEntriesByType = original;
  });
});

describe('other websites', () => {
  const data = (fields: object) =>
    `<script type="application/ld+json">${JSON.stringify({ '@type': 'Product', ...fields })}</script>`;
  const url = 'https://shop.example/products/blue-hat';
  it('uses the variant the URL picks, and keeps it as the variant name', () => {
    const group = data({
      '@type': 'ProductGroup',
      name: 'Hat',
      productGroupID: 'HAT',
      hasVariant: [
        {
          name: 'Hat - Red',
          sku: 'HAT-R',
          url: `${url}?variant=1`,
          offers: { price: 9, priceCurrency: 'USD' },
        },
        {
          name: 'Hat - Blue',
          sku: 'HAT-B',
          url: `${url}?variant=2`,
          offers: { price: 12, priceCurrency: 'USD' },
        },
      ],
    });
    expect(read(`${group}<h1>Hat</h1>`, `${url}?variant=2`)).toMatchObject({
      productId: 'HAT-B',
      variant: 'Hat - Blue',
      priceText: '$12',
    });
    expect(read(`${group}<h1>Hat</h1>`, url)).toMatchObject({
      productId: 'HAT',
      priceText: '$9',
    });
  });
  it('ignores product data that does not match the page', () => {
    const stale = data({
      name: 'Previous product',
      sku: 'OLD',
      url: 'https://shop.example/products/old',
    });
    expect(read(`${stale}<h1>Something else entirely</h1>`, url)).toBeNull();
  });
  it('is unsure, and reads nothing, when several different products match', () => {
    const two = data({ name: 'Blue Hat', sku: 'A' }) + data({ name: 'Green Scarf', sku: 'B' });
    expect(read(`${two}<h1>Blue Hat</h1><h1>Green Scarf</h1>`, url)).toBeNull();
  });
  it('turns SKUs into IDs that are safe in OQM attribute names', () => {
    expect(read(`${data({ name: 'Hat', sku: 'A.B/C 1' })}<h1>Hat</h1>`, url)?.productId).toBe(
      'A-B-C-1',
    );
  });
  it('reads microdata', () => {
    const html =
      '<div itemscope itemtype="https://schema.org/Product"><h1 itemprop="name">Hat</h1><meta itemprop="sku" content="HAT-1"><meta itemprop="price" content="12.5"><meta itemprop="priceCurrency" content="EUR"></div>';
    expect(read(html, url)).toMatchObject({
      productId: 'HAT-1',
      title: 'Hat',
      priceText: '€12,50',
    });
  });
  it('accepts Open Graph only with a heading and something to buy', () => {
    const head = (type: string) =>
      `<head><meta property="og:type" content="${type}"></head><h1>Blue Hat</h1>`;
    expect(read(head('product'), url)).toBeNull();
    const buy = '<button>Add to cart</button>';
    expect(read(`${head('product')}${buy}`, url)?.title).toBe('Blue Hat');
    expect(read(`${head('product.group')}${buy}`, url)).toBeNull();
  });
  it('accepts a page with no markup only if it has one thing to buy', () => {
    const page = (buttons: number) =>
      `<h1>Blue Hat</h1><span class="price">$12.00</span>${'<button>Add to cart</button>'.repeat(buttons)}`;
    expect(read(page(1), url)).toMatchObject({ productId: 'products-blue-hat', title: 'Blue Hat' });
    expect(read(page(2), url)).toBeNull();
  });
  it('never treats carts, searches or plain pages as items', () => {
    const html = `<h1>Your cart</h1><span class="price">$12.00</span><button>Add to cart</button>`;
    expect(read(html, 'https://shop.example/cart')).toBeNull();
    expect(read(html, 'https://shop.example/en-us/search')).toBeNull();
    expect(read('<h1>About us</h1><p>We sell hats.</p>', 'https://shop.example/about')).toBeNull();
  });
  it('never reads local addresses', () => {
    const html = `${data({ name: 'Hat', sku: 'A' })}<h1>Hat</h1>`;
    for (const local of ['https://localhost/p/1', 'https://10.1.6.27/p/1', 'https://nas.local/p/1'])
      expect(read(html, local)).toBeNull();
  });
});

describe('product overlays', () => {
  const search = 'https://www.aliexpress.com/w/wholesale-drill.html';
  const cards =
    '<a href="/item/1005000000000001.html"><h3>Card one</h3></a><a href="/item/1005000000000002.html"><h3>Card two</h3></a>';
  /** jsdom has no layout, so an open overlay's position is set by hand. */
  function open(el: Element, position = 'fixed') {
    (el as HTMLElement).style.position = position;
    el.getBoundingClientRect = () =>
      ({ left: 100, right: 900, top: 50, bottom: 700, width: 800, height: 650 }) as DOMRect;
  }
  function withOverlay(inner: string, attributes = 'class="x-modal"', href = search) {
    document.body.innerHTML = `${cards}<div id="o" ${attributes}>${inner}</div>`;
    open(document.getElementById('o')!);
    return recognizeItem(document, new URL(href))?.product ?? null;
  }
  const details =
    '<h1 data-pl="product-title">Overlay drill - AliExpress 12</h1><span class="price-default--current">$9.50</span><a href="/item/1005000000000003.html">View details</a>';

  it('reads the overlay and not the search results behind it', () => {
    expect(withOverlay(details)).toMatchObject({
      productId: '1005000000000003',
      title: 'Overlay drill',
      priceText: '$9.50',
    });
  });
  it('recognizes AliExpress’s own product view on a search page', () => {
    document.body.innerHTML = `${cards}<div class="pdp-page-wrap">${details}</div>`;
    document.querySelector('.pdp-page-wrap')!.getBoundingClientRect = () =>
      ({ width: 800, height: 600 }) as DOMRect;
    expect(recognizeItem(document, new URL(search))?.product.productId).toBe('1005000000000003');
  });
  it('ignores page-level data, which describes the page behind', () => {
    document.head.innerHTML =
      '<meta property="og:title" content="Behind"><link rel="canonical" href="/item/1005000000000009.html">';
    expect(withOverlay(details)?.productId).toBe('1005000000000003');
    document.head.innerHTML = '';
  });
  it('shows nothing, not the cards behind, when the overlay names no single product', () => {
    const recommended =
      '<h1>Overlay drill</h1><span class="price">$9.50</span><a href="/item/1005000000000004.html">A</a><a href="/item/1005000000000005.html">B</a>';
    expect(withOverlay(recommended)).toBeNull();
    expect(namesItem(document, new URL(search))).toBe(true);
  });
  it('uses the title’s own link when the overlay also has recommendations', () => {
    const html =
      '<a href="/item/1005000000000006.html"><h2 class="title">Linked drill</h2></a><span class="price">$9.50</span><a href="/item/1005000000000007.html">Other</a>';
    expect(withOverlay(html)?.productId).toBe('1005000000000006');
  });
  it('uses the URL when it names the overlay’s product', () => {
    const html = '<h1>Overlay drill</h1><span class="price">$9.50</span>';
    const href = 'https://www.aliexpress.com/item/1005000000000008.html';
    expect(withOverlay(html, 'role="dialog"', href)?.productId).toBe('1005000000000008');
  });
  it('ignores cookie banners and age checks', () => {
    const banner = '<h2>We value your privacy</h2><button>Accept</button>';
    expect(withOverlay(banner, 'class="cookie-modal"')).toBeNull();
    expect(namesItem(document, new URL(search))).toBe(false);
    expect(
      withOverlay('<h2>Confirm your age</h2><a href="/help">Why?</a>', 'role="dialog"'),
    ).toBeNull();
  });
  it('ignores product cards whose class names only sound like overlays', () => {
    document.body.innerHTML = `<div id="card" class="us--modalContext">${details}</div>`;
    const card = document.getElementById('card')!;
    // In flow with the page, and card-sized.
    card.getBoundingClientRect = () =>
      ({ left: 400, right: 638, top: 300, bottom: 688, width: 238, height: 388 }) as DOMRect;
    expect(namesItem(document, new URL(search))).toBe(false);
    card.getBoundingClientRect = () =>
      ({ left: 100, right: 900, top: 50, bottom: 700, width: 800, height: 650 }) as DOMRect;
    expect(namesItem(document, new URL(search))).toBe(false);
  });
  it('does not mistake an app wrapped in a fixed element for an overlay', () => {
    document.body.innerHTML = `<div id="o" class="app-overlay-root"><main>${details}</main></div>`;
    open(document.getElementById('o')!);
    expect(namesItem(document, new URL(search))).toBe(false);
  });
  it('reads overlays on other websites from their own SKU or product link', () => {
    const other = 'https://shop.example/collections/hats';
    const sku = '<h2>Blue Hat</h2><span class="price">$12.00</span><div data-sku="HAT-1"></div>';
    expect(withOverlay(sku, 'role="dialog"', other)).toMatchObject({
      productId: 'HAT-1',
      title: 'Blue Hat',
    });
    const link =
      '<h2>Blue Hat</h2><span class="price">$12.00</span><a href="/products/blue-hat">Details</a>';
    expect(withOverlay(link, 'role="dialog"', other)).toMatchObject({
      productId: 'products-blue-hat',
      url: 'https://shop.example/products/blue-hat',
    });
  });
});
