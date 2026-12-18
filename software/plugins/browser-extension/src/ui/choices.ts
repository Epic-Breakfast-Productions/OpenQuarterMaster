// Choices shared by the sidebar's forms and the full page: database dropdown options and the
// names of identifier (code) types.
import type { Block, Database } from '../messages';
import { esc } from './rpc';

export type { Block, Database };
/** A database dropdown's options: `blank` (no database) first, then each database. */
export const databaseChoices = (databases: Database[], current: string, blank: string) =>
  `<option value="">${esc(blank)}</option>` +
  databases
    .map(
      (db) =>
        `<option value="${esc(db.name)}" ${db.name === current ? 'selected' : ''}>${esc(db.displayName || db.name)}</option>`,
    )
    .join('');

/** Each identifier type, as people know it. */
export const TYPE_NAMES: Record<string, string> = {
  UPC_A: 'UPC-A',
  UPC_E: 'UPC-E',
  EAN_8: 'EAN-8',
  EAN_13: 'EAN-13',
  GTIN_14: 'GTIN-14',
  ISBN_10: 'ISBN-10',
  ISBN_13: 'ISBN-13',
  GENERIC: 'Other code',
};
