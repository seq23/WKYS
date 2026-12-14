// Size limits for one Blueprint (her ruling 5 Dec 2026: every workflow the buyer lists gets its full plan, no cap).
// Her rulings 5 Dec 2026 ("i think we just cut it off at 20 workflows", then "15 max not 20"): past WORKFLOW_MAX listed
// workflows, the top WORKFLOW_MAX get full plans and the rest are ranked in a short section, never an URGENT email.
export const WORKFLOW_MAX=15;
// One workflow writes about 37,000 characters; each further workflow about 18,000, so WORKFLOW_MAX needs about 290,000,
// plus the short list of unplanned ones (up to 80 lines). v7 (frozen design PD21, R3: nothing is cut for length) adds
// 15 full cards of about 6,000 characters, up to 11 growth moves and the sponsor edition: the largest case measures
// 436,028 characters (scripts/report-size-v7-test.mjs), so REPORT_MAX is that plus a 25% margin, rounded up. The database
// checks the same number once supabase/blueprint-report-v7-limits.sql is applied (it replaces REPORT_MAX_V6, the cap
// supabase/blueprint-richer-limits.sql set).
export const REPORT_MAX_V6=340000;
export const REPORT_MAX=560000;
// The stored structured snapshot (sections, financial model, evidence) of the largest report: JSON keys and escaping
// take about 2.8 times the printed text.
export const EXPORT_MAX=1000000;
// One AI message: the review and repair messages carry the whole report and its structured snapshot.
export const MESSAGE_MAX=EXPORT_MAX;
// v7 call plan (frozen design PD21, R10; plan ambiguity 1, coordinator ruling 12 Dec 2026). Up to 15 cards at 2 workflows
// per part call is 8 part calls; at most PART_PARALLEL run at once, so 8 parts run in two rounds. Beside the parts, the
// growth, sponsor, finishing, desk-reader and editor calls are 'generation_part' calls of the same attempt. The database holds the same caps
// (supabase/blueprint-writer-v7.sql, then supabase/blueprint-editor-rounds.sql), pinned by scripts/blueprint-call-plan-test.mjs.
export const PART_SIZE_V7=2;
export const PART_PARALLEL_V7=5;
export const PARTS_MAX=Math.ceil(WORKFLOW_MAX/PART_SIZE_V7);
export const EXTRA_PART_CALLS=Object.freeze(['growth','sponsor','finish','desk:facts','desk:builder','desk:value','editor']);
// Rewrites of one attempt (14 Dec 2026, supabase/blueprint-editor-rounds.sql): the writer's one single-call rewrite, one
// admission rewrite, and REVIEW_REPAIRS_MAX rounds of the editor answering the checker. They shared two calls before, so a
// draft whose shape needed fixing had no call left for what the checker found.
export const ADMISSION_REPAIRS_MAX=2,REVIEW_REPAIRS_MAX=3;
// Per-attempt caps by reservation purpose; generation_part adds the one inline retry of a dropped part call
// (writeBlueprint transientRetries=1).
export const PART_TRANSIENT_RETRIES=1;
export const CALL_CAPS=Object.freeze({generation:1,generation_part:PARTS_MAX+EXTRA_PART_CALLS.length+PART_TRANSIENT_RETRIES,repair:ADMISSION_REPAIRS_MAX+REVIEW_REPAIRS_MAX,draft_review:2,repair_review:4,research_analysis:1});
export const ATTEMPT_CALLS_MAX=Object.values(CALL_CAPS).reduce((a,b)=>a+b,0);
// R10: the 30-call job limit counts every call of every attempt.
export const JOB_CALLS_MAX=30;
export const PART_ROUNDS=n=>Math.ceil(Math.ceil(Math.min(n,WORKFLOW_MAX)/PART_SIZE_V7)/PART_PARALLEL_V7);
