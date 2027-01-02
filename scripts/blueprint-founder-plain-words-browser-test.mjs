#!/usr/bin/env node
// The founder approval screen in real Chromium (20 Dec 2026, batch A of the founder-walk list): the real cockpit module draws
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
const cand={client_id:client,revision:2,assessment_revision:23,state:'ready_for_founder_review',intake:{intake_version:2,v2:JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-solo-v2.json',import.meta.url),'utf8')).v2,finance_total_hours_week:'95',finance_eligible_hours_week:'39.5',finance_hourly_value_usd:'21',ack_record:{accepted_at:'2026-12-20T04:38:00.000Z',text_version:'submit-ack-2026-12-11-ai-planning'}},
 export_json:{report_sha256:sha,sections:{Notes:[{text:'TEST saves $9,999'}]},evidence:[],
  render_records:{flags:[{kind:'warning',section:'Executive summary',text:'SECTION_TOO_THIN'}],asks_heard:[],money_rows:{printed:3,from_buyer:2},legal_lines:{fired:{money:1},expected:['money','R5']},calls_used:23}}};
let clearedNow=false;
const ownerRpc=async(fn)=>{if(fn==='spry_blueprint_digest_clear'){clearedNow=true;return {cleared:true};}if(fn==='spry_blueprint_owner_allowed')return true;if(fn==='spry_blueprint_get')return cand;if(fn==='spry_blueprint_queue')return [{client_id:client,revision:2,state:cand.state}];
 if(fn==='spry_blueprint_stuck_queue')return [];if(fn==='spry_blueprint_digest_get')return null;if(fn==='spry_blueprint_policy')return {margin_bps:2500};if(fn==='spry_blueprint_cost_list'||fn==='spry_blueprint_rate_list')return [];if(fn==='spry_blueprint_delivery_status')return {state:'not_published_or_correction_pending'};if(fn==='spry_blueprint_note_get')return null;return {ok:true};};
// The two review receipts of this candidate, each with the notes its pass kept.
const R1='00000000-0000-4000-8000-000000000001',R2='00000000-0000-4000-8000-000000000002';
Object.assign(cand,{review_id:R1,proposal_review_id:R2});
let receiptsDown=false;
const serviceRpc=async(path,method,body)=>{
 if(String(path).includes('spry_assessment_reviews')){if(receiptsDown)throw Error('TEST database down');
  return [{id:R1,verdict:{flagged:[{section:'Architecture',issue:'TEST two pages word a week differently.'}]}},{id:R2,verdict:{flagged:[{section:'Global',issue:'Finished files the check did not read: Plan tracker. Open them before relying on them.'}]}}];}
 return {digest_sha256:dsha,flag_count:body.p_content.blocking.length,cleared:clearedNow};
};
const PAGE=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/client.css"><link rel="stylesheet" href="/assets/founder-plain-words.css"></head><body><main><div id="root"></div></main><script type="module">
import {renderBlueprintReview} from '/assets/blueprint-founder.js';
window.err=null;try{await renderBlueprintReview(document.getElementById('root'),'t',()=>true);}catch(e){window.err=String(e.message);}window.ready=true;</script></body></html>`;
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://x');
 if(u.pathname==='/')return res.end(PAGE);
 if(u.pathname.startsWith('/api/funnel/admin/blueprints')){
  let b='';for await(const c of req)b+=c;res.setHeader('Content-Type','application/json');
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
  clearedNow=false;await page.goto(url);await page.waitForFunction(()=>window.ready===true);
  assert.equal(await page.evaluate(()=>window.err),null,'cockpit threw at '+width);
  await page.waitForSelector('.cockpit-digest-flag',{timeout:8000});
  const shown=await page.evaluate(()=>document.getElementById('root').innerText);
  assert.ok(!/SECTION_TOO_THIN|c\d+, c\d+|\{"state"/.test(shown),'no raw code or JSON on the card at '+width+': '+shown.slice(0,300));
  assert.match(shown,/95 h\/week/);assert.ok(!/at 0 until measured|\b0 h\/week across/.test(shown),'hours are the buyer\u2019s typed total, never 0');assert.match(shown,/\$830\/week/);assert.match(shown,/Ticked 19 Dec, 10:38 PM CT \(terms of 11 Dec\)/,'the confirmation reads as a date and the terms date, not an ISO stamp');
  assert.match(shown,/Where: Executive summary/);assert.match(shown,/What to do:/);
  const notes=await page.innerText('.cockpit-qa-notes');
  assert.match(notes,/Notes from the quality check \(2\)/);assert.match(notes,/do not block approval/);
  assert.match(notes,/TEST two pages word a week differently\./);assert.match(notes,/did not read: Plan tracker\./);
  const more=await page.evaluate(()=>{const d=document.querySelector('details.cockpit-more-tools');return d?{open:d.open,inner:d.innerText.length}:null;});
  assert.ok(more&&more.open===false,'More tools exists and starts folded at '+width);
  const outside=await page.evaluate(()=>[...document.querySelectorAll('.cockpit-card h3,.cockpit-card h4,.cockpit-card summary')].filter(n=>!n.closest('details.cockpit-more-tools')).map(n=>n.textContent));
  assert.ok(outside.some(t=>/Review digest/.test(t))&&outside.some(t=>/Delivery & Push Controls/.test(t)),'digest and push bar stay in view');
  assert.ok(!outside.some(t=>/Selective AI regeneration|Private owner economics|Raw delivery/.test(t)),'rewrite, economics and raw records are folded under More tools');
  const ready=await page.textContent('.cockpit-push-ready');assert.match(ready,/Approve is locked: \d+ flags? to clear/,'the reason Approve is locked sits next to the buttons');
  await page.waitForFunction(()=>/Renderer said/.test(document.getElementById('root').innerText),null,{timeout:8000});
  // Founder walk 2/58: each flag has a "Fix this" button; on a named section it opens the AI rewrite for that section with the flag as the ask.
  const fixes=await page.$$('.cockpit-flag-fixbtn');const held=await page.$$eval('.cockpit-digest-flag',n=>n.length),noted=await page.$$eval('div.cockpit-digest-flags>.cockpit-flag-body',n=>n.length);
  assert.deepEqual([held,noted],[1,2],'one flag holds, two are noted at '+width);assert.match(shown,/Noted, nothing to clear \(2\)/);
  assert.equal(fixes.length,held+noted,'one fix button per flag and per note at '+width);
  const ticked=await page.$eval('.cockpit-digest-flag input',i=>i.checked);await fixes[0].click();
  assert.equal(await page.$eval('.cockpit-digest-flag input',i=>i.checked),ticked,'the fix button never ticks the flag');
  const st=await page.evaluate(()=>{const m=document.querySelector('details.cockpit-more-tools'),sel=[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='ALL')),ta=[...document.querySelectorAll('textarea')].find(t=>/^Resolve flag:/.test(t.value));return {more:m?.open,sel:sel?.value,ta:!!ta};});
  assert.ok(st.more,'More tools opens at '+width);
  // This fixture's publication has no Executive summary rows to rewrite, so the button opens the hand editor instead.
  assert.ok(!st.ta,'no rewrite ask for a section the AI cannot rewrite here');assert.equal(await page.$eval('details.cockpit-section-editor',d=>d.open),true,'the hand editor opens at '+width);
  await page.evaluate(()=>{document.querySelector('details.cockpit-more-tools').open=false;});
  // Clearing: while it runs the button says so, and afterwards the push bar says Approve is open (the panel reloads).
  for(const cb of await page.$$('.cockpit-card input[type=checkbox]:not([data-autorev-toggle])'))await cb.check();
  await page.fill('.cockpit-card textarea','Checked both flags against the Blueprint text.');
  await page.click('text=Clear the ticked flags');
  await page.waitForFunction(()=>/flags? cleared\. You can approve and send now\./.test(document.querySelector('.cockpit-push-ready')?.textContent||''),null,{timeout:8000});
  assert.match(await page.innerText('.cockpit-qa-notes'),/Plan tracker/,'the notes stay when the panel reloads, and Approve is open with them there');
  await page.reload();await page.waitForSelector('.cockpit-qa-notes',{timeout:8000});assert.match(await page.innerText('.cockpit-qa-notes'),/TEST two pages word a week differently\./,'and after a page reload');
  const over=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);assert.ok(over<=1,'no sideways scroll at '+width+' ('+over+' px over)');
  // A wider font than this machine's (GitHub's, an older phone's) must fit too.
  await page.addStyleTag({content:'input,select,textarea,button{font-family:"Courier New",monospace!important}'});
  const wide=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);assert.ok(wide<=1,'no sideways scroll at '+width+' in a wider font ('+wide+' px over)');
  assert.deepEqual(errs,[]);
  if(process.env.SHOT_DIR){await page.screenshot({path:`${process.env.SHOT_DIR}/founder-${width}-${scheme}.png`,fullPage:false});if(width===390)console.log(shown.slice(0,1800));}
  await page.close();
 }
 // A failed read of the receipts is said on the screen, never shown as "no notes".
 {receiptsDown=true;const page=await browser.newPage({viewport:{width:320,height:900}});await page.goto(url);await page.waitForSelector('.cockpit-qa-notes',{timeout:8000});
  assert.match(await page.innerText('.cockpit-qa-notes'),/could not be read just now/);await page.close();receiptsDown=false;}
 // When she runs the check herself, what it noted is said beside the pass: the re-run button and both apply buttons.
 {const passed={ok:true,flagged:[{section:'Architecture',issue:'TEST note from this run.'}]},told=/1 note for you, which do not block approval: Architecture: TEST note from this run\./;
  const json=body=>({status:200,contentType:'application/json',body:JSON.stringify(body)});
  const open=async()=>{const page=await browser.newPage({viewport:{width:390,height:900}});
   await page.route('**/admin/blueprints/qa',r=>r.fulfill(json(passed)));
   await page.route('**/admin/blueprints/edit',r=>r.fulfill(json({revision:3})));
   await page.route('**/admin/blueprints/client-revision',r=>r.fulfill(json({base_revision:2,proposed_sections:{},diff:[],consistency_warnings:[]})));
   await page.route('**/admin/blueprints/regenerate',r=>r.fulfill(json({proposed_sections:{},diff:[],consistency_warnings:[]})));
   await page.goto(url);await page.waitForFunction(()=>window.ready===true);await page.waitForSelector('.cockpit-qa-notes',{timeout:8000});
   await page.evaluate(()=>{for(const d of document.querySelectorAll('details'))d.open=true;});return page;};
  const says=async(page,pattern,label)=>{await page.waitForFunction(src=>new RegExp(src).test(document.getElementById('root').innerText),pattern.source,{timeout:8000}).catch(()=>{throw new Error(label+' never said its note');});};
  const confirm=async(page,label)=>{await page.click(`button:has-text("${label}")`);await page.click('button:has-text("Yes, Confirm"):visible');};
  cand.state='needs_qa';
  {const page=await open();await confirm(page,'Re-run independent QA');await says(page,new RegExp('Independent QA passed\\. '+told.source),'the re-run button');await page.close();}
  cand.state='ready_for_founder_review';
  {const page=await open();
   await page.evaluate(()=>{for(const t of document.querySelectorAll('textarea')){t.value='TEST please fix the week wording in the plan.';t.dispatchEvent(new Event('input',{bubbles:true}));}});
   await page.click('button:has-text("Generate Client Revision")');await page.waitForSelector('button:has-text("Apply Revision & Re-run QA")',{timeout:8000});
   await confirm(page,'Apply Revision & Re-run QA');await says(page,new RegExp('is Ready to push or schedule\\. '+told.source),'the client revision button');await page.close();}
  {const page=await open();
   await page.evaluate(()=>{for(const t of document.querySelectorAll('textarea')){t.value='TEST please fix the week wording in the plan.';t.dispatchEvent(new Event('input',{bubbles:true}));}});
   await page.click('button:has-text("Propose regeneration")');await page.waitForSelector('button:has-text("Apply & Re-run QA")',{timeout:8000});
   await confirm(page,'Apply & Re-run QA');await says(page,new RegExp('is Ready\\. '+told.source),'the regeneration button');await page.close();}
 }
 console.log('BLUEPRINT_FOUNDER_QA_NOTES_PASS her own check shows its notes beside the pass and after a reload, says when they could not be read, never locks Approve');
 console.log('BLUEPRINT_FOUNDER_PLAIN_WORDS_BROWSER_PASS plain flags, More tools folded, Approve reason beside the button, renderer reason shown, no sideways scroll at 320 and 390 px (light and dark)');
}finally{await browser.close();server.close();}
