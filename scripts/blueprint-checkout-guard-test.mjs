// Checkout guard (her ruling 10 Dec 2026): no buyer pays $1,500 for a Blueprint production cannot write.
// The real route handler (functions/api/funnel) on a live-mode env, with only the network faked:
// no writer route = no order row, no Stripe call, honest message, a named log line; route rows present = checkout proceeds.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {onRequest} from '../functions/api/funnel/[[path]].js';
import {WRITER_GATES,encryptProviderKey} from '../server/ai-providers.mjs';
import {healthRoute} from '../server/health.mjs';
import {hash} from '../server/commercial.mjs';
import {commercialContractLibrary} from '../server/contract-library.mjs';

const prod='https://wekeepyouspry.com';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_AUTOMATION_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_CHECKOUT_ENABLED:'true',SPRY_STRIPE_SECRET:'sk_live_fixture',SPRY_STRIPE_WEBHOOK_SECRET:'whsec_fixture',SPRY_SUPABASE_URL:'https://fixture.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'fixture',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',SPRY_AUTOMATION_TOKEN:'a'.repeat(64),SPRY_PROVIDER_KEY_ENCRYPTION_SECRET:'b'.repeat(64)};
const body=commercialContractLibrary.find(d=>d.kind==='assessment').body;
const agreement={id:'33333333-3333-4333-8333-333333333333',kind:'assessment',version:3,body,body_hash:await hash(body),counsel_reference:'owner approval 5 Dec 2026'};
const contact={id:'44444444-4444-4444-8444-444444444444',email:'test-buyer@example.invalid',name:'TEST buyer'};
const sealed=async key=>{const v=await encryptProviderKey(env,key);return {ciphertext:v.ciphertext,nonce:v.nonce,account_id:null};};
const writer={role:'blueprint_generation',provider:'anthropic',model:'claude-opus-5-5',enabled:true,input_rate:5,output_rate:20,version:1};
const reviewer={role:'independent_review',provider:'gemini',model:'gemini-3.1-pro-preview',enabled:true,input_rate:4,output_rate:18,version:1};
const geminiKey='AIza'+'g'.repeat(35);
const goodKeys={anthropic:await sealed('sk-ant-'+'f'.repeat(40)),gemini:await sealed(geminiKey)};
// The job's private client-text lane accepts the Gemini key only when its sha256 is the recorded paid-key fingerprint.
env.SPRY_GEMINI_PAID_KEY_SHA256=createHash('sha256').update(geminiKey).digest('hex');

let state,seen,logs,posted=[];
const original=fetch,originalError=console.error;
globalThis.fetch=async(url,o={})=>{
 const u=new URL(url),m=(o.method||'GET').toUpperCase(),p=u.pathname.replace('/rest/v1/','');seen.push(m+' '+(u.hostname==='api.stripe.com'?'stripe':p));
 if(u.hostname==='api.stripe.com')return Response.json({error:{message:'fixture stop'}},{status:400});
 if(p==='spry_ai_model_roles'||p==='spry_ai_provider_keys'){
  if(state.outage)return new Response('upstream down',{status:503});
  const want=(u.searchParams.get('role')||u.searchParams.get('provider')||'').replace(/^eq\./,'');
  const row=p==='spry_ai_model_roles'?state.roles[want]:state.keys[want];return Response.json(row?[row]:[]);
 }
 if(p==='spry_ai_budget')return Response.json(state.budget===null?[]:[{daily_microusd:state.budget??150000000,assessment_microusd:state.budget??40000000}]);
 if(p==='spry_ai_operations')return Response.json([{paused:!!state.paused}]);
 if(p==='spry_commercial_settings')return Response.json([{id:true,checkout_terms_required:true}]);
 if(p==='spry_agreement_templates')return Response.json([agreement]);
 if(p==='rpc/spry_public_rate')return Response.json(true);
 if(p==='rpc/spry_capture')return Response.json(contact.id);
 if(p==='spry_contacts')return Response.json([contact]);
 if(p==='spry_orders'){if(state.orderRows&&m==='GET')return Response.json([]);if(m==='POST')posted.push(JSON.parse(o.body));return new Response('fixture stop',{status:500});}
 return Response.json([]);
};
console.error=(...a)=>{logs.push(a.join(' '));};
const terms=async kind=>{const r=await onRequest({request:new Request(prod+'/api/funnel/terms?kind='+kind),env,params:{path:['terms']}});assert.equal(r.status,200);return (await r.json()).checkout_enabled;};
const buy=async(extra={bill_country:'US'})=>{const b={...extra,id:'55555555-5555-4555-8555-555555555555',name:'TEST buyer',email:contact.email,company:'',consent:true,marketing:false,terms_accept:true,terms_id:agreement.id,checkout_recovery_token:'c'.repeat(64)};
 const r=await onRequest({request:new Request(prod+'/api/funnel/direct-checkout',{method:'POST',headers:{Origin:prod,'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.9'},body:JSON.stringify(b)}),env,params:{path:['direct-checkout']}});return {status:r.status,body:await r.json().catch(()=>({}))};};
const fingerprint=env.SPRY_GEMINI_PAID_KEY_SHA256;
const set=s=>{if(s.fingerprint===null)delete env.SPRY_GEMINI_PAID_KEY_SHA256;else env.SPRY_GEMINI_PAID_KEY_SHA256=s.fingerprint||fingerprint;state={outage:false,roles:{blueprint_generation:writer,independent_review:reviewer},keys:goodKeys,...s};seen=[];logs=[];};
const tookNoMoney=()=>{assert.ok(!seen.some(x=>x.endsWith(' stripe')),'no Stripe call: '+seen.join());assert.ok(!seen.some(x=>/ spry_orders$/.test(x)),'no order row: '+seen.join());};

try{
 // Closed states: each must keep money out and name the reason in the log, never the key.
 const closed=[
  ['no route rows','ROUTE_UNSET','BLUEPRINT_GENERATION',{roles:{},keys:{}}],
  ['writer row only, no reviewer','ROUTE_UNSET','INDEPENDENT_REVIEW',{roles:{blueprint_generation:writer}}],
  ['writer disabled by the owner','ROLE_DISABLED','BLUEPRINT_GENERATION',{roles:{blueprint_generation:{...writer,enabled:false},independent_review:reviewer}}],
  ['writer routing policy invalid','ROUTE_INVALID','BLUEPRINT_GENERATION',{roles:{blueprint_generation:{...writer,input_rate:0},independent_review:reviewer}}],
  ['writer key missing','KEY_UNREADABLE','BLUEPRINT_GENERATION',{keys:{gemini:goodKeys.gemini}}],
  ['writer key sealed with another secret','KEY_UNREADABLE','BLUEPRINT_GENERATION',{keys:{...goodKeys,anthropic:{...goodKeys.anthropic,nonce:goodKeys.gemini.nonce}}}],
  ['reviewer is the writer model','REVIEWER_NOT_INDEPENDENT','INDEPENDENT_REVIEW',{roles:{blueprint_generation:writer,independent_review:{...writer,role:'independent_review'}}}],
  ['Cloudflare writer (key present)','PROVIDER_PROHIBITED','BLUEPRINT_GENERATION',{roles:{blueprint_generation:{...writer,provider:'cloudflare',model:'@cf/meta/llama-3.1-8b-instruct'},independent_review:reviewer},keys:{...goodKeys,cloudflare:goodKeys.anthropic}}],
  ['database outage on the route read','CONFIG_UNREADABLE','BLUEPRINT_GENERATION',{outage:true}],
  ['Gemini reviewer key not the paid key (fingerprint mismatch)','LANE_REFUSED','INDEPENDENT_REVIEW',{fingerprint:'0'.repeat(64)}],
  ['Gemini reviewer, no paid-key fingerprint recorded','LANE_REFUSED','INDEPENDENT_REVIEW',{fingerprint:null}],
  ['AI budget still $0 (18 Dec 2026: both roles set opened checkout at $0)','BUDGET_ZERO','BUDGET',{budget:0}],
  ['no budget row','BUDGET_ZERO','BUDGET',{budget:null}],
  ['emergency pause on','AI_PAUSED','BUDGET',{paused:true}]
 ];
 assert.deepEqual(new Set(closed.map(([,gate])=>gate)),new Set(WRITER_GATES),'every gate has a real resolver fixture');
 for(const [name,gate,role,s] of closed){
  set(s);assert.equal(await terms('assessment'),false,name+': purchase page must show checkout closed');
  assert.ok(logs.some(line=>{
   const [event,step,,reason]=line.split(' ');
   return event==='BLUEPRINT_WRITER_UNAVAILABLE'&&step===role.toLowerCase()&&reason===gate;
  }),name+': named reason logged: '+logs.join('|'));
  assert.ok(!logs.some(l=>/sk-ant-|AIza/.test(l)),name+': no key in logs');
  set(s);const health=await healthRoute(new Request(prod+'/api/health/writer'),env,'writer',{cache:null});
  assert.equal(health.status,503,name);
  const diagnostic=await health.json();
  assert.deepEqual(diagnostic,{ok:false,state:'STOP',stop:'WRITER_ROUTE_NOT_READY',checked_at:diagnostic.checked_at,gate,role},name);
  set(s);const r=await buy();assert.equal(r.status,503,name+': '+JSON.stringify(r.body));assert.match(r.body.error,/opens shortly/i);assert.match(r.body.error,/nothing has been charged/i);tookNoMoney();
 }
 // Country first (PD31, her yes 12 Dec 2026): outside the US, or no answer, is refused before any order or Stripe call.
 for(const [extra,why] of [[{bill_country:'other'},/written for US law/],[{},/billing address/],[{bill_country:'GB'},/billing address/]]){
  set({});const r=await buy(extra);assert.equal(r.status,400,JSON.stringify(extra)+': '+JSON.stringify(r.body));assert.match(r.body.error,why);tookNoMoney();}
 set({});const us=await buy({bill_country:'US'});assert.ok(seen.some(x=>/ spry_orders$/.test(x)),'a US billing address goes on to the order: '+seen.join());
 // The Blueprint guard never closes the implementation agreement (a separate, already-delivered path).
 set({roles:{},keys:{}});assert.equal(await terms('implementation'),true,'implementation terms unaffected');
 // Open: the moment both route rows exist, the page opens and checkout goes on to the order and Stripe steps.
 set({});assert.equal(await terms('assessment'),true,'routes present: checkout opens by itself');assert.deepEqual(logs,[]);
 set({});await buy();assert.ok(seen.some(x=>/ spry_orders$/.test(x)),'routes present: checkout proceeds to the order: '+seen.join());
 // SPRY_ACQUISITION_ATTRIBUTION_ENABLED: on, the new order carries this checkout's own event (the request id); off, no link.
 for(const [flag,linked] of [['true','55555555-5555-4555-8555-555555555555'],['false',undefined],[undefined,undefined]]){
  if(flag===undefined)delete env.SPRY_ACQUISITION_ATTRIBUTION_ENABLED;else env.SPRY_ACQUISITION_ATTRIBUTION_ENABLED=flag;
  set({orderRows:true});posted=[];await buy();
  assert.equal(posted.length,1,'one order insert: '+seen.join());assert.equal(posted[0].acquisition_event_id,linked,'attribution flag '+flag);
 }
}finally{globalThis.fetch=original;console.error=originalError;}
console.log('Blueprint checkout guard: closed with no writer/reviewer route (all named gates, including an outage and unpaid Gemini key), no order or Stripe call, opens by itself when routes exist: PASS');
