// PD146 per-order data key. Each order's key is AES-256-GCM, generated here and stored only wrapped (AES-256-GCM under
// WKYS_ORDER_KEY_SECRET, which lives in the app's secrets, never in the database) through public.spry_order_key
// (supabase/deletion-routine-v7.sql). The deletion log row for an order destroys its key in the deleting transaction,
// so anything sealed under it can no longer be opened. Every failure refuses: no secret, no key, a destroyed key or a
// changed byte never falls back to plain text.
import {rpc} from './funnel.mjs';
// Its own error type: these codes never reach a Blueprint job's admission (they guard storage, not writing).
export class OrderKeyError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}

const b64u={enc:b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),
 dec:s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))};
const SEALED=/^v1\.[A-Za-z0-9_-]{40,}$/;

async function masterKey(env){
 const secret=env?.WKYS_ORDER_KEY_SECRET;
 if(typeof secret!=='string'||secret.length<32)throw new OrderKeyError(503,'ORDER_KEY_SECRET_MISSING');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret));
 return crypto.subtle.importKey('raw',digest,{name:'AES-GCM'},false,['encrypt','decrypt']);
}
async function gcm(key,bytes){const iv=crypto.getRandomValues(new Uint8Array(12));const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes));const out=new Uint8Array(12+ct.length);out.set(iv);out.set(ct,12);return 'v1.'+b64u.enc(out);}
async function ungcm(key,sealed){
 if(typeof sealed!=='string'||!SEALED.test(sealed))throw new OrderKeyError(422,'SEALED_FORMAT');
 const raw=b64u.dec(sealed.slice(3));
 try{return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:raw.slice(0,12)},key,raw.slice(12)));}
 catch{throw new OrderKeyError(422,'SEALED_UNREADABLE');}
}

// The order's data key. create:true makes one when none exists (a racing writer's stored key wins).
export async function orderKey(call,env,client,{create=false}={}){
 const master=await masterKey(env);
 let offer=null;
 if(create){const fresh=crypto.getRandomValues(new Uint8Array(32));offer=await gcm(master,fresh);}
 const x=await rpc(call,'spry_order_key',{p_client:client,p_wrapped:offer});
 if(x?.state==='destroyed')throw new OrderKeyError(410,'ORDER_KEY_DESTROYED');
 if(x?.state==='none')throw new OrderKeyError(404,'ORDER_KEY_NONE');
 if(x?.state!=='key'||typeof x.wrapped_key!=='string')throw new OrderKeyError(502,'ORDER_KEY_RECEIPT');
 const raw=await ungcm(master,x.wrapped_key);
 if(raw.length!==32)throw new OrderKeyError(422,'ORDER_KEY_LENGTH');
 return crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);
}
export async function sealForOrder(call,env,client,bytes){return gcm(await orderKey(call,env,client,{create:true}),bytes);}
export async function openForOrder(call,env,client,sealed){return ungcm(await orderKey(call,env,client),sealed);}
