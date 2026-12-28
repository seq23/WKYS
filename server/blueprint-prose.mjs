// The prose checks ported from closed #103 (coordinator's ruling 12 Dec 2026: "#103 closed; port the six checker
// functions in P4"). #103 read an approved plan the model filled; the live engine's facts sheet is the shared sections,
// the server's plan facts and the writer's own input (the buyer's answers, the dated evidence, the code contexts). So
// each check reads the sections a later call wrote (a workflow part, the growth and sponsor calls, the finishing call)
// against that facts sheet:
//  - numberFindings: every money, percent, hours or minutes figure is one the facts sheet states, a month, year or day
//    form of one, or the result of an equation the text shows (plan-facts arithmeticFindings checks the equation);
//  - productFindings: a catalog product is named only when the facts sheet names it;
//  - ownerFindings: an owner or supervisor is a role the facts sheet gives work to;
//  - internalFindings: no internal line a buyer must never see (CHECK:, Facts used, a bracketed evidence tag);
//  - emergencyReplyFindings: a reply that carries the fixed emergency line offers no booking, time, link or call-back;
//  - calendarNote: the server's calendar (blocked weeks, approval lead time) for every writer call.
// Each finding goes back to the call that wrote it (one bounded rewrite) and, still open, rides into the review rounds.
import {EMERGENCY_LINE,planCalendar} from './blueprint-plan.mjs';
import {VENDOR_PRICES} from './vendor-prices.mjs';
import {inQuotes,buyerChecks,isBuyerCheck} from './buyer-voice.mjs';

const arr=v=>Array.isArray(v)?v:[];
const str=v=>typeof v==='string'?v:'';
const norm=s=>str(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const round=(v,d=4)=>Math.round(v*10**d)/10**d;
const text=v=>typeof v==='string'?v:JSON.stringify(v??'');

// Fields that hold sample data the buyer pastes or reads as an example (an invoice number, a sample total): their
// numbers are not claims about the plan, so the number check reads only the other fields.
const SAMPLE_FIELDS=new Set(['prompt','example_input','expected_output','deliverable','input_boundary','output_format','steps','exercise','test','expected']);
// Fields that say what is still unknown or how to verify it may name a product to check: no recommendation.
const OPEN_FIELDS=new Set(['unknowns_or_assumptions','unknowns','verification']);
// Ids, the buyer's own words and closed picks: never prose.
// A cost field has its own check, the cited price line times the seats (assessment-research.mjs costCitation); free run
// 18 Dec 2026 (multi-venture): "USD 40" (2 seats at USD 20, E2) was also refused here as a figure no facts sheet states.
const COST_FIELDS=new Set(['setup_cost','recurring_cost']);
const SKIP_FIELDS=new Set(['workflow_id','fact_key','fact_quote','kind','window','week','move_id','expert_kind','intake_workflow']);
// An evidence ID belongs in these sections (assessment-qa.mjs voiceFinding); a bracketed tag elsewhere is internal.
const EVIDENCE_SECTIONS=new Set(['Cost assumptions','Technology alternatives']);
function* fields(sections){for(const [section,rows] of Object.entries(sections||{}))for(const r of arr(rows))if(r&&typeof r==='object')for(const [k,v] of Object.entries(r))if(typeof v==='string'&&!SKIP_FIELDS.has(k))yield {section,row:r,field:k,text:v};}
const where=(row,field)=>`${row.workflow_id?row.workflow_id+' ':''}${field}`;

// The facts sheet as text: the writer's input (answers, evidence, plan facts, code contexts) and the shared sections.
const factsText=({facts=[],shared={}}={})=>[...arr(facts).map(text),text(shared)].join('\n');

// ---- numbers ----
// Every number the facts sheet states, with the forms a sentence may use: hours a week x 52 (a year), x 52/12 (a
// month), / 5 (a day), x 60 (minutes); USD a month x 12 (a year). An equation's result ("= 24 hours a week") is the
// equation's own figure: plan-facts arithmeticFindings judges whether it holds, so it is known here, anywhere.
const EQUATION_RESULT=/=\s*(?:about |roughly |around |~\s?)?(?:USD\s?|\$)?(\d[\d,]*(?:\.\d+)?)/g;
export function knownNumbers(ctx={},sections={}){
 const out=new Set(),add=v=>{const n=Number(String(v).replaceAll(',',''));if(Number.isFinite(n))out.add(round(n));};
 const base=[];for(const m of factsText(ctx).matchAll(/\d[\d,]*(?:\.\d+)?/g)){const n=Number(m[0].replaceAll(',',''));if(Number.isFinite(n))base.push(n);}
 for(const n of base){add(n);add(n*52);add(n*52/12);add(n/5);add(n*60);add(n/60);add(n*12);add(n/12);}
 for(const {text:t} of fields(sections))for(const m of t.matchAll(EQUATION_RESULT))add(m[1]);
 for(const n of [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,20,24,25,30,45,50,60,90,100,365])add(n);
 return out;
}
const MONEY=/(?:USD\s?|\$)\s?(\d[\d,]*(?:\.\d+)?)\s*([kKmM]\b)?/g;
const UNIT=/(?<![\w.$])(\d[\d,]*(?:\.\d+)?)\s*(%|percent\b|hours?\b|hrs?\b|minutes?\b|mins?\b)/g;
function matches(shown,known,approx){
 const s=String(shown).replaceAll(',',''),x=Number(s),dec=(s.split('.')[1]||'').length,tol=Math.max(0.5*10**-dec,0.005*Math.abs(x));
 for(const k of known)if(Math.abs(x-k)<=(approx?Math.max(tol,0.1*Math.abs(k)):tol)+1e-9)return true;
 return false;
}
// An operand right before an operator, or the shown result right after "=": the equation is plan-facts' to judge.
const inEquation=(t,m)=>/(?:=|[x×*+]|times|equals)\s*(?:about |roughly |around |~\s?)?(?:USD\s?|\$)?$/i.test(t.slice(Math.max(0,m.index-14),m.index));
export function numberFindings(sections,ctx={}){
 const known=knownNumbers(ctx,sections),out=[];
 for(const {section,row,field,text:t} of fields(sections)){if(SAMPLE_FIELDS.has(field)||COST_FIELDS.has(field))continue;
  const seen=new Set();
  const check=(m,value)=>{if(inEquation(t,m))return;const approx=/(?:about|roughly|around|~|up to|nearly|almost)\s*$/i.test(t.slice(Math.max(0,m.index-12),m.index));
   if(!matches(value,known,approx)&&!seen.has(m[0])){seen.add(m[0]);out.push({section,issue:`${where(row,field)} states "${m[0].trim()}", which neither the buyer's answers nor the facts sheet state: use their own figure, show it as an equation from their figures${section==='Executive summary'?' in Prioritized opportunities or For your situation (the summary then states only the rounded result, with no equation)':''}, or remove it.`});}};
  for(const m of t.matchAll(MONEY)){const k=/[kK]/.test(m[2]||'')?1000:/[mM]/.test(m[2]||'')?1e6:1;check(m,k===1?m[1]:String(Number(m[1].replaceAll(',',''))*k));}
  for(const m of t.matchAll(UNIT))check(m,m[1]);
 }
 return out;
}

// ---- products ----
// Many catalog names are also ordinary words ("make the first call", "Pilot the first batch"), and the list grows every
// quarter, so no list of words is kept: the way a name is written decides. A name written like a plain word (Pilot, Make,
// STACK) names the product only when capitalised mid-sentence ("a Make scenario", "post it in Slack"), never at a
// sentence start or in lower case. Any other name made of letters (UpKeep, Rocket Matter) counts in its own capitals; one
// with a dot or a digit (monday.com) counts in any case.
const PLAIN=/^(?:[A-Z][a-z]+|[A-Z]+)$/,LETTERS=/^[A-Za-z& -]+$/;
const esc=v=>v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const asName=(p,t)=>PLAIN.test(p)?new RegExp('(?<=[A-Za-z0-9,;)]\\s+)'+esc(p)+'(?![A-Za-z0-9])').test(t)
 :!LETTERS.test(p)||new RegExp('(?<![A-Za-z0-9])'+esc(p)+'(?![A-Za-z0-9])').test(t);
// The one rule for "this sentence names that tool", shared with the handoff kit's price note: the whole word, so
// Squarespace is not Square, and an ordinary word only when written as a name.
export const namesTool=(p,t)=>new RegExp('(?<![A-Za-z0-9])'+esc(p)+'(?![A-Za-z0-9])').test(t)&&asName(p,t);
// A word the pattern flags is only a hit: ctx.cleared holds the hits a model read in their sentence and found to be a
// false alarm (wordCheck below). With no model answer the pattern's answer stands.
const hitKey=(kind,word,t)=>JSON.stringify([kind,word,t]);
export function productHits(sections,ctx={}){
 const allowed=' '+norm(factsText(ctx))+' ',names=[...new Set(VENDOR_PRICES.map(e=>e.product))].filter(p=>str(p).length>=4),out=[];
 for(const {section,row,field,text:t} of fields(sections)){if(OPEN_FIELDS.has(field))continue;const n=' '+norm(t)+' ';
  for(const p of names){const k=norm(p);if(!k||!n.includes(' '+k+' ')||!asName(p,t)||allowed.includes(' '+k+' '))continue;
   out.push({kind:'product',section,row,field,word:p,text:t,key:hitKey('product',p,t)});}}
 return out;
}
const open=(hits,ctx)=>hits.filter(h=>!ctx.cleared?.has(h.key));
export const productFindings=(sections,ctx={})=>open(productHits(sections,ctx),ctx).map(({section,row,field,word})=>({section,issue:`${where(row,field)} names ${word}, which is not a tool in the facts sheet (the shared sections, the tools the buyer owns or the evidence): use only the plan's tools.`}));

// ---- owners ----
// The roles the facts sheet gives work to: each workflow's owner in the shared sections, the team roles the shared
// sections and the answers name, and the buyer themselves.
const ROLE_SPLIT=/[,;/\n]|\band\b|\(|\)/i;
// A role compared as words without counts, articles or plurals: "two estimators" is the role "estimator".
const LEAD=/^(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|a|an|the|our|my|your|their|each|every)\s+/;
const roleKey=v=>{let k=norm(v);while(LEAD.test(k)&&k!=='your team')k=k.replace(LEAD,'');return k.split(' ').map(w=>w.length>3?w.replace(/s$/,''):w).join(' ');};
export function factRoles(ctx={}){
 const roles=new Set(['you','your team']),put=v=>{for(const p of str(v).split(ROLE_SPLIT)){const k=roleKey(p);if(k&&k.length<=60)roles.add(k);}};
 for(const rows of Object.values(ctx.shared||{}))for(const r of arr(rows))if(r&&typeof r==='object'){put(r.owner);put(r.team_roles);put(r.role);}
 for(const f of arr(ctx.facts)){const o=typeof f==='string'?(()=>{try{return JSON.parse(f);}catch{return null;}})():f;if(!o||typeof o!=='object')continue;
  for(const w of arr(o.plan_facts?.workflows))put(w?.owner);
  const a=o.answers&&typeof o.answers==='object'?o.answers:{};for(const [k,v] of Object.entries(a))if(/role|team|staff|people|owner/i.test(k))put(v);}
 return roles;
}
export function ownerHits(sections,ctx={}){
 const roles=[...factRoles(ctx)].sort(),out=[];
 for(const {section,row,field,text:t} of fields(sections)){if(!['owner','supervisor'].includes(field)||!t.trim())continue;
  const n=' '+norm(t).split(' ').map(w=>w.length>3?w.replace(/s$/,''):w).join(' ')+' ';if(roles.some(r=>n.includes(' '+r+' ')))continue;
  out.push({kind:'owner',section,row,field,roles,text:t,key:hitKey('owner',roles,t)});}
 return out;
}
export function ownerFindings(sections,ctx={}){
 const roles=[...factRoles(ctx)];
 return open(ownerHits(sections,ctx),ctx).map(({section,row,field,text:t})=>({section,issue:`${where(row,field)} "${t.slice(0,80)}" is not a role the facts sheet gives work to (${roles.slice(0,8).join(', ')}): use the plan's owner.`}));
}

// ---- the model's reading of the hits ----
// ask(hits) -> [true (false alarm) | false | undefined] or null (server/tool-name-reader.mjs confirmWords). Each hit is
// asked once a run, in one batch of the new ones; dump() travels with the saved writer steps, so a resumed job does not
// pay for the same hit again.
export function wordCheck(ask){
 const answered=new Map(),tried=new Set(),cleared=new Set();
 const keep=(key,falseAlarm)=>{answered.set(key,falseAlarm);if(falseAlarm)cleared.add(key);};
 return {cleared,
  dump:()=>[...answered],
  restore(saved){for(const e of arr(saved))if(Array.isArray(e)&&typeof e[0]==='string'&&typeof e[1]==='boolean')keep(e[0],e[1]);},
  async confirm(sections,ctx={}){
   const fresh=new Map();
   for(const h of [...productHits(sections,ctx),...ownerHits(sections,ctx),...internalHits(sections),...emergencyHits(sections).filter(h=>!h.hard)])if(!answered.has(h.key)&&!tried.has(h.key))fresh.set(h.key,h);
   const hits=[...fresh.values()];
   if(!hits.length||!ask)return false;
   for(const h of hits)tried.add(h.key);
   let reply=null;try{reply=await ask(hits.map(({kind,word,roles,text:t})=>({kind,word,roles,text:t})));}catch{}
   let learned=false;
   hits.forEach((h,i)=>{if(typeof reply?.[i]==='boolean'){keep(h.key,reply[i]);learned=true;}});
   return learned;
  }
 };
}

// ---- lines a buyer must never see ----
const INTERNAL=[/(?:^|[.;]\s*)CHECK:/,/\bFacts used\b/i];
const BUYER_TEXT=new Set(['prompt','example_input','expected_output','deliverable','input_boundary','output_format']);
const EVIDENCE_TAG=/(?<![\w=(,:;+*\/&<>^-])[([]\s*E\d{1,2}(?:\s*,\s*E\d{1,2})*\s*[)\]]/; // a formula's argument is no tag (decided-facts.mjs)
function internalHits(sections){
 const out=[],checks=buyerChecks(sections);
 // A CHECK: line in sample text is the buyer's own marker, never internal (decided-facts.mjs cleanText, 18 Dec 2026).
 for(const {section,row,field,text:t} of fields(sections)){
  const found=(BUYER_TEXT.has(field)?INTERNAL.slice(1):INTERNAL).map(r=>[...t.matchAll(new RegExp(r.source,r.flags+'g'))].find(m=>!inQuotes(t,m.index+m[0].search(/[CF]/))&&!isBuyerCheck(t.slice(m.index),checks))?.[0]).find(Boolean)||(!EVIDENCE_SECTIONS.has(section)&&EVIDENCE_TAG.exec(t)?.[0]);
  if(found)out.push({kind:'internal',section,row,field,word:found.trim(),text:t,key:hitKey('internal',found.trim(),t)});}
 return out;
}
export const internalFindings=(sections,ctx={})=>open(internalHits(sections),ctx).map(({section,row,field})=>({section,issue:`${where(row,field)} carries an internal line (CHECK:, Facts used or a bracketed evidence tag) a buyer must never see.`}));

// ---- the emergency reply ----
// A reply that carries the fixed emergency line is a safety reply only (coordinator's call, 11 Dec 2026, from the HVAC
// owner's saved night reply): someone who smells gas is told to leave and call 911, never offered a booking slot, an
// appointment time, a booking link or a call-back, which would invite them to wait. Read with the fixed line removed.
// [what, pattern, hard]. A hard one (a clock time, a link, a phone number) is an offer whatever the sentence says, so
// no model is asked about it. The other words are also how a safety reply refuses ("do not book, get out"), so a model
// reads that sentence (26 Dec 2026); with no answer the pattern stands.
const EMERGENCY_OFFERS=[
 ['an appointment time',/\b\d{1,2}(?::\d{2})?\s?(?:am|pm|a\.m\.|p\.m\.)|\b\d{1,2}:\d{2}\b/i,true],
 ['an appointment time',/\b\d{1,2}\s*(?:[-–]|to)\s*\d{1,2}\b/i],
 ['a booking slot',/\b(?:slots?|appointments?|book(?:ed|ing)?|schedul\w*|reschedul\w*|reserve|technician out|confirm (?:your|the) visit)\b/i],
 ['a booking link',/https?:\/\/|\bwww\.|calendly/i,true],
 ['a booking link',/\blink\b/i],
 ['a call-back or voicemail',/call us (?:at|on)|\[(?:main|phone|office|our) (?:phone )?number\]|\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/i,true],
 ['a call-back or voicemail',/voice ?mail|call(?:s|ing)? (?:you|them) back|call-?backs?\b|leave a message/i],
];
function emergencyHits(sections){
 const out=[];
 for(const {section,row,field,text:t} of fields(sections)){if(!t.includes(EMERGENCY_LINE))continue;const rest=t.replace(EMERGENCY_LINE,' ');
  const found=EMERGENCY_OFFERS.filter(([,re])=>re.test(rest));
  if(!found.length)continue;
  const offers=[...new Set(found.map(([what])=>what))],word=offers.join(', ');
  out.push({kind:'emergency',section,row,field,offers,hard:found.some(([,,hard])=>hard),word,text:rest.trim(),key:hitKey('emergency',word,rest.trim())});}
 return out;
}
export const emergencyReplyFindings=(sections,ctx={})=>emergencyHits(sections).filter(h=>h.hard||!ctx.cleared?.has(h.key)).map(({section,row,field,offers})=>({section,red:true,issue:`${where(row,field)} carries the emergency line but also offers ${offers.join(', ')}: a reply with the emergency line is safety only, with no appointment time or slot, booking link, call-back or voicemail; put booking in a separate non-emergency reply.`}));

// ---- the calendar every writer call carries ----
export function calendarNote(answers={},today=undefined){
 const c=planCalendar(answers,today);if(!c)return '';const b=c.weeks.filter(w=>w.blocked);
 return ` CALENDAR NOTE (computed by the server; today is ${c.today}): ${b.length?'blocked weeks: '+b.map(w=>`week ${w.week} (${w.monday}): ${w.blocked}`).join('; '):'no blocked week'}; nothing goes live before week ${c.earliest_live_week} (approval lead time ${c.approval_lead_weeks} week${c.approval_lead_weeks===1?'':'s'}).`;
}

// Every prose check, one finding per section (one finding per section keeps the review list readable), its first issues in full and a
// count of the rest. ctx: {facts:[the writer's input JSON, plan facts ...], shared:{the shared sections}}.
// The Executive summary is read first, often by a beginner: its arithmetic is said in words, never symbols (free run
// 18 Dec 2026, solo: "50 working hours a week / 22 clients = about 2.3"). A symbol between figures is structure, not meaning.
const SUMMARY_SYMBOLS=/\d[\d.,]*%?\s*(?:hours?|hrs?|clients?|minutes?|a week|a month)?\s*[=x×*\/]\s*(?:about\s+)?(?:USD\s?|\$)?\d|=\s*(?:about\s+)?(?:USD\s?|\$)?\d/i;
export function summarySymbolFindings(sections){
 const out=[];for(const {section,row,field,text} of fields(sections))if(section==='Executive summary'&&SUMMARY_SYMBOLS.test(text.replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g,'')))out.push({section,issue:`${where(row,field)} shows arithmetic with symbols (x, =, / or *): say it in plain words (6 more clients at about 2.3 hours each is about 14 hours a week); the full working belongs in Prioritized opportunities or For your situation`});
 return out;
}
// Each prose slip on its own ({section,issue}); proseFindings groups them by section for the checker, and the editor
// compares them before and after an edit (blueprint-editor.mjs applyEdits).
const noted=list=>list.map(f=>({...f,note:true}));
export const proseIssues=(sections={},ctx={})=>[...noted(numberFindings(sections,ctx)),...noted(summarySymbolFindings(sections)),...productFindings(sections,ctx),...noted(ownerFindings(sections,ctx)),...internalFindings(sections,ctx),...emergencyReplyFindings(sections,ctx)];
// The headings a later call wrote are checked against the writer's facts and the other sections.
// The split the checker uses, as [the checked sections, their ctx]; names is the run's wordCheck, when there is one.
export const splitCtx=(sections={},{facts=[],checked=[],names=null}={})=>{const c=new Set(checked),part=own=>Object.fromEntries(Object.entries(sections||{}).filter(([h])=>c.has(h)===own));return [part(true),{facts,shared:part(false),cleared:names?.cleared}];};
export const splitProse=(sections={},prose={})=>proseIssues(...splitCtx(sections,prose));
export function proseFindings(sections={},ctx={}){
 const all=proseIssues(sections,ctx),by=new Map();
 // Serious slips and notes are grouped apart, so a note never rides into a rewrite inside a serious finding.
 for(const f of all){const k=f.section+'\u0000'+(f.note?1:0)+(f.red?1:0),was=by.get(k)||{section:f.section,note:!!f.note,red:!!f.red,issues:[]};if(!was.issues.includes(f.issue))was.issues.push(f.issue);by.set(k,was);}
 return [...by.values()].map(({section,note,red,issues})=>({section,...(red?{red}:{}),issue:'Facts sheet (prose check): '+issues.slice(0,3).join(' ')+(issues.length>3?` And ${issues.length-3} more like these in this section.`:''),...(note?{note}:{})}));
}
