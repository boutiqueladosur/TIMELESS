/** Admin QA only, localhost, isolated Supabase. No production network endpoints. */
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFile,realpath} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname,sep} from 'node:path';
import {createLiveHome} from './storefront.mjs';
import {isStagingPhoto,prepareInitialVisuals} from './qa-initial-visual.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const prod='nfphzvcwxyfkbucwwlcx',stage='yunpjavuwakcjhixrvmv';
const prodKey='sb_publishable_DzvTmxOxVWY4LaKNqx2-xA_4RVK2TtS';
const stageKey='sb_publishable_zu2SXvYiLCd3VOAgnaUh_Q_zCo-hPkr';
const files=new Set(['admin.html','index.html','admin-core.js','admin-catalog.js','security-admin.js','site-content.js','public-data.js','public-renderer.js','catalogo-publico.js','catalogo-estilo.css']);
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.avif':'image/avif','.ico':'image/x-icon','.woff2':'font/woff2'};
export function isolateSource(source,name){
 let output=source.replaceAll(prod,stage).replaceAll(prodKey,stageKey).replaceAll('56935707722','00000000').replaceAll('https://www.timelesstco.cl','http://127.0.0.1:4176');
 if(name==='admin.html'||name==='index.html'){
  output=output.replace(/<title>[^<]*<\/title>/,'<title>TIMELESS STAGING — SOLO PRUEBAS</title>').replace(/<body[^>]*>/,m=>m+'<div style="background:#fff0c9;color:#533b12;text-align:center;padding:10px;font:600 14px system-ui">TIMELESS STAGING · DATOS FICTICIOS · NO REALIZAR PEDIDOS · QA-20261202-visual-07</div>');
  output=output.replace(/<meta[^>]+http-equiv="Content-Security-Policy"[^>]*>/i,'<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\' https://cdn.jsdelivr.net; style-src \'self\' \'unsafe-inline\' https://fonts.googleapis.com; font-src \'self\' https://fonts.gstatic.com; img-src \'self\' data: blob: https://'+stage+'.supabase.co; connect-src \'self\' https://'+stage+'.supabase.co wss://'+stage+'.supabase.co; frame-src \'self\'; object-src \'none\'; base-uri \'self\'; form-action \'self\'">');
  if(name==='index.html'){
   output=output.replace(/(<div id="grid" class="grid" aria-live="polite" aria-busy="true">)[\s\S]*?<\/div>\s*<\/section>/,(_,start)=>start+'<div class="loader">Cargando catálogo ficticio…</div></div></section>');
   output=output.replace(/(<script[^>]*id="catalog-schema"[^>]*>)[\s\S]*?<\/script>/,(_,start)=>start+'{} </script>');
   output=output.replace(/<meta[^>]+(?:property="og:image"|name="twitter:image")[^>]*>/g,'');
  }
 }
 if(output.includes(prod)||output.includes(prodKey))throw Error('Production endpoint in staging source');
 return output;
}
function systemFontVariant(html){
 return html.replace(/<link\b[^>]*\bhref="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"]*"[^>]*>/gi,'')
 .replace('QA-20261202-visual-07</div>','QA-20261202-visual-07 · PRUEBA SIN FUENTES EXTERNAS</div>');
}
// Opt-in QA comparison: identical logo bytes, no external logo request and
// no blending on the story logo. Do not alter saved branding or default route.
export function inlineBrandVariant(html,logoData){
 if(!/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(logoData))throw Error('Invalid QA logo');
 const source='assets/logo-timeless-mariposa-estable.webp';
 return html.replace(/<img\b[^>]*>/g,tag=>{
  if(!/\bclass="(?:brand-symbol|story-logo)"/.test(tag)||!tag.includes('src="'+source+'"'))return tag;
  return tag.replace('src="'+source+'"','src="'+logoData+'" data-qa-brand-source="'+source+'"');
 }).replace(/(\.story \.story-logo\{[^}]*?mix-blend-mode:)(?:lighten|screen)(?=[;!}])/g,'$1normal')
 .replace(/(QA-20261202-visual-07(?: · PRUEBA SIN FUENTES EXTERNAS| · TIPOGRAFÍAS LOCALES)?)(<\/div>)/,'$1 · LOGO INCORPORADO$2');
}
// Latin subset includes Spanish accents and punctuation; other scripts use fallback.
export function localFontVariant(html,montserrat,cormorant){
 for(const bytes of [montserrat,cormorant])if(bytes.subarray(0,4).toString()!=='wOF2'||bytes.length>128*1024)throw Error('Invalid local WOFF2 font');
 const latin='U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
 const face=(family,weight,bytes)=>'@font-face{font-family:"'+family+'";font-style:normal;font-weight:'+weight+';font-display:optional;src:url(data:font/woff2;base64,'+bytes.toString('base64')+') format("woff2");unicode-range:'+latin+'}';
 return systemFontVariant(html)
 .replace(' · PRUEBA SIN FUENTES EXTERNAS</div>',' · TIPOGRAFÍAS LOCALES</div>')
 .replace("font-src 'self' https://fonts.gstatic.com","font-src 'self' data:")
 .replace('</head>',()=>'<style id="qa-local-fonts">'+face('Montserrat','100 900',montserrat)+face('Cormorant Garamond','300 700',cormorant)+'</style>\n</head>');
}
const stageOrigin='https://'+stage+'.supabase.co';
const revision='QA-20261202-visual-07';
export function createAdminStaging({fetcher=fetch}={}){
 const safeStageFetch=(url,options={})=>{
  const target=new URL(url);
  if(target.origin!==stageOrigin||!['/rest/v1/products','/rest/v1/store_settings','/rest/v1/site_content'].includes(target.pathname)||!['GET','HEAD'].includes(options.method||'GET'))throw Error('Only public staging reads are allowed');
  return fetcher(target,{...options,redirect:'error'});
 };
 return createServer(async(req,res)=>{
  const send=(status,body,headers={})=>{res.writeHead(status,{'Cache-Control':'no-store','X-Robots-Tag':'noindex,nofollow','X-Content-Type-Options':'nosniff',...headers});res.end(req.method==='HEAD'?undefined:body)};
  if(!['GET','HEAD'].includes(req.method))return send(405,'Local files only');
  try{
   const url=new URL(req.url,'http://127.0.0.1:4176');
   const name=url.pathname==='/'?'admin.html':decodeURIComponent(url.pathname).slice(1);
   const asset=/^assets\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:png|jpe?g|webp|svg|avif|ico|woff2)$/i.test(name);
   if(!files.has(name)&&!asset)return send(404,'Not available in administrative staging');
   const path=await realpath(resolve(root,name));
   if(!path.startsWith(await realpath(root)+sep))return send(404,'Not found');
   const content=files.has(name)?isolateSource(await readFile(path,'utf8'),name):await readFile(path);
   if(name==='index.html'){
    const siteUrl=new URL('/rest/v1/site_content?select=content&id=eq.1',stageOrigin);
    const [result,siteContent]=await Promise.all([
     createLiveHome({template:content,fetcher:safeStageFetch,apiOrigin:stageOrigin,apiKey:stageKey,siteOrigin:'http://127.0.0.1:4176',fallbackPhone:'00000000'}),
     url.searchParams.has('preview')?Promise.resolve(null):safeStageFetch(siteUrl,{headers:{apikey:stageKey,Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(5000)}).then(async r=>r.ok?(await r.json())?.[0]?.content:null).catch(()=>null)
    ]);
    if(result.body.includes(prod)||result.body.includes(prodKey))throw Error('Production endpoint in staging HTML');
    const initial=result.status===200?await prepareInitialVisuals(result.body,{siteContent,fetcher:(target,options)=>{
     if(!isStagingPhoto(String(target)))throw Error('Only public staging product photographs');
     return fetcher(target,options);
    }}):{body:result.body,embedded:0,total:0};
    const complete=initial.total===initial.embedded;
    const body=result.status===200?initial.body.replace('id="grid" class="grid" aria-live="polite" aria-busy="false"','id="grid" class="grid" aria-live="polite" aria-busy="false" data-qa-ssr="'+(complete?'settled':'true')+'"'):initial.body;
    if(body.includes(prod)||body.includes(prodKey))throw Error('Production endpoint in staging HTML');
    const fontMode=url.searchParams.get('qa_fonts');
    const systemFonts=fontMode==='system';
    const localFonts=fontMode==='local';
    const inlineBrand=url.searchParams.get('qa_logo')==='inline'&&!url.searchParams.has('preview');
    let output=systemFonts?systemFontVariant(body):body;
    if(localFonts){
     const [montserrat,cormorant]=await Promise.all([
      readFile(resolve(root,'assets/fonts/montserrat-latin-wght.woff2')),
      readFile(resolve(root,'assets/fonts/cormorant-garamond-latin-wght.woff2'))
     ]);
     output=localFontVariant(output,montserrat,cormorant);
    }
    if(inlineBrand){
     const logo=await readFile(resolve(root,'assets/logo-timeless-mariposa-estable.webp'));
     output=inlineBrandVariant(output,'data:image/webp;base64,'+logo.toString('base64'));
    }
    return send(result.status,output,{...result.headers,'X-Timeless-QA-Logo':inlineBrand?'inline':'normal','X-Timeless-QA-Fonts':localFonts?'local':systemFonts?'system':'normal','X-Timeless-QA':revision,'X-Timeless-Render':result.status===200?'server':'fallback','X-Timeless-Initial-Images':initial.embedded+'/'+initial.total});
   }
   const headers={'Content-Type':types[extname(path).toLowerCase()]||'application/octet-stream','X-Timeless-QA':revision};
   if(asset){
    // Static branding assets are not catalogue records. Revalidate by bytes,
    // not by a stale snapshot; deleted product photos are never cached here.
    const etag='"'+createHash('sha256').update(content).digest('hex')+'"';
    headers.ETag=etag;headers['Cache-Control']='public, max-age=0, must-revalidate';
    if(req.headers['if-none-match']===etag)return send(304,'',headers);
   }
   return send(200,content,headers);
  }catch(error){return send(error?.code==='ENOENT'?404:503,'Staging resource unavailable')}
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const server=createAdminStaging();server.listen(4176,'127.0.0.1',()=>console.log('ADMIN V2 STAGING ONLY: http://127.0.0.1:4176/admin.html'));
}
