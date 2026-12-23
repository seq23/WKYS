# Turning Alex's typed AI answers on (owner's decision, never a builder's)

Today Alex is off in production. The widget gives the built-in guidance, and `GET /api/concierge?status` returns `{"ok":true,"enabled":false}`. No buyer is offered a typed AI question while it is off.

Pages Functions cannot take a Rate Limiting binding (https://developers.cloudflare.com/pages/functions/bindings/), so the call budget is a D1 table (`server/concierge-budget.mjs`).

To turn it on, all of these, in Pages > wkys > Settings (production), then redeploy:
1. Bind a D1 database as `CONCIERGE_DB` (an empty one; the table creates itself).
2. `SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED=true` and `SPRY_CONCIERGE_BILLING_MODE=free_only`. Only true on a Workers AI Free account: past 10,000 neurons a day a Paid account is billed (https://developers.cloudflare.com/workers-ai/platform/pricing/).
3. Optional `SPRY_CONCIERGE_DAILY_CAP` (default 300, never above 400, 0 is off, junk is the default).

Why 400 is the ceiling: a call is capped at 12,000 bytes in (about 4,000 tokens) and 220 tokens out, about 24 neurons, so 400 calls is under 9,700 of the 10,000 free neurons. The account's other Workers AI use shares that allowance.

What the buyer sees at the cap, with no database, or if the count cannot be read: the built-in guidance, never an error line. Every one of those is refused, never allowed.
