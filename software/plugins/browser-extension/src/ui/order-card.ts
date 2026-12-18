import { siteFor, stores } from '../adapters/stores';
import {
  duplicateGroup,
  duplicates,
  isClosed,
  isReceived,
  type Line,
  type Purchase,
} from '../domain';
import { LINE_FIELDS, lineFieldText, type LineField } from '../receipts';
import { orderNote, purchaseLine } from '../oqm/purchase';
import { webStoreFromSource } from '../recognition/web-store';
import type { StorageBlocks } from './item-forms';
import { errorHtml, esc } from './rpc';

/** Dismiss order's question, on the main page and in the sidebar. */
export const DISMISS_ORDER =
  'Dismiss this order? Any of its stock already added to OQM is taken back out. The OQM items themselves are kept.';

/** The banner's words on every page, or nothing when no order number is repeated. */
export function duplicateBanner(purchases: Record<string, Purchase>): string {
  const count = duplicates(purchases).length;
  if (!count) return '';
  return count === 1
    ? 'An order has the same number as another order.'
    : `${count} orders have the same number as another order.`;
}
/** What a page element's id calls an order: two orders can have the same number. */
export const orderRef = (p: Purchase) => [p.orderId, p.key.split('#')[1]].filter(Boolean).join('~');

/** Purchase keys start with the store id, e.g. "amazon:amazon.com:123-…". */
function storeName(purchase: Purchase): string {
  const source = purchase.key.split(':')[0];
  return (stores.find((s) => s.id === source) ?? webStoreFromSource(source))?.name ?? source;
}

const deliveryLabels: Record<NonNullable<Line['deliveryStatus']>, string> = {
  incoming: 'Incoming',
  received: 'Received',
  cancelled: 'Cancelled (removes the added stock)',
};

/** Tooltips explaining each order status pill. */
const orderStatusHelp: Record<Purchase['status'], string> = {
  review: 'Needs your review before it can be imported',
  queued: 'Approved and waiting to be written to OQM',
  syncing: 'Being written to OQM now',
  done: 'Recorded in OQM and added to stock',
  error: 'Could not be written to OQM. See the message below.',
  ignored: 'Dismissed. Nothing more will be imported.',
};

/** Tooltips explaining each product line status pill. */
const lineStatusHelp: Record<string, string> = {
  Skipped: 'Left out of the import',
  'Check stock': 'A stock change may or may not have reached OQM',
  Recorded: 'Recorded in OQM and added to stock',
  Linked: 'Linked to an existing OQM item',
  'New item': 'A new OQM item will be created when you approve the order',
  'Not matched': 'Add to OQM links it to the OQM item with the same codes, or creates a new item',
};

function lineStatus(line: Line): string {
  if (line.stockUncertain) return 'Check stock';
  if (line.excluded) return 'Skipped';
  if (line.phase === 'done') return 'Recorded';
  if (line.mapping) return 'Linked';
  if (line.choice === 'new') return 'New item';
  return 'Not matched';
}

function matchSummary(line: Line): string {
  const quantity = line.product.quantity ?? '?';
  if (line.mapping)
    return /* HTML */ `
      <p>
        Linked to
        <strong>${esc(line.mapping.itemName)}</strong>
        · adds ${quantity}
      </p>
    `;
  if (line.choice === 'new')
    return /* HTML */ `
      <p>
        Will create
        <strong>${esc(line.newName)}</strong>
        · adds ${quantity}
      </p>
    `;
  return '';
}

/** Whether Review can still change a line: its stock isn't in OQM, nor possibly in it. */
const editable = (purchase: Purchase, line: Line) =>
  !isClosed(purchase) && line.phase !== 'done' && !line.stockUncertain;

/**
 * Everything the line sends to OQM, read-only. An existing OQM item gets only the codes, keywords
 * and attributes it lacks, and the description and price if it has none; a new item gets them all.
 */
function itemFields(purchase: Purchase, line: Line): string {
  const { product } = line;
  const shown = (field: LineField) => {
    const text = lineFieldText(line, field);
    if (text) return esc(text);
    // With no keywords of its own, a new item is given the store's name.
    if (field === 'keywords') return esc(siteFor(product.source).name);
    return '<span class="muted">None</span>';
  };
  const name = line.mapping
    ? `${esc(line.mapping.itemName)} <span class="muted">(existing OQM item)</span>`
    : `${shown('name')} <span class="muted">(new Amount List item, unless an OQM item has the same codes)</span>`;
  const rows = [
    `<dt>OQM item</dt><dd>${name}</dd>`,
    `<dt>Database</dt><dd>${esc(purchase.target.database) || '<span class="muted">Default</span>'}</dd>`,
    '<dt>Storage block</dt><dd>The default storage block, or else the one chosen for this order</dd>',
    `<dt>Order tag</dt><dd>${esc(purchase.orderId)}</dd>`,
    ...Object.entries(LINE_FIELDS)
      .filter(([field]) => field !== 'name')
      .map(
        ([field, label]) =>
          `<dt>${label}</dt><dd class="field-text">${shown(field as LineField)}</dd>`,
      ),
    // Once added, the real line, with its date, is in OQM.
    line.phase === 'done' || !product.quantity
      ? ''
      : `<dt>Added to description</dt><dd class="field-text">${esc(purchaseLine(orderNote(purchase.orderId, product), product.quantity, 'units', undefined, line.mapping?.itemName ?? line.newName ?? product.title))}</dd>`,
    product.url
      ? `<dt>Link</dt><dd><a href="${esc(product.url)}" target="_blank" rel="noreferrer">${esc(siteFor(product.source).name)} ${esc(product.productId)}</a></dd>`
      : '',
  ];
  return `<dl class="item-fields">${rows.join('')}</dl>`;
}

/** The pencil's edit form: every field of one item, with Save and Cancel. */
export function itemEditor(purchase: Purchase, index: number): string {
  const line = purchase.lines[index];
  // Stock already in OQM keeps its amount: Manage order's edits change only the OQM item.
  const added = line.phase === 'done';
  const locked = (field: string) =>
    (field === 'name' && line.mapping) || (field === 'quantity' && added);
  const fields = Object.entries(LINE_FIELDS).map(([field, label]) => {
    const text = esc(lineFieldText(line, field as LineField));
    const box = ['codes', 'attributes', 'description'].includes(field)
      ? `<textarea rows="4" data-field="${field}">${text}</textarea>`
      : `<input data-field="${field}" value="${text}" ${field === 'quantity' ? 'type="number" min="1" step="1"' : ''} ${locked(field) ? 'disabled' : ''} />`;
    const hint =
      field === 'codes' || field === 'attributes'
        ? 'One per line, as Name: value'
        : field === 'keywords'
          ? 'Separated by commas'
          : field === 'name' && line.mapping
            ? 'Linked to an existing OQM item'
            : field === 'quantity' && added
              ? 'Already added to OQM: change the amount in OQM'
              : '';
    return `<label>${label}${box}${hint ? `<small class="muted">${hint}</small>` : ''}</label>`;
  });
  const button = (action: string, text: string, secondary = '') => /* HTML */ `
    <button
      type="button"
      class="small ${secondary}"
      data-action="${action}"
      data-key="${esc(purchase.key)}"
      data-index="${index}"
    >
      ${text}
    </button>
  `;
  return `<div class="item-editor">${fields.join('')}<div class="actions">${button('save-item', 'Save')}${button('cancel-item', 'Cancel', 'secondary')}</div></div>`;
}

function lineControls(purchase: Purchase, line: Line, index: number): string {
  const id = `${esc(orderRef(purchase))}-${index}`;
  if (line.stockUncertain) {
    return /* HTML */ `
      <div class="actions">
        <button
          class="small secondary"
          data-action="stock-happened"
          data-key="${esc(purchase.key)}"
          data-index="${index}"
        >
          OQM's stock shows the change
        </button>
        <button
          class="small secondary"
          data-action="stock-not-happened"
          data-key="${esc(purchase.key)}"
          data-index="${index}"
        >
          OQM's stock is unchanged
        </button>
      </div>
    `;
  }
  if (line.phase === 'done') {
    const options = Object.entries(deliveryLabels)
      .map(
        ([status, label]) => /* HTML */ `
          <option
            value="${status}"
            ${(line.deliveryStatus ?? 'incoming') === status ? 'selected' : ''}
          >
            ${label}
          </option>
        `,
      )
      .join('');
    return /* HTML */ `
      <div class="row">
        <small>OQM item: ${esc(line.itemId)}</small>
        <select class="fit" aria-label="Delivery status" id="delivery-${id}">
          ${options}
        </select>
        <button
          class="small secondary"
          data-action="delivery"
          data-key="${esc(purchase.key)}"
          data-index="${index}"
        >
          Save status
        </button>
      </div>
    `;
  }
  if (isClosed(purchase)) return '';
  return /* HTML */ `
    <button
      class="small secondary"
      data-action="edit"
      data-key="${esc(purchase.key)}"
      data-index="${index}"
      title="Choose the OQM item and quantity for ${esc(line.product.title)}"
    >
      ${line.mapping || line.choice === 'new' ? 'Change match' : 'Match this product'}
    </button>
    <div id="resolve-${id}"></div>
  `;
}

/** The id of a line's drop-down, kept open across redraws by the page showing it. */
export const itemId = (purchase: Purchase, index: number) => `item-${orderRef(purchase)}-${index}`;

/** Options for showing an order: which part of it, where, and which items are open. */
export interface OrderView {
  // A split order: only its lines not in OQM yet, those added to OQM, or those received.
  part?: 'pending' | 'completed' | 'received';
  // The sidebar shows the order without the main page's match and delivery controls.
  sidebar?: boolean;
  // Manage order on the main page: each item can be edited or checked to take out of the order.
  managing?: boolean;
  open?: Set<string>;
  // The sidebar's storage blocks to choose from, when Connection settings has no block for purchased stock.
  blocks?: StorageBlocks;
  // Every order in this browser, to show the other one when an order number is repeated.
  purchases: Record<string, Purchase>;
}

/** The sidebar's button to leave one product out of the order, such as a recommendation. */
function leaveOut(purchase: Purchase, line: Line, index: number): string {
  if (!editable(purchase, line)) return '';
  return /* HTML */ `
    <button
      type="button"
      class="small secondary"
      data-action="${line.excluded ? 'include-item' : 'skip-item'}"
      data-key="${esc(purchase.key)}"
      data-index="${index}"
      aria-label="${line.excluded ? 'Put back' : 'Leave out'} ${esc(line.product.title)}"
    >
      ${line.excluded ? 'Put back' : 'Leave out'}
    </button>
  `;
}

function orderLine(purchase: Purchase, line: Line, index: number, view: OrderView): string {
  const { product } = line;
  const details = [`Qty ${product.quantity ?? '?'}`, product.priceText, product.variant]
    .filter(Boolean)
    .map(esc)
    .join(' · ');
  const id = itemId(purchase, index);
  // Manage order also edits items already added: the changes go to their OQM items.
  const canEdit =
    editable(purchase, line) || (view.managing && line.phase === 'done' && !line.stockUncertain);
  const pencil = canEdit
    ? /* HTML */ `
        <div class="item-tools">
          <button
            type="button"
            class="icon-edit"
            data-action="edit-item"
            data-key="${esc(purchase.key)}"
            data-index="${index}"
            title="Edit this item's fields"
            aria-label="Edit ${esc(product.title)}"
          >
            ✎ Edit
          </button>
        </div>
      `
    : '';

  return /* HTML */ `
    <section class="line" id="line-${esc(orderRef(purchase))}-${index}">
      <div class="card-head">
        <div>
          <h3>${esc(product.title)}</h3>
          <p class="metadata">${details}</p>
          ${matchSummary(line)}
        </div>
        <span class="pill" title="${lineStatusHelp[lineStatus(line)]}">${lineStatus(line)}</span>
      </div>
      <details
        class="order-item"
        id="${esc(id)}"
        ${view.managing || view.open?.has(id) ? 'open' : ''}
      >
        <summary>Data sent to OQM</summary>
        <div class="item-body">${pencil}${itemFields(purchase, line)}</div>
      </details>
      ${line.error
        ? /* HTML */ `
            <p class="inline-error">${errorHtml(line.error)}</p>
          `
        : ''}
      ${view.managing
        ? /* HTML */ `
            <label class="check">
              <input type="checkbox" data-remove-line="${index}" />
              Take out of this order
            </label>
          `
        : view.sidebar
          ? leaveOut(purchase, line, index)
          : lineControls(purchase, line, index)}
    </section>
  `;
}

/** The sidebar's choice of storage block for an order, sent with Add to OQM. */
function blockChoice(purchase: Purchase, { blocks, preselect }: StorageBlocks): string {
  const options = blocks
    .map(
      (b) =>
        `<option value="${esc(b.id)}" ${b.id === preselect ? 'selected' : ''}>${esc(b.label)}</option>`,
    )
    .join('');
  return /* HTML */ `
    <label class="order-block">
      Storage block
      <select data-key="${esc(purchase.key)}">
        <option value="">Choose a storage block</option>
        ${options}
      </select>
    </label>
  `;
}

/**
 * An order's buttons. Orders are added to OQM from the sidebar; the main page manages them after:
 * Manage order edits or takes out items, and Remove from OQM takes the order's stock back out.
 */
function orderControls(purchase: Purchase, view: OrderView): string {
  const button = (action: string, label: string, secondary = true) =>
    `<button class="${secondary ? 'secondary' : ''}" data-action="${action}" data-key="${esc(purchase.key)}">${label}</button>`;
  // A partly completed order's Retry and Dismiss are on its pending part.
  const open = !isClosed(purchase) && view.part !== 'completed';
  const flagged = duplicates(view.purchases).includes(purchase);
  const retry = open && purchase.approved ? button('retry', 'Retry / reconcile') : '';
  const dismiss = open ? button('ignore', 'Dismiss order') : '';
  if (view.sidebar)
    return /* HTML */ `
      ${open && !flagged && !purchase.approved && view.blocks
        ? blockChoice(purchase, view.blocks)
        : ''}
      <div class="actions">
        ${open && !flagged ? button('approve', 'Add to OQM', false) : ''} ${retry}
        ${flagged ? '' : dismiss} ${button('full-page', 'Open in full page')}
      </div>
    `;
  if (purchase.status === 'ignored') return '';
  if (view.managing)
    return /* HTML */ `
      <div class="actions">
        ${button('remove-from-order', 'Take checked items out of this order')}
        ${button('manage-done', 'Done', false)}
      </div>
    `;
  // Stock still in the block for purchased stock; received stock has moved on in OQM.
  const inOqm = shownLines(purchase, view.part).some(([l]) => l.phase === 'done' && !isReceived(l));
  return /* HTML */ `
    <div class="actions">
      ${button('manage', 'Manage order')} ${retry}
      ${inOqm ? button('remove-from-oqm', 'Remove from OQM') : ''} ${flagged ? '' : dismiss}
    </div>
  `;
}

/**
 * A repeated order number: every copy of it, each with a trash can, and Save changes. Shown on the
 * first flagged copy only; nothing is added or deleted until the person saves.
 */
function duplicateNotice(purchase: Purchase, view: OrderView): string {
  if (!duplicates(view.purchases).includes(purchase)) return '';
  const { orders, flagged, inOqm } = duplicateGroup(view.purchases, purchase);
  if (flagged[0] !== purchase)
    return `<div class="callout warning"><strong>Same order number.</strong> Choose which orders to keep in the order above with this number.</div>`;
  const copy = (key: string, label: string, where: string, products: string[]) => /* HTML */ `
    <li class="duplicate-copy">
      <div>
        <strong>${esc(label)}</strong>
        · ${where}
        <ul>
          ${products.map((p) => `<li>${esc(p)}</li>`).join('')}
        </ul>
      </div>
      <button
        type="button"
        class="icon-edit duplicate-trash"
        data-action="duplicate-trash"
        data-key="${esc(purchase.key)}"
        data-remove="${esc(key)}"
        aria-pressed="false"
        aria-label="Delete ${esc(label)}"
        title="Delete"
      >
        🗑
      </button>
    </li>
  `;
  const copies = orders.map((o) =>
    copy(
      o.key,
      `${o === purchase ? 'This order' : 'Order'}, saved ${new Date(o.capturedAt).toLocaleString()}`,
      o.status === 'done' ? 'added to OQM from this browser' : 'waiting in this inbox',
      o.lines.map((l) => `${l.product.title} · Qty ${l.product.quantity ?? '?'}`),
    ),
  );
  if (inOqm)
    copies.unshift(
      copy('', 'Order in OQM', 'added from another browser', inOqm.duplicate!.products),
    );
  return /* HTML */ `
    <div class="callout warning duplicate-choice">
      <strong>Same order number.</strong>
      ${copies.length} orders have this number. Click the trash can on any you want to delete, then
      choose Save changes. Saving with none deleted keeps them all.
      <ul class="duplicate-copies">
        ${copies.join('')}
      </ul>
      <div class="actions">
        <button class="small" data-action="duplicate" data-key="${esc(purchase.key)}">
          Save changes
        </button>
      </div>
    </div>
  `;
}
/** A trash can in the repeated order number notice: marks or unmarks its order to delete. */
export function toggleDuplicateTrash(button: HTMLElement) {
  const on = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(on));
  button.closest('.duplicate-copy')!.classList.toggle('to-delete', on);
}
/**
 * What Save changes in the repeated order number notice sends: the copies marked to delete, and
 * the question to confirm first, or none when every copy is kept.
 */
export function duplicateChoice(save: HTMLElement): { remove: string[]; question?: string } {
  const marked = [
    ...save
      .closest('.duplicate-choice')!
      .querySelectorAll<HTMLElement>('.duplicate-trash[aria-pressed="true"]'),
  ];
  const remove = marked.map((b) => b.dataset.remove ?? '');
  if (!remove.length) return { remove };
  const n = remove.length;
  return {
    remove,
    question: `Delete ${n === 1 ? 'this order' : `these ${n} orders`}? Any of ${n === 1 ? 'its' : 'their'} stock already in OQM is taken back out, except stock marked received. The OQM items themselves are kept.`,
  };
}

/** Which of an order's lines a view shows. A split order shows each part separately. */
function shownLines(purchase: Purchase, part: OrderView['part']): [Line, number][] {
  const lines = purchase.lines.map((line, index): [Line, number] => [line, index]);
  if (part === 'pending') return lines.filter(([l]) => l.phase !== 'done');
  if (part === 'completed') return lines.filter(([l]) => l.phase === 'done' && !isReceived(l));
  if (part === 'received') return lines.filter(([l]) => isReceived(l));
  return lines;
}
const PART_NAMES = { pending: 'Pending', completed: 'Completed', received: 'Received' };

/** Pure HTML rendering. User and server text must pass through esc(). */
export function orderCard(purchase: Purchase, view: OrderView): string {
  const pending = !isClosed(purchase);
  // An item's error shows on the item.
  const error =
    purchase.error && !purchase.lines.some((l) => l.error === purchase.error)
      ? /* HTML */ `
          <p class="callout warning">${errorHtml(purchase.error)}</p>
        `
      : '';
  const warnings =
    pending && view.part !== 'completed' && purchase.warnings.length
      ? /* HTML */ `
          <div class="callout warning">${purchase.warnings.map(esc).join('<br>')}</div>
        `
      : '';
  // Only a split order names its part, such as "(2/3 Pending)" and "(1/3 Completed)".
  const shown = shownLines(purchase, view.part).length;
  const split =
    view.part && shown < purchase.lines.length
      ? ` (${shown}/${purchase.lines.length} ${PART_NAMES[view.part]})`
      : '';
  // A partly completed order's completed part is done, whatever happened to the rest.
  const status = view.part === 'completed' ? 'done' : purchase.status;
  // The order's link goes to its first card: pending while it has a pending part, else completed.
  const anchor = view.part !== 'received' && !(view.part === 'completed' && !isClosed(purchase));

  return /* HTML */ `
    <article class="card order" ${anchor ? `id="order-${esc(purchase.key)}"` : ''}>
      <div class="card-head">
        <div>
          <h2>
            ${purchase.sourceUrl
              ? `<a href="${esc(purchase.sourceUrl)}" target="_blank" rel="noreferrer">Order ${esc(purchase.orderId)}${split}</a>`
              : `Order ${esc(purchase.orderId)}${split}`}
          </h2>
          <small>
            ${esc(storeName(purchase))} · ${esc(new Date(purchase.capturedAt).toLocaleString())} ·
            ${esc(purchase.target.database)}
          </small>
        </div>
        <span class="pill ${esc(status)}" title="${orderStatusHelp[status]}">${esc(status)}</span>
      </div>
      ${duplicateNotice(purchase, view)} ${error} ${warnings}
      ${shownLines(purchase, view.part)
        .map(([line, index]) => orderLine(purchase, line, index, view))
        .join('')}
      ${orderControls(purchase, view)}
    </article>
  `;
}

/** The fields typed into an item's edit form (see itemEditor), by field. */
export function editedFields(button: Element): Record<string, string> {
  const form = button.closest('.item-editor')!;
  return Object.fromEntries(
    [...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-field]')]
      .filter((input) => !input.disabled)
      .map((input) => [input.dataset.field!, input.value]),
  );
}
