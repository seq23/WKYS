// The trade research pre-step (PD41, design line 354: "two retries spaced 15 minutes apart inside the job. Neither ever
// blocks the buyer or fails the job"), the normaliser merge into answers.v2.trade, and the retry migration
// (supabase/trade-research-retry-v7.sql, written, not applied). No model or network call: lanes are injected fakes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tradePreStep} from '../server/automation.mjs';
import {executeAssessmentJob,AssessmentJobError} from '../server/assessment-jobs.mjs';
import {stateCode,normsFromSets,withNormaliser,researchPass,orderResearch,writerBlock,RESEARCH_RETRIES,MAX_ROWS,MAX_LANES} from '../server/trade-research.mjs';
import {capacity} from '../server/blueprint-plan.mjs';

const realWarn=console.warn;console.warn=()=>{};
const row=(n,kind='practice')=>({kind,claim:'Claim '+n+'.',source_url:'https://example.gov/'+n,as_of:'2026-11-01',jurisdiction:'TX',verified:true});
const ok=(n=3)=>({rows:Array.from({length:n},(_,i)=>row(i)),refused:[],ran:true,reason:null});
const down={rows:[],refused:[],ran:false,reason:'provider 503'};

// 1. Only a code-mapped US state code leaves; anything else sends no state at all.
assert.equal(stateCode('Texas'),'TX');assert.equal(stateCode(' new  york '),'NY');assert.equal(stateCode('tx'),'TX');
assert.equal(stateCode('Ontario'),null);assert.equal(stateCode('Texas','CA'),null);assert.equal(stateCode('Texas; drop table'),null);assert.equal(stateCode(null),null);

// 2. The latest ready set per block wins; a failed set is ignored; the stored normaliser is validated again by code.
const norms=normsFromSets([
 {block:'main',attempt:1,state:'ready',normaliser:{trade_noun:'septic pumping',constraint:'role',capacity_role:'office',unit_noun:'tank'}},
 {block:'main',attempt:2,state:'ready',normaliser:{trade_noun:'septic pumping',constraint:'role',capacity_role:'field',unit_noun:'pump out',search_allowed:true,flags:[]}},
 {block:'main',attempt:3,state:'failed',normaliser:{trade_noun:'ignored'}},
 {block:'mv:1',attempt:1,state:'ready',normaliser:{trade_noun:'Joe Smith LLC 4'}}]);
assert.equal(norms.main.capacity_role,'field','the latest ready attempt is the one used');
assert.equal(norms.main.unit_noun,'pump out');
assert.equal(norms['mv:1'].search_allowed,false,'a stored noun that fails the noun rules allows no search');

// 3. The normaliser reaches answers.v2.trade where capacity() and the cards read it; a client-sent value never survives.
const stored={c1b:'other',v2:{c1:'owner',c1b:'other',c3_region:'Texas',trade:{blocks:{main:{fixed:{volume:40}}},capacity_roles:['owner'],unit_noun:'forged'}}};
const merged=withNormaliser(stored,{main:norms.main});
assert.deepEqual(merged.v2.trade.capacity_roles,['field']);
assert.equal(merged.v2.trade.unit_noun,'pump out');
assert.equal(merged.v2.trade.blocks.main.fixed.volume,40,'buyer answers are kept');
assert.equal(capacity(merged.v2).unit,'pump out','capacity() reads the merged unit noun');
assert.deepEqual(withNormaliser(stored,{}).v2.trade.capacity_roles,[],'no normaliser record: the forged roles are cleared');
assert.equal(withNormaliser({v2:{c1:'owner',c1b:'bail_bonds'}},{}).v2.trade,undefined,'no trade step: answers unchanged');
const mv=withNormaliser({v2:{c1:'multi_venture',trade:{blocks:{'mv:1':{fixed:{}}}}}},{'mv:1':norms.main});
assert.equal(mv.v2.trade.blocks['mv:1'].normaliser.unit_noun,'pump out','each venture keeps its own normaliser');

// 4. researchPass: set 1, then set 1 again, then the second set on the last retry; ran lanes are never re-run.
{
 const seen=[];const v={c1:'multi_venture',c3_region:'Texas',mv1:[{industry:'bail_bonds'},{industry:'health_practice'}]};
 const lane=o=>{seen.push(o);return o.noun==='bail bond'?ok(2):down;};
 let p=await researchPass({v,consented:true,runLane:lane});
 assert.equal(p.retry,true);assert.deepEqual(seen.map(o=>[o.noun,o.set,o.state,o.consented]),[['bail bond',1,'TX',true],[seen[1].noun,1,'TX',true]]);
 seen.length=0;p=await researchPass({v,consented:true,prior:p.state,runLane:lane});
 assert.equal(p.retry,true,'second run: one retry left');assert.deepEqual(seen.map(o=>o.set),[1],'only the failed lane runs again');
 seen.length=0;p=await researchPass({v,consented:true,prior:p.state,runLane:lane});
 assert.deepEqual(seen.map(o=>o.set),[2],'the last retry runs the second set');
 assert.equal(p.retry,false,'after '+RESEARCH_RETRIES+' retries, no more');
 const r=orderResearch(p.state);assert.equal(r.ran,true);assert.ok(r.rows.every(x=>x.lane==='mv:0'),'rows carry their venture');
 assert.equal(r.lanes['mv:1'].ran,false,'the venture with no rows is named, never blended');
 // A refusal is final: no consent, a closed route or no noun is never retried.
 const refused=await researchPass({v,consented:false,runLane:()=>({rows:[],refused:[],ran:false,reason:'no submit consent'})});
 assert.equal(refused.retry,false);
 // A lane that throws is a transit failure, retried, never a crash.
 assert.equal((await researchPass({v,consented:true,runLane:async()=>{throw new Error('boom');}})).retry,true);
 // A 60-venture intake researches at most MAX_LANES lanes a try; the rest are recorded as capped, never retried.
 const nn=['beekeeping','septic pumping','dog grooming','tree trimming','pool cleaning','sign making','piano tuning','boat repair','locksmithing','tile setting','chimney sweeping','wedding planning'];
 const many={c1:'multi_venture',mv1:Array.from({length:60},()=>({industry:'other'}))},mnorms=Object.fromEntries(Array.from({length:60},(_,i)=>['mv:'+i,{search_allowed:true,trade_noun:nn[i%12]}]));let calls=0;
 const capped=await researchPass({v:many,norms:mnorms,consented:true,runLane:()=>{calls++;return down;}});
 assert.equal(calls,MAX_LANES);assert.equal(Object.values(capped.state.lanes).filter(r=>r.reason==='lane cap').length,10,'the two trades past the cap: 5 ventures each');
 {let n=0;await researchPass({v:{c1:'multi_venture',mv1:[{industry:'bail_bonds'},{industry:'bail_bonds'}]},consented:true,runLane:()=>{n++;return ok(1);}});assert.equal(n,1,'two ventures in one trade share one call');}
 calls=0;await researchPass({v:many,norms:mnorms,consented:true,prior:capped.state,runLane:()=>{calls++;return down;}});assert.equal(calls,MAX_LANES,'capped lanes are not retried');
 // Per-order row cap, shared across lanes.
 const big=orderResearch({tries:0,lanes:{'mv:0':{...ok(20),noun:'a'},'mv:1':{...ok(20),noun:'b'}}});
 assert.equal(big.rows.length,MAX_ROWS);assert.equal(big.rows.filter(x=>x.lane==='mv:1').length,MAX_ROWS/2);
}

// 5. tradePreStep in a job: the retry is a database pause 15 minutes later (never a sleep), saved first; it never fails.
function job({pause='queued',save=true}={}){
 const db={steps:{},pauses:[],reads:0};
 const call=async(path,method,b)=>{
  if(path.includes('/spry_trade_sets')){db.reads++;return [{block:'main',attempt:1,state:'ready',normaliser:{trade_noun:'septic pumping',constraint:'role',capacity_role:'field',unit_noun:'pump out'}}];}
  if(path.endsWith('/spry_pause_assessment_job')){db.pauses.push(b.p_reason);return pause;}
  throw Error(path);
 };
 const steps={get:(k,sha)=>db.steps[k]?.sha===sha?db.steps[k].doc:undefined,put:async(k,sha,doc)=>{if(!save)return false;db.steps[k]={sha,doc:JSON.parse(JSON.stringify(doc))};return true;}};
 return {db,call,steps};
}
const a={client_id:'c1',ai_consent_at:'2026-12-12T00:00:00Z',answers:{v2:{c1:'owner',c1b:'other',c3_region:'Texas',trade:{blocks:{main:{fixed:{}}}}}}};
const J={id:'j1',lease_id:'l1'};
{
 const {db,call,steps}=job();let runs=0;const lane=o=>{runs++;return runs<3?down:{...ok(2),set:o.set};};
 const t0=Date.now();
 await assert.rejects(tradePreStep({},call,a,J,steps,'sha',lane),e=>e instanceof AssessmentJobError&&e.code==='RESEARCH_PAUSED');
 assert.ok(Date.now()-t0<1000,'no waiting inside a run');
 assert.deepEqual(db.pauses,['RESEARCH_RETRY']);assert.equal(db.steps.trade_research.doc.retry_due,true,'the state is saved before the pause');
 await assert.rejects(tradePreStep({},call,a,J,steps,'sha',lane),e=>e.code==='RESEARCH_PAUSED');
 const r=await tradePreStep({},call,a,J,steps,'sha',lane,async x=>x); // the figure check has its own test (benchmarks-test.mjs)
 assert.equal(db.pauses.length,2,'two retries, no third pause');assert.equal(r.research.ran,true);assert.equal(r.research.rows.length,2);
 assert.deepEqual(r.answers.v2.trade.capacity_roles,['field'],'the normaliser is merged for the writer');
 const again=await tradePreStep({},call,a,J,steps,'sha',()=>{throw new Error('must not run');});
 assert.equal(again.research.ran,true,'a resumed attempt reuses the saved research, no new call');
}
{
 // The database refuses the pause (migration not applied, or past its bound): the draft goes on now, flagged.
 const {db,call,steps}=job({pause:'refused'});
 const r=await tradePreStep({},call,a,J,steps,'sha',()=>down);
 assert.equal(r.research.ran,false);assert.equal(db.steps.trade_research.doc.retry_due,false,'never retried after the draft went on');
}
{
 // The state cannot be saved: no pause is asked for (a retry could not know what ran), the draft goes on.
 const {db,call,steps}=job({save:false});
 const r=await tradePreStep({},call,a,J,steps,'sha',()=>down);
 assert.deepEqual(db.pauses,[]);assert.equal(r.research.ran,false);
}
{
 // No submit consent on record: the lane is asked with consented false (researchLane then makes no call).
 const {call,steps}=job();const seen=[];
 await tradePreStep({},call,{...a,ai_consent_at:null},J,steps,'sha',o=>{seen.push(o.consented);return {rows:[],refused:[],ran:false,reason:'no submit consent'};});
 assert.deepEqual(seen,[false]);
}
{
 // The trade sets cannot be read: the coded-pack lane still runs; nothing throws.
 const steps={get:()=>undefined,put:async()=>true};
 const r=await tradePreStep({},async p=>{if(p.includes('spry_trade_sets'))throw new Error('Provider request failed (503).');throw Error(p);},{...a,answers:{v2:{c1:'owner',c1b:'bail_bonds'}}},J,steps,'sha',()=>ok(1));
 assert.equal(r.research.ran,true);
}

// 6. The job runner treats the pre-step's queued retry as a pause: no finish, no failed attempt.
{
 const finishes=[];
 const call=async(path,m,b)=>{if(path.endsWith('/spry_begin_assessment_job'))return {client_id:'c1'};if(path.includes('finish'))finishes.push(b);return 'failed';};
 const r=await executeAssessmentJob({},call,J,async()=>{throw new AssessmentJobError('RESEARCH_PAUSED','x',{pause:'queued'});});
 assert.deepEqual([r.state,r.paused,finishes.length],['queued','RESEARCH_RETRY',0]);
 const forged=await executeAssessmentJob({},call,J,async()=>{throw new AssessmentJobError('RESEARCH_PAUSED','x');});
 assert.equal(finishes.length,1,'a pause the database did not confirm is an ordinary finish');void forged;
}

// 7. Rows reach the writer as quoted data, tagged with their venture, with no URL to paste.
{
 const block=writerBlock([{...row(1),lane:'mv:0'}]);
 const inner=JSON.parse(/<research_rows>([\s\S]*)<\/research_rows>$/.exec(block)[1]);
 assert.equal(inner[0].lane,'mv:0');
 assert.match(block.split('<research_rows>')[0],/never paste a URL/i,'links stay to admitted evidence only');
}

// 8. The migration: each swap matches the live function text exactly once and gives the bound, the 15 minutes and the keys.
{
 const sql=readFileSync(new URL('../supabase/trade-research-retry-v7.sql',import.meta.url),'utf8');
 const base=readFileSync(new URL('../supabase/blueprint-writer-resume.sql',import.meta.url),'utf8');
 const swaps=[...sql.matchAll(/\('([^']+\([^)]*\))',\$s\$([\s\S]*?)\$s\$,\$s\$([\s\S]*?)\$s\$\)/g)].map(m=>({sig:m[1],old:m[2],now:m[3]}));
 assert.equal(swaps.length,5);
 let out=base;
 for(const s of swaps){assert.equal(out.split(s.old).length-1,1,'one copy of: '+s.old.slice(0,50));out=out.replace(s.old,s.now);}
 assert.match(out,/'RESEARCH_RETRY' then interval '15 minutes'/);
 assert.match(out,/e->>'code'='RESEARCH_RETRY'\)<2/,'at most two retries per job');
 assert.match(out,/when p_reason in \('WRITER_RESUME','RESEARCH_RETRY'\) then 1/,'a retry is a free attempt');
 assert.match(out,/trade_research\|/);assert.match(out,/growth\|sponsor\|/);
 assert.ok(!/\b(drop|delete|truncate|alter table)\b/i.test(sql.replace(/^--.*$/gm,'').replace('on commit drop','')),'additive only');
 assert.match(sql,/trade_research_retry_v7/);
}
console.warn=realWarn;
console.log('trade research pre-step: ok');
