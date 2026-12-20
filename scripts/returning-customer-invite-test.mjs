// A paid or comped buyer who already has a sign-in still gets an email (her TEST100 order, 19 Dec 2026): Supabase
// refuses the invite for an existing account, so the welcome falls back to the regular sign-in link. Only an address
// with neither an invite nor an account is filed for review.
import assert from 'node:assert/strict';
import {invite} from '../functions/api/funnel/[[path]].js';

const env={SPRY_CLIENT_RETURN_URL:'https://wekeepyouspry.com/client',SPRY_FUNNEL_SERVICE_KEY:'svc',SPRY_SUPABASE_PUBLISHABLE_KEY:'pub',SPRY_SUPABASE_URL:'https://x.supabase.co'};
const contact={id:'c1',client_id:'k1',email:'owner@example.com',invite_status:'not_sent',stage:'paid'};
function run(outcome,who=contact,force=false){
 const patches=[],sent=[];
 const call=async(path,method,body)=>{
  if(path.startsWith('/rest/v1/spry_orders?'))return [{id:'o1',status:'comped'}];
  if(path.startsWith('/rest/v1/spry_clients?'))return [{id:'k1',service_tier:'assessment'}];
  if(path.startsWith('/rest/v1/spry_contacts?')&&method==='PATCH'){patches.push({...body,_where:decodeURIComponent(path)});return [{invite_updated_at:'2026-12-19T00:00:00Z'}];}
  throw Error('unexpected call '+method+' '+path);
 };
 const request=async(url,opts)=>{const kind=new URL(url).pathname;sent.push({kind,opts});if(!outcome[kind])throw Object.assign(Error('refused'),{status:422});return {};};
 return invite(env,call,who,force,request).then(status=>({status,patches,sent}));
}
{const r=await run({'/auth/v1/invite':true});assert.equal(r.status,'sent');assert.deepEqual(r.sent.map(s=>s.kind),['/auth/v1/invite']);}
{const r=await run({'/auth/v1/otp':true});assert.equal(r.status,'sent','an existing account gets the sign-in link');assert.deepEqual(r.sent.map(s=>s.kind),['/auth/v1/invite','/auth/v1/otp']);
 const otp=r.sent[1];assert.equal(JSON.parse(otp.opts.body).create_user,false,'the fallback never creates an account');assert.equal(otp.opts.headers.apikey,'pub');assert.ok(!otp.opts.headers.Authorization,'the fallback sends no service key');
 assert.equal(r.patches.at(-1).invite_status,'sent');}
{const r=await run({});assert.equal(r.status,'needs_review');assert.equal(r.patches.at(-1).invite_status,'needs_review');}
// A stuck needs_review invitation (her TEST100 customer, 20 Dec 2026): automatic ticks never retry it; the founder's
// Invite button (force) does, claiming only from needs_review, and a sign-in link lands it at sent.
{const stuck={...contact,invite_status:'needs_review'};
 const auto=await run({'/auth/v1/otp':true},stuck,false);assert.equal(auto.status,'needs_review');assert.equal(auto.sent.length,0,'no automatic resend');
 const r=await run({'/auth/v1/otp':true},stuck,true);assert.equal(r.status,'sent','the founder retry lands');
 assert.match(r.patches[0]._where,/invite_status=eq\.needs_review/,'claimed only from needs_review');assert.equal(r.patches.at(-1).invite_status,'sent');}
console.log('returning-customer invite: invite, sign-in-link fallback for an existing account, review only when both fail ok');
