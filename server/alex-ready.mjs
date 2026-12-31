// Ready answers to the questions nearly every buyer asks (the site owner, Dec 30, 2026: "u can also have some cached answers").
// Each was written and checked by hand, so it is instant, free and never wrong in a new way. It is Alex's FIRST answer to a common question, never a
// stand-in for a failure: anything about the visitor's own business still goes to the model, and when the model is out for such a question the visitor is
// told so (the ruling of 22 Dec 2026: no fallback that hides a dead Alex). No visitor's words are ever stored to make these.
// `firstOnly`: later in a chat "how long does it take?" may be about a text-back or the Transformation, so there the model answers. A line that names the
// Transformation or the Partnership never gets one: these are about the Blueprint.
// A line gets one in two ways: it is one of the wordings below, letter for letter (no model call at all), or the reading of the line says it asks just that.
import {offerFacts} from '../assets/offer-facts.js';
import {AGENCY_LINE,usd,REFUND_DOLLARS,REFUND_FEE_DOLLARS,REFUND_CANCEL_HOURS,APPROVAL_LINE} from './alex-facts.mjs';
const {assessment,install,engagement}=offerFacts;
export const READY=Object.freeze({
 contents:{firstOnly:true,means:'what they get in the Blueprint',asks:['what do i get for $1,500','what do i get','what is in the blueprint','what is the blueprint','whats in the blueprint','what do i actually get'],
  say:'A written plan for your business with a one-page summary up front, up to 15 of your everyday tasks laid out step by step, and the emails and prompts already finished. You also get files you upload once, so your own ChatGPT, Claude or Gemini knows your business. You set it up yourself. See inside at /sample-blueprint.'},
 price:{firstOnly:true,means:'what it costs, naming no offer, size or need',asks:['how much is it','how much does it cost','what does it cost','how much','price','pricing','what are your prices','what does this cost'],
  say:`The Blueprint is ${assessment.display}, paid once: a plan you set up yourself. ${AGENCY_LINE}: see the /agency-ai-assessment-vs-ai-blueprint. If you'd rather we set it up for you, that's the Transformation, ${install.display}, for projects we agree on first. Custom work is the Partnership, ${engagement.display}. Buy the Blueprint at /blueprint, or compare all three at /solutions.`},
 // These two are shown with the agency grid under them (server/alex-facts.mjs chatGrid).
 worth:{firstOnly:true,means:'if it is worth the price',asks:['is it worth it','is it really worth it','is the blueprint worth it','is it worth the money','is it worth the price','is it worth $1,500','is the blueprint worth $1,500','why is it so expensive','why does it cost $1,500','why should i pay $1,500','isnt $1,500 a lot'],
  say:`Yes, if several tasks eat your week: you pay ${assessment.display} once, and the emails, prompts and steps come finished. For one small problem, a free guide is enough. Here's how it compares with a typical agency assessment. You can buy it at /blueprint.`},
 compare:{means:'us or an agency or consultant',asks:['why not hire an agency','why not just hire an agency','why not hire a consultant','why not just hire a consultant','how do you compare to an agency','how do you compare to agencies','how do you compare with an agency','how are you different from an agency','how is this different from an agency','how do you compare','how are you different','what makes you different'],
  say:`An agency usually hands you a report and quotes the build separately. The Blueprint hands you the plan and the tools to set it up yourself, for ${assessment.display}, paid once. Here they are side by side. You can buy it at /blueprint.`},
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
 // By kind of buyer, and about workflows, agents and dashboards (asked for on Dec 30, 2026). Each says only what /blueprint, /experiences or the free guides say,
 // and ends on a question about their own week, so the next answer is about them.
 workflows:{means:'which workflows or tasks we can take off their plate, naming none',asks:['which workflows can you take off my plate','which workflows can we take off your plate','what workflows can you take off my plate','what can you take off my plate','what can you automate','what can ai do for me','what can ai do for my business','what workflows do you do','which workflows do you do'],
  say:"The repeat work: texting back missed calls, sorting the inbox, following up on quotes, chasing missing documents, asking for reviews, turning calls into notes. AI does the drafting and you do the checking. You set each one up once, from a free guide or the Blueprint. What do you do over and over every week?"},
 agents:{means:'whether they need AI agents, or if we build or include them',asks:['do i need agents','do i need ai agents','do i need an ai agent','do you build agents','do you build ai agents','do i get agents','what about agents','what about ai agents','can you build me an agent','does it include agents','are these ai agents'],
  say:"You probably don't need agents, at least not first. Workflows do the real work: the same steps, done the same way, with AI drafting and you checking. Agents are the bells and whistles, for running a workflow you've already proven. If one would help, your Blueprint shows you how to add it. What do you do over and over every week?"},
 dashboard:{means:'whether they get a dashboard and what it is',asks:['do i get a dashboard','is there a dashboard','what is the dashboard','whats the dashboard','what about dashboards','do you build dashboards','does it include a dashboard','tell me about the dashboard'],
  say:"Yes, the Blueprint plans a daily dashboard for you: a morning email plus a private page on your own account with the few numbers you track, with a section for each business if you run several. You set it up yourself from written steps, and the email works on its own if you'd rather skip the page. What would you want to know every morning?"},
 parent:{means:'if it helps a parent or a household, naming no one task',asks:['im a busy parent','i am a busy parent','im a busy parent can you help','im a busy mom','im a busy dad','does it work for parents','does this work for a household','does this work for families','can it help with my home life','can i use it for my family','do you help busy parents','is this for parents'],
  say:"Yes, it works for a household too. It can cover school emails, sports calendars, renewals, meal planning and family logistics, with a weekly routine you set up yourself, strict family privacy lines and a short morning email. Which one of those piles up most at your house?"},
 ventures:{means:'if it covers someone with several businesses',asks:['i have multiple businesses','i have several businesses','i own multiple businesses','i run multiple businesses','im a solopreneur with multiple businesses','i am a solopreneur with multiple businesses','does it cover multiple businesses','can one blueprint cover all my businesses','can one plan cover all my businesses','what if i have more than one business'],
  say:"Yes, one Blueprint can cover your businesses together. It ranks the work for each one, gives each its next plan, and keeps their tools, data and approvals apart. Up to 15 workflows are laid out in full across all of them, and the rest are ranked. Which business takes more of your week than it should?"},
 solo:{means:'if it fits someone who works alone',asks:['im a solopreneur','i am a solopreneur','its just me','im a one person business','im a freelancer','does it work for solopreneurs','does it work for a one person business','is this for solopreneurs'],
  say:"Yes, it fits a one-person business. You'd get your weekly tasks ranked, the prompts already written, a morning email, and a plan for your website and marketing. You set it up yourself, in about one to two working days. What takes the time you'd rather spend on paid work?"},
 department:{means:'if it fits one department or team inside a company',asks:['i run a department','i lead a department','can it cover one department','can this cover one department','does it work for one department','does it work for a department','is this for departments'],
  say:"Yes, one department is a good fit. The plan stays inside what you run, says who needs to approve it, and includes the costs, the rules for using AI safely and the request for your IT team. You and your team set it up. What does your team do by hand every week?"},
 who:{means:'who it is for, saying nothing about themselves',asks:['who is this for','who is it for','who do you help','who do you work with','is this for me','is it for me'],
  say:"Business owners, people who work alone, founders with several businesses, leaders of one department, and busy households. What they share is a week full of repeat work and no time to set AI up from scratch. Which one sounds most like you, and what eats your week?"},
 human:{means:'whether you are a real person',asks:['are you a real person','are you human','are you a bot','are you an ai','is this a bot','am i talking to a real person'],
  say:"I'm an AI, not a person. I can tell you what we do and give you one idea for your business. What takes up more of your week than it should?"}
});
// Once they have told him about their week, the closing question ("What do you do over and over every week?") would ask it again, so it is left off.
export const readySay=(key,later)=>later?READY[key].say.replace(/(?<=[.!?]) [^.!?]*\?$/,''):READY[key].say;
// The reading names a topic, and the line has to mention it too. Live, 30 Dec 2026: "Skip the sales pitch, just tell me how you would think about AI across a
// portfolio" was read as "why not ChatGPT" and got that ready answer. A line that fails this still goes to the model, so nothing is lost but a cached reply.
const SAYS={contents:/\b(?:get|end up|receive|deliver|includ|inside|contain|come with|in (?:it|the blueprint)|what is (?:it|the blueprint))/i,price:/\$|\b(?:cost|pric|charge|how much|pay|fee|rates?\b)/i,
 worth:/\$|\b(?:worth|expensive|pric|steep|a lot|cost|pay)/i,compare:/\b(?:agenc|consult|compar|differ|instead)/i,start:/\b(?:buy|start|begin|sign|order|purchas|next step)/i,
 refund:/\b(?:refund|money back|cancel|return)/i,results:/\b(?:result|review|testimonial|customer|client|used|case stud|proof|success)/i,made:/\b(?:who|written|writes?|made|makes?|produc|ai)\b/i,
 privacy:/\b(?:privat|privacy|data|information|secur|safe|confidential|sell)/i,sample:/\b(?:sample|example|preview|see)/i,timing:/\b(?:long|fast|soon|when|quick|time|days?|turnaround)/i,
 call:/\b(?:call|meeting|talk|zoom|phone)/i,chatgpt:/\b(?:chat ?gpt|gpt|gemini|claude|copilot)/i,human:/\b(?:human|person|real|bot|robot|ai)\b/i,workflows:/\b(?:workflow|task|automat|plate|do for)/i,
 agents:/\bagents?\b/i,dashboard:/\bdashboards?\b/i,parent:/\b(?:parents?|moms?|dads?|kids?|famil|household|home|child)/i,ventures:/\b(?:businesses|companies|ventures|startups|more than one)/i,
 solo:/\b(?:solo|alone|by myself|one[- ](?:person|man|woman)|just me|freelanc|on my own)/i,department:/\b(?:department|team|division)/i,who:/\b(?:who|for me|right for|fit|kind of)\b/i};
export const mentions=(key,line)=>Boolean(SAYS[key]?.test(line));
export const READY_KEYS=Object.freeze(Object.keys(READY));
// Someone who wants an agent or a dashboard for one named task gets the model, with the same facts in his instructions.
// A longer line nearly always says something about the visitor, and then it deserves an answer about them.
export const READY_MAX_CHARS=90;
export const namesDearerOffer=line=>/\btransformation\b|\bpartnership\b|\$\s?(?:10|25)(?:,?000|k)\b/i.test(line);
const plain=t=>String(t).toLowerCase().replace(/['’‘]/g,'').replace(/[^a-z0-9$,]+/g,' ').replace(/,(?!\d)/g,' ').replace(/\s+/g,' ').trim();
const byWords=new Map(READY_KEYS.flatMap(k=>READY[k].asks.map(a=>[plain(a),k])));
export const readyByWords=line=>byWords.get(plain(line))||null;
// What the reading may answer `common` with, for its instructions.
export const readyMeanings=()=>READY_KEYS.map(k=>`${k} = ${READY[k].means}`).join('; ');
