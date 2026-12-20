#!/usr/bin/env node
// The buyer's portal after delivery, in real Chromium at 320 and 390 px, light and dark (founder walk items 47, 48, 49, 51, 52, 53,
// 20 Dec 2026). The real client.html, client.js, funnel-client.js, blueprint-view.js and client.css are served; only the /api calls are
// stubbed with a recorded Blueprint built by the real server renderers (no model, no network). Needs Chromium (npx playwright install chromium).
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,normalize} from 'node:path';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';
import {researchAppendix} from '../server/assessment-research.mjs';
const root=new URL('..',import.meta.url).pathname;
let chromium;try{({chromium}=await import('playwright'));}catch{console.error('NAMED STOP DEPS_MISSING: playwright (run npm ci)');process.exit(2);}
const client='11111111-1111-4111-8111-111111111111',token='TESTTOKEN.abc-123';
const ready={...answersFixture,finance_total_hours_week:'100',finance_eligible_hours_week:'40',finance_hourly_value_usd:'50',finance_avoidable_cash_month_usd:'2000',finance_setup_usd:'10000',finance_recurring_usd:'500'};
const evidence=[{id:'E1',product:'Example Sheets add-on',source_url:'https://help.openai.com/en/articles/6950777-chatgpt-plus',checked_at:'2026-12-01T00:00:00Z',evidence_hash:'a'.repeat(64),price_lines:['$12 per user per month'],capability_lines:['Creates Gmail drafts']}];
const doc=structureFixture(ready);doc.sections['Cost assumptions'][0].setup_cost='E1: $40 one-time setup';
const report=attachFinancialModel(renderStructure(doc),ready,{draft:true})+researchAppendix(evidence,doc.sections);
const day=86400000,iso=n=>new Date(Date.now()+n*day).toISOString();
const files=[['blueprint-pdf','The Blueprint (PDF)'],['workbook-pdf','The Workbook (PDF)'],['handoff-zip','Your AI setup kit (.zip)'],['plan-tracker','Plan tracker (.xlsx)'],['leadership-slides','Leadership slides (.pptx)']].map(([format,label])=>({format,label}));
const L={early_delete_tick:'I saved my files.',early_delete_warning:'This cannot be undone.',legal_hold_notice:'On hold.'};
let revisionUsed=false,revisionDays=5,businessName='Acme Bakery',requests=[],filesDays=12,waiting=null,windowsOn=true,deletionLive=true,posts=[],postCode=200;
const assessment=()=>({answers:{},status:'published',revision:1,report,business_name:businessName,delivery_files:files,deletion_lines:L,service_email_opt_out:false,deletion_live:deletionLive,
 windows:windowsOn?{applies:true,delivered_at:iso(-2),revision_until:iso(revisionDays),revision_used:revisionUsed,files_delete_on:iso(filesDays),intake_delete_on:iso(5),intake_deleted_at:null,waiting,downloaded_at:null}:null});
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://x');const json=(o,code=200)=>{res.statusCode=code;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(o));};
 if(u.pathname==='/api/portal/clients')return json({clients:[{id:client,name:'TEST Workspace'}]});
 if(u.pathname==='/api/portal/dashboard')return json({client:{id:client,name:'TEST Workspace',service_tier:'assessment'},systems:[],guides:[],milestones:[],requests});
 if(u.pathname==='/api/funnel/claim')return json({});
 if(u.pathname==='/api/funnel/assessment/revision-request'){let b='';for await(const c of req)b+=c;posts.push(JSON.parse(b));return postCode===200?json({ok:true,revision_until:iso(revisionDays)}):json({error:'Your free-revision window has closed.'},postCode);}
 if(u.pathname==='/api/funnel/assessment')return json(assessment());
 if(u.pathname==='/api/funnel/assessment/agreement')return json({receipt_id:'TEST',order_id:'TEST',version:'1',accepted_at:iso(-3),signer_name:'TEST',signer_email:'test@example.com',sha256:'0',body:'TEST'});
 if(u.pathname.startsWith('/api/fulfillment/'))return json({error:'Fulfillment workspace is not active.'},503);
 if(u.pathname.startsWith('/api/'))return json({error:'not stubbed'},404);
 const p=normalize(join(root,u.pathname==='/'?'client.html':u.pathname));if(!p.startsWith(root)){res.statusCode=403;return res.end();}
 try{const body=await readFile(p);res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.html')?'text/html':'text/plain');res.end(body);}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,r));const base='http://127.0.0.1:'+server.address().port+'/';
let browser;try{browser=await chromium.launch();}catch(e){console.error('NAMED STOP CHROMIUM_MISSING: '+String(e.message).split('\n')[0]);server.close();process.exit(2);}
async function open(width,scheme){
 const ctx=await browser.newContext({viewport:{width,height:800},colorScheme:scheme,permissions:['clipboard-read','clipboard-write']});
 await ctx.addInitScript(([k,v])=>{sessionStorage.setItem(k,v);},['wkys.portal.session',JSON.stringify({t:token,exp:Date.now()+3600000})]);
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e.message)));
 await page.goto(base);await page.waitForSelector('#read-it-here',{timeout:15000});return {ctx,page,errors};
}
const y=(page,sel)=>page.evaluate(s=>{const e=document.querySelector(s);return e?e.getBoundingClientRect().top+scrollY:-1;},sel);
try{
 for(const [width,scheme] of [[320,'light'],[390,'dark']]){
  const tag=` @${width}/${scheme}`;const {ctx,page,errors}=await open(width,scheme);
  // 52: the name the buyer typed, and what state the Blueprint is in.
  assert.equal(await page.textContent('#welcome'),'Welcome, Acme Bakery.','greeting uses the entered name'+tag);
  assert.equal(await page.textContent('#dates'),'Your Blueprint is ready','subtitle'+tag);
  // 47: closed by default; downloads, then the change ask, then the fold; the fold opens and holds the contents list first.
  assert.equal(await page.$eval('#read-it-here',d=>d.open),false,'the Blueprint starts folded'+tag);
  const dl=await page.$$eval('#assessment-panel .bp-delivery-bar button',b=>b.map(x=>x.textContent));
  assert.ok(dl.length>=5&&dl.some(t=>/Blueprint \(PDF\)/.test(t)),'five downloads show: '+dl.join('|')+tag);
  const yDl=await y(page,'#assessment-panel .bp-delivery-bar'),yAsk=await y(page,'#ask-for-change'),yFold=await y(page,'#read-it-here');
  assert.ok(yDl<yAsk&&yAsk<yFold,`downloads(${yDl}) before the change ask(${yAsk}) before the fold(${yFold})`+tag);
  assert.ok(await page.$eval('#read-it-here',d=>d.querySelector('summary').textContent.startsWith('Read it here')),'opener text'+tag);
  assert.equal(await page.locator('#read-it-here .bp-toc').isVisible(),false,'the contents list is hidden while folded'+tag);
  const foldedH=await page.evaluate(()=>document.documentElement.scrollHeight);
  assert.ok(await page.evaluate(()=>!!document.querySelector('#read-it-here .bp-toc')),'the contents list is inside the fold'+tag);
  if(process.env.PORTAL_SHOT)await page.screenshot({path:process.env.PORTAL_SHOT+`/portal-${width}-${scheme}.png`,fullPage:true});
  // 48: the change block names the date and has a button.
  const ask=await page.textContent('#ask-for-change');assert.match(ask,/Something wrong in your Blueprint\?/,'box heading'+tag);assert.match(ask,/free fix is included until /,tag);
  // C: the 14 days are the first thing on the delivered page, above "Your downloads", in words and as its own block.
  const bn=await page.textContent('[data-banner]');assert.match(bn,/^Download by .{6,20} — 12 days left\.After that your files are deleted for good\.$/,'banner text'+tag+' '+bn);
  assert.ok(await y(page,'[data-banner]')<await y(page,'#assessment-panel .bp-delivery-bar'),'banner above the downloads'+tag);assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#assessment-panel h3')].find(h=>h.textContent==='Your downloads').getBoundingClientRect().top>document.querySelector('[data-banner]').getBoundingClientRect().bottom-1),'banner above the Your downloads heading'+tag);
  assert.equal(await page.$eval('[data-banner]',e=>e.dataset.banner),'normal',tag);
  // 53: a copy-prompt button works inside the fold once it is opened; the copied text is the prompt itself.
  await page.click('#read-it-here > summary');assert.equal(await page.$eval('#read-it-here',d=>d.open),true,'the fold opens'+tag);
  const unfoldedH=await page.evaluate(()=>document.documentElement.scrollHeight);assert.ok(unfoldedH>foldedH+1500,`folded page is much shorter (${foldedH} vs ${unfoldedH})`+tag);
  const copy=page.locator('#read-it-here .bp-copy-btn').first();assert.ok(await copy.count()>0,'a copy-prompt button exists in the fold'+tag);
  await copy.scrollIntoViewIfNeeded();await copy.click();
  await page.waitForFunction(()=>/Copied!/.test(document.querySelector('#read-it-here .bp-copy-btn').textContent),null,{timeout:1500});
  const clip=await page.evaluate(()=>navigator.clipboard.readText());const promptText=await page.$eval('#read-it-here .bp-prompt-text',e=>e.textContent);
  assert.equal(clip,promptText,'the clipboard holds the prompt'+tag);
  // 51: no raw address shows as link text; the label is the site and page.
  const links=await page.$$eval('#read-it-here .bp-source-link',a=>a.map(x=>({t:x.textContent,h:x.getAttribute('href')})));
  assert.ok(links.length>0,'the appendix links render'+tag);
  for(const l of links){assert.ok(!/https?:\/\//.test(l.t)&&!/^[\w.-]+\.[a-z]{2,}\/\S/.test(l.t),'no raw URL as link text: '+l.t+tag);assert.match(l.h,/^https:\/\//);}
  assert.ok(links.some(l=>l.t==='help.openai.com: Chatgpt plus'),'site and page name: '+JSON.stringify(links.map(l=>l.t))+tag);
  await page.click('#read-it-here > summary');
  // A: the box. Part defaults to a real heading of this Blueprint; too-short text is refused here, nothing is sent.
  const parts=await page.$$eval('#bp-wrong-part option',o=>o.map(x=>x.value));assert.ok(parts.length>=2&&parts.at(-1)==='Somewhere else'&&parts.includes('Executive summary'),'part list: '+parts+tag);
  assert.ok(await page.$eval('#ask-for-change button[type=submit]',b=>b.getBoundingClientRect().height>=44),'finger-sized send button'+tag);
  posts.length=0;await page.fill('#bp-wrong-what','too short');await page.click('#ask-for-change button[type=submit]');
  assert.match(await page.textContent('.bp-wrong-note'),/at least 10 characters/,tag);assert.equal(posts.length,0,'a too-short report is never sent'+tag);
  await page.selectOption('#bp-wrong-part','Executive summary');await page.fill('#bp-wrong-what','The second line names a tool we do not use at all.');await page.fill('#bp-wrong-instead','Name the spreadsheet we already have.');
  await page.click('#ask-for-change button[type=submit]');await page.waitForFunction(()=>/We have your request/.test(document.querySelector('#ask-for-change h3').textContent),null,{timeout:4000});
  assert.deepEqual(posts,[{client_id:client,items:[{part:'Executive summary',wrong:'The second line names a tool we do not use at all.',instead:'Name the spreadsheet we already have.'}]}],'the box posts the three fields and the workspace id'+tag);
  assert.match(await page.textContent('#ask-for-change'),/Sent\. We have your request/,tag);
  // Her ask: several problems, two about the same part, in one send; and the box stays open to send again (no limit).
  assert.equal(await page.inputValue('#bp-wrong-what'),'','the box empties after a send'+tag);
  posts.length=0;await page.fill('#bp-wrong-what','The first quick win names the wrong tool.');
  await page.click('.bp-wrong-add');await page.fill('#bp-wrong-what-2','short');
  await page.click('#ask-for-change button[type=submit]');assert.match(await page.textContent('.bp-wrong-note'),/problem 2/,tag);assert.equal(posts.length,0,tag);
  await page.fill('#bp-wrong-what-2','The price on that same quick win is wrong.');
  await page.click('.bp-wrong-add');assert.equal(await page.$$eval('.bp-wrong-row',r=>r.length),3,tag);await page.click('.bp-wrong-row:nth-child(3) .bp-wrong-remove');
  assert.equal(await page.textContent('#ask-for-change button[type=submit]'),'Send all 2 to us',tag);
  await page.click('#ask-for-change button[type=submit]');await page.waitForFunction(()=>/2 problems/.test(document.querySelector('.bp-wrong-note').textContent),null,{timeout:4000});
  assert.deepEqual(posts[0].items.map(i=>[i.part,i.wrong]),[['Executive summary','The first quick win names the wrong tool.'],['Executive summary','The price on that same quick win is wrong.']],'both problems, same part, one send'+tag);
  assert.equal(await page.$$eval('.bp-wrong-row',r=>r.length),1,'back to one empty row'+tag);
  // A refused send (server says closed): the reason shows and the button comes back; nothing is claimed as sent.
  {revisionDays=5;postCode=409;const r=await open(width,scheme);await r.page.fill('#bp-wrong-what','The second line names a tool we do not use at all.');await r.page.click('#ask-for-change button[type=submit]');
   await r.page.waitForFunction(()=>/has closed/.test(document.querySelector('.bp-wrong-note').textContent),null,{timeout:4000});
   assert.equal(await r.page.$eval('#ask-for-change button[type=submit]',b=>b.disabled),false,'can try again'+tag);assert.ok(!/We have your request/.test(await r.page.textContent('#ask-for-change')),'a refused send is never shown as sent'+tag);postCode=200;await r.ctx.close();}
  // 49: the reminder switch is last on the page, below the help form.
  const pref=await y(page,'#portal-prefs button'),form=await y(page,'#request-form'),policy=await y(page,'#assessment-panel');
  assert.ok(pref>form&&pref>policy,`reminder switch(${pref}) is below the help form(${form})`+tag);
  assert.ok(await page.$$eval('#portal-prefs button',bs=>bs.some(b=>b.textContent==='Stop optional service reminders')),tag);
  // 55: the agreement receipt sits in the bottom block too, never above the downloads.
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('#assessment-panel button')].some(b=>/agreement/i.test(b.textContent))),false,'agreement button not up in the Blueprint panel'+tag);
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('#portal-prefs button')].some(b=>/agreement/i.test(b.textContent))),true,'agreement button in the bottom block'+tag);
  assert.equal(await page.evaluate(()=>!!document.querySelector('#assessment-panel .text-button')),false,'not up in the Blueprint panel'+tag);
  // No sideways scroll at this width, and the main buttons are finger-sized.
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no sideways scroll'+tag);
  assert.deepEqual(errors,[],'no page errors'+tag);
  await ctx.close();
 }
 // Box and banner states, each at 320/390/1280 and in both colour schemes where it matters. The page never scrolls sideways.
 const noSide=async(page,t)=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no sideways scroll: '+t);
 const states=[
  ['closed',()=>{revisionDays=-1;businessName='';},async(p,t)=>{const x=await p.textContent('#ask-for-change');assert.match(x,/Your free-revision window closed on /,t);assert.ok(await p.$('#bp-wrong-what'),'her ask: they can still tell her after the window: '+t);assert.ok(!/free fix is included/.test(x),'no free fix promised after the window: '+t);assert.equal(await p.textContent('#welcome'),'Welcome, TEST Workspace.','no entered name keeps the workspace name');}],
  ['used',()=>{revisionDays=5;revisionUsed=true;},async(p,t)=>{const x=await p.textContent('#ask-for-change');assert.match(x,/You have used your free revision/,t);assert.ok(await p.$('#bp-wrong-what'),'her ask: they can still tell her after the free revision: '+t);assert.ok(!/free fix is included/.test(x),'no second free fix promised: '+t);}],
  ['unreadable',()=>{revisionUsed=false;deletionLive=false;},async(p,t)=>{const x=await p.textContent('#ask-for-change');assert.match(x,/could not check your free-revision window/,t);assert.ok(!(await p.$('#bp-wrong-what')),'never guessed open: '+t);assert.ok(!/is included until/.test(x),t);assert.equal(await p.$$eval('#ask-for-change button',b=>b.length),1,t);}],
  ['none (no window)',()=>{deletionLive=true;windowsOn=false;},async(p,t)=>{assert.match(await p.textContent('#ask-for-change'),/Need a change or have a question\?/,t);assert.ok(!(await p.$('[data-banner]')),'no banner without dates: '+t);assert.ok(!(await p.$('#bp-wrong-what')),t);}],
  ['last day banner',()=>{windowsOn=true;filesDays=0.5;revisionDays=0.5;},async(p,t)=>{const b=await p.$eval('[data-banner]',e=>({tone:e.dataset.banner,text:e.textContent,cls:e.className}));assert.equal(b.tone,'last',t);assert.match(b.text,/^Last day to download your files/,t);assert.match(b.cls,/is-last/,t);}],
  ['2 days left banner',()=>{filesDays=2;revisionDays=1;},async(p,t)=>{const b=await p.$eval('[data-banner]',e=>({tone:e.dataset.banner,text:e.textContent}));assert.equal(b.tone,'normal',t);assert.match(b.text,/2 days left/,t);}],
  ['on hold: no banner',()=>{filesDays=12;waiting='hold';},async(p,t)=>{assert.ok(!(await p.$('[data-banner]')),'no deletion date promised on hold: '+t);}],
 ];
 for(const [name,set,check] of states){
  revisionDays=5;revisionUsed=false;businessName='Acme Bakery';filesDays=12;waiting=null;windowsOn=true;deletionLive=true;set();
  for(const [w,sc] of [[320,'light'],[390,'dark'],[1280,'light']]){const t=`${name} @${w} ${sc}`;const {ctx,page}=await open(w,sc);await check(page,t);await noSide(page,t);await ctx.close();}
 }
 console.log('CLIENT_PORTAL_BROWSER_PASS greeting, folded Blueprint, change ask, copy prompt, source labels, reminder last, 320 and 390 px light and dark');
}finally{await browser.close();server.close();}
