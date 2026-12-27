// The "about your trade" step (V20; PD33 to PD51, PD79 to PD84): pure code. Who gets the step, the seven fixed questions,
// the noun rules, the checks every model question and normaliser answer pass, the approval points and pinned lines the
// normaliser switches on, and the validation of the buyer's trade answers against the server-side question set.
// The model calls, the endpoint and storage live in server/trade-route.mjs; public research in server/trade-research.mjs.
// Every model string is treated as hostile: exact keys, enums only, length caps, the PD81 lexicon, and plain text only.
import {line,NORMALISER_SETS,expertLens} from './line-sets.mjs';
import {REGULATED_PATTERNS,PACKS,INDUSTRY_PACK_IDS} from './packs.mjs';
import {refusalReason} from './trade-lexicon.mjs';
import {HttpError} from './funnel.mjs';
import {assertNoSecrets} from './assessment-qa.mjs';
import {typeOf,INSIDE_COMPANY_TYPES,ALL_FIELDS,unitWord,INDUSTRIES} from '../assets/intake-v2.js';

// ---- enums (PD79, PD80, PD84, PD61) --------------------------------------------------------------------------------
export const REGULATED_ACTS=Object.freeze(['authorise_on_behalf','sworn_document','regulated_price','release_property','sell_under_lien','write_bond','consumer_report','funeral_price','environmental_report']);
export const COUNTERPARTIES=Object.freeze(['end_customers','referring_networks','government_courts','insurers_adjusters','property_owner_accounts','legal_notice_recipients','suppliers','outside_contractors']);
export const OPERATES=Object.freeze(['road_vehicles','vessels','heavy_equipment']);
export const DATA_SOURCES=Object.freeze(['dmv_records','consumer_reports','law_enforcement']);
export const RESTRICTED_COMMERCE=Object.freeze(['firearms_ammunition','vape_tobacco','cbd_hemp','alcohol','fireworks','adult','supplements_claims','bail','funeral','cannabis']);
export const CONSTRAINTS=Object.freeze(['role','physical','demand']);
export const CAPACITY_ROLES=Object.freeze(['office','sales','field','service','bookkeeping','marketing','managers','other']); // the live o2 ids
export const REGULATED_FLAGS=Object.freeze(['hipaa','sec_adviser','state_adviser','broker_dealer','insurance','legal_privilege','tax_practice','pci','employment','housing','export_control','ferpa_coppa','government']); // the live c7b ids
export const CONFIDENCE=Object.freeze(['high','medium','low']);
export const FITS=Object.freeze(['yes','adjacent','no']);
export const NOT_SURE='not_sure';
export const OTHER='other';
export const MAX_SETS=3;           // PD82: three question sets per block, counting the automatic retry
export const MAX_ROLES=6;

// Pinned trade-screen words that are not (yet) in server/line-sets.mjs; one source here, never copied.
export const TRADE_COPY=Object.freeze({
 noun_echo:'We read your trade as {trade}. Not right? Change "Your industry in your own words".',
 switch_offer:'This sounds like {pack}. Switch?',
 rewrites_left:'You can rewrite these {n} more times.',
 rewrite_left_one:'You can rewrite these 1 more time.',
 fixed_tag:'Not sure',
 other_option:'Other (say below)',
 local_rule_line:'Federal law may limit or override local rules for your trade.',
 cornell_copy:'Cornell LII\'s copy of {rule}', // printed after "per" in the dated-fact line
 fallback_noun:'your trade',
});

// ---- nouns (PD39) ---------------------------------------------------------------------------------------------------
/** 1 to 6 words; Unicode letters, spaces, &, - and ' only; no digits, @, URL or business-name pattern; lowercase; ≤60. */
export function validNoun(raw){
 if(typeof raw!=='string')return null;
 const s=raw.normalize('NFKC').replace(/[‘’ʼ]/g,"'").replace(/\s+/g,' ').trim();
 if(!s||s.length>60)return null;
 if(!/^[\p{L}][\p{L} &'\-]*$/u.test(s))return null;
 const words=s.split(' ');if(words.length>6)return null;
 // A capitalised run of 2+ words ("Smith Brothers Bail") or a company suffix reads as a business name, never a trade.
 if(/\b(?:llc|inc|ltd|corp|co|company|group|holdings|enterprises|brothers|bros)\b/i.test(s))return null;
 if(words.filter(w=>/^\p{Lu}/u.test(w)).length>=2)return null;
 if(refusalReason(s))return null;
 return s.toLowerCase();
}

// ---- who gets the step (PD33, PD51) -----------------------------------------------------------------------------------
const PACK_LABEL=new Map(INDUSTRIES.map(x=>[x.id,x.label]));
const titleFor=(t,mode,{pack=null,nick=''}={})=>{
 if(t==='multi_venture')return line('trade_title_venture').replace('{venture nickname}',nick||'Your venture');
 if(mode==='gap'&&pack)return line('trade_title_pack').replace('{pack label}',PACK_LABEL.get(pack)||pack);
 const base=line('trade_title');
 if(INSIDE_COMPANY_TYPES.includes(t)&&t!=='division')return base.replace('about your trade',line('trade_title_company'));
 if(t==='division')return base.replace('about your trade','about '+line('trade_title_division'));
 if(t==='combined')return base.replace('about your trade','about '+line('trade_title_combined'));
 return base;
};
/**
 * The trade blocks one intake gets: [] for an individual; one block per business (main) or per Other venture (mv:<i>).
 * mode 'full' = 5 to 10 model questions (Other, Home services → Other trade, an Other venture, or a pack the normaliser
 * places outside it: pass fitsPack {main:'no'}); mode 'gap' = up to 5 for every other known pack.
 */
export function tradeBlocks(v={},{fitsPack={}}={}){
 const t=typeOf(v);
 if(t==='individual')return [];
 if(t==='multi_venture'){
  const rows=Array.isArray(v.mv1)?v.mv1:[];
  return rows.map((r,i)=>({r,i})).filter(({r})=>r&&typeof r==='object'&&(r.industry===OTHER||fitsPack['mv:'+r.i]==='no'))
   .map(({r,i})=>({key:'mv:'+i,mode:'full',pack:null,industry:r.industry,sub:null,line:typeof r.does==='string'?r.does:'',nick:typeof r.nick==='string'?r.nick:'',title:titleFor(t,'full',{nick:r.nick})}));
 }
 const ind=typeof v.c1b==='string'&&v.c1b?v.c1b:null;
 if(!ind)return [];
 const pack=INDUSTRY_PACK_IDS.includes(ind)&&ind!==OTHER?ind:null;
 // An industry with no coded pack is asked like Other: the full model questions.
 const full=!pack||v.c1b_sub==='other_trade'||fitsPack.main==='no';
 return [{key:'main',mode:full?'full':'gap',pack,industry:ind,sub:typeof v.c1b_sub==='string'?v.c1b_sub:null,line:typeof v.c1b_line==='string'?v.c1b_line:'',nick:'',title:titleFor(t,full?'full':'gap',{pack})}];
}
export const questionCap=mode=>mode==='gap'?5:10;

// ---- the seven fixed questions (PD36) ---------------------------------------------------------------------------------
const MONTHS=[['jan','January'],['feb','February'],['mar','March'],['apr','April'],['may','May'],['jun','June'],['jul','July'],['aug','August'],['sep','September'],['oct','October'],['nov','November'],['dec','December'],['weather_events','Peaks follow weather or events, not months']];
export const VOLUME_MAX=1000000;
export const US_STATES=Object.freeze('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR'.split(' '));
const opts=(...a)=>a.map(([id,label])=>({id,label}));
export const FIXED_QUESTIONS=Object.freeze([
 {id:'licences',concept:'licence',label:'Licences or registrations your business holds',format:'multi',options:opts(['state_licence','State licence'],['local_licence','County or city licence'],['federal_registration','Federal registration'],['professional_licence','Professional licence'],['none','None'],[NOT_SURE,'Not sure']),line:120},
 {id:'software',concept:'software',label:'The software that runs your day',format:'line',max:120},
 {id:'unit',concept:'unit',label:'What you count as one unit of work',format:'pick',options:opts(['job','Job'],['customer','Customer'],['order','Order'],['case','Case'],['appointment','Appointment'],['service','Service'],[OTHER,'Other']),line:60},
 {id:'busy_months',concept:'season',label:'Your busiest months',format:'multi',options:opts(...MONTHS)},
 {id:'payers',concept:'payers',label:'Who pays you',format:'multi',options:opts(['consumers','Consumers'],['businesses','Businesses'],['government_courts','Government or courts'],['insurers','Insurers'],['networks','Networks or platforms that send me jobs (motor clubs, insurer programmes, apps)'],[OTHER,'Other'])},
 {id:'where',concept:'where',label:'Where you work: the states and the counties or cities that license or contract you',format:'where',states:US_STATES,line:120},
 {id:'network_limits',concept:'network',label:'Do contracts with companies that send you work limit how you contact their customers or use their data?',format:'pick',options:opts(['yes','Yes'],['no','No'],[NOT_SURE,'Not sure'])},
 {id:'pe_repeat',concept:'pe',label:'What you\'d repeat at other portfolio companies',format:'line',max:120},
 // ⭐ design call 12 Dec 2026 (finance + intake experts): a trade with no industry pack of its own gets one optional
 // "how many today" count in its own unit, so the every-unit cap (server/capacity-dollars.mjs) has a volume to count
 // from. Numbers only; blank means hours only. The label names the normaliser's validated unit_noun once one exists.
 {id:'volume',concept:'volume',label:'About how many jobs, clients or sales do you handle in a month?',format:'number',maxNum:VOLUME_MAX},
].map(q=>Object.freeze(q)));
/** The volume label in the trade's own unit (a validNoun, else the fixed fallback wording). */
export function volumeLabel(unitNoun){const u=validNoun(unitNoun);return u?'About how many do you handle in a month? Count each '+u+' as one.':FIXED_QUESTIONS.find(q=>q.id==='volume').label;}
// PD36 synonym map: near-duplicate labels count as already asked. For a model-written question this is only the
// fallback: the model that wrote it says which asked label it repeats ("repeats", trade-route QUESTION_SYSTEM).
const CONCEPT=[['software',/\b(?:software|system|systems|platform|app)\b/i],['season',/\b(?:busiest|busy|peak|peaks|season|seasonal|seasons)\b/i],['licence',/\b(?:licen[cs]es?|permits?|registrations?)\b/i]];
const conceptsOf=label=>CONCEPT.filter(([,rx])=>rx.test(label)).map(([c])=>c);
const normLabel=s=>String(s||'').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N} ]+/gu,' ').replace(/\s+/g,' ').trim();
const packQuestionLabels=pack=>{const x=INDUSTRIES.find(i=>i.id===pack);return x?x.questions.map(q=>q.label):[];};
const OWNER_FIXED=Object.freeze(['licences','payers','where']);
/** The fixed questions one block shows (PD36 CORE map): a known pack hides what it already asks; c10 rows hide software. */
export function fixedQuestionsFor(v={},block){
 const packConcepts=new Set(block?.mode==='gap'&&block.pack?packQuestionLabels(block.pack).flatMap(conceptsOf):[]);
 return FIXED_QUESTIONS.filter(q=>{
  if(q.id==='volume')return !!block&&block.mode==='full'&&!block.pack; // unpacked trades only: a pack asks its own count
  // 20 Dec 2026: a buyer inside a company is not asked the owner's questions (licences held, who pays, where the business
  // is licensed); the company holds those. Everything that feeds a safety line (network_limits) is still asked.
  if(INSIDE_COMPANY_TYPES.includes(typeOf(v))&&OWNER_FIXED.includes(q.id))return false;
  if(q.id==='pe_repeat')return typeOf(v)==='pe'&&(v.p4_count===undefined||v.p4_count===''||v.p4_count===null);
  if(q.id==='software'&&Array.isArray(v.c10)&&v.c10.some(r=>r&&typeof r==='object'&&typeof r.tool==='string'&&r.tool.trim()))return false;
  return !packConcepts.has(q.concept);
 });
}
/** Every label the buyer has already been asked (CORE, money, pack and industry fields, the fixed questions). */
export const askedLabels=()=>[...[...ALL_FIELDS.values()].map(f=>f.label).filter(l=>typeof l==='string'),...FIXED_QUESTIONS.map(q=>q.label)];

// ---- model questions (PD37, PD38, PD81) --------------------------------------------------------------------------------
const QUESTION_KEYS=['label','format','options','unit','why','repeats'];
const FORMATS=['pick','multi','number','line'];
const clean=s=>typeof s==='string'?s.normalize('NFKC').replace(/[\u0000-\u001f\u007f​-‏‪-‮⁠-⁯]/gu,' ').replace(/\s+/g,' ').trim():'';
/**
 * Validates the model's questions. Returns {questions, refused}: questions get code ids tq1..tqN, "Not sure" on every
 * question and "Other (say below)" on every pick or multi; refused lists each dropped item with its reason. Fewer than 3
 * survivors returns no questions (only the fixed seven show). A refused question is dropped, never repaired.
 */
export function validateQuestions(raw,{mode='full',asked=askedLabels()}={}){
 const cap=questionCap(mode),refused=[],kept=[];
 let word_list=0;
 const askedNorm=new Set(asked.map(normLabel));
 const askedConcepts=new Set(asked.flatMap(conceptsOf));
 const list=Array.isArray(raw)?raw:[];
 let lines=0;
 for(const [i,q] of list.entries()){
  const drop=reason=>refused.push({index:i,label:clean(q?.label).slice(0,140),reason});
  if(!q||typeof q!=='object'||Array.isArray(q)){drop('not an object');continue;}
  if(Object.keys(q).some(k=>!QUESTION_KEYS.includes(k))){drop('unexpected keys');continue;}
  const label=clean(q.label),why=q.why===undefined?'':clean(q.why);
  if(!label||label.length>140){drop('label length');continue;}
  if(why.length>140){drop('why length');continue;}
  if(!FORMATS.includes(q.format)){drop('format');continue;}
  let options=[];
  if(q.format==='pick'||q.format==='multi'){
   if(!Array.isArray(q.options)||q.options.length<2||q.options.length>8){drop('option count');continue;}
   options=q.options.map(clean);
   if(options.some(o=>!o||o.length>60)){drop('option length');continue;}
   if(new Set(options.map(normLabel)).size!==options.length){drop('duplicate options');continue;}
  }else if(q.options!==undefined){drop('options on a non-choice question');continue;}
  const unit=q.format==='number'&&q.unit!==undefined?clean(q.unit):'';
  if(q.format!=='number'&&q.unit!==undefined){drop('unit on a non-number question');continue;}
  if(unit.length>20){drop('unit length');continue;}
  const why_refused=[label,why,unit,...options].filter(Boolean).map(refusalReason).find(Boolean);
  if(why_refused){drop(why_refused);continue;}
  const n=normLabel(label);
  // The writing model's reading wins: "" repeats nothing; an asked label (copied exactly) is a repeat. No usable
  // answer (absent, not text, or a label nobody was asked) falls to the word list above, counted in word_list.
  const said=typeof q.repeats==='string'?normLabel(q.repeats):null,read=said===''||(said!==null&&askedNorm.has(said));
  if(!read)word_list++;
  if(askedNorm.has(n)||(read?said!=='':conceptsOf(label).some(c=>askedConcepts.has(c)))){drop('already asked');continue;}
  if(q.format==='line'){if(lines>=3){drop('more than 3 line questions');continue;}lines++;}
  if(kept.length>=cap){drop('over the question cap');continue;}
  askedNorm.add(n);
  kept.push({label,format:q.format,...(options.length?{options:options.map((label,j)=>({id:'o'+(j+1),label}))}:{}),...(unit?{unit}:{}),...(why?{why}:{})});
 }
 if(kept.length<3)return {questions:[],refused,word_list,fallback:true};
 const questions=kept.map((q,i)=>({id:'tq'+(i+1),...q,
  ...(q.options?{options:[...q.options,{id:OTHER,label:TRADE_COPY.other_option},{id:NOT_SURE,label:TRADE_COPY.fixed_tag}]}:{not_sure:true})}));
 return {questions,refused,word_list,fallback:false};
}
/** Starter workflow names (8 to 12, ≤60) and KPI names (≤8, ≤60), each through the lexicon (PD79). */
export function validateNames(raw,{min=0,max=12,cap=60}={}){
 const out=[],refused=[];
 for(const s of Array.isArray(raw)?raw:[]){
  const t=clean(s);const r=!t||t.length>cap?'length':refusalReason(t);
  if(r){refused.push({label:t.slice(0,cap),reason:r});continue;}
  if(out.length<max&&!out.some(x=>normLabel(x)===normLabel(t)))out.push(t);
 }
 return {names:out.length>=min?out:[],refused};
}

// ---- normaliser (PD39, PD79) ------------------------------------------------------------------------------------------
const NORMALISER_KEYS=['trade_noun','closest_pack','fits_pack','confidence','unit_noun','safety_flag','regulated_flags','regulated_acts','other_act','patterns','counterparties','constraint','capacity_role','physical_noun','operates','line_sets','data_sources','restricted_commerce','roles'];
const enumList=(v,allowed,field,flags)=>{const out=[];for(const x of Array.isArray(v)?v:[]){if(typeof x==='string'&&allowed.includes(x)){if(!out.includes(x))out.push(x);}else flags.push({field,dropped:String(x).slice(0,60),reason:'unknown id'});}return out;};
/**
 * Validates the normaliser's JSON. Never throws on model text: a missing or bad field becomes its safe default and a
 * flag for the digest. Unknown enum ids are dropped and flagged. A failed noun becomes "your trade" with no search.
 */
export function validateNormaliser(raw){
 const flags=[];
 const o=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
 if(o!==raw)flags.push({field:'*',reason:'not an object'});
 for(const k of Object.keys(o))if(!NORMALISER_KEYS.includes(k))flags.push({field:k,reason:'unexpected key'});
 const noun=validNoun(o.trade_noun);
 if(!noun)flags.push({field:'trade_noun',reason:'noun failed the noun rules'});
 const unit=validNoun(o.unit_noun);
 if(o.unit_noun!==undefined&&!unit)flags.push({field:'unit_noun',reason:'noun failed the noun rules'});
 const physical=validNoun(o.physical_noun);
 const constraint=CONSTRAINTS.includes(o.constraint)?o.constraint:'role';
 if(o.constraint!==undefined&&!CONSTRAINTS.includes(o.constraint))flags.push({field:'constraint',reason:'unknown id'});
 const roles=[];
 for(const r of Array.isArray(o.roles)?o.roles:[]){const n=validNoun(r);if(n&&roles.length<MAX_ROLES&&!roles.includes(n))roles.push(n);else if(!n)flags.push({field:'roles',dropped:String(r).slice(0,60),reason:'noun failed the noun rules'});}
 const otherAct=o.other_act===undefined||o.other_act===null||o.other_act===''?null:validNoun(o.other_act);
 if(o.other_act&&!otherAct)flags.push({field:'other_act',reason:'label failed the noun rules'});
 const confidence=CONFIDENCE.includes(o.confidence)?o.confidence:'low';
 return {
  trade_noun:noun,search_allowed:!!noun,
  closest_pack:INDUSTRY_PACK_IDS.includes(o.closest_pack)?o.closest_pack:null,
  fits_pack:FITS.includes(o.fits_pack)?o.fits_pack:'no',
  confidence,
  unit_noun:unit,
  safety_flag:o.safety_flag===true,
  regulated_flags:enumList(o.regulated_flags,REGULATED_FLAGS,'regulated_flags',flags),
  regulated_acts:enumList(o.regulated_acts,REGULATED_ACTS,'regulated_acts',flags),
  other_act:otherAct,
  patterns:enumList(o.patterns,REGULATED_PATTERNS,'patterns',flags),
  counterparties:enumList(o.counterparties,COUNTERPARTIES,'counterparties',flags),
  constraint,
  capacity_role:constraint==='role'&&CAPACITY_ROLES.includes(o.capacity_role)?o.capacity_role:null,
  physical_noun:constraint==='role'?null:physical,
  operates:enumList(o.operates,OPERATES,'operates',flags),
  line_sets:enumList(o.line_sets,NORMALISER_SETS,'line_sets',flags),
  data_sources:enumList(o.data_sources,DATA_SOURCES,'data_sources',flags),
  restricted_commerce:enumList(o.restricted_commerce,RESTRICTED_COMMERCE,'restricted_commerce',flags),
  roles,
  flags,
 };
}
/** The order's unit word: the validated unit_noun, else the pack's word; Other stays "job, client or sale" until then. */
export const tradeUnitWord=(v,norm)=>norm&&typeof norm.unit_noun==='string'&&norm.unit_noun?norm.unit_noun:unitWord(v);
/** EXPERT LENS for an unpacked trade (PD40, PD108): from the validated roles, else the noun plus "operator". */
export function tradeLens(norm){const role=norm?.roles?.[0]||(norm?.trade_noun?norm.trade_noun+' operator':'');return role?expertLens(role):null;}

// ---- approval points and lines (PD40, PD44, PD80, PD84) ---------------------------------------------------------------
/** Regulated acts declared by a coded pack (bail bonds: writing the bond, releasing collateral). */
export const packActs=packId=>Object.hasOwn(PACKS,packId)&&Array.isArray(PACKS[packId].regulated_acts)?PACKS[packId].regulated_acts.filter(a=>REGULATED_ACTS.includes(a)):[];
/**
 * The person-only approval points code inserts: the pack's acts and the normaliser's, on and never off, each in
 * counsel's fixed wording; a model-written act only inside the act_other_frame line. Each carries a legal_call flag.
 */
export function tradeApprovals(norm,packId=null){
 const acts=[...new Set([...packActs(packId),...(norm?.regulated_acts||[]).filter(a=>REGULATED_ACTS.includes(a))])];
 const out=acts.map(act=>({act,text:line('act_'+act),legal_call:true,source:packActs(packId).includes(act)?'pack':'normaliser'}));
 if(norm?.other_act)out.push({act:'other_act',text:line('act_other_frame').replace('{label}',norm.other_act),legal_call:true,source:'normaliser'});
 return out;
}
const SOURCE_WORDS={dmv_records:'DMV owner records',consumer_reports:'consumer reports',law_enforcement:'law-enforcement data'};
const NETWORK_WORDS='the networks or platforms that send you jobs';
/**
 * The code-inserted trade lines (PD84): the driver and operator line on operates[]; the network-agreement line when fixed
 * question 7 is yes (not sure makes it a Week 0 step); a "Never into AI" row per regulated data source; danger_911 for a
 * safety flag outside the R5 packs (server/line-sets.mjs linesFor does that from safetyFlag). Returns line texts with ids.
 */
export function tradeLines(norm,fixed={}){
 const out=[];
 if(norm?.operates?.length)out.push({id:'driver_line',text:line('driver_line')});
 if(fixed?.network_limits==='yes'||fixed?.network_limits===NOT_SURE)out.push({id:'network_agreement_line',text:line('network_agreement_line').replace('{network type}',NETWORK_WORDS),week0:fixed.network_limits===NOT_SURE});
 for(const s of norm?.data_sources||[])out.push({id:'data_source_row',source:s,text:line('data_source_row').replace('{source}',SOURCE_WORDS[s])});
 return out;
}
/** Flags that stop one-click approve (PD49, PD53, PD84). ruleRows = admitted rule rows; dangerPresent = danger_911 printed. */
export function approveBlockers(norm,{packId=null,buyerPack=null,ruleRows=0,secondSetRan=false,dangerPresent=false}={}){
 const out=[];
 const acts=tradeApprovals(norm,packId);
 if(acts.length&&ruleRows===0&&!secondSetRan)out.push('regulated act with no admitted rule row');
 if(norm?.confidence==='low')out.push('low normaliser confidence');
 if(buyerPack&&buyerPack!=='other'&&norm?.fits_pack==='no')out.push('buyer-picked pack the normaliser places outside it');
 const safetyPack=packId&&PACKS[packId]?.safety_critical===true;
 if(norm?.safety_flag&&!safetyPack&&!dangerPresent)out.push('safety-flagged trade outside the emergency-line packs');
 return out;
}

// ---- the buyer's answers (PD45) ----------------------------------------------------------------------------------------
const bad=msg=>new HttpError(400,msg);
const ANSWER_LINE_MAX=120;
// The buyer's own words: length-capped and held to the intake's secret check (no keys, cards or passwords stored).
function checkLine(v,max,what){if(typeof v!=='string'||v.length>max)throw bad('Invalid answer: '+what+'.');if(v.trim())assertNoSecrets(v,'trade / '+what,400);return v.trim();}
function checkChoice(q,val,what){
 const ids=q.options.map(o=>o.id);
 if(q.format==='pick'){if(typeof val!=='string'||!ids.includes(val))throw bad('Invalid answer: '+what+'.');return val;}
 if(!Array.isArray(val)||val.length>ids.length||val.some(x=>typeof x!=='string'||!ids.includes(x))||new Set(val).size!==val.length)throw bad('Invalid answer: '+what+'.');
 return val;
}
function checkFixed(raw,v,block){
 if(raw===undefined)return {};
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw bad('Invalid trade answers.');
 const shown=new Map(fixedQuestionsFor(v,block).map(q=>[q.id,q]));
 const out={};
 for(const [k,val] of Object.entries(raw)){
  const id=k.endsWith('_line')?k.slice(0,-5):k;
  const q=shown.get(id);
  if(!q)throw bad('Unknown trade question.');
  if(k.endsWith('_line')){if(!q.line)throw bad('Unknown trade question.');out[k]=checkLine(val,q.line,q.label);continue;}
  if(q.format==='line'){out[k]=checkLine(val,q.max,q.label);continue;}
  if(q.format==='number'){if(!Number.isInteger(val)||val<0||val>q.maxNum)throw bad('Invalid answer: '+q.label+'.');out[k]=val;continue;}
  if(q.format==='where'){
   if(!Array.isArray(val)||val.length>q.states.length||val.some(s=>!q.states.includes(s))||new Set(val).size!==val.length)throw bad('Invalid answer: '+q.label+'.');
   out[k]=val;continue;
  }
  out[k]=checkChoice(q,val,q.label);
 }
 return out;
}
const BLOCK_KEY=/^(?:main|mv:\d{1,2})$/;
const FIXED_IDS=new Set(FIXED_QUESTIONS.flatMap(q=>q.line?[q.id,q.id+'_line']:[q.id]));
/**
 * Drops what an earlier save kept but this intake no longer shows: a block whose business changed (the buyer switched
 * industry or type, or removed a venture) and a fixed answer whose question is now hidden (c10 got a tool, p4_count was
 * answered). Only well-formed keys are dropped this way, so an invented block, question or choice still reaches
 * validateTradeAnswers and is a 400. Without this, one industry switch would refuse every later save.
 */
export function pruneStaleTrade(trade,v={}){
 if(!trade||typeof trade!=='object'||Array.isArray(trade)||!trade.blocks||typeof trade.blocks!=='object'||Array.isArray(trade.blocks))return trade;
 const live=new Map(tradeBlocks(v).map(b=>[b.key,b])),blocks={};
 for(const [key,b] of Object.entries(trade.blocks)){
  if(BLOCK_KEY.test(key)&&!live.has(key))continue;
  if(live.has(key)&&b&&typeof b==='object'&&!Array.isArray(b)&&b.fixed&&typeof b.fixed==='object'&&!Array.isArray(b.fixed)){
   const shownIds=new Set(fixedQuestionsFor(v,live.get(key)).map(q=>q.id));
   const fixed=Object.fromEntries(Object.entries(b.fixed).filter(([k])=>!FIXED_IDS.has(k)||shownIds.has(k.replace(/_line$/,''))));
   blocks[key]={...b,fixed};continue;
  }
  blocks[key]=b;
 }
 return {...trade,blocks};
}
/**
 * Validates `trade` = {blocks:{<key>:{set_id?, fixed?, answers?}}, note?} against the sets stored server-side for this
 * order (`sets`: {<set_id>:{block, questions}}) and the blocks this intake gets. Any unknown block, set, question id or
 * choice is a 400; the client never supplies questions. Returns the cleaned value.
 */
export function validateTradeAnswers(trade,{v={},sets={},fitsPack={}}={}){
 if(trade===undefined)return undefined;
 if(!trade||typeof trade!=='object'||Array.isArray(trade))throw bad('Invalid trade answers.');
 for(const k of Object.keys(trade))if(!['blocks','note'].includes(k))throw bad('Invalid trade answers.');
 const blocks=new Map(tradeBlocks(v,{fitsPack}).map(b=>[b.key,b]));
 const out={blocks:{}};
 if(trade.note!==undefined)out.note=checkLine(trade.note,2000,'the closing note');
 const raw=trade.blocks===undefined?{}:trade.blocks;
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw bad('Invalid trade answers.');
 for(const [key,b] of Object.entries(raw)){
  const block=blocks.get(key);
  if(!block)throw bad('Unknown trade block.');
  if(!b||typeof b!=='object'||Array.isArray(b))throw bad('Invalid trade answers.');
  for(const k of Object.keys(b))if(!['set_id','fixed','answers'].includes(k))throw bad('Invalid trade answers.');
  const clean={fixed:checkFixed(b.fixed,v,block)};
  if(b.answers!==undefined){
   const set=typeof b.set_id==='string'&&Object.hasOwn(sets,b.set_id)?sets[b.set_id]:null;
   if(!set||set.block!==key)throw bad('Unknown trade question set.');
   if(!b.answers||typeof b.answers!=='object'||Array.isArray(b.answers))throw bad('Invalid trade answers.');
   const qs=new Map(set.questions.map(q=>[q.id,q]));
   clean.set_id=b.set_id;clean.answers={};
   for(const [id,val] of Object.entries(b.answers)){
    const tq=id.endsWith('_other')?id.slice(0,-6):id;
    const q=qs.get(tq);
    if(!q)throw bad('Unknown trade question.');
    if(id.endsWith('_other')){if(!q.options)throw bad('Unknown trade question.');clean.answers[id]=checkLine(val,ANSWER_LINE_MAX,q.label);continue;}
    if(val===NOT_SURE){clean.answers[id]=NOT_SURE;continue;}
    if(q.format==='number'){if(typeof val!=='number'||!Number.isFinite(val)||val<0||val>1e9)throw bad('Invalid answer: '+q.label+'.');clean.answers[id]=val;continue;}
    if(q.format==='line'){clean.answers[id]=checkLine(val,ANSWER_LINE_MAX,q.label);continue;}
    clean.answers[id]=checkChoice(q,val,q.label);
   }
  }else if(b.set_id!==undefined)throw bad('Invalid trade answers.');
  out.blocks[key]=clean;
 }
 return out;
}
