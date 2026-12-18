// Shrinks a saved web page into a small test page for tests/item-pages.
// Usage: node scripts/trim-fixture.mjs <saved-page.html> <name>
// Keeps only what the item-page reader looks at, and drops scripts, tracking and account details.
import { JSDOM, VirtualConsole } from 'jsdom';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const [input, name] = process.argv.slice(2);
if (!input || !name) throw new Error('Usage: trim-fixture <saved-page.html> <name>');

const KEEP_IN_BODY = [
  'script[type="application/ld+json"]',
  'h1',
  '#productTitle',
  '#ASIN',
  '#landingImage',
  '.a-offscreen',
  '[itemprop]',
  '[itemscope]',
  '[data-pl]',
  'dialog',
  '[role="dialog"]',
  '[aria-modal="true"]',
  'select',
  '[class*="price" i]',
  '[id*="price" i]',
  '[id*="variation_"]',
  'button',
  'input[type="submit"]',
  'a[href*="/item/"]',
].join(', ');
const KEEP_ATTRIBUTES = new Set(
  'id class href src content name property rel type value role itemprop itemtype itemscope data-pl data-testid data-test aria-label aria-modal open selected'.split(
    ' ',
  ),
);
const ADD_TO_CART = /add[\s_-]*to[\s_-]*(cart|bag|basket)/i;

const dom = new JSDOM(await readFile(input, 'utf8'), { virtualConsole: new VirtualConsole() });
const doc = dom.window.document;

/** Long text and variant lists add nothing to a test page. */
function trimStructuredData(script) {
  try {
    const data = JSON.parse(script.textContent);
    const shorten = (value) => {
      if (Array.isArray(value)) return value.slice(0, 5).map(shorten);
      if (typeof value === 'string') return value.slice(0, 300);
      if (!value || typeof value !== 'object') return value;
      const { description, review, reviews, aggregateRating, ...rest } = value;
      return Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, shorten(v)]));
    };
    script.textContent = JSON.stringify(shorten(data));
  } catch {
    script.remove();
  }
}
for (const script of doc.querySelectorAll('script')) {
  if (script.getAttribute('type') === 'application/ld+json') trimStructuredData(script);
  else script.remove();
}
for (const el of doc.querySelectorAll('style, svg, noscript, iframe, template')) el.remove();
for (const el of doc.head.querySelectorAll('link, meta')) {
  const named = el.getAttribute('property') ?? el.getAttribute('name') ?? '';
  if (el.getAttribute('rel') !== 'canonical' && !/^(og|product):/.test(named)) el.remove();
}

const wanted = new Set();
for (const el of doc.body.querySelectorAll(KEEP_IN_BODY)) {
  if ((el.tagName === 'BUTTON' || el.tagName === 'INPUT') && !ADD_TO_CART.test(el.outerHTML))
    continue;
  for (let up = el; up && up !== doc.body; up = up.parentElement) wanted.add(up);
}
for (const el of [...doc.body.querySelectorAll('*')]) {
  if (el.closest('body') && !wanted.has(el) && !wanted.has(el.parentElement)) el.remove();
}
for (const el of doc.body.querySelectorAll('*')) {
  if (!wanted.has(el)) el.remove();
  if (el.tagName === 'A') {
    // Query strings carry tracking and session values.
    const href = el.getAttribute('href') ?? '';
    el.setAttribute('href', href.split('?')[0]);
  }
  for (const { name: attribute } of [...el.attributes])
    if (!KEEP_ATTRIBUTES.has(attribute)) el.removeAttribute(attribute);
}

const html = `<!doctype html>\n${doc.documentElement.outerHTML.replace(/\n\s*\n+/g, '\n')}\n`;
await mkdir('tests/item-pages', { recursive: true });
await writeFile(`tests/item-pages/${name}.html`, html);
console.log(`tests/item-pages/${name}.html: ${(html.length / 1024).toFixed(1)} KB`);
