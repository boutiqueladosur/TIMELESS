import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveHome} from '../server/storefront-portable.mjs';
const template='<body><div id="grid" class="grid" aria-live="polite" aria-busy="true"></div></section></body>';
for(const [label,fetcher,expected] of [
 ['HTTP failure',async()=>new Response('',{status:403}),'read-upstream-http-403'],
 ['JSON failure',async()=>new Response('invalid'),'read-upstream-json'],
 ['timeout',async()=>{throw new DOMException('timeout','TimeoutError')},'read-timeout'],
 ['invalid invocation',async()=>{throw new TypeError('Illegal invocation')},'read-illegal-invocation'],
 ['invalid rows',async()=>Response.json({invalid:true}),'render-type-error']
]){
 test('safe fallback diagnostic: '+label,async()=>{
  const result=await createLiveHome({template,fetcher});
  assert.equal(result.status,503);assert.equal(result.body,template);
  assert.equal(result.headers['X-Timeless-Diagnostic'],expected);
 });
}
