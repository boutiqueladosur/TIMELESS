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
   assert.match(card,/class="photo-placeholder"/,'No image slot '+id);
   assert.doesNotMatch(card,/<img\b|data-image=/,'Static product photograph '+id);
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

test('static photo placeholders never embed catalog images',()=>{
 const snapshot=fs.readFileSync('sync-catalog.mjs','utf8');
 assert.match(snapshot,/function liveGallery\(\)/);
 assert.match(snapshot,/const renderedGallery=pendingPhoto/);
 assert.match(snapshot,/const image=pendingPhoto/);
 for(const file of ['mochilas/index.html','producto/cartera-mochila-pulso-urbano-negro/index.html']){
  const page=fs.readFileSync(file,'utf8');
  assert.match(page,/class="seo-pending"/,file);
  assert.doesNotMatch(page,/<img[^>]*src="https:\/\/[^"]*\/product-images\//,file);
 }
});

test('browser gallery code retains stable scroll styles and avoids second contact render',()=>{
 const contact=script.split('async function loadContact(){')[1]?.split('async function loadCatalog(){')[0];
 assert.ok(contact);
 assert.doesNotMatch(contact,/\brender\(\)/);
 assert.match(css,/aspect-ratio:4\/5/);
 assert.doesNotMatch(css,/backdrop-filter:blur\(15px\)/);
 assert.match(seoScript,/async function patchGallery\(/);
});
test('primary image paints independently; thumbnails commit without replacing it',()=>{
 assert.match(script,/function mountInitialGallery\(card,fresh\)/);
 assert.match(script,/const primary=.*\.then\(picture=>\{/);
 assert.match(script,/Promise\.all\(\[primary,Promise\.all\(minis\)\]\)\.then\(\(\[,thumbs\]\)/);
 assert.match(script,/if\(old\)old\.replaceWith\(picture\);else media\.prepend\(picture\)/);
 assert.match(script,/card\.galleryPending&&card\.gallerySignature===signature/);
 assert.match(script,/card\.setAttribute\('data-gallery-ready','true'\)/);
 assert.match(script,/if\(!card\.isConnected\|\|card\.photoToken!==token\)return/);
});
