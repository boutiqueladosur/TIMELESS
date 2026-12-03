import { test, expect } from '@playwright/test';
import { installSupabaseMocks } from './helpers/supabaseMock.js';

test.describe('Catálogo y rechazo efectivo de concurrencia', () => {
  test('crea un producto con respuesta .single() simulada', async ({ page }) => {
    await installSupabaseMocks(page, { authenticated: true, aal: 'aal2' });
    await page.goto('/admin.html');
    await expect(page.locator('#app-view')).toBeVisible();

    await page.click('#new-product');
    await page.fill('#sku', 'TLC-105');
    await page.fill('#name', 'Cartera Araucanía');
    await page.fill('#price', '55000');
    await page.click('#save-product');

    await expect(page.locator('#products')).toContainText('Cartera Araucanía');
    await expect(page.locator('#products')).toContainText('TLC-105');
  });

  test('rechaza segunda operación concurrente y envía solo un PATCH', async ({ page }) => {
    const state = await installSupabaseMocks(page, {
      authenticated: true,
      aal: 'aal2',
      delayProductPatchMs: 350
    });

    await page.goto('/admin.html');
    await page.click('[data-edit="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"]');
    await page.fill('#name', 'Bandolera Sur Concurrencia');

    await page.evaluate(() => {
      const form = document.getElementById('product-form');
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await expect(page.locator('#products')).toContainText('Bandolera Sur Concurrencia');
    expect(state.productPatchCount).toBe(1);
    const row=page.locator('[data-row-id="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"]');
    await expect(row.locator(':scope > *')).toHaveCount(6);
    await expect(row.locator(':scope > div').nth(0)).toContainText('TLC-001');
    await expect(row.locator(':scope > div').nth(1)).toContainText('$45.000');
    await expect(row.locator(':scope > div').nth(2)).toContainText('Stock: 5');
    await expect(row.locator('.thumb')).toHaveCount(1);
  });
});


test('stock movement is explicit, blocks overdraw and refreshes actual quantity',async({page})=>{
 const state=await installSupabaseMocks(page,{authenticated:true,aal:'aal2'});
 await page.goto('/admin.html');await page.click('[data-edit="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"]');
 await expect(page.locator('#stock')).toHaveValue('5');
 await expect(page.locator('#stock-quantity')).toHaveValue('');
 await expect(page.locator('#apply-stock')).toBeDisabled();
 await page.selectOption('#stock-operation','unavailable');
 await page.fill('#stock-quantity','6');await expect(page.locator('#apply-stock')).toBeDisabled();
 await page.fill('#stock-quantity','5');await expect(page.locator('#stock-delta')).toHaveText('−5');await expect(page.locator('#stock-after')).toHaveText('0');
 await page.click('#apply-stock');await expect(page.locator('#stock')).toHaveValue('0');
 await expect(page.locator('#stock-quantity')).toHaveValue('');
 expect(state.inventoryMovements).toHaveLength(1);
 expect(state.inventoryMovements[0].quantity_delta).toBe(-5);
 await page.selectOption('#stock-operation','entry');await page.fill('#stock-quantity','5');
 await expect(page.locator('#stock-after')).toHaveText('5');await page.click('#apply-stock');
 await expect(page.locator('#stock')).toHaveValue('5');expect(state.inventoryMovements).toHaveLength(2);
 await expect(page.locator('#apply-stock')).toBeDisabled();
});
