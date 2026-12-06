// Intake retention (her ask, 6 Dec 2026): 90 days after a Blueprint is delivered, its intake answers and AI working
// copies are erased by public.spry_purge_intake (supabase/intake-retention.sql). Called from the business lane every
// tick; the database runs a real sweep at most once per 20 hours. Every real sweep prints its census line.
import {rpc} from './funnel.mjs';
export async function retentionSweep(call,{dryRun=false,log=console.log}={}){
 const x=await rpc(call,'spry_purge_intake',{p_client:null,p_dry_run:dryRun});
 if(x?.state==='not_due')return 'not_due';
 const n=k=>Number.isInteger(x?.[k])&&x[k]>=0;
 if(x?.state!=='done'||!['checked','deleted','waiting','revisions_deleted','revisions_kept'].every(n))throw Error('RETENTION_BAD_RECEIPT');
 log(`WKYS_RETENTION ${x.dry_run?'dry-run ':''}${x.deleted} deleted, ${x.checked} checked, ${x.waiting} waiting, ${x.revisions_deleted} draft versions deleted, ${x.revisions_kept} kept`);
 return 'done';
}
