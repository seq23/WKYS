// "Your setup" (her ruling 26 Dec 2026): the one recommended shape, with only the parts the buyer's stored answers call
// for changed and marked. Kit only: it reads answers already stored, adds no intake question and touches no Blueprint
// prompt. The two things the intake does not know (a computer that stays on, replies within the hour) and the buyer's
// money, safety and pace choices are asked by the kit's own interview.
import {regulatedBuyer,securityLevel,hasSite,phonePath,homePick} from '../assets/intake-v2.js';
import {VENDOR_LIBRARY} from './vendor-prices.mjs';
import {dataRules,CONSUMER_PLANS} from './decided-facts.mjs';
import {oneBuyer,yesOf,LIST_TITLE} from './approver.mjs';

export const CHECKED_ON='December 2026';
// Every tool a swap may name, with the vendor's own pricing page and the day it was read. A kit check fails a swap that
// names a tool missing from this list.
export const SOURCES={
 Stripe:{url:'https://stripe.com/pricing',read:'2026-12-26',fee:'no monthly fee; 2.9% + 30 cents on a card sale in the US'},
 'Stripe Payment Links':{url:'https://stripe.com/payments/payment-links',read:'2026-12-26',fee:'no extra fee over Stripe card fees'},
 Shopify:{url:'https://www.shopify.com/pricing',read:'2026-12-26',fee:'Basic $39 a month, or $29 a month paid yearly; 2.9% + 30 cents online'},
 Square:{url:'https://squareup.com/us/en/pricing',read:'2026-12-26',fee:'free plan $0 a month; 3.3% + 30 cents online, 2.6% + 15 cents in person'},
 Whop:{url:'https://whop.com/pricing',read:'2026-12-26',fee:'no monthly fee; 2.7% + 30 cents, plus add-on fees for billing, tax and international sales when switched on'},
 Gumroad:{url:'https://gumroad.com/pricing',read:'2026-12-26',fee:'no monthly fee; 10% + 50 cents on your own links, 30% through its marketplace; it handles sales tax as the seller of record'}
};
export const SWAP_TOOLS=Object.keys(SOURCES);

// Where a job runs and what to do on a slow computer (panel, 28 Dec 2026). The vendor pages read for these lines, one date.
export const RUN_SOURCES=Object.freeze({checked:'28 December 2026',
 claude_tasks:'https://claude.com/docs/cowork/scheduled-tasks',
 claude_desktop:'https://code.claude.com/docs/en/desktop-scheduled-tasks',
 mac_memory:'https://support.apple.com/guide/activity-monitor/check-if-your-mac-needs-more-ram-actmntr34865/mac',
 pc_slow:'https://support.microsoft.com/en-us/windows/experience/performance-optimization/tips-to-improve-pc-performance-in-windows',
 github_billing:'https://docs.github.com/en/billing/concepts/product-billing/github-actions'});
// Printed in both RUN-LEAN.md and RUN-WHERE.md, so the two pages cannot disagree (14 Dec 2026 ruling: the plan for
// hands-on work, a spend-capped key for unattended jobs).
export const PLAN_OR_KEY='Use your AI plan for the work you do yourself and for its own scheduled tasks that draft from things like public news; a job you build or run with code, with nobody watching, uses an API key with a spending limit.';
// The same sentence for a company-approved AI with no scheduled tasks of its own.
export const planOrKey=f=>f.noSchedule?PLAN_OR_KEY.replace(' and for its own scheduled tasks that draft from things like public news',''):PLAN_OR_KEY;
export const APPROVAL_LINE='Before you save a scheduled task, look at its approval setting. In Claude, choose Manual (older screens call it Manually approve): a task Claude makes for you may start in Auto, which uses its tools without asking. In any app, leave sending, paying and deleting tools off. The task writes the draft. You send it.';
// Manual does not cover a task's folder once the task moves to the cloud, and the desktop app can move it by itself.
export const FOLDER_LINE='If a task uses a folder: the Claude desktop app can move the task to the cloud, by itself while the app is open or when you choose Move to cloud. After that, its runs can read, change and run commands on the files in that folder without asking you, even on Manual. So give a task only a folder you could afford to have changed: copies, never the only original, and no client, patient, tenant, family, employee, investor, health or money records.';
export const IT_JOB_LINE='For your IT team: each scheduled job needs a named owner, one run at a time, a time limit, a spending limit, and a person\'s approval before anything is sent.';
// The slow-computer part is for the buyer's own computer: never a company's machine, a phone or a Chromebook.
export const ownComputer=f=>f.runner==='computer';
export const ONE_HEAVY_RULE='**One heavy job at a time.** On this computer, do not start a second coding, browser or test run while one is going. If the computer is slow, pause yours and say so.';
export function slowComputer(f){
 if(!ownComputer(f))return [];
 if(f.personal)return ['If your computer slows down, let your AI finish one big job before you start another, close what you are not using, and start long jobs when you step away.',
  ...(f.lane==='personal'?['Your work jobs go first, and personal ones after them.']:[])];
 const mac=f.computer!=='pc',pc=f.computer!=='mac';
 return ['**If your computer slows down when your AI is working**',
  ['- Run one heavy job at a time. Heavy means a coding agent, a browser the AI is driving, a big file batch or a test run.',
   '- What you are doing now comes first. Start long jobs when you step away.',
   '- Close the AI windows, tabs and apps you are not using, then restart if it is still slow.',
   ...(mac?['- To see the cause on a Mac, open Activity Monitor and choose Memory. A red graph means it is short of memory.']:[]),
   ...(pc?['- To see the cause on a PC, press Ctrl+Shift+Esc and sort by Memory.']:[]),
   '- Still slow? Move the jobs that need no private files, email or records to a scheduled task. RUN-WHERE.md shows which.'].join('\n'),
  `Checked on ${RUN_SOURCES.checked}: ${[...(mac?[RUN_SOURCES.mac_memory]:[]),...(pc?[RUN_SOURCES.pc_slow]:[])].join(' and ')}`];
}

const has=(list,...ids)=>Array.isArray(list)&&ids.some(i=>list.includes(i));
const neverCats=a=>a?.c7a&&typeof a.c7a==='object'?Object.entries(a.c7a).filter(([,v])=>v==='never').map(([k])=>k):[];
const REGIME_NAMES={hipaa:'HIPAA (health records)',tax_practice:'tax-practice client records',legal_privilege:'legal privilege',sec_adviser:'SEC adviser books and records',state_adviser:'state adviser books and records',broker_dealer:'broker-dealer records',insurance:'insurance records',pci:'card data (PCI)',employment:'employment records',housing:'housing records',export_control:'export-controlled data',ferpa_coppa:'student and children\'s data',government:'government data'};
// The monthly spend band the buyer chose, as its upper bound in dollars. null = not known.
const BANDS_SMALL={zero:0,m1:50,m2:200,m3:500,m4:1000},BANDS_BIG={zero:0,m1:500,m2:2000,m3:10000};
function moneyOf(a,inside){
 const exact=Number(a.c14_exact)>0?Number(a.c14_exact):null;
 if(inside)return {id:'company',cap:exact,line:'My company pays. Anything new goes through IT first.'};
 if(exact!==null)return {id:'little',cap:exact,line:`A little: up to $${exact.toLocaleString('en-US')} a month.`};
 if(a.c14==='zero')return {id:'zero',cap:0,line:'$0, shoestring: only what I already pay for.'};
 if(a.c14&&a.c14!=='payback_3m')return {id:'little',cap:BANDS_SMALL[a.c14]??null,line:'A little: I will set my monthly number in the interview.'};
 return {id:'suggest',cap:null,line:'Not set yet: suggest one for me.'};
}
// The cap as a sentence for the buyer's pages: their own answer, or plainly that none is set.
export const capLine=money=>money.id==='suggest'?'Set a monthly spend cap before you buy anything.':`Your spend cap: ${money.line}`;
// The AI plans a Blueprint can price or name, by the vendors' own product names. Order = which owned plan wins a tie.
const AIS={Claude:{page:'https://claude.com/pricing',app:'https://claude.ai',own:/^claude_(pro|team|enterprise)$/,named:/\bClaude\b(?! API)/},
 ChatGPT:{page:'https://openai.com/chatgpt/pricing/',app:'https://chatgpt.com',own:/^chatgpt_(plus|business|enterprise)$/,named:/\bChatGPT\b/},
 Gemini:{page:'https://gemini.google.com',app:'https://gemini.google.com',own:/^gemini_workspace$/,named:/\bGemini\b/},
 Copilot:{page:'https://copilot.microsoft.com',app:'https://m365.cloud.microsoft',own:/^copilot$/,named:/(?<!GitHub )\bCopilot\b/},
 Grok:{page:'https://grok.com',app:'https://grok.com',own:/^grok/,named:/\bGrok\b/},
 'Amazon Bedrock':{page:'https://aws.amazon.com/bedrock/',app:'https://console.aws.amazon.com/bedrock/',own:/^bedrock$/,named:/\bBedrock\b/}};
const PRICED_AI=/\b(?:ChatGPT (?:Business|Plus|Team|Pro|Enterprise)|Claude (?:Pro|Max|Team|Enterprise)|Google Workspace with Gemini|Microsoft 365 Copilot)\b/;
// One AI for the whole kit, so its top can never disagree with its workflows: the plan the Blueprint prices, else the
// one its workflows run on (one the buyer owns first), else one they own, else Claude.
function aiOf(a,inside,{newTools=[],workflowTools=[]}={}){
 const c8=Array.isArray(a.c8)?a.c8:[],owns=n=>c8.some(x=>AIS[n].own.test(x));
 const owned=Object.keys(AIS).find(owns),mine=n=>({name:n,page:AIS[n].app,app:AIS[n].app,claude:n==='Claude',have:true});
 // An inside buyer's kit names the AI the plan runs on (29 Dec 2026: a Copilot-only health system was sent to ChatGPT,
 // Claude and Gemini guides), else the one they own, else their company's approved AI.
 // A platform that hosts other makers' models (Bedrock runs Claude, Copilot runs OpenAI's) is the one the buyer opens, so it wins.
 const HOSTS=['Amazon Bedrock','Copilot'];
 const ran=Object.keys(AIS).filter(n=>workflowTools.some(t=>AIS[n].named.test(t))).sort((x,y)=>HOSTS.includes(y)-HOSTS.includes(x)||owns(y)-owns(x))[0];
 if(inside)return ran?mine(ran):owned?mine(owned):{name:'your company\'s approved AI',page:'',claude:false,have:true};
 const priced=newTools.map(t=>({usd:t.usd_month,what:String(t.product),name:String(t.product).match(PRICED_AI)?.[0]})).filter(t=>t.name).sort((x,y)=>y.usd-x.usd)[0];
 if(priced){
  const family=Object.keys(AIS).find(n=>AIS[n].named.test(priced.name));
  return {name:priced.name,page:VENDOR_LIBRARY.find(v=>v.product===priced.name)?.source_url||AIS[family].page,app:AIS[family].app,claude:family==='Claude',have:false,
   priced:{usd:priced.usd,seats:Number(priced.what.match(/^\s*(\d+)\b/)?.[1])||0}};
 }
 const used=n=>workflowTools.filter(t=>AIS[n].named.test(t)).length;
 const name=Object.keys(AIS).filter(used).sort((x,y)=>owns(y)-owns(x)||used(y)-used(x))[0]||owned||'Claude';
 // Gemini comes with Google Workspace, so a buyer on that suite pays nothing new for it: never invent a cost the Blueprint did not price.
 return owns(name)||(name==='Gemini'&&a.c9==='google')?mine(name):{name,page:AIS[name].page,app:AIS[name].app,claude:name==='Claude',have:false,free:c8.includes('chatgpt_free')};
}
// Email and files hold customer text, so what the kit says to connect comes from the plan's own data rules: the buyer's
// answers (customer text never, or approved tools only) and the plan's decisions (the one tool each workflow lets customer
// text into). The kit never tells a buyer to connect a tool those rules keep customer text out of.
const BUILT_IN={Gemini:/\bGoogle Workspace\b/,Copilot:/\bMicrosoft 365\b/};
// The intake's own ids for a plan one person holds, and for a business plan. A paid Claude or ChatGPT plan the kit asks
// someone to buy, with no business plan named, is a one-person plan too.
const CONSUMER_OWNED=['chatgpt_plus','claude_pro'],BUSINESS_OWNED=['chatgpt_business','chatgpt_enterprise','claude_team','claude_enterprise'];
const andList=x=>x.length<2?x.join(''):`${x.slice(0,-1).join(', ')} and ${x.at(-1)}`;
function dataLimits(answers,{a,ai,inside,personal,decisions,order}){
 const rules=dataRules(answers),all=Array.isArray(decisions?.workflows)?decisions.workflows:[];
 const mine=all.filter(w=>order.includes(w?.workflow_id)),ws=mine.length?mine:all;
 const named=t=>{const s=String(t||'').trim();return /^(none)?$/i.test(s)?'':s;};
 const family=Object.keys(AIS).find(n=>AIS[n].named.test(ai.name));
 const same=t=>!!family&&(AIS[family].named.test(t)||!!BUILT_IN[family]?.test(t));
 const usesAi=w=>[w.client_text_tool,...(w.other_ai_tools||[])].some(named);
 const c8=Array.isArray(a.c8)?a.c8:[];
 const holds=ids=>c8.some(x=>ids.includes(x)&&AIS[family]?.own.test(x));
 const consumer=ai.have?holds(CONSUMER_OWNED)&&!holds(BUSINESS_OWNED):ai.priced?CONSUMER_PLANS.includes(ai.name):['Claude','ChatGPT'].includes(ai.name);
 const never=rules?.customer_text==='never',tools=[...new Set(ws.map(w=>named(w.client_text_tool)).filter(Boolean))];
 // One sentence for a product a workflow buys or builds: what the plan says about AI for that workflow.
 const textRules={};
 for(const w of ws){
  const t=named(w.client_text_tool),say=(rule,keep)=>{textRules[w.workflow_id]=`Your plan's data rule for ${w.workflow_id}: ${rule}. If this product has AI of its own, ${keep}.`;};
  if(never||(!personal&&!t))say('no customer text goes into any AI tool','keep customer email, files and records away from it');
  else if(personal)say('AI gets only text you have cleaned first','connect no email or files to it');
  else say(`customer text goes into ${t} and no other AI tool`,'keep customer email, files and records away from it');
 }
 let inbox={ok:true,tools};
 // A connected mailbox hands the AI every message in it. A buyer who keeps fund or LP information out of every AI tool
 // holds it in that mailbox, so the kit does not connect it (buyer read pe-3, item 5); they paste the one message instead.
 if(never)inbox={ok:false,tools:[],why:'Your data rules keep customer text out of every AI tool.'};
 else if(rules?.never?.includes('Fund or LP information'))inbox={ok:false,tools:[],why:'Your mailbox can hold fund and LP mail, and your data rules keep that out of every AI tool. Paste in only the message the job needs.'};
 else if(personal&&ws.some(usesAi))inbox={ok:false,tools:[],why:'Your plan gives AI only text you have cleaned first.'};
 // A plan that names what goes in (rows: columns, or what never goes) is a paste-only plan: its Paste rule is in every file,
 // and a connected mailbox would hand the AI every message whole, so no kit page asks for that connection.
 else if(ws.some(w=>w?.rows))inbox={ok:false,tools:[],why:'Your Paste rule says what may go in: paste in only that.'};
 else if(!personal&&ws.length&&!tools.some(same))inbox={ok:false,tools,why:tools.length?`Your plan: customer text goes into ${andList(tools)} and no other AI tool.`:'Your plan: no customer text goes into any AI tool.'};
 else if(!inside&&!personal&&rules?.customer_text==='approved'&&consumer)inbox={ok:false,tools:[],why:'Your data rules allow customer records only in approved business tools, and this is not a business plan.'};
 return {inbox,textRules};
}
export function setupFacts(answers={},{lane='',family='solo',inside=false,newTools=[],workflowTools=[],decisions=null,order=[]}={}){
 const a=answers&&typeof answers==='object'?answers:{};
 const phone=phonePath(a),money=moneyOf(a,inside),zero=money.id==='zero';
 const regulated=regulatedBuyer(a)||neverCats(a).length>0;
 const personal=family==='personal'||lane==='personal';
 // Regulated and personal records stay on the buyer's computer or approved tools: never on a hosted runner.
 const locked=regulated||personal||family==='combined';
 const computer=a.i2_computer==='mac'||a.device==='mac'?'mac':a.i2_computer==='pc'||a.device==='windows'?'pc':null;
 const runner=inside?'company':phone?'phone':computer?'computer':a.device==='chromebook'?'chromebook':'computer';
 const sells=a.site_action==='buy'||has(a.site_features,'store','members','bookings')||a.site_platform==='shopify';
 const site=hasSite(a)||a.site_has==='want';
 const level=securityLevel(a).level;
 // One source for the safety setting: the intake answer, the same one the Blueprint's security table names (27 Dec 2026: a
 // Balanced pick read "maximum protection" in the kit because a company or regulated buyer was quietly moved up).
 // What a company or regulated records still require is stated as a fact beside it, never as a different setting.
 const work=level==='strict'?'maximum':level==='convenience'?'fast':'balanced';
 const sides=inside?[['company',work]]:family==='combined'?[['business',work],['personal',work]]:personal?[['personal',work]]:[['business',work]];
 const ai=aiOf(a,inside,{newTools,workflowTools});
 // The one monthly figure: every new tool the Blueprint prices, plus the AI plan when the Blueprint priced none and it is new to them.
 const newCost=inside?0:newTools.reduce((n,t)=>n+t.usd_month,0)+(ai.priced||ai.have||zero?0:20);
 // A business-and-household buyer's files stay in the tools their plan names, so GitHub is asked for only when a tool is GitHub.
 const githubNamed=[...workflowTools,...newTools.map(t=>String(t.product))].some(t=>/\bgithub\b/i.test(t));
 return {a,lane,family,inside,phone,money,zero,regulated,personal,locked,computer,runner,sells,site,sides,ai,newCost,githubNamed,firstJob:order[0]||'W1',
  otherTools:newTools.filter(t=>!PRICED_AI.test(String(t.product))).length,
  runnerSwap:runner==='computer'&&!locked&&!inside&&!zero&&family!=='pe',
  ...dataLimits(a,{a,ai,inside,personal,decisions,order})};
}

export const SAFETY_WORDS={
 maximum:'strict: work accounts only, approved tools only, a separate account for the AI, nothing leaves approved tools, every send approved',
 balanced:'balanced: my own accounts, the AI reads and drafts, every send, payment and delete approved',
 fast:'convenience-first: connect my real email and calendar, no separate account for the AI, it drafts and reads but never sends, pays or deletes without my yes, keys in my password manager'};
/** Whether this buyer's work files live in GitHub. Personal records, phone-only setups and company systems never do. */
// A private equity operating partner works on a portfolio company's files, so those stay in the company's own system.
export const usesGitHub=f=>!f.inside&&!f.phone&&!f.personal&&f.family!=='pe'&&(f.family!=='combined'||f.githubNamed);
const COMPANY_FILES={microsoft:'SharePoint or OneDrive',google:'a shared Drive'};
const SIDE_NAMES={company:'For my company',business:'For my business',personal:'For me personally'};
// The fast setting offers a connected mailbox only where the plan's data rules allow one.
const FAST_APART='convenience-first: no separate account for the AI, my email, calendar and files are not connected to it, it drafts from what I give it and never sends, pays or deletes without my yes, keys in my password manager';
export const safetyWords=(f,level)=>(level==='fast'&&f.inbox&&!f.inbox.ok?FAST_APART:SAFETY_WORDS[level]).replace('without my yes',oneBuyer(f.family,f.a)?'without my yes':"without the Approver's yes");
const companyWords=(f,words)=>f.inside?words.replace('my own accounts','my accounts')+', only in tools my company approved':words;
export const safetyLines=f=>f.sides.map(([side,level])=>`${SIDE_NAMES[side]}: ${companyWords(f,safetyWords(f,level))}.`);

const recordsLine=f=>f.inside?'Regulated and personal records stay only in my company\'s approved tools.':f.phone?'Regulated and personal records stay only in tools approved for them.':'Regulated and personal records stay on my computer or in approved tools.';
export const alwaysOn=f=>[`Nothing is sent, posted, paid, deleted or filed without ${oneBuyer(f.family,f.a)?'my yes':"the Approver's yes"}.`,
 'Never ask me for a password, code, card number or key in this chat. Secrets go in my password manager or in the tool\'s own secret store.',
 'Never go over the monthly spend cap we set (until one is set, buy nothing new), and never switch on auto-reload. Anything over it is held, not suggested.',
 recordsLine(f)];
// What night shift needs depends on the AI (29 Dec 2026). A Copilot scheduled prompt runs with no computer left on,
// and Grok has no scheduled way at all, so neither waits for, records or asks about "a computer stays on".
export const noComputerQuestion=f=>f.phone||(f.noSchedule&&(f.ai.name==='Copilot'||f.ai.name==='Grok'));
const NIGHT_SKILL='your-ai-system/skills/night-shift/SKILL.md';
function nightRule(f){
 const own=f.noSchedule?f.ai.name:'',ask='Then ask me to switch it on as the AI setup step ends',tail=' Never switch it on while every open item waits on me.';
 if(own==='Copilot')return `Night shift: off unless ${NIGHT_SKILL} is in my folder. ${ask}, only once IT has allowed scheduled prompts.${tail}`;
 if(own==='Grok')return `Night shift: by hand only, never scheduled, and off unless ${NIGHT_SKILL} is in my folder. ${ask}.${tail}`;
 return `Night shift: off unless PLAN.md says a computer stays on and ${NIGHT_SKILL} is in my folder. ${ask}, after IT allows scheduled runs where IT decides.${tail}`;
}
// One rule block, the same in every AI's instructions. Both paces live here and the Pace line in PLAN.md picks one.
export function ruleBlock(f){
 return ['## How we work: plan, pace, money and safety',
  `Read the top of PLAN.md first: it records Money, Safety, Pace${noComputerQuestion(f)?'':', the computer that stays on'} and how fast replies must go out. If there is no PLAN.md yet and I have not given you the start prompt from START-HERE.md or a setup guide’s “Start with” message, do not begin the interview or any work: point me to START-HERE.md. When I give you that prompt, run INTERVIEW-ME.md once, write PLAN.md as numbered steps, each with how we will prove it worked, show it to me once, then check GATHER-FIRST.md and ask for everything still missing in ONE message. If the handoff file says to start with an opening interview, that is this same one.`,
  '- Pace: fast. Work through PLAN.md in order without stopping between steps. A step that needs me is marked "waits: you" with the one thing I have to do, and you say what you are doing meanwhile and move to the next step that does not depend on it.',
  '- Pace: step by step. Do one step, show me what changed, and wait for my yes before the next one. One action per message.',
  'I can change pace at any time by saying "switch to fast" or "switch to step by step": rewrite the Pace line when I do.',
  `Before you set up a workflow, read which way is ticked for it under "Build or buy" in YOUR-SETUP.md and follow that way in its workflow file. When I say "switch ${f.firstJob} to BUY" (or CONFIGURE, BUILD, HYBRID), move the tick first.`,
  'Always on, whatever I pick:',...alwaysOn(f).map(x=>`- ${x}`),
  ...(oneBuyer(f.family,f.a)?[]:[`"The Approver" is whoever YOUR-SETUP.md names for that work under "${LIST_TITLE}".`]),
  `Money: ${f.money.line}`,...safetyLines(f),
  ...(ownComputer(f)?[ONE_HEAVY_RULE]:[]),
  ...(f.regulated?[`Client records: keep them ${f.phone?'only in approved tools':'on my computer or in approved tools'}, send only the columns the job needs, never card, bank, tax or ID numbers or passwords, and check the data settings of my AI plan before the first real record.`]:[]),
  ...(f.phone?[]:[nightRule(f)]),
  'End every sitting with three lines at the top of PLAN.md: done, next, waits on you.'].join('\n');
}

// The interview's opening, asked before anything else and pre-filled from the stored answers.
export function interviewParts(f){
 const hours={'1_2':'1 to 2','3_5':'3 to 5','6_10':'6 to 10','10_plus':'more than 10'}[f.a.c12];
 const suggest=f.a.c12==='1_2'||f.a.c11==='hire'||f.a.ai_mode==='terminal'||f.a.ai_mode==='desktop_app'?['Fast',f.a.c12==='1_2'?'you have 1 to 2 hours a week, so the AI should not wait on you between steps':f.a.c11==='hire'?'someone you hire sets this up and can work straight through':'you are comfortable letting the AI work on its own']:['Step by step',hours?`you have ${hours} hours a week and can check each step`:'it is the easiest way to see what each step does'];
 return ['## Part 1: your money and your safety',
  'I filled these in from what you already told us. Confirm each one or change it.',
  `**Money.** We have: ${f.money.line}`,
  '- $0, shoestring: only what I already pay for\n- A little: up to $__ a month\n- My company pays\n- Not sure: suggest one for me',
  `**Safety.** We have: ${safetyLines(f).join(' ')}`,
  f.sides.length>1?'Pick one for each side; they can differ:':'Pick one:',
  `- Strict, the strongest setting: ${SAFETY_WORDS.maximum.replace('strict: ','')}\n- Balanced: ${SAFETY_WORDS.balanced.replace('balanced: ','')}\n- Convenience-first: ${safetyWords(f,'fast').replace('convenience-first: ','')}\n- Suggest one for me`,
  `Always on, whatever you pick: ${alwaysOn(f).join(' ')}`,
  '## Part 2: how do you want to work?',
  '- (a) Fast: gather everything once, then your AI works through the plan without stopping and marks anything that needs you\n- (b) Step by step: one thing at a time, your AI checks with you after each step\n- (c) Not sure: suggest one for me',
  `If you pick (c): ${suggest[0]}, because ${suggest[1]}.`,
  noComputerQuestion(f)?'## Part 3: one setup question':'## Part 3: two setup questions',
  `${noComputerQuestion(f)?'':'- Is there a computer that stays on?\n'}- Must replies go out within the hour?`,
  `Write the answers at the top of PLAN.md as these lines: Money, Safety${f.sides.length>1?' (one line per side)':''}, Pace (fast or step by step),${noComputerQuestion(f)?'':' Computer that stays on (yes or no),'} Replies within the hour (yes or no).`].join('\n\n');
}

// ---- One list of everything to gather. GATHER-FIRST, the sign-up table and the IT request are all built from it.
export function gatherItems(f,{dashboard=false,costRows=[]}={}){
 const items=[],side=f.inside?'company':f.personal?'personal':'business';
 const add=(key,what,why,page,minutes,price,extra={})=>items.push({key,what,why,page,minutes,price,holder:'You',permission:'none',side,required:true,...extra});
 if(!f.inside){
  add('passwords','A password manager','every secret lives here, never in a chat','https://bitwarden.com',10,'Free options exist');
  add('authenticator','An authenticator app, for two-step codes','keeps each account yours','https://support.google.com/accounts/answer/1066447',5,'Free');
 }
 if(f.inside)add('ai','Your company\'s approved AI plan, on your work account','it is what does the work','',15,'Paid by your company',{holder:'Your IT team',permission:'IT approval'});
 else add('ai',f.ai.have?`Your ${f.ai.name} plan (you already have it)`:f.ai.priced?aiPlan(f):f.zero?`A free ${f.ai.name} account (the paid plan is held by your spend cap)`:`A paid ${f.ai.name} plan`,'it is what does the work',f.ai.page,f.ai.have?3:10,f.ai.priced?`About ${usd(f.ai.priced.usd)} a month`:f.ai.have||f.zero?'No new cost':'About $20 a month',{permission:'sign in'});
 const mail={google:['Google','https://myaccount.google.com/permissions'],microsoft:['Microsoft','https://account.live.com/consent/Manage'],apple:['Apple','https://account.apple.com']}[f.a.c9];
 // Connected only where the plan's data rules let customer text into the AI; otherwise the AI plan's own entry says why not.
 const tools=f.inbox?.tools||[];
 if(mail&&(!f.inbox||f.inbox.ok))add('mail',`Connect ${mail[0]} email and calendar`,'so the AI can read and draft, never send on its own',mail[1],10,'No new cost',{permission:'read and draft',side:f.inside?'company':side});
 else if(mail&&f.inside&&tools.length)add('mail',`Connect ${mail[0]} email and calendar to ${andList(tools)} only`,'your plan lets customer text go there and no other AI tool',mail[1],10,'No new cost',{permission:'read and draft',side:'company'});
 else if(mail)Object.assign(items.find(i=>i.key==='ai'),{rule:`Do not connect it to your email, calendar or files. ${f.inbox.why}`});
 if(usesGitHub(f)||(dashboard&&!f.inside&&!f.phone))add('github','A GitHub account','holds your private files','https://github.com/signup',10,'Free plan');
 if(dashboard&&!f.inside&&!f.phone){
  add('cloudflare','A Cloudflare account (or Vercel, if you already use it)','runs your private dashboard page','https://dash.cloudflare.com/sign-up',10,'Free plan; it may ask for a card');
  if(homePick(f.a)?.home==='new_domain'&&!f.zero)add('domain','A web address of your own','your dashboard and site live on it','https://domains.cloudflare.com',10,'About $10 a year');
 }
 if(f.sells&&!f.inside){
  const tool=payTool(f);
  add('payment',`A ${tool.name} account`,'so customers can pay you',SOURCES[tool.name].url,15,SOURCES[tool.name].fee,{permission:'your bank details, typed by you on their page'});
 }
 if(f.runnerSwap)add('apikey','Only if no computer stays on: an API key with $20 of credit, auto-reload off','lets your jobs run without your computer','https://platform.claude.com',15,'About $5 to 12 a month from the $20 credit',{required:false,permission:'paste the key yourself into GitHub\'s secret store'});
 for(const r of costRows)add(`cost-${r.workflow_id}`,`${r.workflow_id}: ${r.name}`,'your plan names this cost','',0,`${r.setup_cost} setup; ${r.recurring_cost} recurring`,{required:false,verification:r.verification});
 return items;
}
export const gatherMinutes=items=>items.filter(i=>i.required).reduce((n,i)=>n+i.minutes,0);

export function gatherFirstPage(f,items,{onlyYou='',costTable='',first=''}={}){
 const block=(i,n)=>[`### ${n}. ${i.what}${i.required?'':' (only when you need it)'}`,
  [`- Why: ${i.why}`,...(i.rule?[`- ${i.rule}`]:[]),`- Who holds it: ${i.holder}. Account: ${i.side}. Permission: ${i.permission}.`,i.page?`- Page: ${i.page}`:'- Page: ask your IT team.',`- Time and price: ${i.minutes?`about ${i.minutes} minutes`:'when you start that workflow'}; ${i.price}`].join('\n')].join('\n\n');
 const own=items.filter(i=>!i.key.startsWith('cost-'));
 return ['# Gather first',first,`Do this once, in this order (about ${gatherMinutes(items)} minutes). Connect or grant access on the vendor's own page and keep every secret in your password manager. Never paste a password, code, card number or key into a chat.`,
  ...own.map((i,n)=>block(i,n+1)),...(f.regulated?[clientData(f)]:[]),
  onlyYou.replace(/^# /,'## '),costTable.replace(/^# /,'## '),
  'All gathered? Tell your AI: start the plan.'].filter(Boolean).join('\n\n')+'\n';
}
// A household has no clients and no firm (paid re-read 29 Dec 2026): its own heading and rules.
const CLIENT_DATA='## Client data: settle this before your AI reads anything',HOUSEHOLD_DATA='## Private records: settle this before your AI reads anything';
const householdRules=f=>[
 `- Keep private records ${f.phone?'only in accounts your household controls':'on your computer or in accounts your household controls'}. Never put them in a code repository or a hosted runner.`,
 '- Where a job needs an example, use made-up rows. Where a real record is needed, send only the columns the job needs.',
 '- Before the first job that touches health, money or ID records, check your AI plan\'s data settings.'];
export function clientData(f){
 const regimes=(Array.isArray(f.a.c7b)?f.a.c7b:[]).filter(x=>REGIME_NAMES[x]).map(x=>REGIME_NAMES[x]),never=neverCats(f.a).map(c=>c.replace(/_/g,' '));
 return [f.personal?HOUSEHOLD_DATA:CLIENT_DATA,
  [regimes.length?`- You told us these rules apply: ${regimes.join(', ')}.`:'',never.length?`- You marked these as never going into an AI tool: ${never.join(', ')}.`:'',
   ...(f.personal?householdRules(f):[
   f.phone?'- Keep client records only in tools you or your firm have approved. Never put them in a code repository or a hosted runner.':'- Keep client records on your computer or in tools your firm has approved. Never put them in a code repository or a hosted runner.',
   '- Where a job needs a client example, use made-up rows. Where a real record is needed and your data rules allow it, send only the columns the job needs.',
   '- Before the first job that touches client data, check your AI plan\'s data settings and any agreement you need (a BAA or other).'])].filter(Boolean).join('\n')].join('\n\n');
}

function payTool(f){
 const monthly=!f.zero;
 if(has(f.a.site_features,'members'))return {name:'Whop',why:'you sell memberships or digital access to an audience'};
 if((has(f.a.site_features,'store')||f.a.site_platform==='shopify')&&monthly)return has(f.a.pay_methods,'cash')?{name:'Square',why:'you sell goods online and also in person'}:{name:'Shopify',why:'you sell physical goods that need shipping and stock'};
 if(has(f.a.site_features,'bookings'))return {name:'Stripe Payment Links',why:'you sell services or bookings, so you do not need a store'};
 return {name:'Stripe',why:''};
}

const usd=n=>`$${Number(n.toFixed(2)).toLocaleString('en-US')}`;
const aiPlan=f=>`${f.ai.name}${f.ai.priced?.seats>1?`, ${f.ai.priced.seats} seats`:''}`;
// The top-of-kit cost line: one figure, what it buys, and whether the buyer's cap holds it.
function costLine(f){
 if(f.inside)return '**New cost each month: paid by your company.**';
 if(!f.newCost)return `**New cost each month: ${f.ai.have?'none':'$0'}.**`;
 const what=[f.ai.priced?aiPlan(f):!f.ai.have&&!f.zero?`${f.ai.name}, one plan`:'',f.otherTools?'the other new tools in your plan':''].filter(Boolean).join(' and ');
 return `**New cost each month: about ${usd(f.newCost)}**${what?` (${what})`:''}.${f.money.cap!==null&&f.newCost>f.money.cap?' That is above your spend cap, so it waits until you raise the cap.':''}`;
}

function rows(f,{dashboard}){
 const r=[];
 const kept=(part,yours,why)=>r.push([part,yours,`**Kept:** ${why}`]),changed=(part,yours,why)=>r.push([part,yours,`**Changed for you:** ${why}`]);
 if(f.runner==='company')changed('Where jobs run','Your company\'s approved tools','you work inside a company');
 else if(f.runner==='phone')changed('Where jobs run','Scheduled tasks inside your AI plan','you work from a phone or tablet');
 else if(f.runner==='chromebook')changed('Where jobs run','Scheduled tasks inside your AI plan','a Chromebook does not run jobs overnight');
 else kept('Where jobs run',`Your ${f.computer==='pc'?'PC':f.computer==='mac'?'Mac':'computer'}, left on and plugged in. $0`,f.locked?'your records stay on your own machine':'it costs nothing');
 if(f.inside)changed('Your AI','Your company\'s approved AI, on your work account','company data stays in company tools');
 else if(f.ai.priced)changed('Your AI',`${aiPlan(f)}, about ${usd(f.ai.priced.usd)} a month`,'your Blueprint builds your work on it');
 else if(f.ai.have&&f.ai.name!=='Claude')changed('Your AI',`${f.ai.name}, the plan you already pay for`,'no second subscription');
 else if(!f.ai.have&&f.zero)changed('Your AI',`A free ${f.ai.name} account, until you raise your cap`,'you asked us to spend $0');
 else if(f.ai.name!=='Claude')changed('Your AI',`${f.ai.name}, about $20 a month`,'your Blueprint builds your work on it');
 else kept('Your AI',`Claude${f.ai.have?', the plan you have':', about $20 a month'}`,'one plan does the work');
 if(f.inside)changed('Where the work lives','Your company\'s system','nothing moves to a personal account');
 else if(f.family==='pe')changed('Where the work lives',`The company's ${COMPANY_FILES[f.a.c9]?COMPANY_FILES[f.a.c9]:'file system'}, on a company account`,'company numbers stay with the company');
 else if(f.phone)changed('Where the work lives','A folder in your Drive or Files app','it opens on your phone');
 else if(f.personal)changed('Where the work lives','Folders on your own computer','personal records stay with you');
 else if(f.family==='combined'&&!f.githubNamed){
  changed('Where the work lives',`In the tools your plan names. Your personal files${f.regulated?' and protected records':''} stay on your computer or in tools already approved for them`,'so they never sit with your work files');
 }else if(f.family==='combined'||f.regulated){
  const stays=[f.family==='combined'&&'personal files',f.regulated&&'protected records'].filter(Boolean).join(' and ');
  changed('Where the work lives',`Private folders in GitHub for your work. Your ${stays} stay on your computer or in tools already approved for them`,'so they never sit with your work files');
 }else kept('Where the work lives','Private folders in GitHub, one for each business','every change is saved and can be undone');
 if(f.inside)changed('Your dashboard','Inside your company\'s tools','no outside account');
 else if(f.phone)changed('Your dashboard','One email each morning','you read it on your phone');
 else if(f.lane==='personal')changed('Your dashboard','A daily summary from your AI','these are household records');
 else if(!dashboard){
  const home=homePick(f.a)?.home,how=[].concat(f.a.daily_how||[]);
  if(home==='practice')changed('Your dashboard','Your practice or firm software\'s own dashboard','you already look there');
  else changed('Your dashboard',how.includes('tool_page')?'A page in an app you already use':how.includes('morning_email')||home==='email_only'?'One email each morning':'A daily summary from your AI','no web page for you to look after');
 }
 else kept('Your dashboard',`A private page only you can open${homePick(f.a)?.home==='new_domain'&&!f.zero?', on a new web address (about $10 a year)':''}. It turns amber if no new numbers arrive for 7 days`,'one place to look each morning');
 if(f.site&&!f.inside&&!f.personal){
  if(f.phone)changed('Your website',hasSite(f.a)?'Keep your current site builder':'A site builder with a phone app and a free plan','you work from a phone or tablet');
  else if(f.a.site_works==='brings_work')changed('Your website','Keep your current site builder','you told us your site already brings in work');
  else kept('Your website','Cloudflare Pages. Free plan (Vercel works too; its free Hobby plan is for personal projects, so a business uses Vercel Pro)','fast, free to host, and your AI can update it');
 }
 if(f.sells&&!f.inside){
  const t=payTool(f);
  (t.why?changed:kept)('How you take payment',`${t.name}: ${SOURCES[t.name].fee}`,t.why||'your own site, no monthly fee');
 }
 return r;
}

export function yourSetupPage(f,{dashboard=false,picks=[],order=null,one=false,approvers=[],approversIntro=''}={}){
 const kind={solo:'a one-person practice',owner:'your business',personal:'your household',multi_venture:'several ventures',combined:f.lane==='personal'?'your household':'your business',functional:'your function',division:'your division',pe:'a portfolio',champion:'your team',ai_leader:'your AI program',technology:'your technology team'}[f.family]||'your work';
 const venture=(Array.isArray(f.a.mv1)?f.a.mv1:[]).map(v=>String(v?.nick||'').replace(/\|/g,'/').trim()).filter(Boolean);
 const swaps=[];
 if(f.runner==='computer'){
  if(f.runnerSwap)swaps.push('**"My computer sleeps."** Your jobs move to GitHub\'s runners on an API key capped at $20 of credit, about $5 to 12 a month. Steps are in RUN-WHERE.md.');
  if(!f.zero&&!f.personal)swaps.push('**"Fast replies."** Answers within the hour instead of a few times a day, about $25 to 150 a month.');
 }
 if(f.site&&!f.inside&&!f.personal&&!f.phone&&f.a.site_works==='brings_work')swaps.push('**"Move my website."** Your AI moves it to Cloudflare Pages.');
 if(picks.length)swaps.push(`**"Switch ${f.firstJob} to BUY"** (or CONFIGURE, BUILD, HYBRID, for any job). Your AI moves the tick above and follows those steps.`);
 swaps.push('**"Fewer agents"** or **"workflows only."** Your AI runs the steps without a standing helper.');
 if(!f.inside&&!f.zero)swaps.push('**"I\'ll use Claude"** or **"I\'ll use ChatGPT"** or **"I\'ll use Gemini."**');
 if(f.sells&&!f.inside){
  const mine=payTool(f).name;
  const all=[['Shopify','goods you ship and keep in stock'],['Square','goods you also sell in person'],['Whop','memberships, a paid community, courses or digital access'],['Gumroad','one-off digital downloads sold worldwide, with sales tax handled for you'],['Stripe Payment Links','a few services or bookings, no store']];
  const offer=all.filter(([n])=>n!==mine&&!(f.zero&&n==='Shopify'));
  swaps.push(`**Change how you take payment.** ${offer.map(([n,when])=>`${n} for ${when} (${SOURCES[n].fee})`).join('; ')}. Fees as of ${CHECKED_ON}; check before you sign up.`);
 }
 return ['# Your setup',
  `This is the setup we recommend for ${kind}. It is the same shape our own operation runs on. We changed only the parts your answers called for, and each one is marked.`,
  `${costLine(f)} ${capLine(f.money)}`,
  // The one place the person behind "the Approver" is named: the buyer edits this list and nothing else.
  ...(approvers.length?[`## ${LIST_TITLE}`,`${approversIntro||'Where your files say “the Approver”, this is who that is.'} This list is the one place to change when the person changes.`,approvers.map(x=>`- ${x}`).join('\n')]:[]),
  ['| Part | Yours | Why |','|---|---|---|',...rows(f,{dashboard}).map(r=>`| ${r.join(' | ')} |`)].join('\n'),
  ...(f.family==='multi_venture'&&venture.length?['## Which setup runs which venture',`${venture.join(', ')}: all on the setup above, each in its own private folder.${dashboard?` On the dashboard, start each number with the venture's name and a bar, such as \`${venture[0]} | leads\`, so each venture gets its own section.`:''}`]:[]),
  ...(order?['## Team roll-out order',`${order.title?`**${String(order.title).trim()}.** `:''}${String(order.body).trim()}`]:[]),
  ...(f.family==='functional'||f.family==='division'?['## What runs without you, and what waits for you','Reading, sorting, drafting and checking run without you. Anything sent, paid, deleted or filed waits for '+yesOf(f.family,f.a)+'.']:[]),
  ...(f.family==='pe'?['## Across your portfolio companies','Use this same setup in each company. Write down which parts you changed for a company and why, so the next one starts from the same default.']:[]),
  ...picks,
  '## What never changes',alwaysOn(f).map(x=>`- ${x.replace(/\bmy\b/g,'your').replace('Never ask me for','Your AI never asks for').replace('without my yes','without your yes')}`).join('\n'),
  `Your safety setting. ${safetyLines(f).join(' ').replace(/\bmy\b/g,'your').replace(/For me personally/g,'For you personally')}`,
  '## Change a part','Say any of these to your AI, and it rewrites this page and your steps:',swaps.map(s=>`- ${s}`).join('\n'),
  ...(f.zero?['Held by your $0 cap: anything with a new monthly bill. Raise the cap in your interview to see those choices.']:[]),
  ...(f.inside?['You can forward this page to your IT team: the list under "What never changes" is locked.']:[]),
  `Prices are the vendors' own as of ${CHECKED_ON} and may change; you pay those services directly. Want it done for you? ${one?'Our 30-day plan is $10,000.':'Our 30-day plan is $10,000, and our 90-day plan starts at $25,000.'}`].join('\n\n')+'\n';
}

// Which job runs where. Two columns and short cells, so it reads on a phone. The test row prints only for a buyer who builds
// with code and whose work may live in GitHub.
const jobTable=(f,builds)=>['| The job | Where it runs |','|---|---|',
 '| Needs files on your computer | On your computer, while it is on, awake and the AI app is open |',
 '| Needs no private files, email or records, such as a morning summary of public news | A scheduled task in your AI plan, if your plan has them. Many run with your computer off |',
 '| Uses client, patient, tenant, family, employee, investor or portfolio-company records | Only on your computer or in a tool already approved for them |',
 ...(builds&&usesGitHub(f)&&!f.locked?['| Tests code you are building | GitHub, not your computer |']:[])].join('\n');

// The default for where jobs run, plus only the one swap this buyer can pick. Never a menu of options.
export function runWherePage(f,{builds=false}={}){
 const head=['# Where your jobs run'];
 const plan=f.personal?[]:[planOrKey(f)],approval=[APPROVAL_LINE,`Checked on ${RUN_SOURCES.checked}: ${RUN_SOURCES.claude_tasks}`];
 if(f.runner==='company')head.push('Your jobs run in your company\'s approved tools. Ask your IT team which scheduler they allow, and use the IT request in this kit. Nothing goes to a personal GitHub or Cloudflare account.',...plan,IT_JOB_LINE);
 else if(f.runner==='phone'||f.runner==='chromebook')head.push('Your jobs run as scheduled tasks inside your AI plan. Each result waits in your AI app, so turn on its notification. Nothing needs a computer left on.',
  ...(f.locked?['Regulated and personal records never go into a scheduled task, because it runs in the AI company\'s cloud. Use them only in a tool already approved for them.']:[]),
  APPROVAL_LINE,'To change that setting on a task you already saved, use the Claude website: https://claude.ai/scheduled-task',approval[1],...plan,'Tell your AI: "Set up my scheduled tasks from RUN-WHERE.md."');
 else head.push(jobTable(f,builds),FOLDER_LINE,
  'For a job that runs while you are away, leave the computer plugged in. In the Claude desktop app, turn on "Keep computer awake" in Settings. A closed laptop lid still puts it to sleep.',
  'Tell your AI: "Sort my jobs with the table in RUN-WHERE.md, show me the list, and wait for my yes." After your yes, say: "Set up the jobs on my computer." Night shift is switched on in step A.',
  APPROVAL_LINE,`${approval[1]} and ${RUN_SOURCES.claude_desktop}`,...plan);
 if(f.family==='pe'&&f.runner!=='company')head.push(IT_JOB_LINE);
 if(f.runnerSwap)head.push('## Only if no computer stays on',
  '**About $5 to 12 a month**, from a $20 credit you load once. Jobs run 4 times a day on GitHub\'s runners.',
  '1. Make an account at https://platform.claude.com and add $20 of credit. Leave auto-reload off, so it can never spend more.\n2. Make an API key named "agents". Paste it yourself into your private GitHub repository: Settings, Secrets and variables, Actions, New repository secret, named ANTHROPIC_API_KEY. Never paste it into a chat.\n3. Tell your AI: "Set up my agents from RUN-WHERE.md."',
  'Check the spend once a month.',
  '### For your AI: how to build it','Use the anthropics/claude-code-action GitHub Action on a schedule, with the key read from the ANTHROPIC_API_KEY secret. Read https://code.claude.com/docs/en/github-actions before writing the workflow.',
  `Set a concurrency group so two runs never overlap, \`timeout-minutes\` on the job, and \`--max-turns\` in \`claude_args\`. Do not retry after a spending limit. Email me if a run fails. GitHub's free plan includes a monthly allowance (checked ${RUN_SOURCES.checked}); check ${RUN_SOURCES.github_billing} for today's amount.`);
 else if(f.locked&&f.runner==='computer')head.push('Your records stay on your own computer. They never go to a hosted runner.');
 head.push('Want it done for you? https://wekeepyouspry.com/30-day-ai-implementation or https://wekeepyouspry.com/90-day-ai-engagement',
  'These steps use services run by other companies, on their terms and at their prices. We are not responsible for their changes.');
 return head.join('\n\n')+'\n';
}

// What the kit must never do. An empty list means the kit passes.
export function setupFindings(files,f){
 const out=[],text=n=>String(files[n]||'');
 if(!text('YOUR-SETUP.md'))out.push('YOUR-SETUP.md is missing');
 if(!text('GATHER-FIRST.md'))out.push('GATHER-FIRST.md is missing');
 if(f.locked&&/GitHub's runners|ANTHROPIC_API_KEY/.test(text('RUN-WHERE.md')+text('YOUR-SETUP.md')+text('GATHER-FIRST.md')))out.push('a regulated or personal-records buyer is routed to GitHub runners');
 const table=text('YOUR-SETUP.md').split('\n').filter(l=>/^\| How you take payment \|/.test(l));
 for(const line of table)if(!SWAP_TOOLS.some(t=>line.includes(`| ${t}:`)))out.push('a payment tool has no dated source');
 const aiFiles=Object.keys(files).filter(n=>/(^|\/)(CLAUDE|AGENTS|GEMINI)\.md$|(chatgpt-instructions|gemini-gem)\.txt$/.test(n));
 if(!aiFiles.length)out.push('no AI instruction file found');
 for(const n of aiFiles)for(const want of ['Pace: fast','Pace: step by step','whatever I pick'])if(!text(n).toLowerCase().includes(want.toLowerCase()))out.push(`${n} is missing "${want}"`);
 // One front door, a client-data rule for a regulated buyer, and always one thing the AI can start now. These lines are written by code, never by the Blueprint.
 for(const n of Object.keys(files).filter(n=>/\.(md|mdc|txt)$/.test(n)))if(/your first reply is the OPENING INTERVIEW|first reply is this interview/i.test(text(n)))out.push(`${n} opens a second interview`);
 if(f.regulated&&!text('GATHER-FIRST.md').includes(f.personal?HOUSEHOLD_DATA:CLIENT_DATA))out.push('a regulated buyer has no client-data section in GATHER-FIRST.md');
 if(files['OPEN-WORK.md']!==undefined&&!/\| waits: none$/m.test(text('OPEN-WORK.md')))out.push('every line in OPEN-WORK.md waits on someone');
 return out;
}

// ChatGPT and Gem instruction boxes are short: the same rules in fewer words, keeping the Blueprint's first and SHIP READY lines.
export function compactRules(f,original,max){
 const lines=String(original||'').split('\n'),ship=lines.find(l=>l.startsWith('Done:'))||'';
 const out=[lines[0],
  'Read the top of PLAN.md first (Money, Safety, Pace). No PLAN.md: wait for the start prompt in START-HERE.md or a “Start with” message, then run INTERVIEW-ME.md once, write PLAN.md (numbered steps, each with its proof), show it, then ask for all missing GATHER-FIRST.md items in one message.',
  'Pace: fast = keep going; mark what needs me "waits: you" and do the next step. Pace: step by step = one step, then wait for my yes. "switch to fast" or "switch to step by step" changes it.',
  'Whatever I pick, ask first before: sending, posting, paying, spending money, deleting, filing, changing accounts or access. Never ask for passwords or keys. Stay under the money cap, no auto-reload.',
  ship].filter(Boolean);
 for(const extra of [`Follow the way ticked in YOUR-SETUP.md; "switch ${f.firstJob} to BUY" moves the tick.`,recordsLine(f),lines.find(l=>l.startsWith('Each reply:')),ownComputer(f)?'One heavy job at a time.':''])
  if(extra&&[...out,extra].join('\n').length<max)out.push(extra);
 return out.join('\n')+'\n';
}
