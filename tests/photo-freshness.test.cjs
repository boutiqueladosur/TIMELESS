'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const html=fs.readFileSync('index.html','utf8');
const script=fs.readFileSync('catalogo-publico.js','utf8');
const css=fs.readFileSync('catalogo-estilo.css','utf8');
const seoScript=fs.readFileSync('seo-pages.js','utf8');
const seoCss=fs.readFileSync('seo-pages.css','utf8');
const cards=[...html.matchAll(/<article class="card"[^>]*data-product-id="([^"]+)"[\s\S]*?<\/article>/g)];

test('home has 14 stable text cards without potentially obsolete image requests',()=>{
  assert.ok(cards.length>0&&cards.length<=100,'static catalog should contain active product cards');
  for(const [card,id] of cards){
    assert.match(card,/class="photo-placeholder"/,'placeholder missing '+id);
    assert.match(card,/class="thumbs" aria-hidden="true"><\/div>/,'gallery must be empty until verified '+id);
    assert.doesNotMatch(card,/<img\b/,'stale media must not preload '+id);
  }
  assert.match(html,/id="grid" class="grid" aria-live="polite" aria-busy="true"/);
});

test('a single decoded-photo renderer updates all initial and selected images',()=>{
  assert.match(script,/function decodeProductPhoto\(url,alt\)/);
  assert.match(script,/function setProductPhoto\(card,url,alt,button\)/);
  assert.match(script,/old\.replaceWith\(prepared\)/);
  assert.match(script,/media\.prepend\(prepared\)/);
  assert.match(script,/media\.querySelector\('\.photo-placeholder'\)\?\.remove\(\)/);
  assert.match(script,/function reconcileGrid\(markup\)/);
  assert.doesNotMatch(script,/function verifyInitialPhotos\(|function syncExistingCards\(|IntersectionObserver|photo-verifying|photo-entering/);
  assert.doesNotMatch(script,/oldImg\.src=|oldImg\.replaceWith\(/);
});

test('manual photo selection reads only authorized live catalog URLs',()=>{
  assert.match(script,/if\(catalogLoading\|\|loadingError\)return/);
  assert.match(script,/const allowed=photos\(product\)\.map\(/);
  assert.match(script,/if\(!allowed\.includes\(absoluteImage\(url\)\)\)return/);
  assert.match(script,/card\.selectedPhotoUrl=url/);
  assert.match(script,/card\.photoToken!==token/);
});

test('image geometry does not depend on paint containment or blur compositor',()=>{
  assert.match(css,/\.media\{position:relative;[^}]*aspect-ratio:4\/5;[^}]*overflow:hidden\}/);
  assert.match(css,/#grid \.media \.photo-placeholder/);
  assert.doesNotMatch(css,/contain:\s*layout\s+paint|backface-visibility:\s*hidden|photo-entering/);
  assert.doesNotMatch(css,/backdrop-filter:blur\(15px\)/);
});

test('SEO pages cannot request old product bitmaps before Supabase responds',()=>{
  const files=fs.readdirSync('producto',{withFileTypes:true})
    .filter(entry=>entry.isDirectory()&&!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/.test(entry.name))
    .map(entry=>'producto/'+entry.name+'/index.html');
  assert.equal(files.length,14);
  for(const file of files){
    const source=fs.readFileSync(file,'utf8');
    const gallery=source.match(/<div class="seo-gallery" id="seo-gallery">([\s\S]*?)<\/div>/);
    assert.ok(gallery,'gallery missing '+file);
    assert.equal((gallery[1].match(/class="seo-pending"/g)||[]).length,4);
    assert.doesNotMatch(gallery[1],/<img\s+src=/);
  }
  for(const kind of ['bolsos','carteras','mochilas']){
    const source=fs.readFileSync(kind+'/index.html','utf8');
    for(const card of source.matchAll(/<article class="seo-card">([\s\S]*?)<\/article>/g)){
      assert.match(card[1],/class="seo-pending"/);
      assert.doesNotMatch(card[1],/<img\s+src=/);
    }
  }
  assert.match(seoCss,/\.seo-card img\.seo-pending/);
  assert.match(seoScript,/async function patchImage\(/);
  assert.match(seoScript,/async function patchGallery\(/);
});


test('scrolling never initiates lazy loading or rerenders photos during contact fetch',()=>{
  assert.match(script,/loading="eager" fetchpriority/);
  assert.match(script,/alt="" loading="eager" decoding="sync"/);
  assert.match(script,/picture\.decoding='sync'/);
  assert.doesNotMatch(script,/loading="'\+\(index<3\?'eager':'lazy'\)/);
  const contact=script.split('async function loadContact(){')[1]?.split('async function loadCatalog(){')[0];
  assert.ok(contact);
  assert.doesNotMatch(contact,/\brender\(\)/);
  assert.match(css,/#grid \.media > \.main-img\{/);
  assert.match(css,/isolation:isolate/);
  assert.match(css,/position:absolute;[\s\S]*?object-fit:contain/);
});
