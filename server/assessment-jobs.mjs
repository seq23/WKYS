// Durable assessment generation. All authoritative state transitions and cost
// reservations are made by service-only database RPCs, never browser input.
import {HttpError,need,rpc,CREDIT_EXHAUSTED} from './funnel.mjs';
// Class H (16 Dec 2026): the database keeps at most 12 findings in 16,000 bytes, and saves a held draft only with a review
// of at most 16,000 characters (supabase/blueprint-save-flagged-drafts.sql). Over either limit the finish was refused or
// the draft was not saved, so the founder saw no flags. Both are cut to fit, longest issue first, only when over the limit;
// every finding keeps its section, and the verdict stays a fail.
const FINDINGS_MAX=12,FINDINGS_BYTES=16000,REVIEW_CHARS=16000;
// The database measures octet_length(p_findings::text): PostgreSQL prints jsonb with a space after every comma and colon
// between members (Codex review on PR 178), so the size is measured the way the database prints it.
const jsonbText=v=>Array.isArray(v)?'['+v.map(jsonbText).join(', ')+']':v&&typeof v==='object'?'{'+Object.entries(v).filter(([,x])=>x!==undefined).map(([k,x])=>JSON.stringify(k)+': '+jsonbText(x)).join(', ')+'}':JSON.stringify(v)??'null';
const bytes=v=>new TextEncoder().encode(jsonbText(v)).length;
function shorten(list,over){
 const out=list.map(f=>({...f}));
 while(over(out)){let i=-1;for(let k=0;k<out.length;k++)if(typeof out[k].issue==='string'&&out[k].issue.length>40&&(i<0||out[k].issue.length>out[i].issue.length))i=k;
  if(i<0)break;const t=out[i].issue;out[i].issue=t.slice(0,Math.max(40,Math.floor(t.length*0.8))-1).trimEnd()+'\u2026';}
 return out;
}
export {jsonbText};
export function fitFindings(findings){
 const list=(Array.isArray(findings)?findings:[]).filter(f=>f&&typeof f==='object').slice(0,FINDINGS_MAX);
 return bytes(list)<=FINDINGS_BYTES?list:shorten(list,l=>bytes(l)>FINDINGS_BYTES);
}
export function fitReview(review){
 if(typeof review!=='string'||review.length<=REVIEW_CHARS)return review;
 let v;try{v=JSON.parse(review);}catch{return review;}
 if(!v||typeof v!=='object')return review;
 const size=x=>JSON.stringify(x).length;
 if(Array.isArray(v.writer_flags)&&size(v)>REVIEW_CHARS)v={...v,writer_flags:v.writer_flags.slice(0,3)};
 if(Array.isArray(v.findings))v={...v,findings:shorten(v.findings.slice(0,FINDINGS_MAX),l=>size({...v,findings:l})>REVIEW_CHARS)};
 return JSON.stringify(v);
}
export class AssessmentJobError extends HttpError {
 constructor(code,message,{retryable=false,findings=[],report='',review='',structured=null,publication=null,receipt=null,pause=null}={}){super(502,message);this.code=code;this.pause=pause;this.retryable=retryable;this.findings=findings;this.report=report;this.review=review;this.structured=structured;this.publication=publication;this.receipt=receipt;}
}
// Our own refusal's leading words, as a code: letter words only (a token opening with a digit, such as "1 to 2",
// "30/60/90" or "24-hour", is skipped), stopping at the first token holding anything else (a quote, a value) or at the
// first word ending a clause, so no model text or field value can ride in.
const words=text=>{const out=[];for(const t of text.split(' ')){const w=t.replace(/[,.;:]$/,'');if(/^\d/.test(w))continue;if(!/^[A-Za-z]+(?:[-\/][A-Za-z]+)*$/.test(w))break;out.push(w);if(/[,.;:]$/.test(t))break;}return out;};
const coded=(prefix,list)=>{let c=prefix;for(const w of list){const next=c+(c.endsWith('_')?'':'_')+w.toUpperCase().replace(/[-\/]/g,'_');if(next.length>64)break;c=next;}return c;};
// Which of our own admission rules refused the draft, as a fixed code (no model text, no field values), so the
// founder and the run receipt see why instead of one catch-all (scripts/paid-batch-b4cdbc9-test.mjs scans every
// refusal in server/ for it). Only a message opening with no capitalized word of ours stays QUALITY_OR_PROCESSING_FAILURE.
export function admissionCode(error){
 const code=namedCode(error);if(code!=='QUALITY_OR_PROCESSING_FAILURE'||!(error instanceof HttpError))return code;
 // Paid TEST p1 on b4cdbc9 (11 Dec 2026): "Structured assessment: For your situation needs 1 to 2 tonight records for a
 // solo buyer, got 3" matched none of the shapes below and reached her as the catch-all. Every refusal of ours is an
 // HttpError whose message opens with our own words, so it is named by them: the catch-all is left for a message that
 // opens with no word at all.
 // Our sentences open with a capital or a number (a lower-case opening, such as bare model text, stays the catch-all).
 // The "Structured assessment: " prefix is only ever added by our own fail() (server/assessment-structure.mjs,
 // server/blueprint-writer.mjs), so a prefixed message is ours whatever its first letter (no-model replay of 16 Dec 2026:
 // every decided-record refusal opens "decisions …" and was the catch-all, so a shared part out of tries ended as a 502).
 const ours=/^Structured assessment: /.test(String(error.message||''));
 const body=String(error.message||'').replace(/^Structured assessment: /,''),list=ours||/^[A-Z0-9]/.test(body)?words(body):[];
 if(!list.length)return code;
 return /^Structured assessment: /.test(error.message)?coded('STRUCTURE',list):coded('',list).replace(/^_/,'');
}
// Paid TEST p5 on b4cdbc9 (11 Dec 2026): QA_UNSAFE_TEXT (an injection test case written as bare words on a situation
// card) was missing from a hand-written allowlist in server/automation.mjs, so a fixable field ended a paid draft with
// no rewrite. Every refusal a draft's admission can raise is in this one table, under the code admissionCode() gives it:
// '' is rewritten inside the bounded repair rounds; a reason means it never is. scripts/paid-batch-b4cdbc9-test.mjs
// enumerates every code the admission modules can emit and fails when one is missing here (or listed and never emitted).
const OUR_RENDER='raised on the report our own code renders from the admitted draft; a rewrite of the draft cannot change it';
const EVIDENCE='the supplied research evidence fails, not the draft; a rewrite cannot fix it';
export const ADMISSION_REFUSALS=Object.freeze({
 STRUCTURE:'', // every 'Structured assessment:' rule, named STRUCTURE_<heading and rule>
 QA_APPROVED_STAMP:'',QA_BANNED_WORD:'',QA_CROSS_SECTION_CONFLICT:'',QA_DUPLICATE_RECORD:'',QA_DUPLICATE_WORKFLOW:'',
 QA_EVIDENCE_CODE:'',QA_INCOMPLETE_FIELD:'',QA_PERSONAL_JARGON:'',QA_SOLO_TEAM:'',QA_TEMPLATE_PLACEHOLDER:'',
 QA_UNKNOWN_WORKFLOW_REFERENCE:'',QA_UNSAFE_CLAIM_OR_ACTION:'',QA_UNSAFE_TEXT:'',QA_UNSUPPORTED_FINANCIAL_CLAIM:'',
 QA_UNVERIFIED_REFERENCE:'',PAGE_DIFFERS_FROM_COSTS_AND_CAPACITY:'',
 COST_EVIDENCE_MISMATCH_SETUP_COST:'',COST_EVIDENCE_MISMATCH_RECURRING_COST:'',
 UNSUPPORTED_ASSESSMENT_COST_EVIDENCE_OR_VENDOR_MISMATCH:'',UNSUPPORTED_CAPABILITY_EVIDENCE:'',
 QA_CREDENTIAL_PATTERN:'a secret-shaped value is never sent back to a model',
 QUALITY_OR_PROCESSING_FAILURE:'not one of our own refusals, so nothing names what to rewrite',
 QA_FINANCIAL_BOUNDARY:OUR_RENDER,QA_NONCANONICAL_REPORT:OUR_RENDER,QA_REPORT_FORMAT:OUR_RENDER,
 QA_RESEARCH_APPENDIX_CHANGED:OUR_RENDER,QA_ROW_COUNT:OUR_RENDER,QA_OUTSIDE_SUGGESTIONS_CHANGED:OUR_RENDER,
 ASSESSMENT_RESEARCH_CACHE_UNAVAILABLE:EVIDENCE,ASSESSMENT_RESEARCH_SNAPSHOT_COULD_NOT_BE_SAVED:EVIDENCE,
 DUPLICATE_RESEARCH_VENDOR_IDENTITY:EVIDENCE,INVALID_CLAIM_SOURCE_IDENTITY:EVIDENCE,
 INVALID_OR_DUPLICATE_RESEARCH_SOURCE_IDENTITY:EVIDENCE,INVALID_RESEARCH_EVIDENCE_FRAGMENTS:EVIDENCE,
 INVALID_RESEARCH_EVIDENCE_INDEX:EVIDENCE,RESEARCH_DISCOVERY_UNAVAILABLE:EVIDENCE,
 RESEARCH_SNAPSHOT_INTEGRITY_FAILURE:EVIDENCE,RESEARCH_SOURCE_IS_STALE_OR_ALTERED:EVIDENCE,
});
export const refusalKey=code=>code.startsWith('STRUCTURE')?'STRUCTURE':code;
// Every refusal's level and owner (root fix 19 Dec 2026; her rulings: "i dont want my entire blueprint held up by things
// like this"; "Everything else gets repaired. If it can't be repaired, it becomes a flag in your founder review and the
// Blueprint still ships ... it needs 3 tries"; money: several paid tools are no issue and a price a little off is no big
// deal). Levels: secret (stops at once, never sent to a model); unfinished (the draft cannot be rendered or read, so it is
// run again, never flagged); red (a flag she must clear with a reason before release); note (a flag); cleanup (fixed
// quietly, never reaches her). Owner: code (code writes or recomputes it; a model try cannot change it) or writer.
// scripts/refusal-class-test.mjs fails the build when a refusal code has no level.
export const REFUSAL_LEVELS=Object.freeze(['secret','unfinished','red','note','cleanup']);
const RED=new Set(['QA_UNSAFE_CLAIM_OR_ACTION','QA_UNVERIFIED_REFERENCE','UNSUPPORTED_CAPABILITY_EVIDENCE']);
// Hidden characters, markup or injection text (QA_UNSAFE_TEXT) is never waived: it would reach her dashboard, the PDF and the
// buyer's email as live markup. Like a secret, it stays a hard stop.
const CLEANUP=new Set(['QA_BANNED_WORD','QA_PERSONAL_JARGON','QA_SOLO_TEAM','QA_APPROVED_STAMP','QA_EVIDENCE_CODE']);
const NOTE=new Set(['QA_CROSS_SECTION_CONFLICT','QA_DUPLICATE_RECORD','QA_DUPLICATE_WORKFLOW','QA_INCOMPLETE_FIELD','QA_TEMPLATE_PLACEHOLDER',
 'QA_UNKNOWN_WORKFLOW_REFERENCE','QA_UNSUPPORTED_FINANCIAL_CLAIM','PAGE_DIFFERS_FROM_COSTS_AND_CAPACITY','COST_EVIDENCE_MISMATCH_SETUP_COST',
 'COST_EVIDENCE_MISMATCH_RECURRING_COST','UNSUPPORTED_ASSESSMENT_COST_EVIDENCE_OR_VENDOR_MISMATCH']);
const CODE_OWNED=new Set(['PAGE_DIFFERS_FROM_COSTS_AND_CAPACITY','COST_EVIDENCE_MISMATCH_SETUP_COST','COST_EVIDENCE_MISMATCH_RECURRING_COST',
 'UNSUPPORTED_ASSESSMENT_COST_EVIDENCE_OR_VENDOR_MISMATCH','QA_CROSS_SECTION_CONFLICT']);
// Structure rules the renderer and every later step read (fixed schema words only): a draft breaking one cannot be shown,
// so it is unfinished: record counts code reads by position (a roadmap short a record crashed the ranked checks under a
// waiver, 19 Dec 2026), the roadmap and priority order. The report-length rule is the database's own limit. Every other
// structure rule is a note.
const SHAPE=/^STRUCTURE_(INVALID_JSON|UNEXPECTED_VERSION|INVALID_FIELDS|INVALID_TEXT|INVALID_ROW_COUNT|INVALID_WORKFLOW_IDS|UNKNOWN_WORKFLOW_REFERENCE|REPORT_TOO_LONG|WORKFLOW_INVENTORY|DEPTH_FLOOR_WORKFLOW_INVENTORY|FINISHED_WORK_NEEDS_ONE_RECORD|FINISHED_WORK_W\d+_DELIVERABLE_KIND|FINISHED_WORK_DELIVERABLE_KIND|DEPTH_FLOOR_[A-Z0-9_]*_NEEDS_|[0-9_]*ROADMAP_MUST_RUN|PRIORITIZED_OPPORTUNITIES_RECORD)/;
export function refusalClass(code){
 const c=String(code||'');
 if(c==='QA_CREDENTIAL_PATTERN')return {level:'secret',owner:'code'};
 if(c.startsWith('STRUCTURE'))return SHAPE.test(c)?{level:'unfinished',owner:'writer'}:{level:'note',owner:'writer'};
 if(RED.has(c))return {level:'red',owner:'writer'};
 if(CLEANUP.has(c))return {level:'cleanup',owner:'writer'};
 if(NOTE.has(c))return {level:'note',owner:CODE_OWNED.has(c)?'code':'writer'};
 // An unlabelled refusal (root fix 19 Dec 2026, #209 Not built): a fixed sentence of ours that no table names yet. It is
 // rewritten in the three tries like any writer slip, then rides as a note with an alert (UNLABELLED_REFUSAL), never a
 // hold. Our render, the evidence snapshot, processing faults, remote and review failures and model text stay unfinished.
 if(unlabelled(c))return {level:'note',owner:'writer',unlabelled:true};
 return {level:'unfinished',owner:'code'};
}
const NOT_A_DRAFT_RULE=/^(?:PROCESSING_|BACKEND_|REVIEW_|PUBLICATION_|BUDGET_|WRITER_|EDITOR_|ASSESSMENT_|RESEARCH_)|^QUALITY_OR_PROCESSING_FAILURE$/;
export const unlabelled=c=>/^[A-Z][A-Z0-9_]{2,63}$/.test(c)&&!Object.hasOwn(ADMISSION_REFUSALS,refusalKey(c))&&!NOT_A_DRAFT_RULE.test(c);
export const waivable=code=>['red','note','cleanup'].includes(refusalClass(code).level);
// Repairable by default: only a code the table gives a reason for is never rewritten. A JavaScript fault or a remote
// failure is no refusal of ours (not an HttpError of the admission checks) and is never repaired.
export function repairableRefusal(error){return error instanceof HttpError&&!ADMISSION_REFUSALS[refusalKey(admissionCode(error))];}
function namedCode(error){
 // A JavaScript fault is named by its class only (TypeError, RangeError ...), never its text.
 if(!(error instanceof HttpError))return /^[A-Z][A-Za-z]{2,30}Error$/.test(error?.name||'')?'PROCESSING_'+error.name.toUpperCase():'QUALITY_OR_PROCESSING_FAILURE';
 const review={'Assessment review returned invalid JSON.':'REVIEW_INVALID_JSON','Invalid assessment review contract.':'REVIEW_INVALID_CONTRACT','Invalid assessment review finding.':'REVIEW_INVALID_FINDING','Inconsistent assessment review verdict.':'REVIEW_INCONSISTENT_VERDICT','Duplicate assessment review finding.':'REVIEW_DUPLICATE_FINDING','Invalid assessment review size.':'REVIEW_INVALID_SIZE'}[error.message];if(review)return review;
 const own={'Independent review receipt could not be recorded.':'REVIEW_RECEIPT_REJECTED','Noncanonical draft':'PUBLICATION_NONCANONICAL_DRAFT','Assessment report failed deterministic publication checks.':'PUBLICATION_CHECKS_FAILED','Assessment AI budget unavailable, eligibility changed or lease lost.':'BUDGET_OR_LEASE_BLOCKED'}[error.message]??(String(error.message).startsWith('Assessment report failed deterministic publication checks. ')?'PUBLICATION_CHECKS_FAILED':null);if(own)return own;
 // Model calls are classified before this point, so a bare remote refusal here is our own database or storage (status only).
 const remote=/^Provider request failed \((\d{3})\)\.$/.exec(error.message);if(remote)return 'BACKEND_REJECTED_'+remote[1];
 const qa=/^Assessment QA ([A-Z_]{1,40}):/.exec(error.message);if(qa)return 'QA_'+qa[1];
 // Paid TEST p6 on 0d713fa (10 Dec 2026): a USD cost not backed by a supplied price line reached her as the catch-all
 // (its detail has a colon and a workflow ID). It is named by the cost field only, a fixed schema word, never the value.
 const cost=/^Unsupported assessment cost evidence or vendor mismatch: Cost assumptions (setup_cost|recurring_cost) /.exec(error.message);if(cost)return 'COST_EVIDENCE_MISMATCH_'+cost[1].toUpperCase();
 // The schema heading and field after the rule (fixed schema words, never model text) stay in the code: 5 Dec 2026 two
 // paid runs read only STRUCTURE_INVALID_TEXT and the field had to be dug out by hand.
 // Paid TEST p5 on 83f09d4 (10 Dec 2026): "Prioritized opportunities hours_week must ..." reached her as the catch-all,
 // because a field name holds '_'. A rule that opens with a schema heading and a field name is named by both.
 const field=/^Structured assessment: ([A-Z][A-Za-z /-]{0,60}?) ([a-z][a-z0-9]*(?:_[a-z0-9]+)+) must /.exec(error.message);
 if(field)return ('STRUCTURE_'+field[1]+' '+field[2]).toUpperCase().replace(/[^A-Z0-9]+/g,'_').slice(0,64);
 const st=/^Structured assessment: ([A-Za-z][A-Za-z /-]{0,90}?)(?:: ([A-Za-z0-9_ /]{1,80})(?=\.?$)|[:.]|$)/.exec(error.message);
 if(st)return ('STRUCTURE_'+[st[1],st[2]||''].join(' ').trim().toUpperCase().replace(/[^A-Z0-9]+/g,'_').replace(/_$/,'')).slice(0,64);
 // Paid TEST attempt 2 (5 Dec 2026): 'Unsupported capability evidence.' reached the founder as the catch-all. Every other
 // refusal of ours is one fixed sentence of letters and spaces (no digits, quotes or colons, so no model text or value
 // can ride in), and its words are the code: UNSUPPORTED_CAPABILITY_EVIDENCE.
 const sentence=/^([A-Z][A-Za-z]*(?: [A-Za-z]+){1,9})\.?$/.exec(error.message);
 return sentence?sentence[1].toUpperCase().replace(/ /g,'_').slice(0,64):'QUALITY_OR_PROCESSING_FAILURE';
}
export function classifyModelFailure(error){
 if(error instanceof HttpError&&error.message.endsWith(': '+CREDIT_EXHAUSTED+'.'))return new AssessmentJobError('PROVIDER_CREDIT_EXHAUSTED','AI provider credit balance exhausted.',{retryable:false});
 const status=error instanceof HttpError&&/^Provider request failed \((\d+)\)\.$/.exec(error.message);
 const transient=!!status&&(Number(status[1])===429||Number(status[1])>=500)||error?.name==='AbortError'||error?.name==='TimeoutError'||error instanceof TypeError;
 return new AssessmentJobError(transient?'MODEL_TRANSIENT':'MODEL_PROVIDER_REJECTED',transient?'Temporary AI provider failure.':'AI provider rejected request.',{retryable:transient});
}
export async function reserveJobAI(call,job,model,input,output){
 const ok=await rpc(call,'spry_reserve_assessment_ai',{p_job:job.id,p_lease:job.lease_id,p_model:model,p_input:input,p_output:output});
 if(ok!==true)throw new AssessmentJobError('BUDGET_OR_LEASE_BLOCKED','Assessment AI budget unavailable, eligibility changed or lease lost.');
}
export async function enqueueAssessment(call,contact,actor){
 const result=await rpc(call,'spry_queue_assessment_draft',{p_contact:contact,p_actor:actor});
 need(['queued','already_queued'].includes(result),409,result==='limit_reached'?'Assessment generation limit reached; resolve through the exception workflow.':'Assessment is not eligible for generation.');
 return {ok:true,state:result};
}
// A draft held (never failed) at the AI call count or the writer ceiling is released by a founder only; the database decides, anything else is refused (supabase/blueprint-founder-resume.sql).
export async function resumeHeldDraft(call,contact,actor){
 const result=await rpc(call,'spry_founder_resume_draft',{p_contact:contact,p_actor:actor});
 need(result==='resumed',409,result==='not_held'?'This draft is not on hold, so there is nothing to resume.':'This draft cannot be resumed (not paid, not consented, closed or suspended).');
 return {ok:true,state:'resumed'};
}
const PAUSES=Object.freeze({WRITER_RESUME:'WRITER_RESUME',BUDGET_OR_LEASE_BLOCKED:'AI_DAILY_CAP_WAIT'});
export async function executeAssessmentJob(env,call,job,generate){
 // A lost response is not treated as failure: the database lease will recover it.
 const a=await rpc(call,'spry_begin_assessment_job',{p_job:job.id,p_lease:job.lease_id});
 const finish=async(outcome,code='',report='',review='',findings=[])=>{
  const state=await rpc(call,'spry_finish_assessment_job',{p_job:job.id,p_lease:job.lease_id,p_outcome:outcome,p_code:code,p_report:report,p_review:review,p_findings:findings});
  need(['queued','done','failed','skipped'].includes(state),409,'Assessment job lease lost.');
  return {processed:true,id:job.id,state};
 };
 if(!a)return finish('skipped','INTAKE_OR_ELIGIBILITY_CHANGED');
 let result;
 try{result=await generate(env,call,a,job);}
 catch(e){
  // The trade research pre-step already queued its own 15-minute retry (server/automation.mjs tradePreStep).
  if(e instanceof AssessmentJobError&&e.code==='RESEARCH_PAUSED'&&e.pause==='queued')return {processed:true,id:job.id,state:'queued',paused:'RESEARCH_RETRY'};
  // A pause is no failed attempt (supabase/blueprint-writer-resume.sql): a writer step that does not fit in this run
  // resumes next run (WRITER_RESUME) for as long as each run saves a new step (blueprint-writer-progress.sql: no new step, or 20 pauses, holds it), and a call the rolling daily AI budget refused waits an hour (AI_DAILY_CAP_WAIT).
  // The database decides from its own records (a step saved this attempt, its own record of the daily-cap refusal) and
  // its bounds; 'refused' falls through to the normal finish, so a forged or unbounded pause is an ordinary attempt.
  const pick=k=>typeof k==='string'&&Object.hasOwn(PAUSES,k)?PAUSES[k]:null,reason=e instanceof AssessmentJobError?pick(e.code)||pick(e.pause):null;
  if(reason){let paused=null;try{paused=await rpc(call,'spry_pause_assessment_job',{p_job:job.id,p_lease:job.lease_id,p_reason:reason});}catch{}if(paused==='queued')return {processed:true,id:job.id,state:'queued',paused:reason};
   // When a run saved no new step (or at the 20-pause guard) the database holds the job and alerts the owner: never failed, so no
   // failure reaches the client.
   if(paused==='held')return {processed:true,id:job.id,state:'held',held:'WRITER_CEILING'};}
  const known=e instanceof AssessmentJobError,saved=known&&e.code==='REVIEW_UNRESOLVED'&&typeof e.report==='string'&&e.report.length>=100&&typeof e.review==='string'&&e.review.length>0;
  // The database takes an automatic retry only as MODEL_TRANSIENT (supabase/assessment-job-recovery.sql); any other
  // retryable code (a refused WRITER_RESUME pause, a lost checkpoint) is sent as that retry, its own code logged, so the
  // finish is never refused and the job never sits until its lease expires (paid TEST 20 Dec 2026: WKYS_TICK_FAILED 400).
  const retry=known&&e.retryable;if(retry&&e.code!=='MODEL_TRANSIENT')console.warn('WKYS_RETRY_AS_TRANSIENT',String(e.code).slice(0,60));
  return finish(retry?'retry':'failed',retry?'MODEL_TRANSIENT':known?e.code:admissionCode(e),saved?e.report:'',saved?fitReview(e.review):'',known?fitFindings(e.findings):[]);}
 // Keep completion outside the generation catch. If its response is lost,
 // do not overwrite an already committed result or replay a provider call.
 if(!result.publication||!result.receipt)return finish('failed','PUBLICATION_BINDING_MISSING');
 const state=await rpc(call,'spry_finish_and_publish_assessment',{p_job:job.id,p_lease:job.lease_id,p_report:result.report,p_review:result.review,p_receipt:result.receipt,p_snapshot:result.publication.snapshot_id,p_export:result.publication.export});
 need(['done','skipped','failed'].includes(state),409,'Assessment publication lease lost.');
 return {processed:true,id:job.id,state};
}
