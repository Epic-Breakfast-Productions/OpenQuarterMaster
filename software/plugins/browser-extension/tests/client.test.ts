import { it, expect, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/domain';
import {
  buildAuthRequest,
  checkSignInPage,
  codeFromRedirect,
  exchangeCode,
  OqmClient,
  refreshAccessToken,
  revokeSession,
  SessionExpiredError,
} from '../src/oqm/client';
const SETTINGS = {
  ...DEFAULT_SETTINGS,
  origin: 'https://10.1.6.27',
  database: 'default',
};
const REDIRECT = 'https://abc.chromiumapp.org/';
const KEYCLOAK = 'https://10.1.6.27/infra/keycloak/realms/oqm/protocol/openid-connect';
const tokenResponse = () =>
  Response.json({ access_token: 'token', expires_in: 300, refresh_token: 'next-refresh' });
it('builds a Keycloak sign-in address with PKCE and a fresh state', async () => {
  const request = await buildAuthRequest(SETTINGS, REDIRECT);
  const url = new URL(request.url);
  expect(`${url.origin}${url.pathname}`).toBe(`${KEYCLOAK}/auth`);
  expect(Object.fromEntries(url.searchParams)).toMatchObject({
    response_type: 'code',
    client_id: 'oqm-browser-extension',
    scope: 'openid',
    redirect_uri: REDIRECT,
    state: request.state,
    code_challenge_method: 'S256',
  });
  // The S256 challenge is the URL-safe SHA-256 of the verifier, never the verifier itself.
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(request.verifier));
  expect(url.searchParams.get('code_challenge')).toBe(Buffer.from(digest).toString('base64url'));
  expect((await buildAuthRequest(SETTINGS, REDIRECT)).state).not.toBe(request.state);
});
it('accepts a sign-in response only when its state matches', () => {
  expect(codeFromRedirect(`${REDIRECT}?state=s1&code=abc`, 's1')).toBe('abc');
  expect(() => codeFromRedirect(`${REDIRECT}?state=other&code=abc`, 's1')).toThrow(
    'belonged to a different sign-in',
  );
  expect(() => codeFromRedirect(`${REDIRECT}?state=s1&error=denied`, 's1')).toThrow(
    "The sign-in didn't finish. Log in again. (Error SIGN-08)",
  );
});
it('exchanges the code and verifier, with no secret, only with the configured Keycloak endpoint', async () => {
  const fetcher = vi.fn<typeof fetch>(async () => tokenResponse());
  const r = await exchangeCode(SETTINGS, 'code-1', 'verifier-1', REDIRECT, fetcher);
  expect(r).toMatchObject({ token: 'token', refreshToken: 'next-refresh' });
  expect(fetcher.mock.calls[0][0]).toBe(`${KEYCLOAK}/token`);
  const init = fetcher.mock.calls[0][1] as RequestInit;
  expect(Object.fromEntries(init.body as URLSearchParams)).toEqual({
    grant_type: 'authorization_code',
    client_id: 'oqm-browser-extension',
    code: 'code-1',
    code_verifier: 'verifier-1',
    redirect_uri: REDIRECT,
  });
  expect(init.redirect).toBe('error');
});
it('names the connection setting that stops the sign-in page from loading', async () => {
  const check = (fetcher: typeof fetch) =>
    checkSignInPage(SETTINGS, `${KEYCLOAK}/auth`, REDIRECT, fetcher).catch((e) => e.field);
  const status = (code: number) => async () => new Response('', { status: code });
  expect(await check(status(200))).toBeUndefined();
  expect(await check(status(404))).toBe('realm');
  expect(await check(status(400))).toBe('clientId');
  expect(
    await check(async () => {
      throw new TypeError('Failed to fetch');
    }),
  ).toBe('origin');
});
it('explains a Keycloak client that is set up to need a secret', async () => {
  const rejected = vi.fn<typeof fetch>(async () =>
    Response.json({ error: 'unauthorized_client' }, { status: 401 }),
  );
  await expect(exchangeCode(SETTINGS, 'code-1', 'v', REDIRECT, rejected)).rejects.toThrow(
    'expects a client secret',
  );
});
it('refreshes with the refresh token and reports a rejected session as expired', async () => {
  const ok = vi.fn<typeof fetch>(async () => tokenResponse());
  const r = await refreshAccessToken(SETTINGS, 'client-1', 'old-refresh', ok);
  expect(r.refreshToken).toBe('next-refresh');
  expect(Object.fromEntries((ok.mock.calls[0][1] as RequestInit).body as URLSearchParams)).toEqual({
    grant_type: 'refresh_token',
    client_id: 'client-1',
    refresh_token: 'old-refresh',
  });
  const rejected = vi.fn<typeof fetch>(async () => new Response('', { status: 400 }));
  await expect(refreshAccessToken(SETTINGS, 'client-1', 'old', rejected)).rejects.toBeInstanceOf(
    SessionExpiredError,
  );
});
it('keeps the session when Keycloak cannot be reached or has a server error', async () => {
  const offline = vi.fn<typeof fetch>(async () => {
    throw new Error('offline');
  });
  const down = vi.fn<typeof fetch>(async () => new Response('', { status: 503 }));
  for (const fetcher of [offline, down]) {
    const failure = await refreshAccessToken(SETTINGS, 'c', 'r', fetcher).catch((e) => e);
    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(SessionExpiredError);
  }
});
it('logs out at Keycloak with the refresh token', async () => {
  const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
  await revokeSession(SETTINGS, 'client-1', 'refresh-1', fetcher);
  expect(fetcher.mock.calls[0][0]).toBe(`${KEYCLOAK}/logout`);
  expect(
    Object.fromEntries((fetcher.mock.calls[0][1] as RequestInit).body as URLSearchParams),
  ).toEqual({ client_id: 'client-1', refresh_token: 'refresh-1' });
});
it('asks for a database instead of calling OQM with an empty one', async () => {
  const fetcher = vi.fn<typeof fetch>();
  const api = new OqmClient({ ...SETTINGS, database: '' }, async () => 'token', fetcher);
  await expect(api.search('cable')).rejects.toThrow('No database chosen');
  expect(fetcher).not.toHaveBeenCalled();
});
it('uses the deployed double-api path and bearer header', async () => {
  const fetcher = vi.fn<typeof fetch>(async () => Response.json({ results: [] }));
  const api = new OqmClient(SETTINGS, async () => 'token', fetcher);
  await api.search('USB Cable');
  expect(fetcher.mock.calls[0][0]).toContain(
    '/core/api/api/v1/db/default/inventory/item?name=USB%20Cable',
  );
  expect(fetcher.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer token' });
});
it('does not follow redirects with credentials or leak response bodies', async () => {
  const fetcher = vi.fn<typeof fetch>(
    async () => new Response('secret reflected by remote', { status: 403 }),
  );
  const api = new OqmClient(SETTINGS, async () => 'token', fetcher);
  await expect(api.self()).rejects.toThrow('(Error OQM-01)');
  expect(fetcher.mock.calls[0][1]?.redirect).toBe('error');
});
it('marks timeouts of a write as uncertain', async () => {
  const api = new OqmClient(
    SETTINGS,
    async () => 'token',
    vi.fn(async () => {
      throw new Error('timeout');
    }),
  );
  await expect(api.createItem({ name: 'x' })).rejects.toMatchObject({ uncertain: true });
});
it('authentication failure is known to occur before any inventory write', async () => {
  const f = vi.fn<typeof fetch>();
  const api = new OqmClient(
    SETTINGS,
    async () => {
      throw new Error('Secret required');
    },
    f,
  );
  await expect(api.createItem({})).rejects.toMatchObject({ uncertain: false });
  expect(f).not.toHaveBeenCalled();
});
it('lists every item a page at a time, one-based and sorted', async () => {
  const page = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i) }));
  const f = vi.fn<typeof fetch>();
  f.mockResolvedValueOnce(Response.json({ results: page(100) }));
  f.mockResolvedValueOnce(Response.json({ results: page(3) }));
  const api = new OqmClient(SETTINGS, async () => 'token', f);
  expect(await api.allItems()).toHaveLength(103);
  const pages = f.mock.calls.map((c) => new URL(String(c[0])).searchParams);
  expect(pages.map((p) => p.get('pageNum'))).toEqual(['1', '2']);
  expect(pages[0].get('sortBy')).toBe('name');
  expect(pages[0].get('sortType')).toBe('ASCENDING');
});
it('says so rather than matching against a partial list of items', async () => {
  const api = new OqmClient(
    SETTINGS,
    async () => 'token',
    vi.fn(async () => Response.json({ results: Array.from({ length: 100 }, () => ({})) })),
  );
  await expect(api.allItems(2)).rejects.toThrow('more than 200 items');
});
it('adds stock with an ADD_AMOUNT transaction into the chosen block', async () => {
  const f = vi.fn<typeof fetch>(async () => Response.json({}));
  const api = new OqmClient(SETTINGS, async () => 'token', f);
  const item = '111111111111111111111111';
  const block = '222222222222222222222222';
  await api.addStock(item, block, 36, 'units');
  expect(f.mock.calls[0][0]).toContain(
    `/core/api/api/v1/db/default/inventory/item/${item}/stored/transaction`,
  );
  expect(f.mock.calls[0][1]?.method).toBe('POST');
  expect(JSON.parse(String(f.mock.calls[0][1]?.body))).toEqual({
    type: 'ADD_AMOUNT',
    toBlock: block,
    amount: { value: 36, unit: { string: 'units' }, scale: 'ABSOLUTE' },
  });
  expect(() => api.addStock(item, 'not-a-block', 1, 'units')).toThrow('storage block');
});
it('removes stock with a SUBTRACT_AMOUNT transaction from the chosen block', async () => {
  const f = vi.fn<typeof fetch>(async () => Response.json({}));
  const api = new OqmClient(SETTINGS, async () => 'token', f);
  const item = '111111111111111111111111';
  const block = '222222222222222222222222';
  await api.subtractStock(item, block, 36, 'units');
  expect(f.mock.calls[0][0]).toContain(`/inventory/item/${item}/stored/transaction`);
  expect(JSON.parse(String(f.mock.calls[0][1]?.body))).toEqual({
    type: 'SUBTRACT_AMOUNT',
    fromBlock: block,
    amount: { value: 36, unit: { string: 'units' }, scale: 'ABSOLUTE' },
  });
  expect(() => api.subtractStock(item, 'not-a-block', 1, 'units')).toThrow('storage block');
});
it('lists and creates storage blocks in the configured database', async () => {
  const f = vi.fn<typeof fetch>(async () =>
    Response.json({ results: [], id: 'x', label: 'Shelf' }),
  );
  const api = new OqmClient(SETTINGS, async () => 'token', f);
  await api.storageBlocks();
  expect(f.mock.calls[0][0]).toContain('/db/default/inventory/storage-block?pageSize=100');
  await api.createStorageBlock('Shelf');
  expect(f.mock.calls[1][1]?.method).toBe('POST');
  expect(JSON.parse(String(f.mock.calls[1][1]?.body))).toMatchObject({ label: 'Shelf' });
});
it("lists OQM's units by group, using each unit's stored string as its value", async () => {
  const f = vi.fn<typeof fetch>(async () =>
    Response.json({
      Number: [{ string: 'units', name: 'Units', symbol: 'units' }],
      Length: [{ string: 'm', name: 'Metre', symbol: 'm' }, 'ft'],
      Area: [],
    }),
  );
  const api = new OqmClient(SETTINGS, async () => 'token', f);
  expect(await api.units()).toEqual([
    { group: 'Number', units: [{ value: 'units', label: 'Units' }] },
    {
      group: 'Length',
      units: [
        { value: 'm', label: 'Metre' },
        { value: 'ft', label: 'ft' },
      ],
    },
  ]);
  expect(f.mock.calls[0][0]).toContain('/core/api/api/v1/unit');
});
it("shows OQM's reason for a rejected request", async () => {
  const f = vi.fn<typeof fetch>(async () =>
    Response.json({ displayMessage: 'Amount unit not compatible.' }, { status: 400 }),
  );
  const api = new OqmClient(SETTINGS, async () => 'token', f);
  await expect(
    api.addStock('111111111111111111111111', '222222222222222222222222', 1, 'units'),
  ).rejects.toThrow('OQM refused the stock change. Amount unit not compatible. (Error OQM-02)');
});

it('says which step OQM could not read, without its unhelpful text', async () => {
  const api = new OqmClient(
    { ...DEFAULT_SETTINGS, database: 'lab' },
    async () => 'token',
    async () =>
      Response.json(
        { displayMessage: 'Unknown client error occurred: Bad Request This might be caused by…' },
        { status: 400 },
      ),
  );
  await expect(api.createItem({})).rejects.toThrow(
    /^OQM refused the new item\. It couldn’t read what the extension sent/,
  );
});
