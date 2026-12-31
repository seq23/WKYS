// Ready answers to the questions nearly every buyer asks (the site owner, Dec 30, 2026: "u can also have some cached answers").
// Each was written and checked by hand, so it is instant, free and never wrong in a new way. It is Alex's FIRST answer to a common question, never a
// stand-in for a failure: anything about the visitor's own business still goes to the model, and when the model is out for such a question the visitor is
// told so (the ruling of 22 Dec 2026: no fallback that hides a dead Alex). No visitor's words are ever stored to make these.
// `firstOnly`: later in a chat "how long does it take?" may be about a text-back or the Transformation, so there the model answers. A line that names the
// Transformation or the Partnership never gets one: these are about the Blueprint.
// A line gets one in two ways: it is one of the wordings below, letter for letter (no model call at all), or the reading of the line says it asks just that.
import {offerFacts} from '../assets/offer-facts.js';
import {usd,REFUND_DOLLARS,REFUND_FEE_DOLLARS,REFUND_CANCEL_HOURS,APPROVAL_LINE} from './alex-facts.mjs';
const {assessment,install,engagement}=offerFacts;
export const READY=Object.freeze({
 contents:{firstOnly:true,means:'what they get in the Blueprint',asks:['what do i get for $1,500','what do i get','what is in the blueprint','what is the blueprint','whats in the blueprint','what do i actually get'],
  say:'A written plan for your business with a one-page summary up front, up to 15 of your everyday tasks laid out step by step, and the emails and prompts already finished. You also get files you upload once, so your own ChatGPT, Claude or Gemini knows your business. You set it up yourself. See inside at /sample-blueprint.'},
 price:{firstOnly:true,means:'what it costs, naming no offer, size or need',asks:['how much is it','how much does it cost','what does it cost','how much','price','pricing','what are your prices','what does this cost'],
  say:`The Blueprint is ${assessment.display}, paid once: a plan you set up yourself. If you'd rather we set it up for you, that's the Transformation, ${install.display}, for projects we agree on first. Custom work across teams or companies is the Partnership, ${engagement.display}. You can buy the Blueprint at /blueprint, or compare all three at /solutions.`},
 start:{means:'how to buy or get started',asks:['how do i buy','how do i start','how do i get started','where do i buy it','how do i sign up','i want to buy it','how do i order'],
  say:"Go to /blueprint and buy it online, no call needed. Then you answer our questions in writing, about 45 minutes, and it saves as you go. We aim to have your Blueprint ready 72 hours after that; that's our target, not a guarantee."},
 refund:{firstOnly:true,means:'refunds or cancelling, naming no offer',asks:['what is your refund policy','can i get a refund','do you give refunds','is it refundable','refund policy','can i get my money back'],
  say:`You can cancel the Blueprint within ${REFUND_CANCEL_HOURS} hours of buying, before it's delivered, for a ${usd(REFUND_DOLLARS)} refund (${assessment.display} less a flat ${usd(REFUND_FEE_DOLLARS)} fee). After that there's generally no change-of-mind refund, but if something in it doesn't fit your business, we revise it free within one week of delivery. Terms: /refund-policy.`},
 results:{means:'results, reviews or past customers',asks:['what results have your customers gotten','what results have your other customers gotten','do you have testimonials','do you have any reviews','who else has used this'],
  say:"We haven't published any customer results, so I won't quote you one. What I can show you is what's inside: /sample-blueprint is a free preview with made-up examples."},
 made:{means:'who or what writes the Blueprint',asks:['is it written by ai','who writes it','who writes the blueprint','is the blueprint written by ai','who actually writes my blueprint'],
  say:`I can't share how a Blueprint is produced. ${APPROVAL_LINE} You can see what you receive at /sample-blueprint.`},
 privacy:{means:'whether what they share stays private',asks:['is my data private','is my company data kept private','is my information private','is this private','do you sell my data'],
  say:"We never sell your information. In this chat, please don't type anything confidential: Cloudflare's AI answers you here and says it keeps no inputs or outputs once I've replied. Your paid answers go, with your consent, to commercial AI providers that don't train on them but do keep copies for a limited time. It's all listed at /privacy."},
 sample:{means:'to see an example first',asks:['can i see a sample','can i see a sample blueprint','can i see a sample blueprint first','do you have a sample','can i see an example','show me an example'],
  say:"Yes, there's a free preview at /sample-blueprint. The examples are made up and some details are blurred, so it shows you what's in one and how it's laid out."},
 timing:{firstOnly:true,means:'how long the Blueprint takes',asks:['how long does it take','how long will it take','how fast is it','when would i get it','how soon can i have it'],
  say:"First you answer our questions in writing, about 45 minutes, and it saves as you go. We aim to have your Blueprint ready 72 hours after that; that's our target, not a guarantee. Then setting it up takes one to two working days of your own time. You can start at /blueprint."},
 call:{means:'whether a call is required (not asking for one)',asks:['do i have to get on a call','do i need a call','do i have to talk to someone','is there a sales call','do i have to talk to a salesperson'],
  say:"No call needed. You buy online at /blueprint, answer our questions in writing when it suits you, and download your Blueprint when it's ready. Ask me anything you'd want to know first."},
 chatgpt:{firstOnly:true,means:'why not just use ChatGPT or another AI',asks:['why not just use chatgpt','why cant i just use chatgpt','how is this different from chatgpt','how is this different from just asking chatgpt','why would i pay you when i can just ask chatgpt myself'],
  say:"For one question, ChatGPT is fine. The Blueprint is for when several things need fixing: it works from your own answers, says which to do first and what to skip, and gives you finished prompts to use in your own ChatGPT. What takes up more of your week than it should?"},
 human:{means:'whether you are a real person',asks:['are you a real person','are you human','are you a bot','are you an ai','is this a bot','am i talking to a real person'],
  say:"I'm an AI, not a person. I can tell you what we do and give you one idea for your business. What takes up more of your week than it should?"}
});
export const READY_KEYS=Object.freeze(Object.keys(READY));
// A longer line nearly always says something about the visitor, and then it deserves an answer about them.
export const READY_MAX_CHARS=90;
export const namesDearerOffer=line=>/\btransformation\b|\bpartnership\b|\$\s?(?:10|25)(?:,?000|k)\b/i.test(line);
const plain=t=>String(t).toLowerCase().replace(/['’‘]/g,'').replace(/[^a-z0-9$,]+/g,' ').replace(/,(?!\d)/g,' ').replace(/\s+/g,' ').trim();
const byWords=new Map(READY_KEYS.flatMap(k=>READY[k].asks.map(a=>[plain(a),k])));
export const readyByWords=line=>byWords.get(plain(line))||null;
// What the reading may answer `common` with, for its instructions.
export const readyMeanings=()=>READY_KEYS.map(k=>`${k} = ${READY[k].means}`).join('; ');
