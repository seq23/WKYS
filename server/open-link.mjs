// One-press "Open your Blueprint" link (founder walk, item 34). The Blueprint-ready email carries a random 256-bit token in
// the URL FRAGMENT (/client#open=<token>): a browser never sends a fragment to any server, so mail scanners, proxies, our
// own logs and the Referer header never see it, and the page strips it the moment it loads. Only the SHA-256 of the token is
// stored (spry_open_links). A press inside 24 hours and the first one only is exchanged, on the server, for a fresh short
// Supabase session of that buyer; only the access token goes back to the browser (no refresh token, no provider body).
// An expired, used or failed link returns the buyer's address so the sign-in page can be filled in, never a session.
import {rpc,remote} from './funnel.mjs';
export const OPEN_LINK_HOURS=24;
export const TOKEN_RE=/^[A-Za-z0-9_-]{43}$/;
const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export const newToken=()=>b64url(crypto.getRandomValues(new Uint8Array(32)));
export async function tokenHash(token){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))].map(b=>b.toString(16).padStart(2,'0')).join('');}
// Returns the token to put in the email, or null when it cannot be stored (the email then falls back to the plain sign-in page).
export async function mintOpenLink(call,contactId){
 try{const token=newToken();const ok=await rpc(call,'spry_open_link_mint',{p_hash:await tokenHash(token),p_contact:contactId,p_hours:OPEN_LINK_HOURS});return ok===true?token:null;}catch{return null;}
}
export const openLinkURL=(origin,token)=>origin+'/client#open='+token;
const emailOnly=v=>typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)?v.trim().toLowerCase():null;
// -> {state:'ok',access_token,expires_in} | {state:'expired'|'used'|'unknown'|'error',email?}. Never throws, never logs.
export async function redeemOpenLink(env,call,token,{fetcher=remote,acceptable=()=>true}={}){
 if(typeof token!=='string'||!TOKEN_RE.test(token))return {state:'unknown'};
 let r;try{r=await rpc(call,'spry_open_link_redeem',{p_hash:await tokenHash(token)});}catch{return {state:'error'};}
 const email=emailOnly(r?.email);
 if(r?.state!=='ok'){return ['expired','used'].includes(r?.state)&&email&&acceptable(email)?{state:r.state,email}:{state:r?.state==='expired'||r?.state==='used'?r.state:'unknown'};}
 const fail=email&&acceptable(email)?{state:'error',email}:{state:'error'};
 if(!email||!acceptable(email))return fail;
 try{
  const base=env.SPRY_SUPABASE_URL.replace(/\/$/,'');const service=env.SPRY_FUNNEL_SERVICE_KEY;const pub=env.SPRY_SUPABASE_PUBLISHABLE_KEY;
  if(!service||!pub)return fail;
  const g=await fetcher(base+'/auth/v1/admin/generate_link',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({type:'magiclink',email})});
  const hashed=g?.hashed_token||g?.properties?.hashed_token;
  if(typeof hashed!=='string'||!hashed)return fail;
  const type=typeof g?.verification_type==='string'&&g.verification_type?g.verification_type:'magiclink';
  const s=await fetcher(base+'/auth/v1/verify',{method:'POST',headers:{apikey:pub,'Content-Type':'application/json'},body:JSON.stringify({type,token_hash:hashed})});
  if(typeof s?.access_token!=='string'||!s.access_token)return fail;
  return {state:'ok',access_token:s.access_token,expires_in:Number.isFinite(s.expires_in)?s.expires_in:3600};
 }catch{return fail;}
}
