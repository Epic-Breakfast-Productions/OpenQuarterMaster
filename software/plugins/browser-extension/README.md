# OQM Browser Extension

## To-Do

- TODO: (After nonstorage update) When the non-storage options are added to core OQM, rework the extension to use them for orders instead of the purchased-stock block and `Order` tag, and uncomment the received check (`checkReceived` in `src/oqm/sync.ts`, its call in `background.ts` and its tests).

Other ideas and to-dos are listed at the end of [DEVELOPING.md](DEVELOPING.md).

## Description

A browser extension for Chrome, Brave, Opera and Firefox that connects online shopping to your OpenQuarterMaster (OQM) server. Its **inventory sidebar** checks store products against OQM, shows stored quantities and locations, and lets you link or create items and add stock to an OQM storage block. Orders read from a store's order details pages wait in the **purchase inbox** until you choose **Add to OQM**. Browsing never places orders, changes stock, or invents a purchase.

The extension talks straight to your OQM server, with nothing else to host. Each person signs in with their own OQM account.

## Which stores it works with

- **Built in:** Amazon, Walmart, AliExpress, eBay, Home Depot, Lowe's, Target and Temu. Their product pages, carts and order details pages are read automatically.
- **Added stores:** any other store can be added with **Teach this store** in the sidebar, or with a store file, and is then read the same way.
- **Any store, without adding it:** **Add Receipt by Hand** records an order from any store, and **Search OQM** works on any website.

See [STORES.md](STORES.md) for how stores are read and added.

## Documents

| Document                                     | For                                                                  |
| -------------------------------------------- | -------------------------------------------------------------------- |
| [USER_GUIDE.md](USER_GUIDE.md)               | Using the extension: inventory, purchases, shortcuts, screen readers |
| [ADMIN_SETUP.md](ADMIN_SETUP.md)             | OQM administrators: the one-time Keycloak setup on each server       |
| [STORES.md](STORES.md)                       | How store pages are read, and adding or fixing a store               |
| [DEVELOPING.md](DEVELOPING.md)               | Building, loading and testing; ideas and to-dos                      |
| [Architecture.md](Architecture.md)           | How the code is laid out                                             |
| [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) | What doesn't work yet, or has only been tested in part               |
| [PRIVACY.md](PRIVACY.md)                     | What the extension collects, where it goes, and why                  |

The extension's own **Help** page covers first-time setup, certificates, matching, error codes and troubleshooting.
