// Size limits for one Blueprint (her ruling 5 Dec 2026: every workflow the buyer lists gets its full plan, no cap).
// One workflow writes about 37,000 characters; each further workflow about 18,000. 250,000 holds about a dozen.
// The database checks the same numbers (supabase/blueprint-richer-limits.sql).
export const REPORT_MAX=250000;
// The stored structured snapshot (sections, financial model, evidence) of the largest report.
export const EXPORT_MAX=700000;
