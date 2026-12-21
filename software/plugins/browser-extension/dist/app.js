"use strict";(()=>{function N(e){let t=typeof e=="number"?String(e):e;if(typeof t!="string"||!/^(\d{8}|\d{12,14})$/.test(t)||!/[1-9]/.test(t))return;let r=t.padStart(14,"0");return[...r].reduce((s,o,c)=>s+Number(o)*(c%2?1:3),0)%10===0?r:void 0}var Ie=(e,t,r,n={})=>({source:e.id,marketplace:e.marketplace,productId:t,title:r.slice(0,500),quantity:null,...n,url:e.productUrl(t,n.url)});var F=e=>t=>new RegExp(`^\\d{${e}}$`).test(t)&&!!N(t);function Ut(e){return/^\d{9}[\dX]$/.test(e)?[...e].reduce((r,n,s)=>r+(n==="X"?10:Number(n))*(10-s),0)%11===0:!1}var $e=[{id:"upc",name:"UPC",identifier:"UPC_A",test:F(12)},{id:"ean13",name:"EAN",identifier:"EAN_13",test:e=>F(13)(e)&&!/^97[89]/.test(e)},{id:"ean8",name:"EAN-8",identifier:"EAN_8",test:F(8)},{id:"gtin14",name:"GTIN",identifier:"GTIN_14",test:F(14)},{id:"isbn13",name:"ISBN",identifier:"ISBN_13",test:e=>F(13)(e)&&/^97[89]/.test(e)},{id:"isbn10",name:"ISBN-10",identifier:"ISBN_10",test:Ut},{id:"asin",name:"ASIN",hosts:["amazon.com"],test:e=>/^B0[A-Z0-9]{8}$/.test(e)||Ut(e)},{id:"homedepot",name:"Internet #",hosts:["homedepot.com"],test:e=>/^\d{9}$/.test(e)},{id:"bestbuy",name:"SKU",hosts:["bestbuy.com"],test:e=>/^\d{7}$/.test(e)},{id:"newegg",name:"item #",hosts:["newegg.com"],test:e=>/^N82E\d{11}$/.test(e)||/^9SI[A-Z0-9]{10,13}$/.test(e)}];function Wn(e){let[,t,r,n,s]=e.match(/^([01])(\d{5})(\d)(\d)$/)??[];if(!t)return!1;let o=Number(n),c=o<=2?`${r.slice(0,2)}${n}0000${r.slice(2)}`:o<=4?`${r.slice(0,o)}00000${r.slice(o)}`:`${r}0000${n}`;return!!N(t+c+s)}var _t={UPC_A:{name:"UPC-A",example:"012345678905"},UPC_E:{name:"UPC-E",example:"01234565"},EAN_8:{name:"EAN-8",example:"96385074"},EAN_13:{name:"EAN-13",example:"4006381333931"},GTIN_14:{name:"GTIN-14",example:"10012345678902"},ISBN_10:{name:"ISBN-10",example:"0306406152"},ISBN_13:{name:"ISBN-13",example:"9780306406157"}},Ye=(e,t)=>e in _t?t.replace(/[\s-]/g,"").toUpperCase():t.trim();function Qt({type:e,value:t}){let r=_t[e];if(!r)return"";let n=Ye(e,t);return(e==="UPC_E"?Wn(n):e==="EAN_13"?F(13)(n):$e.find(o=>o.identifier===e).test(n))?"":`This isn't a valid ${r.name}. Check each digit, for example ${r.example}.`}var Te=e=>$e.find(t=>t.id===e);var qt=e=>/^\(*\.?\//.test(e.trim());var zn=1e5;function Vn(e){let t="";for(let r=0;r<e.length;r++){let n=e[r];if(n==='"'){let s=Kt(e,r);t+=e.slice(r,s),r=s-1}else if(n==="/"&&e[r+1]==="/"){for(;r<e.length&&e[r]!==`
`;)t+=" ",r++;t+=e[r]??""}else if(n==="/"&&e[r+1]==="*"){let s=e.indexOf("*/",r+2);if(s<0)throw new Error(`A /* comment is never closed (line ${Ht(e,r)}).`);t+=e.slice(r,s+2).replace(/[^\n]/g," "),r=s+1}else t+=n}try{return JSON.parse(Yn(t))}catch(r){let n=String(r.message).match(/position (\d+)/)?.[1],s=n?` (line ${Ht(t,Number(n))})`:"";throw new Error(`This is not valid JSON${s}. Check for a missing comma or quote.`)}}function Kt(e,t){for(let r=t+1;r<e.length;r++)if(e[r]==="\\")r++;else if(e[r]==='"')return r+1;return e.length}var Ht=(e,t)=>e.slice(0,t).split(`
`).length;function Yn(e){let t="";for(let r=0;r<e.length;r++)if(e[r]==='"'){let n=Kt(e,r);t+=e.slice(r,n),r=n-1}else e[r]===","&&/^\s*[}\]]/.test(e.slice(r+1,r+200))?t+=" ":t+=e[r];return t}function O(e,t=!1){if(typeof e!="string"||!e.trim())throw new Error("The store file is empty.");if(e.length>zn)throw new Error("The store file is too large.");let r=Vn(e),n=j(r,"The store file");if(!t){for(let a of["id","marketplace","reader"])if(a in n)throw new Error(`"${a}" can only be used by built-in stores. Remove it.`)}let s=j(n.productId,"productId"),o=y(s.onPage,"productId.onPage"),c={id:f(n.id,a=>Wt(a,"id",/^[a-z0-9]+$/)),marketplace:f(n.marketplace,a=>I(a,"marketplace")),reader:f(n.reader,a=>I(a,"reader")),name:I(n.name,"name"),hosts:Q(n.hosts,"hosts",jt),imageHosts:f(n.imageHosts,a=>Q(a,"imageHosts",jt)),productId:{label:f(s.label,a=>I(a,"productId.label")),type:f(s.type,a=>{let d=I(a,"productId.type");if(!Te(d))throw new Error(`productId.type must be one of: ${$e.map(l=>`"${l.id}"`).join(", ")}.`);return d}),pattern:f(s.pattern,a=>R(a,"productId.pattern")),example:f(s.example,a=>I(a,"productId.example")),fromUrl:o&&s.fromUrl===void 0?[]:Q(s.fromUrl,"productId.fromUrl",Ft),onPage:o,pages:o?Q(s.pages,"productId.pages",R):void 0,link:f(s.link,a=>Gt(a,"productId.link")),selected:f(s.selected,a=>Xe(a,"productId.selected")),inPageLinks:f(s.inPageLinks,a=>Bt(a,"productId.inPageLinks")),listParam:f(s.listParam,a=>I(a,"productId.listParam"))}};if(n.itemPage!==void 0){let a=j(n.itemPage,"itemPage");c.itemPage={title:y(a.title,"itemPage.title"),price:y(a.price,"itemPage.price"),image:y(a.image,"itemPage.image"),variant:y(a.variant,"itemPage.variant"),overlay:f(a.overlay,d=>Xe(d,"itemPage.overlay")),titleInScript:f(a.titleInScript,d=>R(d,"itemPage.titleInScript")),titleInDocument:f(a.titleInDocument,d=>Bt(d,"itemPage.titleInDocument")),junk:f(a.junk,d=>Q(d,"itemPage.junk",R))}}if(n.listings!==void 0){let a=j(n.listings,"listings");c.listings={rows:y(a.rows,"listings.rows"),title:y(a.title,"listings.title"),exclude:y(a.exclude,"listings.exclude")}}if(n.orders!==void 0){let a=j(n.orders,"orders"),d=l=>f(a[l],g=>Q(g,`orders.${l}`,Ft));c.orders={idPattern:R(a.idPattern,"orders.idPattern"),example:I(a.example,"orders.example"),link:f(a.link,l=>Gt(l,"orders.link")),cart:d("cart"),detail:d("detail"),idInUrl:d("idInUrl"),idInText:f(a.idInText,l=>R(l,"orders.idInText")),scope:y(a.scope,"orders.scope"),cartScope:y(a.cartScope,"orders.cartScope"),rows:y(a.rows,"orders.rows"),title:y(a.title,"orders.title"),price:y(a.price,"orders.price"),quantity:y(a.quantity,"orders.quantity"),image:y(a.image,"orders.image"),variant:y(a.variant,"orders.variant"),exclude:y(a.exclude,"orders.exclude")}}return c}function j(e,t){if(!e||typeof e!="object"||Array.isArray(e))throw new Error(`${t} must be an object: { ... }.`);return e}var f=(e,t)=>e==null?void 0:t(e);function I(e,t){if(typeof e!="string"||!e.trim()||e.length>2e3)throw new Error(`${t} must be some text in quotes.`);return e.trim()}function Bt(e,t){if(typeof e!="boolean")throw new Error(`${t} must be true or false.`);return e}function Wt(e,t,r){let n=I(e,t);if(!r.test(n))throw new Error(`${t} has the wrong format.`);return n}function Q(e,t,r){let n=Array.isArray(e)?e:[e];if(!n.length||n.length>50)throw new Error(`${t} needs at least one entry.`);return n.map((s,o)=>r(s,`${t}[${o}]`))}function R(e,t){let r=I(e,t);try{new RegExp(r)}catch{throw new Error(`${t} is not a valid pattern: ${r}`)}return r}function Xe(e,t){let r=I(e,t);if(typeof document<"u")try{qt(r)?document.evaluate(r,document,null,7,null):document.createDocumentFragment().querySelector(r)}catch{throw new Error(`${t} is not a valid XPath or CSS selector: ${r}`)}return r}var y=(e,t)=>f(e,r=>Q(r,t,Xe));function Ft(e,t){if(typeof e=="string")return R(e,t);let r=j(e,t);return{param:Wt(r.param,`${t}.param`,/^[\w.-]+$/),path:f(r.path,n=>R(n,`${t}.path`))}}function jt(e,t){let r=I(e,t).toLowerCase();if(!/^(?:\*\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(r))throw new Error(`${t} must be a website such as www.example.com.`);return r}function Gt(e,t){let r=I(e,t);if(!r.startsWith("https://"))throw new Error(`${t} must start with https://.`);return r}var Je="web_",Ze="named_",Ee=/^[A-Za-z0-9_-]{1,40}$/,Xn=/^(?:localhost|[\d.]+|\[.*\])$|\.(?:local|internal|lan|home|localhost)$/i,Jn=/(^|\.)(?:cdn\.shopify\.com|bigcommerce\.com|scene7\.com|cloudinary\.com|imgix\.net)$/,zt=e=>e.split(".").slice(-2).join("."),tt=e=>`${Je}${e.replaceAll(".","_")}`,rt=e=>Xn.test(e)||!e.includes("."),et=class{constructor(t){this.host=t;this.id=tt(t),this.marketplace=t,this.name=t,this.matchPatterns=[`https://${t}/*`,`https://www.${t}/*`]}id;marketplace;name;productIdLabel="product ID";productIdPattern=/^[A-Za-z0-9_-]{1,80}$/;orderIdPattern=Ee;examples={productId:"SKU-123",orderId:"1234567"};matchPatterns;imagePatterns=[];matches(t){return t.protocol==="https:"&&!t.username&&!t.password&&t.hostname.replace(/^www\./,"")===this.host}productUrl(t,r){try{let n=new URL(r??"");if(this.matches(n))return n.origin+n.pathname}catch{}return`https://${this.host}/`}orderUrl(){return`https://${this.host}/`}isImageHost(t){return zt(t)===zt(this.host)||Jn.test(t)}},ne=class{constructor(t){this.name=t;this.id=`${Ze}${encodeURIComponent(t)}`,this.marketplace=t}id;marketplace;productIdLabel="product ID";productIdPattern=/^[A-Za-z0-9_-]{1,80}$/;orderIdPattern=Ee;examples={productId:"SKU-123",orderId:"1234567"};matchPatterns=[];imagePatterns=[];matches(){return!1}productUrl(t,r){try{let n=new URL(r??"");if(G(n))return n.href}catch{}return""}orderUrl(){return""}isImageHost(){return!1}};function G(e){if(!(!e||e.protocol!=="https:"||e.username||e.password)&&!rt(e.hostname))return new et(e.hostname.replace(/^www\./,""))}function Oe(e){if(e.startsWith(Ze))try{return new ne(decodeURIComponent(e.slice(Ze.length)))}catch{return}if(e.startsWith(Je))return nt(e.slice(Je.length).replaceAll("_","."))}function nt(e){try{return G(new URL(`https://${e}/`))}catch{return}}var Vt=`// AliExpress. Search and cart pages use the custom reader in src/adapters/custom/aliexpress.ts,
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
`;var Yt=`// Amazon. Search, cart and order pages use the custom reader in src/adapters/custom/amazon.ts,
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
`;var Xt=`// eBay. Search, cart and order pages use the custom reader in src/adapters/custom/ebay.ts,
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
`;var Jt=`// Home Depot. Item pages are checked by hand, order pages are not; the product-link fallbacks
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
`;var Zt=`// Lowe's. Item pages are checked by hand, order pages are not; the product-link fallbacks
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
`;var er=`// Target. Item pages are checked by hand, order pages are not; the product-link fallbacks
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
`;var tr=`// Temu. Item pages are checked by hand, order pages are not. Temu's class names are generated,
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
`;var rr=`// Walmart. Item pages are checked by hand, order pages are not; the product-link fallbacks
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
`;var nr=[Yt,Xt,Jt,Zt,Vt,rr,er,tr].map(e=>O(e,!0));var sr="[A-Za-z0-9_-]{1,80}",or=e=>new RegExp(`^(?:${e})$`),as=e=>typeof e=="string"?new RegExp(e,"i"):{param:e.param,path:e.path?new RegExp(e.path,"i"):void 0},K=class{constructor(t){this.file=t;this.builtIn=!!t.id,this.home=t.hosts[0].replace(/^\*\./,"").replace(/^www\./,""),this.id=t.id??tt(this.home),this.marketplace=t.marketplace??this.home,this.name=t.name,this.productIdType=Te(t.productId.type),this.productIdLabel=t.productId.label??this.productIdType?.name??"product ID";let r=t.productId.pattern??sr,n=this.builtIn?or(r):new RegExp(`^(?=(?:${r})$)${sr}$`),s=this.productIdType;this.productIdPattern={test:c=>n.test(c)&&(!s||s.test(c))},this.orderIdPattern=t.orders?or(t.orders.idPattern):Ee,this.examples={productId:t.productId.example??"SKU-123",orderId:t.orders?.example??""},this.matchPatterns=[...new Set(t.hosts.map(c=>`https://${c}/*`))],this.imagePatterns=(t.imageHosts??[]).map(c=>`https://*.${c.replace(/^\*\./,"")}/*`);let o=t.itemPage??{};this.profile={store:this.id,id:t.productId.fromUrl.map(as),idOnPage:t.productId.onPage,idPages:t.productId.pages?.map(c=>new RegExp(c)),selectedId:t.productId.selected,idInPageLinks:t.productId.inPageLinks,listParam:t.productId.listParam,title:o.title,price:o.price,image:o.image,variant:o.variant,overlay:o.overlay,titleInScript:o.titleInScript?new RegExp(o.titleInScript):void 0,titleInDocument:o.titleInDocument,junk:o.junk?.map(c=>new RegExp(c,"i"))}}id;marketplace;name;productIdLabel;productIdPattern;productIdType;orderIdPattern;examples;matchPatterns;imagePatterns;profile;builtIn;home;matches(t){return t.protocol==="https:"&&!t.username&&!t.password&&this.ownsHost(t.hostname)}ownsHost(t){return this.file.hosts.some(r=>r.startsWith("*.")?t===r.slice(2)||t.endsWith(r.slice(1)):t===r)}productUrl(t,r){let n=this.file.productId.link;if(n)return n.replaceAll("{id}",encodeURIComponent(t));try{let s=new URL(r??"");if(this.matches(s))return s.origin+s.pathname}catch{}return`https://${this.home}/`}orderUrl(t){let r=this.file.orders?.link;return r?r.replaceAll("{id}",encodeURIComponent(t)):`https://${this.home}/`}isImageHost(t){return(this.file.imageHosts??[]).some(n=>{let s=n.replace(/^\*\./,"");return t===s||t.endsWith(`.${s}`)})||!this.builtIn&&!!nt(this.home)?.isImageHost(t)}};var w=nr.map(e=>new K(e)),st=w.length;function cs(e,t){e.splice(st,e.length,...t)}var ir=e=>cs(w,e.map(t=>new K(t))),Ce=()=>w.slice(st);function ar(e){let t=[];for(let r of Array.isArray(e)?e:[])try{t.push(D(O(r)).file)}catch{}return t}function D(e){let t=new K(e);for(let r of e.hosts){let n=r.replace(/^\*\./,""),s=new URL(`https://${n}/`),o=w.slice(0,st).find(c=>c.matches(s));if(o)throw new Error(`${n} is already built in, as ${o.name}. (Error FILE-06)`);if(rt(n))throw new Error(`${n} is a local network address, not an online store. (Error FILE-06)`)}for(let[r,n]of[["productId.link",e.productId.link],["orders.link",e.orders?.link]]){if(!n)continue;let s=null;try{s=new URL(n.replaceAll("{id}","x"))}catch{}if(!s||!t.matches(s))throw new Error(`${r} must be a link on one of this store's own websites. (Error FILE-06)`)}return t}function ot(e){let t=e.trim().replace(/\s+/g," ");if(/^https?:\/\//i.test(t)||/^[^\s/]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(t))try{let n=new URL(`https://${t.replace(/^https?:\/\//i,"")}`),s=new URL(`https://www.${n.hostname.replace(/^www\./,"")}/`);return w.find(o=>o.matches(n)||o.matches(s))??G(n)}catch{return}return w.find(n=>n.name.toLowerCase()===t.toLowerCase())??(t?new ne(t.slice(0,60)):void 0)}function se(e,t,r=""){let n=e.trim(),s=n.replace(/[\s#-]/g,"").toUpperCase(),o=0,c=r.replace(/[^-]/g,()=>s[o++]??"")+s.slice(o);return[n,n.toUpperCase(),s,c].find(d=>t.test(d))??n}function C(e){let t=w.find(r=>r.id===e)??Oe(String(e));if(!t)throw new Error(`The store "${String(e).slice(0,60)}" is no longer set up. Import its store file again on the Stores page. (Error PAGE-06)`);return t}var Me=e=>`${/^[aeiou]/i.test(e)?"an":"a"} ${e}`;var cr=["UPC_A","UPC_E","EAN_8","EAN_13","GTIN_14","ISBN_10","ISBN_13","GENERIC"];var ie={origin:"https://10.1.6.27",realm:"oqm",clientId:"oqm-browser-extension",database:"",purchaseBlock:""},it=e=>e.autoOpen!==!1,Ae={settings:{name:"Connection settings",keys:["settings"]},preferences:{name:"User preferences",keys:["autoOpen","sidebarSites","sidebarBlockedSites","fillNewItems","newItemDefaults","searchMenu","searchMenuSites","completedDays"]},inbox:{name:"Purchase inbox and purchase history",keys:["purchases"]},links:{name:"Product links",keys:["mappings","catalogCreates"]},stores:{name:"Added stores",keys:["storeFiles"]},history:{name:"Record of stock added",keys:["history"]}},dr=e=>e.searchMenu!==!1,at=e=>e.completedAt??e.capturedAt,W="greg@epic-breakfast-productions.tech";var Pe="The browser has not allowed the extension to contact this server. Try again and choose Allow when asked. (Error CONN-04)",Le={BULK:"Bulk",AMOUNT_LIST:"Amount List",UNIQUE_MULTI:"Unique - Multi",UNIQUE_SINGLE:"Unique - Single"},lr={BULK:"One amount per storage block, for loose things you measure or count together, like bolts, screws or mulch.",AMOUNT_LIST:"Several separate amounts in the same storage block, each with its own details such as condition, price or expiry date. Good for packaged food, or the same thing bought at different times.",UNIQUE_MULTI:"Many one-of-a-kind items, tracked one at a time with no amount, such as tools or devices with serial numbers.",UNIQUE_SINGLE:"Just one one-of-a-kind item, such as a favorite guitar, a special tool or a keepsake. It can be listed in several storage blocks, but only one is ever stored."},ur={name:"Item name (the product\u2019s name)",description:"Description",defaultPrice:"Default price (the store\u2019s price)",links:"Link to the product page",image:"Product picture",keywords:"Keywords",attributes:"Attributes (the product\u2019s specifications)"};var oe=e=>e.replace(/[\s-]/g,"").toUpperCase();var pr=(e,t)=>oe(e.split("#")[0])===oe(t.split("#")[0]),q=e=>Object.values(e).filter(t=>t.duplicate&&!A(t)&&e[t.duplicate.key??""]?.status!=="ignored");function hr(e,t){let r=Object.values(e).filter(o=>o.status!=="ignored"&&pr(o.key,t.key)).sort((o,c)=>o.capturedAt.localeCompare(c.capturedAt)),n=r.filter(o=>q(e).includes(o)),s=n.find(o=>!o.duplicate.key);return{orders:r,flagged:n,inOqm:s}}var A=e=>e.status==="done"||e.status==="ignored",H=e=>!!e.excluded||e.deliveryStatus==="received"||e.deliveryStatus==="cancelled";function mr(e){let t=ds(e);if(!t||t.username||t.password||t.search||t.hash||t.pathname!=="/"&&t.pathname!=="")throw new Error("Enter only the server address, for example https://10.1.6.27, with nothing after it. (Error CONN-05)");if(t.protocol!=="https:"&&!(t.protocol==="http:"&&["localhost","127.0.0.1"].includes(t.hostname)))throw new Error("The server address must start with https:// (http:// works only for a server on this computer). (Error CONN-06)");return t.origin}function ds(e){try{return new URL(String(e))}catch{return null}}var gr=[{label:"Order ID",value:e=>e.orderId},{label:"Store",value:(e,t)=>t.product.marketplace},{label:"Captured At",value:e=>e.capturedAt},{label:"Order Status",value:e=>e.status},{label:"Product",value:(e,t)=>t.product.title},{label:"Variant",value:(e,t)=>t.product.variant},{label:"Product ID",value:(e,t)=>t.product.productId},{label:"Quantity",value:(e,t)=>t.product.quantity},{label:"Price",value:(e,t)=>t.product.priceText},{label:"Delivery",value:(e,t)=>t.deliveryStatus},{label:"OQM Item ID",value:(e,t)=>t.itemId??t.mapping?.itemId},{label:"Skipped",value:(e,t)=>t.excluded?"yes":""},{label:"Product URL",value:(e,t)=>t.product.url},{label:"Order URL",value:e=>e.sourceUrl}];function fr(e){let t=e==null?"":String(e),r=/^[=+\-@\t\r]/.test(t)?`'${t}`:t;return/[",\r\n]/.test(r)?`"${r.replace(/"/g,'""')}"`:r}function ls(e){let t=n=>n.map(fr).join(","),r=e.flatMap(n=>n.lines.map(s=>t(gr.map(o=>o.value(n,s)))));return r.length?[gr.map(n=>fr(n.label)).join(","),...r].join(`\r
`):null}function br(e){let t=ls([...e].sort((o,c)=>c.capturedAt.localeCompare(o.capturedAt)));if(!t)return!1;let r="\uFEFF",n=URL.createObjectURL(new Blob([r+t],{type:"text/csv;charset=utf-8"})),s=document.createElement("a");return s.href=n,s.download=`oqm-purchase-inbox-${new Date().toISOString().slice(0,10)}.csv`,s.click(),setTimeout(()=>URL.revokeObjectURL(n),1e3),!0}var yr={CONN:"Reaching the OQM server",SIGN:"Signing in",OQM:"Answers from the OQM server",DB:"Databases",STOCK:"Stock and storage blocks",MATCH:"Matching store products to OQM items",UNSURE:"Stock changes that may not have happened",ORDER:"Orders and receipts",PAGE:"Store pages",FILE:"Files",IMG:"Product pictures",EXT:"The extension itself"},ae={"CONN-01":{title:"Can't reach the OQM server",why:"The extension sent a request to OQM and got no answer at all. This is almost always one of three things: you're not on the server's network or VPN, the server is down, or your browser doesn't trust the server's certificate yet.",fix:"Open the server's address in a normal browser tab. If you see \u201CYour connection is not private\u201D, install the certificate (see Certificate trouble). If the page doesn't load at all, connect to the VPN or ask your administrator whether the server is running."},"CONN-02":{title:"Can't reach the server at this address",why:"While checking your connection settings, the address gave no answer.",fix:"Check the server address for typos (it should look like https://10.1.6.27), connect to the server's network or VPN, and make sure the certificate is installed."},"CONN-03":{title:"Can't reach the sign-in service",why:"OQM signs people in through a separate service called Keycloak, on the same server. It did not answer.",fix:"Follow the steps for CONN-01. If the OQM website itself loads but sign-in does not, tell your administrator that Keycloak may be down."},"CONN-04":{title:"The browser was not allowed to contact the server",why:"Browsers ask before an extension may talk to a website. The request was declined, or the window was closed.",fix:"Try again and choose Allow when the browser asks. You can check this in your browser\u2019s extension details, under Site access."},"CONN-05":{title:"The server address isn't in the right form",why:"Only the start of the address is needed, without any page after it.",fix:"Enter just the server, such as https://10.1.6.27."},"CONN-06":{title:"The server address must start with https://",why:"Sign-in details are only sent over a secure connection. Plain http:// is allowed only for a server on this computer (localhost).",fix:"Change http:// to https:// at the start of the address."},"CONN-07":{title:"The OQM server took too long to answer",why:"The server did not reply within 12 seconds. It may be busy, or the network is slow.",fix:"Wait a minute and try again. If it keeps happening, tell your administrator."},"SIGN-01":{title:"You're not signed in",why:"Adding to or looking things up in OQM needs you to be signed in on this browser.",fix:"Open Connection settings and choose Log in."},"SIGN-02":{title:"Your sign-in has expired",why:"OQM no longer accepts the sign-in saved in this browser, usually because it expired or you signed out somewhere else.",fix:"Choose Log in again. Turn on \u201CStay signed in\u201D to be asked less often."},"SIGN-03":{title:"Your sign-in couldn't be renewed",why:"The extension tried to refresh your sign-in in the background and could not.",fix:"Choose Log in again."},"SIGN-04":{title:"The server expects a client secret",why:"The extension\u2019s client in Keycloak is set up to need a secret. The extension doesn\u2019t use one: you sign in with your own account.",fix:"Ask your OQM administrator to turn Client authentication off for the extension\u2019s client in Keycloak (see For administrators)."},"SIGN-06":{title:"The sign-in realm was not found",why:"The server answered, but it has no sign-in area (realm) with the name the extension uses. The address may point to a different server.",fix:"Check the server address. If it is right, tell your administrator."},"SIGN-07":{title:"The server isn't set up for this extension",why:"Keycloak does not allow sign-ins that return to this extension\u2019s address. Chrome, Brave and Opera share one address; Firefox has its own. The error message shows the one for this browser.",fix:"Send your administrator the redirect address from the error message, and ask them to allow it for the extension\u2019s client (see For administrators)."},"SIGN-08":{title:"The sign-in didn't finish",why:"The sign-in window was closed early, timed out, or returned something unexpected.",fix:"Choose Log in again and finish signing in on the window that opens."},"SIGN-09":{title:"The sign-in service refused the request",why:"Keycloak answered with an error. The message shows its HTTP code, which your administrator can look up.",fix:"Try again. If it keeps happening, send the error code and message to your administrator."},"SIGN-10":{title:"The sign-in service sent back something unexpected",why:"Keycloak answered, but without the sign-in token the extension needs.",fix:"Try again. If it keeps happening, tell your administrator."},"OQM-01":{title:"Your OQM account isn't allowed to do this",why:"You are signed in, but your account does not have permission for this database or action.",fix:"Ask your OQM administrator to give your account access (see For administrators), or choose another database."},"OQM-02":{title:"OQM refused the change",why:"OQM checked what was sent and did not accept it. The message says which step was refused, and OQM\u2019s own reason when it gives one.",fix:"Read the reason, change the field it names, and try again. If OQM couldn\u2019t read what was sent, the extension and this version of OQM don\u2019t agree on its format: send feedback with the message and the product."},"OQM-03":{title:"OQM couldn't find it",why:"The item, storage block or database no longer exists in OQM. Someone may have deleted or merged it.",fix:"Refresh, then choose it again."},"OQM-04":{title:"The OQM server had a problem",why:"OQM itself failed while handling the request (an HTTP 500-range error). It is not something you did.",fix:"Wait a few minutes and try again. If it keeps happening, send the error code to your administrator."},"OQM-05":{title:"OQM gave an unexpected answer",why:"OQM answered with an HTTP error code the extension does not expect.",fix:"Try again. If it keeps happening, send the message to your administrator."},"OQM-06":{title:"OQM's answer couldn't be read",why:"Something answered, but not in the form OQM uses. A login page or proxy may be in the way.",fix:"Check the server address, then try again."},"OQM-07":{title:"This database has too many items to check",why:"To find a product by its codes, the extension reads the whole database, up to 5,000 items.",fix:"Use Search OQM to find the item by name instead."},"OQM-08":{title:"That OQM ID isn't valid",why:"An item or storage block ID was missing or damaged, usually because a list was out of date.",fix:"Refresh, then choose the item or storage block again."},"DB-01":{title:"No database chosen",why:"OQM keeps items in separate databases, and this needs to know which one.",fix:"Choose a database in the sidebar\u2019s quick settings (the gear) or in Connection settings."},"DB-02":{title:"That database name isn't valid",why:"Database names use only letters, digits, dots, underscores and hyphens.",fix:"Choose the database from the list instead of typing it."},"DB-03":{title:"Your connection settings changed",why:"The server or database changed while this was open, so the list on screen is out of date.",fix:"Refresh the sidebar (or the page) and try again."},"STOCK-01":{title:"Choose a storage block",why:"Stock is always stored somewhere in OQM: a storage block such as a shelf, bin or room.",fix:"Choose a storage block, or set the quantity to 0 to add the item without stock."},"STOCK-02":{title:"No storage block for the order",why:"Orders and receipts are added to the default storage block, or else to the one chosen for the order or receipt. Neither is chosen, no default database is chosen, or the order belongs to another database.",fix:"Choose a storage block on the order in the sidebar, above Add to OQM, or on the receipt. Or choose a default database, then a default storage block, in the sidebar\u2019s settings or on the Item management tab of Connection settings. Then try again."},"STOCK-04":{title:"A Unique - Single item can only hold one",why:"Unique - Single items are for one-of-a-kind things. OQM allows only one stored item for them.",fix:"Add 1, or remove the stored item in OQM first. For several, use a Unique - Multi item."},"MATCH-01":{title:"Several OQM items share this product\u2019s codes",why:"The product\u2019s UPC, store ID or model number is on more than one OQM item, so the extension can\u2019t tell which one is meant.",fix:"In OQM, merge the duplicate items or remove the code from all but one, then refresh."},"MATCH-02":{title:"These codes already belong to another item",why:"You chose to link the product to one OQM item, but its codes are already on a different one.",fix:"Use the item that already has the codes, or remove them from it in OQM first."},"MATCH-03":{title:"This item may already have been created",why:"An earlier attempt to create the item may have reached OQM even though no answer came back.",fix:"Search OQM for the item and link it, instead of creating it again."},"UNSURE-01":{title:"A stock change may or may not have reached OQM",why:"The connection dropped while stock was being added or removed, so the extension can\u2019t tell whether OQM saved it. It stops rather than risk counting it twice.",fix:"Check the stored amount in OQM, then answer the question shown: Yes if the change is there, No if it is not. See the section on this below."},"UNSURE-02":{title:"Answer the stock question first",why:"This line has a stock change with an unknown outcome (UNSURE-01).",fix:"Answer whether the stock reached OQM, then edit the line."},"ORDER-01":{title:"That order or line is no longer saved",why:"It was removed or cleared, possibly in another tab.",fix:"Refresh the page."},"ORDER-02":{title:"This order has already been handled",why:"The order was already imported or ignored.",fix:"Nothing to do. Refresh to see its current state."},"ORDER-03":{title:"This line can't be changed",why:"Its stock is already in OQM.",fix:"Change it in OQM directly, or mark the line cancelled to take its stock back out."},"ORDER-04":{title:"Some products still need matching",why:"Every line of an order must be linked to an OQM item, set to create a new one, or skipped.",fix:"Open the lines marked as needing attention and choose for each."},"ORDER-05":{title:"This order needs review",why:"Orders are only added to OQM after you confirm them.",fix:"Review the order, check the quantities and approve it."},"ORDER-06":{title:"Import this line first",why:"Delivery status only changes stock that is already in OQM.",fix:"Import the order, then change the line\u2019s delivery status."},"ORDER-07":{title:"The receipt is incomplete",why:"A receipt needs an order number and at least one product, and the page did not show both.",fix:"Open the order\u2019s detail page on the store and try again, or add the receipt by hand."},"ORDER-08":{title:"This order is being added to OQM",why:"Items can\u2019t be taken out of an order while its stock is being written to OQM.",fix:"Wait a moment, refresh, and try again."},"ORDER-09":{title:"Orders have the same number",why:"The order number was already entered in this browser, or is on stock already in OQM. Adding it could count the stock twice.",fix:"In the purchase inbox, click the trash can on any copy you want to delete, then choose Save changes. Nothing is added or deleted until you save."},"PAGE-01":{title:"Open the sidebar from the toolbar",why:"Browsers only let the sidebar open after a click on the extension.",fix:"Click the extension\u2019s toolbar button."},"PAGE-02":{title:"This page isn\u2019t a supported store page",why:"Only the main page of a store the extension knows can send it products or orders.",fix:"Reload the page. To read a new store, use Teach this store in the sidebar."},"PAGE-03":{title:"The page\u2019s information didn\u2019t check out",why:"The page sent a product or receipt that doesn\u2019t match the page itself, or is not in the form the store uses. The store may have changed its website.",fix:"Reload the page and try again. If it keeps happening on this store, use Can't read an item? in the sidebar to report it."},"PAGE-04":{title:"The same product appears twice on the receipt",why:"The extension won\u2019t guess how to combine repeated rows.",fix:"Add the receipt by hand with the right quantities."},"PAGE-05":{title:"The order couldn\u2019t be saved",why:"The store page sent the order, but the extension did not save it.",fix:"Reload the store page and try again."},"PAGE-06":{title:"Unknown store",why:"The product came from a store that is no longer set up, for example a removed store file.",fix:"Import the store file again on the Stores page."},"FILE-01":{title:"This CSV is missing columns",why:"Import Purchase Inbox reads files in the form Export Purchase Inbox makes.",fix:"Export from the extension, edit that file, and import it. Keep the header row."},"FILE-02":{title:"Nothing to import in this CSV",why:"The file has its columns, but no rows the extension could read.",fix:"Check that the file has rows under its header row."},"FILE-03":{title:"That file isn't an OQM backup",why:"Restore only reads files made by Export backup.",fix:"Choose the .json file Export backup saved."},"FILE-04":{title:"Local order history is full",why:"The extension keeps up to 1,000 orders in this browser.",fix:"Export a backup, then clear completed history on the Local data page."},"FILE-05":{title:"Too many stores added",why:"There is a limit on how many store files can be added.",fix:"Remove a store you no longer use on the Stores page."},"FILE-06":{title:"That store file can't be used",why:"The file has a mistake, such as a missing comma or a field in the wrong form. The message names the field or line.",fix:"Fix what the message names. The store template explains every field."},"FILE-07":{title:"The store was not allowed on its website",why:"Adding a store asks the browser to let the extension read that website, and that was declined.",fix:"Add the store again and choose Allow."},"IMG-01":{title:"The product picture couldn't be downloaded",why:"The store did not send the picture. The item is saved without it.",fix:"Nothing is required. You can add a picture in OQM later."},"IMG-02":{title:"The product picture isn't a supported type",why:"OQM accepts JPEG, PNG, WebP and GIF pictures.",fix:"Nothing is required. Add a picture in OQM later if you want one."},"IMG-03":{title:"The product picture is too large",why:"Pictures over 10 MB are not saved.",fix:"Nothing is required. Add a smaller picture in OQM later."},"IMG-04":{title:"OQM didn't accept the product picture",why:"The picture was sent, but OQM did not return it as saved.",fix:"Nothing is required. Try adding the picture in OQM directly."},"EXT-01":{title:"Something went wrong",why:"An unexpected problem inside the extension. Details were written to the browser\u2019s console for developers.",fix:"Try again. If it keeps happening, turn the extension off and back on in your browser\u2019s extensions page, and use Send feedback, including the error code."},"EXT-02":{title:"The extension was updated",why:"A newer version was installed while this page was open, so it restarted.",fix:"Reopen the sidebar or page, then try again."},"EXT-03":{title:"The extension didn't respond",why:"Its background part stopped or was restarting.",fix:"Turn the extension off and back on in your browser\u2019s extensions page, then try again."},"EXT-04":{title:"Request blocked for safety",why:"Only the extension\u2019s own pages may make this request. Something else, such as another page or extension, tried to.",fix:"Reload the page. If it keeps happening, use Send feedback."}};function ce(e){return[...e.matchAll(/\(Error ([A-Z]+-\d{2})\)/g)].at(-1)?.[1]}var wr=()=>chrome.identity?.getRedirectURL?.()??`https://${chrome.runtime.id}.chromiumapp.org/`;function de(e=globalThis){if(e.browser?.runtime?.getBrowserInfo)return"Firefox";let t=e.navigator?.userAgentData?.brands?.map(n=>n.brand)??[],r=e.navigator?.userAgent??"";return e.opr||t.includes("Opera")||/ OPR\//.test(r)?"Opera":e.navigator?.brave||t.includes("Brave")?"Brave":t.includes("Microsoft Edge")||/ Edg\//.test(r)?"Edge":"Chrome"}function kr(e=de()){return e==="Firefox"?"about:addons":`${e==="Chrome"?"chrome":e.toLowerCase()}://extensions`}async function h(e,...[t]){let r=await chrome.runtime.sendMessage({type:e,...t});if(!r?.ok&&r?.error?.startsWith("Unknown operation"))throw chrome.runtime.reload(),new Error("The extension was updated and is restarting. Reopen it, then try again. (Error EXT-02)");if(!r?.ok)throw Object.assign(new Error(r?.error??`The extension didn't respond. Turn it off and back on at ${kr()}, then try again. (Error EXT-03)`),{field:r?.field});return r.data}function ct(e){return e.value=e.value.trim()||ie.origin,mr(e.value)}function le(e,t){document.querySelectorAll('.field-error[id$="-problem"]').forEach(s=>{document.querySelector(`[aria-describedby="${s.id}"]`)?.removeAttribute("aria-invalid"),s.remove()});let r=e&&document.getElementById(e);if(!r)return;r.closest("details")?.setAttribute("open","");let n=document.createElement("small");n.id=`${e}-problem`,n.className="field-error",n.innerHTML=U(t),(r.closest("label")??r).after(n),r.setAttribute("aria-invalid","true"),r.setAttribute("aria-describedby",n.id)}var us=/Receiving end does not exist|Could not establish connection|Extension context invalidated|message port closed|No (tab|window) with id|Failed to fetch|NetworkError|Error in invocation/i;function S(e,t="Something went wrong. Try again, or turn the extension off and back on."){return!(e instanceof Error)||e instanceof TypeError||e instanceof ReferenceError||e instanceof SyntaxError||e instanceof RangeError||e instanceof DOMException||us.test(e.message)?(console.error(e),ce(t)?t:`${t} (Error EXT-01)`):e.message}var ps=e=>chrome.runtime.getURL(`app.html#help/${e}`);function U(e){let t=ce(e);if(!t||!ae[t])return i(e);let r=location.pathname.endsWith("/app.html");return`${i(e)} <a class="read-more" href="${r?`#help/${t}`:i(ps(t))}"${r?"":' target="_blank" rel="noreferrer"'}>Read more<span class="sr-only"> about error ${t}</span></a>`}function dt(e,t){return(r,n=!1)=>{e.textContent=n?"":r,t.innerHTML=n?U(r):""}}var hs=0;function Ne(e){e.dataset.errorId??=`field-error-${++hs}`;let t=e.dataset.errorId,r=document.getElementById(t);if(e.validity.valid){e.removeAttribute("aria-invalid"),e.removeAttribute("aria-describedby"),r?.remove();return}r||(r=document.createElement("small"),r.id=t,r.className="field-error",(e.closest("label")??e).after(r)),e.setAttribute("aria-invalid","true"),e.setAttribute("aria-describedby",t),r.textContent=e.validationMessage}function vr(e){e.addEventListener("invalid",r=>{let n=r.target,s=n.closest("details:not([open])");s&&(s.open=!0),Ne(n)},!0);let t=r=>{let n=r.target;n.hasAttribute("aria-invalid")&&Ne(n)};e.addEventListener("input",t),e.addEventListener("change",t)}var m=e=>document.getElementById(e),i=e=>String(e??"").replace(/[&<>"']/g,t=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[t]);var lt=e=>e.replace(/(<\/(?:code|strong|a|span)>)\s+([.,;:)])/g,"$1$2").replace(/\(\s+(<(?:code|strong))/g,"($1");function ut(){return lt(`
    <h2>Getting Started</h2>
    <p class="muted">If you have trouble with any of these steps, ask your OQM administrator.</p>
    <h3>1. Install the extension</h3>
    <p>
      Install OQM Browser Extension from the Chrome Web Store (Chrome, Brave and Opera) or Firefox
      Browser Add-ons (Firefox). It updates itself and keeps your settings. Open the sidebar with
      the extension\u2019s toolbar button; it does not open on browser pages or new tabs, and in Opera it
      opens as a popup.
    </p>
    <p class="muted">
      Removing the extension deletes its settings and purchase records, so export a backup on the
      Local Data page first if you want to keep them.
    </p>
    <h3>2. Make sure your browser trusts the server</h3>
    <p>
      The extension can reach your OQM server only when the browser trusts the server\u2019s certificate,
      and clicking through a warning on OQM\u2019s website is not enough. If OQM\u2019s website opens in this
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
          <strong>Install Certificate\u2026</strong>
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
        in Brave; in Opera, search its settings for \u201Ccertificates\u201D). Open Local certificates, then
        Custom, click
        <strong>Import</strong>
        and trust the file for websites.
      </p>
    </details>
    <p>
      Then reopen the browser and check that OQM\u2019s website opens without a certificate warning. If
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
        Once \u201CSigned in as\u201D and your name appear, choose a default database, or leave it blank to
        choose one each time.
      </li>
      <li>Refresh any store tabs that were already open.</li>
    </ol>
  `)}function pt(){let{clientId:e,realm:t}=ie;return lt(`
    <h2>For Administrators: Server Setup</h2>
    <p class="muted">
      Complete these steps once for each OQM server. Users then sign in with their own OQM accounts.
    </p>
    <h3>1. Open Keycloak\u2019s admin console</h3>
    <p>
      Sign in at
      <code>https://10.1.6.27/infra/keycloak/admin/</code>
      and switch to the
      <code>${i(t)}</code>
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
        <code>${i(e)}</code>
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
        <code>${i(wr())}</code>
      </li>
    </ul>
    <p>
      <strong>Never use * as a redirect URI.</strong>
      It would allow other websites to gain access to users\u2019 OQM accounts.
    </p>
    <h3>3. Check the client\u2019s scopes</h3>
    <p>On the client\u2019s Client scopes tab, add any of the following that are missing:</p>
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
      to create items and change stock, both of which OQM\u2019s users group has.
    </p>
    <h3>5. Share the server\u2019s certificate</h3>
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
      ; every step should pass. Then direct users to the extension in their browser\u2019s store and to
      Getting Started, along with the certificate and thumbprint if they need them.
    </p>
    <details>
      <summary>If sign-in fails</summary>
      <ul>
        <li>SIGN-04: Client authentication is on. Turn it off.</li>
        <li>SIGN-06: the server address is wrong, or the server has no ${i(t)} realm.</li>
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
        <code>${i(e)}</code>
        client; the rest of OQM is unaffected. Anyone already signed in may keep access for a few
        minutes.
      </p>
    </details>
  `)}var Sr=[["help-start","Getting started"],["help-certificates","Certificate trouble"],["help-matching","How matching works"],["help-purchase-details","Where purchase details end up"],["help-uncertain","Unconfirmed stock changes"],["help-troubleshooting","Troubleshooting"],["help-stores","Adding a store"],["help-errors","Error codes"]],Ir=["help-admin","For administrators"],ms=new Map([...Sr,Ir]),gs={CONN:"help-certificates",SIGN:"help-start",MATCH:"help-matching",STOCK:"help-purchase-details",UNSURE:"help-uncertain",PAGE:"help-troubleshooting",FILE:"help-stores"};function fs(){let e=Object.keys(ae);return Object.entries(yr).map(([t,r])=>{let n=gs[t],s=e.filter(o=>o.startsWith(`${t}-`)).map(o=>{let{title:c,why:a,fix:d}=ae[o];return`
            <div class="error-help" id="code-${o}" tabindex="-1">
              <h4>
                <code>${o}</code>
                ${i(c)}
              </h4>
              <p>${i(a)}</p>
              <p>
                <strong>What to do:</strong>
                ${i(d)}
              </p>
            </div>
          `}).join("");return`
        <details class="error-group">
          <summary>${t} \xB7 ${i(r)}</summary>
          ${n?`<p class="muted">Background: <a href="#help" data-help-section="${n}">${i(ms.get(n))}</a></p>`:""}
          ${s}
        </details>
      `}).join("")}var xr=e=>e.map(([t,r])=>`<li><a href="#help" data-help-section="${t}">${i(r)}</a></li>`).join("");function $r(){return lt(`
    <nav class="card setting-card wide help-nav" aria-label="Help topics">
      <h2>Help Topics</h2>
      <ul class="help-topics">
        ${xr(Sr)}
      </ul>
      <ul class="help-topics help-admin-topic">
        ${xr([Ir])}
      </ul>
    </nav>
    <section class="card setting-card" id="help-start" tabindex="-1">${ut()}</section>
    <section class="card setting-card" id="help-certificates" tabindex="-1">
      <h2>Certificate Trouble</h2>
      <p>
        If OQM\u2019s website shows a certificate warning in this browser, or opens only after you click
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
          Check your computer\u2019s date and time, since a clock that is far off makes every certificate
          look invalid.
        </li>
      </ul>
    </section>
    <section class="card setting-card" id="help-matching" tabindex="-1">
      <h2>How Matching Works</h2>
      <p>
        The extension marks a store product as
        <strong>In OQM</strong>
        only when one of the OQM item\u2019s identifiers exactly matches one of the product\u2019s codes:
      </p>
      <ul>
        <li>its store ID, such as an Amazon ASIN or a Walmart item number</li>
        <li>its UPC, EAN, GTIN or ISBN barcode number</li>
        <li>its model or part number</li>
      </ul>
      <p>
        Names are never compared, so two products both named \u201CPencils (12 pack)\u201D are treated as
        different items unless they share a code. This keeps stock from being added to the wrong
        item. To check for an item by name, use
        <strong>Search OQM</strong>
        in the sidebar.
      </p>
      <p>
        Every database is checked, starting with the default database (set in the sidebar\u2019s quick
        settings or in Connection Settings), and the first database with a match is used.
      </p>
      <h3>What the labels mean</h3>
      <ul>
        <li>
          <strong>In OQM</strong>
          : exactly one item has one of the product\u2019s codes.
        </li>
        <li>
          <strong>No OQM items match this product page</strong>
          : no item has its codes. Search OQM by name, or turn on Search by ID, then link the
          matching item (which adds the product\u2019s codes to it), or create a new item.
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
        kept with the stock where the item\u2019s storage type allows it:
      </p>
      <ul>
        <li>
          <strong>Amount List</strong>
          and
          <strong>Unique</strong>
          items: each purchase is added as its own stored entry, with the price, the store as a
          keyword and the product page as a \u201CLink\u201D attribute. Orders also add an \u201COrder\u201D attribute,
          and a \u201CBought as\u201D attribute when the store\u2019s product name differs from the item\u2019s.
        </li>
        <li>
          <strong>Bulk</strong>
          items: each purchase is recorded as a line under \u201CPurchases:\u201D in the item\u2019s description,
          since Bulk stock has no room for purchase details.
        </li>
        <li>
          Saving a product from the sidebar with a quantity of
          <strong>0</strong>
          also records the purchase in the description, since there is no stock to keep it with.
        </li>
        <li>
          <strong>Orders and receipts</strong>
          always add a line under \u201CPurchases:\u201D, with the order number, whatever the storage type.
        </li>
      </ul>
      <p>
        Each line gives the date, quantity, price, store, order number and product link. Lines are
        added below the item\u2019s existing description, which is never removed or changed.
      </p>
      <p>
        Orders and receipts go into the default storage block, set in the sidebar\u2019s quick settings
        or on the Item management tab of Connection Settings. Without a default, you choose a block
        for each order or receipt (STOCK-02).
      </p>
    </section>
    <section class="card setting-card" id="help-uncertain" tabindex="-1">
      <h2>\u201CA stock change may or may not have reached OQM\u201D</h2>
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
        <summary>\u201CCouldn't read an item on this page\u201D</summary>
        <p>
          The extension could not find the product\u2019s details. Wait for the page to finish loading,
          then choose Refresh inventory. For a store the extension does not support, use
          <strong>Teach this store</strong>
          in the sidebar, or
          <strong>Can't read an item?</strong>
          to request support.
        </p>
      </details>
      <details>
        <summary>A product shows \u201CNo OQM items match\u201D but it is already in OQM</summary>
        <p>
          The OQM item has none of the product\u2019s codes (see How Matching Works). Use
          <strong>Find an existing OQM item</strong>
          to link it, which adds the codes so it matches from then on.
        </p>
      </details>
      <details>
        <summary>Items went to the wrong database</summary>
        <p>
          New items go to the default database, chosen in Connection Settings or the sidebar\u2019s quick
          settings (the gear), unless another database is chosen in the new item form. Stock goes to
          the database the item was found in, which is shown under the item\u2019s name.
        </p>
      </details>
      <details>
        <summary>The Login button keeps coming back</summary>
        <p>
          Your sign-in has expired (SIGN-02). Turn on \u201CStay signed in\u201D in Connection Settings to be
          asked less often.
        </p>
      </details>
      <details>
        <summary>Nothing happens when I click, or the extension seems stuck</summary>
        <p>
          Turn the extension off and back on in your browser\u2019s extensions page, then reload the
          store tab (EXT-03). If the extension has just updated itself, reopen the sidebar (EXT-02).
        </p>
      </details>
      <details>
        <summary>An order from a receipt was not captured</summary>
        <p>
          Open the order\u2019s details page on the store and reload it, or
          <a href="#manual">add the receipt by hand</a>
          . Receipts need an order number and their products (ORDER-07).
        </p>
      </details>
      <details>
        <summary>Reporting a problem</summary>
        <p>
          Use
          <strong>Send feedback</strong>
          in the sidebar\u2019s quick settings, and include the error code (such as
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
      <div class="error-groups">${fs()}</div>
    </section>
    <section class="card setting-card" id="help-admin" tabindex="-1">${pt()}</section>
  `)}var Tr=`# Privacy policy

**OQM Browser Extension** \xB7 Last updated December 18, 2026

The extension connects your browser to your organization's own OpenQuarterMaster (OQM) server. What it collects goes to that server only, and only as described here. It has no ads, analytics or tracking, sends no usage reports to its developers, and sells or shares nothing.

## What it collects, where it goes, and why

| What                                                                                                                                                                                          | Where it goes                                                                                                                                                  | Why                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| **Product pages** you open on supported stores: the product's name, ID and codes, variant, price, picture address, description, specifications, brand and categories                          | Shown in the sidebar. Sent to your OQM server only when you add or link the item                                                                               | To show whether the product is in OQM, and to fill in new items |
| **Carts** you open on supported stores: the products and their quantities                                                                                                                     | Shown in the sidebar and not saved                                                                                                                             | To show OQM stock for what is in your cart                      |
| **Order details pages** you open on supported stores: the order number, the page's address, and each product with its quantity and price                                                      | Saved in the purchase inbox in this browser. Sent to your OQM server when you choose **Add to OQM**; the server is also asked whether it already has the order | To add what you bought to OQM's stock, without adding it twice  |
| **Product pictures**                                                                                                                                                                          | Downloaded from the store's picture server, without your store cookies, then saved to your OQM server                                                          | To save an item's picture, when you choose to                   |
| **Text you search for**, typed in the sidebar or highlighted on a page and searched with **Search OQM** in the right-click menu                                                               | Your OQM server                                                                                                                                                | To find matching OQM items                                      |
| **Your sign-in**                                                                                                                                                                              | You type your password on your OQM server's own sign-in page; the extension never sees it. It receives a sign-in token, kept in this browser                   | To use OQM as you, with your account's permissions              |
| **Emails you choose to send** with **Send feedback**, **Can't read an item?** (which fills in the store and page address), **Submit to OQM** (which fills in a store file) or **let us know** | The OQM team, from your own email program, after you read and edit the email                                                                                   | To report a problem or ask for a store to be added              |

To check whether a product is in OQM, the extension downloads your server's item list and compares it in your browser, so the products you look at are not sent to the server.

**Supported stores** are the eight built in (Amazon, Walmart, AliExpress, eBay, Home Depot, Lowe's, Target and Temu) and any you add with **Teach this store** or a store file. Teaching reads that store's pages while you teach it, and afterwards too once you save the store. Other stores' pages are never read, though **Add Receipt by Hand** and **Search OQM** work with any store from what you type or highlight.

Once something is on your OQM server, your organization controls it: who can see it, how long it is kept and what is logged. Ask your OQM administrator about that.

## What it doesn't collect

- Your name, delivery address, payment details or store password, even when a page shows them.
- Anything from other websites, unless you highlight text there and choose **Search OQM**, or click the extension's button, which lets it see that tab's address.
- Anything about how you use the extension: there are no usage reports, analytics or tracking.

## What it keeps in your browser

- Your settings, including your default database and storage block, and the store websites you used the sidebar on.
- Your purchase inbox and purchase history, product links, added stores, and a record of the stock it added, so it never adds the same stock twice.
- Your sign-in token, until the browser closes or, with **Stay signed in**, until you log out. A token kept that way is encrypted.

Backups and exports are files you choose to save. They never include your sign-in, but they can include your orders, so share them with care.

## Why it needs its permissions

| Permission                            | Why                                                                                                                                                                                           |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Store websites                        | To read products, carts and order details pages                                                                                                                                               |
| Store picture servers                 | To copy a product's picture to OQM                                                                                                                                                            |
| Your OQM server                       | To sign in, and to read and change inventory                                                                                                                                                  |
| Other websites (optional)             | To add a store, or use a server at another address. The browser asks for that one site, or for all sites if the sidebar can't tell which store you are teaching; only stores you add are read |
| Storage                               | To keep the data listed above                                                                                                                                                                 |
| Identity                              | To open your server's sign-in page                                                                                                                                                            |
| Side panel, context menus, active tab | To show the sidebar and **Search OQM**, and to see the tab you use them on                                                                                                                    |
| Scripting                             | To read the stores you add, and for **Teach this store**                                                                                                                                      |
| Alarms                                | To retry orders that are waiting to be added                                                                                                                                                  |

## Deleting your data

- **Log out** removes your sign-in from the browser.
- **User Preferences \u2192 Delete purchase history** deletes old orders by itself after the time you choose.
- **Local data \u2192 Clear all extension data** deletes everything the extension keeps in the browser. Uninstalling it does too.

None of these change what is already in OQM.

## Changes and questions

Changes to this policy are made in this file, with a new date. For questions, use **Send feedback** in the extension, or ask your OQM administrator about data on your server.
`;var Re=e=>e.replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>"),ys=e=>e.slice(1,-1).split("|").map(t=>Re(i(t.trim())));function ws(e){let t=[];for(let r of e.trim().split(/\n\s*\n/)){let n=r.trim().split(`
`);if(!n[0].startsWith("# "))if(n[0].startsWith("## "))t.push(`<h2>${Re(i(n[0].slice(3)))}</h2>`);else if(n[0].startsWith("- "))t.push(`<ul>${n.map(s=>`<li>${Re(i(s.slice(2)))}</li>`).join("")}</ul>`);else if(n[0].startsWith("|")){let[s,,...o]=n,c=(a,d)=>`<tr>${ys(a).map(l=>`<${d}>${l}</${d}>`).join("")}</tr>`;t.push(`<table><thead>${c(s,"th")}</thead><tbody>${o.map(a=>c(a,"td")).join("")}</tbody></table>`)}else t.push(`<p>${Re(i(n.join(" ")))}</p>`)}return t.join("")}var Er=()=>`<section class="card setting-card privacy-policy">${ws(Tr)}</section>`;function vs(e){let t=e.replace(/[\s-]/g,"").toUpperCase();if(/^\d{9}[\dX]$/.test(t)&&[...t].reduce((o,c,a)=>o+(c==="X"?10:Number(c))*(10-a),0)%11===0)return{type:"ISBN_10",label:"ISBN",value:t};let r=N(t);if(!r)return;let n=t;for(;(n.length===14||n.length===13)&&n.startsWith("0");)n=n.slice(1);return n.length===8?{type:"EAN_8",label:"EAN",value:n}:n.length===12?{type:"UPC_A",label:"UPC",value:n}:n.length===13?/^97[89]/.test(n)?{type:"ISBN_13",label:"ISBN",value:n}:{type:"EAN_13",label:"EAN",value:n}:{type:"GTIN_14",label:"GTIN",value:r}}function xs(e){let t=C(e.source),r=t.productIdType?.identifier;return r?{type:r,label:t.productIdType.name,value:e.productId}:{type:"GENERIC",label:`${t.name} ${t.productIdLabel}`,value:e.productId}}function ue(e){if(e.details)return e.details.identifiers;let t=[xs(e)],r=e.gtin&&vs(e.gtin);return r&&t.push(r),t}var ht=(e,t,r)=>`<option value="">${i(r)}</option>`+e.map(n=>`<option value="${i(n.name)}" ${n.name===t?"selected":""}>${i(n.displayName||n.name)}</option>`).join(""),Or={UPC_A:"UPC-A",UPC_E:"UPC-E",EAN_8:"EAN-8",EAN_13:"EAN-13",GTIN_14:"GTIN-14",ISBN_10:"ISBN-10",ISBN_13:"ISBN-13",GENERIC:"Other code"};var Ss=(e,t)=>[...e.querySelectorAll(`[name="${t}"]`)].map(r=>r.value.trim()).filter(Boolean);function Mr(e){let t=[...e.querySelectorAll('[data-rows="attributes"] .row')].map(s=>[s.querySelector('[name="attributeName"]').value.trim(),s.querySelector('[name="attributeValue"]').value.trim()]),r=(s,o)=>s.querySelector(`[name="${o}"]`).value.trim();return{identifiers:[...e.querySelectorAll('[data-rows="identifiers"] .row')].map(s=>({type:r(s,"identifierType"),label:r(s,"identifierLabel"),value:r(s,"identifierValue")})).filter(s=>s.value),keywords:Ss(e,"keywords"),attributes:Object.fromEntries(t.filter(([s,o])=>s&&o))}}var Gi=Object.keys(Le).map(e=>`<option value="${e}" title="${i($s(e))}">${i(Le[e])}</option>`).join(""),z={links:"link",keywords:"keyword",attributes:"attribute",identifiers:"identifier"};function Is(e){return`
    <select name="identifierType" aria-label="Identifier type">
      ${cr.map(t=>`<option value="${t}" ${t===(e.type??"GENERIC")?"selected":""}>${Or[t]}</option>`).join("")}
    </select>
    <input
      name="identifierLabel"
      maxlength="40"
      placeholder="Name, e.g. ASIN"
      aria-label="Identifier name"
      value="${i(e.label)}"
    />
    <input
      name="identifierValue"
      maxlength="60"
      placeholder="Code"
      aria-label="Identifier code"
      value="${i(e.value)}"
    />
  `}function Ar(e,t=""){let r=Array.isArray(t)?t:[],n=e==="identifiers"?Is(typeof t=="object"&&!Array.isArray(t)?t:{}):e==="attributes"?`
            <input
              name="attributeName"
              maxlength="200"
              placeholder="Name"
              aria-label="Attribute name"
              value="${i(r[0]??"")}"
            />
            <input
              name="attributeValue"
              maxlength="1000"
              placeholder="Value"
              aria-label="Attribute value"
              value="${i(r[1]??"")}"
            />
          `:`
            <input
              name="${e}"
              ${e==="links"?'type="url" maxlength="2000"':'maxlength="200"'}
              aria-label="${z[e]}"
              value="${i(typeof t=="string"?t:"")}"
            />
          `;return`
    <div class="row ${e}-row">
      ${n}
      <button
        type="button"
        class="icon-edit remove-x"
        data-remove-row
        aria-label="Remove this ${z[e]}"
        title="Remove"
      >
        \u2715
      </button>
    </div>
  `}var Cr=e=>/^[aeiou]/i.test(e)?"an":"a";function De(e,t,r,n=""){return`
    <fieldset class="rows-field">
      <legend>${i(t)}</legend>
      ${n?`<small class="muted">${i(n)}</small>`:""}
      <div data-rows="${e}">
        ${(r.length?r:[""]).map(s=>Ar(e,s)).join("")}
      </div>
      <button
        type="button"
        class="icon-edit add-row"
        data-add-row="${e}"
        aria-label="Add ${Cr(z[e])} ${z[e]}"
        title="Add another"
      >
        + Add ${Cr(z[e])} ${z[e]}
      </button>
    </fieldset>
  `}function Pr(e){let t=e.target,r=t.closest("[data-add-row]");if(r){let s=r.dataset.addRow,o=r.closest("fieldset").querySelector("[data-rows]");o.insertAdjacentHTML("beforeend",Ar(s)),o.lastElementChild.querySelector("input, select").focus()}let n=t.closest("[data-remove-row]");if(n){let s=n.closest(".row");s.closest("fieldset").querySelector("[data-add-row]").focus(),s.remove()}}function $s(e){return`${Le[e]}: ${lr[e]} The storage type can't be changed after the item is created.`}function pe(e){let t=e.trim().match(/^([$£€¥]?)\s*(\d{1,7}|\d{1,3}(?:,\d{3}){1,2})?(\.\d{1,2})?\s*([$£€¥]?)(?:\s*\/?\s*(?:ea|each))?$/i);if(!t)return;let[,r,n="",s="",o]=t;if(!(!n&&!s||r&&o))return`${r||o||"$"}${Number(n.replace(/,/g,"")+s).toFixed(2)}`}var Ts=(e,t)=>e?.name&&e.name!==t.name?e.name:void 0;var Lr=(e,t)=>({priceText:t.priceText,store:C(t.source).name,link:t.url,order:e});function Nr(e,t,r,n=new Date,s=""){let o=n.toLocaleString("en-US",{dateStyle:"medium",timeStyle:"short"}),c=Ts(e,{name:s}),a=[t?`${t} ${r}`:"none added",c&&`of \u201C${c}\u201D`,e.priceText&&`at ${e.priceText}`,e.store&&`from ${e.store}`,e.order&&`in order ${e.order}`].filter(Boolean);return`\u2022 ${o} \u2014 ${a.join(" ")}${e.link?` (${e.link})`:""}`}var gt="other",Rr="Enter the store\u2019s name, or a link to its public website.",P=e=>m(e),Dr=()=>m("manual-form"),Y=()=>[...Dr().querySelectorAll(".receipt-row")],Ue=()=>P("manual-store").value===gt?ot(P("manual-other").value):C(P("manual-store").value),_e=e=>w.includes(e),me=e=>!e||!_e(e)||Ce().includes(e),V=e=>e&&_e(e)?`${e.name} ${e.productIdLabel}`:"Product ID, SKU or model number";function Ur(e,t,r){let n=r?.details;return`
    <div class="receipt-row">
      <!-- Each box has its own div, so its error message stays under it. -->
      <div class="form-grid">
        <div>
          <label>
            Product name
            <input name="name-${e}" required maxlength="500" value="${i(r?.title)}" />
          </label>
        </div>
        <div>
          <label>
            <span data-id-label>${i(V(t))}</span>
            <input
              name="productId-${e}"
              data-product-id
              required
              maxlength="100"
              placeholder="${i(t?.examples.productId)}"
              value="${i(r?.productId)}"
            />
          </label>
          <small class="id-check" data-id-check role="status"></small>
        </div>
        <div>
          <label>
            Packages purchased
            <input
              name="qty-${e}"
              type="number"
              min="1"
              max="1000000"
              step="1"
              required
              value="${r?.quantity??""}"
            />
          </label>
        </div>
        <div>
          <label>
            Price
            <input
              name="price-${e}"
              maxlength="50"
              placeholder="$9.99"
              value="${i(pe(r?.priceText??"")??r?.priceText)}"
            />
          </label>
        </div>
        <div>
          <label>
            Variant
            <input
              name="variant-${e}"
              maxlength="200"
              placeholder="Size, color\u2026"
              value="${i(r?.variant)}"
            />
          </label>
        </div>
        <div data-link-field ${me(t)?"":"hidden"}>
          <label>
            Link
            <input
              name="link-${e}"
              type="url"
              maxlength="2000"
              placeholder="https://"
              value="${i(r?.url)}"
            />
          </label>
        </div>
      </div>
      <details class="other-info">
        <summary>Other Information</summary>
        ${De("identifiers","Other identifiers",(n?.identifiers??[]).filter(s=>s.value!==r?.productId),"UPC, model number and so on. Choose which kind each one is, so OQM can match this product to its item.")}
        <label>
          Description
          <textarea name="description-${e}" rows="3" maxlength="4000">
${i(n?.description)}</textarea
          >
        </label>
        ${De("keywords","Keywords",n?.keywords??[])}
        ${De("attributes","Attributes",Object.entries(n?.specs??{}))}
      </details>
      <div class="actions">
        <button type="button" class="link-button" data-action="remove-row">Remove product</button>
      </div>
    </div>
  `}function _r(e,t){let r=w.find(s=>s.id===e?.source)??w[0],n=e?.products.length?e.products:[void 0];return`
    <section class="card">
      <form id="manual-form">
        <label>
          Store
          <select id="manual-store">
            ${w.map(s=>`<option value="${i(s.id)}" ${s===r?"selected":""}>${i(s.name)}</option>`).join("")}
            <option value="${gt}">Another store\u2026</option>
          </select>
        </label>
        <label id="manual-other-field" hidden>
          Store name or link
          <input
            id="manual-other"
            maxlength="2000"
            placeholder="Corner Hardware, or https://www.adafruit.com"
          />
        </label>
        <label>
          Order number
          <input
            id="manual-order"
            required
            maxlength="60"
            placeholder="${i(r.examples.orderId)}"
            value="${i(e?.orderId)}"
          />
          <small>With or without its dashes.</small>
        </label>
        <div id="manual-rows">${n.map((s,o)=>Ur(o,r,s)).join("")}</div>
        <button type="button" class="secondary" data-action="add-row">+ Add product</button>
        ${t?`
              <label>
                Storage block
                <select id="manual-block" required>
                  <option value="">Choose a storage block</option>
                </select>
              </label>
            `:""}
        <p class="muted">
          Each product is added to its OQM item, or a new one, and its stock goes in
          ${t?"the storage block chosen above":"the default storage block"}.
        </p>
        <div class="actions form-actions">
          <button type="submit">Add to OQM</button>
        </div>
      </form>
    </section>
  `}var mt=0;function ft(){mt=Math.max(mt,Y().length),m("manual-rows").insertAdjacentHTML("beforeend",Ur(mt++,Ue()))}function Qr(e){let t=e.closest(".receipt-row");Y().length===1?(ft(),Y()[1].querySelector("input").focus()):Dr().querySelector('[data-action="add-row"]').focus(),t.remove(),X()}var qr=e=>_e(e)?`Enter ${Me(V(e))}, for example ${e.examples.productId}.`:`Use only letters, numbers, dashes and underscores, for example ${e.examples.productId}.`;function Es(e,t,r,n){if(!t.trim())return"";if(!n){let o=`<span class="id-error">${i(qr(e))}</span>`;if(!_e(e))return o;let c=encodeURIComponent(`OQM Browser Extension: ${V(e)} format`),a=encodeURIComponent(`This ${V(e)} wasn't accepted: ${t.trim()}
`);return`${o} If the product ID format doesn\u2019t match up with what we have on file, <a href="mailto:${W}?subject=${c}&amp;body=${a}">let us know</a>.`}if(me(e))return"";let s=`<a href="${i(e.productUrl(r))}" target="_blank" rel="noreferrer">See the product on ${i(e.name)}</a>`;return r.length===12&&N(r)?`This could be a UPC instead, which goes under Other Information. ${s} to check.`:`\u2713 Looks like ${i(Me(V(e)))}. ${s} to check it\u2019s the right one.`}function M(e,t){e.setCustomValidity(t),e.hasAttribute("aria-invalid")&&Ne(e)}var he=(e,t)=>e.trim().length>t?`Use at most ${t} characters.`:"";function Os(e,t){if(!t.trim())return"";let r=URL.canParse(t.trim())?new URL(t.trim()):void 0;return r?.protocol!=="https:"||!G(r)?"Enter the full link to a public page, starting with https://.":e?.matchPatterns.length&&!e.matches(r)?`This link isn't on ${e.name}'s website.`:""}function Cs(e,t){let r=(a,d=e)=>d.querySelector(`[name^="${a}"]`),n=r("name-");M(n,n.value&&!/[\p{L}\p{N}]/u.test(n.value)?"Enter the product\u2019s name.":"");let s=r("price-");M(s,!s.value.trim()||pe(s.value)?"":"Enter the price of one as a number, for example $9.99. $, \xA3, \u20AC and \xA5 are read.");let o=r("link-");o.disabled=!me(t),M(o,Os(t,o.value));for(let a of e.querySelectorAll(".identifiers-row")){let d=r("identifierType",a).value,l=r("identifierLabel",a),g=r("identifierValue",a),k=g.value.trim();M(l,k&&d==="GENERIC"&&!l.value.trim()?"Say which code this is, for example Model number.":he(l.value,40)),M(g,k?Qt({type:d,value:k})||he(k,60):l.value.trim()?"Enter the code, or remove this line.":"")}for(let a of e.querySelectorAll('[name="keywords"]'))M(a,he(a.value,60));let c=new Set;for(let a of e.querySelectorAll(".attributes-row")){let d=r("attributeName",a),l=r("attributeValue",a),g=d.value.trim().toLowerCase();M(d,!g&&l.value.trim()?"Name this attribute, for example Color.":c.has(g)?"This attribute is already listed above.":he(d.value,60)),M(l,g&&!l.value.trim()?"Enter a value, or remove this line.":he(l.value,250)),g&&c.add(g)}}function Hr(e){X(),e.name.startsWith("price-")&&(e.value=pe(e.value)??e.value),e.value.trim()&&e.checkValidity()}function X(){let e=Ue(),t=P("manual-other");M(t,e||!t.value.trim()?"":Rr);let r=P("manual-order"),{orderId:n,productId:s}=e?.examples??{};M(r,!e||!r.value.trim()||e.orderIdPattern.test(se(r.value,e.orderIdPattern,n))?"":`Enter ${Me(e.name)} order number, for example ${n}.`);let o=new Set;for(let c of Y()){Cs(c,e);let a=c.querySelector("[data-product-id]"),d=e?se(a.value,e.productIdPattern,s):"",l=!e||!a.value.trim()||e.productIdPattern.test(d),g=!!d&&o.has(oe(d));d&&o.add(oe(d)),M(a,l?g?"This product is already listed above. Put the total in its Packages purchased.":"":qr(e));let k=e?Es(e,a.value,d,l):"",Ve=c.querySelector("[data-id-check]");Ve.getAttribute("data-id-check")!==k&&(Ve.setAttribute("data-id-check",k),Ve.innerHTML=k)}}function bt(){let e=Ue(),t=P("manual-store").value===gt;m("manual-other-field").hidden=!t,P("manual-other").required=t,P("manual-order").placeholder=e?.examples.orderId??"";for(let r of Y())r.querySelector("[data-id-label]").textContent=V(e),r.querySelector("[data-product-id]").placeholder=e?.examples.productId??"",r.querySelector("[data-link-field]").hidden=!me(e);X()}function Ms(e,t){let r=l=>e.querySelector(`[name^="${l}-"]`).value.trim(),n=me(t)?r("link"):"",s=Ie(t,se(r("productId"),t.productIdPattern,t.examples.productId),r("name"),{url:n||void 0,quantity:Number(r("qty")),priceText:pe(r("price")),variant:r("variant")||void 0}),{identifiers:o,keywords:c,attributes:a}=Mr(e),d=r("description");return(o.length||c.length||Object.keys(a).length||d)&&(s.details={identifiers:[...ue(s),...o.map(l=>({...l,value:Ye(l.type,l.value)}))],keywords:c,specs:a,description:d}),s}function Br(){let e=Ue();if(!e)throw new Error(Rr);let t=se(P("manual-order").value,e.orderIdPattern,e.examples.orderId);return{source:e.id,kind:"order-detail",orderId:t,sourceUrl:e.orderUrl(t),products:Y().map(r=>Ms(r,e)),warnings:[]}}function ge(){return globalThis.browser?.theme}function v(e){return Array.isArray(e)?`rgb(${e.slice(0,3).join(",")})`:e||void 0}function Kr(e){let t,r=/^#([0-9a-f]{6}|[0-9a-f]{3})/i.exec(e)?.[1];if(r){let n=r.length===3?[...r].map(s=>s+s).join(""):r;t=[0,2,4].map(s=>parseInt(n.slice(s,s+2),16))}else t=/^rgba?\(([^)]*)\)/i.exec(e)?.[1].split(/[\s,/]+/).slice(0,3).map(Number);return!t||t.length<3||t.some(Number.isNaN)?void 0:t}function Fr(e){let t=Kr(e);if(!t)return;let[r,n,s]=t;return .299*r+.587*n+.114*s<128}function jr(e){let t=Kr(e);return t?Math.max(...t)-Math.min(...t):-1}function Wr(e){let t=e?.colors??{},r=v(t.frame),n=v(t.tab_background_text)??v(t.toolbar_text),[s,o]=r&&n?[r,n]:[v(t.sidebar),v(t.sidebar_text)??v(t.popup_text)];if(!s||!o)return null;let c=Fr(s),a=[v(t.sidebar),v(t.popup),v(t.toolbar)].find(g=>g&&Fr(g)===c)??s,d=v(t.tab_line)??v(t.icons_attention),l=[r,v(t.button_background_active),v(t.tab_line),v(t.icons_attention),v(t.popup_highlight),v(t.icons)].filter(g=>g!==void 0).reduce((g,k)=>jr(k)>jr(g)?k:g,s);return{bg:s,surface:a,text:o,...d&&{accent:d},hue:l,dark:c}}var Gr={light:{bg:"#f7f6f1",surface:"#ffffff",text:"#1a1d19"},dark:{bg:"#121411",surface:"#1b1e1a",text:"#ece9e3"}};function zr(e,t){if(e.dark===t)return e;let{hue:r,accent:n}=e;if(!r)return{...t?Gr.dark:Gr.light,...n&&{accent:n},dark:t};let s=(o,c)=>`oklch(from ${r} ${o} ${c} h)`;return t?{bg:s(.22,"calc(c * 0.5)"),surface:s(.27,"calc(c * 0.45)"),text:s(.94,"0.02"),...n&&{accent:`oklch(from ${n} max(l, 0.7) c h)`},hue:r,dark:t}:{bg:s(.96,"calc(c * 0.25)"),surface:s(.99,"calc(c * 0.1)"),text:s(.22,"0.03"),...n&&{accent:n},hue:r,dark:t}}function Vr({bg:e,surface:t,text:r,accent:n,hue:s,dark:o}){let c=g=>`color-mix(in srgb, ${r} ${g}%, ${e})`,a=n?{"--accent-line":n,"--aside-active":`color-mix(in srgb, ${n} 30%, transparent)`,"--aside-hover":`color-mix(in srgb, ${n} 15%, transparent)`}:{},d=g=>`oklch(from ${s} ${g} c h)`,l=s&&o!==void 0?{"--accent":d(o?.75:.48),"--accent-hover":d(o?.82:.4),"--on-accent":o?"#101115":"#ffffff","--accent-soft":`color-mix(in srgb, ${d(o?.75:.48)} 15%, ${t})`,"--link":d(o?.82:.45),"--ok-text":d(o?.82:.4)}:{};return{...a,...l,"--bg":e,"--surface":t,"--surface-alt":`color-mix(in srgb, ${r} 6%, ${t})`,"--border":c(18),"--border-strong":c(30),"--text":r,"--muted":c(70),"--aside-bg":c(5),"--aside-text":r,"--aside-muted":c(70)}}var Xr="theme",yt="theme-colors",Jr=matchMedia("(prefers-color-scheme: dark)"),qe=[["Page",[["--bg","Page background"],["--surface","Cards and inputs"],["--surface-alt","Panels and stats"],["--border","Borders"],["--border-strong","Input borders"]]],["Text",[["--text","Text"],["--muted","Secondary text"],["--link","Links"],["--focus","Focus outline"]]],["Buttons and accents",[["--accent","Button"],["--accent-hover","Button hover"],["--on-accent","Button text"],["--accent-soft","Secondary button hover"],["--accent-line","Accent lines"]]],["Left side bar",[["--aside-bg","Left side bar background"],["--aside-text","Left side bar text"],["--aside-muted","Left side bar links"]]],["Messages",[["--ok-text","Success text"],["--warn-bg","Warning background"],["--warn-border","Warning border"],["--warn-text","Warning text"]]]];function wt(){try{return{light:{},dark:{},...JSON.parse(localStorage.getItem(yt)??"{}")}}catch{return{light:{},dark:{}}}}function J(){return document.documentElement.dataset.theme==="dark"?"dark":"light"}function Zr(e){return getComputedStyle(document.documentElement).getPropertyValue(e).trim()}function en(e,t){let r=wt();r[J()][e]=t,localStorage.setItem(yt,JSON.stringify(r)),Be()}function tn(){let e=wt();e[J()]={},localStorage.setItem(yt,JSON.stringify(e)),Be()}function He(){let e=localStorage.getItem(Xr);return e==="light"||e==="dark"?e:"system"}function kt(e){localStorage.setItem(Xr,e),Be()}var rn="matchBrowserTheme",nn="browserThemeColors";function Qe(){return!!ge()&&localStorage.getItem(rn)==="1"}function sn(e){localStorage.setItem(rn,e?"1":"0"),Be()}function As(){try{return JSON.parse(localStorage.getItem(nn)??"null")}catch{return null}}function Yr(e){let t=He(),r=t==="dark"||t==="system"&&Jr.matches,n=document.documentElement;n.dataset.theme=r?"dark":"light";for(let s of[...n.style].filter(o=>o.startsWith("--")))n.style.removeProperty(s);for(let[s,o]of Object.entries(wt()[J()]))n.style.setProperty(s,o);if(e)for(let[s,o]of Object.entries(Vr(zr(e,r))))n.style.setProperty(s,o)}function Be(){let e=Qe();Yr(e?As():null),e&&ge().getCurrent().then(r=>{let n=Wr(r);localStorage.setItem(nn,JSON.stringify(n)),Qe()&&Yr(n)}).catch(()=>{});let t=Jr.matches?"icon-inverted":"icon";document.querySelector("link[rel=icon]").href=`icons/${t}-32.png`,chrome.action.setIcon({path:{16:`icons/${t}-16.png`,32:`icons/${t}-32.png`}}).catch(()=>{})}var Ps=["62.5","75","87.5","100","112.5","125","150"],on="textSize";function Fe(){let e=localStorage.getItem(on);return Ps.find(t=>t===e)??"100"}function vt(e){localStorage.setItem(on,e),Ls()}function Ls(){document.documentElement.style.fontSize=`${Fe()}%`}var fe={review:"Purchase Inbox",preferences:"User Preferences",stores:"Stores",data:"Local Data",privacy:"Privacy Policy",settings:"Connection Settings",help:"Help",manual:"Add a Receipt"},xt=[{name:"How to use this extension (Advanced)",page:"settings",target:'[name="connection-mode"]:checked',aliases:"offline local only without oqm sign in method account type"},{name:"Server address",page:"settings",target:"#origin",aliases:"url host domain oqm address server link ip"},{name:"Sign in",page:"settings",target:'#settings-form [type="submit"]',aliases:"log in login logon connect account"},{name:"Default OQM database",page:"settings",target:"#database",aliases:"db inventory workspace"},{name:"Default storage block",page:"settings",tab:"items",target:"#purchaseBlock",aliases:"location shelf bin where stock goes default block storage place"},{name:"Stay signed in",page:"settings",target:"#remember",aliases:"remember me keep logged in session persist login"},{name:"Test connection",page:"settings",target:'[data-action="test-connection"]',aliases:"check connection troubleshoot diagnose server credentials sign in working"},{name:"Log out",page:"settings",target:'[data-action="disconnect"]',aliases:"sign out logout signout disconnect"},{name:"Getting started and server certificate",page:"settings",tab:"help",target:"#panel-help",aliases:"setup set up first time install certificate ssl tls https trust help guide"},{name:"Help",page:"help",target:"#title",aliases:"support faq how to guide manual documentation"},{name:"Added stores",page:"stores",target:"#added-stores",aliases:"shops websites sites retailers imported remove export store files"},{name:"Import a store file",page:"stores",target:'[data-action="import-store"]',aliases:"add new store shop website retailer upload jsonc xpath"},{name:"Export all store files",page:"stores",target:'[data-action="export-all-stores"]',aliases:"download save site configurations stores backup jsonc"},{name:"Submit store files to OQM",page:"stores",target:'[data-action="propose-all-stores"]',aliases:"github pull request pr share contribute propose site configurations"},{name:"Download the store template",page:"stores",target:"#store-template",aliases:"store file template example write by hand xpath selectors jsonc"},{name:"Teach this store",page:"stores",target:"#add-store",aliases:"add new store shop website retailer click pick learn"},{name:"Color mode",page:"preferences",target:"#theme",aliases:"dark mode light mode night mode theme appearance system"},{name:"Match browser theme",page:"preferences",target:"#match-browser-theme",aliases:"firefox theme browser colors follow"},{name:"Text size",page:"preferences",target:"#text-size",aliases:"font size zoom bigger larger smaller scale accessibility"},{name:"Theme Colors",page:"preferences",target:"#theme-colors",aliases:"custom colours palette appearance accent"},...qe.flatMap(([,e])=>e.map(([t,r])=>({name:`Theme color: ${r}`,page:"preferences",target:`[data-color="${t}"]`,aliases:"colour custom palette appearance"}))),{name:"Reset colors",page:"preferences",target:'[data-action="reset-colors"]',aliases:"default colours restore theme"},{name:"Keyboard Shortcuts",page:"preferences",target:"#keyboard-shortcuts",aliases:"hotkeys keys key bindings keybinds commands"},{name:"Fill in new items from the product page",page:"preferences",target:"#fill-new-items",aliases:"new item defaults description keywords attributes links picture image price prefill"},{name:"Delete purchase history",page:"preferences",target:"#completed-days",aliases:"completed done finished clean up auto delete remove old orders purchase inbox"},{name:"Right-click search",page:"preferences",target:"#search-menu",aliases:"context menu right click search oqm lookup"},{name:"Right-click search websites",page:"preferences",target:"#search-site",aliases:"context menu sites domains websites allow list"},{name:"Open sidebar automatically",page:"preferences",target:'[name="auto-open"]:checked',aliases:"auto-open autoopen side panel popup open on its own"},{name:"Sidebar on the left or right",page:"preferences",target:"#sidebar-side",aliases:"side panel position move other side dock"},{name:"Websites for the sidebar",page:"preferences",target:"#sidebar-sites",aliases:"websites stores domains side panel auto-open list blocked block unblock filter"},{name:"Export backup",page:"data",target:'[data-action="export"]',aliases:"save download back up json"},{name:"Import backup",page:"data",target:'[data-action="import-backup"]',aliases:"restore load upload back up json"},{name:"Export or import one part",page:"data",target:"#backup-parts",aliases:"export import settings preferences links stores history json separately category"},{name:"Delete the record of stock added",page:"data",target:'[data-action="clear-stock-record"]',aliases:"clear history erase additions duplicates"},{name:"Delete purchase history now",page:"review",target:'[data-action="clear-purchase-history"]',aliases:"clear history erase purchases orders completed"},{name:"Clear all extension data",page:"data",target:'[data-action="clear"]',aliases:"reset erase wipe delete everything factory"},{name:"Add Receipt by Hand",page:"review",target:'[data-action="add-receipt"]',aliases:"manual order purchase enter type"},{name:"Import Purchase Inbox",page:"review",target:'[data-action="import-csv"]',aliases:"csv spreadsheet excel upload load"},{name:"Export Purchase Inbox",page:"review",target:'[data-action="export-csv"]',aliases:"csv spreadsheet excel download save"}];function an(e){let t=e.toLowerCase().split(/\s+/).filter(Boolean);return xt.map((r,n)=>({...r,i:n})).filter(r=>t.every(n=>`${r.name} ${fe[r.page]} ${r.aliases??""}`.toLowerCase().includes(n))).map(r=>`
          <li>
            <button type="button" class="link" data-index="${r.i}">${i(r.name)}</button>
            <span class="muted">\xB7 ${i(fe[r.page])}</span>
          </li>
        `).join("")||'<li class="muted">No settings match.</li>'}var Ns=e=>e.map(t=>t.replace(/^https:\/\/|\/\*$/g,"")).join(", ");function St(e,t,r,n=""){return`
    <tr>
      <th scope="row">${e}</th>
      <td>${t}</td>
      <td><span class="tag">${r}</span></td>
      <td><div class="actions">${n}</div></td>
    </tr>
  `}function cn(e,t){let r=w.filter(o=>!Ce().includes(o)).map(o=>St(i(o.name),i(Ns(o.matchPatterns)),"Built-in")),n=e.map((o,c)=>{let a=null;try{a=D(O(o))}catch{}return St(a?i(a.name):"Unreadable store file",a?i(a.file.hosts.join(", ")):"Remove it and import it again","Custom",(a?`
            <button class="small secondary" data-action="export-store" data-index="${c}">
              Export
            </button>
            <button
              class="small secondary"
              data-action="propose-store"
              data-index="${c}"
              title="Email this store file to the OQM team, to propose adding it to the extension"
            >
              Submit to OQM
            </button>
          `:"")+`<button class="small secondary" data-action="remove-store" data-index="${c}">Remove</button>`)}),s=St("Other websites","Any other store","Built-in",'<span class="muted">Read from the page\u2019s standard product data</span>');return`
    ${t?`
          <section class="card setting-card wide" id="store-confirm">
            <h2>Add ${i(t.name)}?</h2>
            <p>
              The extension will read product pages${t.file.orders?" and orders":""} on
              ${i(t.file.hosts.join(", "))}. Your browser asks you to allow that next.
            </p>
            <div class="actions">
              <button data-action="confirm-store">Add store</button>
              <button class="secondary" data-action="cancel-store">Cancel</button>
            </div>
          </section>
        `:""}
    <section class="card setting-card wide" id="added-stores">
      <h2>Stores</h2>
      <div class="table-scroll">
        <table class="store-table">
          <thead>
            <tr>
              <th scope="col">Store</th>
              <th scope="col">Websites</th>
              <th scope="col">Type</th>
              <th scope="col"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>${[...n,...r,s].join("")}</tbody>
        </table>
      </div>
      ${n.length?`
            <div class="actions">
              <button class="secondary" data-action="export-all-stores">Export all custom</button>
              <button
                class="secondary"
                data-action="propose-all-stores"
                title="Email every custom store file to the OQM team"
              >
                Submit all to OQM
              </button>
            </div>
            <small class="muted">
              Submit to OQM opens an email to the OQM team with the store file in it. Nothing is
              sent until you send the email.
            </small>
          `:""}
    </section>
    <section class="card setting-card" id="add-store">
      <h2>Add a Store</h2>
      <p>
        The quickest way: open one of your past orders' details pages on the store, open the
        sidebar, and choose
        <strong>Teach this store</strong>
        . You click the order's number and one of its products, then the name and price on two
        product pages and your cart, and the extension works out the rest.
      </p>
      <p>Or import a store file someone shared, or one you wrote from the template.</p>
      <div class="actions">
        <button class="secondary" data-action="import-store">Import a store file</button>
        <input
          id="store-file"
          type="file"
          accept=".jsonc,.json,application/json,text/plain"
          hidden
        />
      </div>
      <p>
        <a href="store-template.jsonc" download="store-template.jsonc" id="store-template">
          Download the store template
        </a>
        <span class="muted">\xB7 every field explained, for writing a store file by hand</span>
      </p>
    </section>
  `}function It(e){return e.filter(t=>{try{return D(O(t)),!0}catch{return!1}})}function $t(e){let t=D(O(e)).marketplace,r=URL.createObjectURL(new Blob([e],{type:"text/plain"})),n=document.createElement("a");n.href=r,n.download=`${t}.jsonc`,n.click(),setTimeout(()=>URL.revokeObjectURL(r),1e3)}var Rs=1800;function dn(e){let t=e.map(o=>D(O(o)).marketplace),r=e.join(`

`),n=r.length>Rs;n&&navigator.clipboard.writeText(r).catch(()=>{});let s=`Please add ${t.join(", ")} to OQM Browser Extension.

${n?"(Paste the store file here: it was copied.)":r}
`;return location.href=`mailto:${W}?subject=${encodeURIComponent(`OQM Browser Extension store: ${t.join(", ")}`)}&body=${encodeURIComponent(s)}`,n}var Tt={name:"OQM item name",quantity:"Quantity",price:"Default price",variant:"Variant",codes:"Codes",attributes:"Attributes",keywords:"Keywords",description:"Description"};function Et(e,t){let{product:r}=e,n=r.details;switch(t){case"quantity":return String(r.quantity??"");case"price":return r.priceText??"";case"variant":return r.variant??"";case"codes":return ue(r).map(s=>`${s.label||s.type}: ${s.value}`).join(`
`);case"attributes":return Object.entries(n?.specs??{}).map(([s,o])=>`${s}: ${o}`).join(`
`);case"keywords":return(n?.keywords??[]).join(", ");case"description":return n?.description??"";case"name":return e.mapping?.itemName??(e.newName||r.title)}}var un="Dismiss this order? Any of its stock already added to OQM is taken back out. The OQM items themselves are kept.";function pn(e){let t=q(e).length;return t?t===1?"An order has the same number as another order.":`${t} orders have the same number as another order.`:""}var B=e=>[e.orderId,e.key.split("#")[1]].filter(Boolean).join("~");function Ds(e){let t=e.key.split(":")[0];return(w.find(r=>r.id===t)??Oe(t))?.name??t}var Us={incoming:"Incoming",received:"Received",cancelled:"Cancelled (removes the added stock)"},_s={review:"Needs your review before it can be imported",queued:"Approved and waiting to be written to OQM",syncing:"Being written to OQM now",done:"Recorded in OQM and added to stock",error:"Could not be written to OQM. See the message below.",ignored:"Dismissed. Nothing more will be imported."},Qs={Skipped:"Left out of the import","Check stock":"A stock change may or may not have reached OQM",Recorded:"Recorded in OQM and added to stock",Linked:"Linked to an existing OQM item","New item":"A new OQM item will be created when you approve the order","Not matched":"Add to OQM links it to the OQM item with the same codes, or creates a new item"};function ln(e){return e.stockUncertain?"Check stock":e.excluded?"Skipped":e.phase==="done"?"Recorded":e.mapping?"Linked":e.choice==="new"?"New item":"Not matched"}function qs(e){let t=e.product.quantity??"?";return e.mapping?`
      <p>
        Linked to
        <strong>${i(e.mapping.itemName)}</strong>
        \xB7 adds ${t}
      </p>
    `:e.choice==="new"?`
      <p>
        Will create
        <strong>${i(e.newName)}</strong>
        \xB7 adds ${t}
      </p>
    `:""}var hn=(e,t)=>!A(e)&&t.phase!=="done"&&!t.stockUncertain;function Hs(e,t){let{product:r}=t,n=c=>{let a=Et(t,c);return a?i(a):c==="keywords"?i(C(r.source).name):'<span class="muted">None</span>'};return`<dl class="item-fields">${[`<dt>OQM item</dt><dd>${t.mapping?`${i(t.mapping.itemName)} <span class="muted">(existing OQM item)</span>`:`${n("name")} <span class="muted">(new Amount List item, unless an OQM item has the same codes)</span>`}</dd>`,`<dt>Database</dt><dd>${i(e.target.database)||'<span class="muted">Default</span>'}</dd>`,"<dt>Storage block</dt><dd>The default storage block, or else the one chosen for this order</dd>",`<dt>Order tag</dt><dd>${i(e.orderId)}</dd>`,...Object.entries(Tt).filter(([c])=>c!=="name").map(([c,a])=>`<dt>${a}</dt><dd class="field-text">${n(c)}</dd>`),t.phase==="done"||!r.quantity?"":`<dt>Added to description</dt><dd class="field-text">${i(Nr(Lr(e.orderId,r),r.quantity,"units",void 0,t.mapping?.itemName??t.newName??r.title))}</dd>`,r.url?`<dt>Link</dt><dd><a href="${i(r.url)}" target="_blank" rel="noreferrer">${i(C(r.source).name)} ${i(r.productId)}</a></dd>`:""].join("")}</dl>`}function mn(e,t){let r=e.lines[t],n=r.phase==="done",s=a=>a==="name"&&r.mapping||a==="quantity"&&n,o=Object.entries(Tt).map(([a,d])=>{let l=i(Et(r,a)),g=["codes","attributes","description"].includes(a)?`<textarea rows="4" data-field="${a}">${l}</textarea>`:`<input data-field="${a}" value="${l}" ${a==="quantity"?'type="number" min="1" step="1"':""} ${s(a)?"disabled":""} />`,k=a==="codes"||a==="attributes"?"One per line, as Name: value":a==="keywords"?"Separated by commas":a==="name"&&r.mapping?"Linked to an existing OQM item":a==="quantity"&&n?"Already added to OQM: change the amount in OQM":"";return`<label>${d}${g}${k?`<small class="muted">${k}</small>`:""}</label>`}),c=(a,d,l="")=>`
    <button
      type="button"
      class="small ${l}"
      data-action="${a}"
      data-key="${i(e.key)}"
      data-index="${t}"
    >
      ${d}
    </button>
  `;return`<div class="item-editor">${o.join("")}<div class="actions">${c("save-item","Save")}${c("cancel-item","Cancel","secondary")}</div></div>`}function Bs(e,t,r){let n=`${i(B(e))}-${r}`;if(t.stockUncertain)return`
      <div class="actions">
        <button
          class="small secondary"
          data-action="stock-happened"
          data-key="${i(e.key)}"
          data-index="${r}"
        >
          OQM's stock shows the change
        </button>
        <button
          class="small secondary"
          data-action="stock-not-happened"
          data-key="${i(e.key)}"
          data-index="${r}"
        >
          OQM's stock is unchanged
        </button>
      </div>
    `;if(t.phase==="done"){let s=Object.entries(Us).map(([o,c])=>`
          <option
            value="${o}"
            ${(t.deliveryStatus??"incoming")===o?"selected":""}
          >
            ${c}
          </option>
        `).join("");return`
      <div class="row">
        <small>OQM item: ${i(t.itemId)}</small>
        <select class="fit" aria-label="Delivery status" id="delivery-${n}">
          ${s}
        </select>
        <button
          class="small secondary"
          data-action="delivery"
          data-key="${i(e.key)}"
          data-index="${r}"
        >
          Save status
        </button>
      </div>
    `}return A(e)?"":`
    <button
      class="small secondary"
      data-action="edit"
      data-key="${i(e.key)}"
      data-index="${r}"
      title="Choose the OQM item and quantity for ${i(t.product.title)}"
    >
      ${t.mapping||t.choice==="new"?"Change match":"Match this product"}
    </button>
    <div id="resolve-${n}"></div>
  `}var Fs=(e,t)=>`item-${B(e)}-${t}`;function js(e,t,r){return hn(e,t)?`
    <button
      type="button"
      class="small secondary"
      data-action="${t.excluded?"include-item":"skip-item"}"
      data-key="${i(e.key)}"
      data-index="${r}"
      aria-label="${t.excluded?"Put back":"Leave out"} ${i(t.product.title)}"
    >
      ${t.excluded?"Put back":"Leave out"}
    </button>
  `:""}function Gs(e,t,r,n){let{product:s}=t,o=[`Qty ${s.quantity??"?"}`,s.priceText,s.variant].filter(Boolean).map(i).join(" \xB7 "),c=Fs(e,r),d=hn(e,t)||n.managing&&t.phase==="done"&&!t.stockUncertain?`
        <div class="item-tools">
          <button
            type="button"
            class="icon-edit"
            data-action="edit-item"
            data-key="${i(e.key)}"
            data-index="${r}"
            title="Edit this item's fields"
            aria-label="Edit ${i(s.title)}"
          >
            \u270E Edit
          </button>
        </div>
      `:"";return`
    <section class="line" id="line-${i(B(e))}-${r}">
      <div class="card-head">
        <div>
          <h3>${i(s.title)}</h3>
          <p class="metadata">${o}</p>
          ${qs(t)}
        </div>
        <span class="pill" title="${Qs[ln(t)]}">${ln(t)}</span>
      </div>
      <details
        class="order-item"
        id="${i(c)}"
        ${n.managing||n.open?.has(c)?"open":""}
      >
        <summary>Data sent to OQM</summary>
        <div class="item-body">${d}${Hs(e,t)}</div>
      </details>
      ${t.error?`
            <p class="inline-error">${U(t.error)}</p>
          `:""}
      ${n.managing?`
            <label class="check">
              <input type="checkbox" data-remove-line="${r}" />
              Take out of this order
            </label>
          `:n.sidebar?js(e,t,r):Bs(e,t,r)}
    </section>
  `}function Ks(e,{blocks:t,preselect:r}){let n=t.map(s=>`<option value="${i(s.id)}" ${s.id===r?"selected":""}>${i(s.label)}</option>`).join("");return`
    <label class="order-block">
      Storage block
      <select data-key="${i(e.key)}">
        <option value="">Choose a storage block</option>
        ${n}
      </select>
    </label>
  `}function Ws(e,t){let r=(d,l,g=!0)=>`<button class="${g?"secondary":""}" data-action="${d}" data-key="${i(e.key)}">${l}</button>`,n=!A(e)&&t.part!=="completed",s=q(t.purchases).includes(e),o=n&&e.approved?r("retry","Retry / reconcile"):"",c=n?r("ignore","Dismiss order"):"";if(t.sidebar)return`
      ${n&&!s&&!e.approved&&t.blocks?Ks(e,t.blocks):""}
      <div class="actions">
        ${n&&!s?r("approve","Add to OQM",!1):""} ${o}
        ${s?"":c} ${r("full-page","Open in full page")}
      </div>
    `;if(e.status==="ignored")return"";if(t.managing)return`
      <div class="actions">
        ${r("remove-from-order","Take checked items out of this order")}
        ${r("manage-done","Done",!1)}
      </div>
    `;let a=Ot(e,t.part).some(([d])=>d.phase==="done"&&!H(d));return`
    <div class="actions">
      ${r("manage","Manage order")} ${o}
      ${a?r("remove-from-oqm","Remove from OQM"):""} ${s?"":c}
    </div>
  `}function zs(e,t){if(!q(t.purchases).includes(e))return"";let{orders:r,flagged:n,inOqm:s}=hr(t.purchases,e);if(n[0]!==e)return'<div class="callout warning"><strong>Same order number.</strong> Choose which orders to keep in the order above with this number.</div>';let o=(a,d,l,g)=>`
    <li class="duplicate-copy">
      <div>
        <strong>${i(d)}</strong>
        \xB7 ${l}
        <ul>
          ${g.map(k=>`<li>${i(k)}</li>`).join("")}
        </ul>
      </div>
      <button
        type="button"
        class="icon-edit duplicate-trash"
        data-action="duplicate-trash"
        data-key="${i(e.key)}"
        data-remove="${i(a)}"
        aria-pressed="false"
        aria-label="Delete ${i(d)}"
        title="Delete"
      >
        \u{1F5D1}
      </button>
    </li>
  `,c=r.map(a=>o(a.key,`${a===e?"This order":"Order"}, saved ${new Date(a.capturedAt).toLocaleString()}`,a.status==="done"?"added to OQM from this browser":"waiting in this inbox",a.lines.map(d=>`${d.product.title} \xB7 Qty ${d.product.quantity??"?"}`)));return s&&c.unshift(o("","Order in OQM","added from another browser",s.duplicate.products)),`
    <div class="callout warning duplicate-choice">
      <strong>Same order number.</strong>
      ${c.length} orders have this number. Click the trash can on any you want to delete, then
      choose Save changes. Saving with none deleted keeps them all.
      <ul class="duplicate-copies">
        ${c.join("")}
      </ul>
      <div class="actions">
        <button class="small" data-action="duplicate" data-key="${i(e.key)}">
          Save changes
        </button>
      </div>
    </div>
  `}function gn(e){let t=e.getAttribute("aria-pressed")!=="true";e.setAttribute("aria-pressed",String(t)),e.closest(".duplicate-copy").classList.toggle("to-delete",t)}function fn(e){let r=[...e.closest(".duplicate-choice").querySelectorAll('.duplicate-trash[aria-pressed="true"]')].map(s=>s.dataset.remove??"");if(!r.length)return{remove:r};let n=r.length;return{remove:r,question:`Delete ${n===1?"this order":`these ${n} orders`}? Any of ${n===1?"its":"their"} stock already in OQM is taken back out, except stock marked received. The OQM items themselves are kept.`}}function Ot(e,t){let r=e.lines.map((n,s)=>[n,s]);return t==="pending"?r.filter(([n])=>n.phase!=="done"):t==="completed"?r.filter(([n])=>n.phase==="done"&&!H(n)):t==="received"?r.filter(([n])=>H(n)):r}var Vs={pending:"Pending",completed:"Completed",received:"Received"};function bn(e,t){let r=!A(e),n=e.error&&!e.lines.some(l=>l.error===e.error)?`
          <p class="callout warning">${U(e.error)}</p>
        `:"",s=r&&t.part!=="completed"&&e.warnings.length?`
          <div class="callout warning">${e.warnings.map(i).join("<br>")}</div>
        `:"",o=Ot(e,t.part).length,c=t.part&&o<e.lines.length?` (${o}/${e.lines.length} ${Vs[t.part]})`:"",a=t.part==="completed"?"done":e.status;return`
    <article class="card order" ${t.part!=="received"&&!(t.part==="completed"&&!A(e))?`id="order-${i(e.key)}"`:""}>
      <div class="card-head">
        <div>
          <h2>
            ${e.sourceUrl?`<a href="${i(e.sourceUrl)}" target="_blank" rel="noreferrer">Order ${i(e.orderId)}${c}</a>`:`Order ${i(e.orderId)}${c}`}
          </h2>
          <small>
            ${i(Ds(e))} \xB7 ${i(new Date(e.capturedAt).toLocaleString())} \xB7
            ${i(e.target.database)}
          </small>
        </div>
        <span class="pill ${i(a)}" title="${_s[a]}">${i(a)}</span>
      </div>
      ${zs(e,t)} ${n} ${s}
      ${Ot(e,t.part).map(([l,g])=>Gs(e,l,g,t)).join("")}
      ${Ws(e,t)}
    </article>
  `}function yn(e){let t=e.closest(".item-editor");return Object.fromEntries([...t.querySelectorAll("[data-field]")].filter(r=>!r.disabled).map(r=>[r.dataset.field,r.value]))}var u,_=[],ke=m("content"),E=document.querySelector("main"),Ys=m("feedback"),ye=!1,wn=0,Mt="",Cn=[],Ge=de()==="Firefox"?globalThis.browser?.commands:void 0,Xs=dt(Ys,m("error")),xe=dt(m("dialog-feedback"),m("dialog-error")),p=(e,t=!1)=>($.open?xe:Xs)(e,t);function ze(e,t){if(t==="origin"){le(void 0,""),Se("help"),m("panel-help").insertAdjacentHTML("afterbegin",`<p id="help-problem" class="field-error" role="alert">${U(e)} Follow step 2 below to install the server\u2019s certificate.</p>`);return}le(t,e),xe(document.getElementById(`${t}-problem`)?"Could not connect to OQM. Fix the setting marked in red, then try again.":e,!0)}async function Mn(){let{settingsProblem:e}=await chrome.storage.session.get("settingsProblem");!e||!$.open||(await chrome.storage.session.remove("settingsProblem"),ze(e.message,e.field))}chrome.storage.session.onChanged.addListener(e=>{e.settingsProblem?.newValue&&Mn()});function b(e){return document.getElementById(e)}function be(e){return`data-key="${i(e.key)}"`}var Js=()=>Object.values(u.purchases).filter(e=>e.status==="ignored"||e.status==="done"&&e.lines.some(H)).sort((e,t)=>at(t).localeCompare(at(e))),At=new Set,Ke=new Set,Nt="",Zs=(...e)=>i(e.filter(Boolean).join(" ").toLowerCase());function eo(){let e=Nt.toLowerCase().split(/\s+/).filter(Boolean);ke.querySelectorAll("[data-search]").forEach(t=>{t.hidden=!e.every(r=>t.dataset.search.includes(r))})}var An=!1,Pt=(e,t)=>`
  <div
    data-search="${Zs(`order ${e.orderId}`,...e.lines.map(r=>`${r.product.title} ${r.product.productId}`))}"
  >
    ${bn(e,{part:t,open:At,managing:Ke.has(e.key),purchases:u.purchases})}
  </div>
`;function to(){let e=Js(),t=u.completedDays;return`
    <details class="card completed" id="purchase-history" ${An?"open":""}>
      <summary>
        <h2>Received Orders (${e.length})</h2>
      </summary>
      <p class="muted">
        
        ${t?`Each is deleted ${t} day${t===1?"":"s"} after it was added.`:"They are kept until you delete them."}
        <a href="#preferences" data-setting="#completed-days">Change how long they are kept</a>
      </p>
      ${e.map(r=>Pt(r,r.status==="done"?"received":void 0)).join("")||'<p class="muted">No orders received yet.</p>'}
      ${e.length?`
            <div class="actions">
              <button class="small secondary" data-action="clear-purchase-history">
                Delete purchase history
              </button>
            </div>
          `:""}
    </details>
  `}function ro(){let e=Object.values(u.purchases).sort((n,s)=>s.capturedAt.localeCompare(n.capturedAt)),t=e.filter(n=>!A(n)),r=e.filter(n=>n.status!=="ignored"&&n.lines.some(s=>s.phase==="done"&&!H(s)));return`
    ${u.hasCredentials?"":`
          <div class="callout warning">
            You're not signed in to OQM, so nothing on this page has been confirmed as added to OQM.
            New orders wait here until you
            <a href="#settings">sign in</a>
            .
          </div>
        `}
    ${u.draft?'<div class="callout warning">A captured receipt is incomplete. <a href="#manual">Finish it</a></div>':""}
    <div class="actions page-actions">
      <input
        id="inbox-search"
        type="search"
        class="inbox-search"
        placeholder="Search orders"
        aria-label="Search orders"
        value="${i(Nt)}"
      />
      <button data-action="add-receipt" title="Type in an order the extension didn't read">
        Add Receipt by Hand
      </button>
      <button
        class="secondary"
        data-action="import-csv"
        title="Add orders from a file made by Export Purchase Inbox"
      >
        Import Purchase Inbox
      </button>
      <button
        class="secondary"
        data-action="export-csv"
        title="Download your purchase inbox as a spreadsheet"
      >
        Export Purchase Inbox
      </button>
      <input id="import-file" type="file" accept=".csv,text/csv" hidden />
    </div>
    <h2 class="section-heading">Pending Orders</h2>
    ${t.map(n=>Pt(n,"pending")).join("")||'<p class="muted">No orders waiting. New orders go to OQM by themselves; any that can\u2019t wait here.</p>'}
    <h2 class="section-heading">Completed Orders</h2>
    ${r.map(n=>Pt(n,"completed")).join("")||'<p class="muted">No orders added to OQM yet.</p>'}
    ${to()}
    <footer>
      Receipts added by hand go to OQM by themselves. Orders read from a store's details page are
      added from the sidebar. Their stock goes in the default storage block (or else the one chosen
      on each order or receipt), tagged with its order number.
      
    </footer>
  `}function Pn(){return L==="local"?"":`${so()} ${no}`}var no=`
  <button
    type="button"
    class="secondary"
    data-action="test-connection"
    title="Check the server, the sign-in service, and your sign-in"
  >
    Test connection
  </button>
`;function so(){let e=`
    <button
      type="button"
      class="secondary"
      data-action="disconnect"
      title="End your OQM session in this browser"
    >
      Log out
    </button>
  `;return u.hasCredentials?e:`
      <button type="submit" title="Open your server's sign-in page">Sign in</button>
    `}async function Ln(){let e=document.querySelector("#database")?.value;if(!u.hasCredentials||!e)return;let{blocks:t}=await h("STORAGE_BLOCKS",{database:e}).catch(()=>({blocks:[]})),r=document.querySelector("#purchaseBlock");if(!r||!t.length)return;let n=r.value,s=t.some(o=>o.id===n)?[]:[...r.selectedOptions];r.innerHTML='<option value="">Choose every time</option>'+t.map(o=>`<option value="${i(o.id)}">${i(o.label)}</option>`).join(""),n&&r.append(...s),r.value=n}var kn=()=>u.hasCredentials&&!!u.settings.database&&!u.settings.purchaseBlock;async function oo(){let{blocks:e}=await h("STORAGE_BLOCKS",{database:u.settings.database}).catch(()=>({blocks:[]})),t=document.querySelector("#manual-block");t&&(t.innerHTML='<option value="">Choose a storage block</option>'+e.map(r=>`<option value="${i(r.id)}">${i(r.label)}</option>`).join(""))}function io(){let e=u.settings;return`
    <section role="tabpanel" id="panel-connection" aria-labelledby="tab-connection" tabindex="0">
      <h2>Your OQM Connection</h2>
      <p class="muted">
        Sign in with your own OQM username and password, on your server's sign-in page. First time
        connecting?
        <button type="button" class="link" data-action="settings-tab" data-tab="help">
          See the Help tab
        </button>
      </p>
      <form id="settings-form">
        <p id="local-note" class="callout" ${L==="local"?"":"hidden"}>
          Using the extension only, without OQM: nothing can be added to OQM. To sign in, change How
          to use this extension under Advanced.
        </p>
        <!-- Disabled, not just hidden, in extension-only mode so its required fields are skipped. -->
        <fieldset id="oqm-fields" ${L==="local"?"hidden disabled":""}>
          <div class="form-grid">
            <label class="full">
              Server address
              <input
                id="origin"
                type="url"
                required
                placeholder="e.g. https://10.1.6.27"
                value="${i(e.origin)}"
              />
              <small>Just the server address. The other paths are added automatically.</small>
            </label>
          </div>
          <div id="database-field">${Dn()}</div>
          <label class="check">
            <!-- On for a new sign-in; once signed in it shows whether this one is remembered. -->
            <input
              id="remember"
              type="checkbox"
              ${u.remembered||!u.hasCredentials?"checked":""}
            />
            Stay signed in, even after the browser or extension restarts
          </label>
        </fieldset>
        <div class="actions" id="settings-actions">${Pn()}</div>
        <ul id="connection-checks" class="connection-checks" aria-live="polite"></ul>
        <details id="advanced-connection">
          <summary>Advanced</summary>
          <fieldset class="radio-group">
            <legend>How to use this extension</legend>
            ${[["oqm","With my own OQM account (recommended)"],["local","As the extension only, without signing in to OQM"]].map(([t,r])=>`
                  <label class="check">
                    <input
                      type="radio"
                      name="connection-mode"
                      value="${t}"
                      ${L===t?"checked":""}
                    />
                    ${r}
                  </label>
                `).join("")}
            <small>Without OQM, changes to these connection settings aren't saved.</small>
          </fieldset>
        </details>
      </form>
    </section>
    <section role="tabpanel" id="panel-items" aria-labelledby="tab-items" tabindex="0">
      <h2>Item Management</h2>
      <form id="items-form">
        <label>
          Default storage block
          <select id="purchaseBlock">
            <option value="">Choose every time</option>
            ${e.purchaseBlock?`
                  <option value="${i(e.purchaseBlock)}" selected>Saved block</option>
                `:""}
          </select>
          <small>
            In the default database chosen on the Connection tab. New stock from the sidebar starts
            here, and orders and receipts add their stock here, tagged with their order numbers.
            Without one, a block is chosen for each item, order and receipt. The sidebar's settings
            change this same block. Stock moved out of this block counts as received.
          </small>
        </label>
      </form>
    </section>
    <section role="tabpanel" id="panel-help" aria-labelledby="tab-help" tabindex="0">
      ${ut()} ${pt()}
    </section>
  `}var $=m("settings-dialog"),Rt=m("clear-dialog"),re="connection",L="oqm";function Se(e,t=!1){re=e,$.querySelectorAll("[role=tab]").forEach(r=>{let n=r.dataset.tab===e;r.setAttribute("aria-selected",String(n)),r.tabIndex=n?0:-1,n&&t&&r.focus({preventScroll:!0})}),$.querySelectorAll("[role=tabpanel]").forEach(r=>{r.hidden=r.id!==`panel-${e}`})}async function ao(e){let t=e.files?.[0];if(e.value="",!t)return;let r;try{r=JSON.parse(await t.text())}catch{p("That file is not an OQM backup.",!0);return}confirm("Replace all local data in this browser with this backup?")&&x(async()=>{await h("IMPORT_BACKUP",{backup:r}),p("Backup imported. Sign in again if the server changed.")})}var Nn=["theme","theme-colors","matchBrowserTheme","textSize"];async function co(e){let t=await h("EXPORT_PART",{part:e});e==="preferences"&&Object.assign(t.data,{appearance:Object.fromEntries(Nn.flatMap(r=>{let n=localStorage.getItem(r);return n===null?[]:[[r,n]]}))}),Rn(t,`oqm-browser-extension-${e}-${new Date().toISOString().slice(0,10)}.json`),p(`${Ae[e].name} exported.`)}async function lo(e){let t=e.files?.[0];if(e.value="",!t)return;let r;try{r=JSON.parse(await t.text())}catch{p("That file is not an OQM Browser Extension export. (Error FILE-03)",!0);return}let n=Ae[r.part]?.name??"this part";confirm(`Replace ${n} in this browser with this file?`)&&x(async()=>{let s=await h("IMPORT_PART",{backup:r});for(let[o,c]of Object.entries(r.data?.appearance??{}))Nn.includes(o)&&typeof c=="string"&&localStorage.setItem(o,c);kt(He()),vt(Fe()),p(`${s} imported.`)})}function Rn(e,t){let r=URL.createObjectURL(new Blob([JSON.stringify(e,null,2)],{type:"application/json"})),n=document.createElement("a");n.href=r,n.download=t,n.click(),setTimeout(()=>URL.revokeObjectURL(r),1e3)}function uo(){let e=Object.values(u.purchases);return`
    <section class="card setting-card">
      <h2>Backup</h2>
      <p class="muted">
        ${e.length} order${e.length===1?"":"s"} and ${Object.keys(u.mappings).length}
        product links are saved in this browser, with your settings. Sign-ins are never included in
        a backup.
      </p>
      <div class="actions">
        <button class="secondary" data-action="export">Export backup</button>
        <button class="secondary" data-action="import-backup">Import backup</button>
        <input id="backup-file" type="file" accept=".json,application/json" hidden />
      </div>
      <small>Importing replaces all local data in this browser with the backup.</small>
    </section>
    <section class="card setting-card" id="backup-parts">
      <h2>Export or Import One Part</h2>
      <p class="muted">
        Move just one part to another browser. Importing a part replaces only that part here.
      </p>
      <table class="part-table">
        <tbody>
          ${Object.entries(Ae).map(([t,{name:r}])=>`
                <tr>
                  <th scope="row">${i(r)}</th>
                  <td>
                    <button
                      class="small secondary"
                      data-action="export-part"
                      data-part="${t}"
                      aria-label="Export ${i(r)}"
                    >
                      Export
                    </button>
                    <button
                      class="small secondary"
                      data-action="import-part"
                      aria-label="Import ${i(r)}"
                    >
                      Import
                    </button>
                  </td>
                </tr>
              `).join("")}
        </tbody>
      </table>
      <input id="part-file" type="file" accept=".json,application/json" hidden />
      <small>User preferences include your theme colors and text size.</small>
    </section>
    <section class="card setting-card">
      <h2>Record of Stock Added</h2>
      <small>
        ${(u.history??[]).length} additions to OQM are on record. They stop old exports from
        being imported twice. Deleting them leaves OQM unchanged, but importing an old export
        afterwards may add duplicates. Your purchase history is deleted from the purchase inbox.
      </small>
      <div class="actions">
        <button class="secondary" data-action="clear-stock-record">Delete the record</button>
      </div>
    </section>
    <section class="card setting-card">
      <h2>Clear Data</h2>
      <small>Deletes everything this extension saved in this browser. OQM is not changed.</small>
      <div class="actions">
        <button class="secondary" data-action="clear">Clear all extension data</button>
      </div>
    </section>
  `}var Z=null;async function po(e){let t=e.files?.[0];if(e.value="",!!t)try{let r=await t.text();Z={text:r,store:D(O(r))},await T(),document.querySelector("#store-confirm button")?.focus()}catch(r){p(`That store file can't be used: ${S(r)}${ce(S(r))?"":" (Error FILE-06)"}`,!0)}}function Dn(){let e=u.settings.database;return _.length?`
    <div class="form-grid">
      <label class="full">
        <span class="muted">
          Choose a default Database or leave blank if you want to select a DB each time.
        </span>
        Default OQM database
        <select id="database">
          ${ht(_,e,"No default")}
        </select>
        <small>Existing orders keep their original database, even if you change this.</small>
      </label>
    </div>
  `:`<input id="database" type="hidden" value="${i(e)}" />`}async function Un(){try{_=await h("DATABASES"),m("database-field").innerHTML=Dn()}catch{}}var _n={fill:{message:"SET_NEW_ITEM_DEFAULTS",fields:ur,enabled:()=>u.fillNewItems!==!1,checked:e=>u.newItemDefaults?.[e]??e!=="defaultPrice"}};function ho(e,t,r,n){let{fields:s,enabled:o,checked:c}=_n[e],a=Object.keys(s);return`
    <label class="switch">
      <input
        id="${t}"
        type="checkbox"
        role="switch"
        data-checklist-switch="${e}"
        ${o()?"checked":""}
      />
      ${i(r)}
    </label>
    <small>${i(n)}</small>
    <fieldset class="check-list" aria-label="${i(r)}: fields" ${o()?"":"hidden"}>
      <label class="check select-all">
        <input
          type="checkbox"
          data-checklist-all="${e}"
          ${a.every(c)?"checked":""}
        />
        Select all
      </label>
      ${a.map(d=>`
            <label class="check">
              <input
                type="checkbox"
                data-checklist="${e}"
                value="${d}"
                ${c(d)?"checked":""}
              />
              ${i(s[d])}
            </label>
          `).join("")}
    </fieldset>
  `}function mo(){return`
    <section class="card setting-card" id="new-items">
      <h2>New Items</h2>
      ${ho("fill","fill-new-items","Fill in new items from the product page","On by default. Starts these fields of each new OQM item with the product page\u2019s details:")}
    </section>
  `}var Dt="";function go(){ke.querySelectorAll("[data-site-row]").forEach(e=>{e.hidden=!e.dataset.siteRow.includes(Dt.trim().toLowerCase())})}function fo(){let e=u.sidebarBlockedSites??[],t=[...new Set([...u.sidebarSites??[],...e])].sort();return t.length?`
    <input
      id="site-filter"
      type="search"
      placeholder="Filter websites"
      aria-label="Filter websites"
      value="${i(Dt)}"
    />
    <div class="site-list">
      ${t.map((r,n)=>`
            <label class="check" data-site-row="${i(r)}">
              <input
                id="sidebar-site-${n}"
                type="checkbox"
                data-sidebar-site="${i(r)}"
                ${e.includes(r)?"":"checked"}
              />
              ${i(r)}
            </label>
          `).join("")}
    </div>
  `:'<p class="muted">No websites yet.</p>'}function bo(){return de()==="Firefox"?`
      <p>
        Firefox puts sidebars on the left until you change it, and only you can, in Firefox itself:
      </p>
      <ol>
        <li>
          Right-click an empty part of Firefox\u2019s toolbar and choose
          <strong>Customize Sidebar</strong>
        </li>
        <li>
          Check
          <strong>Move sidebar to the right</strong>
          , or uncheck it for the left.
        </li>
      </ol>
      <small>This moves every Firefox sidebar, not just this one.</small>
    `:de()==="Opera"?"<small>In Opera the sidebar opens under the toolbar button, so it has no side.</small>":`
    <div class="actions">
      <button class="secondary" data-action="sidebar-side">Choose left or right</button>
    </div>
    <small>
      Opens your browser\u2019s appearance settings: change Side panel position there. It applies to
      every side panel.
    </small>
  `}function yo(){return`
    <section class="card setting-card">
      <h2>Appearance</h2>
      <label>
        Color mode
        <select id="theme">
          ${[["system","System default"],["light","Light"],["dark","Dark"]].map(([e,t])=>`<option value="${e}" ${He()===e?"selected":""}>${t}</option>`).join("")}
        </select>
      </label>
      ${ge()?`
            <label class="check">
              <input
                id="match-browser-theme"
                type="checkbox"
                ${Qe()?"checked":""}
              />
              Match browser theme
            </label>
          `:""}
      <label>
        Text size
        <select id="text-size">
          ${[["62.5","Smallest"],["75","Smaller"],["87.5","Small"],["100","Default"],["112.5","Large"],["125","Larger"],["150","Largest"]].map(([e,t])=>`<option value="${e}" ${Fe()===e?"selected":""}>${t}</option>`).join("")}
        </select>
      </label>
    </section>
    <section class="card setting-card">
      <h2 id="keyboard-shortcuts" tabindex="-1">Keyboard Shortcuts</h2>
      <ul>
        ${Cn.filter(e=>e.description).map(e=>`<li>${i(e.description)}: <strong>${e.shortcut?i(e.shortcut):"Not set"}</strong></li>`).join("")}
      </ul>
      ${!Ge||Ge.openShortcutSettings?'<div class="actions"><button class="secondary" data-action="shortcuts">Customize shortcuts</button></div>':"<small>To set them, open Firefox\u2019s Add-ons page (about:addons), click the gear, then Manage Extension Shortcuts.</small>"}
    </section>
    <section class="card setting-card">
      <h2>Purchase Inbox</h2>
      <label>
        Delete purchase history
        <select id="completed-days">
          ${[[0,"Never: keep them until I delete them"],[1,"After 1 day"],[7,"After 7 days"],[30,"After 30 days"],[90,"After 90 days"]].map(([e,t])=>`<option value="${e}" ${(u.completedDays??0)===e?"selected":""}>${t}</option>`).join("")}
        </select>
        <small>
          Received and dismissed orders are kept under Received Orders. Nothing in OQM is deleted.
        </small>
      </label>
    </section>
    ${mo()}
    <section class="card setting-card">
      <h2>Right-Click Search</h2>
      <label class="switch">
        <input
          id="search-menu"
          type="checkbox"
          role="switch"
          ${dr(u)?"checked":""}
        />
        Search OQM for selected text from the right-click menu
      </label>
      <small>
        On by default. Highlight text on a web page, right-click it and choose Search OQM: the
        results show in the sidebar.
      </small>
      <h3>Only on These Websites</h3>
      ${u.searchMenuSites?.length?u.searchMenuSites.map(e=>`
                <div class="mapping">
                  <strong>${i(e)}</strong>
                  <button
                    class="small secondary"
                    data-action="search-site-remove"
                    data-site="${i(e)}"
                    aria-label="Remove ${i(e)}"
                    title="Stop limiting right-click search to ${i(e)}"
                  >
                    Remove
                  </button>
                </div>
              `).join(""):'<p class="muted">No websites listed, so it shows on every website.</p>'}
      <form id="search-site-form">
        <label>
          Add a website
          <input id="search-site" required maxlength="253" placeholder="e.g. example.com" />
        </label>
        <button class="secondary">Add website</button>
      </form>
    </section>
    <section class="card setting-card">
      <h2>Sidebar</h2>
      <fieldset class="radio-group">
        <legend>Open the sidebar by itself</legend>
        <label class="check">
          <input type="radio" name="auto-open" value="on" ${it(u)?"checked":""} />
          Yes, on the checked websites below
        </label>
        <label class="check">
          <input type="radio" name="auto-open" value="off" ${it(u)?"":"checked"} />
          No, only when I open it
        </label>
      </fieldset>
      <h3 id="sidebar-side" tabindex="-1">Left or Right Side</h3>
      ${bo()}
      <h3 id="sidebar-sites" tabindex="-1">Websites</h3>
      <small>
        A store website is added here when you use the sidebar on it. Uncheck a website to stop the
        sidebar opening there by itself.
      </small>
      ${fo()}
    </section>
    <section class="card setting-card wide">
      <h2 id="theme-colors" tabindex="-1">Theme Colors</h2>
      <p class="muted">Editing the ${J()} theme.</p>
      ${qe.map(([e,t])=>`
            <h3>${e}</h3>
            <div class="color-grid">
              ${t.map(([r,n])=>`
                    <label>
                      <input type="color" data-color="${r}" value="${Zr(r)}" />
                      ${n}
                    </label>
                  `).join("")}
            </div>
          `).join("")}
      <button class="secondary" data-action="reset-colors">Reset ${J()} colors</button>
    </section>
  `}var wo=m("settings-search-box"),te=m("settings-search"),ve=m("settings-results");function Qn(){ve.hidden=!te.value.trim(),ve.innerHTML=an(te.value)}function qn(){te.value="",ve.hidden=!0}te.addEventListener("input",Qn);te.addEventListener("focus",Qn);te.addEventListener("keydown",e=>{e.key==="Escape"&&qn()});document.addEventListener("click",e=>{wo.contains(e.target)||(ve.hidden=!0)});ve.addEventListener("click",e=>{let t=e.target.closest("[data-index]");if(!t)return;let{page:r,target:n,tab:s}=xt[Number(t.dataset.index)];r==="settings"&&(re=s??"connection"),qn(),(location.hash.slice(1)||"review")===r?T().then(()=>Hn(n)):(We=n,location.hash=r)});var We;async function Hn(e){e==="#database"&&!_.length&&await Un();let t=document.querySelector(e);if(t?.closest("details")?.setAttribute("open",""),!t||t.closest("[hidden]")||t.type==="hidden"){p("That setting is not shown right now.",!0);return}t.scrollIntoView({block:"center"}),t.focus({preventScroll:!0})}var we=m("login-status"),ee="";async function Bn(){let e=`${u.hasCredentials}|${u.settings.origin}`;if(e===ee)return;ee=e;let t=(r="")=>{we.innerHTML=`
      Not logged in${r?` <small>${i(r)}</small>`:""}
      <button type="button" class="small" id="login-button">Log in</button>
    `};if(!u.hasCredentials)return t();we.textContent="Checking login\u2026";try{let r=await h("WHOAMI");if(e!==ee)return;we.innerHTML=`Logged in as ${i(r)} <small>${i(u.settings.origin)}</small>`}catch(r){e===ee&&t(S(r,"Login failed."))}}var je="";we.addEventListener("click",e=>{if(!e.target.closest("#login-button"))return;let t=()=>{re="connection",location.hash="settings"},{settings:r}=u,n=chrome.permissions.request({origins:[`${r.origin}/*`]}).catch(()=>!1);we.textContent="Signing in\u2026",(async()=>{try{if(!await n)throw new Error(Pe);let s=await h("SIGN_IN",{settings:r,remember:!0});_=s.databases,p(`Signed in as ${s.who}.`),ee="",await T()}catch(s){ee="",Bn(),je=S(s),t()}})()});function Fn(e){let t=pn(e),r=m("duplicate-banner");r.hidden=!t,t&&(r.querySelector("span").textContent=t,r.querySelector("a").href=`#review/${encodeURIComponent(q(e)[0].key)}`)}async function T(){let e=++wn,t=await h("STATE");if(e!==wn)return!1;u=t,ir(ar(u.storeFiles)),Bn(),Fn(u.purchases);let r=location.hash.slice(1).split("/")[0]||"review",n=r==="settings";r==="preferences"&&(Cn=await chrome.commands.getAll()),m("title").textContent=fe[r]??fe.review;let s=Object.values(u.purchases),o=l=>s.filter(g=>l.includes(g.status)).length,c={review:`${o(["review","error"])} orders need attention, ${o(["queued","syncing"])} waiting to sync, ${o(["done"])} orders recorded.`,preferences:"User preferences.",stores:"The stores this extension reads, and adding more.",data:"Back up, restore or clear the data saved in this browser.",privacy:"What the extension collects, where it goes, and why.",settings:"Sign in to OQM and manage this extension\u2019s connection.",help:"Help.",manual:"Add a receipt."};m("summary").textContent=(u.hasCredentials?"":"Not connected. ")+(c[r]??c.review),document.querySelectorAll("nav a, .help-link").forEach(l=>{let g=l.getAttribute("href")==="#"+r;l.classList.toggle("active",g),g?l.setAttribute("aria-current","page"):l.removeAttribute("aria-current")});let a={preferences:yo,stores:()=>cn(u.storeFiles??[],Z?.store),data:uo,privacy:Er,manual:()=>_r(u.draft,kn()),help:$r,settings:()=>""},d=xo();if(ke.dataset.page=r,m("refresh").hidden=r==="help"||r==="privacy",m("title").classList.toggle("sr-only",r==="help"),ke.innerHTML=(a[r]??(()=>ro()))(),n&&(m("settings-body").innerHTML=io()),d&&document.querySelector(d)?.focus({preventScroll:!0}),n){Ln();let l=!$.open;l&&(xe(""),$.show(),u.hasCredentials&&Un(),await Mn()),Se(re,l),je&&ze(je),je=""}else $.open&&$.close();return r==="help"&&vo(location.hash.split("/")[1]),r==="review"&&ko(location.hash.split("/")[1]),r==="manual"&&kn()&&oo(),!0}var Lt;function ko(e){let t=e&&decodeURIComponent(e);!t||t===Lt||(Lt=t,document.getElementById(`order-${t}`)?.scrollIntoView({block:"start"}))}function vo(e){let t=e&&document.getElementById(`code-${e}`);t&&(t.closest("details")?.setAttribute("open",""),t.classList.add("highlight"),t.scrollIntoView({block:"start"}),t.focus({preventScroll:!0}))}E.addEventListener("click",e=>{let t=e.target.closest("a[data-help-section]");if(!t)return;e.preventDefault();let r=document.getElementById(t.dataset.helpSection);r?.scrollIntoView({block:"start"}),r?.focus({preventScroll:!0})});function xo(){let e=document.activeElement;if(!(!e||!E.contains(e)||e.id==="title")&&e.id)return`#${CSS.escape(e.id)}`}async function x(e,t=!0){if(!ye){ye=!0,E.setAttribute("aria-busy","true");try{await e(),t&&await T()&&document.activeElement===document.body&&($.open?Se(re,!0):m("title").focus({preventScroll:!0}))}catch(r){$.open?ze(S(r),r.field):p(S(r),!0)}finally{ye=!1,E.removeAttribute("aria-busy")}}}function So(e,t){let r=e.lines[t],n=`${B(e)}-${t}`,s=document.getElementById(`resolve-${n}`);s.innerHTML=`
    <div class="resolve">
      <h3 tabindex="-1">Match to an OQM Item</h3>
      <label>
        Quantity
        <input
          id="quantity-${n}"
          type="number"
          min="1"
          max="1000000"
          step="1"
          value="${r.product.quantity??""}"
        />
      </label>
      <div class="search-row">
        <input
          id="query-${n}"
          aria-label="Search OQM items"
          placeholder="Search your OQM inventory"
          value="${i(r.product.title)}"
        />
        <button class="secondary" data-action="search" ${be(e)} data-index="${t}">
          Search
        </button>
      </div>
      <div class="results" id="results-${n}" data-suggesting>Looking for existing items\u2026</div>
      <label>
        OQM item ID
        <input
          id="itemId-${n}"
          placeholder="24-character item ID"
          value="${i(r.mapping?.itemId)}"
        />
      </label>
      <button class="secondary" data-action="link" ${be(e)} data-index="${t}">
        Link selected item
      </button>
      <hr />
      <label>
        New product name
        <input id="newName-${n}" value="${i(r.newName||r.product.title)}" />
      </label>
      <div class="actions">
        <button data-action="new" ${be(e)} data-index="${t}">
          Create as a new product
        </button>
        <button class="secondary" data-action="skip" ${be(e)} data-index="${t}">
          Skip this line
        </button>
      </div>
    </div>
  `,s.querySelector("h3").focus();let o=()=>document.getElementById(`results-${n}`)?.hasAttribute("data-suggesting")===!0;h("SUGGEST",{key:e.key,index:t}).then(c=>o()&&jn(e,t,c),c=>{o()&&(document.getElementById(`results-${n}`).textContent=S(c,"Search unavailable."))})}function jn(e,t,r){let n=document.getElementById(`results-${B(e)}-${t}`);n.removeAttribute("data-suggesting"),n.innerHTML=r.map(s=>`
          <div class="result">
            <div>
              <strong>${i(s.name)}</strong>
              <small>${i(s.id)} \xB7 unit: ${i(s.unit.string)}</small>
            </div>
            <button
              class="small secondary"
              data-action="select"
              ${be(e)}
              data-index="${t}"
              data-id="${i(s.id)}"
            >
              Select
            </button>
          </div>
        `).join("")||'<p class="muted">No matches.</p>'}var vn={"duplicate-trash":({b:e})=>gn(e),"edit-item":({b:e,p:t,index:r})=>{let n=e.closest(".item-body");n.innerHTML=mn(t,r),n.querySelector("input:not([disabled]), textarea")?.focus()},"cancel-item":()=>void T(),manage:({key:e})=>{Ke.add(e),T()},"manage-done":({key:e})=>{Ke.delete(e),T()},select:({b:e,id:t})=>{b(`itemId-${t}`).value=e.dataset.id},"settings-tab":({b:e})=>Se(e.dataset.tab,!0),shortcuts:()=>{Ge?Ge.openShortcutSettings?.():chrome.tabs.create({url:"chrome://extensions/shortcuts"})},"sidebar-side":()=>void chrome.tabs.create({url:"chrome://settings/appearance"}),"export-csv":()=>{br(Object.values(u.purchases))?p("Exported."):p("Nothing in the purchase inbox to export.",!0)},"add-receipt":()=>{location.hash="manual"},"import-csv":()=>b("import-file").click(),"import-backup":()=>b("backup-file").click(),"import-part":()=>b("part-file").click(),"import-store":()=>b("store-file").click(),"cancel-store":()=>{Z=null,T()},"confirm-store":()=>{if(!Z)return;let{text:e,store:t}=Z,r=chrome.permissions.request({origins:[...t.matchPatterns,...t.imagePatterns]}).catch(()=>!1);x(async()=>{if(!await r)throw new Error(`${t.name} wasn't added: the browser didn't allow the extension on its website. Add it again and choose Allow. (Error FILE-07)`);let{replaced:n}=await h("STORE_IMPORT",{text:e});Z=null,p(`${t.name} ${n?"updated":"added"}. Reload its open tabs to use it.`)})},"export-store":({index:e})=>$t(u.storeFiles?.[e]??""),"export-all-stores":()=>{let e=It(u.storeFiles??[]);e.forEach($t),p(`Exported ${e.length} store file${e.length===1?"":"s"}.`)},"propose-store":({index:e})=>xn([u.storeFiles?.[e]??""]),"propose-all-stores":()=>xn(It(u.storeFiles??[])),"remove-store":({index:e})=>{confirm("Remove this store? Products already saved from it keep working as a website.")&&x(async()=>{await h("STORE_REMOVE",{index:e}),p("Store removed.")})},clear:()=>{b("clear-confirm").value="",m("clear-error").textContent="",Rt.showModal()},"add-row":ft,"remove-row":({b:e})=>Qr(e)};function xn(e){let t=dn(e);p(`Opened an email with ${e.length} store file${e.length===1?"":"s"}. Send it to submit ${e.length===1?"it":"them"} to the OQM team.`+(t?" The files were too long for the email and were copied: paste them in.":""))}async function Ct({action:e,key:t,index:r,id:n}){await h("RESOLVE",{key:t,index:r,choice:e==="link"?"existing":e,quantity:Number(b(`quantity-${n}`).value),itemId:b(`itemId-${n}`).value.trim(),name:b(`newName-${n}`).value}),p("Saved.")}async function Sn({action:e,key:t,index:r}){await h("STOCK_RESOLVE",{key:t,index:r,happened:e==="stock-happened"}),p("Saved.")}var In={edit:({p:e,index:t})=>So(e,t),search:async({p:e,key:t,index:r,id:n})=>{let s=await h("SEARCH",{key:t,query:b(`query-${n}`).value});jn(e,r,s),p(`${s.length} found.`)},"save-item":async({b:e,key:t,index:r})=>{await h("LINE_FIELDS",{key:t,index:r,fields:yn(e)}),p("Saved.")},link:Ct,new:Ct,skip:Ct,retry:async({key:e})=>{await h("RETRY",{key:e}),p("Queued.")},"stock-happened":Sn,"stock-not-happened":Sn,"remove-from-oqm":async({key:e,p:t})=>{confirm(`Remove order ${t.orderId} from OQM? Its stock still in the storage block it was added to is taken back out of OQM. Stock already received stays, and the OQM items themselves are kept.`)&&(await h("REMOVE_FROM_OQM",{key:e}),p("Order removed from OQM."))},"remove-from-order":async({b:e,key:t,p:r})=>{let n=[...e.closest(".order").querySelectorAll("[data-remove-line]:checked")].map(s=>Number(s.dataset.removeLine));if(!n.length)return p("Check the items to take out of this order first.",!0);confirm(`Take ${n.length} item${n.length===1?"":"s"} out of order ${r.orderId}? Stock already in OQM stays there but loses its order number, so this extension stops tracking it.`)&&(await h("REMOVE_FROM_ORDER",{key:t,indexes:n}),n.length===r.lines.length&&Ke.delete(t),p("Taken out of the order."))},ignore:async({key:e})=>{confirm(un)&&(await h("IGNORE",{key:e}),p("Order dismissed."))},duplicate:async({b:e,key:t})=>{let{remove:r,question:n}=fn(e);n&&!confirm(n)||(await h("DUPLICATE",{key:t,remove:r}),p(r.length?"Changes saved. Deleted orders are listed under Received Orders.":"All orders with this number are kept."))},disconnect:async()=>{await h("DISCONNECT"),_=[],p("Logged out of OQM.")},"search-site-remove":async({b:e})=>{await h("SEARCH_SITE_REMOVE",{host:e.dataset.site}),p(`Removed ${e.dataset.site} from the right-click search websites.`)},delivery:async({key:e,index:t,id:r})=>{await h("DELIVERY",{key:e,index:t,status:b(`delivery-${r}`).value}),p("Updated.")},"clear-stock-record":async()=>{confirm("Delete the record of everything this extension added to OQM? Stock already in OQM stays. Importing an old Purchase Inbox export afterwards may add its stock again, as duplicates.")&&(await h("CLEAR_STOCK_RECORD"),p("Record of stock added deleted."))},"reset-colors":()=>{tn(),p("Colors reset.")},export:async()=>{Rn(await h("EXPORT"),`oqm-browser-extension-backup-${new Date().toISOString().slice(0,10)}.json`),p("Backup exported.")},"export-part":({b:e})=>co(e.dataset.part),"clear-purchase-history":async()=>{confirm("Delete your purchase history? Nothing in OQM changes.")&&(await h("CLEAR_PURCHASE_HISTORY"),p("Purchase history deleted."))},"test-connection":async()=>{let e=m("connection-checks");e.innerHTML='<li class="muted">Testing the connection\u2026</li>';let t=await h("TEST_CONNECTION"),r=s=>s?"\u2713":s===!1?"\u2717":"\u2013";e.innerHTML=t.map(s=>`
          <li class="check-${s.ok?"ok":s.ok===!1?"failed":"skipped"}">
            <span aria-hidden="true">${r(s.ok)}</span>
            <strong>
              ${i(s.name)}${s.ok?"":s.ok===!1?" failed":" not checked"}:
            </strong>
            ${U(s.detail)}
          </li>
        `).join("");let n=t.every(s=>s.ok);xe(n?"Connection works: every step passed.":"The connection is not working. See the first failed step below.",!n)}};E.addEventListener("click",e=>{let t=e.target.closest("button[data-action]");if(!t)return;let r=t.dataset.action,n=t.dataset.key,s=Number(t.dataset.index),o=n?u.purchases[n]:void 0,c={b:t,action:r,key:n,index:s,p:o,id:o?`${B(o)}-${s}`:""};if(Object.hasOwn(vn,r))return vn[r](c);x(async()=>{Object.hasOwn(In,r)&&await In[r](c)},!["edit","search","test-connection"].includes(r))});function Gn(e){let t=u.settings;return{origin:e,realm:t.realm,clientId:t.clientId,database:b("database").value.trim(),purchaseBlock:b("purchaseBlock").value}}var $n=Promise.resolve();function Kn(){if(L==="local")return;let e;try{e=ct(b("origin"))}catch(s){le("origin",S(s));return}let t=e===u.settings.origin?Promise.resolve(!0):chrome.permissions.request({origins:[`${e}/*`]}).catch(()=>!1),r=Gn(e),n=b("remember").checked;$n=$n.then(async()=>{try{if(!await t)throw new Error(Pe);let s=await h("SAVE_SETTINGS",{settings:r,remember:n});u.settings=r,s.databases.length&&(_=s.databases),le(void 0,""),xe("Saved.")}catch(s){ze(S(s),s.field)}})}E.addEventListener("submit",e=>{e.preventDefault();let t=e.target;if(t.id==="settings-form"&&L==="local")Kn();else if(t.id==="settings-form"){let r;try{r=ct(b("origin"))}catch(s){p(S(s),!0);return}let n=chrome.permissions.request({origins:[`${r}/*`]});x(async()=>{if(!await n)throw new Error(Pe);let s=u.settings,o=Gn(r),c=u.hasCredentials&&o.origin===s.origin,a=b("remember").checked,d=await h(c?"SAVE_SETTINGS":"SIGN_IN",{settings:o,remember:a});_=d.databases,p(d.database?`Connected as ${d.who}. Database: ${d.database}.`:`Signed in as ${d.who}. No default database: the sidebar asks for one on each page.`)})}else t.id==="manual-form"?x(async()=>{let r=document.querySelector("#manual-block")?.value;Mt=(await h("MANUAL",{confirmed:!0,capture:Br(),block:r})).message,location.hash="review"}):t.id==="search-site-form"&&x(async()=>{let r=await h("SEARCH_SITE_ADD",{host:b("search-site").value});p(`Right-click search now shows only on the listed websites, including ${r}.`)})});function Tn(e,t,r,n,s=!1){x(async()=>{await h(e,{enabled:t}),p(t?r:n)},s)}var En=e=>e.checked;E.addEventListener("change",e=>{let t=e.target;if(t.dataset.sidebarSite){let s=t.dataset.sidebarSite,o=En(t);x(async()=>{await h(o?"SIDEBAR_SITE_UNBLOCK":"SIDEBAR_SITE_BLOCK",{host:s}),p(o?`The sidebar opens on ${s} by itself again.`:`The sidebar won't open on ${s} by itself.`)});return}if(t.id==="completed-days"){let s=Number(t.value);x(async()=>{await h("SET_COMPLETED_DAYS",{days:s}),p(s?`Received Orders are deleted ${s} day${s===1?"":"s"} after they're added to OQM.`:"Received Orders are kept until you delete them.")});return}let r=t,n=r.dataset.checklistSwitch??r.dataset.checklistAll??r.dataset.checklist;if(n){let s=[...E.querySelectorAll(`[data-checklist="${n}"]`)];r.dataset.checklistAll&&s.forEach(c=>c.checked=r.checked);let o=r.dataset.checklistSwitch?{enabled:r.checked}:{fields:Object.fromEntries(s.map(c=>[c.value,c.checked]))};x(async()=>{await h(_n[n].message,o),p("Saved.")});return}if(t.id==="theme")return kt(t.value),void T().catch(s=>p(S(s),!0));if(t.id==="text-size")return vt(t.value);if(t.name==="connection-mode"){L=t.value;let s=document.querySelector("#oqm-fields");s.hidden=s.disabled=L==="local",m("local-note").hidden=L!=="local",m("settings-actions").innerHTML=Pn(),m("connection-checks").innerHTML="";return}if(t.id==="database"&&(m("purchaseBlock").innerHTML='<option value="">Choose every time</option>',Ln()),t.closest("#settings-form, #items-form"))return Kn();if(t.id==="backup-file")return void ao(e.target);if(t.id==="part-file")return void lo(e.target);if(t.id==="store-file")return void po(e.target);if(t.id==="import-file"){let s=e.target.files?.[0];return s?void x(async()=>{let{message:o}=await h("IMPORT_CSV",{text:await s.text()});p(o)}):void 0}if(t.name==="auto-open")return Tn("SET_AUTO_OPEN",t.value==="on","Auto-open on.","Auto-open off.");if(t.id==="search-menu")return Tn("SET_SEARCH_MENU",En(t),"Right-click search turned on.","Right-click search turned off.");if(t.id==="match-browser-theme")return sn(e.target.checked);t.id==="manual-store"?bt():t.form?.id==="manual-form"&&Hr(e.target)});E.addEventListener("input",e=>{let t=e.target;t.dataset.color&&en(t.dataset.color,t.value),t.id==="manual-other"?bt():t.form?.id==="manual-form"&&X(),t.id==="inbox-search"&&(Nt=t.value,eo()),t.id==="site-filter"&&(Dt=t.value,go())});ke.addEventListener("toggle",e=>{let t=e.target;t.id==="purchase-history"?An=t.open:t.classList.contains("order-item")&&(t.open?At.add(t.id):At.delete(t.id))},!0);E.addEventListener("click",e=>{let t=e.target.closest("a[data-setting]");t&&(We=t.dataset.setting)});E.addEventListener("click",e=>{Pr(e),document.getElementById("manual-form")&&X()});vr(E);$.querySelector("[role=tablist]").addEventListener("keydown",e=>{let t=e.key;if(t!=="ArrowLeft"&&t!=="ArrowRight")return;let r=[...$.querySelectorAll("[role=tab]")],n=r.findIndex(s=>s.dataset.tab===re)+(t==="ArrowLeft"?-1:1);Se(r[(n+r.length)%r.length].dataset.tab,!0)});window.addEventListener("hashchange",()=>{p(Mt),Mt="",Lt=void 0,T().then(e=>{if(!e)return;let t=We;We=void 0,t?Hn(t):!$.open&&!location.hash.includes("/")&&m("title").focus()}).catch(e=>p(S(e),!0))});m("send-feedback").href=`mailto:${W}?subject=${encodeURIComponent("OQM Browser Extension feedback")}`;m("clear-cancel").addEventListener("click",()=>Rt.close());m("clear-form").addEventListener("submit",e=>{e.preventDefault();let t=m("clear-error");if(b("clear-confirm").value.trim().toLowerCase()!=="yes"){t.textContent="",setTimeout(()=>t.textContent="Type yes to clear all extension data.",50),b("clear-confirm").focus();return}Rt.close(),x(async()=>{await h("CLEAR_ALL"),localStorage.clear(),location.hash="review",location.reload()},!1)});window.addEventListener("focus",()=>{!ye&&location.hash==="#preferences"&&T().catch(()=>{})});var Io=performance.getEntriesByType("navigation")[0];document.visibilityState==="visible"&&Io?.type!=="reload"&&h("APP_OPENED").catch(()=>{});h("CHECK_ORDERS").catch(()=>{});m("refresh").addEventListener("click",()=>{x(async()=>{p("")})});var On;chrome.storage.onChanged.addListener(e=>{e.state&&(Fn(e.state.newValue?.purchases??{}),clearTimeout(On),On=setTimeout(()=>{let t=!!document.activeElement?.matches("input,select,textarea")||!!document.querySelector(".resolve");!ye&&!t&&!["#manual","#settings"].includes(location.hash)&&T().catch(()=>{})},200))});T().catch(e=>p(S(e),!0));})();
