# WKYS money limits

Every cap and limit on money for We Keep You Spry, in one place. Checked against the code and the live database on 20 Dec 2026.
The owner's rule: cost never blocks a Blueprint. Limits that stop spending exist only for test runs and runaway bugs; for customers, high spend only alerts her.

| # | Limit | Amount | Applies to | When it is hit | Where it lives |
|---|---|---|---|---|---|
| 1 | Test-run cap | 2x the expected spend: $30 a buyer x 2 = **$60 a buyer** | Only paid test runs, never customers | That test stops | `~/Work/wkys/paid-run.mjs` (her ruling 20 Dec 2026: "it needs to be 2x whatever u think it will be"); a lower `--cap` is raised to the minimum |
| 2 | Total test budget | **$500** | All paid test runs together | Stop and ask her | Her ruling, 19 Dec 2026 |
| 3 | Per-Blueprint ceiling in code | **$787** (2x the worst case the engine can spend, $393) | Each customer Blueprint | The run stops and the draft goes to her founder queue; never dropped | `server/blueprint-spend.mjs`, `data/engine-settings.json` (`blueprint_spend_ceiling_usd`, null = computed) |
| 4 | Per-Blueprint budget, live database | **$1,000** (the database maximum) | Each customer Blueprint | The AI stops spending on it | `spry_ai_budget.assessment_microusd`; raised from $100 on 20 Dec 2026 with her yes |
| 5 | Daily AI budget, live database | **$1,000 a day** (maximum) | All Blueprints together | New work waits until the next day | `spry_ai_budget.daily_microusd`; raised from $500 on 20 Dec 2026 |
| 6 | Daily research budget, live database | **$1,000 a day** (maximum) | Web lookups (tool prices and similar) | Lookups pause until the next day | `spry_ai_budget.research_daily_microusd`; raised from $25 on 20 Dec 2026 |
| 7 | Database maximum | $1,000 for each of rows 4-6 | The ceiling for those settings | Hard ceiling | Check constraints in `supabase/hostile-hardening.sql`, `assessment-job-recovery.sql`, `assessment-fulfillment.sql` |
| 8 | Repair tries | 3 paid tries a draft | Fixing a Blueprint that fails a check | It ships with a founder flag; only red-list problems wait for her | Rule `blueprint-never-held`; `server/automation.mjs` |
| 9 | Spend alert | Spend over **$250** on one Blueprint, or AI spend over **half** of what the customer paid | Each Blueprint | One email to her; never blocks | `supabase/blueprint-watch-alerts.sql` (`spry_enqueue_blueprint_watch`), sent by `server/blueprint-urgent.mjs` |
| 10 | Goodwill refund ceiling | Up to **$150** an order | A refund button only she can press on the founder page; never automatic, never offered to customers | The console refuses a bigger courtesy refund that lets the customer keep the Blueprint; bigger refunds take the normal refund path | `server/order-financials.mjs` (`GOODWILL_BLUEPRINT_MAX_CENTS`), built 7 Dec 2026 (#53) |
| 11 | Claude API cap (Boss OS) | $200 | Boss OS jobs only, not WKYS | That lane stops; never auto-reloads | boss-os `src/shared/models/chains.json` (`claude_api_cap_dollars`) |
| 12 | Cloudflare overage | $10 a month | Hosting | She is told that day | Working rule `cloudflare-overage` |

To check rows 4-6 live: `select daily_microusd/1e6, assessment_microusd/1e6, research_daily_microusd/1e6 from public.spry_ai_budget;`
Changing rows 4-6 goes through `spry_ai_operations_budget_set` (founder sign-in) or the owner's yes, and every change is written to `spry_ai_routing_audit`.

## Discount and referral codes

| Code | What it gives | Who gets it | Limits | Where it lives |
|---|---|---|---|---|
| **GIFT150** | 10% off: $150 off the $1,500 Blueprint ($1,350) | Anyone she gives it to | **No end date, no use limit** (her ask 20 Dec 2026: "make GIFT150 a code that runs permanently"). Never printed on a page | `server/referral-codes.mjs`; Stripe coupon with no end date in test and live |
| **CHARLESTON100** (retired 28 Dec 2026) | was $100 off ($1,400) | Nobody: a buyer who types it is told it has ended | Retired; `CHARLESTON100_RETIRED` in the same file brings it back | `server/referral-codes.mjs` |
| **Referral codes** (`SPRY-` plus 6 letters/numbers) | $100 off ($1,400) for the friend | Made automatically for each paying buyer (paid $1,000 or more; not free or test orders); shown as a P.S. in the "Blueprint ready" and the later check-in email, with a share link `wekeepyouspry.com/blueprint?ref=<code>` that fills the code in | Up to 3 friends, 60 days, never the buyer's own email. The buyer who shares it gets nothing back today | `server/referral-codes.mjs` (`ensureReferralCode`, `formatReferralBlock`), sent by `server/launch.mjs` |
| **TEST100** | 100% off | Only for her own tests, or people she hands it to | No end date unless she sets one in Stripe; never printed on a page; a free order is not a paid order (no referral code, no upgrade credit) | `server/blueprint-test-discount.mjs` |

One code per order: a referral code, GIFT150 and TEST100 never stack (CHARLESTON100 was retired 28 Dec 2026).
