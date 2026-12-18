// Teach this store and imported stores in a real browser, against fixture pages only.
import { chromium, expect } from '@playwright/test';
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const SHOP = 'https://www.tools.example';
// No standard product data and generated class names: the picks have to do the work. Prices
// are split into pieces as many stores draw them: "$", "99", ".", "00", or raised cents.
const product = (name, price, image, id) =>
  `<main><div class="css-a1b2c3"><h1 data-testid="product-name">${name}</h1></div>
   <p id="item-number">Item # ${id}</p>
   <div id="buy-box"><span>Price:</span> <span class="sc-x9y8z7">${price}</span></div>
   <img id="hero" src="https://img.tools-cdn.example/${image}.jpg" alt="" width="200" height="200"></main>`;
const PAGES = {
  '/tool/cordless-drill/T-10001': product(
    'Cordless Drill',
    '<span>$</span><span class="whole">99</span><span>.</span><span>00</span>',
    'drill',
    '10001',
  ),
  '/tool/claw-hammer/T-10002': product(
    'Claw Hammer',
    '<span>$</span><span class="whole">19</span><sup>50</sup>',
    'hammer',
    '10002',
  ),
  '/cart': `<main><h1>Your cart</h1><ul class="cart">
    <li class="cart-item"><a href="/tool/cordless-drill/T-10001"><h3>Cordless Drill</h3></a> <span>Red</span> <input class="qty" aria-label="Quantity" value="3"></li>
    <li class="cart-item"><a href="/tool/claw-hammer/T-10002"><h3>Claw Hammer</h3></a> <input class="qty" aria-label="Quantity" value="1"></li></ul></main>`,
  '/search': `<main><ul class="results">
    <li class="result"><a href="/tool/saw/T-10003"><h3>Hand Saw</h3></a></li>
    <li class="result"><a href="/tool/level/T-10004"><h3>Spirit Level</h3></a></li>
    <li class="result"><a href="/tool/tape/T-10005"><h3>Tape Measure</h3></a></li></ul></main>`,
  '/orders/TO-555123': `<main><h1>Order details</h1><p><span>Order #</span> <b>TO-555123</b></p><ul>
    <li class="order-line"><a href="/tool/saw/T-10003">Hand saw, 20 inch</a> <span class="qty">2</span></li>
    </ul></main>`,
};

// A copy of the build with site access already granted, since a test can't answer the prompt.
const extension = await mkdtemp(join(tmpdir(), 'oqm-teach-extension-'));
await cp(resolve('dist'), extension, { recursive: true });
const manifest = JSON.parse(await readFile(join(extension, 'manifest.json'), 'utf8'));
manifest.host_permissions.push('https://*/*');
await writeFile(join(extension, 'manifest.json'), JSON.stringify(manifest));

const context = await chromium.launchPersistentContext(
  await mkdtemp(join(tmpdir(), 'oqm-teach-test-')),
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
  await context.route(/^https:\/\/www\.tools\.example\//, (route) => {
    const body = PAGES[new URL(route.request().url()).pathname];
    return route.fulfill({
      status: body ? 200 : 404,
      contentType: 'text/html',
      body: `<!doctype html><html><head><title>Tool Shop</title></head><body>${body ?? ''}</body></html>`,
    });
  });
  await context.route(/^https:\/\/img\.tools-cdn\.example\//, (route) =>
    route.fulfill({ status: 404, body: '' }),
  );
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const extensionId = new URL(worker.url()).hostname;

  const store = await context.newPage();
  await store.goto(`${SHOP}/tool/cordless-drill/T-10001`);
  await store.bringToFront();
  const storeTab = await worker.evaluate(
    async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0].id,
  );
  // The real sidebar can't be driven headless; this is the same page, pointed at the store tab.
  const panel = await context.newPage();
  const errors = [];
  panel.on('pageerror', (error) => errors.push(error.message));
  await panel.addInitScript((id) => {
    chrome.tabs.query = async () => [{ id }];
  }, storeTab);
  await panel.setViewportSize({ width: 390, height: 920 });
  await panel.goto(`chrome-extension://${extensionId}/sidebar.html`);
  const teach = panel.locator('#panel-teach');
  const status = teach.locator('.teach-status');
  const pick = async (field, selector) => {
    await teach.locator(`[data-teach="pick"][data-field="${field}"]`).click();
    await expect(status).toContainText('on the page');
    await store.click(selector);
    await expect(status).toContainText('picked');
  };

  const pickId = async (id) => {
    await teach.locator('[data-teach="pick-id"]').click();
    await expect(status).toContainText('on the page');
    await store.click('#item-number');
    await expect(status).toContainText(`Product ID picked: ${id}`);
  };

  // Step 1: an order details page, required before moving on.
  await panel.locator('#teach').click();
  await expect(status).toContainText("Open one order's details page");
  await expect(teach.locator('[data-teach="next"]')).toBeDisabled();
  // Any past order works; nothing read while teaching is saved.
  await expect(teach.locator('.teach-callout')).toContainText('needs a real order');
  await store.goto(`${SHOP}/orders/TO-555123`);
  await teach.locator('[data-teach="order-number"]').click();
  // The number alone; its label is in a box of its own.
  await store.click('b');
  await expect(status).toContainText('TO-555123');
  // The line is found from the product link clicked in it.
  await teach.locator('[data-teach="order-line"]').click();
  await store.click('text=Hand saw, 20 inch');
  await expect(status).toContainText('Order line picked');
  await teach.locator('[data-teach="order-quantity"]').click();
  await store.click('.qty');
  await expect(status).toContainText('Quantity picked: 2');
  await teach.locator('[data-teach="next"]').click();
  await expect(status).toContainText('Order details done');

  // Step 2: the first product page. Nothing is picked for the ID or picture until the person does.
  await store.goto(`${SHOP}/tool/cordless-drill/T-10001`);
  await teach.locator('[data-teach="read"]').click();
  await expect(teach.locator('.teach-id')).toContainText('Not picked yet');
  await expect(teach.locator('[data-teach="next"]')).toBeDisabled();
  await pickId('10001');
  await pick('title', 'h1');
  // A click on just the dollars picks the whole price.
  await pick('price', '#buy-box .whole');
  await expect(status).toContainText('Price picked: $99.00');
  // Narrower and Wider move the pick in and out again.
  await teach.locator('[data-teach="narrower"]').click();
  await expect(status).toContainText('Price picked: 99');
  await teach.locator('[data-teach="wider"]').click();
  await expect(status).toContainText('Price picked: $99.00');
  await pick('image', '#hero');
  await expect(teach).toContainText('Cordless Drill');
  await expect(teach).toContainText('$99.00');
  // Each product page asks for the product to be added to the cart, for the cart step.
  await expect(teach).toContainText('Before you click Next, add this product to your cart.');
  await teach.locator('[data-teach="next"]').click();

  // Step 3: a different product. The picks read it without picking again.
  await store.goto(`${SHOP}/tool/claw-hammer/T-10002`);
  await teach.locator('[data-teach="read"]').click();
  await expect(teach).toContainText('Claw Hammer');
  await expect(teach).toContainText('$19.50');
  // Highlighting picks just the highlighted words, not the whole "Item # 10002" box.
  const highlightId = async (words) => {
    await teach.locator('[data-teach="pick-id"]').click();
    await expect(status).toContainText('highlight');
    const box = await store.evaluate((words) => {
      const node = document.getElementById('item-number').firstChild;
      const range = document.createRange();
      const at = node.textContent.indexOf(words);
      range.setStart(node, at);
      range.setEnd(node, at + words.length);
      const { left, right, top, height } = range.getBoundingClientRect();
      return { left, right, y: top + height / 2 };
    }, words);
    await store.mouse.move(box.left + 1, box.y);
    await store.mouse.down();
    await store.mouse.move(box.right - 1, box.y, { steps: 5 });
    await store.mouse.up();
  };
  // Whatever is picked is the ID, read from the page, whether or not the address holds it.
  await highlightId('Item');
  await expect(status).toContainText('Product ID picked: Item');
  // This one is in the address too, so search results and orders can name products by it.
  await highlightId('10002');
  await expect(status).toContainText('Product ID picked: 10002');
  assert.equal(new URL(store.url()).pathname, '/tool/claw-hammer/T-10002');
  await teach.locator('[data-teach="next"]').click();
  await expect(status).toContainText('Product pages done');

  // Step 4: the cart, with both products in it and one quantity changed, then save.
  await store.goto(`${SHOP}/cart`);
  await teach.locator('[data-teach="cart-rows"]').click();
  await store.click('text=Cordless Drill');
  await store.click('text=Claw Hammer');
  await expect(status).toContainText('2 products found in the cart');
  // A quantity still at 1 doesn't pass: one must have been changed.
  await teach.locator('[data-teach="cart-quantity"]').click();
  await store.click('li:nth-child(2) .qty');
  await expect(status).toContainText('Quantity picked: 1');
  await teach.locator('[data-teach="save"]').click();
  await expect(teach.locator('.field-error')).toContainText('That quantity is 1');
  await teach.locator('[data-teach="cart-quantity"]').click();
  await store.click('li:nth-child(1) .qty');
  await expect(status).toContainText('Quantity picked: 3');
  // Each kind of page's addresses are listed in plain words, and any page can be checked.
  await expect(teach.locator('.teach-addresses')).toContainText('Order details');
  await store.goto(`${SHOP}/orders/TO-555123`);
  await teach.locator('[data-teach="check-page"]').click();
  await expect(status).toContainText("read as an order's details");
  await store.goto(`${SHOP}/tool/cordless-drill/T-10001`);
  await teach.locator('[data-teach="check-page"]').click();
  await expect(status).toContainText('read as a product page');
  await store.goto(`${SHOP}/search?q=tools`);
  await teach.locator('[data-teach="check-page"]').click();
  await expect(status).toContainText('not read');
  await teach.locator('#teach-name').fill('Tool Shop');
  await teach.locator('[data-teach="save"]').click();
  await expect(status).toContainText('Tool Shop saved');

  const saved = await worker.evaluate(async () => (await chrome.storage.local.get('state')).state);
  assert.equal(saved.storeFiles.length, 1);
  // The order number's label came from the box beside it.
  assert.match(saved.storeFiles[0], /"idInText": "Order\\\\s\*#/);
  await expect
    .poll(() =>
      worker.evaluate(async () =>
        (await chrome.scripting.getRegisteredContentScripts()).map((s) => s.id),
      ),
    )
    .toContain('oqm-stores');

  // The saved store reads new pages of the shop on its own.
  const read = () =>
    worker.evaluate(
      (id) => chrome.tabs.sendMessage(id, { type: 'CATALOG_PRODUCTS' }).catch(() => null),
      storeTab,
    );
  // The tab open when the store was saved knows it straight away, without a reload.
  await expect.poll(async () => (await read())?.data?.site).toBe('web_tools_example');
  await store.goto(`${SHOP}/tool/cordless-drill/T-10001`);
  await expect
    .poll(async () => (await read())?.data?.products?.[0])
    .toMatchObject({
      source: 'web_tools_example',
      productId: '10001',
      title: 'Cordless Drill',
      priceText: '$99',
    });
  // Its cart lists both products with their quantities; search results are not read.
  await store.goto(`${SHOP}/cart`);
  await expect
    .poll(async () => (await read())?.data?.products?.map((p) => [p.productId, p.quantity]))
    .toEqual([
      ['10001', 3],
      ['10002', 1],
    ]);
  await store.goto(`${SHOP}/search?q=tools`);
  await store.waitForTimeout(500);
  assert.deepEqual((await read())?.data?.products, []);
  // Still teaching: the order page is read, but not saved to the purchase inbox.
  await store.goto(`${SHOP}/orders/TO-555123`);
  await store.waitForTimeout(500);
  const whileTeaching = await worker.evaluate(
    (id) => chrome.tabs.sendMessage(id, { type: 'SCAN_NOW' }),
    storeTab,
  );
  assert.match(whileTeaching.data?.message ?? '', /Teach this store is open/);
  assert.deepEqual(
    await worker.evaluate(async () => (await chrome.storage.local.get('state')).state.purchases),
    {},
  );
  await teach.locator('[data-teach="close"]').click();
  const scanned = await worker.evaluate(
    (id) => chrome.tabs.sendMessage(id, { type: 'SCAN_NOW' }),
    storeTab,
  );
  assert.deepEqual(
    { kind: scanned.data?.kind, count: scanned.data?.count },
    { kind: 'order-detail', count: 1 },
  );
  // The cart read earlier is in the inbox too, so the order is found by its number.
  const purchase = await worker.evaluate(async () => {
    const { state } = await chrome.storage.local.get('state');
    return Object.values(state.purchases).find((p) => p.orderId === 'TO-555123');
  });
  assert.equal(purchase.orderId, 'TO-555123');
  assert.deepEqual(
    [purchase.lines[0].product.productId, purchase.lines[0].product.quantity],
    ['10003', 2],
  );

  // Settings → Stores lists it, and Remove takes it away again.
  const settings = await context.newPage();
  settings.on('dialog', (dialog) => dialog.accept());
  await settings.goto(`chrome-extension://${extensionId}/app.html#stores`);
  await expect(settings.locator('#added-stores')).toContainText('Tool Shop');
  await expect(settings.locator('#store-template')).toHaveAttribute('href', 'store-template.jsonc');
  const storeText = await worker.evaluate(
    async () => (await chrome.storage.local.get('state')).state.storeFiles[0],
  );
  await settings.locator('[data-action="remove-store"]').click();
  await expect(settings.locator('#added-stores')).not.toContainText('Tool Shop');
  await expect
    .poll(() =>
      worker.evaluate(async () =>
        (await chrome.scripting.getRegisteredContentScripts()).map((s) => s.id),
      ),
    )
    .not.toContain('oqm-stores');

  // A sidebar the browser closed while asking for access carries on when opened again: a store
  // being saved is saved, and teaching that was starting starts.
  const leaveNote = (note) =>
    panel.evaluate(async (note) => {
      const { id } = await chrome.windows.getCurrent();
      await chrome.storage.session.set({
        accessNote: {
          windowId: id,
          at: Date.now(),
          origins: ['https://www.tools.example/*'],
          ...note,
        },
      });
    }, note);
  await leaveNote({ text: storeText, name: 'Tool Shop' });
  await panel.reload();
  await expect(panel.locator('#status')).toContainText('Tool Shop saved');
  await expect(settings.locator('#added-stores')).toContainText('Tool Shop');
  await leaveNote({ host: 'www.tools.example' });
  await panel.reload();
  await expect(teach).toBeVisible();
  await expect(status).toContainText(/./);

  assert.deepEqual(errors, []);
  console.log(
    'PASS: Teach this store on an order, two product pages and a cart; saved store reads pages and receipts; Stores page lists and removes it.',
  );
} finally {
  await context.close();
}
