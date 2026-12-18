// Add Receipt by Hand (app.html#manual): the form, its checks as the person types, and reading the
// order out of it. Its lists and their buttons are shared with the sidebar (item-forms.ts).
import { normalizeGtin, siteProduct } from '../adapters/page-utils';
import type { Store } from '../adapters/site-adapter';
import {
  importedStores,
  siteFor,
  storeFromText,
  stores,
  typedId,
  withArticle,
} from '../adapters/stores';
import {
  CONTACT_EMAIL,
  plainCode,
  type Capture,
  type IdentifierType,
  type Product,
} from '../domain';
import { productIdentifiers } from '../recognition/details';
import { listsChoice, rowList } from './item-forms';
import { codeProblem, typedCode } from '../adapters/id-types';
import { typedPrice } from '../oqm/purchase';
import { webStoreFor } from '../recognition/web-store';
import { byId, describeField, esc } from './rpc';

/** The Store drop-down's choice for a store that isn't listed. */
const OTHER_STORE = 'other';
const NO_STORE = 'Enter the store’s name, or a link to its public website.';
const input = (id: string) => byId<HTMLInputElement>(id);
const form = () => byId<HTMLFormElement>('manual-form');
const rows = () => [...form().querySelectorAll<HTMLElement>('.receipt-row')];

/** The chosen store, or undefined until another store's name or link is typed. */
const chosenStore = (): Store | undefined =>
  input('manual-store').value === OTHER_STORE
    ? storeFromText(input('manual-other').value)
    : siteFor(input('manual-store').value);
const isListed = (site: Store) => stores.includes(site);
/** Built-in stores' links are made from the product ID, so only other stores ask for one. */
const asksForLink = (site?: Store) => !site || !isListed(site) || importedStores().includes(site);
/** Which ID is meant: a listed store's own name for it, e.g. "Amazon ASIN". */
const idLabel = (site?: Store) =>
  site && isListed(site)
    ? `${site.name} ${site.productIdLabel}`
    : 'Product ID, SKU or model number';

/** One product's fields, filled in from an incomplete receipt's product when there is one. */
function productRow(i: number, site?: Store, p?: Product): string {
  const details = p?.details;
  return /* HTML */ `
    <div class="receipt-row">
      <!-- Each box has its own div, so its error message stays under it. -->
      <div class="form-grid">
        <div>
          <label>
            Product name
            <input name="name-${i}" required maxlength="500" value="${esc(p?.title)}" />
          </label>
        </div>
        <div>
          <label>
            <span data-id-label>${esc(idLabel(site))}</span>
            <input
              name="productId-${i}"
              data-product-id
              required
              maxlength="100"
              placeholder="${esc(site?.examples.productId)}"
              value="${esc(p?.productId)}"
            />
          </label>
          <small class="id-check" data-id-check role="status"></small>
        </div>
        <div>
          <label>
            Packages purchased
            <input
              name="qty-${i}"
              type="number"
              min="1"
              max="1000000"
              step="1"
              required
              value="${p?.quantity ?? ''}"
            />
          </label>
        </div>
        <div>
          <label>
            Price
            <input
              name="price-${i}"
              maxlength="50"
              placeholder="$9.99"
              value="${esc(typedPrice(p?.priceText ?? '') ?? p?.priceText)}"
            />
          </label>
        </div>
        <div>
          <label>
            Variant
            <input
              name="variant-${i}"
              maxlength="200"
              placeholder="Size, color…"
              value="${esc(p?.variant)}"
            />
          </label>
        </div>
        <div data-link-field ${asksForLink(site) ? '' : 'hidden'}>
          <label>
            Link
            <input
              name="link-${i}"
              type="url"
              maxlength="2000"
              placeholder="https://"
              value="${esc(p?.url)}"
            />
          </label>
        </div>
      </div>
      <details class="other-info">
        <summary>Other Information</summary>
        ${rowList(
          'identifiers',
          'Other identifiers',
          (details?.identifiers ?? []).filter((id) => id.value !== p?.productId),
          'UPC, model number and so on. Choose which kind each one is, so OQM can match this product to its item.',
        )}
        <label>
          Description
          <textarea name="description-${i}" rows="3" maxlength="4000">
${esc(details?.description)}</textarea
          >
        </label>
        ${rowList('keywords', 'Keywords', details?.keywords ?? [])}
        ${rowList('attributes', 'Attributes', Object.entries(details?.specs ?? {}))}
      </details>
      <div class="actions">
        <button type="button" class="link-button" data-action="remove-row">Remove product</button>
      </div>
    </div>
  `;
}

/**
 * The page, starting from `draft`: a receipt whose page was read without all it needs. With
 * `chooseBlock` (no default storage block), the receipt's storage block is chosen on the form.
 */
export function manualPage(draft: Capture | undefined, chooseBlock: boolean): string {
  const site = stores.find((s) => s.id === draft?.source) ?? stores[0];
  const products = draft?.products.length ? draft.products : [undefined];
  return /* HTML */ `
    <section class="card">
      <form id="manual-form">
        <label>
          Store
          <select id="manual-store">
            ${stores
              .map(
                (a) =>
                  `<option value="${esc(a.id)}" ${a === site ? 'selected' : ''}>${esc(a.name)}</option>`,
              )
              .join('')}
            <option value="${OTHER_STORE}">Another store…</option>
          </select>
        </label>
        <label id="manual-other-field" hidden>
          Store name or link
          <input
            id="manual-other"
            maxlength="2000"
            placeholder="Corner Hardware, or https://www.adafruit.com"
          />
        </label>
        <label>
          Order number
          <input
            id="manual-order"
            required
            maxlength="60"
            placeholder="${esc(site.examples.orderId)}"
            value="${esc(draft?.orderId)}"
          />
          <small>With or without its dashes.</small>
        </label>
        <div id="manual-rows">${products.map((p, i) => productRow(i, site, p)).join('')}</div>
        <button type="button" class="secondary" data-action="add-row">+ Add product</button>
        ${chooseBlock
          ? /* HTML */ `
              <label>
                Storage block
                <select id="manual-block" required>
                  <option value="">Choose a storage block</option>
                </select>
              </label>
            `
          : ''}
        <p class="muted">
          Each product is added to its OQM item, or a new one, and its stock goes in
          ${chooseBlock ? 'the storage block chosen above' : 'the default storage block'}.
        </p>
        <div class="actions form-actions">
          <button type="submit">Add to OQM</button>
        </div>
      </form>
    </section>
  `;
}

// Each row's field names get their own number, which stays the same when another row is removed.
let rowCount = 0;
export function addManualRow() {
  rowCount = Math.max(rowCount, rows().length);
  byId('manual-rows').insertAdjacentHTML('beforeend', productRow(rowCount++, chosenStore()));
}
/** Takes a product off the receipt. The last one stays, emptied, since a receipt needs one. */
export function removeManualRow(button: HTMLElement) {
  const row = button.closest<HTMLElement>('.receipt-row')!;
  if (rows().length === 1) {
    addManualRow();
    rows()[1].querySelector<HTMLElement>('input')!.focus();
  } else {
    // Focus moves to + Add product, so keyboard users don't lose their place.
    form().querySelector<HTMLElement>('[data-action="add-row"]')!.focus();
  }
  row.remove();
  checkManualForm();
}

/** The error for a product ID in the wrong format, with an example like the order number's. */
const wrongId = (site: Store) =>
  isListed(site)
    ? `Enter ${withArticle(idLabel(site))}, for example ${site.examples.productId}.`
    : `Use only letters, numbers, dashes and underscores, for example ${site.examples.productId}.`;
/**
 * What is known about a typed product ID, as HTML. Only its format can be checked here, so a
 * right-looking one gets a link to see which product it is.
 */
function idCheck(site: Store, typed: string, id: string, valid: boolean): string {
  if (!typed.trim()) return '';
  if (!valid) {
    // Hidden once Add to OQM shows the same error in red above it (see styles.css).
    const error = `<span class="id-error">${esc(wrongId(site))}</span>`;
    if (!isListed(site)) return error;
    const subject = encodeURIComponent(`OQM Browser Extension: ${idLabel(site)} format`);
    const body = encodeURIComponent(`This ${idLabel(site)} wasn't accepted: ${typed.trim()}\n`);
    return `${error} If the product ID format doesn’t match up with what we have on file, <a href="mailto:${CONTACT_EMAIL}?subject=${subject}&amp;body=${body}">let us know</a>.`;
  }
  if (asksForLink(site)) return '';
  const link = `<a href="${esc(site.productUrl(id))}" target="_blank" rel="noreferrer">See the product on ${esc(site.name)}</a>`;
  // UPCs have 12 digits, and some stores' own IDs can too.
  return id.length === 12 && normalizeGtin(id)
    ? `This could be a UPC instead, which goes under Other Information. ${link} to check.`
    : `✓ Looks like ${esc(withArticle(idLabel(site)))}. ${link} to check it’s the right one.`;
}

/** Sets what is wrong with a box ('' for nothing), and updates its message if it shows one. */
function setProblem(box: HTMLInputElement, problem: string) {
  box.setCustomValidity(problem);
  if (box.hasAttribute('aria-invalid')) describeField(box);
}
const tooLong = (text: string, max: number) =>
  text.trim().length > max ? `Use at most ${max} characters.` : '';
/** What is wrong with a product's typed link, or '' when it is right or empty. */
function linkProblem(site: Store | undefined, typed: string): string {
  if (!typed.trim()) return '';
  const url = URL.canParse(typed.trim()) ? new URL(typed.trim()) : undefined;
  if (url?.protocol !== 'https:' || !webStoreFor(url))
    return 'Enter the full link to a public page, starting with https://.';
  return site?.matchPatterns.length && !site.matches(url)
    ? `This link isn't on ${site.name}'s website.`
    : '';
}
/** Checks one product's price, name, link and lists, so nothing typed is dropped or cut later. */
function checkDetails(row: HTMLElement, site?: Store) {
  const box = (name: string, within: Element = row) =>
    within.querySelector<HTMLInputElement>(`[name^="${name}"]`)!;
  const name = box('name-');
  setProblem(
    name,
    name.value && !/[\p{L}\p{N}]/u.test(name.value) ? 'Enter the product’s name.' : '',
  );
  const price = box('price-');
  setProblem(
    price,
    !price.value.trim() || typedPrice(price.value)
      ? ''
      : 'Enter the price of one as a number, for example $9.99. $, £, € and ¥ are read.',
  );
  const link = box('link-');
  // A box that isn't shown must not stop the form.
  link.disabled = !asksForLink(site);
  setProblem(link, linkProblem(site, link.value));

  for (const entry of row.querySelectorAll('.identifiers-row')) {
    const type = box('identifierType', entry).value as IdentifierType;
    const label = box('identifierLabel', entry);
    const value = box('identifierValue', entry);
    const code = value.value.trim();
    setProblem(
      label,
      code && type === 'GENERIC' && !label.value.trim()
        ? 'Say which code this is, for example Model number.'
        : tooLong(label.value, 40),
    );
    setProblem(
      value,
      code
        ? codeProblem({ type, value: code }) || tooLong(code, 60)
        : label.value.trim()
          ? 'Enter the code, or remove this line.'
          : '',
    );
  }
  for (const keyword of row.querySelectorAll<HTMLInputElement>('[name="keywords"]'))
    setProblem(keyword, tooLong(keyword.value, 60));
  const names = new Set<string>();
  for (const entry of row.querySelectorAll('.attributes-row')) {
    const name = box('attributeName', entry);
    const value = box('attributeValue', entry);
    const typed = name.value.trim().toLowerCase();
    setProblem(
      name,
      !typed && value.value.trim()
        ? 'Name this attribute, for example Color.'
        : names.has(typed)
          ? 'This attribute is already listed above.'
          : tooLong(name.value, 60),
    );
    setProblem(
      value,
      typed && !value.value.trim()
        ? 'Enter a value, or remove this line.'
        : tooLong(value.value, 250),
    );
    if (typed) names.add(typed);
  }
}
/** Once a box is left: shows what is wrong with it, or writes a price the way it will be saved. */
export function leaveManualField(box: HTMLInputElement) {
  checkManualForm();
  if (box.name.startsWith('price-')) box.value = typedPrice(box.value) ?? box.value;
  // Shows the message under the box, without moving the person back to it.
  if (box.value.trim()) box.checkValidity();
}

/** Checks everything typed, as it will be saved. */
export function checkManualForm() {
  const site = chosenStore();
  const other = input('manual-other');
  setProblem(other, site || !other.value.trim() ? '' : NO_STORE);
  const order = input('manual-order');
  const { orderId: orderExample, productId: idExample } = site?.examples ?? {};
  setProblem(
    order,
    !site ||
      !order.value.trim() ||
      site.orderIdPattern.test(typedId(order.value, site.orderIdPattern, orderExample))
      ? ''
      : `Enter ${withArticle(site.name)} order number, for example ${orderExample}.`,
  );
  const seen = new Set<string>();
  for (const row of rows()) {
    checkDetails(row, site);
    const box = row.querySelector<HTMLInputElement>('[data-product-id]')!;
    const id = site ? typedId(box.value, site.productIdPattern, idExample) : '';
    const valid = !site || !box.value.trim() || site.productIdPattern.test(id);
    const repeated = !!id && seen.has(plainCode(id));
    if (id) seen.add(plainCode(id));
    setProblem(
      box,
      !valid
        ? wrongId(site)
        : repeated
          ? 'This product is already listed above. Put the total in its Packages purchased.'
          : '',
    );
    const note = site ? idCheck(site, box.value, id, valid) : '';
    const check = row.querySelector('[data-id-check]')!;
    // Rewritten only when it changes, so screen readers don't repeat it.
    if (check.getAttribute('data-id-check') === note) continue;
    check.setAttribute('data-id-check', note);
    check.innerHTML = note;
  }
}

/** Shows the chosen store's own names and examples for its order number and product IDs. */
export function showManualStore() {
  const site = chosenStore();
  const other = input('manual-store').value === OTHER_STORE;
  byId('manual-other-field').hidden = !other;
  input('manual-other').required = other;
  input('manual-order').placeholder = site?.examples.orderId ?? '';
  for (const row of rows()) {
    row.querySelector('[data-id-label]')!.textContent = idLabel(site);
    row.querySelector<HTMLInputElement>('[data-product-id]')!.placeholder =
      site?.examples.productId ?? '';
    row.querySelector<HTMLElement>('[data-link-field]')!.hidden = !asksForLink(site);
  }
  checkManualForm();
}

function typedProduct(row: HTMLElement, site: Store): Product {
  const value = (name: string) =>
    row.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name^="${name}-"]`)!.value.trim();
  const link = asksForLink(site) ? value('link') : '';
  const product = siteProduct(
    site,
    typedId(value('productId'), site.productIdPattern, site.examples.productId),
    value('name'),
    {
      url: link || undefined,
      quantity: Number(value('qty')),
      priceText: typedPrice(value('price')),
      variant: value('variant') || undefined,
    },
  );
  const { identifiers, keywords, attributes } = listsChoice(row);
  const description = value('description');
  // Left out when nothing was typed, so the product gets its usual codes and keywords.
  if (identifiers.length || keywords.length || Object.keys(attributes).length || description)
    product.details = {
      identifiers: [
        ...productIdentifiers(product),
        ...identifiers.map((id) => ({ ...id, value: typedCode(id.type, id.value) })),
      ],
      keywords,
      specs: attributes,
      description,
    };
  return product;
}

/** The order typed into the form. */
export function typedReceipt(): Capture {
  const site = chosenStore();
  if (!site) throw new Error(NO_STORE);
  const orderId = typedId(input('manual-order').value, site.orderIdPattern, site.examples.orderId);
  return {
    source: site.id,
    kind: 'order-detail',
    orderId,
    sourceUrl: site.orderUrl(orderId),
    products: rows().map((row) => typedProduct(row, site)),
    warnings: [],
  };
}
