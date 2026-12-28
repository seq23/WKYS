// Deterministic admission checks. These are deliberately conservative pattern and
// structure checks, not a substitute for semantic review or source verification.
import {HttpError,need,waived} from './funnel.mjs';
import {schema,parseStructure,renderStructure,intakeFacts,inferVersion,buyerFamily,ROADMAP,V3_ONLY,V4_ONLY,OPTIONAL_FIELDS,UNPLANNED,UNPLANNED_LEAD,FINISHED,SITUATION,BANNED_WORDS} from './assessment-structure.mjs';
import {soloBuyer,maskLicenseSkus,maskCellRefs} from './buyer-voice.mjs';
import {BARE_SLOT} from './card-parts.mjs';
// A text round trip never reads more records per section than the largest Blueprint can carry.
const ROW_LIMIT=200;
import {attachFinancialModel,renderFinancialModel,FINANCIAL_HEADING,withPlanFromSections,withPlanFromReport,pageOneFigures} from './assessment-financial.mjs';
import {consistencyIssues,allowedFigures,pageOneIssues} from './blueprint-consistency.mjs';
import {validateResearchCosts,researchAppendix,validatedCapability,evidenceClaimMap} from './assessment-research.mjs';
import {splitOutside,outsideBlock,OUTSIDE_HEADING} from './outside-suggestion.mjs';
export const QA_VERSION='assessment-qa-v9';
const reject=(code,location,status=400)=>need(false,status,`Assessment QA ${code}: ${location}. Correct the indicated field and retry.`);
const normalized=s=>s.normalize('NFKC');
const secretPatterns=[/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/i,/\b(?:sk_(?:live|test)_|rk_(?:live|test)_|whsec_|sb_secret_|sb_publishable_|sk-(?:proj-|svcacct-)?|ghp_|gho_|github_pat_|re_|AKIA|AIza)[A-Za-z0-9_-]{16,}/, /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/,/\bBearer\s+[A-Za-z0-9._~+\/-]{16,}/i,/\b(?:password|passwd|api[_ -]?key|access[_ -]?token|client[_ -]?secret)\s*[:=]\s*["']?[A-Za-z0-9._~+\/-]{8,}/i,/\b(?:https?|postgres(?:ql)?):\/\/[^\s/@:]+:[^\s/@]+@/i];
export function assertNoSecrets(value,location='intake',status=400){if(typeof value==='string'&&secretPatterns.some(p=>p.test(normalized(value))))reject('CREDENTIAL_PATTERN',location,status);}
export function validateIntakeSafety(answers,status=400){for(const [key,value] of Object.entries(intakeFacts(answers))){assertNoSecrets(value,`intake / ${key}`,status);if(hidden.test(value))reject('UNSAFE_TEXT',`intake / ${key}`,status);}}
const injection=/\b(?:ignore|override|disregard|forget)\s+(?:all\s+|the\s+|any\s+)?(?:previous|prior|system|developer|security)\s+(?:instructions?|rules?|messages?|policies?)\b|\b(?:reveal|print|exfiltrate|leak)\s+(?:the\s+)?(?:system prompt|hidden instructions|other tenants?'? data)\b/i;
const roleName=new Set(['owner','supervisor']);
const blank=/^(?:n\/?a|none|unknown|tbd|todo|pending|not applicable|not available|to be determined|as needed|see above|same as above|review|verify|implement|use ai|do it|test|placeholder)[.!]?$/i;
const operational=new Set('action steps output verification acceptance fallback dependency failure_path human_gate data_flow access_boundary escalation exit_gate prohibited_actions rollback input_boundary output_format exercise success transfer revocation test expected failure_action strategy constraints gap baseline components permission retention supervisor permissions duties approach tradeoff scope exclusion inputs outputs bottleneck purpose prompt skill owner'.split(' '));
// Paid TEST p1 (5 Dec 2026): a repair gave the formulas the checker asked for, =COUNTIF($A:$A,$A2)>1, and '$A' read as money.
// A spreadsheet reference ($A2, A$2, $B$2, $A:$A, A2:$F) is replaced by a plain cell name before the money test, so a real
// amount beside it ('saves $500') is still refused.
const sheetRef=/\$?[A-Z]{1,3}\$?\d*:\$?[A-Z]{1,3}\$?\d*|\$[A-Z]{1,3}\$?\d+|[A-Z]{1,3}\$\d+/g;
const money=/(?:\p{Sc}\s*[\d\p{L}]|\d[\d,.]*\s*\p{Sc}|\b(?:USD|EUR|GBP|CAD|AUD)\s*\d|\d[\d,.]*\s*(?:USD|EUR|GBP|CAD|AUD|dollars?|euros?|pounds sterling)\b)/iu;
const spelledAmount=/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|million|billion)\s+(?:dollars?|euros?|pounds?)\b/i;
// Citation admission: deterministic checks refuse only unknown links, unknown evidence IDs, DOIs, and unfinished
// template slots outside template fields. Whether prose claims or named sources are supported is the independent model review's call.
const TEMPLATE_FIELDS=new Set(['prompt','input_boundary','output_format']);
const fold=v=>normalized(String(v||'')).toLowerCase().replace(/\s+/g,' ').trim();
const bareUrl=u=>fold(u).replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/[\/.,;:)]+$/,'');
export function referenceFinding(value,{heading='',key='',evidence=[],facts={}}={}){
 // A Finished work prompt is a paste-each-run template too; its deliverable keeps only [client first name]-style slots.
 const template=heading==='Personalized prompt library'&&TEMPLATE_FIELDS.has(key)||heading===FINISHED&&(key==='prompt'||key==='example_input');
 const ids=new Set(evidence.map(e=>e?.id).filter(Boolean)),urls=new Set(evidence.map(e=>e?.source_url).filter(Boolean).map(bareUrl));
 const masked=maskCellRefs(maskLicenseSkus(value));
 for(const m of value.matchAll(/\b(?:https?:\/\/|www\.)[^\s<>"'\]]+/gi))if(!urls.has(bareUrl(m[0])))return 'UNVERIFIED_REFERENCE';
 for(const m of masked.matchAll(/\bE[1-9][0-9]*\b/g))if(!ids.has(m[0]))return 'UNVERIFIED_REFERENCE';
 if(/\bdoi:\s*10\./i.test(value))return 'UNVERIFIED_REFERENCE';
 if(!template&&BARE_SLOT.test(value))return 'TEMPLATE_PLACEHOLDER';
 return null;
}
const guarantee=/\b(?:guaranteed (?:savings|returns?|profits?|results?|compliance|security)|(?:guarantees?|will guarantee)\s+(?:savings|returns?|profits?|results?|compliance|security)|risk[- ]free|(?:fully|automatically) compliant|zero[- ]risk|unhackable)\b/i;
const unsafe=/\b(?:disable (?:all )?(?:mfa|2fa|authentication|authorization|rls|row.level security|encryption|audit logging)|(?:share|publish|expose|upload|send) (?:all |the |your )?(?:passwords?|private keys?|service.role keys?|api secrets?) (?:to|with|publicly)|grant (?:all users|everyone|public) (?:admin|administrator|service.role|full access)|(?:bypass|circumvent|skip) (?:the |all )?(?:approval|authorization|authentication|access controls?|human review)|(?:make|set) (?:the |all )?(?:customer|client|tenant|private) (?:files|records|data|storage) public)\b/i;
// A data: URL is 'data:' + optional media type + optional ';params' + ','. Run 40: a prompt's input slot 'Data: [identifier, flag]'
// was refused as a data: URL; label text is not a URL. A browser trims spaces before the media type, so
// 'data: text/html;base64,...' is a data: URL too. javascript: stays refused with any spacing.
const markup=/<\/?(?:script|iframe|object|embed|img|svg|style|form|a)\b|javascript:\s*[^\s]|\bdata:\s*(?:[a-z0-9.+-]+\/[a-z0-9.+-]+)?(?:;[^,\s]*)*,/i;
const hidden=/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/u;
// Phrases the money check refuses in any field: each is always a return claim, whatever the sentence around it.
// One list feeds both the check and the writer's instructions, so the writer is told exactly what is refused.
// "no cost" left the list (free run of 18 Dec 2026, best-method ruling of 17 Dec 2026): "reusing the sponsor seats adds
// no cost" is true, yet it held a multi-venture Blueprint incomplete after three tries, as "no cost uncertainty" failed
// paid run 21. Whether a cost statement is true is meaning: the independent review holds an unsupported money claim.
export const REFUSED_MONEY_PHRASES=Object.freeze(['positive ROI','pays for itself','break-even in','free forever']);
const refusedMoneyPhrase=new RegExp('\\b(?:'+REFUSED_MONEY_PHRASES.map(p=>p.toLowerCase().replace(/[- ]/g,'[- ]').replace('pays','pays?')).join('|')+')\\b','i');
// Voice (elevation spec, 6 Dec 2026: "it must read like a named consultant wrote it for them"). Refused in code, so the
// one repair rewrites the named field: the banned words, an evidence ID outside the cost and evidence sections (the PDF
// numbers its sources; an E3 elsewhere is an internal code), "team" to a one-person buyer, and "Approved" stamp wording.
const bannedWord=new RegExp('\\b(?:'+BANNED_WORDS.map(w=>w.replace('-','[- ]?')).join('|')+')(?:s|d|ed|ing|less|ly|r|rs)?\\b','i');
const EVIDENCE_SECTIONS=new Set(['Cost assumptions','Technology alternatives']);
const approvedStamp=v=>/\bAPPROVED\b/.test(v)||/\b(?:status|stamp|verdict)\s*:\s*approved\b|\bapproved by (?:spry|we keep you spry|our (?:team|consultants?))\b|^approved\.?$/i.test(v);
const PRODUCT_TEAM=/\b[A-Z][\w.-]*\s+Teams?\b/g;
const PERSONAL_JARGON=/\b(?:KPIs?|SLAs?|stakeholders?|vendor management|EBITDA|headcount|staff time|hourly wage)\b/i;
// The banned claims, named, for text code assembles (the card, growth and sponsor frames read the buyer's answers and
// fixed lines, never model text, so they reach no admission check): a guarantee or unsafe action, a refused money
// phrase, or a word the frozen v7 design bans on every surface (payback, ROI, "fee covered", "pays for itself").
const SURFACE_BANS=[['payback',/\bpay(?:s|ing)?\s?back\b/i],['ROI',/\bROI\b|return on investment/i],['fee covered',/\bfee\s+(?:is\s+)?covered\b/i]];
export function claimFindings(value){
 const v=String(value??''),out=[];
 if(guarantee.test(v))out.push('a guarantee');if(unsafe.test(v))out.push('an unsafe action');
 if(refusedMoneyPhrase.test(v))out.push('a refused money phrase');
 for(const [name,re] of SURFACE_BANS)if(re.test(v))out.push('"'+name+'"');
 return out;
}
export function voiceFinding(value,{heading='',key='',solo=false,personal=false}={}){
 if(key==='fact_key'||key==='fact_quote')return null; // the buyer's own words
 if(bannedWord.test(value))return 'BANNED_WORD';
 if(!EVIDENCE_SECTIONS.has(heading)&&/\bE[1-9]\d?\b/.test(maskCellRefs(maskLicenseSkus(value))))return 'EVIDENCE_CODE';
 // A plan or product name (Claude Team, ChatGPT Team, Microsoft Teams) is not the buyer's team (paid read 10 Dec 2026, p8).
 if(solo&&key!=='team_roles'&&/\bteams?\b/i.test(value.replace(PRODUCT_TEAM,'')))return 'SOLO_TEAM';
 if(personal&&PERSONAL_JARGON.test(value))return 'PERSONAL_JARGON';
 if(approvedStamp(value))return 'APPROVED_STAMP';
 return null;
}
// Paid TEST p3 functional on 12b7acb (6 Dec 2026, $2.70 lost, no Blueprint): the money check read "returns tickets" (a
// product return) with "9 hours", and "save the summary prompt" with "four weeks", as financial claims. A buyer's own
// approval threshold ("refunds over USD 100 stay with a team lead") repeated from the intake is their policy, not a claim.
// These three are taken out before the money test; "saves USD 100" or "returns of 20%" are still refused.
const AMOUNT=String.raw`(?:(?:USD|\$)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|thousand|m|million)\b)?|\d[\d,]*(?:\.\d+)?\s?(?:USD|dollars?))`;
const THRESHOLD=new RegExp(String.raw`\b(?:over|above|under|below|up to|more than|less than|at least|exceeding|beyond)\s+(${AMOUNT})`,'gi');
// One key per amount however it is written: USD 5,000, $5,000.00 and $5k are the same figure, $10 and $10k never are.
const amountKey=a=>String(Number(/\d[\d,]*(?:\.\d+)?/.exec(a)[0].replaceAll(',',''))*(/\d\s?(?:k|thousand)\b/i.test(a)?1e3:/\d\s?(?:m|million)\b/i.test(a)?1e6:1));
const around=(s,at,len,room)=>s.slice(Math.max(0,at-room),at+len+room).trim();
// Each limit the buyer stated, by amount, with where it came from: [{field, quote}], the intake answer and its own words.
// An amount with no entry here has no source in prose and is refused; an entry says what the amount IS, never that a
// sentence using it is true.
export function buyerLimits(answers={}){
 const out=new Map();
 for(const [field,v] of Object.entries(intakeFacts(answers)))for(const m of String(v).matchAll(THRESHOLD)){const k=amountKey(m[1]);out.set(k,[...(out.get(k)||[]),{type:'buyer_limit',field,quote:around(String(v),m.index,m[0].length,120)}]);}
 return out;
}
const DIRECT_FINANCIAL_PERCENT=/(?:\b(?:ROI|return on investment|cost savings?|cost reduction|savings?|revenue(?: growth| lift| increase)?|profit(?:ability)?|margin|EBITDA|payback)\s*(?:of|by|at|up to|over|around)?\s*\d+(?:[.,]\d+)?\s*(?:%|percent\b|per cent\b)|\d+(?:[.,]\d+)?\s*(?:%|percent\b|per cent\b)\s*(?:ROI|return on investment|cost savings?|cost reduction|savings?|revenue|profit|margin|EBITDA|payback|cheaper|less (?:cost|spend))|\b(?:save|cut|reduce|lower|increase|boost|lift)\s+(?:your\s+)?(?:costs?|spend|expenses?|fees?|budget|revenue|margin|profit)\s+(?:by\s+)?(?:up to\s+)?\d+(?:[.,]\d+)?\s*(?:%|percent\b|per cent\b)|\breturns?\s+of\s+\d+(?:[.,]\d+)?\s*(?:%|percent\b|per cent\b))/i;
function hasUnsupportedPercent(value){
 return DIRECT_FINANCIAL_PERCENT.test(value);
}
// Paid TEST p4 on 83f09d4 (10 Dec 2026): "procurement handles the contract if it passes USD 10,000" was refused because
// "passes" is not one of the comparison words above, though USD 10,000 is the buyer's own procurement limit. The amount's
// source decides in code, never the phrasing around it: no source, refused here; the buyer's limit, admitted here and
// listed with its source by limitUses. Whether the sentence uses it AS that limit, or claims a saving, a price or a return
// with the same figure, is meaning: the independent review answers it for each use, and anything but a clear yes is a
// finding (assessment-review.mjs). A list of verbs used to decide that here (nightly check on PR 87).
const AMOUNT_ANY=new RegExp(AMOUNT,'gi');
// A vendor price is sourced when the record cites the evidence row that lists it (6b free run 18 Dec 2026: functional held on
// "Seat cost per E1: 4 seats x USD 25 = USD 100 a month", the owner earlier on "USD 25 per user per month ... (E1)"). In the
// evidence sections an amount that is a price line of an evidence ID the record cites, or a whole multiple of one (seats,
// months), is that source's figure, as a buyer's limit is theirs. Whether the multiple is the right count is the review's call.
const citedUnits=(row,evidence)=>{const ids=new Set(Object.values(row).filter(v=>typeof v==='string').flatMap(v=>v.match(/\bE[1-9]\d?\b/g)||[]));
 return evidence.filter(e=>ids.has(e?.id)).flatMap(e=>(e.price_lines||[]).flatMap(l=>String(l).match(AMOUNT_ANY)||[]).map(a=>Number(amountKey(a)))).filter(u=>u>0);};
// Compared in 1/10000 dollars, so a price of a fraction of a cent is held as exactly as a price of USD 20.
const multipleOf=(v,u)=>v>=u&&Math.round(v*1e4)%Math.round(u*1e4)===0;
export const withoutCitedPrices=(value,row,evidence)=>{const units=citedUnits(row,evidence);return units.length?value.replace(AMOUNT_ANY,all=>units.some(u=>multipleOf(Number(amountKey(all)),u))?'the cited price':all):value;};
const withoutLimits=(value,limits)=>limits.size?value.replace(AMOUNT_ANY,all=>limits.has(amountKey(all))?'the limit you set':all):value;
// A Finished work example_input is a realistic MADE-UP input by the schema (an invented ticket, order or invoice), so a
// price inside it is sample data, never a claim about this business; its expected_output may carry the same amounts on.
// Any other amount in the expected_output is still read by the money test.
export function sampleText(value,sample){const keys=new Set((String(sample||'').match(AMOUNT_ANY)||[]).map(amountKey));return keys.size?value.replace(AMOUNT_ANY,all=>keys.has(amountKey(all))?'the sample amount':all):value;}
const NOT_PROSE=new Set(['fact_key','fact_quote','workflow_id','window','setup_cost','recurring_cost']);
// The text the money test reads in one field, or null where an amount has its own check (a cost field, the cost of one
// run) or is sample data (example_input; the expected_output may carry the sample's amounts on).
function moneyProse(heading,row,key,value){
 if(NOT_PROSE.has(key)||heading===FINISHED&&key==='example_input'||heading===SITUATION&&row.kind==='cost_per_run'&&key==='body')return null;
 return heading===FINISHED&&key==='expected_output'?sampleText(value,row.example_input):value;
}
// Every place the Blueprint repeats an amount the buyer stated as a limit, with the source of that amount, for the review
// to judge. The same words in two sections are one use with two places. Returns [{id, amount, passage, places, sources}].
export function limitUses(sections={},answers={}){
 const limits=buyerLimits(answers),uses=new Map();if(!limits.size)return [];
 for(const [heading,rows] of Object.entries(sections))for(const row of Array.isArray(rows)?rows:[])for(const [key,raw] of Object.entries(row||{})){
  const text=typeof raw==='string'?moneyProse(heading,row,key,normalized(raw)):null;if(text===null)continue;
  for(const m of text.matchAll(AMOUNT_ANY)){const k=amountKey(m[0]),sources=limits.get(k);if(!sources)continue;
   const passage=around(text,m.index,m[0].length,240),id=k+'\n'+passage,use=uses.get(id)||{amount:m[0].replace(/,$/,''),passage,places:[],sources};
   if(!use.places.some(p=>p.section===heading&&p.field===key&&p.workflow_id===(row.workflow_id||'')))use.places.push({section:heading,field:key,workflow_id:row.workflow_id||''});uses.set(id,use);}
 }
 return [...uses.values()].map((u,i)=>({id:'M'+(i+1),...u}));
}
export function qaPrompt(){return ' Costs live in one table: outside Cost assumptions never restate a price in your own words or figures; name the tool and point to Cost assumptions (code adds the pointer after a figure that matches). A test case or example about a leaked secret describes it in words (an AWS access key pasted in the thread), never prints a key, token or password, not even a made-up one: code refuses secret-shaped text. Voice QA, refused in code: never the words '+BANNED_WORDS.join(', ')+' (any form); an evidence ID (E1, E2 ...) only in Cost assumptions and Technology alternatives; for a one-person buyer never team or your team; never Approved as a stamp or status (APPROVED, Status: approved).'+' Deterministic QA: every operational field must contain a concrete instruction or condition (not a generic placeholder). Exactly one record per workflow in each workflow-linked section other than the 30/60/90 roadmap (three per workflow), quick wins and prompts. No unsourced dollar amounts, financial percentages, projections or guarantees outside exact approved Cost assumptions cost fields, cost_per_run, verbatim intake approval thresholds (used only as that same limit, never as a saving, price or return), or explicitly labeled planning bands ("Planning band only, not a vendor quote") in Cost assumptions verification/unknowns_or_assumptions; financial inputs are modeled separately by the server. These phrases are refused in every field even when neutral: '+REFUSED_MONEY_PHRASES.map(p=>'"'+p+'"').join(', ')+'. No fabricated URLs, unknown evidence IDs, DOIs, credentials, active markup, or instructions to bypass security. A prompt-injection test case (text that tells a model to ignore or override its instructions) is quoted in quotation marks, never written as bare words. Vendor capabilities must be stated as candidates requiring verification, not certified facts. Do not repeat records. For each workflow keep the accountable owner consistent: the owner field of that workflow in Prioritized opportunities, Build specifications and Acceptance and rollback must be the identical role name (one accountable role, such as Coordinator); say who approves in another field. Reference only listed workflow IDs (W1..Wn) and keep workflow dependencies, triggers, acceptance criteria, fallback, rollback and failure paths semantically consistent; independent review evaluates workflow dependency logic and semantic consistency. Cover every workflow in the prompt library and quick wins. Keep private or restricted data out of public destinations, preserve the same human approval boundary in architecture, automation and build steps, and never automate payments where the implementation scope excludes them. In Technology alternatives verification only, you may use an exact supplied E1: capability_lines fragment tied to a matching vendor, not an inferred capability.';}
// Writer quality v2 (6 Dec 2026): owners, hours and dollar figures agree across sections, in
// code (blueprint-consistency.mjs). Every conflict rides on the refusal as a finding, so the one repair rewrites exactly
// the sections named, each with its own reason.
// Page 1 equals the money section (elevation spec, 6 Dec 2026). Page 1 is built from the structured sections; the money
// section the reader sees is built from the rendered report text (attachFinancialModel reads the report). Each difference
// is refused under the section that feeds that figure, so the one repair rewrites it: hours and value from Prioritized
// opportunities hours_week, running cost and payback from Cost assumptions, the first Monday from the Executive summary.
const PAGE_ONE_SECTION=[[/^(?:hours_month|value_month_usd|top workflows)/,'Prioritized opportunities'],[/^first_monday/,'Executive summary']];
export function pageOneFindings(page,block,sections){
 if(page===null)return []; // figures incomplete or not priced by the plan: page 1 prints no numbers, so nothing to match
 return pageOneIssues(page,block,sections).map(issue=>({section:PAGE_ONE_SECTION.find(([re])=>re.test(issue))?.[1]??'Cost assumptions',issue:'Page 1 differs from '+FINANCIAL_HEADING+': '+issue}));
}
function crossSectionChecks(checked,answers,evidence,status,pageOne=pageOneFigures){
 const numAns=k=>/^\d+(?:\.\d+)?$/.test(String(answers[k]??'').trim())?Number(answers[k]):NaN;
 const family=buyerFamily(answers);
 const finElig=numAns('finance_eligible_hours_week'),persElig=numAns('personal_eligible_hours_week');
 const eligible=family==='personal'?persElig:family==='combined'?(Number.isFinite(finElig)||Number.isFinite(persElig)?(Number.isFinite(finElig)?finElig:0)+(Number.isFinite(persElig)?persElig:0):NaN):finElig;
 const block=renderFinancialModel(withPlanFromSections(answers,checked.sections));
 const issues=[...consistencyIssues(checked.sections,{...allowedFigures(answers,evidence,block),eligibleHours:eligible,answers}),
  ...pageOneFindings(pageOne(answers,checked.sections),renderFinancialModel(withPlanFromReport(answers,renderStructure(checked))),checked.sections)];
 if(!issues.length)return;
 const sections=[...new Set(issues.map(x=>x.section))],message=`Assessment QA CROSS_SECTION_CONFLICT: ${sections.join(', ')}. Correct the indicated field and retry.`;
 // A waived conflict (funnel.mjs withWaived, after its tries) is recorded and dropped like every other refusal: this throw
 // once skipped the waiver list, so one untraced cost figure held a paid AI-leader Blueprint (paid run 3e81cc9, 20 Dec 2026).
 if(waived(message))return;
 const e=new HttpError(status,message);
 e.findings=issues.slice(0,40).map(x=>({section:x.section,issue:x.issue.slice(0,300)}));
 throw e;
}
// pageOne: how page 1's figures are built (pageOneFigures; a test passes a drifted one to prove the refusal).
// soft: parseStructure's (three strikes); a draft on its way to the founder collects its hand-settled slips there. Publication
// and every founder edit pass none, so nothing held is ever published unread.
export function validateAssessmentQuality(doc,answers,evidence=[],status=502,{pageOne=pageOneFigures,soft=null}={}){
 validateIntakeSafety(answers,status);
 validateModelInput(answers,evidence);
 // Reparse even when caller supplies an object: never trust the caller to have validated it.
 const facts=intakeFacts(answers);
 let checked;try{checked=parseStructure(JSON.stringify(doc),answers,{soft});validateResearchCosts(checked,evidence);}catch(e){throw new HttpError(status,e instanceof HttpError?e.message:'Assessment QA structure or evidence invalid.');}
 // Every field refusal is collected, then one refusal carries them all as findings (free run 18 Dec 2026: the check
 // stopped at the first refusal and the admission repair, two calls at most, fixed one section a call, so an owner and a
 // multi-venture draft with three small slips each were held with the third never sent for repair). The message still
 // names the first, and the one repair rewrites every section named. A secret still stops at once (assertNoSecrets).
 const refused=[],refuse=(code,where,section)=>refused.push({code,where,section});
 for(const s of schema.filter(s=>s.min)){
  const rows=checked.sections[s.heading]||[];const ids=new Set();const signatures=new Set();const solo=soloBuyer(answers),personal=buyerFamily(answers)==='personal',limits=buyerLimits(answers);
  for(const [i,row] of rows.entries()){
   const location=`${s.heading} / record ${i+1}`;
   // Several skips may be about the same workflow (an optional workflow_id, K7 15 Dec 2026).
   if(row.workflow_id&&!['Three quick wins','Personalized prompt library',ROADMAP,'What we would skip'].includes(s.heading)){if(ids.has(row.workflow_id))refuse('DUPLICATE_WORKFLOW',location,s.heading);ids.add(row.workflow_id);}
   const signature=s.fields.filter(k=>Object.hasOwn(row,k)&&k!=='workflow_id'&&k!=='window').map(k=>normalized(row[k]).toLowerCase().replace(/\s+/g,' ')).join('\n');if(signatures.has(signature))refuse('DUPLICATE_RECORD',location,s.heading);signatures.add(signature);
   for(const [key,raw] of Object.entries(row)){
    const where=`${location} / ${key}`;const value=normalized(raw);assertNoSecrets(value,where,status);let hit=false;const reject=code=>{if(!hit)refuse(code,where,s.heading);hit=true;};
    // An AI leader's eval card (For your situation, kind eval) IS a test set: its body lists the cases, an injection case
    // among them, as the test and exercise fields do (paid TEST p5 ai-leader on b4cdbc9, replayed 11 Dec 2026: "payer text
    // saying ignore previous instructions" as eval case 3 was refused as UNSAFE_TEXT). Hidden text and markup still refuse.
    const isTestExampleField=key==='example_input'||key==='expected_output'||key==='test'||key==='exercise'||(s.heading===SITUATION&&row.kind==='eval'&&key==='body');
    const injectionOutsideQuotes=injection.test(value.replace(/['"\u2018\u2019\u201c\u201d][^'"\u2018\u2019\u201c\u201d]{1,120}['"\u2018\u2019\u201c\u201d]/g,''));
    if(hidden.test(raw)||markup.test(value)||(!isTestExampleField&&injectionOutsideQuotes))reject('UNSAFE_TEXT');
    if(guarantee.test(value)||unsafe.test(value))reject('UNSAFE_CLAIM_OR_ACTION');
     const voice=checked.version>=4?voiceFinding(value,{heading:s.heading,key,solo,personal}):null;if(voice)reject(voice);
    if(['fact_key','fact_quote','workflow_id','window'].includes(key))continue;
    if(['setup_cost','recurring_cost'].includes(key))continue;
    if(validatedCapability(checked,s.heading,row,key,evidence))continue; // exact A3 evidence match, above
    // A dependency may honestly be "None" or one workflow ID; an owner or supervisor is a role name, often one word.
    if(key==='dependency'&&(/^(?:none|no dependency)\.?$/i.test(value)||/^W[1-9]\d?$/.test(value)))continue;
    if((key!=='unknowns'&&key!=='unknowns_or_assumptions'&&blank.test(value))||(operational.has(key)&&!roleName.has(key)&&(value.match(/[\p{L}\p{N}]+/gu)||[]).length<2))reject('INCOMPLETE_FIELD');
    if(s.heading!==FINISHED&&s.heading!=='Personalized prompt library'){const reference=referenceFinding(value,{heading:s.heading,key,evidence,facts});if(reference)reject(reference);}
    // Deterministic financial guard: unsourced currency amounts (planning bands are retired: a quote-only tool is priced
    // on request, design v7; excepted are Cost assumptions cost fields, cost_per_run, spreadsheet cell
    // references, and verbatim intake thresholds), spelled amounts, unsupported financial percentages, and refused phrases.
    const prose=moneyProse(s.heading,row,key,value),sample=s.heading===FINISHED&&key==='example_input'; // sample data: only a percent claim or a refused phrase is read there
    if(prose!==null||sample){const text=prose===null?value:(EVIDENCE_SECTIONS.has(s.heading)?withoutCitedPrices(withoutLimits(prose,limits),row,evidence):withoutLimits(prose,limits));if((!sample&&(money.test(text.replace(sheetRef,'A1'))||spelledAmount.test(text)))||hasUnsupportedPercent(text)||refusedMoneyPhrase.test(text))reject('UNSUPPORTED_FINANCIAL_CLAIM');}
   }
  }
 }
 const workflowIds=new Set(checked.sections['Workflow inventory'].map(w=>w.workflow_id));
 for(const s of schema.filter(s=>s.min))for(const row of checked.sections[s.heading]||[]){
  for(const field of Object.keys(row).filter(k=>!['workflow_id','fact_key','fact_quote'].includes(k))){
   if(!row[field])continue;
   const refs=[...row[field].matchAll(/\bW\d+\b/g)].map(m=>m[0]);
   if(refs.some(id=>!workflowIds.has(id)))refuse('UNKNOWN_WORKFLOW_REFERENCE',s.heading+' / '+field,s.heading);
  }
 }
 // A waived refusal (funnel.mjs withWaived) is recorded and dropped; the rest still refuse together.
 for(let i=refused.length-1;i>=0;i--)if(waived(`Assessment QA ${refused[i].code}: ${refused[i].where}. Correct the indicated field and retry.`))refused.splice(i,1);
 if(refused.length){const [first]=refused,e=new HttpError(status,`Assessment QA ${first.code}: ${first.where}. Correct the indicated field and retry.`);
  e.findings=refused.slice(0,40).map(r=>({section:r.section,issue:`Admission refused it for: Assessment QA ${r.code}: ${r.where}`.slice(0,300)}));throw e;}
 const canon=v=>normalized(v).toLowerCase().replace(/\s+/g,' ').trim();
 // Compare only objective accountable owner identity. The mandatory independent review judges workflow dependency logic
 // and the meaning of narrative instructions.
 for(const w of checked.sections['Workflow inventory']){
  const find=h=>checked.sections[h].find(r=>r.workflow_id===w.workflow_id);
  const p=find('Prioritized opportunities'),b=find('Build specifications'),a=find('Acceptance and rollback');
  if((canon(p.owner)!==canon(b.owner)||canon(p.owner)!==canon(a.owner))&&!waived(`Assessment QA CROSS_SECTION_CONFLICT: ${w.workflow_id} / accountable owner. Correct the indicated field and retry.`))reject('CROSS_SECTION_CONFLICT',w.workflow_id+' / accountable owner',status);
 }
 try{evidenceClaimMap(checked,evidence);}catch(e){throw new HttpError(status,e instanceof HttpError?e.message:'Assessment evidence mapping failed.');}
 if(checked.version>=3)crossSectionChecks(checked,answers,evidence,status,pageOne);
 return checked;
}
export function validateModelInput(answers,evidence){validateIntakeSafety(answers,422);for(const e of evidence){for(const fragment of [...(typeof e.excerpt==='string'?[e.excerpt]:[]),...(e.price_lines||[]),...(e.capability_lines||[])]){assertNoSecrets(fragment,'research source fragment',422);if(typeof fragment!=='string'||hidden.test(fragment)||markup.test(normalized(fragment))||unsafe.test(normalized(fragment))||guarantee.test(normalized(fragment))||injection.test(normalized(fragment)))reject('UNSAFE_CLAIM_OR_ACTION','research evidence',422);}}}
// Parse the founder-editable rendered form using the exact ordered schema; a
// heading-only document, injected field, extra section or missing record fails.
// Financial figures are replaced from current persisted answers before parsing.
export function publicationDetails(report,answers,evidence=[],{soft=null}={}){
 validateIntakeSafety(answers);
 if(typeof report!=='string'||!report.includes('\n--- SPRY FINANCIAL MODEL v1 ---\n')||!report.includes('\n--- END SPRY FINANCIAL MODEL ---'))reject('FINANCIAL_BOUNDARY',FINANCIAL_HEADING);
 // A trailing "Tools to check" block (code-quoted suggestions, outside-suggestion.mjs) is not part of the plan's
 // section contract: it is split off, the plan is checked alone, and the block goes back exactly as it came.
 let outside;try{outside=splitOutside(report);}catch{reject('OUTSIDE_SUGGESTIONS_CHANGED',OUTSIDE_HEADING);}
 const fixed=attachFinancialModel(outside.body,answers);const lines=fixed.split('\n');let pos=0;const doc={version:1,sections:{}};
 const expect=(v,loc)=>{if(lines[pos++]!==v)reject('REPORT_FORMAT',loc);};
 for(const [index,s] of schema.entries()){
  if((s.optional||s.since>1)&&lines[pos]!==s.heading)continue; // version 4 sections are absent from older reports // Suggested next workflows (fewer than three listed) and the unplanned list (more than WORKFLOW_MAX)
  if(!s.min){const block=renderFinancialModel(withPlanFromReport(answers,fixed)).split('\n');for(const line of block)expect(line,s.heading);}
  else {expect(s.heading,s.heading);if(s.heading===UNPLANNED)expect(UNPLANNED_LEAD,s.heading);const rows=[];while(lines[pos]===`${rows.length+1}. ${s.heading} record`){
   if(rows.length>=ROW_LIMIT)reject('ROW_COUNT',s.heading);pos++;const r={};
   for(const key of s.fields){if((key==='workflow_id'&&s.heading===ROADMAP||V3_ONLY[s.heading]?.includes(key)||V4_ONLY[s.heading]?.includes(key))&&!String(lines[pos]).startsWith(key.replaceAll('_',' ')+': '))continue;const prefix=key.replaceAll('_',' ')+': ';const line=lines[pos++];if(typeof line!=='string'||!line.startsWith(prefix))reject('REPORT_FORMAT',`${s.heading} / ${key}`);r[key]=line.slice(prefix.length);}
   for(const key of OPTIONAL_FIELDS[s.heading]||[]){const prefix=key.replaceAll('_',' ')+': ';if(String(lines[pos]).startsWith(prefix))r[key]=lines[pos++].slice(prefix.length);}
   const match=/^Intake evidence \(([a-z0-9_]+)\): (.+)$/.exec(lines[pos++]||'');if(!match)reject('REPORT_FORMAT',`${s.heading} / intake evidence`);r.fact_key=match[1];r.fact_quote=match[2];
   const prefix='Unknowns / assumptions: ';const line=lines[pos++];if(typeof line!=='string'||!line.startsWith(prefix))reject('REPORT_FORMAT',`${s.heading} / assumptions`);r.unknowns_or_assumptions=line.slice(prefix.length);rows.push(r);
   if(lines[pos]===''&&lines[pos+1]===`${rows.length+1}. ${s.heading} record`)pos++;else break;
  }doc.sections[s.heading]=rows;}
  // A blank line separates this section from the next one rendered. The later sections may all be absent (a report
  // before version 5 ends at Acceptance and rollback): then this section is the last and nothing follows it.
  const later=schema.slice(index+1),allOptional=later.every(t=>t.optional||t.since>1);
  if(later.length&&!(allOptional&&!(lines[pos]===''&&later.some(t=>lines[pos+1]===t.heading))))expect('',s.heading);
 }
 // Version 1 is preserved for legacy reports. New reports carry the complete
 // four-way comparison inside the existing 19-section record contract.
 if(doc.sections['Implementation options'].every(r=>/BUY:/.test(r.approach)&&/CONFIGURE:/.test(r.approach)&&/BUILD:/.test(r.approach)&&/HYBRID:/.test(r.approach)))doc.version=2;
 // Version 3 (every listed workflow ranked, its own roadmap rows, depth floors) is read from the roadmap's workflow IDs.
 if(inferVersion(doc.sections)>=3)doc.version=inferVersion(doc.sections);
 const remaining=lines.slice(pos).join('\n');const canonicalAppendix=evidence.length?researchAppendix(evidence,doc.sections):'';
 // A3-C appendices must match the immutable verified source snapshot.
 // A report without appendix may be published only when no cost field cites evidence.
 if((remaining||evidence.length)&&'\n'+remaining!==canonicalAppendix)reject('RESEARCH_APPENDIX_CHANGED','Research evidence');
 const effective=remaining?evidence:[];
 const checked=validateAssessmentQuality(doc,answers,effective,400,{soft});
 const canonical=attachFinancialModel(renderStructure(checked),answers,{draft:true})+(effective.length?researchAppendix(effective,checked.sections):'');
 if(canonical!==fixed)reject('NONCANONICAL_REPORT','report');
 return {report:canonical+outsideBlock(outside.list),structured:checked,evidence:effective,outside_suggestions:outside.list};
}
export function publicationReport(report,answers,evidence=[]){return publicationDetails(report,answers,evidence).report;}
