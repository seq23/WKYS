import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {screenFixedPrice,customerRouteProjection} from '../server/implementation-proposal.mjs';
const sql=readFileSync(new URL('../supabase/p1-4a-founder-editorial.sql',import.meta.url),'utf8');
const proposal=readFileSync(new URL('../server/implementation-proposal.mjs',import.meta.url),'utf8');
const founder=readFileSync(new URL('../server/blueprint-founder.mjs',import.meta.url),'utf8');
const checks=[
 ['owner-only AAL2 session',"and coalesce((auth.jwt()->>'aal')='aal2',false)"],
 ['controlled original publication gate','P1.4A exact owner-approved publication required'],
 ['independent proposal review','separate bound independent proposal review required'],
 ['immutable published history','spry_blueprint_history_immutable before update or delete'],
 ['immutable revision content','spry_blueprint_content_immutable before update'],
 ['append-only founder decisions','spry_blueprint_events_immutable before update or delete'],
 ['immutable margin policy history','spry_blueprint_policy_immutable before update or delete'],
 ['unaccepted approval invalidation on policy revision',"and r.state not in ('published','releasing')"],
 ['hold/reject revoke approval',"delete from public.spry_blueprint_approvals where client_id=p_client and revision=p_revision;"],
 ['bounded repeat independent review allowance',"assessment_revision=rev)>=6"],
 ['workspace total bounded review budget',"purpose='publication_review')>=32"],
 ['review charges remain metered','if cost>cfg.assessment_microusd-life then return null'],
 ['review owner enrollment', 'public.spry_blueprint_owners where user_id=p_actor'],
 ['same-key safe delivery retry','delivery may have been sent; reconcile original provider receipt, never resend'],
 ['cost evidence requires re-QA','A changed cost basis can change the commercial route. Never reuse a prior QA'],
 ['scope evidence requires re-QA','Scope changes are material to both report/proposal review'],
 ['policy change requires re-QA','A new active commercial/editorial policy invalidates existing unpublished review sign-off'],
 ['cost audit immutable','spry_blueprint_cost_audit_immutable before update or delete'],
 ['rate audit immutable','spry_blueprint_rate_audit_immutable before update or delete'],
 ['scope audit immutable','spry_blueprint_scope_audit_immutable before update or delete'],
 ['retry audit immutable','spry_blueprint_retry_audit_immutable before update or delete'],
 ['bounded editorial regeneration per assessment',"purpose='editorial_regeneration' and assessment_revision=rev)>=2"],
 ['bounded editorial regeneration per workspace',"purpose='editorial_regeneration')>=12"],
 ['regeneration eligibility requires private nonpublished revision',"and r.state in ('needs_qa','ready_for_founder_review','held','rejected')"]
];
for(const [name,fragment] of checks)assert(sql.includes(fragment),`Missing source guard: ${name}`);
assert(founder.includes("purpose:'editorial_regeneration'")&&founder.includes('assessmentModel(env,serviceRpc,messages,'),'Founder regeneration must use durable metered provider calls');
assert(!founder.includes('model(env,messages,serviceRpc)'),'Unmetered or generic founder regeneration is forbidden');
assert(proposal.includes('validateCostEvidence(costEvidence'), 'cost evidence must be required');
assert(!proposal.includes('blueprintAlreadyPaid'), 'caller-provided paid flag must not grant credit');
assert(!proposal.includes('validateCostInput(costs)'), 'unattributed costs must not confer eligibility');
const sample={scope:{bounded:true},dependenciesResolved:true,creditEligible:true,verifiedBlueprintPayment:false,clientId:'11111111-1111-4111-8111-111111111111',proposalRevision:1,marginBasisPoints:6500,policyVersion:1};
assert.equal(screenFixedPrice({...sample,costs:{implementation_labor:100},blueprintAlreadyPaid:true}).route,'COST_EVIDENCE_MISSING');
const full= ['implementation_labor','partners','ai_usage','infrastructure','qa','support_reserve','contingency','blueprint_fulfillment','other_attributable'].map((category,i)=>({category,client_id:sample.clientId,proposal_revision:1,attribution_id:'bill-'+i,applicable:false,quantity:0,unit_rate_cents:0,total_cents:0,upper_bound_cents:0,currency:'USD',source:'Documented non-applicability for this scope',evidence_date:'2026-12-01',evidence_status:'not_applicable',confidence:'high',responsible_party:'WKYS owner'}));
assert.equal(screenFixedPrice({...sample,costEvidence:full,blueprintAlreadyPaid:true}).route,'CREDIT_EVIDENCE_MISSING');
assert.equal(screenFixedPrice({...sample,costEvidence:full,verifiedBlueprintPayment:true}).route,'PRELIMINARY_TRANSFORMATION_ELIGIBLE');
const customer=customerRouteProjection(screenFixedPrice({...sample,costEvidence:full,verifiedBlueprintPayment:true}));
assert(!/margin|cost|internal|profit|policy/i.test(JSON.stringify(customer)));
console.log(`P1.4A source invariant checks: ${checks.length} structural guards + evidence-only credit/route tests PASS. SQL catalog smoke requires disposable PostgreSQL.`);
