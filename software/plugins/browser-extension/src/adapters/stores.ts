import {
  isPrivateHost,
  NamedStore,
  webStoreFor,
  webStoreFromSource,
} from '../recognition/web-store';
import { BUILT_IN_FILES } from './built-in';
import { FileStore } from './file-store';
import type { Store } from './site-adapter';
import { parseStoreFile, type StoreFile } from './store-file';

/**
 * Every supported store's metadata: the built-in stores, then any imported in Settings → Stores,
 * in the same order as `adapters` in ./index.ts. The background worker and extension pages
 * import this list, so their bundles leave out the page readers (tests/site-contract.test.ts
 * checks that the two lists match).
 */
export const stores: Store[] = BUILT_IN_FILES.map((file) => new FileStore(file));
const BUILT_IN_COUNT = stores.length;

/** Replaces the imported stores at the end of a store list with `added`. */
export function replaceImported<T>(list: T[], added: T[]) {
  list.splice(BUILT_IN_COUNT, list.length, ...added);
}
/** Uses these imported store files from now on (in this page or worker only). */
export const useImportedStores = (files: StoreFile[]) =>
  replaceImported(
    stores,
    files.map((file) => new FileStore(file)),
  );
/** The stores imported in Settings → Stores, after the built-in ones. */
export const importedStores = () => stores.slice(BUILT_IN_COUNT);
/**
 * The imported store files saved in the extension's state (their text, as imported). A file an
 * update no longer accepts is skipped, rather than stopping every other store from working.
 */
export function readStoreFiles(texts: unknown): StoreFile[] {
  const files: StoreFile[] = [];
  for (const text of Array.isArray(texts) ? texts : []) {
    try {
      // Checked again each time: a restored backup's files were never imported here.
      files.push(checkImport(parseStoreFile(text)).file);
    } catch {
      /* Shown as unreadable on the Stores page, where it can be removed. */
    }
  }
  return files;
}
/** The store a saved file is for, or undefined when it can't be read. */
export function storeIdOf(text: string): string | undefined {
  try {
    return checkImport(parseStoreFile(text)).id;
  } catch {
    return undefined;
  }
}

/**
 * Throws a readable message when an imported store file can't be used: a host that belongs to a
 * built-in store or a local network, or links that lead off the store's own site.
 */
export function checkImport(file: StoreFile): FileStore {
  const store = new FileStore(file);
  for (const raw of file.hosts) {
    const host = raw.replace(/^\*\./, '');
    const url = new URL(`https://${host}/`);
    const builtIn = stores.slice(0, BUILT_IN_COUNT).find((s) => s.matches(url));
    if (builtIn)
      throw new Error(`${host} is already built in, as ${builtIn.name}. (Error FILE-06)`);
    if (isPrivateHost(host))
      throw new Error(`${host} is a local network address, not an online store. (Error FILE-06)`);
  }
  for (const [field, link] of [
    ['productId.link', file.productId.link],
    ['orders.link', file.orders?.link],
  ] as const) {
    if (!link) continue;
    let url: URL | null = null;
    try {
      url = new URL(link.replaceAll('{id}', 'x'));
    } catch {
      /* Reported below. */
    }
    if (!url || !store.matches(url))
      throw new Error(
        `${field} must be a link on one of this store's own websites. (Error FILE-06)`,
      );
  }
  return store;
}

/** The store for a page: a supported one, any other public HTTPS site, or undefined. */
export const storeFor = (url: URL | null): Store | undefined =>
  url ? (stores.find((s) => s.matches(url)) ?? webStoreFor(url)) : undefined;

/**
 * The store someone typed: a listed one by name or website, any other by its website or a link to
 * it, or else just its name. Undefined when blank, or for a link that isn't to a public website.
 */
export function storeFromText(typed: string): Store | undefined {
  const value = typed.trim().replace(/\s+/g, ' ');
  if (/^https?:\/\//i.test(value) || /^[^\s/]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(value)) {
    try {
      const url = new URL(`https://${value.replace(/^https?:\/\//i, '')}`);
      const www = new URL(`https://www.${url.hostname.replace(/^www\./, '')}/`);
      return stores.find((s) => s.matches(url) || s.matches(www)) ?? webStoreFor(url);
    } catch {
      return undefined;
    }
  }
  const listed = stores.find((s) => s.name.toLowerCase() === value.toLowerCase());
  return listed ?? (value ? new NamedStore(value.slice(0, 60)) : undefined);
}

/**
 * An order number or product ID as its store writes it. People may type one with or without its
 * dashes, spaces and #, or in lower case; `example` shows where the store's own dashes go.
 */
export function typedId(typed: string, pattern: { test(id: string): boolean }, example = '') {
  const value = typed.trim();
  const plain = value.replace(/[\s#-]/g, '').toUpperCase();
  let next = 0;
  const dashed = example.replace(/[^-]/g, () => plain[next++] ?? '') + plain.slice(next);
  const forms = [value, value.toUpperCase(), plain, dashed];
  return forms.find((id) => pattern.test(id)) ?? value;
}

/** The store that produced a stored product or receipt (its `source`). */
export function siteFor(source: string): Store {
  const site = stores.find((s) => s.id === source) ?? webStoreFromSource(String(source));
  if (!site)
    throw new Error(
      `The store "${String(source).slice(0, 60)}" is no longer set up. Import its store file again on the Stores page. (Error PAGE-06)`,
    );
  return site;
}

/** "an Amazon" or "a Lowe's": the name with the article it needs. */
export const withArticle = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
