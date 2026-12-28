// P5 founder cockpit review digest (frozen v7 design PD20, PD49, PD85, PD147).
// One summary per Blueprint, built by code from the render's own records, showing only what needs the founder's eye.
// Anything that blocks one-click approve is a `blocking` item with a stable id; the database (supabase/blueprint-digest-v7.sql)
// derives the flag list from those ids, refuses an approval while any id is uncleared, and deletes the content at delivery.
// The writer's records arrive as export_json.render_records (the P4 writer interface); while they are absent the digest
// still traces every figure and runs the code checks, and "records missing" is itself a flag, so one-click is refused.
import {agentReview} from './agent-pack.mjs';
import {consistencyIssues,allowedFigures,dollarAmounts,MONEY_SOURCE} from './blueprint-consistency.mjs';
import {FINISHED} from './assessment-structure.mjs';
import {renderFinancialModel} from './assessment-financial.mjs';
import {heldFindings,reviewFlags,leftOutNotes,smallNotes,narrowedStopNotes,unconfirmedSeatNotes,recordChangeNotes,codeOnlyMatches} from '../assets/held-findings.js';
import {printedLegalLines} from './render-records.mjs';
import {claimText} from './assessment-review.mjs';
import {maskCellRefs} from './buyer-voice.mjs';
import {SET_USE} from './line-sets.mjs';
import {customerRevisionNote} from '../assets/founder-plain-words.js';

export const DIGEST_VERSION=1;
export const VENDOR_STALE_DAYS=180;                         // PD85: only price or plan rows older than this block one-click
export const HELD_BANNER_HOURS=48,HELD_EMAIL_HOURS=60;       // PD85 time budget
export const STUCK_NEAR_HOURS=4;                             // PD147: "near 1 business day" banner
const SAFE_SAFETY_PACKS=new Set(['home_services','property_mgmt']); // PD49/PD53: safety nouns outside these need danger_911
// PD49: every normaliser field, each with what it switches on (the Trade block prints each beside its value).
export const TRADE_FIELDS=Object.freeze([
 ['safety_flag','danger_911 line (PD84)'],['regulated_flags','line sets switched on'],['regulated_acts','fixed approval wording (PD80)'],
 ['patterns','A2 patterns and their lines'],['counterparties','c5 chips shown and kept'],['restricted_commerce','barred platform rows, carrier and age lines (PD61)'],
 ['constraint','capacity line (PD14)'],['capacity_role','capacity line (PD14)'],['physical_noun','capacity line (PD14)'],['operates','driver and operator line (PD84)'],
 ['line_sets','A3 sets switched on'],['data_sources','"Never into AI" rows (PD84)'],['roles','expert lenses used'],['unit_noun','UNIT_WORD']]);

// Stable short id (FNV-1a, 32 bit) so a clearance names exactly the flags it saw.
function fnv(s){let h=0x811c9dc5;for(const ch of String(s)){h^=ch.codePointAt(0);h=Math.imul(h,0x01000193)>>>0;}return h.toString(16).padStart(8,'0');}
const str=v=>typeof v==='string'?v:'';
const list=v=>Array.isArray(v)?v:[];

// Every leaf of the intake answers as [path, text], so a figure can name the field it came from.
function leaves(value,path='',out=[],depth=0){
 if(depth>5||out.length>4000)return out;
 if(typeof value==='string'||typeof value==='number')out.push([path,String(value)]);
 else if(Array.isArray(value))value.forEach((v,i)=>leaves(v,`${path}[${i}]`,out,depth+1));
 else if(value&&typeof value==='object')for(const [k,v] of Object.entries(value))leaves(v,path?`${path}.${k}`:k,out,depth+1);
 return out;
}
const MONEY=new RegExp(MONEY_SOURCE,'g'),PERCENT=/(\d+(?:\.\d+)?)\s?%/g;
// Each figure occurrence in a text: {raw, key, start}. key is 'usd:<cents>' or 'pct:<number>'.
// "$" at `at` is a cell reference when a 1-3 letter column sits right before it and that column is itself marked as part of
// a formula: an absolute column ($A$2), a sheet or formula mark before it (! ( : , = + -), or a range colon right after.
export function isCellRef(t,at){
 const col=/([A-Z]{1,3})$/.exec(t.slice(Math.max(0,at-3),at));if(!col)return false;
 const before=t[at-col[1].length-1]||'',after=/^\$\d+(.)?/.exec(t.slice(at))?.[1]||'';
 return /[$!(:,=+\-]/.test(before)||after===':';
}
export function figuresIn(text){
 const t=String(text),out=[];
 for(const m of t.matchAll(MONEY)){
  // A spreadsheet cell reference ($A$2, B$2:B$9, Holidays!$C$2) is not money; US$5 and C$20 are.
  const at=m.index+(m[0].length-m[0].trimStart().length);if(t[at]==='$'&&isCellRef(t,at))continue;
  const c=dollarAmounts(m[0])[0];if(Number.isFinite(c))out.push({raw:m[0].trim(),key:'usd:'+c,start:m.index});}
 for(const m of t.matchAll(PERCENT))if(!inFormatString(t,m.index))out.push({raw:m[0],key:'pct:'+Number(m[1]),start:m.index});
 return out.sort((a,b)=>a.start-b.start);
}
// A "%" inside a quoted spreadsheet number format ("+0.0%;-0.0%" in TEXT(...)) is a layout code, not a figure: the quoted
// string around it holds only format characters.
function inFormatString(t,at){
 const a=t.lastIndexOf('"',at),b=t.indexOf('"',at);if(a<0||b<0||b-a>40)return false;
 return /^[#0.,%+\-;_?() ]*$/.test(t.slice(a+1,b));
}
// Where the expression written before the "=" at `end` starts: the sentence start or the previous "=" (an earlier result).
export function exprStart(text,end){
 const seg=String(text).slice(0,end).replace(/=\s*$/,''),cut=Math.max(seg.lastIndexOf('='),seg.search(/[.;:!?]\s[^.;:!?]*$/));
 return cut>=0?cut+1:0;
}
// The value of the expression written just before "=" at `end` ("5 seats x USD 20 x 12 = "): numbers joined by x, ×, *, /, ÷, +, -,
// words between them ignored, products and quotients before sums. NaN when no operator.
export function shownSum(text,end){
 const seg=String(text).slice(exprStart(text,end),end).replace(/=\s*$/,'');
 const toks=[...seg.matchAll(/(\d[\d,]*(?:\.\d+)?)|(\s(?:[x×*]|times)\s|[×*])|(\s[/÷]\s|÷)|(\s[+\-]\s)/g)];let terms=[],term=null,op=false,pend='*';
 for(const m of toks){if(m[1]){const n=Number(m[1].replaceAll(',',''));if(term===null||pend==='+'||pend==='-'){if(term!==null)terms.push(term);term=pend==='-'?-n:n;}else if(pend==='/')term/=n;else term*=n;pend=null;}
  else if(m[2]){pend='*';op=true;}else if(m[3]){pend='/';op=true;}else if(m[4]){pend=m[4].trim();op=true;}}
 if(term!==null)terms.push(term);
 return op&&terms.length?Math.round(terms.reduce((a,b)=>a+b,0)*100)/100:NaN;
}
// A percent shown beside the numbers it comes from ("1,140.0 against budget 1,250.0 (-8.8%)", "Plan 3.5; Actual 4.4; Variance 0.9;
// Variance % 25.7%") is worked, not trusted: it is the change or the share of two of the last five plain numbers before it in the
// same line, at the decimals shown. One decimal or more only (a whole percent is hit by chance too often).
// known holds percents already sourced earlier in the same text: those may be the two numbers ("13.6% against 15.0%, -9.3%").
export function derivedPercent(text,at,shown,known=new Set()){
 const dp=(/\.(\d+)/.exec(shown)||[,''])[1].length;
 const line=String(text).slice(0,at),from=Math.max(line.lastIndexOf('¶'),line.lastIndexOf('\n'),at-200)+1;
 const raw=[...line.slice(from).matchAll(/(?<![\d.,])(-?\d[\d,]*(?:\.\d+)?)(%)?/g)].filter(m=>!m[2]||known.has(Math.abs(Number(m[1].replaceAll(',',''))))).slice(-5),nums=raw.map(m=>Number(m[1].replaceAll(',','')));
 const want=Math.abs(Number(String(shown).replace('%','')));
 // A decimal shown as a percent ("F6 shows 0.3 ... which reads 30% in percent format"): the same value times 100.
 if(raw.some(m=>!m[2]&&/^-?0?\.\d+$/.test(m[1])&&Math.abs(Math.abs(Number(m[1]))*100-want)<1e-9))return true;
 if(dp<1)return false;const r=x=>Math.round(Math.abs(x)*10**dp)/10**dp;
 for(const a of nums)for(const b of nums)if(a!==b&&b!==0&&(r((a-b)/b*100)===want||r(a/b*100)===want))return true;
 return false;
}
// A model-call cost worked from a price per million tokens written earlier in the text and the token counts in the clause
// ("USD 2.20 per million input tokens and USD 11 per million output tokens ... 40,000 input and 4,000 output tokens a run = USD 0.132").
export function tokenCost(text,at,shown){
 const t=String(text),before=t.slice(0,at),rate={};
 for(const m of before.matchAll(/USD\s*(\d[\d,]*(?:\.\d+)?)\s+per\s+million\s+(input|output)\s+tokens/gi))rate[m[2].toLowerCase()]=Number(m[1].replaceAll(',',''));
 const clause=before.slice(Math.max(before.lastIndexOf(';'),before.lastIndexOf(':'),before.lastIndexOf('. '))+1);
 let usd=0,used=0;
 for(const k of ['input','output']){const m=new RegExp('(\\d[\\d,]*)\\s+'+k+'\\b','i').exec(clause);if(m&&rate[k]!==undefined){usd+=Number(m[1].replaceAll(',',''))*rate[k]/1e6;used++;}}
 const want=Number((/(\d[\d,]*(?:\.\d+)?)/.exec(String(shown))||[,'NaN'])[1].replaceAll(',',''));
 return used>0&&Math.abs(usd-want)<1e-9;
}
// A percent the text itself sets as a target, a pass bar or a worked-example value is a decision or a sample, not a claim about
// the world, so it needs no source. The words only shape the founder's own list of unsourced numbers: nothing is rewritten,
// dropped or held by them, and the fact checker reads every claim with a model. A mark handed in as `roles` wins over the
// words; nothing writes one today. It never passes a dollar figure.
export const FIGURE_ROLES=Object.freeze(['target','threshold','example']);
export function figureRole(text,at,raw){
 const t=String(text),pre=t.slice(Math.max(0,at-90),at),post=t.slice(at+String(raw).length,at+String(raw).length+50);
 if(!String(raw).includes('%'))return '';
 const sentence=pre.slice(Math.max(pre.lastIndexOf('. '),pre.lastIndexOf('¶'),pre.lastIndexOf('\n'))+1);
 if(/\b(?:at least|at most|no more than|no less than|no fewer than|a minimum of|a maximum of|minimum|maximum|target(?:ed)?(?: of)?|goal(?: of)?|start(?:s|ing)? at|set (?:at|to)|aim(?:s|ed)? (?:for|at)|(?:pass bar|threshold|limit|cap|bar|target|goal)(?: (?:is|of|at|set (?:to|at)))?)\s*(?:of\s*|at\s*|[:=]\s*)?$/i.test(sentence))return 'threshold';
 if(/^\s*(?:\w+\s+)?(?:threshold|target|pass bar|bar|goal|cap|limit)\b/i.test(post)||/^\s*(?:or|and)\s+(?:more|less|higher|lower|fewer|better|worse|above|below|over|under)\b/i.test(post))return 'threshold';
 if(/^\s*\(\s*planted error/i.test(post))return 'example';
 const lead=t.slice(Math.max(0,at-300),at),cut=Math.max(lead.lastIndexOf('. '),lead.lastIndexOf('¶'),lead.lastIndexOf('\n'));
 if(/\bexpected\b/i.test(lead.slice(cut+1)))return 'example';
 // A figure inside a quoted sample input of an eval case ("Case 1: timeline "... 5xx over 5% ..."") is test data.
 const q=t.lastIndexOf('"',at),open=(t.slice(0,at).match(/"/g)||[]).length%2===1;
 if(open&&q>=0&&/\bcase\s*\d+\s*:/i.test(t.slice(0,q)))return 'example';
 return '';
}
function sourceIndex(answers,evidence,financialBlock){
 const idx=new Map(),add=(key,src)=>{const a=idx.get(key)||[];if(!a.some(x=>x.kind===src.kind&&x.ref===src.ref))a.push(src);idx.set(key,a);};
 for(const [path,text] of leaves(answers)){
  for(const f of figuresIn(text))add(f.key,{kind:'intake',ref:path});
  // A bare number the buyer typed in a money field counts as dollars (the same convention as allowedFigures).
  if(/_usd$/.test(path)&&/^\d[\d,]*(?:\.\d+)?$/.test(text.trim()))add('usd:'+Math.round(Number(text.replaceAll(',',''))*100),{kind:'intake',ref:path});
 }
 list(evidence).forEach((e,i)=>{for(const line of list(e?.price_lines))for(const f of figuresIn(line))add(f.key,{kind:'library',ref:str(e?.id)||str(e?.source_url)||`evidence row ${i+1}`});});
 for(const f of figuresIn(financialBlock))add(f.key,{kind:'computed',ref:'Costs and capacity (code, from the intake)'});
 return idx;
}
// The percentages each workflow already tests against: its formulas (ABS(G2)>=0.05 is the plan's 5% rule) and the pass
// bar it sets in words, so "reads under 90%" in its stop rule is that same bar (buyer read pe-3, 27 Dec 2026).
function workflowRules(sections){
 const out=new Map();
 for(const rows of Object.values(sections&&typeof sections==='object'?sections:{}))for(const row of list(rows)){
  const id=str(row?.workflow_id);if(!id)continue;
  const add=n=>{if(!out.has(id))out.set(id,new Set());out.get(id).add(+n.toFixed(6));};
  for(const v of Object.values(row)){
   if(typeof v!=='string')continue;
   for(const f of figuresIn(v))if(f.key.startsWith('pct:')&&figureRole(v,f.start,f.raw)==='threshold')add(Math.abs(Number(f.key.slice(4))));
   if(!/=\s?[A-Z]{2,}\(/.test(v))continue;
   for(const m of v.matchAll(/(?:>=|<=|<>|>|<)\s*-?(0?\.\d+)(?![\d%])/g))add(Number(m[1])*100);
  }
 }
 return out;
}
// "Numbers and their source fields" (PD20, IF27): every figure the model wrote in the sections, with the intake field,
// library row or code block it came from. No source, or a source the writer named that does not hold it, is flagged.
export function traceFigures(sections,answers={},evidence=[],financialBlock='',claimed=[],roles=[]){
 const idx=sourceIndex(answers,evidence,financialBlock),out=[];
 // A field the writer named that holds a bare number (the buyer typed 500, the plan says $500) holds that figure.
 const leaf=new Map([...leaves(answers)].map(([path,text])=>[path,String(text).trim()]));
 const bareHolds=(path,key)=>{const v=leaf.get(path);return key.startsWith('usd:')&&/^\d[\d,]*(?:\.\d+)?$/.test(v||'')&&Math.round(Number(v.replaceAll(',',''))*100)===Number(key.slice(4));};
 // The model's own marks first: a figure it read as a target, threshold or sample ({where, figure, role}).
 const marked=new Map(list(roles).filter(r=>r&&typeof r==='object'&&FIGURE_ROLES.includes(str(r.role))).map(r=>[`${str(r.where)}|${str(r.figure).trim()}`,str(r.role)]));
 const claims=new Map(list(claimed).filter(c=>c&&typeof c==='object').map(c=>[`${str(c.where)}|${str(c.figure).trim()}`,str(c.field)]));
 const rules=workflowRules(sections);
 for(const [heading,rows] of Object.entries(sections&&typeof sections==='object'?sections:{}))list(rows).forEach((row,i)=>{
  const fields=row&&typeof row==='object'?Object.entries(row):[['text',row]];
  for(const [field,value] of fields){
   if(typeof value!=='string')continue;
   const found=figuresIn(value),where=`${heading} › ${str(row?.workflow_id)||str(row?.venture)||'row '+(i+1)} › ${field}`;
   const sourced=found.map(f=>(idx.get(f.key)||[]).length>0),carried=new Set();
   found.forEach((f,j)=>{
    let sources=idx.get(f.key)||[];
    // The result of arithmetic shown in the same text ("= $4,200") is sourced when the expression before it is worked and comes
    // to it, and every dollar figure that expression uses is itself sourced (an input), or is a result shown earlier in the text.
    // Figures after the "=" never hold it back, so a chain (80 x USD 30 = USD 2,400, then 2,400 x 12 = USD 28,800) is traced link by link.
    // The same result written again later in the same text ("15.0% ... under 15%") keeps its working, dollars or percent.
    if(!sources.length&&carried.has(f.key))sources=[{kind:'arithmetic',ref:'a result shown earlier in the same text'}];
    if(!sources.length&&/=\s*$/.test(value.slice(Math.max(0,f.start-3),f.start))&&f.key.startsWith('usd:')&&shownSum(value,f.start)===Number(f.key.slice(4))/100){
     const from=exprStart(value,f.start);
     if(found.every((g,k)=>k===j||g.start<from||g.start>f.start||sourced[k]))sources=[{kind:'arithmetic',ref:'shown in the same line'}];}
    // A percent worked from the numbers shown beside it (a variance of two figures in the same line).
    const known=new Set(found.slice(0,j).filter((g,k)=>sourced[k]&&g.key.startsWith('pct:')).map(g=>Math.abs(Number(g.key.slice(4)))));
    if(!sources.length&&f.key.startsWith('pct:')&&derivedPercent(value,f.start,f.raw,known))sources=[{kind:'arithmetic',ref:'worked from the numbers shown beside it'}];
    // A model-call cost: token counts times the price per million tokens written earlier in the same text.
    if(!sources.length&&f.key.startsWith('usd:')&&tokenCost(value,f.start,f.raw))sources=[{kind:'arithmetic',ref:'token counts × the price per million tokens in the same text'}];
    // A seat total (v8 P6, owner run 15 Dec 2026: "USD 125 a month: 5 ChatGPT Business seats ... at USD 25 per user per
    // month") is sourced only when it is the seat count in the same text times a sourced unit price there; any other sum stays unsourced.
    if(!sources.length&&f.key.startsWith('usd:')){const cents=Number(f.key.slice(4)),counts=[...value.matchAll(/(?<![\d,.])(\d{1,3}(?:,\d{3})+|\d+)\s+(?:[A-Za-z0-9][\w.+-]*\s+){0,6}seats?\b/g)].map(m=>Number(m[1].replaceAll(',','')));
     if(found.some((g,k)=>k!==j&&sourced[k]&&g.key.startsWith('usd:')&&counts.some(n=>n*Number(g.key.slice(4))===cents)))sources=[{kind:'arithmetic',ref:'seat count × unit price in the same line'}];}
    // A target, threshold or sample value the text sets itself (never a dollar figure).
    // A percent in a card's expected output whose number is in the same card's example input is that sample's data carried
    // through (paid run 3e81cc9, 20 Dec 2026: "Actual 4.1, Plan 3.0" in, "4.1% against 3.0%" out were 4 of the division's 7
    // founder flags). A percent the input does not hold (a wrong worked figure) still flags.
    // A build spec's acceptance line that names sheet cells is the test the buyer runs on their copy ("D2 shows 100%").
    // Finished work's example input is made-up practice data by the schema (the same reading assessment-qa.mjs takes), and its
    // expected output carries it on, sign or no sign. A percent claim there is still read by the quality gate.
    const size=v=>Math.abs(Number(String(v).replace(/[%,\s]/g,''))),practice=heading===FINISHED&&field==='example_input',testRow=heading==='Build specifications'&&field==='acceptance'&&maskCellRefs(value)!==value;
    const fromInput=field==='expected_output'&&typeof row?.example_input==='string'&&[...row.example_input.matchAll(/-?\d+(?:\.\d+)?/g)].some(m=>size(m[0])===size(f.raw));
    if(!sources.length&&f.key.startsWith('pct:')){const role=marked.get(`${where}|${f.raw}`)||(practice||testRow||fromInput?'example':'')||figureRole(value,f.start,f.raw)||(rules.get(str(row?.workflow_id))?.has(size(f.raw))?'threshold':'');
     if(role)sources=[{kind:'stated',ref:`a ${role==='example'?'sample value':role} the plan sets itself, not a claim about the world`}];}
    const named=claims.get(`${where}|${f.raw}`);
    if(named&&bareHolds(named,f.key)&&!sources.some(s=>s.kind==='intake'&&s.ref===named))sources=[...sources,{kind:'intake',ref:named}];
    // An earlier figure sourced by arithmetic counts as sourced for a later total in the same text (5 x USD 25 = USD 125, then = USD 1200).
    sourced[j]=sources.length>0;if(sources.some(s=>s.kind==='arithmetic'))carried.add(f.key);
    const status=!sources.length?'unsourced':named&&!sources.some(s=>s.kind==='intake'&&s.ref===named)?'mismatched':'sourced';
    out.push({where,figure:f.raw,status,sources,...(named?{claimed_field:named}:{})});
   });
  }
 });
 // A percent with decimals worked from its numbers in one place, written again elsewhere (a verification step that names the
 // result of the worked example): the same figure, sourced by that working. Whole percents are never carried this way.
 const worked=new Set(out.filter(o=>o.status==='sourced'&&/\.\d/.test(o.figure)&&o.sources.some(x=>x.ref==='worked from the numbers shown beside it')).map(o=>o.figure));
 for(const o of out)if(o.status==='unsourced'&&worked.has(o.figure)){o.status='sourced';o.sources=[{kind:'arithmetic',ref:'the same percent, worked from its numbers elsewhere in the Blueprint'}];}
 return out;
}
const daysOld=(iso,now)=>{const t=Date.parse(iso);return Number.isFinite(t)?(now-t)/86400000:Infinity;};
// What still holds approval until she clears it (her rulings 19 and 28 Dec 2026: only the red list waits for her; the rest is
// a note and ships): a red-list problem still open, a held section or finding, a check that did not run (never read as a
// pass), a required legal or safety line that is missing, and a problem nobody has sorted into red or note.
const HOLDS=new Set(['red_flag','held','held_finding','fit_check_missing','legal_set_missing','trade_safety_line_missing','trade_no_rule_rows']);
export const holdsApproval=b=>HOLDS.has(b?.kind)||(b?.kind==='flag'&&/^unlabelled\b/.test(String(b.text||'')));
function tradeBlock(trade,blocking){
 if(!trade)return null;
 const n=trade.normaliser&&typeof trade.normaliser==='object'?trade.normaliser:{},inserted=trade.inserted&&typeof trade.inserted==='object'?trade.inserted:{};
 const admitted=trade.research?.admitted&&typeof trade.research.admitted==='object'?trade.research.admitted:{};
 const add=(kind,text)=>blocking.push({id:kind+':'+fnv(text),kind,where:'Trade',text});
 if(list(n.regulated_acts).length&&!(Number(admitted.rule)>0))add('trade_no_rule_rows','A regulated act with zero admitted rule rows: '+list(n.regulated_acts).join(', '));
 if(n.confidence==='low')add('trade_low_confidence','The normaliser is not confident about this trade ('+str(n.trade_noun)+').');
 if(n.fits_pack==='no')add('trade_pack_mismatch','The buyer picked a pack the normaliser places outside it: '+str(n.closest_pack));
 if(n.safety_flag===true&&!SAFE_SAFETY_PACKS.has(n.closest_pack)&&!list(inserted.safety_flag).length)add('trade_safety_line_missing','A safety-critical trade outside home services and property management without the danger_911 line.');
 return {
  c1b_line:str(trade.c1b_line),noun:str(n.trade_noun),closest_pack:str(n.closest_pack),fits_pack:str(n.fits_pack),confidence:str(n.confidence),
  pack_label:n.fits_pack==='no'||!n.closest_pack?`pack: dynamic (${str(n.trade_noun)||'unnamed'})`:'pack: '+n.closest_pack,
  questions:{asked:Number(trade.questions?.asked)||0,answered:Number(trade.questions?.answered)||0,refused:list(trade.questions?.refused).map(q=>({question:str(q?.question),reason:str(q?.reason)}))},
  fields:TRADE_FIELDS.map(([field,switches])=>({field,value:n[field]??null,switches,inserted:list(inserted[field]).map(String)})),
  research:{admitted,oldest_as_of:str(trade.research?.oldest_as_of)||null,refused:list(trade.research?.refused).map(r=>({row:str(r?.row),reason:str(r?.reason)}))},
  legal_calls:list(trade.legal_calls).map(String)
 };
}
function financial(answers){try{return renderFinancialModel(answers);}catch{return '';}}

// candidate: the revision row from spry_blueprint_get (report, export_json, intake, revision, state). now: a Date.
// Returns the digest content: deterministic for the same records and day, so the database's hash of it is stable.
export function buildDigest(candidate,{now=new Date()}={}){
 const ex=candidate?.export_json&&typeof candidate.export_json==='object'?candidate.export_json:{};
 const rec=ex.render_records&&typeof ex.render_records==='object'?ex.render_records:null;
 const answers=candidate?.intake&&typeof candidate.intake==='object'?candidate.intake:{},evidence=list(ex.evidence),sections=ex.sections&&typeof ex.sections==='object'?ex.sections:{};
 const day=Date.parse(new Date(now).toISOString().slice(0,10)),blocking=[];
 const block=(kind,where,text,extra={})=>blocking.push({id:kind+':'+fnv(`${where}|${text}`),kind,where,text,...extra});
 const fb=financial(answers);
 // Fit checks one-click rests on (PD85, g9 S3): the writer's records, every ask heard, numbers traced, Money rows.
 if(!rec)block('fit_check_missing','Writer records','The writer saved no render records for this revision, so flags, every ask heard, legal lines and Money rows cannot be shown. Open the full Blueprint and check them yourself.');
 if(!Object.keys(sections).length)block('fit_check_missing','Numbers','No structured sections to trace figures from.');
 if(rec&&!Array.isArray(rec.asks_heard))block('fit_check_missing','Every ask heard','The writer did not record where each ask landed.');
 const numbers=traceFigures(sections,answers,evidence,fb,rec?.figure_sources,rec?.figure_roles);
 // One flag per figure, not per place: the same figure with the same problem in 19 sections is one thing to check.
 const byFigure=new Map();
 for(const f of numbers)if(f.status!=='sourced'){const fig=f.figure.replace(/[.,;:]+$/,''),k=`${f.status}|${fig}|${f.claimed_field||''}`;const g=byFigure.get(k)||{...f,figure:fig,places:[]};g.places.push(f.where);byFigure.set(k,g);}
 for(const g of byFigure.values()){const more=g.places.length-1,where=g.places[0]+(more?` and ${more} more place${more===1?'':'s'}`:'');
  block(g.status==='unsourced'?'figure_unsourced':'figure_mismatch',where,g.status==='unsourced'?`${g.figure} has no intake field, library row or code block behind it.`:`${g.figure} is said to come from ${g.claimed_field}, which does not hold it.`,more?{places:g.places}:{});}
 // Hard-check warnings, soft warnings and repairs the engine made (PD20 Flags), plus the code consistency checks run now.
 // A red flag (the red list, still open after three tries; root fix 19 Dec 2026) is its own kind, listed first, and its
 // clearance needs a reason as long as the override button's (blueprint-founder.mjs digest/clear).
 // Length is information, never a lock (her ruling 21 Dec 2026: petty refusals are stripped at the root): it is shown as a note.
 const notes=[...narrowedStopNotes(candidate),...unconfirmedSeatNotes(candidate),...recordChangeNotes(candidate),...leftOutNotes(candidate),...smallNotes(candidate)],INFO_ONLY=/\bMAIN_READ_LONG\b/;
 for(const f of list(rec?.flags))if(!/^RED\b/.test(str(f?.kind))&&INFO_ONLY.test(`${str(f?.kind)} ${str(f?.text)}`))notes.push({where:str(f?.section)||'Blueprint',text:'The main read is longer than the length we aim for. Nothing to do unless you want it shorter.'});
  else block(/^RED\b/.test(str(f?.kind))?'red_flag':'flag',str(f?.section)||'Blueprint',`${str(f?.kind)||'warning'}: ${str(f?.text)}`);
 try{for(const i of consistencyIssues(sections,{...allowedFigures(answers,evidence,fb),eligibleHours:Number(answers?.finance_eligible_hours_week)}))block('check',i.section,i.issue);}
 catch(e){block('fit_check_missing','Code checks','The cross-section checks could not run on this revision: '+String(e?.message||e).slice(0,160));}
 for(const c of list(rec?.contradictions))block('contradiction',str(c?.where)||'Blueprint','Two sections disagree.',{a:str(c?.a),b:str(c?.b)});
 // The held records are sealed before the check reads the draft: a match the checker did not confirm is left to its flag.
 const match=(section,text)=>claimText(section)+'\u0000'+claimText(text),unread=new Set(codeOnlyMatches(candidate).map(f=>match(f.section,f.issue)));
 for(const h of list(rec?.held))if(!unread.has(match(h?.section,h?.text)))block('held',str(h?.section)||'Blueprint',str(h?.text)||'A section was held.');
 // Class H: every finding that held this draft (checker and code, assets/held-findings.js), by section and issue.
 for(const f of heldFindings(candidate))block('held_finding',f.section,f.issue,f.sections?{sections:f.sections}:{});
 // Three levels: a checker flag (not harmful enough to hold) ships with the Blueprint once she clears it here.
 for(const f of reviewFlags(candidate))block('review_flag',f.section,f.issue);
 // Legal lines are read from the volumes as they print now; the sealed record is the fallback when they cannot render.
 const live=rec?printedLegalLines(candidate):null,legal=live||rec?.legal_lines||{};
 const fired=legal.fired&&typeof legal.fired==='object'?legal.fired:{};
 for(const set of list(legal.expected))if(!(Number(fired[set])>0))block('legal_set_missing','Legal lines',`The ${set} line set was expected and did not fire.`);
 const money=rec?.money_rows&&typeof rec.money_rows==='object'?{printed:Number(rec.money_rows.printed)||0,from_buyer:Number(rec.money_rows.from_buyer)||0}:null;
 if(rec&&(!money||money.printed===0))block('money_rows_zero','Money you can keep',money?'No "Money you can keep" rows printed.':'The writer did not record the Money rows.');
 const vendor=evidence.map((e,i)=>({row:str(e?.id)||`evidence row ${i+1}`,product:str(e?.product),checked_at:str(e?.checked_at),to_confirm:e?.status==='to_confirm',price_or_plan:list(e?.price_lines).length>0}));
 for(const v of vendor)if(v.price_or_plan&&!v.to_confirm&&daysOld(v.checked_at,day)>VENDOR_STALE_DAYS)block('vendor_stale',v.row,`${v.product||v.row}: a price or plan row last checked ${v.checked_at||'never'}, over ${VENDOR_STALE_DAYS} days ago.`);
 const trade=tradeBlock(rec?.trade||null,blocking);
 if(!rec?.trade&&(answers?.v2?.trade||answers?.trade))block('fit_check_missing','Trade','The trade step ran for this order but its record is missing.');
 // The real customer-revision marker (20 Dec 2026): a "Client revision requested" change note. assessment_revision is the draft-attempt counter (23 on a first order), never a customer revision.
 const revisionNote=customerRevisionNote(candidate),revision=revisionNote!==null;
 const callsUsed=Number.isFinite(Number(rec?.calls_used))?Number(rec.calls_used):null;
 const unsure=[...list(rec?.low_confidence).map(x=>({where:str(x?.where)||'Blueprint',text:str(x?.text)})),...vendor.filter(v=>v.to_confirm).map(v=>({where:v.row,text:'"to confirm" vendor row: the plan prints the "check your plan" path.'}))];
 const legalCalls=[...list(rec?.legal_calls).map(c=>({where:str(c?.where)||'Blueprint',text:str(c?.text)})),...(trade?.legal_calls||[]).map(text=>({where:'Trade',text}))];
 const dedup=[...new Map(blocking.map(b=>[b.id,b])).values()].sort((x,y)=>(y.kind==='red_flag')-(x.kind==='red_flag'));
 const must=dedup.filter(holdsApproval),advisory=dedup.filter(b=>!holdsApproval(b));
 const agent=agentReview(answers);
 return {
  ...(agent?{agent}:{}),
  version:DIGEST_VERSION,client_id:candidate?.client_id,revision:candidate?.revision,report_sha256:ex.report_sha256||null,
  one_click:must.length===0,blocking:must,advisory,
  asks_heard:list(rec?.asks_heard).map(a=>({ask:str(a?.ask),landed:str(a?.landed)})),page_one:str(rec?.page_one)||null,
  revision_block:revision?{revision_used:true,note:revisionNote||str(rec?.revision_note)||null}:null,
  trade,
  legal_lines:{fired,expected:list(legal.expected).map(String),labels:Object.fromEntries(Object.keys(fired).concat(list(legal.expected).map(String)).filter(k=>SET_USE[k]).map(k=>[k,SET_USE[k]]))},legal_calls:legalCalls,low_confidence:unsure,notes,
  numbers:{total:numbers.length,flagged:numbers.filter(f=>f.status!=='sourced'),all:numbers},
  money_rows:money,calls:{used:callsUsed,limit:null,left:null},
  counts:{flags:must.length,figures:numbers.length,unsourced:numbers.filter(f=>f.status!=='sourced').length,legal_calls:legalCalls.length,
   legal_lines_fired:Object.values(fired).reduce((a,b)=>a+(Number(b)||0),0),held:list(rec?.held).length,money_rows:money?.printed??null,money_rows_from_buyer:money?.from_buyer??null,calls_used:callsUsed,revision_used:revision}
 };
}

// Time budget (PD85): hours waiting since the revision was ready, the 48 h banner and the 60 h target-window point.
export function heldClock(candidate,now=new Date()){
 const since=Date.parse(candidate?.ready_at||candidate?.submitted_at||'');
 if(!Number.isFinite(since))return {hours:null,banner:false,target_email_due:false};
 const hours=Math.max(0,(new Date(now)-since)/3600000);
 return {hours:Math.floor(hours),banner:hours>=HELD_BANNER_HOURS,target_email_due:hours>=HELD_EMAIL_HOURS};
}

// PD147 Stuck queue. A request belongs here when its subject carries the form's prefilled "Step N" marker; the reply aim
// is one business day (Central time weekdays): 24 hours, moved past Saturday and Sunday.
const weekday=t=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',weekday:'short'}).format(new Date(t));
export function replyDue(createdAt){
 let due=Date.parse(createdAt);if(!Number.isFinite(due))return null;
 due+=86400000;while(['Sat','Sun'].includes(weekday(due)))due+=86400000;
 return new Date(due).toISOString();
}
export function stuckQueue(rows,now=new Date()){
 const t=new Date(now).getTime();
 return list(rows).filter(r=>r&&['open','in_progress'].includes(r.status)).map(r=>{
  const m=/^\s*step\s*(\d{1,3})\b/i.exec(str(r.subject));if(!m)return null;
  const due=replyDue(r.created_at),left=due?(Date.parse(due)-t)/3600000:null;
  return {id:r.id,client_id:r.client_id,customer:str(r.customer)||'Customer',step:'Step '+Number(m[1]),reason:str(r.message),status:r.status,created_at:r.created_at,
   reply_due_at:due,overdue:left!==null&&left<0,near:left!==null&&left>=0&&left<=STUCK_NEAR_HOURS};
 }).filter(Boolean).sort((a,b)=>String(a.reply_due_at).localeCompare(String(b.reply_due_at)));
}
