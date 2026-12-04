import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isolateSource,embedDefaultBrand,applyLocalFonts} from '../server/admin-staging.mjs';
import {createPreviewWorker} from '../cloudflare-preview/worker.mjs';
const root=new URL('../',import.meta.url);
const [raw,m,c,photo]=await Promise.all(['index.html','assets/fonts/montserrat-latin-wght.woff2','assets/fonts/cormorant-garamond-latin-wght.woff2','assets/logo-timeless-mariposa-estable.webp'].map(p=>readFile(new URL(p,root))));
const template=embedDefaultBrand(applyLocalFonts(isolateSource(raw.toString(),'index.html'),m,c),'data:image/webp;base64,'+photo.toString('base64'));
const env={ASSETS:{fetch:async req=>new Response(new URL(req.url).pathname==='/index.html'?template:photo)}};
const origin='https://yunpjavuwakcjhixrvmv.supabase.co';
const rows=Array.from({length:14},(_,i)=>({id:'qa-'+i,name:'Producto ficticio '+i,sku:'QA-'+i,price_clp:19000,stock:i===0?0:3,is_active:true,categories:{name:'Carteras'},product_images:Array.from({length:5},(_,j)=>({image_url:origin+'/storage/v1/object/public/product-images/qa/'+i+'/'+j+'.webp',sort_order:j,is_primary:j===0}))}));
test('Worker preserves initial embedded images, fonts, logo and catalog with 14 products',async()=>{
 let photos=0,reads=0;
 const worker=createPreviewWorker(async(url,options)=>{
  assert.equal(url.origin,origin);assert.equal(options.redirect,'manual');
  if(url.pathname.includes('/product-images/')){photos++;return new Response(photo,{headers:{'Content-Type':'image/webp'}});}
  reads++;
  if(url.pathname.endsWith('/products'))return Response.json(rows);
  if(url.pathname.endsWith('/site_content'))return Response.json([{content:{hero_title:'Contenido QA'}}]);
  return Response.json([{whatsapp_number:'00000000'}]);
 });
 const res=await worker.fetch(new Request('https://qa.example.workers.dev/'),env);
 assert.equal(res.status,200);assert.equal(res.headers.get('X-Timeless-Initial-Images'),'12/70');assert.equal(photos,12);assert.equal(reads,3);
 const html=await res.text();
 assert.match(html,/data-origin-src=/);assert.match(html,/id="qa-local-fonts"/);assert.match(html,/class="brand-symbol" src="data:image\/webp/);assert.match(html,/Contenido QA/);assert.match(html,/Consultar disponibilidad/);assert.equal((html.match(/class="main-img"/g)||[]).length,14);
 assert.ok(Buffer.byteLength(html)<3*1024*1024);
 assert.equal((await worker.fetch(new Request('https://www.timelesstco.cl/'),env)).status,403);
 assert.equal((await worker.fetch(new Request('https://qa.example.workers.dev/admin.html'),env)).status,404);
});
test('Worker failure returns neutral template',async()=>{
 const worker=createPreviewWorker(async()=>new Response('',{status:503}));
 const res=await worker.fetch(new Request('https://qa.example.workers.dev/'),env);
 assert.equal(res.status,503);assert.doesNotMatch(await res.text(),/<img class="main-img"/);
});

test('Worker uses compatible redirect mode and refuses redirects without following them',async()=>{
 const requests=[];
 const worker=createPreviewWorker(async(url,options)=>{
  requests.push(url.href);
  if(options.redirect==='error')throw new TypeError('Unsupported redirect mode: error');
  assert.equal(options.redirect,'manual');
  assert.equal(url.origin,origin);
  assert.equal(options.cache,'no-store');
  if(url.pathname.endsWith('/products'))return new Response(null,{status:302,headers:{Location:'https://example.invalid/not-allowed'}});
  return Response.json([]);
 });
 const res=await worker.fetch(new Request('https://qa.example.workers.dev/'),env);
 assert.equal(res.status,503);
 assert.equal(res.headers.get('X-Timeless-Diagnostic'),'read-upstream-http-302');
 assert.equal(requests.length,3);
 assert.ok(requests.every(u=>new URL(u).origin===origin));
});
