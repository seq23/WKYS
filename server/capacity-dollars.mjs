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
// PD15 bands: a band is counted at its lower bound, said as "at the low end of your range", never a midpoint; a band
// starting at 0 gives no number (it is said in words). Monthly bid and RFQ volume (con_bids, mf_rfqs).
export const VOLUME_BANDS=Object.freeze({
 con_bids:{lt5:{low:0,words:'under 5'},'5_20':{low:5,words:'5 to 20'},'20_50':{low:20,words:'20 to 50'},'50_plus':{low:50,words:'50 or more'}},
 mf_rfqs:{lt10:{low:0,words:'under 10'},'10_50':{low:10,words:'10 to 50'},'50_200':{low:50,words:'50 to 200'},'200_plus':{low:200,words:'200 or more'}}});
// Plausibility cap (coordinator ruling, 12 Dec 2026, after a 1-in-6, $40,000, 8-hour case printed $1,360,000 a year):
// added bids a year never exceed the bids the buyer says they send today (the low end of their range × 12). No stated
// volume: hours only, with the reason said in words.
const NO_VOLUME={con_bids:'No dollar figure for bids: you did not say how many bids you send a month, and this plan never counts more added bids than you send today.',
 mf_rfqs:'No dollar figure for quotes: you did not say how many RFQs you get a month, and this plan never counts more added quotes than you send today.'};
const lowWords=(field,b)=>field==='mf_rfqs'?`you get ${b.words} RFQs a month`:`you send ${b.words} bids a month`;

// Every-unit cap (⭐ design call 12 Dec 2026, finance expert, after a home-services demo printed "about 260 more booked
// calls a month" and $1,170,000 a month): added units of ANY kind (calls, doors, jobs, clients, policies, returns,
// matters) never exceed what the buyer says they handle today. The volume today comes only from the buyer's own count
// (a band at its low end, said in words); with no stated volume the line is hours only, with the reason in words, as
// the bid cap does. Home services, distribution, staffing, MSP and unpacked trades ask their count since P3b; blank
// still prints hours only.
const B=(...rows)=>Object.fromEntries(rows.map(([id,low,words])=>[id,{low,words}]));
export const TODAY_BANDS=Object.freeze({
 pm_doors:B(['lt100',0,'under 100'],['100_500',100,'100 to 500'],['500_2000',500,'500 to 2,000'],['2000_plus',2000,'2,000 or more']),
 acc_volume:B(['lt100',0,'under 100'],['100_500',100,'100 to 500'],['500_1500',500,'500 to 1,500'],['1500_plus',1500,'1,500 or more']),
 fr_loads:B(['lt10',0,'under 10'],['10_50',10,'10 to 50'],['50_200',50,'50 to 200'],['200_plus',200,'200 or more']),
 s2:B(['1_5',1,'1 to 5'],['6_15',6,'6 to 15'],['16_30',16,'16 to 30'],['30_plus',30,'30 or more']),
 con_projects:B(['1_3',1,'1 to 3'],['4_10',4,'4 to 10'],['11_30',11,'11 to 30'],['30_plus',30,'30 or more']),
 ...VOLUME_BANDS});
// Where each pack's unit is counted today. per: how one answer converts to a month (a season of returns is spread over
// 12 months; a day of loads over 21 working days, both rounded down).
const SRC=(field,what,per=1)=>({field,what,per});
export const TODAY_SOURCES=Object.freeze({
 property_mgmt:[SRC('pm_doors','doors you manage')],
 wealth:[SRC('wm_households','client households you serve')],
 insurance:[SRC('ins_volume','policies or accounts you service')],
 law_pi:[SRC('law_matters','open matters')],
 law_other:[SRC('law_matters','open matters')],
 freight:[SRC('fr_loads','loads a day',21)],
 accounting:{tax:[SRC('acc_volume','returns a season',1/12)],cas:[SRC('acc_cas_clients','monthly bookkeeping clients')],
  any:[SRC('acc_volume','returns a season',1/12),SRC('acc_cas_clients','monthly bookkeeping clients')]},
 construction:[SRC('con_bids','bids a month')],
 manufacturing:[SRC('mf_rfqs','RFQs a month')],
 solo:[SRC('s2','active clients a month')],
 // ⭐ 12 Dec 2026 volume questions (P3b): each pack the cap left at hours only now has its own optional count.
 // Distribution's quotes (dist_quotes) are a different unit from its order lines, so they are never added to them.
 home_services:[SRC('hs_calls','booked calls a month')],
 distribution:[SRC('dist_lines','order lines a month')],
 staffing:[SRC('st_placements','placements a month')],
 msp:[SRC('msp_tickets','tickets closed a month')],
 // An unpacked trade: the trade block's own count, in the trade's unit word.
 other:[{field:'trade.blocks.main.fixed.volume',get:a=>a?.trade?.blocks?.main?.fixed?.volume,what:cap=>`${cap.unit||'jobs, clients or sales'} a month`,per:1}]});
const valueOf=(answers,s)=>typeof s.get==='function'?s.get(answers):answers[s.field];
const whatOf=(s,cap)=>typeof s.what==='function'?s.what(cap):s.what;
const sourcesFor=(answers,cap)=>{const t=cap.solo?TODAY_SOURCES.solo:TODAY_SOURCES[cap.pack];if(!t)return [];if(Array.isArray(t))return t;return t[answers.c1b_sub]||t.any;};
const noVolumeNote=unit=>`No count of added ${unit||'work'}: this plan never counts more than you handle today, and your answers don’t say how many you handle now. The hours still count.`;
/** What the buyer says they handle today, as a month: {month, words, fields, reason, note}. month is null with a reason
 * (no_volume, volume_starts_at_zero) and the note in words when there is no number to count from. */
export function todayVolume(answers={},cap={}){
 const src=sourcesFor(answers,cap),parts=[],zero=[];
 for(const s0 of src){const s={...s0,what:whatOf(s0,cap)},x=valueOf(answers,s0),band=TODAY_BANDS[s.field]?.[x];
  if(band){if(band.low<1){zero.push(`${band.words} ${s.what}`);continue;}parts.push({...s,n:band.low,words:`${band.words} ${s.what}`});continue;}
  const n=posInt(x);if(n!=null)parts.push({...s,n,words:`${n.toLocaleString('en-US')} ${s.what}`});}
 if(!parts.length)return zero.length?{month:null,words:null,fields:src.map(s=>s.field),reason:'volume_starts_at_zero',note:`No count of added ${cap.unit||'work'}: you said ${zero.join(' and ')}, and a range that starts at 0 gives no number to count from. The hours still count.`}
  :{month:null,words:null,fields:src.map(s=>s.field),reason:'no_volume',note:noVolumeNote(cap.unit)};
 const month=Math.floor(parts.reduce((a,p)=>a+p.n*p.per,0));
 if(month<1)return {month:null,words:null,fields:parts.map(p=>p.field),reason:'under_one_a_month',note:`No count of added ${cap.unit||'work'}: you said ${parts.map(p=>p.words).join(' and ')}, which is under one a month. The hours still count.`};
 return {month,words:`you said ${parts.map(p=>p.words).join(' and ')}`,fields:parts.map(p=>p.field),reason:null,note:null};
}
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
 // The every-unit cap: one volume today for the whole business, shared across money rows in row order, so the rows
 // together never count more added units than the buyer handles today. Bid work keeps its own yearly cap below.
 const today=cap.bid?null:todayVolume(answers,cap);
 if(today&&today.month==null)return {...none(today.reason,{role_hours_week:cap.role_hours_week}),note:today.note,unrowed};
 const left={n:today?today.month:Infinity,bids:Infinity};
 const many=groups.size>1||rows.length>1;
 // One card group's hours: its own cards only. Without per-card hours (an older caller), only a single group may use the
 // role total, so hours are never shared between rows.
 const hoursFor=g=>cap.role_card_hours?r1(g.cards.reduce((a,id)=>a+(Number(hoursOf[id])||0),0)):groups.size===1?cap.role_hours_week:0;
 const figures=[...groups.values()].sort((a,b)=>a.row.row-b.row.row).map(g=>figure(answers,cap,g,hoursFor(g),many,today,left)).filter(Boolean);
 const priced=figures.filter(f=>f.usd!=null);
 if(!priced.length)return {...(figures[0]||none('no_figure')),figures,unrowed};
 if(priced.length===1)return {...priced[0],figures:priced,unrowed};
 return {usd:null,period:null,line:null,reason:'per_row',inputs:{rows:priced.length},sources:[],figures:priced,unrowed};
}

function figure(answers,cap,g,hours,many,today,left){
 const {row}=g,V=row.usd,label=forRow(row,many);
 const refs=[`unit_value[${row.row - 1}]`,'unit_value',...g.cards.flatMap(id=>[`wf.${id}.who_role`,`wf.${id}.minutes`,`wf.${id}.freq_n`,...(many?[`wf.${id}.unit_row`]:[])])];
 const base={row:row.row,label:row.label,kind:row.kind};
 if(!(hours>0))return {...none('no_capacity_role_card'),...base};
 if(cap.bid){
  const N=posInt(answers.hit_rate);
  if(!(cap.unit_minutes>0))return {...none('no_unit_minutes'),...base};
  const vf=cap.volume_field,band=vf?VOLUME_BANDS[vf]?.[answers[vf]]:null;
  if(vf&&!band)return {...none('no_bid_volume'),...base,note:NO_VOLUME[vf]};
  if(band&&band.low<1)return {...none('bid_volume_starts_at_zero',{band:answers[vf]}),...base,note:`No dollar figure for ${vf==='mf_rfqs'?'quotes':'bids'}: ${lowWords(vf,band)}, and a range that starts at 0 gives no number to count from.`};
  const freed=Math.floor(hours*52*60/cap.unit_minutes),today=band?band.low*12:null;if(today!=null&&left.bids===Infinity)left.bids=today;
  const bids=Math.min(freed,left.bids);left.bids-=bids;const wins=Math.floor(bids/N);
  const inputs={role_hours_week:hours,unit_minutes:cap.unit_minutes,bids_freed_year:freed,bids_today_year:today,bids_year:bids,hit_rate:N,wins_year:wins,unit_value:V};
  if(wins<1)return {...none('under_one_win',inputs),...base};
  const D=wins*V,what=cap.unit||'bids out',win=cap.win_unit||'project',wins_=`${wins} more ${win}${wins===1?'':win.endsWith('s')?'':'s'}`;
  const capped=today!=null&&freed>bids;
  const lead=capped?`the freed estimating time could send about ${freed} more ${what} a year, but this counts no more than you send today: ${today} a year (${band.low} a month, at the low end of your range)${bids<today?`, ${bids} of them on this figure`:''}`:`about ${bids} more ${what} a year from the freed estimating time`;
  return {...base,usd:D,period:'year',reason:null,inputs,sources:['hit_rate',...(vf?[vf]:[]),...refs],
   line:`Your figures${label}: ${lead}; at your own win rate of 1 in ${N}, about ${wins_} a year ${each(row,'')} = ${total(row,D,'year')}, if the work is there to bid.`};
 }
 if(cap.solo){
  const per=cap.hours_per_client,freed=per>0?Math.floor(hours*52/12/per):0;
  if(!(per>0)||!(freed>0))return {...none('no_hours_per_client',{unit_value:V}),...base};
  const units=Math.min(freed,left.n);left.n-=units;
  if(units<1)return {...none('today_volume_used',{unit_value:V,today_month:today.month}),...base,note:`No more added clients on this figure: the figures above already count all ${today.words.replace(/^you said /,'')}.`};
  const D=units*V,lead=freed>units?`the freed time could take on about ${freed} more clients a month at ${per} hours each, but this counts no more than you have today (${today.words}): ${units}`:`about ${units} more client${units===1?'':'s'} a month at ${per} hours each`;
  return {...base,usd:D,period:'month',reason:null,inputs:{role_hours_week:hours,hours_per_client:per,units_freed_month:freed,today_month:today.month,units_month:units,unit_value:V},sources:['hours_per_client_month',...today.fields,...refs],
   line:`Your figures${label}: ${lead} ${row.kind==='sales'?`× ${usd(V)} in sales from one more client`:`× ${usd(V)} you keep from one more client (gross profit)`} = ${total(row,D,'month')}, if the work is there to fill the time.`};
 }
 if(!(cap.unit_minutes>0))return {...none('no_unit_minutes'),...base};
 const freed=Math.floor(hours*52/12*60/cap.unit_minutes);
 if(freed<1)return {...none('under_one_unit',{unit_value:V}),...base};
 const units=Math.min(freed,left.n);left.n-=units;
 if(units<1)return {...none('today_volume_used',{unit_value:V,today_month:today.month}),...base,note:`No more added ${cap.unit} on this figure: the figures above already count all ${today.words.replace(/^you said /,'')}.`};
 const D=units*V,lead=freed>units?`the freed time could take on about ${freed} more ${cap.unit} a month, but this counts no more than you handle today (${today.words}): ${units}`:`about ${units} more ${cap.unit} a month from the freed time`;
 return {...base,usd:D,period:'month',reason:null,inputs:{role_hours_week:hours,unit_minutes:cap.unit_minutes,units_freed_month:freed,today_month:today.month,units_month:units,unit_value:V},sources:[...today.fields,...refs],
  line:`Your figures${label}: ${lead} ${each(row,'')} = ${total(row,D,'month')}, if the work is there to fill it.`};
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
 // The every-unit cap, checked on the figure itself: a monthly unit figure must carry the volume today it was capped at.
 if(d.inputs?.units_month!=null){if(!(d.inputs.today_month>=1))out.push('a capacity dollar figure has no stated volume today behind it');
  else if(d.inputs.units_month>d.inputs.today_month)out.push('a capacity dollar figure counts more added units than the buyer handles today');}
 if(d.inputs?.bids_year!=null&&d.inputs.bids_today_year!=null&&d.inputs.bids_year>d.inputs.bids_today_year)out.push('a bid figure counts more bids than the buyer sends today');
 return out;
}

// PD94 (construction, B10): "PM hours back ≈ N more projects per PM, if supers, bonding and estimating keep up", only
// from the PM cards the buyer marked "Win more work" and "A new hire". N = the PMs' freed hours a year ÷ the PM hours one
// project takes (con_pm_hours) ÷ the number of PMs (the card's people count), rounded down; under the every-unit cap
// the added projects never exceed the projects the buyer runs today (con_projects, at the low end of the range).
// Hours only, with the reason, when any of those answers is missing. The design's line names no period; N is a year's.
export const PM_LINE='PM hours back ≈ {N} more projects per PM a year, if supers, bonding and estimating keep up';
const PM_NOTE=why=>`No PM projects line: ${why}. The hours still count.`;
/** cards: [{hours, w}] (the ranked business cards with their answers). Returns {pm_line, pm_note, pm}. */
export function pmProjects(answers={},cards=[]){
 const pm=cards.filter(r=>r.w?.who_role==='project_manager'&&r.w?.win==='win_work'&&r.w?.otherwise==='hire');
 if(!pm.length)return {pm_line:null,pm_note:null,pm:null};
 const hours=r1(pm.reduce((a,r)=>a+(Number(r.hours)||0),0)),per=posInt(answers.con_pm_hours),pms=Math.max(0,...pm.map(r=>posInt(r.w.people)||0))||null;
 if(!(hours>0))return {pm_line:null,pm_note:null,pm:null};
 if(per==null)return {pm_line:null,pm_note:PM_NOTE('you did not say how many PM hours one project takes'),pm:null};
 if(pms==null)return {pm_line:null,pm_note:PM_NOTE('the PM card does not say how many PMs do the work'),pm:null};
 const band=TODAY_BANDS.con_projects[answers.con_projects];
 if(!band)return {pm_line:null,pm_note:PM_NOTE('you did not say how many projects you run, and this plan never counts more added projects than you run today'),pm:null};
 const freed=Math.floor(hours*52/per),total=Math.min(freed,band.low),n=Math.floor(total/pms);
 const pmIn={hours_week:hours,pm_hours_per_project:per,pms,projects_freed_year:freed,projects_today:band.low,projects_year:total,n_per_pm:n};
 if(n<1)return {pm_line:null,pm_note:PM_NOTE(`the freed PM hours come to under one more project per PM a year${freed>band.low?` once capped at the ${band.words} projects you run today`:''}`),pm:pmIn};
 return {pm_line:PM_LINE.replace('{N} more projects',`${n} more project${n===1?'':'s'}`),pm_note:null,pm:pmIn};
}
