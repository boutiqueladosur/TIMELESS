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
  calls.push({url:String(url),key:options.headers?.apikey,cache:options.cache});
  return {ok:true,json:async()=>String(url).includes('/products?')?[product(),{...product(),id:'hidden-test',is_active:false}]:[]};
 }});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const url='http://127.0.0.1:'+server.address().port;
 try{
  const res=await fetch(url+'/index.html');assert.equal(res.status,200);const html=await res.text();
  assert.match(html,/class="main-img" src="[^"]+catalog-first.webp"/);assert.match(html,/timeless-live-catalog/);assert.match(html,/data-qa-ssr="true"/);assert.equal(res.headers.get('x-timeless-render'),'server');assert.equal(res.headers.get('x-timeless-qa'),'QA-20261202-visual-12a');
  assert.match(html,/http:\/\/127\.0\.0\.1:4176\/\?producto=qa-test/);
  assert.doesNotMatch(html,/hidden-test|nfphzvcwxyfkbucwwlcx|sb_publishable_DzvTmxOxVWY4LaKNqx2-xA_4RVK2TtS|56935707722/);
  file='second.webp';const next=await (await fetch(url+'/index.html')).text();assert.match(next,/catalog-second.webp/);assert.doesNotMatch(next,/first\.webp/);
  const apiCalls=calls.filter(c=>c.url.includes('/rest/v1/'));assert.equal(apiCalls.length,6);assert.ok(apiCalls.every(c=>c.url.startsWith(origin+'/rest/v1/')&&c.cache==='no-store'&&c.key==='sb_publishable_zu2SXvYiLCd3VOAgnaUh_Q_zCo-hPkr'));
 }finally{await new Promise(ok=>server.close(ok))}
});


test('QA static branding assets revalidate by content, while admin HTML stays no-store',async()=>{
 const server=createAdminStaging();await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port;
 try{
  const asset=await fetch(base+'/assets/logo-timeless-mariposa-estable.webp');assert.equal(asset.status,200);
  const etag=asset.headers.get('etag');assert.ok(etag);await asset.arrayBuffer();
  const again=await fetch(base+'/assets/logo-timeless-mariposa-estable.webp',{headers:{'If-None-Match':etag}});assert.equal(again.status,304);
  const page=await fetch(base+'/admin.html');assert.equal(page.headers.get('cache-control'),'no-store');assert.match(await page.text(),/QA-20261202-visual-12a/);
 }finally{await new Promise(ok=>server.close(ok))}
});


test('QA first response includes current hero text and bytes from only current public image URLs',async()=>{
 const origin='https://yunpjavuwakcjhixrvmv.supabase.co';
 const base=origin+'/storage/v1/object/public/product-images/qa/';let current='fresh.webp';const calls=[];
 const server=createAdminStaging({fetcher:async(url,opts)=>{
  calls.push(String(url));const p=new URL(url).pathname;
  if(p==='/rest/v1/products')return Response.json([{id:'qa',name:'QA',sku:'QA',price_clp:1000,is_active:true,stock:1,product_images:[{image_url:base+current,is_primary:true}]}]);
  if(p==='/rest/v1/site_content')return Response.json([{content:{hero_title:'Actual <seguro>',hero_text:'Texto vigente'}}]);
  if(p==='/rest/v1/store_settings')return Response.json([]);
  if(p.startsWith('/storage/v1/object/public/product-images/'))return new Response(Buffer.from('fake-image-test'),{headers:{'Content-Type':'image/webp'}});
  throw Error('Unexpected request');
 }});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const url='http://127.0.0.1:'+server.address().port+'/index.html';
 try{
  const res=await fetch(url),html=await res.text();assert.equal(res.status,200);assert.equal(res.headers.get('x-timeless-initial-images'),'1/1');
  assert.match(html,/id="hero-commercial-slogan">Actual &lt;seguro&gt;<\/p>/);assert.match(html,/id="hero-commercial-text">Texto vigente<\/p>/);
  assert.match(html,/src="data:image\/webp;base64,[^"]+" data-origin-src="[^"]+fresh.webp"/);assert.match(html,/data-qa-ssr="settled"/);assert.doesNotMatch(html,/<p id="hero-commercial-slogan">Detalles que reflejan tu esencia\.<\/p>/);
  current='replacement.webp';const next=await (await fetch(url)).text();assert.doesNotMatch(next,/fresh\.webp/);assert.match(next,/replacement\.webp/);
  assert.ok(calls.every(u=>u.startsWith(origin+'/')));
 }finally{await new Promise(ok=>server.close(ok))}
});


test('QA product without photographs embeds the compact WebP fallback without a remote image request',async()=>{
 const server=createAdminStaging({fetcher:async(url)=>{
  const path=new URL(url).pathname;
  if(path==='/rest/v1/products')return Response.json([{id:'qa-empty',name:'Sin foto',is_active:true,price_clp:1000,stock:1,product_images:[]}]);
  if(path==='/rest/v1/store_settings'||path==='/rest/v1/site_content')return Response.json([]);
  throw Error('No remote photo should be requested');
 }});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 try{
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/index.html');const html=await response.text();
  assert.equal(response.status,200);assert.equal(response.headers.get('x-timeless-initial-images'),'1/1');
  assert.match(html,/class="main-img" src="data:image\/webp;base64,[^"]+" data-origin-src="assets\/logo-timeless-mariposa-estable.webp"/);
  assert.match(html,/data-qa-ssr="settled"/);
 }finally{await new Promise(ok=>server.close(ok))}
});


test('default storefront and root serve embedded brand; preview retains editable source',async()=>{
 const server=createAdminStaging({fetcher:async(url)=>{
  if(['/rest/v1/products','/rest/v1/store_settings','/rest/v1/site_content'].includes(new URL(url).pathname))return Response.json([]);
  throw Error('Unexpected request');
 }});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const url='http://127.0.0.1:'+server.address().port;
 try{
  const main=await fetch(url+'/index.html'),root=await fetch(url+'/?producto=qa'),preview=await fetch(url+'/index.html?preview=1');
  assert.equal(main.status,200);assert.equal(root.status,200);assert.equal(preview.status,200);
  assert.equal(main.headers.get('x-timeless-qa-logo'),'inline');assert.equal(root.headers.get('x-timeless-qa-logo'),'inline');assert.equal(preview.headers.get('x-timeless-qa-logo'),'normal');
  assert.equal(preview.headers.get('x-timeless-qa-fonts'),'local');
  assert.match(await preview.text(),/class="brand-symbol" src="assets\/logo-timeless-mariposa-estable.webp"/);
  assert.match(await root.text(),/id="grid"/);
  const html=await main.text(),original=await readFile(new URL('../assets/logo-timeless-mariposa-estable.webp',import.meta.url));
  for(const cls of ['brand-symbol','story-logo']){
   const tag=html.match(new RegExp('<img class="'+cls+'" src="data:image/webp;base64,([^"]+)" data-qa-brand-source="assets/logo-timeless-mariposa-estable.webp"'));
   assert.ok(tag,cls);assert.deepEqual(Buffer.from(tag[1],'base64'),original);
  }
  assert.doesNotMatch(html,/\.story \.story-logo\{[^}]*mix-blend-mode:(?:lighten|screen)/);
  assert.match(html,/LOGO INCORPORADO/);
 }finally{await new Promise(ok=>server.close(ok))}
});

test('default storefront retains both original font families without remote requests or late swaps',async()=>{
 const server=createAdminStaging({fetcher:async(url)=>{
  if(['/rest/v1/products','/rest/v1/store_settings','/rest/v1/site_content'].includes(new URL(url).pathname))return Response.json([]);
  throw Error('Unexpected request');
 }});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 try{
  const base='http://127.0.0.1:'+server.address().port;
  const response=await fetch(base+'/index.html');
  assert.equal(response.status,200);
  assert.equal(response.headers.get('x-timeless-qa-fonts'),'local');
  assert.equal(response.headers.get('x-timeless-qa-logo'),'inline');
  const html=await response.text();
  assert.doesNotMatch(html,/<link[^>]+href="https:\/\/fonts\.(?:googleapis|gstatic)\.com/);
  assert.match(html,/font-src 'self' data:/);
  assert.match(html,/TIPOGRAFÍAS LOCALES · LOGO INCORPORADO/);
  assert.equal((html.match(/font-display:optional/g)||[]).length,2);
  for(const [family,file] of [['Montserrat','montserrat'],['Cormorant Garamond','cormorant-garamond']]){
   const match=html.match(new RegExp('font-family:"'+family+'";[^}]*?src:url\\(data:font/woff2;base64,([^)]*)\\)'));
   assert.ok(match,family);
   const bytes=await readFile(new URL('../assets/fonts/'+file+'-latin-wght.woff2',import.meta.url));
   assert.equal(bytes.subarray(0,4).toString(),'wOF2');
   assert.deepEqual(Buffer.from(match[1],'base64'),bytes);
  }
 }finally{await new Promise(ok=>server.close(ok))}
});


test('staging category links render the filtered collection on the first response',async()=>{
 const server=createAdminStaging({fetcher:async url=>{
  const p=new URL(url).pathname;
  if(p==='/rest/v1/products')return Response.json([
   {id:'qa-car',name:'Cartera QA',is_active:true,price_clp:1000,stock:1,categories:{name:'Carteras'},product_images:[]},
   {id:'qa-moc',name:'Mochila QA',is_active:true,price_clp:1000,stock:1,categories:{name:'Mochilas'},product_images:[]}
  ]);
  if(p==='/rest/v1/store_settings'||p==='/rest/v1/site_content')return Response.json([]);
  throw Error('Unexpected request');
 }});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port;
 try{
  const main=await (await fetch(base+'/')).text();
  const nav=main.match(/<nav[^>]*id="categories"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.match(nav,/data-cat="carteras"/);assert.match(nav,/data-cat="mochilas"/);assert.doesNotMatch(nav,/data-cat="bolsos"/);
  const redirect=await fetch(base+'/mochilas/',{redirect:'manual'});assert.equal(redirect.status,302);assert.equal(redirect.headers.get('location'),'/index.html?categoria=mochilas#coleccion');
  const response=await fetch(base+'/mochilas/');assert.equal(response.status,200);
  const html=await response.text(),grid=html.match(/<div id="grid"[\s\S]*?<\/section>/)[0];
  assert.match(grid,/data-product-id="qa-moc"/);assert.doesNotMatch(grid,/data-product-id="qa-car"/);
  assert.match(html,/data-cat="mochilas" aria-current="true"/);
  assert.match(html,/id="count"[^>]*>1 producto</);
  const snapshot=JSON.parse(html.match(/id="timeless-live-catalog">([\s\S]*?)<\/script>/)[1]);
  assert.equal(snapshot.selectedCategory,'mochilas');assert.equal(snapshot.products.length,2);
 }finally{await new Promise(ok=>server.close(ok))}
});
