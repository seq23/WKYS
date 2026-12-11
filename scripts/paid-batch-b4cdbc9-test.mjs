// Paid TEST batch on b4cdbc9 (11 Dec 2026). Each finding, reproduced from the saved outputs
// (~/Work/wkys-test-blueprints/2026-12-05/attempts/on-b4cdbc9, synthetic TEST buyers only) through the real code path.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {structurePrompt,situationCounts,SITUATION_KINDS,SITUATION} from '../server/assessment-structure.mjs';
import {admissionCode,executeAssessmentJob} from '../server/assessment-jobs.mjs';
import {HttpError} from '../server/funnel.mjs';
import {advancedDraft} from '../server/automation.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {answersFixture,structureFixture,structureFixtureV3,writerReply} from './assessment-structure-fixture.mjs';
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
// the admission repair brought back 3 tonight records. The repair now carries the writer's rule; a repair that still
// breaks it ends inside the cap of two 'repair' calls with the rule's name, never the catch-all.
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
 assert.ok(lost.e,'3 tonight records are still refused');assert.equal(lost.repairs.length,1,'one admission repair: the writer spent the other');
 assert.equal(lost.reservations.filter(x=>x.purpose==='repair').length,2,'two metered repair calls, the cap');
 const sent=JSON.parse(lost.repairs[0][1].content);assert.deepEqual(sent.targets,[SITUATION]);
 assert.match(sent.findings[0].issue,/TEMPLATE_PLACEHOLDER/,'the repair is told the rule it is for');
 assert.match(sent.findings[0].issue,/Keep these earlier admission fixes: Structured assessment: For your situation needs 1 to 2 tonight records/,'the writer\'s own rewrite rides into the repair');
 const code=admissionCode(lost.e);assert.match(code,/^STRUCTURE_FOR_YOUR_SITUATION_NEEDS/,'named, never the catch-all: '+code);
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
// p3, the cause: the reviewer's thinking ate its output at the default (high) level. Every review call (draft, repair and
// owner QA's report and proposal reviews share the independent_review role) asks for medium thinking; the output limit
// is unchanged. A 400 naming the thinking config is asked once more without it, and the lane is noted.
{const body=(role,o)=>JSON.parse(modelRequest({provider:'gemini',model:'gemini-3.1-pro-preview',key:'k',role},[{role:'user',content:'u'}],o).options.body).generationConfig;
 const g=body('independent_review');assert.equal(g.maxOutputTokens,REVIEW_MAX_OUTPUT,'the output limit is unchanged');
 assert.deepEqual(g.thinkingConfig,{thinkingLevel:'medium'},'the review request carries a level below the default high');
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
console.log('paid batch b4cdbc9 findings: ok');
