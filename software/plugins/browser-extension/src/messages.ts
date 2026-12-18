// Every message the extension's pages and store pages send to the background (see `command` in
// background.ts): what each one carries and what it answers. The sidebar and full page send them
// with rpc (src/ui/rpc.ts), which checks both against this list. Store pages are not trusted, so
// the background still checks every field it is sent.
import type {
  BackupPart,
  Capture,
  InventoryItem,
  Product,
  PurchaseNote,
  Settings,
  State,
} from './domain';
import type { CatalogChoice, CatalogMatch, itemLocations } from './oqm/catalog';
import type { UnitGroup } from './oqm/client';
import type { LineField } from './receipts';
import type { ThemeColors } from './ui/theme-colors';

export type Database = { name: string; displayName: string };
export type Block = { id: string; label: string };
/** One step of Test connection: passed, failed, or (null) not checked after an earlier failure. */
export type ConnectionCheck = { name: string; ok: boolean | null; detail: string };
/** The extension's state as its pages see it: also whether sign-in details are saved. */
export type PageState = State & {
  // A receipt that needs more detail, waiting in Add a receipt.
  draft?: Capture;
  hasCredentials: boolean;
  remembered: boolean;
};
type Stock = { quantity: number; blockId: string };
// Sent with every CATALOG_ message from the sidebar: the connection and database it was drawn
// for (targetKey), so a change of connection settings meanwhile is refused.
type Catalog = { target: string; database?: string };
// After signing in or saving Connection settings: who is signed in and the server's databases.
type Connected = { who: string; databases: Database[]; database: string };
type Message<Request, Reply = void> = { request: Request; reply: Reply };
type NoFields = Record<string, never>;
type Switch = Message<{ enabled: boolean }>;
type Host = { host: string };

export interface Messages {
  // ===== From store pages (content.ts) =====
  AUTO_OPEN_SITE: Message<NoFields, boolean>;
  OPEN_CATALOG: Message<NoFields>;
  CATALOG_CHANGED: Message<NoFields>;
  THEME_COLORS: Message<NoFields, ThemeColors | null>;
  STORE_FILES: Message<NoFields, string[]>;
  CAPTURE: Message<{ capture: Capture }, { message: string }>;

  // ===== Sidebar: OQM catalog lookups, new items and stock =====
  CATALOG_LOOKUP: Message<Catalog & { product: Product; fresh?: boolean }, CatalogMatch[]>;
  CATALOG_SEARCH: Message<
    Catalog & { query: string; by: 'name' | 'id' },
    (InventoryItem & { database: string })[]
  >;
  CATALOG_DETAILS: Message<
    Catalog & { itemId: string },
    { item: InventoryItem } & Awaited<ReturnType<typeof itemLocations>>
  >;
  CATALOG_SAVE: Message<
    Catalog & {
      product: Product;
      choice: CatalogChoice;
      stock: Stock;
      purchase: PurchaseNote;
      saveImage: boolean;
      confirmed: true;
    },
    InventoryItem & { imageError?: string }
  >;
  CATALOG_STOCK: Message<
    Catalog & { product: Product; itemId?: string; stock: Stock; purchase: PurchaseNote },
    InventoryItem
  >;
  ITEM_CATEGORIES: Message<{ database: string }, { id: string; name: string }[]>;
  UNITS: Message<{ database: string }, UnitGroup[]>;
  STORAGE_BLOCKS: Message<{ database?: string }, { blocks: Block[]; preselect: string }>;
  DATABASES: Message<NoFields, Database[]>;
  APP_OPENED: Message<NoFields>;
  CHECK_ORDERS: Message<NoFields>;

  // ===== Connection settings and sign-in =====
  STATE: Message<NoFields, PageState>;
  SIGN_IN: Message<{ settings: Settings; remember: boolean }, Connected>;
  SAVE_SETTINGS: Message<{ settings: Settings; remember: boolean }, Connected>;
  WHOAMI: Message<NoFields, string>;
  TEST_CONNECTION: Message<NoFields, ConnectionCheck[]>;
  DISCONNECT: Message<NoFields>;

  // ===== Purchase review =====
  SEARCH: Message<{ key?: string; query: string }, InventoryItem[]>;
  SUGGEST: Message<{ key: string; index: number }, InventoryItem[]>;
  RESOLVE: Message<{
    key?: string;
    index: number;
    choice: string;
    // Not sent to leave a product out or put it back.
    quantity?: number;
    itemId?: string;
    name?: string;
  }>;
  // An item's pencil in the purchase inbox: its fields as edited text, by field.
  LINE_FIELDS: Message<{ key?: string; index: number; fields: Partial<Record<LineField, string>> }>;
  // Add to OQM, with the storage block chosen in the sidebar when Connection settings has none.
  APPROVE: Message<
    { key?: string; confirmed: true; block?: string },
    { message: string } | undefined
  >;
  RETRY: Message<{ key?: string }>;
  IGNORE: Message<{ key?: string }>;
  // Settles a repeated order number: the copies to delete, by key ('' for the copy in OQM only).
  // The rest are kept.
  DUPLICATE: Message<{ key?: string; remove: string[] }>;
  // Puts a dismissed order back in the inbox.
  REOPEN: Message<{ key?: string }>;
  // Add Receipt by Hand, with the storage block chosen on it when no default storage block is set.
  MANUAL: Message<{ confirmed: true; capture: Capture; block?: string }, { message: string }>;
  IMPORT_CSV: Message<{ text: string }, { message: string }>;
  DELIVERY: Message<{ key?: string; index: number; status: string }>;
  // Remove from OQM: takes the order's stock still in the purchased-stock block back out.
  REMOVE_FROM_OQM: Message<{ key?: string }>;
  // Manage order: takes these items out of the order, removing its Order tag from their stock.
  REMOVE_FROM_ORDER: Message<{ key?: string; indexes: number[] }>;
  STOCK_RESOLVE: Message<{ key?: string; index: number; happened: boolean }>;
  // Deletes the purchase history: the orders added to OQM (and dismissed ones).
  CLEAR_PURCHASE_HISTORY: Message<NoFields>;
  // Deletes the record of stock added, which stops old exports being imported twice.
  CLEAR_STOCK_RECORD: Message<NoFields>;

  // ===== User preferences =====
  SET_AUTO_OPEN: Switch;
  SET_DATABASE: Message<{ database: string }>;
  SET_NEW_ITEM_DEFAULTS: Message<{ enabled: boolean } | { fields: Record<string, boolean> }>;
  SET_COMPLETED_DAYS: Message<{ days: number }>;

  // ===== Sites the sidebar opens on, and Search OQM menu sites =====
  SIDEBAR_SITE_ADD: Message<Host>;
  SIDEBAR_SITE_BLOCK: Message<Host>;
  SIDEBAR_SITE_UNBLOCK: Message<Host>;
  SET_SEARCH_MENU: Switch;
  SEARCH_SITE_ADD: Message<Host, string>;
  SEARCH_SITE_REMOVE: Message<Host>;

  // ===== Added store files =====
  TEACHING: Message<{ windowId: number; on: boolean }>;
  STORE_IMPORT: Message<{ text: string }, { name: string; replaced: boolean }>;
  STORE_REMOVE: Message<{ index: number }>;

  // ===== Backup, restore, clearing everything, and opening the review page =====
  EXPORT: Message<NoFields, State & { version: number; exportedAt: string }>;
  IMPORT_BACKUP: Message<{ backup: unknown }>;
  EXPORT_PART: Message<
    { part: BackupPart },
    { version: number; part: BackupPart; exportedAt: string; data: Partial<State> }
  >;
  IMPORT_PART: Message<{ backup: unknown }, string>;
  CLEAR_ALL: Message<NoFields>;
  OPEN_REVIEW: Message<NoFields>;
}
export type MessageType = keyof Messages;
export type Request<K extends MessageType> = Messages[K]['request'];
export type Reply<K extends MessageType> = Messages[K]['reply'];
/** The messages that take `{ enabled }`, for a page's on/off switches. */
export type SwitchMessage = {
  [K in MessageType]: Messages[K] extends Switch ? K : never;
}[MessageType];
