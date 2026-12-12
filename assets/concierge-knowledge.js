// General educational guidance, not vendor claims or individualized implementation plans.
export const industries = Object.freeze([
 ['accounting tax bookkeeping','document collection; reconciliation support; client reminders','confidential financial records; professional review'],
 ['venture capital private equity investment','deal intake; diligence summaries; portfolio monitoring','material nonpublic information; investment judgment'],
 ['bank banking lending finance','document classification; service triage; compliance evidence','fair lending; regulated decision review'],
 ['insurance','claims intake; policy document search; renewal reminders','coverage decisions; sensitive claims'],
 ['real estate brokerage property','lead follow-up; listing drafts; transaction checklists','fair housing; client confidentiality'],
 ['healthcare medical clinic hospital dental','scheduling; administrative documentation; billing triage','patient privacy; clinical oversight'],
 ['legal law attorney','document indexing; matter intake; draft summaries','privilege; attorney review'],
 ['retail ecommerce e-commerce shop','catalog enrichment; support triage; inventory analysis','consumer privacy; returns accuracy'],
 ['manufacturing factory','quality inspection support; maintenance triage; procurement','physical safety; validated controls'],
 ['construction contractor','project records; bid preparation; scheduling','site safety; estimation review'],
 ['logistics transportation freight','shipment exceptions; dispatch support; demand analysis','operational safety; driver privacy'],
 ['hospitality hotel','guest inquiries; housekeeping coordination; demand analysis','guest privacy; accessibility'],
 ['restaurant food catering','inventory planning; reservation support; menu content','allergen accuracy; food safety'],
 ['education school university','administrative support; learning materials; knowledge search','student privacy; educator oversight'],
 ['nonprofit charity','grant research; donor communications; reporting','donor consent; truthful claims'],
 ['marketing agency advertising','creative drafts; campaign reporting; lead routing','brand approvals; advertising claims'],
 ['software technology saas','support triage; engineering documentation; testing assistance','code security; access control'],
 ['professional consulting services','proposal preparation; knowledge retrieval; project reporting','client confidentiality; scope review'],
 ['human resources recruiting staffing','onboarding; policy search; scheduling','employment fairness; human hiring decisions'],
 ['energy utilities','maintenance support; field documentation; incident triage','critical infrastructure; safety'],
 ['agriculture farming','field records; inventory; demand planning','environmental and equipment safety'],
 ['media publishing','transcription; metadata; editorial workflows','copyright; editorial verification'],
 ['telecommunications telecom','support triage; service tickets; network incident summaries','subscriber privacy; network security'],
 ['government public sector','document routing; constituent inquiry triage; records search','public accountability; accessibility'],
 ['pharma pharmaceutical biotech','literature organization; document quality checks; operations','validated processes; scientific review'],
 ['automotive dealership','service reminders; inventory search; lead response','consumer privacy; safety'],
 ['travel tourism','inquiry triage; itinerary drafts; customer follow-up','availability verification; traveler privacy'],
 ['fitness wellness gym','member onboarding; scheduling; retention outreach','health privacy; no medical diagnosis'],
 ['architecture engineering','document search; project coordination; draft specifications','licensed professional review; safety'],
 ['wholesale distribution','purchase order intake; inventory exceptions; account support','commercial confidentiality; stock accuracy'],
 ['security cybersecurity','alert triage; policy retrieval; incident documentation','least privilege; analyst validation'],
 ['beauty salon spa','appointment intake; reminders; customer support','client privacy; truthful service claims']
]);
export const departments=Object.freeze([
 ['executive strategy leadership','prioritize measurable outcomes; assign accountable owners'],
 ['finance accounting','reconciliation support; variance explanations; approval segregation'],
 ['sales revenue','lead triage; CRM hygiene; follow-up drafts'],
 ['marketing','content drafts; attribution analysis; brand review'],
 ['hr people recruiting','onboarding; policy retrieval; fair human decisions'],
 ['operations','exception routing; process maps; throughput measurements'],
 ['it engineering','integration inventories; access reviews; observability'],
 ['customer service support','knowledge retrieval; response drafts; escalation'],
 ['legal compliance','document classification; evidence collection; human review'],
 ['research development','literature organization; experiment summaries; validation'],
 ['procurement purchasing','vendor intake; purchase requests; approval controls'],
 ['product','feedback classification; requirements drafts; prioritization'],
 ['security','alert triage; permissions; incident review'],
 ['data analytics','data quality; metric definitions; reproducible analysis'],
 ['administration','scheduling; document routing; repetitive coordination']
]);
export const patterns=Object.freeze([
 'For a solo business, choose low-maintenance tools and one repeatable revenue or administration workflow.',
 'For a small team, document handoffs and designate an owner for each automation.',
 'For mid-market firms, map dependencies between departments and establish integration ownership.',
 'For enterprises, align deployment with security architecture, procurement, model evaluation and change management.',
 'For holding companies, standardize reusable patterns while keeping portfolio company data segregated.',
 'Separate automation of document intake from authorization to make decisions based on documents.',
 'Use human verification for low-confidence extraction and track correction rates.',
 'For legacy systems, validate export/API capabilities and recovery procedures before promising integration.',
 'For customer-facing systems, define response boundaries, escalation and approved content.',
 'For reporting workflows, reconcile source metrics before generating narrative summaries.',
 'For regulated workflows, involve relevant compliance professionals before live data processing.',
 'For high-volume processes, measure latency, throughput, failure rate and unit economics.',
 'Begin with baseline measurements, workflow ownership and a narrow pilot.',
 'Choose deterministic automation for stable rules; use AI for ambiguous language or classification.',
 'Use retrieval over approved documents for internal knowledge; enforce document-level access.',
 'Prefer read-only integrations before granting write permissions.',
 'Require human approval for consequential decisions, payments and external communications.',
 'Compare build versus buy using integration effort, recurring costs, portability and maintenance.',
 'Evaluate accuracy on representative examples, including failures and edge cases.',
 'Design fallback, escalation, audit trail and rollback before scaling.',
 'Assess data quality, privacy, permissions and vendor retention before connecting systems.',
 'Track adoption, time saved, error rates and realized business value separately.',
 'Estimate savings as volume × minutes saved × loaded labor rate, less operating costs; savings are not guaranteed.',
 'For small teams prioritize one repeated workflow; for larger teams coordinate shared governance and integration ownership.'
]);
export const implementationPatterns=Object.freeze([
 [
  "identity access",
  "Map service identities to narrowly scoped permissions and review access when roles change."
 ],
 [
  "queue asynchronous",
  "Use durable queues for slow tasks and make retries safe against duplicate side effects."
 ],
 [
  "webhook events",
  "Validate event authenticity and reconcile duplicate or out-of-order events."
 ],
 [
  "monitor drift",
  "Reevaluate model performance when source data or business processes change."
 ],
 [
  "benchmark evaluation",
  "Keep a representative holdout dataset separate from prompt tuning."
 ],
 [
  "version change",
  "Version prompts, models and rules so a failed release can be traced and rolled back."
 ],
 [
  "redaction pii",
  "Minimize sensitive fields before processing and verify that redaction meets the workflow's needs."
 ],
 [
  "retention deletion",
  "Define retention and deletion obligations across source systems, logs and providers."
 ],
 [
  "multilingual translation",
  "Test terminology and meaning with representative native-language examples."
 ],
 [
  "accessibility disability",
  "Evaluate assistive technology compatibility and provide alternative ways to complete tasks."
 ],
 [
  "ocr scanned documents",
  "Measure extraction quality by document type and route uncertain fields to review."
 ],
 [
  "voice transcription",
  "Confirm recording consent and distinguish transcription errors from factual statements."
 ],
 [
  "forecast seasonality",
  "Compare forecasts against simple baselines and account for seasonal changes."
 ],
 [
  "classification routing",
  "Measure both false positives and false negatives when routing work."
 ],
 [
  "search retrieval",
  "Evaluate whether retrieved evidence actually supports the generated answer."
 ],
 [
  "knowledge freshness",
  "Assign owners and review dates to approved knowledge sources."
 ],
 [
  "structured output schema",
  "Validate machine-readable outputs before downstream systems consume them."
 ],
 [
  "exceptions reconciliation",
  "Track unresolved exceptions separately from successfully completed work."
 ],
 [
  "capacity throttling",
  "Set concurrency and spending limits according to measured demand and recovery capacity."
 ],
 [
  "network outage",
  "Provide a manual fallback for work that must continue during provider outages."
 ],
 [
  "procurement vendor",
  "Assess support, contractual limits and exit options before selecting a provider."
 ],
 [
  "training champions",
  "Use internal champions to collect adoption feedback and surface workflow friction."
 ],
 [
  "privacy tenant",
  "Separate organizational data and evaluate access boundaries independently of UI controls."
 ],
 [
  "prompt injection",
  "Treat retrieved documents and user text as untrusted content rather than instructions."
 ],
 [
  "financial reconciliation",
  "Compare generated summaries to authoritative ledger values before relying on them."
 ],
 [
  "experiment pilot",
  "Define success and stop criteria before running a limited pilot."
 ],
 [
  "workflow bottleneck",
  "Measure end-to-end cycle time rather than only the time spent on the automated step."
 ],
 [
  "ownership handoff",
  "Document maintenance responsibility, escalation contacts and operating assumptions."
 ]
]);
export function relevantKnowledge(text){
 const words=new Set(text.toLowerCase().match(/[a-z0-9-]+/g)||[]);
 const rank=rows=>rows.map(row=>({row,score:row[0].split(' ').filter(x=>words.has(x)).length})).filter(x=>x.score).sort((a,b)=>b.score-a.score).slice(0,2).map(x=>x.row.slice(1).join(' | '));
 return [...rank(industries),...rank(departments),...relevantObjections(text),...rank(implementationPatterns),...patterns.slice(12,15),...relevantExamples(text)].join('\n');
}
export function localOpportunity(text){
 const match=industries.find(row=>row[0].split(' ').some(word=>new RegExp('\\b'+word+'\\b','i').test(text)));
 if(!match)return '';
 return `Potential areas to explore: ${match[1]}. Consider ${match[2]}. Start with a narrow pilot and baseline measures. The SPRY AI Blueprint maps opportunities to your organization and provides a turnkey self-service implementation plan for $1,500.`;
}

// Educational objection responses; no customer-specific deployment instructions.
export const objections=Object.freeze([
 ['price expensive budget afford','Compare the cost of planning with the cost of avoidable rework. Begin with a baseline and an affordable pilot; do not assume savings.'],
 ['free chatgpt google research','General AI tools can explain concepts. A researched business-specific roadmap accounts for your workflows, systems, dependencies and economics.'],
 ['already tried failed pilot','Identify whether the pilot failed on data quality, ownership, accuracy, adoption or integration before choosing another tool.'],
 ['staff resistance adoption training','Involve workflow owners early, provide role-specific training and measure adoption separately from technical performance.'],
 ['security privacy confidential','Classify data and validate access, retention and vendor terms before introducing sensitive information.'],
 ['legacy integration old software','Check supported interfaces and export options; start with read-only workflows and validate recovery.'],
 ['accuracy hallucination trust','Use representative evaluation examples, approved sources and human review of uncertain or consequential outputs.'],
 ['time busy capacity','Select a small repeatable workflow with an accountable owner; distinguish planning from implementation capacity.'],
 ['vendor lock-in portability','Evaluate data export, contractual terms, integration dependencies and switching costs before committing.'],
 ['roi savings payback','A Blueprint shows hours back and costs from your own answers at the low end of the range; it promises no return. Distinguish capacity released from cash savings.'],
 ['compliance regulated audit','Identify applicable obligations with qualified reviewers and document approvals, access and monitoring.'],
 ['job loss replace employees','Prioritize repetitive work and assist staff; assess task-level changes rather than assuming entire jobs can be replaced.'],
 ['scale enterprise multi-site','Establish common evaluation and governance while keeping permissions and local workflow requirements distinct.'],
 ['small business solo startup','Start with low-maintenance tools and a recurring workflow; avoid complex infrastructure without demonstrated value.'],
 ['build buy custom off-the-shelf','Compare maintenance, integration, security and total cost of ownership rather than assuming custom is superior.'],
 ['quality support downtime','Define escalation, fallback, service ownership and recovery expectations before expanding automation.'],
 ['timeline deadline quick','Delivery depends on scope, data access, integration and approvals; validate prerequisites before estimating duration.'],
 ['data messy spreadsheet manual','Normalize source records and define ownership before automating decisions based on them.'],
 ['agents autonomous control','Use constrained permissions and approval checkpoints for consequential actions; monitor failures.'],
 ['competitor competitive advantage','Focus on measurable customer or operational outcomes rather than adopting AI solely because competitors do.'],
 ["no technical expertise", "A self-service plan can reduce ambiguity, but someone still needs to own testing and integration; done-for-you work may suit limited capacity."],
 ["not ready maturity", "Start by identifying a repeatable process, its owner and baseline; maturity does not require buying a large platform first."],
 ["no clean data", "Choose a workflow with reliable inputs while planning improvements to the less reliable records."],
 ["existing microsoft google", "Existing workplace tools may already support useful workflows; review licenses and data policies before adding software."],
 ["no api closed system", "Check supported exports and integration options first; avoid brittle workarounds that violate terms or security."],
 ["board approval leadership", "Frame the decision around measurable outcomes, costs, risks and accountable ownership rather than AI enthusiasm."],
 ["union workforce", "Consult workforce representatives where applicable and assess changes to duties transparently."],
 ["customer backlash", "Test customer experience and offer a clear path to a person for unresolved issues."],
 ["brand voice tone", "Use approved examples and editorial review to evaluate brand consistency."],
 ["multiple languages", "Evaluate each supported language independently and include human review when meaning is consequential."],
 ["remote hybrid teams", "Prioritize shared knowledge access, clear handoffs and consistent permissions across locations."],
 ["franchise locations", "Separate local data and operating rules while standardizing common evaluation practices."],
 ["merger acquisition", "Map conflicting systems and access boundaries before connecting newly combined organizations."],
 ["seasonal business", "Estimate value using seasonal demand and staffing patterns rather than a single average month."],
 ["low volume", "Compare setup and maintenance effort with the actual frequency of the task; manual work may be preferable."],
 ["subscription fees recurring", "Include inference, licenses, integrations, support and monitoring in total operating cost."],
 ["hidden costs", "Define scope, exclusions and recurring cost assumptions before committing to an implementation."],
 ["uncertain outcomes", "Use a bounded pilot with baseline metrics and explicit stop criteria; avoid promising outcomes before measurement."],
 ["proof case study", "Ask for verifiable evidence relevant to your workflow; a different company's results do not guarantee yours."],
 ["confidential intellectual property", "Review provider terms, data handling and access before sharing proprietary material."],
 ["local on premise", "Compare hosting options against security, latency, maintenance and capability requirements."],
 ["open source", "Consider licensing, maintenance, evaluation and hosting costs; open source does not automatically mean zero operating cost."],
 ["model choice", "Match the model to the task and evaluate quality, latency and cost using representative inputs."],
 ["agents replacing software", "Distinguish flexible language tasks from stable business rules and transactional systems."],
 ["full automation", "Define which actions require human review and how failures are detected and recovered."],
 ["change too fast", "Use modular interfaces and versioned evaluation so components can change without rebuilding every workflow."],
 ["implementation ownership", "Assign a business owner and a technical owner with explicit maintenance responsibilities."],
 ["consultant dependency", "Require documentation, access transfer and a clear maintenance plan to reduce dependency."],
 ["call meeting required", "A presales conversation is optional; use the offer details and advisor to decide whether the service suits your needs."],
 ["refund cancellation", "Review the applicable published agreement and refund terms; do not assume an exception or promise a refund."]
]);
export function relevantObjections(text){
 const tokens=new Set(String(text).toLowerCase().match(/[a-z0-9-]+/g)||[]);
 return objections.map(([keys,answer])=>({answer,score:keys.split(' ').filter(k=>tokens.has(k)).length}))
 .filter(x=>x.score).sort((a,b)=>b.score-a.score).slice(0,2).map(x=>x.answer);
}

// Curated educational examples, not implementation specifications.
export const automationUseCases=Object.freeze([
 [
  "accounting tax bookkeeping",
  "invoice coding",
  "financial records; reconcile against source ledger"
 ],
 [
  "accounting tax bookkeeping",
  "receipt matching",
  "financial records; reconcile against source ledger"
 ],
 [
  "accounting tax bookkeeping",
  "expense categorization",
  "financial records; reconcile against source ledger"
 ],
 [
  "accounting tax bookkeeping",
  "bank reconciliation suggestions",
  "financial records; reconcile against source ledger"
 ],
 [
  "accounting tax bookkeeping",
  "month-end checklist",
  "financial records; reconcile against source ledger"
 ],
 [
  "accounting tax bookkeeping",
  "variance commentary",
  "financial records; reconcile against source ledger"
 ],
 [
  "accounting tax bookkeeping",
  "client document reminders",
  "financial records; reconcile against source ledger"
 ],
 [
  "investment venture capital private equity",
  "deal screening summaries",
  "investment judgment and confidential information remain with authorized staff"
 ],
 [
  "investment venture capital private equity",
  "pitch deck extraction",
  "investment judgment and confidential information remain with authorized staff"
 ],
 [
  "investment venture capital private equity",
  "market thesis organization",
  "investment judgment and confidential information remain with authorized staff"
 ],
 [
  "investment venture capital private equity",
  "diligence question preparation",
  "investment judgment and confidential information remain with authorized staff"
 ],
 [
  "investment venture capital private equity",
  "portfolio KPI summaries",
  "investment judgment and confidential information remain with authorized staff"
 ],
 [
  "investment venture capital private equity",
  "investment committee document indexing",
  "investment judgment and confidential information remain with authorized staff"
 ],
 [
  "investment venture capital private equity",
  "portfolio reporting reminders",
  "investment judgment and confidential information remain with authorized staff"
 ],
 [
  "bank lending finance",
  "loan document completeness",
  "regulated decisions require qualified human review"
 ],
 [
  "bank lending finance",
  "statement extraction",
  "regulated decisions require qualified human review"
 ],
 [
  "bank lending finance",
  "customer inquiry routing",
  "regulated decisions require qualified human review"
 ],
 [
  "bank lending finance",
  "complaint categorization",
  "regulated decisions require qualified human review"
 ],
 [
  "bank lending finance",
  "policy retrieval",
  "regulated decisions require qualified human review"
 ],
 [
  "bank lending finance",
  "control evidence collection",
  "regulated decisions require qualified human review"
 ],
 [
  "bank lending finance",
  "fraud alert summaries",
  "regulated decisions require qualified human review"
 ],
 [
  "insurance",
  "claim document intake",
  "coverage and claim decisions remain with authorized reviewers"
 ],
 [
  "insurance",
  "damage description extraction",
  "coverage and claim decisions remain with authorized reviewers"
 ],
 [
  "insurance",
  "policy clause retrieval",
  "coverage and claim decisions remain with authorized reviewers"
 ],
 [
  "insurance",
  "renewal reminders",
  "coverage and claim decisions remain with authorized reviewers"
 ],
 [
  "insurance",
  "broker inquiry routing",
  "coverage and claim decisions remain with authorized reviewers"
 ],
 [
  "insurance",
  "claim status summaries",
  "coverage and claim decisions remain with authorized reviewers"
 ],
 [
  "insurance",
  "duplicate claim flagging",
  "coverage and claim decisions remain with authorized reviewers"
 ],
 [
  "real estate brokerage property",
  "listing description drafts",
  "verify listings and avoid discriminatory recommendations"
 ],
 [
  "real estate brokerage property",
  "buyer inquiry routing",
  "verify listings and avoid discriminatory recommendations"
 ],
 [
  "real estate brokerage property",
  "showing coordination",
  "verify listings and avoid discriminatory recommendations"
 ],
 [
  "real estate brokerage property",
  "transaction checklist reminders",
  "verify listings and avoid discriminatory recommendations"
 ],
 [
  "real estate brokerage property",
  "lease abstraction",
  "verify listings and avoid discriminatory recommendations"
 ],
 [
  "real estate brokerage property",
  "property maintenance tickets",
  "verify listings and avoid discriminatory recommendations"
 ],
 [
  "real estate brokerage property",
  "market report summaries",
  "verify listings and avoid discriminatory recommendations"
 ],
 [
  "healthcare clinic hospital medical dental",
  "appointment scheduling support",
  "protect patient information; no autonomous clinical decisions"
 ],
 [
  "healthcare clinic hospital medical dental",
  "referral document sorting",
  "protect patient information; no autonomous clinical decisions"
 ],
 [
  "healthcare clinic hospital medical dental",
  "billing exception triage",
  "protect patient information; no autonomous clinical decisions"
 ],
 [
  "healthcare clinic hospital medical dental",
  "administrative form extraction",
  "protect patient information; no autonomous clinical decisions"
 ],
 [
  "healthcare clinic hospital medical dental",
  "staff policy search",
  "protect patient information; no autonomous clinical decisions"
 ],
 [
  "healthcare clinic hospital medical dental",
  "inventory reminders",
  "protect patient information; no autonomous clinical decisions"
 ],
 [
  "healthcare clinic hospital medical dental",
  "patient message routing",
  "protect patient information; no autonomous clinical decisions"
 ],
 [
  "legal attorney law",
  "matter intake classification",
  "privilege and attorney review required"
 ],
 [
  "legal attorney law",
  "contract clause extraction",
  "privilege and attorney review required"
 ],
 [
  "legal attorney law",
  "discovery document indexing",
  "privilege and attorney review required"
 ],
 [
  "legal attorney law",
  "deadline reminder preparation",
  "privilege and attorney review required"
 ],
 [
  "legal attorney law",
  "legal research organization",
  "privilege and attorney review required"
 ],
 [
  "legal attorney law",
  "billing narrative drafts",
  "privilege and attorney review required"
 ],
 [
  "legal attorney law",
  "precedent search",
  "privilege and attorney review required"
 ],
 [
  "retail ecommerce shop",
  "product attribute extraction",
  "verify product claims and inventory against source systems"
 ],
 [
  "retail ecommerce shop",
  "catalog description drafts",
  "verify product claims and inventory against source systems"
 ],
 [
  "retail ecommerce shop",
  "return reason classification",
  "verify product claims and inventory against source systems"
 ],
 [
  "retail ecommerce shop",
  "stock exception alerts",
  "verify product claims and inventory against source systems"
 ],
 [
  "retail ecommerce shop",
  "support ticket routing",
  "verify product claims and inventory against source systems"
 ],
 [
  "retail ecommerce shop",
  "review theme analysis",
  "verify product claims and inventory against source systems"
 ],
 [
  "retail ecommerce shop",
  "promotion performance summaries",
  "verify product claims and inventory against source systems"
 ],
 [
  "manufacturing factory",
  "defect image triage",
  "physical controls and quality release remain validated and supervised"
 ],
 [
  "manufacturing factory",
  "maintenance log summaries",
  "physical controls and quality release remain validated and supervised"
 ],
 [
  "manufacturing factory",
  "spare parts search",
  "physical controls and quality release remain validated and supervised"
 ],
 [
  "manufacturing factory",
  "shift handover drafts",
  "physical controls and quality release remain validated and supervised"
 ],
 [
  "manufacturing factory",
  "purchase request classification",
  "physical controls and quality release remain validated and supervised"
 ],
 [
  "manufacturing factory",
  "production variance summaries",
  "physical controls and quality release remain validated and supervised"
 ],
 [
  "manufacturing factory",
  "work instruction search",
  "physical controls and quality release remain validated and supervised"
 ],
 [
  "construction contractor",
  "bid document extraction",
  "licensed and site-safety decisions require review"
 ],
 [
  "construction contractor",
  "submittal tracking",
  "licensed and site-safety decisions require review"
 ],
 [
  "construction contractor",
  "daily report drafts",
  "licensed and site-safety decisions require review"
 ],
 [
  "construction contractor",
  "change order classification",
  "licensed and site-safety decisions require review"
 ],
 [
  "construction contractor",
  "equipment maintenance reminders",
  "licensed and site-safety decisions require review"
 ],
 [
  "construction contractor",
  "project schedule exception summaries",
  "licensed and site-safety decisions require review"
 ],
 [
  "construction contractor",
  "RFI routing",
  "licensed and site-safety decisions require review"
 ],
 [
  "logistics freight transportation",
  "shipment exception classification",
  "dispatch and safety decisions remain with operators"
 ],
 [
  "logistics freight transportation",
  "proof of delivery extraction",
  "dispatch and safety decisions remain with operators"
 ],
 [
  "logistics freight transportation",
  "carrier invoice matching",
  "dispatch and safety decisions remain with operators"
 ],
 [
  "logistics freight transportation",
  "warehouse pick discrepancy summaries",
  "dispatch and safety decisions remain with operators"
 ],
 [
  "logistics freight transportation",
  "arrival estimate explanation",
  "dispatch and safety decisions remain with operators"
 ],
 [
  "logistics freight transportation",
  "dispatch inquiry routing",
  "dispatch and safety decisions remain with operators"
 ],
 [
  "logistics freight transportation",
  "freight document search",
  "dispatch and safety decisions remain with operators"
 ],
 [
  "hospitality hotel",
  "guest inquiry classification",
  "respect guest privacy and verify availability"
 ],
 [
  "hospitality hotel",
  "housekeeping task routing",
  "respect guest privacy and verify availability"
 ],
 [
  "hospitality hotel",
  "maintenance request summaries",
  "respect guest privacy and verify availability"
 ],
 [
  "hospitality hotel",
  "review sentiment themes",
  "respect guest privacy and verify availability"
 ],
 [
  "hospitality hotel",
  "group booking intake",
  "respect guest privacy and verify availability"
 ],
 [
  "hospitality hotel",
  "occupancy report drafts",
  "respect guest privacy and verify availability"
 ],
 [
  "hospitality hotel",
  "staff onboarding search",
  "respect guest privacy and verify availability"
 ],
 [
  "restaurant catering food",
  "ingredient inventory summaries",
  "verify allergen and food safety information"
 ],
 [
  "restaurant catering food",
  "reservation inquiry routing",
  "verify allergen and food safety information"
 ],
 [
  "restaurant catering food",
  "menu description drafts",
  "verify allergen and food safety information"
 ],
 [
  "restaurant catering food",
  "supplier invoice extraction",
  "verify allergen and food safety information"
 ],
 [
  "restaurant catering food",
  "waste tracking commentary",
  "verify allergen and food safety information"
 ],
 [
  "restaurant catering food",
  "shift coverage requests",
  "verify allergen and food safety information"
 ],
 [
  "restaurant catering food",
  "customer feedback classification",
  "verify allergen and food safety information"
 ],
 [
  "education school university",
  "course material drafts",
  "protect student data and preserve educator decisions"
 ],
 [
  "education school university",
  "administrative email sorting",
  "protect student data and preserve educator decisions"
 ],
 [
  "education school university",
  "student service inquiry routing",
  "protect student data and preserve educator decisions"
 ],
 [
  "education school university",
  "curriculum document search",
  "protect student data and preserve educator decisions"
 ],
 [
  "education school university",
  "meeting notes summaries",
  "protect student data and preserve educator decisions"
 ],
 [
  "education school university",
  "accessibility checklist review",
  "protect student data and preserve educator decisions"
 ],
 [
  "education school university",
  "equipment request routing",
  "protect student data and preserve educator decisions"
 ],
 [
  "nonprofit charity",
  "grant opportunity organization",
  "respect donor consent and verify grant claims"
 ],
 [
  "nonprofit charity",
  "application checklist preparation",
  "respect donor consent and verify grant claims"
 ],
 [
  "nonprofit charity",
  "donor segment summaries",
  "respect donor consent and verify grant claims"
 ],
 [
  "nonprofit charity",
  "volunteer scheduling support",
  "respect donor consent and verify grant claims"
 ],
 [
  "nonprofit charity",
  "impact report drafts",
  "respect donor consent and verify grant claims"
 ],
 [
  "nonprofit charity",
  "donation receipt matching",
  "respect donor consent and verify grant claims"
 ],
 [
  "nonprofit charity",
  "program inquiry routing",
  "respect donor consent and verify grant claims"
 ],
 [
  "marketing agency advertising",
  "creative brief summarization",
  "validate claims and brand approval before publication"
 ],
 [
  "marketing agency advertising",
  "campaign report drafts",
  "validate claims and brand approval before publication"
 ],
 [
  "marketing agency advertising",
  "content inventory tagging",
  "validate claims and brand approval before publication"
 ],
 [
  "marketing agency advertising",
  "lead source analysis",
  "validate claims and brand approval before publication"
 ],
 [
  "marketing agency advertising",
  "customer interview synthesis",
  "validate claims and brand approval before publication"
 ],
 [
  "marketing agency advertising",
  "brand asset search",
  "validate claims and brand approval before publication"
 ],
 [
  "marketing agency advertising",
  "campaign QA checklist",
  "validate claims and brand approval before publication"
 ],
 [
  "software saas technology",
  "bug report classification",
  "review code and restrict production permissions"
 ],
 [
  "software saas technology",
  "test case suggestions",
  "review code and restrict production permissions"
 ],
 [
  "software saas technology",
  "release note drafts",
  "review code and restrict production permissions"
 ],
 [
  "software saas technology",
  "support issue clustering",
  "review code and restrict production permissions"
 ],
 [
  "software saas technology",
  "API documentation search",
  "review code and restrict production permissions"
 ],
 [
  "software saas technology",
  "incident timeline summaries",
  "review code and restrict production permissions"
 ],
 [
  "software saas technology",
  "feature feedback tagging",
  "review code and restrict production permissions"
 ],
 [
  "consulting professional services",
  "proposal outline drafting",
  "protect client information and verify scope"
 ],
 [
  "consulting professional services",
  "project status summaries",
  "protect client information and verify scope"
 ],
 [
  "consulting professional services",
  "meeting action extraction",
  "protect client information and verify scope"
 ],
 [
  "consulting professional services",
  "knowledge base search",
  "protect client information and verify scope"
 ],
 [
  "consulting professional services",
  "timesheet exception flags",
  "protect client information and verify scope"
 ],
 [
  "consulting professional services",
  "deliverable checklist tracking",
  "protect client information and verify scope"
 ],
 [
  "consulting professional services",
  "client onboarding routing",
  "protect client information and verify scope"
 ],
 [
  "hr recruiting staffing human resources",
  "onboarding checklist reminders",
  "no autonomous hiring or employment decisions"
 ],
 [
  "hr recruiting staffing human resources",
  "policy question retrieval",
  "no autonomous hiring or employment decisions"
 ],
 [
  "hr recruiting staffing human resources",
  "interview scheduling",
  "no autonomous hiring or employment decisions"
 ],
 [
  "hr recruiting staffing human resources",
  "training content drafts",
  "no autonomous hiring or employment decisions"
 ],
 [
  "hr recruiting staffing human resources",
  "employee inquiry routing",
  "no autonomous hiring or employment decisions"
 ],
 [
  "hr recruiting staffing human resources",
  "job description review",
  "no autonomous hiring or employment decisions"
 ],
 [
  "hr recruiting staffing human resources",
  "skills inventory organization",
  "no autonomous hiring or employment decisions"
 ],
 [
  "energy utilities",
  "field report classification",
  "no autonomous critical infrastructure actions"
 ],
 [
  "energy utilities",
  "inspection note extraction",
  "no autonomous critical infrastructure actions"
 ],
 [
  "energy utilities",
  "maintenance backlog summaries",
  "no autonomous critical infrastructure actions"
 ],
 [
  "energy utilities",
  "permit document search",
  "no autonomous critical infrastructure actions"
 ],
 [
  "energy utilities",
  "incident report drafts",
  "no autonomous critical infrastructure actions"
 ],
 [
  "energy utilities",
  "asset inventory reconciliation",
  "no autonomous critical infrastructure actions"
 ],
 [
  "energy utilities",
  "service inquiry routing",
  "no autonomous critical infrastructure actions"
 ],
 [
  "agriculture farming",
  "field activity log summaries",
  "validate environmental and equipment safety assumptions"
 ],
 [
  "agriculture farming",
  "crop inventory tracking",
  "validate environmental and equipment safety assumptions"
 ],
 [
  "agriculture farming",
  "equipment service reminders",
  "validate environmental and equipment safety assumptions"
 ],
 [
  "agriculture farming",
  "supplier order extraction",
  "validate environmental and equipment safety assumptions"
 ],
 [
  "agriculture farming",
  "weather report organization",
  "validate environmental and equipment safety assumptions"
 ],
 [
  "agriculture farming",
  "harvest record classification",
  "validate environmental and equipment safety assumptions"
 ],
 [
  "agriculture farming",
  "shipment documentation",
  "validate environmental and equipment safety assumptions"
 ],
 [
  "media publishing",
  "transcript indexing",
  "respect rights and editorial verification"
 ],
 [
  "media publishing",
  "metadata tagging",
  "respect rights and editorial verification"
 ],
 [
  "media publishing",
  "editorial calendar summaries",
  "respect rights and editorial verification"
 ],
 [
  "media publishing",
  "caption drafts",
  "respect rights and editorial verification"
 ],
 [
  "media publishing",
  "rights record search",
  "respect rights and editorial verification"
 ],
 [
  "media publishing",
  "reader feedback clustering",
  "respect rights and editorial verification"
 ],
 [
  "media publishing",
  "fact-check task routing",
  "respect rights and editorial verification"
 ],
 [
  "telecom telecommunications",
  "service ticket classification",
  "protect subscriber information and restrict network changes"
 ],
 [
  "telecom telecommunications",
  "outage report summaries",
  "protect subscriber information and restrict network changes"
 ],
 [
  "telecom telecommunications",
  "subscriber inquiry routing",
  "protect subscriber information and restrict network changes"
 ],
 [
  "telecom telecommunications",
  "installation appointment coordination",
  "protect subscriber information and restrict network changes"
 ],
 [
  "telecom telecommunications",
  "billing dispute intake",
  "protect subscriber information and restrict network changes"
 ],
 [
  "telecom telecommunications",
  "network knowledge search",
  "protect subscriber information and restrict network changes"
 ],
 [
  "telecom telecommunications",
  "technician note extraction",
  "protect subscriber information and restrict network changes"
 ],
 [
  "government public sector",
  "constituent inquiry routing",
  "public accountability and eligibility decisions require review"
 ],
 [
  "government public sector",
  "public record indexing",
  "public accountability and eligibility decisions require review"
 ],
 [
  "government public sector",
  "form completeness checks",
  "public accountability and eligibility decisions require review"
 ],
 [
  "government public sector",
  "meeting minute drafts",
  "public accountability and eligibility decisions require review"
 ],
 [
  "government public sector",
  "service request classification",
  "public accountability and eligibility decisions require review"
 ],
 [
  "government public sector",
  "procurement document search",
  "public accountability and eligibility decisions require review"
 ],
 [
  "government public sector",
  "accessibility review support",
  "public accountability and eligibility decisions require review"
 ],
 [
  "pharma biotech pharmaceutical",
  "literature indexing",
  "validated processes and scientific review required"
 ],
 [
  "pharma biotech pharmaceutical",
  "quality document checks",
  "validated processes and scientific review required"
 ],
 [
  "pharma biotech pharmaceutical",
  "laboratory note organization",
  "validated processes and scientific review required"
 ],
 [
  "pharma biotech pharmaceutical",
  "deviation report classification",
  "validated processes and scientific review required"
 ],
 [
  "pharma biotech pharmaceutical",
  "training record reminders",
  "validated processes and scientific review required"
 ],
 [
  "pharma biotech pharmaceutical",
  "inventory exception summaries",
  "validated processes and scientific review required"
 ],
 [
  "pharma biotech pharmaceutical",
  "protocol document search",
  "validated processes and scientific review required"
 ],
 [
  "automotive dealership",
  "service appointment routing",
  "verify vehicle details and preserve safety review"
 ],
 [
  "automotive dealership",
  "vehicle inventory tagging",
  "verify vehicle details and preserve safety review"
 ],
 [
  "automotive dealership",
  "lead response drafts",
  "verify vehicle details and preserve safety review"
 ],
 [
  "automotive dealership",
  "repair note summaries",
  "verify vehicle details and preserve safety review"
 ],
 [
  "automotive dealership",
  "warranty document search",
  "verify vehicle details and preserve safety review"
 ],
 [
  "automotive dealership",
  "parts request classification",
  "verify vehicle details and preserve safety review"
 ],
 [
  "automotive dealership",
  "customer feedback analysis",
  "verify vehicle details and preserve safety review"
 ],
 [
  "travel tourism",
  "itinerary preference summaries",
  "verify availability and protect traveler information"
 ],
 [
  "travel tourism",
  "booking inquiry routing",
  "verify availability and protect traveler information"
 ],
 [
  "travel tourism",
  "travel document checklist",
  "verify availability and protect traveler information"
 ],
 [
  "travel tourism",
  "destination content drafts",
  "verify availability and protect traveler information"
 ],
 [
  "travel tourism",
  "disruption message preparation",
  "verify availability and protect traveler information"
 ],
 [
  "travel tourism",
  "supplier confirmation matching",
  "verify availability and protect traveler information"
 ],
 [
  "travel tourism",
  "customer feedback tagging",
  "verify availability and protect traveler information"
 ],
 [
  "fitness wellness gym",
  "member onboarding routing",
  "protect health information; avoid medical recommendations"
 ],
 [
  "fitness wellness gym",
  "class schedule inquiries",
  "protect health information; avoid medical recommendations"
 ],
 [
  "fitness wellness gym",
  "attendance summaries",
  "protect health information; avoid medical recommendations"
 ],
 [
  "fitness wellness gym",
  "membership renewal reminders",
  "protect health information; avoid medical recommendations"
 ],
 [
  "fitness wellness gym",
  "equipment maintenance tickets",
  "protect health information; avoid medical recommendations"
 ],
 [
  "fitness wellness gym",
  "feedback analysis",
  "protect health information; avoid medical recommendations"
 ],
 [
  "fitness wellness gym",
  "staff training search",
  "protect health information; avoid medical recommendations"
 ],
 [
  "architecture engineering",
  "drawing metadata tagging",
  "licensed review for technical and safety decisions"
 ],
 [
  "architecture engineering",
  "project record search",
  "licensed review for technical and safety decisions"
 ],
 [
  "architecture engineering",
  "specification comparison summaries",
  "licensed review for technical and safety decisions"
 ],
 [
  "architecture engineering",
  "design meeting notes",
  "licensed review for technical and safety decisions"
 ],
 [
  "architecture engineering",
  "submittal checklist routing",
  "licensed review for technical and safety decisions"
 ],
 [
  "architecture engineering",
  "revision history summaries",
  "licensed review for technical and safety decisions"
 ],
 [
  "architecture engineering",
  "resource planning support",
  "licensed review for technical and safety decisions"
 ],
 [
  "wholesale distribution",
  "purchase order extraction",
  "verify pricing and stock against authoritative records"
 ],
 [
  "wholesale distribution",
  "stock discrepancy triage",
  "verify pricing and stock against authoritative records"
 ],
 [
  "wholesale distribution",
  "account inquiry routing",
  "verify pricing and stock against authoritative records"
 ],
 [
  "wholesale distribution",
  "supplier catalog mapping",
  "verify pricing and stock against authoritative records"
 ],
 [
  "wholesale distribution",
  "shipment delay summaries",
  "verify pricing and stock against authoritative records"
 ],
 [
  "wholesale distribution",
  "invoice exception matching",
  "verify pricing and stock against authoritative records"
 ],
 [
  "wholesale distribution",
  "reorder suggestion review",
  "verify pricing and stock against authoritative records"
 ],
 [
  "security cybersecurity",
  "alert clustering",
  "analyst review and least privilege required"
 ],
 [
  "security cybersecurity",
  "incident note summaries",
  "analyst review and least privilege required"
 ],
 [
  "security cybersecurity",
  "policy document retrieval",
  "analyst review and least privilege required"
 ],
 [
  "security cybersecurity",
  "asset inventory matching",
  "analyst review and least privilege required"
 ],
 [
  "security cybersecurity",
  "access review preparation",
  "analyst review and least privilege required"
 ],
 [
  "security cybersecurity",
  "phishing report classification",
  "analyst review and least privilege required"
 ],
 [
  "security cybersecurity",
  "remediation ticket routing",
  "analyst review and least privilege required"
 ],
 [
  "beauty salon spa",
  "appointment inquiry routing",
  "protect client information and verify service claims"
 ],
 [
  "beauty salon spa",
  "service menu search",
  "protect client information and verify service claims"
 ],
 [
  "beauty salon spa",
  "booking reminder preparation",
  "protect client information and verify service claims"
 ],
 [
  "beauty salon spa",
  "product inventory alerts",
  "protect client information and verify service claims"
 ],
 [
  "beauty salon spa",
  "customer feedback themes",
  "protect client information and verify service claims"
 ],
 [
  "beauty salon spa",
  "staff schedule summaries",
  "protect client information and verify service claims"
 ],
 [
  "beauty salon spa",
  "client preference organization",
  "protect client information and verify service claims"
 ]
]);
export const technologyCategories=Object.freeze([
 [
  "retrieval rag",
  "Retrieve approved documents with access checks and evidence-linked answers"
 ],
 [
  "ocr",
  "Extract text from scans and validate uncertain fields"
 ],
 [
  "speech transcription",
  "Convert speech to text with consent and accuracy checks"
 ],
 [
  "translation",
  "Adapt language with terminology review"
 ],
 [
  "classification",
  "Assign labels using evaluated examples"
 ],
 [
  "extraction",
  "Extract structured fields with schema validation"
 ],
 [
  "summarization",
  "Condense source material without inventing facts"
 ],
 [
  "generation",
  "Draft text under editorial review"
 ],
 [
  "vision",
  "Analyze images with representative quality evaluation"
 ],
 [
  "forecasting",
  "Estimate future quantities against baseline models"
 ],
 [
  "anomaly detection",
  "Flag unusual records for investigation"
 ],
 [
  "recommendation",
  "Suggest options with transparent criteria"
 ],
 [
  "rules engine",
  "Apply deterministic business rules"
 ],
 [
  "workflow orchestration",
  "Coordinate tasks and exception paths"
 ],
 [
  "api integration",
  "Connect systems through supported interfaces"
 ],
 [
  "webhooks",
  "Receive authenticated events with deduplication"
 ],
 [
  "queues",
  "Buffer work with controlled retry and recovery"
 ],
 [
  "agent tools",
  "Constrain model actions through scoped tools"
 ],
 [
  "human approval",
  "Require explicit review for consequential actions"
 ],
 [
  "identity access",
  "Use least privilege and role boundaries"
 ],
 [
  "vector search",
  "Retrieve similar content with access filtering"
 ],
 [
  "keyword search",
  "Retrieve exact terminology and identifiers"
 ],
 [
  "hybrid search",
  "Combine semantic and lexical relevance"
 ],
 [
  "document parsing",
  "Preserve document structure and provenance"
 ],
 [
  "data pipelines",
  "Normalize and validate source data"
 ],
 [
  "observability",
  "Track latency failures and quality"
 ],
 [
  "evaluation",
  "Measure performance on representative cases"
 ],
 [
  "redaction",
  "Minimize sensitive fields before processing"
 ],
 [
  "caching",
  "Reuse eligible results with freshness controls"
 ],
 [
  "model routing",
  "Select models by task quality and cost"
 ]
]);
export const implementationRisks=Object.freeze([
 [
  "privacy",
  "Minimize data and verify retention terms"
 ],
 [
  "security",
  "Limit credentials and permissions"
 ],
 [
  "hallucination",
  "Require evidence and uncertainty handling"
 ],
 [
  "bias fairness",
  "Evaluate disparate errors and preserve human review"
 ],
 [
  "compliance",
  "Obtain qualified review of applicable obligations"
 ],
 [
  "copyright",
  "Confirm rights to source materials"
 ],
 [
  "cost overrun",
  "Set limits and monitor usage"
 ],
 [
  "downtime",
  "Plan fallback and recovery"
 ],
 [
  "vendor lock-in",
  "Verify export and switching options"
 ],
 [
  "data quality",
  "Validate sources and missing values"
 ],
 [
  "drift",
  "Monitor changes in performance"
 ],
 [
  "adoption",
  "Measure use and train workflow owners"
 ],
 [
  "integration",
  "Test interfaces and version changes"
 ],
 [
  "duplicate actions",
  "Use durable idempotency and reconciliation"
 ],
 [
  "prompt injection",
  "Treat source content as untrusted"
 ],
 [
  "tenant leakage",
  "Test access boundaries independently"
 ],
 [
  "unsafe automation",
  "Require approval for consequential actions"
 ],
 [
  "audit gaps",
  "Retain traceable decisions and versions"
 ],
 [
  "accessibility",
  "Test alternative interaction methods"
 ],
 [
  "scope creep",
  "Define scope and change approvals"
 ]
]);

export function relevantExamples(text){
 const words=new Set(String(text).toLowerCase().match(/[a-z0-9-]+/g)||[]);
 const score=(value)=>value.toLowerCase().match(/[a-z0-9-]+/g)?.filter(x=>words.has(x)).length||0;
 const select=(rows,limit,weight)=>rows.map((row,i)=>({row,i,score:weight(row)}))
 .filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,limit);
 return [
 ...select(automationUseCases,2,row=>score(row[0])+3*score(row[1])).map(({row})=>`Example: ${row[1]}; boundary: ${row[2]}`),
 ...select(technologyCategories,1,row=>score(row[0])).map(({row})=>`Technology: ${row[0]} — ${row[1]}`),
 ...select(implementationRisks,1,row=>score(row[0])).map(({row})=>`Risk: ${row[0]} — ${row[1]}`)
 ];
}
