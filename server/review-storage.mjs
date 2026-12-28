// How much of a review the database keeps (26 Dec 2026: the review allows 40 findings and storage kept 12, so a review
// with 13 was refused as "receipt could not be recorded" and the founder saw at most 12 flags on a held draft).
// supabase/review-findings-40.sql raises the database to FULL. Until that migration has run, the database still holds OLD
// (12 findings, 16,000 bytes, 16,000 characters): a write it refuses is sent once more cut to OLD, so the code works on
// either side of the migration. Nothing is cut before the database has refused.
import {HttpError} from './funnel.mjs';
export const FULL=Object.freeze({max:40,bytes:256000,chars:128000}),OLD=Object.freeze({max:12,bytes:16000,chars:16000});
// The database measures octet_length(jsonb::text): PostgreSQL prints jsonb with a space after every comma and colon
// between members (Codex review on PR 178), so the size is measured the way the database prints it.
export const jsonbText=v=>Array.isArray(v)?'['+v.map(jsonbText).join(', ')+']':v&&typeof v==='object'?'{'+Object.entries(v).filter(([,x])=>x!==undefined).map(([k,x])=>JSON.stringify(k)+': '+jsonbText(x)).join(', ')+'}':JSON.stringify(v)??'null';
const bytes=v=>new TextEncoder().encode(jsonbText(v)).length;
// Over a limit: the longest issue is shortened first; every kept finding keeps its section.
function shorten(list,over){
 const out=list.map(f=>({...f}));
 while(over(out)){let i=-1;for(let k=0;k<out.length;k++)if(typeof out[k].issue==='string'&&out[k].issue.length>40&&(i<0||out[k].issue.length>out[i].issue.length))i=k;
  if(i<0)break;const t=out[i].issue;out[i].issue=t.slice(0,Math.max(40,Math.floor(t.length*0.8))-1).trimEnd()+'\u2026';}
 return out;
}
export function fitFindings(findings,limits=FULL){
 const list=(Array.isArray(findings)?findings:[]).filter(f=>f&&typeof f==='object').slice(0,limits.max);
 return bytes(list)<=limits.bytes?list:shorten(list,l=>bytes(l)>limits.bytes);
}
// A cut list of change notes keeps the newest and counts the rest, so the founder is told there are more.
export function cutNotes(v,max){
 const all=v?.record_changes,left=Array.isArray(all)?all.length-max:0;
 return left>0?{...v,record_changes:all.slice(-max),record_changes_more:(Number(v.record_changes_more)||0)+left}:v;
}
// The saved review text of a held draft.
export function fitReview(review,limits=FULL){
 if(typeof review!=='string')return review;
 let v;try{v=JSON.parse(review);}catch{return review;}
 if(!v||typeof v!=='object')return review;
 if(review.length<=limits.chars&&!(Array.isArray(v.findings)&&v.findings.length>limits.max))return review;
 const size=x=>JSON.stringify(x).length;
 if(Array.isArray(v.writer_flags)&&size(v)>limits.chars)v={...v,writer_flags:v.writer_flags.slice(0,3)};
 if(size(v)>limits.chars)v=cutNotes(v,5);
 // What was left open is kept as long as it fits: the reasons are shortened before anything is cut.
 if(Array.isArray(v.edits_left_out)&&size(v)>limits.chars)v={...v,edits_left_out:v.edits_left_out.slice(-8).map(e=>({...e,why:String(e?.why||'').slice(0,80)}))};
 if(Array.isArray(v.sections_left_unrepaired)&&size(v)>limits.chars)v={...v,sections_left_unrepaired:v.sections_left_unrepaired.slice(0,5)};
 if(Array.isArray(v.findings))v={...v,findings:shorten(v.findings.slice(0,limits.max),l=>size({...v,findings:l})>limits.chars)};
 return JSON.stringify(v);
}
// The review receipt's verdict object.
export function fitVerdict(verdict,limits=FULL){
 const v={...verdict,findings:(verdict.findings||[]).slice(0,limits.max)};
 if(bytes(v)>limits.bytes)v.findings=shorten(v.findings,l=>bytes({...v,findings:l})>limits.bytes);
 if(bytes(v)>limits.bytes)delete v.money_flagged;
 return v;
}
export const pastOld=(findings,review='')=>Array.isArray(findings)&&(findings.length>OLD.max||bytes(findings)>OLD.bytes)||typeof review==='string'&&review.length>OLD.chars;
export const verdictPastOld=v=>(v?.findings?.length||0)>OLD.max||bytes(v)>OLD.bytes;
// The database's own refusal (a raised exception or a failed check) comes back as a 400; nothing was written.
export const refusedByDatabase=e=>e instanceof HttpError&&e.message==='Provider request failed (400).';
