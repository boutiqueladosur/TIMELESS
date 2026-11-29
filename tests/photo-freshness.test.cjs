'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const script=fs.readFileSync('catalogo-publico.js','utf8');
const css=fs.readFileSync('catalogo-estilo.css','utf8');
const seoScript=fs.readFileSync('seo-pages.js','utf8');
const cards=[...html.matchAll(/<article class="card"[^>]*data-product-id="([^"]+)"[\s\S]*?<\/article>/g)];

test('all public product cards have stable 4:5 media boxes',()=>{
 assert.ok(cards.length>0);
 for(const [card,id] of cards){
   assert.match(card,/class="media"/,'media missing '+id);
   assert.match(card,/class="thumbs"/,'thumbs missing '+id);
   // Older snapshots remain valid during the transition; the catalog sync
   // guarantees publication of real src attributes for every active item.
   assert.ok(/class="photo-placeholder"/.test(card)||/<img class="main-img" src="https:/.test(card),'No image slot '+id);
 }
 assert.match(css,/#grid \.media > \.main-img\{/);
});

test('live catalog reconciles photos without removing an unchanged product image',()=>{
 assert.match(script,/function reconcileGrid\(markup\)/);
 assert.match(script,/function setProductPhoto\(card,url,alt,button\)/);
 assert.match(script,/absoluteImage\(current\.getAttribute\('src'\)\)===absoluteImage\(url\)/);
 assert.match(script,/if\(!sameGallery\)/);
 assert.doesNotMatch(script,/function verifyInitialPhotos\(|function syncExistingCards\(/);
});

test('user photo selection is constrained to current catalog URLs',()=>{
 assert.match(script,/if\(catalogLoading\|\|loadingError\)return/);
 assert.match(script,/const allowed=photos\(product\)\.map\(/);
 assert.match(script,/card\.selectedPhotoUrl=url/);
});

test('initial photograph URLs are generated from public Supabase fields',()=>{
 const snapshot=fs.readFileSync('sync-catalog.mjs','utf8');
 assert.match(snapshot,/function liveGallery\(p,priority/);
 assert.match(snapshot,/safeImage\(first\.catalog_url\)\|\|safeImage\(first\.image_url\)/);
 assert.match(snapshot,/x=x\.replace\(currentImage,\(\)=>mainHTML\)/);
 assert.match(snapshot,/result=result\.replace\(\/<img/);
});

test('browser gallery code retains stable scroll styles and avoids second contact render',()=>{
 const contact=script.split('async function loadContact(){')[1]?.split('async function loadCatalog(){')[0];
 assert.ok(contact);
 assert.doesNotMatch(contact,/\brender\(\)/);
 assert.match(css,/aspect-ratio:4\/5/);
 assert.doesNotMatch(css,/backdrop-filter:blur\(15px\)/);
 assert.match(seoScript,/async function patchGallery\(/);
});