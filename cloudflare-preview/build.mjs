import {readFile,writeFile,mkdir,rm,cp} from 'node:fs/promises';
import {markEditorial} from '../server/editorial-first-response.mjs';
import {isolateSource,applyLocalFonts,embedDefaultBrand} from '../server/admin-staging.mjs';
const root=new URL('../',import.meta.url),out=new URL('./public/',import.meta.url);
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
const files=['index.html','public-data.js','public-renderer.js','catalogo-publico.js','catalogo-estilo.css','site-content.js'];
for(const name of files){
 let content=isolateSource(await readFile(new URL(name,root),'utf8'),name);
 if(name==='index.html'){
  content=markEditorial(content);
  content=content.replace(/<meta name="robots"[^>]*>/,'<meta name="robots" content="noindex,nofollow">').replace(/<link rel="canonical"[^>]*>/,'');
  const [m,c,l]=await Promise.all(['assets/fonts/montserrat-latin-wght.woff2','assets/fonts/cormorant-garamond-latin-wght.woff2','assets/logo-timeless-mariposa-estable.webp'].map(path=>readFile(new URL(path,root))));
  content=embedDefaultBrand(applyLocalFonts(content,m,c),'data:image/webp;base64,'+l.toString('base64'));
  content=content.replaceAll('http://127.0.0.1:4176','https://preview.invalid');
 }
 if(name==='public-renderer.js')content=content.replace("linkOrigin='http://127.0.0.1:4176'","linkOrigin=new URL(href).origin");
 if(content.includes('nfphzvcwxyfkbucwwlcx')||content.includes('sb_publishable_DzvTmxOxVWY4LaKNqx2-xA_4RVK2TtS'))throw Error('Production source: '+name);
 await writeFile(new URL(name,out),content);
}
await mkdir(new URL('assets/fonts/',out),{recursive:true});
for(const path of ['assets/logo-timeless-mariposa-estable.webp','assets/logo-timeless-dorado-2026.svg','assets/portada-decorativa-tco.svg','assets/timeless-portada.svg','assets/fonts/montserrat-OFL.txt','assets/fonts/cormorant-garamond-OFL.txt'])await cp(new URL(path,root),new URL(path,out));
await writeFile(new URL('_headers',out),'/*\n  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n');
console.log('QA only. No deployment performed.');
