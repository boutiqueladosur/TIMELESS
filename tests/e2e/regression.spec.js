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


test('mantiene una sola vista de carga hasta recibir datos', async ({page}) => {
  await installSupabaseMocks(page);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/rest/v1/products?**', async route => {
    await gate;
    await route.fallback();
  });
  try {
    await page.goto('/admin.html');
    await expect(page.locator('#auth-loading')).toBeVisible();
    await expect(page.locator('#app-view')).toBeHidden();
    for (const id of ['products','active','stock','low']) await expect(page.locator('#stat-'+id)).toHaveText('—');
    await expect(page.locator('#products')).toHaveAttribute('aria-busy','true');
    await expect(page.locator('#products .catalog-skeleton')).toHaveCount(3);
    await expect(page.locator('#products')).not.toContainText('No hay productos');
  } finally { release(); }
  await expect(page.locator('#app-view')).toBeVisible();
  await expect(page.locator('#auth-loading')).toBeHidden();
  await expect(page.locator('#stat-products')).toHaveText('1');
  await expect(page.locator('#products')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('#products')).toContainText('Bandolera Sur');
});

test('mantiene editor oculto hasta completar carga y decodificación', async ({page}) => {
  await installSupabaseMocks(page);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/rest/v1/rpc/get_site_content_previous', async route => {
    await gate;
    await route.fallback();
  });
  await page.goto('/admin.html');
  await expect(page.locator('#app-view')).toBeVisible();
  try {
    await page.click('#site-open');
    await expect(page.locator('#site-load-status')).toBeVisible();
    await expect(page.locator('#site-edit')).toBeHidden();
  } finally { release(); }
  await expect(page.locator('#site-edit')).toBeVisible();
  await expect(page.locator('#site-hero_title')).toHaveValue('Eslogan inicial');
  for (const id of ['logo','banner']) {
    const img = page.locator('#site-preview-'+id);
    await expect(img).toHaveCSS('background-color','rgb(242, 238, 232)');
    expect(await img.evaluate(el => el.complete && el.naturalWidth > 0)).toBe(true);
  }
  await expect(page.locator('#site-load-status')).toBeHidden();
});

test('a catalog refresh preserves the existing row and image nodes',async({page})=>{
 await installSupabaseMocks(page);
 await page.goto('/admin.html');
 const row=page.locator('#products [data-row-id]').first();
 await expect(row).toBeVisible();
 const first=await row.elementHandle(),photo=await row.locator('.thumb').elementHandle();
 let release,startedResolve;
 const gate=new Promise(resolve=>{release=resolve}),started=new Promise(resolve=>{startedResolve=resolve});
 await page.route('**/rest/v1/products?**',async route=>{startedResolve();await gate;await route.fallback()});
 try{
  await page.evaluate(()=>document.getElementById('retry-load').click());
  await started;
  await expect(page.locator('#products')).toHaveAttribute('aria-busy','true');
  expect(await first.evaluate(n=>n.isConnected)).toBe(true);
  await expect(page.locator('#stat-products')).toHaveText('1');
 }finally{release()}
 await expect(page.locator('#products')).toHaveAttribute('aria-busy','false');
 expect(await first.evaluate(n=>n.isConnected)).toBe(true);
 expect(await photo.evaluate(n=>n.isConnected)).toBe(true);
});


test('no muestra el panel inicial hasta decodificar la miniatura',async({page})=>{
 await installSupabaseMocks(page);
 let release,startedResolve;
 const gate=new Promise(resolve=>{release=resolve}),started=new Promise(resolve=>{startedResolve=resolve});
 await page.route('**/storage/v1/object/public/product-images/**',async route=>{
  startedResolve();await gate;
  await route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')});
 });
 try{
  await page.goto('/admin.html',{waitUntil:'domcontentloaded'});await started;
  await expect(page.locator('#auth-loading')).toBeVisible();
  await expect(page.locator('#app-view')).toBeHidden();
 }finally{release()}
 await expect(page.locator('#app-view')).toBeVisible();
 await expect(page.locator('#auth-loading')).toBeHidden();
 await expect(page.locator('#products .thumb')).toHaveAttribute('src',/storage\/v1\/object\/public\/product-images/);
 expect(await page.locator('#products .thumb').evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
});
