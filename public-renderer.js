(()=>{'use strict';
function createRenderer(href='https://www.timelesstco.cl/',{storageOrigin='https://nfphzvcwxyfkbucwwlcx.supabase.co',linkOrigin='https://www.timelesstco.cl'}={}){
 const location={href};
 const money=v=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(Number(v)||0);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
const norm=s=>String(s??'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');

 const itemPrice=p=>p.sale_price_clp==null?Number(p.price_clp)||0:Number(p.sale_price_clp);
const category=p=>{
 const raw=String(p.categories?.name||'').trim();
 const key=norm(raw);
 if(['bolso','bolsos','bolso hobo','bolsos hobo'].includes(key))return 'Bolsos';
 if(['cartera','carteras'].includes(key))return 'Carteras';
 if(['mochila','mochilas'].includes(key))return 'Mochilas';
 return raw||(/\bhobo\b/i.test(p.name||'')?'Bolsos':/\bmochila\b/i.test(p.name||'')?'Mochilas':'Carteras');
};
const categoryRoutes=Object.freeze({bolsos:'/bolsos/',carteras:'/carteras/',mochilas:'/mochilas/'});
function categoryOptions(products,selected='todos'){
 const cats=[...new Set(products.map(category))];
 if(Object.hasOwn(categoryRoutes,selected)&&!cats.some(c=>norm(c)===selected))cats.push({bolsos:'Bolsos',carteras:'Carteras',mochilas:'Mochilas'}[selected]);
 return [['todos','Todos'],...cats.sort((a,b)=>a.localeCompare(b,'es')).map(c=>[norm(c),c])];
}
function renderCategories(products,selected='todos'){
 return categoryOptions(products,selected).map(([id,label])=>{
  const active=selected===id,cls='chip '+(active?'active':'');
  return Object.hasOwn(categoryRoutes,id)?'<a class="'+cls+'" href="'+categoryRoutes[id]+'" data-cat="'+esc(id)+'"'+(active?' aria-current="true"':'')+'>'+esc(label)+'</a>':'<button class="'+cls+'" type="button" data-cat="'+esc(id)+'" aria-pressed="'+String(active)+'">'+esc(label)+'</button>';
 }).join('');
}
function variant(p,url,kind){const row=(p?.product_images||[]).find(r=>r.image_url===url);try{const u=new URL(row?.[kind+'_url']);return u.origin===storageOrigin&&u.pathname.startsWith('/storage/v1/object/public/product-images/')?u.href:url}catch{return url}}
function photos(p){
  const rows=[...(p.product_images||[])].sort((a,b)=>Number(b.is_primary)-Number(a.is_primary)||(Number(a.sort_order)||0)-(Number(b.sort_order)||0));
  const urls=rows.map(r=>{try{
    const u=new URL(r.image_url,location.href);
    // Las fotos ya están publicadas en GitHub Pages: cargarlas desde el mismo sitio
    // evita depender del host raw.githubusercontent.com para cada miniatura.
    if(u.hostname==='raw.githubusercontent.com'&&u.pathname.startsWith('/boutiqueladosur/TIMELESS/main/assets/')){
      return new URL(u.pathname.replace('/boutiqueladosur/TIMELESS/main/',''),new URL('.',location.href)).href;
    }
    return u.protocol==='https:'?u.href:'';
  }catch{return''}}).filter(Boolean);
  return urls.length?[...new Set(urls)]:['assets/logo-timeless-mariposa-estable.webp'];
}
function messageLink(p,whatsapp){
  const lines=['Hola Timeless TCO, quisiera consultar por esta cartera:',p.name,'Código: '+(p.sku||'Sin código'),'Precio publicado: '+(itemPrice(p)>0?money(itemPrice(p)):'A consultar'),'Enlace: '+productLink(p),'¿Está disponible? ¿Cuánto cuesta el despacho a mi comuna y qué formas de pago aceptan?'];
  return 'https://wa.me/'+whatsapp+'?text='+encodeURIComponent(lines.join('\n'));
}
const PRODUCT_SLUGS=Object.freeze({"a80e2f3d-84ba-433b-b91a-ddff8a07cfc7":"bolso-con-flecos-espiritu-boho-camel","2856d071-b34f-4f33-8550-1222fa82fabc":"bolso-con-flecos-espiritu-boho-negro","baaeee94-c196-45bf-b816-aa211e332d28":"bolso-hobo-silueta-retro-azul","36a10d0c-5492-4c78-b2e9-dd0a8ba2cefc":"bolso-hobo-silueta-retro-beige","80cae2c2-4575-4125-ac19-e25500cfd7b1":"bolso-hobo-silueta-retro-verde-oliva","41d67770-4de5-4fca-a055-620874adf444":"cartera-animal-print-instinto-felino-leopardo","c5657ae2-973a-415c-b363-e24b17003d98":"cartera-borgona-clasica-burdeo","f15fe3ea-f773-4095-9065-0f1683b8f41b":"cartera-hobo-esencia-urbana-arena-crema","08dd9c3f-1a03-4018-af70-776b3104b02f":"cartera-hobo-esencia-urbana-cafe","c60f2032-5c47-4e2e-91b5-50f52f390ce1":"cartera-hobo-esencia-urbana-negro","2f5a2586-65a2-462c-bb83-0c5199637454":"cartera-misterio-felino-burdeo-chocolate","87fe22ae-005b-4f4b-845d-6186a6729acf":"cartera-misterio-felino-negro-animal-print","baff973e-736f-4b29-b6e4-e6a642b78f57":"cartera-mochila-pulso-urbano-burdeo","1c449152-a5ec-4bb3-9788-d2338bf0ab05":"cartera-mochila-pulso-urbano-negro"});
const seoPath=p=>PRODUCT_SLUGS[p.id]?'/producto/'+PRODUCT_SLUGS[p.id]+'/':'/?producto='+encodeURIComponent(p.id);
function productLink(p){return new URL(seoPath(p),linkOrigin).href;}

 function photoAlt(p,url,index){const row=(p?.product_images||[]).find(r=>r.image_url===url);const custom=String(row?.alt_text||'').trim();return custom&&custom!==p?.name?custom:(p?.name||'Cartera Timeless TCO')+' — fotografía '+(index+1);}

 function renderCard(p,index,whatsapp){
    const list=photos(p),price=itemPrice(p),regular=Number(p.price_clp)||0,out=Number(p.stock||0)<=0;
    const discount=price>0&&regular>price?Math.round((1-price/regular)*100):0;
    const thumbs=list.length>1?'<div class="thumbs">'+list.map((url,i)=>'<button type="button" class="thumb '+(i===0?'active':'')+'" data-image="'+esc(variant(p,url,'catalog'))+'" data-alt="'+esc(photoAlt(p,url,i))+'" aria-label="Fotografía '+(i+1)+' de '+esc(p.name)+'"><img src="'+esc(variant(p,url,'thumb'))+'" width="200" height="200" alt="" loading="eager" decoding="async"></button>').join('')+'</div>':'<div class="thumbs" aria-hidden="true"></div>';
    return '<article class="card '+(out?'stock-out':'')+'" data-product-id="'+esc(p.id)+'">'
      +'<div class="media">'+(out?'<span class="stock-label">Consultar stock</span>':(p.is_featured?'<span class="feature-label">Destacado</span>':''))
      +'<img class="main-img" src="'+esc(variant(p,list[0],'catalog'))+'" width="700" height="875" alt="'+esc(list[0]==='assets/logo-timeless-mariposa-estable.webp'?'Fotografía pendiente':photoAlt(p,list[0],0))+'" loading="eager" fetchpriority="'+(index<3?'high':'auto')+'" decoding="async">'
      +(discount?'<span class="discount">-'+discount+'% oferta</span>':'')
      +'</div>'+thumbs
      +'<div class="body"><div class="category">'+esc(category(p))+'</div><h3>'+esc(p.name)+'</h3><div class="desc">'+esc(p.description||'Una pieza de nuestra colección Timeless TCO.')+'</div>'
      +'<div class="price">'+(regular>price&&price>0?'<span class="old">'+money(regular)+'</span>':'')+'<span class="current">'+(price>0?money(price):'Consultar')+'</span></div>'
      +'<div class="actions">'+(out?'<a class="add" href="'+esc(messageLink(p,whatsapp))+'" target="_blank" rel="noopener noreferrer">Consultar disponibilidad</a>':'<button type="button" class="add" data-cart-add="'+esc(p.id)+'">Agregar al carrito</button>')
      +'<a class="details" href="'+esc(productLink(p))+'" aria-label="Ver detalles de '+esc(p.name)+'">Ver detalles</a></div>'
      +'</div></article>';
  
 }
 return Object.freeze({money,esc,norm,itemPrice,category,categoryOptions,renderCategories,variant,photos,productLink,photoAlt,messageLink,renderCard});
}
const api=Object.freeze({createRenderer});
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof window!=='undefined')window.TimelessPublicRenderer=api;
})();
