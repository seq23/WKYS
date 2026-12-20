#!/usr/bin/env node
// The founder's fulfillment panel in real Chromium with the live response shapes (20 Dec 2026: the contract library's
// Template select started blank, the template lookup found nothing and threw "Cannot read properties of undefined
// (reading 'title')"; the sign-in caught it and put the founder back on the sign-in form). The panel now draws with the
// first template filled in, and a side panel that throws never ends the founder's sign-in.
// Needs Chromium (npx playwright install chromium); without it this is a red named stop, never a skip.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,normalize} from 'node:path';
import {contractLibrary} from '../server/contract-library.mjs';
const root=new URL('..',import.meta.url).pathname;
let chromium;try{({chromium}=await import('playwright'));}catch{console.error('NAMED STOP DEPS_MISSING: playwright (run npm ci)');process.exit(2);}
const PAGE=`<!doctype html><html><body><p id="notice"></p><section id="fulfillment-panel"></section><script type="module">
import {renderFulfillment} from '/assets/fulfillment.js';
window.err=null;try{await renderFulfillment('t','founder',()=>true,null);}catch(e){window.err=String(e.message);}window.ready=true;</script></body></html>`;
const list={files:[],items:[],members:[],agencies:[],projects:[],settings:{id:true,enabled:true,categories:['a'],daily_hour:7,recipients:['x']},contracts:[],economics:[],acceptances:[],publications:[],notifications:[]};
const server=createServer(async(req,res)=>{
 if(req.url==='/')return res.end(PAGE);
 if(req.url.startsWith('/api/fulfillment/')){let b='';for await(const c of req)b+=c;res.setHeader('Content-Type','application/json');
  return res.end(JSON.stringify(req.url.endsWith('/templates')?{templates:contractLibrary}:list));}
 const p=normalize(join(root,req.url.split('?')[0]));if(!p.startsWith(root)){res.statusCode=403;return res.end();}
 try{const body=await readFile(p);res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':'text/plain');res.end(body);}catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,r));const url='http://127.0.0.1:'+server.address().port+'/';
let browser;try{browser=await chromium.launch();}catch(e){console.error('NAMED STOP CHROMIUM_MISSING: '+e.message.split('\n')[0]);server.close();process.exit(2);}
try{const page=await browser.newPage();await page.goto(url);await page.waitForFunction(()=>window.ready===true,null,{timeout:15000});
 assert.equal(await page.evaluate(()=>window.err),null,'the founder fulfillment panel draws without throwing');
 const f=await page.evaluate(()=>{const s=document.querySelector('select[name=kind]');const form=s.form;return {kind:s.value,title:form.elements.title.value,body:form.elements.body.value.length};});
 assert.equal(f.kind,contractLibrary[0].kind,'the Template select starts on the first template');assert.equal(f.title,contractLibrary[0].title);assert.ok(f.body>0,'its text is filled in');
 const src=await readFile(join(root,'assets/founder.js'),'utf8');
 assert.match(src,/try\{await renderFulfillment\([^}]*\}catch\(e\)\{side=/,'a fulfillment panel failure never ends the founder sign-in');
 console.log('FOUNDER_FULFILLMENT_BROWSER_PASS: panel draws with the first template; side panels cannot end sign-in');
}finally{await browser.close();server.close();}
