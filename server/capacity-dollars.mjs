// G2.2 dollars from capacity (frozen v7 design PD14, PD15, PD90, G2.2): the only dollar figure the freed time may carry,
// computed in code from the buyer's own answers, never from a default, a median or the model.
//  - Only a `role` limit converts (PD14): a physical or demand limit prints hours only, never dollars.
//  - The count is the capacity role's freed hours ÷ minutes per unit, rounded down, so N × minutes ≤ those hours (the
//    cap). A card counts only when its `who_role` is the capacity role; with no such card there is no count and no
//    dollars (the hours still print, unchanged).
//  - "$" only with `unit_value` (what the buyer keeps from one more unit after direct costs, gross profit), and only
//    where that unit is the unit counted (capacity() sets `priced`). Blank or "not sure" counts zero: no dollars.
//  - Bid work (PD15): dollars = added bids × the buyer's own win rate (`hit_rate`, "1 in N") × gross profit per
//    project. No hit rate, no dollars. Bids and wins are stated a year, never a week; wins round down.
// Time valued at an hourly rate is not here: page 1's tile 2 labels it "time value, not cash".
import {unitValue,NOT_SURE} from '../assets/intake-v2.js';

const usd=n=>'$'+Math.round(n).toLocaleString('en-US');
const posInt=v=>{const n=typeof v==='string'&&v!==NOT_SURE?Number(v):typeof v==='number'?v:NaN;return Number.isFinite(n)&&n>=1?n:null;};
const none=(reason,inputs={})=>({usd:null,period:null,line:null,reason,inputs,sources:[]});

/** answers: the v2 intake; cap: blueprint-plan.mjs capacity(). Returns {usd, period, line, reason, inputs, sources}. */
export function capacityDollars(answers={},cap={}){
 if(cap.constraint!=='role')return none('limit_not_time');
 const roleRefs=(cap.role_cards||[]).flatMap(id=>[`wf.${id}.who_role`,`wf.${id}.minutes`,`wf.${id}.freq_n`]);
 if(!cap.role_cards?.length||!(cap.role_hours_week>0))return none('no_capacity_role_card');
 if(!cap.priced&&!cap.bid)return none('unit_not_priced');
 const value=unitValue(answers);
 if(!value)return none('no_unit_value',{role_hours_week:cap.role_hours_week});
 const V=value.usd;
 if(cap.bid){
  const N=posInt(answers.hit_rate);
  if(N==null)return none('no_hit_rate',{role_hours_week:cap.role_hours_week,unit_value:V});
  if(!(cap.unit_minutes>0))return none('no_unit_minutes');
  const bids=Math.floor(cap.role_hours_week*52*60/cap.unit_minutes),wins=Math.floor(bids/N);
  const inputs={role_hours_week:cap.role_hours_week,unit_minutes:cap.unit_minutes,bids_year:bids,hit_rate:N,wins_year:wins,unit_value:V};
  if(wins<1)return none('under_one_win',inputs);
  const D=wins*V;
  return {usd:D,period:'year',reason:null,inputs,sources:['unit_value','hit_rate',...roleRefs],
   line:`Your figures: about ${bids} more bids out a year from the freed estimating time; at your own win rate of 1 in ${N}, about ${wins} more project${wins===1?'':'s'} a year × ${usd(V)} gross profit each = about ${usd(D)} a year in gross profit, if the work is there to bid.`};
 }
 if(cap.solo){
  if(!(cap.hours_per_client>0)||!(cap.units>0))return none('no_hours_per_client',{unit_value:V});
  const D=cap.units*V;
  return {usd:D,period:'month',reason:null,inputs:{role_hours_week:cap.role_hours_week,hours_per_client:cap.hours_per_client,units_month:cap.units,unit_value:V},sources:['unit_value','hours_per_client_month',...roleRefs],
   line:`Your figures: about ${cap.units} more client${cap.units===1?'':'s'} a month at ${cap.hours_per_client} hours each × ${usd(V)} you keep from one more client (gross profit) = about ${usd(D)} a month in gross profit, if the work is there to fill the time.`};
 }
 if(!(cap.unit_minutes>0))return none('no_unit_minutes');
 const units=Math.floor(cap.role_hours_week*52/12*60/cap.unit_minutes);
 if(units<1)return none('under_one_unit',{unit_value:V});
 const D=units*V;
 return {usd:D,period:'month',reason:null,inputs:{role_hours_week:cap.role_hours_week,unit_minutes:cap.unit_minutes,units_month:units,unit_value:V},sources:['unit_value',...roleRefs],
  line:`Your figures: about ${units} more ${cap.unit} a month from the freed time × ${usd(V)} you keep from each (gross profit) = about ${usd(D)} a month in gross profit, if the work is there to fill it.`};
}

// A capacity dollar figure is printed only with every input behind it (the PE partner's trace): unit_value always, the
// hit rate on bid work, and at least one capacity-role card. Returns [issue] (empty when it traces).
export function capacityDollarFindings(d={}){
 if(d.usd==null)return d.line&&/\$\s?\d/.test(d.line)?['a capacity line shows dollars with no computed figure']:[];
 const out=[],has=k=>(d.sources||[]).includes(k);
 if(!has('unit_value')||!(d.inputs?.unit_value>0))out.push('a capacity dollar figure has no unit_value behind it');
 if(d.inputs?.bids_year!=null&&(!has('hit_rate')||!(d.inputs?.hit_rate>=1)))out.push('a bid dollar figure has no hit_rate behind it');
 if(!(d.sources||[]).some(s=>/\.who_role$/.test(s)))out.push('a capacity dollar figure has no capacity-role card behind it');
 return out;
}
