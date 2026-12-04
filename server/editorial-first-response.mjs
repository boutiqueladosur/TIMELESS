/** Explicit editorial markers are inserted at build time. No changes to catalogue or client. */
const fields=[["announcement","div","TIMELESS TCO"],["nav_collection","a","La colección"],["nav_story","a","Nuestra esencia"],["hero_label","span","TIMELESS TCO · Colección 2026"],["hero_title","p","Detalles que reflejan tu esencia."],["hero_text","p","Descubre accesorios que complementan tu estilo en cada momento."],["benefit_title","strong","Atención personalizada"],["benefit_text","span","Te ayudamos a elegir tu cartera."],["benefit_two_title","strong","Despachos coordinados"],["benefit_two_text","span","Confirma entrega y medios de pago."],["benefit_three_title","strong","Estilo y elegancia"],["benefit_three_text","span","Diseños que complementan tu personalidad."],["catalog_label","span","Nuestra selección"],["catalog_title","h2","Encuentra tu favorita."],["catalog_subtitle","p","Diseños para cada estilo, cada ocasión y cada mujer."],["guide_label","span","Compras con información clara"],["guide_title","h2","Encuentra tu favorita. Nosotros te ayudamos con los detalles."],["guide_one_title","h3","Conoce el producto"],["guide_one_text","p","Revisa sus fotografías y precio. Puedes consultar dimensiones, material y características antes de decidir."],["guide_two_title","h3","Consulta tu despacho"],["guide_two_text","p","Confirma disponibilidad, costo y plazo de entrega según tu comuna antes de realizar el pago."],["guide_three_title","h3","Compra informada"],["story_label","span","Mucho más que accesorios"],["story_title","h3","Una pieza para cada momento."],["story_text","p","En TIMELESS TCO buscamos accesorios que completen tu estilo sin esfuerzo. Si un diseño llama tu atención, escríbenos para confirmar disponibilidad, formas de pago y opciones de entrega."],["story_subtitle","span","Carteras y accesorios para mujer"]];
const allowed=new Set(fields.map(f=>f[0]));
export function markEditorial(html){
 for(const [key,tag,value] of fields){
  const pattern=new RegExp('(<'+tag+'\\b[^>]*)(>)([^<]*)(</'+tag+'>)','g');
  const matches=[...html.matchAll(pattern)].filter(m=>key==='announcement'?m[1].includes('class="announcement"'):m[3]===value);
  if(matches.length!==1)throw Error('Editorial template contract: '+key);
  const m=matches[0];html=html.replace(m[0],()=>m[1]+' data-site-field="'+key+'"'+m[2]+m[3]+m[4]);
 }
 return html;
}
const defaults={logo:'assets/logo-timeless-mariposa-estable.webp',banner:'assets/portada-decorativa-tco.svg',instagram:'https://www.instagram.com/timeless_tmc/',facebook:'https://www.facebook.com/profile.php?id=1383134891558369'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function safeImage(v){return typeof v==='string'&&v.length<900000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)}
function fingerprint(v){let h=2166136261;for(let i=0;i<v.length;i++)h=Math.imul(h^v.charCodeAt(i),16777619);return(h>>>0).toString(16)}
function safeSocial(v,n){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&[n+'.com','www.'+n+'.com'].includes(u.hostname)}catch{return false}}
function attr(tag,name,value){const p=new RegExp('\\s'+name+'="[^"]*"');return p.test(tag)?tag.replace(p,()=> ' '+name+'="'+esc(value)+'"'):tag.replace(/>$/,()=> ' '+name+'="'+esc(value)+'">')}
export function renderEditorial(html,c){
 if(!c||typeof c!=='object'||Array.isArray(c))return html;
 const logo=safeImage(c.logo)&&fingerprint(c.logo)!=='35928050'?c.logo:null;
 const banner=safeImage(c.banner)&&c.banner_text_free===true?c.banner:null;
 const color=/^#[0-9a-f]{6}$/i.test(c.hero_color||'')?c.hero_color:'#211912';
 const size=Math.min(6,Math.max(2.8,Number(c.hero_size)||4.2));
 let out=html.replace(/(<([a-z][a-z0-9]*)\b[^>]*\bdata-site-field="([a-z_]+)"[^>]*>)([^<]*)(<\/\2>)/g,(all,start,tag,k,old,end)=>allowed.has(k)&&typeof c[k]==='string'&&c[k].length<=3000?start+esc(c[k])+end:all);
 out=out.replace(/<img\b[^>]*>/g,tag=>{
  if(logo&&/\bclass="(?:brand-symbol|story-logo)"/.test(tag))return attr(tag.replace(/\sdata-qa-brand-source="[^"]*"/g,''),'src',logo);
  if(banner&&/\bclass="hero-banner"/.test(tag))return attr(tag,'src',banner);
  return tag;
 });
 out=out.replace(/<link\b[^>]*\brel="icon"[^>]*>/g,t=>attr(attr(t,'href',logo||defaults.logo),'type',logo?logo.slice(5,logo.indexOf(';')):'image/webp'));
 out=out.replace(/<div class="hero-identity">/,()=>'<div class="hero-identity" style="--hero-text-color:'+color+';--hero-title-size:'+size+'vw">');
 return out.replace(/<a\b[^>]*\btitle="(Instagram|Facebook)"[^>]*>/g,(t,title)=>{const n=title.toLowerCase();return attr(t,'href',safeSocial(c[n],n)?c[n]:defaults[n])});
}
