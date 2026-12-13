// SignWell live TEST: the real upgrade signing step, once, against the real SignWell API (one test_mode document).
// Builds the implementation agreement with the production agreementHTML (a TEST fixture order, no customer), creates
// it with test_mode:true through the production provider() call (a plain env: production's real API base), reads it
// back through the production evidence() check, signs it as the test signer on SignWell's own embedded page (the e2e
// signer, scripts/e2e/signwell-sign.mjs), reads it back completed, fetches the signed PDF through the production
// completedPdf(), then deletes it. Embedded signing: SignWell emails no one. Prints status codes and ids only.
// The CI e2e signs against a local stand-in (scripts/e2e/signwell-fake.mjs); this is the daily proof of the real one
// (.github/workflows/signwell-live-check.yml). A red names its stop (SIGNWELL_*).
// Run: SIGNWELL_WKYS_API_KEY=<from vault> node scripts/e2e/signwell-live-test.mjs <evidence-dir>
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {provider,evidence,completedPdf} from '../../server/signwell.mjs';
import {signEmbedded} from './signwell-sign.mjs';
import {agreementHTML} from '../../server/implementation-signing.mjs';

export const RECIPIENT='delivered@resend.dev'; // no person behind it
export const PREFIX='TEST wkys-signwell ';
// Only a document this script made may ever be deleted: TEST name, test_mode, our marker.
export function ownTestDocument(doc,run){return !!doc&&doc.test_mode===true&&typeof doc.name==='string'&&doc.name===PREFIX+run&&doc.metadata?.wkys_test_run===run;}

async function main(){
 const dir=process.argv[2];assert.ok(dir&&dir.startsWith('/'),'evidence dir (absolute) required');
 const key=process.env.SIGNWELL_WKYS_API_KEY;assert.ok(typeof key==='string'&&key.length>=16,'SIGNWELL_KEY_MISSING');
 const env={SIGNWELL_WKYS_API_KEY:key,SIGNWELL_WKYS_ENABLED:'true'};
 const run=randomUUID();
 const order={id:randomUUID(),kind:'implementation',amount:850000,proposal_revision:1};
 const acceptance={signer_name:'TEST Signer',signer_email:RECIPIENT,proposal_snapshot:'TEST scope only. Not an agreement.'};
 const template={version:0,body_hash:'0'.repeat(64),body:'TEST document. Not an agreement. Nobody signs this.'};
 const html=agreementHTML(order,acceptance,template),digest=createHash('sha256').update(html).digest('hex');
 const metadata={wkys_test_run:run,wkys_order:order.id,wkys_source_sha256:digest};
 const out={run,startedAt:new Date().toISOString(),steps:[]};const step=(name,x={})=>{out.steps.push({name,...x});console.log('PASS '+name);};
 let id=null;
 try{
  const doc=await provider(env,'/documents','POST',{test_mode:true,name:PREFIX+run,files:[{name:'implementation-agreement.html',file_base64:Buffer.from(html).toString('base64')}],recipients:[{id:'1',name:acceptance.signer_name,email:RECIPIENT}],with_signature_page:true,embedded_signing:true,allow_reassign:false,metadata,expires_in:14,reminders:false});
  id=doc.id;assert.ok(ownTestDocument(doc,run),'SIGNWELL_CREATE_NOT_TEST');
  const r=doc.recipients?.find(x=>x.email?.toLowerCase()===RECIPIENT);assert.ok(/^https:\/\//.test(r?.embedded_signing_url||''),'SIGNWELL_NO_SIGNING_URL');
  step('created test_mode document with embedded signing URL',{id});
  const back=await provider(env,'/documents/'+id);const proof=evidence(back,RECIPIENT);
  assert.equal(proof.id,id);assert.equal(proof.completed,false);assert.ok(ownTestDocument(back,run),'SIGNWELL_READBACK_NOT_TEST');
  assert.equal(back.metadata.wkys_source_sha256,digest);
  step('read back through production evidence(): test_mode, unsigned, same source hash',{status:proof.status});
  const {chromium}=await import('playwright');const browser=await chromium.launch();const signLog=[];out.signSteps=signLog;
  try{await signEmbedded(await browser.newPage(),r.embedded_signing_url,{log:x=>signLog.push(x)});}finally{await browser.close();}
  step('signed on SignWell\'s embedded page by the test signer',{steps:signLog.length});
  // Test mode allows 20 requests a minute: read every 6 s, at most 15 times.
  let done=null;for(let i=0;i<15&&!done;i++){await delay(6000);const d=await provider(env,'/documents/'+id);if(evidence(d,RECIPIENT).completed)done=d;}
  assert.ok(done,'SIGNWELL_NOT_COMPLETED');assert.ok(ownTestDocument(done,run),'SIGNWELL_COMPLETED_NOT_TEST');
  step('read back completed through production evidence()',{status:String(done.status).toLowerCase()});
  // SignWell answers 404 for a few seconds while the signed PDF is generated.
  let pdf=null;for(let i=0;i<8&&!pdf;i++){await delay(5000);pdf=await completedPdf(env,id).catch(()=>null);}
  assert.ok(pdf,'SIGNWELL_PDF_MISSING');
  step('signed PDF read through production completedPdf()',{bytes:pdf.length});
 }finally{
  if(id){
   const back=await provider(env,'/documents/'+id).catch(()=>null);
   if(ownTestDocument(back,run)){
    const d=await fetch('https://www.signwell.com/api/v1/documents/'+id,{method:'DELETE',headers:{'X-Api-Key':key}});
    out.deleteStatus=d.status;
    const gone=await fetch('https://www.signwell.com/api/v1/documents/'+id,{headers:{'X-Api-Key':key}});
    out.afterDeleteStatus=gone.status;
    // Cleanup only: a test document is not billed, so a refused delete is recorded, never the verdict.
    out.cleanup=d.ok&&gone.status===404?'deleted':'failed';
   }else out.cleanup='refused_not_own_document';
  }
  out.finishedAt=new Date().toISOString();out.passed=out.steps.length===5;
  const file=resolve(dir,'signwell-live-'+Date.now()+'.json');writeFileSync(file,JSON.stringify(out,null,1));console.log('Receipt: '+file);
  if(!out.passed)process.exitCode=1;
 }
}
if(import.meta.url==='file://'+process.argv[1])main().catch(e=>{console.error('SIGNWELL_LIVE_FAILED '+(e.code||e.name)+': '+String(e.message).slice(0,160));process.exitCode=1;});
