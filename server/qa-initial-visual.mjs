/** Staging-only first-paint experiment: current public image bytes, never an old catalog. */
import {readFile} from 'node:fs/promises';
const stageOrigin='https://yunpjavuwakcjhixrvmv.supabase.co';
const localLogo='assets/logo-timeless-mariposa-estable.webp';
const maxImageBytes=512*1024,maxTotalBytes=2*1024*1024,maxImages=12;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json=s=>JSON.stringify(s).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
export function isStagingPhoto(src){
 try{const u=new URL(src);return u.origin===stageOrigin&&!u.search&&!u.hash&&/^\/storage\/v1\/object\/public\/product-images\/[A-Za-z0-9_./-]+$/.test(u.pathname)&&!u.pathname.split('/').includes('..')}catch{return false}
}
async function readImage(src,fetcher){
 if(src===localLogo){
  const bytes=await readFile(new URL('../'+localLogo,import.meta.url));return {bytes,type:'image/webp'};
 }
 if(!isStagingPhoto(src))return null;
 const response=await fetcher(new URL(src),{method:'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
 if(!response.ok)return null;
 const type=response.headers.get('content-type')?.split(';')[0].toLowerCase();
 if(!['image/png','image/jpeg','image/webp','image/avif'].includes(type))return null;
 if(Number(response.headers.get('content-length'))>maxImageBytes)return null;
 if(!response.body)return null;
 const reader=response.body.getReader(),parts=[];let length=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>maxImageBytes){await reader.cancel();return null}parts.push(Buffer.from(value))}}finally{reader.releaseLock()}
 return length?{bytes:Buffer.concat(parts,length),type}:null;
}
export async function prepareInitialVisuals(html,{fetcher=fetch,siteContent=null}={}){
 const grid=/<div id="grid" class="grid" aria-live="polite" aria-busy="false">[\s\S]*?<\/div>\s*<\/section>/;
 const match=html.match(grid);
 if(!match)return {body:html,embedded:0,total:0};
 let body=html;
 if(siteContent&&typeof siteContent==='object'&&!Array.isArray(siteContent)){
  for(const [field,id] of [['hero_title','hero-commercial-slogan'],['hero_text','hero-commercial-text']]){
   if(typeof siteContent[field]==='string'&&siteContent[field].length<=3000){
    const pattern=new RegExp('(<p id="'+id+'">)[\\s\\S]*?(</p>)');
    body=body.replace(pattern,(_,a,b)=>a+esc(siteContent[field])+b);
   }
  }
  body=body.replace('</body>',()=>'<script type="application/json" id="timeless-qa-site-content">'+json(siteContent)+'</script>\n</body>');
 }
 const original=match[0],imagePattern=/<img\b[^>]*\bsrc="([^"]+)"[^>]*>/g;
 const urls=[...new Set([...original.matchAll(imagePattern)].map(m=>m[1]))];
 const allowed=urls.filter(src=>src===localLogo||isStagingPhoto(src)).slice(0,maxImages);
 const results=await Promise.all(allowed.map(async src=>[src,await readImage(src,fetcher).catch(()=>null)]));
 const embedded=new Map();let totalBytes=0;
 for(const [src,result] of results){
  if(!result||result.bytes.length>maxImageBytes||totalBytes+result.bytes.length>maxTotalBytes)continue;
  totalBytes+=result.bytes.length;embedded.set(src,'data:'+result.type+';base64,'+result.bytes.toString('base64'));
 }
 const current=original.replace(imagePattern,(tag,src)=>{
  if(!embedded.has(src))return tag;
  return tag.replace('src="'+src+'"','src="'+embedded.get(src)+'" data-origin-src="'+esc(src)+'"').replace('decoding="async"','decoding="sync"');
 });
 body=body.replace(grid,()=>current);
 return {body,embedded:embedded.size,total:urls.length};
}
