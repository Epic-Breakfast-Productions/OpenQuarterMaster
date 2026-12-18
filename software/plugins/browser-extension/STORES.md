# Stores

How the extension reads store websites, and how to add or fix a store.

## Which stores work

- **Built in:** Amazon, Walmart, AliExpress, eBay, Home Depot, Lowe's, Target and Temu. Their product pages, carts and order details pages are read automatically.
- **Added stores:** any other store, added with **Teach this store** or a store file (below). Its pages are then read the same way, once the person allows the extension on its site.
- **Any store, without adding it:** **Add Receipt by Hand** records an order from any store, by its name or link, and **Search OQM** (in the sidebar or the right-click menu) works on any website.

The extension reads **product pages, carts and order details pages** only. Search results, other product lists and thank-you pages are not read. Pages are read on the device, and the extension adds nothing to them; see the [privacy policy](PRIVACY.md) for what is sent to OQM.

On a site the extension can't read, the sidebar shows **Search OQM**, and offers **Can't read an item?** (an email to the OQM team with the page's address) and **Teach this store**.

## How product pages are read

Product pages are read the same way on every store, by one reader (`src/recognition/item-page.ts`):

1. If a product overlay is open, it reads only that, never the page behind it.
2. It rejects error pages, judged only by the HTTP status, the page title and its headings. A real product page that shows an error message still counts.
3. It decides whether the page is about one product, strongest evidence first: a site profile that finds the product's ID, matching product data (JSON-LD or microdata), Open Graph plus a price or buy button, or a heading, a price and exactly one add-to-cart button. If none fit, it reads nothing, because inventory links are exact and a missed product is better than a wrong one.
4. It fills in each field from the best source that has it and cleans it (`src/recognition/clean-name.ts`).

## Store files

Every store is one store file: `src/stores/<store>.jsonc` for the built-in ones. A store file says where a store's addresses hold the product ID, and where its pages show each detail, as XPath (`//h1[@data-testid='name']`) or CSS selectors. `public/store-template.jsonc` explains every field; it is also on the Help and Stores pages as **Download the store template**. `src/adapters/file-adapter.ts` reads search results, carts and receipts for every store from its file. Amazon, eBay and AliExpress also have a custom reader in `src/adapters/custom/`, named by their file's `reader`, for layouts a file can't describe.

Added stores are saved with the extension's data (and its backups). Their products are saved as that website (`web_<host>`), so they keep working if the file is removed. An added store can't take over a built-in store's sites.

## Adding a store

### Teach this store

In the sidebar, on any page of the store, choose **Teach this store**. Every step is required, in this order:

1. **An order's details page.** The person picks the order number, clicks the product's name in one line of the order, and picks that line's quantity. Any past order works. While teaching, orders the window reads are not saved, so teaching never adds anything to the purchase inbox or OQM.
2. **A product page,** ideally one of that order's products. The person picks the product ID, and checks or picks the name, price and picture.
3. **A different product page,** from another department. The extension keeps the selectors that work on both pages (`src/teach/`). On both product pages it asks for the product to be added to the cart, with the quantity changed on one (required) and the color, size or other option changed on one (optional).
4. **The cart, then save.** The person clicks two of its products and the changed quantity; it must read both products and a quantity of 2 or more. This step also lists the addresses each kind of page is known by, in plain words (… for any text, # for any number), and **Check this page** says what the open page would be read as.

The order line is found from the product link clicked in it, since the store's product addresses aren't known yet. After the product pages, that link is checked against their addresses. A store whose addresses don't name products can't have its cart or orders read, so for it only the product pages are kept.

If the browser closes the sidebar while asking for a site's access (when teaching starts or the store is saved), opening the sidebar again carries on: teaching starts, or the store is saved if access was given.

### Store files

**Stores → Import a store file** adds a file someone shared or wrote from the template. Added stores can be exported or removed there. **Submit to OQM** opens an email to the OQM team with the store file in it, to propose adding it to the extension. The Stores page lists every store, marked **Built-in** or **Custom**.

### Making a store built in

Add its file to `src/stores/` (start from the template, or from a file made with Teach this store), give it an `id` and `marketplace`, and list it in `src/adapters/built-in.ts`. `tests/site-contract.test.ts` checks every store automatically. Never change a store's `id` or `marketplace` after release, because they are part of the keys saved in OQM.

## Fixing a store

Most fixes are one line in the store's file in `src/stores/`. Websites that aren't stores can get a tune-up in `src/recognition/site-profiles.ts`. Then add a test page:

1. Save the page from your browser and run `node scripts/trim-fixture.mjs <saved-page.html> <name>`. It shrinks the page to `tests/item-pages/<name>.html` and drops scripts, tracking and most account details. Check the result before committing it.
2. Add a row with the expected product to `PAGES` in `tests/item-pages.test.ts`.
3. Run `npm run check` and `npm run test:browser`, then commit the rebuilt `dist/`.

To see why a page reads the way it does, run `localStorage.oqmDebug = '1'` in that tab's console and reload. Each distinct result is then logged as `[OQM] item page`, including whether an overlay was found.

## Notes on built-in stores

These add to the store notes in [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md):

- AliExpress storefronts all save the same canonical `www.aliexpress.com` link.
- Walmart order numbers are saved without the dash.
- Target and Lowe's order numbers are read only when labelled, because unlabelled numbers on a receipt are often product IDs.
