// The Blueprint switch-on (--configure-blueprint-models) sets what a Blueprint needs to run, and a $0 research budget is
// named by what it is. Found on her live TEST100 order, 19 Dec 2026: research_daily_microusd was $0 and every Blueprint died.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GENEROUS_BUDGET,generousBudgetSQL,generousBudgetReadback} from './activation/acceptance-inventory.mjs';
import {test100Switches,TEST100_SWITCH_NAMES} from './activation/test100-switch.mjs';
import {worstCase} from '../server/blueprint-spend.mjs';
import {reserveProvider,budgetBlockCode} from '../server/assessment-metering.mjs';
import {plainReason} from '../server/blueprint-urgent.mjs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

// 1. The budget rows (her ruling 20 Dec 2026: cost never blocks a Blueprint): every budget is the database maximum, and
// each one holds well over one worst-case Blueprint, so no budget can stop a run.
for(const k of ['daily','blueprint','research'])assert.equal(GENEROUS_BUDGET[k],1000000000,k+' is the database maximum ($1,000)');
assert.ok(GENEROUS_BUDGET.blueprint>2*worstCase().total_microusd,'the per-Blueprint budget holds over 2x the worst-case Blueprint');
assert.ok(GENEROUS_BUDGET.research>10*worstCase().research_microusd,'research holds many worst-case Blueprints a day');
assert.match(generousBudgetSQL(),/research_daily_microusd=greatest\(research_daily_microusd,1000000000\)/,'raised with greatest(), never lowered');
const full={daily_microusd:'1000000000',assessment_microusd:'1000000000',research_daily_microusd:'1000000000'};
assert.equal(generousBudgetReadback(full),true);
for(const k of Object.keys(full))assert.equal(generousBudgetReadback({...full,[k]:'0'}),false,k+' at $0 fails the readback');
assert.equal(generousBudgetReadback({...full,research_daily_microusd:undefined}),false,'an unread research budget is never fine');
assert.equal(generousBudgetReadback(null),false);

// 2. TEST100: switches come only from one active live-mode TEST100 promotion; anything else is a named stop.
const promo=(o={})=>({id:'promo_1ABC',code:'TEST100',active:true,livemode:true,...o});
assert.deepEqual({...test100Switches({data:[promo()]})},{SPRY_BLUEPRINT_TEST100_ENABLED:'true',SPRY_BLUEPRINT_TEST100_LIVE_ENABLED:'true',SPRY_BLUEPRINT_TEST100_PROMOTION_ID:'promo_1ABC'});
assert.deepEqual(Object.keys(test100Switches({data:[promo()]})),[...TEST100_SWITCH_NAMES]);
for(const [list,code] of [[null,'TEST100_STRIPE_UNREAD'],[{},'TEST100_STRIPE_UNREAD'],[{data:'x'},'TEST100_STRIPE_UNREAD'],[{data:[]},'TEST100_PROMOTION_MISSING'],
 [{data:[promo({active:false})]},'TEST100_PROMOTION_MISSING'],[{data:[promo({livemode:false})]},'TEST100_PROMOTION_MISSING'],[{data:[promo({code:'OTHER'})]},'TEST100_PROMOTION_MISSING'],
 [{data:[promo(),promo({id:'promo_2'})]},'TEST100_PROMOTION_AMBIGUOUS'],[{data:[promo({id:'coupon_x'})]},'TEST100_PROMOTION_ID_INVALID']])
 assert.throws(()=>test100Switches(list),new RegExp('^Error: '+code+'$'),code);
// The script wires both: the Stripe read comes before any write, and the three switches ride the same env write.
const sw=read('scripts/activation/shared-wkys.mjs'),step=sw.slice(sw.indexOf("'Configure Blueprint AI routes'"),sw.indexOf('// Rollback: no authorization needed'));
assert.ok(step.includes("promotion_codes?code=TEST100")&&step.indexOf('test100Switches(')>=0&&step.indexOf('test100Switches(')<step.indexOf('patchEnv({...test100'),'TEST100 is read before the env write');
assert.ok(step.indexOf('test100Switches(')>=0&&step.indexOf('test100Switches(')<step.indexOf('sql(`insert into public.spry_ai_provider_keys')===-1?Infinity:step.indexOf('sql(`insert into public.spry_ai_provider_keys'),'nothing is written before TEST100 resolves');
assert.ok(step.includes('research_daily_microusd from public.spry_ai_budget'),'the readback reads the research budget back');

// 3. A research call refused at a $0 research budget is named; unsure stays the generic code.
const rows=r=>async(path)=>{if(path.includes('spry_ai_budget'))return r;throw Error('unexpected '+path);};
assert.equal(await budgetBlockCode(rows([{research_daily_microusd:0}]),'research_analysis'),'RESEARCH_CAP_BLOCKED');
assert.equal(await budgetBlockCode(rows([{research_daily_microusd:'0'}]),'assessment_research'),'RESEARCH_CAP_BLOCKED');
assert.equal(await budgetBlockCode(rows([{research_daily_microusd:5}]),'research_analysis'),'BUDGET_OR_LEASE_BLOCKED','a funded research budget that is used up is the daily wait, not the $0 stop');
assert.equal(await budgetBlockCode(rows([]),'research_analysis'),'BUDGET_OR_LEASE_BLOCKED','no row is unsure');
assert.equal(await budgetBlockCode(rows([{research_daily_microusd:null}]),'research_analysis'),'BUDGET_OR_LEASE_BLOCKED','a null research budget is unsure, never named');
assert.equal(await budgetBlockCode(async()=>{throw Error('down');},'research_analysis'),'BUDGET_OR_LEASE_BLOCKED','an unreadable row is unsure');
let reads=0;assert.equal(await budgetBlockCode(async()=>{reads++;return [{research_daily_microusd:0}];},'generation'),'BUDGET_OR_LEASE_BLOCKED');assert.equal(reads,0,'a writer call never reads the research row');
// The real path: the reserve function says no.
const job={id:'11111111-1111-4111-8111-111111111111',lease_id:'22222222-2222-4222-8222-222222222222',reserved_microusd:0,ai_calls:0};
const refuse=research=>async(path)=>path.includes('/rpc/spry_reserve_assessment_provider')?null:path.includes('spry_ai_budget')?[{research_daily_microusd:research}]:null;
await assert.rejects(reserveProvider(refuse(0),{provider:'brave',purpose:'assessment_research',job:{...job}}),e=>e.code==='RESEARCH_CAP_BLOCKED'&&e.retryable===false);
await assert.rejects(reserveProvider(refuse(0),{provider:'anthropic',purpose:'generation',model:'m',input:10,output:10,job:{...job}}),e=>e.code==='BUDGET_OR_LEASE_BLOCKED');
await assert.rejects(reserveProvider(refuse(9),{provider:'brave',purpose:'assessment_research',job:{...job}}),e=>e.code==='BUDGET_OR_LEASE_BLOCKED');
// The named stop fails and alarms; it is not in the hourly cap wait (a $0 budget never frees itself).
assert.match(plainReason({error_code:'RESEARCH_CAP_BLOCKED'}),/research budget is set to \$0/);
assert.doesNotMatch(plainReason({error_code:'RESEARCH_CAP_BLOCKED'}),/ran out of time/);
assert.ok(!/RESEARCH_CAP_BLOCKED/.test(read('server/automation.mjs'))&&!/RESEARCH_CAP_BLOCKED/.test(read('server/assessment-jobs.mjs').match(/const PAUSES=.*/)[0]),'not a pause');
console.log('blueprint-switch-on-test: PASS');
