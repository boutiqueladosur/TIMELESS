/** Node adapter: retain the existing local QA and server API. */
import {readFile} from 'node:fs/promises';
import {createLiveHome as createPortableHome} from './storefront-portable.mjs';
export {renderCurrentHome} from './storefront-portable.mjs';
export async function createLiveHome(options={}){
 const template=options.template??await readFile(new URL('../index.html',import.meta.url),'utf8');
 return createPortableHome({...options,template});
}
export async function handleHome(_request){
 const result=await createLiveHome();
 return new Response(result.body,{status:result.status,headers:result.headers});
}
