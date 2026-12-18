/**
 * Finds elements with either an XPath or a CSS selector, so store files can use whichever was
 * easier to write. XPath starts with "/", "./" or "(", e.g. //h1[@id='title']; anything else is
 * CSS, e.g. h1#title.
 */

export const isXPath = (selector: string) => /^\(*\.?\//.test(selector.trim());

/**
 * Every element `selector` matches inside `scope`, in page order. A selector that is not valid
 * finds nothing, so one bad line in a store file never stops the others from working.
 */
export function selectAll(scope: ParentNode, selector: string): Element[] {
  try {
    if (!isXPath(selector)) return [...scope.querySelectorAll(selector)];
    const doc = scope.ownerDocument ?? (scope as Document);
    // Inside an element, //x means "anywhere in this element", as CSS would; XPath alone would
    // search the whole page.
    const path = scope === doc ? selector.trim() : selector.trim().replace(/^(\(*)\/\//, '$1.//');
    const found = doc.evaluate(path, scope, null, 7 /* ORDERED_NODE_SNAPSHOT_TYPE */, null);
    const elements: Element[] = [];
    for (let i = 0; i < found.snapshotLength; i++) {
      const node = found.snapshotItem(i);
      if (node?.nodeType === 1) elements.push(node as Element);
    }
    return elements;
  } catch {
    return [];
  }
}

/** The first element any of `selectors` matches, trying them in order. */
export function selectFirst(
  scope: ParentNode,
  selectors: string | readonly string[] | undefined,
): Element | null {
  for (const selector of typeof selectors === 'string' ? [selectors] : (selectors ?? [])) {
    const found = selectAll(scope, selector)[0];
    if (found) return found;
  }
  return null;
}

/** Every element any of `selectors` matches, without repeats. */
export const selectEvery = (scope: ParentNode, selectors: readonly string[] | undefined) => [
  ...new Set((selectors ?? []).flatMap((selector) => selectAll(scope, selector))),
];
