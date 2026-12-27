// The comparison pages against consulting engagements. The first, the agency-assessment landing page, is
// live (her yes, 27 Dec 2026). The second, what a readiness sprint includes, is still SWITCHED OFF: it
// carries flag 'sprintPages' (site/flags.mjs) and is not built, listed or linked until that switch is on.
// Counsel's lines, kept here so an edit cannot drift from them: compare what is delivered, never the
// process; never say how a Blueprint is made; never "same as" or "equivalent to" an assessment or sprint;
// say plainly what a consulting engagement has that the Blueprint does not; no named agency on the grid or
// headline; no guarantee or savings promise; "typical" and "our aim" stay; every outside price sourced and
// dated. The grid's rows live in site/comparison-grid.mjs.
import { SPRINT } from '../../server/blueprint-buyer-read.mjs';
import { GRID_SLUG, GRID_HEADLINE, AGENCY_SOURCES, AGENCY_RANGE, READ_ON, BUY_HREF } from '../comparison-grid.mjs';

const D = '2026-12-11';
const FLAG = 'sprintPages';

// The eight deliverables in an owner's words, in SPRINT's order (server/blueprint-buyer-read.mjs, the list
// every Blueprint is read against). A change to SPRINT fails the switch test until this list is updated.
export const EIGHT = [
  ['Current-state read', 'How your work, tools and data run today', 'Which of our workflows will you document, and from whose account of them?'],
  ['Ranked use cases', 'Which AI uses to do first, by impact and effort', 'How do you rank them, and do we see what you ruled out?'],
  ['Data and tool readiness', 'Whether your data and software can support each use', 'Is readiness judged per use case or for the business as a whole?'],
  ['Risk and an AI use policy', 'What could go wrong, and the written rules staff follow', 'Do we get a policy we can adopt as written?'],
  ['Owners and adoption', 'Who owns each step, the skills needed and how staff take it up', 'Is every step given a named owner on our side?'],
  ['30/60/90-day roadmap', 'What happens in the first three months, in order', 'Is the roadmap per workflow, with dates and owners?'],
  ['Business case per workflow', 'Estimated hours and cost each change could save, stated as estimates', 'Which numbers are measured and which are assumptions?'],
  ['Tool picks with setup', 'Which tools to use and how they are set up', 'Do we get setup steps, or only names of products?'],
];
if (EIGHT.length !== SPRINT.length) throw Error(`sprint pages list ${EIGHT.length} deliverables, SPRINT has ${SPRINT.length}`);

export default [
  {
    slug: GRID_SLUG, kind: 'question', nav: 'Agency AI assessment vs AI Blueprint', linkText: 'Agency AI assessment vs the SPRY AI Blueprint', published: '2026-12-27', updated: '2026-12-27',
    title: 'Agency AI Assessment vs AI Blueprint | We Keep You Spry',
    description: `Consultant-led AI assessments are published at ${AGENCY_RANGE}. See what each one hands you next to the $1,500 SPRY AI Blueprint: the plan and the build steps.`,
    eyebrow: 'AGENCY ASSESSMENT OR AI BLUEPRINT',
    h1: GRID_HEADLINE,
    answer: `Consultant-led AI assessments are published at ${AGENCY_RANGE} and typically end in a report. The SPRY AI Blueprint is {assessment}, once: up to 15 workflows planned in full, step-by-step setup, written prompts and files for the AI you use. Answer online, no meetings.`,
    blueprintLine: '{assessment} once. Your plan, the setup steps, prompts and the files that set up your AI.',
    buyHref: BUY_HREF, heroNote: 'Answer online. No call needed. Our aim: 72 hours.', crumb: 'Agency AI Assessment vs AI Blueprint',
    sections: [
      { grid: true, h2: 'What each one hands you' },
      { h2: 'Who each option suits', list: { items: [
        'The SPRY AI Blueprint suits you if you want the plan and the build files in your own hands: you describe your work online, then follow the steps yourself or forward them to the person on your team who will. It comes with slides for the people who need to say yes. Buying for a portfolio company? Choose it at checkout and the company is billed.',
        'An agency assessment suits you if you want consultants to interview your staff, run workshops and inspect your systems.',
      ] } },
      { h2: 'Holding an agency quote? Ask these four things', list: { items: [
        'At the end, do we get a report, or setup steps and prompts our people can follow?',
        'How many workflows are planned in full, and how many are only listed?',
        'Is building inside this price, or quoted later?',
        'How many hours of our team’s time does it take?',
      ] }, after: ['The SPRY AI Blueprint answers all four: step-by-step setup and prompts, up to 15 workflows planned in full, the steps to build each one included, and no meetings. It is {assessment}, and our aim is to deliver it within 72 hours of receiving your answers.'] },
      { id: 'sources', h2: 'Where the agency figures come from', p: [`Prices and contents published by firms that sell consultant-led, multi-week AI assessments, read ${READ_ON}: ${AGENCY_SOURCES}. Individual firms vary. See every published price in our [price guide](/ai-readiness-assessment-cost).`] },
    ],
    faq: [
      { q: 'What does a typical agency AI assessment include?', a: 'Published offers describe a few weeks of interviews and meetings, a ranked list of about 3 to 15 opportunities, a readiness score or gap analysis, a roadmap, and a report with a presentation. Building is usually a separate project, quoted later.' },
      { q: 'What do I get with the SPRY AI Blueprint?', a: 'For {assessment}, once: up to 15 workflows planned in full and the rest ranked, step-by-step setup for every planned workflow, prompts and templates written for your business, a plan, a workbook, slides and a tracker, and files that set up ChatGPT, Claude, Gemini and more. Business buyers also get ranked growth moves and a website kit.' },
      { q: 'How much of my time does it take?', a: 'You answer questions online, with no meetings. Our aim is to deliver your Blueprint within 72 hours of receiving your answers.' },
      { q: 'Does the Blueprint replace an agency?', a: 'If you want the plan and the build files to carry out yourself, that is what the Blueprint hands you. If you want consultants to interview staff, run workshops or inspect your systems, that is agency work.' },
      { q: 'Will you build it for me?', a: 'Yes, as a separate step. The Blueprint gives you the steps to build it yourself. If you want us to build it, eligible buyers receive the full {assessment} as a credit toward a separately approved {install} Transformation.' },
    ],
    related: ['ai-readiness-assessment-cost', 'what-is-an-ai-readiness-assessment', 'ai-assessment', 'diy-ai-roadmap-vs-hiring-an-ai-consultant'],
    formHeading: 'Ask which one fits.',
  },
  {
    slug: 'what-does-an-ai-readiness-sprint-include', kind: 'question', flag: FLAG, nav: 'What an AI readiness sprint includes', published: D, updated: D,
    title: 'What an AI Readiness Sprint Includes | We Keep You Spry',
    description: 'The eight deliverables an AI readiness sprint should leave you with, what each answers for an owner, and the question to ask a vendor about each one.',
    eyebrow: 'QUESTIONS',
    h1: 'What does an AI readiness sprint include?',
    heroAnswer: 'Eight written deliverables, plus weeks of live interviews and workshops with your team. Each deliverable, what it answers for an owner and the question to ask a vendor are directly below.',
    answer: `An AI readiness sprint is a multi-week engagement, published at ${AGENCY_RANGE}, that should leave you with eight things: a current-state read of your work, tools and data; ranked use cases; data and tool readiness for each; risks and an AI use policy; owners and an adoption plan; a 30/60/90-day roadmap; a business case per workflow, stated as estimates; and tool picks with their setup.`,
    sections: [
      { h2: 'The short answer', p: [`An AI readiness sprint is a multi-week engagement, published at ${AGENCY_RANGE}, that should leave you with eight things: a current-state read of your work, tools and data; ranked use cases; data and tool readiness for each; risks and an AI use policy; owners and an adoption plan; a 30/60/90-day roadmap; a business case per workflow, stated as estimates; and tool picks with their setup.`] },
      { h2: 'The eight deliverables', table: { head: ['Deliverable', 'What it answers for you', 'Ask the vendor'], rows: EIGHT } },
      { h2: 'What else a sprint usually includes', p: ['Live interviews with your staff and workshops with your leaders, usually over two to five weeks. That time with your people is much of what the price pays for. Installation is usually a separate project.'] },
      { h2: 'Where the SPRY AI Blueprint fits', p: [`The [SPRY AI Blueprint](/ai-assessment) covers the same eight deliverables in writing for {assessment}, which we aim to deliver within 72 hours of receiving your intake answers, and adds step-by-step install steps for each workflow. It has no live interviews or workshops. [See what each one hands you](/${GRID_SLUG}).`] },
    ],
    faq: [
      { q: 'What should an AI readiness sprint leave you with?', a: `An AI readiness sprint is a multi-week engagement, published at ${AGENCY_RANGE}, that should leave you with eight things: a current-state read of your work, tools and data; ranked use cases; data and tool readiness for each; risks and an AI use policy; owners and an adoption plan; a 30/60/90-day roadmap; a business case per workflow, stated as estimates; and tool picks with their setup.` },
      { q: 'How long does an AI readiness sprint take?', a: 'Published engagements run two to five weeks ([advisorlabs.com](https://www.advisorlabs.com/services/ai-readiness-assessment), [copilot-experts.com](https://copilot-experts.com/ai-strategy-consulting-cost/)).' },
      { q: 'How much does an AI readiness sprint cost?', a: `Published prices run ${AGENCY_RANGE}. The [price guide](/ai-readiness-assessment-cost) lists every source and the date it was read.` },
      { q: 'Does a sprint include building anything?', a: 'Usually not. Most end with a roadmap and a proposal for the build.' },
    ],
    related: [GRID_SLUG, 'ai-readiness-assessment-cost', 'what-is-an-ai-readiness-assessment'],
    formHeading: 'Ask about your sprint quote.',
  },
];
