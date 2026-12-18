import { afterEach, expect, it, vi } from 'vitest';
import { initStorage, readState, redirectAddress } from '../src/store';

afterEach(() => vi.unstubAllGlobals());

it('uses the redirect address the browser provides', () => {
  vi.stubGlobal('chrome', {
    runtime: { id: 'abc' },
    identity: { getRedirectURL: () => 'https://hash.extensions.allizom.org/' },
  });
  expect(redirectAddress()).toBe('https://hash.extensions.allizom.org/');
});

it('builds the redirect address from the extension ID when the browser has no helper', () => {
  vi.stubGlobal('chrome', { runtime: { id: 'abc' }, identity: {} });
  expect(redirectAddress()).toBe('https://abc.chromiumapp.org/');
  vi.stubGlobal('chrome', { runtime: { id: 'abc' } });
  expect(redirectAddress()).toBe('https://abc.chromiumapp.org/');
});

it('deletes the client secret and sign-in saved for the earlier Keycloak client, once', async () => {
  const local: Record<string, unknown> = {
    clientSecret: { iv: 'a', sealed: 'b' },
    savedCredential: { key: 'k' },
    userSignIn: true,
  };
  const remove = vi.fn(async (keys: string[]) => keys.forEach((key) => delete local[key]));
  vi.stubGlobal('chrome', {
    storage: {
      local: { get: async () => local, set: async (v: object) => Object.assign(local, v), remove },
      session: { remove: async () => {} },
    },
  });
  await initStorage();
  expect(local).toEqual({ publicClient: true });
  await initStorage();
  expect(remove).toHaveBeenCalledTimes(1);
});

it('always has a server address: the default one until another is saved', async () => {
  const saved = (state?: object) =>
    vi.stubGlobal('chrome', { storage: { local: { get: async () => ({ state }) } } });
  saved();
  expect((await readState()).settings.origin).toBe('https://10.1.6.27');
  saved({ settings: { origin: '' } });
  expect((await readState()).settings.origin).toBe('https://10.1.6.27');
  saved({ settings: { origin: 'https://other.example.com' } });
  expect((await readState()).settings.origin).toBe('https://other.example.com');
});
