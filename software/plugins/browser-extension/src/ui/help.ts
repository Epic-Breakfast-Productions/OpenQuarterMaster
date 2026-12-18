// The Help page, with the first-time and server setup steps also shown in Connection settings' Help tab.
import { DEFAULT_SETTINGS } from '../domain';
import { ERROR_GROUPS, ERROR_HELP } from '../errors';
import { redirectAddress } from '../store';
import { esc } from './rpc';

/**
 * Removes the space Prettier's line breaks leave between an inline tag and the punctuation around
 * it, so "<strong>Sign in</strong>\n." reads "Sign in." and "(\n<code>" reads "(<code>".
 */
const tidy = (html: string) =>
  html
    .replace(/(<\/(?:code|strong|a|span)>)\s+([.,;:)])/g, '$1$2')
    .replace(/\(\s+(<(?:code|strong))/g, '($1');

/** First-time setup, shown in Connection settings' Help tab and on the Help page. */
export function gettingStarted() {
  return tidy(/* HTML */ `
    <h2>Getting Started</h2>
    <p class="muted">If you have trouble with any of these steps, ask your OQM administrator.</p>
    <h3>1. Install the extension</h3>
    <p>
      Install OQM Browser Extension from the Chrome Web Store (Chrome, Brave and Opera) or Firefox
      Browser Add-ons (Firefox). It updates itself and keeps your settings. Open the sidebar with
      the extension’s toolbar button; it does not open on browser pages or new tabs, and in Opera it
      opens as a popup.
    </p>
    <p class="muted">
      Removing the extension deletes its settings and purchase records, so export a backup on the
      Local Data page first if you want to keep them.
    </p>
    <h3>2. Make sure your browser trusts the server</h3>
    <p>
      The extension can reach your OQM server only when the browser trusts the server’s certificate,
      and clicking through a warning on OQM’s website is not enough. If OQM’s website opens in this
      browser without a certificate warning, skip this step. Otherwise, get the certificate file
      (usually
      <code>oqmSystemCaRootCert.crt</code>
      ) and its thumbprint from your administrator, check that the thumbprint matches, and install
      the file:
    </p>
    <details>
      <summary>Firefox (any system)</summary>
      <p>
        Open Settings, then Privacy &amp; Security, and click
        <strong>View Certificates</strong>
        . On the Authorities tab, click
        <strong>Import</strong>
        , choose the file and check Trust this CA to identify websites.
      </p>
    </details>
    <details>
      <summary>Windows (Chrome, Edge, Brave and Opera)</summary>
      <ol>
        <li>
          Click
          <strong>Install Certificate…</strong>
          and choose
          <strong>Current User</strong>
          .
        </li>
        <li>
          Choose
          <strong>Place all certificates in the following store</strong>
          , click Browse and choose
          <strong>Trusted Root Certification Authorities</strong>
          .
        </li>
        <li>Finish, then click Yes on the security warning.</li>
      </ol>
    </details>
    <details>
      <summary>macOS</summary>
      <p>
        Add the file to the login keychain in Keychain Access. Then open the certificate, expand
        Trust and set When using this certificate to
        <strong>Always Trust</strong>
        .
      </p>
    </details>
    <details>
      <summary>Linux (Chrome, Brave and Opera)</summary>
      <p>
        Go to
        <code>chrome://certificate-manager</code>
        (
        <code>brave://certificate-manager</code>
        in Brave; in Opera, search its settings for “certificates”). Open Local certificates, then
        Custom, click
        <strong>Import</strong>
        and trust the file for websites.
      </p>
    </details>
    <p>
      Then reopen the browser and check that OQM’s website opens without a certificate warning. If
      the thumbprint does not match, do not install the file; tell your administrator.
    </p>
    <h3>3. Connect</h3>
    <ol>
      <li>
        In Connection Settings, check the server address (
        <code>https://10.1.6.27</code>
        by default) and click
        <strong>Sign in</strong>
        .
      </li>
      <li>
        Allow access to the server if the browser asks, then sign in with your OQM account on the
        page that opens.
      </li>
      <li>
        Once “Signed in as” and your name appear, choose a default database, or leave it blank to
        choose one each time.
      </li>
      <li>Refresh any store tabs that were already open.</li>
    </ol>
  `);
}
/**
 * What an administrator does once per OQM server, shown in the same places as gettingStarted.
 * Keep it in step with ADMIN_SETUP.md.
 */
export function serverSetup() {
  const { clientId, realm } = DEFAULT_SETTINGS;
  return tidy(/* HTML */ `
    <h2>For Administrators: Server Setup</h2>
    <p class="muted">
      Complete these steps once for each OQM server. Users then sign in with their own OQM accounts.
    </p>
    <h3>1. Open Keycloak’s admin console</h3>
    <p>
      Sign in at
      <code>https://10.1.6.27/infra/keycloak/admin/</code>
      and switch to the
      <code>${esc(realm)}</code>
      realm.
    </p>
    <h3>2. Create the client</h3>
    <p>
      <a href="oqm-browser-extension.json" download="oqm-browser-extension.json">
        Download the Keycloak client file
      </a>
    </p>
    <p>
      Under Clients, choose Import client, select the file and save. The file contains every setting
      listed below and no passwords or secrets. If the client already exists, compare it with the
      list instead.
    </p>
    <p>
      To create the client manually, choose Create client, enter the following settings, leave
      everything else off or blank, and save.
    </p>
    <ul>
      <li>
        Client type:
        <strong>OpenID Connect</strong>
      </li>
      <li>
        Client ID, exactly:
        <code>${esc(clientId)}</code>
      </li>
      <li>
        Client authentication:
        <strong>Off</strong>
        (this makes it a public client, with no secret)
      </li>
      <li>
        Standard flow:
        <strong>On</strong>
        , with every other flow off
      </li>
      <li>
        PKCE Method:
        <strong>S256</strong>
        (in some Keycloak versions, on the Advanced tab after saving)
      </li>
      <li>
        Valid redirect URIs, one per line:
        <pre>
https://fafeaijngkbigimjfncccefdlgcbjnei.chromiumapp.org/
https://da024066c0a44e9886a783980c302b038d51e9e9.extensions.allizom.org/</pre
        >
        The first is for Chrome, Brave and Opera, and the second for Firefox. This browser uses
        <code>${esc(redirectAddress())}</code>
      </li>
    </ul>
    <p>
      <strong>Never use * as a redirect URI.</strong>
      It would allow other websites to gain access to users’ OQM accounts.
    </p>
    <h3>3. Check the client’s scopes</h3>
    <p>On the client’s Client scopes tab, add any of the following that are missing:</p>
    <ul>
      <li>
        Default:
        <code>microprofile-jwt</code>
        (the username and roles OQM reads),
        <code>profile</code>
        ,
        <code>email</code>
        ,
        <code>roles</code>
        and, if listed,
        <code>basic</code>
      </li>
      <li>
        Optional:
        <code>offline_access</code>
        (required for Stay signed in)
      </li>
      <li>
        Open the scope whose name ends in
        <code>-dedicated</code>
        and, on its Scope tab, confirm that Full scope allowed is on.
      </li>
    </ul>
    <h3>4. Check user permissions</h3>
    <p>
      The client needs no roles of its own: each user can do only what their own OQM account
      permits. Users need
      <code>inventoryView</code>
      to look up items and
      <code>inventoryEdit</code>
      to create items and change stock, both of which OQM’s users group has.
    </p>
    <h3>5. Share the server’s certificate</h3>
    <p>
      Users whose browsers do not yet trust the server need its CA certificate and thumbprint. To
      find the certificate and print its thumbprint:
    </p>
    <pre>
sudo find / -name "oqmSystemCaRoot*" 2&gt;/dev/null
openssl x509 -in oqmSystemCaRootCert.crt -noout -fingerprint -sha1</pre
    >
    <h3>6. Test, then notify users</h3>
    <p>
      In Connection Settings, sign in with an ordinary account and choose
      <strong>Test connection</strong>
      ; every step should pass. Then direct users to the extension in their browser’s store and to
      Getting Started, along with the certificate and thumbprint if they need them.
    </p>
    <details>
      <summary>If sign-in fails</summary>
      <ul>
        <li>SIGN-04: Client authentication is on. Turn it off.</li>
        <li>SIGN-06: the server address is wrong, or the server has no ${esc(realm)} realm.</li>
        <li>
          SIGN-07: the client is missing, disabled or has a different ID, or it does not allow the
          redirect address shown in the message.
        </li>
        <li>
          OQM-01: the account lacks a required role (step 4), or the client lacks microprofile-jwt
          or Full scope allowed (step 3).
        </li>
        <li>Sign-in fails only when Stay signed in is on: offline_access is missing (step 3).</li>
      </ul>
    </details>
    <details>
      <summary>Revoking access</summary>
      <p>
        To turn the extension off for everyone, disable the
        <code>${esc(clientId)}</code>
        client; the rest of OQM is unaffected. Anyone already signed in may keep access for a few
        minutes.
      </p>
    </details>
  `);
}
// The Help page's sections, by id, in the order of its Help topics links. The administrators'
// section is last, with its link on a line of its own.
const HELP_TOPICS = [
  ['help-start', 'Getting started'],
  ['help-certificates', 'Certificate trouble'],
  ['help-matching', 'How matching works'],
  ['help-purchase-details', 'Where purchase details end up'],
  ['help-uncertain', 'Unconfirmed stock changes'],
  ['help-troubleshooting', 'Troubleshooting'],
  ['help-stores', 'Adding a store'],
  ['help-errors', 'Error codes'],
];
const ADMIN_TOPIC = ['help-admin', 'For administrators'];
const TOPIC_NAMES = new Map([...HELP_TOPICS, ADMIN_TOPIC] as [string, string][]);
// The Help section with background for each group of error codes (see src/errors.ts).
const GROUP_SECTIONS: Record<string, string> = {
  CONN: 'help-certificates',
  SIGN: 'help-start',
  MATCH: 'help-matching',
  STOCK: 'help-purchase-details',
  UNSURE: 'help-uncertain',
  PAGE: 'help-troubleshooting',
  FILE: 'help-stores',
};
/** Every error code, by group, each with what it means and what to do. */
function errorsHelp() {
  const codes = Object.keys(ERROR_HELP);
  return Object.entries(ERROR_GROUPS)
    .map(([group, name]) => {
      const section = GROUP_SECTIONS[group];
      const entries = codes
        .filter((code) => code.startsWith(`${group}-`))
        .map((code) => {
          const { title, why, fix } = ERROR_HELP[code];
          return /* HTML */ `
            <div class="error-help" id="code-${code}" tabindex="-1">
              <h4>
                <code>${code}</code>
                ${esc(title)}
              </h4>
              <p>${esc(why)}</p>
              <p>
                <strong>What to do:</strong>
                ${esc(fix)}
              </p>
            </div>
          `;
        })
        .join('');
      return /* HTML */ `
        <details class="error-group">
          <summary>${group} · ${esc(name)}</summary>
          ${section
            ? `<p class="muted">Background: <a href="#help" data-help-section="${section}">${esc(TOPIC_NAMES.get(section))}</a></p>`
            : ''}
          ${entries}
        </details>
      `;
    })
    .join('');
}
/** Links to Help page sections, as the Help topics list shows them. */
const topicLinks = (topics: string[][]) =>
  topics
    .map(([id, name]) => `<li><a href="#help" data-help-section="${id}">${esc(name)}</a></li>`)
    .join('');
/** The Help page. */
export function help() {
  return tidy(/* HTML */ `
    <nav class="card setting-card wide help-nav" aria-label="Help topics">
      <h2>Help Topics</h2>
      <ul class="help-topics">
        ${topicLinks(HELP_TOPICS)}
      </ul>
      <ul class="help-topics help-admin-topic">
        ${topicLinks([ADMIN_TOPIC])}
      </ul>
    </nav>
    <section class="card setting-card" id="help-start" tabindex="-1">${gettingStarted()}</section>
    <section class="card setting-card" id="help-certificates" tabindex="-1">
      <h2>Certificate Trouble</h2>
      <p>
        If OQM’s website shows a certificate warning in this browser, or opens only after you click
        through one, the extension cannot reach the server (errors CONN-01, CONN-02 and CONN-03).
        Unlike you, it cannot click through the warning, so install the certificate as described in
        step 2 of Getting Started.
      </p>
      <h3>If it still fails after installing</h3>
      <ul>
        <li>
          Close every browser window and reopen the browser, since it reads certificates only at
          start-up.
        </li>
        <li>
          Check that the certificate is in
          <strong>Trusted Root Certification Authorities</strong>
          (Windows) or set to
          <strong>Always Trust</strong>
          (macOS), not in a personal or intermediate store.
        </li>
        <li>Firefox keeps its own certificate list, so install it in Firefox as well.</li>
        <li>
          Check your computer’s date and time, since a clock that is far off makes every certificate
          look invalid.
        </li>
      </ul>
    </section>
    <section class="card setting-card" id="help-matching" tabindex="-1">
      <h2>How Matching Works</h2>
      <p>
        The extension marks a store product as
        <strong>In OQM</strong>
        only when one of the OQM item’s identifiers exactly matches one of the product’s codes:
      </p>
      <ul>
        <li>its store ID, such as an Amazon ASIN or a Walmart item number</li>
        <li>its UPC, EAN, GTIN or ISBN barcode number</li>
        <li>its model or part number</li>
      </ul>
      <p>
        Names are never compared, so two products both named “Pencils (12 pack)” are treated as
        different items unless they share a code. This keeps stock from being added to the wrong
        item. To check for an item by name, use
        <strong>Search OQM</strong>
        in the sidebar.
      </p>
      <p>
        Every database is checked, starting with the default database (set in the sidebar’s quick
        settings or in Connection Settings), and the first database with a match is used.
      </p>
      <h3>What the labels mean</h3>
      <ul>
        <li>
          <strong>In OQM</strong>
          : exactly one item has one of the product’s codes.
        </li>
        <li>
          <strong>No OQM items match this product page</strong>
          : no item has its codes. Search OQM by name, or turn on Search by ID, then link the
          matching item (which adds the product’s codes to it), or create a new item.
        </li>
        <li>
          <strong>Multiple matches</strong>
          : several items share its codes (MATCH-01). Merge them in OQM, or remove the code from all
          but one.
        </li>
        <li>
          <strong>Not checked</strong>
          : the product has not been looked up yet, or you are not signed in.
        </li>
      </ul>
      <p>
        When a product is saved to an existing item, its codes, specifications and keywords are
        added to the item without changing anything the item already has.
      </p>
    </section>
    <section class="card setting-card" id="help-purchase-details" tabindex="-1">
      <h2>Where Purchase Details End Up</h2>
      <p>
        Details that vary with each purchase (the price, store, product page and order number) are
        kept with the stock where the item’s storage type allows it:
      </p>
      <ul>
        <li>
          <strong>Amount List</strong>
          and
          <strong>Unique</strong>
          items: each purchase is added as its own stored entry, with the price, the store as a
          keyword and the product page as a “Link” attribute. Orders also add an “Order” attribute,
          and a “Bought as” attribute when the store’s product name differs from the item’s.
        </li>
        <li>
          <strong>Bulk</strong>
          items: each purchase is recorded as a line under “Purchases:” in the item’s description,
          since Bulk stock has no room for purchase details.
        </li>
        <li>
          Saving a product from the sidebar with a quantity of
          <strong>0</strong>
          also records the purchase in the description, since there is no stock to keep it with.
        </li>
        <li>
          <strong>Orders and receipts</strong>
          always add a line under “Purchases:”, with the order number, whatever the storage type.
        </li>
      </ul>
      <p>
        Each line gives the date, quantity, price, store, order number and product link. Lines are
        added below the item’s existing description, which is never removed or changed.
      </p>
      <p>
        Orders and receipts go into the default storage block, set in the sidebar’s quick settings
        or on the Item management tab of Connection Settings. Without a default, you choose a block
        for each order or receipt (STOCK-02).
      </p>
    </section>
    <section class="card setting-card" id="help-uncertain" tabindex="-1">
      <h2>“A stock change may or may not have reached OQM”</h2>
      <p>
        Occasionally the connection drops just as stock is being added or removed. OQM may or may
        not have saved the change, and the extension cannot tell which. Because trying again could
        count the same stock twice, the extension stops and asks you (UNSURE-01):
      </p>
      <ol>
        <li>Open the item in OQM and check its stored amount in that storage block.</li>
        <li>
          If the change is there, choose
          <strong>OQM's stock shows the change</strong>
          . The extension records it as done and never writes it again.
        </li>
        <li>
          If it is not, choose
          <strong>OQM's stock is unchanged</strong>
          so the extension can try again.
        </li>
      </ol>
      <p>
        Until you answer, that line cannot be edited (UNSURE-02) and nothing for it is written to
        OQM.
      </p>
    </section>
    <section class="card setting-card" id="help-troubleshooting" tabindex="-1">
      <h2>Troubleshooting</h2>
      <details>
        <summary>The sidebar shows nothing, or asks you to open an item</summary>
        <p>
          Reload the store tab, since pages opened before the extension was installed or updated
          cannot be read until they are reloaded. The sidebar does not open on browser pages such as
          new tabs or settings.
        </p>
      </details>
      <details>
        <summary>“Couldn't read an item on this page”</summary>
        <p>
          The extension could not find the product’s details. Wait for the page to finish loading,
          then choose Refresh inventory. For a store the extension does not support, use
          <strong>Teach this store</strong>
          in the sidebar, or
          <strong>Can't read an item?</strong>
          to request support.
        </p>
      </details>
      <details>
        <summary>A product shows “No OQM items match” but it is already in OQM</summary>
        <p>
          The OQM item has none of the product’s codes (see How Matching Works). Use
          <strong>Find an existing OQM item</strong>
          to link it, which adds the codes so it matches from then on.
        </p>
      </details>
      <details>
        <summary>Items went to the wrong database</summary>
        <p>
          New items go to the default database, chosen in Connection Settings or the sidebar’s quick
          settings (the gear), unless another database is chosen in the new item form. Stock goes to
          the database the item was found in, which is shown under the item’s name.
        </p>
      </details>
      <details>
        <summary>The Login button keeps coming back</summary>
        <p>
          Your sign-in has expired (SIGN-02). Turn on “Stay signed in” in Connection Settings to be
          asked less often.
        </p>
      </details>
      <details>
        <summary>Nothing happens when I click, or the extension seems stuck</summary>
        <p>
          Turn the extension off and back on in your browser’s extensions page, then reload the
          store tab (EXT-03). If the extension has just updated itself, reopen the sidebar (EXT-02).
        </p>
      </details>
      <details>
        <summary>An order from a receipt was not captured</summary>
        <p>
          Open the order’s details page on the store and reload it, or
          <a href="#manual">add the receipt by hand</a>
          . Receipts need an order number and their products (ORDER-07).
        </p>
      </details>
      <details>
        <summary>Reporting a problem</summary>
        <p>
          Use
          <strong>Send feedback</strong>
          in the sidebar’s quick settings, and include the error code (such as
          <code>CONN-01</code>
          ) and what you were doing.
        </p>
      </details>
    </section>
    <section class="card setting-card" id="help-stores" tabindex="-1">
      <h2>Adding a Store</h2>
      <p>
        To read a store the extension does not support yet, open one of your past orders' details
        pages on it, open the sidebar and choose
        <strong>Teach this store</strong>
        , or add a store file on the
        <a href="#stores">Stores</a>
        page. Teaching starts on that order, then reads two product pages and your cart.
      </p>
      <p>
        Any store works without adding it:
        <strong>Add Receipt by Hand</strong>
        records an order from any store, and
        <strong>Search OQM</strong>
        works on any website.
      </p>
      <p>
        <a href="store-template.jsonc" download="store-template.jsonc">
          Download the store template
        </a>
        to write a store file by hand. It explains every field and how to find the right selector
        for each part of a page.
      </p>
    </section>
    <section class="card setting-card" id="help-errors" tabindex="-1">
      <h2>Error Codes</h2>
      <p class="muted">
        Every problem message ends with a code, such as
        <code>(Error CONN-01)</code>
        , and its
        <span class="read-more">Read more</span>
        link opens the explanation here.
      </p>
      <div class="error-groups">${errorsHelp()}</div>
    </section>
    <section class="card setting-card" id="help-admin" tabindex="-1">${serverSetup()}</section>
  `);
}
