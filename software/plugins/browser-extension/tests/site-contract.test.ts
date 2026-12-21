// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { adapterFor, adapters } from '../src/adapters';
import { siteFor, storeFor, stores } from '../src/adapters/stores';
import { validateCapture, validateProduct } from '../src/domain';
import { profileFor } from '../src/recognition/item-page';
import { idFromUrl, SITE_PROFILES } from '../src/recognition/site-profiles';
import { webStoreFor } from '../src/recognition/web-store';

/** Whether a Chrome match pattern such as https://*.example.com/* covers this host. */
function covers(pattern: string, host: string): boolean {
  const m = pattern.match(/^https:\/\/(\*\.)?([^/*]+)\/\*$/);
  return !!m && (host === m[2] || (!!m[1] && host.endsWith(`.${m[2]}`)));
}

// Every registered store adapter must pass these checks. A new adapter is covered automatically.
describe.each(adapters.map((site) => [site.id, site] as const))(
  '%s adapter contract',
  (_, site) => {
    const { productId, orderId } = site.examples;
    const product = {
      source: site.id,
      marketplace: site.marketplace,
      productId,
      url: 'https://evil.example/',
      title: 'Example product',
      quantity: 1,
    };

    it('has a unique id and marketplace', () => {
      expect(adapters.filter((a) => a.id === site.id)).toHaveLength(1);
      expect(adapters.filter((a) => a.marketplace === site.marketplace)).toHaveLength(1);
      expect(site.id).toMatch(/^[a-z0-9]+$/);
    });
    it('accepts its own example IDs', () => {
      expect(site.productIdPattern.test(productId)).toBe(true);
      expect(site.orderIdPattern.test(orderId)).toBe(true);
    });
    it('owns its product and order URLs, and the manifest injects there', () => {
      for (const raw of [site.productUrl(productId), site.orderUrl(orderId)]) {
        const url = new URL(raw);
        expect(adapterFor(url)).toBe(site);
        expect(storeFor(url)?.id).toBe(site.id);
        expect(site.matchPatterns.some((p) => covers(p, url.host))).toBe(true);
      }
    });
    it('recognizes its product pages, but not its home page', () => {
      const url = new URL(site.productUrl(productId));
      expect(site.isProductPage(url)).toBe(true);
      expect(site.isProductPage(new URL('/', url))).toBe(false);
    });
    it('rejects lookalike hosts, plain HTTP and embedded credentials', () => {
      const url = new URL(site.productUrl(productId));
      expect(site.matches(new URL(`https://${url.host}.evil.example${url.pathname}`))).toBe(false);
      expect(site.matches(new URL(`http://${url.host}${url.pathname}`))).toBe(false);
      expect(site.matches(new URL(`https://user:pw@${url.host}${url.pathname}`))).toBe(false);
    });
    it('rebuilds product links instead of trusting the page', () => {
      expect(validateProduct(product).url).toBe(site.productUrl(productId));
    });
    it('validates a capture from its order page', () => {
      const capture = validateCapture({
        source: site.id,
        kind: 'order-detail',
        orderId,
        sourceUrl: site.orderUrl(orderId),
        products: [product],
        warnings: [],
      });
      expect(capture.products[0].productId).toBe(productId);
    });
    it('reads nothing from an unrelated page', () => {
      document.body.innerHTML = '<main><h1>Hello</h1></main>';
      const elsewhere = new URL('https://example.com/');
      expect(site.browse(document, elsewhere)).toEqual([]);
      expect(site.capture(document, elsewhere)).toBeNull();
    });
  },
);
describe('site profiles', () => {
  it('cover every supported store, and each reads its own product links', () => {
    for (const store of stores) {
      const profile = store.profile;
      expect(profile, store.id).toBeDefined();
      const link = new URL(store.productUrl(store.examples.productId));
      expect(idFromUrl(profile, link), store.id).toBe(store.examples.productId);
      expect(profileFor(link), store.id).toBe(profile);
    }
  });
  it('are tune-ups for websites, never for stores', () => {
    for (const profile of SITE_PROFILES) expect(profile.host).toBeTruthy();
  });
});
describe('other websites as stores', () => {
  const store = webStoreFor(new URL('https://www.adafruit.com/product/50'))!;
  const product = {
    source: store.id,
    marketplace: store.marketplace,
    productId: 'SKU-50',
    url: 'https://www.adafruit.com/product/50?ref=x',
    title: 'Metro',
    quantity: 1,
  };
  it('survive being saved and read back by source', () => {
    expect(store.id).toBe('web_adafruit_com');
    expect(siteFor(store.id).marketplace).toBe('adafruit.com');
    expect(storeFor(new URL('https://adafruit.com/'))?.id).toBe(store.id);
  });
  it('supported stores come first', () => {
    expect(storeFor(new URL('https://www.amazon.com/dp/B012345678'))?.id).toBe('amazon');
  });
  it('keep a page link only on their own site, without its query', () => {
    expect(validateProduct(product).url).toBe('https://www.adafruit.com/product/50');
    for (const url of ['https://evil.example/x', 'http://www.adafruit.com/x', 'not a link'])
      expect(validateProduct({ ...product, url }).url).toBe('https://adafruit.com/');
  });
  it('reject lookalike hosts, plain HTTP and embedded credentials', () => {
    expect(store.matches(new URL('https://adafruit.com.evil.example/'))).toBe(false);
    expect(store.matches(new URL('http://adafruit.com/'))).toBe(false);
    expect(store.matches(new URL('https://user:pw@adafruit.com/'))).toBe(false);
  });
  it('reject IDs that would be unsafe in OQM attribute names', () => {
    for (const productId of ['a.b', 'a b', 'a/b', 'x'.repeat(81), ''])
      expect(() => validateProduct({ ...product, productId })).toThrow();
  });
  it('are not created for local addresses', () => {
    for (const raw of [
      'https://localhost/',
      'https://10.1.6.27/',
      'https://nas.local/',
      'http://shop.example/',
    ])
      expect(webStoreFor(new URL(raw))).toBeUndefined();
    expect(() => siteFor('web_localhost')).toThrow();
    expect(() => siteFor('nonsense')).toThrow();
  });
  it('take images from their own domain and shared shop CDNs only', () => {
    expect(store.isImageHost('cdn.adafruit.com')).toBe(true);
    expect(store.isImageHost('cdn.shopify.com')).toBe(true);
    expect(store.isImageHost('evil.example')).toBe(false);
  });
});
describe('store registries', () => {
  it('list the same stores in the same order', () => {
    expect(stores.map((s) => s.id)).toEqual(adapters.map((a) => a.id));
    // Each adapter extends its Store, so the metadata cannot drift apart.
    stores.forEach((store, i) => expect(adapters[i]).toBeInstanceOf(store.constructor));
  });
});
