// The Resend TEST copy goes only to Resend's simulator and one named test inbox, always marked TEST,
// from the production sender; a refused send, a missing key or an undelivered simulator copy is a named failure.
import assert from 'node:assert/strict';
import {testRecipients,testMessage,sendTestCopies,SIMULATOR,FROM,MARK} from './e2e/resend-test-copy.mjs';
assert.deepEqual(testRecipients(),[SIMULATOR]);assert.deepEqual(testRecipients('tester@gmail.com'),[SIMULATOR,'tester@gmail.com']);
for(const bad of ['buyer-'+'a'.repeat(24)+'@example.invalid','not an address','a@b'])assert.throws(()=>testRecipients(bad));
const m=testMessage({subject:'SPRY: your Blueprint is ready',text:'Sign in: https://wekeepyouspry.com/client'});
assert.equal(m.subject,'TEST — SPRY: your Blueprint is ready');assert.ok(m.text.startsWith(MARK));assert.match(m.from,/@wekeepyouspry\.com>$/);assert.equal(m.from,FROM);
const run='a'.repeat(24),captured={subject:'S',text:'T'},id=n=>'00000000-0000-4000-8000-00000000000'+n;
function fake({sendStatus=200,events=['delivered']}={}){const calls=[];let n=0;const f=async(url,o={})=>{const u=new URL(url);calls.push({path:u.pathname,method:o.method||'GET',body:o.body?JSON.parse(o.body):null,key:o.headers?.['Idempotency-Key']});if(o.method==='POST')return new Response(JSON.stringify({id:id(++n)}),{status:sendStatus});const i=Number(u.pathname.slice(-1))-1;return Response.json({subject:'TEST — S',last_event:events[i]??'sent'});};return {f,calls};}
const ok=fake();const r=await sendTestCopies({key:'re_'+'x'.repeat(20),captured,runId:run,fetcher:ok.f,wait:async()=>{}});
assert.deepEqual(r.sent,[{to:SIMULATOR,id:id(1),lastEvent:'delivered'}]);assert.deepEqual(ok.calls[0].body.to,[SIMULATOR]);assert.ok(ok.calls[0].body.subject.startsWith('TEST'));
await assert.rejects(sendTestCopies({key:'',captured,runId:run,fetcher:ok.f}),/RESEND_TEST_KEY_MISSING/);
await assert.rejects(sendTestCopies({key:'re_'+'x'.repeat(20),captured,runId:run}),/RESEND_FETCHER_REQUIRED/);
await assert.rejects(sendTestCopies({key:'re_'+'x'.repeat(20),captured,runId:run,fetcher:fake({sendStatus:403}).f,wait:async()=>{}}),/RESEND_SEND_REFUSED_403/);
await assert.rejects(sendTestCopies({key:'re_'+'x'.repeat(20),captured,runId:run,fetcher:fake({events:['bounced']}).f,wait:async()=>{}}),/RESEND_SIMULATOR_NOT_DELIVERED/);
await assert.rejects(sendTestCopies({key:'re_'+'x'.repeat(20),captured,runId:run,fetcher:async()=>{throw new TypeError('fetch failed');},wait:async()=>{}}),/fetch failed/);
console.log('Resend TEST copy: simulator + one named inbox only, marked TEST, production sender; refused, unsent or undelivered = named failure');
// 5 Dec 2026 (paid TEST run 11): Resend answers 404 for a moment right after the send; the read-back waits for it,
// and a record that never appears is still a named failure.
{let gets=0;const late=async(url,o={})=>{if(o.method==='POST')return new Response(JSON.stringify({id:id(1)}),{status:200});gets++;if(gets<=2)return new Response('{}',{status:404});return new Response(JSON.stringify({last_event:'delivered',subject:'TEST — S'}),{status:200});};
 const r2=await sendTestCopies({key:'re_'+'x'.repeat(20),captured,runId:run,fetcher:late,wait:async()=>{}});assert.equal(r2.sent[0].lastEvent,'delivered');
 const never=async(url,o={})=>o.method==='POST'?new Response(JSON.stringify({id:id(1)}),{status:200}):new Response('{}',{status:404});
 await assert.rejects(sendTestCopies({key:'re_'+'x'.repeat(20),captured,runId:run,fetcher:never,wait:async()=>{}}),/RESEND_READBACK_404/);}

// The invitation copy of the same run uses its own idempotency keys (else Resend replays the first copy and sends nothing).
{const a=fake(),b=fake();await sendTestCopies({key:'re_'+'x'.repeat(20),captured,runId:run,fetcher:a.f,wait:async()=>{}});await sendTestCopies({key:'re_'+'x'.repeat(20),captured,runId:run,tag:'invite',fetcher:b.f,wait:async()=>{}});
 const k=c=>c.calls.find(x=>x.method==='POST').key;assert.equal(k(a),'wkys-test-copy-'+run+'-0','first copy key unchanged');assert.equal(k(b),'wkys-test-copy-'+run+'-invite-0','invitation copy has its own key');}
