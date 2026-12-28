// Claude writes, Gemini checks, on the production durable path (owner-dashboard routes, sealed keys, metered
// reservations). Vendors are mocked; nothing leaves the machine.
import assert from 'node:assert/strict';
import {advancedDraft} from '../server/automation.mjs';
import {keyFingerprint,REFUSED} from '../server/client-text-lanes.mjs';
import {encryptProviderKey,modelRequest,readModelResponse,providerUsage,MODEL_MAX_OUTPUT,CLAUDE_WRITER_MAX_OUTPUT,REVIEW_MAX_OUTPUT,MODEL_TIMEOUT_MS,CLAUDE_WRITER_TIMEOUT_MS,modelTimeout,anthropicMessageFromStream} from '../server/ai-providers.mjs';
import {remote} from '../server/funnel.mjs';
import {classifyModelFailure} from '../server/assessment-jobs.mjs';
import {answersFixture,structureFixtureV3 as structureFixture,writerReply,asEdits,isDeskRead,NO_FAULTS} from './assessment-structure-fixture.mjs';
import {structurePrompt} from '../server/assessment-structure.mjs';
import {catalog} from '../server/commercial.mjs';

const env={SPRY_PROVIDER_KEY_ENCRYPTION_SECRET:'ab'.repeat(32),SPRY_AI_KEY:'sk-legacy-openai-fixture-key',SPRY_AI_MODEL:'gpt-4.1-mini'};
const CLAUDE_KEY='sk-ant-fixture-'+'c'.repeat(30),GEMINI_KEY='AIza'+'g'.repeat(35);
const sealed={anthropic:await encryptProviderKey(env,CLAUDE_KEY),gemini:await encryptProviderKey(env,GEMINI_KEY)};
// The checker's Gemini key is WKYS's billed key: the activation writes its fingerprint (server/client-text-lanes.mjs).
env.SPRY_GEMINI_PAID_KEY_SHA256=await keyFingerprint(GEMINI_KEY);
const roles={blueprint_generation:{role:'blueprint_generation',provider:'anthropic',model:'claude-opus-5-5',enabled:true,input_rate:5,output_rate:20,version:1},
 independent_review:{role:'independent_review',provider:'gemini',model:'gemini-3.1-pro-preview',enabled:true,input_rate:4,output_rate:18,version:1}};
const job={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',lease_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',reserved_microusd:0};
const good=JSON.stringify(structureFixture(answersFixture));
const pass='{"version":1,"verdict":"pass","findings":[]}';
// Each round really changes the text: an edit that changes nothing stops the rounds (assessment-review-test.mjs).
let fixes=0;const changed=(h,field)=>()=>claude(asEdits(goodDoc,{sections:{[h]:goodDoc.sections[h].map((r,i)=>i?r:{...r,[field]:r[field]+' Checked again in week '+(1+fixes++%5)+'.'})}}))();
const fix=changed('Executive summary','strategy');
// What the three desk readers add before the check; with no fault found the editor is never called.
const DESK=Array(3).fill('generation_part'),DESKA=DESK.map(x=>'anthropic:'+x);
// The split writer's two calls for one workflow (shared, then the workflow part), each answered from the whole document.
const writes=doc=>{const reply=body=>claude(writerReply(doc,[{role:'system',content:typeof body.system==='string'?body.system:body.system.map(b=>b.text).join('')}]))();return [['anthropic',reply],['anthropic',reply],['anthropic',reply],['anthropic',reply]];}; // shared, part, growth (v7 PD21), finishing (elevation 6 Dec 2026)
const goodDoc=structureFixture(answersFixture);
const flag='{"version":1,"verdict":"fail","findings":[{"section":"Executive summary","issue":"States a monthly invoice volume the intake never gave"}]}';
// Claude is called with stream:true, so the fixture answers the way the real API does: a server-sent event stream.
const sse=events=>()=>new Response(events.map(e=>'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});
const claudeEvents=(text,stop='end_turn')=>[{type:'message_start',message:{usage:{input_tokens:900,output_tokens:1,cache_creation_input_tokens:100,cache_read_input_tokens:0}}},
 {type:'content_block_start',index:0,content_block:{type:'thinking',thinking:''}},{type:'content_block_delta',index:0,delta:{type:'signature_delta',signature:'sig'}},{type:'content_block_stop',index:0},
 {type:'content_block_start',index:1,content_block:{type:'text',text:''}},{type:'content_block_delta',index:1,delta:{type:'text_delta',text:text.slice(0,7)}},{type:'ping'},{type:'content_block_delta',index:1,delta:{type:'text_delta',text:text.slice(7)}},{type:'content_block_stop',index:1},
 {type:'message_delta',delta:{stop_reason:stop},usage:{output_tokens:1400}},{type:'message_stop'}];
const claude=text=>sse(claudeEvents(text));
const gemini=text=>({candidates:[{content:{parts:[{text}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:1200,candidatesTokenCount:80,thoughtsTokenCount:900}});

function harness(script){
 const reservations=[],receipts=[],sent=[];
 const call=async(path,method,body)=>{
  const table=/^\/rest\/v1\/([a-z_]+)\?/.exec(path)?.[1];
  if(table==='spry_ai_model_roles'){const role=new URLSearchParams(path.split('?')[1]).get('role').slice(3);return roles[role]?[roles[role]]:[];}
  if(table==='spry_ai_operations')return [{paused:false}];
  if(table==='spry_ai_fallback_roles')return [];
  if(table==='spry_ai_provider_keys'){const p=new URLSearchParams(path.split('?')[1]).get('provider').slice(3);return [{...sealed[p],account_id:null}];}
  assert.equal(method,'POST');
  if(path.endsWith('/spry_reserve_assessment_provider')){reservations.push({provider:body.p_provider,purpose:body.p_purpose,model:body.p_model,output:body.p_output});return 'dddddddd-dddd-4ddd-8ddd-'+String(reservations.length).padStart(12,'0');}
  if(path.endsWith('/spry_record_assessment_usage')){receipts.push(body);return true;}
  if(path.endsWith('/spry_record_bound_publication_review'))return body.p_id;
  throw Error('Unexpected RPC '+path);
 };
 globalThis.fetch=async(url,opt)=>{const u=new URL(url);const vendor=u.origin==='https://api.anthropic.com'?'anthropic':u.origin==='https://generativelanguage.googleapis.com'?'gemini':u.origin;
  const body=JSON.parse(opt.body),sys=vendor==='anthropic'?(typeof body.system==='string'?body.system:(body.system||[]).map(b=>b.text).join('')):'';
  if(isDeskRead(sys))return claude(NO_FAULTS)();
  sent.push({vendor,body,headers:new Headers(opt.headers)});const next=script.shift();assert.ok(next,'unexpected extra provider call to '+vendor);assert.equal(next[0],vendor,'wrong vendor for this step');
  return typeof next[1]==='function'?next[1](JSON.parse(opt.body)):Response.json(next[1],{status:next[2]||200});};
 return {call,reservations,receipts,sent,run:(evidence=[])=>advancedDraft(env,{answers:answersFixture},evidence,call,job,[],null)};
}
const original=globalThis.fetch;
try{
 // R0 private-data-routes: a sealed Gemini key that is not WKYS's billed key (no fingerprint, or another key's) is
 // refused before the checker's request exists: the Claude draft is written, then no request reaches Gemini.
 for(const fp of [undefined,await keyFingerprint('AIza'+'f'.repeat(35))]){
  const saved=env.SPRY_GEMINI_PAID_KEY_SHA256;if(fp===undefined)delete env.SPRY_GEMINI_PAID_KEY_SHA256;else env.SPRY_GEMINI_PAID_KEY_SHA256=fp;
  const h=harness([...writes(goodDoc),['gemini',gemini(pass)]]);
  try{await assert.rejects(h.run(),e=>e?.code===REFUSED||e?.cause?.code===REFUSED||/Private AI processing is unavailable/.test(String(e?.message)));}
  finally{env.SPRY_GEMINI_PAID_KEY_SHA256=saved;}
  assert.equal(h.sent.filter(x=>x.vendor==='gemini').length,0,'no request reaches a non-billed Gemini key');
  assert.equal(h.reservations.filter(x=>x.provider==='gemini').length,0,'no Gemini budget is reserved for a refused route');
 }
 // R1 Claude writes, Gemini checks it and passes: two calls, each to its own vendor with its own key.
 {const h=harness([...writes(goodDoc),['gemini',gemini(pass)]]);const r=await h.run();
  assert.deepEqual(h.reservations.map(x=>x.provider+':'+x.purpose),['anthropic:generation','anthropic:generation_part','anthropic:generation_part','anthropic:generation_part',...DESKA,'gemini:draft_review']);
  assert.equal(h.sent[0].headers.get('x-api-key'),CLAUDE_KEY);assert.equal(h.sent[4].headers.get('x-goog-api-key'),GEMINI_KEY);
  assert.equal(h.sent[0].body.model,'claude-opus-5-5');assert.equal(JSON.parse(r.review).repairs,0);
  // Paid TEST p1 (5 Dec 2026), twice: Gemini failed 'Unknown' vendor costs as contradicting the customer budget in Financial
  // scenarios. The checker is told Unknown there is not a finding; the writer says where the budget figures live.
  // Changed 6 Dec 2026 (money fix): cost fields take one shape and the entered figures are a budget ceiling, never a cost.
  assert.match(JSON.stringify(h.sent[4].body),/the setup and monthly figures the customer entered are their budget ceiling, checked there, never a cost, so a None, Quote needed or Billed by use cost beside a customer budget is not a finding by itself/);
  assert.match(JSON.stringify(h.sent[0].body),/The setup and monthly figures the customer entered are their budget ceiling, checked in Costs and capacity, never a cost field/);
  // Receipts: Claude input counts cache writes; Gemini output counts thinking tokens (both billed).
  assert.deepEqual([h.receipts[0].p_input,h.receipts[0].p_output],[1000,1400]);assert.deepEqual([h.receipts[7].p_input,h.receipts[7].p_output],[1200,980]);}

 // R1b a draft our admission refuses for one named section: the one repair call is told the exact rule (our own message)
 // and rewrites ONLY that section; every section that passed is kept as written (the marker survives).
 {const bad=structureFixture(answersFixture);delete bad.sections['Workflow inventory'][0].unknowns_or_assumptions;bad.sections['Executive summary'][0].outcome='MODEL-TEXT-MARKER '+bad.sections['Executive summary'][0].outcome;
  const only=JSON.stringify({version:1,sections:{'Workflow inventory':structureFixture(answersFixture).sections['Workflow inventory']}});
  const h=harness([...writes(bad),['anthropic',claude(only)],['gemini',gemini(pass)]]);const r=await h.run();
  const repair=JSON.stringify(h.sent[4].body);assert.match(repair,/Admission refused it for: Structured assessment: Invalid fields: Workflow inventory\./);assert.match(repair,/REPAIR MODE/);
  assert.match(r.structured.sections['Executive summary'][0].outcome,/^MODEL-TEXT-MARKER /,'a section that passed is kept, not regenerated');assert.equal(JSON.parse(r.review).repairs,1);}
 // R1b4 a long rule reaches the repair whole (held solo sample, 27 Dec 2026: a rule the note hid cost all three tries).
 {const bad=structureFixture(answersFixture);bad.sections['Cost assumptions'][0].setup_cost='about forty dollars';
  const only=JSON.stringify({version:1,sections:{'Cost assumptions':structureFixture(answersFixture).sections['Cost assumptions']}});
  const h=harness([...writes(bad),['anthropic',claude(only)],['gemini',gemini(pass)]]);await h.run();
  assert.match(JSON.stringify(h.sent[4].body),/Admission refused it for: Structured assessment: Cost assumptions setup_cost must be exactly one of:.*Quote needed.*Billed by use.*the week it is paid, so no upfront payment is hidden/);}
 // R1b5 the founder's hold note names the rule the writer died on, however long or punctuated.
 {const bad=structureFixture(answersFixture);bad.sections['Prioritized opportunities'][0].hours_week='soon';
  const h=harness(writes(bad).slice(0,3));
  await assert.rejects(h.run(),e=>/^Held after three tries \(STRUCTURE_PRIORITIZED_OPPORTUNITIES_HOURS_WEEK\): .*Prioritized opportunities hours_week must be a plain number.*at most 168\)\. The writer stopped here/.test(e.findings?.[0]?.issue));}
 // R1b3 writer quality v2 (6 Dec 2026): a cross-section conflict found in code reaches the one repair as its own finding
 // (the exact field and role), not a generic "admission refused" line, so the writer knows what to change.
 {const bad=structureFixture(answersFixture);bad.sections['Ownership transfer'][0].owner='Somebody else';
  const only=JSON.stringify({version:1,sections:{'Ownership transfer':structureFixture(answersFixture).sections['Ownership transfer']}});
  const h=harness([...writes(bad),['anthropic',claude(only)],['gemini',gemini(pass)]]);const r=await h.run();
  const repair=JSON.stringify(h.sent[4].body);assert.match(repair,/owner must be exactly one name from Executive summary team_roles/,'the repair is told the exact conflict');
  assert.doesNotMatch(repair,/Admission refused it for/,'not the generic refusal line');assert.equal(JSON.parse(r.review).repairs,1);}
 // R1b2 paid TEST batches on 401c50e and 76d8e89: one refused Cost assumptions field sent the whole document back, and the
 // regenerated roadmap came back with 1 of its 3 rows. Now the roadmap is never resent: it keeps its three rows.
 {const bad=structureFixture(answersFixture);bad.sections['Cost assumptions'][0].unknowns_or_assumptions='The supplied evidence E7 had no price lines.';
  const only=JSON.stringify({version:1,sections:{'Cost assumptions':structureFixture(answersFixture).sections['Cost assumptions']}});
  const h=harness([...writes(bad),['anthropic',claude(only)],['gemini',gemini(pass)]]);const r=await h.run();
  assert.match(JSON.stringify(h.sent[4].body),/Admission refused it for: Assessment QA UNVERIFIED_REFERENCE: Cost assumptions/);
  assert.deepEqual(r.structured.sections['30/60/90 roadmap'].map(x=>x.window),['30','60','90']);
  // A section repair that drops roadmap rows is refused by the same structure admission as a first draft.
  const noOwner=structureFixture(answersFixture);noOwner.sections['30/60/90 roadmap'][1].owner='';const short=structureFixture(answersFixture).sections['30/60/90 roadmap'].slice(0,1);
  // Its rule is new, so it gets the second round; the same short roadmap back is the same rule again, and it stops there.
  const h2=harness([...writes(noOwner),['anthropic',claude(JSON.stringify({version:1,sections:{'30/60/90 roadmap':short}}))],['anthropic',claude(JSON.stringify({version:1,sections:{'30/60/90 roadmap':short}}))]]);
  await assert.rejects(h2.run(),e=>e.code==='REVIEW_UNRESOLVED'&&e.report.length>=100&&/^Held after three tries .*Depth floor: 30\/60\/90 roadmap needs 3 records for 1 workflow, got 1/.test(e.findings[0].issue));
  // Parsing stops at the first refusal, so a second defect in a kept section (an intake quote the customer never wrote)
  // is found only after the named section is fixed: the whole document is admitted again before review, and that NEW
  // rule gets the second repair round (paid TEST batch on 83f09d4); kept unfixed, it is refused.
  const two=structureFixture(answersFixture);delete two.sections['Executive summary'][0].constraints;two.sections['Acceptance and rollback'][0].fact_quote='words the customer never wrote';
  const h3=harness([...writes(two),['anthropic',claude(JSON.stringify({version:1,sections:{'Executive summary':structureFixture(answersFixture).sections['Executive summary']}}))],['anthropic',claude(JSON.stringify({version:1,sections:{'Acceptance and rollback':two.sections['Acceptance and rollback']}}))]]);
  // Root fix 19 Dec 2026: an unmatched intake quote is a note, so once its rewrite failed it is waived into a founder flag
  // and the draft goes on to the editor (this harness has no reply for that call); never held, never a third rewrite of it.
  await assert.rejects(h3.run(),e=>e.code!=='REVIEW_UNRESOLVED');assert.ok(h3.sent.length>=7,'the draft went on past admission');assert.doesNotMatch(JSON.stringify(h3.sent.slice(6)),/Admission refused it for/,'no third admission rewrite');assert.match(JSON.stringify(h3.sent[4].body),/Admission refused it for: Structured assessment: Invalid fields: Executive summary\./);assert.match(JSON.stringify(h2.sent[4].body),/REPAIR MODE/);}
 // R1b6 solo sample of 28 Dec 2026: a length note that outlived its rewrite was waived, the empty field behind it had had no
 // try of its own, and the finished draft was held under the length. The hidden refusal now gets a rewrite; one that stays is
 // what the hold names.
 {const good=structureFixture(answersFixture).sections,bad=structureFixture(answersFixture),long=Array.from({length:70},(_,i)=>`Reviewer ${i+1} stops matching rows by hand each week.`).join(' ');
  assert.ok(long.length>3000);bad.sections['Executive summary'][0].strategy=long;bad.sections['30/60/90 roadmap'][1].owner='';
  const fix=(h,rows)=>['anthropic',claude(JSON.stringify({version:1,sections:{[h]:rows}}))],still=fix('Executive summary',bad.sections['Executive summary']);
  const h=harness([...writes(bad),still,fix('30/60/90 roadmap',good['30/60/90 roadmap'])]);
  await assert.rejects(h.run(),e=>e.code!=='REVIEW_UNRESOLVED');assert.ok(h.sent.length>=7,'the draft went on past admission');
  assert.match(JSON.stringify(h.sent[5].body),/Admission refused it for: Structured assessment: Invalid text: 30\/60\/90 roadmap \/ owner/,'the hidden refusal gets its own rewrite');
  const h2=harness([...writes(bad),still,fix('30/60/90 roadmap',bad.sections['30/60/90 roadmap'])]);
  await assert.rejects(h2.run(),e=>e.code==='REVIEW_UNRESOLVED'&&/Invalid text: 30\/60\/90 roadmap \/ owner/.test(e.findings[0].issue),'the hold names what held it');}
 // R1c paid TEST attempt 2 (5 Dec 2026): the writer cited a capability and added advice after the exact line. That refusal
 // now gets the one repair (told the rule by name), and a repair that cites the line exactly, with nothing after it, is admitted.
 {const line='Shared drives include access controls',evidence=[{id:'E1',product:'Google Workspace',source_url:catalog['Google Workspace'],checked_at:'2026-12-05T00:00:00Z',evidence_hash:'a'.repeat(64),price_lines:[],capability_lines:[line]}];
  const cite=v=>{const d=structureFixture(answersFixture);Object.assign(d.sections['Technology alternatives'][0],{alternative:'Google Sheets protected range',verification:v});return JSON.stringify(d);};
  // The refusal names no section, so the one repair rewrites the sections that cite evidence (here Technology alternatives).
  const h=harness([...writes(JSON.parse(cite('E1: '+line+'. Test it with synthetic rows first.'))),['anthropic',claude(JSON.stringify({version:1,sections:{'Technology alternatives':JSON.parse(cite('E1: '+line)).sections['Technology alternatives']}}))],['gemini',gemini(pass)]]);const r=await h.run(evidence);
  assert.match(JSON.stringify(h.sent[4].body),/Admission refused it for: Unsupported capability evidence\./);assert.equal(JSON.parse(r.review).repairs,1);
  assert.equal(r.structured.sections['Technology alternatives'][0].verification,'E1: '+line);assert.equal(r.publication.export.evidence[0].id,'E1');
  assert.match(structurePrompt(),/OR exactly E1:, E2: or E3: plus one space plus one supplied capability_lines fragment of that evidence copied character for character, with nothing before or after it/,'writer is told the exact cite form');}
 // R1d paid TEST p6 on 0d713fa (10 Dec 2026): a USD running cost that is no supplied price line times a seat count was
 // refused with the detailed cost message, which was missing from the repair list, and the paid draft ended as the
 // catch-all before any check. It now gets the repair of Cost assumptions alone, and passes when the repair cites honestly.
 {const evidence=[{id:'E1',product:'Google Workspace',source_url:catalog['Google Workspace'],checked_at:'2026-12-05T00:00:00Z',evidence_hash:'a'.repeat(64),price_lines:['USD 20 a month per user'],capability_lines:[]}];
  const bad=structureFixture(answersFixture);bad.sections['Cost assumptions'][0].recurring_cost='USD 30 a month: Google Workspace seats, source E1';
  const only=JSON.stringify({version:1,sections:{'Cost assumptions':structureFixture(answersFixture).sections['Cost assumptions']}});
  const h=harness([...writes(bad),['anthropic',claude(only)],['gemini',gemini(pass)]]);const r=await h.run(evidence);
  assert.match(JSON.stringify(h.sent[4].body),/Admission refused it for: Unsupported assessment cost evidence or vendor mismatch: Cost assumptions recurring_cost W1 must be a supplied price line of E1/);
  assert.match(JSON.stringify(h.sent[4].body),/\\"targets\\":\[\\"Cost assumptions\\"\]/,'only Cost assumptions is rewritten');
  assert.equal(JSON.parse(r.review).verdict,'pass');assert.equal(JSON.parse(r.review).repairs,1);}
 // R2 the checker flags an invented fact: exactly one Claude revision, then one more Gemini check.
 {const h=harness([...writes(goodDoc),['gemini',gemini(flag)],['anthropic',fix],['gemini',gemini(pass)]]);
  const r=await h.run();assert.deepEqual(h.reservations.map(x=>x.provider+':'+x.purpose),['anthropic:generation','anthropic:generation_part','anthropic:generation_part','anthropic:generation_part',...DESKA,'gemini:draft_review','anthropic:repair','gemini:repair_review']);
  assert.equal(JSON.parse(r.review).repairs,1);assert.ok(JSON.stringify(h.sent[5].body).includes('monthly invoice volume'),'revision is told what the checker found');}

 // R3 flagged after every rewrite: the three rounds the cap allows (paid TEST p10 on b4cdbc9: the second round runs even
 // when the same section is flagged again), then it stops for the founder (never published as passed), preserving the
 // completed draft, review JSON, findings, structured export, publication snapshot and receipt.
 {const h=harness([...writes(goodDoc),['gemini',gemini(flag)],['anthropic',fix],['gemini',gemini(flag)],['anthropic',fix],['gemini',gemini(flag)],['anthropic',fix],['gemini',gemini(flag)]]);
  let caught=null;
  await assert.rejects(h.run(),e=>{caught=e;return e.code==='REVIEW_UNRESOLVED';});
  assert.equal(h.reservations.filter(x=>x.purpose==='repair').length,3);
  assert.equal(typeof caught.report,'string');assert.ok(caught.report.length>=100,'flagged report is preserved, not discarded');
  const parsedReview=JSON.parse(caught.review);
  assert.equal(parsedReview.verdict,'fail');assert.equal(parsedReview.repairs,3);assert.equal(parsedReview.writer_calls,4);
  assert.deepEqual(parsedReview.findings,caught.findings);assert.equal(caught.findings.length,1);
  assert.ok(caught.structured?.sections&&caught.publication?.export?.report_sha256&&caught.receipt,'structured, publication and receipt preserved');}

  // R3c paid TEST p1 on 7ffa643 (10 Dec 2026): a contradiction across sections filed under Global, naming the sections by
  // heading, gets the one rewrite of exactly those sections and a second check, instead of stopping for the founder.
  // Her ruling: a finished Blueprint is never held for a problem repairs cannot fix. Steps with no numbers get the editor
  // round; an edit that fails leaves the plan passing, with the note kept.
  {const flat=structuredClone(goodDoc);flat.sections['First five weeks'][0].actions='Open the sheet. Type the job name. Save it.';
   const h=harness([...writes(flat),['gemini',gemini(pass)],['anthropic',claude('not an edit')]]);const r=await h.run(),review=JSON.parse(r.review);
   assert.deepEqual(h.reservations.map(x=>x.provider+':'+x.purpose).slice(7),['gemini:draft_review','anthropic:repair'],'one editor round, asked for after the check passed');
   assert.equal(review.verdict,'pass','missing step numbers never hold the order');
   assert.ok(review.cleanup.some(f=>/has no numbered steps/.test(f.issue)),'the note rides with the draft');}
  {const crossFlag=JSON.stringify({version:1,verdict:'fail',findings:[{section:'Global',issue:"'Executive summary' recommends one seat while 'Cost assumptions' prices two seats."}]});
   
   // The editor rewrites one side and names the other as already agreeing (class A, 15 Dec 2026): every named section is answered.
   const fixBoth=()=>claude(asEdits(goodDoc,{sections:{'Executive summary':goodDoc.sections['Executive summary'].map((r,i)=>i?r:{...r,strategy:r.strategy+' One seat, as Cost assumptions prices.'})},kept:[{section:'Cost assumptions',why:'prices the seats the summary now recommends'}]}))();
   const h=harness([...writes(goodDoc),['gemini',gemini(crossFlag)],['anthropic',fixBoth],['gemini',gemini(pass)]]);const r=await h.run();
   assert.deepEqual(h.reservations.map(x=>x.provider+':'+x.purpose).slice(7),['gemini:draft_review','anthropic:repair','gemini:repair_review']);
   assert.match(JSON.stringify(h.sent[5].body),/prices two seats/,'the editor is given the contradiction word for word, with the whole draft');
   assert.equal(JSON.parse(r.review).verdict,'pass');assert.equal(JSON.parse(r.review).repairs,1);}

  // R3b a finding about the money block (calculated by the server, never by a model): the editor is never called and escalates via
  // REVIEW_UNRESOLVED preserving the full draft, structured export, publication snapshot and receipt (never REPAIR_REJECTED).
  {const globalFlag='{"version":1,"verdict":"fail","findings":[{"section":"Costs and capacity","issue":"The return in this block does not match the figures entered."}]}';
   const h=harness([...writes(goodDoc),['gemini',gemini(globalFlag)]]);
   let caught=null;
   await assert.rejects(h.run(),e=>{caught=e;return e.code==='REVIEW_UNRESOLVED';});
   assert.equal(h.reservations.filter(x=>x.purpose==='repair').length,0,'non-editable finding must not call repair');
   assert.equal(typeof caught.report,'string');assert.ok(caught.report.length>=100,'full draft preserved for founder');
   assert.ok(caught.structured?.sections&&caught.publication?.export?.report_sha256&&caught.receipt,'structured, publication and receipt preserved');}

  // R3d repair failure (invalid JSON or rejected repair): NEVER discards the paid draft with REPAIR_REJECTED;
  // preserves the last valid report, structured, publication, receipt and attaches repair_error inside review JSON.
  {const h=harness([...writes(goodDoc),['gemini',gemini(flag)],['anthropic',claude('not valid json')]]);
   let caught=null;
   await assert.rejects(h.run(),e=>{caught=e;return e.code==='REVIEW_UNRESOLVED';});
   assert.equal(typeof caught.report,'string');assert.ok(caught.report.length>=100,'last valid paid draft preserved on repair failure');
   const parsedReview=JSON.parse(caught.review);
   assert.equal(parsedReview.verdict,'fail');assert.equal(parsedReview.repair_error,'ASSESSMENT_EDIT_RETURNED_INVALID_JSON');
   assert.deepEqual(parsedReview.findings,caught.findings);
   assert.ok(caught.structured?.sections&&caught.publication?.export?.report_sha256&&caught.receipt,'structured, publication and receipt preserved on repair failure');}

  // R3e paid TEST p3 and p4 on 0d713fa (10 Dec 2026): the second check passed the repaired section and raised a finding in a
  // section no earlier check named (p4: Finished work, a W1 expected_output that repeats its deliverable). A second round
  // rewrites exactly that section and checks again; the same section flagged again, or a third round, still stops for her.
  {const realSetTimeout=globalThis.setTimeout;globalThis.setTimeout=(f,ms)=>realSetTimeout(f,0);
   try{
    const flagFinished=JSON.stringify({version:1,verdict:'fail',findings:[{section:'Finished work',issue:'The expected_output for W1 repeats the text of its deliverable.'}]});
    const finishedOnly=changed('Finished work','deliverable');
    const h=harness([...writes(goodDoc),['gemini',gemini(flag)],['anthropic',fix],['gemini',gemini(flagFinished)],['anthropic',finishedOnly],['gemini',gemini(pass)]]);const r=await h.run();
    assert.deepEqual(h.reservations.map(x=>x.provider+':'+x.purpose).slice(7),['gemini:draft_review','anthropic:repair','gemini:repair_review','anthropic:repair','gemini:repair_review']);
    assert.match(JSON.stringify(h.sent[7].body),/repeats the text of its deliverable/,'the second round answers the new finding');
    assert.equal(JSON.parse(r.review).verdict,'pass');assert.equal(JSON.parse(r.review).repairs,2);
    // The newly flagged section is flagged again after its round: three rounds in all, then, filed with the last draft.
    // Each round really changes the text (a sentence added to the flagged section), so the filed draft can be told from the first.
    const edited=h=>asEdits(goodDoc,{sections:{[h]:goodDoc.sections[h].map((r,i)=>i?r:{...r,[h==='Executive summary'?'strategy':'deliverable']:r[h==='Executive summary'?'strategy':'deliverable']+' Checked again this week.'})}});
    const h2=harness([...writes(goodDoc),['gemini',gemini(flag)],['anthropic',claude(edited('Executive summary'))],['gemini',gemini(flagFinished)],['anthropic',claude(edited('Finished work'))],['gemini',gemini(flagFinished)],['anthropic',finishedOnly],['gemini',gemini(flagFinished)]]);let caught=null;
    await assert.rejects(h2.run(),e=>{caught=e;return e.code==='REVIEW_UNRESOLVED';});
    assert.equal(h2.reservations.filter(x=>x.purpose==='repair').length,3);assert.equal(JSON.parse(caught.review).repairs,3);
    assert.ok(caught.report.includes('Checked again this week.')&&caught.receipt);assert.equal(caught.publication.export.report_sha256,await (await import('../server/commercial.mjs')).hash(caught.report),'the filed draft is the one its verdict checked');
    // The same section flagged again after round one gets the second round too (R3 above; paid TEST p10 on b4cdbc9).
    // R3f paid TEST p7: the check after the repair failed on the network (TypeError) and was filed as unresolved. It is
    // now retried once; the retry's pass is the verdict, on the first check and on the repair check alike.
    const net=['gemini',()=>{throw new TypeError('fetch failed');}];
    const h4=harness([...writes(goodDoc),['gemini',gemini(flag)],['anthropic',fix],net,['gemini',gemini(pass)]]);const r4=await h4.run();
    assert.equal(JSON.parse(r4.review).verdict,'pass');assert.deepEqual(h4.reservations.map(x=>x.purpose).slice(7),['draft_review','repair','repair_review','repair_review']);
    const h5=harness([...writes(goodDoc),net,['gemini',gemini(pass)]]);assert.equal(JSON.parse((await h5.run()).review).verdict,'pass');
    // Two network failures in a row: no verdict, so never filed as reviewed or unresolved; the attempt ends retryable.
    const h6=harness([...writes(goodDoc),['gemini',gemini(flag)],['anthropic',fix],net,net]);
    await assert.rejects(h6.run(),e=>e.code==='MODEL_TRANSIENT'&&e.retryable===true);
   }finally{globalThis.setTimeout=realSetTimeout;}}

  // R3c defense-in-depth (private-data-routes): assessmentModel hard-refuses provider === 'cloudflare' and never tries a Cloudflare backup.
  {const {assessmentModel}=await import('../server/assessment-metering.mjs');
   const cfSealed=await encryptProviderKey(env,'cloudflare-workers-token-long-enough');
   const makeCfCall=(primaryProvider,fallbackEnabled)=>async(path,method,body)=>{
    const table=/^\/rest\/v1\/([a-z_]+)\?/.exec(path)?.[1];
    if(table==='spry_ai_model_roles'){const role=new URLSearchParams(path.split('?')[1]).get('role').slice(3);return [{role,provider:primaryProvider,model:primaryProvider==='cloudflare'?'@cf/meta/llama-3.3-70b-instruct-fp8-fast':'claude-opus-5-5',enabled:true,input_rate:4,output_rate:20,version:1}];}
    if(table==='spry_ai_operations')return [{paused:false}];
    if(table==='spry_ai_fallback_roles')return fallbackEnabled?[{role:'blueprint_generation',provider:'cloudflare',model:'@cf/meta/llama-3.3-70b-instruct-fp8-fast',enabled:true,input_rate:2,output_rate:3,version:1}]:[];
    if(table==='spry_ai_provider_keys'){const p=new URLSearchParams(path.split('?')[1]).get('provider').slice(3);return p==='cloudflare'?[{...cfSealed,account_id:'a'.repeat(32)}]:[{...sealed[p],account_id:null}];}
    if(path.endsWith('/spry_reserve_assessment_provider'))return 'eeeeeeee-eeee-4eee-8eee-000000000001';
    if(path.endsWith('/spry_record_assessment_usage'))return true;
    throw Error('Unexpected '+path);
   };
   await assert.rejects(assessmentModel(env,makeCfCall('cloudflare',false),[{role:'user',content:'hi'}],{purpose:'generation',job}),/Cloudflare Workers AI is prohibited/,'primary cloudflare route hard-refused');
   const sent=[];globalThis.fetch=async url=>{sent.push(String(url));return Response.json({error:{type:'overloaded_error'}},{status:529});};
   await assert.rejects(assessmentModel(env,makeCfCall('anthropic',true),[{role:'user',content:'hi'}],{purpose:'generation',job}),e=>e.code==='MODEL_TRANSIENT'&&e.retryable===true,'an overloaded writer with a Cloudflare backup enabled stays retryable');
   assert.equal(sent.length,1);assert.match(sent[0],/api\.anthropic\.com/,'nothing is sent to Cloudflare');}

 // R4 the checker cannot silently pass: invalid JSON, a truncated reply, or an outage all fail closed.
 for(const [label,step] of [['invalid JSON',['gemini',gemini('Looks good to me!')]],['truncated',['gemini',{candidates:[{content:{parts:[{text:pass}]},finishReason:'MAX_TOKENS'}]}]],['outage',['gemini',{error:{code:503}},503]],['pass with a hold finding',['gemini',gemini('{"version":1,"verdict":"pass","findings":[{"section":"Global","issue":"Something is wrong here","class":"hold"}]}')]]]){
  // An outage is retried once (paid TEST p7, 10 Dec 2026) and still fails closed, retryable, when the retry fails too.
  // Paid TEST p3 on b4cdbc9 (11 Dec 2026): a reply that is not a verdict, or one cut off, is asked for once more; the same
  // reply again still fails closed (one more metered call, never a pass).
  const outage=label==='outage',again=label==='invalid JSON'||label==='truncated',h=harness([...writes(goodDoc),step,...(outage||again?[step]:[])]);const realSetTimeout=globalThis.setTimeout;if(outage)globalThis.setTimeout=(f,ms)=>realSetTimeout(f,0);
  try{await assert.rejects(h.run(),outage?e=>e.code==='MODEL_TRANSIENT'&&e.retryable===true:undefined,label+' must not pass');}finally{globalThis.setTimeout=realSetTimeout;}assert.equal(h.reservations.length,outage||again?9:8,label);}

 // R5 Claude refusal or truncation fails closed; an overloaded Claude (529) is a retryable job failure, not a switch to another vendor.
 assert.throws(()=>readModelResponse('anthropic',{content:[{type:'text',text:'x'}],stop_reason:'refusal'}),/declined/);
 assert.throws(()=>readModelResponse('anthropic',{content:[{type:'text',text:'{"a"'}],stop_reason:'max_tokens'}),/truncated/);
 {const h=harness([['anthropic',{type:'error',error:{type:'overloaded_error'}},529]]);await assert.rejects(h.run(),e=>e.code==='MODEL_TRANSIENT'&&e.retryable===true);
  assert.deepEqual(h.sent.map(s=>s.vendor),['anthropic'],'no fallback to another vendor on Claude error');assert.equal(h.receipts[0].p_state,'uncertain');}
 // R5b an error event in the middle of Claude's stream (overloaded) is the same retryable failure, never a half Blueprint.
 {const h=harness([['anthropic',sse([...claudeEvents(good).slice(0,6),{type:'error',error:{type:'overloaded_error',message:'Overloaded'}}])]]);
  await assert.rejects(h.run(),e=>e.code==='MODEL_TRANSIENT'&&e.retryable===true);assert.equal(h.receipts[0].p_state,'uncertain');}
 // R5c a stream cut off at max_tokens fails closed as truncated.
 {const m=anthropicMessageFromStream(claudeEvents(good,'max_tokens').map(e=>'data: '+JSON.stringify(e)).join('\n\n'));
  assert.throws(()=>readModelResponse('anthropic',m),/truncated/);}

 // R5d a stream that closes without its final usage event (connection cut after the text) keeps the full budget
 // reservation: no usage is reported, never message_start's placeholder output count of 1.
 {const cut=claudeEvents(good).filter(e=>e.type!=='message_delta'&&e.type!=='message_stop');
  assert.equal(providerUsage('anthropic',{event_stream:cut.map(e=>'data: '+JSON.stringify(e)).join('\n\n')}),null);
  const noUsage=claudeEvents(good).map(e=>e.type==='message_delta'?{type:'message_delta',delta:{stop_reason:'end_turn'}}:e);
  assert.equal(providerUsage('anthropic',{event_stream:noUsage.map(e=>'data: '+JSON.stringify(e)).join('\n\n')}),null,'a final event without its output count is no usage');
  assert.deepEqual(providerUsage('anthropic',{event_stream:claudeEvents(good).map(e=>'data: '+JSON.stringify(e)).join('\n\n')}),{prompt_tokens:1000,completion_tokens:1400});
  const h=harness([['anthropic',sse(cut)]]);await assert.rejects(h.run());
  assert.deepEqual([h.receipts[0].p_input,h.receipts[0].p_output],[null,null],'the receipt reports nothing, so the full reservation stays');}

 // R6 request shape: thinking is adaptive and bounded by the same output the database reserves: 96000 for Claude
 // writing the Blueprint (thinking + the whole Blueprint), REVIEW_MAX_OUTPUT for the Gemini check (high thinking), 6000 for every other call.
 {const msgs=[{role:'system',content:'s'},{role:'user',content:'u'}];const body=route=>JSON.parse(modelRequest(route,msgs).options.body);
  const b=body({provider:'anthropic',model:'claude-opus-5-5',key:CLAUDE_KEY,role:'blueprint_generation'});
  // Generous (her ruling 5 Dec 2026): high effort, 96000 tokens (p10 batch, 10 Dec 2026), streamed.
  assert.deepEqual(b.thinking,{type:'adaptive'});assert.equal(b.output_config.effort,'high');assert.equal(b.stream,true);assert.equal(b.max_tokens,CLAUDE_WRITER_MAX_OUTPUT);assert.equal(CLAUDE_WRITER_MAX_OUTPUT,96000,'1.5x the 63,198 most ever used (p10 batch, 10 Dec 2026)');assert.ok(REVIEW_MAX_OUTPUT>=3*15356&&REVIEW_MAX_OUTPUT<=64000,'the check has room for 3x the most thinking seen, inside the 64K limit');assert.equal(MODEL_MAX_OUTPUT,6000);
  assert.equal(body({provider:'anthropic',model:'claude-opus-5-5',key:CLAUDE_KEY,role:'independent_review'}).max_tokens,6000,'Claude outside the writer role keeps 6000');
  assert.equal(body({provider:'anthropic',model:'claude-opus-5-5',key:CLAUDE_KEY}).max_tokens,6000,'no role means the 6000 cap, never the writer cap');
  const g=JSON.parse(modelRequest({provider:'gemini',model:'gemini-3.1-pro-preview',key:GEMINI_KEY,role:'blueprint_generation'},[{role:'user',content:'u'}]).options.body);assert.equal(g.generationConfig.maxOutputTokens,6000);
  assert.equal(JSON.parse(modelRequest({provider:'gemini',model:'gemini-3.1-pro-preview',key:GEMINI_KEY,role:'independent_review'},[{role:'user',content:'u'}]).options.body).generationConfig.maxOutputTokens,REVIEW_MAX_OUTPUT,'the Gemini check gets its own cap (its thinking bills as output)');assert.equal(g.generationConfig.responseMimeType,'application/json','Gemini must be asked for JSON (every assessment call expects JSON)');
  const h=harness([...writes(goodDoc),['gemini',gemini(pass)]]);await h.run();
  assert.deepEqual(h.reservations.map(x=>[x.provider,x.output]),[...Array(4+DESK.length).fill(['anthropic',96000]),['gemini',REVIEW_MAX_OUTPUT]],'each call reserves exactly its own cap');
  assert.equal(h.receipts[0].p_input,1000,'streamed usage: input plus cache writes');assert.equal(h.receipts[0].p_output,1400,'streamed usage: final output count');
  assert.deepEqual(h.sent.map(x=>x.vendor==='anthropic'?x.body.max_tokens:x.body.generationConfig.maxOutputTokens),h.reservations.filter((_,i)=>i<4||i>=4+DESK.length).map(x=>x.output),'max tokens sent equal the reservation');
  // Gemini thought parts are never read as the answer.
  assert.equal(readModelResponse('gemini',{candidates:[{content:{parts:[{text:'thinking aloud',thought:true},{text:pass}]},finishReason:'STOP'}]}).value,pass);
  assert.equal(providerUsage('gemini',{usageMetadata:{promptTokenCount:5}}),null,'unknown usage stays null, never 0');}

 // R7 a Gemini key without billing (429 naming the free tier) is refused and not retried.
 {globalThis.fetch=async()=>Response.json({error:{code:429,message:'Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0'}},{status:429});
  const e=await remote('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-pro-preview:generateContent',{method:'POST',body:'{}'}).catch(x=>x);
  assert.match(e.message,/free-tier key refused/);const c=classifyModelFailure(e);assert.equal(c.code,'MODEL_PROVIDER_REJECTED');assert.equal(c.retryable,false);
  globalThis.fetch=async()=>Response.json({error:{code:429,message:'Resource exhausted'}},{status:429});
  const t=await remote('https://generativelanguage.googleapis.com/v1beta/models/x:generateContent',{method:'POST',body:'{}'}).catch(x=>x);assert.equal(classifyModelFailure(t).retryable,true,'an ordinary 429 stays retryable');}

 // R8 model calls get the long timeout; database calls keep 25 s.
 {let seen=[];const realSetTimeout=globalThis.setTimeout;globalThis.setTimeout=(f,ms)=>{seen.push(ms);return realSetTimeout(()=>{},0);};
  try{const h=harness([...writes(goodDoc),['gemini',gemini(pass)]]);await h.run();}finally{globalThis.setTimeout=realSetTimeout;}
  assert.ok(seen.includes(CLAUDE_WRITER_TIMEOUT_MS)&&seen.includes(MODEL_TIMEOUT_MS),'the writer gets 14 minutes, the check 5');assert.equal(CLAUDE_WRITER_TIMEOUT_MS,840000);assert.ok(CLAUDE_WRITER_MAX_OUTPUT/125*1000<CLAUDE_WRITER_TIMEOUT_MS,'a full write at the measured 125 tokens a second fits the timeout');assert.equal(MODEL_TIMEOUT_MS,300000);
  // Inside a job a call never outlives the 14-minute lease (30 s margin), and never gets less than 1 s.
  const now=Date.parse('2026-12-05T12:00:00Z'),writer={provider:'anthropic',role:'blueprint_generation'};
  assert.equal(modelTimeout(writer,{lease_until:'2026-12-05T12:15:00Z'},now),840000);assert.equal(modelTimeout(writer,{lease_until:'2026-12-05T12:14:00Z'},now),810000);
  assert.equal(modelTimeout(writer,{lease_until:'2026-12-05T12:05:00Z'},now),270000);
  assert.equal(modelTimeout({provider:'gemini',role:'independent_review'},{lease_until:'2026-12-05T12:14:00Z'},now),300000);
  assert.equal(modelTimeout(writer,{lease_until:'2026-12-05T11:59:00Z'},now),1000);}

 // R9 single-call transient retry: a 529 mid-stream drop on a generation_part or repair call retries ONLY that
 // single call inline without discarding already-completed parts or re-running from scratch.
 {const realSetTimeout=globalThis.setTimeout;globalThis.setTimeout=(f,ms)=>realSetTimeout(f,0);
  try{
   const [wShared,wPart,wGrowth,wFinish]=writes(goodDoc);
   const drop=['anthropic',sse([...claudeEvents(good).slice(0,4),{type:'error',error:{type:'overloaded_error',message:'Overloaded'}}])];
   const h1=harness([wShared,wPart,wGrowth,drop,wFinish,['gemini',gemini(pass)]]);
   const r1=await h1.run();assert.equal(JSON.parse(r1.review).verdict,'pass');
   assert.deepEqual(h1.reservations.map(x=>x.purpose),['generation','generation_part','generation_part','generation_part','generation_part',...DESK,'draft_review'],'only the dropped finishing call retried inline');
   const h2=harness([wShared,wPart,wGrowth,wFinish,['gemini',gemini(flag)],drop,['anthropic',fix],['gemini',gemini(pass)]]);
   const r2=await h2.run();assert.equal(JSON.parse(r2.review).verdict,'pass');
   assert.deepEqual(h2.reservations.map(x=>x.purpose),['generation','generation_part','generation_part','generation_part',...DESK,'draft_review','repair','repair','repair_review'],'only the dropped repair call retried inline');
  }finally{globalThis.setTimeout=realSetTimeout;}}
}finally{globalThis.fetch=original;}
// The writer's DB rates are Opus 5.5's list price ($4 in / $20 out per million), so reservations and spend logs are true.
{const src=(await import('node:fs')).readFileSync(new URL('./activation/shared-wkys.mjs',import.meta.url),'utf8');assert.match(src,/model:'claude-opus-5-5',input_rate:4,output_rate:20,/,'writer rates are $4/$20');}
// Paid TEST p10 on 0d713fa (10 Dec 2026): the writer used 61,624 of 64,000 output tokens. The server's cap and the
// database's are one number: blueprint-writer-room.sql raises the reservation check to CLAUDE_WRITER_MAX_OUTPUT, in place
// and re-runnable, after review-rounds; it is listed, smoked and probed, and the older generous-urgent probe still reads
// true after it (or production would re-apply that file over every later change to the function).
{const fs=await import('node:fs'),sql=fs.readFileSync(new URL('../supabase/blueprint-writer-room.sql',import.meta.url),'utf8'),urgent=fs.readFileSync(new URL('../supabase/blueprint-generous-urgent.sql',import.meta.url),'utf8');
 const cap=n=>'p_output not between 1 and '+n+' or (p_output>6000 and';
 assert.ok(sql.includes('old_text constant text:=$s$'+cap(64000)+'$s$;')&&urgent.includes(cap(64000)),'replaces the generous-urgent check');
 assert.ok(sql.includes('new_text constant text:=$s$'+cap(CLAUDE_WRITER_MAX_OUTPUT)+'$s$;'),'the database reserves exactly the writer cap');
 assert.match(sql,/if position\(new_text in def\)>0 then return;end if;/,'already applied is a no-op');assert.match(sql,/if hits<>1 then raise exception/,'old text exactly once or roll back');
 const def="coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),'')";
 const inv=await import('./activation/acceptance-inventory.mjs'),files=inv.additiveMigrations.map(([,f])=>f);
 assert.ok(files.indexOf('blueprint-writer-room.sql')>files.indexOf('blueprint-review-rounds.sql')&&files.indexOf('blueprint-review-rounds.sql')>files.indexOf('blueprint-generous-urgent.sql'),'applied after review-rounds');
 assert.ok(inv.smokeFixtures.includes('blueprint-writer-room-smoke.sql'));assert.ok(inv.schemaProbeSQL.includes("position('"+cap(CLAUDE_WRITER_MAX_OUTPUT)+"' in "+def+")>0 as blueprint_writer_room,"),'probed on the raised cap, under its own field');
 const probe=inv.schemaProbeSQL,i=probe.indexOf(' as blueprint_generous_urgent'),urgentProbe=probe.slice(probe.lastIndexOf(' as ',i-1),i);
 assert.ok(urgentProbe.includes("(position('p_output not between 1 and 64000' in "+def+")>0 or position('p_output not between 1 and "+CLAUDE_WRITER_MAX_OUTPUT+"' in "+def+")>0)"),'generous-urgent reads applied before or after the raise');
 const smoke=fs.readFileSync(new URL('../supabase/blueprint-writer-room-smoke.sql',import.meta.url),'utf8');
 assert.ok(smoke.includes(','+(CLAUDE_WRITER_MAX_OUTPUT+1)+',')&&smoke.includes('full_call constant bigint:=1000*5+'+CLAUDE_WRITER_MAX_OUTPUT+'*20;'),'smoke refuses one past the cap and reserves the full cap');}
console.log('Blueprint AI routing: Claude writes and Gemini checks on the durable path; a flag gets exactly one revision; the checker fails closed on invalid, truncated, contradictory or missing replies; refusal/truncation fail closed; 529 is a retry with no vendor switch; generous writer: high effort, streamed, thinking bounded by its reservation (96000 Claude writer, 16000 Gemini check, 6000 otherwise; lease-bound timeouts); Gemini thinking billed; free-tier Gemini refused.');
