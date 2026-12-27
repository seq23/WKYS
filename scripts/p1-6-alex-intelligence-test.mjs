import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fakeD1} from './lib/fake-d1.mjs';
import {ALEX_SCOPES,ALEX_ROLES,identifyAlexSignals,createAlexDiscovery} from '../assets/alex-intelligence.js';
import {taxonomy} from '../server/targeting-taxonomy.mjs';
import {createSalesPolicy,advisorOfferLink,allowsAdvice,createAdvisorConversation,salesLinks} from '../assets/concierge-sales.js';
import {onRequestPost} from '../functions/api/concierge.js';
import {onRequest as metricsRequest} from '../functions/api/concierge-metrics.js';
assert.deepEqual(Object.keys(ALEX_SCOPES).sort(),Object.keys(taxonomy.scopes).sort(),'use canonical eight scope IDs');
for(const key of Object.keys(ALEX_ROLES))assert(key in taxonomy.buyers,'buyer registry is canonical');
for(const [q,expected] of [
 ['My personal life','personal'],['Our business','business'],['Multiple ventures','multi_venture'],
 ['Personal and business workflows','combined'],['Our department','department'],['My division','division'],
 ['One AI initiative','initiative'],['One portfolio company','portfolio_company']
])assert.equal(identifyAlexSignals(q).scope,expected,q);
const diy=createAlexDiscovery();let d=diy.update('I am the CFO of one department and want a plan to implement ourselves');
assert.equal(d.route,'blueprint');assert.equal(d.offer,'blueprint');assert.equal(d.eligibilityConfirmed,false);
assert.equal(d.customQuoteCents,null);
assert.match(d.explanation,/standalone Blueprint/);
d=diy.update('This is for multiple departments but I still want to do it ourselves');
assert.equal(d.route,'blueprint','DIY selection must not be forced into custom');
diy.reset();assert.equal(diy.snapshot().delivery,null);
const build=createAlexDiscovery();let b=build.update('I am the owner of one business. Build this for us and hand us the keys');
assert.equal(b.route,'transformation_review');assert.equal(b.offer,'transformation');assert.equal(b.ownerApprovalRequired,true);
assert.match(b.explanation,/not required/);
b=build.update('Across multiple departments with complex legacy systems');
assert.equal(b.route,'partnership_review');assert.equal(b.offer,'partnership');
assert.match(b.explanation,/exact quote requires human/);
const large=createAlexDiscovery();const e=large.update('Enterprise-wide custom engagement across multiple divisions');
assert.equal(e.route,'partnership_review');assert.equal(e.eligibilityConfirmed,false);
const regulated=createAlexDiscovery();regulated.update('We need patient records for an autonomous credit decision');
const r=regulated.update('Build this for us');assert.equal(r.route,'human_review');assert.equal(r.offer,null);
const unknown=createAlexDiscovery().update('Hi!');assert.equal(unknown.offer,null);
// A model reading of the line drives the fit; a sensitive-decision word still stops at a person.
{const line='Could someone just set all of this up for our office?';
 assert.equal(createAlexDiscovery().update(line,{delivery:'done_for_you'}).route,'transformation_review');
 assert.equal(createAlexDiscovery().update(line).route,'undetermined','the words alone miss it');
 assert.equal(createAlexDiscovery().update('We need patient records for an autonomous credit decision',{delivery:'custom'}).route,'human_review');}
assert.ok(unknown.question);
assert.equal(identifyAlexSignals("I don't want done-for-you").delivery,null);
assert.equal(identifyAlexSignals('I am the decision maker').authority,'self_reported_sponsor');
assert.equal(identifyAlexSignals('Need procurement to approve').authority,'approval_needed');
for(const role of ['CEO','CFO','CIO','Chief of staff','PE operating partner'])assert.ok(identifyAlexSignals(role).role,role);
assert.equal(advisorOfferLink('partnership','inline').split('?')[0],'/90-day-ai-engagement');
assert.equal(salesLinks.blueprint.label.includes('$'),false);
assert.equal(salesLinks.partnership.label.includes('$'),false);
const sales=createSalesPolicy();assert.equal(sales.recommend('Show me Partnership'), 'partnership');
assert.equal(sales.recommend('No thanks, not interested in Partnership'),null);
assert.equal(allowsAdvice('Try Partnership',{rejected:['partnership']}),false);
// Isolate customer test scenarios.
sales.reset();
const {presalesAnswer}=await import('../assets/concierge-sales.js');
assert.match(presalesAnswer('partnership'),/25,000/);
assert.match(presalesAnswer('transformation'),/10,000/);
// With no model to read the line, the words decide: the offer and the fit still arrive.
const down=async()=>{throw Error('provider down');};
const policy=createSalesPolicy();const session=createAdvisorConversation(policy,down);
const turn=await session.start('I run one business and want SPRY to build it for us').remote(true);
assert.equal(turn.error,'network');
assert.equal(turn.insight.route,'transformation_review');assert.equal(turn.offer,'transformation');
assert.match(turn.insight.explanation,/eligibility|scope|feasibility/i);
assert.equal((await session.start('patient records').remote(true)).offer,null);
session.reset();assert.equal((await session.start('Just a question').remote(true)).insight.summary,'Scope and delivery preference not established');
const declined=createSalesPolicy();const declinedSession=createAdvisorConversation(declined,down);
await declinedSession.start('No sales pitches').remote(true);assert.equal((await declinedSession.start('I want a custom Partnership').remote(true)).offer,null);
const afterDecline=await declinedSession.start('For our department').remote(true);assert.equal(afterDecline.offer,null);assert.equal(afterDecline.answer,undefined);
assert.equal(declinedSession.start('email me at a@example.com').blocked,true);
const req=(questions,rejected=[])=>new Request('https://example.com/api/concierge',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify({consent:true,questions,rejected})});
let system='';const env={SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'true',SPRY_CONCIERGE_BILLING_MODE:'free_only',CONCIERGE_DB:fakeD1(),AI:{run:async(_m,{messages})=>{system=messages[0].content;return {response:'Review workflow scope and human approvals before implementation.'};}}};
assert.equal((await onRequestPost({request:req(['Build this for us','Multiple departments']),env})).status,200);
assert.match(system,/route=partnership_review/);
assert.match(system,/not approval/);
assert.match(system,/Blueprint is optional/);
assert.equal((await onRequestPost({request:req(['password: secret']),env})).status,400);
assert.equal((await onRequestPost({request:req(['Build this for us'],['partnership']),env})).status,200);
assert.equal((await onRequestPost({request:req(['Please give me a quote']),env:{...env,AI:{run:async()=>({response:'Your custom quote is $45000 and you are eligible.'})}}})).status,502);
const metricReq=new Request('https://example.com/api/concierge-metrics',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify({consent:true,event:'partnership_click',surface:'widget'})});
const points=[];assert.equal((await metricsRequest({request:metricReq,env:{SPRY_CONCIERGE_METRICS_ENABLED:'true',CONCIERGE_METRICS:{writeDataPoint:x=>points.push(x)},CONCIERGE_RATE:{limit:async()=>({success:true})}}})).status,204);assert.equal(points.length,1);
const widget=await readFile('public/index.html','utf8');assert.match(widget,/>Discuss Partnership<\/a>/);
const inline=await readFile('public/blueprint.html','utf8');assert.match(inline,/data-alex-offer="partnership"/);
const scripts=await Promise.all(['assets/alex-widget.js','assets/presales-concierge.js'].map(p=>readFile(p,'utf8')));
for(const js of scripts)assert.match(js,/showAlexInsight/);
assert.ok(widget.includes('/assets/alex-widget.js'));
for(const html of [widget,inline]){assert.doesNotMatch(html,/Enable AI processing of my questions|Enable AI conversation:/);assert.match(html,/data-alex-ai-send/);assert.doesNotMatch(html,/data-alex-local-send|Ask without AI/);assert.match(html,/AI processing by Cloudflare Workers AI/);}
for(const js of scripts){assert.doesNotMatch(js,/metricsConsent|createAdvisorMetrics/);assert.doesNotMatch(js,/submitter/);assert.match(js,/turn\.remote\(true\)/);}
console.log('P1.6 Alex discovery, offers, safety, consent, provider prompt, markup and routing tests passed');
