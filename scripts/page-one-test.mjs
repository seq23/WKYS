// Page 1's facts in code (design v7 C1 to C4, PD14, PD15, PD90, PD142): ranking, capacity, the tiles and the Blueprint
// ID, all from the buyer's own answers.
import assert from 'node:assert/strict';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {cardScore,rankCards,capacity,pageOneFacts,pageOneFindings,EMERGENCY_LINE,HIRE_HOURS} from '../server/blueprint-plan.mjs';
import {newBlueprintId,BLUEPRINT_ID_RE,planFacts} from '../server/plan-facts.mjs';
import {moneyKeep} from '../server/money-keep.mjs';
import {setupTime} from '../server/setup-time.mjs';
import {line} from '../server/line-sets.mjs';
import {pageOneFor,pageOneTiles,pageOneLines,setupFor,freedHours} from '../server/blueprint-plan.mjs';
import {fixturePublication,fixtureAnswers} from './render-fixture-data.mjs';
import {volumeText} from './volume-text.mjs';
import {workflowRanking} from '../server/decided-facts.mjs';
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {BUYER_FIXTURES,fixtureKits} from './kit-fixture-kits.mjs';

const card=(id,o={})=>({id,name:'Card '+id,freq_n:10,freq_per:'week',minutes:'15',...o});
// C1: value is the larger of win and risk, never their product; it changes rank only.
assert.equal(cardScore({c1:'owner'},card('a',{win:'win_work',mistake:'legal'})).value,1.5);
assert.equal(cardScore({c1:'owner'},card('a',{win:'time_only',mistake:'money'})).value,1.25);
// Half a day and a full day count (240, 480 minutes).
assert.equal(cardScore({c1:'owner'},card('a',{freq_n:1,minutes:'half_day'})).hours,4);
assert.equal(cardScore({c1:'owner'},card('a',{freq_n:1,minutes:'full_day'})).hours,8);
// A seasonal card ranks on its peak week, never averaged across 52 weeks.
const peak=cardScore({c1:'owner'},card('a',{freq_per:'seasonal',freq_n:300,peak_weeks:'15 Jan–15 Apr',peak_runs:36,minutes:'15'}));
assert.equal(peak.hours,9);assert.equal(peak.seasonal,true);
// Goal fit: +0.25 per goal served, at most 2; doable 0.85 for different-every-time work.
assert.equal(cardScore({c1:'owner',c4_goals:['g1','g2']},card('a',{goals:['g1','g2']})).goal_fit,1.5);
assert.equal(cardScore({c1:'owner'},card('a',{variation:'different'})).doable,0.85);

// C2: the forced-in set. The starred card and one card per venture always make the 15.
const many=Array.from({length:20},(_,i)=>card('w'+i,{freq_n:40-i,venture:i<19?'Bakery':'Studio'}));
const mv=rankCards({c1:'multi_venture',wf:many,star:'w18'});
assert.equal(mv.full.length,15);
assert.ok(mv.full.some(r=>r.id==='w18'&&r.forced.includes('starred')),'the starred card is forced in');
assert.ok(mv.full.some(r=>r.venture==='Studio'),'every venture gets a card');
assert.equal(new Set([...mv.full,...mv.rest].map(r=>r.id)).size,20,'each card is counted once');
assert.equal(mv.hours_week.business,Math.round([...mv.full,...mv.rest].reduce((a,r)=>a+r.hours,0)*10)/10,'hours are summed once per card');
assert.equal(typeof mv.next_by_venture.Bakery,'string','each venture shows its next card');
// Divisions: one card per unit.
const div=rankCards({c1:'division',wf:[...Array.from({length:16},(_,i)=>card('d'+i,{freq_n:50-i,unit:'North'})),card('s1',{freq_n:1,unit:'South'})]});
assert.ok(div.full.some(r=>r.unit==='South'),'a unit with a workflow is never left out');
// CB3 = both: at least one personal and one business card.
const cb=rankCards({c1:'combined',cb3:'both',wf:[...Array.from({length:16},(_,i)=>card('b'+i,{freq_n:50-i,lane:'business'})),card('p1',{freq_n:1,lane:'personal'})]});
assert.ok(cb.full.some(r=>r.lane==='personal'));
// More forced cards than 15: the buyer's own order wins.
const moved=Array.from({length:18},(_,i)=>card('m'+i,{freq_n:i+1}));
const own=rankCards({c1:'owner',wf:moved,order:moved.map(w=>w.id)});
assert.deepEqual(own.full.map(r=>r.id),moved.slice(0,15).map(w=>w.id));

// PD14 / PD90 capacity. A role-limited pack converts only the capacity role's freed hours, capped.
const hvac={c1:'owner',c1b:'home_services',hs_csrs:3,time_back:['grow'],wf:[card('calls',{freq_n:60,minutes:'5',who_role:'csr'}),card('quotes',{freq_n:10,minutes:'30',who:'CSR'})]};
const hc=capacity(hvac,rankCards(hvac));
assert.equal(hc.role_hours_week,5,'only the csr card counts (a free-text who never counts)');
// P2e every-unit cap: home services states no call volume, so tile 1 is hours only, with the reason kept for the page.
assert.equal(hc.units,null);assert.equal(hc.line,null);assert.match(hc.volume_note,/never counts more than you handle today/);
assert.doesNotMatch(pageOneFacts({answers:hvac}).tiles.tile1,/more booked calls/);assert.equal(pageOneFacts({answers:hvac}).tiles.volume_note,hc.volume_note);
// Hours back are what the plan aims for, never a promise the buyer already has them.
assert.match(pageOneFacts({answers:hvac}).tiles.tile1,/is the aim, to put toward /);
// A role-limited pack with a stated volume converts only the capacity role's freed hours, capped at what it handles today.
const pma={c1:'owner',c1b:'property_mgmt',pm_managers:'2',pm_doors:'500_2000',time_back:['grow'],wf:[card('calls',{freq_n:60,minutes:'5',who_role:'property_manager'}),card('quotes',{freq_n:10,minutes:'30',who:'PM'})]};
const pc=capacity(pma,rankCards(pma));
assert.equal(pc.role_hours_week,5,'only the property-manager card counts (a free-text who never counts)');
assert.equal(pc.units,60);assert.ok(pc.units*5<=pc.role_hours_week*60,'N x minutes per unit never exceeds the freed hours');
assert.match(pc.line,/about 60 more doors a week/);
// MUTATION TARGET: tile 1 never counts more added units a week than the buyer handles today (100 doors = 23 a week).
const pcap=capacity({...pma,pm_doors:'100_500'});assert.equal(pcap.units,Math.floor(100*12/52));
assert.match(pcap.line,/no more than you handle today \(you said 100 to 500 doors you manage\)/);
assert.equal(capacity({...pma,pm_doors:'lt100'}).line,null,'a band starting at 0 gives no count');assert.match(capacity({...pma,pm_doors:'lt100'}).volume_note,/starts at 0/);
// No capacity-role count: hours only.
assert.equal(capacity({...pma,pm_managers:undefined}).line,null);
// MUTATION TARGET: a physical-limit trade never gets a unit or dollar line from freed hours.
const marina={c1:'owner',c1b:'other',time_back:['family'],trade:{constraint:'physical',physical_noun:'slips',unit_noun:'slip rentals',capacity_roles:['office']},wf:[card('renewals',{freq_n:40,minutes:'15',who_role:'office'})]};
const mc=capacity(marina,rankCards(marina));
assert.equal(mc.units,null,'no unit count for a physical limit');
assert.equal(mc.line,'Your limit is slips, not time; the hours go to family and life','the time_back pick prints as words, never its option id');
const mp=pageOneFacts({answers:marina});
assert.doesNotMatch(mp.tiles.tile1,/more slip/,'tile 1 prints hours only');
assert.equal(mp.tiles.limit_line,mc.line);
const demand=capacity({...marina,trade:{...marina.trade,constraint:'demand'}});
assert.match(demand.line,/^Your limit is customer demand, not time/);
// Solo: "more clients" only with hours per client a month.
const solo={c1:'solo',c1b:'pro_services',wf:[card('s',{freq_n:20,minutes:'30',who_role:'owner'})]};
assert.equal(capacity(solo).line,null);assert.match(capacity({...solo,s2:'16_30',hours_per_client_month:4}).line,/more clients a month/);
assert.equal(capacity({...solo,hours_per_client_month:4}).line,null,'no active-client count: hours only');

// C4 tile 2: hire cards count only at 20+ freed role hours; below, the tile carries overtime, outside and c21 only.
const low={c1:'owner',c1b:'home_services',hs_csrs:1,c13:'h3',wf:[card('h',{freq_n:20,minutes:'15',who_role:'csr',otherwise:'hire'})]};
const lp=pageOneFacts({answers:low});
assert.ok(capacity(low).role_hours_week<HIRE_HOURS);assert.equal(lp.tiles.tile2.kind,'time_value','a hire card under 20 hours adds no hire dollars');
assert.equal(lp.tiles.tile2.label,'time value, not cash');
const high={...low,wf:[card('h',{freq_n:100,minutes:'15',who_role:'csr',otherwise:'hire'})]};
assert.equal(pageOneFacts({answers:high}).tiles.tile2.kind,'hard_lever');
// Page 1's dollars count the share of hours Costs and capacity counts in its base case (50%), never all of them (paid TEST
// run 19 Dec 2026: page 1 said $110,292 a year while Costs and capacity counted half the hours, $4,596 a month).
{const base=calculateFinancialModel({finance_total_hours_week:'25',finance_eligible_hours_week:'25',finance_hourly_value_usd:'50',finance_setup_usd:'0',finance_recurring_usd:'0',finance_avoidable_cash_month_usd:'0'}).scenarios.find(s=>s.name==='base');
 assert.equal(pageOneFacts({answers:high}).tiles.tile2.usd_year,Math.round(base.annual_capacity_value_cents/100),'page 1 time value = the money section\'s base case for the same hours and rate');
 assert.match(pageOneTiles(pageOneFacts({answers:high}))[1].text,/counting half (the|those) hours/,'page 1 says it counts half');}
// The dollars come from the hours as the plan adds them (4.75 at $85 is $10,500 a year), never from the tile's one-decimal
// 4.8 h (solo read 17: "About $10,608 a year" against $875 a month).
{const paid={...solo,c13_exact:'85'};const p=pageOneFacts({answers:paid,freed:4.75});
 assert.equal(p.tiles.tile2.kind,'time_value');assert.equal(p.tiles.tile2.usd_year,10500);}
// Individuals: no dollars on page 1. A solo with no rate given: no dollar value.
const ind=pageOneFacts({answers:{c1:'individual',wf:[card('i',{freq_n:7,minutes:'15'})]}});
assert.equal(ind.tiles.tile2.usd_year,null);
assert.equal(pageOneFacts({answers:{...solo,c13:'not_sure'}}).tiles.tile2.usd_year,null);
// Personal items never print on page 1 for a non-individual buyer.
const mixed=pageOneFacts({answers:{c1:'combined',wf:[card('b',{lane:'business'}),card('p',{lane:'personal',freq_n:99})]}});
assert.deepEqual(mixed.cards,['b']);
// Page 1 carries the money line, the new spend beside it, the setup line, the one call and the Blueprint ID.
const champ={c1:'champion',ch3:'VP Operations',wf:[card('c')],c21:[{tool:'Loom',usd:'15'}]};
const money=moneyKeep({answers:champ,new_tools:[{product:'Claude Team',usd_month:25}]});
const setup=setupTime({type:'champion',cards:[{complexity:'standard'}]});
const id=newBlueprintId();
const p1=pageOneFacts({answers:champ,money,setup,new_tools:[{product:'Claude Team',usd_month:25}],blueprint_id:id});
assert.equal(p1.money_line,'Money you can stop spending: about $180/yr, from your own answers.');
assert.equal(p1.new_spend_line,'New monthly spend in this plan: $25');
assert.equal(p1.setup_line,setup.line);assert.equal(p1.one_call.role,'VP Operations');
assert.equal(p1.options_line,'1 new tool, about $25 a month; everything else uses what you already pay for.');
assert.equal(p1.blueprint_id,id);
assert.equal(planFacts({},champ,[],'2026-12-14',p1).page_one.blueprint_id,id,'the writer gets page 1 from the facts sheet');
// The built page 1 passes its own bans; payback, ROI and savings promises are refused.
assert.deepEqual(pageOneFindings(Object.values(p1).flat().map(v=>typeof v==='object'?JSON.stringify(v):String(v)).join('\n')),[]);
for(const bad of ['Pays back in 4 weeks','Fee covered by freed time','ROI 300%','It pays for itself','save $4,000','EBITDA lift','You\'ll save $2,000'])assert.ok(pageOneFindings(bad).length,`refused: ${bad}`);

// PD142: the Blueprint ID is random and order-specific, never derived from content.
assert.match(id,BLUEPRINT_ID_RE);
const ids=new Set(Array.from({length:2000},()=>newBlueprintId()));assert.equal(ids.size,2000,'no repeats');
assert.equal(newBlueprintId(n=>new Uint8Array(n).fill(0)),'BP-2222-2222-2222','built only from the random source given');

// The emergency line is the one pinned R5 line, from the one source.
assert.equal(EMERGENCY_LINE,line('r5_gas_co_line'));
// C4 in the real volume: page 1 ("Your plan on one page") prints the three tiles from the order's own answers: hours back
// toward time_back, the cost the buyer would otherwise spend, and card 1's tracked number; never a banned money phrase.
{const {pub,answers}=await fixturePublication(),v=await volumeText(pub,answers),p=pageOneFor(answers,pub.export_json.sections);
 const start=v.blueprint.indexOf('This plan begins with what you already have'),page1=v.blueprint.slice(start,v.blueprint.indexOf('First five weeks',start));
 assert.ok(start>=0&&page1.length>0,'page 1 found');
 assert.ok(page1.includes(`${p.tiles.hours_week} h a week back`)&&page1.includes('put toward growing the business'),'tile 1: hours back toward time_back');
 assert.equal(p.tiles.tile2.kind,'hard_lever');assert.ok(page1.includes('$'+p.tiles.tile2.usd_year.toLocaleString('en-US')+' a year you would otherwise spend'),'tile 2: the hard lever in dollars a year');
 assert.equal(p.tiles.tile2.usd_year,Math.round((6+4)*80*52*0.5),'tile 2 = (overtime 6 h + outside 4 h) x the band midpoint x 52, half counted as in the money section base case');
 assert.ok(page1.includes('Invoices out by Friday: your week-1 count'),'tile 3: card 1\'s tracked number and target');
 assert.deepEqual(pageOneFindings(page1),[],'no banned page-1 phrase');}
// Her words (27 Dec 2026): page 1 opens on the ready line, for every buyer type, before the ID and the tiles.
{const want="You're ready to start. This plan begins with what you already have.";
 for(const name of BUYER_FIXTURES){const k=await fixtureKits(name,{n:4});
  const html=blueprintVolumes(k.approved,{answers:k.answers,preparedFor:'Fixture (TEST)'}).blueprint.html;
  const first=html.match(/<h1>Your plan on one page<\/h1>\s*<p[^>]*>([\s\S]*?)<\/p>/)?.[1].replaceAll('&#39;',"'");
  assert.equal(first,want,`${name}: page 1 does not open on the ready line`);
  // The closing notice stays with page 1: after a long table it can print on a sheet of its own.
  const exec=html.slice(html.indexOf('<h1>Your plan on one page</h1>'),html.indexOf('</section>',html.indexOf('<h1>Your plan on one page</h1>')));
  const notice=exec.indexOf('class="callout r4b"'),table=exec.indexOf('<table class="fields"');
  assert.ok(notice>0&&table>0&&notice<table,`${name}: the AI notice prints after the long table`);}}
// Each tile 2 case reads as what it is: no rate gives no dollars; time value says "not cash".
{const base={...fixtureAnswers.v2};
 const t2=v2=>pageOneTiles(pageOneFor({v2},{}))[1].text;
 assert.match(t2({...base,wf:base.wf.map(w=>({...w,otherwise:undefined}))}),/time value, not cash/);
 assert.match(t2({...base,c1:'owner',o1_size:'1',c13:undefined,wf:base.wf.map(w=>({...w,otherwise:undefined}))}),/No dollar figure|time value, not cash/);
 assert.equal(pageOneFor({},{}),null,'no v7 answers: no page-1 tiles invented');}
// C4's other lines in the real volume, in order: options, money (with the new spend beside it), setup time and the one
// call, each a code fact from the order; dollars only from the buyer's own figures.
{const {pub,answers}=await fixturePublication(),v=await volumeText(pub,answers),p=pageOneFor(answers,pub.export_json.sections);
 const start=v.blueprint.indexOf('This plan begins with what you already have'),page1=v.blueprint.slice(start,v.blueprint.indexOf('First five weeks',start));
 const lines=pageOneLines(p);assert.deepEqual(lines.map(l=>l.label),['Options','Money','Setup time','The one call']);
 let at=0;for(const l of lines){const i=page1.indexOf(l.text,at);assert.ok(i>=at,`page 1 prints the ${l.label} line in order: ${l.text}`);at=i;}
 assert.equal(p.setup_line,setupFor(answers.v2,p.cards.length).line,'the setup line is the order\'s own computed setup time');
 assert.match(p.setup_line,/about \d+ hours of work, across 1 to 2 days/);
 assert.ok(lines[1].text.includes(p.money_line.replace(/\.$/,''))&&lines[1].text.includes(p.new_spend_line),'money line with the new spend beside it');
 assert.doesNotMatch(lines[1].text,/\$(?!0\b)\d/,'no dollar figure when the buyer named no cost to cut (new spend $0 aside)');
 assert.ok(lines[3].text.includes(answers.v2.wf.find(w=>w.id===p.cards[0]).name),'the one call names card 1 in the buyer\'s own words');
 assert.deepEqual(pageOneFindings(page1),[],'no banned page-1 phrase');}
// The setup line follows the order: a setter who is not the owner adds the pre-check, a site move adds time, an
// inside-company buyer has no domain step, a beginner (2 or fewer C27 ticks) takes longer; individuals have no site.
{const base={c1:'owner',c11:'me',c27:['ai_plan_work','password_manager','two_factor'],site_has:'no_need'};
 const m=a=>setupFor(a,3).minutes;
 assert.ok(m({...base,c11:'my_team'})>m(base),'someone else setting up adds the pre-check');
 assert.ok(m({...base,site_has:'yes'})>m(base),'moving a site\'s nameservers adds time');
 assert.ok(m({...base,c27:[]})>m(base),'a beginner takes longer');
 assert.ok(m({...base,c27:['password_manager','two_factor','separate_profile']})>m(base),'no AI plan yet adds choosing one');
 assert.ok(setupFor(base,6).minutes>setupFor(base,3).minutes,'more cards, more setup');
 assert.equal(setupFor({...base,c1:'functional',site_has:'yes'},3).home,'none','inside-company: no domain step');
 assert.equal(setupFor({c1:'individual'},2).home,'none');
 for(const a of [base,{...base,c1:'functional'},{c1:'individual'}]){const s=setupFor(a,15);assert.ok(s.hours*60>=s.minutes,'the printed hours never sit below the step sum');}}
// The one call: the sponsor's yes for the types that need one, card 1 for everyone else; no fact, no line.
{const card=(id,name)=>({id,name,freq_n:5,freq_per:'week',minutes:'30'});
 const owner=pageOneFacts({answers:{c1:'owner',wf:[card('a','Quote follow-ups'),card('b','Invoice chasing')]}});
 assert.match(owner.one_call.line,/card 1, (Quote follow-ups|Invoice chasing)\.$/);assert.equal(owner.one_call.role,null);
 assert.match(pageOneFacts({answers:{c1:'division',d2:'the division president',wf:[card('a','x')]}}).one_call.line,/one yes you need, and from whom: the division president/);
 for(const [p3,said] of [['coo','COO'],['other','your sponsor']])assert.equal(pageOneFacts({answers:{c1:'pe',p3,wf:[card('a','x')]}}).one_call.line,`The one yes you need, and from whom: ${said}`,'the sign-off prints as words, never its id');
 assert.match(pageOneFacts({answers:{c1:'functional',f2:['boss','it_security'],wf:[card('a','x')]}}).one_call.line,/^The yeses you need, and from whom: /,'two approvers are never called one yes');
 assert.deepEqual(pageOneLines({options_line:'No new tools; everything uses what you already pay for.'}).map(l=>l.label),['Options'],'a line with no fact is left out');
 assert.deepEqual(pageOneLines(null),[]);}
console.log('page-one-test: ok');

// Page 1 hours = what the plan frees, never 0 for "not sure" minutes and never the whole entered time (free run of
// 18 Dec 2026: three page 1s said 0 h, the fourth printed the entered 8.3 h while the plan freed 5.3 h); a solo is "your".
{const a={...fixtureAnswers.v2};
 const f=pageOneFacts({answers:a,freed:47});assert.equal(f.tiles.hours_week,47,'the plan\'s freed hours print on page 1');
 const po={'Prioritized opportunities':[{workflow_id:'W1',hours_week:'3.0'},{workflow_id:'W2',hours_week:'2.3'}]};
 assert.equal(Math.round(freedHours(po,false)*10)/10,5.3,'freed hours are the Prioritized opportunities sum');assert.equal(freedHours({},false),null,'no plan: no figure, the card fallback applies');
 assert.equal(pageOneFacts({answers:{...a,c1:'solo'},freed:5.3}).who,'your','a solo is never told about a team');
 console.log('page 1 hours: the plan\'s freed hours; solo says your');}
// Page 1 names what is priced on request (paid TEST 19 Dec 2026, multi-venture: page 1 said "No new tools; everything uses
// what you already pay for" and "New monthly spend in this plan: $0" while Costs and capacity listed a Coupler.io seat
// priced on request). The real record's cost rows; a tool billed per token is "billed by use", never "a quote".
{const {quotedToolsFromSections}=await import('../server/assessment-financial.mjs');
 const sec={'Cost assumptions':[{workflow_id:'W1',setup_cost:'None: nothing one-time is bought; setup is 3 hours inside the week 1 setup.',recurring_cost:'Quote needed: 1 Coupler.io seat for You (priced on request)'},
  {workflow_id:'W2',setup_cost:'None: nothing one-time is bought; setup is 1.5 hours inside the week 1 setup.',recurring_cost:'None: uses 1 Google Workspace (Loop Labs) seat for You, which you already pay for'},
  {workflow_id:'W3',setup_cost:'None: nothing one-time is bought here.',recurring_cost:'Billed by use: AWS Bedrock use for the access ticket reader, with the cost of one run worked out in For your situation'}]};
 const q=quotedToolsFromSections(sec);assert.deepEqual(q.map(x=>[x.what.slice(0,25),x.byUse]),[['1 Coupler.io seat for You',false],['AWS Bedrock use for the a',true]]);
 const p=pageOneFacts({answers:fixtureAnswers?.v2||{},quoted:q,money:{page1:{new_spend_line:'New monthly spend in this plan: $0'}}});
 assert.equal(p.options_line,'No new tools with a monthly price; priced on request: 1 Coupler.io seat for You; billed by use: AWS Bedrock, the cost of one run is in For your situation; everything else uses what you already pay for.');
 const two=pageOneFacts({answers:fixtureAnswers?.v2||{},quoted:[...q,{what:'AWS Bedrock use for the postmortem drafts, with the cost of one run worked out in For your situation',byUse:true}]});
 assert.match(two.options_line,/billed by use: AWS Bedrock \(2 workflows\), the cost of one run is in For your situation;/,'one tool billed by use is named once');assert.doesNotMatch(p.options_line,/^No new tools;/);
 assert.match(p.new_spend_line,/\$0, not counting the 2 items above with no monthly price$/);
 {const one=pageOneFacts({answers:fixtureAnswers?.v2||{},quoted:[q[1],{what:'AWS Bedrock use for the postmortem drafts, with the cost of one run worked out in For your situation',byUse:true},{what:'AWS Bedrock use for the renewal brief, with the cost of one run worked out in For your situation',byUse:true}],money:{page1:{new_spend_line:'New monthly spend in this plan: $0'}}});
  assert.match(one.new_spend_line,/\$0, not counting the item above with no monthly price$/,'one tool in 3 workflows is one item, as page 1 names it');}
 const none=pageOneFacts({answers:fixtureAnswers?.v2||{},money:{page1:{new_spend_line:'New monthly spend in this plan: $0'}}});
 assert.equal(none.options_line,'No new tools; everything uses what you already pay for.');assert.equal(none.new_spend_line,'New monthly spend in this plan: $0');
 console.log('page 1 names tools priced on request or billed by use');}

// Free run, 27 Dec 2026: a fund partner read "put toward growing the business", and page 1 said "Card 1 names the number
// to track" without showing it. A report published before edition 2 keeps its words.
{const v2={...fixtureAnswers.v2,c1:'pe',time_back:['grow'],wf:fixtureAnswers.v2.wf.map(({metric,good,...w})=>w)};
 const top=rankCards(v2).full.filter(r=>r.lane==='business')[0].id;
 // Rows as the report numbers them (decided-facts.mjs), each with its own aim, so only card 1's own row passes.
 const rows=workflowRanking({v2}).planned.map(r=>({workflow_id:r.workflow_id,hours_week:'2',outcome:`Aim: invoices of ${r.intake_workflow===top?'card one':r.intake_workflow} out by Friday at the close log, read in week 5 (the week of Mon 25 Jan 2027). This is a target to measure, not a guarantee.`}));
 const tiles=opts=>pageOneTiles(pageOneFor({v2},{'Prioritized opportunities':rows},opts)).map(x=>x.text);
 const now=tiles({edition:2}),old=tiles({edition:1});
 assert.match(now[0],/put toward value creation/);assert.doesNotMatch(now[0],/growing the business/);
 assert.equal(now[2],'Invoices of card one out by Friday at the close log, read in week 5 (the week of Mon 25 Jan 2027).');
 assert.match(old[0],/put toward growing the business/);assert.equal(old[2],'Card 1 names the number to track in week 1.');
 assert.match(pageOneTiles(pageOneFor({v2:{...v2,c1:'owner'}},{},{edition:2}))[0].text,/put toward growing the business/,'an owner keeps the owner words');
 assert.equal(pageOneTiles(pageOneFor({v2},{},{edition:2}))[2].text,'Card 1 names the number to track in week 1.','no aim written: the old line, never an invented number');
 console.log('page 1: fund words for a fund, card 1 aim shown, published reports unchanged');}
