/** The titles of the products the extension reads on a page: what it offers the sidebar. */
export async function pageProducts(worker, page) {
  await page.bringToFront();
  return worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const answer = await chrome.tabs
      .sendMessage(tab.id, { type: 'CATALOG_PRODUCTS' })
      .catch(() => undefined);
    // Undefined while the page reader has not started, so a test can wait for it.
    return answer?.data.products.map((product) => product.title);
  });
}
