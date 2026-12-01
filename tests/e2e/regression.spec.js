import { test, expect } from '@playwright/test';
import { installSupabaseMocks } from './helpers/supabaseMock.js';

test.describe('Estabilidad, parpadeos y errores de JavaScript', () => {
  test('resuelve vista sin errores de consola/página y calcula descuentos correctamente', async ({ page }) => {
    const pageErrors = [];
    const consoleErrors = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await installSupabaseMocks(page, { authenticated: true, aal: 'aal2' });
    await page.addInitScript(() => { window.__loginFlashes = []; new MutationObserver(() => { const el = document.getElementById('login-view'); if (el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none') window.__loginFlashes.push(Date.now()); }).observe(document, {subtree:true,childList:true,attributes:true,attributeFilter:['class']}); });
    await page.goto('/admin.html');

    await expect(page.locator('#auth-loading')).toBeHidden();
    await expect(page.locator('#app-view')).toBeVisible();

    await page.click('#new-product');
    await page.fill('#price', '100000');
    await page.fill('#discount-percent', '20');
    await expect(page.locator('#sale-price')).toHaveValue('80000');

    await page.fill('#sale-price', '75000');
    await expect(page.locator('#discount-percent')).toHaveValue('25');

    expect(await page.evaluate(() => window.__loginFlashes)).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});

