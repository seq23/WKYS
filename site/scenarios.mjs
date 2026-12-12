import { esc } from './render.mjs';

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
    metaDescription: 'Illustrative SPRY AI Blueprint walkthrough for a 22-client solo bookkeeping practice: $0 new software, receipt-chase workflows, and strict reconciliation boundaries.',
    hubHook: 'Chasing missing receipts and uncategorized transactions across 22 monthly clients without breaking QuickBooks or buying brittle automation.',
    stats: [
      { label: 'Modeled capacity', value: '~3–5 hrs/wk' },
      { label: 'New software', value: '$0/month' },
      { label: 'Hard boundary', value: 'No bank logins' },
    ],
    heroHeadline: 'Harbor Lane Bookkeeping.<br><em>Month-end close without late-night receipt chasing.</em>',
    heroSummary: 'How a solo bookkeeper managing 22 monthly small-business clients reclaims close-week evenings using existing ChatGPT Plus and Gmail—while explicitly skipping brittle bank-rule bots and unattended client emails.',
    snapshot: [
      { label: 'Situation', value: 'Solo bookkeeper · 22 monthly clients' },
      { label: 'Recommendation Mode', value: 'Configure ($0 new software)' },
      { label: 'Modeled Weekly Capacity', value: '~3–5 hrs/wk during close cycles' },
      { label: 'System-of-Record Boundary', value: 'QuickBooks Online stays 100% human-posted' },
    ],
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
    rollout: [
      {
        week: 'Week 1',
        phase: 'Quick Win',
        focus: 'Turn off model training in ChatGPT Plus, build the sanitized open-items export habit, and run the receipt-chase draft workflow on 5 friendly clients.',
        gate: 'Exit gate: Bookkeeper verifies every draft takes under 2 minutes to review and matches her natural voice.',
      },
      {
        week: 'Week 2',
        phase: 'Guardrails & QA',
        focus: 'Lock the redaction checklist (zero bank credentials, EINs, or SSNs) and pair drafts with Gmail templates so follow-ups are sent in one focused 30-minute block.',
        gate: 'Exit gate: Zero sensitive identifiers in test prompts; reply turnaround improves without tone complaints.',
      },
      {
        week: 'Week 3',
        phase: 'Client-Book Rollout',
        focus: 'Extend the receipt-chase and close-checklist rhythm across all 22 monthly clients during the regular month-end window.',
        gate: 'Exit gate: All 22 clients tracked in one sheet; evening close hours visibly reduced.',
      },
      {
        week: 'Week 4',
        phase: 'Expansion',
        focus: 'Add plain-English monthly owner summary drafts for the top 8 retainer clients who ask the most follow-up questions about their financials.',
        gate: 'Exit gate: Every summary figure cross-checked against QuickBooks PDFs before delivery.',
      },
      {
        week: 'Week 5',
        phase: 'Review & Handover',
        focus: 'Measure modeled vs. actual close hours, prune any prompt step that felt clunky, and archive the repeatable month-end playbook for next quarter.',
        gate: 'Exit gate: Solo owner can run the entire close rhythm from memory plus a one-page reference card.',
      },
    ],
    kitDeliverables: [
      'A sanitized-input checklist defining exactly what may and may not leave QuickBooks.',
      'Structured receipt-chase and close-commentary drafting briefs calibrated to a boutique solo practice voice.',
      'A repeatable 5-checkpoint month-end close rhythm built around Gmail templates and Google Sheets.',
      'A clear skip-list rationale to revisit only if the practice grows past ~40 monthly clients.',
    ],
    boundaries: {
      data: 'No bank logins, client SSNs, EINs, tax returns, or raw bank statements ever enter AI chat tools. Model training is switched OFF at the account level. QuickBooks Online remains strictly human-operated.',
      scope: 'This illustrative walkthrough fits squarely inside the standalone $1,500 SPRY AI Blueprint—everything is designed for a solo owner to configure and run independently with $0 in new software. No $10,000 SPRY AI Transformation or custom SPRY AI Partnership is needed for a solo practice of this size.',
    },
    aiSetup: {
      headline: 'Drop one plain-English setup file into ChatGPT Plus—zero coding required.',
      intro: 'Instead of pasting a long PDF into every new chat, Harbor Lane drops one clean setup file into its existing ChatGPT Plus workspace. It asks a few quick questions once and keeps every close-week session on the rails.',
      bullets: [
        {
          title: 'Keeps client data and SSNs out',
          detail: 'Reminds you up front to use client nicknames and sanitized open-item lists—never bank logins, account numbers, SSNs, or tax returns.',
        },
        {
          title: 'Stops before any outbound email',
          detail: 'Drafts warm, boutique-tone receipt follow-ups for your review and pauses at a clear stop/go checkpoint so nothing ever goes to a client without your sign-off.',
        },
        {
          title: 'Double-checks receipt lists before you review',
          detail: 'Cross-checks drafted follow-ups against your open-items list so missing vendors or duplicate asks get caught early—fewer gaps, less drift, and far fewer re-dos during close week.',
        },
      ],
      note: 'Self-service setup file for your own ChatGPT, Claude, or Gemini chat—no coding, no live QuickBooks integration, and no credentials required.',
    },
    related: ['busy-family-of-four', 'loop-labs-fieldnote', 'cypress-air-comfort'],
    cta: {
      eyebrow: 'BUILT FOR SOLO OPERATORS',
      heading: 'Get a Blueprint that respects your solo bandwidth and your budget.',
      copy: 'Start with the standalone $1,500 SPRY AI Blueprint—delivered within 72 hours of receiving your intake answers, with 24-hour pre-delivery cancellation ($1,450 refund less a flat $50 administrative fee) and a one-week free revision. We start with what you already pay for and tell you plainly what to skip.',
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
    metaDescription: 'Illustrative SPRY AI Blueprint walkthrough for a 28-staff HVAC operator: CSR triage, technician note cleanup, and keeping ServiceTitan dispatch 100% human-controlled.',
    hubHook: 'Missed after-hours leads, messy field technician notes, and slow estimate follow-ups across 28 staff—without touching live ServiceTitan dispatch.',
    stats: [
      { label: 'Modeled capacity', value: '~10–15 hrs/wk' },
      { label: 'New software', value: '~$100–$150/mo' },
      { label: 'Hard boundary', value: 'No auto-dispatch' },
    ],
    heroHeadline: 'Cypress Air Comfort.<br><em>Faster office follow-up, zero live dispatch risk.</em>',
    heroSummary: 'How a 28-person regional HVAC operator recovers modeled office capacity across lead triage, technician note cleanup, and estimate follow-ups—while keeping dispatchers in full command of ServiceTitan.',
    snapshot: [
      { label: 'Situation', value: 'Regional HVAC operator · 28 field & office staff' },
      { label: 'Recommendation Mode', value: 'Configure + Buy (shared office seats)' },
      { label: 'Modeled Weekly Capacity', value: '~10–15 hrs/wk across office & CSR team' },
      { label: 'System-of-Record Boundary', value: 'Zero unapproved writes to ServiceTitan or billing' },
    ],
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
    rollout: [
      {
        week: 'Week 1',
        phase: 'Quick Win',
        focus: 'Owner approves the 3 key decisions (workspace tier, data boundary, CSR review rule), provisions 4–5 business seats, and pilots technician-note cleanup with the office manager.',
        gate: 'Exit gate: 10 real job summaries reviewed side-by-side against raw field notes with zero technical distortion.',
      },
      {
        week: 'Week 2',
        phase: 'Guardrails & QA',
        focus: 'Launch the Monday-morning after-hours triage summary and establish the "never paste payment card or gate-code details" rule.',
        gate: 'Exit gate: All weekend leads triaged within 30 minutes of opening; zero unapproved writes to ServiceTitan.',
      },
      {
        week: 'Week 3',
        phase: 'Team Adoption',
        focus: 'Train the CSR team on estimate follow-up and membership renewal drafting in a single 45-minute huddle using real anonymized examples.',
        gate: 'Exit gate: Every CSR uses the same approved draft structure and human-review checklist.',
      },
      {
        week: 'Week 4',
        phase: 'Expansion',
        focus: 'Add weekly owner digest summarizing open quotes, recurring callback themes, and membership renewal status from exported ServiceTitan CSVs.',
        gate: 'Exit gate: Owner reviews Friday digest in 10 minutes instead of chasing three staff members for updates.',
      },
      {
        week: 'Week 5',
        phase: 'Review & Handover',
        focus: 'Audit modeled vs. actual office hours recovered, confirm seat utilization, and decide whether to stay DIY or scope a separately eligible build later.',
        gate: 'Exit gate: Office manager owns the playbook independently; owner has clear visibility into ROI vs. ~$100–$150/month seat spend.',
      },
    ],
    kitDeliverables: [
      'Three plain-English owner decisions with clear recommendations and trade-offs.',
      'CSR draft-review checklist and technician-note cleanup framework.',
      'Ranked inventory of 8 office and follow-up workflows ordered by speed-to-value.',
      'A 5-week rollout calendar built around busy-season reality and zero dispatch disruption.',
    ],
    boundaries: {
      data: 'No homeowner credit cards, financing SSNs, alarm/gate codes, or raw ServiceTitan admin credentials enter the workspace. Business-tier seats are configured with training disabled.',
      scope: 'The standalone $1,500 SPRY AI Blueprint gives Cypress Air Comfort the complete office playbook to run internally. If the owner later wants custom middleware or automated CRM/ServiceTitan sync built, tested, trained, and handed over, that is a separately scoped, eligible $10,000 SPRY AI Transformation (or custom SPRY AI Partnership from $25,000 if multi-location integrations are involved).',
    },
    aiSetup: {
      headline: 'Shared office and CSR rules in one setup file—zero ServiceTitan risk.',
      intro: 'Every office seat runs from the same plain-English setup file inside Cypress Air Comfort’s shared business workspace, so CSRs and coordinators follow identical guardrails without touching live dispatch.',
      bullets: [
        {
          title: 'One shared playbook for CSRs and office staff',
          detail: 'Asks a few quick setup questions once and keeps tone, callback priority tiers, and homeowner summary formats consistent across every office seat.',
        },
        {
          title: 'Stops before touching ServiceTitan or homeowner quotes',
          detail: 'Draws a hard line around live dispatch boards, pricing overrides, and outbound quotes—drafting cleanly while pausing for human approval before anything goes out.',
        },
        {
          title: 'Cuts back-and-forth draft rewrites',
          detail: 'Double-checks technician-note summaries and follow-up drafts against your office rules before a CSR reviews them, leading to fewer gaps, less drift, and far fewer re-dos during peak season.',
        },
      ],
      note: 'Self-service setup file for your own shared ChatGPT, Claude, or Gemini workspace—no live ServiceTitan installation, API integration, or credentials required.',
    },
    related: ['brightwell-home-goods', 'harbor-lane-bookkeeping', 'loop-labs-fieldnote'],
    cta: {
      eyebrow: 'BUILT FOR OWNERS & CEOS',
      heading: 'Recover office capacity without risking your live operations.',
      copy: 'Start with the standalone $1,500 SPRY AI Blueprint—delivered within 72 hours of receiving your intake answers, with 24-hour pre-delivery cancellation ($1,450 refund less a flat $50 administrative fee) and a one-week free revision. Or inquire directly if you already know you want a separately scoped $10,000 Transformation.',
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
    metaDescription: 'Illustrative SPRY AI Blueprint walkthrough for a multi-venture founder running a B2B SaaS and a media brand: strict entity isolation, separate budgets, and phased rollout.',
    hubHook: 'Running a B2B SaaS product and a media/sponsorship business from one calendar without mixing customer data, workspaces, or entity budgets.',
    stats: [
      { label: 'Modeled capacity', value: '~6–9 hrs/wk' },
      { label: 'New software', value: 'Per-entity seats' },
      { label: 'Hard boundary', value: 'Zero cross-entity data' },
    ],
    heroHeadline: 'Loop Labs &amp; Fieldnote.<br><em>One founder rhythm, strict entity isolation.</em>',
    heroSummary: 'How a founder operating a B2B SaaS company alongside a media and sponsorship brand builds one repeatable operating method while keeping workspaces, customer data, billing, and rollouts cleanly separated per entity.',
    snapshot: [
      { label: 'Situation', value: 'Founder running 2 distinct entities (SaaS + Media)' },
      { label: 'Recommendation Mode', value: 'Build-once, isolate-per-venture' },
      { label: 'Modeled Weekly Capacity', value: '~6–9 hrs/wk (tracked separately per entity)' },
      { label: 'System-of-Record Boundary', value: 'Separate workspaces, billing & permission walls' },
    ],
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
    rollout: [
      {
        week: 'Week 1',
        phase: 'Quick Win (Entity 1: Loop Labs)',
        focus: 'Establish clean workspace and billing separation, set the exclusion rule for parked projects, and launch customer-call synthesis inside Loop Labs only.',
        gate: 'Exit gate: Loop Labs workspace is billed to Loop Labs, training OFF, and zero Fieldnote files exist inside it.',
      },
      {
        week: 'Week 2',
        phase: 'Guardrails & QA (Entity 1)',
        focus: 'Add Loop Labs release-note drafting and support-ticket theme summaries with human sign-off before any customer sees output.',
        gate: 'Exit gate: SaaS workflows run cleanly with zero NDA or customer-PII leakage.',
      },
      {
        week: 'Week 3',
        phase: 'Venture 2 Activation (Fieldnote)',
        focus: 'Clone the proven structure into Fieldnote’s isolated workspace and launch sponsor recap and editorial research briefs.',
        gate: 'Exit gate: Fieldnote contractor/editor can run briefs independently inside Fieldnote’s own account.',
      },
      {
        week: 'Week 4',
        phase: 'Expansion',
        focus: 'Introduce separate Friday executive summaries for each venture so the founder reviews Loop Labs and Fieldnote in distinct time blocks.',
        gate: 'Exit gate: Modeled capacity and software spend tracked per entity, never blended.',
      },
      {
        week: 'Week 5',
        phase: 'Review & Handover',
        focus: 'Audit permission boundaries, document the entity-isolation rules for future hires, and lock quarterly review cadences per venture.',
        gate: 'Exit gate: Either venture could be audited, staffed, or spun out without untangling shared AI accounts.',
      },
    ],
    kitDeliverables: [
      'A per-entity workspace separation and billing hygiene checklist.',
      'Venture-tagged brief headers and explicit exclusion rules for out-of-scope projects.',
      'A sequenced, one-venture-at-a-time 5-week rollout schedule.',
      'Separate venture-level capacity and software cost tracking sheets.',
    ],
    boundaries: {
      data: 'Zero cross-entity data sharing. SaaS customer transcripts, source code, and enterprise NDAs stay exclusively inside Loop Labs accounts; sponsor contracts and subscriber lists stay exclusively inside Fieldnote accounts.',
      scope: 'One $1,500 SPRY AI Blueprint covers one bounded situation or a tightly paired founder operating architecture up to 15 ranked workflows. If each venture later requires its own dedicated done-for-you build, those are scoped separately under an eligible $10,000 SPRY AI Transformation or custom SPRY AI Partnership starting at $25,000.',
    },
    aiSetup: {
      headline: 'One clean per-venture switch—portable across every AI tool you use.',
      intro: 'Drop the tailored setup file into each isolated entity workspace so your AI always confirms which company you are working in before it drafts a single line.',
      bullets: [
        {
          title: 'Asks which entity before drafting',
          detail: 'Starts with a clean per-venture switch so Loop Labs product notes, customer calls, and release drafts stay completely separate from Fieldnote sponsor briefs and editorial work.',
        },
        {
          title: 'Never mixes SaaS customer data with sponsor briefs',
          detail: 'Enforces your entity boundaries and pauses for approval whenever a task crosses workspaces, contracts, or external publishing.',
        },
        {
          title: 'Portable across ChatGPT, Claude, Gemini, and Cursor',
          detail: 'Works cleanly in browser chats and in Cursor or coding workspaces alike—checking its own drafts against each venture’s rules for fewer gaps, less drift, and far fewer re-dos.',
        },
      ],
      note: 'Self-service setup file for each entity’s own AI chat or coding workspace—no live system installation, API integration, or cross-entity credentials required.',
    },
    related: ['cypress-air-comfort', 'harbor-lane-bookkeeping', 'brightwell-home-goods'],
    cta: {
      eyebrow: 'BUILT FOR MULTI-VENTURE FOUNDERS',
      heading: 'Standardize your operating rhythm without commingling your companies.',
      copy: 'Start with the standalone $1,500 SPRY AI Blueprint—delivered within 72 hours of receiving your intake answers, with 24-hour pre-delivery cancellation ($1,450 refund less a flat $50 administrative fee) and a one-week free revision. Clean entity boundaries come built in.',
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
    metaDescription: 'Illustrative SPRY AI Blueprint walkthrough for an 18-agent e-commerce support team: Zendesk macros plus human-reviewed drafts, refund guardrails, and IT approval kits.',
    hubHook: '18 support agents buried in order-status tickets, policy lookups, and Friday executive summaries—without unleashing unreviewed auto-refunds.',
    stats: [
      { label: 'Modeled capacity', value: 'Queue-time model' },
      { label: 'New software', value: 'Existing Zendesk+' },
      { label: 'Hard boundary', value: 'Human refund sign-off' },
    ],
    heroHeadline: 'Brightwell Home Goods.<br><em>Faster ticket queues, human-owned refunds.</em>',
    heroSummary: 'How a Head of Customer Support leading 18 agents pairs Zendesk macros with bounded AI draft replies and strict refund thresholds—starting Monday morning with an IT/COO approval memo already written.',
    snapshot: [
      { label: 'Situation', value: 'E-commerce support department · 18 agents' },
      { label: 'Recommendation Mode', value: 'Hybrid (Zendesk macros + bounded drafts)' },
      { label: 'Modeled Weekly Capacity', value: 'Assumption-based queue-time model (separate from fees)' },
      { label: 'System-of-Record Boundary', value: 'Strict human sign-off on refunds above threshold' },
    ],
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
    rollout: [
      {
        week: 'Week 1',
        phase: 'Quick Win & Alignment',
        focus: 'Send the ready-to-use IT/COO security approval memo, clean the top 12 policy rules, and run Monday 9:00–10:30 kickoff with 3 senior lead agents.',
        gate: 'Exit gate: IT/COO signs off on data scope; 3 lead agents test macros + drafts on 50 real tickets.',
      },
      {
        week: 'Week 2',
        phase: 'Guardrails & QA',
        focus: 'Sample 20% of drafted tickets against a 4-point QA rubric (policy accuracy, order fact match, tone, refund threshold compliance).',
        gate: 'Exit gate: Zero unauthorized refund promises and >95% policy accuracy before expanding beyond the pilot trio.',
      },
      {
        week: 'Week 3',
        phase: 'Team Adoption',
        focus: 'Send the pre-written team announcement note and roll out the standardized macro + draft workflow to all 18 agents in two 30-minute cohorts.',
        gate: 'Exit gate: All 18 agents follow the same escalation threshold and review protocol.',
      },
      {
        week: 'Week 4',
        phase: 'Expansion',
        focus: 'Launch the Friday executive summary workflow using anonymized weekly ticket exports to surface recurring product-damage and carrier issues.',
        gate: 'Exit gate: COO receives a sharper weekly brief in a fraction of the lead’s Friday prep time.',
      },
      {
        week: 'Week 5',
        phase: 'Review & Handover',
        focus: 'Compare modeled vs. observed handle time and CSAT, document onboarding steps for seasonal hires, and decide next-quarter scope.',
        gate: 'Exit gate: Department lead owns a repeatable QA cadence and clear evidence for leadership.',
      },
    ],
    kitDeliverables: [
      'A Monday 9:00–10:30 clock-time kickoff plan so the department lead does not start from a blank page.',
      'A ready-to-send team announcement note addressing agent concerns plainly (assist, not replace).',
      'An IT/COO security and governance approval request outlining data limits and QA sampling.',
      'A hybrid macro-vs-draft decision guide and refund-threshold escalation rule.',
    ],
    boundaries: {
      data: 'No customer payment tokens, full addresses, or unredacted chargeback evidence leave Zendesk/Shopify into external tools. Draft workflows operate only within approved business-tier privacy settings.',
      scope: 'The standalone $1,500 SPRY AI Blueprint equips the department lead with the full rollout plan, kickoff kit, and executive approval packet. If Brightwell later wants a done-for-you Zendesk + QA pipeline built, tested, trained, and handed over, that is scoped separately as an eligible $10,000 SPRY AI Transformation (or custom SPRY AI Partnership from $25,000 for multi-department rollouts).',
    },
    aiSetup: {
      headline: 'Keep all 18 agents on the same policy rules and refund thresholds.',
      intro: 'Give your support leads and agents one clean, plain-English setup file grounded in your dated return policy—so every shift drafts from the same playbook without unreviewed auto-refunds.',
      bullets: [
        {
          title: 'Same policy rules and refund limits across 18 agents',
          detail: 'Locks in your current return windows, damaged-item requirements, and supervisor escalation thresholds so new hires and peak-season staff stay aligned.',
        },
        {
          title: 'Checks drafts against policy before escalation',
          detail: 'Prompts the AI to double-check order facts, tone, and refund thresholds against your policy pack before an agent reviews or escalates a ticket.',
        },
        {
          title: 'Fewer inconsistent replies and re-dos',
          detail: 'Cuts down on policy drift across shifts while keeping every outbound customer message and financial credit behind human sign-off—fewer gaps and far fewer re-dos.',
        },
      ],
      note: 'Self-service setup file for your team’s approved ChatGPT, Claude, or Gemini workspace—no live Zendesk or Shopify installation, API integration, or credentials required.',
    },
    related: ['cypress-air-comfort', 'meridian-regional-health', 'loop-labs-fieldnote'],
    cta: {
      eyebrow: 'BUILT FOR DEPARTMENT LEADS',
      heading: 'Walk into Monday with an IT-ready plan and a realistic team rollout.',
      copy: 'Start with the standalone $1,500 SPRY AI Blueprint—delivered within 72 hours of receiving your intake answers, with 24-hour pre-delivery cancellation ($1,450 refund less a flat $50 administrative fee) and a one-week free revision. Designed to win leadership sign-off without hype.',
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
    metaDescription: 'Illustrative SPRY AI Blueprint walkthrough for a regional healthcare system: BAA-covered Microsoft 365 tenant only, synthetic test protocols, and Epic untouched.',
    hubHook: 'Claim-denial appeal letters, revenue-cycle policy lookups, and steering-group reporting under strict HIPAA/PHI and governance boundaries.',
    stats: [
      { label: 'Modeled capacity', value: 'Top 3 workflows' },
      { label: 'New software', value: 'Existing BAA tenant' },
      { label: 'Hard boundary', value: 'Epic untouched' },
    ],
    heroHeadline: 'Meridian Regional Health.<br><em>Governance-first workflows inside the BAA tenant.</em>',
    heroSummary: 'How an AI leader inside a regional healthcare system scopes revenue-cycle appeal drafting and policy lookups inside an existing BAA-covered Microsoft 365 tenant—starting on synthetic data until Privacy and CISO sign off.',
    snapshot: [
      { label: 'Situation', value: 'Regional healthcare system · Revenue cycle & AI governance' },
      { label: 'Recommendation Mode', value: 'Configure (BAA-covered tenant only)' },
      { label: 'Modeled Weekly Capacity', value: '10-case eval suites + worked cost-per-run math' },
      { label: 'System-of-Record Boundary', value: 'Epic stays untouched; synthetic data until sign-off' },
    ],
    situation: {
      intro: [
        'In a regional healthcare system, the hardest part of AI adoption is not finding use cases—it is earning durable trust from the Privacy Officer, CISO, Legal, and Revenue Cycle leadership. Staff are already tempted to paste payer denial language into shadow consumer tools while formal pilots stall in committee.',
        'Meridian Regional Health Partners needs an auditable, non-clinical starting point that proves measurable administrative value without touching live EHR records, introducing unvetted vendors, or claiming regulatory certifications an advisory plan cannot grant.'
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
    rollout: [
      {
        week: 'Week 1',
        phase: 'Quick Win & Governance Pack',
        focus: 'Present the BAA-tenant-only architecture, data-boundary rules, and synthetic test protocol to the Privacy Officer, CISO, and Revenue Cycle VP.',
        gate: 'Exit gate: Written approval to run a synthetic-data-only pilot inside the existing Microsoft 365 tenant.',
      },
      {
        week: 'Week 2',
        phase: 'Guardrails & 10-Case Eval',
        focus: 'Run 10-case synthetic evaluation suites across the top 3 administrative workflows, logging pass bars, citation accuracy, and failure modes.',
        gate: 'Exit gate: Each workflow meets its documented accuracy and hallucination-rejection bar on synthetic cases.',
      },
      {
        week: 'Week 3',
        phase: 'Controlled Pilot Adoption',
        focus: 'Train a bounded group of 5 senior revenue-cycle specialists on the Input → AI → Human Check → Output workflow and citation verification.',
        gate: 'Exit gate: 100% human sign-off logged; zero unapproved tools or shadow prompts used.',
      },
      {
        week: 'Week 4',
        phase: 'Expansion & Audit Review',
        focus: 'Deliver the worked cost-per-run analysis and audit-log sample to the steering committee to decide whether to expand administrative scope.',
        gate: 'Exit gate: Steering group signs off with auditable evidence rather than vendor slides.',
      },
      {
        week: 'Week 5',
        phase: 'Review & Handover',
        focus: 'Finalize the repeatable evaluation template, governance checklist, and internal handover pack for Meridian’s AI leadership team.',
        gate: 'Exit gate: Internal AI leader owns a defensible governance model ready for future non-clinical workflows.',
      },
    ],
    kitDeliverables: [
      'Governance sign-off gates structured for Privacy Officer, CISO, and Legal review.',
      'A synthetic-data test protocol and 10-case evaluation rubric with explicit pass bars and failure modes.',
      'Auditable Input → AI → Human Check → Output workflow maps and worked cost-per-run math.',
      'A concise steering-committee summary format built for executive oversight.',
    ],
    boundaries: {
      data: 'BAA-covered tenant only. Zero live PHI enters any test environment before written Privacy Officer and CISO approval. Epic remains the untouched system of record. Planning Blueprint only—never a HIPAA certification, legal opinion, or live clinical/EHR integration.',
      scope: 'The standalone $1,500 SPRY AI Blueprint provides the advisory governance plan, evaluation design, and rollout structure for internal leadership. Larger multi-department or enterprise implementation work requires a separately scoped, owner-approved SPRY AI Partnership starting at $25,000.',
    },
    aiSetup: {
      headline: 'BAA-covered tenant rules with zero vendor lock-in.',
      intro: 'Drop one governance-ready setup file into Meridian’s approved workspace so revenue-cycle and compliance staff follow the same synthetic-data and quality-check rules from Day 1.',
      bullets: [
        {
          title: 'BAA-covered tenant and synthetic-data-first guardrails',
          detail: 'Reinforces your non-PHI testing boundary, keeps Epic completely untouched, and pauses at documented Privacy Officer and CISO sign-off gates.',
        },
        {
          title: 'Structured quality checks before leadership review',
          detail: 'Prompts the AI to check payer-policy citations, missing fields, and assumption boundaries before a specialist or steering-group reviewer reads the draft—fewer gaps, less drift, and far fewer re-dos.',
        },
        {
          title: 'Zero vendor lock-in across approved tools',
          detail: 'Works inside Microsoft 365 Copilot or approved commercial AI workspaces—and carries over cleanly to technical or coding tools when IT scopes later phases.',
        },
      ],
      note: 'Self-service setup file for your own approved workspace—no live EHR installation, API integration, or credentials required, and never a HIPAA certification.',
    },
    related: ['brightwell-home-goods', 'cypress-air-comfort', 'loop-labs-fieldnote'],
    cta: {
      eyebrow: 'BUILT FOR REGULATED & ENTERPRISE LEADERS',
      heading: 'Bring your Privacy Officer and CISO a plan built for audit scrutiny.',
      copy: 'Start with the standalone $1,500 SPRY AI Blueprint—delivered within 72 hours of receiving your intake answers, with 24-hour pre-delivery cancellation ($1,450 refund less a flat $50 administrative fee) and a one-week free revision. Or inquire directly about a custom-scoped Partnership starting at $25,000.',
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
    metaDescription: 'Illustrative SPRY AI Blueprint walkthrough for a busy household: plain-English calendar, school-email, meal, and travel routines with strict family privacy guardrails.',
    hubHook: 'Juggling school emails, sports calendars, household renewals, weekly meals, and family travel—in plain English, with zero coding and strict kid-privacy rules.',
    stats: [
      { label: 'Modeled capacity', value: '~3–5 hrs/wk back' },
      { label: 'New software', value: '$0/month' },
      { label: 'Hard boundary', value: 'No kids’ PII/logins' },
    ],
    heroHeadline: 'A Busy Family of Four.<br><em>Lighter mental load, zero corporate jargon.</em>',
    heroSummary: 'How a busy parent and household manager uses existing personal AI chat (with training switched OFF), Gmail, and a shared family calendar to reclaim Sunday afternoons—without coding, extra subscriptions, or exposing family privacy.',
    snapshot: [
      { label: 'Situation', value: 'Busy parent & household manager · Family of four' },
      { label: 'Recommendation Mode', value: 'Configure (plain English, zero coding)' },
      { label: 'Modeled Weekly Capacity', value: '~3–5 hrs/wk personal time (never monetized)' },
      { label: 'System-of-Record Boundary', value: 'Shared calendar stays manual; zero kids’ PII' },
    ],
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
    rollout: [
      {
        week: 'Week 1',
        phase: 'Tonight’s 20-Minute Quick Win',
        focus: 'Turn off model training in settings, review the 1-page Family Privacy Shield, and run the Sunday school-email date extractor on this week’s inbox.',
        gate: 'Exit gate: All upcoming school/sports dates extracted in under 10 minutes with zero kids’ full names pasted.',
      },
      {
        week: 'Week 2',
        phase: 'Meal & Grocery Rhythm',
        focus: 'Run the weeknight meal + grouped grocery list routine once on Sunday morning using real schedule constraints (late practices, leftovers).',
        gate: 'Exit gate: Grocery trip feels calmer and takes one list instead of three mid-week store runs.',
      },
      {
        week: 'Week 3',
        phase: 'Partner / Household Sharing',
        focus: 'Share the 3 simplest routines and the privacy checklist with a spouse or partner so both adults can use the same calm system.',
        gate: 'Exit gate: Either adult can run the Sunday reset in 20 minutes without asking the other for instructions.',
      },
      {
        week: 'Week 4',
        phase: 'Travel & Renewal Checklists',
        focus: 'Build reusable family trip packing lists and a simple 12-month household renewal reminder calendar (insurance, registrations, camp dates).',
        gate: 'Exit gate: Next family trip or renewal cycle runs off a reusable list instead of late-night scrambling.',
      },
      {
        week: 'Week 5',
        phase: 'Keep What Sticks',
        focus: 'Drop anything that felt like extra homework, keep the 2–3 weekly routines that genuinely save time, and bookmark them in one folder.',
        gate: 'Exit gate: Household mental load is noticeably lighter with $0 in new software spend.',
      },
    ],
    kitDeliverables: [
      'Tonight’s 20-minute quick win written in plain English with zero corporate jargon.',
      'A one-page Family Privacy Shield checklist spelling out what never to paste.',
      'Simple, reusable household routines for school emails, weeknight meals, and trip planning.',
      'A calm Sunday-reset rhythm that any adult in the house can follow.',
    ],
    boundaries: {
      data: 'Never paste children’s full names, school names, home addresses, medical records, SSNs, or bank/credit-card logins. Model training is switched OFF. Personal time recovered is treated strictly as personal life capacity—never monetized as an imaginary hourly wage.',
      scope: 'This illustrative walkthrough is complete inside the standalone $1,500 SPRY AI Blueprint—designed for a household to use directly with $0 in new software and zero technical setup.',
    },
    aiSetup: {
      headline: 'Drop one plain-English file into your personal ChatGPT or Claude chat.',
      intro: 'No tech skills, no extra apps, and no repeating your family’s rules every Sunday. Drop one clean setup file into the personal AI chat you already use and it remembers how your household works.',
      bullets: [
        {
          title: 'Remembers your family privacy guardrails',
          detail: 'Keeps a clear boundary against pasting kids’ full names, school names, SSNs, medical records, or bank logins—using simple nicknames like “Kid A” and “Kid B” instead.',
        },
        {
          title: 'Asks before anything important',
          detail: 'Turns long school emails into clean date lists, plans realistic weeknight meals, and drafts polite notes to coaches—while pausing for your okay before anything goes on the calendar or gets sent.',
        },
        {
          title: 'Keeps weekly planning clean without repeating yourself',
          detail: 'Double-checks its own meal lists and date summaries against your family’s schedule so you spend less time fixing missed dates or starting over—fewer gaps and far fewer re-dos.',
        },
      ],
      note: 'Self-service setup file for your own personal ChatGPT, Claude, or Gemini chat—no app installation, no inbox logins, and no technical setup required.',
    },
    related: ['harbor-lane-bookkeeping', 'loop-labs-fieldnote', 'cypress-air-comfort'],
    cta: {
      eyebrow: 'BUILT FOR REAL LIFE',
      heading: 'Get a plain-English Blueprint tailored to your real week.',
      copy: 'Start with the standalone $1,500 SPRY AI Blueprint—delivered within 72 hours of receiving your intake answers, with 24-hour pre-delivery cancellation ($1,450 refund less a flat $50 administrative fee) and a one-week free revision. Zero jargon, zero coding, clear privacy guardrails.',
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
        <p class="eyebrow">04 / STAGED FIVE-WEEK ROLLOUT</p>
        <h2 id="sec-rollout">One concrete milestone and human exit gate per week.</h2>
      </div>
      <ol class="scenario-timeline">
        ${scenario.rollout.map((step, idx) => `<li>
          <div class="scenario-timeline-rail">
            <span class="scenario-week-badge">${esc(step.week)}</span>
            <span class="scenario-phase-label">${esc(step.phase)}</span>
          </div>
          <div class="scenario-timeline-body">
            <p class="scenario-timeline-focus">${esc(step.focus)}</p>
            <p class="scenario-timeline-gate">${esc(step.gate)}</p>
          </div>
        </li>`).join('')}
      </ol>
    </section>

    <section class="scenario-section" aria-labelledby="sec-kit">
      <div class="scenario-section-head">
        <p class="eyebrow">05 / DAY-1 KIT &amp; HARD BOUNDARIES</p>
        <h2 id="sec-kit">What arrives on Day 1—and where the line is drawn.</h2>
      </div>
      <div class="scenario-kit-grid">
        <div class="scenario-kit-panel">
          <h3>Inside the Day-1 Kit</h3>
          <p class="scenario-kit-intro">The shape of the working deliverables included in the Blueprint (customized to your intake answers, never a generic template dump):</p>
          <ul>${scenario.kitDeliverables.map(item => `<li>${esc(item)}</li>`).join('')}</ul>
        </div>
        <div class="scenario-kit-panel scenario-kit-boundaries">
          <h3>Hard Data &amp; Scope Boundaries</h3>
          <div class="scenario-boundary-block">
            <h4>Data &amp; System-of-Record Rule</h4>
            <p>${esc(scenario.boundaries.data)}</p>
          </div>
          <div class="scenario-boundary-block">
            <h4>Honest Scope Boundary</h4>
            <p>${esc(scenario.boundaries.scope)}</p>
          </div>
        </div>
      </div>
    </section>

    <section class="scenario-section" aria-labelledby="sec-ai-setup">
      <div class="scenario-section-head">
        <p class="eyebrow">06 / DRAG-AND-DROP AI SETUP INCLUDED</p>
        <h2 id="sec-ai-setup">${esc(scenario.aiSetup.headline)}</h2>
      </div>
      <div class="scenario-prose">
        <p>${esc(scenario.aiSetup.intro)}</p>
      </div>
      <ul class="scenario-setup-grid">
        ${scenario.aiSetup.bullets.map(b => `<li><h3>${esc(b.title)}</h3><p>${esc(b.detail)}</p></li>`).join('')}
      </ul>
      <p class="scenario-setup-note">${esc(scenario.aiSetup.note)}</p>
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
        <a class="button ghost" href="/sample-blueprint">Preview Blueprint sections ↗</a>
      </div>
    </div>
  </article>
</main>`;
}
