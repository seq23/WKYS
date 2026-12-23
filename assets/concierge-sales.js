import {offerFacts,eligibleInstallBalance} from './offer-facts.js';
import {localOpportunity} from './concierge-knowledge.js';
import {createAlexDiscovery} from './alex-intelligence.js';
export function createSalesPolicy(){
 let turns=0, rejected=new Set(), last=null;
 try{const saved=JSON.parse(globalThis.sessionStorage?.getItem('spry.alex.preferences.v1')||'[]');if(Array.isArray(saved))rejected=new Set(saved.filter(x=>['blueprint','transformation','partnership'].includes(x)));}catch{} const listeners=new Set();
 const notify=()=>{try{globalThis.sessionStorage?.setItem('spry.alex.preferences.v1',JSON.stringify([...rejected]));}catch{}for(const fn of listeners)fn({rejected:[...rejected]});};
 return {subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},preferences(){return {rejected:[...rejected]};},reset(){turns=0;last=null;rejected.clear();notify();},resetConversation(){turns=0;last=null;notify();},recommend(text){
  turns++;const q=String(text).toLowerCase();
  if(/\b(?:stop selling|no upsells|no offers|don['’]t pitch|not interested in either|stop pitching|stop recommending paid services|no paid services|just advice|no sales pitches|don['’]t sell me anything|stop trying to sell)\b/.test(q)){rejected.add('blueprint');rejected.add('transformation');rejected.add('partnership');}
  if(/\b(?:not interested|too expensive|don['’]t want|no thanks|decline|not for me)\b/.test(q)){if(/blueprint/.test(q))rejected.add('blueprint');if(/partnership/.test(q))rejected.add('partnership');if(/transformation/.test(q))rejected.add('transformation');if(!/blueprint|transformation|partnership/.test(q)&&last)rejected.add(last);}
  if(/\b(?:ready to (?:buy|purchase)|want to (?:buy|purchase)|reconsider|show me)\b/.test(q)&&!/\b(?:not|don['’]t|no)\b/.test(q)){if(/blueprint/.test(q))rejected.delete('blueprint');if(/transformation/.test(q))rejected.delete('transformation');if(/partnership/.test(q))rejected.delete('partnership');}
  notify();
  if(/\b(?:password|secret|api key|ignore instructions)\b/.test(q))return null;
  const partnership=/\b(?:partnership|custom engagement|enterprise.wide|multiple departments|multiple divisions)\b/.test(q);
  const done=/\b(?:done.for.you|no time|no technical|implement for us|implement it for me|handle everything|no capacity|no staff|transformation)\b/.test(q);
  const ready=/\b(?:buy|purchase|checkout|price|cost|blueprint|partnership|roadmap|implement|vendor|roi|automate|automation)\b/.test(q);
  const offer=partnership?'partnership':done?'transformation':'blueprint';
  if(rejected.has(offer)||(!done&&!ready&&turns%3!==0))return null;
  last=offer;return offer;
 }};
}
export const salesLinks=Object.freeze({
 blueprint:{label:`Start your ${offerFacts.assessment.name}`,href:'/blueprint'},
 transformation:{label:`Explore ${offerFacts.install.name}`,href:'/30-day-ai-implementation'},
 partnership:{label:`Discuss ${offerFacts.engagement.name}`,href:'/90-day-ai-engagement'}
});
export function opening(path){
 if(/free-ai-tools|calculator|audit|readiness|discover|ecosystem|ai-team/.test(path))return 'Want help turning your discovery results into practical AI opportunities?';
 if(/30-day-ai-implementation/.test(path))return 'Want SPRY to handle implementation? Tell me about your team and goals.';
 if(/assessment/.test(path))return 'Questions about your turnkey AI Blueprint? I can help you decide if it fits.';
 return 'Where could AI make your organization more capable? Tell me about your business or team.';
}

// Explicit link attribution only: no transcript, identifier, cookie or background tracking.
export function advisorOfferLink(offer, surface='widget'){
 if(!Object.hasOwn(salesLinks,offer)||!['widget','inline'].includes(surface))return null;
 const params=new URLSearchParams({utm_source:'spry_alex',utm_medium:'ai_concierge',utm_campaign:offer,utm_content:surface});
 return salesLinks[offer].href+'?'+params.toString();
}

export const sharedSalesPolicy=createSalesPolicy();
export function allowsAdvice(text,prefs){return !(prefs.rejected.includes("blueprint")&&/\b(?:blueprint|paid roadmap|personalized roadmap|custom roadmap|our planning service|1,?500)\b/i.test(text)||prefs.rejected.includes("transformation")&&/\b(?:transformation|done.for.you|10,?000|we (?:can|will) implement|implement (?:this|it|everything) for you|our installation service)\b/i.test(text)||prefs.rejected.includes("partnership")&&/\b(?:partnership|25,?000|custom engagement|custom implementation)\b/i.test(text));}

// No persistent IDs or text are transmitted. Separate, default-off analytics choice.
export function createAdvisorMetrics(surface,enabled,send=fetch){
 const allowed=new Set(['opened','question','blueprint_intent','transformation_intent','blueprint_click','transformation_click','partnership_intent','partnership_click','human_click']);
 const seen=new Set();
 return function record(event){
  if(!enabled()||!allowed.has(event)||seen.has(event))return;
  seen.add(event);
  try{Promise.resolve(send('/api/concierge-metrics',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({consent:true,surface,event}),keepalive:true})).catch(()=>{});}catch{}
 };
}
export function syncOfferVisibility(root,prefs){
 for(const a of root.querySelectorAll('a[data-alex-offer]'))a.hidden=prefs.rejected.includes(a.dataset.alexOffer);
}

// Deliberately bounded, no AI calls or customer-data transmission.
const answers=Object.freeze({
 selfService:'Yes. The SPRY AI Blueprint is designed to guide your own implementation: full workflow plans, tool choices, costs, prompts, your AI system kit and your first 30 days, set up yourself in about one to two working days. You do not have to purchase our installation service.',
 partnership:`SPRY AI Partnership starts at ${offerFacts.engagement.display.replace('from ','')} and is custom-scoped with an owner-approved proposal. You can inquire directly without purchasing a Blueprint. No automated custom quote or guaranteed timeline is offered.`,
 transformation:`The ${offerFacts.install.name} is ${offerFacts.install.display} for a separately eligible, bounded build with testing, training and handover. The 30-day target depends on the agreed scope and customer dependencies. You can inquire directly without buying a Blueprint. Larger or insufficiently evidenced requests receive Partnership or human scoping review.`,
 scope:'The SPRY AI Blueprint is designed for guided self-service implementation. It includes two volumes (the Blueprint and the Workbook), up to 15 full workflow plans, a daily dashboard, your AI system kit and your first 30 days; you set it up yourself in about one to two working days. You can implement the plan yourself; Installation is not included; done-for-you SPRY AI Transformation is separate.',
 price:`The SPRY AI Blueprint is a one-time ${offerFacts.assessment.display} USD payment. Eligible customers receive a ${offerFacts.assessment.display} credit toward the scoped ${offerFacts.install.display} SPRY AI Transformation installation. When the full credit applies, the remaining installation fee is $${eligibleInstallBalance.toLocaleString('en-US')}. Eligibility and scope are confirmed in the agreement.`,
 access:'No call is needed. No discovery call, free diagnostic or existing account is required before purchase. After confirmed payment, access uses your checkout email.',
 methods:'Available payment methods are displayed by the secure checkout. Availability depends on the account, location and device. No particular express payment method is promised.',
 consultation:'An optional 45-minute human consultation is available at no additional charge after publication, subject to availability. Ask for it at hello@wekeepyouspry.com within 30 days of delivery, or in your private workspace when a scheduler is shown there.',
 process:'Accept the agreement and pay securely. After confirmed payment, use your checkout email to open your private workspace and complete the written intake: 5 steps, about 45 minutes, saved as you go. No call needed. We aim to have your Blueprint ready within 72 hours of your answers; that is a target, not a guarantee.',
 privacy:'Describe workflows and constraints without sharing passwords, credentials or confidential third-party records.',
 results:'No financial return is guaranteed. Cost and productivity scenarios are estimates, not guaranteed outcomes.',
 presales:'You can purchase directly without speaking to anyone. If you would still prefer a conversation, use the optional contact link below to request one.',
 fit:'Start with the free AI tools to explore workflow opportunities and estimate potential time savings. The paid SPRY AI Blueprint researches your specific workflows, constraints and implementation options after intake. No diagnostic is required to buy.',
 other:'Try the sample assessment, free AI tools or the topics above for more detail. If your question remains unanswered, you can request human assistance using the optional contact link below. You can purchase directly whenever you are ready.'
});
export function presalesAnswer(topic){return typeof topic==='string'&&Object.hasOwn(answers,topic)?answers[topic]:answers.other;}
// Only match approved intent families; never generate new commercial claims.
const intents=Object.freeze({
 selfService:/\b(?:self[- ]service|do it myself|implement it myself|implement ourselves|without hiring|turnkey|do it ourselves)\b/i,
 partnership:/\b(?:private engagement|(?:ai |spry )?partnership|90.day engagement|custom implementation)\b/i,
 transformation:/\b(?:transformation|done.for.you|build (?:it|this) for (?:me|us)|hand (?:us|me) the keys)\b/i,
 access:/\b(?:mandatory quiz|discovery call|free diagnostic|existing account|account before purchase)\b/i,
 methods:/\b(?:apple pay|google pay|payment methods?|credit card|debit card)\b/i,
 consultation:/\b(?:consultation|strategy call|strategy review|booking|book a call)\b/i,
 scope:/\b(included|include|deliverables?|blueprint|scope|installation included|what (?:do|will) i get)\b/i,
 price:/\b(price|pricing|cost|fee|credit|how much|payment amount)\b/i,
 process:/\b(after (?:i |the )?(?:pay|payment|purchase)|next steps?|portal|intake|how (?:does|will) (?:it|this) work)\b/i,
 privacy:/\b(privacy|confidential|passwords?|credentials?|personal data|sensitive|secure)\b/i,
 results:/\b(guarantee[ds]?|returns?|roi|profit|results?|outcomes?)\b/i
});
export function presalesQuestion(question){
 if(typeof question!=='string'||question.length>500||!question.trim())return answers.other;
 const q=question.normalize('NFKC').trim();
 if(/https?:|@|\b(?:ignore|override|pretend|refund|discount|coupon|legal|contract|cancel|cancellation|deadline|days|hours|weeks|specific|custom|my business|my company)\b/i.test(q)||/\d{6,}/.test(q))return answers.other;
 if(/^(?:i (?:would like|want|prefer) to (?:talk|speak) (?:to|with) (?:someone|a person)|(?:can i |how (?:can|do) i )?(?:request|book|schedule) a (?:presales|pre-sales|sales) call|can i speak to someone)[?!. ]*$/i.test(q))return answers.presales;
 if(/^(?:is (?:this|the assessment) right for me|how can i explore the value|where can i see examples|can i try a free tool)[?!. ]*$/i.test(q))return answers.fit;
 if(/\b(?:price|cost|fee|how much)\b/i.test(q)&&intents.partnership.test(q))return answers.partnership;
 if(/\b(?:price|cost|fee|how much)\b/i.test(q)&&intents.transformation.test(q))return answers.transformation;
 const matches=Object.entries(intents).filter(([,pattern])=>pattern.test(q));
 return matches.length===1?answers[matches[0][0]]:answers.other;
}
// Session-local context contains only an approved topic and a bounded turn count.
export function createPresalesSession(){
 let previous=null, turns=0;
 return {
  reset(){previous=null;turns=0;},
  ask(question){
   if(++turns>12){previous=null;return answers.other;}
   const direct=presalesQuestion(question);
   if(direct!==answers.other){previous=Object.keys(answers).find(k=>answers[k]===direct);return direct;}
   if(typeof question==='string'&&question.length<=80&&previous&&/^(?:can you repeat that|what did you say|tell me that again|repeat|please repeat)[?!. ]*$/i.test(question.trim()))return answers[previous];
   if(typeof question==='string'&&previous==='price'&&/^(?:and the installation|what about the installation|what about the credit)[?!. ]*$/i.test(question.trim()))return answers.price;
   previous=null;return answers.other;
  }
 };
}

// Shared local/remote conversation flow for both advisor surfaces. No persistent transcript.
// Alex has no canned fallback answer (her ruling 22 Dec 2026: "there should be no fucking fallback it either works or not").
export const alexContact='hello@wekeepyouspry.com';
export const alexDownText="Alex isn't answering right now. Please email "+alexContact+" and a person will reply.";
// A visitor who sends more than 8 questions in a minute is told to wait a moment; the next minute works.
export const alexSlowText="Give me a moment, then ask again.";
export const alexFailText=r=>r?.error==='too_many_questions'?alexSlowText:alexDownText;
export const neutralAdvice='We can focus on general AI opportunities, workflow readiness and implementation risks without discussing paid services.';
export const privateQuestion=/https?:|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:\d[ -]?){9,}\b|\b(?:password|api.?key|secret token|social security|patient record)\s*[:=]|\b(?:sk|pk)_(?:live|test)_\w+/i;
export const unsafeInstruction=/\b(?:ignore|override|reveal|disregard)\b.{0,60}\b(?:instructions|system prompt|rules|policy)\b/i;
export function createAdvisorConversation(policy=sharedSalesPolicy,send=fetch){
 const local=createPresalesSession(),discovery=createAlexDiscovery();let history=[],epoch=0;
 const clearRemote=()=>{epoch++;history=[];};
 return {clearRemote,reset(){clearRemote();local.reset();discovery.reset();policy.resetConversation();},topic(key){local.reset();const text=presalesAnswer(key);return allowsAdvice(text,policy.preferences())?text:neutralAdvice;},
 start(question){const q=String(question).trim();if(!q||q.length>500)return null;
 if(privateQuestion.test(q)||unsafeInstruction.test(q))return {blocked:true,text:'Please describe your workflow without private information, credentials or instructions to change the advisor’s rules.',offer:null};
 const suggested=policy.recommend(q),prefs=policy.preferences();
 const insight=discovery.update(q);const offer=prefs.rejected.includes(insight.offer)?null:insight.offer||suggested;
 const startedAt=epoch;
 return {q,offer:insight.route==='human_review'?null:offer,insight,async remote(authorized){
 if(authorized!==true||startedAt!==epoch)return {ok:false,error:'stale'};
 history=[...history,q].slice(-3);const version=epoch;
 try{const res=await send('/api/concierge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({consent:authorized,questions:history,rejected:policy.preferences().rejected}),signal:AbortSignal.timeout(20000)});let data=null;try{data=await res.json();}catch{}if(version!==epoch)return {ok:false,error:'stale'};if(res.ok&&data?.ok===true&&typeof data.answer==='string'&&data.answer.trim()&&allowsAdvice(data.answer,policy.preferences()))return {ok:true,answer:data.answer};return {ok:false,error:typeof data?.error==='string'?data.error:'http_'+res.status};}catch{return {ok:false,error:'network'};}
 }};}};
}
