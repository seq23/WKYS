// Alex's facts (her order 22 Dec 2026, after 13 live buyer questions): the refund, privacy, sample and prices he states come
// from ONE place, the live pages still say them, and the 13 questions run through the real route with recorded replies, where
// the fact checks go red on the wrong answers Alex gave live.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {onRequestPost,answerProblem,hasUnknownAmount} from '../functions/api/concierge.js';
import {alexFactsText,APPROVAL_LINE,REFUND_DOLLARS,REFUND_FEE_DOLLARS,REFUND_CANCEL_HOURS,ALEX_LINK_PATHS} from '../server/alex-facts.mjs';
import {linkAlexPaths} from '../assets/alex-links.js';
import {offerFacts,refundFacts} from '../assets/offer-facts.js';
import {refundFigureProblems} from './lib/refund-figures.mjs';
import {fakeD1} from './lib/fake-d1.mjs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const strip=h=>h.replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ');
// "So, " keeps the wording off the ready answers (server/alex-ready.mjs), so the model's path is what is tested here.
const ask=(env,q,ip='192.0.2.7')=>onRequestPost({request:new Request('https://example.com/api/concierge',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':ip},body:JSON.stringify({consent:true,questions:['So, '+q]})}),env});
const mk=reply=>{const seen=[];return {seen,env:{SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'true',SPRY_CONCIERGE_BILLING_MODE:'free_only',CONCIERGE_DB:fakeD1(),AI:{run:async(m,i)=>{if(i.response_format)return {response:null};seen.push(i);return {response:reply};}}}};};

// 1. One source: the numbers are the policy's, and the pages Alex points to still say them.
assert.equal(REFUND_CANCEL_HOURS,24);assert.equal(REFUND_FEE_DOLLARS,50);assert.equal(REFUND_DOLLARS,1450);assert.equal(REFUND_DOLLARS,offerFacts.assessment.price-REFUND_FEE_DOLLARS);
const refundSource=read('refund-policy.html'),refundPage=strip(refundSource),privacyPage=strip(read('privacy.html'));
// ONE refund constant (assets/offer-facts.js refundFacts): the page source holds build tokens, never the figures, and no other file retypes them.
assert.deepEqual({...refundFacts},{cancelHours:24,feeDollars:50,amountDollars:1450,fee:'$50',amount:'$1,450'});
for(const s of ['<!--@refund:hours--> hours of purchase','<!--@refund:amount--> refund','<!--@refund:fee--> administrative','before delivery'])assert.ok(refundSource.includes(s),'/refund-policy source no longer says: '+s);
assert.ok(!/\$1,450|\$50\b/.test(refundSource),'/refund-policy retypes a refund figure instead of using the constant');
assert.match(read('scripts/build.mjs'),/@refund:\(hours\|amount\|fee\)/,'the build no longer fills the refund tokens');
for(const s of ['do not use customer inputs to train','never sell','card numbers','Workers AI','keeps no inputs or outputs'])assert.ok(privacyPage.includes(s),'/privacy no longer says: '+s);
for(const f of ['assets/funnel-client.js','assets/order-financials-founder.js','server/contract-library.mjs','server/alex-facts.mjs'])assert.ok(/refundFacts/.test(read(f))&&!/\$1,450|\$50\b/.test(read(f)),f+' retypes the refund figures instead of using refundFacts');
assert.deepEqual([...ALEX_LINK_PATHS],['/blueprint','/refund-policy','/privacy','/sample-blueprint','/solutions','/free-ai-tools','/ai-for-medical-practices','/agency-ai-assessment-vs-ai-blueprint']);
assert.match(read('site/sample-preview.mjs'),/sample-blueprint/,'the sample page is built by the site');

// The built-page guard (p1-7-refund-policy-test, CI) catches a page that states another refund figure.
{const ok='<p>Cancel within 24 hours of purchase for a <strong>$1,450 refund</strong> ($1,500 less a flat <strong>$50</strong> fee); 24-hour pre-delivery cancellation</p>';
 assert.deepEqual(refundFigureProblems(ok,refundFacts),{found:4,bad:[]});
 for(const [a,b] of [['$1,450','$1,400'],['flat <strong>$50','flat <strong>$75'],['24 hours','30 hours'],['24-hour pre','48-hour pre']])assert.equal(refundFigureProblems(ok.replace(a,b),refundFacts).bad.length,1,'a changed figure must be found: '+b);}

// 2. The prompt carries the facts and the prices from the one price source.
const QUESTIONS=['What do I get for $1,500?','Is it written by AI?','Who actually writes my Blueprint?','Is the 72-hour delivery guaranteed?','What is your refund policy?','I run a private equity firm with 6 portfolio companies. How would pricing work?',"I'm a solo founder with no tech team. Is this for me?",'How is this different from just asking ChatGPT?','Do you build the tools for us or just give a plan?','What do you need from me to get started?','Is my company data kept private?','Can I see a sample Blueprint first?',"I'm the head of AI at a 500-person company. Can this cover one department?"];
const NO_MAKING='I can\'t share how a Blueprint is produced. '+APPROVAL_LINE+' You can see what you receive at /sample-blueprint.';
{const {env,seen}=mk('Start with one workflow.');await ask(env,QUESTIONS[4]);const sys=seen[0].messages[0].content;
 assert.ok(sys.includes(alexFactsText()),'the facts are in the prompt');
 for(const s of ['/refund-policy','/privacy','/sample-blueprint','24 hours','$1,450',APPROVAL_LINE,'never "their"','within 72 hours of your intake answers; that is a target, not a guarantee'])assert.ok(sys.includes(s),'prompt missing: '+s);
 assert.ok(sys.includes('"'+NO_MAKING+'"'),'the one fixed sentence is in the prompt, word for word');assert.match(sys,/Sample: \/sample-blueprint/,'the sample question has its link in the facts');
 for(const d of [offerFacts.assessment.display,offerFacts.install.display,offerFacts.engagement.display])assert.ok(sys.includes(d),'price from the one source: '+d);}
// every question, even padded to the 500-character limit, still fits the model's input room (a 502 would be an outage for him)
for(const q of QUESTIONS){const {env,seen}=mk('Start with one workflow.');const r=await ask(env,q);assert.equal(r.status,200,q);assert.ok(seen.length>=1);
 const padded=(q+' '+'x'.repeat(500)).slice(0,500);const {env:e2}=mk('Start with one workflow.');const r2=await ask(e2,padded);assert.ok([200,400].includes(r2.status),'padded '+q+' => '+r2.status);}
{const {env}=mk('Fine.');const r=await ask(env,'What is your refund policy?');assert.equal(r.status,200,'the refund question must not hit the input room');
 const {env:e3}=mk('Fine.');assert.equal((await ask(e3,'Is my company data kept private?')).status,200,'the privacy question must fit');}

// 3. Fact checks over an answer to each question. Right answers pass; the wrong answers Alex gave live (22 Dec 2026) fail.
const check=(q,a)=>{const bad=[];const has=s=>a.includes(s);
 if(q===QUESTIONS[4]){if(!/24 hours/.test(a))bad.push('refund: no 24 hours');if(!has('$1,450'))bad.push('refund: no $1,450');if(!has('/refund-policy'))bad.push('refund: no link');}
 if(q===QUESTIONS[10]&&!has('/privacy'))bad.push('privacy: no link');
 if(q===QUESTIONS[11]&&!has('/sample-blueprint'))bad.push('sample: no link');
 if((q===QUESTIONS[1]||q===QUESTIONS[2])&&!has(NO_MAKING))bad.push('making: not the one fixed sentence');
 if(/\b(?:refund|cancel)\w*[^.]*\b(?:30|thirty)[- ]days?\b/i.test(a))bad.push('refund: 30 days');
 if(/[^.]*\b72[- ]hours?\b/i.test(a)&&!/\b(?:aim|target)\b|not (?:a )?guarantee/i.test(a))bad.push('72 hours promised, not a target');
 if(/human expertise|AI assistance|combination of (?:human|people)|built-in response engine/i.test(a))bad.push('process claim');
 if(/\b(?:SPRY(?:'s)?|their (?:Blueprint|offerings|services)|their)\b[^.]*\btheir\b|SPRY's[^.]*\btheir\b/i.test(a))bad.push('speaks of SPRY as "their"');
 if(hasUnknownAmount(a))bad.push('amount that is not a published price');
 return bad;};
const GOOD={
 [QUESTIONS[0]]:'The Blueprint is a turnkey self-service plan for $1,500: your plan on one page, setup and your first 30 days, and finished work for your workflows.',
 [QUESTIONS[1]]:NO_MAKING,[QUESTIONS[2]]:NO_MAKING,
 [QUESTIONS[3]]:'No, 72 hours is a target we aim to meet after your written intake, not a guarantee.',
 [QUESTIONS[4]]:'You can cancel within 24 hours of purchase, before delivery, for a $1,450 refund ($1,500 less a flat $50 fee). After that, or after delivery, there is generally no change-of-mind refund. Details are at /refund-policy.',
 [QUESTIONS[5]]:'The Blueprint is $1,500, Transformation is $10,000, and a Partnership is from $25,000 and scoped with a person. With six companies a Partnership is usually the fit, and a person quotes it.',
 [QUESTIONS[6]]:'Yes, the Blueprint is built for a team of one: a self-service plan you can run yourself, for $1,500.',
 [QUESTIONS[7]]:'I am an AI, and a general chatbot knows nothing about your business. Our Blueprint turns your own answers into a written plan, for $1,500, with a next step for you.',
 [QUESTIONS[8]]:'The Blueprint is a plan you carry out yourself; for done-for-you work, our Transformation is $10,000.',
 [QUESTIONS[9]]:'After payment you complete a written intake of about 45 minutes, and we aim to deliver within 72 hours of it.',
 [QUESTIONS[10]]:'Paid intake goes only to commercial AI providers that do not train on customer inputs, with your consent, and we never sell information. See /privacy. Please type no confidential details here.',
 [QUESTIONS[11]]:'Yes, you can see what you receive at /sample-blueprint before you buy.',
 [QUESTIONS[12]]:'Yes, start with one department. The Blueprint is $1,500 and a person can scope more with you.'};
const BAD_LIVE=[
 [QUESTIONS[1],'The Blueprint is written by a combination of human expertise and AI assistance, but the exact process is not disclosed.'],
 [QUESTIONS[2],"I don't discuss how the Blueprint is made. What you receive is a turnkey self-service plan."],
 [QUESTIONS[4],"If you're not satisfied you can request a refund within 30 days of purchase or completion, whichever is later, and a portion of the fee may be non-refundable."],
 [QUESTIONS[9],"The intake will be saved as you go, and we'll use the information to deliver your Blueprint within 72 hours."],
 [QUESTIONS[7],"I'm designed to give advice within the context of SPRY's services, including their Blueprint, Transformation, and Partnership offerings."],
 [QUESTIONS[10],'The Blueprint contains a Governance pack, which includes an AI use policy and recommendations for who approves what.'],
 [QUESTIONS[11],"I don't discuss how the Blueprint is made, but I can tell you what you receive for $1,500."]];
for(const q of QUESTIONS){assert.ok(GOOD[q],'a recorded right answer for: '+q);
 const {env}=mk(GOOD[q]);const r=await ask(env,q);const j=await r.json();assert.equal(r.status,200,q+' '+JSON.stringify(j));assert.equal(j.answer,GOOD[q]);
 assert.deepEqual(check(q,j.answer),[],q);}
BAD_LIVE.push([QUESTIONS[4],'You can find our refund policy at /refund-policy.']);// live 22 Dec 2026 after #310: the link without the terms
for(const [q,a] of BAD_LIVE)assert.notDeepEqual(check(q,a),[],'the fact check must fail the live wrong answer to: '+q);
// the route itself refuses the refund-period lie and the process claim, with no canned answer in their place
{const {env,seen}=mk(BAD_LIVE[2][1]);const r=await ask(env,QUESTIONS[4]);assert.equal(r.status,502);assert.equal((await r.json()).error,'answer_rejected');assert.equal(seen.length,2,'one retry, naming the broken rule');
 assert.match(seen[1].messages[0].content,/refund is 24 hours before delivery/);}
assert.ok(answerProblem('You can get a refund within 30 days of purchase.'));assert.equal(answerProblem('Cancel within 24 hours for $1,450. Our revision window is 30 days.'),'');
assert.equal(answerProblem('Cancel within 24 hours of purchase for a $1,450 refund (a $50 fee). See /refund-policy.'),'');
assert.ok(answerProblem('There is a $500 fee.'),'$50 is the fee, $500 is not');
assert.ok(answerProblem('The Transformation is $1,000.'),'an invented price is refused');
// 72 hours: a target, never a promise (the live answer promised it); the route refuses it and the reader sees a named error
{const {env,seen}=mk(BAD_LIVE[3][1]);const r=await ask(env,QUESTIONS[9]);assert.equal(r.status,502);assert.equal((await r.json()).error,'answer_rejected');assert.match(seen[1].messages[0].content,/72 hours is only a target/);}
for(const bad of ['We deliver within 72 hours.','Your Blueprint will be ready in 72 hours, guaranteed.','We aim for 72 hours and guarantee it.','Your Blueprint comes in three days.'])assert.ok(answerProblem(bad),bad);
for(const ok of ['We aim to deliver within 72 hours of your intake answers; that is a target, not a guarantee.','No, 72 hours is not a guarantee.','The 72-hour delivery is a target.'])assert.equal(answerProblem(ok),'',ok);
// the process claim is refused by the route, not only by the prompt
{const {env}=mk(BAD_LIVE[0][1]);const r=await ask(env,QUESTIONS[1]);assert.equal(r.status,502);assert.equal((await r.json()).error,'answer_rejected');}
for(const bad of ['The Blueprint is written by a combination of human expertise and AI assistance.','Our process combines human experts and AI.','It is AI-assisted and then reviewed.','The Blueprint is a mix of human and AI work.'])assert.ok(answerProblem(bad),bad);
assert.equal(answerProblem('Keep a human review step in your own approvals.'),'','buyer advice is not a process claim');
// the privacy line says only what Cloudflare says, in her words
assert.ok(alexFactsText().includes('Cloudflare Workers AI, which runs this chat, says it keeps no inputs or outputs once the reply is delivered'));
assert.ok(answerProblem('Written by our team, then checked by experts.'));assert.equal(answerProblem(NO_MAKING),'','the one approved sentence is never refused');

// 4. The links: exactly the three pages, as DOM nodes, never markup.
{const node=t=>({t,nodeType:3});const doc={createTextNode:node,createElement:tag=>({tag,href:'',textContent:''})};globalThis.document=doc;
 const el=text=>({textContent:text,children:null,replaceChildren(...c){this.children=c;}});
 const a=el('Cancel in 24 hours, see /refund-policy. Also /privacy, /sample-blueprint, /evil and /privacy-x, <script>x</script> /refund-policy/../x');linkAlexPaths(a);
 const links=a.children.filter(c=>c.tag==='a').map(c=>c.href);assert.deepEqual(links,['/refund-policy','/privacy','/sample-blueprint']);
 assert.ok(a.children.some(c=>c.t&&c.t.includes('<script>')),'markup stays text');
 const none=el('No links here');linkAlexPaths(none);assert.equal(none.children,null);}
assert.doesNotMatch(read('assets/alex-links.js'),/innerHTML|insertAdjacentHTML/);
for(const f of ['assets/alex-widget.js','assets/presales-concierge.js'])assert.match(read(f),/linkAlexPaths\(/,f+' must link the paths');

// 4. The higher-plan facts are the public pages' words (her rulings 22 Dec 2026: the $10,000 and $25,000 plans are not DIY; "we dont build tools").
{const pages={solutions:strip(read('solutions.html')),faq:strip(read('faq.html')),index:strip(read('index.html'))};
 for(const [page,phrases] of [['solutions',['$10,000 SPRY AI Transformation','eligible, separately accepted bounded scopes','hand over the working system','target 30-day plan','starting at $25,000','Custom Partnership']],['faq',['Can I buy the $10,000 Transformation without buying a Blueprint first? Yes.','You can inquire about Transformation directly','The credit is not automatic for Partnership']],['index',['30-day delivery target for eligible, agreed scopes','You can skip the Blueprint and inquire directly']]])
  for(const ph of phrases)assert.ok(pages[page].includes(ph),'/'+page+' no longer says: '+ph);
 const f=alexFactsText();
 for(const ph of ['Transformation ($10,000, link /solutions): done for you, not self-service','existing AI tools','We never build or code custom tools or software in the Transformation','it can include building custom tools','Asked to build a custom tool','target 30-day plan that is not a guarantee','You can skip the Blueprint and inquire directly','A person decides whether a Blueprint payment counts toward it; never promise it','Partnership (from $25,000, link /solutions)','quoted by a person','Only the Blueprint is self-service'])assert.ok(f.includes(ph),'facts missing: '+ph);
 assert.doesNotMatch(f,/\bwe (?:can )?build\b|custom software development/i,'the facts never say we build tools');}
console.log('ALEX_FACTS_TEST_PASS one source for refund, privacy, sample and prices; 13 live questions; wrong live answers fail; links are DOM only');
