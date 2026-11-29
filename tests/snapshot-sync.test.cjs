'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const load=()=>import('../sync-catalog.mjs');

test('snapshot sync updates home prices without ever embedding obsolete product images',async()=>{
  const {updateHome}=await load();
  const source=fs.readFileSync('index.html','utf8');
  const entries=[...source.matchAll(/<article class="card"[^>]*data-product-id="([^"]+)"[\s\S]*?<\/article>/g)];
  assert.ok(entries.length>0);
  const map=new Map(entries.map(([markup,id])=>[id,{
    id,name:markup.match(/<h3>([^<]*)<\/h3>/)?.[1]||'Cartera',
    description:'Texto actualizado de prueba',
    price_clp:12990,sale_price_clp:null,
    categories:{name:'Carteras'}
  }]));
  const updated=updateHome(source,map);
  assert.match(updated,/Texto actualizado de prueba/);
  assert.match(updated,/\$12\.990/);
  for(const card of updated.matchAll(/<article class="card"[\s\S]*?<\/article>/g)){
    assert.match(card[0],/class="photo-placeholder"/);
    assert.doesNotMatch(card[0],/<img\b|data-image=/);
  }
});

test('SEO metadata sync updates product schema without restoring stale HTML image sources',async()=>{
  const {updateProduct}=await load();
  const source=fs.readFileSync('producto/cartera-misterio-felino-negro-animal-print/index.html','utf8');
  const oldSchema=JSON.parse(source.match(/<script type="application\/ld\+json" id="seo-schema">([\s\S]*?)<\/script>/)[1]);
  const product={
    id:'87fe22ae-005b-4f4b-845d-6186a6729acf',
    name:'Cartera de prueba auditada',
    description:'Descripción actualizada desde la base',
    sku:'TCO-CHECK',
    price_clp:24990,sale_price_clp:19990,stock:0,color:'Negro',
    product_images:oldSchema.image.map((image_url,sort_order)=>({image_url,sort_order,is_primary:sort_order===0}))
  };
  const updated=updateProduct(source,product);
  assert.match(updated,/Cartera de prueba auditada/);
  const schema=JSON.parse(updated.match(/<script type="application\/ld\+json" id="seo-schema">([\s\S]*?)<\/script>/)[1]);
  assert.equal(schema.name,product.name);
  assert.equal(schema.offers.price,19990);
  assert.equal(schema.offers.availability,'https://schema.org/OutOfStock');
  assert.equal(schema.image.length,4);
  const gallery=updated.match(/<div class="seo-gallery" id="seo-gallery">([\s\S]*?)<\/div>/)[1];
  assert.doesNotMatch(gallery,/<img\s+src=/);
  assert.equal((gallery.match(/seo-pending/g)||[]).length,4);
});

test('category static cards update safely and still wait for the live image',async()=>{
  const {updateCategory}=await load();
  const source=fs.readFileSync('carteras/index.html','utf8');
  const slug=source.match(/<a href="\/producto\/([^/]+)\//)[1];
  const updated=updateCategory(source,new Map([[slug,{
    name:'Nuevo nombre',description:'Descripción vigente',
    price_clp:20000,sale_price_clp:null
  }]]));
  assert.match(updated,/Nuevo nombre/);
  assert.match(updated,/Descripción vigente/);
  assert.doesNotMatch(updated,/<article class="seo-card">[\s\S]*?<img\s+src=/);
});

test('public CMS no longer overlays visitor-local stale content',()=>{
  const source=fs.readFileSync('site-content.js','utf8');
  assert.doesNotMatch(source,/timeless_site_content_v2/);
  assert.match(source,/if\(row\?\.content\)apply\(document,row.content\)/);
});
