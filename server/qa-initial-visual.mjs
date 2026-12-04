import {readFile} from 'node:fs/promises';
import {prepareInitialVisuals as portable} from './qa-initial-visual-portable.mjs';
export {isStagingPhoto} from './qa-initial-visual-portable.mjs';
export function prepareInitialVisuals(html,options={}){
 return portable(html,{...options,readLocalLogo:()=>readFile(new URL('../assets/logo-timeless-mariposa-estable.webp',import.meta.url))});
}
