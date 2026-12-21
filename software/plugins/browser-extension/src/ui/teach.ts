import { compileRule } from '../adapters/file-store';
import { idCandidates, matchingIdTypes } from '../adapters/id-types';
import { parseStoreFile, type UrlRule } from '../adapters/store-file';
import { checkImport } from '../adapters/stores';
import { idFromUrl } from '../recognition/site-profiles';
import type { CheckRequest, PickRequest } from '../teach/picker';
import {
  agreed,
  escapeRegex,
  idPattern,
  MIN_ID_LENGTH,
  orderNumberIn,
  orderPattern,
  pagePattern,
  urlRule,
  type IdSpot,
  type Kind,
} from '../teach/xpath';
import { errorText, esc, rpc } from './rpc';

/**
 * Teach this store, in the sidebar. First an order's details page: its order number, one line
 * (picked by its product link) and that line's quantity. Then the person clicks the product's
 * name, price and so on, on two product pages, and the extension writes a store file from what
 * both pages agree on. Both products then go in the cart, one with a changed quantity, and the
 * cart is taught and checked. Every step is required, except where the store's addresses don't
 * name products (its cart and orders can't be read then). The page side is src/teach/picker.ts.
 */

type FieldName = 'title' | 'price' | 'image';
const FIELDS: [FieldName, string, Kind][] = [
  ['title', 'Name', 'text'],
  ['price', 'Price', 'price'],
  ['image', 'Picture', 'image'],
];
/** One picked field: selectors from page 1, and from page 2 if picked again there. */
type Field = {
  first: string[];
  second: string[] | null;
  worked: string[];
  value: string;
  value2: string;
};
type SeenPage = {
  url: URL;
  /** The ID the person picked on the page, where it is read from; never guessed. */
  shown?: { xpaths: string[]; id: string };
  /** Where the address happens to hold that same ID too, if it does. */
  spot: IdSpot | null;
  siteName: string;
  /** What the extension read itself. Never the ID or picture: the person picks those. */
  auto: { title: string; price: string } | null;
};
type Picked = {
  xpaths: string[];
  value: string;
  count?: number;
  /** The text around a picked number, which may hold its label. */
  context?: string;
  /** Whether Wider and Narrower can move the pick further. */
  wider?: boolean;
  narrower?: boolean;
  /** An order line's product link, picked before the store's product addresses are known. */
  link?: string;
};
/**
 * The latest single pick, which Wider and Narrower can change: stores split one value into
 * pieces, and a click may land on just one of them. `use` takes each new version of the pick.
 */
let adjusting: { use: (picked: Picked) => void; wider: boolean; narrower: boolean } | null = null;
function adjustable(picked: Picked, use: (picked: Picked) => void) {
  adjusting = { use, wider: !!picked.wider, narrower: !!picked.narrower };
  use(picked);
}

let draft: {
  // 1: an order's details page; 2 and 3: the product pages; 4: the cart, then save.
  step: 1 | 2 | 3 | 4;
  name: string;
  pages: SeenPage[];
  fields: Partial<Record<FieldName, Field>>;
  fromUrl?: UrlRule;
  /** Where product pages show the ID, for a store whose addresses don't hold it. */
  onPage?: { xpaths: string[]; pages: string };
  ids: string[];
  /** The kind of ID (id-types.ts) chosen at save, or '' for the store's own. */
  idType?: string;
  /** The cart: its product rows, how many it found, and the quantity picked in one row. */
  cart?: { url: URL; rows: string[]; count: number; quantity?: string[]; amount?: number };
  order?: {
    url: URL;
    number?: string;
    label?: string;
    rows?: string[];
    quantity?: string[];
    line?: string;
    /** The picked line's product link, checked against the product pages' addresses later. */
    link?: string;
  };
} | null = null;
/** Which product page (0 or 1) a step is about: steps 2 and 3 are the two product pages. */
const productIndex = (step: number) => (step === 3 ? 1 : 0);
let panel: HTMLElement;
let onClose: () => void;

/** Asks the page's picker to do something, injecting it first (pages forget it when they load). */
async function inPage<T>(
  message: PickRequest | CheckRequest | { type: string; step?: number },
): Promise<T> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error('Open the store in this window first.');
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['picker.js'] });
  } catch {
    throw new Error(
      "The extension can't see this page. Close Teach this store, open it again, and allow the extension on this site.",
    );
  }
  const response = await chrome.tabs.sendMessage(tab.id, message);
  if (!response?.ok)
    throw new Error(response?.error ?? 'The page did not answer. Reload it and try again.');
  return response.data;
}

/**
 * Starts teaching. Called straight from the button's click, so the browser can ask for access:
 * to the site when the sidebar can see which one it is, else to any website.
 */
export function startTeach(
  into: HTMLElement,
  host: string | undefined,
  close: () => void,
  resumed = false,
) {
  panel = into;
  onClose = close;
  const origins = host ? [`https://${host}/*`] : ['https://*/*'];
  const allowed = resumed ? chrome.permissions.contains({ origins }) : askAccess(origins, { host });
  teaching(true);
  draft = { step: 1, name: '', pages: [], fields: {}, ids: [] };
  draw('');
  void allowed.then((ok) => {
    if (!ok)
      return draw('', "Teach this store needs to see the store's pages. Try again and allow it.");
    draw("Open one order's details page in this tab.");
  });
}
export function stopTeach() {
  teaching(false);
  draft = null;
  adjusting = null;
  void inPage({ type: 'TEACH_STOP' }).catch(() => {});
}

/** What the sidebar was asking access for when the browser's prompt came up. */
type AccessNote = {
  windowId?: number;
  at: number;
  origins: string[];
  /** Starting to teach this site ('' for any website). */
  host?: string;
  /** Saving this store file. */
  text?: string;
  name?: string;
};
/**
 * Asks for access to sites. Some browsers close the sidebar while their prompt is up, so a note is
 * kept meanwhile: the sidebar, opened again, carries on from it (see resumeTeach).
 */
async function askAccess(origins: string[], note: Pick<AccessNote, 'host' | 'text' | 'name'>) {
  // Asked first, while the click still counts as the person's action.
  const asked = chrome.permissions.request({ origins }).catch(() => false);
  const { id } = await chrome.windows.getCurrent();
  const accessNote: AccessNote = { windowId: id, at: Date.now(), origins, ...note };
  await chrome.storage.session.set({ accessNote });
  const allowed = await asked;
  await chrome.storage.session.remove('accessNote');
  return allowed;
}
/**
 * Carries on in a sidebar opened again after the browser closed it to ask for access: starts
 * teaching (`host`) or saves the store, if access was given. Undefined when there's nothing to do.
 */
export async function resumeTeach(): Promise<{ host?: string } | { message: string } | undefined> {
  const [{ accessNote: note }, { id }] = await Promise.all([
    chrome.storage.session.get<{ accessNote?: AccessNote }>('accessNote'),
    chrome.windows.getCurrent(),
  ]);
  if (!note || note.windowId !== id) return;
  await chrome.storage.session.remove('accessNote');
  if (Date.now() - note.at > 10 * 60_000) return;
  if (note.text === undefined) return { host: note.host };
  if (!(await chrome.permissions.contains({ origins: note.origins })))
    return { message: `${note.name} was not saved: the extension wasn't allowed on its site.` };
  const { replaced } = await rpc('STORE_IMPORT', { text: note.text });
  return {
    message: `${note.name} ${replaced ? 'updated' : 'saved'}. Reload its tabs to start using it.`,
  };
}
/** Tells the extension teaching started or stopped, so orders read meanwhile aren't saved. */
function teaching(on: boolean) {
  void chrome.windows
    .getCurrent()
    .then((w) => (w.id === undefined ? undefined : rpc('TEACHING', { windowId: w.id, on })))
    .catch(() => {});
}
/** Reads the page in the tab as the current step's product page. */
async function readPage() {
  const info = await inPage<{ url: string; siteName: string; auto: SeenPage['auto'] }>({
    type: 'TEACH_PAGE',
  });
  const url = new URL(info.url);
  if (url.protocol !== 'https:')
    throw new Error('Open the store’s secure (https://) website first.');
  const index = productIndex(draft!.step);
  const first = draft!.pages[0];
  const order = draft!.order?.url;
  if (order && url.hostname.replace(/^www\./, '') !== order.hostname.replace(/^www\./, ''))
    throw new Error(`Open a product on ${order.hostname} in this tab.`);
  if (index === 1) {
    if (url.hostname.replace(/^www\./, '') !== first.url.hostname.replace(/^www\./, ''))
      throw new Error(`Open another product on ${first.url.hostname} in this tab.`);
    if (url.pathname === first.url.pathname && url.search === first.url.search)
      throw new Error('This is the same product. Open a different one, then read it.');
  }
  draft!.pages[index] = { url, siteName: info.siteName, auto: info.auto, spot: null };
  draft!.name ||= info.siteName || url.hostname.replace(/^www\./, '');
  if (index === 1) {
    // How the first page's picks read here: kept if they still find something.
    const fields: CheckRequest['fields'] = {};
    for (const [name, , kind] of FIELDS)
      if (draft!.fields[name]) fields[name] = { xpaths: draft!.fields[name]!.first, kind };
    const seen = await inPage<Record<string, { value: string; worked: string[] }>>({
      type: 'TEACH_CHECK',
      fields,
    });
    for (const [name, result] of Object.entries(seen)) {
      const field = draft!.fields[name as FieldName]!;
      field.worked = result.worked;
      field.value2 = result.value;
      field.second = null;
    }
  }
  draw(index === 0 ? 'Check each part below.' : 'Check each part reads right on this page too.');
}

/** Every part of an address that could hold the picked ID: path pieces and parameters. */
function idChoices(url: URL): { spot: IdSpot; label: string }[] {
  const choices: { spot: IdSpot; label: string }[] = [];
  url.pathname
    .split('/')
    .slice(1)
    .forEach((segment, i) => {
      const tokens = [...segment.matchAll(/[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*|[A-Za-z0-9]+/g)];
      const parts = [...segment.matchAll(/[A-Za-z0-9]{2,}/g)];
      for (const m of [...tokens, ...parts]) {
        const spot = { segment: i, start: m.index!, end: m.index! + m[0].length };
        if (!choices.some((c) => sameSpot(c.spot, spot))) choices.push({ spot, label: m[0] });
      }
    });
  for (const [param, value] of url.searchParams)
    if (/^[A-Za-z0-9_-]{1,80}$/.test(value))
      choices.push({ spot: { param }, label: `${param}=${value}` });
  return choices;
}
const sameSpot = (a: IdSpot | null, b: IdSpot | null) => JSON.stringify(a) === JSON.stringify(b);
/** The ID an address holds at a spot. */
function idAt(url: URL, spot: IdSpot | null): string {
  if (!spot) return '';
  if ('param' in spot) return url.searchParams.get(spot.param) ?? '';
  return url.pathname.split('/').slice(1)[spot.segment]?.slice(spot.start, spot.end) ?? '';
}

/** Waits for the person to click something on the page, as asked in `request`. */
async function pickOnPage(request: Omit<PickRequest, 'type'>): Promise<Picked | null> {
  adjusting = null;
  const highlight =
    request.what === 'element' && request.kind !== 'image'
      ? ' Or highlight just the part you want, such as only the number.'
      : '';
  draw(
    `${request.prompt} on the page. The outline shows what a click there picks.${highlight} Press Esc there to cancel.`,
  );
  return inPage<Picked | null>({ type: 'TEACH_PICK', ...request });
}
async function pickField(name: FieldName) {
  const [, label, kind] = FIELDS.find(([n]) => n === name)!;
  const picked = await pickOnPage({
    what: 'element',
    kind,
    prompt: `Click the product's ${label.toLowerCase()}`,
  });
  if (!picked) return draw('Cancelled.');
  const second = productIndex(draft!.step) === 1;
  // Picked again on the second page: added to what the first page found.
  const before = second ? draft!.fields[name] : undefined;
  adjustable(picked, (p) => {
    if (!p.xpaths.length) {
      delete draft!.fields[name];
      if (before) draft!.fields[name] = before;
      return draw(
        '',
        `Nothing there has a name the extension can use. Try Wider, or click a box just around the ${label.toLowerCase()}.`,
      );
    }
    if (before) Object.assign(before, { second: p.xpaths, value2: p.value });
    else
      draft!.fields[name] = {
        first: p.xpaths,
        second: null,
        // Picked first on the second page: what it found there is all there is to go on.
        worked: second ? p.xpaths : [],
        value: p.value,
        value2: second ? p.value : '',
      };
    draw(`${label} picked: ${p.value.slice(0, 60)}`);
  });
}

/**
 * The person clicks or highlights the product's ID on the page, which is always where the ID is
 * read from: the picked text if it is one word, else its longest word with a digit, so
 * "Item # 1234" gives 1234. If the address happens to hold the same ID, that is noted too, as
 * addresses are how search results and orders name their products.
 */
async function pickId() {
  const picked = await pickOnPage({
    what: 'element',
    kind: 'text',
    prompt: "Click the product's ID (its item number or code)",
  });
  if (!picked) return draw('Cancelled.');
  const page = draft!.pages[productIndex(draft!.step)];
  adjustable(picked, (p) => {
    const candidates = idCandidates(p.value);
    const id = (
      candidates.length === 1 ? candidates[0] : candidates.find((w) => /\d/.test(w))
    )?.slice(0, 80);
    if (!id || !p.xpaths.length)
      return draw('', `No ID in "${p.value.slice(0, 60)}". Try Wider, or highlight just the ID.`);
    if (id.length < MIN_ID_LENGTH)
      return draw(
        '',
        `"${id}" is too short to be a product ID (they are at least ${MIN_ID_LENGTH} characters). Highlight the whole ID.`,
      );
    page.shown = { xpaths: p.xpaths, id };
    page.spot =
      idChoices(page.url).find(
        ({ spot }) => idAt(page.url, spot).toLowerCase() === id.toLowerCase(),
      )?.spot ?? null;
    draw(`Product ID picked: ${id}`);
  });
}

/**
 * Moves on from the second product page. The ID is read from where it was picked on both; if
 * both addresses hold it in the same place too, that address rule is kept for product links.
 */
function finishProductPages() {
  const [one, two] = draft!.pages;
  for (const [name, label] of FIELDS) {
    const field = draft!.fields[name];
    if (field && !field.value2)
      throw new Error(`Pick the ${label.toLowerCase()} again on this page.`);
  }
  if (!one.shown || !two.shown) throw new Error('Pick the product ID on this page.');
  draft!.onPage = {
    xpaths: agreed(one.shown.xpaths, two.shown.xpaths, []),
    pages: pagePattern(one.url, two.url),
  };
  draft!.ids = [one.shown.id, two.shown.id];
  draft!.idType = undefined; // Chosen again for these IDs.
  draft!.fromUrl = undefined;
  if (one.spot && two.spot) {
    try {
      const rule = urlRule({ url: one.url, spot: one.spot }, { url: two.url, spot: two.spot });
      const compiled = { id: [compileRule(rule)] };
      if (
        idFromUrl(compiled, one.url) === idAt(one.url, one.spot) &&
        idFromUrl(compiled, two.url) === idAt(two.url, two.spot)
      )
        draft!.fromUrl = rule;
    } catch {
      /* The ID sits in different places in the two addresses: links can't name products. */
    }
  }
  // The order's lines are read from their product links, so the one picked must name a product.
  const link = draft!.order?.link;
  const rule = draft!.fromUrl;
  if (link && rule && !idFromUrl({ id: [compileRule(rule)] }, new URL(link)))
    throw new Error(
      "The product link in the order line you picked doesn't lead to a product page like these two. Go back to step 1 and pick the line by its product's name.",
    );
  draft!.step = 4;
  draw('Product pages done. Now open your cart in this tab.');
}

/** The cart's product rows: the person clicks two products in it. */
async function pickCartRows() {
  const picked = await pickOnPage({
    what: 'row',
    prompt: 'Click one product in your cart',
    idRules: [draft!.fromUrl!],
  });
  if (!picked) return draw('Cancelled.');
  if (!picked.xpaths.length)
    throw new Error(
      'Those two products have nothing in common the extension can use. Try clicking each product’s name.',
    );
  const page = await inPage<{ url: string }>({ type: 'TEACH_PAGE' });
  draft!.cart = { url: new URL(page.url), rows: picked.xpaths, count: picked.count ?? 0 };
  draw(`${picked.count ?? 0} products found in the cart. Now pick the quantity you changed.`);
}

/** The quantity in a cart row: the one the person changed, so it must be 2 or more. */
async function pickCartQuantity() {
  const cart = draft!.cart!;
  const picked = await pickOnPage({
    what: 'element',
    kind: 'number',
    prompt: 'Click the quantity you changed',
    scope: cart.rows,
  });
  if (!picked) return draw('Cancelled.');
  adjustable(picked, (p) => {
    cart.quantity = p.xpaths;
    cart.amount = Number(p.value.match(/\d+/)?.[0] ?? 0);
    draw(`Quantity picked: ${p.value}.`);
  });
}

/** Checks the order details page was taught. Throws with what is missing. */
function finishOrder() {
  const order = draft!.order;
  if (!order?.number) throw new Error('Pick the order number on the order details page.');
  if (order.line === undefined) throw new Error('Pick one line of the order.');
  // A line with nothing to name it by is read from its product link; its quantity can't be picked.
  if (order.rows?.length && !order.quantity?.length) throw new Error("Pick that line's quantity.");
}
/**
 * Checks the cart test before moving on: both products found, and the changed quantity read.
 * Throws with what to fix when it didn't pass.
 */
function finishCart() {
  const cart = draft!.cart;
  if (!draft!.fromUrl) return;
  if (!cart) throw new Error('Open your cart, then pick two products in it.');
  if (cart.count < 2)
    throw new Error(
      'Only one product was found in the cart. Add both products you taught to the cart, then pick them again.',
    );
  if (!cart.quantity?.length) throw new Error('Pick the quantity you changed.');
  if (!cart.amount || cart.amount < 2)
    throw new Error(
      'That quantity is 1. Change one product’s quantity in the cart to 2 or more, then pick it again.',
    );
}

/** A pattern for a page's address path, with long numbers in it allowed to change. */
const pathRule = (path: string) =>
  `^${path
    .split(/(\d{4,})/)
    .map((part, i) => (i % 2 ? '\\d+' : escapeRegex(part)))
    .join('')}/?$`;

/** Starts the order over on the page in the tab, from its order number. */
async function pickOrderNumber() {
  const picked = await pickOnPage({
    what: 'element',
    kind: 'number',
    prompt: 'Click the order number',
  });
  if (!picked) return draw('Cancelled.');
  const page = await inPage<{ url: string; siteName?: string }>({ type: 'TEACH_PAGE' });
  adjustable(picked, (p) => {
    const found = orderNumberIn(p.value, p.context);
    if (!found)
      return draw(
        '',
        `No order number in "${p.value.slice(0, 60)}". Try Wider, or click the number.`,
      );
    draft!.order = { url: new URL(page.url), number: found.number, label: found.label };
    draft!.name ||= page.siteName ?? '';
    draw(`Order number ${found.number} picked.`);
  });
}

type StoreFileDraft = Record<string, unknown> & {
  name: string;
  hosts: string[];
  productId?: { pages?: string[]; fromUrl?: UrlRule[] };
  orders?: Partial<Record<'cart' | 'detail', UrlRule[]>>;
};
const PAGE_KINDS = [
  ['cart', 'your cart', 'Your cart'],
  ['detail', "an order's details", 'Order details'],
] as const;
const onRule = (rule: UrlRule, url: URL) =>
  typeof rule === 'string'
    ? new RegExp(rule, 'i').test(url.pathname)
    : (!rule.path || new RegExp(rule.path, 'i').test(url.pathname)) &&
      url.searchParams.has(rule.param);
/**
 * What the store file would read a page as, by its address alone, checked in the same order the
 * store's reader uses: the cart and orders first, then product pages.
 */
function pageKindOf(file: StoreFileDraft, url: URL): string {
  if (!file.hosts.includes(url.hostname)) return 'not read: it is another website';
  for (const [kind, label] of PAGE_KINDS)
    if (file.orders?.[kind]?.some((rule) => onRule(rule, url))) return `read as ${label}`;
  const id = file.productId;
  if (
    id?.pages?.some((p) => new RegExp(p).test(url.pathname)) ||
    (id?.fromUrl && idFromUrl({ id: id.fromUrl.map(compileRule) }, url))
  )
    return 'read as a product page';
  return 'not read (not a product, cart or order page)';
}
/** An address rule in plain words: … for any text, # for any number. */
function ruleText(host: string, rule: UrlRule): string {
  const path = (r: string) =>
    r
      .replace(/^\^|\/\?\$$|\$$/g, '')
      .replace(/\(\?:\/\[\^\/\]\+\)[+*]/g, '/…')
      .replace(/\[\^\/\]\+|\.\*|\.\+/g, '…')
      .replace(/\\d\+|\(\\d[^)]*\)/g, '#')
      .replace(/\((?:\?:)?([^()]*)\)/g, '$1')
      .replace(/\\(.)/g, '$1');
  return typeof rule === 'string'
    ? `${host}${path(rule)}`
    : `${host}${rule.path ? path(rule.path) : '/…'}?${rule.param}=…`;
}
/** Each kind of page the file reads, with its addresses in plain words. */
function addressList(file: StoreFileDraft): string {
  const host = file.hosts[0];
  const rows: [string, UrlRule[]][] = [
    ['Product pages', [...(file.productId?.pages ?? []), ...(file.productId?.fromUrl ?? [])]],
    ...PAGE_KINDS.map(([kind, , title]): [string, UrlRule[]] => [title, file.orders?.[kind] ?? []]),
  ];
  return rows
    .filter(([, rules]) => rules.length)
    .map(
      ([label, rules]) =>
        `<li><strong>${esc(label)}</strong> ${rules.map((r) => `<code>${esc(ruleText(host, r))}</code>`).join(' or ')}</li>`,
    )
    .join('');
}

/** The finished store file, from everything taught. */
function storeFile(): StoreFileDraft {
  const d = draft!;
  const first = d.pages[0].url;
  const bare = first.hostname.replace(/^www\./, '');
  const file: Record<string, unknown> & { name: string } = {
    name: d.name.trim() || bare,
    // www.example.com and example.com are usually the same store.
    hosts: first.hostname === bare ? [bare] : [first.hostname, bare],
  };
  const image = d.fields.image?.value;
  try {
    const imageHost = image && new URL(image, first).hostname;
    const owner = (h: string) => h.split('.').slice(-2).join('.');
    if (imageHost && owner(imageHost) !== owner(bare)) file.imageHosts = [owner(imageHost)];
  } catch {
    /* No usable picture address. */
  }
  file.productId = {
    // A kind of ID has strict rules of its own; otherwise a pattern is guessed from the examples.
    ...(d.idType ? { type: d.idType } : { pattern: idPattern(d.ids) }),
    example: d.ids[0],
    // Read from where it was picked; the address rule, when there is one, names products in links.
    onPage: d.onPage!.xpaths,
    pages: [d.onPage!.pages],
    ...(d.fromUrl ? { fromUrl: [d.fromUrl] } : {}),
  };
  const itemPage: Record<string, string[]> = {};
  for (const [name] of FIELDS) {
    const field = d.fields[name];
    const kept = field && agreed(field.first, field.second, field.worked);
    if (kept?.length) itemPage[name] = kept;
  }
  if (Object.keys(itemPage).length) file.itemPage = itemPage;
  // Both need the ID in product links, which a store whose addresses lack it doesn't have.
  const linked = !!d.fromUrl;
  const cart = linked ? d.cart : undefined;
  // The cart's rows list its products in the sidebar, and its quantities are read from them.
  if (cart?.rows.length) file.listings = { rows: cart.rows };
  const cartOrders = cart
    ? {
        cart: [pathRule(cart.url.pathname)],
        rows: cart.rows,
        ...(cart.quantity?.length ? { quantity: cart.quantity } : {}),
      }
    : {};
  const order = d.order;
  // Without an order taught, the order number format is only a placeholder: no order is read.
  if (cart && !order?.number)
    file.orders = { idPattern: '\\d{6,20}', example: '1234567890', ...cartOrders };
  if (linked && order?.number) {
    const pattern = orderPattern(order.number);
    const words = order.label ? `${escapeRegex(order.label).replace(/\s+/g, '\\s*')}\\s*` : '\\b';
    const path = order.url.pathname;
    const param = [...order.url.searchParams].find(([, v]) => v === order.number)?.[0];
    const at = path.indexOf(order.number);
    const idInUrl: UrlRule | undefined = param
      ? { param }
      : at >= 0
        ? `^${escapeRegex(path.slice(0, at))}(${pattern})${escapeRegex(path.slice(at + order.number.length))}/?$`
        : undefined;
    // The page's own address, with long numbers allowed to change.
    const thisPage = pathRule(path);
    file.orders = {
      ...cartOrders,
      idPattern: pattern,
      example: order.number,
      detail: [
        idInUrl
          ? typeof idInUrl === 'string'
            ? idInUrl
            : { param: idInUrl.param, path: `^${escapeRegex(path)}$` }
          : thisPage,
      ],
      ...(idInUrl ? { idInUrl: [idInUrl] } : {}),
      idInText: `${words}(${pattern})\\b`,
      // The cart's rows and quantity, and the order's: each kind of page finds its own.
      ...(order.rows?.length || cart
        ? { rows: [...(order.rows ?? []), ...(cart?.rows ?? [])] }
        : {}),
      ...(order.quantity?.length || cart?.quantity?.length
        ? { quantity: [...(order.quantity ?? []), ...(cart?.quantity ?? [])] }
        : {}),
    };
  }
  return file as StoreFileDraft;
}
function storeFileText(): string {
  const file = storeFile();
  return (
    `// ${file.name}: made with Teach this store. To change it by hand, download the store\n` +
    `// template (Settings → Stores), which explains every field.\n` +
    `${JSON.stringify(file, null, 2)}\n`
  );
}

/** Runs a step, showing what went wrong instead of leaving the panel stuck. */
async function busy(work: () => Promise<unknown>) {
  try {
    await work();
  } catch (e) {
    draw('', errorText(e));
  }
}

function fieldRows(): string {
  const d = draft!;
  const second = productIndex(d.step) === 1;
  const page = d.pages[productIndex(d.step)];
  return FIELDS.map(([name, label]) => {
    const field = d.fields[name];
    const auto = name === 'image' ? '' : page?.auto?.[name];
    const value = field ? (second ? field.value2 : field.value) : '';
    const shown = value
      ? `<span>${esc(value.slice(0, 80))}</span>`
      : field && second
        ? '<span class="field-error">Not found here. Pick it again on this page.</span>'
        : auto
          ? `<span>${esc(auto.slice(0, 80))}</span> <span class="muted">(found automatically)</span>`
          : '<span class="muted">Not found yet</span>';
    return /* HTML */ `
      <li>
        <strong>${label}</strong>
        ${shown}
        <button type="button" class="small secondary" data-teach="pick" data-field="${name}">
          ${field && second ? 'Pick again' : 'Pick'}
        </button>
      </li>
    `;
  }).join('');
}
/** The ID's row, like the fields': picked on the page. */
function idRow(): string {
  const page = draft!.pages[productIndex(draft!.step)];
  if (!page) return '';
  const id = page.shown?.id;
  return /* HTML */ `
    <li class="teach-id">
      <strong>Product ID</strong>
      ${id ? `<span>${esc(id)}</span>` : '<span class="muted">Not picked yet</span>'}
      <button type="button" class="small secondary" data-teach="pick-id">
        ${id ? 'Pick again' : 'Pick'}
      </button>
    </li>
  `;
}
/**
 * The kind of ID, chosen at save. Only kinds both picked IDs fit are offered (barcodes and ISBNs
 * anywhere; a store's own kind only on that store), the first preselected.
 */
function idTypeChoice(): string {
  const d = draft!;
  const types = matchingIdTypes(d.ids, d.pages[0].url.hostname.replace(/^www\./, ''));
  const chosen = d.idType ?? types[0]?.id ?? '';
  const option = (value: string, label: string) =>
    `<option value="${esc(value)}" ${value === chosen ? 'selected' : ''}>${esc(label)}</option>`;
  return /* HTML */ `
    <label>
      Kind of ID
      <select id="teach-id-type">
        ${types
          .map((t) => option(t.id, t.hosts ? `${t.name} (${t.hosts[0]})` : `${t.name} (barcode)`))
          .join('')}
        ${option('', "This store's own ID")}
      </select>
    </label>
    <p class="muted">
      Only kinds both IDs fit are listed. Barcodes are checked strictly, check digit and all, and
      match the same product at other stores in OQM.
    </p>
  `;
}
/** Draws the panel for the current step, with a message (or an error). */
function draw(message: string, error = '') {
  const d = draft;
  if (!d) return;
  const step = (n: number, title: string) => `<h3>Step ${n} of 4 · ${title}</h3>`;
  // On both product pages: put the product in the cart, for step 4's cart test.
  const addToCart = /* HTML */ `
    <div class="teach-callout">
      <p>
        <strong>Before you click Next, add this product to your cart.</strong>
        Across your two products:
      </p>
      <ul>
        <li>
          Change the
          <strong>quantity</strong>
          on one of them to 2 or more (required).
        </li>
        <li>
          Change the
          <strong>color, size</strong>
          or another option on one of them, if it has any (optional).
        </li>
      </ul>
      <p class="muted">It can be the same product for both, or a different one.</p>
    </div>
  `;
  let body = '';
  if (d.step === 1) {
    const order = d.order;
    body = /* HTML */ `
      ${step(1, "An order's details page")}
      <div class="teach-callout">
        <p>
          <strong>This step needs a real order.</strong>
          Any order you placed before works, so you don't need to buy anything. Orders read while
          you teach are not added to the purchase inbox or OQM.
        </p>
      </div>
      <p class="muted">
        In your account on the store, open one order's details page, not the list of orders. Then
        pick its order number, click the product's name in one of its lines, and pick that line's
        quantity.
      </p>
      <div class="actions">
        <button type="button" class="secondary" data-teach="order-number">
          Pick the order number
        </button>
        <button
          type="button"
          class="secondary"
          data-teach="order-line"
          ${order?.number ? '' : 'disabled'}
        >
          Pick one order line
        </button>
        <button
          type="button"
          class="secondary"
          data-teach="order-quantity"
          ${order?.rows?.length ? '' : 'disabled'}
        >
          Pick its quantity
        </button>
      </div>
      ${order?.number
        ? `<p>Order number: ${esc(order.number)}${order.line ? ` · line: ${esc(order.line)}` : ''}</p>`
        : ''}
      <div class="actions">
        <button type="button" data-teach="next" ${order?.number ? '' : 'disabled'}>Next</button>
      </div>
    `;
  } else if (d.step < 4) {
    const index = productIndex(d.step);
    const ready = !!d.pages[index];
    body = /* HTML */ `
      ${d.step === 2 ? step(2, 'A product page') : step(3, 'A different product page')}
      <p class="muted">
        ${d.step === 2
          ? 'In this tab, open one of the products in that order, then click Read this page. Pick the product ID, then check each part below. Pick any that are wrong or missing: click Pick, then click that part of the page.'
          : 'In this tab, open a second product from the same store as shown below, then click Read this page and pick its ID. The extension checks your other picks work there too.'}
      </p>
      ${d.step === 3
        ? /* HTML */ `
            <div class="teach-callout">
              <ol>
                <li>
                  Go to the store's
                  <strong>homepage</strong>
                  .
                </li>
                <li>
                  Open a product from a
                  <strong>completely different department</strong>
                  and brand.
                </li>
              </ol>
              <p>
                Not the same kind of product, and not one listed next to the first. If you can, pick
                one on sale if the first one wasn't, or the other way around.
              </p>
            </div>
          `
        : ''}
      <div class="actions"><button type="button" data-teach="read">Read this page</button></div>
      ${ready ? `<ul class="teach-fields">${idRow()}${fieldRows()}</ul>${addToCart}` : ''}
      <div class="actions">
        ${ready
          ? `<button type="button" data-teach="next" ${d.pages[index]?.shown ? '' : 'disabled'}>Next</button>`
          : ''}
        <button type="button" class="secondary" data-teach="back">Back</button>
      </div>
    `;
  } else {
    const cart = d.cart;
    body = /* HTML */ `
      ${step(4, 'Your cart, then save')}
      ${d.fromUrl
        ? /* HTML */ `
            <p class="muted">
              Open your cart in this tab, with both products in it and one quantity changed to 2 or
              more. Then pick two of its products, and the quantity you changed.
            </p>
            <div class="actions">
              <button type="button" class="secondary" data-teach="cart-rows">
                Pick two products in the cart
              </button>
              <button
                type="button"
                class="secondary"
                data-teach="cart-quantity"
                ${cart ? '' : 'disabled'}
              >
                Pick the quantity you changed
              </button>
            </div>
            ${cart
              ? `<p>${cart.count} product${cart.count === 1 ? '' : 's'} found in the cart${cart.amount ? ` · quantity ${cart.amount}` : ''}.</p>`
              : ''}
          `
        : /* HTML */ `
            <p class="muted">
              This store's addresses don't show the product ID, so its cart and orders can't be
              read. Its product pages will still be read.
            </p>
          `}
      <h4>Check the addresses</h4>
      <p class="muted">
        The store's pages are known by their addresses (… is any text, # any number):
      </p>
      <ul class="teach-addresses">
        ${addressList(storeFile())}
      </ul>
      <p class="muted">
        To check, open any page of the store in this tab, such as another product or order, and see
        what it would be read as.
      </p>
      <div class="actions">
        <button type="button" class="secondary" data-teach="check-page">Check this page</button>
      </div>
      <h4>Save</h4>
      <label>
        Store name
        <input id="teach-name" value="${esc(d.name)}" maxlength="80" />
      </label>
      ${idTypeChoice()}
      <div class="actions">
        <button type="button" data-teach="save">Save store</button>
        <button type="button" class="secondary" data-teach="download">Download file</button>
        <button type="button" class="secondary" data-teach="back">Back</button>
      </div>
    `;
  }
  // After a pick: the value may be only part of what was meant (just the "$" of a price).
  const adjust = adjusting
    ? /* HTML */ `
        <div class="actions teach-adjust">
          <span class="muted">Not the whole thing, or too much?</span>
          <button
            type="button"
            class="small secondary"
            data-teach="wider"
            ${adjusting.wider ? '' : 'disabled'}
          >
            Wider
          </button>
          <button
            type="button"
            class="small secondary"
            data-teach="narrower"
            ${adjusting.narrower ? '' : 'disabled'}
          >
            Narrower
          </button>
        </div>
      `
    : '';
  panel.innerHTML = /* HTML */ `
    <p class="teach-status" role="status">${esc(message)}</p>
    <p class="field-error" role="alert">${esc(error)}</p>
    ${adjust} ${body}
    <div class="actions">
      <button type="button" class="link-button" data-teach="close">Stop teaching</button>
    </div>
  `;
}

/** Handles the panel's buttons. Saving asks for the store's sites straight from the click. */
export function teachClick(event: Event) {
  const button = (event.target as Element).closest<HTMLButtonElement>('[data-teach]');
  if (!button || !draft) return;
  const d = draft;
  const action = button.dataset.teach;
  // Kept before any button redraws the panel, so the choice survives picking extras first.
  d.idType = panel.querySelector<HTMLSelectElement>('#teach-id-type')?.value ?? d.idType;
  // Wider and Narrower belong to the latest pick only.
  if (action !== 'wider' && action !== 'narrower') adjusting = null;
  if (action === 'close') {
    stopTeach();
    return onClose();
  }
  if (action === 'back') {
    d.step = d.step === 4 ? 3 : d.step === 3 ? 2 : 1;
    return draw('');
  }
  if (action === 'save' || action === 'download') {
    d.name = (panel.querySelector<HTMLInputElement>('#teach-name')?.value ?? d.name).trim();
    let text: string;
    let origins: string[];
    try {
      finishCart();
      finishOrder();
      text = storeFileText();
      const store = checkImport(parseStoreFile(text));
      origins = [...store.matchPatterns, ...store.imagePatterns];
    } catch (e) {
      return draw('', errorText(e));
    }
    if (action === 'download') {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${d.pages[0].url.hostname.replace(/^www\./, '')}.jsonc`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return draw('File downloaded. Import it in Settings → Stores, or share it.');
    }
    const allowed = askAccess(origins, { text, name: d.name });
    return void busy(async () => {
      if (!(await allowed))
        throw new Error('The store needs the extension to be allowed on its site.');
      const { replaced } = await rpc('STORE_IMPORT', { text });
      draw(`${d.name} ${replaced ? 'updated' : 'saved'}. Reload its tabs to start using it.`);
    });
  }
  void busy(async () => {
    if (action === 'read') return readPage();
    if (action === 'check-page') {
      const page = await inPage<{ url: string }>({ type: 'TEACH_PAGE' });
      const url = new URL(page.url);
      return draw(`${url.hostname}${url.pathname}: ${pageKindOf(storeFile(), url)}.`);
    }
    if (action === 'pick') return pickField(button.dataset.field as FieldName);
    if (action === 'pick-id') return pickId();
    if (action === 'next' && d.step === 1) {
      finishOrder();
      d.step = 2;
      return draw(
        "Order details done. Now open one of that order's products in this tab, then click Read this page.",
      );
    }
    if (action === 'next' && d.step === 2) {
      if (!d.fields.title && !d.pages[0].auto?.title)
        throw new Error("Pick the product's name first.");
      d.step = 3;
      return draw(
        "Now go to the store's homepage and open a product from a completely different department.",
      );
    }
    if (action === 'next' && d.step === 3) return finishProductPages();
    if (action === 'cart-rows') return pickCartRows();
    if (action === 'cart-quantity') return pickCartQuantity();
    if (action === 'order-number') return pickOrderNumber();
    if (action === 'order-line') {
      // Product addresses aren't known yet, so the line is found from the product link clicked.
      const picked = await pickOnPage({
        what: 'line',
        prompt: "Click the product's name in one line of the order",
      });
      if (!picked) return draw('Cancelled.');
      if (!picked.link)
        throw new Error("Click the product's name, where it links to the product's page.");
      d.order!.rows = picked.xpaths;
      d.order!.line = picked.value;
      d.order!.link = picked.link;
      return draw(
        picked.xpaths.length
          ? 'Order line picked.'
          : 'That line has no name the extension can use; each product link will be read instead.',
      );
    }
    if (action === 'order-quantity') {
      const picked = await pickOnPage({
        what: 'element',
        kind: 'number',
        prompt: 'Click the quantity in that line',
        scope: d.order!.rows,
      });
      if (!picked) return draw('Cancelled.');
      return adjustable(picked, (p) => {
        d.order!.quantity = p.xpaths;
        draw(`Quantity picked: ${p.value}.`);
      });
    }
    if (action === 'wider' || action === 'narrower') {
      if (!adjusting) return;
      const p = await inPage<Picked>({ type: 'TEACH_ADJUST', step: action === 'wider' ? 1 : -1 });
      Object.assign(adjusting, { wider: !!p.wider, narrower: !!p.narrower });
      return adjusting.use(p);
    }
  });
}
