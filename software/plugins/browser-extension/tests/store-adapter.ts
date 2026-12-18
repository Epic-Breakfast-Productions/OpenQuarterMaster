import { adapters } from '../src/adapters';

/** A built-in store's page reader, by its ID in src/stores/<store>.jsonc. */
export function storeAdapter(id: string) {
  const adapter = adapters.find((a) => a.id === id);
  if (!adapter) throw new Error(`No store ${id}.`);
  return adapter;
}
