# User guide

How to use OQM Browser Extension day to day. The extension's **Help** page covers first-time setup, certificates, matching, error codes and troubleshooting; this guide covers the rest.

## Install and sign in

1. Install **OQM Browser Extension** from the Chrome Web Store (Chrome, Brave and Opera) or Firefox Browser Add-ons (Firefox). It updates itself and keeps your settings.
2. If your browser doesn't trust your OQM server yet, install its certificate. **Help → Getting started** has the steps.
3. Open the sidebar with the extension's toolbar button and choose **Login**, or **Sign in** in **Connection settings**. The server address starts as `https://10.1.6.27`; change it there if yours is different.
4. Sign in with your own OQM username and password on your server's sign-in page. There is no client secret to enter, and the extension never sees your password.
5. Choose a default database, or leave it blank to choose one each time.
6. Refresh any store tabs that were already open.

Each OQM server needs a one-time setup first: see [ADMIN_SETUP.md](ADMIN_SETUP.md), or **Help → For administrators** in the extension.

**Test connection** in Connection settings checks each step in turn (server, sign-in service, sign-in and databases) and says which one failed. Under **Advanced**, **How to use this extension** is **With my own OQM account** (the default) or **As the extension only, without signing in to OQM**.

Removing the extension deletes its data, so use **Local data → Export backup** first and **Import backup** after adding it again. **Export or import one part** moves just one part (connection settings, user preferences, the purchase inbox, product links, added stores or purchase history) between browsers.

## Which stores work

- **Amazon, Walmart, AliExpress, eBay, Home Depot, Lowe's, Target and Temu** are built in: their product pages, carts and order details pages are read automatically.
- **Any other store** can be added with **Teach this store** in the sidebar, or with a store file on the **Stores** page. Its pages are then read the same way. See [STORES.md](STORES.md).
- **Every store works without being added**, in these ways:
  - **Add Receipt by Hand** records an order from any store, by its name or link.
  - **Search OQM**, in the sidebar or the right-click menu, works on any website.

## Check inventory while shopping

1. Open a **product page** and click the extension's toolbar button to open the sidebar. Chrome's and Brave's side panel and Firefox's sidebar keep the page visible beside it; Opera shows it as a popup.
2. The sidebar's **Items** tab has a **This item** page for the store page's products and a **Search OQM** page. It checks up to 20 products on the page, starting with the selected one.
3. A linked product shows its OQM name, description, stored total, and quantities by storage location. Missing quantities say **Unavailable**, not zero. Choose **Refresh inventory from OQM** in the gear menu for fresh data. **Add to stock** shows what it will add, with **Edit** to change it, and **View in OQM** opens the item.
4. For an unlinked product, search OQM by name, or switch on **Search by ID** to search item IDs and codes such as UPCs and ASINs. Check the variant, then choose **Link this OQM item**; linking adds the product's codes to the item. For a new product, choose **Add to OQM as a new item**. The form is filled in from the page (name, unit, price, storage type, description, categories, identifiers, attributes, keywords, thresholds, label format and picture); check it, then choose **Add to OQM**.

When you create or link an item, choose how many to add and which **storage block** to put them in (0 adds the item only). Exactly the quantity you enter is added. The block is chosen each time unless you set a **Default storage block**, in the sidebar's settings or in **Connection settings → Item management**; orders and receipts use it too.

A product page's codes, specifications, description, brand and categories go to the item's identifiers, attributes, description and keywords. The same product at another store shares a code (such as its UPC), so it is found as the same OQM item.

A cart with one product is shown like its product page, with the cart's quantity filled in. A cart with several lists them all, each with **Open**. Carts are never added to the purchase inbox.

The gear in the sidebar's top row opens the quick settings: the **Database** checked first and used for new items, **Auto-open sidebar**, **Right-click Search OQM**, links to Connection settings, all settings, Help and **Send feedback**, and **Log out**.

After you use the sidebar on a store, it opens there by itself. **User Preferences → Sidebar** lists those sites, where they can be removed or blocked, or automatic opening turned off. The sidebar's side (left or right) is the browser's own setting; **Left or Right Side** there shows how to change it.

The full page (quick settings → **All settings**) has the Purchase inbox, Connection settings, User Preferences, Stores, Local data, Privacy and Help pages, and a **Search settings** box that jumps to any setting. The sidebar can't be opened in the full page's tab, and closes when the full page is brought forward.

## Record a purchase

Open an order's details page in your account on the store. The extension reads it, and the sidebar's **Purchase inbox** tab shows that order first. Review its products, quantities and prices; ✎ **Edit** changes an item and **Leave out** drops one, such as a recommended product the page also showed. Then choose **Add to OQM**. Thank-you pages, order history lists and carts are never read as orders.

Each item has a **Data sent to OQM** drop-down listing every field it sends. An item goes to the OQM item with the same codes, or else becomes a new **Amount List** item, and its stock is tagged with the order number (the `Order` attribute). Stock goes into the default storage block; without one, choose a **Storage block** on the order.

Receipts added with **Add Receipt by Hand** go to OQM by themselves, from any store. Each field is checked as you fill it in. A receipt waits in the purchase inbox, and says why, if you aren't signed in, no storage block is chosen, or a quantity is missing. Orders from **Import Purchase Inbox** wait until you choose **Add to OQM**.

**Repeated orders:** an order number already entered in this browser, or found on stock of the same products in OQM, flags the order as a duplicate. A banner shows on every page, the toolbar button shows **!**, and the order can't be added until you settle it. The order lists every copy of the number, however many there are: click the trash can on any to delete, then choose **Save changes** (saving with none deleted keeps them all). Deleted orders stay listed under Received Orders, and any of their stock in OQM is taken back out. Dashes in order numbers are ignored.

**On the full page**, the purchase inbox has **Pending Orders** (not in OQM yet), **Completed Orders** (added to OQM) and a **Received Orders** drop-down. If some of an order's items fail to add, the rest are still added and the order is split, for example into `Order 982345 (1/3 Pending)` and `Order 982345 (2/3 Completed)`. A lost connection stops the whole order, to be tried again later.

- **Manage order** edits every item's fields and takes items out of the order (which removes the order number from their stock).
- **Remove from OQM** takes the order's stock still in the storage block back out of OQM.
- **Dismiss order** also takes back any of the order's stock already added.
- An item's **Delivery status** marks it received. **Cancelled** subtracts the stock it added, and changing it back adds the stock again.

**The extension never deletes OQM items, only stock.**

Each purchase adds its stock only once, even if a receipt is captured again or an import is retried. If the connection drops mid-change, the line shows **Check stock**: compare the amount in OQM and answer on that line. **Delete purchase history** (User Preferences, or on the inbox) removes old orders from the extension; nothing in OQM changes.

## Keyboard shortcuts

One shortcut opens or closes the sidebar, and another the full page. They are off until you choose keys in **User Preferences → Keyboard Shortcuts → Customize shortcuts** (in Firefox, the Add-ons Manager's gear button → **Manage Extension Shortcuts**). Alt+Shift+S and Alt+Shift+O (⌥⇧S and ⌥⇧O on a Mac) are good choices.

## Screen readers

Tested with Windows Narrator and NVDA only.

- **Getting around:** press **F6** to move between the store page and the sidebar. The sidebar starts with a **Skip to products** link. Headings and landmarks can be used to jump around the sidebar and the full page.
- **Page changes:** switching pages on the full page moves focus to the page title, read with a short summary of the page.
- **Messages:** status messages are read when they appear without moving focus; errors are read right away.
- **Forms:** a field with a problem is announced as invalid, with its error message.
- **Product list:** each product is read with its OQM status. Details load once you stop on a product.

## Appearance

**User Preferences** sets the color mode, the text size, and **Theme Colors** for the light and dark themes, including the left side bar's colors.
