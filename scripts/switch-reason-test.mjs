// The copywriter seat and reader (D) (growth message, 19 Dec 2026): growth copy is written and checked around the
// buyer's own switch reason. All 11 buyer types run the real job path on a fake plan lane (recorded fixture replies,
// no model call, no network, $0); the test reads what each writer and check call was actually sent. It proves what the
// writer and checker are told, not how a model words the copy. `node scripts/switch-reason-test.mjs buyer-owner` runs one.
import assert from 'node:assert/strict';
import {freeRunBuyer,intakeAnswers} from './free-run-v7.mjs';
import {BUYERS,PASS_VERDICT} from './replay/saved-drafts.mjs';
import {structureFixtureV3,writerReply,NO_FAULTS,asEdits} from './assessment-structure-fixture.mjs';
import {growthPrompt} from '../server/blueprint-writer.mjs';
import {structurePrompt} from '../server/assessment-structure.mjs';
import {buyerReadPrompt,SWITCH_READER} from '../server/blueprint-buyer-read.mjs';
import {COPY_RULE,sellsToCustomers,switchReason,growthContext} from '../server/growth-parts.mjs';
import {expertRole} from '../server/packs.mjs';
import {cardKinds} from '../server/card-parts.mjs';
import {BUYER_TYPES,legacyProjection} from '../assets/intake-v2.js';

// 1. Who has a switch reason: exactly the types the intake asks about their customers, checked against its projection.
for(const {id} of BUYER_TYPES){
 const v={c1:id,c1b:'home_services',c2:'Northside',biz_customers:'ZZ-WHY-THEY-PICK-US',wf:[]};
 assert.equal(sellsToCustomers({v2:v}),legacyProjection(v).profile.includes('ZZ-WHY-THEY-PICK-US'),id+': the switch reason follows the intake question');
}
assert.deepEqual(BUYER_TYPES.filter(t=>!sellsToCustomers({v2:{c1:t.id}})).map(t=>t.id),['ai_leader','technology','individual'],'who has no customers to write for');
// The buyer's words only: nothing when they gave none, when only the offer is known, or when the answer is left over
// from another buyer type.
const own=(c1,o)=>({intake_version:2,v2:{c1,...o}});
assert.deepEqual(switchReason(own('owner',{biz_customers:' Landlords who need same-day visits ',top_offer:'Service plans'})),{who_buys_and_why:'Landlords who need same-day visits',top_offer:'Service plans'});
assert.deepEqual(switchReason(own('owner',{biz_customers:'Landlords'})),{who_buys_and_why:'Landlords'});
for(const o of [{},{biz_customers:'   '},{top_offer:'Service plans'}]){assert.equal(switchReason(own('owner',o)),null);assert.ok(!('switch_reason' in growthContext(own('owner',o))),'no invented reason');}
for(const t of ['individual','technology','ai_leader'])assert.equal(switchReason(own(t,{biz_customers:'left over'})),null,t+' has no customers to switch');
assert.ok(!buyerReadPrompt(own('individual',{})).includes(SWITCH_READER)&&buyerReadPrompt(own('owner',{})).includes(SWITCH_READER),'reader (D) only where customers buy');
// The rule reaches every writer call, and the copywriter seat is in every pack's expert table.
assert.ok(structurePrompt().includes(COPY_RULE)&&growthPrompt().includes(COPY_RULE),'the writer is told');
assert.equal(expertRole('home_services','sales copy and offers').role,'conversion copywriter for home services businesses');
assert.equal(expertRole('other','sales copy and offers').role,'conversion copywriter');
assert.ok(cardKinds('law_pi').includes('sales copy and offers'));

// 2. All 11 buyers, the real job path.
const RUN=process.argv[2]?[process.argv[2]]:BUYERS;
if(!process.argv[2])assert.equal(RUN.length,11,'all 11 buyer types');
const render={fetch:async()=>new Response(Buffer.concat([Buffer.from('%PDF-1.7\n'),Buffer.alloc(2000,32)]))};
// The writer's split calls answer from the shared fixture (writerReply); every other call is a canned fixture reply.
function lane(answers,seen){
 let doc=null;
 const pick=hs=>Object.fromEntries(hs.map(h=>[h,doc.sections[h]]));
 return async(messages,purpose)=>{
  const sys=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n'),user=messages.filter(m=>m.role==='user').map(m=>m.content).join('');
  seen.push({purpose,sys,user});
  // The fixture draft takes the plan's own workflow count from the first writer call that carries it.
  if(!doc&&user.includes('"workflow_ranking"')){const rank=JSON.parse(user).decided_facts.workflow_ranking,n=rank.planned.length;doc=structureFixtureV3(answers,{n,listed:n+rank.not_planned.length});}
  if(purpose==='review')return PASS_VERDICT;
  if(purpose==='repair')return JSON.stringify({version:1,sections:pick(JSON.parse(user).targets)});
  if(purpose==='desk')return NO_FAULTS;
  if(purpose==='edit_repair')return asEdits(doc,{sections:{Architecture:doc.sections.Architecture}});
  if(purpose==='trade_normaliser')return JSON.stringify({trade_noun:'bookkeeping',closest_pack:'accounting',fits_pack:'yes',confidence:'high',unit_noun:'client file',safety_flag:false,regulated_flags:[],regulated_acts:[],other_act:'',patterns:[],counterparties:[]});
  const reply=writerReply(doc,messages);
  if(reply===undefined)throw Error('fake lane: unexpected purpose '+purpose);
  return reply;
 };
}
const failures=[];let withReason=0,withoutReason=0;
for(const buyer of RUN){
 try{
  const answers=intakeAnswers(buyer),v=answers.v2,seen=[];
  const sells=sellsToCustomers(answers),who=sells?String(v.biz_customers||'').trim():'';
  const r=await freeRunBuyer({buyer,lane:lane(answers,seen),render,answers});
  assert.equal(r.status,'pass',JSON.stringify([r.status,r.code,r.message,r.findings]).slice(0,900));
  const growth=seen.filter(c=>c.purpose==='growth');
  assert.ok(growth.length>=1,'the growth call ran');
  for(const c of growth){
   assert.ok(c.sys.includes(COPY_RULE),'the copywriter rule reaches the growth call');
   const reason=JSON.parse(c.user).growth_context.switch_reason;
   if(who)assert.equal(reason?.who_buys_and_why,who,'the growth call gets the buyer\'s own reason');
   else assert.equal(reason,undefined,'no reason is made up');
  }
  const reviews=seen.filter(c=>c.purpose==='review');
  assert.ok(reviews.length>=1,'the check ran');
  for(const c of reviews)assert.equal(c.sys.includes(SWITCH_READER),sells,'reader (D) '+(sells?'reads':'does not read')+' this buyer\'s draft');
  if(who)withReason++;else withoutReason++;
  console.log(`switch reason ${buyer}: pass, ${who?'from their own words':sells?'none given, none invented':'no customers, no reader D'}`);
 }catch(e){failures.push(buyer+': '+e.message);}
}
assert.deepEqual(failures,[]);
if(!process.argv[2])assert.ok(withReason>=7&&withoutReason>=3,`both kinds of buyer ran: ${withReason} with a reason, ${withoutReason} without`);
console.log(`SWITCH_REASON_PASS: ${RUN.length} buyer types on recorded replies, $0, no model call`);
