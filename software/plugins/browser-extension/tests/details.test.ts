// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { siteProduct } from '../src/adapters/page-utils';
import { siteFor } from '../src/adapters/stores';
import { barcodeIdentifier, pageDetails } from '../src/recognition/details';

const product = siteProduct(siteFor('amazon'), 'B00ET5VMTU', 'DEWALT 20V Drill');
function read(html: string) {
  document.body.innerHTML = html;
  return pageDetails(document, product);
}

describe('pageDetails', () => {
  it('reads spec tables into attributes and their codes into identifiers', () => {
    const details = read(`
      <div id="wayfinding-breadcrumbs_feature_div">
        <a>Tools &amp; Home Improvement</a><a>Power Tools</a><a>Drills</a>
      </div>
      <a id="bylineInfo">Visit the DEWALT Store</a>
      <div id="feature-bullets"><ul><li>Compact design</li><li>2 batteries included</li></ul></div>
      <table id="productDetails_techSpec_section_1">
        <tr><th>Item Weight</th><td>3.6 pounds</td></tr>
        <tr><th>Item model number</th><td>‎DCD771C2</td></tr>
        <tr><th>UPC</th><td>885911325042</td></tr>
        <tr><th>Best Sellers Rank</th><td>#1 in Drills</td></tr>
        <tr><th>Customer Reviews</th><td>4.8 out of 5</td></tr>
        <tr><th>Batch number</th><td>A123</td></tr>
      </table>
      <div id="detailBullets_feature_div"><ul>
        <li>Date First Available ‏ : ‎ August 5, 2013</li>
        <li>ASIN ‏ : ‎ B00ET5VMTU</li>
        <li>Color ‏ : ‎ Yellow</li>
      </ul></div>
      <div id="reviews"><table><tr><th>Quality</th><td>Great</td></tr></table></div>
    `);
    expect(details.specs).toEqual({ 'Item Weight': '3.6 pounds', Color: 'Yellow' });
    expect(details.identifiers).toEqual([
      { type: 'GENERIC', label: 'Amazon ASIN', value: 'B00ET5VMTU' },
      { type: 'GENERIC', label: 'Model number', value: 'DCD771C2' },
      { type: 'UPC_A', label: 'UPC', value: '885911325042' },
    ]);
    expect(details.keywords).toEqual([
      'DEWALT',
      'Tools & Home Improvement',
      'Power Tools',
      'Drills',
      'Amazon',
    ]);
    expect(details.description).toBe('Compact design\n2 batteries included');
  });

  it('reads structured data: description, brand, codes and breadcrumbs', () => {
    const details = read(`
      <script type="application/ld+json">
        [{"@type":"Product","name":"Drill","description":"A drill.","brand":{"name":"DEWALT"},
          "gtin13":"0885911325042","mpn":"DCD771C2"},
         {"@type":"BreadcrumbList","itemListElement":[{"name":"Home"},{"name":"Tools"}]}]
      </script>
    `);
    expect(details.description).toBe('A drill.');
    expect(details.keywords).toEqual(['DEWALT', 'Tools', 'Amazon']);
    expect(details.identifiers).toContainEqual({
      type: 'UPC_A',
      label: 'UPC',
      value: '885911325042',
    });
    expect(details.identifiers).toContainEqual({
      type: 'GENERIC',
      label: 'Part number',
      value: 'DCD771C2',
    });
  });

  it('keeps every breadcrumb step, including the last one and shortened ones', () => {
    const details = read(`
      <nav aria-label="Breadcrumb"><ol>
        <li><a href="/">Home</a> /</li>
        <li><a href="/women">Women's Clothing</a> /</li>
        <li><a href="/women/sweaters">Women's Sweaters</a> /</li>
        <li aria-current="page" title="Women's Ready-to-Wear Sweaters">Women's Ready-to-Wear Swea...</li>
      </ol></nav>
    `);
    expect(details.keywords).toEqual([
      "Women's Clothing",
      "Women's Sweaters",
      "Women's Ready-to-Wear Sweaters",
      'Amazon',
    ]);
  });
});

describe('barcodeIdentifier', () => {
  it('types codes by length and check digit', () => {
    expect(barcodeIdentifier('9780306406157')).toMatchObject({ type: 'ISBN_13' });
    expect(barcodeIdentifier('0306406152')).toMatchObject({ type: 'ISBN_10' });
    expect(barcodeIdentifier('4006381333931')).toMatchObject({ type: 'EAN_13' });
    expect(barcodeIdentifier('96385074')).toMatchObject({ type: 'EAN_8' });
    expect(barcodeIdentifier('885911325046')).toBeUndefined();
  });
});
