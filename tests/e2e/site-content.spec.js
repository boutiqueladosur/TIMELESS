import { test, expect } from '@playwright/test';
import { installSupabaseMocks, SUPABASE_HOST, AUTH_STORAGE_KEY } from './helpers/supabaseMock.js';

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
    const state = await installSupabaseMocks(page,context);
    // A neutral document avoids the admin UI deliberately signing out non-admins
    // before the independent API authorization check can run.
    await page.route('http://127.0.0.1:4173/__rpc-test__', route =>
      route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>RPC authorization test</title>'}));
    await page.goto('/__rpc-test__');
    expect(state.authenticated).toBe(context.authenticated);
    const result = await page.evaluate(async ({host,key}) => {
      const session = JSON.parse(localStorage.getItem(key) || 'null');
      const token = session?.access_token;
      const headers = {'Content-Type':'application/json'};
      if (token) headers.Authorization = 'Bearer ' + token;
      const r = await fetch(host+'/rest/v1/rpc/get_site_content_previous',{method:'POST',headers,body:'{}'});
      return {status:r.status,body:await r.json(),hasToken: Boolean(token),role:session?.user?.app_metadata?.role};
    },{host:SUPABASE_HOST,key:AUTH_STORAGE_KEY});
    expect(result.hasToken).toBe(context.authenticated);
    if (context.authenticated) expect(result.role).toBe(context.role);
    expect(result.status).toBe(context.authenticated ? 403 : 401);
    expect(result.body.code).toBe('42501');
  });
}


test('editor counters block oversized legacy text without silently changing saved content',async({page})=>{
 const state=await installSupabaseMocks(page,{authenticated:true,aal:'aal2'});
 state.siteContent.content.hero_title='H'.repeat(120);
 await page.goto('/admin.html');await page.click('#site-open');
 await expect(page.locator('#site-edit')).toBeVisible();
 const input=page.locator('#site-hero_title'),counter=page.locator('#site-counter-hero_title');
 await expect(input).toHaveAttribute('maxlength','80');
 await expect(input).toHaveValue('H'.repeat(120));
 await expect(counter).toContainText('120 / 80');
 await expect(input).toHaveAttribute('aria-invalid','true');
 await page.click('#site-save');
 await expect(page.locator('#site-status')).toContainText('máximo 80 caracteres');
 expect(state.siteContent.content.hero_title).toBe('H'.repeat(120));
 await input.fill('Eslogan corregido');await expect(counter).toContainText('17 / 80');
 await expect(input).toHaveAttribute('aria-invalid','false');
 await page.click('#site-save');await expect(page.locator('#site-status')).toContainText(/publicados/i);
 expect(state.siteContent.content.hero_title).toBe('Eslogan corregido');
 page.on('dialog',d=>d.accept());await page.click('#site-restore');
 await expect(page.locator('#site-status')).toContainText('máximo 80 caracteres');
 expect(state.siteContent.content.hero_title).toBe('Eslogan corregido');
});

for(const width of [390,1440]){
 test('long unbroken editorial text stays inside its layout at '+width,async({page})=>{
  const state=await installSupabaseMocks(page,{authenticated:true,aal:'aal2'});
  Object.assign(state.siteContent.content,{nav_collection:'H'.repeat(100),nav_story:'H'.repeat(100),hero_title:'H'.repeat(160),hero_text:'H'.repeat(200),benefit_title:'H'.repeat(100),benefit_text:'H'.repeat(180),benefit_two_title:'H'.repeat(100),benefit_two_text:'H'.repeat(180),catalog_title:'H'.repeat(120),guide_title:'H'.repeat(120),story_title:'H'.repeat(120),story_text:'H'.repeat(600)});
  await page.setViewportSize({width,height:900});await page.goto('/index.html');
  await expect(page.locator('#catalog-title')).toHaveText('H'.repeat(120));
  await page.evaluate(()=>document.fonts.ready);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  for(const selector of ['#catalog-title','#guide-title','#story-title','.benefit strong','.benefit span']){
   expect(await page.locator(selector).first().evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  }
 });
}
