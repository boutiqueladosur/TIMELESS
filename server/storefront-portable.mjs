/** Read-only per-request storefront renderer. No admin credentials or private columns.
 * Deploy only on a host that executes this module. Static GitHub Pages remains unchanged.
 */
import renderer from '../public-renderer.js';
const {createRenderer}=renderer;
const origin='https://nfphzvcwxyfkbucwwlcx.supabase.co';
const key='sb_publishable_DzvTmxOxVWY4LaKNqx2-xA_4RVK2TtS';
const columns='id,sku,name,description,price_clp,sale_price_clp,is_featured,is_active,stock,material,color,dimensions,compartments,category_id,categories(name),product_images(image_url,sort_order,is_primary,alt_text,thumb_url,catalog_url,detail_url)';
const safeJson=value=>JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));

async function publicRead(table,params,fetcher,apiOrigin,apiKey){
 const url=new URL('/rest/v1/'+table,apiOrigin);
 for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 const response=await fetcher(url,{headers:{apikey:apiKey,Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Object.assign(new Error('Public catalog unavailable: '+response.status),{diagnostic:'upstream-http-'+response.status});
 try{return await response.json()}catch{throw Object.assign(new Error('Invalid upstream JSON'),{diagnostic:'upstream-json'})}
}
export function renderCurrentHome(template,products,whatsapp='56935707722',{siteOrigin='https://www.timelesstco.cl',apiOrigin=origin,fallbackPhone='56935707722',selectedCategory='todos'}={}){
 const renderer=createRenderer(siteOrigin+'/',{storageOrigin:apiOrigin,linkOrigin:siteOrigin});
 if(!Array.isArray(products))throw new TypeError('Invalid public catalog');
 const active=products.filter(p=>p&&p.is_active===true&&typeof p.id==='string');
 const rank=new Map([...template.matchAll(/data-product-id="([^"]+)"/g)].map((m,i)=>[m[1],i]));
 const ordered=active.slice().sort((a,b)=>(rank.get(a.id)??Number.MAX_SAFE_INTEGER)-(rank.get(b.id)??Number.MAX_SAFE_INTEGER)||String(a.name).localeCompare(String(b.name),'es')||String(a.id).localeCompare(String(b.id)));
 const phone=/^\d{8,15}$/.test(String(whatsapp))?String(whatsapp):fallbackPhone;
 const grid=/<div id="grid" class="grid" aria-live="polite" aria-busy="true">[\s\S]*?<\/div>\s*<\/section>/;
 if(!grid.test(template)||!template.includes('</body>'))throw Error('Storefront template missing');
 const selected=['bolsos','carteras','mochilas'].includes(selectedCategory)?selectedCategory:'todos';
 const visible=selected==='todos'?ordered:ordered.filter(p=>renderer.norm(renderer.category(p))===selected);
 const cards=visible.map((p,i)=>renderer.renderCard(p,i,phone).replace('data-product-id=','data-gallery-ready="true" data-product-id=')).join('');
 // Image URLs and data are derived from the same live response. Never reuse an old image snapshot.
 const markup=cards||'<div class="loader" style="grid-column:1/-1">No hay productos disponibles.</div>';
 const initial='<script type="application/json" id="timeless-live-catalog">'+safeJson({products:ordered,whatsapp:phone,selectedCategory:selected})+'</script>';
 return template.replace(grid,()=>'<div id="grid" class="grid" aria-live="polite" aria-busy="false">'+markup+'</div>\n    </section>')
 .replace(/(<nav\b[^>]*\bid="categories"[^>]*>)[\s\S]*?(<\/nav>)/,(_,a,b)=>a+renderer.renderCategories(ordered,selected)+b)
 .replace(/(<span id="count"[^>]*>)[^<]*(<\/span>)/,(_,a,b)=>a+visible.length+' producto'+(visible.length===1?'':'s')+b)
 .replace(/(<span id="filter-label"[^>]*>)[^<]*(<\/span>)/,(_,a,b)=>a+(selected==='todos'?'':'Filtro activo')+b)
 .replace('</body>',()=>initial+'\n</body>');
}
export async function createLiveHome({fetcher=fetch,template,apiOrigin=origin,apiKey=key,siteOrigin='https://www.timelesstco.cl',fallbackPhone='56935707722',selectedCategory='todos'}={}){
 if(typeof template!=='string')throw new TypeError('Storefront template required');
 const html=template;
 let phase='read';
 try{
  const [rows,settings]=await Promise.all([
   publicRead('products',{select:columns,is_active:'eq.true',archived_at:'is.null',order:'is_featured.desc,name.asc'},fetcher,apiOrigin,apiKey),
   publicRead('store_settings',{select:'whatsapp_number',id:'eq.1'},fetcher,apiOrigin,apiKey).catch(()=>[])
  ]);
  phase='render';
  return {status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store, max-age=0, must-revalidate'},body:renderCurrentHome(html,rows,settings?.[0]?.whatsapp_number??fallbackPhone,{siteOrigin,apiOrigin,fallbackPhone,selectedCategory})};
 }catch(error){
  const known=typeof error?.diagnostic==='string'&&/^(upstream-http-\d{3}|upstream-json)$/.test(error.diagnostic)?error.diagnostic:null;
  const code=known||(error?.name==='TimeoutError'||error?.name==='AbortError'?'timeout':/illegal invocation/i.test(String(error?.message||''))?'illegal-invocation':error?.name==='TypeError'?'type-error':'error');
  // On upstream failure deliver neutral static slots; the browser may retry the live query.
  // Never use previous product photographs to simulate an available catalog.
  return {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Retry-After':'5','X-Timeless-Diagnostic':phase+'-'+code},body:html};
 }
}
