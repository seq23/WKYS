import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validFile,fulfillment,notificationTick} from '../server/fulfillment.mjs';
import {contractLibrary} from '../server/contract-library.mjs';
const bytes=s=>new TextEncoder().encode(s);
assert(validFile('readme.txt','text/plain',bytes('Safe text')));
assert(validFile('manual.pdf','application/pdf',bytes('%PDF-1.7')));
for(const [name,mime,body] of [['../a.txt','text/plain','x'],['evil.html','text/plain','x'],['fake.pdf','application/pdf','x'],['a.js','application/pdf','%PDF-1.7'],['a.txt','text/plain','\0'],['a.txt','text/plain','']])assert(!validFile(name,mime,bytes(body)),name);
assert(!validFile('huge.txt','text/plain',new Uint8Array(20*1024*1024+1)));
assert.equal(contractLibrary.length,21);assert.equal(new Set(contractLibrary.map(x=>x.kind)).size,21);assert(contractLibrary.every(x=>x.body.length>500&&x.body.includes('Redwood Reserve Holdings LLC d/b/a Spry Labs')));
const base='https://wekeepyouspry.com/api/fulfillment/action';const env={SPRY_FULFILLMENT_ENABLED:'true',SPRY_SUPABASE_URL:'https://mock.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'pub',SPRY_FUNNEL_SERVICE_KEY:'service',SPRY_RESEND_KEY:'mock',SPRY_EMAIL_FROM:'SPRY <test@example.invalid>'};
const user='11111111-1111-4111-8111-111111111111',job='22222222-2222-4222-8222-222222222222';
const req=(origin='https://wekeepyouspry.com',auth='Bearer test.token',action='list')=>new Request(base,{method:'POST',headers:{Origin:origin,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({action,data:{}})});
assert.equal((await fulfillment(req(),{},'action')).status,503);assert.equal((await fulfillment(req('https://evil.invalid'),env,'action')).status,403);assert.equal((await fulfillment(req(undefined,''),env,'action')).status,401);
const original=globalThis.fetch;let sent=0;let last=null;
try{globalThis.fetch=async(url,o)=>{const u=new URL(url);if(u.pathname==='/auth/v1/user'){assert.equal(o.headers.Authorization,'Bearer test.token');return Response.json({id:user});}if(u.pathname==='/rest/v1/rpc/spry_wl_action'){assert.equal(o.headers.Authorization,'Bearer test.token');assert.equal(JSON.parse(o.body).p_action,'list');return Response.json({projects:[],contracts:[]});}if(u.hostname==='api.resend.com'){sent++;assert.equal(o.headers['Idempotency-Key'],'wkys-notice-'+job);const b=JSON.parse(o.body);assert.match(b.text,/Contacts: 12/);return Response.json({id:'receipt'});}throw Error('Unexpected '+url);};
assert.equal((await fulfillment(req(),env,'action')).status,200);assert.equal((await fulfillment(req(undefined,undefined,'untrusted'),env,'action')).status,400);
const call=async(path,method,body)=>{if(path.includes('spry_wl_digest'))return null;if(path.includes('spry_wl_claim'))return [{id:job,lease:user,category:'daily_pipeline',attempts:1}];if(path.includes('spry_wl_summary'))return {contacts:12};if(path.includes('spry_wl_notify_settings'))return [{enabled:true,categories:['*'],recipients:['test@example.invalid']}];if(path.includes('spry_wl_notifications')){last=body;return [{id:job}];}throw Error(path);};
assert.equal((await notificationTick(env,call)).state,'done');assert.equal(sent,1);assert.equal(last.state,'sent');assert.equal(last.receipt,'receipt');
// A Blueprint revision request already gets its own founder email naming the customer; the bare support alert for the same row is skipped.
{const rid='11111111-2222-4333-8444-555555555555';
 for(const [subject,want] of [['Free revision request','suppressed'],['Billing question','sent']]){
  sent=0;globalThis.fetch=async(url,o)=>{if(new URL(url).hostname==='api.resend.com'){sent++;return Response.json({id:'receipt'});}throw Error('Unexpected '+url);};
  const c2=async(path,method,body)=>{if(path.includes('spry_wl_claim'))return [{id:job,lease:user,category:'support_request',target:rid,attempts:1}];if(path.includes('spry_portal_requests'))return [{subject}];if(path.includes('spry_orders')||path.includes('spry_contacts'))return [];if(path.includes('spry_wl_notify_settings'))return [{enabled:true,categories:['*'],recipients:['test@example.invalid']}];if(path.includes('spry_wl_notifications')){last=body;return [{id:job}];}if(path.includes('spry_wl_digest'))return null;throw Error(path);};
  await notificationTick(env,c2);assert.equal(last.state,want,subject);assert.equal(sent,want==='sent'?1:0,subject);}}
}finally{globalThis.fetch=original;}
const sql=readFileSync('supabase/white-label-fulfillment.sql','utf8');for(const marker of ['enable row level security','spry_wl_storage_deny','spry_private.wl_agreements','spry_private.wl_contract_customer','for update skip locked','on conflict(event_key) do nothing','revoke all on function public.spry_wl_action'])assert(sql.includes(marker),marker);
console.log('Fulfillment file validation, API gates, token forwarding, digest delivery and contract inventory tests passed. SQL markers are structural only; live RLS not tested.');
