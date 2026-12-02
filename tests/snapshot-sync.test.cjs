'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const load=()=>import('../sync-catalog.mjs');
const siteRoot='https://nfphzvcwxyfkbucwwlcx.supabase.co/storage/v1/object/public/product-images/';
const fakePhoto=(id,i)=>({
  image_url:siteRoot+id+'/'+i+'.jpg',
  catalog_url:siteRoot+id+'/'+i+'-catalog.webp',
  thumb_url:siteRoot+id+'/'+i+'-thumb.webp',
  detail_url:siteRoot+id+'/'+i+'-detail.webp',
  sort_order:i,
  is_primary:i===0
});
const fakeProduct=(id,name)=>({
 id,name,description:'Descripción vigente desde Supabase',sku:'TEST',
 categories:{name:'Carteras'},price_clp:24990,sale_price_clp:18990,stock:5,
 color:'Negro',
 product_images:[0,1,2,3].map(i=>fakePhoto(id,i))
});
test('a page reload reserves photo slots without requesting stale product photographs',async()=>{
 const {updateHome}=await load();
 const source=fs.readFileSync('index.html','utf8');
 const cards=[...source.matchAll(/<article class="card"[^>]*data-product-id="([^"]+)"[\s\S]*?<\/article>/g)];
 const byId=new Map(cards.map((m,i)=>[m[1],fakeProduct(m[1],'Cartera actualizada '+i)]));
 const result=updateHome(source,byId);
 for(const [card,id] of result.matchAll(/<article class="card"[^>]*data-product-id="([^"]+)"[\s\S]*?<\/article>/g)){
  assert.match(card,/class="photo-placeholder"/);
  assert.doesNotMatch(card,/<img\b|data-image=/);
  assert.match(card,/<h3>Cartera actualizada/);
 }
 assert.equal(updateHome(result,byId),result,'Snapshot rendering must be idempotent');
});
test('SEO product pages reserve photo geometry and retain current structured metadata',async()=>{
 const {updateProduct}=await load();
 const source=fs.readFileSync('producto/cartera-misterio-felino-negro-animal-print/index.html','utf8');
 const p=fakeProduct('87fe22ae-005b-4f4b-845d-6186a6729acf','Cartera Misterio actualizada');
 const output=updateProduct(source,p);
 assert.equal((output.match(/class="seo-pending"/g)||[]).length,1);
 assert.doesNotMatch(output,/<img[^>]*src="https:\/\/[^"]*\/product-images\//);
 const schema=JSON.parse(output.match(/<script type="application\/ld\+json" id="seo-schema">([\s\S]*?)<\/script>/)[1]);
 assert.equal(schema.name,p.name);
 assert.equal(schema.offers.price,18990);
 assert.deepEqual(schema.image,p.product_images.map(row=>row.image_url));
 assert.equal(updateProduct(output,p),output);
});
test('category pages reserve live photo slots for every retained card',async()=>{
 const {updateCategory}=await load();
 const source=fs.readFileSync('carteras/index.html','utf8');
 const slug=source.match(/<a href="\/producto\/([^/]+)\//)[1];
 const product=fakeProduct('test-product','Foto real publicada');
 const output=updateCategory(source,new Map([[slug,product]]));
 assert.match(output,/<img class="seo-pending"/);
 assert.doesNotMatch(output,/<img[^>]*src="https:\/\/[^"]*\/product-images\//);
 assert.match(output,/<h2>Foto real publicada<\/h2>/);
 assert.equal(updateCategory(output,new Map([[slug,product]])),output);
});
test('CMS content avoids visitor-local outdated cache',()=>{
 const source=fs.readFileSync('site-content.js','utf8');
 assert.doesNotMatch(source,/timeless_site_content_v2/);
});
test('a product without photos does not halt synchronization or retain stale image metadata',async()=>{
 const {updateProduct}=await load();
 const source=fs.readFileSync('producto/cartera-mochila-pulso-urbano-negro/index.html','utf8');
 const p=fakeProduct('1c449152-a5ec-4bb3-9788-d2338bf0ab05','Pulso Urbano Negro');p.product_images=[];
 const result=updateProduct(source,p);
 assert.match(result,/data-photo-count="0"/);
 const schema=JSON.parse(result.match(/<script type="application\/ld\+json" id="seo-schema">([\s\S]*?)<\/script>/)[1]);
 assert.equal(schema.image,undefined);
 assert.doesNotMatch(result,/<img[^>]*src="https:\/\/[^"]*\/product-images\//);
 assert.equal(updateProduct(result,p),result);
});
