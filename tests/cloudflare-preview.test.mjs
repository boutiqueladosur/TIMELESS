import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isolateSource} from '../server/admin-staging.mjs';
import {createPreviewWorker} from '../cloudflare-preview/worker.mjs';
const template=isolateSource(await readFile(new URL('../index.html',import.meta.url),'utf8'),'index.html');
const env={ASSETS:{fetch:async()=>new Response(template)}};
const base='https://qa.example.workers.dev';
test('Cloudflare preview fetches only isolated data and renders live cards',async()=>{
 const seen=[];
 const w=createPreviewWorker(async(url,opts)=>{
  seen.push(String(url));assert.equal(opts.redirect,'error');
  assert.equal(new URL(url).hostname,'yunpjavuwakcjhixrvmv.supabase.co');
  return new Response(JSON.stringify(String(url).includes('/products?')?[{id:'fake',name:'Cartera de prueba',is_active:true,stock:1,price_clp:12345,product_images:[]}]:[{whatsapp_number:'00000000'}]));
 });
 const res=await w.fetch(new Request(base+'/'),env);
 assert.equal(res.status,200);assert.equal(res.headers.get('X-Robots-Tag'),'noindex,nofollow');
 const body=await res.text();assert.match(body,/Cartera de prueba/);assert.match(body,/timeless-live-catalog/);assert.doesNotMatch(body,/nfphzvcwxyfkbucwwlcx/);assert.equal(seen.length,2);
 assert.equal((await w.fetch(new Request(base+'/admin.html'),env)).status,404);
 assert.equal((await w.fetch(new Request(base+'/',{method:'POST'}),env)).status,405);
 assert.equal((await w.fetch(new Request('https://www.timelesstco.cl/'),env)).status,403);
 assert.equal((await w.fetch(new Request(base+'/carteras/'),env)).headers.get('Location'),'/?categoria=carteras#coleccion');
});
test('preview returns neutral fallback on upstream outage',async()=>{
 const w=createPreviewWorker(async()=>new Response('',{status:503}));
 const res=await w.fetch(new Request(base+'/'),env);assert.equal(res.status,503);assert.doesNotMatch(await res.text(),/<img class="main-img"/);
});
