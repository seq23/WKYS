// The writer's render records for the P5 founder digest (P4 step 7, coordinator scope add 1): every key the digest reads
// is written by code into the publication export, from what the renderer prints, at the check that binds it.
import assert from 'node:assert/strict';
import {renderRecords,RENDER_RECORD_KEYS,shownText,legalLines} from '../server/render-records.mjs';
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {line} from '../server/line-sets.mjs';
import {moneyKeep} from '../server/money-keep.mjs';
import {cardPackId} from '../server/card-parts.mjs';
import {buildDigest} from '../server/blueprint-founder-digest.mjs';
import {advancedDraft} from '../server/automation.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {answersFixture,structureFixtureV3,writerReply} from './assessment-structure-fixture.mjs';

const v2=(o={})=>({...answersFixture,intake_version:2,v2:{c1:'owner',c1b:'home_services',o1_size:'6_15',c2:'Northside Heating',...o}});
const pass='{"version":1,"verdict":"pass","findings":[]}';
async function publish(answers){
 // Every listed row is planned (decided-facts.mjs workflowRanking), so the fixture plans as many workflows as rows.
 const doc=structureFixtureV3(answers,{n:Math.max(1,Math.min(3,answers?.v2?.wf?.length||1))}),jenv=await jobEnv(),original=globalThis.fetch;
 try{const h=await blueprintJob(jenv,(m,vendor)=>vendor==='gemini'?pass:writerReply(doc,m));
  const job={...h.job,ai_calls:0};
  const r=await advancedDraft(jenv,{answers},[],h.call,job);
  return {pub:typeof r.publication==='string'?JSON.parse(r.publication):r.publication,job,reserved:h.reservations.length};}
 finally{globalThis.fetch=original;}
}

// 1. The real path: a written publication carries every key the digest reads, and the digest reads them as records
//    (not "records missing").
{const answers={...v2({wf:[{id:'w1',name:'Dispatch calls'},{id:'w9',name:'TEST ask nobody planned'}]}),workflows:answersFixture.workflows+'; monthly client status reports'};
 const {pub,job,reserved}=await publish(answers),rec=pub.export.render_records;
 assert.equal(pub.export.wording_edition,2,'a new publication carries the wording edition, so published files keep their words');
 // The job row mirrors every reservation, the independent review's included (its frozen copy syncs back), so the
 // ceiling check before the next call sees the whole spend so far.
 assert.equal(job.ai_calls,reserved,'every reservation is on the row');assert.ok(job.reserved_microusd>0);
 assert.ok(rec&&typeof rec==='object','the export carries render_records');
 for(const k of RENDER_RECORD_KEYS)assert.ok(Object.hasOwn(rec,k),'render_records.'+k);
 assert.deepEqual(Object.keys(rec).sort(),[...RENDER_RECORD_KEYS].sort(),'no key the digest does not read, none missing');
 // calls_used counts every model call the job reserved, the sealing check included.
 assert.ok(Number.isSafeInteger(rec.calls_used)&&rec.calls_used>0&&rec.calls_used<=job.ai_calls,`calls_used ${rec.calls_used} of ${job.ai_calls}`);
 // The notices print in the rendered volumes, read back from the renderer's own output.
 assert.ok(rec.legal_lines.expected.includes('notices'));assert.equal(rec.legal_lines.fired.notices,11,'all 11 notices printed');
 // Every ask is heard: each row lands on the card code assigned it (decided-facts.mjs: intake rows by code, never a
 // model), and a row no card plans (a replay of an older draft) lands as not placed, never dropped.
 assert.equal(rec.asks_heard.length,2);
 assert.ok(rec.asks_heard.every(a=>/^Card \d$/.test(a.landed)),'every listed row is planned on a card: '+JSON.stringify(rec.asks_heard));
 {const ex=structuredClone(pub.export);ex.sections['Workflow card'].find(c=>c.intake_workflow==='w9').intake_workflow='added';
  const again=renderRecords({answers,ex,report:ex.report||''});
  assert.ok(again.asks_heard.some(a=>a.ask==='TEST ask nobody planned'&&/not placed/.test(a.landed)),JSON.stringify(again.asks_heard));}
 assert.equal(typeof rec.page_one==='string'||rec.page_one===null,true);
 assert.ok(Array.isArray(rec.figure_sources)&&Array.isArray(rec.flags)&&Array.isArray(rec.held)&&Array.isArray(rec.contradictions));
 const digest=buildDigest({export_json:pub.export,intake:answers,revision:0});
 assert.ok(!digest.blocking.some(b=>b.kind==='fit_check_missing'&&b.where==='Writer records'),'the digest sees the records');
 // Money you can keep: counted only from what the volumes print. The renderer prints no §8b rows today, so the count is
 // 0 and the digest refuses one-click (an honest zero, never a planned count claimed as printed).
 assert.ok(rec.money_rows&&Number.isInteger(rec.money_rows.printed));
 if(rec.money_rows.printed===0)assert.ok(digest.blocking.some(b=>b.kind==='money_rows_zero'));}

// 2. Read back from what prints: a notice the renderer did not print counts as not fired, and the digest flags the set.
{const answers=v2();const {pub}=await publish(answers);const ex=pub.export;
 const ok=renderRecords({answers,ex,report:'x'});assert.equal(ok.legal_lines.fired.notices,11);
 // A render that fails is unread: no fired counts, a flag, and the digest blocks one-click on the missing sets.
 const broken=renderRecords({answers,ex:{...ex,card_frames:[{workflow_id:'nope'}]},report:'x'});
 assert.deepEqual(broken.legal_lines.fired,{},'nothing counted as printed when the render did not run');
 assert.ok(broken.flags.some(f=>f.kind==='render'));
 // The digest reads the volumes as they print now; when they cannot render either, the sealed record's gaps block.
 assert.ok(buildDigest({export_json:{...ex,card_frames:[{workflow_id:'nope'}],render_records:broken},intake:answers,revision:0}).blocking.some(b=>b.kind==='legal_set_missing'));
 // A record sealed before the pinned sets printed (20 Dec 2026) is read again from today's print: no stale "did not fire".
 const stale={...ok,legal_lines:{fired:{notices:11},expected:['notices','business_texting']}};
 assert.ok(!buildDigest({export_json:{...ex,render_records:stale},intake:answers,revision:0}).blocking.some(b=>b.kind==='legal_set_missing'),'today\'s print, not the stale record');
 // A volume that drops notice 3 counts 10 fired, read from the printed text itself.
 const vol=blueprintVolumes({...ex,report:'x'},{answers}),text=shownText(vol.blueprint.html);
 assert.equal(legalLines(text,answers,null).fired.notices,11);
 const lead=line('notice_3').split(' ').slice(0,6).join(' ');assert.ok(text.includes(lead));
 assert.equal(legalLines(text.replace(lead,'TEST cut'),answers,null).fired.notices,10,'a dropped notice is not counted');}

// 3. Held, contradictions and flags come from this draft's own code findings; warnings are flags, never holds.
{const answers=v2();const {pub}=await publish(answers);
 const rec=renderRecords({answers,ex:pub.export,report:'x',structure:{findings:[{section:'Finished work',issue:'TEST open finding'}],warnings:['MAIN_READ_LONG']},frames:[{section:'Growth moves',issue:'TEST frame claim'}]});
 assert.deepEqual(rec.held.map(h=>h.section),['Finished work','Growth moves']);
 assert.ok(rec.flags.some(f=>f.kind==='warning'&&f.text==='MAIN_READ_LONG'));
 const digest=buildDigest({export_json:{...pub.export,render_records:rec},intake:answers,revision:0});
 assert.ok(digest.blocking.some(b=>b.kind==='held'&&b.where==='Finished work'));}

// 4. Trade: no trade step, no trade record; a trade step whose research never ran is recorded and flagged, never passed.
{const answers=v2();const {pub}=await publish(answers);
 assert.equal(renderRecords({answers,ex:pub.export,report:'x'}).trade,null);
 const t=v2({c1b_line:'TEST mobile dog grooming',trade:{blocks:{main:{fixed:{},set_id:'s1',answers:{q1:'TEST',q1_other:'x'}}}}});
 const rec=renderRecords({answers:t,ex:pub.export,report:'x'});
 assert.equal(rec.trade.c1b_line,'TEST mobile dog grooming');assert.equal(rec.trade.questions.asked,1);
 assert.equal(rec.trade.research.ran,false);assert.ok(rec.flags.some(f=>f.kind==='research'));
 const ran=renderRecords({answers:t,ex:pub.export,report:'x',research:{ran:true,rows:[{kind:'rule',as_of:'2026-03-01'},{kind:'system',as_of:'2025-11-01'}],refused:[]}});
 assert.deepEqual(ran.trade.research.admitted,{rule:1,system:1});assert.equal(ran.trade.research.oldest_as_of,'2025-11-01');
 assert.ok(!ran.flags.some(f=>f.kind==='research'));}

// 5. Figure sources name the answer field that holds the figure, in the digest's own `where` form.
{const answers=v2({c21:[{tool:'TEST Tool',usd:450}]});
 const ex={sections:{'Finished work':[{workflow_id:'W1',text:'Cut TEST Tool ($450 a month).'}]},evidence:[]};
 const rec=renderRecords({answers,ex,report:'x',facts:[JSON.stringify(answers)]});
 assert.ok(rec.figure_sources.some(f=>f.figure==='$450'&&/c21\[0\]\.usd$/.test(f.field)&&f.where==='Finished work › W1 › text'),JSON.stringify(rec.figure_sources));}

// 6. Money rows count only what the volumes print: the plan's rows that the rendered text does not carry are not printed.
{const answers=v2({c21:[{tool:'TEST Tool',usd:450}]});const {pub}=await publish(answers);
 const planned=moneyKeep({answers:answers.v2,pack:cardPackId(answers)}).rows;assert.ok(planned.length>=1,'the plan has a Money row');
 const vol=blueprintVolumes({...pub.export,report:'x'},{answers}),text=shownText(vol.blueprint.html)+' '+shownText(vol.workbook.html);
 const shown=planned.filter(r=>r.what&&text.includes(r.what.replace(/\s+/g,' '))).length;
 assert.equal(renderRecords({answers,ex:pub.export,report:'x'}).money_rows.printed,shown,'printed = rows the volumes carry');
 // §8b prints in the Blueprint volume (PD127): every planned row, the pinned opener, the buyer's own arithmetic and the
 // record-keeping guard on the cut row, all from code; the count records every one as printed.
 const bp=shownText(vol.blueprint.html);
 assert.equal(shown,planned.length,'every planned Money row is printed');
 for(const r of planned)assert.ok(bp.includes(r.what.replace(/\s+/g,' ')),'Blueprint volume carries: '+r.what);
 assert.ok(bp.includes(line('money_opener_pd127')),'the pinned §8b opener prints');
 const cut=planned.find(r=>r.kind==='cut');assert.ok(cut?.math&&/\$450/.test(cut.math)&&bp.includes(cut.math),'the cut row prints its arithmetic on the buyer\'s own $450');
 assert.ok(bp.includes(line('money_page1_line').replace('{total}','5,400'))||/about \$5,400\/yr, from your own answers/.test(bp),'the lane total is the buyer\'s own $450 x 12');
 assert.ok(vol.blueprint.outline.some(o=>o.title==='Money you can keep'),'§8b is a bookmarked section');
 assert.ok(renderRecords({answers,ex:pub.export,report:'x'}).money_rows.printed>=1,'printed rows counted');
 assert.equal(renderRecords({answers,ex:pub.export,report:'x'}).money_rows.from_buyer,1,'one row carries a figure from the buyer');}
// 6a. A §8b with no figure from the buyer prints its rows but not the page-1 "see §8b" pointer inside §8b itself.
{const answers=v2();const {pub}=await publish(answers);const html=blueprintVolumes({...pub.export,report:'x'},{answers}).blueprint.html;
 const sec=html.slice(html.indexOf('id="blueprint-money-you-can-keep"'),html.indexOf('</section>',html.indexOf('id="blueprint-money-you-can-keep"')));
 assert.ok(sec.length>200,'§8b prints for a buyer with no cut tools');
 assert.ok(!shownText(sec).includes(line('money_page1_line_nofigure')),'no self-referring pointer inside §8b');}
// 6b. Lanes: a combined buyer's personal Money rows print only in the Personal Workbook, never in the business volumes.
{const answers=v2({c1:'combined',c21:[{tool:'TEST Slack',usd:40,lane:'business'},{tool:'TEST Streaming',usd:15,lane:'personal'}]});const {pub}=await publish(answers);
 const biz=blueprintVolumes({...pub.export,report:'x'},{answers}),bizText=shownText(biz.blueprint.html)+' '+shownText(biz.workbook.html);
 const per=shownText(blueprintVolumes({...pub.export,report:'x'},{answers,lane:'personal'}).workbook.html);
 assert.match(bizText,/TEST Slack/);assert.doesNotMatch(bizText,/TEST Streaming/,'no personal Money row in the business volumes');
 assert.match(per,/TEST Streaming/);assert.doesNotMatch(per,/TEST Slack/,'no business Money row in the Personal Workbook');}

assert.equal(shownText('<p>Don&#39;t &amp; <b>stop</b></p>').trim(),"Don't & stop");
console.log('render-records-test: ok');

// 7. Figure A (PD127; coordinator catch on #149): new monthly spend comes from the publication's own priced, cited monthly
// costs. The same tool on two workflows counts once; None, Quote needed and a malformed field add nothing; the net line
// prints the amount, and the render records carry it.
{const {newToolsFromSections}=await import('../server/assessment-financial.mjs');const {moneyKeepText}=await import('../server/money-keep.mjs');
 const rows=[{workflow_id:'W1',setup_cost:'None: uses tools you already pay for',recurring_cost:'USD 30 a month: TEST Scheduler, 2 seats, source E1'},
  {workflow_id:'W2',setup_cost:'None: uses tools you already pay for',recurring_cost:'USD 30 a month: TEST Scheduler, 2 seats, source E1'},
  {workflow_id:'W3',setup_cost:'None: uses tools you already pay for',recurring_cost:'USD 12.50 a month: TEST Reader, source E2'},
  {workflow_id:'W4',setup_cost:'None: uses tools you already pay for',recurring_cost:'Quote needed: TEST Suite for 6 seats (priced on request)'},
  {workflow_id:'W5',setup_cost:'None: uses tools you already pay for',recurring_cost:'about $99 monthly for TEST Thing'}];
 const tools=newToolsFromSections({'Cost assumptions':rows});
 assert.deepEqual(tools.map(t=>[t.usd_month,t.lane,t.source]),[[30,'business','E1'],[12.5,'business','E2']]);
 assert.deepEqual(newToolsFromSections({}),[]);
 const answers=v2({c21:[{tool:'TEST Tool',usd:450}]}),m=moneyKeep({answers:answers.v2,pack:cardPackId(answers),new_tools:tools});
 assert.equal(m.lanes.business.A,42.5);assert.match(moneyKeepText(m),/\$42\.5/,'the net line prints the new monthly spend');
 // Personal-lane tools stay in the personal lane.
 assert.deepEqual(newToolsFromSections({'Cost assumptions':rows.slice(2,3)},()=>'personal').map(t=>t.lane),['personal']);
 const rec=renderRecords({answers,ex:{sections:{'Cost assumptions':rows},evidence:[]},report:'x'});
 assert.equal(rec.money_rows.new_spend.business,42.5,'render records count the plan\'s own monthly spend');assert.equal(rec.money_rows.new_tools,2);}
console.log('Figure A: new monthly spend from the plan\'s own priced costs.');
// The volumes print the net line from the same priced costs (blueprint-html moneyFor), and the records count it.
{const answers=v2({c21:[{tool:'TEST Tool',usd:450}]});const {pub}=await publish(answers);
 const ex={...pub.export,sections:{...pub.export.sections,'Cost assumptions':pub.export.sections['Cost assumptions'].map((r,i)=>({...r,recurring_cost:`USD ${i?'10':'30'} a month: TEST Seat ${i}, source E1`}))}};
 const want=ex.sections['Cost assumptions'].reduce((a,r,i)=>a+(i?10:30),0);
 const vol=blueprintVolumes({...ex,report:'x'},{answers}),text=shownText(vol.blueprint.html)+' '+shownText(vol.workbook.html);
 assert.ok(text.includes('$'+want),'the volumes print the new monthly spend $'+want);
 assert.equal(renderRecords({answers,ex,report:'x'}).money_rows.new_spend.business,want);}
console.log('Figure A prints in the volumes.');
