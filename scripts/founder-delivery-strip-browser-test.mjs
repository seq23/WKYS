#!/usr/bin/env node
// [Item 33] The delivery sentence of a PUBLISHED Blueprint, outside the fold. The founder approval screen in real Chromium (20 Dec 2026, batch A of the founder-walk list): the real cockpit module draws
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
const serviceRpc=async(path,method,body)=>({digest_sha256:dsha,flag_count:body.p_content.blocking.length,cleared:clearedNow});
const PAGE=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/client.css"><link rel="stylesheet" href="/assets/founder-plain-words.css"></head><body><main><div id="root"></div></main><script type="module">
import {renderBlueprintReview} from '/assets/blueprint-founder.js';
window.err=null;try{await renderBlueprintReview(document.getElementById('root'),'t',()=>true);}catch(e){window.err=String(e.message);}window.ready=true;</script></body></html>`;
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://x');
 if(u.pathname==='/')return res.end(PAGE);
 if(u.pathname.startsWith('/api/funnel/admin/blueprints')){
  let b='';for await(const c of req)b+=c;res.setHeader('Content-Type','application/json');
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
try{
 for(const [width,scheme] of [[320,'light'],[390,'dark']]){
  const page=await browser.newPage({viewport:{width,height:900},colorScheme:scheme});const errs=[];page.on('pageerror',e=>errs.push(e.message));
  // 1. Published, but no delivery email was ever queued: sentence outside the fold, resend button beside it.
  delivery={state:'not_queued'};retried.length=0;await page.goto(url);await page.waitForFunction(()=>window.ready===true);
  assert.equal(await page.evaluate(()=>window.err),null,'cockpit threw at '+width);
  await page.waitForSelector('.cockpit-delivery-strip',{timeout:8000});
  const strip=await page.evaluate(()=>{const s=document.querySelector('.cockpit-delivery-strip');return {out:!s.closest('details.cockpit-more-tools'),text:s.innerText,btn:[...s.querySelectorAll('button')].map(b=>b.textContent)};});
  assert.ok(strip.out,'the delivery sentence is outside More tools at '+width);
  assert.match(strip.text,/no delivery email was ever queued/);assert.ok(strip.btn.includes('Send the delivery email again'),'the resend button sits in the same strip: '+strip.btn);
  const shown=await page.evaluate(()=>document.getElementById('root').innerText);assert.ok(!/not_queued|"state"/.test(shown),'no raw delivery code shown at '+width);
  // [Item 16] A failed preview shows its red reason; once the preview works the red reason is gone (it never stays above a working preview).
  await page.waitForFunction(()=>/Renderer said/.test([...document.querySelectorAll('.cockpit-err:not([hidden])')].map(n=>n.textContent).join(' ')),null,{timeout:8000});
  previewOk=true;await page.click('button.cockpit-tab:text("handoff.txt")');await page.waitForSelector('.cockpit-handoff-pre',{timeout:8000});
  const stale=await page.evaluate(()=>[...document.querySelectorAll('.cockpit-err:not([hidden])')].map(n=>n.textContent).join(' | '));
  assert.ok(!/Renderer said/.test(stale),'the old preview alert is cleared once the preview works at '+width+': '+stale);
  previewOk=false;
  // Pressing it with no reason gives the server's refusal beside the button, not in a far-off box; with a reason it queues exactly one retry.
  await page.click('.cockpit-delivery-strip button:text("Send the delivery email again")');
  await page.click('.cockpit-delivery-strip button:text("Yes, Confirm")');
  await page.waitForFunction(()=>document.querySelector('.cockpit-delivery-strip .cockpit-err:not([hidden])')?.textContent.length>0,null,{timeout:8000});
  assert.equal(retried.length,0,'no retry without a reason');
  await page.fill('.cockpit-delivery-strip textarea','Never queued, checked outbox.');
  await page.click('.cockpit-delivery-strip button:text("Send the delivery email again")');
  await page.click('.cockpit-delivery-strip button:text("Yes, Confirm")');
  await page.waitForFunction(()=>true);await page.waitForTimeout(600);assert.equal(retried.length,1,'one retry reached the server at '+width);
  assert.equal(retried[0].p_reason,'Never queued, checked outbox.');
  const over=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);assert.ok(over<=1,'no sideways scroll at '+width+' ('+over+' px over)');
  // 2. Already sent: the sentence shows, and there is NO resend button (a second email to a buyer is never offered).
  delivery={state:'done',provider_delivery:'delivered'};await page.goto(url);await page.waitForFunction(()=>window.ready===true);
  await page.waitForSelector('.cockpit-delivery-strip',{timeout:8000});
  const sent=await page.evaluate(()=>{const s=document.querySelector('.cockpit-delivery-strip');return {text:s.innerText,btn:[...s.querySelectorAll('button')].length};});
  assert.match(sent.text,/Delivered: the mail provider confirmed/);assert.equal(sent.btn,0,'no resend button once the email went');
  assert.deepEqual(errs,[]);
  await page.close();
 }
 console.log('FOUNDER_DELIVERY_STRIP_BROWSER_PASS delivery sentence outside the fold with its resend button only when the email never went, at 320 and 390 px (light and dark)');
}finally{await browser.close();server.close();}
