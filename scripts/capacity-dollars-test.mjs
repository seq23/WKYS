// G2.2 dollars from capacity (design v7 PD14, PD15, PD90): every dollar figure comes from the buyer's own answers.
import assert from 'node:assert/strict';
import {rankCards,capacity,pageOneFacts} from '../server/blueprint-plan.mjs';
import {capacityDollars,capacityDollarFindings} from '../server/capacity-dollars.mjs';

const card=(id,o={})=>({id,name:'Card '+id,freq_n:10,freq_per:'week',minutes:'15',...o});
const dollars=a=>capacityDollars(a,capacity(a,rankCards(a)));

// Owner, home services: freed CSR hours → booked calls a month × the owner's own gross profit per call.
const hvac={c1:'owner',c1b:'home_services',hs_csrs:3,unit_value:'180',wf:[card('calls',{freq_n:60,minutes:'5',who_role:'csr'})]};
const h=dollars(hvac),hc=capacity(hvac,rankCards(hvac));
assert.equal(hc.role_hours_week,5);
const callsMonth=Math.floor(5*52/12*60/5);
assert.equal(h.inputs.units_month,callsMonth);
assert.equal(h.usd,callsMonth*180,'units a month × unit_value');
assert.equal(h.period,'month');
assert.ok(h.inputs.units_month*h.inputs.unit_minutes<=h.inputs.role_hours_week*52/12*60,'the cap: N × minutes ≤ the freed role hours');
assert.match(h.line,/\$180/);assert.match(h.line,/gross profit/);
assert.ok(!/≈/.test(h.line),'"about" or "≈", never both');
assert.deepEqual(capacityDollarFindings(h),[],'the figure traces to unit_value and a capacity-role card');
// MUTATION TARGET: a dollar figure with no input behind it. Blank or "not sure" unit_value counts zero: no dollars.
for(const uv of [undefined,'','not_sure']){const d=dollars({...hvac,unit_value:uv});assert.equal(d.usd,null,`unit_value ${uv}: no dollars`);assert.equal(d.reason,'no_unit_value');assert.equal(d.line,null);}
// The checker refuses a figure with no unit_value behind it, and a line with dollars but no computed figure.
assert.equal(capacityDollarFindings({...h,sources:h.sources.filter(s=>s!=='unit_value')}).length,1);
assert.equal(capacityDollarFindings({usd:null,line:'about $5,000 a month'}).length,1);

// MUTATION TARGET: missing who_role falls back to hours only (PD90): no count, no dollars, the hours unchanged.
const noRole={...hvac,wf:[card('calls',{freq_n:60,minutes:'5',who:'CSR'})]};
const nr=capacity(noRole,rankCards(noRole));
assert.equal(nr.hours_week,hc.hours_week,'hours are never changed by a missing who_role');
assert.equal(nr.units,null);assert.equal(dollars(noRole).usd,null);assert.equal(dollars(noRole).reason,'no_capacity_role_card');
assert.equal(pageOneFacts({answers:noRole}).tiles.hours_week,pageOneFacts({answers:hvac}).tiles.hours_week,'page-1 hours identical with or without who_role');
// A card for a role that is not the capacity role adds no dollars.
assert.equal(dollars({...hvac,wf:[card('calls',{freq_n:60,minutes:'5',who_role:'field'})]}).usd,null);

// AI leader / construction: bid × hit_rate only when both inputs are given (PD15).
const gc={c1:'owner',c1b:'construction',con_bids:'50_plus',unit_value:'40000',hit_rate:'6',wf:[card('bids',{freq_n:4,freq_per:'week',minutes:'120plus',who_role:'estimator'})]};
const g=dollars(gc),gcap=capacity(gc,rankCards(gc));
const bids=Math.floor(gcap.role_hours_week*52*60/120),wins=Math.floor(bids/6);
assert.equal(g.period,'year','bid work is stated a year, never a week');
assert.equal(g.inputs.bids_year,bids);assert.equal(g.inputs.wins_year,wins);
assert.equal(g.usd,wins*40000,'added bids × 1/hit_rate (rounded down) × gross profit');
assert.match(g.line,/1 in 6/);assert.ok(!/a week/.test(g.line));
assert.deepEqual(capacityDollarFindings(g),[]);
// MUTATION TARGET: no hit rate, no dollars; no unit_value, no dollars.
for(const hr of [undefined,'','not_sure','0']){const d=dollars({...gc,hit_rate:hr});assert.equal(d.usd,null,`hit_rate ${hr}: no dollars`);assert.equal(d.line,null);}
assert.equal(dollars({...gc,hit_rate:undefined}).reason,'no_hit_rate');
assert.equal(dollars({...gc,unit_value:undefined}).usd,null);
assert.equal(capacityDollarFindings({...g,sources:g.sources.filter(s=>s!=='hit_rate')}).length,1,'a bid figure with no hit_rate behind it is refused');
// P2d plausibility cap (coordinator ruling 12 Dec 2026): the 1-in-6, $40,000, 8-hour case printed $1,360,000 a year.
// MUTATION TARGET: added bids never exceed the bids the buyer sends today (the low end of con_bids, × 12).
assert.equal(gcap.role_hours_week,8,'fixture: 8 freed estimator hours a week');assert.equal(g.usd,1360000,'fixture: uncapped, the old figure');
{const c=dollars({...gc,con_bids:'5_20'});
 assert.equal(c.inputs.bids_freed_year,208);assert.equal(c.inputs.bids_today_year,60);assert.equal(c.inputs.bids_year,60,'capped at today\'s 60 bids a year');
 assert.equal(c.inputs.wins_year,10);assert.equal(c.usd,400000,'60 bids ÷ 6 = 10 projects × $40,000');assert.notEqual(c.usd,1360000);
 assert.match(c.line,/could send about 208 more bids out a year, but this counts no more than you send today: 60 a year \(5 a month, at the low end of your range\)/);
 assert.ok(c.sources.includes('con_bids'),'the cap traces to the buyer\'s own bid volume');assert.deepEqual(capacityDollarFindings(c),[]);}
// MUTATION TARGET: no stated bid volume, or a range starting at 0: hours only, with the reason in words, never $0.
{const n=dollars({...gc,con_bids:undefined});assert.equal(n.usd,null);assert.equal(n.line,null);assert.equal(n.reason,'no_bid_volume');
 assert.match(n.note,/did not say how many bids you send a month/);assert.doesNotMatch(n.note,/\$/);
 const z=dollars({...gc,con_bids:'lt5'});assert.equal(z.usd,null);assert.equal(z.reason,'bid_volume_starts_at_zero');
 assert.match(z.note,/under 5 bids a month/);assert.doesNotMatch(z.note,/\b0 bids|\$0/,'a band starting at 0 is said in words, never 0');}
// Manufacturing (PD15 RFQs, PD90 "job"): estimator hours send more quotes, capped at the RFQs a month the buyer gets.
{const mf={c1:'owner',c1b:'manufacturing',mf_rfqs:'10_50',unit_value:'5000',hit_rate:'4',wf:[card('q',{freq_n:4,freq_per:'week',minutes:'120plus',who_role:'estimator'})]};
 const m=dollars(mf);assert.equal(m.inputs.bids_year,120);assert.equal(m.inputs.wins_year,30);assert.equal(m.usd,150000);
 assert.match(m.line,/208 more quotes out a year, but this counts no more than you send today: 120 a year \(10 a month, at the low end of your range\); at your own win rate of 1 in 4, about 30 more jobs a year/);
 assert.equal(dollars({...mf,mf_rfqs:undefined}).reason,'no_bid_volume');assert.equal(dollars({...mf,hit_rate:undefined}).usd,null);}
// A specialty sub counts jobs, not projects (PD90).
assert.match(dollars({...gc,c1b_sub:'specialty'}).line,/more jobs a year/);
// Under one more win a year: no dollar figure, never a fraction of a project.
assert.equal(dollars({...gc,hit_rate:'500'}).usd,null);assert.equal(dollars({...gc,hit_rate:'500'}).reason,'under_one_win');

// A unit the buyer's unit_value does not price (distribution counts order lines; unit_value is per order): no dollars.
const dist={c1:'owner',c1b:'distribution',dist_csrs:4,unit_value:'300',wf:[card('orders',{freq_n:200,minutes:'5',who_role:'csr'})]};
assert.ok(capacity(dist,rankCards(dist)).units>0,'the count still prints');
assert.equal(dollars(dist).usd,null);assert.equal(dollars(dist).reason,'unit_not_priced');

// A physical limit (marina): hours only, never dollars from freed hours (PD14 legal call).
const marina={c1:'owner',c1b:'other',unit_value:'900',trade:{constraint:'physical',physical_noun:'slips',capacity_roles:['office']},wf:[card('r',{freq_n:40,who_role:'office'})]};
assert.equal(dollars(marina).usd,null);assert.equal(dollars(marina).reason,'limit_not_time');

// Solo: clients only with hours per client, dollars only with the solo's own unit_value per client.
const solo={c1:'solo',c1b:'pro_services',unit_value:'2000',wf:[card('s',{freq_n:20,minutes:'30',who_role:'owner'})]};
assert.equal(dollars(solo).usd,null,'no hours per client: hours only');
const s2=dollars({...solo,hours_per_client_month:5});
assert.equal(s2.usd,s2.inputs.units_month*2000);assert.ok(s2.inputs.units_month>0);
assert.ok(s2.sources.includes('hours_per_client_month'));

// Individuals never get a business dollar line; page 1 carries the figure for business buyers.
assert.equal(pageOneFacts({answers:{c1:'individual',unit_value:'100',wf:[card('i',{lane:'personal'})]}}).capacity_dollars,null);
assert.equal(pageOneFacts({answers:hvac}).capacity_dollars.usd,h.usd);
// Internal champion / division head: no payback figure anywhere in the facts.
assert.ok(!/payback|pays? (?:for itself|back)/i.test(JSON.stringify(pageOneFacts({answers:{...hvac,c1:'champion'}}))));
// Time at an hourly rate stays labelled time, never cash, and is never the capacity dollar figure.
const t=pageOneFacts({answers:{...hvac,c13:'h3',unit_value:undefined}});
assert.equal(t.tiles.tile2.label,'time value, not cash');assert.equal(t.capacity_dollars.usd,null);

// P2d money rows (PD90): up to 4 figures, each card picks its row, and a figure is one row's maths only.
{const two={c1:'owner',c1b:'home_services',hs_csrs:3,unit_value:[{usd:'180',label:'Service calls'},{usd:'9000',kind:'sales',label:'Installs'}],
  wf:[card('a',{freq_n:60,minutes:'5',who_role:'csr',unit_row:'1'}),card('b',{freq_n:30,minutes:'5',who_role:'csr',unit_row:'2'})]};
 const cap=capacity(two,rankCards(two)),d=dollars(two);
 assert.deepEqual(cap.role_card_hours,{a:5,b:2.5},'each card keeps its own freed hours');
 // MUTATION TARGET: two rows never add into one figure; each row converts only its own cards' hours.
 assert.equal(d.usd,null,'two rows: no top-level total');assert.equal(d.reason,'per_row');assert.equal(d.line,null);
 assert.equal(d.figures.length,2,'one figure per row');
 const [f1,f2]=d.figures;
 assert.equal(f1.inputs.units_month,Math.floor(5*52/12*60/5),'row 1 converts only card a\'s 5 hours');
 assert.equal(f2.inputs.units_month,Math.floor(2.5*52/12*60/5),'row 2 converts only card b\'s 2.5 hours');
 assert.equal(f1.usd,f1.inputs.units_month*180);assert.equal(f2.usd,f2.inputs.units_month*9000);
 assert.match(f1.line,/\(Service calls\)/);assert.match(f2.line,/\(Installs\)/);
 assert.ok(d.figures.every(f=>!d.figures.some(g=>g!==f&&f.line.includes(String(g.usd.toLocaleString('en-US'))))),'no figure carries another row\'s dollars');
 assert.deepEqual(capacityDollarFindings(d),[],'each row traces to its own inputs');
 assert.deepEqual(capacityDollarFindings({...d,usd:f1.usd+f2.usd}),['a capacity dollar figure adds two money rows together'],'a blended total is refused');
 // MUTATION TARGET: sales never reads as profit (PD15).
 assert.match(f2.line,/in sales, before your costs/);assert.doesNotMatch(f2.line,/gross profit|\bkeep\b/i,'a sales row never says gross profit or keep');
 assert.match(f1.line,/gross profit/);
 assert.deepEqual(capacityDollarFindings({...f2,line:f2.line.replace('in sales, before your costs','in gross profit')}),['a sales figure is worded as profit']);
 // Several rows and a card with no pick: that card adds no dollars (its hours still count as hours).
 const unpicked={...two,wf:[card('a',{freq_n:60,minutes:'5',who_role:'csr'})]};
 const u=dollars(unpicked);assert.equal(u.usd,null);assert.equal(u.reason,'no_unit_row');assert.deepEqual(u.inputs.unrowed,['a']);
 // One row picked by both cards: one figure from both cards' hours.
 const same={...two,wf:two.wf.map(w=>({...w,unit_row:'1'}))},s1=dollars(same);
 assert.equal(s1.figures.length,1);assert.equal(s1.inputs.units_month,Math.floor(7.5*52/12*60/5));assert.equal(s1.usd,s1.inputs.units_month*180);}
// A single sales row, and "not sure" of the kind, both print sales words (never profit).
for(const kind of ['sales','not_sure']){const d=dollars({...hvac,unit_value:[{usd:'900',kind}]});
 assert.match(d.line,/× \$900 in sales from each = about \$[\d,]+ a month in sales, before your costs/,kind);assert.doesNotMatch(d.line,/gross profit|\bkeep\b/i,kind);}
// An old single-number answer is one gross-profit row.
assert.deepEqual(dollars(hvac).figures.map(f=>[f.row,f.kind]),[[1,'gross_profit']]);
// Solo: every business card is the owner's own work (solo cards are never asked who_role).
{const s={c1:'solo',c1b:'pro_services',unit_value:'2000',hours_per_client_month:'10',wf:[card('s',{freq_n:20,minutes:'30'})]};
 const d=dollars(s);assert.equal(d.reason,null,'a solo card with no who_role still converts');assert.match(d.line,/more clients? a month at 10 hours each/);}
console.log('capacity-dollars-test: ok');
