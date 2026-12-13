// The e2e SignWell stand-in runs the signing flow through the production provider code (create -> unsigned read ->
// no PDF yet -> signed -> completed read -> evidence -> signed PDF) and refuses a missing key, test_mode not true and
// missing recipients.
import assert from 'node:assert/strict';
import {startSignwellFake} from './e2e/signwell-fake.mjs';
import {createLocalAcceptanceEnvironment} from '../server/checkout-mode.mjs';
import {provider,evidence,completedPdf} from '../server/signwell.mjs';
const key='standin-'+'b'.repeat(24),run='c'.repeat(24),signer='buyer-'+run+'@example.invalid';
const fake=await startSignwellFake({key});
try{
 const env=createLocalAcceptanceEnvironment({backend:'http://127.0.0.1:24321',origin:'http://127.0.0.1:8788',publishableKey:'pk-fixture',serviceKey:'sk-fixture',stripeSecret:'sk_test_fixture',webhookSecret:'whsec_fixture',runId:run,rateToken:'r'.repeat(32),upgrade:{bucket:'wkys-acceptance-'+run,signwellKey:key,signwellBase:fake.origin}});
 const metadata={wkys_order:'00000000-0000-4000-8000-000000000009',wkys_source_sha256:'d'.repeat(64)};
 const body={test_mode:true,name:'TEST — SPRY implementation agreement',files:[{name:'implementation-agreement.html',file_base64:Buffer.from('<p>TEST</p>').toString('base64')}],recipients:[{id:'1',name:'TEST Signer',email:signer}],with_signature_page:true,embedded_signing:true,allow_reassign:false,metadata,expires_in:14,reminders:true};
 const doc=await provider(env,'/documents','POST',body);
 assert.match(doc.id,/^[0-9a-f-]{36}$/);assert.equal(doc.test_mode,true);assert.deepEqual(doc.metadata,metadata);
 const url=doc.recipients[0].embedded_signing_url;assert.match(url,/^https:\/\/www\.signwell\.com\/docs\/[0-9a-f]{32}\/$/,'signing URL has the shape the app accepts');
 assert.deepEqual(evidence(await provider(env,'/documents/'+doc.id),signer),{id:doc.id,status:'sent',completed:false});
 await assert.rejects(completedPdf(env,doc.id),/not ready/,'no signed PDF before signing');
 const finish=new URL(url).pathname+'finish';
 assert.equal((await fetch(fake.origin+finish,{method:'POST'})).status,200);
 assert.deepEqual(evidence(await provider(env,'/documents/'+doc.id),signer),{id:doc.id,status:'completed',completed:true});
 assert.equal((await fetch(fake.origin+finish,{method:'POST'})).status,422,'a completed document cannot be signed again');
 const pdf=Buffer.from(await completedPdf(env,doc.id));assert.ok(pdf.toString().includes(doc.id),'signed PDF is this document');
 const post=(b,h={'X-Api-Key':key})=>fetch(fake.origin+'/api/v1/documents',{method:'POST',headers:{'Content-Type':'application/json',...h},body:JSON.stringify(b)});
 assert.equal((await post(body,{})).status,401,'missing key');
 assert.equal((await post(body,{'X-Api-Key':key+'x'})).status,401,'wrong key');
 for(const [why,b] of [['test_mode false',{...body,test_mode:false}],['test_mode missing',{...body,test_mode:undefined}],['no recipients',{...body,recipients:[]}],['recipient without email',{...body,recipients:[{id:'1'}]}]])
  assert.equal((await post(b)).status,422,'stand-in accepted: '+why);
 assert.equal((await fetch(fake.origin+'/api/v1/me',{headers:{'X-Api-Key':key}})).status,404,'unknown path');
 await assert.rejects(startSignwellFake({key:'short'}),/SIGNWELL_FAKE_KEY_REQUIRED/);
}finally{await fake.close();}
console.log('SignWell stand-in: signing flow through the production provider code; missing key, test_mode off and no recipient refused: PASS');
