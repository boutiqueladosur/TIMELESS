'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const vm=require('node:vm');
const admin=readFileSync('admin.html','utf8');
const adminCode=readFileSync('admin-catalog.js','utf8');
const shop=readFileSync('index.html','utf8');
const catalog=readFileSync('catalogo-publico.js','utf8');

test('The public site is a simple WhatsApp catalog, not a checkout',()=>{
  assert.match(shop,/catalogo-publico\.js/);
  assert.match(shop,/id="whatsapp-link"/);
  assert.doesNotMatch(shop,/id="order-form"|id="cart-modal"|checkout\.js/);
  assert.doesNotMatch(catalog,/create-order|create_order_atomic|inventory_reservations/);
  assert.match(catalog,/messageLink/);
  assert.match(catalog,/wa\.me/);
});

test('Catalog retrieves product details and product images but no cost fields',()=>{
  assert.match(catalog,/\.from\('products'\)/);
  assert.match(catalog,/product_images\(image_url,sort_order,is_primary,alt_text,thumb_url,catalog_url,detail_url\)/);
  assert.doesNotMatch(catalog,/average_cost_clp|unit_cost_clp|supplier_id/);
});

test('The minimal panel supports photos, prices and inventory movements',()=>{
  for(const key of ['id="photo-1"','id="photo-2"','id="photo-3"','id="photo-4"','id="pending-images"','id="price"','id="sale-price"','id="name"','id="description"','id="products"','id="save-whatsapp"','id="stock-quantity"','id="apply-stock"'])assert.ok(admin.includes(key),key);
  assert.match(adminCode,/uploadImages/);
  assert.match(adminCode,/async function adjustStock/);
  assert.match(adminCode,/db\.from\('inventory_movements'\)\.insert/);
  assert.match(adminCode,/Number\.isSafeInteger\(quantity\)/);
  assert.match(adminCode,/aal\?\.currentLevel!=='aal2'/);
  assert.match(admin,/id="stock"[^>]+readonly/);
});

test('ERP modules and checkout are absent from the store project',()=>{
  assert.doesNotMatch(admin,/(?:orders-admin|admin-tabs|payments-admin|kardex-admin)\.js/);
  for(const f of ['orders-admin.js','admin-tabs.js','payments-admin.js','kardex-admin.js','checkout.js'])assert.ok(!existsSync(f),f+' should not exist in storefront');
});

test('Admin keeps MFA and idle-session security',()=>{
  assert.match(admin,/security-admin\.js/);
  assert.match(readFileSync('security-admin.js','utf8'),/IDLE_MS/);
});

test('All inline scripts parse correctly',()=>{
  for(const source of [admin,shop]){
    for(const [,attrs,body] of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
      if(!/\bsrc\s*=/.test(attrs)&&body.trim())assert.doesNotThrow(()=>/application\/ld\+json/.test(attrs)?JSON.parse(body):new vm.Script(body));
    }
  }
  for(const file of ['catalogo-publico.js','admin-catalog.js','security-admin.js','site-content.js','seo-pages.js'])assert.doesNotThrow(()=>new vm.Script(readFileSync(file,'utf8')));
});

test('Editorial catalog has product cards, responsive layout and accessible product detail dialog',()=>{
  const css=readFileSync('catalogo-estilo.css','utf8');
  assert.match(shop,/catalogo-estilo\.css/);
  assert.match(shop,/id="product-modal"/);
  assert.match(shop,/role="dialog" aria-modal="true"/);
  assert.match(shop,/id="modal-whatsapp"/);
  assert.match(catalog,/function openDetail/);
  assert.match(catalog,/function closeDetail/);
  assert.match(catalog,/data-detail/);
  assert.match(catalog,/data-modal-index/);
  assert.match(catalog,/messageLink\(p\)/);
  assert.match(css,/@media\(max-width:640px\)/);
  assert.match(css,/\.grid\{display:grid/);
});
test('Storefront does not disclose internal purchase costs or store credentials',()=>{
  assert.doesNotMatch(shop + catalog,/average_cost_clp|unit_cost_clp|supplier_id|SUPABASE_SERVICE_ROLE_KEY|service_role/);
  assert.doesNotMatch(shop,/checkout\.js|id="order-form"/);
});

test('Official Timeless identity appears on website and administration panel',()=>{
  const fs=require('node:fs');
  assert.match(shop,/assets\/portada-decorativa-tco\.svg/);
  assert.match(shop,/assets\/logo-timeless-sincronizado\.svg/);
  assert.match(admin,/assets\/logo-timeless-dorado-2026\.svg/);
  assert.ok(fs.existsSync('assets/portada-decorativa-tco.svg'));
  assert.ok(fs.existsSync('assets/logo-timeless-sincronizado.svg'));
  const cover=fs.readFileSync('assets/portada-decorativa-tco.svg','utf8');
  const butterfly=fs.readFileSync('assets/logo-timeless-sincronizado.svg','utf8');
  assert.match(cover,/<svg\b/);
  assert.match(butterfly,/<image\b[^>]*data:image\/webp;base64,/);
  const style=fs.readFileSync('catalogo-estilo.css','utf8');
  assert.match(style,/\.hero-banner/);
  assert.match(style,/\.brand-symbol/);
  assert.match(style,/\.story-identity/);
});

test('Mobile catalog keeps the product-detail button visible and touch gallery navigation',()=>{
  const css=readFileSync('catalogo-estilo.css','utf8');
  assert.match(catalog,/data-detail/);
  assert.match(catalog,/Ver detalles/);
  assert.match(css,/\.card \.details\{display:flex!important/);
  assert.match(shop,/id="modal-prev"/);
  assert.match(shop,/id="modal-next"/);
  assert.match(shop,/id="modal-count"/);
  assert.match(catalog,/touchstart/);
  assert.match(catalog,/touchend/);
  assert.match(catalog,/showImage\(modalIndex/);
});
test('Every product can be shared and opened from a direct URL',()=>{
  assert.match(catalog,/function productLink/);
  assert.match(catalog,/searchParams\.set\('producto'/);
  assert.match(catalog,/URLSearchParams\(location\.search\)\.get\('producto'/);
  assert.match(catalog,/history\.pushState/);
  assert.match(catalog,/window\.addEventListener\('popstate'/);
  assert.match(shop,/id="modal-copy"/);
  assert.match(catalog,/navigator\.clipboard\.writeText/);
});
test('Honest WhatsApp process, buying guidance and updated privacy',()=>{
  const privacy=readFileSync('privacidad.html','utf8');
  assert.match(shop,/id="como-comprar"/);
  assert.match(shop,/Confirma disponibilidad, costo y plazo/);
  assert.match(catalog,/Cuánto cuesta el despacho/);
  assert.match(privacy,/El carrito usa el almacenamiento local del navegador/);
  assert.doesNotMatch(privacy,/La tienda utiliza almacenamiento local del navegador para conservar los productos/);
});
test('Public storefront has a single semantic H1 and canonical URL',()=>{
  assert.equal((shop.match(/<h1(?:\s|>)/g)||[]).length,1);
  assert.match(shop,/rel="canonical"/);
  assert.match(shop,/<h1[^>]*>Carteras, bolsos y mochilas para mujer<\/h1>/);
});

test('Admin requires MFA and protects against partial image upload failures',()=>{
  assert.match(adminCode,/async function requireMfa/);
  assert.match(adminCode,/currentLevel!=='aal2'/);
  assert.match(adminCode,/async function rollbackUploadedImages/);
  assert.match(adminCode,/await rollbackUploadedImages\(productId,created\)/);
  assert.match(adminCode,/if\(!metadataUpdated&&createdImages\.length\)/);
  assert.match(adminCode,/\{\.\.\.payload,is_active:false\}/);
  assert.match(adminCode,/validateImageFiles\(files\)/);
  assert.match(adminCode,/data-primary/);
  assert.match(adminCode,/db\.rpc\('set_product_primary_image'/);
  assert.doesNotMatch(adminCode,/update\(\{is_primary:false\}\)\.eq\('product_id'/);
});
test('Admin can recover from a failed catalog load',()=>{
  assert.match(admin,/id="retry-load"/);
  assert.match(admin,/id="admin-retry"/);
  assert.match(adminCode,/loadAll\(\)\.catch/);
  assert.match(adminCode,/admin-retry'\)\.classList\.remove\('hidden'\)/);
});
test('Catalog has a retry action for Supabase failures',()=>{
  assert.match(catalog,/id="retry-catalog"/);
  assert.match(catalog,/loadCatalog\(\);return/);
});

test('Single category navigation, accessible network completion and stable galleries',()=>{
 assert.equal((shop.match(/id="categories"/g)||[]).length,1);
 assert.match(shop,/<nav[^>]*id="categories"/);
 assert.match(shop,/<div id="grid"[^>]*aria-busy="true"/);
 assert.match(catalog,/finally\{clearTimeout\(timeout\);catalogLoading=false;\$\('grid'\)\.setAttribute\('aria-busy','false'\)/);
 assert.match(catalog,/reconcileGrid\(markup\)/);
 assert.doesNotMatch(catalog,/function syncExistingCards\(/);
 const slugs=[...shop.matchAll(/class="details" href="\/producto\/([^/]+)\//g)].map(x=>x[1]);
 assert.ok(slugs.length>0);
 for(const slug of slugs)assert.ok(existsSync('producto/'+slug+'/index.html'));
});


test('mariposa and WhatsApp stay in stable static layers while scrolling',()=>{
  const html=readFileSync('index.html','utf8');
  const css=readFileSync('catalogo-estilo.css','utf8');
  const icon=readFileSync('assets/logo-timeless-mariposa-estable.webp');
  assert.equal(icon.toString('ascii',0,4),'RIFF');
  assert.equal(icon.toString('ascii',8,12),'WEBP');
  assert.match(html,/<img class="brand-symbol" src="assets\/logo-timeless-mariposa-estable\.webp"/);
  assert.match(html,/<img class="story-logo" src="assets\/logo-timeless-mariposa-estable\.webp"/);
  assert.match(html,/<a class="fab" id="whatsapp-fab"[^>]*href="https:\/\/wa\.me\/56935707722"/);
  assert.match(html,/<svg aria-hidden="true" viewBox="0 0 24 24" width="26"/);
  assert.match(css,/\.header\{background:#fffdf9;/);
  assert.match(css,/#whatsapp-fab\\.fab\\{[\\s\\S]*?position:fixed;/);
  assert.match(css,/#whatsapp-fab\\.fab\\{[\\s\\S]*?transform:none;/);
  assert.match(css,/#whatsapp-fab\\.fab\\{[\\s\\S]*?will-change:auto;/);
  assert.match(css,/#whatsapp-fab\\.fab\\{[\\s\\S]*?box-shadow:none;/);
  assert.doesNotMatch(html,/\\.fab\\{background:#211b17!important/);
  assert.match(css,/#whatsapp-fab\.fab svg\{display:block/);
});
