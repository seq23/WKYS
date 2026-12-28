// The findings that hold a Blueprint draft for the founder (class H, 16 Dec 2026). A draft held as REVIEW_UNRESOLVED was
// saved with its verdict in ai_review: the checker's findings merged with the code's own (structure, decided facts,
// templates, access, slips, frames). qa_findings carries only the checker's stored verdict, so a draft held by a code
// finding alone showed no flag at all. ai_review counts only when it was written for this exact draft (report_sha256).
// Used by the founder cockpit's Reviewer Flags panel (assets/blueprint-founder.js) and the review digest
// (server/blueprint-founder-digest.mjs), so both show the same list. Pure: no DOM.
const parse=v=>{if(v&&typeof v==='object')return v;if(typeof v!=='string')return null;try{return JSON.parse(v);}catch{return null;}};
const row=f=>{if(!f||typeof f!=='object'||typeof f.issue!=='string'||!f.issue.trim())return null;
 const section=typeof f.section==='string'&&f.section.trim()?f.section.trim():'General',sections=Array.isArray(f.sections)?f.sections.filter(s=>typeof s==='string'&&s.trim()):[];
 return {section,issue:f.issue.trim(),...(sections.length?{sections}:{})};};
export function heldFindings(c){
 const qa=(Array.isArray(c?.qa_findings)?c.qa_findings:[]).map(row).filter(Boolean);
 const ai=parse(c?.ai_review),sha=c?.export_json?.report_sha256;
 const own=ai&&ai.verdict==='fail'&&typeof sha==='string'&&sha&&ai.report_sha256===sha?(Array.isArray(ai.findings)?ai.findings:[]).map(row).filter(Boolean):[];
 const seen=new Set(),out=[];
 for(const f of [...own,...qa]){const k=f.section+'\u0000'+f.issue;if(!seen.has(k)){seen.add(k);out.push(f);}}
 return out;
}
// The checker's flag findings on this exact draft (three levels, her words 18 Dec 2026): not harmful enough to hold the
// Blueprint, shown to the founder as flags she clears before approving. Any verdict: a held draft shows them too.
// The review record, only when it is about the report on this candidate.
function boundReview(c){
 const ai=parse(c?.ai_review),sha=c?.export_json?.report_sha256;
 return ai&&typeof sha==='string'&&sha&&ai.report_sha256===sha?ai:null;
}
const list=v=>Array.isArray(v)?v:[];
export function reviewFlags(c){
 const ai=boundReview(c);if(!ai)return [];
 // A section still out of step after the repair rounds is named here too (buyer read, 28 Dec 2026).
 const open=list(ai.sections_left_unrepaired).map(u=>({section:list(u?.sections)[0],sections:u?.sections,issue:'Still out of step after the repair rounds: '+String(u?.issue||'')}));
 const seen=new Set();return [...list(ai.flagged),...open].map(row).filter(f=>{if(!f)return false;const k=f.section+'\u0000'+f.issue;if(seen.has(k))return false;seen.add(k);return true;});
}
// A repair that narrowed a counsel stop from the whole workflow to the AI step is told to the founder: a note, never a hold.
export function narrowedStopNotes(c){
 return list(boundReview(c)?.legal_stops_narrowed).map(w=>({where:'Legal stop',text:`A repair narrowed the stop on ${String(w?.workflow_id||'')}${w?.name?' '+w.name:''} from the whole workflow to only the AI step, so now only the AI step waits. Question: ${String(w?.question||'')}`}));
}
// Seats the plan marks "already paid for" that the intake does not show: the page says to check the bill, the founder is told.
export function unconfirmedSeatNotes(c){
 return list(boundReview(c)?.seats_unconfirmed).map(s=>({where:'Seats',text:`The plan marks ${String(s?.count||'')} ${String(s?.tool||'')} seats as already paid for, and the intake does not show them. The page tells the buyer to check their bill.`}));
}
// A red-list match only code made, which the checker's model did not confirm: a flag to read (reviewFlags), never a hold.
export const codeOnlyMatches=c=>list(boundReview(c)?.code_only).map(row).filter(Boolean);
// What a repair changed in who sees what, or in a folder or paste rule, old and new: told to the founder.
export function recordChangeNotes(c){
 const ai=boundReview(c),more=Number(ai?.record_changes_more)||0;
 const kept=String(ai?.paste_rule_kept||'');
 // A change code refused says so itself ("Not applied, ..."): it is never also called a change.
 return [...(kept?[{where:'Paste rule',text:`The plan's own rule is printed word for word beside the sheet's column rule, and the stricter applies. Check they read together: ${kept}`}]:[]),
  ...list(ai?.record_changes).map(t=>String(t||'')).map(t=>({where:'Decided record',text:t.startsWith('Not applied')?t:`A repair changed it: ${t}`})),
  ...(more>0?[{where:'Decided record',text:`and ${more} more, not listed here`}]:[])];
}
// A correction a code check left out is told, not held: the earlier text stands, and a fault still there is the checker's
// own flag.
// Small differences the checks noted and let ship (her words 28 Dec 2026: flag for founder and move on). One note a
// section, the first two in full and the rest counted, so the list is short enough to read. Nothing here holds.
export function smallNotes(c){
 const by=new Map();
 for(const f of list(boundReview(c)?.cleanup)){const issue=String(f?.issue||'').trim(),section=String(f?.section||'Blueprint');if(issue)by.set(section,(by.get(section)||new Set()).add(issue));}
 return [...by].map(([where,set])=>{const all=[...set],more=all.length-2;return {where,text:`Noted, nothing held: ${all.slice(0,2).map(t=>t.slice(0,240)).join(' | ')}${more>0?` and ${more} more`:''}`};});
}
export function leftOutNotes(c){
 return list(boundReview(c)?.edits_left_out).map(e=>{const at=String(e?.at||'');return {where:at.startsWith('decisions#')?'Decided record':at.split('#')[0]||'Blueprint',text:`A correction to ${at}${e?.field?' '+e.field:''} was left out by a check, so the earlier text stands: ${String(e?.why||'')}`};});
}
