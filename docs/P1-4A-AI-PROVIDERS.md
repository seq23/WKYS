# WKYS — Founder AI provider, model, fallback and budget controls

**Scope:** additive extension to approved P1.4A, built on `seq23/WKYS`. This is source-only. It does not activate production, spend tokens, contact providers, or alter customer contracts.

## What is implemented

The existing `founder.html` owner dashboard now contains an **AI provider & model routing** section. It uses the same authenticated founder session and independently enforces enrolled Blueprint owner + AAL2/MFA authorization at the SQL RPC boundary. There is no duplicate login/admin app.

1. **Credentials:** Save, rotate or revoke write-only OpenAI, Anthropic, Gemini and Cloudflare Workers AI credentials. WKYS encrypts the key in the Cloudflare Functions runtime with AES-256-GCM before persisting ciphertext in private Supabase. API returns only `configured`, last-four hint and CAS version. No plaintext key is returned to the browser. The owner must separately install `SPRY_PROVIDER_KEY_ENCRYPTION_SECRET` as a 64-character hexadecimal environment **secret**. Do not rotate/lose it without an intentional re-encryption migration and recovery procedure. No customer can access these operations.
2. **Role assignments:** Select exact provider **and model ID** separately for `blueprint_generation`, `independent_review` and optional `research_analysis`; dashboard displays the effective role, version and state. Generation includes initial drafts, bounded repairs, selective/full regeneration; independent review checks Blueprint/report and implementation proposal. Reviewer and generator must not be the identical provider/model pair. Research analysis is advisory synthesis of already collected evidence; it is NOT web search, vendor verification, or permission to invent sources.
3. **Cloudflare fallback:** Separately select a Cloudflare Workers AI model per role. Requires an authentic 32-hex-character Cloudflare Account ID, scoped Workers AI API token and explicit conservative per-token rates. Default **OFF**. When ON, one Cloudflare request is allowed after an upstream 429, 5xx or network timeout, never after authentication 401/403, invalid/safety-blocked content, nontransient provider failures or exhausted budget. Both original and fallback costs remain reserved; ambiguous primary calls are not treated as free. The fallback remains subject to the existing tenant, job-lease, QA, approval and publication gates. An independent QA fallback must differ from both primary generator and generator fallback.
4. **Budgets:** Owner can set total rolling 24-hour reserved AI spend, per-Blueprint lifetime reserved spend and research rolling 24-hour spend, all in USD to two decimals; zero blocks the corresponding lane. Dashboard also shows reserved, provider-reported and uncertain usage, plus fallback-call count. Every change is MFA-required, version-checked, confirmed and audited. Global **Emergency pause** starts ON after migration and denies new assessment/research/provider reservations. These are internal WKYS reservations, not card controls or external-provider billing limits. Configure conservative maximum rates (micro-USD/token) from the actual model/provider contract before unpausing. Research API usage shares the research budget. Legacy launch UI is read-only and the migrated database rejects its unversioned direct budget edits.
5. **Operations:** Every model execution reserves against the existing durable budget before making a network request; one receipt is written for success/failure/uncertain. Cloudflare fallback has a second reservation bound to the primary and enforces one fallback. A successful AI response is not customer publication; it still requires schema/QA/evidence validation and founder policy. No automatic model selection based on cost or provider profitability; no implicit spending authority.

**Do not put credentials in** `.env` tracked files, source ZIPs, browser storage, logs, public HTML, SQL migrations, test fixtures using real tokens, or audit JSON. API keys are not payment credentials. Limit provider IAM and budget dashboards separately.

## Source and migration order

From the verified nested `WKYS-Repository.zip` root, read `CLAUDE.md` and `docs/P1-4A-OWNER-HANDOFF.md`; do not apply migrations to production for source acceptance. Prepare a disposable, isolated Supabase/PostgreSQL project with the already documented foundational WKYS and P1.4A migrations. First **pause and drain assessment/automation workers**. Apply, sequentially:

```text
supabase/p1-4a-founder-editorial.sql
supabase/p1-4a-model-provider-routing.sql
supabase/p1-4a-ai-cloudflare-fallback-and-budget.sql
```

These are ordered source migrations; the first may already be applied in a P1.4A environment. Each new migration is transactional and rejects running assessment jobs. Confirm `spry_blueprint_owners` has only deliberately enrolled founder identity. Enable MFA/AAL2 for acceptance owner; do not grant a customer or ordinary founder the owner role. The new operations row initially has `paused=true`. The new owner changes settings **only after** permissions/SQL acceptance are established and service secrets are installed via approved environment management. Do not place any real key in the ZIP.

When using actual providers later, assign a Claude or strong GPT generation model, a **different** independent reviewer model (GPT/Claude/Gemini according to available account permissions) and optional Gemini research analysis. Choose the exact model identifiers from the respective provider. Cloudflare Workers AI is the contingency model, not an automatic default.

### Owner workflow (when separately deployed/authorized)

1. Open the existing founder dashboard; authenticate and complete the MFA level required by the Blueprint owner RPC.
2. In **AI provider & model routing**, enter OpenAI/Claude/Gemini API keys as needed. Configure Workers AI account ID + scoped token only when desired. Each save/rotation requires a reason and explicit confirmation; the prior key cannot be retrieved again.
3. Set each role's provider, exact model ID, enabled state and conservative input/output **micro-USD per token** rates. The UI indicates which model does each job and the policy version. Do not mix up *per-million-token prices* and *per-token micro-USD rates*: e.g., $3 per million tokens = 3 micro-USD per token. Round upward for a budget ceiling if uncertain.
4. Optionally select Cloudflare fallback per role and enable only after testing its chosen model/schema capability against synthetic Blueprint prompts. Some Workers AI models cannot meet the 19-section output/QA requirements; fallback does not waive the schema requirements.
5. Set daily, per-Blueprint and research limits and check **Emergency pause**. Configure only after verified sandbox acceptance. Unpausing is explicitly confirmed, not an implicit deployment action.
6. Review usage/uncertain receipts; reconcile to actual vendor bills as evidence, since reservation ceilings are not invoice totals. Rotate/revoke keys from this same panel and verify that old routes fail closed.

## Source validation performed vs acceptance still required

Source tests are synthetic: `npm run build`, `node scripts/p1-4a-ai-operations-test.mjs`, and existing regression scripts. They do not call OpenAI, Claude, Gemini or Cloudflare and do not prove SQL transactions, IAM/MFA, actual provider response formats, network/service limits or Chromium browser behavior.

Run the existing local DB schema preflight with `node scripts/p1-4a-db-schema-acceptance.mjs --plan` first. In a separately authorized disposable DB run the documented `--run` procedure, **then** validate new tables, RLS denial, encryption secret persistence, ownership/CAS, operation pause and budgets, per-Blueprint and daily reservations, ambiguous failure double-reserve, fallback-once, AAL1/nonowner denial and separate QA receipt/linkage. Exercise the exact founder dashboard in the supported preview browser, including XSS/accessibility and full revision-to-publish-to-delivery after approved sandbox-only providers. Record redacted result evidence in PRIVATE-HANDOFF under the exact nested ZIP SHA. No production provider mutations, bills, customers, messages, deployment or merges are authorized by this source artifact.

## Rollback & failures

Keep the baseline and a disposable database snapshot. If migration fails, retain owner settings and audit for forensics; pause AI and restore the disposable snapshot rather than dropping policy tables from a live database. If a configured provider fails, do not assume an upstream request was free: keep receipts and conservative reserved amounts. If no fallback or a fallback itself fails, leave the job retryable or in the existing exception queue according to actual receipt state; never publish malformed or unreviewed output. If owner encryption secret is missing or invalid, the provider route fails closed rather than using a customer-entered key or exposing ciphertext.

**Excluded:** automatic custom quotes, customer ability to choose models or spend budgets, Codex CLI/sandbox autonomous coding, production activation, P1.5 site redesign, P1.6–P4, and any provider testing that incurs charges without separate authorization.
