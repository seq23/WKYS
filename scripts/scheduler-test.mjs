import assert from 'node:assert/strict';
import worker,{execute,executeLanes} from '../scheduler/worker.mjs';
const env={SPRY_AUTOMATION_ORIGIN:'https://wekeepyouspry.com',SPRY_AUTOMATION_TOKEN:'x'.repeat(32)};
assert.equal(worker.fetch().status,404);
await assert.rejects(execute({...env,SPRY_AUTOMATION_ORIGIN:'https://example.com'},()=>{throw Error('unexpected')}),/CONFIG_MISSING/);
assert.deepEqual(await execute(env,async(url,opts)=>{assert.equal(url,env.SPRY_AUTOMATION_ORIGIN+'/api/funnel/automation/tick');assert.equal(opts.headers.Authorization,'Bearer '+env.SPRY_AUTOMATION_TOKEN);return Response.json({processed:false});}),{processed:false,state:'idle'});
await assert.rejects(execute(env,async()=>Response.json({processed:true,state:'failed'})),/JOB_FAILED/);
console.log('Scheduler tests passed.');

// Each lane gets an independent request; a failing lane never suppresses the other.
for(const broken of ['business','notifications']){
 const visited=[];
 const r=await executeLanes(env,async(url,opts)=>{
  const u=new URL(url);const lane=u.pathname.endsWith('/notifications')?'notifications':'business';visited.push(lane);
  assert.equal(opts.headers.Authorization,'Bearer '+env.SPRY_AUTOMATION_TOKEN);
  if(lane==='business')assert.equal(u.searchParams.get('lane'),'business');
  if(lane===broken)throw Error('fixture network failure');
  return Response.json({processed:true,state:'done'});
 });
 assert.deepEqual(visited.sort(),['business','notifications']);assert.equal(r.failed,true);assert.equal(r.lanes[broken].state,'failed');assert.equal(r.lanes[broken==='business'?'notifications':'business'].state,'done');
}
assert.equal((await executeLanes(env,async()=>Response.json({processed:false}))).failed,false);
await assert.rejects(execute(env,async()=>Response.json({processed:false,notification_state:'failed'})),/JOB_FAILED/);
console.log('Independent scheduler lane tests passed.');

await assert.rejects(execute(env,async()=>Response.json({processed:false,digest_state:'failed'})),/JOB_FAILED/);
await assert.rejects(execute(env,async()=>Response.json({processed:false,autorev_state:'failed'})),/JOB_FAILED/);
await assert.rejects(execute(env,async()=>Response.json({processed:false,flag_read_state:'failed'})),/JOB_FAILED/);
