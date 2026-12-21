#!/usr/bin/env node
// The founder's Client Revision card (client revision box, 20 Dec 2026): it lists the client's own requests with inside/outside the free-revision window,
// pre-fills the notes from the latest, REQUIRES the founder's own instructions before Generate is on, and warns (never blocks) outside the window.
// No model is called: the generate route is answered by a stub that records what was sent. (Template: [Item 33] delivery strip.) The founder approval screen in real Chromium (20 Dec 2026, batch A of the founder-walk list): the real cockpit module draws
// the real server's detail and digest (recorded candidate, no AI), at 320 and 390 px. It must say each flag in plain words
// (no SECTION_TOO_THIN), fold the tools approval does not need under "More tools", say why Approve is locked beside the button,
// and show the renderer's own reason when the preview fails. Needs Chromium (npx playwright install chromium).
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
const ownerRpc=async(fn,args)=>{if(fn==='spry_blueprint_digest_clear'){clearedNow=true;return {cleared:true};}if(fn==='spry_blueprint_owner_allowed')return true;if(fn==='spry_blueprint_get')return cand;if(fn==='spry_blueprint_queue')return [{client_id:client,revision:2,state:cand.state}];
 if(fn==='spry_blueprint_stuck_queue')return [];if(fn==='spry_blueprint_digest_get')return null;if(fn==='spry_blueprint_policy')return {margin_bps:2500};if(fn==='spry_blueprint_cost_list'||fn==='spry_blueprint_rate_list')return [];if(fn==='spry_blueprint_delivery_status')return delivery;if(fn==='spry_blueprint_retry_delivery'){retried.push(args);return {state:'queued'};}if(fn==='spry_blueprint_note_get')return null;return {ok:true};};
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
const inside={revision_until:'2026-12-27T15:00:00+00:00',revision_used:false,delivered_at:'2026-12-20T15:00:00+00:00',customer:{name:'Dana Cole',email:'dana@example.com',business:'TEST Workspace',prepared_for:'Dana Cole Consulting'},requests:[{id:'r1',created_at:'2026-12-22T15:00:00+00:00',message:'Part of the Blueprint: Roadmap\nWhat is wrong: TEST the second step names a tool we do not use. LONGTOKENXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX\nWhat it should say or do instead: (not given)',status:'open',inside_window:true}]};
const late={...inside,requests:[{...inside.requests[0],created_at:'2026-12-29T15:00:00+00:00',inside_window:false}]};
const open=async(page)=>{await page.goto(url);await page.waitForFunction(()=>window.ready===true);assert.equal(await page.evaluate(()=>window.err),null);await page.waitForSelector('.cockpit-client-revision',{state:'attached',timeout:8000});await page.evaluate(()=>{for(let d=document.querySelector('.cockpit-client-revision').closest('details');d;d=d.parentElement?.closest('details'))d.open=true;});};
const card=p=>p.evaluate(()=>{const c=document.querySelector('.cockpit-client-revision');const g=[...c.querySelectorAll('button')].find(b=>/Generate Client Revision/.test(b.textContent));const ta=[...c.querySelectorAll('textarea')];return {text:c.innerText,genDisabled:g.disabled,notes:ta[0].value,instr:ta[1]?.value,warnShown:[...c.querySelectorAll('.alert-warn')].some(n=>!n.hidden&&/free-revision window/.test(n.textContent))};});
try{
 for(const [width,scheme] of [[320,'light'],[390,'dark']]){
  const page=await browser.newPage({viewport:{width,height:900},colorScheme:scheme});const errs=[];page.on('pageerror',e=>errs.push(e.message));
  // 1. A request inside the window: dated, "inside ... until", notes pre-filled, Generate OFF until instructions have text.
  requests=inside;sentGen.length=0;await open(page);let c=await card(page);
  assert.equal(await page.$('[data-open-request]'),null,'no top card when nothing was sent since the latest delivery');
  // Her ask: the client list on the left names the customer too.
  assert.match(await page.textContent('.cockpit-qcard-who'),/^Dana Cole · dana@example\.com$/);
  // Her ask: who the customer is shows in the header, the email as a mail link.
  {const who=await page.$eval('[data-customer]',e=>({t:e.textContent,href:e.querySelector('a')?.getAttribute('href')}));
   assert.match(who.t,/^Dana Cole · dana@example\.com · Prepared for: Dana Cole Consulting$/,who.t);assert.equal(who.href,'mailto:dana@example.com');}
  assert.match(c.text,/The client's own requests/);assert.match(c.text,/December 22, 2026 · inside the free-revision window until December 27, 2026/);
  assert.match(c.notes,/the second step names a tool we do not use/,'notes pre-filled from the latest request');assert.equal(c.instr,'');
  assert.equal(c.genDisabled,true,'Generate is off with no instructions at '+width);assert.equal(c.warnShown,false,'no outside-window warning inside the window');
  // typing short text keeps it off; 10+ characters turns it on; clearing turns it off again
  const instr=page.locator('.cockpit-client-revision textarea').nth(1);
  await instr.fill('too short');assert.equal((await card(page)).genDisabled,true,'9 characters is not enough');
  await instr.fill('Fix step 2 only. Do not change any price line or the tone.');assert.equal((await card(page)).genDisabled,false,'Generate is on once the instructions have text');
  await instr.fill('          ');assert.equal((await card(page)).genDisabled,true,'blank spaces do not count');
  await instr.fill('Fix step 2 only. Do not change any price line or the tone.');
  await page.click('.cockpit-client-revision button:text("Generate Client Revision")');await page.waitForTimeout(500);
  assert.equal(sentGen.length,1,'one request reached the server');assert.equal(sentGen[0].founder_instructions,'Fix step 2 only. Do not change any price line or the tone.');assert.match(sentGen[0].client_notes,/second step names a tool/);
  // 2. A request after the window: said plainly, warned, never blocked (Generate is on once there are instructions).
  requests=late;sentGen.length=0;await open(page);c=await card(page);
  assert.match(c.text,/December 29, 2026 · outside the free-revision window \(it ended December 27, 2026\)/);assert.equal(c.warnShown,true,'outside the window the founder is warned');
  await page.locator('.cockpit-client-revision textarea').nth(1).fill('Fix step 2 only, keep everything else.');assert.equal((await card(page)).genDisabled,false,'outside the window is a warning, never a block');
  // 3. A failed read says so; it never claims "no requests"; the founder can still paste and instruct.
  requests=new Error('db down');await open(page);c=await card(page);
  assert.match(await page.textContent('[data-customer]'),/could not be read/,'a failed read says so');
  assert.match(c.text,/Could not read this client’s requests just now/);assert.ok(!/No request from the client’s own box yet/.test(c.text),'a failed read is not "none"');
  // 5. Her ask: several requests since the latest delivery are pre-filled together, oldest first and numbered; one sent
  //    before that delivery (already fixed) is listed but not pre-filled.
  requests={...inside,requests:[
   {id:'r3',created_at:'2026-12-23T15:00:00+00:00',message:'Problem 1 of 2\nPart of the Blueprint: Roadmap\nWhat is wrong: TEST third ask',status:'open',inside_window:true,since_delivery:true},
   {id:'r2',created_at:'2026-12-22T15:00:00+00:00',message:'Part of the Blueprint: Overview\nWhat is wrong: TEST second ask',status:'open',inside_window:true,since_delivery:true},
   {id:'r0',created_at:'2026-12-19T15:00:00+00:00',message:'Part of the Blueprint: Overview\nWhat is wrong: TEST already fixed',status:'open',inside_window:true,since_delivery:false}]};
  await open(page);c=await card(page);
  assert.match(c.notes,/^Request 1 of 2 \(December 22, 2026\)\nPart of the Blueprint: Overview\nWhat is wrong: TEST second ask\n\nRequest 2 of 2 \(December 23, 2026\)\nProblem 1 of 2/,'every open request, oldest first, numbered: '+c.notes);
  assert.ok(!/already fixed/.test(c.notes),'a request from before the latest delivery is not pre-filled');
  // Item 60: open requests show at the top, above the digest, with a button into the assistant.
  assert.equal(await page.getAttribute('[data-open-request]','data-open-request'),'2');assert.match(await page.textContent('[data-open-request] h4'),/sent 2 change requests/);
  assert.ok(await page.evaluate(()=>{const a=document.querySelector('[data-open-request]'),d=document.querySelector('.cockpit-digest,[data-digest]');return !d||(a.compareDocumentPosition(d)&Node.DOCUMENT_POSITION_FOLLOWING)>0;}),'above the digest');
  await page.click('[data-open-request] button');assert.equal(await page.evaluate(()=>document.querySelector('.cockpit-more-tools').open),true,'the button opens the assistant');assert.match(c.text,/TEST already fixed/,'but it is still listed');assert.match(c.text,/December 19, 2026 · [^\n]*handled: a newer Blueprint was delivered after it/,'marked handled');assert.match(c.text,/December 23, 2026 · [^\n]* · open/,'open ones say open');
  // 4. None yet.
  requests={...inside,requests:[]};await open(page);c=await card(page);assert.match(c.text,/No request from the client’s own box yet/);assert.equal(c.notes,'');
  const over=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);assert.ok(over<=1,'no sideways scroll at '+width+' ('+over+' px over)');
  assert.deepEqual(errs,[]);
  await page.close();
 }
 console.log('FOUNDER_CLIENT_REQUESTS_BROWSER_PASS the client’s own requests with their window, notes pre-filled, instructions required before Generate, at 320 and 390 px (light and dark)');
}finally{await browser.close();server.close();}
