// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { normalizeGtin, pageGtin } from '../src/adapters/page-utils';
import { DEFAULT_SETTINGS, validateProduct, type Product, type State } from '../src/domain';
import { lookupProduct, saveCatalogProduct } from '../src/oqm/catalog';
import { fakeOqm } from './fake-oqm';

const UPC = '012345678905';
const GTIN = '00012345678905';
const OTHER_UPC = '036000291452';
const amazon: Product = {
  source: 'amazon',
  marketplace: 'amazon.com',
  productId: 'B012345678',
  title: 'Pencils, 12 pack',
  url: 'https://www.amazon.com/dp/B012345678',
  quantity: null,
  gtin: GTIN,
};
const walmart: Product = {
  source: 'walmart',
  marketplace: 'walmart.com',
  productId: '123456789',
  title: 'Pencils 12 ct',
  url: 'https://www.walmart.com/ip/123456789',
  quantity: null,
  gtin: GTIN,
};
const jsonLd = (data: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
const state = (): State => ({ settings: { ...DEFAULT_SETTINGS }, mappings: {}, purchases: {} });

describe('normalizeGtin', () => {
  it('gives UPC and EAN forms of one code the same value', () => {
    expect(normalizeGtin(UPC)).toBe(GTIN);
    expect(normalizeGtin(`0${UPC}`)).toBe(GTIN);
    expect(normalizeGtin(GTIN)).toBe(GTIN);
    expect(normalizeGtin(Number(OTHER_UPC))).toBeUndefined(); // The leading zero is lost.
  });
  it('rejects wrong check digits, lengths and placeholders', () => {
    for (const bad of ['012345678901', '123', '0123456789', '000000000000', 'abc', null])
      expect(normalizeGtin(bad)).toBeUndefined();
  });
});

describe('pageGtin', () => {
  it('reads structured data, including nested graphs', () => {
    document.body.innerHTML = jsonLd({ '@graph': [{ '@type': 'Product', gtin12: UPC }] });
    expect(pageGtin(document)).toBe(GTIN);
  });
  it('reads microdata', () => {
    document.body.innerHTML = `<meta itemprop="gtin13" content="0${UPC}" />`;
    expect(pageGtin(document)).toBe(GTIN);
  });
  it('reads a labeled code in the page text', () => {
    document.body.innerHTML = `<table><tr><th>UPC</th><td>${UPC}</td></tr></table>`;
    expect(pageGtin(document)).toBe(GTIN);
    document.body.innerHTML = `<li>UPC \u200f:\u200e ${UPC}</li>`;
    expect(pageGtin(document)).toBe(GTIN);
  });
  it('ignores unlabeled numbers and malformed structured data', () => {
    document.body.innerHTML = `<script type="application/ld+json">{oops</script><p>Item ${UPC}</p>`;
    expect(pageGtin(document)).toBeUndefined();
  });
  it('gives no code when the page has several different ones', () => {
    document.body.innerHTML = jsonLd([{ gtin12: UPC }, { gtin12: OTHER_UPC }]);
    expect(pageGtin(document)).toBeUndefined();
    document.body.innerHTML = `<p>UPC: ${UPC}</p><p>UPC: ${OTHER_UPC}</p>`;
    expect(pageGtin(document)).toBeUndefined();
  });
  it('accepts the same code repeated in different forms', () => {
    document.body.innerHTML = jsonLd({ gtin12: UPC, offers: { gtin13: `0${UPC}` } });
    expect(pageGtin(document)).toBe(GTIN);
  });
});

describe('matching across stores', () => {
  it('keeps only a valid code through validation', () => {
    expect(validateProduct(walmart).gtin).toBe(GTIN);
    expect(validateProduct({ ...walmart, gtin: '12345' }).gtin).toBeUndefined();
  });
  it('finds the item made from another store by the shared UPC, and merges into it', async () => {
    const { api, items } = fakeOqm();
    const s = state();
    await saveCatalogProduct(api, s, amazon, { kind: 'new', name: 'Pencils' }, async () => {});
    const [match] = await lookupProduct(api, walmart);
    expect(match.item.name).toBe('Pencils');
    await saveCatalogProduct(api, s, walmart, { kind: 'new', name: 'Pencils' }, async () => {});
    expect(items).toHaveLength(1);
    expect(items[0].identifiers).toEqual([
      { type: 'GENERIC', label: 'Amazon ASIN', value: 'B012345678' },
      { type: 'UPC_A', label: 'UPC', value: UPC },
      { type: 'GENERIC', label: 'Walmart item ID', value: '123456789' },
    ]);
    expect(items[0].associatedLinks).toHaveLength(2);
  });
  it('makes a new item for a product whose codes all differ', async () => {
    const { api, items } = fakeOqm();
    const s = state();
    await saveCatalogProduct(api, s, amazon, { kind: 'new', name: 'Pencils' }, async () => {});
    const other = { ...walmart, gtin: '00036000291452' };
    expect(await lookupProduct(api, other)).toEqual([]);
    await saveCatalogProduct(api, s, other, { kind: 'new', name: 'Pens' }, async () => {});
    expect(items).toHaveLength(2);
  });
});
