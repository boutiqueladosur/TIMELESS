/** Loopback-only, read-only visual staging. Never serves the admin panel. */
import {createServer} from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname,sep} from 'node:path';
import {createLiveHome} from './storefront.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const publicFiles=new Set(['public-data.js','public-renderer.js','catalogo-publico.js','site-content.js','catalogo-estilo.css','seo-pages.css','seo-pages.js','privacidad.html','terminos.html']);
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.avif':'image/avif','.ico':'image/x-icon','.woff2':'font/woff2'};
const supabase='https://nfphzvcwxyfkbucwwlcx.supabase.co';
export function safePublicFetch(url,options={}){
 const u=new URL(url);
 if(u.origin!==supabase||!['/rest/v1/products','/rest/v1/store_settings'].includes(u.pathname)||!['GET','HEAD'].includes(options.method||'GET'))throw Error('Staging permits public reads only');
 return fetch(u,{...options,redirect:'error'});
}
export function createStagingServer({render=()=>createLiveHome({fetcher:safePublicFetch})}={}){
 return createServer(async(req,res)=>{
  const send=(status,headers,body='')=>{res.writeHead(status,{'X-Robots-Tag':'noindex, nofollow','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(req.method==='HEAD'?undefined:body)};
  if(!['GET','HEAD'].includes(req.method))return send(405,{'Allow':'GET, HEAD'},'Read-only staging');
  try{
   const url=new URL(req.url,'http://127.0.0.1');
   if(url.pathname==='/'||url.pathname==='/index.html'){
    if(url.searchParams.get('mode')==='static')return send(200,{'Content-Type':types['.html']},await readFile(resolve(root,'index.html')));
    const result=await render();return send(result.status,result.headers,result.body);
   }
   const name=decodeURIComponent(url.pathname).slice(1);
   const asset=/^assets\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:png|jpe?g|webp|svg|avif|ico|woff2)$/i.test(name);
   if(!publicFiles.has(name)&&!asset)return send(404,{},'Not available in read-only staging');
   const path=await realpath(resolve(root,name));
   const allowedRoot=await realpath(root);
   if(!path.startsWith(allowedRoot+sep))return send(404,{},'Not found');
   return send(200,{'Content-Type':types[extname(path).toLowerCase()]||'application/octet-stream'},await readFile(path));
  }catch(err){return send(err?.code==='ENOENT'?404:503,{},'Staging resource unavailable')}
 });
}
export async function listenLocal(server,port=4175){
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'127.0.0.1',ok)});
 return 'http://127.0.0.1:'+server.address().port+'/';
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const server=createStagingServer();
 console.log('TIMELESS read-only staging: '+await listenLocal(server));
}
