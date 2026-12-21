// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { codeProblem, typedCode } from '../src/adapters/id-types';
import { oqmPrices, typedPrice } from '../src/oqm/purchase';
import { checkManualForm, manualPage, showManualStore, typedReceipt } from '../src/ui/manual-form';

describe('a typed price', () => {
  it('is saved as OQM reads it, in dollars unless it says otherwise', () => {
    for (const [typed, saved] of [
      ['4.5', '$4.50'],
      ['$ 1,234.50', '$1234.50'],
      ['.99', '$0.99'],
      ['12 €', '€12.00'],
      ['£3', '£3.00'],
      ['$1.57 ea', '$1.57'],
      ['0', '$0.00'],
    ]) {
      expect(typedPrice(typed)).toBe(saved);
      expect(oqmPrices(saved, 'Default')).toHaveLength(1);
    }
  });
  it('is refused when it could be misread', () => {
    for (const typed of [
      '',
      '$',
      'free',
      '-4',
      '4,50',
      '1,23.00',
      '1.999',
      '4.50-6.00',
      '2 for $5',
    ])
      expect(typedPrice(typed), typed).toBeUndefined();
  });
});

it('checks barcodes and ISBNs by their own rules, with or without dashes', () => {
  for (const [type, right, wrong] of [
    ['UPC_A', '0 12345 67890 5', '012345678906'],
    ['UPC_E', '01234565', '01234566'],
    ['EAN_8', '96385074', '9638507'],
    ['EAN_13', '4006381333931', '4006381333932'],
    ['GTIN_14', '10012345678902', '10012345678903'],
    ['ISBN_10', '0-8044-2957-x', '0804429570'],
    ['ISBN_13', '978-0-306-40615-7', '4006381333931'],
  ] as const) {
    expect(codeProblem({ type, value: right }), type).toBe('');
    expect(codeProblem({ type, value: wrong }), type).toContain('valid');
  }
  expect(typedCode('UPC_A', '0 12345 67890 5')).toBe('012345678905');
  expect(typedCode('GENERIC', ' AB-12 ')).toBe('AB-12');
});

describe('the manual receipt form', () => {
  const box = (name: string) => document.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  const problem = (name: string, value: string) => {
    box(name).value = value;
    checkManualForm();
    return box(name).validationMessage;
  };
  beforeEach(() => {
    document.body.innerHTML = manualPage(undefined, false);
    document.querySelector<HTMLSelectElement>('#manual-store')!.value = 'amazon';
    showManualStore();
  });
  it('says what is wrong instead of dropping or cutting what was typed', () => {
    expect(problem('name-0', '   ')).toContain('name');
    expect(problem('price-0', 'about 5')).toContain('$9.99');
    expect(problem('attributeValue', 'Blue')).toBe('');
    expect(box('attributeName').validationMessage).toContain('Name this attribute');
    expect(problem('keywords', 'k'.repeat(61))).toContain('60');
    box('identifierType').value = 'UPC_A';
    expect(problem('identifierValue', '123')).toContain('UPC-A');
    box('identifierType').value = 'GENERIC';
    expect(problem('identifierValue', '123')).toBe('');
    expect(box('identifierLabel').validationMessage).toContain('which code');
  });
  it('takes only a full link to the store, and ignores the box when it is hidden', () => {
    expect(box('link-0').willValidate).toBe(false);
    document.querySelector<HTMLSelectElement>('#manual-store')!.value = 'other';
    document.querySelector<HTMLInputElement>('#manual-other')!.value = 'https://www.adafruit.com';
    showManualStore();
    expect(problem('link-0', 'adafruit.com/product/1')).toContain('https://');
    expect(problem('link-0', 'https://www.example.com/1')).toContain('website');
    expect(problem('link-0', 'https://www.adafruit.com/product/1')).toBe('');
  });
  it('saves the price and codes the way OQM needs them', () => {
    document.querySelector<HTMLInputElement>('#manual-order')!.value = '123-1234567-1234567';
    box('name-0').value = 'Cable';
    box('productId-0').value = 'B012345678';
    box('qty-0').value = '2';
    box('price-0').value = '1,234.5';
    box('identifierType').value = 'UPC_A';
    box('identifierValue').value = '0 12345 67890 5';
    const [product] = typedReceipt().products;
    expect(product.priceText).toBe('$1234.50');
    expect(product.details?.identifiers.at(-1)).toMatchObject({ value: '012345678905' });
  });
});
