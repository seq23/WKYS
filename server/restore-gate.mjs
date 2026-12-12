// PD144 restore guard and PD66 download receipts (supabase/deletion-routine-v7.sql). After a database restore, the
// first caller of public.spry_restore_gate re-erases every order the deletion log marks deleted and destroys its key
// again; the scheduled tick calls it before any other retention stage and the portal calls it before it serves a
// Blueprint. Until the migration is applied (her AUTHORIZE line) the function is absent (404): each caller says so
// with a named log line and works as before. An unreadable cluster identity is 'unknown', never 'clean'.
import {rpc} from './funnel.mjs';

// A function the database does not have yet. PostgREST answers 404, which server/funnel.mjs remote() raises as
// HttpError(502,'Provider request failed (404).'); a bare status 404 is accepted too. Nothing else counts as absent.
export const missingFunction=e=>e?.status===404||(e?.status===502&&e?.message==='Provider request failed (404).');
const count=(x,k)=>Number.isInteger(x?.[k])&&x[k]>=0;
export async function restoreGate(call,{log=console.log}={}){
 let x;
 try{x=await rpc(call,'spry_restore_gate',{});}
 catch(e){if(missingFunction(e)){log('WKYS_RESTORE_GATE_NOT_MIGRATED spry_restore_gate absent: apply supabase/deletion-routine-v7.sql');return 'absent';}throw e;}
 if(x?.state==='clean')return 'clean';
 if(x?.state==='repurged'&&['checked','reerased','keys_destroyed'].every(k=>count(x,k))){
  log(`WKYS_RESTORE_REPURGED ${x.reerased} orders erased again, ${x.keys_destroyed} keys destroyed, ${x.checked} in the deletion log`);
  return 'repurged';
 }
 log('WKYS_RESTORE_CHECK_UNKNOWN the database identity could not be read; Blueprints are not served until it can');
 return 'unknown';
}

// The portal's serving check: 'clean' or 'absent' serves; a repurge that just ran asks for a reload (the row the caller
// read may predate it); 'unknown' or a failed check refuses.
export async function servingState(call,{log=console.log}={}){
 try{const s=await restoreGate(call,{log});return s==='clean'||s==='absent'?'serve':s==='repurged'?'reload':'refuse';}
 catch{log('WKYS_RESTORE_CHECK_FAILED');return 'refuse';}
}

// First and latest download per order (no IP). A failed or missing receipt never blocks the download: the buyer only
// gets the next daily reminder, which is the safe side.
export async function recordDownload(call,client,{log=console.log}={}){
 try{await rpc(call,'spry_record_download',{p_client:client});return true;}
 catch(e){log(missingFunction(e)?'WKYS_DOWNLOAD_RECEIPT_NOT_MIGRATED spry_record_download absent: apply supabase/deletion-routine-v7.sql':'WKYS_DOWNLOAD_RECEIPT_FAILED');return false;}
}

// The order's own dates for the portal (supabase/deletion-routine-v7.sql spry_order_windows): {live, windows}. live is
// true once the deletion routine is in the database, so the portal states deletion dates only when they are real;
// windows is null before delivery. Not migrated or unreadable: {live:false, windows:null}, the portal as before.
export async function orderWindows(call,client,{log=console.log}={}){
 try{const w=await rpc(call,'spry_order_windows',{p_client:client});return {live:true,windows:w&&typeof w==='object'&&typeof w.files_delete_on==='string'?w:null};}
 catch(e){log(missingFunction(e)?'WKYS_ORDER_WINDOWS_NOT_MIGRATED spry_order_windows absent: apply supabase/deletion-routine-v7.sql':'WKYS_ORDER_WINDOWS_FAILED');return {live:false,windows:null};}
}
