# Alex's typed answers: ON, free tier, capped, no fallback

Alex is on in production (her order 22 Dec 2026: "alex should be switched on and working"). He has no canned fallback (her ruling 22 Dec 2026: "there should be no fucking fallback it either works or not"): `POST /api/concierge` returns the model's answer, or a real error status (`{"ok":false,"error":"<code>"}`: 400 bad request, 429 `too_many_questions` or `daily_cap`, 502 `model_failed` or `answer_rejected`, 503 `not_configured` or `budget_unreadable`). The widget then says "Alex isn't answering right now" with the contact email, and never pretends to answer.

Every failure that is Alex's, not the visitor's (503, 502, the daily cap), emails the developer (`SPRY_URGENT_ALERT_TO`, through Resend) at most once an hour (`server/concierge-alert.mjs`). A visitor's own bad request or per-visitor limit never mails anyone.

Pages Functions cannot take a Rate Limiting binding (https://developers.cloudflare.com/pages/functions/bindings/), so the call budget is a D1 table (`server/concierge-budget.mjs`).

What production needs (Pages > wkys > Settings, production; set 22 Dec 2026, live after the next deploy):
1. D1 database `wkys-concierge` bound as `CONCIERGE_DB` (the table creates itself).
2. `SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED=true` and `SPRY_CONCIERGE_BILLING_MODE=free_only` (the Workers AI free allowance is 10,000 neurons a day, https://developers.cloudflare.com/workers-ai/platform/pricing/).
3. The `AI` binding (already there). Optional `SPRY_CONCIERGE_DAILY_CAP` (default 60, never above 60, 0 turns Alex off and the live check goes red).

Why 60 a day and 15 a visitor: Alex shares the account's 10,000 free neurons a day with search-loop's main-account lane, which reads the whole day's use live and stops at 9,000 (own tier, `src/tier.mjs` in seq23/search-loop). That always leaves Alex 1,000 neurons. A call is capped at 6,000 bytes in (the real prompts are 4.2 to 4.9 KB; a longer question is refused as a plain 400, never counted) and 220 tokens out, about 16 neurons at the model's price (4,119 per million input tokens, 34,868 per million output tokens), so 60 counted calls (a retried answer counts twice) fit inside the reserve; a real question costs about 14. Lower search-loop's ceiling and the reserve, and this cap, can grow (`server/concierge-budget.mjs`). Reaching 60 is an alert, not a quiet fallback.

When Workers AI itself says the account's allowance is used up (HTTP 429, code 4006, "daily free allocation of 10,000 neurons"), Alex answers 429 `ai_allowance_used`, the developer gets ONE mail a day ("Alex: free AI allowance used up until 00:00 UTC", not "ALEX IS DOWN"), and the live check ends with NAMED STOP [ALEX_NOT_TESTED] (exit 3): not a pass, and not a red main for a quota. Note the accounts: the Pages binding is on the main Cloudflare account; search-loop's public question-page lane runs on a second free account, so that lane's allowance running out does not touch Alex.

Proof it is alive: `scripts/live-endpoints-check.mjs` asks production one real question after every deploy (deploy workflow) and every 6 hours (`.github/workflows/alex-live-check.yml`); a 503, a 429 (its own cap), `fallback:true`, an error body or an empty answer turns the run red (`ALEX_NOT_ANSWERING`). The same script reads the public scheduling, terms and availability endpoints and fails on any error (`ENDPOINT_FAILING`) or unreachable one (`ENDPOINT_UNKNOWN`).
