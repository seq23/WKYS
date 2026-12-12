import { esc } from './render.mjs';
import { EMERGENCY_LINE } from '../server/blueprint-plan.mjs';
import { SETUP } from './trust-blocks.mjs';

export const SCENARIO_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'solopreneur', label: 'Solopreneur' },
  { key: 'owner-ceo', label: 'Owner / CEO' },
  { key: 'multi-venture', label: 'Multi-Venture' },
  { key: 'department-lead', label: 'Department Lead' },
  { key: 'ai-regulated', label: 'AI / Regulated' },
  { key: 'personal', label: 'Personal / Household' },
];

export const SCENARIOS = [
  {
    index: '01',
    slug: 'harbor-lane-bookkeeping',
    filterKey: 'solopreneur',
    role: 'Solopreneur',
    title: 'Harbor Lane Bookkeeping',
    subtitle: 'Solo Bookkeeping Practice · 22 Monthly Clients',
    modeTag: 'Configure · $0 new software',
    published: '2026-12-07',
    updated: '2026-12-07',
    metaTitle: 'Harbor Lane Bookkeeping Scenario · Solo Bookkeeping Blueprint | We Keep You Spry',
    metaDescription: "Illustrative SPRY AI Blueprint walkthrough for a 22-client solo bookkeeping practice: $0 new software, receipt-chase drafts, a morning email and strict reconciliation boundaries.",
    hubHook: 'Chasing missing receipts and uncategorized transactions across 22 monthly clients without breaking QuickBooks or buying brittle automation.',
    heroHeadline: 'Harbor Lane Bookkeeping.<br><em>Month-end close without late-night receipt chasing.</em>',
    heroSummary: 'How a solo bookkeeper managing 22 monthly small-business clients reclaims close-week evenings using existing ChatGPT Plus and Gmail—while explicitly skipping brittle bank-rule bots and unattended client emails.',
    lens: "a veteran bookkeeper’s lens: a practice owner who has run month-end close for small-business clients",
    stats: [
      {
        "label": "Hours back, low end",
        "value": "About 3 a week"
      },
      {
        "label": "New software",
        "value": "$0/month"
      },
      {
        "label": "Hard boundary",
        "value": "No bank logins"
      }
    ],
    snapshot: [
      {
        "label": "Situation",
        "value": "Solo bookkeeper · 22 monthly clients"
      },
      {
        "label": "Recommendation Mode",
        "value": "Configure ($0 new software)"
      },
      {
        "label": "Hours back, low end",
        "value": "About 3 a week in close weeks, put toward two new clients a quarter"
      },
      {
        "label": "System-of-Record Boundary",
        "value": "QuickBooks Online stays 100% human-posted"
      }
    ],
    plan: [
      {
        "when": "About 1–2 working days",
        "phase": "Setup",
        "focus": "Open the AI plan she already pays for with training off, load the rules file, add the receipt-chase and close-note skills, and switch on the morning email.",
        "gate": "Done when: one test receipt-chase draft is written from made-up client details and the morning email arrives."
      },
      {
        "when": "Days 1–30",
        "phase": "First 30 days",
        "focus": "Run the receipt-chase drafts through one month-end close, every draft read before it is sent, and log the minutes each one takes.",
        "gate": "Check: every draft asked only for what was missing, and close week took fewer evenings than last month."
      },
      {
        "when": "Days 31–90",
        "phase": "Days 31 to 90",
        "focus": "Add the plain-English month-end note for each owner, then the quarterly check-in to past clients from the growth list.",
        "gate": "Check: notes sent for every client by the 10th; the skip list is revisited only past about 40 clients."
      }
    ],
    kit: [
      "A sanitized-input checklist defining exactly what may and may not leave QuickBooks.",
      "Receipt-chase and month-end note templates written in a boutique solo practice voice.",
      "A month-end close rhythm with five checkpoints, built around Gmail templates and Google Sheets.",
      "A clear skip list, with the reason for each item, to revisit only if the practice grows past about 40 monthly clients."
    ],
    safety: [
      "Client consent and confidentiality lines for an accounting practice: client financial details never go into an AI tool without the client’s permission.",
      "Review requests follow the practice’s professional rules, and every one is read before it goes out."
    ],
    dashboard: {
      "home": "A morning email, with an optional private page on her own Cloudflare account and domain, signed in by email code.",
      "lines": [
        "Receipts still missing, by client",
        "Clients closed this month",
        "Hours logged in close week"
      ]
    },
    grow: [
      "Past clients: a quarterly check-in note that asks for a referral, drafted by her AI and sent by her.",
      "Website: a service page and a customer-questions page from the website kit.",
      "Pricing: a fixed monthly package for clients who keep sending receipts late."
    ],
    aiPlatform: "Harbor Lane uses the ChatGPT Plus plan it already pays for, so the kit’s ChatGPT rules file and skills are the ones loaded first.",
    situation: {
      intro: [
        'For a solo bookkeeper carrying 22 monthly retainers, the ledger work itself is rarely the bottleneck. The friction piles up in the final ten days of every month: missing vendor receipts, vague credit-card charges, clients who reply in fragments across email and text, and repetitive close checklists rebuilt from memory.',
        'Previous attempts to paste client questions into generic chat windows fell flat. Without a consistent client-context brief, drafts sounded stiff or overly formal, asked for documents the client had already sent, and created anxiety around accidentally pasting sensitive account numbers into a consumer tool.'
      ],
      painPoints: [
        {
          title: 'Close-week email drag',
          detail: 'Writing 15–20 individualized follow-up emails asking for the same missing Amazon, hardware-store, and contractor receipts eats two to three evenings every month.'
        },
        {
          title: 'Fragmented client replies',
          detail: 'Clients answer one question out of four, forcing the bookkeeper to cross-check threads against open QuickBooks items before replying again.'
        },
        {
          title: 'Manual month-end variance notes',
          detail: 'Summarizing what changed month-over-month for each owner in plain English takes just long enough that commentary gets skipped on busy closes.'
        },
        {
          title: 'Fear of fragile automations',
          detail: 'Off-the-shelf Zapier or auto-categorization rules misclassify edge-case expenses, creating cleanup work that costs more time than doing it by hand.'
        },
      ],
    },
    stackAudit: {
      leverage: [
        {
          tool: 'ChatGPT Plus (existing seat, model training OFF)',
          detail: 'Configured with reusable close-week prompt briefs and sanitized transaction tables (vendor, date, amount, client nickname—never account numbers or SSNs).'
        },
        {
          tool: 'Gmail Templates + Labels (existing)',
          detail: 'Structured receipt-request and close-summary templates paired with a single "Waiting on Client" label so open items never slip.'
        },
        {
          tool: 'QuickBooks Online (existing system of record)',
          detail: 'Remains the sole source of truth for bank feeds, reconciliations, and journal entries—zero third-party write access added.'
        },
        {
          tool: 'Simple Close Tracker Sheet (existing Google Sheets)',
          detail: 'Tracks status per client across the five close checkpoints without paying for a heavyweight practice-management suite.'
        },
      ],
      skip: [
        {
          tool: 'Automated bank-rule bots & auto-posting plugins',
          detail: 'Skipped because a single misclassified owner draw or loan payment across 22 books creates reconciliation risk that outweighs the minor click savings.'
        },
        {
          tool: 'Multi-step Zapier / Make email-to-ledger chains',
          detail: 'Skipped because maintaining webhooks and API tokens for a solo practice adds invisible IT overhead whenever a vendor updates a schema.'
        },
        {
          tool: 'Autonomous client-chasing email bots',
          detail: 'Skipped because tone and relationship nuance matter in boutique bookkeeping—clients notice robotic reminders immediately.'
        },
        {
          tool: 'New practice-management SaaS subscriptions',
          detail: 'Skipped because at 22 clients, migration and monthly seat fees solve a scale problem Harbor Lane does not have.'
        },
      ],
    },
    operatingModel: {
      tools: [
        'Gmail templates for first, second, and final receipt reminders.',
        'Google Sheets month-end checklist with client status filters.',
        'QuickBooks Online native bank-feed views and standard reports.',
      ],
      bounded: [
        'Drafting warm, client-specific receipt follow-up emails from a sanitized list of open items (bookkeeper reviews and clicks Send).',
        'Turning a sanitized P&L variance export into a 5-bullet plain-English owner summary (bookkeeper verifies every figure before sending).',
        'Extracting itemized questions from messy client email threads into a clean checklist.',
      ],
      human: [
        'All bank-feed matching, journal entries, and account reconciliations in QuickBooks Online.',
        'Every outbound client email—no unattended sending.',
        'Tax-adjacent judgment calls, owner-draw classifications, and any client relationship escalation.',
      ],
    },
    boundaries: {
      data: 'No bank logins, client SSNs, EINs, tax returns, or raw bank statements ever enter AI chat tools. Model training is switched OFF at the account level. QuickBooks Online remains strictly human-operated.',
      scope: "This illustrative walkthrough fits inside the standalone $1,500 SPRY AI Blueprint: everything is planned for a solo owner to set up and run independently with $0 in new software. No $10,000 SPRY AI Transformation or custom SPRY AI Partnership is needed for a solo practice of this size.",
    },
    related: ['busy-family-of-four', 'loop-labs-fieldnote', 'cypress-air-comfort'],
    cta: {
      eyebrow: 'BUILT FOR SOLO OPERATORS',
      heading: 'Get a Blueprint that respects your solo bandwidth and your budget.',
      copy: 'Start with the standalone $1,500 SPRY AI Blueprint—we aim to deliver within 72 hours of receiving your intake answers (a target, not a guarantee), with 24-hour pre-delivery cancellation ($1,450 refund less a flat $50 administrative fee) and a one-week free revision. We start with what you already pay for and tell you plainly what to skip.',
    },
  },
  {
    index: '02',
    slug: 'cypress-air-comfort',
    filterKey: 'owner-ceo',
    role: 'Business Owner / CEO',
    title: 'Cypress Air Comfort',
    subtitle: 'Regional HVAC & Home-Service Operator · 28 Staff',
    modeTag: 'Configure + Buy',
    published: '2026-12-07',
    updated: '2026-12-07',
    metaTitle: 'Cypress Air Comfort Scenario · HVAC & Home-Service Blueprint | We Keep You Spry',
    metaDescription: "Illustrative SPRY AI Blueprint walkthrough for a 28-staff HVAC operator: CSR follow-up drafts with fixed emergency lines, technician note cleanup, and ServiceTitan dispatch kept 100% human.",
    hubHook: 'Missed after-hours leads, messy field technician notes, and slow estimate follow-ups across 28 staff—without touching live ServiceTitan dispatch.',
    heroHeadline: 'Cypress Air Comfort.<br><em>Faster office follow-up, zero live dispatch risk.</em>',
    heroSummary: 'How a 28-person regional HVAC operator recovers modeled office capacity across lead triage, technician note cleanup, and estimate follow-ups—while keeping dispatchers in full command of ServiceTitan.',
    lens: "a veteran HVAC dispatcher’s lens: someone who has run a busy-season board for a residential service company",
    stats: [
      {
        "label": "Hours back, low end",
        "value": "About 10 a week"
      },
      {
        "label": "New software",
        "value": "~$100–$150/mo"
      },
      {
        "label": "Hard boundary",
        "value": "No auto-dispatch"
      }
    ],
    snapshot: [
      {
        "label": "Situation",
        "value": "Regional HVAC operator · 28 field & office staff"
      },
      {
        "label": "Recommendation Mode",
        "value": "Configure + Buy (shared office seats)"
      },
      {
        "label": "Hours back, low end",
        "value": "About 10 a week across the office and CSR team"
      },
      {
        "label": "System-of-Record Boundary",
        "value": "Zero unapproved writes to ServiceTitan or billing"
      }
    ],
    plan: [
      {
        "when": "About 1–2 working days",
        "phase": "Setup",
        "focus": "Start the domain first, open the shared office AI seats, load the office rules file with the fixed emergency lines, and put the dashboard page live.",
        "gate": "Done when: a test missed-call follow-up draft carries the emergency line word for word and the morning email arrives."
      },
      {
        "when": "Days 1–30",
        "phase": "First 30 days",
        "focus": "CSRs draft missed-call and estimate follow-ups in English or Spanish; dispatch stays 100% human in ServiceTitan; texting starts only once consent and registration are in place.",
        "gate": "Check: every follow-up was read before sending, and no draft touched dispatch or billing."
      },
      {
        "when": "Days 31–90",
        "phase": "Days 31 to 90",
        "focus": "Add technician-note cleanup, then review requests after every completed job and the maintenance-plan renewal list from Grow the business.",
        "gate": "Check: the office manager runs the playbook alone, and the dashboard shows follow-ups sent the same day."
      }
    ],
    kit: [
      "Three plain-English owner decisions with clear recommendations and trade-offs.",
      "A CSR draft-review checklist and a technician-note cleanup framework.",
      "A ranked list of 8 office and follow-up workflows, ordered by how soon each pays off in time.",
      "A setup and first-30-days calendar built around busy-season reality and zero dispatch disruption."
    ],
    safety: [
      EMERGENCY_LINE,
      "Texting runs only with customer consent, and every text carries the opt-out line."
    ],
    dashboard: {
      "home": "A morning email and a private page on the company’s own Cloudflare account and domain, signed in by email code.",
      "lines": [
        "Missed calls not yet followed up",
        "Estimates waiting more than 2 days",
        "Reviews asked for yesterday"
      ]
    },
    grow: [
      "Speed to lead: every missed call gets a reply the same hour, drafted for a CSR to send.",
      "Maintenance plans: a renewal list and reminder drafts for plans ending in the next 60 days.",
      "Reviews and referrals: a request after every completed job, the owner replying to each review."
    ],
    aiPlatform: "The office already shares one business AI workspace, so every CSR seat loads the same rules file and skills from the kit.",
    situation: {
      intro: [
        'In a 28-person HVAC business, revenue leaks in the handoffs between the field and the office. Technicians leave shorthand voice notes from hot attics, CSRs scramble through Monday-morning after-hours voicemails, and open replacement estimates sit without a thoughtful second follow-up when peak season hits.',
        'The owner had already been pitched expensive "autonomous AI dispatchers" and voice-bot receptionists that promised to book directly onto the live ServiceTitan board. One misrouted emergency call or misquoted tonnage job during a July heatwave would erase months of goodwill.'
      ],
      painPoints: [
        {
          title: 'Monday-morning lead backlog',
          detail: 'After-hours web forms and voicemails pile up over weekends; slow callbacks mean high-margin replacement leads call the next contractor on Google.'
        },
        {
          title: 'Unstructured technician job notes',
          detail: 'CSRs and billing coordinators spend hours decoding terse field notes to write clear homeowner summaries and warranty documentation.'
        },
        {
          title: 'Stalled estimate & membership follow-ups',
          detail: 'Quoted system replacements and expiring maintenance memberships rely on ad-hoc sticky notes rather than consistent, polite check-ins.'
        },
        {
          title: 'Owner bottleneck on tool decisions',
          detail: 'Vendors pitch overlapping AI add-ons every week, leaving the owner unsure which seats are safe to buy and which ones create dispatch chaos.'
        },
      ],
    },
    stackAudit: {
      leverage: [
        {
          tool: 'Shared Business AI Workspace (Buy · ~$100–$150/mo for 4–5 office seats)',
          detail: 'Zero-data-retention business workspace shared by the office manager, CSRs, and service coordinator for note cleanup, lead triage summaries, and follow-up drafts.'
        },
        {
          tool: 'ServiceTitan (existing system of record)',
          detail: 'Remains the authoritative dispatch board, customer history, and invoicing engine—CSRs copy reviewed notes in manually until a later separately scoped integration is warranted.'
        },
        {
          tool: 'Existing Phone / Voicemail Transcripts & Email',
          detail: 'Feed after-hours inquiry text into structured triage briefs so CSRs prioritize no-cool emergencies and replacement leads first.'
        },
      ],
      skip: [
        {
          tool: 'Autonomous AI dispatch onto live ServiceTitan boards',
          detail: 'Skipped because truck routing, technician skill matching, and parts availability carry real field safety and margin risk.'
        },
        {
          tool: 'Unattended outbound SMS / voice sales bots',
          detail: 'Skipped because homeowners expect a local, accountable dispatcher—especially when equipment fails in extreme weather.'
        },
        {
          tool: 'Custom software build in Month 1',
          detail: 'Skipped because the office team needs clean daily workflows and seat habits before investing in custom API middleware.'
        },
      ],
    },
    operatingModel: {
      tools: [
        'ServiceTitan job tags, membership renewal filters, and standard estimate templates.',
        'Shared office intake log for weekend web forms and voicemails.',
        'Standardized call-back priority tiers (Emergency / Replacement Quote / Maintenance).',
      ],
      bounded: [
        'Sorting weekend voicemails and web forms into a ranked Monday 7:30 a.m. callback queue (office manager reviews before assigning).',
        'Turning shorthand technician notes into clean, homeowner-friendly job summaries and recommended-repair explanations (CSR verifies against invoice).',
        'Drafting 3-day and 10-day estimate follow-up emails and membership renewal reminders (CSR approves before sending).',
      ],
      human: [
        'All live ServiceTitan dispatch assignments, schedule changes, and pricing overrides.',
        'Live phone conversations with homeowners, warranty approvals, and refund decisions.',
        'Final sign-off on any customer-facing technical recommendation or safety notice.',
      ],
    },
    boundaries: {
      data: 'No homeowner credit cards, financing SSNs, alarm/gate codes, or raw ServiceTitan admin credentials enter the workspace. Business-tier seats are configured with training disabled.',
      scope: "The standalone $1,500 SPRY AI Blueprint gives Cypress Air Comfort the complete office playbook to set up and run internally. If the owner later wants custom middleware or automated CRM or ServiceTitan sync built, tested, trained and handed over, that is a separately scoped, eligible $10,000 SPRY AI Transformation (or a custom SPRY AI Partnership from $25,000 if multi-location integrations are involved).",
    },
    related: ['brightwell-home-goods', 'harbor-lane-bookkeeping', 'loop-labs-fieldnote'],
    cta: {
      eyebrow: 'BUILT FOR OWNERS & CEOS',
      heading: 'Recover office capacity without risking your live operations.',
      copy: 'Start with the standalone $1,500 SPRY AI Blueprint—we aim to deliver within 72 hours of receiving your intake answers (a target, not a guarantee), with 24-hour pre-delivery cancellation ($1,450 refund less a flat $50 administrative fee) and a one-week free revision. Or inquire directly if you already know you want a separately scoped $10,000 Transformation.',
    },
  },
  {
    index: '03',
    slug: 'loop-labs-fieldnote',
    filterKey: 'multi-venture',
    role: 'Multi-Venture Founder',
    title: 'Loop Labs & Fieldnote',
    subtitle: 'Two-Venture Founder · B2B SaaS + Media / Sponsorship',
    modeTag: 'Isolate per Venture',
    published: '2026-12-07',
    updated: '2026-12-07',
    metaTitle: 'Loop Labs & Fieldnote Scenario · Multi-Venture Founder Blueprint | We Keep You Spry',
    metaDescription: "Illustrative SPRY AI Blueprint walkthrough for a founder running a B2B SaaS and a media brand: one Blueprint covering both ventures, kept apart in workspaces, budgets and setup order.",
    hubHook: 'Running a B2B SaaS product and a media/sponsorship business from one calendar without mixing customer data, workspaces, or entity budgets.',
    heroHeadline: 'Loop Labs &amp; Fieldnote.<br><em>One founder rhythm, strict entity isolation.</em>',
    heroSummary: 'How a founder operating a B2B SaaS company alongside a media and sponsorship brand builds one repeatable operating method while keeping workspaces, customer data, billing, and rollouts cleanly separated per entity.',
    lens: "a veteran operator’s lens for each venture: a SaaS revenue operations lead for one, a media sponsorship manager for the other",
    stats: [
      {
        "label": "Hours back, low end",
        "value": "About 6 a week, per venture"
      },
      {
        "label": "New software",
        "value": "Per-venture seats"
      },
      {
        "label": "Hard boundary",
        "value": "Zero cross-venture data"
      }
    ],
    snapshot: [
      {
        "label": "Situation",
        "value": "Founder running 2 separate ventures (SaaS + Media)"
      },
      {
        "label": "Recommendation Mode",
        "value": "Build once, keep each venture apart"
      },
      {
        "label": "Hours back, low end",
        "value": "About 6 a week, counted separately for each venture"
      },
      {
        "label": "System-of-Record Boundary",
        "value": "Separate workspaces, billing & permission walls"
      }
    ],
    plan: [
      {
        "when": "About 1–2 working days",
        "phase": "Setup",
        "focus": "Open one AI workspace per venture with separate billing, load each venture’s own rules file, and set up one morning email with a section per venture.",
        "gate": "Done when: each workspace confirms which venture it is working for before it drafts anything."
      },
      {
        "when": "Days 1–30",
        "phase": "First 30 days",
        "focus": "Venture A first: owner-reviewed investor and customer updates. Venture B keeps running as today until A’s check passes.",
        "gate": "Check: no draft in Venture A’s workspace mentions Venture B, and every update was read before sending."
      },
      {
        "when": "Days 31–90",
        "phase": "Days 31 to 90",
        "focus": "Venture B: sponsor reports and outreach drafts in its own workspace, then each venture’s next plan from its own ranked list.",
        "gate": "Check: either venture could be staffed or sold without untangling shared AI accounts."
      }
    ],
    kit: [
      "A per-venture workspace separation and billing checklist.",
      "Venture-tagged brief headers and exclusion rules for out-of-scope projects.",
      "A one-venture-at-a-time setup and first-30-days schedule.",
      "Separate tracking sheets for each venture’s hours and software costs."
    ],
    dashboard: {
      "home": "One morning email with a section per venture; each section reads only that venture’s own accounts.",
      "lines": [
        "Venture A: customer updates sent this week",
        "Venture B: sponsor reports due",
        "Hours logged, per venture"
      ]
    },
    grow: [
      "Venture A: a past-customer win-back note each quarter.",
      "Venture B: a sponsor renewal list and a one-page results summary for each sponsor.",
      "Each venture gets its own website kit, never one shared site."
    ],
    aiPlatform: "Each venture loads its own copy of the kit into its own workspace, so the rules files, skills and sign-ins never cross.",
    situation: {
      intro: [
        'Multi-venture founders face a specific trap: because one brain runs both companies, tools and data drift into one messy personal workspace. SaaS customer feedback sits in the same chat history as media sponsor contracts, entity expenses blur together, and side projects quietly hijack Monday mornings.',
        'Generic productivity advice assumes a single org chart. When Loop Labs (a B2B SaaS product with enterprise customer NDAs) shares an AI workspace with Fieldnote (a newsletter and sponsorship business), the founder creates both legal confidentiality risk and muddy unit economics.'
      ],
      painPoints: [
        {
          title: 'Cross-entity data bleed',
          detail: 'Using one personal AI account across both companies risks mixing SaaS customer transcripts with sponsor briefs and violates clean corporate separation.'
        },
        {
          title: 'Pooled cost & time illusions',
          detail: 'Lumping software subscriptions and founder hours together hides which venture actually benefits from a workflow and complicates clean entity accounting.'
        },
        {
          title: 'Context-switching tax',
          detail: 'Jumping between SaaS product triage, customer onboarding, sponsor proposals, and editorial planning burns hours in mental re-entry every week.'
        },
        {
          title: 'Scope creep from parked ideas',
          detail: 'Without an explicit exclusion rule, a third exploratory side project creeps into the rollout and stalls both operating businesses.'
        },
      ],
    },
    stackAudit: {
      leverage: [
        {
          tool: 'Separate Entity AI Workspaces (Loop Labs LLC vs. Fieldnote Media LLC)',
          detail: 'Identical operating structure duplicated across two isolated accounts, billed to each entity’s own card with separate user permissions.'
        },
        {
          tool: 'Existing Entity Systems (Linear/HubSpot for SaaS · Notion/Gmail for Media)',
          detail: 'Each venture keeps its own native stack; zero cross-entity sync bridges are created.'
        },
        {
          tool: 'Venture-Tagged Playbook Headers',
          detail: 'Every reusable brief begins with an explicit entity tag and data-scope boundary so contractors or co-operators never paste into the wrong workspace.'
        },
      ],
      skip: [
        {
          tool: 'A single "unified founder brain" database across both entities',
          detail: 'Skipped because commingling SaaS customer data and media sponsor contracts creates NDA, audit, and future exit/diligence headaches.'
        },
        {
          tool: 'Simultaneous rollout across both companies in Week 1',
          detail: 'Skipped because trying to change habits in two businesses at once guarantees half-built workflows in both.'
        },
        {
          tool: 'Including parked side projects in the active rollout',
          detail: 'Skipped via an explicit exclusion rule—only revenue-generating operating entities receive workflow build time.'
        },
      ],
    },
    operatingModel: {
      tools: [
        'Separate Chrome profiles and entity-billed workspace logins for Loop Labs and Fieldnote.',
        'Per-venture weekly scorecard templates (never pooled into one blended P&L).',
        'Existing CRM and editorial calendars kept strictly inside their respective domains.',
      ],
      bounded: [
        'Loop Labs: synthesizing anonymized customer discovery calls into structured product-feedback themes and drafting release notes (founder approves before publishing).',
        'Fieldnote: drafting sponsor campaign recaps, ad-read variations, and newsletter research briefs inside the media-only workspace (editor/founder approves).',
        'Generating separate Friday founder digests—one per entity—so context switches happen once per week.',
      ],
      human: [
        'All pricing, contract redlines, sponsor commitments, and enterprise security questionnaires.',
        'Any customer-facing product roadmap promise or public editorial point of view.',
        'Cross-venture capital allocation and entity governance decisions.',
      ],
    },
    boundaries: {
      data: 'Zero cross-entity data sharing. SaaS customer transcripts, source code, and enterprise NDAs stay exclusively inside Loop Labs accounts; sponsor contracts and subscriber lists stay exclusively inside Fieldnote accounts.',
      scope: "This walkthrough is one Blueprint covering both ventures, each kept apart. One $1,500 SPRY AI Blueprint covers one bounded business, team, division, venture or personal workflow set, or a founder’s paired ventures planned together, with up to 15 workflows planned in full. If each venture later needs its own done-for-you build, that is scoped separately under an eligible $10,000 SPRY AI Transformation or a custom SPRY AI Partnership starting at $25,000.",
    },
    related: ['cypress-air-comfort', 'harbor-lane-bookkeeping', 'brightwell-home-goods'],
    cta: {
      eyebrow: 'BUILT FOR MULTI-VENTURE FOUNDERS',
      heading: 'Standardize your operating rhythm without commingling your companies.',
      copy: 'Start with the standalone $1,500 SPRY AI Blueprint—we aim to deliver within 72 hours of receiving your intake answers (a target, not a guarantee), with 24-hour pre-delivery cancellation ($1,450 refund less a flat $50 administrative fee) and a one-week free revision. Clean entity boundaries come built in.',
    },
  },
  {
    index: '04',
    slug: 'brightwell-home-goods',
    filterKey: 'department-lead',
    role: 'Department / Functional Lead',
    title: 'Brightwell Home Goods',
    subtitle: 'E-Commerce Support Department · 18 Agents',
    modeTag: 'Hybrid',
    published: '2026-12-07',
    updated: '2026-12-07',
    metaTitle: 'Brightwell Home Goods Scenario · E-Commerce Support Blueprint | We Keep You Spry',
    metaDescription: "Illustrative SPRY AI Blueprint walkthrough for an 18-agent e-commerce support team: Zendesk macros plus reviewed drafts, refund guardrails, and a ready-to-send request for IT and security.",
    hubHook: '18 support agents buried in order-status tickets, policy lookups, and Friday executive summaries—without unleashing unreviewed auto-refunds.',
    heroHeadline: 'Brightwell Home Goods.<br><em>Faster ticket queues, human-owned refunds.</em>',
    heroSummary: 'How a Head of Customer Support leading 18 agents pairs Zendesk macros with bounded AI draft replies and strict refund thresholds—starting Monday morning with an IT/COO approval memo already written.',
    lens: "a veteran e-commerce support director’s lens: someone who has run an 18-to-50-agent queue through peak season",
    stats: [
      {
        "label": "Hours back, low end",
        "value": "Measured per agent in week 1"
      },
      {
        "label": "New software",
        "value": "Existing Zendesk"
      },
      {
        "label": "Hard boundary",
        "value": "Human refund sign-off"
      }
    ],
    snapshot: [
      {
        "label": "Situation",
        "value": "E-commerce support department · 18 agents"
      },
      {
        "label": "Recommendation Mode",
        "value": "Hybrid (Zendesk macros + reviewed drafts)"
      },
      {
        "label": "Hours back",
        "value": "Measured from the team’s own handle times in week 1, never assumed"
      },
      {
        "label": "System-of-Record Boundary",
        "value": "Strict human sign-off on refunds above threshold"
      }
    ],
    plan: [
      {
        "when": "About 1–2 working days",
        "phase": "Setup",
        "focus": "Everything within the lead’s own access first: the team rules file in the company-approved AI, macros cleaned up, the team announcement note. The one IT request, already written, goes to IT and security on day one.",
        "gate": "Done when: the IT request is sent and a test draft reply is written from made-up order details."
      },
      {
        "when": "Days 1–30",
        "phase": "First 30 days",
        "focus": "Three senior agents draft replies from the dated return policy; every refund above the threshold waits for a person; IT’s answer arrives on its own timeline.",
        "gate": "Check: every draft cited the policy, and no refund above the threshold went out without sign-off."
      },
      {
        "when": "Days 31–90",
        "phase": "Days 31 to 90",
        "focus": "Open drafting to the whole team, add the weekly leadership summary, and send the sponsor the one-page results note.",
        "gate": "Check: the sponsor has the numbers they asked for, from the team’s own dashboard."
      }
    ],
    kit: [
      "The one yes you need, and from whom: a one-page note naming the approver and what they are asked to allow.",
      "A ready-to-send team announcement that addresses agent concerns plainly (assist, not replace).",
      "A ready-to-send request for your IT and security team: data limits, the tools already licensed, and what needs their review.",
      "A macro-versus-draft decision guide and a refund-threshold escalation rule."
    ],
    dashboard: {
      "home": "Built in a tool the company already licenses, behind the company’s own sign-in, never a personal account.",
      "lines": [
        "Tickets waiting more than 4 hours",
        "Drafts sent after review today",
        "Refunds waiting for sign-off"
      ]
    },
    grow: [
      "Repeat buyers: post-resolution follow-ups that bring customers back, drafted for agents to send.",
      "Reviews: a request after every solved ticket rated good."
    ],
    aiPlatform: "Brightwell’s company-approved AI is the only one used: the kit carries rules files for Claude, ChatGPT and Gemini, and the team loads the one IT has approved.",
    situation: {
      intro: [
        'At 18 agents, Brightwell Home Goods’ support queue is dominated by predictable friction: "where is my order?" inquiries, damaged-item replacement rules, exchange window edge cases, and the weekly Friday-afternoon scramble to compile ticket trends for the COO.',
        'The department lead does not have unilateral budget authority to rip out Zendesk or deploy an autonomous customer-facing chatbot—and has seen competitors burn brand trust when unreviewed bots promised unauthorized refunds or hallucinated return policies.'
      ],
      painPoints: [
        {
          title: 'Repetitive order-status & policy lookups',
          detail: 'Agents toggle between Shopify, carrier tracking pages, and a sprawling internal Notion wiki to answer the same 12 policy questions dozens of times a day.'
        },
        {
          title: 'Inconsistent tone across 18 agents',
          detail: 'New hires and peak-season temps interpret edge-case return policies differently, driving avoidable escalations and chargebacks.'
        },
        {
          title: 'Friday executive reporting drag',
          detail: 'The support lead spends three hours every Friday manually tagging themes and writing the weekly defect and sentiment recap for operations.'
        },
        {
          title: 'Internal approval friction',
          detail: 'IT and the COO rightly block any tool rollout that lacks clear data boundaries, QA sampling rules, and a realistic training plan.'
        },
      ],
    },
    stackAudit: {
      leverage: [
        {
          tool: 'Zendesk Macros & Triggers (existing, under-used)',
          detail: 'Deterministic macros handle structured order-status and standard exchange replies with zero hallucination risk.'
        },
        {
          tool: 'AI-Assisted Internal Draft Replies (Hybrid layer)',
          detail: 'Drafts personalized responses inside the agent workspace for multi-part inquiries and policy-grounded explanations—never sent without agent click.'
        },
        {
          tool: 'Curated Policy Reference Pack (cleaned from existing Notion)',
          detail: 'A single dated source of truth for return windows, damaged-goods photo requirements, and refund thresholds.'
        },
      ],
      skip: [
        {
          tool: 'Unreviewed auto-refunds or direct Shopify write-bots',
          detail: 'Skipped because automated financial credits invite abuse, policy errors, and margin leakage.'
        },
        {
          tool: 'Open-ended customer-facing generative chatbots',
          detail: 'Skipped because autonomous chat widget promises create legal and customer-trust exposure when policies change seasonally.'
        },
        {
          tool: 'Replacing Zendesk with an unproven "AI-native" helpdesk',
          detail: 'Skipped because migrating 18 agents and historical ticket data disrupts SLA performance for months.'
        },
      ],
    },
    operatingModel: {
      tools: [
        'Zendesk deterministic macros for tracking links, standard return labels, and carrier-delay notices.',
        'Zendesk ticket-tag taxonomy aligned to top 8 defect and shipping categories.',
        'Threshold rule: any refund or store credit above the policy limit routes to a human supervisor queue.',
      ],
      bounded: [
        'Drafting empathetic, policy-cited replies to complex multi-item returns or damaged-shipment tickets (agent verifies order details and sends).',
        'Summarizing weekly tagged ticket exports into a structured Friday defect & sentiment brief for the COO (department lead reviews before distribution).',
        'QA spot-check helper flagging drafts that diverge from the dated policy pack.',
      ],
      human: [
        'Every outbound customer message and every refund, replacement, or store-credit approval.',
        'VIP escalations, BBB/social-media complaints, and suspected fraud or chargeback disputes.',
        'IT/COO security sign-off and any policy change to return windows or thresholds.',
      ],
    },
    boundaries: {
      data: 'No customer payment tokens, full addresses, or unredacted chargeback evidence leave Zendesk/Shopify into external tools. Draft workflows operate only within approved business-tier privacy settings.',
      scope: "The standalone $1,500 SPRY AI Blueprint gives the department lead the full plan, the team announcement and the request for IT and security. If Brightwell later wants a done-for-you Zendesk and quality pipeline built, tested, trained and handed over, that is scoped separately as an eligible $10,000 SPRY AI Transformation (or a custom SPRY AI Partnership from $25,000 for multi-department rollouts).",
    },
    related: ['cypress-air-comfort', 'meridian-regional-health', 'loop-labs-fieldnote'],
    cta: {
      eyebrow: 'BUILT FOR DEPARTMENT LEADS',
      heading: "Walk in with an IT-ready plan and a realistic team rollout.",
      copy: 'Start with the standalone $1,500 SPRY AI Blueprint—we aim to deliver within 72 hours of receiving your intake answers (a target, not a guarantee), with 24-hour pre-delivery cancellation ($1,450 refund less a flat $50 administrative fee) and a one-week free revision. Designed to win leadership sign-off without hype.',
    },
  },
  {
    index: '05',
    slug: 'meridian-regional-health',
    filterKey: 'ai-regulated',
    role: 'AI Leader · Regulated',
    title: 'Meridian Regional Health Partners',
    subtitle: 'Regional Healthcare System · Revenue Cycle & Governance',
    modeTag: 'BAA Tenant Only',
    published: '2026-12-07',
    updated: '2026-12-07',
    metaTitle: 'Meridian Regional Health Scenario · Healthcare AI Blueprint | We Keep You Spry',
    metaDescription: "Illustrative SPRY AI Blueprint walkthrough for a regional healthcare system: BAA-covered Microsoft 365 tenant only, made-up-record tests, fixed emergency lines and Epic untouched.",
    hubHook: 'Claim-denial appeal letters, revenue-cycle policy lookups, and steering-group reporting under strict HIPAA/PHI and governance boundaries.',
    heroHeadline: 'Meridian Regional Health.<br><em>Governance-first workflows inside the BAA tenant.</em>',
    heroSummary: 'How an AI leader inside a regional healthcare system scopes revenue-cycle appeal drafting and policy lookups inside an existing BAA-covered Microsoft 365 tenant—starting on synthetic data until Privacy and CISO sign off.',
    lens: "a veteran revenue-cycle director’s lens: someone who has run denials and appeals for a regional health system",
    stats: [
      {
        "label": "Plans in full",
        "value": "Top 3 workflows"
      },
      {
        "label": "New software",
        "value": "Existing BAA tenant"
      },
      {
        "label": "Hard boundary",
        "value": "Epic untouched"
      }
    ],
    snapshot: [
      {
        "label": "Situation",
        "value": "Regional healthcare system · Revenue cycle & AI governance"
      },
      {
        "label": "Recommendation Mode",
        "value": "Configure (BAA-covered tenant only)"
      },
      {
        "label": "Checks",
        "value": "10-case test sets on made-up records + worked cost-per-run math"
      },
      {
        "label": "System-of-Record Boundary",
        "value": "Epic stays untouched; made-up records until sign-off"
      }
    ],
    plan: [
      {
        "when": "About 1–2 working days",
        "phase": "Setup",
        "focus": "Within the AI leader’s own access: the governance pack, the 10-case test sets on made-up records, and the rules file for the BAA-covered Microsoft 365 tenant. The request for the Privacy Officer, CISO and Legal goes out on day one.",
        "gate": "Done when: the test sets run on made-up records and the review request is sent."
      },
      {
        "when": "Days 1–30",
        "phase": "First 30 days",
        "focus": "Appeal-letter drafts and policy lookups on made-up records only, while privacy, security and legal review runs on their own timeline.",
        "gate": "Check: every test case met its pass bar, and no real patient record was used."
      },
      {
        "when": "Days 31–90",
        "phase": "Days 31 to 90",
        "focus": "After written sign-off, a supervised start with revenue-cycle staff, every draft read by a person, and the steering-committee summary each month.",
        "gate": "Check: sign-off on file before any real record, and the AI never diagnoses, triages or confirms a patient."
      }
    ],
    kit: [
      "Governance sign-off gates for Privacy Officer, CISO and Legal review.",
      "A made-up-records test protocol and a 10-case rubric with explicit pass bars and failure modes.",
      "Workflow maps (input, AI draft, person’s check, output) and worked cost-per-run math.",
      "A short steering-committee summary built for executive oversight."
    ],
    safety: [
      "Every automated reply carries a fixed line that the inbox is not monitored for emergencies: call 911, or 988 for a mental health crisis.",
      "The AI never diagnoses or triages, and a reply to a public review never confirms that anyone is a patient.",
      "Each plan carries a health disclaimer: it is planning, not clinical, legal or compliance advice."
    ],
    dashboard: {
      "home": "Inside the tools the health system already licenses, behind its own sign-in; no patient data on any dashboard.",
      "lines": [
        "Test cases passed this week",
        "Appeals drafted and approved",
        "Review items waiting on Privacy or CISO"
      ]
    },
    aiPlatform: "Only the BAA-covered Microsoft 365 tenant is used; the kit’s Copilot-ready rules and skills are loaded there and nowhere else.",
    situation: {
      intro: [
        'In a regional healthcare system, the hardest part of AI adoption is not finding use cases—it is earning durable trust from the Privacy Officer, CISO, Legal, and Revenue Cycle leadership. Staff are already tempted to paste payer denial language into shadow consumer tools while formal pilots stall in committee.',
        'Meridian Regional Health Partners needs an auditable, non-clinical starting point that proves measurable administrative value without touching live EHR records, introducing unvetted vendors, or claiming regulatory certifications a planning deliverable cannot grant.'
      ],
      painPoints: [
        {
          title: 'High-volume payer denial appeals',
          detail: 'Revenue-cycle specialists spend hours assembling repetitive medical-necessity and coding-policy appeal packets against constantly shifting payer bulletins.'
        },
        {
          title: 'Dense internal & payer policy lookups',
          detail: 'Staff hunt across dozens of PDFs and SharePoint folders to verify documentation requirements before resubmitting claims.'
        },
        {
          title: 'Governance & audit scrutiny',
          detail: 'Steering committees reject proposals that lack explicit failure modes, pass bars, cost-per-run math, and clear human checkpoints.'
        },
        {
          title: 'Shadow-AI compliance exposure',
          detail: 'Without an approved workflow inside the existing BAA-covered tenant, frustrated staff risk pasting sensitive details into unapproved browser tools.'
        },
      ],
    },
    stackAudit: {
      leverage: [
        {
          tool: 'Microsoft 365 Copilot inside existing BAA-covered tenant (Configure)',
          detail: 'Uses security boundaries, identity controls, DLP policies, and audit logs already approved by Meridian’s IT and compliance teams.'
        },
        {
          tool: 'Synthetic Practice Datasets (Phase 1–2)',
          detail: '10-case evaluation suites built strictly from synthetic, non-PHI test scenarios until the Privacy Officer and CISO issue written approval.'
        },
        {
          tool: 'Curated SharePoint Payer-Policy Library (existing)',
          detail: 'Read-only reference repository grounding appeal drafts in cited, current payer guidance.'
        },
      ],
      skip: [
        {
          tool: 'Unvetted third-party AI startups without executed BAAs',
          detail: 'Skipped because vendor security reviews take quarters and add unnecessary PHI surface area when an approved tenant already exists.'
        },
        {
          tool: 'Direct clinical decision support or live Epic write integrations',
          detail: 'Skipped because live EHR writes and clinical recommendations carry patient-safety and regulatory obligations far outside an administrative pilot.'
        },
        {
          tool: 'Sending real patient records during initial testing',
          detail: 'Skipped—every workflow must pass its 10-case synthetic evaluation bar before Privacy Officer review.'
        },
      ],
    },
    operatingModel: {
      tools: [
        'Microsoft 365 DLP policies, tenant audit logs, and role-based SharePoint permissions.',
        'Standardized appeal-packet templates and payer-policy version registers.',
        'Worked cost-per-run worksheet tracking license utilization vs. administrative time.',
      ],
      bounded: [
        'Input → AI → Human Check → Output: drafting payer appeal cover letters from synthetic or approved-scope templates with cited policy clauses (revenue-cycle specialist verifies every citation).',
        'Summarizing updated payer policy bulletins into side-by-side change tables for billing leads (compliance reviewer verifies).',
        'Drafting weekly steering-committee status briefs from structured pilot metrics.',
      ],
      human: [
        'All Epic EHR entries, clinical coding judgments, and final claim submissions.',
        'Privacy Officer and CISO sign-off gates before any transition from synthetic data to approved operational scope.',
        'Every external payer letter and every governance or legal determination.',
      ],
    },
    boundaries: {
      data: 'BAA-covered tenant only. Zero live PHI enters any test environment before written Privacy Officer and CISO approval. Epic remains the untouched system of record. Planning Blueprint only—never a HIPAA certification, legal opinion, or live clinical/EHR integration.',
      scope: "The standalone $1,500 SPRY AI Blueprint is a planning deliverable: the governance plan, test design and setup order for internal leadership. Larger multi-department or enterprise implementation work requires a separately scoped, owner-approved SPRY AI Partnership starting at $25,000.",
    },
    related: ['brightwell-home-goods', 'cypress-air-comfort', 'loop-labs-fieldnote'],
    cta: {
      eyebrow: 'BUILT FOR REGULATED & ENTERPRISE LEADERS',
      heading: 'Bring your Privacy Officer and CISO a plan built for audit scrutiny.',
      copy: 'Start with the standalone $1,500 SPRY AI Blueprint—we aim to deliver within 72 hours of receiving your intake answers (a target, not a guarantee), with 24-hour pre-delivery cancellation ($1,450 refund less a flat $50 administrative fee) and a one-week free revision. Or inquire directly about a custom-scoped Partnership starting at $25,000.',
    },
  },
  {
    index: '06',
    slug: 'busy-family-of-four',
    filterKey: 'personal',
    role: 'Personal / Household',
    title: 'A Busy Family of Four',
    subtitle: 'Busy Parent & Household Manager',
    modeTag: 'Plain English · Zero Coding',
    published: '2026-12-07',
    updated: '2026-12-07',
    metaTitle: 'A Busy Family of Four Scenario · Personal & Household Blueprint | We Keep You Spry',
    metaDescription: "Illustrative SPRY AI Blueprint walkthrough for a busy household: plain-English calendar, school-email, meal and travel routines, hours back with no dollar figures, and strict family privacy.",
    hubHook: 'Juggling school emails, sports calendars, household renewals, weekly meals, and family travel—in plain English, with zero coding and strict kid-privacy rules.',
    heroHeadline: 'A Busy Family of Four.<br><em>Lighter mental load, zero corporate jargon.</em>',
    heroSummary: 'How a busy parent and household manager uses existing personal AI chat (with training switched OFF), Gmail, and a shared family calendar to reclaim Sunday afternoons—without coding, extra subscriptions, or exposing family privacy.',
    lens: "a professional home organiser’s lens: someone who sets up routines for busy families",
    stats: [
      {
        "label": "Hours back, low end",
        "value": "About 3 a week"
      },
      {
        "label": "New software",
        "value": "None needed"
      },
      {
        "label": "Hard boundary",
        "value": "No kids’ details or logins"
      }
    ],
    snapshot: [
      {
        "label": "Situation",
        "value": "Busy parent & household manager · Family of four"
      },
      {
        "label": "Recommendation Mode",
        "value": "Configure (plain English, zero coding)"
      },
      {
        "label": "Hours back, low end",
        "value": "About 3 a week, put toward Sunday afternoons together; never priced in dollars"
      },
      {
        "label": "System-of-Record Boundary",
        "value": "Shared calendar stays manual; no children’s details"
      }
    ],
    plan: [
      {
        "when": "About 1–2 working days",
        "phase": "Setup",
        "focus": "Turn training off in the personal AI chat, load the household rules file, add the Sunday-reset and school-email skills, and choose the morning email or a private page on her own account.",
        "gate": "Done when: a test Sunday reset is written from made-up details and the first morning email arrives."
      },
      {
        "when": "Days 1–30",
        "phase": "First 30 days",
        "focus": "Run the Sunday reset each week: school dates, three dinners from what is in the fridge, one errand list. Children are described by role, never by name.",
        "gate": "Check: the week was planned by Sunday 6 pm, and no child’s name or school login went into the chat."
      },
      {
        "when": "Days 31–90",
        "phase": "Days 31 to 90",
        "focus": "Add trip planning and the shared grocery list, and hand the Sunday reset to any adult in the house.",
        "gate": "Check: the routine runs even on a week she is away."
      }
    ],
    kit: [
      "Tonight’s 20-minute first win, in plain English with zero jargon.",
      "A one-page privacy checklist spelling out what never to paste, with a choice on how children’s details are handled.",
      "Simple, reusable routines for school emails, weeknight meals and trip planning.",
      "A calm Sunday reset any adult in the house can follow."
    ],
    dashboard: {
      "home": "The morning email only, or a private page on her own Cloudflare account; nothing on a shared or work account.",
      "lines": [
        "Today’s pickups and drop-offs",
        "Tonight’s dinner plan",
        "One reminder for the week"
      ]
    },
    aiPlatform: "She uses the personal ChatGPT or Claude chat she already has, with training switched off; the kit’s steps work in a web browser with no install.",
    situation: {
      intro: [
        'Running a household of four feels like an unstaffed operations department. School newsletters hide one crucial permission-slip deadline inside twelve paragraphs, sports schedules shift on rainy Thursdays, grocery lists get rebuilt from scratch every Sunday, and annual insurance or utility renewals quietly auto-renew.',
        'Most AI advice is written for tech workers or sales teams—full of jargon, API keys, and subscriptions nobody at home wants to manage. Worse, parents rightly worry about pasting children’s names, school details, medical notes, or financial logins into consumer apps.'
      ],
      painPoints: [
        {
          title: 'School & activity email overload',
          detail: 'Multiple teachers, coaches, and PTA threads bury dates, jersey colors, and snack-duty turns across long weekly emails.'
        },
        {
          title: 'Sunday meal & grocery fatigue',
          detail: 'Planning five weeknight dinners around picky eaters, late practices, and what is already in the fridge turns Sunday afternoon into a chore.'
        },
        {
          title: 'Forgotten renewals & family logistics',
          detail: 'Car registrations, summer camp sign-up windows, and trip packing lists live in scattered notes instead of one calm routine.'
        },
        {
          title: 'Privacy anxiety around kids & finances',
          detail: 'Without clear, simple household rules on what never to paste, parents either avoid AI altogether or worry they shared too much.'
        },
      ],
    },
    stackAudit: {
      leverage: [
        {
          tool: 'Existing Personal AI Chat (model training switched OFF)',
          detail: 'Used strictly with first initials or nicknames ("Kid A", "Kid B") to turn messy school emails into date lists and plan realistic weeknight meals.'
        },
        {
          tool: 'Shared Family Calendar (Google or Apple Calendar, existing)',
          detail: 'Remains the single household source of truth—parents add verified events themselves in two minutes.'
        },
        {
          tool: 'Simple Notes / Grocery List App (existing)',
          detail: 'Holds reusable packing checklists, staple groceries, and a short list of household renewal months.'
        },
      ],
      skip: [
        {
          tool: 'Sharing kids’ full names, schools, medical notes, SSNs, or bank logins',
          detail: 'Skipped unconditionally—personal privacy comes first, and every household routine works cleanly with anonymized nicknames.'
        },
        {
          tool: 'Paid "AI life-OS" apps or complex automations',
          detail: 'Skipped because a busy parent does not need another subscription to maintain or troubleshoot.'
        },
        {
          tool: 'Connecting AI directly to family email or bank accounts',
          detail: 'Skipped because copy-pasting one newsletter paragraph takes 15 seconds and keeps full control over what leaves your inbox.'
        },
      ],
    },
    operatingModel: {
      tools: [
        'Shared Google or Apple Calendar with simple color coding per family member.',
        'Gmail filter labeling school and sports emails into one weekly folder.',
        'Pinned phone note for recurring grocery staples and trip packing lists.',
      ],
      bounded: [
        'Extracting dates, deadlines, and needed supplies from pasted school/sports newsletters into a clean Sunday checklist (parent confirms and adds to calendar).',
        'Generating a 5-night realistic meal plan + grouped grocery list from what is already in the fridge and which nights have late practices.',
        'Drafting polite emails to coaches, contractors, or customer-service teams (parent reads and sends).',
      ],
      human: [
        'Every calendar entry, RSVP, permission slip, and payment.',
        'All medical, school-counseling, financial, and parenting decisions.',
        'Keeping every piece of sensitive family information completely outside AI tools.',
      ],
    },
    boundaries: {
      data: 'Never paste children’s full names, school names, home addresses, medical records, SSNs, or bank/credit-card logins. Model training is switched OFF. Personal time recovered is treated strictly as personal life capacity—never monetized as an imaginary hourly wage.',
      scope: "This illustrative walkthrough is complete inside the standalone SPRY AI Blueprint: planned for a household to set up in about one to two working days with no new software and no coding.",
    },
    related: ['harbor-lane-bookkeeping', 'loop-labs-fieldnote', 'cypress-air-comfort'],
    cta: {
      eyebrow: 'BUILT FOR REAL LIFE',
      heading: 'Get a plain-English Blueprint tailored to your real week.',
      copy: 'Start with the standalone $1,500 SPRY AI Blueprint—we aim to deliver within 72 hours of receiving your intake answers (a target, not a guarantee), with 24-hour pre-delivery cancellation ($1,450 refund less a flat $50 administrative fee) and a one-week free revision. Zero jargon, zero coding, clear privacy guardrails.',
    },
  },
];

export const SCENARIO_DISCLOSURE = 'Illustrative fictional composite walkthroughs based on typical situations — not actual client engagements or guaranteed results. Modeled time represents planning capacity and is never counted as cash return.';

export function scenarioHubBody() {
  const filters = SCENARIO_FILTERS.map((f, i) =>
    `<button type="button" class="scenario-filter-btn" data-scenario-filter="${esc(f.key)}" aria-pressed="${i === 0 ? 'true' : 'false'}">${esc(f.label)}</button>`
  ).join('');

  const cards = SCENARIOS.map(s => `
      <article class="scenario-dossier" data-scenario-card data-role="${esc(s.filterKey)}">
        <div class="scenario-dossier-top">
          <span class="scenario-dossier-index" aria-hidden="true">${esc(s.index)}</span>
          <div class="scenario-dossier-meta">
            <span class="scenario-role-tag">${esc(s.role)}</span>
            <span class="scenario-mode-pill">${esc(s.modeTag)}</span>
          </div>
        </div>
        <div class="scenario-dossier-head">
          <h3><a href="/scenarios/${esc(s.slug)}/">${esc(s.title)}</a></h3>
          <p class="scenario-subtitle">${esc(s.subtitle)}</p>
          <p class="scenario-hook">${esc(s.hubHook)}</p>
        </div>
        <dl class="scenario-stat-strip">
          ${s.stats.map(st => `<div><dt>${esc(st.label)}</dt><dd>${esc(st.value)}</dd></div>`).join('')}
        </dl>
        <div class="scenario-dossier-foot">
          <a class="scenario-read-link" href="/scenarios/${esc(s.slug)}/">Read full walkthrough →</a>
        </div>
      </article>`).join('');

  return `
    <div class="scenario-filter-bar" id="scenario-filters" role="region" aria-label="Filter illustrative scenarios by buyer role">
      <div class="scenario-filter-group">${filters}</div>
      <p class="scenario-filter-status" id="scenario-filter-status" role="status" aria-live="polite">Showing all illustrative walkthroughs</p>
    </div>
    <div class="scenario-dossier-grid" id="scenario-grid">${cards}
    </div>`;
}

export function scenarioDetailBody(scenario, allScenarios = SCENARIOS) {
  const related = (scenario.related || [])
    .map(slug => allScenarios.find(s => s.slug === slug))
    .filter(Boolean);

  return `<main id="main">
  <section class="editorial-hero editorial-hero-dark scenario-detail-hero">
    <div class="scenario-detail-hero-in">
      <nav class="scenario-breadcrumb" aria-label="Breadcrumb">
        <a href="/scenarios">← All scenarios</a>
      </nav>
      <div class="scenario-detail-tags">
        <span class="scenario-hero-role">${esc(scenario.role)}</span>
        <span class="scenario-hero-mode">${esc(scenario.modeTag)}</span>
      </div>
      <h1>${scenario.heroHeadline}</h1>
      <p class="lead">${esc(scenario.heroSummary)}</p>
      <dl class="scenario-snapshot" aria-label="Scenario at a glance">
        ${scenario.snapshot.map(item => `<div><dt>${esc(item.label)}</dt><dd>${esc(item.value)}</dd></div>`).join('')}
      </dl>
    </div>
  </section>

  <article class="editorial-main scenario-detail-main">
    <p class="scenario-disclosure" role="note">${esc(SCENARIO_DISCLOSURE)}</p>

    <section class="scenario-section" aria-labelledby="sec-situation">
      <div class="scenario-section-head">
        <p class="eyebrow">01 / THE SITUATION &amp; HIDDEN FRICTION</p>
        <h2 id="sec-situation">Where the week actually breaks down.</h2>
      </div>
      <div class="scenario-prose">
        ${scenario.situation.intro.map(p => `<p>${esc(p)}</p>`).join('')}
      </div>
      <ul class="scenario-pain-grid">
        ${scenario.situation.painPoints.map(pt => `<li><h3>${esc(pt.title)}</h3><p>${esc(pt.detail)}</p></li>`).join('')}
      </ul>
    </section>

    <section class="scenario-section" aria-labelledby="sec-stack">
      <div class="scenario-section-head">
        <p class="eyebrow">02 / STACK AUDIT</p>
        <h2 id="sec-stack">What the Blueprint leverages—and what it explicitly skips.</h2>
      </div>
      <div class="scenario-stack-grid">
        <div class="scenario-stack-col scenario-stack-keep">
          <span class="scenario-col-kicker">LEVERAGE &amp; MINIMAL ADDITIONS</span>
          <ul>
            ${scenario.stackAudit.leverage.map(item => `<li><strong>${esc(item.tool)}</strong><p>${esc(item.detail)}</p></li>`).join('')}
          </ul>
        </div>
        <div class="scenario-stack-col scenario-stack-skip">
          <span class="scenario-col-kicker">EXPLICITLY SKIPPED (AND WHY)</span>
          <ul>
            ${scenario.stackAudit.skip.map(item => `<li><strong>${esc(item.tool)}</strong><p>${esc(item.detail)}</p></li>`).join('')}
          </ul>
        </div>
      </div>
    </section>

    <section class="scenario-section" aria-labelledby="sec-matrix">
      <div class="scenario-section-head">
        <p class="eyebrow">03 / OPERATING MODEL</p>
        <h2 id="sec-matrix">Configured tools vs. bounded workflows vs. stay human.</h2>
      </div>
      <p class="scenario-kit-intro">Each workflow plan is written through ${esc(scenario.lens)}.</p>
      <div class="scenario-matrix">
        <div class="scenario-matrix-col">
          <span class="scenario-matrix-num">A · CONFIGURED TOOLS</span>
          <h3>Simple existing-tool routines</h3>
          <ul>${scenario.operatingModel.tools.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
        </div>
        <div class="scenario-matrix-col scenario-matrix-bounded">
          <span class="scenario-matrix-num">B · BOUNDED WORKFLOWS</span>
          <h3>Drafting &amp; triage with human review</h3>
          <ul>${scenario.operatingModel.bounded.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
        </div>
        <div class="scenario-matrix-col scenario-matrix-human">
          <span class="scenario-matrix-num">C · 100% HUMAN</span>
          <h3>Approvals, live writes &amp; judgment</h3>
          <ul>${scenario.operatingModel.human.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
        </div>
      </div>
    </section>

    <section class="scenario-section" aria-labelledby="sec-rollout">
      <div class="scenario-section-head">
        <p class="eyebrow">04 / YOUR SETUP, THEN YOUR FIRST 30 DAYS</p>
        <h2 id="sec-rollout">Everything arrives complete. One setup of about one to two working days, then 30 days and days 31 to 90.</h2>
      </div>
      <ol class="scenario-timeline">
        ${scenario.plan.map(step => `<li>
          <div class="scenario-timeline-rail">
            <span class="scenario-week-badge">${esc(step.phase)}</span>
            <span class="scenario-phase-label">${esc(step.when)}</span>
          </div>
          <div class="scenario-timeline-body">
            <p class="scenario-timeline-focus">${esc(step.focus)}</p>
            <p class="scenario-timeline-gate">${esc(step.gate)}</p>
          </div>
        </li>`).join('')}
      </ol>
      <p class="scenario-setup-note">${esc(SETUP.qualifier)}</p>
    </section>

    <section class="scenario-section" aria-labelledby="sec-kit">
      <div class="scenario-section-head">
        <p class="eyebrow">05 / WHAT ARRIVES &amp; HARD BOUNDARIES</p>
        <h2 id="sec-kit">What arrives complete, and where the line is drawn.</h2>
      </div>
      <div class="scenario-kit-grid">
        <div class="scenario-kit-panel">
          <h3>Ready to use from day one</h3>
          <p class="scenario-kit-intro">The shape of the finished work in the Blueprint, written from the intake answers, never a generic template dump:</p>
          <ul>${scenario.kit.map(item => `<li>${esc(item)}</li>`).join('')}</ul>
        </div>
        <div class="scenario-kit-panel scenario-kit-boundaries">
          <h3>Hard Data &amp; Scope Boundaries</h3>
          <div class="scenario-boundary-block">
            <h4>Data &amp; System-of-Record Rule</h4>
            <p>${esc(scenario.boundaries.data)}</p>
          </div>${(scenario.safety || []).length ? `
          <div class="scenario-boundary-block">
            <h4>Fixed safety lines</h4>
            <ul>${scenario.safety.map(line => `<li>${esc(line)}</li>`).join('')}</ul>
          </div>` : ''}
          <div class="scenario-boundary-block">
            <h4>Honest Scope Boundary</h4>
            <p>${esc(scenario.boundaries.scope)}</p>
          </div>
        </div>
      </div>
    </section>

    <section class="scenario-section" aria-labelledby="sec-dashboard">
      <div class="scenario-section-head">
        <p class="eyebrow">06 / YOUR DAILY DASHBOARD</p>
        <h2 id="sec-dashboard">The numbers that matter, every morning.</h2>
      </div>
      <div class="scenario-prose"><p>${esc(scenario.dashboard.home)}</p></div>
      <ul class="scenario-setup-grid">${scenario.dashboard.lines.map(line => `<li><p>${esc(line)}</p></li>`).join('')}</ul>
    </section>
${scenario.grow ? `
    <section class="scenario-section" aria-labelledby="sec-grow">
      <div class="scenario-section-head">
        <p class="eyebrow">07 / GROW THE BUSINESS</p>
        <h2 id="sec-grow">Ranked growth opportunities, each with a kit you run yourself.</h2>
      </div>
      <ol class="scenario-prose">${scenario.grow.map(item => `<li>${esc(item)}</li>`).join('')}</ol>
    </section>` : ''}
    <section class="scenario-section" aria-labelledby="sec-ai-setup">
      <div class="scenario-section-head">
        <p class="eyebrow">${scenario.grow ? '08' : '07'} / YOUR AI SYSTEM, FROM ZERO</p>
        <h2 id="sec-ai-setup">Your AI system kit, included.</h2>
      </div>
      <div class="scenario-prose">
        <p>Rules files for Claude, ChatGPT or Gemini built from the plan, one ready skill per top workflow, an operating kit and the dashboard template, in one download. ${esc(SETUP.modes)}</p>
        <p>${esc(scenario.aiPlatform)}</p>
      </div>
    </section>

    <section class="scenario-section scenario-related" aria-labelledby="sec-related">
      <div class="scenario-section-head">
        <p class="eyebrow">COMPARE OTHER SITUATIONS</p>
        <h2 id="sec-related">Explore related illustrative walkthroughs.</h2>
      </div>
      <div class="scenario-related-grid">
        ${related.map(r => `<article class="scenario-related-card">
          <div class="scenario-related-top">
            <span class="scenario-role-tag">${esc(r.role)}</span>
            <span class="scenario-mode-pill">${esc(r.modeTag)}</span>
          </div>
          <h3><a href="/scenarios/${esc(r.slug)}/">${esc(r.title)}</a></h3>
          <p class="scenario-subtitle">${esc(r.subtitle)}</p>
          <p>${esc(r.hubHook)}</p>
          <a class="scenario-read-link" href="/scenarios/${esc(r.slug)}/">Read walkthrough →</a>
        </article>`).join('')}
      </div>
    </section>

    <div class="site-cta scenario-detail-cta">
      <div>
        <span class="eyebrow">${esc(scenario.cta.eyebrow)}</span>
        <h2>${esc(scenario.cta.heading)}</h2>
        <p>${esc(scenario.cta.copy)}</p>
        <p class="scenario-cta-back"><a href="/scenarios">← Browse all illustrative scenarios</a></p>
      </div>
      <div class="site-cta-actions">
        <a class="button lime cta-primary" href="/ai-opportunity-assessment#buy">Start your Blueprint ↗</a>
        <a class="button ghost" href="/sample-blueprint">See inside a Blueprint ↗</a>
      </div>
    </div>
  </article>
</main>`;
}
