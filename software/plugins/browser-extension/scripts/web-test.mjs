// The item-page reader in a real browser, against fixture pages only.
import { chromium, expect } from '@playwright/test';
import { pageProducts } from './page-products.mjs';
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const SHOP = 'https://shop.example';
const SEARCH = 'https://www.aliexpress.com/w/wholesale-drill.html';
const product = (name, sku) =>
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name, sku, offers: { price: '12.50', priceCurrency: 'USD' } })}</script><main><h1>${name}</h1></main>`;
const STORE_ERROR = 'https://www.target.com/p/gone/-/A-12345678';
const STORE_ITEM = 'https://www.target.com/p/drill/-/A-12345679';
const PAGES = {
  [STORE_ERROR]: '<main><h1>Item not available</h1></main>',
  [STORE_ITEM]: '<main><h1>Cordless Drill</h1></main>',
  [`${SHOP}/products/blue-hat`]: product('Blue Hat', 'HAT-1'),
  [`${SHOP}/about`]: '<main><h1>About us</h1><p>We sell hats.</p></main>',
  [`${SHOP}/gone`]: '<main><h1>Page not found</h1></main>',
  [`${SHOP}/products/spa`]: `<main id="app"><h1>Loading</h1></main><script>
    addEventListener('click', () => {
      history.pushState({}, '', '/products/green-scarf');
      document.getElementById('app').innerHTML = '<h1>Green Scarf</h1><span class="price">$9.00</span><button>Add to cart</button>';
    });
  </script>`,
  [`${SHOP}/products/late`]: `<main id="app"></main><script>
    setTimeout(() => {
      window.rendered = true;
      document.getElementById('app').innerHTML = '<h1>Late Hat</h1><span class="price">$5.00</span><button>Add to cart</button>';
    }, 2500);
  </script>`,
  [`${SHOP}/products/red-hat`]: `<main id="app"><h1>Red Hat</h1><span class="price">$1.00</span><button>Add to cart</button></main><script>
    addEventListener('click', () => {
      history.pushState({}, '', '/products/slow-scarf');
      setTimeout(() => {
        document.getElementById('app').innerHTML = '<h1>Slow Scarf</h1><span class="price">$9.00</span><button>Add to cart</button>';
      }, 700);
    });
  </script>`,
  [SEARCH]: `<main><h1>Results for drill</h1>
    <div class="us--modalContext" style="position:relative;width:238px;height:388px">
      <a href="/item/1005000000000001.html"><h3>Card one</h3></a>
      <div class="images--hoverModal" style="position:absolute;inset:0"></div>
    </div>
    <div style="width:238px"><a href="/item/1005000000000002.html"><h3>Card two</h3></a></div>
    <button id="open">Open</button></main>
    <script>
      document.getElementById('open').onclick = () => {
        const sheet = document.createElement('div');
        sheet.id = 'sheet';
        sheet.style = 'position:fixed;inset:60px;background:#fff';
        sheet.innerHTML = '<h1 data-pl="product-title">Overlay drill - AliExpress 12</h1><span class="price-default--current">$9.50</span><a href="/item/1005000000000003.html">View details</a><button id="close">Close</button>';
        document.body.append(sheet);
        document.getElementById('close').onclick = () => sheet.remove();
      };
    </script>`,
};

// A copy of the build with site access already granted, since a test can't answer the prompt.
const extension = await mkdtemp(join(tmpdir(), 'oqm-web-extension-'));
await cp(resolve('dist'), extension, { recursive: true });
const manifest = JSON.parse(await readFile(join(extension, 'manifest.json'), 'utf8'));
manifest.host_permissions.push('https://*/*');
await writeFile(join(extension, 'manifest.json'), JSON.stringify(manifest));

const context = await chromium.launchPersistentContext(
  await mkdtemp(join(tmpdir(), 'oqm-web-test-')),
  {
    ...(process.env.OQM_TEST_BROWSER
      ? { executablePath: process.env.OQM_TEST_BROWSER }
      : { channel: 'chromium' }),
    headless: true,
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    viewport: { width: 1280, height: 920 },
  },
);
try {
  await context.route(
    /^https:\/\/(shop\.example|www\.aliexpress\.com|www\.target\.com)\//,
    (route) => {
      const url = new URL(route.request().url());
      const body = PAGES[url.origin + url.pathname];
      return route.fulfill({
        status: body ? 200 : 404,
        contentType: 'text/html',
        body: `<!doctype html><html><head><title>Fixture</title></head><body>${body ?? ''}</body></html>`,
      });
    },
  );
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const page = await context.newPage();
  const expectProducts = (...titles) =>
    expect.poll(() => pageProducts(worker, page)).toEqual(titles);

  // Websites that aren't stores aren't touched at all.
  await page.goto(`${SHOP}/products/blue-hat`);
  await page.waitForTimeout(2500);
  assert.equal(await pageProducts(worker, page), undefined);

  // The page reader put on the shop, as it is for a store someone added.
  await worker.evaluate(
    (shop) =>
      chrome.scripting.registerContentScripts([
        { id: 'test-shop', js: ['content.js'], matches: [`${shop}/*`] },
      ]),
    SHOP,
  );
  await page.goto(`${SHOP}/products/blue-hat`);
  await expectProducts('Blue Hat');

  // Pages that aren't products.
  for (const path of ['about', 'gone', 'missing']) {
    await page.goto(`${SHOP}/${path}`);
    await expectProducts();
  }

  // An address change with no page load.
  await page.goto(`${SHOP}/products/spa`);
  await expectProducts();
  await page.mouse.click(5, 5);
  await expectProducts('Green Scarf');
  await expect(page).toHaveURL(`${SHOP}/products/green-scarf`);

  // A product that renders late.
  await page.goto(`${SHOP}/products/late`);
  await expectProducts();
  await page.waitForFunction(() => window.rendered);
  await expectProducts('Late Hat');

  // After in-page navigation, the old product's heading is never read as the new address's product.
  const reads = [];
  const logRead = (message) => {
    if (message.text().startsWith('[OQM] item page:')) reads.push(message.text());
  };
  page.on('console', logRead);
  await page.goto(`${SHOP}/products/red-hat`);
  await page.evaluate(() => localStorage.setItem('oqmDebug', '1'));
  await page.reload();
  await expect.poll(() => reads.some((read) => read.includes('Red Hat'))).toBe(true);
  await page.mouse.click(5, 5);
  await expect.poll(() => reads.some((read) => read.includes('Slow Scarf'))).toBe(true);
  assert.ok(!reads.some((read) => read.includes('slow-scarf') && read.includes('Red Hat')));
  page.off('console', logRead);
  await page.evaluate(() => localStorage.removeItem('oqmDebug'));

  // A supported store's item pages come from the new reader. The old one read any h1 as a name,
  // so it would have offered this error page as a product.
  await page.goto(STORE_ITEM);
  await expectProducts('Cordless Drill');
  await page.goto(STORE_ERROR);
  await expectProducts();

  // A search page's cards are not read; a product overlay opened on it is, on its own.
  await page.goto(SEARCH);
  await expectProducts();
  await page.locator('#open').click();
  await expectProducts('Overlay drill');
  await page.locator('#close').click();
  await expectProducts();
  console.log('Web test passed.');
} finally {
  await context.close();
}
