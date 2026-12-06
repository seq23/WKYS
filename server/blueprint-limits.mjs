// Size limits for one Blueprint (her ruling 5 Dec 2026: every workflow the buyer lists gets its full plan, no cap).
// Her rulings 5 Dec 2026 ("i think we just cut it off at 20 workflows", then "15 max not 20"): past WORKFLOW_MAX listed
// workflows, the top WORKFLOW_MAX get full plans and the rest are ranked in a short section, never an URGENT email.
export const WORKFLOW_MAX=15;
// One workflow writes about 37,000 characters; each further workflow about 18,000, so WORKFLOW_MAX needs about 290,000,
// plus the short list of unplanned ones (up to 80 lines). The database checks the same numbers
// (supabase/blueprint-richer-limits.sql).
export const REPORT_MAX=340000;
// The stored structured snapshot (sections, financial model, evidence) of the largest report: JSON keys and escaping
// take about 2.8 times the printed text.
export const EXPORT_MAX=1000000;
// One AI message: the review and repair messages carry the whole report and its structured snapshot.
export const MESSAGE_MAX=EXPORT_MAX;
