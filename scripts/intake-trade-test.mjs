// P3b (V20, PD45, PD50): the intake trade block's server side. Trade answers are checked at save against the question
// sets stored for the order (an unknown block, set, question or choice is a 400), stale answers from a switched
// industry are dropped rather than refusing every later save, the screen view makes no model call, and the real save
// route (functions/api/funnel/[[path]].js) loads the stored sets before it checks. Stub providers only.
import assert from 'node:assert/strict';
import {HttpError} from '../server/funnel.mjs';
import * as I from '../assets/intake-v2.js';
import {buildV2Answers,hasTradeAnswers} from '../server/intake-v2-save.mjs';
import {viewTrade,runTradeStep,MIGRATION_ABSENT} from '../server/trade-route.mjs';
import {pruneStaleTrade,volumeLabel,FIXED_QUESTIONS} from '../server/trade-step.mjs';
import {onRequest} from '../functions/api/funnel/[[path]].js';

const status=fn=>{try{fn();return 200;}catch(e){return e.status||(e instanceof I.IntakeError?400:500);}};
const other={c1:'owner',c1b:'other',c1b_line:'septic pumping',c3_region:'Texas'};
const SET={block:'main',questions:[{id:'tq1',label:'Pump-outs a week',format:'number',unit:'pump-outs',not_sure:true},
 {id:'tq2',label:'Truck size',format:'pick',options:[{id:'o1',label:'Under 2,000 gallons'},{id:'o2',label:'2,000 gallons or more'},{id:'other',label:'Other (say below)'},{id:'not_sure',label:'Not sure'}]},
 {id:'tq3',label:'Disposal site',format:'line',not_sure:true}]};
const sets={'set-1':SET};
const save=(v2,o={})=>status(()=>buildV2Answers({answers:{intake_version:2,v2}},o));
const saved=(v2,o={})=>buildV2Answers({answers:{intake_version:2,v2}},o).v2;

// ---- PD45: every unknown id is a 400 at save -------------------------------------------------------------------------
{
 const ok={blocks:{main:{set_id:'set-1',fixed:{unit:'job',busy_months:['jun','jul'],volume:40},answers:{tq1:12,tq2:'o2',tq2_other:'',tq3:'county plant'}}},note:'We pump grease traps too.'};
 const v=saved({...other,trade:ok},{tradeSets:sets});
 assert.deepEqual(v.trade.blocks.main.answers,{tq1:12,tq2:'o2',tq2_other:'',tq3:'county plant'},'a valid answer set is stored');
 assert.equal(v.trade.blocks.main.fixed.volume,40,'the unpacked-trade volume is stored as a number');
 assert.equal(v.trade.note,'We pump grease traps too.');
 const bad=trade=>save({...other,trade},{tradeSets:sets});
 assert.equal(bad({blocks:{nope:{fixed:{}}}}),400,'an unknown trade block is a 400');
 assert.equal(bad({blocks:{'mv:3':{fixed:{}}}}),200,'a well-formed block this intake no longer has is dropped, not refused');
 assert.equal(bad({blocks:{main:{set_id:'set-9',answers:{tq1:1}}}}),400,'an unknown question set is a 400');
 assert.equal(save({...other,trade:{blocks:{main:{set_id:'set-1',answers:{tq1:1}}}}},{tradeSets:{}}),400,'no stored sets (migration unapplied): any set id is a 400');
 assert.equal(bad({blocks:{main:{set_id:'set-1',answers:{tq7:1}}}}),400,'an unknown model question id is a 400');
 assert.equal(bad({blocks:{main:{set_id:'set-1',answers:{tq2:'o9'}}}}),400,'an unknown choice is a 400');
 assert.equal(bad({blocks:{main:{fixed:{favourite_colour:'red'}}}}),400,'an unknown fixed question is a 400');
 assert.equal(bad({blocks:{main:{fixed:{unit:'widget'}}}}),400,'an unknown fixed choice is a 400');
 assert.equal(bad({blocks:{main:{fixed:{volume:'40'}}}}),400,'the volume is a number, never text');
 assert.equal(bad({blocks:{main:{fixed:{volume:-1}}}}),400,'no negative volume');
 assert.equal(bad({blocks:{main:{fixed:{volume:2.5}}}}),400,'whole numbers only');
 assert.equal(bad({blocks:{main:{fixed:{volume:1000001}}}}),400,'over the cap');
 assert.equal(bad({blocks:{main:{fixed:{volume:1000000}}}}),200,'the cap itself is allowed');
 assert.equal(bad({blocks:{main:{fixed:{volume:0}}}}),200,'zero is a real answer');
 assert.equal(bad({blocks:{main:{set_id:'set-1',answers:{tq1:1},questions:[{id:'tq9'}]}}}),400,'the client never sends question text');
 assert.equal(bad({blocks:{main:{}}},),200);
 assert.equal(bad({blocks:{main:{set_id:'set-1',answers:{tq3:'password: hunter22'}}}}),400,'the secret check runs on trade words');
 // The real set's block must match: a set written for another block cannot answer this one.
 assert.equal(save({...other,trade:{blocks:{main:{set_id:'set-1',answers:{tq1:1}}}}},{tradeSets:{'set-1':{...SET,block:'mv:0'}}}),400);
}
// The shared spec refuses `trade` unless the server's check is passed in: trade answers are never stored unchecked.
assert.equal(status(()=>I.normalizeIntakeV2({...other,trade:{blocks:{}}})),400,'normalizeIntakeV2 without the server check refuses trade');
assert.equal(hasTradeAnswers({answers:{v2:{trade:{}}}}),true);assert.equal(hasTradeAnswers({answers:{v2:{}}}),false);

// ---- stale answers (an industry or type switch) are dropped, never a stuck autosave ----------------------------------------
{
 const trade={blocks:{main:{fixed:{software:'Jobber',volume:30,unit:'job'}}}};
 // Other → Home services: the block turns into a gap block; the volume question belongs to the pack now (hs_calls).
 const hs=saved({...other,c1b:'home_services',trade},{tradeSets:sets});
 assert.equal(hs.trade.blocks.main.fixed.volume,undefined,'a pack block drops the unpacked volume answer');
 assert.equal(hs.trade.blocks.main.fixed.unit,'job','answers still shown are kept');
 // Owner → individual: no trade block at all.
 const ind=saved({c1:'individual',trade},{tradeSets:sets});
 assert.deepEqual(ind.trade.blocks,{},'an individual keeps no trade block');
 // c10 got a tool: the software question hides, its answer goes.
 const c10=saved({...other,c10:[{tool:'Jobber'}],trade},{tradeSets:sets});
 assert.equal(c10.trade.blocks.main.fixed.software,undefined);
 assert.deepEqual(pruneStaleTrade({blocks:{zzz:{}}},other),{blocks:{zzz:{}}},'a malformed key is left for the 400');
}

// ---- the volume label (⭐ 12 Dec): the trade's own unit, else the fixed words -------------------------------------------
assert.equal(volumeLabel('pump-out'),'About how many do you handle in a month? Count each pump-out as one.');
assert.equal(volumeLabel('Smith Brothers LLC'),FIXED_QUESTIONS.find(q=>q.id==='volume').label,'an invalid noun falls back');
assert.equal(volumeLabel(undefined),'About how many jobs, clients or sales do you handle in a month?');

// ---- the view: no model call, nothing written, the migration-absent line -----------------------------------------------
function store({absent=false,rows=[]}={}){
 const calls=[];
 const call=async(path,method='GET')=>{calls.push({path,method});
  if(absent&&path.includes('spry_trade_sets'))throw new HttpError(502,'Provider request failed (404).');
  if(method!=='GET')throw new Error('the view never writes');
  return rows;};
 return {call,calls};
}
{
 const logs=[];const s=store({absent:true});
 const got=await viewTrade({call:s.call,clientId:'c',assessment:{status:'intake'},body:{view:true,v:other},log:e=>logs.push(e)});
 assert.equal(got.writer,false,'migration unapplied: no button');
 assert.deepEqual(logs,[{event:MIGRATION_ABSENT}],'the named log line');
 assert.equal(got.blocks.length,1);assert.ok(got.blocks[0].fixed.some(q=>q.id==='volume'),'the unpacked block shows the volume question');
 assert.equal(got.blocks[0].fixed.find(q=>q.id==='volume').label,volumeLabel(null));
 assert.ok(got.copy.consent.includes("paid accounts that don't train on your data"),'the consent line comes from its one source');
 const ind=await viewTrade({call:store().call,clientId:'c',assessment:{status:'intake'},body:{view:true,v:{c1:'individual'}}});
 assert.deepEqual(ind.blocks,[],'an individual gets no trade block');
 const hs=await viewTrade({call:store().call,clientId:'c',assessment:{status:'intake'},body:{view:true,v:{c1:'owner',c1b:'home_services'}}});
 assert.equal(hs.blocks[0].mode,'gap');assert.ok(!hs.blocks[0].fixed.some(q=>q.id==='volume'),'a pack block never shows the unpacked volume');
 const mv=await viewTrade({call:store().call,clientId:'c',assessment:{status:'intake'},body:{view:true,v:{c1:'multi_venture',mv1:[{nick:'Hives',industry:'other',does:'beekeeping'},{nick:'Shop',industry:'home_services'},{nick:'Tows',industry:'other'}]}}});
 assert.deepEqual(mv.blocks.map(b=>b.key),['mv:0','mv:2'],'one block per Other venture');
 assert.ok(mv.blocks[0].title.startsWith('Hives'),'headed with the venture nickname');
 const comb=await viewTrade({call:store().call,clientId:'c',assessment:{status:'intake'},body:{view:true,v:{c1:'combined',c1b:'other'}}});
 assert.match(comb.blocks[0].title,/your business's trade/,'combined: the business side only');
 const rows=[{id:'set-1',block:'main',attempt:1,state:'ready',questions:SET.questions,starters:['Pump-out reminders'],kpis:['Pump-outs a week'],noun:'septic pumping',normaliser:{unit_noun:'pump-out'}},{id:'set-2',block:'main',attempt:2,state:'failed'}];
 const back=await viewTrade({call:store({rows}).call,clientId:'c',assessment:{status:'intake'},body:{view:true,v:other}});
 assert.equal(back.blocks[0].set.set_id,'set-1','a reload shows the set already written');
 assert.equal(back.blocks[0].rewrites_left,1,'every attempt counts');
 assert.equal(back.blocks[0].fixed.find(q=>q.id==='volume').label,volumeLabel('pump-out'),'the volume asks in the trade unit');
 await assert.rejects(viewTrade({call:store().call,clientId:'c',assessment:{status:'submitted'},body:{view:true,v:other}}),e=>e.status===409);
}
// The tap still needs the tap: a view body never reaches a model.
await assert.rejects(runTradeStep({env:{},call:store().call,clientId:'c',assessment:{status:'intake',answers:{v2:other}},body:{view:true,block:'main'},fetcher:()=>{throw new Error('model called');}}),e=>e.status===400);

// ---- the real save route loads the stored sets first -------------------------------------------------------------------
{const env={SPRY_FUNNEL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SPRY_FUNNEL_SERVICE_KEY:'fixture-service-key'};
 const origin='https://wekeepyouspry.com',client='11111111-1111-4111-8111-111111111111',user='22222222-2222-4222-8222-222222222222';
 let record={client_id:client,answers:{},status:'intake',revision:0},patches=0,setReads=0,tradeTable='present';const original=globalThis.fetch;
 globalThis.fetch=async(url,opts)=>{const p=new URL(url).pathname,body=opts?.body?JSON.parse(opts.body):null;
  if(p.endsWith('/auth/v1/user'))return Response.json({id:user,email:'fixture@example.com'});
  if(p.endsWith('/spry_founders'))return Response.json([]);
  if(p.endsWith('/spry_memberships'))return Response.json([{client_id:client,user_id:user}]);
  if(p.endsWith('/spry_clients'))return Response.json([{id:client,service_tier:'assessment'}]);
  if(p.endsWith('/spry_assessments'))return Response.json([record]);
  if(p.endsWith('/spry_trade_sets')){setReads++;if(tradeTable==='absent')return new Response('{}',{status:404});return Response.json([{id:'set-1',block:'main',questions:SET.questions}]);}
  if(p.endsWith('/spry_save_p0_intake')){patches++;record={...record,answers:body.p_answers,revision:record.revision+1,status:'intake'};return Response.json({revision:record.revision,status:record.status});}
  if(p.endsWith('/spry_contacts'))return Response.json([]);
  throw Error('Unexpected fixture call: '+p);};
 const run=(body,path='assessment')=>onRequest({request:new Request(origin+'/api/funnel/'+path,{method:'POST',headers:{Authorization:'Bearer mock.jwt.value',Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({client_id:client,revision:record.revision,...body})}),env,params:{path:path.split('/')}});
 try{
  assert.equal((await run({answers:{intake_version:2,v2:other}})).status,200);assert.equal(setReads,0,'no trade answers: no set read');
  assert.equal((await run({answers:{intake_version:2,v2:{...other,trade:{blocks:{main:{set_id:'set-1',answers:{tq2:'o1'}}}}}}})).status,200,'a stored set answers');
  assert.equal(setReads,1);assert.equal(record.answers.v2.trade.blocks.main.answers.tq2,'o1');
  const n=patches;
  assert.equal((await run({answers:{intake_version:2,v2:{...other,trade:{blocks:{main:{set_id:'set-1',answers:{tq2:'forged'}}}}}}})).status,400,'a forged choice is refused by the real route');
  assert.equal((await run({answers:{intake_version:2,v2:{...other,trade:{blocks:{main:{set_id:'set-2',answers:{tq1:1}}}}}}})).status,400,'a set this order does not have is refused');
  assert.equal(patches,n,'nothing refused is saved');
  tradeTable='absent';
  assert.equal((await run({answers:{intake_version:2,v2:{...other,trade:{blocks:{main:{fixed:{volume:12}}}}}}})).status,200,'migration unapplied: fixed answers still save');
  assert.equal((await run({answers:{intake_version:2,v2:{...other,trade:{blocks:{main:{set_id:'set-1',answers:{tq2:'o1'}}}}}}})).status,400,'migration unapplied: no set can be answered');
  const view=await run({view:true,v:other},'assessment/trade');assert.equal(view.status,200);const vj=await view.json();assert.equal(vj.writer,false,'the view route works without the migration');
 }finally{globalThis.fetch=original;}
}
console.log('Intake trade block: save checks (400 on unknown block, set, question, choice, volume), stale drop, view with no model call, real route');
