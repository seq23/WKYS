#!/usr/bin/env node
// AI-drafted revisions in the founder cockpit (her ask 20 Dec 2026, Option A built, Option B behind a switch): the top card says where the
// latest AI job stands (drafting / ready / held / failed with its reason / sent automatically), and the Option B switch is OFF by default,
// needs a written reason, posts the version she was looking at and shows the new state. Real Chromium, 320 and 390 px, light and dark.
// No model is called. Needs Chromium (npx playwright install chromium).
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {join,normalize} from 'node:path';
import {blueprintFounder} from '../server/blueprint-founder.mjs';
const root=new URL('..',import.meta.url).pathname;
let chromium;try{({chromium}=await import('playwright'));}catch{console.error('NAMED STOP DEPS_MISSING: playwright (run npm ci)');process.exit(2);}
const client='11111111-1111-4111-8111-111111111111',sha='a'.repeat(64),dsha='d'.repeat(64);
const cand={client_id:client,revision:2,assessment_revision:23,state:'published',intake:{intake_version:2,v2:JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-solo-v2.json',import.meta.url),'utf8')).v2,finance_total_hours_week:'95',finance_eligible_hours_week:'39.5',finance_hourly_value_usd:'21',ack_record:{accepted_at:'2026-12-20T04:38:00.000Z',text_version:'submit-ack-2026-12-11-ai-planning'}},
 export_json:{report_sha256:sha,sections:{Notes:[{text:'TEST saves $9,999'}]},evidence:[],
  render_records:{flags:[{kind:'warning',section:'Executive summary',text:'SECTION_TOO_THIN'}],asks_heard:[],money_rows:{printed:3,from_buyer:2},legal_lines:{fired:{money:1},expected:['money']},calls_used:23}}};
let clearedNow=false;
let previewOk=false;let delivery={state:'not_queued'};const retried=[];
const baseRpc=async(fn,args)=>{if(fn==='spry_blueprint_digest_clear'){clearedNow=true;return {cleared:true};}if(fn==='spry_blueprint_owner_allowed')return true;if(fn==='spry_blueprint_get')return cand;if(fn==='spry_blueprint_queue')return [{client_id:client,revision:2,state:cand.state}];
 if(fn==='spry_blueprint_stuck_queue')return [];if(fn==='spry_blueprint_digest_get')return null;if(fn==='spry_blueprint_policy')return {margin_bps:2500};if(fn==='spry_blueprint_cost_list'||fn==='spry_blueprint_rate_list')return [];if(fn==='spry_blueprint_delivery_status')return delivery;if(fn==='spry_blueprint_retry_delivery'){retried.push(args);return {state:'queued'};}if(fn==='spry_blueprint_note_get')return null;return {ok:true};};
// The switch and the latest AI job live in the database: this stub answers the two owner functions the cockpit calls.
let policy={auto_send:false,version:3,log:[{version:3,auto_send:false,reason:'TEST first setup, off by default',at:'2026-12-20T10:00:00Z'}]};let job=null,overviewDown=false;const switchPosts=[];
const ownerRpc=async(fn,args)=>{
 if(fn==='spry_autorev_overview'){if(overviewDown)throw new Error('Supabase rpc failed (404)');return {...policy,job};}
 if(fn==='spry_autorev_set_policy'){switchPosts.push(args);if(args.p_expected!==policy.version)throw new Error('the switch changed; reload and try again');
  policy={auto_send:args.p_auto_send,version:policy.version+1,log:[{version:policy.version+1,auto_send:args.p_auto_send,reason:args.p_reason,at:'2026-12-20T11:00:00Z'},...policy.log]};return {auto_send:policy.auto_send,version:policy.version};}
 return baseRpc(fn,args);};
let requests;const serviceRpc=async(path)=>{if(path==='/rest/v1/rpc/spry_founder_revision_requests'){if(requests instanceof Error)throw requests;return requests;}
 if(path==='/rest/v1/rpc/spry_founder_queue_customers')return {[client]:{name:'Dana Cole',email:'dana@example.com'}};return null;};
const sentGen=[];
const PAGE=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/client.css"><link rel="stylesheet" href="/assets/founder-plain-words.css"></head><body><main><div id="root"></div></main><script type="module">
import {renderBlueprintReview} from '/assets/blueprint-founder.js';
window.err=null;try{await renderBlueprintReview(document.getElementById('root'),'t',()=>true);}catch(e){window.err=String(e.message);}window.ready=true;</script></body></html>`;
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://x');
 if(u.pathname==='/')return res.end(PAGE);
 if(u.pathname.startsWith('/api/funnel/admin/blueprints')){
  let b='';for await(const c of req)b+=c;res.setHeader('Content-Type','application/json');
  if(u.pathname.endsWith('/client-revision')){sentGen.push(JSON.parse(b));res.statusCode=400;return res.end(JSON.stringify({error:'TEST stub: no model is called here.'}));}
  if(u.pathname.endsWith('/preview')&&previewOk&&u.searchParams.get('format')==='llm-handoff'){res.setHeader('Content-Type','text/plain');return res.end('TEST handoff text');}
  if(u.pathname.endsWith('/preview')){res.statusCode=502;return res.end(JSON.stringify({error:'The PDF could not be drawn (Renderer said: a table in Roadmap is wider than the page).'}));}
  try{const out=await blueprintFounder({path:u.pathname.replace('/api/funnel/',''),method:req.method,body:b?JSON.parse(b):{},query:u.searchParams,ownerRpc,serviceRpc,env:{},user:{id:'u'}});return res.end(JSON.stringify(out));}
  catch(e){res.statusCode=e.status||500;return res.end(JSON.stringify({error:e.message}));}
 }
 const p=normalize(join(root,u.pathname));if(!p.startsWith(root)){res.statusCode=403;return res.end();}
 try{const body=await readFile(p);res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/plain');res.end(body);}catch{res.statusCode=404;res.end();}
});

await new Promise(r=>server.listen(0,r));const url='http://127.0.0.1:'+server.address().port+'/';
let browser;try{browser=await chromium.launch();}catch(e){console.error('NAMED STOP CHROMIUM_MISSING: '+String(e.message).split('\n')[0]);server.close();process.exit(2);}
requests={revision_until:'2026-12-27T15:00:00+00:00',revision_used:false,delivered_at:'2026-12-20T15:00:00+00:00',customer:{name:'Dana Cole',email:'dana@example.com',business:'TEST Workspace',prepared_for:'Dana Cole Consulting'},requests:[]};
const mk=(state,extra={})=>({id:'j1',state,window_label:'inside',draft_revision:3,draft_state:'ready_for_founder_review',failure:null,request_count:2,qa:null,changes:[{section:'Three quick wins'}],...extra});
const open=async(page)=>{await page.goto(url);await page.waitForFunction(()=>window.ready===true);assert.equal(await page.evaluate(()=>window.err),null);await page.waitForSelector('.cockpit-client-revision',{state:'attached',timeout:8000});await page.evaluate(()=>{for(let d=document.querySelector('.cockpit-client-revision').closest('details');d;d=d.parentElement?.closest('details'))d.open=true;});};
const top=p=>p.evaluate(()=>{const c=document.querySelector('[data-autorev]');return c?{state:c.dataset.autorev,text:c.innerText,bg:getComputedStyle(c).backgroundColor,fg:getComputedStyle(c).color}:null;});
const noOverflow=async(p,w)=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth)<=w,'no sideways scroll at '+w);
const cases=[
 ['drafting',mk('drafting',{draft_revision:null,draft_state:null}),/The AI is drafting this revision/,/Nothing has gone to the customer/],
 ['ready',mk('ready'),/AI draft ready to approve/,/Nothing goes to the customer until you approve it/],
 ['held',mk('held',{qa:{findings:[{issue:'TEST names a tool the client does not use'}]}}),/AI draft held for you/,/TEST names a tool the client does not use/],
 ['failed',mk('failed',{failure:'TEST The instruction model did not answer.'}),/The AI could not finish this draft/,/Why: TEST The instruction model did not answer\./],
 ['sent',mk('sent',{draft_state:'published'}),/Sent automatically/,/the customer already has the new version/],
];
try{
 for(const [width,scheme] of [[320,'light'],[390,'dark'],[320,'dark'],[390,'light']]){
  const page=await browser.newPage({viewport:{width,height:900},colorScheme:scheme});const errs=[];page.on('pageerror',e=>errs.push(e.message));
  // 1. Every state of the latest job says where it stands, in plain words, readable (text colour differs from its background), no sideways scroll.
  policy={auto_send:false,version:3,log:policy.log.slice(-1)};
  for(const [state,j,title,body] of cases){
   job=j;await open(page);const t=await top(page);
   assert.ok(t,state+': a top card is shown');assert.equal(t.state,state);assert.match(t.text,title,state+' title');assert.match(t.text,body,state+' body');
   assert.notEqual(t.fg,t.bg,state+': text colour differs from the card colour');
   if(state==='failed'){assert.ok(await page.$('[data-autorev=failed] button'),'a failed card offers the Client Revision Assistant');}
   if(state==='ready')assert.match(t.text,/2 requests covered/);
   await noOverflow(page,width);
  }
  // 2. No job yet: no card at all. A "ready" job whose draft is already delivered is not shown as waiting. Overview failing: the page still opens, the switch says not set up.
  job=null;await open(page);assert.equal(await top(page),null,'no job, no card');
  job=mk('ready',{draft_state:'published'});await open(page);assert.equal(await top(page),null,'a ready job whose draft is already out is not shown as waiting');
  job=mk('ready',{window_label:'after'});await open(page);assert.match((await top(page)).text,/the free revision is used or its 7 days are over — your call/,'outside the window is said plainly');
  overviewDown=true;job=null;await open(page);
  let sw=await page.evaluate(()=>{const d=document.querySelector('[data-autorev-switch]');return {state:d.dataset.autorevSwitch,text:d.innerText,toggle:!!d.querySelector('[data-autorev-toggle]')};});
  assert.equal(sw.state,'off');assert.match(sw.text,/not set up yet/);assert.equal(sw.toggle,false,'no toggle when the database update is missing');
  overviewDown=false;
  // 3. The switch: OFF by default, Save locked until the box is changed AND a reason of 8+ characters is written, the post carries the version she saw, and the UI shows ON.
  switchPosts.length=0;await open(page);
  await page.evaluate(()=>{for(let d=document.querySelector('[data-autorev-switch]');d;d=d.parentElement?.closest('details'))d.open=true;});
  const sws=()=>page.evaluate(()=>{const d=document.querySelector('[data-autorev-switch]');const b=[...d.querySelectorAll('button')].find(x=>/Save switch/.test(x.textContent));return {state:d.dataset.autorevSwitch,text:d.innerText,checked:d.querySelector('[data-autorev-toggle]').checked,saveDisabled:b.disabled};});
  let s=await sws();assert.equal(s.state,'off');assert.equal(s.checked,false,'the switch starts OFF');assert.equal(s.saveDisabled,true);
  assert.match(s.text,/Automatic send is OFF/);assert.match(s.text,/Off: every AI draft waits for your approval/);assert.match(s.text,/red list[^.]*always waits for you, switch or not/);
  await page.check('[data-autorev-toggle]');assert.equal((await sws()).saveDisabled,true,'changed box but no reason: still locked');
  await page.fill('.cockpit-autorev-switch input[type=text]','too sho');assert.equal((await sws()).saveDisabled,true,'7 characters: still locked');
  await page.fill('.cockpit-autorev-switch input[type=text]','TEST ready to go automatic');assert.equal((await sws()).saveDisabled,false,'changed box and a real reason: Save is on');
  await page.uncheck('[data-autorev-toggle]');assert.equal((await sws()).saveDisabled,true,'back to the saved value: nothing to save');
  await page.check('[data-autorev-toggle]');
  await noOverflow(page,width);
  await page.click('.cockpit-autorev-switch button.btn-primary');
  await page.waitForFunction(()=>document.querySelector('[data-autorev-switch]')?.dataset.autorevSwitch==='on',null,{timeout:8000});
  assert.deepEqual(switchPosts,[{p_auto_send:true,p_expected:3,p_reason:'TEST ready to go automatic'}],'one post: the typed boolean, the version she saw, her reason');
  // 4. Turn it back OFF with the version now 4; it is logged with the reason.
  await page.evaluate(()=>{for(let d=document.querySelector('[data-autorev-switch]');d;d=d.parentElement?.closest('details'))d.open=true;});
  await page.uncheck('[data-autorev-toggle]');await page.fill('.cockpit-autorev-switch input[type=text]','TEST turning it back off');
  await page.click('.cockpit-autorev-switch button.btn-primary');
  await page.waitForFunction(()=>document.querySelector('[data-autorev-switch]')?.dataset.autorevSwitch==='off',null,{timeout:8000});
  assert.equal(switchPosts.length,2);assert.equal(switchPosts[1].p_expected,4);assert.equal(switchPosts[1].p_auto_send,false);
  assert.deepEqual(errs,[]);await page.close();
  policy={auto_send:false,version:3,log:[]};
 }
 console.log('AUTO_REVISION_BROWSER_PASS the top card for every AI job state and the Option B switch (off by default, a reason to change it) at 320 and 390 px, light and dark');
}finally{await browser.close();server.close();}
