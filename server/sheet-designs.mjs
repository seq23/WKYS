// Tested spreadsheet designs. The writer says which design a workflow's sheet is and gives the buyer's own names, columns
// and dates; code writes the columns and the exact formulas, so no formula is invented per Blueprint. Every formula here
// is RUN on edge rows in a real spreadsheet engine by scripts/sheet-designs-engine-test.mjs.
//
// Rules every design keeps:
//  - the same formula works in Excel and Google Sheets (no LET, FILTER, TEXTJOIN, spill or newer-than-2010 function);
//  - no "$": fixed inputs are written into the formula or read from a whole column;
//  - blank stays blank (never 0), and a date typed as text is flagged, never counted;
//  - nothing is cleared to make room for the next period: history is kept and the current figures are picked by date.

export const DESIGN_USES=Object.freeze(['periodic-report','clock-log','follow-up','checklist','reminder-log','time-log']);
// The longest code-written sheet text. assessment-structure adds it to the Build steps ceiling, so it never takes the
// writer's own room; a design whose text is longer is not used, and the sheet stays the writer's.
export const DESIGN_TEXT_MAX=5200;
// Formulas are filled to FILL_ROWS in the supplied file; summaries read to LAST_ROW and count any row typed past the
// formulas, so a log that outgrows them says so instead of dropping rows from its figures.
import {APPROVER,namedApprover} from './approver.mjs';
import {offDay,planDates} from './plan-facts.mjs';
const FILL_ROWS=500,LAST_ROW=5000;

const str=v=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/gu,' ').trim():'';
const arr=v=>Array.isArray(v)?v:[];
const names=v=>arr(v).map(str).filter(Boolean);
const need=(ok,why)=>{if(!ok)throw new Error(why);};
export const colLetter=i=>{let s='';for(i++;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;};
const q=v=>'"'+str(v).replace(/"/g,'""')+'"';
// A space after each comma (outside quotes) so a long formula wraps in print instead of running off the page.
const spaced=f=>f.replace(/("(?:[^"]|"")*")|,/g,(m,quoted)=>quoted||', ');
const serial=iso=>{const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(str(iso));need(m,'a date must be written yyyy-mm-dd');const t=Date.UTC(+m[1],+m[2]-1,+m[3]);need(new Date(t).toISOString().startsWith(m[0]),'no such date');return t/86400000+25569;};
const clock=(v,fallback)=>{const m=/^(\d{1,2}):(\d\d)$/.exec(str(v)||fallback);need(m&&+m[1]<=24&&+m[2]<60&&(+m[1]<24||+m[2]===0),'a time must be written hh:mm');return +m[1]*60+ +m[2];};
const dayPart=min=>min===1440?'1':`TIME(${Math.floor(min/60)},${min%60},0)`;
const weekendOf=v=>{const w=str(v)||'0000011';need(/^[01]{7}$/.test(w)&&w!=='1111111','weekend is seven characters, Monday first, 1 = closed');return w;};
const whole=(v,fallback,min,max)=>{const n=v===undefined||v===null||v===''?fallback:Number(v);need(Number.isInteger(n)&&n>=min&&n<=max,'a whole number is needed');return n;};
const HOL='Holidays!A:A';
const EDGE_RULES=Object.freeze(['no_date','no_count','recurring','closed','empty_rows']);
const FIRST='MAX(Settings!D:D)';
// The words a worked column can show. Status columns are printed beside their headings, so the plan never names another.
const STATUS_KEYS=new Set(['status','flag','action']);
const ON_TIME=Object.freeze(['Yes','No','Open']);
const CLOCK_CHECK=Object.freeze(['Add the logged time','Fix a time typed as text','A time is earlier than the logged time']);
// The one "now" every open row is measured against: blank Settings column B means the real time.
const NOW='IF(COUNT(Settings!B:B)=0,NOW(),MAX(Settings!B:B))';
const settingsTab=()=>({name:'Settings',note:'As of date and time in B1: leave it blank to use now.',cells:[{ref:'A1',v:'As of (blank = now)'}]});
// Rows logged before the first live day are the old way, copied in for a baseline: no draft and no yes existed then, so
// a sent one is timed on its hours alone. A blank D1 keeps the yes test on every row.
const LIVE_DAY='MAX(Settings!D:D)';
const liveSettings=from=>{const s=settingsTab(),first=/^\d{4}-\d\d-\d\d$/.test(str(from));
 return {...s,cells:[...s.cells,{ref:'C1',v:'First live day (blank = every row needs its yes)'},...(first?[{ref:'D1',v:serial(from),fmt:'date'}]:[])],
  note:`${s.note} D1 is the first live day${first?`, already ${from}`:''}: a row logged before it is the old way, copied in for the baseline, and is timed on hours alone with no yes needed.`};};
const holidaysTab=list=>({name:'Holidays',note:'Holiday dates in column A from row 1, no heading.',cells:arr(list).map((d,i)=>({ref:'A'+(i+1),v:serial(d),fmt:'date'}))});

// Columns by key, in order. col(key) is the column letter; typed columns take the buyer's own name (labels) and filler.
// The yes columns are filled by the person who gives the final yes, said the same way everywhere: "the Approver" (approver.mjs).
// A heading that named them by title takes the word too; a business of one ("You") keeps it. Other columns keep their titles.
const YES_COLUMNS=new Set(['yes','yes_at']);
function yesColumn(label,filler,{approver,access,owner}={}){
 if(!filler||/^you$/i.test(filler))return {label,filler};
 const split=s=>s.split(/\s+(?:or|and)\s+|\/|,\s*/i).map(x=>x.trim().replace(/^the\s+/i,'')).filter(Boolean);
 const all=split(filler),titles=all.filter(x=>x.toLowerCase()!=='approver');
 // A yes column someone other than the approver fills records their own step, not the final yes, so it keeps their title
 // (private equity sample 28 Dec 2026: the claims lead's two columns read "the Approver" on one page and were locked to the
 // claims lead on the next).
 const yes=split(namedApprover(approver)).map(x=>x.toLowerCase()).filter(x=>x!=='approver');
 if(yes.length&&all.length===titles.length&&!titles.some(t=>yes.includes(t.toLowerCase())))return {label,filler};
 let out=label;
 for(const t of titles)out=out.replace(new RegExp('(?<![A-Za-z])'+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![A-Za-z])','g'),'Approver');
 // An approver the access rows never let into this file cannot type in it: the owner records their yes (buyer read,
 // 28 Dec 2026: the approver was told to fill the yes columns of a tracker they had no access to).
 const low=v=>String(v||'').trim().toLowerCase(),people=(Array.isArray(access)?access:[]).map(a=>low(a?.person)).filter(Boolean);
 const shut=yes.length>0&&people.length>0&&!yes.includes('you')&&!yes.includes(low(owner))&&!people.some(p=>p.includes('approver')||yes.some(t=>p.includes(t)||t.includes(p)));
 return {label:out.replace(/Approver(?:\s*(?:or|\/|,)\s*Approver)+/g,'Approver'),filler:shut?(String(owner||'').trim()||'you'):APPROVER};
}
function table(spec,defs){
 const labels=spec.labels||{},who=spec.who||{};
 const named=([key,name,fmt,extra={}])=>{const given={label:str(labels[key]),filler:str(who[key])},x=YES_COLUMNS.has(key)?yesColumn(given.label,given.filler,spec):given;
  return {key,name:x.label||name,who:extra.f?'formula':x.filler||'typed',fmt,...extra};};
 // An extra heading the design already carries (a second "Brief line") is that column, not a new one.
 const own=new Set(defs.filter(d=>!/^more\d/.test(d[0])).map(d=>named(d).name.toLowerCase()));
 const columns=defs.filter(d=>!(/^more\d/.test(d[0])&&own.has(named(d).name.toLowerCase()))).map(named);
 need(new Set(columns.map(c=>c.name.toLowerCase())).size===columns.length,'two columns share a name');
 const at=key=>colLetter(columns.findIndex(c=>c.key===key));
 return {columns,at};
}
const moreCols=spec=>names(spec.more).map((n,i)=>['more'+i,n,'text']);
const logTab=(name,columns)=>({name,columns,fill:FILL_ROWS});
const summaryTab=rows=>({name:'Summary',cells:rows.flatMap(([label,f,fmt],i)=>[{ref:'A'+(i+1),v:label},{ref:'B'+(i+1),f,fmt:fmt||'number'}])});
const range=(tab,letter)=>`${tab}!${letter}2:${letter}${LAST_ROW+1}`;
const PAST='Rows with no formulas yet (fill row 2 down to them)';
const past=(tab,typed,worked)=>`SUMPRODUCT((${range(tab,typed)}<>"")*(${range(tab,worked)}=""))`;
const countIs=(r,word)=>`SUMPRODUCT((${r}=${q(word)})*1)`;

// ---- (b) work log with a clock in working hours -------------------------------------------------------------------
function clockLog(spec){
 const start=clock(spec.day_start,'09:00'),end=clock(spec.day_end,'17:00'),wk=weekendOf(spec.weekend),target=Number(spec.target_hours);
 need(end>start,'day_end must be after day_start');need(Number.isFinite(target)&&target>0&&target<=2000,'target_hours is needed');
 // The clock stops only when the item is sent: the person waiting has nothing until then, so a row drafted or reviewed on
 // time and never sent does not pass (buyer read pe-3, item 4). The model no longer picks an earlier stop.
 const S=dayPart(start),E=dayPart(end),W=`${q(wk)},${HOL}`,L=end-start;
 const net=(a,b)=>`NETWORKDAYS.INTL(${a},${b},${W})`;
 // Working hours from a to b: whole working days between them, plus the part of the last day, less the part of the first.
 const hours=(a,b)=>`24*((${net(a,b)}-1)*(${E}-${S})+IF(${net(b,b)},MEDIAN(MOD(${b},1),${E},${S}),${E})-MEDIAN(${net(a,a)}*MOD(${a},1),${E},${S}))`;
 const item=str(spec.item)||'Item';
 let t;const c=(key,r)=>t.at(key)+r;
 const blank=r=>`${c('logged',r)}=""`,times=['logged','drafted','reviewed','yes_at','sent'];
 const list=r=>times.map(k=>c(k,r)).join(',');
 const oldWay=r=>`${c('logged',r)}<${LIVE_DAY}`;
 t=table(spec,[
  ['item',item,'text'],...moreCols(spec),
  ['logged','Logged at','datetime'],['drafted','Drafted at','datetime'],['reviewed','Reviewed at','datetime'],
  ['yes','Yes?','text',{choices:['Yes','No']}],['yes_at','Yes at','datetime'],['sent','Sent at','datetime'],
  ['check','Check','text',{shows:CLOCK_CHECK,f:r=>`IF(${blank(r)},IF(COUNTA(${list(r)})+COUNTA(${c('item',r)})>0,"Add the logged time",""),IF(COUNTA(${list(r)})>COUNT(${list(r)}),"Fix a time typed as text",IF(MIN(${list(r)})<${c('logged',r)},"A time is earlier than the logged time","")))`}],
  ['starts','Clock starts','datetime',{f:r=>{const a=c('logged',r);return `IF(OR(${blank(r)},NOT(ISNUMBER(${a}))),"",IF(AND(${net(a,a)}=1,MOD(${a},1)<${E}),INT(${a})+MAX(MOD(${a},1),${S}),WORKDAY.INTL(INT(${a}),1,${W})+${S}))`;}}],
  ['due','Due by','datetime',{f:r=>{const a=c('starts',r),m=`(ROUND((MOD(${a},1)-${S})*1440,0)+${Math.round(target*60)})`;return `IF(${a}="","",WORKDAY.INTL(INT(${a}),INT((${m}-1)/${L}),${W})+${S}+(${m}-INT((${m}-1)/${L})*${L})/1440)`;}}],
  ['hours','Working hours used','number',{f:r=>{const stopAt=c('sent',r);return `IF(OR(${blank(r)},${c('check',r)}<>""),"",ROUND(${hours(c('logged',r),`IF(${stopAt}="",${NOW},${stopAt})`)},2))`;}}],
  // A response that went out without its yes, or before it, was never on time (free run, 27 Dec 2026).
  ['ontime','On time','text',{shows:ON_TIME,f:r=>`IF(${c('hours',r)}="","",IF(${c('sent',r)}<>"",IF(AND(NOT(${oldWay(r)}),OR(${c('yes',r)}<>"Yes",AND(${c('yes_at',r)}<>"",${c('sent',r)}<${c('yes_at',r)}))),"No",IF(${c('hours',r)}<=${target},"Yes","No")),IF(${c('hours',r)}>${target},"No","Open")))`}],
  ['status','Status','text',{shows:[...CLOCK_CHECK,'SENT WITHOUT A YES','Sent: add the time of the yes','SENT BEFORE THE YES','Sent','Sent before go-live','Refused: redraft','Add the time of the yes','Ready to send','Waiting for the yes','Waiting for review','Waiting for a draft'],f:r=>`IF(${c('check',r)}<>"",${c('check',r)},IF(${blank(r)},"",IF(${c('sent',r)}<>"",IF(${oldWay(r)},"Sent before go-live",IF(${c('yes',r)}<>"Yes","SENT WITHOUT A YES",IF(${c('yes_at',r)}="","Sent: add the time of the yes",IF(${c('sent',r)}<${c('yes_at',r)},"SENT BEFORE THE YES","Sent")))),IF(${c('yes',r)}="No","Refused: redraft",IF(${c('yes',r)}="Yes",IF(${c('yes_at',r)}="","Add the time of the yes","Ready to send"),IF(${c('reviewed',r)}<>"","Waiting for the yes",IF(${c('drafted',r)}<>"","Waiting for review","Waiting for a draft")))))))`}]
 ]);
 const on=range('Log',t.at('ontime')),st=range('Log',t.at('status'));
 // One week's share beside the all-time one, so a weekly pass bar reads a cell the file has (buyer read pe-3, item 2).
 const logged=range('Log',t.at('logged')),week=`(${logged}>=B10)*(${logged}<B10+7)`;
 const today=`INT(${NOW})`,monday=d=>`${d}-WEEKDAY(${d},3)`;
 const summary=summaryTab([
   ['Rows logged',`SUMPRODUCT((${range('Log',t.at('logged'))}<>"")*1)`],
   ['On time',countIs(on,'Yes')],['Late',countIs(on,'No')],['Open, still inside the time',countIs(on,'Open')],
   // Every logged row counts except one that is open and not yet due: a row that needs fixing counts against the share.
   ['On-time share of rows that are finished or overdue',`IF(B1-B4=0,"",B2/(B1-B4))`,'percent'],
   ['Sent without a yes, or before it',`${countIs(st,'SENT WITHOUT A YES')}+${countIs(st,'SENT BEFORE THE YES')}`],
   ['Rows to fix',`SUMPRODUCT((${range('Log',t.at('check'))}<>"")*1)`],
   [PAST,past('Log',t.at('logged'),t.at('status'))]]);
 summary.cells.push({ref:'A9',v:'Week to show: type any date in it in B9 (blank = this week)'},
  {ref:'A10',v:'That week starts'},{ref:'B10',f:`IF(B9="",${monday(today)},${monday('B9')})`,fmt:'date'},
  {ref:'A11',v:'On-time share that week'},{ref:'B11',f:`IF(SUMPRODUCT(${week})-SUMPRODUCT(${week}*(${on}="Open"))=0,"",SUMPRODUCT(${week}*(${on}="Yes"))/(SUMPRODUCT(${week})-SUMPRODUCT(${week}*(${on}="Open"))))`,fmt:'percent'});
 return {tabs:[logTab('Log',t.columns),liveSettings(spec.from),holidaysTab(spec.holidays),summary],
  kept:'every row stays in Log; nothing is moved or cleared',
  pass:`Summary B5 (all rows) or B11 (one week, set by B9), the share logged-to-sent within ${target} working hours; B6 and B8 must be 0`};
}

// ---- (c) follow-up tracker ----------------------------------------------------------------------------------------
function followUp(spec){
 const soon=whole(spec.soon_days,7,0,365),stale=whole(spec.stale_days,7,1,365),item=str(spec.item)||'Action';
 const word=str(spec.done_word),done=/^[A-Za-z][A-Za-z ]{0,19}$/.test(word)&&!/^(open|blocked)$/i.test(word)?word:'Done';
 let t;const c=(key,r)=>t.at(key)+r;
 t=table(spec,[
  ['item',item,'text'],...moreCols(spec),['owner','Owner','text'],['due','Due date','date'],
  ['status','Status','text',{choices:['Open','Blocked',done]}],['latest','Latest update','text'],['blocker','Blocker','text'],['updated','Updated on','date'],
  ['flag','Flag','text',{shows:[done,'Needs a decision','No owner','No due date','Fix the due date','Overdue','Due soon','Not updated','On track'],f:r=>{const today=`INT(${NOW})`,d=c('due',r),u=c('updated',r);return `IF(${c('item',r)}="","",IF(${c('status',r)}=${q(done)},${q(done)},IF(${c('status',r)}="Blocked","Needs a decision",IF(${c('owner',r)}="","No owner",IF(${d}="","No due date",IF(NOT(ISNUMBER(${d})),"Fix the due date",IF(${today}>${d},"Overdue",IF(${d}-${today}<=${soon},"Due soon",IF(ISNUMBER(${u}),IF(${today}-${u}>${stale},"Not updated","On track"),"Not updated")))))))))`;}}],
  // One line per row for the meeting brief or a prompt: a blank reads as words, never as 0.
  ['brief','Brief line','text',{f:r=>`IF(${c('item',r)}="","",${c('item',r)}&" | owner "&IF(${c('owner',r)}="","not set",${c('owner',r)})&" | due "&IF(${c('due',r)}="","not set",TEXT(${c('due',r)},"yyyy-mm-dd"))&" | "&${c('flag',r)}&" | latest: "&IF(${c('latest',r)}="","not updated",${c('latest',r)})&" | blocker: "&IF(${c('blocker',r)}="","none entered",${c('blocker',r)}))`}]
 ]);
 const f=range('Tracker',t.at('flag'));
 return {tabs:[logTab('Tracker',t.columns),settingsTab(),summaryTab([...['Needs a decision','Overdue','Due soon','No owner','No due date','Not updated','On track',done].map(w=>[w,countIs(f,w)]),
   [PAST,past('Tracker',t.at('item'),t.at('flag'))]]),...(spec.export_lines?[linesTab(spec.export_lines)]:[])],
  kept:`finished rows stay, marked ${done}`,
  pass:'Summary B1, B2, B4 and B5: what still needs a decision, a date or an owner'};
}

// One question a line from dated export rows, so no record goes into an AI to write it (panel wkys-safe-to-paste D8).
function linesTab(labels){
 const typed=(key,name,fmt)=>({key,name:str(labels?.[key])||name,who:'typed',fmt});
 return {name:'Lines',fill:FILL_ROWS,columns:[typed('date','Date','date'),typed('text','Payee','text'),typed('amount','Amount','number'),
  {key:'question',name:'Question',who:'formula',fmt:'text',f:r=>`IF(COUNTA(A${r}:C${r})=0,"",IF(OR(A${r}="",TRIM(B${r})="",C${r}="",NOT(ISNUMBER(A${r})),NOT(ISNUMBER(C${r}))),"CHECK",TEXT(A${r},"mmm d")&", "&TRIM(B${r})&", "&TEXT(C${r},"#,##0.00")&": what was this for?"))`}]};
}

// ---- (d) month-end or per-client checklist ------------------------------------------------------------------------
function checklist(spec){
 const steps=names(spec.steps);need(steps.length>=1,'a checklist needs its steps');
 const day=whole(spec.due_day,null,1,23),wk=weekendOf(spec.weekend),money=spec.money_check===true,item=str(spec.item)||'Client';
 let t;const c=(key,r)=>t.at(key)+r;
 const stepRange=r=>`${c('step0',r)}:${c('step'+(steps.length-1),r)}`;
 // A step is answered by Yes, or by n/a where it does not apply (a client with no card). Open items left blank is none.
 const answered=r=>`COUNTIF(${stepRange(r)},"Yes")+COUNTIF(${stepRange(r)},"n/a")`;
 const tied=r=>money?[`${c('difference',r)}<>""`,`${c('difference',r)}=0`]:[];
 // A month before the checklist began has no steps to answer: it is the starting figure the plan measures against
 // (free run, 27 Dec 2026: the printed setup typed November's closes and all 22 read "not complete").
 const first=spec.from?serial(spec.from):null;
 const earlier=r=>`AND(COUNT(Settings!D:D)>0,ISNUMBER(${c('monthend',r)}),${c('monthend',r)}<${FIRST}${tied(r).map(x=>','+x).join('')})`;
 const complete=r=>`OR(AND(${[`${answered(r)}=${steps.length}`,...tied(r)].join(',')}),${earlier(r)})`;
 t=table(spec,[
  ['item',item,'text'],['month','Month (any date in it)','date'],...steps.map((s,i)=>['step'+i,s,'text']),
  ...(money?[['open','Open items left','number'],['difference','Difference','number']]:[]),['closed','Closed date','date'],
  ['monthend','Month end','date',{f:r=>`IF(ISNUMBER(${c('month',r)}),EOMONTH(${c('month',r)},0),"")`}],
  ['due','Due by','date',{f:r=>`IF(${c('monthend',r)}="","",WORKDAY.INTL(${c('monthend',r)},${day},${q(wk)},${HOL}))`}],
  ['status','Status','text',{shows:['Open','Overdue','Closed','Marked closed, not complete','Held: see the reason','Fix the month'],f:r=>`IF(OR(${c('item',r)}="",${c('month',r)}=""),"",IF(NOT(ISNUMBER(${c('month',r)})),"Fix the month",IF(${c('closed',r)}<>"",IF(${complete(r)},"Closed","Marked closed, not complete"),IF(INT(${NOW})>${c('due',r)},"Overdue",IF(COUNTA(${stepRange(r)})>${answered(r)},"Held: see the reason","Open")))))`}],
  ['ontime','Closed on time','text',{shows:ON_TIME,f:r=>`IF(${c('status',r)}="","",IF(${c('status',r)}="Closed",IF(${c('closed',r)}<=${c('due',r)},"Yes","No"),IF(INT(${NOW})>${c('due',r)},"No","Open")))`}]
 ]);
 const me=range('Checklist',t.at('monthend')),on=range('Checklist',t.at('ontime'));
 const inMonth=word=>`SUMPRODUCT((${me}=B2)*(${on}=${q(word)}))`;
 const settings=settingsTab();
 if(first){settings.cells=[{ref:'C1',v:'First month run from this checklist'},{ref:'D1',v:first,fmt:'date'}];
  settings.note+=` D1 is already ${spec.from}, the first month run from this checklist: a row for an earlier month is a starting figure and reads Closed with ${money?'its Closed date and a Difference of 0':'its Closed date'}, no step cells needed.`;}
 return {tabs:[logTab('Checklist',t.columns),settings,holidaysTab(spec.holidays),
   {name:'Summary',cells:[{ref:'A1',v:'Month to report (any date in it)'},{ref:'A2',v:'Its month end'},{ref:'B2',f:`IF(ISNUMBER(B1),EOMONTH(B1,0),"")`,fmt:'date'},
    ...[['Rows for the month',`IF(B2="","",SUMPRODUCT((${me}=B2)*1))`],['Closed on time',`IF(B2="","",${inMonth('Yes')})`],['Late or overdue',`IF(B2="","",${inMonth('No')})`],['Share of all rows closed on time',`IF(B2="","",IF(B3=0,"",B4/B3))`,'percent'],[PAST,past('Checklist',t.at('item'),t.at('status'))+`-SUMPRODUCT((${range('Checklist',t.at('item'))}<>"")*(${range('Checklist',t.at('month'))}="")*(${range('Checklist',t.at('status'))}=""))`]]
     .flatMap(([label,f,fmt],i)=>[{ref:'A'+(i+3),v:label},{ref:'B'+(i+3),f,fmt:fmt||'number'}])]}],
  kept:'every month stays in Checklist; each new month is new rows underneath',
  pass:`Summary B6: the share of all rows Closed by working day ${day}; type Yes in each step cell, or n/a where a step does not apply; a written reason holds a row, it never closes it`};
}

// ---- (e) reminder log (days overdue, the next reminder, settled stops it); also renewals and repeats ---------------
function reminderLog(spec){
 const offsets=arr(spec.offsets).map(Number);need(offsets.length>=1&&offsets.every((o,i)=>Number.isInteger(o)&&Math.abs(o)<=400&&(!i||o>offsets[i-1])),'offsets are whole days from the date, rising');
 const wk=weekendOf(spec.weekend),item=str(spec.item)||'Invoice';
 let t;const c=(key,r)=>t.at(key)+r;
 const sent=offsets.map((_,i)=>'sent'+i),sentList=r=>sent.map(k=>c(k,r)).join(',');
 // A reminder that falls on a closed day goes out the next working day.
 const open=x=>`WORKDAY.INTL(${x}-1,1,${q(wk)},${HOL})`;
 const next=r=>{let f='""';for(let i=offsets.length-1;i>=0;i--){const at=`${c('date',r)}${offsets[i]<0?offsets[i]:'+'+offsets[i]}`;f=`IF(${c(sent[i],r)}="",${open(i?`MAX(${at},${c(sent[i-1],r)}+1)`:at)},${f})`;}return f;};
 t=table(spec,[
  ['item',item,'text'],...moreCols(spec),['date','Due date','date'],['settled','Settled on','date'],
  ...offsets.map((o,i)=>[sent[i],`Reminder ${i+1} sent on (${o<0?-o+' days before':o?o+' days after':'on the date'})`,'date']),
  ['past','Days past the date','number',{f:r=>`IF(OR(${c('item',r)}="",${c('settled',r)}<>"",NOT(ISNUMBER(${c('date',r)}))),"",MAX(0,INT(${NOW})-${c('date',r)}))`}],
  ['next','Next reminder due','date',{f:r=>`IF(OR(${c('item',r)}="",${c('settled',r)}<>"",NOT(ISNUMBER(${c('date',r)})),COUNTA(${sentList(r)})>COUNT(${sentList(r)})),"",${next(r)})`}],
  ['action','What to do','text',{shows:['Send reminder 1 now','Reminder 1 on <date>','Settled: send nothing','All reminders sent: decide the next step','Add the date','Fix the date','Fix a sent date'],f:r=>`IF(${c('item',r)}="","",IF(${c('settled',r)}<>"","Settled: send nothing",IF(${c('date',r)}="","Add the date",IF(NOT(ISNUMBER(${c('date',r)})),"Fix the date",IF(COUNTA(${sentList(r)})>COUNT(${sentList(r)}),"Fix a sent date",IF(${c('next',r)}="","All reminders sent: decide the next step",IF(INT(${NOW})>=${c('next',r)},"Send reminder "&(COUNT(${sentList(r)})+1)&" now","Reminder "&(COUNT(${sentList(r)})+1)&" on "&TEXT(${c('next',r)},"yyyy-mm-dd"))))))))`}]
 ]);
 const a=range('Reminders',t.at('action'));
 return {tabs:[logTab('Reminders',t.columns),settingsTab(),holidaysTab(spec.holidays),summaryTab([
   ['Reminders to send now',`SUMPRODUCT((LEFT(${a},5)="Send ")*1)`],
   ['All reminders sent, still not settled',countIs(a,'All reminders sent: decide the next step')],
   ['Rows with no date or a date to fix',`${countIs(a,'Add the date')}+${countIs(a,'Fix the date')}+${countIs(a,'Fix a sent date')}`],
   [PAST,past('Reminders',t.at('item'),t.at('action'))]])],
  kept:'settled rows stay with their settled date',
  pass:'Summary B1 is zero at the end of each working day'};
}

// ---- (a) periodic report from exports -----------------------------------------------------------------------------
function periodicReport(spec){
 const period=str(spec.period)||'week';need(['week','month'].includes(period),'period is week or month');
 const cols=names(spec.columns),measures=arr(spec.measures);need(cols.length>=1&&measures.length>=1,'a report needs export columns and measures');
 const t=table(spec,[['file_date','File date','date'],...cols.map((n,i)=>['c'+i,n,'text'])]);
 const letter=name=>{const i=cols.findIndex(n=>n.toLowerCase()===str(name).toLowerCase());need(i>=0,'a measure names a column the export does not have: '+str(name));return t.at('c'+i);};
 const whereOf=m=>m.where?`,Data!${letter(m.where.column)}:${letter(m.where.column)},${q(m.where.value)}`:'';
 // A figure for one file date: blank when that file holds nothing to add up, never 0.
 const total=(col,date,m)=>`IF(COUNTIFS(Data!A:A,${date},Data!${col}:${col},"<>"${whereOf(m)})=0,"",SUMIFS(Data!${col}:${col},Data!A:A,${date}${whereOf(m)}))`;
 const value=(m,date)=>{
  if(m.count===true)return `IF(COUNTIF(Data!A:A,${date})=0,"",COUNTIFS(Data!A:A,${date}${whereOf(m)}))`;
  const top=total(letter(m.sum),date,m);if(!str(m.per))return top;
  const under=total(letter(m.per),date,m);
  return `IF(${top}="","",IF(${under}="","",IF(${under}=0,"",${top}/${under})))`;
 };
 const stale=period==='week'?'B2>=B3+7':'B2>=EDATE(B3,1)';
 // "Last" is the newest file from before this week (Monday) or month: a second save of this period is never its own past.
 const start=period==='week'?'B3-WEEKDAY(B3,3)':'EOMONTH(B3,-1)+1';
 const cells=[
  {ref:'A1',v:'Report date (blank = today)'},{ref:'A2',v:'Reporting as of'},{ref:'B2',f:'IF(B1="",TODAY(),B1)',fmt:'date'},
  {ref:'A3',v:'This file is dated'},{ref:'B3',f:'IF(COUNTIF(Data!A:A,">"&B2)>=COUNT(Data!A:A),"",LARGE(Data!A:A,COUNTIF(Data!A:A,">"&B2)+1))',fmt:'date'},
  {ref:'A4',v:'Last file is dated'},{ref:'B4',f:`IF(B3="","",IF(COUNTIF(Data!A:A,">="&(${start}))>=COUNT(Data!A:A),"",LARGE(Data!A:A,COUNTIF(Data!A:A,">="&(${start}))+1)))`,fmt:'date'},
  // COUNTA counts the heading; COUNT does not.
  {ref:'A5',v:'File check'},{ref:'B5',f:`IF(COUNTA(Data!A:A)-1>COUNT(Data!A:A),"FIX: a file date is typed as text",IF(B3="","NO FILE",IF(${stale},"NO CURRENT FILE: the newest is "&TEXT(B3,"yyyy-mm-dd"),"OK")))`},
  ...['Measure','This '+period,'Last '+period,'Change','Target','Against target','Source total (type it from the system)','Tie-out'].map((v,i)=>({ref:colLetter(i)+'7',v}))];
 measures.forEach((m,i)=>{
  need(m&&str(m.name),'a measure needs a name');need(m.count===true||str(m.sum),'a measure counts rows or sums a column');
  const r=8+i,fmt=str(m.per)?'ratio':'number';
  const target=str(m.target_column)?total(letter(m.target_column),'B3',m):(m.target===undefined||m.target===null||m.target===''?null:Number(m.target));
  need(target===null||typeof target==='string'||Number.isFinite(target),'a target is a number or a column');
  cells.push({ref:'A'+r,v:str(m.name)},
   {ref:'B'+r,f:`IF(B5<>"OK","",${value(m,'B3')})`,fmt},
   {ref:'C'+r,f:`IF(OR(B5<>"OK",B4=""),"",${value(m,'B4')})`,fmt},
   {ref:'D'+r,f:`IF(OR(B${r}="",C${r}=""),"",B${r}-C${r})`,fmt},
   typeof target==='number'?{ref:'E'+r,v:target,fmt}:target?{ref:'E'+r,f:`IF(B5<>"OK","",${target})`,fmt}:{ref:'E'+r,v:''},
   {ref:'F'+r,f:`IF(OR(B${r}="",E${r}=""),"",IF(B${r}${m.lower_is_better===true?'<=':'>='}E${r},"Met","Missed"))`},
   {ref:'H'+r,f:`IF(B${r}="","",IF(G${r}="","Not checked",IF(ABS(B${r}-G${r})<0.005,"Ties","DOES NOT TIE")))`});
 });
 const dataTab={name:'Data',columns:t.columns,fill:0,note:`Each export goes underneath the last one with its date in ${t.columns[0].name} (a folder query takes the date from the file name). Rows are never removed.`};
 return {tabs:[dataTab,{name:'Report',cells}],
  kept:'every export stays in Data, so any past report returns by typing its date in Report B1',
  pass:'Report B5 reads OK and column H reads Ties before the report is sent'};
}

// ---- (f) time log: the same thing measured the same way before and after ------------------------------------------
function timeLog(spec){
 const flows=names(spec.workflows);need(flows.length>=1,'a time log needs its workflows');
 const span=v=>{const [a,b]=arr(v);need(a&&b,'before and after are each [from, to]');const s=[serial(a),serial(b)];need(s[1]>=s[0],'a span ends after it starts');return s;};
 const before=span(spec.before),after=span(spec.after);need(after[0]>before[1],'after starts when before has ended');
 let t;const c=(key,r)=>t.at(key)+r;
 t=table(spec,[
  ['date','Date','date'],['who','Who','text'],['workflow','Workflow','text',{choices:flows}],['items','Items done','number'],['minutes','Minutes','number'],
  ['span','Before or after','text',{shows:['Before','After','Outside both','Fix the date'],f:r=>`IF(${c('date',r)}="","",IF(NOT(ISNUMBER(${c('date',r)})),"Fix the date",IF(AND(${c('date',r)}>=${before[0]},${c('date',r)}<=${before[1]}),"Before",IF(AND(${c('date',r)}>=${after[0]},${c('date',r)}<=${after[1]}),"After","Outside both"))))`}],
  ['check','Check','text',{shows:['Add the minutes','Add the items done','Add the workflow'],f:r=>`IF(${c('date',r)}&${c('workflow',r)}&${c('minutes',r)}="","",IF(NOT(ISNUMBER(${c('minutes',r)})),"Add the minutes",IF(NOT(ISNUMBER(${c('items',r)})),"Add the items done",IF(${c('workflow',r)}="","Add the workflow",""))))`}]
 ]);
 const col=k=>range('Time',t.at(k));
 const sum=(k,row,word)=>`SUMPRODUCT((${col('workflow')}=A${row})*(${col('span')}=${q(word)})*(${col('check')}=""),${col(k)})`;
 const rows=(row,word)=>`SUMPRODUCT((${col('workflow')}=A${row})*(${col('span')}=${q(word)})*(${col('check')}=""))`;
 // Working days, as the plan counts its window: a span with a holiday in it is 4 days, not 5, and a week is 5 of them.
 const working=([from,to])=>Array.from({length:to-from+1},(_,i)=>(from+i-25569)*864e5).filter(t=>!offDay(t)).length;
 const days={Before:working(before)||1,After:working(after)||1},said=n=>`${n} working day${n===1?'':'s'}`;
 const cells=['Workflow','Rows before','Rows after','Minutes per item before','Minutes per item after','Minutes per week before','Minutes per week after'].map((v,i)=>({ref:colLetter(i)+'1',v}));
 flows.forEach((name,i)=>{const r=i+2;cells.push({ref:'A'+r,v:name},
  {ref:'B'+r,f:rows(r,'Before'),fmt:'number'},{ref:'C'+r,f:rows(r,'After'),fmt:'number'},
  ...[['D','B','Before'],['E','C','After']].map(([x,n,word])=>({ref:x+r,f:`IF(OR(${n}${r}=0,${sum('items',r,word)}=0),"",${sum('minutes',r,word)}/${sum('items',r,word)})`,fmt:'ratio'})),
  ...[['F','B','Before'],['G','C','After']].map(([x,n,word])=>({ref:x+r,f:`IF(${n}${r}=0,"",${sum('minutes',r,word)}*5/${days[word]})`,fmt:'ratio'})));});
 cells.push({ref:'A'+(flows.length+3),v:`Before is ${said(days.Before)} and after is ${said(days.After)}: compare per item and per week, both already worked to the same basis.`},
  {ref:'A'+(flows.length+4),v:PAST},{ref:'B'+(flows.length+4),f:past('Time',t.at('date'),t.at('span')),fmt:'number'});
 return {tabs:[logTab('Time',t.columns),{name:'Summary',cells}],
  kept:'before and after rows stay in the one tab',
  pass:'Summary columns D to G, the same workflow before and after; a row with a Check is left out until fixed'};
}

const BUILDERS=Object.freeze({'periodic-report':periodicReport,'clock-log':clockLog,'follow-up':followUp,checklist,'reminder-log':reminderLog,'time-log':timeLog});

// Every formula as it is printed and as it is run: the text and the file never differ.
const printed=tab=>({...tab,...(tab.columns?{columns:tab.columns.map(c=>c.f?{...c,f:r=>'='+spaced(c.f(r))}:c)}:{}),...(tab.cells?{cells:tab.cells.map(c=>c.f?{...c,f:'='+spaced(c.f)}:c)}:{})});

function build(spec){
 need(spec&&typeof spec==='object'&&DESIGN_USES.includes(spec.use),'no such design');
 const made=BUILDERS[spec.use](spec);
 return {use:spec.use,...made,tabs:made.tabs.map(printed)};
}

// The text for Build specifications: tabs, columns, who fills each, and the formulas, in one paragraph.
// The sheet's file in the kit, named as the plan names it (characters no computer allows in a file name become a space).
export const sheetName=file=>`${(str(file).replace(/\.(xlsx|xls|csv)$/i,'').replace(/[\\/:*?"<>|\u0000-\u001f]+/g,' ').replace(/\s+/g,' ').trim()||'Plan sheet').slice(0,80)}.xlsx`;
// How the buyer opens the sheet, in the office suite their own intake named (c9). A Microsoft 365 buyer was told to
// upload it to Google Drive (buyer read, 27 Dec 2026). Mixed or not said: no tool is named.
const OPEN_IN={google:'Upload it to Google Drive and open it in Google Sheets.',microsoft:'Open it in Excel.',apple:'Open it in Numbers.'};
const openIn=app=>Object.hasOwn(OPEN_IN,app)?OPEN_IN[app]:'Open it in the spreadsheet app you already use.';
// The number the plan says to watch is named by its own cell, so the sheet and the plan point at one figure.
function readWhere(made,aim){
 const b=String(aim?.where||'').match(/Summary\W{0,3}B(\d+)/)?.[1],cells=made.tabs.find(t=>t.name==='Summary')?.cells;
 const label=b&&cells?.find(c=>c.ref==='A'+b)?.v;
 // The cell is named by its own label, never by the plan's words for the number: the two can be different things.
 return label&&cells.some(c=>c.ref==='B'+b)?`The number you watch is Summary B${b}: ${label}. Sheet checks: ${made.pass}.`:`Where to read the result: ${made.pass}.`;
}
function words(file,made,name=sheetName(file),app,aim){
 // The kit ships this sheet already built (handoff-zip.mjs), so the plan says open it, never build it: a second set of
 // typed steps beside the file read as a second sheet (buyer read, 27 Dec 2026).
 const out=[`Open ${name}, already built, in the workflows folder of your setup kit. ${openIn(app)} It is its own file: the tabs, headings, dropdowns and formulas are already set, so the only typing is your data.`];
 for(const tab of made.tabs){
  if(tab.columns){
   out.push(`${tab.name} tab, row 1 headings: ${tab.columns.map((c,i)=>`${colLetter(i)} ${c.name}${c.f?' (fills itself)':c.who==='typed'?'':' (filled by '+(c.who==='You'?'you':c.who)+')'}${c.choices?' ('+c.choices.join(' or ')+')':''}`).join('; ')}.`);
   for(const c of tab.columns)if(c.shows&&STATUS_KEYS.has(c.key))out.push(`${c.name} shows only: ${c.shows.join('; ')}.`);
   if(tab.note)out.push(tab.note);
  }else{
   const cells=tab.cells.filter(c=>c.f||(c.v!==''&&c.v!==undefined));
   if(tab.name==='Settings'||tab.name==='Holidays')out.push(`${tab.name} tab: ${tab.note}`+(tab.name==='Holidays'&&cells.length?` Already filled with ${cells.map(c=>new Date((c.v-25569)*86400000).toISOString().slice(0,10)).join(', ')}.`:''));
   else out.push(`${tab.name} tab: ${cells.filter(c=>!c.f).map(c=>`${c.ref} ${c.v}`).join(' | ')}.`);
  }
 }
 out.push(`Kept: ${made.kept}. ${readWhere(made,aim)}`);
 return out.join(' ');
}

// The one entry point. A sheet with no design, an unknown one or wrong inputs is NOT an error: the sheet stays the
// writer's own (marked for the review call), and nothing is ever held for it.
export function designFor(sheet,name,w){
 const spec=sheet?.design;if(!spec)return null;
 try{
  const made=build({...spec,approver:w?.approver,access:w?.access,owner:w?.owner}),file=str(sheet.file)||'the sheet',own=sheetName(file);
  // The limit is judged on the sheet's own name, so a second sheet of one name never loses its design to the suffix.
  if(words(file,made,own,sheet.app,w?.aim).length>DESIGN_TEXT_MAX)return null;
  return {file,name:name||own,...made,text:words(file,made,name||own,sheet.app,w?.aim)};
 }catch{return null;}
}
// The one name each built sheet has, everywhere it is named (the plan, the workflow file, the kit): two workflows with
// one sheet name would be one file, so the later one carries its workflow id. Always read over every workflow, in order.
export function kitNames(workflows){
 const seen=new Set(),names=new Map();
 for(const w of arr(workflows)){if(!designFor(w?.sheet))continue;let n=sheetName(w.sheet.file);
  while(seen.has(n.toLowerCase()))n=n.replace(/\.xlsx$/,` (${w.workflow_id}).xlsx`);
  seen.add(n.toLowerCase());names.set(w.workflow_id,n);}
 return names;
}
export function designProblem(spec){
 try{const text=words('x',build(spec));return text.length>DESIGN_TEXT_MAX?'too long to print':null;}catch(e){return e.message;}
}

// What the shared call is asked for, inside each workflow's sheet record. A design that cannot be built is simply not
// used (never a refusal): that sheet stays the writer's to design, because it carries no code-stamped columns.
export const DESIGN_ASK='"design":<the tested design that fits this sheet, or null when none does; never force one. {"use":"<'+DESIGN_USES.join('|')+'>","item":"<what one row is, such as claim>","labels":{"<column key>":"<the buyer\'s own heading>"},"who":{"<column key>":"<the role that fills it>"},"more":["<extra typed headings>"]} plus only what that use needs. clock-log, work with a clock in working hours (keys item, logged, drafted, reviewed, yes, yes_at, sent): "day_start":"hh:mm","day_end":"hh:mm","weekend":"<7 digits, Monday first, 1 = closed>","holidays":["yyyy-mm-dd"],"target_hours":<working hours from logged to sent> (calendar hours are 00:00 to 24:00 with 0000000). follow-up, an open list to chase (keys item, owner, due, status, latest, blocker, updated): "soon_days":<days>,"stale_days":<days>,"done_word":"<the status word a finished row gets, the same one sheet.closed uses>"; when dated export rows (a date, a name, an amount) become one question a line, also "export_lines":{"date":"<heading>","text":"<heading>","amount":"<heading>"}, and the sheet\'s Lines tab writes each line with no AI. checklist, steps each month or client (keys item, month, open, difference, closed): "steps":["<each step>"],"due_day":<working day of the next month>,"money_check":<true when a money difference must be zero>,"holidays":[]. reminder-log, dated reminders or renewals (keys item, date, settled): "offsets":[<days from the date, rising, negative before it>]. periodic-report, exports added each week or month (keys file_date, c0, c1): "period":"week|month","columns":["<export headings>"],"measures":[{"name":"<figure>","sum":"<a column>" or "count":true,"per":"<a column or empty>","where":{"column":"<a column>","value":"<cell text>"} or null,"target":<number> or "target_column":"<a column>","lower_is_better":<true|false>}]. time-log, minutes before and after (keys date, who, workflow, items, minutes): "workflows":["<names>"],"before":["yyyy-mm-dd","yyyy-mm-dd"],"after":["yyyy-mm-dd","yyyy-mm-dd"]>';
export const SHEET_DESIGN_RULE=' SHEET DESIGN RULE: a sheet in decisions that carries columns is its own spreadsheet file, already built by code and shipped in the setup kit; its tabs and headings are printed in that workflow\'s Build specifications steps. Never write a formula, column list, tab, cell address, test row or build step for it, never tell the buyer to make it, and use those headings wherever one is named, with a status word only from the list its record gives under shows (never another word such as Check). A sheet without columns has no tested design: write its columns and every formula in full, each one right on a blank row, a weekend, a second period and a period saved or pasted twice (count the newest save only, and tie each total to a figure typed from the source before anything is sent). A clock-log counts working hours only: wherever its goal or time is named, say working hours (24 working hours), never plain hours or days.';
// Which sheets code built, stamped on the decisions every later call reads. Anything a model typed there is dropped.
export function stampSheets(workflows,today,suite){
 return arr(workflows).map(w=>{if(!w?.sheet||typeof w.sheet!=='object')return w;
  const {columns,choices,summary,shows,app,...sheet}=w.sheet;
  if(Object.hasOwn(OPEN_IN,suite))sheet.app=suite;
  // The month the plan is made is the first one run from a checklist, and a clock log goes live on the Monday of its
  // workflow's go-live week; code sets both, never the writer.
  if(sheet.design&&typeof sheet.design==='object'){const {from,...design}=sheet.design,dated=/^\d{4}-\d\d-\d\d$/.test(today),week=Number(w.go_live_week);
   const first=!dated?'':design.use==='checklist'?today.slice(0,8)+'01':design.use==='clock-log'&&week>0?new Date(planDates(today).week(week)).toISOString().slice(0,10):'';
   sheet.design=first?{...design,from:first}:design;}
  const d=designFor(sheet,undefined,w);
  if(!d)return {...w,sheet};
  // A built sheet is a file of its own: a name ending "tab" read as one more tab of a workbook the buyer had to build.
  sheet.file=str(sheet.file).replace(/\s+tab$/i,'')||sheet.file;
  const tables=d.tabs.filter(t=>t.columns),read=d.tabs.filter(t=>t.cells&&t.name!=='Settings'&&t.name!=='Holidays');
  const shown=Object.fromEntries(tables.flatMap(t=>t.columns.filter(c=>c.shows).map(c=>[c.name,c.shows])));
  // A built sheet's edge rows are the file's, not the writer's: their own words for them named a status it never showed.
  const built=`handled by the built file: ${Object.entries(shown).map(([name,words])=>`${name} shows only ${words.join('; ')}`).join('. ')||'its own columns say what to do'}`;
  return {...w,sheet:{...sheet,...Object.fromEntries(EDGE_RULES.filter(k=>k in sheet).map(k=>[k,built])),shows:shown,columns:Object.fromEntries(tables.map(t=>[t.name,t.columns.map(c=>c.name)])),
   choices:Object.fromEntries(tables.flatMap(t=>t.columns.filter(c=>c.choices).map(c=>[c.name,c.choices]))),
   summary:Object.fromEntries(read.map(t=>[t.name,t.cells.filter(c=>!c.f&&c.v).map(c=>`${c.ref} ${c.v}`)]))}};});
}

// What a second sheet looks like in a step's words: a formula, a range, a cell, a sheet row, a heading row, sheet rules.
// A shape only asks. The writer's repair reads each line in context; nothing is deleted on a match.
const SECOND_BUILD=[/(^|[\s:("'`])=[A-Z][A-Z0-9.]*\(/,/^\s*=/,/\$?\b[A-Z]{1,2}\$?\d+:\$?[A-Z]{1,2}\$?\d+\b/,/\b(?:[Cc]ells?|[Ii]n|[Ii]nto|[Oo]n|[Ff]rom|[Aa]t|[Tt]o|[Aa]nd|[Tt]ype|[Ss]ummary|[Ss]ettings)\s+\$?[A-P]\d{1,4}\b/,/\b[A-P]\d{1,4} reads?\b/,/\brows? \d+\b/i,/\brow 1 headings?\b/i,/\bSheet rules: /];

// What the rest of the plan reads off a built sheet must be in the file (buyer read, 27 Dec 2026: gates and a stop rule
// read Summary B9 to B11 and a Practice tab the supplied log did not have). Cell addresses and tab names only; a finding
// goes to repair.
const SHOWN_WORD=/\b(?:shows?|showing|reads?|reading)\s+(?:as\s+)?([A-Z][a-z]+)(?=\s*(?:[.,;)]|$|\s(?:until|and|or|when|while|if|for|instead)\b))/g;
const DAY_OR_MONTH=/^(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day$|^(?:January|February|March|April|May|June|July|August|September|October|November|December)$/;
export function designFindings(sections,decisions){
 const built=new Map(sheetsOf(decisions).map(d=>[d.workflow_id,d]));if(!built.size)return [];
 const out=new Map();
 for(const [section,rows] of Object.entries(sections||{}))for(const row of arr(rows)){
  const d=built.get(row?.workflow_id);if(!d)continue;
  const text=Object.values(row).filter(v=>typeof v==='string').join(' \n '),missing=[];
  // Build steps written beside the built file: code's own steps are left out of the reading, the rest is asked about.
  if(section==='Build specifications'&&typeof row.steps==='string'){
   const second=[...new Set(row.steps.split(d.text).join(' ¶ ').split(/¶|\n+/).map(l=>l.trim()).filter(l=>SECOND_BUILD.some(p=>p.test(l))))];
   if(second.length)out.set('second '+row.workflow_id,{section,design:true,issue:`${section} for ${row.workflow_id} may build a second sheet beside the built file ${d.name}, which the buyer already has. Rewrite or remove each whole step that builds another copy (a formula, heading row, cell or new tab) and keep every real instruction. A step whose only job is to build what the file already has goes completely. No step may end by pointing at a formula that is not there: a formula on its own line belongs to the step above it. Check every step and "Done when" line, not only these. A cell, code or tab in another tool or a paper form is not a second sheet: leave it as written. Found in: ${second.slice(0,5).map(l=>`"${l.slice(0,100)}"`).join('; ')}.`});
  }
  for(const tab of d.tabs){const refs=new Set((tab.cells||[]).map(c=>c.ref).concat((tab.cells||[]).filter(c=>c.ref.startsWith('A')).map(c=>'B'+c.ref.slice(1))));
   if(!refs.size||tab.name==='Holidays')continue;
   for(const m of text.matchAll(new RegExp(`\\b${tab.name} ([A-Z]\\d{1,4})\\b(?: to ([A-Z]\\d{1,4})\\b)?`,'g')))for(const ref of [m[1],m[2]])if(ref&&!refs.has(ref))missing.push(`${tab.name} ${ref}`);}
  // A row may name another sheet of the same kit, by its file or one of its tabs: the buyer has that too.
  const kit=[...built.values()],names=new Set(kit.flatMap(x=>x.tabs.map(t=>t.name.toLowerCase()))),files=kit.map(x=>x.file.toLowerCase());
  for(const m of text.matchAll(/\b([A-Z][A-Za-z-]*(?: summary)?) tab\b/g))if(!names.has(m[1].toLowerCase())&&!files.some(f=>f.startsWith(m[1].toLowerCase())))missing.push(`${m[1]} tab`);
  // A status the file never shows ("Check" where its Status column reads "Open").
  const known=new Set(kit.flatMap(x=>[...x.tabs.map(t=>t.name),...x.tabs.flatMap(t=>(t.columns||[]).flatMap(c=>[c.name,...(c.shows||[]),...(c.choices||[])]))]).map(w=>w.split(/[ :]/)[0].toLowerCase()));
  const unshown=[...new Set([...text.matchAll(SHOWN_WORD)].map(m=>m[1]).filter(w=>!known.has(w.toLowerCase())&&!DAY_OR_MONTH.test(w)))];
  if(unshown.length){const shows=d.tabs.flatMap(t=>(t.columns||[]).filter(c=>c.shows).map(c=>`${c.name}: ${c.shows.join('; ')}`));
   out.set('shows '+section+' '+row.workflow_id,{section,design:true,issue:`${section} for ${row.workflow_id} says something shows ${unshown.map(w=>`"${w}"`).join(', ')}, and the built sheet ${d.name} never shows that word. Its worked columns show only these: ${shows.join(' | ')}. Where the words are about this file, use one of them; where they are about something else (another tool, a person, a document), leave them as written.`});}
  if(!missing.length)continue;
  const key=section+' '+row.workflow_id,read=d.tabs.filter(t=>t.cells&&!['Settings','Holidays'].includes(t.name)).flatMap(t=>t.cells.filter(c=>!c.f&&c.v).map(c=>`${t.name} ${c.ref} ${c.v}`));
  out.set(key,{section,design:true,issue:`${section} for ${row.workflow_id} reads ${[...new Set(missing)].join(', ')}, which the built sheet ${d.name} does not have. Its tabs are ${d.tabs.map(t=>t.name).join(', ')}; it reads: ${read.join('; ')}. Use only what the file has, or say what to count by hand. If it names a tab in another tool, not in this file, that is fine: leave it as written.`});
 }
 return [...out.values()];
}

// Ready for the kit builder: one entry per workflow that has a design. `name` is the file name, `tabs` the data.
export function sheetsOf(decisions){
 const names=kitNames(decisions?.workflows);
 return arr(decisions?.workflows).flatMap(w=>{const d=designFor(w?.sheet,names.get(w?.workflow_id),w);return d?[{workflow_id:w.workflow_id,...d}]:[];});
}
