// High-priority industry SEO/AEO/GEO landing pages.
// {assessment}, {install} and {engagement} expand to the published prices in site/data.mjs.
const D = '2026-12-06';
const U = '2026-12-13';

const INDUSTRIES = [
  {
    slug: 'ai-for-wholesale-distribution',
    kind: 'niche',
    nav: 'Wholesale distribution',
    industryHub: { tag: 'DISTRIBUTION', label: 'Wholesale distribution', summary: 'Purchase order extraction from email and PDFs, ERP-ready sales-order drafts, quote preparation and duplicate-PO controls.', cta: 'Explore wholesale distribution ↗' },
    published: D,
    updated: U,
    title: 'AI Automation for Wholesale Distribution | We Keep You Spry',
    description: 'Practical AI workflows for wholesale distributors: purchase order entry, quote preparation, ERP controls, illustrative time math and the SPRY AI Blueprint.',
    eyebrow: 'FOR WHOLESALE DISTRIBUTION',
    h1: 'AI automation for wholesale distribution',
    answer: 'AI automation for wholesale distribution starts by removing repetitive order entry, quote assembly and exception routing without replacing your existing ERP. We Keep You Spry begins with a standalone SPRY AI Blueprint that maps one agreed function, verifies integration and master-data boundaries, and compares buy, configure, build and hybrid options before any implementation.',
    sections: [
      {
        h2: 'Where do wholesale distributors lose operating hours?',
        p: [
          'Established distributors often run high transaction volumes on lean customer-service and inside-sales teams. Orders arrive as unstructured emails and PDFs, reps manually rekey purchase orders into the ERP, and customer quotes require checking price lists, inventory availability and vendor lead times across multiple screens.',
          'The opportunities below are potential implementation workflows to evaluate—not systems built inside the standalone {assessment} SPRY AI Blueprint. What fits depends on your ERP, master-data quality and approval rules.'
        ],
        list: {
          items: [
            'Purchase order extraction and ERP-ready sales-order drafts with exception routing.',
            'Quote preparation assembled from approved customer pricing, inventory and lead-time data.',
            'Order exception routing, duplicate PO detection and customer status update drafts.'
          ]
        }
      },
      {
        h2: 'How should distributors set up purchase order entry and quoting?',
        p: [
          'Start with purchase order entry when the process is repeatable and the inputs are accessible. The right design usually combines deterministic validation rules, document extraction, supported ERP integrations and human review rather than relying on an AI model alone.',
          'EDI remains the best choice for standardized partner transactions; document extraction handles unstructured email and PDF orders and routes uncertain extractions to staff. Before building, verify ERP API, EDI or controlled file-import permissions and sandbox access.'
        ],
        list: {
          type: 'ol',
          items: [
            'Map the current order-to-cash process and assign a responsible operational owner.',
            'Collect representative, authorized sample POs and baseline orders processed and minutes per order.',
            'Check ERP access, SKU and customer master-data quality, privacy and integration constraints.',
            'Test a narrow workflow against known examples and log every exception pattern.',
            'Require human approval before ERP posting or external customer messages; measure outcomes before expanding.'
          ]
        },
        after: [
          'Key industry control: validate SKU, quantity, unit of measure, customer pricing and duplicate PO numbers before any ERP write. Keep final discount and credit approvals with authorized staff.'
        ]
      },
      {
        h2: 'How can a distributor estimate capacity value on purchase order entry?',
        p: [
          'Estimate annual capacity value by multiplying annual workflow volume by minutes saved per item, dividing by 60, and multiplying by loaded hourly cost. Subtract implementation, software, oversight and maintenance costs to evaluate net benefit separately.',
          'The figures below are hypothetical illustrative inputs—not industry averages, client results or guaranteed cash savings.'
        ],
        table: {
          head: ['Illustrative input or metric', 'Hypothetical value', 'Notes'],
          rows: [
            ['Annual purchase orders in scope', '15,000', 'Illustrative volume for one mid-market branch or order desk'],
            ['Estimated minutes saved per order', '5 minutes', 'Draft extraction and validation prior to human approval'],
            ['Loaded hourly staff cost', '$35 / hour', 'Illustrative loaded inside-sales / CSR rate'],
            ['Illustrative annual hours recovered', '1,250 hours', '(15,000 × 5) ÷ 60'],
            ['Gross annual capacity value', '$43,750', 'Capacity value only—not guaranteed cash savings; deduct all build and run costs']
          ]
        }
      },
      {
        h2: 'Who is wholesale AI automation for, and how does control stay with you?',
        p: [
          'Built for COOs, operations leaders and owners of established wholesale distributors—typically $10M to $150M in annual revenue, though smaller or larger operations may also fit depending on workflow volume and ERP complexity.',
          'You keep ownership of your ERP, customer pricing, vendor accounts and approval gates. Potential success metrics to baseline include orders processed per hour, minutes per order and quote turnaround time.'
        ]
      },
      {
        h2: 'How do the SPRY AI Blueprint and optional implementation work?',
        p: [
          'Start with the standalone {assessment} SPRY AI Blueprint for one agreed business function: prioritized workflow plans with the buy/configure/build/hybrid choice for each, running costs, a daily dashboard and your first 30 days after a setup of about one to two working days, which we aim to deliver within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your business.',
          'Implementation is optional and priced separately: an eligible bounded SPRY AI Transformation is {install} (with eligible Blueprint credit applied under the agreement), and broader multi-team or custom ERP work is scoped as a SPRY AI Partnership {engagement}. You may use the Blueprint with your own team or inquire directly about implementation.'
        ]
      }
    ],
    faq: [
      { q: 'How can distributors automate purchase order entry from email and PDFs?', a: 'Capture inbound email attachments, extract line items into a structured staging draft, match customer and SKU master data, validate quantities and units of measure, and flag duplicate PO numbers automatically. Uncertain extractions route to an inside-sales exception queue so staff verify every anomaly before an ERP sales order is created.' },
      { q: 'How can a wholesale distributor speed up customer quotes?', a: 'Pull approved customer price lists, current branch inventory levels, and vendor lead times from your ERP to assemble a structured quote draft for the sales rep. Deterministic pricing rules check margins and substitutions first, while authorized staff keep final approval over custom discounts, credit holds, and customer send-off.' },
      { q: 'Can AI integrate with an existing distribution ERP without replacing it?', a: 'Often yes, by working around your current ERP through supported APIs, existing EDI pipes, or controlled file-import staging tables rather than replacing core software. The standalone SPRY AI Blueprint checks your ERP permissions, master-data hygiene, and sandbox access first so you know what connects cleanly before approving any build.' },
      { q: 'What is the difference between EDI and AI order entry?', a: 'EDI remains the right tool for standardized, high-volume trading partners who already transmit clean structured orders. Document extraction covers the long tail of smaller or irregular buyers who send unstructured emails and PDFs, pairing deterministic validation with a human exception queue whenever a SKU, quantity, or price looks uncertain.' },
      { q: 'Does the Blueprint include building the AI system or guarantee savings?', a: 'No. The {assessment} SPRY AI Blueprint is a standalone planning deliverable—no software is built under that fee, and no financial savings or timeline outcomes are guaranteed. You can execute the plan with your own team or vendor, and any implementation with We Keep You Spry is separately scoped and optional.' },
      { q: 'How much do assessment and implementation cost?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed function and is delivered as a self-service plan you own. An eligible bounded SPRY AI Transformation is {install}, with verified Blueprint credit applied under the agreement, while broader multi-branch or custom ERP work is scoped as a SPRY AI Partnership starting {engagement}.' }
    ],
    related: ['ai-for-manufacturing', 'ai-for-freight-brokerage', 'ai-for-private-equity-portfolio-operations', 'pricing', 'ai-assessment'],
    formHeading: 'Discuss your distribution workflows.'
  },
  {
    slug: 'ai-for-manufacturing',
    kind: 'niche',
    nav: 'Manufacturing',
    industryHub: { tag: 'MANUFACTURING', label: 'Manufacturing & machine shops', summary: 'RFQ intake, specification extraction, estimator-assisted quoting from historical jobs and production scheduling support.', cta: 'Explore manufacturing ↗' },
    published: D,
    updated: U,
    title: 'AI for Manufacturing & Machine Shops | We Keep You Spry',
    description: 'AI workflows for manufacturers and machine shops: RFQ intake, estimator-assisted quoting, ERP boundaries, illustrative time math and AI Blueprints.',
    eyebrow: 'FOR MANUFACTURING AND MACHINE SHOPS',
    h1: 'AI automation for manufacturing and machine shops',
    answer: 'AI automation for manufacturing helps machine shops and mid-market producers cut RFQ bottlenecks, organize drawings and specifications, and draft customer status updates while keeping qualified estimators in charge of every price. We Keep You Spry starts with a standalone SPRY AI Blueprint covering one agreed function before any separately scoped implementation.',
    sections: [
      {
        h2: 'Where do manufacturers lose estimator and office capacity?',
        p: [
          'In custom and contract manufacturing, incoming RFQs wait in shared inboxes for an available estimator. Engineering drawings, tolerance notes and customer specifications require manual review, while scheduling updates and customer status checks interrupt production planners all day.',
          'The opportunities below are potential implementation workflows to evaluate—not systems included in the standalone {assessment} SPRY AI Blueprint. Every recommendation depends on your actual ERP, quoting process and drawing formats.'
        ],
        list: {
          items: [
            'Centralized RFQ intake, due-date tracking and specification extraction with missing-data flags.',
            'Estimator-assisted quoting that retrieves comparable approved historical jobs and cost sheets.',
            'Production scheduling conflict surfacing and customer order-status update drafts.'
          ]
        }
      },
      {
        h2: 'How should machine shops set up RFQ preparation and quoting controls?',
        p: [
          'Start with RFQ preparation when the process is repeatable and job history is accessible. Combine deterministic rules for routing and arithmetic with AI extraction for unstructured RFQs and specifications—never use a language model as a standalone costing engine.',
          'You do not need to replace your ERP. Approved ERP exports or APIs can connect historical jobs and cost data to a reviewable quoting workflow while keeping existing pricing and approval controls intact.'
        ],
        list: {
          type: 'ol',
          items: [
            'Map the current RFQ-to-quote process and assign an accountable process owner.',
            'Collect representative, authorized RFQs and baseline RFQs processed and estimator minutes per RFQ.',
            'Check ERP access, job-history data quality, ITAR or customer NDA constraints, and integration limits.',
            'Test a narrow extraction and lookup workflow against known historical quotes and log exceptions.',
            'Require qualified estimator sign-off on every final quote; measure turnaround and rework before expanding.'
          ]
        },
        after: [
          'Key industry control: qualified estimators must verify drawing revisions, tolerances, material grades, machining assumptions and final prices. Never automate safety-critical machine control or unreviewed engineering decisions.'
        ]
      },
      {
        h2: 'How can a manufacturer estimate capacity value on RFQ preparation?',
        p: [
          'Estimate annual capacity value by multiplying annual RFQ volume by estimator minutes saved per RFQ, dividing by 60, and multiplying by loaded hourly cost. Evaluate net benefit separately after deducting implementation, software, oversight and maintenance costs.',
          'The numbers below are hypothetical illustrative inputs—not industry averages, client results or guaranteed savings.'
        ],
        table: {
          head: ['Illustrative input or metric', 'Hypothetical value', 'Notes'],
          rows: [
            ['Annual RFQs prepared', '3,000', 'Illustrative volume for a mid-market shop or manufacturer'],
            ['Estimated minutes saved per RFQ', '30 minutes', 'Intake organization, spec extraction and historical lookup'],
            ['Loaded hourly estimator cost', '$65 / hour', 'Illustrative loaded estimator rate'],
            ['Illustrative annual hours recovered', '1,500 hours', '(3,000 × 30) ÷ 60'],
            ['Gross annual capacity value', '$97,500', 'Capacity value only—not guaranteed cash savings; deduct all build and run costs']
          ]
        }
      },
      {
        h2: 'Who is manufacturing AI automation for, and what should you measure?',
        p: [
          'Built for owners, plant leaders and operations directors at machine shops and manufacturers—typically $10M to $200M in annual revenue, though smaller or larger plants may fit depending on RFQ volume and workflow complexity.',
          'Potential success metrics to baseline before any build include RFQ turnaround time, estimator hours per quote, rework rate and on-time customer status updates. You can also preview a fictional manufacturing Blueprint page by page on our [sample Blueprint preview](/sample-blueprint-manufacturing).'
        ]
      },
      {
        h2: 'How do the SPRY AI Blueprint and optional implementation work?',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, compares buy, configure, build and hybrid options, documents assumptions and delivers your prioritized roadmap within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), and a free revision within one week of delivery if anything is unclear or does not fit your business.',
          'Optional done-for-you implementation is separately scoped: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader multi-plant or custom work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can manufacturers reduce RFQ turnaround time?', a: 'Centralize incoming RFQs out of shared inboxes, extract part specifications, quantities, and due dates automatically, and retrieve comparable approved historical jobs and cost sheets from your records. Estimators start from a clean structured draft with source links and missing-data flags instead of hunting through email attachments before pricing.' },
      { q: 'Can AI quote machining jobs directly from engineering drawings?', a: 'AI can assist with extracting callouts, organizing specification packages, and surfacing comparable past jobs for reference, but it should never act as an unattended costing engine. Geometry, tight tolerances, material grades, tooling wear, and machining assumptions always require qualified estimator sign-off before any customer quote goes out.' },
      { q: 'How can a machine shop automate quoting without replacing its ERP?', a: 'Use approved ERP exports, read-only views, or supported APIs to connect historical job costs, routing times, and customer records to a reviewable quoting workspace. Your existing ERP stays the authoritative system of record for pricing, work orders, and approvals, avoiding a costly rip-and-replace migration.' },
      { q: 'How can manufacturers improve production scheduling with AI?', a: 'Feed validated machine-center capacity, open work-order priorities, tooling constraints, and customer due dates into a reviewable scheduling layer that flags conflicts early and drafts re-sequencing options. Production planners approve every shop-floor schedule change and never hand safety-critical machine control or unreviewed engineering decisions to an automated model.' },
      { q: 'How do I measure ROI on AI quoting?', a: 'Baseline quote turnaround time, estimator minutes per RFQ, revision rework, and win rate on comparable job classes before starting a narrow pilot. Measure the same metrics after go-live, separate recovered estimator capacity from confirmed cash margin, and deduct all software, setup, oversight, and ongoing maintenance costs.' },
      { q: 'Does the Blueprint include building the system or require hiring We Keep You Spry afterward?', a: 'No. The {assessment} SPRY AI Blueprint is a standalone planning deliverable that your own team or IT partner can execute directly with zero obligation to hire us. If you later want done-for-you delivery, an eligible bounded SPRY AI Transformation is {install}, and broader multi-plant work starts {engagement} under SPRY AI Partnership.' }
    ],
    related: ['ai-for-wholesale-distribution', 'ai-for-construction', 'ai-for-private-equity-portfolio-operations', 'pricing', 'ai-assessment'],
    formHeading: 'Discuss your manufacturing workflows.'
  },
  {
    slug: 'ai-for-accounting-cpa-firms',
    kind: 'niche',
    nav: 'Accounting and CPA firms',
    industryHub: { tag: 'ACCOUNTING', label: 'Accounting & CPA firms', summary: 'Client document collection, missing-item reminders, workpaper prep templates and strict confidentiality and CPA-review boundaries.', cta: 'Explore accounting & CPA firms ↗' },
    published: D,
    updated: U,
    title: 'AI Automation for Accounting and CPA Firms | We Keep You Spry',
    description: 'Practical AI workflows for accounting and CPA firms: client document collection, workpaper prep, confidentiality controls and SPRY AI Blueprint planning.',
    eyebrow: 'FOR ACCOUNTING AND CPA FIRMS',
    h1: 'AI automation for accounting and CPA firms',
    answer: 'AI automation for accounting and CPA firms focuses on client document collection, missing-item reminders, workpaper preparation templates and engagement checklists—not autonomous tax filing or accounting judgment. We Keep You Spry delivers a standalone SPRY AI Blueprint for one agreed function with clear confidentiality, vendor and professional-review boundaries before any build.',
    sections: [
      {
        h2: 'Where do CPA firms lose capacity during and outside busy season?',
        p: [
          'Tax, audit and advisory teams spend substantial professional hours chasing missing client source documents, formatting inconsistent files into workpapers and managing review queues that back up during peak season.',
          'The workflows below are potential implementation opportunities to evaluate—not systems included in the standalone {assessment} SPRY AI Blueprint. Suitability depends on your practice management stack, security policies and engagement types.'
        ],
        list: {
          items: [
            'Client document collection checklists, missing-item tracking and approved secure-upload reminders.',
            'Workpaper preparation assistance that extracts source data into reviewable templates and flags discrepancies.',
            'Review checklist tracking and engagement status routing inside your existing practice management system.'
          ]
        }
      },
      {
        h2: 'How should accounting firms set up document collection and workpaper controls?',
        p: [
          'Start with one repeatable service line that has frequent client document requests and measurable administrative delays. Combine deterministic reconciliation rules with controlled document extraction so discrepancies are flagged for an accountant rather than silently filled in.',
          'During tax season, prioritize intake, missing-document tracking and administrative routing rather than introducing untested calculation workflows under peak deadlines.'
        ],
        list: {
          type: 'ol',
          items: [
            'Map the current client-intake or workpaper-prep process and assign a partner or manager owner.',
            'Collect representative, authorized or redacted examples and baseline client files and minutes spent chasing documents.',
            'Verify practice-management access, vendor confidentiality and retention terms, and client-data restrictions.',
            'Test a narrow workflow on known historical files and document every exception.',
            'Require qualified professional review before any client communication, workpaper sign-off or filing.'
          ]
        },
        after: [
          'Advisory boundary: We Keep You Spry provides AI workflow planning and implementation consulting only—never tax advice, accounting advice, audit assurance or regulatory compliance certification. Your licensed CPAs and compliance reviewers retain full responsibility for client confidentiality, workpapers, tax positions and filings; never deploy autonomous tax filing or unreviewed client advice.'
        ]
      },
      {
        h2: 'How can an accounting firm estimate capacity value on client document collection?',
        p: [
          'Estimate annual capacity value by multiplying annual client files by administrative minutes saved per file, dividing by 60, and multiplying by loaded hourly staff cost. Deduct implementation, software, oversight and maintenance costs to evaluate net benefit.',
          'These figures are hypothetical illustrative inputs—not industry averages, client results or guaranteed cash savings.'
        ],
        table: {
          head: ['Illustrative input or metric', 'Hypothetical value', 'Notes'],
          rows: [
            ['Annual client files in scope', '2,000', 'Illustrative engagement volume across tax and advisory'],
            ['Estimated minutes saved per file', '20 minutes', 'Checklist tracking and missing-document follow-up'],
            ['Loaded hourly staff cost', '$50 / hour', 'Illustrative loaded staff/admin rate'],
            ['Illustrative annual hours recovered', '667 hours', '(2,000 × 20) ÷ 60'],
            ['Gross annual capacity value', '$33,333', 'Capacity value only—not guaranteed cash savings; deduct all build and run costs']
          ]
        }
      },
      {
        h2: 'Who is CPA firm AI automation for, and how does control stay with your firm?',
        p: [
          'Built for managing partners, COOs and operations leaders at tax, audit and advisory firms—typically 10 to 150 staff, though smaller or larger firms may fit depending on workflow repetition and software stack.',
          'Potential success metrics to baseline include time spent chasing documents, time to complete client intake and review-queue age. Client files stay in firm-approved systems with role-based access and documented retention.'
        ]
      },
      {
        h2: 'How do the SPRY AI Blueprint and optional implementation work?',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, evaluates existing software before proposing new tools, and delivers your prioritized roadmap within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your firm.',
          'Optional implementation is separately scoped and approved: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader firmwide or multi-system work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can CPA firms automate client document collection?', a: 'Build engagement-specific PBC checklists inside your practice management system, track received versus missing source files automatically, and draft approved client reminders carrying your secure portal upload link. Staff handle client exceptions and extensions directly while eliminating hours of repetitive manual status checks every week during tax and audit season.' },
      { q: 'How can accountants reduce time spent preparing workpapers safely?', a: 'Extract structured fields from authorized client source documents into standardized workpaper templates, then run deterministic reconciliation checks on every total and tie-out. Discrepancies, missing support, and unusual balances are flagged explicitly for a staff accountant or reviewer to resolve rather than letting a language model guess numbers.' },
      { q: 'How do CPA firms use AI without exposing taxpayer or client data?', a: 'Keep work inside firm-approved commercial accounts with documented confidentiality and retention terms, enforce least-privilege role access, and never paste taxpayer files into personal consumer tools. Review client-consent rules—including IRS Section 7216 where applicable—with your counsel before connecting any workflow that touches tax return information.' },
      { q: 'Does We Keep You Spry provide tax, accounting or compliance advice?', a: 'No. We Keep You Spry provides AI workflow planning and implementation consulting only—never tax advice, accounting advice, audit assurance, or regulatory compliance certification. Your licensed CPAs, engagement partners, and legal counsel retain sole responsibility for workpapers, tax positions, professional-standards reviews, client disclosures, and every filed return.' },
      { q: 'Do we have to replace our practice management or tax software?', a: 'No. Replacing core tax or practice-management software right before busy season creates unnecessary operational risk. The standalone SPRY AI Blueprint evaluates the software your firm already pays for first, checking supported APIs, structured exports, and vendor security permissions before proposing any new tool or narrow workflow connection.' },
      { q: 'What does an assessment or implementation cost for an accounting firm?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed function and gives your firm a complete plan you can run internally. Optional done-for-you delivery is priced separately: an eligible bounded SPRY AI Transformation is {install}, with eligible Blueprint credit under the agreement, and custom SPRY AI Partnership starts {engagement}.' }
    ],
    related: ['ai-for-wealth-management', 'ai-for-finance-directors', 'ai-for-msp-it-services', 'pricing', 'ai-assessment'],
    formHeading: 'Discuss your firm workflows.'
  },
  {
    slug: 'ai-for-construction',
    kind: 'niche',
    nav: 'Construction and GCs',
    industryHub: { tag: 'CONSTRUCTION', label: 'Construction & general contractors', summary: 'Bid package extraction, addenda comparison, RFI and submittal tracking and change-order routing with estimator sign-off.', cta: 'Explore construction ↗' },
    published: D,
    updated: U,
    title: 'AI for Construction & Contractors | We Keep You Spry',
    description: 'AI workflows for construction firms and GCs: bid review, RFI and submittal tracking, change orders, illustrative time math and Blueprint planning.',
    eyebrow: 'FOR CONSTRUCTION AND GENERAL CONTRACTORS',
    h1: 'AI automation for construction and general contractors',
    answer: 'AI automation for construction and general contractors reduces the manual effort of reviewing lengthy bid packages, tracking RFIs and submittals, and routing change orders while keeping estimators and project managers responsible for every bid and contract decision. We Keep You Spry starts with a standalone SPRY AI Blueprint for one agreed function.',
    sections: [
      {
        h2: 'Where do commercial contractors lose estimating and PM time?',
        p: [
          'Estimators spend hours combing through dense specifications, drawings and addenda to find scope gaps and deadlines. Once a job is awarded, RFIs, submittals and change orders move across emails, spreadsheets and project-management tools with heavy manual follow-up.',
          'The opportunities below are potential implementation workflows to evaluate—not systems included in the standalone {assessment} SPRY AI Blueprint. Recommendations depend on your project-management software, document structure and approval controls.'
        ],
        list: {
          items: [
            'Bid document extraction, addenda comparison and scope-review checklists for estimators.',
            'RFI and submittal deadline tracking with missing-response alerts and reminder drafts.',
            'Change-order routing, supporting-document organization and project status reporting drafts.'
          ]
        }
      },
      {
        h2: 'How should contractors set up bid package review and document control?',
        p: [
          'Start with a repeatable bid-review or document-control workflow where delays and review effort are measurable—never a safety-critical or autonomous engineering task. Evaluate supported APIs, exports, document permissions and project identifiers in your existing construction management software before proposing a build.',
          'AI can organize specifications, compare addenda and retrieve historical cost references, while qualified estimators approve quantities, labor assumptions, exclusions and final bid pricing.'
        ],
        list: {
          type: 'ol',
          items: [
            'Map the current bid-review or RFI/submittal workflow and assign an accountable owner.',
            'Collect representative, authorized bid packages and baseline packages reviewed and estimator minutes per package.',
            'Check construction-software access, document version control, contract confidentiality and integration limits.',
            'Test a narrow extraction and checklist workflow against completed bids and log exceptions.',
            'Require estimator or project manager sign-off before production writes or external communications.'
          ]
        },
        after: [
          'Key industry control: verify scope, addenda, contractual deadlines and change orders with qualified staff; maintain strict document version control and never use unreviewed AI outputs for structural, engineering or jobsite safety decisions.'
        ]
      },
      {
        h2: 'How can a contractor estimate capacity value on bid package review?',
        p: [
          'Estimate annual capacity value by multiplying annual bid packages reviewed by estimator minutes saved per package, dividing by 60, and multiplying by loaded hourly cost. Model any incremental bids separately using conservative win rates and contribution margin, and deduct all build and operating costs.',
          'These figures are hypothetical illustrative inputs—not industry averages, client results or guaranteed savings.'
        ],
        table: {
          head: ['Illustrative input or metric', 'Hypothetical value', 'Notes'],
          rows: [
            ['Annual bid packages reviewed', '1,000', 'Illustrative volume across commercial estimating'],
            ['Estimated minutes saved per package', '60 minutes', 'Spec extraction, addenda comparison and checklist prep'],
            ['Loaded hourly estimator cost', '$65 / hour', 'Illustrative loaded estimator rate'],
            ['Illustrative annual hours recovered', '1,000 hours', '(1,000 × 60) ÷ 60'],
            ['Gross annual capacity value', '$65,000', 'Capacity value only—not guaranteed cash savings; deduct all build and run costs']
          ]
        }
      },
      {
        h2: 'Who is construction AI automation for, and what should you measure?',
        p: [
          'Built for owners, preconstruction leads and operations directors at commercial contractors and general contractors—typically $10M to $250M in annual revenue, though smaller or larger contractors may fit depending on bid and project volume.',
          'Potential success metrics to baseline include bid review hours per package, RFI response turnaround and count of overdue or unresolved change orders.'
        ]
      },
      {
        h2: 'How do the SPRY AI Blueprint and optional implementation work?',
        p: [
          'The standalone {assessment} SPRY AI Blueprint covers one agreed function, evaluates your current software first, and delivers your prioritized implementation roadmap within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your business.',
          'Optional done-for-you implementation is separately scoped: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader multi-project or custom ERP/PM work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can contractors automate bid package review?', a: 'Extract scope divisions, key submittal dates, and specification references from incoming bid packages, then compare newly issued addenda against base bid documents automatically. The workflow outputs a structured scope-gap and missing-requirement checklist with document citations so estimators spend their time verifying pricing and exclusions instead of skimming hundreds of pages.' },
      { q: 'Can AI help general contractors prepare estimates?', a: 'AI can organize lengthy project specifications, highlight potential scope exclusions, compare addenda revisions, and retrieve comparable historical cost references from approved job files. However, takeoff quantities, labor productivity assumptions, subcontractor bid leveling, bonding rules, and final proposal prices must always be reviewed and approved by a qualified estimator.' },
      { q: 'How can construction companies track RFIs and submittals automatically?', a: 'Connect approved project-management logs to monitor open RFIs, submittal review windows, and approaching contractual notice deadlines automatically. When a response slips or supporting documentation is missing, the workflow flags the project manager and drafts a follow-up reminder for human review before anything goes to an owner, architect, or subcontractor.' },
      { q: 'Can AI integrate with existing construction project management software?', a: 'Often yes, through supported APIs, webhooks, or controlled exports from the construction management platform your teams already use. Before recommending any connection, the standalone SPRY AI Blueprint verifies vendor API permissions, job-number identifiers, contract confidentiality limits, and strict document version control so field and office teams stay aligned.' },
      { q: 'How do contractors calculate ROI on AI estimating workflows?', a: 'Baseline estimator hours per bid package, turnaround time, and revision rework on comparable commercial projects before running a narrow pilot. Deduct all software, setup, training, and maintenance costs from validated capacity gains, and model any extra bids separately using conservative historical win rates and actual gross job margin.' },
      { q: 'Does the Blueprint build the system or guarantee savings?', a: 'No. The {assessment} SPRY AI Blueprint is a standalone planning deliverable for one agreed function—no software is built under that fee and no cost savings or bid-win increases are guaranteed. Implementation is optional and priced separately through an eligible {install} Transformation or custom SPRY AI Partnership starting {engagement}.' }
    ],
    related: ['ai-for-manufacturing', 'ai-for-wholesale-distribution', 'ai-for-property-management', 'pricing', 'ai-assessment'],
    formHeading: 'Discuss your construction workflows.'
  },
  {
    slug: 'ai-for-wealth-management',
    kind: 'niche',
    nav: 'Wealth management and RIAs',
    industryHub: { tag: 'WEALTH MANAGEMENT', label: 'Wealth management & RIAs', summary: 'Sourced advisor meeting preparation, onboarding document checklists and compliance-reviewed administrative workflows.', cta: 'Explore wealth management ↗' },
    published: D,
    updated: U,
    title: 'AI Automation for Wealth Management and RIAs | We Keep You Spry',
    description: 'Practical AI workflows for wealth management firms and RIAs: client meeting prep, onboarding checklists, compliance boundaries and SPRY AI Blueprint planning.',
    eyebrow: 'FOR WEALTH MANAGEMENT AND RIAS',
    h1: 'AI automation for wealth management and RIAs',
    answer: 'AI automation for wealth management firms and RIAs streamlines advisor meeting preparation, onboarding document checklists and internal service-request routing inside firm-approved, compliance-reviewed boundaries. We Keep You Spry delivers a standalone SPRY AI Blueprint for one agreed function—never fiduciary advice, investment recommendations or regulatory compliance certification.',
    sections: [
      {
        h2: 'Where do independent advisory firms lose advisor and associate hours?',
        p: [
          'Advisors and client service associates spend substantial time pulling CRM notes, custodian data and prior action items before client meetings, coordinating account-opening paperwork, and updating CRM records after calls.',
          'The workflows below are potential implementation opportunities to evaluate—not systems included in the standalone {assessment} SPRY AI Blueprint. Every recommendation depends on your CRM, custodian constraints and compliance policies.'
        ],
        list: {
          items: [
            'Sourced client meeting-preparation briefings assembled from approved CRM records and prior notes.',
            'Account onboarding document checklists and missing-item tracking for client service teams.',
            'Internal follow-up drafts and action-item tracking subject to advisor review and firm recordkeeping.'
          ]
        }
      },
      {
        h2: 'How should RIAs set up meeting prep inside compliance boundaries?',
        p: [
          'Start with internal administrative preparation or service-request routing where your chief compliance officer can review and approve the workflow and outcomes are measurable. Check approved CRM integrations and exports first so workflows read or draft records without bypassing access controls.',
          'Never delegate investment recommendations, portfolio allocation decisions or unreviewed client communications to an AI model.'
        ],
        list: {
          type: 'ol',
          items: [
            'Map the current meeting-prep or onboarding process and assign an operations owner and compliance reviewer.',
            'Collect representative, authorized or anonymized examples and baseline client meetings and preparation minutes.',
            'Verify CRM and custodian permissions, books-and-records archiving, privacy rules and vendor terms.',
            'Test a narrow internal briefing workflow against known cases and log every omission or exception.',
            'Require advisor and compliance approval before external communications or CRM writes; measure outcomes before expanding.'
          ]
        },
        after: [
          'Regulatory and fiduciary boundary: We Keep You Spry provides AI workflow planning and implementation consulting only—we are not a registered investment adviser, broker-dealer, fiduciary, legal counsel or compliance certifier. Your firm’s advisors, chief compliance officer and legal counsel remain solely responsible for investment advice, client communications, books-and-records retention and regulatory compliance.'
        ]
      },
      {
        h2: 'How can an RIA estimate capacity value on client meeting preparation?',
        p: [
          'Estimate annual capacity value by multiplying annual client meetings by preparation minutes saved per meeting, dividing by 60, and multiplying by loaded hourly cost. Deduct implementation, software, compliance oversight and maintenance costs; additional advisor capacity does not automatically translate into new AUM or revenue.',
          'These figures are hypothetical illustrative inputs—not industry averages, client results or guaranteed savings.'
        ],
        table: {
          head: ['Illustrative input or metric', 'Hypothetical value', 'Notes'],
          rows: [
            ['Annual client meetings in scope', '2,500', 'Illustrative review volume for a multi-advisor RIA'],
            ['Estimated minutes saved per meeting', '20 minutes', 'Briefing assembly and prior-note synthesis'],
            ['Loaded hourly advisor/associate cost', '$85 / hour', 'Illustrative blended advisory/CSA rate'],
            ['Illustrative annual hours recovered', '833 hours', '(2,500 × 20) ÷ 60'],
            ['Gross annual capacity value', '$70,833', 'Capacity value only—not guaranteed cash savings; deduct all build and run costs']
          ]
        }
      },
      {
        h2: 'Who is wealth-management AI automation for, and what should you measure?',
        p: [
          'Built for founders, COOs and operations leaders at independent advisory firms and RIAs—typically $250M to $5B in AUM, though smaller or larger firms may fit depending on advisor headcount and workflow complexity.',
          'Potential success metrics to baseline include meeting preparation time, onboarding cycle time and advisor administrative hours per week.'
        ]
      },
      {
        h2: 'How do the SPRY AI Blueprint and optional implementation work?',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, evaluates existing CRM and portfolio-tool capabilities first, and delivers your prioritized roadmap within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your firm.',
          'Optional implementation is separately scoped and approved: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader firmwide or multi-system work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can financial advisors automate client meeting preparation safely?', a: 'Pull approved CRM notes, open service tasks, and prior meeting summaries into a structured, source-linked internal briefing packet that flags missing items ahead of each client review. Keep everything strictly inside firm-approved tools with role-based permissions and compliance archiving so advisors prepare faster without exposing client records.' },
      { q: 'How can RIAs streamline client onboarding paperwork?', a: 'Pair structured onboarding checklists with validated field extraction and secure document collection so client service associates see missing forms, signature gaps, and custodian requirements immediately. The workflow prepares draft account-opening packets for staff review, leaving final verification, custodian submission, and client confirmation strictly with authorized firm personnel.' },
      { q: 'Can advisors use AI to draft client follow-ups?', a: 'Only inside firm-approved business tools with documented data-retention settings, books-and-records archiving, and mandatory advisor and compliance review before any message leaves the firm. Never allow an unreviewed model to generate investment recommendations, portfolio allocation changes, performance claims, or client communications that bypass your chief compliance officer’s supervisory process.' },
      { q: 'Does We Keep You Spry provide fiduciary advice or SEC/FINRA compliance certification?', a: 'No. We Keep You Spry provides AI workflow planning and implementation consulting only—we are not a registered investment adviser, broker-dealer, fiduciary, legal counsel, or compliance certifier. Your firm’s advisors, chief compliance officer, and legal counsel retain sole responsibility for fiduciary duties, regulatory approvals, archiving, and all client disclosures.' },
      { q: 'Do we need to replace our CRM to use AI?', a: 'No. Switching CRMs across a multi-advisor RIA is disruptive and rarely necessary for administrative workflows. The standalone SPRY AI Blueprint evaluates your current CRM’s built-in features, supported APIs, exports, and permission controls first so you avoid unnecessary software replacements and build inside the stack your associates already use.' },
      { q: 'How much do the Blueprint and optional implementation cost?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed function and gives your operations and compliance leaders a clear plan you own. Optional implementation is scoped separately: an eligible bounded SPRY AI Transformation is {install}, with eligible Blueprint credit under the agreement, and custom SPRY AI Partnership starts {engagement}.' }
    ],
    related: ['ai-for-accounting-cpa-firms', 'ai-for-private-equity-portfolio-operations', 'ai-for-msp-it-services', 'pricing', 'ai-assessment'],
    formHeading: 'Discuss your advisory operations.'
  },
  {
    slug: 'ai-for-personal-injury-law',
    kind: 'niche',
    nav: 'Personal injury law',
    industryHub: { tag: 'LEGAL', label: 'Personal injury law firms', summary: 'After-hours factual intake routing, medical record organization and attorney-reviewed document prep with clear legal boundaries.', cta: 'Explore personal injury law ↗' },
    published: D,
    updated: U,
    title: 'AI Automation for Personal Injury Law Firms | We Keep You Spry',
    description: 'AI workflows for personal injury law firms: after-hours intake routing, medical record organization, confidentiality rules and Blueprint planning.',
    eyebrow: 'FOR PERSONAL INJURY LAW FIRMS',
    h1: 'AI automation for personal injury law firms',
    answer: 'AI automation for personal injury law firms helps managing attorneys and operations directors speed up intake routing, organize voluminous case records and reduce paralegal administrative load while keeping licensed attorneys in charge of every legal judgment. We Keep You Spry starts with a standalone SPRY AI Blueprint—never legal advice or HIPAA certification.',
    sections: [
      {
        h2: 'Where do personal injury firms lose intake speed and paralegal capacity?',
        p: [
          'Prospective client inquiries arrive outside office hours when intake staff are unavailable. Once a matter opens, medical records, bills and correspondence require hours of chronological organization before paralegals and attorneys can draft demands or prepare case summaries.',
          'The workflows below are potential implementation opportunities to evaluate—not systems built inside the standalone {assessment} SPRY AI Blueprint. Every recommendation depends on your case-management system, privacy policies and state bar rules.'
        ],
        list: {
          items: [
            'Monitored intake routing, approved factual information gathering and consultation scheduling with human escalation.',
            'Medical record organization and source-linked draft chronologies inside firm-approved environments.',
            'Attorney-reviewed document preparation workflows where staff verify every fact and citation.'
          ]
        }
      },
      {
        h2: 'How should personal injury firms set up intake administration and record controls?',
        p: [
          'Start with intake routing and administrative follow-up, where response times are measurable and professional judgment stays clearly with your firm. Use approved scripts for factual information gathering and scheduling, avoid outcome promises, and escalate substantive legal questions immediately to an attorney.',
          'For medical record summaries or demand-letter drafts, require source-linked citations inside approved environments and mandate trained staff and attorney verification of every date, fact, omission and legal assertion.'
        ],
        list: {
          type: 'ol',
          items: [
            'Map the current intake or record-organization process and assign an accountable managing attorney or operations owner.',
            'Collect representative, authorized or redacted examples and baseline intake requests and administrative minutes.',
            'Verify case-management access, confidentiality, medical-record handling terms, vendor BAAs where applicable, and state bar ethics rules.',
            'Test a narrow workflow against known historical matters and log every omission or exception.',
            'Require attorney or authorized staff approval before case acceptance, client communications or legal filings.'
          ]
        },
        after: [
          'Legal and privacy boundary: We Keep You Spry provides AI workflow planning and implementation consulting only—we do not provide legal advice, attorney-client representation, state-bar ethics opinions or HIPAA compliance certification. Your managing attorneys, privacy officer and counsel remain responsible for confidentiality, medical-record safeguards, vendor agreements, legal advice and final case acceptance.'
        ]
      },
      {
        h2: 'How can a personal injury firm estimate capacity value on case intake?',
        p: [
          'Estimate annual capacity value by multiplying annual intake inquiries by administrative minutes saved per inquiry, dividing by 60, and multiplying by loaded hourly staff cost. Estimate any incremental signed-case value separately using conservative conversion and contribution assumptions, and deduct all implementation and software costs.',
          'These figures are hypothetical illustrative inputs—not industry averages, client results or guaranteed savings.'
        ],
        table: {
          head: ['Illustrative input or metric', 'Hypothetical value', 'Notes'],
          rows: [
            ['Annual intake inquiries in scope', '2,000', 'Illustrative annual inquiry volume'],
            ['Estimated minutes saved per inquiry', '15 minutes', 'Structured intake capture, routing and scheduling'],
            ['Loaded hourly intake/admin cost', '$40 / hour', 'Illustrative loaded intake specialist rate'],
            ['Illustrative annual hours recovered', '500 hours', '(2,000 × 15) ÷ 60'],
            ['Gross annual capacity value', '$20,000', 'Capacity value only—not guaranteed cash savings; deduct all build and run costs']
          ]
        }
      },
      {
        h2: 'Who is personal-injury AI automation for, and what should you measure?',
        p: [
          'Built for managing attorneys and law firm operations directors at personal injury firms—typically 5 to 75 staff, though smaller or larger firms may fit depending on intake volume and case-management complexity.',
          'Potential success metrics to baseline include intake response time, completed consultations and record-review preparation hours.'
        ]
      },
      {
        h2: 'How do the SPRY AI Blueprint and optional implementation work?',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, evaluates your existing case-management software first, and delivers your prioritized roadmap within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your firm.',
          'Optional implementation is separately scoped and approved: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader firmwide or custom work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can personal injury law firms automate intake without giving legal advice?', a: 'Restrict automated intake to firm-approved scripts that capture factual incident details, prepare conflict-check information, and offer consultation scheduling slots. Exclude legal opinions, liability assessments, and case-value promises completely, and escalate substantive legal questions, urgent deadlines, and all case-acceptance decisions immediately to a licensed attorney or trained intake lead.' },
      { q: 'Can a law firm use AI for medical record summaries?', a: 'AI can help organize voluminous records into draft chronologies and source-linked summaries inside firm-approved environments with appropriate confidentiality controls and vendor agreements. Because medical omissions and date errors carry serious litigation risk, trained paralegals and supervising attorneys must verify every date, treatment note, bill, and citation against original records.' },
      { q: 'Can AI draft demand letters for personal injury cases?', a: 'It can help assemble verified chronology facts, organize supporting bills, and format initial draft sections inside your firm’s approved workspace so paralegals do not start from a blank page. Licensed attorneys must always review, verify, and approve every factual statement, damage calculation, legal assertion, and final letter before sending.' },
      { q: 'Does We Keep You Spry provide legal advice or HIPAA compliance certification?', a: 'No. We Keep You Spry provides AI workflow planning and implementation consulting only—we do not provide legal advice, attorney-client representation, state-bar ethics opinions, or HIPAA compliance certification. Your managing attorneys, privacy officer, and counsel remain responsible for confidentiality rules, medical-record safeguards, vendor BAAs, and every legal decision.' },
      { q: 'What should a personal injury firm automate first?', a: 'Start with after-hours factual intake capture, structured lead routing, consultation reminders, and missing-document follow-up inside your case-management system. Those workflows have clear response-time baselines, avoid unattended legal judgment, and give your intake team measurable relief while keeping every substantive case evaluation and client representation decision strictly with your attorneys.' },
      { q: 'What do the Blueprint and optional implementation cost?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed function and gives your managing partners a clear implementation plan to execute internally. Optional done-for-you delivery is priced separately: an eligible bounded SPRY AI Transformation is {install}, with eligible Blueprint credit under the agreement, and custom SPRY AI Partnership starts {engagement}.' }
    ],
    related: ['ai-for-accounting-cpa-firms', 'ai-for-insurance-agencies', 'ai-for-msp-it-services', 'pricing', 'ai-assessment'],
    formHeading: 'Discuss your law firm workflows.'
  },
  {
    slug: 'ai-for-freight-brokerage',
    kind: 'niche',
    nav: 'Freight brokerage',
    industryHub: { tag: 'LOGISTICS', label: 'Freight brokerages', summary: 'Inbound email quote extraction, rate-draft prep, carrier verification checklists and shipment status support around your TMS.', cta: 'Explore freight brokerages ↗' },
    published: D,
    updated: U,
    title: 'AI Automation for Freight Brokerages | We Keep You Spry',
    description: 'Explore AI workflows for freight brokerages, including email quote intake, carrier verification and shipment updates in your transportation system.',
    eyebrow: 'FOR FREIGHT BROKERAGES',
    h1: 'AI automation for freight brokerages',
    answer: 'AI automation for freight brokerages cuts repetitive email quote entry, carrier verification checks and routine shipment status updates so reps spend more time covering loads and managing exceptions. We Keep You Spry starts with a standalone SPRY AI Blueprint for one agreed desk workflow before any separately scoped TMS integration.',
    sections: [
      {
        h2: 'Where do freight brokerages lose rep capacity on every load?',
        p: [
          'Shipper quote requests flood crowded inboxes in inconsistent formats, carrier onboarding and fraud checks require verifying multiple sources, and routine check calls and shipment status inquiries interrupt brokers throughout the day.',
          'The opportunities below are potential implementation workflows to evaluate—not systems included in the standalone {assessment} SPRY AI Blueprint. Suitability depends on your TMS, rate-data licensing and verification process.'
        ],
        list: {
          items: [
            'Inbound email quote extraction, lane/equipment validation and broker-reviewed rate drafts.',
            'Carrier verification checklists that flag identity or contact changes for authoritative human review.',
            'Shipment status and check-call workflow support using approved tracking feeds and milestone rules.'
          ]
        }
      },
      {
        h2: 'How should freight brokerages set up quote intake and carrier controls?',
        p: [
          'Start with a high-volume desk workflow such as inbound quote preparation or status updates where validation rules and an exception owner are clear. Check your TMS API, permissions, load identifiers and rate-data licensing before building; controlled file imports can be a practical alternative when APIs are limited.',
          'For carrier fraud prevention, AI can flag inconsistent identities, contact-detail changes and missing compliance checks, but final carrier approval must rely on authoritative verification sources and human review.'
        ],
        list: {
          type: 'ol',
          items: [
            'Map the current quote or tracking workflow and assign a desk operations owner.',
            'Collect representative, authorized quote emails and baseline quote requests and minutes per request.',
            'Check TMS API access, rate-data licensing terms, carrier-verification sources and integration limits.',
            'Test a narrow extraction and validation workflow against known loads and document exceptions.',
            'Require broker approval of rates, carrier selection and external messages; measure outcomes before expanding.'
          ]
        },
        after: [
          'Key industry control: verify carrier identity through authoritative sources, escalate suspicious contact or banking changes immediately, and require broker sign-off on all rates and carrier awards.'
        ]
      },
      {
        h2: 'How can a freight brokerage estimate capacity value on inbound quotes?',
        p: [
          'Estimate annual capacity value by multiplying annual quote requests by minutes saved per request, dividing by 60, and multiplying by loaded hourly cost. Track cost per load, quote response time and net margin separately—gross freight revenue is not profit.',
          'These figures are hypothetical illustrative inputs—not industry averages, client results or guaranteed savings.'
        ],
        table: {
          head: ['Illustrative input or metric', 'Hypothetical value', 'Notes'],
          rows: [
            ['Annual inbound quote requests', '12,000', 'Illustrative volume for an active brokerage desk'],
            ['Estimated minutes saved per quote', '5 minutes', 'Lane extraction, field validation and rate draft prep'],
            ['Loaded hourly broker/ops cost', '$40 / hour', 'Illustrative loaded brokerage ops rate'],
            ['Illustrative annual hours recovered', '1,000 hours', '(12,000 × 5) ÷ 60'],
            ['Gross annual capacity value', '$40,000', 'Capacity value only—not guaranteed cash savings; deduct all build and run costs']
          ]
        }
      },
      {
        h2: 'Who is freight-brokerage AI automation for, and what should you measure?',
        p: [
          'Built for founders and operations leaders at freight brokerages—typically $5M to $200M in gross revenue, though smaller or larger brokerages may fit depending on load volume and TMS setup.',
          'Potential success metrics to baseline include quote turnaround time, administrative minutes per load and verification exceptions resolved.'
        ]
      },
      {
        h2: 'How do the SPRY AI Blueprint and optional implementation work?',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, evaluates your existing TMS first, and delivers your prioritized implementation roadmap within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your brokerage.',
          'Optional implementation is separately scoped: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader multi-office or custom TMS work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can freight brokers automate email quote requests?', a: 'Extract origin, destination, equipment type, weight, commodity, and pickup dates from inbound shipper emails, validate required lane fields, and pull approved internal rate references into a draft quote. Brokers still approve final margin, accessorials, and carrier availability before replying, cutting manual re-keying while protecting load profitability.' },
      { q: 'Can AI help freight brokers prevent carrier fraud?', a: 'AI can flag mismatched MC/DOT details, sudden phone or email domain changes, unexpected banking updates, and incomplete onboarding packets before a load is tendered. Final carrier approval must always rely on authoritative verification databases, direct callbacks to verified numbers, and human sign-off rather than automated clearance.' },
      { q: 'How can a freight brokerage automate shipment tracking and check calls?', a: 'Connect approved ELD, visibility-platform, or milestone tracking feeds to generate clean shipper status drafts at agreed checkpoints automatically. Missing pings, late arrivals, detention triggers, and conflicting location updates route immediately into an operations exception queue so reps spend their calls resolving real transit disruptions instead of routine status checks.' },
      { q: 'Can AI integrate with our transportation management system (TMS)?', a: 'Often yes, through supported TMS APIs, webhooks, or controlled file-import workflows that keep your existing TMS as the system of record. The standalone SPRY AI Blueprint verifies your TMS permissions, load identifiers, and third-party rate-data licensing terms upfront so you avoid unsupported workarounds or vendor-terms violations.' },
      { q: 'How do freight brokers measure automation ROI accurately?', a: 'Track rep minutes per load, shipper quote turnaround time, exception rates, and net brokerage margin on comparable lanes before and after a narrow pilot. Deduct all software, build, and maintenance costs from validated efficiency gains, and never confuse top-line gross freight revenue with net margin or cash profit.' },
      { q: 'What do the Blueprint and optional implementation cost?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed desk function and gives your operations team a self-service plan you own. Optional done-for-you delivery is priced separately: an eligible bounded SPRY AI Transformation is {install}, with eligible Blueprint credit under the agreement, and custom SPRY AI Partnership starts {engagement}.' }
    ],
    related: ['ai-for-wholesale-distribution', 'ai-for-manufacturing', 'ai-for-operations-directors', 'pricing', 'ai-assessment'],
    formHeading: 'Discuss your brokerage workflows.'
  },
  {
    slug: 'ai-for-recruiting-staffing',
    kind: 'niche',
    nav: 'Recruiting and staffing',
    industryHub: { tag: 'STAFFING', label: 'Recruiting & staffing agencies', summary: 'Application organization, interview scheduling, outreach drafts and ATS hygiene with human hiring decisions and bias controls.', cta: 'Explore recruiting & staffing ↗' },
    published: D,
    updated: U,
    title: 'AI for Recruiting & Staffing Firms | We Keep You Spry',
    description: 'AI workflows for recruiting and staffing firms: interview scheduling, ATS administration, bias and privacy controls and Blueprint planning.',
    eyebrow: 'FOR RECRUITING AND STAFFING AGENCIES',
    h1: 'AI automation for recruiting and staffing agencies',
    answer: 'AI automation for recruiting and staffing agencies streamlines application organization, interview scheduling, candidate outreach drafts and ATS hygiene so recruiters spend more time speaking with candidates and clients. We Keep You Spry starts with a standalone SPRY AI Blueprint that keeps human judgment, bias safeguards and candidate privacy intact.',
    sections: [
      {
        h2: 'Where do staffing agencies lose recruiter selling and interviewing time?',
        p: [
          'High application volume buries recruiters in administrative sorting, interview scheduling creates endless calendar back-and-forth, and keeping ATS records and placement reports current consumes hours every week.',
          'The opportunities below are potential implementation workflows to evaluate—not systems included in the standalone {assessment} SPRY AI Blueprint. Suitability depends on your ATS, hiring-compliance requirements and desk model.'
        ],
        list: {
          items: [
            'Application organization and recruiter-reviewed factual summaries.',
            'Candidate outreach drafts and interview scheduling coordination with manual fallback.',
            'ATS workflow hygiene, submission-packet preparation and placement reporting assistance.'
          ]
        }
      },
      {
        h2: 'How should staffing agencies set up candidate admin and hiring safeguards?',
        p: [
          'Start with scheduling, candidate communication drafts or document organization rather than automated hiring decisions. Check supported ATS APIs, candidate consent and data-retention rules before connecting anything, and avoid unapproved scraping or automated candidate disposition changes.',
          'AI can organize job-related factual fields, but screening, ranking and hiring decisions require human oversight, bias evaluation and compliance review under applicable employment laws.'
        ],
        list: {
          type: 'ol',
          items: [
            'Map the current recruiting administration workflow and assign a delivery-team owner.',
            'Collect representative, authorized examples and baseline applications processed and administrative minutes.',
            'Check ATS API access, candidate privacy, accessibility, bias-testing obligations and retention limits.',
            'Test a narrow scheduling or summary workflow against known examples and document exceptions.',
            'Require recruiter approval before ATS disposition updates or external candidate messages.'
          ]
        },
        after: [
          'Key industry control: use human-reviewed, job-related criteria, assess bias and accessibility, protect candidate data and never deploy autonomous candidate rejection or ranking decisions.'
        ]
      },
      {
        h2: 'How can a staffing agency estimate capacity value on candidate admin?',
        p: [
          'Estimate annual capacity value by multiplying annual applications or candidate files by administrative minutes saved per item, dividing by 60, and multiplying by loaded hourly cost. Monitor submission quality and fairness alongside speed, and deduct all implementation and software costs.',
          'These figures are hypothetical illustrative inputs—not industry averages, client results or guaranteed savings.'
        ],
        table: {
          head: ['Illustrative input or metric', 'Hypothetical value', 'Notes'],
          rows: [
            ['Annual candidate items in scope', '10,000', 'Illustrative application and scheduling volume'],
            ['Estimated minutes saved per item', '5 minutes', 'Factual intake organization and scheduling drafts'],
            ['Loaded hourly recruiter/coordinator cost', '$40 / hour', 'Illustrative loaded recruiting coordinator rate'],
            ['Illustrative annual hours recovered', '833 hours', '(10,000 × 5) ÷ 60'],
            ['Gross annual capacity value', '$33,333', 'Capacity value only—not guaranteed cash savings; deduct all build and run costs']
          ]
        }
      },
      {
        h2: 'Who is staffing AI automation for, and what should you measure?',
        p: [
          'Built for founders and delivery leaders at recruiting and staffing agencies—typically 10 to 200 recruiters, though smaller or larger agencies may fit depending on desk volume and ATS complexity.',
          'Potential success metrics to baseline include recruiter administrative hours per week, time to schedule interviews and time to prepare candidate submissions.'
        ]
      },
      {
        h2: 'How do the SPRY AI Blueprint and optional implementation work?',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, evaluates your existing ATS first, and delivers your prioritized implementation roadmap within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your agency.',
          'Optional implementation is separately scoped: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader multi-desk or custom ATS work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can staffing agencies automate recruiting administration?', a: 'Organize incoming applications into consistent structured profiles, extract factual job-related credentials, coordinate interview slots through approved calendar and ATS links, and prepare candidate follow-up drafts for recruiter approval. Recruiters keep control of every screening conversation and client submittal while spending far less time on repetitive ATS data entry.' },
      { q: 'Can AI screen or reject resumes for staffing agencies?', a: 'AI can organize factual job-related information and surface missing profile details, but candidate screening, ranking, and hiring decisions require human oversight, bias evaluation, accessibility checks, and employment-law review. We do not recommend autonomous candidate rejection or unreviewed scoring models that expose your agency and clients to hiring-compliance risk.' },
      { q: 'How can recruiters automate interview scheduling without breaking exceptions?', a: 'Connect approved calendar availability and ATS stage triggers to propose open interview times and send structured confirmation reminders automatically. Keep an immediate human fallback path for panel interviews, time-zone conflicts, reschedules, and accessibility accommodations so candidates never get trapped in a rigid scheduling loop.' },
      { q: 'Can AI integrate with our applicant tracking system (ATS)?', a: 'Often yes, through supported ATS APIs, webhooks, and built-in automation rules rather than fragile browser scraping. Before proposing any connection, the standalone SPRY AI Blueprint verifies your ATS API limits, candidate privacy notices, consent records, and data-retention rules so automated updates never corrupt your system of record.' },
      { q: 'How do staffing agencies measure AI ROI?', a: 'Baseline administrative minutes per application, time to schedule interviews, submittal preparation time, and recruiter selling capacity before running a bounded pilot. Monitor submittal quality, candidate experience, and fairness indicators alongside speed, and deduct all software, setup, compliance-review, and maintenance costs when evaluating net operational benefit.' },
      { q: 'What do the Blueprint and optional implementation cost?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed desk function and can be implemented directly by your own operations team. Optional done-for-you delivery is scoped separately: an eligible bounded SPRY AI Transformation is {install}, with eligible Blueprint credit under the agreement, and custom SPRY AI Partnership starts {engagement}.' }
    ],
    related: ['ai-for-hr-people-operations', 'ai-for-revenue-operations', 'ai-for-msp-it-services', 'pricing', 'ai-assessment'],
    formHeading: 'Discuss your staffing workflows.'
  },
  {
    slug: 'ai-for-msp-it-services',
    kind: 'niche',
    nav: 'MSPs and IT services',
    industryHub: { tag: 'IT SERVICES', label: 'MSPs & IT service providers', summary: 'Help-desk ticket triage, KB matching, client onboarding and tenant-isolated AI service mapping across PSA and RMM stacks.', cta: 'Explore MSPs & IT services ↗' },
    published: D,
    updated: U,
    title: 'AI Automation for MSPs and IT Services | We Keep You Spry',
    description: 'AI workflows for MSPs and IT service providers: ticket triage, tenant isolation controls, PSA and RMM boundaries and Blueprint planning.',
    eyebrow: 'FOR MSPS AND IT SERVICE PROVIDERS',
    h1: 'AI automation for MSPs and IT services',
    answer: 'AI automation for MSPs and IT service providers reduces help-desk ticket triage time, streamlines client onboarding and reporting, and helps leaders evaluate repeatable AI service lines without hiring an internal AI engineering team. We Keep You Spry begins with a standalone SPRY AI Blueprint enforcing strict tenant isolation and least-privilege controls.',
    sections: [
      {
        h2: 'Where do MSPs lose technician capacity and service-expansion momentum?',
        p: [
          'Help-desk technicians spend significant time categorizing repetitive tickets, searching knowledge bases and drafting routine responses, while existing clients increasingly ask for practical AI workflows that an MSP may not have dedicated engineering capacity to scope and deliver.',
          'The opportunities below are potential implementation workflows to evaluate—not systems included in the standalone {assessment} SPRY AI Blueprint. Suitability depends on your PSA, RMM, security posture and client agreements.'
        ],
        list: {
          items: [
            'Help-desk ticket categorization, approved knowledge-base matching and technician-reviewed reply drafts.',
            'Client onboarding checklists, QBR preparation and recurring operational reporting drafts.',
            'Scoped opportunity mapping for repeatable internal or client-facing AI services with clear support boundaries.'
          ]
        }
      },
      {
        h2: 'How should MSPs set up ticket triage and PSA/RMM boundaries?',
        p: [
          'Start internally with help-desk ticket routing or reply drafting so you can measure technician capacity, escalation accuracy and support processes before offering AI services broadly to clients. Use supported PSA and RMM integrations with restricted credentials, starting with read-only or draft workflows rather than unattended privileged actions.',
          'If you expand into client AI services, define client ownership, data boundaries, security review and ongoing support responsibilities in writing before selling.'
        ],
        list: {
          type: 'ol',
          items: [
            'Map the current ticket-triage or onboarding workflow and assign a service-delivery owner.',
            'Collect representative, authorized tickets and baseline ticket volume and triage minutes.',
            'Verify PSA/RMM API permissions, tenant isolation, client consent and security-review requirements.',
            'Test a narrow categorization and reply-draft workflow on historical tickets and log exceptions.',
            'Require technician approval before external replies or privileged changes; track reopens and SLA adherence.'
          ]
        },
        after: [
          'Key industry control: enforce strict tenant isolation, least-privilege credentials and documented client consent; never allow unreviewed privileged commands, credential changes or automated security remediation.'
        ]
      },
      {
        h2: 'How can an MSP estimate capacity value on help-desk ticket triage?',
        p: [
          'Estimate annual capacity value by multiplying annual tickets triaged by minutes saved per ticket, dividing by 60, and multiplying by loaded hourly technician cost. Track escalation accuracy, reopens and SLA performance alongside time saved, and deduct implementation, software, monitoring and support costs.',
          'These figures are hypothetical illustrative inputs—not industry averages, client results or guaranteed savings.'
        ],
        table: {
          head: ['Illustrative input or metric', 'Hypothetical value', 'Notes'],
          rows: [
            ['Annual help-desk tickets in scope', '12,000', 'Illustrative volume for an established MSP desk'],
            ['Estimated minutes saved per ticket', '5 minutes', 'Categorization, KB lookup and draft reply'],
            ['Loaded hourly technician cost', '$45 / hour', 'Illustrative loaded L1/L2 technician rate'],
            ['Illustrative annual hours recovered', '1,000 hours', '(12,000 × 5) ÷ 60'],
            ['Gross annual capacity value', '$45,000', 'Capacity value only—not guaranteed cash savings; deduct all build and run costs']
          ]
        }
      },
      {
        h2: 'Who is MSP AI automation for, and what should you measure?',
        p: [
          'Built for founders, CEOs and service-delivery leaders at managed service providers and IT service firms—typically $2M to $40M in annual revenue, though smaller or larger MSPs may fit depending on ticket volume and client stack.',
          'Potential success metrics to baseline include ticket handling time, escalation accuracy, service delivery capacity and qualified AI project pipeline.'
        ]
      },
      {
        h2: 'How do the SPRY AI Blueprint and optional implementation work?',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, evaluates your existing PSA and RMM capabilities first, and delivers your prioritized implementation roadmap within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your MSP.',
          'Optional implementation is separately scoped: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader multi-tenant or custom partner work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can MSPs automate help desk ticket triage safely?', a: 'Classify incoming tickets by priority and board, match verified internal knowledge-base articles, and prepare draft responses for L1 and L2 technicians inside your PSA’s supported interfaces. Strict tenant isolation, scoped credentials, and mandatory technician approval before external replies or privileged actions protect client environments from cross-tenant leakage.' },
      { q: 'Can AI integrate with PSA and RMM tools?', a: 'Yes, when built through supported PSA and RMM APIs using least-privilege service accounts scoped strictly to approved boards and tenants. Start with read-only lookup, categorization, and draft-reply workflows rather than unattended privileged scripts, credential resets, or automated security remediation that could widen an incident.' },
      { q: 'How can an MSP offer AI services without hiring an internal AI engineering team?', a: 'Prove a repeatable internal service-desk or onboarding workflow first so your delivery team understands failure modes, security review, and support boundaries firsthand. From there, partner on separately scoped client plans and builds with written client ownership, data boundaries, and explicit ongoing support responsibilities before selling.' },
      { q: 'What AI workflows can MSPs pilot for existing customers?', a: 'Practical first pilots for SMB clients include internal SOP and knowledge retrieval, structured email or PDF intake routing, and recurring operational report drafts. Every client workflow must be scoped individually to that customer’s own accounts, data permissions, vendor agreements, and human-approval rules with zero shared cross-client data.' },
      { q: 'How do MSPs measure ROI on help-desk automation?', a: 'Baseline average ticket handling time, first-contact routing accuracy, ticket reopen rates, and SLA adherence on comparable ticket queues before launching a narrow pilot. Measure the same metrics after go-live and deduct software seats, build effort, monitoring, and ongoing knowledge-base maintenance to judge true operational return.' },
      { q: 'What do the Blueprint and optional implementation cost?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed function and gives your service-delivery team a self-service plan you own. Optional done-for-you delivery is priced separately: an eligible bounded SPRY AI Transformation is {install}, with eligible Blueprint credit under the agreement, and custom SPRY AI Partnership starts {engagement}.' }
    ],
    related: ['ai-for-it-leaders', 'ai-for-accounting-cpa-firms', 'ai-for-wealth-management', 'pricing', 'ai-assessment'],
    formHeading: 'Discuss your MSP workflows.'
  }
];

export default INDUSTRIES;

const escapeHtml = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Single source of truth for /industries: every page in INDUSTRIES plus any other
// LANDING page marked with industryHub renders automatically with zero hardcoded counts.
export function industryCards(landingPages = []) {
  const seen = new Set();
  const entries = [];
  for (const page of [...INDUSTRIES, ...landingPages.filter(p => p.industryHub)]) {
    if (seen.has(page.slug)) continue;
    seen.add(page.slug);
    entries.push(page);
  }
  return `<div class="library-grid">${entries.map(p => {
    const hub = typeof p.industryHub === 'object' ? p.industryHub : {};
    const tag = hub.tag || (p.eyebrow || 'INDUSTRY').replace(/^FOR\s+/i, '');
    const label = hub.label || p.nav || p.h1;
    const summary = hub.summary || p.description;
    const cta = hub.cta || `Explore ${(p.nav || p.h1).toLowerCase()} ↗`;
    return `<article class="library-card"><div class="library-card-meta"><span>${escapeHtml(tag)}</span><span>OPERATOR GUIDE</span></div><h3><a href="/${escapeHtml(p.slug)}">${escapeHtml(label)}</a></h3><p>${escapeHtml(summary)}</p><a class="library-card-link" href="/${escapeHtml(p.slug)}">${escapeHtml(cta)}</a></article>`;
  }).join('')}</div>`;
}
