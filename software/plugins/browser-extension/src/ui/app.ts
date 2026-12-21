// The extension's full page (public/app.html): purchase inbox, review, Connection settings, User
// Preferences, Stores, Privacy and Help. In order below: shared page state and messages; the purchase
// inbox's orders and purchase history (review); the Connection settings popup (settings, data);
// User Preferences (preferences) and Search settings; sign-in status and manual entry (manual); drawing the current page (render); then the page's click, submit,
// change and input handlers. The Help page is in help.ts, the Stores page in stores-page.ts, the Privacy page in privacy.ts, and
// the list Search settings searches in settings-index.ts.
import type { FileStore } from '../adapters/file-store';
import { parseStoreFile } from '../adapters/store-file';
import { checkImport, readStoreFiles, useImportedStores } from '../adapters/stores';
import {
  autoOpenOn,
  BACKUP_PARTS,
  CONTACT_EMAIL,
  completedAt,
  duplicates,
  isClosed,
  isReceived,
  NEW_ITEM_FIELDS,
  NO_SERVER_ACCESS,
  searchMenuOn,
  type BackupPart,
  type InventoryItem,
  type NewItemField,
  type Purchase,
  type State,
  type Settings,
} from '../domain';
import { downloadPurchaseInbox } from '../csv';
import { errorCode } from '../errors';
import { gettingStarted, help, serverSetup } from './help';
import { privacy } from './privacy';
import { rowListClick } from './item-forms';
import {
  addManualRow,
  checkManualForm,
  leaveManualField,
  manualPage,
  removeManualRow,
  showManualStore,
  typedReceipt,
} from './manual-form';
import { PAGE_TITLES, SETTINGS_INDEX, settingsResults } from './settings-index';
import {
  downloadStoreFile,
  proposeStoreFiles,
  readableStoreFiles,
  storesPage,
} from './stores-page';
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
import {
  DISMISS_ORDER,
  duplicateChoice,
  duplicateBanner,
  toggleDuplicateTrash,
  editedFields,
  itemEditor,
  orderCard,
  orderRef,
  type OrderView,
} from './order-card';
import { databaseChoices, type Database } from './choices';
import type { PageState, SwitchMessage } from '../messages';
import {
  colorGroups,
  currentColor,
  resetColors,
  saveColor,
  savedMatchBrowserTheme,
  saveMatchBrowserTheme,
  savedTextSize,
  saveTextSize,
  savedTheme,
  saveTheme,
  shownMode,
  type TextSize,
  type Theme,
} from './theme';
import { browserThemeApi } from './theme-colors';
import { browserName } from './browser';
let state: PageState;
// The signed-in server's databases, once known.
let databases: Database[] = [];
const content = byId('content');
// Holds the page content and the Connection settings popup, so one set of listeners serves both.
const main = document.querySelector<HTMLElement>('main')!;
const feedback = byId('feedback');
let busy = false;
let renderRequest = 0;
// Shown after the next page change, which otherwise clears the message line.
let nextPageMessage = '';
let shortcuts: chrome.commands.Command[] = [];
// Firefox 137+ can open its shortcut manager. Chromium browsers also have a `browser` global, so
// Firefox is told apart by name.
const firefoxCommands =
  browserName() === 'Firefox'
    ? (globalThis as { browser?: { commands?: { openShortcutSettings?(): Promise<void> } } })
        .browser?.commands
    : undefined;
const sayOnPage = statusWriter(feedback, byId('error'));
const sayInSettings = statusWriter(byId('dialog-feedback'), byId('dialog-error'));
// Messages show inside Connection settings while it is open.
const say = (message: string, error = false) =>
  (settingsDialog.open ? sayInSettings : sayOnPage)(message, error);
/** Shows a failed sign-in or connection in Connection settings, marking the setting at fault. */
function showSettingsProblem(message: string, field?: string) {
  // An unreachable server usually means its certificate is not trusted yet, which Help explains.
  if (field === 'origin') {
    markSettingsField(undefined, '');
    selectTab('help');
    const help = byId('panel-help');
    help.insertAdjacentHTML(
      'afterbegin',
      `<p id="help-problem" class="field-error" role="alert">${errorHtml(message)} Follow step 2 below to install the server’s certificate.</p>`,
    );
    return;
  }
  markSettingsField(field, message);
  sayInSettings(
    document.getElementById(`${field}-problem`)
      ? 'Could not connect to OQM. Fix the setting marked in red, then try again.'
      : message,
    true,
  );
}
/** A sign-in from the sidebar that failed opens Connection settings; this shows why. */
async function showSidebarProblem() {
  const { settingsProblem: problem } = await chrome.storage.session.get<{
    settingsProblem?: { message: string; field?: string };
  }>('settingsProblem');
  if (!problem || !settingsDialog.open) return;
  await chrome.storage.session.remove('settingsProblem');
  showSettingsProblem(problem.message, problem.field);
}
// Connection settings may already be open when the sidebar's sign-in fails.
chrome.storage.session.onChanged.addListener((changes) => {
  if (changes.settingsProblem?.newValue) void showSidebarProblem();
});
function field(id: string): HTMLInputElement {
  return document.getElementById(id) as HTMLInputElement;
}
function keyData(p: Purchase) {
  return `data-key="${esc(p.key)}"`;
}
/**
 * Past orders: dismissed ones, and those with stock received out of the purchased-stock block (an order
 * partly received shows its received part here), most recently finished first.
 */
const pastOrders = () =>
  Object.values(state.purchases)
    .filter((p) => p.status === 'ignored' || (p.status === 'done' && p.lines.some(isReceived)))
    .sort((a, b) => completedAt(b).localeCompare(completedAt(a)));
// Items whose data drop-down is open, kept open when the page is redrawn.
const openItems = new Set<string>();
// Orders open in Manage order, by key.
const managing = new Set<string>();
// Search orders, on the purchase inbox: orders not matching it are hidden.
let inboxQuery = '';
/** The words Search orders looks in, for one order. */
const searchText = (...parts: (string | undefined)[]) =>
  esc(parts.filter(Boolean).join(' ').toLowerCase());
/** Hides the purchase inbox orders that don't hold every word searched for. */
function filterInbox() {
  const words = inboxQuery.toLowerCase().split(/\s+/).filter(Boolean);
  content.querySelectorAll<HTMLElement>('[data-search]').forEach((row) => {
    row.hidden = !words.every((w) => row.dataset.search!.includes(w));
  });
}
// Whether the purchase inbox's Purchase history drop-down is open, kept when the page is redrawn.
let historyOpen = false;
const searchableOrder = (p: Purchase, part?: OrderView['part']) => /* HTML */ `
  <div
    data-search="${searchText(
      `order ${p.orderId}`,
      ...p.lines.map((l) => `${l.product.title} ${l.product.productId}`),
    )}"
  >
    ${orderCard(p, {
      part,
      open: openItems,
      managing: managing.has(p.key),
      purchases: state.purchases,
    })}
  </div>
`;
/**
 * The purchase inbox's Purchase history drop-down: orders added to OQM from order details
 * pages (and dismissed orders), most recent first, with Delete purchase history.
 */
function purchaseHistory() {
  const orders = pastOrders();
  const days = state.completedDays;
  return /* HTML */ `
    <details class="card completed" id="purchase-history" ${historyOpen ? 'open' : ''}>
      <summary>
        <h2>Received Orders (${orders.length})</h2>
      </summary>
      <p class="muted">
        ${
          // TODO: (After nonstorage update) Uncomment this sentence, with the received check:
          // 'Orders whose stock has left the storage block for purchased stock in OQM, and dismissed orders.'
          ''
        }
        ${days
          ? `Each is deleted ${days} day${days === 1 ? '' : 's'} after it was added.`
          : 'They are kept until you delete them.'}
        <a href="#preferences" data-setting="#completed-days">Change how long they are kept</a>
      </p>
      ${orders
        .map((p) => searchableOrder(p, p.status === 'done' ? 'received' : undefined))
        .join('') || '<p class="muted">No orders received yet.</p>'}
      ${orders.length
        ? /* HTML */ `
            <div class="actions">
              <button class="small secondary" data-action="clear-purchase-history">
                Delete purchase history
              </button>
            </div>
          `
        : ''}
    </details>
  `;
}
function review() {
  const newest = Object.values(state.purchases).sort((a, b) =>
    b.capturedAt.localeCompare(a.capturedAt),
  );
  // Pending: not added to OQM yet. Completed: added to OQM, not received. An order partly added
  // shows each part in its own list.
  const pending = newest.filter((p) => !isClosed(p));
  const completed = newest.filter(
    (p) => p.status !== 'ignored' && p.lines.some((l) => l.phase === 'done' && !isReceived(l)),
  );
  return /* HTML */ `
    ${!state.hasCredentials
      ? /* HTML */ `
          <div class="callout warning">
            You're not signed in to OQM, so nothing on this page has been confirmed as added to OQM.
            New orders wait here until you
            <a href="#settings">sign in</a>
            .
          </div>
        `
      : ''}
    ${state.draft
      ? '<div class="callout warning">A captured receipt is incomplete. <a href="#manual">Finish it</a></div>'
      : ''}
    <div class="actions page-actions">
      <input
        id="inbox-search"
        type="search"
        class="inbox-search"
        placeholder="Search orders"
        aria-label="Search orders"
        value="${esc(inboxQuery)}"
      />
      <button data-action="add-receipt" title="Type in an order the extension didn't read">
        Add Receipt by Hand
      </button>
      <button
        class="secondary"
        data-action="import-csv"
        title="Add orders from a file made by Export Purchase Inbox"
      >
        Import Purchase Inbox
      </button>
      <button
        class="secondary"
        data-action="export-csv"
        title="Download your purchase inbox as a spreadsheet"
      >
        Export Purchase Inbox
      </button>
      <input id="import-file" type="file" accept=".csv,text/csv" hidden />
    </div>
    <h2 class="section-heading">Pending Orders</h2>
    ${pending.map((p) => searchableOrder(p, 'pending')).join('') ||
    '<p class="muted">No orders waiting. New orders go to OQM by themselves; any that can’t wait here.</p>'}
    <h2 class="section-heading">Completed Orders</h2>
    ${completed.map((p) => searchableOrder(p, 'completed')).join('') ||
    // TODO: (After nonstorage update) Put back the commented-out sentence, with the received check.
    '<p class="muted">No orders added to OQM yet.' +
      // ' Orders added to OQM show here until their stock leaves the storage block for purchased stock.' +
      '</p>'}
    ${purchaseHistory()}
    <footer>
      Receipts added by hand go to OQM by themselves. Orders read from a store's details page are
      added from the sidebar. Their stock goes in the default storage block (or else the one chosen
      on each order or receipt), tagged with its order number.
      ${
        // TODO: (After nonstorage update) Uncomment this sentence, with the received check:
        // 'Moving it out of that block in OQM marks it received.'
        ''
      }
    </footer>
  `;
}
/**
 * The Connection tab's buttons, which depend on the mode and whether OQM is signed in. Settings
 * save as soon as they change (see saveConnection), so there is no Save button.
 */
function settingsActions() {
  if (connectionMode === 'local') return '';
  return `${connectButtons()} ${testButton}`;
}
// Checks each step of connecting, and lists which worked under the buttons.
const testButton = /* HTML */ `
  <button
    type="button"
    class="secondary"
    data-action="test-connection"
    title="Check the server, the sign-in service, and your sign-in"
  >
    Test connection
  </button>
`;
/** Sign in or Log out, as the sign-in needs. */
function connectButtons() {
  const logOut = /* HTML */ `
    <button
      type="button"
      class="secondary"
      data-action="disconnect"
      title="End your OQM session in this browser"
    >
      Log out
    </button>
  `;
  if (!state.hasCredentials)
    return /* HTML */ `
      <button type="submit" title="Open your server's sign-in page">Sign in</button>
    `;
  return logOut;
}
/** Lists OQM's storage blocks in Connection settings once they load, keeping the current choice. */
async function loadPurchaseBlocks() {
  // Storage blocks belong to one database: the one chosen in the form, which may not be saved yet.
  const database = document.querySelector<HTMLSelectElement>('#database')?.value;
  if (!state.hasCredentials || !database) return;
  const { blocks } = await rpc('STORAGE_BLOCKS', {
    database,
  }).catch(() => ({ blocks: [] }));
  const select = document.querySelector<HTMLSelectElement>('#purchaseBlock');
  if (!select || !blocks.length) return;
  const chosen = select.value;
  const saved = blocks.some((b) => b.id === chosen) ? [] : [...select.selectedOptions];
  select.innerHTML =
    '<option value="">Choose every time</option>' +
    blocks.map((b) => `<option value="${esc(b.id)}">${esc(b.label)}</option>`).join('');
  if (chosen) select.append(...saved);
  select.value = chosen;
}
/** Whether Add Receipt by Hand asks for a storage block: signed in, with no default block. */
const chooseManualBlock = () =>
  state.hasCredentials && !!state.settings.database && !state.settings.purchaseBlock;
/** Lists the default database's storage blocks on Add Receipt by Hand. */
async function loadManualBlocks() {
  const { blocks } = await rpc('STORAGE_BLOCKS', { database: state.settings.database }).catch(
    () => ({ blocks: [] }),
  );
  const select = document.querySelector<HTMLSelectElement>('#manual-block');
  if (!select) return;
  select.innerHTML =
    '<option value="">Choose a storage block</option>' +
    blocks.map((b) => `<option value="${esc(b.id)}">${esc(b.label)}</option>`).join('');
}
/** The Connection settings popup's tab panels. Only the selected one is shown (see selectTab). */
function settings() {
  const s = state.settings;
  return /* HTML */ `
    <section role="tabpanel" id="panel-connection" aria-labelledby="tab-connection" tabindex="0">
      <h2>Your OQM Connection</h2>
      <p class="muted">
        Sign in with your own OQM username and password, on your server's sign-in page. First time
        connecting?
        <button type="button" class="link" data-action="settings-tab" data-tab="help">
          See the Help tab
        </button>
      </p>
      <form id="settings-form">
        <p id="local-note" class="callout" ${connectionMode === 'local' ? '' : 'hidden'}>
          Using the extension only, without OQM: nothing can be added to OQM. To sign in, change How
          to use this extension under Advanced.
        </p>
        <!-- Disabled, not just hidden, in extension-only mode so its required fields are skipped. -->
        <fieldset id="oqm-fields" ${connectionMode === 'local' ? 'hidden disabled' : ''}>
          <div class="form-grid">
            <label class="full">
              Server address
              <input
                id="origin"
                type="url"
                required
                placeholder="e.g. https://10.1.6.27"
                value="${esc(s.origin)}"
              />
              <small>Just the server address. The other paths are added automatically.</small>
            </label>
          </div>
          <div id="database-field">${databaseField()}</div>
          <label class="check">
            <!-- On for a new sign-in; once signed in it shows whether this one is remembered. -->
            <input
              id="remember"
              type="checkbox"
              ${state.remembered || !state.hasCredentials ? 'checked' : ''}
            />
            Stay signed in, even after the browser or extension restarts
          </label>
        </fieldset>
        <div class="actions" id="settings-actions">${settingsActions()}</div>
        <ul id="connection-checks" class="connection-checks" aria-live="polite"></ul>
        <details id="advanced-connection">
          <summary>Advanced</summary>
          <fieldset class="radio-group">
            <legend>How to use this extension</legend>
            ${(
              [
                ['oqm', 'With my own OQM account (recommended)'],
                ['local', 'As the extension only, without signing in to OQM'],
              ] as const
            )
              .map(
                ([mode, label]) => /* HTML */ `
                  <label class="check">
                    <input
                      type="radio"
                      name="connection-mode"
                      value="${mode}"
                      ${connectionMode === mode ? 'checked' : ''}
                    />
                    ${label}
                  </label>
                `,
              )
              .join('')}
            <small>Without OQM, changes to these connection settings aren't saved.</small>
          </fieldset>
        </details>
      </form>
    </section>
    <section role="tabpanel" id="panel-items" aria-labelledby="tab-items" tabindex="0">
      <h2>Item Management</h2>
      <form id="items-form">
        <label>
          Default storage block
          <select id="purchaseBlock">
            <option value="">Choose every time</option>
            ${s.purchaseBlock
              ? /* HTML */ `
                  <option value="${esc(s.purchaseBlock)}" selected>Saved block</option>
                `
              : ''}
          </select>
          <small>
            In the default database chosen on the Connection tab. New stock from the sidebar starts
            here, and orders and receipts add their stock here, tagged with their order numbers.
            Without one, a block is chosen for each item, order and receipt. The sidebar's settings
            change this same block. Stock moved out of this block counts as received.
          </small>
        </label>
      </form>
    </section>
    <section role="tabpanel" id="panel-help" aria-labelledby="tab-help" tabindex="0">
      ${gettingStarted()} ${serverSetup()}
    </section>
  `;
}
const settingsDialog = byId<HTMLDialogElement>('settings-dialog');
const clearDialog = byId<HTMLDialogElement>('clear-dialog');
// The tab shown when Connection settings opens again.
let settingsTab = 'connection';
// Whether the Connection tab signs in to OQM or only saves the extension's own options.
let connectionMode: 'oqm' | 'local' = 'oqm';
/** Shows one tab of Connection settings and hides the others. */
function selectTab(name: string, focus = false) {
  settingsTab = name;
  settingsDialog.querySelectorAll<HTMLElement>('[role=tab]').forEach((tab) => {
    const selected = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', String(selected));
    // Only the selected tab is in the Tab order; arrow keys move between tabs.
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focus) tab.focus({ preventScroll: true });
  });
  settingsDialog.querySelectorAll<HTMLElement>('[role=tabpanel]').forEach((panel) => {
    panel.hidden = panel.id !== `panel-${name}`;
  });
}
/** Replaces everything this extension keeps in the browser with a file made by Export backup. */
async function importBackup(input: HTMLInputElement) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  let backup: unknown;
  try {
    backup = JSON.parse(await file.text());
  } catch {
    say('That file is not an OQM backup.', true);
    return;
  }
  if (!confirm('Replace all local data in this browser with this backup?')) return;
  void perform(async () => {
    await rpc('IMPORT_BACKUP', { backup });
    say('Backup imported. Sign in again if the server changed.');
  });
}
// The appearance settings each page keeps in localStorage (see theme.ts): saved with preferences.
const APPEARANCE_KEYS = ['theme', 'theme-colors', 'matchBrowserTheme', 'textSize'];
/** Saves one part of the local data (see BACKUP_PARTS) to a file. */
async function exportPart(part: BackupPart) {
  const file = await rpc('EXPORT_PART', { part });
  if (part === 'preferences')
    Object.assign(file.data, {
      appearance: Object.fromEntries(
        APPEARANCE_KEYS.flatMap((key) => {
          const value = localStorage.getItem(key);
          return value === null ? [] : [[key, value]];
        }),
      ),
    });
  downloadJson(file, `oqm-browser-extension-${part}-${new Date().toISOString().slice(0, 10)}.json`);
  say(`${BACKUP_PARTS[part].name} exported.`);
}
/** Replaces one part of the local data with a file its Export made. */
async function importPart(input: HTMLInputElement) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  let backup: { part?: BackupPart; data?: { appearance?: Record<string, string> } };
  try {
    backup = JSON.parse(await file.text());
  } catch {
    say('That file is not an OQM Browser Extension export. (Error FILE-03)', true);
    return;
  }
  const name = BACKUP_PARTS[backup.part as BackupPart]?.name ?? 'this part';
  if (!confirm(`Replace ${name} in this browser with this file?`)) return;
  void perform(async () => {
    const imported = await rpc('IMPORT_PART', { backup });
    for (const [key, value] of Object.entries(backup.data?.appearance ?? {}))
      if (APPEARANCE_KEYS.includes(key) && typeof value === 'string')
        localStorage.setItem(key, value);
    // Shows the imported colors and text size on this page too.
    saveTheme(savedTheme());
    saveTextSize(savedTextSize());
    say(`${imported} imported.`);
  });
}
/** Downloads `data` as a JSON file named `name`. */
function downloadJson(data: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** Backs up, restores and clears what this extension keeps in this browser. */
function data() {
  const all = Object.values(state.purchases);
  return /* HTML */ `
    <section class="card setting-card">
      <h2>Backup</h2>
      <p class="muted">
        ${all.length} order${all.length === 1 ? '' : 's'} and ${Object.keys(state.mappings).length}
        product links are saved in this browser, with your settings. Sign-ins are never included in
        a backup.
      </p>
      <div class="actions">
        <button class="secondary" data-action="export">Export backup</button>
        <button class="secondary" data-action="import-backup">Import backup</button>
        <input id="backup-file" type="file" accept=".json,application/json" hidden />
      </div>
      <small>Importing replaces all local data in this browser with the backup.</small>
    </section>
    <section class="card setting-card" id="backup-parts">
      <h2>Export or Import One Part</h2>
      <p class="muted">
        Move just one part to another browser. Importing a part replaces only that part here.
      </p>
      <table class="part-table">
        <tbody>
          ${(Object.entries(BACKUP_PARTS) as [BackupPart, { name: string }][])
            .map(
              ([part, { name }]) => /* HTML */ `
                <tr>
                  <th scope="row">${esc(name)}</th>
                  <td>
                    <button
                      class="small secondary"
                      data-action="export-part"
                      data-part="${part}"
                      aria-label="Export ${esc(name)}"
                    >
                      Export
                    </button>
                    <button
                      class="small secondary"
                      data-action="import-part"
                      aria-label="Import ${esc(name)}"
                    >
                      Import
                    </button>
                  </td>
                </tr>
              `,
            )
            .join('')}
        </tbody>
      </table>
      <input id="part-file" type="file" accept=".json,application/json" hidden />
      <small>User preferences include your theme colors and text size.</small>
    </section>
    <section class="card setting-card">
      <h2>Record of Stock Added</h2>
      <small>
        ${(state.history ?? []).length} additions to OQM are on record. They stop old exports from
        being imported twice. Deleting them leaves OQM unchanged, but importing an old export
        afterwards may add duplicates. Your purchase history is deleted from the purchase inbox.
      </small>
      <div class="actions">
        <button class="secondary" data-action="clear-stock-record">Delete the record</button>
      </div>
    </section>
    <section class="card setting-card">
      <h2>Clear Data</h2>
      <small>Deletes everything this extension saved in this browser. OQM is not changed.</small>
      <div class="actions">
        <button class="secondary" data-action="clear">Clear all extension data</button>
      </div>
    </section>
  `;
}
/** A store file chosen in Import a store file, waiting for the person to confirm it. */
let pendingStore: { text: string; store: FileStore } | null = null;
/** Reads a chosen store file and asks the person to confirm it (see storesPage). */
async function chooseStoreFile(input: HTMLInputElement) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    pendingStore = { text, store: checkImport(parseStoreFile(text)) };
    await render();
    document.querySelector<HTMLElement>('#store-confirm button')?.focus();
  } catch (e) {
    say(
      `That store file can't be used: ${errorText(e)}${errorCode(errorText(e)) ? '' : ' (Error FILE-06)'}`,
      true,
    );
  }
}
/** A choice only when the server has several databases; otherwise the value is simply kept. */
function databaseField() {
  const current = state.settings.database;
  if (!databases.length) return `<input id="database" type="hidden" value="${esc(current)}" />`;
  return /* HTML */ `
    <div class="form-grid">
      <label class="full">
        <span class="muted">
          Choose a default Database or leave blank if you want to select a DB each time.
        </span>
        Default OQM database
        <select id="database">
          ${databaseChoices(databases, current, 'No default')}
        </select>
        <small>Existing orders keep their original database, even if you change this.</small>
      </label>
    </div>
  `;
}
async function showDatabases() {
  try {
    databases = await rpc('DATABASES');
    byId('database-field').innerHTML = databaseField();
  } catch {
    // Saving reports any connection problem; until then the current database is kept.
  }
}
// User Preferences' New items setting: a switch with a checklist of fields. Turning the switch
// off hides the checklist but keeps its choices (see fillsFromPage).
const CHECKLISTS = {
  fill: {
    message: 'SET_NEW_ITEM_DEFAULTS' as const,
    fields: NEW_ITEM_FIELDS as Record<string, string>,
    enabled: () => state.fillNewItems !== false,
    checked: (f: string) => state.newItemDefaults?.[f as NewItemField] ?? f !== 'defaultPrice',
  },
};
type Checklist = keyof typeof CHECKLISTS;
/** A switch, its note, and (while it is on) its fields with Select all. */
function checklist(list: Checklist, id: string, label: string, note: string) {
  const { fields, enabled, checked } = CHECKLISTS[list];
  const names = Object.keys(fields);
  return /* HTML */ `
    <label class="switch">
      <input
        id="${id}"
        type="checkbox"
        role="switch"
        data-checklist-switch="${list}"
        ${enabled() ? 'checked' : ''}
      />
      ${esc(label)}
    </label>
    <small>${esc(note)}</small>
    <fieldset class="check-list" aria-label="${esc(label)}: fields" ${enabled() ? '' : 'hidden'}>
      <label class="check select-all">
        <input
          type="checkbox"
          data-checklist-all="${list}"
          ${names.every(checked) ? 'checked' : ''}
        />
        Select all
      </label>
      ${names
        .map(
          (f) => /* HTML */ `
            <label class="check">
              <input
                type="checkbox"
                data-checklist="${list}"
                value="${f}"
                ${checked(f) ? 'checked' : ''}
              />
              ${esc(fields[f])}
            </label>
          `,
        )
        .join('')}
    </fieldset>
  `;
}
/** User Preferences' New items: what the sidebar's new item form fills in. */
function newItemsCard() {
  return /* HTML */ `
    <section class="card setting-card" id="new-items">
      <h2>New Items</h2>
      ${checklist(
        'fill',
        'fill-new-items',
        'Fill in new items from the product page',
        'On by default. Starts these fields of each new OQM item with the product page’s details:',
      )}
    </section>
  `;
}
// The sidebar's websites shown in User Preferences: only those holding this, while it is typed.
let siteFilter = '';
/** Hides the sidebar websites that don't hold what is typed in Filter websites. */
function filterSites() {
  content.querySelectorAll<HTMLElement>('[data-site-row]').forEach((row) => {
    row.hidden = !row.dataset.siteRow!.includes(siteFilter.trim().toLowerCase());
  });
}
/**
 * The websites the sidebar was used on, each checked while the sidebar opens there by itself.
 * Unchecking one blocks it (see SIDEBAR_SITE_BLOCK); checking it again unblocks it.
 */
function sidebarSiteList() {
  const blocked = state.sidebarBlockedSites ?? [];
  const sites = [...new Set([...(state.sidebarSites ?? []), ...blocked])].sort();
  if (!sites.length) return '<p class="muted">No websites yet.</p>';
  return /* HTML */ `
    <input
      id="site-filter"
      type="search"
      placeholder="Filter websites"
      aria-label="Filter websites"
      value="${esc(siteFilter)}"
    />
    <div class="site-list">
      ${sites
        .map(
          (site, i) => /* HTML */ `
            <label class="check" data-site-row="${esc(site)}">
              <input
                id="sidebar-site-${i}"
                type="checkbox"
                data-sidebar-site="${esc(site)}"
                ${blocked.includes(site) ? '' : 'checked'}
              />
              ${esc(site)}
            </label>
          `,
        )
        .join('')}
    </div>
  `;
}
/** Where to move the sidebar to the other side. Only the browser can: extensions have no API for it. */
function sidebarSide() {
  if (browserName() === 'Firefox')
    return /* HTML */ `
      <p>
        Firefox puts sidebars on the left until you change it, and only you can, in Firefox itself:
      </p>
      <ol>
        <li>
          Right-click an empty part of Firefox’s toolbar and choose
          <strong>Customize Sidebar</strong>
        </li>
        <li>
          Check
          <strong>Move sidebar to the right</strong>
          , or uncheck it for the left.
        </li>
      </ol>
      <small>This moves every Firefox sidebar, not just this one.</small>
    `;
  if (browserName() === 'Opera')
    return '<small>In Opera the sidebar opens under the toolbar button, so it has no side.</small>';
  return /* HTML */ `
    <div class="actions">
      <button class="secondary" data-action="sidebar-side">Choose left or right</button>
    </div>
    <small>
      Opens your browser’s appearance settings: change Side panel position there. It applies to
      every side panel.
    </small>
  `;
}
function preferences() {
  return /* HTML */ `
    <section class="card setting-card">
      <h2>Appearance</h2>
      <label>
        Color mode
        <select id="theme">
          ${(
            [
              ['system', 'System default'],
              ['light', 'Light'],
              ['dark', 'Dark'],
            ] as const
          )
            .map(
              ([value, label]) =>
                `<option value="${value}" ${savedTheme() === value ? 'selected' : ''}>${label}</option>`,
            )
            .join('')}
        </select>
      </label>
      ${browserThemeApi()
        ? /* HTML */ `
            <label class="check">
              <input
                id="match-browser-theme"
                type="checkbox"
                ${savedMatchBrowserTheme() ? 'checked' : ''}
              />
              Match browser theme
            </label>
          `
        : ''}
      <label>
        Text size
        <select id="text-size">
          ${(
            [
              ['62.5', 'Smallest'],
              ['75', 'Smaller'],
              ['87.5', 'Small'],
              ['100', 'Default'],
              ['112.5', 'Large'],
              ['125', 'Larger'],
              ['150', 'Largest'],
            ] as const
          )
            .map(
              ([value, label]) =>
                `<option value="${value}" ${savedTextSize() === value ? 'selected' : ''}>${label}</option>`,
            )
            .join('')}
        </select>
      </label>
    </section>
    <section class="card setting-card">
      <h2 id="keyboard-shortcuts" tabindex="-1">Keyboard Shortcuts</h2>
      <ul>
        ${shortcuts
          .filter((c) => c.description)
          .map(
            (c) =>
              `<li>${esc(c.description!)}: <strong>${c.shortcut ? esc(c.shortcut) : 'Not set'}</strong></li>`,
          )
          .join('')}
      </ul>
      ${!firefoxCommands || firefoxCommands.openShortcutSettings
        ? '<div class="actions"><button class="secondary" data-action="shortcuts">Customize shortcuts</button></div>'
        : '<small>To set them, open Firefox’s Add-ons page (about:addons), click the gear, then Manage Extension Shortcuts.</small>'}
    </section>
    <section class="card setting-card">
      <h2>Purchase Inbox</h2>
      <label>
        Delete purchase history
        <select id="completed-days">
          ${(
            [
              [0, 'Never: keep them until I delete them'],
              [1, 'After 1 day'],
              [7, 'After 7 days'],
              [30, 'After 30 days'],
              [90, 'After 90 days'],
            ] as const
          )
            .map(
              ([days, label]) =>
                `<option value="${days}" ${(state.completedDays ?? 0) === days ? 'selected' : ''}>${label}</option>`,
            )
            .join('')}
        </select>
        <small>
          Received and dismissed orders are kept under Received Orders. Nothing in OQM is deleted.
        </small>
      </label>
    </section>
    ${newItemsCard()}
    <section class="card setting-card">
      <h2>Right-Click Search</h2>
      <label class="switch">
        <input
          id="search-menu"
          type="checkbox"
          role="switch"
          ${searchMenuOn(state) ? 'checked' : ''}
        />
        Search OQM for selected text from the right-click menu
      </label>
      <small>
        On by default. Highlight text on a web page, right-click it and choose Search OQM: the
        results show in the sidebar.
      </small>
      <h3>Only on These Websites</h3>
      ${state.searchMenuSites?.length
        ? state.searchMenuSites
            .map(
              (site) => /* HTML */ `
                <div class="mapping">
                  <strong>${esc(site)}</strong>
                  <button
                    class="small secondary"
                    data-action="search-site-remove"
                    data-site="${esc(site)}"
                    aria-label="Remove ${esc(site)}"
                    title="Stop limiting right-click search to ${esc(site)}"
                  >
                    Remove
                  </button>
                </div>
              `,
            )
            .join('')
        : '<p class="muted">No websites listed, so it shows on every website.</p>'}
      <form id="search-site-form">
        <label>
          Add a website
          <input id="search-site" required maxlength="253" placeholder="e.g. example.com" />
        </label>
        <button class="secondary">Add website</button>
      </form>
    </section>
    <section class="card setting-card">
      <h2>Sidebar</h2>
      <fieldset class="radio-group">
        <legend>Open the sidebar by itself</legend>
        <label class="check">
          <input type="radio" name="auto-open" value="on" ${autoOpenOn(state) ? 'checked' : ''} />
          Yes, on the checked websites below
        </label>
        <label class="check">
          <input type="radio" name="auto-open" value="off" ${autoOpenOn(state) ? '' : 'checked'} />
          No, only when I open it
        </label>
      </fieldset>
      <h3 id="sidebar-side" tabindex="-1">Left or Right Side</h3>
      ${sidebarSide()}
      <h3 id="sidebar-sites" tabindex="-1">Websites</h3>
      <small>
        A store website is added here when you use the sidebar on it. Uncheck a website to stop the
        sidebar opening there by itself.
      </small>
      ${sidebarSiteList()}
    </section>
    <section class="card setting-card wide">
      <h2 id="theme-colors" tabindex="-1">Theme Colors</h2>
      <p class="muted">Editing the ${shownMode()} theme.</p>
      ${colorGroups
        .map(
          ([group, colors]) => /* HTML */ `
            <h3>${group}</h3>
            <div class="color-grid">
              ${colors
                .map(
                  ([name, label]) => /* HTML */ `
                    <label>
                      <input type="color" data-color="${name}" value="${currentColor(name)}" />
                      ${label}
                    </label>
                  `,
                )
                .join('')}
            </div>
          `,
        )
        .join('')}
      <button class="secondary" data-action="reset-colors">Reset ${shownMode()} colors</button>
    </section>
  `;
}
/*
 * Search settings, in the side menu above Purchase inbox: the matching settings show under the box
 * as you type. The page only changes when one is chosen.
 */
const searchBox = byId('settings-search-box');
const searchInput = byId<HTMLInputElement>('settings-search');
const searchResults = byId('settings-results');
function showSettingResults() {
  searchResults.hidden = !searchInput.value.trim();
  searchResults.innerHTML = settingsResults(searchInput.value);
}
function closeSearch() {
  searchInput.value = '';
  searchResults.hidden = true;
}
searchInput.addEventListener('input', showSettingResults);
searchInput.addEventListener('focus', showSettingResults);
searchInput.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeSearch();
});
// Clicking anywhere else closes the results.
document.addEventListener('click', (event) => {
  if (!searchBox.contains(event.target as Node)) searchResults.hidden = true;
});
/** Goes to a setting chosen in Search settings: its page, then the setting itself. */
searchResults.addEventListener('click', (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>('[data-index]');
  if (!button) return;
  const { page, target, tab } = SETTINGS_INDEX[Number(button.dataset.index)];
  // Connection settings are on its Connection tab, unless the entry names another.
  if (page === 'settings') settingsTab = tab ?? 'connection';
  closeSearch();
  // Already on its page, there is no page change to wait for; redrawing picks its tab.
  if ((location.hash.slice(1) || 'review') === page) void render().then(() => showSetting(target));
  else {
    pendingSetting = target;
    location.hash = page;
  }
});
// The setting to show once its page is drawn, chosen in Search settings.
let pendingSetting: string | undefined;
/** Scrolls to a setting found by Search settings and focuses it. */
async function showSetting(target: string) {
  // The database choice is drawn only once the server's databases have loaded.
  if (target === '#database' && !databases.length) await showDatabases();
  const control = document.querySelector<HTMLElement>(target);
  // A setting inside a closed drop-down, such as Advanced, opens it.
  control?.closest('details')?.setAttribute('open', '');
  if (!control || control.closest('[hidden]') || (control as HTMLInputElement).type === 'hidden') {
    say('That setting is not shown right now.', true);
    return;
  }
  control.scrollIntoView({ block: 'center' });
  control.focus({ preventScroll: true });
}
/*
 * Under the logo: "Logged in as …" and the server, or Not logged in with a Log in button that
 * opens Connection settings. OQM is asked who is logged in only when the login or server changes.
 */
const loginStatus = byId('login-status');
let loginShownFor = '';
async function renderLogin() {
  const shownFor = `${state.hasCredentials}|${state.settings.origin}`;
  if (shownFor === loginShownFor) return;
  loginShownFor = shownFor;
  const loggedOut = (reason = '') => {
    loginStatus.innerHTML = /* HTML */ `
      Not logged in${reason ? ` <small>${esc(reason)}</small>` : ''}
      <button type="button" class="small" id="login-button">Log in</button>
    `;
  };
  if (!state.hasCredentials) return loggedOut();
  loginStatus.textContent = 'Checking login…';
  try {
    const who = await rpc('WHOAMI');
    if (shownFor !== loginShownFor) return;
    loginStatus.innerHTML = `Logged in as ${esc(who)} <small>${esc(state.settings.origin)}</small>`;
  } catch (error) {
    if (shownFor === loginShownFor) loggedOut(errorText(error, 'Login failed.'));
  }
}
// Why Log in couldn't sign in, shown when Connection settings opens.
let loginProblem = '';
// Log in signs in straight away with the saved server. If signing in fails, it
// opens Connection settings.
loginStatus.addEventListener('click', (event) => {
  if (!(event.target as Element).closest('#login-button')) return;
  const openSettings = () => {
    settingsTab = 'connection';
    location.hash = 'settings';
  };
  const { settings } = state;
  // Asked for here, while the click still counts as the person's action.
  const permission = chrome.permissions
    .request({ origins: [`${settings.origin}/*`] })
    .catch(() => false);
  loginStatus.textContent = 'Signing in…';
  void (async () => {
    try {
      if (!(await permission)) throw new Error(NO_SERVER_ACCESS);
      const result = await rpc('SIGN_IN', { settings, remember: true });
      databases = result.databases;
      say(`Signed in as ${result.who}.`);
      loginShownFor = '';
      await render();
    } catch (e) {
      loginShownFor = '';
      void renderLogin();
      // Shown once Connection settings is open (see render).
      loginProblem = errorText(e);
      openSettings();
    }
  })();
});
/** Draws the current page. Returns false when a newer render took over and nothing was drawn. */
/** The banner on every page while an order number is repeated, linked to the first such order. */
function showDuplicates(purchases: Record<string, Purchase>) {
  const text = duplicateBanner(purchases);
  const banner = byId('duplicate-banner');
  banner.hidden = !text;
  if (!text) return;
  banner.querySelector('span')!.textContent = text;
  banner.querySelector('a')!.href = `#review/${encodeURIComponent(duplicates(purchases)[0].key)}`;
}
async function render(): Promise<boolean> {
  // Only the latest render may draw, so a slow earlier one cannot replace a newer page or
  // wipe what the person has started typing.
  const request = ++renderRequest;
  const next = await rpc('STATE');
  if (request !== renderRequest) return false;
  state = next;
  // Imported stores' names and links, for orders and products from them.
  useImportedStores(readStoreFiles(state.storeFiles));
  void renderLogin();
  showDuplicates(state.purchases);
  // "#help/CONN-01" is the Help page, at that error code (see showHelpTopic).
  const page = location.hash.slice(1).split('/')[0] || 'review';
  const showSettings = page === 'settings';
  if (page === 'preferences') {
    shortcuts = await chrome.commands.getAll();
  }
  byId('title').textContent = PAGE_TITLES[page] ?? PAGE_TITLES.review;
  // Read along with the title when it is focused, so a page change says what the page holds.
  const all = Object.values(state.purchases);
  const count = (statuses: string[]) => all.filter((p) => statuses.includes(p.status)).length;
  const summaries: Record<string, string> = {
    review: `${count(['review', 'error'])} orders need attention, ${count(['queued', 'syncing'])} waiting to sync, ${count(['done'])} orders recorded.`,
    preferences: 'User preferences.',
    stores: 'The stores this extension reads, and adding more.',
    data: 'Back up, restore or clear the data saved in this browser.',
    privacy: 'What the extension collects, where it goes, and why.',
    settings: 'Sign in to OQM and manage this extension’s connection.',
    help: 'Help.',
    manual: 'Add a receipt.',
  };
  byId('summary').textContent =
    (state.hasCredentials ? '' : 'Not connected. ') + (summaries[page] ?? summaries.review);
  document.querySelectorAll('nav a, .help-link').forEach((a) => {
    const active = a.getAttribute('href') === '#' + page;
    a.classList.toggle('active', active);
    // Screen readers announce the active link as the current page.
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const views: Record<string, () => string> = {
    preferences,
    stores: () => storesPage(state.storeFiles ?? [], pendingStore?.store),
    data,
    privacy,
    manual: () => manualPage(state.draft, chooseManualBlock()),
    help,
    // Drawn in the settings dialog below.
    settings: () => '',
  };
  // The focused control keeps focus when the page is redrawn, so the page doesn't scroll away.
  const focused = focusedSelector();
  // Settings pages lay out their cards in a grid; see styles.css.
  content.dataset.page = page;
  // Help has its own heading and nothing to refresh, so the page header is left to screen readers.
  byId('refresh').hidden = page === 'help' || page === 'privacy';
  byId('title').classList.toggle('sr-only', page === 'help');
  content.innerHTML = (views[page] ?? (() => review()))();
  if (showSettings) byId('settings-body').innerHTML = settings();
  if (focused) document.querySelector<HTMLElement>(focused)?.focus({ preventScroll: true });
  if (showSettings) {
    void loadPurchaseBlocks();
    const opening = !settingsDialog.open;
    if (opening) {
      sayInSettings('');
      // An ordinary page, styled in styles.css.
      settingsDialog.show();
      if (state.hasCredentials) void showDatabases();
      await showSidebarProblem();
    }
    selectTab(settingsTab, opening);
    if (loginProblem) showSettingsProblem(loginProblem);
    loginProblem = '';
  } else if (settingsDialog.open) settingsDialog.close();
  if (page === 'help') showHelpTopic(location.hash.split('/')[1]);
  if (page === 'review') showOrder(location.hash.split('/')[1]);
  if (page === 'manual' && chooseManualBlock()) void loadManualBlocks();
  return true;
}
// The order last scrolled to, so later redraws don't scroll back to it.
let shownOrder: string | undefined;
/** "#review/<order key>", from the sidebar's Open in full page: scrolls to that order once. */
function showOrder(encodedKey: string | undefined) {
  const key = encodedKey && decodeURIComponent(encodedKey);
  if (!key || key === shownOrder) return;
  shownOrder = key;
  document.getElementById(`order-${key}`)?.scrollIntoView({ block: 'start' });
}
/**
 * Scrolls to an error code's explanation on the Help page, opening its group, and focuses it so
 * screen readers read it. Used by the Read more links on error messages.
 */
function showHelpTopic(code: string | undefined) {
  const entry = code && document.getElementById(`code-${code}`);
  if (!entry) return;
  entry.closest('details')?.setAttribute('open', '');
  entry.classList.add('highlight');
  entry.scrollIntoView({ block: 'start' });
  entry.focus({ preventScroll: true });
}
// The Help page's topic links scroll to their section, staying on the Help page.
main.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-help-section]');
  if (!link) return;
  event.preventDefault();
  const section = document.getElementById(link.dataset.helpSection!);
  section?.scrollIntoView({ block: 'start' });
  section?.focus({ preventScroll: true });
});
/** Finds the focused control again after a redraw, by its id. */
function focusedSelector(): string | undefined {
  const active = document.activeElement as HTMLElement | null;
  if (!active || !main.contains(active) || active.id === 'title') return undefined;
  if (active.id) return `#${CSS.escape(active.id)}`;
  return undefined;
}
async function perform(work: () => Promise<void>, refresh = true) {
  if (busy) return;
  busy = true;
  // Tells screen readers (and the browser tests) that the page is still updating.
  main.setAttribute('aria-busy', 'true');
  try {
    await work();
    if (refresh) {
      // Re-rendering removes the pressed button; continue from the page title (or the
      // selected settings tab) instead, without scrolling the page back to the top.
      if ((await render()) && document.activeElement === document.body) {
        if (settingsDialog.open) selectTab(settingsTab, true);
        else byId('title').focus({ preventScroll: true });
      }
    }
  } catch (e) {
    if (settingsDialog.open) showSettingsProblem(errorText(e), (e as { field?: string }).field);
    else say(errorText(e), true);
  } finally {
    busy = false;
    main.removeAttribute('aria-busy');
  }
}
function editor(p: Purchase, index: number) {
  const l = p.lines[index];
  const id = `${orderRef(p)}-${index}`;
  const box = document.getElementById(`resolve-${id}`)!;
  box.innerHTML = /* HTML */ `
    <div class="resolve">
      <h3 tabindex="-1">Match to an OQM Item</h3>
      <label>
        Quantity
        <input
          id="quantity-${id}"
          type="number"
          min="1"
          max="1000000"
          step="1"
          value="${l.product.quantity ?? ''}"
        />
      </label>
      <div class="search-row">
        <input
          id="query-${id}"
          aria-label="Search OQM items"
          placeholder="Search your OQM inventory"
          value="${esc(l.product.title)}"
        />
        <button class="secondary" data-action="search" ${keyData(p)} data-index="${index}">
          Search
        </button>
      </div>
      <div class="results" id="results-${id}" data-suggesting>Looking for existing items…</div>
      <label>
        OQM item ID
        <input
          id="itemId-${id}"
          placeholder="24-character item ID"
          value="${esc(l.mapping?.itemId)}"
        />
      </label>
      <button class="secondary" data-action="link" ${keyData(p)} data-index="${index}">
        Link selected item
      </button>
      <hr />
      <label>
        New product name
        <input id="newName-${id}" value="${esc(l.newName || l.product.title)}" />
      </label>
      <div class="actions">
        <button data-action="new" ${keyData(p)} data-index="${index}">
          Create as a new product
        </button>
        <button class="secondary" data-action="skip" ${keyData(p)} data-index="${index}">
          Skip this line
        </button>
      </div>
    </div>
  `;
  box.querySelector<HTMLElement>('h3')!.focus();
  // Suggestions load in the background, so the buttons above work at once instead of ignoring
  // clicks until the lookup ends. They are dropped if the box has closed or a search filled it.
  const stillSuggesting = () =>
    document.getElementById(`results-${id}`)?.hasAttribute('data-suggesting') === true;
  rpc('SUGGEST', { key: p.key, index }).then(
    (exact) => stillSuggesting() && showResults(p, index, exact),
    (e) => {
      if (stillSuggesting())
        document.getElementById(`results-${id}`)!.textContent = errorText(e, 'Search unavailable.');
    },
  );
}
function showResults(p: Purchase, index: number, items: InventoryItem[]) {
  const results = document.getElementById(`results-${orderRef(p)}-${index}`)!;
  results.removeAttribute('data-suggesting');
  results.innerHTML =
    items
      .map(
        (item) => /* HTML */ `
          <div class="result">
            <div>
              <strong>${esc(item.name)}</strong>
              <small>${esc(item.id)} · unit: ${esc(item.unit.string)}</small>
            </div>
            <button
              class="small secondary"
              data-action="select"
              ${keyData(p)}
              data-index="${index}"
              data-id="${esc(item.id)}"
            >
              Select
            </button>
          </div>
        `,
      )
      .join('') || '<p class="muted">No matches.</p>';
}
/** A pressed button[data-action], and the purchase line it belongs to (when it has data-key). */
type Click = {
  b: HTMLButtonElement;
  action: string;
  key?: string;
  index: number;
  p?: Purchase;
  // The line's element id suffix, such as "112-3456-0".
  id: string;
};
/** Buttons that act at once, without waiting for other work or redrawing the page. */
const INSTANT_ACTIONS: Record<string, (c: Click) => void> = {
  'duplicate-trash': ({ b }) => toggleDuplicateTrash(b),
  // A pencil in What goes to OQM: the field becomes an edit box with Save and Cancel.
  // An item's pencil: its fields become an edit form with Save and Cancel.
  'edit-item': ({ b, p, index }) => {
    const body = b.closest('.item-body')!;
    body.innerHTML = itemEditor(p!, index);
    body.querySelector<HTMLElement>('input:not([disabled]), textarea')?.focus();
  },
  'cancel-item': () => void render(),
  // Manage order: every item can be edited, or checked to take out of the order.
  manage: ({ key }) => {
    managing.add(key!);
    void render();
  },
  'manage-done': ({ key }) => {
    managing.delete(key!);
    void render();
  },
  select: ({ b, id }) => {
    field(`itemId-${id}`).value = b.dataset.id!;
  },
  'settings-tab': ({ b }) => selectTab(b.dataset.tab!, true),
  shortcuts: () => {
    // The browser's own shortcut page records the keys and warns about clashes.
    // Brave and Opera redirect chrome:// pages to their own brave:// and opera:// pages.
    if (firefoxCommands) void firefoxCommands.openShortcutSettings?.();
    else void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  },
  'sidebar-side': () => void chrome.tabs.create({ url: 'chrome://settings/appearance' }),
  'export-csv': () => {
    if (downloadPurchaseInbox(Object.values(state.purchases))) say('Exported.');
    else say('Nothing in the purchase inbox to export.', true);
  },
  'add-receipt': () => {
    location.hash = 'manual';
  },
  'import-csv': () => field('import-file').click(),
  'import-backup': () => field('backup-file').click(),
  'import-part': () => field('part-file').click(),
  'import-store': () => field('store-file').click(),
  'cancel-store': () => {
    pendingStore = null;
    void render();
  },
  'confirm-store': () => {
    if (!pendingStore) return;
    const { text, store } = pendingStore;
    // Asked straight from the click: browsers only show the request for a person's action.
    const allowed = chrome.permissions
      .request({ origins: [...store.matchPatterns, ...store.imagePatterns] })
      .catch(() => false);
    void perform(async () => {
      if (!(await allowed))
        throw new Error(
          `${store.name} wasn't added: the browser didn't allow the extension on its website. Add it again and choose Allow. (Error FILE-07)`,
        );
      const { replaced } = await rpc('STORE_IMPORT', { text });
      pendingStore = null;
      say(`${store.name} ${replaced ? 'updated' : 'added'}. Reload its open tabs to use it.`);
    });
  },
  'export-store': ({ index }) => downloadStoreFile(state.storeFiles?.[index] ?? ''),
  'export-all-stores': () => {
    const files = readableStoreFiles(state.storeFiles ?? []);
    files.forEach(downloadStoreFile);
    say(`Exported ${files.length} store file${files.length === 1 ? '' : 's'}.`);
  },
  'propose-store': ({ index }) => submitStores([state.storeFiles?.[index] ?? '']),
  'propose-all-stores': () => submitStores(readableStoreFiles(state.storeFiles ?? [])),
  'remove-store': ({ index }) => {
    if (!confirm('Remove this store? Products already saved from it keep working as a website.'))
      return;
    void perform(async () => {
      await rpc('STORE_REMOVE', { index });
      say('Store removed.');
    });
  },
  clear: () => {
    field('clear-confirm').value = '';
    byId('clear-error').textContent = '';
    clearDialog.showModal();
  },
  'add-row': addManualRow,
  'remove-row': ({ b }) => removeManualRow(b),
};
/** Emails store files to the OQM team, to propose adding them to the extension. */
function submitStores(files: string[]) {
  const copied = proposeStoreFiles(files);
  say(
    `Opened an email with ${files.length} store file${files.length === 1 ? '' : 's'}. Send it to submit ${files.length === 1 ? 'it' : 'them'} to the OQM team.` +
      (copied ? ' The files were too long for the email and were copied: paste them in.' : ''),
  );
}
/** Purchase review's Save choices: link to an existing item, create a new one, or skip the line. */
async function resolveLine({ action, key, index, id }: Click) {
  await rpc('RESOLVE', {
    key,
    index,
    choice: action === 'link' ? 'existing' : action,
    quantity: Number(field(`quantity-${id}`).value),
    itemId: field(`itemId-${id}`).value.trim(),
    name: field(`newName-${id}`).value,
  });
  say('Saved.');
}
async function resolveStock({ action, key, index }: Click) {
  await rpc('STOCK_RESOLVE', { key, index, happened: action === 'stock-happened' });
  say('Saved.');
}
/**
 * Buttons whose work runs through perform: one at a time, with problems shown, and then the page
 * is redrawn (except for edit and search, which draw their own part).
 */
const PERFORMED_ACTIONS: Record<string, (c: Click) => unknown> = {
  edit: ({ p, index }) => editor(p!, index),
  search: async ({ p, key, index, id }) => {
    const items = await rpc('SEARCH', { key, query: field(`query-${id}`).value });
    showResults(p!, index, items);
    say(`${items.length} found.`);
  },
  'save-item': async ({ b, key, index }) => {
    await rpc('LINE_FIELDS', { key, index, fields: editedFields(b) });
    say('Saved.');
  },
  link: resolveLine,
  new: resolveLine,
  skip: resolveLine,
  retry: async ({ key }) => {
    await rpc('RETRY', { key });
    say('Queued.');
  },
  'stock-happened': resolveStock,
  'stock-not-happened': resolveStock,
  'remove-from-oqm': async ({ key, p }) => {
    if (
      !confirm(
        `Remove order ${p!.orderId} from OQM? Its stock still in the storage block it was added to is taken back out of OQM. Stock already received stays, and the OQM items themselves are kept.`,
      )
    )
      return;
    await rpc('REMOVE_FROM_OQM', { key });
    say('Order removed from OQM.');
  },
  'remove-from-order': async ({ b, key, p }) => {
    const indexes = [
      ...b.closest('.order')!.querySelectorAll<HTMLInputElement>('[data-remove-line]:checked'),
    ].map((box) => Number(box.dataset.removeLine));
    if (!indexes.length) return say('Check the items to take out of this order first.', true);
    if (
      !confirm(
        `Take ${indexes.length} item${indexes.length === 1 ? '' : 's'} out of order ${p!.orderId}? Stock already in OQM stays there but loses its order number, so this extension stops tracking it.`,
      )
    )
      return;
    await rpc('REMOVE_FROM_ORDER', { key, indexes });
    if (indexes.length === p!.lines.length) managing.delete(key!);
    say('Taken out of the order.');
  },
  ignore: async ({ key }) => {
    if (!confirm(DISMISS_ORDER)) return;
    await rpc('IGNORE', { key });
    say('Order dismissed.');
  },
  duplicate: async ({ b, key }) => {
    const { remove, question } = duplicateChoice(b);
    if (question && !confirm(question)) return;
    await rpc('DUPLICATE', { key, remove });
    say(
      remove.length
        ? 'Changes saved. Deleted orders are listed under Received Orders.'
        : 'All orders with this number are kept.',
    );
  },
  disconnect: async () => {
    await rpc('DISCONNECT');
    databases = [];
    say('Logged out of OQM.');
  },
  'search-site-remove': async ({ b }) => {
    await rpc('SEARCH_SITE_REMOVE', { host: b.dataset.site! });
    say(`Removed ${b.dataset.site} from the right-click search websites.`);
  },
  delivery: async ({ key, index, id }) => {
    await rpc('DELIVERY', { key, index, status: field(`delivery-${id}`).value });
    say('Updated.');
  },
  'clear-stock-record': async () => {
    if (
      !confirm(
        'Delete the record of everything this extension added to OQM? Stock already in OQM stays. Importing an old Purchase Inbox export afterwards may add its stock again, as duplicates.',
      )
    )
      return;
    await rpc('CLEAR_STOCK_RECORD');
    say('Record of stock added deleted.');
  },
  'reset-colors': () => {
    resetColors();
    say('Colors reset.');
  },
  export: async () => {
    downloadJson(
      await rpc('EXPORT'),
      `oqm-browser-extension-backup-${new Date().toISOString().slice(0, 10)}.json`,
    );
    say('Backup exported.');
  },
  'export-part': ({ b }) => exportPart(b.dataset.part as BackupPart),
  'clear-purchase-history': async () => {
    if (!confirm('Delete your purchase history? Nothing in OQM changes.')) return;
    await rpc('CLEAR_PURCHASE_HISTORY');
    say('Purchase history deleted.');
  },
  'test-connection': async () => {
    const list = byId('connection-checks');
    list.innerHTML = '<li class="muted">Testing the connection…</li>';
    const checks = await rpc('TEST_CONNECTION');
    const icon = (ok: boolean | null) => (ok ? '✓' : ok === false ? '✗' : '–');
    list.innerHTML = checks
      .map(
        (c) => /* HTML */ `
          <li class="check-${c.ok ? 'ok' : c.ok === false ? 'failed' : 'skipped'}">
            <span aria-hidden="true">${icon(c.ok)}</span>
            <strong>
              ${esc(c.name)}${c.ok ? '' : c.ok === false ? ' failed' : ' not checked'}:
            </strong>
            ${errorHtml(c.detail)}
          </li>
        `,
      )
      .join('');
    const passed = checks.every((c) => c.ok);
    sayInSettings(
      passed
        ? 'Connection works: every step passed.'
        : 'The connection is not working. See the first failed step below.',
      !passed,
    );
  },
};
// Every button[data-action] on the page: see INSTANT_ACTIONS and PERFORMED_ACTIONS.
main.addEventListener('click', (event) => {
  const b = (event.target as Element).closest<HTMLButtonElement>('button[data-action]');
  if (!b) return;
  const action = b.dataset.action!,
    key = b.dataset.key,
    index = Number(b.dataset.index),
    p = key ? state.purchases[key] : undefined;
  const click: Click = { b, action, key, index, p, id: p ? `${orderRef(p)}-${index}` : '' };
  if (Object.hasOwn(INSTANT_ACTIONS, action)) return INSTANT_ACTIONS[action](click);
  void perform(async () => {
    if (Object.hasOwn(PERFORMED_ACTIONS, action)) await PERFORMED_ACTIONS[action](click);
  }, !['edit', 'search', 'test-connection'].includes(action));
});
/** The Connection settings as entered in the form, with the server address `origin`. */
function formSettings(origin: string): Settings {
  const current = state.settings;
  return {
    origin,
    realm: current.realm,
    clientId: current.clientId,
    database: field('database').value.trim(),
    purchaseBlock: field('purchaseBlock').value,
  };
}
// Saves run one after another, so quick changes are all kept, in order.
let saving = Promise.resolve();
/**
 * Saves Connection settings as soon as one changes, so moving to another page never loses them.
 * The page is not redrawn, so it stays where it is.
 */
function saveConnection() {
  if (connectionMode === 'local') return;
  let origin: string;
  try {
    origin = typedOrigin(field('origin'));
  } catch (e) {
    markSettingsField('origin', errorText(e));
    return;
  }
  // Asked for here, while the change still counts as the person's action.
  const permission =
    origin === state.settings.origin
      ? Promise.resolve(true)
      : chrome.permissions.request({ origins: [`${origin}/*`] }).catch(() => false);
  const settings = formSettings(origin);
  const remember = field('remember').checked;
  saving = saving.then(async () => {
    try {
      if (!(await permission)) throw new Error(NO_SERVER_ACCESS);
      const result = await rpc('SAVE_SETTINGS', { settings, remember });
      state.settings = settings;
      if (result.databases.length) databases = result.databases;
      markSettingsField(undefined, '');
      sayInSettings('Saved.');
    } catch (e) {
      showSettingsProblem(errorText(e), (e as { field?: string }).field);
    }
  });
}
main.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  if (form.id === 'settings-form' && connectionMode === 'local') saveConnection();
  else if (form.id === 'settings-form') {
    // Request host permission directly within the user gesture.
    let origin: string;
    try {
      origin = typedOrigin(field('origin'));
    } catch (e) {
      say(errorText(e), true);
      return;
    }
    const permission = chrome.permissions.request({ origins: [`${origin}/*`] });
    void perform(async () => {
      if (!(await permission)) throw new Error(NO_SERVER_ACCESS);
      const current = state.settings;
      const settings = formSettings(origin);
      const sameSession = state.hasCredentials && settings.origin === current.origin;
      const remember = field('remember').checked;
      const result = await rpc(sameSession ? 'SAVE_SETTINGS' : 'SIGN_IN', { settings, remember });
      databases = result.databases;
      say(
        result.database
          ? `Connected as ${result.who}. Database: ${result.database}.`
          : `Signed in as ${result.who}. No default database: the sidebar asks for one on each page.`,
      );
    });
  } else if (form.id === 'manual-form') {
    void perform(async () => {
      const block = document.querySelector<HTMLSelectElement>('#manual-block')?.value;
      const result = await rpc('MANUAL', { confirmed: true, capture: typedReceipt(), block });
      nextPageMessage = result.message;
      location.hash = 'review';
    });
  } else if (form.id === 'search-site-form') {
    void perform(async () => {
      const host = await rpc('SEARCH_SITE_ADD', { host: field('search-site').value });
      say(`Right-click search now shows only on the listed websites, including ${host}.`);
    });
  }
});
/** Saves an on/off preference with `message`, then says which it now is. */
function saveSwitch(
  message: SwitchMessage,
  enabled: boolean,
  on: string,
  off: string,
  redraw = false,
) {
  void perform(async () => {
    await rpc(message, { enabled });
    say(enabled ? on : off);
  }, redraw);
}
const checked = (control: Element) => (control as HTMLInputElement).checked;
main.addEventListener('change', (event) => {
  const select = event.target as HTMLSelectElement;
  // A website in User Preferences' Sidebar list: checked, the sidebar opens there by itself.
  if (select.dataset.sidebarSite) {
    const host = select.dataset.sidebarSite;
    const opens = checked(select);
    void perform(async () => {
      await rpc(opens ? 'SIDEBAR_SITE_UNBLOCK' : 'SIDEBAR_SITE_BLOCK', { host });
      say(
        opens
          ? `The sidebar opens on ${host} by itself again.`
          : `The sidebar won't open on ${host} by itself.`,
      );
    });
    return;
  }
  if (select.id === 'completed-days') {
    const days = Number(select.value);
    void perform(async () => {
      await rpc('SET_COMPLETED_DAYS', { days });
      say(
        days
          ? `Received Orders are deleted ${days} day${days === 1 ? '' : 's'} after they're added to OQM.`
          : 'Received Orders are kept until you delete them.',
      );
    });
    return;
  }
  // New items' checklists: the switch turns the setting on or off and keeps the fields chosen;
  // Select all checks or unchecks every field; each field saves its own.
  const box = select as unknown as HTMLInputElement;
  const list = (box.dataset.checklistSwitch ??
    box.dataset.checklistAll ??
    box.dataset.checklist) as Checklist | undefined;
  if (list) {
    const fieldBoxes = [...main.querySelectorAll<HTMLInputElement>(`[data-checklist="${list}"]`)];
    if (box.dataset.checklistAll) fieldBoxes.forEach((b) => (b.checked = box.checked));
    const change = box.dataset.checklistSwitch
      ? { enabled: box.checked }
      : { fields: Object.fromEntries(fieldBoxes.map((b) => [b.value, b.checked])) };
    void perform(async () => {
      await rpc(CHECKLISTS[list].message, change);
      say('Saved.');
    });
    return;
  }
  if (select.id === 'theme') {
    saveTheme(select.value as Theme);
    // Show the pickers for the mode now on screen.
    return void render().catch((e) => say(errorText(e), true));
  }
  if (select.id === 'text-size') return saveTextSize(select.value as TextSize);
  if (select.name === 'connection-mode') {
    connectionMode = select.value as typeof connectionMode;
    const fields = document.querySelector<HTMLFieldSetElement>('#oqm-fields')!;
    fields.hidden = fields.disabled = connectionMode === 'local';
    byId('local-note').hidden = connectionMode !== 'local';
    byId('settings-actions').innerHTML = settingsActions();
    byId('connection-checks').innerHTML = '';
    return;
  }
  if (select.id === 'database') {
    // Another database has its own storage blocks.
    byId('purchaseBlock').innerHTML = '<option value="">Choose every time</option>';
    void loadPurchaseBlocks();
  }
  // Connection settings and Item management save as soon as they change.
  if (select.closest('#settings-form, #items-form')) return saveConnection();
  if (select.id === 'backup-file') return void importBackup(event.target as HTMLInputElement);
  if (select.id === 'part-file') return void importPart(event.target as HTMLInputElement);
  if (select.id === 'store-file') return void chooseStoreFile(event.target as HTMLInputElement);
  if (select.id === 'import-file') {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    return void perform(async () => {
      const { message } = await rpc('IMPORT_CSV', { text: await file.text() });
      say(message);
    });
  }
  if (select.name === 'auto-open')
    return saveSwitch('SET_AUTO_OPEN', select.value === 'on', 'Auto-open on.', 'Auto-open off.');
  if (select.id === 'search-menu')
    return saveSwitch(
      'SET_SEARCH_MENU',
      checked(select),
      'Right-click search turned on.',
      'Right-click search turned off.',
    );
  if (select.id === 'match-browser-theme') {
    return saveMatchBrowserTheme((event.target as HTMLInputElement).checked);
  }
  if (select.id === 'manual-store') showManualStore();
  else if (select.form?.id === 'manual-form') leaveManualField(event.target as HTMLInputElement);
});
main.addEventListener('input', (event) => {
  const input = event.target as HTMLInputElement;
  if (input.dataset.color) saveColor(input.dataset.color, input.value);
  if (input.id === 'manual-other') showManualStore();
  else if (input.form?.id === 'manual-form') checkManualForm();
  if (input.id === 'inbox-search') {
    inboxQuery = input.value;
    filterInbox();
  }
  if (input.id === 'site-filter') {
    siteFilter = input.value;
    filterSites();
  }
});
// Past orders' drop-down, and each item's, stay open or closed when the page is redrawn.
content.addEventListener(
  'toggle',
  (event) => {
    const details = event.target as HTMLDetailsElement;
    if (details.id === 'purchase-history') historyOpen = details.open;
    else if (details.classList.contains('order-item'))
      if (details.open) openItems.add(details.id);
      else openItems.delete(details.id);
  },
  true,
);
// A link to a setting on another page, such as Purchase history's link to how long it is kept.
main.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-setting]');
  if (link) pendingSetting = link.dataset.setting;
});
// The manual receipt form's lists: + adds an empty entry, ✕ removes one.
main.addEventListener('click', (event) => {
  rowListClick(event);
  // Removing a line can settle a problem in another, such as a repeated attribute.
  if (document.getElementById('manual-form')) checkManualForm();
});
// Registered after the manual receipt form's checks above, so it describes the updated validity.
describeInvalidFields(main);
// Left and right arrow keys move between the settings tabs, as screen readers expect.
settingsDialog.querySelector('[role=tablist]')!.addEventListener('keydown', (event) => {
  const key = (event as KeyboardEvent).key;
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
  const tabs = [...settingsDialog.querySelectorAll<HTMLElement>('[role=tab]')];
  const next =
    tabs.findIndex((t) => t.dataset.tab === settingsTab) + (key === 'ArrowLeft' ? -1 : 1);
  selectTab(tabs[(next + tabs.length) % tabs.length].dataset.tab!, true);
});
window.addEventListener('hashchange', () => {
  say(nextPageMessage);
  nextPageMessage = '';
  // Each Open in full page scrolls to its order, even one shown before.
  shownOrder = undefined;
  // Moving focus to the new page title lets screen readers announce the page change. Only the
  // render that drew the page moves focus, so it never interrupts typing in a newer page.
  void render()
    .then((drawn) => {
      if (!drawn) return;
      // A setting chosen in Search settings is shown instead.
      const setting = pendingSetting;
      pendingSetting = undefined;
      if (setting) void showSetting(setting);
      // An error code's help (#help/CODE) was focused by showHelpTopic instead.
      else if (!settingsDialog.open && !location.hash.includes('/')) byId('title').focus();
    })
    .catch((e) => say(errorText(e), true));
});
byId<HTMLAnchorElement>('send-feedback').href =
  `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('OQM Browser Extension feedback')}`;
/* Clear all extension data: only after "yes" is typed, in any case. */
byId('clear-cancel').addEventListener('click', () => clearDialog.close());
byId('clear-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const error = byId('clear-error');
  if (field('clear-confirm').value.trim().toLowerCase() !== 'yes') {
    // Emptied first, so screen readers announce it again on each wrong try.
    error.textContent = '';
    setTimeout(() => (error.textContent = 'Type yes to clear all extension data.'), 50);
    field('clear-confirm').focus();
    return;
  }
  clearDialog.close();
  void perform(async () => {
    await rpc('CLEAR_ALL');
    // Theme and text size preferences are kept in this page's storage.
    localStorage.clear();
    location.hash = 'review';
    location.reload();
  }, false);
});
// Show keys chosen on the browser's shortcuts page when the person comes back.
window.addEventListener('focus', () => {
  if (!busy && location.hash === '#preferences') void render().catch(() => {});
});
// The inventory sidebar closes when this page opens. Not each time it comes forward: the OQM
// sign-in window hands focus back to it, which closed a sidebar that was signing in. The
// sidebar's own links to this page close it themselves (see openApp in sidebar.ts). Nor when it
// reloads, or loads behind other tabs (as when the browser restores it), which closed sidebars in
// use elsewhere.
const loadedAs = performance.getEntriesByType('navigation')[0] as
  | PerformanceNavigationTiming
  | undefined;
if (document.visibilityState === 'visible' && loadedAs?.type !== 'reload')
  void rpc('APP_OPENED').catch(() => {});
// Each load checks whether more of the inbox's orders were added to OQM since; any that were
// move to Purchase history when the page redraws.
void rpc('CHECK_ORDERS').catch(() => {});
byId('refresh').addEventListener('click', () => {
  void perform(async () => {
    say('');
  });
});
// A single sync writes state several times; coalesce those writes into one re-render.
let renderTimer: ReturnType<typeof setTimeout> | undefined;
chrome.storage.onChanged.addListener((changes) => {
  if (!changes.state) return;
  // Also on the pages that aren't redrawn while something is typed in them.
  showDuplicates((changes.state.newValue as State | undefined)?.purchases ?? {});
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => {
    const editing =
      !!document.activeElement?.matches('input,select,textarea') ||
      !!document.querySelector('.resolve');
    if (!busy && !editing && !['#manual', '#settings'].includes(location.hash))
      void render().catch(() => {});
  }, 200);
});
void render().catch((e) => say(errorText(e), true));
