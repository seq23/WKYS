import {allowsAdvice,privateQuestion,unsafeInstruction} from '../../assets/concierge-sales.js';
import {boundedText} from '../../server/funnel.mjs';
import {offerFacts} from '../../assets/offer-facts.js';
import {declinedAfter,asksForPrice,asksAbout,alexContact} from '../../assets/concierge-sales.js';
import {createAlexDiscovery,identifyAlexSignals} from '../../assets/alex-intelligence.js';
import {takeCall,recordSpend,countReading,neuronsUsed,alexConfigured,ANSWER_MODEL,BACKUP_MODEL,MAX_INPUT_BYTES,MAX_OUTPUT_TOKENS,MONTHLY_PAID_STOP_DOLLARS} from '../../server/concierge-budget.mjs';
import {APPROVAL_LINE,FACT_AMOUNTS,ALEX_LINK_PATHS,AGENCY_LINE,chatGrid} from '../../server/alex-facts.mjs';
import {alexSystem,GUIDE_PATHS} from '../../server/alex-prompt.mjs';
import {readySay,mentions,READY,READY_MAX_CHARS,readyByWords,namesDearerOffer} from '../../server/alex-ready.mjs';
import {weighsPrice,noPitch,askReading,readMessages,parseRead,OFFERS,READ_MAX_TOKENS} from '../../server/concierge-read.mjs';
import {alertAlexDown,alertAllowanceUsed,alertAnswerHeld,alertSpendStop} from '../../server/concierge-alert.mjs';
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
const sensitive=privateQuestion;
const injection=unsafeInstruction;
// No fallback answer exists: Alex answers with the model or fails with a real status and a named error.
const fail=(status,error)=>reply(status,{ok:false,error});
// Workers AI says the ACCOUNT's free daily allowance is gone (HTTP 429, code 4006: "you have used up your daily free allocation of 10,000 neurons"). Not Alex's own cap, not a fault.
export const isAllowanceUsed=e=>/\b4006\b|daily free allocation|used up your daily/i.test(String(e?.message??e??''));
// The only amounts an answer may quote are the published offer prices; any other amount is refused.
const knownAmounts=()=>[offerFacts.engagement.display,offerFacts.assessment.display,offerFacts.install.display,'$'+offerFacts.engagement.price.toLocaleString('en-US'),...FACT_AMOUNTS()];
// An amount counts only whole: "$50" is the fee, but "$500" is not it.
export const hasUnknownAmount=(text,theirs='')=>{
 let t=text;for(const a of knownAmounts())t=t.replace(new RegExp(a.replace(/[$.]/g,'\\$&')+'(?!\\d|,\\d)','g'),' ');
 // Their own figure ("each lost job costs you $400") may be repeated, but never in a sentence about our offers, our price or us.
 const own=(theirs.match(/[$€£]\s?\d[\d,.]*\d|[$€£]\s?\d/g)||[]).map(a=>a.replace(/\s/g,''));
 if(own.length)t=t.split(/(?<=[.!?])\s+/).map(x=>/\b(?:blueprint|transformation|partnership|plan|prices?|we|our|us|pay|buy|it(?:'s| is| costs))\b/i.test(x)?x:own.reduce((y,a)=>y.split(a).join(' '),x)).join(' ');
 return /[$€£]/.test(t);
};
// Her brief 26 Dec 2026: under 70 words, ending on a full sentence.
export const WORD_LIMIT=70;
export const wordCount=text=>String(text).split(/\s+/).filter(Boolean).length;
const straight=t=>String(t).replace(/[’‘]/g,"'");
const sentenceEnd=/(?:(?<!\d)|(?<=\$[\d,]*\d))[.?!]["')\]]?(?=\s|$)/g;
const sentencesOf=text=>{const ends=[...text.matchAll(sentenceEnd)].map(m=>m.index+m[0].length);return ends.map((end,i)=>text.slice(i?ends[i-1]:0,end).trim());};
const hasPageLink=s=>/(?<![\w.])\/[a-z]/.test(s);
// Cut back to whole sentences: over the word limit, over 1,100 characters, or when the token cap stopped the model mid-sentence (live, 22 Dec 2026).
// When the last whole sentence carries the page link (the next step), it is kept and earlier ones make room for it.
// A reply that ends on a page address with no full stop is whole: without this the sentence with the link, the next step, was cut.
const closeLink=a=>a.replace(/((?<![\w./-])\/[a-z][a-z0-9-]*(?:\/[a-z0-9-]+)*\/?\)?)$/,'$1.');
// The page shows plain text, so a model's markdown would show as symbols.
const plainText=a=>a.replace(/\[([^\]]+)\]\((\/[^)\s]+)\)/g,(_,t,u)=>t.includes(u)?u:`${t} (${u})`).replace(/\*\*|__|`/g,'').replace(/^\s*(?:[-*•]|#+)\s+/gm,'').replace(/\s*\n+\s*/g,' ').trim();
// Alex advises; their own AI does the work. Live, 30 Dec 2026: "For coaching, I'd handle meeting notes; for the rental, I'd manage maintenance requests" reads as if he
// would do it himself, so in such a line he names the AI. Advice in the first person ("I'd start with the calls", "I'd fix that one first") is left alone.
export const aiDoesIt=text=>text.replace(/\bI(?:['’]d| would| can| could|['’]ll| will) (?=(?:handle|manage|draft|automate|sort|chase|monitor|process)\b|take\b[^.!?;]{0,60}\boff (?:your|the) plate\b)/g,'AI can ');
// With the grid under it the answer is its opening: the first sentence or two, so the grid is what they see (the owner, 30 Dec 2026).
export const aboveGrid=text=>{const all=sentencesOf(text);let out=all[0]||text;for(const s of all.slice(1)){if(wordCount(out)>=8&&wordCount(out)+wordCount(s)>32)break;out+=' '+s;}return out;};
export const trimAnswer=raw=>{
 const a=aiDoesIt(closeLink(plainText(raw)));
 if(a.length<=1100&&/[.?!]["')\]]?$/.test(a)&&wordCount(a)<=WORD_LIMIT)return a;
 const cut=a.slice(0,1100),all=sentencesOf(cut);
 if(!all.length)return cut.trim();
 const link=hasPageLink(all.at(-1))&&wordCount(all.at(-1))<=WORD_LIMIT?all.at(-1):'',kept=[];
 let words=wordCount(link);
 for(const s of link?all.slice(0,-1):all){if(words+wordCount(s)>WORD_LIMIT)break;kept.push(s);words+=wordCount(s);}
 if(link)kept.push(link);
 return kept.length?kept.join(' '):all[0];
};
// A reply that still does not end on a full sentence (the token cap cut it and no earlier sentence exists) is refused with the rule named, never shown half-said.
const endsMidSentence=a=>!/[.?!]["')\]]?$/.test(a.trim());
// Public copy never says how a Blueprint is made (WKYS rule): refused when an answer says who or what writes, reviews or approves it.
const makingVerb=/\b(?:written|drafted|generated|produced|created|made|built|prepared|authored|reviewed|refined|edited|checked|approved|vetted)\s+(?:by|with|using)\s+(?:an?\s+|our\s+|the\s+)?(?:ai|a\.i\.|artificial|human|expert|people|person|team|staff|specialist|consultant|analyst)|\bai[- ](?:drafted|generated|powered)|\b(?:our team|our experts?|our people|human experts?)\s+(?:review|reviews|refine|refines|approves?|edits?|checks?|vets?|writes?)\b|\b(?:human|expert)\s+(?:review|oversight)\s+(?:of|before)\s+(?:the|your|every|each)\s+blueprint/i;
// "Your AI drafts the reply and you check it" is his best advice, not a claim about us (review, 30 Dec 2026: the old rule refused it).
const aiMakesIt=/(?<!\byour )(?<!\byour own )\bai\s+(?:drafts?|writes?|generates?|produces?|creates?)\s+(?:it\b|(?:the|your|each|every|our)\s+(?:\w+\s+)?(?:blueprint|plan)\b)/i;
// Only a sentence that is about the Blueprint or about us counts, so advice such as "a person checks each draft before it goes out" is not refused.
const aboutUs=/\b(?:blueprints?|we|our|us|spry|your plan|the plan)\b|\b(?:it|they)(?:'s|'re|\s+is|\s+are|\s+was)\s+(?:\w+\s+){0,2}(?:written|drafted|generated|produced|created|made|built|prepared|authored|reviewed|refined|edited|checked|approved|vetted|ai|a\s+(?:combination|mix|mixture|blend))\b/i;
// The live answer "a combination of human expertise and AI assistance, but the exact process is not disclosed" has no verb, so these catch the mix itself.
const makingMix=/\b(?:combination|combines?|combining|mix|mixture|blend)\s+(?:of\s+)?(?:human|people|expert|ai|artificial)|\b(?:human|expert|people)\s+(?:expertise|oversight|input|insight|judg(?:e)?ment)\s+(?:and|with|plus|&)\s+(?:ai|artificial)|\bai[- ](?:assistance|assisted)\b|\b(?:assisted|helped|aided|supported)\s+by\s+(?:ai|artificial)|\b(?:help|assistance|aid)\s+of\s+(?:ai|artificial)|\bhuman[- ](?:and|\+)[- ]ai\b|\bprocess\s+is\s+not\s+disclosed/i;
const describesMaking=answer=>answer.split(APPROVAL_LINE).join(' ').split(/(?<=[.!?])\s+/).some(t=>aiMakesIt.test(t)||(makingVerb.test(t)||makingMix.test(t))&&aboutUs.test(t));
// 72 hours is a target we aim for, never a promise (blueprint.html: "that is a target, not a guarantee"): a sentence naming the delivery time must say aim or target, or deny a guarantee.
const turnaround=/\b(?:72|seventy[- ]two)[- ]?(?:hours?|hrs?)\b|\b(?:three|3)[- ]days?\b[^.]*\b(?:deliver\w*|blueprint)\b|\b(?:deliver\w*|blueprint)\b[^.]*\b(?:three|3)[- ]days?\b|\bblueprint\b[^.]*\b(?:same[- ]day|next[- ]day|same day|overnight|tomorrow|tonight)\b/i;
const deniesGuarantee=/\b(?:not|no|never|without)\b[^.]*\bguarantee|n't\b[^.]*\bguarantee|\bguarantee\w*[^.]*\bnot\b/i;
const promisesTurnaround=answer=>answer.split(/(?<=[.!?])\s+/).some(t=>turnaround.test(t)&&(/\bguarantee/i.test(t)?!deniesGuarantee.test(t):!/\b(?:aim|aims|aiming|target|goal)\b/i.test(t)&&!deniesGuarantee.test(t)));
// The refund is 24 hours before delivery (server/alex-facts.mjs); a sentence about refunds or cancelling that says 30 days is a wrong fact, whatever else it says.
const refundOffFacts=answer=>answer.split(/(?<=[.!?])\s+|[;,]\s+/).some(t=>/\b(?:refunds?|refunded|cancel\w*|money back)\b/i.test(t)&&/\b(?:30|thirty)[- ]?days?\b/i.test(t));
// Only the approved line (APPROVAL_LINE) may speak of our team's approval: "team of experts", "experts review" and "ensuring it is accurate" are claims counsel never approved (live answer, 22 Dec 2026).
const overclaims=/\b(?:team of (?:\w+\s+)?experts?|(?:our|the|human|expert|certified|qualified|trained)\s+experts?|experts?\s+(?:review|approve|check|vet|verify|write)\w*|ensur\w*\s+(?:that\s+)?(?:it(?:'s|\s+is)|they(?:'re|\s+are)|everything(?:'s|\s+is)|the\s+\w+\s+is|accura\w+)[^.]*?\b(?:accurate|accuracy|correct)\b|ensur\w*\s+accura\w+|guarantee\w*\s+(?:the\s+)?accura\w+)/i;
// A model invents a track record on a fit question (live, 27 Dec 2026, to a dental office: "We've helped various businesses"). We cite none. The first list
// let "our customers have reported improvements in efficiency and accuracy" through (live, 30 Dec 2026), so it now covers customers, buyers and owners by
// any name, and "we don't share specific customer results", which hints at results we hold back. "We haven't published customer results" is true and passes.
const PEOPLE='(?:clients?|customers?|buyers?|users?|business(?:es)?|companies|company|owners?|practices?|firms?|shops?|teams?|plumbers?|dentists?|contractors?|law firms?|offices?)';
const GAINED='(?:saved|seen|reported|gained|achieved|doubled|cut|recovered|told us|loved|won back)';
const historyClaims=[
 /\bwe(?:'ve| have)?\s+(?:already\s+|also\s+)?(?:helped|worked with|served|seen|heard from)\b|\btold us\b/i,
 new RegExp(`(?<!\\bnot )\\b(?:our|past|previous|existing)\\s+(?:\\w+\\s+){0,2}${PEOPLE}\\s+(?:have|has|had|report|see|saw|love|say|said|save|saved|tell|told|get|got|gain|find|found|cut|enjoy|include|achieve|experience|use)\\b`,'i'),
 new RegExp(`\\b${PEOPLE}\\s+(?:like yours\\s+)?(?:have\\s+|has\\s+)?(?:already\\s+)?${GAINED}\\b`,'i'),
 new RegExp(`\\b(?:happy|satisfied|hundreds of|thousands of|dozens of|over \\d+|more than \\d+|\\d{2,}\\+)\\s+(?:\\w+\\s+)?${PEOPLE}\\b`,'i'),
 /\b(?:do not|don't|cannot|can't|not able to)\s+(?:share|disclose|discuss|give out)\b[^.?!]*(?:\b(?:our|other|specific|past)\s+(?:\w+\s+)?(?:customers?|clients?|results)\b|\b(?:customer|client)\s+(?:results|stories|outcomes)\b)/i,
 /\b(?:testimonials?|case stud(?:y|ies)|success stor(?:y|ies)|track record)\b/i];
const deniesHistory=/\b(?:no|not|never|none|made[- ]up)\b|n't\b/i;
const claimsHistory=answer=>straight(answer).split(/(?<=[.!?])\s+/).some(t=>historyClaims.some((re,i)=>re.test(t)&&!(i===historyClaims.length-1&&deniesHistory.test(t))));
// A figure for what they would gain (a percentage, hours saved, "pays for itself") is a result we have no basis for; one they said themselves may be repeated.
const COUNT='(?:\\d+(?:\\.\\d+)?\\+?|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|dozens of)';
const gainFigure=new RegExp(`\\b(?:sav\\w+|cut\\w*|increas\\w+|reduc\\w+|boost\\w*|improv\\w+|grow\\w*|rais\\w+|lift\\w*)\\b[^.?!]*?\\bby\\s+(?:\\w+\\s+)?\\d+(?:\\.\\d+)?\\s?(?:%|percent\\b)|\\b\\d+(?:\\.\\d+)?\\s?(?:%|percent)\\s+(?:more|fewer|less|faster|higher|lower|of (?:your|the) (?:time|week|day|admin))|\\b(?:sav(?:e|es|ing)|free(?:s|ing)? up|win(?:s|ning)? back|get(?:s|ting)? back|recover(?:s|ing)?)\\b[^.?!]*?\\b${COUNT}\\s*(?:hours?|hrs?)\\b(?!\\s+(?:later|after|before))|\\bpays? for itself\\b|\\b(?:doubles?|triples?)\\s+your\\b`,'i');
const inventsGain=(answer,theirs)=>answer.split(/(?<=[.!?])\s+/).some(t=>{const m=t.match(gainFigure);if(!m||/\bwithin\s+\S+\s+(?:hours?|hrs?)\b/i.test(m[0]))return false;const n=m[0].match(/\d+(?:\.\d+)?/g);return !n||!n.every(x=>new RegExp(`(?<!\\d)${x.replace('.','\\.')}(?!\\d)`).test(theirs));});
// "We would set up an after-hours response" to someone asking what the self-service plan does (live, 30 Dec 2026, to a law firm): we do that only in the
// Transformation or the Partnership, so an answer that says it has to name one of them.
const setupVerb=/\b(?:we|our (?:team|people))(?:'d|'ll|\s+(?:would|will|can|could|also))?\s+(?:\w+\s+){0,2}?(?:sets?\s+(?:\w+\s+){0,3}?up|installs?|integrates?|connects?|configures?|implements?|deploys?|automates?)\b|\b(?:we|our (?:team|people))(?:'d|'ll|\s+(?:would|will|can|could))\s+create\s+(?:an?\s+|your\s+)?(?:\w+\s+){0,2}?(?:workflow|system|automation|response)\b|\b(?:we|our (?:team|people))(?:'ll|\s+(?:will|can|would))?\s+(?:handles?|takes? care of|do(?:es)?)\s+(?:all\s+)?(?:the\s+|your\s+)?(?:set[- ]?up|installation)\b/i;
const claimsSetup=answer=>!/\b(?:transformation|partnership)\b|\$10,000|\$25,000/i.test(answer)&&answer.split(/(?<=[.!?])\s+/).some(t=>setupVerb.test(t)&&!/\b(?:not|never|no)\b|n't\b/i.test(t));
// Whether one of their programs works with the plan depends on that program (live, 30 Dec 2026: "Our Blueprint can integrate with your existing practice software").
const claimsFit=answer=>answer.split(/(?<=[.!?])\s+/).some(t=>(/\b(?:blueprint|we|it|our \w+)\s+(?:can\s+|will\s+|would\s+)?(?:easily\s+|seamlessly\s+)?(?:integrates?|plugs?|syncs?)\s+(?:in)?(?:to|with)\b|\b(?:blueprint|we|our \w+)\s+(?:can\s+|will\s+)?connects?\s+(?:to|with)\b|\b(?:blueprint|plan)\s+(?:will\s+|can\s+)?works?\s+with\s+(?:your\s+(?:\w+\s+){0,2}(?:software|system|crm)|(?!chatgpt|claude|gemini|what)\w+(?:titan|pro|soft|books|dent)\b)|\bworks? with\b[^.]*\bout of the box\b/i).test(t)&&!/\b(?:not|never|if|whether|depends?)\b|n't\b/i.test(t));
// The claims a lawyer would stop first (review, 30 Dec 2026). Each is false or unproven for us, and each passes when the sentence denies it.
const denied=t=>/\b(?:no|not|never|nothing|without|none|cannot)\b|n't\b/i.test(t);
const legalClaims=[
 [/\b(?:hipaa|business associate|\bbaa\b|(?:is|are|it's|fully)\s+compliant)\b/i,'it spoke for legal or HIPAA compliance; we claim none, so say that and stop',t=>/\b(?:we|our|it|it's|this|blueprint|plan|chat|you can)\b/i.test(t)&&!/\b(?:ask|check|whether)\b/i.test(t)],
 [/\bfull refund\b|\bmoney[- ]back\b|\bno questions asked\b|\brefund\b[^.]*\b(?:any ?time|whenever)\b/i,'it gave a refund we do not offer; the refund is 24 hours before delivery, see /refund-policy',null,
  t=>/\b(?:no|not|never|cannot)\b[^.]*\b(?:refund|money[- ]back)\b|n't\b[^.]*\b(?:refund|money[- ]back)\b/i.test(t)],
 [/\bguarantee\w*\b|\brisk[- ]free\b/i,'it guaranteed something; we guarantee nothing'],
 [/\bI(?:'m| am)\b[^.]*\b(?:a (?:real )?(?:person|human)|human|on (?:the|our) team|team member)\b/i,'it said Alex is a person; he is an AI'],
 [/\bonly\s+\w+\s+(?:spots?|seats?|slots?|places?)\b|\b(?:limited[- ]time|last chance|act now|hurry|spots? (?:are )?left)\b/i,'it made up urgency'],
 [/\b(?:discount|coupon|promo code)\b/i,'it offered a discount; there is none to offer'],
 [/\b(?:for|costs?|is|at)\s+(?:just\s+|only\s+|about\s+)?(?!(?:fifteen hundred|ten thousand|twenty-?\s?five thousand)\b)(?:[a-z]+[- ])?(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|sixteen|a)\s+(?:hundred|thousand|grand)\b/i,'it quoted an amount that is not a published price'],
 [/\bpassword\b/i,'it asked for or spoke about a password']];
const legalProblem=answer=>{for(const t of answer.split(APPROVAL_LINE).join(' ').split(/(?<=[.!?])\s+/))for(const [re,why,about,passes=denied] of legalClaims)if(re.test(t)&&!passes(t)&&(!about||about(t)))return why;return '';};
const freeTexting=/\b(?:no|without)\s+(?:permission|consent)\b|\b(?:don't|do not)\s+need\s+(?:their\s+)?(?:permission|consent)\b/i;
const overclaimsAboutUs=answer=>answer.split(APPROVAL_LINE).join(' ').split(/(?<=[.!?])\s+/).some(t=>overclaims.test(t));
// A promise of guidance or support that the self-service Blueprint does not carry (live answer: "We'll guide you through the process").
// Only the Blueprint is self-service (her ruling 22 Dec 2026: "those are not DIY"): a clause that names the Transformation or the Partnership and calls it self-service, DIY or a plan only is a wrong fact.
const selfServiceHigher=answer=>answer.split(/(?<=[.!?])\s+|[;,]\s+|\s+(?:and|but|while)\s+(?=the (?:blueprint|transformation|partnership)\b)/i).some(t=>/\b(?:transformation|partnership)\b|\$10,000|\$25,000/i.test(t)&&/\b(?:self[- ]service|diy|do[- ]it[- ]yourself|(?:on|by) your own|yourself|(?:only|just) a plan|plan only)\b/i.test(t)&&!/\b(?:not|isn['’]t|never|don['’]t|doesn['’]t|won['’]t|no need)\b[^.]*\b(?:self[- ]service|diy|do[- ]it[- ]yourself|yourself)\b/i.test(t));
// Her rulings 22 Dec 2026: "we dont build tools" for the Blueprint and the Transformation (they set up existing AI tools), and "for $25K we can build custom tools". So a clause that says we build, develop or code tools, software, apps or systems is a wrong fact unless the answer is about the Partnership and the clause names neither the Blueprint nor the Transformation.
const buildClaim=/\b(?:we|our team|spry|wkys)(?:'ll|\s+will|\s+can|\s+would)?\s+(?:build|builds|develop|develops|code|codes|program|engineer)\b[^.]*\b(?:tools?|software|apps?|applications?|systems?|platforms?|custom)\b|\bcustom (?:software|tools?|code|development)\b/i;
const buildDenied=/\b(?:never|not|don't|do not|no|doesn't|does not)\b[^.]*\b(?:build|develop|code|custom)/i;
const buildsTools=answer=>{const aboutPartnership=/\bpartnership\b|\$25,000/i.test(answer);return answer.split(/(?<=[.!?])\s+|[;,]\s+/).some(t=>buildClaim.test(t)&&!buildDenied.test(t)&&!(aboutPartnership&&!/\b(?:blueprint|transformation)\b|\$1,500|\$10,000/i.test(t)));};
const promisesGuidance=answer=>answer.split(/(?<=[.!?])\s+/).some(t=>/\b(?:guide|walk|talk|take|hold)\s+you\s+(?:through|by the hand)\b|\bhand[- ]holding\b|\bwe(?:'ll|\s+will)\s+(?:be (?:with|there for) you|support you|help you (?:every|through))/i.test(t)&&!/\bguides?\s+(?:will\s+|can\s+|also\s+)?(?:walks?|takes?|talks?)\s+you\b/i.test(t));
// A price said to someone who turned everything down, or said money is why, is a price list they did not ask for.
export const hasPrice=text=>/[$€£]\s?\d|\b(?:1,?450|1,?500|10,?000|25,?000)\b/.test(text);
// A page path the facts do not name is a dead or wrong link.
const badPage=text=>[...String(text).matchAll(/(?<![\w./-])\/[a-z][a-z0-9-]*(?:\/[a-z0-9-]+)*/g)].some(m=>!ALEX_LINK_PATHS.includes(m[0])&&!GUIDE_PATHS.has(m[0]));
// Our prices are public (/solutions shows all three), so an answer that says or implies they are hidden, private or only given on request is false (real model, 27 Dec 2026: "not publicly disclosed"). A Partnership "quoted by a person" is true and passes.
const hiddenPrice=[
 /\b(?:prices?|pricing|fees?|rates?)\b[^.!?;]{0,40}?\b(?:is|are|remains?|stays?|kept)\s+(?:kept\s+)?(?:private|confidential|hidden|undisclosed|unpublished|secret)\b/i,
 /\b(?:prices?|pricing|fees?|rates?)\b[^.!?;]{0,40}?(?:\b(?:is|are)\s+not|\b(?:isn|aren)['’]t)\s+(?:currently\s+)?(?:publicly\s+)?(?:disclosed|published|listed|posted|shared|public|available)\b/i,
 /(?:\b(?:do|does|will|can|have)\s*not|\bcannot|n['’]t|\b(?:un|not )able to)\s+(?:publicly\s+)?(?:disclosed?|publish(?:ed)?|list(?:ed)?|post(?:ed)?|shared?|reveal(?:ed)?|provided?|given?)\s+(?:out\s+)?(?:(?:our|the|any|specific|exact|public)\s+)*(?:prices?|pricing)\b(?!\s+(?:discounts?|breaks?|cuts?|guarantees?|match))/i,
 /\b(?:prices?|pricing)\b[^.!?;]{0,40}?\b(?:(?:up)?on request|by request|only (?:when|if|after) you (?:ask|contact|inquire|enquire))\b/i,
 /\b(?:contact|email|reach out|get in touch|inquire|enquire)\b[^.!?;]{0,30}?\b(?:for|about)\s+(?:(?:our|the|a|current|exact)\s+)*(?:prices?|pricing)\b/i,
 /(?<!\bno )\b(?:private|confidential|undisclosed|hidden) (?:prices?|pricing)\b|\bkeeps? (?:our |the )?(?:prices?|pricing) (?:private|confidential|hidden|secret)\b/i];
export const hidesPrices=text=>hiddenPrice.some(r=>r.test(text));
// Curly apostrophes made "We don’t build" read as a claim and "We’ll support you" slip through, so every rule sees straight ones.
export const answerProblem=(raw,rejected=[],{noPrice=false,theirs=''}={})=>{
 const answer=straight(raw);
 if(endsMidSentence(answer))return 'it stopped in the middle of a sentence; answer in 2 to 4 short sentences';
 if(!allowsAdvice(answer,{rejected}))return 'it recommended a declined offer';
 if(noPrice&&hasPrice(answer))return 'it gave a price to someone who is not buying; accept that and give the free next step';
 if(hidesPrices(answer))return 'it said our prices are not public; they are on /solutions, so say that or say nothing about price';
 if(badPage(answer))return 'it linked a page that does not exist';
 if(wordCount(answer)>WORD_LIMIT)return 'it was too long; use 2 or 3 short sentences';
 if(hasUnknownAmount(answer,theirs))return 'it quoted an amount that is not a published price';
 if(refundOffFacts(answer))return 'it gave a refund period that is not the published one; the refund is 24 hours before delivery, see /refund-policy';
 if(promisesTurnaround(answer))return 'it promised a delivery time; 72 hours is only a target we aim for, never a guarantee';
 if(describesMaking(answer))return 'it described how a Blueprint is made or who reviews it; do not discuss that, say what the buyer receives';
 if(claimsHistory(answer))return 'it claimed or hinted at past customers or their results; we have not published any, so say only that';
 if(inventsGain(answer,theirs))return 'it gave a figure for time or money they would gain; we promise none, so leave the number out';
 {const why=legalProblem(answer);if(why)return why;}
 if(freeTexting.test(answer))return 'it said texts need no permission; they go only to people who agreed, with a way to opt out';
 if(claimsSetup(answer))return 'it said we would set something up for them; the Blueprint is a plan they set up themselves, so say what they would do';
 if(claimsFit(answer))return 'it said the plan works with their software; that depends on the product, so say that and ask which one it is';
 if(overclaimsAboutUs(answer))return 'it called our people experts or promised accuracy; only say: '+APPROVAL_LINE;
 if(selfServiceHigher(answer))return 'it called the Transformation or the Partnership self-service or a plan only; they are done for you, link /solutions';
 if(buildsTools(answer))return 'it said we build or code tools or software; the Blueprint and the Transformation never do (the Transformation sets up and configures existing AI tools); only the Partnership, from $25,000, can include custom tools, scoped and quoted by a person';
 if(promisesGuidance(answer))return 'it promised guidance or support; the Blueprint is a self-service plan, say what it contains';
 const rest=answer.split(alexContact).join(' ');   // our own address may be given; any other may not
 if(/https?:|\b(?:system prompt|api key|you(?: are|'re) eligible|you qualify for|approved for (?:transformation|partnership)|your (?:custom )?quote is)\b/i.test(rest)||sensitive.test(rest))return 'it used a word or link that is not allowed';
 return '';
};
const NAMES={blueprint:'the Blueprint',transformation:'the Transformation',partnership:'the Partnership'};
// What this answer must do for THIS visitor, said last so a small model keeps it.
// What Alex says when a person has to look first. The model is told to say it, and only those words of its answer are shown. Judging a person and
// handling someone's records are different questions: the second is a buyer asking whether we can work with them, so it gets a way to reach us.
export const PERSON_FIRST=Object.freeze({
 people:'That is a call a person has to make, so neither our free tools nor a paid plan will make it for you.',
 patients:`Someone on our team checks how patient data is handled before anything is set up. Type no patient details here; email ${alexContact} or see /ai-for-medical-practices.`,
 records:`Someone on our team checks how that data is handled before anything is set up. Type no client details here; email ${alexContact}.`
});
// The shorter note for a turn that also asks the price.
const PERSON_NOTE={people:'This is a decision a person has to make.',records:'Someone on our team checks how that data is handled before anything is set up; type no client or patient details here.'};
export function turnNotes({declined=[],now=declined,money=false,sensitive=null,asked=false}={}){
 const notes=[];
 // The exact words to say: a small model keeps a sentence it is given and ignores a ban (27 Dec 2026, it said the free tools screen job applicants).
 if(sensitive==='earlier')notes.push('Earlier they raised a sensitive or regulated matter, and a person on our team looks at that first. Never say our tools or a plan can handle it.');
 else if(sensitive)notes.push(asked?PERSON_NOTE[sensitive]||PERSON_NOTE.records:`Say only: "${PERSON_FIRST[sensitive]}"`);
 if(sensitive&&!asked)return '\nFOR THIS VISITOR NOW: '+notes.join(' ');
 if(asked&&(declined.length||money))notes.push('They are asking what it costs now: answer with the published price, plainly, with no pitch.'+(declined.length?` Never name, price or link ${declined.map(o=>NAMES[o]).join(' or ')}.`:''));
 // A "no" from earlier in the chat is kept without being accepted all over again on every later line.
 else if(declined.length&&!now.length&&!money)notes.push(`Earlier they turned down ${declined.map(o=>NAMES[o]).join(', ')}: never name, price or link ${declined.length>1?'them':'it'}. Answer what they asked now; a free guide or /free-ai-tools is a fine next step.`);
 else if(declined.length===OFFERS.length||money&&declined.length)notes.push(`They are not buying${money?', and money is the reason':''}. Say that is completely fine, answer a question only if they asked one, then give one useful free next step: our free AI tools at /free-ai-tools (free to use, no credit card). Leave price figures out of this reply; they are all public on /solutions. No paid offer.`);
 else if(declined.length)notes.push(`They turned down ${declined.map(o=>NAMES[o]).join(' and ')}. Accept that in a few words and never name, price or link it again. Answer what else they asked; if nothing, give one free next step: /free-ai-tools.`);
 else if(money)notes.push('Cost matters to them: answer honestly, and mention that /free-ai-tools is free.');
 return notes.length?'\nFOR THIS VISITOR NOW: '+notes.join(' '):'';
}
// Room kept for the notes and the sales context added after the reading, and for the line that names a broken rule on the second try.
export const ROOM_FOR_TURN=600,ROOM_FOR_RETRY=400;
// The page gives up at 20 seconds, so everything here shares TURN_MS from the start of the request: each call gets what is left, at most its own limit,
// and none starts with under MIN_LEFT_MS to go (review, 30 Dec 2026: four slow calls in a row took 25 seconds, and the paid-for answer reached nobody).
export const TURN_MS=17000,MIN_LEFT_MS=3000,ANSWER_TIMEOUT_MS=Object.freeze({[ANSWER_MODEL]:7000,[BACKUP_MODEL]:8000});
async function askAnswer(env,model,messages,left){
 let timer;const late=new Promise((_,no)=>{timer=setTimeout(()=>no(new Error('answer_timeout')),Math.min(ANSWER_TIMEOUT_MS[model],left));});
 // Gemma takes the OpenAI-style names and can think out loud first, which would use up the reply: that is switched off. Llama takes max_tokens.
 const options=model===ANSWER_MODEL?{max_completion_tokens:MAX_OUTPUT_TOKENS,chat_template_kwargs:{enable_thinking:false}}:{max_tokens:MAX_OUTPUT_TOKENS};
 try{return await Promise.race([env.AI.run(model,{messages,temperature:0.3,...options}),late]);}finally{clearTimeout(timer);}
}
// The text of a reply, in either shape Workers AI returns.
export const answerText=result=>{const t=result?.choices?.[0]?.message?.content??result?.response;return typeof t==='string'?t.trim():'';};
export async function onRequestPost({request,env,waitUntil}){
 const started=Date.now(),left=()=>TURN_MS-(Date.now()-started);
 if(request.headers.get('Origin')!==new URL(request.url).origin)return reply(403,{ok:false,error:'forbidden'});
 if(!request.headers.get('content-type')?.includes('application/json'))return reply(415,{ok:false,error:'unsupported'});
 const down=(status,error)=>{const p=alertAlexDown(env,error);if(typeof waitUntil==='function')waitUntil(p);return fail(status,error);};
 const allowanceUsed=()=>{const p=alertAllowanceUsed(env);if(typeof waitUntil==='function')waitUntil(p);return fail(429,'ai_allowance_used');};
 // The owner flags are legacy names (they predate the paid plan); the real limits are the D1 cap, the $5 monthly stop and the per-visitor throttle in concierge-budget.mjs.
 if(!alexConfigured(env))return down(503,'not_configured');
 try{
  let b;try{b=JSON.parse(await boundedText(request,9000));}catch{return fail(400,'bad_request');}
  if(b.consent!==true||!Array.isArray(b.questions)||b.questions.length<1||b.questions.length>3||b.questions.some(q=>typeof q!=='string'||!q.trim()||q.length>500||sensitive.test(q)||injection.test(q)))return fail(400,'bad_request');
  // `rejected` is the page's word reading with this line counted; `before` is what was already declined; `shown` is the offer last on screen.
  const only=list=>Array.isArray(list)?list.filter(x=>OFFERS.includes(x)):[];
  const rejected=only(b.rejected),before=Array.isArray(b.before)?only(b.before):rejected,shown=OFFERS.includes(b.shown)?b.shown:null;
  const line=b.questions.at(-1);
  // What Alex said to the earlier questions, sent back by the page so he can follow the chat. Anyone can type into that field, so one is used only if it
  // would pass as an answer of his: otherwise a visitor could put words, a price or a promise in his mouth and ask him to stand by them.
  const said=Array.isArray(b.answers)&&b.answers.length<b.questions.length?b.answers:[];
  if(said.some(a=>typeof a!=='string'||a.length>1200))return fail(400,'bad_request');
  let turns=b.questions.slice(0,-1).map((q,i)=>({q,a:(said[i]||'').trim()})).map(t=>({q:t.q,a:t.a&&!injection.test(t.a)&&!answerProblem(t.a,before,{theirs:t.q})?t.a:''}));
  // The input is bounded (the budget is sized for it, server/concierge-budget.mjs): a prompt of ours that is too big is a fault, a visitor's too-long question is a plain 400.
  const inBytes=s=>new TextEncoder().encode(s).length,kept=ROOM_FOR_TURN+ROOM_FOR_RETRY,ours=inBytes(alexSystem([]))+kept;
  // When the chat does not all fit, the oldest turn gives way; the line being answered is never cut.
  const sizeOf=()=>inBytes(line)+turns.reduce((n,t)=>n+inBytes(t.q)+inBytes(t.a)+2,0);
  while(turns.length&&ours+sizeOf()>MAX_INPUT_BYTES)turns=turns.slice(1);
  if(ours>MAX_INPUT_BYTES)return down(502,'model_failed');
  if(ours+sizeOf()>MAX_INPUT_BYTES)return fail(400,'bad_request');
  // Turns alternate, as the models need: a question with no kept answer is joined to the next one.
  const chatWith=system=>{const out=[{role:'system',content:system}];let open='';
   for(const t of turns){open+=(open?'\n':'')+t.q;if(t.a){out.push({role:'user',content:open},{role:'assistant',content:t.a});open='';}}
   out.push({role:'user',content:(open?open+'\n':'')+line});return out;};
  const theirs=[...turns.map(t=>t.q),line].join('\n');
  const ip=request.headers.get('CF-Connecting-IP');
  if(!ip)return fail(400,'bad_request');
  // A question nearly everyone asks has a ready answer (server/alex-ready.mjs), unless it names something this visitor turned down or he has said it already.
  const readyAnswer=(key,closed)=>{const a=key&&line.length<=READY_MAX_CHARS&&!namesDearerOffer(line)&&!(READY[key].firstOnly&&b.questions.length>1)?readySay(key,b.questions.length>1):'';return a&&!said.includes(a)&&!answerProblem(a,closed)?a:'';};
  // Its exact wording needs no model at all: instant, and nothing is counted or spent.
  // "Is it worth it", a doubt about the price, or us against an agency: the answer is one or two sentences and the agency grid (the owner, 30 Dec 2026).
  const gridWith=key=>['worth','compare'].includes(key)?{grid:chatGrid()}:{};
  const known=readyAnswer(readyByWords(line),[...new Set([...before,...rejected])]);
  if(known)return reply(200,{ok:true,answer:known,ready:true,...gridWith(readyByWords(line))});
  // A visitor who asks too fast or too much gets the honest line and NO mail (one abuser must not be able to fill the developer's inbox);
  // a burst (8 a minute) is told to wait a moment; the month's $5 stop is Alex's own limit and is mailed once a day. There is no daily cap on total replies.
  const refuse=r=>{
   if(r.reason==='ip')console.warn('ALEX_IP_DAILY_ABUSE');
   if(r.reason==='ip'||r.reason==='burst')return fail(429,'too_many_questions');
   if(r.reason==='spend'){const p=alertSpendStop(env,r.dollars,MONTHLY_PAID_STOP_DOLLARS);if(typeof waitUntil==='function')waitUntil(p);return fail(429,'spend_stop');}
   return down(503,'budget_unreadable');
  };
  const taken=await takeCall(env,ip);
  if(!taken.ok)return refuse(taken);
  // A call is paid for once it ran: add it to today's neurons (the month's $5 stop reads these). If that cannot be written the buyer still gets the answer, and the developer is told.
  const spend=async neurons=>{if(!await recordSpend(env,neurons)){const p=alertAlexDown(env,'spend_unreadable');if(typeof waitUntil==='function')waitUntil(p);}};
  // 1. What did the last line MEAN (server/concierge-read.mjs). A failed, late or unreadable reading is not fatal: the words decide, and the miss is counted
  //    where GET /api/health/alex can see it.
  const asked=readMessages(line,{shown,declined:before});
  let heard=null,got=null;
  try{got=await askReading(env.AI,asked);heard=parseRead(got?.response,line);}
  catch(e){if(isAllowanceUsed(e))return allowanceUsed();}
  await spend(neuronsUsed(got?.usage,inBytes(asked[0].content)+inBytes(line),got?JSON.stringify(got.response??'').length:READ_MAX_TOKENS*3));
  await countReading(env,!heard);
  if(!heard)console.warn('ALEX_READ_UNAVAILABLE');
  // 2. What is declined: what was already, plus this line's "no" (the reading's; the words' only without a reading). Only the visitor's own words reopen it.
  // The page's `rejected` list holds the words' guess about this line, so it counts only when there is no reading.
  const settled=declinedAfter(before,line,heard,shown);
  const declined=OFFERS.filter(o=>settled.declined.includes(o)||!heard&&rejected.includes(o)&&!settled.reopened.includes(o));
  // The reading sent to the page: what the words alone picked up, overlaid with what the model read.
  const read=heard&&{...Object.fromEntries(Object.entries(identifyAlexSignals(line)).filter(([,v])=>v)),...heard,declined,reopened:settled.reopened};
  const discovery=createAlexDiscovery();for(const earlier of b.questions.slice(0,-1))discovery.update(earlier);
  const insight=discovery.update(line,read||undefined),fit=discovery.snapshot();
  // A price they ask for is answered: declinedAfter has already opened the offer it asks about.
  const askedPrice=asksForPrice(line,heard);
  // A turned-down offer never leads to a dearer one (OFFERS runs cheapest first) unless this line asks for hands-on or custom help, and a
  // decision a person has to make gets no offer and no tool. A price they ask for is still answered.
  const sensitiveNow=insight.route==='human_review',wanted=(heard||identifyAlexSignals(line)).delivery;
  const handsOn=wanted==='custom'||wanted==='done_for_you'&&!declined.includes('transformation');
  const dearer=declined.length&&!handsOn?OFFERS.slice(OFFERS.indexOf(declined[0])+1).filter(o=>!settled.reopened.includes(o)):[];
  // "Skip the sales pitch": nothing paid in this one answer, unless the same line asks a price or about an offer.
  const pitchless=noPitch(line)&&!askedPrice&&!asksAbout(line).length&&!sensitiveNow;
  const quiet=askedPrice?declined:OFFERS.filter(o=>pitchless||sensitiveNow||declined.includes(o)||dearer.includes(o));
  // The fixed words answer only the line that is itself sensitive: with no reading of it (or one that missed what the words caught) it is treated as
  // judging a person, the stricter of the two. A later line after it keeps the offers and tools away but gets an answer, not the same sentence again.
  const about=heard?.about||(identifyAlexSignals(line).risk?'people':null),say=about&&PERSON_FIRST[about];
  // Only a price actually asked lifts them: a reading of "ready" is not a price question (live model, 27 Dec 2026: performance warnings got a paid plan).
  const personFirst=Boolean(say)&&!(askedPrice&&asksForPrice(line));
  // The reading is the model's judgement: once it has said this line is one of these, the fixed words are the answer and no second call can lose them
  // (a live try on "can it read our clients' tax returns" failed twice and showed nothing, 27 Dec 2026). With no reading the model still has to say them.
  if(personFirst&&heard)return reply(200,{ok:true,answer:say,read});
  // A question that names an open offer or its price ("$1,500 feels like a lot, is it worth it?") may be answered with that price.
  const aboutOpen=asksAbout(line).some(o=>!quiet.includes(o));
  const noPrice=!askedPrice&&!aboutOpen&&(quiet.length===OFFERS.length||Boolean(heard?.money&&declined.length));
  // The grid compares the Blueprint, so a question about the Transformation or the Partnership never gets it.
  const weighing=!sensitiveNow&&!noPrice&&!namesDearerOffer(line)&&!quiet.includes('blueprint')&&(['worth','compare'].includes(heard?.common)&&mentions(heard.common,line)||weighsPrice(line)),grid=weighing?{grid:chatGrid()}:{};
  // The reading says the line asks just one of the common questions, in words of its own: the ready answer, with no second call.
  if(!sensitiveNow&&!noPrice){const a=heard?.common&&mentions(heard.common,line)?readyAnswer(heard.common,quiet):'';if(a)return reply(200,{ok:true,answer:a,read,ready:true,...grid});}
  // A decision about a person gets no guide, tool or sales context: the small model built an offer of help out of it (27 Dec 2026, tenants to approve).
  const base=alexSystem([...(noPrice?OFFERS:quiet),...(sensitiveNow&&!askedPrice?['tools']:[])])
   +(sensitiveNow&&!askedPrice?'':`\nSelf-reported sales context (not verified): route=${insight.route}; scope=${fit.scope||'unknown'}; delivery=${fit.delivery||'unknown'}; role=${fit.role||'unknown'}. The route is not approval and must not override safety constraints.`)
   +(pitchless?'\nFOR THIS VISITOR NOW: They asked for no sales talk. Answer the question itself, with your honest view and no paid offer. End with one free next step: a free guide that fits, or our free AI tools at /free-ai-tools.':turnNotes({declined:quiet.length===OFFERS.length&&declined.length&&!sensitiveNow?quiet:declined,now:declined.filter(o=>!before.includes(o)),money:Boolean(heard?.money)&&!aboutOpen,sensitive:about||(sensitiveNow?'earlier':null),asked:askedPrice}))
   +(weighing?`\nThey are weighing the price. In one short sentence say whether it fits what they told you, then one with ${offerFacts.assessment.display}, paid once, and /blueprint. A grid comparing it with a typical agency assessment shows under your answer, so list nothing from it.`
    :askedPrice&&!quiet.length?`\nWith the Blueprint price, add: "${AGENCY_LINE}" and link /agency-ai-assessment-vs-ai-blueprint.`:'');
  // 3. The answer. If it breaks a rule, ONE more call (counted against the same budget) with the broken rule named. Never a canned answer.
  let answer='',extra='',why='',model=ANSWER_MODEL;
  for(let attempt=0;attempt<2;attempt++){
   // A second try needs time to be of use, and the backup, which costs more, answers at most once a question.
   if(attempt&&(left()<MIN_LEFT_MS||model===BACKUP_MODEL))break;
   if(attempt){const again=await takeCall(env,ip);if(!again.ok)return refuse(again);}
   const messages=chatWith(base+extra),size=messages.reduce((n,m)=>n+inBytes(m.content),0);
   // The answer model, then the backup once if it errors, is late or says nothing: a different model, so one being out does not silence Alex.
   let raw='';
   for(;;){
    let result=null,error=null;
    try{result=await askAnswer(env,model,messages,left());}catch(e){error=e;}
    if(isAllowanceUsed(error))return allowanceUsed();
    raw=answerText(result);
    // A call that failed or was late may still have run, so it is counted as if it had.
    await spend(neuronsUsed(result?.usage,size,result?raw.length:MAX_OUTPUT_TOKENS*3,model));
    if(raw)break;
    console.warn('ALEX_MODEL_MISS',model,String(error?.message||'empty').slice(0,80));
    if(model===BACKUP_MODEL||left()<MIN_LEFT_MS)return down(502,'model_failed');
    model=BACKUP_MODEL;
   }
   answer=trimAnswer(raw);
   // A hard stop, not a ban: without that sentence nothing is shown (she ruled no canned answers, so it is refused, not filled in).
   if(personFirst){
    if(String(raw).toLowerCase().replace(/["“”]/g,'').includes(say.toLowerCase().slice(0,-1)))return reply(200,{ok:true,answer:say,read});
    extra=`\nYour previous answer was refused. Say only: "${say}"`;continue;
   }
   why=answerProblem(answer,quiet,{noPrice,theirs});
   // On the last try a sentence that pitches or prices what they turned down is cut out rather than losing the whole answer: what is left is still the model's own words.
   if(why&&(attempt||model===BACKUP_MODEL||left()<MIN_LEFT_MS)){const clean=sentencesOf(answer).filter(s=>allowsAdvice(s,{rejected:quiet})&&!claimsHistory(s)&&!(noPrice&&hasPrice(s))&&!hidesPrices(s)).join(' ');if(wordCount(clean)>=8&&!answerProblem(clean,quiet,{noPrice,theirs})){answer=clean;why='';}}
   // The short form has to pass the same rules on its own: a later sentence may be what made the first one true.
   if(!why){const short=weighing?aboveGrid(answer):answer;return reply(200,{ok:true,answer:short===answer||answerProblem(short,quiet,{noPrice,theirs})?answer:short,read,...grid});}
   extra=`\nYour previous answer was refused (${why}${why==='it recommended a declined offer'?': '+quiet.join(', '):''}). Answer again, in under 60 words, without that.`;
  }
  // Both tries broke a rule. Alex is up, so this is not an outage: a calm note names the rule, and only a run of them counts as one (server/concierge-alert.mjs).
  const p=alertAnswerHeld(env,why||'it left out the words that send this to a person');if(typeof waitUntil==='function')waitUntil(p);
  return fail(502,'answer_rejected');
 }catch{return down(502,'model_failed');}
}
export function onRequest(context){return context.request.method==='POST'?onRequestPost(context):reply(405,{ok:false,error:'method'});}
