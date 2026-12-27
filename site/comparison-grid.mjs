// The one agency-vs-Blueprint grid (her yes, 27 Dec 2026: "do the grid in the places recommended 10, 10 , 6").
// The landing page, the home page and the marketing email all read these rows, so a row can never differ
// between them. Counsel's lines: compare what is handed over, never how a Blueprint is made; "typical" and
// "our aim" stay; no named agency on the grid or headline; never "same as" or "equivalent"; no savings
// promise; agency figures are sourced and dated. A grid cell changes only when the delivered Blueprint
// carries it and, for the agency column, when a published source does.
// No node: imports here or below: the welcome-series email renders these rows inside the Worker.
import { offerFacts } from '../assets/offer-facts.js';
import { flagOn } from './flags.mjs';

export const GRID_SLUG = 'agency-ai-assessment-vs-ai-blueprint';
export const GRID_HEADLINE = 'The agency hands you a report. We hand you the plan and the tools to build it.';
export const GRID_COLUMNS = Object.freeze(['Typical agency assessment', 'SPRY AI Blueprint']);
// The short names on each phone card; the column headers above keep the full ones.
export const GRID_SHORT = Object.freeze(['Agency', 'Blueprint']);
export const AGENCY_RANGE = '$10,000–$35,000';
export const READ_ON = '27 December 2026';
// Comparison buttons land on the buy section: on a phone it sits far below the top of /blueprint.
export const BUY_HREF = '/blueprint#buy';
export const GRID_SOURCE_NOTE = `Agency column: prices and contents published by firms that sell consultant-led, multi-week AI assessments, read ${READ_ON}. Individual firms vary.`;
// Markdown links, shown in the landing page's "Where the agency figures come from" (never on the grid itself).
export const AGENCY_SOURCES = [
  '[advisorlabs.com](https://www.advisorlabs.com/services/ai-readiness-assessment)',
  '[leanware.co](https://leanware.co/services/ai-readiness-assessment)',
  '[threeventures.com](https://threeventures.com/ai-readiness)',
  '[copilot-experts.com on assessments](https://copilot-experts.com/ai-readiness-assessment-consulting/)',
  '[copilot-experts.com on strategy cost](https://copilot-experts.com/ai-strategy-consulting-cost/)',
].join(', ');

const ROWS = [
  { id: 'opportunities', email: true, label: 'AI opportunities', agency: 'A ranked list of about 3 to 15', blueprint: 'Up to 15 planned in full, the rest ranked' },
  { id: 'first', email: true, label: 'What to set up first', agency: 'A roadmap, often with a readiness score', blueprint: 'Built into your steps' },
  { id: 'handed', label: 'What you’re handed', agency: 'A report and a presentation', blueprint: 'A plan, a workbook, slides and a tracker' },
  { id: 'build', email: true, label: 'How it gets built', agency: 'A separate project, quoted later', blueprint: 'Step-by-step setup for every planned workflow' },
  { id: 'prompts', email: true, label: 'Prompts and templates', agency: 'Rarely mentioned', blueprint: 'Written for your business, ready to copy' },
  { id: 'tools', label: 'Your AI tools', agency: 'Advice on what to buy or build', blueprint: 'Files that set up ChatGPT, Claude, Gemini and more' },
  { id: 'growth', label: 'Growing the business', agency: 'Rarely mentioned', blueprint: 'Ranked growth moves and a website kit' },
  // The Blueprint cell claims only what the kit does (server/team-message.mjs): one message, two questions, and
  // the buyer’s own AI suggests plan changes from the replies. We interview nobody and promise no reply.
  { id: 'team', flag: 'teamInterviewKit', label: 'Your team’s input', agency: 'Interviews on their schedule', blueprint: 'One message, two questions, ready to send to your team. Your AI turns replies into suggested plan changes' },
  { id: 'time', email: true, label: 'Your time', agency: 'Hours of meetings over 2 to 6 weeks', blueprint: 'Answer online, no meetings. Our aim: 72 hours' },
  { id: 'price', email: true, label: 'Price', agency: AGENCY_RANGE, blueprint: price => `${price}, once` },
];

// The Blueprint's price comes from the one price source (assets/offer-facts.js).
const PRICES = Object.freeze([{ id: 'assessment', display: offerFacts.assessment.display }]);
export const gridPrice = (offers = PRICES) => offers.find(o => o.id === 'assessment').display;

export const gridRows = (offers = PRICES) => ROWS.filter(r => !r.flag || flagOn(r.flag))
  .map(r => ({ ...r, blueprint: typeof r.blueprint === 'function' ? r.blueprint(gridPrice(offers)) : r.blueprint }));

export const emailRows = offers => gridRows(offers).filter(r => r.email);

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// A real table with column and row headers. On a phone the rows stack (assets/style.css .agency-grid), so the
// roles are written out: some screen readers drop table meaning once cells are displayed as blocks.
export const gridTable = () => `<table class="agency-grid" role="table" aria-label="${esc(`${GRID_COLUMNS[0]} compared with the ${GRID_COLUMNS[1]}`)}"><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" aria-label="What you compare"></th>${GRID_COLUMNS.map(c => `<th scope="col" role="columnheader">${esc(c)}</th>`).join('')}</tr></thead><tbody role="rowgroup">${gridRows().map(r => `<tr role="row" data-row="${r.id}"><th scope="row" role="rowheader">${esc(r.label)}</th><td role="cell" data-label="${GRID_SHORT[0]}">${esc(r.agency)}</td><td role="cell" data-label="${GRID_SHORT[1]}">${esc(r.blueprint)}</td></tr>`).join('')}</tbody></table>`;

export const gridButton = position => `<div class="grid-cta" data-blueprint-cta="${position}"><a class="button lime cta-primary" href="${BUY_HREF}">Start the ${esc(gridPrice())} Blueprint ↗</a></div>`;

export const gridSmallPrint = sourcesHref => `<p class="grid-source">${GRID_SOURCE_NOTE} <a href="${sourcesHref}">See the sources</a>.</p>`;

export const homeAgencyGrid = () => {
  const [first, second] = GRID_HEADLINE.split(/(?<=\.) /);
  return `<section class="section agency-compare" id="agency-compare" aria-labelledby="agency-compare-h"><p class="eyebrow">AGENCY ASSESSMENT OR AI BLUEPRINT</p><h2 id="agency-compare-h">${esc(first)} <em>${esc(second)}</em></h2>${gridTable()}${gridButton('grid-home')}<p class="grid-more"><a href="/${GRID_SLUG}">Holding an agency quote? See the full comparison</a></p>${gridSmallPrint(`/${GRID_SLUG}#sources`)}</section>`;
};
