/**
 * Sync static SEO metadata and visible PRODUCT TEXT from the live public
 * Supabase catalog, including stable first-paint image src from product_images.
 * node sync-catalog.mjs        write changed files
 * node sync-catalog.mjs --check   report drift without changing files
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const origin=process.env.SUPABASE_URL||'https://nfphzvcwxyfkbucwwlcx.supabase.co';
const key=process.env.SUPABASE_PUBLISHABLE_KEY||'sb_publishable_DzvTmxOxVWY4LaKNqx2-xA_4RVK2TtS';
const escapeHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(Number(v)||0);
const price=p=>p.sale_price_clp==null?Number(p.price_clp)||0:Number(p.sale_price_clp);
const ordered=p=>(p.product_images||[]).slice().sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||(Number(a.sort_order)||0)-(Number(b.sort_order)||0));
function safeImage(url){
 try{const u=new URL(url);return u.origin==='https://nfphzvcwxyfkbucwwlcx.supabase.co'&&u.pathname.startsWith('/storage/v1/object/public/product-images/')?u.href:null}catch{return null}
}

function displayedPhotoAlt(p,row,i){
 const custom=String(row.alt_text||'').trim();
 return custom&&custom!==p.name?custom:p.name+' — fotografía '+(i+1);
}
function liveGallery(p,priority='auto'){
 const pictures=ordered(p);
 if(!pictures.length)throw Error('Active product missing photos: '+p.id);
 const first=pictures[0],main=safeImage(first.catalog_url)||safeImage(first.image_url);
 if(!main)throw Error('Active product missing catalog image: '+p.id);
 const mainHTML='<img class="main-img" src="'+escapeHTML(main)+'" width="700" height="875" alt="'+escapeHTML(displayedPhotoAlt(p,first,0))+'" loading="eager" fetchpriority="'+priority+'" decoding="sync">';
 const thumbs=pictures.length>1?
   '<div class="thumbs">'+pictures.map((row,i)=>{
     const src=safeImage(row.thumb_url)||safeImage(row.image_url);
     const catalog=safeImage(row.catalog_url)||safeImage(row.image_url);
     if(!src||!catalog)throw Error('Invalid thumbnail for '+p.id);
     return '<button type="button" class="thumb '+(i===0?'active':'')+'" data-image="'+escapeHTML(catalog)+'" data-alt="'+escapeHTML(displayedPhotoAlt(p,row,i))+'" aria-label="Fotografía '+(i+1)+' de '+escapeHTML(p.name)+'"><img src="'+escapeHTML(src)+'" width="200" height="200" alt="" loading="eager" decoding="sync"></button>';
   }).join('')+'</div>':
   '<div class="thumbs" aria-hidden="true"></div>';
 return {mainHTML,thumbs,pictures};
}

function inner(html,regex,value){
 return html.replace(regex,(_match,a,_old,b)=>a+escapeHTML(value)+b);
}
function meta(html,kind,name,value){
 const re=new RegExp('(<meta '+kind+'="'+name+'" content=")[^"]*(")');
 return html.replace(re,(_match,a,b)=>a+escapeHTML(value)+b);
}
function schema(html,id,change){
 const re=new RegExp('(<script type="application\\/ld\\+json" id="'+id+'">)([\\s\\S]*?)(<\\/script>)');
 const match=html.match(re);
 if(!match)throw Error('JSON-LD missing: '+id);
 const value=JSON.parse(match[2]);
 change(value);
 return html.replace(re,()=>match[1]+JSON.stringify(value)+match[3]);
}
export function updateHome(html,byId){
 let count=0;
 let result=html.replace(/<article class="card"[^>]*data-product-id="([^"]+)"[\s\S]*?<\/article>/g,(card,id)=>{
  const p=byId.get(id);
  if(!p)return '';
  count++;
  let x=inner(card,/(<div class="category">)([^<]*)(<\/div>)/,p.categories?.name||'Carteras');
  x=inner(x,/(<h3>)([^<]*)(<\/h3>)/,p.name);
  x=inner(x,/(<div class="desc">)([^<]*)(<\/div>)/,p.description||'Una pieza de nuestra colección Timeless TCO.');
  const normal=Number(p.price_clp)||0,now=price(p);
  const old=normal>now&&now>0?'<span class="old">'+escapeHTML(money(normal))+'</span>':'';
  x=x.replace(/<div class="price">[\s\S]*?<\/div>/,'<div class="price">'+old+'<span class="current">'+(now>0?escapeHTML(money(now)):'Consultar')+'</span></div>');
  const {mainHTML,thumbs}=liveGallery(p,count<=3?'high':'auto');
  const currentImage=/<div class="photo-placeholder"[^>]*><\/div>|<img class="main-img"[^>]*>/;
  if(!currentImage.test(x))throw Error('Missing product image slot for '+p.id);
  x=x.replace(currentImage,()=>mainHTML);
  if(!/<div class="thumbs"[^>]*>[\s\S]*?<\/div>/.test(x))throw Error('Missing gallery slot for '+p.id);
  x=x.replace(/<div class="thumbs"[^>]*>[\s\S]*?<\/div>/,()=>thumbs);
  return x;
 });
 if(!count)throw Error('Empty static catalog: refusing to write');
 result=result.replace(/(<span id="count"[^>]*>)[^<]*(<\/span>)/,(_m,a,b)=>a+count+' productos'+b);
 // Update static name metadata without touching already synchronized photograph URLs.
 result=schema(result,'catalog-schema',json=>{
  for(const entry of json.itemListElement||[]){
   const slug=entry.url?.match(/\/producto\/([^/]+)\//)?.[1];
   if(!slug)continue;
   const cards=[...result.matchAll(/<article class="card"[^>]*data-product-id="([^"]+)"[\s\S]*?<\/article>/g)];
   const found=cards.find(m=>m[0].includes('href="/producto/'+slug+'/'));
   const p=found&&byId.get(found[1]);
   if(p)entry.name=p.name;
  }
 });
 return result;
}
export function updateProduct(html,p){
 if(!p){
  return html.replace(/<meta name="robots" content="[^"]*">/,'<meta name="robots" content="noindex,follow">');
 }
 const photos=ordered(p).map(row=>safeImage(row.image_url)).filter(Boolean),now=price(p);
 if(!photos.length)throw Error('Product has no verified public photos: '+p.id);
 let x=html.replace(/(<title>)[^<]*(<\/title>)/,(_m,a,b)=>a+escapeHTML(p.name+' | Timeless TCO Chile')+b);
 x=meta(x,'name','description',p.description||p.name);
 x=meta(x,'property','og:title',p.name+' | Timeless TCO');
 x=meta(x,'property','og:description',(p.description||p.name)+' '+money(now)+' · Consulta por WhatsApp.');
 x=meta(x,'property','og:image',photos[0]);
 x=meta(x,'name','twitter:title',p.name+' | Timeless TCO');
 x=meta(x,'name','twitter:description',p.description||p.name);
 x=meta(x,'name','twitter:image',photos[0]);
 x=meta(x,'property','product:price:amount',String(now));
 x=inner(x,/(<h1 id="seo-name">)([^<]*)(<\/h1>)/,p.name);
 x=inner(x,/(<p id="seo-desc">)([^<]*)(<\/p>)/,p.description||p.name);
 x=inner(x,/(<p class="seo-price" id="seo-price">)([^<]*)(<\/p>)/,money(now));
 x=inner(x,/(<p id="seo-stock">)([^<]*)(<\/p>)/,Number(p.stock)>0?'Disponible':'Consultar disponibilidad');
 x=schema(x,'seo-schema',doc=>{
  doc.name=p.name;doc.description=p.description||p.name;doc.sku=p.sku;doc.image=photos;
  if(p.color)doc.color=p.color;
  if(doc.offers){doc.offers.price=now;doc.offers.availability='https://schema.org/'+(Number(p.stock)>0?'InStock':'OutOfStock')}
 });
 x=schema(x,'seo-breadcrumb-schema',doc=>{const last=doc.itemListElement?.at(-1);if(last)last.name=p.name});
 const renderedGallery=ordered(p).map((row,i)=>{
  const src=safeImage(row.detail_url)||safeImage(row.image_url);
  if(!src)throw Error('Invalid product photo '+p.id);
  return '<img class="seo-photo" src="'+escapeHTML(src)+'" width="700" height="875" alt="'+escapeHTML(p.name+' — fotografía '+(i+1))+'" loading="eager" decoding="sync"'+(i===0?' fetchpriority="high"':'')+'>';
 }).join('');
 if(!/<div class="seo-gallery" id="seo-gallery">[\s\S]*?<\/div>/.test(x))throw Error('Product gallery missing '+p.id);
 return x.replace(/(<div class="seo-gallery" id="seo-gallery">)[\s\S]*?(<\/div>)/,(_full,opening,closing)=>opening+renderedGallery+closing);
}
export function updateCategory(html,bySlug){
 return html.replace(/<article class="seo-card">[\s\S]*?<\/article>/g,card=>{
  const slug=card.match(/<a href="\/producto\/([^/]+)\//)?.[1];
  const p=bySlug.get(slug);
  if(!p)return '';
  let result=inner(card,/(<h2>)([^<]*)(<\/h2>)/,p.name);
  result=inner(result,/(<\/a><p>)([^<]*)(<\/p>)/,p.description||p.name);
  result=inner(result,/(<p class="seo-price">)([^<]*)(<\/p>)/,money(price(p)));
  const row=ordered(p)[0],src=row&&(safeImage(row.catalog_url)||safeImage(row.image_url));
  if(!src)throw Error('Category card missing photo: '+p.name);
  const image='<img class="seo-photo" src="'+escapeHTML(src)+'" width="700" height="875" alt="'+escapeHTML(p.name)+'" loading="eager" decoding="sync">';
  if(!/<img\b[^>]*>/.test(result))throw Error('Category img missing for '+p.name);
  result=result.replace(/<img\b[^>]*>/,()=>image);
  return result;
 });
}
export async function main(){
 const url=new URL('/rest/v1/products',origin);
 url.searchParams.set('select','id,sku,name,description,price_clp,sale_price_clp,is_active,stock,color,material,dimensions,compartments,categories(name),product_images(image_url,thumb_url,catalog_url,detail_url,is_primary,sort_order,alt_text)');
 url.searchParams.set('is_active','eq.true');
 url.searchParams.set('archived_at','is.null');
 const response=await fetch(url,{headers:{apikey:key,Accept:'application/json'},signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('Public catalog read failed: HTTP '+response.status);
 const rows=await response.json();
 if(!Array.isArray(rows)||!rows.length)throw Error('Empty public catalog response: no files written');
 const byId=new Map(rows.map(p=>[p.id,p])),bySlug=new Map(),updates=new Map();
 const read=name=>fs.readFileSync(path.join(root,name),'utf8');
 updates.set('index.html',updateHome(read('index.html'),byId));
 for(const entry of fs.readdirSync(path.join(root,'producto'),{withFileTypes:true})){
  if(!entry.isDirectory()||/^[0-9a-f-]{36}$/i.test(entry.name))continue;
  const file='producto/'+entry.name+'/index.html';
  if(!fs.existsSync(path.join(root,file)))continue;
  const contents=read(file),id=contents.match(/<body[^>]*data-key="([^"]+)"/)?.[1];
  if(!id)throw Error('Missing product id: '+file);
  const p=byId.get(id);
  if(p)bySlug.set(entry.name,p);
  updates.set(file,updateProduct(contents,p));
 }
 for(const kind of ['bolsos','carteras','mochilas']){
  const file=kind+'/index.html';
  updates.set(file,updateCategory(read(file),bySlug));
 }
 const changes=[...updates].filter(([file,content])=>content!==read(file));
 if(process.argv.includes('--check')){
  if(changes.length){console.error('Snapshot needs synchronization: '+changes.map(x=>x[0]).join(', '));process.exitCode=1}
  else console.log('Static product data matches current Supabase.');
  return;
 }
 for(const [file,content] of changes){
  if(!content)throw Error('Refuse to write empty page: '+file);
  const dest=path.join(root,file);
  fs.writeFileSync(dest+'.tmp',content,'utf8');
  fs.renameSync(dest+'.tmp',dest);
 }
 console.log(changes.length?'Synced '+changes.length+' pages.':'Static catalog already current.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 main().catch(error=>{console.error(error.message);process.exitCode=1});
}
