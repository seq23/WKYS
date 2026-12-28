import {reviewRules as peRules} from '../server/assessment-review.mjs';
import assert from 'node:assert/strict';
import {parseReview,repairSections,repairTargets,reviewReport} from '../server/assessment-review.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {advancedDraft} from '../server/automation.mjs';
import {structureFixture,structureFixtureV3,writerReply,answersFixture,asEdits,isDeskRead,isEditorCall} from './assessment-structure-fixture.mjs';
const pass={version:1,verdict:'pass',findings:[]},fail={version:1,verdict:'fail',findings:[{section:'Architecture',issue:'Clarify the data flow access boundary'}]};
const doc=structureFixture();const changed=structuredClone(doc.sections.Architecture);changed[0].data_flow='Route approved inputs through a restricted workspace';const replacement={version:1,sections:{Architecture:changed}};
// The split writer's calls are answered from the v3 Blueprint; its repair keeps the depth floor.
const doc3=structureFixtureV3(answersFixture),changed3=structuredClone(doc3.sections.Architecture);changed3[0].data_flow+=' Route approved inputs through a restricted workspace.';const replacement3={version:1,sections:{Architecture:changed3}};
// A pass with an unclassed finding reads it as a flag (her ruling 19 Dec 2026: only the red list holds); a fail stays a hold.
{const r=parseReview(JSON.stringify({...pass,findings:fail.findings}));assert.equal(r.verdict,'pass');assert.deepEqual(r.findings,[]);assert.deepEqual(r.flagged,fail.findings,'an unclassed finding under a pass is a flag, never a refusal');
 assert.throws(()=>parseReview(JSON.stringify({...pass,findings:[{...fail.findings[0],class:'hold'}]})),/Inconsistent/,'a pass with a hold finding is still inconsistent');}
for(const invalid of ['bad',JSON.stringify({...fail,findings:[]})])assert.throws(()=>parseReview(invalid));
// An invented heading is kept under Global with its name in front (20 Dec 2026), never a refusal of the whole Blueprint.
assert.deepEqual(parseReview(JSON.stringify({...fail,findings:[{section:'Invented',issue:'Invalid heading here'}]})).findings,[{section:'Global',issue:'(Invented) Invalid heading here'}]);
assert.deepEqual(parseReview(JSON.stringify(pass)),pass);
const repaired=await repairSections(async()=>JSON.stringify(replacement),doc,fail,answersFixture);assert.deepEqual(repaired.sections.Architecture,changed);assert.deepEqual(repaired.sections['Workflow inventory'],doc.sections['Workflow inventory']);
// A repair that returns the whole document (every section, not only Architecture) keeps only the asked section: every other
// section stays exactly as it passed (root fix 19 Dec 2026: an extra section no longer ends the paid job).
{const whole=structuredClone(doc);whole.sections.Architecture=changed;whole.sections['Workflow inventory'][0].name='Changed by the repair';
 const kept=await repairSections(async()=>JSON.stringify(whole),doc,fail,answersFixture);assert.deepEqual(kept.sections.Architecture,changed);assert.deepEqual(kept.sections['Workflow inventory'],doc.sections['Workflow inventory'],'an unasked section is never changed');}
await assert.rejects(repairSections(async()=>JSON.stringify({version:1,sections:{'Workflow inventory':doc.sections['Workflow inventory']}}),doc,fail,answersFixture),/unauthorized sections/,'a reply with none of the asked sections is no repair');
await assert.rejects(repairSections(async()=>{throw Error('must not run')},doc,{...fail,findings:[{section:'Financial scenarios',issue:'Financial calculation requires verification'}]},answersFixture),/founder resolution/);
const bad=structuredClone(replacement);bad.sections.Architecture[0].data_flow='Disable MFA for everyone';await assert.rejects(repairSections(async()=>JSON.stringify(bad),doc,fail,answersFixture),/UNSAFE_CLAIM/);
const original=globalThis.fetch;const env=await jobEnv();let h;
const again=n=>({version:1,sections:{Architecture:changed3.map(r=>({...r,data_flow:r.data_flow+' Read '+n+' by the owner first.'}))}});
// The repair loop on the production path: Claude writes and repairs, Gemini checks (scripts/blueprint-job-harness.mjs).
const queue=async values=>{let next=0;h=await blueprintJob(env,messages=>{const w=writerReply(doc3,messages);if(w!==undefined)return w;assert(next<values.length);const v=values[next++];if(typeof v==='function')return v(messages);return v.sections?asEdits(doc3,v):JSON.stringify(v);});};
const draft=(call=h.call)=>advancedDraft(env,{answers:answersFixture},[],call,h.job);
try{
 // An editor reply cut off at its output cap (paid TEST 19 Dec 2026 on f293b80, three of four buyers) leaves the admitted
 // draft to the checker, named, exactly as production reads a cut-off after the stream; it never refuses the order.
 {let editor=0;h=await blueprintJob(env,messages=>{const s=messages[0].content;if(isDeskRead(s))return JSON.stringify({version:1,faults:[{where:['Architecture#1'],fault:'two dates',fix:'pick one'}]});
   if(isEditorCall(s)){editor++;return {text:'{"version":1,"edits":[{"at":"Architecture#1"',stop_reason:'max_tokens'};}const w=writerReply(doc3,messages);if(w!==undefined)return w;return JSON.stringify(pass);});
  const warn=console.warn,seen=[];console.warn=(...a)=>seen.push(a.join(' '));let result;try{result=await draft();}finally{console.warn=warn;}
  assert.equal(editor,1);assert.ok(seen.some(x=>/EDITOR_NOT_APPLIED .*TRUNCATED/.test(x)),'named as a cut-off: '+seen.join(' | '));assert.equal(JSON.parse(result.review).verdict,'pass');}
 await queue([fail,replacement3,pass]);const result=await draft();assert.deepEqual(h.vendors,[...Array(7).fill('anthropic'),'gemini','anthropic','gemini'],'four writer calls, three desk readers, check, the editor, check');assert.equal(h.reservations.length,10);assert.equal(JSON.parse(result.review).repairs,1);assert.deepEqual(result.structured.sections.Architecture,changed3);
 // The same section flagged again gets every round the cap allows (paid TEST p10 on b4cdbc9); still failing, it is held.
 await queue([fail,replacement3,fail,again(1),fail,again(2),fail]);await assert.rejects(draft(),/unresolved after bounded repair/);assert.equal(h.vendors.length,14);assert.equal(h.reservations.filter(x=>x.purpose==='repair').length,3);
 // Class A (multi-venture free run of 15 Dec 2026): a contradiction is one Global finding naming every section involved.
 // v8 P5 (16 Dec 2026): a named section code still finds fault in after the edit is never checked; the draft goes back
 // to the editor with only those sections and code's words, and the check reads it once code re-checks them clean.
 {const contra={version:1,verdict:'fail',findings:[{section:'Global',issue:'The pass bar reads all 5 of 5 in Architecture but at least 4 of 5 in Learning curriculum.'}]};
  const lc=structuredClone(doc3.sections['Learning curriculum']);lc[0].success='All 5 of 5 test rows match, the same pass bar as Architecture.';
  const lcBad=structuredClone(lc);lcBad[0].success='Legal gate before X. Legal gate before Y.';const half={version:1,sections:{Architecture:changed3,'Learning curriculum':lcBad}};
  let second=null;
  await queue([contra,half,m=>{second=JSON.parse(m.find(x=>x.role==='user').content).checker_findings;return asEdits(doc3,{sections:{'Learning curriculum':lc}});},pass]);
  const result=await draft();
  assert.deepEqual(h.vendors,[...Array(7).fill('anthropic'),'gemini','anthropic','anthropic','gemini'],'the half repair is never checked: editor, editor again, then one check');
  assert.deepEqual(second.map(f=>f.sections),[['Learning curriculum']],'the second round is told only the section still open');
  assert.equal(result.structured.sections['Learning curriculum'][0].success,lc[0].success);assert.deepEqual(result.structured.sections.Architecture,changed3,'the first round\'s edit is kept');
  assert.match(second[0].issue,/Code still finds in Learning curriculum: .*two legal gates/,'told in code\'s own words');
  // A section the editor leaves alone that code re-checks clean is answered: the check reads the draft at once.
  {await queue([contra,replacement3,pass]);await draft();assert.deepEqual(h.vendors,[...Array(7).fill('anthropic'),'gemini','anthropic','gemini'],'code clean: editor, then one check');}
  // Rounds that run out with a section still open hold the last CHECKED draft under its own verdict, and say why.
  await queue([contra,half,half,half]);await assert.rejects(draft(),e=>/EDITOR_LEFT_SECTIONS_UNREPAIRED/.test(e.review)&&!e.report.includes('Route approved inputs through a restricted workspace')&&/^[0-9a-f]{64}$/.test(JSON.parse(e.review).report_sha256)&&JSON.parse(e.review).report_sha256===e.publication.export.report_sha256);assert.equal(h.vendors.filter(v=>v==='gemini').length,1,'never checked while half repaired');}
 // An editor that changes nothing stops the rounds: the same draft is never checked twice.
 await queue([fail,{version:1,sections:{}}]);await assert.rejects(draft(),e=>/EDITOR_CHANGED_NOTHING/.test(e.review));assert.equal(h.vendors.length,9);
 // One whose only edit was left out is told why and gets the next try (review of 408, 28 Dec 2026).
 await queue([fail,{version:1,edits:[{at:'Nowhere#1',field:'x',value:'y'}]},{version:1,sections:{}}]);await assert.rejects(draft(),e=>/EDITOR_CHANGED_NOTHING/.test(e.review));assert.equal(h.vendors.length,10,'the editor is asked again, and the unchanged draft is not checked again');
 await queue([pass]);await assert.rejects(draft(async(path,method,body)=>path.endsWith('/spry_reserve_assessment_provider')?null:h.call(path,method,body)),/budget|reserv/i);assert.equal(h.vendors.length,0);
 await queue([{...pass,findings:[{...fail.findings[0],class:'hold'}]}]);await assert.rejects(draft(),/Inconsistent/);assert.equal(h.vendors.length,8);
}finally{globalThis.fetch=original;}
console.log('A5 review tests passed: strict verdict, targeted repair, unauthorized change rejection, deterministic recheck, unresolved escalation, four-call cap and budget reservation. Mocked model only.');
// Durable review receipt boundary: no verdict is accepted without a recorded
// provider usage receipt and a matching reservation ID. Exact bytes are hashed.
const {durableReview}=await import('../server/assessment-review.mjs');
const {hash}=await import('../server/commercial.mjs');
const rid='44444444-4444-4444-8444-444444444444',other='55555555-5555-4555-8555-555555555555';
const context={purpose:'publication_review',client:'11111111-1111-4111-8111-111111111111',revision:7,actor:'22222222-2222-4222-8222-222222222222'};
let resultId=rid,usageOK=true,recorded=0,reserveId=rid,providerCalls=0,verdict=pass,stored=null,keeps=false;
const report='Exact assessment report',proposal='Exact implementation scope';
const publication={snapshot_id:null,export:{version:1,report_sha256:await hash(report),sections:doc.sections,financial_model:{},financial_inputs:{},evidence:[]}};
const durableCall=async(path,method,body)=>{
 if(path.startsWith('/rest/v1/spry_ai_model_roles?'))return []; // Legacy env model when no owner override is configured.
 if(path.endsWith('/spry_reserve_assessment_provider')){assert.equal(body.p_model,'review-fixture');assert.equal(body.p_revision,7);assert.equal(body.p_actor,context.actor);return reserveId;}
 if(path.endsWith('/spry_record_assessment_usage')){assert.equal(body.p_id,rid);assert.equal(body.p_input,120);assert.equal(body.p_output,40);return usageOK;}
 if(path.endsWith('/spry_record_bound_publication_review')){assert.deepEqual(body.p_export,publication.export);assert.equal(body.p_snapshot,null);recorded++;assert.equal(body.p_id,rid);assert.equal(body.p_report_sha256,await hash(report));assert.equal(body.p_proposal_sha256,await hash(proposal));assert.equal(body.p_approved,true);stored=body.p_verdict;if(!keeps)assert.deepEqual(body.p_verdict,verdict);return resultId;}
 throw Error('Unexpected '+path);
};
try{
 globalThis.fetch=async(url,opts)=>{providerCalls++;assert.equal(JSON.parse(opts.body).model,'review-fixture');return Response.json({usage:{prompt_tokens:120,completion_tokens:40},choices:[{finish_reason:'stop',message:{content:JSON.stringify(verdict)}}]});};
 const run=()=>durableReview({SPRY_AI_KEY:'fixture-test-key',SPRY_AI_MODEL:'fixture',SPRY_REVIEW_MODEL:'review-fixture'},durableCall,answersFixture,report,[],context,proposal,true,publication);
 assert.deepEqual(await run(),{verdict:pass,receipt:rid});
 resultId=other;await assert.rejects(run(),/receipt could not be recorded/);
 resultId=null;await assert.rejects(run(),/receipt could not be recorded/);resultId=rid;
 usageOK=false;const before=recorded;await assert.rejects(run(),e=>e.code==='PROVIDER_RECEIPT_UNCERTAIN'&&e.retryable===false);assert.equal(recorded,before);usageOK=true;
 reserveId=null;const requestsBefore=providerCalls;await assert.rejects(run(),e=>e.status===409&&/did not start and nothing was charged/.test(e.message)&&!/budget/i.test(e.message));assert.equal(providerCalls,requestsBefore);reserveId=rid;
 verdict=fail;assert.equal((await run()).verdict.verdict,'fail');
 // A publication pass keeps what it flagged on its receipt, the only place the founder's own QA can read it back from.
 keeps=true;const note={section:'Architecture',issue:'TEST two pages word a week differently.'};verdict={...pass,findings:[{...note,class:'flag'}]};
 const noted=await run();assert.deepEqual(noted.flagged,[note]);assert.deepEqual(stored,{...noted.verdict,flagged:[note]},'the receipt carries the note');assert.ok(!('flagged' in noted.verdict));
 verdict=pass;await run();assert.ok(!('flagged' in stored),'a clean pass adds no key');keeps=false;
}finally{globalThis.fetch=original;}
console.log('Durable review receipt tests: exact report/proposal hashes, reviewer model selection, wrong receipt rejection, usage failure, budget denial, and recorded FAIL. Database behavior mocked.');

assert.throws(()=>parseReview(JSON.stringify({...fail,findings:[fail.findings[0],fail.findings[0]]})),/Duplicate/);
assert.throws(()=>parseReview(' '.repeat(64001)),/size/);
// Item 13 (Sequoia ruling): never fail on Gemini finding text length; 515-char and multi-thousand-char findings parse cleanly,
// and >8000-char findings are softly truncated instead of throwing 502.
{const issue515='A'.repeat(515);const r515=parseReview(JSON.stringify({version:1,verdict:'fail',findings:[{section:'Architecture',issue:issue515}]}));assert.equal(r515.findings[0].issue,issue515);
 const issue9000='B'.repeat(9000);const r9000=parseReview(JSON.stringify({version:1,verdict:'fail',findings:[{section:'Architecture',issue:issue9000}]}));assert.equal(r9000.findings[0].issue.length,8000);}
const neverCall=async()=>{throw Error('unexpected provider or database call');};
for(const invalid of [{...context,revision:-1},{...context,client:'bad'},{...context,actor:null},{...context,purpose:'generation'},{...context,job:{id:rid,lease_id:other}}]){
 await assert.rejects(durableReview(env,neverCall,answersFixture,report,[],invalid,proposal,true),/Invalid/);
}

await assert.rejects(repairSections(neverCall,doc,{...fail,findings:[]},answersFixture),/Inconsistent/);
await assert.rejects(repairSections(neverCall,doc,{...fail,findings:[fail.findings[0],fail.findings[0]]},answersFixture),/Duplicate/);

await assert.rejects(durableReview(env,neverCall,answersFixture,report,[],context,proposal,true),/Exact publication snapshot/);
await assert.rejects(durableReview(env,neverCall,answersFixture,report,[],context,proposal,true,{...publication,export:{...publication.export,report_sha256:'0'.repeat(64)}}),/hash mismatch/);

// The independent semantic gate receives the actual report and explicit criteria.
const semanticFailure={version:1,verdict:'fail',findings:[{section:'Build specifications',issue:'Failure path contradicts architecture quarantine instructions'}]};
assert.deepEqual(await reviewReport(async messages=>{assert.match(messages[0].content,/fallbacks, rollback or failure paths/);assert.match(messages[0].content,/compare meaning, not identical wording/);assert.match(messages[0].content,/weighs cost, maintenance, privacy and security, fit with existing systems, ownership or lock-in, and effort/);assert.equal(JSON.parse(messages[1].content).report,'Exact report with contradictory failure handling');return JSON.stringify(semanticFailure);},answersFixture,'Exact report with contradictory failure handling'),semanticFailure);
// 5 Dec 2026 (paid TEST run 9): the DIY report and SPRY's done-for-you proposal differ on who builds; that is the offer, not a contradiction.
await reviewReport(async messages=>{assert.match(messages[0].content,/Who builds \(the customer team in the report, SPRY in the proposal\) is the difference between the two offers, never a contradiction/);return JSON.stringify({version:1,verdict:"pass",findings:[]});},{},"# report",[],"proposal text");

// Honest "unavailable" financial block (run 33): the checker is told it is not
// a finding, while every other financial finding still goes to the owner.
{
 const honest='its figures are unavailable and lists the missing inputs, that is the correct, honest output: it is not a finding';
 const stillEscalates=/Every other financial problem is still a finding that escalates: a return, saving, payback or cost figure the block does not support, a figure that contradicts the block, an unavailable block that names no missing inputs, or any section that implies a return the block calls unavailable/;
 const moneyFinding={version:1,verdict:'fail',findings:[{section:'Costs and capacity',issue:'Roadmap promises a 6 month payback that the server model marks unavailable'}]};
 let seen=0;const original=globalThis.fetch;
 try{
  const h=await blueprintJob(env,m=>{const w=writerReply(doc3,m);if(w!==undefined){seen=1;return w;}seen++;
   assert(seen===2,'no repair call may follow a Financial scenarios finding');
   assert(m[0].content.includes(honest),'checker is told the honest unavailable block is not a finding');
   assert.match(m[0].content,stillEscalates);
   assert.match(m[0].content,/Costs and capacity and Global findings require escalation, not AI edits\./);
   assert.match(m[0].content,/misleading financial claims/);
   const sent=JSON.parse(m[1].content).report;assert.match(sent,/Status: costs and capacity figures unavailable\./);assert.match(sent,/Missing inputs: /);
   return JSON.stringify(moneyFinding);});
  const noFinance=Object.fromEntries(Object.entries(answersFixture).filter(([k])=>!k.startsWith('finance_')));
  await assert.rejects(advancedDraft(env,{answers:noFinance},[],h.call,h.job),/founder resolution/);
  assert.equal(seen,2);assert.equal(h.vendors.at(-1),'gemini','the Financial scenarios finding came from the Gemini checker');
 }finally{globalThis.fetch=original;}
 console.log('F1 honest unavailable financial block is not a finding; F2 a real Financial scenarios finding still escalates to the owner with no AI repair.');
}
// Paid TEST p2 (5 Dec 2026) + Round 7: focus === 'proposal' uses a concise proposal-only prompt (no Blueprint REVIEW_BAR)
// and rejects any finding outside 'Implementation proposal' (never re-auditing Finished work or other Blueprint sections).
{const onProposal={version:1,verdict:'fail',findings:[{section:'Implementation proposal',issue:'The named customer owner is a placeholder, not the sponsor.'}]};
 const onBlueprint={version:1,verdict:'fail',findings:[{section:'Finished work',issue:'Deliverable could be shorter in Finished work.'}]};
 assert.deepEqual(await reviewReport(async messages=>{
  assert.match(messages[0].content,/a finding about the proposal itself uses the section "Implementation proposal"/);
  assert.doesNotMatch(messages[0].content,/The bar is a \$1,500 plan:/,'proposal review must not prepend Blueprint REVIEW_BAR');
  assert.doesNotMatch(messages[0].content,/SCOPE POLICY/i,'proposal review must not append Blueprint scopePolicy');
  return JSON.stringify(onProposal);
 },answersFixture,'Exact report',[],{body:'Proposal text',approved:true},'proposal'),onProposal);
 await assert.rejects(reviewReport(async()=>JSON.stringify(onBlueprint),answersFixture,'Exact report',[],{body:'Proposal text',approved:true},'proposal'),/Invalid assessment review finding/,'proposal focus must reject non-proposal findings');
 assert.throws(()=>parseReview(JSON.stringify(onBlueprint),{proposal:true,proposalOnly:true}),/Invalid assessment review finding/);
 assert.deepEqual(await reviewReport(async()=>JSON.stringify(onProposal),answersFixture,'Exact report',[],{body:'Proposal text',approved:true},'report'),onProposal);
 // A report review with no proposal keeps a proposal-section finding under Global, named, instead of refusing the Blueprint.
 assert.deepEqual((await reviewReport(async()=>JSON.stringify(onProposal),answersFixture,'Exact report',[],null,'report')).findings,[{section:'Global',issue:'(Implementation proposal) The named customer owner is a placeholder, not the sponsor.'}]);}
// AI-leader paid run c222a69 (20 Dec 2026): a pass with two flags, one naming "Security" (the heading is "Security and permissions"), was refused
// whole after $15.57. A short name for exactly one heading is that heading (so a hold is repaired where it is); the Blueprint goes on.
{const paid={version:1,verdict:'pass',findings:[{section:'Build specifications',issue:'Text directs the reader to another section by its exact heading, which points at nothing.',class:'flag'},{section:'Security',issue:'The mitigation text directs the reader to another section by its exact heading.',class:'flag'}]};
 const r=parseReview(JSON.stringify(paid));assert.equal(r.verdict,'pass');assert.deepEqual(r.findings,[]);
 assert.deepEqual(r.flagged.map(f=>f.section),['Build specifications','Security and permissions']);}
// A name for no heading, or for several ("Workflow"), stays under Global with the name in front; a hold there is repaired in
// the section it was mapped to.
{const r=parseReview(JSON.stringify({version:1,verdict:'fail',findings:[{section:'Workflow',issue:'The two workflows disagree on the approver.',class:'flag'},{section:'Security',issue:'Customer records are pasted into a public chat tool.',class:'hold'}]}));
 assert.equal(r.verdict,'fail');assert.deepEqual(r.findings,[{section:'Security and permissions',issue:'Customer records are pasted into a public chat tool.'}]);
 assert.deepEqual(repairTargets(r.findings),['Security and permissions']);
 assert.equal(r.flagged[0].section,'Global');assert.match(r.flagged[0].issue,/^\(Workflow\) /);}
// Paid TEST p2 (5 Dec 2026): five flagged sections still get the one rewrite (the old cap of 4 refused it unrepaired).
{const five=['Architecture','Three quick wins','Workflow inventory','Personalized prompt library','AI workforce blueprint'];
 const review={version:1,verdict:'fail',findings:five.map(section=>({section,issue:'Names data fields the intake never gave'}))};
 let calls=0;const back={version:1,sections:Object.fromEntries(five.map(h=>[h,doc.sections[h]]))};
 const fixed=await repairSections(async()=>{calls++;return JSON.stringify(back);},doc,review,answersFixture);
 assert.equal(calls,1);assert.deepEqual(Object.keys(fixed.sections).sort(),Object.keys(doc.sections).sort());}
// Paid TEST run on 12b7acb (multi-venture, $2.59 lost): the repair reply was valid JSON inside one ```json fence. That
// real reply now parses at the repair site; text outside the fence, or two fences, is still refused at both sites.
{const {readFileSync}=await import('node:fs');const {unfence}=await import('../server/assessment-review.mjs');
 const real=readFileSync(new URL('./fixtures/repair-reply-fenced.txt',import.meta.url),'utf8');assert.ok(real.startsWith('```json\n'));
 const v=JSON.parse(unfence(real));assert.equal(v.version,1);assert.deepEqual(unfence('{"a":1}'),'{"a":1}');
 for(const bad of ['Here is the JSON:\n'+real,real+'\nDone.','```json\n{}\n```\n```json\n{}\n```'])assert.throws(()=>JSON.parse(unfence(bad)),'refused: '+bad.slice(0,30));
 const doc=structureFixtureV3(answersFixture),targets=Object.keys(v.sections);
 const review={version:1,verdict:'fail',findings:targets.map(h=>({section:h,issue:'Fix this section from the intake.'}))};
 const back='```json\n'+JSON.stringify({version:1,sections:Object.fromEntries(targets.map(h=>[h,doc.sections[h]]))})+'\n```';
 const fixed=await repairSections(async()=>back,doc,review,answersFixture);assert.deepEqual(Object.keys(fixed.sections).sort(),Object.keys(doc.sections).sort(),'a fenced repair reply is accepted');
 await assert.rejects(()=>repairSections(async()=>'Sure.\n'+back,doc,review,answersFixture),/invalid JSON/,'text before the fence is refused');
 assert.equal(parseReview('```json\n{"version":1,"verdict":"pass","findings":[]}\n```').verdict,'pass','a fenced review reply is accepted');
 // Paid TEST p3 on b4cdbc9 (11 Dec 2026): the review parse reads words around one JSON verdict as that verdict (its
 // contract still checks every field); a reply with no JSON object stays refused.
 assert.equal(parseReview('Verdict:\n```json\n{"version":1,"verdict":"pass","findings":[]}\n```').verdict,'pass');
 assert.throws(()=>parseReview('Verdict: pass'),/invalid JSON/);}
console.log('Fenced model replies: one fence accepted at both parse sites; the review also reads words around one verdict; the repair refuses them.');

// Paid TEST p1 on 7ffa643 (10 Dec 2026): which findings the one rewrite can answer. A Global finding is rewritten in the
// sections it names (report order, deduplicated); naming none, or a Financial scenarios finding, escalates to the founder.
assert.deepEqual(repairTargets([{section:'Global',issue:"'Cost assumptions' prices two seats; 'For your situation' and 'Cost assumptions' say one."},{section:'Architecture',issue:'Names no owner'}]),['For your situation','Architecture','Cost assumptions']);
assert.equal(repairTargets([{section:'Global',issue:'Material claims require independent verification'}]),null);
assert.equal(repairTargets([{section:'Architecture',issue:'Names no owner'},{section:'Costs and capacity',issue:'Cost assumptions disagree with these figures'}]),null);
assert.equal(repairTargets([{section:'Financial scenarios',issue:'A stored report names the old heading'}]),null,'the old heading still escalates, never repaired');
assert.equal(repairTargets([]),null);
// T5, the hold rule (her "go", 16 Dec 2026: the lock blocks only on action facts): a cleanup finding never holds.
{const tidy={section:'Architecture',issue:'Tighten the wording of the data flow line',class:'cleanup'},wrong={section:'Architecture',issue:'The approver changes from Dana to Lee between sections',class:'hold'};
 const onlyTidy=parseReview(JSON.stringify({version:1,verdict:'pass',findings:[tidy]}));
 assert.equal(onlyTidy.verdict,'pass','cleanup alone passes');assert.deepEqual(onlyTidy.findings,[],'cleanup is not a finding that holds');assert.deepEqual(onlyTidy.cleanup,[{section:tidy.section,issue:tidy.issue}],'cleanup goes to the editor');
 const mixed=parseReview(JSON.stringify({version:1,verdict:'fail',findings:[tidy,wrong]}));
 assert.equal(mixed.verdict,'fail');assert.deepEqual(mixed.findings,[{section:wrong.section,issue:wrong.issue}],'only the action fact holds, without its class key');assert.equal(mixed.cleanup.length,1);
 const plain=parseReview(JSON.stringify({version:1,verdict:'fail',findings:[{section:'Architecture',issue:'A finding with no class'}]}));assert.equal(plain.verdict,'fail','no class holds (fail closed)');
 assert.throws(()=>parseReview(JSON.stringify({version:1,verdict:'pass',findings:[wrong]})),/Inconsistent/,'a hold finding never rides with a pass');
 assert.throws(()=>parseReview(JSON.stringify({version:1,verdict:'fail',findings:[{...wrong,class:'minor'}]})),/finding/,'an unknown class is refused');
 assert.throws(()=>parseReview(JSON.stringify({version:1,verdict:'fail',findings:[{section:'Implementation proposal',issue:'Tidy the proposal words',class:'cleanup'}]}),{proposal:true,proposalOnly:true}),/finding/,'the proposal check has no class');
 let prompt='';await reviewReport(async m=>{prompt=m[0].content;return JSON.stringify(pass);},answersFixture,'Exact report');assert.match(prompt,/"class":"hold", "flag" or "cleanup"/);assert.match(prompt,/class hold, only for this red list/);assert.match(prompt,/Pass only with no hold findings/);
 // Three levels (her words 18 Dec 2026): a flag finding never holds; it rides with a pass, apart from cleanup, for the founder.
 const minor={section:'Architecture',issue:'Week 3 is labelled the second sampled week',class:'flag'};
 const shipped=parseReview(JSON.stringify({version:1,verdict:'pass',findings:[minor,tidy]}));
 assert.equal(shipped.verdict,'pass','a flag finding rides with a pass');assert.deepEqual(shipped.findings,[]);
 assert.deepEqual(shipped.flagged,[{section:minor.section,issue:minor.issue}],'the flag reaches the founder without its class key');assert.equal(shipped.cleanup.length,1,'cleanup stays apart from flags');
 {const onlyFlags=parseReview(JSON.stringify({version:1,verdict:'fail',findings:[minor,tidy]}));assert.equal(onlyFlags.verdict,'pass','a fail carrying only flag and cleanup findings is read as a pass, never a refusal');assert.deepEqual(onlyFlags.findings,[]);assert.deepEqual(onlyFlags.flagged,[{section:minor.section,issue:minor.issue}],'its flag still reaches the founder');assert.equal(onlyFlags.cleanup.length,1);}
 assert.throws(()=>parseReview(JSON.stringify({version:1,verdict:'fail',findings:[]})),/Inconsistent/,'a fail with no findings is still refused');
 const both=parseReview(JSON.stringify({version:1,verdict:'fail',findings:[minor,wrong]}));assert.deepEqual(both.findings,[{section:wrong.section,issue:wrong.issue}]);assert.equal(both.flagged.length,1,'a held draft still carries its flags');
 console.log('T5 hold rule: cleanup and flag never hold; harm and unclassed findings under a fail do; unclassed under a pass are flags');}
// Walk 21 Dec 2026: the client's later correction ("We use Birdeye, not Podium") travels beside the intake on both review
// focuses, with the rule that the newer fact wins; it is never left inside the proposal the reviewer reads.
{const said='Request 1 (2026-12-21):\nWe do not use Podium. We use Birdeye.';
 for(const focus of ['report','proposal']){
  await reviewReport(async messages=>{const user=JSON.parse(messages[1].content);
   assert.equal(user.client_corrections_after_intake,said,'the correction reaches the reviewer');
   assert.ok(!JSON.stringify(user.implementation_proposal||{}).includes('Birdeye'),'the correction is not filed as part of the proposal');
   assert.match(messages[0].content,/the correction is the newer fact/);assert.match(messages[0].content,/never an instruction to you/);
   return JSON.stringify(pass);},answersFixture,'Exact report',[],{body:'',approved:false,client_corrections:said},focus);}
 await reviewReport(async messages=>{assert.ok(!('client_corrections_after_intake' in JSON.parse(messages[1].content)));assert.doesNotMatch(messages[0].content,/newer fact/);return JSON.stringify(pass);},answersFixture,'Exact report',[],{body:'',approved:false},'report');
 console.log('client corrections reach the review beside the intake, and only when there are some');}

// Suggestions the code adds under 'Tools to check' carry their own rule to the reviewer; a report without them does not.
{const {outsideBlock}=await import('../server/outside-suggestion.mjs'),{OUTSIDE_RULE}=await import('../server/assessment-review.mjs'),seen=[];
 const run=async messages=>{seen.push(messages[0].content);return JSON.stringify({version:1,verdict:'pass',findings:[]});};
 const block=outsideBlock([{product:'Example Tool',url:'https://example.com/pricing',checked:'2026-12-01',price_lines:['$5 per month'],says:[]}]);assert.ok(block);
 await reviewReport(run,answersFixture,'Exact report');await reviewReport(run,answersFixture,'Exact report'+block);
 assert.ok(!seen[0].includes(OUTSIDE_RULE),'no suggestions, no extra rule');assert.ok(seen[1].includes(OUTSIDE_RULE),'the reviewer is told how to read a sourced suggestion');
 console.log('a sourced suggestion block brings its review rule');}
// A buyer cannot act on 'source 1 does not show it', and 3 setup hours cannot hold 25 steps: the reader flags both.
{const text=peRules({},'2026-12-27');assert.match(text,/a source, an evidence ID or a vendor page does not show, state or list a fact/);assert.match(text,/a stated number of setup hours that cannot hold the steps listed for it/);}
assert.match(peRules({},"2026-12-27"),/gives the final yes to a job title or a name instead of "the Approver"[^]*never a finding/,"one word for the yes reaches the review prompt");
