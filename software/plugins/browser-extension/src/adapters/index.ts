import { BUILT_IN_FILES } from './built-in';
import { aliexpressReader } from './custom/aliexpress';
import { amazonReader } from './custom/amazon';
import { ebayReader } from './custom/ebay';
import { FileAdapter, type CustomReader } from './file-adapter';
import type { SiteAdapter } from './site-adapter';
import type { StoreFile } from './store-file';
import { replaceImported, stores } from './stores';

export { siteFor, stores } from './stores';

/** Readers for stores whose pages a store file can't describe; a built-in file names its one. */
const CUSTOM_READERS: Record<string, CustomReader> = {
  amazon: amazonReader,
  ebay: ebayReader,
  aliexpress: aliexpressReader,
};
function fileAdapter(file: StoreFile): FileAdapter {
  const custom = file.reader ? CUSTOM_READERS[file.reader] : undefined;
  if (file.reader && !custom) throw new Error(`No custom reader named ${file.reader}.`);
  return new FileAdapter(file, custom);
}

/**
 * Every supported store's page readers, used by the content script: the built-in stores, then
 * any imported in Settings → Stores. Same order as `stores` in ./stores.ts.
 */
export const adapters: SiteAdapter[] = BUILT_IN_FILES.map(fileAdapter);

/** Uses these imported store files from now on, for reading pages and for store metadata. */
export function useImportedAdapters(files: StoreFile[]) {
  const added = files.map(fileAdapter);
  replaceImported(adapters, added);
  replaceImported(stores, added);
}

/** The adapter for a page, or undefined for unsupported (or unparseable) URLs. */
export const adapterFor = (url: URL | null) =>
  url ? adapters.find((a) => a.matches(url)) : undefined;
