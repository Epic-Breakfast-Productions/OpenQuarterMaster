// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { compileRule } from '../src/adapters/file-store';
import { priceText } from '../src/adapters/page-utils';
import { selectAll } from '../src/adapters/select';
import { orderNumberIn, snap } from '../src/teach/xpath';
import { idFromUrl } from '../src/recognition/site-profiles';
import {
  agreed,
  lineAround,
  looksStable,
  orderPattern,
  idPattern,
  pagePattern,
  rowXPaths,
  urlRule,
  xpathsFor,
} from '../src/teach/xpath';

const $ = (selector: string) => document.querySelector(selector)!;

describe('Teach this store: selectors', () => {
  it('trusts names people wrote, not generated ones', () => {
    for (const name of ['productTitle', 'product-title', 'price', 'addToCart'])
      expect(looksStable(name), name).toBe(true);
    for (const name of ['css-1q2w3e', 'sc-bdVaJa', 'a8f3kq', 'price_3kd8s', 'item-88127', ':r5:'])
      expect(looksStable(name), name).toBe(false);
  });
  it('names the clicked element by its stable names, never by position', () => {
    document.body.innerHTML =
      '<div class="css-9x8y7z"><h1 data-testid="product-name" class="title">Drill</h1></div>' +
      '<div id="price-box"><span>$1</span><span class="sc-x1y2z3">$99</span></div>';
    const name = xpathsFor($('h1'));
    expect(name[0]).toBe("//h1[@data-testid='product-name']");
    expect(name.join(' ')).not.toMatch(/\[\d+\]/);
    const price = xpathsFor($('#price-box span + span'));
    // Nothing on the price itself is stable, so its named box is used; it must find this one.
    for (const xpath of price)
      expect(selectAll(document, xpath)[0]).toBe($('#price-box span + span'));
  });
  it('makes selectors inside a row relative to it', () => {
    document.body.innerHTML =
      '<li class="line"><b class="qty">1</b></li><li class="line"><b class="qty">2</b></li>';
    const row = document.querySelectorAll('li')[1];
    const xpaths = xpathsFor(row.querySelector('b')!, row);
    expect(xpaths[0]).toMatch(/^\.\/\//);
    expect(selectAll(row, xpaths[0])[0].textContent).toBe('2');
  });
  it('keeps what both product pages agree on', () => {
    expect(agreed(['a', 'b', 'c'], null, ['b', 'c'])).toEqual(['b', 'c']);
    expect(agreed(['a', 'b'], ['x', 'b'], [])).toEqual(['b']);
    expect(agreed(['a'], ['x'], [])).toEqual(['a', 'x']);
  });
  it('finds result rows from two products, and an order line from one', () => {
    document.body.innerHTML =
      '<ul id="results">' +
      '<li class="card"><a href="/p/1"><span>One</span></a></li>' +
      '<li class="card"><a href="/p/2"><span>Two</span></a></li>' +
      '<li class="card"><a href="/p/3">Three</a></li></ul>';
    const spans = document.querySelectorAll('span');
    const { rows } = rowXPaths(spans[0], spans[1]);
    expect(rows.length).toBeGreaterThan(0);
    expect(selectAll(document, rows[0])).toHaveLength(3);
    const line = lineAround(spans[0], (a) => a.getAttribute('href')!.startsWith('/p/'));
    expect(line?.line).toBe(document.querySelector('li'));
    expect(selectAll(document, line!.xpaths[0])).toHaveLength(3);
    // An order with one line: the line, not the whole page around it.
    document.body.innerHTML =
      '<main><ul><li class="order-line"><a href="/p/1">Saw</a><b>2</b></li></ul></main>';
    const only = lineAround(document.querySelector('b')!, () => true);
    expect(only?.line).toBe(document.querySelector('li'));
  });
});

describe('Teach this store: IDs', () => {
  const rule = (a: string, aId: string, b: string, bId: string) => {
    const spot = (url: URL, id: string) => {
      const parts = url.pathname.split('/').slice(1);
      const segment = parts.findIndex((p) => p.includes(id));
      const start = parts[segment].indexOf(id);
      return { segment, start, end: start + id.length };
    };
    const [one, two] = [new URL(a), new URL(b)];
    return urlRule({ url: one, spot: spot(one, aId) }, { url: two, spot: spot(two, bId) });
  };
  it('find the ID in either address, with the parts that change allowed to change', () => {
    const cases: [string, string, string, string, string][] = [
      [
        'https://s.example/p/cordless-drill/-/A-12345678',
        '12345678',
        'https://s.example/p/hammer/-/A-87654321',
        '87654321',
        'https://s.example/p/saw/-/A-11112222',
      ],
      [
        'https://s.example/cordless-drill-g-601099512345678.html',
        '601099512345678',
        'https://s.example/hammer-g-601099500000001.html',
        '601099500000001',
        'https://s.example/saw-blade-g-601099599999999.html',
      ],
      [
        'https://s.example/products/AB-1234',
        'AB-1234',
        'https://s.example/products/CD-9876',
        'CD-9876',
        'https://s.example/products/ZZ-0001',
      ],
      [
        'https://s.example/shop/tools/drill/1234',
        '1234',
        'https://s.example/shop/hammer/5678',
        '5678',
        'https://s.example/shop/a/b/c/9999',
      ],
    ];
    for (const [a, aId, b, bId, other] of cases) {
      const compiled = { id: [compileRule(rule(a, aId, b, bId))] };
      expect(idFromUrl(compiled, new URL(a)), a).toBe(aId);
      expect(idFromUrl(compiled, new URL(b)), b).toBe(bId);
      expect(idFromUrl(compiled, new URL(other)), other).toBeTruthy();
      expect(idFromUrl(compiled, new URL('https://s.example/')), 'home').toBeNull();
    }
  });
  it('use a query parameter when the ID is one', () => {
    const url = new URL('https://s.example/item?sku=55');
    expect(urlRule({ url, spot: { param: 'sku' } }, { url, spot: { param: 'sku' } })).toEqual({
      param: 'sku',
    });
  });
  it('make patterns that fit the examples', () => {
    expect(idPattern(['12345678', '87654321'])).toBe('\\d{4,16}');
    expect(idPattern(['B0ABC12345'])).toBe('[A-Z0-9]{5,20}');
    // IDs are at least 4 characters, however short the examples.
    expect(idPattern(['12345', '67890'])).toBe('\\d{4,10}');
    expect(new RegExp(`^${orderPattern('123-1234567-1234567')}$`).test('111-2222222-3333333')).toBe(
      true,
    );
    expect(new RegExp(`^${orderPattern('W123456789')}$`).test('W987654321')).toBe(true);
  });
});

describe('Teach this store: product pages whose address has no ID', () => {
  const page = (path: string) => new URL(`https://shop.example${path}`);
  it('keeps the parts both addresses share and lets the rest change', () => {
    const pattern = new RegExp(
      pagePattern(page('/tool/cordless-drill'), page('/tool/claw-hammer')),
    );
    expect(pattern.test('/tool/hand-saw')).toBe(true);
    expect(pattern.test('/tool/hand-saw/')).toBe(true);
    expect(pattern.test('/cart')).toBe(false);
    expect(pattern.test('/garden/hose')).toBe(false);
  });
  it('allows any depth after the shared part when the depths differ', () => {
    const pattern = new RegExp(pagePattern(page('/p/drills/cordless'), page('/p/hammer')));
    expect(pattern.test('/p/saws/hand/wood')).toBe(true);
    expect(pattern.test('/p')).toBe(false);
  });
});

describe('Teach this store: values split into pieces', () => {
  it('reads a price split into pieces, or with raised cents, as one price', () => {
    document.body.innerHTML =
      '<p id="a"><span>$</span><span>99</span><span>.</span><span>99</span></p>' +
      '<p id="b">$<span>19</span><sup>50</sup></p>' +
      '<p id="c"> $ 5 . 25 </p>';
    expect(priceText($('#a'))).toBe('$99.99');
    expect(priceText($('#b'))).toBe('$19.50');
    expect(priceText($('#c'))).toBe('$5.25');
  });
  it('grows a click on part of a price or name to the whole of it', () => {
    document.body.innerHTML =
      '<div id="box"><span>Price:</span> <span class="price"><span>$</span><span id="whole">99</span><span>.</span><span>99</span></span></div>' +
      '<div id="sale"><span class="was">$129.99</span> <span class="now"><span id="now">$99</span></span></div>' +
      '<h1 id="name"><span>DEWALT</span> <span id="model">20V Drill</span></h1>';
    expect(snap($('#whole'), 'price')).toBe($('.price'));
    // A sale shows two prices: the click keeps to the one it was on.
    expect(snap($('#now'), 'price')).toBe($('.now'));
    expect(snap($('#model'), 'text')).toBe($('#name'));
  });
  it('finds an order number whose label is in a box of its own', () => {
    expect(orderNumberIn('TO-555123', 'Order # TO-555123')).toEqual({
      number: 'TO-555123',
      label: 'Order #',
    });
    expect(orderNumberIn('Order number: 1234567')).toEqual({
      number: '1234567',
      label: 'Order number:',
    });
  });
});

describe('Teach this store: elements without names of their own', () => {
  it('uses the label beside it, then its place in a named box', () => {
    document.body.innerHTML =
      '<div id="buy-box"><span>Price:</span> <span class="sc-x9y8z7">$99</span></div>';
    const price = $('.sc-x9y8z7');
    const xpaths = xpathsFor(price);
    expect(xpaths[0]).toBe("//span[normalize-space()='Price:']/following-sibling::span[1]");
    document.body.innerHTML =
      '<div id="buy-box"><span>12</span> <span class="sc-x9y8z7">$99</span></div>';
    const unlabeled = xpathsFor($('.sc-x9y8z7'));
    expect(unlabeled).toEqual(["(//div[@id='buy-box']//span)[2]"]);
    expect(selectAll(document, unlabeled[0])[0]).toBe($('.sc-x9y8z7'));
  });
});
describe('Teach this store: order number labels', () => {
  it('keep only the words just before the number', () => {
    expect(orderNumberIn('TO-555123', 'Thank you for your order Order # TO-555123')?.label).toBe(
      'order Order #',
    );
    expect(orderNumberIn('Thanks! Order 1234567')?.label).toBe('Order');
  });
});
