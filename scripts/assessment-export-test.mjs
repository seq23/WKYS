import assert from 'node:assert/strict';
import {publicationExport,exportResponse,withoutReturns,RETIRED_FORMATS} from '../server/assessment-exports.mjs';
import {captureRender} from './volume-text.mjs';
import {shownText} from '../server/render-records.mjs';
import {hash} from '../server/commercial.mjs';
import {writeFileSync} from 'node:fs';
const report='Executive summary\nPrivate assessment (fixture).\n=HYPERLINK("https://example.com")';
const pub={report,report_sha256:await hash(report),published_at:'2026-11-30T00:00:00Z',proposal:''};
const data=await publicationExport(pub);assert.equal(data.report,report);assert.equal(data.format,'legacy_text');
await assert.rejects(publicationExport({...pub,report:'tampered'}),/integrity/);
await assert.rejects(exportResponse(pub,{},'html'),/Invalid/);
for(const format of RETIRED_FORMATS)await assert.rejects(exportResponse(pub,{},format),e=>e.status===410,'retired '+format+' answers 410');
for(const format of ['json']){const r=await exportResponse(pub,{},format);assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);assert.match(r.headers.get('content-disposition'),new RegExp('assessment\\.'+format));const b=Buffer.from(await r.arrayBuffer());assert.equal(JSON.parse(b).report,report);if(process.env.EXPORT_FIXTURE_DIR)writeFileSync(process.env.EXPORT_FIXTURE_DIR+'/fixture.'+format,b);}
console.log('Assessment export smoke: format headers, exact legacy text, tamper rejection, unsupported format rejection, private cache policy.');

// Representative structured publication, financial values and snapshot tampering.
const {structureFixture,answersFixture}=await import('./assessment-structure-fixture.mjs');
const {renderStructure}=await import('../server/assessment-structure.mjs');
const {attachFinancialModel}=await import('../server/assessment-financial.mjs');
const {calculateFinancialModel}=await import('../assets/assessment-financial.js');
const answers={...answersFixture,finance_total_hours_week:'100',finance_eligible_hours_week:'40',finance_hourly_value_usd:'50',finance_avoidable_cash_month_usd:'2000',finance_setup_usd:'10000',finance_recurring_usd:'500'};
const doc=structureFixture(answers);
doc.sections['Executive summary'][0].strategy='Prepare draft invoices — café, 東京 and 😀';
const structuredReport=attachFinancialModel(renderStructure(doc),answers,{draft:true});
const digest=await hash(structuredReport);
const structured={report:structuredReport,report_sha256:digest,published_at:pub.published_at,proposal:'Approved sample implementation scope.',export_json:{version:1,report_sha256:digest,sections:doc.sections,financial_model:calculateFinancialModel(answers),evidence:[]}};
const verified=await publicationExport(structured,{});assert.equal(verified.format,'structured');assert.deepEqual(verified.financial_model,withoutReturns(calculateFinancialModel(answers)),'the export carries the model without ROI or payback');
for(const mutate of [x=>x.sections['Executive summary'][0].strategy='Altered',x=>x.sections['Executive summary'][0].hidden='Hidden cell',x=>x.financial_model.scenarios[1].year_one_net_cash_cents=999999,x=>x.evidence.push({id:'fake',product:'Fake',price_lines:[]})]){const copy=structuredClone(structured);mutate(copy.export_json);await assert.rejects(publicationExport(copy,{}),/integrity/);}
for(const format of ['json','plan-tracker']){const r=await exportResponse(structured,{},format);const b=Buffer.from(await r.arrayBuffer());if(format==='plan-tracker')assert.equal(b.readUInt32LE(0),0x04034b50);if(format==='json'){const j=JSON.parse(b);assert.equal(j.report,structuredReport);assert.match(j.report,/東京 and 😀/);assert.equal(j.financial_model.scenarios[1].year_one_net_cash_cents,-400000);}if(process.env.EXPORT_FIXTURE_DIR)writeFileSync(process.env.EXPORT_FIXTURE_DIR+'/structured.'+format,b);}
console.log('Structured export: immutable snapshot reconstruction, financial tamper rejection, exact Unicode JSON, hidden field rejection.');
// Unavailable financial scenarios must not contain fabricated metadata.
const incompleteAnswers={...answersFixture};
const incompleteReport=attachFinancialModel(renderStructure(doc),incompleteAnswers,{draft:true});
const incompleteHash=await hash(incompleteReport);
const incomplete={...structured,report:incompleteReport,report_sha256:incompleteHash,export_json:{...structured.export_json,report_sha256:incompleteHash,financial_model:calculateFinancialModel(incompleteAnswers)}};
assert.equal((await publicationExport(incomplete,incompleteAnswers)).financial_model.status,'incomplete');
for(const mutate of [m=>m.missing=[],m=>m.currency='EUR',m=>m.errors=[{field:'fake',message:'Unapproved claim'}],m=>m.extra='Hidden metadata',m=>m.status='invalid']){const copy=structuredClone(incomplete);mutate(copy.export_json.financial_model);await assert.rejects(publicationExport(copy,incompleteAnswers),/integrity/);}
await assert.rejects(publicationExport(incomplete,answers),/integrity/);
console.log('Non-ready financial snapshots: canonical metadata enforcement and changed intake rejection.');
// Exercise actual customer route, including negative authorization and publication state.
const {onRequest}=await import('../functions/api/funnel/[[path]].js');
const client='11111111-1111-4111-8111-111111111111',user='22222222-2222-4222-8222-222222222222';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SPRY_FUNNEL_SERVICE_KEY:'fixture-service-key',BLUEPRINT_RENDER:captureRender()};
let member=true,tier='assessment',status='published',publication=structured,reads=0;
// PD144/PD66 (server/restore-gate.mjs): the restore guard answer and the download receipts the route records.
let gate={state:'clean'},downloads=0,receiptStatus=200;
const p7=p=>p.endsWith('/rpc/spry_restore_gate')?(typeof gate==='number'?new Response('{}',{status:gate}):Response.json(gate)):p.endsWith('/rpc/spry_record_download')?(receiptStatus===200?(downloads++,Response.json({downloads})):new Response('{}',{status:receiptStatus})):null;
const originalFetch=globalThis.fetch;
try {
 globalThis.fetch=async(url,opts)=>{const u=new URL(url),p=u.pathname;{const r7=p7(p);if(r7)return r7;}if(p.endsWith('/auth/v1/user'))return Response.json({id:user,email:'fixture@example.com'});if(p.endsWith('/spry_founders'))return Response.json([]);if(p.endsWith('/spry_memberships'))return Response.json(member?[{client_id:client,user_id:user}]:[]);if(p.endsWith('/spry_clients'))return Response.json([{id:client,service_tier:tier}]);if(p.endsWith('/spry_assessments'))return Response.json([{client_id:client,status,answers}]);if(p.endsWith('/spry_assessment_publications')){reads++;assert.equal(u.searchParams.get('client_id'),'eq.'+client);assert.equal(new Headers(opts.headers).get('Authorization'),'Bearer mock.jwt.value');return Response.json(publication?[publication]:[]);}throw Error('Unexpected '+p);};
 const run=(format='json',auth=true,id=client)=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/assessment/export?'+new URLSearchParams({client:id,format}),{headers:auth?{Authorization:'Bearer mock.jwt.value'}:{}}),env,params:{path:['assessment','export']}});
 assert.equal((await run('json',false)).status,401);assert.equal(reads,0);
 member=false;assert.equal((await run('blueprint-pdf')).status,404);assert.equal((await run()).status,404);assert.equal(reads,0);member=true;
 tier='suspended';assert.equal((await run()).status,404);assert.equal(reads,0);tier='assessment';
 status='review';assert.equal((await run('leadership-slides')).status,404);assert.equal((await run()).status,404);assert.equal(reads,0);status='published';
 assert.equal((await run('json',true,'bad')).status,400);assert.equal(reads,0);
 // PD66: once the files are deleted nothing is re-rendered from any copy, in any format, and the portal shows the date.
 {const kept=publication;publication={...structured,report:'[Deleted when the download window closed]',export_json:null,files_deleted_at:'2026-12-01T15:00:00Z'};
  for(const f of ['json','blueprint-pdf','workbook-pdf','handoff-zip','llm-handoff','plan-tracker','leadership-slides']){const r=await run(f);assert.equal(r.status,410,f);const err=(await r.json()).error;assert.match(err,/deleted from the live system; backup copies expire within 7 days/,f);assert.doesNotMatch(err,/from our systems/,f);}
  const view=await (await onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/assessment?client='+client,{headers:{Authorization:'Bearer mock.jwt.value'}}),env,params:{path:['assessment']}})).json();
  assert.equal(view.files_deleted_at,'2026-12-01T15:00:00Z');assert.equal(view.report,'');assert.deepEqual(view.delivery_files,[],'deleted files: no download buttons');
  publication=kept;}
 for(const format of ['json','blueprint-pdf','workbook-pdf','plan-tracker','leadership-slides','handoff-zip']){const r=await run(format);assert.equal(r.status,200,format);assert.match(r.headers.get('cache-control'),/no-store/);}
 for(const format of RETIRED_FORMATS)assert.equal((await run(format)).status,410,'retired '+format);
 assert.equal((await run('html')).status,400);
 // PD66/PD68: each served download is recorded once; a refused one never is; a failed receipt never blocks the file.
 {downloads=0;assert.equal((await run('json')).status,200);assert.equal(downloads,1);assert.equal((await run('html')).status,400);assert.equal(downloads,1);
  receiptStatus=500;assert.equal((await run('json')).status,200,'a failed receipt still serves');receiptStatus=404;assert.equal((await run('json')).status,200,'receipts not migrated still serve');receiptStatus=200;}
 // PD144: after a restore nothing is served until the deletion log is re-applied. Unreadable identity or a failed check
 // refuses (503) before the publication is read; a repurge that just ran asks for a reload; not migrated serves as today.
 {const view=()=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/assessment?client='+client,{headers:{Authorization:'Bearer mock.jwt.value'}}),env,params:{path:['assessment']}});
  for(const [g,code] of [[{state:'unknown'},503],[null,503],[500,503],[{state:'repurged',checked:1,reerased:1,keys_destroyed:1},409],[404,200],[{state:'clean'},200]]){
   gate=g;const before=reads;downloads=0;
   const r=await run('blueprint-pdf');assert.equal(r.status,code,'export with gate '+JSON.stringify(g));
   if(code!==200){assert.equal(reads,before,'nothing read before the gate allows it');assert.equal(downloads,0);}
   assert.equal((await view()).status,code,'portal view with gate '+JSON.stringify(g));
  }
  gate={state:'clean'};}
 publication=null;assert.equal((await run()).status,404);
}finally{globalThis.fetch=originalFetch;}
console.log('Export route: authenticated membership, suspension, draft denial, user-scoped publication reads, the current formats served and the retired ones refused.');

// Notices (design v7 R4: the 11 notices from server/line-sets.mjs replace the six v6 blocks): TEST100 is named only on a
// TEST100 order. A paid order omits it; a failed contact or order read keeps it (the legal text wins over a cleaner page).
{
 const {line}=await import('../server/line-sets.mjs');const notice11=line('notice_11').split(' {release date}')[0].replace(', Blueprint ID and contact',' and contact');// this publication has no Blueprint ID
 const test100='A complimentary Blueprint carries no refund or $1,500 credit.';
 const flat=t=>t.replace(/\s+/g,' ');
 let order='paid',orderReads=0,amount=150000;
 globalThis.fetch=async(url)=>{const p=new URL(url).pathname;{const r7=p7(p);if(r7)return r7;}if(p.endsWith('/auth/v1/user'))return Response.json({id:user,email:'fixture@example.com'});if(p.endsWith('/spry_founders'))return Response.json([]);if(p.endsWith('/spry_memberships'))return Response.json([{client_id:client,user_id:user}]);if(p.endsWith('/spry_clients'))return Response.json([{id:client,service_tier:'assessment'}]);if(p.endsWith('/spry_assessments'))return Response.json([{client_id:client,status:'published',answers}]);if(p.endsWith('/spry_assessment_publications'))return Response.json([structured]);
  if(p.endsWith('/spry_contacts'))return Response.json([{id:'33333333-3333-4333-8333-333333333333',company:'Fixture Co'}]);
  if(p.endsWith('/spry_orders')){orderReads++;assert.match(new URL(url).searchParams.get('select'),/(^|,)amount(,|$)/,'the order read asks what was paid');if(order==='down')return new Response('down',{status:503});return Response.json([{blueprint_test_promotion_id:order==='test100'?'promo_Fixture1':null,amount:order==='test100'?0:amount}]);}throw Error('Unexpected '+p);};
 let whole="";const legal=async()=>{const r=await onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/assessment/export?'+new URLSearchParams({client,format:'blueprint-pdf'}),{headers:{Authorization:'Bearer mock.jwt.value'}}),env,params:{path:['assessment','export']}});assert.equal(r.status,200);const text=flat(shownText(env.BLUEPRINT_RENDER.html)),at=text.lastIndexOf('Important notices');assert.ok(at>0,"the notices section prints");whole=text;return text.slice(at);};
 try{
  const paid=await legal();assert.ok(orderReads>0,'the route reads the order');assert.ok(paid.includes(notice11)&&paid.includes('Fixture Co'),'paid: the notices print, filled');assert.ok(!paid.includes('TEST100'),'paid order: no TEST100 on the notices pages');
  // The closing page names the $1,500 credit only to an order that paid the full price (blueprint-html.mjs).
  const left='leaves $8,500 to pay';assert.ok(whole.includes(left),'full price: the credit and what is left');
  amount=135000;await legal();assert.ok(whole.includes('what you paid for this Blueprint can count toward it')&&!whole.includes(left),'discounted order: no amount');amount=150000;
  order='test100';const comp=await legal();assert.ok(whole.includes('SPRY AI Transformation')&&!whole.includes(left)&&!whole.includes('paid for this Blueprint'),'TEST100: the offer, no credit claim');assert.ok(comp.includes(test100),'TEST100 order: the TEST100 line prints');
  order='down';const unknown=await legal();assert.ok(whole.includes('SPRY AI Transformation')&&!whole.includes(left)&&!whole.includes('paid for this Blueprint'),'failed order read: the offer, no credit claim');assert.ok(unknown.includes(test100),'failed order read: the TEST100 line is kept');
  // Notice 7 by trade travels the route: only a publication saved with the wording edition drops the gas words.
  order='paid';answers.c1b='accounting';const gas="your gas utility's guidance";
  try{const old=await legal();assert.ok(old.includes(gas),'published before the edition: word for word');
   structured.export_json.wording_edition=2;const local=await legal();assert.ok(local.includes('check them against your local code')&&!local.includes(gas),'new Blueprint, accounting: local code');
  }finally{delete answers.c1b;delete structured.export_json.wording_edition;}
 }finally{globalThis.fetch=originalFetch;}
 console.log('Notices: printed and filled on the real export route; TEST100 only on a TEST100 order or an unread order.');}

// Newly published unavailable models remain reproducible after intake changes.
const {financialInputSnapshot}=await import('../server/assessment-financial.mjs');
const frozen=structuredClone(incomplete);frozen.export_json.financial_inputs=financialInputSnapshot(incompleteAnswers);
assert.equal((await publicationExport(frozen,answers)).financial_model.status,'incomplete');
const invalidAnswers={...answers,finance_hourly_value_usd:'not a number'};
const invalidReport=attachFinancialModel(renderStructure(doc),invalidAnswers,{draft:true});const invalidHash=await hash(invalidReport);
const invalid={...structured,report:invalidReport,report_sha256:invalidHash,export_json:{...structured.export_json,report_sha256:invalidHash,financial_model:calculateFinancialModel(invalidAnswers),financial_inputs:financialInputSnapshot(invalidAnswers)}};
assert.equal((await publicationExport(invalid,answers)).financial_model.status,'invalid');assert.equal(invalid.export_json.financial_inputs.finance_hourly_value_usd,'invalid');
for(const mutate of [x=>x.finance_hourly_value_usd='50.00',x=>x.extra='hidden',x=>x.finance_setup_usd='10000']){const copy=structuredClone(invalid);mutate(copy.export_json.financial_inputs);await assert.rejects(publicationExport(copy,answers),/integrity/);}
console.log('Frozen financial input snapshots: incomplete and invalid models independent of later intake, noncanonical and hidden input rejection.');
// The evidence map is derived from the approved text. Unprinted raw excerpts
// and arbitrary metadata in the snapshot must not reach customers.
const {researchAppendix}=await import('../server/assessment-research.mjs');
const {catalog}=await import('../server/commercial.mjs');
const citedDoc=structureFixture(answers);citedDoc.sections['Cost assumptions'][0].recurring_cost='E1: Plan USD 20 per month';
const evidenceRow={id:'E1',product:'Google Workspace',source_url:catalog['Google Workspace'],checked_at:pub.published_at,evidence_hash:await hash('fixture source'),excerpt:'Unprinted source excerpt',price_lines:['Plan USD 20 per month'],capability_lines:[]};
const citedReport=attachFinancialModel(renderStructure(citedDoc),answers,{draft:true})+researchAppendix([evidenceRow],citedDoc.sections);const citedHash=await hash(citedReport);
const citedPublication={...structured,report:citedReport,report_sha256:citedHash,export_json:{...structured.export_json,report_sha256:citedHash,sections:citedDoc.sections,evidence:[{...evidenceRow,hidden:'Not approved'}]}};
const citedExport=await publicationExport(citedPublication,answers);assert.equal(citedExport.evidence_claims.length,1);assert.equal(citedExport.evidence_claims[0].basis,'recurring');assert.equal(citedExport.evidence[0].excerpt,undefined);assert.equal(citedExport.evidence[0].hidden,undefined);
// The export takes as many lines a row as research records (limits), and not one more.
{const {limits}=await import('../server/assessment-research.mjs');
 for(const field of ['price_lines','capability_lines']){const max=field==='price_lines'?limits.priceLines:limits.capabilityLines;
  const withLines=async n=>{const row={...evidenceRow,...(field==='capability_lines'?{price_lines:['Plan USD 20 per month']}:{}),[field]:Array.from({length:n},(_,i)=>field==='price_lines'?(i?'Plan '+(i+1)+' USD 20 per month':'Plan USD 20 per month'):'The plan includes invoice export number '+(i+1))};const report=attachFinancialModel(renderStructure(citedDoc),answers,{draft:true})+researchAppendix([row],citedDoc.sections),h=await hash(report);
   return publicationExport({...citedPublication,report,report_sha256:h,export_json:{...citedPublication.export_json,report_sha256:h,evidence:[row]}},answers);};
  assert.equal((await withLines(max)).evidence[0][field].length,max);
  await assert.rejects(withLines(max+1),/Structured publication integrity/);
 }}
const historicalDoc=structuredClone(citedDoc);historicalDoc.sections['Cost assumptions'][0].setup_cost='E1: Plan USD 20 per month';historicalDoc.sections['Cost assumptions'][0].recurring_cost='Unknown';const historicalReport=attachFinancialModel(renderStructure(historicalDoc),answers,{draft:true})+researchAppendix([evidenceRow],historicalDoc.sections);const historicalHash=await hash(historicalReport);
const historical={...citedPublication,report:historicalReport,report_sha256:historicalHash,export_json:{...citedPublication.export_json,report_sha256:historicalHash,sections:historicalDoc.sections}};assert.equal((await publicationExport(historical,answers)).evidence_claims[0].basis_matches_field,false);
// The Workbook lists the vendor pages the plan cites, and no volume prints an evidence ID (P6, carried from the old PDF).
{const {volumeText}=await import('./volume-text.mjs'),v=await volumeText(citedPublication,answers);
 assert.ok(v.workbook.includes('Sources we checked')&&v.volumes.workbook.outline.some(o=>o.title==='Sources we checked'),'the Workbook lists its sources');
 assert.ok(!/\bE\d+\b/.test(v.blueprint+' '+v.workbook),'no evidence ID prints: '+((v.blueprint+' '+v.workbook).match(/.{0,50}\bE\d+\b.{0,30}/)||[''])[0]);}
console.log('Approved evidence-only export and historical pricing-basis compatibility passed.');

await assert.rejects(publicationExport({...pub,proposal:'changed',proposal_sha256:await hash('approved')}),/Proposal integrity/);
await assert.rejects(publicationExport({...pub,proposal:'x'.repeat(45001)}),/export limit/);
// The volumes are HTML printed by Chromium (P6): accented, CJK, emoji and minus-sign text reaches the page unchanged.
{const {fixturePublication}=await import('./render-fixture-data.mjs'),{volumeText}=await import('./volume-text.mjs');
 const odd='Prepare draft invoices — cafe\u0301, café, 東京 and 😀, −$3,900';
 const {pub:up,answers:ua}=await fixturePublication({mutate:d=>{d.sections['Executive summary'][0].strategy=odd;return d;}});
 assert.ok((await volumeText(up,ua)).blueprint.includes(odd),'the text prints exactly as written');}

// The acceptance harness's local server never refuses a body the real route takes (paid read 10 Dec 2026: p2 and p5
// were written and checked, then the harness's 120,000-byte cap answered 413 to a 126-212 KB founder edit).
{const {readFileSync}=await import('node:fs');
 const route=readFileSync(new URL('../functions/api/funnel/[[path]].js',import.meta.url),'utf8'),harness=readFileSync(new URL('./p0-local-payment-acceptance.mjs',import.meta.url),'utf8');
 const routeMax=Math.max(...[...route.matchAll(/boundedText\(request,[^;]*?\?(\d{5,}):(\d{5,})\)/g)].flatMap(m=>[Number(m[1]),Number(m[2])]));
 const harnessMax=Number(/if\(n>(\d+)\)\{replyHTTP\(res,413/.exec(harness)?.[1]);
 assert.ok(routeMax>=340000&&harnessMax>=routeMax,`harness body cap ${harnessMax} is below the route's ${routeMax}`);
 console.log('Harness body cap covers the route\'s largest body.');}

// A publication printed with the earlier words ("public pricing page", "week 1 measures them") still downloads: the
// check accepts every wording ever printed, and nothing else.
{
 const priced={...evidenceRow,provenance:{version:4,source_type:'dated_price_list',origin:new URL(evidenceRow.source_url).origin}};
 const body=attachFinancialModel(renderStructure(citedDoc),answers,{draft:true});
 const status=async page=>{const report=body+researchAppendix([priced],citedDoc.sections,page);const digest=await hash(report);
  try{return (await exportResponse({report,report_sha256:digest,published_at:'2026-12-06T02:30:00Z',proposal:'',export_json:{version:1,report_sha256:digest,sections:citedDoc.sections,financial_model:calculateFinancialModel(answers),evidence:[priced]}},answers,'json')).status;}catch(e){return e.status;}};
 for(const page of ['public page','public pricing page'])assert.equal(await status(page),200,'published with "'+page+'" downloads');
 assert.equal(await status('private page'),409,'words we never printed are refused');}
