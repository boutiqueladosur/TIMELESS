(()=>{'use strict';const PRODUCT_SLUGS=Object.freeze({"a80e2f3d-84ba-433b-b91a-ddff8a07cfc7":"bolso-con-flecos-espiritu-boho-camel","2856d071-b34f-4f33-8550-1222fa82fabc":"bolso-con-flecos-espiritu-boho-negro","baaeee94-c196-45bf-b816-aa211e332d28":"bolso-hobo-silueta-retro-azul","36a10d0c-5492-4c78-b2e9-dd0a8ba2cefc":"bolso-hobo-silueta-retro-beige","80cae2c2-4575-4125-ac19-e25500cfd7b1":"bolso-hobo-silueta-retro-verde-oliva","41d67770-4de5-4fca-a055-620874adf444":"cartera-animal-print-instinto-felino-leopardo","c5657ae2-973a-415c-b363-e24b17003d98":"cartera-borgona-clasica-burdeo","f15fe3ea-f773-4095-9065-0f1683b8f41b":"cartera-hobo-esencia-urbana-arena-crema","08dd9c3f-1a03-4018-af70-776b3104b02f":"cartera-hobo-esencia-urbana-cafe","c60f2032-5c47-4e2e-91b5-50f52f390ce1":"cartera-hobo-esencia-urbana-negro","2f5a2586-65a2-462c-bb83-0c5199637454":"cartera-misterio-felino-burdeo-chocolate","87fe22ae-005b-4f4b-845d-6186a6729acf":"cartera-misterio-felino-negro-animal-print","baff973e-736f-4b29-b6e4-e6a642b78f57":"cartera-mochila-pulso-urbano-burdeo","1c449152-a5ec-4bb3-9788-d2338bf0ab05":"cartera-mochila-pulso-urbano-negro"});
const seoPath=p=>PRODUCT_SLUGS[p.id]?'/producto/'+PRODUCT_SLUGS[p.id]+'/':'/?producto='+encodeURIComponent(p.id);
const db=window.timelessPublicDB;if(!db)return;const $=id=>document.getElementById(id),money=n=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP'}).format(n),price=p=>p.sale_price_clp??p.price_clp,path=seoPath,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),photos=p=>[...(p.product_images||[])].sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||a.sort_order-b.sort_order),safe=u=>{try{const x=new URL(u);return x.origin==='https://nfphzvcwxyfkbucwwlcx.supabase.co'&&x.pathname.startsWith('/storage/v1/object/public/product-images/')?x.href:''}catch{return''}},kind=document.body.dataset.kind,key=document.body.dataset.key;
function setText(el,value){const next=String(value??'');if(el&&el.textContent!==next)el.textContent=next}
function imageReady(url){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{if(typeof img.decode==='function')img.decode().then(resolve,reject);else resolve()};img.onerror=reject;img.src=url})}
async function patchImage(img,url,alt){
  if(!img||!url)return;
  if(img.getAttribute('src')===url&&!img.classList.contains('seo-pending')){
    if(img.alt!==alt)img.alt=alt;
    return;
  }
  const token=(img.photoRevision||0)+1;
  img.photoRevision=token;
  try{
    // Reuse a fully loaded image; never replace a painted bitmap with an empty src.
    const ready=new Image(700,875);
    ready.decoding='async';
    ready.loading=img.loading||'lazy';
    ready.alt=alt;
    await new Promise((resolve,reject)=>{
      ready.onload=resolve;
      ready.onerror=reject;
      ready.src=url;
      if(ready.complete&&ready.naturalWidth)resolve();
    });
    if(typeof ready.decode==='function')await ready.decode().catch(()=>{});
    if(!img.isConnected||img.photoRevision!==token)return;
    img.replaceWith(ready);
  }catch(_){/* Leave previous decoded image or neutral placeholder. */}
}
async function patchGallery(list,name){const gallery=$('seo-gallery');const urls=list.map(x=>safe(x.detail_url)||safe(x.image_url)).filter(Boolean);const existing=[...gallery.querySelectorAll('img')];if(!urls.length){gallery.replaceChildren();const slot=document.createElement('div');slot.style.cssText='grid-column:1/-1;aspect-ratio:4/5;background:#f4efe9;border-radius:8px;display:grid;place-items:center;text-align:center;color:#756d64';slot.textContent='Fotografías no disponibles';gallery.append(slot);return}if(existing.length===urls.length&&existing.every((img,i)=>img.getAttribute('src')===urls[i])){existing.forEach((img,i)=>{const alt=name+' — fotografía '+(i+1);if(img.alt!==alt)img.alt=alt});return}
const oldByUrl=new Map(existing.filter(img=>!img.classList.contains('seo-pending')).map(img=>[img.getAttribute('src'),img]));
const newPhotos=urls.filter(url=>!oldByUrl.has(url));
let loaded=[];
try{
  loaded=await Promise.all(newPhotos.map(url=>new Promise((resolve,reject)=>{
    const picture=new Image(700,875);
    picture.decoding='async';
    picture.onload=()=>{const ready=picture.decode?.().catch(()=>{})||Promise.resolve();void ready.then(()=>resolve(picture))};
    picture.onerror=reject;
    picture.src=url;
    if(picture.complete&&picture.naturalWidth)picture.onload();
  })));
}catch{return}
const byUrl=new Map(loaded.map(img=>[img.getAttribute('src'),img]));
const wanted=urls.map((url,i)=>{
  const img=oldByUrl.get(url)||byUrl.get(url);
  if(!img)return null;
  img.classList.remove('seo-pending');
  img.width=700;img.height=875;
  img.alt=name+' — fotografía '+(i+1);
  img.loading=i?'lazy':'eager';
  return img;
});
if(wanted.some(x=>!x))return;
const keep=new Set(wanted);
for(const img of existing)if(!keep.has(img))img.remove();
wanted.forEach((img,i)=>{if(gallery.children[i]!==img)gallery.insertBefore(img,gallery.children[i]||null)});
}
async function patchCategory(items){const grid=$('seo-grid');const prior=[...grid.querySelectorAll('.seo-card')];const byPath=new Map(prior.map(card=>[new URL(card.querySelector('a').href).pathname,card]));// Keep the exact server-rendered order on refresh; append only genuinely new products.
const rank=new Map(prior.map((card,index)=>[new URL(card.querySelector('a').href).pathname,index]));
const ordered=items.slice().sort((a,b)=>(rank.get(path(a))??Number.MAX_SAFE_INTEGER)-(rank.get(path(b))??Number.MAX_SAFE_INTEGER)||String(a.name).localeCompare(String(b.name),'es')||String(a.id).localeCompare(String(b.id)));
const wanted=[];for(const p of ordered){const href=path(p),url=safe(photos(p)[0]?.catalog_url)||safe(photos(p)[0]?.image_url);let card=byPath.get(href);if(!card){card=document.createElement('article');card.className='seo-card';card.innerHTML='<a><img width="700" height="875" loading="lazy" decoding="async"><h2></h2></a><p></p><p class="seo-price"></p>';card.querySelector('a').href=href;if(url)card.querySelector('img').src=url}
setText(card.querySelector('h2'),p.name);setText(card.querySelector('a + p'),p.description);setText(card.querySelector('.seo-price'),money(price(p)));const img=card.querySelector('img');if(img.getAttribute('src')===url){if(img.alt!==p.name)img.alt=p.name}else if(card.isConnected){void patchImage(img,url,p.name)}else img.alt=p.name;wanted.push(card)}
const keep=new Set(wanted);for(const card of prior)if(!keep.has(card))card.remove();wanted.forEach((card,i)=>{if(grid.children[i]!==card)grid.insertBefore(card,grid.children[i]||null)})}
async function load(){try{let query=db.from('products').select('id,name,sku,description,price_clp,sale_price_clp,stock,color,material,dimensions,compartments,categories(name),product_images(image_url,catalog_url,detail_url,is_primary,sort_order)').eq('is_active',true).is('archived_at',null);if(kind==='product')query=query.eq('id',key);else query=query.order('name',{ascending:true}).order('id',{ascending:true});const {data,error}=await query;if(error)throw error;const settings=await db.from('store_settings').select('whatsapp_number').eq('id',1).single();const phone=/^\d{8,15}$/.test(settings.data?.whatsapp_number||'')?settings.data.whatsapp_number:'56935707722';if(kind==='product'){const p=data[0];if(!p){$('seo-product').innerHTML='<h1>Producto no disponible</h1><a href="/">Ver colección actual</a>';document.querySelector('meta[name="robots"]')?.remove();const m=document.createElement('meta');m.name='robots';m.content='noindex';document.head.append(m);$('seo-schema').remove();return}const list=photos(p);setText($('seo-name'),p.name);setText($('seo-desc'),p.description);setText($('seo-price'),money(price(p)));setText($('seo-stock'),p.stock>0?'Disponible':'Consultar disponibilidad');await patchGallery(list,p.name);$('seo-specs').innerHTML=[['Color',p.color],['Material',p.material],['Dimensiones',p.dimensions],['Compartimentos',p.compartments]].filter(x=>x[1]).map(x=>'<dt>'+esc(x[0])+'</dt><dd>'+esc(x[1])+'</dd>').join('');$('seo-contact').href='https://wa.me/'+phone+'?text='+encodeURIComponent('Hola Timeless TCO, quisiera consultar por '+p.name);document.title=p.name+' | Timeless TCO Chile';document.querySelector('meta[name="description"]').content=p.description;$('seo-schema').textContent=JSON.stringify({'@context':'https://schema.org','@type':'Product',name:p.name,description:p.description,sku:p.sku,url:'https://www.timelesstco.cl'+path(p),image:list.map(x=>safe(x.detail_url)||safe(x.image_url)).filter(Boolean),brand:{'@type':'Brand',name:'Timeless TCO'},offers:{'@type':'Offer',priceCurrency:'CLP',price:price(p),availability:'https://schema.org/'+(p.stock>0?'InStock':'OutOfStock'),url:'https://www.timelesstco.cl'+path(p),hasMerchantReturnPolicy:{'@type':'MerchantReturnPolicy',applicableCountry:'CL',returnPolicyCategory:'https://schema.org/MerchantReturnFiniteReturnWindow',merchantReturnDays:10,url:'https://www.timelesstco.cl/terminos.html'},shippingDetails:{'@type':'OfferShippingDetails',shippingDestination:{'@type':'DefinedRegion',addressCountry:'CL'},description:'Despacho dentro de Chile. Costo y plazo sujetos a cotización individual según destino, confirmados por WhatsApp antes de contratar.'}}})}else{await patchCategory(data.filter(p=>p.categories?.name===key))} setText($('seo-status'),'')}catch(e){$('seo-status').textContent='No se pudo actualizar el catálogo. Confirma el precio antes de comprar.'}}load()})();