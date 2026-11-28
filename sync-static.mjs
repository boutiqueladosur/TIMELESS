/**
 * Sync the static storefront's editable TEXT with the current Supabase CMS.
 * Usage: node sync-static.mjs           (writes index.html)
 *        node sync-static.mjs --check   (exits 1 if out of sync)
 *
 * This intentionally does not embed base64 logos or product images in HTML.
 * Image/catalog changes remain managed by their own catalogue data pipeline.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.dirname(fileURLToPath(import.meta.url));
const htmlPath=path.join(root,'index.html');
const base=process.env.SUPABASE_URL||'https://nfphzvcwxyfkbucwwlcx.supabase.co';
const key=process.env.SUPABASE_PUBLISHABLE_KEY||'sb_publishable_DzvTmxOxVWY4LaKNqx2-xA_4RVK2TtS';
const checkOnly=process.argv.includes('--check');
const esc=value=>String(value).replace(/[&<>"']/g,ch=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[ch]);

// Replace only plain text inside elements known to be editable in site-content.js.
function setNth(html,scopeStart,scopeEnd,pattern,index,value,key){
  if(typeof value!=='string')return html;
  if(value.length>3000)throw Error('Content too long: '+key);
  const start=html.indexOf(scopeStart);
  if(start<0)throw Error('Cannot locate section: '+key);
  const end=html.indexOf(scopeEnd,start+scopeStart.length);
  if(end<0)throw Error('Cannot locate section end: '+key);
  let count=0,found=false;
  let section=html.slice(start,end);
  section=section.replace(pattern,(full,open,old,close)=>{
    if(count++!==index)return full;
    found=true;
    return open+esc(value)+close;
  });
  if(!found)throw Error('Cannot locate editable text: '+key);
  return html.slice(0,start)+section+html.slice(end);
}
async function main(){
  const url=new URL('/rest/v1/site_content',base);
  url.searchParams.set('select','content,updated_at');
  url.searchParams.set('id','eq.1');
  const response=await fetch(url,{headers:{apikey:key,Accept:'application/json'}});
  if(!response.ok)throw Error('Unable to read public site content: HTTP '+response.status);
  const rows=await response.json();
  const row=rows?.[0];
  if(!row?.content||!row.updated_at)throw Error('No public site content found');
  const c=row.content;
  let html=fs.readFileSync(htmlPath,'utf8');
  const original=html;
  const set=(start,end,re,index,key)=>{
    html=setNth(html,start,end,re,index,c[key],key);
  };
  const plain=(tag)=>new RegExp('(<'+tag+'(?:\\s[^>]*)?>)([^<]*)(<\\/'+tag+'>)','g');
  const spanClass=name=>new RegExp('(<span class="'+name+'">)([^<]*)(<\\/span>)','g');

  set('<body>','<header class="header">',
    /(<div class="announcement">)([^<]*)(<\/div>)/g,0,'announcement');
  set('<div class="nav-links">','</div>',/(<a\b[^>]*>)([^<]*)(<\/a>)/g,0,'nav_collection');
  set('<div class="nav-links">','</div>',/(<a\b[^>]*>)([^<]*)(<\/a>)/g,1,'nav_story');
  set('<div class="premium-copy">','</div>',spanClass('eyebrow'),0,'hero_label');
  set('<div class="premium-copy">','</div>',
    /(<p id="hero-commercial-slogan">)([^<]*)(<\/p>)/g,0,'hero_title');
  set('<div class="premium-copy">','</div>',
    /(<p id="hero-commercial-text">)([^<]*)(<\/p>)/g,0,'hero_text');

  for(let i=0;i<3;i++){
    const suffix=i===0?'':i===1?'_two':'_three';
    set('<div class="benefits-inner">','</section>',plain('strong'),i,'benefit'+suffix+'_title');
    set('<div class="benefits-inner">','</section>',plain('span'),i,'benefit'+suffix+'_text');
  }
  set('<div class="catalog-intro">','<div class="toolbar">',spanClass('eyebrow'),0,'catalog_label');
  set('<div class="catalog-intro">','<div class="toolbar">',
    /(<h2 id="catalog-title">)([^<]*)(<\/h2>)/g,0,'catalog_title');
  set('<div class="catalog-intro">','<div class="toolbar">',
    /(<p id="catalog-premium-subtitle">)([^<]*)(<\/p>)/g,0,'catalog_subtitle');
  set('<header class="guide-heading">','</section>',spanClass('eyebrow'),0,'guide_label');
  set('<header class="guide-heading">','</section>',
    /(<h2 id="guide-title">)([^<]*)(<\/h2>)/g,0,'guide_title');
  for(let i=0;i<3;i++){
    const suffix=i===0?'one':i===1?'two':'three';
    set('<div class="guide-grid">','</section>',plain('h3'),i,'guide_'+suffix+'_title');
    if(i<2)set('<div class="guide-grid">','</section>',plain('p'),i,'guide_'+suffix+'_text');
  }
  set('<div class="story-inner">','</section>',spanClass('story-subtitle'),0,'story_subtitle');
  set('<div class="story-inner">','</section>',spanClass('eyebrow'),0,'story_label');
  set('<div class="story-inner">','</section>',
    /(<h3 id="story-title">)([^<]*)(<\/h3>)/g,0,'story_title');
  set('<div class="story-inner">','</section>',plain('p'),0,'story_text');

  const timestamp=new Date(row.updated_at);
  if(Number.isNaN(timestamp.getTime()))throw Error('Invalid updated_at timestamp');
  const revision=timestamp.toISOString();
  const revisionPattern=/data-site-content-revision="[^"]*"/;
  if(!revisionPattern.test(html))throw Error('Missing HTML revision marker');
  html=html.replace(revisionPattern,'data-site-content-revision="'+revision+'"');

  if(checkOnly){
    if(html!==original){console.error('Static site text is out of sync with Supabase. Run node sync-static.mjs');process.exitCode=1;}
    else console.log('Static site text matches Supabase.');
    return;
  }
  if(html===original){console.log('Already synchronized.');return;}
  fs.writeFileSync(htmlPath+'.tmp',html,'utf8');
  fs.renameSync(htmlPath+'.tmp',htmlPath);
  console.log('Updated static HTML from Supabase site_content ('+revision+').');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
