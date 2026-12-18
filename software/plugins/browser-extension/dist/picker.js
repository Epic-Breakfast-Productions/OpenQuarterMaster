"use strict";(()=>{var et="web_",nt="named_",Z=/^[A-Za-z0-9_-]{1,40}$/,De=/^(?:localhost|[\d.]+|\[.*\])$|\.(?:local|internal|lan|home|localhost)$/i,Ce=/(^|\.)(?:cdn\.shopify\.com|bigcommerce\.com|scene7\.com|cloudinary\.com|imgix\.net)$/,St=t=>t.split(".").slice(-2).join("."),ot=t=>`${et}${t.replaceAll(".","_")}`,$t=t=>De.test(t)||!t.includes("."),rt=class{constructor(e){this.host=e;this.id=ot(e),this.marketplace=e,this.name=e,this.matchPatterns=[`https://${e}/*`,`https://www.${e}/*`]}id;marketplace;name;productIdLabel="product ID";productIdPattern=/^[A-Za-z0-9_-]{1,80}$/;orderIdPattern=Z;examples={productId:"SKU-123",orderId:"1234567"};matchPatterns;imagePatterns=[];matches(e){return e.protocol==="https:"&&!e.username&&!e.password&&e.hostname.replace(/^www\./,"")===this.host}productUrl(e,n){try{let r=new URL(n??"");if(this.matches(r))return r.origin+r.pathname}catch{}return`https://${this.host}/`}orderUrl(){return`https://${this.host}/`}isImageHost(e){return St(e)===St(this.host)||Ce.test(e)}},W=class{constructor(e){this.name=e;this.id=`${nt}${encodeURIComponent(e)}`,this.marketplace=e}id;marketplace;productIdLabel="product ID";productIdPattern=/^[A-Za-z0-9_-]{1,80}$/;orderIdPattern=Z;examples={productId:"SKU-123",orderId:"1234567"};matchPatterns=[];imagePatterns=[];matches(){return!1}productUrl(e,n){try{let r=new URL(n??"");if(q(r))return r.href}catch{}return""}orderUrl(){return""}isImageHost(){return!1}};function q(t){if(!(!t||t.protocol!=="https:"||t.username||t.password)&&!$t(t.hostname))return new rt(t.hostname.replace(/^www\./,""))}function At(t){if(t.startsWith(nt))try{return new W(decodeURIComponent(t.slice(nt.length)))}catch{return}if(t.startsWith(et))return it(t.slice(et.length).replaceAll("_","."))}function it(t){try{return q(new URL(`https://${t}/`))}catch{return}}function y(t){if(!t)return"";let e=t.innerText;if(typeof e=="string")return e.replace(/\s+/g," ").trim();let n=t.ownerDocument.createTreeWalker(t,4),r=[],o;for(;o=n.nextNode();)r.push(o.nodeValue??"");return r.join(" ").replace(/\s+/g," ").trim()}function R(t){if(!t)return"";let e=t.ownerDocument.createTreeWalker(t,4),n="",r;for(;r=e.nextNode();){let o=(r.nodeValue??"").replace(/\s+/g," "),i=r.parentElement?.closest("sup");i&&t.contains(i)&&/^\s*\d{2}\s*$/.test(o)&&/\d\s*$/.test(n)?n=`${n.trimEnd()}.${o.trim()}`:n+=o}return n.replace(/([$€£¥])\s+(?=\d)/g,"$1").replace(/(\d)\s*\.\s*(\d)/g,"$1.$2").trim()}function st(t,e){try{let n=new URL(t??"");if(n.protocol==="https:"&&e.isImageHost(n.hostname))return n.href}catch{}}function Tt(t){let e=typeof t=="number"?String(t):t;if(typeof e!="string"||!/^(\d{8}|\d{12,14})$/.test(e)||!/[1-9]/.test(e))return;let n=e.padStart(14,"0");return[...n].reduce((o,i,a)=>o+Number(i)*(a%2?1:3),0)%10===0?n:void 0}var at=(t,e,n,r={})=>({source:t.id,marketplace:t.marketplace,productId:e,title:n.slice(0,500),quantity:null,...r,url:t.productUrl(e,r.url)});var B=t=>e=>new RegExp(`^\\d{${t}}$`).test(e)&&!!Tt(e);function Rt(t){return/^\d{9}[\dX]$/.test(t)?[...t].reduce((n,r,o)=>n+(r==="X"?10:Number(r))*(10-o),0)%11===0:!1}var ct=[{id:"upc",name:"UPC",identifier:"UPC_A",test:B(12)},{id:"ean13",name:"EAN",identifier:"EAN_13",test:t=>B(13)(t)&&!/^97[89]/.test(t)},{id:"ean8",name:"EAN-8",identifier:"EAN_8",test:B(8)},{id:"gtin14",name:"GTIN",identifier:"GTIN_14",test:B(14)},{id:"isbn13",name:"ISBN",identifier:"ISBN_13",test:t=>B(13)(t)&&/^97[89]/.test(t)},{id:"isbn10",name:"ISBN-10",identifier:"ISBN_10",test:Rt},{id:"asin",name:"ASIN",hosts:["amazon.com"],test:t=>/^B0[A-Z0-9]{8}$/.test(t)||Rt(t)},{id:"homedepot",name:"Internet #",hosts:["homedepot.com"],test:t=>/^\d{9}$/.test(t)},{id:"bestbuy",name:"SKU",hosts:["bestbuy.com"],test:t=>/^\d{7}$/.test(t)},{id:"newegg",name:"item #",hosts:["newegg.com"],test:t=>/^N82E\d{11}$/.test(t)||/^9SI[A-Z0-9]{10,13}$/.test(t)}];var G=t=>ct.find(e=>e.id===t);function Lt(t){let e=t.match(/[A-Za-z0-9][A-Za-z0-9_-]*/g)??[],n=(t.match(/\d[\d -]{6,}\d/g)??[]).map(o=>o.replace(/[ -]/g,"")).filter(o=>/^\d{8,14}$/.test(o)),r=o=>(/\d/.test(o)?1e3:0)+o.length;return[...new Set([...n,...e])].sort((o,i)=>r(i)-r(o))}var Ut="[A-Za-z0-9_-]{1,80}",vt=t=>new RegExp(`^(?:${t})$`),lt=t=>typeof t=="string"?new RegExp(t,"i"):{param:t.param,path:t.path?new RegExp(t.path,"i"):void 0},V=class{constructor(e){this.file=e;this.builtIn=!!e.id,this.home=e.hosts[0].replace(/^\*\./,"").replace(/^www\./,""),this.id=e.id??ot(this.home),this.marketplace=e.marketplace??this.home,this.name=e.name,this.productIdType=G(e.productId.type),this.productIdLabel=e.productId.label??this.productIdType?.name??"product ID";let n=e.productId.pattern??Ut,r=this.builtIn?vt(n):new RegExp(`^(?=(?:${n})$)${Ut}$`),o=this.productIdType;this.productIdPattern={test:a=>r.test(a)&&(!o||o.test(a))},this.orderIdPattern=e.orders?vt(e.orders.idPattern):Z,this.examples={productId:e.productId.example??"SKU-123",orderId:e.orders?.example??""},this.matchPatterns=[...new Set(e.hosts.map(a=>`https://${a}/*`))],this.imagePatterns=(e.imageHosts??[]).map(a=>`https://*.${a.replace(/^\*\./,"")}/*`);let i=e.itemPage??{};this.profile={store:this.id,id:e.productId.fromUrl.map(lt),idOnPage:e.productId.onPage,idPages:e.productId.pages?.map(a=>new RegExp(a)),selectedId:e.productId.selected,idInPageLinks:e.productId.inPageLinks,listParam:e.productId.listParam,title:i.title,price:i.price,image:i.image,variant:i.variant,overlay:i.overlay,titleInScript:i.titleInScript?new RegExp(i.titleInScript):void 0,titleInDocument:i.titleInDocument,junk:i.junk?.map(a=>new RegExp(a,"i"))}}id;marketplace;name;productIdLabel;productIdPattern;productIdType;orderIdPattern;examples;matchPatterns;imagePatterns;profile;builtIn;home;matches(e){return e.protocol==="https:"&&!e.username&&!e.password&&this.ownsHost(e.hostname)}ownsHost(e){return this.file.hosts.some(n=>n.startsWith("*.")?e===n.slice(2)||e.endsWith(n.slice(1)):e===n)}productUrl(e,n){let r=this.file.productId.link;if(r)return r.replaceAll("{id}",encodeURIComponent(e));try{let o=new URL(n??"");if(this.matches(o))return o.origin+o.pathname}catch{}return`https://${this.home}/`}orderUrl(e){let n=this.file.orders?.link;return n?n.replaceAll("{id}",encodeURIComponent(e)):`https://${this.home}/`}isImageHost(e){return(this.file.imageHosts??[]).some(r=>{let o=r.replace(/^\*\./,"");return e===o||e.endsWith(`.${o}`)})||!this.builtIn&&!!it(this.home)?.isImageHost(e)}};var dt=t=>/^\(*\.?\//.test(t.trim());function b(t,e){try{if(!dt(e))return[...t.querySelectorAll(e)];let n=t.ownerDocument??t,r=t===n?e.trim():e.trim().replace(/^(\(*)\/\//,"$1.//"),o=n.evaluate(r,t,null,7,null),i=[];for(let a=0;a<o.snapshotLength;a++){let s=o.snapshotItem(a);s?.nodeType===1&&i.push(s)}return i}catch{return[]}}function ut(t,e){for(let n of typeof e=="string"?[e]:e??[]){let r=b(t,n)[0];if(r)return r}return null}var Nt=(t,e)=>[...new Set((e??[]).flatMap(n=>b(t,n)))];var Oe=/\badd[\s_-]+to[\s_-]+(cart|basket|bag|trolley)\b/i;function X(t){let e=t?.closest?.('button, a, input[type="submit"], input[type="button"], [role="button"]');if(!e)return null;let n=(e.getAttribute("aria-labelledby")??"").split(/\s+/).map(o=>o&&e.ownerDocument.getElementById(o)?.textContent||""),r=[e.getAttribute("aria-label"),e.getAttribute("value"),e.textContent,e.id,e.getAttribute("name"),...n].join(" ");return Oe.test(r)?e:null}var _t=`// AliExpress. Search and cart pages use the custom reader in src/adapters/custom/aliexpress.ts,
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
`;var Dt=`// Amazon. Search, cart and order pages use the custom reader in src/adapters/custom/amazon.ts,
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
`;var Ct=`// eBay. Search, cart and order pages use the custom reader in src/adapters/custom/ebay.ts,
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
`;var Ot=`// Home Depot. Item pages are checked by hand, order pages are not; the product-link fallbacks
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
`;var Ft=`// Lowe's. Item pages are checked by hand, order pages are not; the product-link fallbacks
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
`;var Ht=`// Temu. Item pages are checked by hand, order pages are not. Temu's class names are generated,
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
`;var qt=`// Walmart. Item pages are checked by hand, order pages are not; the product-link fallbacks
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
`;var We=1e5;function Ze(t){let e="";for(let n=0;n<t.length;n++){let r=t[n];if(r==='"'){let o=Zt(t,n);e+=t.slice(n,o),n=o-1}else if(r==="/"&&t[n+1]==="/"){for(;n<t.length&&t[n]!==`
`;)e+=" ",n++;e+=t[n]??""}else if(r==="/"&&t[n+1]==="*"){let o=t.indexOf("*/",n+2);if(o<0)throw new Error(`A /* comment is never closed (line ${Bt(t,n)}).`);e+=t.slice(n,o+2).replace(/[^\n]/g," "),n=o+1}else e+=r}try{return JSON.parse(Ge(e))}catch(n){let r=String(n.message).match(/position (\d+)/)?.[1],o=r?` (line ${Bt(e,Number(r))})`:"";throw new Error(`This is not valid JSON${o}. Check for a missing comma or quote.`)}}function Zt(t,e){for(let n=e+1;n<t.length;n++)if(t[n]==="\\")n++;else if(t[n]==='"')return n+1;return t.length}var Bt=(t,e)=>t.slice(0,e).split(`
`).length;function Ge(t){let e="";for(let n=0;n<t.length;n++)if(t[n]==='"'){let r=Zt(t,n);e+=t.slice(n,r),n=r-1}else t[n]===","&&/^\s*[}\]]/.test(t.slice(n+1,n+200))?e+=" ":e+=t[n];return e}function pt(t,e=!1){if(typeof t!="string"||!t.trim())throw new Error("The store file is empty.");if(t.length>We)throw new Error("The store file is too large.");let n=Ze(t),r=O(n,"The store file");if(!e){for(let s of["id","marketplace","reader"])if(s in r)throw new Error(`"${s}" can only be used by built-in stores. Remove it.`)}let o=O(r.productId,"productId"),i=I(o.onPage,"productId.onPage"),a={id:g(r.id,s=>Gt(s,"id",/^[a-z0-9]+$/)),marketplace:g(r.marketplace,s=>E(s,"marketplace")),reader:g(r.reader,s=>E(s,"reader")),name:E(r.name,"name"),hosts:L(r.hosts,"hosts",Kt),imageHosts:g(r.imageHosts,s=>L(s,"imageHosts",Kt)),productId:{label:g(o.label,s=>E(s,"productId.label")),type:g(o.type,s=>{let c=E(s,"productId.type");if(!G(c))throw new Error(`productId.type must be one of: ${ct.map(l=>`"${l.id}"`).join(", ")}.`);return c}),pattern:g(o.pattern,s=>T(s,"productId.pattern")),example:g(o.example,s=>E(s,"productId.example")),fromUrl:i&&o.fromUrl===void 0?[]:L(o.fromUrl,"productId.fromUrl",Mt),onPage:i,pages:i?L(o.pages,"productId.pages",T):void 0,link:g(o.link,s=>Wt(s,"productId.link")),selected:g(o.selected,s=>mt(s,"productId.selected")),inPageLinks:g(o.inPageLinks,s=>jt(s,"productId.inPageLinks")),listParam:g(o.listParam,s=>E(s,"productId.listParam"))}};if(r.itemPage!==void 0){let s=O(r.itemPage,"itemPage");a.itemPage={title:I(s.title,"itemPage.title"),price:I(s.price,"itemPage.price"),image:I(s.image,"itemPage.image"),variant:I(s.variant,"itemPage.variant"),overlay:g(s.overlay,c=>mt(c,"itemPage.overlay")),titleInScript:g(s.titleInScript,c=>T(c,"itemPage.titleInScript")),titleInDocument:g(s.titleInDocument,c=>jt(c,"itemPage.titleInDocument")),junk:g(s.junk,c=>L(c,"itemPage.junk",T))}}if(r.listings!==void 0){let s=O(r.listings,"listings");a.listings={rows:I(s.rows,"listings.rows"),title:I(s.title,"listings.title"),exclude:I(s.exclude,"listings.exclude")}}if(r.orders!==void 0){let s=O(r.orders,"orders"),c=l=>g(s[l],m=>L(m,`orders.${l}`,Mt));a.orders={idPattern:T(s.idPattern,"orders.idPattern"),example:E(s.example,"orders.example"),link:g(s.link,l=>Wt(l,"orders.link")),cart:c("cart"),detail:c("detail"),idInUrl:c("idInUrl"),idInText:g(s.idInText,l=>T(l,"orders.idInText")),scope:I(s.scope,"orders.scope"),cartScope:I(s.cartScope,"orders.cartScope"),rows:I(s.rows,"orders.rows"),title:I(s.title,"orders.title"),price:I(s.price,"orders.price"),quantity:I(s.quantity,"orders.quantity"),image:I(s.image,"orders.image"),variant:I(s.variant,"orders.variant"),exclude:I(s.exclude,"orders.exclude")}}return a}function O(t,e){if(!t||typeof t!="object"||Array.isArray(t))throw new Error(`${e} must be an object: { ... }.`);return t}var g=(t,e)=>t==null?void 0:e(t);function E(t,e){if(typeof t!="string"||!t.trim()||t.length>2e3)throw new Error(`${e} must be some text in quotes.`);return t.trim()}function jt(t,e){if(typeof t!="boolean")throw new Error(`${e} must be true or false.`);return t}function Gt(t,e,n){let r=E(t,e);if(!n.test(r))throw new Error(`${e} has the wrong format.`);return r}function L(t,e,n){let r=Array.isArray(t)?t:[t];if(!r.length||r.length>50)throw new Error(`${e} needs at least one entry.`);return r.map((o,i)=>n(o,`${e}[${i}]`))}function T(t,e){let n=E(t,e);try{new RegExp(n)}catch{throw new Error(`${e} is not a valid pattern: ${n}`)}return n}function mt(t,e){let n=E(t,e);if(typeof document<"u")try{dt(n)?document.evaluate(n,document,null,7,null):document.createDocumentFragment().querySelector(n)}catch{throw new Error(`${e} is not a valid XPath or CSS selector: ${n}`)}return n}var I=(t,e)=>g(t,n=>L(n,e,mt));function Mt(t,e){if(typeof t=="string")return T(t,e);let n=O(t,e);return{param:Gt(n.param,`${e}.param`,/^[\w.-]+$/),path:g(n.path,r=>T(r,`${e}.path`))}}function Kt(t,e){let n=E(t,e).toLowerCase();if(!/^(?:\*\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(n))throw new Error(`${e} must be a website such as www.example.com.`);return n}function Wt(t,e){let n=E(t,e);if(!n.startsWith("https://"))throw new Error(`${e} must start with https://.`);return n}var Vt=[Dt,Ct,Ot,Ft,_t,qt,zt,Ht].map(t=>pt(t,!0));var Y=Vt.map(t=>new V(t)),$r=Y.length;function Xt(t){let e=Y.find(n=>n.id===t)??At(String(t));if(!e)throw new Error(`The store "${String(t).slice(0,60)}" is no longer set up. Import its store file again on the Stores page. (Error PAGE-06)`);return e}var Ve={amp:"&",apos:"'",copy:"\xA9",deg:"\xB0",gt:">",hellip:"\u2026",ldquo:"\u201C",lsquo:"\u2018",lt:"<",mdash:"\u2014",nbsp:" ",ndash:"\u2013",quot:'"',rdquo:"\u201D",reg:"\xAE",rsquo:"\u2019",times:"\xD7",trade:"\u2122"},Xe=/[\p{Cc}\p{Cf}]/gu,Ye=[/^(?:sponsored|new listing)\b[:\s-]*/i,/\s*opens in a new (?:window|tab)(?: or tab)?\.?$/i],Je=/\s[-|–—•·]\s|:\s|\.\s/g,Qe=40,ft=t=>t.toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");function tn(t){return t.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi,(e,n,r,o)=>{if(o)return Ve[o.toLowerCase()]??e;let i=n?Number(n):parseInt(r,16);return i<=1114111?String.fromCodePoint(i):e})}function x(t){return typeof t!="string"?"":tn(t).replace(/[\t\n\r]/g," ").replace(Xe,"").normalize("NFC").replace(/\s+/g," ").trim()}function Yt(t,e){let n=ft(t).replace(/\d+$/,"");return e.some(r=>n===r||n===`${r}com`)}function en(t,e){let n=[...t.matchAll(Je)],r=n.at(-1);if(r){let i=t.slice(r.index+r[0].length);if(e.some(s=>ft(i).includes(s))&&i.length<=Qe)return t.slice(0,r.index).trim()}let o=n[0];return o&&Yt(t.slice(0,o.index),e)?t.slice(o.index+o[0].length).trim():t}function Jt(t,e,n=[]){let r=e.map(ft).filter(i=>i.length>=3),o=x(t);for(let i of[...Ye,...n])o=o.replace(i,"").trim();return o=en(o,r),!new RegExp("\\p{L}{2,}","u").test(o)||Yt(o,r)?"":o.slice(0,500)}function Qt(t){if(typeof t=="number")return t;let e=String(t??"").replace(/[\s'’]/g,"");if(!/^\d[\d.,]*$/.test(e))return NaN;let n=Math.max(e.lastIndexOf("."),e.lastIndexOf(","));if(n<0)return Number(e);let r=e[n];return!e.includes(r==="."?",":".")&&(e.indexOf(r)!==n||e.length-n===4)?Number(e.replace(/[.,]/g,"")):+`${e.slice(0,n).replace(/[.,]/g,"")}.${e.slice(n+1)}`}var nn=new Set(["EUR","BRL","ARS","CLP","COP","IDR","TRY","DKK","NOK","SEK","PLN","CZK","HUF","RON","RUB","UAH","VND"]);function gt(t,e){let n=Number.isInteger(Math.round(t*100)/100)?0:2,r=new Intl.NumberFormat("en-US",{...e&&{style:"currency",currency:e},minimumFractionDigits:n,maximumFractionDigits:2}).format(t);return!e||!nn.has(e)?r:r.replace(/[.,]/g,o=>o==="."?",":".")}function ht(t,e){let n=Qt(t);if(!Number.isFinite(n)||n<=0)return;let r=x(e).toUpperCase();try{if(r)return gt(n,r)}catch{}return gt(n)}function U(t){let e=x(t).match(/([$€£¥]|US \$)\s?(\d(?:[\d,.]*\d)?)/);if(!e)return;if(e[1]==="\u20AC")return e[0];let n=Qt(e[2]);return Number.isFinite(n)?e[1]+gt(n):void 0}var te=[{host:"uline.com",id:[/\/Product\/Detail\/([^/]+)/i],title:["h1"]}];function $(t,e){for(let n of t?.id??[])if(n instanceof RegExp){let r=e.pathname.match(n)?.[1];if(r)return r}else if(!n.path||n.path.test(e.pathname)){let r=e.searchParams.get(n.param);if(r)return r}return null}var rn=["dialog[open]",'[role="dialog"]','[aria-modal="true"]','[class*="modal" i]','[class*="drawer" i]','[class*="overlay" i]','[class*="popup" i]','[class*="quick-view" i]','[class*="quickview" i]'].join(", "),on='dialog[open], [role="dialog"], [aria-modal="true"]',wt='h1, h2, [itemprop="name"], [class*="title" i]',yt='[itemprop="price"], [class*="price" i]',sn='button, input[type="submit"], input[type="button"], [role="button"]',ee={width:280,height:180};function re(t){let e=t.getBoundingClientRect();return e.width>=ee.width&&e.height>=ee.height}function an(t,e){let n=t.getBoundingClientRect(),[r,o]=[e.innerWidth/2,e.innerHeight/2];return n.left<=r&&r<=n.right&&n.top<=o&&o<=n.bottom}function cn(t,e){for(let n=t;n&&n!==t.ownerDocument.body;n=n.parentElement)if(e.getComputedStyle(n).position==="fixed")return!0;return!1}function ne(t,e){return!re(t)||!an(t,e)||t.querySelector("main")?!1:t.matches(on)||cn(t,e)}function ln(t,e,n){return t.querySelector(wt)?[...t.querySelectorAll("a[href]")].some(o=>{try{return!!$(e,new URL(o.getAttribute("href"),n))}catch{return!1}})||[...t.querySelectorAll(sn)].some(o=>X(o)===o)||[...t.querySelectorAll(yt)].some(o=>!!U(x(o.textContent))):!1}function dn(t,e){let n=t.elementFromPoint?.(e.innerWidth/2,e.innerHeight/2),r=null;for(let o=n??null;o&&o!==t.body;o=o.parentElement)e.getComputedStyle(o).position==="fixed"&&(r=o);return r}function oe(t,e,n){let r=t.defaultView;if(!r)return null;if(n?.overlay&&!$(n,e)){let a=b(t,n.overlay).find(re);if(a)return a}let o=[...t.querySelectorAll(rn)].filter(a=>ne(a,r)),i=dn(t,r);return i&&ne(i,r)&&o.push(i),o.reverse().find(a=>ln(a,n,e))??null}var un=/^(?:https?:\/\/schema\.org\/)?(?:Product|ProductGroup|IndividualProduct)$/,ce=["sku","productID","productGroupID","mpn","gtin","gtin13","gtin12","gtin14","gtin8"],k=(t,e)=>t.querySelector(`meta[property="${e}"], meta[name="${e}"]`)?.getAttribute("content")??void 0;function*J(t){if(Array.isArray(t))for(let e of t)yield*J(e);else t&&typeof t=="object"&&(yield t,yield*J(t["@graph"]),yield*J(t.mainEntity))}var F=t=>Array.isArray(t)?t[0]:t,mn=t=>{let e=F(t);return typeof e=="string"?e:e?.url};function le(t){let e=F(t.offers),n=Array.isArray(t.hasVariant)?t.hasVariant:[],r=e?null:F(n)?.offers&&F(F(n).offers),o=e??r;return{name:x(t.name),ids:ce.map(i=>t[i]).filter(i=>typeof i=="string"||typeof i=="number").map(String),url:typeof t.url=="string"?t.url:t["@id"],price:o?.price??o?.lowPrice??o?.priceSpecification?.price,currency:o?.priceCurrency??o?.priceSpecification?.priceCurrency,image:mn(t.image),variants:n.map(i=>({...le(i),url:i.url??F(i.offers)?.url}))}}function pn(t){let e=r=>t.querySelector(`[itemprop="${r}"]`),n=r=>{let o=e(r);return o?.getAttribute("content")??(o?y(o):void 0)};return{name:x(n("name")),ids:ce.map(n).filter(r=>!!r),url:e("url")?.getAttribute("href")??e("url")?.getAttribute("content")??void 0,price:n("price"),currency:n("priceCurrency"),image:e("image")?.getAttribute("src")??e("image")?.getAttribute("content")??void 0,variants:[]}}var ie="",bt=[];function gn(t){let e=[...t.querySelectorAll('script[type="application/ld+json"]')],n=e.map(o=>o.textContent).join(`
`);if(n!==ie||!n){ie=n,bt=[];for(let o of e)try{for(let i of J(JSON.parse(o.textContent??"")))[i["@type"]].flat().some(s=>un.test(s))&&bt.push(le(i))}catch{}}let r=[...t.querySelectorAll('[itemscope][itemtype*="schema.org/Product"]')];return[...bt,...r.map(pn)].filter(o=>o.name)}var se=t=>new Set(t.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)??[]);function ae(t,e){let[n,r]=[se(t),se(e)],o=Math.min(n.size,r.size);return o?[...n].filter(a=>r.has(a)).length/o>=.6:!1}function j(t,e){if(!t)return!1;try{let n=r=>r.pathname.replace(/\/+$/,"");return n(new URL(t,e))===n(e)}catch{return!1}}var M=t=>t.querySelector('link[rel="canonical"]')?.getAttribute("href")??void 0;function de(t,e,n){let r=M(t),o=gn(t).filter(i=>j(i.url,e)||!!r&&j(i.url,new URL(r,e))||n.some(a=>ae(i.name,a)));return o.length&&o.every(i=>ae(i.name,o[0].name))?o[0]:null}function ue(t,e){let n=a=>{try{return new URL(a.url??"",e).searchParams}catch{return new URLSearchParams}},r=t.variants.filter(a=>[...n(a)].some(([s,c])=>e.searchParams.get(s)===c)),o=t.variants.filter(a=>!n(a).size&&j(a.url,e)),i=r.length?r:o;return i.length===1?i[0]:void 0}var fn=/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:cart|checkout|search|login|signin|sign-in|account|orders?|wishlist)(?:[/.]|$)/i,hn=/^(?:access (?:to this page has been )?denied|forbidden|(?:\d{3} )?error(?: page)?|(?:page|product|item)?\s*(?:was )?not found|404|(?:page|product|item) (?:is )?(?:not |un|no longer )available|robot or human\??|are you (?:a )?(?:human|robot)\??|verify you are (?:a )?human|just a moment\.*|attention required!?|something went wrong\.?|security check|pardon our interruption\.*|oops\b.*|whoops\b.*|sorry,? we(?:'|’)?re unable\b.*)$/i,wn='[itemprop="price"], [class*="price" i], [id*="price" i]',yn='button, input[type="submit"], input[type="button"], [role="button"]';function bn(t){let e=Y.find(n=>n.matches(t));return e?.profile?e.profile:te.find(n=>n.host&&(t.hostname===n.host||t.hostname.endsWith(`.${n.host}`)))}function In(t,e){return t?.store?Xt(t.store):q(e)}function we(t,e,n){let r=e.marketplace.split(".").at(-2)??"",o=[e.name,r],i=t&&k(t,"og:site_name");return i&&i.length>=4&&o.push(i),a=>Jt(a,o,n?.junk)}var xn=t=>[...t.querySelectorAll("h1")].map(e=>x(y(e))).filter(Boolean);function En(t,e){let n=t.defaultView?.performance?.getEntriesByType?.("navigation")?.[0];return!!n&&n.name===e.href&&(n.responseStatus??0)>=400}function kn(t,e){let n=r=>hn.test(r.split(/\s[-|–—]\s|\s:\s/)[0].trim());return n(x(t.title))||!!e.length&&e.every(n)}function A(t,e){if(!e)return null;let n=x(e);return t.productIdPattern.test(n)?n:t.productIdPattern.test(n.toUpperCase())?n.toUpperCase():null}function K(t,e,n){if(!e)return null;try{return $(t,new URL(e,n))}catch{return null}}function Pn(t,e,n){let r=$(n,e);return r||!n?.idInPageLinks?r:n.listParam&&e.searchParams.has(n.listParam)?null:K(n,M(t),e)??K(n,k(t,"og:url"),e)}function Sn(t,e,n,r){if(!r?.idOnPage||!r.idPages?.some(i=>i.test(e.pathname)))return null;let o=ut(t,r.idOnPage);return o?Lt(y(o)).map(i=>A(n,i)).find(Boolean)??null:null}function ye(t,e){try{let n=new URL(t,e).pathname.replace(/\.[a-z]{2,5}$/i,"").replace(/[^A-Za-z0-9_-]+/g,"-").replace(/^-+|-+$/g,"");return n?n.slice(-80).replace(/^-+/,""):null}catch{return null}}var be=t=>t.trim().replace(/[^A-Za-z0-9_-]+/g,"-");function v(t,e,n){for(let r of e??[])for(let o of b(t,r)){let i=n(o);if(i)return{el:o,value:i}}return null}function Ie(t,e){return Nt(t,e).map(r=>x(y(r.tagName==="SELECT"?r.selectedOptions[0]:r))).filter(r=>r&&!/^-?\s*select/i.test(r)).join(" \xB7 ")||void 0}var xe=t=>t.getAttribute("src")||t.getAttribute("data-old-hires")||t.getAttribute("content")||"",Ee=t=>U(t.getAttribute("content")??R(t));function $n(t,e,n){if(!n)return"";for(let r of t.querySelectorAll("script:not([src])")){let o=r.textContent??"";if(!o.includes(e))continue;let i=o.match(n)?.[1];if(i)try{return JSON.parse(i)}catch{}}return""}function An(t,e,n,r){let o=k(t,"og:url");return!o||(r?.id?K(r,o,e)===n:j(o,e))?k(t,"og:title")??"":""}function me(t){return t?ht(t.price,t.currency):void 0}function Tn(t,e,n,r){let o=xn(t);if(En(t,e))return null;let i=de(t,e,o);if(!i&&kn(t,o))return null;let a=we(t,n,r),s=Sn(t,e,n,r)??A(n,Pn(t,e,r));if(r?.store){if(!s)return null;let p=r.selectedId?A(n,ut(t,r.selectedId)?.value):null;return fe(t,e,n,r,p??s,i,a)}if(fn.test(e.pathname))return null;let c=i?ue(i,e):void 0,l=i&&[...c?.ids??[],...i.ids].map(be).find(p=>A(n,p)),m=M(t),u=s??l??ye(m??e.href,e);if(!u||!A(n,u))return null;let f=!!s&&!!a(o[0]),d=(k(t,"og:type")??"").toLowerCase(),h=pe(t)||ge(t)>0,P=(d==="product"||d==="product.item")&&!!a(o[0])&&h,_=!!a(o[0])&&pe(t)&&ge(t)===1;return!f&&!i&&!P&&!_?null:fe(t,e,n,r,u,i,a,c)}var pe=t=>[...t.querySelectorAll(wn)].some(e=>!!U(e.textContent??"")),ge=t=>[...t.querySelectorAll(yn)].filter(e=>X(e)===e).length;function fe(t,e,n,r,o,i,a,s){let c=v(t,r?.title,h=>a(y(h))),l=[...t.querySelectorAll("h1")].find(h=>a(y(h))),m=c?.value||a(i?.name)||a(An(t,e,o,r))||a($n(t,o,r?.titleInScript))||(l&&!r?.title?a(y(l)):"")||(r?.titleInDocument?a(t.title):"");if(!m)return null;let u=ht(k(t,"product:price:amount")??k(t,"og:price:amount"),k(t,"product:price:currency")??k(t,"og:price:currency")),f=v(t,r?.image,xe)?.value??s?.image??i?.image??k(t,"og:image"),d={variant:Ie(t,r?.variant)||(s&&s.name!==i?.name?x(s.name):"")||void 0,priceText:v(t,r?.price,Ee)?.value??me(s)??me(i)??u,imageUrl:f?st(new URL(f,e).href,n):void 0,url:Rn(t,e,n)};return{product:at(n,o,m,d)}}function Rn(t,e,n){let r=M(t);try{if(r&&n.matches(new URL(r,e)))return new URL(r,e).href}catch{}return e.href}function Ln(t,e,n,r){let o=we(null,n,r),i=[...r?.title??[],wt],a=v(t,i,f=>o(y(f)));if(!a)return null;let s=[...t.querySelectorAll("a[href]")].map(f=>f.getAttribute("href")),c=a.el.closest("a")?.getAttribute("href")??a.el.querySelector("a")?.getAttribute("href"),l,m;if(r?.id){let d=[...new Set(s.map(h=>A(n,K(r,h,e))))].filter(Boolean);l=A(n,K(r,c,e))??(d.length===1?d[0]:null)??A(n,$(r,e))}else{let f=v(t,['[itemprop="sku"]',"[data-sku]","[data-product-id]"],P=>P.getAttribute("content")??P.getAttribute("data-sku")??P.getAttribute("data-product-id")??y(P)),d=[...new Set(s.filter(P=>/\/(?:products?|p|item|dp)\//i.test(P)))];m=c??(d.length===1?d[0]:void 0);let h=f?be(f.value):m?ye(m,e):null;l=A(n,h)}if(!l)return null;let u=v(t,[...r?.image??[],"img"],xe)?.value;return{product:at(n,l,a.value,{variant:Ie(t,r?.variant),priceText:v(t,[...r?.price??[],yt],Ee)?.value,imageUrl:u?st(new URL(u,e).href,n):void 0,url:m?new URL(m,e).href:e.href})}}function ke(t,e){let n=bn(e),r=In(n,e);if(!r)return null;let o=oe(t,e,n),i=o?Ln(o,e,r,n):Tn(t,e,r,n);return Un(r.id,o,i),i}var he="";function Un(t,e,n){try{if(globalThis.localStorage?.getItem("oqmDebug")!=="1")return}catch{return}let r=JSON.stringify({store:t,overlay:!!e,product:n?.product??null});r!==he&&(he=r,console.log("[OQM] item page:",r,e??""))}var Pe=t=>/^(?:inline|$)/.test(t.ownerDocument.defaultView?.getComputedStyle(t).display??""),vn=t=>(R(t).match(/[$€£¥]/g)??[]).length;function xt(t,e="text"){if(e==="image")return t.matches("img")?t:t.querySelector("img")??t;if(e==="number")return t.matches("input, select")?t:t.querySelector("input, select")??t;let n=t.ownerDocument.body;if(e==="price"){let o=t;for(let i=t.parentElement,a=0;i&&i!==n&&a<6;a++){let s=R(i);if(s.length>40||vn(i)>1||/[a-z]{4,}/i.test(s))break;U(s)&&(o=i),i=i.parentElement}return o}if(!Pe(t))return t;let r=t.parentElement;for(;r&&r!==n&&Pe(r);)r=r.parentElement;return r&&r!==n&&y(r).length<=300?r:t}var Nn=["id","data-testid","data-test","data-test-id","data-automation-id","data-selector","data-qa","data-hook","data-pl","data-component-type","itemprop","name","aria-label"],_n=6,$e=4;function Se(t){return t.length>0&&t.length<=60&&!/\d{3,}/.test(t)&&!/[:{}()]/.test(t)&&!/^(?:css|sc|jsx|emotion|styled)-/i.test(t)&&!/^(?=[a-z]*\d)[a-z0-9]{5,}$/i.test(t)&&!/[-_](?=[a-z]*\d)[a-z0-9]{4,}$/i.test(t)}function It(t){return t.includes("'")?t.includes('"')?`concat('${t.split("'").join(`', "'", '`)}')`:`"${t}"`:`'${t}'`}var S=t=>t.tagName.toLowerCase().replace(/[^a-z0-9-]/g,"")||"*";function N(t){let e=[];for(let n of Nn){let r=t.getAttribute(n);r&&Se(r)&&e.push(`@${n}=${It(r)}`)}for(let n of(t.getAttribute("class")??"").split(/\s+/))n.length>=3&&Se(n)&&e.push(`contains(concat(' ',normalize-space(@class),' '),${It(` ${n} `)})`);return e}function Ae(t,e=t.ownerDocument){let n=e===t.ownerDocument?"//":".//",r=S(t),o=N(t),i=o.map(d=>`${n}${r}[${d}]`),a=t.parentElement;for(let d=0;a&&d<$e&&a!==e;d++,a=a.parentElement)for(let h of N(a).slice(0,2))i.push(`${n}${S(a)}[${h}]//${r}`),o[0]&&i.push(`${n}${S(a)}[${h}]//${r}[${o[0]}]`);let s=t.previousElementSibling,c=s?y(s):"";s&&/^[^\d]{2,30}$/.test(c)&&/[a-z]/i.test(c)&&i.push(`${n}${S(s)}[normalize-space()=${It(c)}]/following-sibling::${r}[1]`);let l=`${n}${r}`;b(e,l).length===1&&i.push(l);let m=d=>b(e,d)[0]===t,u=[...new Set(i)].filter(m);u.length||(u=Dn(t,e,n).filter(m));let f=d=>b(e,d).length;return u.map((d,h)=>({xpath:d,i:h,n:f(d)})).sort((d,h)=>+(d.n>1)-+(h.n>1)||d.i-h.i).slice(0,_n).map(({xpath:d})=>d)}function Dn(t,e,n){let r=S(t),o=t.parentElement;for(let i=0;o&&i<$e&&o!==e;i++,o=o.parentElement){let a=N(o)[0];if(!a)continue;let s=`${n}${S(o)}[${a}]`,c=b(e,`${s}//${r}`).indexOf(t)+1;if(c)return[`(${s}//${r})[${c}]`]}return[]}function Te(t,e){let n=new Set;for(let u=e;u;u=u.parentElement)n.add(u);let r=t,o=t.parentElement;for(;o&&!n.has(o);)r=o,o=o.parentElement;if(!o||r===t||n.has(r))return{rows:[],rowA:null};let i=e;for(;i.parentElement!==o;)i=i.parentElement;let a=t.ownerDocument,s=S(r)===S(i)?S(r):"*";return{rows:[...N(r).filter(u=>N(i).includes(u)).map(u=>`//${s}[${u}]`),...N(o).slice(0,2).map(u=>`//${S(o)}[${u}]/${s}`)].filter(u=>{let f=b(a,u);return f.includes(r)&&f.includes(i)&&f.length<=200}).slice(0,3),rowA:r}}function Re(t,e){for(let n=t;n&&n!==t.ownerDocument.body;n=n.parentElement){let r=[...n.querySelectorAll("a[href]"),...n.matches("a[href]")?[n]:[]].filter(e).map(i=>i.getAttribute("href"));if(new Set(r).size>1)break;let o=r.length?Cn(n):[];if(o.length)return{line:n,xpaths:o}}return null}function Cn(t){let e=S(t);return N(t).map(n=>`//${e}[${n}]`).filter(n=>b(t.ownerDocument,n).includes(t)).slice(0,3)}var Et="oqm-teach",Le=globalThis;function H(t,e="text"){if(!t)return"";if(e==="image"){let o=t.matches("img")?t:t.querySelector("img");return o?.getAttribute("src")||o?.getAttribute("data-src")||""}let n=t;return(t.matches("input, select")?n.value:e==="price"?R(t):y(t)).slice(0,200)}function ve(t,e){if(!t?.length)return document;let n=t.flatMap(r=>b(document,r));return(e?n.find(r=>r.contains(e)):n[0])??document}function On(t){let e={id:(t??[]).map(lt)};return n=>{try{let r=new URL(n.getAttribute("href")??"",location.href);return r.hostname===location.hostname&&!!$(e,r)}catch{return!1}}}function Fn(t){let e=r=>{let o=r.pathname.split("/").filter(Boolean);return`${r.hostname} ${o.length} ${o[0]??""}`},n=e(new URL(t.getAttribute("href")??"",location.href));return r=>{try{return e(new URL(r.getAttribute("href")??"",location.href))===n}catch{return!1}}}function Ne(){let t=document.createElement("div");t.id=Et;let e=t.attachShadow({mode:"closed"}),n=document.createElement("style");n.textContent=":host{all:initial}div{position:fixed;pointer-events:none;z-index:2147483647}.hover{outline:3px solid #b35e28;background:#b35e2822;border-radius:3px}.done{outline:3px solid #4e7a32;background:#94b17b33;border-radius:3px}.banner{top:12px;left:50%;transform:translateX(-50%);padding:10px 16px;border-radius:10px;background:#101115;color:#fefbf8;font:600 14px/1.4 system-ui;box-shadow:0 6px 24px #0005;max-width:90vw}";let r=document.createElement("div");r.className="banner";let o=document.createElement("div");o.className="hover",e.append(n,o,r),document.documentElement.append(t);let i=(a,s)=>{let c=s?.getBoundingClientRect();a.hidden=!c,c&&Object.assign(a.style,{left:`${c.left}px`,top:`${c.top}px`,width:`${c.width}px`,height:`${c.height}px`})};return{say:a=>r.textContent=`OQM: ${a} \xB7 Esc to cancel`,hover:a=>i(o,a),keep:a=>{let s=document.createElement("div");s.className="done",e.append(s),i(s,a)},remove:()=>t.remove()}}var zn="*{user-select:text!important;-webkit-user-select:text!important;-webkit-user-drag:none!important}",Q=null;function Ue(t,e,n=!1){Q?.();let r=Ne(),o=[];r.say(t[0]);let i=document.createElement("style");return i.textContent=zn,n&&(document.documentElement.append(i),getSelection()?.removeAllRanges()),new Promise(a=>{let s=p=>{let w=p.composedPath()[0];return w instanceof Element&&!w.closest(`#${Et}`)?w:null},c=null,l=p=>{let w=s(p);if(w===c)return;c=w;let D=w&&e?e.shape(w):w;if(r.hover(D),D&&e){let C=e.value(D).slice(0,60);r.say(`${t[o.length]}${C?` \xB7 will pick: ${C}`:""}`)}},m=p=>{!p.isTrusted||!s(p)||((!n||p.type==="click"||p.type==="dragstart")&&p.preventDefault(),p.stopImmediatePropagation())},u=p=>{let w=s(p);if(!(!p.isTrusted||!w)){if(m(p),o.push(w),r.keep(w),o.length<t.length)return void r.say(t[o.length]);_({els:o,text:""})}},f=p=>{m(p);let w=getSelection(),D=w?.toString().trim()??"";if(!w?.rangeCount||!D)return;let C=w.getRangeAt(0).commonAncestorContainer,tt=C instanceof Element?C:C.parentElement;if(w.removeAllRanges(),!tt||tt.closest(`#${Et}`))return;let kt=Pt=>{Pt.preventDefault(),Pt.stopImmediatePropagation()};document.addEventListener("click",kt,{capture:!0,once:!0}),setTimeout(()=>document.removeEventListener("click",kt,!0),500),_({els:[tt],text:D.slice(0,200)})},d=p=>{p.key==="Escape"&&_(null)},h=["pointerdown","mousedown","pointerup","dragstart"],P=n?f:m;function _(p){document.removeEventListener("mousemove",l,!0),document.removeEventListener("click",u,!0),document.removeEventListener("keydown",d,!0),document.removeEventListener("mouseup",P,!0);for(let w of h)document.removeEventListener(w,m,!0);r.remove(),i.remove(),Q=null,a(p)}Q=()=>_(null),document.addEventListener("mousemove",l,!0),document.addEventListener("click",u,!0),document.addEventListener("keydown",d,!0),document.addEventListener("mouseup",P,!0);for(let p of h)document.addEventListener(p,m,!0)})}async function Hn(t){let e=On(t.idRules);if(t.what==="row"){let c=await Ue([t.prompt,"Now click a different product in the list"]);if(!c)return null;let{rows:l}=Te(c.els[0],c.els[1]),m=l[0]?b(document,l[0]).length:0;return{xpaths:l,count:m}}let n=t.kind,r=t.what==="element"&&n!=="image",o=await Ue([r?`${t.prompt}, or highlight just the part you want`:t.prompt],t.what==="element"?{shape:c=>xt(c,n),value:c=>H(c,n)}:void 0,r);if(!o)return null;let[i]=o.els;if(t.what==="line"){let c=t.idRules?.length?null:i.closest("a[href]");if(!t.idRules?.length&&!c)return{xpaths:[],value:"",link:""};let l=Re(i,c?Fn(c):e),m=c?new URL(c.getAttribute("href")??"",location.href).href:void 0;return l?{xpaths:l.xpaths,value:H(l.line).slice(0,80),link:m}:{xpaths:[],value:"",link:m}}let a=[];for(let c=i;c&&c!==document.body;c=c.parentElement)a.push(c);let s=o.text?i:xt(i,t.kind);return z={chain:a,at:Math.max(0,a.indexOf(s)),request:t,text:o.text},a.includes(s)||a.unshift(s),_e()}var z=null;function qn(t,e,n){let r=o=>o.replace(/\s+/g,"");return n==="price"&&r(y(t))===r(e)?H(t,n):e}function _e(){let{chain:t,at:e,request:n,text:r}=z,o=t[e],i=ve(n.scope,o),a=i===document||i.contains(o);jn(o);let s=o.parentElement;for(;s&&s!==document.body&&y(s)===y(o);)s=s.parentElement;return{xpaths:a?Ae(o,i):[],value:r&&e===0?qn(o,r,n.kind):H(o,n.kind),context:y(s??o).slice(0,200),wider:e<t.length-1,narrower:e>0}}function Bn(t){if(!z)throw new Error("Pick something first.");return z.at=Math.min(z.chain.length-1,Math.max(0,z.at+t)),_e()}function jn(t){let e=Ne();e.keep(t),setTimeout(e.remove,1500)}function Mn(t){let e={};for(let[n,r]of Object.entries(t.fields)){let o=ve(r.scope),i=r.xpaths.filter(a=>H(b(o,a)[0]??null,r.kind));e[n]={worked:i,value:i[0]?H(b(o,i[0])[0],r.kind):""}}return e}function Kn(){let t=null;try{t=ke(document,new URL(location.href))?.product??null}catch{}return{url:location.href,siteName:k(document,"og:site_name")??"",auto:t&&{title:t.title,price:t.priceText??""}}}Le.oqmTeach||(Le.oqmTeach=!0,chrome.runtime.onMessage.addListener((t,e,n)=>{if(t?.type==="TEACH_PAGE")return void n({ok:!0,data:Kn()});if(t?.type==="TEACH_CHECK")return void n({ok:!0,data:Mn(t)});if(t?.type==="TEACH_STOP")return void Q?.();if(t?.type==="TEACH_ADJUST")try{return void n({ok:!0,data:Bn(t.step===-1?-1:1)})}catch(r){return void n({ok:!1,error:String(r.message)})}if(t?.type==="TEACH_PICK")return Hn(t).then(r=>n({ok:!0,data:r})).catch(r=>n({ok:!1,error:String(r?.message??r)})),!0}));})();
