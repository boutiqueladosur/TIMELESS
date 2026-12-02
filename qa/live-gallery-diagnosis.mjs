import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';

const origin='https://www.timelesstco.cl/';
const dir='live-gallery-diagnostics';
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
const report=[];
const hash=buffer=>createHash('sha256').update(buffer).digest('hex');
try{
 for(const mode of ['desktop','mobile']){
  const context=await browser.newContext(mode==='mobile'?{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}:{viewport:{width:1400,height:900},deviceScaleFactor:1});
  const page=await context.newPage();
  const errors=[],requests=[],responses=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().includes('/product-images/'))requests.push({url:r.url(),at:Date.now()})});
  page.on('response',r=>{if(r.url().includes('/rest/v1/products')||r.url().includes('/product-images/'))responses.push({url:r.url(),status:r.status(),at:Date.now()})});
  await page.addInitScript(()=>{
   const audit=window.__galleryAudit={events:[],firstSeen:{},removed:0,srcChanges:0};
   const collect=(node,kind)=>{
    if(node.nodeType!==1)return;
    const imgs=[...(node.matches?.('#grid img.main-img,#grid .thumb img')?[node]:[]),...(node.querySelectorAll?.('#grid img.main-img,#grid .thumb img')||[])];
    for(const img of imgs){
     if(kind==='removed')audit.removed++;
     audit.events.push({kind,t:Math.round(performance.now()),src:img.getAttribute('src'),id:img.closest('.card')?.dataset.productId||null});
    }
   };
   new MutationObserver(ms=>{
    for(const m of ms){
     if(m.type==='attributes'&&m.target.matches('#grid img.main-img,#grid .thumb img')){
      audit.srcChanges++;collect(m.target,'src');
     }
     if(m.type==='childList'){
      for(const n of m.addedNodes)collect(n,'added');
      for(const n of m.removedNodes){
       if(n.nodeType===1&&n.matches('img.main-img,.thumb img')){audit.removed++;audit.events.push({kind:'removed',t:Math.round(performance.now()),src:n.getAttribute('src')})}
       else if(m.target.closest?.('#grid'))for(const img of n.querySelectorAll?.('img.main-img,.thumb img')||[]){audit.removed++;audit.events.push({kind:'removed',t:Math.round(performance.now()),src:img.getAttribute('src')})}
      }
     }
    }
   }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['src']});
   document.addEventListener('load',e=>{
    const img=e.target;if(img.matches?.('#grid img.main-img,#grid .thumb img'))audit.events.push({kind:'load',t:Math.round(performance.now()),src:img.currentSrc});
   },true);
  });
  for(const reload of [false,true]){
   requests.length=0;responses.length=0;errors.length=0;
   if(reload)await page.reload({waitUntil:'domcontentloaded'});
   else await page.goto(origin,{waitUntil:'domcontentloaded'});
   await page.locator('#grid').scrollIntoViewIfNeeded();
   await page.screenshot({path:dir+'/'+mode+'-'+Number(reload)+'-initial.png'});
   await page.waitForFunction(()=>{
    const g=document.getElementById('grid');
    const cards=[...g?.querySelectorAll('.card[data-product-id]')||[]];
    return g?.getAttribute('aria-busy')==='false'&&cards.length>0&&cards.every(c=>c.dataset.galleryReady==='true');
   },null,{timeout:30000});
   const before=await page.evaluate(()=>{
    const nodes=[...document.querySelectorAll('#grid img.main-img,#grid .thumb img')];
    window.__stableGalleryNodes=nodes;
    return {cards:document.querySelectorAll('#grid .card').length,images:nodes.length,loaded:nodes.filter(x=>x.complete&&x.naturalWidth>0).length,audit:structuredClone(window.__galleryAudit),resources:performance.getEntriesByType('resource').filter(x=>x.name.includes('/product-images/')).map(x=>({url:x.name,start:x.startTime,duration:x.duration,transfer:x.transferSize})),scripts:[...document.scripts].map(s=>s.src).filter(Boolean),css:[...document.querySelectorAll('link[rel=stylesheet]')].map(x=>x.href)};
   });
   const first=page.locator('#grid .card').first();
   await first.scrollIntoViewIfNeeded();
   await page.waitForTimeout(300);
   const shot1=await first.locator('.media').screenshot({path:dir+'/'+mode+'-'+Number(reload)+'-before.png'});
   const scroll=[];
   for(let i=0;i<=24;i++){
    await page.evaluate(i=>window.scrollTo(0,Math.round((document.documentElement.scrollHeight-innerHeight)*i/24)),i);
    await page.waitForTimeout(80);
    scroll.push(await page.evaluate(()=>{
     const nodes=window.__stableGalleryNodes;
     return {y:scrollY,disconnected:nodes.filter(x=>!x.isConnected).length,unloaded:nodes.filter(x=>!x.complete||!x.naturalWidth).length,hidden:nodes.filter(x=>getComputedStyle(x).visibility==='hidden'||getComputedStyle(x).opacity==='0').length,srcChanges:window.__galleryAudit.srcChanges,removed:window.__galleryAudit.removed};
    }));
   }
   await first.scrollIntoViewIfNeeded();
   await page.waitForTimeout(300);
   const shot2=await first.locator('.media').screenshot({path:dir+'/'+mode+'-'+Number(reload)+'-after.png'});
   const after=await page.evaluate(()=>({audit:window.__galleryAudit,connected:window.__stableGalleryNodes.every(x=>x.isConnected),main: [...document.querySelectorAll('#grid .main-img')].map(x=>({src:x.currentSrc,width:x.naturalWidth,height:x.naturalHeight}))}));
   report.push({mode,reload,before,after,scroll,requests:[...requests],responses:[...responses],errors:[...errors],sameScreenshot:hash(shot1)===hash(shot2)});
   await fs.writeFile(dir+'/report.json',JSON.stringify(report,null,2));
   console.log(JSON.stringify({mode,reload,cards:before.cards,images:before.images,loaded:before.loaded,firstPaintEvents:before.audit.events.length,resources:before.resources.length,sourceChangesDuringScroll:after.audit.srcChanges-before.audit.srcChanges,removalsDuringScroll:after.audit.removed-before.audit.removed,stableNodes:after.connected,sameScreenshot:hash(shot1)===hash(shot2),maxUnloaded:Math.max(...scroll.map(s=>s.unloaded)),maxHidden:Math.max(...scroll.map(s=>s.hidden)),errors}));
  }
  await context.close();
 }
}finally{await browser.close();await fs.writeFile(dir+'/report.json',JSON.stringify(report,null,2))}
if(report.some(x=>!x.after.connected||x.after.audit.srcChanges!==x.before.audit.srcChanges||x.after.audit.removed!==x.before.audit.removed||x.scroll.some(s=>s.unloaded||s.hidden)||x.errors.length))throw Error('Live gallery changed or lost image nodes during scroll; inspect diagnostic artifact');
