# WKYS P1.8 — Samples and Diagnostics — source implementation

Source milestone: 2026-12-01. Repository: `seq23/WKYS`.

## Full intended commercial system

A buyer can see exactly what a $1,500 advisory Blueprint contains before purchase, identify their own scope and constraints using the seven existing free diagnostics, purchase through the preserved checkout, submit a secure customer intake, receive a 19-section independently QA-reviewed and **human-approved** Blueprint and a Bring Your Own AI implementation handoff, and optionally purchase an independently scoped installation. A Blueprint alone is not installed software, compliance certification or guaranteed savings.

## Scope and evidence delivered

1. **Public previews, not full reports:** `/sample-blueprint` and four scope-specific pages (personal planning, one-person consulting, multi-startup operations, combined personal/business). Every page shows **exactly 19 short fictional excerpts** from the canonical sections, plus a teaser of the separate self-service LLM handoff. Sections and prices are not redefined; private synthetic JSON/PDF/PPTX fixtures under `site/sample-fixtures/` stay outside `public/`. Homepage and Blueprint offer page link to the previews.
2. **What $1,500 buys:** clear customer-facing 19-section explanation, independently reviewed advisory recommendations, owner publication approval, optional included consultation, private exports/decision packet and AI implementation handoff. This **does not** include implementation or a guaranteed outcome. Honest synthetic labels and source limitations are maintained.
3. **Diagnostics:** existing free tools gain role-and-scope context, permission/financial boundaries, and a specific recommended next discovery task; no new diagnostic engine, required payment or duplicate CRM. User selections are local and separate from any authenticated paid intake.
4. **Self-service LLM handoff:** deterministic, private, publication-bound instruction with SHA, task order, workflow-specific context, permissions, test/rollback rules, and Claude/Codex/Gemini/ChatGPT/compatible-LLM guidance. This companion **does not add a mandatory 20th section**. It reuses verified structured report data and makes no extra model call.
5. **Human review / batch approval:** new SQL migration enforces a manual-only policy for all new publications, disables the prior worker auto-publish path and binds publication to owner-signed exact QA-cleared revision. Founder dashboard permits review, personal confirmation and atomic sign-off for up to 25 exact revisions; can approve without releasing or approve and publish. Every batch requires authenticated founder MFA (enforced by the existing owner RPC), verified revision IDs and explicit manual review attestation. A stale or ineligible item aborts the entire transaction.
6. **Optional owner's notes:** private founder editor can save/clear up to 2,000 characters for an exact unpublished revision. Changing a note revokes prior approval. Only if provided does the published PDF contain a separate optional Owner's notes section. Existing 19 core sections are unaffected, and published notes cannot be directly replaced.
7. **Optional customer free-hand context:** paid intake now includes a distinct, 4,000-character “Your priorities, in your own words” field for priorities, constraints, concerns and information not captured elsewhere. It is optional, saved/resumable, preserved on scope switch, rejected if containing recognized credentials, and included in the private, bounded model-input fact set. The model must account for relevant preferences or document tradeoffs/unknowns rather than treat the text as authorization to act. Customer data is never used as a cross-tenant cache key.
8. **Cost reuse:** canonical section schemas and fixed prompt instructions are re-used across projects; Anthropic's ephemeral cache control is applied to the stable shared system prefix when eligible. Provider caching is opportunistic and model/provider dependent, **not a guaranteed discount**. The existing budget reservations, per-Blueprint limits, independent QA, usage receipts and private financial controls remain in force. Never cache client intake, private findings or reports into another tenant's output.

## Local source verification

From repository root:

```
npm run build
node scripts/p1-scope-intake-test.mjs
node scripts/p1-8-implementation-test.mjs
node scripts/p1-4a-completion-test.mjs
node scripts/assessment-export-test.mjs
node scripts/p1-4a-ai-operations-test.mjs
```

`npm test` is broader and includes a historically long fixture-generation stage; capture its exact outcome and do not convert a timeout to PASS. Tests using mocked database/provider responses do **not** establish live PostgreSQL, RLS, real founder MFA, generated AI quality, browser, provider or delivery acceptance. Production activation remains disabled pending the separate acceptance lane.

## External acceptance (actionable handoff)

Use `PRIVATE-HANDOFF/CURRENT-EXTERNAL-ACCEPTANCE-QUEUE.json` tasks P1.8-E1–E7. Only an authorized *disposable staging* database is appropriate for executing the additive migration after prior P1.4A/P1.7 migrations and worker drain:

```
psql "$DISPOSABLE_DB_URI" -v ON_ERROR_STOP=1 -f supabase/p1-8-human-review-and-batch.sql
```

Do **not** run this against production without separate explicit authorization. Simulate published and unpublished candidates; verify old AUTO routes reject, exact MFA founder releases pass, forged users and foreign tenants fail, stale/duplicate/mixed batches roll back atomically, optional note content snapshots are immutable, and customer exports reflect the exact signed revision. Perform browser checks of 19 excerpt cards at desktop/mobile widths, keyboard/screen-reader flow, consent/notes save and private customer export under actual Auth. Test true provider caching and budgets using authorized provider test credentials only, reconciling reserved vs reported usage. Save redacted SQL query logs, screenshots, RPC/API traces and version-bound pass/fail receipts.

## Explicit exclusions

No production migrations/deployment; no provider charges or live API-key installation; no outbound emails; no employee replacement promises; no new mandatory Blueprint section; no publication of full synthetic sample reports; no launch of a new diagnostic engine; no P2 acquisition activation, P3 optimization, P4 fulfillment expansion, B6.2 or unsigned corporate invoice.

**Completed source milestone:** P1.8. **Next development phase:** P2 acquisition activation, while environment-dependent acceptance stays in the parallel PRIVATE-HANDOFF lane. No deploy, charges, commit, push or merge authorized.
