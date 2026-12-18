import { describe, expect, it } from 'vitest';
import { idCandidates, idType, matchingIdTypes } from '../src/adapters/id-types';
import { parseStoreFile } from '../src/adapters/store-file';
import { FileStore } from '../src/adapters/file-store';

const fits = (type: string, id: string) => idType(type)!.test(id);

describe('ID types', () => {
  it('check barcodes by their check digit', () => {
    expect(fits('upc', '036000291452')).toBe(true);
    expect(fits('upc', '036000291453')).toBe(false);
    expect(fits('ean13', '4006381333931')).toBe(true);
    expect(fits('ean13', '9780306406157')).toBe(false); // An ISBN-13, not a plain EAN.
    expect(fits('isbn13', '9780306406157')).toBe(true);
    expect(fits('isbn10', '0306406152')).toBe(true);
    expect(fits('isbn10', '0306406153')).toBe(false);
  });
  it('check well-known stores’ own IDs', () => {
    expect(fits('asin', 'B08N5WRWNW')).toBe(true);
    expect(fits('asin', '0306406152')).toBe(true); // A book's ISBN-10.
    expect(fits('asin', 'A08N5WRWNW')).toBe(false);
    expect(fits('newegg', 'N82E16834156095')).toBe(true);
    expect(fits('bestbuy', '6525421')).toBe(true);
    expect(fits('bestbuy', '652542')).toBe(false);
  });
  it('offer barcodes anywhere, but a store’s own kind only on that store', () => {
    const upcs = ['036000291452', '012345678905'];
    expect(matchingIdTypes(upcs, 'shop.example').map((t) => t.id)).toEqual(['upc']);
    const skus = ['6525421', '6401728'];
    expect(matchingIdTypes(skus, 'shop.example')).toEqual([]);
    expect(matchingIdTypes(skus, 'bestbuy.com').map((t) => t.id)).toEqual(['bestbuy']);
  });
  it('find IDs in text, including barcodes written in groups', () => {
    expect(idCandidates('Item # 10001 · Model DR7')[0]).toBe('10001');
    expect(idCandidates('UPC 0 36000 29145 2')[0]).toBe('036000291452');
  });
  it('make a store file’s type its rules and its default label', () => {
    const store = new FileStore(
      parseStoreFile(
        JSON.stringify({
          name: 'Barcode Shop',
          hosts: ['barcodes.example'],
          productId: { type: 'upc', fromUrl: ['^/p/(\\d+)$'] },
        }),
      ),
    );
    expect(store.productIdLabel).toBe('UPC');
    expect(store.productIdPattern.test('036000291452')).toBe(true);
    expect(store.productIdPattern.test('036000291453')).toBe(false);
    expect(() =>
      parseStoreFile(
        JSON.stringify({
          name: 'x',
          hosts: ['x.example'],
          productId: { type: 'nope', fromUrl: ['^/p/(\\d+)$'] },
        }),
      ),
    ).toThrow(/productId.type/);
  });
});
