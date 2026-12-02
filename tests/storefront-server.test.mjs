import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLiveHome,renderCurrentHome} from '../server/storefront.mjs';
const template=await readFile(new URL('../index.html',import.meta.url),'utf8');
const id='1c449152-a5ec-4bb3-9788-d2338bf0ab05';
const base='https://nfphzvcwxyfkbucwwlcx.supabase.co/storage/v1/object/public/product-images/'+id+'/';
const make=(name)=>({id,name:'Pulso Urbano </script><script>bad</script>',sku:'TEST',price_clp:19990,stock:2,is_active:true,categories:{name:'Mochilas'},product_images:name?[{image_url:base+name,sort_order:0,is_primary:true}]:[]});
test('initial HTML contains only currently returned photo and safe hydration payload',()=>{
 const first=renderCurrentHome(template,[make('old.webp')]);
 const next=renderCurrentHome(template,[make('current.webp')]);
 assert.match(first,/<img class="main-img" src="[^"]+old.webp"/);
 assert.match(next,/<img class="main-img" src="[^"]+current.webp"/);
 assert.doesNotMatch(next,/old\.webp/);
 assert.match(next,/data-gallery-ready="true"/);
 const payload=next.match(/<script type="application\/json" id="timeless-live-catalog">([\s\S]*?)<\/script>/)[1];
 assert.doesNotMatch(payload,/<\/script/i);
 assert.deepEqual(JSON.parse(payload).products,[make('current.webp')]);
 assert.doesNotMatch(next,/<script>bad<\/script>/);
});
test('deleted photographs and inactive products are not delivered in first paint',()=>{
 const html=renderCurrentHome(template,[make(null),{...make('hidden.webp'),id:'other',is_active:false}]);
 assert.doesNotMatch(html,/hidden\.webp/);
 assert.match(html,/Fotografía pendiente/);
 assert.equal((html.match(/class="main-img"/g)||[]).length,1);
});
test('every SSR request fetches fresh public columns; outage returns neutral slots',async()=>{
 const requests=[];
 let filename='first.webp';
 const fetcher=async (url,options)=>{
  requests.push({url:String(url),cache:options.cache});
  return {ok:true,json:async()=>String(url).includes('/products?')?[make(filename)]:[{whatsapp_number:'56935707722'}]};
 };
 const one=await createLiveHome({template,fetcher});
 filename='second.webp';
 const two=await createLiveHome({template,fetcher});
 assert.equal(one.status,200);assert.match(one.body,/first\.webp/);
 assert.equal(two.status,200);assert.match(two.body,/second\.webp/);assert.doesNotMatch(two.body,/first\.webp/);
 assert.match(two.headers['Cache-Control'],/no-store/);
 assert.ok(requests.every(r=>r.cache==='no-store'));
 assert.ok(requests.every(r=>!/(average_cost|supplier_id|previous_content)/.test(r.url)));
 const failed=await createLiveHome({template,fetcher:async()=>({ok:false,status:503})});
 assert.equal(failed.status,503);assert.doesNotMatch(failed.body,/<img class="main-img"/);assert.match(failed.body,/photo-placeholder/);
});


test('server categories and selected collection use current active products',()=>{
 const all=[make('one.webp'),{...make('two.webp'),id:'cartera',name:'Cartera actual',categories:{name:'Carteras'}},{...make('old.webp'),id:'inactive',is_active:false,categories:{name:'Bolsos'}}];
 const html=renderCurrentHome(template,all,undefined,{selectedCategory:'carteras'});
 const nav=html.match(/<nav[^>]*id="categories"[^>]*>([\s\S]*?)<\/nav>/)[1];
 assert.match(nav,/data-cat="carteras" aria-current="true"/);assert.match(nav,/data-cat="mochilas"/);assert.doesNotMatch(nav,/data-cat="bolsos"/);
 assert.match(html,/id="count"[^>]*>1 producto</);
 const grid=html.match(/<div id="grid"[\s\S]*?<\/section>/)[0];
 assert.match(grid,/data-product-id="cartera"/);assert.doesNotMatch(grid,/data-product-id="1c449152/);
});
