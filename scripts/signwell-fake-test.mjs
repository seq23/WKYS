// The e2e SignWell stand-in runs the whole signing flow through the production provider code (create -> unsigned read
// -> no PDF yet -> signed on its page -> completed read -> evidence -> signed PDF) and refuses malformed calls
// (bad key, test_mode not true, missing recipients/ids/files, unknown paths) instead of accepting anything.
import assert from 'node:assert/strict';
import {startSignwellFake,testPdf} from './e2e/signwell-fake.mjs';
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
 const unsigned=evidence(await provider(env,'/documents/'+doc.id),signer);assert.deepEqual([unsigned.status,unsigned.completed],['sent',false]);
 await assert.rejects(completedPdf(env,doc.id),/not ready/,'no signed PDF before signing');
 // The signing page and its finish call (what the browser route serves).
 const path=new URL(url).pathname;const html=await (await fetch(fake.origin+path)).text();
 for(const step of ['Continue','Click or Enter to SIGN','AGREE &amp; FINISH'])assert.ok(html.includes(step),'signing page lacks '+step);
 assert.equal((await fetch(fake.origin+path+'finish',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,422,'finish without a signature is refused');
 assert.equal((await provider(env,'/documents/'+doc.id)).status,'Sent');
 assert.equal((await fetch(fake.origin+path+'finish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({signed:true})})).status,200);
 const signed=await provider(env,'/documents/'+doc.id);const proof=evidence(signed,signer);
 assert.deepEqual([proof.status,proof.completed],['completed',true]);assert.ok(signed.recipients.every(r=>r.status==='completed'));
 assert.equal((await fetch(fake.origin+path+'finish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({signed:true})})).status,422,'a completed document cannot be signed again');
 const pdf=await completedPdf(env,doc.id);assert.equal(Buffer.from(pdf.slice(0,5)).toString(),'%PDF-');assert.ok(Buffer.from(pdf).toString('latin1').includes(doc.id));
 // Refusals: what SignWell would refuse, the stand-in refuses.
 const raw=(p,o={})=>fetch(fake.origin+'/api/v1'+p,{...o,headers:{'Content-Type':'application/json',...o.headers}});
 assert.equal((await raw('/documents/'+doc.id)).status,401,'missing key');
 assert.equal((await raw('/documents/'+doc.id,{headers:{'X-Api-Key':key+'x'}})).status,401,'wrong key');
 const post=b=>raw('/documents',{method:'POST',headers:{'X-Api-Key':key},body:JSON.stringify(b)});
 for(const [why,b] of [['test_mode false',{...body,test_mode:false}],['test_mode missing',{...body,test_mode:undefined}],['no recipients',{...body,recipients:[]}],['recipient without id',{...body,recipients:[{email:signer}]}],['bad recipient email',{...body,recipients:[{id:'1',email:'nobody'}]}],['duplicate recipient id',{...body,recipients:[{id:'1',email:signer},{id:'1',email:'b@example.invalid'}]}],['no files',{...body,files:[]}],['file without content',{...body,files:[{name:'x.html'}]}],['file with both contents',{...body,files:[{name:'x.html',file_base64:'eA==',file_url:'https://example.invalid/x'}]}],['bad base64',{...body,files:[{name:'x.html',file_base64:'%%%'}]}],['metadata not an object',{...body,metadata:'x'}]])
  assert.equal((await post(b)).status,422,'stand-in accepted: '+why);
 assert.equal((await raw('/documents',{method:'POST',headers:{'X-Api-Key':key,'Content-Type':'text/plain'},body:JSON.stringify(body)})).status,422,'non-JSON content type');
 const tpl={test_mode:true,template_id:'00000000-0000-4000-8000-00000000000a',recipients:[{id:'1',email:signer,placeholder_name:'Client'}],embedded_signing:true};
 assert.equal((await raw('/document_templates/documents',{method:'POST',headers:{'X-Api-Key':key},body:JSON.stringify(tpl)})).status,201,'valid template document');
 for(const b of [{...tpl,template_id:undefined},{...tpl,template_ids:[tpl.template_id]},{...tpl,recipients:[{id:'1',email:signer}]},{...tpl,test_mode:false}])
  assert.equal((await raw('/document_templates/documents',{method:'POST',headers:{'X-Api-Key':key},body:JSON.stringify(b)})).status,422,'template stand-in accepted '+JSON.stringify(b));
 assert.equal((await raw('/documents/00000000-0000-4000-8000-0000000000ff',{headers:{'X-Api-Key':key}})).status,404,'unknown document');
 assert.equal((await raw('/me',{headers:{'X-Api-Key':key}})).status,404,'unsupported path');
 assert.equal((await raw('/documents/'+doc.id,{method:'DELETE',headers:{'X-Api-Key':key}})).status,405,'unsupported method');
 assert.equal((await fetch(fake.origin+'/docs/'+'0'.repeat(32)+'/')).status,404,'unknown signing page');
 assert.ok(testPdf(signed).length>=100);
 await assert.rejects(startSignwellFake({key:'short'}),/SIGNWELL_FAKE_KEY_REQUIRED/);
}finally{await fake.close();}
console.log('SignWell stand-in: full signing flow through the production provider code, malformed calls refused: PASS');
