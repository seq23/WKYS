// WKYS engine P4 step 1: the v7 call plan (PD21, R10, plan ambiguity 1) and the per-Blueprint spend ceiling (PD22, R16).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WRITER_CALL_REWRITES,WRITER_REWRITES_MAX,ADMISSION_REPAIRS_MAX,REVIEW_REPAIRS_MAX,CALL_CAPS,ATTEMPT_CALLS_MAX,JOB_CALLS_MAX,PARTS_MAX,PART_ROUNDS,WORKFLOW_MAX} from '../server/blueprint-limits.mjs';
import {partPlan,pool,PART_CALLS_MAX,PART_PARALLEL} from '../server/blueprint-writer.mjs';
import {worstCase,planCeilingUsd,ceilingUsd,ceilingMicrousd,storedCeilingFinding,assertUnderCeiling,RATES,callMicrousd} from '../server/blueprint-spend.mjs';
import {reserveProvider,meteredFallbackRemote} from '../server/assessment-metering.mjs';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const ids=n=>Array.from({length:n},(_,i)=>'W'+(i+1));

// 1. 15 cards: 8 part calls of at most 2 workflows, in two rounds of at most 5 at once.
assert.equal(WORKFLOW_MAX,15);
assert.deepEqual(partPlan(ids(15)).map(b=>b.length),[2,2,2,2,2,2,2,1]);
assert.equal(partPlan(ids(15)).length,PARTS_MAX);assert.equal(PARTS_MAX,8);
assert.deepEqual(partPlan(ids(1)),[['W1']]);assert.deepEqual(partPlan(ids(2)),[['W1','W2']]);assert.deepEqual(partPlan(ids(3)).map(b=>b.length),[2,1]);
assert.equal(PART_ROUNDS(15),2);assert.equal(PART_ROUNDS(10),1);assert.equal(PART_ROUNDS(11),2);assert.equal(PART_ROUNDS(40),2);
assert.ok(partPlan(ids(15)).every(b=>b.length<=2),'never more than 2 workflows a call');
// The pool never runs more than PART_PARALLEL at once, so 8 parts take two rounds.
{let live=0,peak=0;await pool(partPlan(ids(15)),PART_PARALLEL,async()=>{live++;peak=Math.max(peak,live);await new Promise(r=>setTimeout(r,5));live--;});
 assert.equal(peak,5,'at most 5 part calls at once');}

// 2. Caps: parts + growth + sponsor + finishing + three desk readers + the editor + one inline retry; the attempt cap is the sum; R10 job limit 30.
assert.equal(CALL_CAPS.generation_part,16);assert.equal(PART_CALLS_MAX,16);
assert.equal(CALL_CAPS.repair,WRITER_REWRITES_MAX+ADMISSION_REPAIRS_MAX+REVIEW_REPAIRS_MAX);assert.equal(WRITER_CALL_REWRITES,2,"three strikes: a first write and two rewrites a call");assert.ok(WRITER_REWRITES_MAX>=3*WRITER_CALL_REWRITES,"the pool lets three calls each strike out");assert.ok(CALL_CAPS.repair_review>REVIEW_REPAIRS_MAX,'every repair round can be checked, with one retry');
assert.equal(ATTEMPT_CALLS_MAX,Object.values(CALL_CAPS).reduce((a,b)=>a+b,0));assert.equal(ATTEMPT_CALLS_MAX,36);
assert.equal(JOB_CALLS_MAX,30);

// 3. The migration holds the same numbers, is additive, re-runnable and carries its schema_version row.
{const sql=read('supabase/blueprint-three-tries.sql'),body=sql.replace(/--.*$/gm,'');
 assert.ok(sql.includes(`$s$when 'generation_part' then ${CALL_CAPS.generation_part} when 'repair' then ${CALL_CAPS.repair} when 'draft_review' then ${CALL_CAPS.draft_review} when 'repair_review' then ${CALL_CAPS.repair_review} else 1 end)$s$`),'generation_part cap in the database equals CALL_CAPS');
 assert.equal(sql.split(`$s$j.attempt_ai_calls>=${ATTEMPT_CALLS_MAX} or j.ai_calls>=${JOB_CALLS_MAX}$s$`).length-1,2,'attempt and job caps in both reserve functions');
 // The old text it swaps is the text the earlier migrations leave (blueprint-editor-rounds.sql).
 for(const left of ["$s$when 'generation_part' then 16 when 'repair' then 11 when 'draft_review' then 2 when 'repair_review' then 4 else 1 end)$s$",'$s$j.attempt_ai_calls>=35 or j.ai_calls>=30$s$'])assert.ok(read('supabase/blueprint-writer-strikes.sql').includes(left)&&sql.includes(left),'swaps exactly what blueprint-writer-strikes left: '+left);
 assert.match(sql,/insert into public\.spry_schema_version\(migration\) values\('blueprint-three-tries'\) on conflict do nothing;/);
 assert.match(sql,/if hits=0 and position\(s\.new_text in def\)>0 then continue;end if;/,'already applied is a no-op');
 assert.doesNotMatch(body,/\b(drop |delete from|truncate|alter table (?!public\.spry_schema_version))/i,'no destructive SQL');
 assert.doesNotMatch(read('scripts/activation/acceptance-inventory.mjs'),/blueprint-writer-strikes/,'not applied by any switch-on script before AUTHORIZE');}

// 4. Spend ceiling: computed from the caps; 2x the worst case by default; one setting; named stops.
{const w=worstCase();
 assert.equal(w.total_microusd,w.job_microusd+w.trade_microusd+w.research_microusd+w.revision_microusd);
 // PD22: the worst case includes the trade step, research and one revision (a full job on its own cap).
 assert.equal(w.revision_microusd,w.job_microusd);assert.ok(w.trade_microusd>0&&w.research_microusd>0);
 assert.ok(w.job_microusd>=JOB_CALLS_MAX*(96000*RATES.checker.output),'every job call counted at its maximum output');
 assert.equal(planCeilingUsd(),Math.ceil(2*w.total_microusd/1e6));
 assert.equal(ceilingUsd({blueprint_spend_ceiling_usd:null}),planCeilingUsd(),'null = the plan reading');
 assert.equal(ceilingUsd({}),planCeilingUsd());assert.equal(ceilingUsd({blueprint_spend_ceiling_usd:160}),160,'her amount replaces it');
 for(const bad of [0,-1,'160',NaN,Infinity,1e9])assert.throws(()=>ceilingUsd({blueprint_spend_ceiling_usd:bad}),/ENGINE_SETTING_INVALID/);
 {const shipped=JSON.parse(read('data/engine-settings.json')).blueprint_spend_ceiling_usd;
  // Her ruling 20 Dec 2026, "i dont want cost to block a blueprint": the shipped ceiling is the database maximum and never
  // below 2x the worst case, so it cannot stop a run (a $100 ceiling stopped a mocked normal run at $101.80 of reservations).
  assert.equal(shipped,1000,'the shipped ceiling is the database maximum');assert.ok(shipped>=planCeilingUsd(),'never below 2x the worst case');}
 // A stored database ceiling below the setting (2x the worst case by default) is named, never fine.
 const want=ceilingMicrousd();
 assert.deepEqual(storedCeilingFinding(want),{ok:true,code:null});
 assert.equal(storedCeilingFinding(want-1).code,'SPEND_CEILING_BELOW_SETTING');
 assert.equal(storedCeilingFinding(Math.floor(2*w.total_microusd)-1).ok,false,'below 2x the worst case is red');
 assert.equal(storedCeilingFinding(100000000).code,'SPEND_CEILING_BELOW_SETTING','the raised $100 database ceiling is still short of the plan reading');
 for(const unread of [null,undefined,'','abc'])assert.equal(storedCeilingFinding(unread).code,'SPEND_CEILING_UNREAD');
 // The named stop before a reservation.
 const s={blueprint_spend_ceiling_usd:10};
 assert.equal(assertUnderCeiling(4e6,5e6,s),1e6);
 assert.throws(()=>assertUnderCeiling(6e6,5e6,s),e=>e.code==='BLUEPRINT_SPEND_CEILING');
 assert.throws(()=>assertUnderCeiling(NaN,1,s),e=>e.code==='BLUEPRINT_SPEND_CEILING','unknown spend stops, never passes');
 assert.throws(()=>assertUnderCeiling(-1,1,s),e=>e.code==='BLUEPRINT_SPEND_CEILING');}

// 4b. The ceiling runs in code before every reservation of a job's call (step 7): spend so far is the claimed job row's
//     reserved_microusd. Past the ceiling, or with the spend unread, the database is never asked to reserve.
{const cap=ceilingMicrousd(),ID='44444444-4444-4444-8444-444444444444';
 let asked=0;const call=async(path)=>{asked++;return path.includes('fallback')?ID:ID;};
 const ctx={provider:'anthropic',purpose:'generation',model:'claude-opus-5-5',input:20000,output:32000};
 const cost=callMicrousd('generation',20000,32000);
 assert.equal(cost,20000*RATES.writer.input+32000*RATES.writer.output);
 assert.equal(callMicrousd('draft_review',20000,32000),20000*RATES.checker.input+32000*RATES.checker.output,'a review call is priced at the checker rate');
 assert.ok(Number.isNaN(callMicrousd('generation','x',1)),'an unreadable count is no price');
 const job={id:'j',lease_id:'l',reserved_microusd:1000};
 assert.equal(await reserveProvider(call,{...ctx,job}),ID);assert.equal(asked,1);
 assert.equal(job.reserved_microusd,1000+cost,'the row mirrors the reservation, so the next call sees the spend so far');
 for(const [label,row] of [['at the ceiling',{id:'j',lease_id:'l',reserved_microusd:cap-cost+1}],['spend unread',{id:'j',lease_id:'l'}],['spend null',{id:'j',lease_id:'l',reserved_microusd:null}],['spend garbage',{id:'j',lease_id:'l',reserved_microusd:'lots'}]]){
  asked=0;await assert.rejects(reserveProvider(call,{...ctx,job:row}),e=>e.code==='BLUEPRINT_SPEND_CEILING',label);assert.equal(asked,0,label+': never reserved');
  asked=0;await assert.rejects(meteredFallbackRemote(call,ID,{...ctx,job:row},'https://example.invalid',{}),e=>e.code==='BLUEPRINT_SPEND_CEILING',label+' (fallback)');assert.equal(asked,0,label+': fallback never reserved');}
 // Exactly at the ceiling still runs (the stop is past it).
 asked=0;assert.equal(await reserveProvider(call,{...ctx,job:{id:'j',lease_id:'l',reserved_microusd:cap-cost}}),ID);assert.equal(asked,1);
 // A call outside a job (founder actions) is not a Blueprint run: no row, no stop here (the database still caps it).
 asked=0;assert.equal(await reserveProvider(call,ctx),ID);assert.equal(asked,1);}

// 5. The rates are the ones the switch-on script seals.
{const src=read('scripts/activation/shared-wkys.mjs');
 const m=/WRITER=\{provider:'anthropic',model:'claude-opus-5-5',input_rate:(\d+),output_rate:(\d+)[^}]*\},CHECKER=\{provider:'gemini',model:'[^']+',input_rate:(\d+),output_rate:(\d+)/.exec(src);
 assert.ok(m,'switch-on script route rates found');
 assert.deepEqual([RATES.writer.input,RATES.writer.output,RATES.checker.input,RATES.checker.output],m.slice(1).map(Number));}

console.log(`blueprint call plan: PASS (8 parts in 2 rounds; ${CALL_CAPS.generation_part} part calls, ${ATTEMPT_CALLS_MAX} an attempt, ${JOB_CALLS_MAX} a job; worst case $${(worstCase().total_microusd/1e6).toFixed(2)}, plan ceiling $${planCeilingUsd()})`);
