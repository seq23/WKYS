#!/usr/bin/env node
// The build/buy switch in the setup kit: the recommended way is ticked, every listed way has its own steps.
import assert from 'node:assert/strict';
import {pickRows,pickSection,pickList,splitByLabel,priceNote} from '../server/kit-picks.mjs';
import {keepItSafe} from '../server/keep-it-safe.mjs';
import {setupFacts,yourSetupPage,alwaysOn,usesGitHub,gatherItems,runWherePage} from '../server/your-setup.mjs';
import {firstSteps} from '../server/assessment-llm-handoff.mjs';
import {laneAnswers} from '../server/blueprint-lanes.mjs';
import {readFileSync} from 'node:fs';
import {handoffZipFiles,intakeAnswers} from '../server/handoff-zip.mjs';
import {buildV2Answers} from '../server/intake-v2-save.mjs';
import {fixturePublication} from './render-fixture-data.mjs';

const approach=rec=>`BUY: a booking product such as the one you already trial (a consumer plan that may not receive client emails). CONFIGURE: your calendar's own booking page. BUILD: a form that writes to a sheet. HYBRID: your calendar plus one reminder script. RECOMMENDED: ${rec}`;
const TRADE='BUY: cost is a monthly fee; maintenance is the vendor\'s. CONFIGURE: cost is nothing new; maintenance is yours. BUILD: cost is your time; maintenance is yours. HYBRID: cost is a little time; maintenance is shared.';
const approvedWith=rec=>({sections:{
 'Implementation options':[{workflow_id:'W1',approach:approach(rec),tradeoff:TRADE,scope:'',exclusion:''}],
 'Build specifications':[{workflow_id:'W1',system:'Google Calendar and Gmail'}]}});
// A solo service owner, the nearest fixture to a solo fitness coach (there is no coach fixture).
const SOLO={runner:'computer',inside:false,zero:false,locked:false,family:'solo',money:{line:'$0 to $50 a month'}};

assert.deepEqual(Object.keys(splitByLabel(approach('BUILD'))),['BUY','CONFIGURE','BUILD','HYBRID']);
assert.ok(!splitByLabel(approach('BUILD')).HYBRID.includes('RECOMMENDED'),'the recommendation line is not part of an option');

const list=rec=>pickList(pickRows(approvedWith(rec),['W1']),{names:{W1:'Booking'},wfFile:id=>`workflows/${id}-booking.md`}).join('\n\n');
for(const [rec,other] of [['BUILD','BUY'],['BUY','BUILD']]){
 const md=list(rec),[row]=pickRows(approvedWith(rec),['W1']),file=pickSection(row,SOLO);
 assert.match(md,new RegExp(`- \\[x\\] ${rec}, [^\\n]*\\(recommended\\)`),`${rec} is ticked`);
 assert.match(md,new RegExp(`- \\[ \\] ${other}, `),`${other} can be ticked instead`);
 assert.equal((md.match(/- \[x\]/g)||[]).length,1,'exactly one tick');
 assert.match(md,/BUY, buy a ready-made product[^\n]*: cost is a monthly fee/,'each way shows its cost before setup');
 assert.ok(file.includes('switch W1 to ')&&file.includes(`### ${other}:`),'the file says how to switch and has the other way');
}
const [built]=pickRows(approvedWith('BUILD'),['W1']),[bought]=pickRows(approvedWith('BUY'),['W1']);
const part=(text,way)=>text.split('\n### ').find(x=>x.startsWith(`${way}:`))||'';
const toBuy=part(pickSection(built,SOLO),'BUY'),toBuild=part(pickSection(bought,SOLO),'BUILD');
assert.match(toBuy,/Pick the product/);
assert.match(toBuy,/pay on the maker's own site/);
assert.match(toBuy,/Google Calendar and Gmail/,'BUY connects to what the job uses');
assert.match(toBuy,/consumer plan that may not receive client emails/,'the Blueprint\'s own reservation is shown');
assert.match(toBuy,/cost is a monthly fee/);
assert.match(toBuild,/Build W1 the BUILD way/);
assert.match(toBuild,/free tools you already have/);
assert.doesNotMatch(toBuild,/Pick the product/,'build steps are not buy steps');
assert.match(part(pickSection(built,SOLO),'BUILD'),/Steps, settings and prompts/,'the recommended way points at the Blueprint steps');
assert.match(pickSection(built,SOLO),/Never paste one into your AI/);

// The floor on every way, by buyer.
assert.match(pickSection(built,{...SOLO,locked:true}),/data terms/);
assert.match(pickSection(built,{...SOLO,inside:true}),/Ask IT first/);
assert.match(pickSection(built,{...SOLO,family:'technology'}),/single sign-on/);
assert.match(pickSection(built,{...SOLO,family:'ai_leader'}),/which model reads it/);

// A thin Blueprint row keeps its own text and a checklist, and offers no tick.
const [thin]=pickRows({sections:{'Implementation options':[{workflow_id:'W1',approach:'Use your calendar.',tradeoff:'Little to keep up.'}]}},['W1']);
assert.match(pickSection(thin,SOLO),/Use your calendar\./);
assert.match(pickSection(thin,SOLO),/do this next/);
assert.deepEqual(pickList([thin],{names:{W1:'Booking'},wfFile:()=>''}),[]);

const noCap=pickSection(thin,{...SOLO,money:{id:'suggest',line:'Not set yet: suggest one for me.'}});
assert.match(noCap,/Set a monthly spend cap before you buy anything/);
assert.doesNotMatch(noCap,/spend cap: Not set/,'no doubled colon when no cap was given');

// In a whole kit: the tick list, the section in each workflow file, and the rule the AI reads.
const {data:approved,answers}=await fixturePublication();
approved.sections['Implementation options']=approved.sections['Implementation options'].map(r=>({...r,approach:approach('BUILD'),tradeoff:TRADE}));
const kit=handoffZipFiles(approved,answers,{preparedFor:'Sample'}),files=kit.files;
assert.ok(kit.workflowIds.length>0);
assert.match(files['YOUR-SETUP.md'],/## Build or buy: your pick for each job/);
for(const id of kit.workflowIds){
 const name=Object.keys(files).find(f=>f.startsWith(`workflows/${id}-`));
 assert.ok(files[name].indexOf('## Which way you do this')>0&&files[name].indexOf('## Which way you do this')<files[name].indexOf('## Steps, settings and prompts'),`${name} has the switch above its steps`);
 assert.ok(files['YOUR-SETUP.md'].includes(name),`YOUR-SETUP points at ${name}`);
}
const file=end=>files[Object.keys(files).find(f=>f.endsWith(end))];
assert.match(file('/AGENTS.md'),/switch W1 to BUY/);
assert.match(file('/CLAUDE.md'),/switch W1 to BUY/);
assert.match(file('/chatgpt-instructions.txt'),/YOUR-SETUP.md/);
// The setup pages match what ships: what they say about a dashboard and GitHub follows this buyer.
const kitFor=extra=>handoffZipFiles(approved,{...answers,...extra},{preparedFor:'Sample'}).files;
const noPage={daily_how:['morning_email'],dash_home:'email_only'};
const mail=kitFor(noPage);
assert.ok(!mail['dashboard/SETUP.md'],'fixture: this buyer gets no dashboard');
assert.doesNotMatch(mail['YOUR-SETUP.md'],/household records/,'a business buyer is never told their records are household records');
assert.match(mail['YOUR-SETUP.md'],/One email each morning/);
assert.match(mail['GATHER-FIRST.md'],/holds your private files/,'the GitHub step is in the gather list without a dashboard');
assert.match(mail['GATHER-FIRST.md'],/A GitHub account, to hold your private files \|/,'the GitHub account is in the sign-up table without a dashboard');
const ventures={buyer_family:'multi_venture',mv1:[{nick:'Studio'},{nick:'Shop'}],daily_how:['own_site']};
assert.ok(kitFor(ventures)['dashboard/SETUP.md'],'the venture kit with a page ships the dashboard');
assert.match(kitFor(ventures)['YOUR-SETUP.md'],/On the dashboard/);
assert.doesNotMatch(kitFor({...ventures,...noPage})['YOUR-SETUP.md'],/On the dashboard/,'no dashboard, no dashboard instructions');
const home=kitFor({buyer_family:'individual',automation_scope:'personal'});
assert.doesNotMatch(home['YOUR-SETUP.md'],/folders in GitHub/,'personal records are never routed to GitHub');
assert.doesNotMatch(home['GATHER-FIRST.md'],/A GitHub account/,'a personal buyer is not asked to open a GitHub account');

// The stored shape, as production saves it: a summary on top, the fields the buyer filled in under v2.
const owner=JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-owner-v2.json',import.meta.url),'utf8'));
const save=over=>buildV2Answers({answers:{intake_version:2,v2:{...owner.v2,...over}},submit:false});
const storedKit=over=>handoffZipFiles(approved,save(over),{preparedFor:'Sample'}).files;
const onlyPhone={device:'phone',dash_home:'you_decide'};
assert.equal(save(onlyPhone).device,undefined,'premise: the stored top level carries no device');
const phone=storedKit(onlyPhone);
assert.ok(!Object.keys(phone).some(f=>f.startsWith('dashboard/')),'a phone-only buyer gets no dashboard files');
assert.match(phone['START-HERE.md'],/On your phone or tablet, download your setup kit/,'a phone-only buyer gets phone steps');
const mac=storedKit({device:'mac',dash_home:'new_domain'});
assert.ok(mac['dashboard/SETUP.md'],'a computer buyer who picked a web address gets the dashboard files');
assert.match(mac['START-HERE.md'],/Mac: double-click the zip/);
const health=storedKit({c7b:['hipaa']});
assert.match(health[Object.keys(health).find(f=>f.endsWith('/AGENTS.md'))],/Client records: keep them on my computer/,'a health-records buyer gets the client-records rule');
assert.match(health[Object.keys(health).find(f=>f.endsWith('/AGENTS.md'))],/send only the columns the job needs, never card, bank, tax or ID numbers/,'the rule names the columns, not masking');
const healthText=Object.values(health).filter(v=>typeof v==='string').join('\n');
assert.match(healthText,/Where a real record is needed and your data rules allow it, send only the columns the job needs/);
assert.doesNotMatch(healthText,/mask names|names and numbers masked/i,'a name taken out never makes a record safe to paste');
assert.deepEqual(JSON.parse(phone['your-answers.json']),JSON.parse(JSON.stringify(save(onlyPhone))),'the answers file is the stored intake, unchanged');
const sides={cb1_business:'Shop',i2_computer:'mac',i_bills:['rent'],cb1_personal:['home'],daily_how_personal:['text'],c11_personal:'x'};
assert.deepEqual(Object.keys(intakeAnswers({v2:sides},'business')).sort(),['cb1_business','i2_computer','v2'],'a business kit takes no personal answer');
// One AI for the whole kit: the plan the Blueprint prices, else the one its workflows run on. Top and workflows agree.
const seats=[{usd_month:80,product:'4 ChatGPT Business seats at $20 each'}];
const pricedAi=setupFacts({device:'phone'},{newTools:seats,workflowTools:['Claude']});
assert.equal(pricedAi.ai.name,'ChatGPT Business','the priced plan wins over a workflow tool name');
assert.equal(pricedAi.newCost,80,'one monthly cost: no $20 Claude added beside a priced plan');
assert.equal(setupFacts({},{workflowTools:['ChatGPT']}).ai.name,'ChatGPT','unpriced: the AI the workflows run on');
assert.equal(setupFacts({},{}).ai.name,'Claude');
const onWorkspace=setupFacts({c9:'google',c8:['chatgpt_plus']},{workflowTools:['Gmail, Gemini in your Google Workspace plan']});
assert.deepEqual([onWorkspace.ai.name,onWorkspace.ai.have,onWorkspace.newCost],['Gemini',true,0],'Gemini that comes with their Workspace is not a new cost');
const invWf=approved.sections['Workflow inventory'][0].workflow_id;
const pricedKit=handoffZipFiles({...approved,sections:{...approved.sections,'Cost assumptions':[{workflow_id:invWf,recurring_cost:'USD 80 a month: 4 ChatGPT Business seats at $20 each, source E1'}]}},save(onlyPhone),{preparedFor:'Sample'}).files;
const top=pricedKit['YOUR-SETUP.md'];
assert.match(top,/ChatGPT Business, 4 seats/,'the top of the kit names the priced AI');
assert.ok(top.includes('$80')&&!/Claude (?:Pro )?(?:about )?\$20|\$20 a month/.test(top),'the top shows the Blueprint\'s one cost');

// A company employee is never told to connect their own email.
const employee=setupFacts({},{inside:true,family:'individual'});
assert.deepEqual(employee.sides.map(x=>x[0]),['company']);
assert.ok(!/For you personally|your real email/i.test(yourSetupPage(employee,{})),'no personal connect line inside a company');

// The first step is short steps, without the dated opening.
const dated=firstSteps('Operations (weeks 1-2): Do nothing new over Christmas. Open the calendar. Turn on the booking page.',{holidays:[{moves:'Do nothing new over Christmas',live:''}]});
assert.deepEqual(dated,{steps:['Open the calendar.','Turn on the booking page.'],dated:true});

// Phone only: records stay in approved tools, never "on your computer".
const phoneRegulated=setupFacts({device:'phone',c7b:['hipaa']},{});
assert.equal(phoneRegulated.phone,true,'premise');
assert.match(alwaysOn(phoneRegulated).at(-1),/approved for them/);
assert.ok(!/computer/i.test(alwaysOn(phoneRegulated).at(-1)));
// The spend cap line points at no file the kit does not create, and says what to do before a cap exists.
const capRule=alwaysOn(phoneRegulated).find(x=>/spend cap/.test(x));
assert.doesNotMatch(capRule,/PLAN\.md/);
assert.match(capRule,/until one is set, buy nothing new/);
const phoneBuild=part(pickSection(bought,phoneRegulated),'BUILD');
assert.match(phoneBuild,/scheduled tasks in your AI plan/,'a phone-only owner builds in the AI plan');
assert.doesNotMatch(phoneBuild,/your own computer/);
assert.match(phoneBuild,/You can build on your phone/);
assert.doesNotMatch(phoneBuild,/on a computer/,'no computer advice for a phone-only owner');

// Phone only: the steps never ask about a computer, and day one names the kit's one AI, not a choice of three.
assert.match(phone['START-HERE.md'],/turn on night shift/,'premise: the night-shift line is in this kit');
const phoneText=Object.values(phone).filter(v=>typeof v==='string').join('\n');
assert.match(phoneText,/Which phone or tablet are you on/,'the coach asks a phone owner about the phone');
assert.doesNotMatch(phoneText,/Which computer are you on/);
assert.doesNotMatch(phone['START-HERE.md'],/computer stays on/,'a phone-only owner is not told about a computer left on');
assert.match(phone['START-HERE.md'],/your AI \((Claude|ChatGPT|Gemini) at [a-z.]+\)/,'day one names one AI and where it is');
assert.doesNotMatch(phoneText,/ChatGPT, Claude or Gemini\)/);
assert.match(mac['START-HERE.md'],/computer stays on/,'a computer owner is still told night shift needs a computer left on');

// A title or initial is not the end of a step.
assert.deepEqual(firstSteps('Call Dr. Lee. Block Martin Luther King Jr. Day. Open the calendar.',{}).steps,['Call Dr. Lee.','Block Martin Luther King Jr. Day.','Open the calendar.']);

// A division head's roll-out order is in YOUR-SETUP, not only rollout.md.
const ordered=handoffZipFiles({...approved,sections:{...approved.sections,'For your situation':[{kind:'unit_sequencing',title:'Texas plant first',body:'Texas plant first, then Georgia and Ohio.'}]}},save(onlyPhone),{preparedFor:'Sample'}).files;
assert.match(ordered['YOUR-SETUP.md'],/## Team roll-out order[\s\S]*then Georgia and Ohio/);

// A combined buyer's business answers carry no personal answer, at any depth.
const mixed={device:'mac',v2:{cb1_business:'Shop',cb1_personal:['MARK-PERSONAL'],daily_how_personal:['MARK-PERSONAL'],c11_personal:'MARK-PERSONAL',suggested:['cb1_personal'],items:[{lane:'personal',text:'MARK-PERSONAL'},{lane:'business',text:'kept'}]},cb1_personal:'MARK-PERSONAL'};
const business=JSON.stringify(laneAnswers(mixed,'business'));
assert.ok(business.includes('Shop')&&business.includes('kept'),'business answers stay');
assert.ok(!/MARK-PERSONAL|cb1_personal|daily_how_personal|c11_personal/.test(business),'no personal answer in the business kit');

// A cost the Blueprint left unverified is filled from the dated tool list, or explained.
assert.match(priceNote('cost is a written quote from ServiceTitan, not yet verified'),/From our dated tool list\. .*written quote/);
assert.match(priceNote('cost is a vendor quote not yet verified'),/Nobody has confirmed this price/);
assert.equal(priceNote('cost is a monthly fee'),'');
// The tool list holds names that are also everyday words; a cost sentence that only uses the word prints no price for them.
for(const plain of ['cost of a front desk tool is not yet verified. Later phases add more','cost is not yet verified for Kitchenware'])
 assert.match(priceNote(plain),/^Nobody has confirmed this price/,plain);
assert.match(priceNote('cost of a Squarespace plan is not yet verified'),/Squarespace Core/);
assert.doesNotMatch(priceNote('cost of a Squarespace plan is not yet verified'),/Square Plus/,'Squarespace is not Square');
assert.match(priceNote('cost of Square is not yet verified'),/^From our dated tool list\. .*Square/);
console.log('kit your-setup switch: ok');

// Phone-only owner: the website row never sends them to a host they cannot set up from a phone.
const phoneSite=setupFacts({device:'phone',site_has:'yes',site_url:'https://example.com'},{});
const phoneSitePage=yourSetupPage(phoneSite,{});
if(phoneSite.site){
 assert.doesNotMatch(phoneSitePage,/\| Your website \| Cloudflare Pages/,'a phone-only owner is not put on Cloudflare Pages');
 assert.doesNotMatch(phoneSitePage,/Move my website/,'no website move offered on a phone');
}
const phoneWants=yourSetupPage(setupFacts({device:'phone',site_has:'want'},{}),{});
assert.doesNotMatch(phoneWants,/\| Your website \| Cloudflare Pages/,'a phone-only owner who wants a site gets a phone builder');
assert.match(phoneWants,/\| Your website \| A site builder with a phone app/);
// Inside a company, records stay in company tools, never "on my computer".
const insideRec=alwaysOn(setupFacts({},{inside:true})).at(-1);
assert.match(insideRec,/company's approved tools/);
assert.doesNotMatch(insideRec,/computer/);
// A portfolio company's files stay in the company's system: no GitHub step and no GitHub folder for a PE buyer.
const peSetup=setupFacts({c9:'microsoft'},{family:'pe'});
assert.equal(usesGitHub(peSetup),false);
assert.ok(!gatherItems(peSetup).some(i=>/GitHub/.test(JSON.stringify(i))),'a PE buyer is not asked to open a GitHub account');
assert.match(yourSetupPage(peSetup),/The company's SharePoint or OneDrive, on a company account/);
assert.doesNotMatch(yourSetupPage(peSetup),/GitHub/);
assert.doesNotMatch(runWherePage(peSetup),/GitHub/,'company jobs are not moved to a personal hosted runner');
assert.match(yourSetupPage(setupFacts({},{family:'solo'})),/Private folders in GitHub/,'a solo business still keeps its folders in GitHub');
console.log('kit phone-site and company-records checks pass');
// A connected mailbox hands the AI every message in it, so a buyer whose rule keeps fund and LP information out of AI is
// never told to connect one (buyer read pe-3, item 5).
const peBuyer=JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-pe-v2.json',import.meta.url),'utf8'));
// Through the real kit, on the stored answers: GATHER-FIRST is the page that told a fund partner to connect their mailbox.
const peGather=fundRule=>{const files=handoffZipFiles(approved,buildV2Answers({answers:{intake_version:2,v2:{...peBuyer.v2,c9:'microsoft',c7a:{...peBuyer.v2.c7a,fund_lp:fundRule,customer_records:'fine'}}},submit:false}),{preparedFor:'Sample'}).files;return files[Object.keys(files).find(f=>f.endsWith('GATHER-FIRST.md'))];};
assert.doesNotMatch(peGather('never'),/Connect Microsoft email/,'no mailbox is connected when fund and LP information never goes into AI');
assert.match(peGather('never'),/Do not connect it to your email.*fund and LP mail/);
assert.match(peGather('fine'),/Connect Microsoft email/,'without that rule the mailbox is still offered');
console.log('kit fund-mail check passes');

// One safety setting (27 Dec 2026): a Balanced intake read "maximum protection" in KEEP-IT-SAFE, YOUR-SETUP and the AI files,
// because a company or regulated buyer was quietly moved up while the Blueprint's security table printed the intake's pick.
const SETTING={strict:'strict',balanced:'balanced',convenience:'convenience-first'};
for(const [pick,name] of Object.entries(SETTING)){
 const kit=handoffZipFiles(approved,buildV2Answers({answers:{intake_version:2,v2:{...peBuyer.v2,security_level:pick}},submit:false}),{preparedFor:'Sample'}).files;
 const read=end=>kit[Object.keys(kit).find(f=>f.endsWith(end))];
 // Both a company (PE) buyer and the checklist built straight from the same answers.
 const safe=keepItSafe(setupFacts({...peBuyer.v2,security_level:pick},{inside:true,family:'pe'})).file;
 assert.match(safe,new RegExp(`Your safety choice: ${name}\\.`),pick+': KEEP-IT-SAFE names the intake pick, a company buyer too');
 for(const end of ['YOUR-SETUP.md','AGENTS.md','CLAUDE.md','GEMINI.md']){
  const said=[...read(end).matchAll(/For (?:my company|my business|your company|your business): ([a-z-]+(?: protection| and practical)?):/g)].map(m=>m[1]);
  assert.ok(said.length,`${pick}: ${end} states the setting`);
  assert.deepEqual([...new Set(said)],[name],`${pick}: ${end} names one setting, the intake's`);
 }
}
console.log('kit one-safety-setting check passes');

// 29 Dec 2026: a household has no inbound replies to speed up, so it is never offered the paid faster-replies change.
{const mac={device:'mac',i2_computer:'mac',budget:'some'};
 const home=setupFacts({...mac,c1:'individual'},{lane:'personal',family:'personal'}),biz=setupFacts(mac,{family:'solo'});
 assert.doesNotMatch(yourSetupPage(home,{}),/Fast replies/);
 assert.match(yourSetupPage(biz,{}),/Fast replies/,'a business on its own computer keeps the offer');
 console.log('kit fast-replies check passes');}
// A buyer who starts from a setup guide pastes its "Start with" message, not the start prompt: both start the work.
{const {ruleBlock,compactRules,setupFacts}=await import('../server/your-setup.mjs'),f=setupFacts({},{inside:true});
 assert.match([ruleBlock(f)].flat().join('\n'),/start prompt from START-HERE\.md or a setup guide\u2019s \u201cStart with\u201d message/,'full rules accept the guide message');
 assert.match(compactRules(f,'Rules\nDone: it works.',8000),/wait for the start prompt in START-HERE\.md or a \u201cStart with\u201d message/,'compact rules accept the guide message');}

