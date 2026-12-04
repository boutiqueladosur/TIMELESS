import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {markEditorial,renderEditorial} from '../server/editorial-first-response.mjs';
import {createPreviewWorker} from '../cloudflare-preview/worker.mjs';
import {isolateSource,embedDefaultBrand,applyLocalFonts} from '../server/admin-staging.mjs';
const root=new URL('../',import.meta.url);
const [raw,m,c,logo]=await Promise.all(['index.html','assets/fonts/montserrat-latin-wght.woff2','assets/fonts/cormorant-garamond-latin-wght.woff2','assets/logo-timeless-mariposa-estable.webp'].map(p=>readFile(new URL(p,root))));
const template=markEditorial(embedDefaultBrand(applyLocalFonts(isolateSource(raw.toString(),'index.html'),m,c),'data:image/webp;base64,'+logo.toString('base64')));
const fields=["announcement","nav_collection","nav_story","hero_label","hero_title","hero_text","benefit_title","benefit_text","benefit_two_title","benefit_two_text","benefit_three_title","benefit_three_text","catalog_label","catalog_title","catalog_subtitle","guide_label","guide_title","guide_one_title","guide_one_text","guide_two_title","guide_two_text","guide_three_title","story_label","story_title","story_text","story_subtitle"];
const img='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
const content=Object.fromEntries(fields.map(k=>[k,'QA '+k+' <seguro> &']));
Object.assign(content,{logo:img,banner:img,banner_text_free:true,hero_color:'#123456',hero_size:5,instagram:'https://www.instagram.com/qa/'});
test('all editorial fields and custom images in initial response before JS',async()=>{
 const worker=createPreviewWorker(async u=>u.pathname.endsWith('/products')?Response.json([]):u.pathname.endsWith('/site_content')?Response.json([{content}]):Response.json([{whatsapp_number:'00000000'}]));
 const res=await worker.fetch(new Request('https://qa.example.workers.dev/'),{ASSETS:{fetch:async()=>new Response(template)}});
 assert.equal(res.status,200);const html=await res.text();
 for(const k of fields)assert.match(html,new RegExp('data-site-field="'+k+'"[^>]*>QA '+k+' &lt;seguro&gt; &amp;<'),k);
 for(const cls of ['brand-symbol','story-logo','hero-banner']){const tag=html.match(new RegExp('<img class="'+cls+'"[^>]*>'))?.[0];assert.ok(tag?.includes('src="'+img+'"'));assert.ok(!tag.includes('data-qa-brand-source'))}
 assert.match(html,/--hero-text-color:#123456;--hero-title-size:5vw/);assert.match(html,/id="qa-local-fonts"/);assert.match(html,/id="timeless-live-catalog"/);
});
test('invalid values preserve defaults and text is escaped',()=>{
 const html=renderEditorial(template,{logo:'javascript:alert(1)',banner:img,banner_text_free:false,hero_color:'red;bad',hero_size:999,instagram:'https://evil.example/',catalog_title:'<script>alert(1)</script>'});
 assert.match(html,/class="hero-banner" src="assets\/portada-decorativa-tco.svg"/);assert.match(html,/data-qa-brand-source=/);assert.match(html,/--hero-text-color:#211912;--hero-title-size:6vw/);
 assert.doesNotMatch(html,/https:\/\/evil.example/);assert.doesNotMatch(html,/<script>alert\(1\)<\/script>/);assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});
