// Deterministic diagnostic model. Estimates are planning assumptions, not empirical claims.
export const tools=[
 ['ai-readiness-assessment','AI Readiness Assessment','Find your strengths, gaps and next three steps across skills, workflow, data, security and governance.'],
 ['ai-roi-calculator','AI ROI Calculator','Select the work you actually do and calculate conservative, base and optimistic productivity value.'],
 ['build-your-ai-team','Build Your AI Team','Design a practical AI workforce with job descriptions, permissions, approvals and a hiring order.'],
 ['ai-ecosystem-builder','AI Ecosystem Builder','Map the software you use, identify missing connections and design a safe integration architecture.'],
 ['ai-time-savings-audit','AI Time Savings Audit','Audit recurring tasks and create a realistic weekly plan for reclaiming time without double counting.'],
 ['industry-ai-opportunity-audit','Industry AI Opportunity Audit','Explore concrete industry workflows, implementation difficulty, data constraints and first pilots.'],
 ['discover','Discover Your Spry','Find whether your project may fit a $10,000 build-and-handover Transformation, custom Partnership from $25,000, or the $1,500 Blueprint first.']
];
// [id, label, category, suggested minutes per occurrence, weekly frequency, recoverable fraction, implementation, review]
export const tasks=[
 ['inbox','Sort and triage email','Communication',20,5,.5,'Classify inbox messages and prepare a priority digest.','Human checks urgent and sensitive mail.'],
 ['reply','Draft email replies','Communication',15,10,.45,'Prepare editable drafts using approved context.','Never send without approval.'],
 ['follow','Follow up with contacts','Communication',10,8,.5,'Generate a due follow-up list and draft messages.','Verify relationship and consent.'],
 ['meeting','Summarize meetings','Communication',30,3,.6,'Turn authorized notes into decisions and action items.','Check attribution and consent to recording.'],
 ['schedule','Coordinate appointments','Operations',15,5,.5,'Suggest available windows and prepare invitations.','Approve bookings and changes.'],
 ['report','Prepare recurring reports','Operations',90,1,.55,'Populate a report from validated source data.','Reconcile figures before distribution.'],
 ['sheet','Update spreadsheets','Operations',30,4,.5,'Map fields and validate imports before writing.','Review exceptions and preserve originals.'],
 ['filing','Organize files and documents','Operations',25,3,.5,'Propose tags and filenames from metadata.','Confirm moves and deletion separately.'],
 ['entry','Copy data between tools','Operations',20,8,.65,'Use a field-mapped integration with duplicate detection.','Validate source and destination counts.'],
 ['invoice','Prepare invoices and expense records','Operations',30,2,.4,'Extract line items and draft reconciliation.','No autonomous payment or accounting decisions.'],
 ['research','Research suppliers or competitors','Research',45,3,.5,'Produce cited comparison briefs and questions.','Verify current sources and commercial terms.'],
 ['reading','Read and summarize long documents','Research',40,4,.55,'Extract key claims and cite source passages.','Check original text for consequential decisions.'],
 ['monitor','Monitor industry developments','Research',25,5,.5,'Create a dated source-backed daily brief.','Separate evidence from inference.'],
 ['slides','Prepare presentations','Content',90,1,.4,'Draft outlines and tables from approved facts.','Review narrative and numbers.'],
 ['social','Write social posts','Content',30,4,.45,'Generate platform-specific draft posts.','Approve public claims and posting.'],
 ['newsletter','Write newsletters','Content',90,1,.45,'Draft a newsletter from verified material.','Check consent and unsubscribe requirements.'],
 ['repurpose','Repurpose existing content','Content',45,2,.6,'Transform owned material into channel-specific variants.','Verify rights and meaning.'],
 ['ideas','Plan content and creative ideas','Content',45,2,.4,'Generate an editorial calendar and briefs.','Choose priorities manually.'],
 ['lead','Research potential customers','Sales & service',30,5,.45,'Build source-backed organization profiles.','No fabricated contacts or unsolicited automation.'],
 ['proposal','Prepare customer proposals','Sales & service',60,2,.4,'Draft scope and exclusions from discovery notes.','Approve price, terms and commitments.'],
 ['crm','Update CRM and handoff notes','Sales & service',20,5,.55,'Extract structured fields and propose changes.','Validate contact identity and duplicates.'],
 ['support','Answer repeated customer questions','Sales & service',15,10,.5,'Retrieve approved knowledge and prepare responses.','Escalate uncertainty and sensitive cases.'],
 ['onboard','Onboard customers or team members','Sales & service',45,2,.4,'Generate tailored checklists and training materials.','Confirm access and ownership.'],
 ['plan','Plan priorities and daily work','Executive & personal',20,5,.35,'Draft a prioritized agenda from authorized tasks.','Human decides tradeoffs.'],
 ['projects','Review projects and deadlines','Executive & personal',45,2,.4,'Summarize milestones, blockers and next actions.','Verify status with owners.'],
 ['prep','Prepare for meetings and decisions','Executive & personal',30,4,.5,'Assemble a decision brief with open questions.','Check evidence and assumptions.'],
 ['personal','Manage personal administration','Executive & personal',30,3,.35,'Create reminders and comparison checklists.','Keep sensitive records out of prompts.'],
 ['learn','Learn new software or skills','Executive & personal',45,3,.25,'Generate guided exercises with feedback.','Check instructions against official docs.']
];
export const categories=[...new Set(tasks.map(t=>t[2]))];
export const roles={Communication:'Communications assistant',Operations:'Operations coordinator',Research:'Research analyst',Content:'Content producer','Sales & service':'Client operations assistant','Executive & personal':'Executive assistant'};
export const industries={
 'Professional services':[['Client intake','Extract requirements into a checklist','Avoid privileged or confidential records'],['Deliverable preparation','Create structured first drafts from approved material','Qualified professional reviews final work'],['Engagement tracking','Flag deadlines and missing inputs','Keep client workspaces separate']],
 'Real estate & property':[['Maintenance intake','Classify requests and draft routing','Human handles safety emergencies'],['Property reporting','Summarize occupancy and expenses','Reconcile against source ledgers'],['Lease administration','Extract dates and obligations','Legal review of interpretations']],
 'Retail & ecommerce':[['Product catalog','Draft descriptions from verified specifications','Verify claims and inventory'],['Order support','Classify status questions and draft answers','No autonomous refunds'],['Inventory review','Flag anomalies and reorder candidates','Owner authorizes purchases']],
 'Creators & media':[['Editorial planning','Create briefs from owned research','Verify rights and sources'],['Content production','Repurpose approved originals','Review voice and claims'],['Sponsorship administration','Track deliverables and due dates','Owner approves agreements']],
 'Investment & finance':[['Research synthesis','Produce cited company and sector briefs','No autonomous investment decisions'],['Document workflow','Extract terms and flag inconsistencies','Protect restricted information'],['Portfolio reporting','Draft reporting from verified figures','Human verifies valuation and disclosure']],
 'Healthcare & wellness':[['Administrative intake','Create nonclinical scheduling checklists','Do not upload patient data to unapproved tools'],['Internal knowledge','Retrieve approved operating procedures','No medical diagnosis or treatment decisions'],['Training','Draft nonclinical training materials','Qualified staff validate accuracy']],
 'Construction & home services':[['Job intake','Convert requests into scoped checklists','Confirm site conditions and safety'],['Scheduling','Suggest crew and job sequences','Dispatcher approves assignments'],['Estimate preparation','Draft line items from approved rates','Human verifies quantities and pricing']],
 'Education & nonprofit':[['Learning materials','Draft differentiated exercises','Educator reviews accuracy and suitability'],['Program administration','Track deadlines and reporting','Protect student and donor information'],['Resource research','Compare public resources with citations','Verify eligibility and terms']],
 'Technology & software':[['Issue triage','Classify bugs and draft reproduction steps','No access to production secrets'],['Documentation','Draft guides from verified interfaces','Test examples against actual code'],['QA planning','Propose test cases and risk boundaries','Human approves deployment']],
 'Other / personal':[['Recurring administration','Build task checklists and draft reminders','Human authorizes external actions'],['Research','Compare options with source links','Verify material facts'],['Learning','Create a practice plan','Check against reliable references']]
};
export const maturity=[['skills','I can use AI to complete a real task and check the output'],['workflow','I have documented repeatable workflows and clear owners'],['data','My source data is organized, accurate and access-controlled'],['security','I know what data may enter AI tools and which actions require approval'],['integration','My tools exchange information through tested integrations'],['measurement','I measure baseline time, quality and failure rates before automating']];
export const software=['Email & calendar','Documents & spreadsheets','CRM','Project management','Accounting','File storage','ChatGPT or other AI assistant','Automation platform','Website / ecommerce','Custom software'];
export const goals=['Save time','Build applications','Improve business operations','Create content','Learn AI','Organize executive or personal life'];
export const safeNum=(v,min,max)=>{const n=Number(v);if(!Number.isFinite(n)||n<min||n>max)throw Error('Check numeric inputs and allowed ranges.');return n;};
export function estimate(items,{weeks=48,rate=75,cost=150,investment=10000,available=40,overlap=15}={}){
 weeks=safeNum(weeks,1,52);rate=safeNum(rate,0,10000);cost=safeNum(cost,0,100000);investment=safeNum(investment,0,1000000);available=safeNum(available,1,168);overlap=safeNum(overlap,0,100);
 if(!Array.isArray(items)||items.length>50)throw Error('Select up to 50 tasks.');const seen=new Set();const rows=items.map(i=>{const t=tasks.find(t=>t[0]===i.id);if(!t&&(!/^custom-[0-9]+$/.test(i.id)||typeof i.label!=='string'||!i.label.trim()||i.label.length>80))throw Error('Invalid task.');if(seen.has(i.id))throw Error('Duplicate task.');seen.add(i.id);const hours=safeNum(i.minutes,1,600)*safeNum(i.frequency,1,100)/60;return {id:i.id,label:t?.[1]||i.label,category:t?.[2]||'Custom',hours,base:hours*(t?.[5]??.25),pilot:t?.[6]||'Document the task and test a draft-only assistant.',review:t?.[7]||'Human verifies output and approves actions.'};});
 const total=rows.reduce((n,r)=>n+r.hours,0);const factor=total?Math.min(1,available/total)*(1-overlap/100):1;const raw=rows.reduce((n,r)=>n+r.base,0);const scenarios=[.5,1,1.35].map(mult=>{const recovered=rows.reduce((n,r)=>n+Math.min(r.hours,r.base*mult),0)*factor;const annual=recovered*weeks*rate;const net=annual-cost*12;return {recovered,annual,net,firstYear:net-investment,payback:net>0?investment/(net/12):null,roi:investment>0?(net-investment)/investment*100:null};});return {rows:rows.map(r=>({...r,recovered:r.base*factor})).sort((a,b)=>b.recovered-a.recovered),total,factor,raw,scenarios,rate,weeks,cost,investment,available,overlap};
}
export function readiness(values){const rows=maturity.map(([id,label])=>({id,label,score:safeNum(values[id]??0,0,4)}));return {score:Math.round(rows.reduce((n,r)=>n+r.score,0)/24*100),rows,weak:rows.filter(r=>r.score<3).sort((a,b)=>a.score-b.score)};}
export function team(rows){return [...categories,'Custom'].map(category=>({role:roles[category]||'Custom workflow assistant',category,tasks:rows.filter(r=>r.category===category)})).filter(r=>r.tasks.length).sort((a,b)=>b.tasks.reduce((s,r)=>s+r.recovered,0)-a.tasks.reduce((s,r)=>s+r.recovered,0));}
export function ecosystem(selected){if(!Array.isArray(selected)||selected.some(x=>!software.includes(x)))throw Error('Unknown software category.');const connections=[['Email & calendar','CRM','Propose contact follow-ups from authorized messages'],['Documents & spreadsheets','File storage','Retrieve approved source documents with access checks'],['CRM','Project management','Create draft customer handoff tasks'],['Accounting','Documents & spreadsheets','Reconcile read-only exports before reporting'],['Website / ecommerce','CRM','Capture consented inquiries with deduplication'],['ChatGPT or other AI assistant','File storage','Retrieve limited approved context; log sources'],['Custom software','Automation platform','Use scoped APIs, retries and audit receipts']];return {connections:connections.filter(([a,b])=>selected.includes(a)&&selected.includes(b)),missing:['File storage','Project management','ChatGPT or other AI assistant'].filter(x=>!selected.includes(x))};}
