import {CARD,LIST_SEP} from '../server/card-parts.mjs';
import {GROWTH,SPONSOR,FROM_ANSWERS,growthContext,hasSponsor} from '../server/growth-parts.mjs';
import {CURRENT_VERSION,schema,writtenSections,fieldsFor,rowRange,DEPTH,SUGGESTED,UNPLANNED,WORKFLOW_MAX,ROADMAP,QUICK_WINS,PROMPTS,FINISHED,SKIP,FIRST_WEEKS,SITUATION,SITUATION_KINDS,buyerFamily} from '../server/assessment-structure.mjs';
import {PART_SECTIONS,FINISH_SECTIONS,sharedSections} from '../server/blueprint-writer.mjs';
export const answersFixture={tracks:['business'],profile:'Operations manager at a small design studio',goals:'Reduce invoice preparation delays',tools:'Google Sheets and Gmail',workflows:'Weekly invoice preparation from completed project rows',friction:'Manual copy and reconciliation of project rows',security:'Owner must approve all outgoing invoices',team:'Studio owner approves invoices',constraints:'Never send an invoice without approval',ownership:'Studio owner owns the shared spreadsheet'};
export function structureFixture(answers=answersFixture){const fact_key='goals',fact_quote=answers.goals;const values={outcome:'Reduce invoice preparation delays',strategy:'Prepare draft invoices from completed project rows',constraints:'Owner approves all outgoing invoices',tool:'Google Sheets',use:'Track completed projects',gap:'Manual reconciliation',workflow_id:'W1',priority:'First',baseline:'Measure preparation time for the next invoice batch',owner:'Studio owner',dependency:'Completed project rows with stable identifiers',acceptance:'Compare each draft total against the approved project row',fallback:'Return to manual preparation',effort:'Estimate after measuring a complete batch',components:'Read-only spreadsheet reader and local draft generator',data_flow:'Completed project rows to private draft invoice review',access_boundary:'Read-only project sheet; owner controls sending',failure_path:'Quarantine invalid rows for manual review',setup_cost:'Unknown pending scope',recurring_cost:'Unknown pending provider verification',verification:'Confirm with owner and official vendor documentation',trigger:'Weekly invoice preparation',automation:'Prepare drafts from completed rows',human_gate:'Owner approves each draft',data_classification:'Private commercial information',permission:'Read approved rows only',retention:'Confirm retention with owner',escalation:'Send validation exceptions to owner',window:'30',exit_gate:'Owner verifies the completed milestone',action:'Measure invoice preparation',steps:'Select approved row; compare amounts; save private draft',output:'Private invoice draft',approach:'Use existing spreadsheet and manual approval',tradeoff:'Less integration complexity but manual sending remains',scope:'Draft preparation only',exclusion:'No autonomous sending or payment',name:'Weekly invoice preparation',inputs:'Completed project rows',outputs:'Reviewed invoice drafts',tools:'Google Sheets',bottleneck:'Manual copy and reconciliation',frequency:'Weekly',unknowns:'Current preparation time not supplied',role:'Invoice drafting assistant',duties:'Prepare draft and flag incomplete rows',permissions:'Read selected rows only',prohibited_actions:'Send invoices or change payment details',supervisor:'Studio owner',option:'Existing spreadsheet workflow',alternative:'Manual reconciliation checklist',system:'Private invoice draft generator',rollback:'Disable generator and restore manual workflow',purpose:'Review invoice completeness',prompt:'Review the approved row and list missing invoice fields without sending anything.',input_boundary:'Use only the selected project row',output_format:'Checklist of missing fields',skill:'Review generated invoice drafts',exercise:'Compare a draft with an approved row',success:'Every amount matches the source row',asset:'Draft generator and documentation',transfer:'Give owner access to source and operating guide',revocation:'Remove contractor access after acceptance',test:'Missing project identifier',expected:'No invoice generated; exception recorded',failure_action:'Stop processing affected row'};return {version:1,sections:Object.fromEntries(writtenSections(1,1).map(s=>[s.heading,Array.from({length:s.min},(_,i)=>{const row={fact_key,fact_quote,unknowns_or_assumptions:'Illustrative recommendation; confirm source inputs before installation.',...Object.fromEntries(fieldsFor(s,1).map(k=>[k,values[k]]))};if(s.heading==='30/60/90 roadmap'){row.window=String((i+1)*30);row.action=['Measure baseline','Pilot draft generator','Review and transfer ownership'][i];}if(s.heading==='Three quick wins')row.action=['Time one invoice batch','Create an approved-row checklist','Compare a sample draft with source rows'][i];if(s.heading==='Personalized prompt library')row.prompt=['List missing fields in the selected project row.','Compare draft totals with the approved source row.','Summarize validation exceptions for the owner.','Create a checklist for manual invoice review.','Explain each draft line without sending an invoice.'][i];return row;})]))};}
// Version 3 (5 Dec 2026): every listed workflow ranked W1..Wn with its own plan, depth floors met, suggestions when n<3.
export const multiAnswersFixture={...answersFixture,workflows:'Weekly invoice preparation from completed project rows; monthly client status reports from the project tracker; new client onboarding checklist from the signed proposal; Friday timesheet reminders for the design team'};
// Eight listed workflows (split-writer test data: more than one writer call can hold).
export const eightAnswersFixture={...answersFixture,workflows:multiAnswersFixture.workflows+'; vendor bill approvals routed from the shared inbox; quarterly portfolio refresh for the website; proposal drafting from the discovery call notes; end-of-month expense receipt matching'};
// More than WORKFLOW_MAX listed (her ruling 5 Dec 2026: the top 15 planned, the rest ranked in a short list).
export const listedAnswersFixture=count=>({...answersFixture,workflows:[...eightAnswersFixture.workflows.split('; '),...Array.from({length:Math.max(0,count-8)},(_,i)=>`recurring studio task ${String(i+9).padStart(2,'0')} from the shared tracker`)].slice(0,count).join('; ')});
const WORKFLOW_QUOTES=['Weekly invoice preparation','monthly client status reports','new client onboarding checklist','Friday timesheet reminders','vendor bill approvals','quarterly portfolio refresh','proposal drafting','expense receipt matching'];
const FILL='The studio owner confirms this against the approved project rows during the weekly review, and the result is kept in the private review tab.';
const pad=(text,min)=>{let t=text;while(t.length<min)t+=' '+FILL;return t;};
// Version 4 by default (elevation, 6 Dec 2026): the v3 plan plus Finished work, What we would skip, First five weeks,
// For your situation (the kinds of the answers' buyer family) and the new fields. {version:3} gives a stored older report.
export function structureFixtureV3(answers=answersFixture,{n=1,listed=n,version=CURRENT_VERSION}={}){
 const base=structureFixture(answers),ids=Array.from({length:n},(_,i)=>'W'+(i+1)),sections={};
 const quoteFor=i=>n===1?answers.workflows.slice(0,26):i<8?WORKFLOW_QUOTES[i]:answers.workflows.split('; ')[i];
 const make=(s,row,i,id)=>{const r={...row};if(fieldsFor(s,version).includes('workflow_id'))r.workflow_id=id;for(const k of fieldsFor(s,version))if(typeof r[k]!=='string')r[k]=base.sections['Executive summary'][0].outcome;
  for(const k of Object.keys(r))if(!['fact_key','fact_quote','workflow_id','window','owner','supervisor','setup_cost','recurring_cost','frequency','dependency'].includes(k)&&!(s.heading==='Technology alternatives'&&k==='verification')){const tag=i?` Record ${i+1}.`:'',numbered=s.heading==='Build specifications'&&k==='steps'?'Step 1: ':'';r[k]=pad(numbered+r[k]+tag,(DEPTH[s.heading]||{})[k]||0);}
  return r;};
 for(const s of writtenSections(version,n,listed>n).filter(s=>s.since<4)){const [min]=rowRange(s.heading,n),proto=(base.sections[s.heading]||base.sections['Executive summary'])[0];
  if(s.heading===SUGGESTED){sections[s.heading]=Array.from({length:min},(_,i)=>({fact_key:'friction',fact_quote:answers.friction,unknowns_or_assumptions:'Drawn from the friction answer; the owner confirms it is worth a plan.',rank:`Suggested from your answers, rank ${n+i+1}`,name:'Project row reconciliation check',outcome:pad('Fewer copy errors between project rows and invoices.',80),why:pad('The friction answer names manual copy and reconciliation of project rows.',80),first_step:pad('Time one reconciliation pass and note each mismatch found.',80),effort:pad('About two hours to set up.',40)}));continue;}
  if(s.heading===UNPLANNED){sections[s.heading]=Array.from({length:listed-n},(_,i)=>({fact_key:'workflows',fact_quote:quoteFor(n+i),unknowns_or_assumptions:'Ranked from the intake evidence only; no plan is written for it in this Blueprint.',rank:`Rank ${n+i+1} of ${listed}`,name:`Workflow ${n+i+1}: ${quoteFor(n+i)}`,why_lower:pad('It runs less often than the planned workflows and nothing else waits on it.',60)}));continue;}
  if(s.heading===ROADMAP){sections[s.heading]=['30','60','90'].flatMap((w,k)=>ids.map((id,i)=>({...make(s,base.sections[ROADMAP][k],k*n+i,id),window:w})));continue;}
  const per=rowRange(s.heading,n)[0]===n&&rowRange(s.heading,n)[1]===n&&fieldsFor(s,version).includes('workflow_id');
  // The prompt library holds whole per-workflow sets (the writer admits at least ceil(min/n), at least 2, per workflow).
  sections[s.heading]=Array.from({length:s.heading===PROMPTS?Math.max(min,n*Math.max(2,Math.ceil(min/n))):min},(_,i)=>{const id=per?ids[i]:s.heading===QUICK_WINS?ids[i%Math.min(n,3)]:s.heading===PROMPTS?ids[i%n]:ids[0];const row=make(s,base.sections[s.heading]?.[i%base.sections[s.heading].length]||proto,i,id);
   if(s.heading==='Workflow inventory'){row.fact_key='workflows';row.fact_quote=quoteFor(i);row.name=`Workflow ${i+1}: ${quoteFor(i)}`;}
   if(s.heading==='Prioritized opportunities')row.priority=`Rank ${i+1} of ${listed}: ${row.priority}`;
   if(s.heading==='Current technology'&&i)row.tool='Gmail';
   return row;});
 }
 // Writer quality v2 fields: the people named (every owner and supervisor is one of them), hours a week per workflow
 // (2 each, or less so the sum stays inside the answers' eligible hours: the solo profile enters 2) and the AI work,
 // which opens with one of the allowed verbs.
 {const e=Number(answers.finance_eligible_hours_week??answers.personal_eligible_hours_week),h=Number.isFinite(e)&&e>0?Math.min(2,Math.max(0.5,Math.floor(e/n*2)/2)):2;
  for(const r of sections['Prioritized opportunities'])r.hours_week=String(h);}
 for(const r of sections['AI workforce blueprint'])r.ai_work=pad('Drafts the invoice summary for the studio owner from the completed project rows, and the owner checks each total before sending.',80);
 const people=[...new Set(Object.values(sections).flatMap(rows=>rows.flatMap(r=>[r.owner,r.supervisor].filter(x=>typeof x==='string'))))];
 sections['Executive summary'][0].team_roles=people.join('; ');
 // Money fix (6 Dec 2026): v3 cost fields take the one shape; the fixture plan buys nothing new.
 for(const r of sections['Cost assumptions']){r.setup_cost='None: uses tools the studio already pays for';r.recurring_cost='None: no new subscription is needed';}
 if(version>=4)elevate(sections,answers,ids);
 if(version>=5){sections[CARD]=ids.map(id=>cardFixture(id,answers));sections[GROWTH]=growthFixture(answers);if(hasSponsor(answers))sections[SPONSOR]=[sponsorFixture(answers)];}
 return {version,sections:version>=4?Object.fromEntries(writtenSections(version,n,listed>n,version>=5&&hasSponsor(answers)).map(s=>[s.heading,sections[s.heading]])):sections};
}
const ev=(answers)=>({fact_key:'goals',fact_quote:answers.goals,unknowns_or_assumptions:'The studio owner confirms the wording against the approved project rows before first use.'});
const BODY={
 tonight:'Open the AI chat you already pay for and paste the prompt from Finished work for W1. ¶ Paste three recent items from your sheet. ¶ Read the draft summary, fix any number that differs from your source list, and keep the prompt pinned for next week.',
 privacy_guard:'Keep bank account numbers, tax IDs, medical notes and household passwords out of any AI chat. Turn off model training in your chat data controls before pasting real personal notes, and read every drafted message or schedule change yourself before using it.',
 firewall:'Personal and business accounts stay strictly separate: separate logins, separate billing cards and separate folders with no automatic cross-sharing. Personal time recovered is tracked in hours only and never priced as business capacity or added to business economics.',
 portfolio:'Build the summary prompt once and reuse it in each lane; each lane switches its own sheet, approver and tone. Priority by freed hours: the primary lane first, then the second lane.',
 sequencing:'Start with W1 in the primary lane because its rows are already clean; move to the second lane once the owner has checked four weekly drafts without a wrong total.',
 monday_90_minutes:'9:00 the studio owner opens the project sheet and marks the completed rows. 9:30 paste them into the saved invoice prompt. 10:00 check each draft total against its row. 10:30 log the time taken in the review tab.',
 team_note:'Subject: invoice drafts from Monday ¶ From Monday the AI drafts each invoice summary from the completed project rows. Nothing is sent without the studio owner checking the total first. Questions go to the studio owner.',
 approval_request:'Subject: request to use the AI chat for invoice drafts ¶ We ask to paste completed project rows, with client names removed, into the AI chat the studio pays for. No invoice is sent by the AI. Please reply by Friday.',
 unit_sequencing:'Lighthouse unit: Plant 1 pilots W1 first because its data rows are already standardized; Plants 2 and 3 remain excluded for the 90-day pilot and join only after Plant 1 clears its day-60 acceptance gate and handover.',
 exec_sponsor_memo:'Subject: 90-day division AI lighthouse pilot memo ¶ Scope is bounded to Plant 1 W1 with read-only source access, zero unvetted spend, named unit governance and a hard day-90 stop/go gate reviewed by the division sponsor and CFO.',
 dept_head_brief:'Subject: How your unit participates in the 90-day pilot ¶ Your unit keeps full operational control and sign-off over every customer communication and exception. You review weekly pilot metrics and decide whether to opt into wave two.',
 cost_per_run:'One run reads about 3,000 tokens and writes about 800. The studio uses its existing paid plan, so a run adds nothing; the vendor pricing page was checked on 6 Dec 2026, and the owner rechecks it each quarter before adding seats.',
 security_arch_gate:'SSO/SCIM: enforce enterprise IdP sign-in with automated deprovisioning. RBAC: least-privilege read-only API scopes per workflow. Data residency & zero training: US-region enterprise endpoint with commercial zero-training terms verified. Audit & kill switch: immutable prompt/output logs and a one-step token revocation rollback tested before go-live.',
 value_thesis:'Board summary: the near-term return is freed operating capacity rather than direct EBITDA cash savings; cash impact is modeled separately in Financial scenarios. The operating sponsor and CFO confirm baseline hours before scaling any paid add-on.',
 portco_100_day:'Days 1-30: run W1 on redacted records with the operating sponsor checking every draft; CFO gate at day 30 confirms measured hours. Days 31-60: expand to W2 and W3 inside existing tools. Days 61-100: lock handover documentation and board KPI reporting.',
 repeatability:'Transfers directly to other portfolio companies: the prompt structure, human review gates, stop rules and 30-day baseline log. Portco-specific switches required each time: ERP or sheet source, named operating approver, budget ceiling and data boundary.',
 sponsor_pitch:'Subject: two-week zero-budget AI proof pilot ¶ We can cut manual drafting time on W1 using tools we already pay for, with zero new spend and human review on every draft. I propose a two-week proof run and a one-page results check on day 14.',
 zero_budget_pilot:'Week 1: log baseline minutes on five real runs and test the W1 prompt from Finished work on redacted examples inside the tool you already own. Week 2: run ten live drafts with your review on every item and record minutes saved against the baseline.',
 it_precheck:'Subject: IT and security pre-check for two-week pilot ¶ Before pasting any internal records into our existing AI tool for W1, please confirm the workspace data-retention setting, that training is off, and which fields must stay redacted. No new vendor is requested.',
 decision:'Whether the AI may draft wording for client emails as well as invoice summaries. Options: summaries only, or summaries and emails. Recommendation: summaries only for the first 30 days, because the owner checks every total.',
 assumptions:'Completed project rows carry the hours and rates (confidence: high, the sheet holds them today). The owner checks drafts each Monday (confidence: medium, the answers name no backup).'
};
// Version 5 (R4c): one Workflow card per workflow, the model's parts only (code adds the lens, stop, approval, line).
export function cardFixture(id,answers=answersFixture){
 return {workflow_id:id,expert_kind:'cash and AR',intake_workflow:'added',
  strategy:pad(`Good invoicing for ${id} means every completed project row becomes a checked draft the same week, so cash arrives on the terms the client agreed and nothing waits on the owner's memory.`,DEPTH[CARD].strategy),
  mistakes:['Invoicing only at month end, so completed work waits weeks to be billed','Letting the person who sends the invoice also change the rates without a second look','Chasing late payers by memory instead of a fixed schedule'].join(LIST_SEP),
  steps:['Studio owner: marks the completed project rows in the sheet on Monday morning','AI: drafts each invoice summary from the marked rows and flags any row with missing hours','Studio owner: checks every total against its row and approves the draft','Studio owner: sends the approved invoice from Gmail and logs the date in the review tab'].join(LIST_SEP),
  exceptions:'A row with missing hours or a rate that differs from the agreed rate is held back and listed for the owner; when the AI is unsure it writes NEEDS CHECK beside the line instead of guessing.',
  rhythm:'Monday morning the owner marks rows and reviews drafts; Friday afternoon the owner checks which invoices are still unpaid and who is due a reminder.',
  one_number:'Days from project completion to invoice sent',
  recommendations:['Invoice the day a project closes instead of at month end: cash arrives a cycle sooner','Agree a deposit on any project over two weeks: less money is at risk if a client stalls','Review a 13-week cash view every Monday: a short month is seen before it lands'].join(LIST_SEP),
  ...ev(answers)};
}
// Version 5 growth moves (G2): one per growth_context.full id, plus the moves from the buyer's own words the context needs.
export function growthFixture(answers=answersFixture){
 const ctx=growthContext(answers),need=Math.max(0,Math.min(ctx.wanted,ctx.full.length+ctx.extra)-ctx.full.length);
 return [...ctx.full.map(m=>m.id),...Array(need).fill(FROM_ANSWERS)].map((id,i)=>({...cardFixture('W1',answers),workflow_id:undefined,intake_workflow:undefined,move_id:id,expert_kind:ctx.kinds[0],
  why:pad(`You said invoice preparation delays hold the studio back; move ${i+1} uses the hours the invoice plan frees.`,DEPTH[GROWTH].why),
  pitch:pad('The studio owner runs this move and approves anything that goes to a client, inside the hours the plan frees each week.',DEPTH[GROWTH].pitch)})).map(({workflow_id,intake_workflow,...r})=>r);
}
export function sponsorFixture(answers=answersFixture){
 return {memo:pad('The plan frees the team from manual invoice preparation: completed project rows become checked drafts the same week, and the owner approves every invoice before it goes out.',DEPTH[SPONSOR].memo),
  metric_case:pad('Days from project completion to invoice sent is the number the sponsor already tracks, and the dashboard shows it every Monday.',DEPTH[SPONSOR].metric_case),...ev(answers)};
}
export function elevate(sections,answers,ids){
 const top=ids.slice(0,3),pad_=(t,heading,key)=>pad(t,(DEPTH[heading]||{})[key]||0);
 const ex=sections['Executive summary'][0];ex.first_monday='On Monday the studio owner opens the project sheet in Google Sheets and pastes the completed rows into the saved invoice prompt.';
 for(const r of sections['Security and permissions']){r.tool_data_rules=pad_(`Google Sheets and Gmail for ${r.workflow_id}: project rows with client names removed may go in; bank details never go in. Data settings checked 6 Dec 2026: check the vendor's data settings page before the first real record.`,'Security and permissions','tool_data_rules');r.human_review=`The studio owner checks each ${r.workflow_id} draft total before it is used.`;}
 for(const r of sections['Acceptance and rollback']){r.baseline_this_week=pad_(`This week the studio owner logs the minutes each ${r.workflow_id} invoice takes by hand, in the review tab.`,'Acceptance and rollback','baseline_this_week');r.check_at_30_days=`On day 30 compare the logged minutes per ${r.workflow_id} invoice with this week's log.`;r.stop_rule=`If the ${r.workflow_id} drafts need more fixing than writing by hand by day 30, drop it and keep the manual checklist.`;}
 sections[FINISHED]=ids.map(id=>({workflow_id:id,deliverable_kind:'email',deliverable:pad_(`Subject: your invoice for [project name] (${id}) ¶ Hi [client first name], ¶ Your invoice for the completed project is attached. Each line matches the hours in our project sheet. ¶ Thank you, the studio owner`,FINISHED,'deliverable'),prompt:pad_(`You draft the ${id} invoice summary for the studio owner from the completed project rows below. Keep the studio's plain, friendly tone. Rows: [paste the completed rows]`,FINISHED,'prompt'),example_input:pad_(`Two completed rows for ${id}: logo refresh, 6 hours; website banner, 3 hours.`,FINISHED,'example_input'),expected_output:pad_(`A ${id} summary listing the logo refresh at 6 hours and the website banner at 3 hours, ready for the studio owner to check.`,FINISHED,'expected_output'),...ev(answers)}));
 sections[SKIP]=[['Sending invoices automatically','The owner must approve all outgoing invoices, so sending stays manual.','When four weekly drafts in a row need no change.'],['Chasing overdue clients by AI','Volume is too low to be worth a setup of its own.','When overdue invoices pass ten in a month.']].map(([item,why,revisit_when])=>({item,why:pad_(why,SKIP,'why'),revisit_when,...ev(answers)}));
 // A combined buyer's skips each name the planned workflow they are about (trial 15 Dec 2026, K7).
 if(buyerFamily(answers)==='combined')sections[SKIP].forEach((r,i)=>{r.workflow_id=top[i%top.length];});
 const owner=sections['Prioritized opportunities'][0].owner;
 sections[FIRST_WEEKS]=[1,2,3,4,5].map(w=>({week:String(w),actions:pad_(`Week ${w}: run the ${top[(w-1)%top.length]} prompt on the completed rows and check each total. Step 1, last: log the result.`,FIRST_WEEKS,'actions'),hours:'2',owner,...ev(answers)}));
 const family=buyerFamily(answers),rows=[];
 for(const [kind,count] of Object.entries(SITUATION_KINDS[family])){
  if(count==='top'){for(const id of top)rows.push({kind,title:`${id}: ${kind}`,body:pad_(kind==='eval'?Array.from({length:10},(_,i)=>`Case ${i+1}: a completed row ${i+1} for ${id} and the total it must show.`).join(' ')+' Pass bar: 9 of 10 cases match. Failure modes: a missed row, a wrong total.':`Completed rows for ${id} -> AI drafts the summary -> the studio owner checks totals -> invoice draft saved in the review tab`,SITUATION,'body')});continue;}
  for(let i=0;i<count[0];i++)rows.push({kind,title:`${kind} ${i+1}`,body:pad_(BODY[kind]+(i?` Decision ${i+1}.`:''),SITUATION,'body')});
 }
 sections[SITUATION]=rows.map(r=>({...r,...ev(answers)}));
}

// The split writer's calls answered from one whole v3 document (server/blueprint-writer.mjs): the shared call gets the
// shared sections, each part call only its own workflows. Returns undefined for any other call (review, repair, ...).
// Like a model, each reply carries the version its call's own instruction names (the last 'Return ONLY {"version":N'),
// so a split prompt that names the wrong version fails here as it would in a paid run.
export const askedVersion=(system,fallback)=>{const all=[...String(system).matchAll(/Return ONLY (?:a JSON object )?\{"version":(\d+)/g)];return all.length?Number(all.at(-1)[1]):fallback;};
// The managing editor's answers (server/blueprint-editor.mjs). NO_EDITS: its first read finds nothing to change. asEdits
// turns a set of rewritten sections into the field edits that make them.
export const NO_FAULTS='{"version":1,"faults":[]}';
export const isDeskRead=system=>/You are one of three desk readers/.test(system);
export const NO_EDITS='{"version":1,"edits":[]}';
export const isEditorCall=system=>/You are the managing editor/.test(system),isEditorRepair=system=>isEditorCall(system)&&/filed checker_findings/.test(system);
// kept (checker repairs only): the named sections the editor leaves as they are, each with the words that already agree.
export const asEdits=(doc,{sections,kept})=>JSON.stringify({version:1,edits:Object.entries(sections).flatMap(([h,rows])=>rows.flatMap((r,i)=>Object.entries(r).filter(([k,v])=>JSON.stringify(doc.sections[h]?.[i]?.[k])!==JSON.stringify(v)).map(([field,value])=>({at:h+'#'+(i+1),field,value})))),...(kept?{kept}:{})});
// The fixture's plan rules (the pass bar) and one holiday decision per US public holiday id the calendar line names (code requires one).
const planRulesFor=()=>[{topic:'pass bar',rule:'A run passes when all 5 of 5 test rows match.'}];
const holidaysFor=system=>[...new Set([...String(system).matchAll(/\(id ([a-z_]+)\) on \w+day \d+ \w+ \d{4} \(week \d+\)/g)].map(m=>m[1]))].map(id=>({id,moves:'nothing goes live that week',live:'the weekly review moves to the next working day'}));
export function writerReply(doc,messages){
 const system=(Array.isArray(messages)?messages:[]).filter(m=>m?.role==='system').map(m=>m.content).join('\n'),n=doc.sections['Workflow inventory'].length;
 if(isDeskRead(system))return NO_FAULTS;
 if(isEditorCall(system))return isEditorRepair(system)?undefined:NO_EDITS;
 const version=askedVersion(system,doc.version);
 // A writer input that carries decided_facts (server/decided-facts.mjs) gets the shared call's decisions beside the sections,
 // made from the fixture's own owners: one setup in week 1, no AI tool receiving client text, no seats.
 const user=(Array.isArray(messages)?messages:[]).filter(m=>m?.role==='user').map(m=>m.content).join('\n');
 const decided=/"decided_facts":/.test(user)?{decisions:{c5_approver:doc.sections['Prioritized opportunities'][0].owner,redaction_rule:'none',folder_access_rule:'none',plan_rules:planRulesFor(),holidays:holidaysFor(system),blackouts:[],workflows:doc.sections['Prioritized opportunities'].map(r=>({workflow_id:r.workflow_id,owner:r.owner,approver:doc.sections['Prioritized opportunities'][0].owner,cutoff:'on demand',canonical_fields:['Item','Status'],canonical_files:['Weekly log'],setup_hours:1,go_live_week:2,baseline_week:1,baseline_how:'The owner counts the week\'s items in the Weekly log, Count column.',hours_now:Math.max(1,Number.parseFloat(r.hours_week)||1),hours_freed:Number.parseFloat(r.hours_week)||1,client_text_tool:'none',other_ai_tools:[],output_unit:'one item per run',aim:{metric:'share of items closed on time',where:'Weekly log, Status column',read_week:8},messages:[],access:[],tool_data:[],sheet:null})),seats:[],hours_pool:{business:null,personal:null,fact_quote:''}}}:{};
 if(/SPLIT WRITING, SHARED PART/.test(system))return JSON.stringify({version,sections:Object.fromEntries(sharedSections(n,UNPLANNED in doc.sections).map(h=>[h,doc.sections[h]])),...decided});
 if(/SPLIT WRITING, FINISHING PART/.test(system))return JSON.stringify({version,sections:Object.fromEntries(FINISH_SECTIONS.map(h=>[h,doc.sections[h]]))});
 if(/SPLIT WRITING, GROWTH PART/.test(system))return JSON.stringify({version,sections:{[GROWTH]:doc.sections[GROWTH]}});
 if(/SPLIT WRITING, SPONSOR PART/.test(system))return JSON.stringify({version,sections:{[SPONSOR]:doc.sections[SPONSOR]}});
 const part=/writes the plan for only ([W\d, ]+) of the/.exec(system);if(!part)return undefined;const ids=part[1].split(', ');
 return JSON.stringify({version,sections:Object.fromEntries(PART_SECTIONS.map(h=>[h,doc.sections[h].filter(r=>ids.includes(r.workflow_id))]))});
}
