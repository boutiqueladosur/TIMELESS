import { test, expect } from '@playwright/test';
test('public product gallery reveals decoded photos together and never requests deleted snapshots', async ({ page }) => {
 const host='https://nfphzvcwxyfkbucwwlcx.supabase.co';
 const id='1c449152-a5ec-4bb3-9788-d2338bf0ab05';
 const base=host+'/storage/v1/object/public/product-images/'+id+'/';
 const current=['current-first.png','current-second.png'];
 const requested=[];
 let release,entered;
 const gate=new Promise(resolve=>{release=resolve});
 const started=new Promise(resolve=>{entered=resolve});
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP3sAAAAASUVORK5CYII=','base64');
 await page.route(host+'/**',async route=>{
   const req=route.request(),url=new URL(req.url());
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,accept,content-type','access-control-allow-methods':'GET,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   if(url.pathname==='/rest/v1/products')return route.fulfill({status:200,headers,json:[{id,name:'Pulso Urbano Negro',sku:'TEST',price_clp:19990,stock:1,is_active:true,categories:{name:'Mochilas'},product_images:current.map((name,i)=>({image_url:base+name,catalog_url:base+name,thumb_url:base+'thumb-'+name,sort_order:i,is_primary:i===0}))}]});
   if(url.pathname==='/rest/v1/store_settings')return route.fulfill({status:200,headers,json:{whatsapp_number:'56935707722'}});
   if(url.pathname==='/rest/v1/site_content')return route.fulfill({status:200,headers,json:{content:{},updated_at:'2026-12-02T10:00:00Z'}});
   if(url.pathname.includes('/product-images/')){
     const name=url.pathname.split('/').pop();requested.push(name);
     if(name==='thumb-current-second.png'){entered();await gate;}
     return route.fulfill({status:200,headers,contentType:'image/png',body:png});
   }
   return route.fulfill({status:404,headers});
 });
 await page.goto('/',{waitUntil:'domcontentloaded'});
 const card=page.locator('#grid [data-product-id="'+id+'"]');
 try{
   await started;
   await expect(card.locator('.main-img')).toHaveCount(0);
   await expect(card.locator('.thumb img')).toHaveCount(0);
   await expect(card.locator('.photo-placeholder')).toHaveCount(1);
 }finally{release()}
 await expect(card).toHaveAttribute('data-gallery-ready','true');
 await expect(card.locator('.main-img')).toHaveCount(1);
 await expect(card.locator('.thumb img')).toHaveCount(2);
 await expect(card.locator('.main-img')).toHaveAttribute('src',base+current[0]);
 expect(requested.every(name=>current.includes(name)||current.map(x=>'thumb-'+x).includes(name))).toBe(true);
 const node=await card.locator('.main-img').elementHandle();
 await page.locator('#search').fill('Pulso');
 expect(await node.evaluate(el=>el.isConnected)).toBe(true);
});

test('server-rendered current gallery is hydrated without replacing images or re-fetching products',async({page})=>{
 const {renderCurrentHome}=await import('../../server/storefront.mjs');
 const {readFile}=await import('node:fs/promises');
 const template=await readFile('index.html','utf8');
 const id='1c449152-a5ec-4bb3-9788-d2338bf0ab05';
 const host='https://nfphzvcwxyfkbucwwlcx.supabase.co';
 const src=host+'/storage/v1/object/public/product-images/'+id+'/ssr-current.png';
 const product={id,name:'Pulso Urbano actual',sku:'TEST',price_clp:19990,stock:1,is_active:true,categories:{name:'Mochilas'},product_images:[{image_url:src,sort_order:0,is_primary:true}]};
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP3sAAAAASUVORK5CYII=','base64');
 let productRequests=0;
 await page.route(host+'/**',async route=>{
  const url=new URL(route.request().url());const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,accept,content-type','access-control-allow-methods':'GET,OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(url.pathname.includes('/rest/v1/products')){productRequests++;return route.fulfill({status:500,headers})}
  if(url.pathname.includes('/rest/v1/store_settings'))return route.fulfill({status:200,headers,json:{whatsapp_number:'56935707722'}});
  if(url.pathname.includes('/rest/v1/site_content'))return route.fulfill({status:200,headers,json:{content:{},updated_at:'2026-12-02T10:00:00Z'}});
  if(url.pathname.includes('/product-images/'))return route.fulfill({status:200,headers,body:png,contentType:'image/png'});
  return route.fulfill({status:404,headers});
 });
 await page.addInitScript(()=>{
  window.__ssrRemovals=0;
  new MutationObserver(ms=>{for(const m of ms)for(const n of m.removedNodes)if(n.nodeType===1&&(n.matches?.('#grid .main-img')||n.classList?.contains('main-img')))window.__ssrRemovals++}).observe(document,{childList:true,subtree:true});
 });
 await page.route('http://127.0.0.1:4173/',route=>route.fulfill({status:200,contentType:'text/html',body:renderCurrentHome(template,[product])}));
 await page.goto('/');
 const photo=page.locator('#grid .main-img');
 await expect(photo).toHaveAttribute('src',src);
 await expect(page.locator('#grid')).toHaveAttribute('aria-busy','false');
 await expect(page.locator('#count')).toHaveText('1 producto');
 expect(productRequests).toBe(0);
 expect(await page.evaluate(()=>window.__ssrRemovals)).toBe(0);
});


test('QA server gallery preserves card geometry and does not reveal partial bitmaps',async({page})=>{
 const {renderCurrentHome}=await import('../../server/storefront.mjs');
 const {readFile}=await import('node:fs/promises');
 const template=await readFile('index.html','utf8');
 const host='https://nfphzvcwxyfkbucwwlcx.supabase.co';
 const id='qa-gallery';const src=host+'/storage/v1/object/public/product-images/qa/first.png';
 const product={id,name:'QA Gallery',sku:'QA',price_clp:19990,stock:1,is_active:true,categories:{name:'Carteras'},product_images:[{image_url:src,sort_order:0,is_primary:true}]};
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP3sAAAAASUVORK5CYII=','base64');
 let release,entered;const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r);let requests=0;
 await page.route(host+'/**',async route=>{
  const u=new URL(route.request().url());const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,accept,content-type','access-control-allow-methods':'GET,OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(u.pathname.includes('/product-images/')){entered();await gate;return route.fulfill({status:200,headers,contentType:'image/png',body:png})}
  if(u.pathname.includes('/rest/v1/products')){requests++;return route.fulfill({status:500,headers})}
  if(u.pathname.includes('/store_settings'))return route.fulfill({status:200,headers,json:{whatsapp_number:'56935707722'}});
  if(u.pathname.includes('/site_content'))return route.fulfill({status:200,headers,json:{content:{}}});
  return route.fulfill({status:404,headers});
 });
 await page.route('http://127.0.0.1:4173/',route=>route.fulfill({status:200,contentType:'text/html',body:renderCurrentHome(template,[product]).replace('id="grid" class="grid" aria-live="polite" aria-busy="false"','id="grid" class="grid" aria-live="polite" aria-busy="false" data-qa-ssr="true"')}));
 await page.goto('/',{waitUntil:'domcontentloaded'});await started;
 const card=page.locator('#grid .card'),photo=card.locator('.main-img');const handle=await photo.elementHandle();
 let before;
 try{await expect(photo).toHaveCSS('visibility','hidden');before=await card.boundingBox();assertNotEmpty(before)}finally{release()}
 await expect(card).toHaveAttribute('data-qa-gallery-settled','true');await expect(photo).toHaveCSS('visibility','visible');
 const after=await card.boundingBox();expect(Math.abs(after.height-before.height)).toBeLessThan(2);expect(await handle.evaluate(n=>n.isConnected)).toBe(true);expect(requests).toBe(0);
 await page.locator('#search').fill('not-found');await expect(card).toHaveCount(0);
 await expect(page.locator('#grid')).toContainText('No hay productos que coincidan.');
 await expect(page.locator('#count')).toHaveText('0 productos');
 await page.locator('#search').fill('');await expect(card.locator('.main-img')).toBeVisible();
 function assertNotEmpty(rect){expect(rect?.height||0).toBeGreaterThan(100)}
});


test('a pending remote QA photo does not hide an already embedded picture',async({page})=>{
 const {renderCurrentHome}=await import('../../server/storefront.mjs');
 const {readFile}=await import('node:fs/promises');
 const template=await readFile('index.html','utf8');
 const host='https://nfphzvcwxyfkbucwwlcx.supabase.co';
 const src=host+'/storage/v1/object/public/product-images/qa/first.png';
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP3sAAAAASUVORK5CYII=';
 const product={id:'qa-mixed',name:'QA mixed',sku:'QA',price_clp:19990,stock:1,is_active:true,categories:{name:'Carteras'},product_images:[{image_url:src,sort_order:0,is_primary:true},{image_url:src.replace('first','second'),sort_order:1,is_primary:false}]};
 let release,entered;const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r);
 await page.route(host+'/**',async route=>{
  const u=new URL(route.request().url());const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,accept,content-type','access-control-allow-methods':'GET,OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(u.pathname.includes('/product-images/')){if(u.pathname.endsWith('second.png')){entered();await gate}return route.fulfill({status:200,headers,contentType:'image/png',body:Buffer.from(png,'base64')})}
  if(u.pathname.includes('/store_settings'))return route.fulfill({status:200,headers,json:{whatsapp_number:'56935707722'}});
  if(u.pathname.includes('/site_content'))return route.fulfill({status:200,headers,json:{content:{}}});
  return route.fulfill({status:404,headers});
 });
 const html=renderCurrentHome(template,[product]).replace('id="grid" class="grid" aria-live="polite" aria-busy="false"','id="grid" class="grid" aria-live="polite" aria-busy="false" data-qa-ssr="true"').replace('class="main-img" src="'+src+'"','class="main-img" src="data:image/png;base64,'+png+'" data-origin-src="'+src+'"');
 await page.route('http://127.0.0.1:4173/',route=>route.fulfill({status:200,contentType:'text/html',body:html}));
 await page.goto('/',{waitUntil:'domcontentloaded'});await started;
 const main=page.locator('#grid .main-img');const node=await main.elementHandle();
 try{await expect(main).toHaveCSS('visibility','visible');await expect(page.locator('#grid .thumb img').last()).toHaveCSS('visibility','hidden')}
 finally{release()}
 await expect(page.locator('#grid')).toHaveAttribute('data-qa-ssr','settled');await expect(main).toHaveCSS('visibility','visible');expect(await node.evaluate(n=>n.isConnected)).toBe(true);
});
