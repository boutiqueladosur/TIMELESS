import { test, expect } from '@playwright/test';
import { installSupabaseMocks, SUPABASE_HOST } from './helpers/supabaseMock.js';

test.describe('Publicación, restauración y vista previa editorial', () => {
  test('actualiza vista previa desde el borrador, publica y restaura versión anterior', async ({ page }) => {
    const state = await installSupabaseMocks(page, { authenticated: true, aal: 'aal2' });
    await page.goto('/admin.html');
    const historyRequest = page.waitForResponse(r => r.url().includes('/rest/v1/rpc/get_site_content_previous') && r.status() === 200);
    await page.click('#site-open');
    await historyRequest;
    await expect(page.locator('#site-status')).toContainText('Configuración cargada');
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
    await expect.poll(() => state.siteContent.content.hero_title).toBe('Eslogan inicial');
    await expect(page.locator('#site-status')).toContainText(/publicados/i);
  });
});


for (const context of [{authenticated:false,aal:'aal1',role:'admin'},{authenticated:true,aal:'aal1',role:'admin'},{authenticated:true,aal:'aal2',role:'viewer'}]) {
  test('RPC rechaza contexto '+JSON.stringify(context), async ({page}) => {
    await installSupabaseMocks(page,context);
    await page.goto('/admin.html');
    const result = await page.evaluate(async (host) => {
      const r = await fetch(host+'/rest/v1/rpc/get_site_content_previous',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      return {status:r.status,body:await r.json()};
    },SUPABASE_HOST);
    expect(result.status).toBe(context.authenticated ? 403 : 401);
    expect(result.body.code).toBe('42501');
  });
}
