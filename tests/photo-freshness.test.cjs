'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');

const html=readFileSync('index.html','utf8');
const script=readFileSync('catalogo-publico.js','utf8');
const css=readFileSync('catalogo-estilo.css','utf8');
const cards=[...html.matchAll(/<article class="card"[^>]*data-product-id="([^"]+)"[\s\S]*?<\/article>/g)];

test('static storefront displays real current product images rather than transparent GIF placeholders',()=>{
  assert.equal(cards.length,14);
  for(const [card,id] of cards){
    const imgs=[...card.matchAll(/<img\b[^>]*src="([^"]+)"/g)].map(x=>x[1]);
    assert.equal(imgs.length,5,'one main image and four thumbnails expected for '+id);
    for(const src of imgs)assert.match(src,/^https:\/\/nfphzvcwxyfkbucwwlcx\.supabase\.co\/storage\/v1\/object\/public\/product-images\//);
    assert.doesNotMatch(card,/data-photo-unverified|data:image\/gif/);
    assert.match(card,/<img class="main-img"[^>]*loading="eager"/);
  }
});

test('a catalog refresh does not reset an already visible bitmap',()=>{
  assert.match(script,/function verifyInitialPhotos\(\)/);
  const verify=script.split('function verifyInitialPhotos(){')[1].split('function syncExistingCards(rows){')[0];
  assert.doesNotMatch(verify,/\.src\s*=/);
  assert.match(script,/oldImg\.replaceWith\(prepared\)/);
  assert.match(script,/new IntersectionObserver\(/);
  assert.doesNotMatch(script,/oldImg\.src=defaultSrc/);
});

test('thumbnail selection decodes and overlays a new photo without hiding the old one',()=>{
  assert.match(script,/new Image\(700,875\)/);
  assert.match(script,/media\.append\(next\)/);
  assert.match(css,/\.main-img\.photo-entering\.photo-on/);
  assert.doesNotMatch(script,/classList\.add\('photo-verifying'\)/);
  assert.doesNotMatch(css,/visibility:\s*hidden/);
});

test('card geometry stays fixed while photographs load',()=>{
  assert.match(css,/\.media\{position:relative;[^}]*aspect-ratio:4\/5;[^}]*overflow:hidden\}/);
  assert.doesNotMatch(css,/contain:\s*layout\s+paint/);
});
