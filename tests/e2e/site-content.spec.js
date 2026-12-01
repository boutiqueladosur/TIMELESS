import { test, expect } from '@playwright/test';
import { installSupabaseMocks } from './helpers/supabaseMock.js';

test.describe('Publicación, restauración y vista previa editorial', () => {
  test('actualiza vista previa desde el borrador, publica y restaura versión anterior', async ({ page }) => {
    const state = await installSupabaseMocks(page, { authenticated: true, aal: 'aal2' });
    await page.goto('/admin.html');
    await page.click('#site-open');
    await expect(page.locator('#site-edit')).toBeVisible();

    await page.fill('#site-hero_title', 'Borrador en vista previa');
    await page.click('#site-preview');
    await expect(page.locator('#site-frame')).toBeVisible();
    const frameSrc = await page.locator('#site-frame').getAttribute('src');
    expect(frameSrc).toContain('preview=');
    await expect(page.frameLocator('#site-frame').locator('#hero-commercial-slogan')).toHaveText('Borrador en vista previa');

    await page.click('#site-save');
    await expect(page.locator('#site-status')).toContainText(/publicados/i);

    page.on('dialog', (d) => d.accept());
    expect(state.siteContent.content.hero_title).toBe('Borrador en vista previa');
    await page.click('#site-restore');
    await expect(page.locator('#site-status')).toContainText(/publicados/i);
  });
});

