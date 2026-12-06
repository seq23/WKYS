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
// All economics are server-side, owner-only advisory calculations.
import {COST_CATEGORIES,validateCostEvidence,costCeiling,minimumPrice,quoteRecommendation} from './implementation-costs.mjs';
import {UPGRADE_BALANCE_CENTS} from './prices.mjs';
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
