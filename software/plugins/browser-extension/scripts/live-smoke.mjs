// Opt-in: creates ONE clearly labeled test item in the configured OQM database, adds purchased
// stock to the storage block in OQM_PURCHASE_BLOCK, and cancels the purchases to subtract it again.
import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { request } from 'node:https';
import { randomBytes, randomInt } from 'node:crypto';
import assert from 'node:assert/strict';

if (!process.argv.includes('--allow-test-write'))
  throw new Error('Pass --allow-test-write to create one test item with temporary stock.');
if (!process.env.OQM_PURCHASE_BLOCK)
  throw new Error('Set OQM_PURCHASE_BLOCK to the ID of a storage block.');
if (!process.env.OQM_CLIENT_ID || !process.env.OQM_CLIENT_SECRET)
  throw new Error(
    'Set OQM_CLIENT_ID and OQM_CLIENT_SECRET to a Keycloak client with service accounts turned on, for this process only.',
  );
await mkdir('artifacts', { recursive: true });
await build({
  stdin: {
    contents:
      "export * from './src/oqm/client'; export * from './src/oqm/sync'; export * from './src/domain';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: 'artifacts/live-core.mjs',
});
const core = await import(pathToFileURL(resolve('artifacts/live-core.mjs')).href);
const settings = core.validateSettings({
  ...core.DEFAULT_SETTINGS,
  origin: process.env.OQM_ORIGIN || 'https://10.1.6.27',
  clientId: process.env.OQM_CLIENT_ID,
  database: process.env.OQM_DATABASE || 'default',
  purchaseBlock: process.env.OQM_PURCHASE_BLOCK,
});
const writes = [];
// Certificate bypass is opt-in and scoped to this one test client's origin, never global.
const fetcher = (input, init = {}) =>
  new Promise((ok, fail) => {
    const url = new URL(String(input));
    if (url.origin !== settings.origin) {
      fail(new Error('Unexpected host'));
      return;
    }
    const req = request(
      url,
      {
        method: init.method,
        headers: init.headers,
        signal: init.signal,
        rejectUnauthorized: !process.argv.includes('--insecure-test-certificate'),
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('error', fail);
        res.on('end', () =>
          ok(
            new Response(Buffer.concat(chunks), {
              status: res.statusCode,
              headers: { 'Content-Type': String(res.headers['content-type'] || '') },
            }),
          ),
        );
      },
    );
    req.on('error', fail);
    if (init.method && init.method !== 'GET' && !url.pathname.endsWith('/token'))
      writes.push(init.method);
    if (init.body) req.write(String(init.body));
    req.end();
  });
// This command-line test has no person to sign in, so it uses a service account.
const tokenResponse = await fetcher(
  `${settings.origin}/infra/keycloak/realms/${settings.realm}/protocol/openid-connect/token`,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: settings.clientId,
      client_secret: process.env.OQM_CLIENT_SECRET,
    }),
  },
);
assert.ok(tokenResponse.ok, `Keycloak returned HTTP ${tokenResponse.status}`);
const { access_token: token } = await tokenResponse.json();
const api = new core.OqmClient(settings, async () => token, fetcher);
const who = await api.self();
const asin = 'T' + randomBytes(5).toString('hex').slice(0, 9).toUpperCase();
// A random valid UPC-A, so OQM's typed identifiers are checked without matching a real product.
const upcBody = String(randomInt(10_000_000_000, 99_999_999_999));
const upcSum = [...upcBody].reduce((t, d, i) => t + Number(d) * (i % 2 ? 1 : 3), 0);
const upc = upcBody + ((10 - (upcSum % 10)) % 10);
const orderId = () => `000-${String(Date.now()).slice(-7)}-${String(randomInt(1000000, 10000000))}`;
function makeOrder(quantity) {
  const id = orderId();
  return {
    key: `amazon:amazon.com:${id}`,
    orderId: id,
    sourceUrl: 'https://www.amazon.com/gp/your-account/order-details',
    capturedAt: new Date().toISOString(),
    target: settings,
    lines: [
      {
        product: {
          source: 'amazon',
          marketplace: 'amazon.com',
          productId: asin,
          title: `TEST - OQM Browser Extension - ${new Date().toISOString()}`,
          quantity,
          url: `https://www.amazon.com/dp/${asin}`,
          priceText: '$1.23',
          details: {
            identifiers: [
              { type: 'GENERIC', label: 'Amazon ASIN', value: asin },
              { type: 'UPC_A', label: 'UPC', value: upc },
            ],
            specs: { Color: 'Test gray' },
            keywords: ['Test'],
            description: 'Synthetic integration test item.',
          },
        },
        phase: 'pending',
        choice: 'new',
      },
    ],
    warnings: ['Synthetic integration test; not an actual Amazon purchase.'],
    approved: true,
    status: 'queued',
    attempts: 0,
  };
}
// The extension's own state: its history makes each stock addition happen once.
const state = { settings, mappings: {}, purchases: {} };
const first = makeOrder(2),
  replay = structuredClone(first);
await core.syncLine(api, state, first, first.lines[0], async () => {});
const itemId = first.lines[0].itemId;
console.log(`Created test item: ${itemId}`);
const created = await api.getItem(itemId);
assert.ok(created.identifiers.some((id) => id.type === 'UPC_A' && id.value === upc));
assert.equal(created.attributes.Color, 'Test gray');
assert.ok(!JSON.stringify(created).match(/oqm-?cart|"incoming"/i), 'No extension markers');
await core.syncLine(api, state, replay, replay.lines[0], async () => {});
assert.equal(replay.lines[0].itemId, itemId);
// The item creation and one stock addition: the replay must not repeat either.
assert.equal(writes.filter((w) => w === 'POST').length, 2, 'Replay must not write again');
await api.patchItem(itemId, { attributes: { ...created.attributes, 'Test only': 'true' } });
const second = makeOrder(3);
await core.syncLine(api, state, second, second.lines[0], async () => {});
assert.equal(second.lines[0].itemId, itemId, 'The product codes must find the same item');
const saved = await api.getItem(itemId);
assert.equal(saved.attributes['Test only'], 'true', 'Other item data must survive');
for (const p of [first, second])
  await core.setDeliveryStatus(api, state, p, p.lines[0], 'cancelled', async () => {});
assert.ok(state.history.every((h) => h.stock === 'removed'));
// One item creation, two stock additions and two subtractions.
assert.equal(writes.filter((w) => w === 'POST').length, 5);
console.log(
  JSON.stringify(
    {
      result: 'PASS',
      identity: who.name,
      itemId,
      name: saved.name,
      database: settings.database,
      testPurchases: 2,
      status: 'cancelled',
      stockLeftByPurchases: 0,
      checks: [
        'authentication',
        'create',
        'readback',
        'replay deduplication',
        'identifier lookup',
        'repeat-order update',
        'metadata preservation',
        'purchased stock',
        'stock removed on cancel',
        'delivery status',
      ],
    },
    null,
    2,
  ),
);
