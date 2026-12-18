/**
 * Error codes. Each message the extension shows for a problem ends with its code, such as
 * "(Error CONN-01)". The code tells developers where it came from, and the Help page explains it
 * below (see errorsHelp in src/ui/app.ts). A code's prefix names its group:
 *
 *   CONN   reaching the OQM server        SIGN   signing in (Keycloak)
 *   OQM    answers from the OQM server    DB     databases
 *   STOCK  stock and storage blocks       MATCH  matching store products to OQM items
 *   UNSURE stock changes with an unknown outcome
 *   ORDER  orders and receipts
 *   PAGE   store pages                    FILE   imported and exported files
 *   IMG    product pictures               EXT    the extension itself
 *
 * tests/errors.test.ts checks that every code used in src/ is listed here.
 */
export interface ErrorHelp {
  /** What happened, in plain words. */
  title: string;
  /** Why it usually happens. */
  why: string;
  /** What to do about it. */
  fix: string;
}

export const ERROR_GROUPS: Record<string, string> = {
  CONN: 'Reaching the OQM server',
  SIGN: 'Signing in',
  OQM: 'Answers from the OQM server',
  DB: 'Databases',
  STOCK: 'Stock and storage blocks',
  MATCH: 'Matching store products to OQM items',
  UNSURE: 'Stock changes that may not have happened',
  ORDER: 'Orders and receipts',
  PAGE: 'Store pages',
  FILE: 'Files',
  IMG: 'Product pictures',
  EXT: 'The extension itself',
};

export const ERROR_HELP: Record<string, ErrorHelp> = {
  'CONN-01': {
    title: "Can't reach the OQM server",
    why: "The extension sent a request to OQM and got no answer at all. This is almost always one of three things: you're not on the server's network or VPN, the server is down, or your browser doesn't trust the server's certificate yet.",
    fix: "Open the server's address in a normal browser tab. If you see “Your connection is not private”, install the certificate (see Certificate trouble). If the page doesn't load at all, connect to the VPN or ask your administrator whether the server is running.",
  },
  'CONN-02': {
    title: "Can't reach the server at this address",
    why: 'While checking your connection settings, the address gave no answer.',
    fix: "Check the server address for typos (it should look like https://10.1.6.27), connect to the server's network or VPN, and make sure the certificate is installed.",
  },
  'CONN-03': {
    title: "Can't reach the sign-in service",
    why: 'OQM signs people in through a separate service called Keycloak, on the same server. It did not answer.',
    fix: 'Follow the steps for CONN-01. If the OQM website itself loads but sign-in does not, tell your administrator that Keycloak may be down.',
  },
  'CONN-04': {
    title: 'The browser was not allowed to contact the server',
    why: 'Browsers ask before an extension may talk to a website. The request was declined, or the window was closed.',
    fix: 'Try again and choose Allow when the browser asks. You can check this in your browser’s extension details, under Site access.',
  },
  'CONN-05': {
    title: "The server address isn't in the right form",
    why: 'Only the start of the address is needed, without any page after it.',
    fix: 'Enter just the server, such as https://10.1.6.27.',
  },
  'CONN-06': {
    title: 'The server address must start with https://',
    why: 'Sign-in details are only sent over a secure connection. Plain http:// is allowed only for a server on this computer (localhost).',
    fix: 'Change http:// to https:// at the start of the address.',
  },
  'CONN-07': {
    title: 'The OQM server took too long to answer',
    why: 'The server did not reply within 12 seconds. It may be busy, or the network is slow.',
    fix: 'Wait a minute and try again. If it keeps happening, tell your administrator.',
  },
  'SIGN-01': {
    title: "You're not signed in",
    why: 'Adding to or looking things up in OQM needs you to be signed in on this browser.',
    fix: 'Open Connection settings and choose Log in.',
  },
  'SIGN-02': {
    title: 'Your sign-in has expired',
    why: 'OQM no longer accepts the sign-in saved in this browser, usually because it expired or you signed out somewhere else.',
    fix: 'Choose Log in again. Turn on “Stay signed in” to be asked less often.',
  },
  'SIGN-03': {
    title: "Your sign-in couldn't be renewed",
    why: 'The extension tried to refresh your sign-in in the background and could not.',
    fix: 'Choose Log in again.',
  },
  'SIGN-04': {
    title: 'The server expects a client secret',
    why: 'The extension’s client in Keycloak is set up to need a secret. The extension doesn’t use one: you sign in with your own account.',
    fix: 'Ask your OQM administrator to turn Client authentication off for the extension’s client in Keycloak (see For administrators).',
  },
  'SIGN-06': {
    title: 'The sign-in realm was not found',
    why: 'The server answered, but it has no sign-in area (realm) with the name the extension uses. The address may point to a different server.',
    fix: 'Check the server address. If it is right, tell your administrator.',
  },
  'SIGN-07': {
    title: "The server isn't set up for this extension",
    why: 'Keycloak does not allow sign-ins that return to this extension’s address. Chrome, Brave and Opera share one address; Firefox has its own. The error message shows the one for this browser.',
    fix: 'Send your administrator the redirect address from the error message, and ask them to allow it for the extension’s client (see For administrators).',
  },
  'SIGN-08': {
    title: "The sign-in didn't finish",
    why: 'The sign-in window was closed early, timed out, or returned something unexpected.',
    fix: 'Choose Log in again and finish signing in on the window that opens.',
  },
  'SIGN-09': {
    title: 'The sign-in service refused the request',
    why: 'Keycloak answered with an error. The message shows its HTTP code, which your administrator can look up.',
    fix: 'Try again. If it keeps happening, send the error code and message to your administrator.',
  },
  'SIGN-10': {
    title: 'The sign-in service sent back something unexpected',
    why: 'Keycloak answered, but without the sign-in token the extension needs.',
    fix: 'Try again. If it keeps happening, tell your administrator.',
  },
  'OQM-01': {
    title: "Your OQM account isn't allowed to do this",
    why: 'You are signed in, but your account does not have permission for this database or action.',
    fix: 'Ask your OQM administrator to give your account access (see For administrators), or choose another database.',
  },
  'OQM-02': {
    title: 'OQM refused the change',
    why: 'OQM checked what was sent and did not accept it. The message says which step was refused, and OQM’s own reason when it gives one.',
    fix: 'Read the reason, change the field it names, and try again. If OQM couldn’t read what was sent, the extension and this version of OQM don’t agree on its format: send feedback with the message and the product.',
  },
  'OQM-03': {
    title: "OQM couldn't find it",
    why: 'The item, storage block or database no longer exists in OQM. Someone may have deleted or merged it.',
    fix: 'Refresh, then choose it again.',
  },
  'OQM-04': {
    title: 'The OQM server had a problem',
    why: 'OQM itself failed while handling the request (an HTTP 500-range error). It is not something you did.',
    fix: 'Wait a few minutes and try again. If it keeps happening, send the error code to your administrator.',
  },
  'OQM-05': {
    title: 'OQM gave an unexpected answer',
    why: 'OQM answered with an HTTP error code the extension does not expect.',
    fix: 'Try again. If it keeps happening, send the message to your administrator.',
  },
  'OQM-06': {
    title: "OQM's answer couldn't be read",
    why: 'Something answered, but not in the form OQM uses. A login page or proxy may be in the way.',
    fix: 'Check the server address, then try again.',
  },
  'OQM-07': {
    title: 'This database has too many items to check',
    why: 'To find a product by its codes, the extension reads the whole database, up to 5,000 items.',
    fix: 'Use Search OQM to find the item by name instead.',
  },
  'OQM-08': {
    title: "That OQM ID isn't valid",
    why: 'An item or storage block ID was missing or damaged, usually because a list was out of date.',
    fix: 'Refresh, then choose the item or storage block again.',
  },
  'DB-01': {
    title: 'No database chosen',
    why: 'OQM keeps items in separate databases, and this needs to know which one.',
    fix: 'Choose a database in the sidebar’s quick settings (the gear) or in Connection settings.',
  },
  'DB-02': {
    title: "That database name isn't valid",
    why: 'Database names use only letters, digits, dots, underscores and hyphens.',
    fix: 'Choose the database from the list instead of typing it.',
  },
  'DB-03': {
    title: 'Your connection settings changed',
    why: 'The server or database changed while this was open, so the list on screen is out of date.',
    fix: 'Refresh the sidebar (or the page) and try again.',
  },
  'STOCK-01': {
    title: 'Choose a storage block',
    why: 'Stock is always stored somewhere in OQM: a storage block such as a shelf, bin or room.',
    fix: 'Choose a storage block, or set the quantity to 0 to add the item without stock.',
  },
  'STOCK-02': {
    title: 'No storage block for the order',
    why: 'Orders and receipts are added to the default storage block, or else to the one chosen for the order or receipt. Neither is chosen, no default database is chosen, or the order belongs to another database.',
    fix: 'Choose a storage block on the order in the sidebar, above Add to OQM, or on the receipt. Or choose a default database, then a default storage block, in the sidebar’s settings or on the Item management tab of Connection settings. Then try again.',
  },
  'STOCK-04': {
    title: 'A Unique - Single item can only hold one',
    why: 'Unique - Single items are for one-of-a-kind things. OQM allows only one stored item for them.',
    fix: 'Add 1, or remove the stored item in OQM first. For several, use a Unique - Multi item.',
  },
  'MATCH-01': {
    title: 'Several OQM items share this product’s codes',
    why: 'The product’s UPC, store ID or model number is on more than one OQM item, so the extension can’t tell which one is meant.',
    fix: 'In OQM, merge the duplicate items or remove the code from all but one, then refresh.',
  },
  'MATCH-02': {
    title: 'These codes already belong to another item',
    why: 'You chose to link the product to one OQM item, but its codes are already on a different one.',
    fix: 'Use the item that already has the codes, or remove them from it in OQM first.',
  },
  'MATCH-03': {
    title: 'This item may already have been created',
    why: 'An earlier attempt to create the item may have reached OQM even though no answer came back.',
    fix: 'Search OQM for the item and link it, instead of creating it again.',
  },
  'UNSURE-01': {
    title: 'A stock change may or may not have reached OQM',
    why: 'The connection dropped while stock was being added or removed, so the extension can’t tell whether OQM saved it. It stops rather than risk counting it twice.',
    fix: 'Check the stored amount in OQM, then answer the question shown: Yes if the change is there, No if it is not. See the section on this below.',
  },
  'UNSURE-02': {
    title: 'Answer the stock question first',
    why: 'This line has a stock change with an unknown outcome (UNSURE-01).',
    fix: 'Answer whether the stock reached OQM, then edit the line.',
  },
  'ORDER-01': {
    title: 'That order or line is no longer saved',
    why: 'It was removed or cleared, possibly in another tab.',
    fix: 'Refresh the page.',
  },
  'ORDER-02': {
    title: 'This order has already been handled',
    why: 'The order was already imported or ignored.',
    fix: 'Nothing to do. Refresh to see its current state.',
  },
  'ORDER-03': {
    title: "This line can't be changed",
    why: 'Its stock is already in OQM.',
    fix: 'Change it in OQM directly, or mark the line cancelled to take its stock back out.',
  },
  'ORDER-04': {
    title: 'Some products still need matching',
    why: 'Every line of an order must be linked to an OQM item, set to create a new one, or skipped.',
    fix: 'Open the lines marked as needing attention and choose for each.',
  },
  'ORDER-05': {
    title: 'This order needs review',
    why: 'Orders are only added to OQM after you confirm them.',
    fix: 'Review the order, check the quantities and approve it.',
  },
  'ORDER-06': {
    title: 'Import this line first',
    why: 'Delivery status only changes stock that is already in OQM.',
    fix: 'Import the order, then change the line’s delivery status.',
  },
  'ORDER-07': {
    title: 'The receipt is incomplete',
    why: 'A receipt needs an order number and at least one product, and the page did not show both.',
    fix: 'Open the order’s detail page on the store and try again, or add the receipt by hand.',
  },
  'ORDER-08': {
    title: 'This order is being added to OQM',
    why: 'Items can’t be taken out of an order while its stock is being written to OQM.',
    fix: 'Wait a moment, refresh, and try again.',
  },
  'ORDER-09': {
    title: 'Orders have the same number',
    why: 'The order number was already entered in this browser, or is on stock already in OQM. Adding it could count the stock twice.',
    fix: 'In the purchase inbox, click the trash can on any copy you want to delete, then choose Save changes. Nothing is added or deleted until you save.',
  },
  'PAGE-01': {
    title: 'Open the sidebar from the toolbar',
    why: 'Browsers only let the sidebar open after a click on the extension.',
    fix: 'Click the extension’s toolbar button.',
  },
  'PAGE-02': {
    title: 'This page isn’t a supported store page',
    why: 'Only the main page of a store the extension knows can send it products or orders.',
    fix: 'Reload the page. To read a new store, use Teach this store in the sidebar.',
  },
  'PAGE-03': {
    title: 'The page’s information didn’t check out',
    why: 'The page sent a product or receipt that doesn’t match the page itself, or is not in the form the store uses. The store may have changed its website.',
    fix: "Reload the page and try again. If it keeps happening on this store, use Can't read an item? in the sidebar to report it.",
  },
  'PAGE-04': {
    title: 'The same product appears twice on the receipt',
    why: 'The extension won’t guess how to combine repeated rows.',
    fix: 'Add the receipt by hand with the right quantities.',
  },
  'PAGE-05': {
    title: 'The order couldn’t be saved',
    why: 'The store page sent the order, but the extension did not save it.',
    fix: 'Reload the store page and try again.',
  },
  'PAGE-06': {
    title: 'Unknown store',
    why: 'The product came from a store that is no longer set up, for example a removed store file.',
    fix: 'Import the store file again on the Stores page.',
  },
  'FILE-01': {
    title: 'This CSV is missing columns',
    why: 'Import Purchase Inbox reads files in the form Export Purchase Inbox makes.',
    fix: 'Export from the extension, edit that file, and import it. Keep the header row.',
  },
  'FILE-02': {
    title: 'Nothing to import in this CSV',
    why: 'The file has its columns, but no rows the extension could read.',
    fix: 'Check that the file has rows under its header row.',
  },
  'FILE-03': {
    title: "That file isn't an OQM backup",
    why: 'Restore only reads files made by Export backup.',
    fix: 'Choose the .json file Export backup saved.',
  },
  'FILE-04': {
    title: 'Local order history is full',
    why: 'The extension keeps up to 1,000 orders in this browser.',
    fix: 'Export a backup, then clear completed history on the Local data page.',
  },
  'FILE-05': {
    title: 'Too many stores added',
    why: 'There is a limit on how many store files can be added.',
    fix: 'Remove a store you no longer use on the Stores page.',
  },
  'FILE-06': {
    title: "That store file can't be used",
    why: 'The file has a mistake, such as a missing comma or a field in the wrong form. The message names the field or line.',
    fix: 'Fix what the message names. The store template explains every field.',
  },
  'FILE-07': {
    title: 'The store was not allowed on its website',
    why: 'Adding a store asks the browser to let the extension read that website, and that was declined.',
    fix: 'Add the store again and choose Allow.',
  },
  'IMG-01': {
    title: "The product picture couldn't be downloaded",
    why: 'The store did not send the picture. The item is saved without it.',
    fix: 'Nothing is required. You can add a picture in OQM later.',
  },
  'IMG-02': {
    title: "The product picture isn't a supported type",
    why: 'OQM accepts JPEG, PNG, WebP and GIF pictures.',
    fix: 'Nothing is required. Add a picture in OQM later if you want one.',
  },
  'IMG-03': {
    title: 'The product picture is too large',
    why: 'Pictures over 10 MB are not saved.',
    fix: 'Nothing is required. Add a smaller picture in OQM later.',
  },
  'IMG-04': {
    title: "OQM didn't accept the product picture",
    why: 'The picture was sent, but OQM did not return it as saved.',
    fix: 'Nothing is required. Try adding the picture in OQM directly.',
  },
  'EXT-01': {
    title: 'Something went wrong',
    why: 'An unexpected problem inside the extension. Details were written to the browser’s console for developers.',
    fix: 'Try again. If it keeps happening, turn the extension off and back on in your browser’s extensions page, and use Send feedback, including the error code.',
  },
  'EXT-02': {
    title: 'The extension was updated',
    why: 'A newer version was installed while this page was open, so it restarted.',
    fix: 'Reopen the sidebar or page, then try again.',
  },
  'EXT-03': {
    title: "The extension didn't respond",
    why: 'Its background part stopped or was restarting.',
    fix: 'Turn the extension off and back on in your browser’s extensions page, then try again.',
  },
  'EXT-04': {
    title: 'Request blocked for safety',
    why: 'Only the extension’s own pages may make this request. Something else, such as another page or extension, tried to.',
    fix: 'Reload the page. If it keeps happening, use Send feedback.',
  },
};

/**
 * A message's error code, such as "CONN-01" in "… (Error CONN-01)". A message wrapping another
 * keeps the inner one's code at the end, so the last code is the one shown.
 */
export function errorCode(message: string): string | undefined {
  return [...message.matchAll(/\(Error ([A-Z]+-\d{2})\)/g)].at(-1)?.[1];
}
