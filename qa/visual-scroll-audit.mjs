/** Real Chromium scroll smoke test; run in GitHub Actions. */
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'time-cdp-'));
fs.mkdirSync('visual-scroll-artifacts',{recursive:true});
const port=19315;
const chrome=spawn(process.env.CHROME_BIN||'/usr/bin/google-chrome',
 ['--headless=new','--no-sandbox','--disable-dev-shm-usage','--window-size=1400,900',
 '--force-device-scale-factor=1','--remote-debugging-port='+port,'--user-data-dir='+dir,'about:blank'],{stdio:'ignore'});
let ws,nextId=0;
const pending=new Map();
const command=(method,params={})=>new Promise((resolve,reject)=>{
 const id=++nextId;
 const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method))},15000);
 pending.set(id,{resolve,reject,timer});
 ws.send(JSON.stringify({id,method,params}));
});
const evaluate=async expression=>{
 const reply=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(reply.error||reply.result?.exceptionDetails)throw Error('Browser exception: '+JSON.stringify(reply));
 return reply.result?.result?.value;
};
async function eventually(fn,timeout=40000){
 const start=Date.now();
 while(Date.now()-start<timeout){
  try{const value=await fn();if(value)return value}catch{}
  await sleep(350);
 }
 throw Error('Browser page or images did not become ready');
}
const screenshot=async name=>{
 const data=(await command('Page.captureScreenshot',{format:'png',fromSurface:true})).result.data;
 fs.writeFileSync('visual-scroll-artifacts/'+name+'.png',Buffer.from(data,'base64'));
};
try{
 const endpoint=await eventually(async()=>{
  const result=await fetch('http://127.0.0.1:'+port+'/json/list');
  return (await result.json()).find(item=>item.type==='page')?.webSocketDebuggerUrl;
 },15000);
 ws=new WebSocket(endpoint);
 await new Promise((resolve,reject)=>{
  ws.addEventListener('open',resolve,{once:true});
  ws.addEventListener('error',reject,{once:true});
 });
 ws.addEventListener('message',event=>{
  const message=JSON.parse(event.data);
  const task=pending.get(message.id);
  if(task){clearTimeout(task.timer);pending.delete(message.id);task.resolve(message)}
 });
 await command('Page.enable');
 await command('Runtime.enable');
 if(process.env.BLOCK_CATALOG_API==='1'){
   await command('Network.enable');
   // An unavailable catalog must not display outdated product photos.
   await command('Network.setBlockedURLs',{urls:['*supabase.co/rest/v1/*']});
 }
 await command('Page.navigate',{url:'https://www.timelesstco.cl/'});
 if(process.env.BLOCK_CATALOG_API==='1'){
   const blocked=await eventually(async()=>{
     const state=await evaluate("(()=>{const g=document.getElementById('grid');if(!g||g.getAttribute('aria-busy')!=='false')return null;return{photos:g.querySelectorAll('img.main-img,.thumb img').length,slots:g.querySelectorAll('.photo-placeholder').length,requests:performance.getEntriesByType('resource').filter(x=>x.name.includes('/product-images/')).length}})()");
     return state&&state.slots>0?state:null;
   });
   if(blocked.photos||blocked.requests)throw Error('Old product images loaded before live verification: '+JSON.stringify(blocked));
   await screenshot('api-blocked');
   console.log(JSON.stringify(blocked));
   fs.writeFileSync('visual-scroll-artifacts/blocked-report.json',JSON.stringify(blocked,null,2));
 }else{
 // Reach each card before requiring its lazy gallery to be mounted.
 await eventually(async()=>evaluate("document.getElementById('grid')?.getAttribute('aria-busy')==='false'"));
 const total=await evaluate("document.querySelectorAll('#grid .card').length");
 if(!total)throw Error('No products found');
 for(let i=0;i<total;i++){
   await evaluate("document.querySelectorAll('#grid .card')["+i+"].scrollIntoView({block:'center',behavior:'instant'})");
   await eventually(()=>evaluate("(()=>{const c=document.querySelectorAll('#grid .card')["+i+"];const p=c?.querySelector('img.main-img');return !!(p?.complete&&p.naturalWidth>0&&c.dataset.galleryReady==='true')})()"));
 }
 await evaluate("window.scrollTo({top:0,behavior:'instant'})");
 const ready=await eventually(async()=>{
  const stats=await evaluate("(()=>{const img=[...document.querySelectorAll('#grid img.main-img')];return{count:img.length,loaded:img.filter(x=>x.complete&&x.naturalWidth>0).length}})()");
  return stats?.count===total&&stats.loaded===total?stats:null;
 });
 await evaluate("(()=>{window.__photoAudit={src:0,removed:0};new MutationObserver(ms=>{for(const m of ms){if(m.type==='attributes'&&m.target.matches?.('img.main-img'))window.__photoAudit.src++;if(m.type==='childList')for(const n of m.removedNodes)if(n.matches?.('img.main-img'))window.__photoAudit.removed++}}).observe(document.getElementById('grid'),{subtree:true,childList:true,attributes:true,attributeFilter:['src']})})()");
 const chromeUI=await eventually(async()=>{
  const state=await evaluate("(()=>{const logo=document.querySelector('.header .brand-symbol'),fab=document.getElementById('whatsapp-fab');if(!logo||!fab)return null;return{logoLoaded:logo.complete&&logo.naturalWidth>0,logoUrl:logo.currentSrc,headerBackground:getComputedStyle(document.querySelector('.header')).backgroundColor,fabPosition:getComputedStyle(fab).position,fabVisible:getComputedStyle(fab).display!=='none'}})()");
  return state?.logoLoaded&&state.fabVisible?state:null;
 });
 if(!chromeUI.logoUrl.includes('logo-timeless-mariposa-estable.webp'))throw Error('Legacy SVG is still used for visible logo');
 if(chromeUI.fabPosition!=='fixed')throw Error('WhatsApp must remain fixed during scroll');
 const fabState=async()=>evaluate("(()=>{const f=document.getElementById('whatsapp-fab');const b=f.getBoundingClientRect();const c=getComputedStyle(f);const x=Math.round(b.left+b.width/2),y=Math.round(b.top+b.height/2);return{top:b.top,left:b.left,width:b.width,height:b.height,position:c.position,opacity:c.opacity,visibility:c.visibility,display:c.display,transform:c.transform,willChange:c.willChange,shadow:c.boxShadow,hit:f.contains(document.elementFromPoint(x,y))}})()");
 const initialFab=await fabState();
 const checkFab=(state,step)=>{
   if(state.display!=='grid'||state.position!=='fixed'||state.opacity!=='1'||state.visibility!=='visible'||state.transform!=='none'||state.willChange!=='auto'||state.shadow!=='none'||!state.hit)
     throw Error('Floating WhatsApp invisible or compositor CSS unstable at step '+step+': '+JSON.stringify(state));
   if(Math.abs(state.top-initialFab.top)>.75||Math.abs(state.left-initialFab.left)>.75)
     throw Error('Floating WhatsApp moved during scroll at step '+step+': '+JSON.stringify(state));
 };
 checkFab(initialFab,'initial');
 await screenshot('01-initial');
 const scroll=[];
 for(let i=0;i<=12;i++){
  scroll.push(await evaluate("(()=>{const m=Math.max(0,document.documentElement.scrollHeight-innerHeight);window.scrollTo(0,Math.round(m*"+i+"/12));return{step:"+i+",scrollY,max:m}})()"));
  await sleep(220);
  scroll[i].fab=await fabState();
  checkFab(scroll[i].fab,i);
  if(i===6||i===10)await screenshot('scroll-'+i);
 }
 await evaluate("window.scrollTo(0,0)");
 await sleep(400);
 await screenshot('99-return');
 const final=await evaluate("(()=>({audit:window.__photoAudit,count:document.querySelectorAll('#grid img.main-img').length,loaded:[...document.querySelectorAll('#grid img.main-img')].filter(x=>x.complete&&x.naturalWidth).length}))()");
 const report={apiBlocked:process.env.BLOCK_CATALOG_API==='1',ready,chromeUI,initialFab,scroll,final};
 console.log(JSON.stringify(report,null,2));
 fs.writeFileSync('visual-scroll-artifacts/report.json',JSON.stringify(report,null,2));
 if(final.count!==total||final.loaded!==total||final.audit.src!==0||final.audit.removed!==0)throw Error('Catalog reloaded photo nodes during scroll');
 }
}finally{
 ws?.close();
 chrome.kill();
 // Chrome may still be flushing its profile after SIGTERM; do not report a
 // false product-image failure because a temporary test folder is still busy.
 try{fs.rmSync(dir,{force:true,recursive:true,maxRetries:12,retryDelay:250})}
 catch(error){console.warn('Temporary Chrome profile cleanup:',error.code)}
}
