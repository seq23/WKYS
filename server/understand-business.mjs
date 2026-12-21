// "Your business, as we understand it" (her ruling 18 Dec 2026, on a post: "Show me that you understand my customers,
// my offers and my business model. Then show me what you can build."). The first section of a business buyer's
// Blueprint plays back their own answers before any workflow or tool. Code writes every line from the intake: no model
// words, nothing invented. An answer our AI suggested and the buyer kept unedited is marked as our assumption.
import {answerText,typeOf,INSIDE_COMPANY_TYPES,visibleFields} from '../assets/intake-v2.js';

export const UNDERSTAND_TITLE='Your business, as we understand it';
export const UNDERSTAND_INTRO='Before any plan: this is what you told us about your business. If any line is wrong, tell us and the plan is redone around the right answer.';
export const SUGGESTED_MARK='Our suggestion, not yet confirmed by you';
// [label, field ids joined in order]; a row with no answer is left out, never filled in.
const ROWS=Object.freeze([
 ['Your business',['c1b','c1b_sub','c1b_line']],
 ['Your best customers',['biz_customers']],
 ['What you sell',['site_services']],
 ['What earns the most',['top_offer']],
 ['Where the money comes from',['money_mix']],
 ['How you charge',['billing']],
 ['How customers find you',['channels']],
 ['Busy and slow seasons',['o3']],
 ['What should be different in 90 days',['c4_goals','c4_line']],
]);
// Must-have rows: without them the section cannot show we understand the business, so the plan says what is missing.
const CORE_ROWS=Object.freeze(['Your best customers','What you sell']);

/** v2 answers -> {title,intro,rows:[{label,text,suggested}],missing:[label]} for a business buyer; null for a household. */
export function understandBusiness(v={}){
 const t=typeOf(v);if(t==='individual'||t==='unknown')return null;
 const sug=new Set(Array.isArray(v.suggested)?v.suggested:[]);
 const rows=[];
 for(const [label,ids] of ROWS){
  const parts=ids.map(id=>answerText(v,id)).filter(Boolean);
  if(!parts.length)continue;
  // Industry, then its sub-type, then their own words; the same label never repeats inside one line.
  const text=[...new Set(parts)].join(label==='Your business'?' — ':'. ');
  rows.push({label,text,suggested:ids.some(id=>sug.has(id)&&answerText(v,id))});
 }
 const have=new Set(rows.map(r=>r.label));
 // "Not answered yet" names only questions this buyer was asked: a team inside a company is not asked who its customers
 // are as an owner is (AI-leader paid run c222a69, 20 Dec 2026: a health system's AI lead was told "your best customers
 // and what you sell" were missing).
 const asked=new Set(visibleFields(t).map(f=>f.id));
 const askedRow=l=>ROWS.find(([x])=>x===l)[1].every(id=>asked.has(id));
 const missing=INSIDE_COMPANY_TYPES.includes(t)?[]:CORE_ROWS.filter(l=>!have.has(l)&&askedRow(l));
 return {title:UNDERSTAND_TITLE,intro:UNDERSTAND_INTRO,rows,missing};
}
