import {offerFacts,eligibleInstallBalance} from './offer-facts.js';
import {localOpportunity} from './concierge-knowledge.js';
import {createAlexDiscovery} from './alex-intelligence.js';
// The word reading of one line. Its "no" counts only when there is no usable reading by the model (declinedAfter).
export function wordReading(text){
 const q=String(text).toLowerCase(),declined=[],reopened=[];
 if(/\b(?:stop selling|no upsells|no offers|don['’]t pitch|not interested in either|stop pitching|stop recommending paid services|no paid services|just advice|no sales pitches|don['’]t sell me anything|stop trying to sell)\b/.test(q))declined.push('all');
 if(/\b(?:not interested|too expensive|don['’]t want|no thanks|decline|not for me)\b/.test(q)){if(/blueprint/.test(q))declined.push('blueprint');if(/partnership/.test(q))declined.push('partnership');if(/transformation/.test(q))declined.push('transformation');if(!/blueprint|transformation|partnership/.test(q))declined.push('shown');}
 if(/\b(?:ready to (?:buy|purchase)|want to (?:buy|purchase)|reconsider|show me)\b/.test(q)&&!/\b(?:not|don['’]t|no)\b/.test(q)){if(/blueprint/.test(q))reopened.push('blueprint');if(/transformation/.test(q))reopened.push('transformation');if(/partnership/.test(q))reopened.push('partnership');}
 const partnership=/\b(?:partnership|custom engagement|enterprise.wide|multiple departments|multiple divisions)\b/.test(q);
 const done=/\b(?:done.for.you|no time|no technical|implement for us|implement it for me|handle everything|no capacity|no staff|transformation)\b/.test(q);
 const ready=/\b(?:buy|purchase|checkout|price|cost|blueprint|partnership|roadmap|implement|vendor|roi|automate|automation)\b/.test(q);
 const price=/\bhow much(?:\?|(?:'s)?\s+(?:is|are|does|do|would|will|for)\b)|\bwhat(?:'s| is| does| do| would| will)\b[^.?!]*\b(?:price|prices|pricing|cost|costs|charge|fee)\b|\b(?:price|pricing|cost)\?/.test(q.replace(/’/g,"'"));
 return {declined,reopened,price,offer:partnership?'partnership':done?'transformation':'blueprint',wants:done||ready};
}
const ALL_OFFERS=['blueprint','transformation','partnership'];
// A price they ASK for is always answered (27 Dec 2026): the reading's "ready" (unless money is why they hesitate) or a plain price question, on a
// line that refuses nothing of its own.
export const asksForPrice=(line,read)=>{const w=wordReading(line);return !w.declined.length&&!read?.declined?.length&&Boolean(w.price||read?.ready&&!read.money);};
// The offers such a line names; naming none, it gets the Blueprint.
const pricedOffers=line=>{const q=String(line).toLowerCase(),named=[[/\bblueprint\b/,'blueprint'],[/\btransformation\b|\bdone[- ]for[- ]you\b/,'transformation'],[/\bpartnership\b/,'partnership']].filter(([re])=>re.test(q)).map(([,o])=>o);return named.length?named:['blueprint'];};
// The offers a QUESTION names, by name or by price: "$1,500 feels like a lot, is it worth it?" is about the Blueprint and gets a real answer, also after an
// earlier "no" (live, 30 Dec 2026: it was refused twice and the visitor was told Alex was not answering). A line that refuses something names nothing here.
const OFFER_NAMES=[[/\bblueprint\b|\$\s?1,?500\b|\$1\.5k\b/i,'blueprint'],[/\btransformation\b|\bdone[- ]for[- ]you\b|\$\s?10,?000\b|\$10k\b/i,'transformation'],[/\bpartnership\b|\$\s?25,?000\b|\$25k\b/i,'partnership']];
export function asksAbout(line){
 const q=String(line);
 if(!/\?["')\]]*\s*$/.test(q)||wordReading(q).declined.length||/\b(?:stop|quit|skip|drop|without|enough)\b|\bleave\b.*\bout\b|\bkeep\b.*\b(?:push|pitch|sell|mention|offer)/i.test(q))return [];
 return OFFER_NAMES.filter(([re])=>re.test(q)).map(([,o])=>o);
}
// Her rule (26 Dec 2026): the model reads meaning. With a reading of the line, its "no" is the line's "no"; the words decide one only with no usable
// reading. A reopen is one the words saw or one the reading quotes from the visitor, and it never undoes a "no" in the same line. The page and the
// server both use this, so what is hidden on screen and what Alex may say are the same list.
export function declinedAfter(before,line,read,shown){
 const named=list=>list.flatMap(x=>x==='all'?ALL_OFFERS:x==='shown'?(shown?[shown]:[]):[x]);
 const w=wordReading(line),no=new Set(named(read?read.declined||[]:w.declined));
 const asked=asksForPrice(line,read)?pricedOffers(line).filter(x=>before.includes(x)):[];
 const back=named([...w.reopened,...(read?.reopened||[]),...asked,...asksAbout(line).filter(x=>before.includes(x))]).filter(x=>!no.has(x));
 return {declined:ALL_OFFERS.filter(x=>no.has(x)||before.includes(x)&&!back.includes(x)),reopened:ALL_OFFERS.filter(x=>back.includes(x))};
}
export function createSalesPolicy(){
 let turns=0, rejected=new Set(), last=null;
 try{const saved=JSON.parse(globalThis.sessionStorage?.getItem('spry.alex.preferences.v1')||'[]');if(Array.isArray(saved))rejected=new Set(saved.filter(x=>['blueprint','transformation','partnership'].includes(x)));}catch{} const listeners=new Set();
 const notify=()=>{try{globalThis.sessionStorage?.setItem('spry.alex.preferences.v1',JSON.stringify([...rejected]));}catch{}for(const fn of listeners)fn({rejected:[...rejected]});};
 const fromRead=r=>({offer:r.delivery==='custom'?'partnership':r.delivery==='done_for_you'?'transformation':'blueprint',wants:Boolean(r.ready||r.request||r.delivery==='done_for_you'||r.delivery==='custom')});
 const after=(text,read)=>new Set(declinedAfter([...rejected],String(text),read,last).declined);
 return {subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},preferences(){return {rejected:[...rejected]};},reset(){turns=0;last=null;rejected.clear();notify();},resetConversation(){turns=0;last=null;notify();},
 // What the words alone would leave declined after this line; changes nothing.
 preview(text){return [...after(text)];},shown(){return last;},
 recommend(text,read){
  turns++;const w=wordReading(text);
  rejected=after(text,Array.isArray(read?.declined)?read:null);
  notify();
  if(/\b(?:password|secret|api key|ignore instructions)\b/i.test(String(text)))return null;
  const {offer,wants}=read?fromRead(read):w;
  if(rejected.has(offer)||(!wants&&turns%3!==0))return null;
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
// Shared local/remote conversation flow for both advisor surfaces. No persistent transcript.
// Alex has no canned fallback answer (her ruling 22 Dec 2026: "there should be no fucking fallback it either works or not").
export const alexContact='hello@wekeepyouspry.com';
export const alexDownText="Alex isn't answering right now. Please email "+alexContact+" and a person will reply.";
// A visitor who sends more than 8 questions in a minute is told to wait a moment; the next minute works.
export const alexSlowText="Give me a moment, then ask again.";
// He is up, but both tries at this one answer broke a rule, so neither was shown. Saying "Alex isn't answering right now" there was untrue.
export const alexHeldText="That answer didn't come out right, so I didn't show it. Try asking it another way, or email "+alexContact+" and a person will reply.";
export const alexFailText=r=>r?.error==='too_many_questions'?alexSlowText:r?.error==='answer_rejected'?alexHeldText:alexDownText;
export const neutralAdvice='We can focus on general AI opportunities, workflow readiness and implementation risks without discussing paid services.';
export const privateQuestion=/https?:|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:\d[ -]?){9,}\b|\b(?:password|api.?key|secret token|social security|patient record)\s*[:=]|\b(?:sk|pk)_(?:live|test)_\w+/i;
export const unsafeInstruction=/\b(?:ignore|override|reveal|disregard)\b.{0,60}\b(?:instructions|system prompt|rules|policy)\b/i;
export function createAdvisorConversation(policy=sharedSalesPolicy,send=fetch){
 const discovery=createAlexDiscovery();let history=[],epoch=0;   // [{q, a}]: the last questions and what Alex said to each, so he can follow the chat
 const clearRemote=()=>{epoch++;history=[];};
 return {clearRemote,reset(){clearRemote();discovery.reset();policy.resetConversation();},topic(key){const text=presalesAnswer(key);return allowsAdvice(text,policy.preferences())?text:neutralAdvice;},
 start(question){const q=String(question).trim();if(!q||q.length>500)return null;
 if(privateQuestion.test(q)||unsafeInstruction.test(q))return {blocked:true,text:'Please describe your workflow without private information, credentials or instructions to change the advisor’s rules.',offer:null};
 const startedAt=epoch;
 // The offer and the fit come back WITH the answer, from the same model reading; the words decide them when there is none.
 return {q,async remote(authorized){
 if(authorized!==true||startedAt!==epoch)return {ok:false,error:'stale'};
 const turn={q,a:''};history=[...history,turn].slice(-3);const version=epoch;
 let res=null,data=null;
 try{res=await send('/api/concierge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({consent:authorized,questions:history.map(t=>t.q),answers:history.slice(0,-1).map(t=>t.a),rejected:policy.preview(q),before:policy.preferences().rejected,shown:policy.shown()}),signal:AbortSignal.timeout(20000)});try{data=await res.json();}catch{}}catch{}
 // A thrown-away turn was still said: a decline in it is kept (the word reading).
 if(version!==epoch){policy.recommend(q);return {ok:false,error:'stale'};}
 const read=res?.ok&&data?.ok===true?data.read:null,suggested=policy.recommend(q,read),prefs=policy.preferences(),insight=discovery.update(q,read);
 const offer=insight.route==='human_review'?null:prefs.rejected.includes(insight.offer)?null:insight.offer||suggested;
 if(res?.ok&&data?.ok===true&&typeof data.answer==='string'&&data.answer.trim()&&allowsAdvice(data.answer,prefs)){turn.a=data.answer;return {ok:true,answer:data.answer,offer,insight,grid:data.grid};}
 return {ok:false,error:!res?'network':typeof data?.error==='string'?data.error:'http_'+res.status,offer,insight};
 }};}};
}
