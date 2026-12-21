// The background service worker: owns OQM access and local state, and runs each message from the
// extension's pages one at a time (see `command`, grouped by section). In order below: sign-in
// and the OQM client; context menu and content script registration; the purchase review queue
// (ingest, runQueue); adding stock from the sidebar; `command`; then browser event listeners.
import {
  checkImport,
  importedStores,
  readStoreFiles,
  storeFor,
  storeIdOf,
  useImportedStores,
} from './adapters/stores';
import { parseStoreFile } from './adapters/store-file';
import {
  autoOpenOn,
  BACKUP_PARTS,
  completedAt,
  duplicateGroup,
  duplicates,
  isClosed,
  isObjectId,
  isReceived,
  mappingKey,
  parseUrl,
  positiveInteger,
  positiveQuantity,
  isPast,
  INVALID_DATABASE,
  NEW_ITEM_FIELDS,
  NO_SERVER_ACCESS,
  NOT_SIGNED_IN,
  productKey,
  purchaseKey,
  searchMenuOn,
  validateCapture,
  validateSettings,
  validateProduct,
  targetKey,
  type BackupPart,
  type Capture,
  type InventoryItem,
  type Product,
  type Line,
  type Purchase,
  type PurchaseNote,
  type Settings,
  type State,
  type StorageBlock,
} from './domain';
import { csvToCaptures } from './csv';
import {
  LINE_FIELDS,
  markSidebarAdditions,
  recordReceipt,
  setLineField,
  useCurrentSettings,
  type LineField,
} from './receipts';
import {
  ApiError,
  buildAuthRequest,
  checkSignInPage,
  codeFromRedirect,
  exchangeCode,
  OqmClient,
  refreshAccessToken,
  revokeSession,
  SessionExpiredError,
  UNREACHABLE_SERVER,
  type Tokens,
} from './oqm/client';
import {
  // TODO: (After nonstorage update) Uncomment with the received check in CHECK_ORDERS.
  // checkReceived,
  NO_PURCHASE_BLOCK,
  recordedStock,
  removeOrderStock,
  removeOtherOrderStock,
  resolveStock,
  setDeliveryStatus,
  stockOfOrder,
  syncLine,
  untagLine,
  updateAddedItem,
} from './oqm/sync';
import {
  checkStock,
  findByIdentifiers,
  forgetListed,
  itemLocations,
  lookupEverywhere,
  mappingFor,
  saveCatalogProduct,
  searchItems,
  type SearchBy,
  type StockChoice,
} from './oqm/catalog';
import { addOnce } from './oqm/history';
import { checkPurchaseNote, notePurchase } from './oqm/purchase';
import { productIdentifiers } from './recognition/details';
import { attachProductImage } from './oqm/images';
import {
  credentialKey,
  getCredential,
  initStorage,
  isRemembered,
  readState,
  redirectAddress,
  replaceRefreshToken,
  saveCredential,
  saveState,
} from './store';
import { errorText } from './ui/rpc';
import { browserName, focusWindow } from './ui/browser';
import { browserThemeApi, forMode, themeColors } from './ui/theme-colors';
import type { ConnectionCheck, MessageType } from './messages';

// Only one command or inventory write may change local state at a time.
let chain: Promise<unknown> = Promise.resolve();
function serialized<T>(work: () => Promise<T>): Promise<T> {
  const result = chain.then(work, work);
  chain = result.catch(() => {});
  return result;
}
// Imported stores are loaded before any message is answered, so every store is known.
const ready = initStorage().then(async () =>
  useImportedStores(readStoreFiles((await readState()).storeFiles)),
);
/** Firefox has no sidePanel API; its sidebar_action panel is opened through `browser`. */
const firefoxSidebar =
  browserName() === 'Firefox'
    ? (
        globalThis as {
          browser?: { sidebarAction?: { open(): Promise<void>; toggle(): Promise<void> } };
        }
      ).browser?.sidebarAction
    : undefined;
/** Opera lists a sidePanel API that does not show the panel, so it is used only elsewhere. */
const sidePanel = browserName() === 'Opera' ? undefined : chrome.sidePanel;
/** Without a working sidebar API (Opera), the sidebar page is the toolbar popup instead. */
const popupSidebar = !sidePanel && !firefoxSidebar;
async function openPopupSidebar() {
  try {
    await chrome.action.openPopup();
  } catch {
    throw new Error(
      'Click the OQM Browser Extension toolbar button to open the inventory sidebar. (Error PAGE-01)',
    );
  }
}
type TokenCache = { key: string; expiresAt: number; token: string };
// Mirrors session storage so each request does not need a storage read.
let tokenMemo: TokenCache | undefined;
async function cacheToken(
  key: string,
  { token, expiresAt }: Pick<Tokens, 'token' | 'expiresAt'>,
): Promise<void> {
  tokenMemo = { key, token, expiresAt };
  await chrome.storage.session.set({ tokenCache: tokenMemo });
}
async function forgetSession(): Promise<void> {
  tokenMemo = undefined;
  await chrome.storage.session.remove(['credentials', 'tokenCache']);
  await chrome.storage.local.remove('savedCredential');
}
async function refreshSession(settings: Settings): Promise<string> {
  const key = credentialKey(settings);
  const credential = await getCredential(key);
  if (!credential) throw new Error(NOT_SIGNED_IN);
  try {
    const tokens = await refreshAccessToken(settings, credential.clientId, credential.refreshToken);
    await replaceRefreshToken({ ...credential, refreshToken: tokens.refreshToken });
    await cacheToken(key, tokens);
    return tokens.token;
  } catch (e) {
    if (e instanceof SessionExpiredError) await forgetSession();
    throw e;
  }
}
// A refresh token works once, so requests arriving together share one refresh.
const refreshing = new Map<string, Promise<string>>();
async function client(settings: Settings): Promise<OqmClient> {
  const key = credentialKey(settings);
  const fresh = (c?: TokenCache): c is TokenCache => c?.key === key && c.expiresAt > Date.now();
  return new OqmClient(settings, async () => {
    if (fresh(tokenMemo)) return tokenMemo.token;
    const { tokenCache } = await chrome.storage.session.get<{ tokenCache?: TokenCache }>(
      'tokenCache',
    );
    if (fresh(tokenCache)) {
      tokenMemo = tokenCache;
      return tokenCache.token;
    }
    let refresh = refreshing.get(key);
    if (!refresh) {
      refresh = refreshSession(settings).finally(() => refreshing.delete(key));
      refreshing.set(key, refresh);
    }
    return refresh;
  });
}
/**
 * Checks the signed-in connection and saves the settings. The default database is optional: with
 * none, the sidebar asks which database to use.
 */
async function connect(s: State, settings: Settings) {
  const api = await client(settings);
  const who = await api.self();
  const databases = await api.databases();
  const database = databases.some((db) => db.name === settings.database) ? settings.database : '';
  s.settings = { ...settings, database };
  await saveState(s);
  return { who: who.name, databases, database };
}
/**
 * Runs outside the command queue: the Keycloak window can stay open for as long as the person
 * takes to sign in, and everything else has to keep working meanwhile.
 */
async function signIn(message: Record<string, any>, sender: chrome.runtime.MessageSender) {
  await ready;
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL('')))
    throw new Error(UNTRUSTED);
  const settings = validateSettings(message.settings);
  if (!(await chrome.permissions.contains({ origins: [`${settings.origin}/*`] })))
    throw new Error(NO_SERVER_ACCESS);
  const redirectUri = redirectAddress();
  const { url, state, verifier } = await buildAuthRequest(
    settings,
    redirectUri,
    message.remember === true,
  );
  await checkSignInPage(settings, url, redirectUri);
  let redirected: string | undefined;
  try {
    redirected = await chrome.identity.launchWebAuthFlow({ url, interactive: true });
  } catch {
    // The browser reports closing the window and a Keycloak error page the same way.
  }
  if (!redirected)
    throw new Error(
      `The sign-in didn't finish: the window was closed, or the sign-in service showed an error. If it showed one, ask your OQM administrator to allow the redirect address ${redirectUri} for the client "${settings.clientId}". (Error SIGN-07)`,
    );
  const tokens = await exchangeCode(
    settings,
    codeFromRedirect(redirected, state),
    verifier,
    redirectUri,
  );
  return serialized(async () => {
    const key = credentialKey(settings);
    await saveCredential(
      { key, clientId: settings.clientId, refreshToken: tokens.refreshToken },
      message.remember === true,
    );
    await cacheToken(key, tokens);
    return connect(await readState(), settings);
  });
}
/** The settings for the database the sidebar chose, or the saved default when it chose none. */
function withDatabase(settings: Settings, database: unknown): Settings {
  if (typeof database !== 'string' || !database) return settings;
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(database)) throw new Error(INVALID_DATABASE);
  return { ...settings, database };
}
/** A checklist setting's choices: each of `names`, on only when sent as true. */
const checkedFields = (names: string[], sent: Record<string, unknown>) =>
  Object.fromEntries(names.map((name) => [name, sent[name] === true]));
// Messages used in several places below.
const UNTRUSTED =
  'This request was blocked: only the extension’s own pages can make it. Reload the page. (Error EXT-04)';
const ORDER_GONE =
  'That order is no longer saved in this browser. Refresh the page. (Error ORDER-01)';
// The server's database names, briefly kept so a page of products lists them once.
let databaseList: { key: string; at: number; names: Promise<string[]> } | undefined;
/** A client for every database on the server, the default database first. */
async function everyDatabase(settings: Settings): Promise<OqmClient[]> {
  const key = credentialKey(settings);
  if (!databaseList || databaseList.key !== key || Date.now() - databaseList.at > 30_000) {
    const names = client(settings)
      .then((api) => api.databases())
      .then((dbs) => dbs.map((db) => db.name));
    databaseList = { key, at: Date.now(), names };
    names.catch(() => (databaseList = undefined));
  }
  const names = await databaseList.names;
  const ordered = [settings.database, ...names.filter((n) => n !== settings.database)];
  return Promise.all(ordered.filter(Boolean).map((database) => client({ ...settings, database })));
}
/** Searches item names or IDs in each database's `apis`, in order, each result naming its database. */
async function searchEverywhere(apis: OqmClient[], query: string, by: SearchBy) {
  const results: (InventoryItem & { database: string })[] = [];
  for (const api of apis) {
    const items = await searchItems(api, query, by).catch(() => []);
    results.push(...items.map((item) => ({ ...item, database: api.settings.database })));
  }
  return results;
}
const labelled = (blocks: StorageBlock[]) =>
  blocks.map((b) => ({ id: b.id, label: b.labelText || b.label || b.id }));
async function badge(s: State) {
  const n = Object.values(s.purchases).filter((p) => !isClosed(p)).length;
  // A repeated order number needs the person's choice, so it shows before the count.
  const text = duplicates(s.purchases).length ? '!' : n ? String(n) : '';
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color: '#b75727' });
}
function markCatalogChanged(tabId: number | undefined) {
  // Only an event marker is stored, not a browsing history or product catalog.
  return chrome.storage.session.set({ catalogChanged: { tabId, at: Date.now() } });
}
const SEARCH_MENU = 'oqm-search';
/** Adds the right-click "Search OQM" menu unless it is turned off, limited to the listed websites. */
async function updateSearchMenu(s: State) {
  await chrome.contextMenus.removeAll();
  if (!searchMenuOn(s)) return;
  // "example.com" also covers "www.example.com"; an IP address has no subdomains.
  const patterns = (s.searchMenuSites ?? []).flatMap((host) =>
    /^[\d.]+$/.test(host) ? [`*://${host}/*`] : [`*://${host}/*`, `*://*.${host}/*`],
  );
  chrome.contextMenus.create(
    {
      id: SEARCH_MENU,
      title: 'Search OQM for "%s"',
      contexts: ['selection'],
      ...(patterns.length ? { documentUrlPatterns: patterns } : {}),
    },
    () => void chrome.runtime.lastError,
  );
}
/** The hostname of a website typed in the settings, or an error when it is not one. */
function siteHost(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const host = parseUrl(text.includes('://') ? text : `https://${text}`)?.hostname ?? '';
  if (!host.includes('.') && host !== 'localhost')
    throw new Error('Enter a website such as example.com.');
  return host;
}
const STORES_SCRIPT = 'oqm-stores';
const MAX_STORE_FILES = 50;
/**
 * Runs the page reader on imported stores' sites, as the manifest does for built-in stores. Each
 * site needs the person's permission, asked for when the store is imported.
 */
async function syncStoreScript() {
  const matches: string[] = [];
  for (const pattern of importedStores().flatMap((store) => store.matchPatterns))
    if (await chrome.permissions.contains({ origins: [pattern] })) matches.push(pattern);
  const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [STORES_SCRIPT] });
  if (registered.length) await chrome.scripting.unregisterContentScripts({ ids: [STORES_SCRIPT] });
  if (!matches.length) return;
  await chrome.scripting.registerContentScripts([
    { id: STORES_SCRIPT, js: ['content.js'], matches, runAt: 'document_idle' },
  ]);
}
/**
 * Tells these sites' open tabs that the stores changed, so they need no reload. A tab opened
 * before its store was taught has no page reader yet, so it is given one now.
 */
async function refreshStoreTabs(patterns: string[], inject = true) {
  if (!patterns.length) return;
  const tabs = await chrome.tabs.query({ url: patterns }).catch(() => []);
  for (const tab of tabs) {
    if (tab.id === undefined) continue;
    const told = await chrome.tabs
      .sendMessage(tab.id, { type: 'STORE_FILES_CHANGED' })
      .then((r) => !!r?.ok)
      .catch(() => false);
    if (!told && inject)
      await chrome.scripting
        .executeScript({ target: { tabId: tab.id }, files: ['content.js'] })
        .catch(() => {});
  }
}
/** Uses the saved store files, and puts the page reader on every site it should read. */
async function syncScripts(s: State) {
  useImportedStores(readStoreFiles(s.storeFiles));
  await syncStoreScript();
}
function searchQuery(query: unknown): string {
  if (typeof query !== 'string' || query.trim().length < 2)
    throw new Error('Enter at least two characters.');
  return query.trim().slice(0, 150);
}
/** Why an order has no storage block to go in, or '' when it has one. */
function blockProblem(s: State, p: Purchase): string {
  if (isObjectId(p.target.purchaseBlock)) return '';
  if (!s.settings.database)
    return 'No default database is chosen. Choose one in Connection settings, then a default storage block or one for this order. (Error STOCK-02)';
  if (targetKey(p.target) !== targetKey(s.settings))
    return `This order belongs to the database "${p.target.database}", but your default is "${s.settings.database}". Make "${p.target.database}" the default in Connection settings, then choose a storage block. (Error STOCK-02)`;
  return NO_PURCHASE_BLOCK;
}
async function requeue(s: State, p: Purchase) {
  useCurrentSettings(s, p);
  const problem = blockProblem(s, p);
  if (problem) throw new Error(problem);
  p.status = 'queued';
  p.attempts = 0;
  p.nextAttempt = undefined;
  await saveState(s);
  void serialized(runQueue);
}
async function reviewWindow(): Promise<chrome.windows.Window | undefined> {
  const { reviewWindow } = await chrome.storage.session.get<{ reviewWindow?: number }>(
    'reviewWindow',
  );
  if (!reviewWindow) return;
  try {
    return await chrome.windows.get(reviewWindow);
  } catch {
    /* Window closed. */
  }
}
/** Shows the review window, opening it again here if the open one is on another desktop. */
async function openReview(focus = true) {
  const open = await reviewWindow();
  if (open?.id && (!focus || (await focusWindow(open.id)))) return;
  const win = await chrome.windows.create({
    url: chrome.runtime.getURL('app.html'),
    type: 'popup',
    width: 1100,
    height: 830,
    focused: focus,
  });
  if (win?.id) await chrome.storage.session.set({ reviewWindow: win.id });
}
async function toggleReview() {
  const open = await reviewWindow();
  // A window behind others is brought forward first; a second press closes it.
  if (!open?.focused) await openReview();
  else await chrome.windows.remove(open.id!);
}
/**
 * Saves an order in the purchase inbox. One read from its page waits there for review; a receipt
 * added by hand goes to OQM by itself (`typed`). A repeated order number waits for the person to
 * choose which order to keep. `block` is the storage block chosen on a typed-in receipt.
 */
async function ingest(raw: Capture, typed = false, block?: string) {
  const c = validateCapture(raw);
  const s = await readState();
  // Carts are read for the sidebar's Items tab only; the purchase inbox holds orders.
  if (c.kind === 'cart') return { message: 'Carts are not added to the purchase inbox.' };
  if (!c.orderId || !c.products.length) {
    await chrome.storage.session.set({ draft: c });
    await chrome.action.setBadgeText({ text: '?' });
    return { message: 'Receipt needs more detail. Open Review to enter the order ID or products.' };
  }
  // An earlier reading, before the page finished loading, may have been incomplete.
  await chrome.storage.session.remove('draft');
  const { purchase, changed } = recordReceipt(s, c, typed);
  if (!changed) return { message: 'This receipt was already captured. No duplicate was created.' };
  // Without a connection, OQM is checked when the order is added instead.
  await checkDuplicate(s, purchase).catch(() => {});
  // Stock already added from the sidebar isn't added again for the order.
  markSidebarAdditions(s);
  purchase.autoSend = typed && !c.warnings.length;
  // Without a default storage block, a typed-in receipt goes in the block chosen on its form.
  if (typed && !s.settings.purchaseBlock && isObjectId(block))
    purchase.target.purchaseBlock = block;
  await sendReady(s);
  await saveState(s);
  await badge(s);
  if (isClosed(purchase)) return { message: 'This order’s stock was already added to OQM.' };
  if (duplicates(s.purchases).includes(purchase)) return { message: duplicateFound(purchase) };
  if (!purchase.approved)
    return {
      message: `Order saved in the purchase inbox, but not added to OQM yet. ${purchase.error ?? 'Review it, then choose Add to OQM.'}`,
    };
  void serialized(runQueue);
  return { message: 'Adding the order to OQM.' };
}
const duplicateFound = (p: Purchase) =>
  `Order ${p.orderId} has the same number as another order, so it wasn't added to OQM. Choose which to keep in the purchase inbox. (Error ORDER-09)`;
/**
 * Flags an order whose number is already on stock in OQM, unless the person said that's fine.
 * Orders in this browser with the same number are found by recordReceipt. Deletes nothing.
 */
async function checkDuplicate(s: State, p: Purchase): Promise<void> {
  // Once some of its stock is added, the stock found would be its own.
  const own = s.history?.some((h) => h.orderKey === p.key);
  if (p.duplicateOk || own) return;
  const flag = (titles: string[]) => {
    if (titles.length) p.duplicate ??= { products: [...new Set(titles)] };
  };
  flag(recordedStock(s, p).map((h) => h.title));
  flag((await stockOfOrder(await client(p.target), p)).map((f) => f.title));
}
/** Dismisses an order. Any of its stock already added goes back out of OQM: never the OQM items. */
async function dismiss(s: State, p: Purchase) {
  if (p.lines.some((l) => l.phase === 'done' && !isReceived(l)))
    try {
      await removeOrderStock(await client(p.target), s, p, () => saveState(s));
    } finally {
      await saveState(s);
    }
  p.status = 'ignored';
  p.completedAt = new Date().toISOString();
}
const NO_QUANTITY = 'Enter a quantity for each product, or skip it. (Error ORDER-05)';
const hasQuantities = (p: Purchase) =>
  p.lines.every((l) => l.excluded || l.phase === 'done' || positiveQuantity(l.product.quantity));
/** Lets an order go to OQM. A product with no OQM item sharing its codes becomes a new item. */
function approve(p: Purchase) {
  if (!hasQuantities(p)) throw new Error(NO_QUANTITY);
  for (const l of p.lines) if (!l.mapping && !l.choice) l.choice = 'new';
  p.approved = true;
  p.autoSend = undefined;
  p.error = undefined;
}
/**
 * Queues the orders that go to OQM by themselves. One that can't go yet says why, and is tried
 * again each time the queue runs.
 */
async function sendReady(s: State) {
  const flagged = duplicates(s.purchases);
  for (const p of Object.values(s.purchases)) {
    if (!p.autoSend || p.status !== 'review' || flagged.includes(p)) continue;
    useCurrentSettings(s, p);
    if (!hasQuantities(p)) p.error = NO_QUANTITY;
    else if (!(await getCredential(credentialKey(p.target)))) p.error = NOT_SIGNED_IN;
    else if (blockProblem(s, p)) p.error = blockProblem(s, p);
    else {
      approve(p);
      p.status = 'queued';
      p.attempts = 0;
      p.nextAttempt = undefined;
    }
  }
}
/**
 * Deletes purchase history orders (closed orders) older than the person's Delete purchase history
 * after setting, or all of them with `all`.
 */
function deleteCompleted(s: State, all = false): boolean {
  const cutoff = all ? Infinity : Date.now() - (s.completedDays ?? 0) * 86_400_000;
  if (!all && !s.completedDays) return false;
  let changed = false;
  for (const [key, p] of Object.entries(s.purchases))
    if (isPast(p) && Date.parse(completedAt(p)) <= cutoff) {
      delete s.purchases[key];
      changed = true;
    }
  return changed;
}
/** A lost connection, or a server too busy or failing: worth trying again later. */
const isTransient = (e: unknown) =>
  e instanceof ApiError && (e.status === 0 || e.status === 429 || e.status >= 500);
async function runQueue() {
  // Finish short batches; the alarm resumes unfinished work after worker suspension.
  const s = await readState();
  await sendReady(s);
  const deadline = Date.now() + 20_000;
  for (const p of Object.values(s.purchases)) {
    if (
      !p.approved ||
      !['queued', 'syncing'].includes(p.status) ||
      (p.nextAttempt && p.nextAttempt > Date.now())
    )
      continue;
    if (Date.now() > deadline) break;
    p.status = 'syncing';
    p.error = undefined;
    await saveState(s);
    try {
      const api = await client(p.target);
      await checkDuplicate(s, p);
      if (duplicates(s.purchases).includes(p)) {
        p.status = 'review';
        p.approved = false;
        await saveState(s);
        continue;
      }
      // A problem with one product leaves the others to be added, so the order can be partly
      // completed. A lost connection or busy server stops the whole order, to try again later.
      const failed: unknown[] = [];
      for (const line of p.lines) {
        if (line.excluded || line.phase === 'done') continue;
        if (Date.now() > deadline) break;
        try {
          await syncLine(api, s, p, line, () => saveState(s));
          if (line.mapping) s.mappings[mappingKey(p.target, line.product)] = line.mapping;
          await saveState(s);
        } catch (e) {
          line.error = errorText(e);
          if (isTransient(e)) throw e;
          failed.push(e);
          await saveState(s);
        }
      }
      if (failed.length) throw failed[0];
      p.status = p.lines.every((l) => l.excluded || l.phase === 'done') ? 'done' : 'queued';
      if (p.status === 'done') p.completedAt = new Date().toISOString();
      p.attempts = 0;
      p.nextAttempt = undefined;
    } catch (e) {
      p.error = errorText(e);
      p.attempts++;
      const transient = isTransient(e);
      p.status = transient && p.attempts < 5 ? 'queued' : 'error';
      p.nextAttempt = transient ? Date.now() + Math.min(60, 2 ** p.attempts) * 60_000 : undefined;
    }
    await saveState(s);
  }
  await badge(s);
}
function order(s: State, key: unknown): Purchase {
  if (typeof key !== 'string' || !s.purchases[key]) throw new Error(ORDER_GONE);
  return s.purchases[key];
}
/** An order line that can still be changed in Review: its stock isn't in OQM yet. */
function editableLine(p: Purchase, index: unknown): Line {
  if (isClosed(p))
    throw new Error(
      'This order was already imported or ignored, so it has nothing left to do. Refresh to see it. (Error ORDER-02)',
    );
  const line = p.lines[Number(index)];
  if (!line || line.phase === 'done')
    throw new Error(
      "This line can't be changed: its stock is already in OQM. Change it in OQM, or mark the line cancelled. (Error ORDER-03)",
    );
  if (line.stockUncertain)
    throw new Error(
      'First answer whether this line’s stock reached OQM, then edit it. (Error UNSURE-02)',
    );
  return line;
}
/** Adds stock chosen in the sidebar, recorded in the history as its own addition. */
async function addSidebarStock(
  s: State,
  api: OqmClient,
  item: InventoryItem,
  product: Product,
  stock: StockChoice,
  purchase?: PurchaseNote,
) {
  checkStock(stock);
  await addOnce(
    api,
    s,
    {
      id: crypto.randomUUID(),
      productKey: productKey(product),
      title: product.title,
      itemId: item.id,
      database: api.settings.database,
      block: stock.blockId,
      quantity: stock.quantity,
      purchase,
    },
    () => saveState(s),
  );
}
/**
 * Connection settings' Test connection: checks each step of connecting in turn and says which
 * worked. `ok` is null for a step that couldn't be checked because an earlier one failed.
 */
async function testConnection(settings: Settings): Promise<ConnectionCheck[]> {
  const checks: ConnectionCheck[] = [];
  const check = async (name: string, work: () => Promise<string>) => {
    if (checks.some((c) => c.ok !== true))
      return checks.push({ name, ok: null, detail: 'Not checked: fix the step above first.' });
    try {
      checks.push({ name, ok: true, detail: await work() });
    } catch (error) {
      checks.push({ name, ok: false, detail: errorText(error) });
    }
  };
  await check('Server', async () => {
    if (!(await chrome.permissions.contains({ origins: [`${settings.origin}/*`] })))
      throw new Error(NO_SERVER_ACCESS);
    await fetch(settings.origin, {
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    }).catch(() => {
      throw new Error(UNREACHABLE_SERVER);
    });
    return `Reached ${settings.origin}, and the browser trusts its certificate.`;
  });
  await check('Sign-in service', async () => {
    const { url } = await buildAuthRequest(settings, redirectAddress());
    await checkSignInPage(settings, url, redirectAddress());
    return `The sign-in service is set up for this extension (client "${settings.clientId}").`;
  });
  const credential = await getCredential(credentialKey(settings));
  let api: OqmClient | undefined;
  await check('Sign-in', async () => {
    if (!credential) throw new Error("You're not signed in yet. Choose Sign in. (Error SIGN-01)");
    api = await client(settings);
    return `Signed in as ${(await api.self()).name}.`;
  });
  await check('Databases', async () => {
    const databases = await api!.databases();
    if (!databases.length) throw new Error('OQM has no databases yet. Create one in OQM first.');
    const names = databases.map((db) => db.displayName || db.name).join(', ');
    return settings.database
      ? `${databases.length} found (${names}). Default: ${settings.database}.`
      : `${databases.length} found (${names}). No default database is chosen.`;
  });
  return checks;
}
async function command(
  message: Record<string, any>,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> {
  await ready;
  const type = message.type as MessageType;
  // Extension pages opened in tabs also have sender.tab; URL distinguishes them.
  const extensionPage = sender.url?.startsWith(chrome.runtime.getURL('')) === true;
  const page = !!sender.tab && !extensionPage;
  if (sender.id !== chrome.runtime.id) throw new Error(UNTRUSTED);
  if (page) {
    const u = parseUrl(sender.url);
    const site = storeFor(u);
    if (!u || !site || sender.frameId !== 0)
      throw new Error(
        "Only a supported store's main page can send products or orders. Reload the page; to read a new store, use Teach this store. (Error PAGE-02)",
      );
    if (type === 'OPEN_REVIEW') {
      await openReview();
      return;
    }
    if (type === 'CATALOG_CHANGED') {
      await markCatalogChanged(sender.tab!.id);
      return;
    }
    // Asked on page load: should this page open the sidebar on its first click?
    if (type === 'AUTO_OPEN_SITE') {
      const s = await readState();
      return autoOpenOn(s) && !!s.sidebarSites?.includes(u.hostname);
    }
    if (type === 'THEME_COLORS') {
      // Only Firefox can read its theme, and its background page shares the setting in
      // localStorage with the extension pages. Chrome's service worker has no localStorage.
      const theme = browserThemeApi();
      if (!theme || localStorage.getItem('matchBrowserTheme') !== '1') return null;
      const colors = themeColors(await theme.getCurrent());
      const mode = localStorage.getItem('theme');
      const dark =
        mode === 'dark' || (mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
      return colors && forMode(colors, dark);
    }
    // Asked on page load: content scripts can't read the extension's storage themselves. Store
    // files hold no secrets.
    if (type === 'STORE_FILES') return (await readState()).storeFiles ?? [];
    if (type !== 'CAPTURE') throw new Error(UNTRUSTED);
    const claimed = parseUrl(message.capture?.sourceUrl);
    if (
      !claimed ||
      claimed.origin !== u.origin ||
      claimed.pathname !== u.pathname ||
      message.capture.source !== site.id
    )
      throw new Error(
        "The order this page sent doesn't match the page itself, so it wasn't saved. Reload the page. (Error PAGE-03)",
      );
    // Pages opened while teaching a store are examples, never orders to keep.
    if (await teachingIn(sender.tab!.windowId))
      return { message: 'Not saved: Teach this store is open in this window.' };
    return ingest(message.capture);
  }
  if (!extensionPage) throw new Error(UNTRUSTED);
  const s = await readState();
  // With no default database, the sidebar names the database the person chose there.
  const chosen = withDatabase(s.settings, message.database);
  if (type.startsWith('CATALOG_') && message.target !== targetKey(chosen))
    throw new Error(
      'Your connection settings changed while this was open. Refresh the sidebar, then try again. (Error DB-03)',
    );
  switch (type) {
    // ===== Sidebar: OQM catalog lookups, new items and stock =====
    // Looks in every database, the default first, unless the sidebar names one.
    case 'CATALOG_LOOKUP': {
      const apis = message.database ? [await client(chosen)] : await everyDatabase(chosen);
      if (message.fresh === true) apis.forEach(forgetListed);
      return lookupEverywhere(apis, validateProduct(message.product));
    }
    // Every database, the default first, by item name or by ID.
    case 'CATALOG_SEARCH':
      return searchEverywhere(
        await everyDatabase(chosen),
        searchQuery(message.query),
        message.by === 'id' ? 'id' : 'name',
      );
    case 'ITEM_CATEGORIES':
      return (await client(chosen)).categories();
    case 'UNITS':
      return (await client(chosen)).units();
    case 'CATALOG_DETAILS': {
      const api = await client(chosen);
      const item = await api.getItem(message.itemId);
      return { item, ...(await itemLocations(api, item)) };
    }
    case 'CATALOG_SAVE': {
      if (message.confirmed !== true) throw new Error('Confirm the product before saving.');
      if (!message.choice) throw new Error('Choose an existing item or create a new one.');
      const api = await client(chosen);
      const product = validateProduct(message.product);
      const item = await saveCatalogProduct(
        api,
        s,
        product,
        message.choice,
        () => saveState(s),
        chosen,
      );
      let imageError: string | undefined;
      try {
        if (message.saveImage !== false) await attachProductImage(api, item, product);
      } catch (error) {
        imageError = errorText(error);
      }
      const purchase = checkPurchaseNote(message.purchase);
      try {
        await addSidebarStock(s, api, item, product, message.stock, purchase);
        // With nothing added, the purchase's details are kept in the item's description.
        if (!message.stock?.quantity) await notePurchase(api, item, purchase, 0);
      } catch (error) {
        throw new Error(
          `${item.name} is saved in OQM, but its stock was not added: ${errorText(error)}`,
        );
      }
      return { ...item, imageError };
    }
    case 'CATALOG_STOCK': {
      const api = await client(chosen);
      const item = await api.getItem(message.itemId);
      const product = validateProduct(message.product);
      await addSidebarStock(
        s,
        api,
        item,
        product,
        message.stock,
        checkPurchaseNote(message.purchase),
      );
      return item;
    }
    case 'STORAGE_BLOCKS': {
      const blocks = await (await client(chosen)).storageBlocks();
      // The default storage block belongs to the default database. With none, the person chooses.
      const { purchaseBlock, database } = s.settings;
      const usable = chosen.database === database && blocks.some((b) => b.id === purchaseBlock);
      return { blocks: labelled(blocks), preselect: usable ? purchaseBlock : '' };
    }
    case 'DATABASES':
      return (await client(s.settings)).databases();
    case 'APP_OPENED':
      // The sidebar gets out of the way while the main page is open.
      for (const sidebar of sidebars.values()) sidebar.postMessage('close');
      return;
    // Each time the main page loads: finds order lines whose stock was added from the sidebar
    // since, and tries queued orders again.
    case 'CHECK_ORDERS': {
      const changed = markSidebarAdditions(s);
      // TODO: (After nonstorage update) Uncomment when the non-storage options are added to core OQM. Each reload then
      // checks every incoming item is still where it was added, and moves the ones that have moved
      // to Received Orders (an order with both shows "(X/Y Pending)" and "(X/Y Received)").
      // if (s.settings.database && (await getCredential(credentialKey(s.settings))))
      //   changed = (await checkReceived(await client(s.settings), s)) || changed;
      if (changed) {
        await saveState(s);
        await badge(s);
      }
      void serialized(runQueue);
      return;
    }
    // ===== Connection settings and sign-in =====
    case 'STATE': {
      const { draft } = await chrome.storage.session.get<{ draft?: unknown }>('draft');
      const key = credentialKey(s.settings);
      return {
        ...s,
        draft,
        // Having a session does not mean Keycloak still accepts it.
        hasCredentials: !!(await getCredential(key)),
        remembered: await isRemembered(key),
      };
    }
    case 'SAVE_SETTINGS': {
      const settings = validateSettings(message.settings);
      if (!(await chrome.permissions.contains({ origins: [`${settings.origin}/*`] })))
        throw new Error(NO_SERVER_ACCESS);
      // Saved first, so a server that can't be reached right now never loses a change.
      s.settings = settings;
      await saveState(s);
      const credential = await getCredential(credentialKey(settings));
      // Without a sign-in the settings are only saved; they are checked at the next login.
      if (!credential) return { who: '', databases: [], database: settings.database };
      await saveCredential(credential, message.remember === true);
      return connect(s, settings);
    }
    case 'WHOAMI':
      return (await (await client(s.settings)).self()).name;
    case 'TEST_CONNECTION':
      return testConnection(s.settings);
    case 'DISCONNECT': {
      const credential = await getCredential(credentialKey(s.settings));
      await forgetSession();
      // Logging out here still counts if the server cannot be reached.
      if (credential)
        await revokeSession(s.settings, credential.clientId, credential.refreshToken).catch(
          () => {},
        );
      return;
    }
    // ===== Purchase review: matching captured orders to OQM items and sending them =====
    case 'SEARCH': {
      const p = order(s, message.key);
      const api = await client(p.target);
      return api.search(searchQuery(message.query));
    }
    case 'SUGGEST': {
      const p = order(s, message.key);
      const line = p.lines[message.index];
      if (!line) throw new Error(ORDER_GONE);
      // Only suggest items sharing one of the product's codes. Name searches are asked for.
      const api = await client(p.target);
      return findByIdentifiers(api, productIdentifiers(line.product));
    }
    // An item's pencil in the purchase inbox: the fields it sends to OQM.
    case 'LINE_FIELDS': {
      const p = order(s, message.key);
      const fields = Object.entries(message.fields ?? {});
      if (
        fields.some(
          ([field, text]) => !Object.hasOwn(LINE_FIELDS, field) || typeof text !== 'string',
        )
      )
        throw new Error(UNTRUSTED);
      // Manage order on an item already in OQM: its edits go to the OQM item. Its stock's amount
      // stays as added, so the quantity can't change here.
      const added = p.lines[message.index];
      if (added?.phase === 'done' && !added.stockUncertain) {
        if (fields.some(([field]) => field === 'quantity'))
          throw new Error('Change the amount of stock already added in OQM. (Error ORDER-03)');
        const edited = structuredClone(added);
        for (const [field, text] of fields)
          setLineField(edited, field as LineField, text as string);
        await updateAddedItem(await client(p.target), added, edited);
        added.product = edited.product;
        added.error = undefined;
        await saveState(s);
        return;
      }
      const line = editableLine(p, message.index);
      // All or nothing: a field that can't be saved leaves the line as it was.
      const edited = structuredClone(line);
      for (const [field, text] of fields) setLineField(edited, field as LineField, text as string);
      Object.assign(line, edited);
      line.error = undefined;
      p.status = 'review';
      p.error = undefined;
      p.approved = false;
      p.autoSend = undefined;
      await saveState(s);
      return;
    }
    case 'RESOLVE': {
      const p = order(s, message.key);
      const line = editableLine(p, message.index);
      if (message.choice === 'skip') {
        line.excluded = true;
        await saveState(s);
        return;
      }
      if (message.choice === 'include') {
        line.excluded = false;
        line.error = undefined;
        await saveState(s);
        return;
      }
      if (!positiveInteger(message.quantity))
        throw new Error('Enter a positive whole number for the quantity.');
      line.product.quantity = message.quantity;
      line.excluded = false;
      if (message.choice === 'existing') {
        const api = await client(p.target);
        const item = await api.getItem(message.itemId);
        line.mapping = mappingFor(item, line.product);
        line.choice = 'existing';
        line.itemId = item.id;
      } else if (message.choice === 'new') {
        // A line matched to an existing item but not yet written can still change its mind.
        if (line.phase !== 'pending' || (line.itemId && line.choice !== 'existing'))
          throw new Error(
            'A previous write may have created this item. Link the existing item instead.',
          );
        line.itemId = undefined;
        if (typeof message.name !== 'string' || !message.name.trim() || message.name.length > 500)
          throw new Error('Enter a product name (up to 500 characters).');
        line.choice = 'new';
        line.newName = message.name.trim();
        line.mapping = undefined;
      } else throw new Error(UNTRUSTED);
      line.error = undefined;
      p.status = 'review';
      p.error = undefined;
      p.approved = false;
      p.autoSend = undefined;
      await saveState(s);
      return;
    }
    // Add to OQM, in the sidebar's and the main page's purchase inbox.
    case 'APPROVE': {
      const p = order(s, message.key);
      if (isClosed(p)) return;
      if (message.confirmed !== true)
        throw new Error('Confirm that the order was placed and its quantities are correct.');
      if (!hasQuantities(p)) throw new Error(NO_QUANTITY);
      useCurrentSettings(s, p);
      // Without a block for purchased stock, the one chosen for this order in the sidebar.
      if (!s.settings.purchaseBlock && !p.approved)
        p.target.purchaseBlock = isObjectId(message.block) ? message.block : '';
      // Before anything is asked of OQM, which needs a database.
      const problem = blockProblem(s, p);
      if (problem) throw new Error(problem);
      await checkDuplicate(s, p);
      if (duplicates(s.purchases).includes(p)) {
        await saveState(s);
        await badge(s);
        throw new Error(duplicateFound(p));
      }
      approve(p);
      await requeue(s, p);
      return { message: 'Adding to OQM. The order moves to Completed Orders on the full page.' };
    }
    // What the person chose to do about a repeated order number.
    case 'DUPLICATE': {
      const p = order(s, message.key);
      if (!duplicates(s.purchases).includes(p)) return;
      const { orders, inOqm } = duplicateGroup(s.purchases, p);
      if (!Array.isArray(message.remove)) throw new Error(UNTRUSTED);
      const remove = new Set(message.remove);
      // '' is the copy in OQM only; any other key must be one of the copies shown.
      const copies = [...orders.map((o) => o.key), ...(inOqm ? [''] : [])];
      if ([...remove].some((key) => typeof key !== 'string' || !copies.includes(key)))
        throw new Error(UNTRUSTED);
      if (remove.size === copies.length)
        throw new Error('Keep at least one of the orders with this number.');
      const deleted = orders.filter((o) => remove.has(o.key));
      if (deleted.some((o) => o.lines.some((l) => l.stockUncertain)))
        throw new Error(
          'First answer whether the deleted order’s stock reached OQM. (Error UNSURE-02)',
        );
      if (inOqm && remove.has(''))
        await removeOtherOrderStock(await client(inOqm.target), s, inOqm, () => saveState(s));
      for (const o of deleted) await dismiss(s, o);
      // The orders kept are settled: their number is never flagged again.
      for (const o of orders) {
        o.duplicate = undefined;
        if (!remove.has(o.key)) o.duplicateOk = true;
      }
      await saveState(s);
      await badge(s);
      // A receipt added by hand carries on by itself.
      void serialized(runQueue);
      return;
    }
    // A dismissed order none of which was added, opened again on its store's page.
    case 'REOPEN': {
      const p = order(s, message.key);
      if (p.status !== 'ignored' || p.lines.some((l) => l.phase === 'done')) return;
      p.status = 'review';
      p.completedAt = undefined;
      await saveState(s);
      await badge(s);
      return;
    }
    case 'RETRY': {
      const p = order(s, message.key);
      if (!p.approved)
        throw new Error(
          'This order needs review: check its quantities and approve it first. (Error ORDER-05)',
        );
      if (isClosed(p)) return;
      await requeue(s, p);
      return;
    }
    case 'IGNORE': {
      const p = order(s, message.key);
      await dismiss(s, p);
      await saveState(s);
      await badge(s);
      return;
    }
    case 'MANUAL': {
      if (message.confirmed !== true) throw new Error('Confirm this is a completed purchase.');
      const c = validateCapture({
        ...message.capture,
        kind: 'order-detail',
        warnings: [],
      });
      if (!c.orderId || !c.products.length)
        throw new Error('Enter an order ID and at least one product.');
      const result = await ingest(c, true, message.block);
      await chrome.storage.session.remove('draft');
      return result;
    }
    // A file made by Export Purchase Inbox. Its orders are added like manual receipts for review.
    case 'IMPORT_CSV': {
      if (typeof message.text !== 'string') throw new Error('Choose a CSV file to import.');
      const { captures, skipped } = csvToCaptures(message.text);
      if (!captures.length)
        throw new Error(
          'That CSV has no orders the extension could read under its header row. (Error FILE-02)',
        );
      // Orders already sent to OQM, by the history, are not imported again.
      const sent = new Set((s.history ?? []).map((h) => h.orderKey));
      let alreadyAdded = 0;
      let imported = 0;
      let unread = skipped;
      for (const capture of captures) {
        if (sent.has(purchaseKey(capture))) {
          alreadyAdded++;
          continue;
        }
        try {
          await ingest(capture);
          imported++;
        } catch {
          unread += capture.products.length;
        }
      }
      return {
        message: `Read ${imported} order${imported === 1 ? '' : 's'} from the CSV. Ones already saved are not duplicated.${alreadyAdded ? ` ${alreadyAdded} already added to OQM before, so left out.` : ''}${unread ? ` ${unread} row${unread === 1 ? '' : 's'} could not be read.` : ''}`,
      };
    }
    case 'DELIVERY': {
      const p = order(s, message.key);
      const line = p.lines[message.index];
      if (!line || !['incoming', 'received', 'cancelled'].includes(message.status))
        throw new Error(UNTRUSTED);
      try {
        await setDeliveryStatus(await client(p.target), s, p, line, message.status, () =>
          saveState(s),
        );
        line.deliveryStatus = message.status;
        line.error = undefined;
      } catch (e) {
        line.error = errorText(e);
        throw e;
      } finally {
        await saveState(s);
      }
      return;
    }
    case 'REMOVE_FROM_OQM': {
      const p = order(s, message.key);
      try {
        await removeOrderStock(await client(p.target), s, p, () => saveState(s));
        // An order not fully added stops adding the rest.
        if (!isClosed(p)) {
          p.status = 'ignored';
          p.completedAt = new Date().toISOString();
        }
      } finally {
        await saveState(s);
        await badge(s);
      }
      return;
    }
    case 'REMOVE_FROM_ORDER': {
      const p = order(s, message.key);
      const indexes = message.indexes;
      if (!Array.isArray(indexes) || !indexes.every((i) => p.lines[i])) throw new Error(UNTRUSTED);
      if (p.status === 'queued' || p.status === 'syncing')
        throw new Error(
          'This order is being added to OQM. Wait until it finishes, then try again. (Error ORDER-08)',
        );
      if (indexes.some((i) => p.lines[i].stockUncertain))
        throw new Error(
          'First answer whether each checked item’s stock reached OQM. (Error UNSURE-02)',
        );
      const api = await client(p.target);
      for (const i of indexes) await untagLine(api, p, p.lines[i]);
      p.lines = p.lines.filter((_, i) => !indexes.includes(i));
      // An order with nothing left in it is gone.
      if (!p.lines.length) delete s.purchases[p.key];
      await saveState(s);
      await badge(s);
      return;
    }
    case 'STOCK_RESOLVE': {
      const p = order(s, message.key);
      const line = p.lines[message.index];
      if (!line?.stockUncertain || typeof message.happened !== 'boolean')
        throw new Error(
          'This line has no stock change waiting for an answer. Refresh the page. (Error ORDER-01)',
        );
      resolveStock(s, p, line, message.happened);
      // A line still importing carries on; the answer may mean its stock is still to be added.
      if (line.phase !== 'done' && p.approved) await requeue(s, p);
      else await saveState(s);
      return;
    }
    // Delete purchase history: the orders added to OQM, and dismissed ones.
    case 'CLEAR_PURCHASE_HISTORY':
      deleteCompleted(s, true);
      await saveState(s);
      await badge(s);
      return;
    // Forgets every stock addition this extension made. Importing an old export afterwards can
    // then add its stock again.
    case 'CLEAR_STOCK_RECORD':
      s.history = [];
      await saveState(s);
      return;
    // ===== User preferences =====
    case 'SET_AUTO_OPEN':
      s.autoOpen = message.enabled === true;
      await saveState(s);
      return;
    // The sidebar's quick settings: the default database. Storage blocks belong to one database,
    // so the default storage block is cleared when it changes.
    case 'SET_DATABASE': {
      const database = typeof message.database === 'string' ? message.database : '';
      if (database !== s.settings.database)
        s.settings = validateSettings({ ...s.settings, database, purchaseBlock: '' });
      await saveState(s);
      return;
    }
    // User Preferences' New items: which fields start filled in from the product page.
    // Its switch and its field checkboxes are saved separately, so turning the switch off keeps
    // each field's choice.
    case 'SET_NEW_ITEM_DEFAULTS': {
      if (typeof message.enabled === 'boolean') s.fillNewItems = message.enabled;
      if (message.fields)
        s.newItemDefaults = checkedFields(Object.keys(NEW_ITEM_FIELDS), message.fields);
      await saveState(s);
      return;
    }
    // Delete purchase history after: 0 keeps the history until it is deleted by hand.
    case 'SET_COMPLETED_DAYS': {
      const days = Number(message.days);
      s.completedDays = Number.isInteger(days) && days > 0 && days <= 3650 ? days : 0;
      deleteCompleted(s);
      await saveState(s);
      await badge(s);
      return;
    }
    // ===== Sites the sidebar opens on, and Search OQM menu sites =====
    // The sidebar reports each store website it is open on; remembered only while auto-open is on.
    case 'SIDEBAR_SITE_ADD': {
      const host = typeof message.host === 'string' ? message.host : '';
      if (!autoOpenOn(s) || !storeFor(parseUrl(`https://${host}/`))) return;
      if (s.sidebarBlockedSites?.includes(host)) return;
      s.sidebarSites ??= [];
      if (!s.sidebarSites.includes(host)) {
        s.sidebarSites.push(host);
        await saveState(s);
      }
      return;
    }
    // Block: the sidebar stops opening on the site by itself, and isn't added back after use.
    case 'SIDEBAR_SITE_BLOCK': {
      const host = typeof message.host === 'string' ? message.host : '';
      s.sidebarSites = (s.sidebarSites ?? []).filter((site) => site !== host);
      s.sidebarBlockedSites = [...new Set([...(s.sidebarBlockedSites ?? []), host])].filter(
        Boolean,
      );
      await saveState(s);
      return;
    }
    // Unblock: the site is checked again, so the sidebar opens there by itself.
    case 'SIDEBAR_SITE_UNBLOCK': {
      const host = typeof message.host === 'string' ? message.host : '';
      s.sidebarBlockedSites = (s.sidebarBlockedSites ?? []).filter((site) => site !== host);
      s.sidebarSites = [...new Set([...(s.sidebarSites ?? []), host])].filter(Boolean);
      await saveState(s);
      return;
    }
    case 'SET_SEARCH_MENU':
      s.searchMenu = message.enabled === true;
      await saveState(s);
      return updateSearchMenu(s);
    case 'SEARCH_SITE_ADD': {
      const host = siteHost(message.host);
      s.searchMenuSites ??= [];
      if (!s.searchMenuSites.includes(host)) s.searchMenuSites.push(host);
      await saveState(s);
      await updateSearchMenu(s);
      return host;
    }
    case 'SEARCH_SITE_REMOVE':
      s.searchMenuSites = (s.searchMenuSites ?? []).filter((site) => site !== message.host);
      await saveState(s);
      return updateSearchMenu(s);
    // ===== Added store files =====
    // Teach this store starts or stops in a sidebar: orders its window reads aren't saved meanwhile.
    case 'TEACHING':
      if (!Number.isInteger(message.windowId)) throw new Error('No window.');
      await setTeaching(message.windowId, message.on === true);
      return;
    // Adds a store file from Settings → Stores or Teach this store; a file for the same store
    // replaces the old one. The page asks for the store's sites first.
    case 'STORE_IMPORT': {
      const text = String(message.text ?? '');
      const store = checkImport(parseStoreFile(text));
      const others = (s.storeFiles ?? []).filter((saved) => storeIdOf(saved) !== store.id);
      if (others.length >= MAX_STORE_FILES)
        throw new Error(
          `Up to ${MAX_STORE_FILES} stores can be added. Remove one you no longer use first. (Error FILE-05)`,
        );
      const replaced = others.length < (s.storeFiles ?? []).length;
      s.storeFiles = [...others, text];
      await saveState(s);
      await syncScripts(s);
      // Not awaited: the tabs ask this worker for the store files while they update.
      void refreshStoreTabs(store.matchPatterns);
      return { name: store.name, replaced };
    }
    case 'STORE_REMOVE': {
      const removed = (s.storeFiles ?? [])[message.index];
      s.storeFiles = (s.storeFiles ?? []).filter((_, i) => i !== message.index);
      await saveState(s);
      await syncScripts(s);
      try {
        // Not awaited, as when importing. Tabs without the page reader have nothing to forget.
        if (removed)
          void refreshStoreTabs(checkImport(parseStoreFile(removed)).matchPatterns, false);
      } catch {
        /* A file that no longer reads has no tabs to tell. */
      }
      return;
    }
    // ===== Backup, restore, clearing everything, and opening the review page =====
    case 'EXPORT':
      return { version: 1, exportedAt: new Date().toISOString(), ...s };
    // Replaces all local data with a file made by Export. Sign-ins are not part of a backup.
    case 'IMPORT_BACKUP': {
      const backup = message.backup;
      const isRecord = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
      if (
        !isRecord(backup) ||
        backup.version !== 1 ||
        !isRecord(backup.purchases) ||
        !isRecord(backup.mappings)
      )
        throw new Error(
          "That file isn't an OQM Browser Extension backup. Choose the .json file Export backup saved. (Error FILE-03)",
        );
      const { version: _version, exportedAt: _exportedAt, ...imported } = backup;
      const restored: State = { ...imported, settings: validateSettings(backup.settings) };
      await saveState(restored);
      await badge(restored);
      await updateSearchMenu(restored);
      await syncScripts(restored).catch(() => {});
      return;
    }
    // One part of the backup (see BACKUP_PARTS), on its own.
    case 'EXPORT_PART': {
      const part = BACKUP_PARTS[message.part as BackupPart];
      if (!part) throw new Error('Choose what to export.');
      const data = Object.fromEntries(part.keys.map((key) => [key, s[key]]));
      return { version: 1, part: message.part, exportedAt: new Date().toISOString(), data };
    }
    // Replaces one part of the local data with a file made by its Export. The rest is kept.
    case 'IMPORT_PART': {
      const backup = message.backup;
      const part = BACKUP_PARTS[backup?.part as BackupPart];
      if (
        backup?.version !== 1 ||
        !part ||
        !backup.data ||
        typeof backup.data !== 'object' ||
        Array.isArray(backup.data)
      )
        throw new Error(
          "That file isn't an OQM Browser Extension export. Choose a .json file one of the Export buttons on this page saved. (Error FILE-03)",
        );
      const restored: Record<string, unknown> = { ...s };
      for (const key of part.keys) restored[key] = backup.data[key];
      if (backup.part === 'settings') restored.settings = validateSettings(backup.data.settings);
      restored.purchases ??= {};
      restored.mappings ??= {};
      await saveState(restored as unknown as State);
      await badge(restored as unknown as State);
      await updateSearchMenu(restored as unknown as State);
      await syncScripts(restored as unknown as State).catch(() => {});
      return part.name;
    }
    // Deletes everything this extension saved: records, settings and sign-ins.
    case 'CLEAR_ALL': {
      await forgetSession();
      await chrome.storage.local.clear();
      await chrome.storage.session.clear();
      // The one-time move to the public client has nothing left to move.
      await chrome.storage.local.set({ publicClient: true });
      const fresh = await readState();
      await badge(fresh);
      await updateSearchMenu(fresh);
      await syncScripts(fresh).catch(() => {});
      return;
    }
    case 'OPEN_REVIEW':
      return openReview();
    default:
      // A page built after the running background sends operations it does not know yet.
      throw new Error(
        'Unknown operation. The extension was updated: reopen this page, then try again. (Error EXT-02)',
      );
  }
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!message || typeof message.type !== 'string') return;
  if (message.type === 'OPEN_CATALOG') {
    // Call immediately within the click gesture; the serialized queue can lose it.
    if (
      sender.id !== chrome.runtime.id ||
      sender.frameId !== 0 ||
      !storeFor(parseUrl(sender.url)) ||
      !sender.tab?.id
    ) {
      reply({ ok: false, error: 'Only a store page can open the sidebar.' });
      return;
    }
    const tabId = sender.tab.id;
    // A sidebar already open in this window is kept: opening one for the tab would replace it.
    const opened = sidebars.has(sender.tab.windowId)
      ? Promise.resolve()
      : sidePanel
        ? sidePanel.open({ tabId })
        : popupSidebar
          ? openPopupSidebar()
          : firefoxSidebar!.open();
    opened
      .then(async () => {
        await ready;
        await markCatalogChanged(tabId);
        reply({ ok: true });
      })
      .catch(async (e) => {
        // Firefox opens its sidebar only from a direct browser action (and Opera's popup may not
        // open from a page), but a sidebar that is already open still switches to the product.
        if (!sidePanel) await ready.then(() => markCatalogChanged(tabId)).catch(() => {});
        reply({ ok: false, error: errorText(e) });
      });
    return true;
  }
  (message.type === 'SIGN_IN'
    ? signIn(message, sender)
    : serialized(() => command(message, sender))
  )
    .then((data) => reply({ ok: true, data }))
    // `field` names the Connection settings input a SettingsError is about.
    .catch((e) => reply({ ok: false, error: errorText(e), field: e?.field }));
  return true;
});
/**
 * The windows whose sidebar is teaching a store (src/ui/teach.ts). Orders read there are not
 * saved, so teaching never adds anything to the purchase inbox or OQM.
 */
async function teachingIn(windowId: number): Promise<boolean> {
  const { teaching } = await chrome.storage.session.get<{ teaching?: number[] }>('teaching');
  return !!teaching?.includes(windowId);
}
async function setTeaching(windowId: number, on: boolean) {
  const { teaching = [] } = await chrome.storage.session.get<{ teaching?: number[] }>('teaching');
  const rest = teaching.filter((id) => id !== windowId);
  await chrome.storage.session.set({ teaching: on ? [...rest, windowId] : rest });
}
// Each open Chrome sidebar keeps a port here so the shortcut can close it (Chrome 121 has no
// sidePanel.close). The map is read synchronously because sidePanel.open needs the key press.
const sidebars = new Map<number, chrome.runtime.Port>();
chrome.runtime.onConnect.addListener((port) => {
  const windowId = Number(port.name.replace('sidebar:', ''));
  if (port.sender?.url !== chrome.runtime.getURL('sidebar.html') || !Number.isInteger(windowId))
    return port.disconnect();
  sidebars.set(windowId, port);
  port.onDisconnect.addListener(() => {
    if (sidebars.get(windowId) === port) sidebars.delete(windowId);
    // A closed sidebar can't be teaching any more.
    void setTeaching(windowId, false);
  });
});
chrome.commands.onCommand.addListener((name, tab) => {
  // Firefox toggles its own sidebar; a key press counts as the user action it requires.
  if (name === 'toggle-sidebar' && firefoxSidebar && !sidePanel) void firefoxSidebar.toggle();
  else if (name === 'toggle-sidebar' && tab?.windowId !== undefined) {
    const sidebar = sidebars.get(tab.windowId);
    if (sidebar) sidebar.postMessage('close');
    else if (sidePanel) void sidePanel.open({ windowId: tab.windowId }).catch(() => {});
    else void openPopupSidebar().catch(() => {});
  }
  if (name === 'toggle-app') void toggleReview().catch(() => {});
});
// The toolbar button opens the inventory sidebar; there is no popup.
if (sidePanel) void sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
else if (popupSidebar) {
  // Clear the panel behavior an earlier version set in Opera, so the click opens the popup.
  void chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
  void chrome.action.setPopup({ popup: 'sidebar.html' }).catch(() => {});
} else chrome.action.onClicked.addListener(() => void firefoxSidebar?.toggle());
// The sidebar searches for the right-clicked text and shows the results in its Item tab.
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== SEARCH_MENU || !info.selectionText || !tab) return;
  // Open immediately within the click gesture, before any storage call.
  const opened = sidePanel
    ? sidePanel.open({ windowId: tab.windowId })
    : popupSidebar
      ? openPopupSidebar()
      : firefoxSidebar!.open();
  void opened.catch(() => {});
  void chrome.storage.session.set({
    menuSearch: { query: info.selectionText.trim().slice(0, 150) },
  });
});
chrome.runtime.onInstalled.addListener(() => {
  void ready.then(async () => {
    await chrome.alarms.create('oqm-queue', { periodInMinutes: 1 });
    const s = await readState();
    await badge(s);
    await updateSearchMenu(s);
    await syncScripts(s).catch(() => {});
  });
});
// Sites can change their address without a page load, which a content script can't see cheaply.
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.url) void chrome.tabs.sendMessage(tabId, { type: 'RESCAN' }).catch(() => {});
  if (change.status === 'complete') void sidebarOffOnMainPage(tabId).catch(() => {});
});
/**
 * The sidebar is turned off in the main page's tab, with the browser's own setting for a tab, and
 * back on when that tab goes to another page. Other tabs keep it. Firefox has no such setting.
 * Without the tabs permission a tab's address can't be read, so this asks which of the
 * extension's own pages is open in the tab.
 */
async function sidebarOffOnMainPage(tabId: number) {
  if (!sidePanel) return;
  const pages = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.TAB],
    tabIds: [tabId],
  });
  const mainPage = pages.some((p) => p.documentUrl?.startsWith(chrome.runtime.getURL('app.html')));
  if (mainPage) await sidePanel.setOptions({ tabId, enabled: false }).catch(() => {});
  else if ((await sidePanel.getOptions({ tabId }).catch(() => undefined))?.enabled === false)
    await sidePanel.setOptions({ tabId, enabled: true }).catch(() => {});
}
chrome.permissions.onRemoved.addListener(() => {
  void ready.then(async () => syncScripts(await readState())).catch(() => {});
});
chrome.runtime.onStartup.addListener(() => {
  void ready.then(async () => {
    await chrome.alarms.create('oqm-queue', { periodInMinutes: 1 });
    const s = await readState();
    await updateSearchMenu(s);
    await syncScripts(s).catch(() => {});
    await serialized(runQueue);
  });
});
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'oqm-queue')
    void serialized(async () => {
      await ready;
      await runQueue();
      // Completed items and orders past the Delete completed after setting go.
      const s = await readState();
      if (deleteCompleted(s)) await saveState(s);
    });
});
