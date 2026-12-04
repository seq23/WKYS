// Canonical commercial taxonomy. No provider calls, personal identifiers, or inferred purchasing facts.
// P1.1 only: downstream intake, sales, acquisition and report consumers are later batches.
const rows = (entries) => Object.fromEntries(entries.map(([id, label, aliases = [], extra = {}]) => [id, {label, aliases, ...extra}]));
const freeze = x => { if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.values(x).forEach(freeze); Object.freeze(x); } return x; };
export const taxonomy = freeze({
  version:'wkys-targeting-v1',
  buyers:rows([
    ['individual','Personal automation buyer',['individual buyer','personal productivity buyer']],
    ['solo','Solopreneur',['freelancer','independent consultant','self-employed professional','creator','one-person business']],
    ['multi_venture','Multi-venture operator',['serial entrepreneur','serial founder','startup studio','multi-startup founder']],
    ['combined','Personal and business operator',['founder chief-of-staff buyer','executive personal automation buyer']],
    ['owner','Owner / CEO',['business owner','founder','CEO','chief executive officer']],
    ['division','Division executive',['division president','GM','general manager','regional leader','business unit executive']],
    ['functional','Functional executive',['department head','department director','functional leader']],
    ['ai_leader','AI transformation leader',['chief AI officer','AI enablement leader','AI transformation lead','CAIO']],
    ['technology','Technology leader',['CIO','CTO','enterprise architect','chief information officer','chief technology officer']],
    ['pe','Portfolio value creation leader',['PE operating partner','portfolio operations','holding-company executive','private equity operating partner']],
    ['champion','Internal champion',['chief of staff','strategy director','transformation manager','process improvement manager','internal change agent']]
  ]),
  roles:rows([
    ['individual','Individual', ['personal automation buyer'],{buyer:'individual'}],['solopreneur','Solopreneur',['freelancer','independent consultant','creator','self-employed professional'],{buyer:'solo'}],
    ['serial_founder','Serial founder',['serial entrepreneur','startup studio operator','multi-startup founder'],{buyer:'multi_venture',function:'venture_ops'}],
    ['combined_operator','Combined personal/business operator',['founder chief-of-staff buyer'],{buyer:'combined'}],
    ['owner','Owner',['business owner','founder'],{buyer:'owner'}],['ceo','CEO',['chief executive officer'],{buyer:'owner'}],
    ['gm','General manager',['GM','division president','regional leader','business unit executive'],{buyer:'division'}],['department_head','Department head',['department director','functional leader'],{buyer:'functional'}],
    ['coo','COO',['chief operating officer','operations director'],{buyer:'functional',function:'operations'}],['cfo','CFO',['chief financial officer','finance director'],{buyer:'functional',function:'finance'}],
    ['controller','Controller',[],{buyer:'functional',function:'finance'}],['fpa','FP&A leader',['FP&A'],{buyer:'functional',function:'finance'}],
    ['cro','CRO',['chief revenue officer','sales director'],{buyer:'functional',function:'sales'}],['revops','Revenue operations leader',['RevOps'],{buyer:'functional',function:'sales'}],
    ['cmo','CMO',['chief marketing officer','marketing director'],{buyer:'functional',function:'marketing'}],['cx','Customer experience leader',['CX','contact center director','customer support director'],{buyer:'functional',function:'customer_service'}],
    ['chro','CHRO',['chief human resources officer','HR director'],{buyer:'functional',function:'hr'}],['ld','Learning and development leader',['L&D'],{buyer:'functional',function:'learning'}],
    ['procurement','Procurement leader',['chief procurement officer','procurement director'],{buyer:'functional',function:'procurement'}],['supply_chain','Supply chain leader',['supply chain director'],{buyer:'functional',function:'supply_chain'}],
    ['shared_services','Shared services leader',[],{buyer:'functional',function:'shared_services'}],['admin','Administration leader',[],{buyer:'functional',function:'administration'}],
    ['research','Research leader',[],{buyer:'functional',function:'research'}],['product','Product leader',['chief product officer'],{buyer:'functional',function:'product'}],['engineering','Engineering leader',[],{buyer:'functional',function:'engineering'}],
    ['legal_ops','Legal operations leader',[],{buyer:'functional',function:'legal_ops'}],['compliance','Compliance leader',[],{buyer:'functional',function:'compliance'}],['audit','Internal audit leader',[],{buyer:'functional',function:'internal_audit'}],['quality','Quality assurance leader',['QA director'],{buyer:'functional',function:'quality'}],['facilities','Facilities leader',[],{buyer:'functional',function:'facilities'}],
    ['caio','Chief AI officer',['CAIO'],{buyer:'ai_leader'}],['ai_lead','AI transformation lead',['AI enablement leader','AI adoption lead'],{buyer:'ai_leader'}],
    ['cio','CIO',['chief information officer'],{buyer:'technology',function:'it'}],['cto','CTO',['chief technology officer'],{buyer:'technology'}],['architect','Enterprise architect',[],{buyer:'technology',function:'it'}],['it_lead','IT leader',['IT director'],{buyer:'technology',function:'it'}],
    ['pe_partner','PE operating partner',['private equity operating partner','portfolio value creation executive','portfolio operations','holding-company executive'],{buyer:'pe'}],
    ['chief_of_staff','Chief of staff',[],{buyer:'champion'}],['strategy','Strategy director',[],{buyer:'champion',function:'strategy'}],['transformation','Transformation manager',[],{buyer:'champion'}],['process','Process improvement manager',['internal change agent'],{buyer:'champion',function:'operations'}]
  ]),
  scopes:rows([
    ['personal','Personal life',['personal','personal-only']],['business','One business',['my business','single business']],
    ['multi_venture','Multiple startups or ventures',['multi-startup','multi-business','venture portfolio']],
    ['department','One department',['my department','function']],['division','One division',['business unit','my division']],
    ['initiative','One AI initiative',['AI project','my AI initiative']],['portfolio_company','One portfolio company',['my portfolio company']],
    ['combined','Combined personal and business',['personal and professional','personal/business']]
  ]),
  functions:rows([
    ['operations','Operations',['COO','chief operating officer']],['finance','Finance',['CFO','controller','FP&A','chief financial officer','finance director']],
    ['sales','Sales / revenue operations',['CRO','RevOps','chief revenue officer']],['marketing','Marketing',['CMO','chief marketing officer']],
    ['customer_service','Customer service',['CX','contact center','customer support']],['hr','Human resources',['CHRO','people operations']],
    ['procurement','Procurement',['chief procurement officer','purchasing']],['supply_chain','Supply chain',['logistics operations']],['it','IT',['information technology']],
    ['administration','Administration',['admin','back office']],['research','Research'],['strategy','Strategy'],['product','Product'],['engineering','Engineering'],
    ['learning','Learning and development',['L&D','training']],['legal_ops','Legal operations',['legal ops']],['compliance','Compliance'],['internal_audit','Internal audit'],
    ['quality','Quality assurance',['QA','quality control']],['facilities','Facilities'],['shared_services','Shared services'],['personal_admin','Personal administration',['life admin','household admin']],
    ['venture_ops','Venture operations',['startup operations','cross-venture coordination']],['content','Content production',['creator operations']],['delivery','Service fulfillment',['client delivery']]
  ]),
  industries:rows([
    ['professional_services','Professional services'],['accounting','Accounting'],['consulting','Consulting'],['staffing','Staffing'],['bpo','Business process outsourcing',['BPO']],['agencies','Agencies'],['b2b','B2B services'],['msp','Managed services',['MSP']],['pe_backed','PE-backed companies'],['holding','Holding companies',['holding company']],['search_fund','Search funds',['search fund','independent sponsor']],['franchise','Franchise groups'],['rollup','Roll-ups',['rollups']],['manufacturing','Manufacturing'],['distribution','Wholesale / distribution',['wholesale','distribution']],['real_estate','Real estate'],['property','Property operations',['property management']],['technology','SaaS / technology',['SaaS','software']],['insurance','Insurance operations',['insurance agency'],{risk:'regulated'}],['construction','Construction'],['home_services','Home services',['HVAC']],['logistics','Logistics'],['transport','Transportation'],['hospitality','Hospitality'],['retail','Retail / ecommerce',['ecommerce','retail']],['education','Education administration'],['automotive','Automotive'],['membership','Membership organizations'],['nonprofit','Nonprofits',['nonprofit']],['media','Media'],['telecom','Telecom'],['energy','Energy services'],['agriculture','Commercial agriculture'],['healthcare','Healthcare administration',[],{risk:'regulated'}],['banking','Finance / banking',['banking','financial services'],{risk:'regulated'}],['legal','Legal operations',[],{risk:'regulated'}],['pharma','Pharmaceutical administration',[],{risk:'regulated'}],['utilities','Utilities',[],{risk:'regulated'}],['public_sector','Public-sector suppliers',[],{risk:'regulated'}],['bail','Bail bond agencies',['bail bonds'],{risk:'regulated'}],['personal','Personal / noncommercial',['not a business']],['multi_industry','Multiple industries']
  ]),
  triggers:rows([
    ['mandate','Executive or board AI mandate'],['new_ai_leader','New AI leader'],['planning','Annual planning'],['headcount','Headcount freeze'],['acquisition','Acquisition'],['appointment','Executive appointment'],['stalled','Stalled pilot'],['unused_licenses','Unused AI licenses',['unused Copilot']],['shadow_ai','Shadow AI'],['productivity','Cost or productivity mandate'],['growth','Growth target'],['support_backlog','Customer support backlog'],['integration','Integration project'],['presentation','Leadership presentation'],['vendor','Vendor selection'],['hiring','AI hiring'],['solo_capacity','Solo capacity constraint'],['life_admin','Recurring personal administrative overload'],['venture_overload','Multiple startup coordination overload'],['launch','Startup launch'],['handoff','Repeated manual handoff'],['chief_of_staff','Need for personal / professional coordination']
  ]),
  useCases:rows([
    ['workflow','Workflow inventory and prioritization'],['inbox','Inbox triage and draft communications'],['planning','Scheduling and planning'],['docs','Document organization'],['reminders','Reminders and recurring administration'],['research','Research and learning'],['travel','Travel planning'],['goals','Goal and personal project workflows'],['crm','CRM and client follow-up'],['proposals','Proposal preparation'],['content','Content workflows'],['reporting','Operational reporting'],['support','Customer support triage'],['finance_ops','Finance exception workflows'],['procurement','Procurement preparation'],['fulfillment','Service delivery workflows'],['launch','Launch checklists'],['repo','Repository and website coordination'],['portfolio','Cross-venture prioritization'],['adoption','AI adoption and training'],['quality','Quality inspection exception triage'],['governance','Approval and governance workflows']
  ]),
  pains:rows([
    ['manual','Repetitive manual tasks'],['backlog','Work backlog'],['fragmented','Fragmented tools or records'],['errors','Errors and rework'],['handoff','Handoff delays'],['visibility','Poor operational visibility'],['capacity','Limited staff or solo capacity'],['context','Context switching across ventures'],['scheduling','Scheduling and coordination friction'],['learning','Adoption and training gaps'],['approval','Approval delays'],['privacy','Privacy and access concerns'],['cost','High recurring operating cost']
  ]),
  maturity:rows([['none','Not started'],['exploring','Exploring'],['pilot','Pilot'],['adopting','Adopting'],['scaling','Scaling'],['mature','Established']]),
  purchaseRoles:rows([['self','Self purchaser'],['economic','Economic buyer'],['champion','Champion'],['technical','Technical approver'],['finance','Finance approver'],['procurement','Procurement'],['user','Affected user']]),
  size:rows([['solo','One person'],['micro','2–9'],['small','10–49'],['mid','50–999'],['enterprise','1,000+'],['not_applicable','Not applicable']]),
  budget:rows([['not_established','Funding not established'],['self_funded','Self-funded'],['allocated','Budget allocated'],['approval_required','Budget approval required'],['insufficient','Insufficient funding for current offer']]),
  confidence:rows([['low','Low'],['medium','Medium'],['high','High']]),
  intent:rows([['education','Education'],['assessment','Assessment'],['cost','Cost'],['comparison','Comparison'],['implementation','Implementation'],['roi','ROI / capacity'],['sample','Sample'],['approval','Approval / business case'],['template','Template'],['diagnostic','Diagnostic']]),
  feasibility:rows([['feasible','Feasible within bounded scope'],['conditional','Conditional / approval required'],['unsuitable','Unsuitable']]),
  risk:rows([['ordinary','Ordinary'],['sensitive','Sensitive data or permissions'],['regulated','Regulated workflow'],['safety_critical','Safety-critical'],['cross_boundary','Cross-account / venture boundary']]),
  constraints:rows([['individual','Individual purchasing'],['invoice','Invoice request'],['procurement','Procurement review'],['security','IT/security review'],['finance','Finance approval'],['legal','Legal review'],['consent','Consent required'],['separation','Separate accounts/data/budgets'],['action_approval','Explicit action approval']]),
  objectives:rows([['time','Time recovery'],['capacity','Business capacity'],['cost','Cost reduction'],['quality','Quality improvement'],['coordination','Coordination'],['decision','Decision support'],['adoption','AI adoption'],['risk','Risk reduction']]),
  systems:rows([['email','Email'],['calendar','Calendar'],['documents','Documents'],['crm','CRM'],['accounting','Accounting'],['repositories','Repositories'],['websites','Websites'],['project_management','Project management'],['analytics','Analytics'],['erp','ERP'],['support','Support desk'],['ai_tools','Existing AI tools']]),
  lifecycle:rows([['discovered','Discovered'],['qualified','Qualified'],['nurture','Nurture'],['education','Educational'],['purchased','Purchased'],['excluded','Excluded']]),
  fitWeights:{mandate:25,value:20,funding:15,authority:15,feasibility:10,upgrade:10,friction:5},
  initialHypothesis:{employeeBand:'mid',notAnEligibilityGate:true,cohorts:['operations','shared_services','sales','customer_service','finance','ai_leader','pe','solo','individual','multi_venture','combined']}
});
const key = value => value.normalize('NFKC').toLowerCase().replace(/[\u2010-\u2015]/g,'-').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const dimensions=Object.keys(taxonomy).filter(k=>!['version','fitWeights','initialHypothesis'].includes(k));
const indexes=Object.fromEntries(dimensions.map(d=>{const m=new Map(); for(const [id,r] of Object.entries(taxonomy[d])) for(const a of [id,r.label,...r.aliases]){const k=key(a); if(m.has(k)&&m.get(k)!==id)throw new Error(`Ambiguous alias ${d}: ${a}`);m.set(k,id);}return [d,m];}));
export function normalizeTerm(d,value){if(!Object.hasOwn(indexes,d))throw new TypeError('Unknown taxonomy dimension');if(value==null||value==='')return 'unknown';if(typeof value!=='string'||value.length>160)throw new TypeError('Invalid taxonomy term');return indexes[d].get(key(value))??'unknown';}
// Role title and purchase role are intentionally separate. Functional title aliases resolve to the function, not authority.
export function normalizeRole(title){const role=normalizeTerm('roles',title), entry=taxonomy.roles[role];return {role,buyer:entry?.buyer??normalizeTerm('buyers',title),function:entry?.function??'unknown',purchaseRole:'unknown'};}
const multi=['functions','triggers','useCases','purchaseRoles','constraints','objectives','systems','pains'];
export function normalizeOpportunity(input={}){if(!input||typeof input!=='object'||Array.isArray(input))throw new TypeError('Invalid opportunity');const result={taxonomyVersion:taxonomy.version};for(const d of dimensions){if(multi.includes(d)){const a=input[d]??[];if(!Array.isArray(a)||a.length>50)throw new TypeError(`Invalid ${d}`);result[d]=[...new Set(a.map(v=>normalizeTerm(d,v)))].sort();}else result[d]=normalizeTerm(d,input[d]);}if(result.roles!=='unknown'){const role=taxonomy.roles[result.roles];if(result.buyers==='unknown')result.buyers=role.buyer;if(result.functions.length===0&&role.function)result.functions=[role.function];}return result;}
// Entity key is for explicitly supplied organization domains, never individual identifiers or guessed domains.
export function organizationDomain(value){if(value==null||value==='')return null;if(typeof value!=='string'||value.length>253||/[\s/@?#:%\\]/.test(value))throw new TypeError('Expected organization hostname only');const host=new URL('https://'+value).hostname.toLowerCase().replace(/\.$/,'').replace(/^www\./,'');if(host.split('.').some(label=>label.length>63)||!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z](?:[a-z0-9-]*[a-z0-9])?$/.test(host))throw new TypeError('Invalid organization hostname');return host;}
// Evidence must be explicitly supplied by caller; this evaluator does not authenticate evidence or infer budget.
// 0 = evidenced negative, 0.5 = evidenced partial, 1 = evidenced positive; absent/inferred evidence earns zero.
export function assessFit(factors={}, {risk='unknown',feasibility='unknown'}={}){if(!factors||typeof factors!=='object'||Array.isArray(factors))throw new TypeError('Invalid factors');let score=0,coverage=0;const details={};for(const [id,weight] of Object.entries(taxonomy.fitWeights)){const f=factors[id];if(f==null){details[id]={points:0,status:'unknown',confidence:'unknown'};continue;}if(typeof f!=='object'||!['observed','self_reported','inferred'].includes(f.kind)||![0,.5,1].includes(f.value)||typeof f.evidenceRef!=='string'||!/^[-\w.:]{1,128}$/.test(f.evidenceRef))throw new TypeError(`Invalid evidence for ${id}`);const supported=f.kind!=='inferred';const points=supported?weight*f.value:0;score+=points;if(supported)coverage+=weight;details[id]={points,status:supported?f.kind:'inferred',evidenceRef:f.evidenceRef,confidence:normalizeTerm('confidence',f.confidence)};}const r=normalizeTerm('risk',risk), feas=normalizeTerm('feasibility',feasibility);const restricted=['regulated','safety_critical','cross_boundary','sensitive'].includes(r);return {score,evidenceCoverage:coverage,details,band:score>=80?'priority':score>=60?'nurture':'educational',routing:feas==='unsuitable'||r==='safety_critical'?'exclude':restricted||r==='unknown'||feas!=='feasible'?'review_required':'bounded_assessment_candidate',validatedModel:false};}

// Suitability is distinct from score and cannot authorize any external action.
export function assessOpportunity(input, factors={}){
  const opportunity=normalizeOpportunity(input);
  const industryRisk=taxonomy.industries[opportunity.industries]?.risk;
  const boundary=['multi_venture','combined'].includes(opportunity.scopes);
  const role=taxonomy.roles[opportunity.roles];
  const conflicts=role&&opportunity.buyers!=='unknown'&&role.buyer!==opportunity.buyers;
  const risk=opportunity.risk==='safety_critical'?'safety_critical':industryRisk==='regulated'?'regulated':boundary?'cross_boundary':opportunity.risk;
  const fit=assessFit(factors,{risk,feasibility:opportunity.feasibility});
  if(fit.routing!=='exclude'&&(conflicts||opportunity.scopes==='unknown'||opportunity.buyers==='unknown'||opportunity.industries==='unknown'&&opportunity.scopes!=='personal'))fit.routing='review_required';
  const boundaries=[...(boundary?['separation','action_approval']:[]),...(['sensitive','regulated','cross_boundary','safety_critical'].includes(risk)?['consent','action_approval']:[])];
  return {opportunity,fit,requiredBoundaries:[...new Set(boundaries)],effectiveRisk:risk,roleConflict:Boolean(conflicts),actionAuthorized:false};
}
