// P1.8 source-level, offline acceptance. No DB/provider/browser acceptance claimed.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {sampleCases,core19,v4Sections,previewSections} from '../site/sample-preview.mjs';
import {schema,parseStructure,intakeFacts} from '../server/assessment-structure.mjs';
import {diagnosticContext,informationalTools} from '../assets/diagnostic-context.js';
import {scopes,buyers,allowedIntakeKeys,optionalIntakeQuestions,missingIntake} from '../assets/assessment-questions.js';
import {validateIntakeSafety} from '../server/assessment-qa.mjs';
import {modelRequest} from '../server/ai-providers.mjs';
import {publicationExport,pdfExport} from '../server/assessment-exports.mjs';
import {blueprintFounder} from '../server/blueprint-founder.mjs';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';

// Version 4 (elevation, 6 Dec 2026) adds four required sections to new reports only; the 19 every report carries are unchanged.
assert.equal(schema.filter(x=>!x.optional&&x.since===1).length,19,'Contract must remain exactly 19 required sections in every version');
assert.deepEqual(schema.filter(x=>!x.optional&&x.since>1).map(x=>[x.heading,x.since]),[['Finished work',4],['What we would skip',4],['First five weeks',4],['For your situation',4]],'Version 4 adds exactly the four finishing sections');
assert.deepEqual(schema.filter(x=>x.optional).map(x=>x.heading),['Suggested next workflows','Workflows we ranked but did not plan in detail'],'The only optional sections: suggestions under 3 workflows, the ranked list past 20');
assert.deepEqual(core19,schema.filter(x=>!x.optional&&x.since===1).map(x=>x.heading));
assert.deepEqual(v4Sections,['Finished work','What we would skip','First five weeks','For your situation']);
assert.equal(previewSections.length,23,'Public previews cover all 23 v4 Blueprint sections');
assert.equal(sampleCases.length,4);
const root=resolve('public');
const home=readFileSync(resolve(root,'index.html'),'utf8');
const price=readFileSync(resolve(root,'ai-opportunity-assessment.html'),'utf8');
for(const page of [home,price])assert.match(page,/href="\/sample-blueprint"/);
const previews=[resolve(root,'sample-blueprint.html'),...sampleCases.map(c=>resolve(root,`sample-blueprint-${c.id}.html`))];
for(const p of previews){
 assert.ok(existsSync(p),`Preview missing: ${p}`);
 const html=readFileSync(p,'utf8');
 assert.equal((html.match(/class="sample-section-card"/g)||[]).length,previewSections.length,`Must preview all ${previewSections.length} sections: ${p}`);
 assert.doesNotMatch(html,/\b(19|23)[- ]sections?\b/i,`Public preview must not hardcode a section count: ${p}`);
 assert.match(html,/Bring Your Own AI implementation handoff/);
 assert.match(html,/approved by our team before release/,'the preview says the team approves every Blueprint');assert.doesNotMatch(html,/AI QA/,"public copy never says how a Blueprint is made");
 assert.match(html,/Fictional example:/);
 assert.match(html,/class="sample-blur-line"/);
 assert.doesNotMatch(html,/<a[^>]+href="[^"]*sample-fixtures/);
 for(const h of previewSections)assert.ok(html.includes(`<h3>${h}</h3>`),`Missing ${h}`);for(const h of schema.filter(x=>x.optional))assert.ok(!html.includes(`<h3>${h.heading}</h3>`),'previews do not show optional sections');
}
for(const c of sampleCases){const data=JSON.parse(readFileSync(`site/sample-fixtures/${c.id}/blueprint.json`,'utf8'));
 assert.equal(data.format,'structured');assert.equal(Object.keys(data.sections).length,18);assert.equal(data.report_sha256.length,64);
 const html=readFileSync(`public/sample-blueprint-${c.id}.html`,'utf8');
 assert.ok(html.length<data.report.length+15000,'Public preview must not reproduce the entire private sample report');
}
for(const scope of Object.keys(scopes))for(const tool of informationalTools){
 const c=diagnosticContext({scope,buyer:'unknown',tool});assert.equal(c.scope,scope);assert(c.boundaries.length>=3);assert(c.next);assert.equal(c.notCertification,true);
}
assert.throws(()=>diagnosticContext({scope:'unexpected',buyer:'owner',tool:informationalTools[0]}),/valid/);
const note='Please prioritize staff training, an auditable manual fallback and reliable handover; no production writes.';
const facts={...answersFixture,automation_scope:'business',buyer_family:'owner',customer_notes:note};
assert(allowedIntakeKeys(facts).has('customer_notes'));
assert(optionalIntakeQuestions(facts).some(([k])=>k==='customer_notes'));
assert.equal(intakeFacts(facts).customer_notes,note);
assert.equal(missingIntake({...answersFixture,customer_notes:''}).length,missingIntake(answersFixture).length,'An optional note must never block intake');
validateIntakeSafety(facts);
assert.throws(()=>validateIntakeSafety({...facts,customer_notes:'password: exampleSecret123'}),/CREDENTIAL_PATTERN/);
const doc=structureFixture(facts);
doc.sections['Executive summary'][0].fact_key='customer_notes';
doc.sections['Executive summary'][0].fact_quote='Please prioritize staff training';
assert.equal(parseStructure(JSON.stringify(doc),facts).sections['Executive summary'][0].fact_key,'customer_notes');
const clientJS=readFileSync('assets/funnel-client.js','utf8');
// Intake v2 (11 Dec 2026): the free-writing boxes (core, pack, final) replace the single notes box; the engine still reads
// them as customer_notes, a buyer-type change keeps them, and they never block.
{const {legacyProjection,normalizeIntakeV2,missingIntakeV2}=await import('../assets/intake-v2.js');
 const v=normalizeIntakeV2({c1:'owner',core_notes:'Please prioritize staff training',pack_notes:'Two sites',final_notes:'Busy in May'});
 const p=legacyProjection(v);for(const n of ['Please prioritize staff training','Two sites','Busy in May'])assert.ok(p.customer_notes.includes(n));
 const switched=normalizeIntakeV2({...v,c1:'solo'});assert.equal(switched.pack_notes,'Two sites','a type change keeps the notes');
 assert.ok(!missingIntakeV2(v).some(([k])=>/notes/.test(k)),'notes never block');
 assert.match(readFileSync('assets/intake-v2-form.js','utf8'),/top\(FINAL_NOTES\)/);}
const messages=[{role:'system',content:'Stable canonical system template. '.repeat(60)},{role:'user',content:"Only this fictional customer's data."}];
const anthropic=modelRequest({provider:'anthropic',model:'claude-example',key:'fixture-key'},messages);
const payload=JSON.parse(anthropic.options.body);
assert.equal(payload.system[0].cache_control.type,'ephemeral');
assert(!JSON.stringify(payload.system).includes('fictional customer'));
const another=modelRequest({provider:'anthropic',model:'claude-example',key:'fixture-key'},[{...messages[0]},{role:'user',content:'Another fictional customer.'}]);
assert.deepEqual(JSON.parse(another.options.body).system,payload.system,'Common prompt prefix is identical across customers');
const report='Executive summary\nFixture only.';
const withoutNotes=await publicationExport({report},{});
const withNotes=await publicationExport({report,owner_notes:'Check operational ownership before expanding scope.'},{});
assert(!Object.hasOwn(withoutNotes,'owner_notes'));
assert.equal(withNotes.owner_notes,'Check operational ownership before expanding scope.');
assert.equal(Buffer.from(pdfExport(withoutNotes)).toString('ascii').includes('(A note from our team)'),false);
assert.equal(Buffer.from(pdfExport(withNotes)).toString('ascii').includes('(A note from our team)'),true);
const uuid='11111111-1111-4111-8111-111111111111',sha='a'.repeat(64),actions=[];
const rpc=async(name,args)=>{actions.push({name,args});if(name==='spry_blueprint_owner_allowed')return true;if(name==='spry_blueprint_approve_batch')return {count:args.p_items.length,released:args.p_release};throw Error('Unexpected RPC '+name);};
const run=(items,release)=>blueprintFounder({path:'admin/blueprints/batch',method:'POST',ownerRpc:rpc,serviceRpc:()=>{},env:{},user:{},query:new URLSearchParams(),body:{items,release}});
const item={client_id:uuid,revision:3,report_sha256:sha,reviewed:true};
assert.deepEqual((await run([item],false)).batch,{count:1,released:false});
assert.deepEqual((await run([item],true)).batch,{count:1,released:true});
assert.equal(actions.filter(a=>a.name==='spry_blueprint_approve_batch').length,2);
await assert.rejects(run([{...item,reviewed:false}],true),/reviewed/);
await assert.rejects(run([item,item],true),/once/);
await assert.rejects(run([item],null),/Select 1/);
const sql=readFileSync('supabase/p1-8-human-review-and-batch.sql','utf8');
for(const symbol of ['spry_p18_human_publication_guard','spry_p18_human_approval_guard','spry_blueprint_approve_batch','spry_blueprint_note_save','spry_p18_owner_note_snapshot_immutable'])assert(sql.includes(symbol),`Missing migration guard: ${symbol}`);
console.log('P1.8: all-section v4 fictional previews, role/scope diagnostics, optional safe freeform notes, stable template caching, owner PDF note inclusion, authenticated batch API, SQL release guards: PASS (offline).');
