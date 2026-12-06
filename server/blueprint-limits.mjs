// Size limits for one Blueprint (her ruling 5 Dec 2026: every workflow the buyer lists gets its full plan, no cap).
// Her ruling 5 Dec 2026 ("i think we just cut it off at 20 workflows"): past WORKFLOW_MAX listed workflows, the top
// WORKFLOW_MAX get full plans and the rest are ranked in a short section, never an URGENT email.
export const WORKFLOW_MAX=20;
// One workflow writes about 37,000 characters; each further workflow about 18,000, so WORKFLOW_MAX needs about 380,000
// plus a list of unplanned ones. The database checks the same numbers (supabase/blueprint-richer-limits.sql).
export const REPORT_MAX=420000;
// The stored structured snapshot (sections, financial model, evidence) of the largest report: JSON keys and escaping
// take about 2.5 times the printed text.
export const EXPORT_MAX=1200000;
