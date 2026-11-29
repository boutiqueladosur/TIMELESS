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
  for(const [index,[card,id]] of cards.entries()){
    const imgs=[...card.matchAll(/<img\b[^>]*src="([^"]+)"[^>]*>/g)];
    assert.equal(imgs.length,5,'one main image and four thumbnails expected for '+id);
    for(const item of imgs)assert.match(item[1],/^https:\/\/nfphzvcwxyfkbucwwlcx\.supabase\.co\/storage\/v1\/object\/public\/product-images\//);
    assert.doesNotMatch(card,/data-photo-unverified|data:image\/gif/);
    assert.match(imgs[0][0],new RegExp('loading="'+(index<3?'eager':'lazy')+'"'));
    for(const thumb of imgs.slice(1))assert.match(thumb[0],/loading="lazy"/);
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


test('catalog does not skip a stale main photo when thumbnails are current',()=>{
  assert.match(script,/const validMain=!!img&&list\.some\(/);
  assert.match(script,/const same=validMain&&/);
});

test('manual photo selection cancels pending database image swaps',()=>{
  assert.match(script,/card\.galleryRevision=\(card\.galleryRevision\|\|0\)\+1/);
  assert.match(script,/card\.pendingImageObserver\.disconnect\(\)/);
  assert.match(script,/media\.querySelectorAll\('\.photo-entering'\)/);
});
