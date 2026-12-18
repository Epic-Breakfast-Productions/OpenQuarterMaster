"use strict";(()=>{var Xe="web_",Je="named_",ve=/^[A-Za-z0-9_-]{1,40}$/,Rr=/^(?:localhost|[\d.]+|\[.*\])$|\.(?:local|internal|lan|home|localhost)$/i,Cr=/(^|\.)(?:cdn\.shopify\.com|bigcommerce\.com|scene7\.com|cloudinary\.com|imgix\.net)$/,Ft=e=>e.split(".").slice(-2).join("."),tt=e=>`${Xe}${e.replaceAll(".","_")}`,nt=e=>Rr.test(e)||!e.includes("."),et=class{constructor(t){this.host=t;this.id=tt(t),this.marketplace=t,this.name=t,this.matchPatterns=[`https://${t}/*`,`https://www.${t}/*`]}id;marketplace;name;productIdLabel="product ID";productIdPattern=/^[A-Za-z0-9_-]{1,80}$/;orderIdPattern=ve;examples={productId:"SKU-123",orderId:"1234567"};matchPatterns;imagePatterns=[];matches(t){return t.protocol==="https:"&&!t.username&&!t.password&&t.hostname.replace(/^www\./,"")===this.host}productUrl(t,n){try{let r=new URL(n??"");if(this.matches(r))return r.origin+r.pathname}catch{}return`https://${this.host}/`}orderUrl(){return`https://${this.host}/`}isImageHost(t){return Ft(t)===Ft(this.host)||Cr.test(t)}},Ee=class{constructor(t){this.name=t;this.id=`${Je}${encodeURIComponent(t)}`,this.marketplace=t}id;marketplace;productIdLabel="product ID";productIdPattern=/^[A-Za-z0-9_-]{1,80}$/;orderIdPattern=ve;examples={productId:"SKU-123",orderId:"1234567"};matchPatterns=[];imagePatterns=[];matches(){return!1}productUrl(t,n){try{let r=new URL(n??"");if(rt(r))return r.href}catch{}return""}orderUrl(){return""}isImageHost(){return!1}};function rt(e){if(!(!e||e.protocol!=="https:"||e.username||e.password)&&!nt(e.hostname))return new et(e.hostname.replace(/^www\./,""))}function Te(e){if(e.startsWith(Je))try{return new Ee(decodeURIComponent(e.slice(Je.length)))}catch{return}if(e.startsWith(Xe))return ot(e.slice(Xe.length).replaceAll("_","."))}function ot(e){try{return rt(new URL(`https://${e}/`))}catch{return}}var Bt=`// AliExpress. Search and cart pages use the custom reader in src/adapters/custom/aliexpress.ts,
// because AliExpress product cards have generated class names. Receipts are not read yet.
{
  "id": "aliexpress",
  "marketplace": "aliexpress.com",
  "reader": "aliexpress",
  "name": "AliExpress",
  // Regional storefronts (es., fr., de., m. \u2026) all serve the same catalog.
  "hosts": ["*.aliexpress.com", "*.aliexpress.us"],
  "imageHosts": ["alicdn.com", "aliexpress-media.com"],
  "productId": {
    "label": "product ID",
    "pattern": "\\\\d{6,20}",
    "example": "1005001234567890",
    // /item/<id>.html, /i/<id>.html, /item/some-slug/<id>.html, legacy /store/product/x/1_<id>.html
    "fromUrl": [
      "/(?:item|i)/(?:[^/]+/)?(\\\\d{6,20})(?:\\\\.html?)?/?$",
      "/store/product/[^/]*/\\\\d+_(\\\\d{6,20})\\\\.html?$",
      { "param": "productId" },
      { "param": "itemId" },
    ],
    // Regional storefronts redirect to the shopper's own locale, so one canonical link serves all.
    "link": "https://www.aliexpress.com/item/{id}.html",
    "inPageLinks": true,
    "listParam": "productIds",
  },
  "itemPage": {
    "title": ["h1[data-pl=\\"product-title\\"]", "h1"],
    "price": ["[class*=\\"price-default--current\\"]", "[class*=\\"product-price-current\\"]"],
    "image": [
      "[class*=\\"magnifier--image\\"]",
      "[class*=\\"magnifier\\"] img",
      "[class*=\\"slider--img\\"] img",
    ],
    // The product view's wrapper on item pages. Seen outside an item URL, it is an open overlay.
    "overlay": ".pdp-page-wrap, .pdp-body",
    "titleInScript": "\\"subject\\"\\\\s*:\\\\s*(\\"(?:[^\\"\\\\\\\\]|\\\\\\\\.)*\\")",
    "titleInDocument": true,
    "junk": ["^20\\\\d\\\\d\\\\s+new\\\\s+"],
  },
  "orders": {
    // AliExpress order numbers are long digit runs, usually 16 digits.
    "idPattern": "\\\\d{12,20}",
    "example": "8123456789012345",
    "link": "https://www.aliexpress.com/p/order/detail.html?orderId={id}",
    "detail": [{ "param": "orderId", "path": "^/p/order/detail\\\\.html$" }],
    "idInUrl": [{ "param": "orderId" }],
  },
}
`;var Qt=`// Amazon. Search, cart and order pages use the custom reader in src/adapters/custom/amazon.ts,
// because Amazon puts the ASIN on each row instead of only in its links.
{
  "id": "amazon",
  "marketplace": "amazon.com",
  "reader": "amazon",
  "name": "Amazon",
  "hosts": ["www.amazon.com", "amazon.com"],
  "imageHosts": ["media-amazon.com", "ssl-images-amazon.com", "images-amazon.com"],
  "productId": {
    "label": "ASIN",
    // B0 and eight letters or digits, or a book's ISBN-10 (see src/adapters/id-types.ts).
    "type": "asin",
    "pattern": "[A-Z0-9]{10}",
    "example": "B012345678",
    "fromUrl": ["/(?:dp|gp/product)/([A-Z0-9]{10})(?:/|$)"],
    "link": "https://www.amazon.com/dp/{id}",
    // Amazon updates this input when a variation changes; the URL can lag behind.
    "selected": "#ASIN, input[name=\\"ASIN\\"]",
  },
  "itemPage": {
    "title": ["#productTitle"],
    // The price to pay; other prices nearby are struck-through list prices.
    "price": [
      ".priceToPay",
      "#tp_price_block_total_price_ww .a-offscreen",
      "#corePrice_feature_div .a-offscreen",
    ],
    "image": ["#landingImage"],
    "variant": ["#variation_size_name .selection, #variation_color_name .selection"],
  },
  "orders": {
    "idPattern": "\\\\d{3}-\\\\d{7}-\\\\d{7}",
    "example": "123-1234567-1234567",
    "link": "https://www.amazon.com/gp/your-account/order-details?orderID={id}",
  },
}
`;var jt=`// eBay. Search, cart and order pages use the custom reader in src/adapters/custom/ebay.ts,
// because eBay's cart and order lines are found by their structure, not by names.
{
  "id": "ebay",
  "marketplace": "ebay.com",
  "reader": "ebay",
  "name": "eBay",
  "hosts": ["www.ebay.com", "ebay.com", "cart.ebay.com", "pay.ebay.com", "order.ebay.com"],
  "imageHosts": ["ebayimg.com"],
  "productId": {
    "label": "item number",
    "pattern": "\\\\d{9,15}",
    "example": "123456789012",
    // Listing links look like /itm/123456789012 or /itm/some-title/123456789012.
    "fromUrl": ["^/itm/(?:[^/]+/)?(\\\\d{9,15})(?:/|$)"],
    "link": "https://www.ebay.com/itm/{id}",
  },
  "itemPage": {
    "title": ["h1.x-item-title__mainTitle", "[data-testid=\\"x-item-title\\"] h1"],
    "price": [".x-price-primary"],
    "image": [".ux-image-carousel-item.active img", ".ux-image-carousel-item img"],
    // Multi-variation listings share one item number; the chosen options tell them apart.
    "variant": ["select.x-msku__select-box"],
  },
  "orders": {
    // eBay order numbers look like 12-34567-89012.
    "idPattern": "\\\\d{2}-\\\\d{5}-\\\\d{5}",
    "example": "12-34567-89012",
    "link": "https://order.ebay.com/ord/show?orderId={id}",
  },
}
`;var Gt=`// Home Depot. Item pages are checked by hand, order pages are not; the product-link fallbacks
// cover gaps. Home Depot changes its markup often: each list holds the known variants, so add
// new ones rather than replacing old ones.
{
  "id": "homedepot",
  "marketplace": "homedepot.com",
  "name": "Home Depot",
  "hosts": ["www.homedepot.com", "homedepot.com"],
  "imageHosts": ["thdstatic.com"],
  "productId": {
    // The 9-digit "Internet #" at the end of every /p/ product link.
    "label": "Internet #",
    "type": "homedepot",
    "pattern": "\\\\d{9}",
    "example": "204279858",
    "fromUrl": ["^/p/(?:.+/)?(\\\\d{9})/?$"],
    "link": "https://www.homedepot.com/p/{id}",
  },
  "itemPage": {
    "title": ["h1"],
    "price": ["[data-testid=\\"price\\"]", ".price-format__main-price"],
  },
  "listings": {
    "rows": [
      "[data-testid=\\"product-pod\\"], [data-testid=\\"cart-item\\"], [data-automation-id=\\"cartItem\\"]",
    ],
    "title": [
      "[data-testid=\\"product-header\\"], [data-automation-id=\\"productTitle\\"], .product-header__title",
    ],
  },
  "orders": {
    // Online orders look like W123456789; store and phone orders use other letter prefixes.
    "idPattern": "[A-Z]{1,2}\\\\d{8,10}",
    "example": "W123456789",
    // Home Depot has no per-order link that works without the account's session.
    "link": "https://www.homedepot.com/order/view/summary",
    "cart": ["^/(?:mycart|cart)(?:/|$)"],
    // The order history list shares the order-details prefix but lists every order, so it
    // counts only when the address names an order.
    "detail": [
      "^(?!/(?:order/view/summary|myaccount/orders?)/?$)/(?:order/view|myaccount/orders?)(?:/|$)",
      { "param": "orderId", "path": "^/(?:order/view|myaccount/orders?)(?:/|$)" },
      { "param": "orderNumber", "path": "^/(?:order/view|myaccount/orders?)(?:/|$)" },
    ],
    "idInUrl": [{ "param": "orderId" }, { "param": "orderNumber" }],
    "idInText": "\\\\b[A-Z]{1,2}\\\\d{8,10}\\\\b",
    "scope": ["[data-testid=\\"order-details\\"], [data-automation-id=\\"orderDetails\\"]"],
    "cartScope": ["[data-testid=\\"cart-items\\"], [data-automation-id=\\"cartItems\\"]"],
    "rows": [
      "[data-testid=\\"order-item\\"], [data-automation-id=\\"orderItem\\"], [data-testid=\\"cart-item\\"], [data-automation-id=\\"cartItem\\"]",
    ],
    "title": [
      "[data-testid=\\"product-header\\"], [data-automation-id=\\"productTitle\\"], .product-header__title",
    ],
    "price": [
      "[data-testid=\\"price\\"], [data-automation-id=\\"itemPrice\\"], .price-format__main-price",
    ],
  },
}
`;var Kt=`// Lowe's. Item pages are checked by hand, order pages are not; the product-link fallbacks
// cover gaps.
// Lowe's changes its markup often: each list holds the known variants, so add new ones.
{
  "id": "lowes",
  "marketplace": "lowes.com",
  "name": "Lowe's",
  "hosts": ["www.lowes.com", "lowes.com"],
  "imageHosts": ["mobileimages.lowes.com", "images.lowes.com", "lowescdn.com"],
  "productId": {
    // The number at the end of every /pd/ product link, e.g. /pd/Kobalt-Drill/5013207487.
    // Not the shorter "Item #" printed on the page.
    "label": "product ID",
    "pattern": "\\\\d{5,12}",
    "example": "5013207487",
    "fromUrl": ["^/pd/(?:.+/)?(\\\\d{5,12})/?$"],
    // Lowe's redirects /pd/item/<id> to the product's full URL. /pd/<id> alone is a 404.
    "link": "https://www.lowes.com/pd/item/{id}",
  },
  "itemPage": {
    "title": ["h1"],
    "price": ["[data-selector*=\\"price\\"]"],
  },
  "listings": {
    "rows": [
      "[data-selector=\\"prd-description-zone\\"], [data-selector*=\\"cart-item\\"], [data-testid*=\\"cart-item\\"]",
    ],
    "title": [
      "[data-selector=\\"splp-prd-ttl\\"], [data-selector*=\\"prd-title\\"], [data-testid*=\\"title\\"]",
    ],
  },
  "orders": {
    // Lowe's asks for an order number of at least 9 digits.
    "idPattern": "\\\\d{9,12}",
    "example": "200123456",
    // Lowe's has no per-order link that works without the account's session.
    "link": "https://www.lowes.com/mylowes/orders",
    "cart": ["^/cart(?:/|$)"],
    // The order history list shares the order-details prefix but lists every order, so it
    // counts only when the address names an order.
    "detail": [
      "^(?!/(?:mylowes/orders|orders?)/?$)/(?:mylowes/orders|order-?status|orders?)(?:/|$)",
      { "param": "orderNumber", "path": "^/(?:mylowes/orders|order-?status|orders?)(?:/|$)" },
      { "param": "orderId", "path": "^/(?:mylowes/orders|order-?status|orders?)(?:/|$)" },
    ],
    "idInUrl": [{ "param": "orderNumber" }, { "param": "orderId" }],
    // Only labeled numbers: unlabeled 9\u201312 digit runs on a receipt are often product IDs.
    "idInText": "\\\\bOrder\\\\s*(?:#|No\\\\.?|Number)\\\\s*:?\\\\s*(\\\\d{9,12})\\\\b",
    "rows": [
      "[data-selector*=\\"order-item\\"], [data-testid*=\\"order-item\\"], [data-selector*=\\"cart-item\\"], [data-testid*=\\"cart-item\\"]",
    ],
    "title": [
      "[data-selector=\\"splp-prd-ttl\\"], [data-selector*=\\"prd-title\\"], [data-testid*=\\"title\\"]",
    ],
    "price": ["[data-selector*=\\"price\\"], [data-testid*=\\"price\\"]"],
  },
}
`;var zt=`// Target. Item pages are checked by hand, order pages are not; the product-link fallbacks
// cover gaps. Target changes its markup often: each list holds the known variants, so add new
// ones rather than replacing old ones.
{
  "id": "target",
  "marketplace": "target.com",
  "name": "Target",
  "hosts": ["www.target.com", "target.com"],
  "imageHosts": ["target.scene7.com"],
  "productId": {
    // The TCIN after "A-" in every product link, e.g. /p/cordless-drill/-/A-12345678.
    "label": "TCIN",
    "pattern": "\\\\d{6,10}",
    "example": "12345678",
    "fromUrl": ["^/p/(?:.+/)?A-(\\\\d{6,10})/?$"],
    // Target redirects /p/-/A-<tcin> to the product's full URL.
    "link": "https://www.target.com/p/-/A-{id}",
  },
  "itemPage": {
    "title": ["h1[data-test=\\"product-title\\"]", "h1"],
    "price": ["[data-test=\\"product-price\\"]"],
  },
  "listings": {
    "rows": [
      "[data-test*=\\"ProductCardWrapper\\"], [data-test*=\\"cartItem\\"], [data-test*=\\"cart-item\\"]",
    ],
    "title": ["[data-test=\\"product-title\\"], [data-test*=\\"item-title\\"]"],
  },
  "orders": {
    "idPattern": "\\\\d{12,15}",
    "example": "912001234567890",
    "link": "https://www.target.com/orders/{id}",
    "cart": ["^/cart(?:/|$)"],
    // Order details live at /orders/<order number>; /orders alone is the history list.
    "detail": ["^/(?:account/)?orders/(\\\\d{12,15})/?$"],
    "idInUrl": ["^/(?:account/)?orders/(\\\\d{12,15})/?$"],
    // Only labeled numbers: unlabeled digit runs on a receipt are often TCINs or UPCs.
    "idInText": "\\\\bOrder\\\\s*(?:#|No\\\\.?|Number)\\\\s*:?\\\\s*(\\\\d{12,15})\\\\b",
    "rows": [
      "[data-test*=\\"orderItem\\"], [data-test*=\\"order-item\\"], [data-test*=\\"cartItem\\"], [data-test*=\\"cart-item\\"]",
    ],
    "title": ["[data-test=\\"product-title\\"], [data-test*=\\"item-title\\"]"],
    "price": ["[data-test*=\\"price\\"]"],
  },
}
`;var Wt=`// Temu. Item pages are checked by hand, order pages are not. Temu's class names are generated,
// so nothing here relies on them: search results and order lines are found from product links.
{
  "id": "temu",
  "marketplace": "temu.com",
  "name": "Temu",
  "hosts": ["www.temu.com", "temu.com"],
  "imageHosts": ["kwcdn.com"],
  "productId": {
    // The goods ID in every product link, e.g. /cordless-drill-g-601099512345678.html.
    "label": "goods ID",
    "pattern": "\\\\d{10,20}",
    "example": "601099512345678",
    "fromUrl": ["-g-(\\\\d{10,20})\\\\.html$", { "param": "goods_id", "path": "/goods\\\\.html$" }],
    "link": "https://www.temu.com/goods.html?goods_id={id}",
  },
  "itemPage": {
    "title": ["h1"],
    "titleInDocument": true,
  },
  "orders": {
    "idPattern": "PO-\\\\d{3}-\\\\d{8,20}",
    "example": "PO-211-01234567890123456",
    "link": "https://www.temu.com/bgt_order_detail.html?parent_order_sn={id}",
    "cart": ["/shopping_cart\\\\.html$"],
    // bgt_orders.html is the history list; only the details page belongs to one order.
    "detail": ["/bgt_order_detail\\\\.html$"],
    "idInUrl": [{ "param": "parent_order_sn" }],
    "idInText": "\\\\bPO-\\\\d{3}-\\\\d{8,20}\\\\b",
    "price": ["[data-type=\\"price\\"], [aria-label*=\\"price\\" i], [class*=\\"price\\"]"],
  },
}
`;var Vt=`// Walmart. Item pages are checked by hand, order pages are not; the product-link fallbacks
// cover gaps. Walmart changes its markup often: each list holds the known variants, so add new
// ones rather than replacing old ones.
{
  "id": "walmart",
  "marketplace": "walmart.com",
  "name": "Walmart",
  "hosts": ["www.walmart.com", "walmart.com"],
  "imageHosts": ["walmartimages.com"],
  "productId": {
    // The number at the end of every /ip/ product link, e.g. /ip/Hyper-Tough-Drill/123456789.
    "label": "item ID",
    "pattern": "\\\\d{6,12}",
    "example": "123456789",
    "fromUrl": ["^/ip/(?:.+/)?(\\\\d{6,12})/?$"],
    // Walmart redirects /ip/<id> to the product's full URL.
    "link": "https://www.walmart.com/ip/{id}",
  },
  "itemPage": {
    "title": ["h1#main-title", "h1[itemprop=\\"name\\"]", "h1"],
    "price": ["[itemprop=\\"price\\"]", "[data-testid=\\"price-wrap\\"]"],
  },
  "listings": {
    "rows": ["[data-item-id], [data-testid*=\\"cart-item\\"], [data-automation-id*=\\"cart-item\\"]"],
    "title": ["[data-automation-id=\\"product-title\\"], [data-testid*=\\"product-title\\"]"],
  },
  "orders": {
    // Shown as 2000123-45678901 or 200012345678901; saved without the dash.
    "idPattern": "\\\\d{13,15}",
    "example": "200012345678901",
    "link": "https://www.walmart.com/orders/{id}",
    "cart": ["^/cart(?:/|$)"],
    // Order details live at /orders/<order number>; /orders alone is the history list.
    "detail": ["^/orders/(\\\\d{13,15})/?$"],
    "idInUrl": ["^/orders/(\\\\d{13,15})/?$"],
    // Only labeled numbers.
    "idInText": "\\\\bOrder\\\\s*(?:#|No\\\\.?|Number)\\\\s*:?\\\\s*(\\\\d{7}-?\\\\d{6,8})\\\\b",
    "exclude": ["[data-testid^=\\"horizontal-scroller\\"], [data-testid^=\\"product-tile\\"]"],
    "rows": [
      "[data-testid=\\"itemtile-stack\\"]",
      "[data-testid*=\\"order-item\\"], [data-automation-id*=\\"order-item\\"], [data-testid*=\\"cart-item\\"], [data-automation-id*=\\"cart-item\\"]",
    ],
    "title": [
      "[data-testid=\\"productName\\"]",
      "[data-automation-id=\\"product-title\\"], [data-testid*=\\"product-title\\"]",
    ],
    // This box also holds the unit price, such as "2.8\xA2/ea".
    "variant": [".//*[@data-testid='productDescription']/div[contains(., ':')]"],
    // The price of one comes first: the line price is for the whole quantity.
    "price": [
      "[data-testid=\\"item-price\\"]",
      "[data-automation-id*=\\"price\\"], [data-testid*=\\"price\\"], [itemprop=\\"price\\"]",
    ],
  },
}
`;function ae(e){let t=typeof e=="number"?String(e):e;if(typeof t!="string"||!/^(\d{8}|\d{12,14})$/.test(t)||!/[1-9]/.test(t))return;let n=t.padStart(14,"0");return[...n].reduce((o,s,d)=>o+Number(s)*(d%2?1:3),0)%10===0?n:void 0}var de=e=>t=>new RegExp(`^\\d{${e}}$`).test(t)&&!!ae(t);function Yt(e){return/^\d{9}[\dX]$/.test(e)?[...e].reduce((n,r,o)=>n+(r==="X"?10:Number(r))*(10-o),0)%11===0:!1}var Se=[{id:"upc",name:"UPC",identifier:"UPC_A",test:de(12)},{id:"ean13",name:"EAN",identifier:"EAN_13",test:e=>de(13)(e)&&!/^97[89]/.test(e)},{id:"ean8",name:"EAN-8",identifier:"EAN_8",test:de(8)},{id:"gtin14",name:"GTIN",identifier:"GTIN_14",test:de(14)},{id:"isbn13",name:"ISBN",identifier:"ISBN_13",test:e=>de(13)(e)&&/^97[89]/.test(e)},{id:"isbn10",name:"ISBN-10",identifier:"ISBN_10",test:Yt},{id:"asin",name:"ASIN",hosts:["amazon.com"],test:e=>/^B0[A-Z0-9]{8}$/.test(e)||Yt(e)},{id:"homedepot",name:"Internet #",hosts:["homedepot.com"],test:e=>/^\d{9}$/.test(e)},{id:"bestbuy",name:"SKU",hosts:["bestbuy.com"],test:e=>/^\d{7}$/.test(e)},{id:"newegg",name:"item #",hosts:["newegg.com"],test:e=>/^N82E\d{11}$/.test(e)||/^9SI[A-Z0-9]{10,13}$/.test(e)}];var Pe=e=>Se.find(t=>t.id===e),Qr=(e,t)=>!e.hosts||e.hosts.some(n=>t===n||t.endsWith(`.${n}`));function Zt(e,t){return Se.filter(n=>Qr(n,t)&&e.every(r=>n.test(r)))}function Xt(e){let t=e.match(/[A-Za-z0-9][A-Za-z0-9_-]*/g)??[],n=(e.match(/\d[\d -]{6,}\d/g)??[]).map(o=>o.replace(/[ -]/g,"")).filter(o=>/^\d{8,14}$/.test(o)),r=o=>(/\d/.test(o)?1e3:0)+o.length;return[...new Set([...n,...t])].sort((o,s)=>r(s)-r(o))}var Jt=e=>/^\(*\.?\//.test(e.trim());var jr=1e5;function Gr(e){let t="";for(let n=0;n<e.length;n++){let r=e[n];if(r==='"'){let o=sn(e,n);t+=e.slice(n,o),n=o-1}else if(r==="/"&&e[n+1]==="/"){for(;n<e.length&&e[n]!==`
`;)t+=" ",n++;t+=e[n]??""}else if(r==="/"&&e[n+1]==="*"){let o=e.indexOf("*/",n+2);if(o<0)throw new Error(`A /* comment is never closed (line ${en(e,n)}).`);t+=e.slice(n,o+2).replace(/[^\n]/g," "),n=o+1}else t+=r}try{return JSON.parse(Kr(t))}catch(n){let r=String(n.message).match(/position (\d+)/)?.[1],o=r?` (line ${en(t,Number(r))})`:"";throw new Error(`This is not valid JSON${o}. Check for a missing comma or quote.`)}}function sn(e,t){for(let n=t+1;n<e.length;n++)if(e[n]==="\\")n++;else if(e[n]==='"')return n+1;return e.length}var en=(e,t)=>e.slice(0,t).split(`
`).length;function Kr(e){let t="";for(let n=0;n<e.length;n++)if(e[n]==='"'){let r=sn(e,n);t+=e.slice(n,r),n=r-1}else e[n]===","&&/^\s*[}\]]/.test(e.slice(n+1,n+200))?t+=" ":t+=e[n];return t}function X(e,t=!1){if(typeof e!="string"||!e.trim())throw new Error("The store file is empty.");if(e.length>jr)throw new Error("The store file is too large.");let n=Gr(e),r=Z(n,"The store file");if(!t){for(let i of["id","marketplace","reader"])if(i in r)throw new Error(`"${i}" can only be used by built-in stores. Remove it.`)}let o=Z(r.productId,"productId"),s=I(o.onPage,"productId.onPage"),d={id:w(r.id,i=>an(i,"id",/^[a-z0-9]+$/)),marketplace:w(r.marketplace,i=>P(i,"marketplace")),reader:w(r.reader,i=>P(i,"reader")),name:P(r.name,"name"),hosts:B(r.hosts,"hosts",rn),imageHosts:w(r.imageHosts,i=>B(i,"imageHosts",rn)),productId:{label:w(o.label,i=>P(i,"productId.label")),type:w(o.type,i=>{let c=P(i,"productId.type");if(!Pe(c))throw new Error(`productId.type must be one of: ${Se.map(l=>`"${l.id}"`).join(", ")}.`);return c}),pattern:w(o.pattern,i=>H(i,"productId.pattern")),example:w(o.example,i=>P(i,"productId.example")),fromUrl:s&&o.fromUrl===void 0?[]:B(o.fromUrl,"productId.fromUrl",nn),onPage:s,pages:s?B(o.pages,"productId.pages",H):void 0,link:w(o.link,i=>on(i,"productId.link")),selected:w(o.selected,i=>it(i,"productId.selected")),inPageLinks:w(o.inPageLinks,i=>tn(i,"productId.inPageLinks")),listParam:w(o.listParam,i=>P(i,"productId.listParam"))}};if(r.itemPage!==void 0){let i=Z(r.itemPage,"itemPage");d.itemPage={title:I(i.title,"itemPage.title"),price:I(i.price,"itemPage.price"),image:I(i.image,"itemPage.image"),variant:I(i.variant,"itemPage.variant"),overlay:w(i.overlay,c=>it(c,"itemPage.overlay")),titleInScript:w(i.titleInScript,c=>H(c,"itemPage.titleInScript")),titleInDocument:w(i.titleInDocument,c=>tn(c,"itemPage.titleInDocument")),junk:w(i.junk,c=>B(c,"itemPage.junk",H))}}if(r.listings!==void 0){let i=Z(r.listings,"listings");d.listings={rows:I(i.rows,"listings.rows"),title:I(i.title,"listings.title"),exclude:I(i.exclude,"listings.exclude")}}if(r.orders!==void 0){let i=Z(r.orders,"orders"),c=l=>w(i[l],g=>B(g,`orders.${l}`,nn));d.orders={idPattern:H(i.idPattern,"orders.idPattern"),example:P(i.example,"orders.example"),link:w(i.link,l=>on(l,"orders.link")),cart:c("cart"),detail:c("detail"),idInUrl:c("idInUrl"),idInText:w(i.idInText,l=>H(l,"orders.idInText")),scope:I(i.scope,"orders.scope"),cartScope:I(i.cartScope,"orders.cartScope"),rows:I(i.rows,"orders.rows"),title:I(i.title,"orders.title"),price:I(i.price,"orders.price"),quantity:I(i.quantity,"orders.quantity"),image:I(i.image,"orders.image"),variant:I(i.variant,"orders.variant"),exclude:I(i.exclude,"orders.exclude")}}return d}function Z(e,t){if(!e||typeof e!="object"||Array.isArray(e))throw new Error(`${t} must be an object: { ... }.`);return e}var w=(e,t)=>e==null?void 0:t(e);function P(e,t){if(typeof e!="string"||!e.trim()||e.length>2e3)throw new Error(`${t} must be some text in quotes.`);return e.trim()}function tn(e,t){if(typeof e!="boolean")throw new Error(`${t} must be true or false.`);return e}function an(e,t,n){let r=P(e,t);if(!n.test(r))throw new Error(`${t} has the wrong format.`);return r}function B(e,t,n){let r=Array.isArray(e)?e:[e];if(!r.length||r.length>50)throw new Error(`${t} needs at least one entry.`);return r.map((o,s)=>n(o,`${t}[${s}]`))}function H(e,t){let n=P(e,t);try{new RegExp(n)}catch{throw new Error(`${t} is not a valid pattern: ${n}`)}return n}function it(e,t){let n=P(e,t);if(typeof document<"u")try{Jt(n)?document.evaluate(n,document,null,7,null):document.createDocumentFragment().querySelector(n)}catch{throw new Error(`${t} is not a valid XPath or CSS selector: ${n}`)}return n}var I=(e,t)=>w(e,n=>B(n,t,it));function nn(e,t){if(typeof e=="string")return H(e,t);let n=Z(e,t);return{param:an(n.param,`${t}.param`,/^[\w.-]+$/),path:w(n.path,r=>H(r,`${t}.path`))}}function rn(e,t){let n=P(e,t).toLowerCase();if(!/^(?:\*\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(n))throw new Error(`${t} must be a website such as www.example.com.`);return n}function on(e,t){let n=P(e,t);if(!n.startsWith("https://"))throw new Error(`${t} must start with https://.`);return n}var dn=[Qt,jt,Gt,Kt,Bt,Vt,zt,Wt].map(e=>X(e,!0));var cn="[A-Za-z0-9_-]{1,80}",ln=e=>new RegExp(`^(?:${e})$`),ce=e=>typeof e=="string"?new RegExp(e,"i"):{param:e.param,path:e.path?new RegExp(e.path,"i"):void 0},J=class{constructor(t){this.file=t;this.builtIn=!!t.id,this.home=t.hosts[0].replace(/^\*\./,"").replace(/^www\./,""),this.id=t.id??tt(this.home),this.marketplace=t.marketplace??this.home,this.name=t.name,this.productIdType=Pe(t.productId.type),this.productIdLabel=t.productId.label??this.productIdType?.name??"product ID";let n=t.productId.pattern??cn,r=this.builtIn?ln(n):new RegExp(`^(?=(?:${n})$)${cn}$`),o=this.productIdType;this.productIdPattern={test:d=>r.test(d)&&(!o||o.test(d))},this.orderIdPattern=t.orders?ln(t.orders.idPattern):ve,this.examples={productId:t.productId.example??"SKU-123",orderId:t.orders?.example??""},this.matchPatterns=[...new Set(t.hosts.map(d=>`https://${d}/*`))],this.imagePatterns=(t.imageHosts??[]).map(d=>`https://*.${d.replace(/^\*\./,"")}/*`);let s=t.itemPage??{};this.profile={store:this.id,id:t.productId.fromUrl.map(ce),idOnPage:t.productId.onPage,idPages:t.productId.pages?.map(d=>new RegExp(d)),selectedId:t.productId.selected,idInPageLinks:t.productId.inPageLinks,listParam:t.productId.listParam,title:s.title,price:s.price,image:s.image,variant:s.variant,overlay:s.overlay,titleInScript:s.titleInScript?new RegExp(s.titleInScript):void 0,titleInDocument:s.titleInDocument,junk:s.junk?.map(d=>new RegExp(d,"i"))}}id;marketplace;name;productIdLabel;productIdPattern;productIdType;orderIdPattern;examples;matchPatterns;imagePatterns;profile;builtIn;home;matches(t){return t.protocol==="https:"&&!t.username&&!t.password&&this.ownsHost(t.hostname)}ownsHost(t){return this.file.hosts.some(n=>n.startsWith("*.")?t===n.slice(2)||t.endsWith(n.slice(1)):t===n)}productUrl(t,n){let r=this.file.productId.link;if(r)return r.replaceAll("{id}",encodeURIComponent(t));try{let o=new URL(n??"");if(this.matches(o))return o.origin+o.pathname}catch{}return`https://${this.home}/`}orderUrl(t){let n=this.file.orders?.link;return n?n.replaceAll("{id}",encodeURIComponent(t)):`https://${this.home}/`}isImageHost(t){return(this.file.imageHosts??[]).some(r=>{let o=r.replace(/^\*\./,"");return t===o||t.endsWith(`.${o}`)})||!this.builtIn&&!!ot(this.home)?.isImageHost(t)}};var U=dn.map(e=>new J(e)),un=U.length;function zr(e,t){e.splice(un,e.length,...t)}var pn=e=>zr(U,e.map(t=>new J(t)));function mn(e){let t=[];for(let n of Array.isArray(e)?e:[])try{t.push(st(X(n)).file)}catch{}return t}function st(e){let t=new J(e);for(let n of e.hosts){let r=n.replace(/^\*\./,""),o=new URL(`https://${r}/`),s=U.slice(0,un).find(d=>d.matches(o));if(s)throw new Error(`${r} is already built in, as ${s.name}. (Error FILE-06)`);if(nt(r))throw new Error(`${r} is a local network address, not an online store. (Error FILE-06)`)}for(let[n,r]of[["productId.link",e.productId.link],["orders.link",e.orders?.link]]){if(!r)continue;let o=null;try{o=new URL(r.replaceAll("{id}","x"))}catch{}if(!o||!t.matches(o))throw new Error(`${n} must be a link on one of this store's own websites. (Error FILE-06)`)}return t}function L(e){let t=U.find(n=>n.id===e)??Te(String(e));if(!t)throw new Error(`The store "${String(e).slice(0,60)}" is no longer set up. Import its store file again on the Stores page. (Error PAGE-06)`);return t}function Le(e,t=100){if(e.length<=t)return e;let n=e.slice(0,t+1),r=n.lastIndexOf(" ");return(r>0?n.slice(0,r):n.slice(0,t)).replace(/[\s,;:|/&-]+$/,"")}var gn=["UPC_A","UPC_E","EAN_8","EAN_13","GTIN_14","ISBN_10","ISBN_13","GENERIC"];var fn={origin:"https://10.1.6.27",realm:"oqm",clientId:"oqm-browser-extension",database:"",purchaseBlock:""},at=e=>e.autoOpen!==!1;var bn=e=>e.searchMenu!==!1;var yn="greg@epic-breakfast-productions.tech";var dt="The browser has not allowed the extension to contact this server. Try again and choose Allow when asked. (Error CONN-04)",ee={BULK:"Bulk",AMOUNT_LIST:"Amount List",UNIQUE_MULTI:"Unique - Multi",UNIQUE_SINGLE:"Unique - Single"},wn={BULK:"One amount per storage block, for loose things you measure or count together, like bolts, screws or mulch.",AMOUNT_LIST:"Several separate amounts in the same storage block, each with its own details such as condition, price or expiry date. Good for packaged food, or the same thing bought at different times.",UNIQUE_MULTI:"Many one-of-a-kind items, tracked one at a time with no amount, such as tools or devices with serial numbers.",UNIQUE_SINGLE:"Just one one-of-a-kind item, such as a favorite guitar, a special tool or a keepsake. It can be listed in several storage blocks, but only one is ever stored."};var kn=(e,t)=>e.fillNewItems!==!1&&(e.newItemDefaults?.[t]??t!=="defaultPrice"),hn=e=>e.replace(/[\s-]/g,"").toUpperCase();var te=e=>`${e.origin}|${e.realm}|${e.database}`;var le=(e,t)=>hn(e.split("#")[0])===hn(t.split("#")[0]),Q=e=>Object.values(e).filter(t=>t.duplicate&&!N(t)&&e[t.duplicate.key??""]?.status!=="ignored");function $n(e,t){let n=Object.values(e).filter(s=>s.status!=="ignored"&&le(s.key,t.key)).sort((s,d)=>s.capturedAt.localeCompare(d.capturedAt)),r=n.filter(s=>Q(e).includes(s)),o=r.find(s=>!s.duplicate.key);return{orders:n,flagged:r,inOqm:o}}var N=e=>e.status==="done"||e.status==="ignored",Oe=e=>!!e.excluded||e.deliveryStatus==="received"||e.deliveryStatus==="cancelled";function In(e){let t=Ae(e);if(!t||t.username||t.password||t.search||t.hash||t.pathname!=="/"&&t.pathname!=="")throw new Error("Enter only the server address, for example https://10.1.6.27, with nothing after it. (Error CONN-05)");if(t.protocol!=="https:"&&!(t.protocol==="http:"&&["localhost","127.0.0.1"].includes(t.hostname)))throw new Error("The server address must start with https:// (http:// works only for a server on this computer). (Error CONN-06)");return t.origin}function Ae(e){try{return new URL(String(e))}catch{return null}}var xn=[{label:"Order ID",value:e=>e.orderId},{label:"Store",value:(e,t)=>t.product.marketplace},{label:"Captured At",value:e=>e.capturedAt},{label:"Order Status",value:e=>e.status},{label:"Product",value:(e,t)=>t.product.title},{label:"Variant",value:(e,t)=>t.product.variant},{label:"Product ID",value:(e,t)=>t.product.productId},{label:"Quantity",value:(e,t)=>t.product.quantity},{label:"Price",value:(e,t)=>t.product.priceText},{label:"Delivery",value:(e,t)=>t.deliveryStatus},{label:"OQM Item ID",value:(e,t)=>t.itemId??t.mapping?.itemId},{label:"Skipped",value:(e,t)=>t.excluded?"yes":""},{label:"Product URL",value:(e,t)=>t.product.url},{label:"Order URL",value:e=>e.sourceUrl}];function En(e){let t=e==null?"":String(e),n=/^[=+\-@\t\r]/.test(t)?`'${t}`:t;return/[",\r\n]/.test(n)?`"${n.replace(/"/g,'""')}"`:n}function Vr(e){let t=r=>r.map(En).join(","),n=e.flatMap(r=>r.lines.map(o=>t(xn.map(s=>s.value(r,o)))));return n.length?[xn.map(r=>En(r.label)).join(","),...n].join(`\r
`):null}function vn(e){let t=Vr([...e].sort((s,d)=>d.capturedAt.localeCompare(s.capturedAt)));if(!t)return!1;let n="\uFEFF",r=URL.createObjectURL(new Blob([n+t],{type:"text/csv;charset=utf-8"})),o=document.createElement("a");return o.href=r,o.download=`oqm-purchase-inbox-${new Date().toISOString().slice(0,10)}.csv`,o.click(),setTimeout(()=>URL.revokeObjectURL(r),1e3),!0}var Tn={"CONN-01":{title:"Can't reach the OQM server",why:"The extension sent a request to OQM and got no answer at all. This is almost always one of three things: you're not on the server's network or VPN, the server is down, or your browser doesn't trust the server's certificate yet.",fix:"Open the server's address in a normal browser tab. If you see \u201CYour connection is not private\u201D, install the certificate (see Certificate trouble). If the page doesn't load at all, connect to the VPN or ask your administrator whether the server is running."},"CONN-02":{title:"Can't reach the server at this address",why:"While checking your connection settings, the address gave no answer.",fix:"Check the server address for typos (it should look like https://10.1.6.27), connect to the server's network or VPN, and make sure the certificate is installed."},"CONN-03":{title:"Can't reach the sign-in service",why:"OQM signs people in through a separate service called Keycloak, on the same server. It did not answer.",fix:"Follow the steps for CONN-01. If the OQM website itself loads but sign-in does not, tell your administrator that Keycloak may be down."},"CONN-04":{title:"The browser was not allowed to contact the server",why:"Browsers ask before an extension may talk to a website. The request was declined, or the window was closed.",fix:"Try again and choose Allow when the browser asks. You can check this in your browser\u2019s extension details, under Site access."},"CONN-05":{title:"The server address isn't in the right form",why:"Only the start of the address is needed, without any page after it.",fix:"Enter just the server, such as https://10.1.6.27."},"CONN-06":{title:"The server address must start with https://",why:"Sign-in details are only sent over a secure connection. Plain http:// is allowed only for a server on this computer (localhost).",fix:"Change http:// to https:// at the start of the address."},"CONN-07":{title:"The OQM server took too long to answer",why:"The server did not reply within 12 seconds. It may be busy, or the network is slow.",fix:"Wait a minute and try again. If it keeps happening, tell your administrator."},"SIGN-01":{title:"You're not signed in",why:"Adding to or looking things up in OQM needs you to be signed in on this browser.",fix:"Open Connection settings and choose Log in."},"SIGN-02":{title:"Your sign-in has expired",why:"OQM no longer accepts the sign-in saved in this browser, usually because it expired or you signed out somewhere else.",fix:"Choose Log in again. Turn on \u201CStay signed in\u201D to be asked less often."},"SIGN-03":{title:"Your sign-in couldn't be renewed",why:"The extension tried to refresh your sign-in in the background and could not.",fix:"Choose Log in again."},"SIGN-04":{title:"The server expects a client secret",why:"The extension\u2019s client in Keycloak is set up to need a secret. The extension doesn\u2019t use one: you sign in with your own account.",fix:"Ask your OQM administrator to turn Client authentication off for the extension\u2019s client in Keycloak (see For administrators)."},"SIGN-06":{title:"The sign-in realm was not found",why:"The server answered, but it has no sign-in area (realm) with the name the extension uses. The address may point to a different server.",fix:"Check the server address. If it is right, tell your administrator."},"SIGN-07":{title:"The server isn't set up for this extension",why:"Keycloak does not allow sign-ins that return to this extension\u2019s address. Chrome, Brave and Opera share one address; Firefox has its own. The error message shows the one for this browser.",fix:"Send your administrator the redirect address from the error message, and ask them to allow it for the extension\u2019s client (see For administrators)."},"SIGN-08":{title:"The sign-in didn't finish",why:"The sign-in window was closed early, timed out, or returned something unexpected.",fix:"Choose Log in again and finish signing in on the window that opens."},"SIGN-09":{title:"The sign-in service refused the request",why:"Keycloak answered with an error. The message shows its HTTP code, which your administrator can look up.",fix:"Try again. If it keeps happening, send the error code and message to your administrator."},"SIGN-10":{title:"The sign-in service sent back something unexpected",why:"Keycloak answered, but without the sign-in token the extension needs.",fix:"Try again. If it keeps happening, tell your administrator."},"OQM-01":{title:"Your OQM account isn't allowed to do this",why:"You are signed in, but your account does not have permission for this database or action.",fix:"Ask your OQM administrator to give your account access (see For administrators), or choose another database."},"OQM-02":{title:"OQM refused the change",why:"OQM checked what was sent and did not accept it. The message says which step was refused, and OQM\u2019s own reason when it gives one.",fix:"Read the reason, change the field it names, and try again. If OQM couldn\u2019t read what was sent, the extension and this version of OQM don\u2019t agree on its format: send feedback with the message and the product."},"OQM-03":{title:"OQM couldn't find it",why:"The item, storage block or database no longer exists in OQM. Someone may have deleted or merged it.",fix:"Refresh, then choose it again."},"OQM-04":{title:"The OQM server had a problem",why:"OQM itself failed while handling the request (an HTTP 500-range error). It is not something you did.",fix:"Wait a few minutes and try again. If it keeps happening, send the error code to your administrator."},"OQM-05":{title:"OQM gave an unexpected answer",why:"OQM answered with an HTTP error code the extension does not expect.",fix:"Try again. If it keeps happening, send the message to your administrator."},"OQM-06":{title:"OQM's answer couldn't be read",why:"Something answered, but not in the form OQM uses. A login page or proxy may be in the way.",fix:"Check the server address, then try again."},"OQM-07":{title:"This database has too many items to check",why:"To find a product by its codes, the extension reads the whole database, up to 5,000 items.",fix:"Use Search OQM to find the item by name instead."},"OQM-08":{title:"That OQM ID isn't valid",why:"An item or storage block ID was missing or damaged, usually because a list was out of date.",fix:"Refresh, then choose the item or storage block again."},"DB-01":{title:"No database chosen",why:"OQM keeps items in separate databases, and this needs to know which one.",fix:"Choose a database in the sidebar\u2019s quick settings (the gear) or in Connection settings."},"DB-02":{title:"That database name isn't valid",why:"Database names use only letters, digits, dots, underscores and hyphens.",fix:"Choose the database from the list instead of typing it."},"DB-03":{title:"Your connection settings changed",why:"The server or database changed while this was open, so the list on screen is out of date.",fix:"Refresh the sidebar (or the page) and try again."},"STOCK-01":{title:"Choose a storage block",why:"Stock is always stored somewhere in OQM: a storage block such as a shelf, bin or room.",fix:"Choose a storage block, or set the quantity to 0 to add the item without stock."},"STOCK-02":{title:"No storage block for the order",why:"Orders and receipts are added to the default storage block, or else to the one chosen for the order or receipt. Neither is chosen, no default database is chosen, or the order belongs to another database.",fix:"Choose a storage block on the order in the sidebar, above Add to OQM, or on the receipt. Or choose a default database, then a default storage block, in the sidebar\u2019s settings or on the Item management tab of Connection settings. Then try again."},"STOCK-04":{title:"A Unique - Single item can only hold one",why:"Unique - Single items are for one-of-a-kind things. OQM allows only one stored item for them.",fix:"Add 1, or remove the stored item in OQM first. For several, use a Unique - Multi item."},"MATCH-01":{title:"Several OQM items share this product\u2019s codes",why:"The product\u2019s UPC, store ID or model number is on more than one OQM item, so the extension can\u2019t tell which one is meant.",fix:"In OQM, merge the duplicate items or remove the code from all but one, then refresh."},"MATCH-02":{title:"These codes already belong to another item",why:"You chose to link the product to one OQM item, but its codes are already on a different one.",fix:"Use the item that already has the codes, or remove them from it in OQM first."},"MATCH-03":{title:"This item may already have been created",why:"An earlier attempt to create the item may have reached OQM even though no answer came back.",fix:"Search OQM for the item and link it, instead of creating it again."},"UNSURE-01":{title:"A stock change may or may not have reached OQM",why:"The connection dropped while stock was being added or removed, so the extension can\u2019t tell whether OQM saved it. It stops rather than risk counting it twice.",fix:"Check the stored amount in OQM, then answer the question shown: Yes if the change is there, No if it is not. See the section on this below."},"UNSURE-02":{title:"Answer the stock question first",why:"This line has a stock change with an unknown outcome (UNSURE-01).",fix:"Answer whether the stock reached OQM, then edit the line."},"ORDER-01":{title:"That order or line is no longer saved",why:"It was removed or cleared, possibly in another tab.",fix:"Refresh the page."},"ORDER-02":{title:"This order has already been handled",why:"The order was already imported or ignored.",fix:"Nothing to do. Refresh to see its current state."},"ORDER-03":{title:"This line can't be changed",why:"Its stock is already in OQM.",fix:"Change it in OQM directly, or mark the line cancelled to take its stock back out."},"ORDER-04":{title:"Some products still need matching",why:"Every line of an order must be linked to an OQM item, set to create a new one, or skipped.",fix:"Open the lines marked as needing attention and choose for each."},"ORDER-05":{title:"This order needs review",why:"Orders are only added to OQM after you confirm them.",fix:"Review the order, check the quantities and approve it."},"ORDER-06":{title:"Import this line first",why:"Delivery status only changes stock that is already in OQM.",fix:"Import the order, then change the line\u2019s delivery status."},"ORDER-07":{title:"The receipt is incomplete",why:"A receipt needs an order number and at least one product, and the page did not show both.",fix:"Open the order\u2019s detail page on the store and try again, or add the receipt by hand."},"ORDER-08":{title:"This order is being added to OQM",why:"Items can\u2019t be taken out of an order while its stock is being written to OQM.",fix:"Wait a moment, refresh, and try again."},"ORDER-09":{title:"Orders have the same number",why:"The order number was already entered in this browser, or is on stock already in OQM. Adding it could count the stock twice.",fix:"In the purchase inbox, click the trash can on any copy you want to delete, then choose Save changes. Nothing is added or deleted until you save."},"PAGE-01":{title:"Open the sidebar from the toolbar",why:"Browsers only let the sidebar open after a click on the extension.",fix:"Click the extension\u2019s toolbar button."},"PAGE-02":{title:"This page isn\u2019t a supported store page",why:"Only the main page of a store the extension knows can send it products or orders.",fix:"Reload the page. To read a new store, use Teach this store in the sidebar."},"PAGE-03":{title:"The page\u2019s information didn\u2019t check out",why:"The page sent a product or receipt that doesn\u2019t match the page itself, or is not in the form the store uses. The store may have changed its website.",fix:"Reload the page and try again. If it keeps happening on this store, use Can't read an item? in the sidebar to report it."},"PAGE-04":{title:"The same product appears twice on the receipt",why:"The extension won\u2019t guess how to combine repeated rows.",fix:"Add the receipt by hand with the right quantities."},"PAGE-05":{title:"The order couldn\u2019t be saved",why:"The store page sent the order, but the extension did not save it.",fix:"Reload the store page and try again."},"PAGE-06":{title:"Unknown store",why:"The product came from a store that is no longer set up, for example a removed store file.",fix:"Import the store file again on the Stores page."},"FILE-01":{title:"This CSV is missing columns",why:"Import Purchase Inbox reads files in the form Export Purchase Inbox makes.",fix:"Export from the extension, edit that file, and import it. Keep the header row."},"FILE-02":{title:"Nothing to import in this CSV",why:"The file has its columns, but no rows the extension could read.",fix:"Check that the file has rows under its header row."},"FILE-03":{title:"That file isn't an OQM backup",why:"Restore only reads files made by Export backup.",fix:"Choose the .json file Export backup saved."},"FILE-04":{title:"Local order history is full",why:"The extension keeps up to 1,000 orders in this browser.",fix:"Export a backup, then clear completed history on the Local data page."},"FILE-05":{title:"Too many stores added",why:"There is a limit on how many store files can be added.",fix:"Remove a store you no longer use on the Stores page."},"FILE-06":{title:"That store file can't be used",why:"The file has a mistake, such as a missing comma or a field in the wrong form. The message names the field or line.",fix:"Fix what the message names. The store template explains every field."},"FILE-07":{title:"The store was not allowed on its website",why:"Adding a store asks the browser to let the extension read that website, and that was declined.",fix:"Add the store again and choose Allow."},"IMG-01":{title:"The product picture couldn't be downloaded",why:"The store did not send the picture. The item is saved without it.",fix:"Nothing is required. You can add a picture in OQM later."},"IMG-02":{title:"The product picture isn't a supported type",why:"OQM accepts JPEG, PNG, WebP and GIF pictures.",fix:"Nothing is required. Add a picture in OQM later if you want one."},"IMG-03":{title:"The product picture is too large",why:"Pictures over 10 MB are not saved.",fix:"Nothing is required. Add a smaller picture in OQM later."},"IMG-04":{title:"OQM didn't accept the product picture",why:"The picture was sent, but OQM did not return it as saved.",fix:"Nothing is required. Try adding the picture in OQM directly."},"EXT-01":{title:"Something went wrong",why:"An unexpected problem inside the extension. Details were written to the browser\u2019s console for developers.",fix:"Try again. If it keeps happening, turn the extension off and back on in your browser\u2019s extensions page, and use Send feedback, including the error code."},"EXT-02":{title:"The extension was updated",why:"A newer version was installed while this page was open, so it restarted.",fix:"Reopen the sidebar or page, then try again."},"EXT-03":{title:"The extension didn't respond",why:"Its background part stopped or was restarting.",fix:"Turn the extension off and back on in your browser\u2019s extensions page, then try again."},"EXT-04":{title:"Request blocked for safety",why:"Only the extension\u2019s own pages may make this request. Something else, such as another page or extension, tried to.",fix:"Reload the page. If it keeps happening, use Send feedback."}};function ue(e){return[...e.matchAll(/\(Error ([A-Z]+-\d{2})\)/g)].at(-1)?.[1]}function Yr(e=globalThis){if(e.browser?.runtime?.getBrowserInfo)return"Firefox";let t=e.navigator?.userAgentData?.brands?.map(r=>r.brand)??[],n=e.navigator?.userAgent??"";return e.opr||t.includes("Opera")||/ OPR\//.test(n)?"Opera":e.navigator?.brave||t.includes("Brave")?"Brave":t.includes("Microsoft Edge")||/ Edg\//.test(n)?"Edge":"Chrome"}async function Sn(e){return await chrome.windows.update(e,{focused:!0}),await new Promise(t=>setTimeout(t,250)),(await chrome.windows.get(e)).focused}function Pn(e=Yr()){return e==="Firefox"?"about:addons":`${e==="Chrome"?"chrome":e.toLowerCase()}://extensions`}async function h(e,...[t]){let n=await chrome.runtime.sendMessage({type:e,...t});if(!n?.ok&&n?.error?.startsWith("Unknown operation"))throw chrome.runtime.reload(),new Error("The extension was updated and is restarting. Reopen it, then try again. (Error EXT-02)");if(!n?.ok)throw Object.assign(new Error(n?.error??`The extension didn't respond. Turn it off and back on at ${Pn()}, then try again. (Error EXT-03)`),{field:n?.field});return n.data}function On(e){return e.value=e.value.trim()||fn.origin,In(e.value)}function Ne(e,t){document.querySelectorAll('.field-error[id$="-problem"]').forEach(o=>{document.querySelector(`[aria-describedby="${o.id}"]`)?.removeAttribute("aria-invalid"),o.remove()});let n=e&&document.getElementById(e);if(!n)return;n.closest("details")?.setAttribute("open","");let r=document.createElement("small");r.id=`${e}-problem`,r.className="field-error",r.innerHTML=j(t),(n.closest("label")??n).after(r),n.setAttribute("aria-invalid","true"),n.setAttribute("aria-describedby",r.id)}var Zr=/Receiving end does not exist|Could not establish connection|Extension context invalidated|message port closed|No (tab|window) with id|Failed to fetch|NetworkError|Error in invocation/i;function y(e,t="Something went wrong. Try again, or turn the extension off and back on."){return!(e instanceof Error)||e instanceof TypeError||e instanceof ReferenceError||e instanceof SyntaxError||e instanceof RangeError||e instanceof DOMException||Zr.test(e.message)?(console.error(e),ue(t)?t:`${t} (Error EXT-01)`):e.message}var Xr=e=>chrome.runtime.getURL(`app.html#help/${e}`);function j(e){let t=ue(e);if(!t||!Tn[t])return a(e);let n=location.pathname.endsWith("/app.html");return`${a(e)} <a class="read-more" href="${n?`#help/${t}`:a(Xr(t))}"${n?"":' target="_blank" rel="noreferrer"'}>Read more<span class="sr-only"> about error ${t}</span></a>`}function An(e,t){return(n,r=!1)=>{e.textContent=r?"":n,t.innerHTML=r?j(n):""}}var Jr=0;function Ln(e){e.dataset.errorId??=`field-error-${++Jr}`;let t=e.dataset.errorId,n=document.getElementById(t);if(e.validity.valid){e.removeAttribute("aria-invalid"),e.removeAttribute("aria-describedby"),n?.remove();return}n||(n=document.createElement("small"),n.id=t,n.className="field-error",(e.closest("label")??e).after(n)),e.setAttribute("aria-invalid","true"),e.setAttribute("aria-describedby",t),n.textContent=e.validationMessage}function ct(e){e.addEventListener("invalid",n=>{let r=n.target,o=r.closest("details:not([open])");o&&(o.open=!0),Ln(r)},!0);let t=n=>{let r=n.target;r.hasAttribute("aria-invalid")&&Ln(r)};e.addEventListener("input",t),e.addEventListener("change",t)}var u=e=>document.getElementById(e),a=e=>String(e??"").replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t]);function no(e){let t=e.replace(/[\s-]/g,"").toUpperCase();if(/^\d{9}[\dX]$/.test(t)&&[...t].reduce((s,d,i)=>s+(d==="X"?10:Number(d))*(10-i),0)%11===0)return{type:"ISBN_10",label:"ISBN",value:t};let n=ae(t);if(!n)return;let r=t;for(;(r.length===14||r.length===13)&&r.startsWith("0");)r=r.slice(1);return r.length===8?{type:"EAN_8",label:"EAN",value:r}:r.length===12?{type:"UPC_A",label:"UPC",value:r}:r.length===13?/^97[89]/.test(r)?{type:"ISBN_13",label:"ISBN",value:r}:{type:"EAN_13",label:"EAN",value:r}:{type:"GTIN_14",label:"GTIN",value:n}}function ro(e){let t=L(e.source),n=t.productIdType?.identifier;return n?{type:n,label:t.productIdType.name,value:e.productId}:{type:"GENERIC",label:`${t.name} ${t.productIdLabel}`,value:e.productId}}function ne(e){if(e.details)return e.details.identifiers;let t=[ro(e)],n=e.gtin&&no(e.gtin);return n&&t.push(n),t}function pe(e,t){for(let n of e?.id??[])if(n instanceof RegExp){let r=t.pathname.match(n)?.[1];if(r)return r}else if(!n.path||n.path.test(t.pathname)){let r=t.searchParams.get(n.param);if(r)return r}return null}function Rn(e,t=""){let r=(e.match(/[A-Za-z0-9][A-Za-z0-9-]*\d[A-Za-z0-9-]*/g)??[]).filter(d=>d.replace(/\D/g,"").length>=4).sort((d,i)=>i.length-d.length)[0];if(!r)return null;let o=e.indexOf(r)>0||!t.includes(r)?e:t,s=o.slice(0,o.indexOf(r)).trim().split(/\s+/).slice(-3).join(" ").replace(/^.*[.!?]\s*/,"").replace(/^[^A-Za-z]+/,"");return{number:r,label:s}}function lt(e,t,n){if(t){let r=e.filter(o=>t.includes(o));return r.length?r.slice(0,3):[e[0],t[0]].filter(Boolean)}return e.filter(r=>n.includes(r)).slice(0,3)}var E=e=>e.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),Re=4;function ut(e){let t=e.map(s=>s.length),n=Math.max(Re,Math.floor(Math.min(...t)/2)),r=Math.max(n,Math.min(80,Math.max(...t)*2)),o=`{${n},${r}}`;return e.every(s=>/^\d+$/.test(s))?`\\d${o}`:e.every(s=>/^[A-Z0-9]+$/.test(s))?`[A-Z0-9]${o}`:`[A-Za-z0-9_-]${o}`}function Cn(e){return(e.match(/\d+|[A-Za-z]+|./g)??[]).map(t=>/^\d/.test(t)?`\\d{${Math.max(1,t.length-1)},${t.length+1}}`:/^[A-Za-z]/.test(t)?`[A-Za-z]{${t.length}}`:E(t)).join("")}var Mn=(e,t)=>{let n=0;for(;n<e.length&&e[n]===t[n];)n++;return e.slice(0,n)},oo=(e,t)=>[...Mn([...e].reverse().join(""),[...t].reverse().join(""))].reverse().join("");function Nn(e,t,n){if(e===t)return E(e);if(n){let o=Mn(e,t);return`${E(o)}[^/]*`}let r=oo(e,t);return`[^/]*${E(r)}`}function io(e,t){if(e.length!==t.length){let n=[];for(;n.length<Math.min(e.length,t.length)&&e[n.length]===t[n.length];)n.push(E(e[n.length]));return[...n.map(r=>`${r}/`),"(?:[^/]+/)*"].join("")}return e.map((n,r)=>n===t[r]?`${E(n)}/`:"[^/]+/").join("")}function Un(e,t){let[n,r]=[e,t].map(s=>s.pathname.split("/").filter(Boolean));if(n.length===r.length)return`^/${n.map((s,d)=>s===r[d]?E(s):"[^/]+").join("/")}/?$`;let o=[];for(;o.length<Math.min(n.length,r.length)&&n[o.length]===r[o.length];)o.push(E(n[o.length]));return`^${o.map(s=>`/${s}`).join("")}(?:/[^/]+)+/?$`}function Dn(e,t){if("param"in e.spot)return{param:e.spot.param};if("param"in t.spot)throw new Error("The ID is in a different place on the two pages.");let n=[e,t].map(({url:d,spot:i})=>{let c=d.pathname.split("/").slice(1),l=i,g=c[l.segment];return{before:c.slice(0,l.segment),after:c.slice(l.segment+1),head:g.slice(0,l.start),id:g.slice(l.start,l.end),tail:g.slice(l.end)}}),[r,o]=n,s=r.after.length===o.after.length&&r.after.length?`/${r.after.map((d,i)=>d===o.after[i]?E(d):"[^/]+").join("/")}`:r.after.length||o.after.length?"(?:/[^/]+)*":"";return`^/${io(r.before,o.before)}${Nn(r.head,o.head,!1)}(${ut([r.id,o.id])})${Nn(r.tail,o.tail,!0)}${s}/?$`}var me=[["title","Name","text"],["price","Price","price"],["image","Picture","image"]],M=null;function he(e,t){M={use:t,wider:!!e.wider,narrower:!!e.narrower},t(e)}var m=null,G=e=>e===3?1:0,Ce,Fn;async function F(e){let[t]=await chrome.tabs.query({active:!0,currentWindow:!0});if(t?.id===void 0)throw new Error("Open the store in this window first.");try{await chrome.scripting.executeScript({target:{tabId:t.id},files:["picker.js"]})}catch{throw new Error("The extension can't see this page. Close Teach this store, open it again, and allow the extension on this site.")}let n=await chrome.tabs.sendMessage(t.id,e);if(!n?.ok)throw new Error(n?.error??"The page did not answer. Reload it and try again.");return n.data}function Bn(e,t,n,r=!1){Ce=e,Fn=n;let o=t?[`https://${t}/*`]:["https://*/*"],s=r?chrome.permissions.contains({origins:o}):Qn(o,{host:t});Gn(!0),m={step:1,name:"",pages:[],fields:{},ids:[]},b(""),s.then(d=>{if(!d)return b("","Teach this store needs to see the store's pages. Try again and allow it.");b("Open one order's details page in this tab.")})}function mt(){Gn(!1),m=null,M=null,F({type:"TEACH_STOP"}).catch(()=>{})}async function Qn(e,t){let n=chrome.permissions.request({origins:e}).catch(()=>!1),{id:r}=await chrome.windows.getCurrent(),o={windowId:r,at:Date.now(),origins:e,...t};await chrome.storage.session.set({accessNote:o});let s=await n;return await chrome.storage.session.remove("accessNote"),s}async function jn(){let[{accessNote:e},{id:t}]=await Promise.all([chrome.storage.session.get("accessNote"),chrome.windows.getCurrent()]);if(!e||e.windowId!==t||(await chrome.storage.session.remove("accessNote"),Date.now()-e.at>10*6e4))return;if(e.text===void 0)return{host:e.host};if(!await chrome.permissions.contains({origins:e.origins}))return{message:`${e.name} was not saved: the extension wasn't allowed on its site.`};let{replaced:n}=await h("STORE_IMPORT",{text:e.text});return{message:`${e.name} ${n?"updated":"saved"}. Reload its tabs to start using it.`}}function Gn(e){chrome.windows.getCurrent().then(t=>t.id===void 0?void 0:h("TEACHING",{windowId:t.id,on:e})).catch(()=>{})}async function so(){let e=await F({type:"TEACH_PAGE"}),t=new URL(e.url);if(t.protocol!=="https:")throw new Error("Open the store\u2019s secure (https://) website first.");let n=G(m.step),r=m.pages[0],o=m.order?.url;if(o&&t.hostname.replace(/^www\./,"")!==o.hostname.replace(/^www\./,""))throw new Error(`Open a product on ${o.hostname} in this tab.`);if(n===1){if(t.hostname.replace(/^www\./,"")!==r.url.hostname.replace(/^www\./,""))throw new Error(`Open another product on ${r.url.hostname} in this tab.`);if(t.pathname===r.url.pathname&&t.search===r.url.search)throw new Error("This is the same product. Open a different one, then read it.")}if(m.pages[n]={url:t,siteName:e.siteName,auto:e.auto,spot:null},m.name||=e.siteName||t.hostname.replace(/^www\./,""),n===1){let s={};for(let[i,,c]of me)m.fields[i]&&(s[i]={xpaths:m.fields[i].first,kind:c});let d=await F({type:"TEACH_CHECK",fields:s});for(let[i,c]of Object.entries(d)){let l=m.fields[i];l.worked=c.worked,l.value2=c.value,l.second=null}}b(n===0?"Check each part below.":"Check each part reads right on this page too.")}function ao(e){let t=[];e.pathname.split("/").slice(1).forEach((n,r)=>{let o=[...n.matchAll(/[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*|[A-Za-z0-9]+/g)],s=[...n.matchAll(/[A-Za-z0-9]{2,}/g)];for(let d of[...o,...s]){let i={segment:r,start:d.index,end:d.index+d[0].length};t.some(c=>co(c.spot,i))||t.push({spot:i,label:d[0]})}});for(let[n,r]of e.searchParams)/^[A-Za-z0-9_-]{1,80}$/.test(r)&&t.push({spot:{param:n},label:`${n}=${r}`});return t}var co=(e,t)=>JSON.stringify(e)===JSON.stringify(t);function pt(e,t){return t?"param"in t?e.searchParams.get(t.param)??"":e.pathname.split("/").slice(1)[t.segment]?.slice(t.start,t.end)??"":""}async function K(e){M=null;let t=e.what==="element"&&e.kind!=="image"?" Or highlight just the part you want, such as only the number.":"";return b(`${e.prompt} on the page. The outline shows what a click there picks.${t} Press Esc there to cancel.`),F({type:"TEACH_PICK",...e})}async function lo(e){let[,t,n]=me.find(([d])=>d===e),r=await K({what:"element",kind:n,prompt:`Click the product's ${t.toLowerCase()}`});if(!r)return b("Cancelled.");let o=G(m.step)===1,s=o?m.fields[e]:void 0;he(r,d=>{if(!d.xpaths.length)return delete m.fields[e],s&&(m.fields[e]=s),b("",`Nothing there has a name the extension can use. Try Wider, or click a box just around the ${t.toLowerCase()}.`);s?Object.assign(s,{second:d.xpaths,value2:d.value}):m.fields[e]={first:d.xpaths,second:null,worked:o?d.xpaths:[],value:d.value,value2:o?d.value:""},b(`${t} picked: ${d.value.slice(0,60)}`)})}async function uo(){let e=await K({what:"element",kind:"text",prompt:"Click the product's ID (its item number or code)"});if(!e)return b("Cancelled.");let t=m.pages[G(m.step)];he(e,n=>{let r=Xt(n.value),o=(r.length===1?r[0]:r.find(s=>/\d/.test(s)))?.slice(0,80);if(!o||!n.xpaths.length)return b("",`No ID in "${n.value.slice(0,60)}". Try Wider, or highlight just the ID.`);if(o.length<Re)return b("",`"${o}" is too short to be a product ID (they are at least ${Re} characters). Highlight the whole ID.`);t.shown={xpaths:n.xpaths,id:o},t.spot=ao(t.url).find(({spot:s})=>pt(t.url,s).toLowerCase()===o.toLowerCase())?.spot??null,b(`Product ID picked: ${o}`)})}function po(){let[e,t]=m.pages;for(let[o,s]of me){let d=m.fields[o];if(d&&!d.value2)throw new Error(`Pick the ${s.toLowerCase()} again on this page.`)}if(!e.shown||!t.shown)throw new Error("Pick the product ID on this page.");if(m.onPage={xpaths:lt(e.shown.xpaths,t.shown.xpaths,[]),pages:Un(e.url,t.url)},m.ids=[e.shown.id,t.shown.id],m.idType=void 0,m.fromUrl=void 0,e.spot&&t.spot)try{let o=Dn({url:e.url,spot:e.spot},{url:t.url,spot:t.spot}),s={id:[ce(o)]};pe(s,e.url)===pt(e.url,e.spot)&&pe(s,t.url)===pt(t.url,t.spot)&&(m.fromUrl=o)}catch{}let n=m.order?.link,r=m.fromUrl;if(n&&r&&!pe({id:[ce(r)]},new URL(n)))throw new Error("The product link in the order line you picked doesn't lead to a product page like these two. Go back to step 1 and pick the line by its product's name.");m.step=4,b("Product pages done. Now open your cart in this tab.")}async function mo(){let e=await K({what:"row",prompt:"Click one product in your cart",idRules:[m.fromUrl]});if(!e)return b("Cancelled.");if(!e.xpaths.length)throw new Error("Those two products have nothing in common the extension can use. Try clicking each product\u2019s name.");let t=await F({type:"TEACH_PAGE"});m.cart={url:new URL(t.url),rows:e.xpaths,count:e.count??0},b(`${e.count??0} products found in the cart. Now pick the quantity you changed.`)}async function ho(){let e=m.cart,t=await K({what:"element",kind:"number",prompt:"Click the quantity you changed",scope:e.rows});if(!t)return b("Cancelled.");he(t,n=>{e.quantity=n.xpaths,e.amount=Number(n.value.match(/\d+/)?.[0]??0),b(`Quantity picked: ${n.value}.`)})}function qn(){let e=m.order;if(!e?.number)throw new Error("Pick the order number on the order details page.");if(e.line===void 0)throw new Error("Pick one line of the order.");if(e.rows?.length&&!e.quantity?.length)throw new Error("Pick that line's quantity.")}function go(){let e=m.cart;if(m.fromUrl){if(!e)throw new Error("Open your cart, then pick two products in it.");if(e.count<2)throw new Error("Only one product was found in the cart. Add both products you taught to the cart, then pick them again.");if(!e.quantity?.length)throw new Error("Pick the quantity you changed.");if(!e.amount||e.amount<2)throw new Error("That quantity is 1. Change one product\u2019s quantity in the cart to 2 or more, then pick it again.")}}var _n=e=>`^${e.split(/(\d{4,})/).map((t,n)=>n%2?"\\d+":E(t)).join("")}/?$`;async function fo(){let e=await K({what:"element",kind:"number",prompt:"Click the order number"});if(!e)return b("Cancelled.");let t=await F({type:"TEACH_PAGE"});he(e,n=>{let r=Rn(n.value,n.context);if(!r)return b("",`No order number in "${n.value.slice(0,60)}". Try Wider, or click the number.`);m.order={url:new URL(t.url),number:r.number,label:r.label},m.name||=t.siteName??"",b(`Order number ${r.number} picked.`)})}var Kn=[["cart","your cart","Your cart"],["detail","an order's details","Order details"]],bo=(e,t)=>typeof e=="string"?new RegExp(e,"i").test(t.pathname):(!e.path||new RegExp(e.path,"i").test(t.pathname))&&t.searchParams.has(e.param);function yo(e,t){if(!e.hosts.includes(t.hostname))return"not read: it is another website";for(let[r,o]of Kn)if(e.orders?.[r]?.some(s=>bo(s,t)))return`read as ${o}`;let n=e.productId;return n?.pages?.some(r=>new RegExp(r).test(t.pathname))||n?.fromUrl&&pe({id:n.fromUrl.map(ce)},t)?"read as a product page":"not read (not a product, cart or order page)"}function wo(e,t){let n=r=>r.replace(/^\^|\/\?\$$|\$$/g,"").replace(/\(\?:\/\[\^\/\]\+\)[+*]/g,"/\u2026").replace(/\[\^\/\]\+|\.\*|\.\+/g,"\u2026").replace(/\\d\+|\(\\d[^)]*\)/g,"#").replace(/\((?:\?:)?([^()]*)\)/g,"$1").replace(/\\(.)/g,"$1");return typeof t=="string"?`${e}${n(t)}`:`${e}${t.path?n(t.path):"/\u2026"}?${t.param}=\u2026`}function ko(e){let t=e.hosts[0];return[["Product pages",[...e.productId?.pages??[],...e.productId?.fromUrl??[]]],...Kn.map(([r,,o])=>[o,e.orders?.[r]??[]])].filter(([,r])=>r.length).map(([r,o])=>`<li><strong>${a(r)}</strong> ${o.map(s=>`<code>${a(wo(t,s))}</code>`).join(" or ")}</li>`).join("")}function ht(){let e=m,t=e.pages[0].url,n=t.hostname.replace(/^www\./,""),r={name:e.name.trim()||n,hosts:t.hostname===n?[n]:[t.hostname,n]},o=e.fields.image?.value;try{let g=o&&new URL(o,t).hostname,k=O=>O.split(".").slice(-2).join(".");g&&k(g)!==k(n)&&(r.imageHosts=[k(g)])}catch{}r.productId={...e.idType?{type:e.idType}:{pattern:ut(e.ids)},example:e.ids[0],onPage:e.onPage.xpaths,pages:[e.onPage.pages],...e.fromUrl?{fromUrl:[e.fromUrl]}:{}};let s={};for(let[g]of me){let k=e.fields[g],O=k&&lt(k.first,k.second,k.worked);O?.length&&(s[g]=O)}Object.keys(s).length&&(r.itemPage=s);let d=!!e.fromUrl,i=d?e.cart:void 0;i?.rows.length&&(r.listings={rows:i.rows});let c=i?{cart:[_n(i.url.pathname)],rows:i.rows,...i.quantity?.length?{quantity:i.quantity}:{}}:{},l=e.order;if(i&&!l?.number&&(r.orders={idPattern:"\\d{6,20}",example:"1234567890",...c}),d&&l?.number){let g=Cn(l.number),k=l.label?`${E(l.label).replace(/\s+/g,"\\s*")}\\s*`:"\\b",O=l.url.pathname,se=[...l.url.searchParams].find(([,Nr])=>Nr===l.number)?.[0],Y=O.indexOf(l.number),A=se?{param:se}:Y>=0?`^${E(O.slice(0,Y))}(${g})${E(O.slice(Y+l.number.length))}/?$`:void 0,Ze=_n(O);r.orders={...c,idPattern:g,example:l.number,detail:[A?typeof A=="string"?A:{param:A.param,path:`^${E(O)}$`}:Ze],...A?{idInUrl:[A]}:{},idInText:`${k}(${g})\\b`,...l.rows?.length||i?{rows:[...l.rows??[],...i?.rows??[]]}:{},...l.quantity?.length||i?.quantity?.length?{quantity:[...l.quantity??[],...i?.quantity??[]]}:{}}}return r}function $o(){let e=ht();return`// ${e.name}: made with Teach this store. To change it by hand, download the store
// template (Settings \u2192 Stores), which explains every field.
${JSON.stringify(e,null,2)}
`}async function Hn(e){try{await e()}catch(t){b("",y(t))}}function Io(){let e=m,t=G(e.step)===1,n=e.pages[G(e.step)];return me.map(([r,o])=>{let s=e.fields[r],d=r==="image"?"":n?.auto?.[r],i=s?t?s.value2:s.value:"",c=i?`<span>${a(i.slice(0,80))}</span>`:s&&t?'<span class="field-error">Not found here. Pick it again on this page.</span>':d?`<span>${a(d.slice(0,80))}</span> <span class="muted">(found automatically)</span>`:'<span class="muted">Not found yet</span>';return`
      <li>
        <strong>${o}</strong>
        ${c}
        <button type="button" class="small secondary" data-teach="pick" data-field="${r}">
          ${s&&t?"Pick again":"Pick"}
        </button>
      </li>
    `}).join("")}function xo(){let e=m.pages[G(m.step)];if(!e)return"";let t=e.shown?.id;return`
    <li class="teach-id">
      <strong>Product ID</strong>
      ${t?`<span>${a(t)}</span>`:'<span class="muted">Not picked yet</span>'}
      <button type="button" class="small secondary" data-teach="pick-id">
        ${t?"Pick again":"Pick"}
      </button>
    </li>
  `}function Eo(){let e=m,t=Zt(e.ids,e.pages[0].url.hostname.replace(/^www\./,"")),n=e.idType??t[0]?.id??"",r=(o,s)=>`<option value="${a(o)}" ${o===n?"selected":""}>${a(s)}</option>`;return`
    <label>
      Kind of ID
      <select id="teach-id-type">
        ${t.map(o=>r(o.id,o.hosts?`${o.name} (${o.hosts[0]})`:`${o.name} (barcode)`)).join("")}
        ${r("","This store's own ID")}
      </select>
    </label>
    <p class="muted">
      Only kinds both IDs fit are listed. Barcodes are checked strictly, check digit and all, and
      match the same product at other stores in OQM.
    </p>
  `}function b(e,t=""){let n=m;if(!n)return;let r=(i,c)=>`<h3>Step ${i} of 4 \xB7 ${c}</h3>`,o=`
    <div class="teach-callout">
      <p>
        <strong>Before you click Next, add this product to your cart.</strong>
        Across your two products:
      </p>
      <ul>
        <li>
          Change the
          <strong>quantity</strong>
          on one of them to 2 or more (required).
        </li>
        <li>
          Change the
          <strong>color, size</strong>
          or another option on one of them, if it has any (optional).
        </li>
      </ul>
      <p class="muted">It can be the same product for both, or a different one.</p>
    </div>
  `,s="";if(n.step===1){let i=n.order;s=`
      ${r(1,"An order's details page")}
      <div class="teach-callout">
        <p>
          <strong>This step needs a real order.</strong>
          Any order you placed before works, so you don't need to buy anything. Orders read while
          you teach are not added to the purchase inbox or OQM.
        </p>
      </div>
      <p class="muted">
        In your account on the store, open one order's details page, not the list of orders. Then
        pick its order number, click the product's name in one of its lines, and pick that line's
        quantity.
      </p>
      <div class="actions">
        <button type="button" class="secondary" data-teach="order-number">
          Pick the order number
        </button>
        <button
          type="button"
          class="secondary"
          data-teach="order-line"
          ${i?.number?"":"disabled"}
        >
          Pick one order line
        </button>
        <button
          type="button"
          class="secondary"
          data-teach="order-quantity"
          ${i?.rows?.length?"":"disabled"}
        >
          Pick its quantity
        </button>
      </div>
      ${i?.number?`<p>Order number: ${a(i.number)}${i.line?` \xB7 line: ${a(i.line)}`:""}</p>`:""}
      <div class="actions">
        <button type="button" data-teach="next" ${i?.number?"":"disabled"}>Next</button>
      </div>
    `}else if(n.step<4){let i=G(n.step),c=!!n.pages[i];s=`
      ${n.step===2?r(2,"A product page"):r(3,"A different product page")}
      <p class="muted">
        ${n.step===2?"In this tab, open one of the products in that order, then click Read this page. Pick the product ID, then check each part below. Pick any that are wrong or missing: click Pick, then click that part of the page.":"In this tab, open a second product from the same store as shown below, then click Read this page and pick its ID. The extension checks your other picks work there too."}
      </p>
      ${n.step===3?`
            <div class="teach-callout">
              <ol>
                <li>
                  Go to the store's
                  <strong>homepage</strong>
                  .
                </li>
                <li>
                  Open a product from a
                  <strong>completely different department</strong>
                  and brand.
                </li>
              </ol>
              <p>
                Not the same kind of product, and not one listed next to the first. If you can, pick
                one on sale if the first one wasn't, or the other way around.
              </p>
            </div>
          `:""}
      <div class="actions"><button type="button" data-teach="read">Read this page</button></div>
      ${c?`<ul class="teach-fields">${xo()}${Io()}</ul>${o}`:""}
      <div class="actions">
        ${c?`<button type="button" data-teach="next" ${n.pages[i]?.shown?"":"disabled"}>Next</button>`:""}
        <button type="button" class="secondary" data-teach="back">Back</button>
      </div>
    `}else{let i=n.cart;s=`
      ${r(4,"Your cart, then save")}
      ${n.fromUrl?`
            <p class="muted">
              Open your cart in this tab, with both products in it and one quantity changed to 2 or
              more. Then pick two of its products, and the quantity you changed.
            </p>
            <div class="actions">
              <button type="button" class="secondary" data-teach="cart-rows">
                Pick two products in the cart
              </button>
              <button
                type="button"
                class="secondary"
                data-teach="cart-quantity"
                ${i?"":"disabled"}
              >
                Pick the quantity you changed
              </button>
            </div>
            ${i?`<p>${i.count} product${i.count===1?"":"s"} found in the cart${i.amount?` \xB7 quantity ${i.amount}`:""}.</p>`:""}
          `:`
            <p class="muted">
              This store's addresses don't show the product ID, so its cart and orders can't be
              read. Its product pages will still be read.
            </p>
          `}
      <h4>Check the addresses</h4>
      <p class="muted">
        The store's pages are known by their addresses (\u2026 is any text, # any number):
      </p>
      <ul class="teach-addresses">
        ${ko(ht())}
      </ul>
      <p class="muted">
        To check, open any page of the store in this tab, such as another product or order, and see
        what it would be read as.
      </p>
      <div class="actions">
        <button type="button" class="secondary" data-teach="check-page">Check this page</button>
      </div>
      <h4>Save</h4>
      <label>
        Store name
        <input id="teach-name" value="${a(n.name)}" maxlength="80" />
      </label>
      ${Eo()}
      <div class="actions">
        <button type="button" data-teach="save">Save store</button>
        <button type="button" class="secondary" data-teach="download">Download file</button>
        <button type="button" class="secondary" data-teach="back">Back</button>
      </div>
    `}let d=M?`
        <div class="actions teach-adjust">
          <span class="muted">Not the whole thing, or too much?</span>
          <button
            type="button"
            class="small secondary"
            data-teach="wider"
            ${M.wider?"":"disabled"}
          >
            Wider
          </button>
          <button
            type="button"
            class="small secondary"
            data-teach="narrower"
            ${M.narrower?"":"disabled"}
          >
            Narrower
          </button>
        </div>
      `:"";Ce.innerHTML=`
    <p class="teach-status" role="status">${a(e)}</p>
    <p class="field-error" role="alert">${a(t)}</p>
    ${d} ${s}
    <div class="actions">
      <button type="button" class="link-button" data-teach="close">Stop teaching</button>
    </div>
  `}function zn(e){let t=e.target.closest("[data-teach]");if(!t||!m)return;let n=m,r=t.dataset.teach;if(n.idType=Ce.querySelector("#teach-id-type")?.value??n.idType,r!=="wider"&&r!=="narrower"&&(M=null),r==="close")return mt(),Fn();if(r==="back")return n.step=n.step===4?3:n.step===3?2:1,b("");if(r==="save"||r==="download"){n.name=(Ce.querySelector("#teach-name")?.value??n.name).trim();let o,s;try{go(),qn(),o=$o();let i=st(X(o));s=[...i.matchPatterns,...i.imagePatterns]}catch(i){return b("",y(i))}if(r==="download"){let i=URL.createObjectURL(new Blob([o],{type:"text/plain"})),c=document.createElement("a");return c.href=i,c.download=`${n.pages[0].url.hostname.replace(/^www\./,"")}.jsonc`,c.click(),setTimeout(()=>URL.revokeObjectURL(i),1e3),b("File downloaded. Import it in Settings \u2192 Stores, or share it.")}let d=Qn(s,{text:o,name:n.name});return void Hn(async()=>{if(!await d)throw new Error("The store needs the extension to be allowed on its site.");let{replaced:i}=await h("STORE_IMPORT",{text:o});b(`${n.name} ${i?"updated":"saved"}. Reload its tabs to start using it.`)})}Hn(async()=>{if(r==="read")return so();if(r==="check-page"){let o=await F({type:"TEACH_PAGE"}),s=new URL(o.url);return b(`${s.hostname}${s.pathname}: ${yo(ht(),s)}.`)}if(r==="pick")return lo(t.dataset.field);if(r==="pick-id")return uo();if(r==="next"&&n.step===1)return qn(),n.step=2,b("Order details done. Now open one of that order's products in this tab, then click Read this page.");if(r==="next"&&n.step===2){if(!n.fields.title&&!n.pages[0].auto?.title)throw new Error("Pick the product's name first.");return n.step=3,b("Now go to the store's homepage and open a product from a completely different department.")}if(r==="next"&&n.step===3)return po();if(r==="cart-rows")return mo();if(r==="cart-quantity")return ho();if(r==="order-number")return fo();if(r==="order-line"){let o=await K({what:"line",prompt:"Click the product's name in one line of the order"});if(!o)return b("Cancelled.");if(!o.link)throw new Error("Click the product's name, where it links to the product's page.");return n.order.rows=o.xpaths,n.order.line=o.value,n.order.link=o.link,b(o.xpaths.length?"Order line picked.":"That line has no name the extension can use; each product link will be read instead.")}if(r==="order-quantity"){let o=await K({what:"element",kind:"number",prompt:"Click the quantity in that line",scope:n.order.rows});return o?he(o,s=>{n.order.quantity=s.xpaths,b(`Quantity picked: ${s.value}.`)}):b("Cancelled.")}if(r==="wider"||r==="narrower"){if(!M)return;let o=await F({type:"TEACH_ADJUST",step:r==="wider"?1:-1});return Object.assign(M,{wider:!!o.wider,narrower:!!o.narrower}),M.use(o)}})}var ge=(e,t,n)=>`<option value="">${a(n)}</option>`+e.map(r=>`<option value="${a(r.name)}" ${r.name===t?"selected":""}>${a(r.displayName||r.name)}</option>`).join(""),Wn={UPC_A:"UPC-A",UPC_E:"UPC-E",EAN_8:"EAN-8",EAN_13:"EAN-13",GTIN_14:"GTIN-14",ISBN_10:"ISBN-10",ISBN_13:"ISBN-13",GENERIC:"Other code"};function Ue(e,{blocks:t,preselect:n}){let r=t.map(s=>`<option value="${a(s.id)}" ${s.id===n?"selected":""}>${a(s.label)}</option>`).join(""),o=e.quantity??1;return`
    <fieldset class="purchase">
      <legend>This purchase</legend>
      <label>
        Name
        <input name="purchaseName" maxlength="500" value="${a(e.title)}" />
      </label>
      <label>
        Quantity to add to stock
        <input
          name="quantity"
          type="number"
          min="0"
          max="1000000"
          step="1"
          value="${o}"
          required
        />
      </label>
      <label>
        Storage block
        <select name="block" ${o?"required":""}>
          <option value="">
            ${r?"Choose a storage block":"No storage blocks found in OQM"}
          </option>
          ${r}
        </select>
      </label>
      <label>
        Price
        <input name="priceText" maxlength="50" value="${a(e.priceText??"")}" />
      </label>
      <label>
        Store
        <input name="store" maxlength="100" value="${a(L(e.source).name)}" />
      </label>
      <label>
        Link
        <input name="link" type="url" maxlength="2000" value="${a(e.url)}" />
      </label>
      <small class="muted">
        Saved with the new stock. Bulk items, and purchases of 0, keep them in the item's
        description.
      </small>
    </fieldset>
  `}function Yn(e,t){let n=t.blocks.find(r=>r.id===t.preselect);return`
    <p class="stock-summary">
      Adds
      <strong>${e.quantity??1}</strong>
      to
      <strong>${n?a(n.label):"a storage block you choose"}</strong>
      ${e.priceText?` \xB7 ${a(e.priceText)}`:""}
    </p>
    <details class="stock-edit" ${n?"":"open"}>
      <summary>Edit quantity, storage block and purchase details</summary>
      ${Ue(e,t)}
    </details>
  `}var v=(e,t)=>e.querySelector(`[name="${t}"]`)?.value.trim()??"";function gt(e){return{quantity:Number(v(e,"quantity")),blockId:v(e,"block")}}var ft=e=>({name:v(e,"purchaseName"),priceText:v(e,"priceText"),store:v(e,"store"),link:v(e,"link")}),Zn=(e,t)=>[...e.querySelectorAll(`[name="${t}"]`)].map(n=>n.value.trim()).filter(Boolean);function vo(e){let t=[...e.querySelectorAll('[data-rows="attributes"] .row')].map(o=>[o.querySelector('[name="attributeName"]').value.trim(),o.querySelector('[name="attributeValue"]').value.trim()]),n=(o,s)=>o.querySelector(`[name="${s}"]`).value.trim();return{identifiers:[...e.querySelectorAll('[data-rows="identifiers"] .row')].map(o=>({type:n(o,"identifierType"),label:n(o,"identifierLabel"),value:n(o,"identifierValue")})).filter(o=>o.value),keywords:Zn(e,"keywords"),attributes:Object.fromEntries(t.filter(([o,s])=>o&&s))}}function Xn(e){let t=n=>v(e,n)?Number(v(e,n)):void 0;return{...vo(e),storageType:v(e,"storageType"),unit:v(e,"unit"),description:e.querySelector('[name="description"]').value,categories:[...e.querySelector('[name="categories"]').selectedOptions].map(n=>n.value).filter(Boolean),links:Zn(e,"links"),expiryWarningDays:t("expiryWarningDays"),lowStockThreshold:t("lowStockThreshold"),defaultPrice:v(e,"defaultPrice"),defaultLabelFormat:v(e,"defaultLabelFormat")}}var To=Object.keys(ee).map(e=>`<option value="${e}" title="${a(De(e))}">${a(ee[e])}</option>`).join(""),re={links:"link",keywords:"keyword",attributes:"attribute",identifiers:"identifier"};function So(e){return`
    <select name="identifierType" aria-label="Identifier type">
      ${gn.map(t=>`<option value="${t}" ${t===(e.type??"GENERIC")?"selected":""}>${Wn[t]}</option>`).join("")}
    </select>
    <input
      name="identifierLabel"
      maxlength="40"
      placeholder="Name, e.g. ASIN"
      aria-label="Identifier name"
      value="${a(e.label)}"
    />
    <input
      name="identifierValue"
      maxlength="60"
      placeholder="Code"
      aria-label="Identifier code"
      value="${a(e.value)}"
    />
  `}function Jn(e,t=""){let n=Array.isArray(t)?t:[],r=e==="identifiers"?So(typeof t=="object"&&!Array.isArray(t)?t:{}):e==="attributes"?`
            <input
              name="attributeName"
              maxlength="200"
              placeholder="Name"
              aria-label="Attribute name"
              value="${a(n[0]??"")}"
            />
            <input
              name="attributeValue"
              maxlength="1000"
              placeholder="Value"
              aria-label="Attribute value"
              value="${a(n[1]??"")}"
            />
          `:`
            <input
              name="${e}"
              ${e==="links"?'type="url" maxlength="2000"':'maxlength="200"'}
              aria-label="${re[e]}"
              value="${a(typeof t=="string"?t:"")}"
            />
          `;return`
    <div class="row ${e}-row">
      ${r}
      <button
        type="button"
        class="icon-edit remove-x"
        data-remove-row
        aria-label="Remove this ${re[e]}"
        title="Remove"
      >
        \u2715
      </button>
    </div>
  `}var Vn=e=>/^[aeiou]/i.test(e)?"an":"a";function Me(e,t,n,r=""){return`
    <fieldset class="rows-field">
      <legend>${a(t)}</legend>
      ${r?`<small class="muted">${a(r)}</small>`:""}
      <div data-rows="${e}">
        ${(n.length?n:[""]).map(o=>Jn(e,o)).join("")}
      </div>
      <button
        type="button"
        class="icon-edit add-row"
        data-add-row="${e}"
        aria-label="Add ${Vn(re[e])} ${re[e]}"
        title="Add another"
      >
        + Add ${Vn(re[e])} ${re[e]}
      </button>
    </fieldset>
  `}function er(e){let t=e.target,n=t.closest("[data-add-row]");if(n){let o=n.dataset.addRow,s=n.closest("fieldset").querySelector("[data-rows]");s.insertAdjacentHTML("beforeend",Jn(o)),s.lastElementChild.querySelector("input, select").focus()}let r=t.closest("[data-remove-row]");if(r){let o=r.closest(".row");o.closest("fieldset").querySelector("[data-add-row]").focus(),o.remove()}}function De(e){return`${ee[e]}: ${wn[e]} The storage type can't be changed after the item is created.`}function tr(e,t,n,r){let o=e.details,s=A=>kn(r??{},A),d=s("attributes")?{...o?.specs}:{};s("attributes")&&e.variant&&!Object.values(d).includes(e.variant)&&(d.Variant=e.variant);let i=s("description")?o?.description??"":"",c=s("links")?[e.url]:[],l=s("keywords")?o?.keywords??[]:[],g=s("defaultPrice")?e.priceText??"":"",k=ne(e),O=r?.settings.database??"",se=(A,Ze)=>`${A} ${Ze}${A===1?"":"s"}`,Y=[i&&"description",s("image")&&e.imageUrl&&"picture",l.length&&se(l.length,"keyword"),Object.keys(d).length&&se(Object.keys(d).length,"attribute")].filter(Boolean);return`
    <form id="create-form" class="card">
      <h3>Add to OQM as a new item</h3>
      <label>
        Database
        <select name="database" required>
          ${ge(n,O,"Choose a database")}
        </select>
      </label>
      ${Ue(e,t)}
      <fieldset class="item-info">
        <legend>The OQM item</legend>
        <label>
          Item name
          <input
            id="new-name"
            maxlength="500"
            required
            value="${s("name")?a(Le(e.title)):""}"
          />
        </label>
        <label data-amount-only>
          Unit
          <select name="unit">
            <option value="units">units</option>
          </select>
        </label>
        <label>
          Default price
          <input name="defaultPrice" maxlength="50" value="${a(g)}" />
          <small class="muted">Counted for all stored items that don't have their own price.</small>
        </label>
        ${Me("links","Links",c)}
        ${Me("identifiers","Identifiers",k,k.length?"Found on this page. OQM matches this product to the item by these codes.":"None found on this page. Add the product\u2019s UPC, model number or other code, so OQM can match it next time.")}
        <details class="other-info">
          <summary>
            Other Information
            ${Y.length?`<span class="muted">\xB7 from this page: ${a(Y.join(", "))}</span>`:""}
          </summary>
          <label>
            Storage type
            <select name="storageType" title="${a(De("BULK"))}">
              ${To}
            </select>
          </label>
          <label>
            Description
            <textarea name="description" rows="3" maxlength="10000">${a(i)}</textarea>
          </label>
          <label>
            Categories
            <select name="categories" multiple size="3">
              <option value="" disabled>Loading categories\u2026</option>
            </select>
          </label>
          <label>
            Expiry warning threshold (days)
            <input name="expiryWarningDays" type="number" min="0" max="36500" step="1" value="0" />
            <small class="muted">
              How long before an expiration date to warn. 0 for no warning.
            </small>
          </label>
          <label data-amount-only>
            Total low stock threshold
            <input name="lowStockThreshold" type="number" min="0" step="any" />
            <small class="muted">Marked low on stock below this amount. Blank for none.</small>
          </label>
          <label>
            Default stored label format
            <input name="defaultLabelFormat" maxlength="500" />
          </label>
          <label class="check">
            <input name="saveImage" type="checkbox" ${s("image")?"checked":""} />
            Save the product's picture as the item's image
          </label>
          ${Me("keywords","Keywords",l)}
          ${Me("attributes","Attributes",Object.entries(d))}
          <small class="muted">ID generators and files can be added in OQM afterwards.</small>
        </details>
      </fieldset>
      <button>Add to OQM</button>
    </form>
  `}var bt={name:"OQM item name",quantity:"Quantity",price:"Default price",variant:"Variant",codes:"Codes",attributes:"Attributes",keywords:"Keywords",description:"Description"};function yt(e,t){let{product:n}=e,r=n.details;switch(t){case"quantity":return String(n.quantity??"");case"price":return n.priceText??"";case"variant":return n.variant??"";case"codes":return ne(n).map(o=>`${o.label||o.type}: ${o.value}`).join(`
`);case"attributes":return Object.entries(r?.specs??{}).map(([o,s])=>`${o}: ${s}`).join(`
`);case"keywords":return(r?.keywords??[]).join(", ");case"description":return r?.description??"";case"name":return e.mapping?.itemName??(e.newName||n.title)}}var Po=(e,t)=>e?.name&&e.name!==t.name?e.name:void 0;var nr=(e,t)=>({priceText:t.priceText,store:L(t.source).name,link:t.url,order:e});function rr(e,t,n,r=new Date,o=""){let s=r.toLocaleString("en-US",{dateStyle:"medium",timeStyle:"short"}),d=Po(e,{name:o}),i=[t?`${t} ${n}`:"none added",d&&`of \u201C${d}\u201D`,e.priceText&&`at ${e.priceText}`,e.store&&`from ${e.store}`,e.order&&`in order ${e.order}`].filter(Boolean);return`\u2022 ${s} \u2014 ${i.join(" ")}${e.link?` (${e.link})`:""}`}var ir="Dismiss this order? Any of its stock already added to OQM is taken back out. The OQM items themselves are kept.";function sr(e){let t=Q(e).length;return t?t===1?"An order has the same number as another order.":`${t} orders have the same number as another order.`:""}var kt=e=>[e.orderId,e.key.split("#")[1]].filter(Boolean).join("~");function Lo(e){let t=e.key.split(":")[0];return(U.find(n=>n.id===t)??Te(t))?.name??t}var Oo={incoming:"Incoming",received:"Received",cancelled:"Cancelled (removes the added stock)"},Ao={review:"Needs your review before it can be imported",queued:"Approved and waiting to be written to OQM",syncing:"Being written to OQM now",done:"Recorded in OQM and added to stock",error:"Could not be written to OQM. See the message below.",ignored:"Dismissed. Nothing more will be imported."},No={Skipped:"Left out of the import","Check stock":"A stock change may or may not have reached OQM",Recorded:"Recorded in OQM and added to stock",Linked:"Linked to an existing OQM item","New item":"A new OQM item will be created when you approve the order","Not matched":"Add to OQM links it to the OQM item with the same codes, or creates a new item"};function or(e){return e.stockUncertain?"Check stock":e.excluded?"Skipped":e.phase==="done"?"Recorded":e.mapping?"Linked":e.choice==="new"?"New item":"Not matched"}function Ro(e){let t=e.product.quantity??"?";return e.mapping?`
      <p>
        Linked to
        <strong>${a(e.mapping.itemName)}</strong>
        \xB7 adds ${t}
      </p>
    `:e.choice==="new"?`
      <p>
        Will create
        <strong>${a(e.newName)}</strong>
        \xB7 adds ${t}
      </p>
    `:""}var ar=(e,t)=>!N(e)&&t.phase!=="done"&&!t.stockUncertain;function Co(e,t){let{product:n}=t,r=d=>{let i=yt(t,d);return i?a(i):d==="keywords"?a(L(n.source).name):'<span class="muted">None</span>'};return`<dl class="item-fields">${[`<dt>OQM item</dt><dd>${t.mapping?`${a(t.mapping.itemName)} <span class="muted">(existing OQM item)</span>`:`${r("name")} <span class="muted">(new Amount List item, unless an OQM item has the same codes)</span>`}</dd>`,`<dt>Database</dt><dd>${a(e.target.database)||'<span class="muted">Default</span>'}</dd>`,"<dt>Storage block</dt><dd>The default storage block, or else the one chosen for this order</dd>",`<dt>Order tag</dt><dd>${a(e.orderId)}</dd>`,...Object.entries(bt).filter(([d])=>d!=="name").map(([d,i])=>`<dt>${i}</dt><dd class="field-text">${r(d)}</dd>`),t.phase==="done"||!n.quantity?"":`<dt>Added to description</dt><dd class="field-text">${a(rr(nr(e.orderId,n),n.quantity,"units",void 0,t.mapping?.itemName??t.newName??n.title))}</dd>`,n.url?`<dt>Link</dt><dd><a href="${a(n.url)}" target="_blank" rel="noreferrer">${a(L(n.source).name)} ${a(n.productId)}</a></dd>`:""].join("")}</dl>`}function dr(e,t){let n=e.lines[t],r=n.phase==="done",o=i=>i==="name"&&n.mapping||i==="quantity"&&r,s=Object.entries(bt).map(([i,c])=>{let l=a(yt(n,i)),g=["codes","attributes","description"].includes(i)?`<textarea rows="4" data-field="${i}">${l}</textarea>`:`<input data-field="${i}" value="${l}" ${i==="quantity"?'type="number" min="1" step="1"':""} ${o(i)?"disabled":""} />`,k=i==="codes"||i==="attributes"?"One per line, as Name: value":i==="keywords"?"Separated by commas":i==="name"&&n.mapping?"Linked to an existing OQM item":i==="quantity"&&r?"Already added to OQM: change the amount in OQM":"";return`<label>${c}${g}${k?`<small class="muted">${k}</small>`:""}</label>`}),d=(i,c,l="")=>`
    <button
      type="button"
      class="small ${l}"
      data-action="${i}"
      data-key="${a(e.key)}"
      data-index="${t}"
    >
      ${c}
    </button>
  `;return`<div class="item-editor">${s.join("")}<div class="actions">${d("save-item","Save")}${d("cancel-item","Cancel","secondary")}</div></div>`}function Mo(e,t,n){let r=`${a(kt(e))}-${n}`;if(t.stockUncertain)return`
      <div class="actions">
        <button
          class="small secondary"
          data-action="stock-happened"
          data-key="${a(e.key)}"
          data-index="${n}"
        >
          OQM's stock shows the change
        </button>
        <button
          class="small secondary"
          data-action="stock-not-happened"
          data-key="${a(e.key)}"
          data-index="${n}"
        >
          OQM's stock is unchanged
        </button>
      </div>
    `;if(t.phase==="done"){let o=Object.entries(Oo).map(([s,d])=>`
          <option
            value="${s}"
            ${(t.deliveryStatus??"incoming")===s?"selected":""}
          >
            ${d}
          </option>
        `).join("");return`
      <div class="row">
        <small>OQM item: ${a(t.itemId)}</small>
        <select class="fit" aria-label="Delivery status" id="delivery-${r}">
          ${o}
        </select>
        <button
          class="small secondary"
          data-action="delivery"
          data-key="${a(e.key)}"
          data-index="${n}"
        >
          Save status
        </button>
      </div>
    `}return N(e)?"":`
    <button
      class="small secondary"
      data-action="edit"
      data-key="${a(e.key)}"
      data-index="${n}"
      title="Choose the OQM item and quantity for ${a(t.product.title)}"
    >
      ${t.mapping||t.choice==="new"?"Change match":"Match this product"}
    </button>
    <div id="resolve-${r}"></div>
  `}var Uo=(e,t)=>`item-${kt(e)}-${t}`;function Do(e,t,n){return ar(e,t)?`
    <button
      type="button"
      class="small secondary"
      data-action="${t.excluded?"include-item":"skip-item"}"
      data-key="${a(e.key)}"
      data-index="${n}"
      aria-label="${t.excluded?"Put back":"Leave out"} ${a(t.product.title)}"
    >
      ${t.excluded?"Put back":"Leave out"}
    </button>
  `:""}function qo(e,t,n,r){let{product:o}=t,s=[`Qty ${o.quantity??"?"}`,o.priceText,o.variant].filter(Boolean).map(a).join(" \xB7 "),d=Uo(e,n),c=ar(e,t)||r.managing&&t.phase==="done"&&!t.stockUncertain?`
        <div class="item-tools">
          <button
            type="button"
            class="icon-edit"
            data-action="edit-item"
            data-key="${a(e.key)}"
            data-index="${n}"
            title="Edit this item's fields"
            aria-label="Edit ${a(o.title)}"
          >
            \u270E Edit
          </button>
        </div>
      `:"";return`
    <section class="line" id="line-${a(kt(e))}-${n}">
      <div class="card-head">
        <div>
          <h3>${a(o.title)}</h3>
          <p class="metadata">${s}</p>
          ${Ro(t)}
        </div>
        <span class="pill" title="${No[or(t)]}">${or(t)}</span>
      </div>
      <details
        class="order-item"
        id="${a(d)}"
        ${r.managing||r.open?.has(d)?"open":""}
      >
        <summary>Data sent to OQM</summary>
        <div class="item-body">${c}${Co(e,t)}</div>
      </details>
      ${t.error?`
            <p class="inline-error">${j(t.error)}</p>
          `:""}
      ${r.managing?`
            <label class="check">
              <input type="checkbox" data-remove-line="${n}" />
              Take out of this order
            </label>
          `:r.sidebar?Do(e,t,n):Mo(e,t,n)}
    </section>
  `}function _o(e,{blocks:t,preselect:n}){let r=t.map(o=>`<option value="${a(o.id)}" ${o.id===n?"selected":""}>${a(o.label)}</option>`).join("");return`
    <label class="order-block">
      Storage block
      <select data-key="${a(e.key)}">
        <option value="">Choose a storage block</option>
        ${r}
      </select>
    </label>
  `}function Ho(e,t){let n=(c,l,g=!0)=>`<button class="${g?"secondary":""}" data-action="${c}" data-key="${a(e.key)}">${l}</button>`,r=!N(e)&&t.part!=="completed",o=Q(t.purchases).includes(e),s=r&&e.approved?n("retry","Retry / reconcile"):"",d=r?n("ignore","Dismiss order"):"";if(t.sidebar)return`
      ${r&&!o&&!e.approved&&t.blocks?_o(e,t.blocks):""}
      <div class="actions">
        ${r&&!o?n("approve","Add to OQM",!1):""} ${s}
        ${o?"":d} ${n("full-page","Open in full page")}
      </div>
    `;if(e.status==="ignored")return"";if(t.managing)return`
      <div class="actions">
        ${n("remove-from-order","Take checked items out of this order")}
        ${n("manage-done","Done",!1)}
      </div>
    `;let i=wt(e,t.part).some(([c])=>c.phase==="done"&&!Oe(c));return`
    <div class="actions">
      ${n("manage","Manage order")} ${s}
      ${i?n("remove-from-oqm","Remove from OQM"):""} ${o?"":d}
    </div>
  `}function Fo(e,t){if(!Q(t.purchases).includes(e))return"";let{orders:n,flagged:r,inOqm:o}=$n(t.purchases,e);if(r[0]!==e)return'<div class="callout warning"><strong>Same order number.</strong> Choose which orders to keep in the order above with this number.</div>';let s=(i,c,l,g)=>`
    <li class="duplicate-copy">
      <div>
        <strong>${a(c)}</strong>
        \xB7 ${l}
        <ul>
          ${g.map(k=>`<li>${a(k)}</li>`).join("")}
        </ul>
      </div>
      <button
        type="button"
        class="icon-edit duplicate-trash"
        data-action="duplicate-trash"
        data-key="${a(e.key)}"
        data-remove="${a(i)}"
        aria-pressed="false"
        aria-label="Delete ${a(c)}"
        title="Delete"
      >
        \u{1F5D1}
      </button>
    </li>
  `,d=n.map(i=>s(i.key,`${i===e?"This order":"Order"}, saved ${new Date(i.capturedAt).toLocaleString()}`,i.status==="done"?"added to OQM from this browser":"waiting in this inbox",i.lines.map(c=>`${c.product.title} \xB7 Qty ${c.product.quantity??"?"}`)));return o&&d.unshift(s("","Order in OQM","added from another browser",o.duplicate.products)),`
    <div class="callout warning duplicate-choice">
      <strong>Same order number.</strong>
      ${d.length} orders have this number. Click the trash can on any you want to delete, then
      choose Save changes. Saving with none deleted keeps them all.
      <ul class="duplicate-copies">
        ${d.join("")}
      </ul>
      <div class="actions">
        <button class="small" data-action="duplicate" data-key="${a(e.key)}">
          Save changes
        </button>
      </div>
    </div>
  `}function cr(e){let t=e.getAttribute("aria-pressed")!=="true";e.setAttribute("aria-pressed",String(t)),e.closest(".duplicate-copy").classList.toggle("to-delete",t)}function lr(e){let n=[...e.closest(".duplicate-choice").querySelectorAll('.duplicate-trash[aria-pressed="true"]')].map(o=>o.dataset.remove??"");if(!n.length)return{remove:n};let r=n.length;return{remove:n,question:`Delete ${r===1?"this order":`these ${r} orders`}? Any of ${r===1?"its":"their"} stock already in OQM is taken back out, except stock marked received. The OQM items themselves are kept.`}}function wt(e,t){let n=e.lines.map((r,o)=>[r,o]);return t==="pending"?n.filter(([r])=>r.phase!=="done"):t==="completed"?n.filter(([r])=>r.phase==="done"&&!Oe(r)):t==="received"?n.filter(([r])=>Oe(r)):n}var Bo={pending:"Pending",completed:"Completed",received:"Received"};function ur(e,t){let n=!N(e),r=e.error&&!e.lines.some(l=>l.error===e.error)?`
          <p class="callout warning">${j(e.error)}</p>
        `:"",o=n&&t.part!=="completed"&&e.warnings.length?`
          <div class="callout warning">${e.warnings.map(a).join("<br>")}</div>
        `:"",s=wt(e,t.part).length,d=t.part&&s<e.lines.length?` (${s}/${e.lines.length} ${Bo[t.part]})`:"",i=t.part==="completed"?"done":e.status;return`
    <article class="card order" ${t.part!=="received"&&!(t.part==="completed"&&!N(e))?`id="order-${a(e.key)}"`:""}>
      <div class="card-head">
        <div>
          <h2>
            ${e.sourceUrl?`<a href="${a(e.sourceUrl)}" target="_blank" rel="noreferrer">Order ${a(e.orderId)}${d}</a>`:`Order ${a(e.orderId)}${d}`}
          </h2>
          <small>
            ${a(Lo(e))} \xB7 ${a(new Date(e.capturedAt).toLocaleString())} \xB7
            ${a(e.target.database)}
          </small>
        </div>
        <span class="pill ${a(i)}" title="${Ao[i]}">${a(i)}</span>
      </div>
      ${Fo(e,t)} ${r} ${o}
      ${wt(e,t.part).map(([l,g])=>qo(e,l,g,t)).join("")}
      ${Ho(e,t)}
    </article>
  `}function pr(e){let t=e.closest(".item-editor");return Object.fromEntries([...t.querySelectorAll("[data-field]")].filter(n=>!n.disabled).map(n=>[n.dataset.field,n.value]))}var Qo=u("status"),$=u("details"),Nt=u("panel-connection"),Qe=u("panel-teach"),yr=u("teach-body"),wr=u("connection-form"),R=e=>wr.querySelector(`#${e}`),x=[],V=new Map,Ke,z,je,xt="",Rt,mr="",q=0,$t=0,fe=0,be=!1,hr,f,Et={blocks:[],preselect:""},oe=new Map,Ct=new Map,kr=new Map,vt="";function ze(e){let t=e||f?.settings.database||"";return!f?.hasCredentials||!t?Promise.resolve(Et):(oe.has(t)||oe.set(t,h("STORAGE_BLOCKS",{database:t}).catch(()=>Et).then(n=>(Ct.set(t,n),n))),oe.get(t))}function jo(e){if(!f?.hasCredentials||f.settings.purchaseBlock)return;let t=e.target.database||f.settings.database;if(!t)return;let n=Ct.get(t);if(!n){ze(t).then(()=>ie());return}return{blocks:n.blocks,preselect:kr.get(e.key)??""}}var _e=e=>f?te({...f.settings,database:e||f.settings.database}):"",Ge=globalThis.browser?.sidebarAction;chrome.extension?.getViews({type:"popup"}).includes(window)&&document.body.classList.add("popup");var He,Mt,D={},Tt=new Set,gr="",p=An(Qo,u("error"));function $r(e){return e?e.length>1?"multiple":e.length?"linked":"unlinked":"unchecked"}var Go={unchecked:"Not checked",multiple:"Multiple matches",linked:"In OQM",unlinked:"Not in OQM"};function St(e){document.querySelectorAll('button:not([role="tab"]):not(#close-sidebar)').forEach(t=>{t.disabled=e})}function we(e){return e&&typeof e.value=="number"&&Number.isFinite(e.value)?`${e.value.toLocaleString(void 0,{maximumFractionDigits:6})} ${e.unit?.string??""}`:"Unavailable"}function We(){return x.length===1?x[0]:Ke==="cart"?x.find(e=>e.productId===je):void 0}function Ko(){let e=Ke==="cart",t=x.map(n=>{let r=V.get(n.productId),o=$r(r),s=o==="linked"?r[0].item:void 0;return`
      <li class="card">
        <h3>${a(n.title)}</h3>
        <p class="muted">
          ${n.quantity?`Quantity ${n.quantity} \xB7 `:""}
          <span class="tag">${Go[o]}</span>
          ${s?` \xB7 On hand: ${a(we(s.stats?.total))} \xB7 ${Ve(s.id)}`:""}
        </p>
        ${e?`<button type="button" class="small secondary" data-open-item="${a(n.productId)}" aria-label="Open ${a(n.title)}">Open</button>`:""}
      </li>
    `});return`
    <h2 tabindex="-1">${x.length} products ${e?"in this cart":"on this page"}</h2>
    <p class="muted">
      ${e?"Open one to add it to OQM or add to its stock.":"This page's order goes to OQM by itself. If it can't, the Purchase Inbox tab says why."}
    </p>
    <p id="progress" class="muted">${V.size} of ${x.length} checked</p>
    <ul class="page-list">
      ${t.join("")}
    </ul>
  `}async function Ir(e,t){let n=e.querySelector('[name="categories"]'),r=t?await h("ITEM_CATEGORIES",{database:t}).catch(()=>[]):[];n.innerHTML=r.length?r.map(o=>`<option value="${a(o.id)}">${a(o.name)}</option>`).join(""):'<option value="" disabled>No categories</option>'}async function xr(e,t){let n=e.querySelector('[name="unit"]'),r=t?await h("UNITS",{database:t}).catch(()=>[]):[];if(!r.length)return;let o=n.value;n.innerHTML=r.map(({group:s,units:d})=>`<optgroup label="${a(s)}">${d.map(i=>`<option value="${a(i.value)}"${i.value===o?" selected":""}>${a(i.label)}${i.label===i.value?"":` (${a(i.value)})`}</option>`).join("")}</optgroup>`).join("")}async function zo(e,t){let{blocks:n,preselect:r}=await ze(t);e.querySelector('[name="block"]').innerHTML=`<option value="">${n.length?"Choose a storage block":"No storage blocks found in OQM"}</option>`+n.map(o=>`<option value="${a(o.id)}" ${o.id===r?"selected":""}>${a(o.label)}</option>`).join("")}var Wo=e=>`${f?.settings.origin??""}/core/base-station/items?view=${encodeURIComponent(e)}`;function Ve(e){return`<a class="button-link" href="${a(Wo(e))}" target="_blank" rel="noreferrer">View in OQM</a>`}function It(e){let t=L(e.source);return`<h2 tabindex="-1">${a(e.title)}</h2><p class="muted">${a(t.name)} ${a(t.productIdLabel)} ${a(e.productId)}${e.gtin?` \xB7 UPC/EAN ${a(Vo(e.gtin))}`:""}${e.variant?` \xB7 ${a(e.variant)}`:""}</p>`}var Vo=e=>e.replace(/^0+/,"").padStart(12,"0");function Yo(e,t){return Promise.all(e.map(async n=>`
        <form
          class="card link-form"
          data-item="${a(n.id)}"
          data-database="${a(n.database)}"
        >
          <h3>${a(n.name)}</h3>
          <p class="muted">Database: ${a(n.database)}</p>
          ${n.description?`<p>${a(n.description)}</p>`:""}
          <p>On hand: ${a(we(n.stats?.total))} \xB7 ${Ve(n.id)}</p>
          ${Ue(t,await ze(n.database))}
          <button>Link this OQM item</button>
        </form>
      `))}function Zo(e,t){let n=ne(e).map(r=>`${r.label||r.type} ${r.value}`).join(" \xB7 ");return`
    <div class="not-found">
      <p class="tag">No OQM items match this product page</p>
      <p class="muted">
        ${a(n||"No codes found on this page")}
        ${t?`(checked ${t} database${t===1?"":"s"})`:""}
      </p>
      <button type="button" id="find-existing" class="secondary">Find an existing OQM item</button>
    </div>
  `}var Fe=[];async function Er(){return!Fe.length&&f?.hasCredentials&&(Fe=await h("DATABASES").catch(()=>[])),Fe}async function ke(){let e=++fe,t=We();if(!t){$.innerHTML=x.length>1?Ko():"";return}let n=V.get(t.productId),r=n?.[0]?.database??f?.settings.database??"",o=await ze(r),s=n?.length?[]:await Er();if(e!==fe)return;if($.innerHTML=It(t),x.length>1&&$.insertAdjacentHTML("afterbegin",`<button type="button" class="link-button" data-cart-list>\u2190 All ${x.length} cart items</button>`),!n){$.insertAdjacentHTML("beforeend",'<p class="muted">Not checked.</p>');return}if(!n.length){$.insertAdjacentHTML("beforeend",`
        ${Zo(t,s.length)} ${tr(t,o,s,f)}
      `);let i=$.querySelector("#create-form");Ir(i,r),xr(i,r);return}if(n.length>1){$.insertAdjacentHTML("beforeend",`<p class="warning">Several OQM items share this product's codes.</p><ul>${n.map(({item:i})=>`<li>${a(i.name)} \xB7 ${a(i.id)}</li>`).join("")}</ul>`);return}let d=n[0];$.insertAdjacentHTML("beforeend","<p>Loading stock and locations\u2026</p>");try{let i=await h("CATALOG_DETAILS",{target:_e(d.database),database:d.database,itemId:d.item.id});if(e!==fe)return;$.innerHTML=It(t)+`
        <article>
          <div class="item-head">
            <span class="tag">In OQM</span>
            ${Ve(i.item.id)}
          </div>
          <h3>${a(i.item.name)}</h3>
          <p class="muted">
            Database: ${a(d.database)} \xB7
            ${a(ee[i.item.storageType]??"Bulk")}
          </p>
          <p>
            <strong>On hand:</strong>
            <span class="number">${a(we(i.item.stats?.total))}</span>
          </p>
          ${i.locations.length?`<details class="stored-in"><summary>Stored in ${i.locations.length} place${i.locations.length===1?"":"s"}</summary><ul>${i.locations.map(c=>`<li><strong>${a(c.path)}</strong> \xB7 ${a(we(c.quantity))}${c.location?` \xB7 ${a(c.location)}`:""}${c.warning?`<p class="warning">${a(c.warning)}</p>`:""}</li>`).join("")}</ul></details>`:'<p class="muted">Not stored anywhere yet.</p>'}
          <form
            id="stock-form"
            class="card"
            data-item="${a(i.item.id)}"
            data-database="${a(d.database)}"
          >
            <h3>Add to stock</h3>
            ${Yn(t,o)}
            <button>Add to OQM</button>
          </form>
        </article>
      `}catch(i){e===fe&&($.innerHTML=It(t)+`<p class="warning">${j(y(i,"Could not load inventory."))}</p>`)}}var fr=e=>Number(!!z&&!e.typed&&le(e.key,z));function ie(e=D){D=e;let t=Object.values(D).filter(o=>!N(o)).sort((o,s)=>fr(s)-fr(o)||s.capturedAt.localeCompare(o.capturedAt));u("tab-inbox").textContent=t.length?`Purchase Inbox (${t.length})`:"Purchase Inbox",u("inbox-empty").hidden=!!t.length;let n=sr(D);u("duplicate-banner").hidden=!n,u("duplicate-banner").querySelector("span").textContent=n;let r=u("inbox-list");r.querySelector(".item-editor")||(r.innerHTML=t.map(o=>ur(o,{sidebar:!0,part:"pending",open:Tt,purchases:D,blocks:jo(o)})).join(""))}function vr(e){let t=Object.values(D).filter(i=>z&&le(i.key,z)),n=t.find(i=>!N(i))??t.find(i=>i.status==="done")??t[0],r="",o=!1;e!=="order-detail"?r="":z?n?.status==="done"?r="This order is already in OQM, so it won't be added again.":n?.status==="ignored"&&(r="You dismissed this order.",o=n.lines.every(i=>i.phase!=="done")):r="This order's number or products couldn't be read. Wait for the page to finish loading, or use Add Receipt by Hand.";let s=u("order-note");if(s.hidden=!r,s.textContent=r,!o)return;let d=document.createElement("button");d.type="button",d.className="small secondary",d.textContent="Review It Again",d.addEventListener("click",()=>{h("REOPEN",{key:n.key}).then(W,i=>p(y(i),!0))}),s.append(" ",d)}async function Ut(e=!1){if(be)return;let t=++$t,n=q;try{let r=await h("STATE");f=r,pn(mn(r.storeFiles)),ie(r.purchases);let[o]=await chrome.tabs.query({active:!0,currentWindow:!0});if(t!==$t)return;let s;if(o?.id!==void 0)try{let g=await chrome.tabs.sendMessage(o.id,{type:"CATALOG_PRODUCTS"});g?.ok&&(s=g.data)}catch{}if(t!==$t)return;z!==s?.orderKey&&(z=s?.orderKey,ie()),vr(s?.orderKind),at(r)&&s?.host&&!r.sidebarSites?.includes(s.host)&&h("SIDEBAR_SITE_ADD",{host:s.host}).catch(()=>{});let d=te(r.settings);vt=r.settings.purchaseBlock;let i=JSON.stringify([o?.id,d,r.hasCredentials,vt,s]);if(!e&&mr===i)return;n=++q,mr=i,++fe,xt=d,Rt=o?.id,x=s?.products??[],V=new Map,Ke=s?.orderKind,x.some(g=>g.productId===je)||(je=void 0);let c=s?.orderKey?`${o?.id},${s.orderKey}`:"";c&&c!==gr&&Qe.hidden&&S(T,u("tab-inbox")),gr=c,Mt=o?.url,He=x.length?void 0:s?.site?L(s.site).name:Ae(o?.url)?.hostname??"this website";let l=s?.site?U.find(g=>g.id===s.site):void 0;if(u("unread").hidden=!!l||!!x.length,u("unread-message").textContent="Couldn't read an item on this page. If it's a product page that was already open, reload the tab.",ti(!!x.length),St(be),Jo(r.settings,r.hasCredentials,n),oe=new Map,Ct=new Map,Fe=[],ke(),!x.length){p(!l||s?.orderKey?"":s?.productPage?`Recognized ${l.name}, but couldn't read the item on this page. Wait for it to finish loading, or reload the tab.`:`Open an item, your cart or an order's details on ${l.name} to see it here.`);return}p("Checking OQM\u2026");for(let g of x){let k=await h("CATALOG_LOOKUP",{target:xt,product:g,fresh:e&&g===x[0]});if(n!==q)return;V.set(g.productId,k),ke()}p("")}catch(r){n===q&&p(y(r,"Connection failed."),!0)}}function W(){clearTimeout(hr),hr=setTimeout(()=>void Ut(),250)}u("refresh").addEventListener("click",()=>{Ut(!0)});var br=u("oqm-search-form"),$e=u("oqm-search"),Ie=u("oqm-search-results"),ye=u("oqm-search-by-id");ye.addEventListener("change",()=>{u("oqm-search-label").textContent=ye.checked?"Search OQM by ID or code":"Search OQM by item name",$e.placeholder=ye.checked?"e.g. 012345678905":"e.g. pencils"});async function Dt(e){let t=Ie;try{let{settings:n}=await h("STATE"),r=await h("CATALOG_SEARCH",{target:te(n),query:e,by:ye.checked?"id":"name"}),o=We(),d=o&&$r(V.get(o.productId))==="unlinked"&&r.length?await Yo(r,o):[];t.innerHTML=(d.length?`<li class="muted">Link one of these to ${a(o.title)}:</li>`:"")+r.map((i,c)=>`<li>${d[c]??`<strong>${a(i.name)}</strong> \xB7 On hand: ${a(we(i.stats?.total))} \xB7 <span class="muted">${a(i.database)}</span>${i.description?`<span class="muted"> \xB7 ${a(i.description)}</span>`:""} \xB7 ${Ve(i.id)}`}</li>`).join(""),p(r.length?`${r.length} OQM item${r.length===1?"":"s"} found for "${e}" in all databases. Search checks up to 100 items per database.`:`No OQM items match "${e}". Try a different ${ye.checked?"code, or search by name":"name, or search by ID"}.`)}catch(n){t.innerHTML="",p(y(n),!0)}}br.addEventListener("submit",e=>{e.preventDefault(),br.reportValidity()&&Dt($e.value.trim())});function Tr(e){e?.query&&(chrome.storage.session.remove("menuSearch"),S(T,T[0]),S(C,C[1]),$e.value=e.query,Dt(e.query).then(()=>window.scrollTo({top:document.body.scrollHeight,behavior:"smooth"})))}async function _(e){let t=chrome.runtime.getURL("app.html"),n=`${t}#${e}`;if(!chrome.runtime.getContexts){Ge?.close(),await chrome.tabs.create({url:n});return}let o=(await chrome.runtime.getContexts({contextTypes:["TAB"]})).find(s=>s.tabId>=0&&s.documentUrl?.startsWith(t));if(o&&await Sn(o.windowId)){o.documentUrl===n&&await chrome.tabs.update(o.tabId,{url:`${t}#review`}),await chrome.tabs.update(o.tabId,{url:n,active:!0}),await h("APP_OPENED");return}await chrome.tabs.create({url:n})}var qt=u("inbox-list");qt.addEventListener("change",e=>{let t=e.target.closest(".order-block select");t&&kr.set(t.dataset.key,t.value)});qt.addEventListener("click",async e=>{let t=e.target.closest("button[data-action]"),n=t?.dataset.key;if(!t||!n||!D[n])return;let r=Number(t.dataset.index),o=t.dataset.action;if(o==="full-page"){_(`review/${encodeURIComponent(n)}`).catch(i=>p(y(i),!0));return}if(o==="edit-item"){let i=t.closest(".item-body");i.innerHTML=dr(D[n],r),i.querySelector("input:not([disabled]), textarea")?.focus();return}if(o==="cancel-item"){t.closest(".item-editor").remove(),ie();return}if(o==="ignore"&&!confirm(ir))return;if(o==="duplicate-trash")return cr(t);let{remove:s,question:d}=o==="duplicate"?lr(t):{remove:[],question:void 0};if(!(d&&!confirm(d))){t.disabled=!0;try{if(o==="save-item"){let i=pr(t);await h("LINE_FIELDS",{key:n,index:r,fields:i}),t.closest(".item-editor").remove(),p("Saved.")}else if(o==="approve"){let i=t.closest(".order")?.querySelector(".order-block select")?.value;p((await h("APPROVE",{key:n,confirmed:!0,block:i}))?.message??"")}else o==="skip-item"||o==="include-item"?await h("RESOLVE",{key:n,index:r,choice:o==="skip-item"?"skip":"include"}):o==="retry"?(await h("RETRY",{key:n}),p("Trying again.")):o==="duplicate"?(await h("DUPLICATE",{key:n,remove:s}),p(s.length?"Changes saved. Deleted orders are listed under Received Orders on the full page.":"All orders with this number are kept.")):o==="ignore"&&(await h("IGNORE",{key:n}),p("Order dismissed."));ie((await h("STATE")).purchases)}catch(i){p(y(i),!0),t.disabled=!1}}});qt.addEventListener("toggle",e=>{let t=e.target;t.classList.contains("order-item")&&(t.open?Tt.add(t.id):Tt.delete(t.id))},!0);u("duplicate-review").addEventListener("click",()=>{S(T,u("tab-inbox"));let[e]=Q(D);e&&document.getElementById(`order-${e.key}`)?.scrollIntoView({block:"start"})});u("purchases").addEventListener("click",()=>{_("review").catch(e=>p(y(e),!0))});u("add-receipt").addEventListener("click",()=>{_("manual").catch(e=>p(y(e),!0))});u("export-csv").addEventListener("click",async()=>{try{let e=await h("STATE");vn(Object.values(e.purchases))?p("Exported."):p("Nothing in the purchase inbox to export.",!0)}catch(e){p(y(e),!0)}});var Be=u("import-file");u("import-csv").addEventListener("click",()=>Be.click());Be.addEventListener("change",async()=>{let e=Be.files?.[0];if(Be.value="",!!e)try{let{message:t}=await h("IMPORT_CSV",{text:await e.text()});p(t)}catch(t){p(y(t),!0)}});var _t=u("settings"),xe=u("settings-menu"),Pt=u("quick-database"),Lt=u("quick-auto-open"),Ot=u("quick-search-menu");async function Xo(){let e=f?.settings.database??"",t=await Er(),n=t.some(r=>r.name===e)||!e?t:[{name:e,displayName:e},...t];Pt.innerHTML=ge(n,e,"No default")}function Ye(e){xe.hidden=!e,_t.setAttribute("aria-expanded",String(e)),e&&(Xo(),Lt.checked=!f||at(f),Ot.checked=!f||bn(f))}_t.addEventListener("click",()=>Ye(xe.hidden));xe.addEventListener("click",e=>{e.target.closest(".menu-item")&&Ye(!1)});document.addEventListener("click",e=>{!xe.hidden&&!e.target.closest(".menu-wrap")&&Ye(!1)});document.addEventListener("keydown",e=>{e.key!=="Escape"||xe.hidden||(Ye(!1),_t.focus())});Pt.addEventListener("change",async()=>{let e=Pt.value;try{await h("SET_DATABASE",{database:e}),p(e?`Default database: ${e}.`:"No default database.")}catch(t){p(y(t),!0)}});Lt.addEventListener("change",async()=>{let e=Lt.checked;try{await h("SET_AUTO_OPEN",{enabled:e}),f&&(f.autoOpen=e),p(e?"Auto-open on.":"Auto-open off.")}catch(t){p(y(t),!0)}});Ot.addEventListener("change",async()=>{let e=Ot.checked;try{await h("SET_SEARCH_MENU",{enabled:e}),f&&(f.searchMenu=e),p(e?"Right-click search turned on.":"Right-click search turned off.")}catch(t){p(y(t),!0)}});u("all-settings").addEventListener("click",()=>{_("preferences").catch(e=>p(y(e),!0))});u("quick-help").addEventListener("click",()=>{_("help").catch(e=>p(y(e),!0))});u("open-connection").addEventListener("click",()=>{_("settings").catch(e=>p(y(e),!0))});u("close-connection").addEventListener("click",()=>{S(T,T[0])});u("logout").addEventListener("click",async()=>{try{await h("DISCONNECT"),p("Logged out. Credentials removed from this extension.")}catch(e){p(y(e),!0)}});function qe(e,t,n,r=!1){u("login").hidden=e||r,u("logout").hidden=!e;let o=u("connection");o.dataset.loggedIn=String(e),Ge?.setTitle({title:`OQM: ${t}`}).catch(()=>{}),o.innerHTML=`<span class="state">${a(t)}</span>
    <span class="server"><span>${a(n.origin)}</span><span>database: ${a(n.database||"chosen each time")}</span></span>`}async function Jo(e,t,n){if(!t)return qe(!1,"Not logged in",e);qe(!1,"Checking login\u2026",e,!0);try{let r=await h("WHOAMI");n===q&&qe(!0,`Logged in as ${r}`,e)}catch(r){n===q&&qe(!1,`Not logged in (${y(r,"login failed")})`,e)}}async function Sr(){let e=R("database").value,t=u("default-block-field");if(t.hidden=!f?.hasCredentials||!e,t.hidden)return;let{blocks:n}=await h("STORAGE_BLOCKS",{database:e}).catch(()=>Et),r=f?.settings.purchaseBlock;R("defaultBlock").innerHTML='<option value="">Choose every time</option>'+n.map(o=>`<option value="${a(o.id)}" ${o.id===r?"selected":""}>${a(o.label)}</option>`).join("")}async function ei(){if(!f)return;let{settings:e}=f;R("origin").value=e.origin,R("remember").checked=f.remembered||!f.hasCredentials;let t=f.hasCredentials?await h("DATABASES").catch(()=>[]):[],n=t.some(r=>r.name===e.database)||!e.database?t:[{name:e.database,displayName:e.database},...t];R("database").innerHTML=ge(n,e.database,"No default"),await Sr()}R("database").addEventListener("change",()=>void Sr());var T=[...document.querySelectorAll('header [role="tab"]')],C=[...document.querySelectorAll('.subtabs [role="tab"]')];function S(e,t){for(let n of e){let r=n===t;n.setAttribute("aria-selected",String(r)),n.tabIndex=r||!t&&n===e[0]?0:-1,document.getElementById(n.getAttribute("aria-controls")).hidden=!r}e===T&&(Nt.hidden=!!t,Qe.hidden||mt(),Qe.hidden=!0),e===C&&(At=!1)}var At=!1;function ti(e){let[t,n]=C;t.setAttribute("aria-disabled",String(!e)),t.title=e?"":"No item could be read from this page. Use Search OQM instead.",!e&&t.getAttribute("aria-selected")==="true"?(S(C,n),At=!0):e&&At&&S(C,t)}for(let e of[T,C])e.forEach((t,n)=>{t.addEventListener("click",()=>{t.getAttribute("aria-disabled")!=="true"&&S(e,t)}),t.addEventListener("keydown",r=>{let o=r.key==="ArrowRight"?1:r.key==="ArrowLeft"?-1:0;if(!o)return;let s=e[(n+o+e.length)%e.length];s.click(),s.focus()})});async function ni(){S(T),await ei()}async function Ht(e){let t=y(e),n=e.field;if(p(t,!0),n==="origin"){await chrome.storage.session.set({settingsProblem:{message:t,field:n}}),await _("settings");return}n&&(Nt.hidden&&await ni(),Ne(n,t))}async function Pr(e,t){p("Log in on the sign-in window.");let{who:n,database:r}=await h("SIGN_IN",{settings:e,remember:t});S(T,T[0]),p(r?`Logged in as ${n}.`:`Logged in as ${n}. Choose a database for each page, or a default one in Connection Settings.`)}async function Lr(){if(!f)return;let e;try{e=On(R("origin"))}catch(n){Ne("origin",y(n)),p(y(n),!0);return}if(!await chrome.permissions.request({origins:[`${e}/*`]})){p(dt,!0);return}Ne(void 0,"");let t={...f.settings,origin:e,database:R("database").value,purchaseBlock:R("defaultBlock").value};return await h("SAVE_SETTINGS",{settings:t,remember:R("remember").checked}),f=await h("STATE"),p("Connection settings saved."),f.settings}wr.addEventListener("submit",async e=>{e.preventDefault();try{await Lr()}catch(t){await Ht(t)}});u("save-login").addEventListener("click",async e=>{let t=e.currentTarget;t.disabled=!0;try{let n=await Lr();n&&await Pr(n,R("remember").checked)}catch(n){await Ht(n)}finally{t.disabled=!1}});u("open-help").addEventListener("click",()=>{_("help").catch(e=>p(y(e),!0))});u("login").addEventListener("click",async e=>{let t=e.currentTarget;t.disabled=!0;try{if(!f)return p("The sidebar is still loading. Try again in a moment.",!0);let{settings:n}=f;if(!await chrome.permissions.request({origins:[`${n.origin}/*`]}))throw new Error(dt);await Pr(n,!0)}catch(n){await Ht(n)}finally{t.disabled=!1}});function Or(e,t=""){location.href=`mailto:${yn}?subject=${encodeURIComponent(e)}&body=${encodeURIComponent(t)}`}u("feedback").addEventListener("click",()=>{Or("OQM Browser Extension feedback")});u("close-sidebar").addEventListener("click",()=>{Ge?Ge.close():window.close()});function Ar(e,t=!1){S(T),Nt.hidden=!0,Qe.hidden=!1,Bn(yr,e,()=>S(T,T[0]),t)}u("teach").addEventListener("click",()=>{Ar(Ae(Mt)?.hostname)});yr.addEventListener("click",zn);u("request-integration").addEventListener("click",()=>{He&&Or(`OQM Browser Extension integration request: ${He}`,`Store: ${He}
Page: ${Mt??"(paste the page address here)"}

(What should the extension read from this page?)
`)});document.addEventListener("click",e=>{let t=e.target.closest("a.read-more"),n=t&&ue(t.parentElement?.textContent??"");n&&(e.preventDefault(),_(`help/${n}`).catch(r=>p(y(r),!0)))});ct($);ct(Ie);for(let e of[$,Ie])e.addEventListener("input",t=>{let n=t.target,r=n.form?.querySelector('[name="block"]');n.name==="quantity"&&r&&(r.required=Number(n.value)>0)});$.addEventListener("click",e=>{let t=We();if(!t||!e.target.closest("#find-existing"))return;let n=Le(t.title).slice(0,150);S(C,C[1]),$e.value=n,$e.focus(),Dt(n)});$.addEventListener("click",e=>{let t=e.target,n=t.closest("[data-open-item]");!n&&!t.closest("[data-cart-list]")||(je=n?.dataset.openItem,ke().then(()=>$.querySelector("h2")?.focus()))});$.addEventListener("click",er);$.addEventListener("change",e=>{let t=e.target,n=t.form;if(n?.id==="create-form"&&(t.name==="database"&&(zo(n,t.value),Ir(n,t.value),xr(n,t.value)),t.name==="storageType")){let r=t.value;t.title=De(r),n.querySelectorAll("[data-amount-only]").forEach(s=>s.hidden=r.startsWith("UNIQUE"));let o=n.querySelector('[name="quantity"]');o.max=r==="UNIQUE_SINGLE"?"1":"1000000",r==="UNIQUE_SINGLE"&&Number(o.value)>1&&(o.value="1")}});for(let e of[$,Ie])e.addEventListener("submit",ri);async function ri(e){e.preventDefault();let t=e.target,n=We();if(!n||be||!t.reportValidity())return;let r=q,o=document.activeElement;be=!0,St(!0);try{if(t.id==="create-form"||t.classList.contains("link-form")){let s=t.id==="create-form",d=s?v(t,"database"):t.dataset.database,i=s?{kind:"new",name:t.querySelector("#new-name").value,fields:Xn(t)}:{kind:"existing",itemId:t.dataset.item},c=gt(t),l=await h("CATALOG_SAVE",{target:_e(d),database:d,product:n,choice:i,stock:c,purchase:ft(t),saveImage:!s||t.querySelector('[name="saveImage"]').checked,confirmed:!0});if(r!==q)return;oe.delete(d),V.set(n.productId,await h("CATALOG_LOOKUP",{target:_e(d),database:d,product:n})),await ke(),s||(Ie.innerHTML="",S(C,C[0])),$.querySelector("h2")?.focus(),p(`Saved ${l.name}.${c.quantity?` Added ${c.quantity}.`:""}${l.imageError?` Image not saved: ${l.imageError}`:""}`,!!l.imageError)}else if(t.id==="stock-form"){let s=gt(t),d=t.dataset.database,i=await h("CATALOG_STOCK",{target:_e(d),database:d,product:n,itemId:t.dataset.item,stock:s,purchase:ft(t)});if(r!==q)return;oe.delete(d),await ke(),$.querySelector("h2")?.focus(),p(`Added ${s.quantity} to ${i.name}.`)}}catch(s){p(y(s),!0)}finally{be=!1,St(!1),o?.isConnected&&document.activeElement===document.body&&o.focus(),W()}}chrome.tabs.onActivated.addListener(W);chrome.tabs.onUpdated.addListener((e,t)=>{e===Rt&&t.status&&W()});chrome.storage.onChanged.addListener((e,t)=>{let n=e.catalogChanged?.newValue,r=e.state?.newValue;t==="session"&&n?.tabId===Rt&&W(),t==="session"&&Tr(e.menuSearch?.newValue),(e.credentials||e.savedCredential)&&W(),t==="local"&&r&&(te(r.settings)!==xt||r.settings.purchaseBlock!==vt)&&W(),t==="local"&&r&&(ie(r.purchases),vr(Ke))});Promise.all([chrome.windows.getCurrent(),chrome.tabs.getCurrent()]).then(([{id:e},t])=>{if(t)return;let n=()=>{let r=chrome.runtime.connect({name:`sidebar:${e}`});r.onMessage.addListener(o=>{o==="close"&&window.close()}),r.onDisconnect.addListener(n)};n()});Ut().catch(()=>{}).then(jn).then(e=>{e&&"message"in e?p(e.message):e&&Ar(e.host,!0)}).catch(e=>p(y(e),!0));chrome.storage.session.get("menuSearch").then(({menuSearch:e})=>Tr(e));})();
