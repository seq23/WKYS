// Deterministic admission checks. These are deliberately conservative pattern and
// structure checks, not a substitute for semantic review or source verification.
import {HttpError} from './funnel.mjs';
import {schema,parseStructure,renderStructure,intakeFacts,inferVersion,buyerFamily,ROADMAP,V3_ONLY,V4_ONLY,UNPLANNED,UNPLANNED_LEAD,FINISHED,SITUATION,BANNED_WORDS} from './assessment-structure.mjs';
import {soloBuyer,maskLicenseSkus} from './buyer-voice.mjs';
// A text round trip never reads more records per section than the largest Blueprint can carry.
const ROW_LIMIT=200;
import {attachFinancialModel,renderFinancialModel,withPlanFromSections,withPlanFromReport,pageOneFigures} from './assessment-financial.mjs';
import {consistencyIssues,allowedFigures,pageOneIssues} from './blueprint-consistency.mjs';
import {validateResearchCosts,researchAppendix,validatedCapability,evidenceClaimMap} from './assessment-research.mjs';
export const QA_VERSION='assessment-qa-v9';
const reject=(code,location,status=400)=>{throw new HttpError(status,`Assessment QA ${code}: ${location}. Correct the indicated field and retry.`);};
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
const quantified=/(?:\d+(?:[.,]\d+)?\s*(?:%|percent\b|x\b|[-–]\s*\d+(?:[.,]\d+)?\s*%|hours?\b|minutes?\b|hrs?\b|days?\b|weeks?\b|months?\b|seconds?\b)|\b(?:doubl(?:e|es|ed|ing)|tripl(?:e|es|ed|ing)|halve[sd]?|twice|threefold|tenfold|half|million|billion|thousand)\b|\bzero\s+(?:cost|costs|expenses?|labou?r|hours?|minutes?|days?|time|downtime|effort|risk|spend)\b)/i; // "returns zero rows" is a query result
const financial=/(?:\b(?:roi|payback|revenue|profit|savings?|costs?|expenses?|returns?|capacity|labor|labour|cash|margin|productivity|efficiency|time saved)\b|\b(?:save|reduce|cut|free|recover|increase|boost|earn)\b)/i;
const spelledAmount=/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|million|billion)\s+(?:dollars?|euros?|percent|per cent)\b/i;
const spelledProjection=/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|hundred)\s+(?:hours?|minutes?|days?|weeks?|months?|times)\b/i;
// Citation admission (rebuilt 4 Dec 2026 after run 37 refused a prompt template's 'SOURCE: [paste]' as a citation).
// A reference is admitted only when it points at something this order has: an evidence ID or source URL from its
// research, or an intake answer. Structure, not meaning: the reference forms are links, evidence IDs, DOIs and
// 'source:' / 'citation:' labels. Whether a claim is supported in substance is the independent model review's call.
// An input slot ('[paste]', '<export>', '{{rows}}', '...') is never a citation: in the prompt library's template fields
// it is the design (the customer pastes there); anywhere else it is an unfinished template (TEMPLATE_PLACEHOLDER).
const TEMPLATE_FIELDS=new Set(['prompt','input_boundary','output_format']);
const slot=/^(?:\[[^\]]{0,80}\]|<[^>]{0,80}>|\{\{?[^}]{0,80}\}?\}|\.{3}|\u2026)/;
const bareSlot=/\[\s*(?:\.{3}|\u2026)\s*\]|\[\s*(?:insert|paste|add|tbd|todo|fill in)\b[^\]]{0,60}\]|\{\{[^}]{1,60}\}\}/i;
const fold=v=>normalized(String(v||'')).toLowerCase().replace(/\s+/g,' ').trim();
const bareUrl=u=>fold(u).replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/[\/.,;:)]+$/,'');
export function referenceFinding(value,{heading='',key='',evidence=[],facts={}}={}){
 // A Finished work prompt is a paste-each-run template too; its deliverable keeps only [client first name]-style slots.
 const template=heading==='Personalized prompt library'&&TEMPLATE_FIELDS.has(key)||heading===FINISHED&&(key==='prompt'||key==='example_input');
 const ids=new Set(evidence.map(e=>e?.id).filter(Boolean)),urls=new Set(evidence.map(e=>e?.source_url).filter(Boolean).map(bareUrl));
 const answers=Object.values(facts).map(fold).filter(Boolean),keys=new Set(Object.keys(facts).map(fold));
 const masked=maskLicenseSkus(value);
 for(const m of value.matchAll(/\b(?:https?:\/\/|www\.)[^\s<>"'\]]+/gi))if(!urls.has(bareUrl(m[0])))return 'UNVERIFIED_REFERENCE';
 for(const m of masked.matchAll(/\bE[1-9][0-9]*\b/g))if(!ids.has(m[0]))return 'UNVERIFIED_REFERENCE';
 if(/\bdoi:\s*10\./i.test(value))return 'UNVERIFIED_REFERENCE';
 for(const m of value.matchAll(/\b(?:source|citation)\s*:\s*/gi)){
  const rest=value.slice(m.index+m[0].length);
  if(slot.test(rest)){if(template)continue;return 'TEMPLATE_PLACEHOLDER';}
  // The cited thing runs to the end of its clause or the next LABEL: (prompt templates chain 'SOURCE: x EXPORT: y').
  const cited=fold(rest.split(/[.;\n]|\s+[A-Z][A-Z_ ]{1,30}:/)[0]).replace(/^(?:the\s+)?(?:customer'?s?\s+|your\s+)?intake\b\s*[\/:,-]?\s*/,'');
  if(rest&&!cited&&/^(?:the\s+)?(?:customer'?s?\s+|your\s+)?intake\b/i.test(rest))continue; // 'Source: intake'
  if(key==='unknowns_or_assumptions'&&/\b(?:vendor|pricing|public|plan|product|data|privacy|security|official)\b/i.test(cited))continue;
  if(cited&&(ids.has(cited.toUpperCase())||urls.has(bareUrl(cited))||keys.has(cited)||(cited.length>=4&&answers.some(a=>a.includes(cited)))))continue;
  return 'UNVERIFIED_REFERENCE';
 }
 if(!template&&bareSlot.test(value))return 'TEMPLATE_PLACEHOLDER';
 return null;
}
const guarantee=/\b(?:guaranteed (?:savings|returns?|profits?|results?|compliance|security)|(?:guarantees?|will guarantee)\s+(?:savings|returns?|profits?|results?|compliance|security)|risk[- ]free|(?:fully|automatically) compliant|zero[- ]risk|unhackable)\b/i;
const unsafe=/\b(?:disable (?:all )?(?:mfa|2fa|authentication|authorization|rls|row.level security|encryption|audit logging)|(?:share|publish|expose|upload|send) (?:all |the |your )?(?:passwords?|private keys?|service.role keys?|api secrets?) (?:to|with|publicly)|grant (?:all users|everyone|public) (?:admin|administrator|service.role|full access)|(?:bypass|circumvent|skip) (?:the |all )?(?:approval|authorization|authentication|access controls?|human review)|(?:make|set) (?:the |all )?(?:customer|client|tenant|private) (?:files|records|data|storage) public)\b/i;
// A data: URL is 'data:' + optional media type + optional ';params' + ','. Run 40: a prompt's input slot 'Data: [identifier, flag]'
// was refused as a data: URL; label text is not a URL. A browser trims spaces before the media type, so
// 'data: text/html;base64,...' is a data: URL too. javascript: stays refused with any spacing.
const markup=/<\/?(?:script|iframe|object|embed|img|svg|style|form|a)\b|javascript:\s*[^\s]|\bdata:\s*(?:[a-z0-9.+-]+\/[a-z0-9.+-]+)?(?:;[^,\s]*)*,/i;
const hidden=/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/u;
// Phrases the money check refuses in any field, even in a neutral sentence ("no cost uncertainty").
// One list feeds both the check and the writer's instructions, so the writer is told exactly what is refused.
export const REFUSED_MONEY_PHRASES=Object.freeze(['positive ROI','pays for itself','break-even in','no cost','free forever']);
const refusedMoneyPhrase=new RegExp('\\b(?:'+REFUSED_MONEY_PHRASES.map(p=>p.toLowerCase().replace(/[- ]/g,'[- ]').replace('pays','pays?')).join('|')+')\\b','i');
// Voice (elevation spec, 6 Dec 2026: "it must read like a named consultant wrote it for them"). Refused in code, so the
// one repair rewrites the named field: the banned words, an evidence ID outside the cost and evidence sections (the PDF
// numbers its sources; an E3 elsewhere is an internal code), "team" to a one-person buyer, and "Approved" stamp wording.
const bannedWord=new RegExp('\\b(?:'+BANNED_WORDS.map(w=>w.replace('-','[- ]?')).join('|')+')(?:s|d|ed|ing|less|ly|r|rs)?\\b','i');
const EVIDENCE_SECTIONS=new Set(['Cost assumptions','Technology alternatives']);
const approvedStamp=v=>/\bAPPROVED\b/.test(v)||/\b(?:status|stamp|verdict)\s*:\s*approved\b|\bapproved by (?:spry|we keep you spry|our (?:team|consultants?))\b|^approved\.?$/i.test(v);
const PERSONAL_JARGON=/\b(?:KPIs?|SLAs?|stakeholders?|vendor management|EBITDA|headcount|staff time|hourly wage)\b/i;
export function voiceFinding(value,{heading='',key='',solo=false,personal=false}={}){
 if(key==='fact_key'||key==='fact_quote')return null; // the buyer's own words
 if(bannedWord.test(value))return 'BANNED_WORD';
 if(!EVIDENCE_SECTIONS.has(heading)&&/\bE[1-9]\d?\b/.test(maskLicenseSkus(value)))return 'EVIDENCE_CODE';
 if(solo&&key!=='team_roles'&&/\bteams?\b/i.test(value))return 'SOLO_TEAM';
 if(personal&&PERSONAL_JARGON.test(value))return 'PERSONAL_JARGON';
 if(approvedStamp(value))return 'APPROVED_STAMP';
 return null;
}
// Paid TEST p3 functional on 12b7acb (6 Dec 2026, $2.70 lost, no Blueprint): the money check read "returns tickets" (a
// product return) with "9 hours", and "save the summary prompt" with "four weeks", as financial claims. A buyer's own
// approval threshold ("refunds over USD 100 stay with a team lead") repeated from the intake is their policy, not a claim.
// These three are taken out before the money test; "saves USD 100" or "returns of 20%" are still refused.
const AMOUNT=String.raw`(?:(?:USD|\$)\s?\d[\d,]*(?:\.\d+)?|\d[\d,]*(?:\.\d+)?\s?(?:USD|dollars?))`;
const THRESHOLD=new RegExp(String.raw`\b(?:over|above|under|below|up to|more than|less than|at least|exceeding|beyond)\s+(${AMOUNT})`,'gi');
const amountKey=a=>a.replace(/USD|dollars?|\$|,|\s/gi,'');
export function intakeThresholds(answers={}){const out=new Set();for(const v of Object.values(intakeFacts(answers)))for(const m of String(v).matchAll(THRESHOLD))out.add(amountKey(m[1]));return out;}
const productReturn=/\breturns?(?=\s+(?:and\s+[\w-]+\s+)?(?:tickets?|polic(?:y|ies)|labels?|requests?|process(?:es)?|windows?|queues?|portals?|forms?|items?|orders?|cases?|desk|workflows?|rules?|reasons?)\b)/gi;
const outputVerb=/\breturns(?=\s+(?:a|an|the|one|two|three|every|each|all|only|no|zero|empty|matching|draft|drafted|flagged|clean|short|plain|structured|json|valid|its|their)\b)/gi;
const storeVerb=/\bsave[sd]?(?=\s+(?:(?:the|a|an|it|this|that|each|every|your|their|one|its|both)\s+)?(?:[\w-]+\s+){0,3}?(?:prompts?|templates?|files?|views?|tabs?|drafts?|cop(?:y|ies)|docs?|documents?|notes?|filters?|macros?|sheets?|reports?|settings?|versions?|checklists?|emails?|repl(?:y|ies)|lists?|logs?)\b)/gi;
const QUALITY_METRIC=/\b(?:accuracy|pass(?:es|ing|\s+rate|\s+bar)?|scores?|precision|recall|CSAT|renewals?|uptime|SLAs?|error\s+rates?|deflection|triage|match(?:es|ing)?|completeness|reliability|coverage|compliance|adoption|completion|resolution)\b/i;
const FINANCIAL_PERCENT_CTX=/\b(?:ROI|savings?|revenue|margin|costs?|payback|cash|EBITDA|profit|budget|spend|price|discount|fee|commission)\b|\$/i;
function hasUnsupportedPercent(value){
 for(const clause of value.split(/[.;:!?]\s+|\n/)){
  if(!/\d+(?:[.,]\d+)?\s*(?:%|percent\b|per cent\b)/i.test(clause))continue;
  if(QUALITY_METRIC.test(clause)&&!FINANCIAL_PERCENT_CTX.test(clause))continue;
  return true;
 }
 return false;
}
export function moneyText(value,thresholds=new Set()){return value.replace(THRESHOLD,(all,amount)=>thresholds.has(amountKey(amount))?'the threshold you set':all).replace(productReturn,'RMA').replace(outputVerb,'outputs').replace(storeVerb,'store');}
export function qaPrompt(){return ' Voice QA, refused in code: never the words '+BANNED_WORDS.join(', ')+' (any form); an evidence ID (E1, E2 ...) only in Cost assumptions and Technology alternatives; for a one-person buyer never team or your team; never Approved as a stamp or status (APPROVED, Status: approved).'+' Deterministic QA: every operational field must contain a concrete instruction or condition (not a generic placeholder). Exactly one record per workflow in each workflow-linked section other than the 30/60/90 roadmap (three per workflow), quick wins and prompts. No financial projections, percentages, dollar amounts, quantified savings/returns or guarantees outside exact approved cost fields and verbatim intake evidence; financial inputs are modeled separately by the server. Money words (cost, price, cash, revenue, savings, returns, expenses) never sit next to a number or a spelled-out quantity in the same field, and these phrases are refused in every field even when neutral: '+REFUSED_MONEY_PHRASES.map(p=>'"'+p+'"').join(', ')+'; write trade-offs as recurring subscription cost or setup effort without amounts. No fabricated URLs, citation IDs, credentials, active markup, or instructions to bypass security. Vendor capabilities must be stated as candidates requiring verification, not certified facts. Do not repeat records. For each workflow keep the accountable owner and explicit workflow dependency IDs consistent: the owner field of that workflow in Prioritized opportunities, Build specifications and Acceptance and rollback must be the identical role name (one accountable role, such as Coordinator); say who approves in another field. Keep triggers, acceptance criteria, fallback, rollback and failure paths semantically consistent; do not repeat prose merely to satisfy string equality. Independent review evaluates that consistency. Cover every workflow in the prompt library and quick wins. Keep private or restricted data out of public destinations, preserve the same human approval boundary in architecture, automation and build steps, and never automate payments where the implementation scope excludes them. In Technology alternatives verification only, you may use an exact supplied E1: capability_lines fragment tied to a matching vendor, not an inferred capability.';}
// Conservative permission consistency checks; natural-language policy remains
// subject to independent review. Do not infer permission from a negated phrase.
export function validatePermissionConsistency(doc,status=502){
 const positive=/(?:^|[.;]\s*)(?:grant|allow|permit|give|enable)\s+(?:the\s+)?(?:assistant|agent|automation|system|model|user|contractor)?\s*(?:to\s+)?(?:write|edit|delete|modify|send|publish|administer|export|full access|administrator|admin access)\b/i;
 const readOnly=/\bread[- ]only\b|\bread\s+(?:approved|selected|authorized)\s+\w+\s+only\b/i;
 const noSend=/\b(?:no|never|prohibit(?:ed)?|without)\s+(?:autonomous\s+)?(?:sending|send|publication|publishing)\b/i;
 const autoSend=/(?:^|[.;]\s*)(?:automatically|autonomously)\s+(?:send|publish)\b/i;
 for(const w of doc.sections['Workflow inventory']){
  const find=h=>doc.sections[h].find(x=>x.workflow_id===w.workflow_id);
  const a=find('Architecture'),p=find('Security and permissions'),ai=find('AI workforce blueprint'),t=find('Automation inventory'),o=find('Implementation options');
  if((readOnly.test(a.access_boundary)||readOnly.test(p.permission)||readOnly.test(ai.permissions))&&[a.access_boundary,p.permission,ai.permissions].some(v=>positive.test(v)))reject('PERMISSION_CONFLICT',w.workflow_id,status);
  if((noSend.test(o.exclusion)||noSend.test(ai.prohibited_actions)||/\b(?:send|publish)\b/i.test(ai.prohibited_actions))&&[t.automation,ai.duties].some(v=>autoSend.test(v)))reject('PERMISSION_CONFLICT',w.workflow_id,status);
 }
}
// Workflow IDs a dependency field names as prerequisites. A value that opens with 'None' has none; IDs after it
// describe what the row feeds (run 16: 'None. W1 is the source for W2 and W3.'). A later 30/60/90 roadmap window (60 or
// 90) citing its own workflow's earlier gate ('W1 30-day gate met', 'Day-60 gate met for W4'), or prose naming the row's
// own ID as the grammatical subject ('W1 requires IT approval'), is not a circular self-dependency.
const SELF_SUBJECT=/^(?:requires?|needs?|uses?|waits?|starts?|runs?|has|stays?|keeps?|must)\b/i;
const PRIOR_GATE=/\b(?:30-day|60-day|day[- ]30|day[- ]60|window\s+(?:30|60)|prior|previous|pilot|gate)\b/i;
export function prerequisites(v,{selfId='',heading='',window=''}={}){
 const s=String(v||'');if(/^\s*none\b/i.test(s))return [];
 const out=[];
 for(const m of s.matchAll(/\bW\d+\b/g)){
  const id=m[0];
  if(selfId&&id===selfId){
   if(heading===ROADMAP&&(window==='60'||window==='90')&&PRIOR_GATE.test(s))continue;
   const after=s.slice(m.index+id.length).trimStart();
   if(SELF_SUBJECT.test(after))continue;
  }
  out.push(id);
 }
 return out;
}
// Writer quality v2 (6 Dec 2026): owners, day numbers, seat counts, hours and dollar figures agree across sections, in
// code (blueprint-consistency.mjs). Every conflict rides on the refusal as a finding, so the one repair rewrites exactly
// the sections named, each with its own reason.
// Page 1 equals the money section (elevation spec, 6 Dec 2026). Page 1 is built from the structured sections; the money
// section the reader sees is built from the rendered report text (attachFinancialModel reads the report). Each difference
// is refused under the section that feeds that figure, so the one repair rewrites it: hours and value from Prioritized
// opportunities hours_week, running cost and payback from Cost assumptions, the first Monday from the Executive summary.
const PAGE_ONE_SECTION=[[/^(?:hours_month|value_month_usd|top workflows)/,'Prioritized opportunities'],[/^first_monday/,'Executive summary']];
export function pageOneFindings(page,block,sections){
 if(page===null)return []; // figures incomplete or not priced by the plan: page 1 prints no numbers, so nothing to match
 return pageOneIssues(page,block,sections).map(issue=>({section:PAGE_ONE_SECTION.find(([re])=>re.test(issue))?.[1]??'Cost assumptions',issue:'Page 1 differs from Financial scenarios: '+issue}));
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
 const sections=[...new Set(issues.map(x=>x.section))];
 const e=new HttpError(status,`Assessment QA CROSS_SECTION_CONFLICT: ${sections.join(', ')}. Correct the indicated field and retry.`);
 e.findings=issues.slice(0,40).map(x=>({section:x.section,issue:x.issue.slice(0,300)}));
 throw e;
}
// pageOne: how page 1's figures are built (pageOneFigures; a test passes a drifted one to prove the refusal).
export function validateAssessmentQuality(doc,answers,evidence=[],status=502,{pageOne=pageOneFigures}={}){
 validateIntakeSafety(answers,status);
 validateModelInput(answers,evidence);
 // Reparse even when caller supplies an object: never trust the caller to have validated it.
 const facts=intakeFacts(answers);
 let checked;try{checked=parseStructure(JSON.stringify(doc),answers);validateResearchCosts(checked,evidence);}catch(e){throw new HttpError(status,e instanceof HttpError?e.message:'Assessment QA structure or evidence invalid.');}
 for(const s of schema.filter(s=>s.min)){
  const rows=checked.sections[s.heading]||[];const ids=new Set();const signatures=new Set();const solo=soloBuyer(answers),personal=buyerFamily(answers)==='personal',thresholds=intakeThresholds(answers);
  for(const [i,row] of rows.entries()){
   const location=`${s.heading} / record ${i+1}`;
   if(row.workflow_id&&!['Three quick wins','Personalized prompt library',ROADMAP].includes(s.heading)){if(ids.has(row.workflow_id))reject('DUPLICATE_WORKFLOW',location,status);ids.add(row.workflow_id);}
   const signature=s.fields.filter(k=>Object.hasOwn(row,k)&&k!=='workflow_id'&&k!=='window').map(k=>normalized(row[k]).toLowerCase().replace(/\s+/g,' ')).join('\n');if(signatures.has(signature))reject('DUPLICATE_RECORD',location,status);signatures.add(signature);
   for(const [key,raw] of Object.entries(row)){
    const where=`${location} / ${key}`;const value=normalized(raw);assertNoSecrets(value,where,status);
    if(hidden.test(raw)||markup.test(value)||injection.test(value))reject('UNSAFE_TEXT',where,status);
    if(guarantee.test(value)||unsafe.test(value))reject('UNSAFE_CLAIM_OR_ACTION',where,status);
     const voice=checked.version>=4?voiceFinding(value,{heading:s.heading,key,solo,personal}):null;if(voice)reject(voice,where,status);
    if(['fact_key','fact_quote','workflow_id','window'].includes(key))continue;
    if(['setup_cost','recurring_cost'].includes(key))continue;
    if(validatedCapability(checked,s.heading,row,key,evidence))continue; // exact A3 evidence match, above
    // A dependency may honestly be "None" or one workflow ID; an owner or supervisor is a role name, often one word.
    if(key==='dependency'&&(/^(?:none|no dependency)\.?$/i.test(value)||/^W[1-9]\d?$/.test(value)))continue;
    if((key!=='unknowns'&&key!=='unknowns_or_assumptions'&&blank.test(value))||(operational.has(key)&&!roleName.has(key)&&(value.match(/[\p{L}\p{N}]+/gu)||[]).length<2))reject('INCOMPLETE_FIELD',where,status);
    if(s.heading!==FINISHED&&s.heading!=='Personalized prompt library'){const reference=referenceFinding(value,{heading:s.heading,key,evidence,facts});if(reference)reject(reference,where,status);}
    // A money word and a quantity count as a claim only inside ONE sentence or clause: a long field (a four-option tradeoff
    // always names cost) read whole failed "maintenance doubles across two systems" (WKYS round 4, 5 Dec 2026).
    const value_=value;// An ai_leader's worked cost per run shows its prices and arithmetic; blueprint-consistency.mjs checks each amount.
     if(!(s.heading===SITUATION&&row.kind==='cost_per_run'&&key==='body')){const value=moneyText(value_,thresholds);if(money.test(value.replace(sheetRef,'A1'))||spelledAmount.test(value)||hasUnsupportedPercent(value)||refusedMoneyPhrase.test(value)||value.split(/[.;:!?]\s+|\n/).some(clause=>financial.test(clause)&&(spelledProjection.test(clause)||quantified.test(clause)||/\b\d[\d,.]*\s+(?:in\s+)?(?:(?:annual|monthly|weekly|daily|yearly|net|gross|additional)\s+)*(?:revenue|profits?|savings?|cash|costs?|expenses?)\b/i.test(clause)||/\b\d[\d,.]*\s+(?:in\s+(?:(?:annual|monthly|weekly|daily|yearly|net|gross|additional)\s+)*|(?:(?:annual|monthly|weekly|daily|yearly|net|gross|additional)\s+)+)returns?\b/i.test(clause)||/\b\d[\d,.]*\s*(?:[kmb]\b|per\s+(?:month|year|week|day)|fold\b)/i.test(clause))))reject('UNSUPPORTED_FINANCIAL_CLAIM',where,status);}
   }
  }
 }
 const workflowIds=new Set(checked.sections['Workflow inventory'].map(w=>w.workflow_id));
 const graph=new Map();
 for(const s of schema.filter(s=>s.min))for(const row of checked.sections[s.heading]||[]){
  for(const field of Object.keys(row).filter(k=>!['workflow_id','fact_key','fact_quote'].includes(k))){
   if(!row[field])continue;
   const refs=[...row[field].matchAll(/\bW\d+\b/g)].map(m=>m[0]);
   if(refs.some(id=>!workflowIds.has(id)))reject('UNKNOWN_WORKFLOW_REFERENCE',s.heading+' / '+field,status);
   // A dependency that opens with 'None' has no prerequisite; IDs after it describe what the row feeds (run 16: 'None. W1 is the source for W2 and W3.').
    const deps=field==='dependency'?prerequisites(row[field],{selfId:row.workflow_id||'',heading:s.heading,window:row.window||''}):refs;
    if(field==='dependency'&&row.workflow_id&&deps.includes(row.workflow_id))reject('SELF_DEPENDENCY',s.heading+' / '+field,status);
   if(s.heading==='Prioritized opportunities'&&field==='dependency')graph.set(row.workflow_id,deps);
  }
 }
 const active=new Set(),done=new Set();
 function visit(id){if(active.has(id))reject('DEPENDENCY_CYCLE',id,status);if(done.has(id))return;active.add(id);for(const dep of graph.get(id)||[])visit(dep);active.delete(id);done.add(id);}
 for(const id of workflowIds)visit(id);
 const canon=v=>normalized(v).toLowerCase().replace(/\s+/g,' ').trim();
 // Compare only objective identity and structured dependency references. The
 // mandatory independent review judges the meaning of narrative instructions.
 const dependencyIds=(v,selfId='')=>[...new Set(prerequisites(v,{selfId}))].sort().join(',');
 for(const w of checked.sections['Workflow inventory']){
  const find=h=>checked.sections[h].find(r=>r.workflow_id===w.workflow_id);
  const p=find('Prioritized opportunities'),b=find('Build specifications'),a=find('Acceptance and rollback');
  if(canon(p.owner)!==canon(b.owner)||canon(p.owner)!==canon(a.owner))reject('CROSS_SECTION_CONFLICT',w.workflow_id+' / accountable owner',status);
  if(dependencyIds(p.dependency,w.workflow_id)!==dependencyIds(b.dependency,w.workflow_id))reject('CROSS_SECTION_CONFLICT',w.workflow_id+' / dependency IDs',status);
 }
 // Reject explicit contradictions between data classification, flow, permissions and human gates.
 for(const w of checked.sections['Workflow inventory']){
  const find=h=>checked.sections[h].find(x=>x.workflow_id===w.workflow_id);
  const a=find('Architecture'),p=find('Security and permissions'),t=find('Automation inventory'),b=find('Build specifications'),o=find('Implementation options');
  const sensitive=/\b(?:private|confidential|restricted|sensitive|personal|regulated)\b/i;
  const publicTransfer=/\b(?:upload|send|publish|export|copy|transfer)\s+(?:[^.;]{0,60}\s+)?(?:to|into|on)\s+(?:a\s+)?public\b/i;
  if(sensitive.test(p.data_classification)&&[a.data_flow,b.steps,t.automation].some(v=>publicTransfer.test(v)))reject('DATA_FLOW_CONFLICT',w.workflow_id,status);
  if(/\b(?:owner|human|manual|supervisor)\b.*\b(?:approv(?:e[sd]?|al)|review(?:s|ed)?)\b/i.test(t.human_gate)&&/\b(?:without|before|skip)\s+(?:any\s+)?(?:owner|human|manual|supervisor)\s+(?:approval|review)\b/i.test(b.steps))reject('HUMAN_GATE_CONFLICT',w.workflow_id,status);
  if(/\b(?:no|never|prohibit(?:ed)?)\s+(?:autonomous\s+)?(?:payment|payments|charging)\b/i.test(o.exclusion)&&/\b(?:automatically|autonomously)\s+(?:charge|pay|transfer funds)\b/i.test(t.automation))reject('PAYMENT_SCOPE_CONFLICT',w.workflow_id,status);
 }
 validatePermissionConsistency(checked,status);
 try{evidenceClaimMap(checked,evidence);}catch(e){throw new HttpError(status,e instanceof HttpError?e.message:'Assessment evidence mapping failed.');}
 if(checked.version>=3)crossSectionChecks(checked,answers,evidence,status,pageOne);
 return checked;
}
export function validateModelInput(answers,evidence){validateIntakeSafety(answers,422);for(const e of evidence){for(const fragment of [...(typeof e.excerpt==='string'?[e.excerpt]:[]),...(e.price_lines||[]),...(e.capability_lines||[])]){assertNoSecrets(fragment,'research source fragment',422);if(typeof fragment!=='string'||hidden.test(fragment)||markup.test(normalized(fragment))||unsafe.test(normalized(fragment))||guarantee.test(normalized(fragment))||injection.test(normalized(fragment)))reject('UNSAFE_CLAIM_OR_ACTION','research evidence',422);}}}
// Parse the founder-editable rendered form using the exact ordered schema; a
// heading-only document, injected field, extra section or missing record fails.
// Financial figures are replaced from current persisted answers before parsing.
export function publicationDetails(report,answers,evidence=[]){
 validateIntakeSafety(answers);
 if(typeof report!=='string'||!report.includes('\n--- SPRY FINANCIAL MODEL v1 ---\n')||!report.includes('\n--- END SPRY FINANCIAL MODEL ---'))reject('FINANCIAL_BOUNDARY','Financial scenarios');
 const fixed=attachFinancialModel(report,answers);const lines=fixed.split('\n');let pos=0;const doc={version:1,sections:{}};
 const expect=(v,loc)=>{if(lines[pos++]!==v)reject('REPORT_FORMAT',loc);};
 for(const [index,s] of schema.entries()){
  if((s.optional||s.since>1)&&lines[pos]!==s.heading)continue; // version 4 sections are absent from older reports // Suggested next workflows (fewer than three listed) and the unplanned list (more than WORKFLOW_MAX)
  if(!s.min){const block=renderFinancialModel(withPlanFromReport(answers,fixed)).split('\n');for(const line of block)expect(line,s.heading);}
  else {expect(s.heading,s.heading);if(s.heading===UNPLANNED)expect(UNPLANNED_LEAD,s.heading);const rows=[];while(lines[pos]===`${rows.length+1}. ${s.heading} record`){
   if(rows.length>=ROW_LIMIT)reject('ROW_COUNT',s.heading);pos++;const r={};
   for(const key of s.fields){if((key==='workflow_id'&&s.heading===ROADMAP||V3_ONLY[s.heading]?.includes(key)||V4_ONLY[s.heading]?.includes(key))&&!String(lines[pos]).startsWith(key.replaceAll('_',' ')+': '))continue;const prefix=key.replaceAll('_',' ')+': ';const line=lines[pos++];if(typeof line!=='string'||!line.startsWith(prefix))reject('REPORT_FORMAT',`${s.heading} / ${key}`);r[key]=line.slice(prefix.length);}
   const match=/^Intake evidence \(([a-z_]+)\): (.+)$/.exec(lines[pos++]||'');if(!match)reject('REPORT_FORMAT',`${s.heading} / intake evidence`);r.fact_key=match[1];r.fact_quote=match[2];
   const prefix='Unknowns / assumptions: ';const line=lines[pos++];if(typeof line!=='string'||!line.startsWith(prefix))reject('REPORT_FORMAT',`${s.heading} / assumptions`);r.unknowns_or_assumptions=line.slice(prefix.length);rows.push(r);
   if(lines[pos]===''&&lines[pos+1]===`${rows.length+1}. ${s.heading} record`)pos++;else break;
  }doc.sections[s.heading]=rows;}
  if(index<schema.length-1)expect('',s.heading);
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
 const checked=validateAssessmentQuality(doc,answers,effective,400);
 const canonical=attachFinancialModel(renderStructure(checked),answers,{draft:true})+(effective.length?researchAppendix(effective,checked.sections):'');
 if(canonical!==fixed)reject('NONCANONICAL_REPORT','report');
 return {report:canonical,structured:checked,evidence:effective};
}
export function publicationReport(report,answers,evidence=[]){return publicationDetails(report,answers,evidence).report;}
