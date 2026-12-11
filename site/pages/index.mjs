// Every landing page, in footer order. A page is live once it is listed here.
import niche from './niche.mjs';
import offer from './offer.mjs';
import question from './question.mjs';
import compare from './compare.mjs';
import blitz from './blitz.mjs';
import industries from './industries.mjs';
import locations from './locations.mjs';
import readiness from './readiness.mjs';
import sprint from './sprint.mjs';
import { flagOn } from '../flags.mjs';

// A page with a `flag` is live only while that switch is on (site/flags.mjs); off, it is left out here,
// so it is never built, never in sitemap.xml or llms.txt, and never linked.
const ALL = [...niche, ...offer, ...question, ...readiness, ...compare, ...sprint, ...blitz, ...industries, ...locations];
export const LANDING = ALL.filter(p => !p.flag || flagOn(p.flag));
// The opening visual sells the useful answer, not a price tag. Cost evidence is
// still shown in the actual guide body / pricing cards for informed comparison.
const heroOverviews = Object.freeze({
  'how-much-do-ai-tools-cost-per-month': 'AI tool costs depend on seats, usage, subscriptions and integration needs. Compare vendor-published subscription fees with deployment, maintenance and training costs before choosing a stack. The guide below lists the dated public examples and assumptions.',
  'how-much-does-ai-implementation-cost': 'Implementation cost depends on the workflow, integrations, approvals, software and handover needs—not just a model subscription. This guide separates planning costs, eligible bounded builds and customized implementation work, with the published prices in the details below.'
});
for (const page of LANDING) {
  if (heroOverviews[page.slug]) page.heroAnswer = heroOverviews[page.slug];
}

const seen = new Set();
for (const p of ALL) {
  if (seen.has(p.slug)) throw Error(`duplicate landing slug ${p.slug}`);
  seen.add(p.slug);
}
