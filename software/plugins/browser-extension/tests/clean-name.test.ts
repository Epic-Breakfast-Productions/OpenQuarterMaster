import { describe, expect, it } from 'vitest';
import {
  cleanName,
  cleanText,
  formatPrice,
  parseAmount,
  priceInText,
  suggestedItemName,
} from '../src/recognition/clean-name';

describe('cleanText', () => {
  it('removes hidden characters and collapses whitespace', () => {
    const hidden = String.fromCodePoint(0x200b, 0xfeff, 0x00ad);
    expect(cleanText(` Blue${hidden}\n\t Hat${hidden} `)).toBe('Blue Hat');
  });
  it('decodes leftover HTML entities', () => {
    expect(cleanText('Nike Air Force 1 &#x27;07 &amp; Boise&reg; &unknown;')).toBe(
      "Nike Air Force 1 '07 & Boise® &unknown;",
    );
  });
  it('treats anything but text as empty', () => {
    expect(cleanText(undefined)).toBe('');
    expect(cleanText(12)).toBe('');
  });
});

describe('cleanName', () => {
  it.each([
    ['Cable USB C - AliExpress 1420', ['AliExpress'], 'Cable USB C'],
    ['Acer Chromebook 315 - Walmart.com', ['Walmart'], 'Acer Chromebook 315'],
    ['METRO 328 : Adafruit Industries', ['adafruit'], 'METRO 328'],
    ["Air Force 1 '07 Men's Shoes. Nike.com", ['Nike'], "Air Force 1 '07 Men's Shoes"],
    ['Amazon.com: Pencils', ['Amazon'], 'Pencils'],
    ['Hat | Allbirds', ['Allbirds'], 'Hat'],
  ])('removes the store from "%s"', (raw, words, expected) => {
    expect(cleanName(raw, words)).toBe(expected);
  });
  it('leaves names alone when the last part is not the store', () => {
    expect(cleanName('Drill - 20V', ['Walmart'])).toBe('Drill - 20V');
    expect(cleanName('Mr. Coffee Maker', ['Walmart'])).toBe('Mr. Coffee Maker');
  });
  it('keeps a long last part even if it mentions the store', () => {
    const name = 'Hat - Great for Allbirds fans who like hiking in the rain and snow';
    expect(cleanName(name, ['Allbirds'])).toBe(name);
  });
  it('removes common badges and a site’s own filler', () => {
    expect(cleanName('New Listing Drill Opens in a new window or tab', [])).toBe('Drill');
    expect(cleanName('Sponsored: Drill', [])).toBe('Drill');
    expect(cleanName('2026 New Drill', [], [/^20\d\d\s+new\s+/i])).toBe('Drill');
    // A brand, not filler.
    expect(cleanName('New Balance 574', [], [/^20\d\d\s+new\s+/i])).toBe('New Balance 574');
  });
  it('gives nothing when only the store, a price or digits is left', () => {
    for (const raw of ['Aliexpress', 'AliExpress.com', 'AliExpress 12', '$12.00', '12345', ''])
      expect(cleanName(raw, ['AliExpress'])).toBe('');
  });
  it('caps very long names', () => {
    expect(cleanName('a'.repeat(600), [])).toHaveLength(500);
  });
});

describe('suggestedItemName', () => {
  it('keeps short names', () => {
    expect(suggestedItemName('Blue Hat')).toBe('Blue Hat');
  });
  it('cuts long names between words, without trailing punctuation', () => {
    expect(suggestedItemName('Electric Screwdriver, Electric Hand Drill, Combo Set', 30)).toBe(
      'Electric Screwdriver, Electric',
    );
    expect(suggestedItemName('Electric Screwdriver, Electric Hand', 21)).toBe(
      'Electric Screwdriver',
    );
    expect(suggestedItemName('x'.repeat(40), 10)).toBe('x'.repeat(10));
  });
});

describe('prices', () => {
  it('formats an amount and currency', () => {
    expect(formatPrice('17.5000', 'USD')).toBe('$17.50');
    expect(formatPrice(25, 'eur')).toBe('€25');
    expect(formatPrice('1,299.00', 'USD')).toBe('$1,299');
    expect(formatPrice(4321.98, 'USD')).toBe('$4,321.98');
  });
  it('tells a decimal comma from a thousands comma', () => {
    expect(parseAmount('1,250')).toBe(1250);
    expect(parseAmount('12,50')).toBe(12.5);
    expect(parseAmount('4.321,98')).toBe(4321.98);
    expect(parseAmount('4,321.98')).toBe(4321.98);
    expect(parseAmount('1.250')).toBe(1250);
    expect(parseAmount('1,234,567')).toBe(1234567);
    expect(parseAmount('1 234,5')).toBe(1234.5);
    expect(formatPrice('12,50', 'USD')).toBe('$12.50');
  });
  it('keeps the decimal comma for currencies usually written that way', () => {
    expect(formatPrice('4.321,98', 'EUR')).toBe('€4.321,98');
    expect(formatPrice(4321.98, 'EUR')).toBe('€4.321,98');
    expect(formatPrice('1.250', 'EUR')).toBe('€1.250');
    expect(formatPrice('12.5', 'BRL')).toBe('R$12,50');
  });
  it('shows the plain amount without a usable currency', () => {
    expect(formatPrice('12.5')).toBe('12.50');
    expect(formatPrice('12.5', 'dollars!')).toBe('12.50');
  });
  it('rejects things that are not prices', () => {
    for (const bad of ['', 'free', 0, -3, undefined])
      expect(formatPrice(bad, 'USD')).toBeUndefined();
  });
  it('finds the first price in displayed text', () => {
    expect(priceInText('$7.28 New shoppers save $54.17')).toBe('$7.28');
    expect(priceInText('Now £1,299.00 only')).toBe('£1,299');
    expect(priceInText('$4,321.98')).toBe('$4,321.98');
    expect(priceInText('$12,50')).toBe('$12.50');
    expect(priceInText('Jetzt €1.234,56')).toBe('€1.234,56');
    expect(priceInText('$5')).toBe('$5');
    expect(priceInText('Price on request')).toBeUndefined();
  });
});
