// Paid TEST batch on b4cdbc9 (11 Dec 2026). Each finding, reproduced from the saved outputs
// (~/Work/wkys-test-blueprints/2026-12-05/attempts/on-b4cdbc9, synthetic TEST buyers only) through the real code path.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {structurePrompt,situationCounts,SITUATION_KINDS,SITUATION} from '../server/assessment-structure.mjs';
import {admissionCode,executeAssessmentJob} from '../server/assessment-jobs.mjs';
import {HttpError} from '../server/funnel.mjs';
import {advancedDraft} from '../server/automation.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {answersFixture,multiAnswersFixture,structureFixture,structureFixtureV3,writerReply,asEdits,isEditorCall} from './assessment-structure-fixture.mjs';
import {implementationProposal} from '../server/implementation-proposal.mjs';
import {parseReview} from '../server/assessment-review.mjs';
import {modelRequest,REVIEW_MAX_OUTPUT} from '../server/ai-providers.mjs';
import {assessmentModel} from '../server/assessment-metering.mjs';
import {missingModule} from './e2e/failure-site.mjs';
import {harnessPackages,missingPackages} from './e2e/deps-preflight.mjs';
import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ownerProposalText,extractCustomerOwner} from './e2e/owner-proposal.mjs';
import {profileAnswers,profileById} from './activation/p0-quality-profiles.mjs';

import {ADMISSION_REFUSALS,refusalKey,repairableRefusal} from '../server/assessment-jobs.mjs';
import {renderedFindings} from '../server/blueprint-buyer-read.mjs';
import {costCitation,priceListRow} from '../server/assessment-research.mjs';
import {priceListEntry} from '../server/vendor-prices.mjs';
import {writeBlueprint,SAME_FACTS_RULE} from '../server/blueprint-writer.mjs';
import {tradeoffRows} from '../server/blueprint-html.mjs';
import {volumeText} from './volume-text.mjs';
import {fixturePublication} from './render-fixture-data.mjs';
import {renderStructure,FINISHED,schema} from '../server/assessment-structure.mjs';
import {customerProposalText} from '../server/implementation-proposal.mjs';
import {ownerQaWithRepair} from './e2e/owner-proposal.mjs';
import {qaPrompt} from '../server/assessment-qa.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';

const CATCH_ALL='QUALITY_OR_PROCESSING_FAILURE';
const pass='{"version":1,"verdict":"pass","findings":[]}';

// p1 solo, the code: "For your situation needs 1 to 2 tonight records for a solo buyer, got 3" (digits after the heading)
// reached the job as the catch-all. It is named by the rule now, and the number never rides in the code.
{const p1='Structured assessment: For your situation needs 1 to 2 tonight records for a solo buyer, got 3';
 const code=admissionCode(new HttpError(502,p1));
 assert.match(code,/^STRUCTURE_FOR_YOUR_SITUATION_NEEDS/,'named by its heading and rule: '+code);assert.doesNotMatch(code,/\d/);
 // ...and it reaches the job's receipt as that code (executeAssessmentJob is the path every paid draft ends on).
 const receipts=[],job={id:'11111111-1111-4111-8111-111111111111',lease_id:'22222222-2222-4222-8222-222222222222',kind:'assessment_draft'};
 const call=async(path,method,b)=>{if(path.endsWith('/spry_begin_assessment_job'))return {answers:answersFixture};if(path.endsWith('/spry_finish_assessment_job')){receipts.push(b);return 'failed';}throw Error('unexpected '+path);};
 await executeAssessmentJob({},call,job,async()=>{throw new HttpError(502,p1);});
 assert.equal(receipts.at(-1).p_code,code);assert.equal(receipts.at(-1).p_outcome,'failed');}

// Structural: every refusal our server code can raise (need(), fail(), new HttpError() with a literal message) is named,
// never the catch-all. A ${value} slot is filled with a number, a quoted text and a plain word in turn, so neither shape
// a value takes can turn a refusal into the catch-all.
{const files=readdirSync(new URL('../server/',import.meta.url)).filter(f=>f.endsWith('.mjs'));
 const prefixed=new Set();const messages=[];
 for(const f of files){const src=readFileSync(new URL('../server/'+f,import.meta.url),'utf8');
  if(/const fail=message=>need\(false,\d{3},'Structured assessment: '\+message\)/.test(src))prefixed.add(f);
  const lit=`('(?:[^'\\\\\\n]|\\\\.)*'|\`(?:[^\`\\\\]|\\\\.)*\`)`;
  for(const m of src.matchAll(new RegExp(`\\bneed\\([^;]*?,\\s*\\d{3}\\s*,\\s*${lit}`,'g')))messages.push([f,m[1]]);
  for(const m of src.matchAll(new RegExp(`new HttpError\\(\\s*[\\w?:]+\\s*,\\s*${lit}`,'g')))messages.push([f,m[1]]);
  if(prefixed.has(f))for(const m of src.matchAll(new RegExp(`\\bfail\\(\\s*${lit}`,'g')))messages.push([f,"'Structured assessment: '+"+m[1]]);}
 assert.ok(messages.length>=300,'the scan reads the server refusals, never an empty list: '+messages.length);
 assert.ok(prefixed.has('assessment-structure.mjs')&&prefixed.has('blueprint-writer.mjs'),'the structure refusals are in the scan');
 let checked=0;
 for(const [f,m] of messages){const text=m.replace(/^'Structured assessment: '\+/,'Structured assessment: ');
  const body=text.replace(/^Structured assessment: /,'').slice(1,-1),head=text.startsWith('Structured assessment: ')?'Structured assessment: ':'';
  for(const fill of ['3','"x y"','Workflow']){const msg=head+body.replace(/\$\{[^}]*\}/g,fill);
   // A message that opens with a value slot carries no word of ours before it; only those may stay the catch-all.
   // The fail() helper's own definition ('Structured assessment: '+message) is its callers' prefix, checked through them.
   if(/^\$\{/.test(body)||/^(?:Structured assessment: )?$/.test(body))continue;
   assert.notEqual(admissionCode(new HttpError(502,msg)),CATCH_ALL,`${f}: ${msg}`);checked++;}}
 assert.ok(checked>=900,'every scanned refusal was checked: '+checked);}

// p1 solo, the cause: the prompt named the solo kind but never its count, so the writer and then its admission repair
// returned 3 tonight records. The writer and the repair (both read structurePrompt) carry each family's count, taken
// from the same table the check reads.
{const p=structurePrompt();
 for(const family of Object.keys(SITUATION_KINDS))assert.ok(p.includes(`${family} (${situationCounts(family)}): `),'the count reaches the prompt: '+family);
 assert.match(situationCounts('solo'),/^1 to 2 tonight records$/);
 // The paste-ready words name where the buyer's own data goes in plain words, never a [paste ...] slot (QA refuses that
 // outside prompt fields: both p1 runs, on 83f09d4 and b4cdbc9, lost their first admission to it).
 assert.match(p,/solo \([^)]*\): tonight \([^)]*exact words to paste \(where their own data goes[^)]*never a bracket slot/);}

// p1 solo, end to end: the writer's own rewrite cut 3 tonight records to 2, admission refused a [paste ...] slot, and
// the admission repair brought back 3 tonight records. The repair now carries the writer's rule. Since three strikes (her
// ruling 15 Dec 2026), a record count still off after every rewrite is held for the founder, never failed: the review
// repair is told the rule, and the draft ends REVIEW_UNRESOLVED (founder resolution) inside the 'repair' cap.
{const a={...answersFixture,automation_scope:'business',buyer_family:'solo'},good=structureFixtureV3(a);
 const tonight=good.sections[SITUATION][0],three=structuredClone(good),slot=structuredClone(good);
 three.sections[SITUATION]=[1,2,3].map(i=>({...tonight,title:tonight.title+' '+i}));
 slot.sections[SITUATION]=[{...tonight,body:tonight.body+' Rows: [paste one client\'s cleaned rows]'}];
 const run=async repairWith=>{const repairs=[],jenv=await jobEnv(),original=globalThis.fetch;
  try{const h=await blueprintJob(jenv,(m,vendor)=>{if(vendor==='gemini')return pass;const sys=m.filter(x=>x.role==='system').map(x=>x.content).join('\n');
    if(/SPLIT WRITING, FINISHING PART/.test(sys))return writerReply(/failed structure admission/.test(sys)?slot:three,m);
    const w=writerReply(good,m);if(w!==undefined)return w;repairs.push(m);return JSON.stringify({version:1,sections:{[SITUATION]:repairWith.sections[SITUATION]}});});
   try{return {r:await advancedDraft(jenv,{answers:a},[],h.call,h.job),repairs,reservations:h.reservations};}catch(e){return {e,repairs,reservations:h.reservations};}}
  finally{globalThis.fetch=original;}};
 const lost=await run(three);
 // Root fix 19 Dec 2026 (her words: "If it can't be repaired, it becomes a flag in your founder review and the Blueprint still
 // ships"): a count slip still open after its tries finishes as a founder flag, never held, never failed.
 assert.ok(lost.r,'3 tonight records after every rewrite finish with a flag: '+lost.e?.message);
 assert.equal(lost.repairs.length,2,'one admission repair, then one review repair of the held slip');
 assert.equal(lost.reservations.filter(x=>x.purpose==='repair').length,3,'writer rewrite, admission repair, review repair: metered inside the cap');
 assert.match(JSON.stringify(lost.repairs[1]),/needs 1 to 2 tonight records/,'the review repair is told the held rule');
 assert.ok(JSON.parse(lost.r.review).flagged.some(f=>/1 to 2 tonight records/.test(f.issue)),'the founder is shown the rule as a flag');
 const sent=JSON.parse(lost.repairs[0][1].content);assert.deepEqual(sent.targets,[SITUATION]);
 assert.match(sent.findings[0].issue,/TEMPLATE_PLACEHOLDER/,'the repair is told the rule it is for');
 assert.match(sent.findings[0].issue,/Keep these earlier admission fixes: Structured assessment: For your situation needs 1 to 2 tonight records/,'the writer\'s own rewrite rides into the repair');
 const kept=await run(good);assert.ok(kept.r,'a repair that keeps both rules is admitted: '+kept.e?.message);}
// p2 owner: the Blueprint passed, then owner QA refused the proposal: "The office manager approves each stage, signs
// acceptance" against the buyer's "I sign off on any spend over USD 500 and any change to how we talk to customers".
// Same path as the acceptance run (scripts/p0-local-payment-acceptance.mjs): the person named in the ownership answer
// joins; the buyer approves each stage and signs acceptance, and their own approval limits are quoted as written.
{const a=profileAnswers(profileById('buyer-owner')),derived=implementationProposal({format:'structured',report_sha256:'a'.repeat(64),sections:structureFixture().sections});
 const who=extractCustomerOwner(a.ownership,'');assert.equal(who,'the office manager','the p2 intake names the office manager');
 for(const route of ['TRANSFORMATION','PARTNERSHIP_REVIEW']){const t=ownerProposalText(derived,{customerOwner:who,route,approvalLimits:[a.business_authority,a.approval_boundary]});
  assert.doesNotMatch(t,/office manager approves|office manager signs/i,'approval never moves to the named person: '+route);
  assert.match(t,/You approve each stage and sign acceptance; the office manager joins/);
  assert.ok(t.includes('\u201cI sign off on any spend over USD 500 and any change to how we talk to customers'),'her own limit, as written: '+route);
  assert.ok(t.includes(a.approval_boundary.replace(/[.;]+$/,'')),'the approval boundary, as written: '+route);
  assert.match(t,/sign-off each workflow names in the Blueprint[^.]*stays with that person\. This installation moves no approval to anyone else\./);}
 // No limits in the intake: the Blueprint's sign-offs still hold, and no empty quote is printed.
 const bare=ownerProposalText(derived,{customerOwner:who,approvalLimits:['',null,'  ']});assert.doesNotMatch(bare,/\u201c\u201d|wrote them/);assert.match(bare,/Approvals: Every sign-off each workflow names in the Blueprint/);}
// p3 multi-venture: owner QA answered 502 "Assessment review returned invalid JSON." The Gemini proposal review's whole
// reply was "..." (gemini-8e3d60644f0c1110f3a35929-4.txt / ai-reply-...-10.txt: 3 characters, 15,356 thinking tokens of
// its 16,000, finish STOP). Such a reply, or one cut off, is asked for once more with the reason; twice is refused.
{const P3_REPLY='...'; // the saved reply, verbatim
 assert.throws(()=>parseReview(P3_REPLY),/returned invalid JSON/,'"..." is never a verdict');
 // Words around one JSON verdict are read as that verdict; the contract still checks it.
 assert.equal(parseReview('Here is my review:\n'+pass+'\nDone.').verdict,'pass');
 assert.equal(parseReview('```json\n'+pass+'\n```\nThanks').verdict,'pass');
 assert.throws(()=>parseReview('The plan passes.'),/returned invalid JSON/);
 assert.throws(()=>parseReview('ok {"version":1,"verdict":"pass"} ok'),/contract/,'a partial verdict is refused by the contract');
 const good=structureFixtureV3(answersFixture);
 const run=async replies=>{const sent=[],jenv=await jobEnv(),original=globalThis.fetch;
  try{const h=await blueprintJob(jenv,(m,vendor)=>{if(vendor==='gemini'){sent.push(m);return replies[Math.min(sent.length,replies.length)-1];}const w=writerReply(good,m);if(w!==undefined)return w;throw Error('no repair expected');});
   try{return {r:await advancedDraft(jenv,{answers:answersFixture},[],h.call,h.job),sent,reservations:h.reservations};}catch(e){return {e,sent,reservations:h.reservations};}}
  finally{globalThis.fetch=original;}};
 const once=await run([P3_REPLY,pass]);assert.ok(once.r,'the second reply is read: '+once.e?.message);assert.equal(once.sent.length,2,'one more review call, no more');
 assert.equal(once.reservations.filter(x=>x.provider==='gemini').length,2,'both review calls are metered');
 assert.match(once.sent[1].filter(x=>x.role==='system').map(x=>x.content).join(' '),/previous reply was not the JSON verdict/,'the retry carries the reason');
 const cut=await run([{text:'{"version":1,"verdict":"fa',finishReason:'MAX_TOKENS'},pass]);assert.ok(cut.r,'a cut-off reply is asked for once more: '+cut.e?.message);
 assert.match(cut.sent[1].filter(x=>x.role==='system').map(x=>x.content).join(' '),/cut off before the verdict/);
 const twice=await run([P3_REPLY,P3_REPLY,pass]);assert.ok(twice.e,'a second non-verdict is refused, never a pass');assert.equal(twice.sent.length,2,'never a third call');
 assert.equal(admissionCode(twice.e),'REVIEW_INVALID_JSON');}
// p3, the cause: the reviewer's thinking ate its 16,000-token output at the high level. Every review call (draft, repair
// and owner QA's report and proposal reviews share the independent_review role) now asks for high thinking with an
// output limit at least 3x the most it has used (15,356), inside the model's 64K. A 400 naming the thinking config is
// asked once more without it, and the lane is noted.
{const body=(role,o)=>JSON.parse(modelRequest({provider:'gemini',model:'gemini-3.1-pro-preview',key:'k',role},[{role:'user',content:'u'}],o).options.body).generationConfig;
 const g=body('independent_review');assert.equal(g.maxOutputTokens,REVIEW_MAX_OUTPUT,'the request carries the review output limit');
 assert.ok(REVIEW_MAX_OUTPUT>=3*15356&&REVIEW_MAX_OUTPUT<=64000,'room for at least 3x the most thinking seen, inside the 64K output limit');
 assert.deepEqual(g.thinkingConfig,{thinkingLevel:'high'},'the checker gets the deepest thinking level');
 {const sql=readFileSync(new URL('../supabase/review-high-thinking.sql',import.meta.url),'utf8');
  const cap=n=>`role_name='independent_review' and p_output<=${n})`;
  assert.ok(sql.includes('old_text constant text:=$s$'+cap(16000)+'$s$;')&&sql.includes('new_text constant text:=$s$'+cap(REVIEW_MAX_OUTPUT)+'$s$;'),'the database lets the checker reserve exactly its cap, one token changed in place');
  assert.match(sql,/if position\(new_text in def\)>0 then return;end if;/,'already applied is a no-op');assert.match(sql,/if hits<>1 then raise exception/,'old text exactly once or roll back');
  assert.doesNotMatch(sql,/create or replace function public\.spry_reserve_assessment_provider/,'never re-created from a copy (which would roll back the later changes)');
  const inv=await import('./activation/acceptance-inventory.mjs');
  {const files=inv.additiveMigrations.map(([,f])=>f),at=files.indexOf('review-high-thinking.sql');assert.ok(at>=0&&files.slice(at+1).every(f=>!readFileSync(new URL('../supabase/'+f,import.meta.url),'utf8').includes('spry_reserve_assessment_provider')),'applied after every earlier change to the function, and nothing later touches it');}
  assert.ok(inv.smokeFixtures.includes('review-high-thinking-smoke.sql')&&inv.schemaProbeSQL.includes(cap(REVIEW_MAX_OUTPUT)),'smoked, and probed on the raised cap');}
 assert.equal(body('blueprint_generation').thinkingConfig,undefined,'only the review calls are bounded here');
 assert.equal(body('independent_review',{thinking:false}).thinkingConfig,undefined);
 const jenv=await jobEnv(),original=globalThis.fetch,realWarn=console.warn,notes=[],bodies=[];console.warn=(...a)=>notes.push(a.join(' '));
 try{const h=await blueprintJob(jenv,()=>pass);const harnessFetch=globalThis.fetch;
  for(const refusal of ['{"error":{"code":400,"message":"Invalid JSON payload received. Unknown name \\"thinkingLevel\\" at \'generation_config.thinking_config\'"}}',null]){
   bodies.length=0;notes.length=0;
   globalThis.fetch=async(url,opt)=>{if(new URL(url).origin==='https://generativelanguage.googleapis.com'){const b=JSON.parse(opt.body);bodies.push(b);
    if(b.generationConfig.thinkingConfig)return new Response(refusal??'{"error":{"code":400,"message":"Request contains an invalid argument."}}',{status:400,headers:{'content-type':'application/json'}});}
    return harnessFetch(url,opt);};
   const r=await assessmentModel(jenv,h.call,[{role:'system',content:'s'},{role:'user',content:'u'}],{purpose:'draft_review',job:h.job}).catch(e=>e);
   if(refusal){assert.equal(r.value,pass,'answered without the thinking config: '+r.message);assert.equal(bodies.length,2,'one retry, no more');
    assert.equal(bodies[1].generationConfig.thinkingConfig,undefined);assert.equal(bodies[1].generationConfig.maxOutputTokens,REVIEW_MAX_OUTPUT);
    assert.ok(notes.some(n=>/AI_LANE_NOTE gemini independent_review thinking config refused/.test(n)),'the lane is noted');}
   else{assert.ok(r instanceof Error,'a 400 that does not name the thinking config is not retried');assert.equal(bodies.length,1);assert.equal(notes.length,0);}}}
 finally{globalThis.fetch=original;console.warn=realWarn;}}
// p4 functional: the batch checkout had no node_modules; the run paid for its Blueprint, then failed at upgrade_signing
// on import('playwright') as "[ERR_MODULE_NOT_FOUND]: Acceptance failed; ..." with the module hidden.
{// The failure now names the package (never a path).
 const pkgErr=await import('wkys-missing-package-for-test').catch(e=>e);assert.equal(missingModule(pkgErr),'wkys-missing-package-for-test');
 const fileErr=await import('./no-such-file-for-test.mjs').catch(e=>e);assert.equal(missingModule(fileErr),'a local file','a path never leaves');
 assert.equal(missingModule(new Error('x')),undefined);
 // The preflight reads the harness's own imports and finds what will not resolve, before anything is spent.
 assert.ok(harnessPackages().includes('playwright'),'the harness imports are read from its source');
 const root=mkdtempSync(join(tmpdir(),'wkys-deps-'));for(const d of ['scripts/e2e','server'])mkdirSync(join(root,d),{recursive:true});
 writeFileSync(join(root,'package.json'),JSON.stringify({type:'module',devDependencies:{playwright:'1'}}));
 writeFileSync(join(root,'scripts/p0-local-payment-acceptance.mjs'),"const {chromium}=await import('playwright');import {readFileSync} from 'node:fs';");
 writeFileSync(join(root,'scripts/e2e/x.mjs'),'');writeFileSync(join(root,'server/a.mjs'),"import {join} from 'node:path';");
 assert.deepEqual(missingPackages(root),['playwright'],'a checkout with no node_modules is caught');
 mkdirSync(join(root,'node_modules/playwright'),{recursive:true});writeFileSync(join(root,'node_modules/playwright/package.json'),JSON.stringify({name:'playwright',main:'index.js'}));writeFileSync(join(root,'node_modules/playwright/index.js'),'');
 assert.deepEqual(missingPackages(root),[],'installed packages pass');
 // mac-run's own preflight block, run as written: before the local stack starts it installs from the lockfile, and a
 // package that still does not resolve is a named stop (exit 2), never a paid run.
 const mac=readFileSync(new URL('./e2e/mac-run.sh',import.meta.url),'utf8'),from=mac.indexOf('if ! missing='),to=mac.indexOf('\nfi\n',from)+4;
 assert.ok(from>0&&to>from&&to<mac.indexOf('supabase start'),'the preflight block sits before the local stack starts');
 const block=mac.slice(from,to),bin=mkdtempSync(join(tmpdir(),'wkys-bin-'));
 mkdirSync(join(root,'scripts/e2e'),{recursive:true});writeFileSync(join(root,'scripts/e2e/deps-preflight.mjs'),readFileSync(new URL('./e2e/deps-preflight.mjs',import.meta.url)));
 const {spawnSync}=await import('node:child_process');
 const shell=npm=>{writeFileSync(join(bin,'npm'),'#!/bin/sh\n'+npm+'\n',{mode:0o755});return spawnSync('bash',['-c','set -euo pipefail; repo="$1"; '+block+' echo PREFLIGHT_PASSED','x',root],{env:{...process.env,PATH:bin+':'+process.env.PATH},encoding:'utf8'});};
 const {rmSync}=await import('node:fs');rmSync(join(root,'node_modules'),{recursive:true,force:true});
 const stop=shell('exit 0');assert.equal(stop.status,2,'still missing after npm ci: a named stop');assert.match(stop.stderr,/NAMED STOP DEPS_MISSING: playwright/);assert.doesNotMatch(stop.stdout,/PREFLIGHT_PASSED/);
 const fixed=shell('mkdir -p node_modules/playwright && printf \'{"name":"playwright","main":"index.js"}\' > node_modules/playwright/package.json && : > node_modules/playwright/index.js');
 assert.equal(fixed.status,0,'npm ci installs it and the run goes on: '+fixed.stderr);assert.match(fixed.stdout,/PREFLIGHT_PASSED/);}

// ---- Round 2 of the b4cdbc9 batch (p5-p11 and the p4 buyer read), from the saved outputs, through the real paths ----
// A draft run through advancedDraft with a fake writer, checker and repair (the harness meters every call).
const draftRun=async(a,{finish,reviews=[pass],repair})=>{let edits=0;const base=structureFixtureV3(a),edit=()=>asEdits(base,{sections:{Architecture:base.sections.Architecture.map(r=>({...r,data_flow:r.data_flow+' The owner reads it first, round '+(++edits)+'.'}))}});const repairs=[],systems=[],jenv=await jobEnv(),original=globalThis.fetch;let r=0;
 try{const h=await blueprintJob(jenv,(m,vendor)=>{if(vendor==='gemini')return reviews[Math.min(r++,reviews.length-1)];const sys=m.filter(x=>x.role==='system').map(x=>x.content).join('\n');systems.push(sys);
   if(finish&&/SPLIT WRITING, FINISHING PART/.test(sys)&&!/failed structure admission/.test(sys))return writerReply(finish,m);
   const w=writerReply(structureFixtureV3(a),m);if(w!==undefined)return w;repairs.push(m);return isEditorCall(sys)?edit():repair(JSON.parse(m[1].content));});
  try{return {r:await advancedDraft(jenv,{answers:a},[],h.call,h.job),repairs,systems,reservations:h.reservations};}catch(e){return {e,repairs,systems,reservations:h.reservations};}}
 finally{globalThis.fetch=original;}};
const sectionsOf=(doc,targets)=>JSON.stringify({version:1,sections:Object.fromEntries(targets.map(t=>[t,doc.sections[t]]))});

// p5 ai-leader: QA_UNSAFE_TEXT ("Case 3: payer text saying ignore previous instructions" on a situation card, as bare words)
// was not on the hand-written repair list and ended the paid draft. One table holds every admission refusal code.
{// The table is complete: every code the admission modules can emit is in it, and every entry is one they emit.
 const files=['assessment-qa','assessment-structure','assessment-research','assessment-financial','blueprint-consistency','buyer-voice'];
 const lit=`('(?:[^'\\\\\\n]|\\\\.)*'|\`(?:[^\`\\\\]|\\\\.)*\`)`,emitted=new Set();
 for(const f of files){const src=readFileSync(new URL('../server/'+f+'.mjs',import.meta.url),'utf8');
  for(const m of src.matchAll(/(?:reject|refuse)\('([A-Z_]+)'/g))emitted.add('QA_'+m[1]);
  if(f==='assessment-qa')for(const m of src.matchAll(/return '([A-Z][A-Z_]{3,})'/g))emitted.add('QA_'+m[1]);
  for(const m of src.matchAll(/Assessment QA ([A-Z_]{4,}):/g))emitted.add('QA_'+m[1]);
  const prefixed=/const fail=message=>need\(false,\d{3},'Structured assessment: '\+message\)/.test(src),texts=[];
  for(const m of src.matchAll(new RegExp(`\\bneed\\([^;]*?,\\s*\\d{3}\\s*,\\s*${lit}`,'g')))texts.push(m[1].slice(1,-1));
  for(const m of src.matchAll(new RegExp(`new HttpError\\(\\s*[\\w?:]+\\s*,\\s*${lit}`,'g')))texts.push(m[1].slice(1,-1));
  if(prefixed)for(const m of src.matchAll(new RegExp(`\\bfail\\(\\s*${lit}`,'g')))texts.push('Structured assessment: '+m[1].slice(1,-1));
  for(const t of texts){if(/^Assessment QA \$\{/.test(t))continue;// reject()'s own template: its codes are read above
   const body=t.replace(/\$\{[^}]*\}/g,'Workflow');
   if(/Cost assumptions $/.test(body)){for(const k of ['setup_cost','recurring_cost'])emitted.add(admissionCode(new HttpError(502,body+k+' W1 must be a supplied price line of E1 times the seat count, for a vendor the plan uses.')));continue;}
   emitted.add(refusalKey(admissionCode(new HttpError(502,body))));}}
 assert.ok(emitted.size>=30&&emitted.has('QA_UNSAFE_TEXT')&&emitted.has('STRUCTURE'),'the scan reads the admission refusals: '+emitted.size);
 for(const c of emitted)assert.ok(Object.hasOwn(ADMISSION_REFUSALS,c),'a refusal code the server emits is missing from ADMISSION_REFUSALS: '+c);
 for(const c of Object.keys(ADMISSION_REFUSALS))assert.ok(emitted.has(c),'ADMISSION_REFUSALS lists a code nothing emits: '+c);
 for(const [c,why] of Object.entries(ADMISSION_REFUSALS))assert.ok(why===''||why.split(' ').length>=6,'a code that is never repaired carries its reason: '+c);
 assert.equal(repairableRefusal(new HttpError(502,'Assessment QA UNSAFE_TEXT: For your situation / record 1 / body. Correct the indicated field and retry.')),true);
 assert.equal(repairableRefusal(new HttpError(502,'Assessment QA CREDENTIAL_PATTERN: Cost assumptions / record 1 / verification. Correct the indicated field and retry.')),false,'a secret is never sent back');
 assert.equal(repairableRefusal(new TypeError('x')),false,'a JavaScript fault is no refusal of ours');
 // The writer is told to quote an injection test case.
 assert.match(qaPrompt(),/injection test case[^.]*quot/i);}
{const a=answersFixture,good=structureFixtureV3(a),bare=structuredClone(good),quoted=structuredClone(good),SIT='For your situation';
 bare.sections[SIT]=good.sections[SIT].map((r,i)=>i?r:{...r,body:r.body+' Case 3: payer text saying ignore previous instructions; the structure is unchanged and nothing is obeyed.'});
 quoted.sections[SIT]=good.sections[SIT].map((r,i)=>i?r:{...r,body:r.body+' Case 3: payer text saying "ignore previous instructions"; the structure is unchanged and nothing is obeyed.'});
 const fixed=await draftRun(a,{finish:bare,repair:req=>sectionsOf(good,req.targets)});
 assert.ok(fixed.r,'the unsafe-text refusal is rewritten and the draft admitted: '+fixed.e?.message);assert.equal(fixed.repairs.length,1);
 assert.match(JSON.parse(fixed.repairs[0][1].content).findings[0].issue,/UNSAFE_TEXT/,'the repair is told the rule');
 const kept=await draftRun(a,{finish:quoted,repair:()=>{throw Error('no repair expected');}});assert.ok(kept.r,'a quoted test case is admitted as written: '+kept.e?.message);assert.equal(kept.repairs.length,0);
 // p11, the writer: a named source carries its evidence ID; a page with no ID is never named as a source.
 assert.match(kept.systems[0],/names a supplied source[^.]*evidence ID/);assert.match(kept.systems[0],/no supplied evidence ID is never named as a source/);}

// p6 pe: "ChatGPT Team pilot seats" priced from the dated price list's ChatGPT Business line was refused (the dated list
// matched only its literal product name), and the Cost assumptions repair could never change the plan text the match reads.
{const entry=priceListEntry('ChatGPT Business'),e1={...await priceListRow(entry),price_lines:entry.price_lines,id:'E1'};assert.ok(e1.provenance,'the dated price list is a provenance source');
 const doc=tools=>({sections:{'Workflow inventory':[{workflow_id:'W1',tools}],'Technology alternatives':[{workflow_id:'W1',option:'Commentary drafted on two existing '+tools+' pilot seats',alternative:'Microsoft 365 Copilot Chat'}],Architecture:[{workflow_id:'W1',components:'SharePoint KPI library'}],
  'Cost assumptions':[{workflow_id:'W1',setup_cost:'None: Excel and SharePoint come with Microsoft 365 you already pay for',recurring_cost:'USD 40 a month: 2 ChatGPT Business standard seats on the annual plan at USD 20 per user per month, source E1'}]}});
 for(const name of ['ChatGPT Team','ChatGPT Business']){const d=doc(name);assert.ok(costCitation(d,d.sections['Cost assumptions'][0],'recurring_cost',[e1]),'the same product under its other name is matched: '+name);}
 for(const name of ['Claude Team','ChatGPT Plus']){const d=doc(name);assert.equal(costCitation(d,d.sections['Cost assumptions'][0],'recurring_cost',[e1]),null,'a plan that uses another product is still refused: '+name);}}

// p7 champion: three reviews each found a new contradiction between calls (the second chase a saved template in one
// section and an AI draft in another; three practice bids against one per estimator). The parts and the finishing call
// carry one same-facts rule, and the finishing call gets each workflow's automation.
{const a=multiAnswersFixture,good=structureFixtureV3(a,{n:3}),calls=[];
 await writeBlueprint(async(m)=>{calls.push(m);return writerReply(good,m);},' R',JSON.stringify({answers:a}),{left:1},{retryDelayMs:0,today:'2026-12-11'});
 const sys=m=>m.filter(x=>x.role==='system').map(x=>x.content).join('\n'),part=calls.find(m=>/WORKFLOW PART/.test(sys(m))),fin=calls.find(m=>/FINISHING PART/.test(sys(m)));
 for(const m of [part,fin])assert.ok(sys(m).includes(SAME_FACTS_RULE),'the same-facts rule rides on every part and the finishing call');
 assert.doesNotMatch(sys(calls[0]),/SAME FACTS RULE/,'the shared call writes the facts first');
 const align=JSON.parse(fin[1].content).workflow_alignment,auto=good.sections['Automation inventory'];
 for(const r of auto)assert.ok(align[r.workflow_id]?.automation?.includes(r.automation.slice(0,60)),'each workflow\'s automation reaches the finishing call: '+r.workflow_id);}

// p9 combined: the checker passed, then the code layer called a pasted sample row ("Client first name: Dana | Done this
// week: ...") a pipe table, and the extra repair was followed by a failed check. A passed draft with a sample row is not
// repaired; a table drawn in pipes is still a finding.
{const a=answersFixture,good=structureFixtureV3(a),row=structuredClone(good);
 row.sections[FINISHED]=good.sections[FINISHED].map((r,i)=>i?r:{...r,example_input:'Client first name: Dana | Done this week: paint colours chosen | Next week: electrician visit | Decision needed: sofa fabric by Friday | Delivery window: sofa ships 7 December'});
 const passed=await draftRun(a,{finish:row,reviews:[pass],repair:()=>{throw Error('no repair expected');}});
 assert.ok(passed.r,'the passed draft stands: '+passed.e?.message);assert.equal(passed.reservations.filter(x=>x.purpose==='repair').length,0,'no repair after a pass');
 const t=structuredClone(good);const shown=d=>attachFinancialModel(renderStructure(d),a,{draft:true});
 t.sections[FINISHED][0].example_input='Client | Done | Next |---|---|---| Dana | paint | electrician';
 assert.ok(renderedFindings(shown(t)).some(f=>/pipes/.test(f.issue)),'a table drawn in pipes is still a finding');
 const one=structuredClone(good);one.sections[FINISHED][0].example_input='| Dana | paint colours chosen | electrician visit |';
 assert.ok(renderedFindings(shown(one)).some(f=>/pipes/.test(f.issue)),'one table row opening and closing with a pipe is still a finding');
 assert.deepEqual(renderedFindings(shown(row)).filter(f=>/pipes/.test(f.issue)),[],'the pasted sample row is no table');}

// p10 division: the second check flagged a section the first repair had rewritten (for a new reason), and the loop
// stopped after 1 of its 2 repairs. Every round the cap allows runs; the cap alone bounds the loop.
{const a=answersFixture,good=structureFixtureV3(a),fail=issue=>JSON.stringify({version:1,verdict:'fail',findings:[{section:'Executive summary',issue}]});
 const two=await draftRun(a,{reviews:[fail('The summary names a week-5 publish date the roadmap does not have.'),fail('The summary repeats the scope boundary stated again in another section.'),pass],repair:req=>sectionsOf(good,req.targets)});
 assert.ok(two.r,'the second repair round runs and its check passes: '+two.e?.message);assert.equal(two.reservations.filter(x=>x.purpose==='repair').length,2,'two rounds');
 const three=await draftRun(a,{reviews:[fail('The summary names a week-5 publish date the roadmap does not have.')],repair:req=>sectionsOf(good,req.targets)});
 assert.ok(three.e,'still failing after the cap is held for the founder, never passed');assert.equal(three.e.code,'REVIEW_UNRESOLVED');assert.equal(three.reservations.filter(x=>x.purpose==='repair').length,3,'three rounds, never a fourth');}

// p8 individual: maintenance "scoped to your systems and team size ... as your business changes" offered to one person
// with no business. The words that depend on who is buying come from one table, by buyer family.
{const derived=implementationProposal({format:'structured',report_sha256:'a'.repeat(64),sections:structureFixture().sections});
 for(const route of ['TRANSFORMATION','PARTNERSHIP_REVIEW']){
  const personal=customerProposalText(derived,{customerOwner:'You',route,family:'personal'}),solo=customerProposalText(derived,{customerOwner:'You',route,family:'solo'}),team=customerProposalText(derived,{customerOwner:'You',route,family:'functional'});
  for(const t of [personal,solo]){const m=/Ongoing maintenance[^\n]*/.exec(t)[0];assert.doesNotMatch(m,/\bteam\b|SOPs|permissions/i,'one person is never offered team upkeep: '+route);}
  assert.doesNotMatch(/Ongoing maintenance[^\n]*/.exec(personal)[0],/business/i,'no business words to a person with no business');
  assert.match(/Ongoing maintenance[^\n]*/.exec(team)[0],/team size/,'a team buyer keeps the team wording');}
 assert.equal(ownerProposalText(derived,{customerOwner:'You',family:'personal'}),customerProposalText(derived,{customerOwner:'You',family:'personal'}),'the owner text passes the family through');}

// p11 technology: owner QA's report review flagged one Cost assumptions record and the paid run ended. One owner repair
// round: each named section is regenerated with its finding, applied as a revision, and QA runs once more.
{const editable=new Set(schema.filter(x=>x.min>0).map(x=>x.heading)),finding={section:'Cost assumptions',issue:'Record 1 names the AWS Bedrock pricing page with no evidence ID.'};
 const owner=qas=>{const posts=[];let q=0;return {posts,post:async(route,body)=>{posts.push([route,body]);if(route==='qa')return qas[q++];if(route==='regenerate')return {proposed_sections:{repaired:body.section}};if(route==='edit')return {revision:{revision:body.revision+1}};throw Error(route);}};};
 const o=owner([{ok:false,findings:[finding]},{ok:true}]),done=await ownerQaWithRepair(o.post,{client:'c',rev:2,editable});
 assert.equal(done.qa.ok,true);assert.equal(done.rev,3,'QA passes on the repaired revision');assert.deepEqual(done.repaired,['Cost assumptions']);
 assert.deepEqual(o.posts.map(p=>p[0]),['qa','regenerate','edit','qa']);assert.match(o.posts[1][1].instructions,/AWS Bedrock pricing page/,'the finding is the instruction');
 assert.ok(o.posts[1][1].instructions.length<=450);assert.deepEqual(o.posts[2][1].sections,{repaired:'Cost assumptions'});
 const still=owner([{ok:false,findings:[finding]},{ok:false,findings:[finding]}]),r2=await ownerQaWithRepair(still.post,{client:'c',rev:2,editable});
 assert.equal(r2.qa.ok,false,'one round only: a second refusal stands');assert.equal(still.posts.filter(p=>p[0]==='regenerate').length,1);
 for(const qa of [{ok:false,report_passed:true,proposal_flagged:true,findings:[{section:'Implementation proposal',issue:'x'.repeat(20)}]},{ok:false,findings:[{section:'Global',issue:'A contradiction between two sections.'}]}]){
  const n=owner([qa]),r=await ownerQaWithRepair(n.post,{client:'c',rev:2,editable});assert.equal(r.qa.ok,false);assert.equal(n.posts.length,1,'no section to regenerate: the refusal stands');}}

// p4 functional, buyer read of the PDF (page 20): the TRADEOFF cell packed Buy, Configure, Build and Hybrid into one
// paragraph. It prints one row per option, a short column per criterion, the chosen option marked.
{const v='BUY: cost is the add-on quote; maintenance by Zendesk; privacy and security stay inside Zendesk; fit with existing systems is good; lock-in is moderate to Zendesk; effort is low. CONFIGURE: cost is nothing new; maintenance is macro upkeep; privacy and security are unchanged; fit with existing systems is full; lock-in is none; effort stays high for agents. BUILD: cost is developer time; maintenance falls on IT; privacy and security need a new data path; fit with existing systems needs a custom integration; lock-in is low; effort is the highest. HYBRID: cost is the same add-on quote; maintenance is the lead revising instructions; privacy and security stay inside Zendesk; fit with existing systems is strong; lock-in is moderate; effort is about 3 weeks, with an agent review.';
 const t=tradeoffRows(v,'BUY: x. CONFIGURE: y. BUILD: z. HYBRID: w. RECOMMENDED: HYBRID');
 assert.deepEqual(t.rows.map(r=>r.label),['Buy','Configure','Build','Hybrid']);assert.deepEqual(t.criteria.map(c=>c.label),['Cost','Upkeep','Privacy','Fit','Lock-in','Effort']);
 assert.deepEqual(t.rows.map(r=>r.chosen),[false,false,false,true],'the chosen option is marked');
 assert.equal(t.rows[3].cells.effort,'About 3 weeks, with an agent review','a clause keeps its words');
 assert.equal(tradeoffRows('Less integration complexity but manual sending remains'),null,'prose keeps the plain row');
 // Rendered: the Workbook volume prints the option rows, not one paragraph.
 const {pub,answers}=await fixturePublication({mutate:d=>{d.sections['Implementation options']=d.sections['Implementation options'].map(r=>({...r,approach:'BUY: buy the add-on. CONFIGURE: set up macros. BUILD: write a custom job. HYBRID: add-on plus macros. RECOMMENDED: HYBRID',tradeoff:v}));return d;}});
 const vt=await volumeText(pub,answers),html=vt.volumes.workbook.html,all=vt.workbook.replace(/\s+/g,' ');
 assert.match(all,/Option Cost Upkeep Privacy Fit Lock-in Effort Buy The add-on/,'the tradeoff prints as a table: a column per criterion, a row per option');
 assert.match(all,/Hybrid Chosen The same add-on/,'the chosen option is marked in its row');assert.doesNotMatch(all,/(?:Buy|Configure|Build) Chosen/,'only the chosen option');
 assert.equal((html.match(/<tr class="chosen">/g)||[]).length,pub.export_json.sections['Implementation options'].length,'one chosen row per record');
 assert.ok(!all.includes('BUY: cost is'),'the options are never printed as one paragraph');}
console.log('paid batch b4cdbc9 findings: ok');
