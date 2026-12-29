// Comparison pages: who offers AI implementation help in one niche, described only from each
// firm's own website. Every fact carries its source; scripts/check-pages.mjs fails a fact whose
// source is not on that firm's own site, a competitor named in a title, H1, slug or description,
// "best" or "top" in them, and a page that does not say in its first 100 words that we wrote it.
// Firms are listed alphabetically; we do not rank them. Criteria come from the fan-out log
// (~/Work/tasks/wkys-fanout-log.md, 28 Nov 2026), not from our own selling points.
const D = '2026-11-28';
const US = 'https://wekeepyouspry.com';

const wkys = facts => ({ name: 'We Keep You Spry', us: true, kind: 'Install partner', url: US + '/', checked: D, facts });

export default [
  {
    slug: 'ai-implementation-partners-for-bail-bond-agencies', kind: 'comparison', nav: 'AI help for bail bond agencies', published: D, updated: D,
    title: 'AI Partners for Bail Bond Agencies | We Keep You Spry',
    description: 'Compare AI help for bail bond agencies, from phone agents to install partners, with each firm described from its own website and questions to ask.',
    eyebrow: 'COMPARE',
    h1: 'AI implementation partners for bail bond agencies',
    answer: 'A bail bond agency can get AI help in four forms: phone agents built for bail, AI platforms it sets up itself, custom software developers and install partners. This page is written by We Keep You Spry, one of the firms listed. Every firm, us included, is described only from its own website.',
    sections: [
      { h2: 'What should an agency check before choosing?', p: ['These questions come from what search engines and buyer guides raised when we asked about AI for bail agencies on 28 November 2026. Ask them of every firm below, including us.'], list: { type: 'ol', items: [
        'Does it sell a ready product, build something custom, or set up tools you choose? Each suits a different agency.',
        'Does it work with the bail software and the phone number you already use?',
        'How fast does an urgent or sensitive call reach a licensed agent?',
        'Where is defendant and indemnitor information stored, and is the account in your agency\'s name?',
        'Which of your state\'s rules does it write down for your counsel to review before anything goes live?',
      ] } },
      { h2: 'What kinds of help are there?', p: ['Four, and they are not substitutes for each other.'], table: { head: ['Kind', 'What you get', 'Suits'], rows: [
        ['Bail-specific phone agent', 'A ready product that answers and qualifies calls', 'Agencies whose main gap is missed or after-hours calls'],
        ['AI agent platform', 'A tool you configure with your own answers and rules', 'Agencies with staff time to set it up and keep it current'],
        ['Custom software developer', 'Software built to your specification', 'Agencies with a workflow no product covers'],
        ['Install partner', 'Existing tools set up, connected and handed to your staff', 'Agencies with several tools to connect and nobody to do it'],
      ] } },
      { firms: true },
      { h2: 'Which kind fits which agency?', p: ['If missed calls are the whole problem, a phone product may be all you need, and you can test it on your own line before committing. If you want your own answers on your website and phone and have someone to maintain them, a platform fits. If nothing on the market does what you need, a developer builds it, at a developer\'s price and timeline. If you need answering, reminders, paperwork and follow-up connected to the bail software you already run, and your office trained to run it, that is install work. [AI for bail bond agencies](/ai-for-bail-bond-agencies) lists those workflows and the state rules that shape them.'] },
      { h2: 'What this page does not do', p: ['It does not rank anyone. Firms are listed alphabetically, we have not tested their products, and nothing here is a claim about their quality, price or results beyond what each says on its own site. Search results for bail AI also include bail management software; those products hold bonds and records and are not compared here. If a description is out of date, email hello@wekeepyouspry.com and we will correct it.'] },
    ],
    firmsHeading: 'Who offers it, in their own words',
    firmsIntro: 'Listed alphabetically. Each description comes from the company\'s own website, read on 28 November 2026, and links to the page it came from.',
    firms: [
      { name: 'BondCall.AI', kind: 'Bail-specific AI phone agent', url: 'https://www.bondcall.ai/', checked: D, facts: [
        { text: 'Says it answers an agency\'s inbound calls, qualifies new bonds, routes hot leads to the agency\'s team and sends a call summary, day and night.', source: 'https://www.bondcall.ai/' },
        { text: 'Says it works behind the agency\'s current phone number.', source: 'https://www.bondcall.ai/' },
      ] },
      { name: 'Chetu', kind: 'Custom software developer', url: 'https://www.chetu.com/', checked: D, facts: [
        { text: 'Publishes a case study of a voice AI agent it built for a bail bond company, with modules for client onboarding, lead management and communication.', source: 'https://www.chetu.com/white-paper/voice-ai-agent-for-bail-bond-hyperautomation-solution.php' },
        { text: 'Says callers to that agent can be transferred to a live bail agent when needed.', source: 'https://www.chetu.com/white-paper/voice-ai-agent-for-bail-bond-hyperautomation-solution.php' },
      ] },
      { name: 'DocsBot', kind: 'AI agent platform', url: 'https://docsbot.ai/', checked: D, facts: [
        { text: 'Says agencies can build AI agents trained on their own FAQs, intake steps, office policies, court appearance guidance, payment explanations and escalation rules.', source: 'https://docsbot.ai/industry/bail-bonds' },
        { text: 'Says sensitive, legal, financial or high-impact questions are escalated to people.', source: 'https://docsbot.ai/industry/bail-bonds' },
      ] },
      wkys([
        { text: 'Says it sets up AI tools in accounts the agency owns, connected to the software it already uses, then trains staff and hands everything over in a 30-day install at {install}.', source: US + '/30-day-ai-implementation' },
        { text: 'Says it is not bail software: it sets up answering, reminders, paperwork and follow-up around the bail software the agency chooses.', source: US + '/ai-for-bail-bond-agencies' },
        { text: 'Publishes its prices; the Blueprint is {assessment}, eligible for credit toward Transformation under the agreement.', source: US + '/pricing' },
      ]),
    ],
    faq: [
      { q: 'Is there AI software made for bail agencies?', a: 'Yes. Some products are built for bail calls and intake, and two of the firms above describe theirs. Whether one fits depends mostly on whether it works with your bail software and the number you already advertise.' },
      { q: 'Should a small agency hire anyone at all?', a: 'Not necessarily. A one-office agency whose only gap is night calls may do well with a phone product it sets up itself. Help is worth paying for when several tools need connecting and nobody in the office has the time.' },
      { q: 'Why is We Keep You Spry on a page it wrote?', a: 'Because we offer this service, and leaving ourselves off would hide that. We are listed alphabetically, described from our own site like everyone else, and labelled as the authors.' },
    ],
    related: ['ai-for-bail-bond-agencies', 'should-a-small-business-use-an-ai-receptionist', 'is-it-safe-to-put-client-data-into-ai-tools'],
    formHeading: 'Tell us about your agency.',
  },
  {
    slug: 'ai-implementation-partners-for-property-management', kind: 'comparison', nav: 'AI help for property management', published: D, updated: D,
    title: 'AI Partners for Property Management | We Keep You Spry',
    description: 'Compare AI help for property managers, from built-in software tools to install firms, each described from its own site with key questions to ask.',
    eyebrow: 'COMPARE',
    h1: 'AI implementation partners for property management companies',
    answer: 'A property management company can get AI from its property software, from AI products for leasing and residents, or from firms that build or install AI for it. This page is written by We Keep You Spry, one of the firms listed. Every company, us included, is described only from its own website.',
    sections: [
      { h2: 'What should a property manager check before choosing?', p: ['These questions come from what search engines and buyer guides raised when we asked about AI for property management on 28 November 2026. Ask them of every company below, including us.'], list: { type: 'ol', items: [
        'Does it work inside the property management software you already run, or beside it?',
        'Does it build and hand over working systems, or advise only?',
        'How is resident and applicant data handled, and is the account in your company\'s name?',
        'Do screening, pricing and advertising decisions stay with your staff?',
        'What training does your team get, and who keeps it running afterwards?',
      ] } },
      { h2: 'What kinds of help are there?', p: ['Most firms already pay for the first kind.'], table: { head: ['Kind', 'What you get', 'Suits'], rows: [
        ['Property software with AI built in', 'AI features inside the system you already use', 'Firms whose software already covers the workflow'],
        ['AI leasing and resident products', 'A separate product for calls, messages and leasing', 'Firms with high call and message volume'],
        ['AI consulting and engineering firms', 'Strategy, custom builds or both', 'Larger firms with work no product covers'],
        ['Install partner', 'The tools you have set up, connected and handed to your staff', 'Firms that own the tools but have not set them up'],
      ] } },
      { firms: true },
      { h2: 'Which kind fits which firm?', p: ['Start with what your property software already includes; it may be most of what you need, switched off. Add a leasing or resident product when call and message volume outgrows your team. Bring in a consulting or engineering firm when the work crosses several systems and needs something built. An install partner fits the firm that already pays for the tools and needs them set up, connected and taught. [AI for property management](/ai-for-property-management) covers which workflows to start with and where fair housing rules apply.'] },
      { h2: 'What this page does not do', p: ['It does not rank anyone. Companies are listed alphabetically, we have not tested their products, and nothing here is a claim about their quality, price or results beyond what each says on its own site. The list is not complete: many more property software vendors and AI products exist. If a description is out of date, email hello@wekeepyouspry.com and we will correct it.'] },
    ],
    firmsHeading: 'Who offers it, in their own words',
    firmsIntro: 'Listed alphabetically. Each description comes from the company\'s own website, read on 28 November 2026, and links to the page it came from.',
    firms: [
      { name: 'AppFolio', kind: 'Property management software', url: 'https://www.appfolio.com/', checked: D, facts: [
        { text: 'Sells property management software and describes AppFolio Realm-X as embedded generative AI for property management.', source: 'https://www.appfolio.com/property-management-ai' },
      ] },
      { name: 'EliseAI', kind: 'AI platform for housing', url: 'https://www.eliseai.com/', checked: D, facts: [
        { text: 'Describes itself as an AI platform for property management and healthcare that automates communications.', source: 'https://www.eliseai.com/' },
      ] },
      { name: 'Nurture Boss', kind: 'AI products for multifamily', url: 'https://www.nurtureboss.io/', checked: D, facts: [
        { text: 'Describes its products as AI for multifamily, including a virtual leasing assistant, AI voice, rent reminders and emergency maintenance escalation.', source: 'https://www.nurtureboss.io/' },
      ] },
      { name: 'Phos AI Labs', kind: 'AI consulting firm', url: 'https://phosailabs.com/', checked: D, facts: [
        { text: 'Describes its work as AI strategy, implementation and team adoption for companies doing $5M+ in revenue.', source: 'https://phosailabs.com/' },
        { text: 'Publishes its own guide to AI implementation firms for property management companies.', source: 'https://phosailabs.com/blog/best-ai-implementation-firms-property-management-companies' },
      ] },
      { name: 'RTS Labs', kind: 'Applied AI consulting firm', url: 'https://rtslabs.com/', checked: D, facts: [
        { text: 'Describes itself as a boutique applied AI consulting firm that builds and operates AI agents, data platforms and generative AI.', source: 'https://rtslabs.com/' },
        { text: 'Lists real estate and construction among the industries it serves.', source: 'https://rtslabs.com/' },
      ] },
      wkys([
        { text: 'Describes assessing existing property-management tools and their integration limits before proposing a separately scoped installation.', source: US + '/ai-for-property-management' },
        { text: 'Says screening, approvals and pricing stay with the firm\'s staff in anything it builds.', source: US + '/ai-for-property-management' },
        { text: 'Publishes its prices: the 30-day install is {install}, and the Blueprint is {assessment}, eligible for credit toward Transformation under the agreement.', source: US + '/pricing' },
      ]),
    ],
    faq: [
      { q: 'Do we need outside help if our software already has AI?', a: 'Sometimes not. If the AI features cover your workflow and someone on staff has time to set them up and train the team, start there. Outside help earns its fee when several tools need connecting or nobody has the hours.' },
      { q: 'Are AI leasing assistants safe for fair housing?', a: 'That depends on how each is set up and what it decides. Keep screening, pricing and advertising choices with your staff, and have your counsel review any resident-facing step before it goes live. We do not give legal advice.' },
      { q: 'How were these companies chosen?', a: 'They came up in what search engines returned for property management AI questions on 28 November 2026, and each publishes a page about this work. The list is not complete and is not a ranking.' },
    ],
    related: ['ai-for-property-management', 'who-owns-the-ai-systems-after-a-consultant-leaves', 'should-a-small-business-use-an-ai-receptionist'],
    formHeading: 'Tell us about your portfolio.',
  },
  {
    slug: 'ai-implementation-partners-for-holding-companies', kind: 'comparison', nav: 'AI help for holding companies', published: D, updated: D,
    title: 'AI Partners for Holding Companies | We Keep You Spry',
    description: 'Compare firms helping holding companies, search funds and PE owners adopt AI, each described from its own website plus key questions to ask.',
    eyebrow: 'COMPARE',
    h1: 'AI implementation partners for holding companies and search funds',
    answer: 'Holding companies, search funds and private equity owners can get AI into the companies they own through consultancies, engineering firms, a university programme or an install partner. This page is written by We Keep You Spry, one of the firms listed. Every firm, us included, is described only from its own website.',
    sections: [
      { h2: 'What should an owner check before choosing?', p: ['These questions come from what search engines, buyer guides and searcher forums raised when we asked about AI for holding companies and search funds on 28 November 2026. Ask them of every firm below, including us.'], list: { type: 'ol', items: [
        'Can the same work be repeated in each company you buy, or does every company start from zero?',
        'Who owns what is built, so it can be reused in future acquisitions?',
        'Does the firm work at the holding-company level, inside each company, or both?',
        'Can it show work in companies of your size? Ask for references and call them.',
        'Would a hire do this better? Some owners appoint an AI lead or operating partner instead ([AI consultant vs hiring in-house](/ai-consultant-vs-hiring-in-house)).',
      ] } },
      { h2: 'What kinds of help are there?', p: ['They differ mainly in size and in what is left behind.'], table: { head: ['Kind', 'What you get', 'Suits'], rows: [
        ['Private equity consultancy', 'Finance, data and AI work tied to the value creation plan', 'Funds with a large portfolio and budget'],
        ['AI engineering firm', 'Custom builds, data platforms and agents', 'Companies with work no product covers'],
        ['University programme', 'Advice, builds and student talent', 'Owners who also want to hire AI-ready staff'],
        ['Install partner', 'Existing tools set up, connected and handed to each team', 'Small holdcos and searchers repeating one playbook'],
      ] } },
      { firms: true },
      { h2: 'Which kind fits which owner?', p: ['A fund with many portfolio companies and a value creation team can use a consultancy or engineering firm across the portfolio. A searcher who has just closed on one company needs something smaller: the departing owner\'s knowledge written down, the month-end close sped up and the phones answered, in the company\'s own accounts. A holding company buying several small businesses wants the same install repeated from a written playbook. [AI for holding companies](/ai-for-holding-companies) and [AI for search funds](/ai-for-search-funds) cover those workflows.'] },
      { h2: 'What this page does not do', p: ['It does not rank anyone. Firms are listed alphabetically, we have not worked with any of them, and nothing here is a claim about their quality, price or results beyond what each says on its own site. The list is not complete. If a description is out of date, email hello@wekeepyouspry.com and we will correct it.'] },
    ],
    firmsHeading: 'Who offers it, in their own words',
    firmsIntro: 'Listed alphabetically. Each description comes from the firm\'s own website, read on 28 November 2026, and links to the page it came from.',
    firms: [
      { name: 'Accordion', kind: 'Private equity consultancy', url: 'https://www.accordion.com/', checked: D, facts: [
        { text: 'Describes itself as the value creation partner for private equity, working with the office of the CFO across finance, data, technology and AI.', source: 'https://www.accordion.com/' },
      ] },
      { name: 'Northeastern University', kind: 'University AI programme', url: 'https://ai.northeastern.edu/', checked: D, facts: [
        { text: 'Says it helps portfolio companies plan the AI transformation, hire AI-ready talent and put AI to work, with one partner an owner can bring to every company it owns.', source: 'https://ai.northeastern.edu/ai-portfolio-partner' },
        { text: 'Says its AI Solutions Hub builds working solutions and leaves the capability behind.', source: 'https://ai.northeastern.edu/ai-portfolio-partner' },
      ] },
      { name: 'RTS Labs', kind: 'Applied AI consulting firm', url: 'https://rtslabs.com/', checked: D, facts: [
        { text: 'Says it builds AI inside private equity portfolio companies, including KPI reporting, month-end close, diligence and operations.', source: 'https://rtslabs.com/ai-consulting-for-private-equity' },
        { text: 'Describes its approach as one company and one workflow, then the next.', source: 'https://rtslabs.com/ai-consulting-for-private-equity' },
      ] },
      { name: 'STX Next', kind: 'AI and software engineering firm', url: 'https://www.stxnext.com/', checked: D, facts: [
        { text: 'Says it helps private equity and venture funds and their portfolio companies assess, build and scale AI and automation.', source: 'https://www.stxnext.com/industries/private-equity' },
        { text: 'Lists AI maturity assessments and implementation roadmaps among its services, and offers one accountable technical partner across a portfolio.', source: 'https://www.stxnext.com/industries/private-equity' },
      ] },
      wkys([
        { text: 'Describes a bounded initial Blueprint with separate scopes, access and terms for each later portfolio-company installation.', source: US + '/ai-for-holding-companies' },
        { text: 'Says it installs in accounts each company owns, then trains the team and hands it over.', source: US + '/ai-for-search-funds' },
        { text: 'Publishes its prices: the 30-day install is {install}, and the 90-day engagement for larger work is {engagement}.', source: US + '/pricing' },
      ]),
    ],
    faq: [
      { q: 'Should a holding company hire an AI operating partner instead?', a: 'It can, once there are enough companies to keep one person busy. Before that, a firm doing the first installs and writing the playbook is usually cheaper, and the playbook is what a later hire would start from.' },
      { q: 'Can one firm work across every company we own?', a: 'Several of the firms above say they work across a portfolio. Ask each how the second company differs from the first: whether it reuses what was built or starts again, and who owns the result.' },
      { q: 'How were these firms chosen?', a: 'They appeared in what search engines and searcher forums returned for holding-company and search-fund AI questions on 28 November 2026, and each publishes a page about this work. The list is not complete and is not a ranking.' },
    ],
    related: ['ai-for-holding-companies', 'ai-for-search-funds', 'ai-for-independent-sponsors'],
    formHeading: 'Start with the portfolio Assessment.',
  },
  {
    slug: 'ai-implementation-partners-for-home-service-companies', kind: 'comparison', nav: 'AI help for home service companies', published: '2026-12-29', updated: '2026-12-29',
    title: 'AI Partners for Home Service Companies | We Keep You Spry',
    description: 'Compare AI options for HVAC, plumbing and home service contractors—from field software to phone agents and install partners—sourced from each firm’s site.',
    eyebrow: 'COMPARE',
    h1: 'AI implementation partners for HVAC and home service companies',
    answer: 'An HVAC, plumbing, electrical or residential service company can adopt AI in four ways: features built into its field-service software, a trade-specific AI phone receptionist, a hybrid AI-and-human answering service, or an install partner. This page is written by We Keep You Spry, one of the firms listed. Every company, us included, is described only from its own website.',
    blueprintLine: 'Compare {assessment}, once, to a multi-month software or agency bill: the Blueprint maps your call, dispatch and estimate workflows in your own numbers before you sign a contract.',
    sections: [
      { h2: 'What should a home service owner check before choosing?', p: ['Ask these five questions of every vendor or partner below, including us, before connecting anything to your main phone line or dispatch board.'], list: { type: 'ol', items: [
        'Does it write jobs directly into your field software (such as ServiceTitan, Housecall Pro or Jobber), or only send call summaries?',
        'How does it handle gas leaks, carbon monoxide alarms, active flooding or no-heat emergencies without delaying the caller?',
        'What is the published monthly base fee, per-call or per-minute overage, and contract lock-in?',
        'Who owns the phone numbers, transcripts, follow-up templates and accounts if you cancel?',
        'Have you already turned on the reminder and missed-call features included in the field software you pay for today?',
      ] } },
      { h2: 'What kinds of help are there?', p: ['Most contractors evaluate four distinct models.'], table: { head: ['Kind', 'What you get', 'Suits'], rows: [
        ['Field-service software with built-in AI', 'Native call, dispatch and marketing automation inside your existing platform', 'Shops already running an eligible tier of that field software'],
        ['Trade-specific AI phone agent', 'Automated call answering and direct job booking trained on trade calls', 'Contractors losing after-hours or peak-season calls'],
        ['Hybrid AI + live human receptionists', 'AI intake backed by live North America-based agents for complex callers', 'Owners who want human fallback without hiring night staff'],
        ['Planning Blueprint or install partner', 'Your whole call, quote and follow-up stack planned or wired up in your own accounts', 'Owners weighing several tools or running multiple locations'],
      ] } },
      { firms: true },
      { h2: 'Which kind fits which contractor?', p: ['If your field-service platform already includes missed-call text-back and unsold-estimate reminders, switch those on first. Add a dedicated phone product when overflow and night calls still go unanswered. Choose a planning Blueprint or install partner when you want call handling, estimate revival, membership renewals and morning owner reporting connected cleanly inside accounts you own. Run the [Industry AI Opportunity Audit](/industry-ai-opportunity-audit) for a quick starting point, or read [AI for home service companies](/ai-for-home-service-companies) and [using AI with ServiceTitan or Housecall Pro](/how-to-use-ai-with-servicetitan-or-housecall-pro) for those workflows in detail.'] },
      { h2: 'What this page does not do', p: ['It does not rank anyone. Companies are listed alphabetically, we have not tested third-party products on live customer lines, and nothing here claims quality or results beyond what each firm states on its own site. If a description is out of date, email hello@wekeepyouspry.com and we will update it.'] },
    ],
    firmsHeading: 'Who offers it, in their own words',
    firmsIntro: 'Listed alphabetically. Each description comes from the company\'s own website, read in December 2026, and links to the page it came from.',
    firms: [
      { name: 'Housecall Pro', kind: 'Field-service management software', url: 'https://www.housecallpro.com/', checked: '2026-12-29', facts: [
        { text: 'Publishes field-service management plans for home service pros, listing Basic at $59 a month and Essentials at $149 a month on annual billing.', source: 'https://www.housecallpro.com/pricing/' },
      ] },
      { name: 'Sameday', kind: 'AI receptionist for home services', url: 'https://www.sameday.ai/', checked: '2026-12-29', facts: [
        { text: 'Describes itself as an AI front office and phone answering system built for home service contractors that books jobs into field-service software.', source: 'https://www.sameday.ai/' },
        { text: 'Lists an entry plan price starting at $449 a month on its pricing page.', source: 'https://www.sameday.ai/pricing' },
      ] },
      { name: 'ServiceTitan', kind: 'Field-service operating system', url: 'https://www.servicetitan.com/', checked: '2026-12-29', facts: [
        { text: 'Describes Titan Intelligence as AI built natively into ServiceTitan for home and commercial contractors across call centers, dispatch and operations.', source: 'https://www.servicetitan.com/features/titan-intelligence' },
      ] },
      { name: 'Smith.ai', kind: 'AI receptionists and live human agents', url: 'https://smith.ai/', checked: '2026-12-29', facts: [
        { text: 'Describes combining AI receptionists and live North America-based agents for call answering, lead intake and appointment booking.', source: 'https://smith.ai/' },
        { text: 'Publishes monthly plans starting at $300 a month on its pricing page.', source: 'https://smith.ai/pricing' },
      ] },
      { ...wkys([
        { text: 'Delivers a standalone {assessment} SPRY AI Blueprint with ranked workflow plans, a money check and DIY setup instructions—no sales call required.', source: US + '/blueprint' },
        { text: 'Sets up agreed tools in accounts the contractor owns, trains staff and hands over the keys under an eligible {install} 30-day Transformation.', source: US + '/ai-for-home-service-companies' },
        { text: 'Publishes all package prices and credit rules openly on its pricing page.', source: US + '/pricing' },
      ]), checked: '2026-12-29' },
    ],
    faq: [
      { q: 'Should a contractor buy an AI receptionist before checking its current software?', a: 'Check what your field-service software and phone system already include first, count how many calls actually went unanswered last month, and compare that missed-job math against a new monthly bill.' },
      { q: 'How should emergency gas, CO or flooding calls be handled?', a: 'Emergency callers should never wait on an automated assistant or text reply: state immediate 911 / gas-utility instructions and route urgent calls straight to a live emergency line.' },
      { q: 'Why does We Keep You Spry list itself here?', a: 'Because we sell planning Blueprints and bounded installations to home-service owners. We list firms alphabetically, cite each company’s own site, and state up front that we wrote the page.' },
    ],
    related: ['ai-for-home-service-companies', 'how-to-use-ai-with-servicetitan-or-housecall-pro', 'should-a-small-business-use-an-ai-receptionist'],
    formHeading: 'Tell us about your home-service shop or roll-up.',
  },
  {
    slug: 'ai-implementation-partners-for-insurance-agencies', kind: 'comparison', nav: 'AI help for insurance agencies', published: '2026-12-29', updated: '2026-12-29',
    title: 'AI Partners for Insurance Agencies | We Keep You Spry',
    description: 'Compare AI options for independent P&C and benefits insurance agencies—from AMS tools to intake platforms and install partners—sourced from each site.',
    eyebrow: 'COMPARE',
    h1: 'AI implementation partners for independent insurance agencies',
    answer: 'An independent insurance agency can put AI to work through its agency management system, through digital intake and insurance-agent software, or through a planning and install partner. This page is written by We Keep You Spry, one of the firms listed. Every company, us included, is described only from its own website.',
    blueprintLine: 'The {assessment} Blueprint maps your renewal prep, submission intake and policy-check workflows around your AMS—with written governance lines ready for principal and counsel review.',
    sections: [
      { h2: 'What should an agency principal check before choosing?', p: ['Ask these five questions of every vendor or partner below, including us, before connecting client policy files.'], list: { type: 'ol', items: [
        'Does it work alongside the Agency Management System (AMS) and comparative rater your producers already use?',
        'How does it protect policyholder data under state insurance privacy and GLBA safeguard rules?',
        'Do coverage comparisons, carrier recommendations and binding decisions stay 100% with licensed producers and account managers?',
        'Are accounts, templates and renewal checklists owned by the agency so retiring staff know-how stays in house?',
        'Is pricing published up front or tied to multi-year seat commitments?',
      ] } },
      { h2: 'What kinds of help are there?', p: ['Independent agencies typically weigh four categories.'], table: { head: ['Kind', 'What you get', 'Suits'], rows: [
        ['Agency Management System (AMS) with native AI', 'Embedded document ingestion and workflow tools inside your core record system', 'Agencies already standardized on Applied Epic or EZLynx'],
        ['Digital intake & policy-pull tools', 'Client-authorized policy data collection and application pre-fill', 'Personal and commercial lines teams buried in rekeying submissions'],
        ['Insurance-specific voice & service agents', 'Automated FNOL, billing/COI routing and routine service triage', 'Higher-volume agencies and carriers automating call queues'],
        ['Planning Blueprint or install partner', 'Written AI policy, renewal/submission workflows and team workspace set up in your accounts', 'Principals and roll-ups connecting existing tools without E&O guesswork'],
      ] } },
      { firms: true },
      { h2: 'Which kind fits which agency?', p: ['Check the AI and automation features inside your current AMS first. Add an intake or data-pull tool when account managers spend hours chasing dec pages and retyping ACORD fields. Use a planning Blueprint or install partner when your agency lacks a written AI policy, wants renewal prep and inbox triage organized in company-owned accounts, or is standardizing procedures across acquired agencies. Try the [Industry AI Opportunity Audit](/industry-ai-opportunity-audit) first, or see [AI for insurance agencies](/ai-for-insurance-agencies) and [setting up ChatGPT or Claude for an insurance agency](/how-to-set-up-chatgpt-or-claude-for-an-insurance-agency).'] },
      { h2: 'What this page does not do', p: ['It does not rank anyone or provide E&O or regulatory advice. Firms are listed alphabetically, described strictly from their own websites, and should be vetted directly with your counsel and E&O carrier. Email hello@wekeepyouspry.com if any cited page changes.'] },
    ],
    firmsHeading: 'Who offers it, in their own words',
    firmsIntro: 'Listed alphabetically. Each description comes from the company\'s own website, read in December 2026, and links to the page it came from.',
    firms: [
      { name: 'Applied Systems', kind: 'Agency management software', url: 'https://www.appliedsystems.com/', checked: '2026-12-29', facts: [
        { text: 'Provides cloud-based insurance management software, rating and digital agency tools for independent agencies and brokerages.', source: 'https://www.appliedsystems.com/' },
      ] },
      { name: 'Canopy Connect', kind: 'Insurance data intake platform', url: 'https://www.usecanopy.com/', checked: '2026-12-29', facts: [
        { text: 'Publishes plans for collecting verified insurance policy data from prospects and clients, listing Scratch at $100 a month and Elevate at $250 a month on annual billing.', source: 'https://www.usecanopy.com/pricing' },
      ] },
      { name: 'EZLynx', kind: 'Comparative rater and agency management system', url: 'https://www.ezlynx.com/', checked: '2026-12-29', facts: [
        { text: 'Describes an all-in-one agency management system connecting comparative rating, selling, servicing and renewals with built-in automation.', source: 'https://www.ezlynx.com/' },
      ] },
      { ...wkys([
        { text: 'Delivers a standalone {assessment} SPRY AI Blueprint covering renewal prep, submission intake, governance rules and DIY workspace setup.', source: US + '/blueprint' },
        { text: 'Keeps coverage advice, underwriting judgment and binding decisions strictly with licensed agency staff.', source: US + '/ai-for-insurance-agencies' },
        { text: 'Publishes fixed pricing: {assessment} Blueprint, eligible {install} 30-day Transformation, and custom Partnership {engagement}.', source: US + '/pricing' },
      ]), checked: '2026-12-29' },
    ],
    faq: [
      { q: 'Do most independent insurance agencies already have a written AI policy?', a: 'No—industry surveys from the Big "I" Agents Council for Technology found more than half of independent agencies lack a written AI policy even as staff adopt AI tools.' },
      { q: 'Can AI compare policies or recommend coverage limits to an insured?', a: 'Keep coverage recommendations, exclusions analysis and binding decisions strictly with licensed producers to protect clients and manage E&O exposure; use AI to gather missing facts and organize drafts for licensed review.' },
      { q: 'Why is We Keep You Spry included on this comparison?', a: 'We offer AI Blueprints and bounded installations for independent agencies and roll-ups; we disclose authorship in the opening paragraph and list every firm alphabetically from its own site.' },
    ],
    related: ['ai-for-insurance-agencies', 'how-to-set-up-chatgpt-or-claude-for-an-insurance-agency', 'ai-acceptable-use-policy-template-for-a-small-business'],
    formHeading: 'Tell us about your agency or brokerage.',
  },
  {
    slug: 'ai-implementation-partners-for-accounting-firms', kind: 'comparison', nav: 'AI help for accounting and CPA firms', published: '2026-12-29', updated: '2026-12-29',
    title: 'AI Partners for Accounting & CPA Firms | We Keep You Spry',
    description: 'Compare AI options for CPA, tax and bookkeeping firms—from practice management suites to tax research AI and workflow partners—sourced from each site.',
    eyebrow: 'COMPARE',
    h1: 'AI implementation partners for accounting and CPA firms',
    answer: 'An accounting, tax or advisory firm can adopt AI through its practice-management platform, through authoritative tax-research software, through bookkeeping automation tools, or through a workflow planning and install partner. This page is written by We Keep You Spry, one of the firms listed. Every firm, us included, is described only from its own website.',
    blueprintLine: 'Before busy season hits, the {assessment} Blueprint maps document chasing, workpaper prep and data-privacy boundaries around the accounting stack you already license.',
    sections: [
      { h2: 'What should a managing partner check before choosing?', p: ['Ask these five questions of every vendor or partner below, including us, before uploading client records.'], list: { type: 'ol', items: [
        'How does the tool or workflow align with IRS Section 7216 tax-return disclosure rules and your firm’s GLBA Written Information Security Program (WISP)?',
        'Is client data excluded from foundation-model training in writing, and where are files stored?',
        'Does it integrate with your current practice suite (such as Karbon, Canopy, TaxDome, QuickBooks or Xero) rather than creating another client portal?',
        'Does a CPA or senior reviewer verify every number, citation and tax position before anything reaches a client?',
        'Are prices published clearly per seat or per engagement before busy season?',
      ] } },
      { h2: 'What kinds of help are there?', p: ['Accounting firms usually combine practice software with clear operating rules.'], table: { head: ['Kind', 'What you get', 'Suits'], rows: [
        ['Practice management software with built-in AI', 'Client document intake, email summaries and workflow tracking inside your portal', 'Firms standardizing tax and CAS workflow tracking'],
        ['Ledger & receipt automation tools', 'Automated document capture and draft categorization tied to QuickBooks or Xero', 'CAS and bookkeeping teams handling high monthly transaction volume'],
        ['Authoritative tax research AI', 'Citation-backed tax research grounded in primary tax sources', 'Tax managers researching multi-state or complex code questions'],
        ['Planning Blueprint or install partner', 'Intake-to-filing workflows, firm AI policy and team workspace designed in your accounts', 'Partners wanting busy-season capacity without building from scratch'],
      ] } },
      { firms: true },
      { h2: 'Which kind fits which firm?', p: ['Turn on intake chasing and email summarization inside your existing practice management software first. Add dedicated tax-research software when managers need cited code lookups. Use a planning Blueprint or install partner when your partners want one cohesive operating plan across document collection, engagement letters, Excel/QuickBooks review checklists and staff governance before January deadlines. Try the [Industry AI Opportunity Audit](/industry-ai-opportunity-audit) to scope your first workflow, or read [AI for accounting & CPA firms](/ai-for-accounting-cpa-firms) and [can an accounting firm put tax returns in AI?](/can-an-accounting-firm-put-tax-returns-in-ai).'] },
      { h2: 'What this page does not do', p: ['It does not rank firms or provide legal, tax or §7216 compliance opinions. Companies are listed alphabetically from their own public pages. Email hello@wekeepyouspry.com if a factual citation needs updating.'] },
    ],
    firmsHeading: 'Who offers it, in their own words',
    firmsIntro: 'Listed alphabetically. Each description comes from the company\'s own website, read in December 2026, and links to the page it came from.',
    firms: [
      { name: 'Canopy', kind: 'Accounting practice management platform', url: 'https://www.getcanopy.com/', checked: '2026-12-29', facts: [
        { text: 'Provides cloud practice management software for accounting firms across client intake, document management and workflow automation.', source: 'https://www.getcanopy.com/' },
        { text: 'Publishes annual plans starting at $74 per user a month for Standard on its pricing page.', source: 'https://www.getcanopy.com/pricing' },
      ] },
      { name: 'Dext', kind: 'Bookkeeping and receipt automation software', url: 'https://dext.com/', checked: '2026-12-29', facts: [
        { text: 'Publishes automated receipt, invoice and expense data-extraction plans for accountants, bookkeepers and businesses.', source: 'https://dext.com/us/business/pricing' },
      ] },
      { name: 'Karbon', kind: 'Accounting practice management software', url: 'https://karbonhq.com/', checked: '2026-12-29', facts: [
        { text: 'Describes practice management software for accounting firms combining workflow, client communication and embedded Karbon AI.', source: 'https://karbonhq.com/' },
        { text: 'Lists Karbon Team at $59 per user a month billed annually ($79 monthly) and Business at $89 per user a month billed annually.', source: 'https://karbonhq.com/pricing/' },
      ] },
      { ...wkys([
        { text: 'Delivers a standalone {assessment} SPRY AI Blueprint mapping document chasing, review checklists, governance rules and DIY workspace setup.', source: US + '/blueprint' },
        { text: 'Keeps tax positions, accounting judgments and ledger postings strictly with the firm’s licensed professionals.', source: US + '/ai-for-accounting-cpa-firms' },
        { text: 'Publishes fixed prices: {assessment} Blueprint, eligible {install} 30-day Transformation, and custom Partnership {engagement}.', source: US + '/pricing' },
      ]), checked: '2026-12-29' },
    ],
    faq: [
      { q: 'Where should a 15-person CPA firm start with AI before tax season?', a: 'Start with client document collection and missing-item reminders, standardized review checklists and internal firm SOPs—high-volume admin work that saves partner hours without uploading unconsented tax returns into general chatbots.' },
      { q: 'Do we need to switch practice management software to get value from AI?', a: 'Rarely. Ripping out your practice portal right before busy season creates chaos; configuring what your current portal and Microsoft 365 / Google Workspace already include is usually faster and safer.' },
      { q: 'Why is We Keep You Spry listed on this page?', a: 'We offer AI Blueprints and bounded installations for accounting and advisory firms, disclose our authorship at the top, and describe every company alphabetically from its own public pages.' },
    ],
    related: ['ai-for-accounting-cpa-firms', 'can-an-accounting-firm-put-tax-returns-in-ai', 'how-to-set-up-chatgpt-for-an-accounting-firm'],
    formHeading: 'Tell us about your accounting or advisory firm.',
  },
];
