// The inventory sidebar (public/sidebar.html). In order below: shared sidebar state; showing a
// product (showProduct); the purchase inbox's orders (renderInbox); refreshing from the page
// (refresh); Search OQM (searchOqm); the quick settings menu; Connection settings
// (saveConnection); then the event handlers and stock submission (submitStockForm). The stock and
// new item forms are in item-forms.ts, and Teach this store is in teach.ts.
import { readStoreFiles, siteFor, stores, useImportedStores } from '../adapters/stores';
import { suggestedItemName } from '../recognition/clean-name';
import {
  autoOpenOn,
  duplicates,
  isClosed,
  CONTACT_EMAIL,
  NO_SERVER_ACCESS,
  parseUrl,
  searchMenuOn,
  STORAGE_TYPES,
  targetKey,
  type StorageType,
  type InventoryItem,
  type OqmQuantity,
  type Product,
  sameOrder,
  type Purchase,
  type Settings,
  type State,
} from '../domain';
import { downloadPurchaseInbox } from '../csv';
import type { CatalogChoice, CatalogMatch } from '../oqm/catalog';
import type { PageState } from '../messages';
import { errorCode } from '../errors';
import {
  byId,
  describeInvalidFields,
  errorHtml,
  errorText,
  esc,
  markSettingsField,
  rpc,
  statusWriter,
  typedOrigin,
} from './rpc';
import { productIdentifiers } from '../recognition/details';
import { focusWindow } from './browser';
import { resumeTeach, startTeach, stopTeach, teachClick } from './teach';
import {
  field,
  itemFieldsChoice,
  lockedStockFields,
  newItemForm,
  purchaseChoice,
  rowListClick,
  stockChoice,
  stockFields,
  typeTooltip,
  type StorageBlocks,
} from './item-forms';
import { databaseChoices, type Database } from './choices';
import {
  DISMISS_ORDER,
  duplicateChoice,
  toggleDuplicateTrash,
  duplicateBanner,
  editedFields,
  itemEditor,
  orderCard,
} from './order-card';

const status = byId('status');
const details = byId('details');
const connectionPanel = byId('panel-connection');
const teachPanel = byId('panel-teach');
const teachBody = byId('teach-body');
const connectionForm = byId<HTMLFormElement>('connection-form');
const input = (id: string) => connectionForm.querySelector<HTMLInputElement>(`#${id}`)!;
let products: Product[] = [];
let matches = new Map<string, CatalogMatch[]>();
// What kind of order page this is, if any: a cart's products open as items, one at a time.
let orderKind: 'cart' | 'order-detail' | undefined;
// The order whose details page is open, if any: it comes first in the inbox.
let orderKey: string | undefined;
// The cart product opened in full, from the list of the cart's products.
let openedId: string | undefined;
let target = '';
let tabId: number | undefined;
let signature = '';
let generation = 0;
let pageRequest = 0;
let detailGeneration = 0;
let busy = false;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
// An OQM item found by name, and the database it is in.
type SearchResult = InventoryItem & { database: string };
let current: PageState | undefined;

const NO_BLOCKS: StorageBlocks = { blocks: [], preselect: '' };
// Each database's OQM storage blocks offered for new stock, loaded once per refresh.
let storageBlocks = new Map<string, Promise<StorageBlocks>>();
// The same, once loaded, for the inbox's orders to choose from.
let loadedBlocks = new Map<string, StorageBlocks>();
// The storage block chosen for each order in the inbox, kept across redraws.
const orderBlocks = new Map<string, string>();
// The default storage block (settings.purchaseBlock), to notice when it changes.
let defaultBlock = '';
/** The storage blocks of `database` (the default one when blank). */
function blocksFor(database: string): Promise<StorageBlocks> {
  const db = database || current?.settings.database || '';
  if (!current?.hasCredentials || !db) return Promise.resolve(NO_BLOCKS);
  if (!storageBlocks.has(db))
    storageBlocks.set(
      db,
      rpc('STORAGE_BLOCKS', { database: db })
        .catch(() => NO_BLOCKS)
        .then((blocks) => (loadedBlocks.set(db, blocks), blocks)),
    );
  return storageBlocks.get(db)!;
}
/**
 * The storage blocks an inbox order can be added to, when no default storage block is set. Loads
 * them first if needed.
 */
function orderBlockChoice(p: Purchase): StorageBlocks | undefined {
  if (!current?.hasCredentials || current.settings.purchaseBlock) return undefined;
  const db = p.target.database || current.settings.database;
  if (!db) return undefined;
  const loaded = loadedBlocks.get(db);
  if (!loaded) {
    void blocksFor(db).then(() => renderInbox());
    return undefined;
  }
  return { blocks: loaded.blocks, preselect: orderBlocks.get(p.key) ?? '' };
}
/** The connection a catalog message is for: the server, and `database` or the default one. */
const targetFor = (database: string) =>
  current
    ? targetKey({ ...current.settings, database: database || current.settings.database })
    : '';
/** Firefox has no sidePanel API; its sidebar is closed and titled through `browser`. */
const firefoxSidebar = (
  globalThis as {
    browser?: {
      sidebarAction?: {
        close(): Promise<void>;
        setTitle(details: { title: string }): Promise<void>;
      };
    };
  }
).browser?.sidebarAction;
// Opera shows this page as the toolbar popup, which needs a set width.
if (chrome.extension?.getViews({ type: 'popup' }).includes(window))
  document.body.classList.add('popup');
// The site to request an integration for: set when no products could be read from the open page.
let unreadSite: string | undefined;
let pageUrl: string | undefined;
// An order shows in the sidebar's purchase inbox until it is added to OQM or dismissed. The main
// page keeps every order.
// The orders as last read, so the inbox can be redrawn without asking again.
let purchases: Record<string, Purchase> = {};
// Items whose data drop-down is open, kept open when the inbox is redrawn.
const openItems = new Set<string>();
// The order page the purchase inbox was last brought into view for.
let inboxShownFor = '';
// Epic Breakfast Productions, the maintainers of Open QuarterMaster.

const feedback = statusWriter(status, byId('error'));
type MatchStatus = 'unchecked' | 'multiple' | 'linked' | 'unlinked';
function matchStatus(result?: CatalogMatch[]): MatchStatus {
  if (!result) return 'unchecked';
  return result.length > 1 ? 'multiple' : result.length ? 'linked' : 'unlinked';
}
const matchLabels: Record<MatchStatus, string> = {
  unchecked: 'Not checked',
  multiple: 'Multiple matches',
  linked: 'In OQM',
  unlinked: 'Not in OQM',
};
function setLocked(locked: boolean) {
  // The tabs stay usable so the other tab can be read while a write finishes, and ✕ still closes.
  document
    .querySelectorAll<HTMLButtonElement>('button:not([role="tab"]):not(#close-sidebar)')
    .forEach((el) => {
      el.disabled = locked;
    });
}
function quantity(value?: OqmQuantity): string {
  return value && typeof value.value === 'number' && Number.isFinite(value.value)
    ? `${value.value.toLocaleString(undefined, { maximumFractionDigits: 6 })} ${value.unit?.string ?? ''}`
    : 'Unavailable';
}
/**
 * The product This item shows in full, with its forms: the one on an item page or a one-product
 * cart, or the cart product opened from the list of its products.
 */
function selected(): Product | undefined {
  if (products.length === 1) return products[0];
  return orderKind === 'cart' ? products.find((p) => p.productId === openedId) : undefined;
}
/**
 * A cart with several products: every product with what OQM has. A
 * cart's products are items, each opened in full with Open; an order's are added from the
 * purchase inbox.
 */
function productList() {
  const cart = orderKind === 'cart';
  const rows = products.map((p) => {
    const result = matches.get(p.productId);
    const status = matchStatus(result);
    const item = status === 'linked' ? result![0].item : undefined;
    return /* HTML */ `
      <li class="card">
        <h3>${esc(p.title)}</h3>
        <p class="muted">
          ${p.quantity ? `Quantity ${p.quantity} · ` : ''}
          <span class="tag">${matchLabels[status]}</span>
          ${item ? ` · On hand: ${esc(quantity(item.stats?.total))} · ${viewInOqm(item.id)}` : ''}
        </p>
        ${cart
          ? `<button type="button" class="small secondary" data-open-item="${esc(p.productId)}" aria-label="Open ${esc(p.title)}">Open</button>`
          : ''}
      </li>
    `;
  });
  return /* HTML */ `
    <h2 tabindex="-1">${products.length} products ${cart ? 'in this cart' : 'on this page'}</h2>
    <p class="muted">
      ${cart
        ? 'Open one to add it to OQM or add to its stock.'
        : "This page's order goes to OQM by itself. If it can't, the Purchase Inbox tab says why."}
    </p>
    <p id="progress" class="muted">${matches.size} of ${products.length} checked</p>
    <ul class="page-list">
      ${rows.join('')}
    </ul>
  `;
}
/** Lists a database's item categories in the new item form. */
async function fillCategories(form: HTMLFormElement, database: string) {
  const select = form.querySelector<HTMLSelectElement>('[name="categories"]')!;
  const categories = database ? await rpc('ITEM_CATEGORIES', { database }).catch(() => []) : [];
  select.innerHTML = categories.length
    ? categories.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')
    : '<option value="" disabled>No categories</option>';
}
/** Lists the units OQM supports in the new item form, keeping "units" chosen. */
async function fillUnits(form: HTMLFormElement, database: string) {
  const select = form.querySelector<HTMLSelectElement>('[name="unit"]')!;
  const groups = database ? await rpc('UNITS', { database }).catch(() => []) : [];
  // Without OQM's list, "units" is still offered.
  if (!groups.length) return;
  const chosen = select.value;
  select.innerHTML = groups
    .map(
      ({ group, units }) =>
        `<optgroup label="${esc(group)}">${units
          .map(
            (u) =>
              `<option value="${esc(u.value)}"${u.value === chosen ? ' selected' : ''}>${esc(u.label)}${u.label === u.value ? '' : ` (${esc(u.value)})`}</option>`,
          )
          .join('')}</optgroup>`,
    )
    .join('');
}
/** Lists a database's storage blocks in a form's Storage block choice. */
async function fillBlocks(form: HTMLFormElement, database: string) {
  const { blocks, preselect } = await blocksFor(database);
  form.querySelector<HTMLSelectElement>('[name="block"]')!.innerHTML =
    `<option value="">${blocks.length ? 'Choose a storage block' : 'No storage blocks found in OQM'}</option>` +
    blocks
      .map(
        (b) =>
          `<option value="${esc(b.id)}" ${b.id === preselect ? 'selected' : ''}>${esc(b.label)}</option>`,
      )
      .join('');
}
/** The OQM item's own page on the OQM server, opened by View in OQM. */
const oqmItemUrl = (itemId: string) =>
  `${current?.settings.origin ?? ''}/core/base-station/items?view=${encodeURIComponent(itemId)}`;
function viewInOqm(itemId: string) {
  return `<a class="button-link" href="${esc(oqmItemUrl(itemId))}" target="_blank" rel="noreferrer">View in OQM</a>`;
}
function productHeading(product: Product) {
  const site = siteFor(product.source);
  return `<h2 tabindex="-1">${esc(product.title)}</h2><p class="muted">${esc(site.name)} ${esc(site.productIdLabel)} ${esc(product.productId)}${product.gtin ? ` · UPC/EAN ${esc(shownGtin(product.gtin))}` : ''}${product.variant ? ` · ${esc(product.variant)}` : ''}</p>`;
}
/** A 14-digit code as people see it on the package: without the padding zeros. */
const shownGtin = (gtin: string) => gtin.replace(/^0+/, '').padStart(12, '0');
/** One card per OQM item found in Search OQM, each with the stock to add when linking it. */
function linkForms(items: SearchResult[], product: Product): Promise<string[]> {
  return Promise.all(
    items.map(
      async (item) => /* HTML */ `
        <form
          class="card link-form"
          data-item="${esc(item.id)}"
          data-database="${esc(item.database)}"
        >
          <h3>${esc(item.name)}</h3>
          <p class="muted">Database: ${esc(item.database)}</p>
          ${item.description ? `<p>${esc(item.description)}</p>` : ''}
          <p>On hand: ${esc(quantity(item.stats?.total))} · ${viewInOqm(item.id)}</p>
          ${stockFields(product, await blocksFor(item.database))}
          <button>Link this OQM item</button>
        </form>
      `,
    ),
  );
}
/**
 * Says that no OQM item has the product's codes, and which codes were looked for: matching is by
 * code only (see How matching works in Help), so the item may still be in OQM under a name.
 */
function notFound(product: Product, databases: number) {
  const codes = productIdentifiers(product)
    .map((id) => `${id.label || id.type} ${id.value}`)
    .join(' · ');
  return /* HTML */ `
    <div class="not-found">
      <p class="tag">No OQM items match this product page</p>
      <p class="muted">
        ${esc(codes || 'No codes found on this page')}
        ${databases ? `(checked ${databases} database${databases === 1 ? '' : 's'})` : ''}
      </p>
      <button type="button" id="find-existing" class="secondary">Find an existing OQM item</button>
    </div>
  `;
}
/** The server's databases, listed once. */
let databaseList: Database[] = [];
async function listDatabases(): Promise<Database[]> {
  if (!databaseList.length && current?.hasCredentials)
    databaseList = await rpc('DATABASES').catch(() => []);
  return databaseList;
}
async function showProduct() {
  const revision = ++detailGeneration;
  const product = selected();
  if (!product) {
    details.innerHTML = products.length > 1 ? productList() : '';
    return;
  }
  const result = matches.get(product.productId);
  const database = result?.[0]?.database ?? current?.settings.database ?? '';
  const blocks = await blocksFor(database);
  const databases = result?.length ? [] : await listDatabases();
  if (revision !== detailGeneration) return;
  details.innerHTML = productHeading(product);
  // Opened from the cart's list: a way back to it.
  if (products.length > 1)
    details.insertAdjacentHTML(
      'afterbegin',
      `<button type="button" class="link-button" data-cart-list>← All ${products.length} cart items</button>`,
    );
  if (!result) {
    details.insertAdjacentHTML('beforeend', '<p class="muted">Not checked.</p>');
    return;
  }
  if (!result.length) {
    details.insertAdjacentHTML(
      'beforeend',
      /* HTML */ `
        ${notFound(product, databases.length)} ${newItemForm(product, blocks, databases, current)}
      `,
    );
    const form = details.querySelector<HTMLFormElement>('#create-form')!;
    void fillCategories(form, database);
    void fillUnits(form, database);
    return;
  }
  if (result.length > 1) {
    details.insertAdjacentHTML(
      'beforeend',
      `<p class="warning">Several OQM items share this product's codes.</p><ul>${result.map(({ item }) => `<li>${esc(item.name)} · ${esc(item.id)}</li>`).join('')}</ul>`,
    );
    return;
  }
  const match = result[0];
  details.insertAdjacentHTML('beforeend', '<p>Loading stock and locations…</p>');
  try {
    const info = await rpc('CATALOG_DETAILS', {
      target: targetFor(match.database),
      database: match.database,
      itemId: match.item.id,
    });
    if (revision !== detailGeneration) return;
    details.innerHTML =
      productHeading(product) +
      /* HTML */ `
        <article>
          <div class="item-head">
            <span class="tag">In OQM</span>
            ${viewInOqm(info.item.id)}
          </div>
          <h3>${esc(info.item.name)}</h3>
          <p class="muted">
            Database: ${esc(match.database)} ·
            ${esc(STORAGE_TYPES[info.item.storageType as StorageType] ?? 'Bulk')}
          </p>
          <p>
            <strong>On hand:</strong>
            <span class="number">${esc(quantity(info.item.stats?.total))}</span>
          </p>
          ${info.locations.length
            ? `<details class="stored-in"><summary>Stored in ${info.locations.length} place${info.locations.length === 1 ? '' : 's'}</summary><ul>${info.locations.map((l) => `<li><strong>${esc(l.path)}</strong> · ${esc(quantity(l.quantity))}${l.location ? ` · ${esc(l.location)}` : ''}${l.warning ? `<p class="warning">${esc(l.warning)}</p>` : ''}</li>`).join('')}</ul></details>`
            : '<p class="muted">Not stored anywhere yet.</p>'}
          <form
            id="stock-form"
            class="card"
            data-item="${esc(info.item.id)}"
            data-database="${esc(match.database)}"
          >
            <h3>Add to stock</h3>
            ${lockedStockFields(product, blocks)}
            <button>Add to OQM</button>
          </form>
        </article>
      `;
  } catch (error) {
    if (revision === detailGeneration)
      details.innerHTML =
        productHeading(product) +
        `<p class="warning">${errorHtml(errorText(error, 'Could not load inventory.'))}</p>`;
  }
}

/** 1 for the order whose page is open, else 0. */
const onPage = (p: Purchase) => Number(!!orderKey && !p.typed && sameOrder(p.key, orderKey));
/**
 * Lists the pending orders: not yet added to OQM or dismissed, newest first, each with its items.
 * An item being edited is left as it is until it is saved or cancelled.
 */
function renderInbox(next: Record<string, Purchase> = purchases) {
  purchases = next;
  const orders = Object.values(purchases)
    .filter((p) => !isClosed(p))
    .sort((a, b) => onPage(b) - onPage(a) || b.capturedAt.localeCompare(a.capturedAt));
  byId('tab-inbox').textContent = orders.length
    ? `Purchase Inbox (${orders.length})`
    : 'Purchase Inbox';
  byId('inbox-empty').hidden = !!orders.length;
  const repeated = duplicateBanner(purchases);
  byId('duplicate-banner').hidden = !repeated;
  byId('duplicate-banner').querySelector('span')!.textContent = repeated;
  const list = byId('inbox-list');
  if (list.querySelector('.item-editor')) return;
  list.innerHTML = orders
    .map((p) =>
      // A partly completed order shows only the items still to add.
      orderCard(p, {
        sidebar: true,
        part: 'pending',
        open: openItems,
        purchases,
        blocks: orderBlockChoice(p),
      }),
    )
    .join('');
}
/** Says why the order on the page isn't waiting in the inbox, such as when it was already added. */
function showOrderNote(kind: typeof orderKind) {
  const same = Object.values(purchases).filter((p) => orderKey && sameOrder(p.key, orderKey));
  const order = same.find((p) => !isClosed(p)) ?? same.find((p) => p.status === 'done') ?? same[0];
  let text = '';
  let reopen = false;
  if (kind !== 'order-detail') text = '';
  else if (!orderKey)
    text =
      "This order's number or products couldn't be read. Wait for the page to finish loading, or use Add Receipt by Hand.";
  else if (order?.status === 'done')
    text = "This order is already in OQM, so it won't be added again.";
  else if (order?.status === 'ignored') {
    text = 'You dismissed this order.';
    reopen = order.lines.every((l) => l.phase !== 'done');
  }
  const note = byId('order-note');
  note.hidden = !text;
  note.textContent = text;
  if (!reopen) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'small secondary';
  button.textContent = 'Review It Again';
  button.addEventListener('click', () => {
    rpc('REOPEN', { key: order!.key }).then(scheduleRefresh, (e) => feedback(errorText(e), true));
  });
  note.append(' ', button);
}
/** Reads only the active store tab. No background crawling or network-wide inventory scan. */
async function refresh(force = false) {
  if (busy) return;
  const request = ++pageRequest;
  let revision = generation;
  try {
    const state = await rpc('STATE');
    current = state;
    // Taught and imported stores, so their pages are known stores here too, with their names.
    useImportedStores(readStoreFiles(state.storeFiles));
    renderInbox(state.purchases);
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (request !== pageRequest) return;
    let page:
      | {
          products: Product[];
          site?: string;
          productPage?: boolean;
          orderKind?: typeof orderKind;
          orderKey?: string;
          host?: string;
        }
      | undefined;
    if (tab?.id !== undefined) {
      try {
        const response = await chrome.tabs.sendMessage(tab.id, { type: 'CATALOG_PRODUCTS' });
        if (response?.ok) page = response.data;
      } catch {
        /* No content script on this tab, or it has not loaded yet. */
      }
    }
    if (request !== pageRequest) return;
    if (orderKey !== page?.orderKey) {
      orderKey = page?.orderKey;
      renderInbox();
    }
    showOrderNote(page?.orderKind);
    // Remembers this store website so the sidebar can open on it again, when that is turned on.
    if (autoOpenOn(state) && page?.host && !state.sidebarSites?.includes(page.host))
      void rpc('SIDEBAR_SITE_ADD', { host: page.host }).catch(() => {});
    // Products are looked for in every database, the default one (if any) first.
    const nextTarget = targetKey(state.settings);
    defaultBlock = state.settings.purchaseBlock;
    const nextSignature = JSON.stringify([
      tab?.id,
      nextTarget,
      state.hasCredentials,
      defaultBlock,
      page,
    ]);
    if (!force && signature === nextSignature) return;
    revision = ++generation;
    signature = nextSignature;
    ++detailGeneration;
    target = nextTarget;
    tabId = tab?.id;
    products = page?.products ?? [];
    matches = new Map();
    orderKind = page?.orderKind;
    if (!products.some((p) => p.productId === openedId)) openedId = undefined;
    // An order's details bring its purchase inbox into view once per page, so the Items tab
    // can still be chosen there. Not while teaching a store, which the order page is part of.
    const orderPage = page?.orderKey ? `${tab?.id},${page.orderKey}` : '';
    if (orderPage && orderPage !== inboxShownFor && teachPanel.hidden)
      showTab(topTabs, byId<HTMLButtonElement>('tab-inbox'));
    inboxShownFor = orderPage;
    // The tab URL is usually hidden (no tabs permission); the email then asks for it.
    pageUrl = tab?.url;
    // Unsupported sites have no content script, so the hostname (when visible) names them.
    unreadSite = products.length
      ? undefined
      : page?.site
        ? siteFor(page.site).name
        : (parseUrl(tab?.url)?.hostname ?? 'this website');
    // A built-in or taught store's page: there is nothing to teach or ask an integration for.
    const knownStore = page?.site ? stores.find((s) => s.id === page!.site) : undefined;
    // Another website with nothing read: say so, with Can't read an item? and Teach this store.
    byId('unread').hidden = !!knownStore || !!products.length;
    byId('unread-message').textContent =
      "Couldn't read an item on this page. If it's a product page that was already open, reload the tab.";
    showItemRead(!!products.length);
    setLocked(busy);
    void checkLogin(state.settings, state.hasCredentials, revision);
    storageBlocks = new Map();
    loadedBlocks = new Map();
    databaseList = [];
    void showProduct();
    if (!products.length) {
      feedback(
        !knownStore || page?.orderKey
          ? ''
          : page?.productPage
            ? `Recognized ${knownStore.name}, but couldn't read the item on this page. Wait for it to finish loading, or reload the tab.`
            : `Open an item, your cart or an order's details on ${knownStore.name} to see it here.`,
      );
      return;
    }
    feedback('Checking OQM…');
    // Stop on a connection error instead of retrying every row.
    for (const product of products) {
      const result = await rpc('CATALOG_LOOKUP', {
        target,
        product,
        // Refresh inventory asks OQM again rather than using the items listed a moment ago.
        fresh: force && product === products[0],
      });
      if (revision !== generation) return;
      matches.set(product.productId, result);
      void showProduct();
    }
    feedback('');
  } catch (error) {
    if (revision === generation) feedback(errorText(error, 'Connection failed.'), true);
  }
}
function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => void refresh(), 250);
}
byId('refresh').addEventListener('click', () => {
  void refresh(true);
});
const searchForm = byId<HTMLFormElement>('oqm-search-form');
const searchInput = byId<HTMLInputElement>('oqm-search');
const searchResults = byId('oqm-search-results');
// Off (the default) searches item names; on searches IDs and codes.
const searchById = byId<HTMLInputElement>('oqm-search-by-id');
searchById.addEventListener('change', () => {
  byId('oqm-search-label').textContent = searchById.checked
    ? 'Search OQM by ID or code'
    : 'Search OQM by item name';
  searchInput.placeholder = searchById.checked ? 'e.g. 012345678905' : 'e.g. pencils';
});
/**
 * Searches OQM item names (or IDs), typed here, right-clicked on a web page with "Search OQM", or
 * from This item's Find an existing OQM item. Every database is searched, as on OQM's own search
 * page. While the selected product isn't in OQM, each result can be linked to it.
 */
async function searchOqm(query: string) {
  const results = searchResults;
  try {
    const { settings } = await rpc('STATE');
    const items = await rpc('CATALOG_SEARCH', {
      target: targetKey(settings),
      query,
      by: searchById.checked ? 'id' : 'name',
    });
    const product = selected();
    const linkable = product && matchStatus(matches.get(product.productId)) === 'unlinked';
    const forms = linkable && items.length ? await linkForms(items, product) : [];
    results.innerHTML =
      (forms.length ? `<li class="muted">Link one of these to ${esc(product!.title)}:</li>` : '') +
      items
        .map(
          (item, i) =>
            `<li>${forms[i] ?? `<strong>${esc(item.name)}</strong> · On hand: ${esc(quantity(item.stats?.total))} · <span class="muted">${esc(item.database)}</span>${item.description ? `<span class="muted"> · ${esc(item.description)}</span>` : ''} · ${viewInOqm(item.id)}`}</li>`,
        )
        .join('');
    feedback(
      items.length
        ? `${items.length} OQM item${items.length === 1 ? '' : 's'} found for "${query}" in all databases. Search checks up to 100 items per database.`
        : `No OQM items match "${query}". Try a different ${searchById.checked ? 'code, or search by name' : 'name, or search by ID'}.`,
    );
  } catch (error) {
    results.innerHTML = '';
    feedback(errorText(error), true);
  }
}
searchForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (searchForm.reportValidity()) void searchOqm(searchInput.value.trim());
});
/** Runs a search sent from the right-click menu, once, on the Search OQM page, then shows the results. */
function runMenuSearch(search?: { query?: string }) {
  if (!search?.query) return;
  void chrome.storage.session.remove('menuSearch');
  showTab(topTabs, topTabs[0]);
  showTab(subTabs, subTabs[1]);
  searchInput.value = search.query;
  void searchOqm(search.query).then(() =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }),
  );
}
/** Shows app.html at `view`, reusing an open app tab instead of opening another copy. */
async function openApp(
  view:
    | 'review'
    | `review/${string}`
    | 'settings'
    | 'preferences'
    | 'manual'
    | 'send'
    | 'help'
    | `help/${string}`,
) {
  const page = chrome.runtime.getURL('app.html');
  const url = `${page}#${view}`;
  // Firefox has no getContexts; there a new app tab is opened each time. Its sidebar closes only
  // during a click, so it is closed here rather than when the app page opens.
  if (!chrome.runtime.getContexts) {
    void firefoxSidebar?.close();
    await chrome.tabs.create({ url });
    return;
  }
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
  const open = contexts.find((c) => c.tabId >= 0 && c.documentUrl?.startsWith(page));
  // An app tab on another virtual desktop cannot be brought forward, so one opens here instead.
  if (open && (await focusWindow(open.windowId))) {
    // The same address again changes nothing, so the page is moved off it first, to show it anew.
    if (open.documentUrl === url) await chrome.tabs.update(open.tabId, { url: `${page}#review` });
    await chrome.tabs.update(open.tabId, { url, active: true });
    // The page is already open, so it doesn't close the sidebar itself.
    await rpc('APP_OPENED');
    return;
  }
  await chrome.tabs.create({ url });
}
// The inbox's orders: each item's pencil, Save and Cancel, and each order's Add to OQM, Dismiss
// and Open in full page.
const inboxList = byId('inbox-list');
// An order's storage block, when Connection settings has none for purchased stock.
inboxList.addEventListener('change', (event) => {
  const select = (event.target as Element).closest<HTMLSelectElement>('.order-block select');
  if (select) orderBlocks.set(select.dataset.key!, select.value);
});
inboxList.addEventListener('click', async (event) => {
  const b = (event.target as Element).closest<HTMLButtonElement>('button[data-action]');
  const key = b?.dataset.key;
  if (!b || !key || !purchases[key]) return;
  const index = Number(b.dataset.index);
  const action = b.dataset.action;
  if (action === 'full-page') {
    void openApp(`review/${encodeURIComponent(key)}`).catch((e) => feedback(errorText(e), true));
    return;
  }
  if (action === 'edit-item') {
    const body = b.closest('.item-body')!;
    body.innerHTML = itemEditor(purchases[key], index);
    body.querySelector<HTMLElement>('input:not([disabled]), textarea')?.focus();
    return;
  }
  if (action === 'cancel-item') {
    b.closest('.item-editor')!.remove();
    renderInbox();
    return;
  }
  if (action === 'ignore' && !confirm(DISMISS_ORDER)) return;
  if (action === 'duplicate-trash') return toggleDuplicateTrash(b);
  const { remove, question } =
    action === 'duplicate' ? duplicateChoice(b) : { remove: [], question: undefined };
  if (question && !confirm(question)) return;
  b.disabled = true;
  try {
    if (action === 'save-item') {
      const fields = editedFields(b);
      await rpc('LINE_FIELDS', { key, index, fields });
      b.closest('.item-editor')!.remove();
      feedback('Saved.');
    } else if (action === 'approve') {
      const block = b
        .closest('.order')
        ?.querySelector<HTMLSelectElement>('.order-block select')?.value;
      feedback((await rpc('APPROVE', { key, confirmed: true, block }))?.message ?? '');
    } else if (action === 'skip-item' || action === 'include-item') {
      await rpc('RESOLVE', { key, index, choice: action === 'skip-item' ? 'skip' : 'include' });
    } else if (action === 'retry') {
      await rpc('RETRY', { key });
      feedback('Trying again.');
    } else if (action === 'duplicate') {
      await rpc('DUPLICATE', { key, remove });
      feedback(
        remove.length
          ? 'Changes saved. Deleted orders are listed under Received Orders on the full page.'
          : 'All orders with this number are kept.',
      );
    } else if (action === 'ignore') {
      await rpc('IGNORE', { key });
      feedback('Order dismissed.');
    }
    renderInbox((await rpc('STATE')).purchases);
  } catch (error) {
    feedback(errorText(error), true);
    b.disabled = false;
  }
});
// Each item's data drop-down stays open or closed when the inbox is redrawn.
inboxList.addEventListener(
  'toggle',
  (event) => {
    const details = event.target as HTMLDetailsElement;
    if (!details.classList.contains('order-item')) return;
    if (details.open) openItems.add(details.id);
    else openItems.delete(details.id);
  },
  true,
);
byId('duplicate-review').addEventListener('click', () => {
  showTab(topTabs, byId<HTMLButtonElement>('tab-inbox'));
  const [first] = duplicates(purchases);
  if (first) document.getElementById(`order-${first.key}`)?.scrollIntoView({ block: 'start' });
});
byId('purchases').addEventListener('click', () => {
  void openApp('review').catch((e) => feedback(errorText(e), true));
});
byId('add-receipt').addEventListener('click', () => {
  void openApp('manual').catch((e) => feedback(errorText(e), true));
});
byId('export-csv').addEventListener('click', async () => {
  try {
    const state = await rpc('STATE');
    if (downloadPurchaseInbox(Object.values(state.purchases))) feedback('Exported.');
    else feedback('Nothing in the purchase inbox to export.', true);
  } catch (e) {
    feedback(errorText(e), true);
  }
});
const importFile = byId<HTMLInputElement>('import-file');
byId('import-csv').addEventListener('click', () => importFile.click());
/** Adds the orders in a file made by Export Purchase Inbox. */
importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0];
  importFile.value = '';
  if (!file) return;
  try {
    const { message } = await rpc('IMPORT_CSV', { text: await file.text() });
    feedback(message);
  } catch (e) {
    feedback(errorText(e), true);
  }
});
/* The gear's drop-down: quick settings here, the rest on the full settings page. */
const settingsButton = byId<HTMLButtonElement>('settings');
const settingsMenu = byId('settings-menu');
const quickDatabase = byId<HTMLSelectElement>('quick-database');
const quickAutoOpen = byId<HTMLInputElement>('quick-auto-open');
const quickSearchMenu = byId<HTMLInputElement>('quick-search-menu');
/** Lists the server's databases in the quick settings, with the default one chosen. */
async function fillQuickDatabase() {
  const saved = current?.settings.database ?? '';
  const databases = await listDatabases();
  // Before login the saved choice is kept as the only option.
  const listed =
    databases.some((db) => db.name === saved) || !saved
      ? databases
      : [{ name: saved, displayName: saved }, ...databases];
  quickDatabase.innerHTML = databaseChoices(listed, saved, 'No default');
}
function showMenu(open: boolean) {
  settingsMenu.hidden = !open;
  settingsButton.setAttribute('aria-expanded', String(open));
  if (!open) return;
  void fillQuickDatabase();
  quickAutoOpen.checked = !current || autoOpenOn(current);
  quickSearchMenu.checked = !current || searchMenuOn(current);
}
settingsButton.addEventListener('click', () => showMenu(settingsMenu.hidden));
// Choosing a menu button, clicking outside the menu, or Escape closes it.
settingsMenu.addEventListener('click', (event) => {
  if ((event.target as Element).closest('.menu-item')) showMenu(false);
});
document.addEventListener('click', (event) => {
  if (!settingsMenu.hidden && !(event.target as Element).closest('.menu-wrap')) showMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || settingsMenu.hidden) return;
  showMenu(false);
  settingsButton.focus();
});
// The default database is checked first and is where new items go; refresh shows it.
quickDatabase.addEventListener('change', async () => {
  const database = quickDatabase.value;
  try {
    await rpc('SET_DATABASE', { database });
    feedback(database ? `Default database: ${database}.` : 'No default database.');
  } catch (e) {
    feedback(errorText(e), true);
  }
});
quickAutoOpen.addEventListener('change', async () => {
  const enabled = quickAutoOpen.checked;
  try {
    await rpc('SET_AUTO_OPEN', { enabled });
    if (current) current.autoOpen = enabled;
    feedback(enabled ? 'Auto-open on.' : 'Auto-open off.');
  } catch (e) {
    feedback(errorText(e), true);
  }
});
quickSearchMenu.addEventListener('change', async () => {
  const enabled = quickSearchMenu.checked;
  try {
    await rpc('SET_SEARCH_MENU', { enabled });
    if (current) current.searchMenu = enabled;
    feedback(enabled ? 'Right-click search turned on.' : 'Right-click search turned off.');
  } catch (e) {
    feedback(errorText(e), true);
  }
});
byId('all-settings').addEventListener('click', () => {
  void openApp('preferences').catch((e) => feedback(errorText(e), true));
});
// The quick menu's Help opens the full page's Help page.
byId('quick-help').addEventListener('click', () => {
  void openApp('help').catch((e) => feedback(errorText(e), true));
});
// The quick menu's Connection settings opens the full page's Connection settings.
byId('open-connection').addEventListener('click', () => {
  void openApp('settings').catch((e) => feedback(errorText(e), true));
});
byId('close-connection').addEventListener('click', () => {
  showTab(topTabs, topTabs[0]);
});
byId('logout').addEventListener('click', async () => {
  try {
    await rpc('DISCONNECT');
    feedback('Logged out. Credentials removed from this extension.');
  } catch (e) {
    feedback(errorText(e), true);
  }
});
/**
 * Shows the login state on one line and the OQM address and database on the next. Login shows
 * beside them when logged out; Log out is in the Settings menu.
 */
function setLoggedIn(value: boolean, state: string, settings: Settings, checking = false) {
  byId('login').hidden = value || checking;
  byId('logout').hidden = !value;
  const status = byId('connection');
  status.dataset.loggedIn = String(value);
  // Only Firefox lets an extension change the header the browser draws above the sidebar, so
  // there it shows the login state too.
  void firefoxSidebar?.setTitle({ title: `OQM: ${state}` }).catch(() => {});
  status.innerHTML = `<span class="state">${esc(state)}</span>
    <span class="server"><span>${esc(settings.origin)}</span><span>database: ${esc(settings.database || 'chosen each time')}</span></span>`;
}
/** Shows Logout only after OQM accepts the saved credentials, not merely because they exist. */
async function checkLogin(settings: Settings, hasCredentials: boolean, revision: number) {
  if (!hasCredentials) return setLoggedIn(false, 'Not logged in', settings);
  setLoggedIn(false, 'Checking login…', settings, true);
  try {
    const who = await rpc('WHOAMI');
    if (revision === generation) setLoggedIn(true, `Logged in as ${who}`, settings);
  } catch (error) {
    if (revision === generation)
      setLoggedIn(false, `Not logged in (${errorText(error, 'login failed')})`, settings);
  }
}
/** Lists the default database's storage blocks, to choose where new stock starts. */
async function showDefaultBlocks() {
  const database = input('database').value;
  const field = byId('default-block-field');
  field.hidden = !current?.hasCredentials || !database;
  if (field.hidden) return;
  const { blocks } = await rpc('STORAGE_BLOCKS', { database }).catch(() => NO_BLOCKS);
  const saved = current?.settings.purchaseBlock;
  input('defaultBlock').innerHTML =
    `<option value="">Choose every time</option>` +
    blocks
      .map(
        (b) =>
          `<option value="${esc(b.id)}" ${b.id === saved ? 'selected' : ''}>${esc(b.label)}</option>`,
      )
      .join('');
}
/** Fills Connection Settings from the saved settings. */
async function fillConnection() {
  if (!current) return;
  const { settings } = current;
  input('origin').value = settings.origin;
  // On for a new sign-in; once signed in it shows whether this one is remembered.
  input('remember').checked = current.remembered || !current.hasCredentials;
  const databases = current.hasCredentials ? await rpc('DATABASES').catch(() => []) : [];
  // Before login the saved choice is kept as the only option.
  const listed =
    databases.some((db) => db.name === settings.database) || !settings.database
      ? databases
      : [{ name: settings.database, displayName: settings.database }, ...databases];
  input('database').innerHTML = databaseChoices(listed, settings.database, 'No default');
  await showDefaultBlocks();
}
input('database').addEventListener('change', () => void showDefaultBlocks());
// Items and Purchase inbox under the banner; This item and Search OQM inside Items.
const topTabs = [...document.querySelectorAll<HTMLButtonElement>('header [role="tab"]')];
const subTabs = [...document.querySelectorAll<HTMLButtonElement>('.subtabs [role="tab"]')];
/**
 * Shows one tab's panel and hides the others in its group. Only the shown tab is in the Tab
 * order. With no tab given, the top tabs make way for Connection settings.
 */
function showTab(group: HTMLButtonElement[], tab?: HTMLButtonElement) {
  for (const t of group) {
    const shown = t === tab;
    t.setAttribute('aria-selected', String(shown));
    t.tabIndex = shown || (!tab && t === group[0]) ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')!)!.hidden = !shown;
  }
  if (group === topTabs) {
    connectionPanel.hidden = !!tab;
    // Leaving Teach this store stops any pick still waiting on the page.
    if (!teachPanel.hidden) stopTeach();
    teachPanel.hidden = true;
  }
  if (group === subTabs) searchShownForUnread = false;
}
// Search OQM was shown because no item could be read; This item comes back once one is.
let searchShownForUnread = false;
/**
 * Grays out This item while no item can be read from the page, and shows Search OQM instead.
 * This item stays in the Tab order (aria-disabled), so screen readers still find it.
 */
function showItemRead(read: boolean) {
  const [thisItem, search] = subTabs;
  thisItem.setAttribute('aria-disabled', String(!read));
  thisItem.title = read ? '' : 'No item could be read from this page. Use Search OQM instead.';
  if (!read && thisItem.getAttribute('aria-selected') === 'true') {
    showTab(subTabs, search);
    searchShownForUnread = true;
  } else if (read && searchShownForUnread) showTab(subTabs, thisItem);
}
for (const group of [topTabs, subTabs])
  group.forEach((tab, i) => {
    tab.addEventListener('click', () => {
      if (tab.getAttribute('aria-disabled') !== 'true') showTab(group, tab);
    });
    // Left and right arrows move between tabs, as screen-reader users expect.
    tab.addEventListener('keydown', (event) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      const next = group[(i + step + group.length) % group.length];
      next.click();
      next.focus();
    });
  });
/** Shows Connection Settings, filled in from the saved settings. */
async function openConnection() {
  showTab(topTabs);
  await fillConnection();
}
/**
 * Shows a login problem where it can be fixed. An unreachable server is usually an untrusted
 * certificate, so the full-page Help tab opens with the message; the rest point at their setting.
 */
async function showProblem(e: unknown) {
  const message = errorText(e);
  const field = (e as { field?: string }).field;
  feedback(message, true);
  if (field === 'origin') {
    await chrome.storage.session.set({ settingsProblem: { message, field } });
    await openApp('settings');
    return;
  }
  if (!field) return;
  if (connectionPanel.hidden) await openConnection();
  markSettingsField(field, message);
}
/** Opens the Keycloak sign-in window for the saved server. */
async function signIn(settings: Settings, remember: boolean) {
  feedback('Log in on the sign-in window.');
  const { who, database } = await rpc('SIGN_IN', { settings, remember });
  showTab(topTabs, topTabs[0]);
  feedback(
    database
      ? `Logged in as ${who}.`
      : `Logged in as ${who}. Choose a database for each page, or a default one in Connection Settings.`,
  );
}
/**
 * Saves Connection Settings. Returns the saved settings, or nothing if a problem was shown.
 */
async function saveConnection(): Promise<Settings | undefined> {
  if (!current) return;
  let origin: string;
  try {
    origin = typedOrigin(input('origin'));
  } catch (e) {
    markSettingsField('origin', errorText(e));
    feedback(errorText(e), true);
    return;
  }
  // Requested before anything else, while the click still counts as the person's action.
  if (!(await chrome.permissions.request({ origins: [`${origin}/*`] }))) {
    feedback(NO_SERVER_ACCESS, true);
    return;
  }
  markSettingsField(undefined, '');
  const settings: Settings = {
    ...current.settings,
    origin,
    database: input('database').value,
    purchaseBlock: input('defaultBlock').value,
  };
  await rpc('SAVE_SETTINGS', { settings, remember: input('remember').checked });
  current = await rpc('STATE');
  feedback('Connection settings saved.');
  return current.settings;
}
connectionForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await saveConnection();
  } catch (e) {
    await showProblem(e);
  }
});
byId('save-login').addEventListener('click', async (event) => {
  const button = event.currentTarget as HTMLButtonElement;
  button.disabled = true;
  try {
    const settings = await saveConnection();
    if (settings) await signIn(settings, input('remember').checked);
  } catch (e) {
    await showProblem(e);
  } finally {
    button.disabled = false;
  }
});
byId('open-help').addEventListener('click', () => {
  void openApp('help').catch((e) => feedback(errorText(e), true));
});
/** Login opens the sign-in window for the saved server. */
byId('login').addEventListener('click', async (event) => {
  const button = event.currentTarget as HTMLButtonElement;
  button.disabled = true;
  try {
    if (!current) return feedback('The sidebar is still loading. Try again in a moment.', true);
    // Asked for first: Firefox allows the request only directly after the click.
    const { settings } = current;
    if (!(await chrome.permissions.request({ origins: [`${settings.origin}/*`] })))
      throw new Error(NO_SERVER_ACCESS);
    await signIn(settings, true);
  } catch (error) {
    await showProblem(error);
  } finally {
    button.disabled = false;
  }
});
function email(subject: string, body = '') {
  location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
byId('feedback').addEventListener('click', () => {
  email('OQM Browser Extension feedback');
});
// The browser draws its own header above the sidebar, which an extension can't remove; this ✕
// closes the sidebar from inside it. Firefox's sidebar closes through sidebarAction.
byId('close-sidebar').addEventListener('click', () => {
  if (firefoxSidebar) void firefoxSidebar.close();
  else window.close();
});
function openTeach(host: string | undefined, resumed = false) {
  showTab(topTabs);
  connectionPanel.hidden = true;
  teachPanel.hidden = false;
  startTeach(teachBody, host, () => showTab(topTabs, topTabs[0]), resumed);
}
byId('teach').addEventListener('click', () => {
  // The page's site, when the sidebar can see it: then only that site's permission is asked for.
  openTeach(parseUrl(pageUrl)?.hostname);
});
teachBody.addEventListener('click', teachClick);
byId('request-integration').addEventListener('click', () => {
  if (!unreadSite) return;
  email(
    `OQM Browser Extension integration request: ${unreadSite}`,
    `Store: ${unreadSite}
Page: ${pageUrl ?? '(paste the page address here)'}

(What should the extension read from this page?)
`,
  );
});

// An error's Read more opens its help in the app tab, reusing one already open.
document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a.read-more');
  const code = link && errorCode(link.parentElement?.textContent ?? '');
  if (!code) return;
  event.preventDefault();
  void openApp(`help/${code}`).catch((e) => feedback(errorText(e), true));
});
describeInvalidFields(details);
describeInvalidFields(searchResults);
// A storage block is needed only when stock is added.
for (const area of [details, searchResults])
  area.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement;
    const block = input.form?.querySelector<HTMLSelectElement>('[name="block"]');
    if (input.name === 'quantity' && block) block.required = Number(input.value) > 0;
  });
// Find an existing OQM item: searches the Search OQM tab for the product's name, where each
// result can be linked to it.
details.addEventListener('click', (event) => {
  const product = selected();
  if (!product || !(event.target as Element).closest('#find-existing')) return;
  const query = suggestedItemName(product.title).slice(0, 150);
  showTab(subTabs, subTabs[1]);
  searchInput.value = query;
  searchInput.focus();
  void searchOqm(query);
});
// A cart's list opens one product in full, and goes back to the list.
details.addEventListener('click', (event) => {
  const target = event.target as Element;
  const open = target.closest<HTMLButtonElement>('[data-open-item]');
  if (!open && !target.closest('[data-cart-list]')) return;
  openedId = open?.dataset.openItem;
  void showProduct().then(() => details.querySelector<HTMLElement>('h2')?.focus());
});
// The new item form's lists: + adds an empty entry and focuses it; ✕ removes one.
details.addEventListener('click', rowListClick);
// The new item form: its storage type's help, and the chosen database's blocks and categories.
details.addEventListener('change', (event) => {
  const choice = event.target as HTMLSelectElement;
  const form = choice.form;
  if (form?.id !== 'create-form') return;
  if (choice.name === 'database') {
    void fillBlocks(form, choice.value);
    void fillCategories(form, choice.value);
    void fillUnits(form, choice.value);
  }
  if (choice.name === 'storageType') {
    const type = choice.value as StorageType;
    choice.title = typeTooltip(type);
    // Unique items are counted one by one, so they have no unit or low stock amount.
    form
      .querySelectorAll<HTMLElement>('[data-amount-only]')
      .forEach((el) => (el.hidden = type.startsWith('UNIQUE')));
    // Unique - Single holds only one stored item.
    const quantity = form.querySelector<HTMLInputElement>('[name="quantity"]')!;
    quantity.max = type === 'UNIQUE_SINGLE' ? '1' : '1000000';
    if (type === 'UNIQUE_SINGLE' && Number(quantity.value) > 1) quantity.value = '1';
  }
});
// All writes are initiated in this trusted extension page, never by store page scripts. The
// forms are This item's and the link forms in Search OQM's results.
for (const area of [details, searchResults]) area.addEventListener('submit', submitStockForm);
async function submitStockForm(event: SubmitEvent) {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  const product = selected();
  if (!product || busy || !form.reportValidity()) return;
  const context = generation;
  // Disabling the pressed button drops keyboard focus, so it is restored afterwards.
  const focused = document.activeElement as HTMLElement | null;
  busy = true;
  setLocked(true);
  try {
    if (form.id === 'create-form' || form.classList.contains('link-form')) {
      const created = form.id === 'create-form';
      const database = created ? field(form, 'database') : form.dataset.database!;
      const choice: CatalogChoice = created
        ? {
            kind: 'new',
            name: form.querySelector<HTMLInputElement>('#new-name')!.value,
            fields: itemFieldsChoice(form),
          }
        : { kind: 'existing', itemId: form.dataset.item! };
      const stock = stockChoice(form);
      const item = await rpc('CATALOG_SAVE', {
        target: targetFor(database),
        database,
        product,
        choice,
        stock,
        purchase: purchaseChoice(form),
        saveImage: !created || form.querySelector<HTMLInputElement>('[name="saveImage"]')!.checked,
        confirmed: true,
      });
      if (context !== generation) return;
      storageBlocks.delete(database);
      matches.set(
        product.productId,
        await rpc('CATALOG_LOOKUP', {
          target: targetFor(database),
          database,
          product,
        }),
      );
      await showProduct();
      // A link made in Search OQM goes back to This item, to show the linked item there.
      if (!created) {
        searchResults.innerHTML = '';
        showTab(subTabs, subTabs[0]);
      }
      // The form was replaced; continue from the product's refreshed details.
      details.querySelector<HTMLElement>('h2')?.focus();
      feedback(
        `Saved ${item.name}.${stock.quantity ? ` Added ${stock.quantity}.` : ''}${item.imageError ? ` Image not saved: ${item.imageError}` : ''}`,
        !!item.imageError,
      );
    } else if (form.id === 'stock-form') {
      const stock = stockChoice(form);
      const database = form.dataset.database!;
      const item = await rpc('CATALOG_STOCK', {
        target: targetFor(database),
        database,
        product,
        itemId: form.dataset.item,
        stock,
        purchase: purchaseChoice(form),
      });
      if (context !== generation) return;
      storageBlocks.delete(database);
      await showProduct();
      details.querySelector<HTMLElement>('h2')?.focus();
      feedback(`Added ${stock.quantity} to ${item.name}.`);
    }
  } catch (error) {
    feedback(errorText(error), true);
  } finally {
    busy = false;
    setLocked(false);
    if (focused?.isConnected && document.activeElement === document.body) focused.focus();
    // A navigation during a write must not leave the old product on screen.
    scheduleRefresh();
  }
}
chrome.tabs.onActivated.addListener(scheduleRefresh);
chrome.tabs.onUpdated.addListener((id, change) => {
  if (id === tabId && change.status) scheduleRefresh();
});
chrome.storage.onChanged.addListener((changes, area) => {
  const changed = changes.catalogChanged?.newValue as { tabId?: number } | undefined;
  const state = changes.state?.newValue as State | undefined;
  if (area === 'session' && changed?.tabId === tabId) scheduleRefresh();
  if (area === 'session') runMenuSearch(changes.menuSearch?.newValue as { query?: string });
  // Logging in or out from the app page updates the Login/Logout button.
  if (changes.credentials || changes.savedCredential) scheduleRefresh();
  if (
    area === 'local' &&
    state &&
    (targetKey(state.settings) !== target || state.settings.purchaseBlock !== defaultBlock)
  )
    scheduleRefresh();
  // Orders read from a details page show here right away.
  if (area === 'local' && state) {
    renderInbox(state.purchases);
    showOrderNote(orderKind);
  }
});
// The toggle shortcut and the main page close the sidebar through this port. Reconnect after a
// worker restart. sidebar.html opened in a tab (as in the browser tests) is not a sidebar.
void Promise.all([chrome.windows.getCurrent(), chrome.tabs.getCurrent()]).then(([{ id }, tab]) => {
  if (tab) return;
  const connect = () => {
    const port = chrome.runtime.connect({ name: `sidebar:${id}` });
    port.onMessage.addListener((message) => {
      if (message === 'close') window.close();
    });
    port.onDisconnect.addListener(connect);
  };
  connect();
});
// The browser may have closed this sidebar to ask for a site's access while teaching. After the
// first read of the page, so its status doesn't replace the message.
void refresh()
  .catch(() => {})
  .then(resumeTeach)
  .then((resume) => {
    if (resume && 'message' in resume) feedback(resume.message);
    else if (resume) openTeach(resume.host, true);
  })
  .catch((e) => feedback(errorText(e), true));
// A right-click search can arrive before this sidebar finished opening.
void chrome.storage.session
  .get<{ menuSearch?: { query?: string } }>('menuSearch')
  .then(({ menuSearch }) => runMenuSearch(menuSearch));
