// Retention (PD65/PD66/PD67/PD68/PD144, her ruling 11 Dec 2026), called from the business lane every tick; the database
// runs a real sweep of each kind at most once per 20 hours, and every real sweep prints its census line.
// 0. Restore guard: after a database restore, every order the deletion log marks deleted is erased again and its key
//    destroyed, before any other stage (server/restore-gate.mjs, supabase/deletion-routine-v7.sql).
// 1. Intake: 7 days after a Blueprint is delivered (90 for orders delivered before supabase/retention-v7.sql ran), its
//    intake answers and AI working copies are erased by public.spry_purge_intake.
// 2. Files: 14 days after the latest delivery, every stored copy of the Blueprint is erased by public.spry_purge_files
//    (supabase/file-deletion-v7.sql); holds, open disputes and revisions in progress wait, older orders keep their terms.
// 3. Paid intakes never submitted: answers erased 30 days after the last edit (public.spry_purge_unsubmitted).
// 4. Proof records: refreshed for every paid order, deleted 7 years after purchase (public.spry_proof_sweep).
// Stages 0, 3 and 4 wait for supabase/deletion-routine-v7.sql (her AUTHORIZE line): absent, each says so by name.
import {rpc} from './funnel.mjs';
import {restoreGate,missingFunction} from './restore-gate.mjs';
const ABSENT=Symbol('absent');
const counted=(x,keys)=>x?.state==='done'&&keys.every(k=>Number.isInteger(x?.[k])&&x[k]>=0);
async function stage(call,name,body,migration,log){
 try{return await rpc(call,name,body);}
 catch(e){if(missingFunction(e)){log(`${migration} ${name} absent: apply supabase/${migration==='WKYS_FILE_DELETION_NOT_MIGRATED'?'file-deletion-v7':'deletion-routine-v7'}.sql`);return ABSENT;}throw e;}
}
export async function retentionSweep(call,{dryRun=false,log=console.log}={}){
 const gate=await restoreGate(call,{log});
 const x=await rpc(call,'spry_purge_intake',{p_client:null,p_dry_run:dryRun});
 let state='not_due';
 if(x?.state!=='not_due'){
  if(!counted(x,['checked','deleted','waiting','revisions_deleted','revisions_kept']))throw Error('RETENTION_BAD_RECEIPT');
  log(`WKYS_RETENTION ${x.dry_run?'dry-run ':''}${x.deleted} deleted, ${x.checked} checked, ${x.waiting} waiting, ${x.revisions_deleted} draft versions deleted, ${x.revisions_kept} kept`);
  state='done';
 }
 const f=await stage(call,'spry_purge_files',{p_dry_run:dryRun},'WKYS_FILE_DELETION_NOT_MIGRATED',log);
 if(f!==ABSENT&&f?.state!=='not_due'){
  if(!counted(f,['checked','deleted','waiting','old_terms']))throw Error('RETENTION_BAD_RECEIPT');
  log(`WKYS_FILE_DELETION ${f.dry_run?'dry-run ':''}${f.deleted} deleted, ${f.checked} checked, ${f.waiting} waiting, ${f.old_terms} on earlier terms`);
  state='done';
 }
 if(gate!=='absent')for(const [name,label] of [['spry_purge_unsubmitted','WKYS_UNSUBMITTED_DELETION'],['spry_proof_sweep','WKYS_PROOF_RECORDS']]){
  const s=await stage(call,name,{p_dry_run:dryRun},'WKYS_DELETION_ROUTINE_NOT_MIGRATED',log);
  if(s===ABSENT||s?.state==='not_due')continue;
  if(!counted(s,['checked','deleted','waiting']))throw Error('RETENTION_BAD_RECEIPT');
  log(`${label} ${s.dry_run?'dry-run ':''}${s.deleted} deleted, ${s.checked} checked, ${s.waiting} waiting`);
  state='done';
 }
 // The purges ran, but a restore could not be ruled out: never report this tick as done.
 return gate==='unknown'?'unsure':state;
}
