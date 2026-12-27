// P1.4: deterministic customer-owned derivatives of a verified publication.
// No current intake, new AI call, provider access or authority to act.
import {need} from './funnel.mjs';
import {implementationProposal} from './implementation-proposal.mjs';
import {financialBlockOf} from './assessment-financial.mjs';
import {oneCheckRows} from './plan-facts.mjs';
const scopeNames=Object.freeze({personal:'Personal automation',business:'One-business / solopreneur automation',multi_venture:'Multi-venture automation',combined:'Combined personal and business automation',department:'Department transformation',division:'Division transformation',initiative:'AI initiative',portfolio_company:'Portfolio-company transformation'});
const gates=Object.freeze({personal:'Account owner: confirm permissions, personal costs and approval for external actions.',business:'Business owner: confirm workflow ownership, spending limits and customer-facing approvals.',multi_venture:'Confirm each venture separately: owner, account, budget, data, deployment and rollback. Do not pool estimates or permissions.',combined:'Confirm separate personal and business owners, permissions and costs. Cross-sharing requires explicit authorization.',department:'Confirm department sponsor, workflow owner, finance, IT/security and procurement as applicable.',division:'Confirm division sponsor and budget owner; obtain upstream/downstream interface approvals.',initiative:'Confirm mandate sponsor, pilot owner, acceptance and stop criteria, IT/security and funding approvals.',portfolio_company:'Confirm the individual portfolio-company sponsor, company management, technology and funding approvals; no cross-company sharing.'});
const label=k=>k.replaceAll('_',' ');
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
const hours=n=>(n/100).toFixed(2)+' hours/year';
const heading=(s,n)=>`${s} — record ${n+1}`;
function select(data,section,fields){return data.sections[section].map((r,i)=>({title:heading(section,i),lines:[...fields.filter(k=>r[k]!==undefined).map(k=>`${label(k)}: ${r[k]}`),`Unknowns / assumptions: ${r.unknowns_or_assumptions}`]}));}
const get=(d,s,...fields)=>select(d,s,fields);
// A v3 roadmap row belongs to one workflow: its record names it (ID and name from the Workflow inventory).
function roadmapGroups(d,fields){const names=Object.fromEntries((d.sections['Workflow inventory']||[]).map(w=>[w.workflow_id,w.name]));
 return oneCheckRows(d.sections['30/60/90 roadmap']).map((r,i)=>({title:heading('30/60/90 roadmap',i),lines:[...(r.workflow_id?[`Workflow: ${r.workflow_id} — ${names[r.workflow_id]??'not in the inventory'}`]:[]),...fields.map(k=>`${label(k)}: ${r[k]}`),`Unknowns / assumptions: ${r.unknowns_or_assumptions}`]}));}
// The optional lists (suggested next workflows under 3 listed; workflows ranked but not planned past 15) when present.
const optional=(d,s,...fields)=>d.sections[s]?select(d,s,fields):[];
const flatten=groups=>groups.flat();
const financialBlock=d=>financialBlockOf(d.report);
function scenarioBlocks(m){const rows=[];const lane=(title,model,kind)=>{if(!model)return;rows.push({title,lines:model.status!=='ready'?[`Status: ${model.status}. No scenario available; confirm missing or invalid inputs.`]:model.scenarios.map(s=>`${s.name} (${s.realization_percent}%): ${kind==='time'?hours(s.annual_recovered_hours_hundredths)+' personal time, not money':`${kind==='business'?hours(s.annual_freed_hours_hundredths)+' capacity; ':''}monthly net cash ${money(s.monthly_net_cash_cents)}; year-one net cash ${money(s.year_one_net_cash_cents)}`}`)});};
 const c=m.scope_economics;if(c?.status==='invalid'){rows.push({title:'Economics unavailable',lines:['Invalid or conflicting scoped inputs; no modeled scenarios may be used.']});return rows;}
 if(c?.personal){lane('Personal time (not monetized)',c.personal.time,'time');lane('Personal cash costs',c.personal.cash,'cash');}
 if(c?.scope==='multi_venture'){if(m.status==='ready')lane('Bounded business workflow set (not a portfolio total)',m,'business');else for(const v of c.ventures||[])lane('Priority venture '+v.slot,v.model,'business');}
 else if(c?.scope!=='personal')lane(c?.scope==='combined'?'Separate business lane':'Bounded business economics',m,'business');return rows;
}
export function decisionDocuments(data){
 need(data?.format==='structured'&&data.sections&&data.financial_model&&financialBlock(data),409,'Decision packet requires a verified structured publication. The original Blueprint remains downloadable.');
 const scope=data.financial_model.scope_economics?.scope,scopeLabel=(Object.hasOwn(scopeNames,scope)?scopeNames[scope]:null)||'Legacy bounded assessment',gate=(Object.hasOwn(gates,scope)?gates[scope]:null)||'Confirm the actual scope, owner, budget, permissions and acceptance criteria before implementation.';
 const meta={version:1,source_sha256:data.report_sha256,published_at:data.published_at||'Unknown',scope:scope||'legacy',scope_label:scopeLabel};
 const summary=get(data,'Executive summary','outcome','strategy','constraints');
 const opportunities=get(data,'Prioritized opportunities','workflow_id','priority','outcome','baseline','owner','dependency','acceptance','fallback','effort');
 const roadmap=roadmapGroups(data,['window','action','owner','dependency','exit_gate']);
 const safety=get(data,'Security and permissions','workflow_id','data_classification','permission','retention','escalation');
 const options=get(data,'Implementation options','workflow_id','approach','tradeoff','scope','exclusion');
 const evidence=(data.evidence||[]).map(e=>({title:`Source ${e.id} — ${e.product}`,lines:[`URL: ${e.source_url}`,`Observed: ${e.checked_at}`,`Evidence digest: ${e.evidence_hash}`,`Price observations: ${(e.price_lines||[]).join('; ')||'None'}`,`Capability observations: ${(e.capability_lines||[]).join('; ')||'None'}`]}));
 const boundary={title:'Decision and authorization boundary',lines:[gate,...(['multi_venture','combined'].includes(scope)?['This packet includes multiple private lanes; review and redact separately for each recipient. No cross-lane data sharing is authorized.']:[]),'Proposed decision: approve only a bounded pilot after confirming prerequisites, actual costs, authorization and acceptance criteria. No approval, purchase, implementation or guarantee is recorded by this document.']};
 const finance={title:'Costs and capacity — exact published block',lines:financialBlock(data).split('\n')};
 const limits={title:'Financial interpretation',lines:['Customer-entered assumptions, not independently verified results. Capacity is not cash; personal time has no assigned wage. Do not add separate venture estimates. Confirm actual quotes, non-overlap and realized savings before committing funds.']};
 const derived=implementationProposal(data);
 const proposalGroups=derived.options.map(o=>({title:`Proposed implementation scope — ${o.workflow_id} (${o.approach})`,lines:[
   `Alternatives: ${o.alternatives}`,`Approach and tradeoffs: ${o.tradeoffs}`,`Verification required: ${o.verification_required}`,
   `Proposed deliverables: ${o.deliverables}`,`Excluded: ${o.exclusions}`,`Dependencies: ${o.dependencies}`,
   `Account permissions: ${o.account_permissions}`,`Customer / implementation responsibilities: ${o.responsibilities}`,
   `Effort assumptions (unverified): ${o.effort_assumptions}`,`Security: ${o.security}`,
   `Acceptance tests: ${o.acceptance_tests}`,`Rollback and recovery: ${o.rollback}`,
   `Deployment and ownership handover: ${o.deployment_handover}`,`Training and support: ${o.training_support}`,
   `Commercial route: ${o.commercial_route}. Requires separate internal profitability screening, defined statement of work and explicit approval. This document does not quote or commit to $10,000 eligibility.`
 ]}));
 const conceptGroups=derived.concepts.map(c=>({title:`Illustrative solution concept — ${c.workflow_id}`,lines:[
   `Modules / screens: ${c.screens_and_modules}`,`User roles: ${c.users_and_roles}`,`Workflow: ${c.workflow}`,
   `Data sources: ${c.data_sources}`,`Integration points: ${c.integrations}`,`Permissions: ${c.permissions}`,
   `Approval queues: ${c.approval_queue}`,`Errors and exceptions: ${c.errors_and_exceptions}`,
   `Dependencies: ${c.dependencies}`,`Acceptance: ${c.acceptance}`,`Ownership: ${c.ownership_and_handover}`,c.disclosure
 ]}));
 const documents=[
 {id:'decision-memo',title:scopeLabel+' decision memo',groups:flatten([summary,[boundary],opportunities,roadmap,[limits],scenarioBlocks(data.financial_model)])},
 {id:'business-case',title:scopeLabel+' investment and time case',groups:flatten([summary,opportunities,[finance,limits,boundary],options,roadmap])},
 {id:'implementation-plan',title:scopeLabel+' implementation plan',groups:flatten([[boundary],get(data,'Workflow inventory','workflow_id','name','trigger','inputs','outputs','tools','bottleneck','frequency','unknowns'),opportunities,optional(data,'Workflows we ranked but did not plan in detail','rank','name','why_lower'),optional(data,'Suggested next workflows','rank','name','outcome','why','first_step','effort'),get(data,'Current technology','tool','use','gap'),get(data,'Architecture','workflow_id','components','data_flow','access_boundary','failure_path'),get(data,'Automation inventory','workflow_id','trigger','automation','human_gate','fallback'),safety,get(data,'AI workforce blueprint','workflow_id','role','duties','permissions','prohibited_actions','supervisor','escalation'),roadmap,get(data,'Three quick wins','workflow_id','action','steps','output','verification'),get(data,'Build specifications','workflow_id','system','steps','messages','dependency','owner','acceptance','failure_path','rollback'),get(data,'Personalized prompt library','workflow_id','purpose','prompt','input_boundary','output_format','verification'),get(data,'Learning curriculum','skill','exercise','success','owner'),get(data,'Ownership transfer','asset','owner','transfer','verification','revocation'),get(data,'Acceptance and rollback','workflow_id','test','expected','failure_action','rollback','owner'),...conceptGroups,...proposalGroups])},
 {id:'procurement-brief',title:scopeLabel+' procurement and access brief',groups:flatten([[boundary],options,get(data,'Technology alternatives','workflow_id','option','alternative','tradeoff','verification'),get(data,'Cost assumptions','workflow_id','setup_cost','recurring_cost','verification'),safety,get(data,'Acceptance and rollback','workflow_id','test','expected','failure_action','rollback','owner'),[limits],evidence.length?evidence:[{title:'Research evidence',lines:['No verified public vendor observations in this publication. Confirm capabilities and quotations before procurement.']}], [{title:'Purchasing checklist',lines:['Confirm vendor identity, current quote, licensing, data processing terms, retention, access, security and support. Obtain required approvals before purchase. No purchase order, contract, verified compliance certification or vendor endorsement is issued.']} ]])}
 ];
 const slides=flatten([[{title:'Decision requested',lines:[scopeLabel, ...boundary.lines]}],summary,get(data,'Prioritized opportunities','workflow_id','priority','outcome','owner','acceptance'),[limits],scenarioBlocks(data.financial_model),roadmapGroups(data,['window','action','owner','exit_gate']),get(data,'Security and permissions','workflow_id','permission','escalation'),get(data,'Acceptance and rollback','workflow_id','test','expected','rollback','owner'),[{title:'Evidence and next decision',lines:[`Canonical report SHA-256: ${data.report_sha256}`,`Published public-source observations: ${data.evidence?.length||0}. Consult the procurement brief for exact observations and verification requirements.`,gate,'Review the private canonical Blueprint before sharing or authorizing a pilot.']}]]);
 return {meta,documents,slides};
}
export function documentText(packet,doc){return [doc.title,'PRIVATE CUSTOMER DERIVATIVE — review and redact before sharing.',`Published: ${packet.meta.published_at}`,`Canonical report SHA-256: ${packet.meta.source_sha256}`,'Derived from approved publication records; not a new assessment or a grant of authority. Raw intake quotes omitted; report narrative may still contain sensitive information.','',...doc.groups.flatMap(g=>[g.title,...g.lines,''])].join('\n');}
