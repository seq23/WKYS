// "Not a real flag" (her ask, c1qnmy, 22 Dec 2026).
// 1. The founder marks any flag on an order as not real, in any order state. The mark is RECORD ONLY: it never changes the
//    order's state, approval or delivery, so it can never hold a Blueprint (blueprint-never-held).
// 2. Once a week the automation tick reads the marks; a flag marked on 2 or more different orders becomes one written
//    finding with a proposed fix for the reviewer or the writer. A finding is text on the founder page. Nothing is
//    changed, opened or merged by itself, and no model or paid call is made (config/llm_routing.json: nothing paid).
// Grouping is by exact normalized text (digits folded), so two flags worded differently are two findings. Grouping by
// meaning would need a model and is not built here.
import {rpc} from './funnel.mjs';
import {missingFunction} from './restore-gate.mjs';
import {buildDigest} from './blueprint-founder-digest.mjs';
import {flagKey} from '../assets/not-a-flag.js';
export {flagKey};

export const REVIEWER_KINDS=Object.freeze(['held_finding','review_flag']);
// The same flag on two orders gets the same key: kind, where (section) and the digit-folded text.
const source=kind=>REVIEWER_KINDS.includes(kind)?'reviewer':'digest';
const label=f=>`${String(f.kind).replace(/_/g,' ')} · ${String(f.where||'General').slice(0,80)}`.slice(0,160);

// The flag must be one this order really has right now; the server recomputes the list and the client only points at one.
export function findFlag(candidate,body,{now=new Date()}={}){
 if(!body||typeof body!=='object')return null;
 const {kind,where,text}=body;
 if(typeof kind!=='string'||typeof where!=='string'||typeof text!=='string')return null;
 const digest=buildDigest(candidate,{now});
 const hit=[...(digest.blocking||[]),...(digest.advisory||[])].find(b=>b.kind===kind&&b.where===where&&b.text===text);
 return hit?{kind,where,text,key:flagKey(hit),source:source(kind),label:label(hit)}:null;
}
export const markArgs=(client,revision,f,state)=>({p_client:client,p_revision:revision,p_flag_key:f.key,p_source:f.source,p_label:f.label,p_state:String(state||'').slice(0,40)});

// The fix text is built from the flag's kind and counts only (no customer text, no model).
export function proposeFix(row){
 const where=String(row.flag_label||'').split(' · ')[1]||'this section';
 const who=row.source==='reviewer'
  ?`The reviewer raised this on ${row.orders} orders and you marked it not real each time. Proposed fix: change the reviewer's rule for "${where}" so it stops flagging this case, or have the writer state the point the reviewer wants so the flag cannot be raised. Open a reviewer or writer fix PR for it.`
  :`The review page raised this on ${row.orders} orders and you marked it not real each time. Proposed fix: change the digest rule behind "${row.flag_label}" so it no longer blocks or warns for this case. Open a fix PR for it.`;
 return `${who} Marked ${row.times} times${row.buyer_families?.length?` (buyer types: ${row.buyer_families.join(', ')})`:''}. This is a written proposal only: nothing changes until you review the fix PR.`;
}

// ISO week in the founder's zone (America/Chicago), so a Sunday-night tick and a Monday-morning tick are the same week.
export function isoWeek(now=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]));
 const d=new Date(Date.UTC(+p.year,+p.month-1,+p.day));const dow=d.getUTCDay()||7;d.setUTCDate(d.getUTCDate()+4-dow);
 const y=d.getUTCFullYear(),w=Math.ceil(((d-Date.UTC(y,0,1))/86400000+1)/7);
 return `${y}-W${String(w).padStart(2,'0')}`;
}

// One read per week. Returns a state, never throws into the tick's caller except on a real failure.
//   not_due: already read this week; absent: migration not applied (logged by name); read: ran, found N.
export async function weeklyFlagRead(call,{now=new Date(),log=console.log}={}){
 const week=isoWeek(now);
 let r;
 try{r=await rpc(call,'spry_flag_repeat_read',{p_week:week});}
 catch(e){if(missingFunction(e)){log('WKYS_FLAG_READ absent: apply supabase/not-a-flag.sql');return 'absent';}throw e;}
 if(r?.state==='not_due')return 'not_due';
 if(r?.state!=='read'||!Array.isArray(r.rows)||!Number.isInteger(r.marks_read))throw Error('FLAG_READ_BAD_RECEIPT');
 const rows=r.rows.map(x=>({flag_key:x.flag_key,source:x.source,flag_label:x.flag_label,times:x.times,orders:x.orders,buyer_families:x.buyer_families||[],proposed_fix:proposeFix(x)}));
 const s=await rpc(call,'spry_flag_findings_save',{p_week:week,p_marks_read:r.marks_read,p_rows:rows});
 if(s?.state==='not_due')return 'not_due';
 if(s?.state!=='saved'||s.findings!==rows.length)throw Error('FLAG_READ_BAD_RECEIPT');
 log(`WKYS_FLAG_READ ${week} ${r.marks_read} marks read, ${rows.length} repeated`);
 return 'done';
}
