import { readFileSync } from 'node:fs';
import {offerFacts} from '../assets/offer-facts.js';
// One source for the facts every page repeats: the name, the three offers and their prices,
// and each hand-written page's search metadata. Identity, sameAs and parentOrganization come
// from site/entity.json so nothing drifts across generators. build.mjs renders heads, the offers
// block, JSON-LD, llms.txt and the sitemap from this file, so a price can only change here.
export const ENTITY = JSON.parse(readFileSync(new URL('./entity.json', import.meta.url), 'utf8'));
export const SITE = {
  entityId: ENTITY['@id'],
  name: ENTITY.name,
  short: 'WKYS',
  alternateNames: ENTITY.alternateName,
  sameAs: ENTITY.sameAs,
  parentOrganization: ENTITY.parentOrganization,
  url: ENTITY.url.replace(/\/+$/, ''),
  email: 'hello@wekeepyouspry.com',
  ogImage: 'https://wekeepyouspry.com/assets/og.png?v=2',
  logo: ENTITY.logo,
  slogan: 'The world moves fast. We keep you Spry.',
};

// formValue is the <option> value the inquiry form sends. functions/api/inquiry.js and
// google-apps-script/Code.gs accept exactly these three strings, so they never change here;
// only the visible label does (scripts/form-values-test.mjs pins both sides).
export const OFFERS = [
  {
    id: 'assessment',
    name: offerFacts.assessment.name,
    display: offerFacts.assessment.display,
    price: offerFacts.assessment.price,
    from: false,
    page: '/ai-assessment',
    label: 'SPRY AI Blueprint · $1,500',
    formValue: 'Exploring options',
    tag: 'DO IT YOURSELF / AIM: 72 HOURS',
    note: 'Eligible Blueprint credit toward Transformation under the agreement.',
    summary: 'Your do-it-yourself roadmap: find out exactly which tools and workflows you need, what to buy/configure/build/hybridize, what to avoid and how to implement. Standalone planning deliverable you set up yourself in about one to two working days; no application is built.',
    includes: ['Two volumes, the Blueprint and the Workbook, with up to 15 workflows planned in full', 'A daily dashboard, your AI system kit and your first 30 days', 'Private delivery: we aim for within 72 hours of your answers', 'Eligible $1,500 credit toward a separately approved Transformation scope'],
    cta: 'Get the do-it-yourself Blueprint',
  },
  {
    id: 'install',
    name: offerFacts.install.name,
    display: offerFacts.install.display,
    price: offerFacts.install.price,
    from: false,
    page: '/30-day-ai-implementation',
    label: 'SPRY AI Transformation · $10,000',
    formValue: '$10K initial installation',
    tag: 'DONE FOR YOU / 30 DAYS',
    note: 'Bounded implementation only after written scope and eligibility approval.',
    summary: 'We build the agreed, working AI system for you, test it, train your team and hand over the keys. Designed for a 30-day delivery plan when scope, authorization and dependencies qualify; not every Blueprint qualifies.',
    includes: ['Configured tools and agreed working systems', 'Assistants and automations defined in the approved implementation scope', 'Manuals and recorded walkthroughs for your team', 'Ownership transfer of every account and file'],
    cta: 'Explore done-for-you implementation',
  },
  {
    id: 'engagement',
    name: offerFacts.engagement.name,
    display: offerFacts.engagement.display,
    price: offerFacts.engagement.price,
    from: true,
    page: '/90-day-ai-engagement',
    label: 'SPRY AI Partnership · from $25,000',
    formValue: '$30K / 90-day private engagement',
    tag: '90 DAYS',
    note: 'Custom-scoped work; $25,000 is a starting price, not an automatic quote.',
    summary: 'For broader, more complex or over-ceiling work. Scope, responsibilities, timetable and final price require individual assessment and written approval; no automatic custom price or commitment.',
    includes: ['Owner-reviewed statement of work and dependencies', 'Agreed implementation or integration milestones', 'Appropriate testing, training and documentation', 'A separately approved commercial agreement before work begins'],
    cta: 'Explore AI Partnership',
  },
];

export const offer = id => OFFERS.find(o => o.id === id);

// {assessment}, {install} and {engagement} in any page text become the offer's display price.
export const fillPrices = text => text.replace(/\{(assessment|install|engagement)\}/g, (_, id) => offer(id).display);

// Hand-written pages (root *.html). updated = the date its words last really changed.
import {tools as growthTools} from '../assets/growth-engine.js';
export const PAGES = [
  { file: 'about.html', path: '/about', title: 'About We Keep You Spry | Our Team and Approach', description: 'Meet the We Keep You Spry team and see how we help you plan AI work, test and document a separately scoped build, and take ownership at handover.', updated: '2026-12-11' },
  {file:"blueprint.html",path:"/blueprint",title:"Purchase Your SPRY AI Blueprint | We Keep You Spry",description:"Purchase your personalized $1,500 AI strategy blueprint directly, no call needed. We aim to deliver within 72 hours of your answers.",updated:"2026-12-08"},
  {file:"intake-questions.html",path:"/intake-questions",title:"SPRY AI Blueprint Intake Questions | We Keep You Spry",description:"Preview the written intake for the $1,500 SPRY AI Blueprint before you purchase: 5 steps, about 45 minutes, saved as you go. No call needed.",updated:"2026-12-06"},
  {file:'free-ai-tools.html',path:'/free-ai-tools',title:'SPRY AI Discovery Tools | We Keep You Spry',description:'Explore seven practical free AI diagnostics to identify time savings, design your AI team, map software and find personalized next steps without a credit card.',updated:'2026-11-30'},
  ...growthTools.filter(t=>t[0]!=='discover').map(([slug,title,description])=>({file:slug+'.html',path:'/'+slug,title:title+' | We Keep You Spry',description:description+' Free interactive planning tool; no credit card required.',updated:'2026-11-30'})),
  { file: 'index.html', path: '/', title: 'Done-for-You AI Systems & DIY AI Blueprints | We Keep You Spry', description: 'Start with a $1,500 AI Blueprint (aim: 72 hours after your answers), or pursue an eligible $10,000 30-day Transformation; Partnerships start at $25,000.', updated: '2026-12-08', home: true, clarity: true, offers: true },
  {file:'resources.html',path:'/resources',title:'Resources: AI Guides & Comparisons | We Keep You Spry',description:'Browse every We Keep You Spry article, implementation guide, customer profile, comparison and package page in one searchable resources library.',updated:'2026-12-01',clarity:false},
  {file:'for-department-heads.html',path:'/for-department-heads',title:'AI Plan and Slides for Department Heads | We Keep You Spry',description:'Asked to do something with AI at work? Get a written plan for your department, slides you can edit, and a request for IT. $1,500 once. No call needed.',updated:'2026-12-27',clarity:true},
  {file:'for-your-it-and-security-team.html',path:'/for-your-it-and-security-team',title:'For Your IT and Security Team | We Keep You Spry',description:'What the SPRY AI Blueprint intake asks, what never to enter, who processes it, deletion windows, setup modes and a sample IT request.',updated:'2026-12-12'},
  {file:'approach.html',path:'/approach',title:'Our Approach: Scope, Build, Train & Handover | We Keep You Spry',description:'See our four-step method from independent $1,500 Blueprint to a separately accepted done-for-you AI build, with testing, training and ownership handover.',updated:'2026-12-01'},
  {file:'experiences.html',path:'/experiences',title:'Who We Help: Operators & Teams | We Keep You Spry',description:'Explore practical AI use cases for owners, executives, departments, transformation leads, IT, venture operators, finance and customer teams.',updated:'2026-12-06'},
  {file:'industries.html',path:'/industries',title:'AI Automation by Industry Guides | We Keep You Spry',description:'Explore industry-specific AI workflow guides covering operations, existing-software boundaries, illustrative time math and the SPRY AI Blueprint.',updated:'2026-12-07'},
  {file:'scenarios.html',path:'/scenarios',title:'Illustrative Blueprint Scenarios | We Keep You Spry',description:'Explore illustrative, assumption-based SPRY AI Blueprint walkthrough scenarios across solo, owner, multi-venture, support, healthcare and personal scopes.',updated:'2026-12-26'},
  {file:'faq.html',path:'/faq',title:'FAQ: AI Blueprint & Implementation | We Keep You Spry',description:'Answers about the $1,500 Blueprint, eligible $10,000 AI Transformation, custom Partnership from $25,000, timelines, ownership, data and credits.',updated:'2026-12-01'},
  { file: 'solutions.html', path: '/solutions', title: 'Done-for-You or DIY AI by Scope | We Keep You Spry', description: 'Choose your scope: start with a $1,500 DIY Blueprint, or inquire about an eligible $10,000 Transformation or custom Partnership from $25,000.', updated: '2026-12-01', clarity: true },
  { file: 'discover.html', path: '/discover', title: 'Free AI Implementation Package Finder | We Keep You Spry', description: 'See whether a bounded Transformation or custom Partnership fits your project, or start with a standalone AI Blueprint if you need to define the work.', updated: '2026-12-01' },
  { file: 'terms.html', path: '/terms', title: 'Website Terms of Use | We Keep You Spry', description: 'Website terms of use for We Keep You Spry: AI advice limits, cybersecurity responsibilities and separate paid-service agreements.', updated: '2026-12-12' },
  { file: 'terms-2026-12-07-v2.html', path: '/terms-2026-12-07-v2', title: 'Website Terms of Use, version 2026-12-07-v2 (replaced) | We Keep You Spry', description: 'The replaced 2026-12-07-v2 version of the We Keep You Spry website terms of use, kept unchanged and readable for anyone who accepted it.', updated: '2026-12-12', noindex: true },
  { file: 'terms-2026-12-12-v3.html', path: '/terms-2026-12-12-v3', title: 'Website Terms of Use, version 2026-12-12-v3 (replaced) | We Keep You Spry', description: 'The replaced 2026-12-12-v3 version of the We Keep You Spry website terms of use, kept unchanged and readable for anyone who accepted it.', updated: '2026-12-12', noindex: true },
  { file: 'refund-policy.html', path: '/refund-policy', title: 'Refund & Cancellation Policy | We Keep You Spry', description: 'Refund, cancellation and free-revision terms for personalized AI Blueprints, corrections, complimentary testing, and separately agreed implementation services.', updated: '2026-12-22' },
  { file: 'refund-policy-2026-12-12-v8.html', path: '/refund-policy-2026-12-12-v8', title: 'Refund & Cancellation Policy, version 2026-12-12-v8 (replaced) | We Keep You Spry', description: 'The replaced 2026-12-12-v8 version of the We Keep You Spry refund and cancellation policy, kept unchanged for purchases accepted under it.', updated: '2026-12-22', noindex: true },
  { file: 'refund-policy-2026-12-12-v7.html', path: '/refund-policy-2026-12-12-v7', title: 'Refund & Cancellation Policy, version 2026-12-12-v7 (replaced) | We Keep You Spry', description: 'The replaced 2026-12-12-v7 version of the We Keep You Spry refund and cancellation policy, kept unchanged for purchases accepted under it.', updated: '2026-12-12', noindex: true },
  { file: 'refund-policy-2026-12-12-v6.html', path: '/refund-policy-2026-12-12-v6', title: 'Refund & Cancellation Policy, version 2026-12-12-v6 (replaced) | We Keep You Spry', description: 'The replaced 2026-12-12-v6 version of the We Keep You Spry refund and cancellation policy, kept unchanged for purchases accepted under it.', updated: '2026-12-12', noindex: true },
  { file: 'refund-policy-2026-12-07-v5.html', path: '/refund-policy-2026-12-07-v5', title: 'Refund & Cancellation Policy, version 2026-12-07-v5 (replaced) | We Keep You Spry', description: 'The replaced 2026-12-07-v5 version of the We Keep You Spry refund and cancellation policy, kept unchanged for purchases accepted under it.', updated: '2026-12-12', noindex: true },
  { file: 'refund-policy-2026-12-06-v4.html', path: '/refund-policy-2026-12-06-v4', title: 'Refund & Cancellation Policy, version 2026-12-06-v4 (replaced) | We Keep You Spry', description: 'The replaced 2026-12-06-v4 version of the We Keep You Spry refund and cancellation policy, kept unchanged.', updated: '2026-12-07', noindex: true },
  { file: 'refund-policy-2026-12-06-v3.html', path: '/refund-policy-2026-12-06-v3', title: 'Refund & Cancellation Policy, version 2026-12-06-v3 (replaced) | We Keep You Spry', description: 'The replaced 2026-12-06-v3 version of the We Keep You Spry refund and cancellation policy, kept unchanged.', updated: '2026-12-06', noindex: true },
  { file: 'refund-policy-2026-12-01-v2.html', path: '/refund-policy-2026-12-01-v2', title: 'Refund & Cancellation Policy, version 2026-12-01-v2 (replaced) | We Keep You Spry', description: 'The earlier published version of the We Keep You Spry refund and cancellation policy, kept unchanged.', updated: '2026-12-06', noindex: true },
  { file: 'privacy.html', path: '/privacy', title: 'Privacy Notice | We Keep You Spry', description: 'How We Keep You Spry handles inquiries and Blueprint orders, what we keep and for how long, which analytics the site uses, and how to ask for deletion.', updated: '2026-12-22' },
  { file: 'portal.html', path: '/portal', title: 'Illustrative Client Portal Demo | We Keep You Spry', description: 'An illustrative demo of the We Keep You Spry client portal: installed systems, guides and next steps. No login, client data or live features.', updated: '2026-11-28', noindex: true },
  { file: 'thanks.html', path: '/thanks', title: 'Thank You | We Keep You Spry', description: 'Your inquiry to We Keep You Spry has been received. We will reply by email about whether the Blueprint is the right first step for you.', updated: '2026-11-28', noindex: true },
  { file: '404.html', path: null, title: 'Page Not Found | We Keep You Spry', description: 'This page does not exist on the We Keep You Spry site. Go back to the home page to see the offers and send an inquiry.', updated: '2026-11-28', noindex: true },
];

// Order of the footer link columns. Her ruling 28 Nov 2026: no 'Who it is for' or 'Compare' columns
// ("we need to be more broad and not pigeon hole"); those pages stay live, in the sitemap and llms.txt.
export const FOOTER_GROUPS = [
  { name: 'Offers', kind: 'offer' },
  { name: 'Questions', kind: 'question' },
];
