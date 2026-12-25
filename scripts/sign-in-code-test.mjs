// An eligible buyer with no account must get a sign-in code although public sign-up is off (WKYS #331, 25 Dec 2026).
import assert from 'node:assert/strict';
import {sendSignInCode} from '../functions/api/funnel/[[path]].js';

const env={SPRY_FUNNEL_SERVICE_KEY:'svc',SPRY_SUPABASE_PUBLISHABLE_KEY:'pub',SPRY_SUPABASE_URL:'https://x.supabase.co/'};
/** The shape remote() really throws: always 502, the service's code in the words. */
const refused=(code,why)=>Object.assign(Error('Provider request failed ('+code+'): '+why+' for buyer@example.com'),{status:502});
const redirect='https://wekeepyouspry.com/client';
/** The sign-in service as it is set up: it never creates a user from /otp, and /otp needs an account that exists. */
async function run({accounts=[],createUser,adminDown=false}){
 const users=new Set(accounts),mailed=[],sent=[],logged=[];
 const request=async(url,opts)=>{const path=new URL(url).pathname,b=JSON.parse(opts.body);sent.push({path,b,headers:opts.headers});
  if(path==='/auth/v1/admin/users'){assert.equal(opts.headers.Authorization,'Bearer svc');if(adminDown)throw refused(500,'down');if(users.has(b.email))throw refused(422,'exists');users.add(b.email);return {id:'u1'};}
  if(path==='/auth/v1/otp'){if(b.create_user||!users.has(b.email))throw refused(422,'signup_disabled');mailed.push(b.email);return {};}
  throw Error('unexpected '+path);};
 const was=console.error;console.error=(...a)=>logged.push(a.join(' '));
 try{return {ok:await sendSignInCode(env,'buyer@example.com',redirect,createUser,request),mailed,sent,logged};}finally{console.error=was;}
}
{const r=await run({createUser:true});assert.equal(r.ok,true,'an eligible buyer with no account gets the code');assert.deepEqual(r.mailed,['buyer@example.com']);
 assert.deepEqual(r.sent[0].b,{email:'buyer@example.com',email_confirm:true},'no password is ever set');
 assert.equal(r.sent[1].headers.apikey,'pub');assert.ok(!r.sent[1].headers.Authorization,'the code is asked for without the service key');}
{const r=await run({accounts:['buyer@example.com'],createUser:true});assert.equal(r.ok,true,'an existing account still gets the code');assert.deepEqual(r.logged,[],'already there is not a failure');}
{const r=await run({accounts:['buyer@example.com'],createUser:false});assert.equal(r.ok,true);assert.deepEqual(r.sent.map(s=>s.path),['/auth/v1/otp']);}
{const r=await run({createUser:false});assert.equal(r.ok,false);assert.deepEqual(r.sent.map(s=>s.path),['/auth/v1/otp'],'an address that is not eligible never gets an account');assert.equal(r.logged.length,1);}
{const r=await run({createUser:true,adminDown:true});assert.equal(r.ok,false);assert.deepEqual(r.logged,['sign-in code: account failed 500','sign-in code: email failed 422'],'both failures are logged with the real code');assert.ok(!r.logged.join().includes('buyer@example.com'),'no address in the log');}
console.log('sign-in code: ok');
