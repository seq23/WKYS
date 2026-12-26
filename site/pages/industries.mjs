// High-priority industry SEO/AEO/GEO landing pages.
// {assessment}, {install} and {engagement} expand to the published prices in site/data.mjs.
import { line } from '../../server/line-sets.mjs';
const D = '2026-12-06';

const INDUSTRIES = [
  {
    slug: 'ai-for-wholesale-distribution',
    kind: 'niche',
    nav: 'Wholesale distribution',
    industryHub: { tag: 'DISTRIBUTION', label: 'Wholesale distribution', summary: 'Purchase order extraction from email and PDFs, ERP-ready sales-order drafts, quote preparation and duplicate-PO controls.', cta: 'Explore wholesale distribution ↗' },
    published: D,
    updated: D,
    title: 'AI Automation for Wholesale Distribution | We Keep You Spry',
    description: 'Practical AI workflows for wholesale distributors: purchase order entry, quote preparation, ERP controls, illustrative time math and the SPRY AI Blueprint.',
    eyebrow: 'FOR WHOLESALE DISTRIBUTION',
    h1: 'AI automation for wholesale distribution',
    answer: 'AI automation for wholesale distribution starts by removing repetitive order entry, quote assembly and exception routing without replacing your existing ERP. We Keep You Spry begins with a standalone SPRY AI Blueprint that maps one agreed function, verifies integration and master-data boundaries, and compares buy, configure, build and hybrid options before any implementation.',
    sections: [
      {
        h2: 'Where wholesale distributors lose operating hours',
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
        h2: 'Practical operator guide: purchase order entry and quoting',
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
        h2: 'Illustrative ROI example: purchase order entry',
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
        h2: 'Who it is for and how control stays with you',
        p: [
          'Built for COOs, operations leaders and owners of established wholesale distributors—typically $10M to $150M in annual revenue, though smaller or larger operations may also fit depending on workflow volume and ERP complexity.',
          'You keep ownership of your ERP, customer pricing, vendor accounts and approval gates. Potential success metrics to baseline include orders processed per hour, minutes per order and quote turnaround time.'
        ]
      },
      {
        h2: 'How the SPRY AI Blueprint and implementation work',
        p: [
          'Start with the standalone {assessment} SPRY AI Blueprint for one agreed business function: prioritized workflow plans with the buy/configure/build/hybrid choice for each, running costs, a daily dashboard and your first 30 days after a setup of about one to two working days, which we aim to deliver within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your business.',
          'Implementation is optional and priced separately: an eligible bounded SPRY AI Transformation is {install} (with eligible Blueprint credit applied under the agreement), and broader multi-team or custom ERP work is scoped as a SPRY AI Partnership {engagement}. You may use the Blueprint with your own team or inquire directly about implementation.'
        ]
      }
    ],
    faq: [
      { q: 'How can distributors automate purchase order entry from email and PDFs?', a: 'Capture email attachments, extract line items, match customer and SKU master data, validate quantities and units of measure, detect duplicate PO numbers, and route exceptions to staff before creating an ERP sales order.' },
      { q: 'How can a wholesale distributor speed up customer quotes?', a: 'Retrieve approved price lists, inventory levels and lead times from the ERP, assemble a draft quote for the rep, and require human approval for discounts, substitutions or credit exceptions.' },
      { q: 'Can AI integrate with an existing distribution ERP without replacing it?', a: 'Often yes, through supported APIs, EDI or controlled file import. The SPRY AI Blueprint evaluates your current ERP permissions, master-data quality and sandbox access before recommending any build.' },
      { q: 'What is the difference between EDI and AI order entry?', a: 'EDI works best for standardized, high-volume trading partners. Document extraction handles less structured email and PDF orders from smaller or irregular buyers. Use EDI where available and route uncertain extractions to an exception queue.' },
      { q: 'Does the Blueprint include building the AI system or guarantee savings?', a: 'No. The {assessment} SPRY AI Blueprint is a '+line('approach_planning_deliverable')+'—no software is built under that fee and no savings are guaranteed. Implementation is separately scoped and optional, and you are never required to hire We Keep You Spry afterward.' },
      { q: 'How much do assessment and implementation cost?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed function. An eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and custom multi-system SPRY AI Partnership starts {engagement}.' }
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
    updated: D,
    title: 'AI for Manufacturing & Machine Shops | We Keep You Spry',
    description: 'AI workflows for manufacturers and machine shops: RFQ intake, estimator-assisted quoting, ERP boundaries, illustrative time math and AI Blueprints.',
    eyebrow: 'FOR MANUFACTURING AND MACHINE SHOPS',
    h1: 'AI automation for manufacturing and machine shops',
    answer: 'AI automation for manufacturing helps machine shops and mid-market producers cut RFQ bottlenecks, organize drawings and specifications, and draft customer status updates while keeping qualified estimators in charge of every price. We Keep You Spry starts with a standalone SPRY AI Blueprint covering one agreed function before any separately scoped implementation.',
    sections: [
      {
        h2: 'Where manufacturers lose estimator and office capacity',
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
        h2: 'Practical operator guide: RFQ preparation and quoting controls',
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
        h2: 'Illustrative ROI example: RFQ preparation',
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
        h2: 'Who it is for and what you measure',
        p: [
          'Built for owners, plant leaders and operations directors at machine shops and manufacturers—typically $10M to $200M in annual revenue, though smaller or larger plants may fit depending on RFQ volume and workflow complexity.',
          'Potential success metrics to baseline before any build include RFQ turnaround time, estimator hours per quote, rework rate and on-time customer status updates. You can also preview a fictional manufacturing Blueprint page by page on our [sample Blueprint preview](/sample-blueprint-manufacturing).'
        ]
      },
      {
        h2: 'How the SPRY AI Blueprint and implementation work',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, compares buy, configure, build and hybrid options, documents assumptions, and gives you a prioritized roadmap. We aim to deliver it within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), and a free revision within one week of delivery if anything is unclear or does not fit your business.',
          'Optional done-for-you implementation is separately scoped: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader multi-plant or custom work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can manufacturers reduce RFQ turnaround time?', a: 'Centralize RFQ intake, extract specifications and due dates, retrieve comparable historical jobs from approved records, and hand estimators a structured draft with source references and missing-data flags.' },
      { q: 'Can AI quote machining jobs directly from engineering drawings?', a: 'AI can assist with extracting specifications and retrieving comparable past jobs, but geometry, tolerances, material costs, tooling and production assumptions require qualified estimator review before any price goes out.' },
      { q: 'How can a machine shop automate quoting without replacing its ERP?', a: 'Use approved ERP exports or supported APIs to connect historical job and cost data to a reviewable quoting workflow while keeping your existing ERP as the system of record.' },
      { q: 'How can manufacturers improve production scheduling with AI?', a: 'Use validated machine capacity, job priorities and due dates to surface scheduling conflicts and draft options for a production planner to approve.' },
      { q: 'How do I measure ROI on AI quoting?', a: 'Track quote turnaround time, estimator hours per quote, rework and win rate on comparable RFQs before and after a controlled pilot, and deduct all implementation and ongoing costs.' },
      { q: 'Does the Blueprint include building the system or require hiring We Keep You Spry afterward?', a: 'No. The {assessment} SPRY AI Blueprint is a '+line('approach_planning_deliverable')+'. You can implement it with your own team or discuss a separately scoped SPRY AI Transformation ({install}) or SPRY AI Partnership ({engagement}).' }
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
    updated: D,
    title: 'AI Automation for Accounting and CPA Firms | We Keep You Spry',
    description: 'Practical AI workflows for accounting and CPA firms: client document collection, workpaper prep, confidentiality controls and SPRY AI Blueprint planning.',
    eyebrow: 'FOR ACCOUNTING AND CPA FIRMS',
    h1: 'AI automation for accounting and CPA firms',
    answer: 'AI automation for accounting and CPA firms focuses on client document collection, missing-item reminders, workpaper preparation templates and engagement checklists—not autonomous tax filing or accounting judgment. We Keep You Spry delivers a standalone SPRY AI Blueprint for one agreed function with clear confidentiality, vendor and professional-review boundaries before any build.',
    sections: [
      {
        h2: 'Where CPA firms lose capacity during and outside busy season',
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
        h2: 'Practical operator guide: document collection and workpaper controls',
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
        h2: 'Illustrative ROI example: client document collection',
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
        h2: 'Who it is for and how control stays with your firm',
        p: [
          'Built for managing partners, COOs and operations leaders at tax, audit and advisory firms—typically 10 to 150 staff, though smaller or larger firms may fit depending on workflow repetition and software stack.',
          'Potential success metrics to baseline include time spent chasing documents, time to complete client intake and review-queue age. Client files stay in firm-approved systems with role-based access and documented retention.'
        ]
      },
      {
        h2: 'How the SPRY AI Blueprint and implementation work',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, evaluates existing software before proposing new tools, and gives you a prioritized roadmap. We aim to deliver it within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your firm.',
          'Optional implementation is separately scoped and approved: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader firmwide or multi-system work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can CPA firms automate client document collection?', a: 'Create engagement-specific checklists, track missing items inside your practice management system, and send approved reminders with secure portal upload links—leaving exceptions and client judgment with your staff.' },
      { q: 'How can accountants reduce time spent preparing workpapers safely?', a: 'Extract source data into reviewable templates, reconcile totals using deterministic checks, and flag discrepancies or missing support for an accountant to resolve rather than letting a model guess.' },
      { q: 'How do CPA firms use AI without exposing taxpayer or client data?', a: 'Use approved vendors with appropriate confidentiality and retention terms, enforce least-privilege access, limit data to the specific task, and never paste sensitive taxpayer files into unapproved consumer AI tools.' },
      { q: 'Does We Keep You Spry provide tax, accounting or compliance advice?', a: 'No. We provide AI workflow advisory and implementation consulting only. All tax positions, accounting judgments, workpaper approvals, professional-standards reviews and client disclosures remain strictly with your licensed professionals and counsel.' },
      { q: 'Do we have to replace our practice management or tax software?', a: 'No. The SPRY AI Blueprint evaluates your existing software first and checks supported integrations, exports and vendor permissions before recommending any new tool.' },
      { q: 'What does an assessment or implementation cost for an accounting firm?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed function. An eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and custom SPRY AI Partnership starts {engagement}.' }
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
    updated: D,
    title: 'AI for Construction & Contractors | We Keep You Spry',
    description: 'AI workflows for construction firms and GCs: bid review, RFI and submittal tracking, change orders, illustrative time math and Blueprint planning.',
    eyebrow: 'FOR CONSTRUCTION AND GENERAL CONTRACTORS',
    h1: 'AI automation for construction and general contractors',
    answer: 'AI automation for construction and general contractors reduces the manual effort of reviewing lengthy bid packages, tracking RFIs and submittals, and routing change orders while keeping estimators and project managers responsible for every bid and contract decision. We Keep You Spry starts with a standalone SPRY AI Blueprint for one agreed function.',
    sections: [
      {
        h2: 'Where commercial contractors lose estimating and PM time',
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
        h2: 'Practical operator guide: bid package review and document control',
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
        h2: 'Illustrative ROI example: bid package review',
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
        h2: 'Who it is for and what you measure',
        p: [
          'Built for owners, preconstruction leads and operations directors at commercial contractors and general contractors—typically $10M to $250M in annual revenue, though smaller or larger contractors may fit depending on bid and project volume.',
          'Potential success metrics to baseline include bid review hours per package, RFI response turnaround and count of overdue or unresolved change orders.'
        ]
      },
      {
        h2: 'How the SPRY AI Blueprint and implementation work',
        p: [
          'The standalone {assessment} SPRY AI Blueprint covers one agreed function, evaluates your current software first, and gives you a prioritized implementation roadmap. We aim to deliver it within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your business.',
          'Optional done-for-you implementation is separately scoped: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader multi-project or custom ERP/PM work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can contractors automate bid package review?', a: 'Extract scope sections, key dates and document references, compare addenda against base specifications, and flag missing requirements in a structured checklist for an estimator to review.' },
      { q: 'Can AI help general contractors prepare estimates?', a: 'It can organize specifications, highlight scope exclusions and surface historical cost references, but quantities, labor assumptions, subcontractor pricing and final bids must be approved by a qualified estimator.' },
      { q: 'How can construction companies track RFIs and submittals automatically?', a: 'Connect approved project records, detect missing responses and approaching contractual deadlines, and draft status reminders for project managers to review and send.' },
      { q: 'Can AI integrate with existing construction project management software?', a: 'Often through supported APIs or controlled exports. The SPRY AI Blueprint checks vendor permissions, project identifiers and document version controls before recommending any integration.' },
      { q: 'How do contractors calculate ROI on AI estimating workflows?', a: 'Measure baseline review hours, bid turnaround and rework on comparable packages, deduct implementation and software costs, and model any incremental bids conservatively using real win rates and contribution margin.' },
      { q: 'Does the Blueprint build the system or guarantee savings?', a: 'No. The {assessment} SPRY AI Blueprint is a '+line('approach_planning_deliverable')+' with no guaranteed savings. Implementation is separately priced and optional.' }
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
    updated: D,
    title: 'AI Automation for Wealth Management and RIAs | We Keep You Spry',
    description: 'Practical AI workflows for wealth management firms and RIAs: client meeting prep, onboarding checklists, compliance boundaries and SPRY AI Blueprint planning.',
    eyebrow: 'FOR WEALTH MANAGEMENT AND RIAS',
    h1: 'AI automation for wealth management and RIAs',
    answer: 'AI automation for wealth management firms and RIAs streamlines advisor meeting preparation, onboarding document checklists and internal service-request routing inside firm-approved, compliance-reviewed boundaries. We Keep You Spry delivers a standalone SPRY AI Blueprint for one agreed function—never fiduciary advice, investment recommendations or regulatory compliance certification.',
    sections: [
      {
        h2: 'Where independent advisory firms lose advisor and associate hours',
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
        h2: 'Practical operator guide: meeting prep and compliance boundaries',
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
        h2: 'Illustrative ROI example: client meeting preparation',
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
        h2: 'Who it is for and what you measure',
        p: [
          'Built for founders, COOs and operations leaders at independent advisory firms and RIAs—typically $250M to $5B in AUM, though smaller or larger firms may fit depending on advisor headcount and workflow complexity.',
          'Potential success metrics to baseline include meeting preparation time, onboarding cycle time and advisor administrative hours per week.'
        ]
      },
      {
        h2: 'How the SPRY AI Blueprint and implementation work',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, evaluates existing CRM and portfolio-tool capabilities first, and gives you a prioritized roadmap. We aim to deliver it within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your firm.',
          'Optional implementation is separately scoped and approved: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader firmwide or multi-system work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can financial advisors automate client meeting preparation safely?', a: 'Assemble approved CRM records, account summaries and prior meeting notes into a sourced internal briefing with missing-information flags for advisor review—using only firm-approved tools and access controls.' },
      { q: 'How can RIAs streamline client onboarding paperwork?', a: 'Use structured onboarding checklists, validated field extraction and secure document collection to prepare draft account-opening packets while authorized staff review and approve every submission.' },
      { q: 'Can advisors use AI to draft client follow-ups?', a: 'Only inside firm-approved tools with proper access restrictions, books-and-records archiving, and mandatory advisor and compliance review before sending. Never delegate investment recommendations to an unreviewed model.' },
      { q: 'Does We Keep You Spry provide fiduciary advice or SEC/FINRA compliance certification?', a: 'No. We provide AI workflow strategy and implementation consulting only. Your firm’s advisors, compliance officer and legal counsel retain sole responsibility for fiduciary duties, regulatory approvals, archiving and client disclosures.' },
      { q: 'Do we need to replace our CRM to use AI?', a: 'No. The SPRY AI Blueprint checks your current CRM’s supported integrations, exports and permissions first so you avoid unnecessary software replacements.' },
      { q: 'How much do the Blueprint and optional implementation cost?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed function. An eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and custom SPRY AI Partnership starts {engagement}.' }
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
    updated: D,
    title: 'AI Automation for Personal Injury Law Firms | We Keep You Spry',
    description: 'AI workflows for personal injury law firms: after-hours intake routing, medical record organization, confidentiality rules and Blueprint planning.',
    eyebrow: 'FOR PERSONAL INJURY LAW FIRMS',
    h1: 'AI automation for personal injury law firms',
    answer: 'AI automation for personal injury law firms helps managing attorneys and operations directors speed up intake routing, organize voluminous case records and reduce paralegal administrative load while keeping licensed attorneys in charge of every legal judgment. We Keep You Spry starts with a standalone SPRY AI Blueprint—never legal advice or HIPAA certification.',
    sections: [
      {
        h2: 'Where personal injury firms lose intake speed and paralegal capacity',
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
        h2: 'Practical operator guide: intake administration and record controls',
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
        h2: 'Illustrative ROI example: case intake administration',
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
        h2: 'Who it is for and what you measure',
        p: [
          'Built for managing attorneys and law firm operations directors at personal injury firms—typically 5 to 75 staff, though smaller or larger firms may fit depending on intake volume and case-management complexity.',
          'Potential success metrics to baseline include intake response time, completed consultations and record-review preparation hours.'
        ]
      },
      {
        h2: 'How the SPRY AI Blueprint and implementation work',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, evaluates your existing case-management software first, and gives you a prioritized roadmap. We aim to deliver it within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your firm.',
          'Optional implementation is separately scoped and approved: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader firmwide or custom work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can personal injury law firms automate intake without giving legal advice?', a: 'Use firm-approved scripts strictly for factual information gathering, conflict-check prep and consultation scheduling; avoid outcome promises and route all substantive questions and case-acceptance decisions to an attorney.' },
      { q: 'Can a law firm use AI for medical record summaries?', a: 'AI can produce draft chronologies and source-linked summaries inside firm-approved environments with appropriate confidentiality safeguards, provided trained staff and attorneys verify every date, fact and omission against the original records.' },
      { q: 'Can AI draft demand letters for personal injury cases?', a: 'It can help organize verified facts and structure draft language, but licensed attorneys must review and approve all evidence, legal assertions and final correspondence.' },
      { q: 'Does We Keep You Spry provide legal advice or HIPAA compliance certification?', a: 'No. We provide AI workflow planning and implementation consulting only. Your firm’s attorneys and compliance counsel are responsible for legal advice, state bar compliance, medical-record privacy rules and vendor BAAs.' },
      { q: 'What should a personal injury firm automate first?', a: 'Start with intake routing, after-hours factual capture and administrative follow-up, where response times are measurable and professional legal judgment stays with your attorneys.' },
      { q: 'What do the Blueprint and optional implementation cost?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed function. An eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and custom SPRY AI Partnership starts {engagement}.' }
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
    updated: D,
    title: 'AI Automation for Freight Brokerages | We Keep You Spry',
    description: 'Explore AI workflows for freight brokerages, including email quote intake, carrier verification and shipment updates in your transportation system.',
    eyebrow: 'FOR FREIGHT BROKERAGES',
    h1: 'AI automation for freight brokerages',
    answer: 'AI automation for freight brokerages cuts repetitive email quote entry, carrier verification checks and routine shipment status updates so reps spend more time covering loads and managing exceptions. We Keep You Spry starts with a standalone SPRY AI Blueprint for one agreed desk workflow before any separately scoped TMS integration.',
    sections: [
      {
        h2: 'Where freight brokerages lose rep capacity on every load',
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
        h2: 'Practical operator guide: quote intake and carrier controls',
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
        h2: 'Illustrative ROI example: inbound quote preparation',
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
        h2: 'Who it is for and what you measure',
        p: [
          'Built for founders and operations leaders at freight brokerages—typically $5M to $200M in gross revenue, though smaller or larger brokerages may fit depending on load volume and TMS setup.',
          'Potential success metrics to baseline include quote turnaround time, administrative minutes per load and verification exceptions resolved.'
        ]
      },
      {
        h2: 'How the SPRY AI Blueprint and implementation work',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, evaluates your existing TMS first, and gives you a prioritized implementation roadmap. We aim to deliver it within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your brokerage.',
          'Optional implementation is separately scoped: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader multi-office or custom TMS work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can freight brokers automate email quote requests?', a: 'Extract origin, destination, equipment type, dates and commodity details from inbound emails, validate required fields, pull approved rate references and prepare a draft quote for a broker to review and send.' },
      { q: 'Can AI help freight brokers prevent carrier fraud?', a: 'It can flag inconsistent identities, unexpected contact or banking changes and missing onboarding checks, but carrier approval must always use authoritative verification sources and human sign-off.' },
      { q: 'How can a freight brokerage automate shipment tracking and check calls?', a: 'Connect approved tracking feeds and milestone rules to draft status updates for shippers and escalate missing, delayed or conflicting location updates to operations staff.' },
      { q: 'Can AI integrate with our transportation management system (TMS)?', a: 'Often through supported TMS APIs or controlled file imports. The SPRY AI Blueprint evaluates your TMS permissions, load identifiers and rate-data licensing before recommending an approach.' },
      { q: 'How do freight brokers measure automation ROI accurately?', a: 'Track staff minutes per load, quote response time, exception rates and net margin on comparable loads, and deduct all build, software and maintenance costs—never equate gross freight revenue with profit.' },
      { q: 'What do the Blueprint and optional implementation cost?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed function. An eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and custom SPRY AI Partnership starts {engagement}.' }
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
    updated: D,
    title: 'AI for Recruiting & Staffing Firms | We Keep You Spry',
    description: 'AI workflows for recruiting and staffing firms: interview scheduling, ATS administration, bias and privacy controls and Blueprint planning.',
    eyebrow: 'FOR RECRUITING AND STAFFING AGENCIES',
    h1: 'AI automation for recruiting and staffing agencies',
    answer: 'AI automation for recruiting and staffing agencies streamlines application organization, interview scheduling, candidate outreach drafts and ATS hygiene so recruiters spend more time speaking with candidates and clients. We Keep You Spry starts with a standalone SPRY AI Blueprint that keeps human judgment, bias safeguards and candidate privacy intact.',
    sections: [
      {
        h2: 'Where staffing agencies lose recruiter selling and interviewing time',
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
        h2: 'Practical operator guide: candidate administration and hiring safeguards',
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
        h2: 'Illustrative ROI example: candidate administration',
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
        h2: 'Who it is for and what you measure',
        p: [
          'Built for founders and delivery leaders at recruiting and staffing agencies—typically 10 to 200 recruiters, though smaller or larger agencies may fit depending on desk volume and ATS complexity.',
          'Potential success metrics to baseline include recruiter administrative hours per week, time to schedule interviews and time to prepare candidate submissions.'
        ]
      },
      {
        h2: 'How the SPRY AI Blueprint and implementation work',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, evaluates your existing ATS first, and gives you a prioritized implementation roadmap. We aim to deliver it within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your agency.',
          'Optional implementation is separately scoped: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader multi-desk or custom ATS work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can staffing agencies automate recruiting administration?', a: 'Organize incoming applications, extract factual job-related fields, coordinate interview slots using approved calendar and ATS connections, and draft candidate communications for recruiter review.' },
      { q: 'Can AI screen or reject resumes for staffing agencies?', a: 'AI can help organize job-related information, but screening and hiring decisions require human oversight, bias evaluation, accessibility checks and legal compliance review. We do not recommend autonomous rejection or ranking.' },
      { q: 'How can recruiters automate interview scheduling without breaking exceptions?', a: 'Connect approved calendar and ATS data to offer available slots and send confirmations while keeping a clear manual fallback for reschedules, panel interviews and candidate exceptions.' },
      { q: 'Can AI integrate with our applicant tracking system (ATS)?', a: 'Often through supported ATS APIs and webhooks. The SPRY AI Blueprint checks vendor permissions, candidate privacy rules and retention limits before recommending any integration.' },
      { q: 'How do staffing agencies measure AI ROI?', a: 'Measure administrative minutes per application, time to schedule interviews, time to submit qualified candidates and recruiter capacity—while monitoring quality and fairness alongside speed.' },
      { q: 'What do the Blueprint and optional implementation cost?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed function. An eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and custom SPRY AI Partnership starts {engagement}.' }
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
    updated: D,
    title: 'AI Automation for MSPs and IT Services | We Keep You Spry',
    description: 'AI workflows for MSPs and IT service providers: ticket triage, tenant isolation controls, PSA and RMM boundaries and Blueprint planning.',
    eyebrow: 'FOR MSPS AND IT SERVICE PROVIDERS',
    h1: 'AI automation for MSPs and IT services',
    answer: 'AI automation for MSPs and IT service providers reduces help-desk ticket triage time, streamlines client onboarding and reporting, and helps leaders evaluate repeatable AI service lines without hiring an internal AI engineering team. We Keep You Spry begins with a standalone SPRY AI Blueprint enforcing strict tenant isolation and least-privilege controls.',
    sections: [
      {
        h2: 'Where MSPs lose technician capacity and service-expansion momentum',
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
        h2: 'Practical operator guide: ticket triage and PSA/RMM boundaries',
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
        h2: 'Illustrative ROI example: help desk ticket triage',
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
        h2: 'Who it is for and what you measure',
        p: [
          'Built for founders, CEOs and service-delivery leaders at managed service providers and IT service firms—typically $2M to $40M in annual revenue, though smaller or larger MSPs may fit depending on ticket volume and client stack.',
          'Potential success metrics to baseline include ticket handling time, escalation accuracy, service delivery capacity and qualified AI project pipeline.'
        ]
      },
      {
        h2: 'How the SPRY AI Blueprint and implementation work',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, evaluates your existing PSA and RMM capabilities first, and gives you a prioritized implementation roadmap. We aim to deliver it within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your MSP.',
          'Optional implementation is separately scoped: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader multi-tenant or custom partner work is scoped as a SPRY AI Partnership {engagement}.'
        ]
      }
    ],
    faq: [
      { q: 'How can MSPs automate help desk ticket triage safely?', a: 'Classify incoming tickets, match approved knowledge-base articles, draft technician-reviewed replies and route exceptions through your PSA’s supported interfaces—keeping tenant data isolated and privileged actions human-approved.' },
      { q: 'Can AI integrate with PSA and RMM tools?', a: 'Yes, through supported integrations and least-privilege credentials. Start with read-only or draft workflows rather than unattended privileged scripts or automated security remediation.' },
      { q: 'How can an MSP offer AI services without hiring an internal AI engineering team?', a: 'Start by proving a repeatable internal workflow, then partner on separately scoped client assessments and builds with explicit client ownership, security review and post-handover support boundaries.' },
      { q: 'What AI workflows can MSPs pilot for existing customers?', a: 'Practical starting points include internal knowledge retrieval, structured document intake and administrative routing—each scoped to the individual customer’s data, permissions and security requirements.' },
      { q: 'How do MSPs measure ROI on help-desk automation?', a: 'Track ticket handling time, escalation accuracy, reopen rates and SLA performance against your baseline, and deduct implementation, licensing, monitoring and maintenance costs.' },
      { q: 'What do the Blueprint and optional implementation cost?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed function. An eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and custom SPRY AI Partnership starts {engagement}.' }
    ],
    related: ['ai-for-it-leaders', 'ai-for-accounting-cpa-firms', 'ai-for-wealth-management', 'pricing', 'ai-assessment'],
    formHeading: 'Discuss your MSP workflows.'
  },
  {
    slug: 'ai-for-medical-practices',
    kind: 'niche',
    nav: 'Medical practices',
    industryHub: { tag: 'HEALTH', label: 'Medical and health practices', summary: 'Scheduling, reminders, intake forms, billing follow-ups and missed-call callbacks, with patient information kept to the minimum and clinical decisions left to your clinicians.', cta: 'Explore medical office workflows ↗' },
    published: '2026-12-26',
    updated: '2026-12-26',
    title: 'AI Automation for Medical Offices | We Keep You Spry',
    description: 'Set up a medical office front desk to run routine work itself: scheduling, reminders, intake forms, billing follow-ups and missed calls, HIPAA-aware.',
    eyebrow: 'FOR MEDICAL AND HEALTH PRACTICES',
    h1: 'Set up your medical office’s front desk to run itself',
    answer: 'A medical office front desk can run its routine work on its own once it is set up: offering appointment times, sending reminders, collecting intake forms, chasing insurance and billing follow-ups and returning missed calls. Your staff keep the exceptions, and every clinical decision stays with your clinicians.',
    sections: [
      {
        h2: 'Where a front desk loses hours and patients',
        p: [
          'The phone rings while someone is checking a patient in. A missed call waits until lunch. Paper forms get typed in twice, and a claim that needs one more detail sits until somebody remembers it.',
          'The workflows below are potential implementation opportunities to evaluate—not systems built inside the standalone {assessment} SPRY AI Blueprint. What fits depends on your practice software, your texting and phone tools and what your privacy officer approves.'
        ],
        list: {
          items: [
            'Scheduling: patients pick from the open times you allow, and anything unusual goes to a person.',
            'Reminders and confirmations sent on your schedule, with cancellations flagged so the slot can be offered again.',
            'Intake forms sent before the visit, with missing fields followed up before the patient arrives.',
            'Insurance and billing follow-ups: a list of what is waiting, on whom and since when, with draft messages for staff to approve.',
            'Missed-call recovery: a short text back with a way to book or ask for a call.'
          ]
        }
      },
      {
        h2: 'How to set it up without putting patient information at risk',
        p: ['Start with one workflow where the work is routine and easy to check, such as missed calls or reminders.'],
        list: {
          type: 'ol',
          items: [
            'Write down the steps your best front-desk person follows today, including when they stop and ask.',
            'List every tool that would see patient information. Use it there only under a signed business associate agreement (BAA) that covers that product and plan.',
            'Send the minimum necessary: often a first name, the appointment time and a number to call back.',
            'Test with made-up records before anything reaches a real patient.',
            'Text only people who agreed to it, honor every STOP, and name the person who checks the exceptions each day.'
          ]
        },
        after: [
          'A BAA-capable tool is not compliant by itself: the agreement has to be signed and access set for each person. No diagnosis, triage, treatment advice or results go out through this automation. Symptoms and clinical questions go to clinical staff, and messages tell patients to call 911 in an emergency.'
        ]
      },
      {
        h2: 'Illustrative ROI example: missed calls and reminder calls',
        p: [
          'Estimate capacity value by multiplying weekly hours spent on calls by the share you expect to hand off, then by loaded hourly staff cost and the weeks you work in a year.',
          'These figures are hypothetical illustrative inputs—not industry averages, client results or guaranteed savings.'
        ],
        table: {
          head: ['Illustrative input or metric', 'Hypothetical value', 'Notes'],
          rows: [
            ['Weekly hours on reminder and callback calls', '8 hours', 'Count your own for two weeks'],
            ['Share handled without a staff call', '50%', 'Illustrative assumption'],
            ['Loaded hourly front-desk cost', '$24 / hour', 'Illustrative loaded rate'],
            ['Illustrative weekly hours freed', '4 hours', '8 × 50%'],
            ['Gross annual capacity value', '$4,800', '4 × $24 × 50 weeks; not cash unless staffing changes, and software, setup and BAA-tier fees are not subtracted']
          ]
        }
      },
      {
        h2: 'Who it is for and what you measure',
        p: [
          'Built for practice owners and office managers in medical, dental, behavioral health, physical therapy, chiropractic, optometry and med spa practices.',
          'Potential success metrics to baseline include missed calls returned the same day, appointments confirmed ahead of time, intake forms complete before arrival and follow-ups still waiting at week’s end.'
        ]
      },
      {
        h2: 'How the SPRY AI Blueprint and implementation work',
        p: [
          'The standalone {assessment} SPRY AI Blueprint maps one agreed function, evaluates your existing practice-management software first, and gives you a prioritized roadmap. We aim to deliver it within 72 hours of receiving your intake answers. Cancel within 24 hours of purchase before delivery for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee), plus a free revision within one week of delivery if anything is unclear or does not fit your practice.',
          'Optional implementation is separately scoped and approved: an eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and broader firmwide or custom work is scoped as a SPRY AI Partnership {engagement}.',
          'Keep patient information out of intake: describe how the work runs, not who your patients are. The Blueprint is planning, not HIPAA certification or legal or medical advice.'
        ]
      }
    ],
    faq: [
      { q: 'Can a medical office front desk really run on its own?', a: 'Routine work can, once it is set up and checked: appointment times, reminders, intake forms, follow-up lists and callbacks. Staff still handle exceptions, upset or unwell patients and anything that needs judgment, and clinicians make every clinical decision.' },
      { q: 'Is AI scheduling and texting HIPAA compliant?', a: 'No tool is compliant on its own. If a vendor handles patient information for you, you need a signed business associate agreement covering that product and plan, access limits, the minimum necessary data and your privacy officer’s approval.' },
      { q: 'Will it give patients medical advice?', a: 'It should not. No diagnosis, triage, treatment advice or results go through the automation; clinical questions go to clinical staff, and messages tell patients to call 911 in an emergency.' },
      { q: 'Do we have to replace our practice software?', a: 'Not by default. The Blueprint looks first at what your current practice-management software already does, then at what to add.' },
      { q: 'What should a practice automate first?', a: 'Missed-call callbacks or appointment reminders: the work repeats, the data needed is small and you can see within weeks whether it helps.' },
      { q: 'What do the Blueprint and optional implementation cost?', a: 'The standalone SPRY AI Blueprint is {assessment} for one agreed function. An eligible bounded SPRY AI Transformation is {install} (eligible Blueprint credit applies under the agreement), and custom SPRY AI Partnership starts {engagement}.' }
    ],
    related: ['ai-for-insurance-agencies', 'ai-for-home-service-companies', 'pricing', 'ai-assessment'],
    formHeading: 'Discuss your practice workflows.'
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
