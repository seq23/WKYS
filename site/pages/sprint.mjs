// The readiness-sprint comparison pages. SWITCHED OFF: both carry flag 'sprintPages' (site/flags.mjs) and
// are not built, listed or linked until the coordinator turns that one switch on after the paid TEST batch
// shows all 11 buyer types meet the checklist (wkys brain, 10 Dec 2026). Counsel's lines, kept here so an
// edit cannot drift from them: compare the plan delivered, never the process; never say how a Blueprint is
// made; "covers the same eight deliverables", never "same as" or "equivalent to" a sprint; say plainly that
// the Blueprint has no live interviews or workshops; no named agency; no guarantee or ROI promise; every
// sprint price sourced and dated (the same sources as /ai-readiness-assessment-cost).
import { SPRINT } from '../../server/blueprint-buyer-read.mjs';

const D = '2026-12-11';
const READ = '11 December 2026';
const FLAG = 'sprintPages';
const SPRINT_PRICE_SOURCES = `[copilot-experts.com](https://copilot-experts.com/ai-strategy-consulting-cost/) · [advisorlabs.com](https://www.advisorlabs.com/services/ai-readiness-assessment), read ${READ}`;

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
// What the Blueprint gives for a sprint deliverable whose name it does not use (frozen v7 design).
const BLUEPRINT_COL = {
  '30/60/90-day roadmap': 'Included as your setup, your first 30 days, then days 31 to 90',
  'Business case per workflow': 'Included as hours back and running costs, from your own figures',
  'Tool picks with setup': 'Included, with your AI system kit',
};
if (EIGHT.length !== SPRINT.length) throw Error(`sprint pages list ${EIGHT.length} deliverables, SPRINT has ${SPRINT.length}`);

export default [
  {
    slug: 'ai-readiness-sprint-vs-ai-blueprint', kind: 'question', flag: FLAG, nav: 'AI readiness sprint vs the SPRY AI Blueprint', published: D, updated: D,
    title: 'AI Readiness Sprint vs the SPRY AI Blueprint: What Each Delivers | We Keep You Spry',
    description: 'A readiness sprint runs $10,000–$50,000 over weeks of workshops. The $1,500 SPRY AI Blueprint covers the same eight deliverables in writing, plus DIY install steps.',
    eyebrow: 'QUESTIONS · COMPARISON',
    h1: 'AI readiness sprint vs the SPRY AI Blueprint',
    heroAnswer: 'A readiness sprint gives you weeks of live interviews and workshops with a consultant; the SPRY AI Blueprint gives you the written plan and the install steps to carry it out yourself. Price, what each delivers and how fast are directly below.',
    answer: 'A readiness sprint is a multi-week consulting engagement, published at $10,000–$50,000, built around live interviews and workshops with your team. The SPRY AI Blueprint is {assessment} one time, which we aim to deliver within 72 hours of receiving your intake answers, and covers the same eight deliverables in writing plus step-by-step install steps for each workflow; it has no live interviews or workshops.',
    sections: [
      { h2: 'Price, what you get and how fast', p: ['A readiness sprint is a multi-week consulting engagement, published at $10,000–$50,000, built around live interviews and workshops with your team. The SPRY AI Blueprint is {assessment} one time, which we aim to deliver within 72 hours of receiving your intake answers, and covers the same eight deliverables in writing plus step-by-step install steps for each workflow; it has no live interviews or workshops.'] },
      { h2: 'Side by side', p: ['This compares what you receive, not how either is produced.'], table: { head: ['What you get', 'Readiness sprint', 'SPRY AI Blueprint'], rows: [
        ...EIGHT.map(([name]) => [name, 'Usually included', BLUEPRINT_COL[name] || 'Included, in writing']),
        ['Step-by-step install and configuration for each workflow, to do yourself', 'Not usually; the build is a separate project', 'Included'],
        ['Your AI system kit: rules files for Claude, ChatGPT or Gemini and one skill per top workflow, set up in your web browser, a desktop AI app or a terminal', 'Not usually', 'Included'],
        ['A daily dashboard: a morning email and a private page with your numbers', 'Not usually', 'Included'],
        ['A website kit, marketing channels and Grow the business, for business buyers', 'Not usually', 'Included'],
        ['Live interviews and workshops with your team', 'Included', 'Not included: the Blueprint works from your written intake answers'],
        ['Price', `$10,000–$50,000 published (${SPRINT_PRICE_SOURCES})`, '{assessment} one time'],
        ['Time to delivery', '2–5 weeks published', 'We aim for 72 hours from your intake answers (a target, not a guarantee); then a setup of about one to two working days'],
      ] } },
      { h2: 'When a sprint is the better buy', p: ['Choose the sprint if you want a consultant in the room: live workshops to build agreement among leaders, interviews across several departments, or someone to facilitate decisions your team has not been able to make. The Blueprint does none of that. It suits a buyer who can describe the work in writing and wants a plan to carry out.'] },
      { h2: 'What each kind of buyer checks first', list: { items: [
        'Running it yourself: the Blueprint comes with your AI system kit for the AI you already pay for, so you can set it up without hiring anyone.',
        'Running several businesses: one Blueprint can plan across the ventures you run, with each kept separate.',
        'Leading a function: each step names its owner, and the Blueprint includes an approval request ready to send.',
        'Leading AI or IT: each tool fact cites its source and the date it was checked, and each workflow comes with the acceptance test that shows it works.',
        'Owning the business: the price, what you get and how fast are above; what a sprint has that the Blueprint does not is stated plainly in the table.',
      ] } },
    ],
    faq: [
      { q: 'How do an AI readiness sprint and the SPRY AI Blueprint compare on price and time?', a: 'A readiness sprint is a multi-week consulting engagement, published at $10,000–$50,000, built around live interviews and workshops with your team. The SPRY AI Blueprint is {assessment} one time, which we aim to deliver within 72 hours of receiving your intake answers, and covers the same eight deliverables in writing plus step-by-step install steps for each workflow; it has no live interviews or workshops.' },
      { q: 'Does the Blueprint replace a readiness sprint?', a: 'Not for everyone. It covers the same eight deliverables in writing and adds step-by-step install steps for each workflow, but it has no live interviews or workshops, and it does not inspect your systems.' },
      { q: 'Where do the sprint prices come from?', a: `From the sellers' and publishers' own published prices, read on ${READ}; the [AI readiness assessment price guide](/ai-readiness-assessment-cost) lists each source.` },
      { q: 'Does the Blueprint include installation?', a: 'No. It gives you the steps to install and configure each workflow yourself. A separately approved {install} Transformation is the option if you want it built for you.' },
      { q: 'Does the Blueprint guarantee savings?', a: 'No. Savings in the Blueprint are estimates with their assumptions shown.' },
    ],
    related: ['ai-readiness-assessment-cost', 'what-does-an-ai-readiness-sprint-include', 'ai-assessment', 'diy-ai-roadmap-vs-hiring-an-ai-consultant'],
    formHeading: 'Ask which one fits.',
  },
  {
    slug: 'what-does-an-ai-readiness-sprint-include', kind: 'question', flag: FLAG, nav: 'What an AI readiness sprint includes', published: D, updated: D,
    title: 'What Does an AI Readiness Sprint Include? The 8 Deliverables | We Keep You Spry',
    description: 'The eight deliverables an AI readiness sprint should leave you with, what each answers for an owner, and the question to ask a vendor about each one.',
    eyebrow: 'QUESTIONS',
    h1: 'What does an AI readiness sprint include?',
    heroAnswer: 'Eight written deliverables, plus weeks of live interviews and workshops with your team. Each deliverable, what it answers for an owner and the question to ask a vendor are directly below.',
    answer: 'An AI readiness sprint is a multi-week engagement, published at $10,000–$50,000, that should leave you with eight things: a current-state read of your work, tools and data; ranked use cases; data and tool readiness for each; risks and an AI use policy; owners and an adoption plan; a 30/60/90-day roadmap; a business case per workflow, stated as estimates; and tool picks with their setup.',
    sections: [
      { h2: 'The short answer', p: ['An AI readiness sprint is a multi-week engagement, published at $10,000–$50,000, that should leave you with eight things: a current-state read of your work, tools and data; ranked use cases; data and tool readiness for each; risks and an AI use policy; owners and an adoption plan; a 30/60/90-day roadmap; a business case per workflow, stated as estimates; and tool picks with their setup.'] },
      { h2: 'The eight deliverables', table: { head: ['Deliverable', 'What it answers for you', 'Ask the vendor'], rows: EIGHT } },
      { h2: 'What else a sprint usually includes', p: ['Live interviews with your staff and workshops with your leaders, usually over two to five weeks. That time with your people is much of what the price pays for. Installation is usually a separate project.'] },
      { h2: 'Where the SPRY AI Blueprint fits', p: ['The [SPRY AI Blueprint](/ai-assessment) covers the same eight deliverables in writing for {assessment}, which we aim to deliver within 72 hours of receiving your intake answers, and adds step-by-step install steps for each workflow. It has no live interviews or workshops. [See the two side by side](/ai-readiness-sprint-vs-ai-blueprint).'] },
    ],
    faq: [
      { q: 'What should an AI readiness sprint leave you with?', a: 'An AI readiness sprint is a multi-week engagement, published at $10,000–$50,000, that should leave you with eight things: a current-state read of your work, tools and data; ranked use cases; data and tool readiness for each; risks and an AI use policy; owners and an adoption plan; a 30/60/90-day roadmap; a business case per workflow, stated as estimates; and tool picks with their setup.' },
      { q: 'How long does an AI readiness sprint take?', a: 'Published engagements run two to five weeks ([advisorlabs.com](https://www.advisorlabs.com/services/ai-readiness-assessment), [copilot-experts.com](https://copilot-experts.com/ai-strategy-consulting-cost/)).' },
      { q: 'How much does an AI readiness sprint cost?', a: 'Published prices run $10,000–$50,000. The [price guide](/ai-readiness-assessment-cost) lists every source and the date it was read.' },
      { q: 'Does a sprint include building anything?', a: 'Usually not. Most end with a roadmap and a proposal for the build.' },
    ],
    related: ['ai-readiness-sprint-vs-ai-blueprint', 'ai-readiness-assessment-cost', 'what-is-an-ai-readiness-assessment'],
    formHeading: 'Ask about your sprint quote.',
  },
];
