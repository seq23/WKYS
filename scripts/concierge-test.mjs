import assert from 'node:assert/strict';
import { softMax, softMin } from './lib/soft-limit.mjs';
import {onRequestPost} from '../functions/api/concierge.js';
import {fakeD1} from './lib/fake-d1.mjs';
import {industries,departments,relevantKnowledge,localOpportunity} from '../assets/concierge-knowledge.js';
// Knowledge-base sizes are our own lists, so they only warn (no-petty-tests); an empty list still fails.
assert.ok(industries.length>0&&departments.length>0);softMin(industries.length,29,'concierge industries');softMin(departments.length,13,'concierge departments');
assert.match(relevantKnowledge('manufacturing operations'),/maintenance/);
assert.match(localOpportunity('accounting firm'),/Blueprint/);
const req=questions=>new Request('https://example.com/api/concierge',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify({consent:true,questions})});
let calls=0;
const env={SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'true',SPRY_CONCIERGE_BILLING_MODE:'free_only',CONCIERGE_DB:fakeD1(),AI:{run:async()=>{calls++;return {response:'Start with document classification and human review.'}}}};
assert.equal((await onRequestPost({request:req(['accounting firm']),env:{}})).status,503);
assert.equal((await onRequestPost({request:req(['email me at person@example.com']),env})).status,400);
assert.equal(calls,0);
assert.equal((await onRequestPost({request:req(['accounting firm']),env})).status,200);
assert.equal(calls,1);
for(let i=1;i<8;i++)assert.equal((await onRequestPost({request:req(['accounting firm']),env})).status,200,'8 a minute answer');
assert.equal((await onRequestPost({request:req(['accounting firm']),env})).status,429,'the 9th in a minute is slowed');
assert.equal(calls,8);
console.log('concierge mock checks passed');

import {createSalesPolicy,opening,salesLinks} from '../assets/concierge-sales.js';
const sales=createSalesPolicy();
assert.equal(sales.recommend('I want an implementation roadmap'),'blueprint');
assert.equal(sales.recommend('I am not interested in Blueprint'),null);
assert.equal(sales.recommend('I have no time, implement for us'),'transformation');
assert.equal(sales.recommend('stop selling'),null);
assert.equal(sales.recommend('automation'),null);
sales.reset();
assert.equal(sales.recommend('I want to purchase the Blueprint'),'blueprint');
assert.match(opening('/free-ai-tools'),/discovery/);
assert.equal(salesLinks.blueprint.href,'/blueprint');

import {objections,relevantObjections} from '../assets/concierge-knowledge.js';
assert.ok(objections.length>0);softMin(objections.length,20,'concierge objections');
assert.match(relevantObjections('staff resistance training')[0],/adoption/);
const declined=createSalesPolicy();
declined.recommend('stop selling');
assert.deepEqual(declined.preferences().rejected.sort(),['blueprint','partnership','transformation']);

import {patterns,implementationPatterns} from '../assets/concierge-knowledge.js';
assert.equal(objections.length,50);
assert.equal(patterns.length+implementationPatterns.length,52);
assert.match(relevantKnowledge('webhook events'),/event authenticity/);
assert.match(relevantKnowledge('multilingual translation'),/native-language/);
assert.doesNotMatch(relevantKnowledge('webhook events'),/native-language/);
softMax(relevantKnowledge('manufacturing operations security privacy webhook events').length,2500,'concierge knowledge characters');

import {automationUseCases,technologyCategories,implementationRisks,relevantExamples} from '../assets/concierge-knowledge.js';
assert.equal(automationUseCases.length,224);
assert.equal(new Set(automationUseCases.map(x=>x[1])).size,224);
assert.equal(technologyCategories.length,30);
assert.equal(implementationRisks.length,20);
assert.match(relevantExamples('manufacturing defect image triage').join(' '),/defect image triage/);
assert.match(relevantExamples('healthcare referral document sorting').join(' '),/no autonomous clinical decisions/);
assert.match(relevantExamples('tenant leakage').join(' '),/access boundaries/);
assert.ok(relevantExamples('manufacturing finance accounting retail privacy security').length<=4);

import {advisorOfferLink,allowsAdvice} from '../assets/concierge-sales.js';
assert.equal(advisorOfferLink('unknown'),null);
assert.equal(advisorOfferLink('blueprint','unknown'),null);
const tagged=new URL(advisorOfferLink('blueprint','inline'),'https://example.com');
assert.equal(tagged.pathname,'/blueprint');
assert.equal(tagged.searchParams.get('utm_source'),'spry_alex');
assert.equal(tagged.searchParams.get('utm_content'),'inline');
assert.equal(allowsAdvice('Buy the Blueprint',{rejected:['blueprint']}),false);
assert.equal(allowsAdvice('Consider workflow readiness',{rejected:['blueprint']}),true);

import {createAdvisorMetrics} from '../assets/concierge-sales.js';
import {onRequest as metricsRequest} from '../functions/api/concierge-metrics.js';
const synced=createSalesPolicy(), snapshots=[];
const unsub=synced.subscribe(p=>snapshots.push(p.rejected));
synced.recommend('stop selling');assert.equal(snapshots[0].length,3);
unsub();synced.reset();assert.equal(snapshots.length,1);
let optIn=false;const sent=[];
const record=createAdvisorMetrics('inline',()=>optIn,(url,options)=>sent.push(JSON.parse(options.body)));
record('question');assert.equal(sent.length,0);
optIn=true;record('question');record('question');record('private transcript');
assert.deepEqual(sent,[{consent:true,surface:'inline',event:'question'}]);
const metricReq=body=>new Request('https://example.com/api/concierge-metrics',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify(body)});
const points=[];const menv={SPRY_CONCIERGE_METRICS_ENABLED:'true',CONCIERGE_METRICS:{writeDataPoint:p=>points.push(p)},CONCIERGE_RATE:{limit:async()=>({success:true})}};
assert.equal((await metricsRequest({request:metricReq(sent[0]),env:{}})).status,503);
assert.equal((await metricsRequest({request:metricReq({...sent[0],question:'private'}),env:menv})).status,400);
assert.equal((await metricsRequest({request:metricReq(sent[0]),env:menv})).status,204);
assert.deepEqual(points,[{indexes:['alex'],blobs:['inline','question'],doubles:[1]}]);

const optout=createSalesPolicy();optout.recommend('no paid services');optout.resetConversation();assert.equal(optout.recommend('need automation'),null);assert.equal(allowsAdvice('We will implement this for you',{rejected:['transformation']}),false);
assert.equal((await onRequestPost({request:req(['accounting firm']),env:{...env,SPRY_CONCIERGE_BILLING_MODE:'paid'}})).status,503);

// Both UI adapters use the same privacy, no-fallback and consent-epoch contract.
import {createAdvisorConversation} from '../assets/concierge-sales.js';
const commonPolicy=createSalesPolicy();commonPolicy.reset();let remoteCalls=0;
const common=createAdvisorConversation(commonPolicy,async()=>{remoteCalls++;return new Response(JSON.stringify({ok:true,answer:'Start with a workflow inventory.'}));});
assert.equal(common.start('email me at person@example.com').blocked,true);
assert.equal(remoteCalls,0);
const turn=common.start('I run an accounting firm');assert.equal('text' in turn,false);assert.equal(remoteCalls,0);
assert.equal((await turn.remote()).ok,false);assert.equal((await turn.remote(false)).ok,false);assert.equal(remoteCalls,0);
const first=await turn.remote(true);assert.equal(first.ok,true);assert.equal(first.answer,'Start with a workflow inventory.');assert.equal(remoteCalls,1);
common.clearRemote();assert.equal((await turn.remote(true)).ok,false);assert.equal(remoteCalls,1);
await common.start('no sales pitches').remote(true);assert.equal((await common.start('automation roadmap').remote(true)).offer,null);
assert.equal((await common.start('accounting firm').remote(true)).offer,null);
commonPolicy.reset();

// What the visitor MEANT (her words 26 Dec 2026: "intent, not word lists"): the call that answers also reads the last line.
// Each case is one phrasing per buyer the word list gets wrong, sent through the page code and the real route.
import {readVisitor,READ_ASK} from '../functions/api/concierge.js';
import {MAX_INPUT_BYTES} from '../server/concierge-budget.mjs';
let visitor=0;
function chat(replies){
 const seen=[];let n=0;
 const env={SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'true',SPRY_CONCIERGE_BILLING_MODE:'free_only',CONCIERGE_DB:fakeD1(),AI:{run:async(_m,{messages})=>{seen.push(messages[0].content);return {response:replies[Math.min(n++,replies.length-1)]};}}};
 const ip='198.51.100.'+(++visitor);
 const send=(url,o)=>onRequestPost({request:new Request('https://example.com'+url,{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':ip},body:o.body}),env});
 const policy=createSalesPolicy();policy.reset();const conv=createAdvisorConversation(policy,send);
 return {policy,seen,send,say:line=>conv.start(line).remote(true),conv};
}
const SAID='Start by listing where your team retypes the same details.';
const meant=read=>SAID+'\nREAD: '+JSON.stringify({declined:[],reopened:[],...read});
const BUYERS=[
 ['accounting firm',null,"We're not interested in a new CRM, but the blueprint sounds good",{ready:[true,'the blueprint sounds good']},{offer:'blueprint',rejected:[]},{offer:null,rejected:['blueprint']}],
 ['insurance agency','I want an implementation roadmap',"Honestly we can't swing another purchase right now",{declined:[['shown',"can't swing another purchase"]]},{offer:null,rejected:['blueprint']},{offer:'blueprint',rejected:[]}],
 ['law firm',null,'Could someone just set all of this up for our office?',{delivery:['done_for_you','set all of this up']},{offer:'transformation',rejected:[]},{offer:null,rejected:[]}],
 ['consultancy',null,'What would this run for a shop our size?',{ready:[true,'what would this run']},{offer:'blueprint',rejected:[]},{offer:null,rejected:[]}],
];
for(const [buyer,before,line,read,byModel,byWords] of BUYERS){
 for(const [reading,want] of [[meant(read),byModel],[SAID,byWords]]){
  const c=chat(before?[meant({ready:[true,'roadmap']}),reading]:[reading]);
  if(before)assert.equal((await c.say(before)).offer,'blueprint',buyer);
  const r=await c.say(line),how=buyer+(reading===SAID?' (no reading)':' (read)');
  assert.equal(r.ok,true,how);assert.equal(r.answer,SAID,how+': the reading is never shown');
  assert.equal(r.offer,want.offer,how);assert.deepEqual(c.policy.preferences().rejected,want.rejected,how);
  assert.ok(c.seen.at(-1).includes('READ: {"declined"'),how+': the reading is asked for in the same call');
  assert.equal(c.seen.length,before?2:1,how+': no added call');
 }
}
// The reading must quote the visitor: a quote they never wrote is refused and the words decide that part.
{const forged=readVisitor(meant({declined:[['blueprint','stop selling to me']],delivery:['custom','a custom build']}),'Sounds useful for our clinic');
 assert.equal(forged.said,SAID);assert.equal(forged.read.declined,undefined);assert.equal(forged.read.delivery,undefined);
 for(const broken of [SAID+'\nREAD: {not json',SAID+' READ: {"declined":','' +SAID+'\n**READ**: ']){const r=readVisitor(broken,'hello');assert.equal(r.read,null,broken);assert.equal(r.said,SAID,broken);}
 assert.equal(readVisitor(SAID,'hello').read,null);
 const c=chat([SAID+'\nREAD: {broken']);const r=await c.say('stop selling');assert.equal(r.answer,SAID);assert.equal(c.policy.preferences().rejected.length,3,'an unreadable reading falls to the words');}
// An answer that pitches what the visitor just turned down, in words no list knows, is asked again.
{const line='Our nephew already wrote us a plan, so we are set on that';
 const read={declined:[['blueprint','already wrote us a plan']]};
 const c=chat(['Our Blueprint would help you next.\nREAD: '+JSON.stringify({declined:[],reopened:[],...read}),meant(read)]);
 const r=await c.say(line);assert.equal(r.ok,true);assert.equal(r.answer,SAID);assert.equal(c.seen.length,2);assert.match(c.seen[1],/declined offer: blueprint/);
 assert.ok(!c.seen[1].includes(READ_ASK),'the retry asks for no second reading; the first one is kept');assert.deepEqual(c.policy.preferences().rejected,['blueprint']);
 for(const sys of c.seen)assert.ok(new TextEncoder().encode(sys+line).length+1<=MAX_INPUT_BYTES,'every call fits, the retry included');}
// With no room for the reading request, the question is still answered and the words decide.
{let dropped=false;
 for(let size=200;size<=1400&&!dropped;size+=100){
  const c=chat([SAID]);const questions=[];for(let left=size;left>0;left-=490)questions.push('intake '.repeat(Math.ceil(Math.min(left,490)/7)).slice(0,Math.min(left,490)).trim());
  const res=await c.send('/api/concierge',{body:JSON.stringify({consent:true,questions})});
  if(res.status!==200)break;
  dropped=!c.seen[0].includes('READ: {"declined"');
 }
 assert.ok(dropped,'a long question drops the reading request before it is ever refused');}
// A decline said in a turn whose answer is thrown away is still kept.
{const policy=createSalesPolicy();policy.reset();let conv;conv=createAdvisorConversation(policy,async()=>{conv.clearRemote();throw Error('left');});
 assert.equal((await conv.start('no sales pitches').remote(true)).error,'stale');assert.equal(policy.preferences().rejected.length,3);}
console.log('Alex reads what a visitor meant; words decide only without a reading.');
