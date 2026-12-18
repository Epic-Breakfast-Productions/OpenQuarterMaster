# Server setup (for OQM administrators)

Do this once for each OQM server, before anyone signs in with the extension. The same steps are in the extension under **Help → For administrators**; keep the two in step (`serverSetup` in `src/ui/help.ts`).

These steps use `https://10.1.6.27`, the address the extension starts with. If your server has another address, use that instead, and have people change it once in **Connection settings**.

People sign in with their own OQM accounts, on the server's own Keycloak page. Keycloak still needs a _client_ for the extension. The client is public, so there is **no client secret** to create or share: anyone with the extension can read its files, so it could never keep one. PKCE, a one-time code for each sign-in, protects the sign-in instead.

## 1. Open Keycloak's admin console

Sign in at `https://10.1.6.27/infra/keycloak/admin/` and switch to the **oqm** realm.

## 2. Create the client

Choose **Clients → Import client**, choose [`oqm-browser-extension.json`](public/oqm-browser-extension.json), and save. **Help → For administrators** in the extension has a link to download the same file. It has every setting below and contains no passwords or secrets. If the client already exists, check it against the tables instead.

To set it up by hand, choose **Clients → Create client**:

| Setting               | Value                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------- |
| Client type           | OpenID Connect                                                                         |
| Client ID             | `oqm-browser-extension`, exactly: it is built into the extension (`src/domain.ts`)     |
| Client authentication | **Off**                                                                                |
| Authorization         | Off                                                                                    |
| Authentication flow   | **Standard flow** only; everything else off, including Direct access grants            |
| PKCE Method           | **S256** (on some Keycloak versions, under the client's **Advanced** tab after saving) |
| Valid redirect URIs   | The addresses below                                                                    |
| Every other URL       | Blank                                                                                  |

| Browser                 | Redirect URI                                                               |
| ----------------------- | -------------------------------------------------------------------------- |
| Chrome, Brave and Opera | `https://fafeaijngkbigimjfncccefdlgcbjnei.chromiumapp.org/`                |
| Firefox                 | `https://da024066c0a44e9886a783980c302b038d51e9e9.extensions.allizom.org/` |

**Never use `*` as a redirect URI.** It would allow other websites to gain access to users' OQM accounts.

The redirect addresses come from the extension's ID: the manifest `key` in Chromium browsers, and the add-on ID in Firefox (both in `scripts/build.mjs`). Publishing to a store that assigns a different ID changes the address; then update the client file, these steps, Help, and the client on each server. **Help → For administrators** shows the address the current browser uses.

## 3. Check the client's scopes

On the client's **Client scopes** tab, add any of these that are missing:

| Scope                       | Type     | Why                                                   |
| --------------------------- | -------- | ----------------------------------------------------- |
| `microprofile-jwt`          | Default  | The username and roles, in the form OQM's API reads   |
| `profile`, `email`, `roles` | Default  | The person's name, email address and roles            |
| `basic`                     | Default  | The user's ID, on Keycloak versions that list it      |
| `offline_access`            | Optional | Lets **Stay signed in** last through browser restarts |

Then open `oqm-browser-extension-dedicated` and check that **Full scope allowed** is on under its **Scope** tab, so people's roles are included.

## 4. Check user permissions

The client needs no roles of its own: each user can do only what their own OQM account permits. Users need `inventoryView` to look up items and `inventoryEdit` to create items and change stock, both of which OQM's `users` group has.

## 5. Share the server's certificate

Users whose browsers don't yet trust the server need its CA certificate and thumbprint. To find the certificate and print its thumbprint:

```bash
sudo find / -name "oqmSystemCaRoot*" 2>/dev/null
openssl x509 -in oqmSystemCaRootCert.crt -noout -fingerprint -sha1
```

## 6. Test, then notify users

In Connection settings, sign in with an ordinary account and choose **Test connection**; every step should pass. Then direct users to the extension in their browser's store and to **Help → Getting started**, along with the certificate and thumbprint if they need them.

## If sign-in fails

| Error                                 | Likely cause                                                                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| CONN-01, CONN-02, CONN-03             | The server can't be reached, or the browser doesn't trust its certificate (step 5)                                     |
| SIGN-04                               | **Client authentication** is on; turn it off (step 2)                                                                  |
| SIGN-06                               | The address is wrong, or the server has no `oqm` realm                                                                 |
| SIGN-07                               | The client is missing, disabled or has a different ID, or doesn't allow the redirect address in the message (step 2)   |
| OQM-01                                | The account is missing a role (step 4), or the client is missing `microprofile-jwt` or **Full scope allowed** (step 3) |
| Fails only with **Stay signed in** on | `offline_access` is missing (step 3)                                                                                   |

## Revoking access

To turn the extension off for everyone, disable the `oqm-browser-extension` client; the rest of OQM is unaffected. Anyone already signed in may keep access for a few minutes, until their access token expires.

Don't add `oqm-browser-extension` to `/etc/oqm/kcClients/`. OQM sets up every client there with a secret, service accounts and any redirect address, which is wrong for a public client.
