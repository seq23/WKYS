#!/usr/bin/env node
// Both checkout buttons in real Chromium at 320 and 390 px, light and dark: a refusal shows its plain words, the sign-in
// refusal shows a working link to client sign-in, and nothing runs off the side. Uses the built site (npm run build).
// Needs Chromium (npx playwright install chromium); without it this is a red named stop, never a skip.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile} from 'node:fs/promises';
import {join,normalize} from 'node:path';
import {verifyGuestOrder} from '../functions/api/funnel/[[path]].js';

const root=new URL('../public',import.meta.url).pathname;
let chromium;
try{({chromium}=await import('playwright'));}catch{console.error('NAMED STOP DEPS_MISSING: playwright (run npm ci)');process.exit(2);}

// The refusal a buyer whose tab cannot resume really gets, taken from the server code.
let refusal;try{verifyGuestOrder({status:'pending',checkout_recovery_hash:'a'},'b');}catch(e){refusal={error:e.message,signin:e.signin};}
assert.ok(refusal?.signin,'the server sends the sign-in link');
const TYPES={'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
 let path=normalize(new URL(req.url,'http://x').pathname);if(!/\.[a-z0-9]+$/i.test(path))path+='.html';
 try{const body=await readFile(join(root,path));res.writeHead(200,{'Content-Type':TYPES[path.slice(path.lastIndexOf('.'))]||'application/octet-stream'});res.end(body);}
 catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port,shots=process.env.REFUSAL_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const browser=await chromium.launch();
const fill=(page,scope='form')=>page.evaluate(scope=>{
 const fire=el=>{el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};
 const radios=new Set();
 for(const el of document.querySelectorAll(scope+' input, '+scope+' select, '+scope+' textarea')){
  if(el.type==='radio'){if(radios.has(el.name))continue;radios.add(el.name);el.checked=true;}
  else if(el.type==='checkbox')el.checked=true;
  else if(el.tagName==='SELECT'){const o=[...el.options].find(o=>o.value);if(o)el.value=o.value;}
  else if(el.type==='hidden'||el.name==='discount_code')continue;
  else el.value=el.type==='email'?'test-buyer@example.invalid':'TEST';
  fire(el);
 }
},scope);
let seen=0;
try{
 for(const width of [320,390])for(const colorScheme of ['light','dark'])for(const where of ['blueprint','assessment-start']){
  const page=await browser.newPage({viewport:{width,height:800},colorScheme}),at=where+' '+width+' '+colorScheme,errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',route=>{
   const path=new URL(route.request().url()).pathname.split('/').pop();
   if(path==='terms')return route.fulfill({json:{required:true,checkout_enabled:true,terms:{id:'33333333-3333-4333-8333-333333333333',version:3,body:'TEST agreement'}}});
   if(path==='direct-checkout'||path==='checkout')return route.fulfill({status:409,json:refusal});
   return route.fulfill({json:{ok:true}});
  });
  await page.route(u=>!u.href.startsWith(base),route=>route.abort());
  await page.goto(base+'/'+where,{waitUntil:'load'});
  let status;
  if(where==='blueprint'){
   await fill(page);status=page.locator('#purchase-status');
   await page.locator('#direct-purchase button[type="submit"], #direct-purchase button:not([type])').first().click();
  }else{
   await fill(page);status=page.locator('#assessment-status');
   await page.locator('form button[type="submit"], form button:not([type])').first().click();
   await page.locator('#checkout-terms input[type="checkbox"]').check();
   await fill(page,'#readiness-result');
   await page.locator('#checkout').click();
  }
  const link=status.locator('a');
  await link.waitFor({timeout:8000}).catch(async()=>{throw new Error(at+': no sign-in link; the page says "'+(await status.textContent())+'" '+errors.join(' | '));});
  assert.ok((await status.textContent()).startsWith(refusal.error),at+': the refusal is shown');
  assert.equal(new URL(await link.getAttribute('href'),base).pathname,'/client',at+': the link goes to client sign-in');
  await link.scrollIntoViewIfNeeded();
  assert.ok(await link.isVisible(),at+': the link is visible');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),at+': nothing runs off the side');
  if(shots)await page.screenshot({path:join(shots,where+'-'+width+'-'+colorScheme+'.png')});
  seen++;await page.close();
 }
}finally{await browser.close();server.close();}
assert.equal(seen,8);
console.log('Checkout refusal in the browser: the sign-in link shows on both buy buttons at 320 and 390 px, light and dark: PASS');
