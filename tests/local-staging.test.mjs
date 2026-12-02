import test from 'node:test';
import assert from 'node:assert/strict';
import {createStagingServer,listenLocal,safePublicFetch} from '../server/local-staging.mjs';
test('staging binds to loopback, serves current public HTML, denies writes and admin',async()=>{
 const server=createStagingServer({render:async()=>({status:200,headers:{'Content-Type':'text/html'},body:'<p>Current gallery</p>'})});
 const url=await listenLocal(server,0);
 try{
  assert.match(url,/^http:\/\/127\.0\.0\.1:/);
  const home=await fetch(url);assert.equal(home.status,200);assert.match(await home.text(),/Current gallery/);
  assert.match(home.headers.get('x-robots-tag'),/noindex/);
  for(const path of ['admin.html','admin-core.js','.git/config','server/storefront.mjs'])assert.equal((await fetch(url+path)).status,404);
  assert.equal((await fetch(url,{method:'POST',body:'test'})).status,405);
  assert.equal((await fetch(url+'?mode=static')).status,200);
 }finally{await new Promise(ok=>server.close(ok))}
});
test('live staging fetch rejects private endpoints and write methods before network access',()=>{
 assert.throws(()=>safePublicFetch('https://nfphzvcwxyfkbucwwlcx.supabase.co/rest/v1/products',{method:'PATCH'}),/public reads only/);
 assert.throws(()=>safePublicFetch('https://nfphzvcwxyfkbucwwlcx.supabase.co/rest/v1/inventory_movements'),/public reads only/);
 assert.throws(()=>safePublicFetch('https://example.com/rest/v1/products'),/public reads only/);
});
