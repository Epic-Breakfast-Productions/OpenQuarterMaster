import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type InventoryItem, type Product } from '../src/domain';
import { OqmClient } from '../src/oqm/client';
import { attachProductImage } from '../src/oqm/images';

const IMAGE_ID = 'a'.repeat(24);
const product: Product = {
  source: 'amazon',
  marketplace: 'amazon.com',
  productId: 'B012345678',
  url: 'https://www.amazon.com/dp/B012345678',
  title: 'USB cable',
  quantity: 1,
  imageUrl: 'https://m.media-amazon.com/images/I/cable.jpg',
};
const item = (imageIds: string[] = []): InventoryItem => ({
  id: 'b'.repeat(24),
  name: 'USB cable',
  unit: { string: 'units' },
  attributes: {},
  imageIds,
});
const png = () =>
  new Response(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }), {
    status: 200,
  });

function fakeApi() {
  return {
    uploadImage: vi.fn(async () => ({ id: IMAGE_ID })),
    patchItem: vi.fn(async () => ({})),
  } as unknown as OqmClient & {
    uploadImage: ReturnType<typeof vi.fn>;
    patchItem: ReturnType<typeof vi.fn>;
  };
}

describe('attachProductImage', () => {
  it('uploads the store image and adds it to the item', async () => {
    const api = fakeApi();
    const fetcher = vi.fn(async () => png());
    const target = item();
    expect(await attachProductImage(api, target, product, fetcher)).toBe(true);
    expect(fetcher).toHaveBeenCalledWith(product.imageUrl, expect.anything());
    const [blob, fileName, source] = api.uploadImage.mock.calls[0];
    expect((blob as Blob).type).toBe('image/png');
    expect(fileName).toBe('amazon-B012345678.png');
    expect(source).toBe(product.url);
    expect(api.patchItem).toHaveBeenCalledWith(target.id, { imageIds: [IMAGE_ID] });
    expect(target.imageIds).toEqual([IMAGE_ID]);
  });

  it('leaves items that already have an image, and products without one, alone', async () => {
    const api = fakeApi();
    const fetcher = vi.fn(async () => png());
    expect(await attachProductImage(api, item(['c'.repeat(24)]), product, fetcher)).toBe(false);
    expect(
      await attachProductImage(api, item(), { ...product, imageUrl: undefined }, fetcher),
    ).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
    expect(api.uploadImage).not.toHaveBeenCalled();
  });

  it('rejects downloads that are not images', async () => {
    const api = fakeApi();
    const fetcher = vi.fn(
      async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }),
    );
    await expect(attachProductImage(api, item(), product, fetcher)).rejects.toThrow(
      /only JPEG, PNG, WebP or GIF.*IMG-02/,
    );
    expect(api.uploadImage).not.toHaveBeenCalled();
  });
});

describe('OqmClient.uploadImage', () => {
  it('posts multipart form data to the database media endpoint', async () => {
    const fetcher = vi.fn(async () => Response.json({ id: IMAGE_ID }));
    const api = new OqmClient(
      { ...DEFAULT_SETTINGS, origin: 'https://oqm.example', database: 'main' },
      async () => 'token',
      fetcher as unknown as typeof fetch,
    );
    const result = await api.uploadImage(new Blob(['x'], { type: 'image/png' }), 'a.png', 'src');
    expect(result.id).toBe(IMAGE_ID);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://oqm.example/core/api/api/v1/db/main/media/image');
    expect(init.method).toBe('POST');
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.headers as Record<string, string>)['Content-Type']).toBeUndefined();
    const form = init.body as FormData;
    expect(form.get('fileName')).toBe('a.png');
    expect(form.get('source')).toBe('src');
    expect(form.get('file')).toBeInstanceOf(Blob);
  });
});
