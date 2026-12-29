// The one HTML template both PDF volumes are printed from (frozen design v7 PD86, V1, R4c). Headless Chromium on
// Cloudflare Browser Rendering turns it into a tagged PDF with an outline (render/worker.mjs); this module only writes
// the HTML and the outline it must produce, so the same code runs in Node tests, the founder preview and the Worker.
//  - Every heading is a bookmark: <h1> is a section, <h2> a card, nothing else is a heading, so the PDF outline must
//    hold exactly sections + cards (server/pdf-check.mjs refuses any other count).
//  - Every section in the publication prints in one volume or the other; one the template has no place for is refused
//    by name (unplacedSections), never silently dropped.
//  - Every card prints its code frames (server/card-parts.mjs: EXPERT LENS, stop or simplify first, the approval point
//    and its person-only acts, the R4b per-card line) beside the model's fields, steps numbered by code.
//  - The 11 notices and the never-relax lines print word for word from server/line-sets.mjs (blueprint-notices.mjs), at
//    the end of both volumes (design v7 R4: "one section at the end of both PDFs").
//  - Only the two embedded families (Inter, Instrument Serif) are named in the CSS; the fonts arrive as data at
//    render time (fontFaces), so Chromium never reaches for a system font.
import {agentPick} from './agent-type.mjs';
import {laneData,laneAnswers} from './blueprint-lanes.mjs';
import {oneCheckRows} from './plan-facts.mjs';
import {unsurePick,UNSURE_DASH_LINES,INSIDE_COMPANY_TYPES} from '../assets/intake-v2.js';
import {understandBusiness,SUGGESTED_MARK} from './understand-business.mjs';
import {moneyKeep,moneySourceLabel,openerFor} from './money-keep.mjs';
import {cardPackId as packOf} from './card-parts.mjs';
import {schema,buyerFamily,UNPLANNED,SUGGESTED,REFERENCE,CURRENT_VERSION,PROMPTS} from './assessment-structure.mjs';
import {FINANCIAL_HEADING,financialBlockOf,newToolsFromSections} from './assessment-financial.mjs';
import {CARD,cardFrames,numberedSteps,listItems,rowStop,approverList,approverLines,approverIntro} from './card-parts.mjs';
import {LIST_TITLE} from './approver.mjs';
import {GROWTH,SPONSOR,growthFrames,sponsorFrame,frameYes,worthSentence} from './growth-parts.mjs';
import {localCodeTrade,healthWordsFor,notices,neverRelaxLines,blueprintIdText} from './blueprint-notices.mjs';
import {securityFrame} from './module-frames.mjs';
import {pageOneFor,pageOneTiles,pageOneLines} from './blueprint-plan.mjs';
import {ASSESSMENT_CREDIT_CENTS,IMPLEMENTATION_TOTAL_CENTS,UPGRADE_BALANCE_CENTS,usd as usdCents} from './prices.mjs';
import {line,pinnedSetsFor,byReader} from './line-sets.mjs';
import {healthSignal} from '../assets/intake-v2.js';
import {PACKS} from './packs.mjs';
import {REPLY_TO} from './contact.mjs';
import {buyerSourceCitations,soloBuyer} from './buyer-voice.mjs';
import {figureShape} from './benchmarks.mjs';
import {monthYear} from './trade-research.mjs';
import {weekParts,formulaParts,clauses} from './week-steps.mjs';
import {plainDate,NOT_QUOTED,splitApproach,parseBlueprint,sourceLinkLabel} from '../assets/blueprint-view.js';
import {buyerState} from './us-state.mjs';

export const FONT_FAMILIES=Object.freeze({text:'Inter',display:'Instrument Serif'});
export const FONTS_SLOT='/*@font-faces*/';
const PALETTE=Object.freeze({forest:'#14251E',lime:'#D9FCA0',oat:'#F6F4EB',sage:'#82967D',ink:'#202421'});

// One money style on the page (batch B item 24): the plan's code lines and the writer's prose carry "USD 25"; every printed
// amount reads "$25". Stored text is untouched (the checks and the cost parsers read "USD"); only what a person reads changes.
export const printedMoney=s=>String(s??'').replace(/\bUSD\s?(?=\d)/g,'$');
const esc=s=>printedMoney(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const str=v=>typeof v==='string'?v.trim():'';
const arr=v=>Array.isArray(v)?v:[];
const items=listItems;
const label=k=>k.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
const slug=(...p)=>p.join('-').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
// Fields that are bookkeeping for the checks, never printed as a row of their own.
const HIDDEN=new Set(['workflow_id','fact_key','fact_quote','intake_workflow','expert_kind']);
const FIELD_LABEL=Object.freeze({team_roles:'Who does what',unknowns_or_assumptions:'Assumptions to confirm',one_number:'The one number to watch',first_monday:'First Monday'});

// Where each section prints. The Blueprint is the read (V1); the Workbook is the plan: cards, then modules, then reference.
export const BLUEPRINT_SECTIONS=Object.freeze(['Executive summary','First five weeks',FINANCIAL_HEADING,'What we would skip']);
// Length call (20 Dec 2026): the Blueprint is the read, about 25 pages; the full ready-to-use work and the per-workflow security
// detail print once, in the Workbook. The Blueprint lists each piece of finished work in one line and points to it.
export const WORKBOOK_DETAIL_SECTIONS=Object.freeze(['Finished work','Security and permissions']);
export const MODULE_SECTIONS=Object.freeze(['For your situation','Three quick wins','30/60/90 roadmap','Personalized prompt library','Prioritized opportunities','Current technology','Cost assumptions','Learning curriculum','Ownership transfer',SUGGESTED,UNPLANNED]);
export const REFERENCE_SECTIONS=REFERENCE;
// Buyer names for internal section names (the retired PDF's display headings, kept).
const TITLE=Object.freeze({'Executive summary':'Your plan on one page','Security and permissions':'Security summary',[UNPLANNED]:'The ranked rest','Technology alternatives':'Other tools we weighed','Implementation options':'Options we weighed'});
const placed=new Set([...BLUEPRINT_SECTIONS,...WORKBOOK_DETAIL_SECTIONS,...MODULE_SECTIONS,...REFERENCE_SECTIONS,CARD,GROWTH,SPONSOR]);
// Sections the publication carries that no volume prints. An empty list is the only pass; the renderer refuses otherwise.
export function unplacedSections(sections={}){
 return Object.keys(sections||{}).filter(h=>!placed.has(h)&&(arr(sections[h]).length||h===FINANCIAL_HEADING));
}
const hasRows=(data,h)=>h===FINANCIAL_HEADING?!!financialBlockOf(data.report):arr(data.sections?.[h]).length>0;

// The code frames for each card: the ones stored at publication when present (the intake may already be deleted, R21),
// otherwise computed now from the answers. A frame whose card is not in the publication is refused.
// Publications made before 13 Dec 2026 stored a lens ending "'s lens", and a "Check first:" stop on every card; they print the
// current text (the lens without its tail, the stop the buyer's own picks give when the intake still exists).
const cleanLens=l=>str(l).replace(/(?:'s|’s|')\s+lens\b/,'');
const cleanStop=(frame,card,answers)=>{
 const stop=str(frame?.stop);
 if(!/^Check first:/.test(stop))return stop;
 try{return rowStop(card,answers)||stop}catch{return stop}
};
// Founder walk 57 (20 Dec 2026): a source's link reads as its site and page ("claude.com: Pricing"), clickable, with the short
// address in small print under it for a reader holding paper; never a bare https:// line as the link text.
export function sourceRow(x){
 const t=str(x?.text);
 if(x?.label==='Link'&&/^https?:\/\//.test(t)){
  let ok=false;try{ok=['http:','https:'].includes(new URL(t).protocol);}catch{}
  if(ok)return `<tr><th scope="row">Page</th><td><a href="${t.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}">${esc(sourceLinkLabel(t))}</a><br><span class="src-addr">${esc(t.replace(/^https?:\/\//,'').replace(/\/$/,''))}</span></td></tr>`;
 }
 return `<tr><th scope="row">${esc(x?.label)}</th><td>${esc(t)}</td></tr>`;
}
// A card cannot say no AI is in a workflow that the kit ships saved AI prompts for: that one sentence is replaced.
const NO_AI_CLAIM=/No AI is in this workflow\b[^.!?¶]*[.!?]/gi;
export function withPromptTruth(cards=[],prompts=[]){
 const prompted=new Set(prompts.map(p=>p?.workflow_id).filter(Boolean));
 return cards.map(c=>prompted.has(c?.workflow_id)&&typeof c.exceptions==='string'
  ?{...c,exceptions:c.exceptions.replace(NO_AI_CLAIM,'The steps themselves run without AI; read anything this workflow’s saved prompts draft before you use it.')}:c);
}
export function framesFor(data,answers={}){
 const cards=arr(data.sections?.[CARD]);
 const stored=arr(data.card_frames);
 const frames=stored.length?stored.map((f,i)=>f&&typeof f==='object'?{...f,lens:cleanLens(f.lens),stop:cleanStop(f,cards[i],answers)}:f):cardFrames(data.sections,answers,buyerFamily(answers));
 if(frames.length!==cards.length||cards.some((c,i)=>frames[i]?.workflow_id!==c.workflow_id))throw Object.assign(new Error('RENDER_FRAMES_MISMATCH the card frames do not match the cards'),{status:409});
 return frames;
}

// The workflow names by id; .report carries the stored report so field text can cite its sources by number.
const names=data=>Object.assign(new Map(arr(data.sections?.['Workflow inventory']).map(r=>[r.workflow_id,str(r.name)])),{report:data.report});
const cardTitle=(card,i,nm)=>`Card ${i+1}. ${nm.get(card.workflow_id)||card.workflow_id}`;

// What a buyer reads in a field: an evidence citation names where it was seen, never our evidence ID ("E3: …"), and an
// unknown cost says a quote is needed (carried from the retired PDF, 5 Dec 2026).
// Pipeline words a model sometimes copies into a field read as the buyer's words (carried from the retired PDF).
const cleanBuyerText=t=>t.replace(/\bTechnology alternatives\b/g,TITLE['Technology alternatives']).replace(/\bImplementation options\b/g,TITLE['Implementation options'])
 .replace(/\bnot (?:in the supplied evidence|on a supplied list)\b/gi,'not yet verified').replace(/\bheld as evidence source\s+/gi,'listed in source ');
// report: evidence IDs left in free text ("seat listed in E2") read as the Workbook's source numbers (buyer read 6 Dec 2026).
export function readableField(k,v,report=null){
 const t=cleanBuyerText(String(v??''));
 if(k==='verification'&&/^E\d+: /.test(t))return t.replace(/^E\d+: (.+)$/s,'seen on a vendor’s public page: “$1”');
 if(k==='setup_cost'||k==='recurring_cost'){const u=t.replace(/^Unknown(?: pending (?:scope|provider verification))?$/i,NOT_QUOTED);if(u!==t)return u;}
 return buyerSourceCitations(t,report);
}
// Buyer read of the p4 PDF on b4cdbc9 (11 Dec 2026, page 20; carried from the retired PDF into the volumes, P6): the TRADEOFF cell printed Buy, Configure, Build and Hybrid
// as one paragraph. A tradeoff written as options ("BUY: cost is ...; maintenance ...; ... CONFIGURE: ...") prints as one
// table row per option and one short column per criterion the writer weighed, with the chosen option (the record's
// RECOMMENDED pick) marked. The writer names its own criteria ("Name: judgement; ..."); CRITERIA reads only the fixed
// six of a tradeoff stored before that. A clause that names no criterion stays with the one before it, so no words are
// dropped; any other shape keeps the plain labelled row.
const CRITERIA=[['cost','Cost',/^cost\b/i],['upkeep','Upkeep',/^(?:maintenance|upkeep)\b/i],['privacy','Privacy',/^(?:privacy|security)\b/i],['fit','Fit',/^fit\b/i],['lockin','Lock-in',/^lock[- ]?in\b/i],['effort','Effort',/^effort\b/i]];
const CRITERION_LEAD=/^(?:cost|maintenance|upkeep|privacy and security|privacy|security|fit with (?:the )?existing systems|fit|lock[- ]?in|effort)\s+(?:(?:is|are|stays?)\s+)?/i;
const NAMED=/^([A-Za-z][A-Za-z ,&/'-]{1,40}):\s+(\S.*)$/;
const capital=t=>t.charAt(0).toUpperCase()+t.slice(1);
// One clause's criterion: the name the writer gave it, or (stored text) one of the fixed six.
const named=clause=>{const m=NAMED.exec(clause);return m?{key:m[1].trim().toLowerCase(),label:capital(m[1].trim()),text:m[2]}:null;};
const fixed=clause=>{const c=CRITERIA.find(([,,re])=>re.test(clause));return c?{key:c[0],label:c[1],text:clause.replace(CRITERION_LEAD,'')||clause}:null;};
export function tradeoffRows(value,approach=''){
 const opts=splitApproach(String(value||''));if(!opts)return null;const pick=(splitApproach(String(approach||''))||[]).find(o=>o.recommended)?.label;
 const parts=opts.map(o=>o.text.split(/;\s+/).map(c=>c.trim()).filter(Boolean));
 const own=parts.every(p=>p.length&&named(p[0])),read=own?named:fixed,labels=new Map(),rows=[];
 for(const [i,o] of opts.entries()){const cells={};let last=null;
  for(const clause of parts[i]){const c=read(clause),key=c?c.key:last;if(!key)return null;
   if(c&&!labels.has(key))labels.set(key,c.label);
   const text=capital(c?c.text:clause);cells[key]=cells[key]?cells[key]+'; '+text:text;last=key;}
  rows.push({label:o.label,chosen:o.recommended||o.label===pick,cells});}
 const keys=own?[...labels.keys()]:CRITERIA.map(([k])=>k).filter(k=>labels.has(k));
 return keys.length>=3&&keys.length<=6?{rows,criteria:keys.map(k=>({k,label:labels.get(k)}))}:null;
}
function optionsTable(t){
 const head=`<tr><th scope="col">Option</th>${t.criteria.map(c=>`<th scope="col">${esc(c.label)}</th>`).join('')}</tr>`;
 const body=t.rows.map(r=>`<tr${r.chosen?' class="chosen"':''}><th scope="row">${esc(r.label)}${r.chosen?' <span class="pick">Chosen</span>':''}</th>${t.criteria.map(c=>`<td>${esc(r.cells[c.k]||'')}</td>`).join('')}</tr>`).join('');
 return `<table class="options"><thead>${head}</thead><tbody>${body}</tbody></table>`;
}
// Each "For your situation" record opens under its own name (the eyebrow the buyer was promised, carried from the retired
// PDF): never the raw kind code.
export const SITUATION_LABEL=Object.freeze({ready_text:'Ready to send',tonight:'Tonight',privacy_guard:'Personal & household privacy guard',firewall:'Personal vs. business firewall',portfolio:'Across your ventures',sequencing:'In what order, and why',monday_90_minutes:'Monday, the first 90 minutes',team_note:'A note to your team, ready to send',approval_request:'The approval request, ready to send',unit_sequencing:'Cross-unit lighthouse sequencing',exec_sponsor_memo:'Executive sponsor memo, ready to send',dept_head_brief:'Department head alignment brief, ready to send',eval:'How to test it',cost_per_run:'Cost per run, worked out',flow:'How it flows',security_arch_gate:'Security & architecture gate checklist',value_thesis:'Value-creation thesis & board summary',portco_100_day:'100-day portfolio company plan',repeatability:'Cross-portfolio repeatability playbook',sponsor_pitch:'Pitch to your sponsor, ready to send',zero_budget_pilot:'Two-week zero-budget proof pilot',it_precheck:'IT & security pre-check, ready to send',decision:'A decision only you can make',assumptions:'What we assumed'});
function recordTable(h,rows,nm){
 return rows.map((r,i)=>{
  const wf=str(r.workflow_id),sitLabel=h==='For your situation'?SITUATION_LABEL[str(r.kind)]:'';
  const head=sitLabel?esc(sitLabel):wf?`${esc(wf)}${nm.get(wf)?' · '+esc(nm.get(wf)):''}`:'';
  const options=h==='Implementation options'?tradeoffRows(r.tradeoff,r.approach):null;
  const cells=Object.entries(r).filter(([k,v])=>!HIDDEN.has(k)&&str(String(v??''))&&!(options&&k==='tradeoff')&&!(sitLabel&&k==='kind')).map(([k,v])=>`<tr><th scope="row">${esc(FIELD_LABEL[k]||label(k))}</th><td>${fieldCell(h,k,readableField(k,v,nm.report))}</td></tr>`).join('');
  return `<div class="record${h==='Build specifications'?' spec':''}">${head?`<p class="record-head">${head}</p>`:''}<table class="fields"><tbody>${cells}</tbody></table>${options?`<p class="options-head">${esc(FIELD_LABEL.tradeoff||label('tradeoff'))}</p>${optionsTable(options)}`:''}</div>`;
 }).join('');
}
// The week-by-week plan, set to be followed rather than read as one block a week: one line per sentence, a box on each step
// the writer numbered, and what "done" means set apart with its own box. No word of the plan is added or dropped.
const TICK='<span class="tick"></span>';
function planLines({lead,steps,rest,done},line=para){
 const lines=list=>list.map(x=>`<p class="week-line">${line(x)}</p>`).join('');
 return `${lines(lead)}${steps.length?`<ul class="steps">${steps.map(x=>`<li>${TICK}${line(x)}</li>`).join('')}</ul>`:''}${lines(rest)}${done?`<p class="week-done">${TICK}${esc(done)}</p>`:''}`;
}
// Build specifications are the pages people work from. The steps are numbered (the writer's own numbering where there is
// one, else one sentence to a number), the checks that prove the build are a tick list of their own, and every formula
// prints on its own line so it can be copied. Only the layout changes: no word is added or dropped.
const buildLine=t=>formulaParts(t).map(p=>p.formula?`<code class="formula">${esc(p.text)}</code>`:clauses(p.text).map(para).join('<br>')).join('');
function fieldCell(h,k,text){
 if(h!=='Build specifications'||!['steps','acceptance'].includes(k))return para(text);
 const parts=weekParts(text);
 if(parts.steps.length)return planLines(parts,buildLine);
 const items=[...parts.lead,...(parts.done?[parts.done]:[])];
 if(items.length<2)return buildLine(text);
 return k==='steps'?`<ol class="steps">${items.map(x=>`<li>${buildLine(x)}</li>`).join('')}</ol>`
  :`<ul class="steps">${items.map(x=>`<li>${TICK}${buildLine(x)}</li>`).join('')}</ul>`;
}
function weekPlan(rows,nm){
 return rows.map(r=>{
  const parts=weekParts(readableField('actions',r.actions,nm.report));
  const who=['owner','hours'].filter(k=>str(String(r[k]??''))).map(k=>`${label(k)}: ${esc(r[k])}`).join(' · ');
  const notes=Object.entries(r).filter(([k,v])=>!HIDDEN.has(k)&&!['week','actions','owner','hours'].includes(k)&&str(String(v??''))).map(([k,v])=>`<p class="week-note"><b>${esc(FIELD_LABEL[k]||label(k))}:</b> ${para(readableField(k,v,nm.report))}</p>`).join('');
  return `<div class="week"><p class="week-head">${parts.done?'':TICK}Week ${esc(String(r.week??'').replace(/^week\s*/i,''))}${who?`<span class="week-who">${who}</span>`:''}</p>${planLines(parts)}${notes}</div>`;
 }).join('');
}
// Multi-line text (a drafted email, a checklist) arrives on one stored line with " ¶ " or "\n" markers, or real newlines:
// each is a line break, so no literal ¶ or \n ever prints (carried from the retired PDF).
const para=t=>String(t).split(/\s*¶\s*|\\n|\n+/).map(x=>x.trim()).filter(Boolean).map(esc).join('<br>');
const list=(xs,tag='ul')=>`<${tag}>${xs.map(x=>`<li>${esc(x)}</li>`).join('')}</${tag}>`;

function section(h,inner,{volume}){
 return `<section class="section" id="${slug(volume,h)}"><h1>${esc(TITLE[h]||h)}</h1>${inner}</section>`;
}
// Her words (27 Dec 2026): every buyer opens on a line that says they are ready, first thing on page 1.
export const READY_LINE="You're ready to start. This plan begins with what you already have.";
// The stored block's audit lines (its markers and fingerprints) stay in the JSON export; the buyer reads only the figures.
export const AUDIT_LINE=/^--- (END )?SPRY FINANCIAL MODEL|^(Corroboration )?SHA-256: /;
function moneyBlock(report){
 const block=financialBlockOf(report)||'';
 return block.split('\n').slice(1).filter(l=>l.trim()&&!AUDIT_LINE.test(l.trim())).map(l=>`<p>${esc(l)}</p>`).join('');
}

// §8b "Money you can keep" (frozen design v7 PD127, V30): built by code from the buyer's own answers (server/money-keep.mjs,
// the same call render-records counts printed rows from), never a model-written figure. The Blueprint prints the opener,
// each row with its arithmetic and guard lines and the lane total; the Workbook adds where each row comes from and where
// it happens. One lane only: the business lane in the Blueprint and business Workbook, the personal lane in the
// Personal Workbook (an individual buyer's rows are all personal). The net line prints only when the plan's new monthly
// spend is known (A > 0): "$0 new spend" for a plan that names paid tools would be a money claim we cannot trace.
// The lane total prints only when a row carries the buyer's own figure (the no-figure page-1 line points at §8b itself).
export const MONEY_TITLE='Money you can keep';
export const CLOSING_TITLE='Your next step';
// Her question 20 Dec 2026 ("what about the handoff for the customer's claude or chat or whatever llm they choose? is that in
// the workbook?"): both volumes name the AI handoff kit and how to start it, so the buyer never has to find it alone.
export const AI_HANDOFF_TITLE='Set it up in your own AI';
export const AI_HANDOFF_LINES=Object.freeze([
 'Your workspace has an AI handoff kit to download with this Blueprint. Open START-HERE.md in the zip first.',
 'It works with any AI you choose: ChatGPT, Claude, Gemini, Microsoft Copilot, Grok, Amazon Bedrock or another, on the web, the desktop app or the terminal, so it already knows your business, your rules, your prompts and the checks in this plan. Use the one your company approves.',
 'Prefer one file? The AI implementation handoff text file holds the same setup in one piece, ready to add to a project in the AI you use. A plan with a business side and a personal side has one such file for each side, so a shared project never holds the other side\'s work.']);
const aiHandoffHtml=()=>`<div class="callout"><p class="callout-label">${AI_HANDOFF_TITLE}</p>${AI_HANDOFF_LINES.map(t=>`<p>${esc(t)}</p>`).join('')}</div>`;
// The one optional next step (her ruling 27 Dec 2026: "no everyone sees it you never know who needs it"): every buyer type
// gets the same $10,000 offer, worded to fit them; the plan above stands complete without it. The terms here mirror the
// installation proposal and agreement: a 30-day schedule with dates set at kickoff, defects against the acceptance tests
// fixed for 30 days after acceptance, nothing binding before a separate signed agreement.
// The credit prints only on an order read as paid (complimentary === false); the two figures only when that order paid the
// full price. A discounted order is never shown an amount; a free or unread order is never told of a credit.
function creditSentence({complimentary,paidCents,inside}){
 if(complimentary!==false)return '';
 const who=inside?'paid':'you paid';
 if(paidCents===ASSESSMENT_CREDIT_CENTS)return `If you are eligible, the ${usdCents(ASSESSMENT_CREDIT_CENTS)} ${who} for this Blueprint counts toward it, which leaves ${usdCents(UPGRADE_BALANCE_CENTS)} to pay.`;
 return `If you are eligible, what ${inside?'was paid':'you paid'} for this Blueprint can count toward it.`;
}
const offerKind=(family,c1)=>family==='personal'?'household':family==='pe'?'pe':INSIDE_COMPANY_TYPES.includes(family)||INSIDE_COMPANY_TYPES.includes(c1)?'inside':family==='solo'?'solo':'owner';
const OFFER_LEAD={
 solo:'our team builds this plan with you',owner:'our team builds this plan with you and your team',inside:'our team builds this plan with your team',
 pe:'our team builds this plan with this company',household:'our team sets this plan up with you'};
const OFFER_FIT={
 solo:'Choose it when you want the plan running without spending your evenings building it. We train you to run it, and you own every file and account.',
 owner:'Your team learns to run it in two recorded training sessions, and your business owns every file and account.',
 inside:'Your team learns to run it in two recorded training sessions, and your company owns every file and account. Need a yes from someone else? Forward them this page: it says what we build, what it costs and how to start.',
 pe:'The price covers this one company; each other company is scoped and priced on its own. Its team learns to run it in two recorded training sessions, and the company owns every file and account.',
 household:'We show you how to run it, and every file and account stays yours. Know someone who runs a business? Pass this page on to them.'};
// The build offer's own words, one source for the Blueprint's last page and the slides' last slide.
export function offerCopy({family='owner',c1=''}={}){
 const kind=offerKind(family,c1),home=kind==='household';
 return {kind,home,title:'Rather have it built with you?',lead:`The SPRY AI Transformation: ${OFFER_LEAD[kind]}, on a 30-day schedule.`,
  weeks:home?'Week 1: we get your accounts and settings ready. Weeks 2 and 3: we set up and try out each plan with you. Week 4: we check it all works, show you how to run it and hand it over.'
   :'Week 1: kickoff and the account settings each plan needs. Weeks 2 and 3: we build and test them with you, in AI tools you already use or choose. Week 4: acceptance tests with you, training and handover.',
  fix:home?'Anything that does not pass those checks is fixed free for 30 days after you accept it.':'Anything that fails the agreed acceptance tests is fixed at no extra charge for 30 days after you accept it.',
  fit:OFFER_FIT[kind],price:`Price: ${usdCents(IMPLEMENTATION_TOTAL_CENTS)}.`,
  yes:(blueprintId='')=>`To say yes, email ${REPLY_TO} with the subject “Build it with me”${blueprintId?` and your Blueprint ID, ${blueprintId}`:''}. We confirm the scope with you, and nothing is binding until you sign a separate agreement.`};
}
export function nextStepHtml({family='owner',c1='',plans=[],complimentary=null,paidCents=null,blueprintId=''}={}){
 const offer=offerCopy({family,c1}),{kind,home,price}=offer,credit=creditSentence({complimentary,paidCents,inside:kind==='inside'});
 const list=plans.length?`<p>${home?'We agree with you what to set up first, starting from:':'We agree the scope with you first, starting from:'}</p><ul>${plans.map(p=>`<li>${esc(p)}</li>`).join('')}</ul>`:'';
 return `<p class="intro">Start with card 1 this week. Everything you need to set it up yourself is in this Blueprint and your Workbook.</p>${aiHandoffHtml()}`
  +`<div class="offer"><p class="offer-title display">${offer.title}</p><p>${offer.lead}</p>${list}<p>${offer.weeks}</p><p>${offer.fix}</p><p>${offer.fit}</p>`
  +`<p class="offer-price"><strong>${price}</strong>${credit?' '+esc(credit):''}</p>`
  +`<p>${esc(offer.yes(blueprintId))}</p></div>`
  +`<p>Want to talk first? You can request one free 45-minute call with our team about this Blueprint within 30 days of delivery, subject to availability. Write to ${esc(REPLY_TO)} to ask.</p>`;
}
const weeksOfferLine=household=>`<p class="notice">You can do every step above yourself. Rather have our team ${household?'set it up':'build it'} with you? See “${CLOSING_TITLE}” at the end of this Blueprint.</p>`;
// sections: the volume's own verified sections; figure A comes from their priced, cited monthly costs (all in this lane).
export function moneyFor(answers={},lane,now,sections={},edition=2){
 const a=answers?.v2&&typeof answers.v2==='object'?answers.v2:{};
 const m=moneyKeep({answers:a,pack:packOf(answers),new_tools:newToolsFromSections(sections,()=>lane),edition,...(Number.isFinite(now)?{now}:{})});
 const rows=m.rows.filter(r=>r.lane===lane&&str(r.what));
 return rows.length?{opener:openerFor(m.opener,rows),rows,lane:m.lanes[lane]||null}:null;
}
const WHERE=Object.freeze({'setup step 1':'Setup step 1','setup step 3':'Setup step 2',check:'A check you run on your bills',waiting:'Waiting on others',renewal:'At the renewal','renewal calendar':'Your renewal calendar',plan:'Your plan','pass on':'An idea to pass on'});
function moneyHtml(m,{full}){
 const row=r=>`<div class="money-row"><p><strong>${esc(r.what)}</strong></p>${r.math?`<p>${esc(r.math)}</p>`:''}${arr(r.lines).filter(Boolean).map(l=>`<p class="guard">${esc(l)}</p>`).join('')}${full?`<p class="meta">From your answer: ${esc(moneySourceLabel(r.from))} · Where it happens: ${esc(WHERE[r.where]||r.where||'a check')}</p>`:''}</div>`;
 const l=m.lane,foot=[l?.total_usd_year!=null?l.money_line:'',l&&l.A>0?l.net_line:''].filter(Boolean).map(x=>`<p class="intro">${esc(x)}</p>`).join('');
 return `<p class="intro">${esc(m.opener)}</p>${m.rows.map(row).join('')}${foot}`;
}

// The approval point and the per-card line, as the two callouts every card carries.
function approvalBox(f){
 return `<div class="callout approval"><p class="callout-label">Approval point</p><p>${esc(f.approval.line)}</p>${f.approval.acts.length?list(f.approval.acts):''}</div>`;
}
const r4bBox=f=>f.per_card_line?`<div class="callout r4b"><p>${esc(f.per_card_line)}</p></div>`:'';
// The lens is the pinned line ("EXPERT LENS: a veteran …"), which carries its own label.
const lensBox=f=>`<div class="callout lens"><p>${esc(f.lens)}</p></div>`;

// Plan at a glance: one summary box per card, three to a page (V1 card summary box).
function summaryBox(card,f,i,nm){
 const first=numberedSteps(card)[0]||'';
 return `<article class="summary" id="${slug('blueprint','card',card.workflow_id)}"><h2>${esc(cardTitle(card,i,nm))}</h2>
<p class="what">${esc(str(card.strategy).split(/(?<=[.!?])\s/)[0])}</p>${lensBox(f)}
<p><span class="k">First step</span> ${esc(first)}</p><p><span class="k">Approval point</span> ${esc(f.approval.line)}</p>${r4bBox(f)}
<p class="xref">Full plan: Workbook, card ${i+1}</p></article>`;
}
// The full card (R4c): header strip with card number and EXPERT LENS, stop or simplify first, the model's plan, numbered
// steps, the approval point and the R4b line on its first page.
function fullCard(card,f,i,nm){
 return `<article class="card" id="${slug('workbook','card',card.workflow_id)}">
<div class="strip"><span class="num">${i+1}</span><span class="strip-lens">${esc(f.lens)}</span></div>
<h2>${esc(cardTitle(card,i,nm))}</h2>${r4bBox(f)}
<div class="callout stop"><p class="callout-label">Stop or simplify first?</p><p>${esc(f.stop)}</p></div>
<p class="k">What good looks like</p><p>${para(card.strategy)}</p>
<p class="k">Mistakes to avoid</p>${list(items(card.mistakes))}
<p class="k">Steps</p><ol class="steps">${numberedSteps(card).map(s=>`<li>${esc(s.replace(/^\d+\.\s/,''))}</li>`).join('')}</ol>
<p class="k">When something is off</p><p>${para(card.exceptions)}</p>
<p class="k">Rhythm</p><p>${para(card.rhythm)}</p>
<p class="k">The one number to watch</p><p>${esc(card.one_number)}</p>
<p class="k">Recommendations</p>${list(items(card.recommendations))}
${approvalBox(f)}${card.unknowns_or_assumptions?`<p class="k">Assumptions to confirm</p><p>${para(card.unknowns_or_assumptions)}</p>`:''}</article>`;
}

// Growth moves (G2) and the sponsor memo (D1): the model's judgement with the code frames stored at publication (or
// computed from the answers while they still exist). A move's title is the library's own name, never model words.
function growthFor(data,answers,family){
 const rows=arr(data.sections?.[GROWTH]);if(!rows.length)return null;
 const g0=data.growth_frames&&Array.isArray(data.growth_frames.full)?data.growth_frames:growthFrames(data.sections,answers,family);
 const g={...g0,full:arr(g0.full).map(f=>f&&typeof f==='object'?{...f,lens:cleanLens(f.lens),worth:f.worth==null?f.worth:worthSentence(f.worth)}:f)};
 if(arr(g.full).length!==rows.length||rows.some((r,i)=>str(g.full[i]?.move_id)!==str(r.move_id)))throw Object.assign(new Error('RENDER_FRAMES_MISMATCH the growth frames do not match the moves'),{status:409});
 return {rows,full:g.full,rest:arr(g.rest)};
}
// M14 for business buyers; an individual gets the personal version with no business labels (design v7 G2.4, line 2937).
// A team inside a company grows its area, not the business (AI-leader paid run c222a69, 20 Dec 2026).
const GROWTH_TITLE=(household,inside=false)=>household?{blueprint:'Use your time back',workbook:'Your time-back moves in full'}:inside?{blueprint:'Grow your area',workbook:'Growth moves for your area in full'}:{blueprint:'Grow the business',workbook:'Growth moves in full'};
const moveTitle=(f,i)=>`Move ${i+1}. ${f.title||f.opportunity||'A move from your answers'}`;
function growthSummary(g){
 const boxes=g.rows.map((m,i)=>{const f=g.full[i];return `<article class="summary"><h2>${esc(moveTitle(f,i))}</h2><p class="what">${para(m.why)}</p>${lensBox(f)}<p><span class="k">What it is worth</span> ${esc(f.worth)}</p><p><span class="k">Approval point</span> ${esc(f.approval.line)}</p>${r4bBox(f)}<p class="xref">Full plan: Workbook, growth move ${i+1}</p></article>`;}).join('');
 const rest=g.rest.length?`<p class="k">The other moves we ranked</p>${list(g.rest.map(r=>r.opportunity))}`:'';
 return boxes+rest;
}
// pitchLabel: who the move is put to (a team, a household, or a one-person business that explains it in its own words).
function growthCard(m,f,i,pitchLabel='How to put it to your team'){
 return `<article class="card"><div class="strip"><span class="num">G${i+1}</span><span class="strip-lens">${esc(f.lens)}</span></div>
<h2>${esc(moveTitle(f,i))}</h2>${r4bBox(f)}
<p class="k">Why this move</p><p>${para(m.why)}</p>${m.pitch?`<p class="k">${esc(pitchLabel)}</p><p>${para(m.pitch)}</p>`:''}
<p class="k">What it is worth</p><p>${esc(f.worth)}</p>
<p class="k">What good looks like</p><p>${para(m.strategy)}</p>
<p class="k">Mistakes to avoid</p>${list(items(m.mistakes))}
<p class="k">Steps</p><ol class="steps">${numberedSteps(m).map(s=>`<li>${esc(s.replace(/^\d+\.\s/,''))}</li>`).join('')}</ol>
<p class="k">When something is off</p><p>${para(m.exceptions)}</p>
<p class="k">Rhythm</p><p>${para(m.rhythm)}</p>
<p class="k">The one number to watch</p><p>${esc(m.one_number)}</p>
<p class="k">Recommendations</p>${list(items(m.recommendations))}
${approvalBox(f)}</article>`;
}
function sponsorSection(data,answers,customer){
 const memo=arr(data.sections?.[SPONSOR])[0];if(!memo)return '';
 const f=data.sponsor_frame&&Array.isArray(data.sponsor_frame.cover)?data.sponsor_frame:sponsorFrame(answers,customer);
 if(!f)throw Object.assign(new Error('RENDER_SPONSOR_FRAME_MISSING a sponsor memo with no sponsor frame'),{status:409});
 return `${f.cover.map(l=>`<p class="intro">${esc(l)}</p>`).join('')}<div class="callout approval"><p>${esc(frameYes(f,answers))}</p></div><p>${para(memo.memo)}</p>${memo.metric_case?`<p class="k">What it does for ${esc(f.role)}</p><p>${para(memo.metric_case)}</p>`:''}`;
}

// Part F (§12): the security plan code built for this buyer (server/module-frames.mjs), printed as it was admitted:
// list A items that depend on the answers (the every-buyer items print with the notices), the §12 B rows with the cell
// the buyer's comfort level gets, and §12 F "When something goes wrong". No model words.
export const SECURITY_PLAN_TITLE='Your security plan';
const LEVEL_LABEL=Object.freeze({strict:'Strict',balanced:'Balanced',convenience:'Convenience-first'});
function securityPlanHtml(f){
 const relax=arr(f.never_relax).length?`<div class="callout never"><p class="callout-label">Never relax, for you</p>${f.never_relax.map(l=>`<p>${esc(l.text)}</p>`).join('')}</div>`:'';
 const rows=arr(f.rows_b).map(r=>`<tr><td>${esc(r.risk)}</td><td>${esc(r.applied)}${r.never_relaxes?' <em>(never relaxes)</em>':''}</td></tr>`).join('');
 return `<section class="section" id="blueprint-security-plan"><h1>${SECURITY_PLAN_TITLE}</h1>${relax}<table><thead><tr><th>Risk</th><th>Your setting: ${esc(LEVEL_LABEL[f.level]||'Balanced')}</th></tr></thead><tbody>${rows}</tbody></table><p class="k">When something goes wrong</p><ol>${arr(f.incident).map(l=>`<li>${esc(l.text)}</li>`).join('')}</ol></section>`;
}

// The free-order term prints only on an order read as complimentary. A render with no order (a sample made to be shown)
// prints no terms line: it read as a freebie on a sample (buyer read, 27 Dec 2026). The download route passes true when it
// could not read the order, so a buyer's failed read still keeps the stricter term.
function noticesSection(list,{complimentary}){
 const inner=list.map(n=>`<p class="notice"><span class="lead">${esc(n.lead)}</span> ${esc(n.body)}</p>`).join('')
  +`<div class="callout never"><p class="callout-label">Never relax, for everyone</p>${neverRelaxLines().map(l=>`<p>${esc(l.text)}</p>`).join('')}</div>`
  +(complimentary?'<p class="notice">A complimentary Blueprint carries no refund or $1,500 credit.</p>':'');
 return `<section class="section notices" id="blueprint-notices"><h1>Important notices</h1>${inner}</section>`;
}

const CSS=`${FONTS_SLOT}
@page{size:Letter;margin:0.75in 0.8in 0.85in;@bottom-left{content:var(--tab,"READ");font:600 7.5pt/1 "Inter";letter-spacing:.12em;color:${PALETTE.sage}}@bottom-right{content:counter(page);font:400 8pt/1 "Inter";color:${PALETTE.ink}}}
@page cover{margin:0;@bottom-left{content:none}@bottom-right{content:none}}
@page plan{@bottom-left{content:"PLAN";font:600 7.5pt/1 "Inter";letter-spacing:.12em;color:${PALETTE.sage}}}
@page modules{@bottom-left{content:"MODULES";font:600 7.5pt/1 "Inter";letter-spacing:.12em;color:${PALETTE.sage}}}
@page reference{@bottom-left{content:"REFERENCE";font:600 7.5pt/1 "Inter";letter-spacing:.12em;color:${PALETTE.sage}}}
*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:"Inter";font-size:10.5pt;line-height:15pt;color:${PALETTE.ink};font-variant-numeric:tabular-nums}
h1,h2,.display{font-family:"Instrument Serif";font-weight:400;color:${PALETTE.forest}}
h1{font-size:30pt;line-height:34pt;margin:0 0 14pt;break-after:avoid}h2{font-size:19pt;line-height:23pt;margin:0 0 8pt;break-after:avoid}
p{margin:0 0 7pt}ul,ol{margin:0 0 8pt;padding-left:16pt}li{margin:0 0 3pt}
.week{margin:0 0 16pt;border-top:1px solid #e3e0d4;padding-top:8pt}.week-head{font-weight:600;color:${PALETTE.forest};margin:0 0 6pt;break-after:avoid}.week-who{font-weight:400;color:${PALETTE.ink};margin-left:10pt}.week-line{margin:0 0 5pt;break-inside:avoid}ul.steps{list-style:none;margin:3pt 0 7pt;padding:0}ul.steps li,.week-done{position:relative;break-inside:avoid}ul.steps li{padding-left:18pt;margin:0 0 6pt}.tick{position:absolute;left:0;top:2.5pt;width:8pt;height:8pt;border:1.2px solid ${PALETTE.forest};border-radius:2px}.week-head:has(.tick){position:relative;padding-left:18pt}.week-done{background:#f3f1e8;border-radius:4pt;padding:6pt 8pt 6pt 26pt;margin:7pt 0}.week-done .tick{left:8pt;top:8.5pt}.week-note{font-size:9pt;line-height:13pt;color:#6b6a63;margin:0 0 4pt}
.cover{page:cover;height:11in;background:${PALETTE.forest};color:${PALETTE.oat};padding:1.1in 0.9in;display:flex;flex-direction:column;justify-content:space-between}
.cover .mark{font:600 13pt "Inter";letter-spacing:.02em;color:${PALETTE.lime}}.cover .display{color:${PALETTE.oat};font-size:52pt;line-height:54pt;margin:0}
.cover .meta{font-size:10pt;line-height:15pt}.cover .cover-line{border-top:1px solid ${PALETTE.sage};padding-top:10pt;font-size:9pt}
nav.contents{break-after:page}nav.contents .display{font-size:24pt;line-height:28pt;margin-bottom:10pt}nav.contents a{color:${PALETTE.ink};text-decoration:none}
nav.contents li{list-style:none;border-bottom:1px solid #e3e0d4;padding:1.5pt 0;font-size:9.5pt;line-height:13pt}nav.contents li.c{padding-left:14pt;font-size:9.5pt}nav.contents ol{padding:0}
.section{break-before:page}.plan{page:plan}.modules{page:modules}.reference{page:reference}
.record{break-inside:avoid;margin:0 0 12pt}.record.spec{break-inside:auto}.spec tr:not(:has(li)),.spec li{break-inside:avoid}.spec .record-head{break-after:avoid}.record-head{font-weight:600;color:${PALETTE.forest};margin-bottom:4pt}
table.fields{width:100%;border-collapse:collapse;font-size:9.5pt;line-height:13.5pt}table.fields th{width:30%;text-align:left;vertical-align:top;font-weight:600;color:${PALETTE.forest};padding:4pt 8pt 4pt 0;border-top:1px solid #e3e0d4}
table.fields td{vertical-align:top;padding:4pt 0;border-top:1px solid #e3e0d4}.src-addr{font-size:8pt;color:#6b6a63;word-break:break-all}
table.options{width:100%;border-collapse:collapse;font-size:8.5pt;line-height:12pt;margin-top:3pt}table.options th,table.options td{text-align:left;vertical-align:top;padding:3pt 4pt;border-top:1px solid #e3e0d4}table.options thead th{font-weight:600;color:${PALETTE.forest};border-top:none}table.options tr.chosen{background:#f3f1e8}.pick{font-size:7.5pt;font-weight:600;text-transform:uppercase;letter-spacing:.04em}.options-head{font-weight:600;color:${PALETTE.forest};font-size:9.5pt;margin:6pt 0 0}
.callout{border-left:3pt solid ${PALETTE.sage};background:${PALETTE.oat};padding:7pt 10pt;margin:0 0 9pt;break-inside:avoid}.callout p:last-child{margin-bottom:0}
.callout-label{font:600 7.5pt/1.3 "Inter";letter-spacing:.12em;text-transform:uppercase;color:${PALETTE.forest};margin-bottom:4pt}
.offer{border:1px solid ${PALETTE.forest};border-top:4pt solid ${PALETTE.forest};padding:9pt 11pt;margin:0 0 9pt;break-inside:avoid}.offer .offer-title{font-size:15pt;line-height:18pt;margin:0 0 5pt}.offer ul{margin:0 0 6pt}.offer-price{font-size:11.5pt;color:${PALETTE.forest}}
.callout.approval{border-left-color:${PALETTE.forest}}.callout.lens{border-left-color:${PALETTE.lime};background:#f3fbe6}.callout.r4b{border-left-color:${PALETTE.ink};background:#fff;border:1px solid ${PALETTE.ink};font-size:9pt}
.k{font:600 8pt/1.3 "Inter";letter-spacing:.1em;text-transform:uppercase;color:${PALETTE.sage};margin:10pt 0 3pt}
.summary{break-inside:avoid;min-height:2.95in;border-top:2pt solid ${PALETTE.forest};padding-top:8pt;margin-bottom:.12in;font-size:9.5pt;line-height:13pt}
.summary .callout{padding:5pt 8pt;margin-bottom:5pt}.summary .xref{color:${PALETTE.sage};font-size:8.5pt}.summary h2{font-size:15pt;line-height:18pt}
.card+.card{margin-top:22pt}.strip,.k{break-after:avoid}.plan+.plan,.modules+.modules,.reference+.reference{break-before:auto;margin-top:22pt}.strip{display:flex;gap:10pt;align-items:center;background:${PALETTE.forest};color:${PALETTE.oat};padding:6pt 10pt;margin-bottom:10pt;font-size:8.5pt}
.strip .num{font:400 20pt/1 "Instrument Serif";color:${PALETTE.lime}}ol.steps li{margin-bottom:4pt}code.formula{display:block;font-family:inherit;font-size:8.5pt;line-height:12pt;background:${PALETTE.oat};padding:3pt 6pt;margin:3pt 0;overflow-wrap:anywhere}
.notice{font-size:8.8pt;line-height:12.4pt}.notice .lead{font-weight:600;color:${PALETTE.forest}}
.intro{font-size:12pt;line-height:18pt}.ready{font-size:12pt;line-height:16pt;margin:0 0 3pt}#blueprint-executive-summary h1{margin-bottom:6pt}#blueprint-executive-summary .blueprint-id{margin-bottom:4pt}#blueprint-executive-summary .tiles,#blueprint-executive-summary .page-one-lines{margin-bottom:8pt}.blueprint-id{font-weight:600;color:${PALETTE.forest}}.page-one-lines{margin:0 0 12pt;break-inside:avoid}.page-one-lines div{display:grid;grid-template-columns:72pt 1fr;gap:8pt;padding:3pt 0;border-bottom:0.5pt solid ${PALETTE.sage}}.page-one-lines dt{font-weight:600}.page-one-lines dd{margin:0}.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8pt;margin:0 0 12pt;break-inside:avoid}.tile{border-top:3pt solid ${PALETTE.sage};background:${PALETTE.oat};padding:7pt 9pt}.tile p{margin:0 0 3pt}.tile .callout-label{font-weight:600}
.money-row{border-top:1px solid ${PALETTE.sage};padding:6pt 0;break-inside:avoid}.money-row p{margin:2pt 0}.money-row .guard{font-size:9pt;color:${PALETTE.ink}}.money-row .meta{font-size:9pt;color:${PALETTE.forest}}
/* New Blueprints only (edition 2): tables set a little tighter and a week or a table tail never strands on its own page. */
.e2 #blueprint-finished-work+.section{break-before:auto;margin-top:22pt}
#blueprint-your-agent{break-before:auto;break-inside:avoid;margin-top:22pt}
.e2 #blueprint-executive-summary table.fields{font-size:9pt;line-height:12pt}.e2 #blueprint-executive-summary table.fields th,.e2 #blueprint-executive-summary table.fields td{padding-top:3pt;padding-bottom:3pt}.e2 #blueprint-executive-summary>p.intro:last-child{font-size:9pt;line-height:12pt;margin:0}.e2 .week{break-inside:avoid}.e2 .spec tr:nth-last-child(-n+3){break-before:avoid}`;

function contents(entries){
 return `<nav class="contents" aria-label="Contents"><p class="display">Contents</p><ol>${entries.map(e=>`<li class="${e.kind==='card'?'c':'s'}"><a href="#${e.id}">${esc(e.title)}</a></li>`).join('')}</ol></nav>`;
}
// A long run with no space (a formula, a saved-prompt line, a web address) would run off the page: give it places to
// wrap. <wbr> adds no character, so a copy of the text stays exact. It goes after , ; ( / + = | ? _ and & where there is
// one, and every 24 characters where there is none. Only in the words on the page, never inside a tag or an &entity;.
const WRAP_AFTER=new Set([',',';','(','/','+','=','|','?','_','&amp;']);
export function breakable(html){
 return String(html).replace(/(<[^>]*>)|([^<]+)/g,(all,tag,text)=>tag||text.replace(/\S{29,}/g,run=>{
  const units=run.match(/&#?\w+;|./gsu);let out='',length=0;
  units.forEach((unit,i)=>{
   out+=unit;length++;
   if(i<units.length-1&&(length>=24||(length>=4&&WRAP_AFTER.has(unit)))){out+='<wbr>';length=0;}
  });
  return out;
 }));
}
function doc(title,body,{edition=1,lang='en-US'}={}){
 return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body${edition>=2?' class="e2"':''}>${breakable(body)}</body></html>`;
}

// Both volumes for one publication. data: publicationExport() output (structured). Returns, per volume, the HTML and the
// outline it must print: [{kind:'section'|'card', title, id}], in order.
export const WORDS_TITLE='Words to keep in your messages';
const unhtml=h=>String(h).replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ');
// The Workbook section of pinned lines, or '' when the order switches none on (or every one already printed).
export function pinnedWords(answers={},printedHtml=''){
 const pack=PACKS[packOf(answers)];if(!pack)return '';
 const n=answers?.v2?.trade?.normaliser&&typeof answers.v2.trade.normaliser==='object'?answers.v2.trade.normaliser:{};
 const seen=unhtml(printedHtml),groups=[];
 for(const g of pinnedSetsFor(pack,{normaliserSets:Array.isArray(n.line_sets)?n.line_sets:[],safetyFlag:n.safety_flag===true,hipaaTick:pack.lane!=='personal'&&healthSignal(answers?.v2),state:buyerState(answers)})){
  const fresh=g.lines.filter(t=>!seen.includes(t.replace(/\s+/g,' ')));if(fresh.length)groups.push({...g,lines:fresh});
 }
 if(!groups.length)return '';
 const body=groups.flatMap(byReader).map(g=>`<div class="callout"><p class="callout-label">${esc(g.use)}</p>${g.lines.map(t=>`<p>${esc(t)}</p>`).join('')}</div>`).join('');
 return `<section class="section reference" id="workbook-words-to-keep"><h1>${WORDS_TITLE}</h1><p class="intro">Use these words exactly as written wherever the label says. Fill anything in [brackets] before you use it.</p>${body}</section>`;
}

// Where a target's number came from, printed only for a publication that records its figures (an older one has none).
const ESTIMATE_LINE='Targets are estimates from your own answers unless a published figure is named beside them.';
const FIGURES_TITLE='Published figures for your trade';
function figuresHtml(figures,id){
 return `<section class="section reference" id="${id}"><h1>${FIGURES_TITLE}</h1><ul>${figures.map(f=>`<li>“${esc(f.quote)}”<br><a href="${esc(f.source_url)}">${esc(sourceLinkLabel(f.source_url))}</a>, ${esc(monthYear(f.as_of))}</li>`).join('')}</ul></section>`;
}

export function blueprintVolumes(data,{answers={},preparedFor='',complimentary=null,paidCents=null,lane=''}={}){
 // Combined buyers (PD87): the Workbook is printed per lane; the personal lane is the separate Personal Workbook.
 const allAnswers=answers;
 if(lane){data=laneData(data,lane);answers=laneAnswers(answers,lane);}
 if(!data?.sections)throw Object.assign(new Error('RENDER_NOT_STRUCTURED a verified structured publication is required'),{status:409});
 const missing=unplacedSections(data.sections);
 if(missing.length)throw Object.assign(new Error('RENDER_SECTION_UNPLACED '+missing.join(', ')),{status:500});
 const family=buyerFamily(answers),household=family==='personal',nm=names(data);
 const cards=withPromptTruth(arr(data.sections[CARD]),arr(data.sections[PROMPTS])),frames=framesFor(data,answers);
 const customer=str(preparedFor)||(household?'you':'the customer named at checkout');
 const list=notices({customer,releaseDate:plainDate(data.published_at)||'the date on the cover',version:Number.isSafeInteger(data.version)&&data.version>0?String(data.version):'1',blueprintId:data.blueprint_id||null,preview:data.preview===true,contact:REPLY_TO,household,localCodeOnly:data.wording_edition>=2&&localCodeTrade(allAnswers),healthWords:healthWordsFor(allAnswers,data.wording_edition||1)});
 const coverLine=line('r4b_cover_line');
 const id=blueprintIdText(data.blueprint_id,{preview:data.preview===true});

 // The Blueprint (the read).
 const bOut=[],bBody=[];
 const addB=(h,inner)=>{if(!hasRows(data,h))return;bOut.push({kind:'section',title:TITLE[h]||h,id:slug('blueprint',h)});bBody.push(section(h,inner,{volume:'blueprint'}));};
 const exec=arr(data.sections['Executive summary'])[0]||{};
 const recorded=Array.isArray(data.benchmarks),figures=recorded?data.benchmarks.filter(figureShape):[];
 const basis=recorded?`<p class="intro">${esc(ESTIMATE_LINE)}</p>`:'';
 // C4: page 1's three tiles, worked out in code from the order (blueprint-plan.mjs pageOneFor), never model words.
 const p1=pageOneFor(allAnswers,data.sections,{now:Date.parse(data.published_at),edition:data.wording_edition||1}),tiles=pageOneTiles(p1),p1Lines=pageOneLines(p1);
 const tilesHtml=(tiles.length?`<div class="tiles">${tiles.map(t=>`<div class="tile"><p class="callout-label">${esc(t.label)}</p><p>${esc(t.text)}</p></div>`).join('')}</div>`:'')
  +(p1Lines.length?`<dl class="page-one-lines">${p1Lines.map(l=>`<div><dt>${esc(l.label)}</dt><dd>${esc(l.text)}</dd></div>`).join('')}</dl>`:'');
 // Her ruling 18 Dec 2026: the Blueprint shows it understands the business before it shows any plan (server/understand-business.mjs).
 const known=household||lane==='personal'?null:understandBusiness(allAnswers?.v2&&typeof allAnswers.v2==='object'?allAnswers.v2:{});
 if(known&&known.rows.length){bOut.push({kind:'section',title:known.title,id:'blueprint-understand'});
  const rowsHtml=known.rows.map(r=>`<div><dt>${esc(r.label)}</dt><dd>${esc(r.text)}${r.suggested?` <em class="suggested">(${esc(SUGGESTED_MARK)})</em>`:''}</dd></div>`).join('');
  const gap=known.missing.length?`<p class="notice">Not answered yet: ${esc(known.missing.join(' and ').toLowerCase())}. The plan below assumes nothing about them; tell us and the plan is checked against your answer.</p>`:'';
  bBody.push(`<section class="section" id="blueprint-understand"><h1>${esc(known.title)}</h1><p class="intro">${esc(known.intro)}</p><dl class="page-one-lines">${rowsHtml}</dl>${gap}</section>`);}
 addB('Executive summary',`<p class="ready">${esc(READY_LINE)}</p>${id?`<p class="blueprint-id">Blueprint ID: ${esc(id)}</p>`:''}${tilesHtml}<p class="intro">${para(exec.outcome)}</p><div class="callout r4b"><p>${esc(coverLine)}</p></div>${recordTable('Executive summary',[Object.fromEntries(Object.entries(exec).filter(([k])=>k!=='outcome'))],nm)}${basis}`);
 // The dashboard we picked for an unsure buyer is named here: page 1 is full, and one more row prints it on two sheets.
 const dash=unsurePick(answers?.v2||answers),dashHtml=dash?`<p class="dashboard-line"><b>Your dashboard:</b> ${esc(UNSURE_DASH_LINES[dash.home])}</p>`:'';
 // Who says yes, once, near the front (owner ruling 27 Dec 2026): every page after it says "the Approver".
 const who=approverList(answers,{family,decisions:data.decisions||null,ids:arr(data.sections['Workflow inventory']).map(r=>r.workflow_id),names:nm});
 const whoHtml=who?`<div class="callout approval who-says-yes"><p class="callout-label">${esc(LIST_TITLE)}</p><p>${esc(approverIntro(who,'these pages say'))}</p><ul>${approverLines(who).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'';
 addB('First five weeks',whoHtml+weekPlan(arr(data.sections['First five weeks']),nm)+dashHtml+weeksOfferLine(household));
 if(figures.length){bOut.push({kind:'section',title:FIGURES_TITLE,id:'blueprint-figures'});bBody.push(figuresHtml(figures,'blueprint-figures'));}
 const finished=arr(data.sections['Finished work']);
 if(finished.length){bOut.push({kind:'section',title:'Finished work',id:'blueprint-finished-work'});
  const li=finished.map(r=>{const wf=str(r.workflow_id),kind=str(r.deliverable_kind);return `<li><strong>${esc(wf)}${nm.get(wf)?' · '+esc(nm.get(wf)):''}</strong>${kind?' — '+esc(label(kind).toLowerCase()):''}</li>`;}).join('');
  bBody.push(`<section class="section" id="blueprint-finished-work"><h1>Finished work</h1><p class="intro">Each workflow comes with work that is ready to use: copy it as written and fill only the [square brackets]. The full text, the prompt and a worked example for each are in the Workbook, under Finished work.</p><ul>${li}</ul></section>`);}
 if(cards.length){bOut.push({kind:'section',title:'Plan at a glance',id:'blueprint-plan-at-a-glance'});
  const boxes=cards.map((c,i)=>{bOut.push({kind:'card',title:cardTitle(c,i,nm),id:slug('blueprint','card',c.workflow_id)});return summaryBox(c,frames[i],i,nm);}).join('');
  bBody.push(`<section class="section" id="blueprint-plan-at-a-glance"><h1>Plan at a glance</h1><p>Your ${cards.length} plans, each summed up in one box. The full plan for each is in the Workbook.</p>${boxes}</section>`);}
 const growth=growthFor(data,answers,family);
 if(growth){bOut.push({kind:'section',title:GROWTH_TITLE(household,INSIDE_COMPANY_TYPES.includes(allAnswers?.v2?.c1)).blueprint,id:'blueprint-growth-moves'});growth.rows.forEach((m,i)=>bOut.push({kind:'move',title:moveTitle(growth.full[i],i),id:'blueprint-move-'+(i+1)}));bBody.push(`<section class="section" id="blueprint-growth-moves"><h1>${GROWTH_TITLE(household,INSIDE_COMPANY_TYPES.includes(allAnswers?.v2?.c1)).blueprint}</h1>${growthSummary(growth)}</section>`);}
 addB(FINANCIAL_HEADING,moneyBlock(data.report));
 const moneyLane=lane||(household?'personal':'business'),money=moneyFor(allAnswers,moneyLane,Date.parse(data.published_at),data.sections,data.wording_edition||1);
 if(money){bOut.push({kind:'section',title:MONEY_TITLE,id:'blueprint-money-you-can-keep'});bBody.push(`<section class="section" id="blueprint-money-you-can-keep"><h1>${MONEY_TITLE}</h1>${moneyHtml(money,{full:false})}</section>`);}
 addB('What we would skip',recordTable('What we would skip',arr(data.sections['What we would skip']),nm));
 const sec=data.module_frames?.security||securityFrame(answers);
 if(sec){bOut.push({kind:'section',title:SECURITY_PLAN_TITLE,id:'blueprint-security-plan'});bBody.push(securityPlanHtml(sec));}
 if(hasRows(data,'Security and permissions'))bBody.push(`<p class="notice">Each workflow's data, access and retention rules are in the Workbook, under Security summary.</p>`);
 // Her go, 27 Dec 2026: the Blueprint says whether an agent would help, in the same words the kit uses (never model
 // words). Only for an order that answered the three agent questions; the personal lane has no agent pack.
 const agent=lane==='personal'?null:agentPick(allAnswers);
 if(agent){const startId=[...arr(data.sections['30/60/90 roadmap']),...arr(data.sections['Workflow inventory'])].map(r=>r.workflow_id).find(w=>nm.get(w));
  if(startId){bOut.push({kind:'section',title:'Your agent',id:'blueprint-your-agent'});
   bBody.push(`<section class="section" id="blueprint-your-agent"><h1>Your agent</h1><p>${esc(agent.reason)}</p><p>Start with <strong>${esc(nm.get(startId))}</strong>. Run it yourself until five real runs in a row come out right. If the work still arrives when nobody is there, an agent is a good next step. If not, you do not need one.</p></section>`);}}
 const sponsorHtml=sponsorSection(data,answers,str(preparedFor));
 if(sponsorHtml){bOut.push({kind:'section',title:'For your sponsor',id:'blueprint-sponsor-memo'});bBody.push(`<section class="section" id="blueprint-sponsor-memo"><h1>For your sponsor</h1>${sponsorHtml}</section>`);}
 // The founder's own note from her review (owner_notes), printed as she wrote it, before the notices.
 const note=str(data.owner_notes).trim();
 if(note){bOut.push({kind:'section',title:'A note from our team',id:'blueprint-owner-note'});bBody.push(`<section class="section" id="blueprint-owner-note"><h1>A note from our team</h1>${note.split(/\n+/).map(p=>`<p>${esc(p)}</p>`).join('')}</section>`);}
 // The one closing offer and the free call (nextStepHtml), before the notices.
 const closing=nextStepHtml({family,c1:allAnswers?.v2?.c1,plans:cards.slice(0,3).map((c,i)=>cardTitle(c,i,nm)),complimentary,paidCents,blueprintId:id===data.blueprint_id?id:''});
 bOut.push({kind:'section',title:CLOSING_TITLE,id:'blueprint-next-step'});bBody.push(`<section class="section" id="blueprint-next-step"><h1>${CLOSING_TITLE}</h1>${closing}</section>`);
 bOut.push({kind:'section',title:'Important notices',id:'blueprint-notices'});bBody.push(noticesSection(list,{complimentary:complimentary===true}));
 const cover=`<div class="cover"><p class="mark">spry.</p><div><p class="display">Your AI Blueprint</p><p class="meta">Prepared for ${esc(customer)}<br>Published ${esc(plainDate(data.published_at)||'')}${id?`<br>Blueprint ID ${esc(id)}`:''}</p></div><p class="cover-line">${esc(coverLine)}</p></div>`;
 const blueprint={html:doc('SPRY AI Blueprint',cover+contents(bOut)+bBody.join(''),{edition:data.wording_edition}),outline:bOut};

 // The Workbook (the plan).
 const wOut=[],wBody=[];
 wOut.push({kind:'section',title:'How the two volumes work',id:'workbook-how'});
 wBody.push(`<section class="section" id="workbook-how"><h1>How the two volumes work</h1><p class="intro">Read the Blueprint first: it is the plan on one page, your first weeks and every card in a box. This Workbook is where you do the work: every card in full, the modules and the reference pages you build from. Then open your download folder and start with START-HERE.</p>${aiHandoffHtml()}</section>`);
 if(cards.length){wOut.push({kind:'section',title:'Your workflow plans',id:'workbook-cards'});
  const full=cards.map((c,i)=>{wOut.push({kind:'card',title:cardTitle(c,i,nm),id:slug('workbook','card',c.workflow_id)});return fullCard(c,frames[i],i,nm);}).join('');
  wBody.push(`<section class="section plan" id="workbook-cards"><h1>Your workflow plans</h1><p>Each card opens with its number and the expert whose view it is written from.</p>${basis}</section><div class="plan">${full}</div>`);}
 if(growth){wOut.push({kind:'section',title:GROWTH_TITLE(household,INSIDE_COMPANY_TYPES.includes(allAnswers?.v2?.c1)).workbook,id:'workbook-growth-moves'});growth.rows.forEach((m,i)=>wOut.push({kind:'move',title:moveTitle(growth.full[i],i),id:'workbook-move-'+(i+1)}));wBody.push(`<section class="section plan" id="workbook-growth-moves"><h1>${GROWTH_TITLE(household,INSIDE_COMPANY_TYPES.includes(allAnswers?.v2?.c1)).workbook}</h1>${growth.rows.map((m,i)=>growthCard(m,growth.full[i],i,household?'How to put it to your household':soloBuyer(answers)?'How to explain it':'How to put it to your team')).join('')}</section>`);}
 const addW=(h,cls)=>{if(!hasRows(data,h))return;wOut.push({kind:'section',title:TITLE[h]||h,id:slug('workbook',h)});wBody.push(section(h,(h===SUGGESTED?basis:'')+recordTable(h,h==='30/60/90 roadmap'?oneCheckRows(data.sections[h]):arr(data.sections[h]),nm),{volume:'workbook'}).replace('class="section"',`class="section ${cls}"`));};
 addW('Finished work','plan');
 for(const h of MODULE_SECTIONS)addW(h,'modules');
 if(money){wOut.push({kind:'section',title:MONEY_TITLE+', in full',id:'workbook-money-you-can-keep'});wBody.push(`<section class="section modules" id="workbook-money-you-can-keep"><h1>${MONEY_TITLE}, in full</h1>${moneyHtml(money,{full:true})}</section>`);}
 for(const h of REFERENCE_SECTIONS)addW(h,'reference');
 if(figures.length){wOut.push({kind:'section',title:FIGURES_TITLE,id:'workbook-figures'});wBody.push(figuresHtml(figures,'workbook-figures'));}
 // The vendor pages behind the plan's prices and features, numbered as the field text cites them (carried from the
 // retired PDF's appendix; design v7 PD298: a vendor fact prints with its source and date).
 const sources=parseBlueprint(str(data.report))?.sections.find(x=>x.appendix)?.appendix||[];
 if(sources.length){wOut.push({kind:'section',title:'Sources we checked',id:'workbook-sources'});wBody.push(`<section class="section reference" id="workbook-sources"><h1>Sources we checked</h1><p>The public vendor pages read for this Blueprint, numbered as the text cites them. Prices and features are as each page showed them on the date checked; confirm with the vendor before you buy.</p>${sources.map(e=>`<div class="record"><p class="record-head">${esc(e.title)}</p>${e.pairs.length?`<table class="fields"><tbody>${e.pairs.map(sourceRow).join('')}</tbody></table>`:''}${(e.lines||[]).map(l=>`<p>${esc(l)}</p>`).join('')}</div>`).join('')}</section>`);}
 // Tools the client asked about after delivery, outside the ones they named: their own section, never mixed into sources.
 const outside=parseBlueprint(str(data.report))?.sections.find(x=>x.suggestions);
 if(outside){wOut.push({kind:'section',title:outside.heading,id:'workbook-tools-to-check'});wBody.push(`<section class="section reference" id="workbook-tools-to-check"><h1>${esc(outside.heading)}</h1><p>${esc(outside.note)}</p>${outside.suggestions.map(e=>`<div class="record"><p class="record-head">${esc(e.title)}</p>${e.pairs.length?`<table class="fields"><tbody>${e.pairs.map(sourceRow).join('')}</tbody></table>`:''}</div>`).join('')}</section>`);}
 // The pinned lines this order's pack and trade switch on (line-sets.mjs pinnedSetsFor), word for word, each set under
 // where it is used. A line already printed above or in the notices is not repeated. Wired 20 Dec 2026: until then no
 // Blueprint printed them (linesFor had no caller) and the founder digest flagged every set as missing.
 const words=pinnedWords(answers,[...bBody,...wBody].join(' ')+' '+list.map(n=>n.lead+' '+n.body).join(' '));
 if(words){wOut.push({kind:'section',title:WORDS_TITLE,id:'workbook-words-to-keep'});wBody.push(words);}
 wOut.push({kind:'section',title:'Important notices',id:'workbook-notices'});wBody.push(noticesSection(list,{complimentary:complimentary===true}).replace('id="blueprint-notices"','id="workbook-notices"'));
 const wCover=`<div class="cover"><p class="mark">spry.</p><div><p class="display">${lane==='personal'?'Your Personal Workbook':'Your Workbook'}</p><p class="meta">Prepared for ${esc(customer)}${id?`<br>Blueprint ID ${esc(id)}`:''}</p></div><p class="cover-line">${esc(coverLine)}</p></div>`;
 const workbook={html:doc(lane==='personal'?'SPRY AI Personal Workbook':'SPRY AI Blueprint Workbook',wCover+contents(wOut)+wBody.join(''),{edition:data.wording_edition}),outline:wOut};
 return {blueprint,workbook,notices:list,version:CURRENT_VERSION};
}

// The @font-face rules for the two embedded families, from the font bytes (base64). Only these families exist on the page.
// Static instances only (Inter 400, 600, italic): Chromium draws a variable font's named weights as /Type3 glyphs.
export const FONT_FILES=Object.freeze({inter:'Inter-Regular.ttf',interSemiBold:'Inter-SemiBold.ttf',interItalic:'Inter-Italic.ttf',serif:'InstrumentSerif-Regular.ttf',serifItalic:'InstrumentSerif-Italic.ttf'});
export function fontFaces(fonts){
 const face=(family,b64,{weight='400',style='normal'}={})=>`@font-face{font-family:"${family}";src:url(data:font/ttf;base64,${b64}) format("truetype");font-weight:${weight};font-style:${style};font-display:block}`;
 return [face(FONT_FAMILIES.text,fonts.inter),face(FONT_FAMILIES.text,fonts.interSemiBold,{weight:'600'}),face(FONT_FAMILIES.text,fonts.interItalic,{style:'italic'}),face(FONT_FAMILIES.display,fonts.serif),face(FONT_FAMILIES.display,fonts.serifItalic,{style:'italic'})].join('\n');
}
export const withFonts=(html,fonts)=>html.replace(FONTS_SLOT,()=>fontFaces(fonts));
