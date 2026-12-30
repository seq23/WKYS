// Decided once (free run of 13 Dec 2026: 0 of 11 passed; every held draft contradicted itself across sections, and five
// orders were refused on a mechanical shape). What code can decide is decided here, from the buyer's own answers, and
// carried to every writer call; what the shared call decides (owner, setup hours, setup and go-live weeks, which AI tool
// receives client text, seats) comes back once as data (`decisions`), is checked here against the buyer's own data rules,
// and every later section is checked against it by name.
//  - workflowRanking: W1..Wn are the buyer's own rows in the order code ranks them (blueprint-plan.mjs rankCards), so
//    each card's intake_workflow is assigned by code, never by a model;
//  - ventureScope: the ventures the buyer put in scope (mv2) and the ones they listed but excluded;
//  - dataRules: the buyer's C7a answer and a company policy answer, as which data may go to which tool class;
//  - decisionsIssue / decidedFindings: the shared call's decisions obey the data rules; every section agrees with them;
//  - cleanText / cleanSections / plainHours / weekNumber: mechanical shapes built by code before admission.
import {rankCards,setupFor} from './blueprint-plan.mjs';
import {COUNT,countValue} from './blueprint-consistency.mjs';
import {FIRST_WEEKS,planHours} from './assessment-structure.mjs';
import {maskLicenseSkus,maskCellRefs,inQuotes,buyerChecks,isBuyerCheck} from './buyer-voice.mjs';
import {listItems,joinList,LIST_SEP,LIST_FIELDS,ventureSignoffs,approvalLabels} from './card-parts.mjs';
import {APPROVER_RULE,namedApprover} from './approver.mjs';
import {dataRule,typeOf,NOT_SURE} from '../assets/intake-v2.js';
import {HOLIDAYS,planHolidays,decidedHolidays,planBlackouts} from './plan-facts.mjs';
import {DESIGN_ASK} from './sheet-designs.mjs';
import {LEGAL_GATES,LEGAL_WAITS_RULE} from './legal-gate.mjs';
import {line} from './line-sets.mjs';

const str=v=>typeof v==='string'?v.trim():'';
const arr=v=>Array.isArray(v)?v:[];
const v2Of=a=>a?.v2&&typeof a.v2==='object'?a.v2:a&&typeof a==='object'&&Array.isArray(a.wf)?a:null;
const plainText=x=>str(x).toLowerCase().replace(/\s+/g,' ');
// Whether the intake itself shows these seats are paid for: their software row gives that many seats (or, for one seat, a
// price), on that plan. The AI ticks (c8) ask what they "already pay for or may use", so a tick alone is never proof; it
// only says which plan a row with a blank plan means. A writer saying so is not enough (buyer read, 28 Dec 2026: seats the
// plan called "already paid for" with a count the buyer never gave; 5 free seats proved 5 business seats).
const planTier=x=>plainText(x).replace(/_/g,' ').match(/\b(free|plus|pro|team|business|enterprise)\b/g)?.pop()||'';
export function seatsShown(seat,answers){
 const v=v2Of(answers)||answers||{},tool=plainText(seat?.tool).replace(/\s+seats?$/,''),n=num(seat?.count);if(!tool)return false;
 const want=planTier(tool),ticked=arr(v.c8).map(str).filter(id=>id!=='none'&&tool.includes(id.split('_')[0])).map(planTier);
 const samePlan=r=>{const has=planTier(`${str(r.tool)} ${str(r.plan)}`);if(has==='free')return want==='free';if(!want)return true;return has?has===want:!ticked.length||ticked.includes(want);};
 return arr(v.c10).some(r=>{const t=plainText(r?.tool);
  return t&&(t===tool||t.includes(tool)||tool.includes(t))&&samePlan(r)&&(num(r.seats)>=Math.max(n,1)||n<=1&&num(r.usd)>0);});
}
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

// ---- what code decides from the answers ----
export function workflowRanking(answers={},max=15){
 const v=v2Of(answers);if(!v||!arr(v.wf).length)return null;
 const r=rankCards(v);
 const checker=new Map(v.wf.map(w=>[w?.id,str(w?.checker)])),metric=new Map(v.wf.map(w=>[w?.id,str(w?.metric)]));
 const row=(c,i)=>({workflow_id:'W'+(i+1),intake_workflow:c.id,name:c.name,lane:c.lane,hours_week_now:c.hours,...(checker.get(c.id)&&checker.get(c.id)!==NOT_SURE?{checker:checker.get(c.id)}:{}),...(metric.get(c.id)&&metric.get(c.id)!==NOT_SURE?{metric:metric.get(c.id)}:{}),...(c.venture?{venture:c.venture}:{}),...(c.unit?{unit:c.unit}:{})});
 return {planned:r.full.slice(0,max).map(row),not_planned:[...r.full.slice(max),...r.rest].map(c=>c.name)};
}
export function ventureScope(answers={}){
 const v=v2Of(answers);if(!v||typeOf(v)!=='multi_venture')return null;
 const listed=arr(v.mv1).map(x=>str(x?.nick)).filter(Boolean),inScope=arr(v.mv2).map(str).filter(Boolean);
 if(!inScope.length)return null;
 const signoff=ventureSignoffs(answers,inScope);
 return {in_scope:inScope,excluded:listed.filter(n=>!inScope.includes(n)),kept_separate:arr(v.mv4_separate).map(str).filter(Boolean),...(signoff.length?{signoff}:{})};
}
// Individual (consumer-terms) AI plans: no commercial confidentiality terms, so data the buyer allows only in "approved
// tools under confidentiality terms" never goes to them (vendor-prices.mjs TOOL_PRIVACY: their defaults train on chats).
export const CONSUMER_PLANS=Object.freeze(['ChatGPT Plus','ChatGPT Pro','ChatGPT Free','Claude Pro','Claude Max','Claude Free','Gemini Advanced','Google One AI Premium','Copilot Pro','Perplexity Pro']);
const POLICY_FIELDS=['f6_customer_data','ch2_customer_data','d8_customer_data'];
export function dataRules(answers={}){
 const v=v2Of(answers);if(!v)return null;
 const d=dataRule(v),policy=POLICY_FIELDS.find(k=>v[k]==='no');
 const customer=d.never.some(l=>/customer/i.test(l))||!!policy?'never':d.approved.some(l=>/customer/i.test(l))?'approved':d.fine.some(l=>/customer/i.test(l))?'fine':'open';
 return {never:d.never,approved_tools_only:d.approved,fine:d.fine,...(d.open.length?{not_answered:d.open}:{}),
  ...(str(v.c7a_other)?{other_rule:str(v.c7a_other)}:{}),
  ...(policy?{company_policy:'Company policy does not allow customer data in AI tools (the buyer\'s own answer).'}:{}),
  ...(v[POLICY_FIELDS.find(k=>v[k]===NOT_SURE)]?{company_policy_unknown:true}:{}),
  customer_text:customer,
  consumer_plans:CONSUMER_PLANS};
}
// May these customer rows go into this tool? One table (panel wkys-safe-to-paste D1): the buyer's customer-text answer, the
// plan type of the receiving tool and the kind of record. 'names': names may stay. 'none': no rows go in. Codes in place
// of names are not built, so where the table asks for codes (a personal plan) today's answer is 'none'.
export function pasteVerdict(tool,kind,data){
 if(!['approved','fine'].includes(data?.customer_text))return 'none';
 if(isNone(tool)||consumer(tool))return 'none';
 const has=l=>arr(l).some(x=>kindKey(x)===kindKey(kind));
 return (has(data.approved_tools_only)||has(data.fine))&&!has(data.never)?'names':'none';
}
// One field, however it is written: "Claim number", "claim numbers" and "Claim" name the same column.
const fieldKey=x=>str(x).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/ (numbers?|nos?|ids?)$/,'').replace(/s$/,'');
function rowsIssue(w,id,all,data){
 if(all.some(x=>x&&'rows' in x)&&!('rows' in w))return `decisions ${id} needs "rows" (null when the workflow handles no customer or client record)`;
 const r=w.rows;if(r==null)return null;
 if(!str(r.what)||!str(r.kind)||!['ai','sheet'].includes(r.by)||!Array.isArray(r.columns)||!Array.isArray(r.never))return `decisions ${id} rows needs what, kind, columns, never and by ("ai" or "sheet"), or null`;
 if(r.by==='ai'&&!r.columns.some(x=>str(x)))return `decisions ${id} rows columns must name what is pasted into the AI when by is "ai" (columns may be [] only when by is "sheet")`;
 const both=r.by==='ai'&&r.columns.find(c=>r.never.some(n=>fieldKey(n)===fieldKey(c)));
 if(both)return `decisions ${id} rows pastes "${str(both)}" and also never pastes it: columns are exactly what goes into the AI, never is what stays out`;
 if(r.by==='ai'&&pasteVerdict(w.client_text_tool,r.kind,data)==='none')return `decisions ${id} puts ${str(r.what)} into ${str(w.client_text_tool)}, which the buyer's data rules do not allow: set rows.by to "sheet", do that step with a spreadsheet formula or by hand (never ask for masked, redacted or made-anonymous rows), and count hours_freed and run_minutes that way only`;
 return null;
}
export function decidedInput(answers={}){
 const ranking=workflowRanking(answers),ventures=ventureScope(answers),data=dataRules(answers);
 // The one setup (frozen design v7 PD116): about one to two working days in week 1, its time the computed step sum that
 // page 1 prints (setup-time.mjs); every workflow's configuration falls inside it.
 const v=v2Of(answers),setup=v&&ranking?setupFor(v,ranking.planned.length):null;
 // Busy seasons (v8 P2b): only what the buyer said (the off-limits line c16_off); the shared call turns each period into
 // decisions.blackouts. An industry's usual season is never assumed for this buyer: a bookkeeper who files no tax returns
 // was given a tax-season freeze, and a fund a year-end peak, neither of which they had mentioned.
 const off=v&&typeof v.c16_off==='string'?v.c16_off.replace(/\s+/g,' ').trim():'';
 const busy=off?{intake:off}:null;
 // The buyer's approvals answer (c5) as its labels, so the shared call decides who approves each kind (c5_approvals).
 let approvals=[];try{approvals=v&&!['solo','individual','multi_venture'].includes(typeOf(v))?approvalLabels(answers):[];}catch{approvals=[];}
 return {...(ranking?{workflow_ranking:ranking}:{}),...(busy?{busy}:{}),...(approvals.length?{approvals}:{}),...(setup?{setup:{week:1,line:setup.line,hours:setup.hours,days:setup.days}}:{}),...(ventures?{ventures}:{}),...(data?{data_rules:data}:{})};
}

// Results stated as promises (free runs of 15 Dec 2026, read by the buyer and a lawyer: "this cuts your Monday pack to one
// hour", "you will answer every sponsor within a day"): a paid plan that promises an outcome it cannot control is an
// advertising claim the seller must back (FTC). One rule, judged by meaning, carried by every writer call, the desk
// readers, the editor and the checker, so the plan is written, finished and judged against the same words.
export const OUTCOME_RULE=' OUTCOME RULE (judge by meaning, never by a word list): a result the plan hopes for (hours freed, faster replies, more sponsors or sales, revenue, fewer errors, a pass rate, a payback) is stated only as an aim the plan measures, naming where it is measured (the file or tab and the column or metric) and when it is read; never as a promise, a guarantee or a fact about what will happen. A figure the buyer gave is said to be theirs; a figure worked out from their figures is said to be the plan\'s estimate. Each workflow\'s aim is its decisions aim, which code prints as that workflow\'s one Aim sentence: never state another outcome figure for it. A text the buyer sends to a client or customer (a messages field) never promises them a result (a date, a speed, an amount, an outcome); it says what the business will do. What the plan itself delivers (a written template, a configured view, a step) is stated plainly: it is in our control. A budget fit is such a claim: any passage that says a tool, a quote or the plan fits, is inside or is a yes on the buyer\'s budget (in any words) names the budget figure the buyer gave, says that Costs and capacity shows what the priced items already commit and what is left, and says that a quote above what is left is not signed until the Approver says yes to the higher figure in writing or picks the other option in Technology alternatives. Hours or money of different ventures are never added together into one figure, and one venture\'s hours are never stated against another venture\'s or the whole household\'s pool: each venture is totalled on its own.';
// The rule every writer call carries with decided_facts.
export const DECIDED_RULE=OUTCOME_RULE+APPROVER_RULE+' DECIDED FACTS RULE: decided_facts (when supplied) is fixed by code from the buyer\'s own answers. workflow_ranking.planned gives W1..Wn: Workflow inventory and Prioritized opportunities carry exactly those workflows in that order (W1 is workflow_ranking.planned[0]); workflow_ranking.not_planned are the ranked-but-not-planned ones. hours_week_now is the hours a week the work takes today by the buyer\'s answers: when it is 0 the buyer gave no task time, and when their own words give a larger figure, their words win. ventures.excluded are ventures the buyer excluded: never plan, move, price or schedule anything for them. data_rules says what may go into which AI tool: a category in never goes into no AI tool (no names, record, job, ticket, order, case or invoice numbers from it either); a category in approved_tools_only goes only into a tool under commercial confidentiality terms, never into a consumer plan (data_rules.consumer_plans); company_policy (when present) overrides every other answer; when customer_text is never, no AI step receives customer text, identifiers removed or not: the AI works only on the buyer\'s own policies, templates, counts and non-customer text. SHEET RULE: when a workflow\'s decisions sheet is a record, every formula, column, filter and step for that sheet handles its five rules (no_date, no_count, recurring, closed, empty_rows) exactly as decided; code prints them as the first sentence of that workflow\'s Build specifications steps. NAMES RULE: every named rule, file and tab is defined once in decisions and written only by that name, letter for letter: redaction_rule is the Paste rule and folder_access_rule is the Folder access rule (code prints both, defined, as the first sentence of Executive summary constraints), each plan_rules topic is that rule\'s name, and every file, tab, log, tracker or template is a canonical_files name; refer to a rule by its name and never restate it in other or shorter words, and never write a rule, file or tab name that decisions does not define. TOOL DATA RULE: each workflow\'s decisions tool_data says which kinds of information each AI tool receives; a step, prompt, example or sample text for a tool uses only those kinds, and an example written for a consumer plan (or for a household\'s own chats) never holds a child\'s name, age, school or other detail or any health or medical detail: it uses a placeholder such as [child] or [appointment]. WHAT-IF RULE: every branch the plan follows when something is not yet known (a tier without a feature, an approval or quote that comes back no or too high, a test under its bar) is one decisions plan_rules rule, settled before any section is written; a section that states a branch uses that rule\'s words and never adds a branch the record does not hold. TRUE NORTH RULE: decisions (supplied to every later call, repair and checker) is the single source of truth for every shared fact. Use each workflow\'s owner, approver, cutoff, canonical_fields, canonical_files, aim, setup_hours, setup_week, go_live_week, baseline_week, baseline_how, client_text_tool, other_ai_tools, tool_data, output_unit and sheet, plus top-level c5_approver, redaction_rule, folder_access_rule, plan_rules and the plan\'s seats, verbatim in every section—never invent a second approver, conflicting cut-off time, conflicting folder rule, undefined "paste rule", or mismatched tracker/prompt column list. Anyone the plan asks to enter figures or give a yes in a file, stand-ins included, is someone who can already open it, and edit it if they enter anything, under the Folder access rule. FORMULA COLUMNS RULE: a column a sheet works out itself (a formula such as a variance, a status or a check flag) is never typed or pasted over; a step that copies rows from one sheet or file into another names the columns it copies and leaves every worked-out column to its formula. PLAN RULES: each decisions.plan_rules rule (how a closure week is handled, a pass or acceptance bar, a buy or no-buy or tier decision and what moves it, a review or cadence day) is decided once; every section that states or applies it uses that rule\'s own words, never another number, condition, day or outcome, and a section that needs a rule the record does not hold states none. WRITTEN TEXT RULE: every message or template in a workflow\'s decisions messages (an approval email, a member or customer notice, a consent note, a chase, a reply, a saved template) is printed in full in that same workflow\'s Build specifications messages field (its own field, never the steps; steps and every other section name it in plain words), each text opening with the words Ready-to-send text "<its name>", then, for a client, marketing or vendor message, sent only after the Approver\'s yes, and for a staff note or a reminder that goes out on its own, who sends it and when (an approval label on a note that itself asks for the approval, or on an automatic reminder, contradicts the plan), then a colon and the whole text, each per-use value in [brackets]; every other mention names it in plain words. Never leave the buyer to draft one, and never print it only in another workflow. ONE COPY: each text is printed in full in one place only. When that workflow\'s Finished work deliverable is the text itself (or holds it), Finished work is its home: the messages field then says Ready-to-send text "<its name>": printed word for word in Finished work, and prints in full only the texts Finished work does not hold. Two copies of one text drift apart (a safety line kept in one and dropped in the other), so never print a second copy, a shorter version or a variant of a text that Finished work prints. ACCESS RULE: list every access row in decisions; code writes each one\'s dated access sentence at the start of that workflow\'s Build specifications steps, so never write your own. ONE SETUP RULE: every piece of configuration the plan itself writes (prompts, saved views, filters, columns, macros, rules, templates, access, workbook formulas) is done in the one setup in week 1 (decided_facts.setup: about one to two working days, with pause points); outside clocks (an IT approval, a vendor review) are named as waiting on others; later weeks and the 60 and 90 day windows hold use, review and tuning only, never new configuration. DATA ROWS RULE: each decisions.workflows record carries "rows": null when it handles no customer or client record, else {"what":"<the records in the buyer\'s words, such as client ledgers>","kind":"<the kind copied exactly from decided_facts.data_rules, or not listed>","columns":["<exactly what is pasted into the AI for this step, free-text notes included; not every column of the log or tracker; [] when by is sheet, since nothing is pasted>"],"never":["<the fields of these records that never go into any AI, named as they would be as columns, such as claim number; [] when none>"],"by":"ai or sheet"}. Nothing in columns is also in never. Every section, prompt and step says the same: a field in never is never pasted, typed into a prompt or asked for. by is ai only when the kind is in data_rules approved_tools_only or fine, data_rules.customer_text is approved or fine, and client_text_tool is a business plan; otherwise it is sheet, and every step, prompt, hour and deadline of that workflow works without putting those records into any AI. Names being removed changes nothing: never tell the buyer to mask, redact or anonymize, and never call data anonymous, de-identified or compliant. ONE NUMBER RULE: each workflow has exactly one number to watch: the metric its workflow_ranking.planned entry gives (the buyer\'s own), else that workflow\'s decided aim; code prints it on the card, the plan table and the tracker. When planned gives a metric, aim.metric is that metric. No sentence in any field, memo, summary or message names a second or different number, measure or count to watch, report or judge that workflow by; one that mentions the number to watch repeats that one.';
// The shared call's own extra field, written once (never printed).
export const DECISIONS_SHAPE='Also return, beside "sections", "decisions": {"plan_messages":[{"name":"<the exact name of each message a cross-workflow section (First five weeks, 30/60/90 roadmap, Executive summary, Ownership transfer) tells the buyer to send or forward that belongs to no one workflow, such as a seat or budget request to the Approver or a kickoff note>","to":"<who receives it>"}, ... [] when there is none; each is printed in full as a For your situation ready_text record, at most 3],"c5_approvals":[{"who":"<written like c5_approver>","touches":["<a label from decided_facts.approvals, copied exactly>"]}, ... (only when decided_facts.approvals is given) every label in decided_facts.approvals exactly once, grouped by who the intake says approves that kind of item (the COO for customer wording and spending, Team lead for refunds when that is what the buyer wrote); one group when the intake names one approver for everything],"c5_approver":"<who signs off across the whole plan on everything in the intake approvals answer (c5): exactly the role or roles the intake reserves it to, each a name from Executive summary team_roles, joined with and or or (COO or CFO); You for a solo, personal or multi-venture plan (a multi-venture buyer answers per venture who else signs off, and for what). The person who checks the AI output each day is not the approver unless the intake says so; not named when the intake does not say who says yes>","redaction_rule":"<one concrete plain-English rule for what staff remove before pasting into AI, or none>","folder_access_rule":"<who has access to the shared folders/trackers and when access is confirmed>","holidays":[{"id":"<the id the CALENDAR gives a US public holiday inside the plan>","moves":"<what moves that week, one plain clause, for example the Monday review moves to Tuesday>","live":"<what still runs that week, one plain clause>"}, ... exactly one for each holiday the CALENDAR lists inside the plan, none for any other; code prints the one sentence that names each holiday, in its week row and its 30/60/90 row, so no section names a holiday in its own words],"blackouts":[{"name":"<the busy period in a few plain words, for example Tax season>","quote":"<the words of decided_facts.busy it comes from, copied exactly>","from":"<YYYY-MM-DD, its first day this year or next>","to":"<YYYY-MM-DD, its last day>","holds":["<the workflow_id of each workflow that changes what a caller or customer hears, phones or how jobs are dispatched or booked: it stays practice only inside the period and goes live outside it; a workflow where a person approves each outgoing message is not held>"],"waits":["<the workflow_id of each workflow the team has no room to start inside the period (the people who run it are taken up by it): it goes live in the first clear week; [] when the team can start everything on schedule; a period that covers most of the plan waits only the workflows that truly cannot start in it>"],"why":"<what the period does to the team, one plain clause; never which workflows go live or wait, which code writes from holds, waits and the schedule>"}, ... one for each busy period in decided_facts.busy that touches the plan\'s 13 weeks, [] when none does or decided_facts.busy is absent; code works out the weeks, prints the one sentence in those week rows and 30/60/90 rows and moves the day 60 and day 90 checks past it],"buyer_role":{"role":"<the one name in Executive summary team_roles that is the buyer themself>","quote":"<the buyer\'s own intake words that name that role as theirs, copied exactly>"} (leave buyer_role out when the buyer never names their own role), "plan_rules":[{"topic":"<a few words naming what the rule settles>","rule":"<the rule in one plain sentence>","kind":"<pass_bar when the rule sets when a run or a workflow passes, is accepted or may go live; otherwise other>","kind_quote":"<the words of this rule that show which, copied exactly>"}, ... one for every rule more than one section relies on: each pass or acceptance bar (the exact count or share, for example all 5 of 5 or at least 4 of 5, never both), each buy or no-buy decision and what moves a tier up or down, each review or cadence day, each deadline more than one section states (the day and time, for example Friday 12:00; a deadline counted in hours or days also says, in the same rule, how weekends, after-hours arrivals and public holidays count, so every check that judges it uses the same clock) and each count of live items more than one section states (packs, clients, sites), and each what-if the plan depends on before it is known (a tier or plan that lacks a feature a step needs, an approval, access or vendor review that is refused or late, a quote above what is left of the budget, a test run under its pass bar): its topic names the condition, for example If the Zendesk quote is above what is left, and its rule says what the plan does then; every new seat priced on request has one whose topic names that tool],"workflows":[{"workflow_id":"W1","owner":"<the Prioritized opportunities owner>","approver":"<who signs off in this workflow whenever a step touches something on the intake approvals answer (c5), written the same way as c5_approver and the same as it unless the intake names someone else for this workflow; multi-venture: the person decided_facts.ventures.signoff names for this workflow\'s venture and this kind of item (COO approves anything sent to investors: the COO for an investor update, You for an internal pack), never a joint approver the answer does not name; not named when the intake does not say>","cutoff":"<exact schedule, deadline or cut-off time for this workflow, or on demand>","canonical_fields":["<exact shared column or field names used by tracker, prompt and output>"],"canonical_files":["<exact file, tab or template names this workflow uses>"],"setup_hours":<one number of hours, never a range>,"go_live_week":<1 to 5, the week it first runs on live work: for a monthly or month-end job the week of that first real run, never the week it is only set up>,"baseline_week":<1 to 5, the week the before-number is taken, before any change: never after go_live_week>,"baseline_how":"<one sentence: what is counted or timed, who does it, and the one file and column it is logged in>","hours_now":<hours a week this workflow takes today>,"hours_freed":<hours a week the plan frees, above 0 and at most hours_now>,"client_text_tool":"<the one AI tool that receives client or customer text for this workflow, or none>","other_ai_tools":["<AI tools this workflow uses on non-client text only>"],"output_unit":"<one short phrase: one X per Y>","legal_waits":"<only for a workflow whose Workflow inventory record carries a legal_check: ai_step or workflow, by the LEGAL WAITS rule after this shape; leave it out on every other workflow>","aim":{"metric":"<the one result besides hours this workflow aims to move, as a measure the buyer can read, e.g. share of invoices paid within 30 days>","where":"<the file and the tab or column it is read from, naming one of canonical_files exactly>","read_week":<the plan week it is read: after go_live_week, at most 13>},"messages":[{"name":"<the exact name of each customer-facing message or template a step in this workflow tells the buyer to send or save>","to":"<who receives it>","kind":"<marketing when it promotes the business to past, current or prospective clients or candidates; client for any other message to a client or customer; staff for the team; vendor for a supplier or partner>","automatic":<true only when a system sends or plays it by itself with no person reading each one first, such as an after-hours greeting or an auto-reply; otherwise false>}],"access":[{"person":"<each person other than the tool\'s account holder who uses a tool in this workflow, a name from team_roles>","tool":"<the tool, as named in the plan>","role":"<the role or permission level they need in it, as the tool names it>","given_by":"<who holds the account and gives that access>"}],"tool_data":[{"tool":"<each AI tool this workflow names in client_text_tool or other_ai_tools, exactly as named there, one record each; [] when it names none>","classes":["<each kind of information from decided_facts.data_rules that this tool receives in this workflow, copied exactly from its fine or approved_tools_only list; [] when it receives none of them. The tool that receives client or customer text lists the customer records kind. Never a never kind; a consumer plan never receives an approved_tools_only or not_answered kind, Children’s details or Health details>"]}],"sheet":<null when this workflow keeps no rows in a spreadsheet, tracker or table; otherwise {"file":"<the one canonical_files name where its rows live>","no_date":"<what a row with a blank date shows: it is shown and flagged, never hidden>","no_count":"<what a blank count or amount reads as in every total, and how it is flagged>","recurring":"<how a recurring item stays on the list after it is done>","closed":"<how a delivered, paid or closed row leaves the chase list>","empty_rows":"<how empty or filled-down rows are left out of every formula and count>",'+DESIGN_ASK+'}>}, ... one per Workflow inventory record, in order],"seats":[{"tool":"<a tool the plan buys or assigns seats on>","count":<whole number, every seat the plan needs counted once>,"for":"<the roles that hold them>","already_paid":<true when the buyer already pays for these seats, else false>,"workflows":["<each workflow_id that uses this tool, AI or not: a connector, add-on or app the plan buys names the workflows that need it>"],"evidence_id":"<E<n> that prices it: a supplied evidence row whose price lines price this tool is always used, never priced on request; empty only when already paid or no supplied row prices it>","unit_usd_month":<the monthly per-user price in that evidence, or null>}],"hours_pool":{"business":<the hours a week the buyer says all these business workflows take today, or null when no answer gives one>,"personal":<the same for personal workflows, or null>,"fact_quote":"<the buyer\'s exact words that give it, or empty>"}}. HOURS ARITHMETIC: hours_now is this workflow\'s own share of the pool, so the hours_now of all workflows in a lane add up to at most hours_pool of that lane; a figure the buyer wrote for one workflow (about 10 hours a week, goal 2) is its hours_now, even above decided_facts hours_week_now; size hours_freed for the whole change the plan makes, not one step of it. SETUP ARITHMETIC: setup_hours of all workflows add up to decided_facts.setup.hours. Every workflow is set up in week 1, the one setup. TOOL NAMES: every AI tool a workflow uses, bought or already owned, has exactly one seats row, and client_text_tool and other_ai_tools repeat that row\'s tool name letter for letter (the plan that is paid for, such as Notion Business, never its feature name, such as Notion AI). client_text_tool follows decided_facts.data_rules: none when customer_text is never; never a consumer plan when customer_text is approved_tools_only. LEGAL WAITS: '+LEGAL_WAITS_RULE;

// Added to DECISIONS_SHAPE only when the order carries a per-token price and this buyer gets a cost per run.
export const tokensShape=prices=>arr(prices).length?' TOKEN COST RULE: in decisions, every workflow whose client_text_tool or other_ai_tools is '+prices.map(p=>p.product).join(' or ')+' also carries "run_tokens":{"input":<whole number>,"output":<whole number>}: your planning size of one full run of that workflow, every model call in the run added together. Code multiplies it by the supplied price; never write the product yourself.':'';
// The per-token price one workflow runs on, or null: the plan's own tool for it, by the names on the price row.
export const tokenPriceFor=(w,prices)=>arr(prices).find(p=>[w?.client_text_tool,...arr(w?.other_ai_tools)].some(t=>p.names.some(n=>new RegExp(`^${esc(n)}(?![\\w-])`,'i').test(str(t)))))||null;

// Which team role IS the buyer, as the writer read it: only a role in team_roles whose name stands inside words
// the buyer really wrote. Absent, empty, partial or invented is "not read" (null).
const answerTexts=x=>typeof x==='string'?[x]:x&&typeof x==='object'?Object.values(x).flatMap(answerTexts):[];
export function buyerRole(d,answers,roles){
 const role=str(d?.buyer_role?.role).toLowerCase(),quote=flat(d?.buyer_role?.quote);
 const known=arr(roles).map(str).find(r=>r&&r.toLowerCase()===role);
 if(!known||!quote||!new RegExp(`(?<![\\w-])${esc(flat(known))}(?![\\w-])`,'i').test(quote))return null;
 return answerTexts(answers).some(t=>flat(t).includes(quote))?known:null;
}

// ---- the shared call's decisions ----
const num=v=>typeof v==='number'?v:typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v.trim())?Number(v):NaN;
const isNone=t=>/^(?:none|no ai tool|n\/a)$/i.test(str(t));
const consumer=t=>CONSUMER_PLANS.some(p=>new RegExp(`^${esc(p)}\\b`,'i').test(str(t)));
// The first refusal for the shared call's decisions, or null. ids: the Workflow inventory ids; roles: the
// Executive summary team_roles; answers and evidence (when supplied): a pool is the buyer's own words, a seat price its source's.
// The supplied evidence row that prices a tool: same product by name (one name holds the other's words) and a price line
// with a dollar figure. A row marked "to confirm" prices nothing.
const nameWords=t=>str(t).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().split(' ').filter(Boolean);
export function pricingRow(evidence,tool){
 const t=nameWords(tool);if(!t.length)return null;
 return arr(evidence).find(e=>{if(!e||e.status==='to_confirm'||!/^E\d+$/.test(str(e.id)))return false;
  const p=nameWords(e.product);if(!p.length)return false;
  const named=p.every(w=>t.includes(w))||t.every(w=>p.includes(w));
  return named&&arr(e.price_lines).some(l=>/(?:\$|\bUSD\s?)\d/.test(String(l)));})||null;
}
// Rounding (v8, free run 16 Dec 2026: the writer typed 1.26 for the buyer's 1.27): a writer's hours_now within 0.05 of the
// buyer's own hours for that workflow is the buyer's figure; hours_freed is held at or below it. A larger gap is left as written.
export function snapHours(d,planned=[]){
 if(!d||!Array.isArray(d.workflows))return d;
 const own=new Map(arr(planned).map(p=>[p?.workflow_id,num(p?.hours_week_now)]));
 const workflows=d.workflows.map(w=>{const b=own.get(w?.workflow_id),h=num(w?.hours_now);
  if(!(b>0)||!(h>0)||Math.abs(h-b)>=0.05||h===b)return w;
  const f=num(w.hours_freed);return {...w,hours_now:b,...(f>b&&f-b<0.05?{hours_freed:b}:{})};});
 // A writer that trimmed hours to fit the buyer's pool keeps its figures: the snap never pushes a lane past hours_pool.
 const lane=new Map(arr(planned).map(p=>[p?.workflow_id,p?.lane==='personal'?'personal':'business']));
 const over=['business','personal'].some(k=>{const pool=num(d.hours_pool?.[k]);return pool>0&&workflows.filter(w=>lane.get(w.workflow_id)===k).reduce((a,w)=>a+num(w.hours_now),0)>pool+0.011;});
 return over?d:{...d,workflows};
}
// Kinds of information a consumer (individual-terms) plan never receives, whatever the buyer picked: a family's children
// and a person's health (panel 16 Dec 2026: "Leaves if: family details are sent to a consumer chat").
export const CONSUMER_NEVER=Object.freeze(['Children’s details','Health details']);
const kindKey=t=>str(t).toLowerCase().replace(/[’`]/g,"'");
export function toolDataIssue(w,data){
 const tools=[w?.client_text_tool,...arr(w?.other_ai_tools)].map(str).filter(t=>t&&!isNone(t)),td=w?.tool_data;
 if(!Array.isArray(td)||td.some(x=>!x||typeof x!=='object'||!str(x.tool)||!Array.isArray(x.classes)||x.classes.some(c=>!str(c)||/<[^>]*>/.test(c))))return 'tool_data must list one record for each AI tool this workflow uses, each with tool and classes ([] when none)';
 const k=t=>str(t).toLowerCase();
 const gap=tools.find(t=>!td.some(x=>k(x.tool)===k(t)));if(gap)return `tool_data needs one record for ${gap}`;
 const extra=td.find(x=>!tools.some(t=>k(t)===k(x.tool)));if(extra)return `tool_data names ${str(extra.tool)}, which is not this workflow's client_text_tool or other_ai_tools`;
 if(!data)return null;
 const lists={never:arr(data.never),approved:arr(data.approved_tools_only),fine:arr(data.fine),open:arr(data.not_answered)},all=Object.values(lists).flat();
 const inList=(c,l)=>l.some(x=>kindKey(x)===kindKey(c));
 for(const x of td){const cons=consumer(x.tool);
  for(const c of x.classes){
   if(all.length&&!inList(c,all))return `tool_data ${str(x.tool)} lists "${str(c)}", which is not a kind of information in decided_facts.data_rules: copy one exactly`;
   if(inList(c,lists.never))return `tool_data ${str(x.tool)} lists ${str(c)}, which the buyer's data rules never allow in an AI tool`;
   if(cons&&(inList(c,lists.approved)||inList(c,lists.open)))return `tool_data ${str(x.tool)} is a consumer plan and lists ${str(c)}, which the buyer allows only in approved tools under confidentiality terms`;
   if(cons&&inList(c,CONSUMER_NEVER))return `tool_data ${str(x.tool)} is a consumer plan and lists ${str(c)}: a consumer plan never receives children's or health details`;}}
 const client=isNone(w.client_text_tool)?null:str(w.client_text_tool),cust=[...lists.approved,...lists.fine].find(l=>/customer/i.test(l));
 if(client&&cust&&!td.find(x=>k(x.tool)===k(client)).classes.some(c=>kindKey(c)===kindKey(cust)))return `tool_data ${client} receives client or customer text, so its classes list ${cust}`;
 return null;
}
// flags (the call is out of tries, her ruling: a plan is never held by a slip its repairs did not clear): a miss on a part
// that prints as an optional line is settled here by code, with no model call (the line is left out, or given to the
// buyer), and returned for the founder's flag. Without flags every rule refuses, so each rewrite is told what to fix.
// Never settled: the workflow records, hours now, tools and seats, what may be pasted into an AI, redaction and folder
// access, and the venture sign-off rules.
export function decisionsIssue(d,ids,{flags=null,roles=null,data=null,planned=[],answers=null,evidence=null,token_prices=[],holidays=[],busy=null,today=null}={}){
 if(!d||typeof d!=='object'||!Array.isArray(d.workflows)||!Array.isArray(d.seats))return 'decisions needs workflows and seats';
 if(d.workflows.map(w=>w?.workflow_id).join(',')!==ids.join(','))return `decisions.workflows needs one record for each of ${ids.join(', ')} in order`;
 // The shared facts every section is written from. Missing ones are refused here, once, instead of being made up by each
 // later call (free runs of 14 Dec 2026: approvers, cut-offs, field lists and folder access differed between sections).
 const said=x=>str(x).length>0&&!/<[^>]*>/.test(x),names=arr(roles).map(str).filter(Boolean).sort((a,b)=>b.length-a.length);
 const slip=(bad,message,settle)=>{if(!bad)return null;if(!flags)return message;settle();flags.push(message);return null;};
 let miss;
 // Role names only, longest first (a role may itself hold "and"); what is left between them is a joining word.
 const approverOk=x=>{if(!said(x))return false;if(!roles||/^you$/i.test(str(x))||!namedApprover(x))return true;
  const rest=names.reduce((s,n)=>s.replace(new RegExp(`(?<![\\w-])${esc(n)}(?![\\w-])`,'gi'),'#'),str(x));return rest.includes('#')&&/^(?:#|[\s,]|\b(?:the|and|or|both|either)\b)+$/i.test(rest);};
 if((miss=slip(!approverOk(d.c5_approver),'decisions c5_approver must be one or more names from Executive summary team_roles, joined with and or or, or not named when the intake does not say',()=>{d.c5_approver='You';})))return miss;
 // Who approves each kind of item, from the buyer's own split (free run of 18 Dec 2026, see card-parts approvalGroups).
 const labels=arr(answers?decidedInput(answers).approvals:[]);
 if(labels.length){const g=arr(d.c5_approvals),used=g.flatMap(x=>arr(x?.touches).map(str)),buyerApproves=()=>{d.c5_approvals=[{who:'You',touches:labels}];};
  if((miss=slip(!g.length||g.some(x=>!approverOk(x?.who)||!arr(x?.touches).length),'decisions c5_approvals must group every label of decided_facts.approvals by who approves it, each who one or more names from Executive summary team_roles, or not named',buyerApproves)))return miss;
  const now=flags?arr(d.c5_approvals).flatMap(x=>arr(x?.touches).map(str)):used,missing=labels.filter(l=>now.filter(u=>u===l).length!==1),extra=now.filter(u=>!labels.includes(u));
  if((miss=slip(missing.length||extra.length,`decisions c5_approvals must list each of these labels exactly once, copied exactly: ${labels.join('; ')}`,buyerApproves)))return miss;}
 // Multi-venture: who signs off is the buyer's own answer per venture (intake mv3), checked here before any card or
 // growth move prints it (free run of 15 Dec 2026: "Founder and COO approves" printed for moves the buyer had reserved to
 // the COO for investor items only, or to themself alone). The plan-wide approver is the buyer, and a workflow's approver
 // is someone its own venture's answer (or the workflow's own checker answer) names, or the buyer.
 const multi=answers&&typeOf(v2Of(answers))==='multi_venture'&&arr(v2Of(answers).mv3).some(r=>str(r?.signoff));
 const rolesIn=x=>names.filter(n=>new RegExp(`(?<![\\w-])${esc(n)}(?![\\w-])`,'i').test(str(x)));
 // The writer's quoted reading of who the buyer is comes first; the role words still admit the usual titles.
 const buyer=buyerRole(d,answers,roles);
 if(multi&&roles&&!buyer)console.warn('decided facts: no quoted reading of the buyer\'s own role, the role words decide');
 const self=n=>(buyer&&str(n).toLowerCase()===buyer.toLowerCase())||/\b(?:founder|owner|ceo|me|myself|you|principal)\b/i.test(n);
 if(multi&&roles&&!/^you$/i.test(str(d.c5_approver))&&rolesIn(d.c5_approver).some(n=>!self(n)))return 'decisions c5_approver must be You (the buyer) for a multi-venture plan: each venture\'s own sign-off answer names anyone else, and only for what it names';
 if((miss=slip(d.plan_messages!==undefined&&(!Array.isArray(d.plan_messages)||d.plan_messages.length>3||d.plan_messages.some(m=>!m||!said(m.name)||!said(m.to))),'decisions plan_messages must list at most 3 messages, each with a name and who receives it, or []',()=>{d.plan_messages=arr(d.plan_messages).filter(m=>m&&said(m.name)&&said(m.to)).slice(0,3);})))return miss;
 for(const k of ['redaction_rule','folder_access_rule'])if(!said(d[k]))return `decisions ${k} must be one concrete rule in plain words, or none`;
 // One rule for whatever several sections rely on (free runs of 15 Dec 2026: the owner's Martin Luther King Jr. Day week
 // handled three ways, the multi-venture pass bar "all 5 exact" in one section and "at least 4 of 5" in another, the solo
 // plan's Workspace tier bought in one section and not in another). Decided here once; every section states it as written.
 const goodRules=()=>arr(d.plan_rules).filter(r=>r&&typeof r==='object'&&said(r.topic)&&said(r.rule));
 if((miss=slip(!Array.isArray(d.plan_rules)||!d.plan_rules.length||goodRules().length!==d.plan_rules.length,'decisions plan_rules must list each rule more than one section relies on, each a topic and one plain-words rule',()=>{d.plan_rules=goodRules();})))return miss;
 {const seen=new Set();for(const r of [...d.plan_rules]){const t=str(r.topic).toLowerCase();if((miss=slip(seen.has(t),`decisions plan_rules has two rules for ${str(r.topic)}: decide it once`,()=>{d.plan_rules=d.plan_rules.filter(x=>x!==r);})))return miss;seen.add(t);}}
 // Holidays by id (v8, 16 Dec 2026): code names each holiday and writes its sentence; the model decides only what moves and what still runs.
 {const want=new Map(arr(holidays).map(h=>[h.id,h])),got=new Set();
  if((miss=slip(d.holidays!=null&&!Array.isArray(d.holidays),'decisions holidays must be a list',()=>{d.holidays=[];})))return miss;
  for(const x of [...arr(d.holidays)]){const id=str(x?.id),out=()=>{d.holidays=d.holidays.filter(y=>y!==x);};
   if((miss=slip(!want.has(id),`decisions holidays names ${id||'no id'}: only the ids the CALENDAR lists inside the plan (${[...want.keys()].join(', ')||'none'})`,out)))return miss;
   if((miss=slip(got.has(id),`decisions holidays has two entries for ${id}: decide it once`,out)))return miss;
   if((miss=slip(want.has(id)&&!got.has(id)&&(!said(x?.moves)||!said(x?.live)),`decisions holidays ${id} must say what moves and what still runs, each in plain words`,out)))return miss;
   got.add(id);}
  for(const [id,h] of want)if((miss=slip(!got.has(id),`decisions holidays needs ${id} (${h.name}, ${h.date}, week ${h.week}): what moves and what still runs`,()=>{})))return miss;}
 // Busy seasons (v8 P2b, frozen v7 §C3 and PD78): each busy period from the buyer's c16_off answer is one
 // record quoted from its source, with real dates; code turns the dates into plan weeks and keeps every held go-live out.
 {const src=[str(busy?.intake)].filter(Boolean),flatq=t=>str(t).replace(/\s+/g,' ').trim().toLowerCase();
  if((miss=slip(d.blackouts!=null&&!Array.isArray(d.blackouts),'decisions blackouts must be a list',()=>{d.blackouts=[];})))return miss;
  if((miss=slip(src.length&&!Array.isArray(d.blackouts),'decisions blackouts must be a list: one record for each busy period in decided_facts.busy that touches the plan\'s 13 weeks, or [] when none does',()=>{d.blackouts=[];})))return miss;
  const iso=v=>/^\d{4}-\d{2}-\d{2}$/.test(str(v))&&Number.isFinite(Date.parse(v+'T00:00:00Z'));
  const periodIssue=b=>{const n=str(b?.name)||'a busy period';
   if(!said(b?.name)||!said(b?.why??b?.moves))return `decisions blackouts ${n} needs a name and why: what the period does to the team, each in plain words`;
   if(!said(b?.quote)||!src.some(x=>flatq(x).includes(flatq(b.quote))))return `decisions blackouts ${n} quote must be words copied from decided_facts.busy (the buyer's off-limits answer)`;
   if(!iso(b.from)||!iso(b.to)||b.to<b.from)return `decisions blackouts ${n} needs from and to as real dates YYYY-MM-DD, from on or before to`;
   if(!Array.isArray(b.holds))return `decisions blackouts ${n} holds must be a list of workflow ids ([] when none goes live outside it)`;
   for(const id of b.holds)if(!ids.includes(id))return `decisions blackouts ${n} holds ${str(id)||'no id'}: only the plan's workflow ids (${ids.join(', ')})`;
   if(b.waits!=null&&!Array.isArray(b.waits))return `decisions blackouts ${n} waits must be a list of workflow ids ([] when the team can start everything on schedule)`;
   for(const id of arr(b.waits))if(!ids.includes(id))return `decisions blackouts ${n} waits ${str(id)||'no id'}: only the plan's workflow ids (${ids.join(', ')})`;
   return null;};
  for(const b of [...arr(d.blackouts)]){const bad=periodIssue(b);if((miss=slip(bad,bad,()=>{d.blackouts=d.blackouts.filter(x=>x!==b);})))return miss;}
  // A held or waiting go-live goes in the first clear week. A period that leaves no clear week before week 14 cannot keep
  // it out: the writer takes it out of holds or waits (it then goes live inside, and the sentence says so), never a hold
  // the writer cannot clear.
  for(const b of today?planBlackouts(today,d):[])for(const [list,why] of [[b.holds,'holds'],[b.waits,'waits for']])for(const id of list){const w=d.workflows.find(x=>x?.workflow_id===id),k=num(w?.go_live_week);
   if(k>=b.from_week&&k<=b.to_week){const after=b.to_week<13,before=b.from_week>2,row=arr(d.blackouts).find(x=>str(x?.name)===str(b.name)),drop=()=>{if(row)row[why==='holds'?'holds':'waits']=arr(row[why==='holds'?'holds':'waits']).filter(x=>x!==id);};
    const inside=`decisions workflows ${id} go_live_week ${k} falls inside ${b.name} (weeks ${b.from_week}–${b.to_week}), which ${why} it: ${after?`go live in week ${b.to_week+1}, the first clear week`:before?`go live before week ${b.from_week}`:`no clear week is left in the plan, so take ${id} out of ${why==='holds'?'holds':'waits'}`}`;if((miss=slip(true,inside,drop)))return miss;}}}
 for(const w of d.workflows){const id=w.workflow_id;
  // Code shares the setup total it computes across the workflows (decided-fills shareSetup), so a typed one never holds.
  if((miss=slip(!(num(w.setup_hours)>0),`decisions ${id} setup_hours must be one number of hours above 0, never a range`,()=>{w.setup_hours=1;})))return miss;
  if((miss=slip(!Number.isInteger(num(w.go_live_week))||num(w.go_live_week)<1||num(w.go_live_week)>5,`decisions ${id} go_live_week must be a week from 1 to 5`,()=>{w.go_live_week=Math.min(5,Math.max(1,Math.round(num(w.go_live_week))||1));})))return miss;
  const gw=num(w.go_live_week),file=arr(w.canonical_files).map(str).find(Boolean);
  // One baseline: the week and the way the before-number is taken (trial of 14 Dec 2026: week 1 said the baselines were
  // logged on 27 December, every other section said 20 December, and two sections logged them differently).
  const bw=num(w.baseline_week);
  if((miss=slip(!Number.isInteger(bw)||bw<1||bw>gw,`decisions ${id} baseline_week must be a week from 1 to go_live_week (${gw}): the before-number is taken before the change`,()=>{w.baseline_week=1;})))return miss;
  if((miss=slip(!said(w.baseline_how),`decisions ${id} baseline_how must say in one sentence what is counted or timed, by whom, and where it is logged`,()=>{w.baseline_how=`You time one run before the change and write it in ${file||'your tracker'}.`;})))return miss;
  if((miss=slip(!str(w.owner)||roles&&!roles.some(x=>x.toLowerCase()===str(w.owner).toLowerCase()),`decisions ${id} owner must be exactly one name from Executive summary team_roles`,()=>{w.owner=buyer||str(arr(roles)[0])||'You';})))return miss;
  if((miss=slip(!approverOk(w.approver),`decisions ${id} approver must be one or more names from Executive summary team_roles, joined with and or or, or not named when the intake does not say`,()=>{w.approver='You';})))return miss;
  if(multi&&roles){const row=arr(planned).find(x=>x?.workflow_id===id),said_=[...ventureSignoffs(answers,row?.venture||'').map(o=>o.signoff),str(row?.checker)].join(' ');
   const other=rolesIn(w.approver).filter(n=>!self(n)&&!rolesIn(said_).includes(n));
   if(other.length)return `decisions ${id} approver names ${other.join(' and ')}, whom the buyer's sign-off answer for ${str(row?.venture)||'this venture'} does not name: use who that answer names for this kind of item, or You`;}
  if((miss=slip(!said(w.cutoff),`decisions ${id} cutoff must be one exact schedule or deadline, or on demand`,()=>{w.cutoff='on demand';})))return miss;
  for(const k of ['canonical_fields','canonical_files'])if(!Array.isArray(w[k])||!w[k].length||w[k].some(x=>!said(x)))return `decisions ${id} ${k} must list at least one exact name`;
  {const msg=`decisions ${id} hours_now and hours_freed must be numbers above 0 with hours_freed at most hours_now`;
   if(!(num(w.hours_now)>0)||!(num(w.hours_freed)>0))return msg;
   // Never more time freed than the work takes: the lower figure is the only one code can stand behind.
   if((miss=slip(num(w.hours_freed)>num(w.hours_now),msg,()=>{w.hours_freed=w.hours_now;})))return miss;}
  if(!str(w.client_text_tool))return `decisions ${id} client_text_tool must name one tool or none`;
  if(!Array.isArray(w.other_ai_tools)||w.other_ai_tools.some(t=>!str(t)))return `decisions ${id} other_ai_tools must be a list of tool names`;
  if(tokenPriceFor(w,token_prices)&&![w.run_tokens?.input,w.run_tokens?.output].every(n=>Number.isInteger(n)&&n>0))return `decisions ${id} run_tokens needs input and output, each a whole number of tokens above 0: ${id} runs on a tool billed per token`;
  if((miss=slip(!str(w.output_unit),`decisions ${id} output_unit must be one short phrase`,()=>{w.output_unit='item';})))return miss;
  // v8 P1 (panel 16 Dec 2026): each workflow's aim is decided once; code prints it as the one Aim sentence.
  {const a=w.aim,k=a?.read_week,leave=()=>{w.aim=null;};
   const bad=!str(a?.metric)||!str(a?.where)?`decisions ${id} aim needs metric and where`
    :!arr(w.canonical_files).some(f=>str(f)&&str(a.where).toLowerCase().includes(str(f).toLowerCase()))?`decisions ${id} aim where must name one of its canonical_files: ${arr(w.canonical_files).join(', ')}`
    :!Number.isInteger(k)||k<=num(w.go_live_week)||k>13?`decisions ${id} aim read_week must be a whole week after go_live_week (${num(w.go_live_week)}) and at most 13`:null;
   if((miss=slip(bad,bad,leave)))return miss;}
  // Templates pointed to and never written (free runs of 15 Dec 2026: an HVAC step said "send the Invoice Chase email" and
  // no page held it). Each one is named here once, with its workflow, and code finds its text in that workflow.
  {const good=()=>arr(w.messages).filter(m=>m&&said(m.name)&&said(m.to)),keep=list=>()=>{w.messages=list();};
   if((miss=slip(!Array.isArray(w.messages)||good().length!==w.messages.length,`decisions ${id} messages must list each message or template this workflow sends or saves, each a name and who receives it ([] when none)`,keep(good))))return miss;
   const once=()=>w.messages.filter((m,i)=>w.messages.findIndex(x=>str(x.name).toLowerCase()===str(m.name).toLowerCase())===i);
   if((miss=slip(once().length!==w.messages.length,`decisions ${id} messages names one text twice`,keep(once))))return miss;
   const bad=w.messages.find(m=>!MESSAGE_KINDS.includes(str(m.kind))),known=()=>w.messages.filter(m=>MESSAGE_KINDS.includes(str(m.kind)));
   if((miss=slip(bad,bad&&`decisions ${id} messages "${str(bad.name)}" kind must be one of ${MESSAGE_KINDS.join(', ')}`,keep(known))))return miss;}
  // A missing access step (free runs of 15 Dec 2026: the office manager ran the inbox triage in a tool only the owner had
  // an account in, and no step gave them access). Each person who uses someone else's tool is named here with the role.
  {const good=()=>arr(w.access).filter(a=>a&&['person','tool','role','given_by'].every(k=>said(a[k])));
   if((miss=slip(!Array.isArray(w.access)||good().length!==w.access.length,`decisions ${id} access must list each person other than the account holder who uses a tool in this workflow, each with person, tool, role and given_by ([] when none)`,()=>{w.access=good();})))return miss;}
  // v8 D-N1 (panel 16 Dec 2026, writer rule R1): a sheet's edge rows are decided once (blank date, blank count, recurring,
  // closed, empty rows) and code prints them in that workflow's build steps, so no formula is written against other rules.
  if(w.sheet!==null){const sh=w.sheet,record=sh&&typeof sh==='object'&&!Array.isArray(sh),gap=record?SHEET_RULES.find(k=>!said(sh[k])):null;
   const bad=!record?`decisions ${id} sheet must be null when this workflow keeps no rows in a spreadsheet, tracker or table, or one record of its sheet rules`
    :!arr(w.canonical_files).some(f=>str(f).toLowerCase()===str(sh.file).toLowerCase())?`decisions ${id} sheet file must be one of its canonical_files: ${arr(w.canonical_files).join(', ')}`
    :gap?`decisions ${id} sheet ${gap} must say in plain words ${SHEET_ASKS[gap]}`:null;
   if((miss=slip(bad,bad,()=>{w.sheet=null;})))return miss;}
  const rowsGap=rowsIssue(w,id,d.workflows,data);if(rowsGap)return rowsGap;
  if(data?.customer_text==='never'&&!isNone(w.client_text_tool))return `decisions ${id} client_text_tool must be none: the buyer's data rules allow no customer text in any AI tool`;
  if(data?.customer_text==='approved'&&consumer(w.client_text_tool))return `decisions ${id} client_text_tool must be a tool under commercial confidentiality terms, never a consumer plan: the buyer allows customer records only in approved tools`;
  // v8 D-N5 (panel 16 Dec 2026, R5: financial statements sent to a tool the buyer never approved; a child's and a medical
  // detail in a consumer-chat example): which kinds of information each AI tool receives is decided once, here, against
  // the buyer's own data rules, and code prints it in the tool lines.
  {const issue=toolDataIssue(w,data);if(issue)return `decisions ${id} ${issue}`;}
 }
 for(const s of d.seats)if(!str(s?.tool)||!Number.isInteger(num(s?.count))||num(s.count)<0)return 'decisions seats need a tool and a whole-number count';
 // Every AI tool a workflow uses is one of the plan's seats, by the same name: code prices and bans by that name (free run
 // of 14 Dec 2026: the workflows said Notion AI, the seat said Notion Business, no cost record carried it and the order was
 // refused). A tool billed per token has no seat.
 const named=d.seats.map(s=>str(s.tool).toLowerCase());
 for(const w of d.workflows)for(const t of [w.client_text_tool,...w.other_ai_tools].filter(t=>!isNone(t)))
  if(!named.includes(str(t).toLowerCase())&&!tokenPriceFor({client_text_tool:t},token_prices))return `decisions ${w.workflow_id} names an AI tool with no seats row of that name: give each AI tool one seats row and use its exact tool name in client_text_tool and other_ai_tools`;
 // A tool the plan buys is carried by a workflow's Cost assumptions, or its cost is lost and Costs and capacity shows no new
 // spend (free run of 15 Dec 2026: Coupler.io, the one new purchase, was used by W1 but in no AI tool list, so W1 read
 // "None" and the plan showed USD 0 new spend).
 const wids=new Set(d.workflows.map(w=>str(w.workflow_id)));
 for(const s of d.seats)if(s.already_paid!==true&&num(s.count)>0&&!arr(s.workflows).some(id=>wids.has(str(id)))&&!d.workflows.some(w=>[w.client_text_tool,...arr(w.other_ai_tools)].some(t=>str(t).toLowerCase()===str(s.tool).toLowerCase())))
  return `decisions seats ${str(s.tool)} is a new purchase no workflow uses: list in its workflows the workflow_id of each workflow that needs it`;
 // "Already paid for" is printed as fact only when the intake shows those seats; otherwise the plan says to check the bill.
 // Never a retry: the seat stays as written, marked.
 if(answers)for(const s of d.seats)if(s.already_paid===true&&num(s.count)>0&&!seatsShown(s,answers))s.paid_check=true;
 // Several priced tools on one workflow are normal (her ruling 19 Dec 2026: "priced tools should not stop a blue print and
 // it should not be an issue"): the second rides as a cited "Plus USD" tail on the record (decided-fills seatCarriers),
 // never a refusal here.
 for(const s of d.seats)if(s.already_paid!==true&&str(s.evidence_id)&&evidence){const e=evidence.find(x=>x?.id===str(s.evidence_id));
  if(!e||!arr(e.price_lines).some(l=>[...String(l).matchAll(/\d+(?:\.\d+)?/g)].some(m=>Number(m[0])===num(s.unit_usd_month))))return `decisions seats evidence_id must be a supplied evidence row whose price lines hold unit_usd_month`;}
 // Class F: a new tool that a supplied evidence row prices is priced from that row, never left "priced on request".
 for(const s of d.seats)if(s.already_paid!==true&&num(s.count)>0&&!str(s.evidence_id)){const e=pricingRow(evidence,s.tool);
  if(e)return `decisions seats ${str(s.tool)} is priced in ${e.id} (${str(e.product)}): give that evidence_id and the unit_usd_month from its price line that fits the plan, never priced on request`;}
 // v8 T3 (16 Dec 2026: sections disagreed on what the plan does if a quote or a tier is not what it assumed): every new seat
 // priced on request carries one decided what-if rule, its topic naming that tool, before any section is written.
 for(const s of d.seats)if(s.already_paid!==true&&num(s.count)>0&&!str(s.evidence_id)&&!(num(s.unit_usd_month)>0)&&!d.plan_rules.some(r=>str(r.topic).toLowerCase().includes(str(s.tool).toLowerCase())))
  return `decisions plan_rules needs a what-if rule whose topic names ${str(s.tool)}: it is priced on request, so decide once what the plan does if the quote is above what is left`;
 // One hours arithmetic per lane: the workflows' shares fit the pool, and the pool is a figure the buyer wrote.
 const p=d.hours_pool;if(!p||typeof p!=='object')return 'decisions needs hours_pool';
 const lane=new Map(arr(planned).map(x=>[x.workflow_id,x.lane==='personal']));
 for(const [key,personal] of [['business',false],['personal',true]]){if(p[key]==null)continue;
  const pool=num(p[key]),sum=d.workflows.filter(w=>(lane.get(w.workflow_id)||false)===personal).reduce((a,w)=>a+num(w.hours_now),0);
  if(!(pool>0))return `decisions hours_pool ${key} must be one number above 0 or null`;
  if(sum>pool+0.011)return `decisions hours_now of the ${key} workflows add up to ${+sum.toFixed(2)}, more than the ${pool} hours a week in hours_pool`;}
 if(answers&&(p.business!=null||p.personal!=null)){const said=JSON.stringify(answers).replace(/\\"/g,'"').replace(/\s+/g,' '),q=str(p.fact_quote).replace(/\s+/g,' ');
  if(!q||!said.includes(q))return 'decisions hours_pool fact_quote must be the exact words of one intake answer';
  if(![...q.matchAll(/\d+(?:\.\d+)?/g)].some(m=>[num(p.business),num(p.personal)].includes(Number(m[0]))))return 'decisions hours_pool must be a figure its fact_quote states, or null';}
 return null;
}

// ---- every message is written in its own workflow (class D) ----
// The five edge rows every sheet's formulas must handle (v8 D-N1; R1 of the 15 Dec 2026 writer rules), and what each says.
export const SHEET_RULES=Object.freeze(['no_date','no_count','recurring','closed','empty_rows']);
const SHEET_ASKS=Object.freeze({no_date:'what a row with a blank date shows (shown and flagged, never hidden)',no_count:'what a blank count or amount reads as in every total',recurring:'how a recurring item stays on the list after it is done',closed:'how a delivered, paid or closed row leaves the chase list',empty_rows:'how empty or filled-down rows are left out of every formula and count'});
export const MESSAGE_KINDS=Object.freeze(['marketing','client','staff','vendor']);
export const textMarker=name=>`Ready-to-send text "${str(name)}"`;
// The merged document's records that belong to one workflow, as strings.
const deepText=v=>typeof v==='string'?v:Array.isArray(v)?v.map(deepText).join('\n'):v&&typeof v==='object'?Object.values(v).map(deepText).join('\n'):'';
const records=(sections,keep)=>Object.entries(sections||{}).flatMap(([section,rows])=>arr(rows).filter(r=>r&&typeof r==='object'&&keep(str(r.workflow_id))).map(r=>({section,text:deepText(r).replace(/[\u201c\u201d]/g,'"')})));
export function messageFindings(sections={},decisions=null){
 const out=[];
 // A plan-level message (no one workflow's): its home is a For your situation record (free run of 18 Dec 2026).
 for(const m of arr(decisions?.plan_messages)){const mark=textMarker(m?.name),has=t=>str(t).replace(/[\u201c\u201d]/g,'"').includes(mark);
  if(!str(m?.name)||arr(sections?.['For your situation']).some(r=>r&&(has(r.body)||has(r.title))))continue;
  out.push({section:'For your situation',issue:`The plan tells the buyer to send "${str(m.name)}" (to ${str(m.to)}) and no record prints its text: add a ready_text record titled ${str(m.name)} whose body opens with ${mark} and gives the full text to send.`});}
 for(const w of arr(decisions?.workflows))for(const m of arr(w?.messages)){
  const id=str(w.workflow_id),mark=textMarker(m.name),has=t=>str(t).replace(/[\u201c\u201d]/g,'"').includes(mark);
  // Its home is the workflow's Build specifications messages field; a workflow's Finished work may hold it as the finished text itself.
  if(arr(sections?.['Build specifications']).some(r=>r&&str(r.workflow_id)===id&&has(r.messages))||arr(sections?.['Finished work']).some(r=>r&&str(r.workflow_id)===id&&Object.values(r).some(has)))continue;
  const elsewhere=records(sections,x=>x!==id).filter(r=>r.text.includes(mark)).map(r=>r.section);
  const where='Build specifications';
  out.push({section:where,issue:`${id} uses "${str(m.name)}" (to ${str(m.to)}) and no ${id} record prints its text${elsewhere.length?` (it is printed only in another workflow, in ${[...new Set(elsewhere)].join(', ')})`:''}: print it in full in the ${id} Build specifications messages field, opening with ${mark}${['client','marketing','vendor'].includes(str(m.kind))?', sent only after the Approver\'s yes:':', then who sends it and when:'}`});
 }
 return out;
}

// ---- every section against the decisions ----
const SKIP=new Set(['workflow_id','fact_key','fact_quote','kind','window','week','move_id','expert_kind','intake_workflow']);
const strings=sections=>{const out=[];for(const [section,rows] of Object.entries(sections||{}))for(const r of arr(rows))if(r&&typeof r==='object')for(const [k,v] of Object.entries(r))if(typeof v==='string'&&!SKIP.has(k))out.push({section,id:str(r.workflow_id),field:k,text:v});return out;};
const NUMBER='(\\d+(?:\\.\\d+)?)';
// Where a data path is described: these sections name which tool receives what.
const PATH_FIELDS=Object.freeze({'Security and permissions':['tool_data_rules','data_classification','permission'],'Architecture':['components','data_flow','access_boundary'],'AI workforce blueprint':['ai_work','permissions']});
// Sections where an excluded venture may be named as excluded (the reasons, never a plan).
const EXCLUDED_OK=new Set(['What we would skip','Executive summary','Workflows we ranked but did not plan in detail']);
// Plan rules checked by code, not judged (class A, structural; trial of 15 Dec 2026: MLK Day handled three ways for the HVAC
// owner, two pass bars for the multi-venture buyer, a tier bought and not bought for the solo buyer).
// 1. A holiday: only code's sentence for it (decisions.holidays, plan-facts holidaySentence) names it; any other words that name it are a finding.
// 2. A pass or acceptance bar: every "N of M" a passage states as a pass bar is a ratio the record's bar states.
// 3. A tier: no passage outside Technology alternatives names another tier of the evidence row a bought seat is priced in.
const flat=t=>str(t).toLowerCase().replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\s+/g,' ').replace(/[.\s]+$/,'').trim();
const RATIO=/\b(?:(all|every one of(?: the)?)\s+)?(\d{1,3})\s*(?:of|out of|\/)\s*(?:the\s+)?(\d{1,3})\b|\ball\s+(\d{1,3})\b/gi;
// Each ratio with the thing it counts (the next two words, plural folded): "all 5 of 5 test rows" counts test and row.
const STOP=new Set(['the','a','an','of','are','is','must','should','match','matches','pass','passes','in','on','by','and','or','to','be','that','which']);
const counted=t=>new Set(flat(t).split(/[^a-z]+/).filter(w=>w&&!STOP.has(w)).slice(0,2).map(w=>w.replace(/(?:ies)$/,'y').replace(/s$/,'')));
const ratios=t=>[...str(t).matchAll(RATIO)].map(m=>[...(m[4]?[Number(m[4]),Number(m[4])]:[Number(m[2]),Number(m[3])]),counted(str(t).slice(m.index+m[0].length))]);
const same=(x,y)=>[...x].some(w=>y.has(w));
// Price line labels that name a billing term, not a tier: never a second tier to flag.
const BILLING=/^(?:(?:billed\s+)?(?:monthly|annual(?:ly)?|yearly|month[- ]to[- ]month)(?:\s+(?:billing|plan|price|pricing|rate))?|per (?:user|seat|month|year)|price|pricing|cost|list price|setup(?: fee)?|one[- ]time(?: fee)?|discount|promo(?:tion)?|trial|free trial)$/i;
// A billing qualifier on a tier label ("... seat on the annual plan", "(billed monthly)"): the same tier, billed another way.
const unbilled=l=>str(l).replace(/\s+/g,' ').trim().replace(/\s*[,(]?\s*(?:(?:on|with|under)\s+)?(?:the\s+|an?\s+)?(?:annual(?:ly)?|yearly|monthly|month[- ]to[- ]month)\s+(?:plan|billing|commitment|contract|term|subscription)\)?$|\s*[,(]?\s*(?:billed|paid|charged)\s+(?:annually|yearly|monthly|per (?:year|month))\)?$/i,'').trim();
const BAR=/\b(?:pass(?:es|ed|ing)?|pass bar|passing|accept(?:ed|ance)?|go-?live bar|sign-?off bar)\b/i;
// Which rules set the pass bar: the writer's own kind, with words quoted from that rule; anything less is not a
// reading, and the rule's words decide.
const ruleKind=r=>{const quote=flat(r.kind_quote);return ['pass_bar','other'].includes(r.kind)&&quote&&flat(r.rule).includes(quote)?r.kind:null;};
// Code's holiday sentences (decided-fills prints them) are code's words: checks on the writer's own words read the text without them.
const withoutCode=(text,hs)=>hs.reduce((t,h)=>t.split(h.sentence).join(' '),text);
// note:true is a small difference (her ruling 28 Dec 2026: "we cant be petty if the ai diverges a little we have to flag
// for founder and move on"): the founder reads it and the draft ships. red:true is her red list (exposed data, a risky
// legal claim, the wrong venture, money wrong): still open after the tries, it holds for her own override, checker pass
// or not. Neither mark: it is rewritten within the tries and, still open with a passing check, ships as a flag.
export function planRuleFindings(sections={},decisions=null,evidence=[],today=null){
 const out=[],add=(section,issue,note=false,red=false)=>{if(!out.some(x=>x.section===section&&x.issue===issue))out.push({section,issue,...(note?{note}:{}),...(red?{red}:{})});};
 const rules=arr(decisions?.plan_rules).filter(r=>r&&typeof r==='object'&&str(r.rule)),all=strings(sections);
 // Code's own sentences are taken out first; what is left may not name a holiday the plan holds (one matcher per holiday, plan-facts HOLIDAYS).
 const hs=today?decidedHolidays(today,decisions):[],held=today?planHolidays(today):[];
 for(const s of all){const t=withoutCode(s.text,hs);
  for(const h of held){if(!HOLIDAYS.find(x=>x.id===h.id).re.test(t))continue;const own=hs.find(x=>x.id===h.id);
   add(s.section,`${s.id?s.id+' ':''}${s.field} names ${h.name} in its own words: code prints the one sentence for it in its week row and its 30/60/90 row`+(own?`, word for word ("${own.sentence}")`:'')+`; leave ${h.name} out here.`,true);}}
 const unread=rules.filter(r=>!ruleKind(r)).length;
 if(unread)console.warn(`decided facts: ${unread} plan rules with no quoted kind, their words decide the pass bar`);
 const bars=rules.filter(r=>{const kind=ruleKind(r);return kind?kind==='pass_bar':BAR.test(str(r.topic)+' '+str(r.rule));}),allowed=bars.flatMap(r=>ratios(r.rule));
 if(allowed.length)for(const s of all)for(const sentence of s.text.split(/(?<=[.!?;])\s+|\n+/)){if(!BAR.test(sentence))continue;
  for(const [a,b,what] of ratios(sentence))if(allowed.some(([,y,w])=>y===b&&same(what,w))&&!allowed.some(([x,y,w])=>x===a&&y===b&&same(what,w)))add(s.section,`${s.id?s.id+' ':''}${s.field} states a pass bar of ${a} of ${b}, but the plan rule is "${str(bars.find(r=>ratios(r.rule).some(([,y])=>y===b)).rule)}": use that rule's words.`,true);}
 for(const seat of arr(decisions?.seats)){if(seat?.already_paid===true||!str(seat?.evidence_id)||!(num(seat?.unit_usd_month)>0))continue;
  const e=arr(evidence).find(x=>x?.id===str(seat.evidence_id));if(!e)continue;
  const label=l=>(/^([^:]{3,60}):/.exec(str(l))||[])[1]?.trim()||'',lines=arr(e.price_lines).map(String);
  const chosen=lines.find(l=>[...l.matchAll(/\d+(?:\.\d+)?/g)].some(m=>Number(m[0])===num(seat.unit_usd_month))),mine=label(chosen);if(!mine||BILLING.test(mine))continue;
  const mineU=flat(unbilled(mine));for(const other of new Set(lines.map(label).filter(x=>x&&!BILLING.test(x)).map(unbilled).filter(x=>x&&flat(x)!==mineU&&!mineU.includes(flat(x))))){const re=new RegExp(`(?<![\\w-])${esc(other)}(?![\\w-])`,'i');
   for(const s of all)if(s.section!=='Technology alternatives'&&re.test(s.text))add(s.section,`${s.id?s.id+' ':''}${s.field} names ${other}, but the plan buys ${mine} (decisions seats, ${str(e.id)}): name the tier the plan buys, or move ${other} to Technology alternatives.`,false,true);}}
 return out;
}
// v8 D-N2 (panel 16 Dec 2026): a rule, file or tab is called by the one name decisions gives it. Code finds the names it
// can read by their form: a rule's field name used as its name, and a Title Case log, tracker, tab or register that
// decisions never defined ("Week Plan Log" beside Time Log). Letter case alone ("time log") is not a second name. Whether other words restate a named rule is meaning: the review judges it (DECIDED_CHECK).
const NAMED_FILE=/\b(?!(?:The|A|An|Each|Every|This|That|These|Your|Our|My|One|Its|Their|Open|Update|Add|Use|Check|See|In|On|From|To|Log)\b)((?:[A-Z][\w&'’-]*\s+){1,3}(?:Log|Tracker|Tab|Register))\b/g;
export function nameFindings(all,decisions){
 const out=[],add=(s,issue,note=false)=>out.push({section:s.section,issue:`${s.id?s.id+' ':''}${s.field} ${issue}`,...(note?{note}:{})});
 const ws=arr(decisions?.workflows),names=[...new Set(ws.flatMap(w=>[...arr(w?.canonical_files),w?.sheet?.file,...arr(w?.messages).map(m=>m?.name)]).map(str).filter(Boolean))];
 const low=names.map(n=>n.toLowerCase());
 const accessNone=!str(decisions?.folder_access_rule)||isNone(decisions.folder_access_rule);
 for(const s of all){
  if(/\bredaction rule\b/i.test(s.text))add(s,'calls the plan\'s paste rule "redaction rule": its one name is the Paste rule.',true);
  if(accessNone&&/\bfolder access rule\b/i.test(s.text))add(s,'refers to "the folder access rule" without defining it in decisions.folder_access_rule: state the concrete rule in plain words.',true);
  // A tool word before the name ("Excel Renewal Tracker" for Renewal Tracker workbook) is the same name: any tail of two or more words that a defined name holds is that name.
  for(const m of s.text.matchAll(NAMED_FILE)){const w=m[1].toLowerCase().split(/\s+/),tails=w.slice(0,-1).map((_,i)=>w.slice(i).join(' '));if(low.some(n=>tails.some(t=>n.includes(t)||t.includes(n))))continue;
   add(s,`names "${m[1]}", a file or tab decisions does not define (${names.join(', ')||'none'}): use a canonical_files name or add it to canonical_files.`);}
 }
 return out.filter((f,i)=>out.findIndex(x=>x.section===f.section&&x.issue===f.issue)===i);
}
export function decidedFindings(sections={},{decisions=null,ventures=null,data=null,evidence=[],today=null}={}){
 const out=[],add=(section,issue,note=false,red=false)=>{if(!out.some(x=>x.section===section&&x.issue===issue))out.push({section,issue,...(note?{note}:{}),...(red?{red}:{})});};
 const all=strings(sections);
 for(const s of all){
  if(/\bFinished work item for W\d+\b/i.test(s.text))add(s.section,`${s.id?s.id+' ':''}${s.field} sends the reader to "Finished work item for W..." by heading/code: name the template in plain words instead.`,true);
  if(s.text.split('Legal gate before').length>2||Object.values(LEGAL_GATES).reduce((n,g)=>n+s.text.split(g.stop).length-1,0)>1)add(s.section,`${s.id?s.id+' ':''}${s.field} carries two legal gates: keep the one code writes, remove the other, and set that workflow's decisions legal_waits to what really waits.`,false,true);
  if(/\bunder the paste rule\b/i.test(s.text)&&(!decisions?.redaction_rule||isNone(decisions.redaction_rule)))add(s.section,`${s.id?s.id+' ':''}${s.field} refers to "the paste rule" without defining it in decisions.redaction_rule: state the concrete rule in plain words.`,true);
 }
 if(decisions)for(const f of nameFindings(all,decisions))add(f.section,f.issue,f.note);
 for(const name of arr(ventures?.excluded)){const re=new RegExp(`(?<![\\w-])${esc(name)}(?![\\w-])`,'i');
  for(const s of all)if(!EXCLUDED_OK.has(s.section)&&re.test(s.text))add(s.section,`${s.id?s.id+' ':''}${s.field} plans for ${name}, a venture the buyer excluded from this Blueprint: leave it out.`,false,true);}
 const ws=new Map(arr(decisions?.workflows).map(w=>[w.workflow_id,w])),hs=today?decidedHolidays(today,decisions):[];
 for(const s of all){const w=ws.get(s.id);if(!w)continue;
  const sh=num(w.setup_hours);
  for(const m of s.text.matchAll(new RegExp(`${NUMBER}(?:\\s*(?:to|-|–)\\s*${NUMBER})?\\s+(?:setup hours|hours? (?:of|for) set-?up|set-?up hours)`,'gi'))){
   if(m[2]||Math.abs(Number(m[1])-sh)>1e-9)add(s.section,`${s.id} ${s.field} says "${m[0]}", but the plan decided ${sh} setup hours for ${s.id}: use the decided figure.`,true);}
  // Only go-live stated as the week ("Go-live is week 3", "goes live in week 3", "week 3 go-live"): a measure week after it
  // ("since go-live at Time log, read in week 8") or a holiday row ("(week 6): go-lives stay on schedule") is not one (18 Dec 2026).
  // "Live from week 4" is one too (paid division read 29 Dec 2026: week 4 beside the week-5 date Monday 1 February).
  for(const m of withoutCode(s.text,hs).matchAll(/\bgo(?:es)?[- ]live(?::|(?:\s+(?:is|in|on|starts|happens))+)\s+(?:in\s+)?week (\d)\b|\bweek (\d)\s+go[- ]live\b|\blive from week (\d)\b/gi)){const k=Number(m[1]||m[2]||m[3]);
   if(k!==num(w.go_live_week))add(s.section,`${s.id} ${s.field} puts go-live in week ${k}, but the plan decided week ${num(w.go_live_week)} for ${s.id}: use the decided week.`,true);}
  const fields=PATH_FIELDS[s.section];
  if(fields?.includes(s.field)){const allowed=[w.client_text_tool,...arr(w.other_ai_tools)].map(str).filter(t=>t&&!isNone(t));
   // The writer names no undecided plan here, not even to forbid it: code's own first sentence (decided-fills.mjs
   // toolLine) says what consumer plans get, so any name left is a route or a contradiction.
   for(const p of CONSUMER_PLANS)if(new RegExp(`(?<![\\w-])${esc(p)}(?![\\w-])`,'i').test(s.text)&&!allowed.some(a=>a.toLowerCase().startsWith(p.toLowerCase())))add(s.section,`${s.id} ${s.field} routes work to ${p}, which is not one of the AI tools the plan decided for ${s.id} (${allowed.join(', ')||'none'}): use the decided tools only.`,false,true);
   if(data?.customer_text==='approved'&&consumer(w.client_text_tool))add(s.section,`${s.id} sends customer text to ${w.client_text_tool}, a consumer plan, but the buyer allows customer records only in approved tools under confidentiality terms.`,false,true);}
 }
 // The access step: each decided access row appears as one Build specifications sentence of its own workflow naming the
 // person, the tool and the role, with a date or week (decided names only; how it is worded is the writer's).
 for(const r of arr(sections['Build specifications'])){const w=ws.get(str(r?.workflow_id));if(!w)continue;
  const sentences=str(r.steps).split(/(?<=[.!?;])\s+|\n+/),has=(t,x)=>t.toLowerCase().includes(str(x).replace(/[.;\s]+$/,'').replace(/[;!?]|\.(?=\s)/g,',').toLowerCase());
  for(const a of arr(w.access))if(!sentences.some(t=>has(t,a.person)&&has(t,a.tool)&&has(t,a.role)&&/\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day,? \d{1,2} [A-Z][a-z]+|\b\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b|\bweek \d\b/i.test(t)))
   add('Build specifications',`${w.workflow_id} steps never give ${str(a.person)} the ${str(a.role)} role in ${str(a.tool)}: add one step sentence naming ${str(a.person)}, ${str(a.tool)} and ${str(a.role)}, with the date in week 1 by which ${str(a.given_by)} sets it up and ${str(a.person)} confirms they can open it.`,true);}
 // The one setup: week 1 of First five weeks holds every workflow's decided setup hours (25% margin), not a later week.
 const setupTotal=[...ws.values()].reduce((a,w)=>a+(num(w.setup_hours)||0),0),w1=arr(sections[FIRST_WEEKS]).find(r=>String(r?.week)==='1');
 if(w1&&setupTotal>0&&planHours(w1.hours)<0.75*setupTotal)add(FIRST_WEEKS,`week 1 plans ${w1.hours} hours, but the decided setup is ${setupTotal} hours across the workflows: all configuration is done in the one setup in week 1; later weeks hold use, review and tuning only.`,true);
 for(const seat of arr(decisions?.seats)){const tool=str(seat.tool),n=num(seat.count);if(!tool)continue;const re=new RegExp(`(?<![\\w-])${esc(tool)}(?![\\w-])`,'i');
  for(const s of all)for(const m of s.text.matchAll(new RegExp(COUNT+String.raw`\s+(?:(?:named|paid|user|new|monthly|annual|business|team)\s+){0,2}(?:seats?|licen[cs]es?)\b`,'gi'))){
   const near=s.text.slice(Math.max(0,m.index-60),m.index+m[0].length+60);
   if(re.test(near)&&countValue(m[1])!==n&&!/\b(?:of|out of)\s+$/.test(s.text.slice(Math.max(0,m.index-8),m.index)))add(s.section,`${s.id?s.id+' ':''}${s.field} says "${m[0]}" for ${tool}, but the plan decided ${n}: use the decided seat count everywhere.`,false,true);}}
 out.push(...planRuleFindings(sections,decisions,evidence,today).filter(f=>!out.some(x=>x.section===f.section&&x.issue===f.issue)));
 return out;
}

// ---- mechanical shapes, built by code before admission ----
const WORDS=Object.freeze({one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,half:0.5});
// An hours value admitted only when it holds exactly one unambiguous number: "about 3 hours a week" -> "3"; "3-4" stays.
export function plainHours(value){
 if(typeof value==='number'&&Number.isFinite(value))return String(+value.toFixed(2));
 const s=str(value);if(!s||/ personal$/.test(s))return value;
 const m=/^(?:about|around|approximately|roughly|~|≈)?\s*(\d+(?:\.\d+)?|[a-z]+)\s*(?:h|hrs?|hours?)?(?:\s*(?:a|per|\/|each)\s*(?:week|wk))?\.?$/i.exec(s);
 if(!m)return value;
 const n=/^\d/.test(m[1])?Number(m[1]):WORDS[m[1].toLowerCase()];
 return Number.isFinite(n)?String(+n.toFixed(2)):value;
}
// A week label with one leading number: 1, "Week 1", "1 (week of Mon 14 Dec)" -> "1".
export function weekNumber(value){
 if(Number.isInteger(value))return String(value);
 const m=/^\s*(?:week\s*)?(\d)\b/i.exec(str(value));return m?m[1]:value;
}
const MD=[[/\*\*([^*\n]+)\*\*/g,'$1'],[/__([^_\n]+)__/g,'$1'],[/^#{1,6}\s+/gm,''],[/```[a-z]*\n?/gi,''],[/\[([^\]\n]+)\]\((https?:[^)\s]+)\)/g,'$1 ($2)']];
const INTERNAL=[/(?:^|(?<=[.;!?]\s))CHECK:[^\n]*?(?:[.;!?](?=\s|$)|$)\s*/gm,/(?:^|(?<=[.;!?]\s))Facts used\b[^\n]*?(?:[.;!?](?=\s|$)|$)\s*/gim];
// A bracket straight after a function name or a formula operator is a formula's argument, never a citation: free run of
// 15 Dec 2026 printed =IF(ISNUMBER,E2-TODAY(),"") after the tag removal took ISNUMBER(E2)'s (E2).
const EVIDENCE_TAG=/\s*(?<![\w=(,:;+*\/&<>^-])[([]\s*E\d{1,2}(?:\s*,\s*E\d{1,2})*\s*[)\]]/g;
const EVIDENCE_SECTIONS=new Set(['Cost assumptions','Technology alternatives']);
const STEP_SECTIONS=new Set(['Workflow card','Growth moves']);
// Sample text (a prompt, a deliverable, an expected output) is the buyer's own working text: formatting marks inside a
// sample are left for the checks to judge; internal lines and evidence tags are never sample text.
const SAMPLE=new Set(['prompt','example_input','expected_output','deliverable','input_boundary','output_format']);
// Evidence IDs belong in Cost assumptions and Technology alternatives only. Elsewhere code writes what the ID stands for,
// from the evidence list; an ID with no row stays as typed, so admission still refuses it. Cells and formulas are not IDs.
export function nameEvidence(text,evidence=[]){
 const masked=maskCellRefs(maskLicenseSkus(text)),rows=new Map(arr(evidence).map(e=>[e?.id,str(e?.product)]));
 if(masked.length!==text.length)return text;
 return [...masked.matchAll(/(?:\bsource\s+)?\b(E[1-9]\d?)\b/g)].reverse().reduce((s,m)=>rows.get(m[1])?s.slice(0,m.index)+`the ${rows.get(m[1])} pricing page`+s.slice(m.index+m[0].length):s,text);
}
// A sentence the writer or editor printed twice in one field (multi-venture free run, 16 Dec 2026: the Fieldnote outcome
// sentence twice, a quick-win step twice with other capitals) keeps its first copy. Sample texts are left as written.
const sameText=x=>x.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function dropRepeats(t){const seen=new Set(),keep=k=>{if(k.length<25)return true;if(seen.has(k))return false;seen.add(k);return true;};
 return t.split(LIST_SEP).filter(item=>keep("i:"+sameText(item))||sameText(item).length<25).map(item=>{const parts=item.split(/(?<=[.!?])(\s+)/),out=[];
  for(let i=0;i<parts.length;i+=2)if(keep(sameText(parts[i])))out.push(parts[i],parts[i+1]??'');return out.join('').trim();}).join(LIST_SEP);}
// Legal words (root fix 19 Dec 2026, #209 Not built): a promise the QA guarantee check refuses is swapped by code into
// the plan's own aim wording, so a slip never costs a repair round or a red flag. A negated promise ("no guaranteed
// results") keeps its meaning as "no promised results". Anything outside this table still reaches the red check.
const NEG=String.raw`(?<=\b(?:no|not|never|nor|without|cannot|can't|won't|doesn't|isn't|aren't)\s+(?:be\s+|a\s+|any\s+)?)`;
export const LEGAL_SWAPS=Object.freeze([
 [new RegExp(NEG+String.raw`guaranteed\b`,'gi'),'promised'],[new RegExp(NEG+String.raw`guarantee\b`,'gi'),'promise'],[new RegExp(NEG+String.raw`risk[- ]free\b`,'gi'),'free of risk'],
 [new RegExp(NEG+String.raw`(?:fully|automatically) compliant\b`,'gi'),'confirmed compliant'],
 [/\bguaranteed (savings|returns?|profits?|results?)\b/gi,'estimated $1'],
 [/\bguaranteed (compliance|security)\b/gi,'support for $1'],
 [/\b(will guarantee|guarantees|guarantee)\s+(savings|returns?|profits?|results?)\b/gi,(m,v,o)=>({'will guarantee':'will aim for',guarantees:'aims for',guarantee:'aim for'}[v.toLowerCase()])+' '+o],
 [/\b(will guarantee|guarantees|guarantee)\s+(compliance|security)\b/gi,(m,v,o)=>({'will guarantee':'will support',guarantees:'supports',guarantee:'support'}[v.toLowerCase()])+' '+o],
 [/\brisk[- ]free\b/gi,'low-risk'],[/\bzero[- ]risk\b/gi,'low risk'],
 [/\b(?:fully|automatically) compliant\b/gi,'built to support compliance'],[/\bunhackable\b/gi,'hardened'],
]);
export function swapLegalWords(t){let s=t;for(const [re,to] of LEGAL_SWAPS)s=s.replace(re,to);return s;}
// Time saved is an estimate (root fix 19 Dec 2026): an hours-saved figure in the writing is labelled "(estimated)"
// unless its own words already say so (an estimate, or an aim the plan measures). Sample text is left as written.
const SAVED_HOURS=/\b(?:sav(?:e|es|ing|ed)|free(?:s|d|ing)?(?: up)?|reclaim(?:s|ed|ing)?|cut(?:s|ting)?|back)\s+(?:up to |about |around |roughly |~)?\d+(?:\.\d+)?(?:\s*[-–]\s*\d+(?:\.\d+)?)?\s*(?:hours?|hrs?)\b(?:\s*(?:a|per|each|\/)\s*(?:week|month|wk|day))?/gi;
export function labelEstimates(t){return t.replace(SAVED_HOURS,(m,at,all)=>/^\s*\(?(?:estimat|an estimate)/i.test(all.slice(at+m.length,at+m.length+16))||/(?:estimat\w*|aims? to|aiming to|target(?:s|ing)? to)\s*$/i.test(all.slice(Math.max(0,at-16),at))?m:m+' (estimated)');}
export function cleanText(t,{section='',field='',evidence=[],checks=null}={}){
 if(typeof t!=='string')return t;
 let s=t;
 // A CHECK: line inside sample text is the buyer's own marker, the line their AI writes (free run of 18 Dec 2026: this
 // removed "CHECK: Not in the procedure, if the text does not answer the question;" from a prompt, the checker held it as
 // broken four rounds running, and each editor fix was removed again). Outside sample text it is an internal line.
 // A CHECK: inside a formula's quoted text is what the buyer's sheet prints, never an internal line (free run of 26 Dec
 // 2026: the Commentary formula was cut off at ". CHECK:" and could not be pasted).
 for(const re of SAMPLE.has(field)?INTERNAL.slice(1):INTERNAL)s=s.replace(re,(m,at,all)=>inQuotes(all,at)||isBuyerCheck(m,checks)?m:'');
 if(!EVIDENCE_SECTIONS.has(section))s=nameEvidence(s.replace(EVIDENCE_TAG,''),evidence);
 if(!SAMPLE.has(field))for(const [re,to] of MD)s=s.replace(re,to);
 // A card's or move's steps are numbered by code and each opens with who does it: a typed number ("1. ", "Step 2: ")
 // is removed and a lower-case opening role ("you: ") is capitalised; a step with no "who:" is left for the check.
 if(field==='steps'&&STEP_SECTIONS.has(section))s=listItems(s).map(x=>x.replace(/^(?:step\s*)?\d{1,2}\s*[.):—–-]\s*/i,'').replace(/^[a-z](?=[\w'’&/ -]{0,40}:\s+\S)/,c=>c.toUpperCase())).join(LIST_SEP);
 if(!SAMPLE.has(field))s=dropRepeats(s);
 if(!SAMPLE.has(field))s=swapLegalWords(s);
 if(!SAMPLE.has(field)&&!COST_SECTIONS.has(section))s=labelEstimates(s);
 return s.replace(/[ \t]{2,}/g,' ').trim();
}
const COST_SECTIONS=new Set(['Cost assumptions','Costs and capacity']);
// One copy of every ready-to-send text (root fix 19 Dec 2026; free run lead reply drifted between two copies): a text
// that opens with its marker in a workflow's Finished work is the source; the same marker's text in that workflow's
// Build specifications messages is replaced by it word for word. A text printed once is left as written.
const MARK=/Ready-to-send text "([^"\n]{1,120})"/g;
function textBlocks(t){const s=str(t),hits=[...s.matchAll(MARK)];return hits.map((m,i)=>({name:m[1],start:m.index,end:i+1<hits.length?hits[i+1].index:s.length,text:s.slice(m.index,i+1<hits.length?hits[i+1].index:s.length).replace(/[\s\u00a6]+$/u,"")}));}
export function oneCopyMessages(sections){
 const fin=arr(sections?.['Finished work']),specs=arr(sections?.['Build specifications']);
 for(const spec of specs){if(!spec||typeof spec.messages!=='string')continue;const id=str(spec.workflow_id);
  const source=new Map();for(const r of fin)if(r&&str(r.workflow_id)===id)for(const v of Object.values(r))if(typeof v==='string')for(const b of textBlocks(v))if(!source.has(b.name))source.set(b.name,b.text);
  if(!source.size)continue;
  // Only the text itself is replaced: whatever separated it from the next text stays, and a source that is not plain
  // one-line text (the field's own rule) is never copied (replay 19 Dec 2026: a joining newline held the owner draft).
  spec.messages=textBlocks(spec.messages).reverse().reduce((s,b)=>{const to=source.get(b.name);return to&&to!==b.text&&!/[\u0000-\u001f\u007f\u2028\u2029]/u.test(to)?s.slice(0,b.start)+to+s.slice(b.start+b.text.length):s;},spec.messages);}
 return sections;
}
// A text a system sends by itself opens with the pinned automated-reply line, as the legal notice says it does (paid run 11:
// the after-hours greeting did not). The decision says which texts are automatic; an email keeps its Subject first.
export function openAutomaticTexts(sections,decisions){
 const opener=line('automated_reply_opener'),openers=[opener,line('automated_reply_opener_es')],names=new Set(arr(decisions?.workflows).flatMap(w=>arr(w?.messages)).filter(m=>m?.automatic===true).map(m=>str(m.name)));
 if(!names.size)return sections;
 const open=text=>textBlocks(text).reverse().reduce((s,b)=>{
  if(!names.has(b.name))return s;
  const head=/^Ready-to-send text "[^"\n]+"[^:.\n]{0,160}:\s*/.exec(b.text);if(!head)return s;
  let at=head[0].length;const body=b.text.slice(at);
  if(body.startsWith('Subject:')){const brk=/[\u00b6\u00a6\n]\s*/.exec(body);if(brk)at+=brk.index+brk[0].length;}
  at+=/^["\u201c]?/.exec(b.text.slice(at))[0].length;
  return openers.some(o=>b.text.slice(at).startsWith(o))?s:s.slice(0,b.start+at)+opener+' '+s.slice(b.start+at);},text);
 for(const [section,key] of [['Build specifications','messages'],['Finished work',null],['For your situation','body']])for(const r of arr(sections?.[section]))if(r&&typeof r==='object')
  for(const k of key?[key]:Object.keys(r))if(typeof r[k]==='string')r[k]=open(r[k]);
 return sections;
}
// The writing points to the cost table (root fix 19 Dec 2026): a dollar figure outside the cost sections that is one of
// the Cost assumptions cost fields is followed once per field by "(see Cost assumptions)", so the buyer checks one table.
const DOLLARS=/\$\s?\d[\d,]*(?:\.\d{1,2})?/g,cents=m=>Math.round(Number(m.replace(/[$,\s]/g,''))*100);
export function pointToCostTable(sections){
 const known=new Set(arr(sections?.['Cost assumptions']).flatMap(r=>[r?.setup_cost,r?.recurring_cost]).flatMap(v=>[...str(v).matchAll(DOLLARS)].map(m=>cents(m[0]))).filter(n=>n>0));
 if(!known.size)return sections;
 for(const [section,rows] of Object.entries(sections||{})){if(COST_SECTIONS.has(section))continue;for(const r of arr(rows))if(r&&typeof r==='object')for(const [k,v] of Object.entries(r)){
  if(typeof v!=='string'||SKIP.has(k)||SAMPLE.has(k)||/see Cost assumptions/.test(v))continue;
  const m=[...v.matchAll(DOLLARS)].find(x=>known.has(cents(x[0])));if(!m)continue;
  const after=v.slice(m.index+m[0].length),tail=/^(?:\s*(?:\/|per|a|an|each)\s*(?:month|mo|year|yr|seat|user|week)\b)*/i.exec(after)[0],at=m.index+m[0].length+tail.length;
  r[k]=v.slice(0,at)+' (see Cost assumptions)'+v.slice(at);}}
 return sections;
}
// Every string field of every record, in place; returns the sections.
export function cleanSections(sections,{evidence=[]}={}){
 const checks=buyerChecks(sections);
 for(const [section,rows] of Object.entries(sections||{}))for(const r of arr(rows))if(r&&typeof r==='object')for(const [k,v] of Object.entries(r)){if(Array.isArray(v)&&LIST_FIELDS.includes(k)&&STEP_SECTIONS.has(section))r[k]=cleanText(joinList(v),{section,field:k,evidence,checks});else if(typeof v==='string'&&!SKIP.has(k))r[k]=cleanText(v,{section,field:k,evidence,checks});}
 oneCopyMessages(sections);pointToCostTable(sections);
 return sections;
}
