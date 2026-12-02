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
