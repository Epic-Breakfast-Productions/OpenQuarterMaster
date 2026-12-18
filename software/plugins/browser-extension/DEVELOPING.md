# Developing

How to build, load and test the extension. See [Architecture.md](Architecture.md) for how the code is laid out, and [STORES.md](STORES.md) for store files.

## Repository

The extension is developed in its own repository, [OQM-Browser-Extension](https://github.com/GarethCWright/OQM-Browser-Extension). Nothing is copied into the main OpenQuarterMaster repository automatically; there, the built extension goes in `software\plugins\browser-extension\unpacked`.

Commit source, tests, scripts, public assets, documentation, build configuration, and the built `dist/` folder, so people can load it without build tools. Rebuild with `npm run build` after source changes and commit the updated `dist/`. `node_modules/` and `artifacts/` are ignored. The version number is set in `package.json`, and the build copies it into the manifest. The extension has no runtime package dependencies.

## Build

Run `npm ci`, then `npm run build`. The build writes `dist/`, including `dist/manifest.json` (made in `scripts/build.mjs`). One `dist` folder works in every supported browser.

## Load a development build

Released versions are installed from the browser's extension store. To load a build of your own:

- **Chrome, Brave and Opera:** go to `chrome://extensions` (`brave://extensions` in Brave, `opera://extensions` in Opera), turn on **Developer mode**, choose **Load unpacked**, and select `dist`: not the source folder and not a ZIP file. After rebuilding, click the extension's reload arrow there, then refresh any open store tabs.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select `dist/manifest.json`. Firefox removes a temporary add-on when it closes, so load it again each time.

If an older **OQM Cart Companion** is listed, remove it first. A browser managed by an organization may prohibit unpacked extensions; lifting that needs the organization's permission.

The server address always starts as `https://10.1.6.27`, and goes back to it if emptied. There is no default database until one is chosen after signing in.

## Test

| Command                | What it does                                                                                                     |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `npm run check`        | Type check, unit tests (`tests/`) and build                                                                      |
| `npm run test:browser` | Builds, then runs the extension in Chromium against fixture pages and a fake OQM server                          |
| `npm run format:check` | Checks formatting with Prettier; `npm run format` fixes it. Saved store pages in `tests/item-pages/` are skipped |
| `npm run test:live`    | Opt-in, against a real OQM server: see below                                                                     |

`npm run test:live` (`scripts/live-smoke.mjs`) creates one clearly labelled test item in a real OQM database, adds stock to a storage block and cancels it again. It needs `OQM_PURCHASE_BLOCK` (a storage block ID), and `OQM_CLIENT_ID` and `OQM_CLIENT_SECRET` for a Keycloak client with service accounts turned on; `OQM_ORIGIN` and `OQM_DATABASE` default to `https://10.1.6.27` and `default`. Its explicit certificate exception does **not** mean a browser will trust the server.

To see why a store page reads the way it does, see _Fixing a store_ in [STORES.md](STORES.md).

## Notes

- **Error codes:** every problem message ends with a code, such as `(Error CONN-01)`. Codes and their explanations are in `src/errors.ts`; `tests/errors.test.ts` checks every code used is listed there.
- **Privacy page:** the full page's Privacy page shows `PRIVACY.md` itself (bundled as text by the build), so editing the file and rebuilding updates both.
- **Sidebar on the full page:** the sidebar closes when the full page is opened or brought forward. In Chrome and Brave it is also turned off in the full page's tab, with the browser's per-tab side panel setting (`sidebarOffOnMainPage` in `background.ts`); Firefox and Opera have no such setting.

## Ideas and to-dos

Not built yet, and not turned down by the client:

**Waiting on OQM**

- When the non-storage options are added to core OQM, use them for orders instead of the purchased-stock block and `Order` tag, and uncomment the received check (`checkReceived` in `src/oqm/sync.ts`, its call in `background.ts`, the page text in `app.ts` and its tests). Every place is marked `TODO: (After nonstorage update)`.
- If OQM's item search can find items by identifier, use it in `findByIdentifiers` (`src/oqm/catalog.ts`) instead of listing every item (TODO on `allItems` in `src/oqm/client.ts`). That would also lift the 5,000-item limit on matching.
- OQM's installer only creates Keycloak clients with a secret. Support for public clients such as `oqm-browser-extension` would let servers set the client up automatically.

**Publishing**

- Publish to the Chrome Web Store and Firefox Browser Add-ons. Check whether the Chrome Web Store keeps the extension's current ID (and so its sign-in redirect address); if not, update the redirect URI everywhere (see [ADMIN_SETUP.md](ADMIN_SETUP.md)).
- Firefox Browser Add-ons needs a data collection entry in the manifest, and the source code with build steps, since the build minifies the code.
- Both stores need the privacy policy at a public address.
- Bump the version in `package.json` for each release.

**Error reporting**

- Make error codes as useful to developers as the console:
  - a short reference added to each message (version, which part of the extension, where in the code, OQM's response status);
  - a local log of recent errors with a **Copy error details** button;
  - a `scripts/decode-error.mjs` script that turns a reference into the file and line, using a source map saved for each version.
- `MATCH-03` ("This item may already have been created") is explained in `src/errors.ts` but never shown. Use it or remove it.

**Testing**

- Test order details pages on real orders for AliExpress, eBay, Home Depot, Lowe's, Target and Temu (only Amazon and Walmart have been).
- Test Firefox by hand: adding stock and orders, and signing in to a real server. Test Brave and Opera by hand with this version.
- Test screen readers on the newest purchase inbox pages, and with JAWS, VoiceOver and ChromeVox.

**Smaller things**

- The "Stay signed in" setting is labelled differently in the sidebar ("Stay signed in on this browser") and on the full page ("Stay signed in, even after the browser or extension restarts").
- Large databases: only the first 100 storage blocks, categories and name search results are listed, and the first 2,000 stock entries of an item read.
