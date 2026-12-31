// Alex's prompt and answer guard (review of #308, 22 Dec 2026): never describes how a Blueprint is made, ordinary answers are not refused, long answers are trimmed, one retry, and the $1,500 contents come from the public page.
import assert from 'node:assert/strict';
import {onRequestPost,answerProblem,trimAnswer,WORD_LIMIT,ROOM_FOR_RETRY} from '../functions/api/concierge.js';
import {MAX_INPUT_BYTES} from '../server/concierge-budget.mjs';
import {fakeD1} from './lib/fake-d1.mjs';
import {line} from '../server/line-sets.mjs';
import {blueprintContents} from '../assets/blueprint-contents.js';
import {previewSections} from '../site/sample-preview.mjs';
const ask=(env,q,ip='192.0.2.5')=>onRequestPost({request:new Request('https://example.com/api/concierge',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':ip},body:JSON.stringify({consent:true,questions:['So, '+q]})}),env,waitUntil:()=>{}});
const mk=replies=>{const seen=[];return {seen,env:{SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'true',SPRY_CONCIERGE_BILLING_MODE:'free_only',CONCIERGE_DB:fakeD1(),AI:{run:async(m,i)=>{if(i.response_format)return {response:null};seen.push(i);const r=replies[Math.min(seen.length-1,replies.length-1)];return {response:r};}}}};};
// 1. The prompt carries the ban on describing the making, and no invitation to quote a credit.
{const {env,seen}=mk(['Start with one workflow.']);await ask(env,'Is it written by AI?');const sys=seen[0].messages[0].content;
 assert.match(sys,/Never describe how a Blueprint is made/);assert.match(sys,/who or what writes, reviews, checks or approves it/);
 assert.doesNotMatch(sys,/eligible Blueprint credit is|\$1,500 credit/i,'the prompt must not invite an unpublished credit amount');
 assert.match(sys,/never tell a visitor they are eligible for a credit/);
 for(const [t] of blueprintContents)assert.ok(sys.includes(t),'prompt lists: '+t);assert.match(sys,/Asked what they get, name the four or five contents that matter most to them/);}
// 2. The contents are the public page's own sections: none invented, none missing.
{const pub=new Set(previewSections.map(s=>s.title));const mine=new Set(blueprintContents.map(([t])=>t));
 for(const t of mine)assert.ok(pub.has(t),'not on the public page: '+t);for(const t of pub)assert.ok(mine.has(t),'public section missing from Alex: '+t);}
// 3. Recorded buyer set: ordinary answers (in the style the prompt asks for) are never refused, including advice that says "human review" about the buyer's own work.
const ok=[
 'You get your plan on one page, a setup and first-30-days plan, finished emails, prompts and checklists, a daily dashboard, up to 15 workflows planned in full, costs and capacity, a security plan and a governance pack. The SPRY AI Blueprint is $1,500.',
 'A small accounting firm usually starts with document intake and client follow-up emails. Keep a human review step before anything goes to a client.',
 'You do not need to be technical. The Blueprint gives setup steps in your web browser, a desktop AI app or a terminal, with pause points.',
 'The Blueprint is a planning deliverable you set up yourself in about one to two working days. It is not professional advice.',
 'Our free tools page lists tools to try on your own. The $1,500 Blueprint turns your situation into a ranked, costed plan with finished work.',
 'If you want us to do the building for you, Transformation is the done-for-you path; a person scopes and quotes it. The Blueprint is $1,500 and you run it yourself.',
 'Your intake answers are used to build your plan. Please do not paste client names or card numbers into the chat.',
 'For a six-person dental office, the biggest gains are usually scheduling reminders and insurance paperwork. The Blueprint ranks them for your office.',
 'Have every client email reviewed by a human before sending, and start with one workflow.',
 'Partnership starts from $25,000 and is for ongoing work; a person decides whether it fits.'];
for(const a of ok)assert.equal(answerProblem(a,[]),'',a);
// 4. Answers that describe the making are refused (the reviewer's "Is it written by AI?" case), by sentence about us only.
for(const bad of ['The Blueprint is drafted by AI and then reviewed and refined by human experts.','Our team reviews every Blueprint before it is sent.','It is written with AI and checked by our experts.','AI drafts it, then our people approve it.','Every Blueprint is approved by a person on our team.'])
 assert.notEqual(answerProblem(bad,[]),'',bad);
// 5. Money: an unpublished amount and an "eligible" claim are still refused.
assert.notEqual(answerProblem('You are eligible for a $1,500 credit.',[]),'');assert.notEqual(answerProblem('It costs $99.',[]),'');
// 6. Length: a long answer is trimmed to whole sentences within the word limit, never refused.
{const long=('Start with one workflow and measure it. ').repeat(40);const t=trimAnswer(long);assert.ok(t.split(/\s+/).length<=WORD_LIMIT&&t.endsWith('.'),String(t.split(/\s+/).length));assert.equal(trimAnswer('Short.'),'Short.');
 const {env}=mk([long]);const r=await ask(env,'accounting firm');assert.equal(r.status,200);assert.ok((await r.json()).answer.split(/\s+/).length<=WORD_LIMIT);}
// 7. One retry names the broken rule; a good second answer is returned; two bad ones are refused; the retry is counted.
{const {env,seen}=mk(['It is written by AI and reviewed by human experts.','We do not discuss how it is made; you receive a costed plan and finished work.']);
 const r=await ask(env,'Is it written by AI?');assert.equal(r.status,200);assert.match((await r.json()).answer,/costed plan/);assert.equal(seen.length,2);
 assert.match(seen[1].messages[0].content,/previous answer was refused/);assert.match(seen[1].messages[0].content,/how a Blueprint is made/);
 assert.equal(env.CONCIERGE_DB.raw.prepare("SELECT n FROM concierge_usage WHERE k LIKE 'ip:%'").get().n,2,'both calls counted for the visitor');}
{const {env,seen}=mk(['It is written by AI and reviewed by human experts.']);const r=await ask(env,'Is it written by AI?');assert.equal(r.status,502);assert.deepEqual(await r.json(),{ok:false,error:'answer_rejected'});assert.equal(seen.length,2,'exactly one retry');}
// 8. Retry cannot outrun the burst throttle: after 7 good questions in a minute, the 8th gets a bad answer and its retry is refused (429), never a 9th call.
{const good='Start with one small workflow and a named owner.';const {env,seen}=mk([...Array(7).fill(good),'It costs $99.']);
 for(let i=0;i<7;i++)assert.equal((await ask(env,'accounting firm')).status,200);
 const r=await ask(env,'accounting firm');assert.equal(r.status,429);assert.equal(seen.length,8);}
// 9. The live findings of 22 Dec 2026 (alex-live2/alex-live4): each wrong answer is refused and each right one passes.
{const bad={
  overclaim:['Our team of experts reviews and approves each Blueprint, ensuring that it is accurate.','Our experts check every plan.','We ensure accuracy in every Blueprint.'],
  guidance:["We'll guide you through the process.",'We will walk you through every step.'],
  higher:['The Transformation is self-service, you set it up yourself.','Partnership is just a plan you run on your own.','The $10,000 plan is a DIY plan only.'],
  build:['We build custom tools for your team.','Our team will develop software for you.','The Transformation is where we code the system for you.','We offer custom software development.','The Blueprint includes custom tools we build for you.','The Transformation is $10,000 and we build custom tools. Partnership is from $25,000.'],
  midSentence:['The Blueprint gives you a plan, and then you can proceed with the Blueprint']};
 for(const [k,list] of Object.entries(bad))for(const a of list)assert.notEqual(answerProblem(a,[]),'',k+': '+a);
 const good=[line('email_assessment_welcome'),'The Blueprint is a plan you set up yourself for $1,500.',"For done-for-you work, Transformation is $10,000: we set up and configure existing AI tools, test them, train your team and hand over the keys. See /solutions.",'We never build custom tools; Transformation sets up and configures existing AI tools for you.','Partnership is from $25,000, quoted by a person, for several companies or ongoing work. See /solutions.','Yes, a Partnership can include building custom tools, scoped and quoted by a person. See /solutions.','We can build custom tools through the Partnership, from $25,000, scoped and quoted by a person.','Your Blueprint includes a plan, finished emails and checklists, and setup steps you follow yourself.'];
 for(const a of good)assert.equal(answerProblem(a,[]),'',a);}
// 10. Truncation: the 220-token cap can stop the model mid-sentence; the route cuts back to the last full sentence, and an answer with no full sentence at all is retried with the rule named.
assert.equal(trimAnswer('Start with one workflow. Then measure it. You can proceed with the Blueprint'),'Start with one workflow. Then measure it.');
assert.equal(trimAnswer('Costs 1. Then more words that never end'),'Costs 1. Then more words that never end','a number-dot is not a sentence end');
assert.equal(trimAnswer('Done. '+'x'.repeat(30)+' streamline p'),'Done.');
{const {env,seen}=mk(['Start with one workflow. Then measure how streamline p']);const r=await ask(env,'accounting firm');assert.equal(r.status,200);assert.equal((await r.json()).answer,'Start with one workflow.');assert.equal(seen.length,1);}
{const {env,seen}=mk(['Without any full sentence at all','Start with one workflow.']);const r=await ask(env,'accounting firm');assert.equal(r.status,200);assert.equal(seen.length,2,'the half-said answer was retried');assert.match(seen[1].messages[0].content,/stopped in the middle of a sentence/);}
{const {env,seen}=mk(['x']);await ask(env,'accounting firm');assert.match(seen[0].messages[0].content,/2 to 4 short sentences \(under 60 words\)/);}
// 11. "clause" came from our own prompt ("intake: one clause at most"), which the model repeated to a buyer.
{const {env,seen}=mk(['Start with one workflow.']);await ask(env,'Where do I start?');assert.doesNotMatch(seen[0].messages[0].content,/\bclause\b/i);}
// 12. The prompt never invites a guided-process promise, and carries the facts for the higher plans and the refund terms.
{const {env,seen}=mk(['Start with one workflow.']);await ask(env,'What does the refund say?');const sys=seen[0].messages[0].content;
 assert.match(sys,/Never promise guidance, support, calls or a walkthrough/);assert.match(sys,/Never call anyone an expert or say we ensure accuracy/);
 assert.match(sys,/asked about refunds: state these terms in one sentence, then give the link \/refund-policy/);
 assert.match(sys,/Only the Blueprint is self-service/);assert.match(sys,/We never build or code custom tools or software in the Transformation/);assert.match(sys,/it can include building custom tools; never promise a specific tool or a timeline/);assert.match(sys,/Asked to build a custom tool.*: Partnership/);assert.match(sys,/Transformation \(\$10,000, link \/solutions\)/);assert.match(sys,/Partnership \(from \$25,000, link \/solutions\)/);}
// 13. Room: the worst question (500 characters, every keyword) with all three offers declined still fits the input budget, with the retry line to spare; only the educational context gives way.
{const words='accounting firm legal healthcare retail policy clause retrieval contract extraction data quality refund security governance sales marketing support finance hr operations';
 // The first answer is refused, so the real retry call is measured too, not only a reserve held for it.
 const q=(words+' ').repeat(10).slice(0,500);const sent=[];const env={SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'true',SPRY_CONCIERGE_BILLING_MODE:'free_only',CONCIERGE_DB:fakeD1(),AI:{run:async(m,i)=>{if(i.response_format)return {response:null};sent.push(i.messages);return {response:sent.length===1?'Our Blueprint would help you next.':'Start with one workflow.',usage:{}};}}};
 const r=await onRequestPost({request:new Request('https://example.com/api/concierge',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.7'},body:JSON.stringify({consent:true,questions:[q],rejected:['blueprint','transformation','partnership']})}),env,waitUntil:()=>{}});
 assert.equal(r.status,200);assert.equal(sent.length,2);assert.match(sent[1][0].content,/Your previous answer was refused/);
 for(const [system,user] of sent){const size=new TextEncoder().encode(system.content+user.content).length+1;assert.ok(size<=MAX_INPUT_BYTES,'every call fits the input cap, the retry included: '+size);assert.equal(user.content,q,'the question is never cut');assert.match(system.content,/FACTS \(state only these/);}
 // The retry's own prompt and the question leave the 330 bytes the refusal line may need.
 const spare=new TextEncoder().encode(sent[1][0].content.split('\nYour previous answer was refused')[0]+q).length+1;assert.ok(spare<=MAX_INPUT_BYTES-ROOM_FOR_RETRY,'the retry line has its room: '+spare);}
// 14. Reviewer notes, 23 Dec 2026.
// (a) A sentence that ends in a price is a cut point ("$1,500."), but a plain number-dot still is not.
assert.equal(trimAnswer('The Blueprint is $1,500. It is a plan you set up yourself and then you can proceed with the'),'The Blueprint is $1,500.');
assert.equal(trimAnswer('It costs $10,000. Then more words that never end'),'It costs $10,000.');
assert.equal(trimAnswer('Costs 1. Then more words that never end'),'Costs 1. Then more words that never end');
// (b) "don't ... yourself" about a higher plan is the right answer, not a self-service claim; the wrong claim is still refused.
for(const a of ["You don't have to set up the Transformation yourself; we do it for you.","With the Partnership you don\u2019t run anything yourself."])assert.equal(answerProblem(a,[]),'',a);
for(const a of ['With the Transformation you set it up yourself.','The Partnership is something you do yourself.'])assert.notEqual(answerProblem(a,[]),'',a);
// (c) The retry line has 330 bytes of room: the worst question, answered badly once, still sends a second call that fits the input budget.
{const words='accounting firm legal healthcare retail policy clause retrieval contract extraction data quality refund security governance sales marketing support finance hr operations';
 const q=(words+' ').repeat(10).slice(0,500);const sizes=[],prompts=[];const bad='It is written by AI and reviewed by human experts, and that is entirely how every single Blueprint is made here.';
 const env={SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'true',SPRY_CONCIERGE_BILLING_MODE:'free_only',CONCIERGE_DB:fakeD1(),AI:{run:async(m,i)=>{if(i.response_format)return {response:null};prompts.push(i.messages[0].content);sizes.push(new TextEncoder().encode(i.messages.map(x=>x.content).join('')).length);return {response:sizes.length===1?bad:'Start with one workflow.',usage:{prompt_tokens:1,completion_tokens:1}};}}};
 const r=await onRequestPost({request:new Request('https://example.com/api/concierge',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.9'},body:JSON.stringify({consent:true,questions:[q],rejected:['blueprint','transformation','partnership']})}),env,waitUntil:()=>{}});
 assert.equal(r.status,200);assert.equal(sizes.length,2);assert.ok(sizes[0]<=MAX_INPUT_BYTES,'the first call fits: '+sizes[0]);assert.ok(sizes[1]<=MAX_INPUT_BYTES,'the retry fits: '+sizes[1]);
 // The room is the retry's: its prompt without the refusal line, plus the question, leaves the 330 bytes. The first call may use them for the reading request, which the retry does not send.
 const spare=new TextEncoder().encode(prompts[1].split('\nYour previous answer was refused')[0]+q).length;assert.ok(spare<=MAX_INPUT_BYTES-ROOM_FOR_RETRY,'the retry line has its room: '+spare);}
console.log('alex answer guard checks passed');
