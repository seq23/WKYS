// The Blueprint writer, decide first (her go, 11 Dec 2026: "go on the decide-first rebuild"). The plan is decided and
// computed before any prose (server/blueprint-plan.mjs); every writer call receives that one approved plan, so no call
// decides a fact another call could contradict. It replaces the split writer (a shared call whose prose fixed the
// ranking and facts, then workflow parts and a finishing call that each read that prose, then a facts sheet matched
// back against it): 10 of 11 replayed drafts on 11 Dec 2026 were refused on contradictions between those calls.
// Calls (all from the plan):
//  - one overview call, first, writes the cross-workflow and first-use sections (Executive summary ... Ownership
//    transfer, Finished work, What we would skip, First five weeks, For your situation);
//  - then the workflow calls, at once, write each workflow's own sections, three workflows a call (four past twelve, so a
//    fifteen-workflow Blueprint is four calls; a three-workflow call measured up to 53,897 output tokens, under the
//    96,000 cap). Each gets the overview's admitted text (overview_written): a checklist, log, template or prompt the
//    overview wrote is the one the buyer uses, referenced by name and never written a second way (decide first, 11 Dec
//    2026, from the champion replay on 48fdca4: the RFP checklist was columns in Build specifications and rows in
//    Finished work, and the prompt library reworded the Finished work prompt, because the calls ran blind to each other).
// Code then checks every number, date, product and owner against the plan (server/blueprint-prose.mjs proseFindings);
// code fixes what it can with no call (finishProse: owners, cost fields, hours, weeks, money outside the cost fields), then a call whose prose still departs from the plan is rewritten again and again while findings
// remain and the job has calls left under its 30-call ceiling (her ask 11 Dec 2026: "go with 30 calls"; it replaces the
// one-rewrite limit: "each attempt gets only one rewrite. why cant we let it go and do what it needs to do to finish?").
import {need,HttpError} from './funnel.mjs';
import {calendarLine} from './plan-facts.mjs';
import {approvedFacts,proseFindings,finishProse,PLAN_RULE} from './blueprint-prose.mjs';
import {AssessmentJobError} from './assessment-jobs.mjs';
import {schema,structurePrompt,writtenSections,rowRange,withoutTrailingJunk,unfence,elevationIssue,buyerFamily,alignIntakeEvidence,SITUATION_KINDS,ROADMAP,PROMPTS,SUGGEST_TO,UNPLANNED,WORKFLOW_MAX,FINISHED,SKIP,FIRST_WEEKS,SITUATION} from './assessment-structure.mjs';

export const VERSION=4,PART_SIZE=3,PARTS_MAX=4;
// 'generation_part' calls an attempt: the database allows 7 (blueprint-finishing-part.sql); the writer and the plan's
// fix calls share 6 of them, as the split writer used 6, so an attempt makes no more calls than before.
export const PART_CALLS_MAX=6;
export {WORKFLOW_MAX};
const hasWorkflow=s=>s.fields.includes('workflow_id');
export const FINISH_SECTIONS=Object.freeze([FINISHED,SKIP,FIRST_WEEKS,SITUATION]);
export const PART_SECTIONS=Object.freeze(schema.filter(s=>s.min&&hasWorkflow(s)&&!['Workflow inventory','Prioritized opportunities','Three quick wins',...FINISH_SECTIONS].includes(s.heading)).map(s=>s.heading));
export const overviewSections=(n,unplanned=false)=>writtenSections(VERSION,n,unplanned).map(s=>s.heading).filter(h=>!PART_SECTIONS.includes(h));

// Workflow ids in rank order, three a call, four past twelve: at most PARTS_MAX calls.
export function partPlan(ids){
 const size=Math.max(PART_SIZE,Math.ceil(ids.length/PARTS_MAX)),out=[];
 for(let i=0;i<ids.length;i+=size)out.push(ids.slice(i,i+size));
 return out;
}
export const writerCalls=n=>1+partPlan(Array.from({length:Math.min(n,WORKFLOW_MAX)},(_,i)=>i)).length;
// The plan's fix calls (server/blueprint-plan.mjs decidePlan) get what the writer leaves of PART_CALLS_MAX, at most 2.
export const planFixBudget=plan=>Math.max(0,Math.min(2,PART_CALLS_MAX-writerCalls(Array.isArray(plan?.workflows)?plan.workflows.length:WORKFLOW_MAX)));
export function promptsPerWorkflow(n){const [min,max]=rowRange(PROMPTS,n);const lo=Math.max(2,Math.ceil(min/n));return [lo,Math.max(lo,Math.floor(max/n))];}

const fail=message=>need(false,502,'Structured assessment: '+message);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exactKeys=(o,keys)=>object(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
// A fenced reply is read as its object (paid TEST p2 on ab3ffb2, 11 Dec 2026).
function json(raw){const text=unfence(raw);try{return JSON.parse(text);}catch(e){const doc=withoutTrailingJunk(text,e);if(doc===undefined)fail('Invalid JSON.');return doc;}}

const isoToday=()=>new Date().toISOString().slice(0,10);
export function overviewPrompt(ids,family,unplanned,today=isoToday()){
 const top=ids.slice(0,3);
 return structurePrompt()+calendarLine(today)+PLAN_RULE+` OVERVIEW CALL: write only these sections: ${overviewSections(ids.length,unplanned).join(', ')}. Workflow inventory and Prioritized opportunities carry one record for each of ${ids.join(', ')}, in that order (the approved plan's ranking). ${unplanned?`${UNPLANNED} lists approved_plan's workflows past ${WORKFLOW_MAX}. `:''}${ids.length<SUGGEST_TO?'Suggested next workflows are drawn only from the buyer\'s own answers and labelled as suggestions. ':''}${FINISHED} has one record each for ${top.join(', ')}, in that order. This buyer's family is ${family}: ${SITUATION} carries only the ${family} kinds (${Object.keys(SITUATION_KINDS[family]||{}).join(', ')}). QUICK WINS RULE: Three quick wins give finished, ready-to-paste text (never tell the buyer to write Chase 1/2, draft a template, or build a checklist: write the actual words right there). WRITTEN ONCE: every checklist, log, template and table you write here has one name and one layout (its columns or rows); the workflow calls receive your text and reference it by that name, never rewriting it. FINISHED WORK PARITY: every Finished work prompt explicitly requests every section, sentence, and channel or format shown in its deliverable and expected_output, and follows that workflow's approved steps, outputs and owners.${family==='solo'?' SOLO TONIGHT RULE: For your situation (tonight) is a concrete tonight-ready AI chat action with the exact words to paste, never a multi-day checklist.':''} Return ONLY {"version":${VERSION},"sections":{...}}.`;
}
export function partPrompt(ids,n,today=isoToday()){
 const [lo,hi]=promptsPerWorkflow(n);
 return structurePrompt()+calendarLine(today)+PLAN_RULE+` WORKFLOW CALL: write the plan for only ${ids.join(', ')} of the ${n} approved workflows. Return ONLY {"version":${VERSION},"sections":{...}} with exactly these sections: ${PART_SECTIONS.join(', ')}. In each, every record has a workflow_id from ${ids.join(', ')} and no other: one record per workflow in each section, except 30/60/90 roadmap (three per workflow: the window 30 rows for ${ids.join(', ')} in that order, then the 60 rows, then the 90 rows) and Personalized prompt library (${lo===hi?lo:lo+' to '+hi} per workflow). WRITTEN ONCE RULE: overview_written (supplied) is the overview call's finished text. Every checklist, log, template, table and prompt it wrote is the one the buyer uses: refer to it by its name and section (for example, the checklist in Finished work), keep its columns, rows and wording exactly, and never write a second version; the first Personalized prompt library prompt of a workflow that has a Finished work record is that record's prompt (code copies it word for word), with an output_format and verification that match it. Never contradict a date, count, owner or number overview_written states. AI work is only what approved_plan marks ai_does_model_work. AI-VS-FORMULA RULE: never assign AI workforce blueprint ai_work or duties to work a spreadsheet formula, filter, sort, lookup, dropdown, conditional format, or date rule can do without a model; AI must draft, classify or route free text, extract fields from emails/PDFs/forms, summarize long records, or answer questions from business documents.`;
}

// The overview call's own shape: its sections, the plan's ranking, and the first-use record rules.
// fix(sections): the code that writes what the model must not (finishProse), applied before the record rules are read:
// replay of champion on 8d9dac2 (11 Dec 2026) refused the overview on "First five weeks needs exactly 5 records", the
// records code rebuilds from the plan anyway (firstWeeks), and the run ended before code could write them.
export function checkOverview(raw,ids,answers,unplanned=false,fix=s=>s){
 const doc=json(raw);
 if(!exactKeys(doc,['version','sections'])||doc.version!==VERSION||!exactKeys(doc.sections,overviewSections(ids.length,unplanned)))fail('Unexpected version or section set.');
 for(const h of ['Workflow inventory','Prioritized opportunities']){const got=(Array.isArray(doc.sections[h])?doc.sections[h]:[]).map(r=>r?.workflow_id);if(JSON.stringify(got)!==JSON.stringify(ids))fail(h+' must carry the approved workflows '+ids.join(', ')+' in that order');}
 const fixed=fix(doc.sections);
 for(const h of FINISH_SECTIONS){const rows=fixed[h],[min,max]=rowRange(h,ids.length);if(!Array.isArray(rows)||rows.length<min||rows.length>max||rows.some(r=>!object(r)))fail(`Depth floor: ${h} needs ${min===max?min:min+' to '+max} records, got ${Array.isArray(rows)?rows.length:0}`);}
 const issue=elevationIssue({...fixed,'Security and permissions':[]},ids,answers);if(issue)fail(issue);
 return doc;
}
export function checkPart(raw,ids,n){
 const doc=json(raw);
 if(!exactKeys(doc,['version','sections'])||doc.version!==VERSION||!exactKeys(doc.sections,PART_SECTIONS))fail('Unexpected version or section set.');
 const [lo,hi]=promptsPerWorkflow(n);
 for(const h of PART_SECTIONS){const rows=doc.sections[h];if(!Array.isArray(rows))fail('Invalid row count: '+h);
  for(const id of ids){const k=rows.filter(r=>r?.workflow_id===id).length;const ok=h===ROADMAP?k===3:h===PROMPTS?k>=lo&&k<=hi:k===1;if(!ok)fail('Missing workflow coverage: '+h);}
  if(rows.some(r=>!ids.includes(r?.workflow_id)))fail('Unknown workflow reference: '+h);
 }
 return doc;
}
export function mergeParts(overview,parts,ids,unplanned=false){
 const rank=id=>ids.indexOf(id),win={30:0,60:1,90:2};
 const sections={...overview.sections};
 for(const h of PART_SECTIONS){
  const rows=parts.flatMap(p=>p.sections[h]).map((r,i)=>[r,i]);
  rows.sort(([a,i],[b,j])=>(h===ROADMAP?(win[a.window]??9)-(win[b.window]??9):0)||rank(a.workflow_id)-rank(b.workflow_id)||i-j);
  sections[h]=rows.map(([r])=>r);
 }
 return {version:VERSION,sections:Object.fromEntries(writtenSections(VERSION,ids.length,unplanned).map(s=>[s.heading,sections[s.heading]]))};
}

// Run fn over items, at most limit at once, results in input order; a failure waits for calls in flight (each saved).
export async function pool(items,limit,fn){const out=new Array(items.length);let next=0,failed=null;
 await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(!failed&&next<items.length){const i=next++;try{out[i]=await fn(items[i],i);}catch(e){failed=failed||{e};}}}));
 if(failed)throw failed.e;return out;}

// The job's model calls (her ask 11 Dec 2026: "go with 30 calls"): every call of a draft job counts against one ceiling
// of 30 (JOB_CALLS_MAX; the database's own job and attempt caps stay as they are and still refuse past theirs). used: the
// calls the job has made; reserve: first calls the draft still needs (the writer's own calls and the draft check), held
// back so fixing never starves them; stopped: set when the database refused a call, which ends fixing. left: calls still
// free for fixing. Assigning left is ignored: only spend() and first() move it.
export const JOB_CALLS_MAX=30;
export function callBudget(used=0,max=JOB_CALLS_MAX){
 const b={used:Math.max(0,Number.isSafeInteger(used)?used:0),max,reserve:0,stopped:false,
  get left(){return b.stopped?0:Math.max(0,b.max-b.used-b.reserve);},set left(_){},
  spend(){b.used++;},first(){b.used++;if(b.reserve>0)b.reserve--;},refused(){b.stopped=true;}};
 return b;
}
// The database refused a call (its job or attempt cap, or the daily budget): no more fixing this attempt.
export const capRefused=e=>e instanceof AssessmentJobError&&e.code==='BUDGET_OR_LEASE_BLOCKED';

// run(messages,purpose) -> the model's text. approved: {plan, computed} from decidePlan (required: the writer only
// describes an approved plan). budget: callBudget() above (or {left:n}, a fixed number of rewrites, in tests); the writer
// rewrites while findings remain and budget.left lasts, and a rewrite the database refuses ends fixing with the best
// output kept. steps: saved writer steps (server/writer-steps.mjs); a saved step is never paid again.
export async function writeBlueprint(run,system,input,budget=callBudget(),{approved,today=isoToday(),transientRetries=1,retryDelayMs=4000,steps=null}={}){
 need(approved?.plan&&approved?.computed,502,'Blueprint writer needs an approved plan.');
 const {plan,computed}=approved,parsed=JSON.parse(input),answers=parsed.answers||{},evidence=parsed.public_vendor_evidence||[];
 const all=plan.workflows.map(w=>w.id),ids=all.slice(0,WORKFLOW_MAX),unplanned=all.length>WORKFLOW_MAX;
 if(ids.some((id,i)=>id!=='W'+(i+1)))fail('Approved plan workflow ids must run W1 to W'+ids.length+' in rank order');
 const context=JSON.stringify({...parsed,approved_plan:approvedFacts(plan,computed)});
 let repairs=0,transientLeft=transientRetries;const rewrites=[];
 const call=async(messages,purpose)=>{try{return await run(messages,purpose);}catch(e){
  if((e?.code==='MODEL_TRANSIENT'||e?.upstream_transient===true)&&transientLeft>0){transientLeft--;if(retryDelayMs>0)await new Promise(r=>setTimeout(r,retryDelayMs));return await run(messages,purpose);}throw e;}};
 const named=[parsed.unverified_vendor_candidates||[],parsed.live_tool_notes||[]];
 const check=sections=>proseFindings(sections,{plan,computed,answers,evidence,named,today});
 const finish=sections=>finishProse(sections,{plan,computed,answers});
 // One call, then fixed until clean: a shape refusal is rewritten with its rule, and prose that departs from the plan
 // (after code's own fixes) is rewritten with its findings, again and again while findings remain and budget.left
 // lasts. The output kept is the admitted one with the fewest findings; a rewrite that fails its shape or is refused by
 // the database never replaces it. No admitted output at all when fixing ends: the shape refusal stands.
 const once=async(key,messages,shape)=>{
  const saved=steps?.get(key);
  if(saved&&typeof saved==='object'&&'value' in saved){const n=Number.isSafeInteger(saved.repairs)&&saved.repairs>0?saved.repairs:0;repairs+=n;for(const r of Array.isArray(saved.rewrites)?saved.rewrites:[])if(typeof r==='string')rewrites.push(r);return saved.value;}
  const mine={repairs:0,rewrites:[]};let doc=null,issues=null,raw=await call(messages,'generation_part');
  for(;;){
   let next=null,refusal=null;
   try{next=shape(raw);}catch(e){if(!(e instanceof HttpError)||!/^Structured assessment:/.test(e.message))throw e;refusal=e;}
   if(next){const found=check(finish(next.sections));if(!doc||found.length<issues.length){doc=next;issues=found;}}
   if(doc&&!issues.length)break;
   if(budget.left<1){if(!doc)throw refusal;break;}
   budget.left--;repairs++;mine.repairs++;
   let prompt;
   if(refusal&&!doc){const rule=refusal.message.replace(/^Structured assessment: /,'').replace(/\.$/,''),named=/^[\w .:\/,()-]{1,200}$/.test(rule);if(named&&!mine.rewrites.includes(rule)){rewrites.push(rule);mine.rewrites.push(rule);}
    prompt=[...messages,{role:'system',content:'The first output failed structure admission: '+(named?rule:'shape')+'. Return the same part again, complete and in the required shape. Return only the JSON.'}];}
   else{const list=issues.slice(0,8).map(f=>f.section+': '+String(f.issue).slice(0,900)).join(' | ');
    prompt=[...messages,{role:'assistant',content:JSON.stringify(doc)},{role:'system',content:'The output departs from the approved plan in code checks: '+list+' Return the same part again, complete and in the required shape, stating only what approved_plan states. Return only the JSON.'}];}
   try{raw=await call(prompt,'repair');}catch(e){if(!capRefused(e))throw e;budget.refused?.();if(!doc)throw refusal;break;}
  }
  if(steps)await steps.put(key,{value:doc,...mine});
  return doc;
 };
 const family=buyerFamily(answers),batches=partPlan(ids);
 // The overview first; then every workflow call at once, each given the overview's admitted text.
 const overview=await once('overview',[{role:'system',content:overviewPrompt(ids,family,unplanned,today)+system},{role:'user',content:context}],raw=>checkOverview(raw,ids,answers,unplanned,finish));
 const partContext=JSON.stringify({...JSON.parse(context),overview_written:finish(overview.sections)});
 const jobs=batches.map(b=>['part:'+b.join(','),[{role:'system',content:partPrompt(b,ids.length,today)+system},{role:'user',content:partContext}],raw=>checkPart(raw,b,ids.length)]);
 const parts=await pool(jobs,jobs.length,([key,messages,shape])=>once(key,messages,shape));
 const merged=mergeParts(overview,parts,ids,unplanned);
 merged.sections=finish(merged.sections);
 alignIntakeEvidence(merged.sections,answers);
 return {raw:JSON.stringify(merged),repairs,rewrites,calls:1+jobs.length,suggested:ids.length<SUGGEST_TO,findings:check(merged.sections)};
}
