# P1.4 — private decision-ready Blueprint deliverables

## Scope
Extend one existing, paid and authenticated Blueprint engine. A verified structured publication now has two additional download formats, with no extra AI generation, billing action, database mutation, or pricing change. The customer workspace exposes `decision-zip` and `leadership-pptx` on the existing `/api/funnel/assessment/export?client=…&format=…` endpoint, using the same authenticated membership, workspace tier, published-state and user-scoped publication read as PDF/XLSX/JSON. No anonymous route or public storage. Historic text-only reports retain their prior downloads; decision derivatives require verified structured export JSON and fail closed on tampering.

## Customer experience
After a Blueprint is published, sign into the private workspace. Select **Download private decision packet (PDF, text and PowerPoint)** or **Download leadership presentation (PowerPoint)**. The packet contains a decision memo, full business/investment and time case, implementation plan and procurement/access brief, each as PDF and editable UTF-8 text; an editable macro-free PowerPoint; START-HERE and a SHA-256 manifest. The standalone deck equals the included deck byte-for-byte. All downloads remain customer-owned and confidential. Do not forward them without review and redaction. No email, vendor request, spending, deployment, approval or account permission is created by downloading a file.

## Canonical derivation contract
- Verify the immutable published text hash, reconstructed structured report, financial snapshot, approved research evidence and exact financial block through `publicationExport` before any derivative. Read scope only from the verified financial snapshot, not mutable intake. Unscoped historical structured publications use a legacy bounded assessment label.
- Decision memo: exact executive outcome, strategy, constraints, proposed bounded-pilot decision, approval boundary, priorities, owners, dependencies, acceptance, fallbacks, roadmap and scenario summaries.
- Investment/time case: exact published financial block, priorities, alternatives, scope exclusions, limitations and roadmap. No additional arithmetic beyond cents/hundredths formatting for the summaries. Missing or invalid scenarios remain unavailable. Personal time is not monetized. Capacity is not cash. Separate priority venture scenarios are never summed. A bounded multi-venture workflow-set estimate is not a portfolio return.
- Implementation plan: exact canonical workflow inventory, current technology, architecture, data flow, access boundaries, prioritized opportunities, automation, AI roles, quick wins, build specifications, prompt library, security, 30/60/90 roadmap, training, handover, acceptance and rollback.
- Procurement/access brief: implementation and technology alternatives, approved cost assumptions/observations, access and privacy gates, failure/rollback, actual published source URLs/dates/digests/fragments, and an explicit purchase-verification checklist. No vendor endorsement, verified compliance claim, purchase order or contract. Use owner approval rather than assuming a corporate procurement department for a personal/solo customer.
- Leadership presentation: editable, text-only OOXML slide deck with no macros, external links or embedded customer files. Deterministic layout, continuation slides for longer canonical text. Exact report hash is retained in the final evidence slide and bundle manifest.
- No raw intake quotes or unbound research excerpts are added to derivatives. Canonical narrative can still contain confidential details, including personal and venture data; the packet is NOT an anonymized artifact. Customers must redact for each recipient. Mixed personal/business and multi-venture workflows remain one private packet because the existing canonical workflow contract does not carry a reliable structured lane ID; do not automatically partition or share data based on generated prose. Scope policies do not grant connected-account permissions or execute tasks.
- No public sample, marketing change or new pricing. P1.8 will align public synthetic samples and broaden actual quality acceptance.

## Local source validation
From the extracted exact repository root with Node 20+:

```
npm run build
npm test
node scripts/stage-a-acceptance.mjs --run-local
node scripts/p1-decision-packet-test.mjs
```

For offline eight-scope sample output, set `WKYS_DECISION_FIXTURE_DIR` to a fresh private directory outside the repository before running the final script. Its fixtures verify deterministic derivation and archive integrity, not actual AI semantic quality. For existing five original and five role-diverse synthetic reports, run `node scripts/blueprint-sample-acceptance.mjs <fresh-private-output-directory>` and use `--role-profiles` on a separate directory. No paid providers needed. Do not publish those sample files. Generated documents contain Unicode in editable text and OOXML; existing PDF renderer uses WinAnsi and marks unsupported glyphs explicitly. Use editable text for exact Unicode. PowerPoint font rendering varies by installed fonts.

## External acceptance and evidence
Use the existing P0 consolidated acceptance runbook and exact candidate environment. No live customers, charges, email or appointments. Synthetic Chromium fixture now exercises all five downloads and private visibility. `scripts/p0-local-payment-acceptance.mjs --run --fulfillment --profile buyer-owner --delivery` (with all existing required safety configuration) now verifies both new formats, denies unpaid and other-tenant attempts and captures the exact artifacts and source digest along with the existing three formats; the other four quality profiles reuse the same runner. The existing quality evaluator requires all five formats and reconstructs decision artifacts from the checked canonical report; changed/absent/extra files fail the artifact checks. Confirm actual rendered artifacts open in customer software and are useful for the intended decision. The offline fixture evaluator cannot certify the AI's actual semantic accuracy, provider provenance or customer outcomes. Retain candidate-bound evidence and independent quality reviews; no release authority is conveyed by passing local checks. P1.8 expands actual role acceptance to personal, solo, multi-startup and combined use cases.

## Repo Operator handoff and rollback
Use the supplied private outer archive, exact source manifest and current START-HERE. Import only nested `WKYS-Repository.zip` into the verified isolated `seq23/WKYS` target using the installed governed Repo Operator updater. Run `repo help` to confirm the actual runtime commands; no deployment, merge or provider mutation authorized. No database schema change. Rollback is the prior P1.3 source snapshot under the existing governed release process; preserve all published reports and customer records. Existing exports remain unchanged by the additive formats. If actual acceptance fails, retain the evidence, repair the exact affected source, rerun acceptance and rebind to the next candidate.

## Settled decisions

### The person who gives the final yes is "the Approver" (owner ruling, 27 Dec 2026)

Status: built (PR #398): code prints the list, and the writer, editor and review are told the rule. Words saved before the rule still name titles until a fresh writer run. Her words: "instead of killing ourselves trying to make sure the role is right we can just find a pov exerpt opinion on a name to call the person who says yes in any company", then "go" on this design:

- One word everywhere for the person who gives the final yes: "the Approver". Every page, prompt, rule, sheet, slide and handoff line says it, e.g. "Nothing is sent until the Approver says yes."
- One short list near the front of the Blueprint names who that is per workflow (W1 Weekly board report: CFO), from the buyer's own answers (decisions `approver` / `c5_approvals`), never from the workflow's owner.
- The kit carries the same list once, in the file the buyer's AI reads first (YOUR-SETUP or its equal), marked as the one line to edit when the person changes. Other kit files point to it.
- Buyer did not say who approves: "Approver: you choose", with a blank to fill in. Never a guess.
- Business of one: "you", never "the Approver", and no list.
- Two people may approve ("CFO or COO"): the list says so; the text still says "the Approver". Approval by kind (spending, bank details, messages) goes in the same list.
- The person who does the work keeps their title; only the yes is renamed. A column such as "CFO sign-off" becomes "Approver sign-off"; the formulas, tests and sheet rules that read the name change with it.
- Checks that compare approver titles across files are retired where this makes them pointless: replace, do not add.
- The writer is told the rule. Prose is never fixed by blind find-and-replace ("the CFO reviews margins" is not an approval). Saved words are re-rendered only where code made the line, so an old saved sample looks mixed until a fresh writer run.
- Tests: the owner is never shown as Approver; a missing answer gives the blank; a business of one says "you"; two approvers; every buyer type in `sim:11`.
