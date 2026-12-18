import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  mappingKey,
  productKey,
  type Capture,
  type Product,
  type State,
} from '../src/domain';
import {
  lineFieldText,
  markSidebarAdditions,
  recordReceipt,
  useCurrentSettings,
  setLineField,
} from '../src/receipts';

function product(id = 'B012345678'): Product {
  return {
    source: 'amazon',
    marketplace: 'amazon.com',
    productId: id,
    title: 'USB cable',
    url: `https://www.amazon.com/dp/${id}`,
    quantity: 2,
  };
}

function receipt(overrides: Partial<Capture> = {}): Capture {
  return {
    source: 'amazon',
    kind: 'order-detail',
    orderId: '123-1234567-1234567',
    sourceUrl: 'https://www.amazon.com/gp/buy/thankyou/',
    products: [product()],
    warnings: [],
    ...overrides,
  };
}

function emptyState(): State {
  return {
    settings: {
      ...DEFAULT_SETTINGS,
      origin: 'https://10.1.6.27',
      clientId: 'oqm-browser-extension',
      database: 'default',
      purchaseBlock: '222222222222222222222222',
    },
    purchases: {},
    mappings: {},
  };
}

function remember(state: State, item: Product, itemId = '111111111111111111111111') {
  state.mappings[mappingKey(state.settings, item)] = {
    productKey: productKey(item),
    itemId,
    itemName: 'Cable',
  };
}

describe('receipt decisions', () => {
  it('rejects carts and incomplete receipts without changing state', () => {
    const state = emptyState();
    for (const capture of [
      receipt({ kind: 'cart' }),
      receipt({ orderId: undefined }),
      receipt({ products: [] }),
    ]) {
      expect(() => recordReceipt(state, capture)).toThrow('receipt');
    }
    expect(state.purchases).toEqual({});
  });

  it('requires review for an unfamiliar product', () => {
    const { purchase } = recordReceipt(emptyState(), receipt());
    expect(purchase.status).toBe('review');
    expect(purchase.approved).toBe(false);
  });

  it('waits for Add to OQM, even with every product known', () => {
    const state = emptyState();
    remember(state, product());
    const { purchase } = recordReceipt(state, receipt());
    expect(purchase.status).toBe('review');
    expect(purchase.approved).toBe(false);
  });

  it('requires review for manual receipts, unknown quantities, warnings or disabled automation', () => {
    for (const capture of [
      receipt({ kind: 'order-detail' }),
      receipt({ products: [{ ...product(), quantity: null }] }),
      receipt({ warnings: ['Check this quantity.'] }),
    ]) {
      const state = emptyState();
      remember(state, product());
      expect(recordReceipt(state, capture).purchase.status).toBe('review');
    }
  });

  it('waits in review until a storage block for purchased stock is chosen', () => {
    const state = emptyState();
    remember(state, product());
    state.settings.purchaseBlock = '';
    expect(recordReceipt(state, receipt()).purchase.status).toBe('review');
  });

  it('uses a database and block chosen after the order was read', () => {
    const state = emptyState();
    const chosen = state.settings;
    state.settings = { ...chosen, database: '', purchaseBlock: '' };
    const { purchase } = recordReceipt(state, receipt());
    state.settings = chosen;
    useCurrentSettings(state, purchase);
    expect(purchase.target).toEqual(chosen);
    // Once it has been sent to one database, it stays with it.
    state.settings = { ...chosen, database: 'other' };
    useCurrentSettings(state, purchase);
    expect(purchase.target.database).toBe(chosen.database);
  });

  it('keeps the block chosen for an order when no block for purchased stock is set', () => {
    const state = emptyState();
    const { purchase } = recordReceipt(state, receipt());
    purchase.target.purchaseBlock = '777777777777777777777777';
    state.settings.purchaseBlock = '';
    useCurrentSettings(state, purchase);
    expect(purchase.target.purchaseBlock).toBe('777777777777777777777777');
    // The block in Connection settings, once chosen, is used.
    state.settings.purchaseBlock = '888888888888888888888888';
    useCurrentSettings(state, purchase);
    expect(purchase.target.purchaseBlock).toBe('888888888888888888888888');
  });

  it('does not overwrite a reviewed quantity when the page is scanned again', () => {
    const state = emptyState();
    const { purchase } = recordReceipt(state, receipt());
    purchase.lines[0].product.quantity = 12;
    purchase.lines[0].choice = 'new';
    purchase.lines[0].newName = 'Lab cable';
    const result = recordReceipt(state, receipt());
    expect(result.changed).toBe(false);
    expect(result.purchase.lines[0].product.quantity).toBe(12);
    expect(result.purchase.lines[0].newName).toBe('Lab cable');
  });

  it('does not restart a failed write just because the receipt is scanned again', () => {
    const state = emptyState();
    const { purchase } = recordReceipt(state, receipt());
    purchase.approved = true;
    purchase.status = 'error';
    purchase.attempts = 5;
    expect(recordReceipt(state, receipt()).changed).toBe(false);
    expect(purchase.status).toBe('error');
    expect(purchase.attempts).toBe(5);
  });

  it('ignores completed and dismissed receipts without creating duplicates', () => {
    for (const status of ['done', 'ignored'] as const) {
      const state = emptyState();
      const { purchase } = recordReceipt(state, receipt());
      purchase.status = status;
      expect(recordReceipt(state, receipt()).changed).toBe(false);
      expect(Object.keys(state.purchases)).toHaveLength(1);
    }
  });

  it('reopens only newly revealed lines and retains the original database mappings', () => {
    const state = emptyState();
    const laterProduct = product('B087654321');
    remember(state, laterProduct);
    const { purchase } = recordReceipt(state, receipt());
    purchase.status = 'done';
    purchase.lines[0].phase = 'done';
    state.settings.database = 'another-database';
    remember(state, laterProduct, '222222222222222222222222');

    recordReceipt(state, receipt({ products: [product(), laterProduct] }));
    expect(purchase.status).toBe('review');
    expect(purchase.approved).toBe(false);
    expect(purchase.lines[0].phase).toBe('done');
    expect(purchase.target.database).toBe('default');
    expect(purchase.lines[1].mapping?.itemId).toBe('111111111111111111111111');
  });

  it('withdraws automatic approval when a later capture adds a warning', () => {
    const state = emptyState();
    remember(state, product());
    const { purchase } = recordReceipt(state, receipt());
    recordReceipt(state, receipt({ warnings: ['Repeated product rows.'] }));
    expect(purchase.approved).toBe(false);
    expect(purchase.status).toBe('review');
  });
});

describe('stock added from the sidebar', () => {
  function added(state: State, item: Product, at = new Date().toISOString()) {
    state.history = [
      ...(state.history ?? []),
      {
        id: crypto.randomUUID(),
        at,
        productKey: productKey(item),
        title: item.title,
        itemId: '111111111111111111111111',
        database: 'default',
        block: '222222222222222222222222',
        quantity: 1,
        stock: 'added',
      },
    ];
  }

  it('marks the order line added, and moves a fully added order to purchase history', () => {
    const state = emptyState();
    const { purchase } = recordReceipt(state, receipt());
    added(state, product());
    expect(markSidebarAdditions(state)).toBe(true);
    expect(purchase.lines[0].phase).toBe('done');
    expect(purchase.status).toBe('done');
    expect(state.history![0].orderKey).toBe(purchase.key);
    // Each sidebar addition counts for one order only.
    const other = recordReceipt(state, receipt({ orderId: '123-7654321-7654321' })).purchase;
    expect(markSidebarAdditions(state)).toBe(false);
    expect(other.status).toBe('review');
  });

  it('keeps an order open while some lines are not added, and ignores old additions', () => {
    const state = emptyState();
    added(state, product('B000000001'), '2020-01-01T00:00:00.000Z');
    const { purchase } = recordReceipt(
      state,
      receipt({ products: [product(), product('B000000001')] }),
    );
    added(state, product());
    markSidebarAdditions(state);
    expect(purchase.lines.map((l) => l.phase)).toEqual(['done', 'pending']);
    expect(purchase.status).toBe('review');
  });
});

describe('editing what an order line sends to OQM', () => {
  it('round-trips codes and attributes as Name: value lines', () => {
    const { purchase } = recordReceipt(emptyState(), receipt());
    const line = purchase.lines[0];
    setLineField(line, 'codes', `${lineFieldText(line, 'codes')}\nModel: X-100`);
    expect(lineFieldText(line, 'codes')).toContain('Model: X-100');
    expect(line.product.details!.identifiers.at(-1)).toEqual({
      type: 'GENERIC',
      label: 'Model',
      value: 'X-100',
    });
    setLineField(line, 'attributes', 'Color: Black\nLength: 2 m');
    expect(line.product.details!.specs).toEqual({ Color: 'Black', Length: '2 m' });
    setLineField(line, 'keywords', 'Cables, USB');
    expect(line.product.details!.keywords).toEqual(['Cables', 'USB']);
  });

  it('accepts only a positive whole quantity', () => {
    const { purchase } = recordReceipt(emptyState(), receipt());
    const line = purchase.lines[0];
    setLineField(line, 'quantity', '3');
    expect(line.product.quantity).toBe(3);
    expect(() => setLineField(line, 'quantity', '1.5')).toThrow();
    expect(line.product.quantity).toBe(3);
  });
});
