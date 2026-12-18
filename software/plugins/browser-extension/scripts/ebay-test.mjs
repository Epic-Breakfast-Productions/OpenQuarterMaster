import { expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { pageProducts } from './page-products.mjs';

/** A Walmart order is read from its details page for review, and its thank-you page is left alone. */
export async function testWalmartDetails({ context, worker }) {
  const tile = (id) =>
    `<div data-testid="itemtile-stack"><a href="https://www.walmart.com/ip/Pens/${id}"><div data-testid="productName">Ballpoint Pens</div></a><div>Qty 2</div></div>`;
  await context.route(/^https:\/\/www\.walmart\.com\//, (route) => {
    const { pathname } = new URL(route.request().url());
    const order = pathname.match(/^\/orders\/(\d+)/)?.[1];
    const body = order
      ? `<h2>Order# ${order.slice(0, 7)}-${order.slice(7)}</h2>${tile('12345678')}`
      : `<h1>Your order is in the works!</h1><p>Order #200012345678901</p><div data-testid="horizontal-scroller-Popular"><ul><li><a href="/ip/Ad/99999999">Recommended product</a> Qty 1</li></ul></div>`;
    return route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><body><main>${body}</main></body></html>`,
    });
  });
  const walmartOrders = () =>
    worker.evaluate(async () =>
      Object.values((await chrome.storage.local.get('state')).state.purchases)
        .filter((p) => p.key.startsWith('walmart:'))
        .map((p) => [p.orderId, p.lines.map((l) => [l.product.productId, l.product.quantity])]),
    );
  const page = await context.newPage();
  await page.goto('https://www.walmart.com/thankyou?pcid=1');
  await page.waitForTimeout(3000);
  assert.deepEqual(await walmartOrders(), []);
  await page.goto('https://www.walmart.com/orders/200012345678901');
  await expect.poll(walmartOrders).toEqual([['200012345678901', [['12345678', 2]]]]);
  await page.close();
  console.log('PASS: Walmart order read from its details page only.');
}

/** eBay through the real extension: content-script injection, receipt capture and manual entry. */
export async function testEbay({ context, worker, extensionId }) {
  const listing = (qty = '') =>
    `<a href="https://www.ebay.com/itm/123456789012">Mechanical Pencils 12 Pack</a>${qty}`;
  const pages = {
    'https://www.ebay.com/sch/i.html': `<ul class="srp-results"><li class="s-card" data-listingid="123456789012"><div class="s-card__title">${listing()}</div></li></ul>`,
    'https://order.ebay.com/ord/show': `<main><h1>Order details</h1><p>Order number: 12-34567-89012</p><div>${listing('<span>Quantity: 2</span>')}</div></main>`,
  };
  await context.route(/^https:\/\/(www|order)\.ebay\.com\//, (route) => {
    const url = new URL(route.request().url());
    const body = pages[url.origin + url.pathname] ?? '<main>Not found</main>';
    return route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><title>eBay fixture</title></head><body>${body}</body></html>`,
    });
  });
  const purchases = () =>
    worker.evaluate(async () => (await chrome.storage.local.get('state')).state.purchases);

  const ebay = await context.newPage();
  // Search results are not read: the extension works on item, cart and order pages only.
  await ebay.goto('https://www.ebay.com/sch/i.html?_nkw=pencils');
  await expect.poll(() => pageProducts(worker, ebay)).toEqual([]);

  await ebay.goto('https://order.ebay.com/ord/show?orderId=12-34567-89012&sessionid=1');
  await expect
    .poll(async () => (await purchases())['ebay:ebay.com:12-34567-89012']?.status)
    .toBe('review');
  const captured = (await purchases())['ebay:ebay.com:12-34567-89012'];
  assert.equal(
    captured.sourceUrl,
    'https://order.ebay.com/ord/show',
    'query data must be stripped',
  );
  assert.deepEqual(
    [captured.lines[0].product.url, captured.lines[0].product.quantity],
    ['https://www.ebay.com/itm/123456789012', 2],
  );
  await ebay.close();

  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/app.html#manual`);
  await page.locator('#manual-store').selectOption('ebay');
  await expect(page.locator('#manual-order')).toHaveAttribute('placeholder', '12-34567-89012');
  await page.locator('#manual-order').fill('98-76543-21098');
  await page.locator('[name="name-0"]').fill('Desk stapler');
  await page.locator('[name="productId-0"]').fill('223456789012');
  await page.locator('[name="qty-0"]').fill('1');
  await page.getByRole('button', { name: 'Add to OQM' }).click();
  await expect
    .poll(async () => (await purchases())['ebay:ebay.com:98-76543-21098']?.status)
    .toBe('review');
  await page.close();
  console.log('PASS: eBay search left alone, order details capture, and manual eBay receipt.');
}
