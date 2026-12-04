/** Stress test only: 14 fictitious products, 70 distinct URLs, same real WebP bytes.
 * No production calls, no real inventory or credential modifications. Browser timings
 * are local CI measurements, not WAN or Cloudflare CPU measurements. */
import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createAdminStaging} from '../../server/admin-staging.mjs';
const origin='https://yunpjavuwakcjhixrvmv.supabase.co';
const photo=await readFile(new URL('../../assets/logo-timeless-mariposa-estable.webp',import.meta.url));
const products=Array.from({length:14},(_,i)=>({
 id:'qa-scale-'+String(i+1).padStart(2,'0'),sku:'QA-'+i,name:'Producto ficticio '+String(i+1).padStart(2,'0'),price_clp:19990+i*1000,stock:i===0?0:5,is_active:true,categories:{name:['Carteras','Bolsos','Mochilas'][i%3]},
 product_images:Array.from({length:5},(_,j)=>({image_url:origin+'/storage/v1/object/public/product-images/qa-scale/'+i+'/'+j+'.webp',sort_order:j,is_primary:j===0}))
}));
const allowedPhotos=new Set(products.flatMap(p=>p.product_images.map(i=>i.image_url)));
let server,base,serverPhotoRequests=0,serverCatalogRequests=0;
test.beforeAll(async()=>{
 server=createAdminStaging({fetcher:async url=>{
  const u=new URL(url);
  if(u.origin!==origin)throw Error('Unexpected origin');
  if(u.pathname==='/rest/v1/products'){serverCatalogRequests++;return Response.json(products);}
  if(u.pathname==='/rest/v1/store_settings')return Response.json([{whatsapp_number:'00000000'}]);
  if(u.pathname==='/rest/v1/site_content')return Response.json([{content:{hero_title:'Colección ficticia QA'}}]);
  if(allowedPhotos.has(u.href)){serverPhotoRequests++;return new Response(photo,{headers:{'Content-Type':'image/webp','Content-Length':String(photo.length)}});}
  throw Error('Unexpected isolated endpoint');
 }});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));base='http://127.0.0.1:'+server.address().port;
});
test.afterAll(async()=>{if(server)await new Promise(ok=>server.close(ok))});
for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
 test('full synthetic catalog first paint and scroll '+viewport.width,async({page},testInfo)=>{
  await page.setViewportSize(viewport);
  const errors=[],forbidden=[],clientPhotos=new Set();
  let clientCatalogRequests=0;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin===base)return route.continue();
   if(allowedPhotos.has(u.href)){clientPhotos.add(u.href);return route.fulfill({status:200,contentType:'image/webp',body:photo});}
   if(u.origin===origin&&u.pathname==='/rest/v1/store_settings'){
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,accept,content-type','access-control-allow-methods':'GET,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    return route.fulfill({status:200,headers,json:{whatsapp_number:'00000000'}});
   }
   if(u.pathname==='/rest/v1/products')clientCatalogRequests++;
   forbidden.push(u.href);return route.abort();
  });
  const results=[];
  for(let round=0;round<2;round++){
   const beforeServerPhotos=serverPhotoRequests,beforeCatalog=serverCatalogRequests;
   clientPhotos.clear();
   const response=round===0?await page.goto(base+'/index.html'):await page.reload();
   expect(response.status()).toBe(200);
   expect(response.headers()['x-timeless-initial-images']).toBe('12/70');
   const htmlBytes=(await response.body()).length;
   expect(htmlBytes).toBeLessThan(3*1024*1024);
   expect(serverPhotoRequests-beforeServerPhotos).toBe(12);
   expect(serverCatalogRequests-beforeCatalog).toBe(1);
   await expect(page.locator('#grid')).toHaveAttribute('data-qa-ssr','settled');
   await expect(page.locator('#grid')).toHaveAttribute('aria-busy','false');
   await expect(page.locator('#grid .card')).toHaveCount(14);
   await expect(page.locator('#grid .thumb img')).toHaveCount(70);
   await expect(page.locator('#grid .main-img')).toHaveCount(14);
   await expect(page.locator('#grid .stock-out')).toHaveCount(1);
   await expect(page.locator('#grid .stock-out .add')).toHaveText('Consultar disponibilidad');
   const initial=await page.evaluate(()=>{
    const images=[...document.querySelectorAll('#grid img')];
    window.__scaleNodes=images;
    window.__scaleMutations={src:0,removed:0};
    new MutationObserver(ms=>{for(const m of ms){
     if(m.type==='attributes'&&m.target.matches('#grid img'))window.__scaleMutations.src++;
     if(m.type==='childList'&&m.target.closest?.('#grid'))for(const n of m.removedNodes)if(n.nodeType===1)window.__scaleMutations.removed+=(n.matches('img')?1:0)+n.querySelectorAll('img').length;
    }}).observe(document.getElementById('grid'),{subtree:true,childList:true,attributes:true,attributeFilter:['src']});
    return {images:images.length,decoded:images.filter(x=>x.complete&&x.naturalWidth>0).length,readyMs:Math.round(performance.now()),ttfbMs:Math.round(performance.getEntriesByType('navigation')[0].responseStart),overflow:document.documentElement.scrollWidth>innerWidth+1};
   });
   expect(initial.decoded).toBe(84);expect(initial.overflow).toBe(false);
   for(let i=0;i<=8;i++){await page.evaluate(i=>scrollTo(0,(document.documentElement.scrollHeight-innerHeight)*i/8),i);await page.waitForTimeout(50);}
   const end=await page.evaluate(()=>({stable:window.__scaleNodes.every(n=>n.isConnected&&n.complete&&n.naturalWidth>0),mutations:window.__scaleMutations}));
   expect(end.stable).toBe(true);expect(end.mutations).toEqual({src:0,removed:0});
   const metrics={width:viewport.width,round,uniqueURLs:70,syntheticPhotoBytes:photo.length,htmlBytes,serverPhotoRequests:serverPhotoRequests-beforeServerPhotos,clientPhotoURLs:clientPhotos.size,clientCatalogRequests,...initial,...end};
   results.push(metrics);console.log('SCALE_METRICS '+JSON.stringify(metrics));
  }
  await testInfo.attach('scale-metrics',{body:JSON.stringify(results,null,2),contentType:'application/json'});
  expect(clientCatalogRequests).toBe(0);expect(errors).toEqual([]);expect(forbidden).toEqual([]);
 });
}
