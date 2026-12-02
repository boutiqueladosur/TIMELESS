/** Compare static client rendering and SSR on the same local origin with live PUBLIC photos. */
import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {createStagingServer,listenLocal} from '../server/local-staging.mjs';
const dir='staging-visual-report';
await mkdir(dir,{recursive:true});
const server=createStagingServer(),url=await listenLocal(server,0);
const browser=await chromium.launch({headless:true});
const report=[];
try{
 for(const profile of ['desktop','mobile']){
  const context=await browser.newContext(profile==='mobile'?{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}:{viewport:{width:1440,height:900},deviceScaleFactor:1});
  await context.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());
   if(!['GET','HEAD','OPTIONS'].includes(req.method()))return route.abort();
   if(u.hostname.endsWith('.supabase.co')&&!/^\/rest\/v1\/(products|store_settings|site_content)$/.test(u.pathname)&&!u.pathname.startsWith('/storage/v1/object/public/product-images/'))return route.abort();
   return route.continue();
  });
  const page=await context.newPage();
  let errors=[],downloads=[],pending=[],productRequests=0;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().includes('/rest/v1/products?'))productRequests++});
  page.on('response',res=>{
   if(!res.url().includes('/product-images/'))return;
   const headers=res.headers(),length=Number(headers['content-length'])||null;
   const record={url:res.url(),status:res.status(),contentLength:length,bodyBytes:null,fromServiceWorker:res.fromServiceWorker()};
   downloads.push(record);
   pending.push(res.body().then(b=>{record.bodyBytes=b.length}).catch(()=>{}));
  });
  await page.addInitScript(()=>{
   const audit=window.__stagingAudit={firstAdded:null,added:0,removed:0,srcChanges:0};
   new MutationObserver(ms=>{
    for(const m of ms){
     if(m.type==='attributes'&&m.target.matches('#grid .main-img'))audit.srcChanges++;
     if(m.type==='childList'){
      for(const n of m.addedNodes)if(n.nodeType===1){
       const count=(n.matches?.('#grid .main-img')?1:0)+(n.querySelectorAll?.('#grid .main-img').length||0);
       if(count){audit.added+=count;audit.firstAdded??=performance.now()}
      }
      for(const n of m.removedNodes)if(n.nodeType===1&&m.target.closest?.('#grid'))audit.removed+=(n.matches?.('.main-img')?1:0)+(n.querySelectorAll?.('.main-img').length||0);
     }
    }
   }).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
  });
  for(const mode of ['static','ssr','ssr-reload']){
   errors=[];downloads=[];pending=[];productRequests=0;
   const response=mode==='ssr-reload'?await page.reload({waitUntil:'domcontentloaded'}):await page.goto(url+(mode==='static'?'?mode=static':''),{waitUntil:'domcontentloaded'});
   let ready=true;
   try{await page.waitForFunction(()=>{
    const g=document.getElementById('grid'),cards=[...g?.querySelectorAll('.card[data-product-id]')||[]];
    return g?.getAttribute('aria-busy')==='false'&&cards.length>0&&cards.every(c=>c.dataset.galleryReady==='true')&&[...g.querySelectorAll('img')].every(img=>img.complete&&img.naturalWidth>0);
   },null,{timeout:40000})}catch{ready=false}
   const initial=await page.evaluate(async()=>{
    const images=[...document.querySelectorAll('#grid .main-img,#grid .thumb img')];
    window.__stagingNodes=images;
    const decodeResults=await Promise.all(images.map(async img=>{const t=performance.now();let ok=true;try{await img.decode()}catch{ok=false}return {url:img.currentSrc,width:img.naturalWidth,height:img.naturalHeight,decodeAfterLoadMs:performance.now()-t,ok}}));
    const nav=performance.getEntriesByType('navigation')[0];
    return {cards:document.querySelectorAll('#grid .card').length,images:images.length,loaded:images.filter(i=>i.complete&&i.naturalWidth>0).length,elapsedMs:performance.now(),ttfbMs:nav?.responseStart,domContentLoadedMs:nav?.domContentLoadedEventEnd,firstContentfulPaintMs:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,audit:{...window.__stagingAudit},decodeResults,resources:performance.getEntriesByType('resource').filter(x=>x.name.includes('/product-images/')).map(x=>({url:x.name,durationMs:x.duration,transferSize:x.transferSize,encodedBodySize:x.encodedBodySize}))};
   });
   await page.locator('#grid').scrollIntoViewIfNeeded();
   await page.screenshot({path:dir+'/'+profile+'-'+mode+'-initial.png'});
   for(let i=0;i<=16;i++){await page.evaluate(i=>scrollTo(0,Math.round((document.documentElement.scrollHeight-innerHeight)*i/16)),i);await page.waitForTimeout(65)}
   const end=await page.evaluate(()=>({connected:window.__stagingNodes.every(n=>n.isConnected),visibleMainImages:[...document.querySelectorAll('#grid .main-img')].every(n=>n.complete&&n.naturalWidth>0&&getComputedStyle(n).visibility!=='hidden'),audit:window.__stagingAudit}));
   await page.locator('#grid').scrollIntoViewIfNeeded();
   await page.screenshot({path:dir+'/'+profile+'-'+mode+'-after.png'});
   await Promise.allSettled(pending);
   const records=downloads.map(x=>({...x,measuredBytes:x.bodyBytes??x.contentLength}));
   const unique=new Map(records.map(x=>[x.url,x]));
   const measured=[...unique.values()].filter(x=>x.measuredBytes!==null);
   const summary={profile,mode,httpStatus:response?.status(),ready,cards:initial.cards,images:initial.images,loaded:initial.loaded,productRequests,ttfbMs:Math.round(initial.ttfbMs||0),readyMs:Math.round(initial.elapsedMs),uniquePhotoResources:unique.size,measuredFiles:measured.length,uniquePhotoBytes:measured.reduce((n,x)=>n+x.measuredBytes,0),largestPhotos:measured.sort((a,b)=>b.measuredBytes-a.measuredBytes).slice(0,5).map(x=>({file:x.url.split('/').pop(),bytes:x.measuredBytes})),sourceChangesDuringScroll:end.audit.srcChanges-initial.audit.srcChanges,removalsDuringScroll:end.audit.removed-initial.audit.removed,stableNodes:end.connected,errors:[...errors]};
   report.push({summary,initial,end,downloads:records});
   console.log('STAGING_METRICS '+JSON.stringify(summary));
   await writeFile(dir+'/report.json',JSON.stringify(report,null,2));
  }
  await context.close();
 }
}finally{await browser.close();await new Promise(ok=>server.close(ok));await writeFile(dir+'/report.json',JSON.stringify(report,null,2))}
if(report.some(({summary:s,initial,end})=>s.httpStatus!==200||!s.ready||!s.cards||s.loaded!==s.images||!s.stableNodes||!end.visibleMainImages||s.sourceChangesDuringScroll!==0||s.removalsDuringScroll!==0||s.errors.length||(!s.mode.startsWith('static')&&s.productRequests!==0)))throw Error('Live staging regression: review report.json');
