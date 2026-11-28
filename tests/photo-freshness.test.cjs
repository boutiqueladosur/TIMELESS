'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');

const html=readFileSync('index.html','utf8');
const script=readFileSync('catalogo-publico.js','utf8');
const css=readFileSync('catalogo-estilo.css','utf8');
const cards=[...html.matchAll(/<article class="card"[^>]*data-product-id="([^"]+)"[\s\S]*?<\/article>/g)];

test('initial storefront never fetches unverified product images',()=>{
  assert.equal(cards.length,14,'expected static storefront cards');
  for(const [,id,card] of cards){
    const images=[...card.matchAll(/<img\b[^>]*src="([^"]+)"/g)].map(x=>x[1]);
    assert.ok(images.length>=1,'product must preserve image slots: '+id);
    for(const src of images)assert.match(src,/^data:image\/gif;base64,/,'prevalidation src must be local placeholder: '+id);
    assert.match(card,/data-photo-unverified="true"/,'main photo requires explicit verification marker');
  }
});

test('catalog does not reveal old images after a product photo was deleted',()=>{
  assert.match(script,/function verifyInitialPhotos\(/);
  assert.match(script,/verifyInitialPhotos\(\);updateCatalogSchema\(\)/);
  assert.match(script,/if\(!p\)\{card\.remove\(\);continue\}/);
  assert.match(script,/img\.src=mainURL/);
  assert.match(script,/thumbs\.innerHTML=wanted\.map/);
  assert.match(css,/\.main-img\.photo-verifying\s*\{\s*visibility:\s*hidden/);
});

test('storefront retains steady media geometry while images load',()=>{
  assert.match(css,/\.media\{position:relative;[^}]*aspect-ratio:4\/5;[^}]*overflow:hidden\}/);
  assert.doesNotMatch(css,/contain:\s*layout\s+paint/);
});
