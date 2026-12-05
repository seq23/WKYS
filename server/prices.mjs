// The one home of the implementation prices in server code, in cents. Every server module and Pages
// Function reads them from here; scripts/price-constant-test.mjs fails on a second copy under server/ or
// functions/. The database enforces the same amounts in its own checks (supabase/*.sql).
export const ASSESSMENT_CREDIT_CENTS=150000;      // the paid Blueprint, credited to the install
export const IMPLEMENTATION_TOTAL_CENTS=1000000;  // the 30-day install
export const UPGRADE_BALANCE_CENTS=850000;        // the credited upgrade: total less the Blueprint credit
// '$8,500' for 850000: the wording signed agreements and prompts already carry, byte for byte.
export const usd=cents=>'$'+(cents/100).toLocaleString('en-US');
