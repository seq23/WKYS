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
// Money rows (PD90): the buyer may give up to 4 figures (one per business or line) and each card picks its row
// (assets/intake-v2.js cardUnitRow). Each row converts only the freed hours of the cards that picked it, so one figure
// is one row's maths: rows are never added together, and with several rows there is no top-level total (`figures`
// lists one figure per row). A card with no row (several rows, no pick) adds no dollars; its hours still print.
// Sales or gross profit (PD15): a row marked sales prints "in sales, before your costs" and never "gross profit" or
// "keep"; only a gross-profit row says what the buyer keeps.
// Time valued at an hourly rate is not here: page 1's tile 2 labels it "time value, not cash".
import {cardUnitRow,unitRows,NOT_SURE} from '../assets/intake-v2.js';

const usd=n=>'$'+Math.round(n).toLocaleString('en-US');
const posInt=v=>{const n=typeof v==='string'&&v!==NOT_SURE?Number(v):typeof v==='number'?v:NaN;return Number.isFinite(n)&&n>=1?n:null;};
const none=(reason,inputs={})=>({usd:null,period:null,line:null,reason,inputs,sources:[],figures:[]});
const r1=n=>Math.round(n*10)/10;
// The money words of one row: what one more unit is worth, and what the total is.
const each=(row,unit)=>row.kind==='sales'?`× ${usd(row.usd)} in sales from each${unit?' '+unit:''}`:`× ${usd(row.usd)} you keep from each${unit?' '+unit:''} (gross profit)`;
const total=(row,D,period)=>row.kind==='sales'?`about ${usd(D)} a ${period} in sales, before your costs`:`about ${usd(D)} a ${period} in gross profit`;
const forRow=(row,many)=>many&&row.label?` (${row.label})`:'';

/** answers: the v2 intake; cap: blueprint-plan.mjs capacity(). Returns {usd, period, line, reason, inputs, sources,
 * figures}: one entry in figures per money row used; usd/line are set only when exactly one row is used. */
export function capacityDollars(answers={},cap={}){
 if(cap.constraint!=='role')return none('limit_not_time');
 if(!cap.role_cards?.length||!(cap.role_hours_week>0))return none('no_capacity_role_card');
 if(!cap.priced&&!cap.bid)return none('unit_not_priced');
 const rows=unitRows(answers);
 if(!rows.length)return none('no_unit_value',{role_hours_week:cap.role_hours_week});
 if(cap.bid&&posInt(answers.hit_rate)==null)return none('no_hit_rate',{role_hours_week:cap.role_hours_week,unit_value:rows[0].usd});
 const byId=new Map((Array.isArray(answers.wf)?answers.wf:[]).map(w=>[w.id,w])),hoursOf=cap.role_card_hours||{};
 const groups=new Map(),unrowed=[];
 for(const id of cap.role_cards){const row=cardUnitRow(answers,byId.get(id));if(!row){unrowed.push(id);continue;}
  const g=groups.get(row.row)||{row,cards:[]};g.cards.push(id);groups.set(row.row,g);}
 if(!groups.size)return none('no_unit_row',{role_hours_week:cap.role_hours_week,unrowed});
 const many=groups.size>1||rows.length>1;
 // One card group's hours: its own cards only. Without per-card hours (an older caller), only a single group may use the
 // role total, so hours are never shared between rows.
 const hoursFor=g=>cap.role_card_hours?r1(g.cards.reduce((a,id)=>a+(Number(hoursOf[id])||0),0)):groups.size===1?cap.role_hours_week:0;
 const figures=[...groups.values()].map(g=>figure(answers,cap,g,hoursFor(g),many)).filter(Boolean);
 const priced=figures.filter(f=>f.usd!=null);
 if(!priced.length)return {...(figures[0]||none('no_figure')),figures,unrowed};
 if(priced.length===1)return {...priced[0],figures:priced,unrowed};
 return {usd:null,period:null,line:null,reason:'per_row',inputs:{rows:priced.length},sources:[],figures:priced,unrowed};
}

function figure(answers,cap,g,hours,many){
 const {row}=g,V=row.usd,label=forRow(row,many);
 const refs=[`unit_value[${row.row - 1}]`,'unit_value',...g.cards.flatMap(id=>[`wf.${id}.who_role`,`wf.${id}.minutes`,`wf.${id}.freq_n`,...(many?[`wf.${id}.unit_row`]:[])])];
 const base={row:row.row,label:row.label,kind:row.kind};
 if(!(hours>0))return {...none('no_capacity_role_card'),...base};
 if(cap.bid){
  const N=posInt(answers.hit_rate);
  if(!(cap.unit_minutes>0))return {...none('no_unit_minutes'),...base};
  const bids=Math.floor(hours*52*60/cap.unit_minutes),wins=Math.floor(bids/N);
  const inputs={role_hours_week:hours,unit_minutes:cap.unit_minutes,bids_year:bids,hit_rate:N,wins_year:wins,unit_value:V};
  if(wins<1)return {...none('under_one_win',inputs),...base};
  const D=wins*V;
  return {...base,usd:D,period:'year',reason:null,inputs,sources:['hit_rate',...refs],
   line:`Your figures${label}: about ${bids} more bids out a year from the freed estimating time; at your own win rate of 1 in ${N}, about ${wins} more project${wins===1?'':'s'} a year ${each(row,'')} = ${total(row,D,'year')}, if the work is there to bid.`};
 }
 if(cap.solo){
  const per=cap.hours_per_client,units=per>0?Math.floor(hours*52/12/per):0;
  if(!(per>0)||!(units>0))return {...none('no_hours_per_client',{unit_value:V}),...base};
  const D=units*V;
  return {...base,usd:D,period:'month',reason:null,inputs:{role_hours_week:hours,hours_per_client:per,units_month:units,unit_value:V},sources:['hours_per_client_month',...refs],
   line:`Your figures${label}: about ${units} more client${units===1?'':'s'} a month at ${per} hours each ${row.kind==='sales'?`× ${usd(V)} in sales from one more client`:`× ${usd(V)} you keep from one more client (gross profit)`} = ${total(row,D,'month')}, if the work is there to fill the time.`};
 }
 if(!(cap.unit_minutes>0))return {...none('no_unit_minutes'),...base};
 const units=Math.floor(hours*52/12*60/cap.unit_minutes);
 if(units<1)return {...none('under_one_unit',{unit_value:V}),...base};
 const D=units*V;
 return {...base,usd:D,period:'month',reason:null,inputs:{role_hours_week:hours,unit_minutes:cap.unit_minutes,units_month:units,unit_value:V},sources:refs,
  line:`Your figures${label}: about ${units} more ${cap.unit} a month from the freed time ${each(row,'')} = ${total(row,D,'month')}, if the work is there to fill it.`};
}

// A capacity dollar figure is printed only with every input behind it (the PE partner's trace): unit_value always, the
// hit rate on bid work, and at least one capacity-role card. Returns [issue] (empty when it traces).
export function capacityDollarFindings(d={}){
 const figs=Array.isArray(d.figures)?d.figures:[];
 if(figs.length>1&&d.usd!=null)return ['a capacity dollar figure adds two money rows together'];
 if(figs.length>1)return figs.flatMap(f=>rowFindings(f));
 return rowFindings(d);
}
function rowFindings(d={}){
 if(d.usd!=null&&d.kind==='sales'&&/gross profit|\bkeep\b/i.test(d.line||''))return ['a sales figure is worded as profit'];
 if(d.usd==null)return d.line&&/\$\s?\d/.test(d.line)?['a capacity line shows dollars with no computed figure']:[];
 const out=[],has=k=>(d.sources||[]).includes(k);
 if(!has('unit_value')||!(d.inputs?.unit_value>0))out.push('a capacity dollar figure has no unit_value behind it');
 if(d.inputs?.bids_year!=null&&(!has('hit_rate')||!(d.inputs?.hit_rate>=1)))out.push('a bid dollar figure has no hit_rate behind it');
 if(!(d.sources||[]).some(s=>/\.who_role$/.test(s)))out.push('a capacity dollar figure has no capacity-role card behind it');
 return out;
}
