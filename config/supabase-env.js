(()=>{'use strict';
if(typeof window==='undefined')return;
if(['timelesstco.cl','www.timelesstco.cl','boutiqueladosur.github.io'].includes(window.location.hostname.toLowerCase()))throw Error('Configuración de pruebas prohibida en producción.');
const c=Object.freeze({environment:'staging',supabaseUrl:'https://yunpjavuwakcjhixrvmv.supabase.co',supabaseKey:"sb_publishable_zu2SXvYiLCd3VOAgnaUh_Q_zCo-hPkr",storageBucket:'product-images',whatsappMode:'simulation',indexable:false});
if(!c.supabaseKey.startsWith('sb_publishable_'))throw Error('Clave publicable inválida');
Object.defineProperty(window,'TIMELESS_CONFIG',{value:c,writable:false,configurable:false});
})();
