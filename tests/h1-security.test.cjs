'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const core=require('../admin-core.js');
const src=fs.readFileSync('security-admin.js','utf8');
const KEY='timeless_admin_last_activity', LIMIT=30*60*1000;
async function fixture({authenticated=true,signOutError=false}={}){
 let now=10000000, seq=0, signouts=0, reloads=0, active=authenticated;
 const storage=new Map(), timers=new Map(), events=new Map(), authEvents=[];
 const nodes=new Map();
 function node(id){if(!nodes.has(id)){const classes=new Set();nodes.set(id,{classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),toggle:(x,v)=>v?classes.add(x):classes.delete(x),contains:x=>classes.has(x)},textContent:'',addEventListener(){},focus(){}})}return nodes.get(id)}
 const auth={getSession:async()=>({data:{session:active?{}:null}}),getUser:async()=>({data:{user:{app_metadata:{role:'admin'}}}}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal2'}})},signOut:async()=>{signouts++;if(signOutError)return {error:new Error('offline')};active=false;authEvents.forEach(fn=>fn('SIGNED_OUT'));return {error:null}},onAuthStateChange:fn=>authEvents.push(fn)};
 const window={TimelessCore:{...core,getSupabaseClient:()=>({auth})},addEventListener:(name,fn)=>events.set(name,fn)};
 const context={window,document:{readyState:'complete',getElementById:node,addEventListener(){}},Date:{now:()=>now},console:{warn(){},error(){}},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},location:{reload:()=>reloads++},setTimeout:(fn,ms)=>{const id=++seq;timers.set(id,{fn,ms});return id},clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(src,context);
 const settle=async()=>{for(let i=0;i<15;i++)await Promise.resolve()};
 await settle();
 return {window,storage,timers,events,node,settle,get now(){return now},advance:ms=>now+=ms,signouts:()=>signouts,reloads:()=>reloads};
}
test('idle: anonymous page does not create or refresh activity',async()=>{const f=await fixture({authenticated:false});assert.equal(f.storage.has(KEY),false);f.events.get('pointerdown')();assert.equal(f.storage.has(KEY),false);assert.equal(f.timers.size,0)});
test('idle: stale timer checks newer activity from another tab',async()=>{const f=await fixture();const timer=[...f.timers.values()][0];assert.equal(timer.ms,LIMIT);f.advance(LIMIT-1000);f.storage.set(KEY,String(f.now));f.advance(1000);timer.fn();await f.settle();assert.equal(f.signouts(),0);assert.equal([...f.timers.values()].at(-1).ms,LIMIT-1000)});
test('idle: storage event reschedules, true expiry signs out and hides private view',async()=>{const f=await fixture();f.advance(1000);f.storage.set(KEY,String(f.now));f.events.get('storage')({key:KEY});assert.equal([...f.timers.values()].at(-1).ms,LIMIT);f.advance(LIMIT);[...f.timers.values()].at(-1).fn();await f.settle();assert.equal(f.signouts(),1);assert.equal(f.reloads(),1);assert.equal(f.window.TIMELESS_MFA_READY,false);assert.equal(f.node('app-view').classList.contains('hidden'),true)});
test('idle: failed signout leaves private UI locked and does not reload',async()=>{const f=await fixture({signOutError:true});f.advance(LIMIT);[...f.timers.values()].at(-1).fn();await f.settle();assert.equal(f.window.TIMELESS_IDLE_EXPIRED,true);assert.equal(f.node('app-view').classList.contains('hidden'),true);assert.equal(f.reloads(),0)});
test('H1: retired bulk cleanup removed; normal photo removal and shared lock retained',()=>{const html=fs.readFileSync('admin.html','utf8'),catalog=fs.readFileSync('admin-catalog.js','utf8'),cms=fs.readFileSync('site-content.js','utf8');assert.doesNotMatch(html+catalog,/clean-unused|28b6ea1f-8f66-4bbd-9a1b-fa47dda5ad6a/);assert.match(catalog,/async function deleteImage/);assert.match(catalog,/core\.locks\.run\(name,fn\)/);assert.match(cms,/TimelessCore\.locks\.run/);assert.match(catalog,/await requireMfa\(\);const \{error\}=await db\.from\('inventory_movements'\)/)});
