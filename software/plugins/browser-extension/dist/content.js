"use strict";(()=>{var Ve=`// AliExpress. Search and cart pages use the custom reader in src/adapters/custom/aliexpress.ts,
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
`;var Ye=`// Amazon. Search, cart and order pages use the custom reader in src/adapters/custom/amazon.ts,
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
`;var Ze=`// eBay. Search, cart and order pages use the custom reader in src/adapters/custom/ebay.ts,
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
`;var Je=`// Home Depot. Item pages are checked by hand, order pages are not; the product-link fallbacks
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
`;var Xe=`// Lowe's. Item pages are checked by hand, order pages are not; the product-link fallbacks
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
`;var et=`// Target. Item pages are checked by hand, order pages are not; the product-link fallbacks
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
`;var tt=`// Temu. Item pages are checked by hand, order pages are not. Temu's class names are generated,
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
`;var rt=`// Walmart. Item pages are checked by hand, order pages are not; the product-link fallbacks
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
`;function p(e){if(!e)return"";let t=e.innerText;if(typeof t=="string")return t.replace(/\s+/g," ").trim();let r=e.ownerDocument.createTreeWalker(e,4),n=[],i;for(;i=r.nextNode();)n.push(i.nodeValue??"");return n.join(" ").replace(/\s+/g," ").trim()}function oe(e){if(!e)return"";let t=e.ownerDocument.createTreeWalker(e,4),r="",n;for(;n=t.nextNode();){let i=(n.nodeValue??"").replace(/\s+/g," "),o=n.parentElement?.closest("sup");o&&e.contains(o)&&/^\s*\d{2}\s*$/.test(i)&&/\d\s*$/.test(r)?r=`${r.trimEnd()}.${i.trim()}`:r+=i}return r.replace(/([$€£¥])\s+(?=\d)/g,"$1").replace(/(\d)\s*\.\s*(\d)/g,"$1.$2").trim()}function T(e,t){try{let r=new URL(e??"");if(r.protocol==="https:"&&t.isImageHost(r.hostname))return r.href}catch{}}function C(e){let t=typeof e=="number"?String(e):e;if(typeof t!="string"||!/^(\d{8}|\d{12,14})$/.test(t)||!/[1-9]/.test(t))return;let r=t.padStart(14,"0");return[...r].reduce((i,o,s)=>i+Number(o)*(s%2?1:3),0)%10===0?r:void 0}function nt(e){let t=new Set(e.map(C).filter(Boolean));return t.size===1?[...t][0]:void 0}function it(e,t=[]){if(!e||typeof e!="object")return t;for(let[r,n]of Object.entries(e))/^gtin(8|12|13|14)?$/i.test(r)?t.push(n):it(n,t);return t}function ot(e){let t=[];for(let n of e.querySelectorAll('script[type="application/ld+json"]'))try{it(JSON.parse(n.textContent??""),t)}catch{}for(let n of e.querySelectorAll('[itemprop^="gtin"]'))t.push(n.getAttribute("content")??p(n));if(t.some(C))return nt(t);let r=/\b(?:UPC|EAN|GTIN)(?:-?(?:A|8|12|13|14))?\b\D{0,8}(\d{8,14})\b/gi;return nt([...p(e.body).matchAll(r)].map(n=>n[1]))}function st(e,t){try{let r=typeof e=="string"?new URL(e):e,n=Array.isArray(t)?t.includes(r.hostname):t.test(r.hostname);return r.protocol==="https:"&&n&&!r.username&&!r.password?r:null}catch{return null}}var w=(e,t,r,n={})=>({source:e.id,marketplace:e.marketplace,productId:t,title:r.slice(0,500),quantity:null,...n,url:e.productUrl(t,n.url)});function G([e,t],r,n){let i=s=>p(s).match(/(?:Qty|Quantity)\s*:?\s*\d/gi)?.length??0,o=t;for(let s=t.parentElement;s&&s!==r;s=s.parentElement){let a=s;if(n.some(([c,l])=>c!==e&&a.contains(l))||i(o)&&i(a)>i(o))break;o=s}return o}function N(e,t,r=""){let o=([...e.querySelectorAll(t)].find(a=>a.tagName==="INPUT"||a.tagName==="SELECT")?.value||e.getAttribute("data-quantity")||(r?p(e.querySelector(r)):"")).match(/^(?:Qty(?:uantity)?\s*:?\s*)?(\d+)$/i)??p(e).match(/(?:Qty|Quantity)\s*:?\s*(\d+)\b/i),s=o?Number(o[1]):NaN;return Number.isSafeInteger(s)&&s>0&&s<=1e6?s:null}var Y=e=>t=>new RegExp(`^\\d{${e}}$`).test(t)&&!!C(t);function at(e){return/^\d{9}[\dX]$/.test(e)?[...e].reduce((r,n,i)=>r+(n==="X"?10:Number(n))*(10-i),0)%11===0:!1}var Ie=[{id:"upc",name:"UPC",identifier:"UPC_A",test:Y(12)},{id:"ean13",name:"EAN",identifier:"EAN_13",test:e=>Y(13)(e)&&!/^97[89]/.test(e)},{id:"ean8",name:"EAN-8",identifier:"EAN_8",test:Y(8)},{id:"gtin14",name:"GTIN",identifier:"GTIN_14",test:Y(14)},{id:"isbn13",name:"ISBN",identifier:"ISBN_13",test:e=>Y(13)(e)&&/^97[89]/.test(e)},{id:"isbn10",name:"ISBN-10",identifier:"ISBN_10",test:at},{id:"asin",name:"ASIN",hosts:["amazon.com"],test:e=>/^B0[A-Z0-9]{8}$/.test(e)||at(e)},{id:"homedepot",name:"Internet #",hosts:["homedepot.com"],test:e=>/^\d{9}$/.test(e)},{id:"bestbuy",name:"SKU",hosts:["bestbuy.com"],test:e=>/^\d{7}$/.test(e)},{id:"newegg",name:"item #",hosts:["newegg.com"],test:e=>/^N82E\d{11}$/.test(e)||/^9SI[A-Z0-9]{10,13}$/.test(e)}];var se=e=>Ie.find(t=>t.id===e);function ct(e){let t=e.match(/[A-Za-z0-9][A-Za-z0-9_-]*/g)??[],r=(e.match(/\d[\d -]{6,}\d/g)??[]).map(i=>i.replace(/[ -]/g,"")).filter(i=>/^\d{8,14}$/.test(i)),n=i=>(/\d/.test(i)?1e3:0)+i.length;return[...new Set([...r,...t])].sort((i,o)=>n(o)-n(i))}var Se=e=>/^\(*\.?\//.test(e.trim());function z(e,t){try{if(!Se(t))return[...e.querySelectorAll(t)];let r=e.ownerDocument??e,n=e===r?t.trim():t.trim().replace(/^(\(*)\/\//,"$1.//"),i=r.evaluate(n,e,null,7,null),o=[];for(let s=0;s<i.snapshotLength;s++){let a=i.snapshotItem(s);a?.nodeType===1&&o.push(a)}return o}catch{return[]}}function E(e,t){for(let r of typeof t=="string"?[t]:t??[]){let n=z(e,r)[0];if(n)return n}return null}var j=(e,t)=>[...new Set((t??[]).flatMap(r=>z(e,r)))];var Yr=1e5;function Zr(e){let t="";for(let r=0;r<e.length;r++){let n=e[r];if(n==='"'){let i=gt(e,r);t+=e.slice(r,i),r=i-1}else if(n==="/"&&e[r+1]==="/"){for(;r<e.length&&e[r]!==`
`;)t+=" ",r++;t+=e[r]??""}else if(n==="/"&&e[r+1]==="*"){let i=e.indexOf("*/",r+2);if(i<0)throw new Error(`A /* comment is never closed (line ${dt(e,r)}).`);t+=e.slice(r,i+2).replace(/[^\n]/g," "),r=i+1}else t+=n}try{return JSON.parse(Jr(t))}catch(r){let n=String(r.message).match(/position (\d+)/)?.[1],i=n?` (line ${dt(t,Number(n))})`:"";throw new Error(`This is not valid JSON${i}. Check for a missing comma or quote.`)}}function gt(e,t){for(let r=t+1;r<e.length;r++)if(e[r]==="\\")r++;else if(e[r]==='"')return r+1;return e.length}var dt=(e,t)=>e.slice(0,t).split(`
`).length;function Jr(e){let t="";for(let r=0;r<e.length;r++)if(e[r]==='"'){let n=gt(e,r);t+=e.slice(r,n),r=n-1}else e[r]===","&&/^\s*[}\]]/.test(e.slice(r+1,r+200))?t+=" ":t+=e[r];return t}function ae(e,t=!1){if(typeof e!="string"||!e.trim())throw new Error("The store file is empty.");if(e.length>Yr)throw new Error("The store file is too large.");let r=Zr(e),n=W(r,"The store file");if(!t){for(let a of["id","marketplace","reader"])if(a in n)throw new Error(`"${a}" can only be used by built-in stores. Remove it.`)}let i=W(n.productId,"productId"),o=b(i.onPage,"productId.onPage"),s={id:y(n.id,a=>ft(a,"id",/^[a-z0-9]+$/)),marketplace:y(n.marketplace,a=>x(a,"marketplace")),reader:y(n.reader,a=>x(a,"reader")),name:x(n.name,"name"),hosts:O(n.hosts,"hosts",pt),imageHosts:y(n.imageHosts,a=>O(a,"imageHosts",pt)),productId:{label:y(i.label,a=>x(a,"productId.label")),type:y(i.type,a=>{let c=x(a,"productId.type");if(!se(c))throw new Error(`productId.type must be one of: ${Ie.map(l=>`"${l.id}"`).join(", ")}.`);return c}),pattern:y(i.pattern,a=>$(a,"productId.pattern")),example:y(i.example,a=>x(a,"productId.example")),fromUrl:o&&i.fromUrl===void 0?[]:O(i.fromUrl,"productId.fromUrl",ut),onPage:o,pages:o?O(i.pages,"productId.pages",$):void 0,link:y(i.link,a=>mt(a,"productId.link")),selected:y(i.selected,a=>Pe(a,"productId.selected")),inPageLinks:y(i.inPageLinks,a=>lt(a,"productId.inPageLinks")),listParam:y(i.listParam,a=>x(a,"productId.listParam"))}};if(n.itemPage!==void 0){let a=W(n.itemPage,"itemPage");s.itemPage={title:b(a.title,"itemPage.title"),price:b(a.price,"itemPage.price"),image:b(a.image,"itemPage.image"),variant:b(a.variant,"itemPage.variant"),overlay:y(a.overlay,c=>Pe(c,"itemPage.overlay")),titleInScript:y(a.titleInScript,c=>$(c,"itemPage.titleInScript")),titleInDocument:y(a.titleInDocument,c=>lt(c,"itemPage.titleInDocument")),junk:y(a.junk,c=>O(c,"itemPage.junk",$))}}if(n.listings!==void 0){let a=W(n.listings,"listings");s.listings={rows:b(a.rows,"listings.rows"),title:b(a.title,"listings.title"),exclude:b(a.exclude,"listings.exclude")}}if(n.orders!==void 0){let a=W(n.orders,"orders"),c=l=>y(a[l],d=>O(d,`orders.${l}`,ut));s.orders={idPattern:$(a.idPattern,"orders.idPattern"),example:x(a.example,"orders.example"),link:y(a.link,l=>mt(l,"orders.link")),cart:c("cart"),detail:c("detail"),idInUrl:c("idInUrl"),idInText:y(a.idInText,l=>$(l,"orders.idInText")),scope:b(a.scope,"orders.scope"),cartScope:b(a.cartScope,"orders.cartScope"),rows:b(a.rows,"orders.rows"),title:b(a.title,"orders.title"),price:b(a.price,"orders.price"),quantity:b(a.quantity,"orders.quantity"),image:b(a.image,"orders.image"),variant:b(a.variant,"orders.variant"),exclude:b(a.exclude,"orders.exclude")}}return s}function W(e,t){if(!e||typeof e!="object"||Array.isArray(e))throw new Error(`${t} must be an object: { ... }.`);return e}var y=(e,t)=>e==null?void 0:t(e);function x(e,t){if(typeof e!="string"||!e.trim()||e.length>2e3)throw new Error(`${t} must be some text in quotes.`);return e.trim()}function lt(e,t){if(typeof e!="boolean")throw new Error(`${t} must be true or false.`);return e}function ft(e,t,r){let n=x(e,t);if(!r.test(n))throw new Error(`${t} has the wrong format.`);return n}function O(e,t,r){let n=Array.isArray(e)?e:[e];if(!n.length||n.length>50)throw new Error(`${t} needs at least one entry.`);return n.map((i,o)=>r(i,`${t}[${o}]`))}function $(e,t){let r=x(e,t);try{new RegExp(r)}catch{throw new Error(`${t} is not a valid pattern: ${r}`)}return r}function Pe(e,t){let r=x(e,t);if(typeof document<"u")try{Se(r)?document.evaluate(r,document,null,7,null):document.createDocumentFragment().querySelector(r)}catch{throw new Error(`${t} is not a valid XPath or CSS selector: ${r}`)}return r}var b=(e,t)=>y(e,r=>O(r,t,Pe));function ut(e,t){if(typeof e=="string")return $(e,t);let r=W(e,t);return{param:ft(r.param,`${t}.param`,/^[\w.-]+$/),path:y(r.path,n=>$(n,`${t}.path`))}}function pt(e,t){let r=x(e,t).toLowerCase();if(!/^(?:\*\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(r))throw new Error(`${t} must be a website such as www.example.com.`);return r}function mt(e,t){let r=x(e,t);if(!r.startsWith("https://"))throw new Error(`${t} must start with https://.`);return r}var ce=[Ye,Ze,Je,Xe,Ve,rt,et,tt].map(e=>ae(e,!0));var Xr=/(^|\.)aliexpress\.(com|us)$/,en=e=>st(e,Xr),Pt=/^\d{6,20}$/,tn=[/\/(?:item|i)\/(?:[^/]+\/)?(\d{6,20})(?:\.html?)?\/?$/i,/\/store\/product\/[^/]*\/\d+_(\d{6,20})\.html?$/i],rn=['a[href*="item/" i]','a[href*="/i/" i]','a[href*="/store/product/" i]','a[href*="productid" i]','a[href*="itemid" i]'].join(", ");function _(e){return typeof e=="string"?e.replace(/\s+/g," ").trim():""}function ht(e){return _(e.replace(/\s*[-|–—]\s*AliExpress(?:\.\w+)?(?:\s+\d+)?\s*$/i,""))}function xt(e,t){if(typeof e!="string"||!e)return null;try{return en(new URL(e,t))}catch{return null}}function xe(e){for(let r of tn){let n=e.pathname.match(r)?.[1];if(n)return n}let t=e.searchParams.get("productId")??e.searchParams.get("itemId");return t&&Pt.test(t)?t:null}function le(e,t){let r=xt(e,t);return r&&xe(r)}var q=(e,t)=>e.querySelector(`meta[property="${t}"], meta[name="${t}"]`)?.getAttribute("content");function Et(e){return(e.searchParams.get("productIds")??"").split(/[,\s]+/).filter(t=>Pt.test(t))}function nn(e){let t=e.querySelector('[class*="title" i], h1, h2, h3'),r=_(e.textContent);return[e.getAttribute("title"),t?.textContent,e.querySelector("img[alt]")?.getAttribute("alt"),r.length<=200?r:""].map(_).find(n=>new RegExp("\\p{L}{3,}","u").test(n))??""}function on(e,t){let r=xt(e,t);if(!r)return[];let n=xe(r);return n?[n]:Et(r)}var yt=20,wt='input[type="text"], input[type="number"], input:not([type])';function sn(e){for(let t=e;t&&t!==t.ownerDocument.body;t=t.parentElement)if(t.querySelector(wt))return N(t,wt);return null}function an(e,t,r){for(let n of e.querySelectorAll('script[type="application/ld+json"]'))try{let i=JSON.parse(n.textContent??""),o=Array.isArray(i)?i:i?.["@graph"]??[i];for(let s of o){if(s?.["@type"]!=="Product"||!_(s.name))continue;let a=le(s.url,r)??s.sku??s.productID;if(!a||String(a)===t)return _(s.name)}}catch{}return""}function cn(e,t){for(let r of e.querySelectorAll("script:not([src])")){let n=r.textContent??"";if(!n.includes(t))continue;let i=n.match(/"subject"\s*:\s*("(?:[^"\\]|\\.)*")/)?.[1];if(i)try{return _(JSON.parse(i))}catch{}}return""}var de,bt="",It="";function kt(){if(de===void 0)try{de=globalThis.localStorage?.getItem("oqmDebug")==="1"}catch{de=!1}return de}function ue(e,...t){!kt()||e===bt||(bt=e,console.log(...t))}var At={browse(e,t,r){kt()&&r.href!==It&&(It=r.href,console.log("[OQM] AliExpress detected:",r.href));let n=Et(r),i=xe(r)??(n.length?null:le(t.querySelector('link[rel="canonical"]')?.getAttribute("href"),r)??le(q(t,"og:url"),r));if(!i)return St(e,t,r,n);let o=t.querySelector('h1[data-pl="product-title"]')??t.querySelector("h1"),s=le(q(t,"og:url"),r),a=_(o?.textContent)||(!s||s===i?ht(q(t,"og:title")??""):"")||an(t,i,r)||cn(t,i)||ht(t.title);if(!a||/^aliexpress(?:\.\w+)?$/i.test(a))return ue(`no-title ${i}`,"[OQM] AliExpress product ID found, title not rendered yet:",i),[];let c=q(t,"product:price:amount")??q(t,"og:price:amount"),l=q(t,"product:price:currency")??q(t,"og:price:currency"),d=w(e,i,a,{priceText:c?_(`${c} ${l??""}`).slice(0,80):void 0});return ue(`product ${JSON.stringify(d)}`,"[OQM] AliExpress product:",d),[{product:d}]},capture(e,t,r){if(!/\/shoppingcart\//i.test(r.pathname))return null;let n=St(e,t,r,[]).map(({card:i,product:o})=>({...o,quantity:i?sn(i):null}));return{source:e.id,kind:"cart",sourceUrl:r.href,products:n,warnings:[]}}};function St(e,t,r,n){let i=new Map,o=new Set(n),s=0;for(let l of t.querySelectorAll(rn)){for(let d of on(l.getAttribute("href"),r)){if(i.get(d)?.title)continue;let u=nn(l);i.set(d,{title:u,card:l.parentElement??l}),u&&(s++,o.delete(d))}if(s>=yt&&!o.size)break}let a=[...new Set([...n,...[...i].filter(([,l])=>l.title).map(([l])=>l),...i.keys()])],c=[];for(let l of a){let d=i.get(l),u=d?.title||`AliExpress product ${l}`;if(c.push({card:d?.card,product:w(e,l,u)}),c.length===yt)break}return c.length?ue(`list ${JSON.stringify(c.map(l=>[l.product.productId,l.product.title]))}`,`[OQM] AliExpress products on this page (${c.length}):`,c.map(l=>l.product)):ue(`no-id ${r.href}`,"[OQM] AliExpress detected, no product ID found:",r.href),c}var Tt=/(?<!\d)\d{3}-\d{7}-\d{7}(?!\d)/g,Rt='[id*="recommend"], [class*="recommend"], .a-carousel, [id*="sponsored"], #rhf',Ee=e=>typeof e=="string"&&/^[A-Z0-9]{10}$/.test(e);function ke(e,t){try{let r=new URL(t);return e.matches(r)?r.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i)?.[1].toUpperCase()??null:null}catch{return null}}var dn=e=>N(e,'select[name="quantity"], input[name="quantity"], [data-a-selector="quantity"] input','[data-testid="item-quantity"], .item-view-qty, .a-dropdown-prompt'),Lt={browse(e,t,r){let n=t.querySelector("#productTitle"),i=ke(e,r.href);if(n&&i){let a=t.querySelector('#ASIN, input[name="ASIN"]')?.value||i,c=p(n);return!Ee(a)||!c?[]:[{product:w(e,a,c,{variant:p(t.querySelector("#variation_size_name .selection, #variation_color_name .selection"))||void 0})}]}let o=[],s=new Set;for(let a of t.querySelectorAll('[data-component-type="s-search-result"][data-asin], #sc-active-cart .sc-list-item[data-asin]')){let c=a.getAttribute("data-asin")??"";if(!Ee(c)||s.has(c)||a.getAttribute("data-removed")==="true"||a.getAttribute("data-itemtype")==="saved")continue;let l=a.querySelector("h2, .sc-product-title"),d=p(l);if(d&&(s.add(c),o.push({product:w(e,c,d)}),o.length===20))break}return o},capture(e,t,r){let n=/^\/(?:gp\/)?cart(?:\/|$)/.test(r.pathname),i=/\/(?:gp\/your-account\/order-details|your-orders\/order-details)/i.test(r.pathname);if(!n&&!i)return null;let o=t.querySelector(n?"#sc-active-cart":"#orderDetails, #order-details, #order-details-content, #yourOrders")??t.querySelector("main")??t.body,s=p(o),a=[...new Set([...s.match(Tt)??[],...(r.searchParams.get("orderID")??r.searchParams.get("orderId")??"").match(Tt)??[]])],c=[];!n&&o===t.body&&c.push("No isolated order container was found. Verify that all extracted lines belong to this purchase."),!n&&a.length!==1&&c.push(a.length>1?"Multiple order IDs found. Review and import each order separately.":"Order ID is missing. Enter it from the order.");let l;if(n)l=[...o.querySelectorAll(".sc-list-item[data-asin]")].filter(u=>u.getAttribute("data-removed")!=="true"&&u.getAttribute("data-itemtype")!=="saved");else if(l=[...o.querySelectorAll('[data-testid="order-item"], .yohtmlc-item, .order-item, .shipment-item, .item-box')],!l.length){let u=[...o.querySelectorAll('a[href*="/dp/"], a[href*="/gp/product/"]')].filter(m=>!m.closest(Rt)).map(m=>[ke(e,new URL(m.getAttribute("href"),r).href),m]).filter(m=>!!m[0]);l=[...new Set(u.map(m=>G(m,o,u)))]}let d=[];for(let u of l){if(u.closest(Rt))continue;let m=[...u.querySelectorAll('a[href*="/dp/"], a[href*="/gp/product/"]')],h=m.find(v=>p(v).length>5)??m[0],f=u.getAttribute("data-asin")?.toUpperCase()||h&&ke(e,new URL(h.getAttribute("href"),r).href);if(!Ee(f))continue;let g=u.querySelector("img"),I=p(u.querySelector('.sc-product-title, [data-testid="product-title"], .yohtmlc-product-title'))||p(h??null)||g?.alt||"";if(!I.trim())continue;let P=w(e,f,I,{quantity:dn(u),priceText:p(u.querySelector('.sc-product-price, .a-price, [data-testid="item-price"], .item-view-price'))||void 0,variant:p(u.querySelector('.sc-product-variation, [data-testid="item-variant"], .item-view-variation'))||void 0,imageUrl:T(g?.getAttribute("src")??void 0,e)});if(d.some(v=>v.productId===f)){c.push(`Repeated rows for ${f}; verify its total quantity.`);continue}d.push(P)}return d.some(u=>u.quantity===null)&&c.push("Some quantities were not explicit on the page. Please confirm them."),!d.length&&!n&&c.push("No products could be read. Add the order with Add Receipt by Hand."),{source:e.id,kind:n?"cart":"order-detail",orderId:a.length===1?a[0]:void 0,sourceUrl:r.href,products:d,warnings:[...new Set(c)]}}};var Ut=/(?<![\d-])\d{2}-\d{5}-\d{5}(?![\d-])/g,ln=/^\/itm\/(?:[^/]+\/)?(\d{9,15})(?:\/|$)/,un='[id*="recommend"], [class*="recommend"], [id*="sponsored"], [class*="sponsored"], [class*="carousel"], [class*="merch"], [data-testid*="recommend"]',Nt='a[href*="/itm/"]';function Z(e){return e.replace(/^New Listing\s*/i,"").replace(/\s*Opens in a new window or tab\.?$/i,"").trim().slice(0,500)}var pn=e=>N(e,'select[name*="quantity" i], input[name*="quantity" i], select[aria-label*="quantity" i], input[aria-label*="quantity" i]');function vt(e,t,r){return[...t.querySelectorAll(Nt)].filter(n=>!n.closest(un)).map(n=>[e.idIn(n.getAttribute("href"),r)??"",n]).filter(n=>!!n[0])}var $t={browse(e,t,r){let n=r.pathname.match(ln)?.[1],i=t.querySelector('h1.x-item-title__mainTitle, [data-testid="x-item-title"] h1');if(n&&i){if(!Z(p(i)))return[];let a=[...t.querySelectorAll("select.x-msku__select-box")].map(c=>p(c.selectedOptions[0]??null)).filter(c=>c&&!/^-?\s*select/i.test(c)).join(" \xB7 ");return[{product:w(e,n,Z(p(i)),{variant:a||void 0})}]}let o=[],s=new Set;if(r.hostname==="cart.ebay.com"){for(let[a,c]of vt(e,t.body,r)){let l=Z(p(c));if(!(!e.productIdPattern.test(a)||s.has(a)||l.length<=5)&&(s.add(a),o.push({product:w(e,a,l)}),o.length===20))break}return o}for(let a of t.querySelectorAll("li.s-card, li.s-item, li[data-listingid]")){let c=a.querySelector(Nt),l=a.getAttribute("data-listingid")??(c&&e.idIn(c.getAttribute("href"),r)),d=a.querySelector('.s-card__title, .s-item__title, [role="heading"]'),u=Z(p(d));if(!(!l||!e.productIdPattern.test(l)||s.has(l)||!u||/^Shop on eBay$/i.test(u))&&(s.add(l),o.push({product:w(e,l,u)}),o.length===20))break}return o},capture(e,t,r){let n=r.hostname==="cart.ebay.com",i=r.hostname==="order.ebay.com"&&/^\/ord\/show/i.test(r.pathname)||/\/vod\/FetchOrderDetails/i.test(r.pathname);if(!n&&!i)return null;let o=t.querySelector('main, #mainContent, [role="main"]')??t.body,s=p(o),a=[...new Set([...s.match(Ut)??[],...(r.searchParams.get("orderId")??"").match(Ut)??[]])],c=[];!n&&o===t.body&&c.push("No isolated order container was found. Verify that all extracted lines belong to this purchase."),!n&&a.length!==1&&c.push(a.length>1?"Multiple order numbers found (eBay splits orders by seller). Review and import each order separately.":"Order number is missing. Enter it from the eBay order details page.");let l=[],d=new Map,u=vt(e,o,r);for(let[m,h]of u){if(!e.productIdPattern.test(m))continue;let f=G([m,h],o,u),g=d.get(m);if(g&&!g.contains(f)&&!f.contains(g)){c.push(`Repeated rows for item ${m}; verify its total quantity.`);continue}if(g)continue;d.set(m,f);let I=u.filter(([,A])=>f.contains(A)).map(([,A])=>A),P=f.querySelector("img"),v=Z(I.map(A=>p(A)).find(A=>A.length>5)||P?.alt||"");v&&l.push(w(e,m,v,{quantity:pn(f),priceText:p(f.querySelector('[class*="price" i], [data-test-id*="price" i]')).slice(0,80)||void 0,imageUrl:T(P?.getAttribute("src")??void 0,e)}))}return l.some(m=>m.quantity===null)&&c.push("Some quantities were not explicit on the page. Please confirm them."),!l.length&&!n&&c.push("No products could be read. Add the order with Add Receipt by Hand."),{source:e.id,kind:n?"cart":"order-detail",orderId:a.length===1?a[0]:void 0,sourceUrl:r.href,products:l,warnings:[...new Set(c)]}}};var _t=[{host:"uline.com",id:[/\/Product\/Detail\/([^/]+)/i],title:["h1"]}];function R(e,t){for(let r of e?.id??[])if(r instanceof RegExp){let n=t.pathname.match(r)?.[1];if(n)return n}else if(!r.path||r.path.test(t.pathname)){let n=t.searchParams.get(r.param);if(n)return n}return null}var Ae="web_",Te="named_",me=/^[A-Za-z0-9_-]{1,40}$/,mn=/^(?:localhost|[\d.]+|\[.*\])$|\.(?:local|internal|lan|home|localhost)$/i,gn=/(^|\.)(?:cdn\.shopify\.com|bigcommerce\.com|scene7\.com|cloudinary\.com|imgix\.net)$/,Dt=e=>e.split(".").slice(-2).join("."),Le=e=>`${Ae}${e.replaceAll(".","_")}`,Ue=e=>mn.test(e)||!e.includes("."),Re=class{constructor(t){this.host=t;this.id=Le(t),this.marketplace=t,this.name=t,this.matchPatterns=[`https://${t}/*`,`https://www.${t}/*`]}id;marketplace;name;productIdLabel="product ID";productIdPattern=/^[A-Za-z0-9_-]{1,80}$/;orderIdPattern=me;examples={productId:"SKU-123",orderId:"1234567"};matchPatterns;imagePatterns=[];matches(t){return t.protocol==="https:"&&!t.username&&!t.password&&t.hostname.replace(/^www\./,"")===this.host}productUrl(t,r){try{let n=new URL(r??"");if(this.matches(n))return n.origin+n.pathname}catch{}return`https://${this.host}/`}orderUrl(){return`https://${this.host}/`}isImageHost(t){return Dt(t)===Dt(this.host)||gn.test(t)}},pe=class{constructor(t){this.name=t;this.id=`${Te}${encodeURIComponent(t)}`,this.marketplace=t}id;marketplace;productIdLabel="product ID";productIdPattern=/^[A-Za-z0-9_-]{1,80}$/;orderIdPattern=me;examples={productId:"SKU-123",orderId:"1234567"};matchPatterns=[];imagePatterns=[];matches(){return!1}productUrl(t,r){try{let n=new URL(r??"");if(K(n))return n.href}catch{}return""}orderUrl(){return""}isImageHost(){return!1}};function K(e){if(!(!e||e.protocol!=="https:"||e.username||e.password)&&!Ue(e.hostname))return new Re(e.hostname.replace(/^www\./,""))}function Ct(e){if(e.startsWith(Te))try{return new pe(decodeURIComponent(e.slice(Te.length)))}catch{return}if(e.startsWith(Ae))return ve(e.slice(Ae.length).replaceAll("_","."))}function ve(e){try{return K(new URL(`https://${e}/`))}catch{return}}var Ot="[A-Za-z0-9_-]{1,80}",qt=e=>new RegExp(`^(?:${e})$`),Ne=e=>typeof e=="string"?new RegExp(e,"i"):{param:e.param,path:e.path?new RegExp(e.path,"i"):void 0},F=class{constructor(t){this.file=t;this.builtIn=!!t.id,this.home=t.hosts[0].replace(/^\*\./,"").replace(/^www\./,""),this.id=t.id??Le(this.home),this.marketplace=t.marketplace??this.home,this.name=t.name,this.productIdType=se(t.productId.type),this.productIdLabel=t.productId.label??this.productIdType?.name??"product ID";let r=t.productId.pattern??Ot,n=this.builtIn?qt(r):new RegExp(`^(?=(?:${r})$)${Ot}$`),i=this.productIdType;this.productIdPattern={test:s=>n.test(s)&&(!i||i.test(s))},this.orderIdPattern=t.orders?qt(t.orders.idPattern):me,this.examples={productId:t.productId.example??"SKU-123",orderId:t.orders?.example??""},this.matchPatterns=[...new Set(t.hosts.map(s=>`https://${s}/*`))],this.imagePatterns=(t.imageHosts??[]).map(s=>`https://*.${s.replace(/^\*\./,"")}/*`);let o=t.itemPage??{};this.profile={store:this.id,id:t.productId.fromUrl.map(Ne),idOnPage:t.productId.onPage,idPages:t.productId.pages?.map(s=>new RegExp(s)),selectedId:t.productId.selected,idInPageLinks:t.productId.inPageLinks,listParam:t.productId.listParam,title:o.title,price:o.price,image:o.image,variant:o.variant,overlay:o.overlay,titleInScript:o.titleInScript?new RegExp(o.titleInScript):void 0,titleInDocument:o.titleInDocument,junk:o.junk?.map(s=>new RegExp(s,"i"))}}id;marketplace;name;productIdLabel;productIdPattern;productIdType;orderIdPattern;examples;matchPatterns;imagePatterns;profile;builtIn;home;matches(t){return t.protocol==="https:"&&!t.username&&!t.password&&this.ownsHost(t.hostname)}ownsHost(t){return this.file.hosts.some(r=>r.startsWith("*.")?t===r.slice(2)||t.endsWith(r.slice(1)):t===r)}productUrl(t,r){let n=this.file.productId.link;if(n)return n.replaceAll("{id}",encodeURIComponent(t));try{let i=new URL(r??"");if(this.matches(i))return i.origin+i.pathname}catch{}return`https://${this.home}/`}orderUrl(t){let r=this.file.orders?.link;return r?r.replaceAll("{id}",encodeURIComponent(t)):`https://${this.home}/`}isImageHost(t){return(this.file.imageHosts??[]).some(n=>{let i=n.replace(/^\*\./,"");return t===i||t.endsWith(`.${i}`)})||!this.builtIn&&!!ve(this.home)?.isImageHost(t)}};var fn=['[id*="recommend"]','[class*="recommend"]','[data-testid*="recommend"]','[data-test*="recommend"]','[data-selector*="recommend"]','[id*="sponsored"]','[class*="sponsored"]','[class*="carousel" i]','[class*="similar" i]','[class*="related" i]','[class*="upsell" i]','[class*="cross-sell" i]','[class*="crosssell" i]','[class*="saved-for-later" i]','[class*="save-for-later" i]','[class*="saveforlater" i]','[id*="saved-for-later" i]','[id*="save-for-later" i]','[aria-label*="recommend" i]','[aria-label*="also bought" i]','[aria-label*="also viewed" i]','[aria-label*="you may also" i]'].join(", "),hn='[itemprop="price"], [data-testid*="price"], [class*="price" i]',yn='input[name="quantity"], select[name="quantity"], input[aria-label*="quantity" i]',wn='[data-testid*="quantity"]',bn=20;function In(e,t){return typeof e=="string"?new RegExp(e,"i").test(t.pathname):(!e.path||new RegExp(e.path,"i").test(t.pathname))&&t.searchParams.has(e.param)}var Sn=e=>e?.getAttribute("src")||e?.getAttribute("data-src")||e?.getAttribute("content")||void 0,ge=class extends F{constructor(r,n){super(r);this.custom=n}idIn(r,n){if(!r)return null;try{let i=new URL(r,n),o=this.matches(i)?R(this.profile,i):null;return o&&this.productIdPattern.test(o)?o:null}catch{return null}}isProductPage(r){return!!this.idIn(r.href,r)||this.matches(r)&&!!this.profile.idPages?.some(n=>n.test(r.pathname))}productLinks(r,n){return(r.matches("a[href]")?[r]:[...r.querySelectorAll("a[href]")]).map(o=>[this.idIn(o.getAttribute("href"),n),o]).filter(o=>!!o[0])}excluder(r,n){let i=r.querySelector("main")??r.body,o=j(r,[fn,...n??[]]).filter(s=>!s.contains(i));return s=>o.some(a=>a.contains(s))}browse(r,n){if(!this.matches(n))return[];if(this.custom)return this.custom.browse(this,r,n);let i=this.idIn(n.href,n);if(i){let d=E(r,[...this.profile.title??[],"h1"]);return!d||!p(d)?[]:[{product:w(this,i,p(d))}]}let o=this.file.listings??{},s=this.excluder(r,o.exclude),a=o.rows?j(r,o.rows):this.productLinks(r.body,n).map(([,d])=>d),c=[],l=new Set;for(let d of a){if(s(d))continue;let[u,m]=this.productLinks(d,n)[0]??[];if(!u||l.has(u))continue;let h=E(d,o.title)??m,f=p(h)||h.getAttribute("aria-label")||d.querySelector("img")?.getAttribute("alt")||"";if(f.trim()&&(l.add(u),c.push({product:w(this,u,f)}),c.length===bn))break}return c}capture(r,n){if(!this.matches(n))return null;let i=this.file.orders,o=this.custom?.capture(this,r,n)??null;if(o||!i||this.custom&&!i.detail)return o;let s=g=>(g??[]).some(I=>In(I,n)),a=s(i.cart);if(!a&&!s(i.detail))return null;let c=E(r,a?i.cartScope:i.scope)??r.querySelector("main")??r.body,l=p(c),d=this.orderIds(l,n),u=[];!a&&c===r.body&&u.push("No isolated order container was found. Verify that all extracted lines belong to this purchase."),!a&&d.length!==1&&u.push(d.length>1?"Multiple order IDs found. Review and import each order separately.":"Order ID is missing. Enter it from the order.");let m=this.excluder(r,i.exclude),h=j(c,i.rows);if(!h.length){let g=this.productLinks(c,n).filter(([,I])=>!m(I));h=[...new Set(g.map(I=>G(I,c,g)))]}let f=[];for(let g of h){if(m(g))continue;let I=this.productLinks(g,n),[P,v]=I.find(([,be])=>p(be).length>5)??I[0]??[];if(!P)continue;let A=E(g,i.image)??g.querySelector("img"),Qe=p(E(g,i.title))||p(v)||A?.getAttribute("alt")||"";if(Qe.trim()){if(f.some(be=>be.productId===P)){u.push(`Repeated rows for ${P}; verify its total quantity.`);continue}f.push(w(this,P,Qe,{quantity:this.quantity(g),priceText:oe(E(g,i.price??hn))||void 0,variant:p(E(g,i.variant))||void 0,imageUrl:T(Sn(A),this)}))}}return f.some(g=>g.quantity===null)&&u.push("Some quantities were not explicit on the page. Please confirm them."),!f.length&&!a&&u.push("No products could be read. Add the order with Add Receipt by Hand."),{source:this.id,kind:a?"cart":"order-detail",orderId:d.length===1?d[0]:void 0,sourceUrl:n.href,products:f,warnings:[...new Set(u)]}}orderIds(r,n){let i=this.file.orders,o=[];if(i.idInText)for(let c of r.matchAll(new RegExp(i.idInText,"gi")))o.push(c[1]??c[0]);let s=R({id:(i.idInUrl??[]).map(Ne)},n);s&&o.push(s);let a=o.map(c=>c.trim()).map(c=>this.orderIdPattern.test(c)?c:c.replace(/[\s-]/g,"")).filter(c=>this.orderIdPattern.test(c));return[...new Set(a)]}quantity(r){let n=E(r,this.file.orders?.quantity);if(n){let i=n.tagName==="INPUT"||n.tagName==="SELECT"?n.value:p(n),o=Number(i.match(/\d+/)?.[0]);if(Number.isSafeInteger(o)&&o>0&&o<=1e6)return o}return N(r,yn,wn)}};var L=ce.map(e=>new F(e)),Ft=L.length;function $e(e,t){e.splice(Ft,e.length,...t)}function Mt(e){let t=[];for(let r of Array.isArray(e)?e:[])try{t.push(Pn(ae(r)).file)}catch{}return t}function Pn(e){let t=new F(e);for(let r of e.hosts){let n=r.replace(/^\*\./,""),i=new URL(`https://${n}/`),o=L.slice(0,Ft).find(s=>s.matches(i));if(o)throw new Error(`${n} is already built in, as ${o.name}. (Error FILE-06)`);if(Ue(n))throw new Error(`${n} is a local network address, not an online store. (Error FILE-06)`)}for(let[r,n]of[["productId.link",e.productId.link],["orders.link",e.orders?.link]]){if(!n)continue;let i=null;try{i=new URL(n.replaceAll("{id}","x"))}catch{}if(!i||!t.matches(i))throw new Error(`${r} must be a link on one of this store's own websites. (Error FILE-06)`)}return t}var Bt=e=>e?L.find(t=>t.matches(e))??K(e):void 0;function D(e){let t=L.find(r=>r.id===e)??Ct(String(e));if(!t)throw new Error(`The store "${String(e).slice(0,60)}" is no longer set up. Import its store file again on the Stores page. (Error PAGE-06)`);return t}var xn={amazon:Lt,ebay:$t,aliexpress:At};function Ht(e){let t=e.reader?xn[e.reader]:void 0;if(e.reader&&!t)throw new Error(`No custom reader named ${e.reader}.`);return new ge(e,t)}var Gt=ce.map(Ht);function zt(e){let t=e.map(Ht);$e(Gt,t),$e(L,t)}var Q=e=>e?Gt.find(t=>t.matches(e)):void 0;var En=["UPC_A","UPC_E","EAN_8","EAN_13","GTIN_14","ISBN_10","ISBN_13","GENERIC"],J=(e,t)=>typeof e=="string"?e.replace(/\s+/g," ").trim().slice(0,t):"";function jt(e){if(!e||typeof e!="object")return;let t=e,r=(Array.isArray(t.identifiers)?t.identifiers:[]).map(s=>({type:En.includes(s?.type)?s.type:"GENERIC",label:J(s?.label,40),value:J(s?.value,60)})).filter(s=>s.value).slice(0,30),n=Object.fromEntries(Object.entries(t.specs&&typeof t.specs=="object"?t.specs:{}).map(([s,a])=>[J(s,60),J(a,250)]).filter(([s,a])=>s&&a).slice(0,80)),i=[...new Set((Array.isArray(t.keywords)?t.keywords:[]).map(s=>J(s,60)))].filter(Boolean).slice(0,30),o=typeof t.description=="string"?t.description.trim().slice(0,4e3):"";return{identifiers:r,specs:n,keywords:i,...o&&{description:o}}}var Wt=e=>`${e.source}:${D(e.source).marketplace}:${e.orderId}`;var kn=/\b(?:best\s*sellers?\s*rank|customer\s*reviews?|ratings?|reviews?|date\s*first\s*available|discontinued|questions?|answers?|q\s*&\s*a|returns?|refund|shipping|delivery|ships\s*from|sold\s*by|seller|availability|in\s*stock|price|deals?|coupons?|feedback|helpful|report)\b/i,An=/\b(?:lot|batch|serial)\b/i,Tn=[[/^asin$/i,"ASIN"],[/^(?:item\s*)?model\s*(?:number|no\.?|#)?$/i,"Model number"],[/^(?:manufacturer\s*)?part\s*(?:number|no\.?|#)$|^mpn$/i,"Part number"],[/^internet\s*(?:number|#)$/i,"Internet number"],[/^store\s*sku\s*(?:number|#)?$/i,"Store SKU"],[/^(?:walmart\s*)?item\s*(?:number|no\.?|#)$/i,"Item number"],[/^tcin$/i,"TCIN"],[/^dpci$/i,"DPCI"],[/^sku$/i,"SKU"]],Rn=/^(?:upc|ean|gtin|isbn)(?:[-\s]?(?:a|e|8|10|12|13|14))?(?:\s*code)?$/i,M=e=>e.replace(/[‎‏‪-‮]/g,"").replace(/\s+/g," ").trim();function De(e){let t=e.replace(/[\s-]/g,"").toUpperCase();if(/^\d{9}[\dX]$/.test(t)&&[...t].reduce((o,s,a)=>o+(s==="X"?10:Number(s))*(10-a),0)%11===0)return{type:"ISBN_10",label:"ISBN",value:t};let r=C(t);if(!r)return;let n=t;for(;(n.length===14||n.length===13)&&n.startsWith("0");)n=n.slice(1);return n.length===8?{type:"EAN_8",label:"EAN",value:n}:n.length===12?{type:"UPC_A",label:"UPC",value:n}:n.length===13?/^97[89]/.test(n)?{type:"ISBN_13",label:"ISBN",value:n}:{type:"EAN_13",label:"EAN",value:n}:{type:"GTIN_14",label:"GTIN",value:r}}function Ln(e,t){if(!t||t.length>60)return;if(Rn.test(e))return De(t)??{type:"GENERIC",label:e.toUpperCase(),value:t};let r=Tn.find(([n])=>n.test(e))?.[1];return r?{type:"GENERIC",label:r,value:t}:void 0}var _e='header, nav, footer, form, [id*="review" i], [class*="review" i]';function Un(e){let t=[],r=(n,i)=>{let o=M(n).replace(/\s*:$/,""),s=M(i);o&&s&&o.length<=60&&s.length<=250&&t.push([o,s])};for(let n of e.querySelectorAll("table tr")){if(n.closest(_e))continue;let i=[...n.children].filter(o=>o.tagName==="TH"||o.tagName==="TD");i.length===2&&r(p(i[0]),p(i[1]))}for(let n of e.querySelectorAll("dl > dt")){let i=n.nextElementSibling;!n.closest(_e)&&i?.tagName==="DD"&&r(p(n),p(i))}for(let n of e.querySelectorAll('[id*="detail" i] li, [class*="detail" i] li, [id*="spec" i] li, [class*="spec" i] li')){if(n.closest(`${_e}, #feature-bullets`))continue;let i=M(p(n)).match(/^([^:]{1,60}?)\s*:\s*(.+)$/);i&&r(i[1],i[2])}return t}function vn(e){let t=[],r=n=>{Array.isArray(n)?n.forEach(r):n&&typeof n=="object"&&(t.push(n),r(n["@graph"]))};for(let n of e.querySelectorAll('script[type="application/ld+json"]'))try{r(JSON.parse(n.textContent??""))}catch{}return t}var Kt=(e,t)=>[e?.["@type"]].flat().some(r=>typeof r=="string"&&r.endsWith(t));function Nn(e){let t=p(e).replace(/^[\s/›»>|]+|[\s/›»>|]+$/g,""),r=/(?:\.\.\.|…)$/;if(!r.test(t))return t;let n=e.matches("a")?e:e.querySelector("a");return[e,n].flatMap(o=>[o?.getAttribute("title"),o?.getAttribute("aria-label")]).find(o=>o?.trim()&&!r.test(o))??t.replace(/\s*(?:\.\.\.|…)$/,"")}function $n(e,t,r){let n=t.find(s=>Kt(s,"BreadcrumbList")),i=Array.isArray(n?.itemListElement)?n.itemListElement.map(s=>s?.name??s?.item?.name):[],o=e.querySelector('#wayfinding-breadcrumbs_feature_div, nav[aria-label*="breadcrumb" i], [class*="breadcrumb" i]');if(!i.length&&o){let s=o.querySelectorAll("li");i=[...s.length?s:o.querySelectorAll('a, [aria-current="page"]')].map(Nn)}return[...new Set(i.filter(s=>typeof s=="string").map(M).filter(s=>s&&s.length<=60&&!/^(?:home|back to results|all)$/i.test(s)&&s!==r))]}function _n(e,t){if(typeof t?.description=="string"&&t.description.trim())return M(t.description);let r=[...e.querySelectorAll("#feature-bullets li")].map(i=>p(i));if(r.length)return r.filter(Boolean).join(`
`);let n=e.querySelector('#productDescription, [itemprop="description"]');return n?p(n):void 0}function Dn(e,t,r){let n=typeof t?.brand=="string"?t.brand:t?.brand?.name;if(typeof n=="string"&&n.trim())return M(n);let i=Object.entries(r).find(([s])=>/^(?:brand(?:\s*name)?|manufacturer)$/i.test(s));return i?i[1]:p(e.querySelector("#bylineInfo")).match(/^(?:Visit the (.+) Store|Brand: (.+))$/)?.slice(1).find(Boolean)}function Cn(e){let t=D(e.source),r=t.productIdType?.identifier;return r?{type:r,label:t.productIdType.name,value:e.productId}:{type:"GENERIC",label:`${t.name} ${t.productIdLabel}`,value:e.productId}}function Qt(e,t){let r=D(t.source),n=vn(e),i=n.find(d=>Kt(d,"Product")),o=[Cn(t)],s={};for(let[d,u]of Un(e)){if(An.test(d))continue;let m=Ln(d,u);m?o.push(m):!kn.test(d)&&!(d in s)&&(s[d]=u)}for(let d of["gtin","gtin8","gtin12","gtin13","gtin14","isbn"]){let u=i?.[d]&&De(String(i[d]));u&&o.push(u)}if(typeof i?.mpn=="string"&&o.push({type:"GENERIC",label:"Part number",value:M(i.mpn)}),t.gtin){let d=De(t.gtin);d&&o.push(d)}let a=new Set,c=o.filter(d=>{let u=d.value.toUpperCase();return a.has(u)?!1:(a.add(u),!0)}),l=[Dn(e,i,s),...$n(e,n,t.title),r.name];return jt({identifiers:c,specs:s,keywords:l.filter(d=>!!d),description:_n(e,i)})}var On=/\badd[\s_-]+to[\s_-]+(cart|basket|bag|trolley)\b/i;function fe(e){let t=e?.closest?.('button, a, input[type="submit"], input[type="button"], [role="button"]');if(!t)return null;let r=(t.getAttribute("aria-labelledby")??"").split(/\s+/).map(i=>i&&t.ownerDocument.getElementById(i)?.textContent||""),n=[t.getAttribute("aria-label"),t.getAttribute("value"),t.textContent,t.id,t.getAttribute("name"),...r].join(" ");return On.test(n)?t:null}var qn={amp:"&",apos:"'",copy:"\xA9",deg:"\xB0",gt:">",hellip:"\u2026",ldquo:"\u201C",lsquo:"\u2018",lt:"<",mdash:"\u2014",nbsp:" ",ndash:"\u2013",quot:'"',rdquo:"\u201D",reg:"\xAE",rsquo:"\u2019",times:"\xD7",trade:"\u2122"},Fn=/[\p{Cc}\p{Cf}]/gu,Mn=[/^(?:sponsored|new listing)\b[:\s-]*/i,/\s*opens in a new (?:window|tab)(?: or tab)?\.?$/i],Bn=/\s[-|–—•·]\s|:\s|\.\s/g,Hn=40,Oe=e=>e.toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");function Gn(e){return e.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi,(t,r,n,i)=>{if(i)return qn[i.toLowerCase()]??t;let o=r?Number(r):parseInt(n,16);return o<=1114111?String.fromCodePoint(o):t})}function S(e){return typeof e!="string"?"":Gn(e).replace(/[\t\n\r]/g," ").replace(Fn,"").normalize("NFC").replace(/\s+/g," ").trim()}function Vt(e,t){let r=Oe(e).replace(/\d+$/,"");return t.some(n=>r===n||r===`${n}com`)}function zn(e,t){let r=[...e.matchAll(Bn)],n=r.at(-1);if(n){let o=e.slice(n.index+n[0].length);if(t.some(a=>Oe(o).includes(a))&&o.length<=Hn)return e.slice(0,n.index).trim()}let i=r[0];return i&&Vt(e.slice(0,i.index),t)?e.slice(i.index+i[0].length).trim():e}function Yt(e,t,r=[]){let n=t.map(Oe).filter(o=>o.length>=3),i=S(e);for(let o of[...Mn,...r])i=i.replace(o,"").trim();return i=zn(i,n),!new RegExp("\\p{L}{2,}","u").test(i)||Vt(i,n)?"":i.slice(0,500)}function Zt(e){if(typeof e=="number")return e;let t=String(e??"").replace(/[\s'’]/g,"");if(!/^\d[\d.,]*$/.test(t))return NaN;let r=Math.max(t.lastIndexOf("."),t.lastIndexOf(","));if(r<0)return Number(t);let n=t[r];return!t.includes(n==="."?",":".")&&(t.indexOf(n)!==r||t.length-r===4)?Number(t.replace(/[.,]/g,"")):+`${t.slice(0,r).replace(/[.,]/g,"")}.${t.slice(r+1)}`}var jn=new Set(["EUR","BRL","ARS","CLP","COP","IDR","TRY","DKK","NOK","SEK","PLN","CZK","HUF","RON","RUB","UAH","VND"]);function Ce(e,t){let r=Number.isInteger(Math.round(e*100)/100)?0:2,n=new Intl.NumberFormat("en-US",{...t&&{style:"currency",currency:t},minimumFractionDigits:r,maximumFractionDigits:2}).format(e);return!t||!jn.has(t)?n:n.replace(/[.,]/g,i=>i==="."?",":".")}function qe(e,t){let r=Zt(e);if(!Number.isFinite(r)||r<=0)return;let n=S(t).toUpperCase();try{if(n)return Ce(r,n)}catch{}return Ce(r)}function X(e){let t=S(e).match(/([$€£¥]|US \$)\s?(\d(?:[\d,.]*\d)?)/);if(!t)return;if(t[1]==="\u20AC")return t[0];let r=Zt(t[2]);return Number.isFinite(r)?t[1]+Ce(r):void 0}var Wn=["dialog[open]",'[role="dialog"]','[aria-modal="true"]','[class*="modal" i]','[class*="drawer" i]','[class*="overlay" i]','[class*="popup" i]','[class*="quick-view" i]','[class*="quickview" i]'].join(", "),Kn='dialog[open], [role="dialog"], [aria-modal="true"]',Fe='h1, h2, [itemprop="name"], [class*="title" i]',Me='[itemprop="price"], [class*="price" i]',Qn='button, input[type="submit"], input[type="button"], [role="button"]',Jt={width:280,height:180};function er(e){let t=e.getBoundingClientRect();return t.width>=Jt.width&&t.height>=Jt.height}function Vn(e,t){let r=e.getBoundingClientRect(),[n,i]=[t.innerWidth/2,t.innerHeight/2];return r.left<=n&&n<=r.right&&r.top<=i&&i<=r.bottom}function Yn(e,t){for(let r=e;r&&r!==e.ownerDocument.body;r=r.parentElement)if(t.getComputedStyle(r).position==="fixed")return!0;return!1}function Xt(e,t){return!er(e)||!Vn(e,t)||e.querySelector("main")?!1:e.matches(Kn)||Yn(e,t)}function Zn(e,t,r){return e.querySelector(Fe)?[...e.querySelectorAll("a[href]")].some(i=>{try{return!!R(t,new URL(i.getAttribute("href"),r))}catch{return!1}})||[...e.querySelectorAll(Qn)].some(i=>fe(i)===i)||[...e.querySelectorAll(Me)].some(i=>!!X(S(i.textContent))):!1}function Jn(e,t){let r=e.elementFromPoint?.(t.innerWidth/2,t.innerHeight/2),n=null;for(let i=r??null;i&&i!==e.body;i=i.parentElement)t.getComputedStyle(i).position==="fixed"&&(n=i);return n}function Be(e,t,r){let n=e.defaultView;if(!n)return null;if(r?.overlay&&!R(r,t)){let s=z(e,r.overlay).find(er);if(s)return s}let i=[...e.querySelectorAll(Wn)].filter(s=>Xt(s,n)),o=Jn(e,n);return o&&Xt(o,n)&&i.push(o),i.reverse().find(s=>Zn(s,r,t))??null}var Xn=/^(?:https?:\/\/schema\.org\/)?(?:Product|ProductGroup|IndividualProduct)$/,ir=["sku","productID","productGroupID","mpn","gtin","gtin13","gtin12","gtin14","gtin8"],k=(e,t)=>e.querySelector(`meta[property="${t}"], meta[name="${t}"]`)?.getAttribute("content")??void 0;function*he(e){if(Array.isArray(e))for(let t of e)yield*he(t);else e&&typeof e=="object"&&(yield e,yield*he(e["@graph"]),yield*he(e.mainEntity))}var V=e=>Array.isArray(e)?e[0]:e,ei=e=>{let t=V(e);return typeof t=="string"?t:t?.url};function or(e){let t=V(e.offers),r=Array.isArray(e.hasVariant)?e.hasVariant:[],n=t?null:V(r)?.offers&&V(V(r).offers),i=t??n;return{name:S(e.name),ids:ir.map(o=>e[o]).filter(o=>typeof o=="string"||typeof o=="number").map(String),url:typeof e.url=="string"?e.url:e["@id"],price:i?.price??i?.lowPrice??i?.priceSpecification?.price,currency:i?.priceCurrency??i?.priceSpecification?.priceCurrency,image:ei(e.image),variants:r.map(o=>({...or(o),url:o.url??V(o.offers)?.url}))}}function ti(e){let t=n=>e.querySelector(`[itemprop="${n}"]`),r=n=>{let i=t(n);return i?.getAttribute("content")??(i?p(i):void 0)};return{name:S(r("name")),ids:ir.map(r).filter(n=>!!n),url:t("url")?.getAttribute("href")??t("url")?.getAttribute("content")??void 0,price:r("price"),currency:r("priceCurrency"),image:t("image")?.getAttribute("src")??t("image")?.getAttribute("content")??void 0,variants:[]}}var tr="",He=[];function ri(e){let t=[...e.querySelectorAll('script[type="application/ld+json"]')],r=t.map(i=>i.textContent).join(`
`);if(r!==tr||!r){tr=r,He=[];for(let i of t)try{for(let o of he(JSON.parse(i.textContent??"")))[o["@type"]].flat().some(a=>Xn.test(a))&&He.push(or(o))}catch{}}let n=[...e.querySelectorAll('[itemscope][itemtype*="schema.org/Product"]')];return[...He,...n.map(ti)].filter(i=>i.name)}var rr=e=>new Set(e.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)??[]);function nr(e,t){let[r,n]=[rr(e),rr(t)],i=Math.min(r.size,n.size);return i?[...r].filter(s=>n.has(s)).length/i>=.6:!1}function ee(e,t){if(!e)return!1;try{let r=n=>n.pathname.replace(/\/+$/,"");return r(new URL(e,t))===r(t)}catch{return!1}}var te=e=>e.querySelector('link[rel="canonical"]')?.getAttribute("href")??void 0;function sr(e,t,r){let n=te(e),i=ri(e).filter(o=>ee(o.url,t)||!!n&&ee(o.url,new URL(n,t))||r.some(s=>nr(o.name,s)));return i.length&&i.every(o=>nr(o.name,i[0].name))?i[0]:null}function ar(e,t){let r=s=>{try{return new URL(s.url??"",t).searchParams}catch{return new URLSearchParams}},n=e.variants.filter(s=>[...r(s)].some(([a,c])=>t.searchParams.get(a)===c)),i=e.variants.filter(s=>!r(s).size&&ee(s.url,t)),o=n.length?n:i;return o.length===1?o[0]:void 0}var ni=/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:cart|checkout|search|login|signin|sign-in|account|orders?|wishlist)(?:[/.]|$)/i,ii=/^(?:access (?:to this page has been )?denied|forbidden|(?:\d{3} )?error(?: page)?|(?:page|product|item)?\s*(?:was )?not found|404|(?:page|product|item) (?:is )?(?:not |un|no longer )available|robot or human\??|are you (?:a )?(?:human|robot)\??|verify you are (?:a )?human|just a moment\.*|attention required!?|something went wrong\.?|security check|pardon our interruption\.*|oops\b.*|whoops\b.*|sorry,? we(?:'|’)?re unable\b.*)$/i,oi='[itemprop="price"], [class*="price" i], [id*="price" i]',si='button, input[type="submit"], input[type="button"], [role="button"]';function mr(e){let t=L.find(r=>r.matches(e));return t?.profile?t.profile:_t.find(r=>r.host&&(e.hostname===r.host||e.hostname.endsWith(`.${r.host}`)))}function ai(e,t){return e?.store?D(e.store):K(t)}function gr(e,t,r){let n=t.marketplace.split(".").at(-2)??"",i=[t.name,n],o=e&&k(e,"og:site_name");return o&&o.length>=4&&i.push(o),s=>Yt(s,i,r?.junk)}var ci=e=>[...e.querySelectorAll("h1")].map(t=>S(p(t))).filter(Boolean);function di(e,t){let r=e.defaultView?.performance?.getEntriesByType?.("navigation")?.[0];return!!r&&r.name===t.href&&(r.responseStatus??0)>=400}function li(e,t){let r=n=>ii.test(n.split(/\s[-|–—]\s|\s:\s/)[0].trim());return r(S(e.title))||!!t.length&&t.every(r)}function U(e,t){if(!t)return null;let r=S(t);return e.productIdPattern.test(r)?r:e.productIdPattern.test(r.toUpperCase())?r.toUpperCase():null}function re(e,t,r){if(!t)return null;try{return R(e,new URL(t,r))}catch{return null}}function fr(e,t,r){let n=R(r,t);return n||!r?.idInPageLinks?n:r.listParam&&t.searchParams.has(r.listParam)?null:re(r,te(e),t)??re(r,k(e,"og:url"),t)}function ui(e,t,r,n){if(!n?.idOnPage||!n.idPages?.some(o=>o.test(t.pathname)))return null;let i=E(e,n.idOnPage);return i?ct(p(i)).map(o=>U(r,o)).find(Boolean)??null:null}function hr(e,t){try{let r=new URL(e,t).pathname.replace(/\.[a-z]{2,5}$/i,"").replace(/[^A-Za-z0-9_-]+/g,"-").replace(/^-+|-+$/g,"");return r?r.slice(-80).replace(/^-+/,""):null}catch{return null}}var yr=e=>e.trim().replace(/[^A-Za-z0-9_-]+/g,"-");function B(e,t,r){for(let n of t??[])for(let i of z(e,n)){let o=r(i);if(o)return{el:i,value:o}}return null}function wr(e,t){return j(e,t).map(n=>S(p(n.tagName==="SELECT"?n.selectedOptions[0]:n))).filter(n=>n&&!/^-?\s*select/i.test(n)).join(" \xB7 ")||void 0}var br=e=>e.getAttribute("src")||e.getAttribute("data-old-hires")||e.getAttribute("content")||"",Ir=e=>X(e.getAttribute("content")??oe(e));function pi(e,t,r){if(!r)return"";for(let n of e.querySelectorAll("script:not([src])")){let i=n.textContent??"";if(!i.includes(t))continue;let o=i.match(r)?.[1];if(o)try{return JSON.parse(o)}catch{}}return""}function mi(e,t,r,n){let i=k(e,"og:url");return!i||(n?.id?re(n,i,t)===r:ee(i,t))?k(e,"og:title")??"":""}function cr(e){return e?qe(e.price,e.currency):void 0}function gi(e,t,r,n){let i=ci(e);if(di(e,t))return null;let o=sr(e,t,i);if(!o&&li(e,i))return null;let s=gr(e,r,n),a=ui(e,t,r,n)??U(r,fr(e,t,n));if(n?.store){if(!a)return null;let P=n.selectedId?U(r,E(e,n.selectedId)?.value):null;return ur(e,t,r,n,P??a,o,s)}if(ni.test(t.pathname))return null;let c=o?ar(o,t):void 0,l=o&&[...c?.ids??[],...o.ids].map(yr).find(P=>U(r,P)),d=te(e),u=a??l??hr(d??t.href,t);if(!u||!U(r,u))return null;let m=!!a&&!!s(i[0]),h=(k(e,"og:type")??"").toLowerCase(),f=dr(e)||lr(e)>0,g=(h==="product"||h==="product.item")&&!!s(i[0])&&f,I=!!s(i[0])&&dr(e)&&lr(e)===1;return!m&&!o&&!g&&!I?null:ur(e,t,r,n,u,o,s,c)}var dr=e=>[...e.querySelectorAll(oi)].some(t=>!!X(t.textContent??"")),lr=e=>[...e.querySelectorAll(si)].filter(t=>fe(t)===t).length;function ur(e,t,r,n,i,o,s,a){let c=B(e,n?.title,f=>s(p(f))),l=[...e.querySelectorAll("h1")].find(f=>s(p(f))),d=c?.value||s(o?.name)||s(mi(e,t,i,n))||s(pi(e,i,n?.titleInScript))||(l&&!n?.title?s(p(l)):"")||(n?.titleInDocument?s(e.title):"");if(!d)return null;let u=qe(k(e,"product:price:amount")??k(e,"og:price:amount"),k(e,"product:price:currency")??k(e,"og:price:currency")),m=B(e,n?.image,br)?.value??a?.image??o?.image??k(e,"og:image"),h={variant:wr(e,n?.variant)||(a&&a.name!==o?.name?S(a.name):"")||void 0,priceText:B(e,n?.price,Ir)?.value??cr(a)??cr(o)??u,imageUrl:m?T(new URL(m,t).href,r):void 0,url:fi(e,t,r)};return{product:w(r,i,d,h)}}function fi(e,t,r){let n=te(e);try{if(n&&r.matches(new URL(n,t)))return new URL(n,t).href}catch{}return t.href}function hi(e,t,r,n){let i=gr(null,r,n),o=[...n?.title??[],Fe],s=B(e,o,m=>i(p(m)));if(!s)return null;let a=[...e.querySelectorAll("a[href]")].map(m=>m.getAttribute("href")),c=s.el.closest("a")?.getAttribute("href")??s.el.querySelector("a")?.getAttribute("href"),l,d;if(n?.id){let h=[...new Set(a.map(f=>U(r,re(n,f,t))))].filter(Boolean);l=U(r,re(n,c,t))??(h.length===1?h[0]:null)??U(r,R(n,t))}else{let m=B(e,['[itemprop="sku"]',"[data-sku]","[data-product-id]"],g=>g.getAttribute("content")??g.getAttribute("data-sku")??g.getAttribute("data-product-id")??p(g)),h=[...new Set(a.filter(g=>/\/(?:products?|p|item|dp)\//i.test(g)))];d=c??(h.length===1?h[0]:void 0);let f=m?yr(m.value):d?hr(d,t):null;l=U(r,f)}if(!l)return null;let u=B(e,[...n?.image??[],"img"],br)?.value;return{product:w(r,l,s.value,{variant:wr(e,n?.variant),priceText:B(e,[...n?.price??[],Me],Ir)?.value,imageUrl:u?T(new URL(u,t).href,r):void 0,url:d?new URL(d,t).href:t.href})}}function Sr(e,t){let r=mr(t),n=ai(r,t);if(!n)return null;let i=Be(e,t,r),o=i?hi(i,t,n,r):gi(e,t,n,r);return yi(n.id,i,o),o}var pr="";function yi(e,t,r){try{if(globalThis.localStorage?.getItem("oqmDebug")!=="1")return}catch{return}let n=JSON.stringify({store:e,overlay:!!t,product:r?.product??null});n!==pr&&(pr=n,console.log("[OQM] item page:",n,t??""))}function Pr(e,t){let r=mr(t);return!!Be(e,t,r)||!!fr(e,t,r)}var xr="",we,ne,Ur=150,vr=1400,Er=location.href,kr="",Nr=0,Ge=0,ze=!1,ie=!1,Ar="",Ke="oqm-missing-item",wi=8e3,bi=1e4,ye,je="",We=null;function $r(e,t){let r=Sr(document,e);return r?[r]:t?.kind==="cart"&&Pr(document,e)?[]:t?.kind==="cart"?(Q(e)?.browse(document,e)??[]).filter(({product:n})=>t.products.some(i=>i.productId===n.productId)):[]}function _r(e){for(let[t,r]of[["--oqm-surface",We?.surface],["--oqm-text",We?.text]])r?e.style.setProperty(t,r):e.style.removeProperty(t)}function Dr(){chrome.runtime.sendMessage({type:"THEME_COLORS"}).then(e=>{We=e?.ok?e.data:null;let t=document.getElementById(Ke);t&&_r(t)}).catch(()=>{})}function Cr(){let e=new URL(location.href),t=Q(e),r=null;try{r=t?.capture(document,e)??null}catch{}let n=$r(e,r);if(r?.kind==="cart")for(let{product:o}of n)o.quantity=r.products.find(s=>s.productId===o.productId)?.quantity??null;n.length===1&&!r&&(n[0].product.gtin=ot(document),n[0].product.details=Qt(document,n[0].product));let i=JSON.stringify(n.map(o=>o.product));return i!==Ar&&(Ar=i,chrome.runtime.sendMessage({type:"CATALOG_CHANGED"}).catch(()=>{})),n}function Ii(){let e=document.createElement("div");e.id=Ke;let t=e.attachShadow({mode:"closed"}),r=document.createElement("style");r.textContent=":host{position:fixed;bottom:24px;left:24px;z-index:2147483647}section{display:flex;align-items:center;gap:8px;max-width:280px;padding:8px 12px;border:1px solid transparent;border-radius:10px;background:var(--oqm-surface,#101115);color:var(--oqm-text,#fefbf8);box-shadow:0 4px 16px #0003;font:13px/1.4 system-ui}button{padding:2px 6px;border:1px solid transparent;border-radius:6px;cursor:pointer;color:inherit;background:none;font:inherit}button:focus-visible{outline:3px solid #b35e28;outline-offset:2px}";let n=document.createElement("section");n.setAttribute("role","status");let i=document.createElement("div");i.textContent="OQM couldn't detect the item on this page.";let o=document.createElement("button");o.type="button",o.textContent="\xD7",o.setAttribute("aria-label","Dismiss"),o.onclick=()=>e.remove(),n.append(i,o),t.append(r,n),_r(e),document.documentElement.append(e),setTimeout(()=>e.remove(),bi)}function Si(){return $r(new URL(location.href),null).map(({product:e})=>e.productId)}function Tr(){let e=new URL(location.href);if(!Q(e)?.isProductPage(e))return!1;try{return!Si().length}catch{return!0}}function Pi(){let e=Tr();(!e||location.href!==je)&&(clearTimeout(ye),ye=void 0,document.getElementById(Ke)?.remove()),je=location.href,!(!e||ye)&&(ye=setTimeout(()=>{location.href===je&&Tr()&&Ii()},wi))}async function Or(e=!1){let t=new URL(location.href),n=Q(t)?.capture(document,t)??null;if(!n||n.kind==="cart")return{capture:n};let i=JSON.stringify(n);return!e&&i===xr?{capture:n}:(xr=i,{capture:n,message:await xi(n)})}async function xi(e){let t=await chrome.runtime.sendMessage({type:"CAPTURE",capture:e}).catch(()=>{});if(!t?.ok)throw new Error(t?.error??"The extension didn't save this order. Reload this page and try again. (Error PAGE-05)");return t.data?.message??"Order read into the purchase inbox."}var Rr=()=>document.querySelector("h1")?.textContent??"";function qr(){if(ne=void 0,location.href!==Er&&(Er=location.href,Ge=Date.now()+vr),Date.now()<Ge&&Rr()===kr){ne=setTimeout(qr,Ur);return}Ge=0;let e=performance.now();try{Cr()}catch{}kr=Rr(),Nr=performance.now()-e}function H(){ie||(ne??=setTimeout(qr,Math.max(Ur,Nr*9)),we??=setTimeout(async()=>{if(we=void 0,!ze){ze=!0;try{Pi(),await Or()}catch{}finally{ze=!1}}},vr))}function Fr(){ie||Mr.observe(document.documentElement,Ei)}chrome.runtime.onMessage.addListener((e,t,r)=>{if(e?.type==="CATALOG_PRODUCTS")return Lr.then(()=>{let n=new URL(location.href),i=Q(n),o,s;try{let a=i?.capture(document,n);o=a?.kind,a?.kind==="order-detail"&&a.orderId&&a.products.length&&(s=Wt(a))}catch{}r({ok:!0,data:{products:Cr().map(a=>a.product),orderKind:o,orderKey:s,site:Bt(n)?.id,productPage:i?.isProductPage(n),host:location.hostname}})}),!0;if(e?.type==="STORE_FILES_CHANGED")return Lr.then(Br).then(()=>{H(),r({ok:!0})}),!0;if(e?.type==="RESCAN"){H();return}if(e?.type==="SCAN_NOW")return Or(!0).then(({capture:n,message:i})=>r({ok:!0,data:n?{kind:n.kind,count:n.products.length,message:i}:null})).catch(n=>r({ok:!1,error:String(n.message)})),!0});var Ei={childList:!0,subtree:!0,characterData:!0,attributes:!0,attributeFilter:["data-quantity","value","data-asin"]},Mr=new MutationObserver(H);async function Br(){try{let e=await chrome.runtime.sendMessage({type:"STORE_FILES"});e?.ok&&zt(Mt(e.data))}catch{}}async function ki(){await Br(),Fr(),H()}document.addEventListener("change",H);window.addEventListener("popstate",H);window.addEventListener("pagehide",()=>{ie=!0,Mr.disconnect(),clearTimeout(we),clearTimeout(ne),we=void 0,ne=void 0});window.addEventListener("pageshow",()=>{ie&&(ie=!1,Fr(),H())});chrome.runtime.sendMessage({type:"AUTO_OPEN_SITE"}).then(e=>{if(!e?.ok||!e.data)return;let t=r=>{r.isTrusted&&(document.removeEventListener("click",t,!0),chrome.runtime.sendMessage({type:"OPEN_CATALOG"}).catch(()=>{}))};document.addEventListener("click",t,!0)}).catch(()=>{});document.addEventListener("visibilitychange",()=>{document.visibilityState==="visible"&&Dr()});Dr();var Lr=ki();})();
