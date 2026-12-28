// Page switches. A landing page with `flag: '<name>'` exists only while its switch is on: off, it is not
// built (Pages serves the 404), and it is absent from sitemap.xml, llms.txt, /resources and every
// related-pages list. One switch per group of pages; flip the value here, nowhere else.
// sprintPages: the second readiness-sprint page (/what-does-an-ai-readiness-sprint-include). Off until the coordinator switches it on after the paid
// TEST batch shows all 11 buyer types meet the checklist (wkys brain, lawyer line 10 Dec 2026).
// privacyBlock: the PD149 privacy block and the day-14 file-deletion sentences (site/trust-blocks.mjs). On since
// the 14-day file deletion shipped with it (WKYS PR #115); off, the pages state only the 7-day intake terms.
// directoryPublic: the AI workflow directory (/directory). Off = a preview: the pages are built but carry noindex
// and stay out of sitemap.xml and llms.txt. On since her yes, 18 Dec 2026: "yes i want to make it public and do all
// the things to give it hte best chance of getting inbounda nd going viral".
// teamInterviewKit: the "Your team's input" row of the agency-vs-Blueprint grid (site/comparison-grid.mjs), on
// the landing page and the home page. On since the team message kit landed (WKYS PR #375, 27 Dec 2026).
export const FLAGS = Object.freeze({
  sprintPages: false,
  teamInterviewKit: true,
  directoryPublic: true,
  privacyBlock: true,
});

// WKYS_FLAG_<NAME>=on|off overrides one switch for a single build (the switch test uses it); any other
// value, or an unknown switch name, stops the build rather than guessing.
export function flagOn(name) {
  if (!Object.hasOwn(FLAGS, name)) throw Error(`unknown page flag ${name}`);
  const override = globalThis.process?.env?.[`WKYS_FLAG_${name.replace(/[A-Z]/g, c => '_' + c).toUpperCase()}`];
  if (override === undefined || override === '') return FLAGS[name];
  if (override === 'on') return true;
  if (override === 'off') return false;
  throw Error(`WKYS_FLAG for ${name} must be on or off, got ${override}`);
}
