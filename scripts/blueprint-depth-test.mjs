// Thick Blueprints (her rulings 5 Dec 2026): every listed workflow ranked W1..Wn with its own plan and no cap, depth
// floors per section, suggested next workflows (drawn from the buyer's own answers) only when fewer than 3 are listed,
// and the split writer that lets any count up to WORKFLOW_MAX fit inside one job lease.
import {STARTERS} from '../assets/intake-v2.js';
import assert from 'node:assert/strict';
import {parseStructure,renderStructure,DEPTH,SUGGESTED,UNPLANNED,UNPLANNED_LEAD,ROADMAP} from '../server/assessment-structure.mjs';
import {validateAssessmentQuality,publicationDetails} from '../server/assessment-qa.mjs';
import {attachFinancialModel,financialInputSnapshot} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {hash} from '../server/commercial.mjs';
import {publicationExport,exportResponse} from '../server/assessment-exports.mjs';
import {captureRender,volumeText} from './volume-text.mjs';
import {decisionDocuments} from '../server/assessment-decision.mjs';
import {renderLLMHandoff} from '../server/assessment-llm-handoff.mjs';
import {modelRequest} from '../server/ai-providers.mjs';
import {reviewReport,REVIEW_BAR} from '../server/assessment-review.mjs';
import {intakeQuestions,buyers,workflowExamples} from '../assets/assessment-questions.js';
import {REPORT_MAX,EXPORT_MAX,MESSAGE_MAX,REPORT_MAX_V6} from '../server/blueprint-limits.mjs';
import {readFileSync} from 'node:fs';
import {writeBlueprint,checkPart,partPlan,mergeParts,FINISH_SECTIONS,PART_CALLS_MAX,PART_SECTIONS,sharedSections,WORKFLOW_MAX,PART_PARALLEL,promptsPerWorkflow,sharedPrompt,partPrompt,finishPrompt} from '../server/blueprint-writer.mjs';
import {structureFixtureV3,answersFixture,multiAnswersFixture,eightAnswersFixture,listedAnswersFixture,writerReply} from './assessment-structure-fixture.mjs';

const parse=(doc,answers)=>validateAssessmentQuality(parseStructure(JSON.stringify(doc),answers,{version:5}),answers,[]);
const refused=(doc,answers,re)=>assert.throws(()=>parse(doc,answers),re);
const clone=d=>structuredClone(d);

// D1 depth floors: every floored field of every section, cut one character under its floor, is refused by name.
{const doc=structureFixtureV3(multiAnswersFixture,{n:4});parse(doc,multiAnswersFixture);let checked=0;
 for(const [heading,floors] of Object.entries(DEPTH)){if(!doc.sections[heading])continue;
  for(const [k,min] of Object.entries(floors)){const d=clone(doc);const hardFloor=Math.min(20,Math.floor(min*0.5));d.sections[heading][0][k]=d.sections[heading][0][k].slice(0,Math.max(1,hardFloor-1)).trimEnd();
   refused(d,multiAnswersFixture,new RegExp('Depth floor: '+heading.replace(/[/()]/g,'\\$&')+' / '+k));checked++;}}
 assert.ok(checked>=50,'every floor was exercised ('+checked+')');}

// D2 no cap and ranking: 4 and 8 listed workflows each get their own plan, ranked W1..Wn.
for(const [answers,n] of [[multiAnswersFixture,4],[eightAnswersFixture,8]]){const doc=structureFixtureV3(answers,{n});const ok=parse(doc,answers);
 assert.equal(ok.sections['Workflow inventory'].length,n);for(const h of PART_SECTIONS.filter(h=>h!==ROADMAP&&h!=='Personalized prompt library'))assert.equal(ok.sections[h].length,n,h);
 assert.equal(ok.sections[ROADMAP].length,3*n);
 const swapped=clone(doc);const p=swapped.sections['Prioritized opportunities'];[p[0],p[1]]=[p[1],p[0]];refused(swapped,answers,/Prioritized opportunities record 1 must be W1 with priority starting Rank 1 of /);
 const misranked=clone(doc);misranked.sections['Prioritized opportunities'][2].priority=misranked.sections['Prioritized opportunities'][2].priority.replace(/^Rank 3 of \d+/,'Rank 1 of '+n);refused(misranked,answers,/record 3 must be W3/);
 const dropped=clone(doc);dropped.sections['Workflow inventory'].pop();assert.throws(()=>parse(dropped,answers),/Depth floor|Missing workflow coverage|needs/);
 assert.equal(SUGGESTED in ok.sections,false,'no suggested section at '+n+' workflows');}

// D3 suggested next workflows: present only under 3 listed, labelled with the next rank, citing friction/goals/team.
{const one=structureFixtureV3(answersFixture,{n:1});const ok=parse(one,answersFixture);assert.ok(ok.sections[SUGGESTED].length>=1);
 const s=ok.sections[SUGGESTED][0];assert.equal(s.rank,'Suggested from your answers, rank 2');assert.ok(['friction','goals','team'].includes(s.fact_key));assert.ok(answersFixture[s.fact_key].includes(s.fact_quote));
 const label=clone(one);label.sections[SUGGESTED][0].rank='Rank 2';refused(label,answersFixture,/rank must be exactly: Suggested from your answers, rank 2/);
 const tools=clone(one);tools.sections[SUGGESTED][0].fact_key='tools';tools.sections[SUGGESTED][0].fact_quote=answersFixture.tools;refused(tools,answersFixture,/cites the friction, goals or team answer/);
 const invented=clone(one);invented.sections[SUGGESTED][0].fact_quote='a workflow the buyer never wrote';refused(invented,answersFixture,/Unmatched intake evidence: Suggested next workflows/);
 const repeat=clone(one);repeat.sections[SUGGESTED][0].name=one.sections['Workflow inventory'][0].name;refused(repeat,answersFixture,/repeats a listed workflow/);
 const missing=clone(one);delete missing.sections[SUGGESTED];refused(missing,answersFixture,/Unexpected version or section set/);
 const four=structureFixtureV3(multiAnswersFixture,{n:4});four.sections[SUGGESTED]=one.sections[SUGGESTED];refused(four,multiAnswersFixture,/Unexpected version or section set/);}

// D4 part plan: one round of at most PART_PARALLEL calls up to WORKFLOW_MAX; past it the job stops for her (URGENT path).
{const ids=n=>Array.from({length:n},(_,i)=>'W'+(i+1));
 assert.deepEqual(partPlan(ids(1)),[['W1']]);assert.deepEqual(partPlan(ids(8)).map(b=>b.length),[2,2,2,2]);
 // v7 (PD21, plan ambiguity 1): two workflows a part call, 15 workflows are 8 parts in two rounds of at most PART_PARALLEL;
 // the caps are pinned in scripts/blueprint-call-plan-test.mjs against supabase/blueprint-editor-rounds.sql.
 assert.deepEqual(partPlan(ids(15)).map(b=>b.length),[2,2,2,2,2,2,2,1]);assert.deepEqual(partPlan(ids(13)).map(b=>b.length),[2,2,2,2,2,2,1]);
 assert.ok(partPlan(ids(WORKFLOW_MAX)).every(b=>b.length<=2));
 {const sql=readFileSync(new URL('../supabase/blueprint-editor-rounds.sql',import.meta.url),'utf8');
  assert.ok(sql.includes("$s$when 'generation_part' then "+PART_CALLS_MAX+" when 'repair' then 5"),'the migration sets the cap the writer relies on');}
 assert.equal(WORKFLOW_MAX,15);
 // Paid TEST batch on 0d713fa (10 Dec 2026, p3 p4 p7): a check retried once on a network failure and a second repair round
 // need the database to reserve them; blueprint-review-rounds.sql raises only the two check caps, after finishing-part.
 {const sql=readFileSync(new URL('../supabase/blueprint-review-rounds.sql',import.meta.url),'utf8');
  assert.ok(sql.includes("new_text constant text:=$s$when 'generation_part' then 7 when 'repair' then 2 when 'draft_review' then 2 when 'repair_review' then 4 else 1 end)$s$;"),'two first checks, four repair checks, repair and parts unchanged');
  const inv=await import('./activation/acceptance-inventory.mjs'),files=inv.additiveMigrations.map(([,f])=>f);
  assert.ok(files.indexOf('blueprint-review-rounds.sql')>files.indexOf('blueprint-finishing-part.sql'),'applied after finishing-part');
  assert.ok(inv.smokeFixtures.includes('blueprint-review-rounds-smoke.sql'));assert.match(inv.schemaProbeSQL,/then 4 else 1 end' in .{0,200}as blueprint_review_rounds/);
  assert.match(readFileSync(new URL('./p0-local-payment-acceptance.mjs',import.meta.url),'utf8'),/const jobState=sql\(`[^`]*' repair_error='\|\|coalesce\(\(select case when a\.ai_review like '\{%' then a\.ai_review::jsonb->>'repair_error'/,'the harness failure line prints the recorded repair error');
  assert.match(readFileSync(new URL('../supabase/blueprint-finishing-part.sql',import.meta.url),'utf8'),/applied constant text:=\$s\$when 'generation_part' then 7 when 'repair' then 2 \$s\$;/,'finishing-part stays a no-op after review-rounds');}
 for(const n of [1,2,3,4,8,20]){const [lo,hi]=promptsPerWorkflow(n);assert.ok(lo>=2&&lo*n>=5&&hi*n<=Math.max(9,3*n)&&lo<=hi,'prompts '+n);}}

// D5 the split writer on 8 workflows: one shared call, three part calls (at most PART_PARALLEL at once), each part
// returns its workflows in scrambled order, and the merge equals the one-document Blueprint and passes the same QA.
const fakeWriter=(doc,{bad={}}={})=>{const calls=[];let open=0,peak=0;
 const run=async(messages,purpose)=>{const sys=messages[0].content;calls.push({purpose,sys});open++;peak=Math.max(peak,open);await new Promise(r=>setTimeout(r,5));open--;
  const n=doc.sections['Workflow inventory'].length;
  if(purpose==='generation'||/SHARED PART/.test(sys)&&purpose==='repair')return JSON.stringify({version:doc.version,sections:Object.fromEntries(sharedSections(n,UNPLANNED in doc.sections).map(h=>[h,doc.sections[h]]))});
  if(/FINISHING PART/.test(sys))return JSON.stringify({version:doc.version,sections:Object.fromEntries(FINISH_SECTIONS.map(h=>[h,doc.sections[h]]))});
  if(/GROWTH PART|SPONSOR PART/.test(sys))return writerReply(doc,messages);
  const ids=/writes the plan for only ([W\d, ]+) of the/.exec(sys)[1].split(', ');
  const sections=Object.fromEntries(PART_SECTIONS.map(h=>[h,doc.sections[h].filter(r=>ids.includes(r.workflow_id)).sort((a,b)=>b.workflow_id.localeCompare(a.workflow_id))]));
  if(bad[ids[0]]&&purpose!=='repair')sections.Architecture[0]={...sections.Architecture[0],workflow_id:'W99'};
  if(bad[ids[0]]==='twice')sections.Architecture[0]={...sections.Architecture[0],workflow_id:'W99'};
  return JSON.stringify({version:doc.version,sections});};
 return {run,calls,peak:()=>peak};};
const input=JSON.stringify({answers:eightAnswersFixture});
// The merged document lists each section's records in rank order (the fixture interleaves its prompt library).
const ranked=doc=>{const d=clone(doc),n=id=>Number(id.slice(1));d.sections['Personalized prompt library']=d.sections['Personalized prompt library'].map((r,i)=>[r,i]).sort(([a,i],[b,j])=>n(a.workflow_id)-n(b.workflow_id)||i-j).map(([r])=>r);return d;};
{const doc=structureFixtureV3(eightAnswersFixture,{n:8}),w=fakeWriter(doc);const out=await writeBlueprint(w.run,' RULES',input);
 assert.deepEqual(JSON.parse(out.raw),ranked(doc),'merged Blueprint equals the one-document Blueprint');parse(JSON.parse(out.raw),eightAnswersFixture);
 // Elevation (6 Dec 2026): one more call, the finishing part. v7 PD21 step 3: the growth call runs after the parts and
 // before the finishing call (no sponsor call for an owner): shared + 4 parts + growth + finish = 7.
 assert.deepEqual(w.calls.map(c=>c.purpose),['generation','generation_part','generation_part','generation_part','generation_part','generation_part','generation_part']);assert.equal(out.calls,7);
 assert.ok(/SPLIT WRITING, GROWTH PART/.test(w.calls[5].sys),'the growth call follows the parts');
 assert.ok(/SPLIT WRITING, FINISHING PART/.test(w.calls[6].sys)&&/This buyer's family is owner/.test(w.calls[6].sys)&&!/Finished work has one record each/.test(w.calls[6].sys),'the finishing call writes this buyer family and no Finished work (v8 P7)');
 assert.ok(w.calls.slice(1,5).every(c=>/FINISHED WORK: Finished work has one record per workflow/.test(c.sys)),'each part call writes its own workflows\' Finished work');assert.equal(out.repairs,0);
 assert.ok(w.peak()<=PART_CALLS_MAX&&w.peak()>=2,'parts run in parallel, never past the limit ('+w.peak()+')');
 assert.ok(w.calls.every(c=>c.sys.endsWith(' RULES')),'every call carries the shared scope, evidence and QA rules');
 assert.ok(/W1, W2 of the 8/.test(w.calls[1].sys)&&/W7, W8 of the 8/.test(w.calls[4].sys));
 const roadmap=JSON.parse(out.raw).sections[ROADMAP].map(r=>r.window+r.workflow_id).join(',');assert.match(roadmap,/^30W1,30W2,.*30W8,60W1,.*90W8$/);}
// D6 one bad part is rewritten once (that part only, purpose repair); a second bad answer is refused, never published.
{const doc=structureFixtureV3(eightAnswersFixture,{n:8});
 const w=fakeWriter(doc,{bad:{W3:'once'}});const budget={left:1};const out=await writeBlueprint(w.run,' RULES',input,budget);
 assert.deepEqual(JSON.parse(out.raw),ranked(doc));assert.equal(out.repairs,1);assert.equal(budget.left,0);assert.equal(w.calls.filter(c=>c.purpose==='repair').length,1);
 const w2=fakeWriter(doc,{bad:{W3:'twice'}});await assert.rejects(writeBlueprint(w2.run,' RULES',input,{left:1}),/Structured assessment: Missing workflow coverage: Architecture/);
 const w3=fakeWriter(doc,{bad:{W1:'once',W3:'once'}});await assert.rejects(writeBlueprint(w3.run,' RULES',input,{left:1}),/Structured assessment:/);}
// A part that also writes a record for a workflow outside its batch is refused (the merge would carry a duplicate).
{const doc=structureFixtureV3(eightAnswersFixture,{n:8}),own=['W1','W2','W3'];const sections=Object.fromEntries(PART_SECTIONS.map(h=>[h,doc.sections[h].filter(r=>own.includes(r.workflow_id))]));
 checkPart(JSON.stringify({version:5,sections}),own,8);sections.Architecture.push(doc.sections.Architecture.find(r=>r.workflow_id==='W5'));
 assert.throws(()=>checkPart(JSON.stringify({version:5,sections}),own,8),/Unknown workflow reference: Architecture/);}
// v8 P7: each part writes its own workflows' Finished work, in any order (the merge ranks it), each a named finished piece.
{const doc=structureFixtureV3(eightAnswersFixture,{n:8}),own=['W1','W2','W3'];const sections=Object.fromEntries(PART_SECTIONS.map(h=>[h,doc.sections[h].filter(r=>own.includes(r.workflow_id))]));
 sections['Finished work'].reverse();checkPart(JSON.stringify({version:5,sections}),own,8);
 sections['Finished work'][0]={...sections['Finished work'][0],deliverable_kind:'advice'};
 assert.throws(()=>checkPart(JSON.stringify({version:5,sections}),own,8),/deliverable_kind must be one of/,'a part whose finished piece is advice is refused');
 sections['Finished work'].pop();assert.throws(()=>checkPart(JSON.stringify({version:5,sections}),own,8),/Missing workflow coverage: Finished work/,'a part missing a workflow\'s record is refused');}
// D7 merge order is the rank order, whatever order the parts come back in.
{const doc=structureFixtureV3(eightAnswersFixture,{n:8}),ids=doc.sections['Workflow inventory'].map(r=>r.workflow_id);
 const shared={sections:Object.fromEntries(sharedSections(8).map(h=>[h,doc.sections[h]]))};
 const part=b=>({sections:Object.fromEntries(PART_SECTIONS.map(h=>[h,doc.sections[h].filter(r=>b.includes(r.workflow_id))]))});
 assert.deepEqual(mergeParts(shared,[part(['W7','W8']),part(['W1','W2','W3']),part(['W4','W5','W6'])],ids,{sections:Object.fromEntries(FINISH_SECTIONS.map(h=>[h,doc.sections[h]]))},{sections:{'Growth moves':doc.sections['Growth moves']}}),ranked(doc));}
// D8 more than WORKFLOW_MAX listed (her rulings 5 Dec 2026: "15 max not 20", no email to her, and "they
// can request another blueprint with the missing workflows dont offer that free"): every one is ranked, the top 15 get
// full plans, the rest are listed by rank with one line each; the writer finishes with no URGENT stop.
for(const listed of [16,20]){const answers=listedAnswersFixture(listed),doc=structureFixtureV3(answers,{n:WORKFLOW_MAX,listed});const ok=parse(doc,answers);
 assert.equal(ok.sections['Workflow inventory'].length,WORKFLOW_MAX);assert.equal(ok.sections[ROADMAP].length,3*WORKFLOW_MAX);
 assert.deepEqual(ok.sections[UNPLANNED].map(r=>r.rank),Array.from({length:listed-WORKFLOW_MAX},(_,i)=>`Rank ${WORKFLOW_MAX+i+1} of ${listed}`));
 assert.match(ok.sections['Prioritized opportunities'][0].priority,new RegExp('^Rank 1 of '+listed+':'));
 const text=renderStructure(ok),section=text.slice(text.indexOf(UNPLANNED+'\n'),text.indexOf('\n\nFinished work\n'));
 assert.ok(section.startsWith(UNPLANNED+'\n'+UNPLANNED_LEAD+'\n1. '),'the section opens with the plain lead line');assert.match(section,/plans in full the 15 workflows with the biggest impact/);assert.match(section,/departmental \$1,500 Blueprint.*Custom Partnership/);
 assert.doesNotMatch(section,/free/i);assert.doesNotMatch(section,/revision/i);assert.equal((section.match(/ record\n/g)||[]).length,listed-WORKFLOW_MAX);
 // The founder-editable text round-trips through the publication parser with the lead line in place.
 assert.equal(publicationDetails(attachFinancialModel(text,answers,{draft:true}),answers).structured.sections[UNPLANNED].length,listed-WORKFLOW_MAX);
 const w=fakeWriter(doc),out=await writeBlueprint(w.run,' RULES',JSON.stringify({answers}));
 assert.deepEqual(w.calls.map(c=>c.purpose),['generation',...Array(partPlan(Array.from({length:WORKFLOW_MAX})).length+2).fill('generation_part')]);assert.equal(out.repairs,0);
 parse(JSON.parse(out.raw),answers);assert.equal(JSON.parse(out.raw).sections[UNPLANNED].length,listed-WORKFLOW_MAX);
 // Refused: a 16th planned workflow, the list at fewer than 15 planned, a wrong rank, a listed one repeated as unplanned.
 refused(structureFixtureV3(answers,{n:WORKFLOW_MAX+1}),answers,/at most 15 workflows/);
 const early=clone(structureFixtureV3(answers,{n:WORKFLOW_MAX-1}));early.sections[UNPLANNED]=doc.sections[UNPLANNED];refused(early,answers,/Unexpected version or section set/);
 const rank=clone(doc);rank.sections[UNPLANNED][0].rank='Rank 17 of '+listed;refused(rank,answers,/rank must be exactly: Rank 16 of/);
 const dup=clone(doc);dup.sections[UNPLANNED][0].fact_quote=doc.sections['Workflow inventory'][0].fact_quote;refused(dup,answers,/repeats a planned workflow/);}
// Exactly 15 listed: 15 full plans, no unplanned list.
{const answers=listedAnswersFixture(15),ok=parse(structureFixtureV3(answers,{n:15}),answers);assert.equal(ok.sections['Workflow inventory'].length,15);assert.equal(ok.sections[ROADMAP].length,45);assert.equal(UNPLANNED in ok.sections,false);}
// D9 size limits hold the largest Blueprint: 15 full plans plus a long unplanned list fit the report limit, and a
// message carrying that report and its structured snapshot is accepted by every provider request.
{const answers=listedAnswersFixture(40),doc=structureFixtureV3(answers,{n:WORKFLOW_MAX,listed:40}),text=attachFinancialModel(renderStructure(doc),answers,{draft:true});
 assert.ok(text.length<REPORT_MAX,'largest fixture report '+text.length+' fits REPORT_MAX');
 // Real drafts run longer than the floors: about 37,000 characters for one workflow and 18,000 per further one (TEST
 // Blueprints of 5 Dec 2026), plus up to 80 unplanned lines of about 400.
 assert.ok(REPORT_MAX>=37000+(WORKFLOW_MAX-1)*18000+80*400,'REPORT_MAX holds a real 15-workflow Blueprint');
 // The database enforced the v6 numbers (supabase/blueprint-richer-limits.sql); v7 moves the report cap to REPORT_MAX
 // (supabase/blueprint-report-v7-limits.sql, scripts/report-size-v7-test.mjs).
 const sql=readFileSync(new URL('../supabase/blueprint-richer-limits.sql',import.meta.url),'utf8');
 assert.equal((sql.match(new RegExp('not between 100 and '+REPORT_MAX_V6+'\\$s\\$','g'))||[]).length,3,'three report guards carry the v6 cap');
 assert.equal((sql.match(new RegExp('octet_length\\(p_export::text\\)>'+EXPORT_MAX+'\\$s\\$','g'))||[]).length,3,'three export guards carry EXPORT_MAX');
 assert.match(sql,new RegExp("replace\\(c\\.d,'45000','"+REPORT_MAX_V6+"'\\),'200000','"+EXPORT_MAX+"'\\)"));
 const big=text+JSON.stringify(doc.sections);assert.ok(big.length<=MESSAGE_MAX);
 for(const provider of ['anthropic','gemini','openai'])modelRequest({provider,model:'fixture-model',key:'fixture-key'},[{role:'system',content:'Check.'},{role:'user',content:big}]);
 assert.throws(()=>modelRequest({provider:'anthropic',model:'fixture-model',key:'fixture-key'},[{role:'user',content:'x'.repeat(MESSAGE_MAX+1)}]),/Invalid AI message content/);}
// D10 the AI handoff and the decision files name each roadmap row's workflow, and carry the ranked-not-planned list.
{const answers=listedAnswersFixture(17),doc=structureFixtureV3(answers,{n:WORKFLOW_MAX,listed:17});parse(doc,answers);
 const report=attachFinancialModel(renderStructure(doc),answers,{draft:true}),digest=await hash(report);
 const pub={report,report_sha256:digest,published_at:'2026-12-05T00:00:00Z',proposal:'',export_json:{version:1,report_sha256:digest,sections:doc.sections,financial_model:calculateFinancialModel(answers),financial_inputs:financialInputSnapshot(answers),evidence:[]}};
 const data=await publicationExport(pub,answers),handoff=renderLLMHandoff(data,answers),packet=decisionDocuments(data);
 const w2=doc.sections['Workflow inventory'][1].name;
 assert.ok(handoff.includes('DAYS 31-60 — W2 '+w2+': '),'handoff roadmap row names its workflow');
 assert.match(handoff,/RANKED, NOT PLANNED IN THIS BLUEPRINT\n\nRank 16 of 17 — [^\n]+\nRank 17 of 17 — /);
 const text=id=>packet.documents.find(d=>d.id===id).groups.map(g=>[g.title,...g.lines].join('\n')).join('\n');
 for(const id of ['decision-memo','implementation-plan'])assert.ok(text(id).includes('Workflow: W2 — '+w2),id+' roadmap names W2');
 assert.match(text('implementation-plan'),/Workflows we ranked but did not plan in detail — record 2\nrank: Rank 17 of 17/);
 // Every download a buyer gets works at 15 planned workflows plus the ranked list.
 const render=captureRender();for(const f of ['blueprint-pdf','workbook-pdf','plan-tracker','leadership-slides','handoff-zip','json','llm-handoff']){const r=await exportResponse(pub,answers,f,{render});assert.equal(r.status,200,f);assert.ok((await r.arrayBuffer()).byteLength>100,f);}
 const v=await volumeText(pub,answers);for(const t of [v.blueprint,v.workbook])assert.ok(t.includes(w2),'each volume names W2');
 assert.ok(/Rank 17 of 17/.test(v.blueprint+v.workbook),'the ranked-only workflows print in a volume');}
// D11 the independent check (a different model reads meaning) is told to flag too few workflows, a ranking the intake
// does not support, a suggestion not drawn from the buyer's answers, and any free offer in the ranked list.
{let sys='';await reviewReport(async m=>{sys=m[0].content;return JSON.stringify({version:1,verdict:'pass',findings:[]});},answersFixture,'Executive summary\nfixture report');
 for(const rule of [/Flag under Workflow inventory any named workflow that has no plan of its own and is not listed under Workflows we ranked but did not plan in detail/,/Flag under Prioritized opportunities a ranking the intake does not support/,/Flag under Suggested next workflows any suggestion that is not drawn from the friction, goals or team answer/,/offers a free revision, a swap or a price/])assert.match(sys,rule);}
// D12 the intake asks for at least 3 workflows, with 3 short examples matched to the role the buyer picked; the form
// redraws the question when the role changes.
{const q=a=>intakeQuestions(a).find(([k])=>k==='workflows')[1];
 for(const role of Object.keys(buyers)){const text=q({automation_scope:'business',buyer_family:role}),ex=workflowExamples[role];
  assert.match(text,/^List at least 3 recurring workflows/);assert.equal(ex.length,3,role);for(const e of ex)assert.ok(text.includes(e),role+': '+e);assert.ok(text.includes('the 15 with the biggest impact get full plans'));}
 assert.notEqual(workflowExamples.owner.join(),workflowExamples.individual.join(),'examples differ by role');
 assert.doesNotMatch(q({}),/For example/,'no examples before a role is picked');
 // Intake v2 (11 Dec 2026): the page offers each buyer type its own starter workflows (12-15, panel decision), and a
 // type pick redraws the page so the starters follow the new type.
 for(const t of Object.keys(STARTERS)){assert.ok(STARTERS[t].length>=12&&STARTERS[t].length<=15,t);}
 assert.notEqual(STARTERS.owner.join(),STARTERS.individual.join(),'starters differ by type');
 const form=readFileSync(new URL('../assets/intake-v2-form.js',import.meta.url),'utf8');
 assert.match(form,/STARTERS\[t\]/);assert.match(form,/changed\(true\);\s*\}\);/);assert.match(form,/if\(structural\)redraw\(\)/);assert.match(form,/function redraw\(\)\{[^]*?\n  draw\(\);/,"redraw draws the whole page, then puts focus back");}
// D13 writer-to-reviewer rubric alignment (7 Dec 2026): REVIEW_BAR matches top-3 flow schema (no W4 Catch-22),
// and writer prompts receive the ranking, quick-wins, AI-vs-formula, Finished-work parity, and solo-tonight rules upfront.
{assert.doesNotMatch(REVIEW_BAR,/a flow per workflow/,'REVIEW_BAR must not contradict top-3 flow schema');
 assert.match(REVIEW_BAR,/ai_leader:.*a flow for each of the first three ranked workflows \(W1–W3, matching schema\)/);
 assert.match(REVIEW_BAR,/technology:.*a flow for each of the first three ranked workflows \(W1–W3, matching schema\)/);
 assert.match(sharedPrompt(),/RANKING RULE.*goals answer names first as W1/);
 assert.match(sharedPrompt(),/QUICK WINS RULE.*ready-to-paste text/);
 assert.match(partPrompt(['W1','W2'],3),/AI-VS-FORMULA RULE.*spreadsheet formula/);
 assert.match(partPrompt(['W1','W2'],3),/FINISHED WORK: Finished work has one record per workflow/);assert.doesNotMatch(finishPrompt(['W1','W2','W3'],'solo','2026-12-07'),/FINISHED WORK:/);
 assert.match(finishPrompt(['W1','W2','W3'],'solo','2026-12-07'),/SOLO TONIGHT RULE/);
 assert.doesNotMatch(finishPrompt(['W1','W2','W3'],'owner','2026-12-07'),/SOLO TONIGHT RULE/);}
console.log('blueprint-depth-test: ok');
