import { test, expect } from '@playwright/test';
import { installSupabaseMocks } from './helpers/supabaseMock.js';

test.describe('Autenticación, MFA y sesiones', () => {
  test('inicia sesión con credenciales válidas y muestra el panel', async ({ page }) => {
    await installSupabaseMocks(page, { authenticated: false, aal: 'aal2' });
    await page.goto('/admin.html');
    await expect(page.locator('#login-view')).toBeVisible();

    await page.fill('#login-email', 'admin@timelesstco.cl');
    await page.fill('#login-password', 'ClaveSegura123!');
    await page.click('#login-form button[type="submit"]');

    await expect(page.locator('#app-view')).toBeVisible();
  });

  test('rechaza credenciales inválidas y mantiene #login-view visible', async ({ page }) => {
    await installSupabaseMocks(page, { authenticated: false, loginShouldFail: true });
    await page.goto('/admin.html');

    await page.fill('#login-email', 'admin@timelesstco.cl');
    await page.fill('#login-password', 'ClaveErronea!');
    await page.click('#login-form button[type="submit"]');

    await expect(page.locator('#login-view')).toBeVisible();
    await expect(page.locator('#login-error')).toBeVisible();
  });

  test('exige verificación TOTP en aal1, rechaza código inválido y habilita con 6 dígitos', async ({ page }) => {
    await installSupabaseMocks(page, { authenticated: true, aal: 'aal1' });
    await page.goto('/admin.html');
    await expect(page.locator('#security-gate')).toBeVisible();

    await page.fill('#security-code', '123');
    await page.click('#security-verify');
    await expect(page.locator('#security-error')).toBeVisible();

    await page.fill('#security-code', '654321');
    await page.click('#security-verify');
    await expect(page.locator('#security-gate')).toBeHidden();
    await expect(page.locator('#app-view')).toBeVisible();
  });

  test('expira sesión por inactividad y sincroniza el cierre entre pestañas', async ({ page, context }) => {
    await installSupabaseMocks(page, { authenticated: true, aal: 'aal2' });
    const tab2 = await context.newPage();
    await installSupabaseMocks(tab2, { authenticated: true, aal: 'aal2' });

    await page.goto('/admin.html');
    await tab2.goto('/admin.html');
    await expect(page.locator('#app-view')).toBeVisible();
    await expect(tab2.locator('#app-view')).toBeVisible();

    await page.evaluate(() => {
      localStorage.setItem('timeless_admin_last_activity', String(Date.now() - 31 * 60 * 1000));
      window.dispatchEvent(new Event('pointerdown'));
    });

    await expect(page.locator('#login-view')).toBeVisible();

    await page.evaluate(() => {
      localStorage.removeItem('timeless_admin_last_activity');
      window.dispatchEvent(new StorageEvent('storage', {
        key: 'timeless_admin_last_activity',
        oldValue: String(Date.now()),
        newValue: null
      }));
    });

    await expect(tab2.locator('#login-view')).toBeVisible();
  });
});

