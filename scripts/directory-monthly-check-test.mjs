#!/usr/bin/env node
// The monthly directory check: it must fail on dead links and unread prices, refuse to pass when it read nothing or could
// not reach the web, and run for real over today's 43 one-pagers (with a fake network, never the live one).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {ENTRIES} from '../site/directory-data.mjs';
import {VENDOR_LIBRARY} from '../server/vendor-prices.mjs';
import {collectLinks,classify,checkLinks,priceReport,proposals,summarize,refreshDoc,main,MIN_ENTRIES,MIN_LINKS,PRICE_READ_MAX_AGE_DAYS} from './directory-monthly-check.mjs';

const DAY=86400000,NOW=Date.parse('2026-12-23T12:00:00Z');
const quiet=async fn=>{const log=console.log;console.log=()=>{};try{return await fn();}finally{console.log=log;}};

// 1. Links: every tool and source link of every one-pager is collected, once, with who uses it.
const links=collectLinks(ENTRIES);
assert.ok(ENTRIES.length>=MIN_ENTRIES&&links.length>=MIN_LINKS,`real directory read: ${ENTRIES.length} one-pagers, ${links.length} links`);
for(const e of ENTRIES)for(const [,u] of [...e.tools,...e.sources])assert.ok(links.some(l=>l.url===u&&l.uses.some(x=>x.startsWith(e.slug+' '))),`${e.slug}: ${u} collected`);
assert.equal(new Set(links.map(l=>l.url)).size,links.length,'each link once');

// 2. classify: gone is dead; a bot wall or server error is unknown, never ok; a move is named.
const R=(status,url)=>({status,url});
assert.equal(classify('https://a.com/x/',R(200,'https://a.com/x/')).status,'ok');
assert.equal(classify('https://a.com/x/',R(404,'https://a.com/x/')).status,'dead');
assert.equal(classify('https://a.com/x/',R(410,'https://a.com/x/')).status,'dead');
for(const c of [401,403,429,500,503])assert.equal(classify('https://a.com/x/',R(c,'https://a.com/x/')).status,'unknown',`HTTP ${c}`);
assert.equal(classify('https://a.com/x/',null).status,'unknown');
assert.equal(classify('https://www.a.com/x/',R(200,'https://a.com/x/')).status,'ok','www alone is not a move');
assert.equal(classify('https://a.com/x/',R(200,'https://b.com/x/')).status,'moved');
assert.equal(classify('https://a.com/docs/guide/',R(200,'https://a.com/')).status,'moved','sent from a deep page to the front page');

// 3. checkLinks: a network failure is unknown (after one retry), order is kept, a thrown fetch never becomes ok.
let calls=0;
let res=await checkLinks([{url:'https://a.com/1',uses:[]},{url:'https://a.com/2',uses:[]},{url:'https://a.com/3',uses:[]}],{fetchImpl:async u=>{if(u.endsWith('2')){calls++;throw new Error('offline');}return {status:u.endsWith('3')?404:200,url:u};}});
assert.deepEqual(res.map(r=>r.status),['ok','unknown','dead']);
assert.equal(calls,2,'an unknown link is tried twice');

// 4. summarize: the exit code comes from the counts.
const L=(status,url='https://a.com/x')=>({url,status,detail:'x',uses:['page (tool)']});
const okLinks=Array.from({length:MIN_LINKS},(_,i)=>L('ok',`https://a.com/${i}`));
const goodPrices={tracked:[{product:'T',age:3,hasPrice:true,trusted:true,source_url:'https://t.com',pages:['p']}],untracked:[]};
let s=summarize({entries:ENTRIES,links:okLinks,prices:goodPrices});
assert.equal(s.code,0);assert.ok(s.lines.some(l=>l.startsWith('DIRECTORY_CHECK_OK')));assert.match(s.lines[0],/^OUTPUT \d+ one-pagers, \d+ links read/);
s=summarize({entries:[],links:okLinks,prices:goodPrices});
assert.equal(s.code,2);assert.ok(s.lines.some(l=>l.includes('DIRECTORY_EMPTY')),'zero one-pagers read is a named stop');
s=summarize({entries:ENTRIES,links:okLinks.slice(0,MIN_LINKS-1),prices:goodPrices});
assert.equal(s.code,2,'too few links read is a named stop, never a pass');
s=summarize({entries:ENTRIES,links:[...okLinks.slice(1),L('dead','https://gone.com/p')],prices:goodPrices});
assert.equal(s.code,1);assert.ok(s.lines.some(l=>l.startsWith('DEAD LINK: https://gone.com/p')));assert.ok(!s.lines.some(l=>l.startsWith('DIRECTORY_CHECK_OK')));
s=summarize({entries:ENTRIES,links:[...okLinks.slice(0,MIN_LINKS-20),...Array.from({length:20},(_,i)=>L('unknown',`https://u.com/${i}`))],prices:goodPrices});
assert.equal(s.code,75,'a run that could not reach the web is not verified');assert.ok(s.lines.some(l=>l.includes('LINKS_NOT_VERIFIED')));
s=summarize({entries:ENTRIES,links:[...okLinks.slice(0,MIN_LINKS-5),...Array.from({length:5},(_,i)=>L('unknown',`https://u.com/${i}`))],prices:goodPrices});
assert.equal(s.code,0,'a few bot-walled links are listed as unknown but do not fail');assert.equal(s.lines.filter(l=>l.startsWith('UNKNOWN')).length,5);
s=summarize({entries:ENTRIES,links:okLinks,prices:{tracked:[{product:'Stale Tool',age:80,hasPrice:true,trusted:false,source_url:'https://s.com',pages:['p']}],untracked:[]}});
assert.equal(s.code,1);assert.ok(s.lines.some(l=>l.startsWith('PRICE NEEDS A HAND READ: Stale Tool')));

// 5. priceReport: a price read by hand long ago is not trusted unless today's page confirmed it.
const rowOld={product:'Old Tool',source_url:'https://o.com/pricing',checked_at:new Date(NOW-(PRICE_READ_MAX_AGE_DAYS+1)*DAY).toISOString(),checked_by:'read on the vendor pricing page',paid_relationship:false,price_lines:['Old Tool: USD 10 per user per month'],page_words:['$10']};
const rowNew={...rowOld,product:'New Tool',checked_at:new Date(NOW-PRICE_READ_MAX_AGE_DAYS*DAY).toISOString()};
const fakeEntries=[{slug:'a',tools:[['Old Tool','https://o.com/'],['New Tool','https://n.com/'],['Unlisted','https://u.com/']],sources:[]}];
let p=priceReport(fakeEntries,{now:NOW,rows:[rowOld,rowNew]});
assert.deepEqual(p.tracked.map(t=>[t.product,t.trusted]),[['Old Tool',false],['New Tool',true]],'46 days is untrusted, 45 is the last trusted day');
assert.deepEqual(p.untracked,['Unlisted']);
p=priceReport(fakeEntries,{now:NOW,rows:[rowOld,rowNew],confirmed:new Set(['Old Tool'])});
assert.equal(p.tracked[0].trusted,true,"today's page confirming it makes it trusted");
const real=priceReport(ENTRIES,{now:NOW});
assert.ok(real.tracked.length>=10,`real one-pager tools with a dated price row: ${real.tracked.length}`);

// 6. proposals: a search a one-pager already answers is left out; one it does not is listed; old data is flagged.
const ents=[{title:'Text back every missed call',summary:'missed call text',tools:[['Zapier','x']]}];
let pr=proposals({targets:{generated_at:new Date(NOW-DAY).toISOString(),targets:[{query:'missed call text back',score:9},{query:'fleet gps tracker pricing',score:7}]},gsc:{collected_at:new Date(NOW-90*DAY).toISOString(),queries:[{keys:['zapier'],impressions:50}]},entries:ents,now:NOW});
assert.deepEqual(pr.list.map(x=>x.query),['fleet gps tracker pricing']);
assert.ok(pr.notes.some(n=>n.startsWith('gsc_truth.json')&&n.includes('90 days')));
assert.equal(proposals({targets:null,gsc:null,entries:ents,now:NOW}).examined,0);

// 7. The real path: main() over today's one-pagers with a fake network.
const page=ok=>async u=>({status:ok,ok:ok>=200&&ok<300,url:u,text:async()=>VENDOR_LIBRARY.flatMap(r=>[...(r.page_words||[]),...(r.evidence||[]).flatMap(e=>e.page_words||[]),...Object.values(r.facts||{}).flatMap(f=>f?.page_words||[])]).join(' ')});
assert.equal(await quiet(()=>main([],{fetchImpl:page(200),now:NOW})),0,'every link loads and every price was read lately: passes');
assert.equal(await quiet(()=>main([],{fetchImpl:page(503),now:NOW})),75,'the whole web down: not verified, never green');
assert.equal(await quiet(()=>main([],{fetchImpl:async()=>{throw new Error('offline');},now:NOW})),75,'no network: not verified');
const dead=async u=>u.includes('zapier')?{status:404,url:u,text:async()=>''}:page(200)(u);
assert.equal(await quiet(()=>main([],{fetchImpl:dead,now:NOW})),1,'one dead link fails the run');
const later=Date.parse('2027-03-01T12:00:00Z');
assert.equal(await quiet(()=>main([],{fetchImpl:async u=>({status:200,ok:true,url:u,text:async()=>'a page with no prices on it'}),now:later})),1,'prices nobody read for months and today\'s page does not show: fails by name');
assert.equal(await quiet(()=>main([],{fetchImpl:page(200),now:later})),0,"the same months later, but today's page still carries every quote: passes");

// 8. The workflow runs this check monthly, on a schedule and on demand, and runs this test on every change.
const wf=fs.readFileSync(new URL('../.github/workflows/directory-monthly-check.yml',import.meta.url),'utf8');
assert.match(wf,/cron: '\d+ \d+ \d+ \* \*'/,'monthly cron: one day of the month, every month');
assert.match(wf,/workflow_dispatch/);assert.match(wf,/node scripts\/directory-monthly-check\.mjs/);assert.match(wf,/node scripts\/directory-monthly-check-test\.mjs/);
const steps=wf.split(/\n      - /);
const live=steps.find(x=>/node scripts\/directory-monthly-check\.mjs/.test(x)),issue=steps.find(x=>/gh issue create/.test(x));
assert.ok(live&&/if: github\.event_name != 'push'/.test(live),'the live web check never runs on a push (a push runs the offline test only)');
assert.ok(issue&&/gh issue comment/.test(issue),'a run opens or comments on an issue a person sees');
assert.match(issue,/if: \$\{\{ !cancelled\(\) && github\.event_name != 'push' \}\}/,'the issue is posted after a red check too, never on a push');
assert.match(issue,/problems found/,'a red month keeps its "problems found" issue title');
assert.match(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8'),/directory-monthly-check-test\.mjs/,'the test is in npm test');

// 9. The monthly refresh page (her ask: nothing goes live; a person reads it. Coordinator 23 Dec: it rides the monthly issue, not a pull request).
//    proposals name the nearest one-pager; a drifted price is its own line; the page is written only when the check really read.
const ents2=[{slug:'missed-calls',title:'Text back every missed call',summary:'missed call text',tools:[['Zapier','x']]},{slug:'other',title:'Invoice chasing',summary:'late invoices',tools:[]}];
pr=proposals({targets:{generated_at:new Date(NOW-DAY).toISOString(),targets:[{query:'missed fleet gps tracker',score:9}]},gsc:null,entries:ents2,now:NOW});
assert.equal(pr.list[0].nearest,'missed-calls','a proposal names the one-pager it overlaps most');
s=summarize({entries:ENTRIES,links:okLinks,prices:goodPrices,drift:[{product:'Drift Tool',missing:['$29 per month'],source_url:'https://d.com/pricing'}]});
assert.ok(s.lines.some(l=>l.startsWith('PRICE DRIFT: Drift Tool')&&l.includes('$29 per month')),'a vendor page that no longer shows a quoted price is named');
const doc=refreshDoc({lines:['OUTPUT x'],props:{list:[{query:'fleet gps pricing',from:'Search Console',demand:12,nearest:'missed-calls',overlap:0.25}],notes:['gsc_truth.json: 90 days old, proposals may be old']},date:NOW});
assert.match(doc,/- \[ \] "fleet gps pricing" \(Search Console, demand 12\); nearest existing one-pager: missed-calls \(25%/);
assert.match(doc,/Directory refresh 2026-12-23/);assert.match(doc,/This page changes nothing live/);assert.match(doc,/Note: gsc_truth\.json/);
assert.match(refreshDoc({lines:[],props:{list:[],notes:[]},date:NOW}),/None this month\./,'an empty list says so');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'dir-refresh-'));
const f1=path.join(tmp,'ok.md');
assert.equal(await quiet(()=>main(['--refresh-md',f1],{fetchImpl:page(200),now:NOW})),0);
assert.ok(fs.existsSync(f1)&&/Directory refresh 2026-12-23/.test(fs.readFileSync(f1,'utf8')),'a clean run writes the page');
const f2=path.join(tmp,'dead.md');
assert.equal(await quiet(()=>main(['--refresh-md',f2],{fetchImpl:dead,now:NOW})),1);
assert.ok(/DEAD LINK/.test(fs.readFileSync(f2,'utf8')),'a run with a dead link still writes the page, with the dead link on it');
const f3=path.join(tmp,'down.md');
assert.equal(await quiet(()=>main(['--refresh-md',f3],{fetchImpl:page(503),now:NOW})),75);
assert.ok(!fs.existsSync(f3),'a run that could not reach the web writes no page, so no issue carries a check that proved nothing');
fs.rmSync(tmp,{recursive:true,force:true});
//    the workflow can only read the repo and write issues: no push, no pull request, no merge. The page rides the issue and the run.
const perms=wf.match(/\npermissions:\n((?:  .*\n)+)/);
assert.ok(perms&&perms[1].split('\n').map(x=>x.replace(/#.*/,'').trim()).filter(Boolean).sort().join('|')==='contents: read|issues: write','permissions are contents: read and issues: write, nothing more');
assert.ok(!/git push|gh pr |pull-requests|contents: write|--draft/.test(wf),'no push, no pull request, no write to the repo');
const art=steps.find(x=>/actions\/upload-artifact@v4/.test(x));
assert.ok(art&&/directory-report\.md/.test(art)&&/directory-refresh\.md/.test(art)&&/!cancelled\(\)/.test(art),'the report and the refresh page are kept with the run, red or green');
assert.match(issue,/cp directory-refresh\.md issue-source\.md/,'the issue body is the refresh page');
assert.match(issue,/--body-file issue-body\.md/);
assert.match(issue,/REFRESH_NOT_WRITTEN[^\n]*\n\s*exit 1/,'no page written is a loud stop');
assert.ok(issue.indexOf('gh issue create')<issue.indexOf('REFRESH_NOT_WRITTEN'),'the issue is posted before the loud stop, so the report is never lost');
assert.match(live,/--refresh-md directory-refresh\.md/);

console.log('Directory monthly check: dead links fail, unread prices fail, an empty read or a dead network is a named stop, proposals never fail the run.');
