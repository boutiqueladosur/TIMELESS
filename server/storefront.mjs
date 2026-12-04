import {readFile} from 'node:fs/promises';
import {createLiveHome as portable} from './storefront-portable.mjs';
export {renderCurrentHome} from './storefront-portable.mjs';
export async function createLiveHome(options={}){
 const template=options.template??await readFile(new URL('../index.html',import.meta.url),'utf8');
 return portable({...options,template});
}
export async function handleHome(request){
 const result=await createLiveHome();
 return new Response(result.body,{status:result.status,headers:result.headers});
}
