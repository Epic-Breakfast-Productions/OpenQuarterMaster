// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Purchase } from '../src/domain';
import {
  duplicateBanner,
  duplicateChoice,
  itemEditor,
  orderCard,
  toggleDuplicateTrash,
} from '../src/ui/order-card';

function order(): Purchase {
  return {
    key: 'amazon:amazon.com:123-1234567-1234567',
    orderId: '123-1234567-1234567',
    sourceUrl: 'https://www.amazon.com/gp/buy/thankyou/',
    capturedAt: '2026-09-21T12:00:00Z',
    target: DEFAULT_SETTINGS,
    status: 'review',
    approved: false,
    attempts: 0,
    warnings: [],
    lines: [
      {
        phase: 'pending',
        product: {
          source: 'amazon',
          marketplace: 'amazon.com',
          productId: 'B012345678',
          url: 'https://www.amazon.com/dp/B012345678',
          title: 'USB cable',
          quantity: 2,
        },
      },
    ],
  };
}

it('escapes external product names and warnings rather than creating HTML elements', () => {
  const purchase = order();
  purchase.lines[0].product.title = '<img src=x onerror=alert(1)>';
  purchase.warnings = ['<script>malicious()</script>'];
  document.body.innerHTML = orderCard(purchase, { purchases: {} });
  expect(document.querySelector('img, script')).toBeNull();
  expect(document.querySelector('h3')?.textContent).toContain('<img');
});

it('shows matching controls before import and delivery controls after import', () => {
  const purchase = order();
  document.body.innerHTML = orderCard(purchase, { purchases: {} });
  expect(document.querySelector('[data-action="edit"]')).not.toBeNull();
  expect(document.querySelector('[data-action="delivery"]')).toBeNull();

  purchase.status = 'done';
  purchase.lines[0].phase = 'done';
  purchase.lines[0].deliveryStatus = 'received';
  document.body.innerHTML = orderCard(purchase, { purchases: {} });
  expect(document.querySelector('[data-action="edit"]')).toBeNull();
  expect(document.querySelector('select')?.value).toBe('received');
  expect(document.querySelector('[data-action="approve"]')).toBeNull();
});

it('asks about an uncertain stock change in place of the other line controls', () => {
  const purchase = order();
  purchase.lines[0].stockUncertain = true;
  document.body.innerHTML = orderCard(purchase, { purchases: {} });
  expect(document.querySelector('.line .pill')?.textContent).toBe('Check stock');
  expect(document.querySelector('[data-action="stock-happened"]')).not.toBeNull();
  expect(document.querySelector('[data-action="stock-not-happened"]')).not.toBeNull();
  expect(document.querySelector('[data-action="edit"]')).toBeNull();
});

it('lists every field sent to OQM under each item, with a pencil only while it can change', () => {
  const purchase = order();
  purchase.lines[0].product.priceText = '$4.99';
  document.body.innerHTML = orderCard(purchase, { purchases: {} });
  expect(document.querySelector('.order-item')?.textContent).toContain('$4.99');
  expect(document.querySelector('.order-item')?.textContent).toContain(purchase.orderId);
  expect(document.querySelector('[data-action="edit-item"]')).not.toBeNull();

  purchase.status = 'done';
  purchase.lines[0].phase = 'done';
  document.body.innerHTML = orderCard(purchase, { purchases: {} });
  expect(document.querySelector('.order-item')?.textContent).toContain('$4.99');
  expect(document.querySelector('[data-action="edit-item"]')).toBeNull();
});

it('adds to OQM from the sidebar, and manages or removes orders on the main page', () => {
  const purchase = order();
  document.body.innerHTML = orderCard(purchase, { sidebar: true, purchases: {} });
  expect(document.querySelector('[data-action="approve"]')?.textContent).toContain('Add to OQM');
  expect(document.querySelector('[data-action="full-page"]')).not.toBeNull();
  // Without a block for purchased stock in Connection settings, the order has its own choice.
  expect(document.querySelector('.order-block')).toBeNull();
  const blocks = {
    blocks: [
      { id: '777777777777777777777777', label: 'Shelf A' },
      { id: '888888888888888888888888', label: 'Shelf B' },
    ],
    preselect: '888888888888888888888888',
  };
  document.body.innerHTML = orderCard(purchase, { sidebar: true, blocks, purchases: {} });
  const select = document.querySelector<HTMLSelectElement>('.order-block select')!;
  expect([...select.options].map((o) => o.text)).toEqual([
    'Choose a storage block',
    'Shelf A',
    'Shelf B',
  ]);
  expect(select.value).toBe('888888888888888888888888');

  document.body.innerHTML = orderCard(purchase, { purchases: {} });
  expect(document.querySelector('[data-action="approve"]')).toBeNull();
  expect(document.querySelector('[data-action="manage"]')).not.toBeNull();
  expect(document.querySelector('[data-action="remove-from-oqm"]')).toBeNull();

  purchase.status = 'done';
  purchase.lines[0].phase = 'done';
  document.body.innerHTML = orderCard(purchase, { purchases: {} });
  expect(document.querySelector('[data-action="remove-from-oqm"]')).not.toBeNull();

  // Manage order: each item can be edited (except its added quantity) and checked to take out.
  document.body.innerHTML = orderCard(purchase, { managing: true, purchases: {} });
  expect(document.querySelector('[data-remove-line="0"]')).not.toBeNull();
  expect(document.querySelector('[data-action="remove-from-order"]')).not.toBeNull();
  document.body.innerHTML = itemEditor(purchase, 0);
  expect(document.querySelector<HTMLInputElement>('[data-field="quantity"]')?.disabled).toBe(true);
});

it('splits a partly completed order between its pending and completed items', () => {
  const purchase = order();
  purchase.lines.push(structuredClone(purchase.lines[0]));
  purchase.lines[1].product.title = 'HDMI cable';
  purchase.approved = true;
  purchase.status = 'error';
  purchase.lines[0].phase = 'done';
  purchase.lines[1].error = 'This item could not be added.';
  purchase.error = purchase.lines[1].error;
  document.body.innerHTML = orderCard(purchase, { part: 'pending', purchases: {} });
  expect(document.querySelector('h2')?.textContent).toContain(`${purchase.orderId} (1/2 Pending)`);
  expect(document.querySelector('h3')?.textContent).toBe('HDMI cable');
  expect(document.querySelector('article')?.id).toBe(`order-${purchase.key}`);
  expect(document.querySelector('[data-action="retry"]')).not.toBeNull();
  document.body.innerHTML = orderCard(purchase, { part: 'completed', purchases: {} });
  expect(document.querySelector('h2')?.textContent).toContain(
    `${purchase.orderId} (1/2 Completed)`,
  );
  expect(document.querySelector('h3')?.textContent).toBe('USB cable');
  expect(document.querySelector('.card-head .pill')?.textContent).toBe('done');
  // Retry and Dismiss are on the pending part only; the link goes to the pending part.
  expect(document.querySelector('article')?.id).toBe('');
  expect(document.querySelector('[data-action="retry"]')).toBeNull();
  expect(document.querySelector('[data-action="remove-from-oqm"]')).not.toBeNull();
  // An order with nothing added yet is not split.
  purchase.lines[0].phase = 'pending';
  document.body.innerHTML = orderCard(purchase, { part: 'pending', purchases: {} });
  expect(document.querySelector('h2')?.textContent).not.toContain('Pending)');
});

it('splits an order between its completed and received items', () => {
  const purchase = order();
  purchase.lines.push(structuredClone(purchase.lines[0]));
  purchase.lines[1].product.title = 'HDMI cable';
  purchase.status = 'done';
  for (const line of purchase.lines) line.phase = 'done';
  purchase.lines[1].deliveryStatus = 'received';
  document.body.innerHTML = orderCard(purchase, { part: 'completed', purchases: {} });
  expect(document.querySelector('h2')?.textContent).toContain(
    `${purchase.orderId} (1/2 Completed)`,
  );
  expect(document.querySelectorAll('.line')).toHaveLength(1);
  document.body.innerHTML = orderCard(purchase, { part: 'received', purchases: {} });
  expect(document.querySelector('h2')?.textContent).toContain(`${purchase.orderId} (1/2 Received)`);
  expect(document.querySelector('h3')?.textContent).toBe('HDMI cable');
});

it('shows both orders with a repeated number, and adds nothing until one is chosen', () => {
  const first = order();
  const second = { ...order(), key: first.key + '#2' };
  second.duplicate = { key: first.key, products: ['USB cable'] };
  const purchases = { [first.key]: first, [second.key]: second };
  document.body.innerHTML = orderCard(second, { sidebar: true, purchases });
  // Each copy has a trash can, and nothing is marked until the person clicks one.
  const trash = [...document.querySelectorAll<HTMLElement>('[data-action="duplicate-trash"]')];
  expect(trash.map((b) => b.dataset.remove)).toEqual([first.key, second.key]);
  const save = document.querySelector<HTMLElement>('[data-action="duplicate"]')!;
  expect(duplicateChoice(save)).toEqual({ remove: [] });
  toggleDuplicateTrash(trash[0]);
  expect(duplicateChoice(save).remove).toEqual([first.key]);
  toggleDuplicateTrash(trash[0]);
  expect(duplicateChoice(save).remove).toEqual([]);
  expect(document.querySelector('[data-action="approve"]')).toBeNull();
  expect(duplicateBanner(purchases)).toContain('same number');
  // Once the other order is dismissed there is nothing left to choose.
  first.status = 'ignored';
  expect(duplicateBanner(purchases)).toBe('');
});
