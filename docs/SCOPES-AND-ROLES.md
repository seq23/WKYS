# Scopes vs. Responsibilities (Buyer Roles)

WKYS separates **what boundary is in scope** from **who the buyer is and what they are responsible for**. Keep these two concepts distinct across all site copy, intake forms, and Blueprint templates.

## 1. Scopes (what boundary is being planned)
Defined in `assets/assessment-questions.js` (`scopes`).
- Examples: `personal`, `business`, `multi_venture`, `department`, `division`, `initiative`, `portfolio_company`, `combined`.
- Controls **which scope-specific questions** appear in the paid intake, **entity/data isolation rules**, and **which financial model** applies (personal scopes never assign an hourly wage to personal time; multi-venture scopes keep entity billing and accounts separate).
- Rendered publicly on **`/solutions` Section 01** (`<!--@scope-cards-->` via `site/paths.mjs`). Never hardcode the count of scopes in headings or copy so new scopes can be added cleanly.

## 2. Responsibilities / Buyer Roles (who is buying)
Defined once in **`assets/assessment-questions.js` (`buyerRoles`)** — the single source of truth.
- Covers all 11 buyer perspectives (`individual`, `solo`, `multi_venture`, `combined`, `owner`, `division`, `functional`, `ai_leader`, `technology`, `pe`, `champion`) plus `unknown` ("Other / unsure").
- Automatically drives **three surfaces** with zero manual duplication:
  1. **Paid Intake Step 1** (`assets/funnel-client.js`): populates the `Your role` `<select>` and renders the live `#role-guide-preview` card (`tailored` deliverables + honest `compares_to` typical alternative).
  2. **`/solutions` Section 02** (`solutions.html` `<!--@buyer-cards-->` via `site/paths.mjs` + `scripts/build.mjs`).
  3. **`/experiences`** (`experiences.html` `<!--@experience-cards-->` via `site/paths.mjs` + `scripts/build.mjs`).

## How to add or update a buyer role
1. Edit `buyerRoles` in `assets/assessment-questions.js` (keep `tailored` concrete and `compares_to` honest — no guaranteed ROI or savings claims).
2. If the new role needs its own bespoke **For your situation** Blueprint records, add its family mapping in `server/assessment-structure.mjs`, PDF eyebrows in `server/assessment-pdf.mjs`, and reviewer guidance in `server/assessment-review.mjs`.
3. Run `npm run build` and `node scripts/p1-5-positioning-test.mjs && node scripts/intake-coach-test.mjs && node scripts/check-pages.mjs` — `/solutions`, `/experiences`, and Step 1 of the intake all update automatically.
