// Buyer-facing wording shared by the Blueprint PDF, the optional proposal and the AI handoff (fresh buyer read of a paid
// TEST run, 6 Dec 2026: "Hours your team gets back" to a one-person bookkeeper; "seat listed in E3" beside an appendix
// that numbers its sources 1, 2, ...). Display only: the stored, hashed report keeps its text and evidence IDs.
import {parseBlueprint} from '../assets/blueprint-view.js';

// One person, from the intake only: the role answer is Solopreneur or a personal-automation buyer, or the "who helps"
// answer opens by saying nobody does ("Just me; each client's owner answers my questions"). No other signal is read.
const ALONE=/^\s*(?:(?:it'?s\s+)?(?:just|only)\s+(?:me|myself)|me alone|myself|solo|no one|nobody|none)\s*(?:$|[;.,:—–(-])/i;
export function soloBuyer(answers){
 if(!answers||typeof answers!=='object')return false;
 if(answers.buyer_family==='solo'||answers.buyer_family==='individual'||answers.buyer_family==='personal'||answers.automation_scope==='personal')return true;
 return typeof answers.team==='string'&&ALONE.test(answers.team);
}

// Evidence IDs (E1, E2 ... in research fetch order) become "source k", k being that source's number in the PDF appendix
// "Sources we checked" (parseBlueprint numbers them in the order a PDF reader meets them). An ID with no appendix source
// is dropped with its parenthetical or its "in"/"from" phrase; on its own it reads "a vendor page".
const ID='E[1-9]\\d?';
const LIST=new RegExp(`\\b${ID}(?:\\s*(?:,|and|&|/|or)\\s*${ID})*\\b`,'g');
const ANY=new RegExp(`\\b${ID}\\b`);
const PREP=new RegExp(`\\s+(?:in|on|from|per|at|via|under)\\s+(${ID}(?:\\s*(?:,|and|&|/|or)\\s*${ID})*)\\b`,'gi');
const SOURCE_WORD=new RegExp(`\\bsources?\\s+(${ID}(?:\\s*(?:,|and|&|/|or)\\s*${ID})*)\\b`,'gi');
const SOURCE_TITLE=/^(E[1-9]\d?) — (.+)$/gm;
let last={report:null,early:null,map:null};
function sourceNumbers(report,firstStepEarly){
 if(last.report===report&&last.early===firstStepEarly)return last.map;
 const map=new Map(),vendors=new Map();
 if(typeof report==='string'){
  for(const m of report.matchAll(SOURCE_TITLE))vendors.set(m[2].trim(),m[1]);
  const app=parseBlueprint(report,{firstStepEarly}).sections.find(s=>s.appendix);
  for(const e of app?.appendix||[]){const m=/^(\d+)\. (.+)$/.exec(e.title);const id=m&&vendors.get(m[2].trim());if(id)map.set(id,Number(m[1]));}
 }
 last={report,early:firstStepEarly,map};return map;
}
const listText=(ids,map)=>{const ns=[...new Set(ids.map(i=>map.get(i)).filter(Boolean))].sort((a,b)=>a-b);
 return !ns.length?'':ns.length===1?'source '+ns[0]:'sources '+ns.slice(0,-1).join(', ')+' and '+ns.at(-1);};
const ids=s=>s.match(/E[1-9]\d?/g)||[];
// License SKUs like "Microsoft 365 E3", "Office 365 E5", or "E5 licensing/plan/agreement/seat" are product names, never evidence IDs.
const SKU=/\b(?:(?:(?:Microsoft|Office)\s+365|(?:M|O)365)\s+E[1-9]\d?|E[1-9]\d?(?=\s+(?:licen[cs](?:e|es|ing)|plans?|tiers?|agreements?|tenants?|subscriptions?|seats?|users?|skus?)\b))\b/gi;
export const maskLicenseSkus=text=>typeof text==='string'?text.replace(SKU,'M365_SKU'):text;
// The one function for every buyer-facing text (PDF sections, proposal, owner note, AI handoff): pass the stored report
// the text belongs to.
export function buyerSourceCitations(text,report,{firstStepEarly=true}={}){
 if(typeof text!=='string'||!ANY.test(text))return text;
 const skus=[];
 const masked=text.replace(SKU,(m)=>{skus.push(m);return `\u0000SKU${skus.length-1}\u0000`;});
 if(!ANY.test(masked))return text;
 const map=sourceNumbers(report,firstStepEarly);
 // Already worded as a source ("source E1", the cost fields): only the number changes.
 let out=masked.replace(SOURCE_WORD,(all,list)=>listText(ids(list),map)||'a vendor page');
 out=out.replace(/\s*\(([^()]*)\)/g,(all,inner)=>{if(!ANY.test(inner))return all;const kept=ids(inner).some(i=>map.has(i));
  return kept?all.replace(LIST,m=>listText(ids(m),map)||'a vendor page'):'';});
 out=out.replace(PREP,(all,list)=>{const t=listText(ids(list),map);return t?all.replace(list,t):'';});
 out=out.replace(LIST,(m,at,whole)=>{const t=listText(ids(m),map)||'a vendor page';const start=at===0||/[.!?:]\s*$/.test(whole.slice(0,at));return start?t.charAt(0).toUpperCase()+t.slice(1):t;});
 out=out.replace(/\u0000SKU(\d+)\u0000/g,(_,i)=>skus[Number(i)]);
 return out.replace(/ {2,}/g,' ').replace(/ +([.,;:])/g,'$1');
}
// Every string inside parsed Blueprint sections, in place.
export function citeDeep(value,report){
 if(Array.isArray(value)){value.forEach((v,i)=>{if(typeof v==='string')value[i]=buyerSourceCitations(v,report);else citeDeep(v,report);});}
 else if(value&&typeof value==='object')for(const k of Object.keys(value)){const v=value[k];if(typeof v==='string')value[k]=buyerSourceCitations(v,report);else citeDeep(v,report);}
 return value;
}
