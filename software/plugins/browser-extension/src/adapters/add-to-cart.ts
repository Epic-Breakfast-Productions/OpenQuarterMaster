/** Every supported store labels the button "Add to cart" (or bag/basket), so one rule fits all. */
const ADD_TO_CART = /\badd[\s_-]+to[\s_-]+(cart|basket|bag|trolley)\b/i;

/** The store's "Add to cart" button that `target` is in, or null for any other click. */
export function addToCartButton(target: EventTarget | null): Element | null {
  const el = (target as Element | null)?.closest?.(
    'button, a, input[type="submit"], input[type="button"], [role="button"]',
  );
  if (!el) return null;
  // Some buttons, like Amazon's, have no text of their own: check their ID, name and the
  // element that labels them too.
  const labelledBy = (el.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .map((id) => (id && el.ownerDocument.getElementById(id)?.textContent) || '');
  const label = [
    el.getAttribute('aria-label'),
    el.getAttribute('value'),
    el.textContent,
    el.id,
    el.getAttribute('name'),
    ...labelledBy,
  ].join(' ');
  return ADD_TO_CART.test(label) ? el : null;
}
