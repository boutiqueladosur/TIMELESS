/** Build a strict allowlist into the preview asset directory. No admin or production pages. */
import {readFile,writeFile,mkdir,rm,cp} from 'node:fs/promises';
import {isolateSource} from '../server/admin-staging.mjs';
const root=new URL('../',import.meta.url),out=new URL('./public/',import.meta.url);
const files=['index.html','public-data.js','public-renderer.js','catalogo-publico.js','catalogo-estilo.css','site-content.js'];
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
for(const name of files){
 let content=isolateSource(await readFile(new URL(name,root),'utf8'),name);
 if(name==='index.html'){
  content=content.replace(/<meta name="robots"[^>]*>/,'<meta name="robots" content="noindex,nofollow">').replace(/<link rel="canonical"[^>]*>/,'').replace(/<link\b[^>]*\bhref="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"]*"[^>]*>/gi,'').replaceAll('http://127.0.0.1:4176','https://preview.invalid');
  const logo=(await readFile(new URL('assets/logo-timeless-mariposa-estable.webp',root))).toString('base64');
  content=content.replace(/<img\b[^>]*>/g,tag=>/\bclass="(?:brand-symbol|story-logo)"/.test(tag)&&tag.includes('src="assets/logo-timeless-mariposa-estable.webp"')?tag.replace('src="assets/logo-timeless-mariposa-estable.webp"','src="data:image/webp;base64,'+logo+'" data-qa-brand-source="assets/logo-timeless-mariposa-estable.webp"'):tag);
  content=content.replace('</head>','<style>@font-face{font-family:Montserrat;src:url(assets/fonts/montserrat-latin-wght.woff2) format("woff2");font-weight:100 900;font-display:optional}@font-face{font-family:"Cormorant Garamond";src:url(assets/fonts/cormorant-garamond-latin-wght.woff2) format("woff2");font-weight:300 700;font-display:optional}</style></head>');
 }
 if(name==='public-renderer.js')content=content.replace("linkOrigin='http://127.0.0.1:4176'","linkOrigin=new URL(href).origin");
 if(content.includes('nfphzvcwxyfkbucwwlcx')||content.includes('sb_publishable_DzvTmxOxVWY4LaKNqx2-xA_4RVK2TtS'))throw Error('Production source: '+name);
 await writeFile(new URL(name,out),content);
}
await mkdir(new URL('assets/fonts/',out),{recursive:true});
for(const path of ['assets/logo-timeless-mariposa-estable.webp','assets/logo-timeless-dorado-2026.svg','assets/portada-decorativa-tco.svg','assets/fonts/montserrat-latin-wght.woff2','assets/fonts/cormorant-garamond-latin-wght.woff2','assets/fonts/montserrat-OFL.txt','assets/fonts/cormorant-garamond-OFL.txt']){
 await cp(new URL(path,root),new URL(path,out));
}
await writeFile(new URL('_headers',out),'/*\n  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n');
console.log('Isolated read-only Cloudflare preview assets built; no deployment performed.');
