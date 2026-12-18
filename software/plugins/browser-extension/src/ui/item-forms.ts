// The sidebar's stock and new item forms: their HTML, and reading what was chosen in them.
import { siteFor } from '../adapters/stores';
import { suggestedItemName } from '../recognition/clean-name';
import {
  fillsFromPage,
  IDENTIFIER_TYPES,
  STORAGE_TYPE_HELP,
  STORAGE_TYPES,
  type Identifier,
  type NewItemField,
  type Product,
  type State,
  type StorageType,
} from '../domain';
import type { ItemFields } from '../oqm/sync';
import { productIdentifiers } from '../recognition/details';
import { esc } from './rpc';
import { databaseChoices, TYPE_NAMES, type Database } from './choices';

/** A database's storage blocks, and the one chosen to start with. */
export type StorageBlocks = { blocks: { id: string; label: string }[]; preselect: string };
/** How many packages to add and where; a cart's quantity is filled in. */
export function stockFields(product: Product, { blocks, preselect }: StorageBlocks) {
  const options = blocks
    .map(
      (b) =>
        `<option value="${esc(b.id)}" ${b.id === preselect ? 'selected' : ''}>${esc(b.label)}</option>`,
    )
    .join('');
  const quantity = product.quantity ?? 1;
  return /* HTML */ `
    <fieldset class="purchase">
      <legend>This purchase</legend>
      <label>
        Name
        <input name="purchaseName" maxlength="500" value="${esc(product.title)}" />
      </label>
      <label>
        Quantity to add to stock
        <input
          name="quantity"
          type="number"
          min="0"
          max="1000000"
          step="1"
          value="${quantity}"
          required
        />
      </label>
      <label>
        Storage block
        <select name="block" ${quantity ? 'required' : ''}>
          <option value="">
            ${options ? 'Choose a storage block' : 'No storage blocks found in OQM'}
          </option>
          ${options}
        </select>
      </label>
      <label>
        Price
        <input name="priceText" maxlength="50" value="${esc(product.priceText ?? '')}" />
      </label>
      <label>
        Store
        <input name="store" maxlength="100" value="${esc(siteFor(product.source).name)}" />
      </label>
      <label>
        Link
        <input name="link" type="url" maxlength="2000" value="${esc(product.url)}" />
      </label>
      <small class="muted">
        Saved with the new stock. Bulk items, and purchases of 0, keep them in the item's
        description.
      </small>
    </fieldset>
  `;
}
/**
 * The stock form for an item already in OQM: what will be added, in a line, with the fields to
 * change it behind Edit. Without a storage block to start from, the fields start open.
 */
export function lockedStockFields(product: Product, blocks: StorageBlocks) {
  const block = blocks.blocks.find((b) => b.id === blocks.preselect);
  return /* HTML */ `
    <p class="stock-summary">
      Adds
      <strong>${product.quantity ?? 1}</strong>
      to
      <strong>${block ? esc(block.label) : 'a storage block you choose'}</strong>
      ${product.priceText ? ` · ${esc(product.priceText)}` : ''}
    </p>
    <details class="stock-edit" ${block ? '' : 'open'}>
      <summary>Edit quantity, storage block and purchase details</summary>
      ${stockFields(product, blocks)}
    </details>
  `;
}
export const field = (form: HTMLFormElement, name: string) =>
  form.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value.trim() ?? '';
export function stockChoice(form: HTMLFormElement) {
  return {
    quantity: Number(field(form, 'quantity')),
    blockId: field(form, 'block'),
  };
}
/** The purchase's price, store and page, from a form's This purchase fields. */
export const purchaseChoice = (form: HTMLFormElement) => ({
  name: field(form, 'purchaseName'),
  priceText: field(form, 'priceText'),
  store: field(form, 'store'),
  link: field(form, 'link'),
});
/** Every value in a form's boxes named `name`, without the blank ones. */
const values = (form: Element, name: string) =>
  [...form.querySelectorAll<HTMLInputElement>(`[name="${name}"]`)]
    .map((input) => input.value.trim())
    .filter(Boolean);
/** The identifiers, attributes and keywords typed into the lists (see rowList) inside `form`. */
export function listsChoice(form: Element) {
  // Each attribute row has a name box and a value box.
  const attributes = [...form.querySelectorAll<HTMLElement>('[data-rows="attributes"] .row')].map(
    (row) => [
      row.querySelector<HTMLInputElement>('[name="attributeName"]')!.value.trim(),
      row.querySelector<HTMLInputElement>('[name="attributeValue"]')!.value.trim(),
    ],
  );
  // Each identifier row has its type, its name (such as ASIN) and the code itself.
  const part = (row: Element, name: string) =>
    row.querySelector<HTMLInputElement>(`[name="${name}"]`)!.value.trim();
  const identifiers = [...form.querySelectorAll('[data-rows="identifiers"] .row')]
    .map((row) => ({
      type: part(row, 'identifierType') as Identifier['type'],
      label: part(row, 'identifierLabel'),
      value: part(row, 'identifierValue'),
    }))
    .filter((id) => id.value);
  return {
    identifiers,
    keywords: values(form, 'keywords'),
    attributes: Object.fromEntries(attributes.filter(([name, value]) => name && value)) as Record<
      string,
      string
    >,
  };
}
/** The OQM fields chosen in the Add a new catalog item form. */
export function itemFieldsChoice(form: HTMLFormElement): ItemFields {
  const number = (name: string) => (field(form, name) ? Number(field(form, name)) : undefined);
  return {
    ...listsChoice(form),
    storageType: field(form, 'storageType') as StorageType,
    unit: field(form, 'unit'),
    description: form.querySelector<HTMLTextAreaElement>('[name="description"]')!.value,
    categories: [...form.querySelector<HTMLSelectElement>('[name="categories"]')!.selectedOptions]
      .map((o) => o.value)
      .filter(Boolean),
    links: values(form, 'links'),
    expiryWarningDays: number('expiryWarningDays'),
    lowStockThreshold: number('lowStockThreshold'),
    defaultPrice: field(form, 'defaultPrice'),
    defaultLabelFormat: field(form, 'defaultLabelFormat'),
  };
}
const typeOptions = (Object.keys(STORAGE_TYPES) as StorageType[])
  .map(
    (type) =>
      `<option value="${type}" title="${esc(typeTooltip(type))}">${esc(STORAGE_TYPES[type])}</option>`,
  )
  .join('');
// The new item form's lists: one box per entry (two for an attribute, three for an identifier),
// with + to add another.
export type RowList = 'links' | 'keywords' | 'attributes' | 'identifiers';
type RowValue = string | [string, string] | Identifier;
const ROW_NAMES: Record<RowList, string> = {
  links: 'link',
  keywords: 'keyword',
  attributes: 'attribute',
  identifiers: 'identifier',
};
/** An identifier's boxes: its type, its name (such as ASIN) and the code. */
function identifierBoxes(id: Partial<Identifier>) {
  return /* HTML */ `
    <select name="identifierType" aria-label="Identifier type">
      ${IDENTIFIER_TYPES.map(
        (t) =>
          `<option value="${t}" ${t === (id.type ?? 'GENERIC') ? 'selected' : ''}>${TYPE_NAMES[t]}</option>`,
      ).join('')}
    </select>
    <input
      name="identifierLabel"
      maxlength="40"
      placeholder="Name, e.g. ASIN"
      aria-label="Identifier name"
      value="${esc(id.label)}"
    />
    <input
      name="identifierValue"
      maxlength="60"
      placeholder="Code"
      aria-label="Identifier code"
      value="${esc(id.value)}"
    />
  `;
}
/** One entry of a list: its box (or name and value boxes), and ✕ to remove it. */
export function rowHtml(list: RowList, value: RowValue = '') {
  const pair = Array.isArray(value) ? value : [];
  const boxes =
    list === 'identifiers'
      ? identifierBoxes(typeof value === 'object' && !Array.isArray(value) ? value : {})
      : list === 'attributes'
        ? /* HTML */ `
            <input
              name="attributeName"
              maxlength="200"
              placeholder="Name"
              aria-label="Attribute name"
              value="${esc(pair[0] ?? '')}"
            />
            <input
              name="attributeValue"
              maxlength="1000"
              placeholder="Value"
              aria-label="Attribute value"
              value="${esc(pair[1] ?? '')}"
            />
          `
        : /* HTML */ `
            <input
              name="${list}"
              ${list === 'links' ? 'type="url" maxlength="2000"' : 'maxlength="200"'}
              aria-label="${ROW_NAMES[list]}"
              value="${esc(typeof value === 'string' ? value : '')}"
            />
          `;
  return /* HTML */ `
    <div class="row ${list}-row">
      ${boxes}
      <button
        type="button"
        class="icon-edit remove-x"
        data-remove-row
        aria-label="Remove this ${ROW_NAMES[list]}"
        title="Remove"
      >
        ✕
      </button>
    </div>
  `;
}
/** "an" before a vowel (an attribute, an identifier), otherwise "a". */
const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');
/**
 * A list's entries, starting with `entries` (or one empty box), and its + button. `note` says
 * what the list is for, under its name.
 */
export function rowList(list: RowList, label: string, entries: RowValue[], note = '') {
  return /* HTML */ `
    <fieldset class="rows-field">
      <legend>${esc(label)}</legend>
      ${note ? `<small class="muted">${esc(note)}</small>` : ''}
      <div data-rows="${list}">
        ${(entries.length ? entries : ['']).map((entry) => rowHtml(list, entry)).join('')}
      </div>
      <button
        type="button"
        class="icon-edit add-row"
        data-add-row="${list}"
        aria-label="Add ${article(ROW_NAMES[list])} ${ROW_NAMES[list]}"
        title="Add another"
      >
        + Add ${article(ROW_NAMES[list])} ${ROW_NAMES[list]}
      </button>
    </fieldset>
  `;
}
/** A click on a list's buttons: + adds an empty entry and focuses it; ✕ removes one. */
export function rowListClick(event: Event) {
  const target = event.target as Element;
  const add = target.closest<HTMLButtonElement>('[data-add-row]');
  if (add) {
    const list = add.dataset.addRow as RowList;
    const rows = add.closest('fieldset')!.querySelector<HTMLElement>('[data-rows]')!;
    rows.insertAdjacentHTML('beforeend', rowHtml(list));
    rows.lastElementChild!.querySelector<HTMLElement>('input, select')!.focus();
  }
  const remove = target.closest<HTMLButtonElement>('[data-remove-row]');
  if (remove) {
    const row = remove.closest('.row')!;
    // Focus moves to the + button, so keyboard users don't lose their place.
    row.closest('fieldset')!.querySelector<HTMLElement>('[data-add-row]')!.focus();
    row.remove();
  }
}
/** A storage type's tooltip: what it is for, and that it is chosen once. */
export function typeTooltip(type: StorageType) {
  return `${STORAGE_TYPES[type]}: ${STORAGE_TYPE_HELP[type]} The storage type can't be changed after the item is created.`;
}
/**
 * The Add a new catalog item form. Its database comes first, then this purchase (see
 * stockFields), then the item itself. The item's name, unit, default price and links are always
 * shown; its other OQM fields are under Other Information. Both keep the order OQM's own Item Add
 * form shows them in. What is filled in
 * from the product page follows the New items preference (fillsFromPage).
 */
export function newItemForm(
  product: Product,
  blocks: StorageBlocks,
  databases: Database[],
  state: State | undefined,
) {
  const d = product.details;
  const fills = (field: NewItemField) => fillsFromPage(state ?? {}, field);
  const attributes: Record<string, string> = fills('attributes') ? { ...d?.specs } : {};
  if (
    fills('attributes') &&
    product.variant &&
    !Object.values(attributes).includes(product.variant)
  )
    attributes.Variant = product.variant;
  const description = fills('description') ? (d?.description ?? '') : '';
  const links = fills('links') ? [product.url] : [];
  const keywords = fills('keywords') ? (d?.keywords ?? []) : [];
  const price = fills('defaultPrice') ? (product.priceText ?? '') : '';
  const ids = productIdentifiers(product);
  const database = state?.settings.database ?? '';
  // Says what was filled in from the page, so it is seen without opening Other Information.
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const filled = [
    description && 'description',
    fills('image') && product.imageUrl && 'picture',
    keywords.length && count(keywords.length, 'keyword'),
    Object.keys(attributes).length && count(Object.keys(attributes).length, 'attribute'),
  ].filter(Boolean);
  return /* HTML */ `
    <form id="create-form" class="card">
      <h3>Add to OQM as a new item</h3>
      <label>
        Database
        <select name="database" required>
          ${databaseChoices(databases, database, 'Choose a database')}
        </select>
      </label>
      ${stockFields(product, blocks)}
      <fieldset class="item-info">
        <legend>The OQM item</legend>
        <label>
          Item name
          <input
            id="new-name"
            maxlength="500"
            required
            value="${fills('name') ? esc(suggestedItemName(product.title)) : ''}"
          />
        </label>
        <label data-amount-only>
          Unit
          <select name="unit">
            <option value="units">units</option>
          </select>
        </label>
        <label>
          Default price
          <input name="defaultPrice" maxlength="50" value="${esc(price)}" />
          <small class="muted">Counted for all stored items that don't have their own price.</small>
        </label>
        ${rowList('links', 'Links', links)}
        ${rowList(
          'identifiers',
          'Identifiers',
          ids,
          ids.length
            ? 'Found on this page. OQM matches this product to the item by these codes.'
            : 'None found on this page. Add the product’s UPC, model number or other code, so OQM can match it next time.',
        )}
        <details class="other-info">
          <summary>
            Other Information
            ${filled.length
              ? `<span class="muted">· from this page: ${esc(filled.join(', '))}</span>`
              : ''}
          </summary>
          <label>
            Storage type
            <select name="storageType" title="${esc(typeTooltip('BULK'))}">
              ${typeOptions}
            </select>
          </label>
          <label>
            Description
            <textarea name="description" rows="3" maxlength="10000">${esc(description)}</textarea>
          </label>
          <label>
            Categories
            <select name="categories" multiple size="3">
              <option value="" disabled>Loading categories…</option>
            </select>
          </label>
          <label>
            Expiry warning threshold (days)
            <input name="expiryWarningDays" type="number" min="0" max="36500" step="1" value="0" />
            <small class="muted">
              How long before an expiration date to warn. 0 for no warning.
            </small>
          </label>
          <label data-amount-only>
            Total low stock threshold
            <input name="lowStockThreshold" type="number" min="0" step="any" />
            <small class="muted">Marked low on stock below this amount. Blank for none.</small>
          </label>
          <label>
            Default stored label format
            <input name="defaultLabelFormat" maxlength="500" />
          </label>
          <label class="check">
            <input name="saveImage" type="checkbox" ${fills('image') ? 'checked' : ''} />
            Save the product's picture as the item's image
          </label>
          ${rowList('keywords', 'Keywords', keywords)}
          ${rowList('attributes', 'Attributes', Object.entries(attributes))}
          <small class="muted">ID generators and files can be added in OQM afterwards.</small>
        </details>
      </fieldset>
      <button>Add to OQM</button>
    </form>
  `;
}
