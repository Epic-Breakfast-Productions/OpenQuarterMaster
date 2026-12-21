import { chromium, expect } from '@playwright/test';
import { mkdtemp } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { testSidebar } from './sidebar-test.mjs';
import { testEbay, testWalmartDetails } from './ebay-test.mjs';

const profile = await mkdtemp(join(tmpdir(), 'oqm-extension-test-'));
const extension = resolve('dist');
// Always use an isolated browser profile; never attach tests to a user's session.
const context = await chromium.launchPersistentContext(profile, {
  ...(process.env.OQM_TEST_BROWSER
    ? { executablePath: process.env.OQM_TEST_BROWSER }
    : { channel: 'chromium' }),
  headless: true,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  viewport: { width: 1280, height: 920 },
});
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const extensionId = new URL(worker.url()).hostname;
  // The manifest key keeps this the same in any folder; Keycloak's redirect address depends on it.
  assert.equal(extensionId, 'fafeaijngkbigimjfncccefdlgcbjnei');
  // In-memory OQM simulation inside the isolated test worker. No real OQM writes or purchases.
  await worker.evaluate(() => {
    globalThis.fixtureItems = new Map([
      [
        '111111111111111111111111',
        {
          id: '111111111111111111111111',
          name: 'AA batteries',
          unit: { string: 'units' },
          attributes: { department: 'Physics' },
          associatedLinks: [],
          keywords: ['lab'],
        },
      ],
    ]);
    globalThis.fixtureWrites = [];
    globalThis.fixtureStock = [];
    globalThis.fetch = async (input, init = {}) => {
      const url = new URL(String(input));
      if (url.origin !== 'https://10.1.6.27') throw new Error('Unexpected remote host');
      if (url.pathname.endsWith('/token'))
        return Response.json({
          access_token: 'fixture-token',
          expires_in: 300,
          refresh_token: 'fixture-refresh',
        });
      if (url.pathname.endsWith('/logout')) return new Response(null, { status: 204 });
      // The Keycloak sign-in page, loaded first to check the connection settings.
      if (url.pathname.endsWith('/auth')) return new Response('<html></html>');
      if (init.headers?.Authorization !== 'Bearer fixture-token')
        return new Response('', { status: 401 });
      if (url.pathname.endsWith('/interacting-entity/self'))
        return Response.json({ name: 'lab-user' });
      if (url.pathname.endsWith('/inventory/manage/db'))
        return Response.json([{ name: 'default', displayName: 'Default' }]);
      const storage = '/core/api/api/v1/db/default/inventory/storage-block/';
      if (url.pathname === storage.slice(0, -1)) {
        if (init.method === 'POST') {
          fixtureWrites.push({ method: 'POST', id: '999999999999999999999999' });
          return Response.json({ id: '999999999999999999999999', ...JSON.parse(init.body) });
        }
        return Response.json({
          results: [
            { id: '888888888888888888888888', label: 'Science lab' },
            { id: '777777777777777777777777', label: 'Drawer 2' },
          ],
        });
      }
      if (url.pathname.startsWith(storage)) {
        const id = url.pathname.slice(storage.length);
        return Response.json({
          id,
          label: id === '777777777777777777777777' ? 'Drawer 2' : 'Science lab',
          location: id === '777777777777777777777777' ? 'North wall cabinet' : '',
          parent: id === '777777777777777777777777' ? '888888888888888888888888' : null,
        });
      }
      // Like OQM, a price is an "amount" and a currency; anything else can't be read.
      if (typeof init.body === 'string' && /"flatPrice":\{(?!"amount":)/.test(init.body))
        return new Response('', { status: 400 });
      const base = '/core/api/api/v1/db/default/inventory/item';
      if (url.pathname === base) {
        if (init.method === 'POST') {
          const item = {
            ...JSON.parse(init.body),
            id: (fixtureItems.size + 1).toString(16).padStart(24, '0'),
          };
          fixtureItems.set(item.id, item);
          fixtureWrites.push({ method: 'POST', id: item.id });
          return Response.json(item);
        }
        const attr = url.searchParams.get('attributeKey'),
          name = url.searchParams.get('name')?.toLowerCase();
        const results = [...fixtureItems.values()].filter(
          (i) => (!attr || attr in i.attributes) && (!name || i.name.toLowerCase().includes(name)),
        );
        return Response.json({ results, numResultsForEntireQuery: results.length });
      }
      const transaction = url.pathname.match(/\/item\/([a-f\d]{24})\/stored\/transaction$/);
      if (transaction && init.method === 'POST') {
        const { toSubtract } = JSON.parse(init.body);
        if (toSubtract) {
          fixtureStock.splice(
            fixtureStock.findIndex((s) => s.storedId === toSubtract),
            1,
          );
          return Response.json({ id: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
        }
        // Like OQM, stock goes only into storage blocks listed on the item.
        const block = JSON.parse(init.body).toBlock;
        if (!fixtureItems.get(transaction[1])?.storageBlocks?.some((b) => b.storageBlock === block))
          return new Response('', { status: 400 });
        fixtureWrites.push({ method: 'STOCK', id: transaction[1] });
        fixtureStock.push({
          itemId: transaction[1],
          ...(JSON.parse(init.body).toAdd
            ? { storedId: String(fixtureWrites.length).padStart(24, 'c') }
            : {}),
          ...JSON.parse(init.body),
        });
        return Response.json({ id: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
      }
      // An item's stored stock, in one block or all: the whole amounts added, with their tags.
      const inBlock = url.pathname.match(
        /\/item\/([a-f\d]{24})(?:\/block\/([a-f\d]{24}))?\/stored$/,
      );
      if (inBlock)
        return Response.json({
          results: fixtureStock
            .filter(
              (s) =>
                s.itemId === inBlock[1] && (!inBlock[2] || s.toBlock === inBlock[2]) && s.toAdd,
            )
            .map((s) => ({ ...s.toAdd, id: s.storedId })),
        });
      if (url.pathname.startsWith(base + '/')) {
        const id = url.pathname.slice(base.length + 1),
          item = fixtureItems.get(id);
        if (!item) return new Response('', { status: 404 });
        if (init.method === 'PUT') {
          Object.assign(item, JSON.parse(init.body));
          fixtureWrites.push({ method: 'PUT', id });
        }
        return Response.json(item);
      }
      throw new Error('Unmocked API route: ' + url.pathname);
    };
    // Stands in for the person signing in on the Keycloak page.
    globalThis.fixtureAuthUrls = [];
    chrome.identity.launchWebAuthFlow = async ({ url }) => {
      fixtureAuthUrls.push(url);
      const params = new URL(url).searchParams;
      return `${params.get('redirect_uri')}?state=${params.get('state')}&code=fixture-code`;
    };
  });
  const products = [
    { asin: 'B012345678', title: 'USB-C Charging Cable', quantity: 1 },
    { asin: 'B087654321', title: 'AA Battery Pack of 12', quantity: 2 },
  ];
  let currentOrder = '123-1234567-1234567';
  let currentProducts = products;
  let currentKind = 'cart';
  const html = () =>
    `<!doctype html><html><head><title>Amazon fixture</title></head><body><main id="${currentKind === 'cart' ? 'sc-active-cart' : 'orderDetails'}"><h1>${currentKind === 'cart' ? 'Your cart' : 'Order Details'}</h1>${currentKind === 'cart' ? '' : `<p>Order # ${currentOrder}</p>`}${currentProducts.map((p) => `<div ${currentKind === 'cart' ? 'class="sc-list-item"' : 'data-testid="order-item"'} data-asin="${p.asin}" data-quantity="${p.quantity}"><a href="/dp/${p.asin}" class="sc-product-title">${p.title}</a><span data-testid="item-quantity">Qty: ${p.quantity}</span><span data-testid="item-price">$14.99</span></div>`).join('')}</main></body></html>`;
  await context.route('https://www.amazon.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: html() }),
  );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Local data imports a backup made by Export backup, replacing what this browser saved.
  await page.goto(`chrome-extension://${extensionId}/app.html#data`);
  await expect(page.getByRole('heading', { name: 'Backup' })).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#backup-file').setInputFiles({
    name: 'oqm-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        settings: {
          origin: 'https://10.1.6.27',
          database: '',
        },
        purchases: {},
        mappings: {},
      }),
    ),
  });
  await expect(page.locator('#feedback')).toContainText('Backup imported');
  await page.goto(`chrome-extension://${extensionId}/app.html#settings`);
  await expect(page.getByRole('heading', { name: 'Your OQM connection' })).toBeVisible();
  // The server is filled in, the realm and client are fixed, and the database comes after sign-in.
  assert.equal(await page.locator('#origin').inputValue(), 'https://10.1.6.27');
  assert.equal(await page.locator('#realm, #clientId').count(), 0);
  assert.equal(await page.locator('#database').inputValue(), '');
  await page.locator('#remember').check();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  // There is no default database until one is chosen.
  await expect(page.locator('#dialog-feedback')).toContainText(
    'Signed in as lab-user. No default database',
  );
  // The Keycloak client is public, so there is no client secret to enter.
  assert.equal(await page.locator('input[type="password"]').count(), 0);
  const state = () => worker.evaluate(async () => (await chrome.storage.local.get('state')).state);
  await page.locator('#database').selectOption('default');
  // Purchased stock needs a storage block, which can be listed once signed in. It is on the
  // Item management tab.
  await page.getByRole('tab', { name: 'Item management' }).click();
  await page.locator('#purchaseBlock').selectOption('888888888888888888888888');
  // Settings save as soon as they change; there is no Save button.
  await expect(page.locator('#dialog-feedback')).toHaveText('Saved.');
  await expect
    .poll(async () => (await state()).settings.purchaseBlock)
    .toBe('888888888888888888888888');
  assert.equal((await state()).settings.database, 'default');
  // Leaving the page and coming back keeps them.
  await page.getByRole('link', { name: 'User Preferences' }).click();
  await page.getByRole('link', { name: 'Connection Settings' }).click();
  await expect(page.locator('#purchaseBlock')).toHaveValue('888888888888888888888888');
  await page.getByRole('tab', { name: 'Connection', exact: true }).click();
  // Test connection checks each step and lists which worked.
  await page.getByRole('button', { name: 'Test connection' }).click();
  await expect(page.locator('#dialog-feedback')).toHaveText('Connection works: every step passed.');
  await page.getByText('Advanced', { exact: true }).click();
  // A remembered sign-in asks Keycloak for an offline token, which outlives its sessions.
  const [authUrl] = await worker.evaluate(() => fixtureAuthUrls);
  assert.equal(new URL(authUrl).searchParams.get('code_challenge_method'), 'S256');
  assert.equal(new URL(authUrl).searchParams.get('scope'), 'openid offline_access');
  await expect(page.getByRole('button', { name: 'Log out', exact: true })).toBeVisible();
  // A remembered sign-in is stored encrypted, and still opens once this browser session ends.
  const remembered = await worker.evaluate(
    async () => (await chrome.storage.local.get('savedCredential')).savedCredential,
  );
  assert.ok(remembered.sealedToken && !('refreshToken' in remembered));
  assert.ok(!JSON.stringify(remembered).includes('fixture-refresh'));
  await worker.evaluate(() => chrome.storage.session.remove('credentials'));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Log out', exact: true })).toBeVisible();
  // In the full page, Connection settings is an ordinary page, not a popup over another page.
  assert.equal(await page.locator('#settings-dialog').evaluate((d) => d.matches(':modal')), false);
  await expect(page.locator('#title')).toHaveText('Connection Settings');
  await expect(page.locator('#content')).toBeEmpty();
  // Each settings heading has its own tab.
  await page.getByRole('tab', { name: 'Help' }).click();
  await expect(
    page.getByRole('heading', { name: '2. Make sure your browser trusts the server' }),
  ).toBeVisible();
  await expect(page.locator('#origin')).toBeHidden();
  // The administrator's server setup follows, naming the built-in client and this browser's address.
  await expect(page.locator('#panel-help')).toContainText('oqm-browser-extension');
  await expect(page.locator('#panel-help')).toContainText(`${extensionId}.chromiumapp.org`);
  // Per-system certificate steps stay folded until chosen.
  await page.getByText('Windows (Chrome, Edge, Brave and Opera)').click();
  await expect(page.getByText('Trusted Root Certification Authorities')).toBeVisible();
  await page.getByRole('link', { name: 'Purchase Inbox' }).click();
  await expect(page).toHaveURL(`chrome-extension://${extensionId}/app.html#review`);
  await expect(page.locator('#settings-dialog')).not.toBeVisible();
  // The app ignores clicks while an action is still updating the page, as a person double-clicking
  // would want. A test clicks faster than a person, so it waits for each action to finish.
  const settled = () => expect(page.locator('main')).not.toHaveAttribute('aria-busy', 'true');
  const act = async (locator) => {
    await locator.click();
    await settled();
  };
  const amazon = await context.newPage();
  await amazon.goto('https://www.amazon.com/gp/cart/view.html');
  // The sidebar is turned off in the main page's tab, and back on when that tab leaves it.
  // Tab addresses can't be read without the tabs permission, so tabs are found by the page open.
  const mainPageTab = (hash) =>
    worker.evaluate(
      async (hash) =>
        (await chrome.runtime.getContexts({ contextTypes: ['TAB'] })).find((c) =>
          c.documentUrl.endsWith(`/app.html${hash}`),
        )?.tabId,
      hash,
    );
  const sidebarOn = (tabId) =>
    worker.evaluate(async (tabId) => (await chrome.sidePanel.getOptions({ tabId })).enabled, tabId);
  const mainTab = await mainPageTab('#review');
  await expect.poll(() => sidebarOn(mainTab)).toBe(false);
  const leaving = await context.newPage();
  await leaving.goto(`chrome-extension://${extensionId}/app.html#preferences`);
  await expect.poll(() => mainPageTab('#preferences')).toBeDefined();
  const leavingTab = await mainPageTab('#preferences');
  await expect.poll(() => sidebarOn(leavingTab)).toBe(false);
  // Moving between the main page's sections keeps it off.
  await leaving.getByRole('link', { name: 'Purchase Inbox' }).click();
  await leaving.waitForTimeout(500);
  assert.equal(await sidebarOn(leavingTab), false);
  await leaving.goto('https://www.amazon.com/gp/cart/view.html');
  await expect.poll(() => sidebarOn(leavingTab)).toBe(true);
  await leaving.close();
  // Order details pages are read into the purchase inbox by themselves, for review.
  const orderOf = async (id = currentOrder) =>
    Object.values((await state()).purchases).find((p) => p.orderId === id);
  const settle = () => amazon.waitForTimeout(2500);
  // An order on the main page's purchase inbox, by its number.
  const card = (id = currentOrder) =>
    page.locator('article', { has: page.getByRole('heading', { name: `Order ${id}` }) });
  const setPurchaseBlock = (block) =>
    worker.evaluate(async (block) => {
      const { state } = await chrome.storage.local.get('state');
      state.settings.purchaseBlock = block;
      await chrome.storage.local.set({ state });
    }, block);
  // A waiting order is added to OQM from the sidebar; its Add to OQM sends this message.
  // Without a block for purchased stock, the sidebar sends the block chosen for the order.
  const addToOqm = async (block) => {
    await page.goto(`chrome-extension://${extensionId}/app.html#review`);
    const key = (await orderOf()).key;
    const answer = await page.evaluate(
      ({ key, block }) =>
        chrome.runtime.sendMessage({ type: 'APPROVE', key, confirmed: true, block }),
      { key, block },
    );
    await settled();
    return answer;
  };
  // A cart is read for the sidebar's items only: it is never added to the purchase inbox.
  await settle();
  assert.equal(Object.keys((await state()).purchases).length, 0, 'carts are not orders');
  assert.equal(
    await worker.evaluate(async () => (await chrome.storage.session.get('carts')).carts),
    undefined,
    'carts must not be stored',
  );
  assert.equal(await amazon.locator('#oqm-cart-notice').count(), 0, 'no notice on the page');
  currentKind = 'order';
  // An order read from its page waits for the person to review it.
  await amazon.goto('https://www.amazon.com/gp/your-account/order-details');
  await expect.poll(async () => (await orderOf())?.status).toBe('review');
  await page.goto(`chrome-extension://${extensionId}/app.html#review`);
  await expect(page.getByRole('heading', { name: 'Order ' + currentOrder })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pending Orders' })).toBeVisible();
  // Each item's data is a read-only drop-down; its pencil edits the fields.
  await card().locator('.order-item summary').first().click();
  await act(card().getByRole('button', { name: 'Edit USB-C Charging Cable' }));
  await card().locator('[data-field="price"]').fill('$12.50');
  await act(card().getByRole('button', { name: 'Save', exact: true }));
  await expect(card().locator('.order-item').first()).toContainText('$12.50');
  await act(card().getByRole('button', { name: 'Match this product' }).first());
  await act(card().getByRole('button', { name: 'Create as a new product' }));
  await expect(card().getByText('Will create', { exact: false })).toBeVisible();
  await act(card().getByRole('button', { name: 'Match this product' }));
  await page.locator(`[id="query-${currentOrder}-1"]`).fill('AA');
  await act(page.getByRole('button', { name: 'Search', exact: true }));
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await act(page.getByRole('button', { name: 'Link selected item' }));
  // It still waits for Add to OQM.
  await page.reload();
  await settle();
  assert.equal((await orderOf()).status, 'review');
  await addToOqm();
  await expect.poll(async () => (await orderOf())?.status).toBe('done');
  const contents = await worker.evaluate(() => ({
    items: [...fixtureItems.values()],
    writes: fixtureWrites,
    stock: fixtureStock,
  }));
  assert.equal(contents.items.length, 2);
  assert.equal(contents.writes.filter((w) => w.method === 'POST').length, 1);
  const battery = contents.items.find((i) => i.name === 'AA batteries');
  // The linked item gains the product's code; nothing the extension uses for itself goes to OQM.
  assert.ok(battery.identifiers.some((id) => id.value === 'B087654321'));
  assert.ok(!JSON.stringify(contents.items).match(/oqm-?cart|"incoming"/i));
  // Exactly the purchased quantity, added once to the block from Connection settings, and kept
  // in the extension's own history.
  const batteryStock = contents.stock.filter((s) => s.itemId === battery.id);
  assert.equal(batteryStock.length, 1);
  assert.equal(batteryStock[0].amount.value, 2);
  assert.equal(batteryStock[0].toBlock, '888888888888888888888888');
  assert.equal(battery.attributes.department, 'Physics');
  assert.ok((await state()).history.some((h) => h.itemId === battery.id && h.stock === 'added'));
  // A new item from an order keeps the order's stock as its own amount, tagged with the order.
  const cable = contents.items.find((i) => i.name === 'USB-C Charging Cable');
  assert.equal(cable.storageType, 'AMOUNT_LIST');
  const cableStock = contents.stock.find((s) => s.itemId === cable.id);
  assert.equal(cableStock.toAdd.attributes.Order, currentOrder);
  assert.equal(cableStock.toAdd.amount.value, 1);
  // Added orders wait in Completed Orders until their stock leaves the block in OQM. Moving one
  // item out splits the order: its received part goes to the drop-down of past orders.
  await worker.evaluate(
    ({ battery, block }) => {
      const total = { value: 2, unit: { string: 'units' } };
      fixtureItems.get(battery).stats = { total, storageBlockStats: { [block]: { total } } };
    },
    { battery: battery.id, block: '888888888888888888888888' },
  );
  await page.reload();
  await expect(
    page.getByRole('heading', { name: `Order ${currentOrder}`, exact: true }),
  ).toBeVisible();
  // TODO: (After nonstorage update) When the received check is uncommented, take the
  // cable's stock out of the fixture's block here instead, and let the reload find it received.
  const { key, lines } = await orderOf();
  await page.evaluate(
    ({ key, index }) =>
      chrome.runtime.sendMessage({ type: 'DELIVERY', key, index, status: 'received' }),
    { key, index: lines.findIndex((l) => l.itemId === cable.id) },
  );
  await page.reload();
  await expect(
    page.getByRole('heading', { name: `Order ${currentOrder} (1/2 Completed)` }),
  ).toBeVisible();
  await page.locator('#purchase-history > summary').click();
  await expect(
    page.getByRole('heading', { name: `Order ${currentOrder} (1/2 Received)` }),
  ).toBeVisible();
  await amazon.reload();
  await settle();
  assert.equal(
    await worker.evaluate(() => fixtureWrites.length),
    contents.writes.length,
    'revisit must not write again',
  );
  currentOrder = '222-2222222-2222222';
  currentProducts = [products[0]];
  await amazon.goto('https://www.amazon.com/gp/your-account/order-details?fixture=2');
  await expect.poll(async () => (await orderOf())?.status).toBe('review');
  // Review already names the OQM item the stock will go to.
  assert.equal((await orderOf()).lines[0].mapping.itemId, cable.id);
  // With no block for purchased stock in Connection settings, the order needs one chosen for it.
  await setPurchaseBlock('');
  assert.match((await addToOqm()).error, /STOCK-02/);
  assert.equal((await orderOf()).status, 'review');
  await addToOqm('777777777777777777777777');
  await expect.poll(async () => (await orderOf())?.status).toBe('done');
  assert.equal(
    await worker.evaluate(() => fixtureStock.at(-1).toBlock),
    '777777777777777777777777',
  );
  await setPurchaseBlock('888888888888888888888888');
  // Another browser has no record of this order, but finds its number on the stock in OQM. It
  // flags the order on every page, and adds or deletes nothing until the person chooses.
  const stockBefore = await worker.evaluate(() => fixtureStock.length);
  const recorded = await worker.evaluate(async (id) => {
    const { state } = await chrome.storage.local.get('state');
    const kept = structuredClone(state);
    const key = Object.values(state.purchases).find((p) => p.orderId === id).key;
    delete state.purchases[key];
    state.history = state.history.filter((h) => h.orderKey !== key);
    await chrome.storage.local.set({ state });
    return kept;
  }, currentOrder);
  await amazon.reload();
  await expect.poll(async () => !!(await orderOf())?.duplicate).toBe(true);
  assert.equal(await worker.evaluate(() => chrome.action.getBadgeText({})), '!');
  await page.goto(`chrome-extension://${extensionId}/app.html#preferences`);
  await expect(page.locator('#duplicate-banner')).toContainText('same number as another order');
  await page.getByRole('link', { name: 'Take a look' }).click();
  await expect(card()).toContainText('Order in OQM · added from another browser');
  // Add to OQM is refused too.
  const refused = await page.evaluate(
    (key) => chrome.runtime.sendMessage({ type: 'APPROVE', key, confirmed: true }),
    (await orderOf()).key,
  );
  assert.match(refused.error, /ORDER-09/);
  assert.equal(await worker.evaluate(() => fixtureStock.length), stockBefore);
  // Deleting the other order takes only its stock out, and this one is then ready to add.
  page.once('dialog', (dialog) => dialog.accept());
  await card()
    .locator('.duplicate-copy', { hasText: 'Order in OQM' })
    .locator('.duplicate-trash')
    .click();
  await act(card().getByRole('button', { name: 'Save changes' }));
  await expect(page.locator('#duplicate-banner')).toBeHidden();
  assert.equal(await worker.evaluate(() => fixtureStock.length), stockBefore - 1);
  assert.equal((await orderOf()).status, 'review');
  await addToOqm();
  await expect.poll(async () => (await orderOf())?.status).toBe('done');
  assert.equal(await worker.evaluate(() => fixtureStock.length), stockBefore);
  await worker.evaluate((state) => chrome.storage.local.set({ state }), recorded);
  assert.equal(
    await worker.evaluate(() => fixtureWrites.filter((w) => w.method === 'POST').length),
    1,
    'repeat product should reuse item',
  );
  // A receipt can reveal more products after its first render. Only the new lines are added.
  currentProducts = products;
  await amazon.goto('https://www.amazon.com/gp/your-account/order-details?fixture=late-lines');
  await expect.poll(async () => (await orderOf()).lines.length).toBe(2);
  await addToOqm();
  await expect
    .poll(async () => (await orderOf()).lines.map((l) => l.phase))
    .toEqual(['done', 'done']);
  assert.equal(
    await worker.evaluate(() => fixtureWrites.filter((w) => w.method === 'POST').length),
    1,
  );
  // A previous cart must never fill in products missing from a receipt.
  currentKind = 'cart';
  await amazon.goto('https://www.amazon.com/gp/cart/view.html');
  await settle();
  const writesBeforeIncompleteReceipt = await worker.evaluate(() => fixtureWrites.length);
  currentKind = 'order';
  currentProducts = [];
  currentOrder = '333-3333333-3333333';
  await amazon.goto('https://www.amazon.com/gp/your-account/order-details?fixture=incomplete');
  await expect
    .poll(() =>
      worker.evaluate(async () => (await chrome.storage.session.get('draft')).draft?.orderId),
    )
    .toBe(currentOrder);
  assert.equal(
    Object.values((await state()).purchases).find((p) => p.orderId === currentOrder),
    undefined,
  );
  assert.deepEqual(
    await worker.evaluate(async () => (await chrome.storage.session.get('draft')).draft.products),
    [],
  );
  assert.equal(await worker.evaluate(() => fixtureWrites.length), writesBeforeIncompleteReceipt);
  // Receipts added by hand go to OQM too. The order number's dashes can be left out.
  await page.goto(`chrome-extension://${extensionId}/app.html#review`);
  await page.getByRole('button', { name: 'Add Receipt by Hand' }).click();
  await page.locator('#manual-order').fill('99999999999999999');
  await page.locator('[name="name-0"]').fill('Manually entered cable');
  await expect(page.getByLabel('Amazon ASIN')).toBeVisible();
  await expect(page.locator('#manual-other')).toBeHidden();
  await page.locator('[name="productId-0"]').fill('12345');
  await expect(page.locator('.id-error')).toHaveText(
    'Enter an Amazon ASIN, for example B012345678.',
  );
  await expect(page.getByRole('link', { name: 'let us know' })).toHaveAttribute('href', /^mailto:/);
  // Submitting shows the error once, in red under the box, and keeps the link.
  await page.getByRole('button', { name: 'Add to OQM' }).click();
  await expect(page.locator('.field-error').first()).toHaveText(
    'Enter an Amazon ASIN, for example B012345678.',
  );
  await expect(page.locator('.id-error')).toBeHidden();
  await page.locator('#title').click();
  await page.locator('[name="productId-0"]').fill(products[0].asin);
  await expect(page.locator('[data-id-check]')).toContainText('Looks like an Amazon ASIN');
  await page.locator('[name="qty-0"]').fill('3');
  await act(page.getByRole('button', { name: 'Add to OQM' }));
  await expect.poll(async () => (await orderOf('999-9999999-9999999'))?.status).toBe('done');
  // Saving returns to the inbox; wait for it, or that navigation can replace the next form.
  await page.waitForFunction(() => location.hash === '#review');
  // Order IDs are checked as saved (upper-cased), so a lower-case Home Depot ID is accepted.
  await page.goto(`chrome-extension://${extensionId}/app.html#review`);
  // With a default storage block the form has no block of its own; without one, it asks.
  await page.goto(`chrome-extension://${extensionId}/app.html#manual`);
  await expect(page.locator('#manual-block')).toHaveCount(0);
  await setPurchaseBlock('');
  await page.goto(`chrome-extension://${extensionId}/app.html#review`);
  await page.goto(`chrome-extension://${extensionId}/app.html#manual`);
  await page.locator('#manual-block').selectOption('777777777777777777777777');
  await page.locator('#manual-store').selectOption('homedepot');
  await page.locator('#manual-order').fill('w1');
  assert.ok(
    !(await page.locator('#manual-order').evaluate((input) => input.checkValidity())),
    'an invalid order ID must be rejected',
  );
  await page.locator('#manual-order').fill('w123456789');
  await page.locator('[name="name-0"]').fill('DEWALT 20V Drill');
  await page.locator('[name="productId-0"]').fill('204279858');
  await page.locator('[name="qty-0"]').fill('1');
  await act(page.getByRole('button', { name: 'Add to OQM' }));
  await expect.poll(async () => (await orderOf('W123456789'))?.status).toBe('done');
  assert.equal(
    await worker.evaluate(() => fixtureStock.at(-1).toBlock),
    '777777777777777777777777',
  );
  await page.waitForFunction(() => location.hash === '#review');
  await setPurchaseBlock('888888888888888888888888');
  // When OQM refuses one product, the others are still added, and the order is split between
  // Pending Orders and Completed Orders. Retrying adds the rest.
  await worker.evaluate(() => {
    globalThis.fixtureFetch = fetch;
    globalThis.fetch = async (input, init = {}) =>
      init.method === 'POST' && String(init.body).includes('"Broken widget"')
        ? new Response('', { status: 400 })
        : fixtureFetch(input, init);
  });
  await page.goto(`chrome-extension://${extensionId}/app.html#manual`);
  await page.locator('#manual-store').selectOption('homedepot');
  await page.locator('#manual-order').fill('w222222222');
  await page.locator('[name="name-0"]').fill('Good tape');
  await page.locator('[name="productId-0"]').fill('100000001');
  await page.locator('[name="qty-0"]').fill('1');
  await page.getByRole('button', { name: '+ Add product' }).click();
  await page.locator('[name="name-1"]').fill('Broken widget');
  await page.locator('[name="productId-1"]').fill('100000002');
  await page.locator('[name="qty-1"]').fill('1');
  await act(page.getByRole('button', { name: 'Add to OQM' }));
  await expect.poll(async () => (await orderOf('W222222222'))?.status).toBe('error');
  assert.deepEqual(
    (await orderOf('W222222222')).lines.map((l) => l.phase),
    ['done', 'pending'],
  );
  await page.goto(`chrome-extension://${extensionId}/app.html#review`);
  await expect(page.getByRole('heading', { name: 'Order W222222222 (1/2 Pending)' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Order W222222222 (1/2 Completed)' }),
  ).toBeVisible();
  await worker.evaluate(() => (globalThis.fetch = fixtureFetch));
  await act(page.getByRole('button', { name: 'Retry / reconcile' }));
  await expect.poll(async () => (await orderOf('W222222222'))?.status).toBe('done');
  await expect(page.getByRole('heading', { name: 'Order W222222222', exact: true })).toBeVisible();
  // A store that isn't listed, by name only, with more of the item's fields.
  await page.goto(`chrome-extension://${extensionId}/app.html#manual`);
  await page.locator('#manual-store').selectOption('other');
  await page.locator('#manual-other').fill('Corner Hardware');
  await page.locator('#manual-order').fill('A-100');
  await page.locator('[name="name-0"]').fill('Wood screws');
  await page.locator('[name="productId-0"]').fill('WS-8');
  await page.locator('[name="qty-0"]').fill('2');
  // A price that can't be read says so once its box is left; a readable one is tidied up.
  await page.locator('[name="price-0"]').fill('4,5');
  await page.locator('[name="variant-0"]').click();
  await expect(page.locator('#manual-form .field-error')).toContainText('Enter the price of one');
  await page.locator('[name="price-0"]').fill('4.5');
  await page.locator('[name="variant-0"]').click();
  await expect(page.locator('[name="price-0"]')).toHaveValue('$4.50');
  await expect(page.locator('#manual-form .field-error')).toHaveCount(0);
  // A mistake inside a closed drop-down opens it.
  await page.getByText('Other Information').click();
  await page.locator('[name="identifierType"]').selectOption('UPC_A');
  await page.locator('[name="identifierValue"]').fill('012345678906');
  await page.getByText('Other Information').click();
  await page.getByRole('button', { name: 'Add to OQM' }).click();
  await expect(page.locator('.other-info')).toHaveAttribute('open', '');
  await expect(page.locator('.other-info .field-error')).toContainText('valid UPC-A');
  await page.locator('[name="identifierType"]').selectOption('UPC_A');
  await page.locator('[name="identifierValue"]').fill('012345678905');
  await page.locator('[name="attributeName"]').fill('Length');
  await page.locator('[name="attributeValue"]').fill('2 in');
  await page.getByRole('button', { name: 'Add an attribute' }).click();
  await expect(page.locator('[name="attributeName"]')).toHaveCount(2);
  await act(page.getByRole('button', { name: 'Add to OQM' }));
  await expect.poll(async () => (await orderOf('A-100'))?.status).toBe('done');
  const screws = await worker.evaluate(() =>
    [...fixtureItems.values()].find((i) => i.name === 'Wood screws'),
  );
  assert.deepEqual(
    screws.identifiers.map((id) => [id.type, id.value]),
    [
      ['GENERIC', 'WS-8'],
      ['UPC_A', '012345678905'],
    ],
  );
  assert.equal(screws.attributes.Length, '2 in');
  assert.deepEqual(screws.associatedLinks, []);
  await page.waitForFunction(() => location.hash === '#review');
  await expect(page.getByRole('heading', { name: 'Order A-100' })).toBeVisible();
  await page.goto(`chrome-extension://${extensionId}/app.html#settings`);
  const exported = await page.evaluate(
    async () => (await chrome.runtime.sendMessage({ type: 'EXPORT' })).data,
  );
  assert.ok(!JSON.stringify(exported).includes('fixture-refresh'));
  assert.ok(!JSON.stringify(exported).includes('fixture-token'));
  // The menu has Send feedback, and Search settings finds a setting by name or alias and goes to
  // it.
  assert.match(
    await page.getByRole('link', { name: 'Send feedback' }).getAttribute('href'),
    /^mailto:/,
  );
  await page.getByRole('searchbox', { name: 'Search settings' }).fill('font size');
  await page.getByRole('button', { name: 'Text size' }).click();
  await expect(page).toHaveURL(/#preferences$/);
  await expect(page.locator('#text-size')).toBeFocused();
  assert.equal(errors.length, 0, errors.join('\n'));
  await testSidebar({ context, worker, amazon, extensionId });
  await testEbay({ context, worker, extensionId });
  await testWalmartDetails({ context, worker });
  // An import skips an order already sent to OQM, by its order in the history.
  const data = await context.newPage();
  await data.goto(`chrome-extension://${extensionId}/app.html#data`);
  const sentOrder = (await state()).history.find((h) => h.orderKey).orderKey;
  const [, marketplace, ...orderId] = sentOrder.split(':');
  const csv = [
    'Order ID,Store,Product,Product ID',
    `${orderId.join(':')},${marketplace},Batteries,B087654321`,
  ].join('\r\n');
  const imported = await data.evaluate(
    async (text) => (await chrome.runtime.sendMessage({ type: 'IMPORT_CSV', text })).data.message,
    csv,
  );
  assert.match(imported, /1 already added to OQM before/);
  // Deleting the record of stock added warns about duplicates first, then empties it.
  data.once('dialog', (dialog) => {
    assert.match(dialog.message(), /duplicates/);
    void dialog.accept();
  });
  await data.getByRole('button', { name: 'Delete the record' }).click();
  await expect.poll(async () => (await state()).history.length).toBe(0);
  // Delete purchase history, in the purchase inbox, deletes the received and past orders. An
  // order with stock still in Completed Orders is kept.
  await data.goto(`chrome-extension://${extensionId}/app.html#review`);
  await data.locator('#purchase-history > summary').click();
  data.once('dialog', (dialog) => void dialog.accept());
  await data.getByRole('button', { name: 'Delete purchase history' }).click();
  const received = (p) =>
    p.lines.every((l) => l.excluded || ['received', 'cancelled'].includes(l.deliveryStatus));
  await expect
    .poll(async () =>
      Object.values((await state()).purchases).filter((p) => p.status === 'done' && received(p)),
    )
    .toHaveLength(0);
  assert.ok(Object.values((await state()).purchases).some((p) => p.status === 'done'));
  await data.goto(`chrome-extension://${extensionId}/app.html#data`);
  // Clear all extension data asks for "yes" first, then deletes everything, sign-in included.
  await data.getByRole('button', { name: 'Clear all extension data' }).click();
  await data.getByLabel('Type yes to confirm').fill('no');
  await data.getByRole('button', { name: 'Clear all data' }).click();
  await expect(data.locator('#clear-error')).toHaveText('Type yes to clear all extension data.');
  await data.getByLabel('Type yes to confirm').fill('YES');
  await data.getByRole('button', { name: 'Clear all data' }).click();
  await expect.poll(async () => (await state())?.purchases).toBeUndefined();
  // The page reloads on the purchase inbox once cleared.
  await expect(data.locator('#title')).toHaveText('Purchase Inbox');
  assert.equal(
    await worker.evaluate(
      async () => (await chrome.storage.local.get('savedCredential')).savedCredential,
    ),
    undefined,
  );
  console.log(
    'PASS: real Chromium extension loading, settings/auth, cart ignored, receipt review, new-item creation, existing-item mapping, pack conversion, purchased stock, independent readback, duplicate suppression, automatic repeat import, delivery status, late receipt lines, incomplete receipt safety, manual receipt and export secret exclusion.',
  );
} finally {
  await context.close();
}
