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
test('a page reload starts fetching the four real product photographs from HTML',async()=>{
 const {updateHome}=await load();
 const source=fs.readFileSync('index.html','utf8');
 const cards=[...source.matchAll(/<article class="card"[^>]*data-product-id="([^"]+)"[\s\S]*?<\/article>/g)];
 const byId=new Map(cards.map((m,i)=>[m[1],fakeProduct(m[1],'Cartera actualizada '+i)]));
 const result=updateHome(source,byId);
 for(const [card,id] of result.matchAll(/<article class="card"[^>]*data-product-id="([^"]+)"[\s\S]*?<\/article>/g)){
  assert.doesNotMatch(card,/class="photo-placeholder"/);
  assert.match(card,/<img class="main-img" src="https:\/\//);
  assert.equal((card.match(/data-image="https:\/\//g)||[]).length,4);
  assert.match(card,/loading="eager"/);
  assert.match(card,/<h3>Cartera actualizada/);
 }
 assert.equal(updateHome(result,byId),result,'Snapshot rendering must be idempotent');
});
test('SEO product pages include real catalog photos from first paint and remain idempotent',async()=>{
 const {updateProduct}=await load();
 const source=fs.readFileSync('producto/cartera-misterio-felino-negro-animal-print/index.html','utf8');
 const p=fakeProduct('87fe22ae-005b-4f4b-845d-6186a6729acf','Cartera Misterio actualizada');
 const output=updateProduct(source,p);
 assert.equal((output.match(/class="seo-photo" src="https:\/\//g)||[]).length,4);
 assert.doesNotMatch(output,/class="seo-pending"/);
 const schema=JSON.parse(output.match(/<script type="application\/ld\+json" id="seo-schema">([\s\S]*?)<\/script>/)[1]);
 assert.equal(schema.name,p.name);
 assert.equal(schema.offers.price,18990);
 assert.deepEqual(schema.image,p.product_images.map(row=>row.image_url));
 assert.equal(updateProduct(output,p),output);
});
test('category pages publish primary catalog image src for every retained card',async()=>{
 const {updateCategory}=await load();
 const source=fs.readFileSync('carteras/index.html','utf8');
 const slug=source.match(/<a href="\/producto\/([^/]+)\//)[1];
 const product=fakeProduct('test-product','Foto real publicada');
 const output=updateCategory(source,new Map([[slug,product]]));
 assert.match(output,/<img class="seo-photo" src="https:\/\//);
 assert.match(output,/<h2>Foto real publicada<\/h2>/);
 assert.equal(updateCategory(output,new Map([[slug,product]])),output);
});
test('CMS content avoids visitor-local outdated cache',()=>{
 const source=fs.readFileSync('site-content.js','utf8');
 assert.doesNotMatch(source,/timeless_site_content_v2/);
});