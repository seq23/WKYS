#!/usr/bin/env node
// Founder walk 59 (20 Dec 2026): the "Resume this draft" control for a held draft, in real Chromium at 320 and 390 px.
// The real module (assets/funnel-founder.js) draws it; the send is stubbed (no server, no AI). It must say the draft is on hold,
// not failed; show "Resuming…" while it runs and the result after; on a refusal show the reason and let the founder try again;
// and only a held assessment draft counts as held. Needs Chromium (npx playwright install chromium).
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,normalize} from 'node:path';
import {chromium} from 'playwright';
const root=new URL('..',import.meta.url).pathname;
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://x');
 if(u.pathname==='/')return res.end('<!doctype html><meta charset="utf-8"><div id="root"></div>');
 const p=normalize(join(root,u.pathname));if(!p.startsWith(root)){res.statusCode=403;return res.end();}
 try{const body=await readFile(p);res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':'text/plain');res.end(body);}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,r));const url='http://127.0.0.1:'+server.address().port+'/';
let browser;try{browser=await chromium.launch();}catch(e){console.error('NAMED STOP CHROMIUM_MISSING: '+String(e.message).split('\n')[0]);server.close();process.exit(2);}
try{
 for(const [width,scheme] of [[320,'light'],[390,'dark']]){
  const page=await browser.newPage({viewport:{width,height:800},colorScheme:scheme});const errs=[];page.on('pageerror',e=>errs.push(e.message));
  await page.goto(url);
  await page.evaluate(async()=>{
   const m=await import('/assets/funnel-founder.js');
   window.held=[m.isHeldDraft({kind:'assessment_draft',state:'queued',available_at:'infinity',error_code:'AI_CALLS_CAP'}),
    m.isHeldDraft({kind:'assessment_draft',state:'queued',available_at:'infinity',error_code:'WRITER_CEILING'}),
    m.isHeldDraft({kind:'assessment_draft',state:'failed',available_at:'infinity',error_code:'AI_CALLS_CAP'}),
    m.isHeldDraft({kind:'assessment_draft',state:'queued',available_at:'2026-12-20T00:00:00Z',error_code:'AI_CALLS_CAP'}),
    m.isHeldDraft({kind:'email',state:'queued',available_at:'infinity',error_code:'AI_CALLS_CAP'})];
   let release;window.calls=0;window.fail=false;
   const send=()=>{window.calls++;return new Promise((ok,no)=>{release=()=>window.fail?no(new Error('This draft is not on hold, so there is nothing to resume.')):ok({ok:true});});};
   window.release=()=>release();
   document.getElementById('root').append(m.heldDraftControl('The writer paused with no new progress and stopped itself.',send));
  });
  assert.deepEqual(await page.evaluate(()=>window.held),[true,true,false,false,false],'only a queued, held assessment draft is held');
  const text=await page.textContent('#root');
  assert.match(text,/on hold, not failed/);assert.match(text,/the client has not been told/);assert.match(text,/The writer paused/);
  const btn=page.locator('button',{hasText:'Resume this draft'});
  // A refusal: the reason shows and the button comes back.
  await page.evaluate(()=>{window.fail=true;});await btn.click();
  assert.equal(await btn.isDisabled(),true,'disabled while it runs');assert.match(await page.textContent('[role=status]'),/Resuming…/);
  await page.evaluate(()=>window.release());
  await page.waitForFunction(()=>/Not resumed: This draft is not on hold/.test(document.querySelector('[role=status]').textContent));
  assert.equal(await btn.isDisabled(),false,'the founder can try again after a refusal');
  // Success: one more call, the result line, the button stays off.
  await page.evaluate(()=>{window.fail=false;});await btn.click();await page.evaluate(()=>window.release());
  await page.waitForFunction(()=>/Resumed\. It starts on the next run/.test(document.querySelector('[role=status]').textContent));
  assert.equal(await btn.isDisabled(),true);assert.equal(await page.evaluate(()=>window.calls),2);
  const over=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);assert.ok(over<=1,'no sideways scroll at '+width);
  assert.deepEqual(errs,[]);
  await page.close();
 }
 console.log('FOUNDER_RESUME_BROWSER_PASS held-draft Resume control: on hold not failed, Resuming… then result, refusal reason with retry, 320 and 390 px');
}finally{await browser.close();server.close();}
