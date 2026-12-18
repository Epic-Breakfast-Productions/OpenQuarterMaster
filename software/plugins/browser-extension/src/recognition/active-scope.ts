import { addToCartButton } from '../adapters/add-to-cart';
import { selectAll } from '../adapters/select';
import { cleanText, priceInText } from './clean-name';
import { idFromUrl, type SiteProfile } from './site-profiles';

/** Finds a product view open on top of the page, such as a quick-view popup. */

const OVERLAYS = [
  'dialog[open]',
  '[role="dialog"]',
  '[aria-modal="true"]',
  '[class*="modal" i]',
  '[class*="drawer" i]',
  '[class*="overlay" i]',
  '[class*="popup" i]',
  '[class*="quick-view" i]',
  '[class*="quickview" i]',
].join(', ');
const OPEN_BY_MARKUP = 'dialog[open], [role="dialog"], [aria-modal="true"]';
/** Headings in an overlay that could be the product's name. */
export const OVERLAY_TITLE = 'h1, h2, [itemprop="name"], [class*="title" i]';
export const OVERLAY_PRICE = '[itemprop="price"], [class*="price" i]';
const BUTTONS = 'button, input[type="submit"], input[type="button"], [role="button"]';
// Smaller things are menus, tooltips and product cards, some of which use "modal" class names.
const SMALLEST = { width: 280, height: 180 };

function bigEnough(el: Element): boolean {
  const box = el.getBoundingClientRect();
  return box.width >= SMALLEST.width && box.height >= SMALLEST.height;
}
function coversCenter(el: Element, view: Window): boolean {
  const box = el.getBoundingClientRect();
  const [x, y] = [view.innerWidth / 2, view.innerHeight / 2];
  return box.left <= x && x <= box.right && box.top <= y && y <= box.bottom;
}
function isFixed(el: Element, view: Window): boolean {
  for (let up: Element | null = el; up && up !== el.ownerDocument.body; up = up.parentElement)
    if (view.getComputedStyle(up).position === 'fixed') return true;
  return false;
}
function isOpenOverlay(el: Element, view: Window): boolean {
  if (!bigEnough(el) || !coversCenter(el, view)) return false;
  // A fixed wrapper around a whole app is the page itself, not something on top of it.
  if (el.querySelector('main')) return false;
  return el.matches(OPEN_BY_MARKUP) || isFixed(el, view);
}
/** Cookie banners and age checks open the same way; only a product view has these. */
function showsProduct(overlay: Element, profile: SiteProfile | undefined, url: URL): boolean {
  if (!overlay.querySelector(OVERLAY_TITLE)) return false;
  const links = [...overlay.querySelectorAll('a[href]')];
  return (
    links.some((link) => {
      try {
        return !!idFromUrl(profile, new URL(link.getAttribute('href')!, url));
      } catch {
        return false;
      }
    }) ||
    [...overlay.querySelectorAll(BUTTONS)].some((button) => addToCartButton(button) === button) ||
    [...overlay.querySelectorAll(OVERLAY_PRICE)].some(
      (el) => !!priceInText(cleanText(el.textContent)),
    )
  );
}
/** The element on top at the middle of the screen, for overlays with generated class names. */
function fixedElementOnTop(doc: Document, view: Window): Element | null {
  const top = doc.elementFromPoint?.(view.innerWidth / 2, view.innerHeight / 2);
  let found: Element | null = null;
  for (let up = top ?? null; up && up !== doc.body; up = up.parentElement)
    if (view.getComputedStyle(up).position === 'fixed') found = up;
  return found;
}

/** The open product overlay to read instead of the page, or null when there is none. */
export function activeOverlay(
  doc: Document,
  url: URL,
  profile: SiteProfile | undefined,
): Element | null {
  const view = doc.defaultView;
  if (!view) return null;
  // On a URL that isn't an item, the store's own product view can only be an overlay.
  if (profile?.overlay && !idFromUrl(profile, url)) {
    const own = selectAll(doc, profile.overlay).find(bigEnough);
    if (own) return own;
  }
  const candidates = [...doc.querySelectorAll(OVERLAYS)].filter((el) => isOpenOverlay(el, view));
  const onTop = fixedElementOnTop(doc, view);
  if (onTop && isOpenOverlay(onTop, view)) candidates.push(onTop);
  // The last one in the page is drawn above the others.
  return candidates.reverse().find((el) => showsProduct(el, profile, url)) ?? null;
}
