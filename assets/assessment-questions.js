// Her ask 5 Dec 2026: every workflow the buyer lists gets its own plan, so the question asks for at least three, with three
// short examples matched to the role they pick (shown once a role is chosen).
export const workflowExamples=Object.freeze({
 individual:['paying and tracking monthly bills','planning the family calendar and appointments','sorting receipts for tax season'],
 solo:['sending invoices after each project','turning your notes into weekly social posts','onboarding a new client'],
 multi_venture:['rolling up weekly numbers across ventures','drafting investor updates','approving shared vendor bills'],
 combined:['paying and tracking personal bills','sending client invoices','handing receipts to your bookkeeper each month'],
 owner:['month-end invoicing','onboarding new customers','building the weekly staff schedule'],
 division:['preparing the monthly operating review','triaging escalations across units','explaining budget variances each quarter'],
 functional:['the weekly status report for leadership','vendor invoice approvals','new hire onboarding'],
 ai_leader:['intake and triage of AI use-case requests','pilot adoption reporting','reviewing AI policy exceptions'],
 technology:['access request approvals','incident summary write-ups','software license renewals'],
 pe:['the monthly portfolio KPI pack','board deck preparation','tracking the 100-day plan'],
 champion:['turning meeting notes into action items','the weekly team status report','handling requests from other teams'],
 unknown:['month-end invoicing','weekly status reports','onboarding new customers']
});
export function workflowsQuestion(a={}){const ex=workflowExamples[a.buyer_family];return 'List at least 3 recurring workflows, one per line, and list every one you have (the 15 with the biggest impact get full plans): trigger, steps, tools, weekly frequency, time per run and what a good output looks like.'+(ex?' For example: '+ex.join('; ')+'.':'')+' Estimates are fine.';}
export const questions=[['profile','Tell us about your role, businesses and major responsibilities.'],['goals','What outcomes do you want in the next 12 months?'],['tools','Which devices, software, subscriptions and AI tools do you use?'],['data','Where is your information stored, and who needs access?'],['friction','Which repeated tasks, bottlenecks or decisions consume your time?'],['skills','What can you already do with AI, and what would you like to learn?'],['budget','What setup and monthly operating budget would be comfortable?'],['security','What information or actions must remain private or require your approval?'],['success','How would you measure a successful AI implementation?'],['workflows',workflowsQuestion()],['team','Who performs or approves these tasks? Identify roles, handoffs, and which actions must always require human approval.'],['economics','What is your approximate hourly labor value, current software spending and realistic capacity for training? Distinguish cash savings from freed time.'],['constraints','List required integrations, data retention rules, unacceptable errors and fallback procedures. Do not include credentials or sensitive records.'],['ownership','Who should own accounts, repositories and documentation after handover? What training and independent operation do you need?']];
export const modules={business:['business','Describe your team, key operational workflows and handoffs.'],build:['build','What software or digital products do you want to build?'],studio:['studio','Describe your content channels, production process and audience needs.'],personal:['personal','Which personal or executive responsibilities should your AI system support?']};
// Public projection of canonical P1.1 scope IDs; parity is checked by regression.
export const scopes=Object.freeze({personal:'Personal life',business:'One business',multi_venture:'Multiple startups or ventures',department:'One department',division:'One division',initiative:'One AI initiative',portfolio_company:'One portfolio company',combined:'Combined personal and business'});
export const buyers=Object.freeze({individual:'Personal automation buyer',solo:'Solopreneur',multi_venture:'Multi-venture operator',combined:'Personal and business operator',owner:'Owner / CEO',division:'Division executive',functional:'Functional executive',ai_leader:'AI transformation leader',technology:'Technology leader',pe:'Portfolio value creation leader',champion:'Internal champion',unknown:'Other / unsure'});
const scopeQuestions={
 personal:[['personal_priorities','Which personal responsibilities or projects are in scope? Use redacted descriptions only.'],['personal_permissions','What may be drafted versus performed? Which messages, purchases, appointments or decisions require your approval?']],
 business:[['business_scope','Name or describe the single business, its size (including one person), services and priority workflow.'],['business_authority','Which accounts and workflow decisions are yours to authorize? Identify any external approvals.']],
 department:[['department_scope','Which department, function, workflows and boundaries are in scope?'],['corporate_approvals','Who owns budget, executive sponsorship, IT/security and procurement approval? Unknown is acceptable.']],
 division:[['division_scope','Which division, operating units and workflows are in scope? What is excluded?'],['corporate_approvals','Who owns budget, executive sponsorship, IT/security and procurement approval? Unknown is acceptable.']],
 initiative:[['initiative_scope','Describe the AI mandate, sponsor, pilot, affected users and intended outcome.'],['corporate_approvals','Who owns budget, executive sponsorship, IT/security and procurement approval? Unknown is acceptable.']],
 portfolio_company:[['portfolio_scope','Identify one portfolio company by alias, its workflows and value-creation mandate.'],['corporate_approvals','Who owns budget, executive sponsorship, IT/security and procurement approval? Unknown is acceptable.']],
 multi_venture:[['venture_inventory','List venture or project aliases, priorities and which projects are excluded from this Blueprint.'],['venture_1','Priority venture 1: alias, workflow, software, authority, budget and approval boundaries.'],['venture_2','Priority venture 2: alias, workflow, software, authority, budget and approval boundaries.'],['venture_isolation','How must venture accounts, data, customers, budgets and deployment permissions remain separate?']],
 combined:[['personal_priorities','Describe personal responsibilities in scope, using redacted summaries.'],['venture_inventory','List business/project aliases and choose the priority business or workflow set.'],['venture_1','Priority business/project: alias, workflow, software, authority, budget and approval boundaries.'],['venture_isolation','How must personal and business accounts, data, budgets and permissions remain separate?'],['personal_permissions','What may be drafted versus performed? Which messages, spending, bookings or decisions require approval?']]
};
// P1.4A discovery is optional for legacy records and explicitly bounded for new customers.
// These are descriptive facts, never credentials, provider authorization or consent to act.
export const customizationDiscovery=Object.freeze([
 ['desired_interfaces','Describe desired dashboards, applications, AI chief-of-staff interfaces or internal tools. Name user roles and tasks; concepts are not live software.'],
 ['software_environment','Describe existing software, devices, systems of record and workflows to preserve or replace. Do not supply credentials.'],
 ['integration_needs','Describe proposed integrations, sources, destinations and data ownership; distinguish read-only from authorized writes.'],
 ['build_buy_preference','State any buy, configure, build or hybrid preference and what evidence would change your mind.'],
 ['design_requirements','Describe customization needs, preferred screens, accessibility and operating constraints.'],
 ['maintenance_preferences','Who should own, maintain and fund any proposed solution, including licenses, hosting and support?'],
 ['implementation_constraints','Describe implementation budget, user permissions, security requirements, approvals and unavailable access, without secrets.']
]);
// One cross-scope optional free-form field: preserved when a customer changes their scope.
// Customer-supplied preferences are untrusted contextual evidence, not authorization to act.
export const customerContextQuestions=Object.freeze([['customer_notes','What matters most to you, and what else should we know? Share priorities, non-negotiables, concerns or background that the structured questions did not capture. Optional; use redacted summaries only.']]);
// Optional inventory supports additional projects without expanding the fixed-price pilot.
export const optionalScopedFields=Object.freeze({multi_venture:[['additional_ventures','Optional: additional venture/project aliases, workflows, tools, budgets and approval boundaries; mark which are out of scope.']],combined:[['additional_ventures','Optional: other business/project aliases and separate tools, budget and approval boundaries; mark what is excluded.']]});
const personalCore={profile:'Describe your role and personal responsibilities. A business or employer is not required.',team:'Who, if anyone, helps with these responsibilities? Identify any delegated tasks and approvals; solo is fine.',economics:'Estimate recurring personal time spent and time you would like to recover. List separately any actual subscription or other avoidable cash costs. Do not assign an hourly wage to personal time.',ownership:'Who should control your own accounts, documents and settings? Describe handover, review and revocation.'};
const combinedCore={economics:'Separate personal time from business capacity and actual avoidable cash costs. Identify the venture each business estimate belongs to; do not pool budgets or count personal time as revenue.'};
const sharedScoped=[['scope_boundary','Define one bounded priority workflow set for this Blueprint and explicitly list exclusions.'],['approval_boundary','List actions that always require approval, including sending, spending, publishing, account changes and sharing data.']];
export function hasScope(a={}){return typeof a.automation_scope==='string'&&Object.hasOwn(scopes,a.automation_scope);}
export function hasBuyer(a={}){return typeof a.buyer_family==='string'&&Object.hasOwn(buyers,a.buyer_family);}
export function scopedQuestions(a={}){return hasScope(a)?[['automation_scope','Automation scope'],['buyer_family','Your role'],...sharedScoped,...scopeQuestions[a.automation_scope]]:[];}
export function optionalIntakeQuestions(a={}){return [...customerContextQuestions,...(hasScope(a)?[...customizationDiscovery,...(optionalScopedFields[a.automation_scope]||[])]:[])];}
export function intakeQuestions(a={}){const labels=a.automation_scope==='personal'?personalCore:a.automation_scope==='combined'?combinedCore:{};return [...questions.map(([k,q])=>[k,labels[k]||(k==='workflows'?workflowsQuestion(a):q)]),...Object.values(modules).filter(([k])=>Array.isArray(a.tracks)&&a.tracks.includes(k)),...scopedQuestions(a)];}
export function allowedIntakeKeys(a={}){return new Set([...questions,...Object.values(modules),...scopedQuestions(a),...optionalIntakeQuestions(a)].map(([k])=>k));}
export function validScopeSelection(a={}){return (!Object.hasOwn(a,'automation_scope')&&!Object.hasOwn(a,'buyer_family'))||(hasScope(a)&&(!Object.hasOwn(a,'buyer_family')||hasBuyer(a)));}
// Legacy completed records remain readable; every new submission must select a scope and buyer.
export function missingScopeSelection(a={}){return [...(!hasScope(a)?[['automation_scope','Choose your automation scope.']]:[]),...(!hasBuyer(a)?[['buyer_family','Choose your role.']]:[])];}
export function usesBusinessFinancialModel(a={}){return a.automation_scope!=='personal';}
export function missingIntake(a={}){const missing=[];if(!Array.isArray(a.tracks)||!a.tracks.length||!a.tracks.every(t=>Object.hasOwn(modules,t))||new Set(a.tracks).size!==a.tracks.length)missing.push(['tracks','Select at least one valid area of interest.']);if(!validScopeSelection(a))missing.push(['automation_scope','Select a valid automation scope and role.']);for(const [k,q] of intakeQuestions(a))if(typeof a[k]!=='string'||a[k].trim().length<(k==='automation_scope'||k==='buyer_family'?1:3))missing.push([k,q]);return missing;}
export function complete(a){return missingIntake(a).length===0;}
