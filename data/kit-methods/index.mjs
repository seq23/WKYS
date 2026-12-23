// The kit methods: one file per method in this folder, listed here (scripts/kit-upgrades-test.mjs fails when a file in the
// folder is missing from this list, or its id is not its file name). Each method ships into every qualifying buyer's handoff kit as
// your-ai-system/skills/<id>/SKILL.md, with its rule line added to CLAUDE.md, AGENTS.md and GEMINI.md
// (server/kit-upgrades.mjs kitMethods). Adding a method later: one file here plus one line below. It changes no intake
// question, no Blueprint prompt and no recorded run. Fields: id, for ('business'|'personal'|'all'), title, rule (one
// markdown bullet), skill (markdown; {{answer_id:ask}} fills from the intake; <!--rivals--> marks a part that ships only
// where comparisons are allowed), optional when(answers).
import builderReviewer from './builder-reviewer.mjs';
import expertPanel from './expert-panel.mjs';
import legalFloor from './legal-floor-growth-copy.mjs';
import ads from './ads.mjs';
import rivalFacts from './rival-facts.mjs';
import nightShift from './night-shift.mjs';
import siteProof from './site-proof.mjs';
export const KIT_METHODS=Object.freeze([builderReviewer,expertPanel,legalFloor,rivalFacts,ads,nightShift,siteProof]);
