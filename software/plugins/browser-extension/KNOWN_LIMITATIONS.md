# Known limitations

For version 1.0.0.

## Check these first

- **Order details pages are barely tested on real store pages.** Only Amazon's and Walmart's were tested on real orders; the others are tested with simulated pages. Compare each order with the store's page before choosing **Add to OQM**, checking for missing quantities or prices and for recommended products. **Remove from OQM** on the full page takes an order's stock back out; OQM items it created stay.
- **Adding a product from the Items tab after its order was read adds it twice,** since the order has already added its stock.
- **A repeated order number is only found on tagged stock.** The extension looks for the order number on the stock of the same products in the order's database. Bulk stock has no tags, so a Bulk item's order added from another browser is not recognized.
- **A lost connection can leave a stock change uncertain.** The line then shows **Check stock**. Compare the amount in OQM and answer there; nothing is sent again until you do.

## Stores

| Store                                                 | Product pages  | Carts          | Order details            |
| ----------------------------------------------------- | -------------- | -------------- | ------------------------ |
| Amazon and Walmart                                    | Tested by hand | Tested by hand | Tested on real orders    |
| AliExpress, eBay, Home Depot, Lowe's, Target and Temu | Tested by hand | Tested by hand | Not tested on real pages |

- Stores change their pages without notice, which can stop one being read until its store file is updated.
- Search results and other product lists are not read, and carts show at most 20 products.
- Opening any order's details page, including an old order's, puts the order in the inbox to review. Dismiss the ones you don't want.
- Thank-you pages are not read.
- A receipt that lists the same product twice has to be entered by hand.
- An eBay checkout with several sellers makes several orders, each imported separately. An eBay listing's variations share one item number, so check the variant before linking.
- Home Depot and Lowe's orders link to the order history page, not to the order.
- Product IDs typed by hand are checked against the store's format only, not for whether the product exists.
- Stores besides the eight built in work in two ways. **Add Receipt by Hand** and **Search OQM** work with any store without adding it. Its product pages, carts and orders are read only after it is added with **Teach this store** or a store file. Teaching starts on a real order, which can be an old one.

## Orders and stock

- Received orders are not detected from OQM, so set each item's delivery status by hand. This waits on the non-storage options planned for OQM.
- Quantities are added exactly as bought, so a pack of 12 counts as 1 unless you change the quantity. If you do, also rename the item to match (for example, from "Pencils, 12 pack" to "Pencil").
- Purchases go to a storage block that already exists in OQM: the default storage block, or one chosen for each order or receipt.
- Orders, history and settings stay in one browser. Move them with **Local data → Export backup**.

## Large databases

- Products are matched by their codes in databases of up to 5,000 items. Above that, use **Search OQM** by name.
- Only the first 100 storage blocks, 100 categories and 100 name search results are listed.
- Only the first 2,000 stock entries of an item are read, so removing an order from an item with more may miss some of its stock.
- The sidebar shows up to 20 storage locations for an item.

## Browsers and servers

- **Firefox:** adding stock and orders, and signing in to a real server, have not been tested by hand. A server on this computer (localhost) works only on the standard port.
- **Opera:** the sidebar opens as a popup, which closes when you click outside it.
- **Brave and Opera** have not been tested by hand with this version.
- The sidebar's side is the browser's own setting, which extensions can't change.
- The browser itself must trust the server's certificate: clicking through the warning on OQM's website is not enough for the extension. The server also needs a [one-time setup](ADMIN_SETUP.md).
- Nothing works offline except looking at what is already in the purchase inbox.

## Accessibility

- Screen readers: tested with Windows Narrator and NVDA only, and not on the newest purchase inbox pages.
- The extension is in English only.
