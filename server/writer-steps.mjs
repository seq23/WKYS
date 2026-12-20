// Blueprint writer resume (supabase/blueprint-writer-resume.sql). Every finished paid step of a draft job (research, the
// research analysis, the shared call, each workflow part, the finishing call, the admitted and repaired drafts) is saved
// per job, bound to the attempt's lease and to a sha256 of that step's exact input. A later attempt of the same job reuses
// a saved step instead of paying for it again; a step whose input changed is never reused.
import {rpc} from './funnel.mjs';
import {hash} from './commercial.mjs';
import {AssessmentJobError} from './assessment-jobs.mjs';
// The scheduler aborts the business lane's request at 870 s (scheduler/worker.mjs), which ends this run mid-call. A draft
// job's run stops 20 s before that, and a model call starts only when the call can finish inside what is left:
// a writer call (shared, part, finishing) needs 780 s (a 96,000-token write streams in about 768 s); any other call needs
// its own 300 s timeout. A call that cannot start, or that the end of the run cuts, pauses the job (WRITER_RESUME): the
// next run resumes from the saved steps.
// SCHEDULER_ABORT_MS is scheduler/worker.mjs BUSINESS_LANE_TIMEOUT_MS (a separate Worker bundle, so not imported here);
// scripts/writer-resume-test.mjs fails when the two differ.
import {MODEL_TIMEOUT_MS} from './ai-providers.mjs';
export const SCHEDULER_ABORT_MS=870000,RUN_MARGIN_MS=20000,RUN_WINDOW_MS=SCHEDULER_ABORT_MS-RUN_MARGIN_MS,WRITER_START_MS=780000;
// whole: a writer rewrite ('repair' from server/blueprint-writer.mjs) returns a whole part, as long as the write it
// replaces, so it needs the writer's window too (paid TEST 20 Dec 2026: four part rewrites started with about six minutes
// left and the run's end cut all four). A review repair is an editor's few-sentence edit and keeps the model timeout.
export const startNeeds=(purpose,whole=false)=>whole||purpose==='generation'||purpose==='generation_part'?WRITER_START_MS:MODEL_TIMEOUT_MS;
export const windowLeft=(job,now=Date.now())=>{const until=Date.parse(job?.window_until||'');return Number.isFinite(until)?until-now:Infinity;};
export const writerResume=()=>Object.assign(new AssessmentJobError('WRITER_RESUME','Writer step does not fit in this run; resuming next run.',{retryable:true}),{upstream_transient:false});
export function assertCanStart(job,purpose,now=Date.now(),whole=false){if(windowLeft(job,now)<startNeeds(purpose,whole))throw writerResume();}
export const stepSha=(...parts)=>hash(JSON.stringify(parts));
// The job's saved steps; a lost lease or an unreadable checkpoint ends the attempt (retryable), never a silent fresh start
// that would pay for every step again while a newer attempt holds the job.
export async function writerSteps(call,job){
 let saved=null;try{saved=await rpc(call,'spry_writer_checkpoint',{p_job:job.id,p_lease:job.lease_id});}catch{}
 if(!saved||typeof saved!=='object'||Array.isArray(saved))throw new AssessmentJobError('WRITER_CHECKPOINT_UNAVAILABLE','Writer checkpoint unavailable or lease lost.',{retryable:true});
 return {
  get(key,sha){const s=saved[key];return s&&s.sha===sha&&s.doc!==undefined&&s.doc!==null?s.doc:undefined;},
  // A save that is refused or lost never fails the paid work already in hand: the attempt goes on with it, and only a
  // later resume loses that step (the database then refuses a pause with no saved progress).
  async put(key,sha,doc){let ok=false;try{ok=await rpc(call,'spry_save_writer_step',{p_job:job.id,p_lease:job.lease_id,p_key:key,p_sha:sha,p_doc:doc})===true;}catch{}
   if(ok)saved[key]={sha,doc};else console.warn('WRITER_STEP_NOT_SAVED',key.replace(/:.*/,''));return ok;},
 };
}
