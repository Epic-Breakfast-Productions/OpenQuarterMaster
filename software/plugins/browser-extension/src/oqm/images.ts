import { siteFor } from '../adapters/stores';
import { isObjectId, type InventoryItem, type Product } from '../domain';
import type { OqmClient } from './client';

const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/**
 * Saves the product's store image to OQM and attaches it to the item. Items that already have an
 * image are left alone, so repeat saves never pile up copies. Returns true when an image was added.
 */
export async function attachProductImage(
  api: OqmClient,
  item: InventoryItem,
  product: Product,
  fetcher: typeof fetch = (input, init) => fetch(input, init),
): Promise<boolean> {
  if (!product.imageUrl || item.imageIds?.length) return false;
  const response = await fetcher(product.imageUrl, {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  }).catch(() => undefined);
  if (!response?.ok)
    throw new Error(
      `The store didn't send the product picture${response ? ` (HTTP ${response.status})` : ''}. The item was saved without it. (Error IMG-01)`,
    );
  const blob = await response.blob();
  const type = (blob.type || response.headers.get('content-type') || '').split(';')[0].trim();
  const ext = IMAGE_TYPES[type];
  if (!ext)
    throw new Error(
      `The product picture is a ${type || 'unknown'} file, and OQM takes only JPEG, PNG, WebP or GIF. The item was saved without it. (Error IMG-02)`,
    );
  if (blob.size > MAX_IMAGE_BYTES)
    throw new Error(
      'The product picture is larger than 10 MB. The item was saved without it. (Error IMG-03)',
    );
  const site = siteFor(product.source);
  const image = await api.uploadImage(
    blob,
    `${product.source}-${product.productId}.${ext}`,
    product.url,
    `${product.title} (${site.name} ${site.productIdLabel} ${product.productId})`.slice(0, 500),
  );
  if (!isObjectId(image?.id))
    throw new Error(
      "OQM didn't confirm the product picture was saved. The item was saved without it. (Error IMG-04)",
    );
  await api.patchItem(item.id, { imageIds: [...(item.imageIds ?? []), image.id] });
  item.imageIds = [...(item.imageIds ?? []), image.id];
  return true;
}
