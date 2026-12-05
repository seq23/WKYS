# WKYS — P1.6 Alex Sales Intelligence source implementation
Date: 2026-12-01 | Repo: `seq23/WKYS` | Scope: P1.6 only

## Intended buyer journey and protected boundaries
Alex is a disclosed AI advisor in the existing site widget and the Blueprint presales section. A visitor can buy the standalone $1,500 Blueprint without using Alex, can inquire directly about an eligible $10,000 Transformation without first buying a Blueprint, and can inquire directly about custom $25,000+ Partnership without a Blueprint prerequisite. Blueprint remains the hero offer, not a prerequisite. No custom quotes, eligibility approvals, vendor subscriptions, guaranteed 30-day timelines, payment changes, implementation checkout activation or live outreach are authorized in P1.6.

## Implemented
1. A bounded deterministic sales-discovery engine, shared across the two existing Alex surfaces, infers **only explicit self-reported** role (9 buyer families), scope (all canonical 8), objective, delivery preference, timeline, sponsorship/approval dependency and sensitive/scope complexity signals. Unknown remains unknown; it never turns a self-assertion into a verified fact.
2. Alex surfaces show a preliminary decision path (Blueprint for DIY, Transformation **review** for bounded done-for-you, Partnership **review** for custom/large builds, human review for sensitive decisions, or no recommendation), reasoning, an optional next discovery question, limitations and a direct service link. Multi-venture DIY remains a Blueprint candidate; complex builds receive Partnership review. No auto-priced custom quote.
3. Three commercial CTA paths with attribution-only query parameters; no identifying information in URLs; direct inquiry for both implementation offers. The route does not authorize checkout, procurement, delivery or publication.
4. A third per-session sales opt-out choice (Partnership) joins existing Blueprint/Transformation opt-outs. The no-sales preference suppresses all three. Session-local question history and inferred information are never stored as leads. Optional anonymous interaction-count analytics include only a provider-agnostic event category and widget surface, never user questions or identifiers.
5. With explicit consent and only when the previously enabled **free-only** Workers AI gate and IP-rate gate pass, Alex can request an educational answer. The remote server independently reconstructs a bounded, unverified route from the submitted questions and instructs the model not to claim eligibility, contracts, guaranteed timelines or custom quotes. Local guidance works with zero provider configuration or spending.
6. Mobile and desktop DOM-safe preliminary recommendation UI: no `innerHTML` for visitor input; no persistence of contact details or transcripts; risk/unknown and decline controls remain fail-closed.

## Scope and consistency checks
Canonical scope/buyer IDs: `server/targeting-taxonomy.mjs`. The small client-side `assets/alex-intelligence.js` registry is tested against its IDs; this avoids publishing the larger confidential server-side registry wholesale. Offer facts remain in `assets/offer-facts.js`; no copy of margins, costs or quote calculations is embedded in Alex. Existing direct payment, order-bound credit verification, founder approval, private data, and publication APIs are untouched. AI generation/review model assignments and budget controls remain owner-only, independent of Alex.

## Local validation (not external proof)
From the extracted full source root, with Node.js >= 20:

```bash
npm run build
node scripts/concierge-test.mjs
node scripts/p1-6-alex-intelligence-test.mjs
npm test
```

Verify `public/index.html` and `public/ai-opportunity-assessment.html` are generated and served without enabling any API; no actual login, card, model call or production credential is required. Avoid production provider calls or real personal details in tests.

## External acceptance transferred to PRIVATE-HANDOFF
The single canonical external queue is `PRIVATE-HANDOFF/CURRENT-EXTERNAL-ACCEPTANCE-QUEUE.json`, with P1.6 synthetic browser and staging provider/analytics items. Browser requirements: local Node build, `python -m pip install playwright`, `python -m playwright install chromium`, then `python scripts/p1-6-browser-smoke.py --evidence-dir ./alex-acceptance-evidence`. It intercepts all `/api/**` traffic; use only synthetic questions. Evidence: receipt JSON, screenshots, browser engine/version and any failing trace. Negative scenarios: private secrets/identifiers refused, sensitive cases human-reviewed, opt-outs across both surfaces, no unconsented AI, mobile width, legacy purchase CTA intact.

For staging-only provider verification, deploy a disposable Cloudflare Pages preview with approved **free-only** Workers AI binding and IP rate limit, and capture sanitized HTTP status, request model and refusal outcomes (no transcripts). Test 403 bad Origin, 415 content-type, 400 secrets/malformed/rejected, 429 rate limiting, 503 no budget/binding, 200 bounded consented reply, anonymous counts enabled/disabled. Include the originating code SHA and module revision in evidence. No real charges, provider activation, production mutations or live customer data. Cloudflare account-level billing controls remain authoritative; the local free-only flag alone is not a provider billing cap.

## Owner-operation and continuation
There are no new credentials, database tables or migrations in P1.6. To inspect the work, run the included read-only localhost preview. Enable production only after existing release gates and external evidence are satisfied. **Next source artifact: P1.7 — individual/corporate purchasing and applicable eligibility enforcement.** P1.8, P2–P4 and deferred B6.2 remain outside this release.
