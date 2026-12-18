import { expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { pageProducts } from './page-products.mjs';

/** Uses the same isolated browser and in-memory server as the receipt tests. */
export async function testSidebar({ context, worker, amazon, extensionId }) {
  // The default storage block, the same setting in the sidebar and Connection settings. These
  // tests start without one and put back the receipt tests' one at the end.
  const setDefaultBlock = (value) =>
    worker.evaluate(async (value) => {
      const { state } = await chrome.storage.local.get('state');
      state.settings.purchaseBlock = value;
      await chrome.storage.local.set({ state });
    }, value);
  await setDefaultBlock('');
  const catalog = [
    { asin: 'B087654321', title: 'AA Battery Pack of 12', quantity: 1 },
    { asin: 'B022222222', title: 'Desktop Stapler', quantity: 3 },
    { asin: 'B011111111', title: 'Mechanical Pencils, Pack of 12', quantity: 1 },
  ];
  const writesBefore = await worker.evaluate(() => {
    const total = { value: 42, unit: { string: 'units' } };
    fixtureItems.get('111111111111111111111111').stats = {
      total,
      storageBlockStats: { '777777777777777777777777': { total } },
    };
    fixtureItems.set('333333333333333333333333', {
      id: '333333333333333333333333',
      name: 'Mechanical pencil',
      unit: { string: 'units' },
      attributes: { department: 'Science' },
      stats: { total },
      associatedLinks: [],
    });
    // Observe, but do not replace, the native open operation.
    const nativeOpen = chrome.sidePanel.open.bind(chrome.sidePanel);
    globalThis.fixturePanelOpened = false;
    globalThis.fixturePanelError = '';
    chrome.sidePanel.open = async (options) => {
      try {
        await nativeOpen(options);
        fixturePanelOpened = true;
      } catch (error) {
        fixturePanelError = error.message;
        throw error;
      }
    };
    return fixtureWrites.length;
  });
  await context.unroute('https://www.amazon.com/**');
  await context.route('https://www.amazon.com/**', (route) => {
    const url = new URL(route.request().url());
    const current = catalog.find((p) => url.pathname.includes(p.asin));
    const body = url.pathname.startsWith('/gp/cart')
      ? `<div id="sc-active-cart">${catalog
          .map(
            (p) =>
              `<div class="sc-list-item" data-asin="${p.asin}"><span class="sc-product-title">${p.title}</span><select name="quantity"><option value="${p.quantity}" selected>${p.quantity}</option></select></div>`,
          )
          .join('')}</div>`
      : current
        ? `<h1><span id="productTitle">${current.title}</span></h1><input id="ASIN" value="${current.asin}">`
        : catalog
            .map(
              (p) =>
                `<article data-component-type="s-search-result" data-asin="${p.asin}"><a href="/dp/${p.asin}"><h2>${p.title}</h2></a></article>`,
            )
            .join('');
    return route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><title>Amazon catalog fixture</title></head><body><main>${body}</main></body></html>`,
    });
  });
  // The sidebar opens by itself, on the first click, on sites it was used on.
  await worker.evaluate(async () => {
    const { state } = await chrome.storage.local.get('state');
    await chrome.storage.local.set({ state: { ...state, sidebarSites: ['www.amazon.com'] } });
  });
  // Search results are not read: the extension works on item, cart and order pages only.
  await amazon.goto('https://www.amazon.com/s?k=lab+supplies');
  await expect(amazon.locator('[data-component-type="s-search-result"]')).toHaveCount(3);
  await expect.poll(() => pageProducts(worker, amazon)).toEqual([]);
  // A cart lists each of its products, with the cart's quantity.
  await amazon.goto('https://www.amazon.com/gp/cart/view.html');
  await expect.poll(() => pageProducts(worker, amazon)).toEqual(catalog.map((p) => p.title));
  const amazonTabId = await worker.evaluate(
    async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0].id,
  );
  await amazon.locator('.sc-product-title').first().click();
  await expect
    .poll(() => worker.evaluate(() => fixturePanelOpened || fixturePanelError))
    .toBe(true);

  // Headless Chromium does not expose native panel rendering as a Playwright page.
  // Open the identical panel document and supply the already-observed Amazon tab ID.
  const panel = await context.newPage();
  const errors = [];
  panel.on('pageerror', (error) => errors.push(error.message));
  await panel.addInitScript((id) => {
    chrome.tabs.query = async () => [{ id }];
  }, amazonTabId);
  await panel.setViewportSize({ width: 390, height: 920 });
  await panel.goto(`chrome-extension://${extensionId}/sidebar.html`);
  // A cart's products are items: the Items tab stays in view, and nothing goes to the inbox.
  await expect(panel.getByRole('tab', { name: 'Items' })).toHaveAttribute('aria-selected', 'true');
  assert.ok(
    !(
      await worker.evaluate(async () =>
        Object.values((await chrome.storage.local.get('state')).state?.purchases ?? {}),
      )
    ).some((p) => p.sourceUrl.includes('/gp/cart')),
    'carts must not be added to the purchase inbox',
  );
  // A cart with several products lists them all; Open shows one in full, as on its item page.
  await expect(panel.locator('#progress')).toContainText('3 of 3 checked');
  await expect(panel.locator('#products')).toHaveCount(0);
  await expect(panel.getByRole('heading', { name: 'AA Battery Pack of 12' })).toBeVisible();
  await expect(panel.locator('#details')).toContainText('On hand: 42 units');
  await expect(panel.locator('#details')).toContainText('Desktop Stapler');
  await expect(panel.locator('#details')).toContainText('Quantity 3 · Not in OQM');
  await panel.getByRole('button', { name: 'Open Desktop Stapler' }).click();
  await expect(panel.getByRole('heading', { name: 'Desktop Stapler' })).toBeVisible();
  await expect(panel.locator('#create-form')).toBeVisible();
  await panel.getByRole('button', { name: /All 3 cart items/ }).click();
  await expect(panel.locator('#progress')).toContainText('3 of 3 checked');
  assert.equal(
    await worker.evaluate(() => fixtureWrites.length),
    writesBefore,
    'browsing must be read-only',
  );

  // The toolbar button opens this panel directly; there is no popup.
  assert.deepEqual(
    await worker.evaluate(async () => [
      await chrome.action.getPopup({}),
      (await chrome.sidePanel.getPanelBehavior()).openPanelOnActionClick,
    ]),
    ['', true],
    'toolbar click must open the sidebar',
  );
  // A page with products opens on the Items tab's This item page.
  await expect(panel.getByRole('tab', { name: 'Items' })).toHaveAttribute('aria-selected', 'true');
  await expect(panel.getByRole('tab', { name: 'This item' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  // The banner shows the login instead of a Login button once OQM accepted the credentials.
  await expect(panel.locator('#connection')).toContainText('Logged in as ');
  await expect(panel.locator('#login')).toBeHidden();
  // The Settings menu holds quick settings, Log out and feedback.
  await panel.getByRole('button', { name: 'Settings', exact: true }).click();
  for (const name of ['Connection Settings', 'All settings', 'Send feedback', 'Log out'])
    await expect(panel.getByRole('button', { name, exact: true })).toBeVisible();
  await panel.keyboard.press('Escape');
  await expect(panel.locator('#settings-menu')).toBeHidden();
  // A supported store: nothing to teach or request.
  await expect(panel.locator('#request-integration')).toBeHidden();
  await expect(panel.locator('#teach')).toBeHidden();
  // The Purchase inbox tab has the inbox and CSV buttons.
  await panel.getByRole('tab', { name: /^Purchase Inbox/ }).click();
  for (const name of [
    'Full page',
    'Add Receipt by Hand',
    'Import Purchase Inbox',
    'Export Purchase Inbox',
  ])
    await expect(panel.getByRole('button', { name, exact: true })).toBeVisible();

  // Full page reuses the app tab the receipt tests left open.
  const appUrl = `chrome-extension://${extensionId}/app.html`;
  const app = context.pages().find((p) => p.url().startsWith(appUrl));
  assert.ok(app, 'the receipt tests leave the app page open');
  const pageCount = context.pages().length;
  await panel.getByRole('button', { name: 'Full page', exact: true }).click();
  await expect(app).toHaveURL(`${appUrl}#review`);
  assert.equal(context.pages().length, pageCount, 'the open app tab must be reused');
  // With no app tab open, Full page opens one.
  await app.close();
  const inboxTab = context.waitForEvent('page');
  await panel.getByRole('button', { name: 'Full page', exact: true }).click();
  const inbox = await inboxTab;
  await expect(inbox).toHaveURL(`${appUrl}#review`);
  // All settings opens User Preferences in that same app tab.
  await panel.getByRole('button', { name: 'Settings', exact: true }).click();
  await panel.getByRole('button', { name: 'All settings', exact: true }).click();
  await expect(inbox).toHaveURL(`${appUrl}#preferences`);
  await expect(inbox.getByRole('heading', { name: 'User Preferences' })).toBeVisible();
  await expect(inbox.getByLabel('Color mode')).toHaveValue('system');
  // Auto-open is on by default, so it remembers the store website the sidebar is used on.
  const savedState = () =>
    worker.evaluate(async () => (await chrome.storage.local.get('state')).state);
  // Refresh inventory from OQM is in the sidebar's Settings menu.
  const refreshInventory = async () => {
    await panel.getByRole('button', { name: 'Settings', exact: true }).click();
    await panel.getByRole('button', { name: 'Refresh inventory from OQM' }).click();
  };
  const autoOpen = inbox.getByRole('radio', { name: 'Yes, on the checked websites below' });
  await expect(autoOpen).toBeChecked();
  assert.equal((await savedState()).autoOpen, undefined);
  await panel.getByRole('tab', { name: 'Items' }).click();
  await refreshInventory();
  await expect(panel.locator('#progress')).toContainText('3 of 3 checked');
  await expect.poll(async () => (await savedState()).sidebarSites).toEqual(['www.amazon.com']);
  await inbox.reload();
  await inbox.goto(`${appUrl}#help`);
  await expect(inbox.getByRole('heading', { name: 'Help topics' })).toBeVisible();
  await inbox.goto(`${appUrl}#preferences`);
  await expect(inbox.getByRole('heading', { name: 'User Preferences' })).toBeVisible();
  // Unchecking a website blocks it, and keeps it off even when the sidebar is used there again.
  const amazonSite = inbox.getByRole('checkbox', { name: 'www.amazon.com' });
  await amazonSite.uncheck();
  await expect.poll(async () => (await savedState()).sidebarSites).toEqual([]);
  await expect
    .poll(async () => (await savedState()).sidebarBlockedSites)
    .toEqual(['www.amazon.com']);
  await refreshInventory();
  await expect(panel.locator('#progress')).toContainText('3 of 3 checked');
  await expect.poll(async () => (await savedState()).sidebarSites).toEqual([]);
  // The filter hides websites that don't match.
  await inbox.getByLabel('Filter websites').fill('example');
  await expect(amazonSite).toBeHidden();
  await inbox.getByLabel('Filter websites').fill('');
  // Checking it again unblocks it.
  await amazonSite.check();
  await expect.poll(async () => (await savedState()).sidebarBlockedSites).toEqual([]);
  await expect.poll(async () => (await savedState()).sidebarSites).toEqual(['www.amazon.com']);
  await inbox.getByRole('radio', { name: 'No, only when I open it' }).check();
  await expect.poll(async () => (await savedState()).autoOpen).toBe(false);
  // Right-click search is on by default; its website list can be limited and emptied again.
  const searchMenu = inbox.getByRole('switch', {
    name: 'Search OQM for selected text from the right-click menu',
  });
  await expect(searchMenu).toBeChecked();
  await searchMenu.uncheck();
  await expect.poll(async () => (await savedState()).searchMenu).toBe(false);
  await searchMenu.check();
  await expect.poll(async () => (await savedState()).searchMenu).toBe(true);
  await inbox.getByLabel('Add a website').fill('https://Example.com/page');
  await inbox.getByRole('button', { name: 'Add website' }).click();
  await expect(inbox.getByRole('button', { name: 'Remove example.com' })).toBeVisible();
  assert.deepEqual((await savedState()).searchMenuSites, ['example.com']);
  await inbox.getByRole('button', { name: 'Remove example.com' }).click();
  await expect(inbox.getByText('No websites listed, so it shows on every website.')).toBeVisible();
  // Choosing the menu item hands the selected text to the sidebar, which searches OQM for it.
  await worker.evaluate(() => chrome.storage.session.set({ menuSearch: { query: 'pencil' } }));
  await expect(panel.getByRole('tab', { name: 'Items' })).toHaveAttribute('aria-selected', 'true');
  await expect(panel.getByRole('tab', { name: 'Search OQM' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(panel.locator('#oqm-search')).toHaveValue('pencil');
  await expect(panel.locator('#oqm-search-results')).toContainText('Mechanical pencil');
  await expect(panel.locator('#status')).toContainText('found for "pencil"');
  await inbox
    .getByRole('switch', { name: 'Search OQM for selected text from the right-click menu' })
    .uncheck();
  await expect.poll(async () => (await savedState()).searchMenu).toBe(false);
  await inbox.close();

  // The purchase inbox holds only orders from details pages: the item page has no add
  // button, and the sidebar lists no cart.
  await expect(panel.getByRole('button', { name: 'Add to purchase inbox' })).toHaveCount(0);
  await panel.getByRole('tab', { name: /^Purchase Inbox/ }).click();
  await expect(panel.locator('#inbox-list')).not.toContainText('CART-');
  // The full page keeps Received Orders in a drop-down, which can be deleted.
  const reviewTab = context.waitForEvent('page');
  await panel.getByRole('button', { name: 'Full page', exact: true }).click();
  const review = await reviewTab;
  await expect(review.locator('#purchase-history > summary')).toContainText('Received Orders');
  await review.close();

  await panel.getByRole('tab', { name: 'Items' }).click();
  await panel.getByRole('tab', { name: 'This item' }).click();
  // An item page shows that one item in full: its stock and where it is stored.
  await amazon.goto('https://www.amazon.com/dp/B087654321');
  await expect(panel.getByRole('heading', { name: 'AA batteries', exact: true })).toBeVisible();
  await expect(panel.locator('#details')).toContainText('42 units');
  await expect(panel.locator('#details')).toContainText('Science lab / Drawer 2');
  await expect(panel.locator('#details')).toContainText('North wall cabinet');
  await amazon.goto('https://www.amazon.com/dp/B022222222');
  await expect(panel.locator('#create-form')).toBeVisible();
  await panel.locator('#create-form summary').click();
  // Earlier receipt tests have already added purchased stock.
  const stockBefore = await worker.evaluate(() => fixtureStock.length);
  // No storage block is preselected; 0 packages adds no stock, so none is needed.
  await expect(panel.locator('#create-form [name=block]')).toHaveValue('');
  await panel.locator('#create-form [name=quantity]').fill('0');
  await panel.locator('#create-form').getByRole('button', { name: 'Add to OQM' }).click();
  await expect(panel.locator('#status')).toHaveText('Saved Desktop Stapler.');
  assert.equal(await worker.evaluate(() => fixtureStock.length), stockBefore);
  const newItem = await worker.evaluate(() =>
    [...fixtureItems.values()].find((item) => item.name === 'Desktop Stapler'),
  );
  assert.ok(newItem);
  assert.deepEqual(newItem.storageBlocks, []);
  // Nothing the extension uses for itself is stored in OQM; the product's code is.
  assert.ok(!JSON.stringify(newItem).match(/oqm-?cart|"incoming"/i));
  assert.ok(newItem.identifiers.some((id) => id.value === 'B022222222'));
  await expect(panel.locator('#details')).not.toContainText('orders');
  await expect(panel.locator('#details')).toContainText('Unavailable');
  await amazon.goto('https://www.amazon.com/dp/B011111111');
  await expect(panel.locator('#details')).toContainText('No OQM items match this product page');
  await panel.getByRole('button', { name: 'Find an existing OQM item' }).click();
  await expect(panel.locator('#page-search')).toBeVisible();
  await panel.locator('#oqm-search').fill('Mechanical');
  await panel.getByRole('button', { name: 'Search OQM', exact: true }).click();
  await panel.locator('.link-form input[name=quantity]').fill('2');
  await panel.locator('.link-form [name=block]').selectOption('777777777777777777777777');
  await panel.getByRole('button', { name: 'Link this OQM item' }).click();
  await expect(panel.locator('#status')).toContainText('Saved Mechanical pencil. Added 2.');
  // Exactly the 2 asked for go into the chosen storage block, with no package-size arithmetic.
  assert.deepEqual((await worker.evaluate(() => fixtureStock)).slice(stockBefore), [
    {
      itemId: '333333333333333333333333',
      type: 'ADD_AMOUNT',
      toBlock: '777777777777777777777777',
      amount: { value: 2, unit: { string: 'units' }, scale: 'ABSOLUTE' },
    },
  ]);
  // A linked item can have more stock added to any block. With no default storage block, none is
  // preselected, even the one used last, so the fields start open; the summary says what will be added.
  await expect(panel.locator('#stock-form .stock-summary')).toContainText('Adds 1 to');
  await expect(panel.locator('#stock-form .stock-edit')).toHaveAttribute('open', '');
  await expect(panel.locator('#stock-form [name=block]')).toHaveValue('');
  await panel.locator('#stock-form [name=quantity]').fill('1');
  await panel.locator('#stock-form [name=block]').selectOption('888888888888888888888888');
  await panel.locator('#stock-form').getByRole('button', { name: 'Add to OQM' }).click();
  await expect(panel.locator('#status')).toContainText('Added 1 to Mechanical pencil.');
  assert.deepEqual(await worker.evaluate(() => fixtureStock.at(-1).amount.value), 1);
  assert.equal(
    await worker.evaluate(() => fixtureStock.at(-1).toBlock),
    '888888888888888888888888',
  );
  // With no default storage block it is chosen every time, whichever was used last.
  const block = panel.locator('#stock-form [name=block]');
  await expect(block).toHaveValue('');
  await setDefaultBlock('888888888888888888888888');
  await expect(block).toHaveValue('888888888888888888888888');
  // A default block that no longer exists on the server is not offered.
  await setDefaultBlock('999999999999999999999999');
  await expect(block).toHaveValue('');
  await setDefaultBlock('');
  const pencil = await worker.evaluate(() => fixtureItems.get('333333333333333333333333'));
  assert.equal(pencil.stats.total.value, 42);
  assert.equal(pencil.attributes.department, 'Science');
  assert.ok(pencil.identifiers.some((id) => id.value === 'B011111111'));
  const writesAfter = await worker.evaluate(() => fixtureWrites.length);
  await refreshInventory();
  await expect(panel.locator('#stock-form')).toBeVisible();
  assert.equal(
    await worker.evaluate(() => fixtureWrites.length),
    writesAfter,
    'refresh must not write again',
  );

  // Navigation and variant changes must replace the displayed ASIN, not stale data.
  await amazon.goto('https://www.amazon.com/dp/B022222222');
  await expect(panel.locator('#details')).toContainText('Desktop Stapler');
  await amazon.evaluate(() => {
    document.querySelector('#ASIN').setAttribute('value', 'B033333333');
    document.querySelector('#productTitle').textContent = 'Red stapler';
  });
  await expect(panel.locator('#details')).toContainText('B033333333');
  await expect(panel.locator('#create-form')).toBeVisible();
  await panel.getByRole('button', { name: 'Find an existing OQM item' }).click();
  await panel.locator('#oqm-search').fill('No such inventory item');
  await panel.getByRole('button', { name: 'Search OQM', exact: true }).click();
  await expect(panel.locator('#status')).toContainText(
    'No OQM items match "No such inventory item"',
  );
  await panel.getByRole('tab', { name: 'This item' }).click();

  // A cart lists each product with the cart's quantity.
  await amazon.goto('https://www.amazon.com/gp/cart/view.html');
  await expect(panel.locator('#details')).toContainText('Quantity 3');

  await worker.evaluate(() => {
    const original = globalThis.fetch;
    globalThis.fetch = async (...args) => {
      if (String(args[0]).includes('/inventory/item')) throw new Error('Simulated offline');
      return original(...args);
    };
  });
  await refreshInventory();
  await expect(panel.locator('#error')).toContainText("Can't reach the OQM server");
  await expect(panel.locator('#create-form')).toHaveCount(0);

  // Integrations can be requested, and stores taught, only on unsupported websites.
  await expect(panel.locator('#request-integration')).toBeHidden();
  await context.route('https://www.example.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><h1>Another shop</h1>' }),
  );
  await amazon.goto('https://www.example.com/product/1');
  await expect(panel.locator('#request-integration')).toBeEnabled();
  await expect(panel.locator('#teach')).toBeVisible();
  const order = '111-2222222-3333333';
  let orderLines = '';
  await context.unroute('https://www.amazon.com/**');
  await context.route('https://www.amazon.com/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><body><div id="orderDetails"><h1>Order Details</h1><p>Order # ${order}</p>${orderLines}</div></body></html>`,
    }),
  );
  await amazon.goto(`https://www.amazon.com/gp/your-account/order-details?orderID=${order}`);
  // A supported store's page without a product says the store was recognized.
  await expect(panel.locator('#status')).toHaveText(
    "Open an item, your cart or an order's details on Amazon to see it here.",
  );
  await expect(panel.locator('#request-integration')).toBeHidden();

  // A page with no products stays on the Items tab.
  await expect(panel.getByRole('tab', { name: 'Items' })).toHaveAttribute('aria-selected', 'true');
  // An order's details open in the inbox for review, where a product can be left out.
  const orderLine = (asin, title, qty) =>
    `<div data-testid="order-item"><a href="/dp/${asin}">${title}</a> ${qty} <span data-testid="item-price">$4.50</span></div>`;
  orderLines =
    orderLine('B0ORDER001', 'Ballpoint Pens, 10 Count', 'Qty: 2') +
    orderLine('B0ORDER002', 'Recommended Stapler', '');
  await amazon.reload();
  await expect(panel.getByRole('tab', { name: /Purchase Inbox/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const orderReview = panel.locator('article.order').first();
  await expect(orderReview).toContainText(order);
  await expect(orderReview.getByRole('button', { name: 'Add to OQM' })).toBeVisible();
  // Without a default storage block, the order has its own choice of block; with one, it goes there.
  await expect(orderReview.locator('.order-block select')).toHaveValue('');
  await orderReview.locator('.order-block select').selectOption('777777777777777777777777');
  await setDefaultBlock('888888888888888888888888');
  await expect(orderReview.locator('.order-block')).toHaveCount(0);
  await setDefaultBlock('');
  await orderReview.getByRole('button', { name: 'Leave out Recommended Stapler' }).click();
  await expect(
    orderReview.getByRole('button', { name: 'Put back Recommended Stapler' }),
  ).toBeVisible();
  // Dismissed, it stays out of the inbox when its page is opened again, but can be put back.
  panel.once('dialog', (dialog) => dialog.accept());
  await orderReview.getByRole('button', { name: 'Dismiss order' }).click();
  await expect(panel.locator('#order-note')).toContainText('You dismissed this order.');
  await panel.getByRole('button', { name: 'Review It Again' }).click();
  await expect(orderReview).toContainText(order);
  await expect(panel.locator('#order-note')).toBeHidden();
  // The same order typed in by hand is flagged, with a banner on every tab, for the person to
  // choose what to do.
  await panel.evaluate(async (orderId) => {
    const { state } = await chrome.storage.local.get('state');
    const first = Object.values(state.purchases).find((p) => p.orderId === orderId);
    const key = first.key + '#2';
    const duplicate = { key: first.key, products: [first.lines[0].product.title] };
    state.purchases[key] = { ...structuredClone(first), key, typed: true, duplicate };
    await chrome.storage.local.set({ state });
  }, order);
  await panel.getByRole('tab', { name: 'Items' }).click();
  await expect(panel.locator('#duplicate-banner')).toContainText('same number as another order');
  await panel.getByRole('button', { name: 'Take a Look' }).click();
  await expect(panel.getByText('waiting in this inbox').first()).toBeVisible();
  panel.once('dialog', (dialog) => dialog.accept());
  await panel
    .locator('.duplicate-copy', { hasText: 'This order' })
    .locator('.duplicate-trash')
    .click();
  await panel.getByRole('button', { name: 'Save changes' }).click();
  await expect(panel.locator('#duplicate-banner')).toBeHidden();
  await expect(panel.locator('article.order', { hasText: order })).toHaveCount(1);
  await panel.getByRole('tab', { name: 'Items' }).click();

  // A product page with no readable product says so, in the sidebar and in a page corner.
  await amazon.goto('https://www.amazon.com/dp/B033333333');
  await expect(panel.locator('#status')).toHaveText(
    "Recognized Amazon, but couldn't read the item on this page. Wait for it to finish loading, or reload the tab.",
  );
  await expect(amazon.locator('#oqm-missing-item')).toBeVisible({ timeout: 15000 });

  // Log out (in the Settings menu) forgets the credentials; Login then goes straight to the
  // Keycloak sign-in page.
  const logOut = async () => {
    await panel.getByRole('button', { name: 'Settings', exact: true }).click();
    await panel.getByRole('button', { name: 'Log out', exact: true }).click();
  };
  await logOut();
  await expect(panel.locator('#status')).toContainText('Logged out');
  await expect(panel.locator('#connection')).toContainText('Not logged in');
  const signIns = await worker.evaluate(() => fixtureAuthUrls.length);
  await panel.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(panel.locator('#status')).toContainText('Logged in as');
  await expect(panel.locator('#connection')).toContainText('Logged in as');
  assert.equal(await worker.evaluate(() => fixtureAuthUrls.length), signIns + 1);
  await logOut();
  await expect(panel.locator('#connection')).toContainText('Not logged in');
  const setOrigin = (origin) =>
    worker.evaluate(async (origin) => {
      const { state } = await chrome.storage.local.get('state');
      state.settings.origin = origin;
      await chrome.storage.local.set({ state });
    }, origin);
  const savedOrigin = await worker.evaluate(
    async () => (await chrome.storage.local.get('state')).state.settings.origin,
  );
  // The server address always has a value: an emptied one goes back to the default.
  await setOrigin('https://other.example.com');
  await expect(panel.locator('#connection .server')).toContainText('https://other.example.com');
  await setOrigin('');
  await expect(panel.locator('#connection .server')).toContainText('https://10.1.6.27');
  // A server not set up for the extension opens Connection Settings in the sidebar.
  await worker.evaluate(() => {
    globalThis.fixtureFetch = fetch;
    globalThis.fetch = async (input, init) =>
      new URL(String(input)).pathname.endsWith('/auth')
        ? new Response('', { status: 400 })
        : fixtureFetch(input, init);
  });
  await panel.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(panel.locator('#error')).toContainText('SIGN-07');
  await worker.evaluate(() => (globalThis.fetch = fixtureFetch));
  await expect(panel.locator('#panel-connection')).toBeVisible();
  await expect(panel.locator('#panel-item')).toBeHidden();
  await expect(panel.locator('#origin')).toHaveValue('https://10.1.6.27');
  await expect(panel.locator('#panel-connection')).toContainText(
    'Leave blank to choose a database each time.',
  );
  await panel.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(panel.locator('#panel-item')).toBeVisible();
  // Websites cannot load extension pages, so they cannot frame them to trick clicks.
  assert.equal(
    await amazon.evaluate(
      (url) =>
        fetch(url).then(
          () => 'loaded',
          () => 'blocked',
        ),
      `chrome-extension://${extensionId}/app.html`,
    ),
    'blocked',
  );
  await setOrigin(savedOrigin);
  // A server that cannot be reached (usually an untrusted certificate) opens Help in the full
  // page, with the problem in red at the top.
  await worker.evaluate(() => {
    globalThis.fixtureFetch = fetch;
    globalThis.fetch = async (input, init) => {
      if (new URL(String(input)).pathname.endsWith('/auth')) throw new TypeError('Failed to fetch');
      return fixtureFetch(input, init);
    };
  });
  await expect(panel.locator('#connection .server')).toContainText(savedOrigin);
  await panel.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(panel.locator('#error')).toContainText("Can't reach the server at this address");
  await expect
    .poll(() => context.pages().find((p) => p.url() === `${appUrl}#settings`))
    .toBeTruthy();
  const help = context.pages().find((p) => p.url() === `${appUrl}#settings`);
  await expect(help.locator('#help-problem')).toContainText(
    "Can't reach the server at this address",
  );
  await expect(help.getByRole('tab', { name: 'Help' })).toHaveAttribute('aria-selected', 'true');
  await help.close();
  await worker.evaluate(() => (globalThis.fetch = fixtureFetch));
  assert.equal(errors.length, 0, errors.join('\n'));
  await setDefaultBlock('888888888888888888888888');
  console.log(
    'PASS: native side-panel opening from Amazon, catalog matches, stock/locations, zero-stock creation, existing-item link/conversion, repeat refresh, tab navigation, variant change, offline safety, request integration, login/logout and app-tab reuse.',
  );
  await panel.close();
}
