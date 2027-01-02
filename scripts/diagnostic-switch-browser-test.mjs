#!/usr/bin/env node
// The saved-priorities switches (SPRY_DIAGNOSTIC_*) as a person meets them, in real Chromium at 320 and 390 px, light and
// dark: the free tool page saves a code and cancels it, and the buyer's workspace shows import, withdraw and the privacy
// request. The built public/ tool page and the real client.html are served; only /api is stubbed (no model, no network).
// Also: on every free tool the scope and role questions open unanswered, so a business owner is never handed a
// "Personal life" result they did not pick.
// Run `npm run build` first. Set DIAGNOSTIC_SHOTS=<folder> to keep the screenshots.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {extname,join,normalize} from 'node:path';
let chromium;try{({chromium}=await import('playwright'));}catch{console.error('NAMED STOP DEPS_MISSING: playwright (run npm ci)');process.exit(2);}
const root=new URL('..',import.meta.url).pathname,SHOTS=process.env.DIAGNOSTIC_SHOTS||'';
const TYPES={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png'};
const client='11111111-1111-4111-8111-111111111111',token='TESTTOKEN.abc-123';
let flags={},assessment={},posts=[];
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://x');const json=(o,code=200)=>{res.statusCode=code;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(o));};
 let body='';if(req.method==='POST'){for await(const c of req)body+=c;posts.push({path:u.pathname,body:body?JSON.parse(body):{}});}
 if(u.pathname==='/api/funnel/diagnostic-reuse-availability')return json(flags);
 if(u.pathname==='/api/funnel/profile')return json({ok:true,diagnostic_reuse_saved:true});
 if(u.pathname==='/api/funnel/diagnostic-revoke')return json({ok:true});
 if(u.pathname==='/api/portal/clients')return json({clients:[{id:client,name:'TEST Workspace'}]});
 if(u.pathname==='/api/portal/dashboard')return json({client:{id:client,name:'TEST Workspace',service_tier:'assessment'},systems:[],guides:[],milestones:[],requests:[]});
 if(u.pathname==='/api/funnel/claim')return json({});
 if(u.pathname==='/api/funnel/assessment')return json(assessment);
 if(u.pathname==='/api/funnel/assessment/diagnostic-privacy-request')return json({requested_at:'2026-12-27T18:00:00Z',status:'recorded_for_review'});
 if(u.pathname.startsWith('/api/fulfillment/'))return json({error:'Fulfillment workspace is not active.'},503);
 if(u.pathname.startsWith('/api/'))return json({error:'not stubbed'},404);
 let p=u.pathname==='/'?'/client.html':u.pathname;if(!extname(p))p+='.html';
 // The portal is served from the source tree (as the other portal tests do), the free tool page from the built site.
 const base=p==='/client.html'?root:join(root,'public');
 let file=normalize(join(base,p));
 try{let data;try{data=await readFile(file);}catch{file=normalize(join(root,p));data=await readFile(file);}
  if(!file.startsWith(root))throw Error('outside');res.setHeader('Content-Type',TYPES[extname(file)]||'text/plain');res.end(data);}
 catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,r));const at='http://127.0.0.1:'+server.address().port;
let browser;try{browser=await chromium.launch();}catch(e){console.error('NAMED STOP CHROMIUM_MISSING: '+String(e.message).split('\n')[0]);server.close();process.exit(2);}
if(SHOTS)await mkdir(SHOTS,{recursive:true});
const errors=[];
async function open(path,width,scheme,signedIn){
 const ctx=await browser.newContext({viewport:{width,height:800},colorScheme:scheme});
 if(signedIn)await ctx.addInitScript(([k,v])=>{sessionStorage.setItem(k,v);},['wkys.portal.session',JSON.stringify({t:token,exp:Date.now()+3600000})]);
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(path+': '+e.message));
 await page.goto(at+path,{waitUntil:'networkidle'});return {ctx,page};
}
const shot=async(locator,name)=>{if(SHOTS)await locator.screenshot({path:join(SHOTS,name+'.png')});};
const fits=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
async function toolPage(width,scheme){
 const {ctx,page}=await open('/ai-readiness-assessment',width,scheme);
 await page.locator('#diagnostic-form select').first().waitFor();
 for(const s of await page.locator('#diagnostic-form select').all()){const v=await s.evaluate(e=>[...e.options].find(o=>o.value!=='')?.value);await s.selectOption(v);}
 await page.locator('#diagnostic-form input[name=goal]').first().check();
 await page.click('#diagnostic-form button[type=submit]');
 await page.locator('#diagnostic-save').waitFor({state:'visible'});
 return {ctx,page};
}
// Every free tool that asks the two scope questions. Neither may answer itself.
const SCOPED=['ai-time-savings-audit','ai-readiness-assessment','ai-roi-calculator','build-your-ai-team','ai-ecosystem-builder','industry-ai-opportunity-audit'];
async function scopeQuestions(width,scheme){
 for(const slug of SCOPED){
  const tag=` ${slug} @${width}/${scheme}`;
  const {ctx,page}=await open('/'+slug,width,scheme);
  const scope=page.locator('#diagnostic-form select[name=audience_scope]'),role=page.locator('#diagnostic-form select[name=audience_buyer]');
  const results=()=>page.locator('#diagnostic-result h2').count(),submit=()=>page.click('#diagnostic-form button[type=submit]');
  await scope.waitFor();
  // A tool that estimates tasks gets one ticked first, so only these two questions stand between the visitor and a result.
  const task=page.locator('#diagnostic-form input[name=task]').first();
  if(await task.count()){
   await page.locator('#diagnostic-form details summary').first().click();await task.check();
   // The browser's focus ring sits around a field; it must not cut the label above it.
   const gap=await page.locator('#diagnostic-form input[type=number]:visible').first().evaluate(e=>{const r=document.createRange();r.selectNodeContents(e.closest('label').firstChild);return e.getBoundingClientRect().top-r.getBoundingClientRect().bottom;});
   assert.ok(gap>=6,'a field label clears the focus ring, gap '+gap+'px'+tag);
  }
  for(const [name,box] of [['scope',scope],['role',role]]){
   assert.equal(await box.inputValue(),'','the '+name+' question opens unanswered'+tag);
   assert.equal(await box.evaluate(e=>e.selectedOptions[0].textContent),'Choose one','and says so'+tag);
  }
  // Every other question opens unanswered too, is easy to tap, and is answered here so only these two stand in the way.
  for(const other of await page.locator('#diagnostic-form select').all()){
   const name=await other.getAttribute('name');
   assert.equal(await other.inputValue(),'',name+' opens unanswered'+tag);
   assert.ok((await other.boundingBox()).height>=44,name+' is at least 44 px tall'+tag);
   if(!name.startsWith('audience_')) await other.selectOption({index:1});
  }
  // Skipping both, then only one, gives no result, and the visitor is taken to the question they missed.
  await submit();assert.equal(await results(),0,'no result with both skipped'+tag);
  await scope.selectOption('business');await submit();assert.equal(await results(),0,'no result with the role skipped'+tag);
  assert.equal(await page.evaluate(()=>document.activeElement.name),'audience_buyer','the missed question has the focus'+tag);
  await scope.selectOption('');await role.selectOption({label:'Owner / CEO'});await submit();
  assert.equal(await results(),0,'no result with the scope skipped'+tag);
  // Choosing both gives the result for what was chosen, and the choice stays on the form.
  await scope.selectOption('business');await submit();
  await page.getByText('Scope: One business; role: Owner / CEO.').first().waitFor({timeout:5000}).catch(()=>assert.fail('the result does not name the chosen scope and role'+tag));
  assert.equal(await scope.inputValue(),'business','the chosen scope stays'+tag);
  assert.ok(await fits(page),'no sideways scroll'+tag);
  // Leaving and coming back never turns into an answer the visitor did not give.
  await page.goto(at+'/tools',{waitUntil:'networkidle'});await page.goBack({waitUntil:'networkidle'});await scope.waitFor();
  assert.ok(['','business'].includes(await scope.inputValue()),'going back keeps the choice or asks again'+tag);
  if(SHOTS&&slug==='ai-time-savings-audit'){await page.reload({waitUntil:'networkidle'});await scope.waitFor();await shot(page.locator('#diagnostic-form'),`scope-${width}-${scheme}`);}
  scopeWalked++;await ctx.close();
 }
}
let scopeWalked=0;
try{
 for(const [width,scheme] of [[320,'light'],[390,'dark']]) await scopeQuestions(width,scheme);
 assert.equal(scopeWalked,SCOPED.length*2,'every scoped tool was walked at both widths');
 for(const [width,scheme] of [[320,'light'],[390,'dark']]){
  const tag=` @${width}/${scheme}`;
  // Switches off: nothing about saving or cancelling a code is on the page.
  flags={enabled:false,revocation_enabled:false};posts=[];
  {const {ctx,page}=await toolPage(width,scheme);
   assert.equal(await page.locator('input[name=diagnostic_reuse]').isVisible(),false,'no reuse tick while off'+tag);
   assert.equal(await page.locator('#diagnostic-cancel-code').count(),0,'no cancel box while off'+tag);await ctx.close();}
  // Switches on: save, read the code the screen shows, then cancel with exactly that code.
  flags={enabled:true,revocation_enabled:true};posts=[];
  {const {ctx,page}=await toolPage(width,scheme);
   await page.locator('input[name=diagnostic_reuse]').check();
   await page.fill('#diagnostic-save input[name=name]','TEST Buyer');await page.fill('#diagnostic-save input[name=email]','test@example.invalid');
   await page.locator('#diagnostic-save input[name=consent]').check();await page.click('#diagnostic-save button[type=submit]');
   await page.locator('#diagnostic-status code').waitFor();const code=(await page.textContent('#diagnostic-status code')).trim();
   assert.match(code,/^[0-9a-f-]{36}\.[0-9a-f]{64}$/,'the screen shows a full code'+tag);
   await shot(page.locator('#diagnostic-status'),`tool-code-${width}-${scheme}`);
   await page.fill('#diagnostic-cancel-code',code);await page.getByRole('button',{name:'Cancel unused reuse code'}).click();
   await page.getByText('Cancellation request processed').waitFor({timeout:5000}).catch(()=>{assert.fail('the code the screen gave was refused by its own cancel box'+tag);});
   assert.equal(posts.find(p=>p.path==='/api/funnel/diagnostic-revoke')?.body.code,code,'that code was sent'+tag);
   await shot(page.locator('#diagnostic-cancel-code').locator('..'),`tool-cancel-${width}-${scheme}`);
   assert.ok(await fits(page),'no sideways scroll'+tag);await ctx.close();}
  // Workspace, intake open: import and withdraw.
  assessment={answers:{},status:'intake',revision:1,business_name:'',diagnostic_reuse_enabled:true,diagnostic_reuse_active:true,diagnostic_privacy_request_enabled:false};
  {const {ctx,page}=await open('/',width,scheme,true);
   const imported=page.locator('section',{has:page.getByRole('heading',{name:'Optional diagnostic reuse'})}).last();await imported.waitFor({timeout:15000});
   const withdraw=page.locator('section',{has:page.getByRole('heading',{name:'Withdraw diagnostic reuse'})}).last();
   await shot(imported,`workspace-import-${width}-${scheme}`);await shot(withdraw,`workspace-withdraw-${width}-${scheme}`);
   assert.equal(await page.getByRole('heading',{name:'Diagnostic privacy request'}).count(),0,'no privacy request panel when the server does not offer it'+tag);
   assert.ok(await fits(page),'no sideways scroll'+tag);await ctx.close();}
  // Workspace after submission: the privacy request says what recording it really does, then records it.
  assessment={answers:{},status:'review',revision:2,business_name:'',diagnostic_privacy_request_enabled:true};posts=[];
  {const {ctx,page}=await open('/',width,scheme,true);
   const panel=page.locator('section',{has:page.getByRole('heading',{name:'Diagnostic privacy request'})}).last();await panel.waitFor({timeout:15000});
   const words=await panel.textContent();
   // The database stops processing for good once this is recorded (spry_diagnostic_privacy_hold): the screen must say so.
   assert.match(words,/stops AI processing/i,'it says processing stops'+tag);assert.doesNotMatch(words,/does not[^.]*cancel AI processing/i,'it never claims processing carries on'+tag);
   await shot(panel,`workspace-privacy-${width}-${scheme}`);
   await panel.locator('input[type=checkbox]').check();await panel.locator('button').click();
   await page.getByText('Request recorded for review').waitFor({timeout:5000});
   assert.equal(posts.filter(p=>p.path==='/api/funnel/assessment/diagnostic-privacy-request').length,1);
   assert.ok(await fits(page),'no sideways scroll'+tag);await ctx.close();}
 }
 // Safari ignores a height on its own dropdown, so every kind of page draws its own box and arrow.
 for(const path of ['/ai-time-savings-audit','/ai-for-bail-bond-agencies','/ai-for-home-service-companies','/blueprint','/assessment-start','/directory']){
   const ctx=await browser.newContext({viewport:{width:390,height:844}}),page=await ctx.newPage();await page.goto(at+path);await page.waitForSelector('select',{state:'attached'});
   const looks=await page.$$eval('select',all=>all.map(e=>{const c=getComputedStyle(e);return [e.name||e.id||'select',c.appearance,c.backgroundImage.startsWith('url('),parseFloat(c.minHeight)>=44,parseFloat(c.fontSize)>=16];}));
   for(const [name,...look] of looks)assert.deepEqual(look,['none',true,true,true],name+' on '+path+' is drawn by us, arrow, height and a text size a phone does not zoom');
   await ctx.close();}
 for(const width of [320,390]){const ctx=await browser.newContext({viewport:{width,height:844}}),page=await ctx.newPage();await page.goto(at+'/sample-blueprint-manufacturing');
  const opened=await page.$$eval('details.pdfp-text',all=>{for(const d of all)d.open=true;return all.length;});assert.ok(opened>0,'the sample has page text to open');
  assert.ok(await fits(page),'the sample with every page\'s text open does not scroll sideways at '+width);await ctx.close();}
 assert.deepEqual(errors,[],'no page errors');
 console.log('DIAGNOSTIC_SWITCH_BROWSER_PASS save and cancel a code, import, withdraw, privacy request at 320 light and 390 dark');
}finally{await browser.close();server.close();}
