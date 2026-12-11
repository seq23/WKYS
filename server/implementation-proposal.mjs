// P1.4A: deterministic, read-only proposal composition from a VERIFIED structured publication.
// This does not authorize contracting, account connections, pricing, charges or implementation.
import {need} from './funnel.mjs';
import {APPROACHES,recommendedApproach} from './assessment-structure.mjs';
const CUSTOMER_FIELDS=Object.freeze(['approach','deliverables','exclusions','dependencies','account_permissions','responsibilities','effort_assumptions','security','acceptance_tests','rollback','deployment_handover','training_support','commercial_route','approval_required']);
const clean=v=>typeof v==='string'&&v.trim().length>0?v.trim():'Not established; confirm before implementation';
const row=(data,section,id)=>data.sections[section]?.find(x=>x.workflow_id===id)||{};
// Joined fields read as labelled sentences, never pipe-separated columns: the owner pastes this text into the offer the
// customer reads (buyer walk 5 Dec 2026: the released workspace showed "Pilot workbook | Business owner | ...").
const PART_LABELS=Object.freeze({failure_path:'If it fails',rollback:'Rollback',owner:'Owner',transfer:'Handover',revocation:'Access removed',system:'System',steps:'Steps',dependency:'Depends on',data_classification:'Data',retention:'Retention',escalation:'Escalation',test:'Test',expected:'Expected result',failure_action:'If the test fails',asset:'Asset',verification:'Check',permission:'Permissions',access_boundary:'Access boundary'});
const sentence=s=>/[.!?]$/.test(s)?s:s+'.';
const linked=(r,keys)=>keys.map(k=>(PART_LABELS[k]||k)+': '+sentence(clean(r[k]))).join(' ');
export function solutionConcepts(publication){
 need(publication?.format==='structured'&&publication?.sections&&publication?.report_sha256,409,'Verified structured publication required.');
 const workflows=publication.sections['Workflow inventory'];need(Array.isArray(workflows)&&workflows.length>0,409,'Canonical workflow inventory required.');
 return Object.freeze(workflows.map(w=>{
  const architecture=row(publication,'Architecture',w.workflow_id),security=row(publication,'Security and permissions',w.workflow_id),agents=row(publication,'AI workforce blueprint',w.workflow_id),build=row(publication,'Build specifications',w.workflow_id),approvals=row(publication,'Automation inventory',w.workflow_id),accept=row(publication,'Acceptance and rollback',w.workflow_id),ownership=(publication.sections['Ownership transfer']||[])[0]||{};
  return Object.freeze({workflow_id:w.workflow_id,name:clean(w.name),concept_only:true,implemented:false,
   screens_and_modules:clean(build.system),users_and_roles:clean(agents.role),workflow:clean(build.steps),data_sources:clean(w.inputs),integrations:clean(architecture.components),permissions:clean(security.permission),approval_queue:clean(approvals.human_gate),errors_and_exceptions:linked(build,['failure_path','rollback']),dependencies:clean(build.dependency),acceptance:linked(accept,['test','expected']),ownership_and_handover:linked(ownership,['owner','transfer','revocation']),
   disclosure:'Conceptual architecture only. No customer application, connection, automation or deployment has been implemented.'});
 }));
}
export function implementationProposal(publication){
 const concepts=solutionConcepts(publication),options=[];
 for(const c of concepts){const id=c.workflow_id,option=row(publication,'Implementation options',id),alternative=row(publication,'Technology alternatives',id),safety=row(publication,'Security and permissions',id),build=row(publication,'Build specifications',id),accept=row(publication,'Acceptance and rollback',id),ownership=(publication.sections['Ownership transfer']||[])[0]||{},cost=row(publication,'Cost assumptions',id),arch=row(publication,'Architecture',id),auto=row(publication,'Automation inventory',id);
  options.push(Object.freeze({workflow_id:id,approach:recommendedApproach(option.approach)||'UNDETERMINED',alternatives:clean(alternative.alternative),tradeoffs:clean(option.tradeoff),verification_required:clean(alternative.verification),deliverables:'SPRY builds, configures and hands over: '+linked(build,['system','steps'])+' Access grants, account approvals and admin settings inside the customer\u2019s own systems stay with whoever owns those accounts on the customer\u2019s side (the owner, in a one-person business); SPRY prepares each one and walks them through it.',exclusions:clean(option.exclusion),dependencies:linked(build,['dependency','failure_path']),account_permissions:'Permissions: '+sentence(clean(safety.permission))+' Access boundary: '+sentence(clean(arch.access_boundary)),responsibilities:clean(build.owner),effort_assumptions:sentence(clean(cost.verification))+' SPRY performs these build steps, except access grants and approvals, which the customer\u2019s account owner makes with SPRY guiding: '+clean(build.steps),security:linked(safety,['data_classification','retention','escalation']),acceptance_tests:linked(accept,['test','expected']),rollback:linked(accept,['failure_action','rollback']),deployment_handover:linked(ownership,['asset','owner','transfer','verification','revocation']),training_support:'Training, support duration and third-party costs must be defined in an approved statement of work.',commercial_route:'PENDING_ELIGIBILITY_SCREEN',approval_required:'Separate authorized statement of work and customer/owner acceptance required before any implementation.',cost_assumptions_verified:false}));
 }
 return Object.freeze({version:'wkys-proposal-v1',source_sha256:publication.report_sha256,source:'verified_private_blueprint',status:'ADVISORY_ONLY',requires_explicit_approval:true,external_actions_authorized:false,concepts,options,private_cost_model_included:false});
}
// The optional installation offer as the buyer reads it (fresh buyer read of a paid TEST run, 6 Dec 2026: four pages that
// reprinted the Blueprint's options, costs and dependencies, a 5-week schedule for a "30-day" installation, a credit worded
// two ways, "provides access" to private client files). Short and in this order: what it is and whether it fits, price
// and credit (worded as the closing page and the FAQ word it), what we build (one line per workflow, pointing at the
// Blueprint section the PDF numbers), a 4-week schedule, what you provide, the least access. Every detail stays in the
// Blueprint; nothing here repeats it. Neutral "you": a one-person business reads it the same way.
const APPROACH_WORDS=Object.freeze({BUY:'Buy',CONFIGURE:'Configure',BUILD:'Build',HYBRID:'Hybrid'});
const FEW_WORKFLOWS=3;
const bare=s=>String(s??'').replace(/\s+/g,' ').trim().replace(/[.;]+$/,'');
const PARTNERSHIP_FAMILIES=Object.freeze(['pe','multi_venture','division','technology']);
export function defaultProposalRoute({screening,buyerFamily,workflowCount}={}){
 if(screening?.route==='PARTNERSHIP_REVIEW')return 'PARTNERSHIP_REVIEW';
 if(PARTNERSHIP_FAMILIES.includes(buyerFamily)&&Number(workflowCount)>=6)return 'PARTNERSHIP_REVIEW';
 return 'TRANSFORMATION';
}
// approvalLimits: the buyer's own approval answers (business_authority, approval_boundary), quoted as written.
// family: the buyer family (buyerFamily() in server/assessment-structure.mjs). Paid TEST p8 on b4cdbc9 (11 Dec 2026): an
// individual buyer (one person, no business) was offered maintenance "scoped to your systems and team size ... as your
// business changes", and owner QA refused it. The words that depend on who is buying come from this one table.
const ONE_PERSON={personal:{who:'most people',scope:'your own tools and accounts',keep:'your workflows, prompts and tool settings',changes:'your needs change'},
 solo:{who:'most owners',scope:'your own tools and accounts',keep:'your workflows, prompts, checklists and tool connections',changes:'your business changes'}};
const TEAM={who:'most owners',scope:'your systems and team size',keep:'workflows, permissions, SOPs, and tool integrations',changes:'your business changes'};
export const buyerWords=family=>ONE_PERSON[family]||TEAM;
export function customerProposalText(derived,{customerOwner,route,approvalLimits=[],family}={}){
 const words=buyerWords(family);
 const concepts=derived?.concepts||[],options=derived?.options||[];
 const who=typeof customerOwner==='string'&&customerOwner.trim()?customerOwner.trim():'You';
 // Paid TEST p2 on b4cdbc9 (11 Dec 2026): "The office manager approves each stage, signs acceptance" contradicted the
 // buyer's "I sign off on any spend over USD 500 and any change to how we talk to customers", and owner QA refused it.
 // The buyer who signs this installation approves its stages and signs acceptance; the person they name only joins.
 const whoClause=who==='You'?'You approve each stage, sign acceptance and join':'You approve each stage and sign acceptance; '+who+' joins';
 const limits=(Array.isArray(approvalLimits)?approvalLimits:[]).filter(x=>typeof x==='string').map(x=>x.replace(/[\u0000-\u001f\u007f"\u201c\u201d]+/g,' ').replace(/\s+/g,' ').trim().replace(/[.;]+$/,'').slice(0,300)).filter(x=>x.length>=3);
 const approvals='Approvals: '+(limits.length?'Your own approval limits stay exactly as you wrote them (\u201c'+limits.join('\u201d; \u201c')+'\u201d), and every':'Every')+' sign-off each workflow names in the Blueprint (the owner and dependency of each workflow) stays with that person. This installation moves no approval to anyone else.';
 const maintenance=`Ongoing maintenance (optional): After handover, you can add an ongoing maintenance agreement (annual plan with a monthly billing option, scoped to ${words.scope}) to keep ${words.keep} current as ${words.changes}.`;
 const isPartnership=route==='PARTNERSHIP_REVIEW'||route==='partnership';
 const selfServe=options.length>0&&options.length<=FEW_WORKFLOWS&&options.every(o=>o.approach==='CONFIGURE');
 const n=options.length,wf=n===1?'one workflow':n+' workflows';
 const lines=isPartnership?[
  `Fit: This scope spans ${wf} with multi-system, multi-team, or custom build requirements that exceed a standard 30-day ${usd(IMPLEMENTATION_TOTAL_CENTS)} Transformation and fits a Custom SPRY Partnership (Starting at $25,000+).`,
  `Price & Scope: Starting at $25,000 USD; final scope, timeline, and pricing require a separately negotiated and founder-approved Statement of Work. No automatic ${usd(ASSESSMENT_CREDIT_CENTS)} Blueprint credit applies unless separately agreed in writing. Third-party subscriptions are paid directly by you. Nothing here is binding until both parties sign the Partnership Statement of Work.`,
  'What we build:'
 ]:[
  selfServe?`Fit: This plan covers ${wf} and uses only tools you already have, so ${words.who} set it up themselves from this Blueprint. The installation fits when you want it done for you, built, tested and handed over by our team.`
   :`Fit: This plan covers ${wf}${options.some(o=>['BUY','BUILD','HYBRID'].includes(o.approach))?' and adds tools or a build beyond what you have today':''}. You can set it up yourself from this Blueprint; the installation fits when you want our team to build, test and hand it over.`,
  `Price: The ${usd(ASSESSMENT_CREDIT_CENTS)} you paid for this Blueprint can count toward the ${usd(IMPLEMENTATION_TOTAL_CENTS)} 30-day installation for eligible customers. Applied here, ${usd(UPGRADE_BALANCE_CENTS)} USD is due on acceptance through the secure checkout. Third-party subscriptions are not included; you pay those directly. Nothing here is binding until both parties sign the installation agreement.`,
  'What we build:'];
 options.forEach((o,i)=>{const c=concepts.find(x=>x.workflow_id===o.workflow_id)||{},num=bare(o.workflow_id).replace(/^W/,''),name=bare(c.name),sys=bare(c.screens_and_modules),how=APPROACH_WORDS[o.approach]||'Approach to confirm';
  lines.push(`Workflow ${num}${name&&!/^Not established/.test(name)?' · '+name:''} — ${how}: we set it up${sys&&!/^Not established/.test(sys)?' in '+sys:''} and test it, step by step as written in the Blueprint (Build specifications).`);});
 lines.push('Each workflow\u2019s alternatives, boundaries, security, acceptance tests and rollback are exactly as written in the Blueprint (Implementation options, Security and permissions, Acceptance and rollback). This proposal adds no tool, connection or access beyond them.');
 lines.push(approvals);
 if(isPartnership){
  lines.push(
   'Schedule: Phased delivery schedule and acceptance milestones are set in the signed Partnership Statement of Work.',
   `What you provide: ${whoClause} the kickoff, phased acceptance milestones and recorded handover training sessions (anyone else you choose is welcome).`,
   'Access: Only the settings named in each workflow\u2019s build steps, and you make every sign-in and access grant yourself while we guide you. Your private files and records stay redacted or limited to the fields each workflow names. Any access you gave us is removed at handover, and you own every file and account.',
   'Defect correction: For 30 days after acceptance, we correct any defect against the Blueprint\u2019s acceptance tests at no extra charge. New scope needs a written change.',
   maintenance,
   'Next step: Request your custom Partnership scope and quote inside your private workspace or email hello@wekeepyouspry.com.');
 }else{
  lines.push(
   'Schedule: Week 1, kickoff and the account settings each workflow needs; weeks 2 and 3, we build and test; week 4, the acceptance tests with you, handover and training. All within the 30 days; dates are confirmed at kickoff.',
   `What you provide: ${whoClause} the kickoff, the week-4 acceptance tests and two 60-minute recorded training sessions (anyone else you choose is welcome).`,
   'Access: Only the settings named in each workflow\u2019s build steps, and you make every sign-in and access grant yourself while we guide you. Your private files and records stay redacted or limited to the fields each workflow names. Any access you gave us is removed at handover, and you own every file and account.',
   'Defect correction: For 30 days after acceptance, we correct any defect against the Blueprint\u2019s acceptance tests at no extra charge. New scope needs a written change.',
   maintenance);
 }
 return lines.join('\n');
}
// All economics are server-side, owner-only advisory calculations.
import {COST_CATEGORIES,validateCostEvidence,costCeiling,minimumPrice,quoteRecommendation} from './implementation-costs.mjs';
import {UPGRADE_BALANCE_CENTS,ASSESSMENT_CREDIT_CENTS,IMPLEMENTATION_TOTAL_CENTS,usd} from './prices.mjs';
const requiredCosts=COST_CATEGORIES;
export function screenFixedPrice({costEvidence,scope,risks=[],dependenciesResolved=false,creditEligible=false,verifiedBlueprintPayment=false,marginBasisPoints,policyVersion,clientId,proposalRevision,partnershipTermsResolved=false,requireProcessorFeeEvidence=false}={}){
 const fail=(code,details=[])=>({status:'MANUAL_REVIEW',route:code,eligible:false,details,automaticPurchaseAuthorized:false,automaticContractAuthorized:false,private:true});
 if(!scope||typeof scope!=='object'||Array.isArray(scope))return fail('ASSESSMENT_REQUIRED',['Scope not defined']);
 if(scope.unsafe===true||scope.unsupported===true)return fail('UNSUPPORTED_OR_UNSAFE',['Unsafe or unsupported implementation']);
 if(scope.selfService===true)return fail('SELF_SERVICE',['Self-service approach fits']);
 if(!Number.isSafeInteger(marginBasisPoints)||marginBasisPoints<0||marginBasisPoints>9999||!Number.isSafeInteger(policyVersion)||policyVersion<=0)return fail('POLICY_UNAVAILABLE',['Missing or corrupt owner-controlled policy']);
 // Do not present a priced Partnership route merely because the scope is large:
 // authorization, dependencies and all attributable costs must be established first.
 // Complexity can be signaled internally as a potential Partnership, not approval.
 if(!scope.bounded||!dependenciesResolved||!Array.isArray(risks)||risks.length)return fail('ASSESSMENT_REQUIRED',['Scope, dependency, authorization or material risk unresolved',...(scope.substantial===true||scope.enterpriseComplexity===true?['POTENTIAL_PARTNERSHIP']:[])]);
 let total;
 try{total=validateCostEvidence(costEvidence,{clientId,revision:proposalRevision}).costCents;}catch{return fail('COST_EVIDENCE_MISSING',['Complete, attributable cost evidence required',...(scope.substantial===true||scope.enterpriseComplexity===true?['POTENTIAL_PARTNERSHIP']:[])]);}
 // A dedicated, already-included evidence row prevents adding processor costs twice.
 // No guessed Stripe rate or automatic quote. The owner documents the total expected fees.
 if(requireProcessorFeeEvidence){const fee=costEvidence.filter(x=>x.attribution_id==='processor-fee');if(fee.length!==1||fee[0].category!=='other_attributable')return fail('PROCESSOR_FEE_EVIDENCE_MISSING',['Record expected payment processing fees once as other_attributable / processor-fee, using documented evidence.']);}
 if(creditEligible&&!verifiedBlueprintPayment)return fail('CREDIT_EVIDENCE_MISSING',['Verify the authoritative paid order before applying credit']);
 const revenue=1_000_000,ceiling=costCeiling(revenue,marginBasisPoints),eligible=total<=ceiling&&!scope.substantial&&!scope.enterpriseComplexity;
 const route=eligible?'PRELIMINARY_TRANSFORMATION_ELIGIBLE':'PARTNERSHIP_REVIEW';
 const result={status:'PRELIMINARY_ONLY',route,eligible,allAttributableCostCents:total,grossTotalCents:revenue,remainingUpgradeBalanceCents:eligible?(creditEligible?UPGRADE_BALANCE_CENTS:revenue):null,contributionCents:revenue-total,contributionMarginBasisPoints:Number(BigInt(revenue-total)*10000n/BigInt(revenue)),minimumRequiredMarginBasisPoints:marginBasisPoints,maximumAllowedCostCents:ceiling,policyVersion,automaticPurchaseAuthorized:false,automaticContractAuthorized:false,private:true,calibrationRequired:true};
 if(route==='PARTNERSHIP_REVIEW'){
  const minimum=Math.max(2500000,minimumPrice(total,marginBasisPoints));
  result.partnershipStartingCents=2500000;
  result.internalMinimumViablePriceCents=minimum;
  result.internalSuggestedQuoteCents=quoteRecommendation(minimum);
  result.partnershipQuoteStatus=partnershipTermsResolved?'OWNER_APPROVAL_REQUIRED':'TERMS_UNRESOLVED';
 }
 return result;
}
// Explicit customer projection excludes internal cost/economic fields by construction.
export function customerRouteProjection(result){
 if(!result||typeof result!=='object')return {status:'PENDING_REVIEW'};
 if(result.route==='PARTNERSHIP_REVIEW')return {status:'ADVISORY_ONLY',package:'PARTNERSHIP',starting_price_usd:25000,quote:'Custom scope and pricing require a separate approved statement of work.'};
 if(result.route==='PRELIMINARY_TRANSFORMATION_ELIGIBLE')return {status:'ADVISORY_ONLY',package:'TRANSFORMATION',starting_price_usd:10000,quote:'Final eligibility and scope require separate approval.'};
 return {status:'PENDING_REVIEW',package:null,reason:'Implementation recommendation pending review.'};
}
export {APPROACHES,CUSTOMER_FIELDS,requiredCosts};
