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
const gc={c1:'owner',c1b:'construction',unit_value:'40000',hit_rate:'6',wf:[card('bids',{freq_n:4,freq_per:'week',minutes:'120plus',who_role:'estimator'})]};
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

console.log('capacity-dollars-test: ok');
