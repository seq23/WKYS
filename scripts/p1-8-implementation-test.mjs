// P1.8 source-level, offline acceptance. No DB/provider/browser acceptance claimed.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {sampleCases,previewSections,sectionsFor} from '../site/sample-preview.mjs';
import {schema,parseStructure,intakeFacts} from '../server/assessment-structure.mjs';
import {diagnosticContext,informationalTools} from '../assets/diagnostic-context.js';
import {scopes,buyers,allowedIntakeKeys,optionalIntakeQuestions,missingIntake} from '../assets/assessment-questions.js';
import {validateIntakeSafety} from '../server/assessment-qa.mjs';
import {modelRequest} from '../server/ai-providers.mjs';
import {publicationExport} from '../server/assessment-exports.mjs';
import {volumeText} from './volume-text.mjs';
import {fixturePublication} from './render-fixture-data.mjs';
import {blueprintFounder} from '../server/blueprint-founder.mjs';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';

// Version 4 (elevation, 6 Dec 2026) adds four required sections to new reports only; the 19 every report carries are unchanged.
assert.equal(schema.filter(x=>!x.optional&&x.since===1).length,19,'Contract must remain exactly 19 required sections in every version');
assert.deepEqual(schema.filter(x=>!x.optional&&x.since>1).map(x=>[x.heading,x.since]),[['Finished work',4],['What we would skip',4],['First five weeks',4],['For your situation',4],['Workflow card',5],['Growth moves',5]],'Version 4 adds exactly the four finishing sections; version 5 the R4c Workflow card and the G2 growth moves');
assert.deepEqual(schema.filter(x=>x.optional).map(x=>x.heading),['Suggested next workflows','Workflows we ranked but did not plan in detail','Sponsor memo'],'The only optional sections: suggestions under 3 workflows, the ranked list past 20, the D1 sponsor memo');
const root=resolve('public');
const home=readFileSync(resolve(root,'index.html'),'utf8');
const price=readFileSync(resolve(root,'ai-opportunity-assessment.html'),'utf8');
for(const page of [home,price])assert.match(page,/href="\/sample-blueprint"/);
// Public previews follow the frozen v7 design (12 Dec 2026), judged by meaning, never by a section count:
// the two volumes, the pages a buyer meets first, the AI system kit, team approval, fictional and blurred, and
// none of the earlier edition's removed sections. A personal-only sample leaves out the business-only sections.
const FROZEN=[[/plan on one page/i,'page 1'],[/setup[^<]{0,40}first 30 days/i,'setup then first 30 days'],[/finished work/i,'finished work'],[/daily dashboard/i,'dashboard'],[/expert lens/i,'expert-lens plans'],[/your AI system, from zero/i,'AI system kit'],[/the Workbook/i,'second volume']];
const OLD=/Conservative|Financial scenarios|payback|First five weeks|five-week|30\/60\/90|Bring Your Own AI|Answer-on-One-Page|Build specifications|AI workforce blueprint|advisory|setup file/i;
const previews=[['overview',resolve(root,'sample-blueprint.html')],...sampleCases.map(c=>[c.id,resolve(root,`sample-blueprint-${c.id}.html`)])];
for(const [id,p] of previews){
 assert.ok(existsSync(p),`Preview missing: ${p}`);
 const html=readFileSync(p,'utf8');
 for(const [re,what] of FROZEN)assert.match(html,re,`${id} preview shows ${what}`);
 assert.doesNotMatch(html,OLD,`${id} preview names a section the frozen design removed`);
 assert.doesNotMatch(html,/\b\d+[- ]sections?\b/i,`Public preview must not hardcode a section count: ${p}`);
 assert.match(html,/approved by our team before release/,'the preview says the team approves every Blueprint');assert.doesNotMatch(html,/AI QA/,"public copy never says how a Blueprint is made");
 assert.match(html,/Fictional example:/);
 assert.match(html,/class="sample-blur-line"/);
 assert.doesNotMatch(html,/<a[^>]+href="[^"]*sample-fixtures/);
 const c=sampleCases.find(x=>x.id===id);
 if(c)for(const s of previewSections){const shown=html.includes(`<h3>${s.title}</h3>`);assert.equal(shown,sectionsFor(c).includes(s),`${id}: ${s.title} ${shown?'shown':'missing'}`);}
}
{const personal=readFileSync(resolve(root,'sample-blueprint-personal-planning.html'),'utf8');
 assert.doesNotMatch(personal,/<h3>(Grow the business|Website kit|Marketing channels|Money you can keep)<\/h3>/,'a household sample shows no business-only section');
 assert.doesNotMatch(personal.replace(/\$1,500/g,''),/\$\d/,'the household sample shows no dollar figure besides the price');
 assert.match(readFileSync(resolve(root,'sample-blueprint-combined-executive.html'),'utf8'),/lanes?[^<]{0,80}apart|kept apart|never mixed/i,'the combined sample keeps the two lanes apart');}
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
// The owner note prints in the Blueprint volume only when one was written (P6: the note moved from the old PDF).
{const {pub,answers}=await fixturePublication(),note='Check operational ownership before expanding scope.';
 const without=await volumeText(pub,answers),withNote=await volumeText({...pub,owner_notes:note},answers);
 assert.equal(without.blueprint.includes('A note from our team'),false);
 assert.ok(withNote.blueprint.includes('A note from our team')&&withNote.blueprint.includes(note),'the note and its heading print');
 assert.equal(withNote.workbook.includes(note),false,'the note stays out of the workbook');}
const uuid='11111111-1111-4111-8111-111111111111',sha='a'.repeat(64),actions=[];
// P5: a batch item must have a clean review digest (zero flags), so the fixture revision carries complete writer records.
const cleanCandidate={client_id:uuid,revision:3,state:'ready_for_founder_review',intake:{budget_usd:'2000'},export_json:{report_sha256:sha,sections:{Notes:[{text:'TEST budget of $2,000'}]},evidence:[],
 render_records:{flags:[],asks_heard:[{ask:'TEST ask',landed:'Notes'}],money_rows:{printed:2,from_buyer:1},legal_lines:{fired:{},expected:[]}}}};
const rpc=async(name,args)=>{actions.push({name,args});if(name==='spry_blueprint_owner_allowed')return true;if(name==='spry_blueprint_get')return cleanCandidate;if(name==='spry_blueprint_approve_batch')return {count:args.p_items.length,released:args.p_release};throw Error('Unexpected RPC '+name);};
const run=(items,release)=>blueprintFounder({path:'admin/blueprints/batch',method:'POST',ownerRpc:rpc,serviceRpc:async(path,method,b)=>path.endsWith('/spry_blueprint_digest_put')?{digest_sha256:'b'.repeat(64),flag_count:b.p_content.blocking.length,cleared:false}:null,env:{},user:{},query:new URLSearchParams(),body:{items,release}});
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
