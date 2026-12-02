import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isolateSource,createAdminStaging} from '../server/admin-staging.mjs';
test('all staging admin and public runtime files replace production endpoint and key',async()=>{
 for(const name of ['admin.html','index.html','admin-core.js','admin-catalog.js','security-admin.js','site-content.js','public-data.js','public-renderer.js','catalogo-publico.js','catalogo-estilo.css']){
  const s=isolateSource(await readFile(new URL('../'+name,import.meta.url),'utf8'),name);
  assert.doesNotMatch(s,/nfphzvcwxyfkbucwwlcx|sb_publishable_DzvTmxOxVWY4LaKNqx2-xA_4RVK2TtS/);
  if(name.endsWith('.js'))assert.doesNotThrow(()=>new Function(s));
  if(name==='admin.html'){assert.match(s,/connect-src 'self' https:\/\/yunpjavuwakcjhixrvmv\.supabase\.co/);assert.match(s,/SOLO PRUEBAS/)}
  if(name==='index.html')assert.match(s,/Cargando catálogo ficticio/);
 }
});
test('local administrative preview serves isolated admin and denies source internals',async()=>{
 const server=createAdminStaging();
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const url='http://127.0.0.1:'+server.address().port;
 try{
  const home=await fetch(url+'/admin.html');assert.equal(home.status,200);assert.match(await home.text(),/yunpjavuwakcjhixrvmv/);
  assert.equal((await fetch(url+'/server/admin-staging.mjs')).status,404);
  assert.equal((await fetch(url+'/admin.html',{method:'POST',body:'x'})).status,405);
 }finally{await new Promise(ok=>server.close(ok))}
});

test('admin v2 removes obsolete fixed-path storage cleanup from source and staging',async()=>{
 for(const name of ['admin.html','admin-catalog.js']){
  const source=await readFile(new URL('../'+name,import.meta.url),'utf8');
  for(const content of [source,isolateSource(source,name)]){
   assert.doesNotMatch(content,/clean-unused|Eliminar 3 fotografías sobrantes|9418d6d0-8335-46b8-8d17-264250ada776/);
  }
 }
});


test('staging storefront renders fresh public cards on first response without production calls',async()=>{
 const origin='https://yunpjavuwakcjhixrvmv.supabase.co';
 const base=origin+'/storage/v1/object/public/product-images/qa/';
 const calls=[];let file='first.webp';
 const product=()=>({id:'qa-test',name:'Cartera de prueba',sku:'QA-TEST',price_clp:19990,stock:2,is_active:true,product_images:[{image_url:base+file,catalog_url:base+'catalog-'+file,sort_order:0,is_primary:true}]});
 const server=createAdminStaging({fetcher:async(url,options)=>{
  calls.push({url:String(url),key:options.headers.apikey,cache:options.cache});
  return {ok:true,json:async()=>String(url).includes('/products?')?[product(),{...product(),id:'hidden-test',is_active:false}]:[]};
 }});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const url='http://127.0.0.1:'+server.address().port;
 try{
  const res=await fetch(url+'/index.html');assert.equal(res.status,200);const html=await res.text();
  assert.match(html,/class="main-img" src="[^"]+catalog-first.webp"/);assert.match(html,/timeless-live-catalog/);assert.match(html,/data-qa-ssr="true"/);assert.equal(res.headers.get('x-timeless-render'),'server');assert.equal(res.headers.get('x-timeless-qa'),'QA-20261202-visual-03');
  assert.match(html,/http:\/\/127\.0\.0\.1:4176\/\?producto=qa-test/);
  assert.doesNotMatch(html,/hidden-test|nfphzvcwxyfkbucwwlcx|sb_publishable_DzvTmxOxVWY4LaKNqx2-xA_4RVK2TtS|56935707722/);
  file='second.webp';const next=await (await fetch(url+'/index.html')).text();assert.match(next,/catalog-second.webp/);assert.doesNotMatch(next,/first\.webp/);
  assert.equal(calls.length,4);assert.ok(calls.every(c=>c.url.startsWith(origin+'/rest/v1/')&&c.cache==='no-store'&&c.key==='sb_publishable_zu2SXvYiLCd3VOAgnaUh_Q_zCo-hPkr'));
 }finally{await new Promise(ok=>server.close(ok))}
});


test('QA static branding assets revalidate by content, while admin HTML stays no-store',async()=>{
 const server=createAdminStaging();await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port;
 try{
  const asset=await fetch(base+'/assets/logo-timeless-mariposa-estable.webp');assert.equal(asset.status,200);
  const etag=asset.headers.get('etag');assert.ok(etag);await asset.arrayBuffer();
  const again=await fetch(base+'/assets/logo-timeless-mariposa-estable.webp',{headers:{'If-None-Match':etag}});assert.equal(again.status,304);
  const page=await fetch(base+'/admin.html');assert.equal(page.headers.get('cache-control'),'no-store');assert.match(await page.text(),/QA-20261202-visual-03/);
 }finally{await new Promise(ok=>server.close(ok))}
});
