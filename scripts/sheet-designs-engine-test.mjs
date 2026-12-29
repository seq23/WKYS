// Every formula of every sheet design (server/sheet-designs.mjs) is RUN here, not read: each design is written to the
// .xlsx a buyer gets, filled with edge rows, recalculated by LibreOffice headless, and the results are checked.
// The same formulas go to Google Sheets: the designs use only functions Excel and Google Sheets both document (the
// list below, checked here), so nothing in them is Google-only. Needs `soffice`; with no engine this FAILS.
// Run: node scripts/sheet-designs-engine-test.mjs   (CI job sheet-formulas)
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {designFor,designProblem,sheetsOf,sheetName,colLetter,DESIGN_USES,DESIGN_TEXT_MAX,stampSheets} from '../server/sheet-designs.mjs';
import {sheetXlsx,sheetFiles} from '../server/sheet-xlsx.mjs';

// Functions documented by both Excel (support.microsoft.com) and Google Sheets (support.google.com/docs/table/25273).
const BOTH=new Set(['ABS','AND','COUNT','COUNTA','COUNTIF','COUNTIFS','EDATE','EOMONTH','IF','INT','ISNUMBER','LARGE','LEFT','MAX','MEDIAN','MIN','MOD','NETWORKDAYS.INTL','NOT','NOW','OR','ROUND','SUMIFS','SUMPRODUCT','TEXT','TIME','TODAY','TRIM','WEEKDAY','WORKDAY.INTL']);
const day=iso=>Date.parse(iso+'T00:00:00Z')/86400000+25569;
const at=iso=>{const [d,t]=iso.split(' '),[h,m]=t.split(':').map(Number);return day(d)+(h*60+m)/1440;};

const dir=mkdtempSync(join(tmpdir(),'sheet-engine-'));
const profile=join(dir,'profile'),input=join(dir,'in'),out=join(dir,'out');
for(const d of [join(profile,'user'),input,out])mkdirSync(d,{recursive:true});
// Always recalculate on load, so no result can come from a stored value.
writeFileSync(join(profile,'user','registrymodifications.xcu'),'<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry"><item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>0</value></prop></item></oor:items>');

const books=new Map();
function book(name,design,typed){
 assert.ok(design,`${name}: the design must build`);
 writeFileSync(join(input,name+'.xlsx'),sheetXlsx(design,typed));
 books.set(name,design);
}

// ---- (b) the private equity claims log: 8 working hours, Monday to Friday 09:00-17:00, New Year's Day closed ------
const claimsSheet={file:'Claims log',design:{use:'clock-log',item:'Claim',day_start:'09:00',day_end:'17:00',holidays:['2027-01-01'],target_hours:8,who:{logged:'Customer service',drafted:'Claims lead'}}};
const claims=designFor(claimsSheet);
// The yes columns name the Approver, never a title (owner ruling 27 Dec 2026); a business of one keeps "You".
{const made=(yes,label)=>designFor({...claimsSheet,design:{...claimsSheet.design,who:{yes,yes_at:yes},labels:{yes:label,yes_at:'CFO sign-off time'}}}).tabs.flatMap(t=>t.columns||[]).filter(c=>c.key==='yes'||c.key==='yes_at').map(c=>`${c.name} [${c.who}]`);
 assert.deepEqual(made('CFO or COO','CFO or COO yes'),['Approver yes [the Approver]','Approver sign-off time [the Approver]']);
 assert.deepEqual(made('CFO','CFO sign-off'),['Approver sign-off [the Approver]','Approver sign-off time [the Approver]']);
 assert.deepEqual(made('You','Your yes'),['Your yes [You]','CFO sign-off time [You]']);}
const full=(logged,extra={})=>({item:'TEST claim',logged:at(logged),...extra});
// A response drafted, agreed and sent in the same minute.
const sentAt=t=>({drafted:at(t),yes:'Yes',yes_at:at(t),sent:at(t)});
const reviewed={drafted:at('2027-01-11 10:00'),reviewed:at('2027-01-11 11:00')};
book('claims-empty',claims,{Summary:{B9:day('2027-06-02')},Settings:{B1:at('2027-01-22 17:00')},Log:[
 /* 2 */full('2027-01-06 18:00',{...sentAt('2027-01-06 19:00')})]});
// The baseline is the old way, copied into the same log: no draft and no yes existed then. Rows logged before the first
// live day are timed on hours alone; from that day a send with no yes is still flagged. Code sets the day from the
// workflow's go-live week, never the writer.
const goLive=(extra={})=>stampSheets([{sheet:{...claimsSheet,design:{...claimsSheet.design,from:'2020-01-01'}},...extra}],'2026-12-28','microsoft')[0].sheet.design;
assert.equal(goLive({go_live_week:4}).from,'2027-01-25','the Monday of the go-live week');
assert.equal(goLive().from,undefined,'no go-live week, no date, and a typed one is dropped');
const oldSent={sent:at('2027-01-19 12:00')};
book('claims-live',designFor({...claimsSheet,design:goLive({go_live_week:4})}),{Settings:{B1:at('2027-02-05 17:00')},Log:[
 /* 2 */full('2027-01-19 10:00',oldSent),
 /* 3 */full('2027-01-19 10:00',{sent:at('2027-01-21 10:00')}),
 /* 4 */full('2027-01-25 09:00',{sent:at('2027-01-25 12:00')}),
 /* 5 */full('2027-01-26 10:00',sentAt('2027-01-26 12:00')),
 /* 6 */full('2027-01-22 10:00')]});
book('claims',claims,{Settings:{B1:at('2027-01-22 17:00')},Log:[
 /* 2 after hours */full('2027-01-06 18:00',{...sentAt('2027-01-06 19:00')}),
 /* 3 Friday 15:00 */full('2027-01-08 15:00',{...sentAt('2027-01-11 10:00')}),
 /* 4 Saturday */full('2027-01-09 11:00',{...sentAt('2027-01-11 10:00')}),
 /* 5 over a holiday */full('2026-12-31 16:00',{...sentAt('2027-01-04 10:00')}),
 /* 6 late */full('2027-01-11 09:00',{...sentAt('2027-01-12 10:00')}),
 /* 7 refused yes */full('2027-01-11 09:00',{...reviewed,yes:'No'}),
 /* 8 sent without a yes */full('2027-01-11 09:00',{...reviewed,sent:at('2027-01-11 13:00')}),
 /* 9 sent before the yes */full('2027-01-11 09:00',{...reviewed,yes:'Yes',yes_at:at('2027-01-11 14:00'),sent:at('2027-01-11 13:00')}),
 /* 10 ready */full('2027-01-11 09:00',{...reviewed,yes:'Yes',yes_at:at('2027-01-11 12:00')}),
 /* 11 yes with no time */full('2027-01-11 09:00',{...reviewed,yes:'Yes'}),
 /* 12 blank */{},
 /* 13 item only */{item:'TEST claim'},
 /* 14 time typed as text */{item:'TEST claim',logged:'6 Jan 9am'},
 /* 15 open, inside the time */full('2027-01-22 16:00'),
 /* 16 open and overdue */full('2027-01-20 09:00'),
 /* 17 drafted before logged */full('2027-01-12 10:00',{drafted:at('2027-01-11 10:00')}),
 /* 18 logged exactly at closing */full('2027-01-12 17:00',{...sentAt('2027-01-13 09:00')}),
 /* 19 logged before opening */full('2027-01-12 07:00',{...sentAt('2027-01-12 10:00')}),
 /* 20 sent after the yes */full('2027-01-11 09:00',{...reviewed,yes:'Yes',yes_at:at('2027-01-11 12:00'),sent:at('2027-01-11 13:00')}),
 /* 21 reviewed, the yes not yet answered */full('2027-01-11 09:00',{...reviewed}),
 /* 22 drafted inside the time, never sent */full('2027-01-11 09:00',{drafted:at('2027-01-11 10:00')})
]});
book('claims-week',claims,{Summary:{B9:day('2027-01-06')},Settings:{B1:at('2027-01-22 17:00')},Log:[
 /* 2 after hours */full('2027-01-06 18:00',{...sentAt('2027-01-06 19:00')}),
 /* 3 Friday 15:00 */full('2027-01-08 15:00',{...sentAt('2027-01-11 10:00')}),
 /* 4 Saturday */full('2027-01-09 11:00',{...sentAt('2027-01-11 10:00')}),
 /* 5 over a holiday */full('2026-12-31 16:00',{...sentAt('2027-01-04 10:00')}),
 /* 6 late */full('2027-01-11 09:00',{...sentAt('2027-01-12 10:00')}),
 /* 7 refused yes */full('2027-01-11 09:00',{...reviewed,yes:'No'}),
 /* 8 sent without a yes */full('2027-01-11 09:00',{...reviewed,sent:at('2027-01-11 13:00')}),
 /* 9 sent before the yes */full('2027-01-11 09:00',{...reviewed,yes:'Yes',yes_at:at('2027-01-11 14:00'),sent:at('2027-01-11 13:00')}),
 /* 10 ready */full('2027-01-11 09:00',{...reviewed,yes:'Yes',yes_at:at('2027-01-11 12:00')}),
 /* 11 yes with no time */full('2027-01-11 09:00',{...reviewed,yes:'Yes'}),
 /* 12 blank */{},
 /* 13 item only */{item:'TEST claim'},
 /* 14 time typed as text */{item:'TEST claim',logged:'6 Jan 9am'},
 /* 15 open, inside the time */full('2027-01-22 16:00'),
 /* 16 open and overdue */full('2027-01-20 09:00'),
 /* 17 drafted before logged */full('2027-01-12 10:00',{drafted:at('2027-01-11 10:00')}),
 /* 18 logged exactly at closing */full('2027-01-12 17:00',{...sentAt('2027-01-13 09:00')}),
 /* 19 logged before opening */full('2027-01-12 07:00',{...sentAt('2027-01-12 10:00')}),
 /* 20 sent after the yes */full('2027-01-11 09:00',{...reviewed,yes:'Yes',yes_at:at('2027-01-11 12:00'),sent:at('2027-01-11 13:00')}),
 /* 21 reviewed, the yes not yet answered */full('2027-01-11 09:00',{...reviewed}),
 /* 22 drafted inside the time, never sent */full('2027-01-11 09:00',{drafted:at('2027-01-11 10:00')})
]});
book('claims-week2',claims,{Summary:{B9:day('2027-01-13')},Settings:{B1:at('2027-01-22 17:00')},Log:[
 /* 2 after hours */full('2027-01-06 18:00',{...sentAt('2027-01-06 19:00')}),
 /* 3 Friday 15:00 */full('2027-01-08 15:00',{...sentAt('2027-01-11 10:00')}),
 /* 4 Saturday */full('2027-01-09 11:00',{...sentAt('2027-01-11 10:00')}),
 /* 5 over a holiday */full('2026-12-31 16:00',{...sentAt('2027-01-04 10:00')}),
 /* 6 late */full('2027-01-11 09:00',{...sentAt('2027-01-12 10:00')}),
 /* 7 refused yes */full('2027-01-11 09:00',{...reviewed,yes:'No'}),
 /* 8 sent without a yes */full('2027-01-11 09:00',{...reviewed,sent:at('2027-01-11 13:00')}),
 /* 9 sent before the yes */full('2027-01-11 09:00',{...reviewed,yes:'Yes',yes_at:at('2027-01-11 14:00'),sent:at('2027-01-11 13:00')}),
 /* 10 ready */full('2027-01-11 09:00',{...reviewed,yes:'Yes',yes_at:at('2027-01-11 12:00')}),
 /* 11 yes with no time */full('2027-01-11 09:00',{...reviewed,yes:'Yes'}),
 /* 12 blank */{},
 /* 13 item only */{item:'TEST claim'},
 /* 14 time typed as text */{item:'TEST claim',logged:'6 Jan 9am'},
 /* 15 open, inside the time */full('2027-01-22 16:00'),
 /* 16 open and overdue */full('2027-01-20 09:00'),
 /* 17 drafted before logged */full('2027-01-12 10:00',{drafted:at('2027-01-11 10:00')}),
 /* 18 logged exactly at closing */full('2027-01-12 17:00',{...sentAt('2027-01-13 09:00')}),
 /* 19 logged before opening */full('2027-01-12 07:00',{...sentAt('2027-01-12 10:00')}),
 /* 20 sent after the yes */full('2027-01-11 09:00',{...reviewed,yes:'Yes',yes_at:at('2027-01-11 12:00'),sent:at('2027-01-11 13:00')}),
 /* 21 reviewed, the yes not yet answered */full('2027-01-11 09:00',{...reviewed}),
 /* 22 drafted inside the time, never sent */full('2027-01-11 09:00',{drafted:at('2027-01-11 10:00')})
]});

// A clock that runs every hour of every day (a response promise in calendar hours).
book('always',designFor({file:'Pilot clock',design:{use:'clock-log',day_start:'00:00',day_end:'24:00',weekend:'0000000',target_hours:24}}),
 {Settings:{B1:at('2027-01-12 00:00')},Log:[full('2027-01-09 22:00',{sent:at('2027-01-10 02:00'),yes:'Yes',yes_at:at('2027-01-10 01:00')}),full('2027-01-10 12:00')]});

// ---- (a) the private equity weekly pack: fourteen weekly exports kept underneath each other -----------------------
const packSheet={file:'Weekly pack',design:{use:'periodic-report',period:'week',columns:['Site','Revenue','Loads','Claims open','Revenue target'],
 measures:[{name:'Revenue',sum:'Revenue',target_column:'Revenue target'},{name:'Revenue per load',sum:'Revenue',per:'Loads',target:50},{name:'Open claims',sum:'Claims open',target:5,lower_is_better:true},{name:'Rows in the file',count:true},{name:'North revenue',sum:'Revenue',where:{column:'Site',value:'North'}}]}};
const pack=designFor(packSheet);
const weeks=Array.from({length:14},(_,i)=>{const k=i+1,file_date=day('2027-01-08')+7*i;
 return [{file_date,c0:'North',c1:1000*k,c2:10,c3:k,c4:4000},{file_date,c0:'South',c1:10,c2:5,c4:100}];}).flat();
const report=(name,asOf,typed={},data=weeks)=>book(name,pack,{Data:data,Report:{...(asOf?{B1:day(asOf)}:{}),...typed}});
report('pack-week1','2027-01-11');
report('pack-week2','2027-01-18',{G8:2010});
report('pack-week14','2027-04-12',{G8:14000});
// Week 14 saved again the next day: it counts once, and "last week" stays week 13, not yesterday's save.
report('pack-twice','2027-04-12',{G8:14010},[...weeks,...weeks.slice(-2).map(r=>({...r,file_date:r.file_date+1}))]);
report('pack-missing','2027-04-19');
report('pack-none','2027-01-01');
report('pack-stale','',{},[{file_date:day('2020-01-03'),c0:'North',c1:1,c2:1}]);
report('pack-text','2027-01-18',{},[...weeks,{file_date:'15 Jan',c0:'North',c1:1}]);
report('pack-blank','2027-01-11',{},[{file_date:day('2027-01-08'),c0:'South'}]);

// ---- (d) the solo close checklist: closed by working day 3, a written reason never closes ---------------------------
const closeSheet={file:'Close checklist',design:{use:'checklist',item:'Client',steps:['Bank reconciled','Card reconciled','Questions answered'],due_day:3,money_check:true,holidays:['2027-01-01'],from:'2026-12-01'}};
const nov=day('2026-11-01'),noCard={step0:'Yes',step1:'n/a',step2:'Yes'};
const close=designFor(closeSheet);
const dec=day('2026-12-15'),jan=day('2027-01-15'),yes={step0:'Yes',step1:'Yes',step2:'Yes'},square={open:0,difference:0},waiting={step0:'waiting on the statement',step1:'Yes',step2:'Yes'};
book('close',close,{Settings:{B1:at('2027-01-08 12:00')},Summary:{B1:dec},Checklist:[
 /* 2 */{item:'TEST A',month:dec,...yes,...square,closed:day('2027-01-05')},
 /* 3 late */{item:'TEST B',month:dec,...yes,...square,closed:day('2027-01-07')},
 /* 4 marked closed with a reason */{item:'TEST C',month:dec,...waiting,...square,closed:day('2027-01-05')},
 /* 5 reason, never closed */{item:'TEST D',month:dec,...waiting,...square},
 /* 6 money does not tie */{item:'TEST E',month:dec,...yes,open:0,difference:12.5,closed:day('2027-01-05')},
 /* 7 difference left blank */{item:'TEST F',month:dec,...yes,open:0,closed:day('2027-01-05')},
 /* 8 open */{item:'TEST G',month:jan,...square},
 /* 9 blank */{},
 /* 10 month typed as text */{item:'TEST H',month:'December'},
 /* 11 held */{item:'TEST I',month:jan,...waiting},
 /* 12 no card: n/a answers the step */{item:'TEST J',month:dec,...noCard,...square,closed:day('2027-01-05')},
 /* 13 open items left blank is none */{item:'TEST K',month:dec,...yes,difference:0,closed:day('2027-01-05')},
 /* 14 the printed setup step: an earlier month, closed, no step cells */{item:'TEST L',month:nov,difference:0,closed:day('2026-12-03')},
 /* 15 an earlier month whose money does not tie */{item:'TEST M',month:nov,difference:4,closed:day('2026-12-03')},
 /* 16 an earlier month never closed */{item:'TEST N',month:nov}
]});
// With no first month on file nothing is waved through.
book('close-nofrom',designFor({file:'Close checklist',design:{...closeSheet.design,from:undefined}}),{Settings:{B1:at('2027-01-08 12:00')},Checklist:[
 {item:'TEST L',month:nov,difference:0,closed:day('2026-12-03')}]});

// ---- (c) follow-up tracker ------------------------------------------------------------------------------------------
const trackSheet={file:'Action tracker',design:{use:'follow-up',item:'Action',soon_days:7,stale_days:7}};
const tracker=designFor(trackSheet);
const asked=designFor({...trackSheet,design:{...trackSheet.design,export_lines:{date:'Date',text:'Payee',amount:'Amount'}}});
const row=(extra)=>({item:'TEST row',owner:'Ana',status:'Open',...extra}),far=day('2027-03-01');
book('tracker',tracker,{Settings:{B1:at('2027-01-15 12:00')},Tracker:[
 /* 2 */row({status:'Done'}),
 /* 3 blocked, no date, no owner */{item:'TEST row',status:'Blocked'},
 /* 4 */row({owner:'',due:far}),
 /* 5 */row({}),
 /* 6 */row({due:'next Friday'}),
 /* 7 */row({due:day('2027-01-14')}),
 /* 8 due today */row({due:day('2027-01-15')}),
 /* 9 */row({due:day('2027-01-22')}),
 /* 10 */row({due:day('2027-01-23')}),
 /* 11 */row({due:far,updated:day('2027-01-14'),latest:'called'}),
 /* 12 eight days old */row({due:far,updated:day('2027-01-07')}),
 /* 13 seven days old */row({due:far,updated:day('2027-01-08')}),
 /* 14 blank */{}
]});
book('followup',asked,{Lines:[{date:day('2027-01-05'),text:' Acme Supply ',amount:1234.5},{date:day('2027-01-06'),text:'',amount:10},{date:'last week',text:'Bolt Co',amount:10},{}]});

// ---- (e) reminder log -----------------------------------------------------------------------------------------------
const chaseSheet={file:'Invoice chase',design:{use:'reminder-log',item:'Invoice',offsets:[1,7,14],holidays:['2027-01-18']}};
const chase=designFor(chaseSheet);
const inv=(due,extra={})=>({item:'TEST invoice',date:typeof due==='string'&&/^\d{4}/.test(due)?day(due):due,...extra});
book('chase',chase,{Settings:{B1:at('2027-01-15 09:00')},Reminders:[
 /* 2 no date */{item:'TEST invoice'},
 /* 3 */inv('2027-01-14'),
 /* 4 next falls on a weekend and a holiday */inv('2027-01-15'),
 /* 5 settled */inv('2026-12-01',{settled:day('2027-01-02')}),
 /* 6 all sent */inv('2026-12-01',{sent0:day('2026-12-02'),sent1:day('2026-12-08'),sent2:day('2026-12-15')}),
 /* 7 first one went late */inv('2026-12-01',{sent0:day('2027-01-14')}),
 /* 8 */inv('soon'),
 /* 9 */inv('2027-01-14',{sent0:'Tuesday'}),
 /* 10 blank */{}
]});
// Reminders before a date (a renewal): 30 and 7 days before, then on the day.
book('renewal',designFor({file:'Renewals',design:{use:'reminder-log',item:'Policy',offsets:[-30,-7,0],weekend:'0000000'}}),
 {Settings:{B1:at('2027-01-15 09:00')},Reminders:[inv('2027-02-10'),inv('2027-03-10')]});

// ---- (f) time log ---------------------------------------------------------------------------------------------------
const timeSheet={file:'Time log',design:{use:'time-log',workflows:['Close','Chase'],before:['2027-01-04','2027-01-17'],after:['2027-02-01','2027-02-07']}};
const times=designFor(timeSheet);
const spent=(date,items,minutes,workflow='Close')=>({date:day(date),who:'Ana',workflow,items,minutes});
book('time',times,{Time:[spent('2027-01-04',4,120),spent('2027-01-17',6,180),spent('2027-02-01',5,50),
 /* 5 no minutes */{date:day('2027-02-02'),who:'Ana',workflow:'Close',items:3},
 /* 6 between the spans */spent('2027-01-25',9,999),
 /* 7 */spent('2027-02-07',2,40,'Chase')]});

// ---- rows typed past the supplied formulas are counted, never dropped in silence ------------------------------------
// The same designs with formulas on row 2 only, and two rows typed.
const short=design=>({...design,tabs:design.tabs.map(t=>t.columns?{...t,fill:1,columns:t.columns.map(c=>c.f?{...c,f:r=>r>2?'':c.f(r)}:c)}:t)});
const pastBooks=[['past-claims',claims,{Log:[full('2027-01-11 09:00'),full('2027-01-11 09:00')]},'B8'],['past-close',close,{Checklist:[{item:'TEST A',month:dec},{item:'TEST B',month:dec},{item:'TEST C'}]},'B7'],
 ['past-tracker',tracker,{Tracker:[row({}),row({})]},'B9'],['past-chase',chase,{Reminders:[inv('2027-01-14'),inv('2027-01-14')]},'B4'],['past-time',times,{Time:[spent('2027-01-04',1,1),spent('2027-01-04',1,1)]},'B6']];
for(const [name,design,typed] of pastBooks)book(name,short(design),typed);

// ---- run the engine once over every workbook ------------------------------------------------------------------------
const csvFilter='csv:Text - txt - csv (StarCalc):44,34,76,1,,1033,false,true,false,false,false,-1';
execFileSync(process.env.SOFFICE||'soffice',['--headless','--norestore',`-env:UserInstallation=${pathToFileURL(profile).href}`,'--convert-to',csvFilter,'--outdir',out,...[...books.keys()].map(n=>join(input,n+'.xlsx'))],{stdio:'pipe',timeout:180000});

const parse=text=>{const rows=[[]];let cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];
 if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;}
 else if(c==='"')quoted=true;else if(c===','){rows.at(-1).push(cell);cell='';}else if(c==='\n'){rows.at(-1).push(cell);cell='';rows.push([]);}else if(c!=='\r')cell+=c;}
 if(cell)rows.at(-1).push(cell);return rows;};
const written=readdirSync(out);
const sheets=new Map();
let formulas=0;
for(const [name,design] of books){
 for(const tab of design.tabs){
  const file=`${name}-${tab.name}.csv`;
  assert.ok(written.includes(file),`the engine wrote no ${file}`);
  const rows=parse(readFileSync(join(out,file),'utf8'));
  rows.forEach((r,i)=>r.forEach((v,j)=>assert.ok(!/^(#[A-Z0-9\/]+[!?0A]|#N\/A|Err:\d+)/.test(v),`${file} ${colLetter(j)}${i+1} is an error: ${v}`)));
  sheets.set(`${name}/${tab.name}`,rows);
 }
}
const cell=(sheet,ref)=>{const m=/^([A-Z]+)(\d+)$/.exec(ref),col=[...m[1]].reduce((a,c)=>a*26+c.charCodeAt(0)-64,0)-1;const rows=sheets.get(sheet);assert.ok(rows,'no sheet '+sheet);return rows[+m[2]-1]?.[col]??'';};
// A log column by its key, at a row number.
const col=(name,key,r)=>{const tab=books.get(name).tabs.find(t=>t.columns),i=tab.columns.findIndex(c=>c.key===key);assert.ok(i>=0,key);return cell(`${name}/${tab.name}`,colLetter(i)+r);};
const columnIs=(name,key,expected)=>assert.deepEqual(Object.fromEntries(Object.keys(expected).map(r=>[r,col(name,key,+r)])),expected,`${name}: ${key}`);
const cellsAre=(sheet,expected)=>assert.deepEqual(Object.fromEntries(Object.keys(expected).map(r=>[r,cell(sheet,r)])),expected,sheet);
// The engine writes a date or a time as text; read it back as the serial number it stands for (a percent as its share).
const num=v=>{if(/%$/.test(v))return Number(v.slice(0,-1))/100;const m=/^(\d{4}-\d\d-\d\d)(?: (\d\d):(\d\d):(\d\d))?$/.exec(v);return m?day(m[1])+(+(m[2]||0)*3600+ +(m[3]||0)*60+ +(m[4]||0))/86400:Number(v);};
const near=(actual,expected,what)=>assert.ok(actual!==''&&Math.abs(num(actual)-expected)<0.0001,`${what}: expected ${expected}, got "${actual}"`);
const near_=(sheet,ref,expected)=>near(cell(sheet,ref),expected,`${sheet} ${ref}`);

// ---- claims ---------------------------------------------------------------------------------------------------------
// After hours: logged Wednesday 18:00, drafted 19:00, is 0 working hours and on time (the buyer's log said -61).
columnIs('claims','hours',{2:'0',3:'3',4:'1',5:'2',6:'9',8:'4',12:'',13:'',14:'',15:'1',17:'',18:'0',19:'1'});
// Sent without a yes (8) or before it (9) is never on time, however fast.
columnIs('claims','ontime',{2:'Yes',3:'Yes',4:'Yes',5:'Yes',6:'No',7:'No',8:'No',9:'No',10:'No',12:'',13:'',14:'',15:'Open',16:'No',17:'',18:'Yes',19:'Yes',20:'Yes',
 // Reviewed or drafted on time and never sent does not pass: the person waiting has had nothing.
 21:'No',22:'No'});
assert.ok(Number(col('claims','hours',16))>8,'an open claim two days old is past its 8 hours');
columnIs('claims','status',{2:'Sent',22:'Waiting for review',7:'Refused: redraft',8:'SENT WITHOUT A YES',9:'SENT BEFORE THE YES',10:'Ready to send',11:'Add the time of the yes',12:'',13:'Add the logged time',14:'Fix a time typed as text',15:'Waiting for a draft',17:'A time is earlier than the logged time',20:'Sent',21:'Waiting for the yes'});
// Due: the next working day for Friday 15:00, Monday for a Saturday, and past the holiday.
const due=(r,iso)=>near(col('claims','due',r),at(iso),`claims row ${r} due`);
due(2,'2027-01-07 17:00');due(3,'2027-01-11 15:00');due(4,'2027-01-11 17:00');due(5,'2027-01-04 16:00');due(18,'2027-01-13 17:00');due(19,'2027-01-12 17:00');
for(const r of [12,13,14])assert.equal(col('claims','due',r),'',`claims row ${r}: no due time without a logged time`);
cellsAre('claims/Summary',{B1:'19',B2:'7',B3:'9',B4:'1',B6:'2',B7:'3',B8:'0'});
// The question a line (panel wkys-safe-to-paste D8).
cellsAre('followup/Lines',{D2:'Jan 5, Acme Supply, 1,234.50: what was this for?',D3:'CHECK',D4:'CHECK',D5:''});
// One week's share, worked again here from the Log's own columns. A blank B9 is the as-of week; any date in B9 picks its week.
for(const [name,monday] of [['claims','2027-01-18'],['claims-week','2027-01-04'],['claims-week2','2027-01-11']]){
 const from=day(monday),mine=Array.from({length:39},(_,i)=>i+2).filter(r=>{const v=col(name,'logged',r);return v!==''&&num(v)>=from&&num(v)<from+7;});
 const yes=mine.filter(r=>col(name,'ontime',r)==='Yes').length,open=mine.filter(r=>col(name,'ontime',r)==='Open').length;
 near_(name+'/Summary','B10',from);
 // Every week read here holds rows; a week with none (claims-empty) reads as blank, never as 0% or 100%.
 assert.ok(mine.length>open,`${name}: the week holds rows to count`);
 near_(name+'/Summary','B11',yes/(mine.length-open));
}
cellsAre('claims-empty/Summary',{B11:''});
near_('claims/Summary','B5',7/18);
columnIs('claims-live','ontime',{2:'Yes',3:'No',4:'No',5:'Yes',6:'No'});
columnIs('claims-live','status',{2:'Sent before go-live',3:'Sent before go-live',4:'SENT WITHOUT A YES',5:'Sent',6:'Waiting for a draft'});
cellsAre('claims-live/Summary',{B6:'1'});
columnIs('always','hours',{2:'4',3:'36'});
columnIs('always','ontime',{2:'Yes',3:'No'});
near(col('always','due',2),at('2027-01-10 22:00'),'calendar-hours due');

// ---- weekly pack ----------------------------------------------------------------------------------------------------
const R=name=>name+'/Report';
// Week 2: this week is the newest file alone (2,010), never the two weeks added together (3,020).
cellsAre(R('pack-week2'),{B5:'OK',B8:'2010',C8:'1010',D8:'1000',E8:'4100',F8:'Missed',H8:'Ties',B10:'2',C10:'1',D10:'1',F10:'Met',B11:'2',B12:'2000',C12:'1000'});
near_(R('pack-week2'),'B9',2010/15);
cellsAre(R('pack-week1'),{B5:'OK',B8:'1010',C8:'',D8:'',H8:'Not checked',B4:''});
cellsAre(R('pack-week14'),{B5:'OK',B8:'14010',C8:'13010',H8:'DOES NOT TIE',B10:'14',F10:'Missed'});
cellsAre(R('pack-twice'),{B5:'OK',B8:'14010',C8:'13010',H8:'Ties'});
assert.match(cell(R('pack-missing'),'B5'),/^NO CURRENT FILE: the newest is 2027-04-09$/);
cellsAre(R('pack-missing'),{B8:'',C8:'',D8:'',E8:'',F8:'',H8:'',B11:''});
cellsAre(R('pack-none'),{B5:'NO FILE',B3:'',B8:''});
assert.match(cell(R('pack-stale'),'B5'),/^NO CURRENT FILE/);
cellsAre(R('pack-text'),{B5:'FIX: a file date is typed as text',B8:''});
// A file with nothing to add up reads blank, not 0; its row count is still 1.
cellsAre(R('pack-blank'),{B5:'OK',B8:'',E8:'',F8:'',B9:'',B10:'',B11:'1',B12:''});

// ---- close checklist ------------------------------------------------------------------------------------------------
near(col('close','due',2),day('2027-01-06'),'due working day 3 after a holiday');
columnIs('close','status',{2:'Closed',3:'Closed',4:'Marked closed, not complete',5:'Overdue',6:'Marked closed, not complete',7:'Marked closed, not complete',8:'Open',9:'',10:'Fix the month',11:'Held: see the reason',
 12:'Closed',13:'Closed',14:'Closed',15:'Marked closed, not complete',16:'Overdue'});
columnIs('close','ontime',{2:'Yes',3:'No',4:'No',5:'No',6:'No',7:'No',8:'Open',9:'',11:'Open',12:'Yes',13:'Yes',14:'Yes',15:'No',16:'No'});
columnIs('close-nofrom','status',{2:'Marked closed, not complete'});
cellsAre('close/Summary',{B3:'8',B4:'3',B5:'5',B7:'0'});
near_('close/Summary','B6',3/8);
// Every word a worked column shows is on the list the plan is written from, or the plan names words the file lacks.
let held=0;
for(const [name,design] of books)for(const tab of design.tabs.filter(t=>t.columns))tab.columns.forEach((c,i)=>{
 if(!c.shows)return;
 const listed=c.shows.map(w=>new RegExp('^'+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/<date>/,'\\d{4}-\\d\\d-\\d\\d').replace(/ \d /,' \\d+ ')+'$'));
 for(const row of sheets.get(`${name}/${tab.name}`).slice(1)){const v=row[i];if(!v)continue;held++;assert.ok(listed.some(re=>re.test(v)),`${name} ${c.name}: "${v}" is not on its list`);}
});
assert.ok(held>40,'the status words were read from the recalculated rows: '+held);

// ---- tracker --------------------------------------------------------------------------------------------------------
columnIs('tracker','flag',{2:'Done',3:'Needs a decision',4:'No owner',5:'No due date',6:'Fix the due date',7:'Overdue',8:'Due soon',9:'Due soon',10:'Not updated',11:'On track',12:'Not updated',13:'On track',14:''});
// A blank reads as words in the line that goes to a brief or a prompt, never as 0.
assert.equal(col('tracker','brief',3),'TEST row | owner not set | due not set | Needs a decision | latest: not updated | blocker: none entered');
assert.equal(col('tracker','brief',14),'');
cellsAre('tracker/Summary',{B1:'1',B2:'1',B3:'2',B4:'1',B5:'1',B6:'2',B7:'2',B8:'1',B9:'0'});

// ---- reminders ------------------------------------------------------------------------------------------------------
columnIs('chase','action',{2:'Add the date',3:'Send reminder 1 now',4:'Reminder 1 on 2027-01-19',5:'Settled: send nothing',6:'All reminders sent: decide the next step',7:'Send reminder 2 now',8:'Fix the date',9:'Fix a sent date',10:''});
columnIs('chase','past',{2:'',3:'1',4:'0',5:'',10:''});
cellsAre('chase/Summary',{B1:'2',B2:'1',B3:'3',B4:'0'});
columnIs('renewal','action',{2:'Send reminder 1 now',3:'Reminder 1 on 2027-02-08'});

// ---- time -----------------------------------------------------------------------------------------------------------
columnIs('time','span',{2:'Before',3:'Before',4:'After',6:'Outside both',7:'After'});
columnIs('time','check',{2:'',5:'Add the minutes'});
cellsAre('time/Summary',{B2:'2',C2:'1',D3:'',F3:'',B6:'0'});
near_('time/Summary','D2',30);near_('time/Summary','E2',10);near_('time/Summary','F2',150);near_('time/Summary','G2',50);near_('time/Summary','E3',20);

// One row has its formulas, the next does not: each summary says 1.
for(const [name,,,ref] of pastBooks)cellsAre(name+'/Summary',{[ref]:'1'});

// ---- what holds for every design ------------------------------------------------------------------------------------
assert.deepEqual([...new Set([...books.values()].map(d=>d.use))].sort(),[...DESIGN_USES].sort(),'every design is run');
for(const [name,design] of books){
 if(name.startsWith('past-'))continue;
 assert.ok(design.text.length<=DESIGN_TEXT_MAX,name+': text too long');
 // Who fills a column reads "filled by X": "X fills it" printed "You fills it" and "Department leads fills it".
 assert.doesNotMatch(design.text,/\bfills it\)/,name+': who fills a column agrees with any subject');
 // The plan says open the file, so the file is where each run formula must be, and the plan prints none to type.
 const book=Buffer.from(sheetXlsx(design)).toString(),xml=f=>f.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 for(const tab of design.tabs){
  const all=[...(tab.columns||[]).filter(c=>c.f).map(c=>c.f(2)),...(tab.cells||[]).filter(c=>c.f).map(c=>c.f)];
  for(const f of all){
   formulas++;
   assert.ok(book.includes(`<f>${xml(f.replace(/^=/,''))}</f>`),`${name}: the file in the kit carries the formula that was run`);
   assert.ok(!design.text.includes(f),`${name}: the plan prints no formula to type beside the built file`);
   assert.ok(!f.includes('$'),f);
   for(const [,fn] of f.replace(/"(?:[^"]|"")*"/g,'""').matchAll(/([A-Z][A-Z0-9.]*)\(/g))assert.ok(BOTH.has(fn),`${name}: ${fn} is not documented for both Excel and Google Sheets`);
  }
 }
}
// A sheet with no design, an unknown one or wrong inputs stays the writer's own: never an error, never a hold.
for(const sheet of [null,{},{file:'x'},{file:'x',design:{use:'pivot'}},{file:'x',design:{use:'clock-log'}},{file:'x',design:{use:'clock-log',target_hours:8,day_start:'17:00',day_end:'09:00'}},{file:'x',design:{use:'checklist',steps:[],due_day:3}},{file:'x',design:{use:'reminder-log',offsets:[7,1]}},{file:'x',design:{use:'periodic-report',columns:['a'],measures:[{name:'m',sum:'b'}]}},{file:'x',design:{use:'time-log',workflows:['a'],before:['2027-02-01','2027-02-07'],after:['2027-01-01','2027-01-07']}}]){
 assert.equal(designFor(sheet),null,JSON.stringify(sheet));
}
assert.match(designProblem({use:'follow-up',labels:{owner:'Due date'}}),/share a name/);
const decisions={workflows:[{workflow_id:'W1',sheet:claimsSheet},{workflow_id:'W2',sheet:{file:'own sheet'}},{workflow_id:'W3',sheet:closeSheet}]};
assert.deepEqual(sheetsOf(decisions).map(s=>s.workflow_id),['W1','W3']);
// Named as the plan names them; two workflows that call their sheet the same thing keep two files.
assert.deepEqual(sheetFiles(decisions).map(f=>f.name),[claimsSheet,closeSheet].map(s=>`workflows/${sheetName(s.file)}`));
const twice=sheetFiles({workflows:[{workflow_id:'W1',sheet:claimsSheet},{workflow_id:'W2',sheet:claimsSheet}]}).map(f=>f.name);
assert.deepEqual(twice,[`workflows/${sheetName(claimsSheet.file)}`,`workflows/${sheetName(claimsSheet.file).replace('.xlsx',' (W2).xlsx')}`]);
assert.equal(sheetName('Q1/Q2: close.csv'),'Q1 Q2 close.xlsx');

if(!process.env.KEEP_SHEETS)rmSync(dir,{recursive:true,force:true});
else console.log('kept',dir);
console.log(`sheet designs engine test: ok — ${books.size} workbooks, ${DESIGN_USES.length} designs, ${formulas} formulas run in LibreOffice`);

// A yes column someone other than the named approver fills is their own step and keeps their title (private equity sample,
// 28 Dec 2026: the claims lead's columns read "the Approver" on one page and were locked to the claims lead on the next).
{const step=designFor({...claimsSheet,design:{...claimsSheet.design,who:{yes:'Claims lead',yes_at:'Claims lead'},labels:{yes:'Claims lead check',yes_at:'Claims lead check time'}}},undefined,{approver:'CFO'});
 assert.deepEqual(step.tabs.flatMap(t=>t.columns||[]).filter(c=>c.key==='yes'||c.key==='yes_at').map(c=>`${c.name} [${c.who}]`),
  ['Claims lead check [Claims lead]','Claims lead check time [Claims lead]']);}
// The Time log counts working days, as the plan counts its window: the span over 18 January 2027 (a holiday) is 4.
{const log=designFor({file:'Time log',design:{use:'time-log',workflows:['Close','Chase'],before:['2027-01-18','2027-01-22'],after:['2027-02-01','2027-02-05']}});
 const cells=log.tabs.find(t=>t.name==='Summary').cells,at=ref=>cells.find(c=>c.ref===ref);
 assert.ok(cells.some(c=>/^Before is 4 working days and after is 5 working days:/.test(c.v||'')),'the note says the days the plan has');
 assert.match(at('F2').f,/\*5\/4\)$/,'a week is worked out from the 4 days');assert.match(at('G2').f,/\*5\/5\)$/);}
console.log('sheet designs: another person\'s yes column keeps its title; the time log counts working days');
