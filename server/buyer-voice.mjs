// Buyer-facing wording shared by the Blueprint PDF, the optional proposal and the AI handoff (fresh buyer read of a paid
// TEST run, 6 Dec 2026: "Hours your team gets back" to a one-person bookkeeper; "seat listed in E3" beside an appendix
// that numbers its sources 1, 2, ...). Display only: the stored, hashed report keeps its text and evidence IDs.
import {parseBlueprint,citeIds,buyerWords,maskLicenseSkus,formulaSpans,OTHER_COLUMN} from '../assets/blueprint-view.js';
export {maskLicenseSkus};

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
let last={report:null,early:null,map:null};
function sourceNumbers(report,firstStepEarly){
 if(last.report===report&&last.early===firstStepEarly)return last.map;
 const map=new Map(),vendors=new Map();
 if(typeof report==='string'){
  for(const m of report.matchAll(/^(E[1-9]\d?) — (.+)$/gm))vendors.set(m[2].trim(),m[1]);
  const app=parseBlueprint(report,{firstStepEarly})?.sections.find(s=>s.appendix);
  for(const e of app?.appendix||[]){const m=/^(\d+)\. (.+)$/.exec(e.title);const id=m&&vendors.get(m[2].trim());if(id)map.set(id,Number(m[1]));}
 }
 last={report,early:firstStepEarly,map};return map;
}
// The one function for every buyer-facing text (PDF sections, proposal, owner note, AI handoff): pass the stored report
// the text belongs to.
export function buyerSourceCitations(text,report,{firstStepEarly=true}={}){
 if(typeof text!=='string'||!/\bE[1-9]\d?\b/.test(text))return text;
 return citeIds(text,sourceNumbers(report,firstStepEarly),buyerWords(report));
}
// Every string inside parsed Blueprint sections, in place.
export function citeDeep(value,report){
 if(Array.isArray(value)){value.forEach((v,i)=>{if(typeof v==='string')value[i]=buyerSourceCitations(v,report);else citeDeep(v,report);});}
 else if(value&&typeof value==='object')for(const k of Object.keys(value)){const v=value[k];if(typeof v==='string')value[k]=buyerSourceCitations(v,report);else citeDeep(v,report);}
 return value;
}
// A spreadsheet cell is not an evidence ID (v8 owner, 13 Dec 2026: the quick win formula =E2-TODAY() was refused as
// evidence code E2 and the order ended 502). What a spreadsheet itself marks as a reference is blanked before evidence IDs
// are read: a formula (blueprint-view.js formulaSpans), a range (E2:E40), a $ reference, "cell E2".
export function maskCellRefs(text){
 const s=String(text??'');let out=s;
 for(const [from,to] of formulaSpans(s))out=out.slice(0,from)+' '.repeat(to-from)+out.slice(to);
 const blank=m=>' '.repeat(m.length);
 const masked=out.replace(/\$?\b[A-Z]{1,3}\$?\d+:\$?[A-Z]{1,3}\$?\d*\b|\$[A-Z]{1,3}\$?\d+\b|\b[A-Z]{1,3}\$\d+\b|\b(?:cells?|cell range)\s+[A-Z]{1,3}\d+\b(?:(?:\s*(?:,|and|or|to)\s*|:)[A-Z]{1,3}\d+\b)*|\b[A-Z]{1,3}\d+(?=\s*=)/g,blank);
 // Text that holds a formula or a cell range is spreadsheet text: every cell-shaped token in it is a cell
 // ("type Closed now in E1 with =COUNTIF(...) in E2"), never an evidence ID (15 Dec 2026 trial, K10). So does text naming a
 // cell in columns A to D or F to K, which no evidence ID can be (free run of 26 Dec 2026: "D2 shows 100% ... E2 shows 0"
 // was printed as "... the Claude Team pricing page shows 0").
 return masked===s&&!OTHER_COLUMN.test(s)?masked:masked.replace(/\b[A-Z]{1,3}\d+\b/g,blank);
}
// True when position `at` sits inside a double-quoted string that also closes: a formula's own text, never a note of ours.
export function inQuotes(text,at){const s=String(text);return (s.slice(0,at).match(/"/g)||[]).length%2===1&&s.indexOf('"',at)>=0;}

// The buyer's own CHECK: labels: the first word after each "CHECK:" their AI is told to write in a sample text of these
// records ("CHECK: Unclear"). The same label in a card or an escalation line tells the buyer what to do when they see it, so
// it is never our drafting note (solo sample of 28 Dec 2026: removing it emptied an escalation line and held the draft).
const SAMPLE_TEXT=['prompt','example_input','expected_output','deliverable','input_boundary','output_format'];
export function buyerChecks(sections){
 const out=new Set();
 for(const rows of Object.values(sections||{}))for(const r of Array.isArray(rows)?rows:[])for(const k of SAMPLE_TEXT)if(typeof r?.[k]==='string')for(const m of r[k].matchAll(/\bCHECK:\s*([\p{L}\p{N}'’-]+)/gu))out.add(m[1].toLowerCase());
 return out;
}
export const isBuyerCheck=(text,labels)=>{const m=/^[.;!?\s]*CHECK:\s*([\p{L}\p{N}'’-]+)/u.exec(text);return !!m&&!!labels?.has(m[1].toLowerCase());};
