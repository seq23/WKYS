// ⭐ Volume questions (design call 12 Dec 2026, finance + intake experts; P3b): optional, numbers-only "how many today"
// counts for the packs the every-unit cap left at hours only. Each shows only to its own pack, a bad value is a 400,
// and the cap (server/capacity-dollars.mjs todayVolume) reads each one, so a stated count brings back a capped unit
// line (and dollars where the unit is priced) and a blank count stays hours only with the reason.
import assert from 'node:assert/strict';
import * as I from '../assets/intake-v2.js';
import {buildV2Answers} from '../server/intake-v2-save.mjs';
import {rankCards,capacity,pageOneFacts} from '../server/blueprint-plan.mjs';
import {capacityDollars} from '../server/capacity-dollars.mjs';

const status=fn=>{try{fn();return 200;}catch(e){return e.status||(e instanceof I.IntakeError?400:500);}};
const card=(id,o={})=>({id,name:'Card '+id,freq_n:10,freq_per:'week',minutes:'15',...o});
const dollars=a=>capacityDollars(a,capacity(a,rankCards(a)));
const VOLUME={home_services:['hs_calls'],distribution:['dist_lines','dist_quotes'],staffing:['st_placements'],msp:['msp_tickets']};

// ---- the fields: own pack only, numbers only ----------------------------------------------------------------------------
for(const [pack,ids] of Object.entries(VOLUME))for(const id of ids){
 const f=I.ALL_FIELDS.get(id);assert.ok(f,id+' exists');assert.equal(f.kind,'number',id+' is a number');assert.ok(!I.requiredFor(f,{c1:'owner',c1b:pack}),id+' is optional');
 assert.ok(I.shown(f,{c1:'owner',c1b:pack}),id+' shows to its pack');
 for(const other of ['property_mgmt','construction','other',...Object.keys(VOLUME).filter(p=>p!==pack)])assert.ok(!I.shown(f,{c1:'owner',c1b:other}),id+' never shows to '+other);
 assert.ok(!I.visibleFor(f,'individual'),id+': never asked of an individual');
 const v={c1:'owner',c1b:pack};
 assert.equal(I.normalizeIntakeV2({...v,[id]:'250'})[id],'250','a count round-trips');
 for(const bad of ['lots','-1','2.5','1000001','250 a month'])assert.equal(status(()=>I.normalizeIntakeV2({...v,[id]:bad})),400,id+' refuses '+bad);
 assert.equal(status(()=>buildV2Answers({answers:{intake_version:2,v2:{...v,[id]:'abc'}}})),400,id+': the real save route refuses text');
}
// Multi-venture: a venture's pack asks its own count (the field shows for any venture in that industry).
assert.ok(I.shown(I.ALL_FIELDS.get('hs_calls'),{c1:'multi_venture',mv1:[{nick:'Cool',industry:'home_services'},{nick:'Hives',industry:'other'}]}));

// ---- HVAC owner (the brief's persona): 3 CSRs, two money rows, csr cards that free ~260 calls a month ------------------------
const hvac={c1:'owner',c1b:'home_services',c1b_sub:'hvac',hs_csrs:'3',unit_value:[{usd:'180',label:'Service calls'}],
 wf:[card('a',{freq_n:60,minutes:'5',who_role:'csr'}),card('b',{freq_n:30,minutes:'5',who_role:'csr'})]};
{// MUTATION TARGET: booked calls given → a capped unit line and a dollar line, never more calls than they book today.
 const d=dollars({...hvac,hs_calls:'120'});
 assert.equal(d.inputs.today_month,120);assert.equal(d.inputs.units_month,120,'capped at the 120 booked calls a month they stated');
 assert.ok(d.inputs.units_freed_month>120,'the freed time alone would have counted more');
 assert.equal(d.usd,120*180);assert.equal(d.period,'month');
 assert.match(d.line,/120 booked calls a month/);assert.match(d.line,/\$180/);assert.match(d.line,/\$21,600/);
 assert.ok(d.sources.includes('hs_calls'),'the figure traces to the buyer\'s own count');
 const cap=capacity({...hvac,hs_calls:'120'},rankCards({...hvac,hs_calls:'120'}));
 assert.equal(cap.units,Math.floor(120*12/52),'tile 1 a week never passes the calls they book today');
 assert.match(pageOneFacts({answers:{...hvac,hs_calls:'120'}}).tiles.tile1,/more booked calls/);
 // A big count leaves the freed figure uncapped.
 const big=dollars({...hvac,hs_calls:'5000'});assert.equal(big.inputs.units_month,big.inputs.units_freed_month);
}
{// MUTATION TARGET: blank → hours only, with the reason in words.
 const d=dollars(hvac);assert.equal(d.usd,null);assert.equal(d.reason,'no_volume');assert.match(d.note,/never counts more than you handle today/);assert.match(d.note,/hours still count/);
 assert.equal(capacity(hvac,rankCards(hvac)).units,null);assert.equal(capacity(hvac,rankCards(hvac)).hours_week,7.5,'the hours still print');
 assert.doesNotMatch(JSON.stringify(d),/\$/);
}
// ---- the other packs: a stated count brings the unit line back; blank stays hours only ------------------------------------
const units=a=>capacity(a,rankCards(a)).units;
{const dist={c1:'owner',c1b:'distribution',dist_csrs:'4',wf:[card('o',{freq_n:200,minutes:'5',who_role:'csr'})]};
 assert.equal(units(dist),null);assert.equal(units({...dist,dist_quotes:'300'}),null,'quotes are not order lines: never added to them');
 assert.equal(units({...dist,dist_lines:'400'}),Math.floor(400*12/52),'order lines a month cap the added lines');}
{const st={c1:'owner',c1b:'staffing',wf:[card('s',{freq_n:40,minutes:'15',who_role:'recruiter'})]};
 assert.equal(units(st),null);assert.equal(units({...st,st_placements:'20'}),Math.floor(20*12/52));}
{const msp={c1:'owner',c1b:'msp',wf:[card('t',{freq_n:100,minutes:'15',who_role:'tech'})]};
 assert.equal(units(msp),null);assert.equal(units({...msp,msp_tickets:'900'}),Math.floor(Math.min(25*60/15,900*12/52)));}
{// An unpacked trade: the trade block's own count.
 const ot={c1:'owner',c1b:'other',c1b_line:'septic pumping',wf:[card('p',{freq_n:40,minutes:'15',who_role:'field'})]};
 const withVol={...ot,trade:{blocks:{main:{fixed:{volume:30}}}}};
 const {todayVolume}=await import('../server/capacity-dollars.mjs');
 const t=todayVolume(withVol,{pack:'other',unit:'pump-outs'});assert.equal(t.month,30);assert.match(t.words,/30 pump-outs a month/);
 assert.equal(todayVolume(ot,{pack:'other',unit:'pump-outs'}).reason,'no_volume','blank: hours only');
 assert.match(todayVolume(withVol,{pack:'other',unit:''}).words,/jobs, clients or sales a month/,'no unit word yet: the fixed words');}
console.log('Volume questions: own pack only, numbers only (400 on bad), HVAC capped unit and dollar line with booked calls, hours only and reason when blank, distribution/staffing/MSP/unpacked read by the cap');
