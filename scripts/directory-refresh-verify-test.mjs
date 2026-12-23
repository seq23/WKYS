#!/usr/bin/env node
// The monthly refresh run's verifier and its schedule: the run must fail when it changes nothing although the issue listed
// findings, when it "fixes" a link with a front page, when a price is not re-read, and the job must sit after the check,
// inside the Mac's night window, on a kind (never a model), with every stop it can end on declared.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseFindings,verifyRefresh,rowText,rowDate,main,MAX_NEW_PAGES} from './directory-refresh-verify.mjs';
import {refreshDoc} from './directory-monthly-check.mjs';

const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const TODAY='2027-01-16';
const entry=(slug,over={})=>({slug,title:slug,kind:'tool',ind:['any'],level:'Beginner',cost:'x',summary:'x',steps:['a','b','c'],
 tools:[['Fathom','https://www.fathom.ai/']],watch:'x',sources:[['Fathom pricing','https://www.fathom.ai/pricing'],['Help','https://help.fathom.ai/']],...over});
const gloss=[{term:'Fathom'}];
const BEFORE={entries:[entry('meeting-notes',{tools:[['Calendly','https://calendly.com/old/deep']],sources:[['Cal','https://calendly.com/old/deep'],['Help','https://help.fathom.ai/']]}),entry('inbox')],glossary:[{term:'Fathom'},{term:'Calendly'}]};
const clone=o=>JSON.parse(JSON.stringify(o));
const PRICES=`const D='2026-12-06T12:00:00.000Z';\n const HAND=[\n {product:'Slack',source_url:'https://slack.com/pricing',checked_at:D,checked_by:'read on the vendor pricing page',x:1},\n {product:'Asana',source_url:'https://asana.com/pricing',checked_at:D,checked_by:'read',x:2}\n];`;
const PRICES_OK=`const D='2026-12-06T12:00:00.000Z';\nconst D16='2027-01-16T12:00:00.000Z';\n const HAND=[\n {product:'Slack',source_url:'https://slack.com/pricing',checked_at:D16,checked_by:'read on the vendor pricing page',x:1},\n {product:'Asana',source_url:'https://asana.com/pricing',checked_at:D,checked_by:'read',x:2}\n];`;

// 1. The issue is read the way the check writes it: moved and dead links, prices, and ticked searches.
const doc=refreshDoc({date:Date.parse('2027-01-15T17:00:00Z'),props:{list:[{query:'ai readiness check',from:'gsc',demand:9,nearest:'x',overlap:0.1}],notes:[]},
 lines:['OUTPUT 48 one-pagers, 72 links read','MOVED: https://calendly.com/old/deep it now loads https://calendly.com/; used by meeting-notes (tool)','DEAD LINK: https://gone.example.com/x/ (HTTP 404) used by inbox (source)','PRICE NEEDS A HAND READ: Slack (50 days since read; today\'s page did not confirm it) https://slack.com/pricing; shown on a','PRICE DRIFT: Asana (today\'s vendor page no longer shows: $10) https://asana.com/pricing']});
const F=parseFindings(doc);
assert.deepEqual(F.moved,['https://calendly.com/old/deep']);
assert.deepEqual(F.dead,['https://gone.example.com/x/']);
assert.deepEqual(F.prices,['Slack','Asana']);
assert.deepEqual(F.proposals,['ai readiness check']);
assert.deepEqual(parseFindings(''),{moved:[],dead:[],prices:[],proposals:[]});

// 2. rowText and rowDate: a row is told apart by its text; its date comes from the literal or the constant it names.
assert.notEqual(rowText(PRICES,'Slack'),rowText(PRICES_OK,'Slack'));
assert.equal(rowText(PRICES,'Asana'),rowText(PRICES_OK,'Asana'));
assert.equal(rowDate(PRICES_OK,rowText(PRICES_OK,'Slack')),'2027-01-16');
assert.equal(rowDate(PRICES_OK,rowText(PRICES_OK,'Asana')),'2026-12-06');

const run=(over={})=>verifyRefresh({issueText:doc,before:BEFORE,after:BEFORE,beforePrices:PRICES,afterPrices:PRICES,today:TODAY,...over});
const stopOf=r=>(r.lines.find(l=>l.startsWith('NAMED STOP'))||'').match(/\[(\w+)\]/)?.[1];

// A good run: the moved link gone and replaced by its real deep page, the dead link gone, both prices re-read, one page added.
const good=clone(BEFORE);
good.entries[0].tools=[['Calendly','https://calendly.com/help']];good.entries[0].sources=[['Cal','https://calendly.com/help'],['Help','https://help.fathom.ai/']];
good.entries[1].sources=[['Fathom pricing','https://www.fathom.ai/pricing'],['Help','https://help.fathom.ai/']];
good.entries.push(entry('ai-readiness-one-page-check'));
const PRICES_ALL=PRICES_OK.replace("checked_at:D,checked_by:'read',x:2","checked_at:D16,checked_by:'read',x:2");
const ok=run({after:good,afterPrices:PRICES_ALL});
assert.equal(ok.code,0,ok.lines.join('\n'));
assert.match(ok.lines[0],/^OUTPUT 5 directory changes/);

// 3. THE POINT OF THE RUN: findings listed and nothing changed is a named stop, never a green exit.
let r=run();
assert.equal(r.code,1);assert.equal(stopOf(r),'REFRESH_CHANGED_NOTHING');
assert.ok(!r.lines.some(l=>l.startsWith('OUTPUT')),'a stopped run prints no OUTPUT census');
// ... and changing only a glossary line or a title is still not fixing a finding that remains listed
r=run({after:{...clone(BEFORE),entries:BEFORE.entries.map(e=>({...e,title:e.title+'!'}))},afterPrices:PRICES});
assert.equal(stopOf(r),'REFRESH_LINK_STILL_THERE','a changed title does not fix a listed link');

// 4. A listed link left in place is named.
const half=clone(good);half.entries[1].sources.push(['x','https://gone.example.com/x/']);
assert.equal(stopOf(run({after:half,afterPrices:PRICES_ALL})),'REFRESH_LINK_STILL_THERE');

// 5. A deep link "fixed" with the vendor's front page is refused; the real deep page is accepted (above).
const front=clone(good);front.entries[0].tools=[['Calendly','https://calendly.com/']];front.entries[0].sources=[['Cal','https://calendly.com/'],['Help','https://help.fathom.ai/']];
assert.equal(stopOf(run({after:front,afterPrices:PRICES_ALL})),'REFRESH_HOME_PAGE_LINK');

// 6. A price the issue listed must have a changed row, dated today with an https source.
assert.equal(stopOf(run({after:good,afterPrices:PRICES_OK})),'REFRESH_PRICE_NOT_REREAD','Asana left alone');
assert.equal(stopOf(run({after:good,afterPrices:PRICES_ALL.replace("source_url:'https://slack.com/pricing'","source_url:'http://slack.com/pricing'")})),'REFRESH_PRICE_UNDATED');
assert.equal(stopOf(run({after:good,afterPrices:PRICES_ALL.replace("checked_at:D16,checked_by:'read on","checked_at:D,checked_by:'read on").replace("x:1}","x:11}")})),'REFRESH_PRICE_UNDATED','changed but still dated the old day');

// 7. A new one-pager must be complete; five is the cap; none is ever deleted.
for(const [what,bad] of [['steps',entry('p',{steps:['a']})],['sources',entry('p',{sources:[['a','https://a.com/x']]})],['https',entry('p',{sources:[['a','http://a.com/x'],['b','https://b.com/x']]})],['glossary',entry('p',{tools:[['Unlisted Tool','https://a.com/t']]})]]){
 const g=clone(good);g.entries[g.entries.length-1]=bad;
 assert.equal(stopOf(run({after:g,afterPrices:PRICES_ALL})),'REFRESH_PAGE_NOT_READY',`incomplete page: ${what}`);
}
const many=clone(good);for(let i=0;i<MAX_NEW_PAGES;i++)many.entries.push(entry('extra-'+i));
assert.equal(stopOf(run({after:many,afterPrices:PRICES_ALL})),'REFRESH_TOO_MANY_PAGES');
const gone=clone(good);gone.entries.pop();gone.entries.pop();
assert.equal(stopOf(run({after:gone,afterPrices:PRICES_ALL})),'REFRESH_REMOVED_PAGE');

// 8. A quiet month passes with OUTPUT 0; changes nobody asked for do not.
const quietIssue='# Directory refresh 2027-01-15\n\n## Proposed new one-pagers\n\nNone this month.\n\n```\nDIRECTORY_CHECK_OK: 48 one-pagers\n```\n';
r=verifyRefresh({issueText:quietIssue,before:BEFORE,after:BEFORE,beforePrices:PRICES,afterPrices:PRICES,today:TODAY});
assert.equal(r.code,0);assert.equal(r.lines[0],'OUTPUT 0 directory changes');
r=verifyRefresh({issueText:quietIssue,before:BEFORE,after:good,beforePrices:PRICES,afterPrices:PRICES,today:TODAY});
assert.equal(stopOf(r),'REFRESH_UNASKED_CHANGES');

// 9. The command line: no issue, or an empty one, is a named stop (the run cannot pass on nothing).
const quiet=async fn=>{const log=console.log,lines=[];console.log=l=>lines.push(l);try{return {code:await fn(),lines};}finally{console.log=log;}};
let c=await quiet(()=>main([]));assert.equal(c.code,1);assert.match(c.lines[0],/REFRESH_NO_ISSUE/);
const empty=path.join(ROOT,'.tmp-empty-issue.md');fs.writeFileSync(empty,'  \n');
try{c=await quiet(()=>main(['--issue',empty]));assert.equal(c.code,1);assert.match(c.lines[0],/REFRESH_NO_ISSUE/);}finally{fs.rmSync(empty,{force:true});}

// 10. The schedule: after the check that writes the issue, inside the Mac's night window, a kind and never a model,
// the prompt and verifier exist, and every stop the verifier can print is declared.
const S=JSON.parse(fs.readFileSync(path.join(ROOT,'data/directory-refresh/schedule.json'),'utf8'));
const wf=fs.readFileSync(path.join(ROOT,S.after.workflow),'utf8');
const cron=wf.match(/- cron: '(\d+) (\d+) (\d+) \* \*'/);
assert.ok(cron,'the check has a monthly cron');
assert.ok(S.day_of_month>Number(cron[3]),`the refresh (day ${S.day_of_month}) runs after the check posts its issue (day ${cron[3]})`);
assert.ok(S.day_of_month<=28,'a day that exists every month');
const [hh]=S.start_central.split(':').map(Number);
assert.ok(hh>=22||hh<6,`start ${S.start_central} Central is inside the 22:00-06:30 window`);
assert.equal(S.window_class,'HEAVY');assert.equal(S.window.zone,'America/Chicago');assert.match(S.window.wrapper,/mac-window run HEAVY/);
assert.match(S.model_kind,/^[a-z_]+$/);
assert.ok(!/claude-|gpt|gemini|opus|sonnet|haiku|\d\.\d/i.test(S.model_kind),'a kind, never a model id');
assert.match(S.model_kind_rule,/no paid API/);
for(const f of [S.prompt,S.verifier])assert.ok(fs.existsSync(path.join(ROOT,f)),`${f} exists`);
const src=fs.readFileSync(path.join(ROOT,S.verifier),'utf8');
const printed=new Set([...src.matchAll(/stop\('(\w+)'|NAMED STOP \[(\w+)\]/g)].map(m=>m[1]||m[2]).filter(x=>x!=='<name>'));
for(const n of printed)if(n!=='NAMED')assert.ok(S.named_stops.includes(n),`stop ${n} is declared in the schedule`);
for(const n of S.named_stops.filter(x=>x!=='NO_PLAN_SEAT'))assert.ok(src.includes(n),`declared stop ${n} exists in the verifier`);
assert.ok(printed.size>=10,'the verifier names its stops');
assert.equal(S.output.floor,0);assert.match(S.output.floor_why,/quiet month/i);
assert.match(S.first_run_open_loops_row,/^Check wkys-directory-refresh produced directory changes by/);
const prompt=fs.readFileSync(path.join(ROOT,S.prompt),'utf8');
for(const need of [/work\/directory-refresh-YYYY-MM/,/never a draft/,/never merge/i,/front page/,/directory-refresh-verify\.mjs/,/REFRESH_CHANGED_NOTHING/,/at most 5/,/Never use a paid API/])assert.match(prompt,need);
assert.ok(S.never.includes('merge')&&S.never.includes('paid API'));

console.log('DIRECTORY_REFRESH_VERIFY_PASS');
