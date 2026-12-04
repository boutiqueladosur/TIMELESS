/** Isolated, read-only preview. NEVER route the commercial domain to this worker. */
import {createLiveHome} from '../server/storefront-portable.mjs';
const stageOrigin='https://yunpjavuwakcjhixrvmv.supabase.co';
const stageKey='sb_publishable_zu2SXvYiLCd3VOAgnaUh_Q_zCo-hPkr';
const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex,nofollow','X-Content-Type-Options':'nosniff'};
export function createPreviewWorker(fetcher=fetch){
 const safeFetch=(input,options={})=>{
  const url=new URL(input);
  if(url.origin!==stageOrigin||!['/rest/v1/products','/rest/v1/store_settings'].includes(url.pathname)||!['GET','HEAD'].includes(options.method||'GET'))throw Error('Only isolated public reads');
  return fetcher(url,{...options,redirect:'error'});
 };
 return {async fetch(request,env){
  const url=new URL(request.url);
  if(!['GET','HEAD'].includes(request.method))return new Response('Read-only preview',{status:405,headers});
  if(url.hostname==='timelesstco.cl'||url.hostname==='www.timelesstco.cl')return new Response('Preview cannot serve commercial domain',{status:403,headers});
  const category=/^\/(bolsos|carteras|mochilas)\/?$/.exec(url.pathname);
  if(category)return new Response(null,{status:302,headers:{...headers,Location:'/?categoria='+category[1]+'#coleccion'}});
  if(!['/','/index.html'].includes(url.pathname))return new Response('Not available in preview',{status:404,headers});
  try{
   const asset=await env.ASSETS.fetch(new Request(new URL('/index.html',url)));
   if(!asset.ok)throw Error('Missing isolated template');
   const template=await asset.text();
   if(template.includes('nfphzvcwxyfkbucwwlcx')||template.includes('sb_publishable_DzvTmxOxVWY4LaKNqx2-xA_4RVK2TtS'))throw Error('Production source in preview');
   const result=await createLiveHome({template,fetcher:safeFetch,apiOrigin:stageOrigin,apiKey:stageKey,siteOrigin:url.origin,fallbackPhone:'00000000',selectedCategory:url.searchParams.get('categoria')});
   const body=result.status===200?result.body.replace('id="grid" class="grid" aria-live="polite" aria-busy="false"','id="grid" class="grid" aria-live="polite" aria-busy="false" data-qa-ssr="true"'):result.body;
   return new Response(request.method==='HEAD'?null:body,{status:result.status,headers:{...result.headers,...headers,'X-Timeless-Render':result.status===200?'server':'fallback'}});
  }catch{return new Response('Preview unavailable',{status:503,headers})}
 }};
}
export default createPreviewWorker();
