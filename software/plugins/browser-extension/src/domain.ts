import { normalizeGtin, safeImage, siteProduct } from './adapters/page-utils';
import type { Store } from './adapters/site-adapter';
import { siteFor } from './adapters/stores';

export interface Product {
  source: string;
  marketplace: string;
  productId: string;
  url: string;
  title: string;
  quantity: number | null;
  variant?: string;
  priceText?: string;
  imageUrl?: string;
  /** UPC, EAN or GTIN in 14-digit form, when the product's page shows one. */
  gtin?: string;
  /** What the product's own page says about it, sent to OQM as the item's data. */
  details?: ProductDetails;
}
/** OQM's identifier types. GENERIC is any other code, named by its label (ASIN, Model number…). */
export const IDENTIFIER_TYPES = [
  'UPC_A',
  'UPC_E',
  'EAN_8',
  'EAN_13',
  'GTIN_14',
  'ISBN_10',
  'ISBN_13',
  'GENERIC',
] as const;
export type IdentifierType = (typeof IDENTIFIER_TYPES)[number];
/** A code naming the product itself (or its store page), never a batch or a part of it. */
export interface Identifier {
  type: IdentifierType;
  label: string;
  value: string;
}
export interface ProductDetails {
  identifiers: Identifier[];
  /** Spec table rows, name to value, sent as the OQM item's attributes. */
  specs: Record<string, string>;
  /** Brand, category path and store. */
  keywords: string[];
  description?: string;
}
const clip = (value: unknown, max: number) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
/** Keeps details within OQM's and the extension's limits, dropping anything malformed. */
export function validateDetails(raw: unknown): ProductDetails | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const d = raw as Partial<ProductDetails>;
  const identifiers = (Array.isArray(d.identifiers) ? d.identifiers : [])
    .map((id) => ({
      type: IDENTIFIER_TYPES.includes(id?.type) ? id.type : 'GENERIC',
      label: clip(id?.label, 40),
      value: clip(id?.value, 60),
    }))
    .filter((id) => id.value)
    .slice(0, 30);
  const specs = Object.fromEntries(
    Object.entries(d.specs && typeof d.specs === 'object' ? d.specs : {})
      .map(([k, v]) => [clip(k, 60), clip(v, 250)])
      .filter(([k, v]) => k && v)
      .slice(0, 80),
  );
  const keywords = [
    ...new Set((Array.isArray(d.keywords) ? d.keywords : []).map((k) => clip(k, 60))),
  ]
    .filter(Boolean)
    .slice(0, 30);
  const description = typeof d.description === 'string' ? d.description.trim().slice(0, 4000) : '';
  return { identifiers, specs, keywords, ...(description && { description }) };
}
export interface Capture {
  /** The store id that read this page, e.g. 'amazon'. */
  source: string;
  kind: 'cart' | 'order-detail';
  orderId?: string;
  sourceUrl: string;
  products: Product[];
  warnings: string[];
}
export interface Settings {
  origin: string;
  realm: string;
  clientId: string;
  /** Empty when there is no default: the sidebar then asks which database to use. */
  database: string;
  /**
   * The default storage block, in the default database: new stock from the sidebar starts there,
   * and orders and receipts are added to it. Blank to choose every time. Set in both Connection
   * settings and the sidebar's settings. On an order (Purchase.target), the block it goes in.
   */
  purchaseBlock: string;
}
export const DEFAULT_SETTINGS: Settings = {
  origin: 'https://10.1.6.27',
  // The realm and client are the same for everyone, so they are not settings people can change.
  realm: 'oqm',
  clientId: 'oqm-browser-extension',
  // Filled in after sign-in, from the databases the server lists.
  database: '',
  purchaseBlock: '',
};
/** The OQM item a store product was last added to. */
export interface Mapping {
  productKey: string;
  itemId: string;
  itemName: string;
}
export interface Line {
  product: Product;
  mapping?: Mapping;
  choice?: 'existing' | 'new';
  newName?: string;
  excluded?: boolean;
  phase: 'pending' | 'creating' | 'writing' | 'done';
  itemId?: string;
  error?: string;
  // A stock write may or may not have reached OQM, so a person must check before anything repeats.
  stockUncertain?: boolean;
  deliveryStatus?: 'incoming' | 'received' | 'cancelled';
  // Edited by hand in Review, so reading the cart again keeps its fields.
  edited?: boolean;
}
export interface Purchase {
  key: string;
  orderId: string;
  sourceUrl: string;
  capturedAt: string;
  target: Settings;
  lines: Line[];
  warnings: string[];
  approved: boolean;
  // Goes to OQM by itself as soon as nothing stops it (see sendReady in background.ts). Off once
  // the person edits the order: then they choose Add to OQM.
  autoSend?: boolean;
  status: 'review' | 'queued' | 'syncing' | 'done' | 'error' | 'ignored';
  // Typed in with Add Receipt by Hand, rather than read from the order's page or a CSV file.
  typed?: boolean;
  // Another order has the same number: the one in this browser named by `key`, or else one whose
  // stock is already in OQM. Nothing is added until the person chooses what to do.
  duplicate?: { key?: string; products: string[] };
  // The person said the repeated order number is not a problem.
  duplicateOk?: boolean;
  error?: string;
  attempts: number;
  nextAttempt?: number;
  // When every line was added to OQM (status done), or it was dismissed.
  completedAt?: string;
}
export interface State {
  settings: Settings;
  mappings: Record<string, Mapping>;
  purchases: Record<string, Purchase>;
  // Durable guard against repeating a catalog POST whose response was lost.
  catalogCreates?: Record<string, { itemId?: string }>;
  // Every addition of stock this extension made, newest last. See HistoryEntry.
  history?: HistoryEntry[];
  // When on, the sidebar opens again on store websites (hostnames) it was used on. On by default:
  // see autoOpenOn.
  autoOpen?: boolean;
  sidebarSites?: string[];
  // Whether, and which, new item fields start filled in from the product page; see fillsFromPage.
  // The switch keeps each field's own choice while it is off.
  fillNewItems?: boolean;
  newItemDefaults?: Partial<Record<NewItemField, boolean>>;
  // Websites the sidebar never opens on by itself, even after it is used there.
  sidebarBlockedSites?: string[];
  // When on, a right-click "Search OQM" menu shows for selected text. On by default: see
  // searchMenuOn. With no websites (hostnames) listed it shows on every website; otherwise only on
  // those listed.
  searchMenu?: boolean;
  searchMenuSites?: string[];
  // Store files imported in Settings → Stores (or made with Teach this store), as their text.
  // See src/adapters/store-file.ts.
  storeFiles?: string[];
  // Orders in the purchase history are deleted this many days after they were added to OQM.
  // Unset or 0 keeps them until they are deleted by hand.
  completedDays?: number;
}
/** Opening the sidebar on websites it was used on is on unless the person turned it off. */
export const autoOpenOn = (s: Pick<State, 'autoOpen'>) => s.autoOpen !== false;
/**
 * The parts of a backup that Local data can export and import on their own, and the State they
 * hold. Theme colors and text size live in the pages' own storage: they go with preferences.
 */
export const BACKUP_PARTS = {
  settings: { name: 'Connection settings', keys: ['settings'] },
  preferences: {
    name: 'User preferences',
    keys: [
      'autoOpen',
      'sidebarSites',
      'sidebarBlockedSites',
      'fillNewItems',
      'newItemDefaults',
      'searchMenu',
      'searchMenuSites',
      'completedDays',
    ],
  },
  inbox: { name: 'Purchase inbox and purchase history', keys: ['purchases'] },
  links: { name: 'Product links', keys: ['mappings', 'catalogCreates'] },
  stores: { name: 'Added stores', keys: ['storeFiles'] },
  history: { name: 'Record of stock added', keys: ['history'] },
} satisfies Record<string, { name: string; keys: (keyof State)[] }>;
export type BackupPart = keyof typeof BACKUP_PARTS;
/** The right-click Search OQM menu is on unless the person turned it off. */
export const searchMenuOn = (s: Pick<State, 'searchMenu'>) => s.searchMenu !== false;
/** When a closed order was finished, for sorting and deleting. */
export const completedAt = (p: Purchase) => p.completedAt ?? p.capturedAt;
/** Where Send feedback and integration requests are emailed. */
export const CONTACT_EMAIL = 'greg@epic-breakfast-productions.tech';
/** Shown, with a sign-in link, when adding to OQM is tried while signed out. */
export const NOT_SIGNED_IN =
  "You're not signed in to OQM, so nothing can be added to it. Log in from Connection settings. (Error SIGN-01)";
/** The browser was not allowed to contact the OQM server. */
export const NO_SERVER_ACCESS =
  'The browser has not allowed the extension to contact this server. Try again and choose Allow when asked. (Error CONN-04)';
export interface OqmQuantity {
  value: number;
  unit: { string: string };
}
export interface StorageBlock {
  id: string;
  label: string;
  labelText?: string;
  location?: string;
  parent?: string;
}
export interface InventoryItem {
  id: string;
  name: string;
  description?: string;
  storageType?: string;
  unit: { string: string };
  attributes: Record<string, string>;
  associatedLinks?: { label: string; link: string; description?: string }[];
  keywords?: string[];
  stats?: {
    total?: OqmQuantity;
    storageBlockStats?: Record<string, { total?: OqmQuantity }>;
  };
  storageBlocks?: { storageBlock: string; notes?: string }[];
  imageIds?: string[];
  identifiers?: Identifier[];
  defaultPrices?: unknown[];
}
/**
 * One addition of stock to OQM, kept only in this extension (never sent to OQM). Its id names
 * the addition itself, not the product: adding the same box of pencils twice makes two entries.
 * 'adding' and 'removing' are saved before the stock write, so a write that may or may not have
 * reached OQM is never repeated without a person checking first.
 */
export interface HistoryEntry {
  id: string;
  at: string;
  productKey: string;
  title: string;
  itemId: string;
  database: string;
  block: string;
  quantity: number;
  stock: 'adding' | 'added' | 'removing' | 'removed';
  // The store order an imported purchase came from.
  orderKey?: string;
  // What changes between purchases: kept on the stored item, or in the item's description.
  purchase?: PurchaseNote;
}
/** The details of one purchase: its price, the store and the page it was bought from. */
export interface PurchaseNote {
  // The product's name as bought, kept when it differs from the item's name.
  name?: string;
  priceText?: string;
  store?: string;
  link?: string;
  // The store's order number (or a cart's placeholder), tagged on the stock in OQM.
  order?: string;
}
/** OQM's storage types, by the names OQM shows them. */
export const STORAGE_TYPES = {
  BULK: 'Bulk',
  AMOUNT_LIST: 'Amount List',
  UNIQUE_MULTI: 'Unique - Multi',
  UNIQUE_SINGLE: 'Unique - Single',
} as const;
export type StorageType = keyof typeof STORAGE_TYPES;
/** What each storage type is for, summarized from OQM's help. */
export const STORAGE_TYPE_HELP: Record<StorageType, string> = {
  BULK: 'One amount per storage block, for loose things you measure or count together, like bolts, screws or mulch.',
  AMOUNT_LIST:
    'Several separate amounts in the same storage block, each with its own details such as condition, price or expiry date. Good for packaged food, or the same thing bought at different times.',
  UNIQUE_MULTI:
    'Many one-of-a-kind items, tracked one at a time with no amount, such as tools or devices with serial numbers.',
  UNIQUE_SINGLE:
    'Just one one-of-a-kind item, such as a favorite guitar, a special tool or a keepsake. It can be listed in several storage blocks, but only one is ever stored.',
};
/** The new item fields that can be filled in from the product page (the New items preference). */
export const NEW_ITEM_FIELDS = {
  name: 'Item name (the product’s name)',
  description: 'Description',
  defaultPrice: 'Default price (the store’s price)',
  links: 'Link to the product page',
  image: 'Product picture',
  keywords: 'Keywords',
  attributes: 'Attributes (the product’s specifications)',
} as const;
export type NewItemField = keyof typeof NEW_ITEM_FIELDS;
/**
 * Whether a new item's field starts filled in from the product page: when the New items switch
 * is on (it is by default) and the field is checked. All but the default price are, at first.
 */
export const fillsFromPage = (
  s: Pick<State, 'fillNewItems' | 'newItemDefaults'>,
  field: NewItemField,
) => s.fillNewItems !== false && (s.newItemDefaults?.[field] ?? field !== 'defaultPrice');
/** A code or order number as compared: dashes, spaces and letter case make no difference. */
export const plainCode = (code: string) => code.replace(/[\s-]/g, '').toUpperCase();
export const productKey = (p: Product) => `${p.source}:${p.marketplace}:${p.productId}`;
export const targetKey = (s: Settings) => `${s.origin}|${s.realm}|${s.database}`;
export const mappingKey = (s: Settings, p: Product) => `${targetKey(s)}|${productKey(p)}`;
export const purchaseKey = (c: Capture) =>
  `${c.source}:${siteFor(c.source).marketplace}:${c.orderId}`;
/** Whether two purchase keys have the same order number. A second order's key ends in #2. */
export const sameOrder = (a: string, b: string) =>
  plainCode(a.split('#')[0]) === plainCode(b.split('#')[0]);
/** The orders waiting for the person to choose what to do about a repeated order number. */
export const duplicates = (purchases: Record<string, Purchase>) =>
  Object.values(purchases).filter(
    (p) => p.duplicate && !isClosed(p) && purchases[p.duplicate.key ?? '']?.status !== 'ignored',
  );
/**
 * Every copy of a flagged order's number, oldest first: the orders in this browser not dismissed,
 * and whether a copy is in OQM only (added from another browser).
 */
export function duplicateGroup(purchases: Record<string, Purchase>, p: Purchase) {
  const orders = Object.values(purchases)
    .filter((o) => o.status !== 'ignored' && sameOrder(o.key, p.key))
    .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
  const flagged = orders.filter((o) => duplicates(purchases).includes(o));
  const inOqm = flagged.find((o) => !o.duplicate!.key);
  return { orders, flagged, inOqm };
}
export const isClosed = (p: Purchase) => p.status === 'done' || p.status === 'ignored';
/** Whether a line's stock has left the block for purchased stock (or the line never had any). */
export const isReceived = (l: Line) =>
  !!l.excluded || l.deliveryStatus === 'received' || l.deliveryStatus === 'cancelled';
/** A past order: dismissed, or added to OQM with every line's stock moved out of the purchased-stock block. */
export const isPast = (p: Purchase) =>
  p.status === 'ignored' || (p.status === 'done' && p.lines.every(isReceived));
/** The history id of an order line's stock: one per order and product. */
export const orderAdditionId = (p: Pick<Purchase, 'key'>, product: Product) =>
  `order|${p.key}|${productKey(product)}`;
export function positiveQuantity(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1_000_000;
}
export function positiveInteger(v: unknown): v is number {
  return positiveQuantity(v) && Number.isInteger(v);
}
export function normalizeOrigin(raw: string): string {
  const u = parseUrl(raw);
  if (
    !u ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    (u.pathname !== '/' && u.pathname !== '')
  )
    throw new Error(
      'Enter only the server address, for example https://10.1.6.27, with nothing after it. (Error CONN-05)',
    );
  if (
    u.protocol !== 'https:' &&
    !(u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname))
  )
    throw new Error(
      'The server address must start with https:// (http:// works only for a server on this computer). (Error CONN-06)',
    );
  return u.origin;
}
/** A database name that isn't one, for example typed in by hand. */
export const INVALID_DATABASE =
  "That database name isn't valid: names use only letters, digits, dots, underscores and hyphens. Choose it from the list. (Error DB-02)";
export function validateSettings(s: Settings): Settings {
  if (!s || typeof s.origin !== 'string' || typeof s.database !== 'string')
    throw new Error(
      'These connection settings are incomplete. Reopen Connection settings and save them again. (Error EXT-04)',
    );
  const validName = (x: string) => /^[a-zA-Z0-9._-]{1,100}$/.test(x);
  // The database is empty until sign-in shows which ones the server has.
  if (s.database && !validName(s.database)) throw new Error(INVALID_DATABASE);
  if (s.purchaseBlock && !isObjectId(s.purchaseBlock))
    throw new Error(
      "The default storage block isn't valid. Choose it from the list again. (Error OQM-08)",
    );
  return {
    origin: normalizeOrigin(s.origin),
    realm: DEFAULT_SETTINGS.realm,
    clientId: DEFAULT_SETTINGS.clientId,
    database: s.database,
    purchaseBlock: s.purchaseBlock || '',
  };
}
/** An OQM database ID, such as an item or storage block ID. */
export function isObjectId(v: unknown): v is string {
  return typeof v === 'string' && /^[a-f\d]{24}$/i.test(v);
}
export function parseUrl(raw: unknown): URL | null {
  try {
    return new URL(String(raw));
  } catch {
    return null;
  }
}
export function validateCapture(raw: Capture): Capture {
  const site = siteFor(raw?.source);
  const url = parseUrl(raw.sourceUrl);
  // A store known only by its name has no website, so its orders have no link.
  const linked = url ? site.matches(url) : !site.matchPatterns.length;
  if (
    !linked ||
    !['cart', 'order-detail'].includes(raw.kind) ||
    !Array.isArray(raw.products) ||
    raw.products.length > 100
  )
    throw new Error(
      `The ${site.name} page sent an order the extension couldn't read. Reload the page and try again. (Error PAGE-03)`,
    );
  if (raw.orderId && !site.orderIdPattern.test(raw.orderId))
    throw new Error(
      `"${String(raw.orderId).slice(0, 40)}" doesn't look like a ${site.name} order number. (Error PAGE-03)`,
    );
  const seen = new Set<string>();
  const products = raw.products.map((p) => {
    const product = validateProduct(p, site);
    if (seen.has(p.productId))
      throw new Error(
        `${product.title} appears more than once on this receipt. Add the receipt by hand with the right quantities. (Error PAGE-04)`,
      );
    seen.add(p.productId);
    return product;
  });
  return {
    source: site.id,
    kind: raw.kind,
    orderId: raw.orderId,
    sourceUrl: url ? url.origin + url.pathname : '',
    products,
    warnings: Array.isArray(raw.warnings)
      ? raw.warnings
          .filter((w) => typeof w === 'string')
          .slice(0, 10)
          .map((w) => w.slice(0, 300))
      : [],
  };
}
export function validateProduct(p: Product, site: Store = siteFor(p?.source)): Product {
  if (
    !p ||
    p.source !== site.id ||
    p.marketplace !== site.marketplace ||
    typeof p.title !== 'string' ||
    !p.title.trim()
  )
    throw new Error(
      `This product's details from ${site.name} are incomplete (it needs a name). Reload the page and try again. (Error PAGE-03)`,
    );
  if (!site.productIdPattern.test(p.productId))
    throw new Error(
      `"${String(p.productId).slice(0, 20)}" doesn't look like a ${site.name} ${site.productIdLabel}. The store may have changed its pages. (Error PAGE-03)`,
    );
  return siteProduct(site, p.productId, p.title.trim(), {
    url: typeof p.url === 'string' ? p.url : undefined,
    quantity: positiveInteger(p.quantity) ? p.quantity : null,
    variant: typeof p.variant === 'string' ? p.variant.slice(0, 300) : undefined,
    priceText: typeof p.priceText === 'string' ? p.priceText.slice(0, 80) : undefined,
    imageUrl: typeof p.imageUrl === 'string' ? safeImage(p.imageUrl, site) : undefined,
    gtin: normalizeGtin(p.gtin),
    details: validateDetails(p.details),
  });
}
