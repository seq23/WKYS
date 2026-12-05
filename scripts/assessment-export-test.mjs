import assert from 'node:assert/strict';
import {publicationExport,exportResponse} from '../server/assessment-exports.mjs';
import {hash} from '../server/commercial.mjs';
import {writeFileSync} from 'node:fs';
const report='Executive summary\nPrivate assessment (fixture).\n=HYPERLINK("https://example.com")';
const pub={report,report_sha256:await hash(report),published_at:'2026-11-30T00:00:00Z',proposal:''};
const data=await publicationExport(pub);assert.equal(data.report,report);assert.equal(data.format,'legacy_text');
await assert.rejects(publicationExport({...pub,report:'tampered'}),/integrity/);
await assert.rejects(exportResponse(pub,{},'html'),/Invalid/);
for(const format of ['pdf','xlsx','json']){const r=await exportResponse(pub,{},format);assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);assert.match(r.headers.get('content-disposition'),new RegExp('assessment\\.'+format));const b=Buffer.from(await r.arrayBuffer());if(format==='pdf')assert.equal(b.subarray(0,8).toString(),'%PDF-1.4');if(format==='xlsx')assert.equal(b.readUInt32LE(0),0x04034b50);if(format==='json')assert.equal(JSON.parse(b).report,report);if(process.env.EXPORT_FIXTURE_DIR)writeFileSync(process.env.EXPORT_FIXTURE_DIR+'/fixture.'+format,b);}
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
const verified=await publicationExport(structured,{});assert.equal(verified.format,'structured');assert.deepEqual(verified.financial_model,calculateFinancialModel(answers));
for(const mutate of [x=>x.sections['Executive summary'][0].strategy='Altered',x=>x.sections['Executive summary'][0].hidden='Hidden cell',x=>x.financial_model.scenarios[1].year_one_net_cash_cents=999999,x=>x.evidence.push({id:'fake',product:'Fake',price_lines:[]})]){const copy=structuredClone(structured);mutate(copy.export_json);await assert.rejects(publicationExport(copy,{}),/integrity/);}
for(const format of ['pdf','xlsx','json']){const r=await exportResponse(structured,{},format);const b=Buffer.from(await r.arrayBuffer());if(format==='json'){const j=JSON.parse(b);assert.equal(j.report,structuredReport);assert.match(j.report,/東京 and 😀/);assert.equal(j.financial_model.scenarios[1].year_one_net_cash_cents,-400000);}if(process.env.EXPORT_FIXTURE_DIR)writeFileSync(process.env.EXPORT_FIXTURE_DIR+'/structured.'+format,b);}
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
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SPRY_FUNNEL_SERVICE_KEY:'fixture-service-key'};
let member=true,tier='assessment',status='published',publication=structured,reads=0;
const originalFetch=globalThis.fetch;
try {
 globalThis.fetch=async(url,opts)=>{const u=new URL(url),p=u.pathname;if(p.endsWith('/auth/v1/user'))return Response.json({id:user,email:'fixture@example.com'});if(p.endsWith('/spry_founders'))return Response.json([]);if(p.endsWith('/spry_memberships'))return Response.json(member?[{client_id:client,user_id:user}]:[]);if(p.endsWith('/spry_clients'))return Response.json([{id:client,service_tier:tier}]);if(p.endsWith('/spry_assessments'))return Response.json([{client_id:client,status,answers}]);if(p.endsWith('/spry_assessment_publications')){reads++;assert.equal(u.searchParams.get('client_id'),'eq.'+client);assert.equal(new Headers(opts.headers).get('Authorization'),'Bearer mock.jwt.value');return Response.json(publication?[publication]:[]);}throw Error('Unexpected '+p);};
 const run=(format='json',auth=true,id=client)=>onRequest({request:new Request('https://wekeepyouspry.com/api/funnel/assessment/export?'+new URLSearchParams({client:id,format}),{headers:auth?{Authorization:'Bearer mock.jwt.value'}:{}}),env,params:{path:['assessment','export']}});
 assert.equal((await run('json',false)).status,401);assert.equal(reads,0);
 member=false;assert.equal((await run('decision-zip')).status,404);assert.equal((await run()).status,404);assert.equal(reads,0);member=true;
 tier='suspended';assert.equal((await run()).status,404);assert.equal(reads,0);tier='assessment';
 status='review';assert.equal((await run('leadership-pptx')).status,404);assert.equal((await run()).status,404);assert.equal(reads,0);status='published';
 assert.equal((await run('json',true,'bad')).status,400);assert.equal(reads,0);
 for(const format of ['json','pdf','xlsx','decision-zip','leadership-pptx']){const r=await run(format);assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);}
 assert.equal((await run('html')).status,400);
 publication=null;assert.equal((await run()).status,404);
}finally{globalThis.fetch=originalFetch;}
console.log('Export route: authenticated membership, suspension, draft denial, user-scoped publication reads and all five formats.');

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
const historicalDoc=structuredClone(citedDoc);historicalDoc.sections['Cost assumptions'][0].setup_cost='E1: Plan USD 20 per month';historicalDoc.sections['Cost assumptions'][0].recurring_cost='Unknown';const historicalReport=attachFinancialModel(renderStructure(historicalDoc),answers,{draft:true})+researchAppendix([evidenceRow],historicalDoc.sections);const historicalHash=await hash(historicalReport);
const historical={...citedPublication,report:historicalReport,report_sha256:historicalHash,export_json:{...citedPublication.export_json,report_sha256:historicalHash,sections:historicalDoc.sections}};assert.equal((await publicationExport(historical,answers)).evidence_claims[0].basis_matches_field,false);
console.log('Approved evidence-only export and historical pricing-basis compatibility passed.');

// PDF fallback is explicitly disclosed, and marked content preserves original Unicode.
const {unsupportedPdfCodepoints,pdfExport}=await import('../server/assessment-exports.mjs');
assert.deepEqual(unsupportedPdfCodepoints('café — 東京 😀'),['U+1F600','U+4EAC','U+6771']);
const unicodePdf=Buffer.from(pdfExport({...data,report:'東京 😀',proposal:''})).toString('ascii');
assert.match(unicodePdf,/PDF visual coverage is limited/);
assert.match(unicodePdf,/ActualText <FEFF67714EAC0020D83DDE00>/);
assert.match(unicodePdf,/\[U\+6771\]/);
await assert.rejects(publicationExport({...pub,proposal:'changed',proposal_sha256:await hash('approved')}),/Proposal integrity/);
await assert.rejects(publicationExport({...pub,proposal:'x'.repeat(45001)}),/export limit/);

assert.deepEqual(unsupportedPdfCodepoints('cafe\u0301'),[]);
assert.match(Buffer.from(pdfExport({...data,report:'cafe\u0301',proposal:''})).toString('ascii'),/ActualText <FEFF00630061006600650301>/);

// English-first visual coverage and approved branding; literal backslashes in
// reports must survive, and the separator must not create a false warning.
const englishPdf=Buffer.from(pdfExport({...data,report:'Executive summary\nCafé — client’s plan',proposal:'Configure the approved workflow.'})).toString('ascii');
assert.match(englishPdf,/SPRY AI Blueprint/);
assert.doesNotMatch(englishPdf,/PDF visual coverage is limited/);
assert.deepEqual(unsupportedPdfCodepoints('Café — client’s plan\n'),[]);

// A single pathological grapheme must not overflow the printable width.
const cluster='a'+'\u0301'.repeat(100);
const clusterPdf=Buffer.from(pdfExport({...data,report:cluster,proposal:''})).toString('ascii');
const spans=[...clusterPdf.matchAll(/ActualText <FEFF([0-9A-F]+)>/g)].map(m=>m[1]);
const clusterHex=Array.from(cluster,c=>c.charCodeAt(0).toString(16).padStart(4,'0')).join('').toUpperCase();
assert.ok(spans.join('').includes(clusterHex));
assert.ok(!spans.includes(clusterHex));
// Stored XML in the uncompressed workbook exposes row height directly.
const {workbookExport}=await import('../server/assessment-exports.mjs');
const tallWorkbook=Buffer.from(workbookExport({...data,report:'Long text '.repeat(70),proposal:''})).toString('utf8');
assert.match(tallWorkbook,/<row r="2" ht="(?:[5-9][0-9]|[1-4][0-9]{2})" customHeight="1">/);

// Financial minus is visually rendered as a hyphen while ActualText preserves the source.
assert.deepEqual(unsupportedPdfCodepoints("−$3,900"),[]);
const minusPdf=Buffer.from(pdfExport({...data,report:"−$3,900",proposal:""})).toString("ascii");
assert.match(minusPdf,/ActualText <FEFF221200240033002C003900300030>/);
assert.doesNotMatch(minusPdf,/PDF visual coverage is limited/);
