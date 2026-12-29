// The plan's facts sheet, decided once (buyer read of the 11 Dec 2026 replay: 10 of 11 drafts refused because the split
// writer's shared call, parts and finishing call were written in parallel and none saw the others' decisions: day 30 on
// two different dates, a Claude Pro price cited as the ChatGPT Business evidence, "4 hours a bid at 6 RFPs a week ... 16").
// Server code computes what can be computed and checks what the model states against it; the model only writes words.
//  - planDates / calendarFacts: day 1 of the 30/60/90 roadmap (the first Monday after delivery, weekOne below), the date of every day number and every week the plan names. Every writer call, repair and check gets them.
//  - planFacts: per workflow, what the shared sections decided (name, owner, hours a week, setup effort, pilot gate, stop
//    rule, tools) and the tools the buyer already owns; every part, the finishing call and each repair receives it.
//  - factsFindings: code checks on what the model wrote: a day number or week number beside a date must be that day's
//    date, a weekday must be that date's weekday, an evidence ID beside a product must be that product's evidence, and
//    an equation shown (a x b = c, a + b = c) must be true.
const DAY=86400000;
// Week 1 is the week of the first Monday AFTER the Blueprint date (America/Chicago calendar day): a Monday delivery
// never names that same day, which is already under way or gone by the time the buyer reads it (paid run, 28 Dec 2026). Calendar
// arithmetic in UTC days, so a clock change never shifts a label. weekLabel(start,k) names week k of the printed plan.
export function weekOne(published){
 if(typeof published!=='string'||!Number.isFinite(Date.parse(published)))return null;
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(new Date(published)),g=t=>Number(parts.find(p=>p.type===t).value);
 const d=Date.UTC(g('year'),g('month')-1,g('day'));return d+((8-new Date(d).getUTCDay())%7||7)*DAY;
}
const SHORT_DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],SHORT_MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dayMonth=(t,year)=>{const x=new Date(t);return x.getUTCDate()+' '+SHORT_MONTHS[x.getUTCMonth()]+(year!=null&&x.getUTCFullYear()!==year?' '+x.getUTCFullYear():'');};
export const weekLabel=(start,k)=>{const t=start+(k-1)*7*DAY;return 'Week of '+SHORT_DAYS[new Date(t).getUTCDay()]+' '+dayMonth(t,new Date(start).getUTCFullYear());};
const WEEKDAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
export const PLAN_DAYS=Object.freeze([1,7,14,30,45,60,90]);
export const PLAN_WEEKS=13;
const isoToday=()=>new Date().toISOString().slice(0,10);
export const longDate=t=>{const d=new Date(t);return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;};

// start: UTC midnight of day 1 (a Monday). day(n): day n's date (day 1 = start); week(k): week k's Monday.
export function planDates(today=isoToday()){
 const start=weekOne(/^\d{4}-\d{2}-\d{2}$/.test(today)?today+'T18:00:00Z':today);
 if(start==null)return null;
 return {today,start,day:n=>start+(n-1)*DAY,week:k=>start+(k-1)*7*DAY};
}
export function calendarFacts(today=isoToday()){
 const p=planDates(today);if(!p)return null;
 return {today,...Object.fromEntries(PLAN_DAYS.map(n=>['day_'+n,longDate(p.day(n))])),weeks:Array.from({length:PLAN_WEEKS},(_,i)=>'week '+(i+1)+': '+longDate(p.week(i+1)))};
}
// The US public holidays that fall inside the printed plan (day 1 to the end of week 13), each with its week. The HVAC
// owner's free run of 15 Dec 2026 handled the Martin Luther King Jr. Day week three different ways in three sections,
// because each writer call met the holiday on its own: code now names every one, and the shared call decides each once
// (decisions plan_rules, server/decided-facts.mjs).
const nthWeekday=(y,m,wd,n)=>{const first=Date.UTC(y,m,1),off=(wd-new Date(first).getUTCDay()+7)%7;return first+(off+(n-1)*7)*DAY;};
const lastWeekday=(y,m,wd)=>{const last=Date.UTC(y,m+1,0),off=(new Date(last).getUTCDay()-wd+7)%7;return last-off*DAY;};
const str=v=>typeof v==='string'?v:v==null?'':String(v),arr=v=>Array.isArray(v)?v:[];
// One table: each US public holiday's id, name, date and the one matcher that finds it in a writer's text (v8, 16 Dec 2026:
// three matchers spelled it three ways, so "Presidents Day" was refused in one place and passed in another).
export const HOLIDAYS=Object.freeze([
 {id:'new_year',name:"New Year's Day",on:y=>Date.UTC(y,0,1),re:/\bnew year'?s(?: day| eve)?\b/i},
 {id:'mlk',name:'Martin Luther King Jr. Day',on:y=>nthWeekday(y,0,1,3),re:/\b(?:martin luther king(?: jr\.?)?(?: day)?|mlk(?: day)?)\b/i},
 {id:'presidents',name:"Presidents' Day",on:y=>nthWeekday(y,1,1,3),re:/\b(?:presidents'? day|washington'?s birthday)\b/i},
 {id:'memorial',name:'Memorial Day',on:y=>lastWeekday(y,4,1),re:/\bmemorial day\b/i},
 {id:'juneteenth',name:'Juneteenth',on:y=>Date.UTC(y,5,19),re:/\bjuneteenth\b/i},
 {id:'independence',name:'Independence Day',on:y=>Date.UTC(y,6,4),re:/\b(?:independence day|fourth of july|july 4(?:th)?)\b/i},
 {id:'labor',name:'Labor Day',on:y=>nthWeekday(y,8,1,1),re:/\blabor day\b/i},
 {id:'columbus',name:'Columbus Day',on:y=>nthWeekday(y,9,1,2),re:/\b(?:columbus day|indigenous peoples'? day)\b/i},
 {id:'veterans',name:'Veterans Day',on:y=>Date.UTC(y,10,11),re:/\bveterans'? day\b/i},
 {id:'thanksgiving',name:'Thanksgiving',on:y=>nthWeekday(y,10,4,4),re:/\bthanksgiving(?: day)?\b/i},
 {id:'christmas',name:'Christmas Day',on:y=>Date.UTC(y,11,25),re:/\bchristmas(?: day)?\b/i}]);
export function planHolidays(today=isoToday()){
 const p=planDates(today);if(!p)return [];
 const end=p.week(PLAN_WEEKS)+7*DAY,y=new Date(p.start).getUTCFullYear();
 return [y,y+1].flatMap(yr=>HOLIDAYS.map(h=>[h,h.on(yr)])).filter(([,t])=>t>=p.start&&t<end).sort((a,b)=>a[1]-b[1])
  .map(([h,t])=>({id:h.id,name:h.name,date:longDate(t),week:Math.floor((t-p.start)/(7*DAY))+1,day:Math.round((t-p.start)/DAY)+1}));
}
// The 30/60/90 window that holds a plan day: days 1-30, 31-60, 61 to the end.
export const windowOf=day=>day<=30?30:day<=60?60:90;
const clause=t=>str(t).replace(/\s+/g,' ').trim().replace(/[.;,\s]+$/,'');
// The one sentence that names a holiday anywhere in a Blueprint: code writes it from the decided record (decisions.holidays
// {id, moves, live}); the model decides only what moves and what still runs.
export const holidaySentence=(h,d)=>`${h.name}, ${h.date} (week ${h.week}): ${[clause(d?.moves),clause(d?.live)].filter(Boolean).join('; ')}.`;
// Each holiday inside the plan with its decided sentence; a holiday with no decision is left out (decisionsIssue refuses it first).
export function decidedHolidays(today,decisions){
 const by=new Map(arr(decisions?.holidays).filter(x=>x&&typeof x==='object').map(x=>[str(x.id),x]));
 return planHolidays(today).filter(h=>by.has(h.id)).map(h=>({...h,window:windowOf(h.day),sentence:holidaySentence(h,by.get(h.id))}));
}
// Busy seasons (v8 P2b, 16 Dec 2026; frozen v7 §C3 and PD78): a busy period the buyer named (c16_off) or the industry pack
// lists (blackouts) is one decided record {name, quote, from, to, holds, moves}. The model reads the sources and gives the
// real dates and which workflows change what a caller hears or how jobs are dispatched (holds); code works out the plan
// weeks, keeps every held go-live out of them, prints the one sentence and moves the day 60 and day 90 checks past them.
// A period outside the plan's 13 weeks is left out here.
const isoDay=v=>/^\d{4}-\d{2}-\d{2}$/.test(str(v))&&Number.isFinite(Date.parse(v+'T00:00:00Z'))?Date.parse(v+'T00:00:00Z'):null;
export function planBlackouts(today,decisions,names=new Map()){
 const p=planDates(today);if(!p)return [];
 const lastDay=PLAN_WEEKS*7,dayOf=t=>Math.floor((t-p.start)/DAY)+1;
 return arr(decisions?.blackouts).filter(b=>b&&typeof b==='object').flatMap(b=>{
  const f=isoDay(b.from),t=isoDay(b.to);if(f==null||t==null||t<f)return [];
  const a=Math.max(1,dayOf(f)),z=Math.min(lastDay,dayOf(t));if(a>z)return [];
  const from_week=Math.ceil(a/7),to_week=Math.ceil(z/7),held=arr(b.holds).map(str).filter(Boolean);
  // Two reasons keep a go-live out of a busy period: holds (it changes what a customer hears or how jobs are booked) and
  // waits (the team has no room to start it then; sim 20 Dec 2026: the writer judged "no workflow goes live during the
  // year-end close" but had nowhere to record it, so the schedule went live anyway). Code writes every go-live statement
  // from the schedule, and the writer's why clause says what the period does to the team.
  const waits=arr(b.waits).map(str).filter(id=>id&&!held.includes(id)),nm=id=>names.get(id)||id;
  const wk=id=>num(arr(decisions?.workflows).find(w=>str(w?.workflow_id)===id)?.go_live_week);
  const who=held.map(nm),span=from_week===to_week?`week ${from_week}`:`weeks ${from_week}–${to_week}`;
  const inside=arr(decisions?.workflows).map(w=>str(w?.workflow_id)).filter(id=>id&&!held.includes(id)&&!waits.includes(id)&&wk(id)>=from_week&&wk(id)<=to_week).map(nm);
  const parts=[who.length?`practice only for ${joinAnd(who)}`:'',...waits.map(id=>`${nm(id)} starts in week ${wk(id)}, when the team has room`),inside.length?`${joinAnd(inside)} still ${inside.length>1?'go':'goes'} live on schedule`:''].filter(Boolean);
  const go=(held.length||waits.length?'light weeks, ':'')+(parts.join('; ')||'no workflow is due to go live in it'),why=clause(b.why||b.moves);
  const sentence=`${clause(b.name)}, ${longDate(f)} to ${longDate(t)} (${span}): ${go}${why?'; '+why:''}.`;
  return [{name:clause(b.name),from_week,to_week,first_day:a,last_day:z,end_day:dayOf(t),holds:held,waits,sentence,windows:[[30,1,30],[60,31,60],[90,61,lastDay]].filter(([,lo,hi])=>a<=hi&&z>=lo).map(([w])=>w)}];});
}
const joinAnd=xs=>xs.length<2?xs.join(''):xs.slice(0,-1).join(', ')+' and '+xs.at(-1);
// A check never falls on a weekend or a US public holiday; day 60 and day 90 also move past a busy period that holds
// them (§C3: for a busy period both dates print).
export const offDay=t=>[0,6].includes(new Date(t).getUTCDay())||HOLIDAYS.some(h=>h.on(new Date(t).getUTCFullYear())===t);
export function checkDay(n,dates,blackouts=[]){
 if(n!==30&&n!==60&&n!==90)return {t:dates.day(n),moved:null};
 const b=n===30?null:arr(blackouts).find(x=>x.first_day<=n&&n<=x.last_day);
 // The Monday after the busy period's real last day, even past the plan's 13 weeks: a period that outlasts the plan
 // moved the check to the week after the plan, still inside it (solo free run, 16 Dec 2026: tax season to 15 April).
 let t=b?dates.week(Math.ceil((b.end_day??b.last_day)/7)+1):dates.day(n);
 while(offDay(t))t+=DAY;
 return {t,moved:t===dates.day(n)?null:{from:dates.day(n),name:b?.name||null}};
}
// The last working day before a date: what is due "before go-live" is due then, never on a weekend or holiday.
export const workingDayBefore=t=>{do t-=DAY;while(offDay(t));return t;};
// When a move puts day 60 and day 90 on one date they are one check: this opens its sentence.
export const TOGETHER='Day 60 and day 90 together: ';
// Each workflow's two rows for that one check print as one, in every file that prints the roadmap. Keyed on the code
// sentence, so a report written before it prints as it did.
export function oneCheckRows(rows){
 const out=[],joint=r=>str(r?.exit_gate).startsWith(TOGETHER);
 const parts=v=>str(v).split(/(?<=[.!?])\s+/).filter(Boolean);
 for(const r of arr(rows)){
  const i=str(r?.window)==='90'&&joint(r)?out.findIndex(x=>str(x?.window)==='60'&&x.workflow_id===r.workflow_id&&joint(x)):-1;
  if(i<0){out.push(r);continue;}
  const a=out[i],both={...a,window:'60 and 90'};
  for(const k of Object.keys(r))if(!['window','workflow_id'].includes(k)&&str(a[k])!==str(r[k]))both[k]=[...new Set([...parts(a[k]),...parts(r[k])])].join(' ');
  out[i]=both;
 }
 return out;
}
// A date the writer put on a check that code has moved (a weekend, a holiday, a busy period) prints as the check's date.
export function moveCheckDates(sections,dates,blackouts=[]){
 const moves=[30,60,90].map(n=>({n,...checkDay(n,dates,blackouts)})).filter(x=>x.moved);
 if(!moves.length)return sections;
 const bare=v=>v.replace(/ \d{4}$/,'');
 const move=s=>moves.reduce((text,x)=>{
  const from=longDate(x.moved.from),to=longDate(x.t),[,day,month]=bare(from).split(' ');
  // With its weekday the date is unmistakable; without it, only a date written right beside its day number moves.
  return text.replaceAll(from,to).replaceAll(bare(from),bare(to))
   .replace(new RegExp(`(\\b[Dd]ay ${x.n}\\b[\\s,(:–—-]{0,4})${day} ${month}(?: \\d{4})?`,'g'),(_,lead)=>lead+bare(to))
   .replace(new RegExp(`(?<![\\w-])${day} ${month}(?: \\d{4})?(?=\\s*\\([Dd]ay ${x.n}\\))`,'g'),bare(to));
 },s);
 // In place: a caller that holds a row keeps reading the row it holds.
 const walk=v=>{if(typeof v==='string')return move(v);if(v&&typeof v==='object')for(const k of Object.keys(v))if(!['fact_key','fact_quote','workflow_id'].includes(k))v[k]=walk(v[k]);return v;};
 for(const [k,v] of Object.entries(sections))sections[k]=walk(v);
 return sections;
}
// The checks that fall on a weekend or holiday, with the working day each one is held.
const checkLine=today=>{const p=planDates(today),moved=p?[30,60,90].map(n=>[n,checkDay(n,p)]).filter(([,x])=>x.moved):[];
 return moved.length?` No check falls on a weekend or holiday: ${moved.map(([n,x])=>'the day '+n+' check is held on '+longDate(x.t)).join('; ')}.`:'';};
// One line for every prompt (writer, repair and check): the dates are computed here, never by the model.
export function calendarLine(today=isoToday()){
 const c=calendarFacts(today);if(!c)return '';
 const h=planHolidays(today);
 return ` PLAN DATES (computed by the server; use these and no other): ${PLAN_DAYS.map(n=>'day '+n+' = '+c['day_'+n]).join('; ')}; any other day N is day 1 plus N-1 days. Weeks start on Mondays: ${c.weeks.join('; ')}. Never pair a day number, week number or weekday with a date that differs from these.`+checkLine(today)+(h.length?` US public holidays inside the plan: ${h.map(x=>x.name+' (id '+x.id+') on '+x.date+' (week '+x.week+')').join('; ')}. How the plan handles each is decided once in decisions.holidays (its id, what moves, what still runs), and code prints the one sentence that names it in its week row and its 30/60/90 row: never name a holiday in your own words anywhere else.`:'');
}

// PD142: page 1 carries a Blueprint ID: random and order-specific, never derived from content (the PDF's fingerprint
// lives outside the PDF). 12 characters from an alphabet with no look-alikes (no 0/O, 1/I/L), from the platform's CSPRNG.
const ID_ALPHABET='23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const BLUEPRINT_ID_RE=/^BP-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/;
export function newBlueprintId(rand=n=>crypto.getRandomValues(new Uint8Array(n))){
 const out=[];
 while(out.length<12){for(const b of rand(24)){if(b<ID_ALPHABET.length*8&&out.length<12)out.push(ID_ALPHABET[b%ID_ALPHABET.length]);}}
 const s=out.join('');return `BP-${s.slice(0,4)}-${s.slice(4,8)}-${s.slice(8)}`;
}
const text=v=>typeof v==='string'?v:'';
// What the shared sections decided, per workflow, for every later call (the facts sheet).
export function planFacts(sections={},answers={},evidence=[],today=isoToday(),pageOne=null){
 const inv=Object.fromEntries((sections['Workflow inventory']||[]).map(r=>[r?.workflow_id,r]));
 return {
  calendar:calendarFacts(today),
  // Page 1's facts, worked out in code (blueprint-plan.mjs pageOneFacts); the writer restates them, never recomputes.
  ...(pageOne?{page_one:pageOne}:{}),
  eligible_hours_week:text(String(answers.finance_eligible_hours_week??''))||null,
  tools_already_owned:text(answers.tools)||null,
  evidence_products:evidence.map(e=>({id:e.id,product:e.product})),
  workflows:(sections['Prioritized opportunities']||[]).map(r=>({workflow_id:r?.workflow_id,name:text(inv[r?.workflow_id]?.name),owner:text(r?.owner),hours_week:text(r?.hours_week),setup_effort:text(r?.effort),pilot_gate:text(r?.acceptance),stop_rule:text(r?.fallback),tools:text(inv[r?.workflow_id]?.tools)}))
 };
}
// The one rule every part, the finishing call and each repair carries (written once here, never per section).
export const FACTS_RULE=' FACTS SHEET RULE: plan_facts (when supplied) and the shared sections are the facts sheet, decided once: each workflow\'s name, owner, hours_week, setup effort (hours and the weeks they fall in), pilot gate (Prioritized opportunities acceptance), stop rule (Prioritized opportunities fallback) and tools, the tools the buyer already owns and the plan dates. Use every one exactly as stated in every record you write: the same dates and day numbers, counts (seats, licences, people, runs, cases), cadence, timing, gate and stop rule, and the same way each step is done (a saved template, an AI draft, a formula, a person); never a different number, date or way for the same step. A fact the facts sheet does not hold is stated the same way in every record you write. Show every derived number as its equation (for example 4 hours a bid x 6 bids a week = 24 hours a week); the server checks each equation, each day and week date, and each evidence ID against its product.';

// ---- checks ----
const MONTH_RE=MONTHS.join('|'),WEEKDAY_RE=WEEKDAYS.join('|');
// "Tuesday 12 January", "Tuesday, 12 January 2027", "12 January", "January 12", "Tuesday, January 12, 2027".
const DATE=`(?:(${WEEKDAY_RE}),? )?(?:(\\d{1,2}) (${MONTH_RE})|(${MONTH_RE}) (\\d{1,2})(?!\\d))(?:,? (\\d{4}))?`;
const dateAt=(m,o)=>({weekday:m[o]||null,day:Number(m[o+1]||m[o+4]),month:MONTHS.indexOf(m[o+2]||m[o+3]),year:m[o+5]?Number(m[o+5]):null});
// A date with no year is the one nearest the plan: on or after 60 days before day 1.
function resolve(d,start){
 if(!(d.day>=1&&d.day<=31)||d.month<0)return null;
 const y0=new Date(start).getUTCFullYear(),years=d.year?[d.year]:[y0-1,y0,y0+1];
 for(const y of years){const t=Date.UTC(y,d.month,d.day);if(new Date(t).getUTCDate()!==d.day)continue;if(d.year||t>=start-60*DAY)return t;}
 return null;
}
const strings=(rows)=>{const out=[];for(const r of Array.isArray(rows)?rows:[])if(r&&typeof r==='object')for(const [k,v] of Object.entries(r))if(typeof v==='string'&&!['fact_key','fact_quote','workflow_id'].includes(k))out.push([r.workflow_id||'',k,v]);return out;};
const near=(s,i,n=70)=>s.slice(Math.max(0,i-n),i+n).replace(/\s+/g,' ').trim();

// Dates beside day numbers, week numbers and weekdays. Returns [{section, issue}].
export function dateFindings(sections={},today=isoToday()){
 const p=planDates(today);if(!p)return [];
 const out=[],add=(section,issue)=>{if(!out.some(x=>x.section===section&&x.issue===issue))out.push({section,issue});};
 // Only a date written right beside the day number ("day 30 (Tuesday 12 January)", "day 30, 12 January", "day 30 is
 // 12 January"); a business or working day of a month-end close counts from the close, not from day 1.
 const dayThenDate=new RegExp(`(?<!(?:working|business|close|billing|month-end|trading) )\\b[Dd]ay (\\d{1,3})\\b([\\s,(:–—-]{0,4}(?:on |is |= |falls on |which is )?)${DATE}`,'g');
 const dateThenDay=new RegExp(`${DATE}\\s*\\((?:[Dd]ay) (\\d{1,3})\\)`,'g');
 const weekThenDate=new RegExp(`\\b[Ww]eek (\\d{1,2})\\b[\\s,(:–—-]{0,4}(?:of |starting |beginning |from )?${DATE}`,'g');
 const any=new RegExp(DATE,'g');
 // The day a check is held counts as its day: the working day after a weekend or holiday, and the date code's own
 // sentence gives for a busy period.
 const held=new Map([30,60,90].map(n=>[n,new Set([checkDay(n,p).t])])),text=Object.values(sections).flatMap(strings).map(x=>x[2]).join('\n');
 for(const m of text.matchAll(new RegExp(`Checked on ${DATE}, moved from ${DATE} \\(day (\\d+)\\)`,'g')))held.get(Number(m.at(-1)))?.add(resolve(dateAt(m,1),p.start));
 for(const m of text.matchAll(new RegExp(`${TOGETHER}${DATE}`,'g')))for(const n of [60,90])held.get(n).add(resolve(dateAt(m,1),p.start));
 for(const [section,rows] of Object.entries(sections))for(const [id,field,s] of strings(rows)){
  const where=`${id?id+' ':''}${field}`;
  for(const m of s.matchAll(any)){const d=dateAt(m,1),t=resolve(d,p.start);if(t!=null&&d.weekday&&WEEKDAYS[new Date(t).getUTCDay()]!==d.weekday)add(section,`${where} says "${m[0]}", but ${longDate(t).replace(/ \d{4}$/,'')} is a ${WEEKDAYS[new Date(t).getUTCDay()]}: use the plan dates.`);}
  const dayCheck=(n,d,shown)=>{const t=resolve(d,p.start);if(t==null||n<1||n>100)return;if(t!==p.day(n)&&!held.get(n)?.has(t))add(section,`${where} puts day ${n} on ${shown.trim()}, but day ${n} is ${longDate(p.day(n))} (day 1 is ${longDate(p.start)}): use the plan dates.`);};
  for(const m of s.matchAll(dayThenDate))dayCheck(Number(m[1]),dateAt(m,3),m[0].slice(m[0].indexOf(m[2])+m[2].length));
  for(const m of s.matchAll(dateThenDay))dayCheck(Number(m[7]),dateAt(m,1),m[0]);
  for(const m of s.matchAll(weekThenDate)){const k=Number(m[1]),t=resolve(dateAt(m,2),p.start);if(t==null||k<1||k>PLAN_WEEKS)continue;if(t<p.week(k)||t>p.week(k)+6*DAY)add(section,`${where} puts week ${k} at ${m[0].replace(/^\S+ \d+\W*/,'')}, but week ${k} runs from ${longDate(p.week(k))}: use the plan dates.`);}
 }
 return out;
}

// Each evidence ID cited beside a product names that product (E2 cited for "Claude Pro" when E2 is ChatGPT Business is a
// finding). The product a cite belongs to is read from its own clause: the words before it back to the sentence, clause
// or previous cite, else the words after it to the next one. A clause naming no evidence product is not judged.
export function evidenceIdFindings(sections={},evidence=[]){
 const items=(Array.isArray(evidence)?evidence:[]).filter(e=>/^E\d+$/.test(e?.id)&&typeof e?.product==='string'&&e.product.trim());
 if(items.length<2)return [];
 const byId=new Map(items.map(e=>[e.id,e])),stem=p=>p.trim().split(/\s+/)[0];
 const names=e=>{const own=[e.product],s=stem(e.product);if(items.filter(x=>stem(x.product)===s).length===1)own.push(s);return own;};
 const has=(clause,w)=>new RegExp(`(?<![\\w-])${w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?![\\w-])`).test(clause);
 const named=clause=>items.filter(e=>names(e).some(w=>has(clause,w)));
 const out=[],add=(section,issue)=>{if(!out.some(x=>x.section===section&&x.issue===issue))out.push({section,issue});};
 const cite=/(?<![\w-])E(\d{1,2})(?![\w-])/g;
 for(const [section,rows] of Object.entries(sections))for(const [id,field,s] of strings(rows)){
  const cites=[...s.matchAll(cite)].filter(m=>byId.has('E'+m[1])&&!/(?:365|Microsoft|M365|Office) $/.test(s.slice(Math.max(0,m.index-10),m.index)));
  // A cite in a group ("(E2, E3)", "E2 and E3") names several sources at once: its clause is not one product's.
  const grouped=i=>[[i-1,i],[i,i+1]].some(([a,b])=>a>=0&&b<cites.length&&/^[\s,/&]*(?:and|or)?[\s,/&]*$/.test(s.slice(cites[a].index+cites[a][0].length,cites[b].index)));
  cites.forEach((m,i)=>{
   if(grouped(i))return;
   const e=byId.get('E'+m[1]),from=Math.max(i?cites[i-1].index+cites[i-1][0].length:0,s.lastIndexOf('.',m.index)+1,s.lastIndexOf(';',m.index)+1,m.index-160);
   const nextCite=i+1<cites.length?cites[i+1].index:s.length,stops=[nextCite,...['.',';',','].map(c=>{const j=s.indexOf(c,m.index+m[0].length);return j<0?s.length:j;}),m.index+80];
   let clause=s.slice(from,m.index),found=named(clause);
   if(!found.length){clause=s.slice(m.index+m[0].length,Math.min(...stops));found=named(clause);}
   if(found.length&&!found.includes(e))add(section,`${id?id+' ':''}${field} cites ${e.id} for ${found.map(x=>x.product).join(' / ')} ("${near(s,m.index)}"), but ${e.id} is ${e.product}${found.map(x=>`; ${x.product} is ${x.id}`).join('')}: cite each price and fact with its own product's evidence ID.`);
  });
 }
 return out;
}

// An equation the text shows is true: "4 hours a bid x 6 bids a week = 24 hours", "USD 20 x 2 seats = USD 40",
// "3 + 4 + 5 = 12 hours". Rounded results pass (to the precision written; "about" allows 10%).
const NUM='(?:USD |\\$)?(\\d[\\d,]*(?:\\.\\d+)?%?)';
const UNIT='(?:\\s+(?!(?:x|times|equals)\\b)[A-Za-z][\\w/-]*){0,3}';
const num=s=>Number(String(s).replaceAll(',',''));
// A factor written as a percentage ("19%", "19 percent", "19 points") is a fraction of the other factor.
const PCT=/^\s*(?:%|percent\b|per cent\b|(?:percentage )?points?\b)/i;
export function arithmeticFindings(sections={}){
 const out=[],add=(section,issue)=>{if(!out.some(x=>x.section===section&&x.issue===issue))out.push({section,issue});};
 const product=new RegExp(`${NUM}${UNIT}\\s*(?:[x×*]|times)\\s*${NUM}${UNIT}(?:\\s*(?:[x×*]|times)\\s*${NUM}${UNIT})?\\s*(?:=|equals)\\s*(about |roughly |around |~\\s?)?${NUM}`,'gid');
 const sum=new RegExp(`${NUM}${UNIT}((?:\\s*\\+\\s*${NUM.replace('(\\d','(?:\\d')}${UNIT})+)\\s*=\\s*(about |roughly |around |~\\s?)?${NUM}`,'gid');
 // A match that is only the tail of a longer expression ("USD 30 x 2 seats + USD 10 = USD 70" read as "2 + 10 = 70")
 // is not judged: its first term is an operand of an operator before it.
 const tail=(s,m)=>/(?:[x×*+\-\/]|times|plus|minus)\s*(?:USD |\$)?$/i.test(s.slice(Math.max(0,m.index-12),m.index));
 const off=(got,want,shown,approx)=>{const dec=(String(shown).split('.')[1]||'').length,tol=approx?Math.max(0.1*Math.abs(want),0.5):Math.max(0.5*10**-dec,0.005*Math.abs(want));return Math.abs(got-want)>tol+1e-9;};
 for(const [section,rows] of Object.entries(sections))for(const [id,field,s] of strings(rows)){
  for(const m of s.matchAll(product)){if(tail(s,m))continue;const f=[1,2,3].filter(k=>m[k]!=null).map(k=>{const v=m[k],after=s.slice(m.indices[k][1]);return /%$/.test(v)||PCT.test(after)?num(v.replace('%',''))/100:num(v);}),want=f.reduce((a,b)=>a*b,1);// minutes x a count shown as hours (485 tickets x 5.5 minutes = about 45 hours) is the same figure in other units
   const wants=/minute|\bmins?\b/i.test(m[0])?[want,want/60]:[want];
   if(wants.every(w=>off(num(m[5]),w,m[5],!!m[4])))add(section,`${id?id+' ':''}${field} shows "${m[0].trim()}", but ${f.join(' x ')} = ${+want.toFixed(2)}: correct the result and every figure built on it.`);}
  for(const m of s.matchAll(sum)){if(tail(s,m))continue;const terms=[m[1],...[...m[2].matchAll(/(\d[\d,]*(?:\.\d+)?)/g)].map(x=>x[1])].map(num);const parts=m[2].split('+').length;if(terms.length!==parts)continue;const want=terms.reduce((a,b)=>a+b,0);if(off(num(m[4]),want,m[4],!!m[3]))add(section,`${id?id+' ':''}${field} shows "${m[0].trim()}", but ${terms.join(' + ')} = ${+want.toFixed(2)}: correct the result and every figure built on it.`);}
 }
 return out;
}

// Every code check on the facts sheet, for the sections given (a part, the finishing call, or the merged draft).
// One finding per section (the checker's verdict holds at most 12), its first issues in full and a count of the rest.
export function factsFindings(sections={},{evidence=[],today=isoToday()}={}){
 const noted=list=>list.map(f=>({...f,note:true})),money=f=>/shows "[^"]*(?:\$|\bUSD\b)/.test(f.issue);
 const all=[...noted(dateFindings(sections,today)),...noted(evidenceIdFindings(sections,evidence)),...arithmeticFindings(sections).map(f=>money(f)?f:{...f,note:true})],by=new Map();
 for(const f of all){const k=f.section+'\u0000'+(f.note?1:0),was=by.get(k)||{section:f.section,note:!!f.note,issues:[]};was.issues.push(f.issue);by.set(k,was);}
 return [...by.values()].map(({section,note,issues})=>({section,issue:'Facts sheet (code check): '+issues.slice(0,3).join(' ')+(issues.length>3?` And ${issues.length-3} more like these in this section.`:''),...(note?{note}:{red:true})}));// unmarked here is money arithmetic only: the red list
}
