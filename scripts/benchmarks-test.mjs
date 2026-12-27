// A published figure reaches the writer and prints only when its own page states it; anything else is dropped and the
// Blueprint calls its targets estimates. TEST pages and recorded replies only: no network, no model.
import assert from 'node:assert/strict';
import {checkFigures,publishedFigures,figureRow} from '../server/benchmarks.mjs';
import {tradePreStep} from '../server/automation.mjs';
import {blueprintVolumes,tradeoffRows} from '../server/blueprint-html.mjs';
import {publicationExport} from '../server/assessment-exports.mjs';
import {laneData} from '../server/blueprint-lanes.mjs';
import {fixturePublication} from './render-fixture-data.mjs';

const URL1='https://clinic-board.example.org/report';
const PAGE='<html><head><script>var x="99%"</script></head><body><p>Published 2025.</p><p>Clinics that send a reminder cut missed visits by <b>38%</b> on average.</p></body></html>';
const SENTENCE='Clinics that send a reminder cut missed visits by 38% on average.';
const row=(claim,extra={})=>({kind:'benchmark',claim,source_url:URL1,domain:'clinic-board.example.org',as_of:'2025-03-02',jurisdiction:'US',verified:true,...extra});
const research=rows=>({rows,refused:[],ran:true});
const html=(body,status=200,headers={})=>new Response(body,{status,headers:{'content-type':'text/html',...headers}});
const quoting=quote=>async(env,prompt,input)=>({model:'recorded',reply:{rows:input.rows.map(r=>({id:r.id,quote}))}});
const deps=(over={})=>({fetcher:async()=>html(PAGE),resolve:async()=>['93.184.216.34'],log:()=>{},read:quoting(SENTENCE),...over});
const claim='Reminders cut missed visits by 38%';
const dropped=(out,why)=>{assert.equal(out.rows.length,0,why);assert.equal(out.refused.length,1,why);assert.equal(out.refused[0].claim.length>0,true,why);};

// The page states the figure: the row is verified and carries the page's own words.
{
 const out=await checkFigures({},research([row(claim)]),deps());
 assert.equal(out.rows[0].verified,true);assert.equal(out.rows[0].quote,SENTENCE);
 assert.deepEqual(publishedFigures(out),[{quote:SENTENCE,source_url:URL1,domain:'clinic-board.example.org',as_of:'2025-03-02'}]);
}
// The reader is sent the claim and the page's visible text, nothing else.
{
 let seen;
 await checkFigures({},research([row(claim,{buyer_email:'test@example.com'})]),deps({read:async(e,p,input)=>{seen=input;return {reply:{rows:[]}};}}));
 assert.deepEqual(Object.keys(seen),['rows']);assert.deepEqual(Object.keys(seen.rows[0]).sort(),['claim','id','page']);
 assert.ok(!seen.rows[0].page.includes('<')&&!seen.rows[0].page.includes('99%'),'no markup and no script text');
}
// A quote the page does not carry is not believed.
dropped(await checkFigures({},research([row(claim)]),deps({read:quoting('Clinics cut missed visits by 38% within a month.')})),'invented quote');
// A figure altered from the page is not believed.
dropped(await checkFigures({},research([row('Reminders cut missed visits by 58%')]),deps()),'altered figure');
// A year may stand elsewhere on the page; any other figure may not.
assert.equal((await checkFigures({},research([row('In 2025 reminders cut missed visits by 38%')]),deps())).rows.length,1,'year on the page');
dropped(await checkFigures({},research([row('In 2019 reminders cut missed visits by 38%')]),deps()),'a year the page never states');
// A claim with no figure to check is not a published figure.
dropped(await checkFigures({},research([row('Reminders reduce missed visits')]),deps()),'no number');
// Markup or a link in a quote never prints.
{
 const q='Reminders cut missed visits by 38% see https://elsewhere.example.org';
 dropped(await checkFigures({},research([row(claim)]),deps({fetcher:async()=>html(`<p>${q}</p>`),read:quoting(q)})),'a link inside the quote');
}
// The page is down, or the model is: estimate, never a claimed source. A page that could not be read is never sent.
{
 let asked=0;const count=async()=>{asked++;return {reply:{rows:[{id:0,quote:SENTENCE}]}};};
 dropped(await checkFigures({},research([row(claim)]),deps({fetcher:async()=>html('down',503),read:count})),'503');
 dropped(await checkFigures({},research([row(claim)]),deps({fetcher:async()=>{throw new Error('offline');},read:count})),'no network');
 assert.equal(asked,0,'no page, no model call');
 dropped(await checkFigures({},research([row(claim)]),deps({read:async()=>{throw new Error('model down');}})),'model throws');
 dropped(await checkFigures({},research([row(claim)]),deps({read:async()=>null})),'model off');
 dropped(await checkFigures({},research([row(claim)]),deps({read:async()=>({reply:{rows:'nonsense'}})})),'unusable reply');
 dropped(await checkFigures({},research([row(claim)]),deps({read:undefined})),'no key in this environment');
}
// Redirects: a private address and another site are both refused; the cited page is never taken from elsewhere.
for(const to of ['https://169.254.169.254/latest','https://other.example.net/report']){
 const fetched=[];
 const out=await checkFigures({},research([row(claim)]),deps({fetcher:async u=>{fetched.push(u);return u===URL1?html('',302,{location:to}):html(PAGE);}}));
 dropped(out,to);assert.deepEqual(fetched,[URL1],'the redirect target is never read');
}
dropped(await checkFigures({},research([row(claim)]),deps({resolve:async()=>['10.0.0.7']})),'a name that resolves privately');
// Any non-rule row that states a number needs its page; a rule has its own check; a row with no number is left alone.
assert.equal(figureRow({kind:'system',claim:'The tool costs $40 a month'}),true);
assert.equal(figureRow({kind:'system',claim:'The tool books visits online'}),false);
assert.equal(figureRow({kind:'rule',claim:'Keep records for 7 years'}),false);
assert.equal(figureRow({kind:'kpi',claim:'Missed visits per week'}),false);
{
 const other=[{kind:'rule',claim:'Keep records for 7 years',verified:true},{kind:'system',claim:'Books visits online',verified:true}];
 const out=await checkFigures({},research([...other,row(claim)]),deps({fetcher:async()=>html('gone',404)}));
 assert.deepEqual(out.rows,other);assert.equal(out.refused.length,1);
}

// The writer's pre-step checks the figures once and reuses them on a resumed attempt.
{
 const saved={};const steps={get:(k,sha)=>saved[k]?.sha===sha?saved[k].doc:undefined,put:async(k,sha,doc)=>{saved[k]={sha,doc:JSON.parse(JSON.stringify(doc))};return true;}};
 const call=async path=>path.includes('/spry_trade_sets')?[{block:'main',attempt:1,state:'ready',normaliser:{trade_noun:'clinic',constraint:'role',capacity_role:'field',unit_noun:'visit'}}]:(()=>{throw Error(path);})();
 const a={client_id:'c1',ai_consent_at:'2026-12-12T00:00:00Z',answers:{v2:{c1:'owner',c1b:'other',c3_region:'Texas',trade:{blocks:{main:{fixed:{}}}}}}};
 const lane=o=>({rows:[row(claim)],refused:[],ran:true,set:o.set,reason:''});
 let checks=0;const check=async r=>{checks++;return checkFigures({},r,deps({read:quoting('Not on the page 38%')}));};
 const first=await tradePreStep({},call,a,{id:'j1',lease_id:'l1'},steps,'sha',lane,check);
 assert.equal(first.research.rows.length,0,'an unproven figure never reaches the writer');
 const again=await tradePreStep({},call,a,{id:'j1',lease_id:'l1'},steps,'sha',lane,check);
 assert.equal(checks,1,'a resumed attempt reuses the checked figures');assert.equal(again.research.rows.length,0);
}

// Print: a proven figure is named with its page and month; every target is otherwise called an estimate. A publication
// stored before figures were recorded prints as it did.
{
 const figure={quote:SENTENCE,source_url:URL1,domain:'clinic-board.example.org',as_of:'2025-03-02'};
 const {data,answers}=await fixturePublication();
 const print=d=>{const v=blueprintVolumes(d,{answers,preparedFor:'TEST clinic'});return [v.blueprint.html,v.workbook.html];};
 const old=print(data);
 for(const h of old)assert.ok(!h.includes('Targets are estimates')&&!h.includes('Published figures for your trade'),'old stored publication unchanged');
 for(const h of print({...data,benchmarks:[]})){assert.ok(h.includes('Targets are estimates from your own answers'));assert.ok(!h.includes('Published figures for your trade'));}
 for(const h of print({...data,benchmarks:[figure]})){
  assert.ok(h.includes('Targets are estimates from your own answers'));
  assert.ok(h.includes(SENTENCE)&&h.includes(`href="${URL1}"`)&&h.includes('March 2025'),'quote, page and date');
 }
 for(const h of print({...data,benchmarks:[{...figure,source_url:'javascript:alert(1)'}]}))assert.ok(!h.includes('javascript:'),'only an https page prints');
 // The stored export carries the figures through to the volumes (only well-formed ones), and a personal Blueprint none.
 const {pub}=await fixturePublication();
 const stored=await publicationExport({...pub,export_json:{...pub.export_json,benchmarks:[figure,{quote:'<b>',source_url:URL1}]}},answers);
 assert.deepEqual(stored.benchmarks,[figure]);
 assert.deepEqual(laneData({...data,benchmarks:[figure]},'personal').benchmarks,[]);
}
// Decision criteria: the writer's own three to five print as the columns; a tradeoff stored with the fixed six still reads
// (scripts/paid-batch-b4cdbc9-test.mjs); anything else keeps the plain row, never a half table.
{const part=(a,b,c)=>`Time to go live: ${a}; Data sensitivity: ${b}; Who keeps it running: ${c}.`;
 const own=`BUY: ${part('days','depends on the vendor terms','the vendor')} CONFIGURE: ${part('a week','stays in your account; nothing new leaves','your lead')} BUILD: ${part('six weeks','you control it','your developer')} HYBRID: ${part('two weeks','stays in your account','shared')}`;
 const t=tradeoffRows(own,'BUY: a. CONFIGURE: b. BUILD: c. HYBRID: d. RECOMMENDED: CONFIGURE');
 assert.deepEqual(t.criteria.map(c=>c.label),['Time to go live','Data sensitivity','Who keeps it running']);
 assert.equal(t.rows[1].cells['data sensitivity'],'Stays in your account; Nothing new leaves','a second clause stays with its criterion');
 assert.equal(t.rows[2].cells['time to go live'],'Six weeks');
 assert.deepEqual(t.rows.map(r=>r.chosen),[false,true,false,false]);
 const two='BUY: Speed: days; Data: theirs. CONFIGURE: Speed: a week; Data: yours. BUILD: Speed: weeks; Data: yours. HYBRID: Speed: weeks; Data: yours.';
 assert.equal(tradeoffRows(two),null,'two criteria do not make a comparison table');
}
console.log('Published figures: only what the page states reaches the writer or the Blueprint.');
