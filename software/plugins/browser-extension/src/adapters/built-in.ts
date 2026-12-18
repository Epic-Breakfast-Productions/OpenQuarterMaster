import aliexpress from '../stores/aliexpress.jsonc';
import amazon from '../stores/amazon.jsonc';
import ebay from '../stores/ebay.jsonc';
import homeDepot from '../stores/home-depot.jsonc';
import lowes from '../stores/lowes.jsonc';
import target from '../stores/target.jsonc';
import temu from '../stores/temu.jsonc';
import walmart from '../stores/walmart.jsonc';
import { parseStoreFile } from './store-file';

/**
 * The stores that ship with the extension, from their files in src/stores. To add one, add its
 * file there and list it here; the manifest, background checks, sidebar and receipt form all
 * read this list, and tests/site-contract.test.ts checks every store automatically.
 */
export const BUILT_IN_FILES = [
  amazon,
  ebay,
  homeDepot,
  lowes,
  aliexpress,
  walmart,
  target,
  temu,
].map((text) => parseStoreFile(text, true));
