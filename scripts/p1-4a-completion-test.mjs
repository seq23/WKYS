import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {costCeiling,minimumPrice,quoteRecommendation,COST_CATEGORIES,validateCostEvidence} from '../server/implementation-costs.mjs';
import {screenFixedPrice,customerRouteProjection} from '../server/implementation-proposal.mjs';
import {blueprintFounder} from '../server/blueprint-founder.mjs';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {parseStructure,renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel,financialInputSnapshot} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {captureRender} from './volume-text.mjs';
import {hash} from '../server/commercial.mjs';
for(const [bps,ceiling] of [[6000,400000],[6500,350000],[7000,300000]]){
 assert.equal(costCeiling(1000000,bps),ceiling);
 assert.equal(costCeiling(2500000,bps),Math.floor(2500000*(10000-bps)/10000));
 assert.equal(minimumPrice(ceiling,bps),1000000);
 assert.equal(minimumPrice(ceiling+1,bps)>1000000,true);
}
assert.equal(minimumPrice(1500000,6500),4285715);
assert.equal(quoteRecommendation(4285715),4300000);
for(const bad of [NaN,Infinity,-1,1.5,'6500',10000,null])assert.throws(()=>costCeiling(1000000,bad));
for(const bad of [-1,0.5,'15',Number.MAX_SAFE_INTEGER+10])assert.throws(()=>minimumPrice(bad,6500));
const clientId='11111111-1111-4111-8111-111111111111',revision=1;
const items=COST_CATEGORIES.map((category,i)=>({category,attribution_id:'unit-'+i,client_id:clientId,proposal_revision:revision,quantity:0,unit_rate_cents:0,total_cents:0,upper_bound_cents:0,currency:'USD',source:'Not applicable to the current independent scope',evidence_date:'2026-12-01',evidence_status:'not_applicable',confidence:'high',responsible_party:'Owner',applicable:false}));
assert.equal(validateCostEvidence(items,{clientId,revision}).costCents,0);
function invalid(edit){const v=structuredClone(items);edit(v);assert.throws(()=>validateCostEvidence(v,{clientId,revision}));}
invalid(v=>v.pop());invalid(v=>v[0].source='none');invalid(v=>v[0].total_cents=-1);invalid(v=>v[0].total_cents=0.3);invalid(v=>v[0].upper_bound_cents=9);invalid(v=>v[0].client_id='other');invalid(v=>v[0].proposal_revision=2);invalid(v=>v[1].attribution_id=v[0].attribution_id);
invalid(v=>{v[0].applicable=true;v[0].quantity=1;v[0].unit_rate_cents=0;v[0].total_cents=0;v[0].upper_bound_cents=0;v[0].evidence_status='quote';v[0].source='Not a genuine zero-cost quote';v[0].confidence='unknown';});
const real=structuredClone(items);real[0]={...real[0],applicable:true,quantity:2,unit_rate_cents:100000,total_cents:200000,upper_bound_cents:350000,evidence_status:'documented_estimate',source:'Internal engineering scope estimate (illustrative only)',confidence:'low'};
assert.equal(validateCostEvidence(real,{clientId,revision}).costCents,350000);
const base={scope:{bounded:true},dependenciesResolved:true,costEvidence:real,clientId,proposalRevision:1,marginBasisPoints:6500,policyVersion:1};
assert.equal(screenFixedPrice(base).eligible,true);
const over=structuredClone(real);over[0].upper_bound_cents=350001;
const routed=screenFixedPrice({...base,costEvidence:over});assert.equal(routed.route,'PARTNERSHIP_REVIEW');assert.equal(routed.eligible,false);assert.equal(routed.internalMinimumViablePriceCents>=2500000,true);assert.equal(routed.remainingUpgradeBalanceCents,null);
assert.equal(screenFixedPrice({...base,marginBasisPoints:undefined}).route,'POLICY_UNAVAILABLE');
assert.equal(screenFixedPrice({...base,costEvidence:real.slice(1)}).route,'COST_EVIDENCE_MISSING');
assert.equal(screenFixedPrice({...base,scope:{unsafe:true}}).route,'UNSUPPORTED_OR_UNSAFE');
assert.equal(screenFixedPrice({...base,scope:{selfService:true}}).route,'SELF_SERVICE');
assert.equal(screenFixedPrice({...base,risks:['missing authorization']}).route,'ASSESSMENT_REQUIRED');
assert.equal(screenFixedPrice({...base,scope:{bounded:false,substantial:true}}).route,'ASSESSMENT_REQUIRED');
assert.equal(screenFixedPrice({...base,scope:{bounded:true,substantial:true},costEvidence:[]}).route,'COST_EVIDENCE_MISSING');
assert.equal(screenFixedPrice({...base,scope:{bounded:true,enterpriseComplexity:true},costEvidence:real}).route,'PARTNERSHIP_REVIEW');
assert.equal(customerRouteProjection(screenFixedPrice({...base,scope:{bounded:true,enterpriseComplexity:true},costEvidence:[]})).status,'PENDING_REVIEW');
assert.equal(screenFixedPrice({...base,creditEligible:true,verifiedBlueprintPayment:false}).route,'CREDIT_EVIDENCE_MISSING');
assert.equal(screenFixedPrice({...base,creditEligible:true,verifiedBlueprintPayment:true}).remainingUpgradeBalanceCents,850000);
const external=customerRouteProjection(routed);assert.equal(external.starting_price_usd,25000);
for(const leaked of ['internalMinimum','Cents','contribution','margin','allAttributable','policyVersion'])assert.equal(JSON.stringify(external).includes(leaked),false);
const fixture=structureFixture(answersFixture);fixture.version=2;
fixture.sections['Implementation options'][0].approach='BUY: Existing software fits basic workflow; CONFIGURE: Adapt approved settings in current software; BUILD: Bespoke private generator requires owner controls; HYBRID: Combine existing spreadsheet with custom review queue. RECOMMENDED: HYBRID';
fixture.sections['Implementation options'][0].tradeoff='BUY: cost is a recurring subscription; maintenance by the vendor; privacy and security depend on its data terms; fit with existing systems is unproven; lock-in is high; effort is low. CONFIGURE: cost is staff time; maintenance by the owner; privacy and security stay in the sheet; fit with existing systems is direct; lock-in is low; effort is moderate. BUILD: cost is build time; maintenance by the team; privacy and security need review; fit with existing systems is custom; lock-in is low; effort is high. HYBRID: cost is mixed; maintenance is shared; privacy and security need both reviews; fit with existing systems is partial; lock-in is medium; effort is moderate.';
fixture.sections['Implementation options'][0].scope='Owner evaluates feature fit and authorization feasibility, total support cost and deployment responsibility';
fixture.sections['Implementation options'][0].exclusion='No unsecured integration, data privacy exception or guaranteed cost saving';
assert.equal(parseStructure(JSON.stringify(fixture),answersFixture).version,2);
fixture.sections['Implementation options'][0].approach=fixture.sections['Implementation options'][0].approach.replace('HYBRID:','ALTERNATIVE:');assert.throws(()=>parseStructure(JSON.stringify(fixture),answersFixture),/Four-way/);
const migration=readFileSync(new URL('../supabase/p1-4a-founder-editorial.sql',import.meta.url),'utf8');
assert(migration.includes('spry_blueprint_auto_publish'));
assert(migration.includes('create or replace function public.spry_guard_publication_binding()'));
assert(migration.includes('spry_blueprint_publication_history'));
assert(migration.includes('spry_blueprint_start_correction'));
assert(migration.includes('spry_blueprint_delivery_retry_audit'));
assert(migration.includes('spry_blueprint_bind_review(p_client uuid,p_revision integer,p_review uuid,p_proposal_review uuid)'));
assert(migration.includes('spry_blueprint_get_version'));
assert(migration.includes('spry_blueprint_retry_delivery'));
assert(!migration.includes('create trigger spry_blueprint_publication_editorial_guard')); // reuse existing trigger
assert(migration.includes('P1.4A exact owner-approved publication required'));assert(migration.includes('spry_blueprint_cost_audit_trigger'));assert(migration.includes('spry_blueprint_owners'));
// An existing published version must NOT exempt a later private correction from cost/scope approval invalidation.
assert(!migration.includes('and not exists(select 1 from public.spry_assessment_publications where client_id=p_client);'));
assert(migration.includes("current_state in ('published','releasing')"));
assert(migration.includes('and approval.export_sha256=r.export_sha256'));
assert(migration.includes('and approval.proposal_sha256=r.proposal_sha256'));
let invoked=[];const ownerRpc=async(name,arg)=>{invoked.push(name);if(name==='spry_blueprint_owner_allowed')return true;if(name==='spry_blueprint_queue')return [];if(name==='spry_blueprint_policy')return {version:1,margin_bps:6500,editorial_mode:'MANUAL_ALL',global_pause:false};if(name==='spry_blueprint_set_policy')return {version:2};throw Error('unexpected RPC '+name)};
const result=await blueprintFounder({path:'admin/blueprints',method:'GET',ownerRpc,serviceRpc:()=>{},env:{},user:{id:clientId},body:{},query:new URLSearchParams()});
assert.equal(result.queue.length,0);assert.equal(result.policy.margin_bps,6500);
await assert.rejects(blueprintFounder({path:'admin/blueprints',method:'GET',ownerRpc:async()=>false,serviceRpc:()=>{},env:{},user:{},body:{},query:new URLSearchParams()}),/owner access/);
await assert.rejects(blueprintFounder({path:'admin/blueprints/policy',method:'POST',ownerRpc,serviceRpc:()=>{},env:{},user:{},body:{expected_version:1,margin_bps:-1,editorial_mode:'MANUAL_ALL',global_pause:false,reason:'Too little margin'},query:new URLSearchParams()}),/policy/);
// Test exact revision's *actual* prepublication PDF/deck/ZIP rendering under owner authorization.
const blueprint=structureFixture(answersFixture),report=attachFinancialModel(renderStructure(blueprint),answersFixture,{draft:true}),digest=await hash(report);
const exportJson={version:1,report_sha256:digest,sections:blueprint.sections,financial_model:calculateFinancialModel(answersFixture),financial_inputs:financialInputSnapshot(answersFixture),evidence:[]};
const candidate={client_id:clientId,revision:3,assessment_revision:2,report,export_json:exportJson,intake:answersFixture,proposal:'',scope_attestation:{bounded:true,dependencies_resolved:true,authorization_verified:true,substantial:false,enterprise_complexity:false,unsafe:false,unsupported:false,self_service:false,credit_requested:true},paid_blueprint:true,history:[{revision:1},{revision:2},{revision:3}],state:'ready_for_founder_review'};
const previewRpc=async(name,args)=>{
 if(name==='spry_blueprint_owner_allowed')return true;
 if(name==='spry_blueprint_get')return candidate;
 if(name==='spry_blueprint_policy')return {version:1,margin_bps:6500,editorial_mode:'MANUAL_ALL',global_pause:false};
 if(name==='spry_blueprint_cost_list')return real.map(x=>({...x,proposal_revision:3}));
 if(name==='spry_blueprint_rate_list')return [];
 if(name==='spry_blueprint_note_get')return null;
 if(name==='spry_blueprint_delivery_status')return {state:'not_published_or_correction_pending'};
 if(name==='spry_blueprint_get_version')return {...candidate,report_sha256:digest};
 if(name==='spry_blueprint_start_correction')return 4;
 if(name==='spry_blueprint_retry_delivery')return {state:'queued',automatically_dispatched:false};
 if(name==='spry_blueprint_attest_scope'||name==='spry_blueprint_rate_save')return true;
 throw Error('Unexpected owner RPC '+name);
};
const authenticated={path:'admin/blueprints/preview',method:'GET',body:{},query:new URLSearchParams({client:clientId,revision:'3',format:'blueprint-pdf'}),ownerRpc:previewRpc,serviceRpc:()=>{},env:{BLUEPRINT_RENDER:captureRender()},user:{id:clientId}};
for(const [format,signature] of [['blueprint-pdf','%PDF'],['workbook-pdf','%PDF'],['plan-tracker','PK'],['handoff-zip','PK'],['leadership-slides','PK'],['json','{']]){
 authenticated.query.set('format',format);const response=await blueprintFounder(authenticated);
 assert(response instanceof Response);assert.equal(response.status,200);
 assert.match(response.headers.get('cache-control'),/no-store/);
 assert.equal(response.headers.get('x-wkys-editorial-preview'),'private-unpublished');
 assert(Buffer.from(await response.arrayBuffer()).subarray(0,signature.length).toString('utf8')===signature);
}
// PD142: the founder's unpublished preview has no Blueprint ID yet and says it comes at publication, never "none".
{const r=captureRender();authenticated.query.set('format','blueprint-pdf');await blueprintFounder({...authenticated,env:{BLUEPRINT_RENDER:r}});
 assert.match(r.html,/Blueprint ID:? assigned at publication/,'preview: ID assigned at publication');assert.doesNotMatch(r.html,/predates Blueprint IDs/,'preview never says the order has no ID');}
authenticated.query.set('revision','2');await assert.rejects(blueprintFounder(authenticated),/revision changed/);authenticated.query.set('revision','3');
authenticated.query.set('format','exfiltrate');await assert.rejects(blueprintFounder(authenticated),/Unsupported preview/);
for(const retired of ['pdf','xlsx','decision-zip','leadership-pptx']){authenticated.query.set('format',retired);await assert.rejects(blueprintFounder(authenticated),/Unsupported preview/,'the retired '+retired+' is never previewed');}
authenticated.query.set('format','blueprint-pdf');await assert.rejects(blueprintFounder({...authenticated,ownerRpc:async()=>false}),/owner access/);
const detail=await blueprintFounder({...authenticated,path:'admin/blueprints/detail'});
// Intake v2 (11 Dec 2026): every draft carries the read-only intake summary card; this candidate's intake is v1 (free text).
assert.equal(detail.intake_summary?.version,1,'intake summary served on every draft');assert.match(detail.intake_summary.note,/v1 intake/);
assert.equal(detail.screening.route,'PRELIMINARY_TRANSFORMATION_ELIGIBLE');
assert.equal(detail.delivery.state,'not_published_or_correction_pending');
const prior=await blueprintFounder({...authenticated,path:'admin/blueprints/revision'});assert.equal(prior.revision.report_sha256,digest);assert.equal(detail.screening.remainingUpgradeBalanceCents,850000);assert.equal(detail.customer_route.starting_price_usd,10000);
assert(!JSON.stringify(detail.customer_route).includes('CostCents'));assert.equal(detail.rate_assumptions.length,0);
const flags=candidate.scope_attestation;assert.equal((await blueprintFounder({...authenticated,path:'admin/blueprints/attest-scope',method:'POST',body:{client_id:clientId,revision:3,flags,basis:'Confirmed by owner through signed authorization and bounded scope.',reason:'Owner verified the scope details for preliminary routing.'}})).saved,true);
assert.equal((await blueprintFounder({...authenticated,path:'admin/blueprints/rate-save',method:'POST',body:{client_id:clientId,revision:3,reason:'Recorded a sourced labor rate',item:{name:'engineering.hour',category:'implementation_labor',unit_rate_cents:25000,source:'Internal documented engineering hourly rate assumptions',evidence_date:'2026-12-01',expected_updated_at:null}}})).saved,true);
// The private correction and delivery actions reject nonpublished revisions and stale views.
await assert.rejects(blueprintFounder({...authenticated,path:'admin/blueprints/correction-start',method:'POST',body:{client_id:clientId,revision:3,reason:'Correct published report sections'}}),/published revision/);
await assert.rejects(blueprintFounder({...authenticated,path:'admin/blueprints/delivery-retry',method:'POST',body:{client_id:clientId,revision:3,reason:'Retry never-sent notification'}}),/published exact revision/);
const live={...candidate,state:'published'};const authorizedRpc=async(name,args)=>name==='spry_blueprint_get'?live:previewRpc(name,args);
const correction=await blueprintFounder({...authenticated,path:'admin/blueprints/correction-start',method:'POST',ownerRpc:authorizedRpc,body:{client_id:clientId,revision:3,reason:'Correct substantive published report sections'}});
assert.equal(correction.revision,4);assert.equal(correction.published_unchanged,true);
const retry=await blueprintFounder({...authenticated,path:'admin/blueprints/delivery-retry',method:'POST',ownerRpc:authorizedRpc,body:{client_id:clientId,revision:3,reason:'Confirmed no provider payload bound; safe requeue'}});
assert.equal(retry.delivery.automatically_dispatched,false);
console.log('P1.4A deterministic costs, 60/65/70% margin, owner auth, exact private PDF/ZIP/PPTX/XLSX/JSON previews, rate records, attested scope and route tests PASS; real DB/browser/providers NOT executed.');
