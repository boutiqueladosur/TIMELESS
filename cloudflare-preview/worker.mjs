/** Read-only QA. No production domain, admin, private credentials, or writes. */
import {Buffer} from 'node:buffer';
import {renderEditorial} from '../server/editorial-first-response.mjs';
import {createLiveHome} from '../server/storefront-portable.mjs';
import {prepareInitialVisuals,isStagingPhoto} from '../server/qa-initial-visual-portable.mjs';
const origin='https://yunpjavuwakcjhixrvmv.supabase.co';
const key='sb_publishable_zu2SXvYiLCd3VOAgnaUh_Q_zCo-hPkr';
const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex,nofollow','X-Content-Type-Options':'nosniff'};
const paths=new Set(['/rest/v1/products','/rest/v1/store_settings','/rest/v1/site_content']);
export function createPreviewWorker(fetcher=fetch){
 const safeFetch=async(input,options={})=>{
  const url=new URL(input);
  if(url.origin!==origin||(!paths.has(url.pathname)&&!isStagingPhoto(url.href))||!['GET','HEAD'].includes(options.method||'GET'))throw Error('Only isolated public reads');
  // Workers at our compatibility date reject redirect:error before the request.
  // Manual mode never follows a redirect; reject it explicitly, preserving the origin boundary.
  const response=await fetcher(url,{...options,redirect:'manual'});
  if([301,302,303,307,308].includes(response.status)){
   throw Object.assign(new Error('Upstream redirect refused'),{diagnostic:'upstream-http-'+response.status});
  }
  return response;
 };
 return {async fetch(request,env){
  const url=new URL(request.url);
  const reply=(body,status,extra={})=>new Response(request.method==='HEAD'?null:body,{status,headers:{...extra,...headers}});
  if(!['GET','HEAD'].includes(request.method))return reply('Read only',405);
  if(['timelesstco.cl','www.timelesstco.cl'].includes(url.hostname))return reply('Preview only',403);
  const category=/^\/(bolsos|carteras|mochilas)\/?$/.exec(url.pathname);
  if(category)return reply(null,302,{Location:'/?categoria='+category[1]+'#coleccion'});
  if(!['/','/index.html'].includes(url.pathname))return reply('Not available in preview',404);
  try{
   const asset=await env.ASSETS.fetch(new Request(new URL('/index.html',url)));
   if(!asset.ok)throw Error('Missing template');
   const template=await asset.text();
   if(template.includes('nfphzvcwxyfkbucwwlcx')||template.includes('sb_publishable_DzvTmxOxVWY4LaKNqx2-xA_4RVK2TtS'))throw Error('Production template');
   const [result,siteContent]=await Promise.all([
    createLiveHome({template,fetcher:safeFetch,apiOrigin:origin,apiKey:key,siteOrigin:url.origin,fallbackPhone:'00000000',selectedCategory:url.searchParams.get('categoria')}),
    safeFetch(new URL('/rest/v1/site_content?select=content&id=eq.1',origin),{headers:{apikey:key,Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(5000)}).then(async r=>r.ok?(await r.json())?.[0]?.content:null).catch(()=>null)
   ]);
   if(result.status!==200)console.warn('TIMELESS QA storefront fallback',result.headers['X-Timeless-Diagnostic']||'unknown');
   const initial=result.status===200?await prepareInitialVisuals(result.body,{siteContent,fetcher:safeFetch,readLocalLogo:async()=>{
    const r=await env.ASSETS.fetch(new Request(new URL('/assets/logo-timeless-mariposa-estable.webp',url)));if(!r.ok)throw Error('No logo');return Buffer.from(await r.arrayBuffer());
   }}):{body:result.body,embedded:0,total:0};
   const body=result.status===200?initial.body.replace('id="grid" class="grid" aria-live="polite" aria-busy="false"','id="grid" class="grid" aria-live="polite" aria-busy="false" data-qa-ssr="'+(initial.total===initial.embedded?'settled':'true')+'"'):initial.body;
   return reply(result.status===200?renderEditorial(body,siteContent):body,result.status,{...result.headers,'X-Timeless-Render':result.status===200?'server':'fallback','X-Timeless-Initial-Images':initial.embedded+'/'+initial.total});
  }catch(error){
   const code=error?.name==='TimeoutError'||error?.name==='AbortError'?'timeout':error?.name==='TypeError'?'type-error':'error';
   console.warn('TIMELESS QA outer failure',code);
   return reply('Preview unavailable',503,{'X-Timeless-Diagnostic':'worker-'+code});
  }
 }};
}
export default createPreviewWorker();
