import { DEFAULT_SETTINGS, type State } from './domain';
export const initStorage = async () => {
  // Amazon content scripts must not be able to read stored credentials or orders.
  // Firefox has no setAccessLevel: storage.session is closed to content scripts by default,
  // but storage.local (including a remembered session) is readable by the extension's own
  // content script there.
  await chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });
  await chrome.storage.session.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });
  await moveToPublicClient();
};
/** Runs once: removes the client secret and sign-in saved for an earlier Keycloak client. */
async function moveToPublicClient() {
  const { publicClient, state } = await chrome.storage.local.get<{
    publicClient?: boolean;
    state?: State;
  }>(['publicClient', 'state']);
  if (publicClient) return;
  await chrome.storage.local.remove(['savedCredential', 'clientSecret', 'userSignIn']);
  await chrome.storage.session.remove(['credentials', 'tokenCache']);
  if (state) {
    state.settings.clientId = DEFAULT_SETTINGS.clientId;
    await saveState(state);
  }
  await chrome.storage.local.set({ publicClient: true });
}
export async function readState(): Promise<State> {
  const { state } = await chrome.storage.local.get<{ state?: State }>('state');
  if (!state) return { settings: { ...DEFAULT_SETTINGS }, purchases: {}, mappings: {} };
  // The server address always starts as the default; an empty one saved earlier is filled in.
  state.settings.origin ||= DEFAULT_SETTINGS.origin;
  // Settings saved before the realm and client ID were fixed may name different ones.
  state.settings.realm = DEFAULT_SETTINGS.realm;
  state.settings.clientId = DEFAULT_SETTINGS.clientId;
  return state;
}
export async function saveState(state: State): Promise<void> {
  await chrome.storage.local.set({ state });
}
/**
 * Where Keycloak sends the browser after sign-in. Opera documents only launchWebAuthFlow from the
 * identity API, so without getRedirectURL the address is built from the extension's ID.
 */
export const redirectAddress = (): string =>
  chrome.identity?.getRedirectURL?.() ?? `https://${chrome.runtime.id}.chromiumapp.org/`;
/** A sign-in through Keycloak's page, kept as its refresh token. */
export type Credential = { key: string; clientId: string; refreshToken: string };
/** A remembered sign-in on disk. Its token is encrypted; see sealingKey. */
type SavedCredential = {
  key: string;
  clientId: string;
  iv: string;
  sealedToken: string;
};
/** Leaves out the client ID so orders saved under an earlier client still use this session. */
export const credentialKey = (s: { origin: string; realm: string }) => `${s.origin}|${s.realm}`;

/** Runs one request against the extension's own key database, which websites cannot open. */
function keyDatabase<T>(
  mode: IDBTransactionMode,
  run: (keys: IDBObjectStore) => IDBRequest,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('oqm-keys', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('keys');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const request = run(db.transaction('keys', mode).objectStore('keys'));
      request.onsuccess = () => resolve(request.result as T);
      request.onerror = () => reject(request.error);
      db.close();
    };
  });
}
let sealing: Promise<CryptoKey> | undefined;
/**
 * The key that encrypts a remembered sign-in. The browser makes it non-extractable: scripts can
 * use it here but never read it out, so a copy of the extension's storage alone (a backup, sync,
 * or another extension's bug) gives no usable token.
 */
function sealingKey(): Promise<CryptoKey> {
  sealing ??= (async () => {
    const saved = await keyDatabase<CryptoKey | undefined>('readonly', (keys) =>
      keys.get('sealing'),
    );
    if (saved) return saved;
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ]);
    await keyDatabase('readwrite', (keys) => keys.put(key, 'sealing'));
    return key;
  })();
  return sealing;
}
const toBase64 = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function seal(credential: Credential): Promise<SavedCredential> {
  const { key, clientId } = credential;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await sealingKey(),
    new TextEncoder().encode(credential.refreshToken),
  );
  return {
    key,
    clientId,
    iv: toBase64(iv),
    sealedToken: toBase64(sealed),
  };
}
/** The remembered sign-in, or undefined if it can no longer be opened (then it is removed). */
async function unseal(saved: SavedCredential): Promise<Credential | undefined> {
  try {
    const token = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(saved.iv) },
      await sealingKey(),
      fromBase64(saved.sealedToken),
    );
    const { key, clientId } = saved;
    const text = new TextDecoder().decode(token);
    return { key, clientId, refreshToken: text };
  } catch {
    await chrome.storage.local.remove('savedCredential');
    return undefined;
  }
}
async function savedCredential(): Promise<SavedCredential | undefined> {
  const { savedCredential } = await chrome.storage.local.get<{
    savedCredential?: SavedCredential & { refreshToken?: string };
  }>('savedCredential');
  // Saved unencrypted by an earlier version: encrypt it now.
  if (savedCredential?.refreshToken) {
    const sealed = await seal(savedCredential as Credential);
    await chrome.storage.local.set({ savedCredential: sealed });
    return sealed;
  }
  return savedCredential;
}
export async function getCredential(key: string): Promise<Credential | undefined> {
  const { credentials } = await chrome.storage.session.get<{ credentials?: Credential }>(
    'credentials',
  );
  if (credentials?.key === key) return credentials;
  const saved = await savedCredential();
  if (saved?.key !== key) return undefined;
  // Opened once per browser session, then kept in memory-only session storage like a new sign-in.
  const opened = await unseal(saved);
  if (opened) await chrome.storage.session.set({ credentials: opened });
  return opened;
}
export const isRemembered = async (key: string) => (await savedCredential())?.key === key;
export async function saveCredential(credential: Credential, remember: boolean): Promise<void> {
  await chrome.storage.session.set({ credentials: credential });
  if (remember) await chrome.storage.local.set({ savedCredential: await seal(credential) });
  else await chrome.storage.local.remove('savedCredential');
}
/** Keycloak replaces the refresh token on each use; it is kept wherever the old one was. */
export async function replaceRefreshToken(credential: Credential): Promise<void> {
  await saveCredential(credential, await isRemembered(credential.key));
}
