// The Stores page: the stores this extension reads, and exporting or proposing added store files.
import type { FileStore } from '../adapters/file-store';
import { parseStoreFile } from '../adapters/store-file';
import { checkImport, importedStores, stores } from '../adapters/stores';
import { CONTACT_EMAIL } from '../domain';
import { esc } from './rpc';

/** A store's websites, from its match patterns (https://host/*). */
const websites = (patterns: string[]) =>
  patterns.map((p) => p.replace(/^https:\/\/|\/\*$/g, '')).join(', ');
/** One row of the stores table: the store, its websites, Built-in or Custom, and its buttons. */
function storeRow(name: string, websites: string, type: string, actions = '') {
  return /* HTML */ `
    <tr>
      <th scope="row">${name}</th>
      <td>${websites}</td>
      <td><span class="tag">${type}</span></td>
      <td><div class="actions">${actions}</div></td>
    </tr>
  `;
}
/** The stores this extension reads, built in and added, in one table, and how to add more. */
export function storesPage(saved: string[], pending?: FileStore) {
  const builtIn = stores
    .filter((s) => !importedStores().includes(s))
    .map((s) => storeRow(esc(s.name), esc(websites(s.matchPatterns)), 'Built-in'));
  const added = saved.map((text, i) => {
    let store: FileStore | null = null;
    try {
      store = checkImport(parseStoreFile(text));
    } catch {
      /* Listed as unreadable, so it can still be removed. */
    }
    return storeRow(
      store ? esc(store.name) : 'Unreadable store file',
      store ? esc(store.file.hosts.join(', ')) : 'Remove it and import it again',
      'Custom',
      (store
        ? /* HTML */ `
            <button class="small secondary" data-action="export-store" data-index="${i}">
              Export
            </button>
            <button
              class="small secondary"
              data-action="propose-store"
              data-index="${i}"
              title="Email this store file to the OQM team, to propose adding it to the extension"
            >
              Submit to OQM
            </button>
          `
        : '') +
        `<button class="small secondary" data-action="remove-store" data-index="${i}">Remove</button>`,
    );
  });
  const other = storeRow(
    'Other websites',
    'Any other store',
    'Built-in',
    '<span class="muted">Read from the page’s standard product data</span>',
  );
  return /* HTML */ `
    ${pending
      ? /* HTML */ `
          <section class="card setting-card wide" id="store-confirm">
            <h2>Add ${esc(pending.name)}?</h2>
            <p>
              The extension will read product pages${pending.file.orders ? ' and orders' : ''} on
              ${esc(pending.file.hosts.join(', '))}. Your browser asks you to allow that next.
            </p>
            <div class="actions">
              <button data-action="confirm-store">Add store</button>
              <button class="secondary" data-action="cancel-store">Cancel</button>
            </div>
          </section>
        `
      : ''}
    <section class="card setting-card wide" id="added-stores">
      <h2>Stores</h2>
      <div class="table-scroll">
        <table class="store-table">
          <thead>
            <tr>
              <th scope="col">Store</th>
              <th scope="col">Websites</th>
              <th scope="col">Type</th>
              <th scope="col"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>${[...added, ...builtIn, other].join('')}</tbody>
        </table>
      </div>
      ${added.length
        ? /* HTML */ `
            <div class="actions">
              <button class="secondary" data-action="export-all-stores">Export all custom</button>
              <button
                class="secondary"
                data-action="propose-all-stores"
                title="Email every custom store file to the OQM team"
              >
                Submit all to OQM
              </button>
            </div>
            <small class="muted">
              Submit to OQM opens an email to the OQM team with the store file in it. Nothing is
              sent until you send the email.
            </small>
          `
        : ''}
    </section>
    <section class="card setting-card" id="add-store">
      <h2>Add a Store</h2>
      <p>
        The quickest way: open one of your past orders' details pages on the store, open the
        sidebar, and choose
        <strong>Teach this store</strong>
        . You click the order's number and one of its products, then the name and price on two
        product pages and your cart, and the extension works out the rest.
      </p>
      <p>Or import a store file someone shared, or one you wrote from the template.</p>
      <div class="actions">
        <button class="secondary" data-action="import-store">Import a store file</button>
        <input
          id="store-file"
          type="file"
          accept=".jsonc,.json,application/json,text/plain"
          hidden
        />
      </div>
      <p>
        <a href="store-template.jsonc" download="store-template.jsonc" id="store-template">
          Download the store template
        </a>
        <span class="muted">· every field explained, for writing a store file by hand</span>
      </p>
    </section>
  `;
}
/** The added store files that can be read, for Export all and Submit all to OQM. */
export function readableStoreFiles(saved: string[]) {
  return saved.filter((text) => {
    try {
      checkImport(parseStoreFile(text));
      return true;
    } catch {
      return false;
    }
  });
}
/** Saves one store file, named after its store's website. */
export function downloadStoreFile(text: string) {
  const host = checkImport(parseStoreFile(text)).marketplace;
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${host}.jsonc`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// Longer emails may be cut off by the mail program; the file is then copied to paste in instead.
const MAX_MAIL = 1800;
/**
 * Opens an email to the OQM team with the store files in it, to propose adding them to the
 * extension. Returns whether they were too long for the email and were copied to paste in instead.
 */
export function proposeStoreFiles(texts: string[]): boolean {
  const hosts = texts.map((text) => checkImport(parseStoreFile(text)).marketplace);
  const files = texts.join('\n\n');
  const copy = files.length > MAX_MAIL;
  if (copy) void navigator.clipboard.writeText(files).catch(() => {});
  const body = `Please add ${hosts.join(', ')} to OQM Browser Extension.\n\n${copy ? '(Paste the store file here: it was copied.)' : files}\n`;
  location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`OQM Browser Extension store: ${hosts.join(', ')}`)}&body=${encodeURIComponent(body)}`;
  return copy;
}
