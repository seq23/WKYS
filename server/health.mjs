// Read-only health answers for checks outside the site (Open Loops 9s3cpz and y5r3sa, 10 Dec 2026).
// Neither answer carries customer data: no ids, emails, names, amounts or dates of any order, only fixed words and
// booleans. Any read that fails is UNKNOWN or a named stop, never a PASS.
import {db,rest} from './funnel.mjs';
import {blueprintWriterGate,resolveModelRoute} from './ai-providers.mjs';
import {checkoutHealth} from './checkout-health.mjs';
import {printRouteCheck} from './print-health.mjs';
import {alexSetup} from './concierge-budget.mjs';
import {checkoutReady,implementationCheckoutOpen,stripeKeyReady} from './checkout-mode.mjs';

// Real-sale proof (contract in seq-bin real-sale-proof.json: GET -> {"ok": true|false, "checked_at": "<ISO>"}).
// PASS needs both: a live-mode Blueprint order (a Stripe live Checkout session, not comped) that is either paid or the
// a live TEST100 order (her ruling 10 Dec 2026: "we should do a TEST100 coupon for 100% off and test this
// ourselves"), and, for one of those orders, a Blueprint that was written and passed its independent check. `proof`
// says which: "paid" wins over "test100" when both exist.
const LIVE_ORDER={kind:'eq.assessment',status:'eq.paid',stripe_session:'like.cs_live_*',comped_at:'is.null',paid_at:'not.is.null',select:'contact_id,blueprint_test_promotion_id',order:'paid_at.desc',limit:'25'};
// Her TEST100 order goes through a live Checkout session, but a 100%-off session is recorded comped (status comped,
// comped_at set, no paid_at), so the paid filter above never saw it (found on her own order, 20 Dec 2026). A TEST100
// row is read on its own: live session, the TEST100 promotion on the order, paid or comped. A founder comp has no
// live session and no promotion, so it still never counts.
const TEST100_ORDER={kind:'eq.assessment',status:'in.(paid,comped)',stripe_session:'like.cs_live_*',blueprint_test_promotion_id:'not.is.null',select:'contact_id,blueprint_test_promotion_id',order:'created_at.desc',limit:'25'};
const uuidOk=x=>/^[0-9a-f-]{36}$/i.test(x||'');
async function writtenFor(call,orders){
 const ids=[...new Set(orders.map(o=>o.contact_id).filter(uuidOk))];
 const contacts=ids.length?await rest(call,'spry_contacts',{id:'in.('+ids.join(',')+')',select:'client_id'}):[];
 if(!Array.isArray(contacts))throw Error('contacts unreadable');
 const clients=[...new Set(contacts.map(c=>c.client_id).filter(uuidOk))];
 const done=clients.length?await rest(call,'spry_assessments',{client_id:'in.('+clients.join(',')+')',or:'(status.eq.published,and(status.eq.review,draft_status.eq.ready))',select:'status',limit:'1'}):[];
 if(!Array.isArray(done))throw Error('assessments unreadable');
 return done.length>0;
}
export async function realSaleProof(call,now=new Date()){
 const checked_at=now.toISOString();
 try{
  const orders=await rest(call,'spry_orders',LIVE_ORDER),tests=await rest(call,'spry_orders',TEST100_ORDER);
  if(!Array.isArray(orders)||!Array.isArray(tests))throw Error('orders unreadable');
  const paid=orders.filter(o=>!o.blueprint_test_promotion_id),owner=tests.filter(o=>o.blueprint_test_promotion_id);
  const paidWritten=paid.length?await writtenFor(call,paid):false;
  const ownerWritten=!paidWritten&&owner.length?await writtenFor(call,owner):false;
  const written=paidWritten||ownerWritten;
  const missing=[];
  if(!paid.length&&!owner.length)missing.push('No live-mode Blueprint order is on record: neither a paid order nor the owner\'s TEST100 test (founder comps do not count).');
  else if(!written)missing.push('No Blueprint for a live order has been written and passed its independent check yet.');
  return {status:200,body:{ok:missing.length===0,state:missing.length?'NOT_PROVEN':'PASS',proof:paidWritten?'paid':ownerWritten?'test100':null,checks:{live_paid_order:paid.length>0,test100_order:owner.length>0,blueprint_written_and_checked:written},missing,checked_at}};
 }catch{
  return {status:503,body:{ok:false,state:'UNKNOWN',proof:null,checks:{live_paid_order:null,test100_order:null,blueprint_written_and_checked:null},missing:['The order records could not be read, so the sale is not proven.'],checked_at}};
 }
}

// The writer route answers (y5r3sa: the writer never breaks unseen). Read-only and free: the same route checks the
// checkout guard runs (configured, key decrypts, private client-text lane, independent reviewer), then one GET of the
// writer model's own record at its provider, which bills no tokens. No prompt and no model call is ever sent.
const MODEL_INFO={
 anthropic:r=>['https://api.anthropic.com/v1/models/'+encodeURIComponent(r.model),{'x-api-key':r.key,'anthropic-version':'2023-06-01'}],
 gemini:r=>['https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(r.model),{'x-goog-api-key':r.key}],
 openai:r=>['https://api.openai.com/v1/models/'+encodeURIComponent(r.model),{Authorization:'Bearer '+r.key}]
};
export async function writerRouteCheck(env,call,{fetcher=fetch,gate=blueprintWriterGate,resolve=resolveModelRoute,now=new Date()}={}){
 const checked_at=now.toISOString();const stop=(name,details={})=>({status:503,body:{ok:false,state:'STOP',stop:name,checked_at,...details}});
 let route;
 try{
  const result=await gate(env,call);
  if(result.ready!==true)return stop('WRITER_ROUTE_NOT_READY',{gate:result.gate,role:result.role});
  route=await resolve(env,call,'generation');
 }catch{return stop('WRITER_CHECK_UNKNOWN');}
 const info=MODEL_INFO[route?.provider];if(!info||!route.key||!route.model)return stop('WRITER_ROUTE_NOT_READY');
 const [url,headers]=info(route);let res;
 try{res=await fetcher(url,{method:'GET',headers,redirect:'manual',signal:AbortSignal.timeout(10000)});}catch{return stop('WRITER_PROVIDER_UNREACHABLE');}
 if(res?.status===200)return {status:200,body:{ok:true,state:'PASS',stop:null,checked_at}};
 if(res?.status===401||res?.status===403)return stop('WRITER_KEY_REFUSED');
 if(res?.status===404)return stop('WRITER_MODEL_NOT_FOUND');
 if(res?.status===429||res?.status>=500)return stop('WRITER_PROVIDER_DOWN');
 return stop('WRITER_CHECK_UNKNOWN');
}

const json=(r)=>new Response(JSON.stringify(r.body),{status:r.status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex'}});
// One answer per check per 5 minutes per data centre, so a busy caller cannot turn either check into load on the
// database or the provider. Only PASS and NOT_PROVEN answers (status 200) are kept; a stop or UNKNOWN is read again.
// Checkout health: Stripe is read at most once a minute per data centre, and the stored answer is keyed by what the
// deploy's switches say (never a secret), so a deploy that changes them is judged fresh, not from the old answer.
// An UNKNOWN answer is never stored.
async function checkoutRoute(request,env,{cache,checkout,call}){
 const fp=[checkoutReady(env),implementationCheckoutOpen(env),stripeKeyReady(env),env.SPRY_CHECKOUT_ENABLED==='false'].map(Number).join('');
 const key=new Request(new URL('/api/health/checkout?v='+fp,request.url).toString());
 if(cache){const hit=await cache.match(key).catch(()=>null);if(hit)return hit;}
 let c=call;if(!c){try{c=db(env);}catch{c=null;}}
 const writerGate=c?()=>blueprintWriterGate(env,c):null;
 let r;try{r=await checkout(env,{writerGate});}catch{r={status:503,body:{status:'UNKNOWN',checked:0,broken:[],unknown:['checkout'],reasons:{checkout:'CHECKOUT_HEALTH_FAILED'},closed:false,checked_at:new Date().toISOString()}};}
 const res=json(r);
 if(cache&&r.body.status!=='UNKNOWN'){const kept=json(r);kept.headers.set('cache-control','max-age=60');await cache.put(key,kept).catch(()=>{});}
 return res;
}
// Print health: a Browser Rendering launch is the costly part, so a PASS is kept 10 minutes and a stop 20 seconds (long enough to
// blunt a caller hammering it, short enough that the deploy's read-again sees the fixed printer).
async function printRoute(request,env,{cache,print}){
 const key=new Request(new URL('/api/health/print',request.url).toString());
 if(cache){const hit=await cache.match(key).catch(()=>null);if(hit)return hit;}
 let r;try{r=await print(env);}catch{r={status:503,body:{ok:false,state:'STOP',stop:'PRINT_CHECK_UNKNOWN',checked_at:new Date().toISOString()}};}
 const res=json(r);
 if(cache){const kept=json(r);kept.headers.set('cache-control',r.status===200?'max-age=600':'max-age=20');await cache.put(key,kept).catch(()=>{});}
 return res;
}
export async function healthRoute(request,env,name,{call,cache=globalThis.caches?.default,writer=writerRouteCheck,sale=realSaleProof,checkout=checkoutHealth,print=printRouteCheck}={}){
 if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405,headers:{allow:'GET, HEAD'}});
 if(!['real-sale','writer','checkout','print','alex'].includes(name))return new Response('Not found',{status:404});
 if(name==='alex'){const r=await alexSetup(env);return json(r);}
 if(name==='print')return printRoute(request,env,{cache,print});
 if(name==='checkout')return checkoutRoute(request,env,{cache,checkout,call});
 const key=new Request(new URL('/api/health/'+name,request.url).toString());
 if(cache){const hit=await cache.match(key).catch(()=>null);if(hit)return hit;}
 let c=call;if(!c){try{c=db(env);}catch{c=null;}}
 const r=c?(name==='writer'?await writer(env,c):await sale(c)):(name==='writer'?{status:503,body:{ok:false,state:'STOP',stop:'WRITER_CHECK_UNKNOWN',checked_at:new Date().toISOString()}}:{status:503,body:{ok:false,state:'UNKNOWN',proof:null,checks:{live_paid_order:null,test100_order:null,blueprint_written_and_checked:null},missing:['The order records could not be read, so the sale is not proven.'],checked_at:new Date().toISOString()}});
 const res=json(r);
 if(cache&&r.status===200){const kept=json(r);kept.headers.set('cache-control','max-age=300');await cache.put(key,kept).catch(()=>{});}
 return res;
}
