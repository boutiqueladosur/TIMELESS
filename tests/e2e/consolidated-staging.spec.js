import {test,expect} from '@playwright/test';
import {createAdminStaging} from '../../server/admin-staging.mjs';
const origin='https://yunpjavuwakcjhixrvmv.supabase.co';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const src=origin+'/storage/v1/object/public/product-images/qa/current.png';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
let server,base;
test.beforeAll(async()=>{
 server=createAdminStaging({fetcher:async url=>{
  const p=new URL(url).pathname;
  if(p==='/rest/v1/products')return Response.json([{id,name:'Cartera QA',sku:'QA',price_clp:21990,stock:2,is_active:true,categories:{name:'Carteras'},product_images:[{image_url:src,is_primary:true}]}]);
  if(p==='/rest/v1/store_settings')return Response.json([{whatsapp_number:'00000000'}]);
  if(p==='/rest/v1/site_content')return Response.json([{content:{hero_title:'Colección QA'}}]);
  if(p.includes('/product-images/'))return new Response(png,{headers:{'Content-Type':'image/png'}});
  throw Error('Unexpected QA endpoint');
 }});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));base='http://127.0.0.1:'+server.address().port;
});
test.afterAll(async()=>{if(server)await new Promise(ok=>server.close(ok))});
for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
 test('consolidated storefront reloads with decoded brand and catalog '+viewport.width,async({page})=>{
  await page.setViewportSize(viewport);
  const forbidden=[],errors=[],photoRequests=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin===base)return route.continue();
   if(u.origin===origin&&u.pathname==='/rest/v1/store_settings'){
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,accept,content-type','access-control-allow-methods':'GET,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    return route.fulfill({status:200,headers,json:{whatsapp_number:'00000000'}});
   }
   if(u.href===src){photoRequests.push(u.href);return route.fulfill({status:200,contentType:'image/png',body:png})}
   forbidden.push(u.href);return route.abort();
  });
  await page.addInitScript(()=>{
   window.__categoryRemoved=0;
   new MutationObserver(ms=>{
    for(const m of ms)for(const n of m.removedNodes)
     if(n.nodeType===1&&n.matches?.('[data-cat]'))window.__categoryRemoved++;
   }).observe(document,{childList:true,subtree:true});
  });
  for(let i=0;i<3;i++){
   const res=i===0?await page.goto(base+'/index.html'):await page.reload();
   expect(res.status()).toBe(200);expect(res.headers()['x-timeless-qa']).toBe('QA-20261202-visual-12b');
   await expect(page.locator('#grid')).toHaveAttribute('aria-busy','false');
   await expect(page.locator('#grid .card')).toHaveCount(1);
   await expect(page.locator('#categories [data-cat]')).toHaveCount(2);
   await expect(page.locator('#categories [data-cat="carteras"]')).toHaveText('Carteras');
   expect(await page.evaluate(()=>window.__categoryRemoved)).toBe(0);
   for(const selector of ['.brand-symbol','.story-logo','#grid .main-img']){
    const image=page.locator(selector);
    await expect(image).toHaveAttribute('src',/^data:image\//);
    expect(await image.evaluate(async img=>{await img.decode();return img.naturalWidth>0})).toBe(true);
   }
   await expect(page.locator('.story-logo')).toHaveCSS('mix-blend-mode','normal');
   expect(await page.evaluate(()=>document.querySelector('#qa-local-fonts').textContent.includes('Montserrat'))).toBe(true);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
  expect(photoRequests).toEqual([]);
  await page.locator('#search').fill('no-existe');await expect(page.locator('#grid .card')).toHaveCount(0);
  await page.locator('#search').fill('');await expect(page.locator('#grid .main-img')).toBeVisible();
  expect(await page.locator('#grid .main-img').evaluate(async img=>{await img.decode();return img.naturalWidth>0})).toBe(true);
  expect(forbidden).toEqual([]);expect(errors).toEqual([]);
 });
}
