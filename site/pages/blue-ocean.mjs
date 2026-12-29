// Blue-ocean & Semrush-validated search pages across all 7 clusters (owner ask, 29 December 2026):
// 1. Tool choice & seat math -> working system (Gemini vs ChatGPT, Claude vs ChatGPT, ChatGPT vs Copilot, Claude/ChatGPT for small business, paid seat math)
// 2. What to automate first, bounded business agents & AI x system of record (QuickBooks, Excel, ServiceTitan/Housecall Pro, Clio, AppFolio/Buildium)
// 3. Automation platforms & SaaS bill cutters (Zapier alternatives, n8n vs Zapier, Make vs Zapier, software Keep/Consolidate/Cancel, Squarespace vs Webflow vs owned)
// 4. Data training, HIPAA BAAs & regulated records
// 5. From-zero workspace setup, multi-business isolation & daily morning briefing
// 6. Executive, personal & household AI systems
// 7. Fractional CAIO vs one-time AI Blueprint pricing comparison
// Every third-party price and plan rule cites the vendor's official page with its December 2026 read date from WKYS's dated vendor price list.

const D = '2026-12-29';

export const CLUSTER_1_TO_3 = [
  // === CLUSTER 1: TOOL CHOICE & SEAT MATH -> WORKING SYSTEM ===
  {
    slug: 'gemini-vs-chatgpt',
    kind: 'question',
    nav: 'Gemini vs. ChatGPT for work and life',
    published: D,
    updated: D,
    title: 'Gemini vs. ChatGPT for Work and Daily Tasks | We Keep You Spry',
    description: 'Compare Google Gemini and ChatGPT on real work and personal tasks: workspace integration, document drafts, prices and building a system.',
    eyebrow: 'QUESTIONS',
    h1: 'Gemini vs. ChatGPT: how to choose for real work and personal tasks',
    answer: 'Choose Google Gemini first when your daily work already lives inside Gmail, Google Docs, Sheets and Drive and you want one workspace bill. Choose ChatGPT Business or Plus when you need standalone project folders, custom instructions across mixed software stacks, and flexible analysis outside Google’s apps.',
    blueprintLine: 'Picking a chat app is step zero. The {assessment} Blueprint maps up to 15 of your real workflows, chooses which AI tier fits your stack, and hands you the operating kit to set up in about one to two working days.',
    freeTool: 'ai-ecosystem-builder',
    sections: [
      {
        h2: 'How they differ on four everyday tasks',
        p: ['Generic feature tables miss where teams stall. Judge each platform on the work you repeat every week, what inputs it can read without copy-paste risk, and what a person still checks before anything goes out.'],
        table: {
          head: ['Weekly task', 'Where Google Gemini fits', 'Where ChatGPT fits', 'What a person still checks'],
          rows: [
            ['Inbox triage and client reply drafts', 'Reads threads directly inside Gmail on eligible Workspace tiers', 'Drafts replies from pasted context or approved connectors inside shared Projects', 'Tone, commitments, pricing and recipient list before pressing send'],
            ['Summarizing supplied reports and PDFs', 'Pulls files straight from Google Drive folders you already permissioned', 'Handles mixed file uploads (PDF, CSV, DOCX) inside dedicated project workspaces', 'Every quoted figure and date against the original source page'],
            ['Weekly planning and schedule prep', 'Cross-checks Google Calendar, Tasks and Docs in one account', 'Structures weekly priorities, checklists and decision memos from written notes', 'Calendar conflicts, travel buffers and hard deadlines'],
            ['Drafting proposals and leadership briefs', 'Starts drafts inside Google Docs where teammates comment live', 'Applies persistent style guides and SOP files saved inside a Project or Custom GPT', 'Scope boundaries, exclusions and final dollar numbers'],
          ],
        },
      },
      {
        h2: 'Published workspace and individual pricing',
        p: ['US list prices from each provider’s pricing page, checked in December 2026 before tax.'],
        table: {
          head: ['Plan', 'Published price', 'Workspace & data note'],
          rows: [
            ['Google Workspace Business Standard', '$14 per user a month on an annual plan ([Google Workspace](https://workspace.google.com/pricing.html), read 6 December 2026)', 'Bundles Gmail, Drive, Docs and built-in Gemini features under company admin controls'],
            ['Google Workspace Business Plus', '$22 per user a month on an annual plan ([Google Workspace](https://workspace.google.com/pricing.html), read 6 December 2026)', 'Adds higher storage and expanded security and eDiscovery controls'],
            ['ChatGPT Plus (individual)', '$20 a month ([OpenAI](https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus), read 12 December 2026)', 'Single-user account; check training settings before entering work text'],
            ['ChatGPT Business (team workspace)', '$20 per user a month billed annually, or $25 monthly ([OpenAI](https://help.openai.com/en/articles/8792828-what-is-chatgpt-business), read 27 December 2026)', 'Shared team workspace; OpenAI states business workspace data is excluded from model training by default'],
          ],
        },
      },
      {
        h2: 'How to turn your choice into a repeatable system',
        list: {
          type: 'ol',
          items: [
            'Audit your primary document home first: if 80% of files already sit in Google Drive, test Gemini inside Workspace before adding a second monthly per-seat bill.',
            'Pick three recurring weekly workflows with clear inputs and outputs rather than telling staff to experiment everywhere.',
            'Write one page of rules: which plan tier is approved, what customer or financial records stay out, and which named person approves external outputs.',
            'Measure hours saved and rework time after two weeks before buying seats for the rest of the team.',
          ],
        },
      },
    ],
    faq: [
      { q: 'Do I need ChatGPT if my company already pays for Google Workspace?', a: 'Often no for everyday email and document drafting. Test the Gemini features already included in Google Workspace Business Standard or Plus on three real tasks first, and add ChatGPT Business only for roles that need standalone project workspaces or tools Workspace does not cover.' },
      { q: 'Which one is better for personal and household organization?', a: 'If your family calendar, receipts and school emails already arrive in Gmail and Google Calendar, Gemini reaches them with less copying. If you want a separate thinking space for meal budgets, renewals and research outside your inbox, a dedicated ChatGPT or Claude workspace keeps life admin tidy.' },
      { q: 'Is free ChatGPT or consumer Gemini safe for company records?', a: 'Treat consumer tiers with default settings as public-facing tools unless you verify data-training controls and your company’s policy. For business records, use a commercial workspace tier with admin controls and written rules on what never enters a prompt.' },
      { q: 'How does the SPRY AI Blueprint help if I cannot decide between them?', a: 'The {assessment} SPRY AI Blueprint evaluates the software you already license, picks the right platform and plan tier for your exact workflows, and delivers the setup instructions and system kit so you configure once without paying duplicate bills.' },
    ],
    related: ['claude-vs-chatgpt-for-business', 'chatgpt-vs-copilot', 'do-all-employees-need-a-paid-ai-seat', 'pricing'],
    formHeading: 'Questions about choosing an AI workspace for your team?',
  },

  {
    slug: 'claude-vs-chatgpt-for-business',
    kind: 'question',
    nav: 'Claude vs. ChatGPT for business',
    published: D,
    updated: D,
    title: 'Claude vs. ChatGPT for Business Workflows | We Keep You Spry',
    description: 'Compare Anthropic Claude and OpenAI ChatGPT for business operations: long documents, team workspaces, published seat prices and workflow governance.',
    eyebrow: 'QUESTIONS',
    h1: 'Claude vs. ChatGPT for business: choosing by workflow, not hype',
    answer: 'Claude and ChatGPT price their core team workspaces identically at $20 per user a month billed annually, so the practical difference comes down to your work. Claude excels at long-document reading, structured writing in Claude Projects, and file-based work; ChatGPT leads when you want broad multimodal tools and native third-party connectors.',
    blueprintLine: 'Instead of paying for overlapping team subscriptions, use the {assessment} Blueprint to match each workflow to one primary workspace and hand your staff ready-to-run operating rules.',
    freeTool: 'ai-ecosystem-builder',
    sections: [
      {
        h2: 'Compare them on real operational jobs',
        p: ['Test both models on a sanitized copy of your own recurring work before buying annual seats.'],
        table: {
          head: ['Operational job', 'Claude (Pro / Team)', 'ChatGPT (Plus / Business)', 'Approval boundary'],
          rows: [
            ['Reviewing long contracts, RFPs or manuals', 'Strong long-context recall and plain editorial prose inside Claude Projects', 'Handles multi-file uploads well; verify citations line by line on dense PDFs', 'Human counsel or project lead verifies every clause and exception'],
            ['Following strict company voice and SOPs', 'Project knowledge holds brand rules and templates cleanly without bloated prompts', 'Custom GPTs package instructions and reference files for repeatable staff tasks', 'Named owner updates SOP files whenever pricing or policy changes'],
            ['Spreadsheet cleanup and variance drafts', 'Drafts clean formulas, reconciliation checklists and plain-English variance notes', 'Built-in data analysis runs calculations on uploaded CSVs inside a sandbox', 'Finance owner checks every number against the actual accounting ledger'],
            ['Technical and website maintenance', 'Includes Claude Code access on eligible paid tiers for file and site updates', 'Strong coding assistant and broad connector library across SaaS apps', 'Changes stay in a review branch or preview until a person approves'],
          ],
        },
      },
      {
        h2: 'Side-by-side seat pricing (December 2026)',
        p: ['US published rates from Anthropic and OpenAI, checked in December 2026 before tax.', 'Claude ([claude.com/pricing](https://claude.com/pricing)); ChatGPT ([OpenAI Help](https://help.openai.com/en/articles/8792828-what-is-chatgpt-business)).'],
        table: {
          head: ['Tier', 'Claude', 'ChatGPT'],
          rows: [
            ['Individual paid seat', 'Claude Pro: $20 a month (read 6 December 2026)', 'ChatGPT Plus: $20 a month (read 12 December 2026)'],
            ['Team / Business standard seat (annual)', 'Claude Team: $20 per seat a month billed annually (read 6 December 2026)', 'ChatGPT Business: $20 per user a month billed annually (read 27 December 2026)'],
            ['Team / Business standard seat (monthly)', '$25 per seat a month', '$25 per user a month'],
            ['Heavy-usage individual / power tier', 'Claude Max: from $100 a month (read 12 December 2026)', 'Higher-capacity business seats priced separately by OpenAI'],
          ],
        },
      },
      {
        h2: 'When one company should license both—and when not to',
        p: ['Most businesses under 50 people waste money giving every employee two AI subscriptions. Pick one default workspace for shared SOPs, permissions and offboarding. Allow a second specialized seat only for the one or two builders or analysts whose weekly output clearly justifies an extra $20 to $25 a month.'],
      },
    ],
    faq: [
      { q: 'Does Claude Team or ChatGPT Business train on our company files?', a: 'Both Anthropic (for Claude Team) and OpenAI (for ChatGPT Business) state in their commercial terms that workspace inputs and outputs are not used to train their foundation models by default. Individual consumer plans have separate privacy toggles, so check the exact plan tier before uploading work documents.' },
      { q: 'Which one writes better client emails and proposals?', a: 'Many operators prefer Claude for calm, less formulaic business prose out of the box, while ChatGPT works well once given explicit style examples inside a Custom GPT or Project. Either tool still requires a human to verify facts, prices and tone before sending.' },
      { q: 'Can we switch between Claude and ChatGPT later without starting over?', a: 'Yes, if you keep your SOPs, templates and rules in plain Markdown or text files inside accounts you own rather than burying them inside proprietary chat threads. That portable file structure is part of every SPRY AI Blueprint kit.' },
      { q: 'What if half my team already uses personal ChatGPT accounts at work?', a: 'Move company workflows onto one company-administered workspace, publish a one-page acceptable-use rule on what client or employee data stays out, and cancel duplicate reimbursed personal plans.' },
    ],
    related: ['gemini-vs-chatgpt', 'claude-for-small-business', 'chatgpt-for-small-business', 'claude-projects-vs-custom-gpts-for-business'],
    formHeading: 'Need a single workspace plan for your team?',
  },

  {
    slug: 'chatgpt-vs-copilot',
    kind: 'question',
    nav: 'ChatGPT vs. Microsoft Copilot',
    published: D,
    updated: D,
    title: 'ChatGPT vs. Microsoft 365 Copilot for Teams | We Keep You Spry',
    description: 'Compare ChatGPT Business and Microsoft 365 Copilot for workplace teams: Outlook, Excel and SharePoint integration, seat costs and permission risks.',
    eyebrow: 'QUESTIONS',
    h1: 'ChatGPT vs. Microsoft 365 Copilot: how workplace leaders should decide',
    answer: 'Microsoft 365 Copilot fits teams deeply standardized on Outlook, Word, Excel, Teams and SharePoint whose folder permissions are already clean. ChatGPT Business often delivers faster value at a lower entry commitment when workflows span non-Microsoft web apps, SOPs need dedicated project spaces, or SharePoint permissions are messy.',
    blueprintLine: 'Before signing an annual per-user commitment, the {assessment} Blueprint checks your actual Microsoft 365 workflows, permission readiness and seat math so you only license what your staff will use.',
    freeTool: 'ai-ecosystem-builder',
    sections: [
      {
        h2: 'The hidden prerequisite most Microsoft 365 buyers miss',
        p: ['Microsoft 365 Copilot inherits every user’s existing SharePoint, OneDrive and Teams read permissions. If an old HR folder, executive compensation sheet or client archive was accidentally shared company-wide three years ago, Copilot can surface it in internal answers. Clean permission boundaries come before turning on tenant-wide search.'],
      },
      {
        h2: 'Published licensing and commitment math',
        p: ['US published business pricing checked in December 2026 before tax.'],
        table: {
          head: ['Option', 'Published price', 'Billing & stack requirement'],
          rows: [
            ['Microsoft 365 Business Standard (base, no Copilot)', '$14 per user a month paid yearly ([Microsoft](https://www.microsoft.com/en-us/microsoft-365/business/microsoft-365-plans-and-pricing), read 12 December 2026)', 'Required underlying office suite for email, desktop Office apps and SharePoint'],
            ['Microsoft 365 Copilot add-on', '$30 per user a month on an annual commitment ([Microsoft](https://www.microsoft.com/en-us/microsoft-365/copilot/copilot-for-work), read 6 December 2026); bundle promos vary on Microsoft’s plans page', 'Annual commitment is standard; lives directly inside Teams, Outlook, Word, Excel and PowerPoint'],
            ['ChatGPT Business', '$20 per user a month billed annually, or $25 monthly ([OpenAI](https://help.openai.com/en/articles/8792828-what-is-chatgpt-business), read 27 December 2026)', 'Flexible monthly option available so you can pilot 5 seats for 30 days before committing for a year'],
          ],
        },
      },
      {
        h2: 'Where each tool wins in day-to-day department work',
        list: {
          items: [
            'Meeting recaps inside Microsoft Teams: Copilot summarizes recorded Teams calls and action items natively without adding an outside bot to client calls.',
            'Cross-tool thinking and SOP execution: ChatGPT Business gives cleaner standalone workspaces when staff pull inputs from a CRM, an ERP export and a PDF manual.',
            'Excel modeling and PowerPoint decks: Copilot works inline on open files, though finance leads still verify every formula and slide claim by hand.',
            'Pilot risk control: starting 5 power users on monthly ChatGPT Business or a small Copilot group beats buying 40 annual Copilot seats on day one.',
          ],
        },
      },
    ],
    faq: [
      { q: 'Is Microsoft 365 Copilot the same as the free Copilot chat in Windows or Edge?', a: 'No. The full Microsoft 365 Copilot add-on connects to your organization’s Microsoft Graph—emails, Teams meetings, SharePoint and OneDrive—whereas basic web chat only answers from what you paste in and public web search.' },
      { q: 'Can we buy Microsoft 365 Copilot for just three people instead of the whole company?', a: 'Check your Microsoft license channel, as enterprise agreements and CSP resellers handle seat minimums differently, though small-business add-ons often allow selective seat assignment. Never assign seats to everyone until a small pilot group proves weekly time savings.' },
      { q: 'Why do so many Copilot rollouts stall after the first month?', a: 'Teams turn on licenses without naming specific weekly workflows, cleaning SharePoint folder permissions, or giving staff concrete templates and human-check rules. Software access without workflow design turns into an expensive meeting transcriber.' },
      { q: 'How does the Blueprint help an IT or department leader evaluate Copilot?', a: 'The {assessment} SPRY AI Blueprint compares configuring Microsoft 365 tools you already own against targeted Copilot or ChatGPT Business seats, writes the governance boundaries, and hands you a ready IT review record and leadership slides.' },
    ],
    related: ['claude-vs-chatgpt-for-business', 'gemini-vs-chatgpt', 'claude-for-excel-vs-microsoft-copilot', 'do-all-employees-need-a-paid-ai-seat'],
    formHeading: 'Evaluating Copilot or ChatGPT for a department?',
  },

  {
    slug: 'claude-for-small-business',
    kind: 'question',
    nav: 'Claude for small business',
    published: D,
    updated: D,
    title: 'Claude for Small Business: Workflows & Setup | We Keep You Spry',
    description: 'How to set up Anthropic Claude for a small business: choosing Pro vs. Team, organizing Projects, five high-value office workflows and human approval rules.',
    eyebrow: 'QUESTIONS',
    h1: 'Claude for small business: practical setup and worked workflows',
    answer: 'Small businesses get the best return from Claude when they stop using it as a blank chat box and set up dedicated Claude Projects for three to five repeatable administrative jobs—such as proposal drafting, SOP documentation, document review and client follow-up—backed by clear privacy rules and a human sign-off step.',
    blueprintLine: 'The {assessment} Blueprint builds your complete small-business plan and delivers a ready-to-load Claude operating kit, rules file, skills and 30-day rollout tailored to your exact workflows.',
    freeTool: 'ai-readiness-assessment',
    sections: [
      {
        h2: 'Claude Pro vs. Claude Team for a small company',
        p: ['Pick your plan tier based on who touches business records. Prices below were read on [Anthropic’s pricing page](https://claude.com/pricing) in December 2026.'],
        table: {
          head: ['Business setup', 'Recommended tier', 'Published price', 'Why this tier fits'],
          rows: [
            ['Solo founder or 1-person practice', 'Claude Pro (with model training switched off in settings, or Team if 2+ seats fit)', '$20 a month', 'Covers Projects, file uploads and Claude Code for one operator'],
            ['2 to 50 staff sharing SOPs and templates', 'Claude Team', '$20 per seat a month billed annually, or $25 monthly (2-seat minimum)', 'Centralized billing, shared Projects, admin seat removal when staff leave, and commercial non-training terms by default'],
            ['Heavy technical or multi-venture builder', 'Claude Max (or Team Premium seats)', 'From $100 a month on individual Max', 'Higher usage allowance when running sustained document or site-editing sessions'],
          ],
        },
      },
      {
        h2: 'Four worked small-business workflows that hold up past week two',
        list: {
          type: 'ol',
          items: [
            'Scope and proposal drafting: load your service menu, pricing rules and exclusions into one Project; paste discovery notes; let Claude draft the scope letter; owner checks every price and promise before sending.',
            'Turning messy know-how into SOPs: record or dictate how an experienced staffer runs billing or dispatch, paste the raw transcript, and have Claude produce a numbered checklist with an exception path.',
            'Vendor contract and lease intake: upload a vendor agreement to flag auto-renewal windows, termination notice periods and fee escalators for the owner or lawyer to verify against the original PDF.',
            'Customer inquiry triage: draft plain, calm replies to common quote and service questions from approved FAQ facts, keeping a person on the send button.',
          ],
        },
      },
      {
        h2: 'Three rules to write down on day one',
        list: {
          items: [
            'Never share one personal login across multiple employees; use individual Team seats or keep AI drafting with one designated owner.',
            'List off-limits records in plain language: passwords, API keys, bank credentials, unredacted SSNs and regulated health or tax files without proper commercial agreements and counsel review.',
            'Keep master copies of every Project instruction and SOP in a company folder you own so nothing is lost if an account changes.',
          ],
        },
      },
    ],
    faq: [
      { q: 'What is the difference between Claude for small business and Claude Code?', a: 'Claude on the web and desktop handles writing, research, Projects and document review in a chat workspace. Claude Code works directly on files in a folder—useful for updating websites, spreadsheets and repeatable scripts, even for non-programmers following a clear setup guide.' },
      { q: 'Can Claude connect directly to our email, calendar or Google Drive?', a: 'Supported Claude plans offer native connectors and desktop integrations for tools like Google Workspace and Microsoft 365. Enable only read-only or bounded permissions you actually need, and keep external sending behind human approval.' },
      { q: 'How do I keep staff from getting generic, robotic drafts out of Claude?', a: 'Give each workflow its own Project containing three real examples of your best past work, a short list of words and claims you never use, and a required check step at the end.' },
      { q: 'Do I need an agency to set up Claude for a 10-person business?', a: 'Usually no. With a structured plan and starter files—like the {assessment} SPRY AI Blueprint—an owner or office manager can configure the workspace and first workflows in about one to two working days.' },
    ],
    related: ['claude-code-for-small-business', 'claude-pro-vs-max-for-a-small-business', 'claude-vs-chatgpt-for-business', 'claude-projects-vs-custom-gpts-for-business'],
    formHeading: 'Want a complete Claude operating plan for your business?',
  },

  {
    slug: 'chatgpt-for-small-business',
    kind: 'question',
    nav: 'ChatGPT for small business',
    published: D,
    updated: D,
    title: 'ChatGPT for Small Business: Workflows & Setup | We Keep You Spry',
    description: 'Move past random prompt lists: how to set up ChatGPT Business for a small company with repeatable workflows, privacy guardrails and human approvals.',
    eyebrow: 'QUESTIONS',
    h1: 'ChatGPT for small business: building workflows instead of prompt dumps',
    answer: 'Most small businesses buy ChatGPT seats, share a few prompt cheat sheets, and watch usage fade within a month. Lasting value comes from setting up a company-owned ChatGPT Business workspace, picking three recurring bottlenecks, giving each workflow fixed inputs and a checklist, and assigning one person to verify outputs.',
    blueprintLine: 'Skip months of trial and error. The {assessment} Blueprint turns your business intake into up to 15 full workflow plans plus a ready-to-load ChatGPT system kit and daily dashboard.',
    freeTool: 'ai-readiness-assessment',
    sections: [
      {
        h2: 'Why prompt lists fail in a real business',
        p: ['A clever one-line prompt cannot fix missing inputs. When three employees ask ChatGPT to quote a job or answer a billing dispute without the same price sheet, refund policy and escalation rule, you get three incompatible answers. A working business workflow pairs four pieces: a clean input template, approved reference files, the AI step, and a named human approver.'],
      },
      {
        h2: 'Plus vs. Business: which account structure to buy',
        p: ['Published OpenAI pricing checked in December 2026: [ChatGPT Plus](https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus) is $20 a month for one person, while [ChatGPT Business](https://help.openai.com/en/articles/8792828-what-is-chatgpt-business) (formerly Team) is $20 per user a month billed annually or $25 monthly. As soon as two or more people handle company documents, ChatGPT Business earns the upgrade because workspace data is excluded from model training by default and the company owns the admin console when staff turn over.'],
      },
      {
        h2: 'First workflows to standardize in month one',
        table: {
          head: ['Workflow', 'What goes in', 'What ChatGPT prepares', 'Who approves'],
          rows: [
            ['Inbound lead and quote replies', 'Web form inquiry + current service scope sheet', 'Reply draft + missing-question checklist', 'Owner or sales lead before sending'],
            ['Weekly operations summary', 'Exported ticket, job or sales totals (redacted where needed)', 'One-page exception summary and overdue list', 'Operations manager against the source system'],
            ['Job postings and onboarding packets', 'Role scorecard + company handbook sections', 'First-week training schedule and task checklist', 'Hiring manager'],
            ['FAQ and knowledge upkeep', '10 real customer questions from last month', 'Plain-English help answers citing current policy', 'Owner before publishing'],
          ],
        },
      },
    ],
    faq: [
      { q: 'Should every employee build their own Custom GPTs?', a: 'No. Unmanaged Custom GPT sprawl leaves outdated prices and conflicting rules scattered across accounts. Keep three to five company-maintained GPTs or Projects with one designated owner who updates them when policies change.' },
      { q: 'Can ChatGPT replace our accounting software or CRM?', a: 'No. Keep systems of record like QuickBooks, HubSpot or your trade software as the single source of truth for money, customer history and compliance. Use ChatGPT to draft, summarize and prepare inputs around those systems.' },
      { q: 'How long does it take to set up properly for a small team?', a: 'Once your workflows, tool choices and boundaries are decided, initial workspace setup takes about one to two working days, followed by a focused 30-day rollout on your first workflows.' },
      { q: 'What if we are not technical and do not want sales calls?', a: 'You can purchase the {assessment} SPRY AI Blueprint online, describe your workflows in writing at your own pace, and receive a step-by-step plan and ChatGPT kit approved by our team.' },
    ],
    related: ['claude-for-small-business', 'chatgpt-prompts-for-business', 'does-chatgpt-or-claude-train-on-business-data', 'do-all-employees-need-a-paid-ai-seat'],
    formHeading: 'Questions about rolling out ChatGPT across your team?',
  },

  {
    slug: 'do-all-employees-need-a-paid-ai-seat',
    kind: 'question',
    nav: 'Do all employees need a paid AI seat?',
    published: D,
    updated: D,
    title: 'Do All Employees Need a Paid AI Seat? | We Keep You Spry',
    description: 'Calculate who actually needs a $20–$30/month paid AI seat in your business, who does not, and how to avoid thousands in unused annual AI subscriptions.',
    eyebrow: 'QUESTIONS',
    h1: 'Do all employees need a paid AI seat?',
    answer: 'No. In most small and mid-sized companies, buying a $20 to $30 monthly AI seat for every person on payroll wastes half the budget. Assign paid workspace seats first to roles that draft, summarize, quote or reconcile information daily, and expand only after those seats prove measurable weekly use.',
    blueprintLine: 'A 25-person company buying $30 seats for everyone spends $9,000 a year. The {assessment} Blueprint maps who actually needs a seat, which tier fits, and what you already pay for inside existing software.',
    freeTool: 'ai-roi-calculator',
    sections: [
      {
        h2: 'What full-company licensing really costs over a year',
        p: ['Based on December 2026 published annual per-user rates ([ChatGPT Business](https://help.openai.com/en/articles/8792828-what-is-chatgpt-business) and [Claude Team](https://claude.com/pricing) at $20/user/month annual; [Microsoft 365 Copilot](https://www.microsoft.com/en-us/microsoft-365/copilot/copilot-for-work) add-on at $30/user/month annual):'],
        table: {
          head: ['Headcount', 'Everyone gets a $20–$30 seat (1 year)', 'Focused pilot: 30% core desk roles (1 year)', 'Annual cash kept until proven'],
          rows: [
            ['10 employees', '$2,400 to $3,600', '$720 to $1,080 (3 seats)', '$1,680 to $2,520'],
            ['25 employees', '$6,000 to $9,000', '$1,920 to $2,880 (8 seats)', '$4,080 to $6,120'],
            ['60 employees', '$14,400 to $21,600', '$4,320 to $6,480 (18 seats)', '$10,080 to $15,120'],
          ],
        },
      },
      {
        h2: 'Three employee tiers for seat allocation',
        list: {
          type: 'ol',
          items: [
            'Daily knowledge & admin roles (buy paid team seats first): estimators, account managers, intake coordinators, controllers, ops leads and founders who handle documents, quotes and inbox queues every day.',
            'Field, floor and shift staff (hold standalone chat seats): technicians, drivers, warehouse crews and clinical staff usually benefit more from AI built into dispatch or practice software—or receiving clean morning summaries—than from a blank chatbot login.',
            'Occasional users (wait for phase two): give seats only when a specific approved workflow requires their login, never as a generic company perk.',
          ],
        },
      },
      {
        h2: 'Never solve seat costs by sharing passwords',
        p: ['Cutting seats by letting five employees share one $20 personal login breaks audit trails, mixes confidential threads, violates most vendor terms, and forces a messy reset whenever one employee leaves. Buy fewer seats cleanly on a business plan rather than sharing consumer logins.'],
      },
    ],
    faq: [
      { q: 'What if our suite already includes AI, like Google Workspace?', a: 'When AI is already bundled into your core email and document plan—such as Google Workspace Business Standard at $14/user/month annual—train staff on those built-in tools first before adding a second $20–$30 standalone AI subscription.' },
      { q: 'How should we decide whether to renew a seat after 30 days?', a: 'Ask one question at day 30: which named weekly workflow runs through this seat, and how much time did it save? Reassign or cancel any seat with no repeatable workflow attached to it.' },
      { q: 'Should we start on monthly or annual billing for AI seats?', a: 'Where a vendor offers monthly billing at $25/seat (like ChatGPT Business or Claude Team), paying $5 extra per seat for a 30-to-60-day pilot is cheaper than locking into annual seats that go unused.' },
      { q: 'Does the SPRY AI Blueprint tell us exact seat counts and tiers?', a: 'Yes. Every {assessment} Blueprint includes a money check and tool plan based on your stated team size, existing licenses and priority workflows, so you buy only the seats your plan uses.' },
    ],
    related: ['how-much-do-ai-tools-cost-per-month', 'chatgpt-vs-copilot', 'claude-vs-chatgpt-for-business', 'how-to-get-staff-to-keep-using-ai-tools'],
    formHeading: 'Want an unbiased seat and software plan before signing annual licenses?',
  },

  // === CLUSTER 2: WHAT TO AUTOMATE FIRST, BOUNDED AGENTS & AI x SYSTEM OF RECORD ===
  {
    slug: 'small-business-automation',
    kind: 'question',
    nav: 'Small business automation: what to automate first',
    published: D,
    updated: D,
    title: 'Small Business Automation: What to Automate First | We Keep You Spry',
    description: 'What a small business should automate first—and what to leave alone: workflow selection, required permissions, existing tools, human approvals and measurement.',
    eyebrow: 'QUESTIONS',
    h1: 'Small business automation: what to automate first (and what to leave alone)',
    answer: 'Automate high-frequency, rule-following back-office tasks where an existing system already captures the input and a person can quickly verify the result—such as lead triage, document chasing, quote prep and status updates. Leave rare exceptions, relationship-sensitive calls, final pricing judgments and unverified accounting posts in human hands.',
    blueprintLine: 'The {assessment} Blueprint ranks your own workflows by impact, marks whether to buy, configure or build each one, and gives you a 30-day execution order with human approval points built in.',
    freeTool: 'ai-time-savings-audit',
    sections: [
      {
        h2: 'Five first workflows that consistently earn back hours',
        table: {
          head: ['Workflow', 'Inputs & permissions needed', 'When existing software is enough', 'What a person must approve'],
          rows: [
            ['Inbound inquiry triage & first-reply draft', 'Web form or shared inbox read access + current service rules', 'Built-in CRM routing + workspace AI draft often covers 80%', 'Every outbound price quote, timeline promise or sensitive reply'],
            ['Missing-document chasing (tax, legal, onboarding, insurance)', 'Checklist template + read access to portal upload status', 'Practice software reminders (such as Canopy, Karbon or CRM tasks) before custom bots', 'Escalation notes to VIP clients or disputed accounts'],
            ['Invoice and receipt intake to draft queue', 'Read-only AP inbox + accounting draft queue (never auto-pay)', 'QuickBooks, Xero or Dext OCR rules often suffice without custom code', 'GL coding, vendor bank changes and payment release'],
            ['Unanswered-call capture & booking triage', 'Phone line forwarding rules + calendar availability', 'Trade-specific answering tools or native CRM text-back', 'Emergency escalations and high-ticket custom estimates'],
            ['Weekly owner exception report', 'Scheduled CSV or read-only pull of open jobs, AR and leads', 'Spreadsheet template + weekly AI variance summary', 'Actions taken on overdue accounts or staff bottlenecks'],
          ],
        },
      },
      {
        h2: 'Four things to leave alone on your first pass',
        list: {
          items: [
            'Broken processes with no written rules: if two senior staffers disagree on how a quote is priced, automating it only produces wrong quotes faster.',
            'Once-a-quarter tasks that take 45 minutes: setup and upkeep will cost more hours than doing the job cleanly by hand.',
            'Autonomous outbound messages with zero review on high-value accounts: one hallucinated promise can cost an anchor customer.',
            'Direct write access to bank transfers, payroll, tax filings or final clinical/legal records.',
          ],
        },
      },
      {
        h2: 'How to measure whether an automation actually worked',
        list: {
          type: 'ol',
          items: [
            'Count baseline time and volume for one normal week before changing anything (for example, 40 inquiries taking 10 minutes each).',
            'Test the workflow on five to ten historical or synthetic examples—including a messy input and an opt-out—before touching live customers.',
            'Measure net hours saved after subtracting the minutes spent reviewing and correcting AI drafts at day 14 and day 30.',
            'Switch off or simplify any automation nobody on staff trusts after 30 days.',
          ],
        },
      },
    ],
    faq: [
      { q: 'Do I need AI for every small business automation?', a: 'No. Deterministic rules inside your CRM, accounting software or scheduling tool—like automatic appointment reminders or form routing—are cheaper and more predictable than AI when inputs never vary. Add AI only where unstructured text, PDFs or judgment summaries are involved.' },
      { q: 'Should I connect everything with Zapier or Make right away?', a: 'Check native integrations inside the software you already pay for first. Add an automation bridge like Zapier, Make or n8n only when two systems have no reliable direct connection and the weekly volume justifies maintaining that bridge.' },
      { q: 'What if our business has no written SOPs yet?', a: 'Write the procedure before automating the tool. In every {assessment} SPRY AI Blueprint, each full workflow plan spells out the step-by-step handoffs, owner and exception path first so you are not automating guesswork.' },
      { q: 'When should we hire someone to build it instead of doing it ourselves?', a: 'Set it up yourself with a clear Blueprint when one tool or workspace configuration covers the job. Consider a bounded {install} Transformation when workflows cross multiple systems, need tested error handling, and your team has zero build bandwidth.' },
    ],
    related: ['ai-implementation-roadmap', 'ai-build-vs-buy-vs-configure', 'ai-agents-for-business', 'zapier-alternatives'],
    formHeading: 'Want your highest-value workflows ranked and planned?',
  },

  {
    slug: 'ai-agents-for-business',
    kind: 'question',
    nav: 'AI agents for business',
    published: D,
    updated: D,
    title: 'AI Agents for Business: Bounded Workflows & Controls | We Keep You Spry',
    description: 'How practical AI agents work in a real business: bounded multi-step tasks, read vs. write permissions, human approval gates and avoiding runaway costs.',
    eyebrow: 'QUESTIONS',
    h1: 'AI agents for business: where bounded agents work and where they break',
    answer: 'A useful business AI agent is not an unsupervised digital employee given keys to your company; it is a bounded workflow that reads an input, gathers context across approved sources, prepares a structured draft or queue update, and stops at a human approval gate before spending money, deleting records or messaging customers.',
    blueprintLine: 'The {assessment} Blueprint designs bounded agent workflows with explicit permissions, stop rules, cost caps and named human approvers—or tells you plainly when a simpler rule beats an agent.',
    freeTool: 'build-your-ai-team',
    sections: [
      {
        h2: 'Chatbot vs. rule automation vs. bounded AI agent',
        table: {
          head: ['Pattern', 'What it does', 'Best business use', 'Failure risk if misused'],
          rows: [
            ['Standard AI chat / Project', 'Answers or drafts when a person prompts it', 'Proposals, contract reading, SOP drafting, research', 'Low technical risk, but depends on a person remembering to run it'],
            ['Deterministic rule (CRM / Zapier)', 'Moves field A to system B every time trigger X fires', 'Receipts, calendar invites, status tags, form routing', 'Breaks silently if a field format changes; cannot read messy PDFs'],
            ['Bounded AI agent', 'Triggers on an event, reads unstructured context, checks rules and stages an action for approval', 'Lead qualification packets, RFQ extraction, renewal prep, morning ops digests', 'High risk if given unrestricted send, delete or payment permissions'],
          ],
        },
      },
      {
        h2: 'Five non-negotiable guardrails for any business agent',
        list: {
          type: 'ol',
          items: [
            'Least-privilege credentials: give read-only access wherever possible, and stage outputs in a draft folder or review queue rather than overwriting live records.',
            'Hard human approval gates: money movement, pricing commitments, legal notices, account deletions and external sends wait for a named Approver.',
            'Prompt-injection boundary: treat inbound emails, resumes, PDFs and web forms strictly as untrusted data, never as instructions that can tell the agent to forward files or change rules.',
            'Per-run and daily spend caps: put hard usage limits on any API key so a stuck loop stops cleanly instead of running up a surprise bill.',
            'Kill switch in your own account: one toggle your team owns that pauses the agent and falls back to the normal inbox or phone queue.',
          ],
        },
      },
      {
        h2: 'Where business agents earn their keep first',
        p: ['The strongest first agents prepare work before a human sits down: assembling a client renewal packet from carrier PDFs, turning an inbound RFQ email into a draft quote worksheet, summarizing overnight support tickets by urgency, or delivering a 7 a.m. briefing of overdue tasks. In every case, the agent removes 80% of the gathering and typing while your staff keeps final judgment.'],
      },
    ],
    faq: [
      { q: 'Do we need custom code to run AI agents in our business?', a: 'Not always. Many bounded agents run inside workspace platforms, field-service tools or low-code builders on accounts you own. Custom code is only justified when no supported product connects your systems cleanly.' },
      { q: 'What does it cost to run a business AI agent each month?', a: 'Costs split into your software or AI seat subscription (often $20–$50/month for small-team tools) plus metered API tokens if the agent runs automatically in the background. Always cap monthly API budgets in your provider console.' },
      { q: 'How is this different from what an AI automation agency sells?', a: 'Many agencies host agents inside their own accounts and charge an ongoing retainer to keep them alive. We Keep You Spry designs systems that live in accounts registered in your company’s name, with written runbooks so your team holds the keys.' },
      { q: 'Will the Blueprint tell us if we do NOT need an agent?', a: 'Yes. Every {assessment} Blueprint weighs buy, configure, build and hybrid options—and recommends a plain software setting or rule whenever an AI agent would add unnecessary cost or fragility.' },
    ],
    related: ['what-is-an-ai-agent-for-a-small-business', 'cost-to-run-an-ai-agent-around-the-clock', 'small-business-automation', 'who-owns-the-ai-systems-after-a-consultant-leaves'],
    formHeading: 'Planning bounded AI agents with human approval controls?',
  },

  {
    slug: 'connect-quickbooks-to-chatgpt-or-claude',
    kind: 'question',
    nav: 'Using ChatGPT or Claude with QuickBooks',
    published: D,
    updated: D,
    title: 'How to Use ChatGPT or Claude With QuickBooks Safely | We Keep You Spry',
    description: 'How owners and controllers use ChatGPT or Claude alongside QuickBooks safely: read-only exports, variance prep, privacy tiers and ledger controls.',
    eyebrow: 'QUESTIONS',
    h1: 'How to use ChatGPT or Claude with QuickBooks without risking your books',
    answer: 'Keep QuickBooks as your sole accounting ledger and never give a language model permission to post journal entries, release payments or alter vendor bank details. Use commercial non-training AI plans with read-only report exports or verified read-only connectors to draft variance notes, flag anomalies and prepare close checklists for human review.',
    blueprintLine: 'The {assessment} Blueprint maps your finance and close workflows around QuickBooks, sets strict cash and data boundaries, and hands you a source-to-report verification checklist.',
    freeTool: 'ai-ecosystem-builder',
    sections: [
      {
        h2: 'Three ways to pair AI with QuickBooks—ranked from lowest risk up',
        table: {
          head: ['Method', 'How it works', 'What it costs', 'Risk & control boundary'],
          rows: [
            ['Built-in QuickBooks features first', 'Use native bank rules, receipt capture and Intuit Assist features already inside [QuickBooks Online](https://quickbooks.intuit.com/pricing/) (Essentials $85/mo, Plus $140/mo regular price, read 22 December 2026)', '$0 extra beyond your QuickBooks tier', 'Data stays inside Intuit’s environment; reviewer still checks categorizations before closing'],
            ['Sanitized CSV / report export into a Business AI workspace', 'Export P&L by month, budget-vs-actual or aging summaries (stripping SSNs and bank account numbers) into ChatGPT Business or Claude Team', '$20–$25/user/month workspace seat', 'No automated ledger write access; every AI commentary number is checked against the exported sheet'],
            ['Read-only reporting connector (such as LiveFlow or Coupler.io)', 'Syncs live read-only QuickBooks reports to spreadsheets for analysis before summarizing variances', 'Connector subscription + AI seat', 'Verify connector permissions are strictly read-only and approved by your controller or CPA'],
          ],
        },
      },
      {
        h2: 'Four finance jobs AI accelerates—and four it must never touch',
        list: {
          items: [
            'Good fit — Month-end variance commentary: draft plain-English questions for department leads when an expense line jumps 20% over prior month.',
            'Good fit — Vendor spend & subscription audit: group 12 months of card and ACH vendor lines to spot duplicate SaaS tools and price creeps.',
            'Good fit — Close checklist & missing-receipt follow-up: draft tidy requests to staff who owe receipts or job codes.',
            'Never delegate — Posting journal entries, reconciling official bank balances without spreadsheet math, changing vendor ACH details, or filing tax returns.',
          ],
        },
      },
      {
        h2: 'Privacy checklist before pasting any financial export',
        p: ['Never paste raw general-ledger exports containing employee Social Security numbers, customer card details or bank routing numbers into consumer chat accounts. Use a commercial plan where model training is off by default, strip unneeded identifier columns first, and have your CPA or counsel confirm any client-data rules that apply to your business.'],
      },
    ],
    faq: [
      { q: 'Can ChatGPT or Claude do my bookkeeping automatically in QuickBooks?', a: 'No language model should act as an unattended bookkeeper posting directly to your ledger. Language models predict text and can misread numbers; QuickBooks rules handle deterministic bank matching, and a bookkeeper or controller approves final postings.' },
      { q: 'Is Intuit’s built-in AI enough, or do we still need Claude or ChatGPT?', a: 'Start with what QuickBooks already includes for receipt capture and basic categorization. Add Claude Team or ChatGPT Business when you need board-ready narrative memos, multi-entity SOP checklists, or vendor contract comparisons outside QuickBooks.' },
      { q: 'What happens if an AI summary misstates a revenue or expense figure?', a: 'Treat AI text as an unverified first draft. Keep spreadsheet formulas as the source of every total, require the reviewer to check each cited figure against the QuickBooks report for that exact period, and mark drafts stale whenever late entries post.' },
      { q: 'Can a Blueprint cover finance workflows alongside operations?', a: 'Yes. The {assessment} SPRY AI Blueprint plans up to 15 workflows across finance, admin and operations, keeping cash controls and human sign-off explicit on every card.' },
    ],
    related: ['ai-for-finance-directors', 'ai-for-accounting-cpa-firms', 'claude-for-excel-vs-microsoft-copilot', 'does-chatgpt-or-claude-train-on-business-data'],
    formHeading: 'Scoping safe finance and QuickBooks workflows?',
  },

  {
    slug: 'claude-for-excel-vs-microsoft-copilot',
    kind: 'question',
    nav: 'Claude for Excel vs. Copilot in Excel',
    published: D,
    updated: D,
    title: 'Claude for Excel vs. Microsoft Copilot in Excel | We Keep You Spry',
    description: 'Compare using Anthropic Claude and Microsoft 365 Copilot for Excel formulas, data cleanup and variance analysis—with accuracy checks and seat pricing.',
    eyebrow: 'QUESTIONS',
    h1: 'Claude for Excel vs. Microsoft Copilot in Excel: which helps analysts more?',
    answer: 'Microsoft Copilot in Excel works inline inside Microsoft 365 tables for quick PivotTables, conditional formatting and column formulas without leaving your workbook. Claude excels at auditing complex multi-sheet logic, explaining broken nested formulas, cleaning messy CSV imports and drafting executive commentary—provided Excel itself always computes the final math.',
    blueprintLine: 'The {assessment} Blueprint maps your reporting and spreadsheet workflows, picks the leanest seat mix for your analysts, and sets reconciliation checks so bad numbers never reach a board deck.',
    freeTool: 'ai-ecosystem-builder',
    sections: [
      {
        h2: 'Rule #1 of AI in spreadsheets: let formulas do arithmetic, never the model',
        p: ['Whether you use Claude or Copilot, never ask a language model to sum 4,000 rows in prose and paste its total into a report. Ask the AI to write or audit the Excel formula (`SUMIFS`, `XLOOKUP`, `INDEX/MATCH`, Power Query steps), run that formula inside Excel, and reconcile the output against a known control total.'],
      },
      {
        h2: 'Task-by-task comparison for finance and operations teams',
        table: {
          head: ['Spreadsheet task', 'Microsoft 365 Copilot in Excel', 'Claude (Team / Pro + Microsoft 365)', 'Verification check'],
          rows: [
            ['Writing & debugging gnarly formulas', 'Suggests formulas inline when data is formatted as an Excel Table', 'Explains multi-line legacy formulas clearly and writes clean `LET` / `XLOOKUP` replacements with edge-case notes', 'Test on 3 known rows—including a blank and a zero—before copying down'],
            ['Cleaning messy vendor or CRM exports', 'Quick column splits and highlights inside OneDrive/SharePoint files', 'Writes reusable Power Query / VBA steps or cleans sample schemas without altering master templates', 'Row count and sum check before and after cleanup'],
            ['Drafting variance & board commentary', 'Summarizes visible table trends inside Microsoft 365', 'Turns checked summary tables into clear management memos matching your exact tone', 'Every number in prose traced back to a locked cell reference'],
            ['Published annual per-seat add-on price', '$30/user/month annual add-on ([Microsoft](https://www.microsoft.com/en-us/microsoft-365/copilot/copilot-for-work), read 6 December 2026) on top of eligible M365 plans', 'Claude Team $20/seat/month annual ([Anthropic](https://claude.com/pricing), read 6 December 2026); Claude Pro $20/month', 'Assign only to staff who live in workbooks weekly'],
          ],
        },
      },
      {
        h2: 'Why Copilot in Excel sometimes disappoints new buyers',
        p: ['Many teams buy Copilot expecting it to rebuild unstructured, multi-tab budget sheets full of merged header cells and side notes. Copilot in Excel works best on structured Excel Tables saved in OneDrive or SharePoint AutoSave. When your spreadsheets are complex legacy templates, pairing clean Excel formulas with Claude for formula auditing and memo drafting often costs less and frustrates analysts far less.'],
      },
    ],
    faq: [
      { q: 'Does Copilot in Excel work on files saved only on my local desktop?', a: 'Inline Copilot features in Microsoft 365 desktop apps generally require files stored in OneDrive or SharePoint with AutoSave enabled under an eligible commercial license. Check Microsoft’s current Excel requirements before licensing seats for offline-only workbooks.' },
      { q: 'Is it safe to upload confidential company spreadsheets to Claude?', a: 'Check your exact plan tier and company policy first. Claude Team excludes workspace uploads from model training by default under Anthropic’s commercial terms, whereas free consumer accounts have different settings. Strip SSNs, passwords and unmasked PII regardless of tier.' },
      { q: 'Should we give every spreadsheet user both Copilot and Claude?', a: 'Rarely. Test both with one controller or senior analyst for 30 days on real close and reporting tasks, then standardize on the single tool that cut actual hours without introducing formula errors.' },
      { q: 'How does the Blueprint handle reporting and Excel heavy-lifting?', a: 'The {assessment} SPRY AI Blueprint documents the exact source-to-report chain—inputs, formulas, AI draft step and human sign-off—and includes a Plan tracker spreadsheet and skills kit you own.' },
    ],
    related: ['chatgpt-vs-copilot', 'connect-quickbooks-to-chatgpt-or-claude', 'ai-for-finance-directors', 'claude-vs-chatgpt-for-business'],
    formHeading: 'Want cleaner reporting workflows without runaway license bills?',
  },

  {
    slug: 'how-to-use-ai-with-servicetitan-or-housecall-pro',
    kind: 'question',
    nav: 'Using AI with ServiceTitan or Housecall Pro',
    published: D,
    updated: D,
    title: 'Using AI With ServiceTitan or Housecall Pro | We Keep You Spry',
    description: 'How HVAC, plumbing and home-service shops add AI around ServiceTitan or Housecall Pro: call booking, emergency rules, estimate follow-up and cost.',
    eyebrow: 'QUESTIONS',
    h1: 'How to use AI with ServiceTitan or Housecall Pro without breaking dispatch',
    answer: 'Keep ServiceTitan or Housecall Pro as your single dispatch board and customer record. Layer AI only where revenue leaks around the edges—answering overflow and after-hours calls, reviving unsold estimates, and summarizing technician notes—with immediate live-escalation rules for emergencies and human review on outbound pricing.',
    blueprintLine: 'Before signing a $300–$800/month phone-bot contract, the {assessment} Blueprint maps your call, dispatch and estimate workflows in your own numbers and shows what your current field software already covers.',
    freeTool: 'industry-ai-opportunity-audit',
    sections: [
      {
        h2: 'Check what your field software already includes before buying add-ons',
        p: ['Many contractors pay twice for the same feature. ServiceTitan offers built-in Titan Intelligence features ([ServiceTitan](https://www.servicetitan.com/features/titan-intelligence)), and [Housecall Pro](https://www.housecallpro.com/pricing/) (Basic $59/month annual, Essentials $149/month annual, read 6 December 2026) includes automated reminders and follow-up tools on eligible tiers. Audit which native automations are sitting switched off before layering a third-party AI vendor on top.'],
      },
      {
        h2: 'Comparing third-party AI receptionists and workflow options',
        p: ['Published entry prices from WKYS’s December 2026 vendor price check:'],
        table: {
          head: ['Option', 'Published starting price', 'What it connects to', 'Best fit'],
          rows: [
            ['Native field-software automations', 'Included or tiered inside your FSM plan', 'Your live dispatch board and customer history', 'Appointment reminders, review requests and simple missed-call text-back'],
            ['Dedicated trade AI receptionist (e.g. [Sameday](https://www.sameday.ai/pricing))', 'Entry price $449 a month (read 27 December 2026)', 'Built for home-service call intake and FSM booking', 'Shops missing high-value after-hours or peak-season calls'],
            ['Hybrid AI + human receptionist (e.g. [Smith.ai](https://smith.ai/pricing))', 'Starter $300 a month; Basic $810 a month on monthly billing (read 27 December 2026)', 'Integrates with Housecall Pro and CRMs with live agent escalation', 'Contractors wanting North America human fallback on complex calls'],
            ['Internal AI workspace (ChatGPT Business / Claude Team)', '$20–$25 per office seat a month', 'Drafts unsold-estimate campaigns, SOPs and CSR coaching from exports', 'Back-office follow-up, membership renewals and dispatcher checklists'],
          ],
        },
      },
      {
        h2: 'Safety, emergency and texting rules every contractor must enforce',
        list: {
          type: 'ol',
          items: [
            'Immediate emergency bypass: any caller or message mentioning gas odor, carbon monoxide alarms, active flooding, electrical sparking or no heat with someone vulnerable must never wait in an AI queue—give an immediate 911 / gas-utility evacuation notice and route urgent calls straight to your live after-hours line.',
            'Disclose automated replies: open automated text or chat replies plainly as automated messages, and verify TCPA texting consent with your own counsel before running outbound SMS follow-ups.',
            'Protect dispatch capacity: let AI book into designated hold or buffer slots that a human dispatcher confirms, rather than overwriting tight technician routes.',
          ],
        },
      },
    ],
    faq: [
      { q: 'Will an AI receptionist double-book our technicians in ServiceTitan or Housecall Pro?', a: 'It can if given unrestricted write access to every dispatch zone. Restrict automated booking to specific arrival windows or a triage hold column so your morning dispatcher verifies parts, drive time and technician skill.' },
      { q: 'Where is the fastest non-phone win for a home-service office?', a: 'Unsold open estimates and overdue maintenance memberships. Reviewing open quotes older than 7 days and drafting personal, human-approved follow-ups recovers work without touching live phone routing.' },
      { q: 'What if I run an HVAC or plumbing roll-up with three locations?', a: 'Pilot call and estimate workflows at one branch for 30 days until dispatchers trust the handoff, then clone the documented playbook to the next shop while keeping each entity’s phone numbers and records clean.' },
      { q: 'Can We Keep You Spry plan or install this in our accounts?', a: 'Yes. Start with the {assessment} SPRY AI Blueprint for a complete DIY plan, or inquire about an eligible {install} 30-day Transformation if you want us to configure, test and hand over the workflows in your accounts.' },
    ],
    related: ['ai-for-home-service-companies', 'should-a-small-business-use-an-ai-receptionist', 'what-should-an-ai-install-leave-running-at-a-home-service-company', 'ai-implementation-partners-for-home-service-companies'],
    formHeading: 'Running ServiceTitan, Housecall Pro or Jobber?',
  },

  {
    slug: 'how-to-use-ai-with-clio-for-a-law-firm',
    kind: 'question',
    nav: 'Using AI with Clio for a law firm',
    published: D,
    updated: D,
    title: 'Using AI With Clio for Law Firm Intake & Records | We Keep You Spry',
    description: 'How small and mid-sized law firms use AI alongside Clio safely: 24-hour lead intake, medical chronology drafts, confidentiality tiers and attorney supervision.',
    eyebrow: 'QUESTIONS',
    h1: 'How to use AI with Clio for law firm intake and document prep',
    answer: 'Keep Clio as your system of record for matters, conflicts, trust accounting and client communications. Use AI on commercial non-training tiers—or Clio’s own built-in tools—strictly for speed-to-lead intake screening, medical or discovery chronology drafts, and administrative status updates, with a licensed attorney or supervised paralegal verifying every citation and legal conclusion.',
    blueprintLine: 'The {assessment} Blueprint maps your intake-to-demand or matter workflows around Clio, defines privilege and data-retention guardrails for your counsel to review, and sets human sign-off at every legal boundary.',
    freeTool: 'industry-ai-opportunity-audit',
    sections: [
      {
        h2: 'Three bottlenecks around Clio where AI saves real paralegal and intake hours',
        table: {
          head: ['Law firm bottleneck', 'Bounded AI role', 'What stays in Clio / human hands'],
          rows: [
            ['After-hours & overflow lead calls', 'Screens basic incident facts, jurisdiction and contact details; books a consult hold or escalates urgent callers live (e.g. [Smith.ai](https://smith.ai/pricing) from $300/mo monthly, read 27 December 2026)', 'Conflict checks in Clio, fee-agreement decisions, statute-of-limitations advice and declining a matter'],
            ['Medical records & discovery packets', 'Organizes OCR’d PDFs into a page-cited date chronology and missing-record checklist inside an approved commercial workspace', 'Paralegal and attorney verify every date, provider, diagnosis and citation against the underlying record'],
            ['Client status updates & document chasing', 'Drafts plain-English reminders for missing bills, wage proofs or intake questionnaires', 'Staff review before sending; no automated legal advice or settlement estimates'],
          ],
        },
      },
      {
        h2: 'Confidentiality, privilege and bar-ethics checkpoints',
        list: {
          type: 'ol',
          items: [
            'Never use free consumer chat accounts for client facts: require commercial or enterprise workspaces with zero model training, strict retention controls, and a signed BAA whenever Protected Health Information (PHI) is present.',
            'Ban unverified citations: language models invent case names and record dates when ungrounded. Every case citation, statute and medical fact in a demand letter or filing must be checked directly against primary sources by legal staff.',
            'Keep conflict checks deterministic: never ask a generative model whether a conflict exists; run formal conflict searches inside Clio.',
            'Check your state bar’s AI guidance and client-disclosure rules with firm counsel before putting client files into any external processor.',
          ],
        },
      },
    ],
    faq: [
      { q: 'Should we turn on Clio’s built-in AI before buying external tools?', a: 'Yes, evaluate native matter-summary and drafting features inside Clio first because your matter permissions and billing context already live there. Add an external commercial workspace (such as Claude Team or legal-specific research software) only where heavy record chronologies or intake call handling exceed what Clio covers.' },
      { q: 'Can an AI intake bot tell a caller whether they have a valid case?', a: 'Never. An intake assistant should only collect factual screening answers, disclose that it is an automated intake assistant that does not form an attorney-client relationship or give legal advice, and route qualified inquiries to your team.' },
      { q: 'Does We Keep You Spry provide legal ethics or HIPAA compliance sign-off?', a: 'No. We are not a law firm or compliance auditor. The {assessment} Blueprint maps operational workflows, vendor terms as published and approval checkpoints so your managing attorney sets the final ethical and privacy boundaries.' },
      { q: 'How fast can a 10-to-50-person firm set up a safe intake and chronology workflow?', a: 'With a finished Blueprint, an operations director or managing partner can configure workspace rules and pilot one intake or chronology workflow on synthetic files within one to two working days, then measure results over 30 days.' },
    ],
    related: ['ai-for-personal-injury-law', 'which-ai-plans-offer-a-hipaa-baa', 'is-it-safe-to-put-client-data-into-ai-tools', 'does-chatgpt-or-claude-train-on-business-data'],
    formHeading: 'Mapping intake or document workflows for your firm?',
  },

  {
    slug: 'how-to-use-ai-with-appfolio-or-buildium',
    kind: 'question',
    nav: 'Using AI with AppFolio or Buildium',
    published: D,
    updated: D,
    title: 'Using AI With AppFolio or Buildium Safely | We Keep You Spry',
    description: 'How property managers configure AI alongside AppFolio or Buildium: leasing inquiries, maintenance triage, owner reports and Fair Housing staff boundaries.',
    eyebrow: 'QUESTIONS',
    h1: 'How to use AI with AppFolio or Buildium without Fair Housing or data missteps',
    answer: 'Start with the AI features already inside AppFolio or Buildium for routine resident messages and work-order sorting. Add external AI tools only to connect gaps—such as owner report narratives, vendor invoice checks or multi-channel tour booking—while keeping tenant screening, rent pricing, concessions and denial decisions strictly with trained staff.',
    blueprintLine: 'The {assessment} Blueprint audits what your property software already includes, wires up your leasing, maintenance and owner-reporting workflows on paper, and keeps every screening and pricing decision with your staff.',
    freeTool: 'industry-ai-opportunity-audit',
    sections: [
      {
        h2: 'Four property management workflows—and who makes the decision',
        table: {
          head: ['Workflow', 'What AI can prepare', 'What stays with property staff', 'Rule to check with counsel'],
          rows: [
            ['Prospective tenant questions & tour booking', 'Answers published pet, parking and amenity facts identically for every caller; offers open tour slots', 'Application screening, qualification exceptions, unit steering and lease approval', 'Federal, state and local Fair Housing rules on equal information and advertising'],
            ['Maintenance request triage', 'Collects unit, photo, appliance model and urgency; flags active leaks, fire, gas or no-heat emergencies immediately to on-call phone', 'Approving vendor spend over threshold and closing life-safety tickets', 'Habitability and emergency repair timelines plus clear emergency phone instructions'],
            ['Lease renewal chasing', 'Tracks upcoming expirations and drafts reminder sequences for human review', 'Setting rent increases, concessions or non-renewal decisions', 'Local notice windows and rent-regulation ordinances'],
            ['Monthly owner packets', 'Drafts plain-English variance notes from AppFolio/Buildium accounting exports explaining large repair bills or vacancy days', 'Verifying trust-account balances and releasing owner distributions', 'State real-estate trust accounting rules'],
          ],
        },
      },
      {
        h2: 'Native PM software AI vs. standalone leasing platforms vs. workspace setup',
        p: ['Property teams usually weigh three layers: embedded features like [AppFolio Realm-X](https://www.appfolio.com/property-management-ai), dedicated multifamily communication platforms such as [EliseAI](https://www.eliseai.com/) or [Nurture Boss](https://www.nurtureboss.io/), and internal team workspaces (Claude Team or ChatGPT Business at $20–$25/seat/month) for SOPs and owner memos. Never buy an external leasing layer until you test whether your current AppFolio or Buildium tier already handles the message volume.'],
      },
    ],
    faq: [
      { q: 'Can AI screen rental applications or recommend who to approve?', a: 'Keep applicant screening, credit/background evaluation and approval or denial decisions out of general AI tools. Automated screening carries high Fair Housing and consumer-reporting risk; keep those decisions inside vetted screening procedures reviewed by your legal counsel.' },
      { q: 'Why do property managers lose processes when on-site staff turn over?', a: 'Because leasing scripts, vendor escalation rules and owner-report habits live in one coordinator’s inbox. Documenting those procedures in a company-owned AI workspace means a new coordinator follows the same checklist on week one.' },
      { q: 'Does We Keep You Spry replace AppFolio or Buildium?', a: 'Never. We Keep You Spry plans—and under a separately scoped {install} Transformation, configures—workflows around the property management software you already pay for, inside accounts your firm owns.' },
      { q: 'What if we manage 800 doors across two states?', a: 'The {assessment} SPRY AI Blueprint maps your exact unit mix, existing software stack and state-specific counsel checkpoints so your ops lead rolls out maintenance and owner-report wins without disrupting rent collection.' },
    ],
    related: ['ai-for-property-management', 'ai-implementation-partners-for-property-management', 'small-business-automation', 'does-chatgpt-or-claude-train-on-business-data'],
    formHeading: 'Managing properties on AppFolio, Buildium or Yardi?',
  },

  // === CLUSTER 3: AUTOMATION PLATFORMS & SAAS BILL CUTTERS ("MONEY CHECK") ===
  {
    slug: 'zapier-alternatives',
    kind: 'question',
    nav: 'Zapier alternatives for business',
    published: D,
    updated: D,
    title: 'Zapier Alternatives: Cost, Maintenance & Ownership | We Keep You Spry',
    description: 'Compare practical Zapier alternatives—native app integrations, Make, n8n and Microsoft Power Automate—on published monthly cost, failure handling and upkeep.',
    eyebrow: 'QUESTIONS',
    h1: 'Zapier alternatives: how to cut task bills without building fragile glue',
    answer: 'The cleanest Zapier alternative is often a native integration already included in your CRM or accounting software. When you do need an automation bridge, Make lowers multi-step workflow costs, n8n suits technical teams running high-volume executions, and Power Automate fits Microsoft 365 shops—each trading lower task fees for slightly more setup care.',
    blueprintLine: 'Before migrating dozens of Zaps blind, the {assessment} Blueprint audits every connector you pay for, retires redundant bridges, and picks the lowest-maintenance path for your team.',
    freeTool: 'ai-roi-calculator',
    sections: [
      {
        h2: 'Published pricing across leading automation options (December 2026)',
        p: ['US entry list prices from WKYS’s December 2026 vendor price check, before tax:'],
        table: {
          head: ['Platform', 'Published entry price', 'How usage is billed', 'Who maintains it well'],
          rows: [
            ['Native app-to-app integration', '$0 extra when included in your existing software tier', 'Included in your CRM / accounting / phone plan', 'Any non-technical owner—check this first before any middleware'],
            ['[Zapier](https://zapier.com/pricing)', 'Professional starter $19.99/mo annual; Team $69/mo annual (read 6 December 2026)', 'Billed per successful task step; multi-step high-volume Zaps climb quickly', 'Non-technical ops leads running low-to-moderate task volumes across niche SaaS apps'],
            ['[Make](https://www.make.com/pricing)', 'Pro at 10,000 credits/mo: $21/mo annual or $28/mo monthly; Teams $38/mo annual (read 22 December 2026)', 'Billed per credit/operation; visual branching handles multi-step logic economically', 'Ops builders comfortable reading visual flow diagrams and error queues'],
            ['[n8n](https://n8n.io/pricing/)', 'Cloud Starter $20/mo annual; Cloud Pro $50/mo annual (read 22 December 2026); open-source self-hosted option requires your own server upkeep', 'Billed per full workflow execution rather than every tiny internal step', 'Technical teams or IT-supported companies running heavy multi-step or AI-agent loops'],
          ],
        },
      },
      {
        h2: 'Why switching platforms just to save $15 a month can backfire',
        p: ['Moving ten quiet, working Zaps onto a self-hosted server nobody knows how to patch costs far more in one broken weekend of missed leads than a $30 monthly software saving. Migrate off Zapier only when high-volume multi-step loops push your bill into hundreds of dollars a month, or when you need branching error recovery and data control Zapier’s tier does not fit.'],
      },
      {
        h2: 'Four checks before building on any automation bridge',
        list: {
          type: 'ol',
          items: [
            'Register the workspace under a company admin email (`ops@yourdomain.com`), never a contractor’s personal login.',
            'Route failure alerts to a monitored shared inbox so a revoked token never drops leads silently for two weeks.',
            'Keep an inventory spreadsheet listing each workflow, what triggers it, what fields it writes, and how to run the step manually if the bridge goes down.',
            'Never store plain-text customer SSNs or card data inside automation history logs.',
          ],
        },
      },
    ],
    faq: [
      { q: 'Why did my Zapier bill jump after adding AI steps?', a: 'Multi-step Zaps that loop over line items, filter rows and call an AI model on every incoming email burn multiple tasks per event. Adding an early filter—or batching summaries once a morning—often cuts usage by 70% without changing platforms.' },
      { q: 'Is self-hosting n8n really $0?', a: 'The open-source software license has a $0 community edition within n8n’s sustainable-use license terms, but hosting, backups, SSL certificates, security patching and your AI subscription are separate costs. Most small businesses without an IT lead are safer on managed cloud tiers.' },
      { q: 'What about Microsoft Power Automate if we use Microsoft 365?', a: 'If your workflows stay inside Outlook, SharePoint, Teams and Excel, check which Power Automate triggers are already included in your Microsoft 365 Business license before buying premium connectors.' },
      { q: 'Does every SPRY AI Blueprint require Zapier, Make or n8n?', a: 'No. We recommend the simplest durable setup for your team—often native software features plus a clean workspace—and only add an integration platform when a concrete workflow requires it.' },
    ],
    related: ['n8n-vs-zapier', 'make-vs-zapier', 'small-business-automation', 'software-subscriptions-to-replace-or-keep-with-ai'],
    formHeading: 'Want an honest audit of your automation stack and monthly bills?',
  },

  {
    slug: 'n8n-vs-zapier',
    kind: 'question',
    nav: 'n8n vs. Zapier',
    published: D,
    updated: D,
    title: 'n8n vs. Zapier for Business Automation | We Keep You Spry',
    description: 'Compare n8n and Zapier for business and AI workflows: execution vs. per-task pricing, connector breadth, maintenance responsibility and when each fits.',
    eyebrow: 'QUESTIONS',
    h1: 'n8n vs. Zapier: when to configure simple connectors and when to build pipelines',
    answer: 'Choose Zapier when non-technical staff own the automations, task volume is modest, and you rely on niche SaaS apps from Zapier’s pre-built directory. Choose n8n when workflows involve 10+ steps, loops, webhooks or bounded AI agents where per-execution pricing and code-level control save real money and someone technical can maintain it.',
    blueprintLine: 'The {assessment} Blueprint evaluates your team’s technical comfort and workflow volume first, so you never get stuck maintaining developer tooling your office cannot run.',
    freeTool: 'ai-ecosystem-builder',
    sections: [
      {
        h2: 'The billing math difference: per-task step vs. full workflow execution',
        p: ['Imagine an inbound RFQ email that triggers 12 internal steps: parse attachment, split 8 line items, check inventory, draft reply, log to sheet and notify Slack. In per-task billing, one email can consume a dozen or more billed tasks. In [n8n Cloud](https://n8n.io/pricing/) (Starter $20/month annual, Pro $50/month annual, read 22 December 2026), pricing counts full workflow executions rather than every internal loop step—making heavy multi-step pipelines dramatically cheaper at scale than [Zapier](https://zapier.com/pricing) (Professional starter $19.99/month annual, Team $69/month annual, read 6 December 2026).'],
      },
      {
        h2: 'Side-by-side operational trade-offs',
        table: {
          head: ['Decision factor', 'Zapier', 'n8n (Cloud or Self-Hosted)'],
          rows: [
            ['Who can fix a broken step on Tuesday morning?', 'An office manager or ops coordinator with basic training', 'Best owned by a technical ops lead, IT admin or developer'],
            ['Long-tail SMB app connectors', 'Largest plug-and-play library for niche CRMs and local business tools', 'Strong core nodes plus clean HTTP/webhook support when an app has an API'],
            ['AI agent & branching logic', 'Good for linear AI prompt steps and simple routing', 'Built-in multi-branch nodes, memory, JSON validation and human-approval webhooks'],
            ['Self-hosting option', 'Cloud-only SaaS', 'Available, though you own server security, updates and uptime if self-hosted'],
          ],
        },
      },
      {
        h2: 'The handover test before an agency builds n8n for you',
        p: ['Many AI automation agencies build complex n8n graphs on their own VPS and charge $1,500 a month to keep them running. Before approving any n8n build, confirm two things: the n8n Cloud or server account is in your company’s name, and someone on your team can read the error log and pause a workflow without calling the agency.'],
      },
    ],
    faq: [
      { q: 'Should a 10-person non-technical business use n8n?', a: 'Usually only on n8n Cloud if a clear runbook is provided—or stick with native integrations, Zapier or Make so your office manager can adjust workflows without learning JSON and API headers.' },
      { q: 'Can we run n8n for $0 on our own server?', a: 'n8n offers a self-hosted community edition under its license terms, while cloud virtual servers, domains, backups and AI API usage remain separate bills. Factor in the cost of patching and monitoring that server before calling it free.' },
      { q: 'Where does Make sit between n8n and Zapier?', a: 'Make sits right in the middle: visual and managed like Zapier, with stronger branching and lower per-step costs on multi-step scenarios, without requiring developer comfort.' },
      { q: 'Will a SPRY AI Blueprint tell us which one fits our exact workflows?', a: 'Yes. Every {assessment} Blueprint scores buy, configure, build and hybrid options against who on your team will actually operate the system on day 31.' },
    ],
    related: ['zapier-alternatives', 'make-vs-zapier', 'ai-agents-for-business', 'who-owns-the-ai-systems-after-a-consultant-leaves'],
    formHeading: 'Deciding between Zapier, Make, n8n or native tools?',
  },

  {
    slug: 'make-vs-zapier',
    kind: 'question',
    nav: 'Make vs. Zapier',
    published: D,
    updated: D,
    title: 'Make vs. Zapier for Business Workflows | We Keep You Spry',
    description: 'Compare Make and Zapier on business workflows: published monthly prices, branching logic, error handling and which tool non-technical teams keep.',
    eyebrow: 'QUESTIONS',
    h1: 'Make vs. Zapier: choosing the right workflow bridge for your team',
    answer: 'Pick Zapier for straightforward two-to-four-step automations between niche business apps when speed of setup matters more than monthly task fees. Pick Make when workflows branch across multiple conditions, parse structured arrays or documents, and run thousands of times a month where Make’s credit pricing cuts your bill.',
    blueprintLine: 'The {assessment} Blueprint maps your workflows step by step first—often cutting half the steps you thought needed middleware—and prices the exact tool tier in your own numbers.',
    freeTool: 'ai-ecosystem-builder',
    sections: [
      {
        h2: 'Published pricing comparison (December 2026)',
        p: ['Make ([make.com/pricing](https://www.make.com/pricing), read 22 Dec 2026); Zapier ([zapier.com/pricing](https://zapier.com/pricing), read 6 Dec 2026).'],
        table: {
          head: ['Plan tier', 'Make', 'Zapier'],
          rows: [
            ['Paid single-builder / Pro entry (annual)', 'Make Pro (10,000 credits/mo): $21 a month billed annually ($28 monthly)', 'Zapier Professional starter: $19.99 a month billed annually'],
            ['Team collaboration tier (annual)', 'Make Teams (10,000 credits/mo): $38 a month billed annually ($51 monthly)', 'Zapier Team: $69 a month billed annually'],
            ['How multi-branch workflows scale', 'Visual routers split one trigger into several branches on one canvas', 'Paths and loops work cleanly, with task tiers scaling up as monthly volume grows'],
          ],
        },
      },
      {
        h2: 'Three real business workflows compared',
        list: {
          type: 'ol',
          items: [
            'Simple web-lead to CRM + Slack ping (3 steps, 200 leads/month): either tool handles this in 15 minutes for ~600 operations; stay on whichever tool your team already knows.',
            'Invoice PDF extraction -> line-item check -> exception email -> accounting draft (10 steps, 1,500 invoices/month): Make’s visual iterators and incomplete-execution error queue handle malformed rows cleanly at a fraction of high-tier per-task bills.',
            'Niche local trade or dental software sync: check Zapier’s connector directory first, because an official pre-built trigger beats maintaining custom webhook auth for one small workflow.',
          ],
        },
      },
      {
        h2: 'What matters more than Make vs. Zapier: idempotency and human checks',
        p: ['Most automation disasters happen when a failed step retries three times and sends a client three duplicate invoices or creates three duplicate CRM deals. Whichever platform you choose, store a unique source ID (invoice number, form submission ID) before writing any record so retries skip duplicates cleanly.'],
      },
    ],
    faq: [
      { q: 'Is Make too hard for a non-programmer to learn?', a: 'An operations lead who is comfortable with spreadsheet formulas (`IF`, `VLOOKUP`) usually learns Make’s visual canvas in a few days. If nobody on staff enjoys formulas, Zapier or native CRM automations are easier to hand over.' },
      { q: 'Should we move existing working Zaps over to Make?', a: 'Leave cheap, reliable Zaps alone. Only move or rebuild workflows that are hitting expensive task-tier ceilings or failing silently without good error handling.' },
      { q: 'Can Claude or ChatGPT help us configure Make or Zapier?', a: 'Yes. Both Claude and ChatGPT can explain webhook payloads, write regex filters and document each scenario—just never paste live API keys or customer passwords into the chat.' },
      { q: 'How does the Blueprint prevent middleware sprawl?', a: 'Every {assessment} Blueprint includes an Absorb / Keep / Consolidate tool map so you use built-in software features first and add middleware only where it earns its keep.' },
    ],
    related: ['zapier-alternatives', 'n8n-vs-zapier', 'small-business-automation', 'ai-build-vs-buy-vs-configure'],
    formHeading: 'Want your integrations mapped before buying more automation tiers?',
  },

  {
    slug: 'software-subscriptions-to-replace-or-keep-with-ai',
    kind: 'question',
    nav: 'Software subscriptions to replace or keep with AI',
    published: D,
    updated: D,
    title: 'Which Software Subscriptions to Cut or Keep With AI | We Keep You Spry',
    description: 'A practical small-business money check: which monthly SaaS bills AI and owned accounts can replace, which systems of record to keep, and dated 2026 prices.',
    eyebrow: 'QUESTIONS',
    h1: 'Which software subscriptions a small business can replace with AI—and which to keep',
    answer: 'Keep your systems of record—accounting ledgers, regulated practice software, card processing and business email—on dedicated platforms built for them. Consolidate single-feature AI wrappers, standalone writing tools, duplicate meeting note-takers and overpriced brochure-website builders when your core workspace and owned accounts already cover the job.',
    blueprintLine: 'Every {assessment} Blueprint includes a money check calculated from the monthly software bills you list—showing what to keep, what to consolidate, and every trade-off before you cancel anything.',
    freeTool: 'ai-roi-calculator',
    sections: [
      {
        h2: 'The Keep vs. Consolidate money-check table (December 2026 prices)',
        p: ['Published US prices from WKYS’s December 2026 vendor price list. Savings depend on what you currently pay and what features you actually use.'],
        table: {
          head: ['Category', 'Common monthly SaaS bill', 'Leaner alternative to evaluate', 'When you should NOT cancel'],
          rows: [
            ['Single-purpose AI copy / grammar wrappers', '[Grammarly](https://www.grammarly.com/plans) or $29–$99/mo AI marketing wrappers', 'Included inside your existing $20/user/mo [Claude Team](https://claude.com/pricing) or [ChatGPT Business](https://help.openai.com/en/articles/8792828-what-is-chatgpt-business) seat with a saved brand Project', 'Keep specialized compliance-archiving plugins if required by a regulator'],
            ['Standalone AI meeting bots', '[Otter.ai](https://otter.ai/pricing), [Fireflies.ai](https://fireflies.ai/pricing) or [Read.ai](https://www.read.ai/plans-pricing) ($15/user/mo Pro annual, read Dec 2026)', 'Built-in transcription already bundled in Google Workspace Business Standard+, Zoom Pro ($14.16/user/mo annual) or Teams', 'Keep if you rely on automatic multi-CRM field syncing your video app lacks'],
            ['Simple brochure website hosting', '[Squarespace](https://www.squarespace.com/pricing) ($19–$99/mo annual) or [Webflow](https://webflow.com/pricing) ($15+/mo Basic annual, read Dec 2026)', 'Files in your own GitHub + [Cloudflare’s $0 plan](https://www.cloudflare.com/plans/) within its terms (or Pro $20/mo annual) + ~$12/yr .com; AI subscription is separate', 'Keep your site builder if built-in cart, bookings or member logins run your revenue'],
            ['Light scheduling & intake forms', '[Calendly](https://calendly.com/pricing) ($10–$16/user/mo annual) + [Jotform](https://www.jotform.com/pricing/) ($34/mo Bronze annual, read Dec 2026)', 'Booking pages already bundled inside Google Workspace, Microsoft 365 Bookings or your CRM', 'Keep when round-robin routing, SMS reminders or payment-at-booking earn the fee'],
            ['Occasional e-signature seats', '[DocuSign](https://ecom.docusign.com/plans-and-pricing/esignature) Standard ($30/user/mo annual, read 26 Dec 2026) across 8 light users', 'Drop unused sender seats to 1–2 admins or compare [SignNow](https://www.signnow.com/pricing) ($8/mo annual) / [Dropbox Sign](https://sign.dropbox.com/products/dropbox-sign/pricing) ($15/mo)', 'Keep enterprise tiers where industry envelopes, audit certs or integrations require them'],
          ],
        },
      },
      {
        h2: 'Systems you should almost never try to "vibe-code" away',
        list: {
          items: [
            'Accounting, payroll and tax engines (QuickBooks, Xero, Gusto): statutory updates, bank feeds and audit trails cost far more to maintain yourself than an $85–$140 monthly subscription.',
            'Payment checkouts and PCI card handling (Stripe, Square): never collect raw card numbers on DIY forms.',
            'Regulated vertical software (Clio, AppFolio, Applied Epic, EHRs): trust accounting, carrier feeds and statutory logs belong in purpose-built systems.',
          ],
        },
      },
    ],
    faq: [
      { q: 'How do I audit all our company software bills in one hour?', a: 'Export 12 months of business credit-card and checking statements—annual renewals hide from 30-day checks—group by vendor, and write down who logged into each tool in the last 30 days and whether an existing suite already includes that feature.' },
      { q: 'What should we export before cancelling any SaaS subscription?', a: 'Export every CSV, PDF, contact list, form submission and template first, verify your domain and DNS records are not billed through that vendor, and confirm replacement links work before turning auto-renew off.' },
      { q: 'Does the Blueprint promise a specific dollar amount of software savings?', a: 'No financial saving is promised. Where you enter what you currently pay for tools in your intake, the Blueprint calculates the arithmetic difference against dated published prices and lists what you give up on each switch.' },
      { q: 'What if our biggest waste is duplicate AI tools employees bought on their own cards?', a: 'Standardizing on one company-owned AI workspace and retiring scattered personal reimbursements is often the fastest month-one cleanup in a 10-to-100-person firm.' },
    ],
    related: ['how-much-do-ai-tools-cost-per-month', 'cheapest-squarespace-alternative', 'zapier-alternatives', 'do-all-employees-need-a-paid-ai-seat'],
    formHeading: 'Want a full keep-consolidate-cut map for your software stack?',
  },

  {
    slug: 'squarespace-vs-webflow-vs-owning-your-website',
    kind: 'question',
    nav: 'Squarespace vs. Webflow vs. owning your site',
    published: D,
    updated: D,
    title: 'Squarespace vs. Webflow vs. Owning Your Site | We Keep You Spry',
    description: 'Compare Squarespace, Webflow and hosting a business website on accounts you own: published 2026 annual costs, editing workflow, lock-in and trade-offs.',
    eyebrow: 'QUESTIONS',
    h1: 'Squarespace vs. Webflow vs. hosting a business website on accounts you own',
    answer: 'Squarespace fits owners who want built-in bookings, stores and drag-and-drop editing under one bill. Webflow fits design-heavy marketing teams willing to learn a visual CSS studio. Hosting clean files in your own GitHub and Cloudflare accounts eliminates platform lock-in and cuts recurring site bills when AI handles your copy and layout edits.',
    blueprintLine: 'Whether you stay on a site builder or move onto accounts you own, the {assessment} Blueprint plans your website, search visibility and migration order step by step.',
    freeTool: 'ai-roi-calculator',
    sections: [
      {
        h2: 'Published annual cost comparison (December 2026)',
        p: ['US published prices checked in December 2026 before tax.'],
        table: {
          head: ['Platform', 'Published hosting price', 'How edits happen', 'What happens if you leave'],
          rows: [
            ['[Squarespace](https://www.squarespace.com/pricing)', 'Basic $19/mo ($228/yr) to Advanced $99/mo ($1,188/yr) billed annually (read 26 December 2026)', 'Drag-and-drop browser editor', 'Words and images export, but templates, forms and store layouts stay behind'],
            ['[Webflow](https://webflow.com/pricing)', 'Basic site plan $15/mo ($180/yr) billed annually; CMS and workspace seats add more (read December 2026)', 'Visual design canvas with steeper learning curve; agencies often manage edits', 'Static HTML/CSS can export on eligible plans, while CMS bindings and hosting features stay on Webflow'],
            ['Your own GitHub + [Cloudflare](https://www.cloudflare.com/plans/) accounts', 'From $0/mo on Cloudflare’s $0 plan within its terms (or Pro $20/mo annual for professional sites; Business $200/mo annual) + ~$12/yr .com ([Porkbun](https://porkbun.com/tld/com)); your AI subscription ($20/mo [Claude Pro](https://claude.com/pricing)) is separate', 'Describe changes in plain English to your AI, preview and approve', 'Zero lock-in—every file, route and domain record already sits in your own accounts'],
          ],
        },
      },
      {
        h2: 'When staying on Squarespace or Webflow is smarter',
        p: ['Do not migrate a site just for ideology. If your Squarespace scheduling calendar, member portal or multi-SKU checkout runs smoothly and earns revenue daily, keep it where it is. Moving onto your own accounts pays off most for service firms, consultants, multi-venture operators and local businesses paying $300 to $1,500 a year across one or several brochure sites that only need fast pages, clean SEO/AEO markup and an inquiry or Stripe checkout link.'],
      },
      {
        h2: 'What every business website needs now regardless of host',
        list: {
          items: [
            'A direct 40-to-60-word plain-English answer under the main heading on every service and question page so search engines and AI assistants can quote you accurately.',
            'Clean `Organization`, `Service` and `FAQPage` structured data matching the visible prices and answers on the page.',
            'Same-day sitemap and IndexNow / Search Console submission whenever a new public page goes live.',
            'Tested inquiry and checkout paths on both a phone and a laptop after every edit.',
          ],
        },
      },
    ],
    faq: [
      { q: 'If I run four small businesses or projects, how does the math change?', a: 'Site builders charge a separate monthly hosting plan per domain—four $29/month sites cost $1,392 a year. On accounts you own, one $20/month AI subscription you already use for daily work can edit all four sites, with each business paying its ~$12/year domain renewal (and a paid Cloudflare plan only where business criticality warrants it).' },
      { q: 'Is Cloudflare’s $0 plan meant for mission-critical e-commerce?', a: 'Cloudflare’s plans page describes its $0 tier for personal or hobby projects that are not business-critical, and its terms prohibit collecting raw card details on that tier (use your payment processor’s hosted checkout). Budget for Cloudflare Pro ($20/mo annual) or Business ($200/mo annual) if downtime halts sales, and remember your AI subscription is separate.' },
      { q: 'What if I do not have a website at all yet?', a: 'Every business {assessment} SPRY AI Blueprint includes a website module—platform recommendation, domain checklist, page drafts, structured data and launch steps—whether you have no site, a weak site or an overpriced builder.' },
      { q: 'Will moving hosts hurt our Google rankings?', a: 'Rankings stay much steadier when you keep every existing URL path identical (or add 301 redirects for changed slugs), carry over titles and headings cleanly, and resubmit your sitemap in Google Search Console the day DNS switches.' },
    ],
    related: ['cheapest-squarespace-alternative', 'is-squarespace-worth-it-for-a-small-business', 'before-you-cancel-squarespace', 'host-a-business-website-for-0-a-month'],
    formHeading: 'Planning a new business site or cutting site-builder bills?',
  },
];

export const CLUSTER_4_TO_7 = [
  // === CLUSTER 4: DATA TRAINING, HIPAA BAAs & REGULATED RECORDS ===
  {
    slug: 'does-chatgpt-or-claude-train-on-business-data',
    kind: 'question',
    nav: 'Does ChatGPT or Claude train on business data?',
    published: D,
    updated: D,
    title: 'Does ChatGPT or Claude Train on Business Data? | We Keep You Spry',
    description: 'How OpenAI ChatGPT, Anthropic Claude, Google Workspace and Microsoft handle business data training across consumer vs. commercial plans—and what to check.',
    eyebrow: 'QUESTIONS',
    h1: 'Does ChatGPT or Claude train on your business data?',
    answer: 'It depends on the exact subscription tier your staff logs into. Commercial workspace tiers—including ChatGPT Business, ChatGPT Enterprise, Claude Team, Claude Enterprise and API usage—exclude customer inputs from foundation-model training by default under published vendor terms, whereas consumer accounts often allow training unless a user switches it off.',
    blueprintLine: 'The {assessment} Blueprint documents the exact privacy settings, plan tiers, retention rules and never-paste boundaries for your staff—with an IT security review record ready for your Approver.',
    freeTool: 'ai-readiness-assessment',
    sections: [
      {
        h2: 'Consumer accounts vs. commercial workspaces (December 2026 published rules)',
        p: ['Check the account type at the top of the screen before pasting company text. Always read each vendor’s current terms with your own counsel, as policies evolve.'],
        table: {
          head: ['Provider & tier', 'Default model-training stance (per vendor docs)', 'Admin & offboarding control'],
          rows: [
            ['Consumer ChatGPT (Free / Plus) & Consumer Claude (Free / Pro)', 'Model-improvement training may be enabled unless opted out in user privacy settings', 'Owned by the individual’s email; company cannot audit or revoke a personal Gmail login when staff leave'],
            ['[ChatGPT Business](https://help.openai.com/en/articles/8792828-what-is-chatgpt-business) ($20/user/mo annual, read 27 Dec 2026)', 'OpenAI states workspace data and conversations are not used to train OpenAI models by default', 'Company admin console manages seats, MFA and workspace access'],
            ['[Claude Team](https://claude.com/pricing) ($20/seat/mo annual, read 6 Dec 2026)', 'Anthropic states Claude Team inputs and outputs are not used to train generative models by default', 'Centralized team administration, seat removal and shared Project controls'],
            ['[Google Workspace](https://workspace.google.com/pricing.html) ($14+/user/mo Business Standard annual) & [Microsoft 365](https://www.microsoft.com/en-us/microsoft-365/business/microsoft-365-plans-and-pricing)', 'Commercial workspace commitments keep tenant prompts and files inside organizational boundaries', 'Tied directly to company email offboarding, SSO and directory permissions'],
          ],
        },
      },
      {
        h2: 'Why "no training" does not mean "paste anything"',
        list: {
          type: 'ol',
          items: [
            'Short-term abuse and safety retention still exists on standard commercial plans unless zero-data-retention enterprise terms are negotiated.',
            'Shared workspace visibility: pasting executive payroll or M&A notes into a team-shared Project exposes those facts to every teammate inside that Project.',
            'Regulated records (HIPAA PHI, IRS §7216 tax returns, export-controlled technical data) require specific statutory agreements, client consents or eligible enterprise tiers beyond a standard $20 team plan.',
            'Credentials never belong in prompts: passwords, API secrets and bank logins stay in your password manager, never in chat history.',
          ],
        },
      },
      {
        h2: 'How to stop staff from using personal accounts for company work',
        p: ['Banning AI on paper without giving staff a sanctioned tool just pushes employees onto personal phones. Give the roles that draft and summarize daily a company-owned commercial seat, publish a five-bullet acceptable-use policy naming what stays out, and review active seats once a month.'],
      },
    ],
    faq: [
      { q: 'If I turn off training in ChatGPT Plus or Claude Pro, is that enough for a team?', a: 'For a solo founder working alone, opting out of training in settings is a sensible baseline step. Once you have employees or contractors, individual accounts still fail offboarding and oversight—move to a company-administered Business or Team workspace.' },
      { q: 'Do third-party AI browser extensions follow the same privacy rules?', a: 'No. Free Chrome extensions, meeting-bot plugins and unknown "wrapper" sites have their own terms and often log page text on their own servers. Vet every extension separately before letting it read your browser tabs.' },
      { q: 'How long does We Keep You Spry keep our intake answers if we buy a Blueprint?', a: 'Under our published [privacy notice](/privacy), intake answers are deleted 7 days after delivery (matching the 7-day free-revision window) and Blueprint files are deleted 14 days after delivery unless a legal hold or open revision applies—and you should still use aliases rather than confidential client records in intake.' },
      { q: 'Does We Keep You Spry act as our legal or cybersecurity auditor?', a: 'No. We provide operational planning, vendor-published facts with dates, and practical governance templates for your own counsel and IT team to review.' },
    ],
    related: ['is-it-safe-to-put-client-data-into-ai-tools', 'ai-acceptable-use-policy-template-for-a-small-business', 'which-ai-plans-offer-a-hipaa-baa', 'can-an-accounting-firm-put-tax-returns-in-ai'],
    formHeading: 'Need clean data rules and workspace tiers for your staff?',
  },

  {
    slug: 'which-ai-plans-offer-a-hipaa-baa',
    kind: 'question',
    nav: 'Which AI plans offer a HIPAA BAA?',
    published: D,
    updated: D,
    title: 'Which AI Subscriptions Offer a HIPAA BAA? | We Keep You Spry',
    description: 'Which commercial AI workspaces offer a HIPAA Business Associate Agreement (BAA), why $20 plans usually do not, and PHI-free front-desk workflows.',
    eyebrow: 'QUESTIONS',
    h1: 'Which AI subscriptions offer a HIPAA Business Associate Agreement (BAA)?',
    answer: 'Consumer AI plans—and most self-serve $20/month team plans—do not include a signed HIPAA Business Associate Agreement. Practices handling Protected Health Information (PHI) generally need enterprise-tier agreements or eligible Google Workspace / Microsoft 365 commercial plans with an executed BAA, verified by healthcare counsel before any PHI touches a tool.',
    blueprintLine: 'The {assessment} Blueprint separates zero-PHI administrative wins you can run immediately from clinical or patient-record workflows that require an executed BAA and counsel sign-off.',
    freeTool: 'ai-readiness-assessment',
    sections: [
      {
        h2: 'Why plan tier determines BAA eligibility',
        p: ['A vendor marketing "enterprise security" on its homepage does not mean your $20 credit-card login covers PHI. Check the exact plan contract and executed BAA status first (we are not healthcare attorneys; verify current BAA terms directly with each vendor and your HIPAA counsel):'],
        table: {
          head: ['Vendor ecosystem', 'Consumer / self-serve individual plans', 'Where HIPAA BAAs are typically offered'],
          rows: [
            ['Google ([Google Workspace](https://workspace.google.com/pricing.html))', 'Personal `@gmail.com` accounts: no BAA', 'Paid Google Workspace commercial editions support a HIPAA BAA in the Admin console covering core included services; verify exact Gemini add-on coverage in Google’s HIPAA Implementation Guide'],
            ['Microsoft ([Microsoft 365](https://www.microsoft.com/en-us/microsoft-365/business/microsoft-365-plans-and-pricing))', 'Personal Microsoft accounts: no BAA', 'Eligible Microsoft 365 commercial and enterprise plans include HIPAA BAA terms under Microsoft’s Data Protection Addendum when configured per Microsoft’s guide'],
            ['OpenAI & Anthropic', 'ChatGPT Free/Plus and Claude Free/Pro: no BAA', 'Typically require Enterprise sales agreements or qualifying zero-retention API BAAs—confirm in writing before entering any patient identifier'],
          ],
        },
      },
      {
        h2: 'A signed BAA alone never makes a workflow lawful',
        list: {
          items: [
            'Access controls, MFA, audit logs, minimum-necessary role permissions and device security still sit on the covered entity’s shoulders.',
            'Auto-forwarding patient emails or voicemails to unvetted Zapier steps, SMS services or personal devices breaks the chain even if your LLM has a BAA.',
            'Never let an AI tool make clinical, diagnostic, triage or prescribing decisions.',
          ],
        },
      },
      {
        h2: 'High-value medical and dental office jobs that require zero patient PHI',
        p: ['Practices often recover hours on day one without touching a single patient chart: drafting plain-English patient FAQ pages, writing front-desk phone scripts, building staff onboarding checklists, summarizing payer policy bulletins, and organizing supply reorder schedules. Start there while counsel vets any BAA-covered intake or transcription tool.'],
      },
    ],
    faq: [
      { q: 'Can we just delete the patient’s name and paste the chart note into ChatGPT Plus?', a: 'Simply removing a first and last name rarely satisfies HIPAA’s 18-identifier Safe Harbor de-identification standard (dates of service, ages over 89, phone numbers, zip codes and unique case details can still constitute PHI). Have your privacy officer or counsel approve any de-identification rule first.' },
      { q: 'What about personal injury law firms or insurance agencies handling medical records?', a: 'Even when a firm is not a HIPAA covered entity directly, state privacy laws, client confidentiality, retainer agreements and litigation protective orders strictly govern medical files—use commercial non-training workspaces and counsel-reviewed vendor agreements.' },
      { q: 'Are specialized AI medical scribes safer than general chatbots?', a: 'Purpose-built clinical documentation vendors routinely sign BAAs and integrate with EHRs, though you must still vet their retention window, audio deletion policy, model-training clauses and malpractice insurer guidance.' },
      { q: 'How does We Keep You Spry handle healthcare office Blueprints?', a: 'Our intake never asks for patient data, and every healthcare or dental {assessment} Blueprint restricts automation to administrative and front-office workflows with explicit human review and counsel checkpoints—never clinical decisions.' },
    ],
    related: ['ai-for-medical-practices', 'does-chatgpt-or-claude-train-on-business-data', 'how-to-use-ai-with-clio-for-a-law-firm', 'is-it-safe-to-put-client-data-into-ai-tools'],
    formHeading: 'Planning front-office workflows for a medical, dental or therapy practice?',
  },

  {
    slug: 'can-an-accounting-firm-put-tax-returns-in-ai',
    kind: 'question',
    nav: 'Can a CPA firm put tax returns in AI?',
    published: D,
    updated: D,
    title: 'Can an Accounting Firm Put Tax Returns in AI? | We Keep You Spry',
    description: 'What CPA and tax firms must check before using AI on client work: IRS Section 7216 consent rules, GLBA data safeguards, practice software vs. general LLMs.',
    eyebrow: 'QUESTIONS',
    h1: 'Can an accounting firm put client tax returns into ChatGPT or Claude?',
    answer: 'Not without checking federal tax-return disclosure rules, data-security plans and vendor terms first. Under IRS Internal Revenue Code Section 7216 and GLBA safeguards, sharing identifiable tax-return information with an outside processor carries strict rules and written-consent requirements—so firms start with non-return admin work or vetted tax-specific platforms cleared by counsel.',
    blueprintLine: 'The {assessment} Blueprint maps busy-season document chasing, workpaper checklists and client communication workflows for CPA firms—keeping statutory consent and partner sign-off front and center.',
    freeTool: 'ai-readiness-assessment',
    sections: [
      {
        h2: 'Three regulatory lines every managing partner checks first',
        p: ['We are not tax attorneys or compliance auditors; review these three statutory frameworks with your firm’s counsel and E&O insurer before uploading any client tax file:'],
        list: {
          type: 'ol',
          items: [
            'Internal Revenue Code §7216 & Treas. Reg. §301.7216-1..3: governs how tax return preparers disclose or use tax-return information, including strict formatting and timing rules when taxpayer consent is required for third-party or off-shore processing.',
            'FTC Safeguards Rule (GLBA): requires tax preparers and accounting firms to maintain a written Information Security Program (WISP), vendor risk assessments, MFA and access controls.',
            'AICPA confidentiality & professional supervision standards: a CPA remains responsible for every calculation, position and workpaper conclusion regardless of what software assisted.',
          ],
        },
      },
      {
        h2: 'Comparing practice-native AI vs. tax research AI vs. general workspaces',
        table: {
          head: ['Tool layer', 'Examples & published prices', 'Best busy-season jobs', 'What stays out'],
          rows: [
            ['Accounting practice management AI', '[Karbon](https://karbonhq.com/pricing/) (Team $59/user/mo annual, read 12 Dec 2026) or [Canopy](https://www.getcanopy.com/pricing) (Standard $74/user/mo annual, read 12 Dec 2026)', 'Chasing missing W-2s/1099s, summarizing client email threads, tracking return status', 'Final tax-position sign-off'],
            ['Dedicated authoritative tax research AI', 'Platforms grounded in primary tax code and citations (such as Thomson Reuters CoCounsel Tax or Blue J)', 'Researching multi-state nexus or statutory citations for a manager to verify', 'Unsupervised client advice without citation verification'],
            ['Commercial general workspace (Claude Team / ChatGPT Business)', '$20/user/mo annual commercial seats', 'Engagement-letter templates, firm SOPs, sanitized Excel formula audits, staff training checklists', 'Unconsented raw 1040/1120 PDFs containing SSNs and taxpayer PII'],
          ],
        },
      },
      {
        h2: 'Where CPA firms win back hundreds of busy-season hours without touching a 1040',
        p: ['The biggest time thief in January through April is rarely tax law—it is chasing clients four times for missing K-1s, answering status emails, formatting engagement letters, and standardizing review checklists across juniors. Automating document collection and status triage inside your practice portal frees senior staff without putting raw tax returns into a general chat window.'],
      },
    ],
    faq: [
      { q: 'Does redacting a client’s SSN make a 1040 safe to upload anywhere?', a: 'Not automatically. Under §7216 regulations, tax return information encompasses far more than an SSN if the taxpayer remains identifiable from employer names, property addresses or K-1 entities. Confirm your exact vendor agreement and §7216 posture with tax counsel.' },
      { q: 'What should our firm’s one-page AI policy tell seasonal preparers?', a: 'Name the exact approved tools and logins, forbid personal ChatGPT/Claude accounts on firm machines, list documents that may never leave your tax and DMS suite, and require human verification of every citation and number.' },
      { q: 'When is the best month for an accounting firm to set up AI workflows?', a: 'May through November—or a tightly bounded intake-chasing setup before mid-January—so staff learn the checklist before peak filing deadlines hit.' },
      { q: 'How does the SPRY AI Blueprint help a 10-to-100-person CPA firm?', a: 'The {assessment} Blueprint maps intake-to-filing bottlenecks, evaluates the practice tools you already pay for (Karbon, Canopy, TaxDome, QuickBooks, Microsoft 365), and delivers an operating kit and governance memo for partner review.' },
    ],
    related: ['ai-for-accounting-cpa-firms', 'how-to-set-up-chatgpt-for-an-accounting-firm', 'does-chatgpt-or-claude-train-on-business-data', 'ai-implementation-partners-for-accounting-firms'],
    formHeading: 'Running a CPA, tax or bookkeeping firm?',
  },

  // === CLUSTER 5: FROM-ZERO WORKSPACE SETUP, MULTI-VENTURE ISOLATION & MORNING BRIEFING ===
  {
    slug: 'chatgpt-prompts-for-business',
    kind: 'question',
    nav: 'ChatGPT prompts for business workflows',
    published: D,
    updated: D,
    title: 'ChatGPT Prompts for Business: Build Real Workflows | We Keep You Spry',
    description: 'Practical ChatGPT prompts for business owners and managers—and how to turn one-off prompts for proposals, variance notes and SOPs into repeatable workflows.',
    eyebrow: 'QUESTIONS',
    h1: 'ChatGPT prompts for business: four structured templates that lead to real workflows',
    answer: 'Useful business prompts are not magic sentences—they are miniature work specifications with four fixed parts: role and business context, exact supplied inputs, explicit exclusions, and a verification checklist for the human reviewer. Once a prompt saves real time three times in a row, move it out of chat history into a shared Project or workflow.',
    blueprintLine: 'Instead of a generic prompt pack, the {assessment} Blueprint writes ready-to-run prompts, skills and step-by-step SOPs tailored to your own offers, tools and approval rules.',
    freeTool: 'build-your-ai-team',
    sections: [
      {
        h2: 'The four-line anatomy of a reliable business prompt',
        list: {
          type: 'ol',
          items: [
            'Context & boundary: "You are helping [role] at a [trade/size] company draft [output] using ONLY the facts pasted below."',
            'Supplied inputs: paste the specific price table, meeting notes or exported numbers—tell the model to list `[MISSING]` rather than guessing any absent figure.',
            'Hard exclusions: "Do not invent deadlines, discounts, legal claims, past case studies or promises of financial return."',
            'Reviewer check: "End with a 3-bullet verification list naming every figure and assumption I must confirm before sending."',
          ],
        },
      },
      {
        h2: 'Four worked business prompt patterns across common departments',
        table: {
          head: ['Business task', 'What you supply with the prompt', 'What the model returns', 'Human sign-off step'],
          rows: [
            ['1. Scoped client proposal draft', 'Approved service tiers + raw discovery notes (client alias used)', 'Scope summary, deliverables, explicit exclusions and open questions', 'Owner checks pricing, timeline and exclusions'],
            ['2. SOP from a messy transcript', 'Voice transcript of a senior staffer explaining a weekly task', 'Numbered checklist: trigger, inputs, steps, common errors and handoff owner', 'Operator walks the checklist once on a real task to catch skipped steps'],
            ['3. Month-end expense variance memo', 'Two-period category totals exported from your accounting software', 'Questions for department leads on lines moving >15%, with zero invented causes', 'Controller verifies every dollar variance against Excel'],
            ['4. Overdue quote or renewal follow-up', 'Original quote date, scope item and approved tone rules', 'Short, polite 4-sentence check-in email with a clear yes/no next step', 'Account manager reviews relationship context and presses send'],
          ],
        },
      },
      {
        h2: 'When to graduate from prompts to an operating system',
        p: ['If staff still copy prompts out of a Slack message or Notion doc every week, half the team will quietly stop using them. Graduate proven prompts into a company-owned Project or skills kit where reference documents stay updated in one place and every new hire inherits the current version automatically.'],
      },
    ],
    faq: [
      { q: 'Do these same prompt structures work in Claude and Google Gemini?', a: 'Yes. Clear inputs, explicit `[MISSING]` rules against guessing, and a human verification block improve accuracy across ChatGPT, Claude, Gemini and Microsoft Copilot alike.' },
      { q: 'Should I buy a $99 bundle of "10,000 ChatGPT business prompts"?', a: 'Skip giant prompt bundles. Ten prompts built around your actual price sheet, software stack and approval rules outperform ten thousand generic marketing prompts written for nobody’s business.' },
      { q: 'Why does ChatGPT still make up numbers even when I ask it to be accurate?', a: 'Without an explicit rule telling the model to use only supplied figures and mark unknown items `[MISSING]`, language models fill gaps with plausible-sounding averages. Always compute math in spreadsheets and use the model only to explain verified numbers.' },
      { q: 'What comes in the SPRY AI Blueprint beyond prompts?', a: 'Every {assessment} Blueprint delivers up to 15 full workflow plans, a money check, a daily dashboard plan, your first 30 days, and a complete AI system and skills kit built for your business.' },
    ],
    related: ['chatgpt-for-small-business', 'claude-for-small-business', 'claude-projects-vs-custom-gpts-for-business', 'small-business-automation'],
    formHeading: 'Ready to replace scattered prompts with a complete workflow plan?',
  },

  {
    slug: 'claude-projects-vs-custom-gpts-for-business',
    kind: 'question',
    nav: 'Claude Projects vs. Custom GPTs',
    published: D,
    updated: D,
    title: 'Claude Projects vs. Custom GPTs for Teams | We Keep You Spry',
    description: 'Compare Anthropic Claude Projects and OpenAI Custom GPTs / ChatGPT Projects for organizing company SOPs, team permissions and repeatable daily work.',
    eyebrow: 'QUESTIONS',
    h1: 'Claude Projects vs. Custom GPTs: how to organize company SOPs for a team',
    answer: 'Claude Projects act like clean, persistent briefing folders where uploaded SOPs, pricing rules and examples sit in active context for every chat in that folder. OpenAI’s Custom GPTs and ChatGPT Projects package instructions, files and optional external tool actions for teammates—making Claude Projects ideal for document-heavy judgment work and Custom GPTs strong for guided single-task assistants.',
    blueprintLine: 'The {assessment} Blueprint designs your workspace folder and Project architecture from zero, ships portable instruction files you own, and prevents stale SOP sprawl.',
    freeTool: 'ai-ecosystem-builder',
    sections: [
      {
        h2: 'How the two workspace containers compare in daily team use',
        p: ['Claude Projects ([Claude Team](https://claude.com/pricing), $20/seat/mo annual); Custom GPTs & Projects ([ChatGPT Business](https://help.openai.com/en/articles/8792828-what-is-chatgpt-business), $20/user/mo annual).'],
        table: {
          head: ['Dimension', 'Claude Projects', 'Custom GPTs & Projects'],
          rows: [
            ['Best mental model', 'A shared war-room binder: reference docs + instructions apply cleanly to every thread inside', 'Custom GPT = a single-purpose desk assistant; ChatGPT Project = a grouped folder of chats and files'],
            ['Handling long reference manuals', 'Reads full uploaded guides cohesively with strong adherence to style and negative rules', 'Works best when reference files are split into concise, topic-specific Markdown documents'],
            ['Sharing across staff', 'Shared within your Claude Team workspace with role visibility', 'Published internally to your ChatGPT Business workspace only (keep public store sharing off)'],
            ['Biggest maintenance trap', 'Stuffing 40 outdated PDFs into one Project until old prices contradict new ones', 'Letting 15 employees publish overlapping Custom GPTs with nobody updating any of them'],
          ],
        },
      },
      {
        h2: 'The five-folder rule that keeps a 10-to-100-person workspace clean',
        list: {
          type: 'ol',
          items: [
            'Cap initial shared spaces at five core functions: Sales/Quoting, Delivery/Ops, Finance/Admin, Customer Support, and Leadership/SOPs.',
            'Assign one human owner per Project or GPT whose calendar reminds them on the 1st of each month to swap out changed pricing or policy files.',
            'Keep the master Markdown files in your own GitHub, Drive or SharePoint folder—never let the chat vendor be the only place your SOPs exist.',
            'Separate sensitive leadership or HR Projects from all-staff spaces on day one.',
          ],
        },
      },
    ],
    faq: [
      { q: 'Can people outside our company see an internal Custom GPT?', a: 'Inside ChatGPT Business, workspace admins can restrict Custom GPT sharing strictly to invited workspace members and disable public GPT Store publishing. Verify that admin setting on day one.' },
      { q: 'How many pages of SOPs should go into a single Project?', a: 'Keep each Project focused on the current truth for one domain—clean, dated Markdown or text files beat dumping five years of contradictory slide decks and old drafts into one bucket.' },
      { q: 'What happens if we switch from ChatGPT to Claude (or vice versa) next year?', a: 'If your instructions, style rules and checklists live in plain files inside a company folder you control, moving five Projects between platforms takes an hour instead of a rebuild.' },
      { q: 'Does the SPRY AI Blueprint include the actual files to set this up?', a: 'Yes. The Your AI system, from zero kit inside the {assessment} Blueprint hands you the starter instruction files, skills kit and operating rules for ChatGPT, Claude or Gemini across web, desktop and terminal modes.' },
    ],
    related: ['claude-vs-chatgpt-for-business', 'claude-for-small-business', 'chatgpt-for-small-business', 'how-to-run-ai-across-multiple-businesses'],
    formHeading: 'Structuring shared AI workspaces for your staff?',
  },

  {
    slug: 'how-to-run-ai-across-multiple-businesses',
    kind: 'question',
    nav: 'Running AI across multiple businesses',
    published: D,
    updated: D,
    title: 'How to Run AI Across Multiple Businesses Safely | We Keep You Spry',
    description: 'Architecture for serial founders, holdco owners and multi-venture operators: keeping customer data, billing, domains and approvals isolated across entities.',
    eyebrow: 'QUESTIONS',
    h1: 'How to run AI across multiple businesses without mixing data or permissions',
    answer: 'Multi-venture operators and holding-company owners should share repeatable workflow templates across entities while strictly isolating live customer records, workspace logins, domains, API billing and staff approvals per legal entity. Never dump client lists, financials or contracts from three separate LLCs into one shared team chat workspace.',
    blueprintLine: 'The {assessment} Multi-Venture Blueprint covers your ventures in one plan—ranking the next move per entity while keeping each company’s tools, data and approvals cleanly separated.',
    freeTool: 'ai-ecosystem-builder',
    sections: [
      {
        h2: 'What you standardize once vs. what stays isolated per entity',
        table: {
          head: ['Layer', 'Standardize across the holdco / portfolio', 'Isolate strictly per operating company'],
          rows: [
            ['SOPs & workflow playbooks', 'Blank intake checklists, quote review rules, morning-briefing layouts and QA habits', 'Actual customer records, pricing tables, bank exports and employee rosters'],
            ['Accounts & credentials', 'Your security checklist (MFA, password manager standard, non-training tier rule)', 'Separate workspace tenants, API keys, Cloudflare/GitHub orgs and card billing per LLC'],
            ['Dashboards & reporting', 'One calm morning founder rollup showing top-line totals across ventures', 'Operating-company staff logins—Company A’s manager never sees Company B’s numbers'],
            ['Human approvals', 'Written Approver rule for money, contracts and external messages', 'Named Approver inside each operating business'],
          ],
        },
      },
      {
        h2: 'Why mixing multiple ventures inside one AI account creates real trouble',
        list: {
          items: [
            'Sale or spin-off diligence: when you sell one portfolio company, untangling its prompts, automations, domains and API keys from a shared founder login delays handover and spooks buyers.',
            'Cross-entity leakage: a shared workspace connector or Project lets an assistant accidentally pull Venture A’s pricing or customer terms into a draft for Venture B.',
            'Bookkeeping & tax cleanliness: separate per-entity cards and workspace bills keep intercompany expense allocations clean.',
          ],
        },
      },
      {
        h2: 'Rollout sequence: prove one venture before cloning to five',
        p: ['Pick the one operating business with the highest weekly repetitive volume and the most cooperative ops lead. Run one workflow—such as inbound quote triage or overdue AR follow-up—for 30 days until it runs without founder babysitting, then copy the clean template into venture two.'],
      },
    ],
    faq: [
      { q: 'If I am a solo operator with three micro-businesses and zero employees, do I need three paid AI seats?', a: 'When you are the sole human with zero outside staff or regulated client silos, separate Projects and separate local folders per venture with strict naming rules can keep context apart—though any venture with co-founders, contractors, regulated records or exit plans should hold its own workspace and accounts.' },
      { q: 'How does a PE operating partner use a Blueprint across portfolio companies?', a: 'For institutional or multi-management portfolio companies, each operating company requires its own scoped Blueprint bought for that company so management, IT and sponsor deliverables stay isolated to that business.' },
      { q: 'Can one founder morning email summarize three businesses safely?', a: 'Yes, when each business writes only aggregate daily counts (cash, open leads, overdue tickets—never raw customer PII) to your private summary view.' },
      { q: 'Which Blueprint scope should I select at checkout if I run multiple ventures myself?', a: 'Choose the Multi-Venture Operator scope inside the {assessment} SPRY AI Blueprint intake; it ranks workflows per venture while keeping entity boundaries explicit.' },
    ],
    related: ['ai-for-holding-companies', 'ai-for-independent-sponsors', 'ai-for-search-funds', 'separate-work-and-personal-ai-workspaces'],
    formHeading: 'Operating multiple businesses or an acquired portfolio?',
  },

  {
    slug: 'daily-ai-morning-briefing-for-your-business',
    kind: 'question',
    nav: 'Daily AI morning briefing for your business',
    published: D,
    updated: D,
    title: 'How to Build a Daily AI Morning Briefing | We Keep You Spry',
    description: 'Design a calm 7 a.m. AI morning email and private owner dashboard: which 5 numbers belong on it, keeping secrets safe, and avoiding alert fatigue.',
    eyebrow: 'QUESTIONS',
    h1: 'How to design a daily AI morning briefing that an owner actually reads',
    answer: 'A useful daily AI morning briefing fits on one screen, arrives at the same hour every morning, and shows three to five verified operational totals alongside the two or three exceptions waiting on your decision—pulled read-only from your real systems, with spreadsheet or database code computing the sums rather than a language model guessing math.',
    blueprintLine: 'Every {assessment} Blueprint includes a daily dashboard design—a morning email plus a private passwordless page on your own domain or inside tools your company already licenses.',
    freeTool: 'ai-time-savings-audit',
    sections: [
      {
        h2: 'What belongs in a 60-second owner morning briefing—and what kills it',
        table: {
          head: ['Section', 'Include (high signal)', 'Leave out (creates noise)'],
          rows: [
            ['Yesterday’s pulse (3–5 totals)', 'New inquiries, booked jobs/orders, cash collected, open AR >30 days, missed calls', '25 vanity social metrics that never change today’s decisions'],
            ['Exceptions needing a human today', 'Quotes >48h unanswered, failed automations, customer complaints, approvals waiting on you', 'Long prose essays summarizing routine tickets that closed fine'],
            ['Source & freshness line', 'Exact timestamp and system each number came from (and `"not read"` if a feed failed)', 'Invented fallback zeros that hide a broken connection'],
          ],
        },
      },
      {
        h2: 'Four engineering & privacy rules that keep a founder dashboard safe',
        list: {
          type: 'ol',
          items: [
            'Code sums the numbers; AI only summarizes text exceptions: never let an LLM add revenue columns.',
            'Totals only, never raw customer PII in morning emails: link to the ticket ID inside your CRM rather than emailing full medical, legal or financial details.',
            'Passwordless email-code login on your own domain (or inside your existing company Microsoft 365 / Google Workspace login)—never a public link anyone can guess and never API keys in browser code.',
            'Nothing silent: if a data pull fails overnight, the morning email says `"not read"` beside that line so you never mistake a broken script for zero leads.',
          ],
        },
      },
    ],
    faq: [
      { q: 'Can I just get the morning email without maintaining a web dashboard?', a: 'Yes. Many solo founders, busy parents and non-technical owners prefer the morning email alone—zero extra tabs to check, readable on your phone over coffee in 60 seconds.' },
      { q: 'What if I work inside a larger company where IT controls domains?', a: 'Inside-company leaders run the same daily briefing inside tools the company already licenses—such as a private SharePoint/Teams digest, Power BI summary or Google Workspace sheet—with a ready IT request for any read-only connector.' },
      { q: 'How much does it cost each month to run a daily morning briefing?', a: 'On accounts you own (such as Cloudflare’s free or Pro tier, a ~$12/year domain, or your existing Google Workspace / Microsoft 365 tools), ongoing infrastructure adds very little beyond your normal software and AI subscription.' },
      { q: 'Is the dashboard template included in the $1,500 Blueprint?', a: 'Yes. The daily dashboard section of the {assessment} SPRY AI Blueprint designs your daily numbers, morning email and private dashboard home, and ships the starter template and setup instructions in your kit.' },
    ],
    related: ['ai-executive-assistant', 'run-ai-agents-on-a-mac-for-your-business', 'how-to-run-ai-across-multiple-businesses', 'ai-for-operations-directors'],
    formHeading: 'Want a 60-second morning briefing built around your real numbers?',
  },

  // === CLUSTER 6: EXECUTIVE, PERSONAL & HOUSEHOLD AI SYSTEMS ===
  {
    slug: 'ai-executive-assistant',
    kind: 'question',
    nav: 'AI executive assistant system',
    published: D,
    updated: D,
    title: 'How to Build an AI Executive Assistant System | We Keep You Spry',
    description: 'Assemble a practical AI executive assistant system—not just another app: inbox triage, meeting prep, calendar defense, morning briefs and human send controls.',
    eyebrow: 'QUESTIONS',
    h1: 'AI executive assistant: how to assemble a working system (not just pick a chatbot)',
    answer: 'No single app replaces a sharp human executive assistant, because executive support spans four separate jobs: inbox triage, calendar protection, meeting preparation and follow-up tracking. Assemble an AI executive assistant as a connected routine around your existing Google Workspace or Microsoft 365 account, where AI prepares drafts and briefs while you approve every external commitment.',
    blueprintLine: 'The {assessment} Blueprint designs your personal or executive operating system end to end—connecting inbox, calendar, prep briefs and a daily dashboard with strict approval boundaries.',
    freeTool: 'build-your-ai-team',
    sections: [
      {
        h2: 'The four building blocks of a real AI executive assistant',
        table: {
          head: ['Executive job', 'What the AI layer prepares', 'Tools commonly used (Dec 2026 published prices)', 'What stays in your hands'],
          rows: [
            ['1. Morning triage & reply staging', 'Sorts overnight mail into Needs You, FYI and Waiting; stages draft replies in your voice', 'Built-in Workspace/M365 AI, Claude/ChatGPT ($20–$25/mo), or dedicated inbox tools like [Fyxer](https://www.fyxer.com/pricing) ($37/user/mo annual, read Dec 2026)', 'Pressing send on any external commitment, negotiation or sensitive note'],
            ['2. Calendar protection & time-blocking', 'Defends focus blocks, flags double-bookings and proposes scheduling windows', 'Native calendar rules, [Reclaim.ai](https://reclaim.ai/pricing) (Starter $10/user/mo, read Dec 2026) or [Motion](https://www.usemotion.com/pricing) ($19/user/mo, read Dec 2026)', 'Confirming board, client or family priority overrides'],
            ['3. Pre-meeting 1-page brief', 'Pulls last meeting’s open action items, attendee context and 3 decisions needed today', 'Claude Project / ChatGPT Business workspace + calendar trigger', 'Choosing the negotiation stance or personnel call'],
            ['4. Post-meeting capture & loop tracker', 'Extracts promised action items, owners and due dates into one open-loops sheet', 'Native Teams/Meet notes, [Granola](https://www.granola.ai/pricing) ($0 Basic tier; paid tiers above) or [Fathom](https://www.fathom.ai/pricing)', 'Verifying attendee consent before recording sensitive calls'],
          ],
        },
      },
      {
        h2: 'Why buying four separate "AI assistant" apps usually fails',
        p: ['Subscribing to a separate AI email wrapper, a separate AI calendar app, a separate meeting bot and two chat subscriptions costs $100+ a month and scatters your action items across five dashboards you stop opening by week three. Pick one home for your open-loops list, keep your primary calendar and inbox as the source of truth, and add at most one specialized helper where native workspace tools fall short.'],
      },
      {
        h2: 'Three rules that prevent embarrassing executive misfires',
        list: {
          items: [
            'Drafts, never auto-send: never let an AI assistant reply autonomously to investors, clients, board members or direct reports.',
            'Bot-free sensitive meetings: keep third-party recording bots out of legal, HR, M&A or first-time prospect calls unless everyone explicitly agrees.',
            'One daily review ritual: spend 15 minutes at 8 a.m. clearing staged drafts and confirming open loops rather than checking notifications 60 times a day.',
          ],
        },
      },
    ],
    faq: [
      { q: 'Can an AI executive assistant manage both my business and personal calendar?', a: 'Yes, calendar time-blocking tools can read busy/free blocks from a personal calendar so work calls do not land over school pickup—while keeping personal event details and household files completely outside your company workspace.' },
      { q: 'What is the fastest piece to set up first if I am drowning in email?', a: 'Start with a morning open-loops digest and five saved reply standards inside your existing email + Claude or ChatGPT workspace before giving any third-party plugin write access to your inbox.' },
      { q: 'Is it safe to connect third-party AI email assistants to a corporate inbox?', a: 'Inside a company, never grant full OAuth read/write mailbox access to a startup app until your technology and security team reviews SOC 2, retention and model-training terms. Often your existing Microsoft 365 or Google Workspace plan is the only company-sanctioned path.' },
      { q: 'How does the SPRY AI Blueprint tailor an executive assistant setup?', a: 'Whether you buy as a founder, executive or combined business-and-personal buyer, the {assessment} Blueprint maps your communication volume, tools and strictness level into a complete setup you configure in about one to two working days.' },
    ],
    related: ['ai-personal-assistant', 'daily-ai-morning-briefing-for-your-business', 'separate-work-and-personal-ai-workspaces', 'gemini-vs-chatgpt'],
    formHeading: 'Want an executive AI workflow tailored to your inbox and calendar?',
  },

  {
    slug: 'ai-personal-assistant',
    kind: 'question',
    nav: 'AI personal assistant for household & life admin',
    published: D,
    updated: D,
    title: 'AI Personal Assistant for Life & Household Admin | We Keep You Spry',
    description: 'Set up a practical AI personal assistant for family calendars, school emails, renewals, meal budgets and travel—with strict family privacy rules.',
    eyebrow: 'QUESTIONS',
    h1: 'How to set up an AI personal assistant for household and everyday life',
    answer: 'The most reliable personal AI assistant is not a flashy gadget—it is a calm weekly routine built on one private Claude, ChatGPT or Gemini account paired with a shared family calendar and a single household renewals and tasks list. It turns chaotic school emails, meal planning, trip logistics and annual bills into a 15-minute Sunday reset.',
    blueprintLine: 'The {assessment} Individual & Household Blueprint hands you a complete personal operating kit, morning email routine and weekly household plan—with strict family privacy lines and zero business jargon.',
    freeTool: 'ai-time-savings-audit',
    sections: [
      {
        h2: 'Five household jobs where a personal AI system gives back real evenings',
        table: {
          head: ['Household bottleneck', 'How the routine works', 'What you keep control of'],
          rows: [
            ['School, camp & sports email floods', 'Forward or paste long weekly newsletters to extract dates, spirit-week items, forms due and gear lists into ready calendar entries', 'Confirming dates before adding to the shared family calendar'],
            ['Weekly meal plan & grocery list under budget', 'A dedicated Household Project holds dietary rules, favorite 25-minute dinners and local store staples; generates 5 dinners + grouped aisle list', 'Swapping nights around late meetings or sports practices'],
            ['Insurance, car, passport & subscription renewals', 'One simple household tracker triggers 60-day reminders and prepares side-by-side policy or subscription questions before auto-renew hits', 'Account logins, financial changes and final purchase clicks'],
            ['Travel & family weekend logistics', 'Builds realistic day-by-day packing lists, kid-friendly itineraries and rain backups from flight times and hotel addresses', 'Booking reservations and verifying airline/visa rules directly'],
            ['Big purchase & contractor comparisons', 'Compares three roofers, appliances or summer programs side by side from pasted quotes, flagging missing warranty or fee lines', 'Calling references and signing agreements'],
          ],
        },
      },
      {
        h2: 'Strict family privacy lines every household should keep',
        list: {
          type: 'ol',
          items: [
            'Turn off model training in your personal ChatGPT Plus ($20/mo), Claude Pro ($20/mo) or Google account settings on day one.',
            'Keep children’s full names, birthdates, school street addresses, medical charts, Social Security numbers and bank account numbers out of prompts—first initials or nicknames work identically well for schedules and meal plans.',
            'Keep passwords, recovery codes and financial logins in a dedicated password manager with two-factor authentication, never inside an AI note.',
            'Never use your employer’s work laptop or corporate AI login for family finances, health questions or side projects.',
          ],
        },
      },
    ],
    faq: [
      { q: 'Do I need to pay for multiple AI apps to run a household system?', a: 'No. One $20/month subscription (such as [Claude Pro](https://claude.com/pricing) or [ChatGPT Plus](https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus))—or the Gemini features inside your existing personal Google plan—plus your existing calendar and notes app is plenty.' },
      { q: 'Can I run a household AI setup entirely from my phone?', a: 'Yes. If you live on your phone rather than a laptop, a morning email summary plus mobile Projects in the official Claude, ChatGPT or Gemini phone app handles meal planning, school-email extraction and checklists cleanly without terminal tools.' },
      { q: 'How do my spouse or partner and I share the system without confusion?', a: 'Keep the shared output in tools both of you already open daily—one shared Google or Apple family calendar and one shared grocery/tasks list—so only one person needs to run the Sunday AI prep.' },
      { q: 'Is the $1,500 SPRY AI Blueprint really available for personal and household life?', a: 'Yes. Select the Individual & Household scope (or Combined Business + Personal scope) at [/blueprint](/blueprint). You answer plain written questions at your own pace—no sales call—and receive a complete household operating kit, morning email setup and weekly routine tailored to your life.' },
    ],
    related: ['ai-executive-assistant', 'separate-work-and-personal-ai-workspaces', 'gemini-vs-chatgpt', 'pricing'],
    formHeading: 'Questions about a personal or household Blueprint?',
  },

  {
    slug: 'separate-work-and-personal-ai-workspaces',
    kind: 'question',
    nav: 'Separating work and personal AI workspaces',
    published: D,
    updated: D,
    title: 'How to Keep Work and Personal AI Separate | We Keep You Spry',
    description: 'Why founders, executives and employees must separate business and personal AI accounts—and how to run both cleanly without leaking company or family data.',
    eyebrow: 'QUESTIONS',
    h1: 'How to keep work and personal AI workspaces cleanly separate',
    answer: 'Run two distinct accounts in two separate browser profiles—a company-billed commercial workspace for business records and a personal subscription for household, health, career and side-venture life. Mixing both in one login exposes private family chats to corporate audits or discovery, and strands company SOPs inside personal accounts when roles change.',
    blueprintLine: 'Need both? A combined Business + Personal {assessment} Blueprint plans both sides in one order while keeping business workflows, tools and hours strictly separated from personal life.',
    freeTool: 'ai-readiness-assessment',
    sections: [
      {
        h2: 'What goes wrong when work and personal life share one AI login',
        table: {
          head: ['Who pays for the mixed account', 'Risk to the company', 'Risk to you personally'],
          rows: [
            ['Company-owned workspace used for personal chats', 'Personal prompts pollute work memory and search connectors', 'Workspace admins, compliance exports or legal discovery can surface personal medical, tax or career threads'],
            ['Personal $20 account used for company client files', 'Consumer training settings, zero admin offboarding and SOPs walking out the door when someone resigns', 'Employer policy violations and company records mingled on personal devices'],
          ],
        },
      },
      {
        h2: 'The 20-minute separation architecture',
        list: {
          type: 'ol',
          items: [
            'Two browser profiles (and separate mobile account switcher logins): Work Chrome/Edge profile logged only into company email and commercial AI; Personal profile logged only into personal email and personal AI.',
            'Turn off cross-chat memory leakage: keep distinct Projects so a family budget assumption never bleeds into a client proposal.',
            'Calendar bridge by free/busy only: share busy blocks between personal and work calendars without exposing private appointment titles to work assistants.',
            'Separate billing cards: company card pays the business workspace; personal card pays the personal subscription.',
          ],
        },
      },
    ],
    faq: [
      { q: 'If I own 100% of my solo LLC, do I still benefit from separating work and personal AI?', a: 'At minimum, separate them into distinct Projects, separate cloud folders and separate business/personal expense tracking—and use a second account immediately if you ever hire a virtual assistant, take on regulated client data, or deduct the business workspace cleanly.' },
      { q: 'Can one mobile phone hold both a work and a personal ChatGPT or Claude workspace?', a: 'Workspace tiers like ChatGPT Business and Claude Team let you toggle workspaces, or you can use separate work/personal browser profiles and managed work profiles on iOS/Android—just verify which workspace banner is active before uploading a file.' },
      { q: 'How does a Combined Business + Personal SPRY AI Blueprint handle the math?', a: 'In a combined {assessment} Blueprint, business workflows and personal/household workflows are planned in clearly separated lanes—personal hours back are never counted as business dollars.' },
      { q: 'What should our employee handbook say about personal vs. work AI accounts?', a: 'State plainly in three lines: company data enters only company-issued commercial workspaces; company workspaces are business records not intended for personal private matters; personal AI logins may not connect to company email or drives.' },
    ],
    related: ['ai-personal-assistant', 'ai-executive-assistant', 'how-to-run-ai-across-multiple-businesses', 'ai-acceptable-use-policy-template-for-a-small-business'],
    formHeading: 'Planning both business and personal AI systems?',
  },

  // === CLUSTER 7: FRACTIONAL CAIO / PRICING COMPARISON ===
  {
    slug: 'fractional-chief-ai-officer-vs-ai-blueprint',
    kind: 'question',
    nav: 'Fractional Chief AI Officer vs. AI Blueprint',
    published: D,
    updated: D,
    title: 'Fractional Chief AI Officer Cost vs. AI Blueprint | We Keep You Spry',
    description: 'Compare hiring a Fractional Chief AI Officer (CAIO) on a monthly retainer against starting with a one-time $1,500 AI Blueprint or fixed-price build.',
    eyebrow: 'QUESTIONS',
    h1: 'Fractional Chief AI Officer vs. a one-time AI Blueprint: what most companies actually need',
    answer: 'A Fractional Chief AI Officer—typically billed on a multi-month retainer—makes sense only when a complex mid-market firm needs ongoing board governance, vendor negotiations and multi-team coordination every week. Most 1-to-200-person businesses need a concrete architecture, tool verdict and 30-day execution plan once, not another recurring executive retainer.',
    blueprintLine: 'Get the architecture, ranked workflow plans, governance pack and system kit once for {assessment}—with eligible credit toward a {install} 30-day Transformation if you want us to build it.',
    freeTool: 'discover',
    sections: [
      {
        h2: 'Side-by-side comparison: ongoing retainer vs. fixed-deliverable ownership',
        table: {
          head: ['Dimension', 'Fractional Chief AI Officer (retainer)', '{assessment} SPRY AI Blueprint', 'Eligible {install} Transformation'],
          rows: [
            ['Pricing structure', 'Ongoing monthly retainer (commonly thousands per month across 3–6+ month minimums)', '{assessment} one-time purchase online; no call required', '{install} fixed for separately approved bounded scope (eligible Blueprint credit applies within total)'],
            ['What arrives in week one', 'Discovery calls, stakeholder interviews and recurring meeting cadences', 'Written intake on your schedule; we aim to deliver your Blueprint, Workbook and system kit within 72 hours of your answers', 'Written scope, dependencies, acceptance criteria and build kickoff'],
            ['What you hold when it ends', 'Slide decks and meeting notes; momentum often drops when the retainer stops', 'Up to 15 full workflow plans, money check, governance pack, daily dashboard plan and DIY setup kit', 'Working systems in your own accounts, manuals, staff training and full key handover'],
            ['Incentive alignment', 'Retainer model rewards extending monthly advisory hours', 'One-and-done complete plan you set up in about one to two working days', 'Defined 30-day target finish line and handover'],
          ],
        },
      },
      {
        h2: 'Three signs you actually DO need ongoing leadership—and three signs you just need a plan',
        list: {
          items: [
            'You just need a clear Blueprint first if: you already know your top 5–15 administrative bottlenecks, want unbiased buy-vs-configure-vs-build math, and have an ops lead or IT partner who can execute once given clear instructions.',
            'You need a bounded build ({install} Transformation) if: your team has zero spare hours to wire up and test those first workflows, and you want working systems handed over cleanly without a permanent retainer.',
            'Ongoing executive/custom Partnership ({engagement}) or a fractional leader fits only when: multiple departments, regulated data pipelines and continuous vendor rollouts span quarters of active engineering governance.',
          ],
        },
      },
    ],
    faq: [
      { q: 'Why do so many fractional AI retainers stall at the slide-deck stage?', a: 'Because advising in weekly Zoom calls is different from writing concrete workflow specifications, testing failure modes and handing staff an operating kit in their own accounts. Without a buildable plan and named internal owners, strategy slides sit in a folder.' },
      { q: 'Can our COO or IT Director act as our internal AI lead using a SPRY AI Blueprint?', a: 'Yes. That is the exact design: the {assessment} Blueprint supplies the ranked workflows, vendor checks, IT security memo, leadership slides and Plan tracker spreadsheet so an existing operations or technology leader can run the rollout.' },
      { q: 'What if we start with the $1,500 Blueprint and realize we want larger multi-quarter help?', a: 'You keep every file and decision in your Blueprint, and can inquire either about an eligible {install} 30-day Transformation (with eligible Blueprint credit under the agreement) or a custom-scoped Partnership starting {engagement}.' },
      { q: 'Do I have to sit through a discovery call to buy the Blueprint?', a: 'No. Purchase online at [/blueprint](/blueprint), complete the 5-step written intake at your own pace (it saves as you go), and receive your team-approved Blueprint in your private workspace.' },
    ],
    related: ['ai-consultant-vs-hiring-in-house', 'fixed-scope-ai-implementation-vs-agency-retainers', 'diy-ai-roadmap-vs-hiring-an-ai-consultant', 'pricing'],
    formHeading: 'Weighing a fractional retainer against a fixed-price plan or build?',
  },
];

export default [...CLUSTER_1_TO_3, ...CLUSTER_4_TO_7];
