# Blueprint: going live, and taking it back offline

Written 18 Dec 2026, after the owner found the site had looked live for weeks while none of the AI setup was done.
"Live" means a buyer can pay for a Blueprint and production writes and checks it. Every step below is checked by a live
read, never by memory. The site's server-side switches (Pages env flags, Stripe live keys, terms) were set earlier and are
read by `server/checkout-mode.mjs` `checkoutReady`.

## What opens checkout (and removes the maintenance notice)

There is no separate notice switch. The notice at the Blueprint checkout form shows whenever
`GET /api/funnel/terms?kind=assessment` returns `"checkout_enabled":false` (`assets/direct-checkout.js`; docs/MAINTENANCE-NOTICE.md).
`checkout_enabled` is true only when all of these hold:

1. **Site switches**: `checkoutReady(env)`: the funnel, checkout, automation and commercial flags, the Stripe live key
   and the webhook secret on Pages.
2. **Published terms**: the assessment agreement exists.
3. **Writer gate** (`server/ai-providers.mjs` `blueprintWriterGate`), set in the founder dashboard:
   - Anthropic key and the paid Gemini key saved (AI providers);
   - role **Blueprint generation** = anthropic / `claude-opus-5-5` (5 / 20 micro-USD a token), enabled;
   - role **Independent quality review** = gemini / `gemini-3.1-pro-preview` (4 / 18), enabled, and the Gemini key's
     sha256 equals `SPRY_GEMINI_PAID_KEY_SHA256` (the paid key);
   - **AI budget above $0**: "Total rolling 24-hour AI budget" and "Maximum total cost per Blueprint" (same page,
     "Save budgets and pause state"), and the emergency pause **off**. (Before 18 Dec 2026 the budget was not part of
     the gate: setting both roles opened checkout with a $0 budget for three minutes. No order came in.)

So the notice comes off by itself the moment the last of these is true, and comes back the moment any is false.

## Steps to live, in order

| # | Step | Who | Proof (read-only) |
|---|---|---|---|
| 1 | All free test runs read and their fixes landed (the PR is green on main) | Claude | `gh pr view <n> --json state` = MERGED; main CI green |
| 2 | Keys saved: Anthropic, paid Gemini (OpenAI optional) | Owner pastes; Claude copies each from the vault to her clipboard | `select provider from spry_ai_provider_keys` lists them; the saved key's sha256 equals the vault key's |
| 3 | Roles set: writer Opus 5.5, checker Gemini 3.1 Pro; research analysis optional | Claude in the dashboard | `curl -s https://wekeepyouspry.com/api/health/writer` gives `"state":"PASS"` |
| 4 | Paid test runs (simple, medium, hard buyer) on this Mac with the vault keys; every output read and fixed before more paid runs | Claude | each result read as the buyer |
| 5 | Database limits current: `node scripts/activation/shared-wkys.mjs --check --migrate` names nothing pending; else `--apply --migrate` | Claude, with the owner's go | the check prints nothing pending |
| 6 | Budget set above $0, pause off (founder dashboard, AI budget) | Claude, on the owner's word | `/api/funnel/terms?kind=assessment` gives `"checkout_enabled":true`; the notice is gone from /blueprint |
| 7 | One real purchase with code TEST100 | Owner | `curl -s https://wekeepyouspry.com/api/health/real-sale` gives `"state":"PASS"` once its Blueprint is written and checked |

## Taking it back offline (any one of these, fastest first)

1. **Emergency pause** (founder dashboard, AI budget, tick "Emergency pause", reason, Save): checkout closes, the notice
   returns, no new AI work starts.
2. **Budget to $0** on the same page: the same effect.
3. Untick **Enable this role** on Independent quality review and save: the same effect.

Proof each time: `curl -s "https://wekeepyouspry.com/api/funnel/terms?kind=assessment" | grep -o '"checkout_enabled":[a-z]*'`
gives `false`. Orders already paid keep running under their own records; refunds are in the founder dashboard.
