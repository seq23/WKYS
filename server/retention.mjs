// Retention (PD65/PD66/PD67, her ruling 11 Dec 2026), called from the business lane every tick; the database runs a
// real sweep of each kind at most once per 20 hours, and every real sweep prints its census line.
// 1. Intake: 7 days after a Blueprint is delivered (90 for orders delivered before supabase/retention-v7.sql ran), its
//    intake answers and AI working copies are erased by public.spry_purge_intake.
// 2. Files: 14 days after the latest delivery, every stored copy of the Blueprint is erased by public.spry_purge_files
//    (supabase/file-deletion-v7.sql); holds, open disputes and revisions in progress wait, older orders keep their terms.
import {rpc} from './funnel.mjs';
const counted=(x,keys)=>x?.state==='done'&&keys.every(k=>Number.isInteger(x?.[k])&&x[k]>=0);
export async function retentionSweep(call,{dryRun=false,log=console.log}={}){
 const x=await rpc(call,'spry_purge_intake',{p_client:null,p_dry_run:dryRun});
 let state='not_due';
 if(x?.state!=='not_due'){
  if(!counted(x,['checked','deleted','waiting','revisions_deleted','revisions_kept']))throw Error('RETENTION_BAD_RECEIPT');
  log(`WKYS_RETENTION ${x.dry_run?'dry-run ':''}${x.deleted} deleted, ${x.checked} checked, ${x.waiting} waiting, ${x.revisions_deleted} draft versions deleted, ${x.revisions_kept} kept`);
  state='done';
 }
 // Until supabase/file-deletion-v7.sql is applied (her AUTHORIZE line), the function is absent (404, which the shared caller wraps as a 502 'Provider request failed (404).'): say so, never fail the tick.
 let f;try{f=await rpc(call,'spry_purge_files',{p_dry_run:dryRun});}catch(e){if(e?.status===404||(e?.status===502&&e?.message==='Provider request failed (404).')){log('WKYS_FILE_DELETION_NOT_MIGRATED spry_purge_files absent: apply supabase/file-deletion-v7.sql');return state;}throw e;}
 if(f?.state==='not_due')return state;
 if(!counted(f,['checked','deleted','waiting','old_terms']))throw Error('RETENTION_BAD_RECEIPT');
 log(`WKYS_FILE_DELETION ${f.dry_run?'dry-run ':''}${f.deleted} deleted, ${f.checked} checked, ${f.waiting} waiting, ${f.old_terms} on earlier terms`);
 return 'done';
}
