import { test, expect } from '@playwright/test';
import { installSupabaseMocks } from './helpers/supabaseMock.js';

const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

test.describe('Fotografías, eliminación y rollback', () => {
  const twoImagesProduct = [
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      category_id: null,
      sku: 'TLC-001',
      slug: 'bandolera-sur-tlc-001',
      name: 'Bandolera Sur',
      price_clp: 45000,
      sale_price_clp: null,
      stock: 5,
      low_stock_threshold: 3,
      is_active: true,
      product_images: [
        {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          image_url: 'https://nfphzvcwxyfkbucwwlcx.supabase.co/storage/v1/object/public/product-images/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cccccccc-cccc-4ccc-8ccc-cccccccccccc.webp',
          sort_order: 0,
          is_primary: true
        },
        {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbc',
          image_url: 'https://nfphzvcwxyfkbucwwlcx.supabase.co/storage/v1/object/public/product-images/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cccccccc-cccc-4ccc-8ccc-cccccccccccd.webp',
          sort_order: 1,
          is_primary: false
        }
      ]
    }
  ];

  test('reasigna fotografía principal y elimina fotografía manteniendo consistencia', async ({ page }) => {
    await installSupabaseMocks(page, {
      authenticated: true,
      aal: 'aal2',
      products: structuredClone(twoImagesProduct)
    });

    await page.goto('/admin.html');
    await page.click('[data-edit="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"]');
    await page.click('[data-primary="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbc"]');
    await expect(page.locator('#existing-images')).toContainText('Principal');

    page.on('dialog', (d) => d.accept());
    await page.click('[data-delete-image="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"]');
    await expect(page.locator('#existing-images [data-delete-image]')).toHaveCount(1);
  });

  test('ejecuta rollback sin confirmar éxito cuando falla la subida a Storage', async ({ page }) => {
    const state = await installSupabaseMocks(page, {
      authenticated: true,
      aal: 'aal2',
      products: structuredClone(twoImagesProduct),
      failStorageUpload: true
    });

    await page.goto('/admin.html');
    await page.click('[data-edit="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"]');
    await page.setInputFiles('#photo-1', {
      name: 'fallo-storage.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES
    });
    await page.click('#save-product');

    await expect(page.locator('#toast')).toContainText(/No se completó/i);
    expect(state.uploadedObjects.length).toBe(0);
  });
});

