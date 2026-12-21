import { type InventoryItem, type Settings, type StorageBlock } from '../domain';

export class ApiError extends Error {
  constructor(
    message: string,
    public status = 0,
    public uncertain = false,
  ) {
    super(message);
  }
}
export type TokenProvider = () => Promise<string>;
/** A group of OQM's units, such as Length, for the new item form's Unit choice. */
export type UnitGroup = { group: string; units: { value: string; label: string }[] };
/** One stored entry of an item, as OQM lists them in a storage block. */
export type StoredEntry = { id?: string; attributes?: Record<string, string> };
/**
 * OQM's explanation of a rejected (HTTP 400) request, shortened. Only 400 bodies are shown: they
 * describe the extension's own request, which holds no secrets.
 */
async function rejectionReason(response: Response): Promise<string> {
  const body = await response.text().catch(() => '');
  let reason = body;
  try {
    const data = JSON.parse(body);
    reason = data.displayMessage ?? data.message ?? data.title ?? data.error ?? body;
  } catch {
    /* Plain-text reason. */
  }
  reason = String(reason).replace(/\s+/g, ' ').trim().slice(0, 300);
  // What OQM says when it couldn't read the request at all. It never says which part.
  if (reason.startsWith('Unknown client error'))
    return ' It couldn’t read what the extension sent, and didn’t say which part. This is a problem in the extension, not something you entered wrong.';
  return reason ? ` ${reason}` : '';
}
/** What a request was for, to say which step of adding something OQM refused. */
function refusedStep(path: string, method: string): string {
  if (method === 'GET') return 'a search';
  if (path.includes('/stored')) return 'the stock change';
  if (path.includes('/media/')) return 'the picture';
  if (path.includes('/storage-block')) return 'the new storage block';
  return method === 'POST' ? 'the new item' : 'the change to the item';
}
/** What an OQM HTTP error means for the person, with its code. */
async function statusMessage(response: Response, step: string): Promise<string> {
  const { status } = response;
  if (status === 401)
    return 'Your sign-in has expired or was signed out. Log in again in Connection settings. (Error SIGN-02)';
  if (status === 403)
    return "Your OQM account isn't allowed to do this in this database. Ask your OQM administrator for access. (Error OQM-01)";
  if (status === 400)
    return `OQM refused ${step}.${await rejectionReason(response)} (Error OQM-02)`;
  if (status === 404)
    return "OQM couldn't find that item, storage block or database. It may have been deleted. Refresh and try again. (Error OQM-03)";
  if (status >= 500)
    return `The OQM server had a problem (HTTP ${status}). Try again in a few minutes. (Error OQM-04)`;
  return `OQM gave an unexpected answer (HTTP ${status}). (Error OQM-05)`;
}
const INVALID_ITEM =
  "That OQM item ID isn't valid. Refresh and choose the item again. (Error OQM-08)";
const INVALID_BLOCK =
  "That storage block ID isn't valid. Refresh and choose the storage block again. (Error OQM-08)";
/**
 * The OQM calls the extension makes. It never deletes OQM items, only stock: removing an order
 * subtracts its stock. Don't add a call that deletes an item.
 */
export class OqmClient {
  // Injecting fetch and token lookup keeps HTTP tests independent of Chrome.
  // The default wraps fetch: Chrome throws "Illegal invocation" if fetch is
  // called as a method of another object (this.fetcher(...)).
  constructor(
    readonly settings: Settings,
    private token: TokenProvider,
    private fetcher: typeof fetch = (input, init) => fetch(input, init),
  ) {}
  async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    let response: Response;
    let token: string;
    try {
      token = await this.token();
    } catch (e) {
      throw new ApiError(
        e instanceof Error
          ? e.message
          : "Your sign-in couldn't be renewed. Log in again. (Error SIGN-03)",
        401,
      );
    }
    try {
      response = await this.fetcher(`${this.settings.origin}/core/api/api/v1${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
      });
    } catch (e) {
      throw new ApiError(
        (e as Error)?.name === 'TimeoutError'
          ? 'The OQM server took more than 12 seconds to answer. Wait a minute and try again. (Error CONN-07)'
          : "Can't reach the OQM server. Check that you're on the server's network or VPN, and that your browser trusts the server's certificate. (Error CONN-01)",
        0,
        method !== 'GET',
      );
    }
    if (!response.ok)
      throw new ApiError(
        await statusMessage(response, refusedStep(path, method)),
        response.status,
        method !== 'GET' && response.status >= 500,
      );
    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiError(
        "OQM's answer couldn't be read. Check the server address, then try again. (Error OQM-06)",
        response.status,
        method !== 'GET',
      );
    }
  }
  private get inventory(): string {
    if (!this.settings.database)
      throw new ApiError(
        'No database chosen. Choose one in the sidebar’s quick settings or in Connection settings. (Error DB-01)',
      );
    return `/db/${encodeURIComponent(this.settings.database)}/inventory`;
  }
  private get items(): string {
    return `${this.inventory}/item`;
  }
  databases(): Promise<{ name: string; displayName: string }[]> {
    return this.request('/inventory/manage/db');
  }
  self(): Promise<{ name: string }> {
    return this.request('/interacting-entity/self');
  }
  async search(name: string): Promise<InventoryItem[]> {
    const result = await this.request<{ results: InventoryItem[] }>(
      `${this.items}?name=${encodeURIComponent(name)}&pageSize=100&pageNum=1&sortBy=name&sortType=ASCENDING`,
    );
    return result.results ?? [];
  }
  /**
   * Every item in the database, a page of 100 at a time, up to `maxPages` pages.
   * TODO: OQM's item search may be able to find items by identifier directly; if it can, use
   * that in findByIdentifiers (src/oqm/catalog.ts) instead of listing every item.
   */
  async allItems(maxPages = 50): Promise<InventoryItem[]> {
    const items: InventoryItem[] = [];
    for (let page = 1; page <= maxPages; page++) {
      const result = await this.request<{ results: InventoryItem[] }>(
        `${this.items}?pageSize=100&pageNum=${page}&sortBy=name&sortType=ASCENDING`,
      );
      items.push(...(result.results ?? []));
      if ((result.results ?? []).length < 100) return items;
    }
    throw new ApiError(
      `This database has more than ${maxPages * 100} items, too many to check for matching codes. Use Search OQM to find the item by name. (Error OQM-07)`,
    );
  }
  getItem(id: string): Promise<InventoryItem> {
    if (!/^[a-f\d]{24}$/i.test(id)) throw new ApiError(INVALID_ITEM);
    return this.request(`${this.items}/${id}`);
  }
  getStorageBlock(id: string): Promise<StorageBlock> {
    if (!/^[a-f\d]{24}$/i.test(id)) throw new ApiError(INVALID_BLOCK);
    return this.request(`${this.inventory}/storage-block/${id}`);
  }
  async storageBlocks(): Promise<StorageBlock[]> {
    const result = await this.request<{ results: StorageBlock[] }>(
      `${this.inventory}/storage-block?pageSize=100&pageNum=1`,
    );
    return result.results ?? [];
  }
  createStorageBlock(label: string): Promise<StorageBlock> {
    return this.request(`${this.inventory}/storage-block`, 'POST', {
      label,
      keywords: [],
      attributes: {},
      imageIds: [],
      attachedFiles: [],
    });
  }
  /** Adds an amount of the item to a storage block, creating its stock record there if needed. */
  addStock(itemId: string, blockId: string, value: number, unit: string): Promise<unknown> {
    if (!/^[a-f\d]{24}$/i.test(itemId)) throw new ApiError(INVALID_ITEM);
    if (!/^[a-f\d]{24}$/i.test(blockId)) throw new ApiError(INVALID_BLOCK);
    return this.request(`${this.items}/${itemId}/stored/transaction`, 'POST', {
      type: 'ADD_AMOUNT',
      toBlock: blockId,
      amount: { value, unit: { string: unit }, scale: 'ABSOLUTE' },
    });
  }
  /**
   * Adds one new stored object to a storage block: an amount for Amount List items, or one
   * unique item. Unlike addStock, it carries its own prices, keywords and attributes.
   */
  addWhole(itemId: string, blockId: string, stored: Record<string, unknown>): Promise<unknown> {
    if (!/^[a-f\d]{24}$/i.test(itemId)) throw new ApiError(INVALID_ITEM);
    if (!/^[a-f\d]{24}$/i.test(blockId)) throw new ApiError(INVALID_BLOCK);
    return this.request(`${this.items}/${itemId}/stored/transaction`, 'POST', {
      type: 'ADD_WHOLE',
      toBlock: blockId,
      toAdd: stored,
    });
  }
  /** The item's stored stock in one storage block, each with its attributes (such as its order). */
  async storedInBlock(itemId: string, blockId: string): Promise<StoredEntry[]> {
    if (!/^[a-f\d]{24}$/i.test(itemId)) throw new ApiError(INVALID_ITEM);
    if (!/^[a-f\d]{24}$/i.test(blockId)) throw new ApiError(INVALID_BLOCK);
    const result = await this.request<{ results?: StoredEntry[] }>(
      `${this.items}/${itemId}/block/${blockId}/stored?pageSize=100&pageNum=1`,
    );
    return result.results ?? [];
  }
  /** All of the item's stored stock, in every storage block. */
  async storedOf(itemId: string): Promise<StoredEntry[]> {
    if (!/^[a-f\d]{24}$/i.test(itemId)) throw new ApiError(INVALID_ITEM);
    const entries: StoredEntry[] = [];
    for (let page = 1; page <= 20; page++) {
      const result = await this.request<{ results?: StoredEntry[] }>(
        `${this.items}/${itemId}/stored?pageSize=100&pageNum=${page}`,
      );
      entries.push(...(result.results ?? []));
      if ((result.results ?? []).length < 100) break;
    }
    return entries;
  }
  /** Changes one stored entry's details, such as its attributes. Its amount is not changed. */
  updateStored(itemId: string, storedId: string, body: unknown): Promise<unknown> {
    if (!/^[a-f\d]{24}$/i.test(itemId)) throw new ApiError(INVALID_ITEM);
    if (!/^[a-f\d]{24}$/i.test(storedId)) throw new ApiError(INVALID_ITEM);
    return this.request(`${this.items}/${itemId}/stored/${storedId}`, 'PUT', body);
  }
  /** The database's item categories, to choose from for a new item. */
  async categories(): Promise<{ id: string; name: string }[]> {
    const result = await this.request<{ results: { id: string; name: string }[] }>(
      `${this.inventory}/item-category?pageSize=100&pageNum=1`,
    );
    return result.results ?? [];
  }
  /**
   * The units OQM supports, grouped the way OQM groups them (such as Number or Length), to
   * choose from for a new item. Each unit's value is the string OQM stores on the item.
   */
  async units(): Promise<UnitGroup[]> {
    const result = await this.request<Record<string, unknown[]> | unknown[]>('/unit');
    const groups = Array.isArray(result) ? { Units: result } : (result ?? {});
    return Object.entries(groups)
      .map(([group, units]) => ({
        group,
        units: (Array.isArray(units) ? units : [])
          .map((unit: any) => {
            const value = typeof unit === 'string' ? unit : (unit?.string ?? unit?.symbol);
            return { value: String(value ?? ''), label: String(unit?.name ?? value ?? '') };
          })
          .filter((unit) => unit.value),
      }))
      .filter((group) => group.units.length);
  }
  /** Removes an amount of the item from a storage block. */
  subtractStock(itemId: string, blockId: string, value: number, unit: string): Promise<unknown> {
    if (!/^[a-f\d]{24}$/i.test(itemId)) throw new ApiError(INVALID_ITEM);
    if (!/^[a-f\d]{24}$/i.test(blockId)) throw new ApiError(INVALID_BLOCK);
    return this.request(`${this.items}/${itemId}/stored/transaction`, 'POST', {
      type: 'SUBTRACT_AMOUNT',
      fromBlock: blockId,
      amount: { value, unit: { string: unit }, scale: 'ABSOLUTE' },
    });
  }
  /** Removes one stored entry, with all of its amount. The item itself stays. */
  subtractWhole(itemId: string, storedId: string): Promise<unknown> {
    if (!/^[a-f\d]{24}$/i.test(itemId)) throw new ApiError(INVALID_ITEM);
    if (!/^[a-f\d]{24}$/i.test(storedId)) throw new ApiError(INVALID_ITEM);
    return this.request(`${this.items}/${itemId}/stored/transaction`, 'POST', {
      type: 'SUBTRACT_WHOLE',
      toSubtract: storedId,
    });
  }
  /** Uploads an image to OQM's media store. Attach it to an item through the item's imageIds. */
  uploadImage(
    file: Blob,
    fileName: string,
    source: string,
    description = '',
  ): Promise<{ id: string }> {
    const form = new FormData();
    form.append('file', file, fileName);
    form.append('fileName', fileName);
    form.append('source', source);
    form.append('description', description);
    return this.request(
      `/db/${encodeURIComponent(this.settings.database)}/media/image`,
      'POST',
      form,
    );
  }
  createItem(body: unknown): Promise<InventoryItem> {
    return this.request(this.items, 'POST', body);
  }
  patchItem(id: string, body: unknown): Promise<InventoryItem> {
    return this.request(`${this.items}/${encodeURIComponent(id)}`, 'PUT', body);
  }
}

export type Tokens = { token: string; expiresAt: number; refreshToken: string };
type Server = Pick<Settings, 'origin' | 'realm'>;
/** Keycloak no longer accepts this session, so the person has to sign in again. */
export class SessionExpiredError extends Error {}
/** A connection setting is wrong. `field` is the id of its input in Connection settings. */
export class SettingsError extends Error {
  constructor(
    readonly field: 'origin' | 'realm' | 'clientId',
    message: string,
  ) {
    super(message);
  }
}
const keycloakUrl = ({ origin, realm }: Server, endpoint: string) =>
  `${origin}/infra/keycloak/realms/${encodeURIComponent(realm)}/protocol/openid-connect/${endpoint}`;
const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const randomText = () => base64Url(crypto.getRandomValues(new Uint8Array(32)));
/** The Keycloak sign-in address, plus the one-time values that protect this sign-in (PKCE). */
export async function buildAuthRequest(
  settings: Server & Pick<Settings, 'clientId'>,
  redirectUri: string,
  // An offline token outlives Keycloak's session timeouts, so "Stay signed in" survives restarts.
  offline = false,
): Promise<{ url: string; state: string; verifier: string }> {
  const state = randomText();
  const verifier = randomText();
  const challenge = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: settings.clientId,
    scope: offline ? 'openid offline_access' : 'openid',
    redirect_uri: redirectUri,
    state,
    code_challenge: base64Url(new Uint8Array(challenge)),
    code_challenge_method: 'S256',
  });
  return { url: `${keycloakUrl(settings, 'auth')}?${query}`, state, verifier };
}
/**
 * Loads the sign-in page before it is shown, because the sign-in window hides Keycloak's errors.
 * Keycloak answers 404 for an unknown realm, and 400 for an unknown client or a redirect address
 * the client does not allow.
 */
export async function checkSignInPage(
  settings: Server & Pick<Settings, 'clientId'>,
  url: string,
  redirectUri: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  let response: Response;
  try {
    response = await fetcher(url, {
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new SettingsError('origin', UNREACHABLE_SERVER);
  }
  if (response.status === 404)
    throw new SettingsError(
      'realm',
      `This server has no sign-in realm named "${settings.realm}". Check the server address. (Error SIGN-06)`,
    );
  if (response.status === 400)
    throw new SettingsError(
      'clientId',
      `This server isn't set up to sign in to this extension. Ask your OQM administrator to allow the redirect address ${redirectUri} for the client "${settings.clientId}". (Error SIGN-07)`,
    );
}
export const UNREACHABLE_SERVER =
  "Can't reach the server at this address. Check the address, that you're on the server's network or VPN, and that the server's certificate is installed. (Error CONN-02)";
/** Reads the sign-in code from where Keycloak sent the browser, after checking it's our sign-in. */
export function codeFromRedirect(redirected: string, state: string): string {
  const params = new URL(redirected).searchParams;
  if (params.get('state') !== state)
    throw new Error(
      "The sign-in didn't finish: its answer belonged to a different sign-in. Log in again. (Error SIGN-08)",
    );
  const code = params.get('code');
  if (!code)
    throw new Error(
      `The sign-in didn't finish${params.get('error_description') ? `: ${params.get('error_description')!.slice(0, 200)}` : ''}. Log in again. (Error SIGN-08)`,
    );
  return code;
}
async function postToKeycloak(
  server: Server,
  endpoint: string,
  params: Record<string, string>,
  fetcher: typeof fetch,
): Promise<Response> {
  try {
    return await fetcher(keycloakUrl(server, endpoint), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params),
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new Error(
      "Can't reach the OQM sign-in service (Keycloak). Check that you're on the server's network or VPN, and that the server's certificate is installed. (Error CONN-03)",
    );
  }
}
const BAD_TOKENS =
  'The sign-in service answered without a usable sign-in. Try again. (Error SIGN-10)';
async function readTokens(response: Response): Promise<Tokens> {
  const data = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
    refresh_token?: string;
  };
  if (!data.access_token || !data.expires_in || !data.refresh_token) throw new Error(BAD_TOKENS);
  return {
    token: data.access_token,
    expiresAt: Date.now() + Math.max(1, data.expires_in - 30) * 1000,
    refreshToken: data.refresh_token,
  };
}
/** The extension can't keep a secret, so its Keycloak client is public: PKCE protects the sign-in. */
const CLIENT_NOT_PUBLIC =
  "The server expects a client secret, which this extension does not use. Ask your OQM administrator to turn Client authentication off for the extension's Keycloak client. (Error SIGN-04)";
export async function exchangeCode(
  settings: Server & Pick<Settings, 'clientId'>,
  code: string,
  verifier: string,
  redirectUri: string,
  fetcher: typeof fetch = fetch,
): Promise<Tokens> {
  const response = await postToKeycloak(
    settings,
    'token',
    {
      grant_type: 'authorization_code',
      client_id: settings.clientId,
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
    },
    fetcher,
  );
  if (!response.ok) {
    // Keycloak answers 401 here only when the client is set up to need a secret.
    if (response.status === 401) throw new SettingsError('clientId', CLIENT_NOT_PUBLIC);
    throw new Error(
      `The sign-in service refused the sign-in (HTTP ${response.status}). Log in again; if it keeps happening, tell your OQM administrator. (Error SIGN-09)`,
    );
  }
  return readTokens(response);
}
export async function refreshAccessToken(
  server: Server,
  clientId: string,
  refreshToken: string,
  fetcher: typeof fetch = fetch,
): Promise<Tokens> {
  const response = await postToKeycloak(
    server,
    'token',
    { grant_type: 'refresh_token', client_id: clientId, refresh_token: refreshToken },
    fetcher,
  );
  if (response.status === 400 || response.status === 401)
    throw new SessionExpiredError(
      'Your sign-in has expired. Log in again in Connection settings. (Error SIGN-02)',
    );
  if (!response.ok)
    throw new Error(
      `Your sign-in couldn't be renewed: the sign-in service answered HTTP ${response.status}. Try again. (Error SIGN-03)`,
    );
  return readTokens(response);
}
/** Ends the Keycloak session, so the next sign-in asks for the password again. */
export async function revokeSession(
  server: Server,
  clientId: string,
  refreshToken: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  await postToKeycloak(
    server,
    'logout',
    { client_id: clientId, refresh_token: refreshToken },
    fetcher,
  );
}
