(()=>{'use strict';
const c=window.TIMELESS_CONFIG;
if(!c||c.environment!=='staging'||!window.supabase?.createClient)return;
const client=window.supabase.createClient(c.supabaseUrl,c.supabaseKey,{auth:{storage:window.sessionStorage,storageKey:'timeless-staging-auth',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
async function requireVerifiedAdminSession(){
 try{
 const {data,error}=await client.auth.getUser();
 if(error||data?.user?.app_metadata?.role!=='admin')return {ok:false};
 if(typeof client.auth.mfa?.getAuthenticatorAssuranceLevel!=='function')return {ok:false};
 const {data:aal,error:ae}=await client.auth.mfa.getAuthenticatorAssuranceLevel();
 return {ok:!ae&&aal?.currentLevel==='aal2'};
 }catch{return {ok:false}}
}
Object.defineProperty(window,'TIMELESS_ADMIN_CLIENT',{value:Object.freeze({getClient:()=>client,requireVerifiedAdminSession}),writable:false,configurable:false});
})();
